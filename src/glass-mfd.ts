// Glass MFD for the browser: the FG1000 MFD's surround and page groups (Nasal/MFDPages/Surround), engine strip
// (Nasal/EIS/EIS.nas) and pages (Nasal/MFDPages/*, see src/mfd/), Copyright 2018 Stuart Buchanan, ported to
// TypeScript. GPL-2.0-or-later. The behavior is MfdController's (mfd-controller.ts); this is FG1000's drawing of it.
//
// FlightGear draws the map with its own Canvas map layers and navigation database. Here the map draws only the points
// it is given, with the symbols and styles of the FG1000 layers (Nasal/canvas/map/*.symbol.nas,
// NavigationMapStyles.nas) and the ownship icon from FG1000/Icons/APSmodel.svg.
import NAV_MAP from "./svg/nav-map.js";
import EIS from "./svg/eis.js";
import { EisStrip } from "./eis.js";
import SURROUND from "./svg/surround-mfd.js";
import PAGE_SVGS from "./svg/mfd-pages.js";
import { buildDisplay, type DisplayOptions } from "./display.js";
import { Page, setAttr } from "./page.js";
import { panMarkup, panProject } from "./pan.js";
import { drawMap, mapGroup, orientationLabel, profileView, rangeLabel, type MapGeometry } from "./map.js";
import { Surround } from "./surround.js";
import { bezelInput, type Input } from "./bezel.js";
import { Highlighter, NS } from "./ui.js";
import { dataBar } from "./aux-pages.js";
import { MfdController, type MfdState } from "./mfd-controller.js";
import type { MfdPage } from "./mfd/page.js";
import { makePages } from "./mfd/fg1000/pages.js";
import type { PageDraw } from "./mfd/fg1000/page.js";

export type { Engine, MfdState } from "./mfd-controller.js";

/** The pan info bar's text size, px. */
const PAN_FONT = 18;

export interface MfdOptions extends DisplayOptions {
  /** Called when a bezel input changes the state (range, radios, flight plan, and the shared knob values). */
  onChange?: (patch: Partial<MfdState>) => void;
  /** Called with a scheduler message (AUX - UTILITY) when it comes due; give it to the PFD's `alerts`. */
  onScheduler?: (message: string) => void;
}

// Constants.nas MAP_FULL and MAP_PARTIAL: header 56 px, footer 25 px, engine strip 150 px, data display 300 px; the
// map's range is 689/2 px (NavMap.nas) either way.
const MAP_FULL: MapGeometry = { x: 150, y: 56, w: 874, h: 687, cx: 587, cy: 399.5, px: 344.5 };
/** Profile View's window, along the bottom of the full map; and the profile's total width, nm. shortcut: the en
 * route width always (the Pilot's Guide narrows it by flight phase, which the MFD does not know). */
const PROFILE = { x: 150, y: 573, w: 874, h: 170 };
const PROFILE_WIDTH = 4;
const MAP_PARTIAL: MapGeometry = { x: 150, y: 56, w: 574, h: 687, cx: 437, cy: 399.5, px: 344.5 };
// Surround.showMenu: the selected group and page, and the rest.
// v13 trainer: the page group window shows the selected page in cyan and the rest in white (FG1000: lilac and grey).
const MENU_SELECTED = "#00ffff";
const MENU_OTHER = "#ffffff";

/** The MFD: `MfdController`'s behavior, drawn in FG1000's SVG. */
export class GlassMfd {
  readonly svg: SVGSVGElement;
  private c: MfdController;
  private eis: EisStrip;
  private nav: Page;
  private surround: Surround;
  /** Releases the bezel's input handlers and gestures. */ private unbezel = () => {};
  private raw: Page;
  private map: SVGGElement;
  private mapPartial: SVGGElement;
  /** Pan mode's pointer and info bar, over the full map. */ private panLayer: SVGGElement;
  /** Profile View's window, and the range box it pushes up. */ private profile: SVGGElement;
  private rangeBox: SVGGElement;
  private frame: SVGTextElement;
  /** Each page's and window's drawing, by its model. */ private pages: Map<MfdPage, PageDraw>;
  /** Once a second: the Utility page's trip statistics, and the AUX pages' clocks. */ private clock: ReturnType<typeof setInterval>;
  private hl = new Highlighter();

  /** The container must be visible: layout is measured once here. */
  constructor(container: HTMLElement, private options: MfdOptions = {}) {
    const { svg, screen } = buildDisplay(container, [NAV_MAP, ...Object.values(PAGE_SVGS), SURROUND, EIS], "Multi-function display", options);
    this.svg = svg;
    this.c = new MfdController({
      draw: () => this.draw(), onChange: (patch) => this.options.onChange?.(patch), onInput: (i) => this.options.onInput?.(i),
      onScheduler: (m) => this.options.onScheduler?.(m),
      panWindow: (p) => {
        const g = this.pages.get(p)?.panWindow?.geom ?? MAP_FULL;
        return { w: g.w, h: g.h, px: g.px, bar: PAN_FONT * 2.7 };
      },
    });
    this.eis = new EisStrip(new Page(screen, "EIS"), this.c.engine);
    this.nav = new Page(screen, "NavigationMap");
    this.surround = new Surround(screen);
    this.raw = new Page(screen, "");

    // The map sits above its black background and below the range/orientation legend.
    this.map = mapGroup(screen, this.nav.el("Legend")!, MAP_FULL);
    this.mapPartial = mapGroup(screen, this.nav.el("Legend")!, MAP_PARTIAL);
    this.panLayer = mapGroup(screen, this.nav.el("Legend")!, MAP_FULL);
    this.profile = mapGroup(screen, this.nav.el("Legend")!, { ...PROFILE, cx: 0, cy: 0, px: 0 });
    // The range box (not the orientation box, in the same group) moves above Profile View.
    this.rangeBox = document.createElementNS(NS, "g");
    const box = this.nav.el("Legend")!.querySelector("rect")!;
    box.before(this.rangeBox);
    this.rangeBox.append(box, this.nav.el("RangeDisplay")!);
    // Pages with no data source (weather, terrain, AUX) show their title and this line, under the surround.
    this.frame = document.createElementNS(NS, "text");
    for (const [k, v] of Object.entries({ x: "587", y: "110", "text-anchor": "middle", fill: "#ffffff", "font-size": "22", "font-family": "'Liberation Sans',Arial,sans-serif" })) {
      this.frame.setAttribute(k, v);
    }
    let surround: Node = this.raw.el("PageTitle")!;
    while (surround.parentNode !== screen) surround = surround.parentNode!;
    screen.insertBefore(this.frame, surround);
    addSystemSetupTab(this.raw);
    const c = this.c;
    this.pages = makePages({
      c, hl: this.hl,
      drawMap: (g, geom, center, preview, up) => drawMap(g, { ...c.state, center, preview, up, airways: c.airways() }, geom, c.ui.dcltr),
    }, screen);
    this.clock = setInterval(() => this.c.tick(), 1000);
    if (options.bezel) this.unbezel = bezelInput(svg, (i) => this.input(i), options.afcsKeys ?? true);
    this.c.set({});
  }

  /** Stops the page menu timers. Call when the display is removed. */
  destroy(): void {
    clearInterval(this.clock);
    this.c.destroy();
    this.surround.destroy();
    this.unbezel();
  }

  private input(i: Input) {
    this.c.input(i);
  }

  /** Merge new values into the state and redraw. */
  set(patch: Partial<MfdState>): void {
    this.c.set(patch);
  }

  /** Everything, from the controller's state and view. */
  private draw() {
    const c = this.c;
    const s = c.state;
    const u = c.ui;
    for (const r of ["nav", "com"] as const) if (this.surround.sel[r] !== u.sel[r]) this.surround.toggle(r);
    this.drawPageGroups();
    for (const [m, d] of this.pages) d.show(m === c.groupPage || m === c.window);
    const page = c.current;
    const base = c.base;
    this.surround.setRadios(s.radios, s.cdiSource === "NAV1" ? 1 : s.cdiSource === "NAV2" ? 2 : null, s.comMic);
    this.surround.setFailed(s.failed);
    this.surround.setVolume("Nav", s.navVolume);
    this.surround.setVolume("Comm", s.comVolume);
    const keys = c.softkeys();
    this.surround.setSoftkeys(keys.map((k) => k.label), keys.map((k) => !!k.lit), keys.map((k) => !!k.dim));
    this.surround.setPageTitle(page.title); // a page's softkeys may change its title (the airport page's APR)
    this.updateHeader(s);
    this.eis.paint(s.engine, u.menu);
    // NavigationMap.ondisplay / ondisplayPartial: the full map, the map beside a page's data, or none.
    const mode = base.navMap;
    // Profile View: the navigation map page's (Pilot's Guide), with the PROFILE key or the PAGE MENU.
    const profile = mode === "full" && base.name === "NavigationMap" && !!u.layers.PROFILE;
    this.nav.show("Group", mode !== null);
    this.map.style.display = mode === "full" ? "inline" : "none";
    this.mapPartial.style.display = mode === "partial" ? "inline" : "none";
    if (mode) {
      this.nav.tf("Legend", { tx: mode === "partial" ? MAP_PARTIAL.w - MAP_FULL.w : 0 });
      this.nav.text("RangeDisplay", rangeLabel(s.range));
      this.nav.text("OrientationDisplay", orientationLabel(s.orientation));
      const pan = mode === "full" ? u.pan : null;
      const center = pan?.center ?? base.center() ?? undefined;
      const prof = profile && profileView(s.alt, s.range);
      const profilePath = prof ? { nm: prof.nm, width: PROFILE_WIDTH, ticks: prof.nm >= 4 ? prof.ticks.map((t) => t.nm) : [] } : undefined;
      drawMap(mode === "full" ? this.map : this.mapPartial, { ...s, center, up: pan?.up, trackVector: mode === "full" ? u.trackVector : 0, airways: c.airways(), profilePath, nearestLine: base.nearestLine() ?? undefined }, mode === "full" ? MAP_FULL : MAP_PARTIAL, u.dcltr);
    }
    this.drawProfile(profile);
    this.drawPan(mode === "full");
    const under = this.pages.get(base)!;
    this.frame.textContent = under.frame();
    if (base !== page) under.draw();
    this.pages.get(page)!.draw();
  }

  // Surround.showMenu / hideMenu: the page group window, the selected group and page in it.
  private drawPageGroups() {
    const v = this.c.pageGroupView();
    v.groups.forEach((g, gi) => {
      const sel = gi === v.group;
      this.raw.show(g.group, v.visible && sel);
      this.raw.show(g.label, v.visible);
      if (!v.visible) return;
      this.color(g.label, MENU_OTHER);
      if (sel) g.pages.forEach((p, pi) => this.color(p, pi === v.page ? MENU_SELECTED : MENU_OTHER));
    });
  }

  private color(id: string, c: string) {
    const e = this.raw.el(id);
    if (e) for (const t of [e, ...e.querySelectorAll<SVGElement>("text, tspan")]) t.style.fill = c;
  }

  /** Pan mode: the pointer, and the info bar across the top of the map (layout from the v13 trainer, drawn here). */
  private drawPan(full: boolean) {
    const c = this.c;
    const w = this.pages.get(c.groupPage)!.panWindow ?? { geom: MAP_FULL, layer: this.panLayer };
    const pan = full || w.layer !== this.panLayer ? c.ui.pan : null;
    if (w.layer !== this.panLayer) this.panLayer.style.display = "none";
    w.layer.style.display = pan ? "inline" : "none";
    if (!pan) return;
    const start = pan.from && panProject(pan, pan.from, c.panView());
    w.layer.innerHTML = panMarkup(pan, c.panInfo(), w.geom, PAN_FONT, start);
  }

  // Profile View (Pilot's Guide; FG1000 has none): a window under the navigation map with an altitude scale, the
  // aircraft at its altitude, and the distance scale, half the map range. shortcut: no terrain or obstacle data, so
  // the window is empty of terrain; our own layout.
  private drawProfile(on: boolean) {
    this.profile.style.display = on ? "inline" : "none";
    setAttr(this.rangeBox, "transform", on ? `translate(0 ${-PROFILE.h})` : "");
    if (!on) return;
    const s = this.c.state;
    const p = profileView(s.alt, s.range);
    const { x, y, w, h } = PROFILE;
    const font = `font-family:'Liberation Sans Narrow','Arial Narrow',sans-serif;font-stretch:condensed;font-size:16px`;
    const text = (t: string, tx: number, ty: number, anchor: string, fill = "#ffffff") => `<text x="${tx}" y="${ty}" fill="${fill}" text-anchor="${anchor}" style="${font}">${t}</text>`;
    let out = `<rect x="${x + 0.5}" y="${y + 0.5}" width="${w - 1}" height="${h - 1}" fill="#000000" stroke="#ffffff"/>`;
    if (!p) {
      this.profile.innerHTML = out + text("PROFILE NOT AVAILABLE", x + w / 2, y + h / 2 + 6, "middle");
      return;
    }
    const [l, r, top, bot] = [x + 60, x + w - 20, y + 12, y + h - 28];
    const altY = (ft: number) => bot - ((ft - p.bottom) / (p.step * 4)) * (bot - top);
    for (let i = 0; i <= 4; i++) {
      const ft = p.bottom + i * p.step;
      out += `<line x1="${l}" y1="${altY(ft)}" x2="${r}" y2="${altY(ft)}" stroke="#404040"/>` + text(String(ft), l - 6, altY(ft) + 5, "end");
    }
    out += `<line x1="${l}" y1="${bot}" x2="${r}" y2="${bot}" stroke="#ffffff"/>`;
    for (const t of p.ticks) {
      const tx = l + (t.nm / p.nm) * (r - l);
      out += `<line x1="${tx}" y1="${bot}" x2="${tx}" y2="${bot + 6}" stroke="#ffffff"/>` + text(t.label, tx, bot + 22, t.nm === 0 ? "start" : t.nm === p.nm ? "end" : "middle");
    }
    // The aircraft, seen from the side, at its altitude.
    const ay = altY(Math.min(s.alt, p.bottom + p.step * 4));
    out += `<path d="M ${l} ${ay - 6} L ${l + 18} ${ay} L ${l} ${ay + 6} Z" fill="#ffffff" stroke="#000000"/>`;
    this.profile.innerHTML = out;
  }

  // Surround.updateHeaderData, MFD half: FG1000's GS, DTK, TRK, ETE, or the fields AUX - SYSTEM SETUP picks.
  private updateHeader(s: MfdState) {
    const setup = this.c.ui.setup;
    const fields = setup.dataBar.map((f) => [f, dataBar(f, s, this.c.now(), setup)]);
    fields.forEach(([label, value], i) => {
      this.surround.p.text(`Header${i + 1}Label`, label);
      this.surround.p.text(`Header${i + 1}Value`, value);
    });
  }
}

export { ete } from "./aux-pages.js";

/** AUX - SYSTEM SETUP in the AUX page group's tab menu, after GPS STATUS (Pilot's Guide; FG1000's menu has no such
 * line). The box grows up a line, as the NRST group's taller box does. */
function addSystemSetupTab(raw: Page) {
  const gps = raw.el("GPSStatus");
  const box = raw.el("AuxPageGroup")?.querySelector("rect");
  if (!gps || !box) return;
  const LINE = 16.13;
  box.setAttribute("y", String(Number(box.getAttribute("y")) - LINE));
  box.setAttribute("height", String(Number(box.getAttribute("height")) + LINE));
  // Only elements with their own y move; a tspan without one follows its text.
  const shift = (e: Element, d: number) => e.hasAttribute("y") && e.setAttribute("y", String(Number(e.getAttribute("y")) + d));
  for (const id of ["TripPlanning", "Utility", "GPSStatus"]) {
    for (const e of [raw.el(id)!, ...raw.el(id)!.querySelectorAll("tspan")]) shift(e, -LINE);
  }
  const t = gps.cloneNode(true) as SVGTextElement;
  for (const e of [t, ...t.querySelectorAll("tspan")]) {
    e.removeAttribute("id");
    shift(e, LINE);
  }
  t.id = "SystemSetup";
  t.querySelector("tspan")!.textContent = "SYSTEM SETUP";
  gps.after(t);
}
