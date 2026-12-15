import type { Control } from "./bezel.js";
/**
 * Past +30° or -20° pitch, or past 65° bank. Bank is read the short way round, so 350 is 10° left. With `was` (already
 * decluttered), it stays until the attitude is back below 25° nose up, above 15° nose down and below 60° bank (FAA
 * Instrument Flying Handbook FAA-H-8083-15B, 7-56).
 */
export declare function unusualAttitude(pitch: number, roll: number, was?: boolean): boolean;
/** Whether the PFD ignores `control` in an unusual attitude, with `window` open. */
export declare function uaIgnores(control: Control, window: string | null): boolean;
