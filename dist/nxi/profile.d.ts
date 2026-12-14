import { type EngineCalc, type EngineMenu } from "../eis.js";
import { type Key } from "../ui-model.js";
import type { PfdController, PfdProfile } from "../pfd-controller.js";
/** A softkey as the NXi draws it: an on/off bar, or a value beside the label. */
export type NxiKey = Key & {
    pill?: boolean;
    value?: string;
};
/** The shared engine softkeys in the NXi's case (Nav III Table 1-4): Engine, Lean, System, Assist, RST Fuel; CYL SLCT and GAL REM stay capitals. */
export declare const nxiCase: (key: Key) => Key;
/** The engine softkeys, in the NXi's case: the shared levels, as Nav III Table 1-4 lists them. */
export declare function nxiEngineKeys(m: EngineMenu, to: (m: EngineMenu) => () => void, calc: EngineCalc): Key[];
/** Settings only this skin has, kept per controller. */
export interface NxiUi {
    /** Map/HSI > Layout: no map, the inset map, or the HSI map. */ layout: "off" | "inset" | "hsi";
}
export declare function nxiUi(c: PfdController): NxiUi;
/** Where Back (and the 45 s timeout) goes from each level. */
export declare const PARENTS: Record<string, string>;
export declare const NXI: PfdProfile;
