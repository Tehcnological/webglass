// Mutation survivors in src/afcs.ts (BASELINE.md #1 to #9 and the control laws). Sources: the GFC 700 AFCS section of
// the Cessna Nav III Pilot's Guide (190-00498 and the NXi 190-02177-00), as afcs.ts cites it, and README "Autopilot":
// "the command bars point the right way at sensible rates". Directional expectations are the README contract; exact
// numbers are used only where a guide or the module's documented constants give them.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Afcs, toyFly } from "../dist/afcs.js";

const RADIOS = { nav1: { active: 113.9, standby: 110.1 }, nav2: { active: 109.3, standby: 110.1 }, com1: { active: 118, standby: 118 }, com2: { active: 118, standby: 118 } };
const S = {
  pitch: 2, roll: 0, heading: 90, ias: 100, alt: 3000, vsi: 0, headingBug: 90, course: 90, selectedAlt: 5000, cdiSource: "NAV1",
  cdiDots: 0, cdiValid: true, gs: null, gpsMode: "ENR", radios: RADIOS, failed: {}, vnv: null,
};
const setup = (s = {}, options = { pft: 0 }) => {
  const a = new Afcs(options);
  let t = 0;
  let state = { ...S, ...s };
  let out = a.update(state, t);
  return {
    a,
    get out() { return out; },
    press: (...keys) => { for (const k of keys) a.press(k); out = a.update(state, t); return out; },
    fly: (patch = {}, dt = 100) => { state = { ...state, ...patch }; t += dt; return (out = a.update(state, t)); },
  };
};
const ils = { cdiSource: "NAV2" }; // 109.3 is a localizer
const lpv = { cdiSource: "GPS", gpsMode: "LPV" };
const fixes = ["IAF", "FAF", "MAP", "MISSED"].map((role) => ({ id: role, approach: "RNAV 18", role }));

// --- Approach vertical capture (BASELINE #1, #2, #3) ---

test("GS and GP armed: no capture while the needle is off center without crossing it (Pilot's Guide GS/GP: captured as the needle centers)", () => {
  for (const src of [ils, lpv]) {
    const u = setup({ ...src, gs: 0.8 });
    u.press("ALT", "APR");
    assert.equal(u.out.display.lateralActive.text, src === ils ? "LOC" : "GPS");
    let o = u.fly({ gs: 0.6 });
    assert.equal(o.display.verticalActive.text, "ALT", "0.8 to 0.6 dots: still armed");
    assert.match(o.display.verticalArmed.text, /G[SP]/);
    o = u.fly({ gs: -0.6 });
    assert.equal(o.display.verticalActive.text, src === ils ? "GS" : "GP", "across center between updates");
  }
});

test("a first valid glideslope reading after a flag is not a crossing (Pilot's Guide GS: captured as the needle centers)", () => {
  for (const src of [ils, lpv]) {
    const u = setup({ ...src, gs: null });
    u.press("ALT", "APR");
    const o = u.fly({ gs: -0.6 });
    assert.equal(o.display.verticalActive.text, "ALT");
    assert.equal(u.fly({ gs: -0.4 }).display.verticalActive.text, "ALT");
  }
});

test("GS captures only after LOC, GP only after GPS lateral capture (Pilot's Guide APR: the glideslope is armed until the localizer is captured)", () => {
  for (const src of [ils, lpv]) {
    const u = setup({ ...src, gs: 0.8, cdiDots: 1.5 });
    u.press("ALT", "APR");
    assert.equal(u.out.display.lateralArmed.text, src === ils ? "LOC" : "GPS");
    let o = u.fly({ gs: 0 });
    assert.equal(o.display.verticalActive.text, "ALT", "centered glideslope, lateral still armed");
    o = u.fly({ cdiDots: 0.2 });
    assert.equal(o.display.lateralActive.text, src === ils ? "LOC" : "GPS");
    assert.equal(o.display.verticalActive.text, src === ils ? "GS" : "GP");
  }
});

test("GP is not captured by a crossing that happened before the FAF was active (Nav III Pilot's Guide p.455; afcs.ts canCaptureGp)", () => {
  const u = setup({ ...lpv, route: fixes, activeLeg: 0, gs: 0.5 });
  u.press("ALT", "APR");
  // Above the path on the IAF leg, below it at the next update with the FAF leg active: the crossing began before
  // capture was permitted.
  const o = u.fly({ activeLeg: 1, gs: -0.5 });
  assert.equal(o.display.verticalActive.text, "ALT", "now past the FAF but below the path, no centering seen");
  assert.equal(o.display.verticalArmed.text, "GP");
  assert.equal(u.fly({ gs: 0.05 }).display.verticalActive.text, "GP", "captures as it centers");
});

test("GS captures within a tenth of a dot of center (afcs.ts 'near center'); a needle 0.11 off waits", () => {
  const u = setup({ ...ils, gs: 0.8 });
  u.press("ALT", "APR");
  assert.equal(u.fly({ gs: 0.11 }).display.verticalActive.text, "ALT");
  assert.equal(u.fly({ gs: 0.1 }).display.verticalActive.text, "GS");
});

// --- Navigation source (BASELINE #4, #5) ---

test("NAV and APR do nothing with the CDI source OFF, even with a valid flag (Pilot's Guide: NAV needs a navigation source; afcs.ts navKind)", () => {
  for (const key of ["NAV", "APR", "BC"]) {
    const o = setup({ cdiSource: "OFF" }).press(key);
    assert.equal(o.fd, null, key);
    assert.equal(o.display.lateralActive.text, "");
  }
});

test("BC captures only within 105 degrees of the reciprocal course (Pilot's Guide BC; afcs.ts inside)", () => {
  // Course 090: the back course is flown heading 270.
  for (const [heading, captured] of [[270, true], [270 + 105, true], [165, true], [90, false], [270 + 106, false], [164, false]]) {
    const o = setup({ ...ils, heading, headingBug: heading }).press("BC");
    assert.equal(o.display.lateralActive.text, captured ? "BC" : "ROL", `heading ${heading}`);
    assert.equal(o.display.lateralArmed.text, captured ? "" : "BC", `heading ${heading}`);
  }
});

test("LOC captures only within 105 degrees of the course, 105 included (Pilot's Guide LOC; afcs.ts inside)", () => {
  for (const [heading, captured] of [[90 + 105, true], [90 - 105, true], [90 + 106, false]]) {
    const o = setup({ ...ils, heading, headingBug: heading }).press("NAV");
    assert.equal(o.display.lateralActive.text, captured ? "LOC" : "ROL", `heading ${heading}`);
  }
});

// --- CWS (BASELINE #8) and its reference synchronization ---

test("CWS released without having been pressed does not resynchronize the references (Pilot's Guide CWS)", () => {
  const u = setup();
  u.press("FD");
  u.fly({ pitch: 8, roll: 15 });
  u.a.cws(false);
  const o = u.fly();
  assert.equal(o.fd.pitch, 2, "pitch reference kept");
  assert.equal(o.fd.roll, 0, "roll reference kept");
});

test("CWS sets new ALT, VS and FLC references on release (Pilot's Guide CWS: new references on release, by active mode)", () => {
  const alt = setup();
  alt.press("ALT");
  alt.a.cws(true);
  alt.fly({ alt: 3504 });
  alt.a.cws(false);
  assert.equal(alt.fly().display.verticalReference.text, "3500FT", "nearest 10 ft");
  const vs = setup({ vsi: 500 });
  vs.press("VS");
  vs.a.cws(true);
  vs.fly({ vsi: 820 });
  vs.a.cws(false);
  assert.equal(vs.fly().display.verticalReference.text, "800FPM", "nearest 100 fpm");
  const flc = setup();
  flc.press("FLC");
  flc.a.cws(true);
  flc.fly({ ias: 85.4 });
  flc.a.cws(false);
  assert.equal(flc.fly().display.verticalReference.text, "85KT");
  assert.equal(flc.out.display.airspeedRef, 85);
});

test("CWS released in GA or TO reverts to Pitch and Roll Hold at the new attitude (Pilot's Guide CWS; afcs.ts sync)", () => {
  for (const onGround of [false, true]) {
    const u = setup({ onGround });
    u.press("GA");
    u.a.cws(true);
    u.fly({ pitch: 5, roll: 12 });
    u.a.cws(false);
    const o = u.fly();
    assert.equal(o.display.lateralActive.text, "ROL");
    assert.equal(o.display.verticalActive.text, "PIT");
    assert.equal(o.fd.pitch, 5);
    assert.equal(o.fd.roll, 12);
  }
});

// --- Air data (BASELINE #7) ---

test("ALT, VS and FLC refuse to engage with air data failed: Pitch Hold stays, steady green (Pilot's Guide AFCS: modes need air data)", () => {
  for (const failed of [{ altitude: true }, { vsi: true }, { airspeed: true }]) {
    for (const key of ["ALT", "VS", "FLC"]) {
      const u = setup({ failed });
      u.press("FD");
      const o = u.press(key);
      assert.deepEqual(o.display.verticalActive, { text: "PIT", color: "green", flash: false }, `${key} ${Object.keys(failed)}`);
    }
  }
});

// --- ALTS and ALTV (BASELINE #9) ---

test("ALTS, not ALTV, is armed without VNV selected even with a VNV profile (Pilot's Guide VNV: ALTV only with VNV)", () => {
  const vnv = { dev: null, target: 4000, vsr: -500 };
  const u = setup({ alt: 5000, selectedAlt: 3000, cdiSource: "GPS", vnv });
  assert.equal(u.press("FD").display.verticalArmed.text, "ALTS");
  assert.equal(u.press("VNV").display.verticalArmed.text, "ALTV VPTH", "with VNV the VNV target comes first");
  // Regression pin (no guide text for a tie): VNV target at the selected altitude arms ALTS.
  const tie = setup({ alt: 5000, selectedAlt: 4000, cdiSource: "GPS", vnv });
  assert.equal(tie.press("VNV").display.verticalArmed.text, "ALTS VPTH");
});

// --- Control laws: the command bars point the right way (README "Autopilot") ---

test("ALT and ALTS: below the reference the bars pitch up, above it down (README Autopilot contract)", () => {
  const u = setup({ alt: 3000 });
  u.press("ALT");
  assert.ok(u.fly({ alt: 2900 }).fd.pitch > 2, "below: up");
  assert.ok(u.fly({ alt: 3100 }).fd.pitch < 2, "above: down");
  assert.ok(u.fly({ alt: 3000, vsi: 500 }).fd.pitch < 2, "on altitude climbing: down");
  // ALTS: capturing 5000 from below.
  const c = setup({ alt: 4900, vsi: 800 });
  const o = c.press("FD");
  assert.equal(o.display.verticalActive.text, "ALTS");
  assert.equal(o.display.verticalReference.text, "5000FT");
  assert.ok(c.fly({ alt: 4950, vsi: 800 }).fd.pitch < 2, "at 800 fpm 50 ft below: reduce the climb");
  assert.ok(c.fly({ alt: 4800, vsi: 0 }).fd.pitch > 2, "200 ft below and level: climb");
});

test("VS: the bars pitch toward the reference vertical speed, within 3 degrees a step (README Autopilot; afcs.ts vs())", () => {
  const u = setup({ vsi: 500 });
  u.press("VS");
  assert.ok(u.fly({ vsi: 0 }).fd.pitch > 2);
  assert.ok(u.fly({ vsi: 1000 }).fd.pitch < 2);
  const big = u.fly({ vsi: -3000 }).fd.pitch;
  assert.ok(big > 2 && big <= 5, `limited to 3 degrees above the attitude, got ${big}`);
});

test("FLC: faster than the reference pitches up, slower pitches down, never away from the selected altitude (Pilot's Guide FLC)", () => {
  const u = setup({ ias: 100, alt: 3000, selectedAlt: 5000 });
  u.press("FLC");
  assert.ok(u.fly({ ias: 110, vsi: 500 }).fd.pitch > 2, "fast: up");
  assert.ok(u.fly({ ias: 90, vsi: 500 }).fd.pitch < 2, "slow: down");
  const p = u.fly({ ias: 50, vsi: 500 }).fd.pitch;
  assert.ok(p >= -1 && p < 2, `at most 3 degrees a step, got ${p}`);
  // Climbing to a higher selected altitude, a slow aircraft is not commanded into a descent.
  assert.ok(u.fly({ ias: 50, vsi: -200 }).fd.pitch > 2, "would descend: held to level at least");
  const d = setup({ ias: 100, alt: 5000, selectedAlt: 3000, vsi: -500 });
  d.press("FLC");
  assert.ok(d.fly({ ias: 120, vsi: 200 }).fd.pitch < 2, "descending to a lower altitude: never climbs");
  const n = setup({ ias: 100, alt: 3000, selectedAlt: null });
  n.press("FLC");
  assert.ok(n.fly({ ias: 110 }).fd.pitch > 2, "no selected altitude: the speed alone");
});

test("NAV: intercept toward the course, track it, BC with reverse sensing (Pilot's Guide NAV and BC; README Autopilot)", () => {
  // Course 090, needle right (course to the right): turn right.
  const v = setup({ cdiDots: 0.8 });
  v.press("NAV");
  assert.equal(v.out.display.lateralActive.text, "VOR");
  assert.ok(v.out.fd.roll > 0, "needle right: right");
  assert.ok(v.fly({ cdiDots: -0.8 }).fd.roll < 0, "needle left: left");
  assert.equal(v.fly({ cdiDots: 0, heading: 90 }).fd.roll, 0, "established: wings level");
  // VOR and LOC bank no more than 10 degrees once within half a dot; GPS keeps the full 22 (afcs.ts command).
  const lim = setup({ cdiDots: 0.3, heading: 30, headingBug: 30 });
  lim.press("NAV");
  assert.equal(lim.out.fd.roll, 10);
  assert.ok(lim.fly({ cdiDots: 0.6 }).fd.roll > 10);
  const gps = setup({ cdiSource: "GPS", cdiDots: 0.3, heading: 30, headingBug: 30 });
  gps.press("NAV");
  assert.ok(gps.out.fd.roll > 10, "GPS: standard rate, not 10");
  // BC: flying 270 on a 090 localizer, the needle right means the course is to the left of the aircraft.
  const bc = setup({ ...ils, heading: 270, headingBug: 270, cdiDots: 0.5 });
  bc.press("BC");
  assert.equal(bc.out.display.lateralActive.text, "BC");
  assert.ok(bc.out.fd.roll < 0, "reverse sensing");
  assert.equal(bc.fly({ cdiDots: 0 }).fd.roll, 0, "on the back course heading 270");
});

test("NAV intercept angle is at most 45 degrees (afcs.ts command: intercept at up to 45 degrees)", () => {
  // Heading already 45 degrees toward the course with a full-scale needle: no further turn.
  const u = setup({ cdiDots: 0.9, heading: 135, headingBug: 135 });
  u.press("NAV");
  assert.equal(u.out.display.lateralActive.text, "VOR");
  assert.ok(u.fly({ cdiDots: 2.4 }).fd.roll <= 0, "past a 45 degree intercept: no more right bank");
  assert.ok(u.fly({ heading: 120, headingBug: 120 }).fd.roll > 0, "at 30 degrees: turn right");
});

test("GS and GP: descent of about 3 degrees, steeper above the path (Pilot's Guide GS; afcs.ts: a 3 degree descent corrected toward the needle)", () => {
  const u = setup({ ...ils, gs: 0 });
  u.press("APR");
  assert.equal(u.out.display.verticalActive.text, "GS");
  const at = u.fly({ vsi: -530 }).fd.pitch;
  assert.ok(Math.abs(at - 2) < 0.01, `on the path at 530 fpm and 100 kt: hold, got ${at}`);
  // gs > 0: needle above, aircraft below the path: shallower.
  assert.ok(u.fly({ gs: 0.5, vsi: -530 }).fd.pitch > 2);
  assert.ok(u.fly({ gs: -0.5, vsi: -530 }).fd.pitch < 2);
});

test("MAXSPD in VS and FLC pitches up over the autopilot's speed (Pilot's Guide overspeed protection)", () => {
  for (const key of ["VS", "FLC"]) {
    const u = setup({ ias: 150, pitch: -5, vsi: -1000, selectedAlt: 1000 }, { pft: 0, maxSpeed: 140 });
    u.press(key);
    const o = u.fly({ vsi: -1500 });
    assert.equal(o.display.maxspd, true, key);
    assert.ok(o.fd.pitch > -5, key);
  }
});

// --- Holds and limits ---

test("Pitch Hold reference clamped to -15..+20 degrees; Roll Hold to 22 degrees (Pilot's Guide AFCS limits)", () => {
  assert.equal(setup({ pitch: 30 }).press("FD").fd.pitch, 20);
  assert.equal(setup({ pitch: -30 }).press("FD").fd.pitch, -15);
  assert.equal(setup({ roll: 30 }).press("FD").fd.roll, 22);
});

// --- toyFly (README Autopilot: pitch up to 3 deg/s, roll 8 deg/s, airspeed 2 kt/s) ---

test("toyFly moves pitch, roll and airspeed toward the command at the README's rates, and turns the way it banks", () => {
  const ac = { pitch: 0, roll: 0, ias: 100, alt: 3000, heading: 90, course: 90, cdiDots: 0 };
  const r = toyFly(ac, { pitch: 10, roll: 20 }, 1);
  assert.equal(r.pitch, 3);
  assert.equal(r.roll, 8);
  assert.ok(r.ias < 100 && r.ias >= 98, "nose up slows, at most 2 kt/s");
  assert.ok(r.heading > 90, "right bank turns right");
  assert.ok(r.vsi > 0 && r.alt > 3000, "nose up above 1 degree climbs");
  const l = toyFly(ac, { pitch: -10, roll: -20 }, 1);
  assert.equal(l.pitch, -3);
  assert.equal(l.roll, -8);
  assert.ok(l.heading < 90 && l.vsi < 0 && l.alt < 3000);
  assert.ok(l.ias > 100);
  const w = toyFly({ ...ac, heading: 359, roll: 20 }, { pitch: 0, roll: 20 }, 1);
  assert.ok(w.heading >= 0 && w.heading < 10, `wraps past north, got ${w.heading}`);
  // Heading right of the course moves the needle right (the course is now to the left... of the track): sign check.
  const c = toyFly({ ...ac, heading: 120 }, { pitch: 0, roll: 0 }, 10);
  assert.ok(c.cdiDots < 0, "flying right of the course drifts right of it: the needle moves left");
  assert.equal(toyFly({ ...ac, cdiDots: 2.4, heading: 60 }, { pitch: 0, roll: 0 }, 1000).cdiDots, 2.4, "needle limited to 2.4 dots");
});

// --- Second batch: mode sets, keys and CWS details ---

test("GPS APR arms on every approach annunciation, GP only with a glidepath (Pilot's Guide GPS approach modes; afcs.ts GPS_APPROACH)", () => {
  for (const [gpsMode, gp] of [["LNAV", false], ["LNAV+V", true], ["L/VNAV", true], ["LPV", true], ["LP", false], ["LP+V", true]]) {
    const o = setup({ cdiSource: "GPS", gpsMode, gs: 0.5 }).press("APR");
    assert.equal(o.display.lateralActive.text, "GPS", gpsMode);
    assert.equal(o.display.verticalArmed.text, gp ? "ALTS GP" : "ALTS", gpsMode);
  }
  for (const gpsMode of ["ENR", "TERM", "DPRT", "MAPR"]) assert.equal(setup({ cdiSource: "GPS", gpsMode }).press("APR").fd, null, gpsMode);
});

test("ALTS is armed toward the selected altitude in PIT, VS, FLC and GA, not in ALT (Pilot's Guide, altitude capture)", () => {
  for (const key of ["FD", "VS", "FLC", "GA"]) assert.equal(setup().press(key).display.verticalArmed.text, "ALTS", key);
  assert.equal(setup({ onGround: true }).press("GA").display.verticalArmed.text, "ALTS", "TO");
  assert.equal(setup().press("ALT").display.verticalArmed.text, "", "holding altitude: nothing to capture");
  assert.equal(setup({ selectedAlt: null }).press("FD").display.verticalArmed.text, "", "no selected altitude");
});

test("ALTS reverts to Pitch Hold when air data fails (Pilot's Guide: modes needing air data)", () => {
  const u = setup({ alt: 4900, vsi: 800 });
  assert.equal(u.press("FD").display.verticalActive.text, "ALTS");
  assert.deepEqual(u.fly({ failed: { altitude: true } }).display.verticalActive, { text: "PIT", color: "yellow", flash: true });
});

test("MAXSPD also protects ALTS but not GA (Pilot's Guide overspeed protection; afcs.ts OVERSPEED_MODES)", () => {
  const u = setup({ alt: 4900, vsi: 800, ias: 150 });
  assert.equal(u.press("FD").display.verticalActive.text, "ALTS");
  assert.equal(u.out.display.maxspd, true);
  assert.equal(setup({ ias: 150 }).press("GA").display.maxspd, false);
});

test("Roll Hold: a 6 degree bank is held, under 6 rolls wings level (Pilot's Guide, Roll Hold)", () => {
  assert.equal(setup({ roll: 6 }).press("FD").fd.roll, 6);
  assert.equal(setup({ roll: -6 }).press("FD").fd.roll, -6);
  assert.equal(setup({ roll: 5.9 }).press("FD").fd.roll, 0);
});

test("pft 0 skips the preflight test: no pass tone, no callback (README Autopilot: 0 skips it)", () => {
  let passes = 0;
  const u = setup({}, { pft: 0, onPreflightPass: () => passes++ });
  assert.equal(u.out.tone, null);
  assert.equal(u.fly().tone, null);
  assert.equal(passes, 0);
  assert.equal(u.press("AP").ap, true, "engages at once");
});

test("a servo power cycle with the autopilot on is an automatic disconnect, red AP and the continuous tone (Line Maintenance Manual p.2-81; Pilot's Guide p.468)", () => {
  const u = setup();
  u.press("AP");
  u.a.cycleServos();
  const o = u.fly();
  assert.equal(o.ap, false);
  assert.deepEqual(o.display.status, { text: "AP", color: "red", flash: true });
  assert.equal(o.tone.kind, "automatic");
  assert.equal(o.tone.end, null);
});

test("a lost lateral mode's flash is acknowledged by its own key only (Pilot's Guide p.443)", () => {
  const u = setup({ heading: 140 });
  u.press("NAV");
  let o = u.fly({ cdiValid: false });
  assert.deepEqual(o.display.lateralActive, { text: "ROL", color: "yellow", flash: true });
  o = u.press("VS");
  assert.equal(o.display.lateralActive.flash, true, "another key does not acknowledge it");
  o = u.press("NAV");
  assert.equal(o.display.lateralActive.flash, false);
});

test("GA cancels VNV (Pilot's Guide GA: the vertical modes are replaced)", () => {
  const u = setup({ cdiSource: "GPS", alt: 5000, selectedAlt: 3000, vnv: { dev: null, target: 4000, vsr: -500 } });
  u.press("VNV");
  assert.match(u.out.display.verticalArmed.text, /VPTH/);
  assert.doesNotMatch(u.press("GA").display.verticalArmed.text, /VPTH/);
});

test("VS and FLC pressed again return to Pitch Hold (Pilot's Guide: pressing the active mode's key)", () => {
  for (const key of ["VS", "FLC", "ALT"]) {
    const u = setup();
    u.press(key);
    assert.equal(u.out.display.verticalActive.text, key);
    assert.equal(u.press(key).display.verticalActive.text, "PIT", key);
  }
  const h = setup();
  h.press("HDG");
  assert.equal(h.press("HDG").display.lateralActive.text, "ROL");
});

test("CWS with the flight director off turns it on in Roll and Pitch Hold; the references follow while held (Pilot's Guide CWS)", () => {
  const u = setup();
  u.a.cws(true);
  let o = u.fly({ pitch: 4, roll: 10 });
  assert.equal(o.display.lateralActive.text, "ROL");
  assert.equal(o.display.verticalActive.text, "PIT");
  assert.deepEqual(o.fd, { pitch: 4, roll: 10 }, "synchronized while held");
  const a = setup();
  a.press("ALT");
  a.a.cws(true);
  o = a.fly({ alt: 3504 });
  assert.equal(o.display.verticalReference.text, "3500FT", "the reference follows while CWS is held");
  const v = setup({ vsi: 500 });
  v.press("VS");
  v.a.cws(true);
  assert.equal(v.fly({ vsi: 820 }).display.verticalReference.text, "800FPM");
});

test("GS captures on a crossing whatever the GPS plan's sequencing: the FAF gate is GP's alone (Pilot's Guide GS; Nav III Pilot's Guide p.455 for GP)", () => {
  const u = setup({ ...ils, route: fixes, activeLeg: 0, gs: 0.5 });
  u.press("ALT", "APR");
  assert.equal(u.out.display.lateralActive.text, "LOC");
  assert.equal(u.fly({ gs: -0.5 }).display.verticalActive.text, "GS");
});
