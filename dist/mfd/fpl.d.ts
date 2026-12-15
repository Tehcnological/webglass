import { type Confirm, type FplToolName } from "../fpl-tools.js";
import type { MapPoint } from "../map.js";
import { MfdPage } from "./page.js";
export declare class FlightPlanPage extends MfdPage {
    pans: boolean;
    private rows;
    /** The cursor is on the header row above leg `rows.sel` (where there is one). */
    private head;
    private legs;
    private onHead;
    /** The row under the cursor, null with the cursor off or on a procedure's header. */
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
        head: boolean;
        crsr: boolean;
    };
}
/** The header row over a procedure's fixes, "Approach - <name>" (Nav III Pilot's Guide Figure 5-76), or null off one. */
export declare function procHeader(p?: MapPoint): string | null;
/** A header row sits above leg `i`: a procedure's first fix, or its first after a waypoint entered among its fixes. */
export declare const headAbove: (points: (MapPoint | undefined)[], i: number) => boolean;
export declare class WaypointEntryPage extends MfdPage {
    private editor;
    private done;
    open(done: (p: MapPoint) => void, d: number): void;
    center(): MapPoint | null;
    toggleCrsr(): void;
    fms(outer: boolean, d: number): boolean;
    typing(): boolean;
    ent(): void;
    clr(): void;
    view(): {
        crsr: boolean;
        point: MapPoint | null;
        entry: import("./page.js").SpellerView;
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
