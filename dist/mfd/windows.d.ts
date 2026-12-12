import { type MenuOption } from "../page-menu.js";
import { ProcFlow } from "../procedures.js";
import { MfdPage, type Mfd } from "./page.js";
/** Adds a waypoint to the RECENT list. */
export declare const remember: (m: Mfd, id: string) => string[];
export declare const SHORTCUTS: string[];
export declare class WaypointSubmenu {
    private m;
    open: boolean;
    private type;
    private onList;
    private list;
    constructor(m: Mfd);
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
export declare class DirectToPage extends MfdPage {
    private id;
    /** The flight plan row it came from, as the other display's edits move it. */
    private row?;
    private onActivate;
    private entry;
    private sub;
    open(id: string | null, row?: number): void;
    private point;
    /** On ACTIVATE?, with a waypoint to activate. */
    private get act();
    center(): import("../map.js").MapPoint | null;
    toggleCrsr(): void;
    fms(outer: boolean, d: number): boolean;
    typing(): boolean;
    private pick;
    ent(): void;
    clr(): void;
    /** The waypoint (null: none found) and the identifier asked for, its airport, magnetic course and distance (nm) from
     * the aircraft, the cursor (on ACTIVATE? or the identifier) and the submenu. */
    view(): {
        point: import("../map.js").MapPoint | undefined;
        id: string | null;
        entry: import("./page.js").SpellerView;
        crsr: boolean;
        onActivate: boolean;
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
        crs: number | null;
        dist: number | null;
    };
}
export declare class ProceduresPage extends MfdPage {
    readonly flow: ProcFlow;
    constructor(m: Mfd, name: string);
    /** The PROCEDURES menu, or NOT APPROVED FOR GPS asked from it: a window over the page, which stays drawn. */
    get windowed(): boolean;
    get title(): string;
    open(): void;
    /** LD APR: SELECT APPROACH on `name` at `airport`, at its transitions. */
    loadApproach(airport: string, name: string): void;
    toggleCrsr(): void;
    typing(): boolean;
    fms(outer: boolean, d: number): boolean;
    ent(): void;
    clr(): void;
    /** The view (menu, ask or select) and the one NOT APPROVED FOR GPS shows over; the menu's items and cursor; the
     * question; and, on the loading page, its airport and `ProcFlow.loading`. */
    view(): {
        view: "menu" | "select" | "ask";
        under: "menu" | "select";
        enabled: boolean[];
        item: number;
        crsr: boolean;
        question: string;
        yes: boolean;
        airport: import("../nav.js").Airport | undefined;
        loading: {
            kind: import("../nav.js").ProcKind;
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
            load: boolean;
            activate: boolean;
            points: import("../map.js").MapPoint[];
        } | null;
    };
}
export declare class PageMenuPage extends MfdPage {
    private options;
    private at;
    private base;
    /** The window the menu was opened over (DIRECT TO) and whether its cursor was on; CLR goes back to it as it was. */
    private back;
    private backCrsr;
    get title(): string;
    /** Shows `options` for the page titled `title`, the cursor on the first available option. */
    open(options: MenuOption[], title: string, back?: MfdPage | null): void;
    fms(_outer: boolean, d: number): boolean;
    ent(): void;
    clr(): void;
    toggleCrsr(): void;
    /** The options (those without an action are dim) and the one under the cursor. */
    view(): {
        options: {
            label: string;
            enabled: boolean;
        }[];
        at: number;
    };
}
