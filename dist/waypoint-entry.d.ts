import { insertWaypoint, type Airport } from "./nav.js";
import type { LatLon, MapPoint } from "./map.js";
type State = LatLon & {
    points: MapPoint[];
    route: (string | MapPoint)[];
    airports: Airport[];
};
type Recent = {
    recent: string[];
};
/** Adds a waypoint to the RECENT list. */
export declare const remember: (ui: Recent, id: string) => string[];
export declare const SHORTCUTS: string[];
export declare class WaypointSubmenu {
    private state;
    private ui;
    open: boolean;
    private type;
    private onList;
    private list;
    constructor(state: () => State, ui: Recent);
    show(): void;
    close(): void;
    private items;
    fms(outer: boolean, d: number): void;
    /** The waypoint under the cursor (the first in the list until the outer knob moves into it). */
    value(): string | null;
    planRow(): number | undefined;
    /** Open or not; the list (index into SHORTCUTS), its waypoints, whether the cursor is in them and on which. */
    view(): {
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
}
/** Both neighbours must still enclose the insertion point when the pilot accepts the waypoint. */
export declare function insertionAt(route: State["route"], at: number): (s: Parameters<typeof insertWaypoint>[0], point: MapPoint) => {
    patch: {
        vtf: boolean;
        directFrom?: null;
        route: (string | MapPoint)[];
        activeLeg: number;
    };
    next: number;
} | null;
/** Nav III pp.196-197, 201-202. Clockwise opens a blank identifier, counterclockwise the waypoint lists. */
export declare class WaypointEntry {
    private state;
    private entry;
    private sub;
    constructor(state: () => State, ui: Recent);
    open(d: number): void;
    point(): MapPoint | null;
    fms(outer: boolean, d: number): void;
    typing(): boolean;
    /** True when CLR should close the window. */
    clr(): boolean;
    view(): {
        point: MapPoint | null;
        entry: import("./ui-model.js").SpellerView;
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
        airport: Airport | undefined;
        leg: {
            brg: number;
            dist: number;
        } | null;
    };
}
export {};
