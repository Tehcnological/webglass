import type { BrgSource, CdiSource, MapPoint, MfdState, PfdState, Pointer, Radios } from "./glass-pfd.js";
/** The next bearing pointer source: BRG1 cycles NAV1, GPS, ADF, OFF and BRG2 NAV2, GPS, ADF, OFF (Pilot's Guide, which the
 * trainer follows; FG1000 cycles both through OFF, NAV1, NAV2, GPS, ADF). */
export declare function nextBrg(side: 1 | 2, b: BrgSource): BrgSource;
/** Initial great-circle bearing (true) and distance in nm. Shared with the NRST pages through nav.ts.
 * The standalone radio module has no runtime imports, including when the AFCS uses only isLocalizer. */
export declare function bearingDistance(lat1: number, lon1: number, lat2: number, lon2: number): {
    brg: number;
    dist: number;
};
export declare function tuneNav(radios: Radios, points: MapPoint[], lat: number, lon: number): {
    radios: {
        nav1: import("./surround.js").Radio & {
            id: string;
        };
        nav2: import("./surround.js").Radio & {
            id: string;
        };
        com1: import("./surround.js").Radio;
        com2: import("./surround.js").Radio;
        adf?: import("./surround.js").Radio;
    };
    bearings: Partial<Record<"NAV1" | "NAV2", Pointer>>;
};
export declare const hasGlidepath: (mode: string) => boolean;
export declare function planTarget(s: Partial<Pick<PfdState, "route" | "activeLeg" | "directFrom">>): boolean;
/** Localizers are 108.10 to 111.95 MHz with an odd tenths digit; the rest of the NAV band is VORs. */
export declare function isLocalizer(mhz: number): boolean;
/** The CDI source as the v13 trainer names it: GPS, VOR1, LOC1, VOR2, LOC2 (FG1000 shows NAV1 and NAV2). "" for OFF. */
export declare function cdiLabel(source: CdiSource, radios: Radios): string;
/** The NAV radio driving the CDI can center CRS on a received VOR, never a stale localizer bearing. */
export declare function centerBearing(s: Pick<MfdState, "cdiSource" | "bearings" | "radios" | "failed">, n: 1 | 2): number | null;
/** Nav III p.61. Null hides the entire bearing window. A missing bearing leaves NO DATA in it. */
export declare function bearingInfo(s: Pick<PfdState, "radios" | "failed" | "bearings">, src: BrgSource): {
    ident: string;
    bearing: number | null;
    distance?: number;
} | null;
/** The DME window's distance: one decimal, or dashes with no station. */
export declare function dmeText(p?: {
    distance?: number;
}): string;
