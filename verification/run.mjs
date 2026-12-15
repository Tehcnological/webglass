// Fail-closed test runner, after Sentry Bridge's verification/run.py. Runs every node:test file the policy names with
// verification/reporter.mjs and fails on any failure, skip or todo (on a test or a suite), a run with fewer tests than the
// policy floor, or a statically listed test that did not pass in its own file. Exit 0 only when all of that holds.
//   node verification/run.mjs [--policy verification/policy.json] [--report verification/reports/run.json]
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, relative, sep } from "node:path";
import { globToRegExp, snapshot } from "./integrity/inventory.mjs";

const arg = (n, d) => { const i = process.argv.indexOf("--" + n); return i > 0 ? process.argv[i + 1] : d; };
const policy = JSON.parse(readFileSync(arg("policy", "verification/policy.json"), "utf8"));
const nodeRes = policy.node_test_files.map(globToRegExp);
const files = [];
const walk = dir => { for (const e of readdirSync(dir, { withFileTypes: true })) { const p = dir + "/" + e.name; e.isDirectory() ? walk(p) : nodeRes.some(r => r.test(p)) && files.push(p); } };
for (const d of ["test", "verification"]) try { walk(d); } catch {}
files.sort();

const run = spawnSync(process.execPath, ["--test", "--test-reporter=" + new URL("./reporter.mjs", import.meta.url).href, "--test-reporter-destination=stdout", ...files],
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
if (run.status !== 0) problems.push(`runner: node --test exited ${run.status}`);
if (!events.length) problems.push("runner: no results");
for (const e of events) {
  if (e.result === "fail") problems.push(`failed: ${e.file} :: ${e.name}${e.error ? " :: " + e.error : ""}`);
  if (e.skip && !policy.allowed_skips.includes(`${e.file}::${e.name}`)) problems.push(`skipped: ${e.file} :: ${e.name} (${e.type})`);
  if (e.todo) problems.push(`todo: ${e.file} :: ${e.name} (${e.type})`);
}
if (counts.tests < policy.thresholds.tests.min) problems.push(`runner: ${counts.tests} tests ran, policy floor ${policy.thresholds.tests.min}`);

// Every statically listed test must have passed in its own file. Literal names match exactly (one run per duplicate),
// template names by pattern, and names the inventory cannot read are covered by a count of the file's other tests.
const inv = snapshot(".", { ...policy, test_files: policy.node_test_files, protected_paths: [] });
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

const report = { counts, files: files.length, problems };
const out = arg("report");
if (out) { mkdirSync(dirname(out), { recursive: true }); writeFileSync(out, JSON.stringify(report, null, 1) + "\n"); }
console.log(`tests ${counts.tests}, pass ${counts.pass}, fail ${counts.fail}, skipped ${counts.skipped}, todo ${counts.todo}, files ${files.length}`);
for (const p of problems) console.log(p);
if (problems.length) { console.log((run.stderr ?? "").slice(-4000)); process.exitCode = 1; }
