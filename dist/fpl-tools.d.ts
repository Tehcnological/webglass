import { type Airport, type Hold } from "./nav.js";
import type { Speller } from "./procedures.js";
import type { LatLon, MapPoint } from "./map.js";
export declare const FPL_TOOLS: readonly ["Closest Point Of FPL", "Parallel Track", "Create ATK Offset Waypoint", "Hold At Waypoint", "Hold At Present Position"];
export type FplToolName = (typeof FPL_TOOLS)[number];
type Route = (string | MapPoint)[];
export type ToolState = LatLon & {
    points: MapPoint[];
    airports: Airport[];
    route: Route;
    activeLeg: number;
    directFrom: LatLon | null;
    vtf: boolean;
    magVar: number;
    /** Magnetic, for Hold At Present Position's course: the MFD's track, else the PFD's heading. */ track?: number;
    heading?: number;
    /** Feet, for the hold's default leg time and distance; missing counts as 0 ft (the trainer's invalid altitude). */ alt?: number;
};
export interface ToolRow {
    label: string;
    value?: string;
    cur?: boolean;
    dim?: boolean;
    title?: boolean;
}
/** What ENT does: the change to make, if any, and whether the window closes. */
export type ToolEnt = {
    patch?: {
        route?: Route;
        activeLeg?: number;
        vtf?: boolean;
        directFrom?: LatLon | null;
        points?: MapPoint[];
        susp?: boolean;
    };
    close: boolean;
};
/** Whether the flight plan menu offers `name`; ATK and Hold At Waypoint need the waypoint `sel` under the cursor. */
export declare function toolEnabled(name: FplToolName, s: ToolState, sel: number | null): boolean;
/** The trainer's label for Hold At Waypoint's slot: Edit Hold on a hold, or on a fix with a hold after it. */
export declare const holdLabel: (route: Route, sel: number | null) => "Hold At Waypoint" | "Edit Hold";
/** A question the flight plan asks before a change (the trainer): its lines, its two choices, and the change the
 * first makes, worked out from the state when ENT carries it out (null: nothing to do by then). */
export interface Confirm {
    title: string;
    lines: string[];
    yes: string;
    no?: string;
    patch: (s: ToolState) => ToolEnt["patch"] | null;
}
/** Nav III p.200. Reject the entire edit, including any minimums or guidance that go with it.
 * Count all procedure waypoints. A hold leg at an existing fix uses that fix's slot (our convention).
 * A host can supply a larger plan. Still let the pilot shorten it and make changes that add no fixes. */
export declare function planLimit(max: number | undefined, route: Route, next?: Route): Confirm | null;
/** The trainer's questions for the PAGE MENU's Delete Flight Plan and Invert Flight Plan (lines split to fit). */
export declare const MENU_QUESTIONS: Record<string, string[]>;
/** CLR on the flight plan entry `at` (the trainer asks first): Remove <IDENT>?, or Remove Holding Pattern? on a hold. */
export declare function removeConfirm(s: ToolState, at: number): Confirm | null;
/** The trainer's ACTIVATE LEG window for the leg into entry `at`: from and to, ACTIVATE or CANCEL. Null where there is
 * no leg to activate (the first entry, past the end, or a waypoint that does not resolve). */
export declare function activateLegConfirm(s: ToolState, at: number): Confirm | null;
/** Why Parallel Track cannot be activated, as the trainer words it, or null when it can. */
export declare function parallelUnavailable(s: ToolState, side: "L" | "R", nm: number): string | null;
/** A hold leg's flight plan row, MFD and PFD: HOLD, the inbound course, and for a hold defined by distance that distance
 * (NXi Figure 5-70: HOLD 297° 7.0NM); a timed hold shows its turns (our own; the guides show no timed hold row). */
export declare const holdRow: (h: Hold, unit?: string) => {
    Leg: string;
    DTK: string;
    DIS: string;
};
/** The trainer's default hold leg time, minutes: 1:00 at or below 14,000 ft, 1:30 above. */
export declare const holdTime: (alt: number) => 1 | 1.5;
/** The trainer's default hold leg distance, nm, by altitude (feet). */
export declare function holdDistance(alt: number): number;
export declare class FplTool {
    private entry;
    name: FplToolName;
    /** The field the cursor is on. */ row: number;
    private side;
    private nm;
    private offset;
    /** The waypoint row ATK and Hold At Waypoint act on, as the other display's edits move it. */
    private sel;
    private ref;
    private found;
    private hold;
    /** The question asked, when the window is one (see ask). */
    confirm: Confirm | null;
    constructor(entry: Speller);
    /** Opens a question instead of a tool's window, on its first choice. */
    ask(c: Confirm): void;
    /** Opens `name`'s window; `sel` is the flight plan waypoint under the cursor (ATK, Hold At Waypoint). */
    open(name: FplToolName, s: ToolState, sel?: number): void;
    /** The hold's default inbound course, magnetic: the leg into the waypoint (from the aircraft on the first), or for
     * present position the track (the PFD has no track input: its heading). */
    private inbound;
    /** The waypoint row now, or null once the other display changed or removed it: then the window acts on nothing. */
    private at;
    private holdOf;
    rows(s: ToolState): ToolRow[];
    /** The FMS knob: the small one picks a value (spells, on Closest Point), the large one moves (ATK: by 10 nm). */
    /** Whether the small knob would spell (Closest Point's waypoint; keyboard typing goes there). */
    typing(): boolean;
    fms(_s: ToolState, outer: boolean, d: number): void;
    /** CLR: cancels an identifier being spelled; otherwise true, the window closes. */
    clr(): boolean;
    ent(s: ToolState): ToolEnt;
}
export {};
