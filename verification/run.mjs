// Fail-closed test runner, after Sentry Bridge's verification/run.py. Runs every node:test file the policy names with
// verification/reporter.mjs, with verification/harden.mjs preloaded, and fails on any failure, skip or todo (on a test or a suite), a run with fewer tests than the
// policy floor, or a statically listed test that did not pass in its own file. Exit 0 only when all of that holds.
//   node verification/run.mjs [--policy verification/policy.json] [--report verification/reports/run.json] [--base <checkout>]
// With --base, it runs instead the BASE revision's test files (copied to test-base/, so `../dist` is this build) and
// requires every base test the candidate left unchanged to pass. Nothing a pull request adds to a test file can then
// reach the tests that already existed (PR #49 review round 2, C2).
import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, relative, sep } from "node:path";
import { globToRegExp, snapshot } from "./integrity/inventory.mjs";

const arg = (n, d) => { const i = process.argv.indexOf("--" + n); return i > 0 ? process.argv[i + 1] : d; };
const policy = JSON.parse(readFileSync(arg("policy", "verification/policy.json"), "utf8"));
const baseDir = arg("base");
const nodeRes = (baseDir ? ["test-base/*.test.mjs"] : policy.node_test_files).map(globToRegExp);
const files = [];
const walk = dir => { for (const e of readdirSync(dir, { withFileTypes: true })) { const p = dir + "/" + e.name; e.isDirectory() ? walk(p) : nodeRes.some(r => r.test(p)) && files.push(p); } };
if (baseDir) {
  rmSync("test-base", { recursive: true, force: true });
  cpSync(baseDir + "/test", "test-base", { recursive: true });
  walk("test-base");
} else for (const d of ["test", "verification"]) try { walk(d); } catch {}
files.sort();
// node --test with no file arguments discovers files on its own: never let that stand in for the listed ones.
if (!files.length) { console.log("runner: no test files"); process.exit(1); }

// Every statically listed test must pass in its own file (below); in --base mode only the unchanged base tests.
let skippedFiles = [];
let inv = snapshot(".", { ...policy, test_files: policy.node_test_files, protected_paths: [] });
if (baseDir) {
  // Base tests the candidate left unchanged (same hash), under their copied path.
  const base = snapshot(baseDir, { ...policy, test_files: ["test/*.test.mjs"], protected_paths: [] });
  // A file whose helpers, imports or data changed runs its base copy against code that legitimately moved on (a renamed
  // DOM attribute, say), so its unchanged tests can fail for reasons that are not regressions. Integrity flags that file
  // as support-changed, for the owner's review; here it is left out.
  const hashes = (sup) => JSON.stringify((sup ?? []).map((x) => x.hash).sort());
  const same = new Set(Object.keys(base.support).filter((f) => hashes(base.support[f]) === hashes(inv.support[f])));
  skippedFiles = Object.keys(base.support).filter((f) => !same.has(f));
  inv = { tests: Object.fromEntries(Object.entries(base.tests).filter(([id, t]) => inv.tests[id]?.hash === t.hash && same.has(id.slice(0, id.indexOf("::"))))
    .map(([id, t]) => ["test-base/" + id.slice(5), t])) };
  for (let i = files.length - 1; i >= 0; i--) if (!same.has("test/" + files[i].slice("test-base/".length))) files.splice(i, 1);
}

if (!files.length) { console.log("runner: no test files to run"); process.exit(1); }
const run = spawnSync(process.execPath, ["--test", "--import=" + new URL("./harden.mjs", import.meta.url).href, "--test-reporter=" + new URL("./reporter.mjs", import.meta.url).href, "--test-reporter-destination=stdout", ...files],
  // Without NODE_TEST_CONTEXT, which an enclosing node:test run sets and which makes a nested run skip its files.
  { encoding: "utf8", maxBuffer: 256 << 20, env: Object.fromEntries(Object.entries(process.env).filter(([k]) => k !== "NODE_TEST_CONTEXT")) });
const events = [], problems = [];
for (const line of (run.stdout ?? "").split("\n")) {
  if (!line.trim()) continue;
  try { events.push(JSON.parse(line)); } catch { problems.push(`runner: unparseable reporter line: ${line.slice(0, 200)}`); }
}
const rel = f => f && relative(process.cwd(), f).split(sep).join("/");
for (const e of events) e.file = rel(e.file);

const tests = events.filter(e => e.type === "test");
const counts = {
  tests: tests.length, pass: tests.filter(e => e.result === "pass" && !e.skip && !e.todo).length,
  fail: events.filter(e => e.result === "fail").length, skipped: events.filter(e => e.skip).length, todo: events.filter(e => e.todo).length,
};
// In --base mode the base copies of tests the candidate changed may fail legitimately; the counted failures and the
// missing-from-run accounting below cover every unchanged test, so the exit status alone is not a finding there.
if (run.status !== 0 && !baseDir) problems.push(`runner: node --test exited ${run.status}`);
if (!events.length) problems.push("runner: no results");
const counted = e => !baseDir || Object.keys(inv.tests).some(id => id.startsWith(e.file + "::") && id.slice(e.file.length + 2).replace(/ #\d+$/, "") === e.name) || e.type !== "test";
for (const e of events) {
  if (!counted(e)) continue;
  if (e.result === "fail") problems.push(`failed: ${e.file} :: ${e.name}${e.error ? " :: " + e.error : ""}`);
  if (e.skip && !policy.allowed_skips.includes(`${e.file}::${e.name}`)) problems.push(`skipped: ${e.file} :: ${e.name} (${e.type})`);
  if (e.todo) problems.push(`todo: ${e.file} :: ${e.name} (${e.type})`);
}
if (!baseDir && counts.tests < policy.thresholds.tests.min) problems.push(`runner: ${counts.tests} tests ran, policy floor ${policy.thresholds.tests.min}`);

// Literal-name accounting. Literal names match exactly (one run per duplicate),
// template names by pattern, and names the inventory cannot read are covered by a count of the file's other tests.
const byFile = new Map();
for (const [id, t] of Object.entries(inv.tests)) {
  const file = id.slice(0, id.indexOf("::"));
  if (!byFile.has(file)) byFile.set(file, []);
  byFile.get(file).push({ id, name: id.slice(file.length + 2).replace(/ #\d+$/, ""), dynamic: t.dynamic });
}
for (const [file, listed] of byFile) {
  const passed = tests.filter(e => e.file === file && e.result === "pass" && !e.skip && !e.todo).map(e => e.name);
  const left = [...passed];
  for (const t of listed.filter(t => !t.dynamic)) {
    const i = left.indexOf(t.name);
    if (i < 0) problems.push(`missing-from-run: ${t.id}`); else left.splice(i, 1);
  }
  let opaque = 0;
  for (const t of listed.filter(t => t.dynamic)) {
    if (t.name.startsWith("[expr ")) { opaque++; continue; }
    const parts = t.name.slice(1, -1).split(/\$\{[^}]*\}/).map(s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
    const re = new RegExp("^" + parts.join("[\\s\\S]*?") + "$");
    if (!left.some(n => re.test(n))) problems.push(`missing-from-run: ${t.id}`);
    for (let i = left.length - 1; i >= 0; i--) if (re.test(left[i])) left.splice(i, 1);
  }
  if (left.length < opaque) problems.push(`missing-from-run: ${file} has ${opaque} tests with computed names but ${left.length} unaccounted passes`);
}

if (baseDir) rmSync("test-base", { recursive: true, force: true });
const report = { mode: baseDir ? "base tests on this build" : "this tree", counts, files: files.length, unchangedBaseTests: baseDir ? Object.keys(inv.tests).length : undefined, skippedBaseFiles: baseDir ? skippedFiles : undefined, problems };
const out = arg("report");
if (out) { mkdirSync(dirname(out), { recursive: true }); writeFileSync(out, JSON.stringify(report, null, 1) + "\n"); }
if (baseDir) console.log(`base tests unchanged by this change: ${Object.keys(inv.tests).length}; base files left out because their helpers changed: ${skippedFiles.join(", ") || "none"}`);
console.log(`tests ${counts.tests}, pass ${counts.pass}, fail ${counts.fail}, skipped ${counts.skipped}, todo ${counts.todo}, files ${files.length}`);
for (const p of problems) console.log(p);
if (problems.length) { console.log((run.stderr ?? "").slice(-4000)); process.exitCode = 1; }
