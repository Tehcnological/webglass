import { type Airport } from "../nav.js";
import type { LatLon, MapPoint } from "../map.js";
import type { Pan } from "../pan.js";
import type { Setup } from "../aux-pages.js";
import type { MfdProfile, MfdState } from "../mfd-controller.js";
import type { DirectToPage, PageMenuPage, ProceduresPage } from "./windows.js";
import type { FplToolPage, WaypointEntryPage } from "./fpl.js";
import type { MapSetupPage } from "./map.js";
/** A checklist for LST - CHECKLIST, e.g. { group: "EMERGENCY", name: "ENGINE FIRE", items: [{ name: "Mixture", value: "IDLE CUTOFF" }] }. */
export interface Checklist {
    group: string;
    name: string;
    items: {
        name: string;
        value: string;
    }[];
}
export interface MfdUi {
    /** The page group menu's selection. */ group: number;
    page: number;
    /** The page on screen: group and page. */ shown: [number, number];
    menuVisible: boolean;
    /** The shared softkey menu showing: "top" (the page's own), "engine", "lean", "system", "galrem" or "map". */ menu: string;
    /** Declutter level, 0 to 3. */ dcltr: number;
    /** MAP SETUP's track vector look-ahead, seconds; 0 is off. */ trackVector: number;
    /** Airways key state, 0 to 3. */ airways: number;
    /** MAP SETUP's airway ranges: the largest map range, nm, each type shows at. */ airwayRange: Record<"LO" | "HI", number>;
    /** MAP menu toggles. */ layers: Record<string, boolean>;
    /** Waypoints entered in DIRECT TO and WAYPOINT ENTRY, latest first: their RECENT list. */ recent: string[];
    /** Pan mode on the navigation map (joystick push), or null. */ pan: Pan | null;
    /** AUX - SYSTEM SETUP's settings. */ setup: Setup;
    /** The radios the tuning knobs work on (the cyan box). */ sel: {
        nav: 1 | 2;
        com: 1 | 2;
    };
}
/** The windows over the pages. */
export interface MfdWindows {
    directTo: DirectToPage;
    procedures: ProceduresPage;
    waypointEntry: WaypointEntryPage;
    pageMenu: PageMenuPage;
    mapSetup: MapSetupPage;
    fplTool: FplToolPage;
}
/** What the MFD gives its pages. */
export interface Mfd {
    readonly s: MfdState;
    readonly ui: MfdUi;
    readonly windows: MfdWindows;
    readonly profile: MfdProfile;
    /** Milliseconds, as Date.now. */ now(): number;
    change(patch: Partial<MfdState>, accepted?: () => void): void;
    go(group: string, page: string): void;
    /** The page by name, if the profile has it. */ page(name: string): MfdPage | undefined;
    /** Puts a frequency in the standby of the selected NAV or COM, by band. */ tune(freq: number): void;
    /** Opens a window over the page (WAYPOINT ENTRY). */ open(p: MfdPage): void;
    /** Closes DIRECT TO, PROC or WAYPOINT ENTRY. */ close(): void;
}
export { clampSel, spellerView, type SpellerView } from "../ui-model.js";
/** A page: its state and how it takes the knobs. The base is a page with no data (title, NO DATA). */
export declare class MfdPage {
    protected m: Mfd;
    readonly name: string;
    /** The FMS cursor is on the page (CRSR). */ crsr: boolean;
    /** Redrawn every second (a clock on the page). */ live: boolean;
    /** The navigation map behind the page: the whole map, or the map beside the page's data. */
    navMap: "full" | "partial" | null;
    /** Pan mode moves over this page's own map (the flight plan page's), not the navigation map. */ pans: boolean;
    protected get s(): MfdState;
    constructor(m: Mfd, name: string);
    get title(): string;
    /** Shown or hidden; hidden, the cursor goes off. */
    show(on: boolean): void;
    /** The FMS knob with the cursor on; false leaves the turn to the page menu. */
    fms(_outer: boolean, _d: number): boolean;
    /** Whether the small FMS knob, turned clockwise now, would spell an identifier (keyboard typing goes there). */
    typing(): boolean;
    toggleCrsr(): void;
    ent(): void;
    clr(): void;
    /** The RANGE knob, if the page has its own ranges. */
    range(_d: number): boolean;
    /** Where the navigation map centers, if not on the aircraft. */
    center(): LatLon | null;
    /** The waypoint DIRECT TO starts with from this page (the one under the cursor). */
    selected(): string | null;
    /** WPT pages: shows waypoint `id` (pan mode's ENT), if this page has it. */
    showWaypoint(_id: string): boolean;
    /** Where the navigation map draws the nearest airport line, if this page has one. */
    nearestLine(): LatLon | null;
}
export declare const freqList: (a: Airport | undefined) => {
    FreqLabel: string;
    Freq: string;
}[];
/** The VOR nearest `p`, with `p`'s magnetic bearing and distance from it. */
export declare function radial(s: MfdState, p: LatLon): {
    vor: MapPoint;
    brg: number;
    dist: number;
} | null;
/** The airport nearest `p`, with its magnetic bearing and distance from `p`. */
export declare function nearAirport(s: MfdState, p: LatLon): {
    item: Airport;
    brg: number;
    dist: number;
};
/** A flight plan entry resolved to a point. */
export declare const resolve: (s: MfdState, r: string | MapPoint) => MapPoint | undefined;
