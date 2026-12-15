// Independent browser checks: the rendered attitude indicator and VSI against verification/oracles/attitude-vsi,
// whose every expected value comes from a Garmin Pilot's Guide or FAA handbook page (see its README).
// The displays are a black box: only the README's public API (constructors, set(), Afcs) and the rendered SVG.
// Elements are found by what they look like (color, shape, text, position relative to the aircraft symbol),
// and measured with getBBox, getTotalLength/getPointAtLength and getScreenCTM in the root SVG's user units.
import { GlassPfd, Afcs } from "../../dist/glass-pfd.js";
import { NxiPfd } from "../../dist/nxi/index.js";
import * as O from "../../verification/oracles/attitude-vsi/oracle.mjs";

const V = await (await fetch(new URL("../../verification/vectors/attitude-vsi.json", import.meta.url))).json();
const num = v => (typeof v === "string" ? Number(v) : v);
const DISPLAYS = { classic: GlassPfd, nxi: NxiPfd };
const LEVEL = { pitch: 0, roll: 0, vsi: 0, ias: 100, alt: 3000, heading: 90, failed: {} };

export function check(value, message) {
  if (!value) throw new Error(message);
}
// Collects every mismatch in a case, so one bad vector does not hide the others.
function report() {
  const errs = [];
  return {
    fail: m => errs.push(m),
    done() { if (errs.length) throw new Error(errs.length + " mismatch(es): " + errs.join(" | ")); },
  };
}
const f1 = n => (Number.isFinite(n) ? Math.round(n * 100) / 100 : String(n));

async function open(mount, profile) {
  const pfd = new DISPLAYS[profile](mount, { startup: 0 });
  pfd.set(LEVEL);
  await document.fonts.ready;
  pfd.set({});
  return pfd;
}

// ---- Geometry, in root SVG user units ----
const toRoot = (svg, el) => {
  const m = el.getScreenCTM(), r = svg.getScreenCTM().inverse();
  return (x, y) => new DOMPoint(x, y).matrixTransform(m).matrixTransform(r);
};
function shown(el) {
  if (!el || !el.isConnected) return false;
  for (let n = el; n && n.nodeType === 1; n = n.parentNode) {
    const s = getComputedStyle(n);
    if (s.display === "none" || s.visibility === "hidden" || parseFloat(s.opacity) === 0) return false;
  }
  return true;
}
function rgb(c) {
  const m = /rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?\)/.exec(c || "");
  return m && (m[4] === undefined || +m[4] > 0) ? [+m[1], +m[2], +m[3]] : null;
}
const isWhite = c => c && c[0] > 220 && c[1] > 220 && c[2] > 220;
const isYellow = c => c && c[0] > 200 && c[1] > 150 && c[2] < 110;
const isRed = c => c && c[0] > 200 && c[1] < 90 && c[2] < 90;
const fillOf = e => rgb(getComputedStyle(e).fill);
const strokeOf = e => rgb(getComputedStyle(e).stroke);
const geoms = svg => [...svg.querySelectorAll("*")].filter(e => e instanceof SVGGeometryElement);
function center(svg, el) {
  const b = el.getBBox(), f = toRoot(svg, el);
  return f(b.x + b.width / 2, b.y + b.height / 2);
}
function sample(svg, el) {
  let L;
  try { L = el.getTotalLength(); } catch { return []; }
  if (!(L > 0)) return [];
  const step = Math.max(0.5, L / 3000), f = toRoot(svg, el), pts = [];
  for (let t = 0; t < L; t += step) { const p = el.getPointAtLength(t); pts.push(f(p.x, p.y)); }
  const p = el.getPointAtLength(L);
  pts.push(f(p.x, p.y));
  return pts;
}
function box(pts) {
  const xs = pts.map(p => p.x), ys = pts.map(p => p.y);
  const b = { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
  return { ...b, w: b.x1 - b.x0, h: b.y1 - b.y0, cx: (b.x0 + b.x1) / 2, cy: (b.y0 + b.y1) / 2 };
}
const isLevel = r => r.dy <= 0.01 * r.len + 0.05;
const closed = pts => pts.length > 2 && Math.hypot(pts[0].x - pts.at(-1).x, pts[0].y - pts.at(-1).y) < 1;
// Straight runs along a sampled outline, split at moves between subpaths and at bends.
function runs(pts) {
  if (pts.length < 2) return [];
  const d = pts.slice(1).map((p, i) => Math.hypot(p.x - pts[i].x, p.y - pts[i].y));
  const med = [...d].sort((a, b) => a - b)[d.length >> 1] || 1, jump = Math.max(3 * med, 1.5);
  const off = (a, b, p) => { const L = Math.hypot(b.x - a.x, b.y - a.y); return L < 1e-6 ? 0 : Math.abs((b.x - a.x) * (a.y - p.y) - (a.x - p.x) * (b.y - a.y)) / L; };
  // Constant time per point: the new point against the chord so far, and the middle point against the new chord.
  const straight = c => c.length < 3 || (off(c[0], c.at(-2), c.at(-1)) < 0.3 && off(c[0], c.at(-1), c[c.length >> 1]) < 0.3);
  const out = [];
  let cur = [pts[0]];
  const flush = () => {
    if (cur.length < 2) return;
    const a = cur[0], b = cur.at(-1), len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len > 0.5) out.push({ a, b, len, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2, dy: Math.abs(b.y - a.y), dx: b.x - a.x });
  };
  for (let i = 1; i < pts.length; i++) {
    const p = pts[i];
    if (d[i - 1] > jump) { flush(); cur = [p]; continue; }
    cur.push(p);
    if (!straight(cur)) { cur.pop(); flush(); cur = [cur.at(-1), p]; }
  }
  flush();
  return out;
}
function shapeKind(pts) {
  // Apex up (a pointer), apex down (the inverted zero triangle) or a bar, from the widths at its top and bottom.
  const b = box(pts), spread = sel => { const xs = pts.filter(sel).map(p => p.x); return xs.length ? Math.max(...xs) - Math.min(...xs) : 0; };
  const top = spread(p => p.y < b.y0 + 1), bottom = spread(p => p.y > b.y1 - 1);
  // Up to 0.45: the guide's letter-shaped chevrons have a flat apex about a third of their width (Figure 2-41).
  if (top < 0.45 * b.w && bottom > 0.7 * b.w) return "up";
  if (bottom < 0.45 * b.w && top > 0.7 * b.w) return "down";
  if (top > 0.6 * b.w && bottom > 0.6 * b.w && b.w > 1.5 * b.h) return "bar";
  return "other";
}

// ---- Attitude: the aircraft symbol's point, the labeled pitch scale ----
// IFH 6-20: the point of the yellow chevron represents the nose. Its two halves are the wide yellow shapes.
function apex(svg) {
  const parts = geoms(svg).filter(e => isYellow(fillOf(e)) && shown(e)).map(e => sample(svg, e)).filter(p => p.length && box(p).w > 60);
  check(parts.length, "no aircraft symbol (wide yellow shapes) found");
  const all = parts.flat(), b = box(all);
  const top = all.filter(p => p.y < b.y0 + 0.5).sort((p, q) => Math.abs(p.x - b.cx) - Math.abs(q.x - b.cx))[0];
  return { x: top.x, y: top.y };
}
// Left and right labels of the same value, level and symmetric about the symbol (at wings level).
function labelPairs(svg, a) {
  const texts = [...svg.querySelectorAll("text")];
  const cs = texts.map((t, i) => ({ t, i, v: t.textContent.trim() })).filter(o => /^\d+$/.test(o.v) && +o.v > 0 && +o.v % 10 === 0 && shown(o.t))
    .map(o => ({ ...o, v: +o.v, c: center(svg, o.t) })).filter(o => Math.abs(o.c.x - a.x) < 150);
  const pairs = [];
  for (const L of cs) {
    if (L.c.x >= a.x) continue;
    const R = cs.find(o => o.c.x > a.x && o.v === L.v && Math.abs(o.c.y - L.c.y) < 1.5 && Math.abs((o.c.x + L.c.x) / 2 - a.x) < 3);
    if (R) pairs.push({ mag: L.v, y: (L.c.y + R.c.y) / 2, li: L.i, ri: R.i, w: R.c.x - L.c.x, text: String(L.v) });
  }
  return pairs;
}
// Unsigned labels get their sign from the scale's shape: magnitudes fall toward the horizon and rise past it.
function signPairs(pairs) {
  const s = [...pairs].sort((p, q) => q.y - p.y), m = s.map(p => p.mag), n = s.length;
  check(n >= 2, "fewer than two labeled pitch marks: " + m.join(","));
  const k = m.indexOf(Math.min(...m));
  let neg;
  if (k + 1 < n && m[k + 1] === m[k]) neg = i => i <= k;
  else if (k === n - 1) neg = () => true;
  else if (k === 0) neg = () => false;
  else throw new Error("cannot sign pitch labels " + m.join(","));
  return s.map((p, i) => ({ ...p, deg: neg(i) ? -p.mag : p.mag }));
}
function whiteOpenRuns(svg, near, pred) {
  const out = [];
  for (const e of geoms(svg)) {
    if (!isWhite(strokeOf(e)) || !shown(e)) continue;
    const c = center(svg, e);
    if (!near(c)) continue;
    const pts = sample(svg, e);
    if (closed(pts)) continue;
    for (const r of runs(pts)) if (pred(r)) out.push(r);
  }
  return out;
}
// The pitch scale at the current state. Labeled majors are placed at their marks; the minor marks between two
// adjacent majors get their nominal angles by order, so nothing assumes equal spacing (the NXi scale is not
// linear). An interval whose minor count differs from the guide's is reported, not assigned.
function pitchScale(svg, profile) {
  const a = apex(svg);
  const pairs = signPairs(labelPairs(svg, a));
  const level = whiteOpenRuns(svg, c => Math.abs(c.x - a.x) < 200, r => isLevel(r) && r.len >= 4 && Math.abs(r.mx - a.x) < 3);
  const majors = pairs.map(p => {
    const mark = level.filter(r => r.len >= 0.5 * p.w && r.len <= p.w).sort((r, q) => Math.abs(r.my - p.y) - Math.abs(q.my - p.y))[0];
    check(mark && Math.abs(mark.my - p.y) < 6, "no major pitch mark beside label " + p.deg);
    return { ...p, labelY: p.y, y: mark.my, len: mark.len };
  }).sort((p, q) => p.deg - q.deg);
  const majorLen = Math.max(...majors.map(m => m.len));
  const minors = [];
  for (const r of level.filter(r => r.len < 0.95 * Math.min(...majors.map(m => m.len))).sort((p, q) => q.len - p.len))
    if (!minors.some(m => Math.abs(m.y - r.my) < 0.5) && !majors.some(m => Math.abs(m.y - r.my) < 0.5)) minors.push({ y: r.my, len: r.len });
  const want = O.expectedPitchMarks(profile), marks = majors.map(m => ({ deg: m.deg, y: m.y, major: true })), mismatches = [];
  for (let i = 0; i + 1 < majors.length; i++) {
    const lo = majors[i], hi = majors[i + 1];
    if (!(hi.deg - lo.deg === O.MAJOR_EVERY || (lo.deg === -O.MAJOR_EVERY && hi.deg === O.MAJOR_EVERY))) { mismatches.push(`no label between ${lo.deg} and ${hi.deg}`); continue; }
    const inside = minors.filter(m => m.y < lo.y - 0.5 && m.y > hi.y + 0.5).sort((p, q) => q.y - p.y);
    const nominal = want.filter(d => d > lo.deg && d < hi.deg);
    if (inside.length !== nominal.length) mismatches.push(`${inside.length} minor marks between ${lo.deg} and ${hi.deg}, want ${nominal.length}${nominal.length ? " (" + nominal.join(", ") + ")" : ""}`);
    else inside.forEach((m, k) => marks.push({ deg: nominal[k], y: m.y, major: false }));
  }
  // The horizon line is the scale's zero (Nav III p.52): a long level line across the symbol, between -10 and +10.
  const m10 = majors.find(m => m.deg === -10), p10 = majors.find(m => m.deg === 10);
  if (m10 && p10) {
    const yAt = r => r.a.y + (r.b.y - r.a.y) * (a.x - r.a.x) / (r.b.x - r.a.x);
    const hz = whiteOpenRuns(svg, () => true, r => isLevel(r) && r.len > 2 * majorLen && Math.min(r.a.x, r.b.x) < a.x && Math.max(r.a.x, r.b.x) > a.x && yAt(r) < m10.y && yAt(r) > p10.y)
      .sort((p, q) => Math.abs(yAt(p) - (m10.y + p10.y) / 2) - Math.abs(yAt(q) - (m10.y + p10.y) / 2))[0];
    if (hz) marks.push({ deg: 0, y: yAt(hz), major: true, horizon: true });
  }
  marks.sort((p, q) => p.deg - q.deg);
  // Units per degree near a mark, from its neighbours: only to express a measured offset in degrees.
  const perDegAt = m => {
    const k = marks.indexOf(m), n = [marks[k - 1], marks[k + 1]].filter(Boolean);
    return Math.max(...n.map(q => Math.abs(q.y - m.y) / Math.abs(q.deg - m.deg)));
  };
  return { a, majors, minors, marks, mismatches, perDegAt, majorLen };
}

// ---- Roll scale: radial ticks, their center, the zero index, pointer and slip bar ----
function lineFit(rs) {
  let a = 0, b = 0, c = 0, d = 0, e = 0;
  for (const r of rs) {
    const nx = -(r.b.y - r.a.y) / r.len, ny = (r.b.x - r.a.x) / r.len, k = nx * r.a.x + ny * r.a.y;
    a += nx * nx; b += nx * ny; c += ny * ny; d += nx * k; e += ny * k;
  }
  const det = a * c - b * b;
  return { x: (c * d - b * e) / det, y: (a * e - b * d) / det };
}
const distToLine = (r, p) => Math.abs((r.b.x - r.a.x) * (r.a.y - p.y) - (r.a.x - p.x) * (r.b.y - r.a.y)) / r.len;
const clockAngle = (c, p) => Math.atan2(p.x - c.x, c.y - p.y) * 180 / Math.PI; // clockwise from up
// Short white runs on lines through the center. Without `ring` (radii from the wings-level ticks) only the upper
// half is searched; with it, the whole ring, so a turned scale's ticks below the center's height count too.
function radialRuns(svg, a, c, ring) {
  const d = r => Math.hypot(r.mx - c.x, r.my - c.y);
  return whiteOpenRuns(svg, q => Math.hypot(q.x - c.x, q.y - c.y) < (ring ? ring[1] + 60 : 400) && (ring || q.y < a.y + 20),
    r => r.len >= 4 && r.len <= 40 && distToLine(r, c) < 1.5 && (ring ? d(r) > ring[0] && d(r) < ring[1] : d(r) > 50 && r.my < c.y - 30));
}
function ticksAbout(svg, a, c, ring) {
  const ticks = [];
  for (const r of radialRuns(svg, a, c, ring)) {
    const ang = clockAngle(c, { x: r.mx, y: r.my }), rad = Math.hypot(r.mx - c.x, r.my - c.y), t = ticks.find(t => Math.abs(O.angleDiff(t.ang, ang)) < 1);
    if (t) { t.len = Math.max(t.len, r.len); t.rad = rad; } else ticks.push({ ang, len: r.len, rad });
  }
  return ticks.sort((p, q) => p.ang - q.ang);
}
// Small closed white-filled shapes around the scale center: zero index, roll pointer, slip/skid bar.
function marksAbout(svg, c) {
  const marks = [];
  for (const e of geoms(svg)) {
    if (!isWhite(fillOf(e)) || !shown(e)) continue;
    const pts = sample(svg, e);
    if (!closed(pts)) continue;
    // Position: the mean of points spaced evenly along the outline, which turns with the shape (a box center does not).
    const b = box(pts), ring = pts.slice(0, -1), m = { x: ring.reduce((t, p) => t + p.x, 0) / ring.length, y: ring.reduce((t, p) => t + p.y, 0) / ring.length };
    const rad = Math.hypot(m.x - c.x, m.y - c.y);
    if (b.w > 40 || b.h > 40 || b.w < 3 || rad < 50 || rad > 400 || m.y > c.y + 50) continue;
    marks.push({ kind: shapeKind(pts), b, rad, ang: clockAngle(c, m) });
  }
  return marks;
}
const sameMark = (marks, ref, anyKind = false) => marks.filter(m => (anyKind || m.kind === ref.kind) && Math.abs(m.rad - ref.rad) < 3).sort((p, q) => Math.abs(p.rad - ref.rad) - Math.abs(q.rad - ref.rad))[0] ?? null;
function rollScale(svg, a) {
  // Center: where the tick lines meet. Ladder marks are level at wings level, so only slanted runs are fitted.
  const cand = whiteOpenRuns(svg, c => Math.abs(c.x - a.x) < 300 && c.y < a.y,
    r => r.len >= 4 && r.len <= 40 && r.my < a.y - 50 && r.dy / r.len > 0.34);
  check(cand.length >= 4, "too few roll scale tick candidates: " + cand.length);
  let best = null;
  for (let i = 0; i < cand.length; i++) for (let j = i + 1; j < cand.length; j++) {
    const p = lineFit([cand[i], cand[j]]);
    if (!Number.isFinite(p.x) || p.y < a.y - 100 || Math.abs(p.x - a.x) > 100) continue;
    const n = cand.filter(r => distToLine(r, p) < 1.5).length;
    if (!best || n > best.n) best = { p, n };
  }
  check(best && best.n >= 4, "no common center for the roll scale ticks");
  const c = lineFit(cand.filter(r => distToLine(r, best.p) < 1.5));
  const marks = marksAbout(svg, c);
  const zero = marks.filter(m => m.kind === "down" && Math.abs(m.ang) <= O.TOL.rollDeg.value);
  const ptr = marks.filter(m => m.kind === "up" && Math.abs(m.ang) <= O.TOL.rollDeg.value);
  const bar = ptr.length === 1 ? marks.filter(m => m.kind === "bar" && m.b.y0 > ptr[0].b.y1 - 1 && m.b.y0 < ptr[0].b.y1 + 15) : [];
  return { c, ticks: ticksAbout(svg, a, c), zero, ptr, bar };
}

// ---- Declutter probes: OAT and the barometric setting are on the removal list (Nav III p.79, NXi p.70) ----
function declutterProbe(svg) {
  const texts = [...svg.querySelectorAll("text")];
  const any = re => texts.filter(t => re.test(t.textContent.trim())).some(shown);
  return { oat: any(/^OAT$/), baro: any(/^\d{2}\.\d{2}\s?IN$/) };
}

// ---- Red X: red strokes slanting both ways, spanning a point ----
function redX(svg, point, color = isRed) {
  const rs = [];
  for (const e of geoms(svg)) {
    if (!color(strokeOf(e)) || !shown(e)) continue;
    for (const r of runs(sample(svg, e))) if (r.len > 40 && r.dy / r.len > 0.3 && Math.abs(r.dx) > 1) rs.push(r);
  }
  const slope = r => Math.sign((r.b.y - r.a.y) * (r.b.x - r.a.x));
  const up = rs.filter(r => slope(r) > 0), down = rs.filter(r => slope(r) < 0);
  if (!up.length || !down.length) return null;
  const b = box(rs.flatMap(r => [r.a, r.b]));
  return point.x > b.x0 && point.x < b.x1 && point.y > b.y0 && point.y < b.y1 ? b : null;
}

// ---- VSI: the labeled column, its ticks, the pointer and its digits ----
function vsiColumn(svg) {
  const ts = [...svg.querySelectorAll("text")].filter(t => /^[12]$/.test(t.textContent.trim()) && shown(t)).map(t => ({ v: t.textContent.trim(), c: center(svg, t) }));
  const groups = [];
  for (const t of ts) { const g = groups.find(g => Math.abs(g[0].c.x - t.c.x) < 8); if (g) g.push(t); else groups.push([t]); }
  const col = groups.filter(g => g.sort((p, q) => p.c.y - q.c.y).map(t => t.v).join("") === "2112");
  check(col.length === 1, "VSI scale labels 2, 1, 1, 2 not found as one column (found " + col.length + ")");
  const g = col[0], x = g.reduce((s, t) => s + t.c.x, 0) / 4;
  return { x, top2: g[0].c.y, up1: g[1].c.y, dn1: g[2].c.y, bot2: g[3].c.y, zero: (g[1].c.y + g[2].c.y) / 2, k: (g[2].c.y - g[1].c.y) / 2 };
}
function vsiTicks(svg, col) {
  const rs = whiteOpenRuns(svg, c => Math.abs(c.x - col.x) < 60 && c.y > col.top2 - 40 && c.y < col.bot2 + 40,
    r => isLevel(r) && r.len >= 4 && r.len <= 30 && r.mx > col.x - 45 && r.mx < col.x - 3 && r.my > col.top2 - 15 && r.my < col.bot2 + 15);
  const ticks = [];
  for (const r of rs.sort((p, q) => q.len - p.len)) if (!ticks.some(t => Math.abs(t.y - r.my) < 0.5)) ticks.push({ y: r.my, len: r.len });
  return ticks.sort((p, q) => p.y - q.y);
}
function vsiPointer(svg, col) {
  const found = [];
  for (const e of geoms(svg)) {
    if (!shown(e) || !fillOf(e)) continue;
    const c = center(svg, e);
    if (Math.abs(c.x - col.x) > 80 || c.y < col.top2 - 60 || c.y > col.bot2 + 60) continue;
    const pts = sample(svg, e);
    if (!closed(pts)) continue;
    const b = box(pts);
    if (b.w >= 30 && b.w <= 90 && b.h >= 10 && b.h <= 40 && b.x0 > col.x - 45 && b.x0 < col.x - 5) found.push({ b, pts });
  }
  if (!found.length) return null;
  const p = found.sort((p, q) => q.b.w - p.b.w)[0], tip = p.pts.filter(q => q.x < p.b.x0 + 0.5);
  return { b: p.b, tipY: tip.reduce((s, q) => s + q.y, 0) / tip.length };
}
function vsiReadout(svg, ptr) {
  if (!ptr) return "";
  return [...svg.querySelectorAll("text")].filter(t => {
    if (!shown(t) || !t.textContent.trim()) return false;
    const c = center(svg, t);
    return c.x > ptr.b.x0 - 1 && c.x < ptr.b.x1 + 1 && c.y > ptr.b.y0 - 1 && c.y < ptr.b.y1 + 1;
  }).map(t => t.textContent.trim()).join("");
}
const readNumber = s => Number(s.replace(/−/g, "-").replace(/[^\d.-]/g, ""));

const PROFILES = ["classic", "nxi"];
const cases = {};
const add = (name, fn) => { for (const p of PROFILES) cases[`${p}: ${name}`] = mount => fn(mount, p); };

// ATT-PITCH-READ (Nav III p.52, NXi p.48, IFH 6-20, PHAK 8-18)
add("pitch reading at the aircraft symbol equals pitch", async (mount, profile) => {
  const pfd = await open(mount, profile), r = report();
  try {
    for (const p of V.attitude.pitchReading[profile]) {
      pfd.set({ ...LEVEL, pitch: p });
      try {
        const s = pitchScale(pfd.svg, profile), m = s.marks.find(m => m.deg === p);
        if (!m) { r.fail(`pitch ${p}: no ${p} deg mark found (${s.mismatches.join("; ") || "no interval mismatch"})`); continue; }
        const off = (s.a.y - m.y) / s.perDegAt(m);
        if (Math.abs(off) > O.TOL.pitchDeg.value) r.fail(`pitch ${p}: the ${p} deg mark is ${f1(off)} deg ${off > 0 ? "below" : "above"} the symbol`);
      } catch (e) { r.fail(`pitch ${p}: ${e.message}`); }
    }
    r.done();
  } finally { pfd.destroy(); }
});

// ATT-PITCH-SCALE (Nav III p.52, NXi p.48)
add("pitch scale marks: majors every 10 deg to the label limit, minors per the guide, nothing else", async (mount, profile) => {
  const pfd = await open(mount, profile), r = report();
  try {
    const seen = new Set(), problems = new Set(), max = O.PROFILES[profile].pitchLabelMax;
    for (const p of V.attitude.pitchMarkStates) {
      pfd.set({ ...LEVEL, pitch: p });
      let s;
      try { s = pitchScale(pfd.svg, profile); } catch (e) { problems.add(`pitch ${p}: ${e.message}`); continue; }
      for (const m of s.majors) seen.add(m.deg);
      for (const m of s.mismatches) problems.add(m);
    }
    const want = O.expectedPitchMarks(profile).filter(d => d % O.MAJOR_EVERY === 0);
    const missing = want.filter(d => !seen.has(d)), extra = [...seen].filter(d => Math.abs(d) > max).sort((a, b) => a - b);
    if (missing.length) r.fail("labeled majors never shown: " + missing.join(", "));
    if (extra.length) r.fail(`labels beyond ${max} deg: ` + extra.join(", "));
    for (const m of problems) r.fail(m);
    r.done();
  } finally { pfd.destroy(); }
});

// ATT-ROLL-SENSE (PHAK 8-18, Nav III Figure 2-7, IFH Figure 6-32)
add("bank rotates the horizon counterclockwise for right bank, about the symbol, the short way round", async (mount, profile) => {
  const pfd = await open(mount, profile), r = report();
  try {
    for (const v of V.attitude.horizonRotation) {
      pfd.set({ ...LEVEL, pitch: v.pitch });
      let s;
      try { s = pitchScale(pfd.svg, profile); } catch (e) { r.fail(`pitch ${v.pitch}: ${e.message}`); continue; }
      const texts0 = [...pfd.svg.querySelectorAll("text")];
      const pairs = s.majors.filter(m => Math.abs(m.deg) <= 20).map(m => {
        const cl = center(pfd.svg, texts0[m.li]), cr = center(pfd.svg, texts0[m.ri]);
        return { ...m, d0: s.a.y - (cl.y + cr.y) / 2, k: s.perDegAt(s.marks.find(q => q.deg === m.deg)) };
      });
      pfd.set({ ...LEVEL, pitch: v.pitch, roll: v.roll });
      const texts = [...pfd.svg.querySelectorAll("text")], a = apex(pfd.svg);
      const want = O.horizonScreenAngle(v.roll), th = want * Math.PI / 180, u = { x: Math.sin(th), y: -Math.cos(th) };
      for (const m of pairs) {
        const L = texts[m.li], R = texts[m.ri];
        if (!L || !R || L.textContent.trim() !== m.text || R.textContent.trim() !== m.text) { r.fail(`roll ${v.roll}: label ${m.deg} not found again`); continue; }
        const cl = center(pfd.svg, L), cr = center(pfd.svg, R);
        const ang = Math.atan2(cr.y - cl.y, cr.x - cl.x) * 180 / Math.PI;
        if (Math.abs(O.angleDiff(ang, want)) > O.TOL.rollDeg.value) r.fail(`pitch ${v.pitch} roll ${v.roll}: label ${m.deg} pair at ${f1(ang)} deg, want ${want}`);
        // Rotation about the symbol keeps each label pair's distance from it across the horizon.
        const d = (((cl.x + cr.x) / 2 - a.x) * u.x + ((cl.y + cr.y) / 2 - a.y) * u.y);
        const err = (d - m.d0) / m.k;
        if (Math.abs(err) > O.TOL.pitchDeg.value) r.fail(`pitch ${v.pitch} roll ${v.roll}: label ${m.deg} pair ${f1(err)} deg off its wings-level distance from the symbol`);
      }
    }
    r.done();
  } finally { pfd.destroy(); }
});

// ATT-ROLL-SCALE (Nav III p.52, NXi p.48, IFH 6-20)
add("roll scale ticks at 10, 20, 30, 45 and 60 each side, majors longer, zero an inverted triangle", async (mount, profile) => {
  const pfd = await open(mount, profile), r = report();
  try {
    const a = apex(pfd.svg), rs = rollScale(pfd.svg, a), want = O.expectedRollTicks();
    const missing = want.filter(w => !rs.ticks.some(t => Math.abs(O.angleDiff(t.ang, w)) <= O.TOL.rollDeg.value));
    const extra = rs.ticks.filter(t => !want.some(w => Math.abs(O.angleDiff(t.ang, w)) <= O.TOL.rollDeg.value)).map(t => f1(t.ang));
    if (missing.length) r.fail("missing ticks at " + missing.join(", "));
    if (extra.length) r.fail("extra ticks at " + extra.join(", "));
    const len = list => rs.ticks.filter(t => list.some(w => Math.abs(Math.abs(t.ang) - w) <= O.TOL.rollDeg.value)).map(t => t.len);
    const maj = len(O.ROLL_TICKS.major), min = len(O.ROLL_TICKS.minor);
    if (maj.length && min.length && !(Math.min(...maj) > 1.2 * Math.max(...min))) r.fail(`major ticks (${maj.map(f1)}) not longer than minor (${min.map(f1)})`);
    if (rs.zero.length !== 1) r.fail(`want one inverted triangle at 0 deg, found ${rs.zero.length}`);
    r.done();
  } finally { pfd.destroy(); }
});

// ATT-ROLL-POINTER, ATT-SLIP (Nav III p.52 Figures 2-6 and 2-7, NXi p.48, IFH Figure 6-32)
add("roll pointer stays at the top, the scale and its zero turn with the horizon, slip bar under the pointer", async (mount, profile) => {
  const pfd = await open(mount, profile), r = report();
  try {
    const a = apex(pfd.svg), rs = rollScale(pfd.svg, a);
    check(rs.ptr.length === 1 && rs.zero.length === 1 && rs.bar.length === 1, `want one pointer, one zero index and one slip bar, found ${rs.ptr.length}, ${rs.zero.length}, ${rs.bar.length}`);
    const [zero0, ptr0, bar0] = [rs.zero[0], rs.ptr[0], rs.bar[0]];
    if (Math.abs(bar0.b.cx - ptr0.b.cx) > O.TOL.units.value) r.fail(`wings level: slip bar ${f1(bar0.b.cx - ptr0.b.cx)} off the pointer`);
    for (const v of V.attitude.rollScale) {
      pfd.set({ ...LEVEL, roll: v.roll });
      const marks = marksAbout(pfd.svg, rs.c), z = sameMark(marks, zero0, true), p = sameMark(marks, ptr0), s = sameMark(marks, bar0);
      if (!z || !p || !s) { r.fail(`roll ${v.roll}: ${z ? "" : "zero index "}${p ? "" : "pointer "}${s ? "" : "slip bar "}not found among ${marks.map(m => m.kind + "@" + f1(m.rad) + "/" + f1(m.ang)).join(" ")} (want r ${f1(zero0.rad)}, ${f1(ptr0.rad)}, ${f1(bar0.rad)})`); continue; }
      if (Math.abs(O.angleDiff(z.ang, v.angle)) > O.TOL.rollDeg.value) r.fail(`roll ${v.roll}: scale zero at ${f1(z.ang)} deg, want ${v.angle}`);
      if (Math.hypot(p.b.cx - ptr0.b.cx, p.b.cy - ptr0.b.cy) > O.TOL.units.value) r.fail(`roll ${v.roll}: roll pointer moved`);
      if (Math.abs(s.b.cx - p.b.cx) > O.TOL.units.value || s.b.y0 < p.b.y1 - 1) r.fail(`roll ${v.roll}: slip bar not under the pointer`);
      const ring = [Math.min(...rs.ticks.map(t => t.rad)) - 10, Math.max(...rs.ticks.map(t => t.rad)) + 10];
      const now = ticksAbout(pfd.svg, a, rs.c, ring);
      const off = O.expectedRollTicks().filter(w => !now.some(t => Math.abs(O.angleDiff(t.ang, w + v.angle)) <= O.TOL.rollDeg.value));
      if (off.length) r.fail(`roll ${v.roll}: scale ticks ${off.join(", ")} not turned by ${v.angle}`);
    }
    r.done();
  } finally { pfd.destroy(); }
});

// ATT-DECLUTTER (Nav III p.79, NXi p.70), ATT-DECLUTTER-RESTORE (IFH 7-56), no protection on failure (IFH 7-56)
for (const basis of ["garmin", "ifh-restore", "ifh-fail"]) {
  const title = { garmin: "unusual attitude declutter at +30, -20 and 65 deg bank", "ifh-restore": "declutter restores below 25 up, above 15 down, below 60 bank (IFH)", "ifh-fail": "no declutter without valid attitude" }[basis];
  add(title, async (mount, profile) => {
    const pfd = await open(mount, profile), r = report();
    try {
      const base = declutterProbe(pfd.svg);
      check(base.oat && base.baro, `level flight: OAT ${base.oat ? "" : "not "}shown, baro ${base.baro ? "" : "not "}shown`);
      for (const v of V.attitude.declutter.filter(v => v.basis === basis)) {
        pfd.set({ ...LEVEL });
        for (const [p, b] of v.seq) pfd.set({ pitch: num(p), roll: num(b), failed: v.failed ?? {} });
        const got = declutterProbe(pfd.svg), want = v.expect;
        if (got.oat === want || got.baro === want) r.fail(`${JSON.stringify(v.seq)}${v.failed ? " failed" : ""}: want ${want ? "decluttered" : "normal"}, OAT ${got.oat ? "shown" : "hidden"}, baro ${got.baro ? "shown" : "hidden"}`);
      }
      r.done();
    } finally { pfd.destroy(); }
  });
}

// ATT-CHEVRONS (Nav III p.79 Figure 2-41, NXi p.70 Figure 2-37, IFH 7-56)
add("red chevrons start at 50 deg up and 30 deg down and point to the horizon", async (mount, profile) => {
  const pfd = await open(mount, profile), r = report();
  try {
    for (const [pitch, sign] of [[V.attitude.chevrons.noseUpPitch, 1], [V.attitude.chevrons.noseDownPitch, -1]]) {
      pfd.set({ ...LEVEL, pitch });
      const s = pitchScale(pfd.svg, profile), start = sign > 0 ? O.CHEVRONS.up : O.CHEVRONS.down;
      const mark = s.marks.find(m => m.deg === start);
      if (!mark) { r.fail(`pitch ${pitch}: no ${start} deg mark to measure against`); continue; }
      const side = y => Math.sign(s.majors.reduce((b, m) => (Math.abs(m.y - y) < Math.abs(b.y - y) ? m : b)).deg);
      const chev = geoms(pfd.svg).filter(e => isRed(fillOf(e)) && shown(e)).map(e => sample(pfd.svg, e)).filter(p => closed(p) && Math.abs(box(p).cx - s.a.x) < 150)
        .map(pts => ({ pts, b: box(pts) })).filter(c => side(c.b.cy) === sign);
      if (!chev.length) { r.fail(`pitch ${pitch}: no red chevrons on the ${sign > 0 ? "nose up" : "nose down"} side`); continue; }
      // Degrees from the start mark toward the horizon, for each chevron's edge nearest the horizon.
      const toward = chev.map(c => (sign > 0 ? c.b.y1 - mark.y : mark.y - c.b.y0) / s.perDegAt(mark));
      const first = Math.max(...toward);
      if (Math.abs(first) > O.TOL.chevronDeg.value) r.fail(`pitch ${pitch}: nearest chevron starts ${f1(Math.abs(first))} deg ${first > 0 ? "inside" : "beyond"} ${start}`);
      const dir = sign > 0 ? "down" : "up";
      const bad = chev.filter(c => shapeKind(c.pts) !== dir).length;
      if (bad) r.fail(`pitch ${pitch}: ${bad} of ${chev.length} chevrons do not point ${dir}, toward the horizon`);
    }
    r.done();
  } finally { pfd.destroy(); }
});

// ATT-SKY-GROUND (IFH 7-55)
add("some sky and some ground stay visible at extreme pitch (IFH)", async (mount, profile) => {
  const pfd = await open(mount, profile), r = report();
  try {
    const a = apex(pfd.svg), vb = pfd.svg.viewBox.baseVal;
    check(vb && vb.width, "root SVG has no viewBox");
    const view = { x0: vb.x, y0: vb.y, x1: vb.x + vb.width, y1: vb.y + vb.height };
    const big = () => geoms(pfd.svg).filter(shown).map(e => ({ e, fill: getComputedStyle(e).fill, b: box(sample(pfd.svg, e)) })).filter(o => o.b.w > 500);
    const level = big(), sky = level.find(o => Math.abs(o.b.y1 - a.y) < 3 && o.b.y0 < a.y - 50), ground = level.find(o => Math.abs(o.b.y0 - a.y) < 3 && o.b.y1 > a.y + 50);
    check(sky && ground && sky.fill !== ground.fill, "sky and ground shapes not found at level flight");
    // Height in view of the shapes painted with the sky's and the ground's fill.
    const inView = fill => Math.max(0, ...big().filter(o => o.fill === fill && Math.min(o.b.x1, view.x1) > Math.max(o.b.x0, view.x0)).map(o => Math.min(o.b.y1, view.y1) - Math.max(o.b.y0, view.y0)));
    for (const p of V.attitude.skyGround) {
      pfd.set({ ...LEVEL, pitch: p });
      const hs = inView(sky.fill), hg = inView(ground.fill);
      if (!(hs > 1 && hg > 1)) r.fail(`pitch ${p}: sky ${f1(hs)} and ground ${f1(hg)} units high in view`);
    }
    r.done();
  } finally { pfd.destroy(); }
});

// ATT-FAIL (Nav III Figure 1-13, NXi Table 1-1, IFH 7-56 and Figure 7-73)
add("attitude failure: red X, no sky, no pitch scale, no slip bar, level roll scale", async (mount, profile) => {
  const pfd = await open(mount, profile), r = report();
  try {
    const a = apex(pfd.svg), rs = rollScale(pfd.svg, a);
    check(rs.zero.length === 1 && rs.bar.length === 1, "zero index or slip bar not found at level flight");
    const sky = geoms(pfd.svg).filter(shown).map(e => ({ fill: getComputedStyle(e).fill, b: box(sample(pfd.svg, e)) })).find(o => o.b.w > 500 && Math.abs(o.b.y1 - a.y) < 3 && o.b.y0 < a.y - 50);
    check(sky, "sky not found at level flight");
    for (const v of V.attitude.failure) {
      pfd.set({ ...LEVEL, pitch: num(v.pitch), roll: num(v.roll), failed: v.failed ?? {} });
      const tag = JSON.stringify(v), svg = pfd.svg;
      let sym;
      try { sym = apex(svg); } catch { r.fail(`${tag}: aircraft symbol gone`); continue; }
      const xb = redX(svg, sym);
      if (!xb) r.fail(`${tag}: no red X over the attitude indicator`);
      else {
        const nums = [...svg.querySelectorAll("text")].filter(t => /^\d+$/.test(t.textContent.trim()) && +t.textContent % 10 === 0 && +t.textContent > 0 && shown(t))
          .filter(t => { const c = center(svg, t); return c.x > xb.x0 && c.x < xb.x1 && c.y > xb.y0 && c.y < xb.y1 && Math.abs(c.x - sym.x) < 150; });
        if (nums.length) r.fail(`${tag}: pitch labels still shown (${nums.map(t => t.textContent.trim()).join(",")})`);
      }
      if (geoms(svg).some(e => shown(e) && getComputedStyle(e).fill === sky.fill && box(sample(svg, e)).w > 500)) r.fail(`${tag}: sky still shown`);
      const marks = marksAbout(svg, rs.c), z = sameMark(marks, rs.zero[0], true), bar = sameMark(marks, rs.bar[0]);
      if (bar) r.fail(`${tag}: slip/skid bar still shown`);
      if (!z) r.fail(`${tag}: roll scale zero gone`);
      else if (Math.abs(z.ang) > O.TOL.rollDeg.value) r.fail(`${tag}: roll scale not level (zero at ${f1(z.ang)} deg)`);
      const text = O.PROFILES[profile].attitudeFailText;
      if (text && ![...svg.querySelectorAll("text")].some(t => t.textContent.replace(/\s+/g, " ").trim() === text && shown(t))) r.fail(`${tag}: no ${text}`);
    }
    r.done();
  } finally { pfd.destroy(); }
});

// VSI-SCALE, VSI-POINTER (Nav III p.55, NXi p.51, IFH Figure 6-31)
add("VSI scale 1 and 2 thousand fpm with 500 fpm ticks; pointer indicates the rate, climb up", async (mount, profile) => {
  const pfd = await open(mount, profile), r = report();
  try {
    const col = vsiColumn(pfd.svg), ticks = vsiTicks(pfd.svg, col), want = O.vsiTicks();
    const tol = O.TOL.vsiFpm.value / 1000 * col.k;
    if (ticks.length !== want.length) r.fail(`want ${want.length} ticks, found ${ticks.length} at ${ticks.map(t => f1(t.y)).join(",")}`);
    const tickY = {};
    ticks.forEach((t, i) => { if (i < want.length) tickY[want[i]] = t; });
    for (const [v, y] of [[2000, col.top2], [1000, col.up1], [-1000, col.dn1], [-2000, col.bot2]]) {
      if (!tickY[v] || Math.abs(tickY[v].y - y) > tol) r.fail(`no major tick beside the ${v} label`);
    }
    const maj = want.filter(O.isVsiMajor).map(v => tickY[v]?.len ?? 0), min = want.filter(v => !O.isVsiMajor(v)).map(v => tickY[v]?.len ?? Infinity);
    if (!(Math.min(...maj) > Math.max(...min))) r.fail(`major ticks (${maj.map(f1)}) not longer than minor (${min.map(f1)})`);
    for (const v of V.vsi.pointer) {
      pfd.set({ ...LEVEL, vsi: v });
      const p = vsiPointer(pfd.svg, col), target = v === 0 ? col.zero : tickY[v]?.y;
      if (!p) { r.fail(`vsi ${v}: no pointer`); continue; }
      if (target === undefined || Math.abs(p.tipY - target) > tol) r.fail(`vsi ${v}: pointer at ${f1(p.tipY)}, scale mark at ${f1(target)}`);
    }
    r.done();
  } finally { pfd.destroy(); }
});

add("VSI pointer stays at the edge of the tape beyond 2000 fpm", async (mount, profile) => {
  const pfd = await open(mount, profile), r = report();
  try {
    const col = vsiColumn(pfd.svg), tol = O.TOL.vsiFpm.value / 1000 * col.k, edge = {};
    for (const v of [2000, -2000]) { pfd.set({ ...LEVEL, vsi: v }); edge[v] = vsiPointer(pfd.svg, col)?.tipY; }
    const seen = {};
    for (const v of V.vsi.peg) {
      pfd.set({ ...LEVEL, vsi: v });
      const p = vsiPointer(pfd.svg, col), lim = O.vsiPointerTarget(v);
      if (!p) { r.fail(`vsi ${v}: no pointer`); continue; }
      if (Math.sign(v) > 0 ? p.tipY > edge[lim] + tol : p.tipY < edge[lim] - tol) r.fail(`vsi ${v}: pointer at ${f1(p.tipY)}, inside the ${lim} mark at ${f1(edge[lim])}`);
      const k = Math.sign(v);
      if (seen[k] !== undefined && Math.abs(seen[k] - p.tipY) > O.TOL.units.value) r.fail(`vsi ${v}: pointer at ${f1(p.tipY)} moved from ${f1(seen[k])} past the edge`);
      seen[k] ??= p.tipY;
    }
    r.done();
  } finally { pfd.destroy(); }
});

// VSI-READOUT (Nav III p.55, NXi p.51, IFH Figure 6-31)
add("VSI digits only above 100 fpm, the rate with its sign", async (mount, profile) => {
  const pfd = await open(mount, profile), r = report();
  try {
    const col = vsiColumn(pfd.svg);
    for (const v of V.vsi.readout) {
      const vsi = num(v.vsi);
      pfd.set({ ...LEVEL, vsi });
      const p = vsiPointer(pfd.svg, col), text = vsiReadout(pfd.svg, p), has = /\d/.test(text);
      if (has !== O.vsiReadoutShown(vsi)) r.fail(`vsi ${v.vsi}: digits ${has ? `"${text}" shown` : "absent"}, want ${O.vsiReadoutShown(vsi) ? "shown" : "none"}`);
      const want = O.vsiReadoutValue(vsi);
      if (want !== null && has && readNumber(text) !== want) r.fail(`vsi ${v.vsi}: reads "${text}", want ${want}`);
    }
    r.done();
  } finally { pfd.destroy(); }
});

// VSI-FAIL (Nav III Figure 1-13, NXi Table 1-1, IFH Figure 7-74)
add("VSI failure: red X, no pointer, no digits", async (mount, profile) => {
  const pfd = await open(mount, profile), r = report();
  try {
    const col = vsiColumn(pfd.svg);
    for (const v of V.vsi.failure) {
      pfd.set({ ...LEVEL, vsi: num(v.vsi), failed: v.failed ?? {} });
      const tag = JSON.stringify(v);
      const at = { x: col.x - 10, y: col.zero };
      if (!redX(pfd.svg, at)) r.fail(`${tag}: no red X over the VSI${redX(pfd.svg, at, isYellow) ? " (the X is amber)" : ""}`);
      const p = vsiPointer(pfd.svg, col);
      if (p) r.fail(`${tag}: pointer still shown${vsiReadout(pfd.svg, p) ? " with digits" : ""}`);
    }
    r.done();
  } finally { pfd.destroy(); }
});

// VSI-BUG (Nav III p.448, NXi p.348 Figure 7-8)
add("VS mode: reference to the nearest 100 fpm above the VSI and a bug at it", async (mount, profile) => {
  const r = report();
  for (const v of V.vsi.vsBug) {
    const pfd = await open(mount, profile);
    try {
      const col = vsiColumn(pfd.svg), tol = O.TOL.vsiFpm.value / 1000 * col.k;
      const inCol = () => geoms(pfd.svg).filter(e => shown(e)).map(e => box(sample(pfd.svg, e))).filter(b => b.w > 0 && b.cx > col.x - 50 && b.cx < col.x + 10 && b.cy > col.top2 - 20 && b.cy < col.bot2 + 20);
      const sig = b => [b.x0, b.y0, b.x1, b.y1].map(n => Math.round(n)).join(",");
      const want = O.vsReference(v.vsi);
      if (want !== v.reference) r.fail(`vector ${v.vsi}: reference ${v.reference} disagrees with the oracle's ${want}`);
      pfd.set({ ...LEVEL, vsi: want });
      const target = vsiPointer(pfd.svg, col)?.tipY;
      // README: the host passes Afcs output to the PFD. `failed` is included: Afcs.update throws without it.
      const st = { ...LEVEL, vsi: v.vsi, selectedAlt: v.vsi > 0 ? 9000 : 0 };
      pfd.set(st);
      const before = new Set(inCol().map(sig));
      const afcs = new Afcs({ pft: 0 });
      afcs.update(st, 0);
      afcs.press("VS", 10);
      const out = afcs.update(st, 20);
      pfd.set({ ...st, fd: out.fd, afcs: out.display });
      const label = String(Math.abs(want));
      const above = [...pfd.svg.querySelectorAll("text")].some(t => {
        if (!shown(t) || !t.textContent.includes(label)) return false;
        const c = center(pfd.svg, t);
        return Math.abs(c.x - col.x) < 60 && c.y < col.top2 - 5;
      });
      if (!above) r.fail(`vsi ${v.vsi}: reference ${want} not shown above the VSI`);
      const added = inCol().filter(b => !before.has(sig(b)));
      if (!added.some(b => target !== undefined && Math.abs(b.cy - target) <= tol)) r.fail(`vsi ${v.vsi}: no bug at the ${want} fpm position (${f1(target)}); new shapes at ${added.map(b => f1(b.cy)).join(",") || "none"}`);
    } finally { pfd.destroy(); }
  }
  r.done();
});

export { cases };

export async function verify(root) {
  const results = [];
  for (const [test, fn] of Object.entries(cases)) {
    const mount = document.createElement("div");
    mount.style.cssText = "width: 1024px; height: 768px";
    root.replaceChildren(mount);
    try {
      await fn(mount);
      results.push({ test });
    } catch (error) {
      results.push({ test, error: error.stack ?? String(error) });
    }
  }
  return results;
}
