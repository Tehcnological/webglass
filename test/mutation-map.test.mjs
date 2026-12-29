// Mutation survivors in src/map.ts's DOM-free helpers. Sources: README "MAP SETUP" (heading, track and desired track
// are magnetic and the map adds magVar; AIRWAYS off, all, low or high only), PHAK ch.16 (true = magnetic + east
// variation), the trainer's range list as map.ts records it (500 ft to 2000 nm; 3000 and 5000 ft read 0.5nm and 0.8nm),
// and plain dead-reckoning arithmetic for the track vector.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mapUp, rangeLabel, RANGES, shownAirways, stepRange, trackVectorEnd, trafficRings } from "../dist/map.js";

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg ?? ""}: ${a} vs ${b}`);

test("map orientation: up is the magnetic reference plus east variation, north up is 0 (README MAP SETUP; PHAK ch.16)", () => {
  const s = { heading: 100, track: 110, dtk: 120, magVar: 10 };
  assert.equal(mapUp({ ...s, orientation: "NORTH UP" }), 0);
  assert.equal(mapUp({ ...s, orientation: "HDG UP" }), 110);
  assert.equal(mapUp({ ...s, orientation: "TRACK UP" }), 120);
  assert.equal(mapUp({ ...s, orientation: "DTK UP" }), 130);
  assert.equal(mapUp({ ...s, orientation: "DTK UP", dtk: undefined }), 120, "no DTK: the track");
  assert.equal(mapUp({ ...s, orientation: "TRACK UP", track: undefined }), 110, "no track: the heading");
  assert.equal(mapUp({ heading: 100, orientation: "HDG UP" }), 100, "no variation given");
  assert.equal(mapUp({ ...s, orientation: "HDG UP", up: 33 }), 33, "pan mode's held rotation");
});

test("track vector: groundspeed times time along the true track (dead reckoning; README TRACK VECTOR)", () => {
  const n = trackVectorEnd({ lat: 0, lon: 0, track: 0, groundspeed: 120 }, 1800);
  near(n.lat, 1, 1e-9, "60 nm north is a degree");
  near(n.lon, 0, 1e-9);
  const e = trackVectorEnd({ lat: 60, lon: 0, track: 80, groundspeed: 60, magVar: 10 }, 3600);
  near(e.lat, 60, 1e-9, "magnetic 080 with 10 E is true 090");
  near(e.lon, 2, 1e-9, "60 nm east at 60N is two degrees");
  const w = trackVectorEnd({ lat: 0, lon: 179.9, track: 90, groundspeed: 60, magVar: 0 }, 3600);
  near(w.lon, -179.1, 1e-9, "wraps across the antimeridian");
});

test("map ranges: the trainer's 28, 500 ft to 2000 nm; the knob steps and stops at the ends (map.ts RANGES)", () => {
  assert.equal(RANGES.length, 28);
  near(RANGES[0] * 6076.12, 500, 1e-9);
  assert.equal(RANGES.at(-1), 2000);
  assert.equal(stepRange(5, 1), 8);
  assert.equal(stepRange(5, -1), 3);
  assert.equal(stepRange(2000, 1), 2000);
  assert.equal(stepRange(RANGES[0], -1), RANGES[0]);
  assert.equal(stepRange(4, 1), 5, "from between ranges");
  assert.equal(stepRange(4, -1), 3);
});

test("range labels: feet under 0.4 nm, tenths under 1 nm, whole nm above (map.ts: the Pilot's Guide's range list)", () => {
  assert.equal(rangeLabel(RANGES[0]), "500ft");
  assert.equal(rangeLabel(2000 / 6076.12), "2000ft");
  assert.equal(rangeLabel(3000 / 6076.12), "0.5nm");
  assert.equal(rangeLabel(5000 / 6076.12), "0.8nm");
  assert.equal(rangeLabel(1), "1nm");
  assert.equal(rangeLabel(1.5), "1.5nm");
});

test("airways: off, all, low only or high only, each within its range (README MAP SETUP, Airways group)", () => {
  const all = [{ id: "J1", type: "HI", points: [] }, { id: "V1", type: "LO", points: [] }];
  assert.deepEqual(shownAirways(all, 0, 10), []);
  assert.deepEqual(shownAirways(all, 1, 10).map((a) => a.id), ["V1", "J1"], "low drawn under high");
  assert.deepEqual(shownAirways(all, 2, 10).map((a) => a.id), ["V1"]);
  assert.deepEqual(shownAirways(all, 3, 10).map((a) => a.id), ["J1"]);
  assert.deepEqual(shownAirways(all, 1, 200).map((a) => a.id), ["V1", "J1"], "200 nm: both");
  assert.deepEqual(shownAirways(all, 1, 300).map((a) => a.id), ["J1"], "past the low limit");
  assert.deepEqual(shownAirways(all, 1, 500), []);
});

test("traffic rings: the inner ring is the step below, none at the first (map.ts trafficRings, the trainer)", () => {
  assert.deepEqual(trafficRings(0), { inner: null, outer: "1nm" });
  assert.deepEqual(trafficRings(2), { inner: "2nm", outer: "6nm" });
});
