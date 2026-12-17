// Semantic contract qualification: runs every contract the registry lists, in every environment it requires, through
// scripts/browser-check.mjs, and fails closed on anything other than the registered outcome.
//   node verification/oracles/semantic/qualify.mjs [--mode qualify|development|gate] [--browsers chromium,firefox,webkit]
//        [--only SEM-NRST,...] [--report path] [--inventory]
//
// A registered contract fails qualification if its page does not run, runs zero cases, omits a registered case, runs
// an unregistered one, runs fewer than its minimum, skips or reports a case unsupported, or reports a failure the
// registry does not list as a known, unresolved finding. A known failure that passes also fails (the registry must be
// updated, so a fixed discrepancy cannot hide another). A contract still in development makes the campaign invalid in
// qualify mode; development mode leaves it out and says so; gate mode (the seeded-defect runner's semantic gate) runs
// Chromium only and only contracts whose registered outcome is a clean pass.
// --inventory prints each page's case names, for registering a contract.
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "../../..");
const args = process.argv.slice(2), opt = (n, d) => { const i = args.indexOf("--" + n); return i < 0 ? d : args[i + 1]; };
const mode = opt("mode", "qualify");
const only = opt("only")?.split(",");
const registry = JSON.parse(readFileSync(join(HERE, "registry.json"), "utf8"));
const cwd = process.cwd(); // the tree under test (the seeded-defect runner runs this from its copy)

function run(entry, browser) {
  const a = [join(ROOT, "scripts/browser-check.mjs"), `--browser=${browser}`, `--policy=${join(ROOT, "verification/policy.json")}`, `--page=${entry.page}`];
  if (entry.query) a.push(`--query=${entry.query}`);
  const r = spawnSync(process.execPath, a, { cwd, encoding: "utf8", timeout: 20 * 60e3, maxBuffer: 256 << 20 });
  const lines = (r.stdout ?? "").split("\n");
  const rows = lines.filter(l => /^(PASS|FAIL|UNSUPPORTED) /.test(l)).map(l => {
    const [k, ...rest] = l.split(" "), [name, extra = ""] = rest.join(" ").split(" :: ");
    return { kind: k, name, findings: extra.startsWith("findings ") ? extra.slice(9).split(",") : [] };
  });
  const problems = lines.filter(l => /^browser:/.test(l));
  return { status: r.status, error: r.error?.message, rows, problems };
}

if (args.includes("--inventory")) {
  for (const e of registry.contracts.filter(e => !only || only.includes(e.id))) {
    const r = run(e, opt("browsers", "chromium").split(",")[0]);
    console.log(JSON.stringify({ id: e.id, cases: r.rows.map(x => x.name) }, null, 1));
  }
  process.exit(0);
}

const report = { mode, valid: true, contracts: [], unresolved: [], failures: [] };
const fail = (id, m) => { report.failures.push(`${id}: ${m}`); };
for (const e of registry.contracts.filter(e => !only || only.includes(e.id))) {
  if (e.status !== "registered") {
    if (mode === "qualify") { report.valid = false; fail(e.id, `status ${e.status}: the campaign is invalid until it is registered`); }
    else console.log(`${e.id}: ${e.status}, left out of this ${mode} run`);
    continue;
  }
  if (mode === "gate" && e.expect !== "pass") continue;
  const browsers = mode === "gate" ? ["chromium"] : (opt("browsers")?.split(",") ?? e.environments).filter(b => e.environments.includes(b));
  if (mode === "qualify" && browsers.length < e.environments.length) { report.valid = false; fail(e.id, `runs in ${browsers} of the required ${e.environments}`); }
  for (const b of browsers) {
    const r = run(e, b), res = { id: e.id, browser: b, ran: r.rows.length, passed: r.rows.filter(x => x.kind === "PASS").length };
    report.contracts.push(res);
    const names = new Set(r.rows.map(x => x.name)), reg = new Set(e.cases);
    if (r.error) fail(e.id, `${b}: did not run: ${r.error}`);
    if (!r.rows.length) fail(e.id, `${b}: no cases ran`);
    if (r.rows.length < e.minCases) fail(e.id, `${b}: ${r.rows.length} cases ran, minimum ${e.minCases}`);
    for (const n of reg) if (!names.has(n)) fail(e.id, `${b}: registered case did not run: ${n}`);
    for (const n of names) if (!reg.has(n)) fail(e.id, `${b}: unregistered case ran: ${n}`);
    for (const x of r.rows.filter(x => x.kind === "UNSUPPORTED")) fail(e.id, `${b}: case reported unsupported: ${x.name}`);
    // Cases that pass only by a recorded finding are unresolved discrepancies, not passing requirements.
    for (const x of r.rows.filter(x => x.kind === "PASS" && x.findings.length)) report.unresolved.push({ id: e.id, browser: b, case: x.name, findings: x.findings, kind: "waived" });
    const known = new Map((e.knownFailures ?? []).map(k => [k.case, k]));
    for (const x of r.rows.filter(x => x.kind === "FAIL")) {
      if (known.has(x.name)) report.unresolved.push({ id: e.id, browser: b, case: x.name, findings: known.get(x.name).findings, kind: "failing" });
      else fail(e.id, `${b}: failed: ${x.name}`);
    }
    for (const [n] of known) if (r.rows.some(x => x.name === n && x.kind === "PASS")) fail(e.id, `${b}: known failure now passes, update the registry: ${n}`);
    // Page-level problems other than the failing rows already counted (errors, counts, status).
    for (const p of r.problems.filter(p => !p.startsWith("browser:failed: "))) {
      if (e.expectedConsoleErrors && /^browser:error: /.test(p)) continue;
      fail(e.id, `${b}: ${p}`);
    }
  }
}
report.qualified = report.valid && !report.failures.length;
const out = opt("report");
if (out) { mkdirSync(dirname(out), { recursive: true }); writeFileSync(out, JSON.stringify(report, null, 1) + "\n"); }
for (const c of report.contracts) console.log(`${c.id} ${c.browser}: ${c.passed}/${c.ran}`);
const byFinding = new Map(); for (const u of report.unresolved) for (const f of u.findings) byFinding.set(f, (byFinding.get(f) ?? new Set()).add(u.id));
report.findings = [...byFinding.keys()].sort();
console.log(`unresolved findings relied on: ${report.findings.length} (${report.findings.join(", ")})`);
for (const f of report.failures) console.log(`semantic:failed: ${f}`);
console.log(`${mode}: ${report.valid ? "valid" : "INVALID"} campaign, ${report.failures.length} failure(s), ${report.findings.length} unresolved finding(s) relied on${report.qualified ? "" : " - not qualified"}`);
process.exitCode = report.qualified ? 0 : 1;
