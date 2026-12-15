// Nav III Pilot's Guide 190-00498-08, AFCS Navigation Mode (PDF p.478): "If the Course Deviation Indicator (CDI) shows
// greater than one dot when the NAV Key is pressed, the selected mode is armed. If the CDI is less than one dot,
// Navigation Mode is automatically captured when the NAV Key is pressed." Probes the band between one and two dots,
// which no earlier test reached (verification/defects/BEHAVIORAL.md, B19).
import { test } from "node:test";
import assert from "node:assert/strict";
import { Afcs } from "../dist/afcs.js";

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

test("NAV between one and two dots arms and stays armed; it captures only once inside one dot, on either side", () => {
  for (const side of [1, -1]) {
    for (const dots of [1.1, 1.5, 1.99]) {
      const u = setup({ cdiDots: side * dots });
      u.press("HDG");
      assert.deepEqual(modes(u.press("NAV")).slice(0, 2), ["VOR", "HDG"], `NAV at ${side * dots} dots arms`);
      for (const still of [1.8, 1.4, 1.05]) assert.deepEqual(modes(u.fly({ cdiDots: side * still })).slice(0, 2), ["VOR", "HDG"], `still armed at ${side * still}`);
      assert.deepEqual(modes(u.fly({ cdiDots: side * 0.95 })).slice(0, 2), ["", "VOR"], `captured at ${side * 0.95}`);
    }
    assert.deepEqual(modes(setup({ cdiDots: side * 0.95 }).press("NAV")).slice(0, 2), ["", "VOR"], "inside one dot captures at once");
  }
});
