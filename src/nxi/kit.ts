// Drawing pieces for the G1000 NXi skin: colors, gradients, string helpers and the chrome (bars, softkeys, popups,
// windows, map symbols). Drawn from the Garmin G1000 NXi Pilot's Guide (190-03296-00); this package's own art, not
// Garmin's. Everything is SVG markup as strings on the 1024 x 768 screen. DOM-free, so the tests can run it.

export const W = 1024, H = 768;
export const WHITE = "#ffffff", CYAN = "#00ffff", MAG = "#ff00ff", GREEN = "#00ff00", YELLOW = "#ffff00", RED = "#ff0000", DK_YELLOW = "#a09000";
export const LGRAY = "#b0b0b0", NEAR_WHITE = "#f0f0f0", FRAME_GRAY = "#909090", LINE_GRAY = "#808080", PANEL_GRAY = "#303030", DIS_GRAY = "#404040";
/** The MFD's own grays: labels, unusable options, window fill, value white, window border, button and rule edge; amber. */
export const TITLE_GRAY = "#b7b7b7", OFF_GRAY = "#464646", MFD_PANEL = "#323232", VAL_WHITE = "#f5f5f5", WIN_GRAY = "#969696", EDGE_GRAY = "#989fae", AMBER = "#ffdc24";

type N = number | string;

/** Escape XML/HTML special characters (`&`, `<`, `>`, `"`, `'`) for safe SVG text and attribute interpolation. */
export const esc = (s: N) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const RAW_SVG = Symbol("nxi-raw-svg");
/** Trusted internal SVG text markup (e.g. `<tspan>` runs produced by `blanks()`). Plain strings are always escaped. */
export interface RawText { readonly [RAW_SVG]: string; toString(): string }
export type TextContent = N | RawText;
/** Explicit opt-in wrapper for trusted internal SVG `<tspan>` markup. Never pass untrusted input. */
export const rawText = (svg: string): RawText => ({ [RAW_SVG]: svg, toString: () => svg });
const isRaw = (s: TextContent): s is RawText => typeof s === "object" && s !== null && RAW_SVG in s;
const escText = (s: TextContent) => (isRaw(s) ? s[RAW_SVG] : esc(s));

const SAFE_COLOR = /^(?:#[0-9a-fA-F]{3,8}|url\(#[A-Za-z0-9_-]+\)|none|[a-zA-Z]{3,20}|rgb\(\s*\d+(?:\.\d+)?\s*,\s*\d+(?:\.\d+)?\s*,\s*\d+(?:\.\d+)?\s*\))$/;
export const safeColor = (c: unknown, fallback = "#ffffff") =>
  typeof c === "string" && SAFE_COLOR.test(c.trim()) ? c.trim() : fallback;
const ANCHORS = new Set(["start", "middle", "end"]);
export const safeAnchor = (a: unknown) => (typeof a === "string" && ANCHORS.has(a) ? a : "start");
const SAFE_CLS = /^[A-Za-z0-9_-]+(?:\s+[A-Za-z0-9_-]+)*$/;
export const safeCls = (c: unknown) => (typeof c === "string" && SAFE_CLS.test(c.trim()) ? c.trim() : "");
export const safeNum = (v: unknown, fallback = 0) => {
  if (typeof v === "number") return Number.isFinite(v) ? v : fallback;
  if (typeof v === "string" && v.trim() !== "") {
    const n = Number(v);
    if (Number.isFinite(n)) return n;
  }
  return fallback;
};

/** Every gradient, pattern and clip path the skin references, as one <defs>. */
export const DEFS = [
  `<linearGradient id="nxi-sky" x2="0" y2="1"><stop offset="0" stop-color="#0030e0"/><stop offset=".95" stop-color="#0030e0"/><stop offset="1" stop-color="#2050e0"/></linearGradient>`,
  `<linearGradient id="nxi-bar" x2="0" y2="1"><stop offset="0" stop-color="#000010"/><stop offset="1" stop-color="#202030"/></linearGradient>`,
  `<linearGradient id="nxi-key" x2="0" y2="1"><stop offset="0" stop-color="#202020"/><stop offset=".6" stop-color="#000000"/></linearGradient>`,
  `<linearGradient id="nxi-key-edge" x2="0" y2="1"><stop offset="0" stop-color="#404040"/><stop offset=".5" stop-color="#000000"/></linearGradient>`,
  `<linearGradient id="nxi-key-pressed" x2="0" y2="1"><stop offset="0" stop-color="#305070"/><stop offset=".2" stop-color="#203040"/><stop offset=".4" stop-color="#101030"/></linearGradient>`,
  `<linearGradient id="nxi-key-warn" x2="0" y2="1"><stop offset=".4" stop-color="#f03020"/><stop offset="1" stop-color="#901010"/></linearGradient>`,
  `<linearGradient id="nxi-key-caut" x2="0" y2="1"><stop offset=".4" stop-color="#e0f000"/><stop offset="1" stop-color="#809000"/></linearGradient>`,
  `<linearGradient id="nxi-pill-off"><stop offset="0" stop-color="#1c1c1c"/><stop offset=".5" stop-color="#646464"/><stop offset="1" stop-color="#1c1c1c"/></linearGradient>`,
  `<linearGradient id="nxi-pill-on"><stop offset="0" stop-color="#001c00"/><stop offset=".5" stop-color="#00ff00"/><stop offset="1" stop-color="#001c00"/></linearGradient>`,
  `<linearGradient id="nxi-pill-dim"><stop offset="0" stop-color="#001c00"/><stop offset=".5" stop-color="#003700"/><stop offset="1" stop-color="#001c00"/></linearGradient>`,
  `<linearGradient id="nxi-popup" x2="0" y2="1"><stop offset="0" stop-color="#000000" stop-opacity=".75"/><stop offset="1" stop-color="#000000"/></linearGradient>`,
  `<linearGradient id="nxi-popup-sub" x2="0" y2="1"><stop offset="0" stop-color="#202020"/><stop offset="1" stop-color="#101010"/></linearGradient>`,
  `<linearGradient id="nxi-group-glow" x2="0" y2="1"><stop offset="0" stop-color="#90a0b0" stop-opacity=".1"/><stop offset="1" stop-color="#90a0b0" stop-opacity="0"/></linearGradient>`,
  `<linearGradient id="nxi-strip" x2="0" y2="1"><stop offset="0" stop-color="#202020"/><stop offset="1" stop-color="#000000"/></linearGradient>`,
  `<linearGradient id="nxi-tape" x2="0" y2="1"><stop offset="0" stop-opacity=".5"/><stop offset=".5" stop-opacity="0"/><stop offset="1" stop-opacity=".5"/></linearGradient>`,
  `<linearGradient id="nxi-tape-edge" x2="0" y2="1"><stop offset=".3" stop-color="#606060"/><stop offset=".7" stop-color="#303030"/></linearGradient>`,
  `<linearGradient id="nxi-vsi" x2="0" y2="1"><stop offset="0" stop-opacity=".25"/><stop offset=".37" stop-opacity="0"/><stop offset=".63" stop-opacity="0"/><stop offset="1" stop-opacity=".25"/></linearGradient>`,
  `<linearGradient id="nxi-vsi-edge" x2="0" y2="1"><stop offset="0" stop-color="#505050"/><stop offset="1" stop-color="#000000"/></linearGradient>`,
  `<linearGradient id="nxi-digit" x2="0" y2="1"><stop offset="0" stop-color="#000000"/><stop offset=".5" stop-color="#202020"/><stop offset="1" stop-color="#000000"/></linearGradient>`,
  `<linearGradient id="nxi-roll" x2="0" y2="1"><stop offset=".05"/><stop offset=".2" stop-opacity="0"/><stop offset=".8" stop-opacity="0"/><stop offset=".95"/></linearGradient>`,
  `<pattern id="nxi-barber" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="12" height="12" fill="#ffffff"/><rect width="6" height="12" fill="#ff0000"/></pattern>`,
  `<linearGradient id="nxi-north-l" x2="0" y2="1"><stop offset="0" stop-color="#f9fafb"/><stop offset="1" stop-color="#dce3e6"/></linearGradient>`,
  `<linearGradient id="nxi-north-r" x2="0" y2="1"><stop offset="0" stop-color="#eef1f3"/><stop offset="1" stop-color="#ccd4d8"/></linearGradient>`,
  `<clipPath id="nxi-clip-ias-ones"><rect x="206" y="252" width="21" height="66"/></clipPath>`,
  `<clipPath id="nxi-clip-alt-roll"><rect x="773" y="252" width="32" height="66"/></clipPath>`,
  `<clipPath id="nxi-clip-ladder"><rect x="280" y="130" width="355" height="266"/></clipPath>`,
  `<clipPath id="nxi-clip-ias-tape"><rect x="155" y="115" width="85" height="339"/></clipPath>`,
  `<clipPath id="nxi-clip-alt-tape"><rect x="703.5" y="115" width="105" height="339"/></clipPath>`,
].join("");

/** Text element; cls "dg" picks the semi-bold digit face. Escapes `s` by default unless passed trusted `RawText`. */
export const t = (x: N, y: N, s: TextContent, size: N, fill = "#ffffff", anchor = "start", cls = "") => {
  const safeClass = safeCls(cls);
  return `<text x="${safeNum(x)}" y="${safeNum(y)}" font-size="${safeNum(size)}" style="fill:${safeColor(fill)}" text-anchor="${safeAnchor(anchor)}"${safeClass ? ` class="${safeClass}"` : ""}>${escText(s)}</text>`;
};
/** A named group. */
export const g = (id: string, body: string) => `<g data-nxi="${esc(id)}">${body}</g>`;
/** 4-unit etched groove divider. */
export const groove = (x1: number, y1: number, x2: number, y2: number) => `<path d="M${x1} ${y1}L${x2} ${y2}" stroke="#080808" stroke-opacity=".7" stroke-width="4"/>`;
/** Double-headed swap arrow, about 22 x 16, centered on (cx, cy). */
export const swap = (cx: number, cy: number) => `<path d="M${cx - 11} ${cy}l7 -7v14zM${cx + 11} ${cy}l-7 -7v14z" fill="${CYAN}"/><path d="M${cx - 5} ${cy}H${cx + 5}" stroke="${CYAN}" stroke-width="2"/>`;
/** 1-unit cyan tuning box, 24 tall. */
export const tuneBox = (x: number, y: number, w: number) => `<rect x="${x}" y="${y}" width="${w}" height="24" fill="none" stroke="${CYAN}"/>`;
/** Point at radius r, angle a (degrees clockwise from up) around (cx, cy). */
export const pol = (cx: number, cy: number, r: number, a: number) => { const q = a * Math.PI / 180; return `${+(cx + r * Math.sin(q)).toFixed(2)} ${+(cy - r * Math.cos(q)).toFixed(2)}`; };
/** Radial line from r1 to r2 at angle a. */
export const ray = (cx: number, cy: number, r1: number, r2: number, a: number) => `M${pol(cx, cy, r1, a)}L${pol(cx, cy, r2, a)}`;
/** Annulus sector r1 < r2, a1 < a2. */
export const sector = (cx: number, cy: number, r1: number, r2: number, a1: number, a2: number) =>
  `M${pol(cx, cy, r2, a1)}A${r2} ${r2} 0 0 1 ${pol(cx, cy, r2, a2)}L${pol(cx, cy, r1, a2)}A${r1} ${r1} 0 0 0 ${pol(cx, cy, r1, a1)}Z`;
/** Block with a notch on the left: mouth 30% to 65% of the height, point 55% of the width in (airspeed reference bug and icon). */
export const notchL = (x: number, y: number, w: number, h: number) =>
  `M${x} ${y}H${x + w}V${y + h}H${x}V${y + h * .65}L${+(x + w * .55).toFixed(2)} ${y + h * .475}L${x} ${y + h * .3}Z`;
/** Block centered on cy with a V notch on the right: nh tall, depth deep, optional flat inner end (altitude and VS bugs). */
export const notchR = (x: number, cy: number, w: number, h: number, nh: number, depth: number, flat = 0) =>
  `M${x} ${cy - h / 2}H${x + w}V${cy - nh / 2}L${x + w - depth} ${cy - flat / 2}${flat ? `V${cy + flat / 2}` : ""}L${x + w} ${cy + nh / 2}V${cy + h / 2}H${x}Z`;
/** Thin vertical divider. */
export const vline = (x: number, y1: number, y2: number, w = 1) => `<path d="M${x} ${y1}V${y2}" stroke="#808080" stroke-width="${w}"/>`;
/** Value with a smaller unit suffix in one <text>, e.g. 700FPM. Escapes `v` and `u` by default unless passed trusted `RawText`. */
export const valUnit = (x: N, y: N, v: TextContent, vs: N, u: TextContent, us: N, fill = "#ffffff", anchor = "end", cls = "") => {
  const safeFill = safeColor(fill), safeClass = safeCls(cls);
  return `<text x="${safeNum(x)}" y="${safeNum(y)}" text-anchor="${safeAnchor(anchor)}"${safeClass ? ` class="${safeClass}"` : ""}${safeFill === "#ffffff" ? "" : ` style="fill:${safeFill}"`}><tspan font-size="${safeNum(vs)}">${escText(v)}</tspan><tspan font-size="${safeNum(us)}">${escText(u)}</tspan></text>`;
};
/** Zero-padded three-digit heading or course with a degree sign (360 for north). */
export const deg3 = (a: number) => `${String((Math.round(a) % 360 + 360) % 360 || 360).padStart(3, "0")}°`;
/** Blank placeholders: escapes `s` first, then spaces out each run of underscores as trusted `RawText`. */
export const blanks = (s: N): RawText => rawText(esc(s).replace(/_+/g, (m) => `<tspan letter-spacing="3">${m}</tspan>`));
/** Rough text width for Saira Semi Condensed. shortcut: no font metrics; widen boxes by hand where a label clips. */
export const textW = (s: N, size: number) => [...String(s).replace(/<[^>]*>/g, "")].reduce((w, c) => w + (/[A-Z0-9]/.test(c) ? 0.56 : c === " " ? 0.25 : 0.47), 0) * size;
// Saira Semi Condensed Medium's advances in thousandths of an em, measured in the browser: ASCII 32 to 126, then a few others.
const ADV = [218, 251, 356, 652, 479, 752, 638, 206, 291, 291, 426, 512, 229, 338, 229, 340, 578, 334, 528, 518, 560, 534, 573, 489, 590, 573, 229, 229, 513, 512, 513, 439,
  814, 593, 588, 489, 595, 522, 490, 581, 630, 263, 319, 582, 462, 789, 630, 617, 562, 617, 589, 537, 500, 611, 567, 849, 584, 530, 522, 308, 340, 308, 428, 348,
  203, 498, 520, 407, 520, 495, 340, 519, 526, 235, 235, 482, 235, 783, 526, 509, 520, 520, 338, 440, 330, 526, 474, 725, 485, 526, 449, 306, 257, 306, 470];
const ADV_MORE: Record<string, number> = { "°": 355, "\u00a0": 218, "Δ": 593, "–": 453, "→": 883, "\u2002": 300, "−": 512 };
/** Measured text width in Saira Semi Condensed (tags and entities stripped), for boxes that fit their text closely. */
export const fontW = (s: N, size: number) => [...String(s).replace(/<[^>]*>/g, "").replace(/&#?\w+;/g, "x")]
  .reduce((w, c) => w + (ADV[c.charCodeAt(0) - 32] ?? ADV_MORE[c] ?? 500), 0) * size / 1000;

/** One softkey as drawn: a label, an optional cyan value at its right, a state and an optional pill. */
export interface SoftkeyDraw {
  label: string;
  value?: string;
  state?: "lit" | "adv" | "pressed" | "disabled" | "warn" | "caut";
  pill?: "off" | "on" | "dim";
  /** The label flashes (the Message key, Pilot's Guide p.39). */ flash?: boolean;
}
/** The softkey bar: twelve tabs at y 733; on the PFD (Figure 2-1) 85 wide from x 2.5 at y 738, 30 tall. */
export const softkeyBar = (keys: SoftkeyDraw[], pfd = false) => {
  const FILL: Record<string, string> = { lit: "#a0a0a0", adv: "#a0a0a0", pressed: "url(#nxi-key-pressed)", warn: "url(#nxi-key-warn)", caut: "url(#nxi-key-caut)" };
  const INK: Record<string, string> = { lit: "#000000", adv: "#000000", caut: "#000000", disabled: "#404040" };
  const PILLS = new Set(["off", "on", "dim"]);
  const [x0, w, y, h, lift] = pfd ? [2.5, 85, 738, 30, 3] : [0, W / 12, 733, 35, 0];
  const softkey = (k: SoftkeyDraw, i: number) => {
    // Every label at the same height; the on/off bar 3 below it; a value on the label's line, label left and value right.
    const x = x0 + i * w, r = 5, base = y + 23 - lift;
    const ink = k.state && Object.hasOwn(INK, k.state) ? INK[k.state] : "#ffffff";
    const fill = k.state && Object.hasOwn(FILL, k.state) ? FILL[k.state] : "url(#nxi-key)";
    const pill = k.pill && PILLS.has(k.pill) ? k.pill : null;
    const d = `M${x} ${y + h}V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}H${x + w - r}A${r} ${r} 0 0 1 ${x + w} ${y + r}V${y + h}`;
    // A value that does not fit beside its label at 17 or 14 goes under it.
    const fits = (n: number) => textW(k.label, n) + textW(k.value ?? "", n) <= w - 12, vSize = fits(17) ? 17 : 14, vInk = k.state === "disabled" ? "#125f5f" : CYAN;
    return `<path d="${d}" fill="${fill}" stroke="url(#nxi-key-edge)"/>` +
      (!k.value ? t(x + w / 2, base, k.label, 17, ink, "middle", k.flash ? FLASH : "")
        : fits(14) ? t(x + 4, base, k.label, vSize, ink) + t(x + w - 4, base, k.value, vSize, vInk, "end")
        : t(x + w / 2, y + 14 - lift, k.label, 14, ink, "middle") + t(x + w / 2, y + 28 - lift, k.value, 14, vInk, "middle")) +
      (pill ? `<rect x="${x + w / 2 - 15}" y="${y + h - 5}" width="30" height="4" rx="2" fill="url(#nxi-pill-${pill})"/>` : "");
  };
  return g("softkeys", `<rect y="${y}" width="${W}" height="${h}" fill="#000000"/>` + keys.map(softkey).join(""));
};
/** Twelve softkeys from a short list: a string is a plain key, null a blank key, an object passes through. */
export const keyRow = (...items: (string | SoftkeyDraw | null | undefined)[]): SoftkeyDraw[] => Array.from({ length: 12 }, (_, i) => {
  const k = items[i];
  return k == null ? { label: "" } : typeof k === "string" ? { label: k } : k;
});

export interface NavBarDraw {
  stby: string[]; act: string[]; ident?: string[]; cdi?: number; tune?: number; w?: number; /** Radios crossed out. */ failed?: boolean[];
  /** The PFD's layout (Figure 2-1): frequencies 26 on rows 24 apart, a thin divider in place of the groove. */ pfd?: boolean;
}
// Radio bar layout: frequencies' size, first baseline, row pitch; NAV/COM letters' size, x and baselines; radio numbers' size,
// x and baselines; the divider; the tuning box (x, top, w, h); the swap arrow (x, y from the baseline); standby, active
// and ident x (COM: right ends).
const RADIO = {
  nav: { fs: 24, y0: 23, dy: 25, ls: 18, lx: 9, ly: [18, 35, 52], ns: 16, nx: 24, ny: [23, 47], div: groove(34, 2, 34, 53), box: [38, 3, 75, 24], sw: 125, swy: -8, sb: 40, ac: 137, id: 212 },
  navPfd: { fs: 26, y0: 26, dy: 24, ls: 17, lx: 8.5, ly: [21.5, 36, 51.5], ns: 17.5, nx: 20, ny: [24, 48], div: `<path d="M26.5 2V53" stroke="#4d4d4d"/>`, box: [29.5, 4.5, 74, 25], sw: 114.5, swy: -10.5, sb: 30.5, ac: 125.5, id: 212 },
  com: { fs: 24, y0: 23, dy: 25, ls: 18, lx: 1015, ly: [18, 35, 52], ns: 16, nx: 1000, ny: [23, 47], div: groove(991, 2, 991, 53), box: [897, 3, 90, 24], sw: 884, swy: -8, sb: 985, ac: 871, id: 0 },
  comPfd: { fs: 26, y0: 26, dy: 24, ls: 17, lx: 1014.5, ly: [21.5, 36, 51.5], ns: 17.5, nx: 1003, ny: [24, 48], div: `<path d="M997.5 2V53" stroke="#4d4d4d"/>`, box: [903.5, 4.5, 88, 25], sw: 890.5, swy: -10.5, sb: 990.5, ac: 878, id: 0 },
};
const tuneRect = ([x, y, w, h]: number[], i: number, dy: number) => `<rect x="${x}" y="${y + i * dy}" width="${w}" height="${h}" fill="none" stroke="${CYAN}"/>`;
/** NAV bar, top left. cdi: the radio (1, 2) driving the CDI shows green; tune: the radio with the tuning box. w: 249 on the PFD, 255 on the MFD. */
export const navBar = ({ stby, act, ident = ["", ""], cdi = 0, tune = 1, w = 249, failed = [], pfd = false }: NavBarDraw) => {
  const L = pfd ? RADIO.navPfd : RADIO.nav;
  return g("nav-bar",
    `<path d="M0 0H${w}V45A10 10 0 0 1 ${w - 10} 55H0Z" fill="url(#nxi-bar)"/><path d="M${w} 0V45A10 10 0 0 1 ${w - 10} 55H0" fill="none" stroke="#808080"/>` +
    ["N", "A", "V"].map((c, i) => t(L.lx, L.ly[i], c, L.ls, "#ffffff", "middle")).join("") +
    t(L.nx, L.ny[0], 1, L.ns, "#ffffff", "middle") + t(L.nx, L.ny[1], 2, L.ns, "#ffffff", "middle") + L.div +
    [0, 1].map((i) => {
      const y = L.y0 + i * L.dy, ink = cdi === i + 1 ? GREEN : "#ffffff";
      if (failed[i]) return failX(L.box[0], L.box[1] + i * L.dy, w - L.box[0] - 6, L.box[3]);
      return (tune === i + 1 ? tuneRect(L.box, i, L.dy) : "") + t(L.sb, y, stby[i], L.fs) + (tune === i + 1 ? swap(L.sw, y + L.swy) : "") +
        t(L.ac, y, act[i], L.fs, ink) + (ident[i] ? t(L.id, y, ident[i], 16, ink) : "");
    }).join(""));
};

export interface ComBarDraw {
  act: string[]; stby: string[]; tune?: number; w?: number; /** Radios crossed out. */ failed?: boolean[]; /** The PFD's layout. */ pfd?: boolean;
  /** The COM MIC transceiver (1, 2), its active green (Pilot's Guide PDF 118); null for neither (PA). Omitted: all white. */ mic?: number | null;
}
/** COM bar, top right, mirrored: active toward the center, standby toward the edge; the standby outside the tuning box gray. */
export const comBar = ({ act, stby, tune = 1, w = 249, failed = [], pfd = false, mic }: ComBarDraw) => {
  const L = pfd ? RADIO.comPfd : RADIO.com;
  return g("com-bar",
    `<path d="M${W - w} 0V45A10 10 0 0 0 ${W - w + 10} 55H${W}V0Z" fill="url(#nxi-bar)"/><path d="M${W - w} 0V45A10 10 0 0 0 ${W - w + 10} 55H${W}" fill="none" stroke="#808080"/>` +
    ["C", "O", "M"].map((c, i) => t(L.lx, L.ly[i], c, L.ls, "#ffffff", "middle")).join("") +
    t(L.nx, L.ny[0], 1, L.ns, "#ffffff", "middle") + t(L.nx, L.ny[1], 2, L.ns, "#ffffff", "middle") + L.div +
    [0, 1].map((i) => {
      const y = L.y0 + i * L.dy;
      if (failed[i]) return failX(W - w + 6, L.box[1] + i * L.dy, w - 44, L.box[3]);
      return t(L.ac, y, act[i], L.fs, mic === i + 1 ? GREEN : "#ffffff", "end") + (tune === i + 1 ? swap(L.sw, y + L.swy) + tuneRect(L.box, i, L.dy) : "") +
        // Pilot's Guide PDF 118: the standby in the tuning box white, the other gray (about #7c7e82 in Figure 4-3).
        t(L.sb, y, stby[i], L.fs, tune === i + 1 ? "#ffffff" : LINE_GRAY, "end");
    }).join(""));
};

export interface StatusDraw {
  /** The active leg's waypoints: `from` null for a direct-to; `to` null with no active leg. */ from: string | null; to: string | null;
  /** Distance and bearing to the active waypoint, as shown ("32.1", "168°"); dashes with none. */ dis: string; brg: string;
  lat: string; latArm: string; ap: string; vert: string; vertRef?: [string, string] | null; /** VS reference arrow: 1 up, -1 down. */ vertDir?: number;
  vertArm: string; posInk?: string;
  /** Colors of the autopilot fields when not the usual (a disconnect's yellow or red AP, an amber mode). */
  inks?: Partial<Record<"lat" | "latArm" | "ap" | "vert" | "vertArm", string>>;
  /** Fields that flash (a mode change, a disconnect). */ flash?: Partial<Record<"lat" | "latArm" | "ap" | "vert" | "vertArm", boolean>>;
}
/** Class for markup that flashes once a second; the display keeps every flash in step with the clock. */
export const FLASH = "nxi-flash";
/** The style every NXi screen carries: text white unless filled, digits semibold, the flash. */
// Marker beacons: the box and letter swap colors, outer 0.8 s (lit 60%), middle 0.35 s (70%), inner 0.25 s (50%).
const MARKERS: [string, string, number, number][] = [["O", "#00ffff", 0.8, 60], ["M", "#ffff00", 0.35, 70], ["I", "#ffffff", 0.25, 50]];
const markerStyle = MARKERS.map(([k, c, p, lit]) => `.nxi-screen .nxi-mk${k}b{animation:nxi-mk${k}b ${p}s steps(1) infinite}@keyframes nxi-mk${k}b{${lit}%{fill:#000000}}` +
  `.nxi-screen .nxi-mk${k}t{animation:nxi-mk${k}t ${p}s steps(1) infinite}@keyframes nxi-mk${k}t{${lit}%{fill:${c}}}`).join("");
export const SCREEN_STYLE = `<style>.nxi-screen text:not([fill]){fill:#ffffff}.nxi-screen text.dg{font-weight:600}.nxi-screen .${FLASH}{animation:nxi-flash 1s steps(1) infinite}@keyframes nxi-flash{50%{visibility:hidden}}${markerStyle}</style>`;
/** Restart every flash and marker blink on the document clock, so a redraw does not reset its phase. */
export function syncFlash(root: Element): void {
  for (const el of root.querySelectorAll(`.${FLASH}, [class^="nxi-mk"]`)) for (const a of el.getAnimations?.() ?? []) a.startTime = 0;
}
const STATUS_GRAY = "#858585", LABEL_GRAY = "#AAAAAA";
/** The leg symbol in its 40 x 24 cell, top left at (x, y): an arrow pointing right, with a D over it for a direct-to. */
const legArrow = (x: number, y: number, direct: boolean) =>
  `<path d="M${x + 7} ${y + 11.85}H${x + 26}V${y + 6.8}L${x + 33} ${y + 14}L${x + 26} ${y + 21.2}V${y + 16.15}H${x + 7}Z" fill="${MAG}"/>` + (direct ? t(x + 10, y + 21, "D", 20, MAG) : "");
/** A drawn VS arrow in a 12 x 22 cell, top left at (x, y), pointing up (dir 1) or down. */
const vsArrow = (x: number, y: number, dir: number) =>
  `<path transform="rotate(${dir < 0 ? 180 : 0} ${x + 6} ${y + 11})" d="M${x + 5} ${y + 18}V${y + 6}H${x + 0.65}L${x + 6} ${y + 0.3}L${x + 11.35} ${y + 6}H${x + 7}V${y + 18}Z" fill="${GREEN}"/>`;
/**
 * PFD center status bar (Pilot's Guide p.139). Top row: the active leg (from, the leg symbol, to) centered on the left
 * part, DIS and BRG to the active waypoint on the right. Bottom row: lateral armed and active, AP, vertical active with
 * its reference, vertical armed (a second armed mode, GS or GP, at the far right).
 */
export const statusBar = ({ from, to, dis, brg, lat, latArm, ap, vert, vertRef, vertDir = 0, vertArm, posInk = MAG, inks = {}, flash = {} }: StatusDraw) => {
  // The leg, as one group centered on x 402: each ident (23) padded 3 each side, the symbol's cell 40 wide.
  let leg = "";
  if (to) {
    const wf = from ? fontW(from, 23) + 6 : 0, wt = fontW(to, 23) + 6, x0 = +(402 - (wf + 40 + wt) / 2).toFixed(2);
    leg = (from ? t(x0 + 3, 21, from, 23, posInk) : "") + legArrow(x0 + wf, 1, !from) + t(x0 + wf + 43, 21, to, 23, posInk);
  }
  // A glideslope or glidepath armed with another mode takes the far right slot; the rest stay together.
  const words = vertArm.split(" ").filter(Boolean), gsgp = words.length > 1 && /^(GS|GP)$/.test(words[words.length - 1]);
  const arm1 = (gsgp ? words.slice(0, -1) : words).join(" "), arm2 = gsgp ? words[words.length - 1] : "";
  return g("status-bar",
    `<path d="M259 0V44.5A10 10 0 0 0 269 54.5H754A10 10 0 0 0 764 44.5V0Z" fill="url(#nxi-bar)" stroke="#808080"/>` +
    // Figure 2-1: the rows split at y 25, the top row at x 541, the bottom row at 378 and 490; DIS and BRG 17, values 21.5.
    `<path d="M259 25.5H764" stroke="${STATUS_GRAY}"/>` + `<path d="M541.5 0V25" stroke="${STATUS_GRAY}"/>` + leg +
    t(544, 22, "DIS", 17, LABEL_GRAY) + valUnit(583.5, 22, blanks(dis), 21.5, "NM", 15.5, posInk, "start") +
    t(667.5, 22, "BRG", 17, LABEL_GRAY) + t(708, 22, blanks(brg), 21.5, posInk) +
    t(270, 51, latArm, 20, inks.latArm ?? NEAR_WHITE, "start", flash.latArm ? FLASH : "") + t(318, 52, lat, 24, inks.lat ?? GREEN, "start", flash.lat ? FLASH : "") +
    `<path d="M378.5 26V54M490.5 26V54" stroke="${STATUS_GRAY}"/>` +
    t(434, 52, ap, 24, inks.ap ?? GREEN, "middle", flash.ap ? FLASH : "") +
    t(494, 52, vert, 24, inks.vert ?? GREEN, "start", flash.vert ? FLASH : "") + (vertRef && vertDir ? vsArrow(567, 30, vertDir) : "") +
    (vertRef ? t(631, 51, vertRef[0], 20, inks.vert ?? GREEN, "end") + t(633, 51, vertRef[1], 14, inks.vert ?? GREEN) : "") +
    t(713, 51, arm1, 18, inks.vertArm ?? NEAR_WHITE, "end", flash.vertArm ? FLASH : "") + (arm2 ? t(760, 51, arm2, 18, inks.vertArm ?? NEAR_WHITE, "end") : ""));
};

/** HDG/CRS style data field (Figure 2-2): 92 x 26 box, black at 50%; label 17 white at the left, value 21.5 at the right. */
export const dataBox = (x: number, y: number, label: string, value: string, fill = CYAN) =>
  `<rect x="${x}" y="${y}" width="92" height="26" rx="5" fill="#000000" fill-opacity=".5"/>` +
  t(x + 3, y + 21, label, 17) + t(x + 89.5, y + 21, value, 21.5, fill, "end");

/** Bottom strip background (Figure 2-1): y 682.5 to 738, notched about (460, 581.5) around the compass rose, radius 148. */
export const strip = () => {
  const NR = 148, NY = 581.5, RX = 460, cutX = +Math.sqrt(NR ** 2 - (682.5 - NY) ** 2).toFixed(2);
  return g("strip", `<path d="M0 682.5H${RX - cutX}A${NR} ${NR} 0 0 0 ${RX + cutX} 682.5H${W}V738H0Z" fill="url(#nxi-strip)"/>`);
};
// The strip's lower row (Figure 2-1): baseline 733, labels 17.5 (XPDR 18), values 21.5.
/** OAT box, lower row of the strip. oat: degrees C. */
export const oatBox = (oat: number) => {
  const v = safeNum(oat, NaN);
  return g("oat", t(2, 733, "OAT", 17.5) + `<text x="89.5" y="733" text-anchor="end"><tspan font-size="21.5">${Number.isFinite(v) ? v : "--"}°</tspan><tspan font-size="14">C</tspan></text>`);
};
/** Transponder: code and mode in the given color (green replying in the air, white on ground or standby, #303030 off). */
export const xpdrBox = (code: string, mode: string, fill = GREEN) =>
  g("xpdr", t(723, 733, "XPDR", 18) + t(783, 733, code, 21.5, fill) + t(836, 733, mode, 21.5, fill));
/** Time box: timer on the upper row, local clock on the lower. */
export const timeBox = (tmr: string, lcl: string) =>
  g("time", t(902, 708, "TMR", 17.5) + t(1019.5, 708, tmr, 21.5, "#ffffff", "end") + t(902, 733, "LCL", 17.5) + t(1019.5, 733, lcl, 21.5, "#ffffff", "end"));
/**
 * Transponder code entry (PDF 145): a block over the code column, typed digits dark from the left, a black cursor cell on
 * the next digit. fms: FMS knob entry, the first pair plain and the pair being set on a block.
 */
export const xpdrEntry = (typed: string, mode: string, fill = GREEN, fms = false) => {
  const c = safeColor(fill, GREEN);
  return fms
    ? g("xpdr", t(723, 733, "XPDR", 18) + t(785, 733, typed.slice(0, 2), 21.5, c) + `<rect x="810" y="712" width="24" height="26" fill="${c}"/>` +
      t(811, 733, typed.slice(2), 21.5, PANEL_GRAY) + t(836, 733, mode, 21.5, c))
    : g("xpdr", t(723, 733, "XPDR", 18) + `<rect x="783" y="712" width="51" height="26" fill="${c}"/>` + t(785, 733, typed, 21.5, PANEL_GRAY) +
      (typed.length < 4 ? `<rect x="${785 + typed.length * 12.5}" y="714" width="12" height="22" fill="#000000"/>` : "") + t(836, 733, mode, 21.5, c));
};

export interface PopupDraw { title: string; body?: string; w?: number; h?: number; x?: number; y?: number; sub?: boolean }
/** PFD popup window: 310 x 220 by default, lower right, above the softkeys; 3-unit border, title strip with a rule. sub: the nested dark gray kind. */
export const pfdPopup = ({ title, body = "", w = 310, h = 220, x = W - 5 - w, y = 708 - h, sub = false }: PopupDraw) =>
  g("popup",
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="10" fill="url(#nxi-popup${sub ? "-sub" : ""})" stroke="${FRAME_GRAY}" stroke-width="3"/>` +
    (title ? t(x + w / 2, y + 20, title, 16, CYAN, "middle") + `<path d="M${x} ${y + 28}h${w}" stroke="${FRAME_GRAY}"/>` : "") + body);
/**
 * MFD side window, outer size given: a 4-unit gray border, panel gray inside, the title centered at the top. By default
 * 338 wide at the right edge from y 56 to under the softkeys (320 of content), as Direct To and Procedures are.
 */
export const mfdWindow = ({ title, body = "", w = 338, h = 690, x = W - w, y = 56 }: PopupDraw) =>
  g("window",
    `<rect x="${x + 2}" y="${y + 2}" width="${w - 4}" height="${h - 4}" rx="10" fill="${MFD_PANEL}" stroke="${WIN_GRAY}" stroke-width="4"/>` +
    t(x + w / 2, y + 31, title, 16, "#ffffff", "middle") + body);
/** Group box inside a window: rounded, black with a faint glow at the top, title on the border line. */
export const groupBox = ({ x, y, w, h, title = "", body = "", size = 14 }: { x: number; y: number; w: number; h: number; title?: string; body?: string; size?: number }) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="10" fill="#000000" stroke="${LINE_GRAY}"/>` +
  `<path d="M${x} ${y + 10}A10 10 0 0 1 ${x + 10} ${y}H${x + w - 10}A10 10 0 0 1 ${x + w} ${y + 10}Z" fill="url(#nxi-group-glow)"/>` +
  (title ? boxTitle(x, y, title, size) : "") + body;
/** A group box's title on its top border, at the box's top left (x, y). Escapes `title` by default. */
export const boxTitle = (x: number, y: number, title: TextContent, size = 14) =>
  `<text x="${safeNum(x) + 15}" y="${safeNum(y) + 5}" font-size="${safeNum(size, 14)}" style="fill:#ffffff;stroke:${PANEL_GRAY};stroke-width:8;paint-order:stroke">${escText(title)}</text>`;

export interface Cell { x: number; text: TextContent; size?: number; fill?: string; anchor?: string; w?: number }
/**
 * A list or table row, baseline-centered in a row of height h at top y. cursor: true highlights the whole row, a number
 * highlights that cell (it needs `w`); magenta for the active flight plan leg. Optional divider under the row.
 */
export const listRow = ({ x, y, w, h = 24, cells, cursor = false, magenta = false, divider = false }:
  { x: number; y: number; w: number; h?: number; cells: Cell[]; cursor?: boolean | number; magenta?: boolean; divider?: boolean }) => {
  const hi = magenta ? MAG : CYAN, base = y + h / 2 + 6;
  let out = "";
  if (cursor === true) out += `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${hi}"/>`;
  else if (typeof cursor === "number") {
    const c = cells[cursor], cw = c.w ?? fontW(String(c.text), c.size ?? 16), left = c.anchor === "end" ? c.x - cw : c.anchor === "middle" ? c.x - cw / 2 : c.x;
    out += `<rect x="${left - 2}" y="${y + 1}" width="${cw + 4}" height="${h - 2}" fill="${hi}"/>`;
  }
  out += cells.map((c, i) => t(c.x, base, c.text, c.size ?? 16, cursor === true || cursor === i ? "#000000" : c.fill ?? NEAR_WHITE, c.anchor ?? "start")).join("");
  return out + (divider ? `<path d="M${x} ${y + h}h${w}" stroke="${FRAME_GRAY}"/>` : "");
};
/** Text under the cursor: a solid cyan box over the text, black text. */
export const hiText = (x: number, y: number, s: TextContent, size: number, anchor = "start", w = fontW(String(s), size), fill = CYAN) => {
  const left = anchor === "end" ? x - w : anchor === "middle" ? x - w / 2 : x;
  return `<rect x="${+(left - 2).toFixed(1)}" y="${+(y - size * 0.85).toFixed(1)}" width="${+(w + 4).toFixed(1)}" height="${+(size * 1.1).toFixed(1)}" fill="${safeColor(fill, CYAN)}"/>` + t(x, y, s, size, "#000000", anchor);
};
/** Arrow selector: cyan value with a small triangle each side, green when it can step that way, panel gray when not. */
export const arrowSel = (x: number, y: number, s: TextContent, size: number, { left = true, right = true, cursor = false, anchor = "start", w = fontW(String(s), size) } = {}) => {
  const x0 = anchor === "end" ? x - w : anchor === "middle" ? x - w / 2 : x, th = size * 0.64, tw = th / 2, cy = y - size * 0.35;
  const tri = (tx: number, dir: number, on: boolean) => `<path d="M${+(tx + dir * tw).toFixed(1)} ${+cy.toFixed(1)}l${-dir * tw} ${-th / 2}v${th}Z" fill="${on ? GREEN : PANEL_GRAY}"/>`;
  return tri(x0 - 4, -1, left) + (cursor ? hiText(x0, y, s, size, "start", w) : t(x0, y, s, size, CYAN)) + tri(x0 + w + 4, 1, right);
};
/** Action button: black with a blue-gray border, corners 9; under the cursor cyan with black text. */
export const button = (x: number, y: number, w: number, h: number, label: string, { cursor = false, size = 16, ink = CYAN } = {}) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${Math.min(9, h / 2)}" fill="${cursor ? CYAN : "#000000"}" stroke="${EDGE_GRAY}"/>` +
  t(x + w / 2, +(y + h / 2 + size * 0.35).toFixed(1), label, size, cursor ? "#000000" : ink, "middle");
/** Scroll bar: a track with end triangles and a thumb from frac0 to frac1 of it. */
export const scrollBar = (x: number, y1: number, y2: number, frac0: number, frac1: number) => {
  const ty1 = y1 + 6, ty2 = y2 - 6, len = ty2 - ty1;
  return `<path d="M${x - 2} ${y1 + 3}h4l-2 -3ZM${x - 2} ${y2 - 3}h4l-2 3Z" fill="${FRAME_GRAY}"/><path d="M${x} ${ty1}V${ty2}" stroke="${FRAME_GRAY}"/>` +
    `<rect x="${x - 2}" y="${+(ty1 + len * frac0).toFixed(1)}" width="4" height="${+(len * (frac1 - frac0)).toFixed(1)}" fill="${FRAME_GRAY}"/>`;
};
/** Thin divider inside a PFD popup. */
export const popDivider = (x1: number, x2: number, y: number) => `<path d="M${x1} ${y}H${x2}" stroke="#606060"/>`;

// Map symbols, centered on (x, y).
/** Airport: blue (towered) or magenta (non-towered) disc, white runway line at rwy degrees, four tabs when it has services. */
export const mapAirport = (x: number, y: number, { towered = true, services = true, rwy = 0, r = 6 } = {}) => {
  const fill = towered ? "#70a0f0" : "#f020d0";
  const tabs = services ? [0, 90, 180, 270].map((a) => `<rect x="${x - 2}" y="${y - r - 3}" width="4" height="4" transform="rotate(${a} ${x} ${y})"/>`).join("") : "";
  return `<g fill="${fill}" stroke="#000000" stroke-width=".5">${tabs}<circle cx="${x}" cy="${y}" r="${r}"/></g>` +
    `<path d="${ray(x, y, -r + 1, r - 1, rwy)}" stroke="#ffffff" stroke-width="2"/>`;
};
/** VORTAC: cyan hexagon outline, black inside, center dot, three small blocks on alternate sides. */
export const mapVortac = (x: number, y: number, r = 6) => {
  const hex = [0, 60, 120, 180, 240, 300].map((a) => pol(x, y, r, a + 30)).join("L");
  return `<path d="M${hex}Z" fill="#000000" stroke="${CYAN}" stroke-width="1.5"/><circle cx="${x}" cy="${y}" r="1.5" fill="${CYAN}"/>` +
    [0, 120, 240].map((a) => `<rect x="${x - 3}" y="${y - r - 4}" width="6" height="3" fill="${CYAN}" transform="rotate(${a} ${x} ${y})"/>`).join("");
};
/** Intersection: a small cyan triangle. */
export const mapFix = (x: number, y: number) => `<path d="M${x} ${y - 6}L${x + 5.5} ${y + 4}H${x - 5.5}Z" fill="${CYAN}" stroke="#000000" stroke-width=".6"/>`;
/** Waypoint label not in the flight plan: white with a thick black halo, centered above. */
export const mapLabel = (x: number, y: number, s: TextContent, size = 16, up = 12) =>
  `<text x="${safeNum(x)}" y="${safeNum(y) - safeNum(up, 12)}" font-size="${safeNum(size, 16)}" text-anchor="middle" style="fill:#ffffff;stroke:#000000;stroke-width:6;paint-order:stroke">${escText(s)}</text>`;
/** Flight plan waypoint label, box bottom left at (x, y), padding 1: black on white, or magenta on black for the active waypoint. */
export const fplLabel = (x: number, y: number, s: string, active = false, size = 16) => {
  const w = fontW(s, size) + 4, h = Math.round(size * 1.25);
  return `<rect x="${x}" y="${y - h}" width="${+w.toFixed(1)}" height="${h}" fill="${active ? "#000000" : "#ffffff"}" stroke="${active ? MAG : "#000000"}"/>` +
    t(x + 2, y - Math.round(size * 0.27), s, size, active ? MAG : "#000000");
};
/**
 * Aircraft symbol: a white top-down light aircraft in a 30 square, turned by rot. nose: the nose is at (x, y) and the
 * symbol hangs below it (the moving map); otherwise the nose is 15 above (x, y), as before.
 */
export const mapAircraft = (x: number, y: number, rot = 0, nose = false) =>
  `<g transform="translate(${x} ${y})${rot ? ` rotate(${rot})` : ""}${nose ? "" : " translate(0 -15)"}">` +
  `<path d="M0 0C1.5 0 1.5 1 1.5 2.5V5.1H13.5Q15 5.1 15 6.6V8.6Q15 9.8 13.6 9.9Q8 10.4 1.5 10.4V17.4H4.3Q5.1 17.4 5.1 18.4V19.6Q5.1 21 3.7 21H-3.7Q-5.1 21 -5.1 19.6V18.4Q-5.1 17.4 -4.3 17.4H-1.5V10.4Q-8 10.4 -13.6 9.9Q-15 9.8 -15 8.6V6.6Q-15 5.1 -13.5 5.1H-1.5V2.5C-1.5 1 -1.5 0 0 0Z" fill="#ffffff" stroke="#000000"/>` +
  `<path d="M-1.2 2Q0 -.6 1.2 2Z" fill="#000000"/></g>`;
/** Map indicator box (orientation, range), top left at (x, y): black, 1-unit near-white border, corners 5, cyan bold text, unit smaller. */
export const mapBox = (x: number, y: number, s: TextContent, unit: TextContent = "", size = 16) => {
  // The text's width, a pixel for the bold, 2 of padding and the border each side.
  const w = fontW(String(s), size) + (unit ? fontW(String(unit), size * 0.7) : 0) + 7, h = Math.round(size * 1.3);
  return `<rect x="${safeNum(x)}" y="${safeNum(y)}" width="${+w.toFixed(1)}" height="${h}" rx="5" fill="#000000" stroke="${VAL_WHITE}"/>` +
    `<text x="${safeNum(x) + 3}" y="${safeNum(y) + h - Math.round(size * 0.3)}" font-weight="bold" style="fill:${CYAN}"><tspan font-size="${safeNum(size, 16)}">${escText(s)}</tspan>${unit ? `<tspan font-size="${+(size * 0.7).toFixed(1)}">${escText(unit)}</tspan>` : ""}</text>`;
};
/**
 * North arrow (mini compass) in an s square centered on (x, y): a shaded arrowhead with a notched base, turned to north by
 * rot; the black N stays upright in the middle.
 */
export const northArrow = (x: number, y: number, s = 26, rot = 0) =>
  `<g transform="translate(${x} ${y}) scale(${+(s / 64).toFixed(4)})"><g${rot ? ` transform="rotate(${rot})"` : ""}>` +
  `<path d="M0 -25L-20 24L0 16Z" fill="url(#nxi-north-l)"/><path d="M0 -25L19 24L0 16Z" fill="url(#nxi-north-r)"/>` +
  `<path d="M0 -25L19 24L0 16L-20 24Z" fill="none" stroke="#3d3e3f" stroke-width="2" stroke-linejoin="round"/></g>` +
  `<text y="6" font-size="16" font-weight="bold" text-anchor="middle" style="fill:#000000">N</text></g>`;
/** Failure flag: translucent red (or amber) fill over the failed field with an X corner to corner. */
export const failX = (x: number, y: number, w: number, h: number, red = true) => {
  const c = red ? RED : YELLOW;
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}" fill-opacity=".4"/><path d="M${x} ${y}L${x + w} ${y + h}M${x} ${y + h}L${x + w} ${y}" stroke="${c}" stroke-width="3"/>`;
};
/** Small annunciation box (LOW ALT, TRAFFIC, DR and the like), bottom left at (x, y). */
export const flagBox = (x: number, y: number, s: string, { fill = YELLOW, ink = "#000000", size = 16, pad = 4 } = {}, w = fontW(s, size) + 2 * pad) =>
  `<rect x="${x}" y="${y - size - 3}" width="${+w.toFixed(1)}" height="${size + 5}" rx="4" fill="${safeColor(fill, YELLOW)}"/>` + t(+(x + w / 2).toFixed(1), y - 1, s, size, ink, "middle");
/** Traffic symbol, about 21 across. kind: ta (yellow disc), prox (white diamond), other (hollow diamond); rel: relative altitude; trend: +1 climbing, -1 descending. */
export const trafficSym = (x: number, y: number, { kind = "ta", rel = "", trend = 0 } = {}) => {
  const ink = kind === "ta" ? YELLOW : "#ffffff", d = `M${x} ${y - 10.5}L${x + 10.5} ${y}L${x} ${y + 10.5}L${x - 10.5} ${y}Z`;
  const sym = kind === "ta" ? `<circle cx="${x}" cy="${y}" r="8" fill="${YELLOW}" stroke="#000000" stroke-width="1.5"/>`
    : `<path d="${d}" fill="#ffffff" stroke="#000000" stroke-width="1.5"/>` + (kind === "other" ? `<path d="M${x} ${y - 6.3}L${x + 6.3} ${y}L${x} ${y + 6.3}L${x - 6.3} ${y}Z" fill="#000000"/>` : "");
  const up = rel.startsWith("+");
  return sym + (rel ? `<text x="${x}" y="${up ? y - 13 : y + 26}" font-size="16" font-weight="bold" text-anchor="middle" style="fill:${ink};stroke:#000000;stroke-width:3;paint-order:stroke">${esc(rel)}</text>` : "") +
    (trend ? `<path d="M${x + 15} ${y - 7}V${y + 7}M${x + 11} ${trend > 0 ? y - 3 : y + 3}L${x + 15} ${trend > 0 ? y - 8 : y + 8}L${x + 19} ${trend > 0 ? y - 3 : y + 3}" fill="none" stroke="${ink}" stroke-width="2"/>` : "");
};
