// Cessna Nav III Pilot's Guide pp.196-197 and 201-202. PFD flight-plan entry needs no initial cursor push.
import { test } from "node:test";
import assert from "node:assert/strict";
import { PfdController } from "../dist/pfd-controller.js";
import { MfdController } from "../dist/mfd-controller.js";

const points = ["ABC", "FIXEE", "KAAA", "USER01", "WPONE"].map((id, i) => ({
  id, type: ["VOR", "FIX", "APT", "WPT", "WPT"][i], lat: 33 + i * .1, lon: -112,
}));
function plan(route = [], activeLeg = 1) {
  const changes = [];
  const m = new MfdController({ onChange: patch => p.set(patch) });
  const p = new PfdController({ startup: 0, onChange: patch => { changes.push(patch); m.set(patch); } });
  for (const c of [m, p]) c.set({ points, route, activeLeg });
  const key = (control, value = 1) => p.input({ control, value });
  const type = id => { for (const ch of id) key("CHAR", ch.charCodeAt(0)); };
  key("FPL");
  return { p, m, key, type, changes, close: () => { p.destroy(); m.destroy(); } };
}

test("PFD FPL: start on an empty plan and append on each ENT without moving the cursor", () => {
  const { p, m, key, type, close } = plan();
  assert.equal(p.fplView()?.sel, 0);
  assert.equal(p.fplView().active, -1, "no arrow on a blank row");
  for (const [i, id] of ["ABC", "FIXEE", "USER01", "KAAA"].entries()) {
    key("FMS_INNER");
    assert.equal(p.windowView().kind, "ENTRY");
    assert.equal(p.windowView().entry.editing, false);
    type(id);
    assert.equal(p.windowView().point.id, id);
    key("ENT");
    assert.equal(p.fplView().sel, i + 1);
    assert.equal(p.state.activeLeg, i === 0 ? 0 : 1);
    assert.equal(m.state.route[i], id);
  }
  assert.deepEqual(p.state.route, ["ABC", "FIXEE", "USER01", "KAAA"]);
  key("FMS_CRSR");
  assert.equal(p.fplView().sel, null);
  assert.equal(p.fplView().rows.length, 4);
  type("ABC");
  assert.equal(p.windowView(), null);
  close();
});

test("PFD FPL: knob entry before an active waypoint preserves the target, then USER and RECENT work", () => {
  const { p, m, key, close } = plan(["WPONE", "KAAA"]);
  key("FMS_INNER"); key("FMS_INNER"); // blank then A
  for (const n of [2, 3]) { key("FMS_OUTER"); for (let i = 0; i < n; i++) key("FMS_INNER"); }
  assert.equal(p.windowView()?.point.id, "ABC");
  key("ENT");
  assert.deepEqual(m.state.route, ["WPONE", "ABC", "KAAA"]);
  assert.equal(p.state.activeLeg, 2);
  key("FMS_INNER", -1);
  for (let i = 0; i < 3; i++) key("FMS_INNER");
  key("FMS_OUTER");
  assert.equal(p.windowView().sub.items[0], "USER01");
  key("ENT");
  key("FMS_INNER", -1);
  key("FMS_INNER", -1);
  assert.deepEqual(p.windowView().sub.items, ["USER01", "ABC"]);
  key("CLR");
  assert.equal(p.windowView().sub.open, false);
  key("CLR");
  assert.deepEqual(m.state.route, ["WPONE", "ABC", "USER01", "KAAA"]);
  assert.equal(m.state.activeLeg, 3);
  close();
});

test("PFD FPL: editing an ID into an unknown one and cancelling or closing FPL cannot commit", () => {
  const { p, m, key, type, changes, close } = plan(["ABC", "KAAA"]);
  type("FIXEE"); key("CHAR", 8); type("Z"); key("ENT");
  assert.equal(p.windowView()?.entry.value, "FIXEZ_");
  assert.equal(p.windowView().point, null);
  key("CLR");
  assert.equal(p.windowView().entry.editing, false);
  type("USER01"); key("FPL"); key("ENT");
  assert.equal(p.windowView(), null);
  assert.equal(p.fplView(), null);
  assert.deepEqual(m.state.route, ["ABC", "KAAA"]);
  assert.deepEqual(changes, []);
  close();
});

test("PFD FPL: a moved insertion point follows an unrelated MFD edit, a changed one is rejected", () => {
  for (const conflicting of [true, false]) {
    const { p, m, key, type, changes, close } = plan(["ABC", "KAAA"]);
    type("FIXEE");
    const route = conflicting ? ["ABC", "WPONE", "KAAA"] : ["WPONE", "ABC", "KAAA"];
    m.change({ route, activeLeg: 2 });
    key("ENT");
    assert.equal(changes.length, conflicting ? 0 : 1);
    assert.deepEqual(p.state.route, conflicting ? route : ["WPONE", "ABC", "FIXEE", "KAAA"]);
    assert.equal(p.state.route[p.state.activeLeg], "KAAA");
    close();
  }
});

test("PFD FPL: a blank insertion row can neither remove a waypoint nor activate a leg", () => {
  const { p, key, changes, close } = plan(["ABC", "KAAA"]);
  key("FMS_OUTER");
  key("CLR");
  assert.equal(p.windowView(), null);
  key("MENU");
  assert.equal(p.windowView().options[0].enabled, false);
  key("CLR"); key("DTO");
  assert.equal(p.windowView().id, "KAAA", "default to active waypoint without a selected fix");
  assert.deepEqual(changes, []);
  close();
});
