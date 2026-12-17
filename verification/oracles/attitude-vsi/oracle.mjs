// Attitude and VSI oracle: expected values and relationships, each traced to a page or figure of a source in
// verification/sources.json. Derived from those documents only, never from this library's code or output.
// Pure data and pure functions: no DOM, no imports. Consumed by test/browser/oracle-attitude-vsi.mjs and
// verification/checks/oracle-independence.test.mjs.

export const SOURCES = {
  NAV3: "garmin-190-00498-08A", // G1000 Pilot's Guide for Cessna Nav III (Classic profile)
  NXI: "garmin-190-02177-00A", // G1000 NXi Pilot's Guide for the Cessna Nav III (NXi profile)
  DA40: "garmin-190-02257-00A", // G1000 NXi Pilot's Guide for the Diamond DA40NG (corroboration only)
  IFH: "faa-h-8083-15b", // FAA Instrument Flying Handbook
  PHAK: "faa-h-8083-25c", // FAA Pilot's Handbook of Aeronautical Knowledge
};

const ref = (source, page, note) => ({ source, page, ...(note ? { note } : {}) });

// Tolerances. Each is either sourced or marked as this oracle's choice.
export const TOL = {
  pitchDeg: { value: 0.5, ref: ref(SOURCES.IFH, "6-20", "pitch scale allows corrections with precision to approximately 1/2 degree") },
  rollDeg: { value: 1, ref: null, note: "oracle choice: one tenth of the smallest roll scale interval (10 degrees)" },
  vsiFpm: { value: 50, ref: null, note: "oracle choice: half the 100 fpm readout threshold, expressed on the scale" },
  units: { value: 0.5, ref: null, note: "oracle choice: half an SVG user unit, for 'does not move' and 'centered under'" },
  chevronDeg: { value: 1, ref: null, note: "oracle choice: where a chevron starts, allowing for its drawn outline" },
};

// Profile-specific facts. Where the two guides agree the value is repeated with both references.
export const PROFILES = {
  classic: {
    guide: SOURCES.NAV3,
    pitchLabelMax: 80, // "major pitch marks and numeric labels are shown for every 10 deg, up to 80 deg"
    pitchRef: ref(SOURCES.NAV3, "52", "Figure 2-6 and text"),
    attitudeFailText: "ATTITUDE FAIL", // Figure 1-13 shows the words in the red X; IFH Figure 7-73 too
    attitudeFailRef: [ref(SOURCES.NAV3, "17", "Figure 1-13"), ref(SOURCES.IFH, "7-58", "Figure 7-73")],
    vsBug: true, // AFCS section, Vertical Speed Mode
    vsBugRef: ref(SOURCES.NAV3, "448", "Vertical Speed Mode (VS)"),
  },
  nxi: {
    guide: SOURCES.NXI,
    pitchLabelMax: 90, // NXi: "up to 90 deg"
    pitchRef: ref(SOURCES.NXI, "48", "Figure 2-7 and text"),
    attitudeFailText: null, // Table 1-1 shows the red X with no words: nothing specified about text
    attitudeFailRef: [ref(SOURCES.NXI, "12", "Table 1-1")],
    vsBug: true,
    vsBugRef: ref(SOURCES.NXI, "348", "Vertical Speed Mode (VS), Figure 7-8"),
  },
};

// Pitch scale marks in signed degrees (0 is the horizon line, checked separately).
// Majors every 10 deg to the label limit; minors at intervening 5 deg to 25 below and 45 above;
// within 20 below to 20 above, minors every 2.5 deg. Nav III p.52, NXi p.48, DA40NG text identical to Nav III.
export function expectedPitchMarks(profile) {
  const max = PROFILES[profile].pitchLabelMax, set = new Set();
  for (let d = 10; d <= max; d += 10) set.add(d), set.add(-d);
  for (let d = 5; d <= 45; d += 10) set.add(d);
  for (let d = 5; d <= 25; d += 10) set.add(-d);
  for (let d = -17.5; d <= 17.5; d += 5) set.add(d);
  return [...set].sort((a, b) => a - b);
}
export const MAJOR_EVERY = 10;

// Roll scale: majors at 30 and 60, minors at 10, 20 and 45, both sides of the zero (an inverted white triangle).
// Nav III p.52, NXi p.48; IFH 6-20 and 6-24 list the same 10, 20, 30, 45 and 60 marks.
export const ROLL_TICKS = { major: [30, 60], minor: [10, 20, 45] };
export function expectedRollTicks() {
  return [...ROLL_TICKS.major, ...ROLL_TICKS.minor].flatMap(d => [d, -d]).sort((a, b) => a - b);
}

// Bank the short way round: 350 is 10 left. Plain angle arithmetic.
export function shortBank(roll) {
  if (!Number.isFinite(roll)) return NaN;
  const r = ((roll % 360) + 360) % 360;
  return r > 180 ? r - 360 : r;
}

// Screen rotation of the horizon, pitch scale and roll scale for a bank, in degrees with SVG's y-down sense
// (positive clockwise on screen). A right bank turns the horizon counterclockwise: the relationship of the
// symbol to the horizon bar is that of the aircraft to the real horizon (PHAK 8-18), and Nav III Figure 2-7 and
// IFH Figure 6-32 show a right bank with the horizon and the roll scale zero turned counterclockwise while the
// roll pointer stays at the top.
export function horizonScreenAngle(roll) {
  const b = shortBank(roll);
  return b === 0 ? 0 : -b;
}

// Smallest signed difference between two angles in degrees.
export function angleDiff(a, b) {
  const d = (((a - b) % 360) + 540) % 360 - 180;
  return d === -180 ? 180 : d;
}

// Unusual attitude declutter. Removal: pitch above +30, below -20, or bank beyond 65 (Nav III p.79, NXi p.70,
// DA40NG same). Restoration: the Garmin guides do not say; IFH 7-56 says the information reappears below 25 deg
// nose up, above 15 deg nose down and below 60 deg of bank. `prev` is whether the display was decluttered before.
export const DECLUTTER = {
  pitchUp: 30, pitchDown: -20, bank: 65,
  ref: [ref(SOURCES.NAV3, "79"), ref(SOURCES.NXI, "70")],
  restore: { pitchUp: 25, pitchDown: -15, bank: 60, ref: ref(SOURCES.IFH, "7-56") },
};
export function declutterExpected(pitch, roll, prev = false, attitudeValid = true) {
  // IFH 7-56: "When experiencing a failure of the AHRS unit, all unusual attitude protection is lost."
  if (!attitudeValid || !Number.isFinite(pitch) || !Number.isFinite(roll)) return false;
  const bank = Math.abs(shortBank(roll));
  if (pitch > DECLUTTER.pitchUp || pitch < DECLUTTER.pitchDown || bank > DECLUTTER.bank) return true;
  if (!prev) return false;
  const R = DECLUTTER.restore;
  return !(pitch < R.pitchUp && pitch > R.pitchDown && bank < R.bank);
}

// Red pitch warning chevrons point toward the horizon, starting at 50 deg above and 30 deg below it.
// Nav III p.79 Figure 2-41, NXi p.70 Figure 2-37; IFH 7-56 "positioned at 50 deg up".
export const CHEVRONS = { up: 50, down: -30, ref: [ref(SOURCES.NAV3, "79"), ref(SOURCES.NXI, "70"), ref(SOURCES.IFH, "7-56")] };

// IFH 7-55: the attitude indicator retains a portion of both sky and land at all times (the horizon line starts
// moving at about 47 deg up and 27 deg down so the other colour stays visible).
export const SKY_GROUND_ALWAYS = { ref: ref(SOURCES.IFH, "7-55", "Figures 7-69 and 7-70") };

// VSI. Fixed scale with labels at 1000 and 2000 fpm, minor ticks every 500 fpm. Digits appear in the pointer
// when the rate is greater than 100 fpm. Beyond 2000 fpm the pointer is at the edge of the tape and the rate
// appears inside the pointer. Nav III p.55, NXi p.51 (identical text). The DA40NG guide (p.54) has a 4000 fpm
// scale: it is another aircraft and does not apply to either profile here.
export const VSI = {
  labels: [1000, 2000], minorEvery: 500, range: 2000, readoutAbove: 100,
  ref: [ref(SOURCES.NAV3, "55"), ref(SOURCES.NXI, "51")],
  descentSignRef: ref(SOURCES.IFH, "6-23", "Figure 6-31 reads -500 in the pointer while descending at 500 fpm"),
};
export function vsiTicks() {
  const t = [];
  for (let v = VSI.minorEvery; v <= VSI.range; v += VSI.minorEvery) t.push(v, -v);
  return t.sort((a, b) => b - a);
}
export const isVsiMajor = v => VSI.labels.includes(Math.abs(v));
export function vsiReadoutShown(v) {
  return Number.isFinite(v) && Math.abs(v) > VSI.readoutAbove;
}
// The scale position the pointer indicates: the rate, held at the edge beyond the range.
export function vsiPointerTarget(v) {
  return Math.max(-VSI.range, Math.min(VSI.range, v));
}
// The readout value is specified only as "the rate". The guides give no rounding, so the oracle checks the
// number only for rates that are whole hundreds, which any rounding to 10, 25, 50 or 100 fpm leaves unchanged.
export function vsiReadoutValue(v) {
  return vsiReadoutShown(v) && v % 100 === 0 ? v : null;
}
// Vertical Speed Mode takes the current vertical speed to the nearest 100 fpm as its reference, shown above the
// VSI with a bug on the indicator. Nav III p.448, NXi p.348.
export function vsReference(v) {
  return Math.round(v / 100) * 100;
}

// Specification items: what each behavior is, where it comes from, and the browser checks (case names in
// test/browser/oracle-attitude-vsi.mjs, run once per profile) that cover it.
export const SPEC = [
  { id: "ATT-PITCH-SCALE", area: "attitude", profiles: ["classic", "nxi"], checks: ["pitch scale marks: majors every 10 deg to the label limit, minors per the guide, nothing else"],
    statement: "Pitch marks: majors with numeric labels every 10 deg up to the profile's limit (Classic 80, NXi 90); minors at intervening 5 deg to 25 below and 45 above; minors every 2.5 deg between -20 and +20. No other marks.",
    refs: [ref(SOURCES.NAV3, "52"), ref(SOURCES.NXI, "48"), ref(SOURCES.DA40, "51", "identical to Nav III")] },
  { id: "ATT-PITCH-READ", area: "attitude", profiles: ["classic", "nxi"], checks: ["pitch reading at the aircraft symbol equals pitch"],
    statement: "The pitch scale value at the point of the aircraft symbol equals the pitch. The horizon line is the scale's zero, so positive pitch moves the horizon below the symbol by the scale's spacing per degree.",
    refs: [ref(SOURCES.NAV3, "52", "the horizon line is part of the pitch scale"), ref(SOURCES.IFH, "6-20", "the point of the yellow chevron represents the nose"), ref(SOURCES.PHAK, "8-18")] },
  { id: "ATT-ROLL-SENSE", area: "attitude", profiles: ["classic", "nxi"], checks: ["bank rotates the horizon counterclockwise for right bank, about the symbol, the short way round"],
    statement: "A bank of b deg right rotates the horizon and pitch scale b deg counterclockwise on screen about the aircraft symbol; left bank clockwise. Bank reads the short way round.",
    refs: [ref(SOURCES.PHAK, "8-18"), ref(SOURCES.NAV3, "52", "Figure 2-7"), ref(SOURCES.IFH, "6-23", "Figure 6-32")] },
  { id: "ATT-ROLL-SCALE", area: "attitude", profiles: ["classic", "nxi"], checks: ["roll scale ticks at 10, 20, 30, 45 and 60 each side, majors longer, zero an inverted triangle"],
    statement: "Roll scale ticks at 10, 20, 30, 45 and 60 deg each side, majors (30, 60) longer than minors; zero is an inverted white triangle.",
    refs: [ref(SOURCES.NAV3, "52"), ref(SOURCES.NXI, "48"), ref(SOURCES.IFH, "6-20")] },
  { id: "ATT-ROLL-POINTER", area: "attitude", profiles: ["classic", "nxi"], checks: ["roll pointer stays at the top, the scale and its zero turn with the horizon, slip bar under the pointer"],
    statement: "The roll pointer (upright triangle) stays at the top; the roll scale and its zero rotate with the horizon, so bank is read where the pointer sits on the scale.",
    refs: [ref(SOURCES.NAV3, "52", "Figures 2-6 and 2-7"), ref(SOURCES.NXI, "48"), ref(SOURCES.IFH, "6-23", "Figure 6-32")],
    disagreement: "IFH 6-24 text: 'The roll index and the bank scale remain stationary at the top of the attitude indicator', while IFH Figure 6-32 and Nav III Figure 2-7 show the scale zero displaced in a bank. The figures are taken as the specification." },
  { id: "ATT-SLIP", area: "attitude", profiles: ["classic", "nxi"], checks: ["roll pointer stays at the top, the scale and its zero turn with the horizon, slip bar under the pointer", "attitude failure: red X, no sky, no pitch scale, no slip bar, level roll scale"],
    statement: "The slip/skid bar sits beneath the roll pointer and moves with it; it moves laterally like an inclinometer ball (one bar width per ball width, Nav III only): inside the turn in a slip, outside in a skid.",
    refs: [ref(SOURCES.NAV3, "52"), ref(SOURCES.NXI, "48"), ref(SOURCES.IFH, "6-24"), ref(SOURCES.PHAK, "8-18")],
    partial: "Lateral displacement is not checked: the README documents no slip/skid input in the public API." },
  { id: "ATT-DECLUTTER", area: "attitude", profiles: ["classic", "nxi"], checks: ["unusual attitude declutter at +30, -20 and 65 deg bank"],
    statement: "Past +30 or -20 deg pitch, or 65 deg bank, the listed PFD items (among them OAT and the barometric setting) are removed.",
    refs: [ref(SOURCES.NAV3, "79"), ref(SOURCES.NXI, "70")] },
  { id: "ATT-DECLUTTER-RESTORE", area: "attitude", profiles: ["classic", "nxi"], checks: ["declutter restores below 25 up, above 15 down, below 60 bank (IFH)"],
    statement: "Decluttered information reappears below 25 deg nose up, above 15 deg nose down, and below 60 deg bank.",
    refs: [ref(SOURCES.IFH, "7-56")], limitation: "IFH only; the Garmin guides give the removal thresholds and say nothing about restoration." },
  { id: "ATT-CHEVRONS", area: "attitude", profiles: ["classic", "nxi"], checks: ["red chevrons start at 50 deg up and 30 deg down and point to the horizon"],
    statement: "Red chevrons pointing toward the horizon, starting at 50 deg above and 30 deg below the horizon line.",
    refs: [ref(SOURCES.NAV3, "79"), ref(SOURCES.NXI, "70"), ref(SOURCES.IFH, "7-56")] },
  { id: "ATT-ROLL-EXTENSION", area: "attitude", profiles: ["classic", "nxi"], checks: [],
    statement: "Beyond 60 deg of bank a white line continues the roll index toward wings level.",
    refs: [ref(SOURCES.IFH, "7-56", "Figure 7-71")], unchecked: "No black-box way to tell the continuation line from the scale's own 60 deg end; not checked." },
  { id: "ATT-SKY-GROUND", area: "attitude", profiles: ["classic", "nxi"], checks: ["some sky and some ground stay visible at extreme pitch (IFH)"],
    statement: "A portion of both sky and ground stays visible at all pitch attitudes.",
    refs: [ref(SOURCES.IFH, "7-55")], limitation: "IFH only; not in the Garmin guides." },
  { id: "ATT-FAIL", area: "attitude", profiles: ["classic", "nxi"], checks: ["attitude failure: red X, no sky, no pitch scale, no slip bar, level roll scale", "no declutter without valid attitude"],
    statement: "Attitude failure: a large red X over the attitude indicator; no sky and ground, no pitch scale, no slip/skid indicator; the roll scale and aircraft symbol remain, the scale level; no unusual attitude declutter. Classic shows ATTITUDE FAIL.",
    refs: [ref(SOURCES.NAV3, "17", "Figure 1-13"), ref(SOURCES.NXI, "12", "Table 1-1"), ref(SOURCES.IFH, "7-56"), ref(SOURCES.IFH, "7-58", "Figure 7-73")] },
  { id: "VSI-SCALE", area: "vsi", profiles: ["classic", "nxi"], checks: ["VSI scale 1 and 2 thousand fpm with 500 fpm ticks; pointer indicates the rate, climb up"],
    statement: "Fixed scale labeled at 1000 and 2000 fpm each way (shown as 1 and 2), minor ticks every 500 fpm, climb up.",
    refs: [ref(SOURCES.NAV3, "55", "and Figure 2-11 p.56"), ref(SOURCES.NXI, "51"), ref(SOURCES.IFH, "6-23", "Figure 6-31")] },
  { id: "VSI-POINTER", area: "vsi", profiles: ["classic", "nxi"], checks: ["VSI scale 1 and 2 thousand fpm with 500 fpm ticks; pointer indicates the rate, climb up", "VSI pointer stays at the edge of the tape beyond 2000 fpm"],
    statement: "The pointer indicates the rate on the scale; beyond 2000 fpm it stays at the edge of the tape.",
    refs: [ref(SOURCES.NAV3, "55"), ref(SOURCES.NXI, "51")] },
  { id: "VSI-READOUT", area: "vsi", profiles: ["classic", "nxi"], checks: ["VSI digits only above 100 fpm, the rate with its sign"],
    statement: "Digits appear in the pointer only when the rate is greater than 100 fpm, including beyond 2000 fpm; descent rates carry a minus sign. Rounding is not specified.",
    refs: [ref(SOURCES.NAV3, "55"), ref(SOURCES.NXI, "51"), ref(SOURCES.IFH, "6-23", "Figure 6-31")] },
  { id: "VSI-FAIL", area: "vsi", profiles: ["classic", "nxi"], checks: ["VSI failure: red X, no pointer, no digits"],
    statement: "Vertical speed failure: a red X over the VSI, no pointer and no readout.",
    refs: [ref(SOURCES.NAV3, "17", "Figure 1-13"), ref(SOURCES.NXI, "12", "Table 1-1"), ref(SOURCES.IFH, "7-59", "Figure 7-74")] },
  { id: "VSI-BUG", area: "vsi", profiles: ["classic", "nxi"], checks: ["VS mode: reference to the nearest 100 fpm above the VSI and a bug at it"],
    statement: "In Vertical Speed Mode the reference (current rate to the nearest 100 fpm) is shown above the VSI, with a bug at that rate on the indicator.",
    refs: [ref(SOURCES.NAV3, "448"), ref(SOURCES.NXI, "348", "Figure 7-8")] },
];
