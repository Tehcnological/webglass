// The NXi MFD's look: titles, engine view keys, dial gauges, runway and surface names, the traffic map's indicators.
import { test } from "node:test";
import assert from "node:assert/strict";
import { MfdController } from "../dist/mfd-controller.js";
import { NXI_MFD, NXI_TITLES, NXI_PAGE_NAMES } from "../dist/nxi/mfd-profile.js";
import { dial, GAUGES_172S } from "../dist/nxi/mfd-draw.js";
import { runwayHeading } from "../dist/nxi/map-draw.js";
import { surfaceName } from "../dist/nxi/mfd-pages/page.js";
import { MAP_PAGES, vsdScales } from "../dist/nxi/mfd-pages/map.js";

test("titles take an en dash with spaces, the NRST group's too; System Setup is page 1", () => {
  assert.equal(NXI_TITLES.NavigationMap, "Map – Navigation Map");
  assert.equal(NXI_TITLES.ActiveFlightPlanNarrow, "FPL – Active Flight Plan");
  assert.equal(NXI_TITLES.SystemSetup, "Aux – System Setup 1");
  assert.equal(NXI_TITLES.NearestAirports, "NRST – Nearest Airports");
  assert.equal(NXI_PAGE_NAMES.SystemSetup, "System Setup");
  assert.equal(NXI_PAGE_NAMES.TrafficMap, "Traffic Map");
  assert.equal(NXI_PAGE_NAMES.NearestVOR, "Nearest VOR");
});

test("Engine, Lean and System are indicator keys: the view shown has its pill on", () => {
  const c = new MfdController({ later: () => () => {} }, NXI_MFD);
  c.ui.menu = "lean";
  const [e, l, s] = c.softkeys();
  assert.deepEqual([e.pill, l.pill, s.pill], [true, true, true]);
  assert.deepEqual([!!e.lit, !!l.lit, !!s.lit], [false, true, false]);
});

test("a dial's arc is symmetric, 105 degrees each side of up, with its end values under the ends", () => {
  const m = dial(0, 0, GAUGES_172S.rpm, 2400);
  const [, y1, y2] = m.match(/<path d="M[\d.]+ ([\d.]+)A63 63 0 1 1 [\d.]+ ([\d.]+)"/);
  assert.equal(y1, y2);
  assert.ok(Math.abs(+y1 - (67 + 63 * Math.cos((75 * Math.PI) / 180))) < 0.1);
  assert.match(m, />0<\/text>/);
  assert.match(m, />2700<\/text>/);
  assert.match(m, /font-size="30"[^>]*>2400</);
});

// Surface types per NXi p.147 (Hard, Turf, Sealed, Gravel, Dirt, Soft, Unknown, Water); findings WPT-F13, WPT-F14.
test("an airport's runway line follows its longest runway; surfaces read as the guide's types", () => {
  assert.equal(runwayHeading({ runways: [{ id: "03/21", length: 4000 }, { id: "07R/25L", length: 8208 }] }), 70);
  assert.equal(runwayHeading({ runways: [] }), undefined);
  assert.equal(surfaceName("ASPH"), "HARD SURFACE");
  assert.equal(surfaceName("TURF"), "TURF SURFACE");
  assert.equal(surfaceName("GRVL"), "GRAVEL SURFACE");
  assert.equal(surfaceName("DIRT"), "DIRT SURFACE");
  assert.equal(surfaceName("WATER"), "WATER SURFACE");
  assert.equal(surfaceName(""), "");
});

test("the traffic map: mode and altitude band boxes, STANDBY across the middle only while standing by", () => {
  const c = new MfdController({ later: () => () => {} }, NXI_MFD);
  c.set({ lat: 33.4, lon: -112, heading: 90 });
  const p = c.page("TrafficMap");
  p.alt = "UNREST";
  const stby = MAP_PAGES.TrafficMap(c, p);
  assert.match(stby, />UNRESTRICTED</);
  assert.match(stby, /font-size="28"[^>]*style="fill:#ffdc24">STANDBY</);
  assert.match(stby, />HDG UP</);
  p.op = true;
  const op = MAP_PAGES.TrafficMap(c, p);
  assert.match(op, />OPERATING</);
  assert.doesNotMatch(op, /font-size="28"/);
  assert.match(op, /stroke-dasharray="4 4"/);
});

test("the VSD: a third of the range in feet, labels every fifth of it, quarters of the range; Inset level and page menu", () => {
  assert.deepEqual(vsdScales(10, 4500), { span: 10000 / 3, step: 1000, bottom: 4500 - 5000 / 3, ticks: ["2.5", "5", "7.5", "10"], unit: "NM" });
  assert.equal(vsdScales(0.5, 0).span, 1000);
  assert.equal(vsdScales(0.5, 0).step, 200);
  assert.equal(vsdScales(0.5, 0).bottom, -500);
  assert.equal(vsdScales(100, 0).span, 15000);
  assert.equal(vsdScales(100, 0).bottom, -1000);
  assert.deepEqual(vsdScales(1.5, 0).ticks, ["0.4", "0.8", "1.1", "1.5"]);
  assert.deepEqual(vsdScales(500 / 6076.12, 0).ticks, ["125", "250", "375", "500"]);
  assert.equal(vsdScales(500 / 6076.12, 0).unit, "FT");
  assert.deepEqual(vsdScales(0.5, 0).ticks, ["0.13", "0.25", "0.38", "0.5"]);
  const c = new MfdController({ later: () => () => {} }, NXI_MFD);
  c.set({ lat: 33.4, lon: -112, alt: 4500, selectedAlt: 5500, range: 10 });
  const press = (label) => c.softkeys().find((k) => k.label === label).act();
  c.ui.menu = "map";
  press("Inset");
  press("VSD");
  assert.ok(c.ui.layers.PROFILE);
  assert.deepEqual(c.softkeys().filter((k) => k.label).map((k) => [k.label, !!k.lit]), [["Off", false], ["VSD", true], ["VSD TRK", false], ["Back", false]]);
  const m = MAP_PAGES.NavigationMap(c, c.page("NavigationMap"));
  assert.match(m, />10NM</);
  assert.match(m, />TRK</);
  assert.match(m, /stroke="#00ffff" stroke-width="2" stroke-dasharray="8 6"/);
  assert.equal(c.profile.pageMenus.NavigationMap(c.page("NavigationMap"), c).at(-1).label, "Hide VSD");
  press("Off");
  assert.ok(!c.ui.layers.PROFILE);
  assert.doesNotMatch(MAP_PAGES.NavigationMap(c, c.page("NavigationMap")), />TRK</);
});

test("showing or hiding the VSD keeps the pan pointer inside the map it resizes", () => {
  let c;
  c = new MfdController({ later: () => () => {}, panWindow: () => (c.ui.layers.PROFILE ? { w: 400, h: 200, px: 100, bar: 0 } : { w: 400, h: 400, px: 200, bar: 0 }) }, NXI_MFD);
  c.set({ lat: 33.4, lon: -112, range: 10 });
  c.input({ control: "JOYSTICK_PRESS", value: 1 });
  for (let i = 0; i < 20; i++) c.input({ control: "JOYSTICK_VERTICAL", value: -1 });
  const y = c.ui.pan.y;
  c.profile.pageMenus.NavigationMap(c.page("NavigationMap"), c).find((o) => o.label === "Show VSD").act();
  assert.ok(c.ui.layers.PROFILE);
  assert.ok(c.ui.pan.y > y && c.ui.pan.y >= -100, `pan.y ${c.ui.pan.y}`);
});

test("the page menu scrolls past 17 options to keep the cursor's option shown", async () => {
  const { pageMenu } = await import("../dist/nxi/mfd-draw.js");
  const items = Array.from({ length: 19 }, (_, i) => ({ text: `Option ${i + 1}` }));
  const m = pageMenu(items, 18);
  assert.match(m, />Option 19</);
  assert.doesNotMatch(m, />Option 1</);
});

test("Map Opt follows the Cessna Nav III guide's Table 1-4: Traffic, Inset, TER, AWY, STRMSCP, NEXRAD, XM LTNG, METAR, Legend", () => {
  const c = new MfdController({ later: () => () => {} }, NXI_MFD);
  c.ui.menu = "map";
  assert.deepEqual(c.softkeys().map((k) => k.label), ["Traffic", "Inset", "TER", "AWY", "STRMSCP", "NEXRAD", "XM LTNG", "METAR", "Legend", "", "Back", ""]);
  const awy = () => c.softkeys()[3];
  assert.equal(awy().value, "Off");
  awy().act();
  assert.equal(awy().value, "On");
  c.softkeys()[1].act();
  assert.equal(c.ui.menu, "inset");
});

test("System Setup has no Page Navigation box on the NXi, and the cursor skips its fields", async () => {
  const { SETUP_FIELDS } = await import("../dist/aux-pages.js");
  const c = new MfdController({ later: () => () => {} }, NXI_MFD);
  const page = c.page("SystemSetup");
  page.toggleCrsr();
  const seen = [];
  for (let i = 0; i < SETUP_FIELDS.length; i++) { seen.push(SETUP_FIELDS[page.view().at].box); page.fms(true, 1); }
  assert.ok(!seen.includes("PAGE NAVIGATION"));
  assert.ok(seen.includes("GPS CDI"));
  for (let i = 0; i < SETUP_FIELDS.length; i++) page.fms(true, -1);
  assert.equal(page.view().at, 0);
  const { AUX_PAGES } = await import("../dist/nxi/mfd-pages/aux-group.js");
  assert.doesNotMatch(AUX_PAGES.SystemSetup(c, page), /Page Navigation/);
});

test("latitude and longitude in the Pilot's Guide's HDDD°MM.MM' format", async () => {
  const { latLon } = await import("../dist/nav.js");
  assert.equal(latLon(40.158667, "N", "S"), "N 40°09.52'");
  assert.equal(latLon(-89.335, "E", "W"), "W089°20.10'");
  assert.equal(latLon(-33.5, "N", "S"), "S 33°30.00'");
  assert.equal(latLon(5.99999, "N", "S"), "N 06°00.00'");
});
