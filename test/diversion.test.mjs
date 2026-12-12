import { test } from "node:test";
import assert from "node:assert/strict";
import { activeWaypoint, cancelDirectTo, directToPatch, sequencePatch } from "../dist/nav.js";
import { drawMap, symbolPoints } from "../dist/map.js";
import { MfdController } from "../dist/mfd-controller.js";
import { PfdController } from "../dist/pfd-controller.js";
import { dataBar, setupDefaults } from "../dist/aux-pages.js";
import { moveUser, renameUser, deleteUsers } from "../dist/user-wpt.js";

const points = ["ABC", "WPONE", "KAAA", "FIXEE", "DVL"].map((id, i) => ({
  id, type: "FIX", lat: 33 + i * 0.05, lon: i < 3 ? -112 : -111.94,
}));
const route = ["ABC", "WPONE", "KAAA"];
const state = { route, points, airports: [], activeLeg: 1, lat: 33.08, lon: -112.03, directFrom: null };
const key = (control, value = 1) => ({ control, value });
const enter = (unit, id) => {
  unit.input(key("DTO"));
  unit.input(key("FMS_OUTER", -1));
  for (const ch of id) unit.input(key("CHAR", ch.charCodeAt(0)));
};

for (const source of ["PFD", "MFD"]) test(source + " diversion keeps the plan and the other unit cancels onto its closest leg", () => {
  const pfd = new PfdController({ startup: 0, onChange: p => mfd.set(p) });
  const mfd = new MfdController({ onChange: p => pfd.set(p) });
  pfd.set(state);
  mfd.set(state);
  const [from, to] = source === "PFD" ? [pfd, mfd] : [mfd, pfd];
  enter(from, "FIXEE");
  const dis = from === mfd ? mfd.current.view().dist : pfd.windowView().dis;
  assert.ok(dis > 6 && dis < 6.4, "the new fix must not retain WPONE's 2.3 nm");
  from.input(key("ENT"));
  from.input(key("ENT"));
  for (const unit of [from, to]) {
    assert.deepEqual(unit.state.route, route);
    assert.equal(unit.state.activeLeg, -1);
    assert.equal(activeWaypoint(unit.state).id, "FIXEE");
    assert.equal(sequencePatch(unit.state), null);
  }
  to.input(key("DTO"));
  assert.equal(to === mfd ? mfd.current.view().id : pfd.windowView().id, "FIXEE");
  to.input(key("MENU"));
  to.input(key("ENT"));
  for (const unit of [from, to]) {
    assert.deepEqual(unit.state.route, route);
    assert.equal(unit.state.activeLeg, 2);
    assert.equal(unit.state.directFrom, null);
    assert.equal(activeWaypoint(unit.state).id, "KAAA");
  }
  mfd.destroy();
  pfd.destroy();
});

test("off-plan user waypoint edits reach the data bar and cannot leave a deleted target", () => {
  const user = { id: "USR1", lat: 33.28, lon: -112.03, type: "WPT" };
  const s = { ...state, points: [...points, user], magVar: 0, engine: { fuelLeft: 10, fuelRight: 10 } };
  Object.assign(s, directToPatch(s, user));
  const fields = () => ["DIS", "BRG"].map(k => dataBar(k, s, 0, setupDefaults()));
  assert.deepEqual(fields(), ["12.0nm", "360°"]);
  Object.assign(s, moveUser(s, "USR1", { lat: 32.98, lon: -112.03 }));
  assert.deepEqual(fields(), ["6.0nm", "180°"]);
  Object.assign(s, renameUser(s, "USR1", "OTHER"));
  assert.equal(activeWaypoint(s).id, "OTHER");
  Object.assign(s, deleteUsers(s, ["OTHER"]));
  assert.equal(s.directFrom, null);
  assert.equal(activeWaypoint(s), undefined);
  assert.deepEqual(s.route, route);
  assert.deepEqual(fields(), ["___nm", "___°"]);
});

test("replacing a standalone direct-to and cancelling does not restore the abandoned target", () => {
  const s = { ...state, route: [] };
  Object.assign(s, directToPatch(s, points[3]));
  Object.assign(s, directToPatch(s, points[4]));
  assert.equal(activeWaypoint(s).id, "DVL");
  Object.assign(s, cancelDirectTo(s));
  assert.deepEqual(s.route, []);
  assert.equal(activeWaypoint(s), undefined);
});

test("changing diversions preserves a loaded approach and never sequences into it", () => {
  const faf = { id: "FINAL", type: "WPT", approach: "ILS 18", role: "FAF", lat: 32.8, lon: -112 };
  const s = { ...state, route: [...route, faf] };
  const first = { ...s, ...directToPatch(s, points[3]) };
  const second = { ...first, ...directToPatch(first, points[4]) };
  assert.equal(activeWaypoint(second).id, "DVL");
  assert.deepEqual(second.route, s.route);
  assert.equal(sequencePatch(second), null);
  assert.equal(cancelDirectTo(second).activeLeg, 2);
  assert.equal(activeWaypoint({ ...second, ...directToPatch(second, faf) }), faf);
});

test("a selection on the second occurrence of a flight plan waypoint uses that occurrence", () => {
  for (const viaMenu of [false, true]) {
    const m = new MfdController();
    m.set({ ...state, route: [...route, "WPONE"] });
    const k = (name, value) => m.input(key(name, value));
    if (viaMenu) {
      k("DTO"); k("FMS_OUTER", -1); k("FMS_INNER", -1); k("FMS_OUTER");
    } else {
      k("FPL"); k("FMS_CRSR");
    }
    for (let i = 0; i < 3; i++) k("FMS_OUTER");
    k(viaMenu ? "ENT" : "DTO");
    k("ENT");
    assert.equal(m.state.activeLeg, 3);
    m.destroy();
  }
});

test("an unknown identifier stays editable and cannot activate the old waypoint", () => {
  for (const unit of [new MfdController(), new PfdController({ startup: 0 })]) {
    unit.set(state);
    enter(unit, "ZZZZZ");
    unit.input(key("ENT"));
    unit.input(key("ENT"));
    const view = unit instanceof MfdController ? unit.current.view() : unit.windowView();
    assert.equal(view.dist ?? view.dis ?? null, null);
    assert.equal(view.act ?? view.onActivate, false);
    assert.equal(unit.state.directFrom, null);
    assert.equal(unit.state.activeLeg, 1);
    unit.destroy();
  }
});

const map = (s) => {
  const g = { querySelectorAll: () => [] };
  drawMap(g, { ...state, range: 10, airspaces: [], heading: 0, orientation: "NORTH UP", ...s },
    { x: 0, y: 0, w: 400, h: 400, cx: 200, cy: 200, px: 200 });
  return [...g.innerHTML.matchAll(/<line [^>]*stroke="(#ff00ff|#ffffff)" stroke-width="2"\/>/g)].map(m => m[1]);
};

test("cancelling with no resolvable leg preserves a loaded plan, including one approach fix", () => {
  const fix = { ...points[1], approach: "RNAV 18", role: "FAF" };
  for (const plan of [["NOFIX", "WPONE", "MISSING"], [fix]]) {
    const s = { ...state, route: plan, activeLeg: plan.length === 1 ? 0 : 1, directFrom: { lat: 33, lon: -112 } };
    const after = { ...s, ...cancelDirectTo(s) };
    assert.deepEqual(after.route, plan);
    assert.equal(after.activeLeg, -1);
    assert.equal(after.directFrom, null);
  }
});

test("classic map: a diversion adds a single magenta leg, pinned even under full declutter", () => {
  const s = { ...state, ...directToPatch(state, points[3]), range: 2000 };
  assert.deepEqual(map(s), ["#ffffff", "#ffffff", "#ff00ff"]);
  assert.ok(symbolPoints(s, 3).some(p => p.id === "FIXEE"));
});

test("classic map: a missing waypoint cannot join unrelated legs or shift the active index", () => {
  const gap = ["ABC", "NOFIX", "WPONE", "KAAA"];
  assert.deepEqual(map({ route: gap, activeLeg: 3 }), ["#ff00ff"]);
  assert.deepEqual(map({ route: gap, activeLeg: 1 }), ["#ffffff"]);
  const airports = [{ id: "KAAA", lat: 33.1, lon: -112 }];
  assert.deepEqual(map({ points: points.slice(0, 2), airports, activeLeg: 2 }), ["#ffffff", "#ff00ff"]);
});
