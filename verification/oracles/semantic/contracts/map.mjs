// Semantic contract: the Navigation Map (MFD Map group, Navigation Map page) and the PFD inset map, on both profiles.
// What a pilot reads off the map, checked by geometry against values computed from the scenario alone: where each
// symbol sits (its great circle bearing and distance from the aircraft, at the range's scale, turned by the
// orientation's reference), the aircraft icon, the flight plan legs and their colors, the range and orientation
// annunciations, declutter and the ranges at which each class of symbol shows.
//
// Sources (sha256 in verification/sources.json; printed page numbers):
//   Nav III 190-00498-08 Rev. A: p.137 (aircraft icon at present position, active leg magenta, other legs white, map
//     range top to bottom in the lower right corner, 28 ranges 500 ft to 2000 nm); pp.140-142 and Figure 5-3 (map
//     orientation in the upper right corner: NORTH UP, TRK UP, DTK UP, HDG UP and their references; the Map Setup
//     procedure); p.142 (map range); p.153 Table 5-2 (default maximum ranges of each symbol class); pp.156-157 and
//     Table 5-3 (declutter levels); p.284 (NO GPS POSITION on the map without a GPS solution).
//   NXi 190-02177-00 Rev. A: p.119 (NORTH UP, TRK UP, HDG UP; active leg magenta; 28 ranges 250 ft to 1000 nm; the
//     range is from the aircraft to the range ring, labeled in its upper left quadrant); pp.122-124 and Figure 5-5
//     (orientation in the upper left corner); p.133 Table 5-2 (default ranges); pp.135-136 and Table 5-4 (Detail).
//   PHAK FAA-H-8083-25 ch.16 (true = magnetic + east variation).
// The projection is checked as the guides describe the map: each point at its bearing and distance from the aircraft
// (azimuthal about the aircraft). The guides do not name a projection; the tolerance below allows the difference
// between that and any conformal or equirectangular map at the ranges used here.

import { colorName } from "../read.mjs";
import { observeShapes, observeTexts, pathPoints } from "../observe.mjs";
import { distanceNm, courseTrue, wrap360 } from "../model.mjs";
import { rng, offset } from "../scenario.mjs";

export const assertions = [
  { id: "MAP-PLACE", evidence: "independent", text: "Each point symbol is drawn at its great circle bearing and distance from the aircraft icon, at one scale for the whole map, with its identifier beside it", source: "Nav III p.137 (aircraft icon at present position), p.140 (map items relative to the aircraft); NXi p.119" },
  { id: "MAP-ROT", evidence: "independent", text: "The map is turned so that up is true north (NORTH UP), the ground track (TRK UP), the desired track (DTK UP) or the heading (HDG UP); magnetic references are converted with the variation", source: "Nav III pp.140-141; NXi p.122; PHAK ch.16" },
  { id: "MAP-ORIENT-TEXT", evidence: "independent", text: "The orientation is annunciated: NORTH UP, TRK UP, DTK UP or HDG UP, in the upper right corner of the map (NXi: upper left)", source: "Nav III p.140 and Figure 5-3; NXi p.119, p.122 and Figure 5-5" },
  { id: "MAP-ORIENT-MENU", evidence: "independent", text: "The Map Setup ORIENTATION field selects each orientation the guide lists (Nav III four, NXi three), and the map turns to it", source: "Nav III p.141 steps 1-6; NXi p.123" },
  { id: "MAP-ACFT", evidence: "independent", text: "The aircraft icon is at the present position: the point every symbol's bearing and distance are measured from", source: "Nav III p.137; NXi p.119" },
  { id: "MAP-ACFT-HDG", evidence: "requirement", text: "The aircraft icon's nose points along the heading (true), so it points up in HDG UP", source: "Interpretation: the guides show the icon but do not state what its nose follows" },
  { id: "MAP-RANGE-TEXT", evidence: "independent", text: "The range annunciation reads the selected range, in nm (ft below 0.5 nm), in the lower right corner of the map (NXi: on the range ring's upper left quadrant)", source: "Nav III pp.137, 142 and Figure 5-6; NXi p.124" },
  { id: "MAP-SCALE", evidence: "independent", text: "Nav III: the range is the map's top to bottom distance. NXi: the range is the radius of the range ring around the aircraft icon", source: "Nav III pp.137, 142; NXi pp.119, 124" },
  { id: "MAP-RANGE-STEP", evidence: "independent", text: "Turning the RANGE knob clockwise steps to the next larger range, counterclockwise the next smaller, and the symbols rescale to it", source: "Nav III p.142; NXi p.124 (28 ranges; the steps between the ends from README, Map ranges)" },
  { id: "MAP-RANGE-ENDS", evidence: "independent", text: "The ranges run from 500 ft to 2000 nm (NXi: 250 ft to 1000 nm)", source: "Nav III p.142; NXi p.124" },
  { id: "MAP-FPL-LEGS", evidence: "independent", text: "The flight plan is drawn as legs between consecutive waypoints, in order: the active leg magenta, the others white; no leg joins waypoints that are not consecutive", source: "Nav III p.137; NXi p.119" },
  { id: "MAP-DTO", evidence: "independent", text: "A direct-to is drawn as a magenta course from where it was started to its waypoint", source: "Nav III p.137 (the leg being flown is magenta); README directFrom" },
  { id: "MAP-FPL-WPT", evidence: "independent", text: "Flight plan waypoints show at every range and declutter level (ACTIVE FPL WPT, 2000 nm default; not in the declutter table)", source: "Nav III Tables 5-2, 5-3; NXi Table 5-4" },
  { id: "MAP-CLASS-RANGE", evidence: "independent", text: "Each class shows up to its default maximum range: Nav III VOR 150, NDB and intersection 15, airports 50 (small) to 250 (large); NXi VOR 50, NDB and intersection 25, airports 25 to 100", source: "Nav III Table 5-2 p.153; NXi Table 5-2 p.133" },
  { id: "MAP-USER-WPT", evidence: "requirement", text: "User waypoints (points of type WPT) show as map symbols at ranges up to 15 nm", source: "README (points: map symbols; user waypoints); the tables give user waypoints no range" },
  { id: "MAP-DCLTR", evidence: "independent", text: "Declutter: level 1 (NXi Detail 3) removes airports; level 2 (Detail 2) also removes user waypoints, NAVAIDs and intersections; level 3 (Detail 1) keeps the active flight plan; the softkey shows the level", source: "Nav III pp.156-157 Table 5-3, Figure 5-21; NXi pp.135-136 Table 5-4; owner decision verification/specs/MAP-DECLUTTER.md (tables over the softkey summary)" },
  { id: "MAP-NOPOS", evidence: "independent", text: "Without a GPS position the map says NO GPS POSITION and draws no symbol at a position it cannot compute", source: "Nav III p.284" },
  { id: "MAP-MISSING", evidence: "requirement", text: "A route identifier missing from points draws nothing of its own; the legs between known waypoints still show", source: "Interpretation (README airways: a fix missing from points breaks the airway there)" },
];

// Findings: candidate defects, each accepted only in its exact recorded form.
export const FINDINGS = [
  { id: "MAP-F1", assertion: "MAP-SCALE", field: "height", profiles: ["classic"], accept: ratio => Math.abs(ratio - 2) < 0.08, text: "Classic: the map is twice the range from top to bottom (the range is the distance from the aircraft to the top edge); Nav III pp.137 and 142 say the range is the top to bottom distance" },
  { id: "MAP-F2", assertion: "MAP-ORIENT-TEXT", field: "TRK UP", accept: s => s === "TRACK UP", text: "Track up is annunciated TRACK UP; Nav III p.140 (Figure 5-3 list) and NXi p.119 print TRK UP" },
  { id: "MAP-F3", assertion: "MAP-NOPOS", field: "text", waive: true, text: "Without a position the map shows no NO GPS POSITION annunciation (Nav III p.284); it draws no symbols" },
  { id: "MAP-F4", assertion: "MAP-CLASS-RANGE", field: "VOR:hide", profiles: ["nxi"], waive: true, text: "NXi: VORs show up to 150 nm; NXi Table 5-2 (p.133) gives 50 nm as the default" },
  { id: "MAP-F5", assertion: "MAP-CLASS-RANGE", field: "NDB:show", profiles: ["nxi"], waive: true, text: "NXi: NDBs go above 15 nm; NXi Table 5-2 (p.133) gives 25 nm as the default" },
  { id: "MAP-F6", assertion: "MAP-CLASS-RANGE", field: "FIX:show", profiles: ["nxi"], waive: true, text: "NXi: intersections go above 15 nm; NXi Table 5-2 (p.133) gives 25 nm as the default" },
  { id: "MAP-F7", assertion: "MAP-RANGE-ENDS", field: "max", profiles: ["nxi"], waive: true, text: "NXi: the largest range is 2000 nm; NXi p.124 gives 1000 nm" },
  { id: "MAP-F8", assertion: "MAP-RANGE-ENDS", field: "min", profiles: ["nxi"], waive: true, text: "NXi: the smallest range is 500 ft; NXi p.124 gives 250 ft" },
  { id: "MAP-F9", assertion: "MAP-CLASS-RANGE", field: "NDB:hide", profiles: ["classic"], pages: ["PFD Inset"], waive: true, text: "Classic PFD inset: NDBs show at 10 nm; Nav III p.155 removes inset items two range levels below their Map Setup range (15 nm: above 8 nm)" },
  { id: "MAP-F10", assertion: "MAP-CLASS-RANGE", field: "FIX:hide", profiles: ["classic"], pages: ["PFD Inset"], waive: true, text: "Classic PFD inset: intersections show at 10 nm; Nav III p.155 removes inset items two range levels below their Map Setup range (15 nm: above 8 nm)" },
  { id: "MAP-F11", assertion: "MAP-CLASS-RANGE", field: "APT:hide", profiles: ["nxi"], waive: true, text: "NXi: airports show up to 150 nm; NXi Table 5-2 (p.133) gives 100 nm as the largest airports' default" },
  { id: "MAP-F12", assertion: "MAP-ORIENT-TEXT", field: "HDG UP", pages: ["PFD Inset"], accept: s => s === "NORTH UP", text: "PFD inset: annunciates NORTH UP when the navigation map is HDG UP; Nav III p.141 and NXi p.123: other maps reflect the Navigation Map's orientation" },
  { id: "MAP-F13", assertion: "MAP-ROT", field: "HDG UP", pages: ["PFD Inset"], accept: phi => Math.abs(((phi + 540) % 360) - 180) <= 1.2, text: "PFD inset: stays north up when the navigation map is HDG UP (same sources as MAP-F12)" },
  { id: "MAP-F14", assertion: "MAP-ORIENT-MENU", field: "extra", profiles: ["nxi"], waive: true, text: "NXi: Map Settings also offers DTK UP; NXi pp.119 and 122 list three orientations (North up, Track up, Heading up)" },
];

// ---- Guide tables ----

const FT = 1 / 6076.12;
// The 28 ranges: Nav III p.142 gives the count and the ends; the steps between them are the README's (Map ranges).
export const RANGES = [500 * FT, 800 * FT, 1000 * FT, 1500 * FT, 2000 * FT, 3000 * FT, 5000 * FT, 1, 1.5, 2, 3, 5, 8, 10, 15, 20, 30, 50, 80, 100, 150, 200, 300, 500, 800, 1000, 1500, 2000];
const RANGE_ENDS = { classic: [500 * FT, 2000], nxi: [250 * FT, 1000] };

// Orientations each guide lists, and their annunciations (Nav III p.140; NXi p.119).
export const ORIENTS = { classic: ["NORTH UP", "TRK UP", "DTK UP", "HDG UP"], nxi: ["NORTH UP", "TRK UP", "HDG UP"] };
// The README's input values for `orientation` (requirement: the input API).
const INPUT_ORIENT = { "NORTH UP": "NORTH UP", "TRK UP": "TRACK UP", "DTK UP": "DTK UP", "HDG UP": "HDG UP" };
const ORIENT_RE = /^(NORTH|TRK|TRACK|DTK|HDG) UP$/i;
const orientOf = text => { const m = ORIENT_RE.exec(text); return m ? ({ NORTH: "NORTH UP", TRK: "TRK UP", TRACK: "TRK UP", DTK: "DTK UP", HDG: "HDG UP" })[m[1].toUpperCase()] : null; };

// Default maximum ranges (nm). Airports: [all sizes show up to, none shows above] (small and large defaults); the
// scenario's airports carry no size, so between those two the class is not checked.
const CLASS_RANGE = {
  classic: { VOR: 150, NDB: 15, FIX: 15, APT: [50, 250] },  // Nav III Table 5-2
  nxi: { VOR: 50, NDB: 25, FIX: 25, APT: [25, 100] },      // NXi Table 5-2
};
// Declutter level at which each class goes (Nav III Table 5-3, NXi Table 5-4, identical for point classes).
const DCLTR_GONE = { APT: 1, WPT: 2, VOR: 2, NDB: 2, FIX: 2 };
const DCLTR_LABELS = { classic: ["DCLTR", "DCLTR-1", "DCLTR-2", "DCLTR-3"], nxi: ["All", "3", "2", "1"] };

// The PFD inset removes an item "two range levels smaller" than its Map Setup range (Nav III p.155 NOTE): the
// largest range step not above the setting, then two steps down. The NXi guide's range steps are not listed, so
// its inset is not checked by class.
const insetLimit = lim => RANGES[Math.max(0, RANGES.reduce((k, v, i) => (v <= lim + 1e-9 ? i : k), 0) - 2)];

// Whether point p should show: true, false, or null where no source settles it.
export function expectShown(p, sc, profile, level = 0, inset = false) {
  if (sc.route?.includes(p.id)) return sc.range <= 2000; // ACTIVE FPL WPT, 2000 nm
  if (level >= DCLTR_GONE[p.type]) return false;
  if (inset && profile === "nxi") return null;
  const lim = CLASS_RANGE[profile][p.type], at = v => (inset ? insetLimit(v) : v);
  if (p.type === "WPT") return sc.range <= at(15) ? true : null;
  if (Array.isArray(lim)) return sc.range <= at(lim[0]) ? true : sc.range > at(lim[1]) ? false : null;
  return sc.range <= at(lim);
}

// ---- Scenario ----

const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const word = (r, n) => Array.from({ length: n }, () => LETTERS[r.int(0, 25)]).join("");
// Identifier shapes that never collide with other words on the screen: a prefix per type.
const ID = { APT: r => "K" + word(r, 3), VOR: r => "Q" + word(r, 2), NDB: r => "X" + word(r, 2), FIX: r => "Z" + word(r, 4), WPT: r => "U" + word(r, 4) };

// Where the aircraft is: mid latitudes, the date line, high latitudes, the southern hemisphere.
const REGIONS = [
  r => ({ lat: r.between(25, 50), lon: r.between(-125, -70) }),
  r => ({ lat: r.between(-30, 30), lon: r.pick([179.6, -179.7, 179.95, -179.98]) }),
  r => ({ lat: r.pick([1, -1]) * r.between(66, 78), lon: r.between(-180, 180) }),
  r => ({ lat: r.between(-55, -20), lon: r.between(110, 175) }),
];

// opts: { orient, range, kind: "place" | "dcltr" | "ranges" | "far" | "ends" | "dto" | "missing" | "nopos", region,
//   types, reach and apart (in ranges), near (closest, in ranges), noRoute }
export function scenario(seed, profile, opts = {}) {
  const r = rng(seed);
  const here = (REGIONS[opts.region ?? r.int(0, REGIONS.length - 1)])(r);
  here.lat = +here.lat.toFixed(5); here.lon = +here.lon.toFixed(5);
  const magVar = +r.between(-20, 20).toFixed(1);
  const heading = +r.between(0, 360).toFixed(1) % 360;
  const track = wrap360(heading + r.pick([-1, 1]) * r.between(8, 20));
  const dtk = wrap360(track + r.pick([-1, 1]) * r.between(15, 40));
  const orient = opts.orient ?? r.pick(ORIENTS[profile]);
  const range = opts.range ?? r.pick([5, 8, 10, 15]);
  const kind = opts.kind ?? "place";
  // Points: on screen and apart from one another. Classic: the range is half the map's height (top to bottom is
  // what the guide says; see MAP-F1), so within 0.8 of the range they are on the map in any orientation. NXi: the
  // range ring's radius is the range and the map's half height about twice that.
  const reach = opts.reach ?? (profile === "nxi" ? 1.2 : 0.8), apart = (opts.apart ?? (profile === "nxi" ? 0.38 : 0.2)) * range;
  const types = opts.types ?? ["APT", "VOR", "NDB", "FIX", "WPT", "VOR", "APT", "FIX"];
  const points = [], used = new Set();
  for (const type of types) {
    for (let k = 0; k < 60; k++) {
      const dist = r.between(opts.near ?? 0.25, reach) * range, brg = r.between(0, 360);
      // Keep clear of the overlays: the NXi range label on the ring's upper left (screen bearing 315), the aircraft.
      const screen = wrap360(brg - rotationOf(orient, { heading, track, dtk, magVar }));
      if (profile === "nxi" && Math.abs(((screen - 315 + 540) % 360) - 180) < 30 && Math.abs(dist / range - 1) < 0.35) continue;
      const pos = offset(here, dist, brg);
      if (points.some(q => distanceNm(q, pos) < apart)) continue;
      let id; do id = ID[type](r); while (used.has(id));
      used.add(id);
      points.push({ id, type, ...pos, name: id });
      break;
    }
  }
  const sc = { seed, profile, kind, here, magVar, heading, track, dtk, orient, range, range0: range, points, route: [], activeLeg: -1 };
  if (kind !== "far" && kind !== "nopos" && !opts.noRoute) {
    // A plan through three to four of the points, in an order that keeps legs apart from other symbols.
    const n = Math.min(points.length, r.int(3, 4));
    const pick = [...points];
    for (let i = pick.length - 1; i > 0; i--) { const j = r.int(0, i); [pick[i], pick[j]] = [pick[j], pick[i]]; }
    pick.length = n;
    sc.route = pick.map(p => p.id);
    sc.activeLeg = r.int(1, n - 1);
    if (kind === "dto") sc.directFrom = offset(here, r.between(0.2, 0.5) * range, r.between(0, 360));
    if (kind === "missing") { const at = r.int(0, n); sc.route.splice(at, 0, "MSSNG"); sc.missing = "MSSNG"; sc.activeLeg = Math.min(sc.route.length - 1, Math.max(1, sc.activeLeg)); }
  }
  if (kind === "nopos") sc.nopos = true;
  return sc;
}

export function state(sc) {
  const s = { heading: sc.heading, track: sc.track, dtk: sc.dtk, magVar: sc.magVar, groundspeed: 120, range: sc.range, orientation: INPUT_ORIENT[sc.orient], points: sc.points, airports: [], route: sc.route, activeLeg: sc.activeLeg, directFrom: sc.directFrom ?? null };
  if (sc.nopos) return { ...s, lat: null, lon: null };
  return { ...s, lat: sc.here.lat, lon: sc.here.lon };
}

// ---- Geometry ----

// Map rotation (degrees, counterclockwise on the screen as the map turns): the true direction that is up.
export function rotationOf(orient, { heading, track, dtk, magVar }) {
  return wrap360(({ "NORTH UP": 0, "TRK UP": track + magVar, "DTK UP": dtk + magVar, "HDG UP": heading + magVar })[orient]);
}
// A point's position about the aircraft, nm east and north, from its great circle bearing and distance.
const enu = (here, p) => { const d = distanceNm(here, p), b = courseTrue(here, p) * Math.PI / 180; return [d * Math.sin(b), d * Math.cos(b)]; };
// Screen position (y down) of an east/north offset under the similarity (origin a, scale s px/nm, rotation phi).
const toScreen = (T, [e, n]) => { const c = Math.cos(T.phi * Math.PI / 180), s = Math.sin(T.phi * Math.PI / 180); return [T.ax + T.s * (c * e - s * n), T.ay - T.s * (s * e + c * n)]; };
const adiff = (a, b) => Math.abs(((a - b + 540) % 360) - 180);

// Least squares similarity from pairs [e, n] -> [x, y] (y down), optionally with the rotation fixed.
function fit(pairs, phiFixed) {
  const n = pairs.length;
  const W = pairs.map(p => p.w), Z = pairs.map(p => [p.z[0], -p.z[1]]);
  const wm = [W.reduce((a, w) => a + w[0], 0) / n, W.reduce((a, w) => a + w[1], 0) / n], zm = [Z.reduce((a, z) => a + z[0], 0) / n, Z.reduce((a, z) => a + z[1], 0) / n];
  let br = 0, bi = 0, den = 0;
  for (let i = 0; i < n; i++) {
    const w = [W[i][0] - wm[0], W[i][1] - wm[1]], z = [Z[i][0] - zm[0], Z[i][1] - zm[1]];
    br += z[0] * w[0] + z[1] * w[1]; bi += z[1] * w[0] - z[0] * w[1]; den += w[0] * w[0] + w[1] * w[1];
  }
  let phi = Math.atan2(bi, br), s = Math.hypot(br, bi) / den;
  if (phiFixed !== undefined) { phi = phiFixed * Math.PI / 180; s = (br * Math.cos(phi) + bi * Math.sin(phi)) / den; }
  const c = Math.cos(phi), si = Math.sin(phi);
  const ax = zm[0] - s * (c * wm[0] - si * wm[1]), ayUp = zm[1] - s * (si * wm[0] + c * wm[1]);
  return { ax, ay: -ayUp, s, phi: wrap360(phi * 180 / Math.PI) };
}

// ---- Reading the map ----

// A label's box: a rectangle (its fill covers its whole bounding box), not a symbol a label happens to overlap.
function boxLike(s) {
  if (s.el.localName === "rect") return true;
  const m = s.el.getScreenCTM(), v = s.el.ownerSVGElement.getBoundingClientRect();
  let inv; try { inv = m.inverse(); } catch { return false; }
  for (let i = 1; i < 6; i++) for (let j = 1; j < 6; j++) if (!s.el.isPointInFill(new DOMPoint(v.left + s.x + s.w * i / 6, v.top + s.y + s.h * j / 6).matrixTransform(inv))) return false;
  return true;
}
const inside = (s, t) => s.x <= t.cx && s.x + s.w >= t.cx && s.y <= t.cy && s.y + s.h >= t.cy;

// Point symbols: small painted shapes that are not a label's box, merged where they touch (a symbol drawn in parts).
function symbols(shapes, texts) {
  const boxes = shapes.filter(s => texts.some(t => inside(s, t) && s.w >= t.w * 0.6 && s.h >= t.h * 0.5 && s.h <= t.h * 3) && boxLike(s));
  const small = shapes.filter(s => s.shown && !boxes.includes(s) && Math.max(s.w, s.h) <= 36 && Math.max(s.w, s.h) >= 1.5);
  const cl = [];
  for (const s of small) {
    const box = { x0: s.x, y0: s.y, x1: s.x + s.w, y1: s.y + s.h, parts: [s] };
    for (let i = cl.length - 1; i >= 0; i--) {
      const c = cl[i];
      if (box.x0 - 3 <= c.x1 && c.x0 - 3 <= box.x1 && box.y0 - 3 <= c.y1 && c.y0 - 3 <= box.y1) {
        box.x0 = Math.min(box.x0, c.x0); box.y0 = Math.min(box.y0, c.y0); box.x1 = Math.max(box.x1, c.x1); box.y1 = Math.max(box.y1, c.y1); box.parts.push(...c.parts); cl.splice(i, 1);
      }
    }
    cl.push(box);
  }
  // A symbol's center: the median of its parts' centers (a ring of dots, concentric circles), so a leg's arrowhead
  // touching it does not move it.
  const med = v => { const a = [...v].sort((x, y) => x - y), k = a.length >> 1; return a.length % 2 ? a[k] : (a[k - 1] + a[k]) / 2; };
  // Each part of a merged group also counts alone (a symbol touching an arrowhead or another symbol), except the
  // dots a symbol is drawn with.
  const fit1 = c => c.x1 - c.x0 <= 44 && c.y1 - c.y0 <= 44;
  return { clusters: [...cl.filter(fit1).map(c => ({ cx: med(c.parts.map(s => s.cx)), cy: med(c.parts.map(s => s.cy)), parts: c.parts })), ...cl.filter(c => c.parts.length > 1).flatMap(c => c.parts.filter(s => Math.max(s.w, s.h) >= 6).map(s => ({ cx: s.cx, cy: s.cy, parts: [s] })))], boxes };
}

// Stroked lines (legs, courses): their outline sampled into polylines, with their color name.
function lines(d, shapes, boxes) {
  return shapes.filter(s => s.shown && s.stroke && !boxes.includes(s) && Math.max(s.w, s.h) >= 12)
    .map(s => ({ s, color: colorName(s.stroke), pts: pathPoints(d.svg, s.el, Math.min(400, Math.max(24, Math.ceil(Math.max(s.w, s.h) / 4)))) }))
    .filter(l => l.pts.length > 1 && (l.color === "white" || l.color === "magenta"));
}
// Whether a line of `color` passes within `tol` px of (x, y) running along direction `dir` (degrees, screen).
function lineAt(ls, color, x, y, dir, tol = 3) {
  for (const l of ls) {
    if (l.color !== color) continue;
    for (let i = 1; i < l.pts.length; i++) {
      const a = l.pts[i - 1], b = l.pts[i], dx = b.x - a.x, dy = b.y - a.y, L2 = dx * dx + dy * dy;
      if (L2 < 0.01) continue;
      const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / L2));
      if (Math.hypot(a.x + t * dx - x, a.y + t * dy - y) > tol) continue;
      const ang = Math.atan2(dy, dx) * 180 / Math.PI;
      if (Math.min(adiff(ang, dir), adiff(ang, dir + 180)) <= 12) return l;
    }
  }
  return null;
}

// The aircraft icon: white filled shapes covering the present position (not a label's box). Its nose direction
// from its silhouette: along the axis of greatest asymmetry (the fuselage: the wings sit forward), toward the side
// where the area is concentrated (an airplane's tail is the long thin end).
function aircraft(shapes, boxes, x, y, allTexts) {
  const near = shapes.filter(s => s.shown && colorName(s.fill) === "white" && !boxes.includes(s) && s.x - 3 <= x && s.x + s.w + 3 >= x && s.y - 3 <= y && s.y + s.h + 3 >= y && Math.max(s.w, s.h) < 60);
  // A label's box under the icon (its text hidden by the icon) is not part of it.
  // Nor are small shapes beside it (a leg's arrowhead): the icon's parts are each most of its size.
  const big = near.filter(s => !(boxLike(s) && allTexts().some(t => inside(s, t))));
  const top = Math.max(0, ...big.map(s => Math.max(s.w, s.h))), parts = big.filter(s => Math.max(s.w, s.h) >= top * 0.6);
  if (!parts.length) return null;
  const x0 = Math.min(...parts.map(s => s.x)), y0 = Math.min(...parts.map(s => s.y)), x1 = Math.max(...parts.map(s => s.x + s.w)), y1 = Math.max(...parts.map(s => s.y + s.h));
  const view = parts[0].el.ownerSVGElement.getBoundingClientRect();
  const pts = [], step = Math.max(0.4, Math.max(x1 - x0, y1 - y0) / 60);
  for (const s of parts) {
    const m = s.el.getScreenCTM(); let inv; try { inv = m.inverse(); } catch { continue; }
    for (let px = x0; px <= x1; px += step) for (let py = y0; py <= y1; py += step) {
      const q = new DOMPoint(px + view.left, py + view.top).matrixTransform(inv);
      if (s.el.isPointInFill(q)) pts.push([px, py]);
    }
  }
  if (pts.length < 10) return { x0, y0, x1, y1, nose: null };
  const cx = pts.reduce((a, p) => a + p[0], 0) / pts.length, cy = pts.reduce((a, p) => a + p[1], 0) / pts.length;
  let best = null;
  for (let a = 0; a < 180; a += 1) {
    const u = [Math.sin(a * Math.PI / 180), -Math.cos(a * Math.PI / 180)]; // screen bearing a
    let m2 = 0, m3 = 0;
    for (const [px, py] of pts) { const v = (px - cx) * u[0] + (py - cy) * u[1]; m2 += v * v; m3 += v * v * v; }
    const skew = m3 / pts.length / Math.pow(m2 / pts.length, 1.5);
    if (!best || Math.abs(skew) > Math.abs(best.skew)) best = { a, skew };
  }
  // Positive skew: the long tail lies along +u, so the nose points the other way.
  return { x0, y0, x1, y1, cx, cy, nose: wrap360(best.skew > 0 ? best.a + 180 : best.a), skew: best.skew };
}

// The map's frame: annunciations, the range label, the NXi range ring.
function frame(texts, shapes, d, profile, approx) {
  const orient = texts.filter(t => ORIENT_RE.test(t.text));
  const rangeT = texts.filter(t => /^\d+(\.\d+)?\s*(nm|ft)$/i.test(t.text));
  const f = { orient, rangeT };
  if (profile === "nxi" && approx) {
    // The range ring: a stroked circle or arc about the aircraft (most of its outline at one distance from it).
    f.ring = shapes.filter(s => s.shown && s.stroke && Math.max(s.w, s.h) > 120).map(s => {
      const pts = pathPoints(d.svg, s.el, 96), rs = pts.map(p => Math.hypot(p.x - approx.ax, p.y - approx.ay)).sort((a, b) => a - b);
      const r = rs[rs.length >> 1];
      // Round the aircraft: most points at one distance, spread over at least 70 degrees (not a leg passing by).
      const ang = pts.filter(p => Math.abs(Math.hypot(p.x - approx.ax, p.y - approx.ay) / r - 1) < 0.02).map(p => Math.atan2(p.y - approx.ay, p.x - approx.ax) * 180 / Math.PI).sort((a, b) => a - b);
      const gaps = ang.map((a, i) => (i ? a - ang[i - 1] : a + 360 - ang[ang.length - 1])), span = ang.length ? 360 - Math.max(...gaps) : 0;
      return ang.length >= rs.length * 0.7 && span >= 70 ? { s, cx: approx.ax, cy: approx.ay, r } : null;
    }).filter(Boolean).sort((a, b) => b.r - a.r)[0] ?? null;
  }
  return f;
}

// The map's area on the display, as observed (a fraction of the display's size), less a margin for labels.
const MAP_AREA = { classic: [0.2394, 0.1122, 0.8607, 0.8577], nxi: [0.2394, 0.1102, 0.8607, 0.8477] };
const INSET_AREA = { classic: [0.1387, 0.5842, 0.2943, 0.8216], nxi: [0.1328, 0.5741, 0.3035, 0.8166] };
export const INSET = "PFD Inset";
function mapBox(d, profile, inset = false, m = inset ? 22 : 40) {
  const v = d.svg.getBoundingClientRect(), [a, b, c, e] = (inset ? INSET_AREA : MAP_AREA)[profile];
  // A label sits above its symbol: the inset's top margin leaves it room inside the inset.
  const mx = inset || !m ? m : 70; // a label may run to the right of its symbol
  return { x0: a * v.width + mx, y0: b * v.height + (inset && m ? 40 : m), x1: c * v.width - mx, y1: e * v.height - m };
}

// A label the extractor rejects only because a thin line is drawn across a glyph (a VOR compass rose's tick: a
// stroked path that also carries a fill, which observe.mjs counts as covering though a line has no area). Each
// glyph must be on top, or under nothing but shapes that have no fill area at its center and a stroke under 3 px.
// A label under another point's label (or its box) is a collision between two of the scenario's points, which the
// guides do not settle: it is reported as { collided } and not checked.
function crossedLabel(d, id, all, ids) {
  const st = document.createElement("style");
  st.textContent = "svg, svg * { pointer-events: auto !important; }";
  document.head.append(st);
  try {
    const over = all().find(t => t.text === id && /^drawn over "/.test(t.why ?? ""));
    if (over && ids.includes(/^drawn over "(.*)"$/.exec(over.why)[1])) return { collided: true };
    // A label drawn over a line or a leg's arrowhead of its own color: its center reads as no contrast. Not checked
    // either way.
    const low = all().find(t => t.text === id && /^contrast/.test(t.why ?? ""));
    if (low) {
      const v = d.svg.getBoundingClientRect(), x = low.cx + v.left, y = low.cy + v.top;
      const under = document.elementsFromPoint(x, y).find(n => n !== low.el && !n.contains(low.el) && !low.el.contains(n) && n instanceof SVGGeometryElement);
      const inv = under?.getScreenCTM()?.inverse();
      const r = under?.getBoundingClientRect();
      if (under && inv && (Math.max(r.width, r.height) <= 24 || !(getComputedStyle(under).fill !== "none" && under.isPointInFill(new DOMPoint(x, y).matrixTransform(inv))))) return { collided: true }; // a line, or a leg's arrowhead
    }
    const item = all().find(t => t.text === id && t.why === "a glyph is covered");
    if (!item) return null;
    const others = all().filter(t => t.text !== id && ids.includes(t.text));
    const el = item.el, m = el.getScreenCTM();
    for (let i = 0; i < el.getNumberOfChars(); i++) {
      if (/\s/.test(el.textContent[i] ?? "")) continue;
      const e = el.getExtentOfChar(i), q = new DOMPoint(e.x + e.width / 2, e.y + e.height / 2).matrixTransform(m);
      for (const n of document.elementsFromPoint(q.x, q.y)) {
        if (n === el || el.contains(n)) break;
        if (n.contains(el) || !(n instanceof SVGGeometryElement)) continue;
        const inv = n.getScreenCTM()?.inverse(), cs = getComputedStyle(n);
        if (others.some(t => t.el === n || t.el.contains(n))) return { collided: true };
        const r = n.getBoundingClientRect(), v = d.svg.getBoundingClientRect();
        if (others.some(t => t.cx + v.left >= r.left && t.cx + v.left <= r.right && t.cy + v.top >= r.top && t.cy + v.top <= r.bottom && r.width < t.w * 2 + 30)) return { collided: true };
        const area = cs.fill !== "none" && inv && n.isPointInFill(new DOMPoint(q.x, q.y).matrixTransform(inv));
        if (area || parseFloat(cs.strokeWidth) * Math.hypot(n.getScreenCTM().a, n.getScreenCTM().b) >= 3) return null;
      }
    }
    const { el: _, ...t } = item;
    return t;
  } finally { st.remove(); }
}

// ---- Check ----

export function check(allTexts0, sc, page, profile, R, _sel, d, step = {}) {
  const level = step.level ?? 0, inset = page === INSET;
  // Only what is drawn in the map's area counts (the PFD has other texts and shapes).
  const area = mapBox(d, profile, inset, 0), within = t => t.cx >= area.x0 && t.cx <= area.x1 && t.cy >= area.y0 && t.cy <= area.y1;
  const texts = allTexts0.filter(within), shapes = observeShapes(d.svg).filter(s => s.x <= area.x1 && s.x + s.w >= area.x0 && s.y <= area.y1 && s.y + s.h >= area.y0);
  const { clusters, boxes } = symbols(shapes, texts);
  const fr = frame(texts, shapes, d, inset ? "classic" : profile);

  if (step.end) {
    const want = RANGE_ENDS[profile][step.end === "max" ? 1 : 0], v = fr.rangeT.map(t => rangeValue(t.text)).find(v => v !== null);
    R.check("MAP-RANGE-ENDS", v !== undefined && Math.abs(v / want - 1) < 0.02, `RANGE turned to its ${step.end}: the range reads ${fr.rangeT.map(t => t.text).join("/") || "nothing"}, the guide's ${step.end} is ${want < 1 ? Math.round(want / FT) + " ft" : want + " nm"}`, step.end);
    return;
  }
  if (inset) {
    // The inset's range is its own (the RANGE knob on the PFD): read it, and check it is one of the ranges.
    const v = fr.rangeT.map(t => rangeValue(t.text)).find(v => v !== null);
    if (!R.check("MAP-RANGE-TEXT", v !== undefined && RANGES.some(r => Math.abs(r / v - 1) < 0.02), `PFD inset: the range reads ${fr.rangeT.map(t => t.text).join("/") || "nothing"}`, "value")) return;
    sc = { ...sc, range: v };
  }

  if (sc.nopos) {
    R.check("MAP-NOPOS", texts.some(t => /^NO GPS POSITION$/i.test(t.text)), `no position, and the map does not say NO GPS POSITION`, "text");
    const shown = sc.points.filter(p => texts.some(t => t.text === p.id));
    R.check("MAP-NOPOS", !shown.length, `no position, yet ${shown.map(p => p.id)} are drawn`, "symbols");
    return;
  }

  // Orientation: the annunciation, and which orientation is in force.
  const orient = step.orientFromText ? (fr.orient.map(t => orientOf(t.text)).find(Boolean) ?? sc.orient) : sc.orient;
  if (step.seen) step.seen.add(orient);
  const want = ORIENTS[profile].includes(orient) ? orient : null;
  const phiExp = rotationOf(orient, sc);
  const ann = fr.orient.map(t => t.text);
  if (want) R.form("MAP-ORIENT-TEXT", ann.includes(want), ann.find(a => orientOf(a) === want) ?? ann.join("/"), `orientation ${want}: annunciation reads ${ann.join("/") || "nothing"}`, want);

  let every = null;
  const allTexts = () => (every ??= observeTexts(d.svg)), ids = sc.points.map(p => p.id);
  // Fit: each identifier's symbol is one of the small shapes near its label. The assignment most points agree on
  // (any two correspondences fix a similarity; the one the most other points fall in with wins), then least squares.
  const expect = sc.points.map(p => ({ p, w: enu(sc.here, p), shown: expectShown(p, sc, profile, level, inset), label: texts.find(t => t.text === p.id) ?? crossedLabel(d, p.id, allTexts, ids) })).map(e => e.label?.collided && e.shown !== false ? { ...e, label: null, shown: null } : e);
  // A class that should not show: no identifier anywhere on the map.
  for (const e of expect.filter(e => e.shown === false))
    R.check(e.p.type !== "WPT" && sc.route.includes(e.p.id) ? "MAP-FPL-WPT" : assertionFor(e, sc, level), !e.label, `${e.p.type} ${e.p.id} should not show (range ${sc.range}, declutter ${level}), but its identifier is drawn`, e.p.type + ":hide");
  const rough = expect.filter(e => e.label && !e.label.collided);
  if (rough.length < 3) {
    // Too few to fit: each point that should show and is surely on the map (within 0.8 of the range of the aircraft
    // in any orientation; 0.9 on the NXi, whose range is the ring) must have its identifier.
    const sure = e => Math.hypot(...e.w) <= (profile === "nxi" ? 0.9 : 0.8) * sc.range && !inset;
    for (const e of expect.filter(e => e.shown === true && !e.label && !e.collided && sure(e)))
      R.fail(assertionFor(e, sc, level), `${e.p.type} ${e.p.id} (${Math.hypot(...e.w).toFixed(2)} nm) should show (range ${sc.range}, declutter ${level}); its identifier is not on the map`, e.p.type + ":show");
    finish(allTexts0, profile, R, step);
    return;
  }
  for (const e of rough) e.cands = clusters.filter(c => Math.hypot(c.cx - e.label.cx, c.cy - e.label.cy) < 80).sort((a, b) => Math.hypot(a.cx - e.label.cx, a.cy - e.label.cy) - Math.hypot(b.cx - e.label.cx, b.cy - e.label.cy)).slice(0, 8);
  let T = null;
  const tolOf = e => 4 + 0.012 * (T?.s ?? 0) * Math.hypot(...e.w);
  const assign = H => { const used = new Set(); return rough.map(e => { const [x, y] = toScreen(H, e.w); const c = e.cands.find(c => !used.has(c) && Math.hypot(c.cx - x, c.cy - y) <= 4 + 0.012 * H.s * Math.hypot(...e.w)); if (c) used.add(c); return c ? { e, c, r: Math.hypot(c.cx - x, c.cy - y) } : null; }).filter(Boolean); };
  let best = null;
  for (let i = 0; i < rough.length; i++) for (let j = i + 1; j < rough.length; j++) {
    if (Math.hypot(rough[i].w[0] - rough[j].w[0], rough[i].w[1] - rough[j].w[1]) < 1e-6) continue;
    for (const ci of rough[i].cands) for (const cj of rough[j].cands) {
      if (ci === cj) continue;
      const H = fit([{ w: rough[i].w, z: [ci.cx, ci.cy] }, { w: rough[j].w, z: [cj.cx, cj.cy] }]);
      const A = assign(H), score = A.length - A.reduce((a, x) => a + x.r, 0) / 1000;
      if (!best || score > best.score) best = { score, A };
    }
  }
  if (best?.A.length >= 3) {
    T = fit(best.A.map(a => ({ w: a.e.w, z: [a.c.cx, a.c.cy] })));
    for (const a of assign(T)) a.e.sym = a.c;
  }
  const syms = rough.filter(e => e.sym);
  if (syms.length < 3) { R.fail("MAP-PLACE", `the symbols beside ${rough.map(e => e.p.id)} agree on no single scale, rotation and center`, "fit"); return; }
  T = fit(syms.map(e => ({ w: e.w, z: [e.sym.cx, e.sym.cy] })));
  // Rotation as fitted, then positions checked with the guide's rotation (scale and center from the symbols), or
  // with a finding's documented alternative where one accepts the fitted rotation.
  // The fitted rotation is as good as the symbols' centers (a few px) over their spread.
  const spreadPx = Math.sqrt(syms.reduce((a, e) => a + (e.sym.cx - syms.reduce((b, f) => b + f.sym.cx, 0) / syms.length) ** 2 + (e.sym.cy - syms.reduce((b, f) => b + f.sym.cy, 0) / syms.length) ** 2, 0) / syms.length);
  const rotTol = 1 + Math.atan2(4, spreadPx) * 180 / Math.PI;
  const rotOk = adiff(T.phi, phiExp) <= rotTol;
  const rotAlt = R.form("MAP-ROT", rotOk, T.phi, `${orient}: the map is turned ${T.phi.toFixed(1)}°, expected ${phiExp.toFixed(1)}° (heading ${sc.heading}, track ${sc.track.toFixed(1)}, DTK ${sc.dtk.toFixed(1)} magnetic, variation ${sc.magVar})`, orient);
  const phiUse = rotOk || !rotAlt ? phiExp : Math.round(T.phi) % 360;
  T = fit(syms.map(e => ({ w: e.w, z: [e.sym.cx, e.sym.cy] })), phiUse);
  // Where the map is sure to show a point: inside the map's area, clear of its overlays (annunciations, the NXi
  // north arrow and ring labels). Points elsewhere are not checked.
  const box = mapBox(d, profile, inset), overlays = texts.filter(t => !sc.points.some(p => p.id === t.text));
  const onMap = ([x, y]) => x >= box.x0 && x <= box.x1 && y >= box.y0 && y <= box.y1 && !overlays.some(t => Math.abs(x - t.cx) < t.w / 2 + 45 && Math.abs(y - t.cy) < t.h / 2 + 30) && !(profile === "nxi" && !inset && x < box.x0 + 90 && y < box.y0 + 110) && Math.hypot(x - T.ax, y - T.ay) > (inset ? 60 : 70); // the aircraft icon may be drawn over labels beside it
  // Each point: drawn where it should be, or not at all. Where its symbol is found, legs are checked from it.
  const drawnAt = new Map();
  for (const e of expect.filter(e => !e.origin)) {
    const [x, y] = toScreen(T, e.w);
    if (!onMap([x, y])) continue;
    const at = clusters.filter(c => Math.hypot(c.cx - x, c.cy - y) <= tolOf(e)).sort((a, b) => Math.hypot(a.cx - x, a.cy - y) - Math.hypot(b.cx - x, b.cy - y))[0];
    if (at) drawnAt.set(e.p.id, [at.cx, at.cy]);
    const id = `${e.p.type} ${e.p.id} (${Math.hypot(...e.w).toFixed(2)} nm ${wrap360(Math.atan2(e.w[0], e.w[1]) * 180 / Math.PI).toFixed(1)}° true)`;
    const aid = e.shown === false && sc.route?.includes(e.p.id) ? "MAP-FPL-WPT" : assertionFor(e, sc, level);
    if (e.shown === true) {
      if (R.check(aid, !!e.label, `${id} should show (range ${sc.range}, declutter ${level}); its identifier is not on the map`, e.p.type + ":show"))
        R.check("MAP-PLACE", at && Math.hypot(at.cx - e.label.cx, at.cy - e.label.cy) < 80, `${id}: no symbol within ${tolOf(e).toFixed(1)} px of where it belongs (${x.toFixed(1)}, ${y.toFixed(1)}; nearest ${nearestTo(clusters, x, y)})${e.sym ? `; nearest symbol by its label at (${e.sym.cx.toFixed(1)}, ${e.sym.cy.toFixed(1)})` : ""}`, e.p.type);
    }
  }

  const ring = profile === "nxi" && !inset ? frame(texts, shapes, d, profile, T).ring : null;
  // Scale. The NXi inset has no range ring (nothing in the NXi guide gives its scale): only its range is read.
  {
    if (profile === "nxi" && inset) { /* range read above */ }
    else if (profile === "nxi") {
      if (R.check("MAP-SCALE", ring, `no range ring around the aircraft at (${T.ax.toFixed(1)}, ${T.ay.toFixed(1)})`, "ring"))
        R.check("MAP-SCALE", Math.abs(ring.r / (T.s * sc.range) - 1) < 0.03, `range ${sc.range} nm: ring radius ${ring.r.toFixed(1)} px (${ring.s.el.localName} at ${[ring.s.x, ring.s.y, ring.s.w, ring.s.h].map(v => v.toFixed(0))}), but ${sc.range} nm is ${(T.s * sc.range).toFixed(1)} px at the symbols' scale`, "ring");
      const lab = fr.rangeT.find(t => ring && t.cx < ring.cx && t.cy < ring.cy && Math.abs(Math.hypot(t.cx - ring.cx, t.cy - ring.cy) / ring.r - 1) < 0.35);
      R.check(step.rangeStep ? "MAP-RANGE-STEP" : "MAP-RANGE-TEXT", lab && rangeValue(lab.text) !== null && Math.abs(rangeValue(lab.text) / sc.range - 1) < 0.02, `range ${sc.range} nm: the ring's label reads ${lab?.text ?? "nothing"} (range texts: ${fr.rangeT.map(t => t.text)})`, "value");
    } else {
      const top = fr.orient[0], lab = fr.rangeT.find(t => t.cx > T.ax && t.cy > T.ay);
      R.check(step.rangeStep ? "MAP-RANGE-STEP" : "MAP-RANGE-TEXT", lab && rangeValue(lab.text) !== null && Math.abs(rangeValue(lab.text) / sc.range - 1) < 0.02, `range ${sc.range} nm: the lower right label reads ${lab?.text ?? "nothing"} (range texts: ${fr.rangeT.map(t => t.text)})`, "value");
      if (top && lab) {
        const H = lab.y + lab.h - top.y, ratio = H / T.s / sc.range; // top to bottom, in nm, over the range
        R.form("MAP-SCALE", Math.abs(ratio - 1) < 0.04, ratio, `range ${sc.range} nm: the map is ${(H / T.s).toFixed(2)} nm top to bottom (${H.toFixed(0)} px at ${T.s.toFixed(2)} px/nm)`, "height");
      }
    }
    // Aircraft icon at the fitted origin, nose along the heading.
    const ac = aircraft(shapes, boxes, T.ax, T.ay, allTexts);
    if (R.check("MAP-ACFT", ac, `no aircraft icon at the point the symbols are measured from (${T.ax.toFixed(1)}, ${T.ay.toFixed(1)})`, "icon")) {
      const size = Math.max(ac.x1 - ac.x0, ac.y1 - ac.y0);
      R.check("MAP-ACFT", Math.hypot((ac.x0 + ac.x1) / 2 - T.ax, (ac.y0 + ac.y1) / 2 - T.ay) <= size * 0.45, `aircraft icon centered (${((ac.x0 + ac.x1) / 2).toFixed(1)}, ${((ac.y0 + ac.y1) / 2).toFixed(1)}), present position at (${T.ax.toFixed(1)}, ${T.ay.toFixed(1)})`, "icon");
      const noseExp = wrap360(sc.heading + sc.magVar - phiUse);
      R.check("MAP-ACFT-HDG", ac.nose !== null && adiff(ac.nose, noseExp) <= 8, `${orient}: the aircraft icon points ${ac.nose?.toFixed(0)}° on the screen, expected ${noseExp.toFixed(0)}° (heading ${sc.heading} magnetic)`, "nose");
    }
    checkLegs(d, sc, shapes.filter(s => s !== ring?.s), boxes, texts, T, R, drawnAt, ([x, y]) => x >= box.x0 && x <= box.x1 && y >= box.y0 && y <= box.y1);
  }
  finish(allTexts0, profile, R, step);
}
function finish(texts, profile, R, step) {
  if (step.dcltrLabel) R.check("MAP-DCLTR", texts.some(t => t.text === step.dcltrLabel), `declutter level ${step.level}: the softkey does not read ${step.dcltrLabel}`, "softkey");
  if (step.final) {
    R.check("MAP-ORIENT-MENU", menuCovered(step.seen, profile), `Map Setup offered ${[...step.seen]}, the guide lists ${ORIENTS[profile]}`, "options");
    const extra = [...step.seen].filter(o => !ORIENTS[profile].includes(o));
    R.check("MAP-ORIENT-MENU", !extra.length, `Map Setup offers ${extra}, which the guide does not list (${ORIENTS[profile]})`, "extra");
  }
}

const nearestTo = (cl, x, y) => { const c = [...cl].sort((a, b) => Math.hypot(a.cx - x, a.cy - y) - Math.hypot(b.cx - x, b.cy - y))[0]; return c ? `(${c.cx.toFixed(1)}, ${c.cy.toFixed(1)}) ${Math.hypot(c.cx - x, c.cy - y).toFixed(1)} px` : "none"; };
const assertionFor = (e, sc, level) => level > 0 && !sc.route?.includes(e.p.id) ? "MAP-DCLTR" : e.p.type === "WPT" ? "MAP-USER-WPT" : sc.route?.includes(e.p.id) ? "MAP-FPL-WPT" : "MAP-CLASS-RANGE";
function rangeValue(s) { const m = /^(\d+(?:\.\d+)?)\s*(nm|ft)$/i.exec(s); return m ? (m[2].toLowerCase() === "ft" ? +m[1] * FT : +m[1]) : null; }

// Legs: consecutive waypoints joined by a line, magenta for the active leg, white for the others; a direct-to
// from its origin; nothing between waypoints that are not consecutive.
function checkLegs(d, sc, shapes, boxes, texts, T, R, drawnAt, inMap) {
  const ls = lines(d, shapes, boxes);
  const where = id => { const p = sc.points.find(q => q.id === id); return p ? drawnAt.get(id) ?? toScreen(T, enu(sc.here, p)) : null; };
  // Every line the plan should draw: legs between consecutive known waypoints, the direct-to course instead of the
  // leg into its waypoint.
  const segs = [];
  for (let i = 1; i < sc.route.length; i++) {
    const a = where(sc.route[i - 1]), b = where(sc.route[i]);
    if (!a || !b || (sc.directFrom && i === sc.activeLeg)) continue;
    segs.push({ a, b, name: `leg ${sc.route[i - 1]} to ${sc.route[i]}`, active: i === sc.activeLeg });
  }
  const dto = sc.directFrom && sc.activeLeg > 0 && where(sc.route[sc.activeLeg]) ? { a: toScreen(T, enu(sc.here, sc.directFrom)), b: where(sc.route[sc.activeLeg]), name: `direct-to ${sc.route[sc.activeLeg]}`, active: true, dto: true } : null;
  const all = dto ? [...segs, dto] : segs;
  // Sample points along a line: clear of labels and of every other line of the plan (where two lines meet or
  // cross, either color may be on top).
  const clear = (x, y, self) => inMap([x, y]) && !boxes.some(b => x >= b.x - 4 && x <= b.x + b.w + 4 && y >= b.y - 4 && y <= b.y + b.h + 4) && !texts.some(t => Math.abs(t.cx - x) < t.w / 2 + 4 && Math.abs(t.cy - y) < t.h / 2 + 2)
    && !all.some(o => o !== self && segDist([x, y], o.a, o.b) < 10);
  const legAt = (sg, color) => {
    const dir = Math.atan2(sg.b[1] - sg.a[1], sg.b[0] - sg.a[0]) * 180 / Math.PI;
    const ss = [0.15, 0.25, 0.35, 0.45, 0.55, 0.65, 0.75, 0.85].map(t => [sg.a[0] + (sg.b[0] - sg.a[0]) * t, sg.a[1] + (sg.b[1] - sg.a[1]) * t]).filter(([x, y]) => clear(x, y, sg));
    const miss = ss.filter(([x, y]) => !lineAt(ls, color, x, y, dir));
    return { n: ss.length, hit: ss.length - miss.length, miss: miss.map(([x, y]) => `(${x.toFixed(0)},${y.toFixed(0)}) ${nearLine(ls, x, y)}`).join("; ") };
  };
  for (const sg of all) {
    if (Math.hypot(sg.b[0] - sg.a[0], sg.b[1] - sg.a[1]) < 40) continue;
    const color = sg.active ? "magenta" : "white", L = legAt(sg, color);
    if (L.n < 2) continue; // all but a point of it under labels or other legs
    R.check(sg.dto ? "MAP-DTO" : "MAP-FPL-LEGS", L.hit >= Math.ceil(L.n * 0.75), `${sg.name}${sg.active ? " (active)" : ""}: ${L.hit} of ${L.n} points along it have a ${color} line (missing at ${L.miss})`, sg.dto ? "course" : sg.active ? "active" : "white");
    if (!sg.active) { const M = legAt(sg, "magenta"); R.check("MAP-FPL-LEGS", M.hit <= Math.floor(M.n / 4), `${sg.name} is not active, but ${M.hit} of ${M.n} points along it are magenta`, "white"); }
  }
  // Waypoints two apart in the plan: no line straight between them (where that line runs clear of the plan's lines).
  for (let i = 2; i < sc.route.length; i++) {
    const a = where(sc.route[i - 2]), b = where(sc.route[i]);
    if (!a || !b || !where(sc.route[i - 1]) || Math.hypot(b[0] - a[0], b[1] - a[1]) < 60) continue;
    const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], dir = Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI;
    if (!clear(...m, null) || all.some(o => segDist(m, o.a, o.b) < 15)) continue;
    R.check("MAP-FPL-LEGS", !lineAt(ls, "white", ...m, dir, 2) && !lineAt(ls, "magenta", ...m, dir, 2), `a line joins ${sc.route[i - 2]} and ${sc.route[i]}, which are not consecutive in the plan`, "order");
  }
  // A missing waypoint: nothing labeled with its identifier.
  if (sc.missing) R.check("MAP-MISSING", !texts.some(t => t.text === sc.missing), `${sc.missing} is not in points, yet its identifier is drawn`, "label");
}
// The nearest drawn line to (x, y), for messages: its color and distance.
const nearLine = (ls, x, y) => { let best = null; for (const l of ls) for (let i = 1; i < l.pts.length; i++) { const dd = segDist([x, y], [l.pts[i - 1].x, l.pts[i - 1].y], [l.pts[i].x, l.pts[i].y]); if (!best || dd < best.d) best = { d: dd, c: l.color }; } return best ? `nearest ${best.c} line ${best.d.toFixed(1)} px` : "no line"; };
const segDist = (m, p, q) => { const dx = q[0] - p[0], dy = q[1] - p[1], L2 = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((m[0] - p[0]) * dx + (m[1] - p[1]) * dy) / L2)); return Math.hypot(p[0] + t * dx - m[0], p[1] + t * dy - m[1]); };

// ---- Walks ----

// RANGE knob: up one, down two, each checked at the new range (MAP-RANGE-STEP; the class ranges apply).
export function walk(sc, seed, profile, page) {
  if (sc.kind === "ends") return [
    { what: "RANGE clockwise to its end", inputs: Array.from({ length: 30 }, () => ({ control: "RANGE", value: 1 })), end: "max" },
    { what: "RANGE counterclockwise to its end", inputs: Array.from({ length: 32 }, () => ({ control: "RANGE", value: -1 })), end: "min" },
  ];
  if (sc.kind === "ranges" || sc.kind === "far") {
    const i = RANGES.indexOf(sc.range), steps = [];
    let k = i;
    for (const v of sc.rangeSteps ?? [1, -1, -1]) {
      k = Math.max(0, Math.min(RANGES.length - 1, k + v));
      steps.push({ what: `RANGE ${v > 0 ? "+" : "-"} to ${RANGES[k]}`, inputs: [{ control: "RANGE", value: v }], scenario: { ...sc, range: RANGES[k] }, rangeStep: true });
    }
    return steps;
  }
  if (sc.kind === "dcltr") {
    const labels = DCLTR_LABELS[profile], press = profile === "nxi" ? "Detail" : null;
    return [1, 2, 3, 0].map(level => ({ what: `declutter to ${labels[level]}`, softkey: press ?? labels[(level + 3) % 4], level, dcltrLabel: labels[level] }));
  }
  if (sc.kind === "menu") {
    // Map Setup: MENU, ENT (Map Setup), the large FMS knob to ORIENTATION, the small knob one step, then the FMS
    // push back to the map (Nav III p.141 steps 1-6). Once more than the guide's count, to see every option.
    const seen = new Set([sc.orient]), n = ORIENTS[profile].length;
    const steps = Array.from({ length: n + 1 }, (_, i) => ({ what: `Map Setup orientation step ${i + 1}`, inputs: ["MENU", "ENT", "FMS_OUTER", "FMS_INNER", "FMS_CRSR"].map(control => ({ control, value: 1 })), orientFromText: true, seen }));
    steps.push({ what: "every orientation offered", inputs: [], orientFromText: true, seen, final: true });
    return steps;
  }
  return [];
}

// After the menu walk: every orientation the guide lists was offered.
export function menuCovered(seen, profile) { return ORIENTS[profile].every(o => seen.has(o)); }
export { RANGE_ENDS };
