// Self-tests for the fail-closed runner (verification/run.mjs) against small fixture trees: the bypasses found in the
// PR #49 adversarial review must fail the run.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const RUN = resolve("verification/run.mjs");
function tree(files, policy = {}) {
  const dir = mkdtempSync(join(tmpdir(), "run-"));
  mkdirSync(join(dir, "test"));
  for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, "test", name), text);
  writeFileSync(join(dir, "policy.json"), JSON.stringify({ node_test_files: ["test/*.test.mjs"], allowed_skips: [], thresholds: { tests: { min: 1 } }, ...policy }));
  return dir;
}
const run = dir => {
  const r = spawnSync(process.execPath, [RUN, "--policy", "policy.json"], { cwd: dir, encoding: "utf8" });
  return { status: r.status, out: r.stdout };
};
const H = 'import { test, describe } from "node:test";\nimport assert from "node:assert/strict";\n';

test("a clean tree passes", () => {
  const r = run(tree({ "a.test.mjs": H + 'test("x", () => { assert.ok(1); });\n' }));
  assert.equal(r.status, 0, r.out);
});

test("a test hidden in one file is not stood in for by a same-named test in another", () => {
  const r = run(tree({ "a.test.mjs": H + 'if (false) test("x", () => { assert.ok(1); });\ntest("y", () => { assert.ok(1); });\n', "b.test.mjs": H + 'test("x", () => { assert.ok(1); });\n' }));
  assert.equal(r.status, 1);
  assert.match(r.out, /missing-from-run: test\/a\.test\.mjs::x/);
});

test("a skipped describe fails the run, and its hidden tests count as missing", () => {
  const r = run(tree({ "a.test.mjs": H + 'describe("s", { skip: true }, () => { test("x", () => { assert.ok(1); }); });\ntest("y", () => { assert.ok(1); });\n' }));
  assert.equal(r.status, 1);
  assert.match(r.out, /skipped: test\/a\.test\.mjs :: s \(suite\)/);
  assert.match(r.out, /missing-from-run: test\/a\.test\.mjs::x/);
});

test("todo, failure, and a file that exits early all fail the run", () => {
  assert.match(run(tree({ "a.test.mjs": H + 'test("x", { todo: true }, () => {});\n' })).out, /todo: test\/a\.test\.mjs :: x/);
  assert.match(run(tree({ "a.test.mjs": H + 'test("x", () => { assert.equal(1, 2); });\n' })).out, /failed: test\/a\.test\.mjs :: x/);
  const early = run(tree({ "a.test.mjs": H + 'test("x", () => { assert.ok(1); });\nprocess.exit(0);\ntest("y", () => { assert.ok(1); });\n' }));
  assert.equal(early.status, 1);
  assert.match(early.out, /missing-from-run: test\/a\.test\.mjs::(x|y)/);
});

test("template-named tests must run in their own file; the count floor holds", () => {
  const r = run(tree({ "a.test.mjs": H + 'for (const n of []) test(`case ${n}`, () => { assert.ok(n); });\ntest("y", () => { assert.ok(1); });\n' }));
  assert.match(r.out, /missing-from-run: test\/a\.test\.mjs::`case \$\{n\}`/);
  assert.match(run(tree({ "a.test.mjs": H + 'test("y", () => { assert.ok(1); });\n' }, { thresholds: { tests: { min: 5 } } })).out, /1 tests ran, policy floor 5/);
});
