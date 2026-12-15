// The NXi moving map draws the plan from the same facilities navigation uses: duplicate identifiers, CIFP/NASR rounding,
// route entries that are not map points, off-route Direct To, and the date line.
import { test } from "node:test";
import assert from "node:assert/strict";
import { drawNxiMap } from "../dist/nxi/map-draw.js";

const MAG = "#ff00ff";
const m = { x: 0, y: 0, w: 400, h: 400, cx: 200, cy: 200, px: 100 };
const a = { id: "DUP", lat: 33.065, lon: -112, type: "WPT" };
const b = { ...a, lat: 32.955 };
const base = { lat: 33, lon: -112, heading: 0, range: 10, orientation: "NORTH UP", airspaces: [], airports: [], points: [a, b] };
// The magenta leg (stroke width 4) and the active (magenta) flight plan labels.
const magLegs = (svg) => [...svg.matchAll(/<path d="M([-\d.]+) ([-\d.]+)L([-\d.]+) ([-\d.]+)" stroke="#ff00ff" stroke-width="4"/g)].map((r) => r.slice(1).map(Number));
const activeLabels = (svg, id) => svg.match(new RegExp(`style="fill:${MAG}"[^>]*>${id}<`, "g"))?.length ?? 0;
const boxed = (svg, id) => svg.match(new RegExp(`style="fill:#000000"[^>]*>${id}<`, "g"))?.length ?? 0;

test("two facilities named DUP: the leg goes to the one navigation resolves, and only it is magenta", () => {
  const svg = drawNxiMap({ ...base, route: ["DUP"], activeLeg: 0, directFrom: { lat: 33, lon: -112 } }, m);
  // routePoint takes the first database occurrence: a, 0.065 degrees (3.9 nm, 39 px) north.
  assert.deepEqual(magLegs(svg), [[200, 200, 200, 161]]);
  assert.equal(activeLabels(svg, "DUP"), 1);
  assert.equal(boxed(svg, "DUP"), 0, "the other DUP is not on the plan, so it gets no plan box");
});

test("a CIFP fix one rounding unit from its NASR facility is drawn once and highlighted", () => {
  const docyu = { id: "DOCYU", type: "FIX", lat: 33.03372, lon: -112 };
  const fix = { ...docyu, type: "WPT", lat: 33.03373, approach: "RNAV (GPS) RWY 08", role: "IF" };
  const svg = drawNxiMap({ ...base, points: [docyu], route: ["DUP", fix], activeLeg: 1, airports: [] }, m);
  assert.equal(activeLabels(svg, "DOCYU"), 1);
  assert.equal(svg.match(/fill="#00ffff" stroke="#000000" stroke-width=".6"/g)?.length ?? 0, 1, "one FIX triangle, not one per source");
});

test("a route entry that is not a map point keeps the active leg's index", () => {
  const apt = { id: "KAAA", name: "A", lat: 32.9, lon: -112, runways: [] };
  const p1 = { id: "P1", type: "FIX", lat: 33.03, lon: -112 }, p2 = { id: "P2", type: "FIX", lat: 33.06, lon: -112 };
  const svg = drawNxiMap({ ...base, points: [p1, p2], airports: [apt], route: ["KAAA", "P1", "P2"], activeLeg: 2 }, m);
  // Leg P1 to P2 (18 px to 36 px north of the aircraft) is the active one.
  assert.deepEqual(magLegs(svg), [[200, 182, 200, 164]]);
  assert.equal(activeLabels(svg, "P2"), 1);
  assert.equal(activeLabels(svg, "P1"), 0);
});

test("an off-route Direct To draws its magenta course and highlights its target", () => {
  const svg = drawNxiMap({ ...base, route: ["DUP"], activeLeg: -1, directFrom: { lat: 33, lon: -112, offRoute: b } }, m);
  assert.deepEqual(magLegs(svg), [[200, 200, 200, 227]]);
  assert.equal(activeLabels(svg, "DUP"), 1);
  assert.equal(boxed(svg, "DUP"), 1, "the plan's own DUP keeps its white box");
  // A present-position hold outside the plan is the active leg: magenta, with no course line into it.
  const held = drawNxiMap({ ...base, route: ["DUP"], activeLeg: -1, directFrom: { lat: 33, lon: -112, offRoute: { ...b, hold: { course: 360, turn: "R", time: 1 } } } }, m);
  assert.match(held, /A[\d.]+ [\d.]+ 0 0 1[^"]*" fill="none" stroke="#ff00ff" stroke-width="3"/);
  assert.deepEqual(magLegs(held), []);
});

test("across the date line the plan stays beside the aircraft", () => {
  const e = { id: "EAST", type: "FIX", lat: 0, lon: 179.95 }, w = { id: "WEST", type: "FIX", lat: 0, lon: -179.95 };
  const svg = drawNxiMap({ ...base, lat: 0, lon: 179.99, points: [e, w], route: ["EAST", "WEST"], activeLeg: 1, directFrom: null }, m);
  // 0.04 degrees west and 0.06 east: 24 px and 36 px either side of the center.
  assert.deepEqual(magLegs(svg), [[176, 200, 236, 200]]);
});
