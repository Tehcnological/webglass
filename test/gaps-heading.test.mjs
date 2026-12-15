// Closing tests for seeded-defect gaps B08 and B09 (verification/defects/GAPS.md): heading arithmetic across north, in
// both directions, for the HDG and CRS knobs and for the GFC 700's heading and localizer logic.
import { test } from "node:test";
import assert from "node:assert/strict";
import { adjust } from "../dist/bezel.js";
import { PfdController } from "../dist/pfd-controller.js";
import { NXI } from "../dist/nxi/profile.js";
import { Afcs } from "../dist/afcs.js";

// Heading arithmetic: a heading is a value in [0, 360); 000 less 1 is 359, 358 plus 5 is 003.
test("HDG and CRS knobs wrap across north both ways: 000 left one is 359, 358 right five is 003", () => {
  const k = { heading: 10, headingBug: 0, course: 0, baro: 29.92, alt: 3000, selectedAlt: null, radios: {}, navVolume: 1, comVolume: 1, navIdent: false };
  const sel = { nav: 1, com: 1 };
  const go = (control, value, patch) => adjust({ control, value }, { ...k, ...patch }, sel);
  assert.deepEqual(go("HEADING", -1, { headingBug: 0 }), { headingBug: 359 });
  assert.deepEqual(go("HEADING", -5, { headingBug: 2 }), { headingBug: 357 }, "a fast spin left across north");
  assert.deepEqual(go("HEADING", 5, { headingBug: 358 }), { headingBug: 3 }, "a fast spin right across north");
  assert.deepEqual(go("CRS", -1, { course: 0 }), { course: 359 });
  assert.deepEqual(go("CRS", -5, { course: 3 }), { course: 358 });
  assert.deepEqual(go("CRS", 1, { course: 359 }), { course: 0 });
});

test("the heading bug reported to the host after turning left from 000 is 359 on both PFD profiles", () => {
  for (const profile of [undefined, NXI]) {
    const changes = [];
    const pfd = new PfdController({ startup: 0, onChange: (p) => changes.push(p) }, profile);
    try {
      pfd.set({ heading: 20, headingBug: 0, course: 1 });
      pfd.input({ control: "HEADING", value: -1 });
      assert.equal(pfd.state.headingBug, 359);
      assert.deepEqual(changes.at(-1), { headingBug: 359 });
      pfd.input({ control: "CRS", value: -1 });
      pfd.input({ control: "CRS", value: -1 });
      assert.equal(pfd.state.course, 359);
      for (const p of changes) for (const v of [p.headingBug, p.course]) assert.ok(v === undefined || (v >= 0 && v < 360), `reported ${v}`);
    } finally {
      pfd.destroy();
    }
  }
});

const RADIOS = { nav1: { active: 113.9, standby: 110.1 }, nav2: { active: 109.3, standby: 110.1 }, com1: { active: 118, standby: 118 }, com2: { active: 118, standby: 118 } };
const S = {
  pitch: 2, roll: 0, heading: 90, ias: 100, alt: 3000, vsi: 0, headingBug: 90, course: 90, selectedAlt: 5000, cdiSource: "NAV1",
  cdiDots: 0, cdiValid: true, gs: null, gpsMode: "ENR", radios: RADIOS, failed: {}, vnv: null,
};
const setup = (s = {}) => {
  const a = new Afcs({ pft: 0 });
  let t = 0, state = { ...S, ...s };
  a.update(state, t);
  return {
    press: (...keys) => { for (const k of keys) a.press(k); return a.update(state, t); },
    fly: (patch = {}) => { state = { ...state, ...patch }; t += 100; return a.update(state, t); },
  };
};

// Nav III Pilot's Guide p.461 (Heading Select Mode): "Turns are commanded in the same direction as Selected Heading Bug
// movement, even if the Bug is turned more than 180 degrees from the present heading". 350 to 010 is 20 degrees right.
test("HDG across north: 350 to a bug at 010 turns right, 010 to a bug at 350 turns left", () => {
  assert.ok(setup({ heading: 350, headingBug: 10 }).press("HDG").fd.roll > 0, "350 to 010 is a right turn");
  assert.ok(setup({ heading: 10, headingBug: 350 }).press("HDG").fd.roll < 0, "010 to 350 is a left turn");
  // The bug turned right across north a click at a time from 350: still a right turn.
  const r = setup({ heading: 350, headingBug: 350 });
  r.press("HDG");
  let o;
  for (const bug of [355, 0, 5, 10]) o = r.fly({ headingBug: bug });
  assert.ok(o.fd.roll > 0, `right across north, roll ${o.fd.roll}`);
  // And left across north from 010.
  const l = setup({ heading: 10, headingBug: 10 });
  l.press("HDG");
  for (const bug of [5, 0, 355, 350]) o = l.fly({ headingBug: bug });
  assert.ok(o.fd.roll < 0, `left across north, roll ${o.fd.roll}`);
});

// Nav III Pilot's Guide p.465: "LOC captures are inhibited if the difference between aircraft heading and localizer
// course exceeds 105 degrees." Heading 010 on course 350 is 20 degrees off; heading 170 on 350 is the back course.
test("LOC and BC across north: 20 degrees off the course captures, whichever side of 360 the heading is", () => {
  const nav2 = { cdiSource: "NAV2" }; // NAV2 is on the localizer 109.30
  assert.equal(setup({ ...nav2, heading: 10, course: 350 }).press("NAV").display.lateralActive.text, "LOC");
  assert.equal(setup({ ...nav2, heading: 340, course: 5 }).press("NAV").display.lateralActive.text, "LOC");
  assert.equal(setup({ ...nav2, heading: 170, course: 350 }).press("BC").display.lateralActive.text, "BC");
  assert.equal(setup({ ...nav2, heading: 200, course: 10 }).press("BC").display.lateralActive.text, "BC");
  // Beyond 105 degrees, LOC stays armed.
  assert.equal(setup({ ...nav2, heading: 220, course: 350 }).press("NAV").display.lateralArmed.text, "LOC");
});
