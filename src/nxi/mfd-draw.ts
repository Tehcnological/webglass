// The G1000 NXi MFD frame and its shared pieces: engine strip gauges, navigation data bar, page group window, page menu,
// map settings, from the G1000 NXi Pilot's Guide (190-03296-00, sections 1, 3 and 5). This package's own art. The pages
// draw into the area right of the engine strip (x 150 to 1024, y 55 to 733). DOM-free.
import {
  W, CYAN, MAG, GREEN, TITLE_GRAY, OFF_GRAY, VAL_WHITE, WIN_GRAY, YELLOW, RED, LGRAY, NEAR_WHITE, FRAME_GRAY, LINE_GRAY, PANEL_GRAY, DIS_GRAY, t, g, esc, safeColor, safeNum, pol, ray, sector,
  groupBox, mfdWindow, fontW, softkeyBar, navBar, comBar, scrollBar, type SoftkeyDraw, type NavBarDraw, type ComBarDraw,
} from "./kit.js";
import type { Engine } from "../mfd-controller.js";
import { firstRow } from "../ui-model.js";
import type { FuelCalc, LeanAssist } from "../lean.js";

/** The metal shades of cylinder bars (white across the middle) and the two fuel pointers (white at 30% and at 70%). */
export const MFD_DEFS = `<linearGradient id="nxi-metal"><stop offset="0" stop-color="#505050"/><stop offset=".3" stop-color="#ffffff"/><stop offset=".7" stop-color="#ffffff"/><stop offset="1" stop-color="#505050"/></linearGradient>` +
  `<linearGradient id="nxi-metal-l"><stop offset="0" stop-color="#505050"/><stop offset=".3" stop-color="#ffffff"/><stop offset="1" stop-color="#505050"/></linearGradient>` +
  `<linearGradient id="nxi-metal-r"><stop offset="0" stop-color="#505050"/><stop offset=".7" stop-color="#ffffff"/><stop offset="1" stop-color="#505050"/></linearGradient>`;

/** A gauge's scale: [from, to, color] bands, tick values, [value, color] limit lines, and how its value reads; a dial's unit under its hub. */
export interface Gauge { title?: string; unit?: string; min: number; max: number; bands: [number, number, string][]; ticks?: number[]; limits?: [number, string][]; fmt?: (v: number) => string }
/** Engine values the strip shows. */
export interface EngineDraw {
  rpm: number; egt: number; fuelFlow: number; oilPsi: number; oilF: number; amps?: number; volts: number; battAmps?: number;
  fuel: [number, number];
}

/** The strip's values from the MFD's engine state; its EGT, 0 to 1 of the scale, read over the 1100 to 1600 F gauge. */
export const engineDraw = (e: Engine): EngineDraw => ({
  rpm: e.rpm, egt: 1100 + e.egt * 500, fuelFlow: e.fuelFlow, oilPsi: e.oilPressure, oilF: e.oilTemp, volts: e.volts, fuel: [e.fuelLeft, e.fuelRight],
});

// A Cessna 172S's markings (Pilot's Guide, the EIS figures).
export const GAUGES_172S: Record<string, Gauge> = {
  rpm: { title: "RPM", min: 0, max: 2700, bands: [[2100, 2700, GREEN]], ticks: [500, 1000, 1500, 2000, 2500], limits: [[2700, RED]] },
  egt: { title: "EGT", unit: "°F", min: 1100, max: 1700, bands: [], ticks: [1200, 1300, 1400, 1500, 1600] },
  ffl: { title: "FFLOW GPH", min: 0, max: 20, bands: [[0, 12, GREEN]], fmt: (v) => v.toFixed(1) },
  oilPsi: { title: "OIL PSI", fmt: (v) => v.toFixed(1), min: 0, max: 115, bands: [[0, 20, RED], [20, 50, YELLOW], [50, 90, GREEN], [90, 115, YELLOW]], limits: [[115, RED]] },
  oilF: { title: "OIL °F", min: 75, max: 250, bands: [[100, 245, GREEN], [245, 250, RED]], limits: [[245, RED]] },
  amps: { title: "ALTR AMPS", min: 0, max: 60, bands: [[0, 55, GREEN], [55, 60, RED]] },
  volts: { min: 20, max: 34, bands: [[20, 24, RED], [24, 32, GREEN], [32, 34, RED]] },
  battAmps: { min: -40, max: 40, bands: [[-40, 40, GREEN]] },
  fuel: { min: 0, max: 26, bands: [[0, 2, RED], [2, 5, YELLOW], [5, 26, GREEN]], ticks: [5, 10, 15, 20] },
};
/** A value takes the color of the band it is in, else white. */
export const bandInk = (v: number, bands: Gauge["bands"] = []) => (bands.find(([a, b]) => v >= a && v <= b) ?? [0, 0, "#ffffff"])[2];
// A value that is not a finite number shows dashes and no pointer (verification/specs/INPUT-VALIDITY.md).
const ok = Number.isFinite;
const fmt = (gg: Gauge, v: number) => (!ok(v) ? "---" : gg.fmt ? gg.fmt(v) : String(Math.round(v)));
const ink = (v: number, bands?: Gauge["bands"]) => (ok(v) ? bandInk(v, bands) : "#ffffff");
/** A text row's value to `d` decimals, or dashes. */
export const num = (v: number, d = 0) => (ok(v) ? v.toFixed(d) : "---");
const frac = (gg: Gauge, v: number) => (Math.min(Math.max(v, gg.min), gg.max) - gg.min) / (gg.max - gg.min);

/** How tall each gauge is with the gap under it. */
export const DIAL_H = 119, BAR_H = 45, ROW_H = 24;
/**
 * Dial gauge (tach, EGT), 142 wide, top left at (x, y), 114 tall: a 210-degree arc around (67, 67) with bands, ticks,
 * limit lines and a needle over a half-disc hub; the title inside the dial, the unit under the hub, the end values under
 * the arc's ends and the value under it all in its band's color.
 */
export const dial = (x: number, y: number, gg: Gauge, value: number) => {
  const cx = x + 67, cy = y + 67, R = 63, ang = (v: number) => -105 + frac(gg, v) * 210;
  return gg.bands.map(([f, to, c]) => `<path d="${sector(cx, cy, 56, 61, ang(f), ang(to))}" fill="${safeColor(c)}"/>`).join("") +
    `<path d="M${pol(cx, cy, R, -105)}A${R} ${R} 0 1 1 ${pol(cx, cy, R, 105)}" fill="none" stroke="#ffffff"/>` +
    `<path d="${[gg.min, ...(gg.ticks ?? []), gg.max].map((v) => ray(cx, cy, 53, R, ang(v))).join("")}" stroke="#ffffff"/>` +
    (gg.limits ?? []).map(([v, c]) => `<path d="${ray(cx, cy, R - 15, R, ang(v))}" stroke="${safeColor(c)}" stroke-width="2"/>`).join("") +
    `<path d="M${cx - 7} ${cy}A7 7 0 0 1 ${cx + 7} ${cy}Z" fill="#1e1e1e"/>` +
    (ok(value) ? `<path d="M-1 -6V-44L-5 -50L0 -61L5 -50L1 -44V-6Z" transform="translate(${cx} ${cy}) rotate(${ang(value).toFixed(1)})" fill="#ffffff" stroke="#000000" stroke-width=".5"/>` : "") +
    // The title and unit over the needle on a black halo, so a needle pointing up does not cross them out.
    halo(x + 71, y + 60, gg.title ?? "", 14) + (gg.unit ? halo(x + 65, y + 79, gg.unit, 12) : "") +
    t(x + 6, y + 103, gg.min, 12) + t(x + 112, y + 103, gg.max, 12) + t(x + 70, y + 105, fmt(gg, value), 30, ink(value, gg.bands), "middle");
};
const halo = (x: number, y: number, s: string, size: number) =>
  `<text x="${safeNum(x)}" y="${safeNum(y)}" font-size="${safeNum(size)}" text-anchor="middle" style="fill:#ffffff;stroke:#000000;stroke-width:3;paint-order:stroke">${esc(s)}</text>`;
/** Horizontal bar gauge, 142 wide and 40 tall: title and value above, bands, a house-shaped pointer. */
export const bar = (x: number, y: number, gg: Gauge, value: number, w = 142) => {
  const L = x + 11, R = x + w - 8, ay = y + 35, px = (v: number) => L + frac(gg, v) * (R - L), p = +px(value).toFixed(1);
  return t(L, y + 15, gg.title ?? "", 15) + t(R, y + 15, fmt(gg, value), 15, ink(value, gg.bands), "end") +
    gg.bands.map(([f, to, c]) => `<rect x="${px(f) + (f === gg.min ? 1 : 0)}" y="${y + 27}" width="${px(to) - px(f) - (f === gg.min ? 1 : 0) - (to === gg.max ? 1 : 0)}" height="6" fill="${safeColor(c)}"/>`).join("") +
    `<path d="M${L} ${ay - 1.5}H${R}" stroke="${LGRAY}" stroke-width=".5"/><path d="M${L} ${ay}H${R}M${L} ${y + 19}V${ay}M${R} ${y + 19}V${ay}" stroke="#ffffff" stroke-width="1.2"/>` +
    (gg.ticks ?? []).map((v) => `<path d="M${px(v)} ${y + 24}V${ay}" stroke="#ffffff"/>`).join("") +
    (gg.limits ?? []).map(([v, c]) => `<path d="M${px(v)} ${ay - 15}V${ay}" stroke="${safeColor(c)}" stroke-width="2"/>`).join("") +
    (ok(value) ? `<path d="M${p - 5} ${y + 21}H${p + 5}V${y + 30}L${p} ${ay}L${p - 5} ${y + 30}Z" fill="#ffffff" stroke="#000000" stroke-width=".5"/>` : "");
};
/** Text gauge row, top at y: label left, value right, both 16, 5 in from each side. */
export const textRow = (x: number, y: number, label: string, value: string, ink = "#ffffff", w = 142) => t(x + 5, y + 16, label, 16) + t(x + w - 5, y + 16, value, 16, ink, "end");
/**
 * Fuel quantity, top left at (x, y), about 104 tall: two vertical scales in a 148 box scaled to the 142 gauge, each with
 * its bands inside, ticks outside and a metal pointer column whose wedge top sits at the tank's value; the maximum
 * between the scales, and under them the left value, FUEL QTY GAL and the right value.
 */
export const fuelQty = (x: number, y: number, [l, r]: [number, number], gg = GAUGES_172S.fuel) => {
  const vy = (v: number) => +(85 - frac(gg, v) * 80).toFixed(1);
  let m = gg.bands.map(([f, to, c]) => `<rect x="40" y="${vy(to)}" width="4" height="${+(vy(f) - vy(to)).toFixed(1)}" fill="${safeColor(c)}"/><rect x="104" y="${vy(to)}" width="4" height="${+(vy(f) - vy(to)).toFixed(1)}" fill="${safeColor(c)}"/>`).join("");
  m += `<path d="M39 5V85M109 5V85M35 5H43M35 85H43M105 5H113M105 85H113${[gg.min, ...(gg.ticks ?? []), gg.max].map((v) => `M30 ${vy(v)}H39M109 ${vy(v)}H118`).join("")}" stroke="#ffffff"/>`;
  m += t(74, 9, gg.max, 12, "#ffffff", "middle");
  m += (ok(l) ? `<path d="M12 ${vy(l)}H34L22 ${vy(l) + 10}V86H12Z" fill="url(#nxi-metal-l)"/>` : "") + (ok(r) ? `<path d="M130 ${vy(r)}H108L120 ${vy(r) + 10}V86H130Z" fill="url(#nxi-metal-r)"/>` : "");
  // The row under the scales spread evenly across the gauge: left value, title, right value.
  const vl = ok(l) ? String(Math.round(l)) : "--", vr = ok(r) ? String(Math.round(r)) : "--", wl = fontW(vl, 18), wt = fontW("FUEL QTY GAL", 15), gap = (142 - wl - wt - fontW(vr, 18)) / 4;
  return `<g transform="translate(${x} ${y}) scale(.96)">${m}</g>` +
    t(+(x + gap).toFixed(1), y + 101, vl, 18, ink(l, gg.bands)) + t(+(x + 2 * gap + wl + wt / 2).toFixed(1), y + 100, "FUEL QTY GAL", 15, "#ffffff", "middle") +
    t(+(x + 142 - gap).toFixed(1), y + 101, vr, 18, ink(r, gg.bands), "end");
};
/**
 * The engine strip, x 0 to 150: its gauges stacked from the top with 5 between them. "engine": the EIS - Engine page's
 * form, electrical moved to the page. `band`: the Lean or System view's own gauges in place of the whole strip.
 */
export const eisStrip = (e: EngineDraw, mode: "normal" | "engine" = "normal", gg = GAUGES_172S, band?: string) => {
  let m = `<rect x="0" y="55" width="150" height="680" fill="#000000"/><path d="M149.5 55V735" stroke="${LINE_GRAY}"/>`;
  if (band !== undefined) return g("eis", m + band);
  let y = 58;
  const add = (s: string, h: number) => { m += s; y += h; };
  add(dial(0, y, gg.rpm, e.rpm), DIAL_H);
  add(dial(0, y, gg.egt, e.egt), DIAL_H);
  add(bar(0, y, gg.ffl, e.fuelFlow), BAR_H);
  add(bar(0, y, gg.oilPsi, e.oilPsi), BAR_H);
  add(bar(0, y, gg.oilF, e.oilF), BAR_H);
  if (mode === "normal") {
    if (e.amps != null) add(bar(0, y, gg.amps, e.amps), BAR_H);
    add(textRow(0, y, "VOLTS", num(e.volts, 1), ink(e.volts, gg.volts.bands)), ROW_H);
    if (e.battAmps != null) add(textRow(0, y, "BATT AMPS", `${e.battAmps > 0 ? "+" : ""}${Math.round(e.battAmps)}`, bandInk(e.battAmps, gg.battAmps.bands)), ROW_H);
  }
  m += fuelQty(4, y + 5, e.fuel, gg.fuel);
  return g("eis", m);
};
/**
 * Cylinder gauge (EGT or CHT on the Lean view), top left at (x, y): four metal bars 80 tall filling the width, the
 * cylinder numbers under them (the selected one on a cyan box), then the title and the selected cylinder's value; with
 * `peak`, a cyan line at the first cylinder to peak and a ΔPEAK row; with `redline`, a red line across the top. Values
 * are 0 to 1 of the scale, null for none. Returns the markup and its height.
 */
export const cylGauge = (x: number, y: number, { title, values, sel, value, peak, delta, redline = false }:
  { title: string; values: (number | null)[]; sel: number; value: string; peak?: { cyl: number; at: number } | null; delta?: string; redline?: boolean }) => {
  const cw = 35, top = y + 1, bot = y + 81;
  let m = values.map((f, i) => {
    const bx = x + 6 + i * cw, mid = bx + 16.5, on = i === sel;
    return (f === null ? "" : `<rect x="${bx}" y="${+(bot - f * 80).toFixed(1)}" width="33" height="${+(f * 80).toFixed(1)}" fill="url(#nxi-metal)"/>`) +
      (on ? `<rect x="${mid - 8}" y="${bot + 2}" width="16" height="15" fill="${CYAN}"/>` : "") +
      `<text x="${mid}" y="${bot + 14}" font-size="12" text-anchor="middle"${on ? ` font-weight="bold"` : ""} style="fill:${on ? "#000000" : "#ffffff"}">${i + 1}</text>`;
  }).join("");
  if (peak) m += `<rect x="${x + 6 + peak.cyl * cw}" y="${+(bot - peak.at * 80 - 1).toFixed(1)}" width="33" height="2" fill="${CYAN}"/>`;
  if (redline) m += `<rect x="${x + 8}" y="${top}" width="133" height="1" fill="${RED}"/>`;
  m += t(x + 5, bot + 38, title, 14) + t(x + 145, bot + 38, value, 20, "#ffffff", "end");
  let h = 125;
  if (delta !== undefined) (m += t(x + 8, bot + 66, "ΔPEAK", 16) + t(x + 142, bot + 66, delta, 16, "#ffffff", "end")), (h += 32);
  return { m, h };
};

const EGT_SCALE = [1100, 1600], CHT_SCALE = [200, 500], DASH = "---";
const scale = (v: number, [lo, hi]: number[]) => Math.min(1, Math.max(0, (v - lo) / (hi - lo)));
/**
 * The Lean view (Pilot's Guide, EIS - Lean), in place of the whole strip: fuel flow, then EGT and CHT per cylinder. With
 * lean assist on, the first cylinder to peak is marked and ΔPEAK shown. Without `cylinders`, every EGT bar shows the
 * single EGT and the values are dashed.
 */
export function leanStrip(e: Engine, lean: LeanAssist, gg = GAUGES_172S): string {
  const c = e.cylinders?.length === 4 ? e.cylinders : undefined, sel = lean.selected;
  let y = 58, m = bar(0, y, gg.ffl, e.fuelFlow);
  y += BAR_H;
  const d = lean.on ? lean.delta(c) : null;
  const egt = cylGauge(0, y, { title: "EGT °F", sel, value: c ? String(Math.round(c[sel].egt)) : DASH,
    values: [0, 1, 2, 3].map((i) => (c ? scale(c[i].egt, EGT_SCALE) : ok(e.egt) ? Math.min(1, Math.max(0, e.egt)) : null)),
    peak: lean.peak && { cyl: lean.peak.cyl, at: scale(lean.peak.egt, EGT_SCALE) }, delta: lean.on ? (d === null ? DASH : String(Math.round(d))) : undefined });
  m += egt.m;
  y += egt.h;
  m += cylGauge(0, y, { title: "CHT °F", sel, value: c ? String(Math.round(c[sel].cht)) : DASH, values: [0, 1, 2, 3].map((i) => (c ? scale(c[i].cht, CHT_SCALE) : null)), redline: true }).m;
  return m;
}
/** The System view (Pilot's Guide, EIS - System), in place of the whole strip: oil, electrical and the fuel calculator; GAL REM cyan while its keys are up. */
export function systemStrip(e: Engine, fuel: FuelCalc, editing: boolean, gg = GAUGES_172S): string {
  let y = 58, m = "";
  const add = (s: string, h: number) => { m += s; y += h; };
  add(bar(0, y, gg.oilPsi, e.oilPressure), BAR_H);
  add(bar(0, y, gg.oilF, e.oilTemp), BAR_H);
  add(textRow(0, y, "VOLTS", num(e.volts, 1), ink(e.volts, gg.volts.bands)), ROW_H + 10);
  add(textRow(0, y, "FFLOW GPH", num(e.fuelFlow, 1)), ROW_H);
  add(textRow(0, y, "GAL USED", fuel.used.toFixed(1)), ROW_H);
  add(textRow(0, y, "GAL REM", fuel.remaining.toFixed(1), editing ? CYAN : "#ffffff"), ROW_H);
  return m;
}

/**
 * The page group window, bottom right over the softkeys (PDF 46): 262 wide with its bottom at y 734, square, black with a
 * 1-unit gray border; the group's pages one line apart (the selected cyan, pages the aircraft lacks subdued), then the
 * group tabs along the bottom, everything 16.
 */
export const pageGroupWindow = (groups: string[], group: string, pages: { name: string; dim?: boolean }[], sel: number) => {
  const x = 762, w = 262, tabH = 26, h = 10 + pages.length * 19 + tabH, y = 734 - h, lineY = 734 - tabH;
  let m = `<rect x="${x + 0.5}" y="${y + 0.5}" width="${w - 1}" height="${h - 1}" fill="#000000" stroke="${WIN_GRAY}"/>`;
  m += pages.map((p, i) => t(x + 6, y + 20 + i * 19, p.name, 16, i === sel ? CYAN : p.dim ? OFF_GRAY : TITLE_GRAY)).join("");
  // Tabs 10 in, padded about 5 each side, less if the names need it to fit the window.
  const pad = Math.min(5, (w - 12 - groups.reduce((a, n) => a + fontW(n, 16), 0)) / (2 * groups.length));
  let tx = x + 10, line = `M${x} ${lineY}`;
  m += groups.map((name) => {
    const tw = fontW(name, 16) + 2 * pad, on = name === group, out = t(+(tx + tw / 2).toFixed(1), 727, name, 16, on ? CYAN : TITLE_GRAY, "middle");
    if (on) line += `H${tx.toFixed(1)}V733M${(tx + tw).toFixed(1)} 733V${lineY}`;
    tx += tw;
    return out;
  }).join("");
  return g("page-groups", m + `<path d="${line}H${x + w}" fill="none" stroke="${WIN_GRAY}"/>`);
};
/** Text under the cursor: a cyan box behind it, black text. */
export const cursorText = (x: number, y: number, s: string | number, size = 18, anchor = "start", hi = CYAN) => {
  const w = fontW(s, size), left = anchor === "end" ? x - w : anchor === "middle" ? x - w / 2 : x;
  return `<rect x="${+(left - 3).toFixed(1)}" y="${y - size + 2}" width="${+(w + 6).toFixed(1)}" height="${size + 4}" fill="${hi}"/>` + t(x, y, s, size, "#000000", anchor);
};
/** The PAGE MENU window (MENU key), 382 wide from y 56, fitted to its options: an Options box, unusable options subdued, the return prompt under it. */
export const pageMenu = (items: { text: string; dim?: boolean }[], cursor: number, title = "Page Menu", w = 382) => {
  const x = W - w, bx = x + 9, bw = w - 18, by = 111, rows = Math.min(items.length, 17), bh = 16 + rows * 28, h = by - 56 + bh + 24 + 44 + 24 + 6, top = firstRow(Math.max(0, cursor), items.length, rows);
  const body = groupBox({ x: bx, y: by, w: bw, h: bh, title: "Options",
    // More than 17 options scroll with the cursor.
    body: items.slice(top, top + rows).map((it, i) => top + i === cursor ? cursorText(bx + 8, by + 30 + i * 28, it.text, 20) : t(bx + 8, by + 30 + i * 28, it.text, 20, it.dim ? OFF_GRAY : "#ffffff")).join("") +
      (items.length > rows ? scrollBar(bx + bw - 8, by + 8, by + bh - 8, top / items.length, (top + rows) / items.length) : "") }) +
    t(x + w / 2, by + bh + 24 + 17, "Press the FMS CRSR knob to return", 18, VAL_WHITE, "middle") + t(x + w / 2, by + bh + 24 + 39, "to base page", 18, VAL_WHITE, "middle");
  return mfdWindow({ title, w, h, x, y: 56, body });
};
/** Arrow selector in a settings row: the value between two small triangles, green where it can step, gray where not. */
export const stepSel = (x: number, y: number, value: string, { left = true, right = true, size = 16, cursor = false } = {}) => {
  const vw = fontW(value, size), th = size * 0.6, tw = th * 0.6, my = +(y - size * 0.35).toFixed(1);
  const tri = (apex: number, dir: number, on: boolean) => `<path d="M${+apex.toFixed(1)} ${my}l${+(-dir * tw).toFixed(1)} ${+(-th / 2).toFixed(1)}v${+th.toFixed(1)}Z" fill="${on ? GREEN : PANEL_GRAY}"/>`;
  return tri(x, -1, left) + (cursor ? cursorText(x + tw + 4, y, value, size) : t(+(x + tw + 4).toFixed(1), y, value, size, CYAN)) + tri(x + tw + vw + 12, 1, right);
};
/** Map Settings (PDF 162): the group, then rows of a label, a stepped value and an optional second value. */
export const mapSettings = (group: string, rows: { label: string; value?: string; second?: string; left?: boolean; right?: boolean }[], cursor = -1, w = 338) => {
  const x = W - w, y = 56, h = 690, top = y + 110;
  let body = groupBox({ x: x + 10, y: y + 55, w: w - 20, h: 40, title: "Group", body: cursor === -2 ? cursorText(x + 22, y + 84, group, 20) : t(x + 22, y + 84, group, 20, CYAN) });
  body += `<rect x="${x + 150}" y="${top - 6}" width="${w - 160}" height="${rows.length * 28 + 10}" fill="#000000"/>`;
  body += rows.map((r, i) => {
    const ry = top + 18 + i * 28;
    return t(x + 12, ry, r.label, 15, NEAR_WHITE) + (r.value ? stepSel(x + 158, ry, r.value, { left: r.left ?? r.value !== "Off", right: r.right ?? r.value === "Off", size: 17, cursor: i === cursor }) : "") +
      (r.second ? t(x + w - 16, ry, r.second, 17, CYAN, "end") : "");
  }).join("");
  return mfdWindow({ title: "Map Settings", w, h, x, y, body });
};

/**
 * The navigation data bar: four equal columns across its upper half (label in title gray, then the value, a unit at 70%),
 * the page title on its lower half.
 */
export const dataBar = (fields: [string, string, string?][], title: string, barW = 255) => {
  const x0 = barW, x1 = W - barW, fw = (x1 - x0 - 6) / 4;
  return g("data-bar",
    `<path d="M${x0} 0V45A10 10 0 0 0 ${x0 + 10} 55H${x1 - 10}A10 10 0 0 0 ${x1} 45V0Z" fill="url(#nxi-bar)"/>` +
    `<path d="M${x0} 0V45A10 10 0 0 0 ${x0 + 10} 55H${x1 - 10}A10 10 0 0 0 ${x1} 45V0" fill="none" stroke="#808080"/>` +
    fields.map(([label, v, unit], i) => `<text x="${(x0 + 3 + i * fw).toFixed(1)}" y="21"><tspan font-size="15" style="fill:${TITLE_GRAY}">${esc(label)}</tspan>` +
      `<tspan dx="7.5" font-size="20" style="fill:${MAG}">${esc(v)}</tspan>${unit ? `<tspan font-size="14" style="fill:${MAG}">${esc(unit)}</tspan>` : ""}</text>`).join("") +
    t(512, 49, title, 20, CYAN, "middle"));
};

export interface MfdDraw {
  nav: NavBarDraw; com: ComBarDraw;
  /** [label, value, unit?], magenta. */ fields: [string, string, string?][];
  title: string;
  engine: EngineDraw; eis: "normal" | "engine" | "none";
  /** The Lean or System page's markup in the strip, in place of its gauges. */ eisBand?: string;
  /** The page's markup, drawn first; it clips itself. */ page: string;
  /** Windows over the page and bars: page menu, Direct To, page group window. */ popups: string[];
  softkeys: SoftkeyDraw[];
}
/** The MFD's screen markup in layers, bottom first, so a frame can replace only the layers that changed. */
export function mfdLayers(s: MfdDraw): string[] {
  return [`<rect x="150" y="0" width="${W - 150}" height="735" fill="#000000"/>` + s.page,
    s.eis === "none" ? "" : eisStrip(s.engine, s.eis, GAUGES_172S, s.eisBand),
    dataBar(s.fields, s.title), navBar({ ...s.nav, w: 255 }), comBar({ ...s.com, w: 255 }),
    s.popups.join(""), softkeyBar(s.softkeys)];
}
/** The MFD's screen markup (the caller supplies the <svg> and DEFS + MFD_DEFS). */
export const drawMfd = (s: MfdDraw): string => mfdLayers(s).join("");
