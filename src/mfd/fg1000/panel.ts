// What the FG1000 MFD's page drawings share: FG1000's text formats (MFDPage.setTextElementBearing, Distance, NavFreq,
// MagVar; FG1000 Nasal/MFDPages/MFDPage.nas, Copyright 2018 Stuart Buchanan, GPL-2.0-or-later) and the windows and boxes
// drawn in code in the v13 trainer's style, for pages and windows FG1000 has no SVG for.
import { clamp, deg3 } from "../../page.js";
import { nmValue } from "../../nav.js";
import { CYAN, NS, esc } from "../../ui.js";
import type { Setup } from "../../aux-pages.js";
import type { AprInfo, AprRow } from "../../apr-info.js";

// MFDPage.setTextElementBearing / Distance / NavFreq / MagVar
// Three digits, 360 for north (Nav III Figures 5-37, 5-40, 5-44: 080°, 029°).
export const brg = (b: number | null | undefined) => (b == null ? "___°" : deg3(b));
export const dis = (d: number | null | undefined) => (d == null ? "___nm" : `${nmValue(d)}nm`);
export const navFreq = (f: string | undefined) => (f ? Number(f).toFixed(2) : "___.__");
export const magVar = (v: number | undefined) => (v == null ? "" : v < 0 ? `${Math.round(-v)}°W` : `${Math.round(v)}°E`);

// The code-drawn windows' text: Map Setup's style.
const PANEL_FONT = `font-family:'Liberation Sans Narrow','Arial Narrow',sans-serif;font-stretch:condensed;font-size:19.35px`;
export const panelText = (t: string, x: number, y: number, anchor: string, fill: string, cur = false) =>
  `<text ${cur ? "data-cur " : ""}x="${x}" y="${y}" fill="${fill}" text-anchor="${anchor}" style="${PANEL_FONT}">${esc(t)}</text>`;

/** Puts the cursor's cyan box behind each `data-cur` text in `g`, measured once drawn. */
export function cursorBoxes(g: SVGGElement) {
  for (const t of g.querySelectorAll<SVGTextElement>("text[data-cur]")) {
    const b = t.getBBox();
    const box = document.createElementNS(NS, "rect");
    for (const [k, v] of Object.entries({ x: b.x - 2, y: b.y - 1, width: b.width + 4, height: b.height + 2, fill: CYAN })) box.setAttribute(k, String(v));
    t.before(box);
  }
}

// v13 trainer's MFD windows: a menu (PAGE MENU) dark grey, a full-height window (MAP SETUP, PROCEDURES, DIRECT TO) mid
// grey, both in a light grey frame, with black boxes under stepped titles. FG1000 draws black windows with grey tabs.
export const WINDOW_BG = "#24282c";
export const PANEL_GREY = "#5f6266";
export const WINDOW_FRAME = "#c0c0c0";
/** A window at x, y, w by h filled `fill`, in the trainer's frame: light grey with a darker bevel inside. */
export const windowRect = (x: number, y: number, w: number, h: number, fill: string) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" style="fill:${fill};stroke:${WINDOW_FRAME};stroke-width:3"/>` +
  `<rect x="${x + 2.5}" y="${y + 2.5}" width="${w - 5}" height="${h - 5}" style="fill:none;stroke:#404040;stroke-width:1"/>`;
/** A black box at x, y, w by h, `title` at its top left: the left side rises to the title's middle and a tick after
 * the title steps down to the top edge (v13 trainer). */
export const tabbedBox = (x: number, y: number, w: number, h: number, title: string) => {
  const end = x + 12 + title.length * 8.5; // Saira Semi Condensed capitals at 14.5px
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" style="fill:#000000;stroke:none"/>` +
    `<path d="M${x},${y + h}V${y - 9}H${x + 5}M${end},${y - 9}V${y}H${x + w}V${y + h}H${x}" style="fill:none;stroke:${WINDOW_FRAME};stroke-width:1"/>` +
    `<text x="${x + 8}" y="${y - 3}" fill="#ffffff" style="font-family:'Liberation Sans',sans-serif;font-size:14.5px">${esc(title)}</text>`;
};
/** Redraws an FG1000 window page (DIRECT TO, waypoint entry) as the trainer's: its background (#181818) grey in the
 * trainer's frame, and each box's title tab (a #4b4b4b or #1a3030 rect across the box's top edge) a stepped title above
 * the box, as tabbedBox draws one. Other grey rects (map labels, the waypoint submenu) take the window grey. */
export function trainerWindow(root: SVGGElement | null) {
  if (!root) return;
  const n = (e: Element | null, k: string) => Number(e?.getAttribute(k));
  const has = (e: Element, fill: RegExp) => fill.test(e.getAttribute("style") ?? "");
  const rects = [...root.querySelectorAll<SVGRectElement>("rect")];
  const texts = [...root.querySelectorAll<SVGTextElement>("text")];
  for (const e of root.querySelectorAll<SVGElement>("rect, path"))
    if (has(e, /fill:#181818/)) Object.assign(e.style, { fill: PANEL_GREY, stroke: WINDOW_FRAME, strokeWidth: "3" });
  for (const tab of rects) {
    if (!has(tab, /fill:#(4b4b4b|1a3030)/)) continue;
    const [x, y, w, h] = ["x", "y", "width", "height"].map((k) => n(tab, k));
    // A tab is title-high; the waypoint submenu, also #4b4b4b, is not.
    const box = h <= 25 ? rects.find((b) => has(b, /fill:#000000/) && n(b, "x") < x && Math.abs(n(b, "y") - (y + h / 2)) < 3) : undefined;
    const title = texts.find((t) => {
      const at = t.hasAttribute("x") ? t : t.querySelector("tspan");
      return n(at, "x") >= x && n(at, "x") <= x + w && n(at, "y") >= y && n(at, "y") <= y + h;
    });
    if (!box || !title) {
      if (has(tab, /fill:#4b4b4b/)) tab.style.fill = PANEL_GREY;
      continue;
    }
    const [bx, by] = [n(box, "x"), n(box, "y")];
    const at = title.hasAttribute("x") ? title : title.querySelector("tspan")!;
    tab.style.display = "none";
    title.setAttribute("transform", `translate(${bx + 8 - n(at, "x")} ${by - 3 - n(at, "y")})`);
    Object.assign(title.style, { fontSize: "14.5px", stroke: "none" });
    const end = bx + 12 + (title.textContent ?? "").length * 8.5; // as tabbedBox
    tab.insertAdjacentHTML("afterend", `<path d="M${bx},${by}V${by - 9}H${bx + 5}M${end},${by - 9}V${by}" style="fill:none;stroke:${WINDOW_FRAME};stroke-width:1"/>`);
  }
}

/**
 * Draws WPT - APPROACH, DEPARTURE or ARRIVAL INFORMATION's window from `AprInfo.view` (our own layout: FG1000 has no
 * such page). Boxes are fixed, so the sequence box gets what is left. An approach has its transitions and minimums; a
 * departure or arrival one-row RUNWAY and TRANSITION fields in their place (a departure's runway first, an arrival's
 * transition) and a longer sequence. With `ask`, the loading page's: the sequence box shorter, LOAD? (and an
 * approach's ACTIVATE?) under it.
 */
export function aprPanel(v: ReturnType<AprInfo["view"]>, use: string, name: string, ask?: { load: boolean; activate: boolean }): string {
  let out = windowRect(725, 54, 309, 688, PANEL_GREY);
  const box = (title: string, y: number, n: number) => {
    out += tabbedBox(730.5, y, 289, n * 26 + 16, title);
    return (i: number) => y + 30 + i * 26;
  };
  // A list scrolled to keep the cursor (or the selected, or the first row) in view.
  const list = (title: string, y: number, n: number, rows: AprRow[], fill: (r: AprRow) => string) => {
    const row = box(title, y, n);
    const at = Math.max(0, rows.findIndex((r) => r.cur || r.sel));
    const top = clamp(at - n + 1, 0, Math.max(0, rows.length - n));
    rows.slice(top, top + n).forEach((r, i) => {
      out += panelText(r.label, 740, row(i), "start", r.cur ? "#000000" : fill(r), r.cur);
      if (r.role) out += panelText(r.role, 1010, row(i), "end", r.cur ? "#000000" : "#ffffff");
    });
  };
  const apt = box("AIRPORT", 77, 2);
  out += panelText(v.apt, 740, apt(0), "start", v.aptCur ? "#000000" : CYAN, v.aptCur) + panelText(use, 1010, apt(0), "end", CYAN) +
    panelText(name, 740, apt(1) - 2, "start", "#ffffff");
  list({ APR: "APPROACHES", SID: "DEPARTURES", STAR: "ARRIVALS" }[v.kind], 166, 5, v.approaches, (r) => (r.dim ? "#808080" : CYAN));
  if (v.kind === "APR") {
    list("TRANSITIONS", 338, 3, v.transitions, () => CYAN);
    const min = box("MINIMUMS", 458, 1);
    out += panelText(v.min.mode, 740, min(0), "start", v.min.cur ? "#000000" : CYAN, v.min.cur) +
      panelText(v.min.alt, 1010, min(0), "end", v.min.altCur ? "#000000" : v.min.mode === "OFF" ? "#808080" : CYAN, v.min.altCur);
    // shortcut: the loading page's sequence shows its first 5 fixes (it is not a cursor stop there); the map shows them all.
    list("SEQUENCE", 524, ask ? 5 : 7, v.sequence, () => "#ffffff");
  } else {
    const fields: [string, AprRow[]][] = [["RUNWAY", v.runways], ["TRANSITION", v.transitions]];
    if (v.kind === "STAR") fields.reverse();
    fields.forEach(([title, rows], i) => list(title, 338 + i * 66, 1, rows, () => CYAN));
    list("SEQUENCE", 470, ask ? 7 : 9, v.sequence, () => "#ffffff");
  }
  if (ask) out += panelText("LOAD?", 874, 696, "middle", ask.load ? "#000000" : "#ffffff", ask.load);
  if (ask && v.kind === "APR") out += panelText("ACTIVATE?", 874, 726, "middle", ask.activate ? "#000000" : "#ffffff", ask.activate);
  return out;
}

// AUX pages drawn in the approach window's style (FG1000 has none): boxes down two columns of the whole page.
export interface PanelRow { label: string; value?: string; mid?: string; cur?: "label" | "mid" | "value"; dim?: boolean; /** The value's, cyan by default. */ color?: string }
export interface PanelBox { title: string; rows: PanelRow[] }
/** A box of what this package does not carry out, grey. */
export const greyBox = (title: string, rows: [string, string][]): PanelBox => ({ title, rows: rows.map(([label, value]) => ({ label, value, dim: true })) });

/** `boxes` stacked down a column at x, w wide, from y. */
export function panelColumn(x: number, w: number, y: number, boxes: PanelBox[], rowH = 23): string {
  let out = "";
  for (const b of boxes) {
    out += tabbedBox(x + 0.5, y + 0.5, w, b.rows.length * rowH + 12, b.title);
    b.rows.forEach((r, i) => {
      const ry = y + 24 + i * rowH; // centered in the box: Saira sits lower than Liberation
      const fill = (on: boolean, normal: string) => (on ? "#000000" : r.dim ? "#808080" : normal);
      out += panelText(r.label, x + 10, ry, "start", fill(r.cur === "label", r.cur === "label" ? CYAN : "#ffffff"), r.cur === "label");
      if (r.mid !== undefined) out += panelText(r.mid, x + w * 0.62, ry, "end", fill(r.cur === "mid", CYAN), r.cur === "mid");
      if (r.value !== undefined) out += panelText(r.value, x + w - 10, ry, "end", fill(r.cur === "value", r.color ?? CYAN), r.cur === "value");
    });
    y += b.rows.length * rowH + 12 + 30;
  }
  return out;
}

/** DD-MMM-YY in the clock's time zone. */
export function dateText(ms: number, s: Setup) {
  const date = new Date(ms + (s.timeFormat === "UTC" ? 0 : s.offset * 60_000));
  return `${String(date.getUTCDate()).padStart(2, "0")}-${date.toLocaleString("en-US", { month: "short", timeZone: "UTC" }).toUpperCase()}-${String(date.getUTCFullYear()).slice(2)}`;
}

/** A page's own window down the right side, in the approach window's style; `g` redrawn only when it changed. */
export function sidePanel(g: SVGGElement, boxes: PanelBox[], drawn: string, extra = ""): string {
  const out = windowRect(725, 54, 309, 688, PANEL_GREY) + panelColumn(730, 289, 75, boxes) + extra;
  if (out !== drawn) {
    g.innerHTML = out;
    cursorBoxes(g);
  }
  return out;
}
