// Mutation survivors in src/nav.ts's plan helpers. Sources: README (flight plan menu: "An ATK offset (1 to 999 nm,
// negative before the waypoint)", "Parallel Track (left or right, 1 to 99 nm) ... unavailable on a direct-to, an approach
// leg or a turn over 120 degrees"), the Pilot's Guide's flight plan name (origin / destination), and plain arithmetic
// for longitude wrapping and deep equality.
import { test } from "node:test";
import assert from "node:assert/strict";
import { atkOffset, parallelTrack, planName, sameEntry, wrapLon } from "../dist/nav.js";

test("wrapLon keeps -180..180 and wraps beyond it (geometry)", () => {
  for (const [d, w] of [[0, 0], [180, 180], [-180, -180], [181, -179], [-181, 179], [190, -170], [-190, 170], [359, -1], [721, 1], [-721, -1]]) {
    assert.equal(wrapLon(d), w, String(d));
  }
});

test("plan name: first and last airports, else first and last waypoints (Pilot's Guide, active flight plan title)", () => {
  const apt = (id) => ({ id, type: "APT", lat: 0, lon: 0 });
  const fix = (id) => ({ id, type: "VOR", lat: 0, lon: 0 });
  assert.equal(planName([apt("KPHX"), fix("ABC"), apt("KTUS"), fix("MAP")]), "KPHX / KTUS", "an approach's fixes don't replace the destination");
  assert.equal(planName([fix("ABC"), apt("KPHX"), fix("DEF")]), "ABC / DEF", "one airport: the waypoints");
  assert.equal(planName([undefined, fix("ABC"), undefined, fix("DEF")]), "ABC / DEF", "unknown entries skipped");
  assert.equal(planName([]), "");
  assert.equal(planName([fix("ABC")]), "ABC / ABC");
});

test("sameEntry is deep equality (arithmetic of structures)", () => {
  assert.equal(sameEntry("ABC", "ABC"), true);
  assert.equal(sameEntry({ id: "A", n: { x: 1 } }, { id: "A", n: { x: 1 } }), true);
  assert.equal(sameEntry({ id: "A" }, { id: "B" }), false);
  assert.equal(sameEntry({ id: "A" }, { id: "A", x: 1 }), false);
  assert.equal(sameEntry({ a: undefined }, { b: undefined }), false);
  assert.equal(sameEntry(null, { id: "A" }), false);
  assert.equal(sameEntry({ id: "A" }, null), false);
  assert.equal(sameEntry("A", { 0: "A" }), false);
  assert.equal(sameEntry({ 0: "A" }, "A"), false);
  assert.equal(sameEntry(0, {}), false);
});

const pt = (id, lat, lon, more = {}) => ({ id, type: "FIX", lat, lon, ...more });
const [A, B, C, D] = [pt("A", 0, 0), pt("B", 0, 20), pt("C", 0, 21), pt("D", 1, 21)];
const s = { points: [A, B, C, D], airports: [], route: ["A", "B", "C", "D"], activeLeg: 1, lat: 0, lon: 0.1, directFrom: null };

test("ATK offset is 1 to 999 whole nm (README, Create ATK Offset Waypoint)", () => {
  assert.ok(atkOffset(s, 0, 999), "A to B is 1200 nm: 999 fits");
  assert.equal(atkOffset(s, 0, 1000), null);
  assert.ok(atkOffset(s, 0, 1));
  assert.equal(atkOffset(s, 0, 0), null);
  assert.equal(atkOffset(s, 0, 1.5), null);
  assert.equal(atkOffset(s, 1, -999.5), null);
});

test("no ATK offset at or after the final approach fix, the first fix included (README; Pilot's Guide)", () => {
  const route = [pt("F", 0, 0, { approach: "RNAV", role: "FAF" }), pt("M", 0, 20, { approach: "RNAV", role: "MAP" })];
  assert.equal(atkOffset({ ...s, route, activeLeg: 1 }, 0, 5), null);
});

test("Parallel Track: 1 to 99 nm, not off-plan, not on the approach (README Parallel Track)", () => {
  assert.ok(parallelTrack(s, "R", 99));
  assert.equal(parallelTrack(s, "R", 100), null);
  assert.ok(parallelTrack(s, "L", 1));
  assert.equal(parallelTrack(s, "L", 0), null);
  assert.equal(parallelTrack({ ...s, activeLeg: -1 }, "R", 5), null, "an off-plan direct-to");
  assert.ok(parallelTrack({ ...s, activeLeg: 0 }, "R", 5), "before the first leg: from the start");
  assert.ok(parallelTrack({ ...s, activeLeg: 3 }, "R", 5), "the last leg");
  const apr = { ...s, route: ["A", "B", pt("F", 0, 21, { approach: "RNAV", role: "FAF" }), pt("M", 1, 21, { approach: "RNAV", role: "MAP" })] };
  assert.ok(parallelTrack({ ...apr, activeLeg: 1 }, "R", 5), "en route leg before the approach");
  assert.equal(parallelTrack({ ...apr, activeLeg: 2 }, "R", 5), null, "the leg into the FAF is the approach's");
  assert.equal(parallelTrack({ ...s, route: ["A"], activeLeg: 0 }, "R", 5), null, "no leg");
});
