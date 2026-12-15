import { test } from "node:test";
import assert from "node:assert/strict";
import { PfdController } from "../dist/pfd-controller.js";
import { MfdController } from "../dist/mfd-controller.js";
import { deg3 } from "../dist/page.js";
import { bearingInfo, cdiLabel, dmeText, isLocalizer, nextBrg, tuneNav } from "../dist/radio.js";

test("bearing windows distinguish a failed receiver, a localizer, no station, and a valid VOR", () => {
  const nav1 = { active: 113.9, standby: 110.1, id: "ABC" };
  const p = { id: "ABC", bearing: 244, distance: 14.7 };
  const s = { radios: { nav1 }, bearings: { NAV1: p }, failed: {} };
  assert.equal(bearingInfo(s, "OFF"), null);
  assert.deepEqual(bearingInfo(s, "NAV1"), { ident: "ABC", bearing: 244, distance: 14.7 });
  const blank = { ident: "113.90", bearing: null };
  assert.deepEqual(bearingInfo({ ...s, failed: { nav1: true } }, "NAV1"), blank);
  assert.deepEqual(bearingInfo({ ...s, bearings: {} }, "NAV1"), blank);
  assert.deepEqual(bearingInfo({ ...s, bearings: { NAV1: { ...p, bearing: NaN } } }, "NAV1"), blank);
  assert.deepEqual(bearingInfo(s, "GPS"), { ident: "", bearing: null });
  assert.equal(bearingInfo({ ...s, radios: { nav1: { ...nav1, active: 110.1 } } }, "NAV1"), null);
});

test("non-finite distance or bearing cannot read as usable data", () => {
  assert.equal(dmeText({ distance: NaN }), "-.--NM");
  assert.equal(deg3(NaN), "---°");
  assert.equal(deg3(359.6), "360°");
});

test("failed heading and NAV data cannot be copied to the heading bug or course by a knob push", () => {
  for (const unit of [new PfdController({ startup: 0 }), new MfdController()]) {
    const nav1 = { id: "ABC", active: 113.9, standby: 110.5 };
    unit.set({ cdiSource: "NAV1", heading: 70, headingBug: 120, course: 55, radios: { ...unit.state.radios, nav1 },
      bearings: { NAV1: { id: "ABC", bearing: 243 } }, failed: { heading: true, nav1: true } });
    const push = control => unit.input({ control, value: 1 });
    push("HEADING_PRESS");
    push("CRS_CENTER");
    assert.deepEqual([unit.state.headingBug, unit.state.course], [120, 55]);
    unit.set({ failed: {} });
    push("HEADING_PRESS");
    push("CRS_CENTER");
    assert.deepEqual([unit.state.headingBug, unit.state.course], [70, 243]);
    unit.set({ course: 177, radios: { ...unit.state.radios, nav1: { ...nav1, active: 110.5 } } });
    push("CRS_CENTER");
    assert.equal(unit.state.course, 177);
    unit.destroy();
  }
});

test("BRG1 cycles NAV1, GPS, ADF, OFF and BRG2 NAV2, GPS, ADF, OFF", () => {
  const cycle = (side) => { let b = "OFF"; const out = []; for (let i = 0; i < 4; i++) out.push((b = nextBrg(side, b))); return out; };
  assert.deepEqual(cycle(1), ["NAV1", "GPS", "ADF", "OFF"]);
  assert.deepEqual(cycle(2), ["NAV2", "GPS", "ADF", "OFF"]);
  assert.equal(nextBrg(1, "NAV2"), "NAV1"); // a source from the other side starts the cycle
});

const points = [
  { id: "PXR", type: "VOR", lat: 33.43302, lon: -111.9702, freq: "115.60", magVar: 12 },
  { id: "FAR", type: "VOR", lat: 36, lon: -111.9, freq: "115.60", magVar: 12 }, // same frequency, farther
  { id: "TFD", type: "VOR", lat: 32.88585, lon: -111.90873, freq: "114.80", magVar: 12 },
];
const radios = {
  nav1: { active: 115.6, standby: 114.8, id: "" }, nav2: { active: 110.5, standby: 114.8, id: "" },
  com1: { active: 120.9, standby: 136.975 }, com2: { active: 118.3, standby: 132.45 },
};

test("NAV radios find the nearest VOR on the frequency, with magnetic bearing", () => {
  const { radios: r, bearings } = tuneNav(radios, points, 33.4, -111.9);
  assert.equal(r.nav1.id, "PXR");
  assert.equal(r.nav2.id, "");
  assert.equal(bearings.NAV1?.id, "PXR");
  assert.ok(Math.abs(bearings.NAV1.bearing - 287.4) < 0.5, String(bearings.NAV1.bearing)); // 299.4 true, 12 east
  assert.ok(Math.abs(bearings.NAV1.distance - 4.0) < 0.1);
  assert.equal(bearings.NAV2, undefined);
  assert.equal(r.com1, radios.com1);
});

// Expected values from spherical geometry by hand, not from the code: on the equator a great circle runs along it,
// so 0.2 degrees of longitude is 12 nm due east or west.
const vor = (id, lat, lon, freq, magVar) => ({ id, type: "VOR", lat, lon, freq, magVar });
const near = (got, want, tol, msg) => assert.ok(Math.abs(got - want) < tol, `${msg}: ${got}, want ${want}`);

test("NAV radios take stations across the antimeridian the short way round, from either side", () => {
  const r = { ...radios, nav1: { ...radios.nav1, active: 115.6 }, nav2: { ...radios.nav2, active: 114.8 } };
  // EST is 12 nm east over the line, WST 114 nm west on the near side: the nearer one wins whichever side the aircraft is on.
  const pts = [vor("WST", 0, 178, "115.60", 0), vor("EST", 0, -179.9, "115.60", 0), vor("TWO", 0, 179.9, "114.80", 0)];
  const east = tuneNav(r, pts, 0, 179.9);
  assert.equal(east.radios.nav1.id, "EST");
  near(east.bearings.NAV1.bearing, 90, 0.01, "east of the line from 179.9E");
  near(east.bearings.NAV1.distance, 12, 0.01, "12 nm");
  const west = tuneNav(r, pts, 0, -179.9);
  assert.equal(west.radios.nav2.id, "TWO");
  near(west.bearings.NAV2.bearing, 270, 0.01, "west of the line from 179.9W");
  near(west.bearings.NAV2.distance, 12, 0.01, "12 nm");
  // At 60N, 1 degree of longitude across the line: 30 nm (60 x cos 60), and the great circle leaves 0.43 deg north of
  // east (half the longitude change times sin 60), as bearingDistance in nav.ts gives the NRST pages.
  const hi = tuneNav(r, [vor("HI", 60, -179.5, "115.60", 0)], 60, 179.5);
  near(hi.bearings.NAV1.distance, 30, 0.05, "30 nm at 60N");
  near(hi.bearings.NAV1.bearing, 89.57, 0.05, "initial great circle course");
});

test("NAV bearings near the pole and due north", () => {
  const r = { ...radios, nav1: { ...radios.nav1, active: 115.6 } };
  // 89.9N on opposite meridians: 0.2 degrees apart over the pole, 12 nm, straight north.
  const pole = tuneNav(r, [vor("POL", 89.9, 180, "115.60", 0)], 89.9, 0);
  near(pole.bearings.NAV1.distance, 12, 0.01, "over the pole");
  near(Math.min(pole.bearings.NAV1.bearing, 360 - pole.bearings.NAV1.bearing), 0, 0.01, "due north");
  // Due north, with east and west variation: magnetic is true minus east variation, kept in 0 to 360.
  for (const [magVar, want] of [[12, 348], [-12, 12]]) {
    const b = tuneNav(r, [vor("N", 34, -112, "115.60", magVar)], 33.9, -112).bearings.NAV1;
    near(b.bearing, want, 0.01, `variation ${magVar}`);
    near(b.distance, 6, 0.01, "0.1 degree of latitude");
  }
});

test("localizer frequencies", () => {
  for (const f of [108.1, 108.15, 109.9, 110.9, 111.95]) assert.equal(isLocalizer(f), true, String(f));
  for (const f of [108.0, 108.2, 108.25, 112.0, 113.1, 117.95]) assert.equal(isLocalizer(f), false, String(f));
});

test("CDI label follows the active NAV frequency", () => {
  const r = { ...radios, nav1: { active: 115.6, standby: 0, id: "" }, nav2: { active: 110.9, standby: 0, id: "" } };
  assert.equal(cdiLabel("GPS", r), "GPS");
  assert.equal(cdiLabel("NAV1", r), "VOR1");
  assert.equal(cdiLabel("NAV2", r), "LOC2");
  assert.equal(cdiLabel("OFF", r), "");
});

test("DME distance text", () => {
  assert.equal(dmeText({ distance: 12.34 }), "12.3NM");
  assert.equal(dmeText({}), "-.--NM");
  assert.equal(dmeText(undefined), "-.--NM");
});
