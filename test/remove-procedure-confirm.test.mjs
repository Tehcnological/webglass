// Classic PAGE MENU Remove Departure / Arrival / Approach: a confirmation listing the procedure, OK or CANCEL (Nav III
// Pilot's Guide, PDF 231, 254, 257, 261). OK removes the procedure as the plan is then; nothing when the other display
// removed it or loaded another in its place.
import { test } from "node:test";
import assert from "node:assert/strict";
import { removeProcConfirm } from "../dist/page-menu.js";
import { MfdController } from "../dist/mfd-controller.js";
import { PfdController } from "../dist/pfd-controller.js";

const P = (id, lat, lon, more = {}) => ({ id, type: "FIX", lat, lon, ...more });
const airports = [
  { id: "KPSP", name: "PALM SPRINGS", lat: 33.83, lon: -116.51, runways: [], frequencies: [], approaches: [] },
  { id: "KTUS", name: "TUCSON", lat: 32.12, lon: -110.94, runways: [], frequencies: [], approaches: [] },
];
const base = { points: [], airports, lat: 33.83, lon: -116.51, heading: 90, track: 90, groundspeed: 120, magVar: 0, directFrom: null, vtf: false, susp: false, alt: 8000 };
const dep = (id, name = "JEEON1") => P(id, 33.6, -115.9, { departure: name });
const arr = (id, name = "ZONNA2") => P(id, 32.5, -111.5, { arrival: name });
const apr = (id, name = "RNAV 11L") => P(id, 32.2, -111, { approach: name, ...(id === "FAF" && { role: "FAF" }) });
const ROUTE = ["KPSP", dep("KAIMI"), dep("JEEON"), "BLH", arr("ZONNA"), arr("TUS"), "KTUS", apr("IAF"), apr("FAF")];
const ids = (route) => route.map((r) => (typeof r === "string" ? r : r.id));
const state = (route = ROUTE, activeLeg = 3) => ({ ...base, route: [...route], activeLeg });

test("a same-name approach for another airport cannot be discarded from an old question", () => {
  const ask = removeProcConfirm("Remove Approach", state());
  const other = ROUTE.map(r => r.approach ? { ...r, lat: r.lat + 1 } : r);
  assert.equal(ask.patch(state(other)), null);
  const inserts = [...ROUTE.slice(0, 8), "ABC", ROUTE[8]];
  assert.deepEqual(ids(ask.patch(state(inserts)).route), [...ids(ROUTE.slice(0, 7)), "ABC"]);
});

test("the question names the procedure, OK or CANCEL", () => {
  const s = state();
  assert.deepEqual(removeProcConfirm("Remove Departure", s).lines.join(" "), "Remove JEEON1 from flight plan?");
  assert.deepEqual(removeProcConfirm("Remove Arrival", s).lines.join(" "), "Remove ZONNA2 from flight plan?");
  const q = removeProcConfirm("Remove Approach", s);
  assert.deepEqual([q.lines.join(" "), q.yes, q.no], ["Remove RNAV 11L from flight plan?", "OK", "CANCEL"]);
  assert.equal(removeProcConfirm("Remove Approach", state(["KPSP", "KTUS"], 1)), null, "none loaded");
  assert.equal(removeProcConfirm("Delete Flight Plan", s), null, "not a procedure option");
});

test("OK removes the procedure wherever the other display moved it; nothing once it is gone or replaced", () => {
  const s = state();
  const q = removeProcConfirm("Remove Departure", s);
  assert.deepEqual(ids(q.patch(s).route), ["KPSP", "BLH", "ZONNA", "TUS", "KTUS", "IAF", "FAF"]);
  // Shifted: a waypoint inserted before it; the departure still goes, the inserted waypoint stays.
  const shifted = state(["KPSP", "ABC", ...ROUTE.slice(1)], 4);
  assert.deepEqual(ids(q.patch(shifted).route), ["KPSP", "ABC", "BLH", "ZONNA", "TUS", "KTUS", "IAF", "FAF"]);
  // An equal plan sent again as new objects is the same departure.
  assert.ok(q.patch(state(JSON.parse(JSON.stringify(ROUTE)))));
  // Gone, or replaced by another departure: nothing to do.
  assert.equal(q.patch(state(["KPSP", "BLH", "KTUS"], 1)), null);
  assert.equal(q.patch(state(["KPSP", dep("KAIMI", "CHANO2"), "BLH", "KTUS"], 2)), null);
  const a = removeProcConfirm("Remove Approach", s);
  assert.equal(a.patch(state([...ROUTE.slice(0, 7), apr("IAF", "ILS 11L"), apr("FAF", "ILS 11L")])), null);
});

/** A PFD with its flight plan window and PAGE MENU open on `label`. */
function pfdMenu(label, route = ROUTE, activeLeg = 3) {
  const pfd = new PfdController({ startup: 0 });
  pfd.set(state(route, activeLeg));
  const k = (control, value = 1) => pfd.input({ control, value });
  k("FPL");
  k("MENU");
  while (pfd.windowView().options[pfd.ui.cursor].label !== label) k("FMS_OUTER", 1);
  return { pfd, k };
}

test("PFD Remove Approach asks first; OK removes it, CANCEL keeps it", () => {
  let { pfd, k } = pfdMenu("Remove Approach");
  k("ENT");
  assert.equal(pfd.ui.window, "TOOL");
  assert.deepEqual(pfd.windowView().rows.map((r) => r.label).slice(1), ["Remove RNAV 11L", "from flight plan?", "OK", "CANCEL"]);
  assert.equal(pfd.state.route.length, ROUTE.length, "nothing removed yet");
  k("ENT");
  assert.deepEqual(ids(pfd.state.route), ids(ROUTE.slice(0, 7)));
  ({ pfd, k } = pfdMenu("Remove Arrival"));
  k("ENT");
  k("FMS_OUTER", 1); // CANCEL
  k("ENT");
  assert.equal(pfd.ui.window, null);
  assert.deepEqual(ids(pfd.state.route), ids(ROUTE));
});

test("PFD Remove Departure: the MFD inserts before it, then replaces it", () => {
  let { pfd, k } = pfdMenu("Remove Departure");
  k("ENT");
  pfd.set({ route: ["KPSP", "ABC", ...ROUTE.slice(1)], activeLeg: 4 });
  k("ENT");
  assert.deepEqual(ids(pfd.state.route), ["KPSP", "ABC", "BLH", "ZONNA", "TUS", "KTUS", "IAF", "FAF"]);
  ({ pfd, k } = pfdMenu("Remove Departure"));
  k("ENT");
  const other = ["KPSP", dep("KAIMI", "CHANO2"), "BLH", "KTUS"];
  pfd.set({ route: other, activeLeg: 2 });
  k("ENT");
  assert.equal(pfd.ui.window, null);
  assert.deepEqual(ids(pfd.state.route), ids(other));
});

/** An MFD on its flight plan page with the PAGE MENU open on `label`. */
function mfdMenu(label, route = ROUTE, activeLeg = 3) {
  const mfd = new MfdController({});
  mfd.set(state(route, activeLeg));
  const k = (control, value = 1) => mfd.input({ control, value });
  k("FPL");
  k("MENU");
  const menu = mfd.windows.pageMenu;
  while (menu.view().options[menu.view().at].label !== label) k("FMS_INNER", 1);
  return { mfd, k };
}

test("MFD Remove Arrival asks first; OK removes it", () => {
  const { mfd, k } = mfdMenu("Remove Arrival");
  k("ENT");
  const rows = mfd.windows.fplTool.view().rows.map((r) => r.label);
  assert.ok(rows.includes("Remove ZONNA2") && rows.includes("OK") && rows.includes("CANCEL"));
  assert.equal(mfd.state.route.length, ROUTE.length, "nothing removed yet");
  k("ENT");
  assert.deepEqual(ids(mfd.state.route), ["KPSP", "KAIMI", "JEEON", "BLH", "KTUS", "IAF", "FAF"]);
});

test("MFD Remove Approach does nothing once the PFD loaded another approach", () => {
  const { mfd, k } = mfdMenu("Remove Approach");
  k("ENT");
  assert.equal(mfd.state.route.length, ROUTE.length, "nothing removed yet");
  const other = [...ROUTE.slice(0, 7), apr("IAF", "ILS 11L"), apr("FAF", "ILS 11L")];
  mfd.set({ route: other });
  k("ENT");
  assert.deepEqual(mfd.state.route.map((r) => r.approach ?? r), other.map((r) => r.approach ?? r));
});
