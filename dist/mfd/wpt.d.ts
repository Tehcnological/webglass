import { type Airport, type ProcKind } from "../nav.js";
import type { MapPoint } from "../map.js";
import { MfdPage, type Mfd } from "./page.js";
export declare class NavInfoPage extends MfdPage {
    readonly type: "VOR" | "NDB" | "FIX";
    private id;
    private entry;
    constructor(m: Mfd, name: string, type: "VOR" | "NDB" | "FIX", size: number);
    private point;
    center(): MapPoint | null;
    showWaypoint(id: string): boolean;
    selected(): string | null;
    fms(outer: boolean, d: number): boolean;
    typing(): boolean;
    ent(): void;
    clr(): void;
    toggleCrsr(): void;
    /** The point (null: none found), the identifier asked for, the nearest airport and, for an intersection, the nearest VOR's radial. */
    view(): {
        type: "VOR" | "NDB" | "FIX";
        point: MapPoint | undefined;
        id: string | null;
        entry: import("./page.js").SpellerView;
        crsr: boolean;
        airport: {
            item: Airport;
            brg: number;
            dist: number;
        } | null;
        radial: {
            vor: MapPoint;
            brg: number;
            dist: number;
        } | null;
    };
}
export declare class AirportInfoPage extends MfdPage {
    private id;
    private grp;
    private rwy;
    private entry;
    private freqs;
    /** INFO, or a procedure view (the approach view is "APR"). */ info: "INFO" | ProcKind;
    private apr;
    get title(): string;
    private ctx;
    /** Whether the airport has departures (SID) or arrivals (STAR) to show. */
    has(kind: ProcKind): boolean;
    setView(v: "INFO" | ProcKind): void;
    private get apt();
    center(): Airport | null;
    showWaypoint(id: string): boolean;
    selected(): string | null;
    toggleCrsr(): void;
    typing(): boolean;
    fms(outer: boolean, d: number): boolean;
    ent(): void;
    clr(): void;
    /** INFO: the airport (null: none found) and its runway and frequency under the cursor. A procedure view: AprInfo's
     * view and the procedure to preview on the map. */
    view(): {
        info: ProcKind;
        apt: Airport | undefined;
        apr: {
            kind: ProcKind;
            apt: string;
            aptCur: boolean;
            approaches: import("../apr-info.js").AprRow[];
            transitions: import("../apr-info.js").AprRow[];
            runways: import("../apr-info.js").AprRow[];
            min: {
                mode: string;
                alt: string;
                cur: boolean;
                altCur: boolean;
            };
            sequence: import("../apr-info.js").AprRow[];
        };
        preview: MapPoint[];
        id?: undefined;
        entry?: undefined;
        crsr?: undefined;
        grp?: undefined;
        rwy?: undefined;
        freqs?: undefined;
        freqSel?: undefined;
    } | {
        info: "INFO";
        apt: Airport | undefined;
        id: string | null;
        entry: import("./page.js").SpellerView;
        crsr: boolean;
        grp: "ID" | "RWY" | "FREQ";
        rwy: number;
        freqs: {
            FreqLabel: string;
            Freq: string;
        }[];
        freqSel: number;
        apr?: undefined;
        preview?: undefined;
    };
}
export declare const USER_FIELDS: readonly ["id", "latDeg", "latMin", "lonDeg", "lonMin"];
export declare class UserWptPage extends MfdPage {
    live: boolean;
    private id;
    private at;
    private entry;
    /** PAGE MENU's Rename User Waypoint: ENT on the identifier renames the waypoint shown. */
    private renaming;
    /** Why ENT on the identifier changed nothing (our own wording), shown beside it. */
    private refused;
    users(): MapPoint[];
    /** The waypoint shown: the one picked, else the nearest. */
    point(): MapPoint | undefined;
    center(): MapPoint | null;
    showWaypoint(id: string): boolean;
    selected(): string | null;
    typing(): boolean;
    toggleCrsr(): void;
    fms(outer: boolean, d: number): boolean;
    ent(): undefined;
    clr(): void;
    /** PAGE MENU's Create New and Rename User Waypoint: the cursor on the identifier, to spell a name for ENT. */
    naming(renaming: boolean): void;
    /** PAGE MENU's Delete User Waypoint and Delete All User Waypoints. */
    remove(ids: string[]): void;
    /** The waypoint shown, the user waypoints, the cursor's field (`USER_FIELDS`, then list rows) and the identifier being
     * spelled; for the reference box, the nearest VOR's radial to the waypoint and the nearest airport with its true
     * bearing and distance (nm) to it. */
    view(): {
        point: MapPoint | undefined;
        users: MapPoint[];
        at: number;
        crsr: boolean;
        entry: import("./page.js").SpellerView;
        renaming: boolean;
        refused: string;
        radial: {
            vor: MapPoint;
            brg: number;
            dist: number;
        } | null;
        airport: Airport | undefined;
        fromAirport: {
            brg: number;
            dist: number;
        } | null;
    };
}
