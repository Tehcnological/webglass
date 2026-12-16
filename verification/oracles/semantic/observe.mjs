// Semantic observation: what a pilot can see on a rendered display, taken from the browser's own rendering.
// Runs in the page. Knows nothing about how the display was built: it reads every SVG text element and every
// filled or stroked shape, and keeps only what is actually painted where a pilot can see it.
//
// An item is legible only if all of these hold:
//   - no ancestor has display:none, visibility:hidden or opacity 0, and its fill is painted;
//   - it has an area and lies inside the display's visible viewport;
//   - a hit test at its center finds the item itself on top (so clipping, masks and anything drawn over it count);
//   - its color contrasts with whatever is painted under it (text drawn in the background color is not legible).
// Nothing here reads ids, classes, data attributes or any state of the code under test.

const SVGNS = "http://www.w3.org/2000/svg";

export function rgb(c) {
  const m = /rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?\)/.exec(c || "");
  if (!m || (m[4] !== undefined && +m[4] === 0)) return null;
  return [+m[1], +m[2], +m[3]];
}

// WCAG relative luminance and contrast ratio.
const lum = c => {
  const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]);
};
export const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

// Within one observation, an element's own style is read once (CACHE is set by withHitTesting).
let CACHE = null;
function ownShown(n) {
  if (CACHE?.has(n)) return CACHE.get(n);
  const s = getComputedStyle(n);
  const v = !(s.display === "none" || s.visibility === "hidden" || s.visibility === "collapse" || parseFloat(s.opacity) === 0);
  CACHE?.set(n, v);
  return v;
}
function styleShown(el) {
  for (let n = el; n && n.nodeType === 1; n = n.parentNode) if (!ownShown(n)) return false;
  return true;
}

// The painted color of an element: its fill, or for a shape with no fill, its stroke.
function paint(el) {
  const s = getComputedStyle(el);
  const fill = s.fill && s.fill !== "none" && parseFloat(s.fillOpacity) !== 0 ? rgb(s.fill) : null;
  const stroke = s.stroke && s.stroke !== "none" && parseFloat(s.strokeOpacity) !== 0 && parseFloat(s.strokeWidth) > 0 ? rgb(s.stroke) : null;
  return { fill, stroke };
}

const within = (r, v) => r.right > v.left + 0.5 && r.left < v.right - 0.5 && r.bottom > v.top + 0.5 && r.top < v.bottom - 0.5;

// Background under a point: the first painted non-text shape below `el` in the hit-test stack, else the page.
function background(x, y, el, fallback) {
  for (const n of document.elementsFromPoint(x, y)) {
    if (n === el || el.contains(n) || n.contains(el)) continue;
    if (!(n instanceof SVGGeometryElement)) {
      if (n instanceof SVGElement) continue;
      const bg = rgb(getComputedStyle(n).backgroundColor);
      if (bg) return bg;
      continue;
    }
    const { fill } = paint(n);
    if (fill) return fill;
  }
  return fallback;
}

// Hit test: is `el` (or a descendant) the topmost painted thing at (x, y)? Elements in the stack above it that paint
// nothing (no fill or stroke, zero opacity, hidden) do not hide it; anything painted above it does.
function covers(n) {
  if (n instanceof SVGImageElement) return styleShown(n);
  if (n instanceof SVGGeometryElement || n instanceof SVGTextContentElement) { const { fill, stroke } = paint(n); return !!(fill || stroke) && styleShown(n); }
  if (n instanceof SVGElement) return false; // containers paint nothing themselves
  return !!rgb(getComputedStyle(n).backgroundColor) && styleShown(n);
}
function onTop(x, y, el) {
  const top = document.elementFromPoint(x, y);
  if (top && (top === el || el.contains(top))) return true;
  for (const n of document.elementsFromPoint(x, y)) {
    if (n === el || el.contains(n)) return true;
    if (n.contains(el)) continue;
    if (covers(n)) return false;
  }
  return false;
}

// Pointer-events off on any element would hide it from hit testing without hiding it from a pilot, so they are
// forced on for the duration of an observation. Paint does not depend on pointer-events.
function withHitTesting(fn) {
  const st = document.createElement("style");
  st.textContent = "svg, svg * { pointer-events: auto !important; }";
  document.head.append(st);
  CACHE = new Map();
  try { return fn(); } finally { st.remove(); CACHE = null; }
}

function rotation(el) {
  const m = el.getScreenCTM();
  return m ? Math.atan2(m.b, m.a) * 180 / Math.PI : 0;
}

// Text runs: a text element, or, when any of its tspans is placed on its own (x, y, dx or dy), each of its tspans.
// Returns [element, string, rect?].
function runs(svg) {
  const out = [];
  for (const t of svg.querySelectorAll("text")) {
    const spans = [...t.children].filter(c => c.localName === "tspan");
    const placed = spans.some(c => c.hasAttribute("x") || c.hasAttribute("y") || c.hasAttribute("dx") || c.hasAttribute("dy"));
    if (placed) {
      for (const s of spans) out.push([s, s.textContent]);
      // Text written directly in the element beside its tspans is a run too, measured with a Range.
      for (const n of t.childNodes) if (n.nodeType === 3 && n.textContent.trim()) { const g = document.createRange(); g.selectNodeContents(n); out.push([t, n.textContent, g.getBoundingClientRect()]); }
    } else out.push([t, t.textContent]);
  }
  return out;
}

// Observe every text run of a display. `root` is the display's root <svg> (or any element containing it).
// `pageColor` is the color behind the display, black by default.
export function observeTexts(root, { pageColor = [0, 0, 0], minContrast = 2 } = {}) {
  const svg = root.localName === "svg" ? root : root.querySelector("svg");
  const view = svg.getBoundingClientRect();
  return withHitTesting(() => runs(svg).map(([el, raw, rect]) => {
    const text = raw.replace(/\s+/g, " ").trim();
    const r = rect ?? el.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    const { fill } = paint(el);
    const color = fill ?? paint(el).stroke;
    const item = { text, x: r.left - view.left, y: r.top - view.top, w: r.width, h: r.height, cx: cx - view.left, cy: cy - view.top, color, rotate: rotation(el), el };
    item.shown = !!text && styleShown(el) && !!color && r.width > 0 && r.height > 0 && within(r, view);
    // Hit-test a grid of points across the run: it is legible if at least 40% of them show it on top. A line or a
    // pointer drawn across a label leaves it readable; a box over most of it does not.
    let hit = false;
    // Fast path: the middle and both thirds of the center line all show it.
    if (item.shown && [0.5, 0.25, 0.75].every(f => onTop(r.left + r.width * f, cy, el))) hit = true;
    else if (item.shown) {
      const pts = [];
      for (const fy of [0.5, 0.3, 0.7]) for (const fx of [0.5, 0.1, 0.9, 0.3, 0.7, 0.2, 0.8]) pts.push([fx, fy]);
      const need = Math.ceil(pts.length * 0.4);
      let on = 0, off = 0;
      for (const [fx, fy] of pts) {
        if (onTop(r.left + r.width * fx, r.top + r.height * fy, el)) on++; else off++;
        if (on >= need) { hit = true; break; }
        if (off > pts.length - need) break;
      }
    }
    // The background is only needed for legible candidates, where it decides contrast and highlighting.
    const bg = item.shown && hit ? background(cx, cy, el, pageColor) : pageColor;
    item.background = bg;
    item.legible = item.shown && hit && contrast(color, bg) >= minContrast;
    return item;
  })).filter(i => i.text);
}

// Observe painted shapes (for geometry: pointers, bars, boxes). Each with its screen box, colors and legibility.
export function observeShapes(root, { pageColor = [0, 0, 0] } = {}) {
  const svg = root.localName === "svg" ? root : root.querySelector("svg");
  const view = svg.getBoundingClientRect();
  return withHitTesting(() => [...svg.querySelectorAll("*")].filter(e => e instanceof SVGGeometryElement).map(el => {
    const r = el.getBoundingClientRect();
    const { fill, stroke } = paint(el);
    const item = { el, x: r.left - view.left, y: r.top - view.top, w: r.width, h: r.height, cx: r.left + r.width / 2 - view.left, cy: r.top + r.height / 2 - view.top, fill, stroke, rotate: rotation(el) };
    item.shown = styleShown(el) && !!(fill || stroke) && (r.width > 0 || r.height > 0) && within(r, view);
    item.legible = item.shown;
    return item;
  }));
}

// What a pilot reads: the legible text runs, without element handles, sorted top to bottom then left to right.
export function legibleTexts(root, opts) {
  return observeTexts(root, opts).filter(i => i.legible).map(({ el, ...i }) => i).sort((a, b) => a.cy - b.cy || a.x - b.x);
}

export { SVGNS };

// Points along a painted shape's outline, in the display's screen coordinates (relative to the root svg), sampled
// evenly along its length. For geometry the bounding box cannot give: which way an arrow points, how many lines.
export function pathPoints(root, el, n = 64) {
  const svg = root.localName === "svg" ? root : root.querySelector("svg");
  const view = svg.getBoundingClientRect();
  if (typeof el.getTotalLength !== "function") return [];
  const len = el.getTotalLength(), m = el.getScreenCTM();
  if (!m || !(len > 0)) return [];
  const out = [];
  for (let i = 0; i <= n; i++) {
    const p = el.getPointAtLength(len * i / n), q = new DOMPoint(p.x, p.y).matrixTransform(m);
    out.push({ x: q.x - view.left, y: q.y - view.top });
  }
  return out;
}
