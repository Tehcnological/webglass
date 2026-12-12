import { Page } from "./page.js";
/** A COM or NAV radio whose field flags invalid. */
export type RadioFailure = "com1" | "nav1" | "com2" | "nav2";
export interface Radio {
    active: number; /** MHz. */
    standby: number;
}
export interface Radios {
    nav1: Radio & {
        id: string;
    };
    nav2: Radio & {
        id: string;
    };
    com1: Radio;
    com2: Radio;
    /** ADF, kHz: tuned in the PFD's ADF/DME window when the host supplies one. */ adf?: Radio;
}
export declare const RADIOS: Radios;
export declare class Surround {
    readonly p: Page;
    private raw;
    private flashing?;
    /** The radios the tuning knobs work on (the cyan box); the selected COM is the one transmitting. */
    readonly sel: {
        nav: 1 | 2;
        com: 1 | 2;
    };
    private volume;
    private volumeTimers;
    constructor(screen: SVGGElement);
    /** Pushing a tuning knob moves its box to the other radio (handleNavToggle, handleComToggle). */
    toggle(radio: "nav" | "com"): void;
    private showSelected;
    /**
     * A changed volume shows for 2 seconds in place of the radio 2 standby frequency, as the manual says. The first value
     * set is the starting volume and does not show.
     */
    setVolume(kind: "Nav" | "Comm", v: number): void;
    private showVolume;
    /** Stops the volume timers. */
    destroy(): void;
    /** FG1000's red X over each failed COM or NAV field. */
    setFailed(failed: Partial<Record<RadioFailure, boolean>>): void;
    /** Green marks the CDI source and audio panel microphone. The local tuning boxes move independently. */
    setRadios(r: Radios, navSource: 1 | 2 | null, comMic?: 1 | 2 | null): void;
    /** Twelve labels, left to right; "" leaves a key blank. A lit key (an option that is on) is black on grey; a dim key is grey. */
    setSoftkeys(labels: string[], lit?: boolean[], dim?: boolean[], alerts?: boolean): void;
    setPageTitle(title: string): void;
}
