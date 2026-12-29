// The PFD's behavior, DOM-free: its state, the softkey menus, the windows, the transponder, the timer, the FMS knob and
// the window keys. A TypeScript port of FlightGear's FG1000 PFDInstruments.nas and PFDInstrumentsController.nas
// (Aircraft/Instruments-3d/FG1000/Nasal/MFDPages/PFDInstruments, Copyright 2018 Stuart Buchanan), GPL-2.0-or-later.
// FG1000 keeps these in the page and its controller; here they are apart from the drawing (glass-pfd.ts), which reads
// the view this exposes, so another skin can draw the same behavior.
import { RADIOS, type RadioFailure, type Radios } from "./surround.js";
import { centerBearing, hasGlidepath, isLocalizer, planTarget } from "./radio.js";
import { adjust, type Input } from "./bezel.js";
import { stepRange, type Airspace, type DirectFrom, type MapPoint } from "./map.js";
import { ProcFlow, PROC_MENU } from "./procedures.js";
import { stepBaro } from "./apr-info.js";
import { PanIdle, panInfo, panMove, panStart, panTarget, type Pan, type PanView } from "./pan.js";
import { activeWaypoint, bearingDistance, directPoint, directToPatch, cancelDirectTo, findPoint, followRow, nearest, nmValue, planName, planRow, routePoint, suspended, type Airport, type PlanRow, type Procedure } from "./nav.js";
import { ALERT_ROWS, TIMER_EXPIRED, alertLines, alertsKey, seenAlerts } from "./alerts.js";
import { XPDR_ENTRY_MS, XPDR_HOLD_MS, XPDR_IDLE_MS, identWorks, vfr, xpdrKey, xpdrModeText } from "./xpdr.js";
import { IdSpeller, type Key } from "./ui-model.js";
import { WaypointEntry, insertionAt, remember } from "./waypoint-entry.js";
import { firstOption, fplMenu, removeProcConfirm, stepMenu } from "./page-menu.js";
import { FPL_TOOLS, FplTool, activateLegConfirm, holdLabel, holdRow, MENU_QUESTIONS, planLimit, removeConfirm, toolEnabled, type Confirm, type FplToolName, type ToolEnt, type ToolRow } from "./fpl-tools.js";
import { uaIgnores, unusualAttitude } from "./unusual-attitude.js";
import { EngineCalc } from "./eis.js";
import { CLASSIC } from "./profiles/classic.js";
import { clamp, deg3, later, mod, type Later } from "./page.js";
import type { AfcsDisplay } from "./afcs.js";
import type { Engine } from "./glass-mfd.js";
import type { ProcKind } from "./nav.js";

export type CdiSource = "GPS" | "NAV1" | "NAV2" | "OFF";
export type BrgSource = "OFF" | "NAV1" | "NAV2" | "GPS" | "ADF";
/** What a bearing source points at: a station or waypoint, its bearing (magnetic) and distance (nm). */
export interface Pointer { id: string; bearing: number; distance?: number }
export type XpdrMode = "OFF" | "STBY" | "TEST" | "GND" | "ON" | "ALT";
export type VSpeed = "Vglide" | "Vr" | "Vx" | "Vy";

export interface PfdState {
  /** Degrees, nose up positive. */ pitch: number;
  /** Degrees, right wing down positive. */ roll: number;
  /** Slip/skid ball, -1 to 1. */ slip: number;
  /** Knots. */ ias: number;
  /** Predicted airspeed change over 6 seconds, knots. */ iasTrend: number;
  /** Knots. */ tas: number;
  /** Feet. */ alt: number;
  /** Predicted altitude change over 6 seconds, feet. */ altTrend: number;
  /** Feet; null hides the selected altitude box and bug. */ selectedAlt: number | null;
  /** Feet per minute. */ vsi: number;
  /** Inches of mercury. */ baro: number;
  /** Degrees Celsius. */ oat: number;
  /** Magnetic heading, degrees. */ heading: number;
  /** Rate of turn, degrees per second, positive right. */ turnRate: number;
  /** GPS ground track, magnetic degrees, and groundspeed, knots, as the MFD takes them; absent when unknown. The NXi skin shows TRK, GS and the track bug. */
  track?: number;
  groundspeed?: number;
  /** Degrees. */ headingBug: number;
  cdiSource: CdiSource;
  /** Selected course, degrees. */ course: number;
  /** CDI deflection in dots, -2.4 to 2.4; positive is course to the right. */ cdiDots: number;
  /** FROM flag instead of TO. */ from: boolean;
  /** False flags the course deviation as unavailable. A selected VOR/LOC course remains visible. */ cdiValid: boolean;
  /** GPS annunciation, e.g. ENR, TERM, LPV. */ gpsMode: string;
  /** GPS cross-track error, nm; shown beyond 2 dots. */ xtk: number;
  /** Glideslope or GPS glidepath deviation, +1 two dots above, -1 two dots below. Null for no signal. */ gs: number | null;
  /** Bearing pointer sources, picked with PFD > BRG1 / BRG2. */ brg1: BrgSource;
  brg2: BrgSource;
  /** What each bearing source points at; a source with nothing here shows dashes. */
  bearings: Partial<Record<Exclude<BrgSource, "OFF">, Pointer>>;
  /** Marker beacon: "", "O", "M", "I". */ marker: "" | "O" | "M" | "I";
  /** Flight director command bars; null hides them. */ fd: { pitch: number; roll: number } | null;
  /** The GFC 700's annunciations (`Afcs.update`'s `display`): the AFCS status box and FLC's airspeed reference. Null blanks them. */
  afcs: AfcsDisplay | null;
  radios: Radios;
  /** Audio panel COM MIC selection. Defaults to COM1, null when neither transceiver is selected. */ comMic?: 1 | 2 | null;
  /** NAV and COM volume, 0 to 1; a change shows on the radios for 2 seconds. */ navVolume: number;
  comVolume: number;
  /** NAV station identifier audio, switched by pushing the NAV volume knob. */ navIdent: boolean;
  /** Active flight plan leg in the top bar; `from` null is a direct-to. Null blanks it. */
  leg: { from: string | null; to: string; /** nm */ dis: number; /** degrees */ brg: number } | null;
  /** Aircraft position, for the inset map and the NRST window. */ lat: number;
  lon: number;
  /** Inset map contents (see the MFD's map). */ points: MapPoint[];
  airspaces: Airspace[];
  /** Flight plan, for the inset map and the FPL window: ids of `points` or `airports`, or points of its own. */
  route: (string | MapPoint)[];
  /** A direct leg's origin, with its own target when diverting off the plan. */ directFrom: DirectFrom | null;
  /** Vector-to-final is active (PROC): `directFrom` is its intercept, not a direct-to, so Cancel Direct-To NAV is dim. */ vtf: boolean;
  /** Index into `route` of the active waypoint, or -1 for a loaded plan without an active leg. */ activeLeg: number;
  /** Waypoint sequencing is suspended (SUSP): set as the aircraft passes the approach's missed approach point, or while a hold is active. */ susp: boolean;
  /** Airports the NRST window lists, nearest first after sorting here. */ airports: Airport[];
  /** Approaches, departures and arrivals the PROC window can load, for the airports in `airports`. */ procedures: Procedure[];
  /** Magnetic variation, degrees east positive: bearings to stations are magnetic. */ magVar: number;
  /** Wind, true direction it blows from and knots; null shows NO DATA. */ wind: { direction: number; speed: number } | null;
  xpdr: { mode: XpdrMode; /** Four digits. */ code: string; ident: boolean; /** Shared IDENT expiry, ms on the host clock. */ identUntil?: number };
  /** Time of day in seconds for the TIME field; null uses the computer's clock. */ time: number | null;
  /** GPS OBS mode (OBS softkey): course set with the CRS knob instead of the flight plan. */ obs: boolean;
  /** Messages for the ALERTS window. */ alerts: string[];
  /** Which speed references (options.vspeeds) show on the tape, set in TMR/REF. */ vspeedsOn: Record<VSpeed, boolean>;
  /** Barometric minimums, feet (TMR/REF); null is off. */ minimums: number | null;
  /**
   * Failed instruments, flagged with FG1000's red X and yellow text. As the trainer shows them: an AHRS failure flags
   * `attitude` only; an air data failure flags `airspeed`, `altitude` and `vsi` together.
   * `com1`, `nav1`, `com2` and `nav2` cross out a radio's field (a GIA or display failure; see `displayModes`).
   */
  failed: Partial<Record<Failure, boolean>>;
  /**
   * Reversionary mode (Pilot's Guide; FG1000 does not wire it): the engine strip down the left, `engine` in it, OAT under
   * TAS, the inset map in the lower right and ENGINE on the first softkey. The host sets it on both units' places (the
   * MFD's taken by a second PFD) when DISPLAY BACKUP is pushed or a display fails.
   */
  reversionary: boolean;
  /** For the engine strip in reversionary mode (see the MFD's). */ engine: Engine;
}

/** A change `onChange` reports; `aligning: false` once, when the AHRS has aligned (see `startup`). */
export type PfdChange = Partial<PfdState> & { aligning?: boolean };

export type Failure = "attitude" | "airspeed" | "altitude" | "vsi" | "heading" | RadioFailure;

/** How long the AHRS aligns at power-up, seconds, once the screen is up: an owner decision from the aircraft. The Line
 * Maintenance Manual's 40 to 60 s (p.130) runs from PFD power-up, so it includes the screen's own boot, not shown here. */
export const AHRS_ALIGN_S = 20;
/** How long air data is invalid at power-up, seconds. Assumed: the manuals give the AHRS's time only, and the ADC is
 * ready well before it. */
export const ADC_START_S = 5;

/**
 * The power-up start-up (Line Maintenance Manual; FG1000 starts with everything valid): attitude and heading (the
 * magnetometer's data comes through the AHRS) invalid while the AHRS aligns, `seconds`, and air data for the first
 * `ADC_START_S` of it. `changed` is called as each ends.
 */
export class Startup {
  /** The instruments still invalid, as `PfdState.failed`. */ failed: Partial<Record<Failure, boolean>> = {};
  private timers: (() => void)[] = [];
  private listeners = new Set<() => void>();
  constructor(seconds: number, changed?: () => void, after: Later = later) {
    if (!(seconds > 0)) return;
    this.failed = { attitude: true, heading: true, airspeed: true, altitude: true, vsi: true };
    if (changed) this.listeners.add(changed);
    const at = (sec: number, failed: Partial<Record<Failure, boolean>>) => this.timers.push(after(sec, () => {
      this.failed = failed;
      for (const report of this.listeners) report();
      if (!this.aligning) this.listeners.clear();
    }));
    at(Math.min(ADC_START_S, seconds), { attitude: true, heading: true }); // equal delays fire in order: air data first
    at(seconds, {});
  }
  get aligning(): boolean {
    return !!this.failed.attitude;
  }
  /** Watch a common ADC and AHRS. A display attached after alignment needs no further events. */
  subscribe(changed: () => void): () => void {
    if (this.aligning) this.listeners.add(changed);
    return () => this.listeners.delete(changed);
  }
  stop(): void {
    this.timers.forEach((cancel) => cancel());
    this.listeners.clear();
  }
}

export const DEFAULTS: PfdState = {
  pitch: 0, roll: 0, slip: 0, ias: 0, iasTrend: 0, tas: 0, alt: 0, altTrend: 0, selectedAlt: null, vsi: 0,
  baro: 29.92, oat: 15, heading: 0, turnRate: 0, headingBug: 0, cdiSource: "NAV1", course: 0, cdiDots: 0, from: false,
  cdiValid: true, gpsMode: "ENR", xtk: 0, gs: null, brg1: "OFF", brg2: "OFF", bearings: {}, marker: "", fd: null, afcs: null,
  radios: RADIOS, navVolume: 0.5, comVolume: 0.5, navIdent: false, leg: null, lat: 0, lon: 0, points: [], airspaces: [], route: [], directFrom: null, vtf: false, susp: false, activeLeg: 1, airports: [], procedures: [], magVar: 0, wind: null,
  xpdr: { mode: "ALT", code: "1200", ident: false }, time: null, obs: false, alerts: [],
  vspeedsOn: { Vglide: false, Vr: false, Vx: false, Vy: false }, minimums: null, failed: {}, // v13 trainer: references start off
  reversionary: false,
  engine: { rpm: 0, fuelFlow: 0, oilPressure: 0, oilTemp: 0, egt: 0, vacuum: 0, fuelLeft: 0, fuelRight: 0, volts: 0, engineHours: 0 },
};

const endIdent = ({ mode, code }: PfdState["xpdr"]) => ({ mode, code, ident: false });

const ENGINE_MENUS: string[] = ["engine", "lean", "system", "galrem"];
/** SETUP: the PFD SETUP MENU; MENU: the flight plan's PAGE MENU. */
export type PfdWindow = "TMR/REF" | "NRST" | "ALERTS" | "DME" | "SETUP" | "MENU" | "DTO" | "PROC" | "TOOL" | "ENTRY";
/** Whether a PAGE MENU option can be chosen: it makes a change, opens a window or asks first. */
const on = (o: { patch?: object | null; tool?: string; ask?: () => Confirm | null }) => !!(o.patch || o.tool || o.ask);
export const TMR_FIELDS = ["time", "dir", "action", "Vglide", "Vr", "Vx", "Vy", "minimums", "minalt"] as const;
export type TmrField = (typeof TMR_FIELDS)[number];

/** Display settings the menus change, as FG1000 keeps them in the page and its controller. */
export function pfdUi() {
  return {
    menu: "top", inset: false, insetRange: 10, dcltr: 0, window: null as PfdWindow | null, cursor: 0, nrstInfo: false,
    layers: { TRAFFIC: false, TOPO: false, TERRAIN: false } as Record<string, boolean>,
    synvis: { PATHWAY: false, "SYN TERR": false, "HRZN HDG": false, APTSIGNS: false } as Record<string, boolean>,
    wind: 0, meters: false, hpa: false, stdBaro: false, xpdrEdit: null as string | null, fpl: false,
    /** The flight plan window's cursor (a profile with `fplCursor`): on as the window opens, the FMS push toggles it. */ fplCrsr: false,
    /** This display's recent waypoint entries and direct-to targets. */ recent: [] as string[],
    /** The radios the tuning knobs work on (the cyan box). */ sel: { nav: 1, com: 1 } as { nav: 1 | 2; com: 1 | 2 },
    /** When the code entry last changed; the code VFR goes back to; what a mode key or new code holds on the readout. */
    xpdrAt: 0, vfrSaved: null as string | null, xpdrHold: { until: 0 } as { until: number; mode?: XpdrMode; code?: string },
    /** Last softkey press on either transponder menu. */ xpdrKeyAt: 0,
    /** The generic timer; `initial` is the time a countdown resets to; `stopped` reads RESET?. */
    timer: { up: true, running: false, base: 0, since: 0, initial: 0, stopped: false }, /** TIMER EXPIRD is posted. */ timerExpired: false,
    /** The messages acknowledged: those the ALERTS window opened on, or its key acknowledged. */ alertsSeen: [] as string[],
    /** PFD > DME shows the DME window; DME TUNING picks its NAV radio. */ dme: false, dmeSource: "NAV1" as "NAV1" | "NAV2",
    /** The ADF/DME window's field under the cursor; ADF only with an ADF radio. */ dmeField: "dme" as "adf" | "dme",
    /** The window the PAGE MENU belongs to. */ menuOf: "FPL" as "FPL" | "DTO",
    /** DIRECT TO: the waypoint, and whether the cursor is on ACTIVATE? (else on the identifier). */ dto: { id: null as string | null, act: false },
    /** Pan mode on the inset map (joystick push), or null. */ pan: null as Pan | null,
  };
}
export type PfdUi = ReturnType<typeof pfdUi>;

/** A row of the NRST window: an airport, its magnetic bearing and distance (nm). */
export interface NrstRow { a: Airport; brg: number; dist: number }
/** An open window's contents, as the drawing shows them. */
export type WindowView =
  | { kind: "NRST"; list: NrstRow[]; cursor: number; info: boolean }
  | ({ kind: "ENTRY" } & ReturnType<WaypointEntry["view"]>)
  | { kind: "TMR/REF"; /** Seconds. */ time: number; up: boolean; action: "START?" | "STOP?" | "RESET?"; field: TmrField }
  | { kind: "DME"; source: "NAV1" | "NAV2"; field: "adf" | "dme" }
  | { kind: "SETUP" }
  /** `id` null: none yet; while spelled, the characters with blanks as "_". `crs` magnetic, `dis` nm, from the aircraft. */
  | { kind: "DTO"; id: string | null; act: boolean; name: string; city: string; crs: number | null; dis: number | null }
  | { kind: "PROC"; view: "menu"; items: { label: string; enabled: boolean }[]; item: number }
  | { kind: "PROC"; view: "ask"; question: string; yes: boolean }
  | {
    kind: "PROC"; view: "select"; proc: ProcKind; /** The cursor's field. */ grp: string;
    /** The airport, or while spelled its characters; its name. */ airport: string | null; name: string | null;
    /** The selected procedure (null: none), whether there are any, its transition, runway and BARO minimums. */
    procedure: string | null; any: boolean; trans: string; rwy: string; baro: number | null;
  }
  | { kind: "MENU"; options: { label: string; enabled: boolean }[]; cursor: number }
  | { kind: "TOOL"; rows: ToolRow[] }
  | { kind: "ALERTS"; alerts: string[] };

/**
 * A skin's softkeys and windows. The controller starts on the menu "top" and goes back to it (IDENT, a code set, its
 * entry timing out, an unusual attitude, the ENGINE menus as reversionary mode ends); XPDR code entry goes between
 * "xpdr" and "code"; ENGINE's menus are "engine", "lean", "system" and "galrem".
 */
export interface PfdProfile {
  /** Limit on pilot-entered waypoints, including procedures. Omit for no limit. */ maxWaypoints?: number;
  /** The softkey menus by name: twelve keys each, left to right, built for every redraw and every press. */
  menus: Record<string, (c: PfdController) => Key[]>;
  /** The windows the skin has; the controller opens no other. */
  windows: readonly PfdWindow[];
  /** The skin draws the ADF/DME window's ADF field, so the knobs tune `radios.adf` there. */ adf?: boolean;
  /** The skin draws the flight plan window's cursor: the large FMS knob selects the row DIRECT TO, CLR and the PAGE
   * MENU's Activate Leg, Hold At Waypoint and Create ATK Offset Waypoint act on. */ fplCursor?: boolean;
}

/** What the controller needs from its host. All optional: without them it runs headless on the real clock. */
export interface PfdHost {
  /** Redraw from the view; set() calls it after every change. */ draw?(): void;
  /** A change the pilot made (see `PfdOptions.onChange`). */ onChange?(patch: PfdChange): void;
  /** True if a line fits the alert window. Defaults to a 38-character line. */ alertFits?(line: string): boolean;
  /** Host messages already acknowledged when the pilot closes ALERTS. */ onAlertsClosed?(messages: string[]): void;
  /** Every input, before the controller acts on it. */ onInput?(i: Input): void;
  /** Seconds of alignment (default 0: already running, as in flight) or the host's shared alignment. */ startup?: number | Startup;
  /** The inset map window pan mode moves over: its size and half width in px, and the height its info bar covers. */
  inset?: { w: number; h: number; px: number; bar: number };
  later?: Later;
  /** Milliseconds, as Date.now. */ now?: () => number;
}

export class PfdController {
  state: PfdState = { ...DEFAULTS };
  readonly ui: PfdUi = pfdUi();
  /** In an unusual attitude as of the last set(). */ ua = false;
  /** The engine strip's lean assist and fuel calculator, for reversionary mode. */ readonly engine = new EngineCalc();
  private readonly startup: Startup;
  private readonly stopStartup: () => void;
  private alertsOpen = false;
  private lostGp = false;
  private readonly later: Later;
  private readonly now: () => number;
  /** Cancels the IDNT under way: one 18 s timer, restarted by each IDENT. */ private identStop?: () => void;
  /** Pan mode ends after a minute with no joystick input, as on the MFD. */
  private idle: PanIdle;
  /** DIRECT TO's identifier, spelled with the FMS knob. */ private dtoEntry = new IdSpeller(5);
  /** The flight plan row DIRECT TO opened on, as the MFD's edits move it. */ private dtoRow?: PlanRow;
  /** PROC: the same flow as the MFD's PROCEDURES page; its airport identifier is spelled in `procEntry`. */ private proc: ProcFlow;
  private procEntry = new IdSpeller(4);
  /** The window the flight plan menu's Closest Point of FPL and Parallel Track open. */ private tool = new FplTool(new IdSpeller(5));
  /** The flight plan row under the cursor, as the MFD's edits move it; unset until the cursor first needs it. */ private fplRow?: PlanRow;
  private waypoint = new WaypointEntry(() => this.state, this.ui);
  private insert?: ReturnType<typeof insertionAt>;

  constructor(private host: PfdHost = {}, readonly profile: PfdProfile = CLASSIC) {
    this.later = host.later ?? later;
    this.now = host.now ?? Date.now;
    this.idle = new PanIdle(() => {
      this.ui.pan = null;
      this.set({});
    }, this.later);
    this.proc = new ProcFlow({ s: () => this.state, change: (patch) => this.change(patch), close: () => (this.ui.window = null) }, this.procEntry);
    const changed = () => {
      this.set({});
      if (!this.startup.aligning) this.host.onChange?.({ aligning: false });
    };
    if (typeof host.startup === "object") {
      this.startup = host.startup;
      this.stopStartup = this.startup.subscribe(changed);
    } else {
      this.startup = new Startup(host.startup ?? 0, changed, this.later);
      this.stopStartup = () => this.startup.stop();
    }
  }

  /** True while the AHRS aligns at power-up. */
  get aligning(): boolean {
    return this.startup.aligning;
  }

  /** The instruments to flag: the host's failures and those still starting up. */
  failed(): Partial<Record<Failure, boolean>> {
    const s = this.state;
    const failed = { ...s.failed, ...this.startup.failed };
    if (!Number.isFinite(s.ias)) failed.airspeed = true;
    if (!Number.isFinite(s.alt)) failed.altitude = true;
    if (!Number.isFinite(s.vsi)) failed.vsi = true;
    if (!Number.isFinite(s.heading)) failed.heading = true;
    if (!Number.isFinite(s.pitch) || !Number.isFinite(s.roll)) failed.attitude = true;
    return failed;
  }

  /** Nav III Fig. 2-11. Null hides the scale. A null deviation calls for NO GS or NO GP. */
  glide(): { kind: "GS" | "GP"; dev: number | null } | null {
    const s = this.state;
    if (this.ua || !s.cdiValid || s.cdiSource === "OFF") return null;
    const dev = s.gs !== null && Number.isFinite(s.gs) ? clamp(s.gs, -1, 1) : null;
    if (s.cdiSource === "GPS") {
      if (!planTarget(s)) return null;
      if (this.lostGp) return { kind: "GP", dev: null };
      return hasGlidepath(s.gpsMode) && dev !== null ? { kind: "GP", dev } : null;
    }
    const nav = s.cdiSource === "NAV1" ? "nav1" : "nav2";
    const angle = Math.abs(mod(s.heading - s.course + 180, 360) - 180);
    if (s.failed[nav] || s.failed.heading || this.startup.failed.heading || !isLocalizer(s.radios[nav].active)) return null;
    // The display limit is 107°, distinct from the AFCS localizer capture limit of 105°.
    return angle <= 107 ? { kind: "GS", dev } : null;
  }

  /** The ADF radio, when the host supplies one and the skin draws its field. */
  private adf() {
    return this.profile.adf ? this.state.radios.adf : undefined;
  }

  /** Stops the timers. */
  destroy(): void {
    this.stopStartup();
    this.identStop?.();
    this.idle.stop();
  }

  /** Merge new values into the state and redraw. */
  set(patch: Partial<PfdState>): void {
    const prev = this.state;
    const s = (this.state = { ...prev, ...patch });
    // Remember a downgrade only on the same approach past its FAF. An ordinary LNAV never had a GP to lose.
    if (s.cdiSource !== "GPS" || (s.gpsMode !== "LNAV" && s.gpsMode !== "LP")) this.lostGp = false;
    else if (this.lostGp || (prev.cdiSource === "GPS" && hasGlidepath(prev.gpsMode))) {
      const leg = s.route[s.activeLeg], old = prev.route[prev.activeLeg];
      const faf = s.route.findIndex(p => typeof p !== "string" && p.role === "FAF");
      this.lostGp = faf >= 0 && s.activeLeg > faf && typeof leg === "object" && typeof old === "object"
        && !!leg.approach && leg.approach === old.approach && planTarget(s);
    }
    // SUSP as the aircraft passes the missed approach point, reported after the redraw; a host's own `susp` is not echoed back.
    const report = suspended(s) !== s.susp && !("susp" in patch);
    s.susp = suspended(s);
    // STBY or OFF, the pilot's or the host's, ends an IDNT: IDENT is inoperative in standby (Pilot's Guide pp.125, 128).
    const until = s.xpdr.identUntil;
    const identEnded = s.xpdr.ident && (!identWorks(s.xpdr.mode) || (until !== undefined && until <= this.now()));
    if (identEnded) s.xpdr = endIdent(s.xpdr);
    // A backup can join an IDNT midway, restart it or disappear before it ends. Cloned host updates keep the deadline.
    if (!s.xpdr.ident || until !== prev.xpdr.identUntil || !prev.xpdr.ident) {
      this.identStop?.();
      this.identStop = s.xpdr.ident && until !== undefined && Number.isFinite(until)
        ? this.later(Math.max(0, until - this.now()) / 1000, () => this.change({ xpdr: endIdent(this.state.xpdr) }))
        : undefined;
    }
    // Unusual attitude declutter, undone as the attitude recovers.
    this.ua = unusualAttitude(s.pitch, s.roll, this.ua) && !this.failed().attitude;
    const u = this.ui;
    if (s.reversionary) this.engine.update(s.engine, this.now());
    else if (ENGINE_MENUS.includes(u.menu)) u.menu = "top"; // the engine menus go with reversionary mode
    // Ignore unread arrivals and the controller's own timer message when the host removes scheduler reminders.
    if (u.alertsSeen.length) u.alertsSeen = seenAlerts(this.alertList(), u.alertsSeen, false);
    const closed = this.alertsOpen && u.window !== "ALERTS" ? seenAlerts(s.alerts, u.alertsSeen, false) : [];
    this.alertsOpen = u.window === "ALERTS";
    if (!u.inset) u.pan = null;
    if (!s.route.length) this.fplRow = undefined; // the next plan's cursor starts on its active waypoint
    this.idle.sync(!!u.pan);
    this.host.draw?.();
    if (report) this.host.onChange?.({ susp: s.susp });
    if (identEnded) this.host.onChange?.({ xpdr: s.xpdr });
    if (closed.length) this.host.onAlertsClosed?.(closed);
  }

  input(i: Input) {
    this.host.onInput?.(i);
    const u = this.ui;
    if (this.ua && uaIgnores(i.control, u.window)) return;
    if (i.control === "BARO") u.stdBaro = false; // a dialed setting reads as a number again (Nav III p.54)
    switch (i.control) {
      case "NAV_TOGGLE":
      case "COM_TOGGLE": {
        // Pushing a tuning knob moves its box to the other radio (handleNavToggle, handleComToggle).
        const r = i.control === "NAV_TOGGLE" ? "nav" : "com";
        u.sel[r] = u.sel[r] === 1 ? 2 : 1;
        return this.set({});
      }
      case "SOFTKEY":
        this.softkeys()[i.value - 1]?.act?.();
        if (u.menu === "xpdr" || u.menu === "code") u.xpdrKeyAt = this.now();
        return this.set({});
      case "RANGE":
        if (u.inset && u.pan) u.pan = panTarget(u.pan, this.panView());
        if (u.inset) u.insetRange = stepRange(u.insetRange, i.value);
        return this.set({});
      case "JOYSTICK_PRESS":
        // Pilot's Guide: the joystick push shows the map pointer; again removes it and recenters on the aircraft.
        // NXi pans the PFD inset map the same way.
        if (u.inset) u.pan = u.pan ? null : panStart(this.state);
        return this.set({});
      case "JOYSTICK_HORIZONTAL":
      case "JOYSTICK_VERTICAL": {
        if (!u.inset || !u.pan) return;
        const h = i.control === "JOYSTICK_HORIZONTAL";
        u.pan = panMove(u.pan, h ? i.value : 0, h ? 0 : i.value, this.panView());
        this.idle.moved();
        return this.set({});
      }
      case "FMS_OUTER":
      case "FMS_INNER":
        return this.fms(i.control === "FMS_OUTER", i.value > 0 ? 1 : -1);
      case "CHAR": {
        // A typed key: one clockwise turn of the small knob, which the identifier under the cursor takes as the key.
        const on = u.window === "DTO" ? this.dtoEntry.editing || !this.dtoAct() : u.window === "PROC" ? this.proc.typing()
          : u.window === "TOOL" ? this.tool.typing() : u.window === "ENTRY" ? this.waypoint.typing()
          : !u.window && this.has("ENTRY") && this.fplSel() !== null;
        if (!on) return;
        IdSpeller.typed = String.fromCharCode(i.value);
        try {
          this.fms(false, 1);
        } finally {
          IdSpeller.typed = null; // never left for a later turn of the knob
        }
        return;
      }
      case "MENU":
        // v13 trainer: MENU shows the PFD SETUP MENU, or with the flight plan window open its PAGE MENU; MENU again
        // closes it (the trainer then opens its DEMO MODE page, a simulator setting, not ported).
        // Pilot's Guide: in the DIRECT TO window MENU shows that window's menu.
        if (u.window === "SETUP" || u.window === "MENU") u.window = u.window === "MENU" && u.menuOf === "DTO" ? "DTO" : null;
        else if (u.window === "DTO" || u.fpl) {
          if (this.has("MENU")) {
            u.menuOf = u.window === "DTO" ? "DTO" : "FPL";
            [u.window, u.cursor] = ["MENU", firstOption(this.pageMenu().map(on))];
          }
        }
        else if (this.has("SETUP")) u.window = "SETUP";
        return this.set({});
      case "FMS_CRSR":
        if (u.window === "SETUP" || u.window === "MENU" || u.window === "TOOL") u.window = null;
        // Pilot's Guide p.214, p.222: the push removes the flight plan window's flashing cursor; again brings it back.
        else if (!u.window && this.fplCursor()) [u.fplCrsr, this.fplRow] = [!u.fplCrsr, undefined];
        return this.set({});
      case "ENT":
        if (u.window === "ENTRY") {
          const point = this.waypoint.point();
          if (!point) return; // leave an unknown identifier editable
          const result = this.insert?.(this.state, point);
          this.insert = undefined;
          u.window = null;
          if (!result) return this.set({});
          return this.change(result.patch, () => {
            remember(u, point.id);
            this.fplRow = planRow(result.patch.route, result.next);
          });
        }
        // ADF/DME window: ENT on the ADF swaps its active and standby.
        if (u.window === "DME" && u.dmeField === "adf" && this.adf()) {
          const { active, standby } = this.adf()!;
          return this.change({ radios: { ...this.state.radios, adf: { active: standby, standby: active } } });
        }
        if (u.window === "TOOL") {
          const r = this.tool.ent(this.state);
          if (r.close) u.window = null;
          if (r.patch) this.change(r.patch);
          return this.set({});
        }
        if (u.window === "MENU") {
          const o = this.pageMenu()[u.cursor];
          if (o?.tool && this.has("TOOL")) {
            this.tool.open(o.tool, this.state, this.fplSel() ?? 0);
            u.window = "TOOL";
            return this.set({});
          }
          if (o?.ask) {
            this.ask(o.ask());
            return this.set({});
          }
          // The trainer asks before Delete Flight Plan and Invert Flight Plan, and the Pilot's Guide before Remove
          // Departure, Arrival and Approach (a profile without TOOL does it at once).
          const ask = o?.patch && this.has("TOOL") && (removeProcConfirm(o.label, this.state) ?? MENU_QUESTIONS[o.label]);
          if (ask) {
            const label = o.label;
            this.tool.ask(!Array.isArray(ask) ? ask : { title: "", lines: ask, yes: "YES", no: "NO", patch: () => (this.pageMenu().find((x) => x.label === label)?.patch as ToolEnt["patch"]) ?? null });
            u.window = "TOOL";
            return this.set({});
          }
          if (o?.patch) {
            u.window = null;
            // The whole patch, so a host sharing it with the MFD also clears its direct-to and vector-to-final.
            this.change(o.patch);
          }
        }
        if (u.window === "NRST" && this.nearest().length) u.nrstInfo = !u.nrstInfo;
        if (u.window === "TMR/REF") this.timerAction();
        if (u.window === "DTO") this.dtoEnt();
        else if (u.window === "PROC") this.proc.ent();
        return this.set({});
      case "CLR":
        if (u.window === "ENTRY") {
          if (this.waypoint.clr()) u.window = null;
        } else if (u.window === "NRST" && u.nrstInfo) u.nrstInfo = false;
        else if (u.window === "DTO" && this.dtoEntry.editing) this.dtoEntry.cancel();
        else if (u.window === "PROC") this.proc.clr();
        else if (u.window === "MENU" && u.menuOf === "DTO") u.window = "DTO";
        else if (u.window === "TOOL") u.window = this.tool.clr() ? null : u.window;
        // Pilot's Guide p.214: CLR on the selected waypoint asks Remove XXXXX? (the FAF and MAP: Invalid flight plan modification).
        else if (!u.window && this.fplSel() !== null) this.ask(removeConfirm(this.state, this.fplSel()!));
        // Windows take CLR first; with none to answer it, CLR cancels XPDR code entry.
        else if (u.menu === "code" && u.xpdrEdit !== null) this.xpdrCancel();
        else if (u.window) u.window = null;
        return this.set({});
      case "DTO": {
        // v13 trainer: DIRECT TO opens its window in the NRST window's place, on the active waypoint; DTO again closes it.
        // Pilot's Guide: the destination can come from the map pointer.
        const s = this.state;
        const act = activeWaypoint(s);
        const named = [...s.points, ...s.route.filter((r): r is MapPoint => typeof r !== "string")];
        const under = u.pan ? panInfo(u.pan, this.panView(), s, named, s.magVar).label : "MAP POINTER";
        // Pilot's Guide p.190: the waypoint selected in the flight plan window first, that occurrence of it.
        const selected = u.window ? null : this.fplSel();
        const sel = selected !== null && selected < s.route.length ? selected : null;
        const id = sel !== null ? routePoint(s.route[sel], s.points, s.airports)?.id ?? null : under !== "MAP POINTER" ? under : act?.id ?? null;
        const row = sel ?? (under === "MAP POINTER" && s.activeLeg >= 0 ? s.activeLeg : null);
        this.dtoRow = row !== null ? planRow(s.route, row) : undefined;
        this.openWindow("DTO");
        u.dto = { id, act: !!directPoint(s, id, this.dtoRow?.at) };
        this.dtoEntry.cancel();
        return this.set({});
      }
      case "PROC":
        // v13 trainer: PROC opens the PROCEDURES window where DIRECT TO opens; PROC again closes it.
        this.openWindow("PROC");
        if (u.window === "PROC") this.proc.open();
        return this.set({});
      case "FPL":
        // PFDInstrumentsController.handleFPL: shows or hides the flight plan window.
        u.fpl = !u.fpl;
        // Pilot's Guide p.201: on the PFD the cursor needs no push; it starts on the active waypoint.
        [u.fplCrsr, this.fplRow] = [u.fpl, undefined];
        if (!u.fpl && ((u.window === "MENU" && u.menuOf === "FPL") || u.window === "TOOL" || u.window === "ENTRY")) u.window = null;
        return this.set({});
    }
    if (i.control === "HEADING_PRESS" && this.failed().heading) return;
    const toStation = i.control === "CRS_CENTER" ? centerBearing(this.state, u.sel.nav) : null;
    const patch = adjust(i, this.state, u.sel, toStation);
    if (patch) this.change(patch);
  }

  /** Apply a change the pilot made and report it. */
  change(patch: PfdChange, accepted?: () => void) {
    const warning = planLimit(this.profile.maxWaypoints, this.state.route, patch.route);
    if (warning) {
      this.ask(warning);
      return this.set({});
    }
    accepted?.();
    this.set(patch);
    this.host.onChange?.(patch);
  }

  go(menu: string) {
    this.ui.menu = menu;
  }

  private has(w: PfdWindow) {
    return this.profile.windows.includes(w);
  }

  /** Opens `w`, or closes it if it is open; nothing where the profile has no such window. */
  openWindow(w: PfdWindow) {
    if (!this.has(w)) return;
    const u = this.ui;
    // Pilot's Guide p.89, p.605: with the ALERTS window open, the key first acknowledges a message that arrived since,
    // and the window stays; opening it (p.591) acknowledges what it shows.
    const ack = w === "ALERTS" && (u.window !== w || alertsKey(this.alertList(), u.alertsSeen).unread);
    if (ack) u.alertsSeen = seenAlerts(this.alertList(), u.alertsSeen, true);
    if (ack && u.window === w) return;
    u.window = u.window === w ? null : w;
    u.cursor = 0;
    u.nrstInfo = false;
  }

  /** The softkeys, from the profile's menu; in an unusual attitude its top level. */
  softkeys(): Key[] {
    const u = this.ui;
    return this.profile.menus[this.ua ? "top" : u.menu]?.(this) ?? [];
  }

  // The trainer: VFR toggles back to the code it replaced.
  xpdrVfr() {
    const u = this.ui;
    const v = vfr(this.state.xpdr.code, u.vfrSaved);
    u.vfrSaved = v.saved;
    u.xpdrEdit = null;
    this.xpdrSet({ code: v.code });
  }

  // The trainer: CODE opens the entry on the first digit.
  xpdrCode() {
    this.ui.xpdrEdit = "";
    this.ui.xpdrAt = this.now();
    this.go("code");
  }

  // PFDInstrumentsController.setTransponderDigit: four digits set the code; BKSP takes one back. The trainer: BKSP with
  // nothing typed cancels the entry; each key restarts its 10 s timeout (tick).
  xpdrDigit(d: string) {
    const u = this.ui;
    const r = xpdrKey(u.xpdrEdit ?? "", d);
    u.xpdrEdit = r.typed;
    u.xpdrAt = this.now();
    if (r.code) {
      u.vfrSaved = null;
      this.go("top");
      this.xpdrSet({ code: r.code });
    } else if (r.typed === null) this.go("xpdr");
  }

  // The trainer: BACK or CLR during code entry drops the digits typed; the code shows again.
  xpdrCancel() {
    this.ui.xpdrEdit = null;
    this.go("xpdr");
  }

  /** A mode or code the pilot chose, which the readout holds for 2 s (the trainer). */
  xpdrSet(patch: { mode?: XpdrMode; code?: string }) {
    this.ui.xpdrHold = { ...patch, until: this.now() + XPDR_HOLD_MS };
    const x = { ...this.state.xpdr, ...patch };
    this.change({ xpdr: identWorks(x.mode) ? x : endIdent(x) });
  }

  // setTransponderIdent: IDNT for 18 seconds, from the last press; cancels a code entry and returns to the top menu. The
  // Pilot's Guide (pp.125, 128): inoperative in standby, so it does nothing in STBY or OFF.
  ident() {
    if (!identWorks(this.state.xpdr.mode)) return;
    this.ui.xpdrEdit = null;
    this.go("top");
    this.change({ xpdr: { ...this.state.xpdr, ident: true, identUntil: this.now() + 18000 } });
  }

  defaults() {
    Object.assign(this.ui, { inset: false, wind: 0, meters: false, hpa: false, stdBaro: false, dcltr: 0 });
    for (const set of [this.ui.layers, this.ui.synvis]) for (const k of Object.keys(set)) set[k] = false;
    this.change({ brg1: "OFF", brg2: "OFF" });
  }

  private nearest(): NrstRow[] {
    const s = this.state;
    return nearest(s.airports, s.lat, s.lon, s.magVar).map((n) => ({ ...n, a: n.item }));
  }

  /** The PAGE MENU options, the flight plan's or the DIRECT TO window's; those without `patch` or `tool` are dim. */
  // Activate Leg, Create ATK Offset Waypoint and Hold At Waypoint need the waypoint under the flight plan window's
  // cursor: dim without one (NXi draws none). Activate Leg asks ACTIVATE LEG first (Pilot's Guide p.222).
  private pageMenu(): { label: string; patch?: object | null; tool?: FplToolName; ask?: () => Confirm | null }[] {
    const s = this.state;
    if (this.ui.menuOf === "DTO") return [{ label: "Cancel Direct-To NAV", patch: cancelDirectTo(s) }];
    const sel = this.fplSel();
    return fplMenu(s.route, s.activeLeg).map((o) => {
      const t = o.label as FplToolName;
      // Asked again at ENT, from the row as the other display's edits have moved it.
      if (o.label === "Activate Leg") return { label: o.label, ask: sel !== null && activateLegConfirm(s, sel) ? () => this.legConfirm() : undefined };
      return (FPL_TOOLS as readonly string[]).includes(t)
        ? { label: t === "Hold At Waypoint" ? holdLabel(s.route, sel) : o.label, tool: toolEnabled(t, s, sel) ? t : undefined } : o;
    });
  }

  private legConfirm() {
    const sel = this.fplSel();
    return sel === null ? null : activateLegConfirm(this.state, sel);
  }

  /** Asks `c` in the TOOL window (a profile without it does nothing). */
  private ask(c: Confirm | null) {
    if (!c || !this.has("TOOL")) return;
    this.tool.ask(c);
    this.ui.window = "TOOL";
  }

  /** The profile draws the flight plan window's cursor, and the window shows. */
  private fplCursor() {
    return !!this.profile.fplCursor && this.ui.fpl && !this.ua && (this.state.route.length > 0 || this.has("ENTRY"));
  }

  /** The flight plan row under the cursor, or null with it off. It follows the other display's edits; where its own row
   * changed or went, the cursor stays at the same place in the list. */
  fplSel(): number | null {
    const route = this.state.route;
    if (!this.ui.fplCrsr || !this.fplCursor()) return null;
    if (!route.length) return 0; // no saved selection until the pilot creates a plan
    if (!this.fplRow) this.fplRow = planRow(route, clamp(this.state.activeLeg, 0, Math.max(0, route.length - 1)));
    // A blank row represents the end, even as the other display appends new waypoints.
    if (this.fplRow.at === this.fplRow.route.length) return route.length;
    const at = this.fplRow.at;
    const i = followRow(this.fplRow, route);
    if (i !== null) return i;
    this.fplRow = planRow(route, clamp(at, 0, route.length - 1));
    return this.fplRow.at;
  }

  // FMS knob in a window: the outer ring moves the cursor, the inner changes the field (NRST: both scroll the list).
  private fms(outer: boolean, d: number) {
    const u = this.ui;
    if (u.window === "MENU") u.cursor = stepMenu(this.pageMenu().map(on), u.cursor, d);
    // Pilot's Guide p.201, p.222: the large knob selects a flight plan row (the small knob is waypoint entry's).
    const sel = u.window ? null : this.fplSel();
    if (u.window === "ENTRY") this.waypoint.fms(outer, d);
    else if (sel !== null) {
      const route = this.state.route;
      if (outer) this.fplRow = planRow(route, clamp(sel + d, 0, this.has("ENTRY") ? route.length : route.length - 1));
      else if (this.has("ENTRY")) {
        this.insert = insertionAt(route, sel);
        this.waypoint.open(d);
        u.window = "ENTRY";
      }
    }
    if (u.window === "TOOL") this.tool.fms(this.state, outer, d);
    if (u.window === "ALERTS" && outer) u.cursor = clamp(u.cursor + d, 0, Math.max(0, this.messageLines().length - ALERT_ROWS));
    if (u.window === "NRST" && !u.nrstInfo) u.cursor = clamp(u.cursor + d, 0, Math.max(0, this.nearest().length - 1));
    // shortcut: no HOLD mode; add it when a scenario needs DME hold.
    // With an ADF radio the outer knob moves between ADF and DME; the inner knob steps the ADF standby 1 kHz, 190 to 1799.
    // shortcut: no digit-by-digit entry; add it if 1 kHz steps prove too slow.
    const adf = this.adf();
    if (u.window === "DME" && outer && adf) u.dmeField = u.dmeField === "adf" ? "dme" : "adf";
    else if (u.window === "DME" && !outer && adf && u.dmeField === "adf") this.change({ radios: { ...this.state.radios, adf: { ...adf, standby: 190 + mod(adf.standby + d - 190, 1610) } } });
    else if (u.window === "DME" && !outer) u.dmeSource = u.dmeSource === "NAV1" ? "NAV2" : "NAV1";
    if (u.window === "PROC") this.proc.fms(outer, d);
    if (u.window === "DTO") {
      // As the MFD's DIRECT TO: the inner knob spells the identifier, the outer moves to ACTIVATE?.
      const e = this.dtoEntry;
      if (e.editing) outer ? e.outer(d) : e.inner(d);
      else if (outer) u.dto.act = d > 0 && !!this.dtoPoint();
      else if (!this.dtoAct()) e.inner(d);
    }
    if (u.window === "TMR/REF") {
      if (outer) u.cursor = mod(u.cursor + d, TMR_FIELDS.length);
      else this.timerField(d);
    }
    this.set({});
  }

  private dtoPoint() {
    if (this.dtoEntry.editing) return findPoint(this.state, this.dtoEntry.value.replaceAll("_", ""));
    const row = this.dtoRow && followRow(this.dtoRow, this.state.route);
    // The row was changed or removed: nothing to fly to, rather than another occurrence of the identifier.
    return row === null ? undefined : directPoint(this.state, this.ui.dto.id, row);
  }

  /** DIRECT TO's cursor on ACTIVATE?, with a waypoint to activate. */
  private dtoAct() {
    return this.ui.dto.act && !!this.dtoPoint();
  }

  // ENT in DIRECT TO: takes the spelled identifier, then moves to ACTIVATE?, then flies direct.
  private dtoEnt() {
    const u = this.ui;
    const e = this.dtoEntry;
    if (e.editing) {
      if (!this.dtoPoint()) return;
      this.dtoRow = undefined;
      const id = e.ent();
      if (id) u.dto = { id, act: !!findPoint(this.state, id) };
      return;
    }
    const p = this.dtoPoint();
    if (!u.dto.act || !p) u.dto.act = !!p;
    else {
      u.window = null;
      remember(u, p.id);
      this.change(directToPatch(this.state, p, this.dtoRow?.at)); // dtoPoint() has just followed the row
    }
  }

  /** The TMR/REF timer, seconds. */
  timerValue() {
    return this.timerNow().time;
  }

  // Pilot's Guide p.57: a countdown reaching zero counts up from zero, whether or not tick() has noticed yet.
  private timerNow() {
    const t = this.ui.timer;
    const run = t.running ? (this.now() - t.since) / 1000 : 0;
    const left = t.base - run;
    return t.up || (t.running && left <= 0) ? { up: true, time: t.up ? t.base + run : -left } : { up: false, time: left };
  }

  // The inner FMS knob on a TMR/REF field (TMR_FIELDS order).
  private timerField(d: number) {
    const u = this.ui;
    const t = u.timer;
    const s = this.state;
    switch (TMR_FIELDS[u.cursor]) {
      case "time": if (!t.running) t.initial = t.base = Math.max(0, t.base + d * 60); break;
      case "dir": { const n = this.timerNow(); Object.assign(t, { base: n.time, since: this.now(), up: !n.up }); break; }
      case "action": break;
      case "minimums": this.change({ minimums: s.minimums === null ? Math.round(s.alt / 100) * 100 : null }); break;
      case "minalt": if (s.minimums !== null) this.change({ minimums: stepBaro(s.minimums, d) }); break;
      default: {
        const v = TMR_FIELDS[u.cursor] as VSpeed;
        // Clockwise ON, counterclockwise OFF (Nav III p.51).
        this.change({ vspeedsOn: { ...s.vspeedsOn, [v]: d > 0 } });
      }
    }
  }

  // ENT on the timer's action field: START?, STOP?, RESET?.
  private timerAction() {
    const t = this.ui.timer;
    if (TMR_FIELDS[this.ui.cursor] !== "action") return;
    this.ui.timerExpired = false;
    // Pilot's Guide p.57-58: STOP? reads RESET?, which returns a countdown short of zero to its time, else zeroes it.
    if (t.running) {
      const n = this.timerNow();
      Object.assign(t, { base: n.time, up: n.up, running: false, stopped: true });
    }
    else if (t.stopped) Object.assign(t, { base: t.up ? 0 : t.initial, stopped: false });
    // A countdown from zero has nothing to count down: it counts up, with no TIMER EXPIRD.
    else Object.assign(t, { running: true, since: this.now(), up: t.up || t.base === 0 });
  }

  private timerLabel() {
    const t = this.ui.timer;
    return t.running ? "STOP?" : t.stopped ? "RESET?" : "START?";
  }

  private messageLines() {
    return alertLines(this.alertList(), this.host.alertFits);
  }

  /** The host's messages, then the PFD's own. */
  alertList() {
    return this.ui.timerExpired ? [...this.state.alerts, TIMER_EXPIRED] : this.state.alerts;
  }

  /** Call once a second: the timer counting down to zero, XPDR code entry and softkeys timing out. True when it redrew. */
  tick(): boolean {
    const u = this.ui;
    const t = u.timer;
    let redraw = false;
    if (t.running && !t.up && this.timerNow().up) {
      Object.assign(t, { up: true, base: 0, since: t.since + t.base * 1000 }); // counts down to zero, then up from then
      redraw = u.timerExpired = true; // the trainer posts TIMER EXPIRD until the timer is next started, stopped or reset
    }
    const xpdrIdle = (u.menu === "xpdr" || u.menu === "code") && this.now() - u.xpdrKeyAt >= XPDR_IDLE_MS;
    if ((u.xpdrEdit !== null && this.now() - u.xpdrAt > XPDR_ENTRY_MS) || xpdrIdle) {
      // The trainer: entry times out 10 s after the last key, back to the code and the top menu. The Pilot's Guide
      // (p.123): the transponder softkeys go back to the top after 45 s without a press.
      u.xpdrEdit = null;
      this.go("top");
      redraw = true;
    }
    if (redraw) this.set({});
    return redraw;
  }

  /** The transponder readout (updateTransponder): white in OFF, STBY, TEST; green in GND, ON, ALT. A code being entered
   * shows what is typed so far. The trainer: OFF and TEST read STBY, and a mode or code just chosen holds for 2 s. */
  xpdrView(): { mode: string; white: boolean; code: string } {
    const x = this.state.xpdr;
    const h = this.ui.xpdrHold;
    const held = this.now() < h.until;
    const m = xpdrModeText((held && h.mode) || x.mode);
    const code = this.ui.xpdrEdit === null ? ((held && h.code) || x.code).padStart(4, "0") : this.ui.xpdrEdit.padEnd(4, " ");
    return { mode: x.ident ? "IDNT" : m.text, white: m.white, code };
  }

  /** Time of day for the TIME field, seconds: the host's, else the computer's clock. */
  clock(): number {
    const now = new Date(this.now());
    return this.state.time ?? now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();
  }

  /** The flight plan window (setFlightPlan / updateFlightPlan), including a blank entry row for profiles with ENTRY: its rows, the
   * active one, and the plan's name. Legs already flown show blanks. Null while hidden. */
  fplView(): { rows: Record<string, string>[]; active: number; /** The row under the cursor; null with none. */ sel: number | null; name: string } | null {
    const s = this.state;
    if (!this.ui.fpl || this.ua || (!s.route.length && !this.has("ENTRY"))) return null;
    const legs = s.route.map((r) => routePoint(r, s.points, s.airports));
    const here = Number.isFinite(s.lat) && Number.isFinite(s.lon), dto = s.directFrom && !s.directFrom.offRoute ? s.directFrom : null;
    const rows = legs.map((p, i) => {
      // After a Direct-To the active leg runs from where it started; the active waypoint's DIS is from the aircraft (as
      // on the MFD: Nav III Figures 5-56, 5-86; pp.190, 192).
      const prev = dto && i === s.activeLeg ? dto : legs[i - 1];
      const leg = prev && p ? bearingDistance(prev.lat, prev.lon, p.lat, p.lon) : null;
      const flown = i < s.activeLeg;
      const dist = i === s.activeLeg && p && here ? bearingDistance(s.lat, s.lon, p.lat, p.lon).dist : leg?.dist;
      if (p?.hold) {
        const h = holdRow(p.hold, "nm");
        return { ID: h.Leg, Type: "", DTK: h.DTK, DIS: h.DIS };
      }
      return {
        ID: (p?.id ?? String(s.route[i])).slice(0, 7),
        Type: (p?.role ?? "").slice(0, 4).toLowerCase(), // v13 trainer: faf, map (FG1000 has no roles)
        DTK: flown ? "___°" : leg ? deg3(leg.brg - s.magVar) : "",
        DIS: flown ? "___nm" : dist !== undefined ? `${nmValue(dist)}nm` : "",
      };
    });
    const sel = this.fplSel();
    if (sel === legs.length) rows.push({ ID: "______", Type: "", DTK: "", DIS: "" });
    return { rows, active: legs.length ? s.activeLeg : -1, sel, name: planName(legs) };
  }

  /** The inset map (setInsetMapVisible): shown, its range and declutter, and pan mode's pointer with what is under it. */
  insetView() {
    const u = this.ui;
    const s = this.state;
    const on = u.inset && !this.ua;
    const named = () => [...s.points, ...s.route.filter((r): r is MapPoint => typeof r !== "string")];
    return { on, range: u.insetRange, dcltr: u.dcltr, pan: u.pan, info: on && u.pan ? panInfo(u.pan, this.panView(), s, named(), s.magVar) : null };
  }

  /** The inset map window pan mode moves over. */
  panView(): PanView {
    const g = this.host.inset ?? { w: 200, h: 200, px: 100, bar: 0 }; // shortcut: a stand-in for a host without a map
    return { w: g.w, h: g.h, scale: g.px / this.ui.insetRange, up: 0, lat: this.state.lat, bar: g.bar };
  }

  /** The open window's contents; null with none, or one an unusual attitude removes (Pilot's Guide: the Bearing
   * Information, Alerts and Annunciation windows can be displayed). */
  windowView(): WindowView | null {
    const u = this.ui;
    const s = this.state;
    const w = u.window;
    if (w === null || (this.ua && w !== "ALERTS" && w !== "DME")) return null;
    switch (w) {
      case "NRST": return { kind: w, list: this.nearest(), cursor: u.cursor, info: u.nrstInfo };
      case "TMR/REF": return { kind: w, ...this.timerNow(), action: this.timerLabel(), field: TMR_FIELDS[u.cursor] };
      case "DME": return { kind: w, source: u.dmeSource, field: u.dmeField };
      case "SETUP": return { kind: w };
      case "ENTRY": return { kind: w, ...this.waypoint.view() };
      case "DTO": {
        const p = this.dtoPoint();
        const apt = p?.type === "APT" ? s.airports.find((a) => a.id === p.id) : undefined;
        const bd = p && bearingDistance(s.lat, s.lon, p.lat, p.lon);
        return {
          kind: w, id: this.dtoEntry.editing ? this.dtoEntry.value : p?.id ?? u.dto.id, act: u.dto.act && !!p,
          name: p?.name ?? "", city: apt?.city ?? p?.city ?? "", crs: bd ? bd.brg - s.magVar : null, dis: bd ? bd.dist : null,
        };
      }
      case "PROC": {
        const f = this.proc;
        if (f.view === "menu") return { kind: w, view: "menu", items: PROC_MENU.map((label, i) => ({ label, enabled: f.enabled(i) })), item: f.item };
        if (f.view === "ask") return { kind: w, view: "ask", question: f.question(), yes: f.yes };
        return {
          kind: w, view: "select", proc: f.kind, grp: f.grp, airport: this.procEntry.editing ? this.procEntry.value : f.airport,
          name: s.airports.find((a) => a.id === f.airport)?.name ?? null, procedure: f.procs()[f.apr]?.name ?? null, any: f.procs().length > 0,
          trans: f.transitions()[f.trans] ?? "", rwy: f.runways()[f.rwy] ?? "", baro: f.baro,
        };
      }
      case "MENU": return { kind: w, options: this.pageMenu().map((o) => ({ label: o.label, enabled: on(o) })), cursor: u.cursor };
      case "TOOL": return { kind: w, rows: this.tool.rows(s) };
      case "ALERTS": {
        const lines = this.messageLines();
        u.cursor = Math.min(u.cursor, Math.max(0, lines.length - ALERT_ROWS));
        return { kind: w, alerts: lines.slice(u.cursor, u.cursor + ALERT_ROWS) };
      }
    }
  }
}
