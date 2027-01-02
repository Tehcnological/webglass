// Softkeys, the FMS cursor and scrolling lists, shared by the PFD and MFD pages. Ports of FlightGear's
// Nasal/canvas/PFD GroupElement, HighlightElement and DefaultStyle (Copyright 2018 Stuart Buchanan), GPL-2.0-or-later.
import { clamp } from "./page.js";
import { IdSpeller, ListCursor, firstRow } from "./ui-model.js";
export { BLANK, IdSpeller, ListCursor, dimKey, firstRow, key } from "./ui-model.js";
/** The cursor box and selectable text. v13 trainer: full cyan (FG1000 DefaultStyle.HIGHLIGHT_COLOR is a paler #80ffff). */
export const CYAN = "#00ffff";
export const NS = "http://www.w3.org/2000/svg";
export const esc = (t) => String(t).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
/** The FMS cursor: black text on a cyan box, as FG1000's highlightTextElement. */
export class Highlighter {
    color;
    boxes = new Map();
    ink = new WeakMap();
    constructor(color = CYAN) {
        this.color = color;
    }
    /** `span`, the box's x and width when it runs across a list row (v13 trainer's menus) rather than hugging the text. */
    set(t, on, span) {
        if (!t)
            return;
        let box = this.boxes.get(t);
        if (!box) {
            if (!on)
                return;
            box = document.createElementNS(NS, "rect");
            box.setAttribute("fill", this.color);
            t.before(box);
            this.boxes.set(t, box);
        }
        const target = (t.querySelector("tspan") ?? t);
        // Remember inline ink as well as inherited ink. Clearing a text's own cyan would inherit black.
        // A page that redrew the row in its own color keeps that color.
        const black = /^(#000000|rgb\(0, 0, 0\))$/.test(target.style.fill);
        if (on) {
            if (!black)
                this.ink.set(target, target.style.fill ?? "");
            target.style.fill = "#000000";
        }
        else if (black && this.ink.has(target))
            target.style.fill = this.ink.get(target);
        box.style.display = on && t.style.display !== "none" ? "inline" : "none";
        if (!on)
            return;
        const b = t.getBBox();
        const x = span ? { x: span.x, width: span.w } : { x: b.x - 2, width: b.width + 4 };
        for (const [k, v] of Object.entries({ ...x, y: b.y - 1, height: b.height + 2 }))
            box.setAttribute(k, String(v));
        if (t.getAttribute("transform"))
            box.setAttribute("transform", t.getAttribute("transform"));
    }
}
/**
 * GroupElement: `size` rows of the columns `cols` (elements <prefix><col><row>), scrolled to keep the selected row near
 * the middle. `hi` is the column the cursor highlights; with `arrow`, the `Arrow` column marks the selected row.
 */
export class ListView extends ListCursor {
    p;
    cols;
    size;
    hi;
    arrow;
    scroll;
    thumbTravel = 0;
    constructor(p, cols, size, hi, arrow = false, scroll) {
        super();
        this.p = p;
        this.cols = cols;
        this.size = size;
        this.hi = hi;
        this.arrow = arrow;
        this.scroll = scroll;
        if (scroll) {
            const trough = p.el(scroll.trough)?.getBBox();
            const thumb = p.el(scroll.thumb)?.getBBox();
            if (trough && thumb)
                this.thumbTravel = Math.max(0, trough.height - thumb.height);
        }
    }
    /** `cur` holds the selection when a model keeps it (the MFD's pages); by default this list's own. */
    draw(rows, crsr, hl, cur = this) {
        const selected = cur.sel >= 0; // -1 means no active leg. Scroll to the top without pointing at row zero.
        cur.sel = clamp(cur.sel, 0, Math.max(0, rows.length - 1));
        const sel = cur.sel;
        const top = firstRow(sel, rows.length, this.size);
        for (let i = 0; i < this.size; i++) {
            const row = rows[top + i];
            for (const c of this.cols) {
                const name = `${c}${i}`;
                if (c === "Arrow") {
                    this.p.show(name, selected && !!row && top + i === sel);
                    continue;
                }
                this.p.show(name, !!row);
                this.p.text(name, row?.[c] ?? "");
            }
            hl.set(this.p.el(`${this.hi}${i}`), crsr && !!row && top + i === sel);
        }
        if (this.scroll) {
            const many = rows.length > this.size;
            this.p.show(this.scroll.trough, many);
            this.p.show(this.scroll.thumb, many);
            if (many)
                this.p.tf(this.scroll.thumb, { ty: (this.thumbTravel * sel) / (rows.length - 1) });
        }
    }
}
/** An element's bounding box in screen coordinates. */
export function screenBox(screen, e) {
    const b = e.getBBox();
    const m = screen.getCTM().inverse().multiply(e.getCTM());
    const a = new DOMPoint(b.x, b.y).matrixTransform(m);
    const c = new DOMPoint(b.x + b.width, b.y + b.height).matrixTransform(m);
    return new DOMRect(Math.min(a.x, c.x), Math.min(a.y, c.y), Math.abs(c.x - a.x), Math.abs(c.y - a.y));
}
/**
 * DataEntryElement: an identifier typed with the FMS knobs (see IdSpeller), drawn in a page. Elements: <prefix>ID (the
 * value) and ID0..ID<size-1> (the characters while editing).
 */
export class IdEntry extends IdSpeller {
    p;
    name;
    constructor(p, size, name = "ID") {
        super(size);
        this.p = p;
        this.name = name;
    }
    draw(value, crsr, hl) {
        drawIdEntry(this.p, this, value, crsr, hl, this.name);
    }
}
/** Draws speller `e`'s entry as IdEntry does, for a speller a model keeps. */
export function drawIdEntry(p, e, value, crsr, hl, name = "ID") {
    const ed = e.editing;
    // Without an element per character, the whole entry shows in the value element.
    if (!p.el(`${name}${e.size - 1}`)) {
        p.text(name, ed ? e.value : value);
        hl.set(p.el(name), crsr || ed);
        for (let i = 0; i < e.size; i++)
            p.show(`${name}${i}`, false);
        return;
    }
    p.show(name, !ed);
    p.text(name, value);
    hl.set(p.el(name), crsr && !ed);
    for (let i = 0; i < e.size; i++) {
        p.show(`${name}${i}`, ed);
        p.text(`${name}${i}`, ed ? e.value[i] : "");
        hl.set(p.el(`${name}${i}`), ed && i === e.cursor);
    }
}
