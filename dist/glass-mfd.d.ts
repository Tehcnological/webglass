import { type DisplayOptions } from "./display.js";
import { type MfdState } from "./mfd-controller.js";
export type { Engine, MfdState } from "./mfd-controller.js";
export interface MfdOptions extends DisplayOptions {
    /** Called when a bezel input changes the state (range, radios, flight plan, and the shared knob values). */
    onChange?: (patch: Partial<MfdState>) => void;
    /** Called with a scheduler message (AUX - UTILITY) when it comes due; give it to the PFD's `alerts`. */
    onScheduler?: (message: string) => void;
}
/** The MFD: `MfdController`'s behavior, drawn in FG1000's SVG. */
export declare class GlassMfd {
    private options;
    readonly svg: SVGSVGElement;
    private c;
    private eis;
    private nav;
    private surround;
    /** Releases the bezel's input handlers and gestures. */ private unbezel;
    private raw;
    private map;
    private mapPartial;
    /** Pan mode's pointer and info bar, over the full map. */ private panLayer;
    /** Profile View's window, and the range box it pushes up. */ private profile;
    private rangeBox;
    private frame;
    /** Each page's and window's drawing, by its model. */ private pages;
    /** Once a second: the Utility page's trip statistics, and the AUX pages' clocks. */ private clock;
    private hl;
    /** The container must be visible: layout is measured once here. */
    constructor(container: HTMLElement, options?: MfdOptions);
    /** Stops the page menu timers. Call when the display is removed. */
    destroy(): void;
    private input;
    /** Merge new values into the state and redraw. */
    set(patch: Partial<MfdState>): void;
    /** Everything, from the controller's state and view. */
    private draw;
    private drawPageGroups;
    private color;
    /** Pan mode: the pointer, and the info bar across the top of the map (layout from the v13 trainer, drawn here). */
    private drawPan;
    private drawProfile;
    private updateHeader;
}
export { ete } from "./aux-pages.js";
