// Seeded-defect acceptance, after Sentry Bridge's verification/defects/run.py. Each defect is a set of exact-string edits
// (each must match exactly once) applied to a disposable copy of the tree. The copy is rebuilt and run through the same
// gates CI uses. A defect counts only when it is detected for its intended reason: some failure string "gate:detail"
// contains one of its `expect` entries. A build failure never counts. An unmodified copy runs first and must pass every
// gate, so a flaky gate cannot pass for a detection.
//
//   node verification/defects/run.mjs [--catalog verification/defects/catalog.json] [--only D01,T02] [--gates unit,integrity,browser,semantic]
//     [--report verification/reports/defects.json]
// An entry with "control": true is a negative control: a change that keeps every displayed value, which must pass every
// gate. A control that fails is a false alarm (the gates depend on something other than what is displayed).
// A holdout catalog kept outside the repository can be passed with --catalog; its entries may omit `expect`.
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { check, snapshot } from "../integrity/inventory.mjs";

const arg = (n, d) => { const i = process.argv.indexOf("--" + n); return i > 0 ? process.argv[i + 1] : d; };
const ROOT = resolve(".");
const catalog = JSON.parse(readFileSync(arg("catalog", "verification/defects/catalog.json"), "utf8"));
const only = arg("only")?.split(",");
const gates = arg("gates", "unit,base,integrity").split(",");
const policy = JSON.parse(readFileSync("verification/policy.json", "utf8"));
const trusted = snapshot(ROOT, policy);
const SKIP = new Set([".git", "node_modules", "bench/results", "verification/reports", ".claude", "test-base"]);

function copyTree() {
  const dir = mkdtempSync(join(tmpdir(), "defect-"));
  cpSync(ROOT, dir, { recursive: true, filter: src => !SKIP.has(src.slice(ROOT.length + 1).replace(/\\/g, "/")) });
  symlinkSync(join(ROOT, "node_modules"), join(dir, "node_modules"), "junction");
  return dir;
}

function apply(dir, defect) {
  for (const [file, old, rep] of defect.edits ?? []) {
    const path = join(dir, file), text = readFileSync(path, "utf8").replace(/\r\n/g, "\n");
    const n = text.split(old).length - 1;
    if (n !== 1) throw new Error(`${defect.id}: edit in ${file} matches ${n} times`);
    writeFileSync(path, text.replace(old, rep));
  }
  for (const file of defect.delete ?? []) rmSync(join(dir, file));
}

const sh = (dir, cmd, args, timeout) => spawnSync(cmd, args, { cwd: dir, encoding: "utf8", timeout, maxBuffer: 256 << 20 });
// npm through a shell, as one fixed command string (no arguments to escape).
const npmBuild = dir => spawnSync("npm run build", { cwd: dir, encoding: "utf8", timeout: 10 * 60e3, shell: true, maxBuffer: 256 << 20 });

// Each gate returns its failure details; an empty list means it passed.
const GATES = {
  unit: dir => {
    // The trusted runner and reporter, measuring the copy.
    const r = sh(dir, process.execPath, [join(ROOT, "verification/run.mjs"), "--report", "run.json", "--policy", join(ROOT, "verification/policy.json")], 15 * 60e3);
    if (r.error) return [`timeout or error: ${r.error.message}`];
    if (r.status === 0) return [];
    const lines = r.stdout.split("\n").filter(l => /^(failed|skipped|todo|missing-from-run|runner): /.test(l));
    return lines.length ? lines : [`exit ${r.status}`];
  },
  // The trusted tree's unchanged tests against the copy's build, as PR CI's base-tests step does.
  base: dir => {
    const r = sh(dir, process.execPath, [join(ROOT, "verification/run.mjs"), "--base", ROOT, "--policy", join(ROOT, "verification/policy.json")], 15 * 60e3);
    if (r.error) return [`timeout or error: ${r.error.message}`];
    if (r.status === 0) return [];
    const lines = r.stdout.split("\n").filter(l => /^(failed|skipped|todo|missing-from-run|runner): /.test(l));
    return lines.length ? lines : [`exit ${r.status}`];
  },
  // The trusted tree's own tool and policy against the copy, as integrity.yml does.
  integrity: dir => check(trusted, snapshot(dir, policy)).violations.map(v => `${v.kind}: ${v.item}`),
  // index.html, then the trusted tree's gap checks (test/browser/gaps.html, GAPS.md) when it has them.
  browser: dir => ["index.html", ...(existsSync(join(ROOT, "test/browser/gaps.html")) ? ["gaps.html"] : [])].flatMap(page => {
    const r = sh(dir, process.execPath, [join(ROOT, "scripts/browser-check.mjs"), "--browser=chromium", `--policy=${join(ROOT, "verification/policy.json")}`, `--page=${page}`], 10 * 60e3);
    if (r.error) return [`timeout or error: ${r.error.message}`];
    // A module with no cases yet (a page being written) runs nothing and is not a failure of the copy.
    const lines = r.stdout.split("\n").filter(l => /^browser:/.test(l) && !/^browser:count: 0 checks ran, \S+ declares 0$/.test(l)).map(l => l.replace(/^browser:/, ""));
    return r.status === 0 || !lines.length ? [] : lines;
  }),
  // The trusted tree's semantic content checks (test/browser/semantic-*.html, verification/oracles/semantic/), one page each.
  semantic: dir => ["semantic-nrst.html", "semantic-wpt.html", "semantic-aux.html", "semantic-pfd.html", "semantic-fpl.html", "semantic-radios.html"].filter(p => existsSync(join(ROOT, "test/browser", p))).flatMap(page => {
    const r = sh(dir, process.execPath, [join(ROOT, "scripts/browser-check.mjs"), "--browser=chromium", `--policy=${join(ROOT, "verification/policy.json")}`, `--page=${page}`], 20 * 60e3);
    if (r.error) return [`timeout or error: ${r.error.message}`];
    return r.status === 0 ? [] : (r.stdout.split("\n").filter(l => /^browser:/.test(l)).map(l => l.replace(/^browser:/, "")) || [`exit ${r.status}`]);
  }),
};

function evaluate(defect) {
  const dir = copyTree();
  const result = { id: defect.id, gates: {} };
  try {
    apply(dir, defect);
    const build = npmBuild(dir);
    result.gates.build = { failed: build.status !== 0, detail: build.status !== 0 ? ["does not build"] : [] };
    if (!result.gates.build.failed) for (const g of gates) { const d = GATES[g](dir); result.gates[g] = { failed: d.length > 0, detail: d.slice(0, 20) }; }
  } catch (e) {
    result.error = String(e.message ?? e);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  const failures = Object.entries(result.gates).filter(([g, x]) => x.failed && g !== "build").flatMap(([g, x]) => x.detail.map(d => `${g}:${d}`));
  result.failures = failures.slice(0, 12);
  const expect = defect?.expect ?? [];
  result.as_intended = failures.filter(f => expect.some(e => f.includes(e))).slice(0, 6);
  result.detected = failures.length > 0;
  result.detected_as_intended = expect.length ? result.as_intended.length > 0 : result.detected;
  return result;
}

console.log("baseline: unmodified copy");
const baseline = evaluate({ id: "baseline", edits: [] });
const clean = !baseline.error && !baseline.gates.build.failed && baseline.failures.length === 0;
const report = { gates, baseline_clean: clean, baseline, defects: [] };
if (!clean) console.log("baseline is not clean; no defect result is valid:", baseline.error ?? baseline.failures);
else for (const d of catalog.defects.filter(d => !only || only.includes(d.id))) {
  const r = evaluate(d);
  report.defects.push(r);
  const mark = r.error ? "ERROR" : d.control ? (r.detected ? "FALSE ALARM" : "clean") : r.detected_as_intended ? "detected" : r.detected ? "WRONG REASON" : "UNDETECTED";
  // A named failing test before the runner's own exit-status line, which every unit or base failure also produces.
  const shown = r.as_intended[0] ?? r.failures.find(f => !/^\w+:runner: /.test(f)) ?? r.failures[0];
  console.log(`${d.id.padEnd(5)} ${mark.padEnd(12)} ${d.class}: ${r.error ?? shown ?? ""}`.slice(0, 220));
}
const isControl = r => catalog.defects.find(d => d.id === r.id)?.control;
const controls = report.defects.filter(isControl), ds = report.defects.filter(r => !isControl(r));
Object.assign(report, {
  controls: controls.length, false_alarms: controls.filter(r => r.detected || r.error).map(r => r.id),
  total: ds.length, detected: ds.filter(r => r.detected_as_intended).length,
  undetected: ds.filter(r => !r.detected && !r.error).map(r => r.id),
  detected_for_another_reason: ds.filter(r => r.detected && !r.detected_as_intended).map(r => r.id),
  errors: ds.filter(r => r.error).map(r => r.id),
});
const out = arg("report");
if (out) { mkdirSync(dirname(out), { recursive: true }); writeFileSync(out, JSON.stringify(report, null, 1) + "\n"); }
console.log(`${report.detected}/${report.total} detected as intended; undetected ${report.undetected.join(",") || "none"}; wrong reason ${report.detected_for_another_reason.join(",") || "none"}; errors ${report.errors.join(",") || "none"}` + (controls.length ? `; controls ${controls.length - report.false_alarms.length}/${controls.length} clean, false alarms ${report.false_alarms.join(",") || "none"}` : ""));
process.exitCode = clean && report.detected === report.total && !report.false_alarms.length ? 0 : 1;
