import { type Confirm, type FplToolName } from "../fpl-tools.js";
import type { MapPoint } from "../map.js";
import { MfdPage } from "./page.js";
export declare class FlightPlanPage extends MfdPage {
    pans: boolean;
    private rows;
    private legs;
    /** The row under the cursor, null with the cursor off. */
    get sel(): number | null;
    selected(): string | null;
    typing(): boolean;
    fms(outer: boolean, d: number): boolean;
    /** Asks `c` in the tool window. */
    ask(c: Confirm | null): void;
    ent(): void;
    clr(): void;
    /** Each leg: its point (undefined: not found) and the leg into it from the one before (true bearing, nm); the active
     * leg, the row under the cursor (the empty row after the last is one) and the cursor. */
    view(): {
        legs: {
            point: MapPoint | undefined;
            entry: string | MapPoint;
            leg: {
                brg: number;
                dist: number;
            } | null;
        }[];
        points: (MapPoint | undefined)[];
        activeLeg: number;
        sel: number;
        crsr: boolean;
    };
}
export declare class WaypointEntryPage extends MfdPage {
    private entry;
    private sub;
    private done;
    /** Clockwise opens a blank entry, counterclockwise opens the waypoint lists. */
    open(done: (p: MapPoint) => void, d: number): void;
    center(): MapPoint | null;
    toggleCrsr(): void;
    fms(outer: boolean, d: number): boolean;
    typing(): boolean;
    ent(): void;
    clr(): void;
    /** The waypoint (null: none yet), its airport, true bearing and distance (nm) from the aircraft, the speller and the submenu. */
    view(): {
        point: MapPoint | null;
        entry: import("./page.js").SpellerView;
        crsr: boolean;
        sub: {
            open: false;
            type?: undefined;
            onList?: undefined;
            items?: undefined;
            sel?: undefined;
        } | {
            open: true;
            type: number;
            onList: boolean;
            items: string[];
            sel: number;
        };
        airport: import("../nav.js").Airport | undefined;
        leg: {
            brg: number;
            dist: number;
        } | null;
    };
}
/** The window Closest Point of FPL, Parallel Track and Create ATK Offset Waypoint open over the flight plan; its rows
 * come from `FplTool`. */
export declare class FplToolPage extends MfdPage {
    private tool;
    open(name: FplToolName, sel: number): this;
    /** The flight plan's question (ACTIVATE LEG, Remove ...?, Delete or Invert), in this window. */
    ask(c: Confirm): this;
    typing(): boolean;
    fms(outer: boolean, d: number): boolean;
    ent(): void;
    clr(): void;
    toggleCrsr(): void;
    view(): {
        rows: import("../fpl-tools.js").ToolRow[];
    };
}
