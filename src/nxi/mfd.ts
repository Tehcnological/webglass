// The G1000 NXi MFD: the MFD's behavior (MfdController) with the NXi page groups and softkeys (mfd-profile.ts) and
// drawing (mfd-draw.ts and mfd-pages/), from the G1000 NXi Pilot's Guide (190-03296-00). Same options, inputs and state
// as GlassMfd. Each change redraws the screen as markup; only the layers whose markup changed are replaced.
import { buildDisplay } from "../display.js";
import { bezelInput, type Input } from "../bezel.js";
import { MfdController, type MfdState } from "../mfd-controller.js";
import type { MfdOptions } from "../glass-mfd.js";
import type { MfdPage } from "../mfd/page.js";
import { dataBar as dataField } from "../aux-pages.js";
import { eisView } from "../eis.js";
import { DEFS, SCREEN_STYLE, t, NEAR_WHITE, type SoftkeyDraw } from "./kit.js";
import { MFD_DEFS, mfdLayers, engineDraw, pageGroupWindow, leanStrip, systemStrip } from "./mfd-draw.js";
import { NXI_MFD, NXI_TITLES, NXI_PAGE_NAMES, NXI_OPTIONAL, SOFTKEY_TIMEOUT_S, softkeyRevert } from "./mfd-profile.js";
import type { NxiKey } from "./profile.js";
import { MAP_PAGES, MAP_FULL, MAP_VSD } from "./mfd-pages/map.js";
import { WPT_PAGES } from "./mfd-pages/wpt.js";
import { NRST_PAGES } from "./mfd-pages/nrst.js";
import { AUX_PAGES } from "./mfd-pages/aux-group.js";
import { FPL_PAGES, FPL_WINDOWS, FPL_MAP } from "./mfd-pages/fpl.js";
import { WINDOWS } from "./mfd-pages/windows.js";
import { oriented } from "./map-draw.js";
import type { PageDraw } from "./mfd-pages/page.js";

let units = 0;
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
/** Each page's drawing by page name; a page with none shows its title and No Data. */
const PAGES: Record<string, PageDraw> = { ...MAP_PAGES, ...WPT_PAGES, ...NRST_PAGES, ...AUX_PAGES, ...FPL_PAGES };
/** The windows over a page by name. */
const WIN: Record<string, PageDraw> = { ...WINDOWS, ...FPL_WINDOWS };

export class NxiMfd {
  readonly svg: SVGSVGElement;
  private c: MfdController;
  private layer: SVGGElement;
  private tag: string;
  private shown: string[] = [];
  private clock: ReturnType<typeof setInterval>;
  private idle?: ReturnType<typeof setTimeout>;
  private unbezel = () => {};

  constructor(container: HTMLElement, private options: MfdOptions = {}) {
    const { svg, screen } = buildDisplay(container, [], "Multi-function display", options);
    this.svg = svg;
    this.tag = `nxi-m${++units}-`;
    screen.classList.add("nxi-screen");
    screen.insertAdjacentHTML("beforeend", `${SCREEN_STYLE}<defs>${this.scope(DEFS + MFD_DEFS)}</defs><g></g>`);
    this.layer = screen.lastElementChild as SVGGElement;
    this.c = new MfdController({
      draw: () => this.draw(), onChange: (p) => this.options.onChange?.(p), onInput: (i) => this.options.onInput?.(i),
      onScheduler: (m) => this.options.onScheduler?.(m),
      // A heading-up map's center sits low: the pan limits are worked out about it, as a window twice its lower part.
      panWindow: (p) => {
        const m = oriented(p.pans ? FPL_MAP : this.c.ui.layers.PROFILE && p.name === "NavigationMap" ? MAP_VSD : MAP_FULL, this.c.state), h = 2 * (m.y + m.h - m.cy);
        return { w: m.w, h, px: m.px, bar: 40 + h / 2 - (m.cy - m.y) };
      },
    }, NXI_MFD);
    this.clock = setInterval(() => this.c.tick(), 1000);
    if (options.bezel) this.unbezel = bezelInput(svg, (i) => this.input(i), options.afcsKeys ?? true);
    this.c.set({});
  }

  destroy(): void {
    clearInterval(this.clock);
    clearTimeout(this.idle);
    this.c.destroy();
    this.unbezel();
  }

  input(i: Input): void {
    this.c.input(i);
    // A softkey level goes back one after 45 s with no input, as the NXi PFD's (Pilot's Guide p.21).
    clearTimeout(this.idle);
    this.idle = setTimeout(() => softkeyRevert(this.c) && this.c.set({}), SOFTKEY_TIMEOUT_S * 1000);
  }

  set(patch: Partial<MfdState>): void {
    this.c.set(patch);
  }

  private scope(markup: string) {
    return markup.replace(/(url\(#|id=")nxi-/g, `$1${this.tag}`);
  }

  private draw() {
    // A speed-only update changes the data bar, not the map's thousand-odd nodes: leave unchanged layers in place.
    const layers = mfdLayers(this.view()).map((m) => this.scope(m));
    if (this.layer.childElementCount !== layers.length) this.layer.innerHTML = layers.map(() => "<g></g>").join("");
    layers.forEach((m, i) => {
      if (m !== this.shown[i]) this.layer.children[i].innerHTML = m;
    });
    this.shown = layers;
  }

  /** The frame's draw state: radios, data bar, title, engine strip, the page, windows and softkeys. */
  view() {
    const c = this.c, s = c.state, u = c.ui;
    const base = c.base, page = c.current, win = c.window;
    const r = s.radios;
    const e = s.engine;
    const engine = engineDraw(e);
    const fields = u.setup.dataBar.map((f) => {
      const v = dataField(f, s, c.now(), u.setup), m = v.match(/^(.*?)([a-zA-Z]+)$/);
      // Units as the NXi writes them: knots are KT.
      return (m && /\d/.test(m[1]) ? [f, m[1], m[2].toUpperCase().replace(/^KTS$/, "KT")] : [f, v]) as [string, string, string?];
    });
    const draw = PAGES[base.name];
    const popups: string[] = [];
    if (win && win !== base && WIN[win.name]) popups.push(WIN[win.name](c, win));
    const g = c.pageGroupView();
    if (g.visible) {
      const grp = g.groups[g.group];
      popups.push(pageGroupWindow(g.groups.map((x) => x.label), grp.label, grp.pages.map((p) => ({ name: NXI_PAGE_NAMES[p] ?? p, dim: NXI_OPTIONAL.has(p) })), g.page));
    }
    return {
      nav: { stby: [r.nav1.standby.toFixed(2), r.nav2.standby.toFixed(2)], act: [r.nav1.active.toFixed(2), r.nav2.active.toFixed(2)], ident: [esc(r.nav1.id), esc(r.nav2.id)],
        cdi: s.cdiSource === "NAV1" ? 1 : s.cdiSource === "NAV2" ? 2 : 0, tune: u.sel.nav, failed: [!!s.failed.nav1, !!s.failed.nav2] },
      com: { act: [r.com1.active.toFixed(3), r.com2.active.toFixed(3)], stby: [r.com1.standby.toFixed(3), r.com2.standby.toFixed(3)], tune: u.sel.com, failed: [!!s.failed.com1, !!s.failed.com2], mic: s.comMic === undefined ? 1 : s.comMic },
      // The title names the page underneath: a window over it (Direct To, Procedures, a menu) leaves it.
      fields, title: nxiTitle(base) ?? base.title,
      // Engine > Lean and System (and its GAL REM level) show their pages in the strip, worked out by the shared engine calculator.
      engine, eis: "normal" as const, eisBand: eisView(u.menu) === "lean" ? leanStrip(e, c.engine.lean) : eisView(u.menu) === "system" ? systemStrip(e, c.engine.fuel, u.menu === "galrem") : undefined,
      page: draw ? draw(c, base) : noData(),
      popups,
      softkeys: c.softkeys().map((k): SoftkeyDraw => {
        const key = k as NxiKey;
        return { label: esc(key.label), value: key.value, state: key.dim ? "disabled" : key.lit && !key.pill ? "lit" : undefined, pill: key.pill ? (key.lit ? "on" : "off") : undefined };
      }),
    };
  }
}

/** The NXi title; a view that renames its page (the airport page's DP, STAR, APR; PROC's loading page) keeps its view's name. */
function nxiTitle(p: MfdPage): string | undefined {
  const t2 = NXI_TITLES[p.name];
  const view = p.title.match(/^(WPT|PROC) - (DEPARTURE|ARRIVAL|APPROACH) (INFORMATION|LOADING)$/);
  const cap = (w: string) => w[0] + w.slice(1).toLowerCase();
  return t2 && view ? `${view[1]} – ${cap(view[2])} ${cap(view[3])}` : t2;
}

/** A page this package has no data for. */
function noData(): string {
  return t(587, 400, "No Data", 22, NEAR_WHITE, "middle");
}

export type { MfdPage };
