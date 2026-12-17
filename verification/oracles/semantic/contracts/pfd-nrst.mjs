// Semantic contract: the PFD's Nearest Airports window, on both profiles (Nav III p.170 and Figure 5-35; NXi p.150).
// Per airport, two lines: identifier, bearing, distance and the approach available; a COM frequency with its use, and
// the length of the longest runway. Three airports at a time, nearest first.

import { nearest, ambiguousOrder, degreesMatch, distanceMatches, shownDegrees } from "../model.mjs";
import { degrees, nm, feet, rowRight, highlighted, frameAround } from "../read.mjs";
import { observeShapes } from "../observe.mjs";
import * as NRST from "./nrst.mjs";

export const assertions = [
  { id: "PNRST-ORDER", evidence: "independent", text: "The nearest airports within 200 nm, nearest first, three at a time", source: "Nav III p.170; NXi p.150" },
  { id: "PNRST-BRG", evidence: "independent", text: "Each airport's magnetic bearing from the aircraft, whole degrees", source: "Nav III Figure 5-35 (114°); PHAK ch.16" },
  { id: "PNRST-DIS", evidence: "independent", text: "Each airport's distance in nautical miles", source: "Nav III Figure 5-35 (0.6NM)" },
  { id: "PNRST-RWY", evidence: "independent", text: "RNWY (Classic) or RWY (NXi) and the length of the airport's longest runway in feet, on its second line", source: "Nav III Figure 5-35 (RNWY 2440FT); NXi Figure 5-28 (RWY 10801FT)" },
  { id: "PNRST-COM", evidence: "requirement", text: "One of the airport's frequencies with its use (its own, or a Table 5-5 description), on its second line (which frequency the guide does not say)", source: "Nav III Figure 5-35 (UNICOM 122.700), Table 5-5 (p.169)" },
  { id: "PNRST-APR", evidence: "requirement", text: "The approach available: VFR without an instrument approach, otherwise a type among the airport's approaches", source: "Nav III Figure 5-35 (VFR, ILS, NDB); which type when several is not given" },
  { id: "PNRST-CURSOR", evidence: "independent", text: "With the cursor on, one airport's field is highlighted, in a shown row; the knob moves it down the list one airport at a time at most, scrolling with it", source: "Nav III pp.107, 172" },
  { id: "PNRST-EMPTY", evidence: "independent", text: "With none in range, NONE WITHIN 200NM", source: "Nav III p.170; NXi p.150 (None Within 200nm)" },
];

export const FINDINGS = [
  { id: "SEM-F1", assertion: "PNRST-BRG", field: "format", profiles: ["classic"], accept: s => /^\d{1,2}°$/.test(s), text: "Classic bearings under 100 degrees without leading zeros (as on the NRST pages)" },
];

export const scenario = (seed, opts) => NRST.scenario(seed, "APT", opts);
export const state = sc => NRST.state(sc);

const TABLE_5_5 = ["APPROACH", "ARRIVAL", "ASOS", "ATIS", "AWOS", "CENTER", "CLASS B", "CLASS C", "CLEARANCE", "CONTROL", "CTA", "DEPARTURE", "GATE", "GROUND", "HELICOPTER", "MULTICOM", "OTHER", "PRE-TAXI", "RAMP", "RADAR", "TERMINAL", "TMA", "TOWER", "TRSA", "UNICOM"];
const TYPES = ["ILS", "LOC", "LDA", "SDF", "RNAV", "GPS", "VOR", "NDB", "TACAN"];
const typesOf = a => new Set(a.approaches.flatMap(n => TYPES.filter(t => n.toUpperCase().includes(t))));

// The cursor (Nav III p.172: press the FMS knob to activate it and highlight the airports with the FMS knob; p.107:
// turn it through the list): one push, then single clicks, each checked.
export function walk(sc) {
  if (nearest(sc.here, sc.items, sc.magVar).length < 2) return [];
  return [{ inputs: [{ control: "FMS_CRSR", value: 1 }], what: "cursor on", kind: "cursor", click: 0 },
    ...Array.from({ length: 7 }, (_, i) => ({ inputs: [{ control: "FMS_INNER", value: 1 }], what: `cursor on, ${i + 1} click${i ? "s" : ""}`, kind: "cursor", click: i + 1 }))];
}

export function check(texts, sc, page, profile, R, _sel, d, step) {
  // The window (Nav III Figure 5-35, NXi Figure 5-28): the frame drawn around its title. Its list: identifiers of the
  // scenario's airports inside it that have a bearing level with them, inside it too.
  const title = texts.find(t => /^nearest airports$/i.test(t.text));
  const win = title && frameAround(observeShapes(d.svg), [title]);
  if (!R.check("PNRST-ORDER", win, `no Nearest Airports window (title ${title ? "without a frame" : "missing"})`, "window")) return;
  const inWin = t => t.x >= win.x - 0.5 && t.x + t.w <= win.x + win.w + 0.5 && t.y >= win.y - 0.5 && t.y + t.h <= win.y + win.h + 0.5;
  texts = texts.filter(inWin);
  if (step?.kind === "cursor") return checkCursor(texts, sc, R, step);
  const want = nearest(sc.here, sc.items, sc.magVar);
  const ids = new Set(sc.items.map(p => p.id));
  if (!want.length) {
    R.check("PNRST-EMPTY", texts.some(t => /^NONE WITHIN 200 ?NM$/i.test(t.text)), "no airport within 200 nm, and NONE WITHIN 200NM is not shown", "message");
    return;
  }
  const rows = texts.filter(t => ids.has(t.text) && rowRight(texts, t).some(c => degrees(c.text))).sort((a, b) => a.cy - b.cy);
  const got = rows.map(r => r.text), rank = new Map(want.map((p, i) => [p.id, i]));
  const k = Math.min(3, want.length);
  R.check("PNRST-ORDER", got.length === k, `window lists ${got.length} airports (${got}), expected ${k}: ${want.slice(0, k).map(p => p.id)}`, "count");
  for (let i = 0; i < Math.min(k, got.length); i++) {
    const exp = want[i], other = want[rank.get(got[i])];
    if (got[i] !== exp.id && !(other && ambiguousOrder(other, exp))) R.fail("PNRST-ORDER", `row ${i + 1} is ${got[i]}, expected ${exp.id}`, "order");
  }
  for (const r of rows) {
    const a = want[rank.get(r.text)];
    if (!a) { R.fail("PNRST-ORDER", `${r.text} listed but not among the nearest within 200 nm`, "range"); continue; }
    const line1 = rowRight(texts, r);
    const b = line1.map(c => ({ c, v: degrees(c.text) })).find(x => x.v), d = line1.map(c => nm(c.text)).find(Boolean);
    if (R.check("PNRST-BRG", b, `${a.id}: no bearing`, "value")) {
      R.check("PNRST-BRG", degreesMatch(b.v.value, a.brgMag), `${a.id}: bearing ${b.c.text}, expected ${String(shownDegrees(a.brgMag)).padStart(3, "0")}°`, "value");
      R.form("PNRST-BRG", b.v.padded, b.c.text, `${a.id}: bearing ${b.c.text} not three digits`, "format");
    }
    R.check("PNRST-DIS", d && distanceMatches(d.value, a.dist, d.decimals ? 10 ** -d.decimals : 1), `${a.id}: distance ${d?.value}, expected ${a.dist.toFixed(2)}`, "value");
    const types = typesOf(a), apr = line1.find(c => c.text === "VFR" || TYPES.includes(c.text));
    if (R.check("PNRST-APR", apr, `${a.id}: no approach type on its line`, "value"))
      R.check("PNRST-APR", types.size ? types.has(apr.text) : apr.text === "VFR", `${a.id}: approach ${apr.text}, airport has ${[...types].join(",") || "none (VFR)"}`, "value");
    // The second line: the next row of runs below the identifier, within a line's height.
    const line2 = texts.filter(t => t.cy > r.cy + r.h * 0.5 && t.cy < r.cy + r.h * 1.8 && t.x >= r.x - r.h).sort((p, q) => p.x - q.x);
    const longest = Math.max(...a.runways.map(w => w.length));
    const rw = line2.find(t => t.text === (profile === "nxi" ? "RWY" : "RNWY")); // Nav III Figure 5-35 RNWY; NXi Figure 5-28 RWY
    const len = rw && rowRight(line2, rw).map(c => feet(c.text)).find(Boolean);
    R.check("PNRST-RWY", len && len.value === longest, `${a.id}: longest runway ${len?.value ?? "missing"}, expected ${profile === "nxi" ? "RWY" : "RNWY"} ${longest}FT`, "value");
    // The use: the frequency's own, or one of the descriptions the G1000 uses (Table 5-5, p.169), which has no CTAF.
    const com = line2.find(t => a.freqs.some(f => f.freq === t.text));
    const use = com && line2.find(t => t.x < com.x && (a.freqs.some(f => f.freq === com.text && f.use === t.text.toUpperCase()) || TABLE_5_5.includes(t.text.toUpperCase())));
    R.check("PNRST-COM", com && use, `${a.id}: no frequency with its use on the second line (${line2.map(t => t.text)})`, "value");
  }
}

// With the cursor on, exactly one field of the listed airports is highlighted, in a row shown; turning the knob never
// moves it back up the list, nor past the next airport (scrolling included).
function checkCursor(texts, sc, R, step) {
  if (step.click === 0) sc.cursorRank = 0;
  const want = nearest(sc.here, sc.items, sc.magVar), rank = new Map(want.map((p, i) => [p.id, i]));
  const ids = texts.filter(t => rank.has(t.text) && rowRight(texts, t).some(c => degrees(c.text))).sort((a, b) => a.cy - b.cy);
  // Each airport's two lines: from its identifier down to the next identifier.
  const owner = t => { const above = ids.filter(i => i.cy <= t.cy + i.h * 0.5); return above.at(-1); };
  const hl = texts.filter(t => highlighted(t) && owner(t) && t.cy < (ids.at(-1)?.cy ?? 0) + (ids[0]?.h ?? 0) * 2);
  if (!R.check("PNRST-CURSOR", hl.length >= 1, `after ${step.what}: nothing in the list is highlighted (rows ${ids.map(i => i.text)})`, "one")) return;
  const rows = new Set(hl.map(t => owner(t).text));
  R.check("PNRST-CURSOR", rows.size === 1, `after ${step.what}: highlights in more than one airport's rows (${[...rows]})`, "one");
  const r = rank.get([...rows][0]);
  R.check("PNRST-CURSOR", r >= sc.cursorRank && r <= sc.cursorRank + 1, `after ${step.what}: the highlight moved from airport ${sc.cursorRank + 1} to ${r + 1} (${[...rows][0]})`, "order");
  sc.cursorRank = r;
}
