import type { Airport, GeoJsonGeometry, GeomStatus, ProcLeg, Procedure, Station } from "./nav.js";
import type { Airspace, Airway, MapPoint } from "./map.js";
export type NasrRunway = [id: string, /** feet */ length: number, /** feet */ width: number, surface: string, lights: string];
export interface Nasr {
    cycle: string;
    navaids: [
        id: string,
        type: "VOR" | "NDB",
        lat: number,
        lon: number,
        freq: number,
        name: string,
        kind: string,
        city: string,
        state: string, /** degrees, east positive */
        magVar: number,
        cls: string
    ][];
    fixes: [id: string, lat: number, lon: number, state: string][];
    airports: [
        id: string,
        icao: string,
        name: string,
        lat: number,
        lon: number,
        freqs: [use: string, freq: string][],
        /** feet */ elev: number, /** longest first */
        runways: NasrRunway[],
        city: string,
        state: string,
        fuel: string
    ][];
    stations: [type: Station["type"], id: string, name: string, lat: number, lon: number, freq: string][];
    airspace: [cls: "B" | "C" | "D", name: string, floor: number | "SFC", ceiling: number, rings: [lat: number, lon: number][][]][];
    /** Points in order, by id and which list has them. Missing from records built before airways were. */
    airways?: [id: Airway["id"], type: Airway["type"], points: [id: string, type: "VOR" | "NDB" | "FIX"][]][];
}
/** `ceiling`, a between (B) window's upper altitude in feet, `alt` then holding its floor; absent in records built before it. */
export type CifpLeg = [fix: string, lat: number, lon: number, type: string, alt: string | null, role: ProcLeg["role"] | null, ceiling?: number];
/**
 * An approach (four elements, as records built before SIDs and STARs have them), or a SID or STAR: `transitions` are
 * then its en route transitions, `legs` its common legs and `runways` its runway transitions ("RW30", "RW13B").
 */
export type CifpProcedure = [
    airport: string,
    name: string,
    transitions: Record<string, CifpLeg[]>,
    legs: CifpLeg[],
    kind?: "SID" | "STAR",
    runways?: Record<string, CifpLeg[]>
];
export interface Cifp {
    cycle: string;
    procedures: CifpProcedure[];
}
/**
 * Map points, airspace, airports, frequencies, procedures (approaches, SIDs and STARs) and airways near a position, in the shapes WebGlass
 * takes. An airway comes as the run of its segments within range, whole, and its points outside range join `points`.
 */
export declare function near(data: Nasr, cifp: Cifp, lat: number, lon: number, range: number): {
    points: MapPoint[];
    airspaces: Airspace[];
    airports: Airport[];
    stations: Station[];
    procedures: Procedure[];
    airways: Airway[];
};
/** "I07L" -> "ILS RWY 07L", "R08-Y" -> "RNAV (GPS) Y RWY 08", "VDM-A" -> "VOR/DME-A". */
export declare function approachName(id: string): string;
/**
 * Procedures from the FAA CIFP file (ARINC 424-18, 132 columns): approach (section P, subsection F), SID (D) and STAR
 * (E) records, with their fixes' positions from the waypoint, runway and navaid records. Legs without a fix (heading
 * and altitude legs) are left out. A SID's or STAR's records go by transition identifier: "RW..." a runway transition,
 * blank or ALL the common legs, any other an en route transition.
 */
export declare function parseCifp(text: string): Cifp["procedures"];
/**
 * The NASR CSV files buildNasr reads, by file name without .csv, as rows of column name to value. AWY_SEG_ALT (from the
 * AWY zip) is optional: without it there are no airways.
 */
export type NasrCsv = Record<"NAV_BASE" | "FIX_BASE" | "APT_BASE" | "APT_RWY" | "FRQ" | "ILS_BASE", Record<string, string>[]> & {
    AWY_SEG_ALT?: Record<string, string>[];
};
/**
 * NASR records from the 28-day subscription's CSV files: navaids (VOR, VOR/DME, VORTAC, NDB, NDB/DME) in service, fixes,
 * public-use airports with their frequencies, runways and details, ARTCC, FSS and weather frequencies, and V, T, J and Q
 * airways. Class B, C and D airspace comes from a shapefile, so the host builds it and passes it in.
 */
export declare function buildNasr(cycle: string, csv: NasrCsv, airspace: Nasr["airspace"]): Nasr;
export interface OpenFlightNavWebGlassLeg {
    leg_uid: string;
    seq_no: number;
    path_term: string;
    fix_ident: string | null;
    lat: number | null;
    lon: number | null;
    role: "IAF" | "IF" | "FAF" | "MAP" | "MISSED" | null;
    is_flyover: boolean;
    turn_dir: "L" | "R" | null;
    course_deg: number | null;
    course_is_true: boolean;
    true_course_deg: number | null;
    dist_nm: number | null;
    hold_time_min: number | null;
    alt_desc: string | null;
    alt1_ft: number | null;
    alt2_ft: number | null;
    speed_kt: number | null;
    speed_desc: string | null;
    vpa_deg: number | null;
    rnp_nm: number | null;
    geom_status: GeomStatus | null;
    geometry: GeoJsonGeometry | null;
    parameters: Record<string, unknown>;
}
export interface OpenFlightNavWebGlassProcedure {
    airport_id: string;
    proc_type: "IAP" | "SID" | "STAR";
    proc_id: string;
    runways: Record<string, OpenFlightNavWebGlassLeg[]>;
    common: OpenFlightNavWebGlassLeg[];
    transitions: Record<string, OpenFlightNavWebGlassLeg[]>;
    missed: OpenFlightNavWebGlassLeg[];
}
export interface OpenFlightNavWebGlassBundle {
    contract: string;
    schema_version: string;
    airac_cycle: string;
    airport_id: string;
    procedures: OpenFlightNavWebGlassProcedure[];
}
/**
 * Convert an OpenFlightNav Schema v2 WebGlass bundle (`openflightnav.webglass_procedures.v1`)
 * into WebGlass `Procedure[]` compatible with `ProcFlow` and `near()`.
 *
 * Non-fabrication guarantees:
 * - Fix-bearing legs preserve `geomStatus`, `flyOver`, `vpaDeg`, `rnpNm`, and exact WGS84 `geometry`
 *   ONLY for `RESOLVED`/`RESOLVED_NOMINAL` legs (`geometry: null` for `CONDITIONAL`/underdetermined legs).
 * - Conditional legs that do not end at a fix (`CA`, `VA`, `VI`, `VM`, `VD`, `VR`, etc., with or without a reference fix) are preserved in
 *   `Procedure.conditionalLegs` with `geometry: null` and full structured `parameters` rather than
 *   fabricating synthetic waypoints.
 */
export declare function importOpenFlightNavProcedures(bundle: OpenFlightNavWebGlassBundle): Procedure[];
