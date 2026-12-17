// Semantic contract: the WPT information pages (airport, intersection, NDB, VOR, user waypoint), the same on both
// profiles. What a pilot must be able to read on each page for the waypoint shown, computed from the scenario alone
// (../model.mjs): its identifier and facility details, position, frequencies, runways, and the nearest VOR or airport
// with radial or bearing and distance; and that selecting another waypoint by identifier shows that waypoint's
// information with nothing left over from the one before.
//
// Sources (sha256 in verification/sources.json):
//   Nav III 190-00498-08 Rev. A: p.167 and Figure 5-33 (p.168) airport, p.169 selecting an airport and a runway;
//     p.174 and Figure 5-39 intersection; p.176 and Figure 5-41 NDB; p.178 and Figure 5-43 VOR; p.180 and
//     Figure 5-45 user waypoint. Figures 5-37 and 5-40 (pp.172, 175) for the three-digit bearing form (080°, 029°).
//   NXi 190-02177-00 Rev. A: pp.146-147 and Figure 5-26 airport; p.154 and Figure 5-31 intersection; p.156 and
//     Figure 5-33 NDB; p.158 and Figure 5-35 VOR; p.162 and Figure 5-39 user waypoint. The NXi pages carry the same
//     items as the Nav III pages; the NXi figures print names in mixed case, so text is compared without case.
//   PHAK FAA-H-8083-25C ch.16: magnetic = true minus east variation; p.16-22: "a radial is defined as a line of
//     magnetic bearing extending outward from the VOR station" (so a radial uses the station's own variation).
//
// Neither guide shows a bearing or distance from the aircraft on these pages (Figures 5-33 to 5-45), so none is
// checked. Runway lighting and the airport's time zone are not checked: their input form is not documented.

import { distanceNm, courseTrue, toMagnetic, degreesMatch, distanceMatches, shownDegrees, MODEL } from "../model.mjs";
import { nm, feet, latlon, rowRight, row } from "../read.mjs";
import { rng, offset } from "../scenario.mjs";

// Pages: the scenario list each shows, its boxes by the guide's labels (first: the identifier box), and the box that
// holds another waypoint (nearest VOR or airport, or the user waypoint list) rather than the selected one's details.
export const PAGES = {
  AirportInfo: { kind: "APT", list: "airports", boxes: ["AIRPORT", "RUNWAYS", "FREQUENCIES"], cite: "Nav III p.167, Figure 5-33; NXi pp.146-147, Figure 5-26" },
  IntersectionInfo: { kind: "FIX", list: "fixes", boxes: ["INTERSECTION", "INFORMATION", "NEAREST VOR"], ref: "NEAREST VOR", cite: "Nav III p.174, Figure 5-39; NXi p.154, Figure 5-31" },
  NDBInfo: { kind: "NDB", list: "ndbs", boxes: ["NDB", "INFORMATION", "FREQUENCY", "NEAREST AIRPORT"], ref: "NEAREST AIRPORT", cite: "Nav III p.176, Figure 5-41; NXi p.156, Figure 5-33" },
  VORInfo: { kind: "VOR", list: "vors", boxes: ["VOR", "INFORMATION", "FREQUENCY", "NEAREST AIRPORT"], ref: "NEAREST AIRPORT", cite: "Nav III p.178, Figure 5-43; NXi p.158, Figure 5-35" },
  UserWPTInfo: { kind: "WPT", list: "users", boxes: ["USER WAYPOINT", "COMMENT", "REFERENCE WAYPOINTS", "USER WAYPOINT LIST"], ref: "USER WAYPOINT LIST", cite: "Nav III p.180, Figure 5-45; NXi p.162, Figure 5-39" },
};

export const assertions = [
  { id: "WPT-BOXES", evidence: "independent", text: "The page shows its boxes under the guide's labels", source: "Nav III pp.167, 174, 176, 178, Figure 5-45; NXi pp.147, 154, 156, 158, Figure 5-39" },
  { id: "WPT-ID", evidence: "independent", text: "The identifier box shows the identifier of one of the waypoints of the page's kind", source: "Figures 5-33, 5-39, 5-41, 5-43, 5-45 (NXi 5-26, 5-31, 5-33, 5-35, 5-39)" },
  { id: "WPT-APT-DEFAULT", evidence: "independent", text: "The airport page opens on the airport where the aircraft is (within 1 nm, our threshold), or with a flight plan loaded, on its destination", source: "Nav III p.167; NXi p.146" },
  { id: "WPT-USER-DEFAULT", evidence: "requirement", text: "The user waypoint page opens on the user waypoint nearest the aircraft", source: "README (WPT - USER WPT INFORMATION: the nearest until then); the guides do not say" },
  { id: "WPT-SELECT", evidence: "independent", text: "Entering an identifier and pressing ENT shows that waypoint; it stays after the FMS knob removes the cursor. Entry uses the README's keyboard equivalent of the small FMS knob", source: "Nav III pp.169, 174, 176, 178, 180; NXi pp.148, 154, 156, 158, 162" },
  { id: "WPT-STALE", evidence: "independent", text: "After another waypoint is selected, nothing of the previous waypoint's own information remains (fields the new one lacks are not filled from the old one)", source: "Same pages: the boxes show the selected waypoint's information" },
  { id: "WPT-APT-INFO", evidence: "independent", text: "Airport: facility name, city, elevation in feet, usage type, region, fuel available", source: "Nav III Figure 5-33 and p.168 (usage types); NXi Figure 5-26" },
  { id: "WPT-LATLON", evidence: "independent", text: "Latitude and longitude of the waypoint, to 0.01 minute", source: "Figures 5-33, 5-39, 5-41, 5-43 (N 39°22.73', W099°49.89'); NXi 5-26, 5-31, 5-33, 5-35, 5-39" },
  { id: "WPT-LATLON-FMT", evidence: "independent", text: "Latitude N/S with two-digit degrees, longitude E/W with three-digit degrees, minutes with two decimals", source: "Same figures" },
  { id: "WPT-APT-RWY", evidence: "independent", text: "Runway: designation of one of the airport's runways, with that runway's length x width in feet and surface", source: "Nav III Figure 5-33 (17-35, 5000FT x 75FT, HARD SURFACE); NXi Figure 5-26" },
  { id: "WPT-APT-SURFACE", evidence: "independent", text: "The surface is shown as the guide's surface type (Hard, Turf, Sealed, Gravel, Dirt, Soft, Unknown, Water)", source: "Nav III p.168; NXi p.147" },
  { id: "WPT-APT-RWY-SEL", evidence: "independent", text: "With the cursor on the runway designator, the small FMS knob shows each of the airport's runways in turn, each with its own dimensions and surface", source: "Nav III p.169 (Selecting a runway); NXi p.148" },
  { id: "WPT-APT-FREQ", evidence: "independent", text: "Frequencies: each use level with its own frequency", source: "Nav III Figure 5-33, Table 5-5; NXi Figure 5-26" },
  { id: "WPT-APT-FREQ-COUNT", evidence: "requirement", text: "At least four frequencies show at once (or all, if fewer)", source: "Assumption: Figure 5-33 shows four; the guides give no count" },
  { id: "WPT-REGION", evidence: "independent", text: "Region of an intersection, NDB or VOR", source: "Figures 5-39, 5-41, 5-43 (N CEN USA); NXi 5-31, 5-33, 5-35" },
  { id: "WPT-NAV-INFO", evidence: "independent", text: "NDB and VOR: facility name, nearest city, type (VORTAC, VOR-DME, NDB); frequency", source: "Nav III p.178, Figures 5-41, 5-43; NXi Figures 5-33, 5-35" },
  { id: "WPT-NDB-FREQ-FMT", evidence: "independent", text: "NDB frequency in kHz with one decimal", source: "Nav III Figure 5-41 (521.0); NXi Figure 5-33" },
  { id: "WPT-VOR-CLASS", evidence: "independent", text: "VOR class as LOW ALTITUDE, HIGH ALTITUDE or TERMINAL (input class codes L, H, T)", source: "Nav III p.178; NXi Figure 5-35 (Low Altitude)" },
  { id: "WPT-VOR-VAR", evidence: "independent", text: "VOR magnetic variation: whole degrees with E or W", source: "Nav III Figure 5-43 (8°E); NXi Figure 5-35" },
  { id: "WPT-INT-VOR", evidence: "independent", text: "Intersection's nearest VOR: the VOR nearest the intersection, its radial to the intersection (magnetic at the station) and distance", source: "Nav III p.174 NOTE and Figure 5-39 (RAD 243°, DIS 25.7NM); NXi p.154; PHAK p.16-22" },
  { id: "WPT-NAV-APT", evidence: "independent", text: "NDB or VOR nearest airport: the airport nearest the NDB or VOR, magnetic bearing and distance from it to the airport", source: "Nav III Figures 5-41, 5-43 (Bearing/Distance to Airport); NXi Figures 5-33, 5-35; PHAK ch.16" },
  { id: "WPT-BRG-FMT", evidence: "independent", text: "Bearings and radials show three digits and a degree sign", source: "Nav III Figures 5-37, 5-40 (080°, 029°), 5-39, 5-41, 5-43" },
  { id: "WPT-USER-INFO", evidence: "independent", text: "User waypoint: identifier, comment, latitude and longitude", source: "Nav III Figure 5-45; NXi Figure 5-39" },
  { id: "WPT-USER-REF", evidence: "requirement", text: "Reference for a user waypoint given by position: the nearest VOR's radial to it and the nearest airport's bearing to it, with distances", source: "README (WPT - USER WPT INFORMATION); the guide's reference box is the defining waypoint (Figure 5-45), which host points do not carry" },
  { id: "WPT-USER-LIST", evidence: "independent", text: "User waypoint list: each user waypoint's identifier with its comment", source: "Nav III Figure 5-45 (User Waypoint List: Identifier, Comment); NXi Figure 5-39; README: every user waypoint" },
  { id: "WPT-USER-COUNT", evidence: "independent", text: "Number of user waypoints used, of 1000", source: "Nav III p.180, Figure 5-45 (USED WPTS 1 / 1000); NXi Figure 5-39" },
];

export const FINDINGS = [
  { id: "WPT-F1", assertion: "WPT-APT-DEFAULT", field: "plan", waive: true, text: "With a flight plan loaded, the airport page opens on the nearest airport (or the one the aircraft is at), not the plan's destination" },
  { id: "WPT-F2", assertion: "WPT-APT-INFO", field: "use", profiles: ["nxi"], waive: true, text: "NXi airport page omits the usage type (Public)" },
  { id: "WPT-F3", assertion: "WPT-APT-INFO", field: "region", profiles: ["nxi"], waive: true, text: "NXi airport page omits the region" },
  { id: "WPT-F4", assertion: "WPT-APT-INFO", field: "fuel", profiles: ["nxi"], waive: true, text: "NXi airport page omits fuel available" },
  { id: "WPT-F5", assertion: "WPT-APT-SURFACE", profiles: ["classic"], accept: true, text: "Classic airport page shows the runway's published surface (ASPHALT) instead of the guide's surface type (HARD SURFACE)" },
  { id: "WPT-F13", assertion: "WPT-APT-SURFACE", field: "type", profiles: ["nxi"], accept: s => /^(GRAVEL|DIRT|WATER):TURF SURFACE$/.test(s), text: "NXi airport page shows gravel, dirt and water runways as TURF SURFACE; the guide lists Gravel, Dirt and Water as their own surface types" },
  { id: "WPT-F14", assertion: "WPT-APT-RWY", field: "surface:WATER", profiles: ["nxi"], waive: true, text: "NXi airport page shows no surface for a water runway" },
  { id: "WPT-F6", assertion: "WPT-VOR-CLASS", profiles: ["classic", "nxi"], accept: true, text: "VOR class shows the class code (L) instead of LOW ALTITUDE, HIGH ALTITUDE or TERMINAL" },
  { id: "WPT-F7", assertion: "WPT-NDB-FREQ-FMT", profiles: ["classic", "nxi"], accept: s => /^\d{3,4}$/.test(s), text: "An NDB frequency given in whole kHz shows without the decimal (338 for 338.0)" },
  { id: "WPT-F8", assertion: "WPT-BRG-FMT", profiles: ["classic"], accept: s => /^\d{1,2}(\.\d)?°$/.test(s), text: "Classic bearings under 100 degrees show without leading zeros (36° for 036°), as SEM-F1 on the NRST pages" },
  { id: "WPT-F9", assertion: "WPT-USER-LIST", field: "comment", waive: true, text: "The user waypoint list shows each waypoint's distance instead of its comment" },
  { id: "WPT-F10", assertion: "WPT-USER-COUNT", waive: true, text: "The user waypoint page omits the number of user waypoints used (USED WPTS n / 1000)" },
  { id: "WPT-F11", assertion: "WPT-BOXES", field: "COMMENT", profiles: ["classic"], waive: true, text: "Classic user waypoint page has no COMMENT box; the comment shows under the identifier" },
  { id: "WPT-F12", assertion: "WPT-BOXES", field: "REFERENCE WAYPOINTS", profiles: ["classic"], accept: true, text: "Classic user waypoint page labels the reference box REFERENCE" },
];

// ---- Scenario ----

const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const word = (r, n) => Array.from({ length: n }, () => LETTERS[r.int(0, 25)]).join("");
const USES = ["ATIS", "ASOS", "AWOS", "TOWER", "GROUND", "CLEARANCE", "UNICOM", "MULTICOM", "APPROACH", "DEPARTURE", "CENTER"];
const SURFACES = ["ASPHALT", "CONCRETE", "TURF", "GRAVEL", "DIRT", "WATER"];
const REGIONS = ["N CEN USA", "S CEN USA", "NE USA", "NW USA", "SE USA", "SW USA", "ALASKA", "CANADA"];
export const VOR_CLASS = { H: "HIGH ALTITUDE", L: "LOW ALTITUDE", T: "TERMINAL" };
// Nav III p.168 surface types, from the published surface.
export const SURFACE_TYPE = { ASPHALT: "HARD", CONCRETE: "HARD", TURF: "TURF", GRAVEL: "GRAVEL", DIRT: "DIRT", WATER: "WATER" };
const AT_AIRPORT_NM = 1;

// A scenario: aircraft position and variation, and airports, VORs, NDBs, intersections and user waypoints around it,
// each with the optional details sometimes missing. opts.plan forces a loaded flight plan; opts.place a position
// ("dateline", "polar").
export function scenario(seed, kind, opts = {}) {
  const r = rng(seed);
  const place = opts.place ?? r.pick(["any", "any", "any", "dateline", "polar"]);
  const lat = place === "polar" ? r.pick([1, -1]) * r.between(66, 78) : r.between(-60, 60);
  const lon = place === "dateline" ? r.pick([1, -1]) * r.between(179.3, 179.99) : r.between(-179, 179);
  const here = { lat: +lat.toFixed(4), lon: +lon.toFixed(4) };
  const magVar = +r.pick([0, Math.round(r.between(-20, 20)), r.between(-20, 20), r.between(-35, 35), -0.4]).toFixed(1);
  const used = new Set();
  const uid = (len, prefix = "") => { let s; do { s = prefix; while (s.length < len) s += LETTERS[r.int(0, 25)]; } while (used.has(s)); used.add(s); return s; };
  const near = (lo = 2, hi = 80) => offset(here, r.between(lo, hi), r.between(0, 360));
  const opt = (p, v) => (r.chance(p) ? v : undefined);
  const count = (k, lo, hi) => (k === kind ? Math.max(2, r.int(lo, hi)) : r.int(lo, hi));

  const plan = opts.plan ?? r.chance(0.2);
  const atAirport = r.chance(0.6);
  const airports = Array.from({ length: Math.max(plan ? 2 : 1, count("APT", 1, 5)) }, (_, i) => {
    const nr = r.pick([0, 1, 1, 2, 3, 4]);
    const rws = new Set();
    const runways = Array.from({ length: nr }, () => {
      let a; do a = r.int(1, 18); while (rws.has(a)); rws.add(a);
      const sfx = r.pick(["", "", "L", "R"]);
      return { id: `${String(a).padStart(2, "0")}${sfx}-${String(a + 18)}${sfx === "L" ? "R" : sfx === "R" ? "L" : ""}`, length: r.int(16, 240) * 50, width: r.pick([40, 50, 60, 75, 100, 150]), surface: r.pick(SURFACES) };
    });
    const uses = [...USES].sort(() => r.next() - 0.5).slice(0, r.pick([0, 1, 2, 3, 4, 5, 6]));
    return {
      id: uid(4, "K"), name: word(r, r.int(3, 7)) + " " + r.pick(["MUN", "RGNL", "INTL", "FLD", "CO"]),
      city: opt(0.75, word(r, r.int(4, 8)) + " " + word(r, 2)), region: opt(0.7, r.pick(REGIONS)), use: opt(0.75, r.pick(["PUBLIC", "PRIVATE", "MILITARY"])), fuel: opt(0.6, r.pick(["AVGAS", "JET"])),
      ...(i === 0 && atAirport ? offset(here, r.between(0.02, 0.5), r.between(0, 360)) : near(6)),
      elev: r.int(-60, 12000), runways,
      freqs: uses.map(use => ({ use, freq: (118 + r.int(0, 759) * 0.025).toFixed(3) })), approaches: [],
    };
  });
  const vors = Array.from({ length: count("VOR", 0, 4) }, () => {
    const decl = r.chance(0.2) ? undefined : Math.round(magVar) + r.pick([0, 0, 0, r.int(-6, 6)]);
    return { id: uid(3), type: "VOR", ...near(), name: opt(0.9, word(r, r.int(4, 9))), city: opt(0.75, word(r, r.int(4, 8)) + " " + word(r, 2)), region: opt(0.7, r.pick(REGIONS)),
      freq: opt(0.92, (108 + r.int(0, 199) * 0.05).toFixed(2)), cls: opt(0.85, r.pick(["H", "L", "T"])), kind: r.pick(["VOR", "VOR-DME", "VORTAC"]), magVar: decl };
  });
  const ndbs = Array.from({ length: count("NDB", 0, 4) }, () => {
    const khz = r.int(190, 535);
    return { id: uid(r.pick([2, 3])), type: "NDB", ...near(), name: opt(0.9, word(r, r.int(4, 8))), city: opt(0.75, word(r, r.int(4, 8)) + " " + word(r, 2)), region: opt(0.7, r.pick(REGIONS)),
      freq: opt(0.92, r.chance(0.5) ? String(khz) : khz + "." + r.pick([0, 5])), kind: "NDB" };
  });
  const fixes = Array.from({ length: count("FIX", 0, 4) }, () => ({ id: uid(5), type: "FIX", ...near(), region: opt(0.7, r.pick(REGIONS)) }));
  const users = Array.from({ length: count("WPT", 0, 5) }, () => ({ id: uid(r.int(4, 6)), type: "WPT", ...near(0.5), name: opt(0.85, word(r, 3) + r.int(100, 359) + " / " + r.int(2, 99)) }));
  const route = plan ? [airports[0].id, airports[1 + r.int(0, airports.length - 2)].id] : [];
  return { seed, kind, here, magVar, airports, vors, ndbs, fixes, users, route };
}

const clean = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));

// State for set(): every waypoint as points, airports with their details, the aircraft, and the plan (both of its
// airports must still exist, for minimized scenarios).
export function state(sc) {
  const ids = new Set(sc.airports.map(a => a.id));
  const route = sc.route.length === 2 && sc.route.every(id => ids.has(id)) ? sc.route : [];
  return {
    points: [...sc.vors, ...sc.ndbs, ...sc.fixes, ...sc.users].map(clean), airports: sc.airports.map(clean), stations: [],
    lat: sc.here.lat, lon: sc.here.lon, magVar: sc.magVar, route, activeLeg: route.length ? 1 : -1, directFrom: null, vtf: false,
  };
}

// ---- Reading ----

const up = s => String(s).toUpperCase();
const has = (runs, s) => runs.some(t => up(t.text) === up(s));
// Bearing or radial, whole degrees or tenths: "080°", "211.3°".
const bearing = s => { const m = /^(\d{1,3}(?:\.\d)?)°$/.exec(s); return m ? { value: +m[1], padded: m[1].split(".")[0].length === 3 } : null; };
const ambiguous = (a, b) => Math.abs(a - b) <= Math.max(a, b) * MODEL.distRel + 0.05;

// Each run, and each pair of neighboring runs in a row joined by a space ("N 39°" "10.04'"), as a lat/lon candidate.
function latLons(runs) {
  const out = [];
  const add = text => { const v = latlon(text); if (v) out.push({ ...v, text }); };
  for (const t of runs) add(t.text);
  for (const t of runs) { const r = row(runs, t), i = r.indexOf(t); if (i >= 0 && r[i + 1]) add(t.text + " " + r[i + 1].text); }
  return out;
}
const LAT_FMT = /^[NS] ?\d{2}° ?\d{2}\.\d{2}'$/, LON_FMT = /^[EW] ?\d{3}° ?\d{2}\.\d{2}'$/;
const MIN = 0.005 / 60 + 1e-9; // half of the 0.01 minute shown

// The information window: the guide's box labels, and the runs under each. Geometry only: the identifier box's
// label anchors the window's left edge; the bezel (right 13%) and the softkeys (bottom 16%) are outside it.
export function panel(texts, spec, d) {
  const { width: W, height: H } = d.svg.getBoundingClientRect();
  const isLabel = (t, l) => up(t.text) === l;
  const top = texts.filter(t => t.cx > W * 0.5 && t.cx < W * 0.87 && isLabel(t, spec.boxes[0])).sort((a, b) => a.cy - b.cy)[0];
  if (!top) return null;
  // The window's contents start a little left of its labels (about 1% of the width on both profiles); the map ends
  // further left. Width-based, so a fallback font on a first render (smaller runs) reads the same.
  const left = top.x - W * 0.012, right = W * 0.87, bottom = H * 0.84;
  const runs = texts.filter(t => t.x >= left && t.x + t.w <= right && t.cy >= top.cy - top.h * 0.6 && t.cy <= bottom);
  const labels = {};
  for (const l of spec.boxes) { const m = runs.filter(t => isLabel(t, l)).sort((a, b) => a.cy - b.cy)[0]; if (m) labels[l] = m; }
  const all = Object.values(labels).sort((a, b) => a.cy - b.cy);
  const box = l => {
    const a = labels[l];
    if (!a) return null;
    const next = all.find(o => o.cy > a.cy + a.h * 0.5);
    return runs.filter(t => !all.includes(t) && t.cy > a.cy + a.h * 0.4 && t.cy < (next ? next.cy - next.h * 0.4 : bottom + 1));
  };
  return { runs: runs.filter(t => !all.includes(t)), labels, box };
}

// Facts the previous selection left behind are tracked per rendered scenario (the same object through a run).
const memo = new WeakMap();

// ---- Check ----

// `selected` is 0 for the page as it opens, else the identifier just entered (see walk()). `step` carries runway
// selection state.
export function check(texts, sc, page, profile, R, selected = 0, d, step) {
  const spec = PAGES[page];
  const items = sc[spec.list];
  const P = panel(texts, spec, d);
  if (!P) return R.fail("WPT-BOXES", `${page}: no ${spec.boxes[0]} box`, spec.boxes[0]);
  for (const l of spec.boxes) if (!P.labels[l]) {
    const alt = l === "REFERENCE WAYPOINTS" && has(P.runs, "REFERENCE");
    R.form("WPT-BOXES", false, alt, `${page}: no box labeled ${l}`, l);
  }
  const ref = spec.ref ? (P.box(spec.ref) ?? []) : [];
  const own = P.runs.filter(t => !ref.includes(t));
  const idBox = P.box(spec.boxes[0]) ?? own;

  // Which waypoint is shown, and which one should be.
  const shown = items.find(p => has(idBox, p.id));
  let want = null, wantId = "WPT-SELECT", field;
  if (selected) want = items.filter(p => p.id === selected);
  else if (spec.kind === "APT") {
    const st = state(sc);
    if (st.route.length) { want = items.filter(a => a.id === st.route[1]); wantId = "WPT-APT-DEFAULT"; field = "plan"; }
    else {
      const at = items.map(a => ({ a, d: distanceNm(sc.here, a) })).sort((x, y) => x.d - y.d)[0];
      if (at && at.d <= AT_AIRPORT_NM) { want = [at.a]; wantId = "WPT-APT-DEFAULT"; field = "located"; }
    }
  } else if (spec.kind === "WPT" && items.length) {
    const ds = items.map(p => ({ p, d: distanceNm(sc.here, p) })).sort((x, y) => x.d - y.d);
    want = ds.filter(x => ambiguous(x.d, ds[0].d)).map(x => x.p); wantId = "WPT-USER-DEFAULT";
  }
  const what = selected ? `after entering ${selected}` : "as opened";
  if (!items.length) return;
  if (!R.check("WPT-ID", shown, `${page} ${what}: the identifier box shows none of ${items.map(p => p.id)} (box: ${idBox.map(t => t.text)})`)) return;
  if (want) R.check(wantId, want.includes(shown), `${page} ${what}: shows ${shown.id}, expected ${want.map(p => p.id).join(" or ")}`, field);

  // Nothing of the previous selection's own details may remain. A run starts with no previous selection.
  if (!step) memo.delete(sc);
  const m = memo.get(sc) ?? {};
  if (m.prev && m.prev.id !== shown.id) stale(own, idBox, m.prev, shown, page, R);
  memo.set(sc, { ...m, prev: shown });

  const ctx = `${page}: ${shown.id}`;
  const miss = (id, what, f) => R.fail(id, `${ctx}: ${what} not shown`, f);

  // Position (all pages).
  const lls = latLons(own);
  for (const axis of ["lat", "lon"]) {
    const v = lls.find(x => x.axis === axis && Math.abs(x.value - shown[axis]) <= MIN);
    const id = spec.kind === "WPT" ? "WPT-USER-INFO" : "WPT-LATLON";
    if (!v) { miss(id, `${axis === "lat" ? "latitude" : "longitude"} ${shown[axis]} (${lls.filter(x => x.axis === axis).map(x => x.text)})`, axis); continue; }
    R.check("WPT-LATLON-FMT", (axis === "lat" ? LAT_FMT : LON_FMT).test(v.text), `${ctx}: ${axis} shown as ${v.text}`, axis);
  }

  if (spec.kind === "APT") checkAirport(shown, own, P, ctx, R, miss, step, sc);
  if (spec.kind === "FIX") {
    if (shown.region && !has(own, shown.region)) miss("WPT-REGION", `region ${shown.region}`, "region");
    nearestRef(sc.vors, shown, ref, ctx, R, "WPT-INT-VOR", v => [toMagnetic(courseTrue(v, shown), v.magVar ?? sc.magVar)], "radial from");
  }
  if (spec.kind === "NDB" || spec.kind === "VOR") {
    const info = P.box("INFORMATION") ?? own, fbox = P.box("FREQUENCY") ?? own;
    if (shown.name && !has(own, shown.name)) miss("WPT-NAV-INFO", `facility name ${shown.name}`, "name");
    if (shown.city && !has(own, shown.city)) miss("WPT-NAV-INFO", `city ${shown.city}`, "city");
    if (!has(spec.kind === "VOR" ? idBox : info, shown.kind)) miss("WPT-NAV-INFO", `type ${shown.kind}`, "type");
    if (shown.region && !has(info, shown.region)) miss("WPT-REGION", `region ${shown.region}`, "region");
    if (shown.freq) {
      const f = fbox.find(t => /^\d{3,4}(\.\d{1,3})?$/.test(t.text) && Math.abs(+t.text - +shown.freq) < 1e-6);
      if (!f) miss("WPT-NAV-INFO", `frequency ${shown.freq} (box: ${fbox.map(t => t.text)})`, "frequency");
      else if (spec.kind === "NDB") R.form("WPT-NDB-FREQ-FMT", /^\d{3,4}\.\d$/.test(f.text), f.text, `${ctx}: NDB frequency shown as ${f.text}`);
      else R.check("WPT-NAV-INFO", /^1\d{2}\.\d{2}$/.test(f.text), `${ctx}: VOR frequency shown as ${f.text}`, "frequency");
    }
    if (spec.kind === "VOR") {
      if (shown.cls) R.form("WPT-VOR-CLASS", has(info, VOR_CLASS[shown.cls]), has(info, shown.cls), `${ctx}: class ${VOR_CLASS[shown.cls]} not shown (box: ${info.map(t => t.text)})`);
      if (shown.magVar !== undefined) {
        const want = shown.magVar === 0 ? /^0°[EW]?$/ : new RegExp(`^${Math.abs(shown.magVar)}°${shown.magVar > 0 ? "E" : "W"}$`);
        R.check("WPT-VOR-VAR", info.some(t => want.test(t.text)), `${ctx}: variation ${shown.magVar} not shown as ${Math.abs(shown.magVar)}°${shown.magVar >= 0 ? "E" : "W"} (box: ${info.map(t => t.text)})`);
      }
    }
    // The guides do not say which variation the bearing to the airport uses: the area's, or a VOR's own, is accepted.
    nearestRef(sc.airports, shown, ref, ctx, R, "WPT-NAV-APT", a => [toMagnetic(courseTrue(shown, a), sc.magVar), ...(shown.magVar !== undefined ? [toMagnetic(courseTrue(shown, a), shown.magVar)] : [])], "bearing to");
  }
  if (spec.kind === "WPT") {
    if (shown.name && !has(own, shown.name)) miss("WPT-USER-INFO", `comment ${shown.name}`, "comment");
    nearestRef(sc.vors, shown, own, ctx, R, "WPT-USER-REF", v => [toMagnetic(courseTrue(v, shown), v.magVar ?? sc.magVar)], "radial from", "vor");
    nearestRef(sc.airports, shown, own, ctx, R, "WPT-USER-REF", a => [toMagnetic(courseTrue(a, shown), sc.magVar)], "bearing from", "airport");
    const list = P.box("USER WAYPOINT LIST") ?? [];
    const visible = Math.min(items.length, 5);
    const listed = items.filter(u => has(list, u.id));
    R.check("WPT-USER-LIST", listed.length >= visible, `${page}: list shows ${listed.map(u => u.id)}, expected at least ${visible} of ${items.map(u => u.id)}`, "id");
    for (const u of listed) if (u.name) {
      const at = list.find(t => up(t.text) === u.id);
      R.check("WPT-USER-LIST", rowRight(list, at).some(t => up(t.text) === up(u.name)), `${page}: list row ${u.id} has no comment ${u.name} (row: ${rowRight(list, at).map(t => t.text)})`, "comment");
    }
    const usedLabel = texts.find(t => /^USED (WPTS|WAYPOINTS)$/i.test(t.text));
    const usedRow = usedLabel ? rowRight(texts, usedLabel).map(t => t.text).join(" ").replace(/\s+/g, "") : "";
    R.check("WPT-USER-COUNT", usedRow === `${items.length}/1000`, `${page}: no USED WPTS ${items.length} / 1000 (shown: ${usedLabel ? usedRow : "none"})`);
  }
}

function checkAirport(a, own, P, ctx, R, miss, step, sc) {
  const abox = P.box("AIRPORT") ?? own;
  if (!has(abox, a.name)) miss("WPT-APT-INFO", `facility name ${a.name}`, "name");
  if (a.city && !has(abox, a.city)) miss("WPT-APT-INFO", `city ${a.city}`, "city");
  if (!abox.some(t => feet(t.text)?.value === a.elev)) miss("WPT-APT-INFO", `elevation ${a.elev}FT`, "elevation");
  if (a.use && !has(abox, a.use)) miss("WPT-APT-INFO", `usage ${a.use}`, "use");
  if (a.region && !has(abox, a.region)) miss("WPT-APT-INFO", `region ${a.region}`, "region");
  if (a.fuel && !has(abox, a.fuel)) miss("WPT-APT-INFO", `fuel ${a.fuel}`, "fuel");

  // Runways: one at a time, any of the airport's, with its own dimensions and surface.
  const rbox = P.box("RUNWAYS") ?? own;
  const dims = rw => new RegExp(`^${rw.length}\\s*FT\\s*[xX×]\\s*${rw.width}\\s*FT$`, "i");
  const dimsShown = rw => rbox.some(t => dims(rw).test(t.text) || dims(rw).test(row(rbox, t).map(c => c.text).join(" ")));
  if (a.runways.length) {
    const rw = a.runways.find(r => has(rbox, r.id));
    if (R.check("WPT-APT-RWY", rw, `${ctx}: no runway designation of ${a.runways.map(r => r.id)} (box: ${rbox.map(t => t.text)})`, "designation")) {
      if (!dimsShown(rw)) miss("WPT-APT-RWY", `runway ${rw.id} ${rw.length}FT x ${rw.width}FT`, "dimensions");
      for (const o of a.runways) if (o !== rw && has(rbox, o.id)) R.fail("WPT-APT-RWY", `${ctx}: runways ${rw.id} and ${o.id} both shown`, "designation");
      for (const o of a.runways) if (o !== rw && (o.length !== rw.length || o.width !== rw.width) && dimsShown(o)) R.fail("WPT-APT-RWY", `${ctx}: runway ${rw.id} shows ${o.id}'s dimensions ${o.length} x ${o.width}`, "stale");
      // Shown as the guide's type (passes), as the published surface (alt true), or as another type (alt names both).
      const type = SURFACE_TYPE[rw.surface];
      const typed = rbox.some(t => new RegExp(`^${type}( SURFACE)?$`, "i").test(t.text));
      const other = rbox.find(t => new RegExp(`^(${[...new Set(Object.values(SURFACE_TYPE)), "SEALED", "SOFT", "UNKNOWN"].join("|")})( SURFACE)?$`, "i").test(t.text));
      if (typed) { /* as the guide shows it */ }
      else if (has(rbox, rw.surface)) R.form("WPT-APT-SURFACE", false, true, `${ctx}: runway ${rw.id} surface ${rw.surface} shown as published, not as ${type} SURFACE`);
      else if (other) R.form("WPT-APT-SURFACE", false, `${rw.surface}:${up(other.text)}`, `${ctx}: runway ${rw.id} surface ${rw.surface} shown as ${other.text}, expected ${type} SURFACE`, "type");
      else miss("WPT-APT-RWY", `runway ${rw.id} surface ${type} SURFACE (${rw.surface})`, `surface:${rw.surface}`);
      if (step?.rw !== undefined) {
        const m = memo.get(sc);
        m.rws = new Set([...(m.rws ?? []), rw.id]);
        if (step.rw > 0) R.check("WPT-APT-RWY-SEL", rw.id !== m.lastRw, `${ctx}: the small FMS knob did not change runway ${rw.id}`);
        m.lastRw = rw.id;
        if (step.rwLast) R.check("WPT-APT-RWY-SEL", m.rws.size === a.runways.length, `${ctx}: the small FMS knob showed ${[...m.rws]} of ${a.runways.map(r => r.id)}`);
      }
    }
  }

  // Frequencies: every use shown is level with its own frequency; at least four (or all) shown.
  const fbox = P.box("FREQUENCIES") ?? own;
  let good = 0;
  for (const f of a.freqs) {
    const at = fbox.filter(t => up(t.text) === f.use);
    if (!at.length) continue;
    const ok = at.some(u => rowRight(fbox, u).some(t => /^\d{3}\.\d{2,3}$/.test(t.text) && Math.abs(+t.text - +f.freq) < 1e-6));
    if (R.check("WPT-APT-FREQ", ok, `${ctx}: ${f.use} is not level with ${f.freq} (row: ${rowRight(fbox, at[0]).map(t => t.text)})`, "frequency")) good++;
  }
  R.check("WPT-APT-FREQ-COUNT", good >= Math.min(4, a.freqs.length), `${ctx}: ${good} frequencies shown correctly, expected ${Math.min(4, a.freqs.length)} of ${a.freqs.map(f => f.use + " " + f.freq)}`);
}

// The nearest of `cands` to waypoint `w`, shown in `box` as identifier with bearing and distance level with it.
// `expected(c)` gives the acceptable magnetic bearings for candidate c. Ties the model cannot order are ambiguous.
function nearestRef(cands, w, box, ctx, R, id, expected, how, field) {
  if (!cands.length) return;
  const ds = cands.map(c => ({ c, d: distanceNm(w, c) })).sort((x, y) => x.d - y.d);
  const ok = ds.filter(x => ambiguous(x.d, ds[0].d));
  const at = box.find(t => ok.some(x => x.c.id === t.text));
  const f = field ? field + " " : "";
  if (!R.check(id, at, `${ctx}: nearest ${f}${ok.map(x => x.c.id).join(" or ")} (${ds[0].d.toFixed(1)} nm) not shown (shown: ${box.map(t => t.text)})`, field ?? "id")) return;
  const x = ok.find(x => x.c.id === at.text);
  // In a box of its own (nearest VOR or airport) the values may sit on rows below the identifier; in the user page's
  // reference rows (field given) they are level with it.
  const cells = rowRight(box, at).concat(field ? [] : box.filter(t => t.cy > at.cy + at.h * 0.4).sort((p, q) => p.cy - q.cy || p.x - q.x));
  const b = cells.map(t => ({ t, v: bearing(t.text) })).find(y => y.v), dd = cells.map(t => ({ t, v: nm(t.text) })).find(y => y.v);
  const want = expected(x.c);
  if (R.check(id, b, `${ctx}: ${at.text} shows no ${how.split(" ")[0]}`, (field ? field + ":" : "") + "bearing")) {
    R.check(id, want.some(v => degreesMatch(b.v.value, v)), `${ctx}: ${how} ${at.text} shown ${b.t.text}, expected ${want.map(v => String(shownDegrees(v)).padStart(3, "0") + "°").join(" or ")} (${want.map(v => v.toFixed(2)).join(", ")})`, (field ? field + ":" : "") + "bearing");
    R.form("WPT-BRG-FMT", b.v.padded, b.t.text, `${ctx}: ${at.text} ${b.t.text} is not three digits`);
  }
  if (R.check(id, dd, `${ctx}: ${at.text} shows no distance`, (field ? field + ":" : "") + "distance"))
    R.check(id, distanceMatches(dd.v.value, x.d, dd.v.decimals ? 10 ** -dd.v.decimals : 1), `${ctx}: distance ${at.text} shown ${dd.t.text}, expected ${x.d.toFixed(2)} nm`, (field ? field + ":" : "") + "distance");
}

// The previous waypoint's own details that differ from the new one's must be gone from the page.
function stale(own, idBox, prev, cur, page, R) {
  const ctx = `${page}: after ${prev.id} then ${cur.id}`;
  const gone = (s, f) => { if (s && up(s) !== up(cur[f] ?? "") && has(own, s)) R.fail("WPT-STALE", `${ctx}: ${prev.id}'s ${f} ${s} still shown`, f); };
  R.check("WPT-STALE", !has(idBox, prev.id), `${ctx}: ${prev.id} still in the identifier box`, "id");
  for (const f of ["name", "city", "region", "use", "fuel"]) gone(prev[f], f);
  const isFreq = (t, f) => /^\d{3,4}(\.\d{1,3})?$/.test(t.text) && Math.abs(+t.text - +f) < 1e-6;
  if (prev.freq && +prev.freq !== +(cur.freq ?? -1) && own.some(t => isFreq(t, prev.freq))) R.fail("WPT-STALE", `${ctx}: ${prev.id}'s frequency ${prev.freq} still shown`, "frequency");
  for (const axis of ["lat", "lon"]) if (Math.abs(prev[axis] - cur[axis]) > 0.02 / 60 && latLons(own).some(x => x.axis === axis && Math.abs(x.value - prev[axis]) <= MIN)) R.fail("WPT-STALE", `${ctx}: ${prev.id}'s ${axis} still shown`, axis);
  if (prev.elev !== undefined && prev.elev !== cur.elev && own.some(t => feet(t.text)?.value === prev.elev)) R.fail("WPT-STALE", `${ctx}: ${prev.id}'s elevation ${prev.elev}FT still shown`, "elevation");
  for (const rw of prev.runways ?? []) if (!(cur.runways ?? []).some(r => r.id === rw.id) && has(own, rw.id)) R.fail("WPT-STALE", `${ctx}: ${prev.id}'s runway ${rw.id} still shown`, "runway");
  for (const f of prev.freqs ?? []) if (!(cur.freqs ?? []).some(g => +g.freq === +f.freq) && own.some(t => isFreq(t, f.freq))) R.fail("WPT-STALE", `${ctx}: ${prev.id}'s ${f.use} ${f.freq} still shown`, "frequency");
}

// ---- Control behavior ----

const key = c => ({ control: "CHAR", value: c.charCodeAt(0) });
const enter = id => [{ control: "FMS_CRSR", value: 1 }, ...[...id].map(key), { control: "ENT", value: 1 }, { control: "FMS_CRSR", value: 1 }];

// Select another waypoint of the page's kind by identifier (Nav III pp.169, 174, 176, 178, 180: enter an identifier,
// ENT, push the FMS knob to remove the cursor), one other than the waypoint the page most likely opened on (the
// default airport, else the one nearest the aircraft), so that leftovers can show. On the airport page, then step
// through its runways: the large FMS knob puts the cursor on the runway designator, the small knob changes runway
// (Nav III p.169).
export function walk(sc, seed, profile, page) {
  const spec = PAGES[page];
  const items = sc[spec.list];
  if (items.length < 2) return [];
  const st = state(sc);
  const likely = spec.kind === "APT" && st.route.length ? st.route[1] : [...items].sort((a, b) => distanceNm(sc.here, a) - distanceNm(sc.here, b))[0].id;
  const r = rng(seed ^ 0x5bd1e995);
  const others = items.filter(p => p.id !== likely).sort(() => r.next() - 0.5);
  const t = (spec.kind === "APT" && others.find(a => a.runways.length >= 2)) || others[0];
  const steps = [{ inputs: enter(t.id), selected: t.id, what: `entering ${t.id}, ENT, cursor off` }];
  if (spec.kind === "APT" && t.runways.length >= 2) {
    const n = t.runways.length;
    steps.push({ inputs: [{ control: "FMS_CRSR", value: 1 }, { control: "FMS_OUTER", value: 1 }], selected: t.id, rw: 0, what: "cursor on, large knob to the runway" });
    for (let k = 1; k < n; k++) steps.push({ inputs: [{ control: "FMS_INNER", value: 1 }], selected: t.id, rw: k, rwLast: k === n - 1, what: `small knob, runway step ${k}` });
  }
  return steps;
}
