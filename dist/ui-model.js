// The DOM-free half of ui.ts: softkeys, the identifier speller and the list cursor, which the PFD controller and the
// tests use without a page. Ports of FlightGear's Nasal/canvas/PFD GroupElement and DataEntryElement (Copyright 2018
// Stuart Buchanan), GPL-2.0-or-later. ui.ts adds their drawing.
import { clamp, mod } from "./page.js";
export const key = (label, act, lit = false) => ({ label, act, lit });
export const dimKey = (label) => ({ label, dim: true });
export const BLANK = key("");
/** The page's speller as the drawing shows it. */
export const spellerView = (e) => ({ editing: e.editing, value: e.value, cursor: e.cursor, size: e.size });
/** Clamps a list cursor to `len` rows, as the list's drawing did; returns the row. */
export function clampSel(c, len) {
    c.sel = Math.min(Math.max(c.sel, 0), Math.max(0, len - 1));
    return c.sel;
}
/** GroupElement's selection: the selected row, moved one at a time. */
export class ListCursor {
    sel = 0;
    /** Moves the selection; returns whether it moved. */
    move(d, len) {
        const before = this.sel;
        this.sel = clamp(this.sel + (d > 0 ? 1 : -1), 0, Math.max(0, len - 1));
        return this.sel !== before;
    }
}
/** GroupElement.displayGroup: the first row shown, keeping the selected row near the middle. */
export function firstRow(sel, len, size) {
    const mid = Math.ceil(size / 2);
    if (len <= size || sel < mid)
        return 0;
    return sel > len - mid - 1 ? len - size : sel - mid;
}
// DataEntryElement.CHARSET
const CHARSET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
let typed = null;
/**
 * DataEntryElement's entry: an identifier typed with the FMS knobs. The inner knob starts the entry and turns the
 * character at the cursor; the outer moves the cursor; ENT ends it.
 */
export class IdSpeller {
    size;
    /** A key typed on the computer keyboard (a letter, a digit, or "" for Backspace), taken by the next inner turn in
     * place of turning: it goes in at the cursor, which moves on. Not on the real unit; NXi takes its keypad this way.
     * One for every speller (subclasses share it). */
    static get typed() {
        return typed;
    }
    static set typed(t) {
        typed = t;
    }
    chars = null;
    pos = 0;
    constructor(size) {
        this.size = size;
    }
    get editing() {
        return this.chars !== null;
    }
    /** The character the knob is on while editing. */
    get cursor() {
        return this.pos;
    }
    inner(d) {
        if (!this.chars) {
            this.chars = Array(this.size).fill("_");
            this.pos = 0;
        }
        const t = typed;
        if (t !== null) {
            typed = null;
            if (t !== "")
                [this.chars[this.pos], this.pos] = [t, Math.min(this.pos + 1, this.size - 1)];
            else {
                if (this.pos > 0 && this.chars[this.pos] === "_")
                    this.pos--;
                this.chars[this.pos] = "_";
            }
            return;
        }
        const c = this.chars[this.pos];
        const i = c === "_" ? (d > 0 ? 0 : CHARSET.length - 1) : mod(CHARSET.indexOf(c) + (d > 0 ? 1 : -1), CHARSET.length);
        this.chars[this.pos] = CHARSET[i];
    }
    /** Returns whether the entry took the turn. */
    outer(d) {
        if (!this.chars)
            return false;
        this.pos = clamp(this.pos + (d > 0 ? 1 : -1), 0, this.size - 1);
        return true;
    }
    /** Ends the entry; returns what was typed, or null for nothing. */
    ent() {
        const v = this.chars?.filter((c) => c !== "_").join("") ?? "";
        this.chars = null;
        return v || null;
    }
    cancel() {
        this.chars = null;
    }
    /** What is typed so far, blanks as "_". */
    get value() {
        return this.chars?.join("") ?? "";
    }
}
