// Semantic contract: the Engine Indication System (the MFD's engine strip, its ENGINE, LEAN and SYSTEM pages, and the
// reversionary PFD's strip) on both profiles. What a pilot reads, computed from the scenario and the sources alone.
//
// Sources (sha256 in verification/sources.json, the POH in verification/specs/EIS-MARKINGS-172S-NXI.md):
//   Nav III 190-00498-08 Rev. A: p.81 (bands: green normal, yellow caution, red warning, white outside normal; readouts,
//     pointers and labels change color with the level of the condition; invalid data: a red X across the instrument);
//     pp.84-85 and Figure 3-5 (p.86, Model 172S Engine Display: RPM dial 0 to 3000, FFLOW 0 to 20, OIL PRES, OIL TEMP,
//     EGT, VAC, FUEL QTY 0/10/20/F, ENG HRS, bus volts); p.84 (172S tachometer: white high-rpm range, green top 2500
//     below 4700 ft); pp.88-90 and Figure 3-8 (Lean Display: EGT and CHT bars per cylinder, readouts for the selected
//     cylinder, by default the hottest, CYL SLCT cycles; FFLOW GPH 9.4); Figure 3-10 (p.95, System Display: OIL PSI 72.6,
//     OIL °F 170, FFLOW GPH 10.0, ENG HRS 0000.3 on the 182T, volts 32.0).
//   NXi 190-02177-00 Rev. A: p.71 (the same bands, amber for caution; invalid data: a red X across the instrument);
//     Table 1-1 (p.12: a red X through engine instrumentation fields means no valid data); Figure 3-3 (p.74, Model 172S
//     Engine and Engine System Displays: RPM 0 to 3000, readouts white, ENG HRS 0001.0, Oil PSI 72.6, Oil °F 170, VAC);
//     p.86 (CYL SLCT cycles the cylinders, the selected one in cyan).
//   Cessna 172S NAV III NXi POH/AFM 172SPHCUS-00 Figure 2-3 (p.2-7, PDF page 53): powerplant instrument markings.
//   README (requirement): the `engine` input (egt as 0 to 1 of the gauge, one volts value for the buses, cylinders for
//     LEAN, dashes without them).
//
// Three things are kept apart, as the spec does: operating limitations (not asserted here: they bound the arcs),
// instrument markings (MARK, MARK-CLASSIC: the drawn bands against Figure 2-3) and readout colors (COLOR, COLOR-NXI:
// the color of a digital readout by the band its value is in). No exact boundary behavior is asserted: values within
// a margin of a band edge are not color checked.

import { colorName, highlighted, level, rowRight } from "../read.mjs";
import { observeShapes, pathPoints } from "../observe.mjs";
import { rng } from "../scenario.mjs";

export const assertions = [
  { id: "PRESENT", evidence: "independent", text: "Each page shows the 172S's instruments: ENGINE the RPM dial with its readout, FFLOW, OIL PRES, OIL TEMP, EGT, VAC and FUEL QTY gauges, ENG HRS and bus volts; SYSTEM the RPM dial, OIL PSI, OIL °F and FFLOW readouts, FUEL QTY and volts; LEAN (Classic) the RPM dial, FFLOW, the EGT and CHT bars and readouts, FUEL QTY", source: "Nav III Figures 3-5, 3-8, 3-10 (Model 172S); NXi Figure 3-3 (Model 172S)" },
  { id: "READ-RPM", evidence: "independent", text: "The RPM readout is the engine speed in whole revolutions per minute", source: "Nav III Figure 3-5 (2200); NXi Figure 3-3" },
  { id: "READ-FF", evidence: "independent", text: "The FFLOW GPH readout is the fuel flow to one decimal", source: "Nav III Figures 3-8 (9.4), 3-10 (10.0); NXi Figure 3-3 (0.0)" },
  { id: "READ-OILP", evidence: "independent", text: "The OIL PSI readout is the oil pressure to one decimal", source: "Nav III Figure 3-10 (72.6); NXi Figure 3-3 (72.6)" },
  { id: "READ-OILT", evidence: "independent", text: "The OIL °F readout is the oil temperature in whole degrees", source: "Nav III Figure 3-10 (170); NXi Figure 3-3 (170)" },
  { id: "READ-HRS", evidence: "independent", text: "ENG HRS is the engine hours to one decimal, four digits before the point", source: "Nav III Figure 3-10 (0000.3, 182T), Figure 3-5 (4382.5); NXi Figure 3-3 (0001.0)" },
  { id: "READ-VOLTS", evidence: "requirement", text: "Every bus volts readout is the `volts` input to one decimal (README: one volts value; the guides show M and E bus volts to one decimal)", source: "README; Nav III Figure 3-5 (32.0)" },
  { id: "READ-EGT", evidence: "requirement", text: "An EGT readout beside an EGT gauge reads the gauge's value at `egt` (0 to 1 of the gauge) between its end labels, in whole degrees", source: "README (egt as 0 to 1 of the gauge)" },
  { id: "READ-FUEL", evidence: "requirement", text: "A fuel quantity readout (left beside the label for L, right for R) is that tank's quantity, whole or one decimal (the guides' 172S figures show no fuel readout)", source: "README (fuelLeft, fuelRight)" },
  { id: "READ-CYL", evidence: "independent", text: "LEAN: the EGT °F and CHT °F readouts are the selected cylinder's, in whole degrees; without cylinder data they are not numbers (README: dashed)", source: "Nav III pp.88-89, Figure 3-8 (1475, 455); NXi p.85 Figures 3-11, 3-12; README" },
  { id: "GAUGE-DIAL", evidence: "independent", text: "A dial's needle points to its value between the dial's end labels, interpolated by angle along the arc; past an end it stays at that end", source: "Nav III p.84, Figure 3-5 (tachometer dial, 0 and 3000 at its ends); NXi Figure 3-3" },
  { id: "GAUGE-BAR", evidence: "independent", text: "A labeled bar's pointer sits at its value between the bar's labeled ticks; past an end it stays at that end; L and R are the left and right tanks", source: "Nav III Figure 3-5 (FFLOW 0 to 20, FUEL QTY 0, 10, 20); NXi Figure 3-3" },
  { id: "GAUGE-LINEAR", evidence: "requirement", text: "An unlabeled bar's pointer moves linearly with its value, higher values right (or up), and past an end stays at that end (the guides draw these bars without numbers)", source: "Nav III Figure 3-5 (OIL PRES, OIL TEMP, VAC unlabeled); interpretation" },
  { id: "GAUGE-EGT", evidence: "requirement", text: "The EGT gauge's pointer sits `egt` (0 to 1) of the way along the gauge, at an end past 0 or 1", source: "README (egt as 0 to 1 of the gauge)" },
  { id: "MARK", evidence: "independent", text: "NXi: each gauge's colored bands are the POH's: RPM green 2100 to 2500 (sea level) and red 2700 to 3000; OIL TEMP green 100 to 245, red 245 to 250; OIL PRES red 0 to 20, green 50 to 90, red 115 to 120; FUEL QTY red line at 0, yellow 0 to 5, green 5 to 24; FFLOW green 0 to 12; no other bands; each scale reaches its bands", source: "POH 172SPHCUS-00 Figure 2-3 (p.2-7); sea level as the MFD has no altitude input" },
  { id: "MARK-CLASSIC", evidence: "requirement", text: "Classic: the same bands. The Nav III guide's 172S figure draws these bands (RPM green, white, red; OIL PRES red, green, red with no yellow; FUEL red, yellow, green), but the Nav III POH is not available: its values are taken from the NXi POH (same IO-360-L2A engine)", source: "Nav III Figure 3-5 and p.84 (band order); POH 172SPHCUS-00 Figure 2-3 (values)" },
  { id: "COLOR", evidence: "independent", text: "Classic: a readout whose value is in a red band reads red, in a yellow band yellow, otherwise white; bands from POH Figure 2-3 (RPM red above 2700, OIL PRES red below 20 and above 115, OIL TEMP red above 245, FUEL yellow below 5)", source: "Nav III p.81 (readouts change color with the level of the condition), Figures 3-5, 3-8, 3-10 (normal readouts white); POH Figure 2-3" },
  { id: "COLOR-NXI", evidence: "requirement", text: "NXi: the same readout colors (amber for yellow). The NXi guide says only that the displays flash (p.71) and that a caution or warning is issued in the band (p.88); its Figure 3-3 shows normal readouts white", source: "Nav III p.81 carried to the NXi; NXi p.71, p.88, Figure 3-3" },
  { id: "LEAN-SEL", evidence: "independent", text: "LEAN: one cylinder number is highlighted as selected under each bar graph; CYL SLCT moves the selection to the next cylinder, after 4 back to 1, and the readouts follow", source: "Nav III p.88 (CYL SLCT cycles, the number in light blue); NXi p.86" },
  { id: "LEAN-DEFAULT", evidence: "independent", text: "Classic LEAN: the selected cylinder is by default the hottest (highest EGT)", source: "Nav III pp.88-89 (by default, the hottest cylinder)" },
  { id: "LEAN-BARS", evidence: "independent", text: "LEAN: each cylinder's bar is taller the hotter it is (EGT and CHT bar graphs of all cylinders)", source: "Nav III pp.88-89, Figure 3-8; NXi Figures 3-11, 3-12" },
  { id: "FAIL-X", evidence: "independent", text: "An engine value that is not a finite number is invalid data: a red X across its instrument, no readout and no pointer reading a value", source: "Nav III p.81; NXi p.71, Table 1-1 (p.12, engine instrumentation fields)" },
  { id: "FAIL-ISOLATE", evidence: "independent", text: "Invalid data in one instrument leaves the others reading correctly", source: "Nav III p.81 (the X is across the instrument whose data is invalid); NXi Table 1-1" },
  { id: "FAIL-RECOVER", evidence: "requirement", text: "When the data is valid again the instrument shows the new value", source: "interpretation (the X marks invalid data only)" },
];

// Filled from the black-box survey; each confirmed against the guide figure or POH page it cites.
export const FINDINGS = [
  { id: "SEM-E1", assertion: "GAUGE-DIAL", field: "rpm", profiles: ["classic"], waive: true, text: "Classic: the RPM needle sweeps farther than its arc. Against the arc's end labels it reads about 70 rpm high at 0 and grows to over 200 high: at 2500 rpm it points at the start of the red arc, at 2700 near 2900, at 3000 past the arc's end onto the 3000 label (Nav III Figure 3-5: the needle reads its value on the dial)" },
  { id: "SEM-E2", assertion: "READ-OILP", field: "oilp", profiles: ["classic", "nxi"], accept: a => a.digits === 1 && decimals(a.text) === 0 && Math.abs(+a.text - a.v) <= 0.5 + 1e-6, text: "The OIL PSI readout is in whole psi (60, 73); both guides show it to one decimal (Nav III Figure 3-10, NXi Figure 3-3: 72.6)" },
  { id: "SEM-E3", assertion: "READ-HRS", field: "digits", profiles: ["classic"], accept: t => /^\d+\.\d$/.test(t), text: "Classic: ENG HRS has no leading zeros (12.3, 0.3); the guides show four digits before the point (Nav III Figure 3-10: 0000.3; NXi Figure 3-3: 0001.0)" },
  { id: "SEM-E4", assertion: "PRESENT", field: "hours", profiles: ["nxi"], pages: ["ENGINE", "PFD REV"], waive: true, text: "NXi: no ENG HRS on the engine strip; NXi Figure 3-3 (Model 172S Engine Display) shows ENG HRS 0001.0" },
  { id: "SEM-E5", assertion: "PRESENT", field: "vac", profiles: ["nxi"], pages: ["ENGINE", "PFD REV"], waive: true, text: "NXi: no VAC gauge on the engine strip; NXi Figure 3-3 (Model 172S) and Nav III Figure 3-5 show it" },
  { id: "SEM-E6", assertion: "PRESENT", profiles: ["nxi"], pages: ["SYSTEM"], waive: true, text: "NXi: the Engine System page has no RPM dial and no FUEL QTY gauge; NXi Figure 3-3 (Engine System Display) shows both" },
  { id: "SEM-E7", assertion: "COLOR", profiles: ["classic"], accept: a => (a.exp === "red" || a.exp === "yellow") && a.shown === "white", text: "Classic: readouts stay white in a red or yellow band (RPM above 2700, OIL PSI below 20 or above 115, OIL °F above 245); Nav III p.81: readouts change color with the level of the condition" },
  { id: "SEM-E8", assertion: "COLOR-NXI", profiles: ["nxi"], accept: a => a.exp === "white" && a.shown === "green", text: "NXi: readouts in the normal range are green; NXi Figure 3-3 shows them white (2200, 72.6, 170)" },
  { id: "SEM-E9", assertion: "COLOR-NXI", profiles: ["nxi"], accept: a => a.exp === "red" && a.shown === "white" && a.v >= ({ rpm: 2700, oilp: 115, oilt: 250 })[a.key], text: "NXi: a readout past its gauge's end turns white again (RPM above 2700, OIL PSI above 115, OIL °F above 250), though the value is past the POH's limit (Figure 2-3: maximum operating limit is the lower end of the red arc)" },
  { id: "SEM-E10", assertion: "COLOR-NXI", profiles: ["nxi"], accept: a => (a.key === "oilp" && a.exp === "white" && a.shown === "yellow" && ((a.v > 20 && a.v < 50) || (a.v > 90 && a.v < 115))) || (a.key === "fuel" && a.exp === "yellow" && a.shown === "red" && a.v < 2), text: "NXi: readout colors follow the strip's own bands where they differ from POH Figure 2-3: OIL PSI amber from 20 to 50 and 90 to 115 (unmarked in the POH), fuel red below 2 gal (POH yellow 0 to 5, red line at 0)" },
  { id: "SEM-E11", assertion: "READ-EGT", field: "value", profiles: ["nxi"], accept: a => Math.abs(a.shown - (a.lo + a.egt * 500)) <= 0.5 + 1e-6, text: "NXi: `egt` maps to 1100 to 1600 F on a dial labeled 1100 to 1700 (egt 1 reads 1600, not the gauge's end); README: egt is 0 to 1 of the gauge" },
  { id: "SEM-E12", assertion: "GAUGE-EGT", field: "egt", profiles: ["nxi"], accept: a => Math.abs(a.shown - (a.lo + Math.min(1, Math.max(0, a.egt)) * 500)) <= a.tol, text: "NXi: the EGT needle follows the same 1100 to 1600 mapping on its 1100 to 1700 dial (consistent with its readout, SEM-E11)" },
  { id: "SEM-E13", assertion: "COLOR", field: "lean", profiles: ["classic"], accept: a => a.shown === "cyan", text: "Classic LEAN: the selected cylinder's EGT and CHT readouts are cyan; Nav III Figure 3-8 shows them white, with only the cylinder number in light blue (p.89)" },
  { id: "SEM-E15", assertion: "MARK-CLASSIC", field: "rpm", profiles: ["classic"], waive: true, text: "Classic RPM arc against its 0 and 3000 end labels: green about 1810 to 2520, red about 2620 to 3000 (POH Figure 2-3: green 2100 to 2500 at sea level, red 2700 to 3000; Nav III p.84: green top 2500 below 4700 ft)" },
  { id: "SEM-E16", assertion: "MARK-CLASSIC", field: "oilt", profiles: ["classic"], waive: true, text: "Classic OIL TEMP: the pointer's scale runs 0 to about 245 °F, green from about 46 to 237 and red 237 to 245 on it (POH: green 100 to 245, red 245 to 250)" },
  { id: "SEM-E17", assertion: "MARK-CLASSIC", field: "oilp", profiles: ["classic"], waive: true, text: "Classic OIL PRES: the pointer's scale runs 0 to about 115 psi, red 0 to about 18, green about 55 to 88, red about 111 to 115 (POH: red 0 to 20, green 50 to 90, red 115 to 120)" },
  { id: "SEM-E18", assertion: "MARK-CLASSIC", field: "fuel", profiles: ["classic"], waive: true, text: "Classic FUEL QTY (ticks 0, 10, 20): red 0 to about 1.1, yellow to about 3.7, green to about 26.2 (POH: red line at 0, yellow 0 to 5, green 5 to 24)" },
  { id: "SEM-E19", assertion: "MARK-CLASSIC", field: "ff", profiles: ["classic"], waive: true, text: "Classic FFLOW: green 0 to about 11.3 gph on its 0 to 20 scale (POH: green 0 to 12; Nav III Figure 3-5 draws it to about 11 as well)" },
  { id: "SEM-E20", assertion: "MARK", field: "rpm", profiles: ["nxi"], waive: true, text: "NXi RPM dial ends at 2700: green 2100 to 2700 with a red line at 2700 (POH Figure 2-3: green 2100 to 2500 at sea level, red arc 2700 to 3000; NXi Figure 3-3 labels the dial 0 to 3000)" },
  { id: "SEM-E21", assertion: "MARK", field: "oilp", profiles: ["nxi"], waive: true, text: "NXi OIL PSI: amber 20 to 50 and 90 to 115, and the scale ends at 115 with a red line, so the POH's upper red arc 115 to 120 is missing (POH: red 0 to 20, green 50 to 90, red 115 to 120, no yellow)" },
  { id: "SEM-E22", assertion: "MARK", field: "fuel", profiles: ["nxi"], waive: true, text: "NXi FUEL QTY: red 0 to 2, amber 2 to 5, green 5 to 26 on a 0 to 26 scale (POH: red line at 0, yellow 0 to 5, green 5 to 24)" },
  { id: "SEM-E23", assertion: "FAIL-X", field: "x", profiles: ["classic", "nxi"], waive: true, text: "No red X across an engine instrument whose value is not a finite number (Nav III p.81; NXi p.71 and Table 1-1); the readout goes blank instead" },
  { id: "SEM-E24", assertion: "FAIL-X", field: "pointer", profiles: ["classic", "nxi"], waive: true, text: "An invalid (non-finite) value leaves a pointer reading a value: Classic parks the pointer or needle at a scale end (NaN at the low end, Infinity at the high end); the NXi removes it for NaN but parks it at an end for Infinity, and its fuel column empties (reads 0) for NaN" },
  { id: "SEM-E25", assertion: "FAIL-X", field: "text", profiles: ["classic", "nxi"], waive: true, text: "An infinite engine value prints as Infinity or -Infinity in its readout (Classic RPM, ENG HRS, volts, OIL PSI and the fuel calculator from fuel flow; NXi RPM, EGT, OIL PSI, fuel), and the NXi prints NaN for volts (Classic SYSTEM for OIL °F); the guides show a red X for invalid data (Nav III p.81; NXi Table 1-1)" },
  { id: "SEM-E26", assertion: "LEAN-DEFAULT", field: "hottest", profiles: ["classic"], waive: true, text: "Classic LEAN opens on cylinder 1 whichever is hottest; Nav III pp.88-89: the selected cylinder is by default the hottest" },
  { id: "SEM-E27", assertion: "GAUGE-LINEAR", field: "fuelL", profiles: ["nxi"], pages: ["PFD REV"], waive: true, text: "NXi reversionary PFD: the fuel columns have no level pointers (only the readouts), where the MFD's strip has them; NXi p.89: the Engine Display in reversionary mode is identical to the MFD's" },
  { id: "SEM-E27", assertion: "GAUGE-LINEAR", field: "fuelR", profiles: ["nxi"], pages: ["PFD REV"], waive: true, text: "(SEM-E27, right tank)" },
  { id: "SEM-E28", assertion: "FAIL-X", field: "svg", profiles: ["nxi"], waive: true, text: "NXi: a NaN RPM, EGT, fuel flow, oil pressure, oil temperature or fuel quantity is written into the SVG (rotate(NaN), path data MNaN): Chromium and WebKit log an error, and the pointer vanishes only because the attribute is invalid. Not exercised by the cases (the console error fails the whole runner page): those fields get infinite values on the NXi" },
  { id: "SEM-E14", assertion: "LEAN-SEL", field: "rows", profiles: ["classic"], waive: true, text: "Classic LEAN: the CHT bar graph has no cylinder numbers under it; Nav III Figure 3-8 numbers both graphs" },
];

// ---- Expected values (POH Figure 2-3; guide formats) ----

// Bands per gauge key: [color, from, to]; a line is from === to. RPM at sea level (no altitude input).
export const POH_BANDS = {
  rpm: [["green", 2100, 2500], ["red", 2700, 3000]],
  oilt: [["green", 100, 245], ["red", 245, 250]],
  oilp: [["red", 0, 20], ["green", 50, 90], ["red", 115, 120]],
  fuel: [["red", 0, 0], ["yellow", 0, 5], ["green", 5, 24]],
  ff: [["green", 0, 12]],
};
// The readout color a value calls for (POH bands; Nav III p.81), or null within `margin` of an edge (not asserted).
// Above the red arc's top is past the limit too ("maximum operating limit is lower end of red arc").
export function bandColor(key, v) {
  const near = (e, m) => Math.abs(v - e) <= m;
  switch (key) {
    case "rpm": return near(2700, 10) ? null : v > 2700 ? "red" : "white";
    case "oilt": return near(245, 1) ? null : v > 245 ? "red" : "white";
    case "oilp": return near(20, 1) || near(115, 1) ? null : v < 20 || v > 115 ? "red" : "white";
    case "fuel": return near(5, 0.2) || v <= 0.2 ? null : v < 5 ? "yellow" : "white";
    case "ff": return near(12, 0.1) ? null : "white";
    case "cht": return v >= 200 && v <= 500 ? "white" : null; // green 200 to 500; the POH has no other CHT band
    default: return null;
  }
}

const NUM = /^-?\d+(?:\.\d+)?$/;
const decimals = s => (s.split(".")[1] ?? "").length;
const fmt = (v, d) => v.toFixed(d);

// ---- Scenarios ----

const KEYS = ["rpm", "fuelFlow", "oilPressure", "oilTemp", "egt", "vacuum", "fuelLeft", "fuelRight", "volts", "engineHours"];
// Gauge keys read from the display, and the engine field each one shows.
const FIELD = { rpm: "rpm", ff: "fuelFlow", oilp: "oilPressure", oilt: "oilTemp", egt: "egt", vac: "vacuum", hours: "engineHours", volts: "volts", fuelL: "fuelLeft", fuelR: "fuelRight" };

export function engineFor(r) {
  const p = r.pick;
  return {
    rpm: p([r.int(0, 3000), r.int(2100, 2500), r.int(2500, 2700), 2650, 2800, 2950, 3200, 0, r.int(600, 2000)]),
    fuelFlow: +p([r.between(0, 20), 0, 6.25, 11.5, 13.4, 19.9, 25, r.between(2, 12)]).toFixed(2),
    oilPressure: +p([r.between(0, 120), 0, 10, 35, 60, 72.6, 100, 118, 130, r.between(50, 90)]).toFixed(1),
    oilTemp: +p([r.between(75, 250), 50, 120, 170, 200, 248, 270, r.between(100, 245)]).toFixed(1),
    egt: +p([r.between(0, 1), 0, 0.25, 0.5, 1, 1.2, -0.1, r.between(0.3, 0.9)]).toFixed(3),
    vacuum: +p([r.between(3.5, 6.5), 0, 4.5, 5, 5.5, 8, r.between(4, 6)]).toFixed(1),
    fuelLeft: +p([r.between(0, 26), 0, 1, 3, 6, 24, 26, 30, r.between(5, 24)]).toFixed(1),
    fuelRight: +p([r.between(0, 26), 0, 2.4, 4, 12, 22.5, 26.5, 35, r.between(5, 24)]).toFixed(1),
    volts: +p([r.between(20, 32), 0, 24.4, 28, 31.6, r.between(26, 29)]).toFixed(1),
    engineHours: +p([r.between(0, 9999), 0, 12.3, 4382.5, 1234.5, 0.3, r.between(100, 3000)]).toFixed(1),
  };
}

// Values inside every scale, for fitting the unlabeled bars (three spread points).
const FIT = [
  { rpm: 1500, fuelFlow: 3, oilPressure: 30, oilTemp: 110, egt: 0.2, vacuum: 4, fuelLeft: 6, fuelRight: 8, volts: 24, engineHours: 1 },
  { rpm: 2200, fuelFlow: 8, oilPressure: 60, oilTemp: 170, egt: 0.5, vacuum: 5, fuelLeft: 12, fuelRight: 15, volts: 27, engineHours: 2 },
  { rpm: 2600, fuelFlow: 11, oilPressure: 100, oilTemp: 230, egt: 0.8, vacuum: 6, fuelLeft: 20, fuelRight: 22, volts: 29, engineHours: 3 },
];
// Past every scale's ends, one way or the other.
const HIGH = { rpm: 3600, fuelFlow: 40, oilPressure: 250, oilTemp: 400, egt: 1.6, vacuum: 15, fuelLeft: 60, fuelRight: 60, volts: 30, engineHours: 9999.9 };
const LOW = { rpm: 0, fuelFlow: 0, oilPressure: 0, oilTemp: 0, egt: -0.5, vacuum: 0, fuelLeft: 0, fuelRight: 0, volts: 0, engineHours: 0 };

// NXi fields whose NaN the display writes into the SVG (SEM-E28): the browser logs an error, which fails the runner
// page as a whole, so they get only infinite values here.
const NXI_NAN_LOGS = ["rpm", "egt", "fuelFlow", "oilPressure", "oilTemp", "fuelLeft", "fuelRight"];

export function scenario(seed, { kind = "engine", profile } = {}) {
  const r = rng(seed);
  const engine = engineFor(r);
  const sc = { seed, kind, engine };
  if (kind === "lean") {
    const hot = r.int(0, 3);
    sc.cylinders = r.chance(0.8) ? [0, 1, 2, 3].map(i => ({ egt: Math.round(i === hot ? r.between(1480, 1560) : r.between(1150, 1460)), cht: Math.round(r.between(230, 480)) })) : null;
  }
  if (kind === "fail") {
    const n = r.int(1, 3), pool = [...KEYS];
    sc.bad = {};
    for (let i = 0; i < n; i++) { const k = pool.splice(r.int(0, pool.length - 1), 1)[0]; sc.bad[k] = r.pick(profile === "nxi" && NXI_NAN_LOGS.includes(k) ? [Infinity, -Infinity] : [NaN, NaN, Infinity, -Infinity]); }
    sc.during = engineFor(r);
    sc.recover = engineFor(r);
  }
  sc.extreme = seed % 2 ? HIGH : LOW;
  return sc;
}

export const state = sc => (sc.cylinders ? { engine: { ...sc.engine, cylinders: sc.cylinders } } : { engine: sc.engine });
// The PFD in reversionary mode draws the same strip (README).
export const pfdState = sc => ({ reversionary: true, ...state(sc) });

export function walk(sc, _seed, profile) {
  const setE = (e, extra = {}) => ({ engine: sc.cylinders ? { ...e, cylinders: sc.cylinders } : e, ...extra });
  if (sc.kind === "engine")
    return [
      ...FIT.map((e, i) => ({ set: setE(e), scenario: { ...sc, engine: e, phase: "fit" }, what: `fit values ${i + 1}` })),
      { set: setE(sc.extreme), scenario: { ...sc, engine: sc.extreme, phase: "final" }, what: sc.extreme === HIGH ? "values past the scales' tops" : "values at and below the scales' bottoms" },
    ];
  if (sc.kind === "lean") {
    if (!sc.cylinders) return [];
    return [1, 2, 3].map(n => ({ softkey: "CYL SLCT", scenario: { ...sc, presses: n }, what: `CYL SLCT pressed ${n} time(s)` }));
  }
  if (sc.kind === "fail") {
    const bad = e => ({ ...e, ...sc.bad });
    return [
      { set: { engine: bad(sc.engine) }, scenario: { ...sc, engine: bad(sc.engine), invalid: sc.bad }, what: `${Object.keys(sc.bad)} invalid` },
      { set: { engine: bad(sc.during) }, scenario: { ...sc, engine: bad(sc.during), invalid: sc.bad }, what: `${Object.keys(sc.bad)} still invalid, other values changed` },
      { set: { engine: sc.recover }, scenario: { ...sc, engine: sc.recover, recovered: true }, what: `${Object.keys(sc.bad)} valid again with new values` },
    ];
  }
  if (sc.kind === "system") return [{ set: setE(FIT[2]), scenario: { ...sc, engine: FIT[2] }, what: "new values" }];
  return [];
}

// ---- Reading the strip ----

// The strip: the display's left column between the radios and the softkeys (where both guides draw the EIS).
function stripOf(svg) {
  const v = svg.getBoundingClientRect();
  return { x0: v.width * 0.128, x1: v.width * 0.24, y0: v.height * 0.105, y1: v.height * 0.85 };
}
const inStrip = (s, b) => b.cx >= s.x0 && b.cx <= s.x1 && b.cy >= s.y0 && b.cy <= s.y1;

// Least-squares circle through points (Kasa): center and radius.
function circle(pts) {
  let a = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], b = [0, 0, 0];
  for (const { x, y } of pts) { const row = [x, y, 1], z = -(x * x + y * y); for (let i = 0; i < 3; i++) { for (let j = 0; j < 3; j++) a[i][j] += row[i] * row[j]; b[i] += row[i] * z; } }
  const m = a.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < 3; c++) {
    const p = m.slice(c).reduce((best, r, i) => (Math.abs(r[c]) > Math.abs(m[best][c]) ? c + i : best), c);
    [m[c], m[p]] = [m[p], m[c]];
    for (let r = 0; r < 3; r++) if (r !== c) { const f = m[r][c] / m[c][c]; for (let k = c; k < 4; k++) m[r][k] -= f * m[c][k]; }
  }
  const [D, E, F] = m.map((r, i) => r[3] / r[i]);
  const cx = -D / 2, cy = -E / 2;
  return { cx, cy, r: Math.sqrt(Math.max(0, cx * cx + cy * cy - F)) };
}
// Angle of a point about a center, degrees clockwise from straight up.
const angleOf = (c, p) => Math.atan2(p.x - c.cx, c.cy - p.y) * 180 / Math.PI;

const isWhite = c => colorName(c) === "white";
// A band's color by hue: Classic draws its bands darker (red 170,0,0; green 0,153,0) than read.mjs's readout classes.
const hue = c => {
  if (!c) return null;
  const [r, g, b] = c;
  if (r > 120 && g < r * 0.35 && b < r * 0.35) return "red";
  if (r > 120 && g > r * 0.7 && b < r * 0.35) return "yellow";
  if (g > 120 && r < g * 0.5 && b < g * 0.5) return "green";
  return null;
};
const bandColorOf = s => hue(s.fill) ?? hue(s.stroke);

// A dial: its white arc (one or more white shapes wider than 100 px around a label), center fitted to the arc, the
// arc's end angles, the numeric labels nearest its two ends, the needle (the white filled shape inside it reaching
// farthest from the center) and the colored bands along the arc, as angles. Returns null if no arc is found.
function readDial(svg, shapes, texts, seed) {
  const arcs = shapes.filter(s => s.shown && (isWhite(s.stroke) || isWhite(s.fill)) && s.w > 100 && s.h > 50 && s.h < 200 && s.x <= seed.cx && s.x + s.w >= seed.cx && s.y <= seed.cy && s.y + s.h >= seed.cy);
  if (!arcs.length) return null;
  const box = { x: Math.min(...arcs.map(s => s.x)), y: Math.min(...arcs.map(s => s.y)) };
  box.w = Math.max(...arcs.map(s => s.x + s.w)) - box.x; box.h = Math.max(...arcs.map(s => s.y + s.h)) - box.y;
  let pts = arcs.flatMap(s => pathPoints(svg, s.el, 160));
  let c = circle(pts);
  // Refine on the outer edge of the arc (its inner edge, ticks and end caps pull a single fit).
  for (let i = 0; i < 2; i++) { const rs = pts.map(p => Math.hypot(p.x - c.cx, p.y - c.cy)).sort((a, b) => a - b); const rmax = rs[Math.floor(rs.length * 0.95)]; const keep = pts.filter(p => Math.hypot(p.x - c.cx, p.y - c.cy) > rmax * 0.9); if (keep.length > 10) c = circle(keep); }
  const onArc = pts.filter(p => Math.abs(Math.hypot(p.x - c.cx, p.y - c.cy) - c.r) < c.r * 0.15).map(p => angleOf(c, p));
  const a0 = Math.min(...onArc), a1 = Math.max(...onArc);
  const end = a => ({ x: c.cx + c.r * Math.sin(a * Math.PI / 180), y: c.cy - c.r * Math.cos(a * Math.PI / 180) });
  const nums = texts.filter(t => NUM.test(t.text) && t.cy > c.cy - c.r * 0.2 && t.cy < box.y + box.h + 30 && t.cx > box.x - 20 && t.cx < box.x + box.w + 20);
  const nearest = p => nums.slice().sort((u, v) => Math.hypot(u.cx - p.x, u.cy - p.y) - Math.hypot(v.cx - p.x, v.cy - p.y))[0];
  const l0 = nearest(end(a0)), l1 = nearest(end(a1));
  const scale = l0 && l1 && l0 !== l1 && Math.hypot(l0.cx - end(a0).x, l0.cy - end(a0).y) < c.r * 0.5 && Math.hypot(l1.cx - end(a1).x, l1.cy - end(a1).y) < c.r * 0.5 ? { lo: +l0.text, hi: +l1.text } : null;
  const valueAt = a => scale.lo + (a - a0) / (a1 - a0) * (scale.hi - scale.lo);
  const inside = s => s.cx > box.x && s.cx < box.x + box.w && s.cy > box.y && s.cy < box.y + box.h + 10;
  const needles = shapes.filter(s => s.shown && !arcs.includes(s) && isWhite(s.fill) && Math.max(s.w, s.h) > 20 && Math.max(s.w, s.h) < c.r * 1.3 && inside(s) && s.legible);
  // Where the needle points: its line, from its far end (the pivot side) through its tip, carried to the arc.
  let needle = null;
  for (const s of needles) {
    const np = pathPoints(svg, s.el, 96);
    const tip = np.slice().sort((p, q) => Math.hypot(q.x - c.cx, q.y - c.cy) - Math.hypot(p.x - c.cx, p.y - c.cy))[0];
    if (!tip) continue;
    const len = Math.hypot(tip.x - c.cx, tip.y - c.cy);
    if (len < c.r * 0.5 || (needle && len < needle.len)) continue;
    const base = np.slice().sort((p, q) => Math.hypot(q.x - tip.x, q.y - tip.y) - Math.hypot(p.x - tip.x, p.y - tip.y))[0];
    const dx = tip.x - base.x, dy = tip.y - base.y, fx = base.x - c.cx, fy = base.y - c.cy;
    const A = dx * dx + dy * dy, B = 2 * (fx * dx + fy * dy), C = fx * fx + fy * fy - c.r * c.r, disc = B * B - 4 * A * C;
    const t = disc >= 0 ? (-B + Math.sqrt(disc)) / (2 * A) : 1;
    needle = { angle: angleOf(c, { x: base.x + t * dx, y: base.y + t * dy }), len };
  }
  const bands = shapes.filter(s => s.shown && inside(s) && bandColorOf(s) && Math.max(s.w, s.h) > 2).map(s => {
    const as = pathPoints(svg, s.el, 64).filter(p => Math.hypot(p.x - c.cx, p.y - c.cy) > c.r * 0.7).map(p => angleOf(c, p));
    return as.length ? { color: bandColorOf(s), a: Math.min(...as), b: Math.max(...as) } : null;
  }).filter(Boolean);
  return { kind: "dial", arcs, c, a0, a1, scale, box, needle, bands: scale ? bands.map(b => ({ color: b.color, from: valueAt(b.a), to: valueAt(b.b) })) : [], valueAt: scale ? valueAt : null, span: scale ? scale.hi - scale.lo : null };
}

// A horizontal bar: its white outline, the label above it, its numeric labels below on its ends or ticks, its colored
// bands (rectangles inside it, and red lines across it) and its pointers (small white filled shapes on its edge,
// tagged L or R by the letter drawn in them).
// A shape's geometry (its outline's extent, without the stroke some engines count in the box), screen units.
function geom(svg, s) {
  const pts = pathPoints(svg, s.el, 32);
  if (!pts.length) return { x0: s.x, x1: s.x + s.w, y0: s.y, y1: s.y + s.h };
  const xs = pts.map(p => p.x), ys = pts.map(p => p.y);
  return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
}

function readBars(svg, shapes, texts, strip) {
  const out = [];
  const outlines = shapes.filter(s => s.shown && isWhite(s.stroke) && !(s.fill && !colorName(s.fill).match(/black/)) && s.w > 90 && s.h > 8 && s.h < 28 && inStrip(strip, s));
  for (const o of outlines) {
    const label = texts.filter(t => /[A-Z]{3}/i.test(t.text) && t.cy < o.cy && o.cy - t.cy < 45 && t.cx > o.x && t.cx < o.x + o.w).sort((a, b) => b.cy - a.cy)[0];
    if (!label) continue;
    const g = geom(svg, o);
    const ticks = shapes.filter(s => s.shown && isWhite(s.stroke) && !s.fill && s.w < 7 && s.h > 5 && s.cx > g.x0 - 2 && s.cx < g.x1 + 2 && s.y < o.y + o.h && s.y + s.h > o.y)
      .map(s => geom(svg, s)).filter(t => t.x1 - t.x0 < 1.5).map(t => (t.x0 + t.x1) / 2);
    const marks = [g.x0, g.x1, ...ticks];
    // Scale labels: numbers under the bar with no word beside them (a number level with a word is a readout).
    const labels = texts.filter(t => NUM.test(t.text) && t.cy > o.y + o.h && t.cy < o.y + o.h + 30 && t.cx > o.x - 15 && t.cx < o.x + o.w + 15 && !texts.some(u => /[A-Z]{3}/i.test(u.text) && level(u, t))).map(t => {
      const at = marks.slice().sort((a, b) => Math.abs(a - t.cx) - Math.abs(b - t.cx))[0];
      return Math.abs(at - t.cx) < 12 ? { px: at, value: +t.text } : null;
    }).filter(Boolean);
    // Bands: filled rectangles inside the bar, and lines across it (a stroke with no fill: its middle).
    const bands = shapes.filter(s => s.shown && bandColorOf(s) && s.cy > o.y && s.cy < o.y + o.h && s.x >= o.x - 4 && s.x + s.w <= o.x + o.w + 4 && s.h <= o.h + 6)
      .map(s => (hue(s.fill) ? { color: hue(s.fill), a: s.x, b: s.x + s.w } : { color: hue(s.stroke), a: s.cx, b: s.cx }));
    const pointers = shapes.filter(s => s.shown && isWhite(s.fill) && s.w > 4 && s.w < 24 && s.h > 6 && s.h < 24 && s.y < o.y + o.h + 4 && s.y + s.h > o.y - 4 && s.cx > o.x - 10 && s.cx < o.x + o.w + 10 && s.legible)
      .map(s => { const q = geom(svg, s); return { px: (q.x0 + q.x1) / 2, tag: texts.find(t => /^[LR]$/.test(t.text) && t.cx > s.x && t.cx < s.x + s.w && t.cy > s.y && t.cy < s.y + s.h)?.text ?? null }; });
    out.push({ kind: "bar", axis: "x", label, lo: g.x0, hi: g.x1, box: { x: o.x, y: label.y, w: o.w, h: o.y + o.h - label.y }, labels, bands, pointers });
  }
  return out;
}

// Vertical fuel columns (NXi): colored columns with a numeric label over their top, and beside each a gray or white
// level shape whose top is the tank's level. One gauge per column, L the left one.
function readColumns(svg, shapes, texts, strip) {
  const cols = shapes.filter(s => s.shown && bandColorOf(s) && s.w < 8 && s.h > 4 && inStrip(strip, s));
  if (!cols.length) return [];
  const groups = [];
  for (const s of cols) { const g = groups.find(g => Math.abs(g.x - s.cx) < 4); if (g) g.items.push(s); else groups.push({ x: s.cx, items: [s] }); }
  // A column: bands stacked end to end over more than 40 px (not marks of several bars that happen to line up).
  const tall = g => { const spread = Math.max(...g.items.map(s => s.y + s.h)) - Math.min(...g.items.map(s => s.y)); return spread > 40 && g.items.reduce((a, s) => a + s.h, 0) >= spread * 0.9; };
  const usable = groups.filter(g => g.items.length >= 2 && tall(g)).sort((a, b) => a.x - b.x);
  if (usable.length !== 2) return [];
  const inCols = usable.flatMap(g => g.items), t0 = Math.min(...inCols.map(s => s.y)), b0 = Math.max(...inCols.map(s => s.y + s.h));
  const frame = shapes.find(s => s.shown && isWhite(s.stroke) && s.x < usable[0].x && s.x + s.w > usable[1].x && s.y <= t0 + 2 && s.y + s.h >= b0 - 2 && s.h < (b0 - t0) * 1.5 && inStrip(strip, s));
  const fg = frame && geom(svg, frame);
  const top = fg ? fg.y0 : t0, bottom = fg ? fg.y1 : b0;
  const topLabel = texts.find(t => NUM.test(t.text) && Math.abs(t.cy - top) < 14 && t.cx > usable[0].x && t.cx < usable[1].x);
  const label = texts.find(t => /FUEL QTY/i.test(t.text) && t.cy > bottom - 10 && t.cy < bottom + 40);
  return usable.map((g, i) => {
    const near = shapes.filter(s => s.shown && (colorName(s.fill) === "gray" || isWhite(s.fill)) && s.w > 10 && s.w < 40 && s.h > 2 && s.y + s.h > bottom - 4 && s.y + s.h < bottom + 12 && Math.abs(s.cx - g.x) < 40 && (i ? s.cx > g.x : s.cx < g.x) && s.legible);
    return {
      kind: "bar", axis: "y", label, tag: i ? "R" : "L", lo: bottom, hi: top, box: { x: Math.min(...g.items.map(s => s.x)) - 30, y: top, w: 60, h: bottom - top },
      labels: topLabel ? [{ px: top, value: +topLabel.text }] : [],
      bands: g.items.map(s => ({ color: bandColorOf(s), a: s.y + s.h, b: s.y })),
      // No level shape: the column is empty, which reads as the bottom of its scale.
      pointers: near.length ? near.map(s => ({ px: s.y, tag: i ? "R" : "L" })) : [{ px: bottom, tag: i ? "R" : "L", empty: true }],
    };
  });
}

// The labeled readouts: the number level with (or, for a dial, under) the label.
function readouts(texts) {
  const nums = texts.filter(t => NUM.test(t.text));
  const right = re => { const l = texts.find(t => re.test(t.text)); return l ? { label: l, value: rowRight(texts, l).find(t => NUM.test(t.text)) ?? null } : null; };
  const under = re => {
    const l = texts.find(t => re.test(t.text));
    if (!l) return null;
    const v = nums.filter(t => t.cy > l.cy && t.cy < l.cy + l.h * 3 && t.cx > l.cx - l.w * 1.5 && t.cx < l.cx + l.w * 1.5).sort((a, b) => b.h - a.h)[0];
    return { label: l, value: v ?? null };
  };
  const out = {
    rpm: under(/^RPM$/), egt: under(/^EGT$/),
    ff: right(/^FFLOW GPH$/i), oilp: right(/^OIL (PSI|PRES PSI)$/i), oilt: right(/^OIL (°F|TEMP °F)$/i), hours: right(/^ENG HRS$/i),
    egtCyl: right(/^EGT °F$/i), chtCyl: right(/^CHT °F$/i),
  };
  const vl = texts.find(t => /^VOLTS$/i.test(t.text));
  out.volts = vl ? { label: vl, values: texts.filter(t => t !== vl && level(t, vl) && NUM.test(t.text) && Math.abs(t.cx - vl.cx) < 120) } : null;
  const fl = texts.find(t => /^FUEL QTY GAL$/i.test(t.text));
  if (fl) {
    const row = texts.filter(t => t !== fl && level(t, fl) && NUM.test(t.text) && Math.abs(t.cx - fl.cx) < 120);
    out.fuelL = { label: fl, value: row.filter(t => t.cx < fl.cx).sort((a, b) => b.x - a.x)[0] ?? null };
    out.fuelR = { label: fl, value: row.filter(t => t.cx > fl.cx).sort((a, b) => a.x - b.x)[0] ?? null };
  }
  return out;
}

const GAUGE_LABEL = [["ff", /^FFLOW/i], ["oilp", /^OIL (PRES|PSI)/i], ["oilt", /^OIL (TEMP|°F)/i], ["egt", /^EGT$/i], ["vac", /^VAC/i], ["fuel", /^FUEL QTY/i]];

export function read(svg, texts) {
  const strip = stripOf(svg);
  const T = texts.filter(t => inStrip(strip, t));
  const shapes = observeShapes(svg);
  const gauges = {};
  // Dials: each group of white arcs. Its label inside names it; when the label is hidden (a needle can cross it), a
  // dial whose scale starts above 500 is the EGT's (temperatures), else the RPM's.
  const arcs = shapes.filter(s => s.shown && (isWhite(s.stroke) || isWhite(s.fill)) && s.w > 100 && s.h > 50 && s.h < 200 && inStrip(strip, s));
  const seen = new Set();
  for (const a of arcs) {
    if (seen.has(a)) continue;
    const d = readDial(svg, shapes, T, a);
    if (!d) continue;
    d.arcs.forEach(x => seen.add(x));
    const l = T.find(t => /^(RPM|EGT)$/.test(t.text) && t.cx > d.box.x && t.cx < d.box.x + d.box.w && t.cy > d.box.y && t.cy < d.box.y + d.box.h);
    const key = l ? l.text.toLowerCase() : d.scale ? (d.scale.lo >= 500 ? "egt" : "rpm") : null;
    if (key && !gauges[key]) gauges[key] = d;
  }
  for (const b of readBars(svg, shapes, T, strip)) { const k = GAUGE_LABEL.find(([, re]) => re.test(b.label.text))?.[0]; if (k && !gauges[k]) gauges[k] = b; }
  if (!gauges.fuel) { const cols = readColumns(svg, shapes, T, strip); if (cols.length) gauges.fuel = { kind: "columns", cols, label: cols[0].label }; }
  return { texts: T, shapes, gauges, ro: readouts(T), strip };
}

// A linear scale through labeled points (px -> value), or null with fewer than two.
function labelScale(labels) {
  const u = [...new Map(labels.map(l => [l.value, l])).values()];
  if (u.length < 2) return null;
  const n = u.length, mx = u.reduce((s, l) => s + l.px, 0) / n, my = u.reduce((s, l) => s + l.value, 0) / n;
  const b = u.reduce((s, l) => s + (l.px - mx) * (l.value - my), 0) / u.reduce((s, l) => s + (l.px - mx) ** 2, 0);
  return { valueAt: px => my + b * (px - mx), pxAt: v => mx + (v - my) / b, resid: Math.max(...u.map(l => Math.abs(my + b * (l.px - mx) - l.value))) };
}

// ---- Checking ----

const PRESENT = {
  ENGINE: { readouts: ["rpm", "hours", "volts"], gauges: ["rpm", "ff", "oilp", "oilt", "egt", "vac", "fuel"] },
  "PFD REV": { readouts: ["rpm", "hours", "volts"], gauges: ["rpm", "ff", "oilp", "oilt", "egt", "vac", "fuel"] },
  SYSTEM: { readouts: ["rpm", "oilp", "oilt", "ff", "volts"], gauges: ["rpm", "fuel"] },
  LEAN: { classic: { readouts: ["rpm", "ff", "egtCyl", "chtCyl"], gauges: ["rpm", "fuel"] }, nxi: { readouts: ["egtCyl", "chtCyl"], gauges: [] } },
};

const ACC = new Map();

export function check(texts, sc, page, profile, R, _sel, d, step) {
  const e = sc.engine, inv = sc.invalid ?? {};
  const O = read(d.svg, texts);
  const { gauges: G, ro } = O;
  const want = PRESENT[page]?.[profile] ?? PRESENT[page];
  const isBad = f => f in inv;
  // Presence (not for instruments whose data is invalid right now).
  if (want && !sc.invalid) {
    for (const k of want.readouts) R.check("PRESENT", k === "volts" ? ro.volts?.values.length : ro[k]?.value, `${page}: no ${k} readout`, k);
    for (const k of want.gauges) R.check("PRESENT", G[k], `${page}: no ${k} gauge`, k);
  }
  const colorId = profile === "classic" ? "COLOR" : "COLOR-NXI";
  const colorCheck = (key, t, v, field) => {
    const exp = bandColor(key, v);
    if (!exp || !t) return;
    const shown = colorName(t.color);
    const ok = shown === exp || (exp === "yellow" && shown === "yellow");
    R.form(colorId, ok, { key, v, exp, shown, page }, `${field} ${t.text} (value ${v}) reads ${shown}, its band calls for ${exp}`, field);
  };
  const num = (k, field, f, digits, id) => {
    const r = ro[k];
    if (!r?.value) return null;
    const t = r.value;
    if (isBad(field)) return t;
    const v = e[field];
    if (!Number.isFinite(v)) return t;
    R.form(id, decimals(t.text) === digits && Math.abs(+t.text - v) <= 0.5 * 10 ** -digits + 1e-6, { text: t.text, v, digits },
      `${k} reads ${t.text}, expected ${fmt(v, digits)}`, k);
    return t;
  };

  // Readouts.
  const rpmT = num("rpm", "rpm", 0, 0, "READ-RPM");
  if (rpmT && !isBad("rpm")) colorCheck("rpm", rpmT, e.rpm, "rpm");
  const ffT = num("ff", "fuelFlow", 0, 1, "READ-FF");
  if (ffT && !isBad("fuelFlow")) colorCheck("ff", ffT, e.fuelFlow, "ff");
  const opT = num("oilp", "oilPressure", 0, 1, "READ-OILP");
  if (opT && !isBad("oilPressure")) colorCheck("oilp", opT, e.oilPressure, "oilp");
  const otT = num("oilt", "oilTemp", 0, 0, "READ-OILT");
  if (otT && !isBad("oilTemp")) colorCheck("oilt", otT, e.oilTemp, "oilt");
  if (ro.hours?.value && !isBad("engineHours")) {
    const t = ro.hours.value.text;
    R.check("READ-HRS", Math.abs(+t - e.engineHours) <= 0.05 + 1e-6 && decimals(t) === 1, `ENG HRS reads ${t}, expected ${fmt(e.engineHours, 1)}`, "value");
    R.form("READ-HRS", /^\d{4,}\.\d$/.test(t), t, `ENG HRS ${t} not four digits before the point`, "digits");
  }
  if (ro.volts && !isBad("volts")) for (const t of ro.volts.values) R.check("READ-VOLTS", decimals(t.text) === 1 && Math.abs(+t.text - e.volts) <= 0.05 + 1e-6, `volts reads ${t.text}, expected ${fmt(e.volts, 1)}`, "value");
  for (const [k, f] of [["fuelL", "fuelLeft"], ["fuelR", "fuelRight"]]) {
    const t = ro[k]?.value;
    if (!t || isBad(f)) continue;
    const dg = decimals(t.text);
    R.check("READ-FUEL", dg <= 1 && Math.abs(+t.text - e[f]) <= 0.5 * 10 ** -dg + 1e-6, `${k} reads ${t.text}, expected ${e[f]}`, k);
    colorCheck("fuel", t, e[f], "fuel");
  }
  if (ro.egt?.value && G.egt?.kind === "dial" && G.egt.scale && !isBad("egt")) {
    const { lo, hi } = G.egt.scale, t = ro.egt.value;
    R.form("READ-EGT", Math.abs(+t.text - (lo + e.egt * (hi - lo))) <= 0.5 + 1e-6, { shown: +t.text, egt: e.egt, lo, hi }, `EGT reads ${t.text}, expected ${Math.round(lo + e.egt * (hi - lo))} (egt ${e.egt} of ${lo} to ${hi})`, "value");
  }

  // Gauges. Observations of one scenario are kept (by seed and kind) for the fit after its last step.
  if (!step) ACC.set(sc.seed + sc.kind, { obs: [] });
  const acc = ACC.get(sc.seed + sc.kind);
  const obs = { engine: e, phase: sc.phase ?? "initial", ptr: {} };
  const ptrCheck = (key, field, gauge, tag, valueFn) => {
    if (isBad(field)) return;
    const v = valueFn ? valueFn(e) : e[field];
    if (gauge.kind === "dial") {
      if (!R.check("GAUGE-DIAL", gauge.scale, `${key} dial: no end labels at its ends`, key)) return;
      if (!R.check(key === "egt" ? "GAUGE-EGT" : "GAUGE-DIAL", gauge.needle, `${key} dial: no needle`, key)) return;
      const shown = gauge.valueAt(gauge.needle.angle);
      if (key === "egt") {
        const f = Math.min(1, Math.max(0, e.egt)), want = gauge.scale.lo + f * gauge.span;
        R.form("GAUGE-EGT", Math.abs(shown - want) <= gauge.span * 0.015, { shown, egt: e.egt, lo: gauge.scale.lo, hi: gauge.scale.hi, tol: gauge.span * 0.015 }, `EGT needle at ${shown.toFixed(0)}, expected ${want.toFixed(0)} (egt ${e.egt} of the dial ${gauge.scale.lo} to ${gauge.scale.hi})`, key);
      } else {
        const want = Math.min(gauge.scale.hi, Math.max(gauge.scale.lo, v));
        R.check("GAUGE-DIAL", Math.abs(shown - want) <= gauge.span * 0.015, `${key} needle reads ${shown.toFixed(0)}, expected ${want} (value ${v}, dial ${gauge.scale.lo} to ${gauge.scale.hi})`, key);
      }
      return;
    }
    const p = (tag ? gauge.pointers.filter(q => q.tag === tag || q.tag === null) : gauge.pointers);
    if (!R.check(key === "egt" ? "GAUGE-EGT" : "GAUGE-BAR", p.length === 1, `${key}${tag ?? ""}: ${p.length} pointers`, key + (tag ?? ""))) return;
    const px = p[0].px, len = gauge.hi - gauge.lo;
    if (key === "egt") {
      const want = gauge.lo + Math.min(1, Math.max(0, e.egt)) * len;
      R.check("GAUGE-EGT", Math.abs(px - want) <= Math.max(1.5, Math.abs(len) * 0.012), `EGT pointer ${((px - gauge.lo) / len).toFixed(3)} of the bar, expected ${Math.min(1, Math.max(0, e.egt))}`, key);
      return;
    }
    const sc0 = labelScale(gauge.labels);
    if (sc0) {
      const lo = sc0.valueAt(gauge.lo), hi = sc0.valueAt(gauge.hi), want = sc0.pxAt(Math.min(Math.max(v, Math.min(lo, hi)), Math.max(lo, hi)));
      R.check("GAUGE-BAR", Math.abs(px - want) <= Math.max(1.5, Math.abs(len) * 0.01), `${key}${tag ?? ""} pointer at ${sc0.valueAt(px).toFixed(2)}, expected ${v} (scale ${lo.toFixed(1)} to ${hi.toFixed(1)})`, key + (tag ?? ""));
    }
    obs.ptr[key + (tag ?? "")] = { px, v, lo: gauge.lo, hi: gauge.hi, labeled: !!sc0 };
  };
  if (G.rpm) ptrCheck("rpm", "rpm", G.rpm);
  if (G.egt) ptrCheck("egt", "egt", G.egt);
  for (const k of ["ff", "oilp", "oilt", "vac"]) if (G[k]) ptrCheck(k, FIELD[k], G[k]);
  if (G.fuel?.kind === "bar") { ptrCheck("fuel", "fuelLeft", G.fuel, "L"); ptrCheck("fuel", "fuelRight", G.fuel, "R"); }
  if (G.fuel?.kind === "columns") for (const c of G.fuel.cols) ptrCheck("fuel", c.tag === "L" ? "fuelLeft" : "fuelRight", c, c.tag);
  acc.obs.push(obs);

  // Markings, once per scenario on the first view of the ENGINE strip (the bands do not depend on the values).
  if (!step && (page === "ENGINE" || page === "PFD REV")) acc.marks = markings(G);
  if (sc.phase === "final") finish(acc, R, profile);

  // Invalid data. A readout never prints a non-number.
  for (const t of O.texts) if (/^-?Infinity$|^NaN$|undefined|null/.test(t.text)) R.fail("FAIL-X", `the strip prints "${t.text}"${sc.invalid ? ` (${Object.keys(inv)} invalid)` : ""}`, "text");
  const shownNow = Object.keys(FIELD).filter(k => (k === "volts" ? ro.volts?.values.length : ro[k]?.value));
  if (!step) acc.shown = shownNow;
  if (sc.invalid) {
    invalidChecks(O, sc, R, page, profile);
    for (const k of acc.shown ?? []) if (!isBad(FIELD[k])) R.check("FAIL-ISOLATE", shownNow.includes(k), `${page}: with ${Object.keys(inv)} invalid, the ${k} readout is gone`, k);
  }
  if (sc.recovered) for (const f of Object.keys(sc.bad)) for (const k of Object.keys(FIELD).filter(k => FIELD[k] === f && acc.shown?.includes(k)))
    R.check("FAIL-RECOVER", shownNow.includes(k), `${f} valid again (${e[f]}), but its ${k} readout is still missing`, f);

  // LEAN.
  if (page === "LEAN") lean(O, sc, R, profile);
}

// Bands read off each gauge, in values. Unlabeled bars are converted after the fit (finish).
function markings(G) {
  const out = {};
  for (const k of ["rpm", "oilt", "oilp", "fuel", "ff"]) {
    const g = G[k];
    if (!g) continue;
    if (g.kind === "dial") out[k] = { bands: g.bands, lo: g.scale?.lo, hi: g.scale?.hi };
    else if (g.kind === "bar") out[k] = { px: g.bands, labels: g.labels, lo: g.lo, hi: g.hi };
    else out[k] = { px: g.cols[0].bands, labels: g.cols[0].labels, lo: g.cols[0].lo, hi: g.cols[0].hi, column: true };
  }
  return out;
}

// After the fit steps: unlabeled scales from the pointer positions, every pointer against its scale, then markings.
function finish(acc, R, profile) {
  const fits = {};
  const keys = new Set(acc.obs.flatMap(o => Object.keys(o.ptr)));
  for (const k of keys) {
    const pts = acc.obs.filter(o => o.phase === "fit" && o.ptr[k]).map(o => o.ptr[k]);
    if (pts.length < 3) continue;
    const n = pts.length, mx = pts.reduce((s, p) => s + p.v, 0) / n, my = pts.reduce((s, p) => s + p.px, 0) / n;
    const b = pts.reduce((s, p) => s + (p.v - mx) * (p.px - my), 0) / pts.reduce((s, p) => s + (p.v - mx) ** 2, 0);
    const pxAt = v => my + b * (v - mx), valueAt = px => mx + (px - my) / b;
    const { lo, hi } = pts[0], len = Math.abs(hi - lo);
    fits[k.replace(/[LR]$/, "")] ??= { valueAt, pxAt, lo, hi };
    if (pts[0].labeled) continue; // labeled bars were checked against their labels
    const resid = Math.max(...pts.map(p => Math.abs(pxAt(p.v) - p.px)));
    const up = Math.sign(hi - lo); // higher values toward the bar's far end (right, or up for a column)
    R.check("GAUGE-LINEAR", resid <= 1.5 && Math.sign(b) === up, `${k}: pointer not linear and increasing (residual ${resid.toFixed(1)} px, slope ${b.toFixed(2)} px per unit)`, k);
    for (const o of acc.obs) {
      const p = o.ptr[k];
      if (!p || o.phase === "fit") continue;
      const want = Math.min(Math.max(pxAt(p.v), Math.min(lo, hi)), Math.max(lo, hi));
      R.check("GAUGE-LINEAR", Math.abs(p.px - want) <= Math.max(1.5, len * 0.012), `${k}: pointer for ${p.v} at ${valueAt(p.px).toFixed(1)} (scale ${valueAt(lo).toFixed(1)} to ${valueAt(hi).toFixed(1)}), expected ${Math.min(Math.max(p.v, Math.min(valueAt(lo), valueAt(hi))), Math.max(valueAt(lo), valueAt(hi))).toFixed(1)} (${o.phase})`, k);
    }
  }
  const id = profile === "classic" ? "MARK-CLASSIC" : "MARK";
  for (const [k, m] of Object.entries(acc.marks ?? {})) {
    let bands, lo, hi;
    if (m.bands) ({ bands, lo, hi } = m);
    else {
      const s = labelScale(m.labels) ?? fits[k];
      if (!s) { R.fail(id, `${k}: its scale cannot be read`, k); continue; }
      bands = m.px.map(b => ({ color: b.color, from: s.valueAt(b.a), to: s.valueAt(b.b) })).map(b => (b.from > b.to ? { ...b, from: b.to, to: b.from } : b));
      [lo, hi] = [s.valueAt(m.lo), s.valueAt(m.hi)].sort((a, b) => a - b);
    }
    compareBands(R, id, k, bands, lo, hi);
  }
}

function compareBands(R, id, k, bands, lo, hi) {
  const exp = POH_BANDS[k], span = Math.max(...exp.map(b => b[2])) - Math.min(...exp.map(b => b[1]), lo ?? 0);
  const tol = Math.max(span, (hi ?? 0) - (lo ?? 0)) * 0.02;
  const merged = [];
  for (const b of bands.slice().sort((a, c) => a.from - c.from)) { const m = merged.find(m => m.color === b.color && b.from <= m.to + tol && b.to >= m.from - tol); if (m) { m.from = Math.min(m.from, b.from); m.to = Math.max(m.to, b.to); } else merged.push({ ...b }); }
  const show = bs => bs.map(b => `${b.color} ${b.from.toFixed(1)}-${b.to.toFixed(1)}`).join(", ");
  const hit = ([c, f, t]) => merged.find(b => b.color === c && Math.abs(b.from - f) <= tol && Math.abs(b.to - t) <= tol);
  const missing = exp.filter(b => !hit(b)), extra = merged.filter(b => !exp.some(x => hit(x) === b));
  const lowest = Math.min(...exp.map(b => b[1])), highest = Math.max(...exp.map(b => b[2]));
  const covers = lo !== undefined && hi !== undefined && lo <= lowest + tol && hi >= highest - tol;
  R.check(id, !missing.length && !extra.length && covers, `${k} markings: shown ${show(merged)} on a scale ${lo?.toFixed(1)} to ${hi?.toFixed(1)}; POH ${exp.map(b => `${b[0]} ${b[1]}-${b[2]}`).join(", ")}${missing.length ? "; missing " + missing.map(b => b.join(" ")).join(", ") : ""}${extra.length ? "; not in the POH " + show(extra) : ""}${covers ? "" : "; the scale does not reach the POH bands"}`, k);
}

// A red X across an instrument: red shapes crossing its box diagonally (each covering most of it both ways).
function redX(shapes, box) {
  const xs = shapes.filter(s => s.shown && colorName(s.stroke ?? s.fill) === "red" && s.w >= box.w * 0.5 && s.h >= box.h * 0.5 && s.x < box.x + box.w && s.x + s.w > box.x && s.y < box.y + box.h && s.y + s.h > box.y);
  return xs.length >= 1;
}

function invalidChecks(O, sc, R, page, profile) {
  const { gauges: G, ro, shapes } = O;
  for (const f of Object.keys(sc.invalid)) {
    const rk = Object.keys(FIELD).filter(k => FIELD[k] === f);
    const gk = { rpm: ["rpm"], fuelFlow: ["ff"], oilPressure: ["oilp"], oilTemp: ["oilt"], egt: ["egt"], vacuum: ["vac"], fuelLeft: ["fuel"], fuelRight: ["fuel"], engineHours: [], volts: [] }[f];
    // Readout gone.
    for (const k of rk) {
      if (k === "volts") R.check("FAIL-X", !ro.volts?.values.length, `volts ${sc.engine.volts}: a volts readout still shows ${ro.volts?.values.map(t => t.text)}`, "value");
      else if (ro[k]) R.check("FAIL-X", !ro[k].value, `${f} ${sc.engine[f]}: the ${k} readout shows ${ro[k].value?.text}`, "value");
    }
    // Pointer gone (a pointer parked at an end reads as a value).
    for (const k of gk) {
      const g = G[k];
      if (!g) continue;
      const tag = f === "fuelLeft" ? "L" : f === "fuelRight" ? "R" : null;
      const ptrs = g.kind === "dial" ? (g.needle ? [g.needle] : []) : g.kind === "columns" ? g.cols.filter(c => c.tag === tag).flatMap(c => c.pointers) : g.pointers.filter(p => !tag || p.tag === tag || p.tag === null);
      R.check("FAIL-X", !ptrs.length, `${f} ${sc.engine[f]}: the ${k} gauge still has a pointer`, "pointer");
    }
    // The red X across the instrument (or its readout's row).
    const boxes = gk.map(k => G[k]).filter(Boolean).map(g => g.kind === "columns" ? g.cols[0].box : g.box);
    for (const k of rk) { const r = ro[k] ?? (k === "volts" ? ro.volts : null); if (r?.label && !gk.length) boxes.push({ x: r.label.x, y: r.label.y, w: 140, h: r.label.h }); }
    for (const b of boxes) R.check("FAIL-X", redX(shapes, b), `${f} ${sc.engine[f]}: no red X across its instrument`, "x");
  }
}

// LEAN: the selected cylinder (the highlighted number), its readouts, the bars' order, CYL SLCT stepping.
function lean(O, sc, R, profile) {
  const { texts: T, shapes, ro } = O;
  const rowsOf = T.filter(t => /^[1-4]$/.test(t.text));
  const groups = [];
  for (const t of rowsOf) { const g = groups.find(g => level(g[0], t)); if (g) g.push(t); else groups.push([t]); }
  const numRows = groups.filter(g => g.length === 4).map(g => g.sort((a, b) => a.cx - b.cx)).sort((a, b) => a[0].cy - b[0].cy);
  if (!sc.cylinders) {
    for (const k of ["egtCyl", "chtCyl"]) R.check("READ-CYL", !ro[k]?.value, `no cylinder data, but ${k} reads ${ro[k]?.value?.text}`, "nodata");
    return;
  }
  R.check("LEAN-SEL", numRows.length === 2, `${numRows.length} row(s) of cylinder numbers 1 to 4, expected 2 (under the EGT and the CHT graphs)`, "rows");
  if (!numRows.length) return;
  const sel = numRows.map(r => r.filter(t => highlighted(t)).map(t => +t.text));
  R.check("LEAN-SEL", sel.every(s => s.length === 1) && sel.every(s => s[0] === sel[0][0]), `selected cylinder numbers ${JSON.stringify(sel)}, expected one, the same under each graph`, "one");
  const s = sel[0][0];
  if (!s) return;
  const presses = sc.presses ?? 0;
  const hottest = sc.cylinders.reduce((b, c, i) => (c.egt > sc.cylinders[b].egt ? i : b), 0) + 1;
  const acc = ACC.get(sc.seed + sc.kind);
  if (!presses) acc.leanStart = s;
  if (!presses && profile === "classic") R.check("LEAN-DEFAULT", s === hottest, `cylinder ${s} selected at first, the hottest is ${hottest} (EGTs ${sc.cylinders.map(c => c.egt)})`, "hottest");
  if (presses) R.check("LEAN-SEL", s === ((acc.leanStart - 1 + presses) % 4) + 1, `after ${presses} CYL SLCT press(es) from cylinder ${acc.leanStart}, cylinder ${s} is selected`, "cycle");
  const cyl = sc.cylinders[s - 1];
  for (const [k, f] of [["egtCyl", "egt"], ["chtCyl", "cht"]]) {
    const t = ro[k]?.value;
    if (!R.check("READ-CYL", t, `no ${k} readout`, k)) continue;
    R.check("READ-CYL", t.text === String(cyl[f]), `${k} reads ${t.text}, cylinder ${s}'s is ${cyl[f]}`, k);
    if (f === "cht") { const exp = bandColor("cht", cyl.cht); const shown = colorName(t.color); if (exp) R.form(profile === "classic" ? "COLOR" : "COLOR-NXI", shown === exp, { key: "cht", v: cyl.cht, exp, shown, page: "LEAN" }, `CHT ${t.text} reads ${shown}, expected ${exp}`, "lean"); }
  }
  // Bars: filled shapes in each cylinder's column (not a number's highlight box), the upper graph EGT and the lower
  // CHT: split where their bottoms are farthest apart.
  // All bars of a graph have one width: shapes of another width in the column (a pointer) are not bars.
  const cand = numRows[0].map(t => shapes.filter(sh => sh.shown && inStrip(O.strip, sh) && sh.fill && colorName(sh.fill) !== "black" && sh.w > 8 && sh.w < 45 && sh.h > 0.5 && Math.abs(sh.cx - t.cx) < 8 && !T.some(u => u.cx > sh.x && u.cx < sh.x + sh.w && u.cy > sh.y && u.cy < sh.y + sh.h)));
  const widths = cand.flat().map(b => Math.round(b.w)), mode = widths.sort((a, b) => widths.filter(w => w === b).length - widths.filter(w => w === a).length)[0];
  const bars = cand.map(col => col.filter(b => Math.abs(b.w - mode) <= 1));
  const bottoms = bars.flat().map(b => b.y + b.h).sort((a, b) => a - b);
  let cut = null, gap = 0;
  for (let i = 1; i < bottoms.length; i++) if (bottoms[i] - bottoms[i - 1] > gap) { gap = bottoms[i] - bottoms[i - 1]; cut = (bottoms[i] + bottoms[i - 1]) / 2; }
  if (!R.check("LEAN-BARS", cut !== null && gap > 20, "the EGT and CHT bar graphs cannot be told apart", "graphs")) return;
  for (const [f, upper] of [["egt", true], ["cht", false]]) {
    const hs = bars.map(col => col.filter(b => (b.y + b.h < cut) === upper).sort((a, b) => b.h - a.h)[0]?.h ?? 0);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++)
      if (sc.cylinders[i][f] > sc.cylinders[j][f] + 15) R.check("LEAN-BARS", hs[i] > hs[j], `${f.toUpperCase()} bar ${i + 1} (${sc.cylinders[i][f]}) is ${hs[i].toFixed(1)} px, not taller than bar ${j + 1} (${sc.cylinders[j][f]}, ${hs[j].toFixed(1)} px)`, f);
  }
}
