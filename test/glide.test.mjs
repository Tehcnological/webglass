import { test } from "node:test";
import assert from "node:assert/strict";
import { PfdController } from "../dist/pfd-controller.js";

const pfd = patch => {
  const p = new PfdController({ startup: 0 });
  p.set({ radios: { ...p.state.radios, nav1: { active: 113.5 }, nav2: { active: 109.3 } },
    heading: 350, course: 0, cdiSource: "NAV2", gs: 0.4, ...patch });
  return p;
};

test("Nav III fig. 2-11: glideslope needs the selected localizer and a heading within 107 degrees", () => {
  const u = pfd({});
  for (const [heading, valid] of [[107, true], [108, false], [253, true], [252, false], [350, true], [NaN, false]]) {
    u.set({ heading });
    assert.deepEqual(u.glide(), valid ? { kind: "GS", dev: 0.4 } : null);
  }
  for (const patch of [{ failed: { heading: true } }, { failed: { nav2: true } }, { cdiSource: "OFF" },
    { cdiSource: "NAV1" }, { cdiValid: false }, { course: NaN }, { roll: 70 }]) assert.equal(pfd(patch).glide(), null);
  assert.equal(pfd({ failed: { nav1: true } }).glide().kind, "GS");
});

test("the diamond pins to the outer dots and no glideslope is distinct from centered", () => {
  const u = pfd({});
  for (const [gs, dev] of [[0, 0], [1.3, 1], [-1.3, -1], [null, null], [NaN, null], [-Infinity, null]]) {
    u.set({ gs });
    assert.deepEqual(u.glide(), { kind: "GS", dev });
  }
});

const route = ["IAF", "FAF", "MAP", "MISSED"].map(role => ({ id: role, role, approach: "RNAV 36" }));
const gps = { route, activeLeg: 2, cdiSource: "GPS", gpsMode: "LPV" };
test("GPS uses a glidepath only on eligible approaches, with no stale needle after diversion", () => {
  for (const gpsMode of ["LPV", "L/VNAV", "LNAV+V", "LP+V"]) {
    const u = pfd({ ...gps, gpsMode });
    assert.deepEqual(u.glide(), { kind: "GP", dev: 0.4 });
    u.set({ activeLeg: -1, directFrom: { offRoute: { id: "OTHER" } } });
    assert.equal(u.glide(), null);
  }
  for (const patch of [{ gpsMode: "ENR" }, { gpsMode: "LNAV" }, { activeLeg: 3 }, { cdiValid: false }, { gs: null }]) {
    assert.equal(pfd({ ...gps, ...patch }).glide(), null);
  }
});

test("NO GP follows a downgrade past the FAF and resets on recovery, missed or another approach", () => {
  for (const activeLeg of [0, 1, 2]) {
    const u = pfd({ ...gps, activeLeg });
    u.set({ gpsMode: "LNAV", gs: null });
    u.set({ ias: 100 });
    assert.deepEqual(u.glide(), activeLeg === 2 ? { kind: "GP", dev: null } : null);
    u.set({ gpsMode: "LPV", gs: 0 });
    assert.deepEqual(u.glide(), { kind: "GP", dev: 0 });
    u.set({ gpsMode: "LNAV" });
    u.set({ activeLeg: 3, gpsMode: "MAPR" });
    assert.equal(u.glide(), null);
  }
  const v = pfd(gps);
  v.set({ gpsMode: "LNAV", route: route.map(p => ({ ...p, approach: "RNAV 18" })) });
  assert.equal(v.glide(), null);
});
