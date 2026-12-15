// Mutation survivors (verification/mutation/BASELINE.md #25, #26, #27, #29) in procedures, the PFD's glidepath memory,
// the ATK offset window and the NASR build. Each expectation comes from the source named in its test.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ProcFlow } from "../dist/procedures.js";
import { PfdController } from "../dist/pfd-controller.js";
import { FplTool } from "../dist/fpl-tools.js";
import { IdEntry } from "../dist/ui.js";
import { buildNasr } from "../dist/navdata.js";

// --- #25: ACTIVATE with a named transition is not vectors-to-final ---

const leg = (fix, lat, role) => ({ fix, lat, lon: -112, type: "TF", alt: null, role });
const legs = [leg("ONEIF", 33.25, "IF"), leg("TWOFA", 33.32, "FAF"), leg("RW36", 33.395, "MAP"), leg("THREE", 33.5, "MISSED")];
const procHost = () => {
  const h = {
    s: {
      route: ["ABC", "KAAA"], activeLeg: 1, lat: 33, lon: -112, points: [{ id: "ABC", type: "VOR", lat: 33.5, lon: -111.85 }],
      airports: [{ id: "KAAA", name: "Demo Field", lat: 33.4, lon: -112, runways: [], freqs: [], approaches: [] }],
      procedures: [{ airport: "KAAA", name: "RNAV (GPS) RWY 36", transitions: { VECTORS: [], ABC: [leg("ABC", 33.5, "IAF")] }, legs }],
    },
    changes: [], closed: 0,
  };
  h.flow = new ProcFlow({ s: () => h.s, change: (p) => h.changes.push(p), close: () => h.closed++ });
  return h;
};
const activate = (transition) => {
  const h = procHost();
  h.flow.open();
  h.flow.ent(); // SELECT APPROACH: the approach
  h.flow.ent(); // to TRANS
  h.flow.fms(false, transition); // 0 VECTORS, 1 ABC
  h.flow.ent(); // MINIMUMS
  h.flow.ent(); // LOAD?
  h.flow.fms(true, 1); // ACTIVATE?
  h.flow.ent();
  return h.changes.at(-1);
};

test("ACTIVATE with the VECTORS transition is vectors-to-final; with a named transition it is not (Pilot's Guide, Activating an Approach / Vectors to Final; procedures.ts load)", () => {
  const vtf = activate(0);
  assert.equal(vtf.vtf, true);
  const full = activate(1);
  assert.equal(full.vtf, false, "ABC transition: the full approach");
  assert.ok(full.route.some((r) => (r.id ?? r) === "ABC" && r.approach), "the transition's IAF is in the plan");
});

// --- #26: NO GP only after losing a glidepath ---

const route = ["IAF", "FAF", "MAP", "MISSED"].map((role) => ({ id: role, role, approach: "RNAV 36" }));
const pfd = (patch) => {
  const p = new PfdController({ startup: 0 });
  p.set({ radios: { ...p.state.radios, nav1: { active: 113.5 }, nav2: { active: 109.3 } }, heading: 350, course: 0, gs: 0.4, ...patch });
  return p;
};

test("an LNAV approach that never had a glidepath shows no glidepath, not NO GP (Nav III Pilot's Guide Fig. 2-11; pfd-controller.ts: an ordinary LNAV never had a GP to lose)", () => {
  for (const gpsMode of ["LNAV", "LP"]) {
    const u = pfd({ route, activeLeg: 2, cdiSource: "GPS", gpsMode });
    u.set({ ias: 100 });
    assert.equal(u.glide(), null, gpsMode);
    u.set({ gs: null });
    assert.equal(u.glide(), null, gpsMode);
  }
  // On NAV2 with an LPV annunciated (no GPS guidance), then switched to GPS LNAV: no glidepath was flown on GPS.
  const v = pfd({ route, activeLeg: 2, cdiSource: "NAV2", gpsMode: "LPV" });
  v.set({ cdiSource: "GPS", gpsMode: "LNAV" });
  assert.equal(v.glide(), null);
});

// --- #27: ATK offset on the active leg, ahead of an off-course aircraft ---

const pt = (id, lat, lon) => ({ id, type: "FIX", lat, lon });
const [A, B, C, D] = [pt("A", 0, 0), pt("B", 0, 1), pt("C", 0, 2), pt("D", 1, 2)];
const plan = { points: [A, B, C, D], airports: [], route: ["A", "B", "C", "D"], activeLeg: 2, lat: 0, lon: 1.5, directFrom: null, vtf: false, magVar: 0 };

test("ATK offset ahead of an off-course aircraft along the leg becomes the active waypoint (Pilot's Guide, Create ATK Offset Waypoint; fpl-tools.ts: along-track, not slant distance)", () => {
  const off = { ...plan, lat: 0.2, lon: 1.5 }; // 12 nm north of B-C, abeam lon 1.5 (30 nm before C)
  const t = new FplTool(new IdEntry(null, 5));
  t.open("Create ATK Offset Waypoint", off, 1);
  for (let i = 0; i < 30; i++) t.fms(off, false, 1); // +31 nm after B: 29 nm before C, 1 nm ahead along track
  assert.equal(t.rows(off).find((r) => r.label === "OFFSET").value, "+31NM");
  assert.equal(t.ent(off).patch.activeLeg, 2, "the new waypoint, at index 2, is active");
});

test("ATK offset behind an off-course aircraft along the leg is not the active waypoint (same source)", () => {
  const off = { ...plan, lat: 0.3, lon: 1.5 }; // 18 nm north, abeam lon 1.5
  const t = new FplTool(new IdEntry(null, 5));
  t.open("Create ATK Offset Waypoint", off, 1);
  for (let i = 0; i < 28; i++) t.fms(off, false, 1); // +29 nm: 1 nm behind
  assert.equal(t.ent(off).patch.activeLeg, 3, "C stays active, now at index 3");
});

// --- #29: the VHF communication band ---

const fixture = (f) => JSON.parse(readFileSync(new URL(`fixtures/${f}`, import.meta.url), "utf8"));
const rows = fixture("nasr-rows.json");

test("NASR stations keep VHF communication frequencies 118.000 to 136.975 MHz and drop the rest (47 CFR 87.173: 117.975-137 MHz aeronautical mobile)", () => {
  const rcag = rows.FRQ.find((r) => r.FACILITY_TYPE === "RCAG");
  const freqs = ["118.000", "136.975", "117.950", "137.000", "121.500"];
  const more = { ...rows, FRQ: [...rows.FRQ, ...freqs.map((FREQ) => ({ ...rcag, FREQ }))] };
  const got = new Set(buildNasr("2026-10-29", more, []).stations.map((s) => s[5]));
  assert.ok(got.has("118.000"));
  assert.ok(got.has("136.975"));
  assert.ok(got.has("121.500"));
  assert.ok(!got.has("117.950"));
  assert.ok(!got.has("137.000"));
});
