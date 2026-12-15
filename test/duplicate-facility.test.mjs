// A visible identifier can name distinct positions in the host database and in a procedure.
import { test } from "node:test";
import assert from "node:assert/strict";
import { activeWaypoint, directToPatch, planEntry, routePoint, sequencePatch } from "../dist/nav.js";
import { mapPlan, symbolPoints, drawMap } from "../dist/map.js";

const a = { id: "DUP", lat: 33.12, lon: -112, type: "WPT" };
const b = { ...a, lat: 32.9 };
const inner = { ...a, lat: 33.07, approach: "RNAV RWY 18", role: "IF" };
const s = { lat: 33, lon: -112, points: [a, b], route: ["DUP"], activeLeg: 0, range: 10, heading: 0, airspaces: [], airports: [] };

test("06N DOCYU retains the next procedure leg across a single NASR/CIFP rounding increment", () => {
  // FAA 2026-10-29. 06N RNAV (GPS) RWY 08 via CAMMO puts DOCYU at 41.35373 in CIFP.
  const docyu = { id: "DOCYU", type: "FIX", lat: 41.35372, lon: -74.59346 };
  const fix = { ...docyu, type: "WPT", lat: 41.35373, approach: "RNAV (GPS) RWY 08", role: "IF" };
  const next = { ...fix, id: "DUMKY", lat: 41.37598, lon: -74.53613 };
  const flight = { ...s, route: ["06N", "CAMMO", "EVAMY", fix, next], points: [docyu] };
  const direct = { ...flight, ...directToPatch(flight, docyu) };
  assert.equal(direct.activeLeg, 3);
  assert.equal(activeWaypoint(direct), fix);
  assert.equal(sequencePatch(direct).activeLeg, 4);
  assert.deepEqual(symbolPoints(direct).filter(r => r.id === "DOCYU"), [docyu]);
  assert.equal(directToPatch(flight, { ...fix, lon: fix.lon + .00001 }).activeLeg, 3);
  assert.equal(directToPatch(flight, { ...fix, lon: fix.lon + .00002 }).activeLeg, -1);
});

test("a string route ident resolves to the same facility on the map and in navigation", () => {
  assert.equal(activeWaypoint(s), a);
  assert.equal(mapPlan(s).route[0], a);
  assert.equal(mapPlan(s).active, activeWaypoint(s));
});

test("plan entry and direct-to activation preserve the previewed position of a duplicate ident", () => {
  assert.equal(routePoint(planEntry(s, b), s.points, []).lat, b.lat);
  const state = { ...s, route: [inner, "DUP", b] };
  for (const [i, target] of [inner, a, b].entries()) {
    const d = directToPatch(state, { ...target });
    assert.equal(d.activeLeg, i);
    assert.equal(activeWaypoint({ ...state, ...d }).lat, target.lat);
  }
  const dto = directToPatch(s, b);
  assert.equal(dto.activeLeg, -1, "the other facility is not on the plan");
  assert.equal(dto.directFrom.offRoute.lat, b.lat);
  const noPlan = { ...s, route: [] };
  assert.equal(activeWaypoint({ ...noPlan, ...directToPatch(noPlan, b) }).lat, b.lat);
});

test("a procedure or diversion symbol stays at the leg endpoint, with a single active label", () => {
  for (const plan of [
    { route: ["DUP", inner, { ...inner }], activeLeg: 1 },
    { route: ["DUP"], directFrom: { lat: 33, lon: -112, offRoute: inner }, activeLeg: -1 },
  ]) {
    const data = { ...s, ...plan, preview: [inner] };
    assert.deepEqual(symbolPoints(data).map(p => p.lat), [a.lat, b.lat, inner.lat]);
    const g = { querySelectorAll: () => [] };
    drawMap(g, data, { x: 0, y: 0, w: 400, h: 400, cx: 200, cy: 200, px: 200 });
    assert.equal(g.innerHTML.match(/fill="#ff00ff">DUP<\/text>/g)?.length, 1);
    assert.equal(g.innerHTML.match(/fill="#ffffff">DUP<\/text>/g)?.length, 2);
  }
});

test("a same-name facility far from the route does not bypass declutter", () => {
  const other = { ...b, type: "FIX" };
  assert.deepEqual(symbolPoints({ ...s, points: [other], route: [inner] }, 3), [inner]);
});
