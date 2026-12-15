// The pilot guide requires immediate activation (p.228). The exact off-plan return is a WebGlass continuity rule.
import { test } from "node:test";
import assert from "node:assert/strict";
import { activeWaypoint, directToPatch, holdAtPresentPosition, resumePatch, sequencePatch, suspended } from "../dist/nav.js";
import { deleteUsers, moveUser, renameUser } from "../dist/user-wpt.js";
import { drawMap, mapPlan } from "../dist/map.js";
import { legReadout } from "../dist/navigation.js";
import { PfdController } from "../dist/pfd-controller.js";

const hold = { course: 150, turn: "R", time: 1 };
const fix = (id, lon) => ({ id, lat: 0, lon, type: "WPT" });
const alternate = fix("ALT1", 0.6);
const s = { lat: 0, lon: 0.5, magVar: 0, points: [fix("DEPT", 0), fix("DEST", 1), alternate], airports: [],
  route: ["DEPT", "DEST"], activeLeg: 1, vtf: false, directFrom: null };
const diverted = { ...s, ...directToPatch(s, alternate) };
const held = { ...diverted, ...holdAtPresentPosition(diverted, hold) };

test("off-plan PPOS activates the hold without inserting a new leg to the departure", () => {
  assert.deepEqual(held.route, s.route);
  assert.equal(held.activeLeg, -1);
  assert.equal(held.susp, true);
  assert.equal(suspended(held), true);
  assert.equal(sequencePatch(held), null);
  assert.equal(activeWaypoint(held).id, "PPOS1");
  assert.equal(legReadout(held).dtk, hold.course);
  assert.equal(mapPlan(held).active.id, "PPOS1");
  const g = { querySelectorAll: () => [] }; // collect map geometry without measuring text
  drawMap(g, { ...held, range: 5, heading: 0, orientation: "NORTH UP", airspaces: [] }, { x: 0, y: 0, w: 500, h: 500, cx: 250, cy: 250, px: 250 });
  assert.match(g.innerHTML, /<path d="M[^"]+A[^"]+" fill="none" stroke="#ff00ff"/, "magenta racetrack");
});

test("SUSP returns to the saved off-route target from present position, including a replacement hold", () => {
  const next = { ...held, ...holdAtPresentPosition(held, { ...hold, turn: "L" }) };
  const p = new PfdController({ startup: 0 });
  p.set({ ...next, lat: 0.01, lon: 0.51 });
  assert.equal(p.softkeys()[4].label, "SUSP");
  p.input({ control: "SOFTKEY", value: 5 });
  assert.equal(p.state.susp, false);
  assert.equal(p.state.activeLeg, -1);
  assert.deepEqual(activeWaypoint(p.state), alternate);
  assert.deepEqual(p.state.directFrom, { lat: 0.01, lon: 0.51, offRoute: alternate });
  assert.deepEqual(p.state.route, s.route);
  p.destroy();
});

test("PPOS over an inactive plan cannot wake the old departure or a missed approach", () => {
  const inactive = { ...s, activeLeg: -1 };
  const p = { ...inactive, ...holdAtPresentPosition(inactive, hold) };
  const resumed = { ...p, ...resumePatch(p) };
  assert.equal(resumed.susp, false);
  assert.equal(resumed.activeLeg, -1);
  assert.equal(activeWaypoint(resumed), undefined);
  assert.deepEqual(resumed.route, s.route);
});

test("a diversion cannot resurrect a deleted user waypoint or ignore its edits during a hold", () => {
  const a = { ...held, ...renameUser(held, "ALT1", "ALT2") };
  const b = { ...a, ...moveUser(a, "ALT2", { lat: 0, lon: 0.7 }) };
  assert.deepEqual(activeWaypoint({ ...b, ...resumePatch(b) }), fix("ALT2", 0.7));
  const c = { ...b, ...deleteUsers(b, ["ALT2"]) };
  assert.equal(suspended(c), true);
  assert.equal(activeWaypoint({ ...c, ...resumePatch(c) }), undefined);
  assert.equal(activeWaypoint({ ...held, ...deleteUsers(held, ["PPOS1"]) }).id, "ALT1");
});
