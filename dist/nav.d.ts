import { bearingDistance } from "./radio.js";
export { bearingDistance };
import type { DirectFrom, LatLon, MapPoint } from "./map.js";
export interface Runway {
    id: string; /** Feet. */
    length: number; /** Feet. */
    width: number; /** e.g. "CONC", "ASPH" */
    surface: string; /** e.g. "MED", "HIGH" */
    lights?: string;
}
/** A frequency and what it is for, e.g. { use: "TOWER", freq: "118.700" }. */
export interface Freq {
    use: string;
    freq: string;
}
export interface Airport {
    id: string;
    name: string;
    city?: string;
    /** e.g. "AZ". */ region?: string;
    /** "PUBLIC", "PRIVATE", "MILITARY". */ use?: string;
    lat: number;
    lon: number;
    /** Feet. */ elev: number;
    /** Longest first. */ runways: Runway[];
    freqs: Freq[];
    /** Instrument approaches by name, e.g. "ILS OR LOC RWY 07R" (the PROC key loads them; see `Procedure`). */ approaches: string[];
    /** Fuel types, e.g. "100LL, A". */ fuel?: string;
}
/** A frequency to call that is not an airport's own: an ARTCC or FSS outlet, or an ASOS/AWOS. */
export interface Station {
    type: "ARTCC" | "FSS" | "WX";
    /** WX: the airport or station id; ARTCC/FSS: the facility, e.g. "ZAB". */ id: string;
    /** ARTCC/FSS: e.g. "ALBUQUERQUE CENTER"; WX: "ASOS", "AWOS-3". */ name: string;
    lat: number;
    lon: number;
    freq: string;
}
/** OpenFlightNav Schema v2 epistemic geometry status for a procedure leg. */
export type GeomStatus = "RESOLVED" | "RESOLVED_NOMINAL" | "CONDITIONAL" | "AMBIGUOUS" | "UNSUPPORTED" | "MISSING_REQUIRED_DATA";
export type GeoJsonGeometry = {
    type: "Point";
    coordinates: number[];
} | {
    type: "LineString";
    coordinates: number[][];
} | {
    type: "MultiLineString";
    coordinates: number[][][];
};
/** Metadata for a non-fix or conditional procedure leg (never fabricated with synthetic coordinates). */
export interface ConditionalProcLeg {
    section: "runway" | "common" | "transition" | "missed";
    transition?: string;
    seqNo: number;
    type: string;
    fix: string | null;
    alt: string | null;
    ceiling?: number;
    turnDir?: "L" | "R" | null;
    courseDeg?: number | null;
    courseIsTrue?: boolean;
    trueCourseDeg?: number | null;
    geomStatus: GeomStatus;
    /** Strictly null for conditional/underdetermined legs. */
    geometry: null;
    parameters: Record<string, unknown>;
}
/** A leg of a procedure (ARINC 424 path terminators, simplified): fly to `fix`. */
export interface ProcLeg {
    fix: string;
    lat: number;
    lon: number;
    /** "IF", "TF", "CF", "DF", "RF" ... as published. */ type: string;
    /** Feet, with "+" at or above, "-" at or below, "" at; null none. */ alt: string | null;
    /** A between window's upper altitude (at or below), feet; `alt` is then its floor ("3000+"). */ ceiling?: number;
    /** Fix role: initial, intermediate, final approach, missed approach point, missed approach. */ role?: "IAF" | "IF" | "FAF" | "MAP" | "MISSED";
    /** Additive Schema v2 procedure semantics (omitted on legacy Cifp records). */
    flyOver?: boolean;
    turnDir?: "L" | "R" | null;
    courseDeg?: number | null;
    courseIsTrue?: boolean;
    trueCourseDeg?: number | null;
    vpaDeg?: number | null;
    rnpNm?: number | null;
    geomStatus?: GeomStatus;
    /** Authoritative resolved/nominal WGS84 curve geometry (RF/AF/TF/CF/holds); strictly null when CONDITIONAL. */
    geometry?: GeoJsonGeometry | null;
    /** Structured ray/target/pattern parameters for conditional or curve legs. */
    parameters?: Record<string, unknown>;
}
/** An approach, departure or arrival, with its transitions, as the PROC key lists and loads them. */
export interface Procedure {
    airport: string;
    name: string;
    /** "SID" a departure, "STAR" an arrival; absent, an approach. */ kind?: "SID" | "STAR";
    /** Approach: transition name ("VECTORS" for none) to its legs, which lead into `legs`. SID and STAR: the en route
     * transitions, after a SID's `legs` and before a STAR's. */ transitions: Record<string, ProcLeg[]>;
    /** Approach: final approach legs through the missed approach point, then the missed approach (role "MISSED"). SID and
     * STAR: the common legs (may be empty). */ legs: ProcLeg[];
    /** SID and STAR: runway transitions ("RW30"; "RW13B" both 13s) to their legs, before a SID's `legs` and after a STAR's. */
    runways?: Record<string, ProcLeg[]>;
    /** Additive Schema v2 conditional/non-fix legs preserved without fabricating synthetic waypoints. */
    conditionalLegs?: ConditionalProcLeg[];
}
/** Which PROC list a procedure is on. */
export type ProcKind = "APR" | "SID" | "STAR";
export declare const procKind: (p: Procedure) => ProcKind;
/** Normalize a longitude or signed east-west separation without losing precision for nearby points. */
export declare const wrapLon: (d: number) => number;
/** A projected segment through the opposite meridian belongs behind the map, never across its center. */
export declare const behindMap: (center: LatLon, a: LatLon, b: LatLon) => boolean;
/** Up to `n` of `list` within 200 nm (the NRST pages' limit), nearest first, with magnetic bearing and distance. */
export declare function nearest<T extends {
    lat: number;
    lon: number;
}>(list: T[], lat: number, lon: number, magVar: number, n?: number): {
    item: T;
    brg: number;
    dist: number;
}[];
export declare const latLon: (v: number, pos: string, neg: string) => string;
/** The best approach type an airport has, as the PFD's NRST window shows it. */
export declare function bestApproach(a: Airport): string;
/** The frequency the PFD's NRST window shows: approach, else tower, else unicom or CTAF (NearestAirportsPFD). */
export declare function nrstFreq(a: Airport): [string, string];
/** A flight plan entry as a point: an id of `points` or `airports`, or a point of its own. */
export declare function routePoint(r: string | MapPoint, points: MapPoint[], airports: Airport[]): MapPoint | undefined;
/** A flight plan's name: origin / destination, the first and last airports, so a loaded approach's fixes don't replace the destination. */
export declare function planName(legs: (MapPoint | undefined)[]): string;
/** An approach's fixes from `transition` on, through the missed approach, as flight plan points (a fix shared by the
 * transition's end and the approach's start once). An unknown transition gives the approach's own. */
export declare function approachPoints(p: Procedure, transition: string): MapPoint[];
/** A GeoJSON position as a point. */
export declare const lonLat: ([lon, lat]: number[]) => LatLon;
/** The leg from `from` to `to` as the maps draw it: along `to`'s arc when that is the published path between these two,
 * else straight (a waypoint put between them, an arc that starts away from the fix before it). Not for a direct-to. */
export declare function legLine(from: LatLon, to: MapPoint): LatLon[];
/** A procedure's fixes as flight plan points: an approach's as `approachPoints`; a SID's from `runway` through its common
 * legs to `transition`, a STAR's from `transition` through them to `runway`, marked `departure` or `arrival` with its
 * name (a fix shared by two parts once). An unknown runway or transition adds none. */
export declare function procedurePoints(p: Procedure, transition?: string, runway?: string): MapPoint[];
/** Whether the GPS may fly an approach (by `approachName`'s names): RNAV (GPS) and GPS approaches. The rest ask NOT APPROVED FOR GPS. */
export declare function gpsApproved(name: string): boolean;
/** Vector-to-final makes the final approach fix active; an approach without one starts at its first leg. */
export declare function vtfLeg(legs: readonly (string | {
    role?: string;
})[]): number;
type Leg = string | {
    role?: string;
    approach?: string;
    lat?: number;
    lon?: number;
};
/**
 * Vector-to-final with the approach's fixes from `route[start]`: the final approach fix is active, its leg on the final
 * course, drawn from the approach's own fix before it (a waypoint entered between them is skipped by starting the leg at
 * that fix's position). With no approach fix before the FAF (or no FAF), it goes direct from the aircraft at `here`.
 */
export declare function vtfPatch(start: number, legs: readonly Leg[], here: LatLon): {
    activeLeg: number;
    directFrom: LatLon | null;
    vtf: true;
};
type Route = (string | MapPoint)[];
/** A route entry PROC loaded as part of an approach; a waypoint entered by hand is not one. */
export declare const isApproach: (r: string | MapPoint) => r is MapPoint;
/** The approach loaded in `route`: its fixes, which PROC marks with `approach`, from `start` on. */
export declare function loadedApproach(route: Route): {
    start: number;
    name: string;
    pts: Route;
} | null;
/** PROC's change to the flight plan: the approach `pts` after the en route waypoints (replacing one loaded before), loaded, activated or vectors-to-final. */
export declare function approachPatch(route0: Route, pts: MapPoint[], mode: "load" | "activate" | "vectors", here: LatLon, active?: number): {
    route: (string | MapPoint)[];
    vtf: boolean;
    susp: boolean;
} | {
    activeLeg: number;
    directFrom: null;
    route: (string | MapPoint)[];
    vtf: boolean;
    susp: boolean;
} | {
    activeLeg: number;
    route: (string | MapPoint)[];
    vtf: boolean;
    susp: boolean;
    directFrom?: undefined;
} | {
    route: (string | MapPoint)[];
    activeLeg: number;
    directFrom: LatLon;
    vtf: boolean;
    susp: boolean;
};
/** A route entry PROC loaded as part of a departure (SID) or an arrival (STAR). */
export declare const isDeparture: (r: string | MapPoint) => r is MapPoint;
export declare const isArrival: (r: string | MapPoint) => r is MapPoint;
/**
 * PROC's change to the flight plan for a departure or arrival `p` (its `pts`), replacing one loaded before: a SID's
 * fixes after its airport (the airport first when the plan does not have it), a STAR's before the approach, else at the
 * end. The active waypoint stays active; before takeoff, flying the leg from the departure airport, the departure's first
 * fix becomes the active one, as it does when the active fix was one of the departure's replaced. Loading never makes an
 * arrival the target (as approachPatch's LOAD): with no target before, or the active fix replaced, guidance stays inactive.
 */
export declare function procedurePatch(route0: Route, active: number, p: Procedure, pts: MapPoint[]): {
    directFrom?: null | undefined;
    route: (string | MapPoint)[];
    activeLeg: number;
};
/** A fix entered by hand (WAYPOINT ENTRY, DIRECT TO) is an ordinary waypoint, even when picked from a loaded procedure. */
export declare function asWaypoint(p: MapPoint): MapPoint;
type Plan = {
    points: MapPoint[];
    route: (string | MapPoint)[];
    airports: Airport[];
};
/** An identifier alone cannot distinguish a facility from a procedure fix elsewhere with the same name. */
export declare function sameFix(a?: MapPoint, b?: MapPoint): boolean;
/** How waypoint `p` goes into the flight plan: by id when that resolves to it, an approach fix as a plain
 * waypoint, and a Parallel Track point as the entry it was offset from (an edit cancels Parallel Track). */
export declare function planEntry(s: Plan, p: MapPoint): string | MapPoint;
/** Active flight plan entry (Nav III Pilot's Guide pp.201-202). The new waypoint precedes the highlighted one.
 * Keep a hold attached to its fix and the cursor over the following row, including the blank row for appending. */
export declare function insertWaypoint(s: Plan & {
    activeLeg: number;
    vtf: boolean;
    directFrom: DirectFrom | null;
}, row: number, p: MapPoint): {
    patch: {
        vtf: boolean;
        directFrom?: null;
        route: Route;
        activeLeg: number;
    };
    next: number;
};
/** A waypoint by identifier: navigation points, then flight plan points (approach fixes), then airports. */
export declare const findPoint: (s: Plan, id: string) => MapPoint | undefined;
/** The navigation target can be outside the loaded flight plan. */
export declare function activeWaypoint(s: Plan & {
    activeLeg: number;
    directFrom?: DirectFrom | null;
}): MapPoint | undefined;
/** A flight plan row a window remembers while the other display can edit the plan (see followRow). */
export interface PlanRow {
    route: Route;
    at: number;
}
export declare const planRow: (route: Route, at: number) => PlanRow;
export declare function sameEntry(a: unknown, b: unknown): boolean;
/**
 * Where `row` is in `route` now, or null once an edit changed or removed it. Each flight plan edit is one contiguous
 * change (an insertion, deletion or procedure swap), so the entries before and after it are unchanged: a row there
 * follows them, even past a repeated identifier. Rebases `row` on `route`; a stale row stays stale.
 */
export declare function followRow(row: PlanRow, route: Route): number | null;
/** Preserve a selection from a flight plan row, including repeated identifiers and procedure coordinates. */
export declare function directPoint(s: Plan & {
    directFrom?: DirectFrom | null;
}, id: string | null, row?: number): MapPoint | undefined;
/** DIRECT TO's ACTIVATE. A route selection, unlike a typed identifier, identifies an occurrence in the plan. */
export declare function directToPatch(s: Plan & LatLon & {
    activeLeg?: number;
    directFrom?: DirectFrom | null;
}, p: MapPoint, row?: number): {
    activeLeg: number;
    directFrom: {
        lat: number;
        lon: number;
    };
    vtf: boolean;
    susp: boolean;
    route?: Route | undefined;
} | {
    route: Route;
    activeLeg: number;
    directFrom: {
        offRoute: MapPoint;
        lat: number;
        lon: number;
    };
    vtf: boolean;
    susp: boolean;
};
type Active = Plan & LatLon & {
    activeLeg: number;
    directFrom?: DirectFrom | null;
};
/** Whether the aircraft has passed the active missed approach point: beyond it along the leg into it. */
export declare function pastMap(s: Active): boolean;
/**
 * SUSP (Pilot's Guide; FG1000 sequences onto the missed approach): past the loaded approach's missed approach point
 * waypoint sequencing suspends, the MAP staying active, until SUSP or ACTIVATE MISSED APPROACH makes the missed
 * approach active. It ends whenever the MAP stops being the active waypoint. An active hold suspends it too, until SUSP
 * or Remove Hold. Never in OBS mode, even when a host shares `susp` from a unit that cannot see OBS (the MFD), so the
 * OBS key can always be turned off.
 */
export declare function suspended(s: Active & {
    susp?: boolean;
    obs?: boolean;
}): boolean;
/** SUSP and ACTIVATE MISSED APPROACH: the first missed approach leg active, from `from` (null: from the MAP, as both use it). Null with no missed approach. */
export declare function missedPatch(route: Route, from: LatLon | null): {
    activeLeg: number;
    directFrom: LatLon | null;
    vtf: boolean;
    susp: boolean;
} | null;
/**
 * The SUSP key: at a hold, the leg after it, drawn from the hold entry at the fix (not a direct-to); at the MAP, the
 * missed approach. Null keeps it suspended: a hold last in the plan (our reading: nothing to sequence onto), no missed approach.
 */
export declare function resumePatch(s: {
    route: Route;
    activeLeg: number;
    directFrom?: DirectFrom | null;
} & Partial<LatLon>): {
    activeLeg: number;
    directFrom: LatLon | null;
    vtf: boolean;
    susp: boolean;
} | null;
/**
 * The Direct-to window's Cancel Direct-To NAV (Pilot's Guide): the plan resumes on the leg closest to the aircraft; a
 * standalone direct-to leaves nothing to fly. Null (dim) with no direct-to, or on vector-to-final.
 */
export declare function cancelDirectTo(s: Plan & LatLon & {
    activeLeg: number;
    directFrom: DirectFrom | null;
    vtf?: boolean;
}): {
    route: never[];
    activeLeg: number;
    directFrom: null;
    vtf: boolean;
} | {
    activeLeg: number;
    directFrom: null;
    vtf: boolean;
    route?: undefined;
} | null;
/**
 * Vector-to-final after a waypoint is inserted or deleted at `at`, with the final approach fix active at `activeLeg`. Its
 * intercept may start at any approach fix before the FAF or at the aircraft (see `vtfPatch`), so an edit at or before the
 * FAF ends it and its intercept, and the active leg is drawn as an ordinary one; an edit after the FAF keeps it.
 */
export declare function vtfEdit(vtf: boolean, at: number, activeLeg: number): {
    vtf: boolean;
    directFrom?: null;
};
/** A user waypoint name from `id` not already among `taken`: `id` and a digit. */
export declare function userName(id: string, taken: Route): string;
/**
 * Closest Point of FPL (Pilot's Guide): the point on the plan nearest the reference waypoint `ref`, as a user waypoint
 * named apart from the plan's and `points`, with the true bearing and distance to it from `ref`. Null with no leg.
 */
export declare function closestPointOfFpl(s: Plan, ref: MapPoint): {
    brg: number;
    dist: number;
    point: MapPoint;
} | null;
/**
 * Create ATK Offset Waypoint (Pilot's Guide): a waypoint `nm` (1 to 999, negative before) along the plan from the one at
 * `at`, to insert at the returned `at`. Null where the Pilot's Guide forbids it: past the leg's length (on the active
 * waypoint, the distance to go), with no leg that side, or at or after the final approach fix; and where one with
 * the same name is already in the plan.
 */
export declare function atkOffset(s: Plan & LatLon & {
    activeLeg: number;
    directFrom?: LatLon | null;
}, at: number, nm: number): {
    at: number;
    point: MapPoint;
} | null;
export declare const isParallel: (r: string | MapPoint) => r is MapPoint;
/** The plan without Parallel Track: each offset point back to the entry it came from. */
export declare const cancelParallel: (route: Route) => Route;
/**
 * Parallel Track (Pilot's Guide): the plan with its en route points from the active leg's start on offset `nm` (1 to
 * 99) to side `L` or `R`, named with a lower case p, so both legs at a turn stay `nm` off. The approach is not offset.
 * Null where the Pilot's Guide makes it unavailable: on a direct-to, an approach leg, or a turn over 120 degrees.
 */
export declare function parallelTrack(s: Plan & {
    activeLeg: number;
    directFrom: LatLon | null;
}, side: "L" | "R", nm: number): Route | null;
/** A hold (Pilot's Guide's Hold At Waypoint): inbound `course`, magnetic degrees; turns; legs of `time` minutes or `distance` nm. */
export interface Hold {
    course: number;
    turn: "L" | "R";
    time?: number;
    distance?: number;
}
/** A hold leg: an entry of its own after the fix it holds at, at the fix's position, with `hold`. */
export declare const isHold: (r: string | MapPoint | undefined) => r is MapPoint & {
    hold: Hold;
};
/** Hold At Waypoint: `hold` at the plan's entry `at`, as a hold leg after it (replacing a hold already there). */
export declare function holdAtWaypoint(s: Plan & {
    activeLeg: number;
    vtf: boolean;
}, at: number, hold: Hold): {
    vtf: boolean;
    directFrom?: null;
    route: Route;
    activeLeg: number;
} | null;
/** Hold At Present Position: a user waypoint here (to add to `points`), flown direct, with `hold` after it, before the active waypoint. */
export declare function holdAtPresentPosition(s: Plan & LatLon & {
    activeLeg: number;
    directFrom?: DirectFrom | null;
}, hold: Hold): {
    points: MapPoint[];
    route: Route;
    activeLeg: number;
    directFrom: DirectFrom;
    vtf: boolean;
    susp: boolean;
};
/**
 * The next index on reaching a waypoint. Never automatically cross a hold or the MAP (Pilot's Guide, missed
 * approach). A host may call this just short of the MAP, before the display has detected passage and set SUSP.
 */
export declare const sequenceLeg: (route: Route, activeLeg: number) => number;
/** On reaching a waypoint, apply this change to the host and both displays. A direct-to origin and a vectors
 * intercept belong to one leg only. Null means keep the current leg, including its origin. */
export declare function sequencePatch(s: {
    route: Route;
    activeLeg: number;
    directFrom?: DirectFrom | null;
    obs?: boolean;
    susp?: boolean;
}): {
    activeLeg: number;
    directFrom: null;
    vtf: boolean;
} | null;
/** Nav III p.214 names the FAF and MAP. Procedure removal is a separate operation. */
export declare const protectedFix: (r: Route[number] | undefined) => boolean;
/** CLR (or Remove Hold) on the plan's entry `at`: deletes it, and a fix's hold with it. Deleting the active leg resumes on the one after. */
export declare function deleteEntry(s: {
    route: Route;
    activeLeg: number;
    vtf: boolean;
    directFrom?: LatLon | null;
}, at: number): {
    directFrom?: null;
    vtf: boolean;
    route: (string | MapPoint)[];
    activeLeg: number;
} | null;
/**
 * A hold's racetrack, our own drawing: the fix, the end of the turn there, the end of the outbound leg and the start of
 * the inbound leg, with the turn radius `r` in nm. Standard rate turns (180 degrees a minute) at `gs` knots; legs of
 * the hold's distance, or its time at `gs`.
 */
export declare function holdTrack(fix: LatLon, h: Hold, magVar: number, gs: number): {
    pts: LatLon[];
    r: number;
};
/** A VOR's service class as the Garmin guides spell it (Nav III p.178; AIM 1-1-8). */
export declare const VOR_CLASS: Record<string, string>;
/** An NDB frequency in kHz to one decimal, as published values are shown (Nav III Figure 5-41: 521.0). */
export declare const ndbFreq: (f: string | undefined) => string;
/** A distance in nautical miles as the guides show it: tenths below 100, whole miles from 100 (Nav III p.251, Figures 5-86, 5-88). */
export declare const nmValue: (d: number) => string;
