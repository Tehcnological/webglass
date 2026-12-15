// MFD FPL: the large FMS knob stops on each procedure's header row, and CLR there asks 'Remove <procedure name> from
// flight plan?', OK or CANCEL (Nav III Pilot's Guide PDF 231, 254, 257, 261; NXi Pilot's Guide pp.220, 244, 246, 251).
// CLR on a waypoint row still removes just that waypoint.
import { test } from "node:test";
import assert from "node:assert/strict";
import { MfdController } from "../dist/mfd-controller.js";
import { NXI_MFD } from "../dist/nxi/mfd-profile.js";
import { FPL_PAGES, FPL_WINDOWS } from "../dist/nxi/mfd-pages/fpl.js";

const P = (id, lat, lon, more = {}) => ({ id, type: "FIX", lat, lon, ...more });
const airports = [
  { id: "KPSP", name: "PALM SPRINGS", lat: 33.83, lon: -116.51, runways: [], frequencies: [], approaches: [] },
  { id: "KTUS", name: "TUCSON", lat: 32.12, lon: -110.94, runways: [], frequencies: [], approaches: [] },
];
const dep = (id) => P(id, 33.6, -115.9, { departure: "JEEON1" });
const arr = (id) => P(id, 32.5, -111.5, { arrival: "ZONNA2" });
const apr = (id) => P(id, 32.2, -111, { approach: "RNAV 11L" });
const ROUTE = ["KPSP", dep("KAIMI"), dep("JEEON"), P("BLH", 33.6, -114.7), arr("ZONNA"), arr("TUS"), "KTUS", apr("IAF"), apr("FAF")];
const ids = (route) => route.map((r) => (typeof r === "string" ? r : r.id));

function fpl(profile) {
  const m = new MfdController({}, profile);
  m.set({ points: [], airports, lat: 33.83, lon: -116.51, magVar: 0, directFrom: null, vtf: false, route: [...ROUTE], activeLeg: 3 });
  const key = (control, value = 1) => m.input({ control, value });
  key("FPL");
  key("FMS_CRSR");
  const page = m.current;
  // From the first row: KPSP, [Departure], KAIMI, JEEON, BLH, [Arrival], ZONNA, TUS, KTUS, [Approach], IAF, FAF, blank.
  const to = (n) => { while (page.view().sel > 0 || page.view().head) key("FMS_OUTER", -1); for (let i = 0; i < n; i++) key("FMS_OUTER"); };
  return { m, key, page, to };
}

const HEADS = [["departure", 1, "JEEON1", ["KPSP", "BLH", "ZONNA", "TUS", "KTUS", "IAF", "FAF"]],
  ["arrival", 5, "ZONNA2", ["KPSP", "KAIMI", "JEEON", "BLH", "KTUS", "IAF", "FAF"]],
  ["approach", 9, "RNAV 11L", ["KPSP", "KAIMI", "JEEON", "BLH", "ZONNA", "TUS", "KTUS"]]];

for (const [kind, stop, name, left] of HEADS) {
  test(`Classic MFD: CLR on the ${kind} header asks to remove ${name}; OK removes the whole procedure`, () => {
    const { m, key, page, to } = fpl();
    to(stop);
    const v = page.view();
    assert.equal(v.head, true, "the cursor is on the header");
    assert.equal(page.sel, null, "no waypoint under the cursor");
    key("CLR");
    assert.equal(m.current.name, "FplTool");
    const rows = m.windows.fplTool.view().rows.map((r) => r.label).slice(1);
    assert.deepEqual(rows, [`Remove ${name}`, "from flight plan?", "OK", "CANCEL"]);
    assert.equal(m.state.route.length, ROUTE.length, "nothing removed before OK");
    key("ENT");
    assert.deepEqual(ids(m.state.route), left);
    m.destroy();
  });
}

test("Classic MFD: the header sits between the fix before and the procedure's first fix", () => {
  const { page, key, to } = fpl();
  to(1);
  assert.deepEqual([page.view().sel, page.view().head], [1, true]);
  key("FMS_OUTER");
  assert.deepEqual([page.view().sel, page.view().head, page.sel], [1, false, 1]);
  key("FMS_OUTER", -1);
  key("FMS_OUTER", -1);
  assert.deepEqual([page.view().sel, page.view().head], [0, false]);
});

test("Classic MFD: CANCEL on a header's question keeps the procedure", () => {
  const { m, key, to } = fpl();
  to(9);
  key("CLR");
  key("FMS_OUTER"); // CANCEL
  key("ENT");
  assert.deepEqual(ids(m.state.route), ids(ROUTE));
  m.destroy();
});

test("Classic MFD: CLR on a procedure's waypoint row still removes just that waypoint", () => {
  const { m, key, to } = fpl();
  to(10); // IAF
  key("CLR");
  assert.deepEqual(m.windows.fplTool.view().rows.map((r) => r.label).slice(1), ["Remove IAF?", "YES", "NO"]);
  key("ENT");
  assert.deepEqual(ids(m.state.route), ["KPSP", "KAIMI", "JEEON", "BLH", "ZONNA", "TUS", "KTUS", "FAF"]);
  m.destroy();
});

test("NXi MFD: the header row is highlighted; CLR asks in the message window, OK or Cancel, and OK removes it", () => {
  const { m, key, page, to } = fpl(NXI_MFD);
  to(9);
  const svg = FPL_PAGES.ActiveFlightPlanNarrow(m, page);
  // The highlighted header is black on cyan; the others stay cyan.
  assert.match(svg, /style="fill:#000000"[^>]*>Approach - RNAV 11L</);
  assert.doesNotMatch(svg, /style="fill:#000000"[^>]*>Arrival - ZONNA2</);
  key("CLR");
  const ask = FPL_WINDOWS.FplTool(m, m.current);
  assert.match(ask, />Remove RNAV 11L<.*>from flight plan\?<.*>OK<.*>Cancel</);
  key("ENT");
  assert.deepEqual(ids(m.state.route), ["KPSP", "KAIMI", "JEEON", "BLH", "ZONNA", "TUS", "KTUS"]);
  m.destroy();
});
