import { type Airport, type Hold } from "./nav.js";
export interface MapPoint {
    id: string;
    type: "APT" | "VOR" | "NDB" | "FIX" | "WPT";
    lat: number;
    lon: number;
    /** The rest is for the NRST and WPT pages. */ name?: string;
    /** MHz or kHz as published, e.g. "113.80", "338". */ freq?: string;
    /** e.g. "VORTAC", "VOR/DME", "NDB". */ kind?: string;
    /** Service volume class, e.g. "H", "L", "T". */ cls?: string;
    city?: string;
    /** e.g. "AZ". */ region?: string;
    /** Degrees, east positive. */ magVar?: number;
    /** Flight plan legs: the published altitude, e.g. "3600+" (see `ProcLeg`). */ alt?: string | null;
    /** Flight plan legs: a between window's upper altitude, feet (see `ProcLeg`). */ ceiling?: number;
    /** Flight plan legs: the fix's role in an approach (see `ProcLeg`). */ role?: string;
    /** Flight plan legs: the approach PROC loaded this fix from, e.g. "ILS RWY 36". */ approach?: string;
    /** Flight plan legs: the departure (SID) PROC loaded this fix from, e.g. "JEEON1". */ departure?: string;
    /** Flight plan legs: the arrival (STAR) PROC loaded this fix from, e.g. "ZONNA2". */ arrival?: string;
    /** Flight plan legs: the published RF or AF arc into this fix, [longitude, latitude] pairs (see `legLine`). */ arc?: number[][];
    /** Flight plan legs: the hold published at this fix, as a closed track of the same pairs. */ holding?: number[][];
    /** Flight plan legs: Parallel Track's point, offset from this flight plan entry (see `parallelTrack`). */ parallel?: string | MapPoint;
    /** Flight plan legs: a hold leg, after the fix it holds at and at its position (see `Hold`, `holdAtWaypoint`). */ hold?: Hold;
}
/** A position only. */
export interface LatLon {
    lat: number;
    lon: number;
}
/** A direct leg's origin. A diversion outside a retained flight plan carries its own target. */
export interface DirectFrom extends LatLon {
    offRoute?: MapPoint;
    /** Diversion to resume after a present-position hold outside the plan. */ resume?: MapPoint;
}
/** A low (Victor) or high (jet route) altitude airway through `points` ids, in order. */
export interface Airway {
    id: string;
    type: "LO" | "HI";
    points: string[];
}
/** Class B, C or D airspace: outlines as rings of [lat, lon]. */
export interface Airspace {
    cls: "B" | "C" | "D";
    rings: [number, number][][];
}
/** Map orientations in MAP SETUP's order, as the map annunciates them (the trainer); FG1000 has north up and heading up. */
export declare const ORIENTATIONS: readonly ["NORTH UP", "TRACK UP", "DTK UP", "HDG UP"];
/** The orientation as the map annunciates it: TRK UP for track up (Nav III p.140, NXi p.119); the state value stays TRACK UP. */
export declare const orientationLabel: (o: string) => string;
export type Orientation = (typeof ORIENTATIONS)[number];
/** MAP SETUP's track vector look-ahead times, seconds; 0 is off (Pilot's Guide: 30 s to 20 min, 60 s the default). */
export declare const TRACK_VECTOR: number[];
export interface MapData {
    /** Magnetic heading, degrees. */ heading: number;
    /** Magnetic variation, degrees east positive: heading, track and desired track plus this are true. */ magVar?: number;
    /** Aircraft position, decimal degrees. */ lat: number;
    lon: number;
    /** Map range, nm from the aircraft to the edge of the map's short side. */ range: number;
    orientation: Orientation;
    /** The map's rotation, degrees, in place of the orientation's: pan mode holds it still. */ up?: number;
    /** For TRACK UP, DTK UP and the track vector: ground track and desired track, degrees, and groundspeed, knots. */ track?: number;
    dtk?: number | null;
    groundspeed?: number;
    /** Track vector look-ahead, seconds; 0 or absent draws none. */ trackVector?: number;
    points: MapPoint[];
    airports?: Airport[];
    airspaces: Airspace[];
    /** Flight plan in order: ids of `points`, or points of its own (approach fixes). */ route: (string | MapPoint)[];
    /** Index into `route` of the active waypoint; the leg into it is magenta. */ activeLeg: number;
    /** After a Direct-To: where it started and, for a diversion, the off-route target. */ directFrom?: DirectFrom | null;
    /** Map center when not the aircraft (WPT pages center on the waypoint). */ center?: LatLon;
    /** A procedure previewed on a WPT page: its fixes in order, white, the missed approach dashed. */ preview?: MapPoint[];
    /** The airways to draw (see `shownAirways`), low first. */ airways?: Airway[];
    /** NRST - NEAREST AIRPORTS' selected airport: a dashed white line runs to it from the aircraft. */ nearestLine?: LatLon;
    /** Profile View's path: its length and total width, nm, along the track. */ profilePath?: {
        nm: number;
        width: number;
        ticks: number[];
    };
}
export declare const AIRWAY_RANGE: Record<Airway["type"], number>;
/** The airways the AIRWAYS key shows at `range`: 0 none, 1 all, 2 low, 3 high. High ones last, drawn over the low. */
export declare function shownAirways(all: Airway[], mode: number, range: number, limits?: Record<"LO" | "HI", number>): Airway[];
/** Profile View's scales: half the map range (none under 1 nm), five distance marks, and four altitude steps with the
 * aircraft at the start of the second. shortcut: our own altitude steps; the Pilot's Guide gives none. */
export declare function profileView(alt: number, range: number): {
    nm: number;
    ticks: {
        nm: number;
        label: string;
    }[];
    step: number;
    bottom: number;
} | null;
/** Keep the original indices even when some identifiers are absent. Never bridge a gap or move the active leg. */
export declare function mapPlan(s: MapData): {
    byId: Map<string, MapPoint>;
    route: (MapPoint | undefined)[];
    diversion: MapPoint | undefined;
    active: MapPoint | undefined;
};
/** The points drawn as symbols: a layer's by its range and declutter level, NAVAIDs and intersections on an airway past
 * their range and at any declutter level, and the route's and a previewed procedure's always. A previewed fix already on
 * the map draws once. */
export declare function symbolPoints(s: MapData, declutter?: number, plan?: {
    byId: Map<string, MapPoint>;
    route: (MapPoint | undefined)[];
    diversion: MapPoint | undefined;
    active: MapPoint | undefined;
}): MapPoint[];
/** Map window in screen pixels: clip box, aircraft position, and pixels per `range`. */
export interface MapGeometry {
    x: number;
    y: number;
    w: number;
    h: number;
    cx: number;
    cy: number;
    px: number;
}
export declare const RANGES: number[];
/** The trainer's default navigation map range, nm. */
export declare const DEFAULT_RANGE = 5;
/** The next range out (dir 1) or in (dir -1) from `r`. */
export declare function stepRange(r: number, dir: number): number;
export declare const rangeLabel: (r: number) => string;
export declare const DCLTR: string[];
/** The navigation map PAGE MENU's declutter option at `level` (the trainer: it names the current level past 0). */
export declare const declutterOption: (level: number) => string;
/** The traffic map's outer ranges, nm (the trainer: 1 to 40 nm, 6 nm at first); the inner ring is the step below. */
export declare const TRAFFIC_RANGES: number[];
export declare const TRAFFIC_DEFAULT = 2;
/** The traffic map's ring labels at step `i` of `TRAFFIC_RANGES`: no inner ring at the first. */
export declare const trafficRings: (i: number) => {
    inner: string | null;
    outer: string;
};
/** Airspace by class, per profile, from the same tables: the highest declutter level at which each class still shows. */
export declare const AIRSPACE_DECLUTTER: Record<"classic" | "nxi", Record<Airspace["cls"], number>>;
/** The map's rotation, degrees: pan mode's held rotation, else the orientation's. DTK UP with no desired track turns to the track. */
export declare function mapUp(s: Pick<MapData, "orientation" | "heading" | "up" | "track" | "dtk" | "magVar">): number;
/** Where the track vector ends: the aircraft's position after `secs` along its track at its groundspeed. */
export declare function trackVectorEnd(s: LatLon & {
    track: number;
    groundspeed: number;
    magVar?: number;
}, secs: number): LatLon;
/** A track through `pts` as path data, broken where it passes behind the map centered on `c`. */
export declare function trackPath(pts: LatLon[], c: LatLon, xy: (p: LatLon) => [number, number]): string;
/** A group in screen coordinates, clipped to the map window, inserted before `before` (in whatever group holds it). */
export declare function mapGroup(screen: SVGGElement, before: Element, m: MapGeometry): SVGGElement;
/** Draws the map into `g`, which must be in screen coordinates (see `mapGroup`). */
export declare function drawMap(g: SVGGElement, s: MapData, m: MapGeometry, declutter?: number): void;
