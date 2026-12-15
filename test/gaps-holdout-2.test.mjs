// Closing tests for blind holdout campaign 2's gaps (verification/defects/HOLDOUT-2.md): H2-03, AFCS reversion when the
// navigation source changes under an active NAV mode; H2-05, PROC's transition and runway when scrolling between
// procedures; H2-07, the sign of magnetic variation in the NRST bearings; H2-14, Glass.vue's turn rate units.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";
import { Afcs } from "../dist/afcs.js";
import { ProcFlow } from "../dist/procedures.js";
import { procedurePoints } from "../dist/nav.js";
import { PfdController } from "../dist/pfd-controller.js";
import { MfdController } from "../dist/mfd-controller.js";
import { NXI } from "../dist/nxi/profile.js";
import { NXI_MFD } from "../dist/nxi/mfd-profile.js";
import * as navigation from "../dist/navigation.js";
import * as radio from "../dist/radio.js";

const wrap = (d) => ((d % 360) + 360) % 360;

// ---------------------------------------------------------------------------------------------------------------------
// H2-03. Sources:
// - README, Autopilot: "Switching the CDI or tuning another VOR reverts to ROL; losing the signal rolls wings level with
//   ROL flashing yellow", "Retuning between a localizer and a VOR is treated as changing source", and "In this
//   simulation a retune involving a localizer cancels the old approach, even between two localizers". ROL "wings level
//   under 6 degrees, holds to 22"; "a mode's key pressed again reverting that axis to ROL".
// - The existing contract in afcs.test.mjs: after a source switch the lateral annunciation is ROL, green, not flashing
//   ("capture flashes end with their mode on source switch"), and a retune from a localizer to a VOR leaves the flight
//   director commanding wings level (fd.roll 0) with GS back to PIT ("consistency: a localizer retuned to a VOR ...").
// Those existing cases fly at zero bank, where holding the bank and rolling wings level look the same. Here the
// aircraft is banked beyond ROL's 6 degree band, both ways, when the source changes: the reversion must command wings
// level, and only a deliberate key press (the control) holds the bank. The GFC 700 `Afcs` is shared by both profiles'
// hosts (README, AFCS), so these cases cover Classic and NXi alike.
const NAV_RADIOS = { nav1: { active: 113.9, standby: 110.1 }, nav2: { active: 116.8, standby: 110.1 }, com1: { active: 118, standby: 118 }, com2: { active: 118, standby: 118 } };
const BASE = {
  pitch: 2, roll: 0, heading: 90, ias: 100, alt: 3000, vsi: 0, headingBug: 90, course: 90, selectedAlt: 5000, cdiSource: "NAV1",
  cdiDots: 0, cdiValid: true, gs: null, gpsMode: "ENR", radios: NAV_RADIOS, failed: {}, vnv: null,
};
const afcs = (s = {}) => {
  const a = new Afcs({ pft: 0 });
  let t = 0, state = { ...BASE, ...s }, out = a.update(state, t);
  return {
    press: (k) => (a.press(k), (out = a.update(state, t))),
    fly: (patch = {}, dt = 100) => ((state = { ...state, ...patch }), (t += dt), (out = a.update(state, t))),
  };
};
const tune = (nav, mhz) => ({ ...NAV_RADIOS, [nav]: { ...NAV_RADIOS[nav], active: mhz } });
// 113.9 and 116.8 are VORs; 110.3, 109.3 and 111.5 localizers (odd tenths, 108.10 to 111.95); 110.4 a VOR among them.
const LOC1 = tune("nav1", 110.3), LOC2 = tune("nav2", 109.3), BOTH_LOC = { ...LOC1, nav2: LOC2.nav2 };
const ROL = { text: "ROL", color: "green", flash: false };

// [what, the state before, the key, the active mode it gives, the change of source]
const REVERSIONS = [
  ["CDI NAV1 to NAV2 under VOR", {}, "NAV", "VOR", { cdiSource: "NAV2" }],
  ["CDI NAV1 to GPS under VOR", {}, "NAV", "VOR", { cdiSource: "GPS" }],
  ["CDI NAV2 to GPS under VOR", { cdiSource: "NAV2" }, "NAV", "VOR", { cdiSource: "GPS" }],
  ["CDI GPS to NAV1 under GPS", { cdiSource: "GPS" }, "NAV", "GPS", { cdiSource: "NAV1" }],
  ["CDI GPS to NAV2 under GPS", { cdiSource: "GPS" }, "NAV", "GPS", { cdiSource: "NAV2" }],
  ["CDI NAV2 to NAV1 under LOC", { cdiSource: "NAV2", radios: BOTH_LOC }, "NAV", "LOC", { cdiSource: "NAV1" }],
  ["CDI NAV1 to NAV2 under BC", { radios: BOTH_LOC, heading: 270, headingBug: 270 }, "BC", "BC", { cdiSource: "NAV2" }],
  ["CDI NAV1 to GPS under VAPP", {}, "APR", "VAPP", { cdiSource: "GPS" }],
  ["NAV1 retuned LOC to VOR under LOC", { radios: LOC1 }, "NAV", "LOC", { radios: tune("nav1", 110.4) }],
  ["NAV2 retuned LOC to VOR under LOC", { cdiSource: "NAV2", radios: LOC2 }, "NAV", "LOC", { radios: tune("nav2", 113.9) }],
  ["NAV1 retuned VOR to LOC under VOR", {}, "NAV", "VOR", { radios: LOC1 }],
  ["NAV2 retuned VOR to LOC under VAPP", { cdiSource: "NAV2" }, "APR", "VAPP", { radios: LOC2 }],
  ["NAV1 retuned LOC to another LOC under LOC", { radios: LOC1 }, "APR", "LOC", { radios: tune("nav1", 111.5) }],
  ["NAV2 retuned LOC to VOR under BC", { cdiSource: "NAV2", radios: LOC2, heading: 270, headingBug: 270 }, "BC", "BC", { radios: tune("nav2", 116.8) }],
];

test("H2-03: a navigation source change under an active NAV mode reverts to ROL, green and steady, wings level, from either bank", () => {
  for (const [what, before, key, mode, change] of REVERSIONS) for (const bank of [15, -18, 30]) {
    const where = `${what}, bank ${bank}`;
    const u = afcs({ ...before, roll: bank });
    assert.equal(u.press(key).display.lateralActive.text, mode, where);
    const o = u.fly(change);
    assert.deepEqual(o.display.lateralActive, ROL, where);
    assert.equal(o.display.lateralArmed.text, "", `${where}: nothing stays armed`);
    assert.equal(o.fd.roll, 0, `${where}: the command is wings level, not the ${bank} degree bank`);
    // Still banked a few seconds later: Roll Hold keeps wings level, and the cancelled mode does not come back.
    for (let i = 0; i < 30; i++) {
      const later = u.fly({ cdiDots: 0 });
      assert.deepEqual(later.display.lateralActive, ROL, `${where}, ${i + 1} updates later`);
      assert.equal(later.fd.roll, 0, `${where}, ${i + 1} updates later`);
    }
  }
});

test("H2-03: a source change on a captured glideslope also returns the vertical mode to PIT, green and steady", () => {
  for (const [cdiSource, radios, change] of [["NAV2", LOC2, { cdiSource: "GPS" }], ["NAV1", LOC1, { radios: tune("nav1", 110.4) }], ["NAV2", BOTH_LOC, { cdiSource: "NAV1" }]]) {
    for (const bank of [12, -20]) {
      const where = `${cdiSource} ${JSON.stringify(change)}, bank ${bank}`;
      const u = afcs({ cdiSource, radios, gs: 0, roll: bank });
      u.press("APR");
      assert.equal(u.fly().display.verticalActive.text, "GS", where);
      const o = u.fly(change);
      assert.deepEqual(o.display.lateralActive, ROL, where);
      assert.deepEqual(o.display.verticalActive, { text: "PIT", color: "green", flash: false }, where);
      assert.equal(o.fd.roll, 0, where);
    }
  }
});

test("H2-03: another VOR tuned under VOR or VAPP: ROL green, wings level, the mode armed again and recaptured", () => {
  for (const [nav, cdiSource, key, mode] of [["nav1", "NAV1", "NAV", "VOR"], ["nav2", "NAV2", "APR", "VAPP"]]) for (const bank of [16, -21]) {
    const where = `${cdiSource} ${mode}, bank ${bank}`;
    const u = afcs({ cdiSource, roll: bank });
    assert.equal(u.press(key).display.lateralActive.text, mode, where);
    const o = u.fly({ radios: tune(nav, nav === "nav1" ? 116.8 : 113.9), cdiDots: 1.5 });
    assert.deepEqual(o.display.lateralActive, ROL, where);
    assert.equal(o.display.lateralArmed.text, mode, where);
    assert.equal(o.fd.roll, 0, where);
    assert.equal(u.fly({ cdiDots: 0.2 }).display.lateralActive.text, mode, `${where}: recaptured`);
  }
});

test("H2-03 control: the mode's own key pressed again holds the bank in ROL, as a manual reversion, not wings level", () => {
  for (const [before, key, mode] of [[{}, "NAV", "VOR"], [{ radios: LOC1 }, "NAV", "LOC"], [{ cdiSource: "GPS" }, "NAV", "GPS"]]) for (const bank of [15, -18]) {
    const u = afcs({ ...before, roll: bank });
    assert.equal(u.press(key).display.lateralActive.text, mode);
    const o = u.press(key);
    assert.deepEqual(o.display.lateralActive, ROL, `${mode} ${bank}`);
    assert.equal(o.fd.roll, bank, `${mode}: ROL holds the ${bank} degree bank`);
  }
});

// ---------------------------------------------------------------------------------------------------------------------
// H2-05. Sources:
// - Pilot's Guide PROC steps, as `ProcFlow`'s ORDER cites them: SELECT APPROACH, ARRIVAL or DEPARTURE lists the selected
//   procedure's own transitions (and a departure's or arrival's runways); the cursor then steps to those lists.
// - The existing contract of the flow's other entries: SELECT (`select`), PROC (`open`), a new airport and LD APR
//   (`loadApproach`) each open on the first transition and runway (procedures.test.mjs, dp-star.test.mjs).
// So a transition or runway chosen for one procedure is not carried to another: scrolling the procedure list shows the
// new procedure on its first transition and runway, its preview starts there, and LOAD? loads that.
// Each procedure's lists have different names and lengths, so a kept index lands on a wrong row or on none.
const fix = (id, lat, lon) => ({ fix: id, lat, lon, type: "TF", alt: null, role: null });
const legsOf = (...ids) => ids.map((id, i) => fix(id, 33.3 + i * 0.03, -112 + ids.length * 0.01 + i * 0.02));
const DEP = "KDEP", ARR = "KARR";
const PROCS = {
  APR: [
    { airport: ARR, name: "RNAV (GPS) RWY 12", transitions: { AAONE: legsOf("AAONE", "AAMID"), AATWO: legsOf("AATWO"), AATRI: legsOf("AATRI", "AAXX") }, legs: legsOf("AAIF", "AAFAF", "AAMAP") },
    { airport: ARR, name: "RNAV (GPS) RWY 30", transitions: { BBONE: legsOf("BBONE"), BBTWO: legsOf("BBTWO", "BBMID") }, legs: legsOf("BBIF", "BBFAF", "BBMAP") },
    { airport: ARR, name: "GPS RWY 21", transitions: { CCONE: legsOf("CCONE"), CCTWO: legsOf("CCTWO"), CCTRI: legsOf("CCTRI"), CCFOR: legsOf("CCFOR") }, legs: legsOf("CCIF", "CCMAP") },
  ],
  SID: [
    { airport: DEP, name: "ALFA1", kind: "SID", runways: { RW03: legsOf("AR03"), RW21: legsOf("AR21"), RW12: legsOf("AR12") }, legs: legsOf("ACOMM"), transitions: { AXONE: legsOf("AXONE"), AXTWO: legsOf("AXTWO"), AXTRI: legsOf("AXTRI") } },
    { airport: DEP, name: "BRAVO2", kind: "SID", runways: { RW07: legsOf("BR07"), RW25: legsOf("BR25") }, legs: legsOf("BCOMM"), transitions: { BXONE: legsOf("BXONE"), BXTWO: legsOf("BXTWO") } },
    { airport: DEP, name: "CHAR3", kind: "SID", runways: { RW16: legsOf("CR16"), RW34: legsOf("CR34"), RW09: legsOf("CR09"), RW27: legsOf("CR27") }, legs: legsOf("CCOMM"), transitions: { CXONE: legsOf("CXONE"), CXTWO: legsOf("CXTWO"), CXTRI: legsOf("CXTRI"), CXFOR: legsOf("CXFOR") } },
  ],
  STAR: [
    { airport: ARR, name: "DELTA1", kind: "STAR", transitions: { DTONE: legsOf("DTONE"), DTTWO: legsOf("DTTWO"), DTTRI: legsOf("DTTRI") }, legs: legsOf("DCOMM"), runways: { RW12: legsOf("DR12"), RW30: legsOf("DR30"), RW21: legsOf("DR21") } },
    { airport: ARR, name: "ECHO2", kind: "STAR", transitions: { ETONE: legsOf("ETONE"), ETTWO: legsOf("ETTWO") }, legs: legsOf("ECOMM"), runways: { RW12: legsOf("ER12"), RW30: legsOf("ER30") } },
    { airport: ARR, name: "FOX3", kind: "STAR", transitions: { FTONE: legsOf("FTONE"), FTTWO: legsOf("FTTWO"), FTTRI: legsOf("FTTRI"), FTFOR: legsOf("FTFOR") }, legs: legsOf("FCOMM"), runways: { RW03: legsOf("FR03"), RW21: legsOf("FR21"), RW12: legsOf("FR12"), RW30: legsOf("FR30") } },
  ],
};
const PROC_STATE = {
  route: [DEP, "MIDPT", ARR], activeLeg: 1, lat: 33.5, lon: -112, magVar: 0, directFrom: null, vtf: false,
  points: [{ id: "MIDPT", type: "WPT", lat: 33.6, lon: -112.2 }],
  airports: [DEP, ARR].map((id, i) => ({ id, name: id, lat: 33.4 + i * 0.4, lon: -112, elev: 1000, runways: [], freqs: [], approaches: [] })),
  procedures: [...PROCS.APR, ...PROCS.SID, ...PROCS.STAR],
};
const procHost = () => {
  const h = { changes: [] };
  h.flow = new ProcFlow({ s: () => PROC_STATE, change: (p) => h.changes.push(p), close: () => {} });
  return h;
};
// The cursor's group order on the loading page, as the Pilot's Guide steps through it.
const LISTS = { APR: ["TRANS"], SID: ["RWY", "TRANS"], STAR: ["TRANS", "RWY"] };
const firstOf = (p) => [Object.keys(p.transitions)[0] ?? "", Object.keys(p.runways ?? {})[0] ?? ""];
const selected = (rows) => rows.filter((r) => r.sel).map((r) => r.label);
const ids = (pts) => pts.map((x) => x.id);

// The large knob back to the procedure list, then the last transition and the last runway of the procedure there.
const toList = (f) => {
  for (let i = 0; i < 8 && f.grp !== "APR"; i++) f.fms(true, -1);
  assert.equal(f.grp, "APR");
};
const pickLast = (f, kind) => {
  toList(f);
  for (const g of LISTS[kind]) {
    f.fms(true, 1);
    assert.equal(f.grp, g);
    for (let i = 0; i < 5; i++) f.fms(false, 1);
  }
};
const expectFirst = (f, kind, p, where) => {
  const v = f.loading(true);
  const [t, r] = firstOf(p);
  assert.equal(v.approaches.find((x) => x.cur)?.label, p.name, where);
  assert.deepEqual(selected(v.transitions), [t], `${where}: the transition`);
  assert.deepEqual(selected(v.runways), kind === "APR" ? [] : [r], `${where}: the runway`);
  assert.deepEqual(v.sequence.map((x) => x.label), ids(procedurePoints(p, t, r)), `${where}: the preview`);
};

test("H2-05: scrolling SELECT APPROACH, ARRIVAL or DEPARTURE opens each procedure on its own first transition and runway", () => {
  for (const kind of ["APR", "STAR", "SID"]) {
    const [a, b, c] = PROCS[kind];
    const { flow: f } = procHost();
    f.open();
    f.select(kind);
    expectFirst(f, kind, a, `${kind} ${a.name} on opening`);
    // The last transition and runway on the first procedure, then on to the next, both ways, and back.
    for (const [from, to, d] of [[a, b, 1], [b, c, 1], [c, b, -1], [b, a, -1], [a, c, 2]]) {
      pickLast(f, kind);
      const v = f.loading(true);
      const [lt, lr] = [Object.keys(from.transitions).at(-1), Object.keys(from.runways ?? {}).at(-1)];
      assert.deepEqual(selected(v.transitions), [lt], `${kind} ${from.name}: the last transition picked`);
      if (kind !== "APR") assert.deepEqual(selected(v.runways), [lr], `${kind} ${from.name}: the last runway picked`);
      toList(f);
      for (let i = 0; i < Math.abs(d); i++) f.fms(false, Math.sign(d));
      expectFirst(f, kind, to, `${kind}: ${from.name} to ${to.name}`);
    }
  }
});

test("H2-05: LOAD? after scrolling loads the new procedure from its first transition (and runway)", () => {
  for (const kind of ["APR", "STAR", "SID"]) {
    const [a, b] = PROCS[kind];
    const h = procHost();
    const f = h.flow;
    f.open();
    f.select(kind);
    pickLast(f, kind);
    toList(f);
    f.fms(false, 1);
    for (let i = 0; i < 8 && f.grp !== "LOAD"; i++) f.fms(true, 1);
    assert.equal(f.grp, "LOAD", kind);
    f.ent();
    assert.equal(h.changes.length, 1, `${kind}: loaded`);
    const [t, r] = firstOf(b);
    const want = ids(procedurePoints(b, t, r));
    const got = ids(h.changes[0].route.filter((x) => typeof x !== "string"));
    for (const id of want) assert.ok(got.includes(id), `${kind} ${b.name}: ${id} of ${t}${r ? " and " + r : ""} loaded; got ${got}`);
    // Nothing of the other transitions and runways, nor of the procedure scrolled away from.
    const legsIds = (o = {}, skip = 0) => Object.values(o).slice(skip).flat().map((l) => l.fix);
    for (const id of [...legsIds(b.transitions, 1), ...legsIds(b.runways, 1), ...legsIds(a.transitions), ...legsIds(a.runways)]) {
      assert.ok(!got.includes(id), `${kind}: ${id} is not loaded; got ${got}`);
    }
  }
});

// The same through the PFD's PROC window and the MFD's PROC page, Classic and NXi: both use the one flow.
test("H2-05: through PROC on the Classic and NXi PFD and MFD, the next arrival opens on its first transition and runway", () => {
  const units = [
    ["Classic PFD", () => new PfdController({ startup: 0 }), (c) => c.windowView()],
    ["NXi PFD", () => new PfdController({ startup: 0 }, NXI), (c) => c.windowView()],
    ["Classic MFD", () => new MfdController({}), (c) => c.current.view().loading],
    ["NXi MFD", () => new MfdController({}, NXI_MFD), (c) => c.current.view().loading],
  ];
  const [a, b] = PROCS.STAR;
  for (const [name, make, view] of units) {
    const c = make();
    try {
      c.set(PROC_STATE);
      const K = (control, value = 1) => c.input({ control, value });
      K("PROC");
      K("FMS_INNER", 1); // SELECT APPROACH to SELECT ARRIVAL
      K("ENT");
      // ENT on the arrival goes to its transitions; the last one, then on to the runways, the last one.
      K("ENT");
      for (let i = 0; i < 4; i++) K("FMS_INNER", 1);
      K("ENT");
      for (let i = 0; i < 4; i++) K("FMS_INNER", 1);
      let v = view(c);
      const picked = name.endsWith("PFD") ? [v.trans, v.rwy] : [selected(v.transitions)[0], selected(v.runways)[0]];
      assert.deepEqual(picked, [Object.keys(a.transitions).at(-1), Object.keys(a.runways).at(-1)], `${name}: picked on ${a.name}`);
      K("FMS_OUTER", -1);
      K("FMS_OUTER", -1); // back to the arrival
      K("FMS_INNER", 1);
      v = view(c);
      const shown = name.endsWith("PFD") ? [v.procedure, v.trans, v.rwy] : [v.approaches.find((x) => x.cur)?.label, selected(v.transitions)[0], selected(v.runways)[0]];
      assert.deepEqual(shown, [b.name, ...firstOf(b)], name);
    } finally {
      c.destroy();
    }
  }
});

// ---------------------------------------------------------------------------------------------------------------------
// H2-07. Sources:
// - PHAK (FAA-H-8083-25C), chapter 16, Magnetic Variation: a true direction is converted to magnetic by subtracting
//   easterly variation and adding westerly ("east is least, west is best").
// - README: `magVar` is east positive; the NRST pages give magnetic bearing (src/nav.ts `nearest`'s contract, "with
//   magnetic bearing and distance").
// So magnetic = true - magVar. The true bearings below come from the spherical initial course, computed here, to points
// spread unevenly around the aircraft (none opposite another), with east, west and zero variation and one case each way
// across north.
const AC = { lat: 33.42, lon: -112.02 };
const trueBearing = (a, b) => {
  const r = Math.PI / 180, [p1, p2, dl] = [a.lat * r, b.lat * r, (b.lon - a.lon) * r];
  return wrap(Math.atan2(Math.sin(dl) * Math.cos(p2), Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl)) / r);
};
const SPOTS = [[33.80, -111.70], [33.10, -111.50], [33.30, -112.60], [33.95, -112.08], [33.05, -112.12], [33.47, -111.40], [33.90, -111.95]];
const VARS = [12.5, -9, 0, 17, -14];
const near = (got, want, what) => {
  const e = Math.abs(((got - want + 540) % 360) - 180);
  assert.ok(e < 0.05, `${what}: bearing ${got}, expected ${want.toFixed(2)} (true minus east variation)`);
};
const nrstData = (prefix) => {
  const at = SPOTS.map(([lat, lon], i) => ({ id: `${prefix}${"ABCDEFG"[i]}`, lat, lon }));
  return {
    airports: at.map((p) => ({ ...p, id: `K${p.id}`, name: p.id, elev: 1000, runways: [{ id: "09-27", length: 6000, width: 100, surface: "ASPHALT" }], freqs: [], approaches: [] })),
    points: [
      ...at.map((p) => ({ ...p, id: `V${p.id}`, type: "VOR", freq: "113.90" })),
      ...at.map((p) => ({ ...p, id: `N${p.id}`, type: "NDB", freq: "338" })),
      ...at.map((p) => ({ ...p, id: `F${p.id}`, type: "FIX" })),
      ...at.map((p) => ({ ...p, id: `U${p.id}`, type: "WPT" })),
    ],
    stations: at.flatMap((p, i) => [
      { type: "ARTCC", id: `Z${i}`, name: "CENTER", lat: p.lat, lon: p.lon, freq: "133.650" },
      { type: "FSS", id: `R${i}`, name: "RADIO", lat: p.lat, lon: p.lon, freq: "122.200" },
      { type: "WX", id: `W${i}`, name: "ATIS", lat: p.lat, lon: p.lon, freq: "126.025" },
    ]),
  };
};
const checkRows = (rows, magVar, what) => {
  assert.ok(rows.length >= SPOTS.length, `${what}: ${rows.length} rows`);
  for (const r of rows) near(r.brg, wrap(trueBearing(AC, r.item) - magVar), `${what} ${r.item.id}, variation ${magVar}`);
};

test("H2-07: the expected bearings span the compass, and variation moves them both ways across north", () => {
  const t = SPOTS.map(([lat, lon]) => trueBearing(AC, { lat, lon }));
  assert.ok(t.some((b) => b < 45) && t.some((b) => b > 90 && b < 180) && t.some((b) => b > 180 && b < 270) && t.some((b) => b > 330), `true bearings ${t}`);
  assert.ok(t.some((b) => b < 17) && t.some((b) => b > 346), "17 E puts one past 360 back, 14 W one past 0");
});

test("H2-07: the Classic and NXi PFD NRST window shows magnetic bearing, true minus east variation", () => {
  for (const [name, profile] of [["Classic", undefined], ["NXi", NXI]]) for (const magVar of VARS) {
    const c = new PfdController({ startup: 0 }, profile);
    try {
      c.set({ ...nrstData("P"), ...AC, magVar });
      c.openWindow("NRST");
      const v = c.windowView();
      assert.equal(v.kind, "NRST");
      checkRows(v.list, magVar, `${name} PFD NRST`);
    } finally {
      c.destroy();
    }
  }
});

test("H2-07: the Classic and NXi MFD NRST pages show magnetic bearing, true minus east variation", () => {
  for (const [name, profile] of [["Classic", undefined], ["NXi", NXI_MFD]]) for (const magVar of VARS) {
    const c = new MfdController({}, profile);
    try {
      c.set({ ...nrstData("M"), ...AC, magVar });
      checkRows(c.page("NearestAirports").view().list, magVar, `${name} NRST - NEAREST AIRPORTS`);
      for (const page of ["NearestVOR", "NearestNDB", "NearestIntersections"]) checkRows(c.page(page).view().items, magVar, `${name} ${page}`);
      checkRows(c.page("NearestUserWaypoints").view().items, magVar, `${name} NRST - NEAREST USER WPTS`);
      const f = c.page("NearestFrequencies").view();
      checkRows(f.wx, magVar, `${name} NRST - NEAREST FREQUENCIES WX`);
      for (const k of ["ARTCC", "FSS"]) near(f[k].brg, wrap(trueBearing(AC, f[k].item) - magVar), `${name} ${k}, variation ${magVar}`);
    } finally {
      c.destroy();
    }
  }
});

// ---------------------------------------------------------------------------------------------------------------------
// H2-14. Sources:
// - vue/state.ts, `FlightState.turnRate`: "Turn rate in standard-rate units: 1 = 3 degrees/s right".
// - README and `PfdState.turnRate` (src/pfd-controller.ts): "Rate of turn, degrees per second, positive right"; the
//   trend vector shows the heading 6 seconds ahead.
// So Glass.vue gives the PFD three times the kit's value, with the same sign.
// Vue is an optional peer and is not installed. Glass.vue's <script setup> is extracted, its types stripped with the
// TypeScript dev dependency, and run against stand-ins for Vue's lifecycle functions and the display: the real
// `courseReadout` and `tuneNav` modules, and a GlassPfd that records what it is given. No Vue at run time.
function mountGlass(state, extra = {}) {
  const sfc = readFileSync(new URL("../vue/Glass.vue", import.meta.url), "utf8");
  const script = sfc.match(/<script setup lang="ts">([\s\S]*?)<\/script>/)?.[1];
  assert.ok(script, "Glass.vue has a <script setup lang=\"ts\">");
  const js = ts.transpileModule(script, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const hooks = { mounted: [], unmounted: [], watchers: [], refs: [] };
  const sets = [];
  class GlassPfd {
    aligning = false;
    constructor(el, options) { this.options = options; }
    set(s) { sets.push(s); }
    destroy() {}
  }
  const modules = {
    vue: {
      onMounted: (f) => hooks.mounted.push(f), onUnmounted: (f) => hooks.unmounted.push(f),
      ref: () => { const r = { value: undefined }; hooks.refs.push(r); return r; },
      watch: (source, cb) => hooks.watchers.push({ source, cb }),
    },
    "glass-cockpit-web": { GlassPfd, GlassMfd: GlassPfd, AFCS_KEYS: [] },
    "glass-cockpit-web/navigation": navigation,
    "glass-cockpit-web/radio": radio,
  };
  const require = (id) => { assert.ok(id in modules, `Glass.vue imports ${id}`); return modules[id]; };
  const props = { state, ...extra };
  const withDefaults = (p, d) => { for (const [k, v] of Object.entries(d)) if (p[k] === undefined) p[k] = v; return p; };
  new Function("require", "exports", "withDefaults", "defineProps", "defineEmits", js)(require, {}, withDefaults, () => props, () => () => {});
  return { hooks, sets, props };
}

test("H2-14: Glass.vue gives the PFD the kit's turn rate in degrees per second (standard rate is 3), sign kept", async () => {
  const level = { pitch: 0, roll: 0, turnRate: 1, slip: 0, ias: 100, alt: 3000, vsi: 0, baro: 29.92, heading: 90, headingBug: 90, course: 90, cdi: 0, from: false, gs: null, adf: null };
  const g = mountGlass(level);
  assert.equal(g.hooks.mounted.length, 1);
  g.hooks.refs[0].value = {}; // the template's box
  await g.hooks.mounted[0]();
  assert.ok(g.sets.length > 0, "drawn on mount");
  assert.equal(g.sets.at(-1).turnRate, 3, "one standard-rate unit right is 3 degrees per second right");
  // Redrawn on each state change, through the component's watcher.
  for (const [units, dps] of [[-1, -3], [0.5, 1.5], [-2 / 3, -2], [2, 6], [0, 0], [1 / 3, 1], [-1.5, -4.5]]) {
    g.props.state = { ...g.props.state, turnRate: units, heading: 123 };
    for (const w of g.hooks.watchers) w.cb();
    const s = g.sets.at(-1);
    assert.ok(Math.abs(s.turnRate - dps) < 1e-9, `${units} standard-rate units: ${s.turnRate} degrees per second, expected ${dps}`);
    assert.equal(s.heading, 123, "heading passes through unconverted");
  }
});
