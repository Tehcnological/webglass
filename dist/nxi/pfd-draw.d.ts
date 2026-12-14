import { type SoftkeyDraw, type NavBarDraw, type ComBarDraw, type StatusDraw, type PopupDraw } from "./kit.js";
/** A bearing pointer; `brg` null when the selected source has nothing to point at (dashes, no needle). */
export interface BearingDraw {
    src: string;
    ident: string;
    brg: number | null;
    dis?: string; /** NO DATA in the distance's place (PDF 75). */
    noData?: boolean;
}
export interface VdevDraw {
    letter: string;
    ink?: string;
    mark?: "chevron" | "diamond" | "preview" | "pentagon" | "nogp";
    /** Dots, + when the path is above the aircraft. */ dev?: number;
    /** Dots either side: the acceptable window. */ limits?: number;
    warn?: boolean;
    preview?: number;
}
export interface PfdDraw {
    pitch: number;
    roll: number;
    slip: number;
    /** Flight director command relative to the aircraft, degrees: pitch above the symbol, roll right of it; null hides it. */ fd: {
        pitch: number;
        roll?: number;
    } | null;
    ias: number;
    iasTrend: number; /** At or past VNE: the airspeed pointer red (PDF 48). */
    overspeed?: boolean;
    refIas: number | null;
    tas: number | null; /** Overspeed: MAXSPD flashes yellow in the reference box. */
    maxspd?: boolean;
    /** [label, knots], lowest first. */ vspeeds: [string, number][];
    /** [from, to, fill, half width]. */ bands: [number, number, string, boolean?][];
    alt: number;
    selAlt: number | null;
    baro: string | null;
    baroUnit: string;
    /** Predicted altitude change over 6 seconds, feet; absent: worked out from `vs`. */ altTrend?: number;
    /** Unusual attitude: the selected altitude, HDG and CRS boxes, OAT, transponder and clock are left off. */ ua?: boolean;
    mins: {
        src: string;
        alt: number;
        fill?: string;
    } | null;
    selAltAlert?: "inverse" | "yellow" | null;
    vnavTarget?: number | null;
    vdev?: VdevDraw | null;
    marker?: "O" | "M" | "I" | null;
    vs: number;
    selVs: number | null;
    rvs?: number | null;
    hdg: number;
    selHdg: number;
    trk: number;
    turn: number;
    cdi: {
        src: string;
        mode?: string;
        crs: number; /** Pixels right of the pointer; null: no valid deviation, no CDI. */
        dev: number | null;
        toFrom: "TO" | "FROM" | null;
        flag?: string;
        dr?: boolean;
        devInk?: string;
        crsLabel?: string; /** GPS crosstrack error, nm, past two dots (PDF 60). */
        xtk?: string;
    };
    brg1: BearingDraw | null;
    brg2: BearingDraw | null;
    nav: NavBarDraw;
    com: ComBarDraw;
    status: StatusDraw;
    oat: number;
    oatX?: number;
    xpdr: {
        code: string;
        mode: string;
        fill: string;
        entry?: string | null;
        fms?: boolean;
    };
    tmr: string;
    lcl: string;
    softkeys: SoftkeyDraw[];
    /** Attitude failed, or the AHRS aligning. */ att?: "fail" | "align" | null;
    attMsg?: string;
    fail?: {
        ias?: boolean;
        alt?: boolean;
        vsi?: boolean;
        hdg?: boolean;
        oat?: boolean;
        xpdr?: boolean;
    };
    inset?: {
        body: string;
        x?: number;
        y?: number;
        w?: number;
        h?: number;
    } | null;
    hsiMap?: {
        body: string;
        range?: [string, string];
    } | null;
    dme?: {
        src: string;
        freq: string;
        dis: string;
    } | null;
    /**
     * Wind (PDF 91), by option: 1 an arrow relative to the nose with speed and true direction, 2 the crosswind arrow and
     * speed, 3 headwind and crosswind arrows with their speeds. `head` + is a headwind, `cross` + from the right, knots.
     */
    wind?: {
        opt: number;
        rel: number;
        spd: N;
        dir: number;
        head: number;
        cross: number;
    } | null;
    /** Meters (ALT Units): the altitude and selected altitude in meters. */ meters?: {
        alt: number;
        sel: number | null;
    } | null;
    popups: PopupDraw[];
    /** Markup over the display, under the top bars and softkeys. */ extra?: string;
    /** Markup over the top bars (failure flags, flashing mode boxes). */ top?: string;
}
type N = number | string;
/** An altitude as hundreds (with its sign) and the last two digits, padded when hundreds lead: 4037 "40" "37", -50 "-" "50". */
export declare const selAltRuns: <T>(ft: number, f: (big: string, small: string) => T) => T;
/** The PFD's screen markup in layers, bottom first, so a frame can replace only the layers that changed (as mfdLayers). */
export declare function pfdLayers(s: PfdDraw): string[];
/** The PFD's screen markup (the caller supplies the <svg> and DEFS). */
export declare const drawPfd: (s: PfdDraw) => string;
export {};
