// FG1000's drawing of the MFD's windows: Nasal/MFDPages/DirectTo and its WaypointSubmenuGroup (Copyright 2018 Stuart
// Buchanan), ported to TypeScript under GPL-2.0-or-later, redrawn as the v13 trainer's windows; and the PAGE MENU, PROC,
// MAP SETUP and the flight plan's tool window in the trainer's style (FG1000 has no art for them).
import { deg3, ownMatrix } from "../../page.js";
import { mapGroup, type MapGeometry } from "../../map.js";
import { SETUP_GROUPS } from "../../map-setup.js";
import { PROC_MENU } from "../../procedures.js";
import { firstRow } from "../../ui-model.js";
import { CYAN, ListView, NS, drawIdEntry, type Highlighter } from "../../ui.js";
import type { Page } from "../../page.js";
import { MapPageDraw, PageDraw, type MfdDraw } from "./page.js";
import { INFO_MAP } from "./wpt.js";
import { aprPanel, brg, cursorBoxes, dis, panelText, tabbedBox, trainerWindow, windowRect, PANEL_GREY, WINDOW_BG, WINDOW_FRAME } from "./panel.js";
import { SHORTCUTS, type DirectToPage, type PageMenuPage, type ProceduresPage, type WaypointSubmenu } from "../windows.js";
import type { MapSetupPage } from "../map.js";
import type { FplToolPage } from "../fpl.js";

// The two windows use the same background rect, but WaypointEntry translates its map up by 64.7 px.
// Read the drawing's own transform even when the window is hidden and its layout box is empty.
export function waypointMap(screen: SVGGElement, name: string): MapGeometry {
  const bg = screen.querySelector<SVGRectElement>(`[id="${name}Map-bg"]`)!;
  const m = ownMatrix(bg.parentNode as SVGGElement);
  const x = bg.x.baseVal.value + m.e, y = bg.y.baseVal.value + m.f;
  const w = bg.width.baseVal.value, h = bg.height.baseVal.value;
  return { x, y, w, h, cx: x + w / 2, cy: y + h / 2, px: h / 2 };
}

// DefaultStyle SCROLL_AVAILABLE / SCROLL_UNAVAILABLE: the arrows beside the list name.
const SCROLL_AVAILABLE = "#80ffff";
const SCROLL_UNAVAILABLE = "#eeeeee";

/** The waypoint submenu of DIRECT TO and WAYPOINT ENTRY (WaypointSubmenuGroup). */
export class SubmenuDraw {
  private list: ListView;

  constructor(private p: Page) {
    this.list = new ListView(p, ["WaypointSubmenuScroll"], 4, "WaypointSubmenuScroll", false, {
      trough: "WaypointSubmenuScrollTrough", thumb: "WaypointSubmenuScrollThumb",
    });
  }

  draw(v: ReturnType<WaypointSubmenu["view"]>, hl: Highlighter) {
    this.p.show("WaypointSubmenuGroup", v.open);
    if (!v.open) return;
    this.p.text("WaypointSubmenuSelect", SHORTCUTS[v.type]);
    hl.set(this.p.el("WaypointSubmenuSelect"), !v.onList);
    const arrow = (id: string, on: boolean) => {
      const e = this.p.el(id);
      for (const x of e ? [e, ...e.querySelectorAll<SVGElement>("*")] : []) x.style.fill = x.style.stroke = on ? SCROLL_AVAILABLE : SCROLL_UNAVAILABLE;
    };
    arrow("WaypointSubmenuSelectLeft", v.type > 0);
    arrow("WaypointSubmenuSelectRight", v.type < SHORTCUTS.length - 1);
    this.list.draw(v.items.map((id) => ({ WaypointSubmenuScroll: id })), v.onList, hl, { sel: v.sel });
  }
}

export class DirectToDraw extends MapPageDraw<DirectToPage> {
  private sub = new SubmenuDraw(this.p);

  constructor(d: MfdDraw, model: DirectToPage, screen: SVGGElement) {
    super(d, model, screen, waypointMap(screen, model.name));
    trainerWindow(this.root);
  }

  draw() {
    const v = this.model.view();
    const p = v.point;
    const hl = this.d.hl;
    drawIdEntry(this.p, v.entry, p?.id ?? v.id ?? "_____", v.crsr && !v.onActivate && !v.sub.open, hl);
    const apt = v.airport;
    this.p.text("Name", p ? (p.name ?? "").toUpperCase() : "");
    this.p.text("City", (apt?.city ?? p?.city ?? "").toUpperCase());
    this.p.text("Region", apt?.region ?? p?.region ?? "");
    this.p.text("LocationBRG", brg(v.crs));
    this.p.text("LocationDIS", dis(v.dist));
    this.p.text("Course", v.crs === null ? "___°" : deg3(v.crs));
    this.p.text("VNVAlt", "_____");
    this.p.text("VNVOffset", "+0");
    for (const id of ["Course0", "Course1", "Course2", "VNVAlt0", "VNVAlt1", "VNVAlt2", "VNVAlt3", "VNVAlt4", "VNVOffset0", "VNVOffset1"]) this.p.show(id, false);
    this.sub.draw(v.sub, hl);
    hl.set(this.p.el("Activate"), v.onActivate);
    this.drawOwnMap();
  }
}

export class ProceduresDraw extends PageDraw<ProceduresPage> {
  private mapG: SVGGElement;
  private panel: SVGGElement;
  private drawn = "";

  constructor(d: MfdDraw, model: ProceduresPage, screen: SVGGElement, after: Element) {
    super(d, model, screen);
    const g = document.createElementNS(NS, "g");
    g.id = "Page-Procedures";
    g.style.display = "none";
    const style = `font-family:'Liberation Sans Narrow','Arial Narrow',sans-serif;font-stretch:condensed`;
    const text = (id: string, x: number, y: number, fill = "#ffffff", size = 19.35, anchor = "start") =>
      `<text id="Procedures${id}" x="${x}" y="${y}" fill="${fill}" text-anchor="${anchor}" style="${style};font-size:${size}px"></text>`;
    const label = (t: string, y: number, fill = CYAN) => `<text x="874" y="${y}" fill="${fill}" text-anchor="middle" style="${style};font-size:19.35px">${t}</text>`;
    let menu = "";
    for (let i = 0; i < PROC_MENU.length; i++) menu += text(`Menu${i}`, 740, 130 + i * 30);
    // v13 trainer: LOAD? or ACTIVATE? on an approach the GPS may not fly asks first; the question is drawn with the flow.
    const ask = ["- NOT APPROVED FOR GPS -", "GPS guidance is for", "monitoring only."].map((t, i) => label(t, 300 + i * 30, "#ffffff")).join("") +
      text("Question", 874, 390, "#ffffff", 19.35, "middle");
    // The loading page covers the page under it, from the engine strip to the screen's right edge.
    g.innerHTML =
      `<g id="ProceduresSelect"><rect x="150" y="53.5" width="874" height="690" fill="#000000"/><g id="ProceduresPanel"/></g>` +
      `<g id="ProceduresMenu">${windowRect(725, 54, 309, 105 + PROC_MENU.length * 30, PANEL_GREY)}` +
      `${label("PROCEDURES", 85, "#ffffff")}${tabbedBox(730.5, 106, 289, PROC_MENU.length * 30 + 10, "OPTIONS")}${menu}</g>` +
      `<g id="ProceduresAsk"><rect x="734.5" y="270" width="290" height="190" style="fill:#000000;stroke:${WINDOW_FRAME};stroke-width:1"/>` +
      `${ask}${text("Yes", 834, 440, "#ffffff", 22, "middle")}${text("No", 914, 440, "#ffffff", 22, "middle")}</g>`;
    after.after(g);
    this.root = g;
    this.panel = this.p.el("Panel") as SVGGElement;
    this.mapG = mapGroup(screen, this.panel, INFO_MAP);
  }

  draw() {
    const v = this.model.view();
    const hl = this.d.hl;
    this.p.show("Menu", v.under === "menu");
    this.p.show("Select", v.under === "select");
    this.p.show("Ask", v.view === "ask");
    for (let i = 0; i < PROC_MENU.length; i++) {
      // The trainer draws available items cyan and the rest grey.
      this.p.text(`Menu${i}`, PROC_MENU[i], v.enabled[i] ? CYAN : "#808080");
      hl.set(this.p.el(`Menu${i}`), v.view === "menu" && v.crsr && i === v.item);
    }
    this.p.text("Question", v.question);
    this.p.text("Yes", "YES");
    this.p.text("No", "NO");
    hl.set(this.p.el("Yes"), v.view === "ask" && v.yes);
    hl.set(this.p.el("No"), v.view === "ask" && !v.yes);
    if (v.under !== "select") return;
    const apt = v.airport;
    const l = v.loading!;
    // The panel only when it changed (the MFD draws many times a second in flight); the map always, the aircraft moves.
    const panel = aprPanel(l, apt?.use ?? "", (apt?.name ?? "").toUpperCase(), l);
    if (panel !== this.drawn) {
      this.panel.innerHTML = this.drawn = panel;
      cursorBoxes(this.panel);
    }
    this.d.drawMap(this.mapG, INFO_MAP, apt, l.points);
  }
}

const MENU_ROWS = 8;
const menuText = (t: string, x: number, y: number, anchor = "start", id = "") =>
  `<text ${id && `id="PageMenu${id}"`} x="${x}" y="${y}" fill="#ffffff" text-anchor="${anchor}" style="font-size:19.35px">${t}</text>`;

export class PageMenuDraw extends PageDraw<PageMenuPage> {
  private frameDrawn = "";

  constructor(d: MfdDraw, model: PageMenuPage, screen: SVGGElement, after: Element) {
    super(d, model, screen);
    const g = document.createElementNS(NS, "g");
    g.id = "Page-PageMenu";
    g.style.display = "none";
    let rows = "";
    for (let i = 0; i < MENU_ROWS; i++) rows += menuText("", 744, 150 + i * 27, "start", `Option${i}`);
    g.innerHTML = `<g id="PageMenuFrame"/>` + rows;
    after.after(g);
    this.root = g;
  }

  draw() {
    const v = this.model.view();
    // v13 trainer: the window fits its options
    const bottom = 120.5 + Math.min(Math.max(v.options.length, 1), MENU_ROWS) * 27 + 12;
    const frame = windowRect(725, 54, 309, bottom + 28, WINDOW_BG) + menuText("PAGE MENU", 874, 82, "middle") +
      tabbedBox(734.5, 120.5, 290, bottom - 120.5, "OPTIONS") +
      menuText("Press the FMS CRSR knob to", 874, bottom + 37, "middle") + menuText("return to base page", 874, bottom + 62, "middle");
    if (frame !== this.frameDrawn) this.root!.querySelector("#PageMenuFrame")!.innerHTML = this.frameDrawn = frame;
    const top = firstRow(v.at, v.options.length, MENU_ROWS);
    for (let i = 0; i < MENU_ROWS; i++) {
      const o = v.options[top + i];
      this.p.text(`Option${i}`, o?.label ?? "", o?.enabled ? CYAN : "#808080");
      this.d.hl.set(this.p.el(`Option${i}`), !!o && top + i === v.at, { x: 738, w: 283 });
    }
  }
}

const SETUP_ROWS = Math.max(...SETUP_GROUPS.map((g) => g.rows.length));

export class MapSetupDraw extends PageDraw<MapSetupPage> {
  constructor(d: MfdDraw, model: MapSetupPage, screen: SVGGElement, after: Element) {
    super(d, model, screen);
    const g = document.createElementNS(NS, "g");
    g.id = "Page-MapSetup";
    g.style.display = "none";
    const style = `font-family:'Liberation Sans Narrow','Arial Narrow',sans-serif;font-stretch:condensed;font-size:19.35px`;
    const text = (t: string, x: number, y: number, anchor = "start", id = "", fill = "#ffffff") =>
      `<text ${id && `id="MapSetup${id}"`} x="${x}" y="${y}" fill="${fill}" text-anchor="${anchor}" style="${style}">${t}</text>`;
    let rows = "";
    for (let i = 0; i < SETUP_ROWS; i++) rows += text("", 738, 196 + i * 27, "start", `Label${i}`) + text("", 1012, 196 + i * 27, "end", `Value${i}`, CYAN);
    // v13 trainer: the group in a box of its own, the settings' labels on the window and their values in a black column.
    g.innerHTML =
      windowRect(725, 54, 309, 688, PANEL_GREY) + text("MAP SETUP", 874, 82, "middle") +
      tabbedBox(734.5, 112.5, 290, 34, "GROUP") + text("", 744, 137, "start", "Group", CYAN) +
      `<rect x="886.5" y="172.5" width="138" height="${SETUP_ROWS * 27 + 12}" style="fill:#000000;stroke:${WINDOW_FRAME};stroke-width:1"/>` +
      text("Press the FMS CRSR knob to", 874, 700, "middle") + text("return to base page", 874, 725, "middle") + rows;
    after.after(g);
    this.root = g;
  }

  draw() {
    const v = this.model.view();
    const g = SETUP_GROUPS[v.group];
    const s = v.settings;
    const hl = this.d.hl;
    this.p.text("Group", g.name);
    hl.set(this.p.el("Group"), v.at === -1, { x: 738, w: 283 });
    for (let i = 0; i < SETUP_ROWS; i++) {
      const r = g.rows[i];
      this.p.text(`Label${i}`, r?.label ?? "", r?.step ? "#ffffff" : "#a8abae"); // dim, readable on the grey window
      this.p.text(`Value${i}`, r?.step ? r.value!(s) : "");
      hl.set(this.p.el(`Value${i}`), i === v.at);
    }
  }
}

/** The tool window over the flight plan, in MAP SETUP's style. */
export class FplToolDraw extends PageDraw<FplToolPage> {
  private g: SVGGElement;

  constructor(d: MfdDraw, model: FplToolPage, screen: SVGGElement, after: Element) {
    super(d, model, screen);
    const g = document.createElementNS(NS, "g");
    g.id = "Page-FplTool";
    g.style.display = "none";
    after.after(g);
    this.root = this.g = g;
  }

  draw() {
    const text = panelText;
    const rows = this.model.view().rows;
    let out = windowRect(725, 54, 309, rows.length * 27 + 89, WINDOW_BG);
    rows.forEach((r, i) => {
      const y = i === 0 ? 82 : 100 + i * 27;
      if (r.title) {
        out += text(r.label, 874, y, "middle", "#ffffff");
        return;
      }
      const onLabel = !!r.cur && r.value === undefined;
      out += text(r.label, 744, y, "start", onLabel ? "#000000" : r.dim ? "#808080" : "#ffffff", onLabel);
      if (r.value !== undefined) out += text(r.value, 1014, y, "end", r.cur ? "#000000" : CYAN, r.cur);
    });
    const y = 100 + rows.length * 27 + 10;
    this.g.innerHTML = out + text("Press the FMS CRSR knob to", 874, y, "middle", "#ffffff") + text("cancel", 874, y + 25, "middle", "#ffffff");
    cursorBoxes(this.g);
  }
}
