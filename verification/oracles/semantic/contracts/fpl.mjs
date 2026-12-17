// Semantic contract: the active flight plan as a pilot reads it, on both profiles: the MFD's Active Flight Plan page
// (narrow, and on the NXi the wide and cumulative views) and the PFD's flight plan window. Every expected value is
// computed here from the scenario alone (../model.mjs): identifiers in plan order, the active leg bracket, DTK and DIS
// per leg, procedure headers, altitude constraints, holds, Direct-To, ETE, ETA, bearing and fuel, the cursor, and
// that nothing stale is left after the plan changes.
//
// Sources (sha256 in verification/sources.json):
//   Nav III 190-00498-08 Rev. A: p.8 (FMS knob: the large knob moves the cursor); p.192 (direct-to: "a direct great
//     circle course to the selected destination"); p.194 (procedure header line); Figure 5-56 (p.195, the page:
//     comment, procedure header, identifier, DTK, DIS, ALT; the active leg bracket; dashes for the from waypoint);
//     Figure 5-57 (p.196, the PFD window); pp.224-225 and Figures 5-86, 5-87 (leg-leg and cumulative distance,
//     wide view with FUEL REM, ETE, ETA, BRG); p.225 (From, To and Next always visible) and Figure 5-88 (fix roles
//     iaf/faf/map, approach header, distances of 100 nm and over as whole numbers); pp.232-233 and Figure 5-93
//     (altitude constraints in feet, the type shown by a bar).
//   NXi 190-02177-00 Rev. A: p.7 (FMS knob); p.175 (direct-to great circle course); Figure 5-47 (p.178, the page,
//     the active waypoint and its values magenta); Figure 5-48 (PFD window); pp.204-205 and Figure 5-66 (views,
//     From/To/Next visible, Arrival header, 243NM); p.212 and Figure 5-70 (altitude constraints, fix roles, HOLD row
//     with its course).
//   PHAK FAA-H-8083-25C ch.16: magnetic = true minus east variation.
//
// The DIS of the active waypoint is the distance from the aircraft, not the leg's length: the same plan is shown in
// Figure 5-56 with TOP at 5.1NM and in Figure 5-86 (aircraft before TIFTO) with the TIFTO-TOP leg at 32.3NM.
// Only the scenario's variation (the aircraft's) is given, so every course is converted with it.

import { distanceNm, courseTrue, toMagnetic, degreesMatch, distanceMatches, shownDegrees, MODEL } from "../model.mjs";
import { degrees, nm, rowRight, rows, highlighted, colorName } from "../read.mjs";
import { observeShapes } from "../observe.mjs";
import { rng, offset } from "../scenario.mjs";

export const PAGES = {
  MFD: { cite: "Nav III Figure 5-56; NXi Figure 5-47" },
  WIDE: { cite: "Nav III p.224, Figure 5-87; NXi p.204" },
  CUM: { cite: "Nav III p.224, Figure 5-86; NXi p.204" },
  PFD: { cite: "Nav III Figure 5-57; NXi Figure 5-48" },
};

export const assertions = [
  { id: "FPL-IDS", evidence: "independent", text: "The list shows the plan's waypoints by identifier, in plan order, as one unbroken stretch of the plan (repeated identifiers included)", source: "Nav III Figures 5-56, 5-57; NXi Figures 5-47, 5-48" },
  { id: "FPL-WINDOW", evidence: "independent", text: "The From, To and Next waypoints are always among those shown", source: "Nav III p.225; NXi p.205" },
  { id: "FPL-WINDOW-PFD", evidence: "requirement", text: "The PFD window also shows the From, To and Next waypoints, after the active leg advances too", source: "Interpretation: Nav III p.225 and NXi p.205 name the page; Figures 5-57 and 5-48 show the window around the active leg" },
  { id: "FPL-ACTIVE", evidence: "independent", text: "A magenta bracket beside the identifiers runs from the From waypoint to the active (To) waypoint, with nothing magenta beside other rows; none without an active leg", source: "Nav III Figures 5-56, 5-57, 5-86; NXi Figures 5-47, 5-48" },
  { id: "FPL-ACTIVE-COLOR", evidence: "independent", text: "NXi: the active waypoint's identifier is magenta, other identifiers are not", source: "NXi Figure 5-47 (TOP 148° 7.6NM in magenta)" },
  { id: "FPL-DTK", evidence: "independent", text: "DTK of the active and each later leg: initial great-circle course from the previous waypoint, magnetic, whole degrees", source: "Nav III Figures 5-56, 5-86; NXi Figure 5-47; PHAK ch.16" },
  { id: "FPL-DTK-FMT", evidence: "independent", text: "DTK shows three digits and a degree sign", source: "Nav III Figure 5-88 (019°); NXi Figure 5-70" },
  { id: "FPL-DIS", evidence: "independent", text: "DIS of each leg after the active one: its great-circle length in nautical miles", source: "Nav III Figures 5-56, 5-86; NXi Figure 5-47" },
  { id: "FPL-DIS-ACTIVE", evidence: "independent", text: "DIS of the active waypoint: the distance from the aircraft to it", source: "Nav III Figures 5-56 and 5-86 together (TOP 5.1NM, the TIFTO-TOP leg 32.3NM)" },
  { id: "FPL-DIS-FMT", evidence: "independent", text: "Distances in nautical miles with the NM unit: one decimal under 100 nm, whole numbers from 100 nm", source: "Nav III Figures 5-86 (21.2NM, 102NM), 5-88 (134NM, 540NM); NXi Figures 5-47, 5-66 (243NM)" },
  { id: "FPL-PAST", evidence: "independent", text: "The From waypoint and those before it show dashes for DTK and DIS; the plan's first waypoint shows no DTK or DIS", source: "Nav III Figures 5-56, 5-86 (___° ____NM); NXi Figure 5-47; Nav III Figure 5-57" },
  { id: "FPL-ALT", evidence: "independent", text: "A waypoint's altitude constraint shows in the ALT column in feet; a waypoint without one shows no altitude", source: "Nav III Figure 5-93, pp.232-233; NXi Figure 5-70" },
  { id: "FPL-ALT-FMT", evidence: "independent", text: "The constraint shows as the altitude and FT (3600FT); at-or-above and at-or-below are shown by a bar, not by a sign in the text", source: "Nav III Figure 5-93; NXi Figure 5-70" },
  { id: "FPL-HDR", evidence: "independent", text: "A header row describing each loaded procedure (Departure, Arrival, Approach and its name) sits directly above its first waypoint", source: "Nav III p.194, Figures 5-56, 5-57, 5-88; NXi Figures 5-66, 5-70" },
  { id: "FPL-ENROUTE", evidence: "independent", text: "An Enroute header separates a departure from the en route waypoints after it", source: "Nav III Figures 5-56, 5-57" },
  { id: "FPL-ROLE", evidence: "independent", text: "An approach fix shows its role (iaf, faf, map, mahp) after its identifier", source: "Nav III Figures 5-88, 5-93; NXi Figure 5-70" },
  { id: "FPL-HOLD", evidence: "independent", text: "A hold shows as a HOLD row with the hold's course in the DTK column and, for a hold defined by distance, that distance in the DIS column", source: "NXi Figure 5-70 (HOLD 297° 7.0NM)" },
  { id: "FPL-DTO", evidence: "independent", text: "After a Direct-To to a plan waypoint: it is the active waypoint, its DTK the great-circle course from the aircraft and its DIS the distance from the aircraft; later legs unchanged", source: "Nav III pp.190, 192; NXi p.175" },
  { id: "FPL-DTO-OFF", evidence: "requirement", text: "After a Direct-To to a waypoint outside the plan, the plan stays listed unchanged, without an active leg", source: "README (A Direct-To outside a loaded plan leaves its waypoints intact, activeLeg -1)" },
  { id: "FPL-INACTIVE", evidence: "requirement", text: "A plan without an active leg shows every leg's DTK and DIS (no dashes, no bracket)", source: "Interpretation: no waypoint is From or past; the guides show only active plans" },
  { id: "FPL-CUM", evidence: "independent", text: "Cumulative view: the DIS column reads CUM; the active waypoint's distance from the aircraft, then running totals along the plan", source: "Nav III p.224, Figure 5-86; NXi p.204" },
  { id: "FPL-WIDE", evidence: "independent", text: "Wide view: FUEL REM, ETE, ETA and BRG columns; ETE of each leg at the current groundspeed (the active one from the aircraft), ETA advancing by each ETE, BRG the magnetic bearing from the aircraft", source: "Nav III p.224, Figure 5-87; NXi p.204" },
  { id: "FPL-WIDE-FMT", evidence: "independent", text: "ETE under an hour as minutes:seconds; ETA as a 24-hour time with LCL", source: "Nav III Figure 5-87 (08:41, 15:02LCL)" },
  { id: "FPL-FUEL", evidence: "requirement", text: "FUEL REM falls from each waypoint to the next by fuel flow times that leg's ETE, and its time is the endurance at that fuel flow", source: "Interpretation of Nav III Figure 5-87 (-1GL/__:__); the guides do not define it" },
  { id: "FPL-GS0", evidence: "requirement", text: "With zero groundspeed no ETE or ETA is computed (dashes or blank)", source: "Interpretation: a time needs a speed" },
  { id: "FPL-CURSOR", evidence: "independent", text: "With the cursor on, exactly one row is highlighted; each click of the large FMS knob moves it to the next row; with the cursor off none is", source: "Nav III p.8; NXi p.7" },
  { id: "FPL-STALE", evidence: "independent", text: "After the active leg advances or the plan is edited, the list, bracket and values are those of the new plan (nothing stale)", source: "Nav III p.195 (the plan the system is navigating); same figures" },
  { id: "FPL-NOPLAN", evidence: "requirement", text: "With no plan, no waypoint, DTK, DIS or bracket is listed", source: "Invariant: nothing to show" },
  { id: "FPL-MISSING", evidence: "requirement", text: "A route identifier missing from the points is left out or shown without DTK or DIS, and no leg value is computed from its (unknown) position", source: "Invariant: a leg needs both ends" },
];

export const FINDINGS = [
  { id: "FPL-F1", assertion: "FPL-DIS-ACTIVE", profiles: ["classic"], waive: true, text: "Classic MFD page and PFD window show the active waypoint's leg length as DIS, not the distance from the aircraft (and no DIS when the plan's first waypoint is active)" },
  { id: "FPL-F2", assertion: "FPL-DIS-ACTIVE", profiles: ["nxi"], pages: ["PFD"], waive: true, text: "NXi PFD window shows the active waypoint's leg length as DIS, not the distance from the aircraft" },
  { id: "FPL-F3", assertion: "FPL-PAST", profiles: ["classic"], pages: ["MFD"], waive: true, text: "Classic MFD page shows the From and earlier waypoints' leg DTK and DIS instead of dashes" },
  { id: "FPL-F4", assertion: "FPL-ALT-FMT", accept: s => /^\d+[+-]\s*FT$/i.test(s), text: "Altitude constraints show the restriction as a sign in the text (3600+FT, 8000-FT) instead of the bar under or over the altitude" },
  { id: "FPL-F5", assertion: "FPL-DIS-FMT", field: "unit", profiles: ["nxi"], accept: s => /^\d+(\.\d)?$/.test(s), text: "NXi shows distances without the NM unit, with (NM) under the column heading" },
  { id: "FPL-F6", assertion: "FPL-DIS-FMT", field: "decimals", accept: s => /^\d{3,}\.\d(\s*NM)?$/i.test(s), text: "Distances of 100 nm and over show a decimal (204.6NM for 205NM)" },
  { id: "FPL-F7", assertion: "FPL-ROLE", waive: true, text: "Approach fixes show no role (iaf, faf, map, mahp) after the identifier on the MFD page (the classic PFD window shows them)" },
  { id: "FPL-F8", assertion: "FPL-ENROUTE", profiles: ["classic"], pages: ["MFD"], waive: true, text: "Classic MFD page shows no Enroute header after a departure" },
  { id: "FPL-F9", assertion: "FPL-HDR", pages: ["PFD"], waive: true, text: "The PFD window shows no procedure header rows" },
  { id: "FPL-F10", assertion: "FPL-ENROUTE", pages: ["PFD"], waive: true, text: "The PFD window shows no Enroute header" },
  { id: "FPL-F11", assertion: "FPL-HOLD", field: "distance", waive: true, text: "A hold row shows the turn direction (RIGHT, LEFT) in the DIS column instead of the hold's leg distance" },
  { id: "FPL-F12", assertion: "FPL-DTO", field: "dtk", waive: true, text: "After a Direct-To to a plan waypoint, its DTK stays the course of the plan leg into it (none for the plan's first waypoint) instead of the direct course from the aircraft" },
  { id: "FPL-F13", assertion: "FPL-DTO", field: "dis", profiles: ["classic"], waive: true, text: "Classic: after a Direct-To to a plan waypoint, its DIS stays the plan leg's length (none for the plan's first waypoint)" },
  { id: "FPL-F14", assertion: "FPL-WIDE", field: "view", profiles: ["classic"], waive: true, text: "Classic MFD page has no VIEW softkey, so no wide view" },
  { id: "FPL-F15", assertion: "FPL-CUM", field: "view", profiles: ["classic"], waive: true, text: "Classic MFD page has no VIEW softkey, so no cumulative distance" },
  { id: "FPL-F17", assertion: "FPL-WINDOW", pages: ["MFD", "WIDE", "CUM"], waive: true, text: "The MFD list opens at the top of the plan and does not scroll to the active leg: with the active leg past the rows shown, From, To and Next are out of view" },
  { id: "FPL-F18", assertion: "FPL-ACTIVE", field: "from-header", profiles: ["classic"], pages: ["MFD"], waive: true, text: "Classic MFD: with a header row between From and To, the bracket starts at the header, one row above the active waypoint, not at the From waypoint" },
  { id: "FPL-F19", assertion: "FPL-ACTIVE", field: "from", profiles: ["nxi"], pages: ["PFD"], waive: true, text: "NXi PFD window marks the active waypoint with an arrowhead only, without the bracket from the From waypoint (Figure 5-48 shows the bracket)" },
  { id: "FPL-F20", assertion: "FPL-ALT", field: "departure", profiles: ["nxi"], waive: true, text: "NXi MFD shows no ALT field on departure legs, so a departure fix's altitude constraint is not shown (Nav III Figure 5-56 shows the field on departure rows)" },
  { id: "FPL-F21", assertion: "FPL-WINDOW-PFD", field: "follow", waive: true, text: "The PFD window does not scroll when the active leg advances: the new Next waypoint can be out of view" },
  { id: "FPL-F16", assertion: "FPL-WIDE-FMT", field: "eta", profiles: ["nxi"], accept: s => /^\d{1,2}:\d{2}\s*[ap]m$/i.test(s), text: "NXi wide view shows ETA as a 12-hour time with am/pm (3:20pm) instead of 24-hour with LCL (15:20LCL)" },
];

// ---- Scenario ----

const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const word = (r, n) => Array.from({ length: n }, () => LETTERS[r.int(0, 25)]).join("");
const ENGINE = { rpm: 2400, oilPressure: 60, oilTemp: 180, egt: 0.5, vacuum: 5, fuelLeft: 20, fuelRight: 20, volts: 28, engineHours: 100 };

// A scenario: the aircraft, and a plan of n route entries built as a chain of legs from near the aircraft. opts:
//   n, active (activeLeg; -1 inactive), place ("dateline", "polar"), gs, proc (departure, arrival and approach legs
//   with roles and altitude constraints), hold (a hold after an en route fix), repeat (a repeated identifier),
//   missing (a route id with no point), fuel (an engine with fuel flow), simple (no constraints, repeats or holds).
export function scenario(seed, opts = {}) {
  const r = rng(seed);
  const place = opts.place ?? r.pick(["any", "any", "any", "dateline", "polar"]);
  const lat = place === "polar" ? r.pick([1, -1]) * r.between(66, 76) : r.between(-60, 60);
  const lon = place === "dateline" ? r.pick([1, -1]) * r.between(179.3, 179.95) : r.between(-179, 179);
  const here = { lat: +lat.toFixed(4), lon: +lon.toFixed(4) };
  const magVar = +r.pick([0, Math.round(r.between(-20, 20)), r.between(-25, 25), -0.4, 14.5]).toFixed(1);
  const gs = opts.gs ?? Math.round(r.between(60, 240));
  const used = new Set();
  const uid = (len, prefix = "") => { let s; do s = prefix + word(r, len - prefix.length); while (used.has(s)); used.add(s); return s; };
  const alt = () => `${r.int(15, 140) * 100}${r.pick(["", "+", "-"])}`;
  const points = [];
  let at = offset(here, r.between(2, 60), r.between(0, 360)), course = r.between(0, 360);
  const next = () => { course += r.between(-70, 70); at = offset(at, r.chance(0.12) ? r.between(100, 190) : r.between(3, 95), course); return at; };
  const mk = (type, extra = {}) => {
    const id = type === "APT" ? uid(4, "K") : type === "VOR" ? uid(3) : uid(5);
    const p = { id, type, ...at, ...extra };
    if (!opts.simple && !opts.proc && type !== "APT" && r.chance(0.2)) p.alt = alt();
    points.push(p); next(); return p;
  };
  const route = [];
  if (opts.proc) {
    const dep = r.chance(0.7), arr = r.chance(0.7);
    route.push(mk("APT"));
    if (dep) { const name = word(r, 5) + r.int(1, 9); for (let i = 0; i < r.int(1, 2); i++) route.push(mk("FIX", { departure: name, ...(r.chance(0.5) ? { alt: alt() } : {}) })); }
    for (let i = 0; i < r.int(dep ? 1 : 0, 3); i++) route.push(mk(r.pick(["FIX", "VOR"])));
    if (arr) { const name = word(r, 5) + r.int(1, 9); for (let i = 0; i < r.int(1, 2); i++) route.push(mk("FIX", { arrival: name, ...(r.chance(0.6) ? { alt: alt() } : {}) })); }
    const name = r.pick(["RNAV 17", "ILS 35R", "VOR-A", "RNAV Y 26", "LOC 09"]);
    const roles = r.pick([["IAF", "FAF", "MAP"], ["IAF", null, "FAF", "MAP", "MAHP"], ["FAF", "MAP"], ["IAF", "FAF", "MAP", "MAHP"]]);
    for (const role of roles) route.push(mk("FIX", { approach: name, ...(role ? { role } : {}), ...(role !== "MAP" && r.chance(0.7) ? { alt: alt() } : {}) }));
  } else {
    const n = opts.n ?? r.pick([1, 2, 3, 4, 6, 9, 12, 16]);
    for (let i = 0; i < n; i++) route.push(mk(i === 0 || i === n - 1 ? "APT" : r.pick(["FIX", "FIX", "VOR"])));
  }
  let ids = route.map(p => p.id);
  if ((opts.repeat ?? (!opts.simple && !opts.proc && r.chance(0.3))) && ids.length >= 4) {
    const a = r.int(0, ids.length - 3), b = r.int(a + 2, ids.length - 1);
    ids[b] = ids[a];
  }
  if (opts.hold ?? (!opts.simple && !opts.proc && r.chance(0.25))) {
    const f = r.int(1, Math.max(1, ids.length - 1));
    if (f < ids.length) {
      const fix = points.find(p => p.id === ids[f]);
      const id = uid(5, "H");
      points.push({ id, type: "FIX", lat: fix.lat, lon: fix.lon, hold: { course: r.int(1, 360), turn: r.pick(["L", "R"]), ...(r.chance(0.5) ? { distance: r.int(3, 10) } : { time: r.pick([1, 1.5]) }) } });
      ids.splice(f + 1, 0, id);
    }
  }
  if (opts.missing && ids.length >= 3) ids.splice(r.int(1, ids.length - 1), 0, uid(5, "Q"));
  // Points not in the route: one to insert in an edit, one as an off-route Direct-To target.
  const spare = { id: uid(5), type: "FIX", ...offset(here, r.between(5, 80), r.between(0, 360)) };
  const offTarget = { id: uid(4, "K"), type: "APT", ...offset(here, r.between(8, 90), r.between(0, 360)) };
  points.push(spare, offTarget);
  const isHold = i => !!points.find(p => p.id === ids[i])?.hold;
  let active = opts.active ?? (ids.length === 1 ? -1 : r.next() < 0.07 ? -1 : r.next() < 0.15 ? 0 : r.next() < 0.25 ? ids.length - 1 : r.int(1, ids.length - 1));
  if (active === "last") active = ids.length - 1;
  while (active > 0 && isHold(active)) active--;
  const fuelFlow = opts.fuel ? +r.between(5, 14).toFixed(1) : null;
  return { seed, here, magVar, gs, points, route: ids, activeLeg: active, fuelFlow, spare: spare.id, offTarget: offTarget.id };
}

// State for set(): the plan and the aircraft.
export function state(sc) {
  const s = { points: sc.points, airports: [], route: sc.route, activeLeg: sc.activeLeg, directFrom: null, lat: sc.here.lat, lon: sc.here.lon, magVar: sc.magVar, groundspeed: sc.gs, track: 90, heading: 90 };
  if (sc.fuelFlow != null) s.engine = { ...ENGINE, fuelFlow: sc.fuelFlow };
  return s;
}

// ---- Model: the rows a pilot should read ----

const KIND = { departure: "Departure", arrival: "Arrival", approach: "Approach" };
const ROLE = { IAF: "iaf", FAF: "faf", MAP: "map", MAHP: "mahp", IF: "if" };

// The rows of the plan, in order: for each route entry its label (identifier, or HOLD), point, procedure, and the
// expected DTK (magnetic) and DIS, or "dash" (From and earlier), or null (no value: first waypoint, unknown ends).
export function planRows(sc, { cum = false } = {}) {
  const pts = new Map();
  for (const p of sc.points) if (!pts.has(p.id)) pts.set(p.id, p);
  const out = [];
  let prev = null, prevMissing = false, total = 0, lastProc = null;
  sc.route.forEach((id, i) => {
    const p = pts.get(id) ?? null;
    const proc = p && (p.departure ? ["departure", p.departure] : p.arrival ? ["arrival", p.arrival] : p.approach ? ["approach", p.approach] : null);
    const header = proc && (!lastProc || lastProc[0] !== proc[0] || lastProc[1] !== proc[1]) ? `${KIND[proc[0]]}|${proc[1]}` : null;
    const enroute = !proc && lastProc?.[0] === "departure";
    lastProc = proc;
    const row = { i, id, label: p?.hold ? "HOLD" : id, p, missing: !p, header, enroute, proc: proc?.[0] ?? null, role: p?.role ? ROLE[p.role] : null, alt: p?.alt ?? null, hold: p?.hold ?? null };
    let dtk = null, dis = null;
    const dto = sc.dto && i === sc.activeLeg;
    if (p && dto) { dtk = toMagnetic(courseTrue(sc.here, p), sc.magVar); dis = distanceNm(sc.here, p); }
    else if (p && p.hold) { dtk = p.hold.course; dis = p.hold.distance ?? null; }
    else if (p && prev && !prevMissing) { dtk = toMagnetic(courseTrue(prev, p), sc.magVar); dis = distanceNm(prev, p); }
    if (sc.activeLeg >= 0 && p && !p.hold) {
      if (i < sc.activeLeg) { dtk = dtk === null && !prev ? null : "dash"; dis = dis === null && !prev ? null : "dash"; }
      if (i === sc.activeLeg) { dis = distanceNm(sc.here, p); if (!prev && !dto) dtk = null; }
    }
    if (sc.activeLeg >= 0 && p?.hold && i < sc.activeLeg) { dtk = "dash"; dis = "dash"; }
    if (cum && typeof dis === "number" && !p?.hold) { total = i === sc.activeLeg ? dis : total + dis; dis = i < sc.activeLeg ? dis : total; }
    row.dtk = dtk; row.dis = dis;
    row.legDis = p && prev && !prevMissing && !p.hold ? distanceNm(prev, p) : p?.hold ? 0 : null;
    out.push(row);
    if (p) { prev = p; prevMissing = false; } else prevMissing = true;
  });
  return out;
}

// ---- Reading the page ----

const DASH_DEG = /^[_\s]+°$/;
const DASH_NM = /^[_\s]+(NM)?$/i;
const ALT_RE = /^(\d+)([+-]?)\s*FT$/i;
const HEADER_RE = /^(Departure|Arrival|Approach|Enroute)\b/i;
const near = (c, h, slack) => Math.abs(c.cx - h.cx) <= c.w / 2 + h.w / 2 + slack;

// The list's frame: title, column headings and the region of its rows.
export function layout(texts, page) {
  const title = texts.find(t => (page === "PFD" ? /^FLIGHT PLAN$/i : /^ACTIVE FLIGHT PLAN$/i).test(t.text));
  if (!title) return null;
  const below = texts.filter(t => t.cy > title.cy);
  const dtk = below.filter(t => t.text === "DTK" && t.cy < title.cy + title.h * 8).sort((a, b) => a.cy - b.cy)[0];
  if (!dtk) return { title };
  const band = t => t.cy >= dtk.cy - dtk.h * 0.6 && t.cy <= dtk.cy + dtk.h * 1.6 && t.x > dtk.x;
  const head = re => below.find(t => band(t) && re.test(t.text));
  const H = { dtk, dis: head(/^(CUM\s*)?DIS$|^CUM$/i), alt: head(/^ALT$/i), fuel: head(/^FUEL\s*REM$/i), ete: head(/^ETE$/i), eta: head(/^ETA$/i), brg: head(/^BRG$/i) };
  const top = Math.max(...Object.values(H).filter(Boolean).map(h => h.cy + h.h / 2));
  const stop = below.filter(t => t.cy > top && (/VNV PROFILE|SELECTED WAYPOINT WEATHER|^XPDR$/i.test(t.text))).sort((a, b) => a.cy - b.cy)[0];
  const bottom = stop ? stop.y : top + dtk.h * 14;
  // The MFD title sits at the box's left edge; the PFD window's is centered.
  const left = page === "PFD" ? title.x - title.w * 1.4 : title.x - title.h;
  const right = Math.max(...Object.values(H).filter(Boolean).map(h => h.x + h.w)) + dtk.h * 1.5;
  const region = texts.filter(t => t.cy > top && t.cy < bottom && t.cx > left && t.cx < right);
  return { title, H, top, bottom, left, right, region };
}

// Rows in the list: the leftmost run of each row left of the DTK column (identifier, HOLD or header).
function listRows(L, blanks = false) {
  return rows(L.region.filter(t => t.x < L.H.dtk.x - 4)).map(r => ({ lead: r[0], rest: r.slice(1) })).filter(r => blanks || !/^[_\s]+$/.test(r.lead.text));
}
const escape = s => s.replace(/[-()[\]{}.*+?^$|\\]/g, m => "\\" + m);

// A cell belongs to one column: the heading nearest its center (bands split at the midpoints between headings), so a
// blank cell never takes its neighbor's value.
const ownHeading = (L, c) => Object.values(L.H).filter(Boolean).sort((a, b) => Math.abs(c.cx - a.cx) - Math.abs(c.cx - b.cx))[0];
const cellOf = (L, items, h, slack) => (h ? items.filter(c => near(c, h, slack ?? h.h * 1.2) && ownHeading(L, c) === h).sort((a, b) => Math.abs(a.cx - h.cx) - Math.abs(b.cx - h.cx))[0] ?? null : null);

// Distance cell text: "23.5NM", "204.6nm", or a bare number (one finding).
function disValue(s) {
  const v = nm(s); if (v) return { ...v, unit: true };
  const m = /^(\d+(?:\.\d+)?)$/.exec(s);
  return m ? { value: +m[1], decimals: (m[1].split(".")[1] || "").length, unit: false } : null;
}

// Align the shown rows with the expected rows: the offset into the plan where the shown labels match in order.
// A missing identifier may be shown or left out; both alignments are tried.
function align(shown, exp, sc) {
  const variants = [exp, exp.filter(e => !e.missing)];
  for (const v of variants) {
    const ks = [];
    for (let k = 0; k + shown.length <= v.length; k++) if (shown.every((s, j) => s.lead.text === v[k + j].label)) ks.push(k);
    if (ks.length) {
      const act = v.findIndex(e => e.i === sc.activeLeg);
      const k = ks.find(k => act >= k && act < k + shown.length) ?? ks[0];
      return { rows: v, k };
    }
  }
  return null;
}

// Check one rendered view. `page`: MFD (narrow), WIDE, CUM or PFD. `step` (walk): cursor and change steps.
export function check(texts, sc, page, profile, R, selected = 0, d, step) {
  const L = layout(texts, page);
  if (page === "WIDE" && !(L?.H?.ete)) return R.fail("FPL-WIDE", `${page}: no wide view (no ETE column)`, "view");
  if (page === "CUM" && !(L?.H?.dis && /CUM/i.test(L.H.dis.text))) return R.fail("FPL-CUM", `${page}: no cumulative view (DIS heading ${L?.H?.dis?.text})`, "view");
  if (!R.check("FPL-IDS", L && L.H, `${page}: no flight plan list (title or DTK heading not found)`)) return;
  const exp = planRows(sc, { cum: page === "CUM" });
  const shownAll = listRows(L);
  const headerRe = new Map(exp.filter(e => e.header).map(e => {
    const [kind, name] = e.header.split("|");
    return [e.header, new RegExp(`^(${kind}\\s*[-\u2013]\\s*)?([A-Z0-9]{3,5}\\s*[-\u2013]\\s*)?${escape(name)}$`, "i")];
  }));
  const isHeader = r => HEADER_RE.test(r.lead.text) || [...headerRe.values()].some(re => re.test(r.lead.text));
  const labels = new Set(exp.map(e => e.label));
  const wrows = shownAll.filter(r => !isHeader(r));
  for (const r of wrows) R.check("FPL-IDS", labels.has(r.lead.text), `${page}: lists ${r.lead.text}, which is not in the plan ${sc.route}`);
  const shown = wrows.filter(r => labels.has(r.lead.text));
  const what = step ? ` (after ${step.what})` : "";

  // No plan: nothing listed.
  if (!sc.route.length) {
    R.check("FPL-NOPLAN", !shown.length, `${page}: lists ${shown.map(r => r.lead.text)} with no plan`);
    R.check("FPL-NOPLAN", !L.region.some(t => degrees(t.text) || nm(t.text)), `${page}: shows DTK or DIS values with no plan: ${L.region.filter(t => degrees(t.text) || nm(t.text)).map(t => t.text)}`);
    R.check("FPL-NOPLAN", !marker(d, L), `${page}: active leg bracket with no plan`);
    return;
  }
  const stale = step?.change ? "FPL-STALE" : null;
  const A = align(shown, exp, sc);
  if (!R.check(stale ?? "FPL-IDS", A && shown.length, `${page}: rows ${shown.map(r => r.lead.text)} are not a stretch of the plan ${exp.map(e => e.label)}${what}`)) return;
  const { rows: E, k } = A;
  const at = j => E[k + j];

  // From, To and Next shown.
  if (sc.activeLeg >= 0) {
    const want = [sc.activeLeg - 1, sc.activeLeg, sc.activeLeg + 1].filter(i => i >= 0 && i < sc.route.length);
    for (const i of want) {
      const e = E.findIndex(x => x.i === i);
      if (e < 0) continue;
      R.check(page === "PFD" ? "FPL-WINDOW-PFD" : "FPL-WINDOW", e >= k && e < k + shown.length, `${page}: ${["From", "To", "Next"][i - sc.activeLeg + 1]} waypoint ${sc.route[i]} (entry ${i + 1}) not shown; rows ${shown.map(r => r.lead.text)}${what}`, step?.change ? "follow" : undefined);
    }
  }

  // Headers: directly above the first waypoint of each procedure, and Enroute after a departure.
  for (let j = 0; j < shown.length; j++) {
    const e = at(j);
    const idx = shownAll.indexOf(shown[j]);
    const above = idx > 0 ? shownAll[idx - 1] : null;
    if (e.header && (j > 0 || idx > 0)) {
      const [kind, name] = e.header.split("|");
      R.check("FPL-HDR", above && headerRe.get(e.header).test(above.lead.text), `${page}: no "${kind} - ${name}" header directly above ${e.label}; above it: ${above?.lead.text ?? "nothing"}`);
    }
    if (e.enroute && (j > 0 || idx > 0)) R.check("FPL-ENROUTE", above && /^Enroute$/i.test(above.lead.text), `${page}: no Enroute header between the departure and ${e.label}; above it: ${above?.lead.text ?? "nothing"}`);
  }

  // Values of each shown row (after a change step too: the values must be the new plan's).
  for (let j = 0; j < shown.length; j++) {
    const e = at(j), row = shown[j], lead = row.lead;
    const cells = rowRight(L.region, lead);
    const dtkC = cellOf(L, cells, L.H.dtk), disC = cellOf(L, cells, L.H.dis), altC = cellOf(L, cells, L.H.alt);
    const tag = `${page}: ${e.label} (entry ${e.i + 1}, active ${sc.activeLeg + 1})${what}`;
    const legId = sc.activeLeg < 0 ? "FPL-INACTIVE" : null;

    if (e.role && page !== "PFD") R.check("FPL-ROLE", cells.some(c => c.x < L.H.dtk.x && c.text.toLowerCase() === e.role), `${tag}: role ${e.role} not shown after the identifier`);
    if (e.hold) {
      R.check("FPL-HOLD", dtkC && degrees(dtkC.text) && degreesMatch(degrees(dtkC.text).value, e.hold.course), `${tag}: hold course ${String(shownDegrees(e.hold.course)).padStart(3, "0")}° not in DTK (shows ${dtkC?.text})`, "course");
      if (e.hold.distance) { const v = disC && disValue(disC.text); R.check("FPL-HOLD", v && Math.abs(v.value - e.hold.distance) < 0.051, `${tag}: hold distance ${e.hold.distance} nm not in DIS (shows ${disC?.text})`, "distance"); }
      continue;
    }
    if (e.missing) {
      R.check("FPL-MISSING", !(dtkC && degrees(dtkC.text)) && !(disC && disValue(disC.text)), `${tag}: unknown waypoint shows values ${dtkC?.text} ${disC?.text}`);
      continue;
    }
    const prevMissing = E.slice(0, k + j).reverse().find(x => !x.hold)?.missing;
    if (prevMissing && e.dtk === null) {
      R.check("FPL-MISSING", !(dtkC && degrees(dtkC.text)) && !(disC && disValue(disC.text) && e.i !== sc.activeLeg), `${tag}: leg from an unknown waypoint shows values ${dtkC?.text} ${disC?.text}`);
    }
    // DTK
    if (e.dtk === "dash") {
      R.check("FPL-PAST", dtkC && DASH_DEG.test(dtkC.text), `${tag}: DTK should be dashes (From or earlier), shows ${dtkC?.text ?? "nothing"}`, "dtk");
    } else if (e.dtk === null) {
      R.check("FPL-PAST", !(dtkC && degrees(dtkC.text)), `${tag}: no leg into it, yet DTK shows ${dtkC?.text}`, "dtk");
    } else {
      const v = dtkC && degrees(dtkC.text);
      const id = sc.dto && e.i === sc.activeLeg ? "FPL-DTO" : legId ?? "FPL-DTK";
      if (R.check(id, v, `${tag}: no DTK (row: ${cells.map(c => c.text)})`, "dtk")) {
        R.check(id, degreesMatch(v.value, e.dtk), `${tag}: DTK ${dtkC.text}, expected ${String(shownDegrees(e.dtk)).padStart(3, "0")}° (${e.dtk.toFixed(2)} magnetic, variation ${sc.magVar})`, "dtk");
        R.form("FPL-DTK-FMT", v.padded, dtkC.text, `${tag}: DTK ${dtkC.text} is not three digits`);
      }
    }
    // DIS
    if (e.dis === "dash") {
      R.check("FPL-PAST", disC && DASH_NM.test(disC.text), `${tag}: DIS should be dashes (From or earlier), shows ${disC?.text ?? "nothing"}`, "dis");
    } else if (e.dis === null) {
      R.check("FPL-PAST", !(disC && disValue(disC.text)), `${tag}: no leg into it, yet DIS shows ${disC?.text}`, "dis");
    } else {
      const v = disC && disValue(disC.text);
      const activeRow = e.i === sc.activeLeg;
      const id = sc.dto && activeRow ? "FPL-DTO" : page === "CUM" && !activeRow ? "FPL-CUM" : activeRow ? "FPL-DIS-ACTIVE" : legId ?? "FPL-DIS";
      if (R.check(id, v, `${tag}: no DIS (row: ${cells.map(c => c.text)})`, "dis")) {
        const step10 = v.decimals ? 10 ** -v.decimals : 1;
        const legNote = activeRow ? `; the leg is ${e.legDis?.toFixed(2)}` : "";
        R.check(id, distanceMatches(v.value, e.dis, step10), `${tag}: DIS ${disC.text}, expected ${e.dis.toFixed(2)} nm${legNote}`, "dis");
        R.form("FPL-DIS-FMT", v.unit, disC.text, `${tag}: DIS ${disC.text} has no NM unit`, "unit");
        const whole = v.value >= 100 ? v.decimals === 0 : v.decimals === 1;
        R.form("FPL-DIS-FMT", whole, disC.text, `${tag}: DIS ${disC.text}: ${v.value >= 100 ? "whole numbers from 100 nm" : "one decimal under 100 nm"}`, "decimals");
      }
    }
    // ALT
    if (L.H.alt && (sc.activeLeg < 0 || e.i >= sc.activeLeg)) {
      const a = altC && ALT_RE.exec(altC.text);
      if (e.alt) {
        const m = /^(\d+)([+-]?)$/.exec(e.alt);
        if (R.check("FPL-ALT", a && +a[1] === +m[1], `${tag}: altitude ${m[1]}FT not shown (ALT: ${altC?.text ?? "nothing"})`, e.proc === "departure" ? "departure" : undefined))
          R.form("FPL-ALT-FMT", !a[2], altC.text, `${tag}: altitude ${altC.text}: the guide shows ${m[1]}FT${m[2] ? " with a bar " + (m[2] === "+" ? "under" : "over") + " it" : ""}`);
      } else R.check("FPL-ALT", !a, `${tag}: no constraint, yet ALT shows ${altC?.text}`);
    }
    // Wide view: ETE, ETA, BRG, fuel, for the active waypoint and later ones.
    if (page === "WIDE" && sc.activeLeg >= 0 && e.i >= sc.activeLeg) wideRow(R, L, cells, e, sc, tag, at, j, shown);
  }

  // NXi: the active identifier magenta, others not.
  if (profile === "nxi" && page !== "PFD") for (let j = 0; j < shown.length; j++) {
    const lead = shown[j].lead;
    if (highlighted(lead)) continue;
    const act = at(j).i === sc.activeLeg && sc.activeLeg >= 0;
    R.check("FPL-ACTIVE-COLOR", (colorName(lead.color) === "magenta") === act, `${page}: ${lead.text} (entry ${at(j).i + 1}) is ${colorName(lead.color)}, ${act ? "expected magenta (active)" : "only the active waypoint is magenta"}${what}`);
  }

  // The bracket: from the From row to the active row.
  const cursorOnly = step?.cursor === true;
  const m = cursorOnly ? null : marker(d, L, shown);
  const ia = E.findIndex(x => x.i === sc.activeLeg);
  const toRow = sc.activeLeg >= 0 && ia >= k && ia < k + shown.length ? shown[ia - k].lead : null;
  const fromRow = toRow && ia - 1 >= k ? shown[ia - 1 - k].lead : null;
  const mid = sc.activeLeg < 0 ? (sc.offDto ? "FPL-DTO-OFF" : "FPL-INACTIVE") : sc.dto ? "FPL-DTO" : "FPL-ACTIVE";
  if (cursorOnly) { /* bracket checked on the other steps */ }
  else if (sc.activeLeg < 0) R.check(mid, !m, `${page}: active leg bracket shown without an active leg${what}`, "bracket");
  else if (toRow && m) {
    const h = toRow.h;
    R.check(mid, m.bottom >= toRow.cy - h * 0.3 && m.bottom <= toRow.cy + h * 0.8, `${page}: bracket ends at y ${m.bottom.toFixed(0)}, not at the active waypoint ${toRow.text} (y ${toRow.cy.toFixed(0)})${what}`, "bracket");
    // A header between From and To is a row of its own; the bracket still starts at From (Figures 5-56, 5-57, 5-48).
    const between = fromRow && shownAll.some(r => r.lead.cy > fromRow.cy + h * 0.3 && r.lead.cy < toRow.cy - h * 0.3);
    if (fromRow && !sc.dto) R.check(mid, m.top <= fromRow.cy + h * 0.3 && m.top >= fromRow.cy - h * 0.8, `${page}: bracket starts at y ${m.top.toFixed(0)}, not at the From waypoint ${fromRow.text} (y ${fromRow.cy.toFixed(0)})${between ? ", with a header between" : ""}${what}`, between ? "from-header" : "from");
  } else if (toRow && ia > 0 && !sc.dto) R.fail(mid, `${page}: no magenta bracket beside the active waypoint ${toRow.text}${what}`, "bracket");

  // Cursor (walk steps): exactly one row highlighted, the expected one.
  if (step?.cursor !== undefined) {
    const hl = listRows(L, true).filter(r => highlighted(r.lead));
    if (step.cursor === false) R.check("FPL-CURSOR", !hl.length, `${page}: ${hl.map(r => r.lead.text)} highlighted with the cursor off`);
    else if (R.check("FPL-CURSOR", hl.length === 1, `${page}: ${hl.length} rows highlighted with the cursor on (${hl.map(r => r.lead.text)})${what}`)) {
      const j = shown.findIndex(r => r.lead === hl[0].lead);
      const pos = j >= 0 ? k + j : null;
      if (step.start) step.start.pos = pos;
      if (step.clicks && step.from?.pos != null) {
        const want = Math.min(step.from.pos + step.clicks, E.length - 1);
        if (step.from.pos + step.clicks <= E.length - 1) R.check("FPL-CURSOR", pos === want, `${page}: after ${step.clicks} large-knob clicks from ${E[step.from.pos].label} the cursor is on ${hl[0].lead.text}, expected ${E[want].label}`);
      }
    }
  }
}

// Magenta shapes in the strip left of the identifier column, as one box (top, bottom), or null.
function marker(d, L, shown) {
  if (!d) return null;
  const xs = (shown ?? []).map(r => r.lead.x);
  const col = xs.length ? Math.min(...xs) : L.title.x;
  const h = L.H?.dtk?.h ?? 20;
  const mag = observeShapes(d.svg).filter(s => s.shown && (colorName(s.fill) === "magenta" || colorName(s.stroke) === "magenta"))
    .filter(s => s.x + s.w <= col + h * 0.4 && s.x >= col - h * 2.2 && s.cy > L.top && s.cy < L.bottom && s.w < h * 2 && s.h < h * 20);
  if (!mag.length) return null;
  return { top: Math.min(...mag.map(s => s.y)), bottom: Math.max(...mag.map(s => s.y + s.h)) };
}

// Time of day in minutes from "15:02LCL", "3:20pm"; ETE in seconds from "08:41" (mm:ss) or "1:23" (h:mm, an hour
// and over: the guide shows only times under an hour, so either form is accepted there).
function etaMinutes(s) {
  const m = /^(\d{1,2}):(\d{2})\s*(LCL|UTC)?\s*([ap]m)?$/i.exec(s);
  if (!m) return null;
  let h = +m[1];
  if (m[4]) h = (h % 12) + (/p/i.test(m[4]) ? 12 : 0);
  return h * 60 + +m[2];
}
function eteSeconds(s, expect) {
  const m = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(s);
  if (!m) return null;
  if (m[3] !== undefined) return { v: +m[1] * 3600 + +m[2] * 60 + +m[3], step: 1 };
  const ms = +m[1] * 60 + +m[2], hm = +m[1] * 3600 + +m[2] * 60;
  return expect >= 3540 && Math.abs(hm - expect) < Math.abs(ms - expect) ? { v: hm, step: 60 } : { v: ms, step: 1 };
}

function wideRow(R, L, cells, e, sc, tag, at, j, shown) {
  const eteC = cellOf(L, cells, L.H.ete), etaC = cellOf(L, cells, L.H.eta), brgC = cellOf(L, cells, L.H.brg), fuelC = cellOf(L, cells, L.H.fuel);
  const id = "FPL-WIDE";
  const legNm = e.i === sc.activeLeg ? distanceNm(sc.here, e.p) : e.legDis;
  if (!sc.gs) {
    R.check("FPL-GS0", !(eteC && eteSeconds(eteC.text, 0)) && !(etaC && etaMinutes(etaC.text) != null), `${tag}: groundspeed 0, yet ETE ${eteC?.text} ETA ${etaC?.text}`);
  } else if (legNm != null) {
    const exp = legNm / sc.gs * 3600;
    const v = eteC && eteSeconds(eteC.text, exp);
    if (R.check(id, v, `${tag}: no ETE (row: ${cells.map(c => c.text)})`, "ete")) {
      R.check(id, Math.abs(v.v - exp) <= exp * MODEL.distRel + v.step + 0.5, `${tag}: ETE ${eteC.text}, expected ${(exp / 60).toFixed(2)} min (${legNm.toFixed(2)} nm at ${sc.gs} kt)`, "ete");
      if (exp < 3540) R.form("FPL-WIDE-FMT", v.step === 1, eteC.text, `${tag}: ETE ${eteC.text} is not minutes:seconds`, "ete");
    }
    const t = etaC && etaMinutes(etaC.text);
    if (R.check(id, t != null, `${tag}: no ETA (shows ${etaC?.text})`, "eta")) {
      R.form("FPL-WIDE-FMT", /^\d{2}:\d{2}\s*LCL$/i.test(etaC.text), etaC.text, `${tag}: ETA ${etaC.text} is not hh:mmLCL`, "eta");
      const prevRow = j > 0 ? shown[j - 1] : null, pe = j > 0 ? at(j - 1) : null;
      if (prevRow && pe && pe.i >= sc.activeLeg && !pe.hold && !e.hold) {
        const pc = cellOf(L, rowRight(L.region, prevRow.lead), L.H.eta), pt = pc && etaMinutes(pc.text);
        if (pt != null) {
          const diff = (t - pt + 1440) % 1440;
          R.check(id, Math.abs(diff - exp / 60) <= 1 + exp / 60 * MODEL.distRel, `${tag}: ETA ${etaC.text} is ${diff} min after ${pe.label}'s ${pc.text}; the leg's ETE is ${(exp / 60).toFixed(2)} min`, "eta");
        }
      }
    }
  }
  const brg = toMagnetic(courseTrue(sc.here, e.p), sc.magVar);
  const b = brgC && degrees(brgC.text);
  if (R.check(id, b, `${tag}: no BRG (shows ${brgC?.text})`, "brg")) R.check(id, degreesMatch(b.value, brg), `${tag}: BRG ${brgC.text}, expected ${String(shownDegrees(brg)).padStart(3, "0")}° from the aircraft`, "brg");
  // Fuel: gallons and endurance at the waypoint; falls by fuel flow times the leg's ETE.
  if (sc.fuelFlow && sc.gs && fuelC) {
    const f = /^(-?\d+(?:\.\d)?)\s*G(?:A)?L\s*\/\s*(\d+)[+:](\d{2})$/i.exec(fuelC.text);
    if (R.check("FPL-FUEL", f, `${tag}: FUEL REM ${fuelC.text} is not gallons and endurance`, "form")) {
      const gal = +f[1], endur = +f[2] * 60 + +f[3];
      R.check("FPL-FUEL", gal <= 0 || Math.abs(endur - gal / sc.fuelFlow * 60) <= 0.6 / sc.fuelFlow * 60 + 1, `${tag}: endurance ${f[2]}+${f[3]} at ${gal} gal and ${sc.fuelFlow} gph`, "endurance");
      const pe = j > 0 ? at(j - 1) : null;
      if (pe && pe.i >= sc.activeLeg && legNm != null) {
        const pc = cellOf(L, rowRight(L.region, shown[j - 1].lead), L.H.fuel), pf = pc && /^(-?\d+(?:\.\d)?)/.exec(pc.text);
        if (pf) R.check("FPL-FUEL", Math.abs((+pf[1] - gal) - sc.fuelFlow * legNm / sc.gs) <= 1.05, `${tag}: fuel falls ${(+pf[1] - gal)} gal from ${pe.label}; expected ${(sc.fuelFlow * legNm / sc.gs).toFixed(2)} (${sc.fuelFlow} gph)`, "burn");
      }
    }
  }
}

// ---- Control behavior ----
// walk(scenario, seed, profile, page, kind): steps for the harness.
//   cursor: push the FMS knob (one row highlighted), turn the large knob k clicks (k rows down), push again (none).
//   sequence: the host advances the active leg (set activeLeg + 1).
//   edit: the host removes a waypoint after the active one, or inserts the spare point.
//   dto: cursor to entry j, DIRECT TO, ENT (Activate? is highlighted on opening).
//   offdto: DIRECT TO, cursor to the identifier, enter the off-route identifier, ENT, ENT.
export function walk(sc, seed, profile, page, kind = "cursor") {
  const steps = [];
  const n = sc.route.length;
  if (kind === "cursor" && n) {
    const first = { inputs: [{ control: "FMS_CRSR", value: 1 }], cursor: true, what: "cursor on" };
    first.start = first;
    const clicks = 1 + (seed % Math.max(1, Math.min(6, n - 1)));
    const move = { inputs: Array(clicks).fill({ control: "FMS_OUTER", value: 1 }), cursor: true, clicks, from: first, what: `${clicks} large-knob clicks` };
    steps.push(first, move);
  }
  if (kind === "cursor" || kind === "change") {
    if (sc.activeLeg >= 0 && sc.activeLeg + 1 < n) {
      let a = sc.activeLeg + 1;
      const isHold = i => !!sc.points.find(p => p.id === sc.route[i])?.hold;
      if (isHold(a) && a + 1 < n) a++;
      if (!isHold(a)) steps.push({ set: { activeLeg: a }, scenario: { ...sc, activeLeg: a }, change: true, what: `activeLeg ${a}` });
    }
    // With the cursor walk, the first change also turns the cursor off (one observation fewer).
    if (kind === "cursor" && n) {
      const off = { inputs: [{ control: "FMS_CRSR", value: 1 }], cursor: false };
      if (steps.at(-1)?.change) Object.assign(steps.at(-1), off, { what: `cursor off, ${steps.at(-1).what}` });
      else steps.push({ ...off, what: "cursor off" });
    }
    const cur = steps.at(-1)?.scenario ?? sc;
    let route;
    const after = cur.activeLeg + 2;
    if (n >= 4 && after < n && seed % 2) route = cur.route.filter((_, i) => i !== after);
    else route = [...cur.route.slice(0, Math.max(cur.activeLeg + 1, 1)), sc.spare, ...cur.route.slice(Math.max(cur.activeLeg + 1, 1))];
    const changed = { ...cur, route };
    steps.push({ set: { route }, scenario: changed, change: true, what: `route edited to ${route}` });
  }
  if (kind === "dto" && n >= 2) {
    const j = seed % n;
    steps.push({ inputs: [{ control: "FMS_CRSR", value: 1 }, ...Array(j).fill({ control: "FMS_OUTER", value: 1 }), { control: "DTO", value: 1 }, { control: "ENT", value: 1 }], scenario: { ...sc, activeLeg: j, dto: true }, what: `Direct-To entry ${j + 1} (${sc.route[j]}) from the list` });
  }
  if (kind === "offdto") {
    const chars = [...sc.offTarget].map(c => ({ control: "CHAR", value: c.charCodeAt(0) }));
    steps.push({ inputs: [{ control: "DTO", value: 1 }, { control: "FMS_OUTER", value: -1 }, { control: "FMS_INNER", value: 1 }, ...chars, { control: "ENT", value: 1 }, { control: "ENT", value: 1 }], scenario: { ...sc, activeLeg: -1, offDto: true }, what: `Direct-To ${sc.offTarget} (off the plan)` });
  }
  return steps;
}
