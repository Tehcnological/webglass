import test from "node:test";
import assert from "node:assert/strict";
import { bearingDistance, cancelDirectTo, closestPointOfFpl } from "../dist/nav.js";
import { drawMap, trackVectorEnd } from "../dist/map.js";
import { panInfo, panPoint, panProject, panStart, panUnder } from "../dist/pan.js";

const w = { id: "W", type: "FIX", lat: 0, lon: 179.9 };
const e = { id: "E", type: "FIX", lat: 0, lon: -179.9 };
const near = (n, expected) => assert.ok(Math.abs(n - expected) < 1e-8, n + " vs " + expected);

test("date line: projection and panning agree across 180° in both directions, including track up", () => {
  for (const [origin, target, direction] of [[w, e, 1], [e, w, -1]]) {
    for (const up of [0, 90, 225]) {
      const v = { w: 400, h: 300, up, lat: 0, scale: 2 };
      const [x, y] = panProject(panStart(origin), target, v);
      near(x, direction * 24 * Math.cos(up * Math.PI / 180));
      near(y, -direction * 24 * Math.sin(up * Math.PI / 180));
      const p = { ...panStart(origin), x, y };
      near(panPoint(p, v).lon, target.lon);
      assert.equal(panUnder(p, v, [origin, target]), target);
      assert.equal(panInfo(p, v, origin, [], 0).dis, "12.0NM");
    }
    near(trackVectorEnd({ ...origin, track: direction * 90, groundspeed: 120 }, 360).lon, target.lon);
  }
});

test("date line: classic map draws the twelve-mile leg and both fixes in one viewport", () => {
  const g = { querySelectorAll: () => [] };
  const map = { w: 400, h: 400, x: 0, y: 0, cx: 200, cy: 200, px: 200 };
  const s = { heading: 0, lat: 0, lon: 180, range: 20, points: [w, e], airspaces: [], orientation: "NORTH UP", route: ["W", "E"], activeLeg: 1 };
  drawMap(g, s, map);
  const line = g.innerHTML.match(/<line x1="([^"]+)" y1="[^"]+" x2="([^"]+)"[^>]+stroke="#ff00ff"/);
  assert.ok(line);
  near(+line[1], 140);
  near(+line[2], 260);
  assert.match(g.innerHTML, />W<\/text>/);
  assert.match(g.innerHTML, />E<\/text>/);
  drawMap(g, { ...s, lon: 0 }, map);
  assert.doesNotMatch(g.innerHTML, /<line [^>]+stroke="#ff00ff"/, "no ghost leg through Greenwich");
});

test("date line: closest point abeam stays on the actual leg", () => {
  const s = { route: [w, e], airports: [], points: [] };
  const q = closestPointOfFpl(s, { id: "HERE", type: "WPT", lat: 0.1, lon: -179.95 });
  near(q.point.lon, -179.95);
  near(q.dist, 6);
});

test("a remote date-line leg stays eligible without crossing the centre of the earth", () => {
  const remote = { id: "ZERO", type: "WPT", lat: 0, lon: 0.1 };
  const s = { route: [w, e], airports: [], points: [], activeLeg: 1, directFrom: remote, ...remote };
  const q = closestPointOfFpl(s, remote);
  assert.ok(q);
  near(q.point.lon, 179.9);
  near(q.dist, 179.8 * 60);
  assert.deepEqual(cancelDirectTo(s), { activeLeg: 1, directFrom: null, vtf: false });
});

test("a tiny airspace crossing 180° stays narrow when seen from either hemisphere", () => {
  const g = { querySelectorAll: () => [] };
  const map = { w: 400, h: 400, x: 0, y: 0, cx: 200, cy: 200, px: 200 };
  const airspaces = [{ cls: "B", rings: [[[0, 179.9], [0, -179.9], [0.1, -179.9], [0.1, 179.9]]] }];
  for (const lon of [0, 179.99, -179.99]) {
    drawMap(g, { heading: 0, lat: 0, lon, range: 20, points: [], airspaces, route: [], activeLeg: -1 }, map);
    const edge = g.innerHTML.match(/<path d="M([\d.-]+) [\d.-]+L([\d.-]+) /);
    assert.ok(edge);
    near(+edge[2] - +edge[1], 120);
  }
});

test("great-circle distance stays finite at both ends of the arc", () => {
  for (const lat of [0, 0.1 + 0.2, 2.500000000000001, 33.72, -80]) {
    assert.equal(bearingDistance(lat, 0, lat, 0).dist, 0);
    near(bearingDistance(lat, 0, -lat, 180).dist, 10800);
  }
  near(bearingDistance(0, 0, 0, 0.00000001).dist, 0.0000006);
});
