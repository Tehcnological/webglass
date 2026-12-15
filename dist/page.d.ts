export declare function setAttr(e: Element, name: string, value: string): void;
export declare function setStyle(e: Element, prop: "display" | "fill", value: string): void;
export type Tf = {
    tx?: number;
    ty?: number;
    sx?: number;
    sy?: number;
    rot?: number;
    center?: [number, number];
    glide?: boolean;
};
export declare const TEXT_GLIDE = 0.05;
export declare const clamp: (v: number, lo: number, hi: number) => number;
export declare const mod: (a: number, b: number) => number;
export declare const pad: (s: string | number, n: number, c?: string) => string;
export declare const deg3: (d: number) => string;
/** `v`, or `shown` while `v` is within `band` degrees of it, so a readout does not flicker (the trainer's heading box, 0.7°). */
export declare const steady: (shown: number | null, v: number, band: number) => number;
/** Runs `fn` in `sec` seconds; returns what cancels it. Injected where the tests run time by hand. */
export type Later = (sec: number, fn: () => void) => () => void;
export declare const later: Later;
export declare const matrixAttr: (m: DOMMatrix) => string;
/** An element's own transform attribute as one matrix, read without layout. */
export declare function ownMatrix(e: SVGGraphicsElement): DOMMatrix;
export declare class Page {
    readonly screen: SVGGElement;
    readonly prefix: string;
    private cache;
    private base;
    private centers;
    /** `screen` is the group holding the 1024 x 768 display; ids are looked up inside it. */
    constructor(screen: SVGGElement, prefix: string);
    el(name: string): SVGGraphicsElement | null;
    /** Names `show` keeps hidden whatever it is asked, while set. */
    hidden: ReadonlySet<string>;
    show(name: string, on: boolean): void;
    text(name: string, value: string, color?: string): void;
    fill(name: string, color: string): void;
    tf(name: string, t: Tf): void;
    private center;
    clip(name: string, [top, right, bottom, left]: [number, number, number, number]): void;
}
/** Adds a clipPath with one rectangle to `parent` and returns its id. */
export declare function clipRect(parent: Element, x: number, y: number, w: number, h: number, m?: DOMMatrix): string;
