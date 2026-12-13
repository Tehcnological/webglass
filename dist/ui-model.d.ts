/** A dim key is grey and does nothing: the v13 trainer dims keys whose function is unavailable. */
export type Key = {
    label: string;
    act?: () => void;
    lit?: boolean;
    dim?: boolean;
};
export declare const key: (label: string, act?: () => void, lit?: boolean) => Key;
export declare const dimKey: (label: string) => Key;
export declare const BLANK: Key;
/** An identifier field as shown by the display. */
export interface SpellerView {
    editing: boolean;
    value: string;
    cursor: number;
    size: number;
}
/** The page's speller as the drawing shows it. */
export declare const spellerView: (e: SpellerView) => SpellerView;
/** Clamps a list cursor to `len` rows, as the list's drawing did; returns the row. */
export declare function clampSel(c: {
    sel: number;
}, len: number): number;
/** GroupElement's selection: the selected row, moved one at a time. */
export declare class ListCursor {
    sel: number;
    /** Moves the selection; returns whether it moved. */
    move(d: number, len: number): boolean;
}
/** GroupElement.displayGroup: the first row shown, keeping the selected row near the middle. */
export declare function firstRow(sel: number, len: number, size: number): number;
/**
 * DataEntryElement's entry: an identifier typed with the FMS knobs. The inner knob starts the entry and turns the
 * character at the cursor; the outer moves the cursor; ENT ends it.
 */
export declare class IdSpeller {
    readonly size: number;
    /** A key typed on the computer keyboard (a letter, a digit, or "" for Backspace), taken by the next inner turn in
     * place of turning: it goes in at the cursor, which moves on. Not on the real unit; NXi takes its keypad this way.
     * One for every speller (subclasses share it). */
    static get typed(): string | null;
    static set typed(t: string | null);
    protected chars: string[] | null;
    protected pos: number;
    constructor(size: number);
    get editing(): boolean;
    /** The character the knob is on while editing. */
    get cursor(): number;
    inner(d: number): void;
    /** Returns whether the entry took the turn. */
    outer(d: number): boolean;
    /** Ends the entry; returns what was typed, or null for nothing. */
    ent(): string | null;
    cancel(): void;
    /** What is typed so far, blanks as "_". */
    get value(): string;
}
