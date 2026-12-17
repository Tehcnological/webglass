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
const alphaOf = c => { const m = /rgba\([^)]*,\s*([\d.]+)\)/.exec(c || ""); return m ? +m[1] : 1; };

// WCAG relative luminance and contrast ratio.
const lum = c => {
  const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]);
};
export const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const blend = (top, under, a) => top.map((v, i) => v * a + under[i] * (1 - a));

// Effective opacity thresholds: a run fainter than SEEN is not legible; something drawn over it blocks it only when
// at least BLOCKS opaque, and otherwise tints it (both colors are blended through it for contrast).
const SEEN = 0.5, BLOCKS = 0.6, MIN_GLYPH_PX = 5;

// Within one observation, an element's style is read once (CACHE is set by withHitTesting).
let CACHE = null;
function style(n) {
  if (CACHE?.has(n)) return CACHE.get(n);
  const s = getComputedStyle(n);
  const v = { hidden: s.display === "none" || s.visibility === "hidden" || s.visibility === "collapse", display: s.display === "none", opacity: parseFloat(s.opacity), masked: !!s.mask && s.mask !== "none" || !!s.maskImage && s.maskImage !== "none" };
  CACHE?.set(n, v);
  return v;
}
// display:none and opacity 0 anywhere on the way up hide an element; visibility is inherited and a child may set it
// back to visible, so only the element's own computed visibility counts.
function styleShown(el) {
  if (style(el).hidden) return false;
  for (let n = el; n && n.nodeType === 1; n = n.parentNode) { const v = style(n); if (v.display || v.opacity === 0) return false; }
  return true;
}
// The product of the opacities of an element and its ancestors, and whether a mask applies anywhere on the way.
function chain(el) {
  let a = 1, masked = false;
  for (let n = el; n && n.nodeType === 1; n = n.parentNode) { const v = style(n); a *= Number.isFinite(v.opacity) ? v.opacity : 1; masked ||= v.masked; }
  return { alpha: a, masked };
}

// A paint server (gradient) by reference: its stops' average color and least opacity. Patterns: unknown color.
function server(ref) {
  const id = /url\(["']?#([^"')]+)/.exec(ref || "")?.[1];
  const g = id && document.getElementById(id);
  if (!g) return null;
  let stops = [...g.querySelectorAll("stop")];
  for (let h = g; !stops.length && h; ) { const href = h.getAttribute("href") ?? h.getAttribute("xlink:href"); h = href && document.getElementById(href.slice(1)); stops = h ? [...h.querySelectorAll("stop")] : []; }
  if (!stops.length) return { color: null, alpha: 1 };
  const cs = stops.map(x => { const st = getComputedStyle(x); return { c: rgb(st.stopColor), a: parseFloat(st.stopOpacity) * alphaOf(st.stopColor) }; }).filter(x => x.c);
  if (!cs.length) return { color: null, alpha: 0 };
  return { color: cs.reduce((s, x) => s.map((v, i) => v + x.c[i] / cs.length), [0, 0, 0]), alpha: Math.min(...cs.map(x => x.a)) };
}

// The painted fill and stroke of an element: color (null when unknown, as for a pattern) and effective opacity.
function paintOf(el) {
  const s = getComputedStyle(el), base = chain(el).alpha;
  const part = (v, op) => {
    if (!v || v === "none") return null;
    const o = parseFloat(op);
    if (v.startsWith("url(")) { const g = server(v); return g ? { color: g.color, alpha: base * o * g.alpha } : null; }
    const c = rgb(v);
    return c ? { color: c, alpha: base * o * alphaOf(v) } : null;
  };
  const fill = el.localName === "line" ? null : part(s.fill, s.fillOpacity); // a line has no interior to fill
  const stroke = parseFloat(s.strokeWidth) > 0 ? part(s.stroke, s.strokeOpacity) : null;
  return { fill: fill && fill.alpha > 0 ? fill : null, stroke: stroke && stroke.alpha > 0 ? stroke : null };
}
// The painted color of an element (for contracts): its fill, or for a shape with no fill, its stroke; null if unknown.
function paint(el) {
  const { fill, stroke } = paintOf(el);
  return { fill: fill?.color ?? null, stroke: stroke?.color ?? null };
}

const within = (r, v) => r.right > v.left + 0.5 && r.left < v.right - 0.5 && r.bottom > v.top + 0.5 && r.top < v.bottom - 0.5;
const isImage = n => n instanceof SVGImageElement || n instanceof HTMLImageElement || n instanceof HTMLCanvasElement || n instanceof HTMLVideoElement;

// What an element in the stack does to what is under it: { blocks } or { tint: [color, alpha] } or nothing.
function layer(n, x, y) {
  if (!styleShown(n)) return null;
  if (isImage(n)) return chain(n).alpha >= BLOCKS ? { blocks: true, color: null } : null;
  if (n instanceof SVGGeometryElement || n instanceof SVGTextContentElement) {
    let { fill, stroke } = paintOf(n);
    // A filled shape hit where its fill is not (a tick drawn as a path with a fill, hit on its stroke) paints only its
    // stroke there.
    if (fill && x !== undefined && n instanceof SVGGeometryElement && !inFill(n, x, y)) fill = null;
    const p = fill ?? stroke;
    if (!p) return null;
    // A thin stroke with no fill (a line, a tick, a pointer drawn across a label) does not hide what is under it.
    if (!fill) { const m = n.getScreenCTM(); if (parseFloat(getComputedStyle(n).strokeWidth) * Math.hypot(m?.a ?? 1, m?.b ?? 0) < 3) return null; }
    return p.alpha >= BLOCKS ? { blocks: true, color: p.color } : { tint: [p.color, p.alpha] };
  }
  if (n instanceof SVGElement) return null; // containers paint nothing themselves
  const bg = getComputedStyle(n).backgroundColor, c = rgb(bg);
  if (!c) return null;
  const a = chain(n).alpha * alphaOf(bg);
  return a >= BLOCKS ? { blocks: true, color: c } : { tint: [c, a] };
}

// Whether the client point (x, y) lies in the shape's fill (in its own space); true when that cannot be told.
function inFill(n, x, y) {
  try {
    const m = n.getScreenCTM()?.inverse();
    if (!m || typeof n.isPointInFill !== "function") return true;
    return n.isPointInFill(new DOMPoint(x, y).matrixTransform(m));
  } catch { return true; }
}

// Hit test at (x, y): is `el` (or a descendant) on top of everything that blocks? Returns null if blocked, else the
// translucent layers drawn over it (top first).
function onTop(x, y, el, textBlocks = true) {
  const top = document.elementFromPoint(x, y);
  if (top && (top === el || el.contains(top))) return [];
  const tints = [];
  for (const n of document.elementsFromPoint(x, y)) {
    if (n === el || el.contains(n)) return tints;
    if (n.contains(el)) continue;
    // A text's hit box is its whole glyph cell, mostly empty: text drawn over a shape does not hide the shape.
    if (!textBlocks && n instanceof SVGTextContentElement) continue;
    // Within one svg, paint follows document order: something drawn before `el` is under it and cannot cover it.
    if (!textBlocks && n.ownerSVGElement && n.ownerSVGElement === el.ownerSVGElement && (n.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING)) continue;
    const l = layer(n, x, y);
    if (l?.blocks) return null;
    if (l?.tint) tints.push(l.tint);
  }
  // A shape missing from the stack is either clipped there or missed by the engine's hit testing (WebKit skips some
  // small shapes): nothing drawn after it covers the point, so it shows unless a clip path excludes the point.
  return !textBlocks && insideClips(el, x, y) ? tints : null;
}

// Whether (x, y) lies inside every clip path on `el` and its ancestors (shapes of a clipPath, in their own space).
function insideClips(el, x, y) {
  for (let n = el; n && n.nodeType === 1 && n.localName !== "foreignObject"; n = n.parentNode) {
    const ref = getComputedStyle(n).clipPath, id = /url\(["']?#([^"')]+)/.exec(ref || "")?.[1];
    if (!id) continue;
    const cp = document.getElementById(id);
    const shapes = cp ? [...cp.querySelectorAll("*")].filter(c => c instanceof SVGGeometryElement) : [];
    const inside = shapes.some(c => { const m = c.getScreenCTM(); if (!m) return false; try { return c.isPointInFill(new DOMPoint(x, y).matrixTransform(m.inverse())); } catch { return false; } });
    if (!inside) return false;
  }
  return true;
}

// The color under `el` at (x, y): the layers below it composited bottom up over the page color; null when a layer
// of unknown color (an image or a pattern) is in the way.
function background(x, y, el, page) {
  const below = [];
  let seen = false;
  for (const n of document.elementsFromPoint(x, y)) {
    if (n === el || el.contains(n)) { seen = true; continue; }
    if (!seen || n.contains(el)) continue;
    const l = layer(n, x, y);
    if (!l) continue;
    if (l.blocks) { if (!l.color) return null; below.push([l.color, 1]); break; }
    if (!l.tint[0]) return null;
    below.push(l.tint);
  }
  return below.reverse().reduce((under, [c, a]) => blend(c, under, a), page);
}

// Pointer-events off on any element would hide it from hit testing without hiding it from a pilot, so they are
// forced on for the duration of an observation. Paint does not depend on pointer-events.
function withHitTesting(fn) {
  if (CACHE) return fn();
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
const mirrored = el => { const m = el.getScreenCTM(); return !!m && m.a * m.d - m.b * m.c < 0; };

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
  unreadable(svg);
  return withHitTesting(() => {
    const items = runs(svg).map(([el, raw, rect]) => {
      const text = raw.replace(/\s+/g, " ").trim();
      const r = rect ?? el.getBoundingClientRect();
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      const p = paintOf(el), face = p.fill ?? p.stroke;
      const item = { text, x: r.left - view.left, y: r.top - view.top, w: r.width, h: r.height, cx: cx - view.left, cy: cy - view.top, color: face?.color ?? null, rotate: rotation(el), el };
      const { masked } = chain(el);
      // A stroke-only run needs a stroke a pilot can see.
      const strokeOk = p.fill || (p.stroke && parseFloat(getComputedStyle(el).strokeWidth) * Math.hypot(el.getScreenCTM()?.a ?? 1, el.getScreenCTM()?.b ?? 0) >= 0.6);
      item.shown = !!text && styleShown(el) && !!face && face.alpha >= SEEN && strokeOk && !masked && !mirrored(el) && r.width > 0 && r.height > 0 && within(r, view);
      if (!item.shown) { item.legible = false; item.why = "not shown (style, alpha, stroke, mask, mirrored or off screen)"; return item; }
      // Each glyph: on screen, at least MIN_GLYPH_PX tall, on top at its center, in reading order and not piled on its
      // neighbor. A run with any glyph hidden reads as something else, so it is not legible.
      let tints = null, ok = true;
      const glyphs = rect ? null : glyphBoxes(el);
      if (glyphs) {
        const dir = [Math.cos(item.rotate * Math.PI / 180), Math.sin(item.rotate * Math.PI / 180)];
        let last = -Infinity, lastBox = null;
        for (const g of glyphs) {
          if (g.blank) continue;
          // A ligature (ff, fi) gives its characters one shared box, or a zero-width box after the first: one glyph.
          if (lastBox && (g.w < 0.5 || (Math.abs(g.x - lastBox.x) < 0.5 && Math.abs(g.w - lastBox.w) < 0.5))) continue;
          if (g.h < MIN_GLYPH_PX || !within({ left: g.x, right: g.x + g.w, top: g.y, bottom: g.y + g.h }, view)) { ok = false; item.why = `glyph too small or off screen (${g.h.toFixed(1)} px)`; break; }
          const t = onTop(g.x + g.w / 2, g.y + g.h / 2, el);
          if (!t) { ok = false; item.why = "a glyph is covered"; break; }
          tints = tints && tints.length >= t.length ? tints : t;
          const along = (g.x + g.w / 2) * dir[0] + (g.y + g.h / 2) * dir[1];
          if (along < last - 0.5) { ok = false; item.why = "glyphs out of reading order"; break; }
          if (lastBox && overlap(g, lastBox) > 0.8) { ok = false; item.why = "glyphs piled on each other"; break; } // glyph extents overlap a little in tight fonts; piled glyphs overlap almost wholly
          last = along; lastBox = g;
        }
        // Glyphs advancing a small fraction of their height are drawn on top of one another (negative letter-spacing).
        const ink = glyphs.filter((g, i) => !g.blank && g.w >= 0.5 && !(i && Math.abs(g.x - glyphs[i - 1].x) < 0.5 && Math.abs(g.w - glyphs[i - 1].w) < 0.5));
        if (ok && ink.length > 1 && ink.reduce((a, g) => a + g.w, 0) / ink.length < 0.12 * ink.reduce((a, g) => a + g.h, 0) / ink.length) { ok = false; item.why = "glyphs piled on each other"; }
      } else {
        // A run measured with a Range (text beside placed tspans): a grid of points, nearly all on top.
        const pts = [];
        for (const fy of [0.5, 0.3, 0.7]) for (const fx of [0.5, 0.1, 0.9, 0.3, 0.7, 0.2, 0.8]) pts.push([fx, fy]);
        let on = 0;
        for (const [fx, fy] of pts) { const t = onTop(r.left + r.width * fx, r.top + r.height * fy, el); if (t) { on++; tints ??= t; } }
        ok = on >= pts.length * 0.9 && r.height >= MIN_GLYPH_PX;
      }
      if (!ok) { item.legible = false; item.background = pageColor; return item; }
      // Contrast: the run's color over what is under it, both seen through any translucent layer drawn over it.
      let bg = background(cx, cy, el, pageColor);
      if (!bg) { item.legible = false; item.background = null; item.why = "over an image or pattern"; return item; }
      let fg = blend(face.color, bg, Math.min(1, face.alpha));
      for (const [c, a] of [...(tints ?? [])].reverse()) { if (!c) { item.legible = false; return item; } fg = blend(c, fg, a); bg = blend(c, bg, a); }
      item.background = bg;
      item.legible = contrast(fg, bg) >= minContrast;
      // Low contrast at the center may be a small shape of the run's own color under it (an arrowhead under a label):
      // the run is legible when at least 70% of its glyphs stand out from what is under each of them.
      if (!item.legible && glyphs) {
        const ink = glyphs.filter(g => !g.blank && g.w >= 0.5);
        const good = ink.filter(g => { const b = background(g.x + g.w / 2, g.y + g.h / 2, el, pageColor); return b && contrast(blend(face.color, b, Math.min(1, face.alpha)), b) >= minContrast; }).length;
        if (!(tints ?? []).length && ink.length >= 2 && good >= ink.length * 0.7) item.legible = true;
      }
      if (!item.legible) item.why = `contrast ${contrast(fg, bg).toFixed(2)}`;
      return item;
    }).filter(i => i.text);
    // Two runs drawn over each other: a pilot reads neither.
    const live = items.filter(i => i.legible);
    // A run's box from the browser is the whole font height, so stacked rows' boxes touch: compare their middle halves.
    const core = i => ({ x: i.x, w: i.w, y: i.y + i.h * 0.25, h: i.h * 0.5 });
    for (const a of live) for (const b of live) if (a !== b && a.text !== b.text && overlap(core(a), core(b)) > 0.3) { a.legible = false; b.legible = false; a.why = `drawn over "${b.text}"`; b.why = `drawn over "${a.text}"`; }
    return items;
  });
}

// Text drawn where this extractor cannot read it (through <use>, as HTML in a foreignObject, or on a canvas over the
// display) would make "this value is gone" checks pass wrongly, so finding any fails the observation loudly.
function unreadable(svg) {
  const viaUse = [...svg.querySelectorAll("use")].some(u => { const h = u.getAttribute("href") ?? u.getAttribute("xlink:href"); const t = h && h.startsWith("#") && svg.ownerDocument.getElementById(h.slice(1)); return t && (t.localName === "text" || t.querySelector?.("text")); });
  const fo = [...svg.querySelectorAll("foreignObject")].some(f => f.textContent.trim());
  const v = svg.getBoundingClientRect();
  const canvas = [...document.querySelectorAll("canvas")].some(c => { const r = c.getBoundingClientRect(); return styleShown(c) && within(r, v); });
  if (viaUse || fo || canvas) throw new Error(`semantic observation: text the extractor cannot read is on the display (${[viaUse && "<use> of text", fo && "foreignObject text", canvas && "a canvas over it"].filter(Boolean).join(", ")})`);
}

// Screen boxes of a text element's glyphs (getExtentOfChar mapped through the screen CTM), relative to the page.
function glyphBoxes(el) {
  if (typeof el.getNumberOfChars !== "function") return null;
  const n = el.getNumberOfChars(), m = el.getScreenCTM(), txt = el.textContent;
  if (!m || !n) return null;
  const out = [];
  for (let i = 0; i < n; i++) {
    let e;
    try { e = el.getExtentOfChar(i); } catch { return null; }
    const pts = [[e.x, e.y], [e.x + e.width, e.y], [e.x, e.y + e.height], [e.x + e.width, e.y + e.height]].map(([x, y]) => new DOMPoint(x, y).matrixTransform(m));
    const xs = pts.map(p => p.x), ys = pts.map(p => p.y);
    const x = Math.min(...xs), y = Math.min(...ys);
    out.push({ x, y, w: Math.max(...xs) - x, h: Math.hypot(pts[2].x - pts[0].x, pts[2].y - pts[0].y), blank: /\s/.test(txt[i] ?? "") });
  }
  return out;
}
const overlap = (a, b) => {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return w > 0 && h > 0 ? (w * h) / Math.min(a.w * a.h, b.w * b.h) : 0;
};

// Observe painted shapes (for geometry: pointers, bars, boxes): screen box, colors, and `legible`, computed when first
// read (hit testing every shape of a display is costly; contracts read it for the few shapes they select): effective
// opacity at least SEEN, no mask, and most sample points (inside the fill, or along the outline for a stroke) on top.
export function observeShapes(root, { pageColor = [0, 0, 0] } = {}) {
  const svg = root.localName === "svg" ? root : root.querySelector("svg");
  const view = svg.getBoundingClientRect();
  return withHitTesting(() => [...svg.querySelectorAll("*")].filter(e => e instanceof SVGGeometryElement).map(el => {
    const r = el.getBoundingClientRect();
    const { fill, stroke } = paint(el);
    const item = { el, x: r.left - view.left, y: r.top - view.top, w: r.width, h: r.height, cx: r.left + r.width / 2 - view.left, cy: r.top + r.height / 2 - view.top, fill, stroke, rotate: rotation(el) };
    item.shown = styleShown(el) && !!(fill || stroke) && (r.width > 0 || r.height > 0) && within(r, view);
    let legible;
    Object.defineProperty(item, "legible", { enumerable: true, get: () => (legible ??= item.shown && withHitTesting(() => shapeVisible(svg, el, r))) });
    return item;
  }));
}
function shapeVisible(svg, el, r) {
  const p = paintOf(el), face = p.fill ?? p.stroke;
  if (!face || face.alpha < SEEN || chain(el).masked) return false;
  const m = el.getScreenCTM();
  let inv = null;
  try { inv = m?.inverse(); } catch { return false; } // a degenerate transform (scale 0) shows nothing
  let pts = [];
  if (p.fill && inv && typeof el.isPointInFill === "function") {
    for (let i = 1; i < 6; i++) for (let j = 1; j < 6; j++) {
      const sx = r.left + r.width * i / 6, sy = r.top + r.height * j / 6, q = new DOMPoint(sx, sy).matrixTransform(inv);
      if (el.isPointInFill(q)) pts.push([sx, sy]);
    }
  }
  if (pts.length < 3) { const v = svg.getBoundingClientRect(); pts = pathPoints(svg, el, 16).map(q => [q.x + v.left, q.y + v.top]); }
  if (!pts.length) return false;
  // A thin stroke's sample point may fall a pixel off what an engine hit tests (WebKit): try its neighbors too.
  const near = p.fill && pts.length >= 3 ? [[0, 0]] : [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]];
  const on = pts.filter(([x, y]) => near.some(([dx, dy]) => onTop(x + dx, y + dy, el, false))).length;
  return on >= pts.length * 0.6;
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
