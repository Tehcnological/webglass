// NXi MFD Map group pages: the Navigation Map (PDF 159) with pan mode and the Vertical Situation Display (PDF 226 to
// 229), and the Traffic Map (PDF 359) with its rings. Pages with no data source show their title and No Data. DOM-free.
import type { TrafficPage } from "../../mfd/map.js";
import type { MapData, MapGeometry } from "../../map.js";
import { TRAFFIC_RANGES, rangeLabel, mapPlan, mapUp } from "../../map.js";
import { panProject, type Pan, type panInfo } from "../../pan.js";
import { latLon, sameFix } from "../../nav.js";
import { CYAN, VAL_WHITE, AMBER, YELLOW, t, esc, safeAnchor, safeColor, safeNum, mapBox, northArrow, pol, fontW } from "../kit.js";
import { drawNxiMap, mapIndicators, oriented } from "../map-draw.js";
import { AREA, type PageDraw } from "./page.js";
import type { MfdController } from "../../mfd-controller.js";
import type { MfdPage } from "../../mfd/page.js";

/** The whole map, right of the engine strip; the range ring is half the distance to the top (Pilot's Guide p.157). */
export const MAP_FULL: MapGeometry = { x: AREA.x, y: AREA.y, w: AREA.w, h: AREA.h, cx: AREA.x + AREA.w / 2, cy: AREA.y + AREA.h / 2, px: AREA.h / 4 };
/** The map beside a page's data panel (WPT and NRST pages): the left part of the area. */
/** The map above the VSD: the strip takes the bottom 230 of the page, and the map re-centers in what is left. */
export const MAP_VSD: MapGeometry = { x: AREA.x, y: AREA.y, w: AREA.w, h: 448, cx: AREA.x + AREA.w / 2, cy: AREA.y + 224, px: 112 };
/** The map beside a page's data panel (WPT and NRST pages): the left part of the area. */
export const MAP_PARTIAL: MapGeometry = { x: AREA.x, y: AREA.y, w: 575, h: AREA.h, cx: AREA.x + 575 / 2, cy: AREA.y + AREA.h / 2, px: AREA.h / 4 };

const clip = (id: string, m: MapGeometry, body: string) =>
  `<clipPath id="nxi-${id}"><rect x="${m.x}" y="${m.y}" width="${m.w}" height="${m.h}"/></clipPath><g clip-path="url(#nxi-${id})"><rect x="${m.x}" y="${m.y}" width="${m.w}" height="${m.h}" fill="#000000"/>${body}</g>`;

/** The range as the range box shows it. */
export function rangeParts(r: number): [string, string] {
  const m = rangeLabel(r).match(/^([\d.]+)(\w+)$/);
  return m ? [m[1], m[2].toUpperCase()] : [rangeLabel(r), ""];
}

/** A box of bold text, top left at (x, y): black, 1-unit near-white border, corners 5 (traffic and pointer readouts). */
const infoBox = (x: number, y: number, w: number, h: number) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="5" fill="#000000" stroke="${VAL_WHITE}"/>`;
const bold = (x: number, y: number, s: string | number, size: number, fill: string, anchor = "start") =>
  `<text x="${safeNum(x)}" y="${safeNum(y)}" font-size="${safeNum(size)}" font-weight="bold" text-anchor="${safeAnchor(anchor)}" style="fill:${safeColor(fill)}">${esc(s)}</text>`;

/**
 * Pan mode on the NXi map (Pilot's Guide p.161): the pointer, an arrow to the upper left with its tip on the point, white
 * with a black outline and the colors swapped for the last tenth of each second; a crosshair on the map's center once
 * the map has moved; and a small readout at the top: distance and bearing from the aircraft (or the measuring start)
 * and the pointer's position.
 */
export function nxiPanMarkup(p: Pan, info: ReturnType<typeof panInfo>, m: MapGeometry, moved: boolean, start?: [number, number]): string {
  const [x, y] = [m.cx + p.x, m.cy + p.y];
  const line = start ? `<line x1="${m.cx + start[0]}" y1="${m.cy + start[1]}" x2="${x}" y2="${y}" stroke="#ffffff" stroke-width="2" stroke-dasharray="6 4"/>` : "";
  const cross = moved ? `<path d="M${m.cx - 5} ${m.cy}H${m.cx + 5}M${m.cx} ${m.cy - 5}V${m.cy + 5}" stroke="#000000" stroke-width="4"/><path d="M${m.cx - 5} ${m.cy}H${m.cx + 5}M${m.cx} ${m.cy - 5}V${m.cy + 5}" stroke="#ffffff" stroke-width="2"/>` : "";
  // No id, so display scoping leaves it alone; it starts with the document, so a redraw keeps the phase.
  const swap = (attr: string, a: string, b: string) => `<animate attributeName="${attr}" values="${a};${b}" keyTimes="0;0.9" calcMode="discrete" dur="1s" repeatCount="indefinite"/>`;
  const arrow = `<path transform="translate(${x - 1.1} ${y - 1.1})" d="M1.1 1.1L10.3 21.3L12.3 16.5L19.8 23.9L23.9 19.8L16.5 12.3L21.3 10.3Z" fill="#ffffff" stroke="#000000">` +
    swap("fill", "#ffffff", "#000000") + swap("stroke", "#000000", "#ffffff") + `</path>`;
  const [dv, du] = info.dis.match(/^([\d.]+)(\D*)$/)?.slice(1) ?? [info.dis, ""];
  const bx = m.x + 89, by = m.y + 1, ll = bx + 2 + 90 + 4 + 75 + 6, mid = by + 27;
  // The box ends 2 past the wider of latitude and longitude (bold, so a pixel more), with its border.
  const box = infoBox(bx, by, ll - bx + Math.max(fontW(latLon(info.lat, "N", "S"), 16), fontW(latLon(info.lon, "E", "W"), 16)) + 4, 42) +
    bold(bx + 3, mid, "DIS", 16, VAL_WHITE) + `<text x="${bx + 92}" y="${mid}" font-weight="bold" text-anchor="end" style="fill:${CYAN}"><tspan font-size="16">${esc(dv)}</tspan><tspan font-size="11">${esc(du)}</tspan></text>` +
    bold(bx + 96, mid, "BRG", 16, VAL_WHITE) + bold(bx + 171, mid, info.brg, 16, CYAN, "end") +
    bold(ll, by + 18, latLon(info.lat, "N", "S"), 16, CYAN) + bold(ll, by + 37, latLon(info.lon, "E", "W"), 16, CYAN);
  return line + cross + arrow + box;
}

/** The navigation map for a page, full or beside its data: what `base.navMap` asks for, centered where the page says. */
export function pageMap(c: MfdController, page: MfdPage, m0: MapGeometry, extra: Partial<MapData> = {}): string {
  const s = c.state, u = c.ui;
  // Pan mode moves the full map, or the page's own map on a page that pans (the flight plan page).
  const full = m0 === MAP_FULL || m0 === MAP_VSD, pan = full || page.pans ? u.pan : null;
  const center = pan?.center ?? page.center() ?? undefined;
  const md = { ...s, center, up: pan?.up, trackVector: full ? u.trackVector : 0, airways: c.airways(), nearestLine: page.nearestLine() ?? undefined, ...extra };
  const m = oriented(m0, md);
  let out = clip(full ? "map-full" : "map-partial", m, drawNxiMap(md, m, u.dcltr)) + mapIndicators(md, m, rangeParts(s.range));
  if (pan) out += nxiPanMarkup(pan, c.panInfo(), m, pan.center.lat !== s.lat || pan.center.lon !== s.lon, pan.from && panProject(pan, pan.from, c.panView()));
  return out;
}

/**
 * The VSD's scales (Pilot's Guide p.206): in Track mode the horizontal range is the map's; the altitude span is a third
 * of it in feet (1000 to 15000 ft) with the aircraft in the middle and the bottom no lower than -1000 ft; altitude
 * labels every `step`, at least a fifth of the span; distance labels at each quarter of the range, in feet as the range box.
 */
export function vsdScales(range: number, alt: number) {
  const span = Math.min(15000, Math.max(1000, (range * 1000) / 3));
  const step = [100, 200, 250, 500, 1000, 2000, 2500, 5000].find((s) => s >= span / 5) ?? 10000;
  // Feet below 0.4 nm, as the range box; two decimals below 1 nm so short ranges' quarters stay distinct.
  const ft = range < 0.4;
  const ticks = [0.25, 0.5, 0.75, 1].map((f) => {
    const d = range * f, r = Math.round(d);
    return ft ? String(Math.round(d * 6076.12)) : Math.abs(d - r) < 0.05 ? String(r) : String(+d.toFixed(range < 1 ? 2 : 1));
  });
  return { span, step, bottom: Math.max(-1000, alt - span / 2), ticks, unit: ft ? "FT" : "NM" };
}

/**
 * The Vertical Situation Display (Pilot's Guide p.206 to 209), a strip along the bottom of the page under the map: the
 * mode at the top left, an altitude scale on the left with a faint grid line at each label, distance labels along the
 * bottom, the selected altitude as a dashed cyan line with a block on the scale, and the aircraft seen from the side.
 * shortcut: Track mode only (no FPL mode's waypoints, VNV profile or TOD, as there is no vertical navigation), no terrain
 * (TERRAIN N/A) and no vertical track vector (the MFD has no vertical speed); add them with that data.
 */
function vsd(s: { range: number; alt: number; selectedAlt: number | null }): string {
  const X = AREA.x, Y = 503, L = X + 62, R = X + 876, T = Y + 22, B = Y + 212, v = vsdScales(s.range, s.alt);
  const yOf = (ft: number) => +(B - ((ft - v.bottom) / v.span) * (B - T)).toFixed(1);
  let out = `<rect x="${X + 0.5}" y="${Y + 0.5}" width="875" height="229" fill="#000000" stroke="#787878"/>`;
  for (let ft = Math.ceil(v.bottom / v.step) * v.step; ft <= v.bottom + v.span; ft += v.step) {
    const y = yOf(ft);
    out += `<path d="M${L} ${y}H${R}" stroke="#ffffff" stroke-opacity=".15"/>`;
    if (y - T >= 6 && B - y >= 2) out += t(X + 48, y + 5, ft, 15, "#ffffff", "end");
  }
  if (s.selectedAlt !== null && s.selectedAlt >= v.bottom && s.selectedAlt <= v.bottom + v.span) {
    const y = yOf(s.selectedAlt);
    out += `<path d="M${L} ${y}H${R}" stroke="${CYAN}" stroke-width="2" stroke-dasharray="8 6"/><rect x="${X + 50}" y="${y - 6}" width="8" height="12" fill="${CYAN}"/>`;
  }
  v.ticks.forEach((label, i) => {
    const x = Math.min(L + ((i + 1) / 4) * (R - L), R - 24);
    out += t(+x.toFixed(1), Y + 225, i === 3 ? `${label}${v.unit}` : label, 15, "#ffffff", "middle");
  });
  const a = Math.min(B, Math.max(T, yOf(s.alt)));
  return out + t(X + 4, Y + 16, "TRK", 15) + t(X + 870, Y + 16, "TERRAIN N/A", 15, YELLOW, "end") +
    `<path d="M${X + 76} ${a}L${X + 52} ${a - 7}L${X + 56} ${a}L${X + 52} ${a + 4}Z" fill="#ffffff" stroke="#000000"/>`;
}

export const MAP_PAGES: Record<string, PageDraw> = {
  NavigationMap(c, page) {
    return c.ui.layers.PROFILE ? pageMap(c, page, MAP_VSD) + vsd(c.state) : pageMap(c, page, MAP_FULL);
  },
  // Traffic Map (PDF 359), heading up: dashed rings at the range and half of it with marks every 30 degrees, the range
  // boxes on them at the lower left, the active flight plan and the aircraft in the middle; the orientation and north
  // arrow at the top left, the mode and altitude band at the top right, and STANDBY across the middle while standing by.
  // shortcut: no traffic source, so no targets are drawn.
  TrafficMap(c, page) {
    const v = (page as TrafficPage).view(), m = MAP_FULL, outer = TRAFFIC_RANGES[v.ri], R = +(m.h * 0.45).toFixed(1), s = c.state, plan = mapPlan(s);
    const md = { ...s, orientation: "HDG UP" as const, range: outer, points: s.points.filter((p) => plan.route.some((r) => sameFix(r, p))), airspaces: [], airways: [], trackVector: 0 };
    let out = clip("traffic", m, drawNxiMap(md, { ...m, px: R }));
    const ring = (r: number) => `<circle cx="${m.cx}" cy="${m.cy}" r="${r}" fill="none" stroke="#ffffff" stroke-width="2" stroke-dasharray="4 4"/>`;
    const mark = (r: number, a: number, k: number) => { const [x, y] = pol(m.cx, m.cy, r, a).split(" ").map(Number); return `<rect x="${x - k / 2}" y="${y - k / 2}" width="${k}" height="${k}" fill="#ffffff"/>`; };
    out += ring(R) + ring(R / 2);
    for (let a = 0; a < 360; a += 30) out += a % 90 ? mark(R, a, 5) : mark(R, a, 10) + mark(R / 2, a, 10);
    const rangeBox = (r: number, n: number) => { const [x, y] = pol(m.cx, m.cy, r, 225).split(" ").map(Number), w = fontW(n, 16) + fontW("NM", 11.2) + 7;
      return mapBox(+(x - w / 2).toFixed(1), +(y - 10.5).toFixed(1), n, "NM"); };
    out += rangeBox(R, outer) + (v.ri > 0 ? rangeBox(R / 2, TRAFFIC_RANGES[v.ri - 1]) : "");
    out += mapBox(m.x - 1, m.y + 1, "HDG UP") + northArrow(m.x + 36, m.y + 57, 64, -mapUp(md));
    // The top right column, 150 wide: operating mode, then altitude band.
    const col = (i: number, s1: string) => infoBox(873, m.y + 1 + i * 27, 150, 24) + bold(948, m.y + 20 + i * 27, s1, 18, "#ffffff", "middle");
    out += col(0, v.op ? "OPERATING" : "STANDBY") + col(1, v.alt === "UNREST" ? "UNRESTRICTED" : v.alt);
    if (!v.op) out += infoBox(m.cx - 62, m.cy - 60, 124, 36) + bold(m.cx, m.cy - 32, "STANDBY", 28, AMBER, "middle");
    return out;
  },
};
