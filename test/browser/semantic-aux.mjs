// Semantic AUX cases (verification/oracles/semantic/contracts/aux-pages.mjs), on both MFD profiles. Run through semantic-aux.html.
// Pages are opened through the controller's page selection; settings the guide has the pilot make (time format and
// offset, data bar fields, GPS CDI, nearest airport criteria) are made with the bezel knobs, finding each field by
// the cursor's highlight as a pilot does. Utility's timers run in real time, so its case waits between steps.
import { GlassMfd } from "../../dist/glass-mfd.js";
import { NxiMfd } from "../../dist/nxi/index.js";
import { evaluate, SEEDS, SURVEY, frame, verifyCases } from "../../verification/oracles/semantic/harness.mjs";
import { legibleTexts, observeShapes } from "../../verification/oracles/semantic/observe.mjs";
import { report } from "../../verification/oracles/semantic/compare.mjs";
import * as AUX from "../../verification/oracles/semantic/contracts/aux-pages.mjs";

const MFD = { classic: GlassMfd, nxi: NxiMfd };
const wait = ms => new Promise(r => setTimeout(r, ms));
const up = s => s.toUpperCase();

// Navigation (not checking) reads the text quickly, without the legibility tests: the cursor's highlight is the
// text drawn dark on the cyan bar.
function quick(d) {
  const v = d.svg.getBoundingClientRect();
  return [...d.svg.querySelectorAll("text")].flatMap(t => {
    const r0 = t.getBoundingClientRect();
    if (!(r0.width > 0)) return [];
    const spans = [...t.children].filter(c => c.localName === "tspan" && ["x", "y", "dx", "dy"].some(a => c.hasAttribute(a)));
    return (spans.length ? spans : [t]).map(el => {
      const r = el === t ? r0 : el.getBoundingClientRect();
      const text = el.textContent.replace(/\s+/g, " ").trim();
      if (!text || !(r.width > 0) || (el.checkVisibility && !el.checkVisibility({ opacityProperty: true, visibilityProperty: true }))) return null;
      // Whether it sits on the cursor: computed only when asked.
      return { el, text, x: r.left - v.left, w: r.width, h: r.height, cy: r.top - v.top + r.height / 2, get dark() { return /^rgb\(0, 0, 0\)$/.test(getComputedStyle(el).fill) && onCyan(el, r); } };
    }).filter(Boolean);
  });
}
// The first painted shape under the text's center is the cursor's cyan bar.
function onCyan(el, r) {
  for (const n of document.elementsFromPoint(r.left + r.width / 2, r.top + r.height / 2)) {
    if (n === el || el.contains(n) || n.contains(el) || !(n instanceof SVGGeometryElement)) continue;
    const m = /rgb\((\d+), (\d+), (\d+)\)/.exec(getComputedStyle(n).fill);
    if (m) return +m[1] < 120 && +m[2] > 150 && +m[3] > 150;
  }
  return false;
}
const highlighted = d => quick(d).filter(t => /^rgb\(0, 0, 0\)$/.test(getComputedStyle(t.el).fill) && t.dark);
// The cursor on or off, whatever state a previous step left it in.
async function cursor(d, on) { for (let i = 0; i < 2 && (highlighted(d).length > 0) !== on; i++) await press(d, "FMS_CRSR"); }
// The display redraws synchronously on input, so navigation reads the page without waiting for a frame; the checks
// (harness and Utility timeline) wait for one before reading.
async function press(d, control, value = 1, n = 1) { for (let i = 0; i < n; i++) d.input({ control, value }); }

// Value of the row labelled `names` (first run to its right).
function rowValue(d, names) {
  const t = quick(d);
  const lab = t.find(x => names.includes(up(x.text)));
  if (!lab) return null;
  return t.filter(x => Math.abs(x.cy - lab.cy) <= Math.max(x.h, lab.h) * 0.45 && x.x > lab.x + lab.w * 0.5).sort((a, b) => a.x - b.x)[0] ?? null;
}
// Move the cursor (already on) with the large knob until it sits on the row labelled `names`.
async function focus(d, names) {
  for (let i = 0; i < 30; i++) {
    const v = rowValue(d, names);
    if (v?.dark) return true;
    await press(d, "FMS_OUTER");
  }
  return false;
}
// Turn the small knob until the focused row reads `want`: one way to the end of the list, then the other. The
// value's own text node is reread while it stays in the page (cheaper than reading the whole display).
async function dial(d, names, want) {
  let node = rowValue(d, names)?.el;
  const read = () => { if (!node?.isConnected) node = rowValue(d, names)?.el; return up(node?.textContent.replace(/\s+/g, " ").trim() ?? ""); };
  for (const dir of [1, -1]) {
    let last = read();
    for (let i = 0; i < 30 && !want.test(last); i++) {
      await press(d, "FMS_INNER", dir);
      const now = read();
      if (now === last) break;
      last = now;
    }
    if (want.test(last)) return true;
  }
  return false;
}

// System time: format and offset as the scenario asks, read back as the pilot sees them.
async function setClock(d, sc) {
  d.c.go("AuxPageGroup", "SystemSetup");
  await frame();
  await cursor(d, true);
  if (await focus(d, ["TIME FORMAT"])) {
    await dial(d, ["TIME FORMAT"], new RegExp(`^${sc.timeFormat}$`, "i"));
    await press(d, "ENT");
    if (!/UTC/.test(sc.timeFormat) && await focus(d, ["TIME OFFSET"])) {
      await press(d, "FMS_INNER", Math.sign(sc.offsetClicks), Math.abs(sc.offsetClicks));
      await press(d, "ENT");
    }
  }
  await cursor(d, false);
  const fmt = rowValue(d, ["TIME FORMAT"])?.text ?? "", off = rowValue(d, ["TIME OFFSET"])?.text ?? "";
  const m = /^([+-])?(\d{1,2}):(\d{2})$/.exec(off);
  sc.clock = { format: fmt, offsetMin: m ? (m[1] === "-" ? -1 : 1) * (+m[2] * 60 + +m[3]) : 0 };
}

const observeAll = svg => Object.assign(legibleTexts(svg), { shapes: observeShapes(svg) });

// Opening a case's page, after the settings it needs.
const OPEN = {
  async DataBar(d, sc) {
    await cursor(d, true);
    for (let i = 0; i < 4; i++) {
      const names = [`FIELD ${i + 1}`];
      if (!await focus(d, names)) continue;
      await dial(d, names, new RegExp(`^${sc.fields[i]}$`));
      await press(d, "ENT");
    }
    await cursor(d, false);
  },
  async GpsCdi(d, sc) {
    await cursor(d, true);
    const names = ["SELECTED", "FORMAT ALLOWED"];
    if (await focus(d, names)) { await dial(d, names, sc.cdi === "AUTO" ? /^AUTO$/ : new RegExp(`^${sc.cdi.replace(".", "\\.")}0?\\s*NM$`)); await press(d, "ENT"); }
    await cursor(d, false);
  },
  async NearestCriteria(d, sc) {
    await cursor(d, true);
    const surf = ["RNWY SURFACE", "RUNWAY SURFACE"], len = ["MIN LENGTH", "MINIMUM LENGTH"];
    if (await focus(d, surf)) { await dial(d, surf, new RegExp(`^${sc.surface.replace("/", "\\/")}$`)); await press(d, "ENT"); }
    if (await focus(d, len)) { await press(d, "FMS_INNER", 1, sc.minLengthClicks); await press(d, "ENT"); }
    await cursor(d, false);
    const s = up(rowValue(d, surf)?.text ?? ""), l = /^(\d+)\s*FT$/.exec(up(rowValue(d, len)?.text ?? "").replace(/,/g, ""));
    sc.criteria = l ? { surface: s, minLen: +l[1] } : null;
    d.c.go("NrstPageGroup", "NearestAirports");
    await frame();
  },
};

function makeOpen(key) {
  return async (d, sc) => {
    await setClock(d, sc);
    d.c.go("AuxPageGroup", AUX.PAGES[key].page);
    await frame();
    await OPEN[key]?.(d, sc);
  };
}

export const cases = {};
// Not-a-number inputs make the displays log SVG attribute errors (findings SEM-AUX-F22, SEM-AUX-F23), which fail the
// runner page however the checks come out. Those two cases run with ?invalid, so the page stays usable as a gate.
const INVALID = typeof location !== "undefined" && new URLSearchParams(location.search).has("invalid");
const TITLES = {
  TripPlanning: "Trip Planning shows the active plan's remaining segment and each leg with DTK, distance, ETE, ETA, sunrise and sunset, and the fuel statistics, computed from the aircraft and plan (generated scenarios)",
  TripPlanningManual: "Trip Planning in manual mode computes the statistics, density altitude and true airspeed from the pilot's inputs, and AUTO returns to the sensors",
  DataBar: "the data bar fields chosen in System Setup show bearing, distance, track, fuel and host values for the active waypoint, and follow a new aircraft state",
  SystemSetup: "System Setup shows the date and time in the chosen format and offset, the variation, and the default units, CDI and nearest airport settings",
  GpsCdi: "System Setup's GPS CDI selection and the system CDI it allows",
  NearestCriteria: "System Setup's nearest airport runway criteria filter the Nearest Airports page",
  GPSStatus: "GPS Status shows the solution, position, UTC time, altitude, speed and track, and the receiver softkeys",
  SystemStatus: "System Status lists each LRU with a green check, software versions and database information",
};
// Seeds per case: few enough for the runner's 300 s page limit in WebKit; ?survey runs four times as many.
const SEEDN = Object.fromEntries(Object.entries({ TripPlanning: 4, TripPlanningManual: 2, DataBar: 2, SystemSetup: 1, GpsCdi: 2, NearestCriteria: 2, GPSStatus: 1, SystemStatus: 1 }).map(([k, n]) => [k, SURVEY ? n * 4 : n]));

for (const profile of ["classic", "nxi"]) {
  for (const key of Object.keys(TITLES)) {
    const base = { create: mount => new MFD[profile](mount, { bezel: true, startup: 0 }), profile, contract: AUX, page: key, open: makeOpen(key), shrinkKeys: [], observe: key === "SystemStatus" ? observeAll : legibleTexts };
    cases[`Semantic AUX: ${profile} ${TITLES[key]}`] = mount => evaluate({ ...base, mount, seeds: SEEDS(SEEDN[key], 3000), make: seed => AUX.scenario(seed, key) });
  }
  const tp = { create: mount => new MFD[profile](mount, { bezel: true, startup: 0 }), profile, contract: AUX, page: "TripPlanning", open: makeOpen("TripPlanning"), shrinkKeys: [] };
  cases[`Semantic AUX: ${profile} Trip Planning with no flight plan, a zero ground speed and a zero fuel flow dashes what it cannot compute`] = mount => evaluate({ ...tp, mount, seeds: [11, 12, 13], make: seed => AUX.scenario(seed, "TripPlanning", seed === 11 ? { plan: "none" } : seed === 12 ? { gs: 0, plan: "active", n: 3 } : { ff: 0, plan: "active", n: 3 }) });
  // Closing case for SEM-AUX-F26 (fix-regression evidence, verification/findings/RECONCILIATION.md): 56 gal at 0.4 gph
  // is 140 h of endurance, which no generated seed reached; TP-ZERO takes dashes or the whole value, never a cut one.
  cases[`Semantic AUX: ${profile} Trip Planning with an endurance of 100 hours or more dashes it or shows it whole`] = mount => evaluate({ ...tp, mount, seeds: [61], make: seed => ({ ...AUX.scenario(seed, "TripPlanning", { ff: 0.4, gs: 120, plan: "active", n: 3 }), fuelLeft: 28, fuelRight: 28, fob: 56 }) });
  cases[`Semantic AUX: ${profile} Trip Planning steps through every leg of a long plan`] = mount => evaluate({ ...tp, mount, seeds: SURVEY ? [21, 22, 23] : [21], make: seed => AUX.scenario(seed, "TripPlanning", { plan: "active", n: 6, gs: 140, ff: 9.5 }) });
  const gps = { create: mount => new MFD[profile](mount, { bezel: true, startup: 0 }), profile, contract: AUX, page: "GPSStatus", open: makeOpen("GPSStatus"), shrinkKeys: [] };
  if (INVALID) cases[`Semantic AUX: ${profile} GPS Status without a valid position shows no position`] = mount => evaluate({ ...gps, mount, seeds: [31], make: seed => AUX.scenario(seed, "GPSStatus", { invalid: true }) });
  const bar = { create: mount => new MFD[profile](mount, { bezel: true, startup: 0 }), profile, contract: AUX, page: "DataBar", open: makeOpen("DataBar"), shrinkKeys: [] };
  if (INVALID) cases[`Semantic AUX: ${profile} the data bar dashes DTK, TKE, ETE and ETA when the host's dtk and ete are not numbers`] = mount => evaluate({ ...bar, mount, seeds: [51], make: seed => AUX.scenario(seed, "DataBar", { plan: "active", hostNaN: true, fields: ["ETE", "ETA", "DTK", "TKE"] }) });
  const all = AUX.dataBarOptions(profile), chunks = Array.from({ length: Math.ceil(all.length / 4) }, (_, i) => all.slice(i * 4, i * 4 + 4));
  while (chunks.at(-1).length < 4) chunks.at(-1).push("GS");
  cases[`Semantic AUX: ${profile} the data bar offers every field the guide lists, each showing its value`] = mount => evaluate({ ...bar, mount, seeds: chunks.map((_, i) => 61 + i), make: seed => AUX.scenario(seed, "DataBar", { plan: "active", host: true, fields: chunks[seed - 61] }) });
  cases[`Semantic AUX: ${profile} Utility timers, flight timer, departure time and trip statistics run in real time, and the page menu resets them`] = mount => utility(mount, profile, [41, 42]);
}

// Utility: a timeline with real waits, checked by the contract at each step.
async function utility(mount, profile, seeds) {
  const survey = new Map(), failures = [];
  const page = "Utility";
  for (const seed of seeds) {
    const sc = AUX.scenario(seed, page, { gs: 90 + seed });
    const t0 = Date.now();
    const d = new MFD[profile](mount, { bezel: true, startup: 0 });
    const R = report(AUX, profile, page);
    try {
      d.set(AUX.state(sc));
      await setClock(d, sc);
      d.c.go("AuxPageGroup", page);
      await frame();
      const gs1 = sc.gs, gs2 = sc.timer.gs2;
      const at = async (what, step) => { await frame(); const n = R.errors.length; AUX.check(legibleTexts(d.svg), sc, page, profile, R, 0, d, { what, ...step }); for (const e of R.errors.slice(n)) e.m += ` (${what})`; };
      const el = t => (Date.now() - t) / 1000;
      const odo = (segs) => { let lo = 0, hi = 0; for (const [g, s] of segs) { lo += g * Math.max(s - 1.6, 0) / 3600; hi += g * s / 3600; } return [lo, hi + 0.001]; };
      await at("opened", { timerWord: "START?", timerDir: "UP", timer: [0, 0], flight: [el(t0) - 1.3, el(t0)], depart: t0, odom: odo([[gs1, el(t0)]]), avg: [gs1 - 0.5, gs1 + 0.5], max: [gs1 - 0.5, gs1 + 0.5] });
      // Set up and start the generic timer: direction, (counting down) a start time, START?.
      await cursor(d, true);
      let set = 0;
      if (sc.timer.dir === "DN") await dial(d, ["GENERIC"], /^DN$/);
      await press(d, "ENT");
      if (sc.timer.dir === "DN") {
        const hms = s => { const m = /^(\d{2}):(\d{2}):(\d{2})$/.exec(s ?? ""); return m ? +m[1] * 3600 + +m[2] * 60 + +m[3] : null; };
        const genTime = () => { const t = quick(d); const l = t.find(x => up(x.text) === "GENERIC"); return t.filter(x => Math.abs(x.cy - l.cy) < 6).map(x => hms(x.text)).find(v => v !== null); };
        // ENT moved the cursor on; the large knob goes back to the HH:MM:SS field (Nav III p.42 step 4).
        for (let i = 0; i < 3 && !highlighted(d).some(h => /^\d{2}:\d{2}:\d{2}$/.test(h.text)); i++) await press(d, "FMS_OUTER", -1);
        await press(d, "FMS_INNER", 1, sc.timer.clicks);
        await press(d, "ENT");
        set = genTime() ?? 0;
        R.check("UT-GENERIC", set > 0, `${page}: the generic timer's HH:MM:SS field could not be set (reads ${set} s after ${sc.timer.clicks} small knob clicks)`, "set");
      }
      for (let i = 0; i < 4 && !highlighted(d).some(h => up(h.text) === "START?"); i++) await press(d, "FMS_OUTER");
      await press(d, "ENT");
      const ts = Date.now();
      d.set({ groundspeed: gs2 });
      const tChange = Date.now();
      const timerAt = () => sc.timer.dir === "DN" && set ? [set - el(ts), set - el(ts) + 1.3] : [el(ts) - 1.3, el(ts)];
      await at("START?", { timerWord: "STOP?", timerDir: sc.timer.dir, timer: sc.timer.dir === "DN" && set ? [set - 1, set] : [0, 1] });
      await wait(1700);
      await frame();
      const lo = Math.min(gs1, gs2), hi = Math.max(gs1, gs2);
      await at("1.7 s running", { timerWord: "STOP?", timer: timerAt(), flight: [el(t0) - 1.3, el(t0)], odom: odo([[gs1, (tChange - t0) / 1000], [gs2, el(tChange)]]), avg: [lo - 0.5, hi + 0.5], max: [hi - 0.5, hi + 0.5] });
      await press(d, "ENT");
      const stopped = timerAt();
      await at("STOP?", { timerWord: "RESET?", timer: [stopped[0] - 0.2, stopped[1] + 0.2] });
      await wait(1100);
      await frame();
      await at("stopped 1.1 s", { timerWord: "RESET?", timer: [stopped[0] - 0.2, stopped[1] + 0.2] });
      await press(d, "ENT");
      await at("RESET?", { timerWord: "START?", timer: sc.timer.dir === "DN" && set ? [set, set] : [0, 0] });
      await cursor(d, false);
      // PAGE MENU, Reset All (Nav III p.43).
      await press(d, "MENU");
      const menu = () => legibleTexts(d.svg).some(t => /^RESET ALL$/i.test(t.text));
      if (!R.check("UT-RESET", menu(), `${page}: MENU shows no reset options`, "menu")) { /* waived where a finding records it */ }
      else {
        for (let i = 0; i < 8 && !highlighted(d).some(h => /^RESET ALL$/i.test(h.text)); i++) await press(d, "FMS_INNER");
        await press(d, "ENT");
        const tr = Date.now();
        await frame();
        await at("Reset All", { flight: [-0.5, el(tr) + 0.2], depart: tr, odom: [0, 0.05], avg: [-0.5, gs2 + 0.5], max: [-0.5, gs2 + 0.5] });
        await wait(1300);
        await frame();
        await at("1.3 s after Reset All", { flight: [el(tr) - 1.3, el(tr)], odom: odo([[gs2, el(tr)]]), avg: [gs2 - 0.5, gs2 + 0.5], max: [gs2 - 0.5, gs2 + 0.5] });
      }
    } finally { d.destroy(); }
    if (!R.errors.length) continue;
    if (SURVEY) { for (const e of R.errors) { const k = e.id + ":" + (e.field ?? ""); if (!survey.has(k)) survey.set(k, { n: 0, seed, m: e.m }); survey.get(k).n++; } continue; }
    try { R.done(`(${profile} ${page} seed ${seed}; scenario ${JSON.stringify(sc)})`); } catch (e) { failures.push(e.message); }
  }
  if (survey.size) throw new Error([...survey.values()].map(v => `${v.n}x seed ${v.seed}: ${v.m}`).join("\n"));
  if (failures.length) throw new Error(failures.join("\n"));
}

export const verify = verifyCases(cases);
