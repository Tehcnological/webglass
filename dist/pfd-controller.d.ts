import { type RadioFailure, type Radios } from "./surround.js";
import { type Input } from "./bezel.js";
import { type Airspace, type DirectFrom, type MapPoint } from "./map.js";
import { type Pan, type PanView } from "./pan.js";
import { type Airport, type Procedure } from "./nav.js";
import { type Key } from "./ui-model.js";
import { WaypointEntry } from "./waypoint-entry.js";
import { type ToolRow } from "./fpl-tools.js";
import { EngineCalc } from "./eis.js";
import { type Later } from "./page.js";
import type { AfcsDisplay } from "./afcs.js";
import type { Engine } from "./glass-mfd.js";
import type { ProcKind } from "./nav.js";
export type CdiSource = "GPS" | "NAV1" | "NAV2" | "OFF";
export type BrgSource = "OFF" | "NAV1" | "NAV2" | "GPS" | "ADF";
/** What a bearing source points at: a station or waypoint, its bearing (magnetic) and distance (nm). */
export interface Pointer {
    id: string;
    bearing: number;
    distance?: number;
}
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
    /** Flight director command bars; null hides them. */ fd: {
        pitch: number;
        roll: number;
    } | null;
    /** The GFC 700's annunciations (`Afcs.update`'s `display`): the AFCS status box and FLC's airspeed reference. Null blanks them. */
    afcs: AfcsDisplay | null;
    radios: Radios;
    /** Audio panel COM MIC selection. Defaults to COM1, null when neither transceiver is selected. */ comMic?: 1 | 2 | null;
    /** NAV and COM volume, 0 to 1; a change shows on the radios for 2 seconds. */ navVolume: number;
    comVolume: number;
    /** NAV station identifier audio, switched by pushing the NAV volume knob. */ navIdent: boolean;
    /** Active flight plan leg in the top bar; `from` null is a direct-to. Null blanks it. */
    leg: {
        from: string | null;
        to: string; /** nm */
        dis: number; /** degrees */
        brg: number;
    } | null;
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
    /** Wind, true direction it blows from and knots; null shows NO DATA. */ wind: {
        direction: number;
        speed: number;
    } | null;
    xpdr: {
        mode: XpdrMode; /** Four digits. */
        code: string;
        ident: boolean; /** Shared IDENT expiry, ms on the host clock. */
        identUntil?: number;
    };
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
export type PfdChange = Partial<PfdState> & {
    aligning?: boolean;
};
export type Failure = "attitude" | "airspeed" | "altitude" | "vsi" | "heading" | RadioFailure;
/** How long the AHRS aligns at power-up, seconds, once the screen is up: an owner decision from the aircraft. The Line
 * Maintenance Manual's 40 to 60 s (p.130) runs from PFD power-up, so it includes the screen's own boot, not shown here. */
export declare const AHRS_ALIGN_S = 20;
/** How long air data is invalid at power-up, seconds. Assumed: the manuals give the AHRS's time only, and the ADC is
 * ready well before it. */
export declare const ADC_START_S = 5;
/**
 * The power-up start-up (Line Maintenance Manual; FG1000 starts with everything valid): attitude and heading (the
 * magnetometer's data comes through the AHRS) invalid while the AHRS aligns, `seconds`, and air data for the first
 * `ADC_START_S` of it. `changed` is called as each ends.
 */
export declare class Startup {
    /** The instruments still invalid, as `PfdState.failed`. */ failed: Partial<Record<Failure, boolean>>;
    private timers;
    private listeners;
    constructor(seconds: number, changed?: () => void, after?: Later);
    get aligning(): boolean;
    /** Watch a common ADC and AHRS. A display attached after alignment needs no further events. */
    subscribe(changed: () => void): () => void;
    stop(): void;
}
export declare const DEFAULTS: PfdState;
/** SETUP: the PFD SETUP MENU; MENU: the flight plan's PAGE MENU. */
export type PfdWindow = "TMR/REF" | "NRST" | "ALERTS" | "DME" | "SETUP" | "MENU" | "DTO" | "PROC" | "TOOL" | "ENTRY";
export declare const TMR_FIELDS: readonly ["time", "dir", "action", "Vglide", "Vr", "Vx", "Vy", "minimums", "minalt"];
export type TmrField = (typeof TMR_FIELDS)[number];
/** Display settings the menus change, as FG1000 keeps them in the page and its controller. */
export declare function pfdUi(): {
    menu: string;
    inset: boolean;
    insetRange: number;
    dcltr: number;
    window: PfdWindow | null;
    cursor: number;
    nrstInfo: boolean;
    layers: Record<string, boolean>;
    synvis: Record<string, boolean>;
    wind: number;
    meters: boolean;
    hpa: boolean;
    stdBaro: boolean;
    xpdrEdit: string | null;
    fpl: boolean;
    /** The flight plan window's cursor (a profile with `fplCursor`): on as the window opens, the FMS push toggles it. */ fplCrsr: boolean;
    /** This display's recent waypoint entries and direct-to targets. */ recent: string[];
    /** The radios the tuning knobs work on (the cyan box). */ sel: {
        nav: 1 | 2;
        com: 1 | 2;
    };
    /** When the code entry last changed; the code VFR goes back to; what a mode key or new code holds on the readout. */
    xpdrAt: number;
    vfrSaved: string | null;
    xpdrHold: {
        until: number;
        mode?: XpdrMode;
        code?: string;
    };
    /** Last softkey press on either transponder menu. */ xpdrKeyAt: number;
    /** The generic timer; `initial` is the time a countdown resets to; `stopped` reads RESET?. */
    timer: {
        up: boolean;
        running: boolean;
        base: number;
        since: number;
        initial: number;
        stopped: boolean;
    };
    timerExpired: boolean;
    /** The messages acknowledged: those the ALERTS window opened on, or its key acknowledged. */ alertsSeen: string[];
    /** PFD > DME shows the DME window; DME TUNING picks its NAV radio. */ dme: boolean;
    dmeSource: "NAV1" | "NAV2";
    /** The ADF/DME window's field under the cursor; ADF only with an ADF radio. */ dmeField: "adf" | "dme";
    /** The window the PAGE MENU belongs to. */ menuOf: "FPL" | "DTO";
    /** DIRECT TO: the waypoint, and whether the cursor is on ACTIVATE? (else on the identifier). */ dto: {
        id: string | null;
        act: boolean;
    };
    /** Pan mode on the inset map (joystick push), or null. */ pan: Pan | null;
};
export type PfdUi = ReturnType<typeof pfdUi>;
/** A row of the NRST window: an airport, its magnetic bearing and distance (nm). */
export interface NrstRow {
    a: Airport;
    brg: number;
    dist: number;
}
/** An open window's contents, as the drawing shows them. */
export type WindowView = {
    kind: "NRST";
    list: NrstRow[];
    cursor: number;
    info: boolean;
} | ({
    kind: "ENTRY";
} & ReturnType<WaypointEntry["view"]>) | {
    kind: "TMR/REF"; /** Seconds. */
    time: number;
    up: boolean;
    action: "START?" | "STOP?" | "RESET?";
    field: TmrField;
} | {
    kind: "DME";
    source: "NAV1" | "NAV2";
    field: "adf" | "dme";
} | {
    kind: "SETUP";
}
/** `id` null: none yet; while spelled, the characters with blanks as "_". `crs` magnetic, `dis` nm, from the aircraft. */
 | {
    kind: "DTO";
    id: string | null;
    act: boolean;
    name: string;
    city: string;
    crs: number | null;
    dis: number | null;
} | {
    kind: "PROC";
    view: "menu";
    items: {
        label: string;
        enabled: boolean;
    }[];
    item: number;
} | {
    kind: "PROC";
    view: "ask";
    question: string;
    yes: boolean;
} | {
    kind: "PROC";
    view: "select";
    proc: ProcKind; /** The cursor's field. */
    grp: string;
    /** The airport, or while spelled its characters; its name. */ airport: string | null;
    name: string | null;
    /** The selected procedure (null: none), whether there are any, its transition, runway and BARO minimums. */
    procedure: string | null;
    any: boolean;
    trans: string;
    rwy: string;
    baro: number | null;
} | {
    kind: "MENU";
    options: {
        label: string;
        enabled: boolean;
    }[];
    cursor: number;
} | {
    kind: "TOOL";
    rows: ToolRow[];
} | {
    kind: "ALERTS";
    alerts: string[];
};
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
    inset?: {
        w: number;
        h: number;
        px: number;
        bar: number;
    };
    later?: Later;
    /** Milliseconds, as Date.now. */ now?: () => number;
}
export declare class PfdController {
    private host;
    readonly profile: PfdProfile;
    state: PfdState;
    readonly ui: PfdUi;
    /** In an unusual attitude as of the last set(). */ ua: boolean;
    /** The engine strip's lean assist and fuel calculator, for reversionary mode. */ readonly engine: EngineCalc;
    private readonly startup;
    private readonly stopStartup;
    private alertsOpen;
    private lostGp;
    private readonly later;
    private readonly now;
    /** Cancels the IDNT under way: one 18 s timer, restarted by each IDENT. */ private identStop?;
    /** Pan mode ends after a minute with no joystick input, as on the MFD. */
    private idle;
    /** DIRECT TO's identifier, spelled with the FMS knob. */ private dtoEntry;
    /** The flight plan row DIRECT TO opened on, as the MFD's edits move it. */ private dtoRow?;
    /** PROC: the same flow as the MFD's PROCEDURES page; its airport identifier is spelled in `procEntry`. */ private proc;
    private procEntry;
    /** The window the flight plan menu's Closest Point of FPL and Parallel Track open. */ private tool;
    /** The flight plan row under the cursor, as the MFD's edits move it; unset until the cursor first needs it. */ private fplRow?;
    private waypoint;
    private insert?;
    constructor(host?: PfdHost, profile?: PfdProfile);
    /** True while the AHRS aligns at power-up. */
    get aligning(): boolean;
    /** The instruments to flag: the host's failures and those still starting up. */
    failed(): Partial<Record<Failure, boolean>>;
    /** Nav III Fig. 2-11. Null hides the scale. A null deviation calls for NO GS or NO GP. */
    glide(): {
        kind: "GS" | "GP";
        dev: number | null;
    } | null;
    /** The ADF radio, when the host supplies one and the skin draws its field. */
    private adf;
    /** Stops the timers. */
    destroy(): void;
    /** Merge new values into the state and redraw. */
    set(patch: Partial<PfdState>): void;
    input(i: Input): void;
    /** Apply a change the pilot made and report it. */
    change(patch: PfdChange, accepted?: () => void): void;
    go(menu: string): void;
    private has;
    /** Opens `w`, or closes it if it is open; nothing where the profile has no such window. */
    openWindow(w: PfdWindow): void;
    /** The softkeys, from the profile's menu; in an unusual attitude its top level. */
    softkeys(): Key[];
    xpdrVfr(): void;
    xpdrCode(): void;
    xpdrDigit(d: string): void;
    xpdrCancel(): void;
    /** A mode or code the pilot chose, which the readout holds for 2 s (the trainer). */
    xpdrSet(patch: {
        mode?: XpdrMode;
        code?: string;
    }): void;
    ident(): void;
    defaults(): void;
    private nearest;
    /** The PAGE MENU options, the flight plan's or the DIRECT TO window's; those without `patch` or `tool` are dim. */
    private pageMenu;
    private legConfirm;
    /** Asks `c` in the TOOL window (a profile without it does nothing). */
    private ask;
    /** The profile draws the flight plan window's cursor, and the window shows. */
    private fplCursor;
    /** The flight plan row under the cursor, or null with it off. It follows the other display's edits; where its own row
     * changed or went, the cursor stays at the same place in the list. */
    fplSel(): number | null;
    private fms;
    private dtoPoint;
    /** DIRECT TO's cursor on ACTIVATE?, with a waypoint to activate. */
    private dtoAct;
    private dtoEnt;
    /** The TMR/REF timer, seconds. */
    timerValue(): number;
    private timerNow;
    private timerField;
    private timerAction;
    private timerLabel;
    private messageLines;
    /** The host's messages, then the PFD's own. */
    alertList(): string[];
    /** Call once a second: the timer counting down to zero, XPDR code entry and softkeys timing out. True when it redrew. */
    tick(): boolean;
    /** The transponder readout (updateTransponder): white in OFF, STBY, TEST; green in GND, ON, ALT. A code being entered
     * shows what is typed so far. The trainer: OFF and TEST read STBY, and a mode or code just chosen holds for 2 s. */
    xpdrView(): {
        mode: string;
        white: boolean;
        code: string;
    };
    /** Time of day for the TIME field, seconds: the host's, else the computer's clock. */
    clock(): number;
    /** The flight plan window (setFlightPlan / updateFlightPlan), including a blank entry row for profiles with ENTRY: its rows, the
     * active one, and the plan's name. Legs already flown show blanks. Null while hidden. */
    fplView(): {
        rows: Record<string, string>[];
        active: number; /** The row under the cursor; null with none. */
        sel: number | null;
        name: string;
    } | null;
    /** The inset map (setInsetMapVisible): shown, its range and declutter, and pan mode's pointer with what is under it. */
    insetView(): {
        on: boolean;
        range: number;
        dcltr: number;
        pan: Pan | null;
        info: {
            label: string;
            dis: string;
            brg: string;
            lat: number;
            lon: number;
        } | null;
    };
    /** The inset map window pan mode moves over. */
    panView(): PanView;
    /** The open window's contents; null with none, or one an unusual attitude removes (Pilot's Guide: the Bearing
     * Information, Alerts and Annunciation windows can be displayed). */
    windowView(): WindowView | null;
}
