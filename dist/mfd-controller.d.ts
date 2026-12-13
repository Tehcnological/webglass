import { type RadioFailure } from "./surround.js";
import { type Input, type Knobs } from "./bezel.js";
import { type Airspace, type Airway, type DirectFrom, type MapPoint, type Orientation } from "./map.js";
import { type PanView } from "./pan.js";
import { type Airport, type Procedure, type Station } from "./nav.js";
import { type Key } from "./ui-model.js";
import { EngineCalc } from "./eis.js";
import { type Later } from "./page.js";
import type { MenuOption } from "./page-menu.js";
import type { Cylinder } from "./lean.js";
import type { CdiSource } from "./pfd-controller.js";
import { MfdPage, type Checklist, type Mfd, type MfdUi, type MfdWindows } from "./mfd/page.js";
import { MapSetupPage, NavigationMapPage, TrafficPage } from "./mfd/map.js";
import { AirportInfoPage, NavInfoPage, UserWptPage } from "./mfd/wpt.js";
import { GpsStatusPage, SystemSetupPage, SystemStatusPage, TripPlanningPage, UtilityPage } from "./mfd/aux-group.js";
import { FlightPlanPage, FplToolPage, WaypointEntryPage } from "./mfd/fpl.js";
import { ChecklistPage } from "./mfd/lst.js";
import { NearestAirportsPage, NearestFrequenciesPage, NearestNavPage, NearestUserPage } from "./mfd/nrst.js";
import { DirectToPage, PageMenuPage, ProceduresPage } from "./mfd/windows.js";
export type { Checklist, MfdUi, MfdWindows } from "./mfd/page.js";
export { MfdPage } from "./mfd/page.js";
export interface Engine {
    rpm: number;
    /** Gallons per hour. */ fuelFlow: number;
    /** PSI. */ oilPressure: number;
    /** Degrees F. */ oilTemp: number;
    /** Exhaust gas temperature, 0 to 1 of the scale. */ egt: number;
    /** Inches of mercury. */ vacuum: number;
    /** Gallons. */ fuelLeft: number;
    /** Gallons. */ fuelRight: number;
    volts: number;
    engineHours: number;
    /** Four entries, cylinders 1 to 4 (the 172S's IO-360), degrees F: the LEAN page's EGT and CHT bars and lean assist.
     * Without it (or with another count) the LEAN page's bars all show `egt` and its values are dashed. */
    cylinders?: Cylinder[];
}
/** The knob values (`Knobs`) are not drawn on the MFD; its knobs change them, so a host can share them with a PFD. */
export interface MfdState extends Knobs {
    /** Audio panel COM MIC selection. Defaults to COM1, null when neither transceiver is selected. */ comMic?: 1 | 2 | null;
    /** Failed radio fields and heading validity for HDG sync. */ failed: Partial<Record<RadioFailure | "heading", boolean>>;
    /** Ground track, degrees. */ track: number;
    /** Knots. */ groundspeed: number;
    /** Desired track, degrees; null shows dashes. */ dtk: number | null;
    /** Time to the next waypoint, seconds; null shows dashes. */ ete: number | null;
    /** Aircraft position, decimal degrees. */ lat: number;
    lon: number;
    /** Magnetic variation, degrees east positive: bearings on the pages are magnetic. */ magVar: number;
    /** Map range, nm from the aircraft to the edge of the map's short side. */ range: number;
    /** NORTH UP, TRACK UP, DTK UP or HDG UP; MAP SETUP changes it and reports it. */ orientation: Orientation;
    /** Map symbols, and the VORs, NDBs and fixes the NRST and WPT pages list (`name`, `freq` and the rest fill in their details). */
    points: MapPoint[];
    airspaces: Airspace[];
    /** Airways for the map's AIRWAYS key; their fixes must be in `points`. */ airways: Airway[];
    /** For the NRST and WPT airport pages, DIRECT TO and PROC. */ airports: Airport[];
    /** ARTCC, FSS and weather frequencies for NRST - NEAREST FREQUENCIES. */ stations: Station[];
    /** Approaches, departures and arrivals PROC can load, for the airports in `airports`. */ procedures: Procedure[];
    /** Flight plan in order: ids of `points` or `airports`, or points of its own (approach fixes). FPL, DIRECT TO and PROC change it. */
    route: (string | MapPoint)[];
    /** Index into `route` of the active waypoint, or -1 for a loaded plan without an active leg. */ activeLeg: number;
    /** A direct leg's origin, with its own target when diverting off the plan. */ directFrom: DirectFrom | null;
    /** Vector-to-final is active (PROC): the active waypoint is the final approach fix, on the final course. */ vtf: boolean;
    /** Waypoint sequencing is suspended (the PFD's SUSP): set as the aircraft passes the approach's missed approach point, or while a hold is active. */ susp: boolean;
    /** AUX - SYSTEM SETUP's GPS CDI selection, reported through `onChange`: pass it to `GpsCdi` as `selected`. 0 AUTO, 1 2.0 nm, 2 1.0 nm, 3 0.3 nm. */ gpsCdi: number;
    /** Barometric minimums, feet; null is off. Not drawn here: PROC's approach loading sets them for the PFD (reported through `onChange`). */ minimums: number | null;
    engine: Engine;
    /** Which NAV shows green as the CDI source. */ cdiSource: CdiSource;
    /** Bearing to each NAV radio's station, magnetic (the PFD's `bearings` fit): CRS push sets the course to the CDI radio's. */
    bearings: Partial<Record<"NAV1" | "NAV2", {
        bearing: number;
    }>>;
    /** For LST - CHECKLIST. */ checklists: Checklist[];
}
export declare const DEFAULTS: MfdState;
/** Display settings the menus change, as FG1000 keeps them in the pages and their controllers. */
export declare function mfdUi(): MfdUi;
/** The pages by name, as the profile's softkeys and PAGE MENUs see them. */
export interface MfdPageModels {
    NavigationMap: NavigationMapPage;
    TrafficMap: TrafficPage;
    AirportInfo: AirportInfoPage;
    IntersectionInfo: NavInfoPage;
    NDBInfo: NavInfoPage;
    VORInfo: NavInfoPage;
    UserWPTInfo: UserWptPage;
    TripPlanning: TripPlanningPage;
    Utility: UtilityPage;
    GPSStatus: GpsStatusPage;
    SystemSetup: SystemSetupPage;
    SystemStatus: SystemStatusPage;
    ActiveFlightPlanNarrow: FlightPlanPage;
    Checklist: ChecklistPage;
    NearestAirports: NearestAirportsPage;
    NearestIntersections: NearestNavPage;
    NearestNDB: NearestNavPage;
    NearestVOR: NearestNavPage;
    NearestUserWaypoints: NearestUserPage;
    NearestFrequencies: NearestFrequenciesPage;
    DirectTo: DirectToPage;
    Procedures: ProceduresPage;
    WaypointEntry: WaypointEntryPage;
    PageMenu: PageMenuPage;
    MapSetup: MapSetupPage;
    FplTool: FplToolPage;
}
/** By page name: what a profile gives each page, built from the page and the controller. */
export type PageFns<R> = {
    [K in keyof MfdPageModels]?: (p: MfdPageModels[K], c: MfdController) => R;
};
/** A page group: its name and label in the page group window, and its pages by name, in order. */
export interface PageGroup {
    group: string;
    label: string;
    pages: readonly string[];
}
/**
 * A skin's page groups, softkeys and PAGE MENUs. The controller starts on the first group's first page; CLR held goes to
 * MapPageGroup's NavigationMap, FPL to FPLPageGroup's ActiveFlightPlanNarrow, pan mode's ENT to WPTPageGroup's pages.
 * The page models are the controller's, by name (`MfdPageModels`); a name it has no model for is a page with no data.
 */
export interface MfdProfile {
    /** Limit on pilot-entered waypoints, including procedures. Omit for no limit. */ maxWaypoints?: number;
    groups: readonly PageGroup[];
    /** Softkey menus shared by the pages, by `ui.menu` ("engine", "lean", "system", "galrem", "map"); "top" is the page's own. */
    menus: Record<string, (c: MfdController) => Key[]>;
    /** Each page's softkeys, left to right (up to twelve); `keys` for a page without. */
    pageKeys: PageFns<Key[]>;
    keys(c: MfdController): Key[];
    /** Each page's PAGE MENU options; a page without has none (MENU does nothing). */
    pageMenus: PageFns<MenuOption[]>;
    /** AUX - SYSTEM SETUP boxes the skin leaves out (`SETUP_FIELDS` box names); the cursor skips their fields. */
    setupHidden?: readonly string[];
}
/** What the controller needs from its host. All optional: without them it runs headless on the real clock. */
export interface MfdHost {
    /** Redraw from the view; set() calls it after every change. */ draw?(): void;
    /** A change the pilot made (see `MfdOptions.onChange`). */ onChange?(patch: Partial<MfdState>): void;
    /** Every input, before the controller acts on it. */ onInput?(i: Input): void;
    /** A scheduler message (AUX - UTILITY) as it comes due. */ onScheduler?(message: string): void;
    /** The map window pan mode moves over on `page` (the navigation map, or the page's own): its size and half width in
     * px, and the height its info bar covers. */
    panWindow?(page: MfdPage): {
        w: number;
        h: number;
        px: number;
        bar: number;
    };
    later?: Later;
    /** Milliseconds, as Date.now. */ now?: () => number;
}
export declare class MfdController implements Mfd {
    private host;
    readonly profile: MfdProfile;
    state: MfdState;
    readonly ui: MfdUi;
    /** The engine strip's lean assist and fuel calculator. */ readonly engine: EngineCalc;
    /** The pages in the profile's groups. */ readonly groups: MfdPage[][];
    readonly windows: MfdWindows;
    readonly utility: UtilityPage;
    private pages;
    /** DIRECT TO, PROC, WAYPOINT ENTRY or the PAGE MENU, over the page. */ private overlay;
    /** The page FPL goes back to: group and page names. */ private beforeFpl;
    private timers;
    /** Pan mode ends after a minute with no joystick input, and the map recenters. */
    private idle;
    /** After pan mode's ENT opened a WPT page: the page (group and page names) the push or CLR goes back to. */
    private panBack;
    private readonly later;
    readonly now: () => number;
    constructor(host?: MfdHost, profile?: MfdProfile);
    private make;
    get s(): MfdState;
    page(name: string): MfdPage | undefined;
    /** The group's page on screen, under any window. */
    get groupPage(): MfdPage;
    /** The window open over the page, or null. */
    get window(): MfdPage | null;
    /** The page the FMS knob and the window keys work on: the window, else the group's page. */
    get current(): MfdPage;
    /** The page whose map and frame show: the window's, or for a window over the page (all but PROC's loading page), the page's. */
    get base(): MfdPage;
    /** Stops the timers. */
    destroy(): void;
    input(i: Input): void;
    /** Apply a change the pilot made and report it. */
    change(patch: Partial<MfdState>, accepted?: () => void): void;
    /** Merge new values into the state and redraw. */
    set(patch: Partial<MfdState>): void;
    /** Call once a second: the Utility page's trip statistics and scheduler, and a redraw of a page with a clock. */
    tick(): void;
    /** The group and page names on screen. */
    private shownNames;
    /** Opens a window over the page. */
    open(p: MfdPage): void;
    /** Closes the window over the page. */
    close(): void;
    private pageGroups;
    private hideMenu;
    /** Surround.goToPage: by group and page name. */
    go(group: string, page: string): void;
    private cancelLoad;
    private loadPage;
    /** The softkeys: a shared menu (ENGINE's, MAP's), or the page's own; always twelve. */
    softkeys(): Key[];
    /** The PAGE MENU options of page `p`, or null for a page without one. */
    pageMenu(p?: MfdPage): MenuOption[] | null;
    /** The page group window: shown or not, the group and page it has selected, and the groups. */
    pageGroupView(): {
        visible: boolean;
        group: number;
        page: number;
        groups: readonly PageGroup[];
    };
    tune(freq: number): void;
    /** The airways the AIRWAYS key shows at this range. */
    airways(): Airway[];
    /** The map window pan mode works on. */
    panView(): PanView;
    private panPoints;
    /** Pan mode's info bar: what is under the pointer, its bearing and distance. Only while panning. */
    panInfo(): {
        label: string;
        dis: string;
        brg: string;
        lat: number;
        lon: number;
    };
    /** Pilot's Guide: ENT with the pointer on a waypoint opens its WPT page. False when there is none to open (no point
     * under the pointer, or one the WPT pages do not list, such as an approach fix or ATK offset of the plan's own). */
    private panWaypoint;
}
