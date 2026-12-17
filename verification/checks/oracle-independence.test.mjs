// Oracle independence: nothing under verification/oracles/ or verification/vectors/ may import or name the
// library's source, build output or Vue components, so the expected values cannot come from the code under test.
// Also checks that the attitude and VSI vectors still agree with the oracle that produced them.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import * as O from "../oracles/attitude-vsi/oracle.mjs";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));
const DIRS = ["verification/oracles", "verification/vectors"];
// A path segment src/, dist/ or vue/ at a path start or after a separator, quote, dot segment or space.
const FORBIDDEN = /(^|[\s"'`(\[=,:/.])(src|dist|vue)\//m;

function files(dir) {
  return readdirSync(dir).flatMap(n => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? files(p) : [p];
  });
}

test("the forbidden-reference pattern catches imports, fetches and prose, and spares other paths", () => {
  for (const hit of [`import x from "../../dist/glass-pfd.js"`, "see src/vsi.ts", "fetch('vue/Glass.vue')", "require('./dist/x')", "[a](src/a.ts)"])
    assert.match(hit, FORBIDDEN, hit);
  for (const miss of ["verification/vectors/attitude-vsi.json", "test/browser/oracle.html", "redistributable", "subsrc/x", "the build output"])
    assert.doesNotMatch(miss, FORBIDDEN, miss);
});

test("oracles and vectors do not import or reference src/, dist/ or vue/", () => {
  const all = DIRS.flatMap(d => files(join(ROOT, d)));
  assert.ok(all.some(f => f.endsWith("oracle.mjs")) && all.some(f => f.endsWith(".json")), "oracle and vector files present");
  const offenders = all.filter(f => FORBIDDEN.test(readFileSync(f, "utf8"))).map(f => relative(ROOT, f));
  assert.deepEqual(offenders, []);
});

test("every browser check a spec item names exists in the oracle checks", () => {
  const cases = readFileSync(join(ROOT, "test/browser/oracle-attitude-vsi.mjs"), "utf8");
  for (const item of O.SPEC) for (const name of item.checks) assert.ok(cases.includes(JSON.stringify(name)), `${item.id}: ${name}`);
  assert.ok(O.SPEC.filter(i => !i.checks.length).every(i => i.unchecked), "an item without checks says why");
});

test("attitude and VSI vectors agree with the oracle", () => {
  const V = JSON.parse(readFileSync(join(ROOT, "verification/vectors/attitude-vsi.json"), "utf8"));
  const num = v => (typeof v === "string" ? Number(v) : v);
  for (const v of [...V.attitude.horizonRotation, ...V.attitude.rollScale])
    assert.equal(O.angleDiff(O.horizonScreenAngle(v.roll), v.angle), 0, `roll ${v.roll}`);
  for (const v of V.attitude.declutter) {
    let prev = false;
    for (const [p, b] of v.seq) prev = O.declutterExpected(num(p), num(b), prev, !v.failed?.attitude);
    assert.equal(prev, v.expect, JSON.stringify(v.seq));
  }
  for (const v of V.vsi.readout) {
    assert.equal(O.vsiReadoutShown(num(v.vsi)), v.shown, `readout ${v.vsi}`);
    assert.equal(O.vsiReadoutValue(num(v.vsi)), v.value, `value ${v.vsi}`);
  }
  for (const v of V.vsi.vsBug) assert.equal(O.vsReference(v.vsi), v.reference, `reference ${v.vsi}`);
  for (const p of ["classic", "nxi"]) {
    const marks = O.expectedPitchMarks(p);
    for (const d of V.attitude.pitchReading[p]) assert.ok(d === 0 || marks.includes(d), `pitch reading ${d} is a mark of ${p}`);
  }
  assert.deepEqual(O.expectedRollTicks(), [-60, -45, -30, -20, -10, 10, 20, 30, 45, 60]);
  assert.deepEqual(O.vsiTicks(), [2000, 1500, 1000, 500, -500, -1000, -1500, -2000]);
  assert.equal(O.shortBank(350), -10);
  assert.ok(Number.isNaN(O.shortBank(NaN)));
});
