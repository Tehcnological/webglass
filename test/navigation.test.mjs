// The cockpit hosts need the same inputs for the PFD header, GPS bearing, MFD data bar and the coupled course.
import { test } from "node:test";
import assert from "node:assert/strict";
import { courseReadout, legReadout } from "../dist/navigation.js";
import { directToPatch, cancelDirectTo, sequencePatch } from "../dist/nav.js";

const fix = (id, lat, lon) => ({ type: "WPT", id, lat, lon });
const s = {
  route: ["A", "B", "C"], points: [fix("A", 0, -1), fix("B", 0, 0), fix("C", 1, 0)],
  airports: [], lat: -0.5, lon: 0, magVar: 10, groundspeed: 120, activeLeg: 1, directFrom: null,
};
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-7, `${a} vs ${b}`);

test("GPS, OBS and a radio use the same selected course on the HSI and AFCS", () => {
  const flight = { ...s, course: 253, cdiSource: "GPS" };
  const auto = courseReadout(flight);
  near(auto.course, 80);
  assert.equal(auto.cdiValid, true);
  assert.equal(auto.leg.to, "B");
  assert.equal(courseReadout({ ...flight, obs: true }).course, 253);
  assert.equal(courseReadout({ ...flight, cdiSource: "NAV2" }).course, 253);
  const off = courseReadout({ ...flight, ...directToPatch(s, fix("X", -1.5, 0)) });
  near(off.course, 170);
  assert.equal(off.leg.to, "X");
  for (const broken of [{ activeLeg: -1 }, { points: [] }, { route: [] }]) {
    const g = courseReadout({ ...flight, ...broken });
    assert.equal(g.leg, null);
    assert.equal(g.cdiValid, false);
    assert.equal(Number.isNaN(g.course), true);
    assert.equal(courseReadout({ ...flight, ...broken, obs: true }).cdiValid, false);
  }
});

test("manual fixtures without a plan and explicit host data fields keep their values", () => {
  const manual = courseReadout({ course: 299, cdiSource: "GPS" });
  assert.equal(manual.course, 299);
  assert.equal(manual.cdiValid, true);
  const a = courseReadout({ ...s, course: 299, cdiSource: "GPS", dtk: 0, ete: null });
  assert.equal(a.course, 0);
  assert.equal(a.ete, null);
  assert.equal(a.cdiValid, true);
  assert.equal(courseReadout({ ...s, course: 299, cdiSource: "GPS", dtk: null }).cdiValid, false);
  assert.equal(courseReadout({ ...s, course: 10, cdiSource: "OFF" }).cdiValid, false);
});

test("course along the route is independent of the live bearing from the airplane", () => {
  const { leg, dtk, ete } = legReadout(s);
  assert.equal(leg.from, "A");
  assert.equal(leg.to, "B");
  near(leg.dis, 30);
  near(leg.brg, 350);
  near(dtk, 80);
  near(ete, 900);
  assert.equal(legReadout({ ...s, groundspeed: 0 }).ete, null);
});

test("direct-to keeps its original course while the airplane moves, then sequencing retires it", () => {
  const direct = { ...s, ...directToPatch(s, s.points[1]), lat: 0, lon: -0.25 };
  const { leg, dtk, ete } = legReadout(direct);
  assert.equal(leg.from, null);
  near(leg.brg, 80);
  near(dtk, 350);
  near(ete, 450);
  const sequenced = legReadout({ ...direct, ...sequencePatch(direct) });
  assert.equal(sequenced.leg.from, "B");
  assert.equal(sequenced.leg.to, "C");
  near(sequenced.dtk, 350);
});

test("off-plan diversion and cancellation switch all navigation fields together", () => {
  const d = { ...s, ...directToPatch(s, fix("X", -1.5, 0)) };
  const { leg, dtk, ete } = legReadout(d);
  assert.equal(leg.from, null);
  assert.equal(leg.to, "X");
  near(leg.dis, 60);
  near(leg.brg, 170);
  near(dtk, 170);
  near(ete, 1800);
  assert.deepEqual(legReadout({ ...d, ...cancelDirectTo(d) }), legReadout(s));
});

test("blank inactive and unresolved legs, honor an embedded fix and an airport, handle longitude wrap", () => {
  const blank = { leg: null, dtk: null, ete: null };
  for (const patch of [{ route: [] }, { activeLeg: -1 }, { activeLeg: 0 }, { points: [] }, { route: ["X", "B"] },
    { route: ["A", "Z"] }, { lat: NaN }, { magVar: NaN }, { directFrom: { lat: NaN, lon: 0 } }]) {
    assert.deepEqual(legReadout({ ...s, ...patch }), blank);
  }
  const header = legReadout({ ...s, lat: 0, lon: 179.5, route: [fix("D", 0, 179), "KXYZ"],
    airports: [{ id: "KXYZ", lat: 0, lon: -179.5 }] });
  assert.equal(header.leg.from, "D");
  assert.equal(header.leg.to, "KXYZ");
  near(header.leg.dis, 60);
  near(header.dtk, 80);
});

test("a hold uses its magnetic inbound course instead of a zero-length track", () => {
  const hold = { ...s.points[1], hold: { course: 282, turn: "R", time: 1 } };
  const at = legReadout({ ...s, route: ["B", hold] });
  assert.equal(at.dtk, 282);
  assert.equal(at.ete, null);
  assert.equal(legReadout({ ...s, route: ["B", "B"] }).dtk, null);
});
