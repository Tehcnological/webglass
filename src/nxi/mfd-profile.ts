// The G1000 NXi MFD's page groups, softkeys and page menus (G1000 NXi Pilot's Guide 190-03296-00, Table 1-5, Table 1-6
// and sections 3 to 7). Mixed-case labels with on/off bars; the page models are MfdController's, so a page the classic
// MFD has no model for (Nearest Glide, Databases and the like) shows its title with no data. Not FG1000's.
import { engineBack, type EngineMenu } from "../eis.js";
import { DCLTR } from "../map.js";
import { BLANK as blank, dimKey, key as k, type Key } from "../ui-model.js";
import type { ProcKind } from "../nav.js";
import type { MfdController, MfdProfile } from "../mfd-controller.js";
import { CLASSIC_MFD } from "../profiles/classic.js";
import { panMove } from "../pan.js";
import type { TrafficPage } from "../mfd/map.js";
import { nxiEngineKeys, type NxiKey } from "./profile.js";

const on = (label: string, act: (() => void) | undefined, lit: boolean): NxiKey => ({ ...k(label, act, lit), pill: true });
const val = (label: string, value: string, act?: () => void): NxiKey => ({ ...k(label, act), value });
/** Shows or hides the VSD; the map it shrinks or grows keeps the pan pointer inside it. */
const showVsd = (c: MfdController, show: boolean) => {
  c.ui.layers.PROFILE = show;
  if (c.ui.pan) c.ui.pan = panMove(c.ui.pan, 0, 0, c.panView());
};

/** The page titles as the NXi shows them, "Group – Page" with an en dash (Figures 1-9, 5-27, 5-31). */
export const NXI_TITLES: Record<string, string> = {
  NavigationMap: "Map – Navigation Map", ChartsVFR: "Map – IFR/VFR Charts", TrafficMap: "Map – Traffic Map", WeatherDataLink: "Map – Weather Data Link", TAWSB: "Map – TAWS-B",
  AirportInfo: "WPT – Airport Information", IntersectionInfo: "WPT – Intersection Information", NDBInfo: "WPT – NDB Information", VORInfo: "WPT – VOR Information",
  VRPInfo: "WPT – VRP Information", UserWPTInfo: "WPT – User WPT Information",
  WeightBalance: "Aux – Weight and Balance", TripPlanning: "Aux – Trip Planning", Utility: "Aux – Utility", GPSStatus: "Aux – GPS Status", SystemSetup: "Aux – System Setup 1",
  MaintenanceLogs: "Aux – Maintenance Logs", SystemStatus: "Aux – System Status", ADSBStatus: "Aux – ADS-B Status", Databases: "Aux – Databases",
  ActiveFlightPlanNarrow: "FPL – Active Flight Plan", FlightPlanCatalog: "FPL – Flight Plan Catalog", TaxiRoute: "FPL – Taxi Route",
  Checklist: "CHKLST – Checklist",
  NearestAirports: "NRST – Nearest Airports", NearestGlide: "NRST – Nearest Glide", NearestIntersections: "NRST – Nearest Intersections", NearestNDB: "NRST – Nearest NDB",
  NearestVOR: "NRST – Nearest VOR", NearestVRP: "NRST – Nearest VRP", NearestUserWaypoints: "NRST – Nearest User WPTS", NearestFrequencies: "NRST – Nearest Frequencies",
  NearestAirspaces: "NRST – Nearest Airspaces", DirectTo: "Direct To", Procedures: "PROC – Procedures",
};
/** Page names to show in the page group window. */
export const NXI_PAGE_NAMES: Record<string, string> = Object.fromEntries(Object.entries(NXI_TITLES).map(([k2, v]) => [k2, v.replace(/^[^-–]+[-–] /, "").replace(/ 1$/, "")]));
/** Optional equipment a 172S lacks: listed subdued in the page group window. */
export const NXI_OPTIONAL = new Set(["ChartsVFR"]);

/** FPL's View level (PDF 209): Wide or Narrow, CUM (distance along the plan) or Leg-Leg; one per MFD. */
const views = new WeakMap<MfdController, { wide: boolean; cum: boolean; menu: boolean }>();
export function fplView(c: MfdController) {
  if (!views.has(c)) views.set(c, { wide: false, cum: false, menu: false });
  return views.get(c)!;
}

/** The guide's 45 s softkey timeout (p.21, PDF 37: a level a softkey opened reverts to the previous one), as the NXi PFD's. */
export const SOFTKEY_TIMEOUT_S = 45;
/**
 * One level back after the timeout: Inset to Map Opt, Map Opt to the page's keys, FPL's View and the traffic map's ALT
 * Mode to theirs. False when already at the top. Engine levels stay, as on the NXi PFD: they pick the strip's page.
 */
export function softkeyRevert(c: MfdController): boolean {
  const u = c.ui, v = fplView(c), traffic = c.page("TrafficMap") as TrafficPage | undefined;
  if (u.menu === "inset" || u.menu === "map") u.menu = u.menu === "inset" ? "map" : "top";
  else if (v.menu) v.menu = false;
  else if (traffic?.menu === "alt") traffic.menu = "top";
  else return false;
  return true;
}

// Most pages: Engine, Map Opt, and Checklist on the last key (Table 1-5).
function top(c: MfdController, extra: Record<number, Key> = {}): Key[] {
  const keys: Key[] = Array(12).fill(blank);
  keys[0] = k("Engine", () => (c.ui.menu = "engine"));
  keys[2] = k("Map Opt", () => (c.ui.menu = "map"));
  keys[11] = k("Checklist", () => c.go("LstPageGroup", "Checklist"));
  for (const [i, v] of Object.entries(extra)) keys[Number(i)] = v;
  return keys;
}
function engine(c: MfdController): Key[] {
  const u = c.ui;
  const to = (m: string) => () => (u.menu = m);
  const m = u.menu as EngineMenu;
  // Engine, Lean and System are indicator keys: the view shown has its pill on.
  const keys = nxiEngineKeys(m, to, c.engine).map((key, i): Key => (i < 3 ? { ...key, pill: true } as NxiKey : key));
  return [...keys, k("Back", to(engineBack(m)))];
}

export const NXI_MFD: MfdProfile = {
  maxWaypoints: 100, // as the PFD (profile.ts)
  groups: [
    // Table 1-6. Group names are the controller's (FPL, CLR held and pan mode find their pages by them); labels are the NXi's tabs.
    { group: "MapPageGroup", label: "Map", pages: ["NavigationMap", "ChartsVFR", "TrafficMap", "WeatherDataLink", "TAWSB"] },
    { group: "WPTPageGroup", label: "WPT", pages: ["AirportInfo", "IntersectionInfo", "NDBInfo", "VORInfo", "VRPInfo", "UserWPTInfo"] },
    { group: "AuxPageGroup", label: "Aux", pages: ["WeightBalance", "TripPlanning", "Utility", "GPSStatus", "SystemSetup", "MaintenanceLogs", "SystemStatus", "ADSBStatus", "Databases"] },
    { group: "FPLPageGroup", label: "FPL", pages: ["ActiveFlightPlanNarrow", "FlightPlanCatalog", "TaxiRoute"] },
    { group: "NrstPageGroup", label: "NRST", pages: ["NearestAirports", "NearestGlide", "NearestIntersections", "NearestNDB", "NearestVOR", "NearestVRP", "NearestUserWaypoints", "NearestFrequencies", "NearestAirspaces"] },
    { group: "LstPageGroup", label: "CHKLST", pages: ["Checklist"] },
  ],
  menus: {
    engine, lean: engine, system: engine, galrem: engine,
    // Map Opt (Table 1-5, in its order): Traffic, Up (TRK, HDG, North), Inset, Terrain, AWY (Off, On, LO, HI), NXRD,
    // DL LTNG, METAR, Legend; no data for the dim ones. Up shows DTK while MAP SETUP has DTK up, and steps on to TRK.
    map(c) {
      const u = c.ui, o = c.state.orientation, ups = ["TRACK UP", "HDG UP", "NORTH UP"] as const;
      const up = { "TRACK UP": "TRK", "HDG UP": "HDG", "NORTH UP": "North", "DTK UP": "DTK" }[o];
      return [on("Traffic", () => (u.layers.TRAFFIC = !u.layers.TRAFFIC), !!u.layers.TRAFFIC),
        val("Up", up, () => c.change({ orientation: ups[(ups.indexOf(o as (typeof ups)[number]) + 1) % 3] })), k("Inset", () => (u.menu = "inset")), dimKey("Terrain"),
        val("AWY", ["Off", "On", "LO", "HI"][u.airways], () => (u.airways = (u.airways + 1) % 4)), dimKey("NXRD"),
        dimKey("DL LTNG"), dimKey("METAR"), dimKey("Legend"), blank, k("Back", () => (u.menu = "top")), blank];
    },
    // Map Opt > Inset (PDF 44): Off hides the VSD, VSD shows it, each lit while it holds; the mode key reads the VSD's mode.
    // shortcut: Track mode only (no flight plan vertical profile here), so the mode key is dim.
    inset(c) {
      const u = c.ui;
      return [on("Off", () => showVsd(c, false), !u.layers.PROFILE), blank, on("VSD", () => showVsd(c, true), !!u.layers.PROFILE), blank,
        dimKey("VSD TRK"), blank, blank, blank, blank, blank, k("Back", () => (u.menu = "map")), blank];
    },
  },
  keys: (c) => top(c),
  pageKeys: {
    // Navigation Map (Figure 5-3): Detail with its level, Charts (dim: no charts).
    NavigationMap(_p, c) {
      const u = c.ui;
      return top(c, { 9: val("Detail", ["All", "3", "2", "1"][u.dcltr] ?? DCLTR[u.dcltr], () => (u.dcltr = (u.dcltr + 1) % 4)), 10: dimKey("Charts") });
    },
    TrafficMap(p, c) {
      if (p.menu === "alt") {
        const a = (label: string, m: string) => on(label, () => (p.alt = m), p.alt === m);
        return [blank, blank, blank, blank, a("Above", "ABOVE"), a("Normal", "NORMAL"), a("Below", "BELOW"), a("Unrest", "UNREST"), blank, blank, k("Back", () => (p.menu = "top")), blank];
      }
      return top(c, { 3: on("Standby", () => (p.op = false), !p.op), 4: on("Operate", () => (p.op = true), p.op), 5: k("Test"), 7: k("ALT Mode", () => (p.menu = "alt")) });
    },
    NearestAirports(p, c) {
      const g = (label: string, grp: typeof p.grp) => on(label, () => p.select(grp), p.crsr && p.grp === grp);
      const ld = p.loadApr();
      return top(c, { 4: g("APT", "APT"), 5: g("RNWY", "RNWY"), 6: g("FREQ", "FREQ"), 7: g("APR", "APR"), 8: ld ? k("LD APR", ld) : dimKey("LD APR") });
    },
    NearestVOR(p, c) {
      const g = (label: string, grp: typeof p.grp) => on(label, () => p.select(grp), p.crsr && p.grp === grp);
      return top(c, { 4: g("VOR", "LIST"), 5: g("FREQ", "FREQ") });
    },
    NearestFrequencies(p, c) {
      const g = (grp: typeof p.grp) => on(grp, () => p.select(grp), p.crsr && p.grp === grp);
      return top(c, { 5: g("ARTCC"), 6: g("FSS"), 7: g("WX") });
    },
    // WPT - Airport Information (PDF 185): Info with its 1 or 2 view, DP, STAR, APR, WX.
    AirportInfo(p, c) {
      const view = (label: string, v: ProcKind) => (v === "APR" || p.has(v) ? on(label, () => p.setView(v), p.info === v) : dimKey(label));
      return top(c, { 4: { ...on("Info", () => p.setView("INFO"), p.info === "INFO"), value: "1" } as NxiKey, 5: view("DP", "SID"), 6: view("STAR", "STAR"), 7: view("APR", "APR"), 8: dimKey("WX") });
    },
    // FPL - Active Flight Plan (Figure 5-48): View opens Wide/Narrow and Leg-Leg/CUM; ACT Leg activates the leg under the
    // cursor. Keys for what is not modeled (user waypoints, VNV, along-track offsets, charts) are subdued.
    ActiveFlightPlanNarrow(p, c) {
      const v = fplView(c);
      // Wide's map, under the plan, does not pan: pan mode ends and the joystick cannot start it; its ETA and fuel columns follow the clock.
      const wide = (w: boolean) => () => { v.wide = w; p.pans = !w; p.live = w; if (w) c.ui.pan = null; };
      if (v.menu) return [blank, blank, blank, blank, on("Wide", wide(true), v.wide), on("Narrow", wide(false), !v.wide), blank,
        on("Leg-Leg", () => (v.cum = false), !v.cum), on("CUM", () => (v.cum = true), v.cum), blank, k("Back", () => (v.menu = false)), blank];
      return top(c, { 3: dimKey("New WPT"), 4: k("View", () => (v.menu = true)), 5: dimKey("VNV Prof"), 6: dimKey("CNCL VNV"), 7: dimKey("VNV D"),
        8: dimKey("ATK OFS"), 9: p.view().crsr ? k("ACT Leg", () => p.ent()) : dimKey("ACT Leg"), 10: dimKey("Charts") });
    },
    Checklist(p, c) {
      const keys: Key[] = Array(12).fill(blank);
      keys[0] = k("Engine", () => (c.ui.menu = "engine"));
      keys[5] = k(p.checked ? "Uncheck" : "Check", () => p.toggle());
      keys[10] = k("Exit", () => c.go("MapPageGroup", "NavigationMap"));
      keys[11] = k("Emergency", () => p.emergency());
      return keys;
    },
    TripPlanning: (p, c) => top(c, { 4: on("Auto", () => p.mode(false), !p.manual), 5: on("Manual", () => p.mode(true), p.manual), 7: on("FPL", undefined, true), 8: dimKey("WPTS") }),
    GPSStatus: (p, c) => top(c, { 4: on("GPS 1", () => (p.rx = 1), p.rx === 1), 5: on("GPS 2", () => (p.rx = 2), p.rx === 2), 7: on("RAIM", () => (p.sbas = false), !p.sbas), 8: on("SBAS", () => (p.sbas = true), p.sbas) }),
    SystemStatus: (p, c) => top(c, { 7: k(`${p.db} DB`, () => (p.db = p.db === "MFD1" ? "PFD1" : "MFD1")), 8: dimKey("ANN Test") }),
    Procedures(p, c) {
      const f = p.flow;
      if (p.windowed) return top(c);
      const sel = (label: string, kind: ProcKind) => on(label, () => f.select(kind), f.kind === kind);
      return top(c, { 5: sel("DP", "SID"), 6: sel("STAR", "STAR"), 7: sel("APR", "APR"), 10: k("Go Back", () => c.close()) });
    },
  },
  // System Setup 1 has no Page Navigation box (Figure 1-10).
  setupHidden: ["PAGE NAVIGATION"],
  // The page menus' options read the same on the NXi (Pilot's Guide), but for the navigation map's Show or Hide VSD; the
  // behavior behind them is shared.
  pageMenus: {
    ...CLASSIC_MFD.pageMenus,
    NavigationMap: (p, c) => CLASSIC_MFD.pageMenus.NavigationMap!(p, c).map((o) => (o.label.endsWith("Profile View") ? { ...o, label: c.ui.layers.PROFILE ? "Hide VSD" : "Show VSD", act: () => showVsd(c, !c.ui.layers.PROFILE) } : o)),
  },
};
