// The MFD's pages, DOM-free: ports of FG1000 Nasal/MFDPages/* (Copyright 2018 Stuart Buchanan), GPL-2.0-or-later. Each
// page keeps its state and takes the FMS knob, CRSR, ENT and CLR while its cursor is on; MfdController runs them, the
// profile (src/profiles/classic.ts) gives their softkeys and PAGE MENU options, and a skin draws each page's view (FG1000's
// in src/mfd/fg1000/). Pages FG1000 has no data for show their title, their softkeys, and NO DATA.
import { bearingDistance, nearest, routePoint, type Airport } from "../nav.js";
import { mod } from "../page.js";
import type { LatLon, MapPoint } from "../map.js";
import type { Pan } from "../pan.js";
import type { Setup } from "../aux-pages.js";
import type { MfdProfile, MfdState } from "../mfd-controller.js";
import type { DirectToPage, PageMenuPage, ProceduresPage } from "./windows.js";
import type { FplToolPage, WaypointEntryPage } from "./fpl.js";
import type { MapSetupPage } from "./map.js";

/** A checklist for LST - CHECKLIST, e.g. { group: "EMERGENCY", name: "ENGINE FIRE", items: [{ name: "Mixture", value: "IDLE CUTOFF" }] }. */
export interface Checklist { group: string; name: string; items: { name: string; value: string }[] }

export interface MfdUi {
  /** The page group menu's selection. */ group: number;
  page: number;
  /** The page on screen: group and page. */ shown: [number, number];
  menuVisible: boolean;
  /** The shared softkey menu showing: "top" (the page's own), "engine", "lean", "system", "galrem" or "map". */ menu: string;
  /** Declutter level, 0 to 3. */ dcltr: number;
  /** MAP SETUP's track vector look-ahead, seconds; 0 is off. */ trackVector: number;
  /** Airways key state, 0 to 3. */ airways: number;
  /** MAP SETUP's airway ranges: the largest map range, nm, each type shows at. */ airwayRange: Record<"LO" | "HI", number>;
  /** MAP menu toggles. */ layers: Record<string, boolean>;
  /** Waypoints entered in DIRECT TO and WAYPOINT ENTRY, latest first: their RECENT list. */ recent: string[];
  /** Pan mode on the navigation map (joystick push), or null. */ pan: Pan | null;
  /** AUX - SYSTEM SETUP's settings. */ setup: Setup;
  /** The radios the tuning knobs work on (the cyan box). */ sel: { nav: 1 | 2; com: 1 | 2 };
}

/** The windows over the pages. */
export interface MfdWindows {
  directTo: DirectToPage;
  procedures: ProceduresPage;
  waypointEntry: WaypointEntryPage;
  pageMenu: PageMenuPage;
  mapSetup: MapSetupPage;
  fplTool: FplToolPage;
}

/** What the MFD gives its pages. */
export interface Mfd {
  readonly s: MfdState;
  readonly ui: MfdUi;
  readonly windows: MfdWindows;
  readonly profile: MfdProfile;
  /** Milliseconds, as Date.now. */ now(): number;
  change(patch: Partial<MfdState>, accepted?: () => void): void;
  go(group: string, page: string): void;
  /** The page by name, if the profile has it. */ page(name: string): MfdPage | undefined;
  /** Puts a frequency in the standby of the selected NAV or COM, by band. */ tune(freq: number): void;
  /** Opens a window over the page (WAYPOINT ENTRY). */ open(p: MfdPage): void;
  /** Closes DIRECT TO, PROC or WAYPOINT ENTRY. */ close(): void;
}

// Each page's title (<page>.nas, the second argument to MFDPage.new).
const TITLES: Record<string, string> = {
  NavigationMap: "MAP - NAVIGATION MAP", TrafficMap: "MAP - TRAFFIC MAP", Stormscope: "MAP - STORMSCOPE", WeatherDataLink: "MAP - WEATHER DATA LINK",
  TAWSB: "MAP - TAWS", AirportInfo: "WPT - AIRPORT INFORMATION", IntersectionInfo: "WPT - INTERSECTION INFORMATION", NDBInfo: "WPT - NDB INFORMATION",
  VORInfo: "WPT - VOR INFORMATION", UserWPTInfo: "WPT - USER WPT INFORMATION", TripPlanning: "AUX - TRIP PLANNING", Utility: "AUX - UTILITY",
  GPSStatus: "AUX - GPS STATUS", SystemSetup: "AUX - SYSTEM SETUP", XMRadio: "AUX - XM RADIO", SystemStatus: "AUX - SYSTEM STATUS", ActiveFlightPlanNarrow: "FPL - ACTIVE FLIGHT PLAN",
  FlightPlanCatalog: "FPL - FLIGHT PLAN CATALOG", StoredFlightPlan: "FPL - STORED FLIGHT PLAN", Checklist: "LST - CHECKLIST",
  NearestAirports: "NRST - NEAREST AIRPORTS", NearestIntersections: "NRST - NEAREST INTERSECTIONS", NearestNDB: "NRST - NEAREST NDB",
  NearestVOR: "NRST - NEAREST VOR", NearestUserWaypoints: "NRST - NEAREST USER WPTS", NearestFrequencies: "NRST - NEAREST FREQUENCIES",
  NearestAirspaces: "NRST - NEAREST AIRSPACES", DirectTo: "DIRECT TO", Procedures: "PROC - PROCEDURES",
  WaypointEntry: "FPL - ACTIVE FLIGHT PLAN", // a window over the flight plan page, which keeps its title
  MapSetup: "MAP - NAVIGATION MAP", // likewise over the navigation map
  FplTool: "FPL - ACTIVE FLIGHT PLAN", // over the flight plan page
};

export { clampSel, spellerView, type SpellerView } from "../ui-model.js";

/** A page: its state and how it takes the knobs. The base is a page with no data (title, NO DATA). */
export class MfdPage {
  /** The FMS cursor is on the page (CRSR). */ crsr = false;
  /** Redrawn every second (a clock on the page). */ live = false;
  /** The navigation map behind the page: the whole map, or the map beside the page's data. */
  navMap: "full" | "partial" | null = null;
  /** Pan mode moves over this page's own map (the flight plan page's), not the navigation map. */ pans = false;
  protected get s() {
    return this.m.s;
  }

  constructor(protected m: Mfd, readonly name: string) {}

  get title() {
    return TITLES[this.name] ?? this.name;
  }

  /** Shown or hidden; hidden, the cursor goes off. */
  show(on: boolean) {
    if (!on) this.crsr = false;
  }

  /** The FMS knob with the cursor on; false leaves the turn to the page menu. */
  fms(_outer: boolean, _d: number): boolean {
    return false;
  }

  /** Whether the small FMS knob, turned clockwise now, would spell an identifier (keyboard typing goes there). */
  typing() {
    return false;
  }

  toggleCrsr() {
    this.crsr = !this.crsr;
  }

  ent() {}
  clr() {}

  /** The RANGE knob, if the page has its own ranges. */
  range(_d: number) {
    return false;
  }

  /** Where the navigation map centers, if not on the aircraft. */
  center(): LatLon | null {
    return null;
  }

  /** The waypoint DIRECT TO starts with from this page (the one under the cursor). */
  selected(): string | null {
    return null;
  }

  /** WPT pages: shows waypoint `id` (pan mode's ENT), if this page has it. */
  showWaypoint(_id: string): boolean {
    return false;
  }

  /** Where the navigation map draws the nearest airport line, if this page has one. */
  nearestLine(): LatLon | null {
    return null;
  }
}

// NearestAirports and AirportInfo list an airport's frequencies sorted by label (ILS frequencies are labeled "ILS <rwy>").
export const freqList = (a: Airport | undefined) =>
  [...(a?.freqs ?? [])].sort((x, y) => x.use.localeCompare(y.use)).map((f) => ({ FreqLabel: f.use, Freq: f.freq }));

/** The VOR nearest `p`, with `p`'s magnetic bearing and distance from it. */
export function radial(s: MfdState, p: LatLon) {
  const vor = nearest(s.points.filter((x) => x.type === "VOR"), p.lat, p.lon, 0, 1)[0]?.item;
  if (!vor) return null;
  const { brg, dist } = bearingDistance(vor.lat, vor.lon, p.lat, p.lon);
  return { vor, brg: mod(brg - (vor.magVar ?? s.magVar), 360), dist };
}

/** The airport nearest `p`, with its magnetic bearing and distance from `p`. */
export function nearAirport(s: MfdState, p: LatLon) {
  return nearest(s.airports, p.lat, p.lon, s.magVar, 1)[0] ?? null;
}

/** A flight plan entry resolved to a point. */
export const resolve = (s: MfdState, r: string | MapPoint) => routePoint(r, s.points, s.airports);
