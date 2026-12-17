// Builds the findings ledger (ledger.json, LEDGER.md) from the semantic contracts' FINDINGS and assertions, with the
// classification and correction decided per finding in DECISIONS below. Rerun after a contract's findings change:
//   node verification/findings/build-ledger.mjs
import { writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const CONTRACTS = ["nrst", "wpt", "aux-pages", "fpl", "pfd", "pfd-nrst", "pfd-tmr", "pfd-brg", "radios", "eis", "map", "afcs"];
const CLASSES = { 1: "Confirmed defect", 2: "Probable defect, more evidence needed", 3: "Missing portion of a supported feature", 4: "Unimplemented feature", 5: "Aircraft configuration difference", 6: "Documentation ambiguity", 7: "Intentional documented approximation" };
// [classification, consequence, evidence strength, correction]
const D = (c, consequence, evidence, correction) => ({ classification: c, consequence, evidence, correction });
const DECISIONS = {
  "SEM-F1": D(1, "Bearings read differently from the unit (25° for 025°); a misread is unlikely but the format departs from the figure", "strong: Figures 5-37, 5-40, 5-44", "Pad whole-degree bearings to three digits on the Classic NRST, WPT and PFD Nearest Airports displays"),
  "WPT-F8": D(1, "As SEM-F1, on the WPT pages", "strong: Figures 5-37, 5-40", "Same correction as SEM-F1"),
  "SEM-F2": D(1, "An empty intersection list gives no indication that none is in range", "strong: Nav III p.175", "Show the guide's no-intersections text when none is within 200 nm"),
  "SEM-F3": D(3, "City missing from the airport information box", "strong: Figure 5-37", "Draw the airport's city under its name (data field `city` exists)"),
  "SEM-F4": D(3, "City missing from VOR and NDB information", "strong: Figures 5-42, 5-44", "Draw the navaid's city (field `city`)"),
  "SEM-F5": D(3, "NXi VOR and NDB information has no facility name", "strong: NXi equivalents of Figures 5-42, 5-44", "Draw the facility name on the NXi pages"),
  "SEM-F10": D(2, "NXi runway arrows suggest more runways that do not exist", "moderate: requirement read from Figure 5-37", "Draw each arrow only when that side has runways"),
  "SEM-F6": D(6, "The reference VOR bearing direction (radial from the VOR, or bearing to it) is unclear in the guide", "weak: one figure label", "None until a second source settles the direction"),
  "SEM-F7": D(3, "Classic nearest user waypoints page omits the comment", "strong: Figure 5-46", "Draw the comment (the point's name)"),
  "SEM-F8": D(3, "Region missing after the city", "strong: Figure 5-44", "Draw city and region (`region`)"),
  "SEM-F9": D(3, "Classic VOR information omits class and magnetic variation", "strong: Figure 5-44", "Draw class (LOW ALTITUDE, HIGH ALTITUDE, TERMINAL) and the station's variation"),
  "WPT-F1": D(1, "The airport page opens on the wrong airport with a plan loaded", "strong: Nav III p.167", "Open on the plan's destination when a plan is loaded"),
  "WPT-F2": D(3, "NXi airport usage type missing", "strong: NXi Figure 5-26", "Draw the usage type (`use`)"),
  "WPT-F3": D(3, "NXi airport region missing", "strong: NXi Figure 5-26", "Draw the region"),
  "WPT-F4": D(3, "NXi fuel available missing", "strong: NXi Figure 5-26", "Draw fuel available (`fuel`)"),
  "WPT-F5": D(2, "Surface shown as published (ASPHALT) rather than the guide's category", "moderate: Figure 5-33 and p.168 list categories", "Map published surfaces to the guide's categories"),
  "WPT-F13": D(1, "Gravel, dirt and water shown as turf", "strong: NXi p.147", "Map gravel, dirt and water to their own categories"),
  "WPT-F14": D(1, "A water runway shows no surface", "strong: NXi p.147", "Show WATER"),
  "WPT-F6": D(1, "VOR class shown as a code", "strong: Nav III p.178", "Spell the class out, as the NXi NRST page does"),
  "WPT-F7": D(1, "NDB frequency without its decimal", "strong: Figure 5-41", "Format NDB frequencies to one decimal"),
  "WPT-F9": D(1, "The user waypoint list shows distances where the guide lists comments", "strong: Figure 5-45", "List each waypoint's comment"),
  "WPT-F10": D(3, "No count of user waypoints used", "strong: Figure 5-45", "Show USED WPTS n / 1000"),
  "WPT-F11": D(3, "Classic user waypoint page lacks the COMMENT box", "strong: Figure 5-45", "Add the COMMENT box"),
  "WPT-F12": D(1, "Box label differs from the guide", "strong: Figure 5-45", "Label it REFERENCE WAYPOINTS"),
  "SEM-AUX-F1": D(1, "Trip planning for a later leg understates distance and time to its end", "strong: Nav III p.250, Figure 5-105", "Measure a later leg from P.POS along the plan to its end"),
  "SEM-AUX-F2": D(1, "A flown leg shows statistics instead of dashes", "strong: Nav III p.250", "Dash a flown leg's statistics"),
  "SEM-AUX-F3": D(1, "Distance format above 99.9 nm differs", "strong: Nav III p.251", "Whole units above 99.9 nm"),
  "SEM-AUX-F4": D(1, "ETE format differs (1:43 for 01:43)", "strong: Figure 5-104", "Two-digit hours"),
  "SEM-AUX-F5": D(1, "NXi ETE format differs (1:43 for 1+43)", "strong: NXi Figure 5-82", "H+MM for an hour or more"),
  "SEM-AUX-F6": D(7, "ESA always dashed", "README documents ESA grey (no terrain data)", "None (no data source)"),
  "SEM-AUX-F7": D(2, "Automatic mode dashes CAS where the guide falls back to GPS ground speed", "moderate: Nav III p.251", "Use ground speed as the guide's secondary source"),
  "SEM-AUX-F8": D(3, "No page mode readout", "strong: Figure 5-104", "Show PAGE MODE"),
  "SEM-AUX-F9": D(3, "No flight plan number", "strong: Figure 5-104", "Show FPL 00 for the active plan"),
  "SEM-AUX-F13": D(2, "Indicated altitude rounded to 100 ft", "moderate: Figure 5-104 shows 11999FT", "Show the altitude to the foot"),
  "SEM-AUX-F14": D(3, "Classic System Setup lacks the MAG VAR row", "strong: Figure 1-29", "Add MAG VAR"),
  "SEM-AUX-F15": D(7, "SYSTEM CDI dashed", "README documents it grey", "None"),
  "SEM-AUX-F16": D(7, "GPS accuracy figures dashed", "README: no satellite data", "None (no data source)"),
  "SEM-AUX-F17": D(7, "No sky view or signal bars", "README: no satellite data", "None (no data source)"),
  "SEM-AUX-F18": D(3, "NXi GPS Status shows no solution", "strong: NXi pp.17-18", "Show the solution state the host's GPS validity implies"),
  "SEM-AUX-F19": D(7, "No LRU software versions", "no data source", "None"),
  "SEM-AUX-F20": D(7, "Database information dashed", "no data source (cycle known to the host only)", "None, or the host's cycle when supplied"),
  "SEM-AUX-F21": D(4, "No LRU or ARFRM softkeys", "Nav III pp.40-41", "Not planned"),
  "SEM-AUX-F22": D(1, "Invalid position, speed, altitude or track print NaN and break SVG geometry: plausible-looking garbage and console errors", "strong: invariant, browser errors", "Input validity policy: invalid values dashed or flagged, never drawn"),
  "SEM-AUX-F23": D(1, "A host dtk or ete that is not a number prints NaN", "strong", "Same policy as SEM-AUX-F22"),
  "SEM-AUX-F24": D(1, "Classic Utility resets unreachable: MENU opens nothing (README says it works)", "strong: Nav III p.43, README", "Open the Utility page menu"),
  "SEM-AUX-F25": D(1, "Departure time shows seconds", "strong: Figure 1-31", "Hours and minutes"),
  "SEM-AUX-F26": D(1, "Endurance over 100 h cut short (285:4)", "strong", "Dash or widen the field"),
  "SEM-AUX-F10": D(1, "NXi fuel unit GL for GAL", "strong: NXi Figure 5-82", "GAL"),
  "FPL-F1": D(1, "Active waypoint DIS shows the leg length, not the distance from the aircraft: the pilot misreads distance to go", "strong: Figures 5-56, 5-86", "Active waypoint DIS from the aircraft (Classic MFD and PFD)"),
  "FPL-F2": D(1, "As FPL-F1 on the NXi PFD", "strong: Figures 5-56, 5-86", "Same as FPL-F1"),
  "FPL-F3": D(1, "Flown legs show values instead of dashes", "strong: Figures 5-56, 5-86", "Dash From and earlier rows (Classic MFD)"),
  "FPL-F4": D(1, "Constraint type shown as 3600+ instead of the guide's bar", "strong: Figure 5-93, pp.232-233", "Bar under (at or above) or over (at or below) the altitude"),
  "FPL-F5": D(1, "NXi distances without the NM unit", "strong: NXi Figure 5-66", "Append NM"),
  "FPL-F6": D(1, "Distances of 100 nm and over keep a decimal", "strong: Figures 5-86, 5-88", "Whole numbers from 100 nm"),
  "FPL-F7": D(3, "Fix roles (iaf, faf, map, mahp) missing on the MFD", "strong: Figures 5-88, 5-93", "Show the role after the identifier"),
  "FPL-F8": D(3, "Classic MFD lacks the Enroute header", "strong: Figure 5-56", "Add the Enroute header after a departure"),
  "FPL-F9": D(3, "PFD window lacks procedure headers", "strong: p.194", "Add headers in the PFD window"),
  "FPL-F10": D(3, "PFD window lacks the Enroute header", "strong: Figure 5-57", "Add the Enroute header"),
  "FPL-F11": D(1, "A hold defined by distance does not show its distance", "strong: NXi Figure 5-70", "Show the hold distance in DIS"),
  "FPL-F12": D(1, "After Direct-To the DTK stays on the plan leg's course: the pilot reads a course that is not flown", "strong: p.192; NXi p.175", "Show the direct course from the aircraft"),
  "FPL-F13": D(1, "After Direct-To the Classic keeps the leg length as DIS", "strong: p.192", "Distance from the aircraft"),
  "FPL-F14": D(3, "Classic MFD has no VIEW softkey: no wide view", "strong: p.224", "Add VIEW (wide)"),
  "FPL-F15": D(3, "Classic MFD has no CUM view", "strong: p.224", "Add VIEW (CUM)"),
  "FPL-F16": D(1, "NXi ETA format 3:20pm instead of 15:02LCL", "strong: Figure 5-87", "hh:mmLCL"),
  "FPL-F17": D(1, "The MFD list does not keep From, To and Next in view", "strong: p.225; NXi p.205", "Scroll the list to keep the active leg in view"),
  "FPL-F18": D(1, "With a header between From and To, the Classic bracket starts at the header", "strong: Figures 5-56, 5-88", "Bracket from From to To"),
  "FPL-F19": D(1, "NXi PFD shows only an arrowhead, no bracket", "strong: NXi Figure 5-48", "Draw the bracket"),
  "FPL-F20": D(3, "NXi omits the ALT field on departure legs", "strong: NXi Figure 5-70", "Show departure leg altitudes"),
  "FPL-F21": D(1, "The PFD window does not scroll when the active leg advances", "strong: p.225", "Keep the active leg in view"),
  "SEM-R2": D(1, "NXi NAV standby outside the tuning box is white: the tuned radio is harder to tell", "strong: NXi p.101", "Gray for the untuned NAV standby"),
  "SEM-R1": D(2, "A failed radio's frequencies stay readable under the red X: a pilot may read invalid data", "moderate: Nav III Figure 1-13 shows crossed fields without values; requirement-level", "Blank a failed radio's frequencies, as the NXi does"),
  "SEM-E1": D(1, "Classic RPM needle reads up to 200 rpm high against its own arc", "strong: Nav III Figure 3-5", "Scale the needle to the arc's end labels"),
  "SEM-E2": D(1, "OIL PSI in whole psi", "strong: Nav III Figure 3-10, NXi Figure 3-3 (72.6)", "One decimal"),
  "SEM-E3": D(1, "Classic ENG HRS without leading zeros", "strong: Nav III Figure 3-10 (0000.3)", "Four digits before the point"),
  "SEM-E4": D(3, "NXi engine strip has no ENG HRS", "strong: NXi Figure 3-3", "Show ENG HRS"),
  "SEM-E5": D(3, "NXi engine strip has no VAC gauge", "strong: NXi Figure 3-3", "Draw the VAC gauge"),
  "SEM-E6": D(3, "NXi Engine System page lacks the RPM dial and fuel gauge", "strong: NXi Figure 3-3", "Draw both"),
  "SEM-E7": D(1, "Classic readouts stay white in a caution or warning band", "strong: Nav III p.81", "Color readouts by band"),
  "SEM-E8": D(1, "NXi normal-range readouts green", "strong: NXi Figure 3-3 (white)", "White in the normal range"),
  "SEM-E9": D(1, "NXi readout past its gauge's end turns white", "strong: POH Figure 2-3 (past the red line)", "Keep the warning color past the end"),
  "SEM-E10": D(1, "NXi readout colors follow strip bands that differ from the POH", "strong: POH Figure 2-3", "Bands per the POH (with SEM-E21, SEM-E22)"),
  "SEM-E11": D(1, "NXi egt maps to 1100 to 1600 on a 1100 to 1700 dial", "requirement: README egt definition", "Map 0 to 1 onto the whole dial"),
  "SEM-E12": D(1, "As SEM-E11, the needle", "requirement: README egt definition", "As SEM-E11"),
  "SEM-E13": D(1, "Classic LEAN EGT and CHT readouts cyan", "strong: Nav III Figure 3-8, p.89", "White, cylinder number light blue"),
  "SEM-E14": D(3, "Classic LEAN CHT graph without cylinder numbers", "strong: Nav III Figure 3-8", "Number the CHT graph"),
  "SEM-E15": D(2, "Classic RPM arc bands differ from the 172S POH", "medium: NXi POH Figure 2-3; the Nav III POH is not at hand", "Check against the Nav III POH, then mark per it"),
  "SEM-E16": D(2, "Classic oil temperature scale and bands differ from the 172S POH", "medium: as SEM-E15", "As SEM-E15"),
  "SEM-E17": D(2, "Classic oil pressure scale and bands differ from the 172S POH", "medium: as SEM-E15", "As SEM-E15"),
  "SEM-E18": D(2, "Classic fuel bands differ from the 172S POH", "medium: as SEM-E15", "As SEM-E15"),
  "SEM-E19": D(6, "Classic fuel flow green to about 11.3 gph where the POH marks 0 to 12; the Nav III figure draws about 11", "weak: figure and POH differ", "None until the Nav III POH settles it"),
  "SEM-E20": D(1, "NXi RPM dial ends at 2700, no 2700 to 3000 red arc", "strong: POH Figure 2-3, NXi Figure 3-3 (0 to 3000)", "Dial to 3000 with the red arc"),
  "SEM-E21": D(1, "NXi oil pressure amber arcs and no upper red arc", "strong: POH Figure 2-3", "Bands per the POH"),
  "SEM-E22": D(1, "NXi fuel red 0 to 2, amber 2 to 5, green to 26", "strong: POH Figure 2-3", "Red line at 0, yellow 0 to 5, green 5 to 24"),
  "SEM-E23": D(7, "No red X over an engine instrument with invalid data", "strong: Nav III p.81; README Not ported lists the engine invalid flags", "Port the invalid flags (owner decision)"),
  "SEM-E24": D(7, "An invalid value parks a pointer at a scale end", "strong: as SEM-E23", "Remove the pointer with the invalid flag"),
  "SEM-E25": D(1, "Infinity and NaN printed in engine readouts", "strong: input validity policy, Nav III p.81", "Dash or flag non-finite values"),
  "SEM-E26": D(1, "Classic LEAN opens on cylinder 1, not the hottest", "strong: Nav III pp.88-89", "Select the hottest cylinder by default"),
  "SEM-E27": D(3, "NXi reversionary fuel columns have no pointers", "strong: NXi p.89 (identical to the MFD)", "Draw the pointers"),
  "SEM-E28": D(1, "NXi NaN engine values written into SVG attributes", "strong: console errors in Chromium and WebKit", "Guard non-finite values (input validity policy)"),
  "MAP-F1": D(1, "Classic map shows twice the selected range top to bottom", "strong: Nav III pp.137, 142 (range is the top-to-bottom distance)", "Scale the map so the range spans top to bottom"),
  "MAP-F2": D(1, "Track up annunciated TRACK UP", "strong: Nav III p.140, NXi p.119 (TRK UP)", "TRK UP"),
  "MAP-F3": D(3, "No NO GPS POSITION annunciation without a position", "strong: Nav III p.284", "Annunciate NO GPS POSITION"),
  "MAP-F4": D(1, "NXi VORs show to 150 nm by default", "strong: NXi Table 5-2 (50 nm)", "NXi defaults per Table 5-2"),
  "MAP-F5": D(1, "NXi NDBs go above 15 nm by default", "strong: NXi Table 5-2 (25 nm)", "As MAP-F4"),
  "MAP-F6": D(1, "NXi intersections go above 15 nm by default", "strong: NXi Table 5-2 (25 nm)", "As MAP-F4"),
  "MAP-F7": D(1, "NXi largest map range 2000 nm", "strong: NXi p.124 (1000 nm)", "NXi range list per p.124"),
  "MAP-F8": D(1, "NXi smallest map range 500 ft", "strong: NXi p.124 (250 ft)", "As MAP-F7"),
  "MAP-F9": D(1, "Classic inset shows NDBs two levels past their range", "strong: Nav III p.155", "Inset class ranges two levels below Map Setup"),
  "MAP-F10": D(1, "Classic inset shows intersections two levels past their range", "strong: Nav III p.155", "As MAP-F9"),
  "MAP-F11": D(1, "NXi airports show to 150 nm by default", "strong: NXi Table 5-2 (100 nm largest)", "As MAP-F4"),
  "MAP-F12": D(3, "PFD inset annunciates NORTH UP when the navigation map is HDG UP", "strong: Nav III p.141, NXi p.123", "The inset follows the navigation map's orientation"),
  "MAP-F13": D(3, "PFD inset stays north up when the navigation map is HDG UP", "strong: Nav III p.141, NXi p.123", "As MAP-F12"),
  "MAP-F14": D(1, "NXi Map Settings offers DTK UP", "strong: NXi pp.119, 122 (three orientations)", "Offer North, Track and Heading up on the NXi"),
  "SEM-A1": D(1, "After navigation signal loss the lateral field flashes ROL in yellow instead of the lost mode", "strong: Nav III Fig 7-4 (VOR yellow), NXi Fig 7-3 (GPS yellow)", "Flash the lost mode in yellow, then the default mode"),
  "SEM-A2": D(1, "Classic VS reference is a signed number without the direction arrow", "strong: Nav III Figs 7-2, 7-8", "Arrow before the digits, as the NXi draws it"),
  "SEM-A3": D(1, "Classic command bars drawn over the aircraft symbol", "strong: Nav III p.443 (the bars do not override the symbol)", "Draw the aircraft symbol over the command bars"),
  "SEM-P3": D(6, "The course pointer can hide the navigation source label", "weak: the guides do not say which is on top", "None until a source says which is drawn on top"),
  "SEM-P4": D(3, "TMR/REF window has no page menu (All References On/Off, Restore Defaults)", "strong: Nav III p.51", "Open the references menu with MENU while the window is open"),
  "SEM-P5": D(1, "The flag toggles on every click: two counterclockwise clicks leave it ON", "strong: Nav III p.51", "Clockwise ON, counterclockwise OFF"),
};
for (const k of ["a", "b", "c", "d", "e", "f"]) DECISIONS["SEM-AUX-F11" + k] = D(3, "A data bar field the guide lists is not offered (Classic)", "strong: Nav III pp.35, 38 and glossary", "Add the field where its data exists (ESA, MSA need terrain data: not planned)");
for (const k of ["a", "b", "c", "d", "e", "f", "g", "h", "i"]) DECISIONS["SEM-AUX-F12" + k] = D(3, "A data bar field the guide lists is not offered (NXi)", "strong: NXi p.121", "Add the field where its data exists (ESA, MSA need terrain data: not planned)");

// Findings corrected in production: the contract no longer records them, and the case passes without them.
const RESOLVED = {
  "SEM-F1": "Classic bearings padded to three digits, 360 for north (fix/semantic-findings)",
  "WPT-F8": "As SEM-F1",
  "WPT-F6": "VOR class spelled out on the WPT pages (Classic LOW ALTITUDE, NXi Low Altitude), Nav III p.178, NXi Figure 5-35",
  "WPT-F7": "NDB frequency to one decimal on the WPT pages, Nav III Figure 5-41 (521.0)",
  "FPL-F6": "Flight plan distances from 100 nm in whole miles (Nav III Figures 5-86, 5-88), both profiles' MFD",
  "SEM-AUX-F3": "Trip planning DIS in whole miles from 100 nm (Nav III p.251)",
  "SEM-AUX-F22": "Input validity policy (verification/specs/INPUT-VALIDITY.md): a non-finite position, ground speed, altitude or track is dashed on GPS Status and in the data bar, and the maps draw no symbols without a valid position; no SVG attribute errors",
  "SEM-AUX-F23": "As SEM-AUX-F22: a host dtk or ete that is not a finite number dashes DTK, TKE, ETE and ETA",
  "SEM-F2": "Classic Nearest Intersections says NONE WITHIN 200NM with none in range, Nav III p.175",
  "SEM-P5": "Timer/References speed flags: small FMS knob clockwise ON, counterclockwise OFF, Nav III p.51",
  "SEM-AUX-F4": "Classic Trip Planning ETE from an hour in two-digit hours, HH:MM (Nav III Figure 5-104)",
  "SEM-AUX-F5": "NXi Trip Planning ETE from an hour as H+MM (NXi Figure 5-82, 4+59)",
  "SEM-AUX-F10": "NXi Trip Planning prints gallons as GAL, GAL/HR and NM/GAL (NXi Figure 5-82)",
  "SEM-AUX-F25": "Classic Utility departure time in hours and minutes (Nav III Figure 1-31)",
  "SEM-AUX-F26": "Classic Trip Planning endurance of 100 hours or more dashed, not cut short",
  "WPT-F12": "Classic user waypoint reference box titled REFERENCE WAYPOINTS (Nav III Figure 5-45)",
  "WPT-F13": "NXi airport page names gravel, dirt and water runways as their own surface types (NXi p.147)",
  "WPT-F14": "NXi airport page shows WATER SURFACE for a water runway (NXi p.147)",
  "FPL-F1": "Classic MFD page and PFD window: the active waypoint's DIS is the distance from the aircraft (Nav III Figures 5-56, 5-86)",
  "FPL-F2": "As FPL-F1, NXi PFD window",
  "FPL-F3": "Classic MFD page dashes DTK and DIS for the From waypoint and earlier (Nav III Figures 5-56, 5-86)",
  "FPL-F12": "After a Direct-To to a plan waypoint its DTK is the course from where the Direct-To started (Nav III pp.190, 192; NXi p.175), MFD and PFD window",
  "FPL-F13": "As FPL-F12, Classic DIS from the aircraft",
  "SEM-E2": "OIL PSI to a tenth on the Classic SYSTEM page and the NXi strip (Nav III Figure 3-10, NXi Figure 3-3: 72.6)",
  "SEM-E3": "Classic ENG HRS with four digits before the point (Nav III Figure 3-10: 0000.3)",
  "SEM-E24": "Input validity policy for the engine strip: a non-finite value removes its pointer, needle or fuel column",
  "SEM-E25": "As SEM-E24: a non-finite value dashes its readout (no Infinity or NaN printed)",
  "SEM-E28": "As SEM-E24: no NaN reaches an SVG attribute",
  "SEM-E13": "Classic LEAN EGT and CHT readouts white, the cylinder number light blue (Nav III Figure 3-8, p.89)",
  "MAP-F2": "Track up annunciated TRK UP (Nav III p.140, NXi p.119); the orientation value stays TRACK UP",
  "FPL-F5": "NXi flight plan distances carry NM (NXi Figures 5-47, 5-66); no (NM) under the heading",
  "FPL-F11": "A hold defined by distance shows that distance in DIS (NXi Figure 5-70: HOLD 297° 7.0NM), MFD and PFD window",
  "WPT-F9": "User waypoint list shows each waypoint's comment (Nav III Figure 5-45, NXi Figure 5-39)",
  "SEM-E26": "LEAN selects the hottest cylinder until CYL SLCT picks one, and again after ASSIST (Nav III pp.88-89; NXi p.85)",
};
const out = [], missing = [];
const seen = new Map();
for (const c of CONTRACTS) {
  const m = await import(pathToFileURL(new URL(`../oracles/semantic/contracts/${c}.mjs`, import.meta.url).pathname.replace(/^\/([A-Z]:)/, "$1")).href);
  for (const f of m.FINDINGS ?? []) {
    const a = (m.assertions ?? []).find(a => a.id === f.assertion);
    const d = DECISIONS[f.id];
    if (!d) missing.push(f.id);
    if (seen.has(f.id)) { seen.get(f.id).contracts.push(c); continue; }
    const e = { id: f.id, profiles: f.profiles ?? ["classic", "nxi"], contracts: [c], assertion: f.assertion, source: a?.source ?? "", expected: a?.text ?? "", current: f.text, handling: f.waive ? "waived field" : "accepted alternative form", ...(d ?? {}), classificationName: d ? CLASSES[d.classification] : "UNDECIDED", feature: c, verification: `Contract ${c} assertion ${f.assertion}: remove the finding when corrected; the case must then pass without it`, status: "open" };
    seen.set(f.id, e); out.push(e);
  }
}
if (missing.length) throw new Error("findings without a decision: " + missing.join(", "));
for (const [id, fix] of Object.entries(RESOLVED)) {
  if (seen.has(id)) throw new Error(`${id} is listed as resolved but a contract still records it`);
  const d = DECISIONS[id];
  out.push({ id, ...d, classificationName: CLASSES[d.classification], status: "resolved", resolution: fix });
}
writeFileSync(new URL("ledger.json", import.meta.url), JSON.stringify({ classes: CLASSES, findings: out }, null, 1) + "\n");
const count = n => out.filter(e => e.classification === n && e.status === "open").length;
let md = "# Findings ledger\n\nGenerated by `build-ledger.mjs` from the semantic contracts' findings (`verification/oracles/semantic/contracts/`) and the decisions in that script. Each finding is a place where the rendered display disagrees with its source. `ledger.json` has every field; this table is the summary.\n\n";
md += "| Class | Count |\n| --- | --- |\n" + Object.entries(CLASSES).map(([k, v]) => `| ${k}. ${v} | ${count(+k)} |`).join("\n") + "\n\n";
const open = out.filter(e => e.status === "open"), done = out.filter(e => e.status === "resolved");
md += "## Open\n\n| Id | Profiles | Class | Current behavior | Correction | Evidence |\n| --- | --- | --- | --- | --- | --- |\n" + open.map(e => `| ${e.id} | ${e.profiles.join(", ")} | ${e.classification} | ${e.current.replace(/\|/g, "/")} | ${e.correction} | ${e.evidence} |`).join("\n") + "\n";
if (done.length) md += "\n## Resolved\n\n| Id | Class | Resolution |\n| --- | --- | --- |\n" + done.map(e => `| ${e.id} | ${e.classification} | ${e.resolution} |`).join("\n") + "\n";
writeFileSync(new URL("LEDGER.md", import.meta.url), md);
console.log(`${out.filter(e => e.status === "open").length} open, ${out.filter(e => e.status === "resolved").length} resolved: ` + Object.keys(CLASSES).map(k => `${k}:${count(+k)}`).join(" "));
