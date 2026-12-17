// The NXi MFD's Aux, FPL, PROC loading and checklist pages and the flight plan's windows draw balanced markup with no
// data and with a flight plan, procedures and checklists.
import { test } from "node:test";
import assert from "node:assert/strict";
import { MfdController } from "../dist/mfd-controller.js";
import { NXI_MFD } from "../dist/nxi/mfd-profile.js";
import { AUX_PAGES } from "../dist/nxi/mfd-pages/aux-group.js";
import { FPL_PAGES, FPL_WINDOWS, fuelCell, eteCell, etaCell } from "../dist/nxi/mfd-pages/fpl.js";

// Every element closes, in order (no DOM in node, so a tag stack).
function balanced(markup) {
  const stack = [];
  for (const [, close, name, self] of markup.matchAll(/<(\/?)([a-zA-Z]+)[^>]*?(\/?)>/g)) {
    if (self) continue;
    if (!close) stack.push(name);
    else if (stack.pop() !== name) return false;
  }
  return stack.length === 0;
}

const points = [
  { id: "KAAA", type: "APT", lat: 33.4, lon: -112 }, { id: "ABC", type: "VOR", lat: 33.5, lon: -111.85 },
  { id: "WPONE", type: "WPT", lat: 33.45, lon: -111.95 }, { id: "KBBB", type: "APT", lat: 33.7, lon: -111.7 },
];
const airports = [
  { id: "KAAA", name: "Demo <Field>", city: "Demo", use: "PUBLIC", lat: 33.4, lon: -112, elev: 1200, runways: [], freqs: [], approaches: ["ILS RWY 36"] },
  { id: "KBBB", name: "Other Field", lat: 33.7, lon: -111.7, elev: 1500, runways: [], freqs: [], approaches: [] },
];
const leg = (fix, lat, role) => ({ fix, lat, lon: -112, type: "TF", alt: null, role });
const procedures = [{ airport: "KAAA", name: "ILS RWY 36", transitions: { VECTORS: [] }, legs: [leg("ONEIF", 33.25, "IF"), leg("TWOFA", 33.32, "FAF"), leg("RW36", 33.395, "MAP")] }];
const checklists = [{ group: "NORMAL", name: "Before Takeoff", items: Array.from({ length: 14 }, (_, i) => ({ name: `Item ${i}`, value: "CHECK & SET" })) }];
const DATA = { points, airports, procedures, checklists, route: ["KBBB", "ABC", "WPONE", "KAAA"], activeLeg: 2 };

function make(data) {
  const c = new MfdController({ now: () => Date.UTC(2026, 11, 8, 21, 32), later: () => () => {} }, NXI_MFD);
  c.set({ lat: 33.42, lon: -112.02, groundspeed: 100, track: 90, alt: 3000, ...data });
  return c;
}

for (const [name, data] of [["no data", {}], ["a flight plan", DATA]]) {
  test(`the Aux, FPL and checklist pages draw balanced markup with ${name}`, () => {
    const c = make(data);
    for (const [pages, names] of [[AUX_PAGES, ["TripPlanning", "Utility", "GPSStatus", "SystemSetup", "SystemStatus"]], [FPL_PAGES, ["ActiveFlightPlanNarrow", "Checklist"]]]) {
      for (const n of names) {
        const page = c.page(n);
        assert.ok(page, n);
        for (const crsr of [false, true]) {
          page.crsr = crsr;
          const m = pages[n](c, page);
          assert.ok(m.length > 0 && balanced(m), `${n}, cursor ${crsr}`);
        }
      }
    }
  });

  test(`PROC loading and the flight plan's windows draw balanced markup with ${name}`, () => {
    const c = make(data), w = c.windows;
    for (const kind of ["APR", "SID", "STAR"]) {
      w.procedures.open();
      w.procedures.flow.select(kind);
      assert.equal(w.procedures.windowed, false);
      assert.ok(balanced(FPL_PAGES.Procedures(c, w.procedures)), kind);
    }
    w.waypointEntry.open(() => {}, 1);
    assert.ok(balanced(FPL_WINDOWS.WaypointEntry(c, w.waypointEntry)), "spelling");
    w.waypointEntry.fms(false, -1); // the submenu
    assert.ok(balanced(FPL_WINDOWS.WaypointEntry(c, w.waypointEntry)), "submenu");
    for (const tool of ["Parallel Track", "Closest Point Of FPL", "Hold At Present Position"]) assert.ok(balanced(FPL_WINDOWS.FplTool(c, w.fplTool.open(tool, 1))), tool);
  });
}

test("the flight plan shows its legs, the active one magenta, and escapes names", () => {
  const c = make(DATA);
  const m = FPL_PAGES.ActiveFlightPlanNarrow(c, c.page("ActiveFlightPlanNarrow"));
  assert.match(m, />KBBB \/ KAAA</);
  assert.match(m, /fill:#ff00ff"[^>]*>WPONE</);
  const p = c.windows.procedures;
  p.open();
  p.flow.select("APR");
  const proc = FPL_PAGES.Procedures(c, p);
  assert.match(proc, /Demo &#60;Field&#62;/);
  assert.match(proc, />ONEIF</);
});

test("the flight plan's View level: Wide adds fuel, time and bearing columns, CUM sums distance; procedures get headers", async () => {
  const { fplView } = await import("../dist/nxi/mfd-profile.js");
  const appr = [{ id: "FAFIX", type: "FIX", lat: 33.3, lon: -112, approach: "ILS RWY 36" }, { id: "RW36", type: "FIX", lat: 33.39, lon: -112, approach: "ILS RWY 36", alt: "1400" },
    { id: "MISSD", type: "FIX", lat: 33.45, lon: -112, approach: "ILS RWY 36", role: "MISSED", alt: "6600" }];
  const c = make({ ...DATA, route: [...DATA.route, ...appr] });
  c.set({ engine: { ...c.state.engine, fuelFlow: 9 } });
  const page = c.page("ActiveFlightPlanNarrow"), draw = () => FPL_PAGES.ActiveFlightPlanNarrow(c, page);
  c.go("FPLPageGroup", "ActiveFlightPlanNarrow");
  const narrow = draw();
  assert.ok(balanced(narrow));
  assert.match(narrow, />Approach - ILS RWY 36</);
  assert.doesNotMatch(narrow, />Fuel REM</);
  // Distances carry NM, as altitudes carry FT (NXi Figures 5-47, 5-66; finding FPL-F5); no (NM) under the heading.
  assert.doesNotMatch(narrow, />\(NM\)</);
  assert.match(narrow, /<tspan font-size="14">NM<\/tspan>/);
  // The origin and runway fix leave ALT empty; the missed approach leg shows its altitude, FT at 75%.
  assert.match(narrow, /<tspan font-size="20">6600<\/tspan><tspan font-size="15">FT/);
  assert.doesNotMatch(narrow, />1400</);
  const press = (label) => c.softkeys().find((k) => k.label === label).act();
  press("View");
  press("Wide");
  press("CUM");
  const v = fplView(c);
  assert.ok(v.wide && v.cum);
  const wide = draw();
  assert.ok(balanced(wide));
  assert.match(wide, />Fuel REM</);
  assert.match(wide, />\(GAL\)</);
  assert.match(wide, />CUM</);
  assert.doesNotMatch(wide, />DIS</);
  assert.match(wide, /<tspan font-size="20">\d+<\/tspan><tspan font-size="14">GAL<\/tspan><tspan font-size="20"> \/ \d\+\d\d</);

});

test("the engine levels are the Cessna Nav III guide's Table 1-4: fuel is set from System and GAL REM", () => {
  const c = make({});
  c.ui.menu = "engine";
  const labels = () => c.softkeys().map((k) => k.label);
  assert.deepEqual(labels().slice(0, 7), ["Engine", "Lean", "System", "", "", "", ""]);
  const press = (label) => c.softkeys().find((k) => k.label === label).act();
  const f = c.engine.fuel;
  press("System");
  assert.deepEqual(labels().slice(0, 5), ["Engine", "Lean", "System", "", ""]);
  assert.deepEqual(labels().slice(6, 8), ["RST Fuel", "GAL REM"]);
  press("GAL REM");
  assert.deepEqual(labels().slice(3, 9), ["-10 GAL", "-1 GAL", "+1 GAL", "+10 GAL", "35 GAL", "53 GAL"]);
  press("35 GAL");
  assert.equal(f.remaining, 35);
  press("-1 GAL");
  assert.equal(f.remaining, 34);
});

test("Wide view: pan mode ends and stays off, the page redraws with the clock; a direct-to's single waypoint has its ETE", async () => {
  const { fplView } = await import("../dist/nxi/mfd-profile.js");
  const c = make({ ...DATA, route: ["KBBB"], activeLeg: 0, groundspeed: 120 });
  c.go("FPLPageGroup", "ActiveFlightPlanNarrow");
  const page = c.page("ActiveFlightPlanNarrow");
  c.input({ control: "JOYSTICK_PRESS", value: 1 });
  assert.ok(c.ui.pan);
  const press = (label) => c.softkeys().find((k) => k.label === label).act();
  press("View");
  press("Wide");
  assert.equal(c.ui.pan, null);
  assert.ok(page.live && !page.pans);
  c.input({ control: "JOYSTICK_PRESS", value: 1 });
  assert.equal(c.ui.pan, null);
  assert.ok(fplView(c).wide && !fplView(c).cum);
  // KBBB is about 20 NM away: at 120 kt, about ten minutes, not 0:00.
  assert.doesNotMatch(FPL_PAGES.ActiveFlightPlanNarrow(c, page), />0:00</);
  press("Narrow");
  assert.ok(!page.live && page.pans);
});

test("Wide view cells: fuel and endurance, ETE, ETA by the time format", () => {
  assert.equal(fuelCell(50, 10, 1800), "45GAL / 4+30");
  assert.equal(fuelCell(50, 10, null), "50GAL / __+__");
  assert.equal(fuelCell(50, 0, 600), "50GAL / __+__");
  assert.equal(fuelCell(200, 10, 0), "200GAL / __+__");
  assert.equal(fuelCell(5, 10, 3600), "0GAL / __+__");
  assert.equal(eteCell(312), "05:12");
  assert.equal(eteCell(5700), "01:35");
  assert.equal(eteCell(null), "__:__");
  assert.equal(eteCell(100 * 3600), "__:__");
  const ms = Date.UTC(2026, 0, 1, 14, 43);
  assert.equal(etaCell(ms, { timeFormat: "UTC", offset: -420 }), "14:43UTC");
  assert.equal(etaCell(ms, { timeFormat: "LOCAL 24hr", offset: -420 }), "07:43LCL");
  assert.equal(etaCell(ms, { timeFormat: "LOCAL 12hr", offset: 0 }), "2:43pm");
  assert.equal(etaCell(null, { timeFormat: "UTC", offset: 0 }), "__:__");
});

test("the waypoint submenu, the Delete Flight Plan question and the Along Track Offset window", async () => {
  const { WINDOWS } = await import("../dist/nxi/mfd-pages/windows.js");
  const c = make(DATA), w = c.windows;
  c.input({ control: "DTO", value: 1 });
  w.directTo.fms(true, -1);
  w.directTo.fms(false, -1);
  let m = WINDOWS.DirectTo(c, w.directTo);
  assert.ok(balanced(m));
  // The list's name under the cursor between green arrows, the plan's waypoints white.
  assert.match(m, /fill:#000000"[^>]*>Flight Plan</);
  assert.match(m, /fill="#00dc00"/);
  assert.match(m, /font-size="20" style="fill:#ffffff"[^>]*>KBBB</);
  w.directTo.fms(false, 1);
  w.directTo.fms(false, 1);
  w.directTo.fms(false, 1);
  w.directTo.fms(false, 1); // Airway: empty
  assert.match(WINDOWS.DirectTo(c, w.directTo), />NONE</);
  // Delete Flight Plan, Invert and Remove: the message window, OK or Cancel (Figure 8-52).
  const fpl = c.page("ActiveFlightPlanNarrow");
  fpl.ask({ title: "", lines: ["Delete all waypoints", "in flight plan?"], yes: "YES", no: "NO", patch: () => null });
  m = FPL_WINDOWS.FplTool(c, w.fplTool);
  assert.ok(balanced(m));
  assert.match(m, /fill:#000000"[^>]*>OK</);
  assert.match(m, />or</);
  assert.match(m, />Cancel</);
  assert.doesNotMatch(m, />YES</);
  fpl.ask({ title: "", lines: ["Remove KDVT?"], yes: "YES", no: "NO", patch: () => null });
  m = FPL_WINDOWS.FplTool(c, w.fplTool);
  assert.match(m, />Remove KDVT\?</);
  assert.match(m, />OK</);
  assert.match(m, />Cancel</);
  assert.doesNotMatch(m, />NO</);
  // ATK: the parent waypoint, ATK, the offset under the cursor and NM.
  m = FPL_WINDOWS.FplTool(c, w.fplTool.open("Create ATK Offset Waypoint", 2));
  assert.ok(balanced(m));
  assert.match(m, />Along Track Offset</);
  assert.match(m, />WPONE</);
  assert.match(m, /fill:#000000" text-anchor="end">\+1</);
});
