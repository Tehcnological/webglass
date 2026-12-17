// Semantic contract: the PFD's airspeed and altitude tapes, the compass rose and its readouts, and their failure
// flags, the same on both profiles. What a pilot reads, computed from the scenario alone.
//
// Sources (sha256 in verification/sources.json):
//   Nav III 190-00498-08 Rev. A: p.50 airspeed indicator (labels every 10 kt, from 20 kt, 60 kt in view, IAS in the
//     pointer, trend vector to the 6 s airspeed, TAS below); p.53 altimeter (600 ft in view, labels every 100 ft,
//     selected altitude above, trend vector to the 6 s altitude); pp.57-58 HSI (rose turns with heading, heading in
//     the box at the top, HDG and CRS/DTK readouts); Figure 1-13 (p.17) failure flags (AIRSPEED FAIL, ALTITUDE FAIL,
//     yellow HDG; the baro setting stays under a failed altimeter).
//   NXi 190-02177-00 Rev. A: pp.46-47 airspeed, p.50 altimeter, p.53 HSI, Table 1-1 (p.12) failure flags.

import { wrap360 } from "../model.mjs";
import { colorName, level, boxAround } from "../read.mjs";
import { observeShapes, observeTexts, pathPoints } from "../observe.mjs";
import { rng } from "../scenario.mjs";

export const assertions = [
  { id: "ASI-SCALE", evidence: "independent", text: "Airspeed labels every 10 kt on a linear tape, higher speeds up, none below 20 kt, about 60 kt in view", source: "Nav III p.50; NXi p.46" },
  { id: "ASI-READ", evidence: "independent", text: "The pointer reads the indicated airspeed, and the tape behind it is at the same speed", source: "Nav III p.50; NXi p.46" },
  { id: "ASI-TREND", evidence: "independent", text: "A magenta trend vector from the pointer to the 6 s airspeed, absent when the trend is zero", source: "Nav III p.50; NXi p.47" },
  { id: "ASI-TAS", evidence: "independent", text: "True airspeed in knots below the tape", source: "Nav III p.50" },
  { id: "ALT-SCALE", evidence: "independent", text: "Altitude labels every 100 ft on a linear tape, higher altitudes up, about 600 ft in view", source: "Nav III p.53; NXi p.50" },
  { id: "ALT-READ", evidence: "independent", text: "The pointer reads the altitude (the last digits roll in 20 ft steps), and the tape behind it is at the same altitude", source: "Nav III p.53 (minor ticks 20 ft); NXi p.50" },
  { id: "ALT-TREND", evidence: "independent", text: "A magenta trend vector from the pointer to the 6 s altitude, absent when the trend is zero", source: "Nav III p.53; NXi p.50" },
  { id: "ALT-SEL", evidence: "independent", text: "The selected altitude shows in its box above the tape", source: "Nav III p.53; NXi p.50" },
  { id: "ALT-BARO", evidence: "independent", text: "The barometric setting shows below the tape in inches", source: "Nav III Figure 1-13 (29.92IN), p.54" },
  { id: "HSI-ROSE", evidence: "independent", text: "The rose's labels (N, 3, 6, E, ... 33) sit at their headings, turned so the current heading is at the top, each label turned with the rose", source: "Nav III pp.57-58; NXi p.53; IFH ch.6 (HSI)" },
  { id: "HSI-HDG", evidence: "independent", text: "The current heading shows as three digits in the box at the top of the rose", source: "Nav III pp.57-58; NXi p.53" },
  { id: "HSI-BUG", evidence: "independent", text: "The selected heading shows as HDG and three digits", source: "Nav III Figure 1-13 (HDG 360°), p.58" },
  { id: "HSI-CRS", evidence: "independent", text: "The selected course shows as three digits, labeled DTK on GPS and CRS on a NAV source", source: "Nav III Figure 1-13 (DTK 191°), pp.58-59" },
  { id: "HSI-SRC", evidence: "independent", text: "The navigation source shows on the HSI: GPS in magenta, VOR1/LOC1 in green", source: "Nav III pp.58-59; NXi pp.54-55" },
  { id: "HSI-CDI-DOTS", evidence: "independent", text: "The CDI's four deviation dots lie on a line through the rose's center, square to the course, two each side, evenly spaced", source: "Nav III pp.57-58, Figure 2-14; IFH ch.6 (HSI)" },
  { id: "HSI-CDI-DEV", evidence: "independent", text: "The deviation bar sits the deviation's number of dots from the center, toward the course (right of center when the course is to the right)", source: "Nav III pp.57-58; IFH ch.6 (HSI: the bar shows where the course lies)" },
  { id: "HSI-CRS-PTR", evidence: "independent", text: "The course pointer's head points to the selected course on the rose, in the source's color (magenta GPS, green VOR/LOC)", source: "Nav III pp.57-59; IFH ch.6" },
  { id: "HSI-CDI-INVALID", evidence: "requirement", text: "With the deviation invalid, no deviation bar", source: "README (CDI removed when invalid); Nav III p.62 shows no bar with no signal" },
  { id: "FAIL-ASI", evidence: "independent", text: "Failed airspeed: no airspeed values and a red X over the tape (Classic: with AIRSPEED FAIL; NXi: the X alone); values return on recovery", source: "Nav III Figure 1-13; NXi Table 1-1 (p.12)" },
  { id: "FAIL-ASI-TAS", evidence: "requirement", text: "Failed airspeed: no true airspeed value either", source: "README (a failed airspeed blanks TAS); TAS is computed from the failed air data" },
  { id: "FAIL-ALT", evidence: "independent", text: "Failed altitude: no altitude values and a red X over the tape (Classic: with ALTITUDE FAIL; NXi: the X alone), the baro setting stays; values return on recovery", source: "Nav III Figure 1-13; NXi Table 1-1 (p.12)" },
  { id: "FAIL-HDG", evidence: "independent", text: "Failed heading: Classic a yellow HDG flag over the rose, no rose labels (graduations only) and the course pointer unturned, straight up; NXi a red X over the heading box; no heading value in the box, also while the heading keeps changing; the HDG and CRS readouts and the other instruments still update; the rose returns, turned to the latest heading, on recovery", source: "Nav III Figure 1-13; IFH FAA-H-8083-15B Figure 7-73 (p.7-58); NXi Table 1-1 (p.12)" },
  { id: "FAIL-ISOLATE", evidence: "independent", text: "A failure removes only its own instrument's values: the others still read correctly", source: "Nav III Figure 1-13 (each flag names its LRU)" },
];

export const FINDINGS = [
  { id: "SEM-P3", assertion: "HSI-SRC", field: "source", profiles: ["classic", "nxi"], accept: true, text: "The course pointer can be drawn over the navigation source label (GPS, VOR1), hiding most of it" },
];

// ---- Reading the PFD ----

const num = s => (/^-?\d+$/.test(s) ? +s : null);
// Join runs drawn next to each other on one line (a thousands digit beside its hundreds, rolling digits), from
// the leftmost run of each composite rightward.
export function joinAdjacent(items) {
  const out = [];
  const sorted = [...items].sort((a, b) => a.x - b.x);
  const used = new Set();
  for (const a of sorted) {
    if (used.has(a)) continue;
    let cur = { ...a, parts: [a] };
    used.add(a);
    for (;;) {
      const tol = h => Math.min(h, cur.h);
      const next = sorted.find(b => !used.has(b) && Math.abs(b.cy - cur.cy) < tol(b.h) * 0.3 && b.x >= cur.x + cur.w - tol(b.h) * 0.25 && b.x <= cur.x + cur.w + tol(b.h) * 0.45 && colorName(b.color) === colorName(cur.color));
      if (!next) break;
      used.add(next);
      cur = { ...cur, text: cur.text + next.text, w: next.x + next.w - cur.x, parts: [...cur.parts, next] };
    }
    out.push(cur);
  }
  return out;
}

const median = xs => { const s = [...xs].sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };
function fitLine(items) {
  const xs = items.map(l => num(l.text)), ys = items.map(l => l.cy);
  const n = xs.length, mx = xs.reduce((a, b) => a + b) / n, my = ys.reduce((a, b) => a + b) / n;
  const b = xs.reduce((s, x, i) => s + (x - mx) * (ys[i] - my), 0) / xs.reduce((s, x) => s + (x - mx) ** 2, 0);
  const a = my - b * mx;
  return { a, b, res: xs.map((x, i) => Math.abs(a + b * x - ys[i])) };
}
// Theil-Sen: the median of pairwise slopes, robust to a stray number in the column; labels within 2 px of that line
// are the tape's, refitted by least squares.
function robustFit(items) {
  const xs = items.map(l => num(l.text)), ys = items.map(l => l.cy), slopes = [];
  for (let i = 0; i < xs.length; i++) for (let j = i + 1; j < xs.length; j++) if (xs[i] !== xs[j]) slopes.push((ys[j] - ys[i]) / (xs[j] - xs[i]));
  if (!slopes.length) return { items, f: null };
  const b = median(slopes), a = median(xs.map((x, i) => ys[i] - b * x));
  const keep = items.filter((_, i) => Math.abs(a + b * xs[i] - ys[i]) <= 2.5);
  return keep.length >= 2 ? { items: keep, f: fitLine(keep) } : { items, f: fitLine(items) };
}

// A tape: the column of upright numeric labels that are multiples of `step` in a region, of the column's usual
// size, with a least-squares fit y = a + b * value; a label off the line by more than 2 px (another number drawn in
// the column, such as a readout) is dropped, one at a time. Returns null if fewer than three labels line up.
export function readTape(texts, { step, region, span }) {
  const labels = joinAdjacent(texts.filter(t => Math.abs(t.rotate) < 1 && region(t))).filter(t => num(t.text) !== null && num(t.text) % step === 0);
  // Labels line up on their left edges, right edges or centers: take the biggest such column.
  const cols = [];
  for (const edge of [l => l.x, l => l.x + l.w, l => l.cx]) for (const l of labels) { const c = cols.find(c => c.edge === edge && Math.abs(c.at - edge(l)) < 8); if (c) c.items.push(l); else cols.push({ edge, at: edge(l), items: [l] }); }
  cols.sort((a, b) => b.items.length - a.items.length);
  let items = cols[0]?.items ?? [];
  // Labels' size: their leading digit's (a label may be drawn with smaller trailing digits, or in one size).
  const h = median(items.map(i => i.parts[0].h));
  items = items.filter(i => Math.abs(i.parts[0].h - h) <= h * 0.12);
  // The guides give the span in view (60 kt, 600 ft): a label farther than that from the others is not the tape's.
  const mv = median(items.map(i => num(i.text)));
  items = items.filter(i => Math.abs(num(i.text) - mv) <= span);
  if (items.length < 2) return null;
  let f;
  ({ items, f } = robustFit(items));
  if (!f) return null;
  const { a, b } = f, xs = items.map(l => num(l.text));
  return { items, values: xs.sort((p, q) => p - q), a, b, resid: Math.max(...f.res), valueAt: y => (y - a) / b, yAt: v => a + b * v, x: Math.min(...items.map(i => i.x)), right: median(items.map(i => i.x + i.w)), labelH: h };
}

// A rolling readout: the digits level with the tallest digit run near the tape, left to right. If the rightmost
// digit position holds digits stacked vertically (a drum), its value at the readout's center line is interpolated
// between the drum values straddling the line, and the value is lead * drumMod + drum.
export function readRolling(texts, { near, drumStep, drumMod, mid, shapes = [] }) {
  const digits = texts.filter(t => /^-?\d+$/.test(t.text) && Math.abs(t.rotate) < 1 && near(t));
  if (!digits.length) return null;
  const maxH = Math.max(...digits.map(t => t.h));
  const rowCount = t => digits.filter(u => Math.abs(u.cy - t.cy) < t.h * 0.35 && u.h >= maxH * 0.9).length;
  // The readout: of the tallest digit runs, the row with the most of them; between equals, the one nearest the
  // tape's middle, where the pointer is.
  const tall = digits.filter(t => t.h >= maxH * 0.99).sort((a, b) => rowCount(b) - rowCount(a) || Math.abs(a.cy - mid) - Math.abs(b.cy - mid))[0];
  // The pointer: the black box around the readout; its middle is the line the readout reads at.
  const box = shapes.filter(sh => sh.shown && colorName(sh.fill) === "black" && sh.x <= tall.cx && sh.x + sh.w >= tall.cx && sh.y <= tall.cy && sh.y + sh.h >= tall.cy && sh.h > tall.h * 1.05 && sh.h < tall.h * 3 && sh.w > tall.w * 1.2)
    .sort((a, b) => a.w * a.h - b.w * b.h)[0];
  // A box whose middle is far from the digits is some other black shape around them, not the pointer.
  const center = box && Math.abs(box.cy - tall.cy) < tall.h * 0.3 ? box.cy : tall.cy;
  // Leading digits mid-roll (displaced from the line) cannot be read as one value: report the reading as rolling.
  const rolling = Math.abs(tall.cy - center) > tall.h * 0.2;
  const around = digits.filter(t => Math.abs(t.cy - center) < tall.h * 1.3 && t.x > tall.x - tall.h * 2 && t.x < tall.x + tall.h * 4);
  const groups = [];
  for (const t of around.sort((a, b) => a.x - b.x)) { const g = groups.find(g => Math.abs(g.x - t.x) < tall.h * 0.25); if (g) g.items.push(t); else groups.push({ x: t.x, items: [t] }); }
  const last = groups.at(-1);
  const stacked = last.items.length > 1 || Math.abs(last.items[0].cy - center) > tall.h * 0.25;
  const rowOf = gs => gs.map(g => g.items.filter(t => Math.abs(t.cy - center) < tall.h * 0.35).sort((a, b) => a.x - b.x).map(t => t.text).join("")).join("");
  if (!stacked) { const s = rowOf(groups); return /^-?\d+$/.test(s) ? { value: +s, center, rolling } : null; }
  const lead = rowOf(groups.slice(0, -1));
  const drum = last.items.sort((a, b) => a.cy - b.cy);
  const vals = [];
  // With no leading digits (or only a minus), the drum shows magnitudes: below its zero, values are negative.
  const magnitude = lead === "" || lead === "-" || /^-?0$/.test(lead);
  let passedZero = lead === "-";
  for (const [i, d] of drum.entries()) {
    let v = +d.text;
    if (magnitude) { if (passedZero) v = -v; if (+d.text === 0) passedZero = true; }
    else if (i) { while (v > vals[i - 1] - drumStep / 2) v -= drumMod; while (v < vals[i - 1] - drumStep * 1.5) v += drumMod; }
    vals.push(v);
  }
  let dv;
  const below = drum.findIndex(d => d.cy >= center);
  if (below === 0) dv = vals[0]; else if (below < 0) dv = vals.at(-1);
  else { const [u, l] = [drum[below - 1], drum[below]]; dv = vals[below - 1] + (center - u.cy) / (l.cy - u.cy) * (vals[below] - vals[below - 1]); }
  if (magnitude) return { value: dv, center, rolling };
  dv = ((dv % drumMod) + drumMod) % drumMod; // the drum's value modulo its range; the lead digits carry the rest
  const leadV = lead === "" || lead === "-" ? 0 : +lead;
  if (!Number.isFinite(leadV)) return null;
  const sign = lead.startsWith("-") ? -1 : 1;
  // At the drum's wrap point the leading digits roll too, and which hundred (or ten) they show is the display's
  // convention: within one drum step of the wrap, the value a hundred (or ten) lower is an equally valid reading.
  const value = leadV * drumMod + sign * dv;
  const alternates = dv > drumMod - drumStep ? [value - drumMod] : dv < drumStep ? [value + drumMod] : [];
  return { value, alternates, center, lead: leadV, drum: dv, rolling };
}

const ROSE = { N: 0, 3: 30, 6: 60, E: 90, 12: 120, 15: 150, S: 180, 21: 210, 24: 240, W: 270, 30: 300, 33: 330 };
// The rose: its labels, and a least-squares fit of center and radius given the heading; residual and rotation errors.
export function readRose(texts, heading) {
  // Rose labels are turned with the rose: a run of a label's text not turned to within 10° of its place is not one.
  const labels = texts.filter(t => t.text in ROSE && Math.abs(rotErr(t, heading)) < 10);
  // Keep one run per label text (the rose's): the one whose rotation best fits a turned rose.
  let pick = Object.keys(ROSE).map(k => labels.filter(l => l.text === k).sort((a, b) => Math.abs(rotErr(a, heading)) - Math.abs(rotErr(b, heading)))[0]).filter(Boolean);
  if (pick.length < 4) return { labels: pick, fit: null };
  let fit = fitRose(pick, heading);
  // A label text drawn elsewhere (a "3" on another instrument) can be picked: drop the worst while it is far off.
  while (pick.length > 6 && fit.resid > fit.r * 0.06) { pick = pick.filter(l => l !== fit.worst); fit = fitRose(pick, heading); }
  return { labels: pick, fit, rotErr: Math.max(...pick.map(l => Math.abs(rotErr(l, heading)))) };
}
function fitRose(pick, heading) {
  // p.x = cx + r sin(th), p.y = cy - r cos(th): linear in (cx, cy, r).
  const A = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], B = [0, 0, 0];
  const add = (row, v) => { for (let i = 0; i < 3; i++) { for (let j = 0; j < 3; j++) A[i][j] += row[i] * row[j]; B[i] += row[i] * v; } };
  for (const l of pick) { const th = (ROSE[l.text] - heading) * Math.PI / 180; add([1, 0, Math.sin(th)], l.cx); add([0, 1, -Math.cos(th)], l.cy); }
  const [cx, cy, r] = solve3(A, B);
  const off = pick.map(l => { const th = (ROSE[l.text] - heading) * Math.PI / 180; return Math.hypot(cx + r * Math.sin(th) - l.cx, cy - r * Math.cos(th) - l.cy); });
  const resid = Math.max(...off);
  return { cx, cy, r, resid, worst: pick[off.indexOf(resid)] };
}
function rotErr(l, heading) { return ((l.rotate - (ROSE[l.text] - heading)) % 360 + 540) % 360 - 180; }
function solve3(A, b) {
  const m = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < 3; c++) {
    const p = m.slice(c).reduce((best, r, i) => (Math.abs(r[c]) > Math.abs(m[best][c]) ? c + i : best), c);
    [m[c], m[p]] = [m[p], m[c]];
    for (let r = 0; r < 3; r++) if (r !== c) { const f = m[r][c] / m[c][c]; for (let k = c; k < 4; k++) m[r][k] -= f * m[c][k]; }
  }
  return m.map((r, i) => r[3] / r[i]);
}

const deg3 = d => String(Math.round(wrap360(d)) % 360 || 360).padStart(3, "0") + "°";
const degMatch = (text, want) => { const m = /^(\d{3})°$/.exec(text); if (!m) return false; const d = Math.abs(((+m[1] - want + 540) % 360) - 180); return d <= 0.51; };

// ---- Scenarios ----

export function scenario(seed) {
  const r = rng(seed);
  const pick = r.pick;
  // From 25 kt: at the 20 kt floor only two labels are in view (a separate case would be needed to read that end).
  const ias = +pick([r.between(25, 200), r.between(40, 160), 25.4, 63.5, 119.6, 99.4, r.between(150, 200)]).toFixed(1);
  const alt = Math.round(pick([r.between(-800, 25000), r.between(0, 12000), 4570, 9990, -40, 0, 18000]));
  const heading = +pick([r.between(0, 360), 359.7, 0.3, 90, 180, 270, r.between(0, 360)]).toFixed(1) % 360;
  return {
    seed,
    ias, alt, heading,
    iasTrend: +pick([0, 0, r.between(-15, 15), 4, -7]).toFixed(1),
    altTrend: Math.round(pick([0, r.between(-250, 250), 150, -90])),
    tas: Math.round(Math.max(0, ias * r.between(1, 1.25))),
    selectedAlt: pick([null, Math.round(r.between(0, 20000) / 100) * 100, alt + 300, alt - 500]),
    baro: +pick([29.92, r.between(28.6, 30.9), 30.01, 28.86]).toFixed(2),
    headingBug: Math.round(r.between(0, 359)),
    course: Math.round(r.between(0, 359)),
    cdiSource: pick(["GPS", "NAV1"]),
    cdiDots: +pick([0, r.between(-2.2, 2.2), r.between(-1, 1), 2, -1.5]).toFixed(2),
    cdiValid: r.chance(0.85),
    failure: pick(["airspeed", "altitude", "heading"]),
    recover: { ias: +r.between(40, 180).toFixed(1), alt: Math.round(r.between(0, 15000)), heading: +r.between(0, 359).toFixed(1) },
  };
}

export function state(sc) {
  return {
    pitch: 0, roll: 0, vsi: 0, ias: sc.ias, iasTrend: sc.iasTrend, tas: sc.tas, alt: sc.alt, altTrend: sc.altTrend, selectedAlt: sc.selectedAlt, baro: sc.baro,
    heading: sc.heading, headingBug: sc.headingBug, course: sc.course, cdiSource: sc.cdiSource, cdiValid: sc.cdiValid ?? true, cdiDots: sc.cdiDots ?? 0, failed: {},
  };
}

// The failure, then recovery with new values (so a value held over from before the failure is caught).
export function walk(sc) {
  const rec = { ...sc, ...sc.recover };
  // While failed, the aircraft keeps changing: the failed instrument must stay invalid, the others must follow.
  const during = { ...sc, failed: sc.failure, ias: rec.ias, alt: rec.alt, heading: (rec.heading + 47) % 360, headingBug: (sc.headingBug + 33) % 360, course: (sc.course + 71) % 360 };
  return [
    { set: { failed: { [sc.failure]: true } }, scenario: { ...sc, failed: sc.failure }, what: `${sc.failure} failed` },
    { set: { ias: during.ias, alt: during.alt, heading: during.heading, headingBug: during.headingBug, course: during.course }, scenario: during, what: `${sc.failure} still failed, new values` },
    { set: { failed: {}, ias: rec.ias, alt: rec.alt, heading: rec.heading }, scenario: { ...rec, headingBug: during.headingBug, course: during.course }, what: `${sc.failure} recovered with new values` },
  ];
}

// ---- Checking ----

export function check(texts, sc, page, profile, R, _sel, d) {
  const W = d.svg.getBoundingClientRect().width;
  const shapes = observeShapes(d.svg);
  const failed = sc.failed;
  const left = t => t.cx < W * 0.34, right = t => t.cx > W * 0.55 && t.cx < W * 0.85;

  // Airspeed.
  const asi = readTape(texts, { step: 10, region: left, span: 60 });
  if (failed === "airspeed") {
    // The true airspeed is derived from the failed air data: it goes too (requirement: README, failed data blanked).
    R.check("FAIL-ASI-TAS", !texts.some(t => /^\d+\s*KT$/i.test(t.text) && left(t) && texts.some(u => u.text === "TAS" && level(u, t))), "airspeed failed, but a true airspeed still shows", "tas");
    R.check("FAIL-ASI", !asi, `airspeed failed, but a tape of ${asi?.values} still shows`, "tape");
    if (profile === "classic") R.check("FAIL-ASI", flag(texts, "AIRSPEED") || glyphLegend(shapes, left, 12), "airspeed failed, no AIRSPEED FAIL flag", "flag");
    R.check("FAIL-ASI", redX(shapes, left, d.svg), "airspeed failed, no red X over the tape", "x");
  } else if (R.check(failed ? "FAIL-ISOLATE" : "ASI-SCALE", asi, `no airspeed tape (ias ${sc.ias})`, "tape")) {
    R.check("ASI-SCALE", asi.b < 0 && (asi.items.length < 3 || asi.resid < 3), `airspeed tape not linear with higher speeds up (slope ${asi.b.toFixed(3)}, residual ${asi.resid.toFixed(1)} px)`, "linear");
    R.check("ASI-SCALE", asi.values.every((v, i) => !i || v - asi.values[i - 1] <= 30), `airspeed labels ${asi.values} skip more than the readout covers`, "step");
    R.check("ASI-SCALE", asi.values[0] >= 20, `airspeed label ${asi.values[0]} below 20 kt`, "floor");
    const span = Math.abs((d.svg.getBoundingClientRect().height) / asi.b);
    const ro = readRolling(texts, { near: t => left(t) && t.x < asi.right + asi.labelH * 2 && t.x + t.w > asi.x - asi.labelH * 2 && t.h > asi.labelH * 0.8, drumStep: 1, drumMod: 10, shapes, mid: (asi.yAt(asi.values[0]) + asi.yAt(asi.values.at(-1))) / 2 });
    const shownIas = Math.max(sc.ias, 20);
    if (R.check("ASI-READ", ro && ro.value !== null, `no airspeed readout (ias ${sc.ias})`, "readout")) {
      if (!ro.rolling) R.check("ASI-READ", [ro.value, ...(ro.alternates ?? [])].some(v => Math.abs(v - shownIas) <= 1.5), `airspeed readout ${ro.value.toFixed(1)}, expected ${sc.ias}`, "readout");
      R.check("ASI-READ", Math.abs(asi.valueAt(ro.center) - shownIas) <= 1.5, `airspeed tape reads ${asi.valueAt(ro.center).toFixed(1)} at the pointer, expected ${shownIas}`, "tape");
      const tv = trend(shapes, asi, ro.center, left);
      if (sc.iasTrend === 0) R.check("ASI-TREND", !tv, `airspeed trend vector shown with zero trend (to ${tv && asi.valueAt(tv.end).toFixed(1)})`, "absent");
      else if (Math.abs(sc.iasTrend) > 1.5 && R.check("ASI-TREND", tv, `no airspeed trend vector for a ${sc.iasTrend} kt trend (center ${ro.center.toFixed(0)}, magenta: ${magentaNear(shapes, left).map(m => [m.x, m.y, m.w, m.h].map(Math.round))})`, "present")) {
        const want = shownIas + sc.iasTrend, got = asi.valueAt(tv.end);
        const lo = asi.valueAt(asi.yAt(asi.values[0]) + 200), hi = asi.valueAt(asi.yAt(asi.values.at(-1)) - 200);
        if (want >= 20 && want > lo + 3 && want < hi - 3) R.check("ASI-TREND", Math.abs(got - want) <= 1.5, `airspeed trend vector ends at ${got.toFixed(1)}, expected ${want.toFixed(1)}`, "end");
      }
    }
    void span;
    const tas = texts.find(t => /^\d+\s*KT$/i.test(t.text) && left(t) && texts.some(u => u.text === "TAS" && level(u, t)));
    R.check("ASI-TAS", tas && +tas.text.replace(/\D/g, "") === sc.tas, `TAS shows ${tas?.text}, expected ${sc.tas}KT`, "tas");
  }

  // Altitude.
  const alt = readTape(texts, { step: 100, region: right, span: 600 });
  // The baro setting is under the tape (Nav III Figure 1-13): below its lowest label and within its width, or below the
  // failure X where the tape was.
  const xs = shapes.filter(s => s.shown && colorName(s.stroke ?? s.fill) === "red" && right(s) && s.w > 20 && s.h > 20);
  const xb = xs.length && { y: Math.min(...xs.map(s => s.y)), b: Math.max(...xs.map(s => s.y + s.h)), l: Math.min(...xs.map(s => s.x)), r: Math.max(...xs.map(s => s.x + s.w)) };
  const under = alt ? { top: alt.yAt(alt.values[0]), l: alt.x - alt.labelH * 2, r: alt.right + alt.labelH * 4 }
    : xb ? { top: xb.y + (xb.b - xb.y) * 0.8, l: xb.l - 40, r: xb.r + 40 } : null;
  const baro = texts.find(t => t.text.toUpperCase() === sc.baro.toFixed(2) + "IN" && right(t) && (!under || (t.cy > under.top && t.cx > under.l && t.cx < under.r)));
  R.check(failed === "altitude" ? "FAIL-ALT" : "ALT-BARO", baro, `baro setting ${sc.baro.toFixed(2)}IN not shown${failed === "altitude" ? " under the failed altimeter" : ""}`, "baro");
  if (failed === "altitude") {
    R.check("FAIL-ALT", !alt, `altitude failed, but a tape of ${alt?.values} still shows`, "tape");
    if (profile === "classic") R.check("FAIL-ALT", flag(texts, "ALTITUDE") || glyphLegend(shapes, right, 12), "altitude failed, no ALTITUDE FAIL flag", "flag");
    R.check("FAIL-ALT", redX(shapes, right, d.svg), "altitude failed, no red X over the tape", "x");
  } else if (R.check(failed ? "FAIL-ISOLATE" : "ALT-SCALE", alt, `no altitude tape (alt ${sc.alt})`, "tape")) {
    R.check("ALT-SCALE", alt.b < 0 && alt.resid < 3, `altitude tape not linear with higher altitudes up (residual ${alt.resid.toFixed(1)} px)`, "linear");
    R.check("ALT-SCALE", alt.values.every((v, i) => !i || v - alt.values[i - 1] <= 300), `altitude labels ${alt.values} skip more than the readout covers`, "step");
    const ro = readRolling(texts, { near: t => right(t) && t.x < alt.right + alt.labelH * 3 && t.x + t.w > alt.x - alt.labelH && t.h > alt.labelH * 0.8 && !alt.items.some(l => l.parts.includes(t)), drumStep: 20, drumMod: 100, shapes, mid: (alt.yAt(alt.values[0]) + alt.yAt(alt.values.at(-1))) / 2 });
    if (R.check("ALT-READ", ro && ro.value !== null, `no altitude readout (alt ${sc.alt})`, "readout")) {
      if (!ro.rolling) R.check("ALT-READ", [ro.value, ...(ro.alternates ?? [])].some(v => Math.abs(v - sc.alt) <= 10.5), `altitude readout ${ro.value.toFixed(0)}, expected ${sc.alt}`, "readout");
      R.check("ALT-READ", Math.abs(alt.valueAt(ro.center) - sc.alt) <= 15, `altitude tape reads ${alt.valueAt(ro.center).toFixed(0)} at the pointer, expected ${sc.alt}`, "tape");
      const tv = trend(shapes, alt, ro.center, right);
      if (sc.altTrend === 0) R.check("ALT-TREND", !tv, "altitude trend vector shown with zero trend", "absent");
      else if (Math.abs(sc.altTrend) > 15 && R.check("ALT-TREND", tv, `no altitude trend vector for a ${sc.altTrend} ft trend (center ${ro.center.toFixed(0)}, magenta: ${magentaNear(shapes, right).map(m => [m.x, m.y, m.w, m.h].map(Math.round))})`, "present")) {
        const want = sc.alt + sc.altTrend, got = alt.valueAt(tv.end);
        if (Math.abs(sc.altTrend) < 250) R.check("ALT-TREND", Math.abs(got - want) <= 15, `altitude trend vector ends at ${got.toFixed(0)}, expected ${want}`, "end");
      }
    }
  }
  // The guides give the selected altitude's colors only while alerting (Nav III p.75), so only its value is checked.
  // In its own box (not a tape label), the box above the tape's topmost label.
  if (sc.selectedAlt !== null && failed !== "altitude") {
    const top = alt && alt.yAt(alt.values.at(-1));
    const sel = texts.filter(t => t.text === String(sc.selectedAlt) && right(t) && !alt?.items.some(l => l.parts.includes(t))).find(t => {
      const b = boxAround(shapes, t);
      return b && (alt ? t.cy < top && b.y + b.h <= top + alt.labelH * 0.5 : true);
    });
    R.check("ALT-SEL", sel, `selected altitude ${sc.selectedAlt} not shown in a box above the tape`, "value");
  }

  // Heading.
  const rose = readRose(texts, sc.heading);
  const hdgBox = texts.filter(t => /^\d{3}°$/.test(t.text) && rose.fit && Math.abs(t.cx - rose.fit.cx) < rose.fit.r * 0.35 && t.cy < rose.fit.cy - rose.fit.r * 0.8);
  if (failed === "heading") {
    if (profile === "classic") R.check("FAIL-HDG", texts.some(t => t.text === "HDG" && colorName(t.color) === "yellow"), "heading failed, no yellow HDG flag", "flag");
    else R.check("FAIL-HDG", redX(shapes, t => t.cx > W * 0.3 && t.cx < W * 0.6 && t.w < W * 0.15, d.svg), "heading failed, no red X over the heading box", "flag");
    // Any legible reading of the heading that is not one of the labeled readouts (HDG, CRS, DTK, BRG) is the heading
    // still shown, whatever its size.
    const labeled = t => texts.some(u => /^(HDG|CRS|DTK|BRG)$/.test(u.text) && level(u, t) && u.x < t.x);
    R.check("FAIL-HDG", !texts.some(t => degMatch(t.text, sc.heading) && !labeled(t)), `heading failed, but the heading ${deg3(sc.heading)} still shows`, "value");
    // IFH Figure 7-73 (AHRS failed, the Classic G1000): the rose keeps its graduations but no labels, and the course
    // pointer stands straight up, unturned. No label may show turned for the heading, nor upright as an unturned rose.
    if (profile === "classic") {
      const stray = texts.filter(t => t.text in ROSE && (Math.abs(rotErr(t, sc.heading)) < 10 || Math.abs(rotErr(t, 0)) < 10) && !["N", "E", "S", "W"].includes(t.text) || (t.text in ROSE && ["N", "E", "S", "W"].includes(t.text) && Math.abs(t.rotate) > 1 && Math.abs(rotErr(t, sc.heading)) < 10));
      R.check("FAIL-HDG", !stray.length, `heading failed, but the rose still shows labels ${stray.map(t => t.text)}`, "labels");
      checkCdi(shapes, texts, { ...sc, heading: sc.course }, null, R, "unturned");
    }
  } else {
    if (R.check(failed ? "FAIL-ISOLATE" : "HSI-ROSE", rose.fit, `rose labels not found (${rose.labels.map(l => l.text)})`, "labels")) {
      R.check("HSI-ROSE", rose.fit.resid < rose.fit.r * 0.06 && rose.fit.r > 20, `rose labels not at their headings for heading ${sc.heading} (worst ${rose.fit.resid.toFixed(1)} px off, radius ${rose.fit.r.toFixed(0)})`, "position");
      R.check("HSI-ROSE", rose.rotErr < 4, `rose labels turned ${rose.rotErr.toFixed(1)}° from the rose for heading ${sc.heading}`, "rotation");
      R.check("HSI-HDG", hdgBox.some(t => degMatch(t.text, sc.heading)), `heading box shows ${hdgBox.map(t => t.text)}, expected ${deg3(sc.heading)}`, "value");
    }
  }
  if (failed !== "heading") checkCdi(shapes, texts, sc, rose, R);
  const nearRose = t => rose.fit && Math.hypot(t.cx - rose.fit.cx, t.cy - rose.fit.cy) < rose.fit.r * 2.2;
  const bug = texts.find(t => t.text === "HDG" && colorName(t.color) !== "yellow" && (nearRose(t) || !rose.fit));
  const bugVal = bug && texts.filter(t => level(t, bug) && t.x > bug.x).sort((a, b) => a.x - b.x)[0];
  R.check("HSI-BUG", bugVal && degMatch(bugVal.text, sc.headingBug), `HDG readout ${bugVal?.text}, expected ${deg3(sc.headingBug)}`, "value");
  const crsLabel = sc.cdiSource === "GPS" ? "DTK" : "CRS";
  const crs = texts.find(t => t.text === crsLabel && (nearRose(t) || !rose.fit));
  const crsVal = crs && texts.filter(t => level(t, crs) && t.x > crs.x).sort((a, b) => a.x - b.x)[0];
  R.check("HSI-CRS", crsVal && degMatch(crsVal.text, sc.course), `${crsLabel} readout ${crsVal?.text ?? "missing"}, expected ${deg3(sc.course)}`, "value");
  const src = sc.cdiSource === "GPS" ? { text: "GPS", color: "magenta" } : { text: /^(VOR|LOC)1$/, color: "green" };
  const isSrc = t => (typeof src.text === "string" ? t.text === src.text : src.text.test(t.text)) && colorName(t.color) === src.color && (!rose.fit || Math.hypot(t.cx - rose.fit.cx, t.cy - rose.fit.cy) < rose.fit.r);
  const covered = () => observeTexts(d.svg).some(t => t.shown && !t.legible && isSrc(t));
  R.form("HSI-SRC", texts.some(isSrc), !texts.some(isSrc) && covered(), `navigation source ${sc.cdiSource} not shown in ${src.color}${rose.fit ? " inside the rose" : ""}`, "source");
}

// The CDI (Nav III pp.57-58): dots, deviation bar and course pointer head, by geometry around the rose's center.
function checkCdi(shapes, texts, sc, rose, R, unturned) {
  let cx, cy, r;
  if (rose?.fit) ({ cx, cy, r } = rose.fit);
  else if (unturned) {
    // No labels to fit: the center is the middle of the four deviation dots, level across an unturned rose.
    const dots = shapes.filter(s => s.shown && (colorName(s.fill) === "white" || (!s.fill && colorName(s.stroke) === "white")) && s.w > 4 && Math.abs(s.w - s.h) < s.w * 0.25 && s.w < 40 && s.legible);
    // The CDI's row: four level dots spaced -2, -1, +1, +2 (the middle gap twice the outer ones).
    const cdiRow = g => { const x = g.map(d => d.cx).sort((a, b) => a - b), [a, b, c] = [x[1] - x[0], x[2] - x[1], x[3] - x[2]]; return Math.abs(a - c) < a * 0.15 && Math.abs(b - 2 * a) < a * 0.3; };
    const rows = dots.map(d => dots.filter(e => Math.abs(e.cy - d.cy) < 3)).filter(g => g.length === 4 && cdiRow(g));
    if (!R.check("FAIL-HDG", rows.length, "heading failed: no level row of four deviation dots (an unturned course)", "unturned")) return;
    const g = rows[0].sort((a, b) => a.cx - b.cx);
    cx = (g[1].cx + g[2].cx) / 2; cy = g[0].cy; r = (g[3].cx - g[0].cx) / 4 * 3.6;
  } else return;
  const srcColor = sc.cdiSource === "GPS" ? "magenta" : "green";
  const dir = (sc.course - sc.heading) * Math.PI / 180; // clockwise from up
  const ux = Math.sin(dir), uy = -Math.cos(dir);        // along the course
  const ax = Math.cos(dir), ay = Math.sin(dir);         // square to it, to the right
  const dots = shapes.filter(s => s.shown && (colorName(s.fill) === "white" || (!s.fill && colorName(s.stroke) === "white")) && s.w < r * 0.2 && s.w > r * 0.03 && Math.abs(s.w - s.h) < s.w * 0.25 && Math.hypot(s.cx - cx, s.cy - cy) < r * 0.75 && s.legible)
    .map(s => ({ s, along: (s.cx - cx) * ax + (s.cy - cy) * ay, off: (s.cx - cx) * ux + (s.cy - cy) * uy }))
    .filter(d => Math.abs(d.off) < r * 0.12 && Math.abs(d.along) > r * 0.05); // the rose center is fitted from rotated labels, whose boxes differ a little by engine
  if (!R.check(unturned ? "FAIL-HDG" : "HSI-CDI-DOTS", dots.length === 4, `${dots.length} deviation dots square to the course ${sc.course} (heading ${sc.heading}), expected 4 (white circles near the center: ${shapes.filter(s => s.shown && s.w < r * 0.2 && s.w > r * 0.03 && Math.abs(s.w - s.h) < s.w * 0.25 && Math.hypot(s.cx - cx, s.cy - cy) < r * 0.75 && (colorName(s.fill) === "white" || colorName(s.stroke) === "white")).map(s => `${s.cx | 0},${s.cy | 0} legible ${s.legible}`).join("; ")}; r ${r | 0})`, "count")) return;
  const pos = dots.map(d => d.along).sort((a, b) => a - b), spacing = (pos[3] - pos[0]) / 4;
  R.check("HSI-CDI-DOTS", pos.every((p, i) => Math.abs(p - [-2, -1, 1, 2][i] * spacing) < spacing * 0.1), `deviation dots at ${pos.map(p => (p / spacing).toFixed(2))} dot spacings, expected -2,-1,1,2`, "spacing");
  // The deviation bar: a long, thin shape of the source's color, parallel to the course, off the center line.
  const bars = shapes.filter(s => s.shown && (colorName(s.stroke) === srcColor || colorName(s.fill) === srcColor) && Math.max(s.w, s.h) > r * 0.4 && Math.hypot(s.cx - cx, s.cy - cy) < r * 0.6 && s.legible)
    .map(s => ({ s, along: (s.cx - cx) * ax + (s.cy - cy) * ay }))
    .filter(b => Math.abs(b.along) > spacing * 0.08);
  if (!sc.cdiValid) { R.check("HSI-CDI-INVALID", !bars.length, `deviation invalid, but a bar shows ${(bars[0]?.along / spacing).toFixed(2)} dots off center`, "bar"); return; }
  const want = Math.max(-2.4, Math.min(2.4, sc.cdiDots));
  // With the heading failed, whether the deviation bar stays is not shown by the sources (IFH Figure 7-73): not checked.
  if (!unturned && Math.abs(want) > 0.15) {
    const best = bars.sort((a, b) => Math.abs(a.along / spacing - want) - Math.abs(b.along / spacing - want))[0];
    R.check("HSI-CDI-DEV", best && Math.abs(best.along / spacing - want) < 0.12, `deviation bar ${best ? (best.along / spacing).toFixed(2) : "missing"} dots, expected ${want} (course ${sc.course}, heading ${sc.heading})`, "offset");
  }
  // The course pointer's head: a filled shape of the source color on the course line, toward the course.
  const heads = shapes.filter(s => s.shown && colorName(s.fill) === srcColor && Math.max(s.w, s.h) < r * 0.45 && s.legible)
    .map(s => ({ s, along: (s.cx - cx) * ux + (s.cy - cy) * uy, off: (s.cx - cx) * ax + (s.cy - cy) * ay }))
    .filter(h => Math.abs(h.off) < r * 0.08);
  // Another filled shape of that color can lie on the line behind the center (the NXi draws one), so only the head's
  // presence toward the course is required.
  R.check(unturned ? "FAIL-HDG" : "HSI-CRS-PTR", heads.some(h => h.along > r * 0.3), `course pointer head not toward the course ${sc.course} (heading ${sc.heading}): heads at ${heads.map(h => (h.along / r).toFixed(2))} radii along it`, "head");
}

// A failure flag: the word (AIRSPEED, ALTITUDE) with FAIL, as one run, a few runs, or letters stacked vertically.
// A legend drawn as glyph outlines (the Classic's FG1000 art draws AIRSPEED FAIL and ALTITUDE FAIL as paths, not
// text): at least `n` legible yellow or red letter-sized filled shapes in the region, in one or two vertical columns.
// Weaker than reading the words: it shows a legend is drawn over the X, not what it says.
function glyphLegend(all, region, n) {
  const g = all.filter(s => s.shown && s.fill && ["yellow", "red"].includes(colorName(s.fill)) && region(s) && s.h >= 8 && s.h <= 40 && s.w <= 30 && s.legible);
  const cols = [];
  for (const s of g) { const c = cols.find(c => Math.abs(c.cx - s.cx) < 12); if (c) c.items.push(s); else cols.push({ cx: s.cx, items: [s] }); }
  const tall = cols.filter(c => c.items.length >= 4);
  return tall.length >= 1 && tall.length <= 2 && tall.reduce((k, c) => k + c.items.length, 0) >= n;
}

function flag(texts, word) {
  const all = texts.filter(t => colorName(t.color) === "yellow" || colorName(t.color) === "red" || colorName(t.color) === "white");
  if (all.some(t => t.text.replace(/\s+/g, "").toUpperCase().includes(word + "FAIL"))) return true;
  const letters = all.filter(t => /^[A-Z]$/.test(t.text));
  const cols = [];
  for (const l of letters) { const c = cols.find(c => Math.abs(c[0].cx - l.cx) < l.h * 0.5); if (c) c.push(l); else cols.push([l]); }
  return cols.some(c => c.sort((a, b) => a.cy - b.cy).map(l => l.text).join("").includes(word));
}

// A red X: two red strokes crossing each other over the region.
function redX(all, region, svg) {
  // Two red strokes crossing: from each red shape's outline, the direction of its segments; an X has both diagonals,
  // in one path or two, over the same place.
  const red = all.filter(s => s.shown && colorName(s.stroke ?? s.fill) === "red" && region(s) && s.w > 20 && s.h > 20 && s.legible);
  const diag = red.map(s => {
    const p = pathPoints(svg, s.el, 24), signs = new Set();
    for (let i = 1; i < p.length; i++) { const dx = p[i].x - p[i - 1].x, dy = p[i].y - p[i - 1].y; if (Math.abs(dx) > 1 && Math.abs(dy) > 1) signs.add(Math.sign(dx * dy)); }
    return { s, signs };
  });
  if (diag.some(d => d.signs.size === 2)) return true;
  const box = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  return diag.some(a => a.signs.has(1) && diag.some(b => b.signs.has(-1) && box(a.s, b.s)));
}

const magentaNear = (all, region) => all.filter(s => s.shown && region(s) && (colorName(s.fill) === "magenta" || colorName(s.stroke) === "magenta"));
// The magenta trend vector beside a tape: a thin vertical magenta shape with one end at the pointer's center line.
function trend(all, tape, center, region) {
  const shapes = all.filter(s => s.shown && region(s) && (colorName(s.fill) === "magenta" || colorName(s.stroke) === "magenta") && s.w < tape.labelH * 0.5 && s.h > 2 && s.cx > tape.x - tape.labelH * 3 && s.cx < tape.right + tape.labelH * 3 && s.legible);
  for (const s of shapes) {
    const top = s.y, bottom = s.y + s.h;
    const tol = tape.labelH * 0.2;
    if (Math.abs(bottom - center) < tol) return { end: top, shape: s };
    if (Math.abs(top - center) < tol) return { end: bottom, shape: s };
  }
  return null;
}
