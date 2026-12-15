import type { MfdController, MfdProfile } from "../mfd-controller.js";
/** The page titles as the NXi shows them, "Group – Page" with an en dash (Figures 1-9, 5-27, 5-31). */
export declare const NXI_TITLES: Record<string, string>;
/** Page names to show in the page group window. */
export declare const NXI_PAGE_NAMES: Record<string, string>;
/** Optional equipment a 172S lacks: listed subdued in the page group window. */
export declare const NXI_OPTIONAL: Set<string>;
export declare function fplView(c: MfdController): {
    wide: boolean;
    cum: boolean;
    menu: boolean;
};
/** The guide's 45 s softkey timeout (p.21, PDF 37: a level a softkey opened reverts to the previous one), as the NXi PFD's. */
export declare const SOFTKEY_TIMEOUT_S = 45;
/**
 * One level back after the timeout: Inset to Map Opt, Map Opt to the page's keys, FPL's View and the traffic map's ALT
 * Mode to theirs. False when already at the top. Engine levels stay, as on the NXi PFD: they pick the strip's page.
 */
export declare function softkeyRevert(c: MfdController): boolean;
export declare const NXI_MFD: MfdProfile;
