// GFC 700 flight director and autopilot (Pilot's Guide, AFCS section).
import { test } from "node:test";
import assert from "node:assert/strict";
import { Afcs, PFT_S } from "../dist/afcs.js";

const RADIOS = { nav1: { active: 113.9, standby: 110.1 }, nav2: { active: 109.3, standby: 110.1 }, com1: { active: 118, standby: 118 }, com2: { active: 118, standby: 118 } };
const S = {
  pitch: 2, roll: 0, heading: 90, ias: 100, alt: 3000, vsi: 0, headingBug: 90, course: 90, selectedAlt: 5000, cdiSource: "NAV1",
  cdiDots: 0, cdiValid: true, gs: null, gpsMode: "ENR", radios: RADIOS, failed: {}, vnv: null,
};
// An AFCS with the aircraft in `s`, the last update at `t` ms; no preflight test unless `options` asks for one.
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
const modes = (o) => [o.display.lateralArmed.text, o.display.lateralActive.text, o.display.status.text, o.display.verticalActive.text, o.display.verticalReference.text, o.display.verticalArmed.text];

test("PFT cannot report a pass while attitude is unavailable", () => {
  let passes = 0;
  const u = setup({}, { pft: 1, onPreflightPass: () => passes++ });
  u.fly({ failed: { attitude: true } }, 1200);
  assert.equal(passes, 0);
  assert.equal(u.press("GA").fd, null);
  u.fly({ failed: {} }, 100);
  u.fly({}, 1000);
  assert.equal(passes, 1);
});

test("an interruption of attitude or PFT cannot leave CWS engaged after recovery", () => {
  for (const drop of [{ failed: { attitude: true } }, { faults: { pft: true } }]) {
    const u = setup();
    u.press("AP");
    u.a.cws(true);
    u.fly(drop);
    assert.equal(u.out.fd, null);
    u.fly({ failed: {}, faults: {} });
    const o = u.press("AP_DISC", "AP");
    assert.equal(o.ap, true);
    assert.equal(o.display.status.text, "AP");
  }
});

test("a failed heading or coupled receiver cannot drive NAV or capture from armed NAV", () => {
  for (const failed of [{ heading: true }, { nav1: true }]) {
    const u = setup({ heading: 140 });
    assert.equal(u.press("NAV").display.lateralActive.text, "VOR");
    const o = u.fly({ failed });
    assert.deepEqual(o.display.lateralActive, { text: "ROL", color: "yellow", flash: true });
    assert.equal(o.fd.roll, 0);
    assert.equal(u.press("NAV").display.lateralActive.text, "ROL");
    const a = setup({ cdiDots: 2 });
    a.press("NAV");
    assert.equal(a.fly({ cdiDots: 0, failed }).display.lateralActive.text, "ROL");
  }
  const u = setup({ failed: { nav2: true } });
  assert.equal(u.press("NAV").display.lateralActive.text, "VOR", "uncoupled failure is independent");
});

test("flagged IAS cannot set MAXSPD, command pitch or scale bank", () => {
  const cmds = [0, 80, 300, NaN].map(ias => {
    const u = setup({ ias, failed: { airspeed: true }, headingBug: 170 });
    const o = u.press("HDG");
    assert.equal(o.display.maxspd, false);
    assert.equal(o.fd.pitch, 2);
    assert.ok(o.fd.roll > 0 && o.fd.roll <= 22);
    return o.fd.roll;
  });
  assert.equal(new Set(cmds).size, 1, "the control law must not read a flagged input");
});

test("GS and GP cannot capture or keep flying on failed vertical speed or airspeed", () => {
  for (const source of [{ cdiSource: "NAV2" }, { cdiSource: "GPS", gpsMode: "LPV" }]) {
    for (const failed of [{ airspeed: true }, { vsi: true }]) {
      const u = setup({ ...source, gs: 0.5 });
      u.press("APR");
      assert.equal(u.fly({ gs: 0, failed }).display.verticalActive.text, "PIT");
      assert.equal(u.fly({ failed: {} }).display.verticalActive.text, source.cdiSource === "GPS" ? "GP" : "GS");
      const o = u.fly({ failed, vsi: 9000, ias: failed.airspeed ? 210 : 100 });
      assert.deepEqual(o.display.verticalActive, { text: "PIT", color: "yellow", flash: true });
      assert.equal(o.fd.pitch, 2);
    }
  }
});

const ils = { cdiSource: "NAV2", gs: 0.5 };
const lpv = { cdiSource: "GPS", gpsMode: "LPV", gs: 0.5 };
const fixes = ["IAF", "FAF", "MAP", "MISSED"].map(role => ({ id: role, approach: "RNAV 18", role }));

test("HDG keeps an armed intercept, but leaving a captured approach disarms its vertical mode", () => {
  for (const [src, lateral, vertical] of [[ils, "LOC", "GS"], [lpv, "GPS", "GP"]]) {
    const u = setup({ ...src, cdiDots: 1.4 });
    const d = u.press("ALT", "APR", "HDG").display;
    assert.equal(d.lateralArmed.text, lateral);
    assert.equal(d.verticalArmed.text, vertical);
    assert.equal(u.fly({ cdiDots: 0 }).display.lateralActive.text, lateral);
    const after = u.press("HDG").display;
    assert.equal(after.verticalArmed.text, "");
    assert.equal(after.verticalActive.text, "ALT");
    assert.equal(u.fly({ gs: 0 }).display.verticalActive.text, "ALT");
  }
});

test("selecting a different lateral mode cannot leave a coupled descent behind", () => {
  for (const src of [ils, lpv]) for (const key of ["HDG", "NAV", "APR", ...(src === ils ? ["BC"] : [])]) {
    const u = setup(src);
    u.press("ALT", "APR", "AP");
    assert.equal(u.fly({ gs: 0.02 }).display.verticalActive.text, src === ils ? "GS" : "GP");
    const o = u.press(key);
    assert.deepEqual(o.display.verticalActive, { text: "PIT", flash: false, color: "green" }, key);
    assert.equal(o.fd.pitch, S.pitch);
    assert.equal(u.fly({ cdiValid: false, gs: -0.8 }).display.verticalActive.text, "PIT");
  }
});

test("capture flashes end with their mode on source switch, VOR retune and selected altitude change", () => {
  for (const src of [ils, lpv, {}]) {
    const u = setup({ ...src, cdiDots: 1.4 });
    u.press("APR");
    const d = u.fly({ cdiDots: 0, gs: 0 }).display;
    assert.equal(d.lateralActive.flash, true);
    const switched = u.fly({ cdiSource: "NAV1", radios: { ...RADIOS, nav1: { active: 114.5 } } }).display;
    assert.deepEqual(switched.lateralActive, { text: "ROL", color: "green", flash: false });
    assert.deepEqual(switched.verticalActive, { text: "PIT", color: "green", flash: false });
  }
  const u = setup({ alt: 4950, vsi: 500 });
  assert.equal(u.press("FD").display.verticalActive.text, "ALTS");
  assert.equal(u.fly({ selectedAlt: 6500 }).display.verticalActive.flash, false);
});

test("the affected mode key acknowledges a yellow loss even with no signal to reselect", () => {
  for (const [src, key, failure] of [[{}, "NAV", { cdiValid: false }], [ils, "APR", { cdiValid: false }], [{}, "HDG", { failed: { heading: true } }]]) {
    const u = setup(src);
    u.press(key);
    if (key === "APR") u.fly({ gs: 0 });
    const lost = u.fly(failure).display;
    assert.equal(lost.lateralActive.color, "yellow");
    const d = u.press(key).display;
    assert.deepEqual(d.lateralActive, { text: "ROL", color: "green", flash: false });
    if (key === "APR") assert.deepEqual(d.verticalActive, { text: "PIT", color: "green", flash: false });
  }
});

test("a new localizer frequency cannot silently inherit LOC and GS from the old one", () => {
  for (const cdiDots of [0, 2]) {
    const u = setup({ ...ils, gs: 0, cdiDots });
    u.press("APR", "AP");
    const r = { ...RADIOS, nav2: { active: 110.1, standby: 109.3 } };
    const d = u.fly({ radios: r }).display;
    assert.equal(d.lateralActive.text, "ROL");
    assert.equal(d.lateralArmed.text, "");
    assert.equal(d.verticalActive.text, "PIT");
    assert.equal(d.verticalArmed.text, "ALTS");
    assert.equal(u.fly({ cdiDots: 0 }).display.lateralActive.text, "ROL");
  }
});

test("downgrading an LPV cannot capture or keep GP on stale glide data", () => {
  for (const gpsMode of ["LNAV", "ENR"]) {
    const u = setup(lpv);
    u.press("ALT", "APR");
    const d = u.fly({ gpsMode, gs: 0 }).display;
    assert.equal(d.verticalActive.text, "ALT");
    assert.equal(d.verticalArmed.text, "");
    const v = setup({ ...lpv, gs: 0 });
    assert.equal(v.press("APR").display.verticalActive.text, "GP");
    const lost = v.fly({ gpsMode }).display.verticalActive;
    assert.deepEqual(lost, { text: "PIT", color: "yellow", flash: true });
  }
});

test("GPS APR requires a plan target when the host supplies flight plan state", () => {
  for (const patch of [{ directFrom: { lat: 33, lon: -112, offRoute: { id: "OTHER" } } }, { activeLeg: -1 },
    { route: ["OTHER"], activeLeg: 0, directFrom: { lat: 33, lon: -112 } }, { activeLeg: 3 }]) {
    const u = setup({ ...lpv, route: fixes, activeLeg: 1, ...patch });
    assert.equal(u.press("APR").fd, null);
    assert.equal(u.press("NAV").display.lateralActive.text, "GPS");
  }
  const u = setup({ ...lpv, route: fixes, activeLeg: 1, gs: 0 });
  assert.equal(u.press("APR").display.verticalActive.text, "GP");
  assert.equal(u.fly({ activeLeg: -1, directFrom: { offRoute: { id: "OTHER" } } }).display.verticalActive.text, "PIT");
});

test("GP capture waits for the FAF, sequencing and less than two dots of lateral deviation", () => {
  for (const patch of [{ activeLeg: 0 }, { susp: true }, { cdiDots: 2 }, { cdiDots: -2 }]) {
    const u = setup({ ...lpv, route: fixes, activeLeg: 1 });
    u.press("ALT", "APR");
    const d = u.fly({ ...patch, gs: 0 }).display;
    assert.equal(d.verticalActive.text, "ALT");
    assert.equal(d.verticalArmed.text, "GP");
    assert.equal(u.fly({ activeLeg: 1, cdiDots: 1.99, susp: false }).display.verticalActive.text, "GP");
  }
});

test("FD key: Roll and Pitch Hold with ALTS armed; again turns it off", () => {
  const u = setup();
  assert.deepEqual(modes(u.press("FD")), ["", "ROL", "", "PIT", "", "ALTS"]);
  assert.equal(u.out.display.lateralActive.color, "green");
  assert.equal(u.out.display.verticalArmed.color, "white");
  assert.deepEqual(u.out.fd, { pitch: 2, roll: 0 });
  assert.deepEqual(modes(u.press("FD")), ["", "", "", "", "", ""]);
  assert.equal(u.out.fd, null);
});

test("Roll Hold: wings level under 6°, holds 6° to 22°, limits beyond", () => {
  assert.equal(setup({ roll: 4 }).press("FD").fd.roll, 0);
  assert.equal(setup({ roll: 15 }).press("FD").fd.roll, 15);
  assert.equal(setup({ roll: -30 }).press("FD").fd.roll, -22);
});

test("Pitch Hold: NOSE UP/DN step 0.5° within -15° to +20°", () => {
  const u = setup({ pitch: 19.8 });
  u.press("FD");
  assert.equal(u.press("NOSE_UP").fd.pitch, 20);
  assert.equal(u.press("NOSE_DN", "NOSE_DN").fd.pitch, 19);
  assert.equal(setup({ pitch: 30 }).press("FD").fd.pitch, 20);
});

test("AP: engages with the flight director in ROL and PIT; FD key disabled; AP again flashes yellow 5 s", () => {
  const u = setup();
  let o = u.press("AP");
  assert.deepEqual(modes(o), ["", "ROL", "AP", "PIT", "", "ALTS"]);
  assert.equal(o.ap, true);
  assert.equal(u.press("FD").display.lateralActive.text, "ROL");
  o = u.press("AP");
  assert.equal(o.ap, false);
  assert.deepEqual(o.display.status, { text: "AP", color: "yellow", flash: true });
  assert.equal(o.display.lateralActive.text, "ROL", "the flight director stays on");
  assert.equal(u.fly({}, 5100).display.status.text, "");
});

test("AP: an attitude failure disconnects it in red until AP DISC, and removes the flight director", () => {
  const u = setup();
  u.press("AP");
  const o = u.fly({ failed: { attitude: true } }, 60000);
  assert.deepEqual(o.display.status, { text: "AP", color: "red", flash: true });
  assert.equal(o.fd, null);
  assert.equal(u.fly({}, 60000).display.status.color, "red");
  assert.equal(u.press("AP_DISC").display.status.text, "");
});

test("keys turn the flight director on in their own modes", () => {
  assert.deepEqual(modes(setup().press("ALT")).slice(1), ["ROL", "", "ALT", "3000FT", ""]);
  assert.deepEqual(modes(setup({ vsi: 540 }).press("VS")).slice(1), ["ROL", "", "VS", "500FPM", "ALTS"]);
  assert.deepEqual(modes(setup({ ias: 85.4 }).press("FLC")).slice(1), ["ROL", "", "FLC", "85KT", "ALTS"]);
  assert.deepEqual(modes(setup().press("HDG")).slice(1, 4), ["HDG", "", "PIT"]);
});

test("VS: reference to the nearest 100 fpm within -2000 to +1500, NOSE keys 100 fpm", () => {
  const u = setup({ vsi: 1480 });
  u.press("VS");
  assert.equal(u.out.display.verticalReference.text, "1500FPM");
  assert.equal(u.press("NOSE_UP").display.verticalReference.text, "1500FPM");
  assert.equal(u.press("NOSE_DN").display.verticalReference.text, "1400FPM");
});

test("FLC: NOSE UP slows the reference 1 kt; the airspeed reference shows above the tape", () => {
  const u = setup({ ias: 90 });
  u.press("FLC");
  assert.equal(u.out.display.airspeedRef, 90);
  assert.equal(u.press("NOSE_UP").display.airspeedRef, 89);
});

test("ALT: holds the altitude to the nearest 10 ft; pressed again, Pitch Hold", () => {
  const u = setup({ alt: 3047 });
  assert.equal(u.press("ALT").display.verticalReference.text, "3050FT");
  assert.equal(u.press("ALT").display.verticalActive.text, "PIT");
});

test("altitude capture: ALTS near the selected altitude with ALT armed, ALT within 50 ft, each flashing green", () => {
  const u = setup({ vsi: 1000 });
  u.press("VS");
  let o = u.fly({ alt: 4700 });
  assert.equal(o.display.verticalActive.text, "VS", "300 ft out at 1000 fpm: not yet");
  o = u.fly({ alt: 4820 });
  assert.deepEqual(modes(o).slice(3), ["ALTS", "5000FT", "ALT"]);
  assert.deepEqual(o.display.verticalActive, { text: "ALTS", color: "green", flash: true });
  o = u.fly({ alt: 4960, vsi: 200 });
  assert.deepEqual(modes(o).slice(3), ["ALT", "5000FT", ""]);
  assert.equal(o.display.verticalActive.flash, true);
  assert.equal(u.fly({}, 10100).display.verticalActive.flash, false);
});

test("altitude capture: climbing away does not capture; a new selected altitude during capture reverts to PIT", () => {
  const u = setup({ vsi: -500, alt: 4900 });
  u.press("VS");
  assert.equal(u.fly().display.verticalActive.text, "VS");
  const v = setup({ vsi: 1000, alt: 4850 });
  v.press("VS");
  assert.equal(v.fly().display.verticalActive.text, "ALTS");
  assert.deepEqual(modes(v.fly({ selectedAlt: 6000 })).slice(3), ["PIT", "", "ALTS"]);
});

test("NAV: captured inside one dot, armed beyond it and captured as the needle centers", () => {
  assert.deepEqual(modes(setup({ cdiDots: 0.5 }).press("NAV")).slice(0, 2), ["", "VOR"]);
  const u = setup({ cdiDots: 2 });
  u.press("HDG");
  assert.deepEqual(modes(u.press("NAV")).slice(0, 2), ["VOR", "HDG"]);
  assert.equal(u.out.display.lateralArmed.color, "white");
  const o = u.fly({ cdiDots: 0.9 });
  assert.deepEqual(modes(o).slice(0, 2), ["", "VOR"]);
  assert.deepEqual(o.display.lateralActive, { text: "VOR", color: "green", flash: true });
});

test("NAV: GPS and LOC by the CDI source; nothing without a valid source", () => {
  assert.equal(setup({ cdiSource: "GPS" }).press("NAV").display.lateralActive.text, "GPS");
  assert.equal(setup({ cdiSource: "NAV2" }).press("NAV").display.lateralActive.text, "LOC");
  const off = setup({ cdiValid: false }).press("NAV");
  assert.equal(off.fd, null, "the flight director stays off");
});

test("NAV: pressed again while active, back to Roll Hold", () => {
  const u = setup();
  u.press("NAV");
  assert.equal(u.press("NAV").display.lateralActive.text, "ROL");
});

test("NAV: lost navigation data rolls wings level in ROL, flashing yellow", () => {
  const u = setup({ roll: 10 });
  u.press("NAV");
  const o = u.fly({ cdiValid: false });
  assert.deepEqual(o.display.lateralActive, { text: "ROL", color: "yellow", flash: true });
  assert.equal(o.fd.roll, 0);
});

test("NAV: switching the CDI source or tuning another VOR reverts to ROL", () => {
  const u = setup();
  u.press("NAV");
  assert.deepEqual(modes(u.fly({ cdiSource: "GPS" })).slice(0, 2), ["", "ROL"]);
  const v = setup();
  v.press("NAV");
  assert.deepEqual(modes(v.fly({ radios: { ...RADIOS, nav1: { active: 116.8, standby: 110.1 } } })).slice(0, 2), ["VOR", "ROL"]);
});

test("APR on a localizer: LOC with GS armed; the glideslope captures as the needle centers", () => {
  const u = setup({ cdiSource: "NAV2", cdiDots: 1.5, gs: 0.8 });
  let o = u.press("APR");
  assert.deepEqual(modes(o).slice(0, 2), ["LOC", "ROL"]);
  assert.equal(o.display.verticalArmed.text, "ALTS GS");
  o = u.fly({ cdiDots: 0.3 });
  assert.equal(o.display.lateralActive.text, "LOC");
  o = u.fly({ gs: 0.05 });
  assert.deepEqual(modes(o).slice(3), ["GS", "", ""]);
  assert.ok(o.fd.pitch < 2, "descends");
  o = u.fly({ gs: null });
  assert.deepEqual(o.display.verticalActive, { text: "PIT", color: "yellow", flash: true });
});

test("APR: VOR is VAPP; GPS needs an approach, with GP armed when it has a glidepath", () => {
  assert.equal(setup().press("APR").display.lateralActive.text, "VAPP");
  assert.equal(setup({ cdiSource: "GPS" }).press("APR").fd, null);
  const u = setup({ cdiSource: "GPS", gpsMode: "LPV", gs: 0.5 });
  assert.equal(u.press("APR").display.verticalArmed.text, "ALTS GP");
  assert.equal(u.fly({ gs: 0 }).display.verticalActive.text, "GP");
  assert.equal(setup({ cdiSource: "GPS", gpsMode: "LNAV" }).press("APR").display.verticalArmed.text, "ALTS");
});

test("BC: only on a localizer, and LOC captures only within 105° of the course", () => {
  assert.equal(setup().press("BC").fd, null);
  assert.equal(setup({ cdiSource: "NAV2", heading: 270 }).press("BC").display.lateralActive.text, "BC");
  assert.equal(setup({ cdiSource: "NAV2", heading: 270 }).press("NAV").display.lateralArmed.text, "LOC");
});

test("HDG: turns toward the bug, the way it was turned, at no more than standard rate", () => {
  const u = setup();
  u.press("HDG");
  let o = u.fly({ headingBug: 180 });
  assert.ok(o.fd.roll > 14 && o.fd.roll < 16, `standard rate at 100 kt is about 15°, got ${o.fd.roll}`);
  // Turned on around past 180° (to 330, 240° right): still a right turn.
  u.fly({ headingBug: 270 });
  o = u.fly({ headingBug: 330 });
  assert.ok(o.fd.roll > 0);
  assert.ok(setup({ headingBug: 80 }).press("HDG").fd.roll < 0);
});

test("CWS: hand flying sets new references; AP shows CWS and the servos let go", () => {
  const u = setup();
  u.press("AP");
  u.a.cws(true);
  let o = u.fly({ pitch: 6, roll: 12 });
  assert.equal(o.display.status.text, "CWS");
  assert.equal(o.ap, false);
  assert.deepEqual(o.fd, { pitch: 6, roll: 12 });
  u.a.cws(false);
  o = u.fly();
  assert.deepEqual(o.fd, { pitch: 6, roll: 12 });
  assert.equal(o.ap, true);
});

test("GA: disconnects the autopilot, GA in both fields with ALTS armed; NOSE keys revert to ROL and PIT", () => {
  const u = setup();
  u.press("AP");
  let o = u.press("GA");
  assert.deepEqual(modes(o), ["", "GA", "AP", "GA", "", "ALTS"]);
  assert.equal(o.display.status.color, "yellow");
  assert.equal(o.fd.pitch, 7);
  assert.deepEqual(modes(setup({ onGround: true }).press("GA")).slice(1, 4), ["TO", "", "TO"]);
  o = u.press("NOSE_UP");
  assert.equal(o.display.lateralActive.text, "ROL");
  assert.equal(o.display.verticalActive.text, "PIT");
});

test("MAXSPD: over the autopilot's speed in Pitch Hold, pitch up; not in ALT", () => {
  const u = setup({ ias: 150, pitch: -5 });
  let o = u.press("FD");
  assert.equal(o.display.maxspd, true);
  assert.ok(o.fd.pitch > -5);
  o = u.press("ALT");
  assert.equal(o.display.maxspd, false);
});

test("VNV: VPTH armed; flashes until acknowledged; captures the path with ALTV when the target comes first", () => {
  const vnv = { dev: null, target: 4000, vsr: -500 };
  const u = setup({ cdiSource: "GPS", alt: 6000, selectedAlt: 3000, vnv });
  u.press("ALT");
  let o = u.press("VNV");
  assert.equal(o.display.verticalArmed.text, "VPTH");
  o = u.fly({ vnv: { ...vnv, dev: -300 } });
  assert.equal(o.display.verticalArmed.flash, true, "a minute out: acknowledge");
  o = u.press("VNV");
  assert.equal(o.display.verticalArmed.flash, false);
  assert.equal(o.display.verticalArmed.text, "VPTH");
  o = u.fly({ vnv: { ...vnv, dev: 0 } });
  assert.deepEqual(modes(o).slice(3), ["VPTH", "", "ALTV"]);
  assert.ok(o.fd.pitch < 2, "descends");
  o = u.fly({ alt: 4080, vsi: -500, vnv: { ...vnv, dev: 0 } });
  assert.deepEqual(modes(o).slice(3), ["ALTV", "4000FT", "ALT"]);
  o = u.fly({ alt: 4020, vsi: -100 });
  assert.deepEqual(modes(o).slice(3), ["ALT", "4000FT", "VPTH"]);
});

test("VNV: without acknowledgment the path is not captured", () => {
  const u = setup({ cdiSource: "GPS", alt: 6000, selectedAlt: 3000, vnv: { dev: null, target: 4000, vsr: -500 } });
  u.press("ALT", "VNV");
  assert.equal(u.fly({ vnv: { dev: 10, target: 4000, vsr: -500 } }).display.verticalActive.text, "ALT");
});

test("VNV: needs a profile on GPS", () => {
  assert.equal(setup({ cdiSource: "GPS" }).press("VNV").fd, null);
  assert.equal(setup({ vnv: { dev: null, target: 4000, vsr: 0 } }).press("VNV").fd, null);
});

test("review: NAV after HDG selects NAV again rather than cancelling", () => {
  const u = setup();
  u.press("NAV", "HDG");
  assert.equal(u.press("NAV").display.lateralActive.text, "VOR");
});

test("review: switching the CDI on a glideslope reverts the vertical mode too", () => {
  const u = setup({ cdiSource: "NAV2", gs: 0 });
  u.press("APR");
  assert.equal(u.fly().display.verticalActive.text, "GS");
  const o = u.fly({ cdiSource: "GPS" });
  assert.equal(o.display.lateralActive.text, "ROL");
  assert.equal(o.display.verticalActive.text, "PIT");
});

test("review: the glideslope captures when the needle steps across center between updates", () => {
  const u = setup({ cdiSource: "NAV2", gs: 0.15 });
  u.press("APR");
  assert.equal(u.fly({ gs: -0.12 }).display.verticalActive.text, "GS");
});

test("review: the VNV profile ending during ALTV levels off in ALT", () => {
  const vnv = { dev: 0, target: 4000, vsr: -500 };
  const u = setup({ cdiSource: "GPS", alt: 4100, vsi: -500, selectedAlt: 3000, vnv });
  u.press("VNV");
  assert.equal(u.fly().display.verticalActive.text, "ALTV", "100 ft above the target at 500 fpm: capturing");
  assert.deepEqual(modes(u.fly({ vnv: null })).slice(3, 5), ["ALT", "4000FT"]);
});

test("review: retuning the VOR in VAPP reverts to ROL with VAPP armed", () => {
  const u = setup();
  u.press("APR");
  assert.deepEqual(modes(u.fly({ radios: { ...RADIOS, nav1: { active: 116.8, standby: 110.1 } } })).slice(0, 2), ["VAPP", "ROL"]);
});

// Preflight test and AFCS status alerts (Pilot's Guide, AFCS status alerts).
const alert = (o) => [o.display.alert.text, o.display.alert.color];

// Nav III Pilot's Guide pp.440, 468, 483 and Line Maintenance Manual pp.2-81, 4-45/46.
// Simulation timestamps let the aural alert and the visual AP warning have independent lifetimes.
test("manual disconnect sounds for two seconds and flashes yellow for five, including GA and MET", () => {
  for (const key of ["AP", "AP_DISC", "GA", "MET"]) {
    const u = setup();
    u.press("AP");
    u.fly({}, 750);
    const o = u.press(key);
    assert.equal(o.ap, false);
    assert.deepEqual(o.tone, { kind: "manual", start: 750, end: 2750 });
    assert.equal(u.fly({}, 1999).tone, o.tone);
    assert.equal(u.fly({}, 1).tone, null);
    assert.equal(u.fly({}, 2999).display.status.color, "yellow");
    assert.equal(u.fly({}, 1).display.status.text, "");
  }
});

test("MET mutes manual AP without clearing yellow, AP DISC silences and clears it", () => {
  for (const key of ["AP_DISC", "MET"]) {
    const u = setup();
    u.press("AP", "GA");
    u.fly({}, 400);
    const o = u.press(key);
    assert.equal(o.tone, null);
    assert.equal(o.display.status.text, key === "MET" ? "AP" : "");
    assert.equal(u.fly({}, 4600).display.status.text, "");
  }
});

test("red AP and continuous sound require acknowledgement even after the fault disappears", () => {
  for (const key of ["AP_DISC", "MET"]) {
    const u = setup();
    u.press("AP");
    const warning = u.fly({ faults: { system: true } });
    assert.deepEqual(warning.tone, { kind: "automatic", start: 100, end: null });
    u.fly({ faults: {} }, 60000);
    assert.equal(u.press("AP").ap, false);
    assert.equal(u.out.tone, warning.tone);
    assert.equal(u.out.display.status.color, "red");
    assert.equal(u.press(key).tone, null);
    assert.equal(u.out.display.status.text, "");
    assert.equal(u.press("AP").ap, true);
  }
});

test("a failed preflight test requires a servo cycle and a full, uninterrupted retest", () => {
  const events = [];
  const u = setup({}, { onPreflightPass: () => events.push("pass"), onPreflightFail: () => events.push("fail") });
  assert.equal(PFT_S, 10);
  u.fly({ faults: { pft: true } }, 4500);
  u.fly({}, 9000);
  u.fly({ faults: {} });
  assert.deepEqual(events, ["fail"]);
  assert.deepEqual(alert(u.out), ["PFT", "red"]);
  assert.equal(u.press("AP").ap, false);
  u.a.cycleServos();
  assert.deepEqual(alert(u.fly()), ["PFT", "white"]);
  assert.equal(u.fly({}, 9999).tone, null);
  assert.equal(u.press("FD").fd, null);
  const pass = u.fly({}, 1);
  assert.deepEqual(events, ["fail", "pass"]);
  assert.deepEqual(pass.tone, { kind: "preflight", start: 23700, end: 24542 });
  assert.equal(u.fly({}, 841).tone, pass.tone);
  assert.equal(u.fly({}, 1).tone, null);
  assert.equal(u.press("AP").ap, true);
});

test("a servo cycle disconnects, repeats PFT and cannot mute an unacknowledged automatic warning", () => {
  const u = setup({}, { pft: 1 });
  u.fly({}, 1000);
  u.press("AP");
  u.a.cws(true);
  u.a.cycleServos();
  const o = u.fly({});
  assert.equal(o.display.status.color, "red");
  assert.deepEqual(alert(o), ["PFT", "white"]);
  assert.equal(o.tone.kind, "automatic");
  assert.equal(u.fly({}, 1000).tone, o.tone);
  assert.equal(u.press("MET").tone, null);
  assert.equal(u.press("AP").ap, true);
});

test("a host may timestamp a key between updates without backdating the disconnect alert", () => {
  const u = setup();
  u.press("AP");
  u.a.press("AP_DISC", 9800);
  const o = u.fly({}, 10000);
  assert.equal(o.display.status.color, "yellow");
  assert.deepEqual(o.tone, { kind: "manual", start: 9800, end: 11800 });
  assert.equal(u.fly({}, 1800).tone, null);
});

test("PFT: ten seconds by default, starting once attitude is valid; AP, FD and the other keys do nothing meanwhile", () => {
  assert.equal(PFT_S, 10);
  let passed = 0;
  const u = setup({ failed: { attitude: true } }, { onPreflightPass: () => passed++ });
  assert.deepEqual(alert(u.out), ["", "white"], "not while the AHRS aligns");
  u.fly({}, 45000);
  assert.deepEqual(alert(u.fly({ failed: {} }, 100)), ["PFT", "white"]);
  for (const k of ["AP", "FD", "HDG", "GA", "AP_DISC"]) u.press(k);
  u.a.cws(true);
  u.a.cws(false);
  let o = u.fly({}, PFT_S * 1000 - 100);
  assert.equal(o.display.alert.text, "PFT");
  assert.equal(o.ap, false);
  assert.equal(o.fd, null);
  assert.deepEqual(modes(o), ["", "", "", "", "", ""]);
  assert.equal(passed, 0);
  o = u.fly({}, 100);
  assert.deepEqual(alert(o), ["", "white"]);
  assert.equal(passed, 1, "reported once, for the host's tone");
  u.fly({ failed: { attitude: true } }, 100);
  u.fly({ failed: {} }, 100);
  assert.equal(u.fly({}, PFT_S * 1000).display.alert.text, "", "not run again");
  assert.equal(passed, 1);
  assert.equal(u.press("AP").ap, true);
});

test("PFT: 0 skips it; a failed test shows PFT in red and keeps the autopilot and flight director off", () => {
  let passed = 0;
  const u = setup({}, { pft: 0, onPreflightPass: () => passed++ });
  assert.equal(u.out.display.alert.text, "");
  assert.equal(passed, 0);
  assert.equal(u.press("AP").ap, true);
  const f = setup({ faults: { pft: true } }, { pft: 0 });
  assert.deepEqual(alert(f.out), ["PFT", "red"]);
  assert.equal(f.press("AP").ap, false);
  assert.equal(f.press("FD").fd, null);
});

test("ROLL, PTCH and AFCS (the trainer's word for a system failure): red, the autopilot disconnects automatically and cannot engage; the flight director stays", () => {
  for (const [fault, text] of [["roll", "ROLL"], ["pitch", "PTCH"], ["system", "AFCS"]]) {
    const u = setup();
    u.press("AP");
    const o = u.fly({ faults: { [fault]: true } });
    assert.deepEqual(alert(o), [text, "red"]);
    assert.equal(o.ap, false);
    assert.deepEqual(o.display.status, { text: "AP", color: "red", flash: true });
    assert.equal(o.display.lateralActive.text, "ROL");
    assert.equal(u.press("AP_DISC", "AP").ap, false);
    assert.equal(u.fly({ faults: {} }).display.alert.text, "");
    assert.equal(u.press("AP").ap, true);
  }
});

test("PTRM, RTRM and YTRM: trim failures show in red without disconnecting the autopilot; AFCS shows first, then the trainer's order", () => {
  for (const [fault, text] of [["pitchTrim", "PTRM"], ["rollTrim", "RTRM"], ["yawTrim", "YTRM"]]) {
    const u = setup();
    u.press("AP");
    const o = u.fly({ faults: { [fault]: true } });
    assert.deepEqual(alert(o), [text, "red"]);
    assert.equal(o.ap, true);
  }
  const u = setup();
  assert.equal(u.fly({ faults: { pitchTrim: true, roll: true } }).display.alert.text, "ROLL");
  assert.equal(u.fly({ faults: { pitchTrim: true, pitch: true, system: true } }).display.alert.text, "AFCS");
});

// Mode consistency under faults and retuning (Pilot's Guide pp. 443, 446-469, 483: reversion to the default mode for the
// axis when the data to compute a mode is lost; automatic disconnect on a system failure).
const VOR = { ...RADIOS, nav1: { active: 116.8, standby: 110.1 } };
const LOC = { ...RADIOS, nav1: { active: 109.3, standby: 110.1 } };

test("consistency: a preflight test failure after it passed disconnects the autopilot in red with the flight director; AP DISC acknowledges", () => {
  const u = setup();
  u.press("AP");
  let o = u.fly({ faults: { pft: true } });
  assert.equal(o.ap, false, "no autopilot without the flight director");
  assert.equal(o.fd, null);
  assert.deepEqual(o.display.status, { text: "AP", color: "red", flash: true });
  assert.deepEqual(alert(o), ["PFT", "red"]);
  assert.equal(u.press("AP_DISC").display.status.text, "");
  assert.equal(u.press("AP").ap, false, "still cannot engage");
});

test("consistency: CWS released during a preflight test failure does not stick", () => {
  const u = setup();
  u.press("AP");
  u.a.cws(true);
  u.fly({ faults: { pft: true } });
  u.a.cws(false);
  u.fly({ faults: {} });
  assert.equal(u.press("AP").ap, false, "acknowledgement required first (Pilot's Guide p.468)");
  u.press("AP_DISC");
  const o = u.press("AP");
  assert.equal(o.ap, true);
  assert.equal(o.display.status.text, "AP");
});

test("consistency: air data lost in ALTS reverts to PIT and stays there, no capture until it returns", () => {
  const u = setup({ vsi: 1000, alt: 4850 });
  u.press("VS");
  assert.equal(u.fly().display.verticalActive.text, "ALTS");
  for (const failed of [{ altitude: true }, { airspeed: true }, { vsi: true }]) {
    const v = setup({ vsi: 1000, alt: 4850 });
    v.press("VS");
    v.fly();
    const seen = new Set();
    for (let i = 0; i < 5; i++) seen.add(v.fly({ failed }).display.verticalActive.text);
    assert.deepEqual([...seen], ["PIT"], JSON.stringify(failed));
    assert.equal(v.out.display.verticalActive.color, "yellow");
    assert.equal(v.out.display.verticalArmed.text, "", "no altitude capture armed without air data");
    assert.equal(v.fly({ failed: {} }).display.verticalActive.text, "ALTS", "captures again once it returns");
  }
});

test("consistency: air data lost does not capture VPTH either", () => {
  const vnv = { dev: -300, target: 4000, vsr: -500 };
  const u = setup({ cdiSource: "GPS", alt: 6000, selectedAlt: 3000, vnv });
  assert.equal(u.press("VS", "VNV").display.verticalArmed.text, "ALTV VPTH", "acknowledged, a minute out");
  const seen = new Set();
  for (let i = 0; i < 4; i++) seen.add(u.fly({ failed: { altitude: true }, vnv: { ...vnv, dev: i ? 0 : -300 } }).display.verticalActive.text);
  assert.deepEqual([...seen], ["PIT"]);
});

test("consistency: VSI failed on its own reverts VS and refuses the key; HDG needs heading", () => {
  const u = setup({ vsi: 500 });
  u.press("VS");
  assert.deepEqual(u.fly({ failed: { vsi: true } }).display.verticalActive, { text: "PIT", color: "yellow", flash: true });
  assert.equal(u.press("VS").display.verticalActive.text, "PIT");
  const h = setup({ roll: 10, headingBug: 180 });
  h.press("HDG");
  const o = h.fly({ failed: { heading: true } });
  assert.deepEqual(o.display.lateralActive, { text: "ROL", color: "yellow", flash: true });
  assert.equal(o.fd.roll, 0, "wings level");
  assert.equal(h.press("HDG").display.lateralActive.text, "ROL");
  assert.equal(h.fly({ failed: {} }).display.lateralActive.text, "ROL", "stays in ROL until HDG is pressed again");
  assert.equal(h.press("HDG").display.lateralActive.text, "HDG");
});

test("consistency: a localizer retuned to a VOR cancels LOC and GS, armed or active", () => {
  const armed = setup({ radios: LOC, cdiDots: 2, gs: 0.8 });
  armed.press("APR");
  let o = armed.fly({ radios: VOR });
  assert.deepEqual(modes(o).slice(0, 2), ["", "ROL"]);
  assert.equal(o.display.verticalArmed.text, "ALTS");
  assert.equal(armed.fly({ cdiDots: 0 }).display.lateralActive.text, "ROL");
  const active = setup({ radios: LOC, gs: 0 });
  active.press("APR");
  assert.deepEqual(modes(active.fly()).slice(1, 4), ["LOC", "", "GS"]);
  o = active.fly({ radios: VOR });
  assert.deepEqual(modes(o).slice(0, 4), ["", "ROL", "", "PIT"]);
  assert.equal(o.fd.roll, 0);
});

test("consistency: a VOR retuned to a localizer cancels VOR and VAPP, armed or active", () => {
  for (const key of ["NAV", "APR"]) {
    const active = setup({ radios: VOR });
    active.press(key);
    const o = active.fly({ radios: LOC });
    assert.deepEqual(modes(o).slice(0, 2), ["", "ROL"], key);
    const armed = setup({ radios: VOR, cdiDots: 2 });
    armed.press(key);
    armed.fly({ radios: LOC });
    assert.deepEqual(modes(armed.fly({ cdiDots: 0 })).slice(0, 2), ["", "ROL"], key);
  }
});

test("consistency: an armed VOR retuned to another VOR captures once, without flapping", () => {
  const u = setup({ cdiDots: 2 });
  u.press("NAV");
  u.fly({ radios: VOR });
  const seen = [];
  for (let i = 0; i < 4; i++) seen.push(u.fly({ cdiDots: 0 }).display.lateralActive.text);
  assert.deepEqual(seen, ["VOR", "VOR", "VOR", "VOR"]);
});
