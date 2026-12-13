import { test } from "node:test";
import assert from "node:assert/strict";
import { MfdController } from "../dist/mfd-controller.js";

function plan(route = [], activeLeg = 1, extra = {}) {
  const m = new MfdController({});
  const points = ["ABC", "FIXEE", "KAAA", "USER01", "WPONE"].map((id, i) => ({
    id, type: ["VOR", "FIX", "APT", "WPT", "WPT"][i], lat: 33 + i * 0.1, lon: -112,
  }));
  m.set({ route, activeLeg, points, ...extra });
  const key = (control, value = 1) => m.input({ control, value });
  const type = (id) => { for (const ch of id) key("CHAR", ch.charCodeAt(0)); };
  key("FPL");
  key("FMS_CRSR");
  return { m, key, type };
}

test("FPL shortcut preview and insertion preserve the selected procedure fix despite a duplicate database ID", () => {
  const other = { id: "ABC", type: "FIX", lat: 36, lon: -113, approach: "RNAV 22", role: "IF" };
  const { m, key } = plan(["KAAA", other], 0);
  key("FMS_INNER", -1);
  key("FMS_OUTER"); key("FMS_OUTER");
  const v = m.current.view();
  assert.equal(v.sub.sel, 1);
  assert.equal(v.point.lat, 36);
  key("ENT");
  const added = m.state.route[0];
  assert.equal(added.lat, 36);
  assert.equal(added.approach, undefined);
  assert.equal(m.state.route[2], other);
  m.destroy();
});

test("MFD FPL: build a plan starting on the blank row, then append without moving the cursor", () => {
  const { m, key, type } = plan();
  for (const [i, id] of ["ABC", "FIXEE", "USER01", "KAAA"].entries()) {
    key("FMS_INNER");
    assert.equal(m.current.view().entry.editing, false, "clockwise opens a blank identifier");
    type(id);
    assert.equal(m.current.view().point?.id, id, "preview the exact fix before ENT");
    key("ENT");
    assert.equal(m.current.sel, i + 1);
    assert.equal(m.state.activeLeg, i === 0 ? 0 : 1);
    assert.equal(m.state.route[i], id);
  }
  assert.deepEqual(m.state.route, ["ABC", "FIXEE", "USER01", "KAAA"]);
  m.destroy();
});

test("MFD FPL: a keyboard key starts entry before the highlighted row and keeps the active target", () => {
  const { m, key, type } = plan(["ABC", "WPONE", "KAAA"]);
  key("FMS_OUTER");
  type("FIXEE");
  assert.equal(m.current.view().point?.id, "FIXEE");
  key("ENT");
  assert.deepEqual(m.state.route, ["ABC", "FIXEE", "WPONE", "KAAA"]);
  assert.equal(m.current.selected(), "WPONE");
  assert.equal(m.state.activeLeg, 2);
  m.destroy();
});

test("MFD FPL: editing a valid identifier into an unknown one cannot accept the old fix", () => {
  const { m, key, type } = plan(["ABC", "KAAA"]);
  type("FIXEE");
  key("CHAR", 8);
  type("Z");
  assert.equal(m.current.view().point, null);
  key("ENT");
  assert.equal(m.current.name, "WaypointEntry");
  assert.equal(m.current.view().entry.value.replaceAll("_", ""), "FIXEZ");
  assert.deepEqual(m.state.route, ["ABC", "KAAA"]);
  key("CLR");
  assert.equal(m.current.view().entry.editing, false);
  key("CLR");
  assert.equal(m.current.name, "ActiveFlightPlanNarrow");
  m.destroy();
});

test("MFD FPL: a changed insertion point invalidates a pending entry", () => {
  const { m, key, type } = plan(["ABC", "KAAA"]);
  key("FMS_OUTER");
  key("FMS_INNER");
  type("FIXEE");
  m.set({ route: ["ABC", "WPONE", "KAAA"] });
  key("ENT");
  assert.deepEqual(m.state.route, ["ABC", "WPONE", "KAAA"]);
  assert.equal(m.current.name, "ActiveFlightPlanNarrow");
  m.destroy();
});

test("MFD FPL: a hold stays with its fix, the preceding fix can move, and a direct origin is preserved", () => {
  const hold = { id: "ABC", type: "VOR", lat: 33, lon: -112, hold: { course: 30, turn: "L", time: 1 } };
  const from = { lat: 32.6, lon: -112.3 };
  const { m, key, type } = plan(["ABC", hold, "KAAA"], 2, { directFrom: from });
  key("FMS_OUTER");
  type("WPONE");
  key("ENT");
  assert.deepEqual(m.state.route, ["ABC", hold, "WPONE", "KAAA"]);
  assert.equal(m.state.activeLeg, 3);
  assert.deepEqual(m.state.directFrom, from);
  m.destroy();
});

test("MFD FPL: counterclockwise opens the submenu, ENT takes a user waypoint, LOAD stays inactive", () => {
  const { m, key } = plan(["ABC", "KAAA"], -1);
  key("FMS_INNER", -1);
  for (let i = 0; i < 3; i++) key("FMS_INNER");
  key("FMS_OUTER");
  assert.equal(m.current.view().sub.items[0], "USER01");
  key("ENT");
  assert.deepEqual(m.state.route, ["USER01", "ABC", "KAAA"]);
  assert.equal(m.state.activeLeg, -1);
  m.destroy();
});
