import { type EngineCalc, type EngineMenu } from "../eis.js";
import { type Key } from "../ui-model.js";
import type { PfdController, PfdProfile } from "../pfd-controller.js";
/** A softkey as the NXi draws it: an on/off bar, or a value beside the label. */
export type NxiKey = Key & {
    pill?: boolean;
    value?: string;
};
/** The shared engine softkeys in the NXi's mixed case (Engine, Lean, System, Cyl Slct, Assist, RST Fuel, GAL REM keep their capitals). */
export declare const nxiCase: (key: Key) => Key;
/**
 * The engine softkeys, in the NXi's case. The Engine level adds the guide's fuel keys (Pilot's Guide p.115): Tabs (fuel
 * remaining to the tabs, fuel used to zero), DEC Fuel and INC Fuel (one gallon), RST Fuel (full, used to zero).
 */
export declare function nxiEngineKeys(m: EngineMenu, to: (m: EngineMenu) => () => void, calc: EngineCalc): Key[];
/** Settings only this skin has, kept per controller. */
export interface NxiUi {
    /** Map/HSI > Layout: no map, the inset map, or the HSI map. */ layout: "off" | "inset" | "hsi";
    /** Map/HSI > Layout > HSI Track: GPS track in place of the heading on the HSI. */ hsiTrack: boolean;
    /** PFD Opt > SVT: Auto, Flight or Off. */ svt: "Auto" | "Flight" | "Off";
    svtOpts: Record<string, boolean>;
}
export declare function nxiUi(c: PfdController): NxiUi;
/** Where Back (and the 45 s timeout) goes from each level. */
export declare const PARENTS: Record<string, string>;
export declare const NXI: PfdProfile;
