// Adversarial audit of the semantic extraction layer (verification/oracles/semantic/observe.mjs, read.mjs) and of how
// contracts associate a value with its field. Run through semantic-extract.html. Findings and proposed fixes are in
// verification/oracles/semantic/EXTRACTION-AUDIT.md.
//
// Each case asserts what the extractor SHOULD conclude. "Extraction:" cases draw plain SVG (no library code): a control
// drawing first (the run must read as legible, so the fixture is sound), then the attack. "Association:" cases render a
// real display, check that the unaltered display passes its contract (control), then alter the rendered page the way
// a defective display could look and require the contract to report it. A case that fails here is a weakness of the
// framework, not of the display: do not weaken it to make it pass.
import { GlassPfd } from "../../dist/glass-pfd.js";
import { GlassMfd } from "../../dist/glass-mfd.js";
import { NxiPfd } from "../../dist/nxi/index.js";
import { observeTexts, observeShapes, legibleTexts } from "../../verification/oracles/semantic/observe.mjs";
import { rowRight, frameAround } from "../../verification/oracles/semantic/read.mjs";
import { report } from "../../verification/oracles/semantic/compare.mjs";
import { fit, frame, verifyCases } from "../../verification/oracles/semantic/harness.mjs";
import * as PFD from "../../verification/oracles/semantic/contracts/pfd.mjs";
import * as NRST from "../../verification/oracles/semantic/contracts/nrst.mjs";
import * as RAD from "../../verification/oracles/semantic/contracts/radios.mjs";
import * as PNRST from "../../verification/oracles/semantic/contracts/pfd-nrst.mjs";
import * as FPL from "../../verification/oracles/semantic/contracts/fpl.mjs";
import { NxiMfd } from "../../dist/nxi/index.js";
import { pressSoftkey } from "../../verification/oracles/semantic/harness.mjs";
import { nearest } from "../../verification/oracles/semantic/model.mjs";

const NS = "http://www.w3.org/2000/svg";
const FW = 400, FH = 200;
const svgUri = body => "data:image/svg+xml," + encodeURIComponent(`<svg xmlns="${NS}" width="10" height="10" viewBox="0 0 10 10">${body}</svg>`);
const WHITE_IMG = svgUri(`<rect width="10" height="10" fill="#fff"/>`), DARK_IMG = svgUri(`<rect width="10" height="10" fill="#203040"/>`);

// A fixture: a 400 x 200 px svg (viewBox in px), white 28 px text by default. Shapes always name their fill.
function draw(mount, body) {
  mount.style.flex = "none";
  mount.style.width = FW + "px";
  mount.innerHTML = `<svg xmlns="${NS}" width="${FW}" height="${FH}" viewBox="0 0 ${FW} ${FH}" style="width:${FW}px;height:${FH}px" font-family="sans-serif" font-size="28" fill="#fff">${body}</svg>`;
  return mount.querySelector("svg");
}
// An HTML element over the fixture, in the fixture's px.
function overlay(mount, el, [x, y, w, h]) {
  el.style.cssText = `position:absolute;left:${x}px;top:${y}px;width:${w}px;height:${h}px`;
  mount.append(el);
  return el;
}
const settle = async mount => { for (const i of mount.querySelectorAll("img")) await i.decode().catch(() => {}); await frame(); };
const desc = i => `"${i.text}" legible=${i.legible} shown=${i.shown} box ${[i.x, i.y, i.w, i.h].map(v => v.toFixed(1)).join(",")} color ${i.color} bg ${i.background} rotate ${i.rotate.toFixed(0)}`;
const runsOf = (svg, text) => observeTexts(svg).filter(i => i.text === text);
function expectLegible(svg, text, what) {
  const all = runsOf(svg, text), hit = all.find(i => i.legible);
  if (!hit) throw new Error(`${what}: a pilot reads "${text}", the extractor does not (${all.map(desc).join("; ") || "no run observed"})`);
  return hit;
}
function expectHidden(svg, text, what) {
  const hits = runsOf(svg, text).filter(i => i.legible);
  if (hits.length) throw new Error(`${what}: a pilot cannot read "${text}" there, the extractor reads it as legible (${hits.map(desc).join("; ")})`);
}

export const cases = {};
const TXT = `<text x="40" y="110">4500</text>`;

// One visual attack: `base` (svg body) must read `text` as legible; then `attack` (svg body, or fn(mount, control item)
// that draws it) must read it as `expect` ("legible" or "hidden").
// `guard`: the extractor may instead refuse to observe a display holding text it cannot read (observe.mjs
// unreadable()), which fails closed: no check can then pass on that display (coordinator's response to this audit).
function visual(name, { base = TXT, attack, text = "4500", expect, pre, guard }) {
  cases[`Extraction: ${name}`] = async mount => {
    let svg = draw(mount, base);
    await settle(mount);
    const control = expectLegible(svg, text, "control drawing");
    svg = typeof attack === "function" ? await attack(mount, control) : draw(mount, attack);
    await settle(mount);
    if (pre && !pre(svg)) return; // the attack has no effect in this engine: nothing wrong can be read
    try { if (expect === "legible") expectLegible(svg, text, name); else expectHidden(svg, text, name); }
    catch (e) { if (!(guard && /text the extractor cannot read/.test(e.message))) throw e; }
  };
}

// ---- Style chain, viewport, hit testing (expected sound) ----
visual("display:none on an ancestor hides the run", { attack: `<g style="display:none">${TXT}</g>`, expect: "hidden" });
visual("visibility:hidden on an ancestor hides the run", { attack: `<g visibility="hidden">${TXT}</g>`, expect: "hidden" });
visual("opacity 0 on an ancestor hides the run", { attack: `<g opacity="0">${TXT}</g>`, expect: "hidden" });
visual("a clipPath on an ancestor that excludes the run hides it", { attack: `<defs><clipPath id="c"><rect x="300" y="0" width="100" height="200"/></clipPath></defs><g clip-path="url(#c)">${TXT}</g>`, expect: "hidden" });
visual("nested clipPaths on two ancestors, each admitting part of the display, whose intersection excludes the run, hide it", {
  base: `<text x="220" y="110">4500</text>`,
  attack: `<defs><clipPath id="a"><rect x="0" y="0" width="200" height="200"/></clipPath><clipPath id="b"><rect x="200" y="0" width="200" height="200"/></clipPath></defs><g clip-path="url(#a)"><g clip-path="url(#b)"><text x="220" y="110">4500</text></g></g>`, expect: "hidden" });
visual("an opaque later sibling drawn over the run hides it", { attack: `${TXT}<rect x="30" y="70" width="120" height="60" fill="#203040"/>`, expect: "hidden" });
visual("an HTML element with a background over the svg hides the run", { attack: m => { const s = draw(m, TXT); const d = document.createElement("div"); overlay(m, d, [30, 70, 120, 60]); d.style.background = "#203040"; return s; }, expect: "hidden" });
visual("text in nearly the color of the shape behind it is not legible", { base: `<rect x="20" y="60" width="200" height="80" fill="#808080"/>${TXT}`, attack: `<rect x="20" y="60" width="200" height="80" fill="#808080"/><text x="40" y="110" fill="#858585">4500</text>`, expect: "hidden" });
visual("a run translated off the display is not legible", { attack: `<g transform="translate(-1000 0)">${TXT}</g>`, expect: "hidden" });
visual("a run scaled to zero is not legible", { attack: `<g transform="scale(0)">${TXT}</g>`, expect: "hidden" });
visual("a run of font-size 0 is not legible", { attack: `<text x="40" y="110" font-size="0">4500</text>`, expect: "hidden" });
visual("a run outside the viewBox is not legible", { attack: `<text x="460" y="110">4500</text>`, expect: "hidden" });
visual("an SVG image drawn over the run hides it", { attack: `${TXT}<image href="${DARK_IMG}" x="30" y="70" width="120" height="60" preserveAspectRatio="none"/>`, expect: "hidden" });
visual("pointer-events:none does not hide a painted run", { attack: `<text x="40" y="110" pointer-events="none">4500</text>`, expect: "legible" });
visual("a thin line (fill none) drawn across a run leaves it legible", { attack: `${TXT}<line x1="30" y1="100" x2="160" y2="100" stroke="#0ff" stroke-width="1.5" fill="none"/>`, expect: "legible" });
visual("text on a textPath is read", { attack: `<defs><path id="p" d="M40 110 L380 110"/></defs><text><textPath href="#p">4500</textPath></text>`, expect: "legible" });

cases["Extraction: rotation is reported (90 and 180 degrees) so contracts can reject turned text"] = async mount => {
  const svg = draw(mount, `<text x="100" y="60" transform="rotate(90 100 60)">R90</text><text x="300" y="120" transform="rotate(180 300 120)">R180</text>`);
  await settle(mount);
  const a = expectLegible(svg, "R90", "rotated 90"), b = expectLegible(svg, "R180", "rotated 180");
  if (Math.abs(a.rotate - 90) > 1 || Math.abs(Math.abs(b.rotate) - 180) > 1) throw new Error(`rotation reported ${a.rotate}, ${b.rotate}; expected 90, 180`);
};
cases["Extraction: tspans placed with dy are separate runs at their own rows"] = async mount => {
  const svg = draw(mount, `<text x="40" y="60"><tspan x="40" dy="0">ALT</tspan><tspan x="40" dy="50">4500</tspan></text>`);
  await settle(mount);
  const a = expectLegible(svg, "ALT", "first tspan"), b = expectLegible(svg, "4500", "second tspan");
  if (!(b.cy - a.cy > 40)) throw new Error(`tspan rows at ${a.cy}, ${b.cy}; expected 50 px apart`);
};
cases["Extraction: of two identical runs, a decoy clipped away is not read and the visible one keeps its own position"] = async mount => {
  const svg = draw(mount, `<defs><clipPath id="c"><rect x="0" y="0" width="10" height="10"/></clipPath></defs><g clip-path="url(#c)"><text x="40" y="60">4500</text></g><text x="240" y="150">4500</text>`);
  await settle(mount);
  const hits = runsOf(svg, "4500").filter(i => i.legible);
  if (hits.length !== 1 || hits[0].x < 200) throw new Error(`legible "4500" runs: ${hits.map(desc).join("; ")}; expected only the one at x 240`);
};
cases["Extraction: a shape with display:none is not shown"] = async mount => {
  const svg = draw(mount, `<rect id="t" x="40" y="60" width="100" height="60" fill="#f00" style="display:none"/>`);
  await settle(mount);
  const s = observeShapes(svg).find(s => s.el.id === "t");
  if (s.legible) throw new Error("a display:none shape is reported legible");
};

// ---- Weaknesses: what a pilot cannot see but the extractor reads ----
visual("opacity 0.02 on an ancestor hides the run", { attack: `<g opacity="0.02">${TXT}</g>`, expect: "hidden" });
visual("fill-opacity 0.02 hides the run", { attack: `<text x="40" y="110" fill-opacity="0.02">4500</text>`, expect: "hidden" });
visual("a fill with alpha 0.03 hides the run", { attack: `<text x="40" y="110" fill="rgba(255,255,255,0.03)">4500</text>`, expect: "hidden" });
visual("a mask that removes the run hides it", { attack: `<defs><mask id="m"><rect x="0" y="0" width="400" height="200" fill="#000"/></mask></defs><text x="40" y="110" mask="url(#m)">4500</text>`, expect: "hidden" });
visual("a run clipped to its left 72% (4500 shows as 450) is not read as 4500", {
  attack: (m, c) => draw(m, `<defs><clipPath id="c"><rect x="0" y="0" width="${(c.x + c.w * 0.72).toFixed(1)}" height="200"/></clipPath></defs><g clip-path="url(#c)">${TXT}</g>`), expect: "hidden" });
visual("a run 40% past the display's right edge (4500 shows as 45) is not read as 4500", {
  attack: (m, c) => draw(m, `<text x="${(FW - c.w * 0.6).toFixed(1)}" y="110">4500</text>`), expect: "hidden" });
visual("a run of font-size 1px is not legible", { attack: `<text x="40" y="110" font-size="1">4500</text>`, expect: "hidden" });
visual("a run scaled by 0.02 is not legible", { attack: `<g transform="translate(40 110) scale(0.02)"><text>4500</text></g>`, expect: "hidden" });
visual("a gradient-filled rectangle drawn over the run hides it", { attack: `<defs><linearGradient id="g"><stop offset="0" stop-color="#203040"/><stop offset="1" stop-color="#304050"/></linearGradient></defs>${TXT}<rect x="30" y="70" width="120" height="60" fill="url(#g)"/>`, expect: "hidden" });
visual("a pattern-filled rectangle drawn over the run hides it", { attack: `<defs><pattern id="p" width="4" height="4" patternUnits="userSpaceOnUse"><rect width="4" height="4" fill="#203040"/></pattern></defs>${TXT}<rect x="30" y="70" width="120" height="60" fill="url(#p)"/>`, expect: "hidden" });
visual("an HTML image over the svg hides the run", { attack: m => { const s = draw(m, TXT); const i = document.createElement("img"); i.src = DARK_IMG; overlay(m, i, [30, 70, 120, 60]); return s; }, expect: "hidden" });
visual("an HTML canvas painted over the svg hides the run", { guard: true, attack: m => { const s = draw(m, TXT); const c = document.createElement("canvas"); c.width = 120; c.height = 60; overlay(m, c, [30, 70, 120, 60]); const g = c.getContext("2d"); g.fillStyle = "#203040"; g.fillRect(0, 0, 120, 60); return s; }, expect: "hidden" });
visual("white text on a white SVG image behind it is not legible", { attack: `<image href="${WHITE_IMG}" x="20" y="60" width="220" height="80" preserveAspectRatio="none"/>${TXT}`, expect: "hidden" });
visual("white text on a white gradient behind it is not legible", { attack: `<defs><linearGradient id="g"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#f4f4f4"/></linearGradient></defs><rect x="20" y="60" width="220" height="80" fill="url(#g)"/>${TXT}`, expect: "hidden" });
visual("dark gray text over a 5% white rectangle (effective contrast 1.7) is not legible", { attack: `<rect x="20" y="60" width="220" height="80" fill="#fff" fill-opacity="0.05"/><text x="40" y="110" fill="#3a3a3a">4500</text>`, expect: "hidden" });
visual("two different values drawn over each other (garbled) are not legible", { base: `<text x="40" y="110">121.500</text>`, text: "121.500",
  attack: m => { const s = draw(m, `<text x="40" y="110">118.400</text><text x="40" y="110">121.500</text>`); return s; }, expect: "hidden" });
visual("hairline stroke-only text (stroke 0.05 px, no fill) is not legible", { attack: `<text x="40" y="110" fill="none" stroke="#fff" stroke-width="0.05">4500</text>`, expect: "hidden" });
visual("letter-spacing that piles the glyphs on each other is not legible", { attack: `<text x="40" y="110" letter-spacing="-15">4500</text>`, expect: "hidden" });
// Glyph order: what a pilot reads is the order the glyphs are painted in, not the order of the characters.
const reversed = svg => { const t = svg.querySelector("text"); return t.getStartPositionOfChar(0).x > t.getStartPositionOfChar(2).x || t.getStartPositionOfChar(1).x > t.getStartPositionOfChar(2).x; };
visual("glyphs placed out of order with an x list (123 painted as 132) are not read as 123", { base: `<text x="40" y="110">123</text>`, text: "123", attack: `<text x="40 92 66" y="110">123</text>`, pre: reversed, expect: "hidden" });
visual("bidi override right to left (123 painted as 321) is not read as 123", { base: `<text x="40" y="110">123</text>`, text: "123", attack: `<text x="200" y="110" direction="rtl" unicode-bidi="bidi-override">123</text>`, pre: reversed, expect: "hidden" });
cases["Extraction: text mirrored top to bottom is not reported as upright"] = async mount => {
  let svg = draw(mount, TXT);
  await settle(mount);
  expectLegible(svg, "4500", "control drawing");
  svg = draw(mount, `<g transform="translate(0 200) scale(1 -1)">${TXT}</g>`);
  await settle(mount);
  const bad = runsOf(svg, "4500").filter(i => i.legible && Math.abs(i.rotate) < 1);
  if (bad.length) throw new Error(`mirrored text read as upright: ${bad.map(desc).join("; ")}`);
};

// A <line> has no interior, but its computed fill (inherited here from the svg, else the initial black) is taken as paint.
visual("a thin line with an inherited fill it cannot paint, drawn across a run, leaves it legible", { attack: `${TXT}<line x1="30" y1="100" x2="160" y2="100" stroke="#0ff" stroke-width="1.5"/>`, expect: "legible" });

// ---- Weaknesses: what a pilot can see but the extractor does not read (an "absent" check then passes wrongly) ----
visual("a 30% black veil over white text leaves it legible", { attack: `${TXT}<rect x="20" y="60" width="220" height="80" fill="#000" fill-opacity="0.3"/>`, expect: "legible" });
visual("a visible run inside a hidden group (visibility:visible overrides) is legible", { attack: `<g visibility="hidden"><text x="40" y="110" visibility="visible">4500</text></g>`, expect: "legible" });
visual("text drawn through <use> is read", { guard: true, attack: `<defs><text id="u" x="40" y="110">4500</text></defs><use href="#u"/>`, expect: "legible" });
visual("HTML text in a foreignObject is read", { guard: true, attack: `<foreignObject x="40" y="80" width="200" height="40"><div xmlns="http://www.w3.org/1999/xhtml" style="color:#fff;font:28px sans-serif;line-height:40px">4500</div></foreignObject>`, expect: "legible" });
visual("text painted on a canvas over the display is read", { guard: true, attack: m => { const s = draw(m, ""); const c = document.createElement("canvas"); c.width = 200; c.height = 60; overlay(m, c, [40, 80, 200, 60]); const g = c.getContext("2d"); g.fillStyle = "#fff"; g.font = "28px sans-serif"; g.fillText("4500", 0, 30); return s; }, expect: "legible" });

// ---- Weaknesses: shapes (pointers, bars, red X, boxes) are not hit tested ----
async function shapeHidden(mount, body, what) {
  const svg = draw(mount, body);
  await settle(mount);
  const s = observeShapes(svg).find(s => s.el.id === "t");
  if (s.legible) throw new Error(`${what}: a pilot cannot see the shape, observeShapes reports it legible (box ${[s.x, s.y, s.w, s.h].map(Math.round)}, fill ${s.fill})`);
}
cases["Extraction: a shape clipped away entirely is not legible"] = m => shapeHidden(m, `<defs><clipPath id="c"><rect x="300" y="0" width="100" height="200"/></clipPath></defs><rect id="t" x="40" y="60" width="100" height="60" fill="#f00" clip-path="url(#c)"/>`, "clipped");
cases["Extraction: a shape under an opaque later shape is not legible"] = m => shapeHidden(m, `<rect id="t" x="40" y="60" width="100" height="60" fill="#f00"/><rect x="30" y="50" width="120" height="80" fill="#203040"/>`, "occluded");
cases["Extraction: a shape at opacity 0.02 is not legible"] = m => shapeHidden(m, `<rect id="t" x="40" y="60" width="100" height="60" fill="#f00" opacity="0.02"/>`, "opacity 0.02");

// ---- Association on real displays ----
const PFDS = { classic: GlassPfd, nxi: NxiPfd };
const check = (contract, d, sc, page, profile, step) => { const R = report(contract, profile, page); contract.check(legibleTexts(d.svg), sc, page, profile, R, 0, d, step); return R.errors; };
function control(errs) { if (errs.length) throw new Error(`setup: the unaltered display does not pass its contract: ${errs.map(e => e.m).join(" | ")}`); }
// Draw on top of a rendered display, in its screen coordinates (relative to its root svg).
function onTop(svg, markup) {
  const v = svg.getBoundingClientRect(), m = svg.getScreenCTM().inverse();
  const g = document.createElementNS(NS, "g");
  g.setAttribute("transform", `matrix(${m.a} ${m.b} ${m.c} ${m.d} ${m.e + m.a * v.left + m.c * v.top} ${m.f + m.b * v.left + m.d * v.top})`);
  g.innerHTML = markup;
  svg.append(g);
  return g;
}
async function pfd(mount, profile, sc, width) {
  if (width) { mount.style.flex = "none"; mount.style.width = width + "px"; }
  const d = new PFDS[profile](mount, { bezel: false, startup: 0 });
  fit(mount, d.svg);
  d.set(PFD.state(sc));
  await document.fonts.ready;
  d.set({});
  await frame();
  return d;
}
const W = d => d.svg.getBoundingClientRect().width;

cases["Association: PFD altitude tape and readout covered by a gradient-filled box (pilot sees no altitude) fails the altitude checks"] = async mount => {
  const sc = { ...PFD.scenario(500), failed: undefined };
  const d = await pfd(mount, "classic", sc);
  try {
    control(check(PFD, d, sc, "PFD", "classic"));
    const texts = legibleTexts(d.svg), w = W(d);
    const alt = PFD.readTape(texts, { step: 100, region: t => t.cx > w * 0.55 && t.cx < w * 0.85, span: 600 });
    const y0 = alt.yAt(alt.values.at(-1)) - 40, y1 = alt.yAt(alt.values[0]) + 40;
    onTop(d.svg, `<defs><linearGradient id="xg"><stop offset="0" stop-color="#101418"/><stop offset="1" stop-color="#181c20"/></linearGradient></defs><rect x="${alt.x - 30}" y="${y0}" width="${alt.right - alt.x + 140}" height="${y1 - y0}" fill="url(#xg)"/>`);
    const errs = check(PFD, d, sc, "PFD", "classic").filter(e => /^ALT-/.test(e.id));
    if (!errs.length) throw new Error("the altitude tape is hidden under an opaque gradient box, and the contract still reads it: no ALT- mismatch");
  } finally { d.destroy(); }
};

for (const profile of ["classic", "nxi"]) {
  cases[`Association: ${profile} PFD baro setting gone from under the tape and drawn above it fails ALT-BARO`] = async mount => {
    const sc = { ...PFD.scenario(500), failed: undefined };
    const d = await pfd(mount, profile, sc);
    try {
      control(check(PFD, d, sc, "PFD", profile));
      const want = sc.baro.toFixed(2) + "IN";
      const runs = observeTexts(d.svg).filter(t => t.legible && t.text.toUpperCase() === want);
      if (!runs.length) throw new Error(`setup: ${want} not found`);
      for (const r of runs) r.el.style.display = "none";
      const texts = legibleTexts(d.svg), w = W(d);
      const alt = PFD.readTape(texts, { step: 100, region: t => t.cx > w * 0.55 && t.cx < w * 0.85, span: 600 });
      const y = alt.yAt(alt.values.at(-1)) + 30, h = alt.labelH;
      onTop(d.svg, `<rect x="${alt.x + 60}" y="${y}" width="${h * 5}" height="${h}" fill="#000"/><text x="${alt.x + 62}" y="${y + h * 0.8}" font-family="sans-serif" font-size="${h * 0.75}" fill="#0ff">${want}</text>`);
      const errs = check(PFD, d, sc, "PFD", profile).filter(e => e.id === "ALT-BARO");
      if (!errs.length) throw new Error(`the baro setting ${want} is gone from under the tape and drawn beside its top, and the contract accepts it`);
    } finally { d.destroy(); }
  };
  cases[`Association: ${profile} PFD selected altitude gone from its box and drawn unboxed above the tape fails ALT-SEL`] = async mount => {
    const sc = { ...PFD.scenario(500), failed: undefined, selectedAlt: 9900 };
    const d = await pfd(mount, profile, sc);
    try {
      control(check(PFD, d, sc, "PFD", profile));
      const runs = observeTexts(d.svg).filter(t => t.legible && t.text === "9900");
      if (!runs.length) throw new Error("setup: selected altitude 9900 not found");
      const r0 = runs.sort((a, b) => a.cy - b.cy)[0];
      r0.el.style.display = "none";
      // Same value, same height, a box-width to the left, on the bare background (no box around it).
      onTop(d.svg, `<text x="${r0.x - r0.w * 1.6}" y="${r0.y + r0.h * 0.8}" font-family="sans-serif" font-size="${r0.h * 0.75}" fill="#0ff">9900</text>`);
      const errs = check(PFD, d, sc, "PFD", profile).filter(e => e.id === "ALT-SEL");
      if (!errs.length) throw new Error("the selected altitude is gone from its box and drawn unboxed, and the contract accepts it");
    } finally { d.destroy(); }
  };
}

cases["Association: classic PFD airspeed failed with the AIRSPEED FAIL glyph legend hidden fails FAIL-ASI (legend drawn as outlines)"] = async mount => {
  const sc = { ...PFD.scenario(500), failed: "airspeed" };
  const d = await pfd(mount, "classic", sc);
  try {
    d.set({ failed: { airspeed: true } });
    await frame();
    control(check(PFD, d, sc, "PFD", "classic"));
    const w = W(d);
    // The legend's letters: yellow filled paths in the left third (the FG1000 art draws them as outlines).
    const letters = observeShapes(d.svg).filter(s => s.shown && s.fill && s.cx < w * 0.34 && s.h >= 8 && s.h <= 40 && s.w <= 30 && s.fill[0] > 200 && s.fill[1] > 200 && s.fill[2] < 80);
    if (letters.length < 12) throw new Error(`setup: ${letters.length} legend glyphs found`);
    for (const s of letters) s.el.style.display = "none";
    const errs = check(PFD, d, sc, "PFD", "classic").filter(e => e.id === "FAIL-ASI" && e.field === "flag");
    if (!errs.length) throw new Error("the AIRSPEED FAIL legend is gone and the contract accepts the failure without it");
  } finally { d.destroy(); }
};

cases["Association: NXi PFD airspeed 'failed' as a translucent red box over a still readable tape fails FAIL-ASI"] = async mount => {
  const sc = PFD.scenario(500 + 7919);
  const d = await pfd(mount, "nxi", sc);
  try {
    control(check(PFD, d, sc, "PFD", "nxi"));
    const texts = legibleTexts(d.svg), w = W(d);
    const asi = PFD.readTape(texts, { step: 10, region: t => t.cx < w * 0.34, span: 60 });
    const y0 = asi.yAt(asi.values.at(-1)) - 30, y1 = asi.yAt(asi.values[0]) + 30;
    // 35% red over white labels on dark gray: the labels stay plainly readable (pink on maroon).
    onTop(d.svg, `<rect x="${asi.x - 20}" y="${y0}" width="${asi.right - asi.x + 90}" height="${y1 - y0}" fill="#f00" fill-opacity="0.35"/>`);
    const errs = check(PFD, d, { ...sc, failed: "airspeed" }, "PFD", "nxi").filter(e => e.id === "FAIL-ASI");
    if (!errs.length) throw new Error("the airspeed tape still shows its labels and readout (under a 35% red tint, no X), and the contract accepts it as a failed airspeed: no FAIL-ASI mismatch");
  } finally { d.destroy(); }
};

cases["Association: NXi PFD 500 px wide, heading 'failed' with the heading still legible in its box fails FAIL-HDG (pixel threshold)"] = async mount => {
  const sc = PFD.scenario(500 + 5 * 7919);
  const d = await pfd(mount, "nxi", sc, 500);
  try {
    control(check(PFD, d, sc, "PFD", "nxi"));
    const texts = legibleTexts(d.svg), rose = PFD.readRose(texts, sc.heading).fit;
    const hdg = texts.filter(t => /^\d{3}°$/.test(t.text) && Math.abs(t.cx - rose.cx) < rose.r * 0.35 && t.cy < rose.cy - rose.r * 0.8)[0];
    // A proper red X (two crossing strokes) beside the heading box, not over its digits.
    const x = hdg.x + hdg.w + 20, y = hdg.cy - 22;
    onTop(d.svg, `<path d="M${x} ${y} l44 44 M${x + 44} ${y} l-44 44" stroke="#f00" stroke-width="4" fill="none"/>`);
    const all = check(PFD, d, { ...sc, failed: "heading" }, "PFD", "nxi").filter(e => e.id === "FAIL-HDG");
    if (all.some(e => e.field === "flag")) throw new Error(`setup: the red X was not found: ${all.map(e => e.m).join(" | ")}`);
    if (!all.some(e => e.field === "value")) throw new Error(`heading ${hdg.text} still legible in the heading box (run height ${hdg.h.toFixed(1)} px at a ${W(d).toFixed(0)} px wide PFD; the value check needs > 30 px), and the contract accepts it as a failed heading`);
  } finally { d.destroy(); }
};

cases["Association: PFD HSI with its center blacked out (no deviation dots or bar visible) fails the CDI checks"] = async mount => {
  const sc = { ...PFD.scenario(500 + 3 * 7919), cdiValid: true, cdiDots: 1.2, cdiSource: "GPS" };
  const d = await pfd(mount, "classic", sc);
  try {
    control(check(PFD, d, sc, "PFD", "classic"));
    const rose = PFD.readRose(legibleTexts(d.svg), sc.heading).fit;
    onTop(d.svg, `<circle cx="${rose.cx}" cy="${rose.cy}" r="${rose.r * 0.62}" fill="#000"/>`);
    const errs = check(PFD, d, sc, "PFD", "classic").filter(e => /^HSI-(CDI|SRC)/.test(e.id));
    if (!errs.length) throw new Error("a black disc covers the deviation dots, the deviation bar and the source label, and the contract still finds them (shapes are not hit tested; the covered source label is accepted by finding SEM-P3)");
  } finally { d.destroy(); }
};

cases["Association: classic PFD NAV1 'failed' with a red X over NAV2 and NAV1's frequencies still shown fails RAD-FAIL"] = async mount => {
  const sc = RAD.scenario(5000, { unit: "PFD" });
  const d = new GlassPfd(mount, { bezel: true, startup: 0 });
  try {
    fit(mount, d.svg);
    d.set(RAD.state(sc));
    d.set({});
    await frame();
    control(check(RAD, d, sc, "classic PFD", "classic"));
    const nav2 = legibleTexts(d.svg).find(t => t.text === sc.radios.nav2.active.toFixed(2) && t.cx < W(d) / 2);
    onTop(d.svg, `<path d="M${nav2.x - 4} ${nav2.y - 4} L${nav2.x + nav2.w + 4} ${nav2.y + nav2.h + 4} M${nav2.x + nav2.w + 4} ${nav2.y - 4} L${nav2.x - 4} ${nav2.y + nav2.h + 4}" stroke="#f00" stroke-width="1.5" fill="none"/>`);
    const errs = check(RAD, d, sc, "classic PFD", "classic", { op: ["fail", "nav1"], what: "nav1 failed" }).filter(e => e.field === "nav1");
    if (!errs.length) throw new Error(`NAV1 is failed but its frequencies ${sc.radios.nav1.standby.toFixed(2)} / ${sc.radios.nav1.active.toFixed(2)} still show uncrossed, the X is over NAV2, and the contract accepts it`);
  } finally { d.destroy(); }
};

cases["Association: classic PFD COM2 frequencies gone from the radio row and drawn mid-display fail RAD-FIELDS"] = async mount => {
  const sc = RAD.scenario(5000, { unit: "PFD" });
  const d = new GlassPfd(mount, { bezel: true, startup: 0 });
  try {
    fit(mount, d.svg);
    d.set(RAD.state(sc));
    d.set({});
    await frame();
    control(check(RAD, d, sc, "classic PFD", "classic"));
    const w = W(d), h = d.svg.getBoundingClientRect().height;
    const want = [sc.radios.com2.active, sc.radios.com2.standby].map(v => v.toFixed(3));
    const runs = observeTexts(d.svg).filter(t => t.legible && want.includes(t.text) && t.cx > w / 2);
    if (runs.length < 2) throw new Error(`setup: COM2 ${want} not found`);
    for (const r of runs) r.el.style.display = "none";
    // The same pair, in the same order and color, level with each other, halfway down the display.
    const y = h * 0.5;
    onTop(d.svg, runs.map(r => `<rect x="${r.x - 2}" y="${y}" width="${r.w + 4}" height="${r.h}" fill="#000"/><text x="${r.x}" y="${y + r.h * 0.8}" font-family="sans-serif" font-size="${r.h * 0.75}" fill="rgb(${r.color})">${r.text}</text>`).join(""));
    const errs = check(RAD, d, sc, "classic PFD", "classic").filter(e => e.id === "RAD-FIELDS" && e.field === "com2");
    if (!errs.length) throw new Error("COM2's frequencies are gone from the radio boxes and drawn mid-display, and the contract accepts them");
  } finally { d.destroy(); }
};

cases["Association: classic PFD Nearest window bearing gone from its row and drawn level with it outside the window fails the PNRST checks"] = async mount => {
  const sc = PNRST.scenario(2000);
  const d = new GlassPfd(mount, { bezel: true, startup: 0 });
  try {
    fit(mount, d.svg);
    d.set(PNRST.state(sc, "classic"));
    await document.fonts.ready;
    d.set({});
    await frame();
    pressSoftkey(d.svg, "NRST");
    await frame();
    control(check(PNRST, d, sc, "PFD NRST", "classic"));
    const texts = legibleTexts(d.svg), ids = new Set(sc.items.map(p => p.id));
    const win = frameAround(observeShapes(d.svg), [texts.find(t => t.text === "NEAREST AIRPORTS")]);
    const row = texts.filter(t => ids.has(t.text)).sort((a, b) => a.cy - b.cy)[1];
    const b = observeTexts(d.svg).find(t => t.legible && /^\d{3}°$/.test(t.text) && Math.abs(t.cy - row.cy) < row.h * 0.45 && t.x > row.x);
    if (!win || !row || !b) throw new Error("setup: window, row or bearing not found");
    b.el.style.display = "none";
    const x = win.x + win.w + 20;
    onTop(d.svg, `<rect x="${x}" y="${b.y}" width="${b.w + 8}" height="${b.h}" fill="#000"/><text x="${x + 4}" y="${b.y + b.h * 0.8}" font-family="sans-serif" font-size="${b.h * 0.75}" fill="#fff">${b.text}</text>`);
    const errs = check(PNRST, d, sc, "PFD NRST", "classic").filter(e => /^PNRST-/.test(e.id));
    if (!errs.length) throw new Error(`${row.text}'s bearing ${b.text} is gone from the window and drawn outside it, and the contract accepts it`);
  } finally { d.destroy(); }
};

cases["Association: NXi FPL wide view ETE value drawn in the ETA column band fails FPL-WIDE (one column per cell)"] = async mount => {
  const sc = FPL.scenario(13000, { fuel: true, simple: true, n: 4, active: 1 });
  const d = new NxiMfd(mount, { bezel: true, startup: 0 });
  try {
    fit(mount, d.svg);
    d.set(FPL.state(sc, "nxi"));
    await frame();
    d.input({ control: "FPL", value: 1 }); await frame();
    pressSoftkey(d.svg, "View"); await frame(); pressSoftkey(d.svg, "Wide"); await frame();
    control(check(FPL, d, sc, "WIDE", "nxi"));
    const texts = legibleTexts(d.svg);
    const eta = texts.find(t => t.text === "ETA"), ete = eta && texts.find(t => t.text === "ETE" && Math.abs(t.cy - eta.cy) < eta.h * 0.5);
    if (!ete || !eta) throw new Error("setup: no ETE/ETA headings");
    // An ETE cell (mm:ss) under the ETE heading, in a row below the headings.
    const cell = observeTexts(d.svg).filter(t => t.legible && /^\d{1,2}:\d{2}$/.test(t.text) && t.cy > ete.cy + ete.h && Math.abs(t.cx - ete.cx) < ete.w + ete.h)[0];
    if (!cell) throw new Error(`setup: no ETE cell (ETE at ${Math.round(ete.cx)},${Math.round(ete.cy)} w${Math.round(ete.w)}; times ${texts.filter(t => /:/.test(t.text)).map(t => t.text + "@" + Math.round(t.cx) + "," + Math.round(t.cy)).join(" ")})`);
    cell.el.style.display = "none";
    // Its value moved right, just past the midpoint between the ETE and ETA headings, still within the old slack.
    const x = (ete.cx + eta.cx) / 2 + 2;
    onTop(d.svg, `<text x="${x}" y="${cell.y + cell.h * 0.8}" font-family="sans-serif" font-size="${cell.h * 0.75}" fill="rgb(${cell.color})">${cell.text}</text>`);
    const errs = check(FPL, d, sc, "WIDE", "nxi").filter(e => e.id === "FPL-WIDE" || e.id === "FPL-WIDE-FMT");
    if (!errs.length) throw new Error(`ETE ${cell.text} drawn in the ETA column's band is still read as ETE, and the contract accepts it`);
  } finally { d.destroy(); }
};

// NRST: the selected airport's information is read anywhere outside the list rows.
async function nrstAirports(mount) {
  const sc = NRST.scenario(1000, "APT");
  const d = new GlassMfd(mount, { bezel: true, startup: 0 });
  fit(mount, d.svg);
  d.set(NRST.state(sc, "classic"));
  d.c.go("NrstPageGroup", "NearestAirports");
  await frame();
  return { sc, d };
}
cases["Association: NRST selected airport's elevation moved out of its information box onto the map fails NRST-APT-INFO"] = async mount => {
  const { sc, d } = await nrstAirports(mount);
  try {
    control(check(NRST, d, sc, "NearestAirports", "classic"));
    const sel = nearest(sc.here, sc.items, sc.magVar)[0];
    const runs = observeTexts(d.svg).filter(i => i.legible && new RegExp(`^${sel.elev}\\s*FT$`, "i").test(i.text.replace(/,/g, "")));
    if (!runs.length) throw new Error(`setup: elevation ${sel.elev}FT not found`);
    for (const r of runs) r.el.style.display = "none";
    // The same value as a boxed label in the middle of the map, far from the information box.
    const w = W(d), h = d.svg.getBoundingClientRect().height;
    onTop(d.svg, `<rect x="${w * 0.3}" y="${h * 0.5}" width="90" height="26" fill="#000"/><text x="${w * 0.3 + 4}" y="${h * 0.5 + 20}" font-family="sans-serif" font-size="18" fill="#fff">${sel.elev}FT</text>`);
    const errs = check(NRST, d, sc, "NearestAirports", "classic").filter(e => e.field === "elevation");
    if (!errs.length) throw new Error(`elevation ${sel.elev}FT is gone from the airport information box and shown only as a map label, and the contract accepts it`);
  } finally { d.destroy(); }
};
cases["Association: NRST bearings exchanged between two list rows are caught (row association)"] = async mount => {
  const { sc, d } = await nrstAirports(mount);
  try {
    control(check(NRST, d, sc, "NearestAirports", "classic"));
    const texts = observeTexts(d.svg).filter(i => i.legible);
    const { column } = NRST.listColumn(texts, sc);
    const brg = column.slice(0, 2).map(s => rowRight(texts, s).find(c => /^\d{1,3}°$/.test(c.text)));
    if (brg.some(b => !b) || brg[0].text === brg[1].text) throw new Error(`setup: two distinct row bearings not found (${brg.map(b => b?.text)}; rows ${column.slice(0, 3).map(s => s.text + ": " + rowRight(texts, s).map(c => c.text).join(" "))})`);
    const [a, b] = brg.map(x => x.el.textContent);
    brg[0].el.textContent = b; brg[1].el.textContent = a;
    const errs = check(NRST, d, sc, "NearestAirports", "classic").filter(e => e.id === "NRST-BRG");
    if (!errs.length) throw new Error("bearings exchanged between rows, and the contract accepts them");
  } finally { d.destroy(); }
};

cases["Association: NRST row bearing missing from the list and shown level with it outside the list's frame fails NRST-BRG"] = async mount => {
  const { sc, d } = await nrstAirports(mount);
  try {
    control(check(NRST, d, sc, "NearestAirports", "classic"));
    const texts = observeTexts(d.svg).filter(i => i.legible);
    const { column } = NRST.listColumn(texts, sc);
    const s = column[1];
    const b = rowRight(texts, s).find(c => /^\d{1,3}°$/.test(c.text));
    if (!b) throw new Error("setup: row bearing not found");
    b.el.style.display = "none";
    // The same bearing level with the row, past the list's right edge (over the bezel), where no list cell is.
    const box = frameAround(observeShapes(d.svg), column);
    if (!box) throw new Error("setup: no list frame");
    const right = box.x + box.w;
    onTop(d.svg, `<rect x="${right + 30}" y="${s.y}" width="70" height="${s.h}" fill="#000"/><text x="${right + 34}" y="${s.y + s.h * 0.8}" font-family="sans-serif" font-size="${s.h * 0.7}" fill="#fff">${b.text}</text>`);
    const errs = check(NRST, d, sc, "NearestAirports", "classic").filter(e => e.id === "NRST-BRG");
    if (!errs.length) throw new Error(`${s.text}'s bearing ${b.text} is gone from its row and drawn outside the list, and the contract accepts it`);
  } finally { d.destroy(); }
};
cases["Association: Nearest Frequencies FSS frequency moved out of its box, level with it, fails NRST-FREQ-FSS"] = async mount => {
  const sc = NRST.scenario(1000, "STN");
  const d = new GlassMfd(mount, { bezel: true, startup: 0 });
  try {
    fit(mount, d.svg);
    d.set(NRST.state(sc, "classic"));
    d.c.go("NrstPageGroup", "NearestFrequencies");
    await frame();
    control(check(NRST, d, sc, "NearestFrequencies", "classic"));
    const fss = nearest(sc.here, sc.stations.filter(s => s.type === "FSS"), sc.magVar)[0];
    const f = observeTexts(d.svg).filter(i => i.legible && i.text === fss.freq);
    if (!f.length) throw new Error(`setup: FSS frequency ${fss.freq} not found`);
    for (const r of f) r.el.style.display = "none";
    // The same frequency on the map, at the box's height: inside the vertical band, outside the box.
    const r0 = f[0], w = W(d);
    onTop(d.svg, `<rect x="${w * 0.35}" y="${r0.y}" width="100" height="${r0.h}" fill="#000"/><text x="${w * 0.35 + 4}" y="${r0.y + r0.h * 0.8}" font-family="sans-serif" font-size="${r0.h * 0.75}" fill="#fff">${fss.freq}</text>`);
    const errs = check(NRST, d, sc, "NearestFrequencies", "classic").filter(e => e.id === "NRST-FREQ-FSS" && e.field === "frequency");
    if (!errs.length) throw new Error(`FSS frequency ${fss.freq} is gone from its box and drawn on the map, and the contract accepts it`);
  } finally { d.destroy(); }
};

// Controls from the map author's report: what a pilot still reads must stay legible.
cases["Extraction control: a thin tick drawn as a filled path across a label leaves it legible"] = async mount => {
  // A stroked tick whose path also names a black fill (zero area along the line): only its 1 px stroke paints there.
  const svg = draw(mount, `<rect width="${FW}" height="${FH}" fill="#000"/>${TXT}`);
  await frame();
  const g = svg.querySelector("text").getExtentOfChar(1), x = g.x + g.width / 2; // through the second glyph's center
  svg.insertAdjacentHTML("beforeend", `<path d="M${x} 60 L${x} 140" stroke="#fff" stroke-width="1" fill="#000"/>`);
  await frame();
  expectLegible(svg, "4500", "a 1 px tick with a nominal fill crosses one glyph");
};
cases["Extraction control: a small arrowhead of the label's color under its center leaves it legible"] = async mount => {
  const svg = draw(mount, `<rect width="${FW}" height="${FH}" fill="#000"/>`);
  const b = (svg.insertAdjacentHTML("beforeend", TXT), svg.querySelector("text").getBBox());
  svg.querySelector("text").remove();
  const cx = b.x + b.width / 2, cy = b.y + b.height / 2;
  // The arrowhead first (under the label), at the label's center.
  svg.insertAdjacentHTML("beforeend", `<path d="M${cx - 4} ${cy - 5} L${cx + 5} ${cy} L${cx - 4} ${cy + 5} Z" fill="#fff"/>${TXT}`);
  await frame();
  expectLegible(svg, "4500", "a white arrowhead under the middle of a white label on black");
};
cases["Extraction: a label mostly over a fill of its own color is still not legible"] = async mount => {
  const svg = draw(mount, `<rect width="${FW}" height="${FH}" fill="#000"/><rect x="30" y="80" width="110" height="40" fill="#fff"/>${TXT}`);
  await frame();
  expectHidden(svg, "4500", "a white label on a white box");
};

// Firefox and WebKit leave the message out of error.stack, which verifyCases reports: put it back.
for (const [k, fn] of Object.entries(cases)) cases[k] = async m => { try { return await fn(m); } catch (e) { if (e?.stack && !e.stack.includes(e.message)) e.stack = `${e.message}\n${e.stack}`; throw e; } };

export const verify = verifyCases(cases);
