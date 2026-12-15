// The Classic PFD's flight plan window cursor (Nav III Pilot's Guide pp.190, 201, 214, 222): the large FMS knob selects
// a row without a push ("not required on the PFD"), the push removes the cursor, and the selected row, apart from the
// active leg, is what DIRECT TO, CLR and the PAGE MENU's Activate Leg act on, as the other display edits the plan.
import { test } from "node:test";
import assert from "node:assert/strict";
import { PfdController } from "../dist/pfd-controller.js";
import { NXI } from "../dist/nxi/profile.js";

const P = (id, lat, lon, more = {}) => ({ id, type: "FIX", lat, lon, ...more });
const points = [P("BLH", 33.597, -114.761), P("GBN", 32.956, -112.674), P("ABC", 32.6, -111.9), P("DEF", 32.4, -111.5), P("ALT1", 32.9, -112.2)];
const airports = [
  { id: "KPSP", name: "PALM SPRINGS", lat: 33.83, lon: -116.51, runways: [], frequencies: [], approaches: [] },
  { id: "KTUS", name: "TUCSON", lat: 32.12, lon: -110.94, runways: [], frequencies: [], approaches: [] },
];
const base = { points, airports, lat: 33.83, lon: -116.51, heading: 90, magVar: 0, directFrom: null, vtf: false, susp: false, alt: 8000 };
const PLAN = ["KPSP", "ABC", "DEF", "GBN", "ALT1", "ABC", "KTUS"];
const ids = (route) => route.map((r) => (typeof r === "string" ? r : r.id));

/** A PFD with its flight plan window open, the cursor moved `rows` from the active waypoint. */
function fpl(state = {}, rows = 0, profile) {
  const pfd = new PfdController({ startup: 0 }, profile);
  pfd.set({ ...base, route: [...PLAN], activeLeg: 1, ...state });
  const k = (control, value = 1) => pfd.input({ control, value });
  k("FPL");
  for (let i = 0; i < Math.abs(rows); i++) k("FMS_OUTER", Math.sign(rows));
  return { pfd, k, sel: () => pfd.fplView()?.sel };
}
const toolLabels = (pfd) => pfd.windowView().rows.map((r) => r.label);

test("FPL opens with the cursor on the active waypoint; the large knob moves it, the arrow stays on the active leg", () => {
  const { pfd, k, sel } = fpl({ activeLeg: 2 });
  assert.deepEqual([sel(), pfd.fplView().active], [2, 2]);
  k("FMS_OUTER", 1);
  k("FMS_OUTER", 1);
  assert.deepEqual([sel(), pfd.fplView().active, pfd.state.activeLeg], [4, 2, 2], "selection only, no navigation change");
  for (let i = 0; i < 10; i++) k("FMS_OUTER", 1);
  assert.equal(sel(), PLAN.length, "stops on the blank entry row (Nav III pp.196-197)");
  assert.equal(pfd.fplView().rows[sel()].ID, "______");
  k("FMS_OUTER", -1);
  assert.equal(sel(), PLAN.length - 1, "one turn back to the last waypoint");
  for (let i = 0; i < 10; i++) k("FMS_OUTER", -1);
  assert.equal(sel(), 0, "stops on the first row");
  k("FMS_INNER", 1); // waypoint entry is not this test's: the selection is not moved by it
  assert.equal(sel(), 0);
});

test("pushing the FMS knob removes the cursor; pushing it again brings it back on the active waypoint", () => {
  const { pfd, k, sel } = fpl({}, 3);
  assert.equal(sel(), 4);
  k("FMS_CRSR");
  assert.equal(sel(), null);
  k("FMS_OUTER", 1);
  assert.equal(sel(), null, "the large knob does nothing with the cursor off");
  k("CLR");
  assert.equal(pfd.ui.window, null, "nor does CLR ask anything");
  k("FMS_CRSR");
  assert.equal(sel(), 1);
  k("FPL");
  assert.equal(pfd.fplView(), null);
  k("FPL");
  assert.equal(sel(), 1, "reopening starts on the active waypoint again");
});

test("the selection follows the other display's edits; a removed row leaves the cursor in its place", () => {
  const { pfd, sel } = fpl({}, 4); // the second ABC
  assert.equal(sel(), 5);
  pfd.set({ route: ["KPSP", "BLH", ...PLAN.slice(1)], activeLeg: 2 });
  assert.equal(sel(), 6, "an insertion before it moves it down");
  assert.equal(ids(pfd.state.route)[sel()], "ABC");
  pfd.set({ route: ["KPSP", "BLH", "ABC", "DEF", "GBN", "ALT1", "KTUS"] });
  assert.equal(sel(), 6, "its row removed, the cursor stays at the same place");
  pfd.set({ route: ["KPSP", "ABC"], activeLeg: 1 });
  assert.equal(sel(), 1, "clamped to the shorter plan");
  pfd.set({ route: [], activeLeg: 0 });
  assert.deepEqual(pfd.fplView(), { rows: [{ ID: "______", Type: "", DTK: "", DIS: "" }], active: -1, sel: 0, name: "" });
  pfd.set({ route: [...PLAN], activeLeg: 3 });
  assert.equal(sel(), 3, "a plan loaded after the last was deleted starts on its active waypoint");
});

test("DIRECT TO on a selected row goes to that occurrence of a repeated waypoint", () => {
  const { pfd, k } = fpl({}, 4);
  k("DTO");
  assert.equal(pfd.windowView().id, "ABC");
  k("ENT");
  assert.equal(pfd.ui.window, null);
  assert.equal(pfd.state.activeLeg, 5, "the second ABC, not the first");
  assert.ok(pfd.state.directFrom);
});

test("DIRECT TO on a selected row follows it when the other display inserts before it, and acts on nothing once it is removed", () => {
  let { pfd, k } = fpl({}, 4);
  k("DTO");
  pfd.set({ route: ["KPSP", "BLH", ...PLAN.slice(1)], activeLeg: 2 });
  k("ENT");
  assert.equal(pfd.state.activeLeg, 6);
  ({ pfd, k } = fpl({}, 4));
  k("DTO");
  pfd.set({ route: ["KPSP", "ABC", "DEF", "GBN", "ALT1", "KTUS"] });
  assert.equal(pfd.windowView().act, false);
  k("ENT");
  assert.equal(pfd.state.directFrom, null);
  assert.equal(pfd.state.activeLeg, 1);
});

test("CLR asks Remove <IDENT>? for the selected row; OK removes that occurrence, CANCEL keeps it", () => {
  let { pfd, k } = fpl({}, 4);
  k("CLR");
  assert.equal(pfd.ui.window, "TOOL");
  assert.deepEqual(toolLabels(pfd).slice(1), ["Remove ABC?", "YES", "NO"]);
  assert.equal(pfd.state.route.length, PLAN.length, "nothing removed yet");
  k("ENT");
  assert.deepEqual(ids(pfd.state.route), ["KPSP", "ABC", "DEF", "GBN", "ALT1", "KTUS"]);
  assert.equal(pfd.fplView().sel, 5, "the cursor stays in its place, on the next row");
  ({ pfd, k } = fpl({}, 4));
  k("CLR");
  k("FMS_OUTER", 1); // NO
  k("ENT");
  assert.equal(pfd.ui.window, null);
  assert.deepEqual(ids(pfd.state.route), PLAN);
  ({ pfd, k } = fpl({}, 4));
  k("CLR");
  k("CLR"); // CLR cancels the question
  assert.equal(pfd.ui.window, null);
  assert.deepEqual(ids(pfd.state.route), PLAN);
});

test("CLR's question removes the row the pilot chose after the other display edits the plan", () => {
  const { pfd, k } = fpl({}, 4);
  k("CLR");
  pfd.set({ route: ["KPSP", "BLH", ...PLAN.slice(1)], activeLeg: 2 });
  k("ENT");
  assert.deepEqual(ids(pfd.state.route), ["KPSP", "BLH", "ABC", "DEF", "GBN", "ALT1", "KTUS"]);
});

test("CLR on the FAF or MAP: Invalid flight plan modification, nothing removed", () => {
  const apr = (id, role) => P(id, 32.2, -111, { approach: "RNAV 11L", role });
  const route = ["KPSP", "ABC", apr("IAF", undefined), apr("FAF", "FAF"), apr("MAP", "MAP")];
  const { pfd, k } = fpl({ route }, 2);
  assert.equal(pfd.fplView().sel, 3);
  k("CLR");
  assert.deepEqual(toolLabels(pfd).slice(1), ["Invalid flight plan", "modification.", "OK"]);
  k("ENT");
  assert.equal(pfd.ui.window, null);
  assert.equal(pfd.state.route.length, route.length);
});

test("MENU Activate Leg asks ACTIVATE LEG for the leg into the selected waypoint; ACTIVATE flies it", () => {
  const { pfd, k } = fpl({}, 3); // GBN
  k("MENU");
  const v = pfd.windowView();
  assert.equal(v.options[v.cursor].label, "Activate Leg");
  assert.equal(v.options[v.cursor].enabled, true);
  k("ENT");
  assert.equal(pfd.ui.window, "TOOL");
  assert.deepEqual(toolLabels(pfd), ["ACTIVATE LEG", "GBN → ALT1", "ACTIVATE", "CANCEL"]);
  k("ENT");
  assert.equal(pfd.ui.window, null);
  assert.deepEqual([pfd.state.activeLeg, pfd.state.directFrom], [4, null]);
  assert.deepEqual([pfd.fplView().active, pfd.fplView().sel], [4, 4]);
});

test("Activate Leg is dim with the cursor off or on the first row, and follows the selected pair", () => {
  let { pfd, k } = fpl({}, -1);
  k("MENU");
  assert.equal(pfd.windowView().options.find((o) => o.label === "Activate Leg").enabled, false, "the first row has no leg into it");
  ({ pfd, k } = fpl({}, 1));
  k("FMS_CRSR");
  k("MENU");
  assert.equal(pfd.windowView().options.find((o) => o.label === "Activate Leg").enabled, false, "cursor off");
  ({ pfd, k } = fpl({}, 4)); // DEF -> ... the second ABC (row 5)
  k("MENU");
  k("ENT");
  pfd.set({ route: ["KPSP", "BLH", ...PLAN.slice(1)], activeLeg: 2 });
  k("ENT");
  assert.equal(pfd.state.activeLeg, 6, "the leg the pilot saw, after an insertion before it");
});

test("Hold At Waypoint and Create ATK Offset Waypoint open on the selected waypoint", () => {
  const { pfd, k } = fpl({}, 1); // DEF
  k("MENU");
  const opts = pfd.windowView().options;
  for (const l of ["Hold At Waypoint", "Create ATK Offset Waypoint"]) assert.equal(opts.find((o) => o.label === l).enabled, true, l);
  while (pfd.windowView().options[pfd.ui.cursor].label !== "Hold At Waypoint") k("FMS_OUTER", 1);
  k("ENT");
  assert.equal(pfd.ui.window, "TOOL");
  assert.equal(pfd.windowView().rows.find((r) => r.label === "WAYPOINT").value, "DEF");
});

test("NXi: the Flight Plan window's cursor is on as it opens (NXi Pilot's Guide pp.203, 210) and works as the classic one", () => {
  const { pfd, k, sel } = fpl({}, 0, NXI);
  assert.deepEqual([sel(), pfd.fplView().active], [1, 1]);
  k("FMS_OUTER", 1);
  assert.deepEqual([sel(), pfd.state.activeLeg], [2, 1], "selection only, no navigation change");
  k("MENU");
  for (const l of ["Activate Leg", "Hold At Waypoint", "Create ATK Offset Waypoint"]) {
    assert.equal(pfd.windowView().options.find((o) => o.label === l).enabled, true, l);
  }
});
