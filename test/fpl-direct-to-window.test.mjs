// After a Direct-To to a waypoint of the flight plan, that waypoint's leg runs from where the Direct-To started (Nav III
// Pilot's Guide pp.190, 192; NXi Pilot's Guide p.175), so its DTK is the course from that point, not the plan leg's.
// Closing test for FPL-F12 in the PFD window (verification/findings/RECONCILIATION.md: reverting that fix alone was not
// detected). The expected course is the spherical initial course computed here, never production code.
import { test } from "node:test";
import assert from "node:assert/strict";
import { PfdController } from "../dist/pfd-controller.js";
import { NXI } from "../dist/nxi/profile.js";

const wrap = (d) => ((d % 360) + 360) % 360;
const trueCourse = (a, b) => {
  const r = Math.PI / 180, [p1, p2, dl] = [a.lat * r, b.lat * r, (b.lon - a.lon) * r];
  return wrap(Math.atan2(Math.sin(dl) * Math.cos(p2), Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl)) / r);
};
const shown = (d) => `${String(Math.round(wrap(d)) % 360 || 360).padStart(3, "0")}°`;
const P = (id, lat, lon) => ({ id, type: "FIX", lat, lon });
const points = [P("AAAAA", 33.0, -112.0), P("BBBBB", 33.62, -111.71), P("CCCCC", 33.31, -110.95), P("DDDDD", 32.55, -111.33)];
const FROM = { lat: 32.6, lon: -110.6 }; // where the Direct-To to CCCCC started, well off the BBBBB-CCCCC leg

test("PFD flight plan window: after a Direct-To to a plan waypoint its DTK is the course from where the Direct-To started", () => {
  for (const [name, profile] of [["Classic", undefined], ["NXi", NXI]]) for (const magVar of [0, 11.4, -8.6]) {
    const pfd = new PfdController({ startup: 0 }, profile);
    try {
      pfd.set({ points, airports: [], lat: 32.8, lon: -110.8, magVar, route: points.map((p) => p.id), activeLeg: 2, directFrom: { ...FROM }, vtf: false, susp: false });
      pfd.input({ control: "FPL", value: 1 });
      const want = shown(trueCourse(FROM, points[2]) - magVar), plan = shown(trueCourse(points[1], points[2]) - magVar);
      assert.notEqual(want, plan, "the fixture separates the two courses");
      assert.equal(pfd.fplView().rows[2].DTK, want, `${name} PFD window, variation ${magVar}`);
      assert.equal(pfd.fplView().rows[3].DTK, shown(trueCourse(points[2], points[3]) - magVar), `${name}: the next leg keeps its plan course`);
    } finally {
      pfd.destroy();
    }
  }
});
