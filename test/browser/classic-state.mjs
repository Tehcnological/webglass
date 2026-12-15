// Classic PFD and MFD: protective checks for skipping SVG writes whose value has not changed.
// Run: node scripts/browser-check.mjs --page=classic-state.html (after a build). Record the regression pins with
// node scripts/classic-state-baseline.mjs --record (see test/browser/CLASSIC-STATE.md).
//  - "Regression pin" cases compare rendered attributes and geometry after each step of a fixed state sequence with
//    values recorded from the code as it was (test/fixtures/classic-state-baseline.json, per browser engine). A pin
//    failure means the rendering changed, not necessarily that it is wrong: re-record only for an intended change.
//  - "Invariant" cases need no recorded values: whatever the history, a display set to state S renders as a display
//    freshly mounted and set straight to S: in this page, and with the history in one iframe and each reference in a
//    fresh iframe of its own (separate module realms), so a cache shared between instances or kept across a remount shows.
//  - "Structural" cases count MutationObserver records per set() with an unchanged state.
import { GlassMfd, GlassPfd } from "../../dist/glass-pfd.js";

const DIST = new URL("../../dist/glass-pfd.js", import.meta.url).href;
const RECORD = new URLSearchParams(location.search).has("record");
const ua = navigator.userAgent;
// Text geometry depends on the platform's fonts, so the pins are recorded per platform and engine (win32-chromium,
// linux-chromium, ...). CI runs Linux; a local Windows run checks its own recording.
const platform = /Win/.test(navigator.platform) ? "win32" : /Mac/.test(navigator.platform) ? "darwin" : "linux";
export const engine = `${platform}-${/Firefox\//.test(ua) ? "firefox" : /Chrome\//.test(ua) ? "chromium" : "webkit"}`;
/** In record mode the pin and structural cases store what they measured here instead of comparing. */
export const recorded = {};

function check(value, message) {
  if (!value) throw new Error(message);
}

const INSET_ON = 22, INSET_OFF = 21; // bezel spots: softkey 2 (INSET) in the top menu, softkey 1 (OFF) in the INSET menu
const click = (svg, i) => svg.querySelector(`[data-spot="${i}"]`).dispatchEvent(new MouseEvent("click", { bubbles: true, button: 0 }));

// Deterministic states. Air data stays put: the driving fields under test are the ones the planned change touches.
const POINTS = [
  { id: "SALT", lat: 33.45, lon: -111.9, type: "VOR" },
  { id: "IWA", lat: 33.3, lon: -111.65, type: "VOR" },
  { id: "PXR", lat: 33.43, lon: -112.01, type: "FIX" },
];
const PFD_BASE = {
  time: 43200, pitch: 2, roll: 0, slip: 0, ias: 100, tas: 105, alt: 5000, vsi: 0, heading: 90, turnRate: 0, headingBug: 90,
  cdiSource: "NAV1", course: 90, cdiDots: 0, gs: 0.2, oat: 12.5, selectedAlt: 5200, minimums: 4850,
  lat: 33.4, lon: -112, points: POINTS, failed: {}, reversionary: false,
  engine: { rpm: 2300, fuelFlow: 9, oilPressure: 60, oilTemp: 180, egt: 0.6, vacuum: 5, fuelLeft: 20, fuelRight: 18, volts: 28, engineHours: 100 },
};
// A step: a state patch, `at` (go back to the state after step `at`), `ui` (inset on or off through the bezel) or
// `remount` (destroy, then a new display in the same container, set to the current state).
export const PFD_STEPS = [
  { name: "base", patch: {} },
  { name: "pitch", patch: { pitch: 7.5 } },
  { name: "roll left", patch: { roll: -15 } },
  { name: "roll right, pitch down", patch: { roll: 20, pitch: -3 } },
  { name: "roll only", patch: { roll: 12 } },
  { name: "slip right", patch: { slip: 0.6 } },
  { name: "slip left", patch: { slip: -0.4 } },
  { name: "heading", patch: { heading: 123 } },
  { name: "course", patch: { course: 140 } },
  { name: "cdiDots", patch: { cdiDots: 1.2 } },
  { name: "cdiDots past full scale", patch: { cdiDots: -2.6 } },
  { name: "cdiSource NAV2", patch: { cdiSource: "NAV2" } },
  { name: "cdiSource GPS", patch: { cdiSource: "GPS" } },
  { name: "cdiSource OFF", patch: { cdiSource: "OFF" } },
  { name: "cdiSource NAV1", patch: { cdiSource: "NAV1" } },
  { name: "oat", patch: { oat: 3.25 } },
  { name: "oat below -10", patch: { oat: -21 } },
  { name: "glideslope low", patch: { gs: -0.7 } },
  { name: "glideslope lost (NO GS)", patch: { gs: null } },
  { name: "glideslope back", patch: { gs: 0.4 } },
  { name: "turn right", patch: { turnRate: 3 } },
  { name: "turn right past 4 deg/s (arrowhead)", patch: { turnRate: 5 } },
  { name: "turn left", patch: { turnRate: -1.5 } },
  { name: "selectedAlt null", patch: { selectedAlt: null } },
  { name: "selectedAlt back", patch: { selectedAlt: 4900 } },
  { name: "minimums off", patch: { minimums: null } },
  { name: "minimums back", patch: { minimums: 4920 } },
  { name: "map moves", patch: { lat: 33.45, lon: -111.95, heading: 131, points: POINTS.slice(0, 2) } },
  { name: "back to the cdiDots step", at: 9 },
  { name: "attitude failed", patch: { failed: { attitude: true } } },
  { name: "attitude recovered, roll changed", patch: { failed: {}, roll: -8 } },
  { name: "heading failed", patch: { failed: { heading: true } } },
  { name: "heading recovered", patch: { failed: {} } },
  { name: "air data failed", patch: { failed: { airspeed: true, altitude: true, vsi: true } } },
  { name: "air data recovered", patch: { failed: {} } },
  { name: "nav1 failed", patch: { failed: { nav1: true } } },
  { name: "nav1 recovered", patch: { failed: {} } },
  { name: "reversionary on", patch: { reversionary: true } },
  { name: "unusual attitude in reversionary", patch: { pitch: 35 } },
  { name: "attitude normal", patch: { pitch: 4 } },
  { name: "reversionary off", patch: { reversionary: false } },
  { name: "inset off", ui: false },
  { name: "inset on", ui: true },
  // Pitch, roll and slip as a new display first draws them: a cache shared across instances would skip that first draw.
  { name: "level attitude (a new display's first values)", patch: { pitch: 0, roll: 0, slip: 0 } },
  { name: "destroy and remount", remount: true },
  { name: "roll after remount", patch: { roll: 10 } },
  { name: "back to base", at: 0 },
];

const MFD_BASE = {
  time: 43200, heading: 90, track: 92, groundspeed: 110, lat: 33.4, lon: -112, range: 10, points: POINTS, failed: {},
  engine: { rpm: 2300, fuelFlow: 9, oilPressure: 60, oilTemp: 180, egt: 0.6, vacuum: 5, fuelLeft: 20, fuelRight: 18, volts: 28, engineHours: 100 },
};
const eng = (e) => ({ engine: { ...MFD_BASE.engine, ...e } });
export const MFD_STEPS = [
  { name: "base", patch: {} },
  { name: "rpm", patch: eng({ rpm: 2550 }) },
  { name: "fuel flow, oil", patch: eng({ rpm: 2550, fuelFlow: 12.5, oilPressure: 75, oilTemp: 200 }) },
  { name: "egt, vacuum", patch: eng({ rpm: 2550, fuelFlow: 12.5, oilPressure: 75, oilTemp: 200, egt: 0.8, vacuum: 4.5 }) },
  { name: "fuel quantity", patch: eng({ fuelLeft: 7, fuelRight: 26 }) },
  { name: "heading", patch: { heading: 200, track: 205 } },
  { name: "map moves", patch: { lat: 33.46, lon: -111.93 } },
  { name: "range", patch: { range: 5 } },
  { name: "back to the fuel flow step", at: 2 },
  { name: "heading failed", patch: { failed: { heading: true } } },
  { name: "heading recovered", patch: { failed: {} } },
  { name: "engine stopped (a new display's first values)", patch: { engine: { ...MFD_BASE.engine, rpm: 0, fuelFlow: 0, oilPressure: 0, oilTemp: 0, egt: 0, vacuum: 0, fuelLeft: 0, fuelRight: 0 } } },
  { name: "destroy and remount", remount: true },
  { name: "rpm after remount", patch: eng({ rpm: 1900 }) },
  { name: "back to base", at: 0 },
];

// Elements the planned change touches, by how to find them in a display's svg.
const byId = (id) => (svg) => svg.querySelector(`[id="${id}"]`);
const PFD_PINS = {
  Horizon: byId("PFDInstrumentsHorizon"),
  bankPointer: byId("PFDInstrumentsbankPointer"),
  SlipSkid: byId("PFDInstrumentsSlipSkid"),
  "glass-ladder clip": (svg) => svg.querySelector('clipPath[id^="glass-ladder-"] path'),
  Rose: byId("PFDInstrumentsRose"),
  CDI: byId("PFDInstrumentsCDI"),
  "NAV1-CDI": byId("PFDInstrumentsNAV1-CDI"),
  "NAV2-CDI": byId("PFDInstrumentsNAV2-CDI"),
  "GPS-CDI": byId("PFDInstrumentsGPS-CDI"),
  OAT: byId("PFDInstrumentsOAT"),
  "PFD-Map": byId("PFDInstrumentsPFD-Map"),
  VDI: byId("PFDInstrumentsVDI"),
  "GS-ILS": byId("PFDInstrumentsGS-ILS"),
  // The turn rate trend vector and its arrowhead, added beside the roll scale (GlassPfd.updateTurnRate).
  "aircraftSymbol trend": (svg) => svg.querySelector('[id="PFDInstrumentsaircraftSymbol"] > path[stroke-width="5"]:not([id])'),
  "aircraftSymbol arrow": (svg) => svg.querySelector('[id="PFDInstrumentsaircraftSymbol"] > path[stroke-width="5"]:not([id])')?.nextElementSibling,
  SelectedALT: byId("PFDInstrumentsSelectedALT"),
  "SelectedALT-text": byId("PFDInstrumentsSelectedALT-text"),
  "SelectedALT-bug": byId("PFDInstrumentsSelectedALT-bug"),
  "minimums bug": (svg) => {
    const bug = svg.querySelector('[id="PFDInstrumentsSelectedALT-bug"]');
    return [...bug.parentNode.parentNode.children].find((c) => !c.id && c.tagName === bug.tagName);
  },
};
const MFD_PINS = Object.fromEntries([
  ...["FuelFlowPointer", "OilPressurePointer", "OilTempPointer", "EGTPointer", "EGTCylinder", "VacPointer", "LeftFuelPointer", "RightFuelPointer", "RPMPointer"].map((id) => [id, byId("EIS" + id)]),
  ["NavigationMapLegend", byId("NavigationMapLegend")],
  ["map layer", (svg) => svg.querySelector('[id="NavigationMapLegend"] > g')],
]);

const norm = (s) => s?.replace(/glass-(d|ladder-|clip-)\d+/g, "glass-$1N") ?? null;
const round = (v) => Math.round(v * 100) / 100;

function rendered(e) {
  const view = e.ownerDocument.defaultView;
  for (let n = e; n && n.nodeType === 1; n = n.parentNode) if (view.getComputedStyle(n).display === "none") return false;
  return true;
}

/** The element's bounding box in the root svg's user units, through getScreenCTM; null when not rendered. */
function box(e, svg) {
  if (!rendered(e)) return null;
  const b = e.getBBox(), m = svg.getScreenCTM().inverse().multiply(e.getScreenCTM());
  const pts = [[b.x, b.y], [b.x + b.width, b.y], [b.x, b.y + b.height], [b.x + b.width, b.y + b.height]].map(([x, y]) => new DOMPoint(x, y).matrixTransform(m));
  const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)].map(round);
}

function pins(svg, list) {
  const out = {};
  for (const [name, find] of Object.entries(list)) {
    const e = find(svg);
    if (!e) { out[name] = null; continue; }
    const view = e.ownerDocument.defaultView, cs = view.getComputedStyle(e);
    out[name] = {
      transform: norm(e.getAttribute("transform")), d: e.getAttribute("d"), fill: e.getAttribute("fill"),
      display: e.style.display, computedFill: norm(cs.fill), shown: rendered(e), box: box(e, svg),
    };
  }
  return out;
}

// Pre-existing history dependence in the current code, not caused by the planned change: Page.tf caches an element's
// rotation center (its bounding box center) the first time it rotates without an explicit center. The CDI group's box
// depends on which course pointer is showing then, so its center depends on the CDI source at its first non-zero
// rotation. The invariants compare the CDI's rotation angle only; the regression pins still hold its exact transform.
// See test/browser/CLASSIC-STATE.md, "Findings".
const CENTER_CACHED = new Set(["PFDInstrumentsCDI"]);
const angleOnly = (v) => v.replace(/rotate\(([^ )]+) [^)]*\)/g, "rotate($1)");
// The text glide (page.ts TEXT_GLIDE) rotates moving text by 0.05 degrees about a center measured from the text's box,
// which depends on whether the display's font had loaded when first measured. At 0.05 degrees a center that differs by
// a few units moves nothing by more than a thousandth of a pixel, so the invariants drop the center of such rotations.
const glideOnly = (v) => v.replace(/rotate\((-?0\.05) [^)]*\)/g, "rotate($1)");

/** Everything rendered in the screen group: per element, its attributes (style as computed display, fill, stroke,
 * opacity) and its own text. A subtree that is not rendered is one entry. */
function snapshot(svg) {
  const screen = svg.querySelector(".webglass-screen") ?? svg;
  const view = svg.ownerDocument.defaultView, out = new Map();
  const walk = (e, key) => {
    const cs = view.getComputedStyle(e);
    if (cs.display === "none") { out.set(key, "hidden"); return; }
    const attrs = [...e.attributes].filter((a) => a.name !== "style")
      .map((a) => `${a.name}=${norm(a.name !== "transform" ? a.value : CENTER_CACHED.has(e.id) ? angleOnly(a.value) : glideOnly(a.value))}`).sort();
    const text = [...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.data).join("");
    out.set(key, norm(`${e.tagName} ${attrs.join(" ")} | fill=${cs.fill} stroke=${cs.stroke} opacity=${cs.opacity} vis=${cs.visibility} | ${text}`));
    [...e.children].forEach((c, i) => walk(c, `${key}/${i}`));
  };
  walk(screen, "screen");
  return out;
}

function diff(a, b, limit = 6) {
  const out = [];
  for (const k of new Set([...a.keys(), ...b.keys()])) {
    if (a.get(k) !== b.get(k)) out.push(`  ${k}\n    got:  ${a.get(k) ?? "(missing)"}\n    want: ${b.get(k) ?? "(missing)"}`);
    if (out.length >= limit) break;
  }
  return out;
}

function pinDiff(got, want) {
  const out = [];
  for (const name of Object.keys({ ...got, ...want })) {
    const g = got[name], w = want[name];
    if (!g || !w) { if (g !== w) out.push(`${name}: ${JSON.stringify(g)} vs ${JSON.stringify(w)}`); continue; }
    for (const k of Object.keys(w)) {
      if (k === "box") {
        const bad = (g.box === null) !== (w.box === null) || (g.box && g.box.some((v, i) => Math.abs(v - w.box[i]) > 0.05));
        if (bad) out.push(`${name}.box: ${JSON.stringify(g.box)} want ${JSON.stringify(w.box)}`);
      } else if (g[k] !== w[k]) out.push(`${name}.${k}: ${JSON.stringify(g[k])} want ${JSON.stringify(w[k])}`);
    }
  }
  return out;
}

// One run of a display through a step list. `make(container)` mounts a display; `ui` applies bezel actions after a
// mount. After each mount the display's font face settles before the first set(), as in `fresh`.
async function* run(steps, base, make, container, ui = () => {}) {
  const win = container.ownerDocument.defaultView;
  const mount = async () => {
    const unit = make(container);
    await win.document.fonts.ready;
    await new Promise((ok) => win.requestAnimationFrame(ok));
    return unit;
  };
  let unit = await mount(), inset = true, state = { ...base }, history = [];
  ui(unit, inset);
  for (const [i, step] of steps.entries()) {
    if (step.at !== undefined) state = { ...history[step.at] };
    else if (step.ui !== undefined) {
      click(unit.svg, step.ui ? INSET_ON : INSET_OFF);
      inset = step.ui;
    } else if (step.remount) {
      unit.destroy();
      unit = await mount();
      ui(unit, inset);
    } else state = { ...state, ...step.patch };
    unit.set(state);
    history.push(state);
    yield { i, step, unit, state, inset };
  }
  unit.destroy();
}

const pfdOpts = { startup: 0, bezel: true };
const makePfd = (Pfd = GlassPfd) => (c) => new Pfd(c, pfdOpts);
const pfdUi = (unit, inset) => inset && click(unit.svg, INSET_ON);
const makeMfd = (Mfd = GlassMfd) => (c) => new Mfd(c, {});

async function fixture() {
  if (RECORD) return null;
  const r = await fetch(new URL("../fixtures/classic-state-baseline.json", import.meta.url));
  check(r.ok, "missing test/fixtures/classic-state-baseline.json: run node scripts/classic-state-baseline.mjs --record");
  const all = await r.json();
  check(all[engine], `no recorded baseline for ${engine}: run node scripts/classic-state-baseline.mjs --record --browser=${engine}`);
  return all[engine];
}

async function pinCase(mount, key, steps, base, make, list, ui) {
  const want = (await fixture())?.[key];
  const got = [];
  for await (const { step, unit } of run(steps, base, make, mount, ui)) got.push({ step: step.name, pins: pins(unit.svg, list) });
  if (RECORD) return void (recorded[key] = got);
  check(want?.length === got.length, `${key}: ${got.length} steps, baseline has ${want?.length}`);
  const bad = [];
  got.forEach((g, i) => {
    check(want[i].step === g.step, `${key}: step ${i} is "${g.step}", baseline "${want[i].step}": re-record`);
    for (const d of pinDiff(g.pins, want[i].pins)) bad.push(`step ${i} (${g.step}): ${d}`);
  });
  check(!bad.length, `${bad.length} pinned values changed:\n` + bad.slice(0, 12).join("\n"));
}

/** Loads the screen font in a document, and keeps it loaded, before anything is measured: text boxes set rotation
 * centers, the reversionary layout and map label boxes. Each display carries its own @font-face, and a display mounted
 * with no other display on the page measures its first text before its font face is ready (see CLASSIC-STATE.md,
 * "Findings"). So a display of the other kind (`Other`) stays mounted off screen for the whole run. It shares no element
 * with the displays under test, so it cannot answer for them from any cache keyed by element or id. */
async function warm(win, Other) {
  const box = win.document.body.appendChild(win.document.createElement("div"));
  box.style.cssText = "position:absolute;left:-3000px;top:0;width:1100px";
  new Other(box, { startup: 0 });
  await win.document.fonts.load('18px "Saira Semi Condensed"');
  await win.document.fonts.ready;
  await new Promise((ok) => win.requestAnimationFrame(ok));
}

/** A module realm: an iframe with its own copy of the modules, sharing no module state with this page or another realm. */
async function realm(root, other) {
  const frame = root.appendChild(document.createElement("iframe"));
  frame.style.cssText = "width:1200px;height:1200px;border:0"; // no scrollbar: text measures at the same scale as here
  frame.srcdoc = `<!doctype html><meta charset="utf-8"><head></head><body style="margin:0;font:13px monospace"><script type="module">window.mod = await import(${JSON.stringify(DIST)});</script>`;
  await new Promise((ok) => frame.addEventListener("load", ok, { once: true }));
  for (let t = 0; !frame.contentWindow.mod; t++) {
    check(t < 200, "reference realm did not load");
    await new Promise((ok) => setTimeout(ok, 25));
  }
  await warm(frame.contentWindow, frame.contentWindow.mod[other]);
  return frame;
}

/** Fresh display set straight to `state`, with the inset as `inset`: its snapshot. Between the mount (whose first draw
 * is the defaults) and the first set(), the display's own font face settles, as it would on a page that already had a
 * display: map label boxes measured mid-load are kept (see CLASSIC-STATE.md, "Findings"). */
async function fresh(container, make, state, ui, inset) {
  const unit = make(container);
  const win = container.ownerDocument.defaultView;
  await win.document.fonts.ready;
  await new Promise((ok) => win.requestAnimationFrame(ok));
  ui(unit, inset);
  unit.set(state);
  const s = snapshot(unit.svg);
  unit.destroy();
  return s;
}

// `kind`: "pfd" or "mfd". Same page: the history display and each step's fresh reference share this page's modules.
// Realms: the history display runs in one iframe and each step's reference in a fresh iframe of its own, prepared the
// same way, so the reference's modules have drawn nothing before it: a cache shared across instances (or one that
// survives destroy and remount) shows as a difference, which in a shared realm it might not.
async function historyCase(mount, steps, base, kind, ui, inFrame) {
  const other = kind === "pfd" ? "GlassMfd" : "GlassPfd";
  const maker = (win) => (kind === "pfd" ? makePfd(win.mod.GlassPfd) : makeMfd(win.mod.GlassMfd));
  const box = (win) => {
    const b = win.document.body.appendChild(win.document.createElement("div"));
    b.style.width = "1100px";
    return b;
  };
  const frames = inFrame ? await Promise.all(steps.map(() => realm(mount, other))) : [];
  const home = inFrame ? (await realm(mount, other)).contentWindow : null;
  const make = inFrame ? maker(home) : kind === "pfd" ? makePfdHere : makeMfdHere;
  const local = mount.appendChild(document.createElement("div"));
  const host = inFrame ? box(home) : mount.appendChild(document.createElement("div"));
  const bad = [];
  for await (const { i, step, unit, state, inset } of run(steps, base, make, host, ui)) {
    let want;
    if (inFrame) {
      const w = frames[i].contentWindow;
      want = await fresh(box(w), maker(w), state, ui, inset);
      frames[i].remove();
    } else want = await fresh(local, make, state, ui, inset);
    const got = snapshot(unit.svg);
    const d = diff(got, want);
    if (d.length) bad.push(`step ${i} (${step.name}) differs from a fresh display set to the same state:\n${d.join("\n")}`);
    unit.set({});
    const again = diff(snapshot(unit.svg), want);
    if (again.length) bad.push(`step ${i} (${step.name}) after one more unchanged set():\n${again.join("\n")}`);
    if (bad.length >= 3) break;
  }
  for (const f of frames) f.remove();
  check(!bad.length, bad.join("\n"));
}
const makePfdHere = makePfd();
const makeMfdHere = makeMfd();

// MutationObserver records over one set() with an unchanged state, after warming up.
function idleMutations(unit, calls = 4) {
  const obs = new MutationObserver(() => {});
  obs.observe(unit.svg, { attributes: true, childList: true, characterData: true, subtree: true });
  const counts = [];
  for (let i = 0; i < calls; i++) {
    obs.takeRecords();
    unit.set({});
    counts.push(obs.takeRecords().length);
  }
  obs.disconnect();
  return counts;
}

const settle = async () => {
  await document.fonts.ready;
  await new Promise((ok) => requestAnimationFrame(ok));
};

async function mutationCase(key, measure) {
  const want = (await fixture())?.mutations?.[key];
  const got = await measure();
  if (RECORD) return void ((recorded.mutations ??= {})[key] = got);
  check(want, `${key}: no recorded count`);
  check(JSON.stringify(got) === JSON.stringify(want), `${key}: mutation records per unchanged set() ${JSON.stringify(got)}, baseline ${JSON.stringify(want)}`);
}

export const cases = {
  async "Regression pin: Classic PFD written elements across the state sequence"(mount) {
    await pinCase(mount, "pfd", PFD_STEPS, PFD_BASE, makePfdHere, PFD_PINS, pfdUi);
  },
  async "Regression pin: Classic MFD written elements across the state sequence"(mount) {
    await pinCase(mount, "mfd", MFD_STEPS, MFD_BASE, makeMfdHere, MFD_PINS);
  },
  async "Invariant: Classic PFD renders each state as a fresh display set to it (same page)"(mount) {
    await historyCase(mount, PFD_STEPS, PFD_BASE, "pfd", pfdUi, false);
  },
  async "Invariant: Classic PFD in one module realm renders each state as a fresh display in a fresh realm"(mount) {
    await historyCase(mount, PFD_STEPS, PFD_BASE, "pfd", pfdUi, true);
  },
  async "Invariant: Classic MFD renders each state as a fresh display set to it (same page)"(mount) {
    await historyCase(mount, MFD_STEPS, MFD_BASE, "mfd", () => {}, false);
  },
  async "Invariant: Classic MFD in one module realm renders each state as a fresh display in a fresh realm"(mount) {
    await historyCase(mount, MFD_STEPS, MFD_BASE, "mfd", () => {}, true);
  },
  // Structural. These assert today's measured counts so they pass on the current code. Once the change that skips
  // unchanged writes lands, replace each expected count with zero (an unchanged state then mutates nothing).
  async "Structural: Classic PFD mutation records per unchanged set() (baseline count; zero once optimized)"(mount) {
    await mutationCase("pfd", async () => {
      const out = {};
      for (const [name, patch] of Object.entries({ base: {}, "unusual attitude, reversionary, no glideslope": { pitch: 35, reversionary: true, gs: null } })) {
        const unit = makePfdHere(mount);
        await settle();
        pfdUi(unit, true);
        unit.set({ ...PFD_BASE, ...patch });
        await settle();
        out[name] = idleMutations(unit);
        unit.destroy();
      }
      return out;
    });
  },
  async "Structural: Classic MFD mutation records per unchanged set() (baseline count; zero once optimized)"(mount) {
    await mutationCase("mfd", async () => {
      const unit = makeMfdHere(mount);
      await settle();
      unit.set(MFD_BASE);
      await settle();
      const out = { base: idleMutations(unit) };
      unit.destroy();
      return out;
    });
  },
};

export async function verify(root) {
  await warm(window, GlassMfd);
  const results = [];
  for (const [test, fn] of Object.entries(cases)) {
    const mount = document.createElement("div");
    root.replaceChildren(mount);
    try {
      await fn(mount);
      results.push({ test });
    } catch (error) {
      results.push({ test, error: `${error?.message ?? error}\n${error?.stack ?? ""}` }); // WebKit stacks omit the message
    }
  }
  return results;
}
