// The G1000 NXi PFD's softkeys and windows (G1000 NXi Pilot's Guide 190-03296-00, Table 1-4 and sections 2 and 4). Mixed
// case labels; on/off keys carry a bar. Where the guide lists a level's keys without positions, they are placed left to
// right with Back on key 11 and Alerts on key 12. Not FG1000's: this skin's own.
// System behavior is checked against the DA40NG NXi guide (190-02257-00), the one at hand: the plan limit, Back, Alerts and
// the transponder levels. Its softkey trees differ by airframe (no More Opts, Tmr/Ref), so the levels stay 190-03296-00's.
// The Cessna Nav III NXi guide (190-02177-00 Rev A, 2017) agrees on the plan limit (p.177) and the flashing Message key
// (pp.41, 418); its older softkey tree (DME, no CAS, More Opts or SVT modes) is not followed. 190-03296-00 is not public.
// Inferences, not in 190-02257-00: TIMER EXPIRD and the 10 s code entry timeout are the classic trainer's, shared here.
import { alertsKey } from "../alerts.js";
import { engineBack, engineKeys, type EngineCalc, type EngineMenu } from "../eis.js";
import { TABS_GAL } from "../lean.js";
import { resumePatch } from "../nav.js";
import { nextBrg } from "../radio.js";
import { BLANK as blank, dimKey, key as k, type Key } from "../ui-model.js";
import type { CdiSource, PfdController, PfdProfile, XpdrMode } from "../pfd-controller.js";

/** A softkey as the NXi draws it: an on/off bar, or a value beside the label. */
export type NxiKey = Key & { pill?: boolean; value?: string };
const on = (label: string, act: () => void, lit: boolean): NxiKey => ({ ...k(label, act, lit), pill: true });
const val = (label: string, value: string, act?: () => void): NxiKey => ({ ...k(label, act), value });

/** The shared engine softkeys in the NXi's mixed case (Engine, Lean, System, Cyl Slct, Assist, RST Fuel, GAL REM keep their capitals). */
export const nxiCase = (key: Key): Key => ({ ...key, label: /^(ENGINE|LEAN|SYSTEM|ASSIST)$/.test(key.label) ? key.label[0] + key.label.slice(1).toLowerCase()
  : key.label === "CYL SLCT" ? "Cyl Slct" : key.label === "RST FUEL" ? "RST Fuel" : key.label });

/**
 * The engine softkeys, in the NXi's case. The Engine level adds the guide's fuel keys (Pilot's Guide p.115): Tabs (fuel
 * remaining to the tabs, fuel used to zero), DEC Fuel and INC Fuel (one gallon), RST Fuel (full, used to zero).
 */
export function nxiEngineKeys(m: EngineMenu, to: (m: EngineMenu) => () => void, calc: EngineCalc): Key[] {
  const keys = engineKeys(m, to, calc).map(nxiCase), f = calc.fuel;
  if (m === "engine") keys.splice(3, 4, k("Tabs", () => { f.used = 0; f.remaining = TABS_GAL; }), k("DEC Fuel", () => f.adjust(-1)), k("INC Fuel", () => f.adjust(1)), k("RST Fuel", () => f.reset()));
  return keys;
}

/** Settings only this skin has, kept per controller. */
export interface NxiUi {
  /** Map/HSI > Layout: no map, the inset map, or the HSI map. */ layout: "off" | "inset" | "hsi";
  /** Map/HSI > Layout > HSI Track: GPS track in place of the heading on the HSI. */ hsiTrack: boolean;
  /** PFD Opt > SVT: Auto, Flight or Off. */ svt: "Auto" | "Flight" | "Off";
  svtOpts: Record<string, boolean>;
}
const nxiUis = new WeakMap<PfdController, NxiUi>();
export function nxiUi(c: PfdController): NxiUi {
  let u = nxiUis.get(c);
  if (!u) nxiUis.set(c, (u = { layout: "off", hsiTrack: false, svt: "Off", svtOpts: { Pathways: false, "RWY LOC": false, "APT Sign": false, Wire: false } }));
  return u;
}
/** Where Back (and the 45 s timeout) goes from each level. */
export const PARENTS: Record<string, string> = {
  maphsi: "top", layout: "maphsi", pfdopt: "top", svt: "pfdopt", svtopts: "svt", instr: "svt", moreopts: "pfdopt", wind: "moreopts", altunits: "moreopts", xpdr: "top", code: "xpdr",
};

// Alerts on key 12 of every level. NXi Pilot's Guide 190-02257-00: a new system message makes it Message until pressed
// (p.23, p.42, p.447); messages still posted after that leave Alerts in inverse video (p.21, p.446). The host's `alerts`
// are system messages (scheduler, GPS), so Warning, Caution and Advisory (CAS, p.446) do not apply.
function alerts(c: PfdController): Key {
  const list = c.alertList();
  const a = alertsKey(list, c.ui.alertsSeen);
  return k(a.unread ? "Message" : "Alerts", () => c.openWindow("ALERTS"), c.ui.window === "ALERTS" || list.length > 0);
}
const back = (c: PfdController, menu: string) => k("Back", () => c.go(PARENTS[menu] ?? "top"));
/** Keys left to right, blanks to key 10, then Back and Alerts. */
const level = (c: PfdController, menu: string, keys: Key[]) => [...keys, ...Array(10 - keys.length).fill(blank), back(c, menu), alerts(c)];

function engine(c: PfdController): Key[] {
  const m = c.ui.menu as EngineMenu;
  // Back to the level before (Lean and System to Engine, GAL REM to System), as engineBack says; PARENTS has no engine levels.
  return [...nxiEngineKeys(m, (to) => () => c.go(to), c.engine), k("Back", () => c.go(engineBack(m))), alerts(c)];
}

function setLayout(c: PfdController, layout: NxiUi["layout"]) {
  nxiUi(c).layout = layout;
  c.ui.inset = layout === "inset";
  if (layout !== "inset") c.ui.pan = null;
}

export const NXI: PfdProfile = {
  // 100 waypoints, airways and procedures included (NXi Pilot's Guide 190-02257-00 p.192, PDF 208;
  // Nav III NXi 190-02177-00 p.177); the classic unit has 99.
  maxWaypoints: 100,
  adf: true,
  // The PFD Flight Plan window's cursor is on as it opens, and the small FMS knob opens Waypoint Information (pp.203, 209-210).
  windows: ["TMR/REF", "NRST", "ALERTS", "DME", "SETUP", "MENU", "DTO", "PROC", "TOOL", "ENTRY"],
  fplCursor: true,
  menus: {
    // PDF 40 figure: CAS (subdued), Map/HSI, TFC Map, PFD Opt, OBS, CDI, ADF/DME, XPDR, Ident, TMR/REF, Nearest, Alerts.
    top(c) {
      const s = c.state;
      const u = c.ui;
      const cdi: CdiSource[] = ["GPS", "NAV1", "NAV2"];
      const off = (key: Key) => (c.ua ? dimKey(key.label) : key);
      return [
        s.reversionary ? k("Engine", () => c.go("engine")) : dimKey("CAS"),
        off(k("Map/HSI", () => c.go("maphsi"))), dimKey("TFC Map"), off(k("PFD Opt", () => c.go("pfdopt"))),
        // OBS needs a GPS leg; SUSP resumes sequencing (PDF 89).
        s.susp ? on("SUSP", () => { const p = resumePatch(s); if (p) c.change(p); }, true)
          : s.route.length || s.obs ? on("OBS", () => c.change({ obs: !s.obs }), s.obs) : dimKey("OBS"),
        k("CDI", () => c.change({ cdiSource: cdi[(cdi.indexOf(s.cdiSource) + 1) % 3] })),
        k("ADF/DME", () => c.openWindow("DME"), u.window === "DME"),
        off(k("XPDR", () => c.go("xpdr"))), off(k("Ident", () => c.ident())),
        off(k("TMR/REF", () => c.openWindow("TMR/REF"), u.window === "TMR/REF")),
        off(k("Nearest", () => c.openWindow("NRST"), u.window === "NRST")), alerts(c),
      ];
    },
    // Map/HSI: Layout, Detail, Traffic, Terrain, WX LGND, NEXRAD, METAR, DL LTNG (PDF 40, 41). Keys with no data source are dim.
    maphsi(c) {
      const u = c.ui, map = nxiUi(c).layout !== "off";
      const detail = ["All", "3", "2", "1"][u.dcltr];
      return level(c, "maphsi", [
        k("Layout", () => c.go("layout")),
        map ? val("Detail", detail, () => (u.dcltr = (u.dcltr + 1) % 4)) : { ...dimKey("Detail"), value: detail } as NxiKey,
        map ? on("Traffic", () => (u.layers.TRAFFIC = !u.layers.TRAFFIC), u.layers.TRAFFIC) : dimKey("Traffic"),
        dimKey("Terrain"), dimKey("WX LGND"), dimKey("NEXRAD"), dimKey("METAR"), dimKey("DL LTNG"),
      ]);
    },
    // Layout: Map Off, Inset Map, HSI Map, Inset Trfc, HSI Trfc; HSI Track on key 8 (PDF 40, 158). One layout key is lit.
    layout(c) {
      const n = nxiUi(c);
      const pick = (label: string, layout: NxiUi["layout"]) => on(label, () => setLayout(c, layout), n.layout === layout);
      return level(c, "layout", [
        pick("Map Off", "off"), pick("Inset Map", "inset"), pick("HSI Map", "hsi"), dimKey("Inset Trfc"), dimKey("HSI Trfc"), blank, blank,
        on("HSI Track", () => (n.hsiTrack = !n.hsiTrack), n.hsiTrack),
      ]);
    },
    // PFD Opt: SVT, DME, Bearing 1, Bearing 2, STD Baro, More Opts (PDF 41, 42).
    pfdopt(c) {
      const s = c.state;
      const u = c.ui;
      return level(c, "pfdopt", [
        k("SVT", () => c.go("svt")), on("DME", () => (u.dme = !u.dme), u.dme),
        val("Bearing 1", s.brg1 === "OFF" ? "Off" : s.brg1, () => c.change({ brg1: nextBrg(1, s.brg1) })),
        val("Bearing 2", s.brg2 === "OFF" ? "Off" : s.brg2, () => c.change({ brg2: nextBrg(2, s.brg2) })),
        on("STD Baro", () => c.change({ baro: 29.92 }), s.baro === 29.92), k("More Opts", () => c.go("moreopts")),
      ]);
    },
    // SVT: Auto, Flight, Off (one lit), SVT Opts, INSTR (PDF 41). shortcut: no terrain source, so SVT only switches settings.
    svt(c) {
      const n = nxiUi(c);
      const mode = (m: NxiUi["svt"]) => on(m, () => (n.svt = m), n.svt === m);
      return level(c, "svt", [mode("Auto"), mode("Flight"), mode("Off"), k("SVT Opts", () => c.go("svtopts")), k("INSTR", () => c.go("instr"))]);
    },
    svtopts(c) {
      const o = nxiUi(c).svtOpts;
      return level(c, "svtopts", Object.keys(o).map((name) => on(name, () => (o[name] = !o[name]), o[name])));
    },
    instr(c) {
      const sv = c.ui.synvis;
      return level(c, "instr", [on("HRZN HDG", () => (sv["HRZN HDG"] = !sv["HRZN HDG"]), sv["HRZN HDG"])]);
    },
    // More Opts: Wind, ALT Units, STD Baro (PDF 42).
    moreopts(c) {
      const s = c.state;
      return level(c, "moreopts", [k("Wind", () => c.go("wind")), k("ALT Units", () => c.go("altunits")), on("STD Baro", () => c.change({ baro: 29.92 }), s.baro === 29.92)]);
    },
    // Wind: Off, Option 1, Option 2, Option 3, one lit (PDF 42).
    wind(c) {
      const u = c.ui;
      const opt = (label: string, n: number) => on(label, () => (u.wind = n), u.wind === n);
      return level(c, "wind", [blank, opt("Off", 0), opt("Option 1", 1), opt("Option 2", 2), opt("Option 3", 3)]);
    },
    // ALT Units: Meters, IN, HPA (PDF 42).
    altunits(c) {
      const u = c.ui;
      return level(c, "altunits", [blank, blank, blank, blank, blank, on("Meters", () => (u.meters = !u.meters), u.meters), blank,
        on("IN", () => (u.hpa = false), !u.hpa), on("HPA", () => (u.hpa = true), u.hpa)]);
    },
    // XPDR: Standby, On, ALT, VFR, Code, Ident, Back (PDF 142).
    xpdr(c) {
      const mode = (label: string, m: XpdrMode) => on(label, () => c.xpdrSet({ mode: m }), c.state.xpdr.mode === m);
      return [blank, blank, mode("Standby", "STBY"), mode("On", "ON"), mode("ALT", "ALT"), blank,
        on("VFR", () => c.xpdrVfr(), c.state.xpdr.code === "1200"), k("Code", () => c.xpdrCode()), k("Ident", () => c.ident()), blank, back(c, "xpdr"), alerts(c)];
    },
    // Code: 0 to 7, Ident, BKSP, Back (PDF 142).
    code: (c) => [...[0, 1, 2, 3, 4, 5, 6, 7].map((d) => k(String(d), () => c.xpdrDigit(String(d)))),
      k("Ident", () => c.ident()), k("BKSP", () => c.xpdrDigit("BKSP")), k("Back", () => c.xpdrCancel()), alerts(c)],
    engine, lean: engine, system: engine, galrem: engine,
  },
};
