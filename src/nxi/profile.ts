// The G1000 NXi PFD's softkeys and windows, as the 172's guide has them: G1000 NXi Pilot's Guide for the Cessna Nav III
// (190-02177-00 Rev A), Figure 1-9 and Table 1-3 (pp.22-24), with the transponder levels of Figure 4-14 (p.108) and the SVT
// level of Figure 8-2 (p.375). Mixed case labels; on/off keys carry a bar. Where the guide lists a level's keys without
// positions, they are placed left to right with Back on key 11 and Alerts on key 12. Not FG1000's: this skin's own.
// The DA40NG NXi guide (190-02257-00) backs system behavior that does not vary by airframe: Back, Alerts, the 45 s timeout.
// Inferences, not in either guide: TIMER EXPIRD and the 10 s code entry timeout are the classic trainer's, shared here.
import { alertsKey } from "../alerts.js";
import { engineBack, engineKeys, type EngineCalc, type EngineMenu } from "../eis.js";
import { resumePatch } from "../nav.js";
import { nextBrg } from "../radio.js";
import { BLANK as blank, dimKey, key as k, type Key } from "../ui-model.js";
import type { CdiSource, PfdController, PfdProfile, XpdrMode } from "../pfd-controller.js";

/** A softkey as the NXi draws it: an on/off bar, or a value beside the label. */
export type NxiKey = Key & { pill?: boolean; value?: string };
const on = (label: string, act: () => void, lit: boolean): NxiKey => ({ ...k(label, act, lit), pill: true });
const val = (label: string, value: string, act?: () => void): NxiKey => ({ ...k(label, act), value });

/** The shared engine softkeys in the NXi's case (Nav III Table 1-4): Engine, Lean, System, Assist, RST Fuel; CYL SLCT and GAL REM stay capitals. */
export const nxiCase = (key: Key): Key => ({ ...key, label: /^(ENGINE|LEAN|SYSTEM|ASSIST)$/.test(key.label) ? key.label[0] + key.label.slice(1).toLowerCase()
  : key.label === "RST FUEL" ? "RST Fuel" : key.label });

/** The engine softkeys, in the NXi's case: the shared levels, as Nav III Table 1-4 lists them. */
export function nxiEngineKeys(m: EngineMenu, to: (m: EngineMenu) => () => void, calc: EngineCalc): Key[] {
  return engineKeys(m, to, calc).map(nxiCase);
}

/** Settings only this skin has, kept per controller. */
export interface NxiUi {
  /** Map/HSI > Layout: no map, the inset map, or the HSI map. */ layout: "off" | "inset" | "hsi";
}
const nxiUis = new WeakMap<PfdController, NxiUi>();
export function nxiUi(c: PfdController): NxiUi {
  let u = nxiUis.get(c);
  if (!u) nxiUis.set(c, (u = { layout: "off" }));
  return u;
}
/** Where Back (and the 45 s timeout) goes from each level. */
export const PARENTS: Record<string, string> = {
  maphsi: "top", layout: "maphsi", pfdopt: "top", svt: "pfdopt", wind: "pfdopt", altunits: "pfdopt", xpdr: "top", code: "xpdr",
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
    // Figure 1-9: (blank), Map/HSI, TFC Map, PFD Opt, OBS, CDI, DME, XPDR, Ident, Tmr/Ref, Nearest, Alerts.
    top(c) {
      const s = c.state;
      const u = c.ui;
      const cdi: CdiSource[] = ["GPS", "NAV1", "NAV2"];
      const off = (key: Key) => (c.ua ? dimKey(key.label) : key);
      return [
        s.reversionary ? k("Engine", () => c.go("engine")) : blank,
        off(k("Map/HSI", () => c.go("maphsi"))), dimKey("TFC Map"), off(k("PFD Opt", () => c.go("pfdopt"))),
        // OBS needs a GPS leg; SUSP resumes sequencing (PDF 89).
        s.susp ? on("SUSP", () => { const p = resumePatch(s); if (p) c.change(p); }, true)
          : s.route.length || s.obs ? on("OBS", () => c.change({ obs: !s.obs }), s.obs) : dimKey("OBS"),
        k("CDI", () => c.change({ cdiSource: cdi[(cdi.indexOf(s.cdiSource) + 1) % 3] })),
        k("DME", () => c.openWindow("DME"), u.window === "DME"),
        off(k("XPDR", () => c.go("xpdr"))), off(k("Ident", () => c.ident())),
        off(k("Tmr/Ref", () => c.openWindow("TMR/REF"), u.window === "TMR/REF")),
        off(k("Nearest", () => c.openWindow("NRST"), u.window === "NRST")), alerts(c),
      ];
    },
    // Map/HSI: Layout, Detail, Traffic, Topo, Rel Ter, NEXRAD, METAR, Lightning (Table 1-3). Keys with no data source are dim.
    maphsi(c) {
      const u = c.ui, map = nxiUi(c).layout !== "off";
      const detail = ["All", "3", "2", "1"][u.dcltr];
      return level(c, "maphsi", [
        k("Layout", () => c.go("layout")),
        map ? val("Detail", detail, () => (u.dcltr = (u.dcltr + 1) % 4)) : { ...dimKey("Detail"), value: detail } as NxiKey,
        map ? on("Traffic", () => (u.layers.TRAFFIC = !u.layers.TRAFFIC), u.layers.TRAFFIC) : dimKey("Traffic"),
        dimKey("Topo"), dimKey("Rel Ter"), dimKey("NEXRAD"), dimKey("METAR"), dimKey("Lightning"),
      ]);
    },
    // Layout: Map Off, Inset Map, HSI Map, TFC Map, Wx LGND (Table 1-3). One layout key is lit; no traffic or weather source.
    layout(c) {
      const n = nxiUi(c);
      const pick = (label: string, layout: NxiUi["layout"]) => on(label, () => setLayout(c, layout), n.layout === layout);
      return level(c, "layout", [pick("Map Off", "off"), pick("Inset Map", "inset"), pick("HSI Map", "hsi"), dimKey("TFC Map"), dimKey("Wx LGND")]);
    },
    // PFD Opt: SVT, Wind, DME, Bearing 1, Bearing 2, ALT Units, STD Baro (Table 1-3).
    pfdopt(c) {
      const s = c.state;
      const u = c.ui;
      return level(c, "pfdopt", [
        k("SVT", () => c.go("svt")), k("Wind", () => c.go("wind")), on("DME", () => (u.dme = !u.dme), u.dme),
        val("Bearing 1", s.brg1 === "OFF" ? "Off" : s.brg1, () => c.change({ brg1: nextBrg(1, s.brg1) })),
        val("Bearing 2", s.brg2 === "OFF" ? "Off" : s.brg2, () => c.change({ brg2: nextBrg(2, s.brg2) })),
        k("ALT Units", () => c.go("altunits")), on("STD Baro", () => c.change({ baro: 29.92 }), s.baro === 29.92),
      ]);
    },
    // SVT (Figure 8-2, p.373): Terrain turns synthetic vision on; Pathways, HDG LBL and APT Sign are subdued without it.
    // shortcut: no terrain source, so SVT only switches settings.
    svt(c) {
      const sv = c.ui.synvis, terr = sv["SYN TERR"];
      const opt = (label: string, name: string) => (terr ? on(label, () => (sv[name] = !sv[name]), sv[name]) : dimKey(label));
      return level(c, "svt", [opt("Pathways", "PATHWAY"), on("Terrain", () => (sv["SYN TERR"] = !terr), terr), opt("HDG LBL", "HRZN HDG"), opt("APT Sign", "APTSIGNS")]);
    },
    // Wind: Off, Option 1, Option 2, Option 3, one lit (Figure 2-29).
    wind(c) {
      const u = c.ui;
      const opt = (label: string, n: number) => on(label, () => (u.wind = n), u.wind === n);
      return level(c, "wind", [blank, opt("Off", 0), opt("Option 1", 1), opt("Option 2", 2), opt("Option 3", 3)]);
    },
    // ALT Units: Meters, IN, HPA (Table 1-3; positions as the classic unit's).
    altunits(c) {
      const u = c.ui;
      return level(c, "altunits", [blank, blank, blank, blank, blank, on("Meters", () => (u.meters = !u.meters), u.meters), blank,
        on("IN", () => (u.hpa = false), !u.hpa), on("HPA", () => (u.hpa = true), u.hpa)]);
    },
    // XPDR: Standby, On, ALT, VFR, Code, Ident, Back (Figure 4-14).
    xpdr(c) {
      const mode = (label: string, m: XpdrMode) => on(label, () => c.xpdrSet({ mode: m }), c.state.xpdr.mode === m);
      return [blank, blank, mode("Standby", "STBY"), mode("On", "ON"), mode("ALT", "ALT"), blank,
        on("VFR", () => c.xpdrVfr(), c.state.xpdr.code === "1200"), k("Code", () => c.xpdrCode()), k("Ident", () => c.ident()), blank, back(c, "xpdr"), alerts(c)];
    },
    // Code: 0 to 7, Ident, BKSP, Back (Figure 4-14).
    code: (c) => [...[0, 1, 2, 3, 4, 5, 6, 7].map((d) => k(String(d), () => c.xpdrDigit(String(d)))),
      k("Ident", () => c.ident()), k("BKSP", () => c.xpdrDigit("BKSP")), k("Back", () => c.xpdrCancel()), alerts(c)],
    engine, lean: engine, system: engine, galrem: engine,
  },
};
