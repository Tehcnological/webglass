import type { MfdController } from "../../mfd-controller.js";
import type { MfdPage } from "../../mfd/page.js";
import type { Airport } from "../../nav.js";
import type { MapPoint } from "../../map.js";
export type PageDraw = (c: MfdController, page: MfdPage) => string;
/** The page area. */
export declare const AREA: {
    readonly x: 150;
    readonly y: 55;
    readonly w: 874;
    readonly h: 678;
};
/** Text under the cursor (hiText) with its box fitted to the measured text. */
export declare const hi: (x: number, y: number, s: string, size: number, anchor?: string, w?: number) => string;
export declare const esc: (s: string) => string;
/** No-data underscores with an en space between each, so they read as dashes, not one underline ("__._" to "_ _._"). */
export declare const gaps: (s: string) => string;
/** The right-hand panel's gray, from x to the screen's edge. */
export declare const panel: (x: number) => string;
/** The data panel right of the page's map: group boxes at x 732, 288 wide; R is the right edge for values. */
export declare const PX = 732, PW = 288, R: number;
export declare const pbox: (y: number, h: number, title: string, body?: string) => string;
/** Escaped data text (no-data underscores spaced), under the cursor (cyan box, black text) when `on`. */
export declare const curText: (x: number, y: number, s: string, size: number, on: boolean, ink?: string, anchor?: string) => string;
/** Text cut to about w units. */
export declare const fit: (s: string, size: number, w: number) => string;
/** A distance in nm with one decimal, the unit smaller. */
export declare const nm: (x: number, y: number, d: number | null | undefined, size?: number) => string;
/** Frequency capsule, right edge at xr, text baseline y; cyan under the cursor. */
export declare const freqPill: (xr: number, y: number, f: string, cursor?: boolean, size?: number) => string;
/**
 * A waypoint entry (Direct To, WPT - Airport Information), 60 tall from top y at content left x, all cyan 18: the
 * identifier (markup, so a cursor or speller can show), the symbol 114 in at 90% and raised 4, the city 142 in, and the
 * facility name on the second line 4 in. `w`: the room for the city and name.
 */
export declare function wptEntry(x: number, y: number, w: number, id: string, p: MapPoint | undefined, city: string, name: string): string;
/** An airport as a map point, for its symbol. */
export declare const aptPoint: (a: Airport) => MapPoint;
export declare const surfaceName: (s?: string) => string;
/** Runways box (PDF 185), 96 tall: the runway with arrows toward the others and its surface, then its size. */
export declare function runwaysBox(y: number, a: Airport | undefined, rwy: number, cursor: boolean): string;
/** Frequencies box: label and capsule per row, 28 apart, `rows` shown, scrolled to `sel`, the capsule under the cursor when `cursor`. */
export declare function freqsBox(y: number, h: number, rows: number, freqs: {
    FreqLabel: string;
    Freq: string;
}[], sel: number, cursor: boolean): string;
/**
 * The waypoint submenu (Direct To, Waypoint Information; Pilot's Guide p.205): a small popup, top left at (x, y), 10
 * under the identifier and 8 right of it. A 2-unit light border, corners 9, round a black panel: the list's name between
 * green arrows (the small knob changes it; under the cursor until the large knob moves into the list), a rule, then 7
 * waypoints, white, the one under the cursor highlighted; NONE when empty.
 */
export declare function submenuBox(x: number, y: number, sub: {
    type: number;
    onList: boolean;
    items: string[];
    sel: number;
}): string;
