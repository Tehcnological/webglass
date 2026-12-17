// Semantic contract: the GFC 700 flight director and autopilot as the PFD shows them, on both profiles. The AFCS
// Status Box's annunciations, how keys and events change them, the references beside them and on the tapes, and the
// flight director's command bars (presence and geometry, read against the pitch ladder fitted here).
//
// Sources (sha256 in verification/sources.json):
//   Nav III 190-00498-08 Rev. A, Section 7: p.439 (keys: FD disabled with the AP engaged), p.441 Table 7-1 (flight
//     director activation), p.442 Figure 7-2 (status box: lateral armed, lateral active, AP, vertical active, reference,
//     vertical armed; armed white, active green), p.443 (command bars: a single magenta cue moving vertically for pitch
//     and banking for roll commands, removed with invalid attitude or past +30/-20 pitch or 65 bank; a mode's key
//     pressed again reverts to the default; an automatic transition flashes green for 10 s; lost data reverts to the
//     default with a flashing yellow annunciation that stops after 10 s, Figure 7-4), p.444 Table 7-2 (PIT 0.5 deg,
//     VS 100 fpm, FLC 1 kt; ALT nnnnn ft, VS nnnn fpm, FLC nnn kt; ALTS armed with PIT, VS, FLC), pp.445-449
//     (references at selection: pitch, altitude to 10 ft, vertical speed to 100 fpm, airspeed; ALTS capture flashing,
//     ALT at 50 ft flashing 10 s with the selected altitude as reference; ALT knob during capture reverts to PIT; VS
//     reference above the VSI, airspeed reference above the airspeed tape, Figures 7-6, 7-8, 7-9), pp.459-466
//     (Table 7-3 roll limit 22 deg, Table 7-4 roll hold, HDG turning toward the bug, NAV/APR/BC armed beyond one dot
//     and captured inside it, APR on a localizer arms GS), pp.467-468 (AP green, CWS white, manual disconnect flashing
//     yellow 5 s cancelled by AP DISC, automatic disconnect flashing red until acknowledged), p.79 (unusual attitudes
//     remove the AFCS annunciations and command bars).
//   NXi 190-02177-00 Rev. A, Section 7: pp.338-343, 344-349, 350-352, 367-368 (the same, Figures 7-2, 7-3, 7-4, 7-6,
//     7-8, 7-26 to 7-28).

import { colorName } from "../read.mjs";
import { pathPoints } from "../observe.mjs";
import { rng } from "../scenario.mjs";

export const assertions = [
  { id: "AF-LAYOUT", evidence: "independent", text: "The AFCS Status Box: lateral modes on the left (armed left of active), autopilot status in the middle field, vertical modes on the right (active, then its reference, then armed)", source: "Nav III Figure 7-2 (p.442); NXi Figure 7-2 (p.342)" },
  { id: "AF-COLOR", evidence: "independent", text: "Armed modes white, active modes green, references green, AP green", source: "Nav III pp.442-443, 467, Figures 7-2, 7-6; NXi pp.342-343, 367" },
  { id: "AF-ACTIVATE", evidence: "independent", text: "An initial press of FD, AP, ALT, VS, FLC, HDG, NAV, APR or BC activates the flight director in the modes Table 7-1 lists (ROL and PIT by default; ALT, VS, FLC, HDG, GPS/VOR/LOC, VAPP/LOC, BC in their own); NAV and APR need a valid signal, BC a localizer, VNV a VNV flight plan", source: "Nav III Table 7-1 (p.441); NXi Table 7-1 (p.341)" },
  { id: "AF-ALTS-ARM", evidence: "independent", text: "ALTS is armed (white) whenever PIT, VS or FLC is active", source: "Nav III p.446, Table 7-2; NXi p.346" },
  { id: "AF-GS-ARM", evidence: "independent", text: "APR on a localizer arms GS", source: "Nav III p.465 (Glideslope Mode is also armed automatically)" },
  { id: "AF-NAV-ARM", evidence: "independent", text: "NAV, APR or BC with the CDI beyond one dot arms the mode (white, left of the active ROL); within one dot it is captured", source: "Nav III pp.462, 464, 466; NXi p.352" },
  { id: "AF-REVERT", evidence: "independent", text: "Pressing the key of the active mode reverts that axis to its default (ROL or PIT); pressing another mode's key selects it", source: "Nav III p.443 (alternate action keys); NXi p.343" },
  { id: "AF-FD-KEY", evidence: "independent", text: "FD again turns the flight director off and removes the annunciations and command bars; with the autopilot engaged the FD key does nothing", source: "Nav III p.439, p.441; NXi p.338, p.341" },
  { id: "AF-REF", evidence: "independent", text: "References beside the active vertical mode: ALT the altitude to the nearest 10 ft in FT, VS the vertical speed to the nearest 100 fpm in FPM, FLC the airspeed in KT", source: "Nav III Table 7-2, pp.447-449; NXi Table 7-2, pp.347-349" },
  { id: "AF-VS-DIR", evidence: "independent", text: "The vertical speed reference shows its direction with an arrow (up for a climb, down for a descent) before the digits", source: "Nav III Figures 7-2, 7-8 (VS up-arrow 500FPM); NXi Figures 7-2, 7-3, 7-8" },
  { id: "AF-NOSE", evidence: "independent", text: "NOSE UP/DN change the PIT reference by 0.5 deg, the VS reference by 100 fpm and the FLC reference by 1 kt a press", source: "Nav III Table 7-2 (p.444); NXi Table 7-2 (p.344)" },
  { id: "AF-NOSE-DIR", evidence: "requirement", text: "NOSE UP lowers the FLC airspeed reference (checked on FLC; on PIT and VS, NOSE UP raising the reference is taken as given by the key's name)", source: "Interpretation: a nose-up pitch change slows the airplane; the guides give the increments only" },
  { id: "AF-TAPE-REF", evidence: "independent", text: "In FLC the airspeed reference shows in cyan above the airspeed tape (nnnKT); in VS the vertical speed reference shows in cyan above the vertical speed indicator", source: "Nav III pp.448-449, Figures 7-8, 7-9; NXi pp.348-349" },
  { id: "AF-CAPTURE", evidence: "independent", text: "Nearing the selected altitude the flight director captures it: ALTS green (flashing), ALT armed white, the selected altitude as the reference in FT; within 50 ft ALT green, flashing, with the selected altitude as reference; steady after 10 s", source: "Nav III p.446, Figure 7-6; p.447; NXi p.346" },
  { id: "AF-CAPTURE-WHEN", evidence: "requirement", text: "Capture has not begun 1000 ft from the selected altitude and has begun by 80 ft (the guides say only that ALTS comes as the aircraft nears and ALT at 50 ft)", source: "Interpretation of Nav III p.446" },
  { id: "AF-ALT-KNOB", evidence: "independent", text: "Changing the selected altitude during ALTS capture reverts to PIT with ALTS armed", source: "Nav III p.446; NXi p.346" },
  { id: "AF-NAV-CAPTURE", evidence: "independent", text: "An armed lateral mode captured moves to the active field in green and flashes; steady after 10 s", source: "Nav III p.443, p.472 (VOR flashes green); NXi p.343" },
  { id: "AF-LOST", evidence: "independent", text: "Loss of the navigation signal reverts the lateral axis to roll hold, wings level, with a flashing yellow annunciation in the active field naming the lost mode, which stops after 10 s leaving ROL green", source: "Nav III p.443, Figure 7-4 (VOR in yellow); NXi p.343, Figure 7-3 (GPS in yellow); Nav III p.460 note (reversion rolls wings level)" },
  { id: "AF-AP", evidence: "independent", text: "AP green in the middle field when engaged; CWS in white while control wheel steering is held", source: "Nav III pp.467-468, Figures 7-26, 7-27; NXi p.367" },
  { id: "AF-AP-MANUAL", evidence: "independent", text: "A manual disconnect (AP key or AP DISC) flashes AP yellow for 5 s; AP DISC cancels the flashing", source: "Nav III p.468, Figure 7-28; NXi p.368" },
  { id: "AF-AP-AUTO", evidence: "independent", text: "An automatic disconnect flashes AP red until acknowledged with AP DISC", source: "Nav III p.468, Figure 7-29; NXi p.368" },
  { id: "AF-FLASH", evidence: "requirement", text: "A flashing annunciation is seen both shown and not shown within 2.5 s; a steady one is shown throughout 1.15 s (the guides give no flash rate)", source: "Interpretation: what flashing means to a pilot watching" },
  { id: "AF-BARS", evidence: "independent", text: "The command bars are a magenta cue on the aircraft symbol, shown while the flight director is on and removed when it is off", source: "Nav III p.443, Figure 7-3; NXi p.343, Figure 7-4" },
  { id: "AF-BARS-UNDER", evidence: "independent", text: "The command bars do not override the aircraft symbol: they are drawn over at most 25% of either half of the symbol's yellow fill", source: "Nav III p.443; NXi p.343 (the 25% is this contract's tolerance for the shared apex and outlines)" },
  { id: "AF-BARS-DECLUTTER", evidence: "independent", text: "Past +30/-20 deg pitch or 65 deg bank the command bars and AFCS annunciations are removed; they return at a normal attitude", source: "Nav III p.443, p.79; NXi p.343" },
  { id: "AF-BARS-ATT", evidence: "independent", text: "With attitude invalid the command bars are removed and the flight director is disabled (no annunciations)", source: "Nav III p.443; NXi p.343" },
  { id: "AF-GEOM", evidence: "independent", text: "The bars' apex sits on the aircraft symbol's centerline, displaced vertically by the commanded minus current pitch (read on the fitted pitch ladder); the bars bank relative to the horizon by the commanded bank", source: "Nav III p.443 (move together vertically for pitch, bank for roll), Figure 7-3; NXi Figure 7-4" },
  { id: "AF-GEOM-FD", evidence: "requirement", text: "The commanded attitude the bars show is the host's fd input (Afcs output)", source: "README Autopilot (pfd.set({ fd: out.fd }))" },
  { id: "AF-CMD-HOLD", evidence: "independent", text: "On activation PIT commands the pitch at selection (limited to +20/-15) and ROL holds the bank (wings level under 6 deg, held 6 to 22, limited to 22); the references stay as the attitude changes", source: "Nav III p.445, Table 7-4 (p.460), p.441 (+20/-15, 22 limits); NXi pp.344, 350" },
  { id: "AF-CMD-LIMIT", evidence: "independent", text: "Commanded pitch within +20/-15 deg and bank within 22 deg", source: "Nav III p.441, Table 7-3; NXi p.341" },
  { id: "AF-HDG-TURN", evidence: "independent", text: "In HDG the bars bank toward the selected heading", source: "Nav III p.461 (turns in the direction of bug movement); NXi p.351" },
];

export const FINDINGS = [
  { id: "SEM-A1", assertion: "AF-LOST", field: "name", profiles: ["classic", "nxi"], accept: true, text: "After loss of the navigation signal the active lateral field flashes ROL in yellow, where both guides' figures show the lost mode itself in yellow (Nav III Figure 7-4: VOR; NXi Figure 7-3: GPS)" },
  { id: "SEM-A3", assertion: "AF-BARS-UNDER", profiles: ["classic"], waive: true, text: "The classic command bars are drawn over the aircraft symbol where they meet it (more than half of a wing's yellow hidden with the bars a degree or two below it), where the guide says they do not override the aircraft symbol (Nav III p.443); the NXi draws the symbol on top" },
  { id: "SEM-A2", assertion: "AF-VS-DIR", profiles: ["classic"], accept: true, text: "The classic vertical speed reference is a signed number (-700FPM, 500FPM) without the direction arrow the guide's figures show (Nav III Figures 7-2, 7-8: up-arrow 500FPM)" },
];

// ---- Scenario model (expectations from the guides alone) ----

const LOC_FREQS = [108.1, 108.3, 108.5, 109.1, 109.5, 110.3, 110.7, 111.1, 111.5, 111.9];
const VOR_FREQS = [112.0, 113.9, 114.2, 115.8, 116.4, 117.3];
const wrap180 = d => ((d % 360) + 540) % 360 - 180;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const r10 = v => Math.round(v / 10) * 10, r100 = v => Math.round(v / 100) * 100;
const rollHold = roll => (Math.abs(roll) < 6 ? 0 : clamp(roll, -22, 22)); // Table 7-4

// A model of the flight director as the guides describe it, for the events the scenarios use.
class Model {
  constructor(s) { this.s = s; this.t = 0; this.fd = false; this.ap = false; this.apAlert = null; this.cws = false; this.lat = null; this.latArmed = null; this.latFlash = 0; this.lost = null; this.vert = null; this.ref = null; this.vertArmed = []; this.vertFlash = 0; this.pitchRef = null; this.rollRef = null; this.ok = true; }
  srcMode() { return this.s.cdiSource === "GPS" ? "GPS" : LOC_FREQS.includes(this.s.radios.nav1.active) ? "LOC" : "VOR"; }
  setLat(mode) { this.lat = mode; this.latArmed = null; this.latFlash = 0; this.lost = null; if (mode === "ROL") this.rollRef = rollHold(this.s.roll); if (mode !== "LOC") this.dropGs(); }
  dropGs() { this.vertArmed = this.vertArmed.filter(a => a !== "GS"); }
  setVert(mode) {
    this.vert = mode; this.vertFlash = 0;
    if (mode === "PIT") { this.pitchRef = clamp(this.s.pitch, -15, 20); this.ref = null; }
    if (mode === "ALT") this.ref = { unit: "FT", value: r10(this.s.alt) };
    if (mode === "VS") this.ref = { unit: "FPM", value: r100(this.s.vsi) };
    if (mode === "FLC") this.ref = { unit: "KT", value: Math.round(this.s.ias) };
    this.vertArmed = [...(mode === "ALT" ? [] : ["ALTS"]), ...this.vertArmed.filter(a => a === "GS")];
  }
  // NAV, APR or BC: the lateral mode the key selects on the current source, or null when the key cannot (Table 7-1 notes).
  navMode(key) {
    if (!this.s.cdiValid) return null;
    const src = this.srcMode();
    if (key === "NAV") return src;
    if (key === "APR") return src === "VOR" ? "VAPP" : src === "LOC" ? "LOC" : null; // GPS approach needs a loaded approach: not generated
    if (key === "BC") return src === "LOC" ? "BC" : null;
    return null;
  }
  selectNav(key) {
    const m = this.navMode(key);
    if (!m) return false;
    if (Math.abs(this.s.cdiDots) > 1) { this.setLat("ROL"); this.latArmed = m; } else this.setLat(m);
    if (key === "APR" && m === "LOC" && !this.vertArmed.includes("GS")) this.vertArmed.push("GS"); // with ALTS when PIT, VS or FLC is active (Table 7-2)
    return true;
  }
  activate(key) { // Table 7-1, the flight director off
    if (key === "VNV") return; // no VNV flight plan in these scenarios
    if (["NAV", "APR", "BC"].includes(key) && !this.navMode(key)) return;
    this.fd = true; this.setLat("ROL"); this.setVert("PIT");
    if (key === "ALT" || key === "VS" || key === "FLC") this.setVert(key);
    if (key === "HDG") this.setLat("HDG");
    if (["NAV", "APR", "BC"].includes(key)) this.selectNav(key);
  }
  press(key) {
    const s = this.s;
    if (key === "FD") { if (!this.fd) this.activate("FD"); else if (!this.ap) this.off(); return; }
    if (key === "AP") { if (!this.ap) { if (!this.fd) this.activate("AP"); this.ap = true; this.apAlert = null; } else { this.ap = false; this.apAlert = { color: "yellow", until: this.t + 5000 }; } return; }
    if (key === "AP_DISC") { if (this.ap) { this.ap = false; this.apAlert = { color: "yellow", until: this.t + 5000 }; } else this.apAlert = null; return; }
    if (key === "NOSE_UP" || key === "NOSE_DN") {
      const k = key === "NOSE_UP" ? 1 : -1;
      if (this.vert === "PIT") this.pitchRef = clamp(this.pitchRef + 0.5 * k, -15, 20);
      if (this.vert === "VS") this.ref.value = clamp(this.ref.value + 100 * k, -2000, 1500);
      if (this.vert === "FLC") this.ref.value = clamp(this.ref.value - k, 80, 200);
      return;
    }
    if (!this.fd) { this.activate(key); return; }
    // HDG with a lateral mode armed: the guides show an armed mode beside HDG (Nav III p.472) but not whether selecting
    // HDG keeps it, so the armed field is not checked from then on.
    if (key === "HDG") { const any = !!this.latArmed; this.setLat(this.lat === "HDG" ? "ROL" : "HDG"); this.armedAny ||= any; return; }
    if (["NAV", "APR", "BC"].includes(key)) { if (this.lat === this.navMode(key)) this.setLat("ROL"); else this.selectNav(key); return; }
    if (["ALT", "VS", "FLC"].includes(key)) { this.setVert(this.vert === key ? "PIT" : key); return; }
  }
  off() { this.fd = false; this.lat = this.latArmed = this.vert = this.ref = null; this.vertArmed = []; this.lost = null; }
  capture() { this.lat = this.latArmed; this.latArmed = null; this.latFlash = this.t + 10000; this.rollRef = null; }
  lose() { const name = this.lat; this.setLat("ROL"); this.rollRef = 0; this.lost = { name, until: this.t + 10000 }; }
  // The expected picture now.
  snapshot(extra = {}) {
    const t = this.t, normal = Math.abs(this.s.roll) <= 65 && this.s.pitch <= 30 && this.s.pitch >= -20;
    const attOk = !this.s.failed?.attitude;
    const lostOn = this.lost && t < this.lost.until;
    const alert = this.apAlert && (this.apAlert.until === Infinity || t < this.apAlert.until) ? this.apAlert : null;
    const exp = {
      fd: this.fd && attOk, shown: this.fd && attOk && normal, bars: this.fd && attOk && normal,
      lat: this.fd ? { armed: this.armedAny ? undefined : this.latArmed, active: lostOn ? "LOST" : this.lat, lostName: lostOn ? this.lost.name : null, color: lostOn ? "yellow" : "green", flash: lostOn || t < this.latFlash } : null,
      status: this.ap ? { text: this.cws ? "CWS" : "AP", color: this.cws ? "white" : "green", flash: false } : alert ? { text: "AP", color: alert.color, flash: true } : null,
      vert: this.fd ? { active: this.vert, ref: this.ref && { ...this.ref }, armed: this.vertArmed.length ? [...this.vertArmed].sort().join(" ") : null, flash: t < this.vertFlash } : null,
      cmd: this.fd && this.lat === "ROL" && this.rollRef !== null && this.vert === "PIT" ? { pitch: this.pitchRef, roll: this.rollRef } : null,
      turn: this.fd && this.lat === "HDG" ? Math.sign(wrap180(this.s.headingBug - this.s.heading)) : 0,
      ...extra,
    };
    return structuredClone(exp);
  }
}

// ---- Scenarios ----

function base(r, { src } = {}) {
  const course = r.int(0, 359), source = src ?? r.pick(["GPS", "VOR", "LOC"]);
  let alt = r.int(1500, 15000); if (alt % 10 === 5) alt++;
  const vsiH = r.pick([-1, 1]) * r.int(2, 12);
  const s = {
    pitch: +r.between(-4, 8).toFixed(1),
    roll: +r.pick([r.between(-5, 5), r.between(7, 20), -r.between(7, 20)]).toFixed(1),
    vsi: vsiH * 100 + r.int(-40, 40), ias: Math.round(r.between(85, 150)) + r.pick([0.2, -0.3, 0.4]), alt,
    selectedAlt: r100(alt) + r.pick([-1, 1]) * r.int(12, 40) * 100,
    heading: (course + r.int(-30, 30) + 360) % 360, course,
    cdiSource: source === "GPS" ? "GPS" : "NAV1", cdiValid: true,
    cdiDots: +r.pick([r.between(-0.8, 0.8), r.pick([-1, 1]) * r.between(1.3, 2.2)]).toFixed(2),
    radios: { nav1: { active: source === "LOC" ? r.pick(LOC_FREQS) : r.pick(VOR_FREQS), standby: 117.95, id: "" }, nav2: { active: 112.3, standby: 108.2, id: "" }, com1: { active: 120.9, standby: 121.5 }, com2: { active: 118.3, standby: 132.45 } },
    failed: {},
  };
  s.headingBug = (s.heading + r.pick([-1, 1]) * r.int(20, 150) + 360) % 360;
  return s;
}

// Each step: { what, keys?, cws?, patch?, faults?, dt (ms of the update clock), sample? ("flash" | "steady"), exp }.
// `index`, when given, picks the keys family's first key in turn (so a short seed list covers Table 7-1's keys).
export const FIRST_KEYS = ["FD", "AP", "HDG", "ALT", "VS", "FLC", "NAV", "APR", "BC", "VNV", "NAV-INVALID"];
export function scenario(seed, family, index) {
  const r = rng(seed);
  const s = base(r, family === "nav" ? { src: r.pick(["GPS", "VOR"]) } : {});
  const steps = [], m = new Model(s);
  let init = null;
  const step = (what, o = {}) => {
    init ??= structuredClone(s);
    const dt = o.dt ?? 100;
    m.t += dt;
    if (o.patch) Object.assign(s, structuredClone(o.patch));
    if (o.cws !== undefined) m.cws = o.cws;
    for (const k of o.keys ?? []) m.press(k);
    o.after?.(m);
    steps.push({ what, id: o.id, dt, keys: o.keys, cws: o.cws, patch: o.patch, faults: o.faults, sample: o.sample, exp: m.snapshot(o.extra), s: structuredClone(s) });
  };
  if (family === "keys") {
    const k1 = index === undefined ? r.pick(FIRST_KEYS) : FIRST_KEYS[index % FIRST_KEYS.length];
    if (k1 === "NAV-INVALID") s.cdiValid = false;
    if (k1 === "APR" && s.cdiSource === "GPS") { s.cdiSource = "NAV1"; s.radios.nav1.active = r.pick([...LOC_FREQS, ...VOR_FREQS]); }
    if (k1 === "BC") { s.cdiSource = "NAV1"; s.radios.nav1.active = r.pick(LOC_FREQS); s.heading = (s.course + 180 + r.int(-30, 30)) % 360; s.headingBug = (s.heading + 40) % 360; }
    const key = k1 === "NAV-INVALID" ? "NAV" : k1;
    step(`${key}${k1 === "NAV-INVALID" ? " with no valid signal" : ""} (flight director off)`, { id: "AF-ACTIVATE", keys: [key] });
    if (m.fd && !(["NAV", "APR", "BC"].includes(key) && m.latArmed)) step(`${key} again`, { id: key === "FD" ? "AF-FD-KEY" : key === "AP" ? "AF-AP-MANUAL" : "AF-REVERT", keys: [key] });
    if (!m.fd) step("FD", { id: "AF-ACTIVATE", keys: ["FD"], patch: { cdiValid: true } });
    const k2 = r.pick(["HDG", "ALT", "VS", "FLC"].filter(k => k !== m.vert && k !== m.lat));
    step(k2, { id: "AF-REVERT", keys: [k2] });
    if (!m.ap) step("AP", { id: "AF-AP", keys: ["AP"] });
    step("FD with the autopilot engaged", { id: "AF-FD-KEY", keys: ["FD"] });
    const k3 = r.pick(["PIT", "VS", "FLC"]);
    if (m.vert !== k3) step(k3 === "PIT" ? `${m.vert} again (to PIT)` : k3, { id: "AF-REVERT", keys: [k3 === "PIT" ? m.vert : k3] });
    if (m.vert === "PIT" || m.vert === "VS" || m.vert === "FLC") {
      const n = r.int(1, 4), k = r.pick(["NOSE_UP", "NOSE_DN"]);
      step(`${k} x${n}`, { id: "AF-NOSE", keys: Array(n).fill(k) });
    }
  } else if (family === "capture") {
    const dir = r.pick([-1, 1]); // climbing (1) or descending (-1) to the selected altitude
    s.alt = s.selectedAlt - dir * r.int(1500, 2500); if (s.alt % 10 === 5) s.alt++;
    s.vsi = dir * r.int(5, 10) * 100 + r.int(-30, 30); s.pitch = dir > 0 ? 5 : -3; s.roll = +r.between(-4, 4).toFixed(1);
    const mode = r.pick(["VS", "FLC", "FD"]);
    step(mode, { id: "AF-ACTIVATE", keys: r.chance(0.5) ? [mode, "AP"] : [mode] });
    const knob = seed % 2 === 1;
    for (const away of [1000, 400, 200, 120, 80]) {
      const alt = s.selectedAlt - dir * away;
      step(`${away} ft from the selected altitude`, { id: "AF-CAPTURE", dt: 1000, patch: { alt }, extra: { capture: away <= 80 ? "alts" : away >= 1000 ? "pre" : "either" }, after: mm => { if (away <= 80) { mm.vert = "ALTS"; mm.ref = { unit: "FT", value: s.selectedAlt }; mm.vertArmed = ["ALT"]; mm.vertFlash = mm.t + 10000; } } });
    }
    if (knob) {
      const sel = s.selectedAlt + dir * 1000;
      step("selected altitude changed during capture", { id: "AF-ALT-KNOB", patch: { selectedAlt: sel }, after: mm => { mm.setVert("PIT"); mm.vertFlash = 0; }, extra: { knob: true } });
    } else {
      step("30 ft from the selected altitude", { id: "AF-CAPTURE", patch: { alt: s.selectedAlt - dir * 30 }, after: mm => { mm.vert = "ALT"; mm.ref = { unit: "FT", value: s.selectedAlt }; mm.vertArmed = []; mm.vertFlash = mm.t + 10000; } });
      step("9 s later", { id: "AF-CAPTURE", dt: 9000, sample: "flash" });
      step("10.5 s after ALT capture", { id: "AF-CAPTURE", dt: 1500, sample: "steady" });
    }
  } else if (family === "nav") {
    s.cdiDots = +(r.pick([-1, 1]) * r.between(1.3, 2.0)).toFixed(2);
    step("NAV with the CDI beyond one dot", { id: "AF-NAV-ARM", keys: ["NAV"] });
    step("CDI inside one dot", { id: "AF-NAV-CAPTURE", patch: { cdiDots: +(r.pick([-1, 1]) * r.between(0.2, 0.8)).toFixed(2) }, after: mm => mm.capture() });
    step("9 s after capture", { id: "AF-NAV-CAPTURE", dt: 9000, sample: "flash" });
    step("10.5 s after capture", { id: "AF-NAV-CAPTURE", dt: 1500 });
    step("navigation signal lost", { id: "AF-LOST", patch: { cdiValid: false }, after: mm => mm.lose() });
    step("9 s after the loss", { id: "AF-LOST", dt: 9000, sample: "flash" });
    step("10.5 s after the loss", { id: "AF-LOST", dt: 1500 });
  } else if (family === "ap") {
    step("AP (flight director off)", { id: "AF-ACTIVATE", keys: ["AP"] });
    step("CWS held", { id: "AF-AP", cws: true });
    step("CWS released", { id: "AF-AP", cws: false });
    step("AP pressed (manual disconnect)", { id: "AF-AP-MANUAL", keys: ["AP"] });
    step("4.4 s later", { id: "AF-AP-MANUAL", dt: 4300, sample: "flash" });
    step("5.5 s after the disconnect", { id: "AF-AP-MANUAL", dt: 1100, sample: "steady" });
    step("AP", { id: "AF-AP", keys: ["AP"] });
    step("AP DISC (manual disconnect)", { id: "AF-AP-MANUAL", keys: ["AP_DISC"] });
    step("AP DISC again (cancels the flashing)", { id: "AF-AP-MANUAL", keys: ["AP_DISC"], sample: "steady" });
    step("AP", { id: "AF-AP", keys: ["AP"] });
    step("AFCS system fault (automatic disconnect)", { id: "AF-AP-AUTO", faults: { system: true }, after: mm => { mm.ap = false; mm.apAlert = { color: "red", until: Infinity }; } });
    step("12 s later, not acknowledged", { id: "AF-AP-AUTO", dt: 12000, faults: { system: true }, sample: "flash" });
    step("AP DISC (acknowledged)", { id: "AF-AP-AUTO", keys: ["AP_DISC"], faults: { system: true }, sample: "steady" });
  } else if (family === "bars") {
    s.pitch = +r.pick([r.between(-14, 19), 24, -18, r.between(-3, 3)]).toFixed(1);
    s.roll = +r.pick([r.between(-5, 5), r.pick([-1, 1]) * r.between(6.5, 21.5), r.pick([-1, 1]) * r.between(25, 45)]).toFixed(1);
    step("FD", { id: "AF-CMD-HOLD", keys: ["FD"] });
    const n = r.int(1, 6), k = r.pick(["NOSE_UP", "NOSE_DN"]);
    step(`${k} x${n}`, { id: "AF-NOSE", keys: Array(n).fill(k) });
    const cmd = { pitch: m.pitchRef, roll: m.rollRef };
    step("attitude changes (references held)", { id: "AF-CMD-HOLD", patch: { pitch: +clamp(cmd.pitch + r.between(-8, 8), -19, 28).toFixed(1), roll: +r.between(-40, 40).toFixed(1) } });
    step("HDG", { id: "AF-HDG-TURN", keys: ["HDG"] });
    step("FD (off)", { id: "AF-FD-KEY", keys: ["FD"] });
    step("FD (on again)", { id: "AF-CMD-HOLD", keys: ["FD"] });
    const ua = r.pick([{ pitch: 33 }, { pitch: -23 }, { roll: 70 }, { roll: -68 }]);
    step(`unusual attitude ${JSON.stringify(ua)}`, { id: "AF-BARS-DECLUTTER", patch: ua });
    step("normal attitude again", { id: "AF-BARS-DECLUTTER", patch: { pitch: +r.between(-3, 5).toFixed(1), roll: +r.between(-10, 10).toFixed(1) } });
    step("attitude failed", { id: "AF-BARS-ATT", patch: { failed: { attitude: true } }, after: mm => mm.off() });
  }
  return { seed, family, init, steps };
}

// ---- Reading the PFD ----

const MODE = /^(ROL|HDG|GPS|VOR|LOC|VAPP|BC|GA|TO|PIT|ALT|ALTS|ALTV|VS|FLC|VPTH|GS|GP)$/;
const REF = /^(-?)(\d+)(FT|FPM|KT)$/i;
// A field's color: inverse video (dark text on a yellow or red field, Nav III Figures 7-4, 7-28, 7-29) counts as that color.
export const fieldColor = t => { const b = colorName(t.background); return (b === "yellow" || b === "red") && colorName(t.color) !== b ? b : colorName(t.color); };

// The AFCS Status Box: the row of runs in the top band, split into its fields by the box's own divisions (vertical
// strokes and the edges of boxes drawn across the row): the outer two edges bound the box, the two inner ones separate
// the lateral, autopilot and vertical fields. The lateral field's left half is the armed slot, its right half the
// active slot (Figure 7-2). Returns null when the divisions are not found.
export function boxFrame(shapes, W, H) {
  const edges = [];
  for (const s of shapes) {
    // Across the annunciation row's middle (0.05H to 0.06H). Engines differ on whether a box includes the stroke.
    if (!s.shown || !s.stroke || s.y > 0.05 * H || s.y + s.h < 0.06 * H || s.cx < 0.2 * W || s.cx > 0.8 * W) continue;
    const line = s.w < 0.012 * W && s.h > 3 * s.w, box = !line && s.h < 0.1 * H && s.w < 0.6 * W;
    if ((line || box) && s.legible) edges.push(...(line ? [s.cx] : [s.x, s.x + s.w]));
  }
  const xs = [...edges.filter(x => x > 0.2 * W && x < 0.8 * W)].sort((a, b) => a - b).filter((x, i, a) => !i || x - a[i - 1] > 4);
  const inner = xs.filter(x => x > 0.3 * W && x < 0.7 * W);
  if (xs.length < 4 || inner.length !== 2) return null;
  return { left: xs[0], i0: inner[0], i1: inner[1], right: xs.at(-1) };
}
export function readBox(texts, shapes, frame, W, H) {
  const band = texts.filter(t => t.cy > 0.035 * H && t.cy < 0.085 * H && Math.abs(t.rotate) < 1 && t.cx > frame.left && t.cx < frame.right);
  const mid = (frame.left + frame.i0) / 2;
  const lat = band.filter(t => t.cx < frame.i0), vert = band.filter(t => t.cx > frame.i1).sort((a, b) => a.x - b.x);
  const out = { all: band, latArmed: lat.filter(t => t.cx < mid), latActive: lat.filter(t => t.cx >= mid), status: band.filter(t => t.cx >= frame.i0 && t.cx <= frame.i1), vert, layout: [] };
  // Vertical: the active mode, then its reference, then the armed mode.
  let i = 0;
  out.vertActive = vert[0] && MODE.test(vert[0].text) ? vert[i++] : null;
  const ref = [];
  while (vert[i] && !vert[i].text.split(" ").every(w => MODE.test(w))) ref.push(vert[i++]);
  // Armed modes (one or more, as separate runs or one run of words), in any order.
  const armed = [];
  while (vert[i] && vert[i].text.split(" ").every(w => MODE.test(w))) armed.push(vert[i++]);
  out.vertArmed = armed.length ? armed : null;
  if (i < vert.length) out.layout.push(`unexpected runs in the vertical field: ${vert.slice(i).map(t => t.text).join(" ")}`);
  if (ref.length) {
    const m = REF.exec(ref.map(t => t.text).join(""));
    out.ref = m ? { value: +m[2], sign: m[1], unit: m[3].toUpperCase(), color: fieldColor(ref.find(t => /\d/.test(t.text)) ?? ref[0]), runs: ref } : { text: ref.map(t => t.text).join(" "), runs: ref };
    if (m && out.vertActive) {
      const d = ref.find(t => /\d/.test(t.text)), h = d.h;
      // The direction arrow: a filled shape level with the digits, between the mode and the digits.
      const arrow = shapes.find(s => s.shown && s.fill && colorName(s.fill) !== "black" && Math.abs(s.cy - d.cy) < h * 0.5 && s.h > h * 0.3 && s.h < h * 1.4 && s.w < h && s.x >= out.vertActive.x + out.vertActive.w - 2 && s.x + s.w <= d.x + 2);
      out.ref.arrow = arrow ? arrowDir(shapes.svg, arrow) : null;
    }
  }
  return out;
}
// Up or down: the arrow's head is its wide end.
function arrowDir(svg, s) {
  const pts = pathPoints(svg, s.el, 48);
  if (!pts.length) return null;
  const y0 = Math.min(...pts.map(p => p.y)), y1 = Math.max(...pts.map(p => p.y)), h = y1 - y0;
  const width = sel => { const xs = pts.filter(sel).map(p => p.x); return xs.length ? Math.max(...xs) - Math.min(...xs) : 0; };
  const top = width(p => p.y < y0 + h * 0.35), bottom = width(p => p.y > y1 - h * 0.35);
  return top > bottom * 1.3 ? "up" : bottom > top * 1.3 ? "down" : null;
}

// The aircraft symbol: the large yellow shapes near the middle of the attitude area; its apex is their top point.
export function readSymbol(shapes, svg, W, H) {
  const sym = shapes.filter(s => s.shown && colorName(s.fill) === "yellow" && s.w > 0.07 * W && s.cx > 0.3 * W && s.cx < 0.6 * W && s.cy > 0.15 * H && s.cy < 0.5 * H);
  if (!sym.length) return null;
  const pts = sym.flatMap(s => pathPoints(svg, s.el, 32));
  const top = pts.reduce((a, p) => (p.y < a.y ? p : a));
  return { shapes: sym, apex: { x: top.x, y: top.y } };
}
// The command bars: large magenta filled shapes around the aircraft symbol, legible.
export function readBars(shapes, svg, W, H, sym) {
  const c = sym?.apex ?? { x: 0.45 * W, y: 0.3 * H };
  // Each half of the cue reaches the symbol's centerline (where the halves meet). The symbol lies over the cue where
  // they meet, so the cue is shown when a half is legible or what covers it is the aircraft symbol alone.
  const bars = shapes.filter(s => s.shown && colorName(s.fill) === "magenta" && s.w > 0.07 * W && s.x <= c.x + 0.02 * W && s.x + s.w >= c.x - 0.02 * W && Math.abs(s.cy - c.y) < 0.17 * W);
  if (!bars.length || !(bars.some(s => s.legible) || (sym && underSymbol(svg, bars, sym)))) return null;
  const pts = bars.flatMap(s => pathPoints(svg, s.el, 48));
  let best = [pts[0], pts[0]], dmax = -1;
  for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) { const d = (pts[i].x - pts[j].x) ** 2 + (pts[i].y - pts[j].y) ** 2; if (d > dmax) { dmax = d; best = [pts[i], pts[j]]; } }
  const [a, b] = best[0].x <= best[1].x ? best : [best[1], best[0]];
  const T = { x: b.x - a.x, y: b.y - a.y }, L = Math.hypot(T.x, T.y), n = { x: T.y / L, y: -T.x / L };
  const apex = pts.reduce((p, q) => (q.x * n.x + q.y * n.y > p.x * n.x + p.y * n.y ? q : p));
  return { shapes: bars, angle: Math.atan2(T.y, T.x) * 180 / Math.PI, apex };
}
// Whether the cue's fill is on top or under the aircraft symbol (something inside the symbol's box) nearly everywhere.
function underSymbol(svg, bars, sym) {
  const v = svg.getBoundingClientRect(), box = sym.shapes.reduce((a, s) => ({ l: Math.min(a.l, s.x), t: Math.min(a.t, s.y), r: Math.max(a.r, s.x + s.w), b: Math.max(a.b, s.y + s.h) }), { l: Infinity, t: Infinity, r: -Infinity, b: -Infinity });
  let n = 0, ok = 0;
  for (const s of bars) {
    const m = s.el.getScreenCTM()?.inverse();
    if (!m) continue;
    for (let i = 1; i < 20; i++) for (let j = 1; j < 8; j++) {
      const x = v.left + s.x + s.w * i / 20, y = v.top + s.y + s.h * j / 8;
      if (!s.el.isPointInFill(new DOMPoint(x, y).matrixTransform(m))) continue;
      n++;
      const hit = document.elementFromPoint(x, y), r = hit?.getBoundingClientRect();
      if (hit && (bars.some(b => b.el === hit) || (r.left - v.left >= box.l - 2 && r.right - v.left <= box.r + 2 && r.top - v.top >= box.t - 2 && r.bottom - v.top <= box.b + 2))) ok++;
    }
  }
  return n > 0 && ok / n >= 0.9;
}

// The pitch ladder: its labels (5 to 30) turned alike near the aircraft symbol, grouped into lines level along the
// ladder's axis; each line's sign (above or below the horizon) chosen so the lines fit s = a + k * pitch with k > 0.
export function fitLadder(texts, apex, W) {
  const cand = texts.filter(t => /^\d+$/.test(t.text) && +t.text % 5 === 0 && +t.text >= 5 && +t.text <= 30 && Math.abs(t.cx - apex.x) < 0.15 * W && Math.abs(t.cy - apex.y) < 0.17 * W);
  const groups = [];
  for (const t of cand) { const g = groups.find(g => Math.abs(g.rot - t.rotate) < 2); if (g) g.items.push(t); else groups.push({ rot: t.rotate, items: [t] }); }
  const g = groups.sort((p, q) => q.items.length - p.items.length)[0];
  if (!g || g.items.length < 2) return null;
  const rot = g.rot, u = { x: Math.sin(rot * Math.PI / 180), y: -Math.cos(rot * Math.PI / 180) };
  const along = p => p.x * u.x + p.y * u.y;
  // Labels level along the ladder's axis are one line (left and right of it); each line gets a sign.
  const lines = [];
  for (const t of g.items.sort((p, q) => along({ x: p.cx, y: p.cy }) - along({ x: q.cx, y: q.cy }))) {
    const s = along({ x: t.cx, y: t.cy }), l = lines.find(l => l.v === +t.text && Math.abs(l.s - s) < t.h * 0.5);
    if (l) l.n++; else lines.push({ v: +t.text, s, n: 1 });
  }
  if (lines.length < 2 || lines.length > 10) return null;
  let best = null;
  for (let mask = 0; mask < 1 << lines.length; mask++) {
    const v = lines.map((l, i) => (mask >> i & 1 ? -l.v : l.v));
    if (new Set(v).size < lines.length) continue;
    const n = v.length, mv = v.reduce((p, q) => p + q) / n, ms = lines.reduce((p, m) => p + m.s, 0) / n;
    const k = v.reduce((p, x, i) => p + (x - mv) * (lines[i].s - ms), 0) / v.reduce((p, x) => p + (x - mv) ** 2, 0);
    if (!(k > 0)) continue;
    const a0 = ms - k * mv, res = Math.max(...v.map((x, i) => Math.abs(a0 + k * x - lines[i].s)));
    // Fits equally good (two lines in view): the densest, which leaves no labelled line unseen between them.
    if (res <= Math.max(3, 0.5 * k) && (!best || k > best.k)) best = { k, a: a0 };
  }
  if (!best) return null;
  return { k: best.k, rot, valueAt: p => (along(p) - best.a) / best.k };
}

// ---- Checking ----

// The expected fields of a step as [field, expected { text, color, flash } or null, assertion].
function fields(exp, id) {
  const f = [];
  if (!exp.shown) return [["latArmed", null, id], ["latActive", null, id], ["status", null, id], ["vertActive", null, id], ["vertArmed", null, id], ["ref", null, id]];
  const L = exp.lat, V = exp.vert;
  if (L.armed !== undefined) f.push(["latArmed", L.armed ? { text: L.armed, color: "white" } : null, L.armed ? (id === "AF-ACTIVATE" ? "AF-NAV-ARM" : id) : id]);
  f.push(["latActive", { text: L.active, lostName: L.lostName, color: L.color, flash: L.flash }, id]);
  f.push(["status", exp.status, id]);
  f.push(["vertActive", { text: V.active, color: "green", flash: V.flash }, id]);
  f.push(["vertArmed", V.armed ? { text: V.armed, color: "white" } : null, V.armed?.includes("GS") ? "AF-GS-ARM" : V.armed === "ALTS" ? (id === "AF-CAPTURE" || id === "AF-ALT-KNOB" ? id : "AF-ALTS-ARM") : id]);
  f.push(["ref", V.ref, id === "AF-NOSE" && V.active === "FLC" ? "AF-NOSE-DIR" : id === "AF-NOSE" || id === "AF-CAPTURE" ? id : "AF-REF"]);
  return f;
}
// One field as read: { text, color } or null.
function got(box, name) {
  if (name === "ref") return box.ref ?? null;
  const v = box[name];
  const runs = Array.isArray(v) ? v : v ? [v] : [];
  const text = name === "vertArmed" ? runs.flatMap(t => t.text.split(" ")).sort().join(" ") : runs.map(t => t.text).join(" ");
  return runs.length ? { text, color: runs.every(t => fieldColor(t) === fieldColor(runs[0])) ? fieldColor(runs[0]) : "mixed" } : null;
}
const show = g => (g ? (g.value !== undefined ? `${g.sign}${g.value}${g.unit}` : g.text) + (g.color ? ` (${g.color})` : "") : "nothing");

// Compare one reading of the box with the step's expectation. Returns, per flashing field, whether it was shown.
function compareBox(box, exp, step, R, ctx, profile) {
  const shownFlash = {};
  for (const [name, want, id] of fields(exp, step.id)) {
    const g = got(box, name);
    if (!want) { R.check(id, !g, `${name}: ${show(g)} shown, expected nothing${ctx}`, name); continue; }
    if (name === "ref") {
      if (!R.check(id, g && g.value !== undefined, `reference: ${show(g)}, expected ${want.value}${want.unit}${ctx}`, "ref")) continue;
      R.check(id, g.unit === want.unit && g.value === Math.abs(want.value) && (g.sign !== "-" || want.value < 0), `reference ${show(g)}, expected ${want.value}${want.unit}${ctx}`, "ref");
      R.check("AF-COLOR", g.color === "green", `reference ${show(g)} not green${ctx}`, "ref");
      if (want.unit === "FPM" && want.value !== 0) {
        const dir = want.value > 0 ? "up" : "down";
        R.form("AF-VS-DIR", g.arrow === dir, g.arrow === null && (g.sign === "-") === (want.value < 0), `vertical speed reference ${show(g)}: arrow ${g.arrow ?? "none"}, expected ${dir}${ctx}`);
      }
      continue;
    }
    if (!g) { if (want.flash) shownFlash[name] = false; else R.fail(id, `${name}: nothing shown, expected ${want.text === "LOST" ? "the lost mode" : want.text} (${want.color})${ctx}`, name); continue; }
    if (want.text === "LOST") {
      R.form("AF-LOST", g.text === want.lostName, g.text === "ROL", `lost mode field shows ${g.text}, expected ${want.lostName}${ctx}`, "name");
      R.check("AF-LOST", g.color === "yellow", `lost mode field ${show(g)}, expected yellow${ctx}`, "color");
    } else {
      R.check(id, g.text === want.text, `${name}: ${show(g)}, expected ${want.text}${ctx}`, name);
      R.check(want.color === "green" || want.color === "white" ? "AF-COLOR" : id, g.color === want.color, `${name}: ${show(g)}, expected ${want.color}${ctx}`, name + "-color");
    }
    if (want.flash) shownFlash[name] = true;
  }
  for (const l of box.layout) R.fail("AF-LAYOUT", l + ctx);
  // Order: armed lateral left of active; active vertical, reference, armed vertical left to right.
  const va = box.vertActive, vr = box.ref?.runs?.[0], vm = box.vertArmed?.[0];
  if (va && vr) R.check("AF-LAYOUT", va.x < vr.x, `reference left of the active vertical mode${ctx}`);
  if (vr && vm) R.check("AF-LAYOUT", vr.x < vm.x, `armed vertical mode left of the reference${ctx}`);
  void profile;
  return shownFlash;
}

// obs: { samples: [texts...], shapes, svg, W, H }; out: the Afcs output (for the commanded attitude the host passes).
export function check(obs, sc, step, profile, R, d, out) {
  const { shapes, svg, W, H } = obs, exp = step.exp, ctx = ` (after ${step.what})`;
  shapes.svg = svg;
  const frame = boxFrame(shapes, W, H);
  if (!R.check("AF-LAYOUT", frame, `no AFCS Status Box divisions (lateral, autopilot, vertical fields) found${ctx}`)) return;
  // Capture onset is not given by the guides: before it the step's model holds, after it the capture form.
  let e = exp;
  if (exp.capture) {
    const b0 = readBox(obs.samples[0], shapes, frame, W, H), isAlts = got(b0, "vertActive")?.text === "ALTS" || (!got(b0, "vertActive") && got(b0, "vertArmed")?.text === "ALT");
    const alts = structuredClone(exp); alts.vert = { active: "ALTS", ref: { unit: "FT", value: step.s.selectedAlt }, armed: "ALT", flash: true };
    if (exp.capture === "pre") R.check("AF-CAPTURE-WHEN", !isAlts, `capture began ${Math.abs(step.s.selectedAlt - step.s.alt)} ft from the selected altitude${ctx}`);
    else if (exp.capture === "alts") { R.check("AF-CAPTURE-WHEN", isAlts, `no ALTS capture ${Math.abs(step.s.selectedAlt - step.s.alt)} ft from the selected altitude${ctx}`); e = alts; }
    else if (isAlts || sc.captured) e = alts;
    if (isAlts) sc.captured = true;
  }
  const flashSeen = {};
  for (const texts of obs.samples) {
    const seen = compareBox(readBox(texts, shapes, frame, W, H), e, step, R, ctx, profile);
    for (const [k, v] of Object.entries(seen)) (flashSeen[k] ??= new Set()).add(v);
  }
  if (step.sample === "flash") {
    for (const [name, want] of fields(e, step.id)) if (want?.flash) R.check(step.id, flashSeen[name]?.size === 2, `${name} (${want.text === "LOST" ? "lost mode" : want.text}) not flashing: ${flashSeen[name]?.has(true) ? "shown" : "not shown"} in all ${obs.samples.length} readings over ${obs.span} ms${ctx}`, "flash");
  }
  if (step.sample) return; // geometry is read on single observations
  const texts = obs.samples[0];
  if (e.shown) checkTapeRefs(texts, e, W, H, R, ctx);
  checkBars(texts, shapes, svg, W, H, e, step, R, ctx, out, d);
}

// Flashing fields seen both ways (or the time is up): for the sampler to stop early.
export function flashDone(samples, shapes, sc, step, W, H) {
  const frame = boxFrame(shapes, W, H);
  if (!frame) return true;
  const want = fields(step.exp, step.id).filter(([, w]) => w?.flash).map(([n]) => n);
  return want.every(n => { const v = samples.map(t => !!got(readBox(t, shapes, frame, W, H), n)); return v.includes(true) && v.includes(false); });
}

function checkTapeRefs(texts, e, W, H, R, ctx) {
  const top = t => t.cy > 0.08 * H && t.cy < 0.25 * H && colorName(t.color) === "cyan";
  const asi = texts.filter(t => top(t) && t.cx < 0.3 * W && /^\d+KT$/i.test(t.text));
  const vsi = texts.filter(t => top(t) && t.cx > 0.78 * W && /^-?\d+$/.test(t.text));
  const v = e.vert.active, ref = e.vert.ref;
  if (v === "FLC") R.check("AF-TAPE-REF", asi.some(t => parseInt(t.text) === ref.value), `airspeed reference ${ref.value}KT not shown in cyan above the airspeed tape (${asi.map(t => t.text).join(" ") || "none"})${ctx}`, "flc");
  else R.check("AF-TAPE-REF", !asi.length, `airspeed reference ${asi.map(t => t.text).join(" ")} above the tape outside FLC${ctx}`, "flc");
  if (v === "VS") R.check("AF-TAPE-REF", vsi.some(t => Math.abs(+t.text) === Math.abs(ref.value) && (+t.text >= 0 || ref.value < 0)), `vertical speed reference ${ref.value} not shown in cyan above the VSI (${vsi.map(t => t.text).join(" ") || "none"})${ctx}`, "vs");
  else R.check("AF-TAPE-REF", !vsi.length, `vertical speed reference ${vsi.map(t => t.text).join(" ")} above the VSI outside VS${ctx}`, "vs");
}

function checkBars(texts, shapes, svg, W, H, e, step, R, ctx, out, d) {
  const sym = readSymbol(shapes, svg, W, H), bars = readBars(shapes, svg, W, H, sym);
  const id = e.bars ? "AF-BARS" : step.id === "AF-FD-KEY" || step.id === "AF-BARS-DECLUTTER" || step.id === "AF-BARS-ATT" ? step.id : "AF-BARS";
  if (!e.bars) { R.check(id, !bars, `command bars shown, expected none${ctx}`, "bars"); return; }
  if (!R.check("AF-BARS", sym, `no aircraft symbol found${ctx}`, "symbol")) return;
  if (!R.check(step.id === "AF-BARS-DECLUTTER" ? step.id : "AF-BARS", bars, `no command bars shown with the flight director on${ctx}`, "bars")) return;
  const lad = fitLadder(texts, sym.apex, W);
  if (!R.check("AF-GEOM", lad, `pitch ladder not readable around the aircraft symbol at ${sym.apex.x.toFixed(0)},${sym.apex.y.toFixed(0)} (labels near it: ${texts.filter(t => /^\d+$/.test(t.text) && Math.abs(t.cx - sym.apex.x) < 0.15 * W && Math.abs(t.cy - sym.apex.y) < 0.17 * W).map(t => `${t.text}@${t.cx.toFixed(0)},${t.cy.toFixed(0)}/${t.rotate.toFixed(1)}`).join(" ")})${ctx}`, "ladder")) return;
  const tol = Math.max(3, 0.004 * W);
  R.check("AF-GEOM", Math.abs(bars.apex.x - sym.apex.x) <= tol, `command bars' apex ${(bars.apex.x - sym.apex.x).toFixed(1)} px off the aircraft symbol's centerline${ctx}`, "x");
  const pitchAt = lad.valueAt(sym.apex), cmdPitch = pitchAt + (sym.apex.y - bars.apex.y) / lad.k, cmdRoll = wrap180(bars.angle - lad.rot);
  const read = `bars read ${cmdPitch.toFixed(1)} deg pitch, ${cmdRoll.toFixed(1)} deg bank (symbol at ${pitchAt.toFixed(1)} on the ladder, ${lad.k.toFixed(2)} px/deg)`;
  const want = e.cmd ?? out.fd, wid = e.cmd ? step.id : "AF-GEOM";
  if (want) {
    R.check(wid, Math.abs(cmdPitch - want.pitch) <= 0.6, `${read}, expected pitch ${want.pitch.toFixed(1)}${e.cmd ? "" : " (fd input)"}${ctx}`, "pitch");
    R.check(wid, Math.abs(wrap180(cmdRoll - want.roll)) <= 1.5, `${read}, expected bank ${want.roll.toFixed(1)}${e.cmd ? "" : " (fd input)"}${ctx}`, "roll");
  }
  R.check("AF-CMD-LIMIT", cmdPitch <= 20.6 && cmdPitch >= -15.6 && Math.abs(cmdRoll) <= 23.5, `${read}: beyond +20/-15 pitch or 22 bank${ctx}`);
  if (e.turn) R.check("AF-HDG-TURN", Math.sign(cmdRoll) === e.turn && Math.abs(cmdRoll) >= 2, `${read}: expected a ${e.turn > 0 ? "right" : "left"} bank toward the selected heading${ctx}`);
  // Where the bars meet the symbol, the symbol stays on top: the share of its yellow fill the bars are drawn over.
  const overlaps = s => bars.shapes.some(b => b.x < s.x + s.w && b.x + b.w > s.x && b.y < s.y + s.h && b.y + b.h > s.y);
  if (d) {
    const v = svg.getBoundingClientRect();
    for (const s of sym.shapes.filter(overlaps)) {
      const m = s.el.getScreenCTM()?.inverse();
      if (!m) continue;
      let n = 0, under = 0;
      for (let i = 0; i <= 30; i++) for (let j = 0; j <= 12; j++) {
        const x = v.left + s.x + s.w * i / 30, y = v.top + s.y + s.h * j / 12;
        if (!s.el.isPointInFill(new DOMPoint(x, y).matrixTransform(m))) continue;
        n++;
        const hit = document.elementFromPoint(x, y);
        if (hit && bars.shapes.some(b => b.el === hit)) under++;
      }
      R.check("AF-BARS-UNDER", !n || under / n <= 0.25, `the command bars are drawn over ${(100 * under / n).toFixed(0)}% of the aircraft symbol's ${s.x < sym.apex.x - 2 ? "left" : "right"} half${ctx}`);
    }
  }
}
