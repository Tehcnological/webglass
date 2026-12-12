import type { MfdState, PfdState } from "./glass-pfd.js";
type Flight = Pick<MfdState, "route" | "points" | "airports" | "activeLeg" | "directFrom" | "lat" | "lon" | "magVar" | "groundspeed">;
/** PFD active-leg strip, MFD initial magnetic track and seconds to go at the present groundspeed.
 * A missing fix, inactive plan or invalid position clears stale indications. Does not model turns or sequence legs. */
export declare function legReadout(s: Partial<Flight>): Pick<PfdState, "leg"> & Pick<MfdState, "dtk" | "ete">;
export {};
