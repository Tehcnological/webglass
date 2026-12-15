// The MFD's behavior, DOM-free: its state, the page groups and the page group window, the windows over the pages
// (PAGE MENU, DIRECT TO, PROC, WAYPOINT ENTRY, MAP SETUP and the flight plan's tool window), pan mode, the FMS knob and
// the window keys. A TypeScript port of FlightGear's FG1000 Surround.nas, SurroundController.nas and MFDPageController
// (Aircraft/Instruments-3d/FG1000/Nasal/MFDPages, Copyright 2018 Stuart Buchanan), GPL-2.0-or-later. The pages are in
// src/mfd/; FG1000's drawing of all of it is glass-mfd.ts and src/mfd/fg1000/, which read the view this exposes, so
// another skin can draw the same behavior.
import { centerBearing } from "./radio.js";
import { RADIOS, type RadioFailure } from "./surround.js";
import { adjust, type Input, type Knobs } from "./bezel.js";
import { AIRWAY_RANGE, DEFAULT_RANGE, mapUp, shownAirways, stepRange, type Airspace, type Airway, type DirectFrom, type MapPoint, type Orientation } from "./map.js";
import { PAN_WPT_PAGES, PanIdle, panInfo, panMeasureFrom, panMove, panStart, panTarget, panUnder, type PanView } from "./pan.js";
import { activeWaypoint, suspended, type Airport, type Procedure, type Station } from "./nav.js";
import { BLANK, IdSpeller, type Key } from "./ui-model.js";
import { setupDefaults } from "./aux-pages.js";
import { EngineCalc } from "./eis.js";
import { later, mod, type Later } from "./page.js";
import type { MenuOption } from "./page-menu.js";
import type { Cylinder } from "./lean.js";
import type { CdiSource } from "./pfd-controller.js";
import { CLASSIC_MFD } from "./profiles/classic.js";
import { planLimit } from "./fpl-tools.js";
import { MfdPage, type Checklist, type Mfd, type MfdUi, type MfdWindows } from "./mfd/page.js";
import { MapSetupPage, NavigationMapPage, TrafficPage } from "./mfd/map.js";
import { AirportInfoPage, NavInfoPage, UserWptPage } from "./mfd/wpt.js";
import { GpsStatusPage, SystemSetupPage, SystemStatusPage, TripPlanningPage, UtilityPage } from "./mfd/aux-group.js";
import { FlightPlanPage, FplToolPage, WaypointEntryPage } from "./mfd/fpl.js";
import { ChecklistPage } from "./mfd/lst.js";
import { NearestAirportsPage, NearestFrequenciesPage, NearestNavPage, NearestUserPage } from "./mfd/nrst.js";
import { DirectToPage, PageMenuPage, ProceduresPage } from "./mfd/windows.js";

export type { Checklist, MfdUi, MfdWindows } from "./mfd/page.js";
export { MfdPage } from "./mfd/page.js";

export interface Engine {
  rpm: number;
  /** Gallons per hour. */ fuelFlow: number;
  /** PSI. */ oilPressure: number;
  /** Degrees F. */ oilTemp: number;
  /** Exhaust gas temperature, 0 to 1 of the scale. */ egt: number;
  /** Inches of mercury. */ vacuum: number;
  /** Gallons. */ fuelLeft: number;
  /** Gallons. */ fuelRight: number;
  volts: number;
  engineHours: number;
  /** Four entries, cylinders 1 to 4 (the 172S's IO-360), degrees F: the LEAN page's EGT and CHT bars and lean assist.
   * Without it (or with another count) the LEAN page's bars all show `egt` and its values are dashed. */
  cylinders?: Cylinder[];
}

/** The knob values (`Knobs`) are not drawn on the MFD; its knobs change them, so a host can share them with a PFD. */
export interface MfdState extends Knobs {
  /** Audio panel COM MIC selection. Defaults to COM1, null when neither transceiver is selected. */ comMic?: 1 | 2 | null;
  /** Failed radio fields and heading validity for HDG sync. */ failed: Partial<Record<RadioFailure | "heading", boolean>>;
  /** Ground track, degrees. */ track: number;
  /** Knots. */ groundspeed: number;
  /** Desired track, degrees; null shows dashes. */ dtk: number | null;
  /** Time to the next waypoint, seconds; null shows dashes. */ ete: number | null;
  /** Aircraft position, decimal degrees. */ lat: number;
  lon: number;
  /** Magnetic variation, degrees east positive: bearings on the pages are magnetic. */ magVar: number;
  /** Map range, nm from the aircraft to the edge of the map's short side. */ range: number;
  /** NORTH UP, TRACK UP, DTK UP or HDG UP; MAP SETUP changes it and reports it. */ orientation: Orientation;
  /** Map symbols, and the VORs, NDBs and fixes the NRST and WPT pages list (`name`, `freq` and the rest fill in their details). */
  points: MapPoint[];
  airspaces: Airspace[];
  /** Airways for the map's AIRWAYS key; their fixes must be in `points`. */ airways: Airway[];
  /** For the NRST and WPT airport pages, DIRECT TO and PROC. */ airports: Airport[];
  /** ARTCC, FSS and weather frequencies for NRST - NEAREST FREQUENCIES. */ stations: Station[];
  /** Approaches, departures and arrivals PROC can load, for the airports in `airports`. */ procedures: Procedure[];
  /** Flight plan in order: ids of `points` or `airports`, or points of its own (approach fixes). FPL, DIRECT TO and PROC change it. */
  route: (string | MapPoint)[];
  /** Index into `route` of the active waypoint, or -1 for a loaded plan without an active leg. */ activeLeg: number;
  /** A direct leg's origin, with its own target when diverting off the plan. */ directFrom: DirectFrom | null;
  /** Vector-to-final is active (PROC): the active waypoint is the final approach fix, on the final course. */ vtf: boolean;
  /** Waypoint sequencing is suspended (the PFD's SUSP): set as the aircraft passes the approach's missed approach point, or while a hold is active. */ susp: boolean;
  /** AUX - SYSTEM SETUP's GPS CDI selection, reported through `onChange`: pass it to `GpsCdi` as `selected`. 0 AUTO, 1 2.0 nm, 2 1.0 nm, 3 0.3 nm. */ gpsCdi: number;
  /** Barometric minimums, feet; null is off. Not drawn here: PROC's approach loading sets them for the PFD (reported through `onChange`). */ minimums: number | null;
  engine: Engine;
  /** Which NAV shows green as the CDI source. */ cdiSource: CdiSource;
  /** Bearing to each NAV radio's station, magnetic (the PFD's `bearings` fit): CRS push sets the course to the CDI radio's. */
  bearings: Partial<Record<"NAV1" | "NAV2", { bearing: number }>>;
  /** For LST - CHECKLIST. */ checklists: Checklist[];
}

export const DEFAULTS: MfdState = {
  heading: 0, headingBug: 0, course: 0, baro: 29.92, alt: 0, selectedAlt: null, track: 0, groundspeed: 0, dtk: null, ete: null,
  lat: 0, lon: 0, magVar: 0, range: DEFAULT_RANGE, orientation: "NORTH UP",
  points: [], airspaces: [], airways: [], airports: [], stations: [], procedures: [], route: [], activeLeg: 1, directFrom: null, vtf: false, susp: false, gpsCdi: 0, minimums: null,
  engine: { rpm: 0, fuelFlow: 0, oilPressure: 0, oilTemp: 0, egt: 0, vacuum: 0, fuelLeft: 0, fuelRight: 0, volts: 0, engineHours: 0 },
  radios: RADIOS, navVolume: 0.5, comVolume: 0.5, navIdent: false, cdiSource: "NAV1", bearings: {}, checklists: [], failed: {},
};

/** Display settings the menus change, as FG1000 keeps them in the pages and their controllers. */
export function mfdUi(): MfdUi {
  return {
    group: 0, page: 0, shown: [0, 0], menuVisible: false, menu: "top", dcltr: 0, trackVector: 0, airways: 0, airwayRange: { ...AIRWAY_RANGE },
    layers: { TRAFFIC: false, PROFILE: false, TOPO: false, TERRAIN: false }, recent: [], pan: null, setup: setupDefaults(), sel: { nav: 1, com: 1 },
  };
}

/** The pages by name, as the profile's softkeys and PAGE MENUs see them. */
export interface MfdPageModels {
  NavigationMap: NavigationMapPage;
  TrafficMap: TrafficPage;
  AirportInfo: AirportInfoPage;
  IntersectionInfo: NavInfoPage;
  NDBInfo: NavInfoPage;
  VORInfo: NavInfoPage;
  UserWPTInfo: UserWptPage;
  TripPlanning: TripPlanningPage;
  Utility: UtilityPage;
  GPSStatus: GpsStatusPage;
  SystemSetup: SystemSetupPage;
  SystemStatus: SystemStatusPage;
  ActiveFlightPlanNarrow: FlightPlanPage;
  Checklist: ChecklistPage;
  NearestAirports: NearestAirportsPage;
  NearestIntersections: NearestNavPage;
  NearestNDB: NearestNavPage;
  NearestVOR: NearestNavPage;
  NearestUserWaypoints: NearestUserPage;
  NearestFrequencies: NearestFrequenciesPage;
  DirectTo: DirectToPage;
  Procedures: ProceduresPage;
  WaypointEntry: WaypointEntryPage;
  PageMenu: PageMenuPage;
  MapSetup: MapSetupPage;
  FplTool: FplToolPage;
}

/** By page name: what a profile gives each page, built from the page and the controller. */
export type PageFns<R> = { [K in keyof MfdPageModels]?: (p: MfdPageModels[K], c: MfdController) => R };

/** A page group: its name and label in the page group window, and its pages by name, in order. */
export interface PageGroup { group: string; label: string; pages: readonly string[] }

/**
 * A skin's page groups, softkeys and PAGE MENUs. The controller starts on the first group's first page; CLR held goes to
 * MapPageGroup's NavigationMap, FPL to FPLPageGroup's ActiveFlightPlanNarrow, pan mode's ENT to WPTPageGroup's pages.
 * The page models are the controller's, by name (`MfdPageModels`); a name it has no model for is a page with no data.
 */
export interface MfdProfile {
  /** Limit on pilot-entered waypoints, including procedures. Omit for no limit. */ maxWaypoints?: number;
  groups: readonly PageGroup[];
  /** Softkey menus shared by the pages, by `ui.menu` ("engine", "lean", "system", "galrem", "map"); "top" is the page's own. */
  menus: Record<string, (c: MfdController) => Key[]>;
  /** Each page's softkeys, left to right (up to twelve); `keys` for a page without. */
  pageKeys: PageFns<Key[]>;
  keys(c: MfdController): Key[];
  /** Each page's PAGE MENU options; a page without has none (MENU does nothing). */
  pageMenus: PageFns<MenuOption[]>;
  /** AUX - SYSTEM SETUP boxes the skin leaves out (`SETUP_FIELDS` box names); the cursor skips their fields. */
  setupHidden?: readonly string[];
}

/** What the controller needs from its host. All optional: without them it runs headless on the real clock. */
export interface MfdHost {
  /** Redraw from the view; set() calls it after every change. */ draw?(): void;
  /** A change the pilot made (see `MfdOptions.onChange`). */ onChange?(patch: Partial<MfdState>): void;
  /** Every input, before the controller acts on it. */ onInput?(i: Input): void;
  /** A scheduler message (AUX - UTILITY) as it comes due. */ onScheduler?(message: string): void;
  /** The map window pan mode moves over on `page` (the navigation map, or the page's own): its size and half width in
   * px, and the height its info bar covers. */
  panWindow?(page: MfdPage): { w: number; h: number; px: number; bar: number };
  later?: Later;
  /** Milliseconds, as Date.now. */ now?: () => number;
}

export class MfdController implements Mfd {
  state: MfdState = { ...DEFAULTS };
  readonly ui: MfdUi = mfdUi();
  /** The engine strip's lean assist and fuel calculator. */ readonly engine = new EngineCalc();
  /** The pages in the profile's groups. */ readonly groups: MfdPage[][];
  readonly windows: MfdWindows;
  readonly utility: UtilityPage;
  private pages = new Map<string, MfdPage>();
  /** DIRECT TO, PROC, WAYPOINT ENTRY or the PAGE MENU, over the page. */ private overlay: MfdPage | null = null;
  /** The page FPL goes back to: group and page names. */ private beforeFpl: [string, string] = ["MapPageGroup", "NavigationMap"];
  private timers: { menu?: () => void; load?: () => void } = {};
  /** Pan mode ends after a minute with no joystick input, and the map recenters. */
  private idle: PanIdle;
  /** After pan mode's ENT opened a WPT page: the page (group and page names) the push or CLR goes back to. */
  private panBack: [string, string] | null = null;
  private readonly later: Later;
  readonly now: () => number;

  constructor(private host: MfdHost = {}, readonly profile: MfdProfile = CLASSIC_MFD) {
    this.later = host.later ?? later;
    this.now = host.now ?? Date.now;
    this.idle = new PanIdle(() => {
      this.ui.pan = null;
      this.set({});
    }, this.later);
    this.utility = new UtilityPage(this, "Utility");
    this.groups = profile.groups.map((g) => g.pages.map((name) => this.make(name, g === profile.groups[0])));
    this.windows = {
      directTo: new DirectToPage(this, "DirectTo"), procedures: new ProceduresPage(this, "Procedures"), waypointEntry: new WaypointEntryPage(this, "WaypointEntry"),
      pageMenu: new PageMenuPage(this, "PageMenu"), mapSetup: new MapSetupPage(this, "MapSetup"), fplTool: new FplToolPage(this, "FplTool"),
    };
    this.groupPage.show(true);
  }

  private make(name: string, mapGroup: boolean): MfdPage {
    const p = ((): MfdPage => {
      switch (name) {
        case "NavigationMap": return new NavigationMapPage(this, name);
        case "TrafficMap": return new TrafficPage(this, name);
        case "NearestAirports": return new NearestAirportsPage(this, name);
        case "NearestVOR": return new NearestNavPage(this, name, "VOR");
        case "NearestNDB": return new NearestNavPage(this, name, "NDB");
        case "NearestIntersections": return new NearestNavPage(this, name, "FIX");
        case "NearestFrequencies": return new NearestFrequenciesPage(this, name);
        case "VORInfo": return new NavInfoPage(this, name, "VOR", 3);
        case "NDBInfo": return new NavInfoPage(this, name, "NDB", 3);
        case "IntersectionInfo": return new NavInfoPage(this, name, "FIX", 5);
        case "AirportInfo": return new AirportInfoPage(this, name);
        case "UserWPTInfo": return new UserWptPage(this, name);
        case "NearestUserWaypoints": return new NearestUserPage(this, name);
        case "Utility": return this.utility;
        case "SystemSetup": return new SystemSetupPage(this, name);
        case "TripPlanning": return new TripPlanningPage(this, name);
        case "GPSStatus": return new GpsStatusPage(this, name);
        case "SystemStatus": return new SystemStatusPage(this, name);
        case "Checklist": return new ChecklistPage(this, name);
        case "ActiveFlightPlanNarrow": return new FlightPlanPage(this, name);
      }
      // No data: the map pages keep the navigation map under their title.
      const p = new MfdPage(this, name);
      if (mapGroup) p.navMap = "full";
      return p;
    })();
    this.pages.set(name, p);
    return p;
  }

  get s() {
    return this.state;
  }

  page(name: string) {
    return this.pages.get(name);
  }

  /** The group's page on screen, under any window. */
  get groupPage(): MfdPage {
    return this.groups[this.ui.shown[0]][this.ui.shown[1]];
  }

  /** The window open over the page, or null. */
  get window(): MfdPage | null {
    return this.overlay;
  }

  /** The page the FMS knob and the window keys work on: the window, else the group's page. */
  get current(): MfdPage {
    return this.overlay ?? this.groupPage;
  }

  // NavigationMap.ondisplay / ondisplayPartial: the full map, the map beside a page's data, or none. DIRECT TO and
  // WAYPOINT ENTRY are windows over the page, which stays drawn, as is PROC's PROCEDURES menu (not its loading page).
  /** The page whose map and frame show: the window's, or for a window over the page (all but PROC's loading page), the page's. */
  get base(): MfdPage {
    const w = this.windows;
    const page = this.current;
    const windows: MfdPage[] = [w.directTo, w.waypointEntry, w.pageMenu, w.mapSetup, w.fplTool];
    return windows.includes(page) || (page === w.procedures && w.procedures.windowed) ? this.groupPage : page;
  }

  /** Stops the timers. */
  destroy(): void {
    this.timers.menu?.();
    this.timers.load?.();
    this.idle.stop();
  }

  input(i: Input) {
    this.host.onInput?.(i);
    const u = this.ui;
    // FG1000 defers page loads for half a second. Finish navigation before opening a window or taking the cursor,
    // otherwise the pending load can erase the pilot's next entry. A softkey belongs to the label still on screen.
    if (this.timers.load) {
      if (i.control === "SOFTKEY") {
        this.cancelLoad();
        [u.group, u.page] = u.shown;
        this.hideMenu();
      } else if (["DTO", "MENU", "PROC", "FPL", "FMS_CRSR", "ENT", "JOYSTICK_PRESS"].includes(i.control)) {
        this.loadPage();
      }
    }
    const page = this.current;
    switch (i.control) {
      case "NAV_TOGGLE":
      case "COM_TOGGLE": {
        // Pushing a tuning knob moves its box to the other radio (handleNavToggle, handleComToggle).
        const r = i.control === "NAV_TOGGLE" ? "nav" : "com";
        u.sel[r] = u.sel[r] === 1 ? 2 : 1;
        return this.set({});
      }
      case "SOFTKEY":
        // A softkey (APR, DP, ...) leaves the page as pan mode's ENT opened it: CLR is the page's own again.
        this.panBack = null;
        this.softkeys()[i.value - 1]?.act?.();
        return this.set({});
      case "RANGE":
        // NavMap.handleRange: clockwise zooms out. Pages with their own ranges (traffic) take it first.
        if (!page.range(i.value)) {
          if (u.pan && !this.overlay) u.pan = panTarget(u.pan, this.panView());
          this.change({ range: stepRange(this.state.range, i.value) });
        }
        return this.set({});
      case "FMS_OUTER":
      case "FMS_INNER":
        if (page.crsr && page.fms(i.control === "FMS_OUTER", i.value > 0 ? 1 : -1)) return this.set({});
        if (this.overlay) return;
        return this.pageGroups(i.control === "FMS_OUTER", i.value);
      case "CHAR":
        // A typed key: one clockwise turn of the small knob, which the identifier under the cursor takes as the key.
        if (!page.crsr || !page.typing()) return;
        IdSpeller.typed = String.fromCharCode(i.value);
        try {
          page.fms(false, 1);
        } finally {
          IdSpeller.typed = null; // never left for a later turn of the knob
        }
        return this.set({});
      case "FMS_CRSR":
        page.toggleCrsr();
        return this.set({});
      case "ENT":
        // Measuring (Pilot's Guide): ENT moves the start point to the pointer.
        if (u.pan?.from && !this.overlay) u.pan = panMeasureFrom(u.pan, this.panView());
        else if (!(u.pan && !this.overlay && this.panWaypoint())) page.ent();
        return this.set({});
      case "CLR":
        // Pilot's Guide: from the waypoint's page that pan mode's ENT opened, CLR goes back to the map.
        if (this.panBack && !this.overlay && !page.crsr) return this.go(...this.panBack);
        page.clr();
        return this.set({});
      case "CLR_HOLD":
        // MFDPageController.handleClearHold: back to the navigation map.
        return this.go("MapPageGroup", "NavigationMap");
      case "FPL": {
        // v13 trainer: FPL again goes back to the page shown before it ("Press the FPL key to view the previous page").
        const here = this.shownNames();
        if (here[1] === "ActiveFlightPlanNarrow") return this.overlay ? this.go(...here) : this.go(...this.beforeFpl);
        this.beforeFpl = here;
        return this.go("FPLPageGroup", "ActiveFlightPlanNarrow");
      }
      case "MENU": {
        // v13 trainer: MENU opens the page's PAGE MENU; MENU again closes it (the trainer then opens its DEMO MODE page,
        // a simulator setting, not ported).
        const menu = this.windows.pageMenu;
        const options = this.pageMenu(page);
        if (this.overlay === menu) menu.clr(); // back to the window it was opened over (DIRECT TO), as CLR goes
        else if (options) {
          menu.open(options, page.title, this.overlay);
          this.open(menu);
        }
        return this.set({});
      }
      case "JOYSTICK_PRESS":
        // v13 trainer: the push starts pan mode on the full navigation map (Pilot's Guide: and the flight plan page's
        // map); again ends it and recenters the map. From the WPT page pan mode's ENT opened, it goes back to the map.
        if (this.overlay) return;
        if (this.panBack) return this.go(...this.panBack);
        if (this.groupPage.navMap !== "full" && !this.groupPage.pans) return;
        u.pan = u.pan ? null : panStart(this.state, this.panView().up);
        return this.set({});
      case "JOYSTICK_HORIZONTAL":
      case "JOYSTICK_VERTICAL": {
        const pan = u.pan;
        if (!pan || this.overlay) return;
        const h = i.control === "JOYSTICK_HORIZONTAL";
        u.pan = panMove(pan, h ? i.value : 0, h ? 0 : i.value, this.panView());
        this.idle.moved();
        return this.set({});
      }
      case "DTO": {
        // The waypoint selected on the page or under the pan pointer, else the active one.
        const under = u.pan && !this.overlay ? this.panInfo().label : "MAP POINTER";
        const picked = page.selected() ?? (under !== "MAP POINTER" ? under : null);
        const id = picked ?? activeWaypoint(this.state)?.id ?? null;
        const row = picked ? (page instanceof FlightPlanPage ? page.sel : null) : this.state.activeLeg;
        this.open(this.windows.directTo);
        this.windows.directTo.open(id, row !== null && row >= 0 ? row : undefined);
        return this.set({});
      }
      case "PROC":
        // v13 trainer: PROC again closes the window.
        if (this.overlay === this.windows.procedures) {
          this.close();
          return this.set({});
        }
        this.open(this.windows.procedures);
        this.windows.procedures.open();
        return this.set({});
    }
    if (i.control === "HEADING_PRESS" && (this.state.failed.heading || !Number.isFinite(this.state.heading))) return;
    const toStation = i.control === "CRS_CENTER" ? centerBearing(this.state, u.sel.nav) : null;
    const patch = adjust(i, this.state, u.sel, toStation);
    if (patch) this.change(patch);
  }

  /** Apply a change the pilot made and report it. */
  change(patch: Partial<MfdState>, accepted?: () => void) {
    const warning = planLimit(this.profile.maxWaypoints, this.state.route, patch.route);
    if (warning) {
      this.open(this.windows.fplTool.ask(warning));
      return this.set({});
    }
    accepted?.();
    this.set(patch);
    this.host.onChange?.(patch);
  }

  /** Merge new values into the state and redraw. */
  set(patch: Partial<MfdState>): void {
    const s = (this.state = { ...this.state, ...patch });
    // SUSP as the aircraft passes the missed approach point, reported after the redraw; a host's own `susp` is not echoed
    // back. The MFD cannot see OBS and draws nothing for susp, so the PFD's value wins in a host that shares it.
    const report = suspended(s) !== s.susp && !("susp" in patch);
    s.susp = suspended(s);
    this.utility.util.tick(s.groundspeed, this.now());
    this.engine.update(s.engine, this.now());
    this.idle.sync(!!this.ui.pan);
    this.host.draw?.();
    if (report) this.host.onChange?.({ susp: s.susp });
  }

  /** Call once a second: the Utility page's trip statistics and scheduler, and a redraw of a page with a clock. */
  tick() {
    const now = this.now();
    this.utility.util.tick(this.state.groundspeed, now);
    for (const m of this.utility.sched.tick(now)) this.host.onScheduler?.(m);
    if (this.current.live || this.groupPage.live) this.set({}); // still under the PAGE MENU
  }

  /** The group and page names on screen. */
  private shownNames(): [string, string] {
    const [gi, pi] = this.ui.shown;
    const g = this.profile.groups[gi];
    return [g.group, g.pages[pi]];
  }

  /** Opens a window over the page. */
  open(p: MfdPage) {
    this.overlay?.show(false);
    this.overlay = p;
    this.hideMenu();
    this.ui.menu = "top";
    p.show(true);
  }

  /** Closes the window over the page. */
  close() {
    if (!this.overlay) return;
    this.overlay.show(false);
    this.overlay = null;
  }

  // SurroundController.handleFMSOuter / Inner: the first click shows the page group menu, later ones step through it;
  // the page loads half a second after the last click and the menu hides after three.
  private pageGroups(outer: boolean, value: number) {
    const u = this.ui;
    const groups = this.profile.groups;
    // AUX - SYSTEM SETUP's Page Navigation: Change On 1st Click moves on the first click too; its timeout.
    if (u.menuVisible || u.setup.firstClick) {
      const d = value > 0 ? 1 : -1;
      if (outer) {
        u.group = mod(u.group + d, groups.length);
        u.page = 0;
      } else {
        u.page = mod(u.page + d, groups[u.group].pages.length);
      }
    }
    u.menuVisible = true;
    this.timers.menu?.();
    this.timers.load?.();
    this.timers.menu = this.later(u.setup.timeout, () => {
      this.hideMenu();
      this.host.draw?.();
    });
    this.timers.load = this.later(0.5, () => this.loadPage());
    this.host.draw?.();
  }

  private hideMenu() {
    this.ui.menuVisible = false;
    this.timers.menu?.();
    this.timers.menu = undefined;
  }

  /** Surround.goToPage: by group and page name. */
  go(group: string, page: string) {
    const gi = this.profile.groups.findIndex((g) => g.group === group);
    if (gi < 0) return;
    this.ui.group = gi;
    this.ui.page = Math.max(0, this.profile.groups[gi].pages.indexOf(page));
    this.hideMenu();
    this.loadPage();
  }

  private cancelLoad() {
    this.timers.load?.();
    this.timers.load = undefined;
  }

  private loadPage() {
    const u = this.ui;
    this.cancelLoad();
    this.panBack = null;
    this.close();
    this.groupPage.show(false);
    if (u.shown[0] !== u.group || u.shown[1] !== u.page) u.pan = null; // the page group menu reloads the same page too
    u.shown = [u.group, u.page];
    u.menu = "top";
    this.groupPage.show(true);
    this.set({});
  }

  /** The softkeys: a shared menu (ENGINE's, MAP's), or the page's own; always twelve. */
  softkeys(): Key[] {
    const fill = (k: Key[]) => [...k, ...Array(12).fill(BLANK)].slice(0, 12);
    const menu = this.profile.menus[this.ui.menu];
    if (menu) return fill(menu(this));
    const p = this.current;
    const own = this.profile.pageKeys[p.name as keyof MfdPageModels] as ((p: MfdPage, c: MfdController) => Key[]) | undefined;
    return fill(own ? own(p, this) : this.profile.keys(this));
  }

  /** The PAGE MENU options of page `p`, or null for a page without one. */
  pageMenu(p: MfdPage = this.current): MenuOption[] | null {
    const menu = this.profile.pageMenus[p.name as keyof MfdPageModels] as ((p: MfdPage, c: MfdController) => MenuOption[]) | undefined;
    return menu ? menu(p, this) : null;
  }

  /** The page group window: shown or not, the group and page it has selected, and the groups. */
  pageGroupView() {
    const u = this.ui;
    return { visible: u.menuVisible, group: u.group, page: u.page, groups: this.profile.groups };
  }

  // A frequency from a page (ENT on a NRST or WPT frequency) goes to the standby of the selected NAV or COM.
  tune(freq: number) {
    const r = this.state.radios;
    const nav = freq >= 108 && freq < 118;
    if (!Number.isFinite(freq) || (!nav && (freq < 118 || freq >= 137))) return;
    const which = nav ? (`nav${this.ui.sel.nav}` as const) : (`com${this.ui.sel.com}` as const);
    // v13 COM bar: selecting an already active frequency does not overwrite the standby.
    if (!nav && freq === r[which].active) return;
    this.change({ radios: { ...r, [which]: { ...r[which], standby: freq } } });
  }

  /** The airways the AIRWAYS key shows at this range. */
  airways() {
    return shownAirways(this.state.airways, this.ui.airways, this.state.range, this.ui.airwayRange);
  }

  /** The map window pan mode works on. */
  panView(): PanView {
    const s = this.state;
    const up = this.ui.pan?.up ?? mapUp(s);
    const g = this.host.panWindow?.(this.groupPage) ?? { w: 200, h: 200, px: 100, bar: 0 }; // shortcut: a stand-in for a host without a map
    return { w: g.w, h: g.h, scale: g.px / s.range, up, lat: s.lat, bar: g.bar };
  }

  private panPoints() {
    const s = this.state;
    return [...s.points, ...s.route.filter((r): r is MapPoint => typeof r !== "string")];
  }

  /** Pan mode's info bar: what is under the pointer, its bearing and distance. Only while panning. */
  panInfo() {
    const s = this.state;
    return panInfo(this.ui.pan!, this.panView(), this.ui.pan!.from ?? s, this.panPoints(), s.magVar);
  }

  /** Pilot's Guide: ENT with the pointer on a waypoint opens its WPT page. False when there is none to open (no point
   * under the pointer, or one the WPT pages do not list, such as an approach fix or ATK offset of the plan's own). */
  private panWaypoint(): boolean {
    const q = panUnder(this.ui.pan!, this.panView(), this.panPoints());
    const name = q && PAN_WPT_PAGES[q.type];
    const wpt = this.profile.groups.find((g) => g.group === "WPTPageGroup");
    const target = q && name && wpt?.pages.includes(name) ? this.page(name) : undefined;
    if (!q || !name || !target || !target.showWaypoint(q.id)) return false;
    const back = this.shownNames();
    this.go("WPTPageGroup", name);
    this.panBack = back;
    return true;
  }
}
