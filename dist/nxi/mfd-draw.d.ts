import { type SoftkeyDraw, type NavBarDraw, type ComBarDraw } from "./kit.js";
import type { Engine } from "../mfd-controller.js";
import type { FuelCalc, LeanAssist } from "../lean.js";
/** The metal shades of cylinder bars (white across the middle) and the two fuel pointers (white at 30% and at 70%). */
export declare const MFD_DEFS: string;
/** A gauge's scale: [from, to, color] bands, tick values, [value, color] limit lines, and how its value reads; a dial's unit under its hub. */
export interface Gauge {
    title?: string;
    unit?: string;
    min: number;
    max: number;
    bands: [number, number, string][];
    ticks?: number[];
    limits?: [number, string][];
    fmt?: (v: number) => string;
}
/** Engine values the strip shows. */
export interface EngineDraw {
    rpm: number;
    egt: number;
    fuelFlow: number;
    oilPsi: number;
    oilF: number;
    amps?: number;
    volts: number;
    battAmps?: number;
    fuel: [number, number];
}
/** The strip's values from the MFD's engine state; its EGT, 0 to 1 of the scale, read over the 1100 to 1600 F gauge. */
export declare const engineDraw: (e: Engine) => EngineDraw;
export declare const GAUGES_172S: Record<string, Gauge>;
/** A value takes the color of the band it is in, else white. */
export declare const bandInk: (v: number, bands?: Gauge["bands"]) => string;
/** A text row's value to `d` decimals, or dashes. */
export declare const num: (v: number, d?: number) => string;
/** How tall each gauge is with the gap under it. */
export declare const DIAL_H = 119, BAR_H = 45, ROW_H = 24;
/**
 * Dial gauge (tach, EGT), 142 wide, top left at (x, y), 114 tall: a 210-degree arc around (67, 67) with bands, ticks,
 * limit lines and a needle over a half-disc hub; the title inside the dial, the unit under the hub, the end values under
 * the arc's ends and the value under it all in its band's color.
 */
export declare const dial: (x: number, y: number, gg: Gauge, value: number) => string;
/** Horizontal bar gauge, 142 wide and 40 tall: title and value above, bands, a house-shaped pointer. */
export declare const bar: (x: number, y: number, gg: Gauge, value: number, w?: number) => string;
/** Text gauge row, top at y: label left, value right, both 16, 5 in from each side. */
export declare const textRow: (x: number, y: number, label: string, value: string, ink?: string, w?: number) => string;
/**
 * Fuel quantity, top left at (x, y), about 104 tall: two vertical scales in a 148 box scaled to the 142 gauge, each with
 * its bands inside, ticks outside and a metal pointer column whose wedge top sits at the tank's value; the maximum
 * between the scales, and under them the left value, FUEL QTY GAL and the right value.
 */
export declare const fuelQty: (x: number, y: number, [l, r]: [number, number], gg?: Gauge) => string;
/**
 * The engine strip, x 0 to 150: its gauges stacked from the top with 5 between them. "engine": the EIS - Engine page's
 * form, electrical moved to the page. `band`: the Lean or System view's own gauges in place of the whole strip.
 */
export declare const eisStrip: (e: EngineDraw, mode?: "normal" | "engine", gg?: Record<string, Gauge>, band?: string) => string;
/**
 * Cylinder gauge (EGT or CHT on the Lean view), top left at (x, y): four metal bars 80 tall filling the width, the
 * cylinder numbers under them (the selected one on a cyan box), then the title and the selected cylinder's value; with
 * `peak`, a cyan line at the first cylinder to peak and a ΔPEAK row; with `redline`, a red line across the top. Values
 * are 0 to 1 of the scale, null for none. Returns the markup and its height.
 */
export declare const cylGauge: (x: number, y: number, { title, values, sel, value, peak, delta, redline }: {
    title: string;
    values: (number | null)[];
    sel: number;
    value: string;
    peak?: {
        cyl: number;
        at: number;
    } | null;
    delta?: string;
    redline?: boolean;
}) => {
    m: string;
    h: number;
};
/**
 * The Lean view (Pilot's Guide, EIS - Lean), in place of the whole strip: fuel flow, then EGT and CHT per cylinder. With
 * lean assist on, the first cylinder to peak is marked and ΔPEAK shown. Without `cylinders`, every EGT bar shows the
 * single EGT and the values are dashed.
 */
export declare function leanStrip(e: Engine, lean: LeanAssist, gg?: Record<string, Gauge>): string;
/** The System view (Pilot's Guide, EIS - System), in place of the whole strip: oil, electrical and the fuel calculator; GAL REM cyan while its keys are up. */
export declare function systemStrip(e: Engine, fuel: FuelCalc, editing: boolean, gg?: Record<string, Gauge>): string;
/**
 * The page group window, bottom right over the softkeys (PDF 46): 262 wide with its bottom at y 734, square, black with a
 * 1-unit gray border; the group's pages one line apart (the selected cyan, pages the aircraft lacks subdued), then the
 * group tabs along the bottom, everything 16.
 */
export declare const pageGroupWindow: (groups: string[], group: string, pages: {
    name: string;
    dim?: boolean;
}[], sel: number) => string;
/** Text under the cursor: a cyan box behind it, black text. */
export declare const cursorText: (x: number, y: number, s: string | number, size?: number, anchor?: string, hi?: string) => string;
/** The PAGE MENU window (MENU key), 382 wide from y 56, fitted to its options: an Options box, unusable options subdued, the return prompt under it. */
export declare const pageMenu: (items: {
    text: string;
    dim?: boolean;
}[], cursor: number, title?: string, w?: number) => string;
/** Arrow selector in a settings row: the value between two small triangles, green where it can step, gray where not. */
export declare const stepSel: (x: number, y: number, value: string, { left, right, size, cursor }?: {
    left?: boolean | undefined;
    right?: boolean | undefined;
    size?: number | undefined;
    cursor?: boolean | undefined;
}) => string;
/** Map Settings (PDF 162): the group, then rows of a label, a stepped value and an optional second value. */
export declare const mapSettings: (group: string, rows: {
    label: string;
    value?: string;
    second?: string;
    left?: boolean;
    right?: boolean;
}[], cursor?: number, w?: number) => string;
/**
 * The navigation data bar: four equal columns across its upper half (label in title gray, then the value, a unit at 70%),
 * the page title on its lower half.
 */
export declare const dataBar: (fields: [string, string, string?][], title: string, barW?: number) => string;
export interface MfdDraw {
    nav: NavBarDraw;
    com: ComBarDraw;
    /** [label, value, unit?], magenta. */ fields: [string, string, string?][];
    title: string;
    engine: EngineDraw;
    eis: "normal" | "engine" | "none";
    /** The Lean or System page's markup in the strip, in place of its gauges. */ eisBand?: string;
    /** The page's markup, drawn first; it clips itself. */ page: string;
    /** Windows over the page and bars: page menu, Direct To, page group window. */ popups: string[];
    softkeys: SoftkeyDraw[];
}
/** The MFD's screen markup in layers, bottom first, so a frame can replace only the layers that changed. */
export declare function mfdLayers(s: MfdDraw): string[];
/** The MFD's screen markup (the caller supplies the <svg> and DEFS + MFD_DEFS). */
export declare const drawMfd: (s: MfdDraw) => string;
