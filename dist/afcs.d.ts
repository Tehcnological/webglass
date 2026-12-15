import type { PfdState } from "./glass-pfd.js";
/** The AFCS keys on the MFD's bezel, as bezel Controls. */
export declare const AFCS_KEYS: readonly ["AP", "FD", "HDG", "ALT", "NAV", "VNV", "APR", "BC", "VS", "FLC", "NOSE_UP", "NOSE_DN"];
export type AfcsKey = (typeof AFCS_KEYS)[number];
/** MET models the trim arm switch for disconnect and acknowledgement only. For CWS see `cws`. */
export type AfcsSwitch = "AP_DISC" | "MET" | "GA";
export type Lateral = "ROL" | "HDG" | "GPS" | "VOR" | "LOC" | "VAPP" | "BC" | "GA" | "TO";
export type Vertical = "PIT" | "ALT" | "ALTS" | "ALTV" | "VS" | "FLC" | "VPTH" | "GS" | "GP" | "GA" | "TO";
export type AfcsInput = Pick<PfdState, "pitch" | "roll" | "heading" | "ias" | "alt" | "vsi" | "headingBug" | "course" | "selectedAlt" | "cdiSource" | "cdiDots" | "cdiValid" | "gs" | "gpsMode" | "radios" | "failed"> & Partial<Pick<PfdState, "route" | "activeLeg" | "directFrom" | "susp">> & {
    /**
     * The host's vertical profile (VNV), null without one: feet above the descent path (null until the path is valid,
     * from a minute before top of descent), the active VNV target altitude, and the vertical speed required, fpm.
     */
    vnv?: {
        dev: number | null;
        target: number;
        vsr: number;
    } | null;
    /** On the ground the GA switch selects takeoff mode. */ onGround?: boolean;
    /**
     * AFCS failures the host flags (Pilot's Guide, AFCS status alerts; the trainer's strings): `roll` (ROLL), `pitch`
     * (PTCH) and `system` (AFCS) disconnect the autopilot and keep it off, the flight director staying; `pitchTrim`,
     * `rollTrim` and `yawTrim` (PTRM, RTRM, YTRM) only show, the pilot disengaging the autopilot; `pft` fails the
     * preflight test (PFT in red), which keeps both off.
     */
    faults?: Partial<Record<"roll" | "pitch" | "system" | "pitchTrim" | "rollTrim" | "yawTrim" | "pft", boolean>>;
};
export interface AfcsField {
    text: string;
    color: "white" | "green" | "yellow" | "red";
    flash: boolean;
}
/** What the PFD draws: the AFCS status box in its header, and the airspeed reference box above the airspeed tape. */
export interface AfcsDisplay {
    lateralArmed: AfcsField;
    lateralActive: AfcsField;
    status: AfcsField;
    verticalActive: AfcsField;
    verticalReference: AfcsField;
    verticalArmed: AfcsField;
    /** FLC's airspeed reference, knots, with its bug; null hides them. */ airspeedRef: number | null;
    /** Overspeed: MAXSPD flashes yellow in the airspeed reference box. */ maxspd: boolean;
    /** The AFCS status alert above the airspeed tape: PFT (white while the preflight test runs, red if it failed), or
     * AFCS, PTCH, ROLL, PTRM, RTRM or YTRM in red; blank otherwise. */ alert: AfcsField;
}
/** An active disconnect aural alert. Times use update's simulation clock in ms. A null end means until acknowledged. */
export interface AfcsTone {
    readonly kind: "preflight" | "manual" | "automatic";
    readonly start: number;
    readonly end: number | null;
}
export interface AfcsOutput {
    /** The same object until the next alert or silence, independent of annunciator flashing. */
    tone: AfcsTone | null;
    /** Command bars, degrees; null when the flight director is off. */ fd: {
        pitch: number;
        roll: number;
    } | null;
    /** The servos are flying: the host moves the aircraft toward `fd`. False while CWS is held. */ ap: boolean;
    display: AfcsDisplay;
}
export interface AfcsOptions {
    /** Highest autopilot airspeed, knots: above it MAXSPD shows and the flight director pitches up. Set the aircraft's. */
    maxSpeed?: number;
    /** The preflight test, seconds (default `PFT_S`; 0 skips it): it starts at the first `update` with valid attitude, so
     * after the AHRS aligns. */
    pft?: number;
    /** Called once when the preflight test passes, where the real unit sounds the autopilot disconnect tone. */
    onPreflightPass?: () => void;
    /** The host supplies the failure sound. The Guide identifies the event but gives no waveform. */
    onPreflightFail?: () => void;
}
/** Lower end of the Nav III Line Maintenance Manual's 10-15 s (p.4-45). */
export declare const PFT_S = 10;
export declare class Afcs {
    private options;
    private ap;
    private fdOn;
    private held;
    private lat;
    private latArmed;
    private navKey;
    private navSrc;
    private vert;
    private vnvSel;
    private ack;
    private apprV;
    private ref;
    private hdgErr;
    private flash;
    private s;
    private now;
    /** When the preflight test ends, ms: null until attitude is valid, 0 once it has passed. */
    private pftEnd;
    private pftFailed;
    private tone;
    constructor(options?: AfcsOptions);
    /** Servo power restored (Line Maintenance Manual p.2-81). An ordinary sensor recovery is not a power cycle. */
    cycleServos(): void;
    /** Uses the last update's aircraft state. Optionally timestamp the key in ms between updates. */
    press(key: AfcsKey | AfcsSwitch, now?: number): void;
    /** The control wheel steering button, held down (true) and released. */
    cws(down: boolean): void;
    /** Steps the AFCS to `now` (ms) with the aircraft's state and returns what to draw and fly. */
    update(s: AfcsInput, now: number): AfcsOutput;
    /** The preflight test is running, or has failed. */
    private get testing();
    private get attitudeLost();
    private get headingLost();
    private get speedLost();
    private get glideDataLost();
    private get airDataLost();
    /** A ROLL, PTCH or AFCS failure: no autopilot. */
    private get servoFault();
    /** Flight director on in its default modes, Roll Hold and Pitch Hold. */
    private activate;
    private off;
    private disconnect;
    /** A key for one axis: turns the flight director on first, and stops that axis's flashing. */
    private lateral;
    private vertical;
    /** Roll Hold, holding the bank (or wings level after a reversion). */
    private rol;
    private pit;
    private setHdg;
    private setVert;
    private nose;
    /** What the selected source gives NAV and APR: GPS, VOR or LOC; null with nothing to fly. */
    private navKind;
    private freq;
    private cancelGlide;
    private navigate;
    private vnvKey;
    /** CWS: the references follow the aircraft while it is hand flown, and are kept on release. */
    private sync;
    /** LOC and BC capture only within 105° of the course. */
    private inside;
    private lateralTransitions;
    private lostVertical;
    /** The altitude capture armed now, if any: ALTV when the VNV target comes before the selected altitude. */
    private capture;
    private verticalTransitions;
    private command;
    private get maxSpeed();
    private overspeed;
    private draw;
}
/**
 * A toy for the demos, not flight dynamics (this package's own; FG1000 has none): `dt` seconds of the aircraft flying
 * toward the command bars `fd` at fixed power. Pitch moves up to 3°/s, roll 8°/s, airspeed 2 kt/s; the host clamps `dt`.
 */
export declare function toyFly(ac: Pick<AfcsInput, "pitch" | "roll" | "ias" | "alt" | "heading" | "course" | "cdiDots">, fd: {
    pitch: number;
    roll: number;
}, dt: number): {
    pitch: number;
    roll: number;
    ias: number;
    vsi: number;
    alt: number;
    heading: number;
    cdiDots: number;
};
