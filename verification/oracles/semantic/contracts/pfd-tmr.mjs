// Semantic contract: the PFD's Timer/References window and the speed references it puts on the airspeed tape, on
// both profiles (Nav III pp.50-51, Figure 2-5; NXi pp.46-47).
//   - Glide, Vr, Vx and Vy each show their speed in knots and an ON/OFF flag.
//   - With the cursor on a speed, the small FMS knob changes it; a speed changed from its default shows an asterisk.
//   - With the cursor on a flag, clockwise turns it ON, counterclockwise OFF.
//   - A speed whose flag is ON is marked to the right of the airspeed scale, at that speed.
//   - The window's menu turns all flags on or off, or restores the default speeds.

import { readTape, joinAdjacent } from "./pfd.mjs";
import { highlighted, colorName } from "../read.mjs";
import { observeTexts } from "../observe.mjs";
import { rng } from "../scenario.mjs";

export const assertions = [
  { id: "TMR-ROWS", evidence: "independent", text: "Each speed reference shows its label, its speed in knots and its ON/OFF flag", source: "Nav III Figure 2-5 (GLIDE 65KT ON); NXi pp.46-47" },
  { id: "TMR-EDIT", evidence: "independent", text: "The small FMS knob on a speed changes it by one knot a click; a changed speed shows an asterisk", source: "Nav III p.51 steps 3 (asterisk)" },
  { id: "TMR-FLAG", evidence: "independent", text: "The small FMS knob on a flag: clockwise ON, counterclockwise OFF", source: "Nav III p.51 step 5" },
  { id: "TMR-DIR", evidence: "independent", text: "The timer shows its counting direction, UP by default; the small FMS knob on it selects UP or DN", source: "Nav III Figure 2-5 (TIMER 00:00:00 UP START?); the knob selecting UP or DN as for the generic timer, p.42" },
  { id: "TMR-TAG", evidence: "independent", text: "A speed whose flag is ON is marked beside the airspeed scale at that speed; one that is OFF is not", source: "Nav III p.50 (displayed to the right of the airspeed scale); Figure 2-3" },
  { id: "TMR-MENU", evidence: "independent", text: "The menu's All References On and Off set every flag; Restore Defaults puts back the default speeds without asterisks", source: "Nav III p.51" },
  { id: "TMR-LETTER", evidence: "requirement", text: "The tag's letter: G (glide), R, X, Y", source: "Nav III Figure 2-3 shows tags; the letters are read from the speeds' names" },
];

export const FINDINGS = [
  { id: "SEM-P4", assertion: "TMR-MENU", profiles: ["classic", "nxi"], waive: true, text: "With the Timer/References window open, MENU opens the PFD setup menu, not the window's menu (All References On, All References Off, Restore Defaults, Nav III p.51)" },
  { id: "SEM-P5", assertion: "TMR-FLAG", field: "direction", profiles: ["classic", "nxi"], accept: true, text: "The small FMS knob toggles a speed's flag on every click in either direction, where the guide turns it ON clockwise and OFF counterclockwise (Nav III p.51)" },
];

const NAMES = ["Vglide", "Vr", "Vx", "Vy"];
const MENU = ["All References On", "All References Off", "Restore Defaults"];
const LABEL = { Vglide: /^(GLIDE|VG)$/i, Vr: /^VR$/i, Vx: /^VX$/i, Vy: /^VY$/i };
const LETTER = { Vglide: "G", Vr: "R", Vx: "X", Vy: "Y" };

export function scenario(seed) {
  const r = rng(seed);
  const vspeeds = { Vr: r.int(45, 60), Vx: r.int(55, 70), Vy: r.int(68, 85), Vglide: r.int(60, 75) };
  const on = Object.fromEntries(NAMES.map(n => [n, r.chance(0.5)]));
  return {
    seed, vspeeds, on, ias: +r.between(45, 95).toFixed(1),
    outer: r.int(1, 14), inner: r.pick([1, 2, 3, -1, -2]), menu: r.pick(["All References On", "All References Off", "Restore Defaults"]),
  };
}

export const options = sc => ({ vspeeds: sc.vspeeds });
export function state(sc) {
  return { pitch: 0, roll: 0, vsi: 0, ias: sc.ias, iasTrend: 0, tas: sc.ias, alt: 3000, altTrend: 0, heading: 90, failed: {}, vspeedsOn: sc.on };
}

// Each speed's row in the window: its label run, its speed (with or without an asterisk) and its flag, read level.
export function readRows(texts) {
  const out = {};
  const runs = joinAdjacent(texts.filter(t => Math.abs(t.rotate) < 1));
  for (const n of NAMES) {
    // A label alone, or a label run that carries the speed too ("GLIDE 68KT").
    const lab = texts.find(t => LABEL[n].test(t.text) || LABEL[n].test(t.text.split(/\s+/)[0]) && /\d+\s*KT\*?$/i.test(t.text));
    if (!lab) continue;
    const level = texts.filter(t => Math.abs(t.cy - lab.cy) < lab.h * 0.5 && t.x >= lab.x).sort((a, b) => a.x - b.x);
    const joined = runs.filter(t => Math.abs(t.cy - lab.cy) < lab.h * 0.5 && t.x >= lab.x);
    const speedRun = [lab, ...level, ...joined].map(t => ({ t, m: /(\d+)\s*KT\s*(\*)?$/i.exec(t.text) ?? /^(\d+)(\*)?$/.exec(t.text) })).find(x => x.m && (x.t !== lab || /KT/i.test(x.t.text)));
    const star = speedRun && (speedRun.m[2] === "*" || level.some(t => t.text === "*" && t.x > speedRun.t.x && t.x < speedRun.t.x + speedRun.t.w + lab.h));
    const flag = level.find(t => /^(ON|OFF)$/i.test(t.text));
    out[n] = { label: lab, speed: speedRun ? +speedRun.m[1] : null, speedRun: speedRun?.t, star: !!star, flag: flag ? flag.text.toUpperCase() === "ON" : null, flagRun: flag };
  }
  return out;
}

export function walk(sc) {
  return [
    { inputs: Array(sc.outer).fill({ control: "FMS_OUTER", value: 1 }), what: `large knob ${sc.outer} clicks`, kind: "move" },
    { inputs: Array(Math.abs(sc.inner)).fill({ control: "FMS_INNER", value: Math.sign(sc.inner) }), what: `small knob ${sc.inner} clicks`, kind: "edit" },
    { inputs: [{ control: "MENU", value: 1 }], what: "MENU", kind: "menu-open" },
    // The menu's options in the guide's order (Nav III Figure 2-5): the first is highlighted, the knob moves down.
    { inputs: [...Array(MENU.indexOf(sc.menu)).fill({ control: "FMS_INNER", value: 1 }), { control: "ENT", value: 1 }], what: `menu: ${sc.menu}`, kind: "menu", menu: sc.menu },
  ];
}

// The expected references, carried through the walk: { speed, on, star } per name. The edit step decides what the
// highlighted field was from the display (which field the large knob reaches is not given by the guides).
export function check(texts, sc, page, profile, R, _sel, d, step) {
  const rows = readRows(texts);
  if (!step) { sc.model = Object.fromEntries(NAMES.map(n => [n, { speed: sc.vspeeds[n], on: sc.on[n], star: false }])); sc.focus = null; sc.dirUp = true; }
  // The timer's counting direction (Nav III Figure 2-5: TIMER 00:00:00 UP START?; p.42: the small knob selects UP or DN).
  const dirRun = timerDir(texts);
  if (step?.kind === "move") {
    sc.focus = NAMES.flatMap(n => [[n, "speed", rows[n]?.speedRun], [n, "flag", rows[n]?.flagRun]]).find(([, , t]) => t && highlighted(t)) ?? (dirRun && highlighted(dirRun) ? ["timer", "dir", dirRun] : null);
    return;
  }
  if (step?.kind === "edit" && sc.focus?.[1] === "dir" && Math.abs(sc.inner) % 2) sc.dirUp = !sc.dirUp;
  if (step?.kind === "edit" && sc.focus && sc.focus[1] !== "dir") {
    const [n, field] = sc.focus, m = sc.model[n];
    if (field === "speed") { m.speed += sc.inner; m.star = m.speed !== sc.vspeeds[n]; }
    else { m.toggled = Math.abs(sc.inner) % 2 ? !m.on : m.on; m.on = sc.inner > 0; m.flagEdit = true; }
  }
  if (step?.kind === "menu-open") return;
  if (step?.kind === "menu") for (const n of NAMES) {
    const m = sc.model[n];
    if (step.menu === "All References On") m.on = true;
    else if (step.menu === "All References Off") m.on = false;
    else { m.speed = sc.vspeeds[n]; m.star = false; }
  }
  for (const n of NAMES) {
    const row = rows[n], m = sc.model[n];
    if (!R.check(step?.kind === "menu" ? "TMR-MENU" : "TMR-ROWS", row, `no ${n} row in the window${step ? " after " + step.what : ""}`, n)) continue;
    const id = step?.kind === "menu" ? "TMR-MENU" : step?.kind === "edit" && sc.focus?.[0] === n ? (sc.focus[1] === "speed" ? "TMR-EDIT" : "TMR-FLAG") : "TMR-ROWS";
    R.check(id, row.speed === m.speed, `${n} shows ${row.speed}KT, expected ${m.speed}KT${step ? " after " + step.what : ""}`, n);
    const unread = () => d ? observeTexts(d.svg).filter(t => !t.legible && /^(ON|OFF)$/i.test(t.text) && Math.abs(t.cy - row.label.cy) < row.label.h * 0.6).map(t => `${t.text}: ${t.why}`).join("; ") : "";
    const flagMsg = `${n} flag ${row.flag === null ? `missing (unread: ${unread()})` : row.flag ? "ON" : "OFF"}, expected ${m.on ? "ON" : "OFF"}`;
    if (m.flagEdit && id === "TMR-FLAG") {
      // SEM-P5's form: toggled once per click. When the display shows it, carry on from what it shows.
      if (R.form("TMR-FLAG", row.flag === m.on, row.flag === m.toggled && row.flag !== m.on, flagMsg, "direction") && row.flag !== m.on) m.on = row.flag;
      m.flagEdit = false;
    } else R.check(id === "TMR-EDIT" ? "TMR-ROWS" : id, row.flag === m.on, flagMsg, n);
    R.check(id === "TMR-FLAG" ? "TMR-ROWS" : id, row.star === m.star, `${n} ${m.star ? "lacks" : "shows"} the changed-speed asterisk`, n + "-star");
  }
  if (step?.kind !== "menu") R.check(step?.kind === "edit" && sc.focus?.[1] === "dir" ? "TMR-DIR" : "TMR-ROWS", dirRun && /^(UP|DN)$/i.test(dirRun.text) && (dirRun.text.toUpperCase() === "UP") === sc.dirUp, `timer direction reads ${dirRun?.text ?? "nothing"}, expected ${sc.dirUp ? "UP" : "DN"}${step ? " after " + step.what : ""}`, "timer-dir");
  checkTags(texts, sc, R, step?.kind === "menu" ? "TMR-MENU" : "TMR-TAG");
}

// The timer row's direction field: the UP/DN run level with the TIMER label.
function timerDir(texts) {
  const lab = texts.find(t => /^TIMER$/i.test(t.text));
  return lab ? texts.find(t => /^(UP|DN)$/i.test(t.text) && Math.abs(t.cy - lab.cy) < lab.h * 0.5 && t.x > lab.x) : null;
}

function checkTags(texts, sc, R, id) {
  const W = Math.max(...texts.map(t => t.x + t.w));
  const asi = readTape(texts, { step: 10, region: t => t.cx < W * 0.34, span: 60 });
  if (!asi) return;
  const lo = asi.values[0] - 5, hi = asi.values.at(-1) + 5;
  for (const n of NAMES) {
    const m = sc.model[n];
    if (m.speed < lo || m.speed > hi || Math.abs(m.speed - sc.ias) < 8) continue; // off the tape, or under the readout
    if (NAMES.some(o => o !== n && sc.model[o].on && Math.abs(sc.model[o].speed - m.speed) < 4)) continue; // tags drawn over each other
    const y = asi.yAt(m.speed), tol = Math.abs(asi.b) * 1.5 + 2;
    const tag = texts.find(t => t.text === LETTER[n] && Math.abs(t.cy - y) < tol && t.x > asi.x && t.x < asi.right + asi.labelH * 4 && colorName(t.color) !== "none");
    R.check(id, m.on ? !!tag : !tag, `${n} (${m.speed} kt, ${m.on ? "ON" : "OFF"}): ${m.on ? "no" : "a"} ${LETTER[n]} tag beside the tape at ${m.speed} kt`, n);
  }
}
