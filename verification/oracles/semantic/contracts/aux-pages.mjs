// Semantic contract: the MFD AUX pages (Trip Planning, Utility, GPS Status, System Setup, System Status) and the MFD
// navigation data bar their System Setup configures, on both profiles. What a pilot reads on each page, computed from
// the scenario alone (../model.mjs, ../model-aux.mjs) with the rules and formats of the Garmin guides.
//
// Sources (sha256 in verification/sources.json):
//   Nav III 190-00498-08 Rev. A: pp.26-28 and Figure 1-20 (GPS Status); pp.34-40 and Figure 1-29 (System Setup),
//     Figure 1-30 (System Status); pp.41-43 and Figure 1-31 (Utility); pp.138-139 (MFD Navigation Status Box);
//     pp.249-252 and Figures 5-104, 5-105 (Trip Planning); Appendix C glossary pp.621-625.
//   NXi 190-02177-00 Rev. A: pp.31-39, Figures 1-12, 1-16, Table 1-6 (System Setup, Utility); p.121 and Figure 5-4
//     (Navigation Data Bar); pp.232-235 and Figures 5-82, 5-83 (Trip Planning).
//   PHAK FAA-H-8083-25C pp.8-7, 8-9, Figure 11-4; NOAA solar position calculations (model-aux.mjs).

import { distanceNm, courseTrue, toMagnetic, degreesMatch, shownDegrees, MODEL } from "../model.mjs";
import { degrees, latlon, rowRight, row, colorName } from "../read.mjs";
import { rng, ids, offset } from "../scenario.mjs";
import { sunEvents, pressureAltitudes, densityAltitudes, trueAirspeeds, staticFromTotal, band, shownRange, dashed, quantity, duration, timeOfDay, dayDiff, dateText } from "../model-aux.mjs";

// Pages: the AUX page each case opens, and what it checks. Keys are the `page` argument of check().
export const PAGES = {
  TripPlanning: { page: "TripPlanning", cite: "Nav III pp.249-252; NXi pp.232-235" },
  TripPlanningManual: { page: "TripPlanning", cite: "Nav III pp.249, 251-252; NXi pp.232, 234-235" },
  DataBar: { page: "SystemSetup", cite: "Nav III pp.38, 138-139; NXi p.121" },
  SystemSetup: { page: "SystemSetup", cite: "Nav III pp.34-40; NXi pp.31-35" },
  GpsCdi: { page: "SystemSetup", cite: "Nav III p.39; NXi p.31" },
  NearestCriteria: { page: "SystemSetup", cite: "Nav III pp.39-40" },
  Utility: { page: "Utility", cite: "Nav III pp.41-43; NXi pp.37-39" },
  GPSStatus: { page: "GPSStatus", cite: "Nav III pp.25-28" },
  SystemStatus: { page: "SystemStatus", cite: "Nav III pp.40-41" },
};

export const assertions = [
  // Trip Planning
  { id: "TP-SEG", evidence: "independent", text: "Active plan: REM runs from the present position (P.POS) to the end of the plan; leg NN runs from P.POS to the end of leg NN along the plan; a leg already flown is dashed", source: "Nav III p.250, Figure 5-105; NXi p.233, Figure 5-83" },
  { id: "TP-LEG", evidence: "requirement", text: "The small FMS knob steps REM, then legs 01, 02, ... in order; leg NN ends at the plan's waypoint NN (counting the first waypoint as 00)", source: "Nav III p.252 (selection); numbering not stated, assumed" },
  { id: "TP-DTK", evidence: "independent", text: "DTK is nnn° magnetic, the desired track between the selected waypoints (read either as from P.POS or as the leg's own course), dashed unless a single leg is selected", source: "Nav III p.250; NXi p.233; glossary p.621" },
  { id: "TP-DIS", evidence: "independent", text: "DIS is the distance of the selected segment in nautical miles", source: "Nav III p.250; glossary p.622" },
  { id: "TP-DIS-FMT", evidence: "independent", text: "DIS is shown in tenths up to 99.9 and in whole units above", source: "Nav III p.250; NXi p.233" },
  { id: "TP-ETE", evidence: "independent", text: "ETE = distance / ground speed; hours:minutes, below an hour minutes:seconds", source: "Nav III p.250; NXi p.233; glossary p.622" },
  { id: "TP-TIME-FMT", evidence: "independent", text: "Hours and minutes print as the figures do: two-digit hours HH:MM on the classic unit (04:17), H+MM on the NXi (4+59)", source: "Nav III Figure 5-104; NXi Figure 5-82" },
  { id: "TP-ETA", evidence: "independent", text: "ETA (hours:minutes, system time) = current time (or the departure time) + ETE", source: "Nav III pp.249-250; NXi pp.232-233" },
  { id: "TP-DEP", evidence: "independent", text: "In automatic page mode DEP TIME is the current time", source: "Nav III p.249; NXi p.232" },
  { id: "TP-SUN", evidence: "independent", text: "Sunrise and sunset at the destination of the selected segment, hours:minutes in system time", source: "Nav III p.250; NXi p.233; NOAA" },
  { id: "TP-ESA", evidence: "independent", text: "ESA is shown as nnnnnFT", source: "Nav III p.250; NXi p.233" },
  { id: "TP-INPUT", evidence: "independent", text: "Automatic page mode shows the sensor inputs: ground speed, fuel flow, fuel on board, indicated altitude and baro; calibrated airspeed from air data, or GPS ground speed", source: "Nav III p.249, Figure 5-104; NXi p.232" },
  { id: "TP-MODE", evidence: "independent", text: "The page shows its page mode (AUTOMATIC or MANUAL)", source: "Nav III Figure 5-104; NXi Figure 5-82" },
  { id: "TP-FPL", evidence: "independent", text: "The selected flight plan number shows (00 is the active flight plan)", source: "Nav III Figure 5-105; NXi Figure 5-83" },
  { id: "TP-EFF", evidence: "independent", text: "EFFICIENCY = ground speed / fuel flow (distance per unit of fuel)", source: "Nav III p.251; glossary p.622" },
  { id: "TP-ENDUR", evidence: "independent", text: "TOTAL ENDUR = fuel on board / fuel flow, hours:minutes", source: "Nav III p.251; NXi p.234" },
  { id: "TP-REM-FUEL", evidence: "independent", text: "REM FUEL = fuel on board - fuel required to the end of the selected segment", source: "Nav III p.251; NXi p.234" },
  { id: "TP-REM-ENDUR", evidence: "independent", text: "REM ENDUR = total endurance - ETE of the selected segment", source: "Nav III p.251; NXi p.234" },
  { id: "TP-FUEL-REQ", evidence: "independent", text: "FUEL REQ = time to go x fuel flow", source: "Nav III p.251; NXi p.234" },
  { id: "TP-RANGE", evidence: "independent", text: "TOTAL RANGE = total endurance x ground speed, nautical miles", source: "Nav III p.251; NXi p.234" },
  { id: "TP-UNITS", evidence: "independent", text: "Fuel in gallons as the figures print it (GL on the classic unit, GAL on the NXi), speeds KT, distances NM", source: "Nav III Figure 5-104; NXi Figure 5-82" },
  { id: "TP-DA", evidence: "independent", text: "Density altitude from the shown pressure inputs and temperature (pressure altitude corrected for nonstandard temperature); dashed when an input is", source: "Nav III p.251; PHAK pp.8-7, Figure 11-4" },
  { id: "TP-TAS", evidence: "independent", text: "True airspeed from the shown calibrated airspeed, altitude and temperature; dashed when an input is", source: "Nav III p.251, Figure 5-104 (150 kt TAS shown in automatic mode); PHAK p.8-9" },
  { id: "TP-MANUAL", evidence: "independent", text: "In manual page mode the statistics follow the pilot's inputs, and return to the sensors in automatic mode", source: "Nav III pp.251-252; NXi pp.234-235" },
  { id: "TP-ZERO", evidence: "requirement", text: "A quantity divided by a zero ground speed or fuel flow, or too long for its field (100 h or more), is dashed rather than shown wrong; an exact zero result may show as 0", source: "Interpretation: the guides give no rule" },
  { id: "TP-NOPLAN", evidence: "requirement", text: "With no flight plan the segment's statistics are dashed; with a loaded plan that has no active leg they are dashed or run from P.POS through the whole plan", source: "Interpretation: the guides give no rule" },
  // Navigation data bar
  { id: "DB-DEFAULT", evidence: "independent", text: "Default data bar fields, left to right: GS, DTK, TRK, ETE (the Nav III text also names GS, DIS, ETE, ESA, accepted)", source: "Nav III pp.38, 139, Figure 1-29; NXi p.121" },
  { id: "DB-OPTIONS", evidence: "independent", text: "Each field offers every item the guide lists", source: "Nav III pp.38, 139; NXi p.121" },
  { id: "DB-SELECT", evidence: "independent", text: "A field chosen in MFD DATA BAR FIELDS is the one the bar shows, in that position (its value is then checked as below, before and after a new aircraft state)", source: "Nav III pp.38, 139; NXi p.121" },
  { id: "DB-BRG", evidence: "independent", text: "BRG: magnetic bearing from the aircraft to the active waypoint, three digits", source: "Nav III p.35 (Nav angle), glossary p.621" },
  { id: "DB-DIS", evidence: "independent", text: "DIS: great-circle distance to the active waypoint", source: "Nav III p.38 (distance to next waypoint), glossary p.622" },
  { id: "DB-GS", evidence: "independent", text: "GS: ground speed", source: "Nav III p.38" },
  { id: "DB-TRK", evidence: "independent", text: "TRK: ground track, magnetic, three digits", source: "Nav III p.35, glossary p.625" },
  { id: "DB-TKE", evidence: "independent", text: "TKE: angle between the desired track and the current track", source: "Nav III glossary p.625" },
  { id: "DB-FOB", evidence: "independent", text: "FOB: total usable fuel on board", source: "Nav III glossary p.622" },
  { id: "DB-END", evidence: "independent", text: "END: flight time on the fuel on board at the current fuel flow", source: "Nav III glossary p.622" },
  { id: "DB-HOST", evidence: "requirement", text: "DTK and ETE are the host's `dtk` and `ete` (seconds) for the active leg, ETA the current time plus that ETE; dashed when the host gives none", source: "README (legReadout gives dtk and ete to the MFD)" },
  // System Setup
  { id: "SS-TIME", evidence: "independent", text: "DATE and TIME are the current date and time (DD-MMM-YY, HH:MM:SS) in the selected format and offset", source: "Nav III p.35, Figure 1-29; NXi pp.32-33, Figure 1-12" },
  { id: "SS-FORMAT", evidence: "independent", text: "Time format choices LOCAL 12hr, LOCAL 24hr, UTC; local time = UTC + offset; the change applies to the time shown", source: "Nav III p.35; NXi p.33" },
  { id: "SS-MAGVAR", evidence: "independent", text: "MAG VAR shows the magnetic variation, whole degrees with E or W", source: "Nav III Figure 1-29 (3°E); NXi Figure 1-12 (2°E)" },
  { id: "SS-UNITS", evidence: "independent", text: "Default display units: magnetic, nautical, feet, Celsius, gallons", source: "NXi Table 1-6 (defaults marked); Nav III Figure 1-29" },
  { id: "SS-CDI", evidence: "independent", text: "GPS CDI: selected range AUTO by default, choices AUTO, 2.0, 1.0, 0.3 nm; with a range selected the system CDI is no wider", source: "Nav III p.39; NXi Figure 1-12" },
  { id: "SS-NRST", evidence: "independent", text: "Nearest airport criteria default HARD/SOFT and 0 ft; the Nearest Airports page lists only airports with a runway at least the minimum length and of the selected surface", source: "Nav III pp.39-40" },
  // Utility
  { id: "UT-GENERIC", evidence: "independent", text: "Generic timer: UP from zero or DN from a set time; START? starts it and the field reads STOP?, STOP? stops it (RESET?), RESET? returns the digits to zero (counting up) or the set time (counting down) and START?", source: "Nav III pp.41-42; NXi pp.37-38" },
  { id: "UT-FLIGHT", evidence: "independent", text: "Flight timer from power-up (PWR-ON) counts the time since the system started, HH:MM:SS", source: "Nav III p.42, Figure 1-31" },
  { id: "UT-DEPART", evidence: "independent", text: "Departure time (PWR-ON) is the time of power-up in system time, hours:minutes", source: "Nav III p.42, Figure 1-31; NXi Figure 1-16" },
  { id: "UT-TRIP", evidence: "independent", text: "Odometer and trip odometer give the distance flown, trip average and maximum ground speed the mean and the highest since the last reset", source: "Nav III p.43; NXi p.39" },
  { id: "UT-RESET", evidence: "independent", text: "Reset All zeroes the flight timer, departure time (to now), odometers and ground speed readouts, which then count from the reset", source: "Nav III p.43; NXi p.39" },
  // GPS Status
  { id: "GPS-POS", evidence: "independent", text: "GPS position, hemisphere degrees and minutes to 0.01", source: "Nav III p.26, Figure 1-20" },
  { id: "GPS-TIME", evidence: "independent", text: "GPS time, UTC", source: "Nav III p.26; NXi p.32" },
  { id: "GPS-DATA", evidence: "requirement", text: "GPS altitude, ground speed and track are the aircraft's (alt, groundspeed, track: the only inputs)", source: "Nav III p.26; README input API" },
  { id: "GPS-SOL", evidence: "independent", text: "Solution is one of ACQUIRING, 2D NAV, 2D DIFF NAV, 3D NAV, 3D DIFF NAV, and not ACQUIRING with a valid fix", source: "Nav III p.27; NXi pp.17-18" },
  { id: "GPS-RCVR", evidence: "independent", text: "The GPS1 and GPS2 softkeys select the receiver the page shows", source: "Nav III p.25" },
  { id: "GPS-ACC", evidence: "independent", text: "EPU, DOP (0.0-9.9), HFOM and VFOM are shown", source: "Nav III p.26" },
  { id: "GPS-SAT", evidence: "independent", text: "Satellite sky view and signal strength bars are shown", source: "Nav III pp.26, 28" },
  // System Status
  { id: "SY-LRU", evidence: "independent", text: "Each active LRU shows a green check mark", source: "Nav III p.40" },
  { id: "SY-VER", evidence: "independent", text: "Each LRU shows its software version", source: "Nav III p.40, Figure 1-30" },
  { id: "SY-DB", evidence: "independent", text: "Database information is shown; the database softkey steps the display (MFD1 DB, PFD1 DB) and the box follows it", source: "Nav III pp.40-41" },
  { id: "SY-KEYS", evidence: "independent", text: "LRU and ARFRM softkeys select the LRU INFO and AIRFRAME windows", source: "Nav III p.40, Figure 1-30" },
  // Every page
  { id: "AUX-NAN", evidence: "requirement", text: "No page shows NaN, undefined or Infinity: invalid data is dashed", source: "Invariant (no guide text)" },
];

const DATA_BAR_OPTIONS = {
  classic: ["BRG", "XTK", "DIS", "DTK", "END", "ESA", "ETA", "ETE", "FOD", "FOB", "GS", "MSA", "TAS", "TKE", "TRK", "VSR"],
  nxi: ["BRG", "DEST", "DIS", "DTG", "DTK", "END", "ESA", "ETA", "ETE", "FLT", "FOB", "FOD", "GS", "MSA", "TAS", "TKE", "TRK", "VSR", "XTK"],
};
export const dataBarOptions = profile => DATA_BAR_OPTIONS[profile];
const NOT_OFFERED = { classic: ["XTK", "ESA", "FOD", "MSA", "TAS", "VSR"], nxi: ["DEST", "DTG", "ESA", "FLT", "FOD", "MSA", "TAS", "VSR", "XTK"] };

export const FINDINGS = [
  { id: "SEM-AUX-F1", assertion: "TP-SEG", field: "ahead", accept: true, text: "Trip Planning, a leg of the active plan past the active leg: statistics are for that leg alone (from its first waypoint), not from P.POS along the plan to its end" },
  { id: "SEM-AUX-F2", assertion: "TP-SEG", field: "flown", accept: true, text: "Trip Planning, a leg of the active plan already flown: statistics are shown for that leg alone instead of dashed" },
  { id: "SEM-AUX-F3", assertion: "TP-DIS-FMT", accept: true, text: "Trip Planning DIS shows tenths above 99.9 nm (206.0NM for 206NM)" },
  { id: "SEM-AUX-F4", assertion: "TP-TIME-FMT", profiles: ["classic"], accept: true, text: "Classic Trip Planning ETE of an hour or more shows one-digit hours (1:43 for 01:43)" },
  { id: "SEM-AUX-F5", assertion: "TP-TIME-FMT", profiles: ["nxi"], accept: true, text: "NXi Trip Planning ETE of an hour or more shows H:MM (1:43) where Figure 5-82 shows H+MM (4+59)" },
  { id: "SEM-AUX-F6", assertion: "TP-ESA", waive: true, text: "Trip Planning ESA is always dashed (no grid MORA data)" },
  { id: "SEM-AUX-F7", assertion: "TP-INPUT", field: "cas", waive: true, text: "Trip Planning in automatic mode dashes calibrated airspeed; the guide's secondary source is GPS ground speed" },
  { id: "SEM-AUX-F8", assertion: "TP-MODE", profiles: ["classic"], waive: true, text: "Classic Trip Planning shows no PAGE MODE readout (the AUTO and MANUAL softkeys only)" },
  { id: "SEM-AUX-F9", assertion: "TP-FPL", waive: true, text: "Trip Planning shows no flight plan number (FPL 00)" },
  { id: "SEM-AUX-F13", assertion: "TP-INPUT", field: "ind", accept: true, text: "Trip Planning in automatic mode shows the indicated altitude rounded to 100 ft (9200FT for 9169 ft; Figure 5-104 shows 11999FT)" },
  { id: "SEM-AUX-F14", assertion: "SS-MAGVAR", field: "missing", profiles: ["classic"], waive: true, text: "Classic System Setup shows no MAG VAR row (Figure 1-29 shows MAG VAR 3°E)" },
  { id: "SEM-AUX-F15", assertion: "SS-CDI", field: "system", profiles: ["classic"], waive: true, text: "Classic System Setup's SYSTEM CDI is dashed" },
  { id: "SEM-AUX-F16", assertion: "GPS-ACC", waive: true, text: "GPS Status accuracy figures (EPU, DOP, HFOM, VFOM) are dashed" },
  { id: "SEM-AUX-F17", assertion: "GPS-SAT", waive: true, text: "GPS Status has no satellite sky view or signal strength bars (classic omits them, NXi shows No Data)" },
  { id: "SEM-AUX-F18", assertion: "GPS-SOL", profiles: ["nxi"], waive: true, text: "NXi GPS Status shows no solution (3D NAV, 3D DIFF NAV ...); NXi pp.17-18 place it upper right" },
  { id: "SEM-AUX-F19", assertion: "SY-VER", waive: true, text: "System Status shows no LRU software versions" },
  { id: "SEM-AUX-F20", assertion: "SY-DB", field: "info", waive: true, text: "System Status database information is dashed" },
  { id: "SEM-AUX-F21", assertion: "SY-KEYS", waive: true, text: "System Status has no LRU or ARFRM softkeys" },
  { id: "SEM-AUX-F22", assertion: "AUX-NAN", field: "invalid-input", waive: true, text: "With a NaN position, ground speed, altitude and track, GPS Status and the data bar print NaN (S NaN°00NaN', NaNFT, NaNKT, NaNkts) instead of dashes" },
  { id: "SEM-AUX-F23", assertion: "AUX-NAN", field: "host", waive: true, text: "A host dtk and ete that are not numbers show NaN in the data bar: TKE NaN°, ETE NaN:NaN, ETA 12:NaNpm (DTK alone is dashed)" },
  { id: "SEM-AUX-F24", assertion: "UT-RESET", field: "menu", profiles: ["classic"], waive: true, text: "Classic Utility: MENU opens no page menu, so the reset options (Nav III p.43) cannot be reached" },
  { id: "SEM-AUX-F25", assertion: "UT-DEPART", field: "seconds", profiles: ["classic"], accept: true, text: "Classic Utility departure time shows seconds (01:18:47pm) where Figure 1-31 shows hours:minutes" },
  { id: "SEM-AUX-F26", assertion: "TP-ZERO", field: "overflow", profiles: ["classic"], waive: true, text: "Classic Trip Planning cuts an endurance of 100 hours or more short (285:4 for 285:40) instead of dashing it" },
  { id: "SEM-AUX-F10", assertion: "TP-UNITS", field: "fuel", profiles: ["nxi"], accept: true, text: "NXi Trip Planning prints fuel as GL (GL/HR, NM/GL) where Figure 5-82 prints GAL" },
  ...NOT_OFFERED.classic.map((o, i) => ({ id: `SEM-AUX-F11${"abcdefghi"[i]}`, assertion: "DB-OPTIONS", field: o, profiles: ["classic"], waive: true, text: `Classic data bar fields do not offer ${o}` })),
  ...NOT_OFFERED.nxi.map((o, i) => ({ id: `SEM-AUX-F12${"abcdefghi"[i]}`, assertion: "DB-OPTIONS", field: o, profiles: ["nxi"], waive: true, text: `NXi data bar fields do not offer ${o}` })),
];

const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const word = (r, n) => Array.from({ length: n }, () => LETTERS[r.int(0, 25)]).join("");
const round = (v, k = 1) => Math.round(v * 10 ** k) / 10 ** k;

// ---- Scenario ----
// Aircraft position, variation, speed, altitude, baro, fuel; a flight plan (none, inactive, active, or direct-to);
// the system time format; for the data bar the fields to select; for Utility a timer plan.
export function scenario(seed, page = "TripPlanning", opts = {}) {
  const r = rng(seed);
  const here = { lat: +r.between(-55, 55).toFixed(4), lon: +r.between(-179, 179).toFixed(4) };
  const magVar = +r.pick([0, r.between(-20, 20), r.between(-20, 20), 15.5, -7.3]).toFixed(1);
  const gs = opts.gs ?? +r.pick([0, 0.3, 4, r.between(50, 180), r.between(50, 180), r.between(50, 180), 250, 1.6]).toFixed(1);
  const ff = opts.ff ?? +r.pick([0, 0.4, r.between(5, 16), r.between(5, 16), r.between(5, 16), 30]).toFixed(2);
  const fuelLeft = +r.pick([0, r.between(0, 28), r.between(0, 28), 28]).toFixed(2), fuelRight = +r.pick([0, r.between(0, 28), r.between(5, 28)]).toFixed(2);
  const sc = {
    seed, page, here, magVar, gs, ff, fuelLeft, fuelRight, fob: fuelLeft + fuelRight,
    track: +r.between(0, 360).toFixed(1), heading: +r.between(0, 360).toFixed(1),
    alt: r.int(-300, 17500), baro: +r.between(28.6, 30.9).toFixed(2),
    timeFormat: r.pick(["LOCAL 12hr", "LOCAL 24hr", "UTC"]), offsetClicks: r.int(-5, 5),
  };
  const kind = opts.plan ?? r.pick(["none", "inactive", "active", "active", "active", "active", "direct"]);
  sc.plan = kind;
  sc.wpts = [];
  sc.activeLeg = -1;
  sc.directFrom = null;
  if (kind !== "none") {
    const n = opts.n ?? r.pick([1, 2, 3, 4, 5, 6]);
    const len = r.pick([3, 5]);
    const names = ids(r, n, len);
    const dir = r.between(0, 360);
    let p = offset(here, r.pick([0.4, 1.5, r.between(3, 60), r.between(20, 99), r.between(80, 300), 650]), r.between(0, 360));
    for (let i = 0; i < n; i++) {
      if (i) p = offset(p, r.pick([r.between(0.8, 12), r.between(5, 99), r.between(60, 400), r.between(20, 160)]), dir + r.between(-70, 70));
      sc.wpts.push({ id: names[i], type: len === 3 ? "VOR" : "FIX", lat: p.lat, lon: p.lon, name: word(r, 6) });
    }
    if (kind !== "inactive") sc.activeLeg = r.int(0, n - 1);
    if (kind === "direct") sc.directFrom = offset(here, r.between(0.5, 40), r.between(0, 360));
  }
  // The host's dtk and ete for the active leg, as README's legReadout gives them (computed here independently).
  const act = sc.activeLeg >= 0 ? sc.wpts[sc.activeLeg] : null;
  sc.host = opts.host ?? r.chance(0.8);
  if (opts.hostNaN) sc.hostNaN = true;
  else if (act && sc.host) {
    const from = sc.directFrom ?? sc.wpts[sc.activeLeg - 1] ?? here;
    sc.hostDtk = round(toMagnetic(courseTrue(from, act), magVar), 2);
    if (gs >= 0.5) sc.hostEte = Math.round(distanceNm(here, act) / gs * 3600);
  }
  if (page === "DataBar") {
    const all = DATA_BAR_OPTIONS.classic.filter(o => !NOT_OFFERED.classic.includes(o));
    sc.fields = Array.from({ length: 4 }, () => r.pick(all));
    if (r.chance(0.3)) sc.fields[r.int(0, 3)] = r.pick(NOT_OFFERED.classic);
    if (opts.fields) sc.fields = opts.fields;
  }
  if (page === "GPSStatus" && opts.invalid) Object.assign(sc, { invalid: true });
  if (page === "GpsCdi") sc.cdi = r.pick(["AUTO", "2.0", "1.0", "0.3"]);
  if (page === "TripPlanningManual") sc.manual = Array.from({ length: 4 }, () => ({ outer: r.int(1, 8), inner: r.pick([-3, -1, 1, 2, 5]) }));
  if (page === "Utility") sc.timer = { dir: r.pick(["UP", "DN"]), clicks: r.int(1, 4), gs2: +r.between(20, 250).toFixed(1) };
  if (page === "NearestCriteria") {
    sc.airports = ids(r, 14, 4, "K").map(id => {
      const p = offset(here, r.between(1, 120), r.between(0, 360));
      return { id, name: word(r, 6), city: word(r, 5), ...p, elev: r.int(0, 5000), runways: [{ id: "09-27", length: r.pick([1800, 2500, 3200, 4100, 5200, 8000]), width: 75, surface: r.pick(["ASPHALT", "CONCRETE", "TURF", "GRAVEL", "WATER"]) }], freqs: [], approaches: [] };
    });
    sc.minLengthClicks = r.int(0, 40);
    sc.surface = r.pick(["ANY", "HARD ONLY", "HARD/SOFT", "WATER"]);
  }
  return sc;
}

export function state(sc) {
  const s = {
    lat: sc.here.lat, lon: sc.here.lon, magVar: sc.magVar, groundspeed: sc.gs, track: sc.track, heading: sc.heading, alt: sc.alt, baro: sc.baro,
    engine: { rpm: 2300, fuelFlow: sc.ff, oilPressure: 60, oilTemp: 180, egt: 0.6, vacuum: 5, fuelLeft: sc.fuelLeft, fuelRight: sc.fuelRight, volts: 28, engineHours: 1234.5 },
    points: sc.wpts.map(({ id, type, lat, lon, name }) => ({ id, type, lat, lon, name })), airports: sc.airports ?? [], stations: [],
    route: sc.wpts.map(w => w.id), activeLeg: sc.activeLeg, directFrom: sc.directFrom, vtf: false,
  };
  if (sc.hostDtk !== undefined) s.dtk = sc.hostDtk;
  if (sc.hostEte !== undefined) s.ete = sc.hostEte;
  if (sc.hostNaN) Object.assign(s, { dtk: NaN, ete: NaN });
  if (sc.invalid) Object.assign(s, { lat: NaN, lon: NaN, groundspeed: NaN, alt: NaN, track: NaN });
  return s;
}

// ---- Reading ----
const up = s => s.toUpperCase();
const ALIASES = {
  leg: ["LEG"], from: ["FROM"], to: ["TO"], dep: ["DEP TIME", "DEPARTURE TIME"], gs: ["GS", "GROUND SPEED"], ff: ["FUEL FLOW"],
  fob: ["FUEL ON BOARD", "FUEL ONBOARD"], cas: ["CALIBRATED AS", "CALIBRATED AIRSPEED"], ind: ["IND ALTITUDE", "INDICATED ALTITUDE"],
  baro: ["BARO", "PRESSURE", "BAROMETRIC PRESSURE"], tat: ["TOTAL AIR TEMP", "TOTAL AIR TEMPERATURE"], dtk: ["DTK", "DESIRED TRACK"],
  dis: ["DIS", "DISTANCE"], ete: ["ETE"], eta: ["ETA"], esa: ["ESA"], sunrise: ["SUNRISE"], sunset: ["SUNSET"], eff: ["EFFICIENCY"],
  endur: ["TOTAL ENDUR", "TOTAL ENDURANCE"], remFuel: ["REM FUEL", "REMAINING FUEL"], remEndur: ["REM ENDUR", "REMAINING ENDURANCE"],
  fuelReq: ["FUEL REQ", "FUEL REQUIRED"], range: ["TOTAL RANGE"], da: ["DENSITY ALT", "DENSITY ALTITUDE"], tas: ["TRUE AIRSPEED"],
  // System Setup, Utility, GPS Status
  date: ["DATE"], time: ["TIME"], format: ["TIME FORMAT"], offset: ["TIME OFFSET"], magvar: ["MAG VAR"],
  cdiSel: ["SELECTED", "FORMAT ALLOWED"], cdiSys: ["SYSTEM CDI"], surface: ["RNWY SURFACE", "RUNWAY SURFACE"], minLen: ["MIN LENGTH", "MINIMUM LENGTH"],
  generic: ["GENERIC"], flight: ["FLIGHT"], depart: ["DEPARTURE", "DEPARTURE TIME"], odom: ["ODOMETER"], trip: ["TRIP ODOM", "TRIP ODOMETER"],
  avg: ["TRIP AVG GS", "TRIP AVERAGE GS"], max: ["MAXIMUM GS"], solution: ["SOLUTION"], position: ["POSITION"], altitude: ["ALTITUDE"], trk: ["TRK", "TRACK"],
};

// The page title ("AUX - TRIP PLANNING", "Aux – Trip Planning"), the data bar above it and the page body below it.
// Distances are in units of the header's width (NAV to COM frequencies), since text boxes do not scale with the
// display: the bar lies between the NAV and COM frequencies, the body below the title and left of the bezel.
export function layout(texts) {
  const title = texts.find(t => /^AUX\s*[-–]\s*\S/i.test(t.text));
  if (!title) return { title: null, bar: [], body: texts };
  const freq = texts.filter(t => /^\d{3}\.\d{2,3}$/.test(t.text) && Math.abs(t.cy - title.cy) < title.h * 3);
  const left = freq.filter(t => t.cx < title.cx), right = freq.filter(t => t.cx > title.cx);
  if (!left.length || !right.length) return { title, bar: [], body: texts.filter(t => t.cy > title.cy + title.h * 0.6) };
  const lx = Math.max(...left.map(t => t.x + t.w)), rx = Math.min(...right.map(t => t.x));
  const u = Math.max(...right.map(t => t.cx)) - Math.min(...left.map(t => t.cx));
  const bar = texts.filter(t => t.cy < title.cy - u * 0.012 && t.cy > title.cy - u * 0.07 && t.x >= lx && t.x + t.w <= rx);
  const body = texts.filter(t => t.cy > title.cy + u * 0.012 && t.cx <= title.cx + u * 0.64);
  return { title, bar, body };
}

// The label run for `key` (topmost match; `after` restricts to runs below a y), and the first run to its right.
function label(body, key, after = -Infinity) {
  const names = ALIASES[key];
  return body.filter(t => t.cy > after && names.includes(up(t.text))).sort((a, b) => a.cy - b.cy || a.x - b.x)[0];
}
function field(body, key, after) {
  const lab = label(body, key, after);
  if (!lab) return null;
  const v = rowRight(body, lab)[0];
  return { label: lab, run: v ?? null, text: v?.text ?? "" };
}

const NAN = /NaN|undefined|Infinity|null/;
// Which input a NaN on the page comes from: a findings key.
const nanField = sc => sc.invalid ? "invalid-input" : sc.hostNaN ? "host" : "other";

// ---- Value checks ----
// A shown number against a band [lo, hi]: within half a display step plus a truncation step.
const numOk = (q, b) => q && b && q.value >= b[0] - 10 ** -q.decimals - 1e-9 && q.value <= b[1] + 0.5 * 10 ** -q.decimals + 1e-9;
const fmtBand = b => b ? (Math.abs(b[1] - b[0]) < 1e-6 ? b[0].toFixed(2) : `${b[0].toFixed(2)}..${b[1].toFixed(2)}`) : "dashes";
const hm = h => { const s = h < 0 ? "-" : ""; h = Math.abs(h); const m = Math.floor(h * 60 + 1e-9); return `${s}${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`; };

// A duration (hours band) shown as text. kind "ete": minutes:seconds below an hour; "endur": always hours:minutes.
// Returns { ok, form } where form says whether the profile's figure form was used.
function durationCheck(text, b, kind, profile) {
  const d = duration(text);
  if (!d || !b) return { ok: false };
  const cands = [];
  if (d.sep === "+") cands.push({ v: d.sign * (d.a + d.b / 60), step: 1 / 60, hours: true });
  else {
    if (kind === "endur" || b[0] >= 1 - 1 / 60) cands.push({ v: d.sign * (d.a + d.b / 60), step: 1 / 60, hours: true });
    if (kind === "ete" && b[1] < 1 + 1 / 60) cands.push({ v: d.sign * (d.a / 60 + d.b / 3600), step: 1 / 3600, hours: false });
  }
  const hit = cands.find(c => c.v >= b[0] - c.step - 1e-9 && c.v <= b[1] + c.step / 2 + 1e-9);
  if (!hit) return { ok: false };
  // Figure forms: classic HH:MM (04:17, 00:59), NXi H+MM (4+59, 0+37); minutes:seconds with a colon on both.
  const form = !hit.hours ? d.sep === ":" : profile === "nxi" ? d.sep === "+" : d.sep === ":" && d.padA;
  return { ok: true, form };
}

// The system time base: minutes to add to UTC (0 in UTC format).
const baseOffset = sc => (sc.clock && !/UTC/i.test(sc.clock.format) ? sc.clock.offsetMin : 0);
const nowMinutes = (sc, ms = Date.now()) => ((ms / 60000 + baseOffset(sc)) % 1440 + 1440) % 1440;

// A time of day in the system's format: 12 hour with AM/PM, 24 hour (LCL or no suffix), UTC (UTC or no suffix).
function todFormOk(t, sc) {
  const f = sc.clock?.format ?? "";
  if (/12/.test(f)) return t.suffix === "AM" || t.suffix === "PM";
  if (/24/.test(f)) return t.suffix === "" || t.suffix === "LCL";
  if (/UTC/i.test(f)) return t.suffix === "" || t.suffix === "UTC";
  return true;
}

// ---- Trip Planning expectations ----
// The selected segment per the guide, and the alternative that a known finding accepts.
function segment(sc, sel) {
  const w = sc.wpts, n = w.length, a = sc.activeLeg, here = sc.here;
  if (!n) return { none: true };
  const legLen = i => distanceNm(w[i - 1], w[i]);
  const dtkOpts = i => {
    const o = [toMagnetic(courseTrue(here, w[i]), sc.magVar)];
    if (i > 0) o.push(toMagnetic(courseTrue(w[i - 1], w[i]), sc.magVar));
    if (i === a && sc.directFrom) o.push(toMagnetic(courseTrue(sc.directFrom, w[i]), sc.magVar));
    return o;
  };
  if (a < 0) {
    let d = distanceNm(here, w[0]);
    for (let i = 1; i < n; i++) d += legLen(i);
    return { inactive: true, from: "P.POS", to: w[n - 1], dist: d };
  }
  const along = end => { let d = distanceNm(here, w[a]); for (let i = a + 1; i <= end; i++) d += legLen(i); return d; };
  if (sel === "REM") return { from: "P.POS", to: w[n - 1], dist: along(n - 1), dtk: a === n - 1 ? dtkOpts(a) : null, dtkDash: true };
  const k = sel;
  const alone = { from: w[k - 1].id, to: w[k], dist: legLen(k), dtk: dtkOpts(k) };
  if (k < a) return { flown: true, to: w[k], alt: alone, altField: "flown" };
  return { from: "P.POS", to: w[k], dist: along(k), dtk: dtkOpts(k), alt: k > a ? alone : null, altField: "ahead" };
}

// Inputs as bands: AUTO takes the scenario's values; either way a display may compute from the value it shows.
function inputs(sc, shown) {
  const pick = (key, exact, dec) => {
    const q = quantity(shown[key] ?? "");
    if (sc.manualMode) return q ? shownRange(q.value, q.decimals) : null;
    return [exact - 0.5 * 10 ** -dec, exact + 0.5 * 10 ** -dec];
  };
  return { gs: pick("gs", sc.gs, 0), ff: pick("ff", sc.ff, 1), fob: pick("fob", sc.fob, 1) };
}

function checkTrip(texts, sc, page, profile, R, step) {
  const { body } = layout(texts);
  const F = {};
  for (const k of ["leg", "from", "to", "dep", "gs", "ff", "fob", "cas", "ind", "baro", "tat", "dtk", "dis", "ete", "eta", "esa", "sunrise", "sunset", "eff", "endur", "remFuel", "remEndur", "fuelReq", "range", "da", "tas"]) F[k] = field(body, k);
  const T = k => F[k]?.text ?? "";
  const missing = (id, k, fieldName) => { if (!F[k]) R.fail(id, `${page}: no ${ALIASES[k][0]} label`, fieldName); return !F[k]; };

  // Selected segment, from the LEG field.
  const legText = up(T("leg"));
  const sel = legText === "REM" || legText === "CUM" ? "REM" : /^\d{2}$/.test(legText) ? +legText : null;
  if (step?.leg !== undefined) R.check("TP-LEG", sel === step.leg, `${page}: after ${step.what}, LEG reads ${legText || "nothing"}, expected ${step.leg === "REM" ? "REM" : String(step.leg).padStart(2, "0")}`);
  else if (!step?.manual) R.check("TP-SEG", sel === "REM", `${page}: LEG reads ${legText || "nothing"}, expected REM (the active plan's remaining legs)`, "rem");
  const seg = segment(sc, sel ?? "REM");

  // FROM and TO: classic labels, NXi "from → to".
  let fromT = T("from"), toT = T("to");
  if (profile === "nxi" || !F.from) {
    const arrow = body.find(t => t.text === "→" || t.text === "->");
    if (arrow) { const rw = row(body, arrow); const i = rw.indexOf(arrow); fromT = rw[i - 1]?.text ?? ""; toT = rw[i + 1]?.text ?? ""; }
  }
  R.check("TP-FPL", body.some(t => /^FPL$/i.test(t.text)) && body.some(t => /^0?0$/.test(t.text)), `${page}: no flight plan number (FPL 00) shown`);
  R.check("TP-MODE", body.some(t => /^(PAGE MODE|PAGE MODE -)$/i.test(t.text) || /PAGE MODE/i.test(t.text)), `${page}: no page mode readout`);

  // Inputs (automatic mode: the sensors).
  const shownIn = { gs: T("gs"), ff: T("ff"), fob: T("fob") };
  if (!sc.manualMode) {
    // Back in AUTO after manual entries, the inputs must be the sensors again.
    const inId = step?.auto ? "TP-MANUAL" : "TP-INPUT";
    const q = k => quantity(T(k));
    if (!missing(inId, "gs", "gs")) R.check(inId, numOk(q("gs"), [sc.gs, sc.gs]), `${page}: GS ${T("gs")}, expected ${sc.gs} kt`, "gs");
    if (!missing(inId, "ff", "ff")) R.check(inId, numOk(q("ff"), [sc.ff, sc.ff]), `${page}: fuel flow ${T("ff")}, expected ${sc.ff} gal/hr`, "ff");
    if (!missing(inId, "fob", "fob")) R.check(inId, numOk(q("fob"), [sc.fob, sc.fob]), `${page}: fuel on board ${T("fob")}, expected ${sc.fob.toFixed(2)} gal`, "fob");
    if (!missing("TP-INPUT", "ind", "ind")) R.form("TP-INPUT", numOk(q("ind"), [sc.alt, sc.alt]), q("ind")?.value === Math.round(sc.alt / 100) * 100, `${page}: indicated altitude ${T("ind")}, expected ${sc.alt} ft`, "ind");
    if (!missing(inId, "baro", "baro")) R.check(inId, numOk(q("baro"), [sc.baro, sc.baro]), `${page}: baro ${T("baro")}, expected ${sc.baro} in`, "baro");
    if (!missing("TP-INPUT", "cas", "cas")) R.check("TP-INPUT", numOk(q("cas"), [sc.gs, sc.gs]), `${page}: calibrated airspeed ${T("cas")}, expected air data or GPS ground speed ${sc.gs} kt`, "cas");
    if (F.dep) {
      const t = timeOfDay(T("dep"));
      R.check("TP-DEP", t && Math.abs(dayDiff(t.minutes, nowMinutes(sc))) <= 1.5, `${page}: DEP TIME ${T("dep")}, expected the current time ${hm(nowMinutes(sc) / 60)} (${sc.clock?.format}, offset ${baseOffset(sc)} min)`);
      if (t) R.check("TP-DEP", todFormOk(t, sc), `${page}: DEP TIME ${T("dep")} is not in the ${sc.clock?.format} format`);
    } else R.fail("TP-DEP", `${page}: no DEP TIME`);
  }
  // Units as the figures print them.
  const fuelUnit = profile === "nxi" ? /^GAL$/i : /^GL$/i;
  for (const k of ["fob", "remFuel", "fuelReq"]) { const q = quantity(T(k)); if (q) R.form("TP-UNITS", fuelUnit.test(q.unit), /^GL$/i.test(q.unit), `${page}: ${ALIASES[k][0]} ${T(k)}: unit is not ${profile === "nxi" ? "GAL" : "GL"}`, "fuel"); }
  { const q = quantity(T("ff")); if (q) R.form("TP-UNITS", (profile === "nxi" ? /^GAL\/HR$/i : /^GL\/HR$/i).test(q.unit), /^GL\/HR$/i.test(q.unit), `${page}: fuel flow ${T("ff")}: unit`, "fuel"); }
  { const q = quantity(T("eff")); if (q && q.unit) R.form("TP-UNITS", (profile === "nxi" ? /^NM\/GAL$/i : /^NM\/GL$/i).test(q.unit), /^NM\/GL$/i.test(q.unit), `${page}: efficiency ${T("eff")}: unit`, "fuel"); }
  for (const k of ["gs"]) { const q = quantity(T(k)); if (q) R.check("TP-UNITS", /^KT$/i.test(q.unit), `${page}: ${T(k)}: speed unit is not KT`, "speed"); }

  const I = inputs(sc, shownIn);
  // A speed that shows as 0 KT, or a flow that shows as 0.0 GL/HR, cannot divide.
  const gsZero = I.gs ? (I.gs[0] + I.gs[1]) / 2 < 0.5 || I.gs[0] <= 0 : true, ffZero = I.ff ? (I.ff[0] + I.ff[1]) / 2 < 0.05 || I.ff[0] <= 0 : true;
  const tooLong = b => b && b[0] >= 100;
  const allowZero = (b, zero) => zero ? [Math.min(b?.[0] ?? 0, 0), Math.max(b?.[1] ?? 0, 0)] : b;

  // A value expectation: { band, dur: "ete"|"endur", dash: "must"|"may"|undefined }
  const expect = (id, k, spec, fieldName) => {
    if (missing(id, k, fieldName)) return;
    const text = T(k);
    if (NAN.test(text)) return;
    if (spec.dash === "must" || !spec.band) {
      if (dashed(text)) return;
      return R.fail(spec.zeroRule ? "TP-ZERO" : id, `${page}: ${ALIASES[k][0]} shows ${text}, expected dashes${spec.why ? ` (${spec.why})` : ""}`, fieldName);
    }
    if (dashed(text)) { if (spec.dash === "may") return; return R.fail(id, `${page}: ${ALIASES[k][0]} is dashed, expected ${spec.dur ? hm(spec.band[0]) + (spec.band[1] - spec.band[0] > 1 / 60 ? ".." + hm(spec.band[1]) : "") : fmtBand(spec.band)}`, fieldName); }
    if (spec.dur) {
      const c = durationCheck(text, spec.band, spec.dur, profile);
      if (!c.ok && (spec.band[0] >= 100 || spec.band[1] <= -100)) return R.fail("TP-ZERO", `${page}: ${ALIASES[k][0]} ${text}: ${hm(spec.band[0])} or more does not fit hours:minutes, expected dashes or the full value`, "overflow");
      if (!R.check(id, c.ok, `${page}: ${ALIASES[k][0]} ${text}, expected ${hm(spec.band[0])}..${hm(spec.band[1])} (${spec.dur === "ete" ? "mm:ss below an hour" : "hh:mm"})`, fieldName)) return;
      if (spec.form !== false) R.form("TP-TIME-FMT", c.form, c.ok, `${page}: ${ALIASES[k][0]} ${text} is not in the figure's form (${profile === "nxi" ? "H+MM" : "HH:MM"})`);
      return;
    }
    R.check(id, numOk(quantity(text), spec.band), `${page}: ${ALIASES[k][0]} ${text}, expected ${fmtBand(spec.band)}`, fieldName);
  };

  // Fuel statistics independent of the segment.
  const endur = band((b, f) => b / f, I.fob ?? [0, 0], I.ff ?? [0, 0]);
  expect("TP-EFF", "eff", ffZero ? { dash: "must", zeroRule: true, why: "zero fuel flow" } : { band: allowZero(band((g, f) => g / f, I.gs, I.ff), gsZero), dash: gsZero ? "may" : undefined });
  expect("TP-ENDUR", "endur", ffZero ? { dash: "must", zeroRule: true, why: "zero fuel flow" } : { band: endur, dur: "endur", dash: tooLong(endur) ? "may" : undefined, form: true });
  expect("TP-RANGE", "range", ffZero ? { dash: "must", zeroRule: true, why: "zero fuel flow" } : { band: allowZero(band((b, f, g) => b / f * g, I.fob, I.ff, I.gs), gsZero), dash: gsZero ? "may" : undefined });

  // The segment: none, inactive plan, flown leg, or a segment with a distance.
  const segChecks = (s, fieldNote) => {
    if (s.none || s.flown) {
      for (const [id, k] of [["TP-DIS", "dis"], ["TP-ETE", "ete"], ["TP-ETA", "eta"], ["TP-FUEL-REQ", "fuelReq"], ["TP-REM-FUEL", "remFuel"], ["TP-REM-ENDUR", "remEndur"], ["TP-DTK", "dtk"]])
        expect(s.none ? "TP-NOPLAN" : id, k, { dash: "must", why: s.none ? "no flight plan" : "leg already flown" });
      return;
    }
    const D = [s.dist * (1 - MODEL.distRel), s.dist * (1 + MODEL.distRel) + 0.01];
    const dash = s.inactive ? "may" : undefined;
    const ete = gsZero ? null : band((d, g) => d / g, D, I.gs);
    expect(s.inactive ? "TP-NOPLAN" : "TP-DIS", "dis", { band: D, dash });
    const q = quantity(T("dis"));
    if (q && !s.inactive && Math.abs(s.dist - 99.95) > 0.15 && s.dist < 9999) R.form("TP-DIS-FMT", q.decimals === (s.dist < 99.95 ? 1 : 0), q.decimals === 1, `${page}: DIS ${T("dis")}: ${s.dist < 99.95 ? "tenths" : "whole units"} expected`);
    expect(s.inactive ? "TP-NOPLAN" : "TP-ETE", "ete", gsZero ? { dash: "must", zeroRule: true, why: "zero ground speed" } : { band: ete, dur: "ete", dash: dash ?? (tooLong(ete) ? "may" : undefined) });
    // ETA: current time (or, in manual mode, the departure time) plus ETE.
    if (F.eta && !gsZero && ete && !dashed(T("eta")) && !NAN.test(T("eta"))) {
      const t = timeOfDay(T("eta"));
      const starts = [nowMinutes(sc)];
      const dep = timeOfDay(T("dep"));
      if (sc.manualMode && dep) starts.push(dep.minutes);
      const ok = t && starts.some(s0 => { const c = s0 + (ete[0] + ete[1]) * 30, hw = (ete[1] - ete[0]) * 30; return Math.abs(dayDiff(t.minutes, c)) <= hw + 1.6; });
      if (R.check(s.inactive ? "TP-NOPLAN" : "TP-ETA", ok, `${page}: ETA ${T("eta")}, expected ${hm(((starts[0] + ete[0] * 60) % 1440) / 60)} (now + ETE ${hm(ete[0])})`) && t) R.check("TP-ETA", todFormOk(t, sc), `${page}: ETA ${T("eta")} is not in the ${sc.clock?.format} format`);
    } else expect(s.inactive ? "TP-NOPLAN" : "TP-ETA", "eta", gsZero ? { dash: "must", zeroRule: true, why: "zero ground speed" } : { band: ete, dash: "may" });
    const req = gsZero ? null : allowZero(band((d, g, f) => d / g * f, D, I.gs, I.ff), ffZero);
    expect(s.inactive ? "TP-NOPLAN" : "TP-FUEL-REQ", "fuelReq", gsZero ? { dash: "must", zeroRule: true, why: "zero ground speed" } : { band: req, dash: dash ?? (ffZero ? "may" : undefined) });
    const rem = gsZero ? null : band((b, d, g, f) => b - d / g * f, I.fob, D, I.gs, I.ff);
    expect(s.inactive ? "TP-NOPLAN" : "TP-REM-FUEL", "remFuel", gsZero ? { dash: "must", zeroRule: true, why: "zero ground speed" } : { band: rem, dash: dash ?? (ffZero ? "may" : undefined) });
    const remE = gsZero || ffZero ? null : band((b, f, d, g) => b / f - d / g, I.fob, I.ff, D, I.gs);
    expect(s.inactive ? "TP-NOPLAN" : "TP-REM-ENDUR", "remEndur", gsZero || ffZero ? { dash: "must", zeroRule: true, why: "zero ground speed or fuel flow" } : { band: remE, dur: "endur", dash: dash ?? (tooLong(remE) || (remE && remE[1] <= -100) ? "may" : undefined) });
    // DTK: dashed unless a single leg.
    if (F.dtk && !s.inactive) {
      const txt = T("dtk"), dg = degrees(txt);
      if (s.dtk && dg) R.check("TP-DTK", s.dtk.some(o => degreesMatch(dg.value, o)), `${page}: DTK ${txt}, expected ${s.dtk.map(o => String(shownDegrees(o)).padStart(3, "0") + "°").join(" or ")}`);
      else if (s.dtk && !s.dtkDash) R.check("TP-DTK", false, `${page}: DTK ${txt}, expected ${s.dtk.map(o => String(shownDegrees(o)).padStart(3, "0") + "°").join(" or ")}`);
      else if (!s.dtk) R.check("TP-DTK", dashed(txt), `${page}: DTK ${txt}, expected dashes (more than one leg selected)`);
      if (dg && s.dtk) R.check("TP-DTK", dg.padded, `${page}: DTK ${txt} is not nnn°`);
    }
  };

  // Which segment the display shows: the guide's, or a finding's documented alternative.
  let use = seg;
  if (seg.alt) {
    const disQ = quantity(T("dis"));
    const toId = up(toT);
    const matches = s => s && !s.flown && disQ && numOk(disQ, [s.dist * (1 - MODEL.distRel), s.dist * (1 + MODEL.distRel) + 0.01]) && toId === up(s.to.id) && up(fromT) === up(s.from);
    const guideOk = seg.flown ? dashed(T("dis")) : matches(seg);
    if (!guideOk) {
      const altOk = matches(seg.alt);
      R.form("TP-SEG", false, altOk, `${page}: leg ${String(sel).padStart(2, "0")} shows ${fromT} -> ${toT} ${T("dis")}, expected ${seg.flown ? "dashes (already flown)" : `P.POS -> ${seg.to.id} ${seg.dist.toFixed(1)} nm along the plan`}`, seg.altField);
      if (altOk) use = seg.alt;
    }
  }
  if (!use.none && !use.flown) {
    R.check(use.inactive ? "TP-NOPLAN" : "TP-SEG", up(toT) === up(use.to.id), `${page}: segment ends at ${toT || "nothing"}, expected ${use.to.id}`, "to");
    R.check(use.inactive ? "TP-NOPLAN" : "TP-SEG", up(fromT) === up(use.from), `${page}: segment starts at ${fromT || "nothing"}, expected ${use.from}`, "from");
  }
  segChecks(use);

  // Sunrise and sunset at the destination.
  const dest = use.none ? null : use.to;
  for (const [k, ev] of [["sunrise", "rise"], ["sunset", "set"]]) {
    if (!F[k]) { R.fail("TP-SUN", `${page}: no ${k}`); continue; }
    const txt = T(k);
    if (!dest || use.flown) { R.check(dest ? "TP-SEG" : "TP-NOPLAN", dashed(txt) || use.flown, `${page}: ${k} ${txt} with no destination`); continue; }
    const now = new Date();
    const cands = [-1, 0, 1].map(dd => sunEvents(dest.lat, dest.lon, new Date(now.getTime() + dd * 86400000))).filter(Boolean).map(e => e[ev] + baseOffset(sc));
    if (!cands.length) { R.check("TP-SUN", dashed(txt), `${page}: ${k} ${txt}, but the sun does not ${ev} at ${dest.id}`); continue; }
    const t = timeOfDay(txt);
    if (use.inactive && dashed(txt)) continue;
    if (R.check("TP-SUN", t && cands.some(c => Math.abs(dayDiff(t.minutes, c)) <= 2.5), `${page}: ${k} ${txt} at ${dest.id} (${dest.lat}, ${dest.lon}), expected about ${hm((((cands[1] ?? cands[0]) % 1440) + 1440) % 1440 / 60)}`) && t)
      R.check("TP-SUN", todFormOk(t, sc), `${page}: ${k} ${txt} is not in the ${sc.clock?.format} format`);
  }

  // ESA: nnnnnFT.
  if (F.esa) R.check("TP-ESA", /^\d{1,5}\s*FT$/i.test(T("esa")), `${page}: ESA ${T("esa")} is not nnnnnFT`);

  // Density altitude and true airspeed, from the inputs shown beside them.
  const cas = quantity(T("cas")), ind = quantity(T("ind")), baro = quantity(T("baro")), tat = quantity(T("tat"));
  if (cas && ind && baro && tat) {
    const indR = shownRange(ind.value, ind.decimals), baroR = shownRange(baro.value, baro.decimals), tatR = shownRange(tat.value, tat.decimals), casR = shownRange(cas.value, cas.decimals);
    const pa = [...pressureAltitudes(indR[0], baroR[1]), ...pressureAltitudes(indR[1], baroR[0])];
    const paR = [Math.min(...pa), Math.max(...pa)];
    const tas0 = trueAirspeeds(cas.value, paR[0], tat.value)[0];
    const oatR = [staticFromTotal(tatR[0], tas0 * 1.05), tatR[1]];
    const da = [band((p, t) => densityAltitudes(p, t)[0], paR, oatR), band((p, t) => densityAltitudes(p, t)[1], paR, oatR)];
    const daR = [Math.min(da[0][0], da[1][0]) - 30, Math.max(da[0][1], da[1][1]) + 30];
    const ts = [band((c, p, t) => trueAirspeeds(c, p, t)[0], casR, paR, oatR), band((c, p, t) => trueAirspeeds(c, p, t)[1], casR, paR, oatR)];
    const tasR = [Math.min(ts[0][0], ts[1][0]) - 0.5, Math.max(ts[0][1], ts[1][1]) + 0.5];
    expect("TP-DA", "da", { band: daR });
    expect("TP-TAS", "tas", { band: tasR });
  } else {
    if (F.da) R.check("TP-DA", dashed(T("da")), `${page}: density altitude ${T("da")} with an input dashed`);
    if (F.tas) R.check("TP-TAS", dashed(T("tas")) || (cas && tat), `${page}: true airspeed ${T("tas")} with an input dashed`);
  }
}

// ---- Data bar ----
const BAR_LABELS = new Set(["BRG", "XTK", "DIS", "DTK", "END", "ESA", "ETA", "ETE", "FOD", "FOB", "GS", "MSA", "TAS", "TKE", "TRK", "VSR", "DEST", "DTG", "FLT"]);
const DEFAULTS = [["GS", "DTK", "TRK", "ETE"], ["GS", "DIS", "ETE", "ESA"]];

// The field names configured in System Setup's MFD DATA BAR FIELDS box (FIELD 1..4), when that page is shown.
function setupFields(body) {
  const out = [];
  for (let i = 1; i <= 4; i++) {
    const lab = body.find(t => up(t.text) === `FIELD ${i}`);
    out.push(lab ? (rowRight(body, lab).find(t => BAR_LABELS.has(up(t.text)))?.text ?? rowRight(body, lab)[0]?.text ?? "") : null);
  }
  return out.every(f => f === null) ? null : out.map(f => f && up(f));
}

function checkBar(texts, sc, page, profile, R) {
  const { bar, body } = layout(texts);
  if (!bar.length) return;
  // A unit or AM/PM printed as its own run (WebKit reports the NXi's small unit tspans separately) joins its value.
  const values = [];
  for (const t of bar.filter(t => !BAR_LABELS.has(up(t.text))).sort((a, b) => a.x - b.x)) {
    if (values.length && /^[A-Za-z]+$/.test(t.text)) values[values.length - 1] = { ...values.at(-1), text: values.at(-1).text + t.text };
    else values.push(t);
  }
  const configured = page === "DataBar" || page === "SystemSetup" || page === "GpsCdi" ? setupFields(body) : null;
  let names = configured;
  if (!names) {
    // The default fields: the bar's own labels where legible, else positions.
    const labels = bar.filter(t => BAR_LABELS.has(up(t.text))).sort((a, b) => a.x - b.x).map(t => up(t.text));
    names = labels.length === 4 ? labels : DEFAULTS[0];
    if (!sc.fields) R.check("DB-DEFAULT", DEFAULTS.some(d => d.join() === names.join()), `${page}: data bar fields ${names}, expected ${DEFAULTS[0]}`);
  }
  if (page === "DataBar" && configured) {
    sc.fields.forEach((f, i) => {
      if (configured[i] === f) return;
      R.fail(DATA_BAR_OPTIONS[profile].includes(f) && !BAR_LABELS.has(configured[i] ?? "") ? "DB-SELECT" : "DB-OPTIONS", `${page}: FIELD ${i + 1} reads ${configured[i]}, ${f} could not be selected`, f);
    });
  }
  R.check("DB-SELECT", values.length === 4, `${page}: the data bar shows ${values.length} values (${values.map(v => v.text)}), expected 4`);
  // Classic labels are legible text beside each value: they must name the configured fields.
  const labels = bar.filter(t => BAR_LABELS.has(up(t.text))).sort((a, b) => a.x - b.x).map(t => up(t.text));
  if (labels.length === 4 && configured) R.check("DB-SELECT", labels.join() === configured.join(), `${page}: data bar labels ${labels}, configured ${configured}`);
  const act = sc.activeLeg >= 0 && !sc.invalid ? sc.wpts[sc.activeLeg] : null;
  values.slice(0, 4).forEach((v, i) => {
    const f = names[i], txt = v.text;
    if (NAN.test(txt)) return;
    const q = quantity(txt), dg = degrees(txt);
    const need = (id, cond, m) => R.check(id, cond, `${page}: data bar field ${i + 1} ${f} ${txt}, ${m}`);
    // A host dtk or ete that is not a number: the fields that depend on it are dashed.
    if (sc.hostNaN && ["DTK", "TKE", "ETE", "ETA"].includes(f)) return R.check("AUX-NAN", dashed(txt), `${page}: data bar ${f} ${txt} with host dtk and ete NaN, expected dashes`, "host");
    switch (f) {
      case "GS": return sc.invalid ? need("AUX-NAN", dashed(txt), "expected dashes") : need("DB-GS", numOk(q, [sc.gs, sc.gs]), `expected ${sc.gs}`);
      case "TRK": return sc.invalid ? need("AUX-NAN", dashed(txt), "expected dashes") : need("DB-TRK", dg && degreesMatch(dg.value, sc.track) && dg.padded, `expected ${String(shownDegrees(sc.track)).padStart(3, "0")}°`);
      case "BRG": {
        if (!act) return need("DB-BRG", dashed(txt), "expected dashes (no active waypoint)");
        const b = toMagnetic(courseTrue(sc.here, act), sc.magVar);
        return need("DB-BRG", dg && degreesMatch(dg.value, b) && dg.padded, `expected ${String(shownDegrees(b)).padStart(3, "0")}° to ${act.id}`);
      }
      case "DIS": {
        if (!act) return need("DB-DIS", dashed(txt), "expected dashes (no active waypoint)");
        const d = distanceNm(sc.here, act);
        return need("DB-DIS", numOk(q, [d * (1 - MODEL.distRel), d * (1 + MODEL.distRel) + 0.01]), `expected ${d.toFixed(2)} nm to ${act.id}`);
      }
      case "FOB": return need("DB-FOB", numOk(q, [sc.fob - 0.05, sc.fob + 0.05]), `expected ${sc.fob.toFixed(2)} gal`);
      case "END": {
        if (sc.ff < 0.05) return need("DB-END", dashed(txt), "expected dashes (zero fuel flow)");
        const e = [(sc.fob - 0.05) / (sc.ff + 0.05), (sc.fob + 0.05) / Math.max(sc.ff - 0.05, 0.01)];
        if (e[0] >= 100 && dashed(txt)) return;
        return need("DB-END", durationCheck(txt, e, "endur", profile).ok, `expected ${hm(sc.fob / sc.ff)}`);
      }
      case "DTK": {
        if (sc.hostDtk === undefined) return need("DB-HOST", dashed(txt), "expected dashes (no host dtk)");
        return need("DB-HOST", dg && degreesMatch(dg.value, sc.hostDtk) && dg.padded, `expected ${String(shownDegrees(sc.hostDtk)).padStart(3, "0")}°`);
      }
      case "TKE": {
        if (sc.hostDtk === undefined || sc.invalid) return need("DB-TKE", dashed(txt), "expected dashes (no desired track)");
        const e = Math.abs(((sc.track - sc.hostDtk) % 360 + 540) % 360 - 180);
        const m = /^(\d{1,3})°\s*([LR])?$/.exec(txt) ?? /^([LR])?\s*(\d{1,3})°$/.exec(txt);
        const val = m ? +(m[1].match(/\d/) ? m[1] : m[2]) : NaN;
        return need("DB-TKE", Math.abs(val - e) <= 0.5 + MODEL.courseDeg, `expected ${Math.round(e)}°`);
      }
      case "ETE": {
        if (sc.hostEte === undefined) return need("DB-HOST", dashed(txt), "expected dashes (no host ete)");
        const h = sc.hostEte / 3600;
        return need("DB-HOST", durationCheck(txt, [h, h], "ete", profile).ok, `expected ${sc.hostEte} s`);
      }
      case "ETA": {
        if (sc.hostEte === undefined) return need("DB-HOST", dashed(txt), "expected dashes (no host ete)");
        const t = timeOfDay(txt), c = nowMinutes(sc) + sc.hostEte / 60;
        // observe.mjs drops an unpositioned AM/PM tspan (NXi), so a 12 hour time read without it matches modulo 12 h.
        const off = t ? dayDiff(t.minutes, c) : NaN, noSuffix12 = t && !t.suffix && /12/.test(sc.clock?.format ?? "");
        return need("DB-HOST", t && (Math.abs(off) <= 1.6 || (noSuffix12 && Math.abs(Math.abs(off) - 720) <= 1.6)), `expected ${hm((c % 1440) / 60)} (now + ${sc.hostEte} s)`);
      }
      default: return undefined;
    }
  });
}

// ---- System Setup ----
function checkSetup(texts, sc, page, profile, R) {
  const { body } = layout(texts);
  const T = k => field(body, k)?.text ?? "";
  // Date and time in the format shown.
  const fmt = T("format"), off = T("offset");
  const offMin = (m => m ? (m[1] === "-" ? -1 : 1) * (+m[2] * 60 + +m[3]) : null)(/^([+-])?(\d{1,2}):(\d{2})$/.exec(off));
  const local = !/UTC/i.test(fmt);
  R.check("SS-FORMAT", /^(LOCAL 12HR|LOCAL 24HR|UTC)$/i.test(fmt), `${page}: TIME FORMAT ${fmt || "missing"}`);
  if (local) R.check("SS-FORMAT", offMin !== null, `${page}: TIME OFFSET ${off || "missing"} is not ±HH:MM`);
  const now = Date.now(), base = local ? offMin ?? 0 : 0;
  const t = timeOfDay(T("time"));
  const exp = ((now / 60000 + base) % 1440 + 1440) % 1440;
  if (R.check("SS-TIME", t && t.seconds && Math.abs(dayDiff(t.minutes, exp)) <= 2.5 / 60, `${page}: TIME ${T("time")}, expected ${hm(exp / 60)}:${String(Math.floor((exp * 60) % 60)).padStart(2, "0")} (${fmt}, offset ${base} min)`))
    R.check("SS-FORMAT", todFormOk(t, { clock: { format: fmt } }), `${page}: TIME ${T("time")} is not in the ${fmt} format`);
  const dates = [dateText(new Date(now + base * 60000)), dateText(new Date(now))];
  R.check("SS-TIME", dates.includes(up(T("date"))), `${page}: DATE ${T("date")}, expected ${dates[0]}`);
  // Magnetic variation.
  const mv = T("magvar"), mvm = /^(\d{1,2})°\s*([EW])$/i.exec(mv);
  const want = `${Math.round(Math.abs(sc.magVar))}°${sc.magVar < 0 ? "W" : "E"}`;
  if (!label(body, "magvar")) R.fail("SS-MAGVAR", `${page}: no MAG VAR shown (expected ${want})`, "missing");
  else R.check("SS-MAGVAR", mvm && Math.abs(+mvm[1] - Math.abs(sc.magVar)) <= 0.5 && (Math.round(Math.abs(sc.magVar)) === 0 || up(mvm[2]) === (sc.magVar < 0 ? "W" : "E")), `${page}: MAG VAR ${mv}, expected ${want}`);
  // Default units.
  const all = body.map(t => up(t.text)).join(" | ");
  for (const u of ["MAGNETIC", "NAUTICAL", "FEET", "CELSIUS", "GALLONS"]) R.check("SS-UNITS", all.includes(u), `${page}: display units do not show ${u}`);
  // GPS CDI and nearest airport defaults (unless the case changes them).
  const sel = up(T("cdiSel")), sys = up(T("cdiSys"));
  const cdiNm = s => { const m = /^(\d(?:\.\d+)?)\s*NM$/.exec(s); return m ? +m[1] : null; };
  if (page !== "GpsCdi") R.check("SS-CDI", sel === "AUTO", `${page}: GPS CDI SELECTED ${sel}, expected AUTO (default)`);
  else {
    const wantSel = sc.cdi === "AUTO" ? null : +sc.cdi;
    R.check("SS-CDI", wantSel === null ? sel === "AUTO" : cdiNm(sel) === wantSel, `${page}: GPS CDI SELECTED ${sel}, expected ${sc.cdi}`, "selected");
    const s = cdiNm(sys);
    R.check("SS-CDI", s !== null && [2, 1, 0.3].includes(s) && (wantSel === null || s <= wantSel + 1e-9), `${page}: SYSTEM CDI ${sys || "missing"}, expected ${wantSel === null ? "2.0, 1.0 or 0.3 NM" : `at most ${sc.cdi} NM`}`, "system");
  }
  if (page !== "NearestCriteria") {
    R.check("SS-NRST", /^HARD\/SOFT$/.test(up(T("surface"))), `${page}: RNWY SURFACE ${T("surface")}, expected HARD/SOFT (default)`);
    R.check("SS-NRST", /^0\s*FT$/.test(up(T("minLen"))), `${page}: MIN LENGTH ${T("minLen")}, expected 0FT (default)`);
  }
}

// ---- GPS Status ----
function checkGps(texts, sc, page, profile, R, step) {
  const { body } = layout(texts);
  const T = k => field(body, k)?.text ?? "";
  const sol = up(T("solution"));
  const valid = !sc.invalid;
  R.check("GPS-SOL", /^(ACQUIRING|2D NAV|2D DIFF NAV|3D NAV|3D DIFF NAV)$/.test(sol) && (!valid || sol !== "ACQUIRING"), `${page}: solution ${sol || "missing"}`);
  const pos = body.map(t => latlon(t.text)).filter(Boolean);
  if (valid) {
    const ok = (axis, want) => pos.some(p => p.axis === axis && Math.abs(p.value - want) <= 0.0051 / 60 + 1e-9);
    R.check("GPS-POS", ok("lat", sc.here.lat) && ok("lon", sc.here.lon), `${page}: position ${pos.map(p => p.value.toFixed(5))}, expected ${sc.here.lat}, ${sc.here.lon}`);
    const alt = quantity(T("altitude")), gs = quantity(field(body, "gs")?.text ?? ""), trk = degrees(T("trk"));
    R.check("GPS-DATA", alt && Math.abs(alt.value - sc.alt) <= 1, `${page}: altitude ${T("altitude")}, expected ${sc.alt}FT`);
    R.check("GPS-DATA", numOk(gs, [sc.gs, sc.gs]), `${page}: GS ${field(body, "gs")?.text}, expected ${sc.gs}`);
    R.check("GPS-DATA", trk && degreesMatch(trk.value, sc.track) && trk.padded, `${page}: track ${T("trk")}, expected ${String(shownDegrees(sc.track)).padStart(3, "0")}°`);
  } else R.check("AUX-NAN", !pos.length, `${page}: with no valid position the page shows ${pos.map(p => p.value)}`, "invalid-input");
  // UTC time: the TIME row nearest the position.
  const times = body.filter(t => up(t.text) === "TIME").map(l => rowRight(body, l)[0]?.text ?? "").map(s => ({ s, t: timeOfDay(s) })).filter(x => x.t && x.t.seconds);
  const utc = ((Date.now() / 60000) % 1440 + 1440) % 1440;
  R.check("GPS-TIME", times.some(x => Math.abs(dayDiff(x.t.minutes, utc)) <= 2.5 / 60 && (x.t.suffix === "UTC" || x.t.suffix === "")), `${page}: GPS time ${times.map(x => x.s)}, expected ${hm(utc / 60)} UTC`);
  // Receiver selection.
  const rcvr = step?.rcvr ?? 1;
  R.check("GPS-RCVR", body.some(t => new RegExp(`^(GPS ?${rcvr}( POSITION)?)$`, "i").test(t.text)) && !body.some(t => new RegExp(`^(GPS ?${3 - rcvr}( POSITION)?)$`, "i").test(t.text) && t.cy < 400), `${page}: GPS${rcvr} is not the receiver shown`);
  // Accuracy figures and satellites.
  for (const k of ["EPU", "HDOP", "DOP", "HFOM", "VFOM"]) {
    const l = body.find(t => up(t.text) === k);
    if (!l) continue;
    const v = rowRight(body, l)[0]?.text ?? "";
    R.check("GPS-ACC", /\d/.test(v), `${page}: ${k} ${v || "missing"}`, k);
  }
  R.check("GPS-SAT", body.filter(t => /^\d{2,3}$/.test(t.text) && (+t.text <= 32 || (+t.text >= 120 && +t.text <= 138))).length >= 4 && !body.some(t => /^NO DATA$/i.test(t.text)), `${page}: no satellite sky view or signal bars`);
}

// ---- System Status ----
const LRU = /^(G[A-Z]{2}\s?\d|[MP]FD\s?\d|COM\s?\d|GPS\s?\d)$/i;
function checkStatus(texts, sc, page, profile, R, step) {
  const { body } = layout(texts);
  const lrus = body.filter(t => LRU.test(t.text));
  R.check("SY-LRU", lrus.length >= 6, `${page}: ${lrus.length} LRUs listed`);
  const shapes = texts.shapes ?? [];
  for (const l of lrus) {
    const level = t => Math.abs(t.cy - l.cy) <= l.h * 0.6 && t.x > l.x + l.w;
    const tick = body.find(t => level(t) && /^[✓✔√]$/.test(t.text) && colorName(t.color) === "green") || shapes.find(s => level(s) && s.legible && s.w > l.h * 0.25 && s.w < l.h * 2.5 && [s.stroke, s.fill].some(c => colorName(c) === "green"));
    R.check("SY-LRU", !!tick, `${page}: ${l.text} has no green check mark`);
    R.check("SY-VER", rowRight(body, l).some(t => /^\d+\.\d+/.test(t.text)), `${page}: ${l.text} shows no software version`);
  }
  const keyRow = texts.find(t => /^ANN TEST$/i.test(t.text)) ?? texts.find(t => /^[MP]FD1 DB$/i.test(t.text));
  const keys = keyRow ? row(texts, keyRow).map(t => up(t.text)) : [];
  R.check("SY-KEYS", keys.includes("LRU") && keys.includes("ARFRM"), `${page}: softkeys ${keys.filter(k => k.length < 10)} lack LRU and ARFRM`);
  const db = step?.db ?? "MFD1";
  R.check("SY-DB", keys.includes(`${db} DB`), `${page}: the database softkey does not read ${db} DB`, "softkey");
  R.check("SY-DB", body.some(t => up(t.text) === `${db} DATABASE`), `${page}: the database box is not titled ${db} DATABASE`, "softkey");
  for (const k of ["BASEMAP", "NAVIGATION", "OBSTACLE", "TERRAIN"]) {
    const l = body.find(t => up(t.text) === k);
    if (l) R.check("SY-DB", /\d/.test(rowRight(body, l)[0]?.text ?? ""), `${page}: ${k} database shows ${rowRight(body, l)[0]?.text ?? "nothing"}`, "info");
  }
}

// ---- Utility ----
function checkUtility(texts, sc, page, profile, R, step = {}) {
  const { body } = layout(texts);
  const rowOf = k => { const l = label(body, k); return l ? rowRight(body, l).map(t => t.text) : []; };
  const hms = s => { const m = /^(\d{2}):(\d{2}):(\d{2})$/.exec(s ?? ""); return m ? +m[1] * 3600 + +m[2] * 60 + +m[3] : null; };
  // Generic timer: direction, state word (anywhere in the timers box), time.
  const gen = rowOf("generic"), genTime = gen.map(hms).find(v => v !== null);
  const words = body.map(t => up(t.text)).filter(s => /^(START\?|STOP\?|RESET\?)$/.test(s));
  if (step.timerWord) R.check("UT-GENERIC", words.includes(step.timerWord), `${page}: after ${step.what}, the timer field reads ${words}, expected ${step.timerWord}`, "word");
  if (step.timerDir) R.check("UT-GENERIC", gen.map(up).includes(step.timerDir), `${page}: timer direction ${gen}, expected ${step.timerDir}`, "dir");
  if (step.timer) {
    const [lo, hi] = step.timer;
    R.check("UT-GENERIC", genTime !== null && genTime >= lo - 1 && genTime <= hi + 1, `${page}: after ${step.what}, generic timer ${gen.find(s => hms(s) !== null) ?? "missing"}, expected ${lo}..${hi} s`, "time");
  }
  // Flight timer from power-up.
  const fl = rowOf("flight"), flT = fl.map(hms).find(v => v !== null);
  if (step.flight) R.check("UT-FLIGHT", flT !== null && flT >= step.flight[0] - 1 && flT <= step.flight[1] + 1, `${page}: flight timer ${fl}, expected ${step.flight[0].toFixed(1)}..${step.flight[1].toFixed(1)} s`);
  R.check("UT-FLIGHT", fl.map(up).includes("PWR-ON"), `${page}: flight timer criterion ${fl}, expected PWR-ON`);
  // Departure time: the power-up (or reset) time of day.
  const dep = rowOf("depart"), depT = dep.map(timeOfDay).find(Boolean);
  if (step.depart) {
    const c = ((step.depart / 60000 + baseOffset(sc)) % 1440 + 1440) % 1440;
    if (R.check("UT-DEPART", depT && Math.abs(dayDiff(depT.minutes, c)) <= 1.05, `${page}: departure time ${dep}, expected ${hm(c / 60)}`) && depT) {
      R.check("UT-DEPART", todFormOk(depT, sc), `${page}: departure time ${dep} is not in the ${sc.clock?.format} format`);
      R.form("UT-DEPART", !depT.seconds, !!depT.seconds, `${page}: departure time ${dep} shows seconds (hours:minutes in Figures 1-31 and 1-16)`, "seconds");
    }
  }
  // Trip statistics.
  const q = k => quantity(rowOf(k)[0] ?? "");
  if (step.odom) for (const k of ["odom", "trip"]) {
    const v = q(k);
    R.check("UT-TRIP", numOk(v, step.odom), `${page}: ${ALIASES[k][0]} ${rowOf(k)[0]}, expected ${fmtBand(step.odom)} nm`, k);
  }
  if (step.avg) R.check("UT-TRIP", numOk(q("avg"), step.avg), `${page}: trip average GS ${rowOf("avg")[0]}, expected ${fmtBand(step.avg)}`, "avg");
  if (step.max) R.check("UT-TRIP", numOk(q("max"), step.max), `${page}: maximum GS ${rowOf("max")[0]}, expected ${fmtBand(step.max)}`, "max");
}

// ---- Nearest airport criteria (checked on NRST - NEAREST AIRPORTS after setting them) ----
const HARD = /ASPH|CONC/, SOFT = /TURF|GRAV|DIRT|GRASS/;
export function surfaceOk(surface, rw) {
  const s = up(surface);
  if (s === "ANY") return true;
  if (s === "HARD ONLY") return HARD.test(rw);
  if (s === "HARD/SOFT") return HARD.test(rw) || SOFT.test(rw);
  if (s === "WATER") return /WATER/.test(rw);
  return true;
}
function checkNearest(texts, sc, page, profile, R) {
  const crit = sc.criteria;
  if (!crit) return R.fail("SS-NRST", `${page}: the criteria were not read from System Setup`);
  R.check("SS-NRST", crit.surface === up(sc.surface), `${page}: RNWY SURFACE could be set to ${crit.surface}, not ${sc.surface}`, "surface option");
  const ok = a => a.runways.some(rw => rw.length >= crit.minLen && surfaceOk(crit.surface, rw.surface));
  const want = sc.airports.map(a => ({ ...a, dist: distanceNm(sc.here, a) })).filter(a => a.dist <= 200).sort((a, b) => a.dist - b.dist);
  const shown = texts.filter(t => sc.airports.some(a => a.id === t.text));
  for (const s of shown) {
    const a = sc.airports.find(x => x.id === s.text);
    R.check("SS-NRST", ok(a), `${page}: ${a.id} (${a.runways[0].length} ft ${a.runways[0].surface}) is listed with criteria ${crit.surface}, ${crit.minLen} ft`);
  }
  const first = want.find(ok);
  if (first) R.check("SS-NRST", shown.some(s => s.text === first.id), `${page}: the nearest qualifying airport ${first.id} is not listed (criteria ${crit.surface}, ${crit.minLen} ft)`);
}

// ---- Entry point ----
export function check(texts, sc, page, profile, R, selected = 0, d, step) {
  const nan = texts.filter(t => NAN.test(t.text)).map(t => t.text);
  if (nan.length) R.fail("AUX-NAN", `${page}: shows ${nan.join(", ")}`, nanField(sc));
  if (page === "NearestCriteria") return checkNearest(texts, sc, page, profile, R);
  if (page !== "Utility") checkBar(texts, sc, page, profile, R);
  if (page === "TripPlanning" || page === "TripPlanningManual") return checkTrip(texts, sc, page, profile, R, step);
  if (page === "DataBar" || page === "SystemSetup" || page === "GpsCdi") return checkSetup(texts, sc, page, profile, R);
  if (page === "GPSStatus") return checkGps(texts, sc, page, profile, R, step);
  if (page === "SystemStatus") return checkStatus(texts, sc, page, profile, R, step);
  if (page === "Utility") return checkUtility(texts, sc, page, profile, R, step);
}

// ---- Control behavior ----
// Trip Planning: the cursor on LEG, the small knob through the legs and back to REM. Manual mode: the pilot's
// inputs, then AUTO again. GPS Status: the receiver softkeys. System Status: the database softkey. Data bar: a new
// aircraft state (no stale values).
export const SOFTKEYS = { AUTO: 5, MANUAL: 6, GPS1: 5, GPS2: 6, DB: 8 };
export function walk(sc, seed, profile, page) {
  const steps = [];
  const K = (control, value = 1) => ({ control, value });
  if (page === "TripPlanning" && sc.activeLeg >= 0 && sc.wpts.length >= 2) {
    const n = sc.wpts.length;
    // Cursor on LEG, then each leg in turn; one click past the last leg stays there, and the knob returns to REM.
    steps.push({ inputs: [K("FMS_CRSR"), K("FMS_INNER")], leg: 1, what: "cursor on, small knob 1 click" });
    for (let k = 2; k < n; k++) steps.push({ inputs: [K("FMS_INNER")], leg: k, what: `small knob ${k} clicks` });
    steps.push({ inputs: [K("FMS_INNER"), ...Array(n).fill(K("FMS_INNER", -1))], leg: "REM", what: "small knob past the last leg and back to REM" });
  }
  if (page === "TripPlanningManual") {
    const manual = { ...sc, manualMode: true };
    steps.push({ inputs: [K("SOFTKEY", SOFTKEYS.MANUAL), K("FMS_CRSR")], manual: true, scenario: manual, what: "MANUAL softkey" });
    for (const m of sc.manual) steps.push({ inputs: [...Array(m.outer).fill(K("FMS_OUTER")), ...Array(Math.abs(m.inner)).fill(K("FMS_INNER", Math.sign(m.inner)))], manual: true, scenario: manual, what: `large knob ${m.outer}, small knob ${m.inner}` });
    steps.push({ inputs: [K("FMS_CRSR"), K("SOFTKEY", SOFTKEYS.AUTO)], auto: true, what: "AUTO softkey" });
  }
  if (page === "GPSStatus") steps.push({ inputs: [K("SOFTKEY", SOFTKEYS.GPS2)], rcvr: 2, what: "GPS2 softkey" }, { inputs: [K("SOFTKEY", SOFTKEYS.GPS1)], rcvr: 1, what: "GPS1 softkey" });
  if (page === "SystemStatus") steps.push({ inputs: [K("SOFTKEY", SOFTKEYS.DB)], db: "PFD1", what: "database softkey" });
  if (page === "DataBar") {
    const r = rng(seed + 1);
    const moved = { ...sc, here: offset(sc.here, r.between(5, 80), r.between(0, 360)), gs: +r.between(60, 200).toFixed(1), ff: +r.between(4, 14).toFixed(2), fuelLeft: 11.3, fuelRight: 9.2, fob: 20.5, track: +r.between(0, 360).toFixed(1) };
    const act = moved.activeLeg >= 0 ? moved.wpts[moved.activeLeg] : null;
    if (act && moved.host && moved.gs >= 0.5) moved.hostEte = Math.round(distanceNm(moved.here, act) / moved.gs * 3600);
    const set = { lat: moved.here.lat, lon: moved.here.lon, groundspeed: moved.gs, track: moved.track, engine: { ...state(moved).engine } };
    if (moved.hostEte !== undefined && !moved.hostNaN) set.ete = moved.hostEte;
    steps.push({ set, scenario: moved, what: "a new aircraft state" });
  }
  return steps;
}

