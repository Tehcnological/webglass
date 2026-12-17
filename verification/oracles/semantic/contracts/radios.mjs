// Semantic contract: the NAV and COM frequency boxes across the top of every display, on both profiles, PFD and MFD.
//
// Sources (Nav III 190-00498-08 Rev. A unless noted):
//   pp.100-101 and Figure 4-1: the NAV box shows standby and active fields, the active of the NAV radio selected for
//     navigation in green; the COM box shows active and standby, the selected transceiver's active in green; the light
//     blue tuning box and the transfer arrow mark the radio the knobs tune; NAV1 above NAV2, COM1 above COM2; in the
//     NAV box the standby is left of the active and the station identifier right of it, in the COM box the active is
//     left of the standby.
//   p.103 and Figure 4-3: standby fields are white; both COM actives white when neither transceiver is selected.
//   p.100 (items 2, 3, 6, 7): the transfer keys swap standby and active; the large knobs tune MHz, the small kHz; a
//     push moves the tuning box to the other radio.
//   p.110: COM tuning in 25-kHz steps, 118.000 to 136.975 MHz (the default spacing). AIM 1-1-3/1-1-9: the VOR and
//     localizer band 108.00 to 117.95 MHz in 50-kHz steps.
//   Figure 1-13: a red X over a failed NAV or COM field (GIA 63W).

import { colorName, boxAround } from "../read.mjs";
import { observeShapes, pathPoints } from "../observe.mjs";
import { rng } from "../scenario.mjs";

export const assertions = [
  { id: "RAD-FIELDS", evidence: "independent", text: "Each radio's active and standby frequencies show in its row: NAV standby left of active, COM active left of standby; NAV1 above NAV2, COM1 above COM2; NAV to two decimals, COM to three", source: "Nav III Figures 4-1, 4-3" },
  { id: "RAD-ID", evidence: "independent", text: "A NAV radio's station identifier shows to the right of its active frequency", source: "Nav III Figure 4-1 (117.80 TOP)" },
  { id: "RAD-GREEN", evidence: "independent", text: "Only the selected NAV radio's active (none when GPS is the source) and the selected COM transceiver's active are green; standbys are white", source: "Nav III pp.101, 103" },
  { id: "RAD-STBY-NXI", evidence: "independent", text: "NXi: the standby frequency in the tuning box is white, the other standby gray", source: "NXi 190-02177-00 pp.96 (COM), 101 (NAV)" },
  { id: "RAD-BOX", evidence: "independent", text: "One NAV standby and one COM standby are in the light blue tuning box: the radio the knobs tune", source: "Nav III p.100, Figure 4-3" },
  { id: "RAD-XFER", evidence: "independent", text: "The transfer key swaps the tuned radio's standby and active", source: "Nav III p.100 items 2, 7" },
  { id: "RAD-TUNE", evidence: "independent", text: "The large knob tunes the standby's MHz, the small knob its kHz: 50 kHz a click for NAV, 25 kHz for COM", source: "Nav III p.100 items 3, 6; p.110; AIM 1-1-3" },
  { id: "RAD-TOGGLE", evidence: "independent", text: "Pushing the knob moves the tuning box to the other radio, whose standby the knobs then tune", source: "Nav III p.100 items 3, 6" },
  { id: "RAD-FAIL", evidence: "independent", text: "A failed NAV or COM radio's field is crossed with a red X, over that radio's own row", source: "Nav III Figure 1-13" },
  { id: "RAD-FAIL-BLANK", evidence: "requirement", text: "A failed radio's frequencies are no longer readable", source: "Interpretation of Nav III Figure 1-13 (the figure's crossed fields show no values); a failed receiver's data is invalid" },
];

// Findings for the NXi standby colors: README states the untuned standby is gray on the NXi (NXi guide PDF 21, 118);
// the Nav III guide says white. Profile difference, not a finding: the NXi standby color is not checked.
export const FINDINGS = [
  { id: "SEM-R2", assertion: "RAD-STBY-NXI", field: "nav1-standby", profiles: ["nxi"], waive: true, text: "NXi: the NAV standby outside the tuning box is white, where the guide makes it gray (NXi p.101)" },
  { id: "SEM-R2", assertion: "RAD-STBY-NXI", field: "nav2-standby", profiles: ["nxi"], waive: true, text: "NXi: the NAV standby outside the tuning box is white, where the guide makes it gray (NXi p.101)" },
  { id: "SEM-R1", assertion: "RAD-FAIL-BLANK", profiles: ["classic"], waive: true, text: "Classic: a failed radio's frequencies stay readable under its red X (the NXi blanks them)" },
];

const navF = v => v.toFixed(2), comF = v => v.toFixed(3);
const navOk = v => v >= 108 && v <= 117.95, comOk = v => v >= 118 && v <= 136.975;

export function scenario(seed, { unit = "PFD" } = {}) {
  const r = rng(seed);
  // Away from the band edges, so a few clicks never wrap (wrapping is not given by the guides).
  const nav = () => +(r.int(1, 8) + 108 + r.int(0, 19) * 0.05).toFixed(2);
  const com = () => +(r.int(1, 16) + 118 + r.int(0, 39) * 0.025).toFixed(3);
  const used = new Set();
  const uniq = f => { let v; do v = f(); while (used.has(v)); used.add(v); return v; };
  const radios = {
    nav1: { active: uniq(nav), standby: uniq(nav), id: r.chance(0.7) ? "Q" + String.fromCharCode(65 + r.int(0, 25)) + String.fromCharCode(65 + r.int(0, 25)) : "" },
    nav2: { active: uniq(nav), standby: uniq(nav), id: r.chance(0.7) ? "W" + String.fromCharCode(65 + r.int(0, 25)) + String.fromCharCode(65 + r.int(0, 25)) : "" },
    com1: { active: uniq(com), standby: uniq(com) }, com2: { active: uniq(com), standby: uniq(com) },
  };
  return {
    seed, unit, radios,
    cdiSource: r.pick(["GPS", "NAV1", "NAV2"]), comMic: r.pick([undefined, 1, 2, null]), // README: comMic 1 (default), 2 or null for neither
    navClicks: { inner: r.pick([1, 2, -1, -3]), outer: r.pick([1, -1, 2]) }, comClicks: { inner: r.pick([1, 3, -2]), outer: r.pick([1, -2]) },
    fail: unit === "PFD" ? r.pick(["nav1", "nav2", "com1", "com2"]) : null,
  };
}

export function state(sc) {
  return { radios: structuredClone(sc.radios), cdiSource: sc.cdiSource, ...(sc.comMic !== undefined ? { comMic: sc.comMic } : {}), heading: 90, ias: 100, alt: 3000, failed: {} };
}

// The model through the walk: which radio of each kind the knobs tune (NAV1 and COM1 at start, Nav III Figure 4-1).
export function walk(sc) {
  const steps = [
    { inputs: [{ control: "NAV_FREQ_TRANSFER", value: 1 }], what: "NAV transfer", op: ["nav", "xfer"] },
    { inputs: Array(Math.abs(sc.navClicks.inner)).fill({ control: "NAV_INNER", value: Math.sign(sc.navClicks.inner) }), what: `NAV small knob ${sc.navClicks.inner}`, op: ["nav", "inner", sc.navClicks.inner] },
    { inputs: Array(Math.abs(sc.navClicks.outer)).fill({ control: "NAV_OUTER", value: Math.sign(sc.navClicks.outer) }), what: `NAV large knob ${sc.navClicks.outer}`, op: ["nav", "outer", sc.navClicks.outer] },
    { inputs: [{ control: "NAV_TOGGLE", value: 1 }], what: "NAV knob push", op: ["nav", "toggle"] },
    { inputs: Array(Math.abs(sc.navClicks.inner)).fill({ control: "NAV_INNER", value: Math.sign(sc.navClicks.inner) }), what: `NAV small knob ${sc.navClicks.inner} on the other radio`, op: ["nav", "inner", sc.navClicks.inner] },
    { inputs: [{ control: "COM_FREQ_TRANSFER", value: 1 }], what: "COM transfer", op: ["com", "xfer"] },
    { inputs: Array(Math.abs(sc.comClicks.inner)).fill({ control: "COM_INNER", value: Math.sign(sc.comClicks.inner) }), what: `COM small knob ${sc.comClicks.inner}`, op: ["com", "inner", sc.comClicks.inner] },
    { inputs: Array(Math.abs(sc.comClicks.outer)).fill({ control: "COM_OUTER", value: Math.sign(sc.comClicks.outer) }), what: `COM large knob ${sc.comClicks.outer}`, op: ["com", "outer", sc.comClicks.outer] },
    { inputs: [{ control: "COM_TOGGLE", value: 1 }], what: "COM knob push", op: ["com", "toggle"] },
  ];
  if (sc.fail) steps.push({ set: { failed: { [sc.fail]: true } }, what: `${sc.fail} failed`, op: ["fail", sc.fail] });
  return steps;
}

function apply(m, op) {
  const [kind, what, n] = op;
  if (kind === "fail") { m.failed = what; return; }
  const key = kind + m[kind], r = m.radios[key];
  if (what === "xfer") [r.active, r.standby] = [r.standby, r.active];
  else if (what === "toggle") m[kind] = m[kind] === 1 ? 2 : 1;
  else {
    const kHz = kind === "nav" ? 0.05 : 0.025;
    const mhz = Math.floor(r.standby + 1e-9), frac = +(r.standby - mhz).toFixed(3);
    r.standby = what === "inner" ? +(mhz + (frac + n * kHz)).toFixed(3) : +(mhz + n + frac).toFixed(3);
  }
}

export function check(texts, sc, page, profile, R, _sel, d, step) {
  if (!step) sc.model = { radios: structuredClone(sc.radios), nav: 1, com: 1, failed: null };
  else apply(sc.model, step.op);
  const m = sc.model;
  const ctx = step ? ` after ${step.what}` : "";
  const { width: W, height: H } = d.svg.getBoundingClientRect();
  const freqText = (key, v) => (key.startsWith("nav") ? navF(v) : comF(v));
  const find = (key, v) => texts.filter(t => t.text === freqText(key, v));
  const shapes = observeShapes(d.svg);
  const rows = {};
  for (const key of ["nav1", "nav2", "com1", "com2"]) {
    const r = m.radios[key];
    if (key.startsWith("nav") ? !navOk(r.standby) || !navOk(r.active) : !comOk(r.standby) || !comOk(r.active)) continue; // never by construction
    const failed = m.failed === key;
    // The radio boxes run across the top (Nav III Figure 4-1): their rows lie in the top eighth of the unit, bezel
    // included (measured 0.09 at most), so a same-format frequency elsewhere (a NRST frequency box) is not taken.
    const left = key.startsWith("nav"), side = t => (left ? t.cx < W / 2 : t.cx > W / 2) && t.cy < H * 0.125;
    const act = find(key, r.active).filter(side), stb = find(key, r.standby).filter(side);
    if (failed) {
      // The X over this radio's own row (where its frequencies were read before the failure): red strokes running
      // both diagonals across that row; and its frequencies no longer readable.
      const row = m.rowBox?.[key];
      const red = shapes.filter(s => s.shown && colorName(s.stroke ?? s.fill) === "red" && side(s) && (!row || (Math.abs(s.cy - row.cy) < row.h * 0.35 && s.x < row.x1 && s.x + s.w > row.x0)) && s.legible);
      const signs = new Set(red.flatMap(s => { const p = pathPoints(d.svg, s.el, 24), out = []; for (let i = 1; i < p.length; i++) { const dx = p[i].x - p[i - 1].x, dy = p[i].y - p[i - 1].y; if (Math.abs(dx) > 1 && Math.abs(dy) > 0.5) out.push(Math.sign(dx * dy)); } return out; }));
      R.check("RAD-FAIL", row && signs.size === 2, `${key} failed: no red X crossing its own row${ctx}`, key);
      R.check("RAD-FAIL-BLANK", !act.length && !stb.length, `${key} failed, but its frequencies still read ${[...act, ...stb].map(t => t.text)}${ctx}`, key);
      continue;
    }
    if (!R.check("RAD-FIELDS", act.length && stb.length, `${key}: active ${freqText(key, r.active)} ${act.length ? "" : "missing"} / standby ${freqText(key, r.standby)} ${stb.length ? "" : "missing"}${ctx}`, key)) continue;
    // The pair level with each other.
    const pair = act.flatMap(a => stb.filter(s => Math.abs(s.cy - a.cy) < a.h * 0.5).map(s => [a, s]))[0];
    if (!R.check("RAD-FIELDS", pair, `${key}: active and standby not on one row${ctx}`, key)) continue;
    const [a, s] = pair;
    rows[key] = a.cy;
    (m.rowBox ??= {})[key] = { cy: a.cy, h: Math.max(a.h, s.h), x0: Math.min(a.x, s.x), x1: Math.max(a.x + a.w, s.x + s.w) };
    R.check("RAD-FIELDS", left ? s.cx < a.cx : a.cx < s.cx, `${key}: ${left ? "standby not left of active" : "active not left of standby"}${ctx}`, key + "-order");
    // Colors.
    const selNav = sc.cdiSource === "NAV1" ? "nav1" : sc.cdiSource === "NAV2" ? "nav2" : null;
    const selCom = sc.comMic === null ? null : "com" + (sc.comMic ?? 1); // both white for neither (Nav III p.103)
    const greenWanted = left ? key === selNav : key === selCom;
    R.check("RAD-GREEN", (colorName(a.color) === "green") === greenWanted, `${key} active ${a.text} is ${colorName(a.color)}, expected ${greenWanted ? "green" : "not green"}${ctx}`, key);
    if (profile === "classic") R.check("RAD-GREEN", colorName(s.color) === "white", `${key} standby ${s.text} is ${colorName(s.color)}, expected white${ctx}`, key + "-standby");
    // NXi (pp.96, 101): the standby in the tuning box white, the other standby gray.
    else { const want = (left ? "nav" + m.nav : "com" + m.com) === key ? "white" : "gray"; R.check("RAD-STBY-NXI", colorName(s.color) === want, `${key} standby ${s.text} is ${colorName(s.color)}, expected ${want}${ctx}`, key + "-standby"); }
    // The tuning box.
    const tuned = (left ? "nav" + m.nav : "com" + m.com) === key;
    const box = boxAround(shapes, s, "cyan");
    R.check(step?.op?.[1] === "toggle" ? "RAD-TOGGLE" : "RAD-BOX", !!box === tuned, `${key} standby ${s.text} ${tuned ? "not in" : "in"} the tuning box${ctx}`, key);
    if (left && m.radios[key].id) R.check("RAD-ID", texts.some(t => t.text === m.radios[key].id && Math.abs(t.cy - a.cy) < a.h * 0.6 && t.cx > a.cx), `${key} identifier ${m.radios[key].id} not right of its active${ctx}`, key);
  }
  if (rows.nav1 !== undefined && rows.nav2 !== undefined) R.check("RAD-FIELDS", rows.nav1 < rows.nav2, `NAV1 not above NAV2${ctx}`, "nav-rows");
  if (rows.com1 !== undefined && rows.com2 !== undefined) R.check("RAD-FIELDS", rows.com1 < rows.com2, `COM1 not above COM2${ctx}`, "com-rows");
  // Attribute value mismatches after a control to that control's assertion.
  if (step && R.errors.length) for (const e of R.errors) if (e.id === "RAD-FIELDS" && !e.retagged) { const op = step.op[1]; e.id = op === "xfer" ? "RAD-XFER" : op === "inner" || op === "outer" ? "RAD-TUNE" : e.id; e.retagged = true; }
}
