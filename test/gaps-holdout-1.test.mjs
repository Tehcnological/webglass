// Closing tests for blind holdout campaign 1's node gaps (verification/defects/HOLDOUT-1.md): H05, back-course steering
// sense in the GFC 700, and H10, Cancel Direct-To NAV resuming the plan on its first leg. H09 (teardown of the
// surround's volume timers) is a browser case in test/browser/gaps.mjs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Afcs, toyFly } from "../dist/afcs.js";
import { cancelDirectTo } from "../dist/nav.js";
import { PfdController } from "../dist/pfd-controller.js";
import { MfdController } from "../dist/mfd-controller.js";
import { NXI } from "../dist/nxi/profile.js";
import { NXI_MFD } from "../dist/nxi/mfd-profile.js";

// H05. Sources:
// - Nav III Pilot's Guide (190-00498), AFCS, Back Course Mode: BC captures and tracks a localizer back course; the
//   selected course is the localizer's front course (as p.465's 105 degree capture window, which gaps-heading.test.mjs
//   cites, is measured from it: BC captures with the heading near the reciprocal). NXi: the same GFC 700 `Afcs`, which
//   both profiles' hosts own (README, AFCS), so one set of cases covers both.
// - IFH (FAA-H-8083-15B), chapter 9, localizer back course: flying inbound on the back course, the needle as read
//   against the front course has reverse sensing; the pilot (and so the flight director) corrects away from the needle.
// - README / `PfdState.cdiDots`: "positive is course to the right", as set: the front course.
// So on the back course (heading near the front course + 180), +dots (the front course's right side, the aircraft left
// of the front course line) is the aircraft's right of the inbound track: the command is a LEFT bank; -dots, RIGHT.
// The same dots on the front course in LOC command the opposite bank, which pins the sense to the mode.
const wrap = (d) => ((d % 360) + 360) % 360;
// Both receivers on a localizer (odd tenths 108.10 to 111.95), the CDI coupled to each in turn.
const RADIOS = { nav1: { active: 110.3, standby: 113.9 }, nav2: { active: 109.3, standby: 110.1 }, com1: { active: 118, standby: 118 }, com2: { active: 118, standby: 118 } };
const S = {
  pitch: 2, roll: 0, heading: 90, ias: 100, alt: 3000, vsi: 0, headingBug: 90, course: 90, selectedAlt: 5000, cdiSource: "NAV1",
  cdiDots: 0, cdiValid: true, gs: null, gpsMode: "ENR", radios: RADIOS, failed: {}, vnv: null,
};
const setup = (s = {}) => {
  const a = new Afcs({ pft: 0 });
  let t = 0, state = { ...S, ...s }, out = a.update(state, t);
  return {
    get state() { return state; },
    press: (k) => (a.press(k), (out = a.update(state, t))),
    fly: (patch = {}, dt = 100) => ((state = { ...state, ...patch }), (t += dt), (out = a.update(state, t))),
  };
};
const SOURCES = ["NAV1", "NAV2"];
const COURSES = [90, 350, 5]; // the last two put the reciprocal across south and the front course across north

test("BC: the flight director banks toward the back course, needle sense reversed from LOC, either side, on NAV1 and NAV2", () => {
  for (const cdiSource of SOURCES) for (const course of COURSES) {
    const back = wrap(course + 180);
    for (const dots of [0.6, -0.6, 0.3, -0.3, 2, -2]) {
      const where = `${cdiSource} front course ${course}, heading ${back}, ${dots} dots`;
      const u = setup({ cdiSource, course, heading: back, headingBug: back, cdiDots: 0 });
      assert.equal(u.press("BC").display.lateralActive.text, "BC", where);
      const roll = u.fly({ cdiDots: dots }).fd.roll;
      assert.ok(Math.sign(roll) === -Math.sign(dots) && Math.abs(roll) >= 1, `BC, ${where}: roll ${roll}, expected a ${dots > 0 ? "left" : "right"} bank`);
      // The control: LOC on the front course, the same needle, banks the other way.
      const f = setup({ cdiSource, course, heading: course, headingBug: course, cdiDots: 0 });
      assert.equal(f.press("NAV").display.lateralActive.text, "LOC", where);
      const front = f.fly({ cdiDots: dots }).fd.roll;
      assert.ok(Math.sign(front) === Math.sign(dots) && Math.abs(front) >= 1, `LOC, ${where}: roll ${front}`);
    }
  }
});

test("BC: on the back course centerline it tracks the reciprocal of the front course, turning back to it either way", () => {
  for (const cdiSource of SOURCES) for (const course of COURSES) {
    const back = wrap(course + 180);
    const u = setup({ cdiSource, course, heading: back, headingBug: back, cdiDots: 0 });
    assert.equal(u.press("BC").display.lateralActive.text, "BC");
    assert.ok(Math.abs(u.fly().fd.roll) < 0.5, `${cdiSource} ${course}: centered on the reciprocal, roll ${u.state.roll}`);
    const right = u.fly({ heading: wrap(back + 20) }).fd.roll;
    assert.ok(right < -1, `${cdiSource} ${course}: 20 degrees right of ${back}, roll ${right}, expected left`);
    const left = u.fly({ heading: wrap(back - 20) }).fd.roll;
    assert.ok(left > 1, `${cdiSource} ${course}: 20 degrees left of ${back}, roll ${left}, expected right`);
  }
});

// toyFly's CDI follows the same convention: heading right of the (front) course moves the needle left (toy-fly.test.mjs).
test("BC: flown on its flight director, the aircraft converges on the back course from either side, on NAV1 and NAV2", () => {
  for (const cdiSource of SOURCES) for (const course of [90, 350]) for (const start of [0.9, -0.9]) {
    const back = wrap(course + 180);
    const u = setup({ cdiSource, course, heading: back, headingBug: back, cdiDots: start });
    assert.equal(u.press("BC").display.lateralActive.text, "BC");
    let ac = { pitch: 2, roll: 0, ias: 100, vsi: 0, alt: 3000, heading: back, course, cdiDots: start };
    let worst = Math.abs(start);
    for (let i = 0; i < 2400; i++) { // 240 s
      const o = u.fly({ pitch: ac.pitch, roll: ac.roll, heading: ac.heading, cdiDots: ac.cdiDots, alt: 3000, vsi: 0, ias: 100 });
      assert.equal(o.display.lateralActive.text, "BC");
      ac = { ...ac, ...toyFly(ac, o.fd, 0.1), alt: 3000, vsi: 0, ias: 100, course };
      worst = Math.max(worst, Math.abs(ac.cdiDots));
    }
    const where = `${cdiSource} front course ${course}, from ${start} dots`;
    assert.ok(worst < Math.abs(start) + 0.1, `${where}: diverged to ${worst} dots`);
    assert.ok(Math.abs(ac.cdiDots) < 0.1, `${where}: ended ${ac.cdiDots} dots off`);
    assert.ok(Math.abs(((ac.heading - back + 540) % 360) - 180) < 10, `${where}: heading ${ac.heading}, the back course is ${back}`);
  }
});

// H10. Nav III Pilot's Guide p.192 (README, Direct-To): Cancel Direct-To NAV resumes the flight plan on the leg closest to
// the aircraft. README, MENU: "Cancel Direct-To NAV: the flight plan resumes on the leg closest to the aircraft". A
// plan's first leg (activeLeg 1, from waypoint 0 to waypoint 1) is a leg like any other.
const wp = (id, lat) => ({ id, type: "WPT", lat, lon: -112 });
const route = [wp("A", 33), wp("B", 33.5), wp("C", 34), wp("D", 34.5)]; // due north, legs 1 A-B, 2 B-C, 3 C-D
const plan = { points: [], airports: [], route, vtf: false };

test("Cancel Direct-To NAV resumes the plan's first leg when it is the closest, and each later leg the same way", () => {
  // Abeam each leg's middle, 1.2 nm east, and short of the first waypoint: the closest leg is unambiguous.
  for (const [lat, leg] of [[33.25, 1], [33.05, 1], [32.9, 1], [33.75, 2], [34.25, 3], [34.6, 3]]) {
    for (const activeLeg of [1, 2, 3]) {
      const s = { ...plan, activeLeg, directFrom: { lat: 33.1, lon: -112.2 }, lat, lon: -111.976 };
      assert.deepEqual(cancelDirectTo(s), { activeLeg: leg, directFrom: null, vtf: false }, `at ${lat} N, direct to leg ${activeLeg}`);
    }
  }
  // A two-waypoint plan has only its first leg.
  for (const lat of [33.2, 32.5, 33.9]) {
    const s = { ...plan, route: route.slice(0, 2), activeLeg: 1, directFrom: { lat: 33, lon: -112.1 }, lat, lon: -111.98 };
    assert.deepEqual(cancelDirectTo(s), { activeLeg: 1, directFrom: null, vtf: false }, `two waypoints, at ${lat} N`);
  }
});

test("Cancel Direct-To NAV from the DIRECT TO window resumes the first leg on the Classic and NXi PFD and MFD", () => {
  const units = [
    ["Classic PFD", (o) => new PfdController({ startup: 0, ...o })],
    ["NXi PFD", (o) => new PfdController({ startup: 0, ...o }, NXI)],
    ["Classic MFD", (o) => new MfdController(o)],
    ["NXi MFD", (o) => new MfdController(o, NXI_MFD)],
  ];
  for (const [name, make] of units) for (const [lat, leg] of [[33.2, 1], [33.8, 2]]) {
    const changes = [];
    const c = make({ onChange: (p) => changes.push(p) });
    try {
      c.set({ ...plan, activeLeg: 3, directFrom: { lat: 33.1, lon: -112.2 }, lat, lon: -111.98 });
      for (const control of ["DTO", "MENU", "ENT"]) c.input({ control, value: 1 });
      assert.deepEqual(changes.at(-1), { activeLeg: leg, directFrom: null, vtf: false }, `${name} at ${lat} N`);
      assert.equal(c.state.activeLeg, leg, name);
      assert.equal(c.state.directFrom, null, name);
      assert.equal(c.state.route.length, 4, `${name} keeps the plan`);
    } finally {
      c.destroy();
    }
  }
});
