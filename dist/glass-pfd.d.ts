import { type DisplayOptions } from "./display.js";
import { unusualAttitude } from "./unusual-attitude.js";
import { type Startup, type PfdChange, type PfdState, type VSpeed } from "./pfd-controller.js";
export { unusualAttitude };
export { GlassMfd, type MfdState, type Engine } from "./glass-mfd.js";
export type { Checklist } from "./mfd-controller.js";
export type { MapPoint, Airspace, LatLon, DirectFrom } from "./map.js";
export type { Airport, Runway, Freq, Station, Procedure, ProcLeg } from "./nav.js";
export { activeWaypoint, gpsApproved, sequenceLeg, sequencePatch, vtfLeg, type Hold } from "./nav.js";
export { GpsCdi, GPS_MESSAGES, CDI_SCALE, CDI_PHASE_ANN, approachWidth, cdiDots, terminal, type CdiPhase, type GpsCdiInput } from "./gps-cdi.js";
export type { Radio, Radios, RadioFailure } from "./surround.js";
export { DisplayBackup, displayModes, type DisplayMode } from "./display-backup.js";
export type { DisplayOptions } from "./display.js";
export type { Control, Input } from "./bezel.js";
export { Afcs, AFCS_KEYS, PFT_S, toyFly, type AfcsKey, type AfcsSwitch, type AfcsInput, type AfcsOutput, type AfcsTone, type AfcsDisplay, type AfcsField, type AfcsOptions } from "./afcs.js";
export { AHRS_ALIGN_S, ADC_START_S, Startup } from "./pfd-controller.js";
export type { CdiSource, BrgSource, Pointer, XpdrMode, VSpeed, PfdState, PfdChange, Failure } from "./pfd-controller.js";
export interface PfdOptions extends DisplayOptions {
    /** Called when a bezel input changes the state (heading bug, course, baro, selected altitude, radios, CDI source). */
    onChange?: (patch: PfdChange) => void;
    /** Called on leaving ALERTS with the acknowledged host messages, including repeated copies. */
    onAlertsClosed?: (messages: string[]) => void;
    /** IAS pointer turns red at this speed. */ vne?: number;
    /** Speed references, switched on and off in TMR/REF. */ vspeeds?: Partial<Record<VSpeed, number>>;
    /** The airspeed tape's color strip, knots (default: the 172S's). */ speedRanges?: SpeedRanges;
    /** To show a power-up: AHRS alignment seconds (`AHRS_ALIGN_S`), or a host-owned Startup shared by both PFDs. Default 0: already aligned, as in flight. */
    startup?: number | Startup;
}
/** Speed range strip limits, knots: flaps operating vso to vfe (white), normal vs1 to vno (green), caution vno to vne
 * (yellow), vne up (red and white stripes); under vso is red for low speed awareness. */
export interface SpeedRanges {
    vso: number;
    vs1: number;
    vfe: number;
    vno: number;
    vne: number;
}
/** Cessna 172S, KIAS. */
export declare const SPEEDS_172S: SpeedRanges;
/** The turn rate trend vector for a rate in deg/s: an arc to the heading 6 seconds ahead, clamped to the band, and
 * the arrowhead the Pilot's Guide shows past 4 deg/s, where the prediction is no longer valid. */
export declare function turnVector(rate: number): {
    arc: string;
    arrow: string;
};
/** The PFD: `PfdController`'s behavior, drawn in FG1000's SVG. */
export declare class GlassPfd {
    private options;
    readonly svg: SVGSVGElement;
    private c;
    private eis;
    private eisBack;
    private strip;
    /** Where reversionary mode moves OAT and the inset map. */ private rev;
    private p;
    private surround;
    /** Releases the bezel's input handlers and gestures. */ private unbezel;
    private nrst;
    private fpl;
    private fplRows;
    private turnTrend;
    private turnArrow;
    /** The pitch ladder's window shape, and the fixed matrices updateAI uses to keep it still on the screen: from the
     * horizon's coordinates to the ladder's, and from the screen to the horizon's parent. */
    private ladder;
    private minBug;
    private labeledAltitude?;
    private vsiLabels;
    private noGlide;
    private inset;
    private insetGeom;
    /** Pan mode's pointer and info bar, over the inset map. */ private panLayer;
    private win;
    private winBox;
    private popupPen?;
    private clock;
    /** The AHRS alignment box, over FG1000's attitude red X. */ private alignBox;
    /** FG1000's ATTITUDE FAIL text, which the alignment box replaces. */ private alignText;
    /** The compass rose's N, 3, 6 ... 33, which a heading failure blanks. */ private roseLabels;
    /** The AFCS status alert box above the airspeed tape (PFT, AFCS, PTCH, ROLL, PTRM, RTRM, YTRM). */ private alertBox;
    /** METERS: the selected altitude's text in the art's empty box, and the indicated altitude's box. */ private selMeters;
    private altMeters;
    /** VS mode's reference: the box above the VSI and the bug on its scale. */ private vsBox;
    private vsBug;
    /** The heading the lubber line box shows. */ private hdgShown;
    private get state();
    private get ui();
    private get ua();
    /** The container must be visible: layout is measured once here. */
    constructor(container: HTMLElement, options?: PfdOptions);
    private updateTurnRate;
    /** True while the AHRS aligns at power-up: attitude is invalid, so a host holds the autopilot off (`failed.attitude`
     * to `Afcs.update`). `onChange` reports `aligning: false` when it ends. */
    get aligning(): boolean;
    /** Stops the clock. Call when the display is removed. */
    destroy(): void;
    private input;
    private tick;
    /** Merge new values into the state and redraw. */
    set(patch: Partial<PfdState>): void;
    /** Everything, from the controller's state and view. */
    private draw;
    private updateFlightPlan;
    private updateXpdr;
    private updateWind;
    private updateReversionary;
    private updateInset;
    private updateNrst;
    private hl;
    private popupWidth;
    private fitLabel;
    private drawAlerts;
    private drawWindow;
    private updateLeg;
    private updateAI;
    private speedStrip;
    private ladderWindow;
    private updateFD;
    /** The AFCS status box, FLC's airspeed reference (cyan, with its bug) or MAXSPD (flashing yellow) above the tape, and
     * the AFCS status alert above that. */
    private updateAfcs;
    /** VS mode: the reference to the nearest 100 fpm above the VSI and its bug (Nav III p.448), as the NXi draws them. */
    private updateVsRef;
    /** The red X is translucent. Suppress the live data itself, including all tape-relative markers. */
    private updateAirData;
    /** Keep a trend anchored to the pointer. The artwork has different source rectangles for the two tapes. */
    private trend;
    private updateIAS;
    private updateVSI;
    private updateALT;
    private setCDISource;
    private updateCDI;
    private updateBRG;
}
