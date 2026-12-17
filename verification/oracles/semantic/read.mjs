// Reading displayed information out of observed text runs (observe.mjs): layout by geometry and parsing of the
// formats the Garmin guides show. Pure functions on { text, x, y, w, h, cx, cy, color } items; no DOM.
//
// Layout is found the way a pilot finds it: a row is the runs level with an anchor, a box's contents are the runs
// under its label. Nothing depends on element order, nesting or ids, so redrawing the same picture another way
// (persistent nodes, selective updates, one text per row or per cell) reads the same.

export const level = (a, b) => Math.abs(a.cy - b.cy) <= Math.max(a.h, b.h) * 0.45;

// Runs level with `anchor` and to its right (the anchor excluded), left to right.
// `right`, when given, is the right edge of the frame the row is drawn in: runs past it belong to something else.
export function rowRight(items, anchor, right = Infinity) {
  return items.filter(i => i !== anchor && level(i, anchor) && i.x >= anchor.x + anchor.w * 0.5 && i.x + i.w <= right + 1).sort((a, b) => a.x - b.x);
}

// The frame a list, box or window is drawn in: the smallest stroked shape around every item, at least six text
// heights wide (so a cursor box around one entry is not taken for it). Null when none is drawn.
export function frameAround(shapes, items) {
  if (!items.length) return null;
  const l = Math.min(...items.map(i => i.x)), t = Math.min(...items.map(i => i.y));
  const r = Math.max(...items.map(i => i.x + i.w)), b = Math.max(...items.map(i => i.y + i.h)), h = Math.max(...items.map(i => i.h));
  return shapes.filter(s => s.shown && s.stroke && s.w >= h * 6 && s.x <= l + 0.5 && s.y <= t + 0.5 && s.x + s.w >= r - 0.5 && s.y + s.h >= b - 0.5)
    .sort((p, q) => p.w * p.h - q.w * q.h)[0] ?? null;
}

// Runs level with `anchor` on either side (the anchor included), left to right.
export function row(items, anchor) {
  return items.filter(i => level(i, anchor)).sort((a, b) => a.x - b.x);
}

// Runs whose text matches exactly, top to bottom.
export const named = (items, text) => items.filter(i => i.text === text).sort((a, b) => a.cy - b.cy || a.x - b.x);
export const first = (items, text) => named(items, text)[0];

// Group runs into rows by their vertical centers.
export function rows(items) {
  const sorted = [...items].sort((a, b) => a.cy - b.cy);
  const out = [];
  for (const i of sorted) {
    const r = out.find(r => level(r[0], i));
    if (r) r.push(i); else out.push([i]);
  }
  return out.map(r => r.sort((a, b) => a.x - b.x));
}

// The runs inside a rectangle (screen units of the display), by center.
export const inBox = (items, b) => items.filter(i => i.cx >= b.x && i.cx <= b.x + b.w && i.cy >= b.y && i.cy <= b.y + b.h);

// ---- Formats (each parser returns null when the text is not in that format) ----

// Bearing or course: "080°". Garmin shows three digits (Nav III Figure 5-37); `padded` records whether it does.
export function degrees(s) {
  const m = /^(\d{1,3})°$/.exec(s);
  return m ? { value: +m[1], padded: m[1].length === 3 } : null;
}

// Distance in nautical miles: "4.1NM", "123NM" (unit case-insensitive; the guides print small capitals).
export function nm(s) {
  const m = /^(\d+(?:\.\d+)?)\s*NM$/i.exec(s);
  return m ? { value: +m[1], decimals: (m[1].split(".")[1] || "").length } : null;
}

// Altitude or length in feet: "772FT".
export function feet(s) {
  const m = /^(-?\d+)\s*FT$/i.exec(s.replace(/,/g, ""));
  return m ? { value: +m[1] } : null;
}

// Latitude or longitude: "N 33°33.00'", "W112°12.00'" -> signed decimal degrees.
export function latlon(s) {
  const m = /^([NSEW])\s*(\d{1,3})°\s*(\d{1,2}(?:\.\d+)?)'$/.exec(s);
  if (!m) return null;
  const v = +m[2] + +m[3] / 60;
  return { value: m[1] === "S" || m[1] === "W" ? -v : v, axis: m[1] === "N" || m[1] === "S" ? "lat" : "lon" };
}

// Radio frequency: "113.90", "118.400", "338".
export function freq(s) {
  const m = /^(\d{3,4})(?:\.(\d{1,3}))?$/.exec(s);
  return m ? { value: +s, text: s } : null;
}

// Time: "01:23" or "1:23:45".
export function clock(s) {
  const m = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(s);
  return m ? { h: +m[1], m: +m[2], s: m[3] === undefined ? null : +m[3] } : null;
}

// Color classes a pilot names. Thresholds are wide: they tell white from cyan from magenta, not shades.
export function colorName(c) {
  if (!c) return "none";
  const [r, g, b] = c;
  if (r > 200 && g > 200 && b > 200) return "white";
  if (r < 170 && g > 180 && b > 180) return "cyan";
  if (r > 180 && g < 110 && b > 180) return "magenta";
  if (r < 110 && g > 160 && b < 110) return "green";
  if (r > 200 && g > 150 && b < 110) return "yellow";
  if (r > 200 && g < 100 && b < 100) return "red";
  if (Math.max(r, g, b) - Math.min(r, g, b) < 30) return r < 60 ? "black" : "gray";
  return "other";
}

// Highlighted (cursor) text: drawn over a light fill (inverse video: cyan, white or another bright color behind it).
export function highlighted(item) {
  const b = item.background;
  return !!b && Math.max(...b) > 150 && colorName(b) !== "gray";
}

// A field's box: the smallest stroked or filled rectangle around a run (shapes from observeShapes). A run's box from
// the browser includes the font's side bearings, so the rectangle need only hold the run's center and most of its
// width and height.
export function boxAround(shapes, item, color) {
  return shapes.filter(s => s.shown && s.w >= item.w * 0.8 && s.h >= item.h * 0.6 && s.h < item.h * 3.5 && s.x <= item.cx && s.x + s.w >= item.cx && s.y <= item.cy && s.y + s.h >= item.cy)
    .filter(s => !color || colorName(s.stroke) === color || colorName(s.fill) === color)
    .sort((a, b) => a.w * a.h - b.w * b.h)[0] ?? null;
}
