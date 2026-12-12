import type { MfdState, PfdState } from "./glass-pfd.js";
type Flight = Pick<MfdState, "route" | "points" | "airports" | "activeLeg" | "directFrom" | "lat" | "lon" | "magVar" | "groundspeed">;
/** PFD active-leg strip, MFD initial magnetic track and seconds to go at the present groundspeed.
 * A missing fix, inactive plan or invalid position clears stale indications. Does not model turns or sequence legs. */
export declare function legReadout(s: Partial<Flight>): Pick<PfdState, "leg"> & Pick<MfdState, "dtk" | "ete">;
/** The course and validity to give both the HSI and AFCS. A host can supply DTK and ETE, including explicit blanks.
 * With no route supplied the host drives the CDI manually. An empty route means GPS has no target. */
export declare function courseReadout(s: Pick<PfdState, "course"> & Partial<Flight & Pick<PfdState, "cdiSource" | "obs"> & Pick<MfdState, "dtk" | "ete">>): {
    leg: {
        from: string | null;
        to: string;
        dis: number;
        brg: number;
    } | null;
    dtk: number | null;
    ete: number | null;
    course: number;
    cdiValid: boolean;
};
export {};
