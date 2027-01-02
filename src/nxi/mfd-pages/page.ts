// What every NXi MFD page drawing is: markup for the page area right of the engine strip (x 150 to 1024, y 55 to 733)
// from the controller and the page's model, and the right-hand data panel the WPT and NRST pages share (G1000 NXi
// Pilot's Guide 190-03296-00, PDF 185 to 194). DOM-free.
import type { MfdController } from "../../mfd-controller.js";
import type { MfdPage } from "../../mfd/page.js";
import type { Airport } from "../../nav.js";
import type { MapPoint } from "../../map.js";
import { firstRow } from "../../ui-model.js";
import { CYAN, NEAR_WHITE, LINE_GRAY, PANEL_GRAY, W, t, esc, safeNum, groupBox, hiText, arrowSel, scrollBar, fontW, valUnit } from "../kit.js";
import { symbol } from "../map-draw.js";

export type PageDraw = (c: MfdController, page: MfdPage) => string;
/** The page area. */
export const AREA = { x: 150, y: 55, w: 874, h: 678 } as const;
/** Text under the cursor (hiText) with its box fitted to the measured text. */
export const hi = (x: number, y: number, s: string, size: number, anchor = "start", w = fontW(s, size)) => hiText(x, y, s, size, anchor, w);
export { esc };
const rwyDim = (v: unknown) => {
  const n = safeNum(v, NaN);
  return Number.isFinite(n) && n >= 0 ? n : 0;
};
/** No-data underscores with an en space between each, so they read as dashes, not one underline ("__._" to "_ _._"). */
export const gaps = (s: string) => s.replace(/_ ?(?=_)/g, "_\u2002");
/** The right-hand panel's gray, from x to the screen's edge. */
export const panel = (x: number) => `<rect x="${x}" y="${AREA.y}" width="${W - x}" height="${AREA.h}" fill="${PANEL_GRAY}"/>`;

/** The data panel right of the page's map: group boxes at x 732, 288 wide; R is the right edge for values. */
export const PX = 732, PW = 288, R = PX + PW - 12;
export const pbox = (y: number, h: number, title: string, body = "") => groupBox({ x: PX, y, w: PW, h, title, body });
/** Escaped data text (no-data underscores spaced), under the cursor (cyan box, black text) when `on`. */
export const curText = (x: number, y: number, s: string, size: number, on: boolean, ink = CYAN, anchor = "start") =>
  on ? hi(x, y, gaps(s), size, anchor, fontW(gaps(s), size)) : t(x, y, gaps(s), size, ink, anchor);
/** Text cut to about w units. */
export const fit = (s: string, size: number, w: number) => {
  let out = s;
  while (out.length > 1 && fontW(out, size) > w) out = out.slice(0, -1);
  return out;
};
/** A distance in nm with one decimal, the unit smaller. */
export const nm = (x: number, y: number, d: number | null | undefined, size = 20) => valUnit(x, y, d == null ? gaps("__._") : d.toFixed(1), size, "NM", Math.round(size * 0.7), NEAR_WHITE);
/** Frequency capsule, right edge at xr, text baseline y; cyan under the cursor. */
export const freqPill = (xr: number, y: number, f: string, cursor = false, size = 17) => {
  const w = fontW(f, size) + 12;
  return `<rect x="${+(xr - w).toFixed(1)}" y="${y - size + 1}" width="${+w.toFixed(1)}" height="${size + 5}" rx="${(size + 5) / 2}" fill="${cursor ? CYAN : "#000000"}" stroke="${LINE_GRAY}"/>` +
    t(+(xr - w / 2).toFixed(1), y, f, size, cursor ? "#000000" : NEAR_WHITE, "middle");
};
/**
 * A waypoint entry (Direct To, WPT - Airport Information), 60 tall from top y at content left x, all cyan 18: the
 * identifier (markup, so a cursor or speller can show), the symbol 114 in at 90% and raised 4, the city 142 in, and the
 * facility name on the second line 4 in. `w`: the room for the city and name.
 */
export function wptEntry(x: number, y: number, w: number, id: string, p: MapPoint | undefined, city: string, name: string) {
  const sx = x + 124, sy = y + 11;
  return id + (p ? `<g transform="translate(${sx} ${sy}) scale(.9) translate(${-sx} ${-sy})">${symbol(p, sx, sy)}</g>` : "") +
    t(x + 142, y + 21, fit(city, 18, w - 142), 18, CYAN) + t(x + 4, y + 51, fit(name, 18, w - 4), 18, CYAN);
}
/** An airport as a map point, for its symbol. */
export const aptPoint = (a: Airport): MapPoint => ({ id: a.id, type: "APT", lat: a.lat, lon: a.lon });

/** A runway's surface as the Runways box names it: hard, turf, or nothing when unknown. */
// The NXi's surface types (p.147: Hard, Turf, Sealed, Gravel, Dirt, Soft, Unknown, Water) from the published surface.
const SURFACE_TYPES: [RegExp, string][] = [[/ASP|CON|PEM|BIT|PAV|HARD/i, "HARD"], [/TURF|GRASS/i, "TURF"], [/GRAV|GRVL/i, "GRAVEL"], [/DIRT/i, "DIRT"], [/WATER/i, "WATER"], [/SOFT|SAND/i, "SOFT"]];
export const surfaceName = (s = "") => { const t = SURFACE_TYPES.find(([re]) => re.test(s)); return t ? `${t[1]} SURFACE` : ""; };

/** Runways box (PDF 185), 96 tall: the runway with arrows toward the others and its surface, then its size. */
export function runwaysBox(y: number, a: Airport | undefined, rwy: number, cursor: boolean) {
  const r = a?.runways[rwy], n = a?.runways.length ?? 0, L = PX + 20;
  const m = r ? arrowSel(L, y + 33, r.id, 20, { left: rwy > 0, right: rwy < n - 1, cursor, w: fontW(r.id, 20) }) + t(R, y + 33, surfaceName(r.surface), 20, "#ffffff", "end") +
    `<text x="${PX + 17}" y="${y + 61}" style="fill:#ffffff"><tspan font-size="20">${rwyDim(r.length)}</tspan><tspan font-size="14">FT</tspan><tspan font-size="20"> x ${rwyDim(r.width)}</tspan><tspan font-size="14">FT</tspan></text>` : "";
  return pbox(y, 96, "Runways", m);
}

/** Frequencies box: label and capsule per row, 28 apart, `rows` shown, scrolled to `sel`, the capsule under the cursor when `cursor`. */
export function freqsBox(y: number, h: number, rows: number, freqs: { FreqLabel: string; Freq: string }[], sel: number, cursor: boolean) {
  const top = firstRow(sel, freqs.length, rows);
  let m = freqs.slice(top, top + rows).map((f, i) => {
    const by = y + 31 + i * 28;
    return t(PX + 8, by, fit(f.FreqLabel, 19, 170), 19, NEAR_WHITE) + freqPill(R, by, f.Freq, cursor && top + i === sel);
  }).join("");
  if (freqs.length > rows) m += scrollBar(PX + PW - 5, y + 8, y + h - 6, top / freqs.length, (top + rows) / freqs.length);
  return pbox(y, h, "Frequencies", m);
}

/**
 * The waypoint submenu (Direct To, Waypoint Information; Pilot's Guide p.205): a small popup, top left at (x, y), 10
 * under the identifier and 8 right of it. A 2-unit light border, corners 9, round a black panel: the list's name between
 * green arrows (the small knob changes it; under the cursor until the large knob moves into the list), a rule, then 7
 * waypoints, white, the one under the cursor highlighted; NONE when empty.
 */
export function submenuBox(x: number, y: number, sub: { type: number; onList: boolean; items: string[]; sel: number }): string {
  const rows = 7, top = firstRow(sub.sel, sub.items.length, rows), shown = sub.items.slice(top, top + rows), L = x + 15, cx = x + 81, cy = y + 22, ly = y + 41;
  const title = ["Flight Plan", "Nearest", "Recent", "User", "Airway"][sub.type] ?? "", tw = fontW(title, 19) / 2 + 2;
  let m = `<rect x="${x + 1}" y="${y + 1}" width="160" height="221" rx="9" fill="#3c3c3c" stroke="#c8c8c8" stroke-width="2"/><rect x="${x + 6}" y="${y + 6}" width="150" height="211" rx="6" fill="#000000"/>` +
    `<path d="M${+(cx - tw - 12).toFixed(1)} ${cy}l10 -7v14ZM${+(cx + tw + 12).toFixed(1)} ${cy}l-10 -7v14Z" fill="#00dc00"/>` +
    (sub.onList ? t(cx, y + 29, title, 19, "#ffffff", "middle") : hi(cx, y + 29, title, 19, "middle")) + `<path d="M${x + 12} ${y + 38}H${x + 150}" stroke="#dcdcdc" stroke-width="2"/>`;
  m += shown.length ? shown.map((it, i) => (sub.onList && top + i === sub.sel ? hi(L, ly + 19 + i * 24, it, 20) : t(L, ly + 19 + i * 24, it, 20))).join("") : t(L, ly + 19, "NONE", 20);
  if (sub.items.length > rows) m += scrollBar(x + 147, ly, ly + rows * 24, top / sub.items.length, (top + rows) / sub.items.length);
  return m;
}
