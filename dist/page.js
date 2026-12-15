// Write only on change, so a set() with an unchanged state costs no DOM mutation, style recalculation or layout.
// The comparison reads the live DOM, never a cache, so a write from anywhere else can't make it skip a needed update.
export function setAttr(e, name, value) {
    if (e.getAttribute(name) !== value)
        e.setAttribute(name, value);
}
// Inline style reads back normalized: browsers serialize "#00ffff" as "rgb(0, 255, 255)". Compare in both forms.
const rgb = (v) => (/^#[0-9a-f]{6}$/i.test(v) ? `rgb(${parseInt(v.slice(1, 3), 16)}, ${parseInt(v.slice(3, 5), 16)}, ${parseInt(v.slice(5, 7), 16)})` : v);
export function setStyle(e, prop, value) {
    const style = e.style;
    if (style[prop] !== value && style[prop] !== rgb(value))
        style[prop] = value;
}
// Degrees. Chrome draws text under a pure translation on whole pixels, so moving numbers stepped while the lines beside
// them glided. A rotation this small, under a tenth of a pixel across a label, lets the text move as smoothly.
// Not in FG1000 (README "Where it follows the G1000 trainer").
export const TEXT_GLIDE = 0.05;
const NS = "http://www.w3.org/2000/svg";
let clipCount = 0;
export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
export const mod = (a, b) => a - b * Math.floor(a / b); // Nasal math.mod: result has the sign of b
export const pad = (s, n, c = " ") => String(s).padStart(n, c);
// The trainer: north reads 360, never 000.
export const deg3 = (d) => !Number.isFinite(d) ? "---°" : pad(Math.round(mod(d, 360)) % 360 || 360, 3, "0") + "°";
/** `v`, or `shown` while `v` is within `band` degrees of it, so a readout does not flicker (the trainer's heading box, 0.7°). */
export const steady = (shown, v, band) => shown !== null && Math.abs(mod(v - shown + 180, 360) - 180) < band ? shown : v;
export const later = (sec, fn) => {
    const t = setTimeout(fn, sec * 1000);
    return () => clearTimeout(t);
};
export const matrixAttr = (m) => `matrix(${m.a} ${m.b} ${m.c} ${m.d} ${m.e} ${m.f})`;
/** An element's own transform attribute as one matrix, read without layout. */
export function ownMatrix(e) {
    const list = e.transform.baseVal;
    let m = new DOMMatrix();
    for (let i = 0; i < list.numberOfItems; i++)
        m = m.multiply(list.getItem(i).matrix);
    return m;
}
export class Page {
    screen;
    prefix;
    cache = new Map();
    base = new WeakMap();
    centers = new WeakMap();
    /** `screen` is the group holding the 1024 x 768 display; ids are looked up inside it. */
    constructor(screen, prefix) {
        this.screen = screen;
        this.prefix = prefix;
    }
    el(name) {
        if (!this.cache.has(name))
            this.cache.set(name, this.screen.querySelector(`[id="${this.prefix}${name}"]`));
        return this.cache.get(name);
    }
    /** Names `show` keeps hidden whatever it is asked, while set. */
    hidden = new Set();
    show(name, on) {
        on &&= !this.hidden.has(name);
        const e = this.el(name);
        if (e)
            setStyle(e, "display", on ? "inline" : "none");
    }
    text(name, value, color) {
        const e = this.el(name);
        if (!e)
            return;
        const target = e.querySelector("tspan") ?? e;
        if (target.textContent !== value)
            target.textContent = value;
        if (color)
            setStyle(target, "fill", color);
    }
    fill(name, color) {
        const e = this.el(name);
        if (e)
            setStyle(e, "fill", color);
    }
    tf(name, t) {
        const e = this.el(name);
        if (!e)
            return;
        if (!this.base.has(e))
            this.base.set(e, e.getAttribute("transform") ?? "");
        // Translation is in the parent's coordinates, outside the element's own transform (GS-ILS is a rotated square).
        let out = (t.tx || t.ty ? `translate(${t.tx ?? 0} ${t.ty ?? 0}) ` : "") + this.base.get(e);
        if ((t.sy !== undefined && t.sy !== 1) || (t.sx !== undefined && t.sx !== 1))
            out += ` scale(${t.sx ?? 1} ${t.sy ?? 1})`;
        let rot = t.rot ?? 0;
        if (t.glide && Math.abs(rot) < TEXT_GLIDE)
            rot = Math.sign(rot || 1) * TEXT_GLIDE; // keeps the direction it turns
        if (rot) {
            const [cx, cy] = t.center ?? this.center(e);
            out += ` rotate(${rot} ${cx} ${cy})`;
        }
        setAttr(e, "transform", out.trim());
    }
    // FlightGear's default rotation center: bounding box center plus Inkscape's offset (Inkscape's y points up).
    center(e) {
        let c = this.centers.get(e);
        if (!c) {
            const b = e.getBBox();
            c = [b.x + b.width / 2 + Number(e.dataset.tcx ?? 0), b.y + b.height / 2 - Number(e.dataset.tcy ?? 0)];
            if (b.width || b.height)
                this.centers.set(e, c); // a display not laid out yet (hidden) measures empty: ask again later
        }
        return c;
    }
    // Clip an element to a screen rectangle that stays put while the element moves, as FlightGear's clip does.
    clip(name, [top, right, bottom, left]) {
        const e = this.el(name);
        if (!e?.parentNode)
            return;
        const wrap = document.createElementNS(NS, "g");
        e.parentNode.insertBefore(wrap, e);
        wrap.appendChild(e);
        // Map the screen rectangle into the wrapper's coordinates: wrapper CTM⁻¹ × screen CTM.
        const toUser = wrap.getCTM().inverse().multiply(this.screen.getCTM());
        wrap.setAttribute("clip-path", `url(#${clipRect(wrap, left, top, right - left, bottom - top, toUser)})`);
    }
}
/** Adds a clipPath with one rectangle to `parent` and returns its id. */
export function clipRect(parent, x, y, w, h, m) {
    const id = `glass-clip-${++clipCount}`;
    const cp = document.createElementNS(NS, "clipPath");
    cp.id = id;
    cp.setAttribute("clipPathUnits", "userSpaceOnUse");
    const r = cp.appendChild(document.createElementNS(NS, "rect"));
    for (const [k, v] of Object.entries({ x, y, width: w, height: h }))
        r.setAttribute(k, String(v));
    if (m)
        r.setAttribute("transform", matrixAttr(m));
    parent.appendChild(cp);
    return id;
}
