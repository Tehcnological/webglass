// Self-tests for the integrity inventory: each weakening it exists to catch, and growth it must allow.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { check, extractTests, globToRegExp } from "../integrity/inventory.mjs";

const ts = createRequire(resolve("package.json"))("typescript");
const BASE = `
import { test } from "node:test";
test("adds", () => { assert.equal(add(1, 2), 3); assert.equal(add(0, 0), 0); });
test("wraps heading", () => { assert.ok(Math.abs(wrap(361) - 1) < 1e-9); });
for (const x of [1, 2]) test(\`case \${x}\`, () => { assert.ok(x); });
`;
const snap = (text, thresholds = { tests: { min: 3 } }) => ({ tests: extractTests(ts, "t.test.mjs", text), protected: {}, thresholds });
const kinds = (a, b) => check(snap(a), snap(b)).violations.map(v => v.kind);

test("extracts names, assertions and dynamic names", () => {
  const t = extractTests(ts, "t.test.mjs", BASE);
  assert.deepEqual(Object.keys(t), ["t.test.mjs::adds", "t.test.mjs::wraps heading", "t.test.mjs::`case ${x}`"]);
  assert.equal(t["t.test.mjs::adds"].asserts, 2);
  assert.equal(t["t.test.mjs::`case ${x}`"].dynamic, true);
});

test("an unchanged tree has no violations", () => {
  assert.deepEqual(kinds(BASE, BASE), []);
});

test("a removed test is caught", () => {
  assert.deepEqual(kinds(BASE, BASE.replace(/test\("adds".*\n/, "")), ["removed-test"]);
});

test("a removed assertion is caught as fewer and as changed", () => {
  assert.deepEqual(kinds(BASE, BASE.replace(" assert.equal(add(0, 0), 0);", "")), ["fewer-assertions", "assertion-changed"]);
});

test("a changed expected value is caught", () => {
  assert.deepEqual(kinds(BASE, BASE.replace("add(1, 2), 3", "add(1, 2), 4")), ["assertion-changed"]);
});

test("a loosened tolerance is caught", () => {
  assert.deepEqual(kinds(BASE, BASE.replace("< 1e-9", "< 1e-3")), ["assertion-changed"]);
});

test("a weaker assertion in place of a strict one is caught", () => {
  assert.deepEqual(kinds(BASE, BASE.replace("assert.equal(add(1, 2), 3)", "assert.ok(add(1, 2))")), ["assertion-changed"]);
});

test("skip, todo and only are caught in every spelling", () => {
  assert.deepEqual(kinds(BASE, BASE.replace('test("adds"', 'test.skip("adds"')), ["skip-added"]);
  assert.deepEqual(kinds(BASE, BASE.replace('test("adds", ()', 'test("adds", { skip: true }, ()')), ["skip-added"]);
  assert.deepEqual(kinds(BASE, BASE.replace("assert.equal(add(1, 2), 3);", "t.skip(); assert.equal(add(1, 2), 3);")), ["skip-added"]);
  assert.deepEqual(kinds(BASE, BASE.replace('test("adds"', 'test.only("adds"')), ["only-added"]);
});

test("new tests and extra assertions are allowed growth", () => {
  const grown = BASE.replace("assert.equal(add(0, 0), 0);", "assert.equal(add(0, 0), 0); assert.equal(add(-1, 1), 0);") + 'test("new", () => { assert.equal(1, 1); });\n';
  const r = check(snap(BASE), snap(grown));
  assert.deepEqual(r.violations, []);
  assert.deepEqual(r.growth, { tests: 1, assertions: 2 });
});

test("a new test that is skipped or asserts nothing is caught", () => {
  assert.deepEqual(kinds(BASE, BASE + 'test.todo("later", () => { assert.ok(1); });\n'), ["new-test-skipped"]);
  assert.deepEqual(kinds(BASE, BASE + 'test("empty", () => {});\n'), ["new-test-without-assertions"]);
});

test("protected files: changed, added and removed", () => {
  const a = { tests: {}, protected: { "x.json": "1", "y.json": "2" }, thresholds: {} };
  const b = { tests: {}, protected: { "x.json": "9", "z.json": "3" }, thresholds: {} };
  assert.deepEqual(check(a, b).violations.map(v => v.kind + " " + v.item), ["protected-changed x.json", "protected-removed y.json", "protected-added z.json"]);
});

test("thresholds: min may only rise, max may only fall, removal is weakening", () => {
  const t = (base, cand) => check({ tests: {}, protected: {}, thresholds: base }, { tests: {}, protected: {}, thresholds: base, candidateThresholds: cand }).violations.map(v => v.kind);
  const base = { tests: { min: 10 }, perf: { max: { idle: { classic: 25 } } } };
  assert.deepEqual(t(base, { tests: { min: 11 }, perf: { max: { idle: { classic: 0 } } } }), []);
  assert.deepEqual(t(base, { tests: { min: 9 }, perf: { max: { idle: { classic: 25 } } } }), ["threshold-weakened"]);
  assert.deepEqual(t(base, { tests: { min: 10 }, perf: { max: { idle: { classic: 26 } } } }), ["threshold-weakened"]);
  assert.deepEqual(t(base, { tests: { min: 10 }, perf: { max: {} } }), ["threshold-removed"]);
});

test("browser cases objects are inventoried with check() as the assertion", () => {
  const t = extractTests(ts, "verify.mjs", 'const cases = { async "map clips"(mount) { check(a, "x"); check(b, "y"); }, plain() { check(c, "z"); } };');
  assert.deepEqual(Object.fromEntries(Object.entries(t).map(([k, v]) => [k, v.asserts])), { "verify.mjs::map clips": 2, "verify.mjs::plain": 1 });
});

test("globs: ** crosses directories, * does not", () => {
  assert.ok(globToRegExp(".github/**").test(".github/workflows/ci.yml"));
  assert.ok(globToRegExp("verification/checks/**/*.mjs").test("verification/checks/a.mjs"));
  assert.ok(globToRegExp("verification/checks/**/*.mjs").test("verification/checks/x/y/a.mjs"));
  assert.ok(!globToRegExp("test/*.test.mjs").test("test/browser/a.test.mjs"));
});
