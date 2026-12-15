import { type Input } from "../bezel.js";
import { type MfdState } from "../mfd-controller.js";
import type { MfdOptions } from "../glass-mfd.js";
import type { MfdPage } from "../mfd/page.js";
import { type SoftkeyDraw } from "./kit.js";
export declare class NxiMfd {
    private options;
    readonly svg: SVGSVGElement;
    private c;
    private layer;
    private tag;
    private shown;
    private clock;
    private idle?;
    private unbezel;
    constructor(container: HTMLElement, options?: MfdOptions);
    destroy(): void;
    input(i: Input): void;
    set(patch: Partial<MfdState>): void;
    private scope;
    private draw;
    /** The frame's draw state: radios, data bar, title, engine strip, the page, windows and softkeys. */
    view(): {
        nav: {
            stby: string[];
            act: string[];
            ident: string[];
            cdi: number;
            tune: 2 | 1;
            failed: boolean[];
        };
        com: {
            act: string[];
            stby: string[];
            tune: 2 | 1;
            failed: boolean[];
            mic: 2 | 1 | null;
        };
        fields: [string, string, (string | undefined)?][];
        title: string;
        engine: import("./mfd-draw.js").EngineDraw;
        eis: "normal";
        eisBand: string | undefined;
        page: string;
        popups: string[];
        softkeys: SoftkeyDraw[];
    };
}
export type { MfdPage };
