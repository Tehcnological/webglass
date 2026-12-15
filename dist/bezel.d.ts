import type { Radios } from "./surround.js";
import type { AfcsKey } from "./afcs.js";
export type Control = "NAV_VOL" | "NAV_ID" | "NAV_FREQ_TRANSFER" | "NAV_OUTER" | "NAV_INNER" | "NAV_TOGGLE" | "HEADING" | "HEADING_PRESS" | "ALT_OUTER" | "ALT_INNER" | "ALT_PRESS" | "COM_VOL" | "COM_VOL_TOGGLE" | "COM_FREQ_TRANSFER" | "COM_FREQ_TRANSFER_HOLD" | "COM_OUTER" | "COM_INNER" | "COM_TOGGLE" | "CRS" | "BARO" | "CRS_CENTER" | "RANGE" | "JOYSTICK_PRESS" | "JOYSTICK_HORIZONTAL" | "JOYSTICK_VERTICAL" | "DTO" | "FPL" | "CLR" | "CLR_HOLD" | "MENU" | "PROC" | "ENT" | "FMS_OUTER" | "FMS_INNER" | "FMS_CRSR" | "SOFTKEY" | "CHAR" | AfcsKey;
/** One bezel input: a knob turned (value +1 a detent clockwise, -1 counterclockwise; HDG and CRS 5 on a fast wheel spin), a push (1), a softkey (1 to 12), or a key typed on the computer keyboard (CHAR: its character code, 8 for Backspace). */
export interface Input {
    control: Control;
    value: number;
}
/** Values the knobs change on either unit. The MFD does not draw them but its knobs turn them, as on the real unit. */
export interface Knobs {
    /** Magnetic heading, degrees. */ heading: number;
    /** Degrees. */ headingBug: number;
    /** Selected course, degrees. */ course: number;
    /** Inches of mercury. */ baro: number;
    /** Feet. */ alt: number;
    /** Feet; null hides the selected altitude. */ selectedAlt: number | null;
    radios: Radios;
    /** NAV and COM volume, 0 to 1 (both radios of a kind share one, as in FG1000). */ navVolume: number;
    comVolume: number;
    /** NAV station identifier audio, switched by pushing the NAV volume knob. */ navIdent: boolean;
}
/**
 * A hotspot. `arrow`: it turns a knob or moves the joystick, repeating while held, drawn as an arrow here (`dir`, the
 * way it points in degrees, 0 right and 90 down; `size`, 1 for a large knob) or printed on the bezel. `also`: a
 * second input a click reports (the joystick's diagonals). `shiftClick`: what Shift+click does, and pressing and holding.
 */
export type Spot = {
    box: [number, number, number, number];
    wheel?: Control;
    shiftWheel?: Control;
    click?: Control;
    shiftClick?: Control;
    value?: number;
    arrow?: "drawn" | "printed";
    dir?: number;
    size?: number;
    also?: Input; /** A key drawn here, with this label. */
    label?: string;
};
export declare const SPOTS: Spot[];
/**
 * The GFC 700's keys, on the MFD (v13 trainer; the GDU 1044B's left column): two columns of six between the HDG and ALT
 * knobs. FG1000's bezel is the GDU 1040's, without them, so they are drawn here as copies of its FPL key.
 */
export declare const AFCS_SPOTS: Spot[];
export declare const TOUCH_PAD = 8;
/**
 * Each spot's box, arrows grown by up to `pad` a side. A side stops at any spot the arrow did not already overlap; facing
 * another arrow, which grows too, it stops halfway across the gap. Other spots keep their boxes.
 */
export declare function touchBoxes(spots: Spot[], pad: number): Spot["box"][];
/** Detents one wheel notch turns: HDG and CRS turn 5 when the wheel spins fast (`gap`, ms since the last notch), as a quick twist does. */
export declare function wheelStep(control: Control, gap: number): number;
/**
 * Adds the hotspots to a display drawn with its bezel and reports each input; `afcs` adds the GFC 700 keys. Returns a
 * function that removes every listener it added, so a display kept after it reports nothing.
 */
export declare function bezelInput(svg: SVGSVGElement, onInput: (input: Input) => void, afcs?: boolean): () => void;
/** A key typed on a focused display: a letter or digit (upper case) or Backspace types into the identifier under the
 * cursor, Enter is ENT and Escape is CLR. Not on the real unit (NXi's keypad works the same way). A held Enter or Escape
 * acts once: its auto-repeat (`repeat`) would answer the next question too, as a key on the bezel acts once a press. */
export declare function keyInput(e: Pick<KeyboardEvent, "key" | "ctrlKey" | "metaKey" | "altKey"> & {
    repeat?: boolean;
}): Input | null;
/**
 * The knob and button changes SurroundController makes, as a patch; null when the input does not change these values.
 * `toStation` is the magnetic bearing to the station of the NAV radio the CDI shows, if the host gives one.
 */
export declare function adjust({ control, value }: Input, k: Knobs, sel: {
    nav: 1 | 2;
    com: 1 | 2;
}, toStation?: number | null): Partial<Knobs> | null;
