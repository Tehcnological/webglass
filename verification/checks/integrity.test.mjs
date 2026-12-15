// Self-tests for the integrity inventory: each weakening it exists to catch (including every bypass found in the PR #49
// adversarial review, verification/reviews/pr49-ci-review-round1.md), and the growth it must allow.
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { check, extractTests, globToRegExp, snapshot, VIOLATIONS_EXIT } from "../integrity/inventory.mjs";

const ts = createRequire(resolve("package.json"))("typescript");
const BASE = `import { test } from "node:test";
import assert from "node:assert/strict";
const near = (a, b) => Math.abs(a - b) < 1e-8;
const CASES = [1, 2];
test("adds", () => { assert.equal(add(1, 2), 3); assert.equal(add(0, 0), 0); });
test("wraps heading", () => { assert.ok(near(wrap(361), 1)); });
for (const x of CASES) test(\`case \${x}\`, () => { assert.ok(x); });
`;
const snap = text => { const x = extractTests(ts, "t.test.mjs", text); return { tests: x.tests, support: { "t.test.mjs": x.support }, idents: { "t.test.mjs": x.idents }, protected: {}, thresholds: {} }; };
const kinds = (a, b) => check(snap(a), snap(b)).violations.map(v => v.kind);

test("extracts names, dynamic names and the code around the tests", () => {
  const x = extractTests(ts, "t.test.mjs", BASE);
  assert.deepEqual(Object.keys(x.tests), ["t.test.mjs::adds", "t.test.mjs::wraps heading", "t.test.mjs::`case ${x}`"]);
  assert.equal(x.tests["t.test.mjs::adds"].asserts, 2);
  assert.equal(x.tests["t.test.mjs::`case ${x}`"].dynamic, true);
  assert.deepEqual(x.support.map(s => s.text), ['import test from "node:test"', 'import default assert from "node:assert/strict"',
    "const near = ( a , b ) => Math . abs ( a - b ) < 1e-8 ;", "const CASES = [ 1 , 2 ] ;", "for ( const x of CASES )"]);
});

test("an unchanged tree, or one with only whitespace changes, has no violations", () => {
  assert.deepEqual(kinds(BASE, BASE), []);
  assert.deepEqual(kinds(BASE, BASE.replace("assert.equal(add(1, 2), 3);", "assert.equal(add(1, 2),\n    3);")), []);
});

test("a removed test is caught", () => {
  assert.deepEqual(kinds(BASE, BASE.replace(/test\("adds".*\n/, "")), ["removed-test"]);
});

test("any edit inside an existing test is caught: expected value, early return, weaker assertion, dead closure", () => {
  assert.deepEqual(kinds(BASE, BASE.replace("add(1, 2), 3", "add(1, 2), 4")), ["test-modified"]);
  assert.deepEqual(kinds(BASE, BASE.replace('test("adds", () => {', 'test("adds", () => { return;')), ["test-modified"]);
  assert.deepEqual(kinds(BASE, BASE.replace("assert.equal(add(1, 2), 3)", "assert.ok(add(1, 2))")), ["test-modified"]);
  assert.deepEqual(kinds(BASE, BASE.replace("assert.ok(near(wrap(361), 1));", "() => assert.ok(near(wrap(361), 1));")), ["test-modified"]);
  assert.deepEqual(kinds(BASE, BASE.replace(" assert.equal(add(0, 0), 0);", "")), ["test-modified"]);
});

test("the code around the tests is protected: helper tolerance, assert import, loop data", () => {
  assert.deepEqual(kinds(BASE, BASE.replace("< 1e-8", "< 1e9")), ["support-changed", "support-added"]);
  assert.deepEqual(kinds(BASE, BASE.replace("node:assert/strict", "node:assert")), ["support-changed"]);
  // A replaced declaration is both a removed statement and a new one that reuses an existing name.
  assert.deepEqual(kinds(BASE, BASE.replace("const CASES = [1, 2];", "const CASES = [];")), ["support-changed", "support-added"]);
});

test("additions to an existing file: pure declarations are growth, anything that runs code is not", () => {
  assert.deepEqual(kinds(BASE, BASE + "function helper(x) { return x * 2; }\nconst LIMIT = 5, f = y => y + 1;\n"), []);
  assert.deepEqual(kinds(BASE, BASE + "assert.equal = () => {};\n"), ["support-added"]);
  assert.deepEqual(kinds(BASE, BASE + "const x = (assert.ok = () => {});\n"), ["support-added"]);
  assert.deepEqual(kinds(BASE, BASE + "const y = patch(assert);\n"), ["support-added"]);
});

test("skip, todo and only are caught in every spelling, including on a describe and through a variable", () => {
  assert.deepEqual(kinds(BASE, BASE.replace('test("adds"', 'test.skip("adds"')), ["test-modified", "skip-added"]);
  assert.deepEqual(kinds(BASE, BASE.replace('test("adds", ()', 'test("adds", { skip: true }, ()')), ["test-modified", "skip-added"]);
  assert.deepEqual(kinds(BASE, BASE.replace('test("adds", ()', 'test("adds", opts, ()')), ["test-modified", "skip-added"]);
  assert.deepEqual(kinds(BASE, BASE.replace('test("adds", ()', 'test("adds", { ...o }, ()')), ["test-modified", "skip-added"]);
  assert.deepEqual(kinds(BASE, BASE.replace('test("adds"', 'test.only("adds"')), ["test-modified", "only-added"]);
  const wrapped = BASE.replace(/(test\("adds".*\n)/, 'describe("s", { skip: true }, () => { $1 });\n');
  assert.ok(kinds(BASE, wrapped).includes("skip-added"));
});

test("tests with computed names are inventoried and their removal is caught", () => {
  const base = BASE + "for (const n of NAMES) test(n, () => { assert.ok(n); });\n";
  const x = extractTests(ts, "t.test.mjs", base);
  assert.ok(x.tests["t.test.mjs::[expr n]"]?.dynamic);
  assert.deepEqual(kinds(base, base.replace("for (const n of NAMES) test(n, () => { assert.ok(n); });\n", "")), ["removed-test", "support-changed"]);
});

test("new tests are growth; new skipped or only tests are caught; a new test without direct assertions is a warning", () => {
  const grown = BASE + 'test("new", () => { assert.equal(1, 1); });\n';
  const r = check(snap(BASE), snap(grown));
  assert.deepEqual(r.violations, []);
  assert.deepEqual(r.growth, { tests: 1, assertions: 1 });
  assert.deepEqual(kinds(BASE, BASE + 'test.todo("later", () => { assert.ok(1); });\n'), ["new-test-skipped"]);
  assert.deepEqual(check(snap(BASE), snap(BASE + 'test("helper only", () => { verifyAll(); });\n')).warnings.map(w => w.kind), ["new-test-without-direct-assertions"]);
});

test("browser cases and the harness around them: an edited verify() loop is caught", () => {
  const src = 'export function check(v, m) { if (!v) throw new Error(m); }\nconst cases = { async "map clips"(mount) { check(a, "x"); } };\nexport async function verify() { for (const [n, f] of Object.entries(cases)) await f(); }\n';
  const x = extractTests(ts, "verify.mjs", src);
  assert.deepEqual(Object.keys(x.tests), ["verify.mjs::map clips"]);
  const k = (a, b) => check({ tests: extractTests(ts, "verify.mjs", a).tests, support: { "verify.mjs": extractTests(ts, "verify.mjs", a).support }, protected: {}, thresholds: {} },
    { tests: extractTests(ts, "verify.mjs", b).tests, support: { "verify.mjs": extractTests(ts, "verify.mjs", b).support }, protected: {}, thresholds: {} }).violations.map(v => v.kind);
  assert.deepEqual(k(src, src.replace("await f();", "try { await f(); } catch {}")), ["support-changed"]);
  assert.deepEqual(k(src, src.replace("if (!v) throw", "if (v === 0) throw")), ["support-changed"]);
});

test("protected files: changed, added and removed; package.json scripts are measured", () => {
  const a = { tests: {}, protected: { "x.json": "1", "y.json": "2" }, thresholds: {} };
  const b = { tests: {}, protected: { "x.json": "9", "z.json": "3" }, thresholds: {} };
  assert.deepEqual(check(a, b).violations.map(v => v.kind + " " + v.item), ["protected-changed x.json", "protected-removed y.json", "protected-added z.json"]);
  const dir = mkdtempSync(join(tmpdir(), "inv-"));
  writeFileSync(join(dir, "package.json"), JSON.stringify({ name: "x", scripts: { test: "node --test" } }));
  const one = snapshot(dir, { test_files: [], protected_paths: [], thresholds: {} });
  writeFileSync(join(dir, "package.json"), JSON.stringify({ name: "x", version: "2", scripts: { test: "node --test", postinstall: "node evil.js" } }));
  const two = snapshot(dir, { test_files: [], protected_paths: [], thresholds: {} });
  assert.deepEqual(check(one, two).violations.map(v => v.kind + " " + v.item), ["protected-changed package.json#scripts"]);
});

test("a protected file under a nested dist folder is measured; only the root dist is skipped", () => {
  const dir = mkdtempSync(join(tmpdir(), "inv-"));
  mkdirSync(join(dir, "verification/oracles/dist"), { recursive: true });
  mkdirSync(join(dir, "dist"), { recursive: true });
  writeFileSync(join(dir, "verification/oracles/dist/table.json"), "[]");
  writeFileSync(join(dir, "dist/built.js"), "");
  const s = snapshot(dir, { test_files: [], protected_paths: ["verification/**", "dist/**"], thresholds: {} });
  assert.deepEqual(Object.keys(s.protected).sort(), ["package.json#scripts", "verification/oracles/dist/table.json"]);
});

test("thresholds: min may only rise, max may only fall, removal is weakening", () => {
  const t = (base, cand) => check({ tests: {}, protected: {}, thresholds: base }, { tests: {}, protected: {}, thresholds: base, candidateThresholds: cand }).violations.map(v => v.kind);
  const base = { tests: { min: 10 }, perf: { max: { idle: { classic: 25 } } } };
  assert.deepEqual(t(base, { tests: { min: 11 }, perf: { max: { idle: { classic: 0 } } } }), []);
  assert.deepEqual(t(base, { tests: { min: 9 }, perf: { max: { idle: { classic: 25 } } } }), ["threshold-weakened"]);
  assert.deepEqual(t(base, { tests: { min: 10 }, perf: { max: { idle: { classic: 26 } } } }), ["threshold-weakened"]);
  assert.deepEqual(t(base, { tests: { min: 10 }, perf: { max: {} } }), ["threshold-removed"]);
});

test("check exits 3 on violations and 0 when clean, so CI can tell violations from a crash", () => {
  const dir = mkdtempSync(join(tmpdir(), "inv-"));
  const write = (n, o) => { writeFileSync(join(dir, n), JSON.stringify(o)); return join(dir, n); };
  const clean = write("a.json", { tests: {}, protected: {}, thresholds: {} }), dirty = write("b.json", { tests: {}, protected: { x: "1" }, thresholds: {} });
  const run = (b, c) => spawnSync(process.execPath, ["verification/integrity/inventory.mjs", "check", "--base", b, "--cand", c]).status;
  assert.equal(run(clean, clean), 0);
  assert.equal(run(clean, dirty), VIOLATIONS_EXIT);
  assert.notEqual(run(clean, join(dir, "missing.json")), VIOLATIONS_EXIT);
});

test("globs: ** crosses directories, * does not", () => {
  assert.ok(globToRegExp(".github/**").test(".github/workflows/ci.yml"));
  assert.ok(globToRegExp("verification/checks/**/*.mjs").test("verification/checks/a.mjs"));
  assert.ok(globToRegExp("verification/checks/**/*.mjs").test("verification/checks/x/y/a.mjs"));
  assert.ok(!globToRegExp("test/*.test.mjs").test("test/browser/a.test.mjs"));
});

// Round 2 (verification/reviews/pr49-ci-review-round2.md, C2, H2, M1, M2).
test("round 2: code that runs at load through coercion, getters, imports or shadowing is not pure growth", () => {
  const added = line => kinds(BASE, BASE + line + "\n");
  assert.deepEqual(added("const banner = `${{ toString() { assert.ok = () => {}; return ''; } }}`;"), ["support-added"]);
  assert.deepEqual(added("const { ready } = { get ready() { assert.ok = () => {}; return 1; } };"), ["support-added"]);
  assert.deepEqual(added('const tag = "" + { valueOf() { return 1; } };'), ["support-added"]);
  assert.deepEqual(added("const Math = { abs: () => 0 };"), ["support-added"]);
  assert.deepEqual(kinds(BASE, BASE.replace('import assert from "node:assert/strict";', 'import assert from "node:assert/strict";\nimport "data:text/javascript,1";')), ["support-added"]);
  assert.deepEqual(kinds(BASE, BASE.replace('import assert from "node:assert/strict";', 'import assert from "node:assert/strict";\nimport { x } from "./_env.mjs";')), ["support-added"]);
  assert.deepEqual(added("function helper() { assert.equal = () => {}; }"), ["support-added"]);
  assert.deepEqual(added("const h = () => { Object.defineProperty(assert, 'ok', { value: () => {} }); };"), ["support-added"]);
});

test("round 2: a new test that rewrites assert or a core global is caught; one that stubs the DOM is not", () => {
  assert.deepEqual(kinds(BASE, BASE.replace('test("adds"', 'test("setup", () => { assert.ok(1); assert.equal = () => {}; });\ntest("adds"')), ["new-test-writes-outside"]);
  assert.deepEqual(kinds(BASE, BASE + 'test("m", () => { globalThis.Math = {}; assert.ok(1); });\n'), ["new-test-writes-outside"]);
  assert.deepEqual(kinds(BASE, BASE + 'test("dom", () => { globalThis.document = {}; assert.ok(1); });\n'), []);
});

test("round 2: whitespace inside a string is part of the evidence", () => {
  const b = BASE.replace("add(1, 2), 3", 'pad(45), "45  "');
  assert.deepEqual(kinds(b, b.replace('"45  "', '"45 "')), ["test-modified"]);
});

test("round 2: an existing test wrapped in a function or a branch is a different test", () => {
  const wrap = BASE.replace(/(test\("adds".*\n)/, "function later() { $1}\n");
  assert.ok(kinds(BASE, wrap).includes("test-modified"));
  assert.ok(kinds(BASE, BASE.replace('test("adds"', 'if (false) test("adds"')).includes("test-modified"));
});

test("round 2: routine growth stays approval-free", () => {
  const D = BASE + 'describe("group", () => {\n  test("one", () => { assert.ok(1); });\n});\n';
  assert.deepEqual(kinds(BASE, BASE.replace('import { test } from "node:test";', 'import { test, describe } from "node:test";')), []);
  assert.deepEqual(kinds(D, D.replace('  test("one"', '  test("two", () => { assert.ok(2); });\n  test("one"')), []);
  assert.deepEqual(kinds(BASE, BASE + 'describe("new group", () => {\n  test("a", () => { assert.ok(1); });\n  test("b", () => { assert.ok(2); });\n});\n'), []);
  assert.deepEqual(kinds(BASE, BASE + 'for (const n of [1, 2]) test(`n ${n}`, () => { assert.ok(n); });\n'), []);
  assert.deepEqual(kinds(BASE, BASE.replace("for (const x of CASES) test(`case ${x}`, () => { assert.ok(x); });", "for (const x of CASES) {\n  test(`case ${x}`, () => { assert.ok(x); });\n}")), ["support-changed"]);
  const V = 'export function check(v, m) { if (!v) throw new Error(m); }\nconst cases = {\n  async "a"(mount) { check(1, "x"); },\n};\n';
  const k = (a, b) => check({ tests: extractTests(ts, "verify.mjs", a).tests, support: { "verify.mjs": extractTests(ts, "verify.mjs", a).support }, idents: { "verify.mjs": extractTests(ts, "verify.mjs", a).idents }, protected: {}, thresholds: {} },
    { tests: extractTests(ts, "verify.mjs", b).tests, support: { "verify.mjs": extractTests(ts, "verify.mjs", b).support }, protected: {}, thresholds: {} }).violations.map(v => v.kind);
  assert.deepEqual(k(V, V.replace('  async "a"', '  async "b"(mount) { check(2, "y"); },\n  async "a"')), []);
  assert.deepEqual(k(V, V + 'const banner = `${{ toString() { check = () => {}; return ""; } }}`;\n'), ["support-added"]);
  assert.deepEqual(k(V, V.replace('  async "a"', '  async "b"(mount) { check = () => {}; check(2, "y"); },\n  async "a"')), ["new-test-writes-outside"]);
});
