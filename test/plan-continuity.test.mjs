// The target, cursor and hold must still refer to the same plan entries after overlapping edits.
import { test } from "node:test";
import assert from "node:assert/strict";
import { activeWaypoint, deleteEntry, holdAtPresentPosition, holdAtWaypoint, insertWaypoint, resumePatch, sequencePatch } from "../dist/nav.js";
import { fplMenu } from "../dist/page-menu.js";

const hold = { course: 90, turn: "R", time: 1 };
const points = ["A", "B", "C", "D", "ALT1"].map((id, i) => ({ id, type: "WPT", lat: 33, lon: -112 + i / 10 }));
const base = { points, route: ["A", "B", "C", "D"], activeLeg: 1, vtf: false, airports: [], lat: 33.01, lon: -112, directFrom: null };
const diverted = { ...base, activeLeg: -1, directFrom: { lat: 33, lon: -112, offRoute: points[4] } };

test("a PPOS hold entered in an active hold cannot separate that hold from its fix", () => {
  const old = { ...base, ...holdAtWaypoint(base, 1, hold), activeLeg: 2 };
  const next = { ...old, ...holdAtPresentPosition(old, hold) };
  assert.deepEqual(next.route.slice(0, 3), old.route.slice(0, 3));
  assert.equal(activeWaypoint(next).id, "PPOS1");
  const fly = { ...next, ...sequencePatch(next) };
  assert.equal(activeWaypoint(fly).hold, hold);
  assert.equal(activeWaypoint({ ...fly, ...resumePatch(fly) }).id, "C");
  const removed = deleteEntry(next, 1);
  assert.deepEqual(removed.route.map(r => r.id ?? r), ["A", "PPOS1", "PPOS1", "C", "D"]);
});

test("deleting the last row and rebuilding the plan during a diversion cannot arm sequencing", () => {
  let s = { ...diverted };
  while (s.route.length) s = { ...s, ...deleteEntry(s, 0) };
  assert.equal(s.activeLeg, -1);
  for (const target of points.slice(2, 4)) {
    s = { ...s, ...insertWaypoint(s, s.route.length, target).patch };
    assert.equal(s.activeLeg, -1);
    assert.equal(activeWaypoint(s).id, "ALT1");
    assert.equal(sequencePatch(s), null);
  }
  assert.deepEqual(s.route, ["C", "D"]);
});

test("removing a procedure that was the entire plan preserves off-route guidance", () => {
  for (const kind of ["Approach", "Arrival", "Departure"]) {
    const route = [{ ...points[0], [kind.toLowerCase()]: "FOO1" }];
    const edit = fplMenu(route, -1).find(o => o.label === "Remove " + kind).patch;
    const s = { ...diverted, ...edit };
    assert.deepEqual(s.route, []);
    assert.equal(activeWaypoint(s).id, "ALT1");
    assert.equal(s.activeLeg, -1);
    assert.equal(insertWaypoint(s, 0, points[2]).patch.activeLeg, -1);
  }
});

test("an off-route target cannot sequence even when a host supplies a conflicting active index", () => {
  assert.equal(sequencePatch({ ...diverted, activeLeg: 0 }), null);
});
