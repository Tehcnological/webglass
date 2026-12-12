import { Page } from "./page.js";
import { IdSpeller, ListCursor } from "./ui-model.js";
export { BLANK, IdSpeller, ListCursor, dimKey, firstRow, key, type Key } from "./ui-model.js";
/** The cursor box and selectable text. v13 trainer: full cyan (FG1000 DefaultStyle.HIGHLIGHT_COLOR is a paler #80ffff). */
export declare const CYAN = "#00ffff";
export declare const NS = "http://www.w3.org/2000/svg";
export declare const esc: (t: string) => string;
/** The FMS cursor: black text on a cyan box, as FG1000's highlightTextElement. */
export declare class Highlighter {
    private color;
    private boxes;
    private ink;
    constructor(color?: string);
    /** `span`, the box's x and width when it runs across a list row (v13 trainer's menus) rather than hugging the text. */
    set(t: SVGGraphicsElement | null, on: boolean, span?: {
        x: number;
        w: number;
    }): void;
}
/**
 * GroupElement: `size` rows of the columns `cols` (elements <prefix><col><row>), scrolled to keep the selected row near
 * the middle. `hi` is the column the cursor highlights; with `arrow`, the `Arrow` column marks the selected row.
 */
export declare class ListView extends ListCursor {
    private p;
    private cols;
    private size;
    private hi;
    private arrow;
    private scroll?;
    private thumbTravel;
    constructor(p: Page, cols: string[], size: number, hi: string, arrow?: boolean, scroll?: {
        trough: string;
        thumb: string;
    } | undefined);
    /** `cur` holds the selection when a model keeps it (the MFD's pages); by default this list's own. */
    draw(rows: Record<string, string>[], crsr: boolean, hl: Highlighter, cur?: {
        sel: number;
    }): void;
}
/** An element's bounding box in screen coordinates. */
export declare function screenBox(screen: SVGGElement, e: SVGGraphicsElement): DOMRect;
/**
 * DataEntryElement: an identifier typed with the FMS knobs (see IdSpeller), drawn in a page. Elements: <prefix>ID (the
 * value) and ID0..ID<size-1> (the characters while editing).
 */
export declare class IdEntry extends IdSpeller {
    private p;
    private name;
    constructor(p: Page, size: number, name?: string);
    draw(value: string, crsr: boolean, hl: Highlighter): void;
}
/** Draws speller `e`'s entry as IdEntry does, for a speller a model keeps. */
export declare function drawIdEntry(p: Page, e: Pick<IdSpeller, "editing" | "value" | "cursor" | "size">, value: string, crsr: boolean, hl: Highlighter, name?: string): void;
