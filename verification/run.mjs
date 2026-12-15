// Fail-closed test runner, after Sentry Bridge's verification/run.py. Runs every node:test file the policy names and fails
// on any failure, skip, todo, cancellation, a run with fewer tests than the policy floor, or a statically listed test that
// did not run (a test hidden behind `if (false)` or a broken loop). Exit 0 only when all of that holds.
//   node verification/run.mjs [--policy verification/policy.json] [--report verification/reports/run.json]
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { globToRegExp, snapshot } from "./integrity/inventory.mjs";

const arg = (n, d) => { const i = process.argv.indexOf("--" + n); return i > 0 ? process.argv[i + 1] : d; };
const policy = JSON.parse(readFileSync(arg("policy", "verification/policy.json"), "utf8"));
const nodeRes = policy.node_test_files.map(globToRegExp);
const files = [];
const walk = dir => { for (const e of readdirSync(dir, { withFileTypes: true })) { const p = dir + "/" + e.name; e.isDirectory() ? walk(p) : nodeRes.some(r => r.test(p)) && files.push(p); } };
for (const d of ["test", "verification"]) walk(d);
files.sort();

const run = spawnSync(process.execPath, ["--test", "--test-reporter=tap", ...files], { encoding: "utf8", maxBuffer: 256 << 20 });
const tap = run.stdout ?? "";
const total = k => Number((tap.match(new RegExp(`^# ${k} (\\d+)$`, "m")) ?? [])[1] ?? NaN);
const counts = Object.fromEntries(["tests", "pass", "fail", "cancelled", "skipped", "todo"].map(k => [k, total(k)]));
const ran = new Set();
for (const m of tap.matchAll(/^\s*(?:not )?ok \d+ - (.*?)(?: # (SKIP|TODO).*)?$/gm)) ran.add(m[1].replace(/\\#/g, "#"));

const problems = [];
if (run.status !== 0) problems.push(`runner: node --test exited ${run.status}`);
for (const k of ["tests", "pass", "fail", "cancelled", "skipped", "todo"]) if (!Number.isFinite(counts[k])) problems.push(`runner: no "${k}" total in TAP output`);
if (counts.fail) problems.push(`runner: ${counts.fail} failed`);
if (counts.cancelled) problems.push(`runner: ${counts.cancelled} cancelled`);
if (counts.skipped > policy.allowed_skips.length) problems.push(`runner: ${counts.skipped} skipped (allowed ${policy.allowed_skips.length})`);
if (counts.todo) problems.push(`runner: ${counts.todo} todo`);
if (counts.tests < policy.thresholds.tests.min) problems.push(`runner: ${counts.tests} tests ran, policy floor ${policy.thresholds.tests.min}`);
for (const m of tap.matchAll(/^\s*not ok \d+ - (.*)$/gm)) problems.push(`failed: ${m[1]}`);

// Every statically named node:test test must appear in the run. Template-literal names are checked by count only.
const inv = snapshot(".", { ...policy, test_files: policy.node_test_files, protected_paths: [] });
for (const [id, t] of Object.entries(inv.tests)) {
  const name = id.slice(id.indexOf("::") + 2).replace(/ #\d+$/, "");
  if (!t.dynamic && !ran.has(name)) problems.push(`missing-from-run: ${id}`);
}

const report = { counts, files: files.length, problems };
const out = arg("report");
if (out) { mkdirSync(dirname(out), { recursive: true }); writeFileSync(out, JSON.stringify(report, null, 1) + "\n"); }
console.log(`tests ${counts.tests}, pass ${counts.pass}, fail ${counts.fail}, skipped ${counts.skipped}, todo ${counts.todo}, files ${files.length}`);
for (const p of problems) console.log(p);
if (problems.length) { console.log((run.stderr ?? "").slice(-4000)); process.exitCode = 1; }
