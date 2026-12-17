// Structural oracle: one magnetic-variation property across every node-testable surface that shows a magnetic course
// or bearing (verification/defects/STRUCTURAL-WEAKNESSES.md, "sign and datum conventions"). Earlier misses in this
// class (H2-07, H4-04) were sign slips on one surface that tests of another surface could not see.
//
// Sources: PHAK (FAA-H-8083-25C) chapter 16, Magnetic Variation: true to magnetic subtracts easterly variation and adds
// westerly. README: `magVar` is east positive, and bearings and courses are shown magnetic (as the NRST pages' contract
// in src/nav.ts `nearest` and the H2-07 tests state). So magnetic = true - magVar for the DTK columns and data bar BRG.
// The expected values come from the spherical initial course between the legs' ends, computed here, never from
// production code. Every leg not yet flown (the active leg included) must show its DTK.
import { test } from "node:test";
import assert from "node:assert/strict";
import { PfdController } from "../dist/pfd-controller.js";
import { MfdController } from "../dist/mfd-controller.js";
import { NXI } from "../dist/nxi/profile.js";
import { NXI_MFD } from "../dist/nxi/mfd-profile.js";
import { FPL_PAGES } from "../dist/nxi/mfd-pages/fpl.js";
import { legReadout } from "../dist/navigation.js";
import { tripLeg } from "../dist/trip-planning.js";
import { dataBar, setupDefaults } from "../dist/aux-pages.js";

const wrap = (d) => ((d % 360) + 360) % 360;
const trueCourse = (a, b) => {
  const r = Math.PI / 180, [p1, p2, dl] = [a.lat * r, b.lat * r, (b.lon - a.lon) * r];
  return wrap(Math.atan2(Math.sin(dl) * Math.cos(p2), Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl)) / r);
};
// How the G1000 prints a course: whole degrees, three digits, north as 360.
const shown = (d) => `${String(Math.round(wrap(d)) % 360 || 360).padStart(3, "0")}°`;
const apart = (a, b) => Math.abs(((a - b + 540) % 360) - 180);

// A plan whose legs point all round the compass, one crossing north each way once variation is applied.
const P = (id, lat, lon) => ({ id, type: "FIX", lat, lon });
const points = [P("AAAAA", 33.0, -112.0), P("BBBBB", 33.62, -111.71), P("CCCCC", 33.31, -110.95), P("DDDDD", 32.55, -111.33), P("EEEEE", 32.71, -112.57), P("FFFFF", 33.40, -112.43)];
const ROUTE = points.map((p) => p.id);
const ACTIVE = 2; // legs 0 and 1 flown; leg 2 (BBBBB to CCCCC) active
const HERE = { lat: 33.5, lon: -111.3 };
const VARS = [12.2, -9.3, 0, 17.2, -14.3];
const legCourse = (i) => trueCourse(points[i - 1], points[i]);

test("magnetic surfaces: the fixture's legs span the compass and stay clear of rounding ties", () => {
  const t = points.slice(1).map((_, i) => legCourse(i + 1));
  assert.ok(t.some((b) => b < 90) && t.some((b) => b > 90 && b < 180) && t.some((b) => b > 180 && b < 270) && t.some((b) => b > 270), `courses ${t}`);
  for (const v of VARS) for (const c of [...t, trueCourse(HERE, points[ACTIVE])]) {
    const m = wrap(c - v), frac = m - Math.floor(m);
    assert.ok(Math.abs(frac - 0.5) > 0.05, `course ${c} with variation ${v} sits on a rounding tie`);
  }
});

test("magnetic surfaces: the Classic and NXi PFD flight plan windows show every unflown leg's DTK as true minus east variation", () => {
  for (const [name, profile] of [["Classic", undefined], ["NXi", NXI]]) for (const magVar of VARS) {
    const pfd = new PfdController({ startup: 0 }, profile);
    try {
      pfd.set({ points, airports: [], ...HERE, magVar, route: [...ROUTE], activeLeg: ACTIVE, directFrom: null, vtf: false, susp: false });
      pfd.input({ control: "FPL", value: 1 });
      const rows = pfd.fplView().rows;
      for (let i = ACTIVE; i < ROUTE.length; i++) assert.equal(rows[i].DTK, shown(legCourse(i) - magVar), `${name} PFD FPL ${ROUTE[i]}, variation ${magVar}`);
    } finally {
      pfd.destroy();
    }
  }
});

test("magnetic surfaces: the NXi MFD active flight plan page draws every unflown leg's DTK as true minus east variation", () => {
  for (const magVar of VARS) {
    const m = new MfdController({}, NXI_MFD);
    try {
      m.set({ points, airports: [], ...HERE, magVar, route: [...ROUTE], activeLeg: ACTIVE, directFrom: null, vtf: false });
      m.input({ control: "FPL", value: 1 });
      const svg = FPL_PAGES.ActiveFlightPlanNarrow(m, m.current);
      for (let i = ACTIVE; i < ROUTE.length; i++) {
        const want = shown(legCourse(i) - magVar), wrong = shown(legCourse(i) + magVar);
        assert.ok(svg.includes(`>${want}<`), `NXi MFD FPL ${ROUTE[i]}, variation ${magVar}: ${want} not drawn`);
        if (magVar) assert.ok(!svg.includes(`>${wrong}<`) || wrong === want, `NXi MFD FPL ${ROUTE[i]}: ${wrong} (variation added) drawn`);
      }
    } finally {
      m.destroy();
    }
  }
});

test("magnetic surfaces: the active leg's DTK, the trip planning legs and the data bar's BRG are true minus east variation", () => {
  for (const magVar of VARS) {
    const s = { points, airports: [], ...HERE, magVar, route: [...ROUTE], activeLeg: ACTIVE, directFrom: null, groundspeed: 120 };
    const { dtk } = legReadout(s);
    assert.ok(apart(dtk, legCourse(ACTIVE) - magVar) < 0.01, `legReadout DTK ${dtk}, variation ${magVar}`);
    for (let i = 1; i < ROUTE.length; i++) {
      // Trip planning measures the active leg from the aircraft (its contract), the others between waypoints.
      const leg = tripLeg(s, i), want = i === ACTIVE ? trueCourse(HERE, points[i]) : legCourse(i);
      assert.ok(apart(leg.dtk, want - magVar) < 0.01, `trip planning leg ${i} DTK ${leg.dtk}, variation ${magVar}`);
    }
    const bar = { ...s, dtk: null, track: 0, ete: null, engine: { fuelLeft: 0, fuelRight: 0, fuelFlow: 0 } };
    assert.equal(dataBar("BRG", bar, 0, setupDefaults(0)), shown(trueCourse(HERE, points[ACTIVE]) - magVar), `data bar BRG, variation ${magVar}`);
  }
});
