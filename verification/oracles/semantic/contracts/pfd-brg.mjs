// Semantic contract: the HSI's bearing pointers and their information windows, on both profiles.
//
// Sources: Nav III 190-00498-08 Rev. A pp.59-60 and Figure 2-18: two light blue pointers, single-line (BRG1) and
// double-line (BRG2), each pointing to its station or waypoint on the rose; information windows at the lower sides
// of the HSI (BRG1 left, BRG2 right) with the source, the identifier (NAV in range, or GPS's active waypoint) and the
// great circle distance; NO DATA and no pointer when the NAV radio receives no VOR or GPS has no active waypoint; no
// pointer and no source when the NAV radio is tuned to an ILS frequency. IFH ch.6 (RMI: the head points to the
// station). AIM 1-1-9: ILS localizer frequencies are 108.10 to 111.95 MHz on odd tenths.

import { colorName, nm } from "../read.mjs";
import { observeShapes, pathPoints } from "../observe.mjs";
import { readRose } from "./pfd.mjs";
import { rng } from "../scenario.mjs";

export const assertions = [
  { id: "BRG-PTR", evidence: "independent", text: "Each selected pointer's head points to its station's bearing on the rose (the rose turned to the heading)", source: "Nav III pp.59-60, Figure 2-18; IFH ch.6" },
  { id: "BRG-LINES", evidence: "independent", text: "BRG1 is a single-line pointer, BRG2 double-line, both light blue", source: "Nav III p.59" },
  { id: "BRG-WIN", evidence: "independent", text: "Each window, BRG1 left and BRG2 right, shows the source, the identifier and the distance in nautical miles", source: "Nav III p.60, Figure 2-18" },
  { id: "BRG-NODATA", evidence: "independent", text: "A selected source with nothing to point at shows NO DATA and no pointer", source: "Nav III p.60" },
  { id: "BRG-ILS", evidence: "independent", text: "A NAV source tuned to an ILS frequency shows no pointer", source: "Nav III p.60; AIM 1-1-9" },
  { id: "BRG-OFF", evidence: "independent", text: "A pointer turned off shows neither pointer nor window", source: "Nav III p.60 (step 4)" },
];
export const FINDINGS = [];

const VOR = () => 0, deg = d => ((d % 360) + 360) % 360;
export function scenario(seed) {
  const r = rng(seed);
  const heading = +r.between(0, 360).toFixed(1) % 360;
  const vor = () => +(112 + r.int(0, 5) + r.int(0, 19) * 0.05).toFixed(2);     // 112.00 to 117.95: never an ILS
  const ils = () => +(108.1 + r.int(0, 19) * 0.2).toFixed(2);                 // odd tenths, 108.10 to 111.90
  const s1 = r.pick(["NAV1", "GPS", "OFF", "NAV1"]), s2 = r.pick(["NAV2", "GPS", "OFF", "NAV2"]);
  const sc = { seed, heading, brg1: s1, brg2: s2, bearings: {}, ilsOn: null };
  const nav1 = { active: vor(), standby: 110.5, id: "" }, nav2 = { active: vor(), standby: 108.2, id: "" };
  const used = new Set();
  for (const src of new Set([s1, s2])) {
    if (src === "OFF") continue;
    const kind = r.pick(["data", "data", "data", src === "GPS" ? "data" : r.pick(["nodata", "ils"])]);
    if (kind === "ils") { (src === "NAV1" ? nav1 : nav2).active = ils(); sc.ilsOn = src; }
    // Bearings far enough apart that two pointers are never drawn over each other.
    let b; do b = Math.round(r.between(0, 360)) % 360; while ([...used].some(u => Math.abs(((b - u + 540) % 360) - 180) < 25));
    used.add(b);
    if (kind !== "nodata") sc.bearings[src] = { id: "Q" + "ABCDEFGHIJKLMNOPQRSTUVWXYZ"[r.int(0, 25)] + "ABCDEFGHIJKLMNOPQRSTUVWXYZ"[r.int(0, 25)], bearing: b, distance: +r.between(1, 180).toFixed(1) };
    if (src !== "GPS" && kind !== "nodata") (src === "NAV1" ? nav1 : nav2).id = sc.bearings[src].id;
  }
  sc.radios = { nav1, nav2, com1: { active: 120.9, standby: 121.5 }, com2: { active: 118.3, standby: 132.45 } };
  return sc;
}
export const state = sc => ({ pitch: 0, roll: 0, ias: 100, alt: 3000, vsi: 0, heading: sc.heading, course: 0, headingBug: 0, cdiSource: "GPS", cdiValid: false, brg1: sc.brg1, brg2: sc.brg2, bearings: sc.bearings, radios: sc.radios, failed: {} });

// Pointers read from the display: cyan stroked shapes around the rose (the ring excluded), grouped by the direction
// they lie along; for each, the head end (where the outline spreads sideways, the arrowhead) and the number of lines.
function readPointers(d, cx, cy, r) {
  const shapes = observeShapes(d.svg).filter(s => s.shown && colorName(s.stroke) === "cyan" && Math.hypot(s.cx - cx, s.cy - cy) < r * 1.2 && Math.max(s.w, s.h) > r * 0.15);
  const pts = shapes.flatMap(s => pathPoints(d.svg, s.el, 96).map(p => ({ ...p, rot: Math.round(deg(s.rotate)) })))
    .map(p => ({ ...p, dx: p.x - cx, dy: p.y - cy })).map(p => ({ ...p, rad: Math.hypot(p.dx, p.dy) }));
  // The ring: points at a nearly constant radius. Pointer points reach from the inner area out past it.
  const groups = new Map();
  for (const p of pts) { const k = p.rot; (groups.get(k) ?? groups.set(k, []).get(k)).push(p); }
  const out = [];
  for (const [, g] of groups) {
    const radii = g.map(p => p.rad), spreadR = Math.max(...radii) - Math.min(...radii);
    if (spreadR < r * 0.3) continue; // a ring or a small mark
    // Principal axis.
    let sxx = 0, syy = 0, sxy = 0; for (const p of g) { sxx += p.dx * p.dx; syy += p.dy * p.dy; sxy += p.dx * p.dy; }
    const th = 0.5 * Math.atan2(2 * sxy, sxx - syy); let ux = Math.cos(th), uy = Math.sin(th);
    const proj = g.map(p => ({ a: p.dx * ux + p.dy * uy, l: -p.dx * uy + p.dy * ux }));
    const amax = Math.max(...proj.map(q => Math.abs(q.a)));
    const spread = sign => { const end = proj.filter(q => sign * q.a > amax * 0.6).map(q => q.l); return end.length ? Math.max(...end) - Math.min(...end) : 0; };
    if (spread(-1) > spread(1)) { ux = -ux; uy = -uy; proj.forEach(q => { q.a = -q.a; q.l = -q.l; }); }
    // Lines: along the pointer in six stretches, the tight clusters of lateral offsets in each (a straight stroke
    // along the pointer keeps one offset; an arrowhead's slanted strokes spread out and count as none). A pointer's
    // line count is the most found in any stretch, so a double-line section anywhere counts as double.
    let lines = 0;
    for (let k = 0; k < 6; k++) {
      const lat = proj.filter(q => Math.abs(q.a) >= amax * k / 6 && Math.abs(q.a) < amax * (k + 1) / 6).map(q => q.l).sort((x, y) => x - y);
      const clusters = []; let cur = [];
      for (const v of lat) { if (cur.length && v - cur.at(-1) > r * 0.006) { clusters.push(cur); cur = []; } cur.push(v); }
      if (cur.length) clusters.push(cur);
      lines = Math.max(lines, clusters.filter(c => c.length >= 3 && c.at(-1) - c[0] < r * 0.015).length);
    }
    out.push({ angle: deg(Math.atan2(ux, -uy) * 180 / Math.PI), lines, n: g.length });
  }
  return out;
}

const angleDiff = (a, b) => Math.abs(((a - b + 540) % 360) - 180);

export function check(texts, sc, page, profile, R, _sel, d) {
  const rose = readRose(texts, sc.heading);
  if (!rose.fit) { R.fail("BRG-PTR", `rose not found for heading ${sc.heading}`, "rose"); return; }
  const { cx, cy, r } = rose.fit;
  const ptrs = readPointers(d, cx, cy, r);
  const W = d.svg.getBoundingClientRect().width;
  const want = [];
  for (const [n, src] of [[1, sc.brg1], [2, sc.brg2]]) {
    // The window: below the rose's center, outside its labels' circle, on its pointer's side.
    const side = t => (n === 1 ? t.cx < cx - r * 0.1 : t.cx > cx + r * 0.1) && t.cy > cy + r * 0.3 && Math.hypot(t.cx - cx, t.cy - cy) > r * 1.05 && Math.abs(t.cx - cx) < W * 0.4;
    const win = texts.filter(side);
    const b = sc.bearings[src];
    if (src === "OFF") {
      R.check("BRG-OFF", !win.some(t => /^(NAV[12]|GPS|ADF|NO DATA)$/.test(t.text)), `BRG${n} off, but its window shows ${win.map(t => t.text).filter(t => /NAV|GPS|ADF|DATA/.test(t))}`, `win${n}`);
      continue;
    }
    if (src === sc.ilsOn) { want.push({ n, none: true, why: "BRG-ILS" }); continue; }
    if (!b) {
      R.check("BRG-NODATA", win.some(t => t.text === "NO DATA"), `BRG${n} (${src}) has nothing to point at, and its window does not say NO DATA (${win.map(t => t.text)})`, `win${n}`);
      want.push({ n, none: true, why: "BRG-NODATA" });
      continue;
    }
    R.check("BRG-WIN", win.some(t => t.text === src), `BRG${n} window does not show its source ${src} (${win.map(t => t.text)})`, `src${n}`);
    R.check("BRG-WIN", win.some(t => t.text === b.id), `BRG${n} window does not show ${b.id}`, `id${n}`);
    const dist = win.map(t => nm(t.text)).find(Boolean);
    R.check("BRG-WIN", dist && Math.abs(dist.value - b.distance) <= (dist.decimals ? 10 ** -dist.decimals : 1) / 2 + 1e-9, `BRG${n} distance ${dist?.value ?? "missing"}, expected ${b.distance}NM`, `dis${n}`);
    want.push({ n, angle: deg(b.bearing - sc.heading), bearing: b.bearing });
  }
  for (const w of want.filter(w => !w.none)) {
    const p = ptrs.find(p => angleDiff(p.angle, w.angle) < 3);
    if (R.check("BRG-PTR", p, `BRG${w.n} to bearing ${w.bearing} (heading ${sc.heading}): no pointer head at ${w.angle.toFixed(1)}° on the rose (pointers at ${ptrs.map(p => p.angle.toFixed(1))})`, `ptr${w.n}`))
      R.check("BRG-LINES", w.n === 1 ? p.lines === 1 : p.lines >= 2, `BRG${w.n} pointer has ${p.lines} line(s), expected ${w.n === 1 ? "one" : "two or more"}`, `ptr${w.n}`);
  }
  const live = want.filter(w => !w.none).length;
  for (const w of want.filter(w => w.none)) R.check(w.why, ptrs.length <= live, `BRG${w.n} should have no pointer, but ${ptrs.length} pointers show for ${live} with data`, `ptr${w.n}`);
}
void VOR;
