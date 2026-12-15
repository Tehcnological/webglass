// A flight plan row a window remembers (Remove ...?, ACTIVATE LEG, DIRECT TO, Hold At Waypoint, Create ATK Offset)
// follows the other display's edits to the plan, and goes stale when that row itself changed or went.
import { test } from "node:test";
import assert from "node:assert/strict";
import { FplTool, activateLegConfirm, removeConfirm } from "../dist/fpl-tools.js";
import { followRow, holdAtPresentPosition, isHold } from "../dist/nav.js";
import { MfdController } from "../dist/mfd-controller.js";
import { PfdController } from "../dist/pfd-controller.js";
import { IdEntry } from "../dist/ui.js";

const P = (id, lat, lon, more = {}) => ({ id, type: "FIX", lat, lon, ...more });
const points = [P("BLH", 33.597, -114.761), P("GBN", 32.956, -112.674), P("ABC", 32.6, -111.9), P("DEF", 32.4, -111.5), P("ALT1", 32.9, -112.2)];
const airports = [
  { id: "KPSP", name: "PALM SPRINGS", lat: 33.83, lon: -116.51, runways: [], frequencies: [], approaches: [] },
  { id: "KTUS", name: "TUCSON", lat: 32.12, lon: -110.94, runways: [], frequencies: [], approaches: [] },
];
const dep = (id, lat, lon) => P(id, lat, lon, { departure: "JEEON1" });
const DEPARTURE = [dep("KAIMI", 33.7, -116.3), dep("JEEON", 33.6, -115.9), dep("TEEGE", 33.6, -115.3), dep("BLH", 33.597, -114.761)];
const PLAN = ["KPSP", "ABC", "DEF", "GBN", "ALT1", "ABC", "KTUS"];
const base = { points, airports, lat: 33.83, lon: -116.51, heading: 90, track: 90, groundspeed: 120, magVar: 0, directFrom: null, vtf: false, susp: false, alt: 8000 };
const ids = (route) => route.map((r) => (typeof r === "string" ? r : r.id + (r.hold ? "(H)" : "")));

/** An MFD on its flight plan page, the cursor on row `row` (the knob also stops on a procedure's header row). */
function mfdAt(state, row) {
  const mfd = new MfdController({});
  mfd.set({ ...base, ...state });
  const k = (control, value = 1) => mfd.input({ control, value });
  k("FPL"); k("FMS_CRSR");
  for (let i = 0; i < 2 * row && mfd.current.sel !== row; i++) k("FMS_OUTER", 1);
  assert.equal(mfd.current.sel, row);
  return { mfd, k };
}

const withDeparture = { route: [PLAN[0], ...DEPARTURE, ...PLAN.slice(1)], activeLeg: 1 };

test("two identical adjacent rows make a deletion or insertion ambiguous", () => {
  for (const at of [1, 2]) {
    const saved = { route: ["A", "ABC", "ABC", "B"], at };
    assert.equal(followRow(saved, ["A", "ABC", "B"]), null);
  }
  const saved = { route: ["A", "ABC", "B"], at: 1 };
  assert.equal(followRow(saved, ["A", "ABC", "ABC", "B"]), null);
});

test("an equivalent host copy can reorder properties of the waypoint and its hold", () => {
  const a = P("X", 1, 2, { hold: { course: 280, turn: "R", time: 1 } });
  const b = { type: "FIX", id: "X", lon: 2, lat: 1, hold: { time: 1, turn: "R", course: 280 } };
  const row = { route: [a], at: 0 };
  assert.equal(followRow(row, [b]), 0);
  assert.equal(followRow(row, [{ ...b, hold: { ...b.hold, turn: "L" } }]), null);
});

test("an entry between repeated pairs stays in its original gap after the other unit removes earlier legs", () => {
  const { mfd, k } = mfdAt({ route: ["KPSP", "BLH", "GBN", "ABC", "DEF", "ABC", "DEF", "KTUS"], activeLeg: 4 }, 4);
  for (const ch of "ALT1") k("CHAR", ch.charCodeAt(0));
  mfd.set({ route: ["KPSP", "ABC", "DEF", "ABC", "DEF", "KTUS"], activeLeg: 2 });
  k("ENT");
  assert.deepEqual(mfd.state.route, ["KPSP", "ABC", "ALT1", "DEF", "ABC", "DEF", "KTUS"]);
  assert.equal(mfd.state.activeLeg, 3);
  mfd.destroy();
});

test("followRow: rows before and after the other display's edit follow it; the edited row goes stale", () => {
  const row = (at) => ({ route: ["A", "B", "C", "D"], at });
  assert.equal(followRow(row(2), ["A", "X", "B", "C", "D"]), 3, "inserted before: moves down");
  assert.equal(followRow(row(1), ["A", "B", "X", "C", "D"]), 1, "inserted after: stays");
  assert.equal(followRow(row(1), ["A", "C", "D"]), null, "deleted");
  assert.equal(followRow(row(3), ["A", "C", "D"]), 2);
  // Repeated identifiers: the occurrence, not the first or the same index.
  assert.equal(followRow({ route: ["K", "Q", "R", "A", "B", "A", "Z"], at: 3 }, ["K", "A", "B", "A", "Z"]), 1);
  // An equal plan the host sends again, as new objects, keeps the row.
  const fix = P("ABC", 1, 2, { departure: "X" });
  assert.equal(followRow({ route: ["K", fix, "Z"], at: 1 }, JSON.parse(JSON.stringify(["K", fix, "Z"]))), 1);
  // Stale stays stale; each call rebases on the plan it saw.
  const r = row(2);
  assert.equal(followRow(r, ["A", "X", "B", "C", "D"]), 3);
  assert.equal(followRow(r, ["A", "X", "B", "C", "Y", "D"]), 3);
  assert.equal(followRow(r, ["A", "X", "B", "Y", "D"]), null);
  assert.equal(followRow(r, ["A", "X", "B", "C", "Y", "D"]), null);
});

test("MFD CLR Remove ABC? removes the ABC the pilot chose after the PFD removes the departure", () => {
  const { mfd, k } = mfdAt(withDeparture, 5);
  k("CLR");
  assert.ok(mfd.windows.fplTool.view().rows.some((r) => r.label === "Remove ABC?"));
  mfd.set({ route: [...PLAN], activeLeg: 1 }); // the PFD's Remove Departure, through the host
  k("ENT");
  assert.deepEqual(ids(mfd.state.route), ["KPSP", "DEF", "GBN", "ALT1", "ABC", "KTUS"]);
});

test("MFD CLR Remove ABC? does nothing once the other display removed that ABC", () => {
  const { mfd, k } = mfdAt({ route: [...PLAN], activeLeg: 1 }, 5);
  k("CLR");
  mfd.set({ route: ["KPSP", "ABC", "DEF", "GBN", "ALT1", "KTUS"] });
  k("ENT");
  assert.deepEqual(ids(mfd.state.route), ["KPSP", "ABC", "DEF", "GBN", "ALT1", "KTUS"]);
});

test("MFD CLR Remove ABC? survives an equal plan sent again by the host", () => {
  const { mfd, k } = mfdAt(withDeparture, 5);
  k("CLR");
  mfd.set({ route: JSON.parse(JSON.stringify(mfd.state.route)) });
  k("ENT");
  assert.deepEqual(ids(mfd.state.route), ["KPSP", "KAIMI", "JEEON", "TEEGE", "BLH", "DEF", "GBN", "ALT1", "ABC", "KTUS"]);
});

test("ACTIVATE LEG activates the occurrence the pilot chose", () => {
  const s = { ...base, route: ["K", "Q", "R", "ABC", "DEF", "ABC", "DEF"], activeLeg: 1 };
  const c = activateLegConfirm(s, 4);
  assert.equal(c.patch({ ...s, route: ["K", "ABC", "DEF", "ABC", "DEF"] }).activeLeg, 2);
  assert.equal(c.patch({ ...s, route: ["K", "Q", "R", "ABC", "X", "DEF", "ABC", "DEF"] }), null, "split by an insertion");
  const r = removeConfirm(s, 3);
  assert.deepEqual(r.patch({ ...s, route: ["K", "ABC", "DEF", "ABC", "DEF"] }).route, ["K", "DEF", "ABC", "DEF"]);
});

test("MFD DIRECT TO from a plan row goes to that row after the PFD removes the departure", () => {
  const { mfd, k } = mfdAt(withDeparture, 5);
  k("DTO");
  assert.equal(mfd.windows.directTo.view().point?.id, "ABC");
  mfd.set({ route: [...PLAN], activeLeg: 1 });
  k("ENT");
  assert.equal(mfd.state.activeLeg, 1, "the first ABC, not the second at the old row index");
});

test("MFD DIRECT TO from a plan row the other display removed activates nothing", () => {
  const { mfd, k } = mfdAt({ route: [...PLAN], activeLeg: 1 }, 5);
  k("DTO");
  mfd.set({ route: ["KPSP", "ABC", "DEF", "GBN", "ALT1", "KTUS"] });
  assert.equal(mfd.windows.directTo.view().point, undefined);
  assert.equal(mfd.windows.directTo.view().onActivate, false);
  k("ENT");
  assert.equal(mfd.state.activeLeg, 1);
  assert.equal(mfd.state.directFrom, null);
});

const tool = () => new FplTool(new IdEntry(null, 5));
const plan2 = { ...base, lat: 32.8, lon: -112.5, route: ["KPSP", "ABC", "DEF", "KTUS"], activeLeg: 1 };
const H = { course: 90, turn: "R", time: 1 };
const ppos = (s) => ({ ...s, ...holdAtPresentPosition(s, H) });

test("Hold At Waypoint keeps its fix while the other display holds at present position: no hold after a hold", () => {
  const t = tool();
  t.open("Hold At Waypoint", plan2, 2);
  const now = ppos(plan2);
  assert.equal(t.rows(now).find((r) => r.label === "WAYPOINT").value, "DEF");
  for (let i = 0; i < 5; i++) t.ent(now);
  const r = t.ent(now);
  assert.ok(r.close);
  const route = r.patch.route;
  assert.deepEqual(ids(route), ["KPSP", "PPOS1", "PPOS1(H)", "ABC", "DEF", "DEF(H)", "KTUS"]);
  assert.ok(!route.some((e, i) => isHold(e) && isHold(route[i + 1])));
});

test("Hold At Waypoint on a fix the other display removed loads nothing", () => {
  const t = tool();
  t.open("Hold At Waypoint", plan2, 2);
  const now = { ...plan2, route: ["KPSP", "ABC", "KTUS"] };
  assert.equal(t.rows(now).find((r) => r.label === "WAYPOINT").value, "");
  for (let i = 0; i < 5; i++) t.ent(now);
  assert.deepEqual(t.ent(now), { close: true });
});

test("Create ATK Offset keeps its waypoint while the other display edits the plan", () => {
  const t = tool();
  t.open("Create ATK Offset Waypoint", plan2, 2);
  const now = ppos(plan2);
  assert.equal(t.rows(now).find((r) => r.label === "WAYPOINT").value, "DEF");
  const r = t.ent(now);
  assert.deepEqual(ids(r.patch.route), ["KPSP", "PPOS1", "PPOS1(H)", "ABC", "DEF", "DEF+1", "KTUS"]);
  const gone = tool();
  gone.open("Create ATK Offset Waypoint", plan2, 2);
  const del = { ...plan2, route: ["KPSP", "ABC", "KTUS"] };
  assert.equal(gone.rows(del).find((r) => r.label === "WAYPOINT").value, "");
  assert.deepEqual(gone.ent(del), { close: true });
});

/** A PFD with DIRECT TO open on the active waypoint. */
function pfdDto(state) {
  const pfd = new PfdController({ startup: 0 });
  pfd.set({ ...base, ...state });
  const k = (control, value = 1) => pfd.input({ control, value });
  k("DTO");
  return { pfd, k };
}

test("PFD DIRECT TO follows the active waypoint's row when the MFD inserts before it", () => {
  const { pfd, k } = pfdDto({ route: ["KPSP", "BLH", "GBN", "KTUS"], activeLeg: 2, lat: 33.2, lon: -114 });
  assert.equal(pfd.windowView().id, "GBN");
  pfd.set({ route: ["KPSP", "ABC", "BLH", "GBN", "KTUS"], activeLeg: 3 });
  assert.equal(pfd.windowView().act, true);
  k("ENT");
  assert.equal(pfd.ui.window, null);
  assert.equal(pfd.state.activeLeg, 3);
  assert.deepEqual(pfd.state.directFrom, { lat: 33.2, lon: -114 });
});

test("PFD DIRECT TO on a row the MFD removed shows no waypoint and no live ACTIVATE", () => {
  const { pfd, k } = pfdDto({ route: ["KPSP", "BLH", "GBN", "KTUS"], activeLeg: 2, lat: 33.2, lon: -114 });
  pfd.set({ route: ["KPSP", "BLH", "KTUS"] });
  assert.equal(pfd.windowView().act, false);
  assert.equal(pfd.windowView().crs, null);
  k("ENT");
  assert.equal(pfd.state.directFrom, null);
});
