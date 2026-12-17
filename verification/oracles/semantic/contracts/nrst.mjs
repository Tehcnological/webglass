// Semantic contract: the NRST pages, the same on both profiles. What a pilot must be able to read on each page,
// computed from the scenario alone (../model.mjs): the nearest list, and the selected entry's information boxes.
//
// Sources (sha256 in verification/sources.json):
//   Nav III 190-00498-08 Rev. A: p.171 and Figure 5-37 (p.172) airports; p.175 and Figure 5-40 intersections;
//     p.177 and Figure 5-42 NDBs; p.179 and Figure 5-44 VORs; p.180 and Figure 5-46 user waypoints.
//   NXi 190-02177-00 Rev. A: pp.151-152 airports; p.155 intersections; p.157 NDBs; p.159 VORs; p.163 user waypoints.

import { nearest, ambiguousOrder, degreesMatch, distanceMatches, shownDegrees, distanceNm, courseTrue, toMagnetic, NEAREST } from "../model.mjs";
import { degrees, nm, feet, latlon, rowRight, row, highlighted, boxAround, colorName, frameAround } from "../read.mjs";
import { observeShapes, observeTexts } from "../observe.mjs";
import { rng, ids, spread } from "../scenario.mjs";

// Pages, with how many entries each guide says are visible at once.
export const PAGES = {
  NearestAirports: { kind: "APT", visible: { classic: 5, nxi: 5 }, cite: "Nav III p.171; NXi p.152" },
  NearestIntersections: { kind: "FIX", visible: { classic: 11, nxi: 12 }, cite: "Nav III p.175; NXi p.155" },
  NearestNDB: { kind: "NDB", visible: { classic: 11, nxi: 12 }, cite: "Nav III p.177; NXi p.157" },
  NearestVOR: { kind: "VOR", visible: { classic: 11, nxi: 12 }, cite: "Nav III p.179; NXi p.159" },
  NearestUserWaypoints: { kind: "WPT", visible: { classic: null, nxi: null }, cite: "Nav III p.180; NXi p.163 (no visible count given)" },
};
// Nearest Frequencies: its own boxes (Nav III Figure 4-12, p.110), checked by checkFrequencies.
export const FREQ_PAGE = { page: "NearestFrequencies", kind: "STN", cite: "Nav III Figure 4-12 (p.110), pp.107-108" };

// Each assertion, its evidence class and source. "independent": from the guides and the model here, not from
// the code under test. "requirement": from this package's README, an owner decision or an interpretation the
// guides do not settle.
export const assertions = [
  { id: "NRST-ORDER", evidence: "independent", text: "Entries are the nearest within 200 nm, nearest first, top to bottom", source: "Nav III pp.171-180; NXi pp.151-163" },
  { id: "NRST-COUNT", evidence: "independent", text: "As many entries as the guide says are visible at once (or all, if fewer)", source: "Nav III pp.171, 175, 177, 179; NXi pp.152, 155, 157, 159" },
  { id: "NRST-COUNT-MIN", evidence: "requirement", text: "Where the guide gives no count (user waypoints), at least five entries show at once", source: "Assumption: the airports page's five" },
  { id: "NRST-RANGE", evidence: "independent", text: "Nothing beyond 200 nm, and nothing past the 25 nearest, is listed", source: "Nav III pp.170, 175, 177, 179; NXi p.150" },
  { id: "NRST-BRG", evidence: "independent", text: "Each entry's bearing is the magnetic bearing to it from the aircraft, whole degrees, 360 for north", source: "Nav III Figures 5-37, 5-40, 5-42, 5-44; PHAK ch.16" },
  { id: "NRST-BRG-FMT", evidence: "independent", text: "Bearings show three digits and a degree sign", source: "Nav III Figures 5-37, 5-40, 5-44 (080°, 029°)" },
  { id: "NRST-DIS", evidence: "independent", text: "Each entry's distance from the aircraft in nautical miles, to the shown decimal", source: "Nav III Figures 5-37, 5-40 (4.1NM, 9.7NM)" },
  { id: "NRST-EMPTY", evidence: "independent", text: "With none in range, the page says so", source: "Nav III pp.170, 172 (NONE WITHIN 200NM), 175, 177, 179" },
  { id: "NRST-SELECT", evidence: "independent", text: "The FMS knob highlights entries in turn; the information boxes show the highlighted entry, and keep it after the cursor is removed", source: "Nav III pp.172, 175, 177, 179" },
  { id: "NRST-APT-INFO", evidence: "independent", text: "Airport information: facility name, city, elevation in feet", source: "Nav III Figure 5-37" },
  { id: "NRST-APT-RWY", evidence: "independent", text: "Runway: designation, surface, length x width in feet (the first runway)", source: "Nav III Figure 5-37" },
  { id: "NRST-APT-FREQ", evidence: "independent", text: "Frequencies: each use level with its frequency (up to three visible)", source: "Nav III p.171, Figure 5-37" },
  { id: "NRST-APT-APR", evidence: "independent", text: "Approaches available, by name (up to three visible)", source: "Nav III p.171, Figure 5-37" },
  { id: "NRST-NAVAID-INFO", evidence: "independent", text: "VOR and NDB information: facility name, city, lat/long; VOR class; frequency", source: "Nav III Figures 5-42, 5-44" },
  { id: "NRST-LATLON", evidence: "independent", text: "Lat/long of the selected entry: hemisphere, degrees, minutes to 0.01", source: "Nav III Figures 5-40, 5-42, 5-44, 5-46 (N 39°16.96', W095°44.65')" },
  { id: "NRST-INT-REF", evidence: "requirement", text: "Intersection's reference VOR: the VOR nearest the intersection, with its frequency", source: "Nav III Figure 5-40 (which VOR is not stated; nearest assumed)" },
  { id: "NRST-INT-REF-BRG", evidence: "independent", text: "Reference VOR bearing and distance, from the intersection to the VOR", source: "Nav III Figure 5-40 (Bearing/Distance to VOR)" },
  { id: "NRST-USER-INFO", evidence: "independent", text: "User waypoint comment and lat/long", source: "Nav III Figure 5-46" },
  { id: "NRST-VOR-CLASS", evidence: "independent", text: "VOR information: class (HIGH ALTITUDE, LOW ALTITUDE, TERMINAL) and the station's magnetic variation in whole degrees E or W", source: "Nav III Figure 5-44 (LOW ALTITUDE 5°E); AIM 1-1-8 (class names)" },
  { id: "NRST-REGION", evidence: "independent", text: "VOR and NDB city shows with its region", source: "Nav III Figure 5-44 (TOPEKA KS)" },
  { id: "NRST-HL", evidence: "independent", text: "With the cursor in a list, the highlighted entry alone shows highlighted; with the cursor removed, nothing is", source: "Nav III pp.172, 175, 177, 179 (flashing cursor highlights)" },
  { id: "NRST-RWY-SEL", evidence: "independent", text: "RNWY puts the cursor in the runway box; the FMS knob selects the next runway, whose designation, surface and dimensions then show", source: "Nav III p.173" },
  { id: "NRST-RWY-ARROW", evidence: "requirement", text: "With the cursor on the runway, an arrow beside it shows each side with more runways to scroll to, and none at either end", source: "Nav III Figure 5-37 (15-33 with an arrow, one runway of several); the arrow's meaning is read from the figure" },
  { id: "NRST-TUNE", evidence: "independent", text: "FREQ puts the cursor on a frequency; ENT loads the highlighted frequency into the standby field (COM for airports, NAV for VORs), in the tuning box", source: "Nav III pp.107-108, 116 (Figures 4-9, 4-23)" },
  { id: "NRST-FREQ-ARTCC", evidence: "independent", text: "Nearest Frequencies: the nearest ARTCC's name, bearing and distance to it, and its frequency", source: "Nav III Figure 4-12" },
  { id: "NRST-FREQ-FSS", evidence: "independent", text: "Nearest Frequencies: the nearest FSS's name, bearing and distance to it, and its frequency", source: "Nav III Figure 4-12" },
  { id: "NRST-FREQ-WX", evidence: "independent", text: "Nearest Frequencies: weather stations nearest first, each identifier level with its frequency", source: "Nav III Figure 4-12 (KMCI ATIS 128.375)" },
  { id: "NRST-FREQ-WHICH", evidence: "requirement", text: "The ARTCC and FSS boxes show the facility of the nearest outlet, measured to that outlet", source: "Interpretation: the figure shows one facility and one bearing/distance" },
  { id: "NRST-NOPOS", evidence: "requirement", text: "Without a valid aircraft position no bearing or distance is shown from a stale or missing position", source: "Invariant: a bearing needs a position (no guide text)" },
];

// Findings: displays that disagree with a source in a documented way. A deviation is tolerated only in the exact
// recorded form, and only for the assertion and profiles named.
export const FINDINGS = [
  { id: "SEM-F1", assertion: "NRST-BRG-FMT", profiles: ["classic"], text: "Classic bearings under 100 degrees show without leading zeros (25° for 025°)", accept: s => /^\d{1,2}°$/.test(s) },
  { id: "SEM-F2", assertion: "NRST-EMPTY", profiles: ["classic"], pages: ["NearestIntersections"], waive: true, text: "Classic Nearest Intersections shows nothing when no intersection is within 200 nm" },
  { id: "SEM-F3", assertion: "NRST-APT-INFO", field: "city", profiles: ["classic"], waive: true, text: "Classic Nearest Airports information omits the city" },
  { id: "SEM-F4", assertion: "NRST-NAVAID-INFO", field: "city", profiles: ["classic", "nxi"], waive: true, text: "Nearest VOR and NDB information omits the city" },
  { id: "SEM-F5", assertion: "NRST-NAVAID-INFO", field: "name", profiles: ["nxi"], waive: true, text: "NXi Nearest VOR and NDB information omits the facility name" },
  { id: "SEM-F6", assertion: "NRST-INT-REF-BRG", field: "bearing", accept: true, text: "The reference VOR's bearing is the radial from the VOR to the intersection; the guide's label reads Bearing/Distance to VOR" },
  { id: "SEM-F10", assertion: "NRST-RWY-ARROW", profiles: ["nxi"], waive: true, text: "NXi Nearest Airports draws the runway scroll arrows on both sides whatever runways remain (a single-runway airport shows both)" },
  { id: "SEM-F8", assertion: "NRST-REGION", field: "region", profiles: ["classic", "nxi"], waive: true, text: "VOR and NDB information omits the region after the city" },
  { id: "SEM-F9", assertion: "NRST-VOR-CLASS", profiles: ["classic"], waive: true, text: "Classic Nearest VOR information omits the class and magnetic variation" },
  { id: "SEM-F7", assertion: "NRST-USER-INFO", field: "comment", profiles: ["classic"], waive: true, text: "Classic Nearest User Waypoints omits the comment" },
];

const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const word = (r, n) => Array.from({ length: n }, () => LETTERS[r.int(0, 25)]).join("");

// A scenario: aircraft position and variation, candidates of the page's kind around it, each with the details its
// page shows, and for intersections some VORs to reference.
export function scenario(seed, kind, { count } = {}) {
  const r = rng(seed);
  const here = { lat: +r.between(-60, 60).toFixed(4), lon: +r.between(-179, 179).toFixed(4) };
  const magVar = +r.pick([0, r.between(-20, 20), r.between(-20, 20), 15.5, -0.4]).toFixed(1);
  const n = count ?? r.pick([0, 1, 3, 6, 12, 18, 30]);
  const len = kind === "APT" ? 4 : kind === "FIX" ? 5 : 3;
  const names = ids(r, n, len, kind === "APT" ? "K" : kind === "WPT" ? "U" : "");
  const at = spread(r, here, n);
  const items = names.map((id, i) => {
    const p = { id, type: kind, ...at[i], name: word(r, 5) + " " + word(r, 4), city: word(r, 6) };
    if (kind === "VOR") Object.assign(p, { freq: (108 + r.int(0, 79) * 0.1 + (r.chance(0.5) ? 0.05 : 0)).toFixed(2), cls: r.pick(["H", "L", "T"]), kind: "VORTAC", region: word(r, 2), magVar: r.int(-22, 22) });
    if (kind === "NDB") Object.assign(p, { freq: String(r.int(190, 535)), kind: "NDB", region: word(r, 2) });
    if (kind === "APT") {
      const rw = r.int(1, 18), len1 = r.int(20, 120) * 50;
      Object.assign(p, {
        elev: r.int(-50, 9000),
        runways: [{ id: `${String(rw).padStart(2, "0")}-${String(rw + 18).padStart(2, "0")}`, length: len1, width: r.pick([50, 75, 100, 150]), surface: r.pick(["ASPHALT", "CONCRETE", "TURF"]) },
          ...(r.chance(0.5) ? [{ id: `${String((rw + 5) % 18 + 1).padStart(2, "0")}-${String((rw + 5) % 18 + 19).padStart(2, "0")}`, length: Math.max(1000, len1 - r.int(1, 15) * 100), width: r.pick([50, 60, 75]), surface: r.pick(["ASPHALT", "TURF"]) }] : [])],
        freqs: [{ use: r.pick(["TOWER", "CTAF", "UNICOM"]), freq: (118 + r.int(0, 199) * 0.025).toFixed(3) }, { use: "GROUND", freq: (121.6 + r.int(0, 8) * 0.025).toFixed(3) }],
        approaches: r.chance(0.6) ? [`RNAV (GPS) RWY ${String(rw).padStart(2, "0")}`] : [],
      });
    }
    return p;
  });
  if (kind === "STN") return { seed, kind, here, magVar, items: [], stations: stations(r, here) };
  const vors = kind === "FIX" ? ids(r, r.int(1, 6), 3).map(id => ({ id, type: "VOR", ...spread(r, here, 1)[0], freq: (108 + r.int(0, 79) * 0.1).toFixed(2), name: word(r, 6), kind: "VORTAC" })) : [];
  return { seed, kind, here, magVar, items, vors };
}

// State for set(): the page's candidates as points (or airports), and the aircraft.
export function state(sc) {
  const strip = ({ elev, runways, freqs, approaches, ...p }) => p;
  const points = sc.kind === "APT" ? [] : [...sc.items.map(strip), ...(sc.vors ?? [])];
  const airports = sc.kind === "APT" ? sc.items.map(p => ({ id: p.id, name: p.name, city: p.city, lat: p.lat, lon: p.lon, elev: p.elev, runways: p.runways, freqs: p.freqs, approaches: p.approaches })) : [];
  return { points, airports, stations: sc.stations ?? [], lat: sc.here.lat, lon: sc.here.lon, magVar: sc.magVar, route: [], activeLeg: -1, directFrom: null, vtf: false };
}

const latLonOk = (texts, axis, want) => texts.some(t => { const v = latlon(t.text); return v && v.axis === axis && Math.abs(v.value - want) <= 0.0051 / 60 + 1e-9; });
const has = (texts, s) => texts.some(t => t.text.toUpperCase() === String(s).toUpperCase());

// The runs inside a box: below its label, above the next box label under it, and from the label's left edge rightward.
const BOX_LABELS = /^(NEAREST AIRPORTS|NEAREST VOR|NEAREST NDB|NEAREST INT|INFORMATION|RUNWAYS|FREQUENCIES|FREQUENCY|APPROACHES|REFERENCE VOR|LOCATION)$/i;
export function boxed(texts, name) {
  const label = texts.find(t => t.text.toUpperCase() === name);
  if (!label) return null;
  const next = texts.filter(t => BOX_LABELS.test(t.text) && t !== label && t.cy > label.cy + label.h * 0.5 && Math.abs(t.x - label.x) < label.h * 3).sort((a, b) => a.cy - b.cy)[0];
  const bottom = next ? next.cy - next.h * 0.3 : Infinity;
  return texts.filter(t => t !== label && t.cy > label.cy + label.h * 0.3 && t.cy < bottom && t.x > label.x - label.h * 2);
}

// The list as shown: the column where most identifiers line up (map labels elsewhere are allowed).
export function listColumn(texts, sc) {
  const allIds = new Set(sc.items.map(p => p.id));
  const shown = texts.filter(t => allIds.has(t.text));
  const columns = [];
  for (const s of shown) { const c = columns.find(c => Math.abs(c.x - s.x) < 8); if (c) c.items.push(s); else columns.push({ x: s.x, items: [s] }); }
  columns.sort((a, b) => b.items.length - a.items.length || b.x - a.x);
  return { shown, column: (columns[0]?.items ?? []).sort((a, b) => a.cy - b.cy) };
}

// Check one rendered page. `texts` are the legible runs (observe.mjs), `profile` "classic" or "nxi", `selected` the
// index (in the nearest list) of the highlighted entry.
export function check(texts, sc, page, profile, R, selected = 0, d, step) {
  const display = d;
  if (page === FREQ_PAGE.page) return checkFrequencies(texts, sc, profile, R, d, step);
  const spec = PAGES[page];
  if (step?.focus === "box") {
    const sel = nearest(sc.here, sc.items, sc.magVar)[selected];
    return checkBox(texts, sc, page, R, sel, d, step);
  }
  const want = nearest(sc.here, sc.items, sc.magVar);
  const { shown, column } = listColumn(texts, sc);
  const visible = spec.visible[profile];

  if (!want.length) {
    R.check("NRST-EMPTY", texts.some(t => /^(NONE WITHIN 200 ?NM|NO NEAREST|NONE)\b/i.test(t.text)), `${page}: no candidates within 200 nm, and no text says so`);
    R.check("NRST-RANGE", !shown.length, `${page}: lists ${shown.map(s => s.text)} although none is within 200 nm`);
    return;
  }

  // The list shows a window of the nearest list, in order: from the top until the cursor moves it (the guides do not
  // say when a list scrolls, so any window holding the highlighted entry is accepted), no more rows than visible.
  const got = column.map(s => s.text);
  const rank = new Map(want.map((p, i) => [p.id, i]));
  for (const id of got) R.check("NRST-RANGE", rank.has(id), `${page}: lists ${id}, which is not among the 25 nearest within 200 nm`);
  const top = rank.get(got[0]) ?? 0;
  const offset = selected === 0 ? 0 : top;
  if (offset) R.check("NRST-SELECT", offset <= selected && selected < offset + got.length, `${page}: the list window ${got} does not hold the highlighted row ${selected + 1} (${want[selected].id})`);
  for (let i = 0; i < got.length; i++) {
    const exp = want[offset + i];
    if (!exp || got[i] === exp.id) continue;
    const other = want[rank.get(got[i])];
    if (!(other && ambiguousOrder(other, exp))) R.fail("NRST-ORDER", `${page}: row ${i + 1} is ${got[i]}, expected ${exp.id} (${exp.dist.toFixed(2)} nm)${offset ? ` with the list scrolled ${offset}` : ""}`);
  }
  const k = Math.min(visible ?? 5, want.length - offset);
  R.check(visible ? "NRST-COUNT" : "NRST-COUNT-MIN", got.length >= k, `${page}: shows ${got.length} entries (${got}), expected ${k}: ${want.slice(offset, offset + k).map(p => p.id)}`);
  if (visible) R.check("NRST-COUNT", got.length <= visible, `${page}: shows ${got.length} entries at once, more than the ${visible} the guide shows`);

  // The cursor: on the highlighted entry alone while it is in the list, on none once removed.
  if (step && step.focus !== "box") for (const c of column) {
    const on = step.cursor && rank.get(c.text) === selected;
    R.check("NRST-HL", highlighted(c) === on, `${page}: ${c.text} ${on ? "is not" : "is"} highlighted with the cursor ${step.cursor ? "on row " + (selected + 1) : "off"}`);
  }

  // Each listed entry's bearing and distance, read from its row inside the list's frame.
  const listCells = new Set(column);
  const frame = d && frameAround(observeShapes(d.svg), column);
  if (d) R.check("NRST-BRG", frame, `${page}: no frame drawn around the list ${got}, so its rows cannot be bounded`, "frame");
  for (const s of column) {
    const exp = want[rank.get(s.text)];
    if (!exp) continue;
    const cells = rowRight(texts, s, frame ? frame.x + frame.w : Infinity);
    const b = cells.map(c => ({ c, d: degrees(c.text) })).find(x => x.d);
    const d = cells.map(c => ({ c, d: nm(c.text) })).find(x => x.d);
    if (b) listCells.add(b.c);
    if (d) listCells.add(d.c);
    // On a miss, say why the extractor did not read the row's bearing (diagnostic only).
    const why = () => display ? observeTexts(display.svg).filter(t => !t.legible && degrees(t.text) && Math.abs(t.cy - s.cy) < s.h * 0.6).map(t => `${t.text}: ${t.why}`).join("; ") : "";
    if (R.check("NRST-BRG", b, `${page}: ${s.text} has no bearing (row: ${cells.map(c => c.text)}${b ? "" : `; unread: ${why()}`})`)) {
      R.check("NRST-BRG", degreesMatch(b.d.value, exp.brgMag), `${page}: ${s.text} bearing ${b.c.text}, expected ${String(shownDegrees(exp.brgMag)).padStart(3, "0")}° (${exp.brgMag.toFixed(2)} magnetic, variation ${sc.magVar})`);
      R.form("NRST-BRG-FMT", b.d.padded, b.c.text, `${page}: ${s.text} bearing ${b.c.text} is not three digits`);
    }
    if (R.check("NRST-DIS", d, `${page}: ${s.text} has no distance (row: ${cells.map(c => c.text)})`)) {
      const step = d.d.decimals ? 10 ** -d.d.decimals : 1;
      R.check("NRST-DIS", distanceMatches(d.d.value, exp.dist, step), `${page}: ${s.text} distance ${d.c.text}, expected ${exp.dist.toFixed(2)} nm`);
    }
  }

  // The selected entry's information, each value inside its own box, found by the box labels the guides show
  // (Nav III Figure 5-37: INFORMATION, RUNWAYS, FREQUENCIES, APPROACHES; Figure 5-44: INFORMATION, FREQUENCY; the
  // NXi's in mixed case). A value elsewhere (a map label, another box) does not count.
  const sel = want[selected];
  if (!sel) return;
  const rest = texts.filter(t => !listCells.has(t));
  const box = name => boxed(rest, name);
  const miss = (id, what, field) => R.fail(id, `${page}: selected ${sel.id} (row ${selected + 1}): ${what} not shown in its box`, field);
  const infoBox = box("INFORMATION") ?? [];
  let info = infoBox;
  if (sc.kind === "APT") {
    if (!has(info, sel.name)) miss("NRST-APT-INFO", `facility name ${sel.name}`, "name");
    if (!has(info, sel.city)) miss("NRST-APT-INFO", `city ${sel.city}`, "city");
    if (!info.some(t => feet(t.text)?.value === sel.elev)) miss("NRST-APT-INFO", `elevation ${sel.elev}FT`, "elevation");
    const rw = sel.runways[step?.runway ?? 0];
    info = box("RUNWAYS") ?? [];
    if (!has(info, rw.id)) miss("NRST-APT-RWY", `runway ${rw.id}`, "designation");
    // Figure 5-37 shows the surface as a category (HARD SURFACE); the published surface itself is accepted too.
    const cat = /ASPH|CONC/.test(rw.surface) ? /^HARD( SURFACE)?$/i : /^(TURF|SOFT|GRASS)( SURFACE)?$/i;
    if (!has(info, rw.surface) && !info.some(t => cat.test(t.text))) miss("NRST-APT-RWY", `surface ${rw.surface}`, "surface");
    const dims = new RegExp(`^${rw.length}\\s*FT\\s*[xX×]\\s*${rw.width}\\s*FT$`, "i");
    if (!info.some(t => dims.test(t.text)) && !info.some(t => dims.test(row(info, t).map(c => c.text).join(" ")))) miss("NRST-APT-RWY", `${rw.length}FT x ${rw.width}FT`, "dimensions");
    info = box("FREQUENCIES") ?? [];
    for (const f of sel.freqs.slice(0, 3)) {
      const use = info.find(t => t.text.toUpperCase() === f.use);
      R.check("NRST-APT-FREQ", use && rowRight(info, use).some(c => c.text === f.freq), `${page}: selected ${sel.id}: ${f.use} ${f.freq} not shown level`, "frequency");
    }
    info = box("APPROACHES") ?? [];
    for (const a of sel.approaches.slice(0, 3)) if (!info.some(t => t.text.toUpperCase().endsWith(a))) miss("NRST-APT-APR", `approach ${a}`, "approach");
  }
  if (sc.kind === "VOR" || sc.kind === "NDB") {
    info = infoBox;
    if (!has(info, sel.name)) miss("NRST-NAVAID-INFO", `facility name ${sel.name}`, "name");
    if (!has(info, sel.city)) miss("NRST-NAVAID-INFO", `city ${sel.city}`, "city");
    if (!has(box("FREQUENCY") ?? [], sel.freq)) miss("NRST-NAVAID-INFO", `frequency ${sel.freq}`, "frequency");
    if (sel.region && !info.some(t => t.text.toUpperCase() === `${sel.city} ${sel.region}`)) miss("NRST-REGION", `city and region ${sel.city} ${sel.region}`, "region");
  }
  if (sc.kind === "VOR") {
    info = infoBox;
    const cls = { H: "HIGH ALTITUDE", L: "LOW ALTITUDE", T: "TERMINAL" }[sel.cls];
    if (!has(info, cls)) miss("NRST-VOR-CLASS", `class ${cls}`, "class");
    const mv = `${Math.abs(Math.round(sel.magVar))}°${sel.magVar < 0 ? "W" : "E"}`;
    if (!has(info, mv)) miss("NRST-VOR-CLASS", `magnetic variation ${mv}`, "magvar");
  }
  if (sc.kind !== "APT") {
    info = sc.kind === "VOR" || sc.kind === "NDB" ? infoBox : rest;
    if (!latLonOk(info, "lat", sel.lat)) miss("NRST-LATLON", `latitude ${sel.lat}`, "lat");
    if (!latLonOk(info, "lon", sel.lon)) miss("NRST-LATLON", `longitude ${sel.lon}`, "lon");
  }
  if (sc.kind === "WPT" && !has(rest, sel.name)) miss("NRST-USER-INFO", `comment ${sel.name}`, "comment");
  if (sc.kind === "FIX" && sc.vors.length) {
    const ref = [...sc.vors].sort((a, b) => distanceNm(sel, a) - distanceNm(sel, b))[0];
    const at = info.find(t => t.text === ref.id);
    if (R.check("NRST-INT-REF", at && rowRight(info, at).some(c => c.text === ref.freq), `${page}: selected ${sel.id}: reference VOR ${ref.id} ${ref.freq} not shown`, "vor")) {
      const brg = toMagnetic(courseTrue(sel, ref), sc.magVar), dis = distanceNm(sel, ref);
      const near = info.filter(t => t.cy > at.cy && t.cy < at.cy + at.h * 3);
      const b = near.map(t => degrees(t.text)).find(Boolean), d = near.map(t => nm(t.text)).find(Boolean);
      const radial = toMagnetic(courseTrue(ref, sel), sc.magVar);
      if (R.check("NRST-INT-REF-BRG", b, `${page}: ${sel.id} reference VOR shows no bearing`, "bearing"))
        R.form("NRST-INT-REF-BRG", degreesMatch(b.value, brg), degreesMatch(b.value, radial), `${page}: ${sel.id} reference VOR bearing ${b.value}, expected ${shownDegrees(brg)} (intersection to VOR) or the finding's radial ${shownDegrees(radial)}`, "bearing");
      R.check("NRST-INT-REF-BRG", d && distanceMatches(d.value, dis, d.decimals ? 10 ** -d.decimals : 1), `${page}: ${sel.id} reference VOR distance ${d?.value}, expected ${dis.toFixed(2)}`, "distance");
    }
  }
}


// The sub-boxes of the selected airport or VOR, after a softkey put the cursor there (walk steps with focus "box").
function checkBox(texts, sc, page, R, sel, d, step) {
  // Frequencies above the list's first row are the radio boxes; below it, the page's own boxes.
  const col = listColumn(texts, sc).column;
  const topBar = col.length ? col[0].y - col[0].h : 0;
  if (step.box === "runway") {
    const rw = sel.runways[step.runway];
    const des = texts.find(t => t.text === rw.id);
    if (R.check("NRST-RWY-SEL", des, `${page}: ${sel.id} runway ${step.runway + 1} (${rw.id}) not shown after ${step.what}`, "designation")) {
      R.check("NRST-HL", highlighted(des), `${page}: runway ${rw.id} not highlighted with the cursor in the runway box`, "runway");
      const dims = new RegExp(`^${rw.length}\\s*FT\\s*[xX×]\\s*${rw.width}\\s*FT$`, "i");
      R.check("NRST-RWY-SEL", texts.some(t => dims.test(t.text) || dims.test(row(texts, t).map(c => c.text).join(" "))), `${page}: ${rw.id} dimensions ${rw.length}FT x ${rw.width}FT not shown`, "dimensions");
      // More runways to scroll to are marked by an arrow on that side of the designation (Figure 5-37: 15-33 with an
      // arrow); none at the end of the list. An arrow: a small legible mark (shape or glyph) level with it.
      const shapes = observeShapes(d.svg);
      const mark = side => texts.some(t => /^[<>\u2039\u203a\u25c4\u25ba\u25c0\u25b6]$/.test(t.text) && Math.abs(t.cy - des.cy) < des.h * 0.5 && (side > 0 ? t.x > des.x + des.w - 1 : t.x + t.w < des.x + 1) && Math.abs(t.cx - (side > 0 ? des.x + des.w : des.x)) < des.h * 3) ||
        shapes.some(s => s.shown && s.w > 2 && s.h > 2 && s.w < des.h * 1.2 && s.h < des.h * 1.2 && Math.abs(s.cy - des.cy) < des.h * 0.5 && (side > 0 ? s.x >= des.x + des.w - 1 : s.x + s.w <= des.x + 1) && Math.abs(s.cx - (side > 0 ? des.x + des.w : des.x)) < des.h * 3 && s.legible);
      const more = step.runway < sel.runways.length - 1, fewer = step.runway > 0;
      R.check("NRST-RWY-ARROW", mark(1) === more, `${page}: ${rw.id} (${step.runway + 1} of ${sel.runways.length}): ${more ? "no" : "an"} arrow to a next runway`, "right");
      R.check("NRST-RWY-ARROW", mark(-1) === fewer, `${page}: ${rw.id} (${step.runway + 1} of ${sel.runways.length}): ${fewer ? "no" : "an"} arrow to a previous runway`, "left");
    }
    for (const other of sel.runways.filter((_, i) => i !== step.runway)) R.check("NRST-RWY-SEL", !texts.some(t => t.text === other.id), `${page}: runway ${other.id} still shown after selecting ${rw.id} (one runway at a time)`, "stale");
  }
  if (step.box === "freq") {
    // The guides give no order for the frequency list: the cursor lands on the topmost frequency shown, whichever.
    const body = texts.filter(t => t.cy > topBar);
    const shownFreqs = step.freqs.map(f => body.find(t => t.text === f)).filter(Boolean).sort((a, b) => a.cy - b.cy);
    const hl = shownFreqs.filter(highlighted);
    if (R.check("NRST-TUNE", hl.length === 1 && hl[0] === shownFreqs[0], `${page}: after ${step.what} the highlighted frequencies are ${hl.map(t => t.text)}, expected the first shown, ${shownFreqs[0]?.text}`, "cursor") && step.then) step.then.freq = hl[0].text;
    else if (step.then) step.then.freq = null;
  }
  if (step.box === "loaded" && step.freq) {
    const shapes = observeShapes(d.svg);
    const width = d.svg.getBoundingClientRect().width;
    const top = texts.filter(t => t.text === step.freq && t.cy < topBar && (step.radio === "NAV" ? t.cx < width / 2 : t.cx > width / 2));
    R.check("NRST-TUNE", top.length, `${page}: ${step.freq} not in the ${step.radio} box after ENT`, "loaded");
    if (top.length) R.check("NRST-TUNE", top.some(t => boxAround(shapes, t, "cyan")), `${page}: ${step.freq} is in the ${step.radio} box but not in the cyan tuning box (standby)`, "standby");
  }
}

// Nearest Frequencies (Nav III Figure 4-12): nearest ARTCC and FSS, each with bearing, distance and frequency; WX list.
function checkFrequencies(texts, sc, profile, R, d) {
  const page = FREQ_PAGE.page;
  const shapes = d ? observeShapes(d.svg) : [];
  // A box's values sit inside the frame drawn around its name (or identifiers); with none drawn, nothing is bounded.
  const inside = (f, t) => !f || (t.x >= f.x - 0.5 && t.x + t.w <= f.x + f.w + 0.5 && t.y >= f.y - 0.5 && t.y + t.h <= f.y + f.h + 0.5);
  for (const type of ["ARTCC", "FSS"]) {
    const id = `NRST-FREQ-${type}`;
    const near = nearest(sc.here, sc.stations.filter(s => s.type === type), sc.magVar)[0];
    if (!near) continue;
    const name = texts.find(t => t.text.toUpperCase().replace(/^\d+\s+/, "") === near.name.toUpperCase());
    if (!R.check(id, name, `${page}: nearest ${type} ${near.name} not shown`, "name")) continue;
    const box = frameAround(shapes, [name]);
    if (d) R.check(id, box, `${page}: no frame drawn around ${type} ${near.name}`, "frame");
    const below = texts.filter(t => t.cy > name.cy && t.cy < name.cy + name.h * 4.5 && inside(box, t));
    const b = below.map(t => degrees(t.text)).find(Boolean), dd = below.map(t => nm(t.text)).find(Boolean);
    R.check(id, b && degreesMatch(b.value, near.brgMag), `${page}: ${type} ${near.name} bearing ${b?.value}, expected ${shownDegrees(near.brgMag)}`, "bearing");
    R.check(id, dd && distanceMatches(dd.value, near.dist, dd.decimals ? 10 ** -dd.decimals : 1), `${page}: ${type} ${near.name} distance ${dd?.value}, expected ${near.dist.toFixed(2)}`, "distance");
    R.check(id, below.some(t => t.text === near.freq), `${page}: ${type} ${near.name} frequency ${near.freq} not shown`, "frequency");
  }
  const wx = nearest(sc.here, sc.stations.filter(s => s.type === "WX"), sc.magVar);
  const shown = wx.map(w => texts.find(t => t.text === w.id)).filter(Boolean);
  const wxBox = frameAround(shapes, shown);
  for (const [i, w] of wx.slice(0, 3).entries()) {
    const at = texts.find(t => t.text === w.id);
    if (!R.check("NRST-FREQ-WX", at, `${page}: weather station ${w.id} (rank ${i + 1}) not shown`, "id")) continue;
    R.check("NRST-FREQ-WX", rowRight(texts, at, wxBox ? wxBox.x + wxBox.w : Infinity).some(c => c.text === w.freq), `${page}: ${w.id} frequency ${w.freq} not shown level with it`, "frequency");
  }
  for (let i = 1; i < shown.length; i++) R.check("NRST-FREQ-WX", shown[i].cy > shown[i - 1].cy || ambiguousOrder(wx[i], wx[i - 1]), `${page}: weather stations not nearest first`, "order");
}

function stations(r, here) {
  const out = [];
  const LET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  const w = n => Array.from({ length: n }, () => LET[r.int(0, 25)]).join("");
  for (const type of ["ARTCC", "FSS"]) for (let f = 0; f < r.int(1, 3); f++) {
    const id = (type === "ARTCC" ? "Z" : "") + w(2), name = w(6) + (type === "ARTCC" ? " CENTER" : " RADIO");
    for (let o = 0; o < r.int(1, 3); o++) out.push({ type, id, name, ...spread(r, here, 1, { maxNm: 150 })[0], freq: (118 + r.int(0, 799) * 0.025).toFixed(3) });
  }
  for (const id of ids(r, r.int(0, 6), 4, "K")) out.push({ type: "WX", id, name: r.pick(["ASOS", "AWOS-3", "ATIS"]), ...spread(r, here, 1, { maxNm: 150 })[0], freq: (118 + r.int(0, 799) * 0.025).toFixed(3) });
  return out;
}

export const LIMITS = { NEAREST };

// Control behavior: push the FMS knob to put the cursor in the list, turn it to highlight entry j, push it again to
// remove the cursor (Nav III pp.172, 175, 177, 179). Then, on the airports page, RNWY and the knob for the next
// runway (p.173), and FREQ and ENT to load a frequency (pp.107-108); on the VOR page, FREQ and ENT (p.116).
export function walk(sc, seed, profile, page) {
  if (page === FREQ_PAGE.page) return [];
  const want = nearest(sc.here, sc.items, sc.magVar);
  const n = Math.min(want.length, PAGES[page].visible[profile] ?? 5);
  if (n < 1) return [];
  const j = n < 2 ? 0 : 1 + (seed % (n - 1));
  const steps = [
    { inputs: [{ control: "FMS_CRSR", value: 1 }, ...Array(j).fill({ control: "FMS_INNER", value: 1 })], selected: j, cursor: true, what: `cursor on, ${j} clicks` },
    { inputs: [{ control: "FMS_CRSR", value: 1 }], selected: j, cursor: false, what: "cursor off" },
  ];
  const sel = want[j];
  if (page === "NearestAirports") {
    steps.push({ softkey: "RNWY", selected: j, focus: "box", box: "runway", runway: 0, what: "RNWY" });
    const last = sel.runways.length > 1 ? 1 : 0;
    if (last) steps.push({ inputs: [{ control: "FMS_INNER", value: 1 }], selected: j, focus: "box", box: "runway", runway: 1, what: "RNWY, small knob one click" });
    steps.push({ inputs: [{ control: "FMS_CRSR", value: 1 }], selected: j, cursor: false, runway: last, what: "cursor off after the runway box" });
    if (sel.freqs.length) {
      const load = { inputs: [{ control: "ENT", value: 1 }], selected: j, focus: "box", box: "loaded", radio: "COM", what: "FREQ, ENT" };
      steps.push({ softkey: "FREQ", selected: j, focus: "box", box: "freq", freqs: sel.freqs.map(f => f.freq), then: load, what: "FREQ" }, load);
    }
  }
  if (page === "NearestVOR") {
    const load = { inputs: [{ control: "ENT", value: 1 }], selected: j, focus: "box", box: "loaded", radio: "NAV", what: "FREQ, ENT" };
    steps.push({ softkey: "FREQ", selected: j, focus: "box", box: "freq", freqs: [sel.freq], then: load, what: "FREQ" }, load);
  }
  return steps;
}
