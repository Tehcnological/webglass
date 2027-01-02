export declare const W = 1024, H = 768;
export declare const WHITE = "#ffffff", CYAN = "#00ffff", MAG = "#ff00ff", GREEN = "#00ff00", YELLOW = "#ffff00", RED = "#ff0000", DK_YELLOW = "#a09000";
export declare const LGRAY = "#b0b0b0", NEAR_WHITE = "#f0f0f0", FRAME_GRAY = "#909090", LINE_GRAY = "#808080", PANEL_GRAY = "#303030", DIS_GRAY = "#404040";
/** The MFD's own grays: labels, unusable options, window fill, value white, window border, button and rule edge; amber. */
export declare const TITLE_GRAY = "#b7b7b7", OFF_GRAY = "#464646", MFD_PANEL = "#323232", VAL_WHITE = "#f5f5f5", WIN_GRAY = "#969696", EDGE_GRAY = "#989fae", AMBER = "#ffdc24";
type N = number | string;
/** Escape XML/HTML special characters (`&`, `<`, `>`, `"`, `'`) for safe SVG text and attribute interpolation. */
export declare const esc: (s: N) => string;
declare const RAW_SVG: unique symbol;
/** Trusted internal SVG text markup (e.g. `<tspan>` runs produced by `blanks()`). Plain strings are always escaped. */
export interface RawText {
    readonly [RAW_SVG]: string;
    toString(): string;
}
export type TextContent = N | RawText;
/** Explicit opt-in wrapper for trusted internal SVG `<tspan>` markup. Never pass untrusted input. */
export declare const rawText: (svg: string) => RawText;
export declare const safeColor: (c: unknown, fallback?: string) => string;
export declare const safeAnchor: (a: unknown) => string;
export declare const safeCls: (c: unknown) => string;
export declare const safeNum: (v: unknown, fallback?: number) => number;
/** Every gradient, pattern and clip path the skin references, as one <defs>. */
export declare const DEFS: string;
/** Text element; cls "dg" picks the semi-bold digit face. Escapes `s` by default unless passed trusted `RawText`. */
export declare const t: (x: N, y: N, s: TextContent, size: N, fill?: string, anchor?: string, cls?: string) => string;
/** A named group. */
export declare const g: (id: string, body: string) => string;
/** 4-unit etched groove divider. */
export declare const groove: (x1: number, y1: number, x2: number, y2: number) => string;
/** Double-headed swap arrow, about 22 x 16, centered on (cx, cy). */
export declare const swap: (cx: number, cy: number) => string;
/** 1-unit cyan tuning box, 24 tall. */
export declare const tuneBox: (x: number, y: number, w: number) => string;
/** Point at radius r, angle a (degrees clockwise from up) around (cx, cy). */
export declare const pol: (cx: number, cy: number, r: number, a: number) => string;
/** Radial line from r1 to r2 at angle a. */
export declare const ray: (cx: number, cy: number, r1: number, r2: number, a: number) => string;
/** Annulus sector r1 < r2, a1 < a2. */
export declare const sector: (cx: number, cy: number, r1: number, r2: number, a1: number, a2: number) => string;
/** Block with a notch on the left: mouth 30% to 65% of the height, point 55% of the width in (airspeed reference bug and icon). */
export declare const notchL: (x: number, y: number, w: number, h: number) => string;
/** Block centered on cy with a V notch on the right: nh tall, depth deep, optional flat inner end (altitude and VS bugs). */
export declare const notchR: (x: number, cy: number, w: number, h: number, nh: number, depth: number, flat?: number) => string;
/** Thin vertical divider. */
export declare const vline: (x: number, y1: number, y2: number, w?: number) => string;
/** Value with a smaller unit suffix in one <text>, e.g. 700FPM. Escapes `v` and `u` by default unless passed trusted `RawText`. */
export declare const valUnit: (x: N, y: N, v: TextContent, vs: N, u: TextContent, us: N, fill?: string, anchor?: string, cls?: string) => string;
/** Zero-padded three-digit heading or course with a degree sign (360 for north). */
export declare const deg3: (a: number) => string;
/** Blank placeholders: escapes `s` first, then spaces out each run of underscores as trusted `RawText`. */
export declare const blanks: (s: N) => RawText;
/** Rough text width for Saira Semi Condensed. shortcut: no font metrics; widen boxes by hand where a label clips. */
export declare const textW: (s: N, size: number) => number;
/** Measured text width in Saira Semi Condensed (tags and entities stripped), for boxes that fit their text closely. */
export declare const fontW: (s: N, size: number) => number;
/** One softkey as drawn: a label, an optional cyan value at its right, a state and an optional pill. */
export interface SoftkeyDraw {
    label: string;
    value?: string;
    state?: "lit" | "adv" | "pressed" | "disabled" | "warn" | "caut";
    pill?: "off" | "on" | "dim";
    /** The label flashes (the Message key, Pilot's Guide p.39). */ flash?: boolean;
}
/** The softkey bar: twelve tabs at y 733; on the PFD (Figure 2-1) 85 wide from x 2.5 at y 738, 30 tall. */
export declare const softkeyBar: (keys: SoftkeyDraw[], pfd?: boolean) => string;
/** Twelve softkeys from a short list: a string is a plain key, null a blank key, an object passes through. */
export declare const keyRow: (...items: (string | SoftkeyDraw | null | undefined)[]) => SoftkeyDraw[];
export interface NavBarDraw {
    stby: string[];
    act: string[];
    ident?: string[];
    cdi?: number;
    tune?: number;
    w?: number; /** Radios crossed out. */
    failed?: boolean[];
    /** The PFD's layout (Figure 2-1): frequencies 26 on rows 24 apart, a thin divider in place of the groove. */ pfd?: boolean;
}
/** NAV bar, top left. cdi: the radio (1, 2) driving the CDI shows green; tune: the radio with the tuning box. w: 249 on the PFD, 255 on the MFD. */
export declare const navBar: ({ stby, act, ident, cdi, tune, w, failed, pfd }: NavBarDraw) => string;
export interface ComBarDraw {
    act: string[];
    stby: string[];
    tune?: number;
    w?: number; /** Radios crossed out. */
    failed?: boolean[]; /** The PFD's layout. */
    pfd?: boolean;
    /** The COM MIC transceiver (1, 2), its active green (Pilot's Guide PDF 118); null for neither (PA). Omitted: all white. */ mic?: number | null;
}
/** COM bar, top right, mirrored: active toward the center, standby toward the edge; the standby outside the tuning box gray. */
export declare const comBar: ({ act, stby, tune, w, failed, pfd, mic }: ComBarDraw) => string;
export interface StatusDraw {
    /** The active leg's waypoints: `from` null for a direct-to; `to` null with no active leg. */ from: string | null;
    to: string | null;
    /** Distance and bearing to the active waypoint, as shown ("32.1", "168°"); dashes with none. */ dis: string;
    brg: string;
    lat: string;
    latArm: string;
    ap: string;
    vert: string;
    vertRef?: [string, string] | null; /** VS reference arrow: 1 up, -1 down. */
    vertDir?: number;
    vertArm: string;
    posInk?: string;
    /** Colors of the autopilot fields when not the usual (a disconnect's yellow or red AP, an amber mode). */
    inks?: Partial<Record<"lat" | "latArm" | "ap" | "vert" | "vertArm", string>>;
    /** Fields that flash (a mode change, a disconnect). */ flash?: Partial<Record<"lat" | "latArm" | "ap" | "vert" | "vertArm", boolean>>;
}
/** Class for markup that flashes once a second; the display keeps every flash in step with the clock. */
export declare const FLASH = "nxi-flash";
export declare const SCREEN_STYLE: string;
/** Restart every flash and marker blink on the document clock, so a redraw does not reset its phase. */
export declare function syncFlash(root: Element): void;
/**
 * PFD center status bar (Pilot's Guide p.139). Top row: the active leg (from, the leg symbol, to) centered on the left
 * part, DIS and BRG to the active waypoint on the right. Bottom row: lateral armed and active, AP, vertical active with
 * its reference, vertical armed (a second armed mode, GS or GP, at the far right).
 */
export declare const statusBar: ({ from, to, dis, brg, lat, latArm, ap, vert, vertRef, vertDir, vertArm, posInk, inks, flash }: StatusDraw) => string;
/** HDG/CRS style data field (Figure 2-2): 92 x 26 box, black at 50%; label 17 white at the left, value 21.5 at the right. */
export declare const dataBox: (x: number, y: number, label: string, value: string, fill?: string) => string;
/** Bottom strip background (Figure 2-1): y 682.5 to 738, notched about (460, 581.5) around the compass rose, radius 148. */
export declare const strip: () => string;
/** OAT box, lower row of the strip. oat: degrees C. */
export declare const oatBox: (oat: number) => string;
/** Transponder: code and mode in the given color (green replying in the air, white on ground or standby, #303030 off). */
export declare const xpdrBox: (code: string, mode: string, fill?: string) => string;
/** Time box: timer on the upper row, local clock on the lower. */
export declare const timeBox: (tmr: string, lcl: string) => string;
/**
 * Transponder code entry (PDF 145): a block over the code column, typed digits dark from the left, a black cursor cell on
 * the next digit. fms: FMS knob entry, the first pair plain and the pair being set on a block.
 */
export declare const xpdrEntry: (typed: string, mode: string, fill?: string, fms?: boolean) => string;
export interface PopupDraw {
    title: string;
    body?: string;
    w?: number;
    h?: number;
    x?: number;
    y?: number;
    sub?: boolean;
}
/** PFD popup window: 310 x 220 by default, lower right, above the softkeys; 3-unit border, title strip with a rule. sub: the nested dark gray kind. */
export declare const pfdPopup: ({ title, body, w, h, x, y, sub }: PopupDraw) => string;
/**
 * MFD side window, outer size given: a 4-unit gray border, panel gray inside, the title centered at the top. By default
 * 338 wide at the right edge from y 56 to under the softkeys (320 of content), as Direct To and Procedures are.
 */
export declare const mfdWindow: ({ title, body, w, h, x, y }: PopupDraw) => string;
/** Group box inside a window: rounded, black with a faint glow at the top, title on the border line. */
export declare const groupBox: ({ x, y, w, h, title, body, size }: {
    x: number;
    y: number;
    w: number;
    h: number;
    title?: string;
    body?: string;
    size?: number;
}) => string;
/** A group box's title on its top border, at the box's top left (x, y). Escapes `title` by default. */
export declare const boxTitle: (x: number, y: number, title: TextContent, size?: number) => string;
export interface Cell {
    x: number;
    text: TextContent;
    size?: number;
    fill?: string;
    anchor?: string;
    w?: number;
}
/**
 * A list or table row, baseline-centered in a row of height h at top y. cursor: true highlights the whole row, a number
 * highlights that cell (it needs `w`); magenta for the active flight plan leg. Optional divider under the row.
 */
export declare const listRow: ({ x, y, w, h, cells, cursor, magenta, divider }: {
    x: number;
    y: number;
    w: number;
    h?: number;
    cells: Cell[];
    cursor?: boolean | number;
    magenta?: boolean;
    divider?: boolean;
}) => string;
/** Text under the cursor: a solid cyan box over the text, black text. */
export declare const hiText: (x: number, y: number, s: TextContent, size: number, anchor?: string, w?: number, fill?: string) => string;
/** Arrow selector: cyan value with a small triangle each side, green when it can step that way, panel gray when not. */
export declare const arrowSel: (x: number, y: number, s: TextContent, size: number, { left, right, cursor, anchor, w }?: {
    left?: boolean | undefined;
    right?: boolean | undefined;
    cursor?: boolean | undefined;
    anchor?: string | undefined;
    w?: number | undefined;
}) => string;
/** Action button: black with a blue-gray border, corners 9; under the cursor cyan with black text. */
export declare const button: (x: number, y: number, w: number, h: number, label: string, { cursor, size, ink }?: {
    cursor?: boolean | undefined;
    size?: number | undefined;
    ink?: string | undefined;
}) => string;
/** Scroll bar: a track with end triangles and a thumb from frac0 to frac1 of it. */
export declare const scrollBar: (x: number, y1: number, y2: number, frac0: number, frac1: number) => string;
/** Thin divider inside a PFD popup. */
export declare const popDivider: (x1: number, x2: number, y: number) => string;
/** Airport: blue (towered) or magenta (non-towered) disc, white runway line at rwy degrees, four tabs when it has services. */
export declare const mapAirport: (x: number, y: number, { towered, services, rwy, r }?: {
    towered?: boolean | undefined;
    services?: boolean | undefined;
    rwy?: number | undefined;
    r?: number | undefined;
}) => string;
/** VORTAC: cyan hexagon outline, black inside, center dot, three small blocks on alternate sides. */
export declare const mapVortac: (x: number, y: number, r?: number) => string;
/** Intersection: a small cyan triangle. */
export declare const mapFix: (x: number, y: number) => string;
/** Waypoint label not in the flight plan: white with a thick black halo, centered above. */
export declare const mapLabel: (x: number, y: number, s: TextContent, size?: number, up?: number) => string;
/** Flight plan waypoint label, box bottom left at (x, y), padding 1: black on white, or magenta on black for the active waypoint. */
export declare const fplLabel: (x: number, y: number, s: string, active?: boolean, size?: number) => string;
/**
 * Aircraft symbol: a white top-down light aircraft in a 30 square, turned by rot. nose: the nose is at (x, y) and the
 * symbol hangs below it (the moving map); otherwise the nose is 15 above (x, y), as before.
 */
export declare const mapAircraft: (x: number, y: number, rot?: number, nose?: boolean) => string;
/** Map indicator box (orientation, range), top left at (x, y): black, 1-unit near-white border, corners 5, cyan bold text, unit smaller. */
export declare const mapBox: (x: number, y: number, s: TextContent, unit?: TextContent, size?: number) => string;
/**
 * North arrow (mini compass) in an s square centered on (x, y): a shaded arrowhead with a notched base, turned to north by
 * rot; the black N stays upright in the middle.
 */
export declare const northArrow: (x: number, y: number, s?: number, rot?: number) => string;
/** Failure flag: translucent red (or amber) fill over the failed field with an X corner to corner. */
export declare const failX: (x: number, y: number, w: number, h: number, red?: boolean) => string;
/** Small annunciation box (LOW ALT, TRAFFIC, DR and the like), bottom left at (x, y). */
export declare const flagBox: (x: number, y: number, s: string, { fill, ink, size, pad }?: {
    fill?: string | undefined;
    ink?: string | undefined;
    size?: number | undefined;
    pad?: number | undefined;
}, w?: number) => string;
/** Traffic symbol, about 21 across. kind: ta (yellow disc), prox (white diamond), other (hollow diamond); rel: relative altitude; trend: +1 climbing, -1 descending. */
export declare const trafficSym: (x: number, y: number, { kind, rel, trend }?: {
    kind?: string | undefined;
    rel?: string | undefined;
    trend?: number | undefined;
}) => string;
export {};
