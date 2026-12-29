// Mutation survivors (verification/mutation/BASELINE.md) in the small DOM-free modules: vsi, xpdr, radio, navigation,
// gps-cdi and nav. Every expectation comes from the source named in its test, not from the current output.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { vsiPointer } from "../dist/vsi.js";
import { vfr } from "../dist/xpdr.js";
import { bearingInfo, centerBearing, isLocalizer, planTarget, tuneNav } from "../dist/radio.js";
import { courseReadout, legReadout } from "../dist/navigation.js";
import { GpsCdi, terminal } from "../dist/gps-cdi.js";
import { nearest, pastMap } from "../dist/nav.js";

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg ?? ""}: ${a} vs ${b} (tol ${tol})`);

// --- VSI (BASELINE #15, #16) ---

// The art's scale labels (PFDInstruments.svg, relabelled 1 and 2 by glass-pfd.ts after the v13 trainer): text4659 is
// the upper "1", text4659-6 the lower "1", text4659-7-9 the upper "2", text4659-7 the lower "2". SVG y grows downward.
const svg = readFileSync(new URL("../src/fg1000/PFDInstruments.svg", import.meta.url), "utf8");
const labelY = (id) => Number(svg.match(new RegExp(`y="([\\d.]+)"\\s+id="${id}"`))[1]);

test("VSI pointer sits on the art's 1000 and 2000 fpm marks, up for a climb (PFDInstruments.svg labels; vsi.ts header: v13 trainer scale 1 and 2)", () => {
  const up1 = labelY("text4659"), dn1 = labelY("text4659-6"), up2 = labelY("text4659-7-9"), dn2 = labelY("text4659-7");
  assert.ok(vsiPointer(1000) < 0, "a climb moves the pointer up (negative y)");
  assert.ok(vsiPointer(-1000) > 0, "a descent moves it down");
  near(vsiPointer(-1000) - vsiPointer(1000), dn1 - up1, 2, "1000 fpm marks");
  near(vsiPointer(-2000) - vsiPointer(2000), dn2 - up2, 2, "2000 fpm marks");
});

// --- Transponder (BASELINE #30) ---

test("VFR always sets 1200 from a discrete code, even with an older code remembered (Nav III Pilot's Guide p.124: the VFR softkey sets the pre-programmed VFR code)", () => {
  assert.deepEqual(vfr("3456", "4521"), { code: "1200", saved: "3456" });
});

// --- Radio ---

const VOR = (id, freq, lat, lon, magVar) => ({ id, type: "VOR", freq, lat, lon, ...(magVar !== undefined && { magVar }) });
const RADIOS = { nav1: { active: 113.9, standby: 110.1 }, nav2: { active: 112.3, standby: 110.1 }, com1: { active: 118, standby: 118 }, com2: { active: 118, standby: 118 } };

test("NAV tuning identifies only a VOR on the tuned frequency, the nearest one, magnetic bearing = true minus east variation (radio.ts header; PHAK ch.16 'east is least')", () => {
  const points = [
    VOR("FAR", "113.90", 34, -112), // 60 nm north, the right frequency
    VOR("OTH", "116.00", 33.1, -112), // nearer, wrong frequency
    { id: "APT", type: "APT", freq: "113.90", lat: 33.05, lon: -112 }, // nearer, right frequency, not a VOR
    VOR("TWO", "112.30", 33, -111, 10), // NAV2: due east, variation 10 E
  ];
  const { radios, bearings } = tuneNav(RADIOS, points, 33, -112);
  assert.equal(radios.nav1.id, "FAR");
  assert.equal(bearings.NAV1.id, "FAR");
  near(bearings.NAV1.bearing, 0, 0.01, "due north, no variation");
  near(bearings.NAV1.distance, 60, 0.1, "one degree of latitude is 60 nm");
  assert.equal(radios.nav2.id, "TWO");
  near(bearings.NAV2.bearing, 80, 0.5, "true 90 minus 10 E");
  const none = tuneNav(RADIOS, [VOR("OTH", "116.00", 33.1, -112)], 33, -112);
  assert.equal(none.radios.nav1.id, "");
  assert.equal(none.bearings.NAV1, undefined);
});

test("localizers are 108.10 to 111.95 MHz with odd tenths (AIM 1-1-9; radio.ts isLocalizer doc)", () => {
  for (const f of [108.1, 109.3, 111.95, 110.55]) assert.equal(isLocalizer(f), true, String(f));
  for (const f of [108.0, 108.2, 112.1, 113.9, 107.9, 117.95]) assert.equal(isLocalizer(f), false, String(f));
});

const MS = (patch) => ({ cdiSource: "NAV2", failed: {}, radios: { ...RADIOS, nav1: { active: 109.3, standby: 110 } }, bearings: { NAV1: { id: "L", bearing: 10, distance: 1 }, NAV2: { id: "V", bearing: 250, distance: 9 } }, ...patch });

test("CRS centering uses the radio driving the CDI, NAV2 included, never a failed or localizer source (radio.ts centerBearing doc; Nav III Pilot's Guide, CRS knob push)", () => {
  // NAV1 is a localizer and failed; NAV2 is a received VOR driving the CDI.
  assert.equal(centerBearing(MS({ failed: { nav1: true } }), 2), 250);
  assert.equal(centerBearing(MS({}), 1), null, "NAV1 is not the CDI source");
  assert.equal(centerBearing(MS({ failed: { nav2: true } }), 2), null, "failed NAV2");
  assert.equal(centerBearing(MS({ radios: { ...RADIOS, nav2: { active: 110.3, standby: 110 } } }), 2), null, "NAV2 tuned to a localizer");
  assert.equal(centerBearing(MS({ bearings: {} }), 2), null, "no station received");
  assert.equal(centerBearing(MS({ bearings: { NAV2: { id: "V", bearing: NaN } } }), 2), null, "no valid bearing");
  assert.equal(centerBearing(MS({ cdiSource: "NAV1", radios: { ...RADIOS } }), 1), 10, "NAV1 VOR driving the CDI");
  assert.equal(centerBearing(MS({ radios: { ...RADIOS } }), 1), null, "NAV1 a received VOR, but NAV2 drives the CDI");
});

test("bearing window: hidden for OFF and a localizer, NO DATA without a bearing, ident and distance with one (Nav III Pilot's Guide p.61)", () => {
  const s = MS({});
  assert.equal(bearingInfo(s, "OFF"), null);
  assert.equal(bearingInfo(s, "NAV1"), null, "NAV1 is a localizer");
  assert.deepEqual(bearingInfo(s, "NAV2"), { ident: "V", bearing: 250, distance: 9 });
  assert.deepEqual(bearingInfo({ ...s, failed: { nav2: true } }, "NAV2"), { ident: "112.30", bearing: null }, "failed radio: its frequency, NO DATA");
  assert.deepEqual(bearingInfo({ ...s, bearings: {} }, "GPS"), { ident: "", bearing: null }, "GPS has no frequency");
  assert.deepEqual(bearingInfo({ ...s, bearings: { GPS: { id: "KPHX", bearing: 45, distance: 3 } } }, "GPS"), { ident: "KPHX", bearing: 45, distance: 3 });
});

const fixes = ["IAF", "FAF", "MAP", "MISSED"].map((role) => ({ id: role, approach: "RNAV 18", role, lat: 33, lon: -112 }));

test("planTarget: GPS APR may arm for the plan's active leg, not for an off-plan diversion or a standalone direct-to (Nav III Pilot's Guide pp.192, 455; radio.ts planTarget comment)", () => {
  assert.equal(planTarget({}), true, "HSI indications only: the host has not supplied a plan");
  assert.equal(planTarget({ activeLeg: -1 }), false, "-1 is an off-plan direct-to");
  assert.equal(planTarget({ activeLeg: 0 }), true, "an active leg without a plan");
  assert.equal(planTarget({ route: fixes }), true, "a plan without an active leg");
  assert.equal(planTarget({ route: fixes, activeLeg: 1 }), true, "on the approach");
  assert.equal(planTarget({ route: ["KPHX", "KTUS"], activeLeg: 1 }), true, "en route plan, string legs");
  assert.equal(planTarget({ route: fixes, activeLeg: 3 }), false, "the missed approach");
  assert.equal(planTarget({ route: fixes, activeLeg: 9 }), false, "no such leg");
  assert.equal(planTarget({ route: ["KTUS"], activeLeg: 0, directFrom: { lat: 33, lon: -112 } }), false, "standalone direct-to a string fix");
  assert.equal(planTarget({ route: [{ id: "WPT", lat: 33, lon: -112 }], activeLeg: 0, directFrom: { lat: 33, lon: -112 } }), false, "standalone direct-to a waypoint");
  assert.equal(planTarget({ route: [fixes[1]], activeLeg: 0, directFrom: { lat: 33, lon: -112 } }), true, "direct-to an approach fix");
  assert.equal(planTarget({ route: ["KTUS"], activeLeg: 0 }), true, "a one-point plan without a direct-to");
  assert.equal(planTarget({ route: ["KPHX", "KTUS"], activeLeg: 1, directFrom: { lat: 33, lon: -112 } }), true, "direct-to within a plan");
});

// --- Navigation (BASELINE #28) ---

const A = { id: "AAA", type: "VOR", lat: 33, lon: -112 };
const B = { id: "BBB", type: "VOR", lat: 34, lon: -112 };

test("legReadout: ETE only for a positive ground speed, none without an active leg (README 'legReadout'; ETE = distance / ground speed)", () => {
  const base = { route: ["AAA", "BBB"], points: [A, B], activeLeg: 1, lat: 33.5, lon: -112 };
  near(legReadout({ ...base, groundspeed: 120 }).ete, 30 * 3600 / 120, 2, "30 nm at 120 kt");
  assert.equal(legReadout({ ...base, groundspeed: -120 }).ete, null, "negative ground speed");
  assert.equal(legReadout({ ...base, groundspeed: 0 }).ete, null);
  assert.equal(legReadout({ route: ["AAA", "BBB"], points: [A, B], lat: 33.5, lon: -112, groundspeed: 120 }).leg, null, "no active leg given: the default is none");
  const r = legReadout({ ...base, magVar: 10 });
  near(r.dtk, 350, 0.01, "true 000 minus 10 E");
  near(r.leg.brg, 350, 0.01);
  assert.equal(r.leg.from, "AAA");
  assert.equal(legReadout({ ...base, magVar: NaN }).leg, null, "invalid variation clears the strip");
  assert.equal(legReadout({ ...base, lat: undefined }).leg, null, "no position");
});

test("legReadout: a zero-length leg has no DTK; a hold's DTK is its published course and has no ETE (navigation.ts comment; Pilot's Guide hold)", () => {
  const same = { ...B, id: "CCC" };
  assert.equal(legReadout({ route: ["BBB", "CCC"], points: [B, same], activeLeg: 1, lat: 33.5, lon: -112 }).dtk, null);
  const hold = { ...B, id: "BBB", hold: { course: 123, turn: "R", time: 1 } };
  const r = legReadout({ route: ["AAA", hold], points: [A], activeLeg: 1, lat: 33.5, lon: -112, groundspeed: 100, magVar: 10 });
  assert.equal(r.dtk, 123);
  assert.equal(r.ete, null);
});

test("courseReadout: GPS course from DTK unless OBS; validity needs a source and a leg (README 'courseReadout')", () => {
  const base = { route: ["AAA", "BBB"], points: [A, B], activeLeg: 1, lat: 33.5, lon: -112, course: 77 };
  const g = courseReadout({ ...base, cdiSource: "GPS" });
  near(g.course, 0, 0.01);
  assert.equal(g.cdiValid, true);
  assert.equal(courseReadout({ ...base, cdiSource: "GPS", obs: true }).course, 77, "OBS: the selected course");
  assert.equal(courseReadout({ ...base, cdiSource: "OFF" }).cdiValid, false);
  assert.equal(courseReadout({ ...base, cdiSource: "NAV1" }).course, 77);
  assert.equal(courseReadout({ ...base, cdiSource: "NAV1" }).cdiValid, true);
  const noLeg = courseReadout({ ...base, activeLeg: -1, cdiSource: "GPS" });
  assert.equal(noLeg.cdiValid, false, "GPS with no leg");
  assert.equal(courseReadout({ ...base, cdiSource: "GPS", dtk: 200, ete: 5 }).course, 200, "a host DTK");
  assert.equal(courseReadout({ ...base, cdiSource: "GPS", dtk: 200, ete: 5 }).ete, 5);
  assert.equal(courseReadout({ course: 77, cdiSource: "GPS" }).course, 77, "no route: the host drives the CDI");
  near(courseReadout({ ...base, cdiSource: "GPS", groundspeed: 120 }).ete, 30 * 3600 / 120, 2, "ETE worked out when the host gives none");
  assert.equal(courseReadout({ ...base, cdiSource: "GPS", groundspeed: 120, ete: null }).ete, null, "an explicit blank");
});

// --- GPS CDI (BASELINE #19, #20) ---

const fly = (c, input, nm, gs = 120) => c.update({ xtk: 0, gs, dt: (nm * 3600) / gs, ...input });

test("angular (LPV) full scale is floored at 350 ft (AIM 1-1-17 / TSO-C146 LPV: lateral full scale reaches +-350 ft; gps-cdi.ts doc)", () => {
  const c = new GpsCdi();
  fly(c, { phase: 2 }, 5);
  const r = fly(c, { phase: 5, angularWidth: 0.01 }, 5);
  near(r.fullScale, 350 * 0.3048 / 1852, 1e-9, "350 ft in nm");
});

test("angular phase ramps linearly over 1 nm to the approach's width and follows a new width (gps-cdi.ts doc, the trainer's behavior)", () => {
  const c = new GpsCdi();
  fly(c, { phase: 2 }, 5); // terminal, 1.0
  near(fly(c, { phase: 5, angularWidth: 0.3 }, 0.5).fullScale, 0.65, 1e-9, "half of 1.0 to 0.3");
  near(fly(c, { phase: 5, angularWidth: 0.3 }, 0.25).fullScale, 0.475, 1e-9, "linear, not proportional to what is left");
  near(fly(c, { phase: 5, angularWidth: 0.3 }, 5).fullScale, 0.3, 1e-9);
  near(fly(c, { phase: 5, angularWidth: 0.2 }, 0.5).fullScale, 0.25, 1e-9, "a new width ramps from where it is");
  near(fly(c, { phase: 5 }, 5).fullScale, 0.3, 1e-9, "without SBAS width, 0.3 nm");
});

test("ground speed of exactly 2000 kt still ramps (gps-cdi.ts GpsCdiInput.gs: 0 only above 2000 kt)", () => {
  const c = new GpsCdi();
  fly(c, { phase: 1 }, 0);
  near(c.update({ phase: 2, xtk: 0, gs: 2000, dt: 0.45 }).fullScale, 1.75, 1e-9, "0.25 nm flown");
});

test("terminal until beyond 31 nm once terminal (gps-cdi.ts terminal doc)", () => {
  assert.equal(terminal(true, 31), true);
  assert.equal(terminal(true, 31.01), false);
  assert.equal(terminal(false, 30), true);
  assert.equal(terminal(false, 30.5), false);
});

test("approach (LNAV) full scale at and inside the FAF is the approach width (gps-cdi.ts doc: ramps over the 2 nm before the FAF)", () => {
  const c = new GpsCdi();
  fly(c, { phase: 2 }, 5);
  near(fly(c, { phase: 4, fafNm: 3, approachWidth: 0.3 }, 0).fullScale, 1, 1e-9, "1.0 beyond 2 nm");
  near(fly(c, { phase: 4, fafNm: 2, approachWidth: 0.3 }, 0).fullScale, 1, 1e-9, "1.0 at 2 nm");
  near(fly(c, { phase: 4, fafNm: 1, approachWidth: 0.3 }, 0).fullScale, 0.65, 1e-9, "halfway down the ramp");
  near(fly(c, { phase: 4, fafNm: 0, approachWidth: 0.3 }, 0).fullScale, 0.3, 1e-9);
  const d = new GpsCdi();
  fly(d, { phase: 2 }, 5);
  // Entering approach at the FAF itself (no ramp distance left): the approach width at once.
  near(fly(d, { phase: 4, fafNm: 0, approachWidth: 0.25 }, 0).fullScale, 0.25, 1e-9);
});

// --- nav.ts (BASELINE #17, #18) ---

test("nearest: magnetic bearing is true bearing minus east variation (PHAK ch.16 'east is least'; README: east-positive magVar)", () => {
  const list = [{ id: "N", lat: 34, lon: -112 }, { id: "E", lat: 33, lon: -111.9 }];
  const r = nearest(list, 33, -112, 10);
  assert.equal(r[0].item.id, "E", "nearest first");
  near(r[0].brg, 80, 0.1);
  near(r[1].brg, 350, 0.01);
  near(nearest(list, 33, -112, -10)[1].brg, 10, 0.01, "west variation adds");
});

test("pastMap: beyond the MAP along the leg into it, on an oblique final (Pilot's Guide SUSP; nav.ts pastMap doc)", () => {
  const map = { id: "RW18", approach: "RNAV 18", role: "MAP", lat: 33, lon: -112 };
  const nmLon = 60 * Math.cos((33 * Math.PI) / 180);
  // Final from the north-east (10 nm east, 10 nm north of the MAP).
  const directFrom = { lat: 33 + 10 / 60, lon: -112 + 10 / nmLon };
  const s = (dn, de) => ({ route: [map], activeLeg: 0, directFrom, points: [], airports: [], lat: 33 + dn / 60, lon: -112 + de / nmLon });
  assert.equal(pastMap(s(0.1, -0.5)), true, "0.5 nm west, 0.1 nm north: beyond the MAP along the inbound course");
  assert.equal(pastMap(s(0.5, 0.1)), false, "short of it");
  assert.equal(pastMap(s(-0.5, -0.5)), true, "south-west of it");
});
