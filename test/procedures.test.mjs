// PROC: the PROCEDURES flow both units share (the MFD page and the PFD window).
import { test } from "node:test";
import assert from "node:assert/strict";
import { ProcFlow, PROC_MENU } from "../dist/procedures.js";
import { MIN_ALT_MAX } from "../dist/apr-info.js";

const leg = (fix, lat, role) => ({ fix, lat, lon: -112, type: "TF", alt: null, role });
const legs = [leg("ONEIF", 33.25, "IF"), leg("TWOFA", 33.32, "FAF"), leg("RW36", 33.395, "MAP"), leg("THREE", 33.5, "MISSED")];
const host = () => {
  const h = {
    s: {
      route: ["ABC", "KAAA"], activeLeg: 1, lat: 33, lon: -112, points: [{ id: "ABC", type: "VOR", lat: 33.5, lon: -111.85 }],
      airports: [{ id: "KAAA", name: "Demo Field", lat: 33.4, lon: -112, runways: [], freqs: [], approaches: [] }],
      procedures: ["ILS RWY 36", "RNAV (GPS) RWY 36"].map((name) => ({ airport: "KAAA", name, transitions: { VECTORS: [] }, legs })),
    },
    changes: [], closed: 0,
  };
  h.flow = new ProcFlow({ s: () => h.s, change: (p) => h.changes.push(p), close: () => h.closed++ });
  return h;
};

test("PROC opens on SELECT APPROACH, with the plan's destination", () => {
  const h = host();
  h.flow.open();
  assert.equal(h.flow.view, "menu");
  assert.equal(PROC_MENU[h.flow.item], "SELECT APPROACH");
  assert.equal(h.flow.airport, "KAAA");
  assert.deepEqual(PROC_MENU.map((_, i) => h.flow.enabled(i)), [false, false, false, true, true, true], "nothing loaded yet");
});

test("ACTIVATE an approach the GPS may not fly asks first, then loads it", () => {
  const h = host();
  h.flow.open();
  h.flow.ent(); // SELECT APPROACH
  assert.equal(h.flow.view, "select");
  h.flow.ent(); // the ILS, one transition: on to MINIMUMS
  h.flow.ent(); // minimums off: on to LOAD?
  assert.equal(h.flow.grp, "LOAD");
  h.flow.fms(true, 1);
  h.flow.ent(); // ACTIVATE?
  assert.equal(h.flow.view, "ask");
  h.flow.ent(); // YES
  assert.equal(h.closed, 1);
  assert.deepEqual(h.changes[0].route.map((r) => (typeof r === "string" ? r : r.id)), ["ABC", "KAAA", "ONEIF", "TWOFA", "RW36", "THREE"]);
});

// The trainer: LOAD? asks NOT APPROVED FOR GPS too, with its own question; NO leaves the plan as it was.
test("LOAD? on an approach the GPS may not fly asks 'Load approach?'; NO loads nothing", () => {
  const h = host();
  h.flow.open();
  h.flow.ent(); // SELECT APPROACH: the ILS
  h.flow.ent(); // MINIMUMS
  h.flow.ent(); // LOAD?
  h.flow.ent();
  assert.deepEqual([h.flow.view, h.flow.question(), h.flow.yes], ["ask", "Load approach?", true]);
  h.flow.fms(false, 1); // NO
  h.flow.ent();
  assert.deepEqual([h.flow.view, h.changes.length], ["select", 0]);
  h.flow.fms(true, 1); // ACTIVATE?
  h.flow.ent();
  assert.equal(h.flow.question(), "Activate approach?");
});

// The trainer opens PROCEDURES on the most relevant ACTIVATE item; ACTIVATE MISSED APPROACH needs the approach active.
test("PROC opens on ACTIVATE APPROACH with one loaded, ACTIVATE MISSED APPROACH with it active", () => {
  const h = host();
  h.flow.open();
  h.flow.ent();
  h.flow.fms(false, 1); // RNAV (GPS) RWY 36
  h.flow.ent();
  h.flow.ent(); // LOAD?
  h.flow.ent(); // a GPS approach: no question
  assert.equal(h.changes.length, 1);
  h.s = { ...h.s, ...h.changes[0] };
  h.flow.open();
  assert.equal(PROC_MENU[h.flow.item], "ACTIVATE APPROACH");
  assert.deepEqual(PROC_MENU.map((_, i) => h.flow.enabled(i)), [true, true, false, true, true, true], "loaded, not active: MISSED grey");
  h.s.activeLeg = 3; // TWOFA
  h.flow.open();
  assert.equal(PROC_MENU[h.flow.item], "ACTIVATE MISSED APPROACH");
  h.s.activeLeg = 5; // THREE: the missed approach in progress
  h.flow.open();
  assert.equal(PROC_MENU[h.flow.item], "ACTIVATE APPROACH");
  assert.equal(h.flow.enabled(2), false);
});

test("LOAD cannot turn a removed active approach leg into guidance for its replacement", () => {
  for (const start of [[], ["ABC", "KAAA"]]) {
    const h = host();
    h.s.route = [...start, ...legs.map((l) => ({ ...l, id: l.fix, type: "WPT", approach: "OLD" }))];
    h.s.activeLeg = start.length + 2;
    h.s.procedures[1].legs = legs.slice(2); // shorter, old index would be outside the plan
    h.flow.loadApproach("KAAA", "RNAV (GPS) RWY 36");
    h.flow.ent();
    h.flow.ent();
    Object.assign(h.s, h.changes[0]);
    assert.equal(h.s.activeLeg, -1);
    assert.equal(h.s.directFrom, null);
    assert.equal(h.s.vtf, false);
    assert.equal(h.s.susp, false);
    h.flow.open();
    assert.equal(h.flow.enabled(2), false, "activate missed is unavailable until activation");
    h.flow.ent();
    assert.equal(h.changes[1].activeLeg, start.length);
  }
});

test("loading without a plan stays inactive, and an empty procedure cannot erase a plan", () => {
  const h = host();
  h.s.route = [];
  h.flow.loadApproach("KAAA", "RNAV (GPS) RWY 36");
  h.flow.ent();
  h.flow.ent();
  assert.equal(h.changes[0].activeLeg, -1);
  Object.assign(h.s, h.changes[0]);
  h.s.procedures[1].legs = [];
  h.flow.loadApproach("KAAA", "RNAV (GPS) RWY 36");
  h.flow.ent();
  h.flow.ent();
  assert.equal(h.changes.length, 1);
});

test("a hold or manual fix past the first missed approach fix cannot restart missed guidance", () => {
  const h = host();
  const approach = "RNAV (GPS) RWY 36";
  const fixes = legs.map(l => ({ id: l.fix, type: "WPT", lat: l.lat, lon: l.lon, role: l.role, approach }));
  h.s.route.push(...fixes, { ...fixes.at(-1), role: undefined, hold: { course: 0, time: 1, turn: "R" } }, "ABC");
  for (let i = 2; i < h.s.route.length; i++) {
    h.s.activeLeg = i;
    h.flow.open();
    assert.equal(h.flow.enabled(2), i < 5, "active index " + i);
  }
});

test("confirmation accepts an equal host copy of the same route and procedure", () => {
  const h = host();
  h.flow.loadApproach("KAAA", "ILS RWY 36");
  h.flow.ent(); h.flow.ent();
  assert.equal(h.flow.view, "ask");
  h.s.procedures = structuredClone(h.s.procedures);
  h.flow.ent();
  assert.equal(h.changes.length, 1);
  Object.assign(h.s, h.changes[0]);
  h.flow.open();
  h.flow.ent();
  assert.equal(h.flow.view, "ask");
  h.s.route = structuredClone(h.s.route);
  h.flow.ent();
  assert.equal(h.changes.at(-1).activeLeg, 2);
});

test("activating a loaded approach or vectors-to-final restores the original track", () => {
  for (const vectors of [false, true]) {
    const h = host();
    h.s.route[0] = { ...h.s.points[0], id: "ABCp", parallel: "ABC" };
    h.s.route.push(...legs.map(l => ({ id: l.fix, type: "WPT", lat: l.lat, lon: l.lon, role: l.role, approach: "RNAV (GPS) RWY 36" })));
    h.flow.open();
    if (vectors) h.flow.fms(true, -1);
    h.flow.ent();
    const applied = { ...h.s, ...h.changes[0] };
    assert.equal(applied.activeLeg, vectors ? 3 : 2);
    assert.equal(applied.route[0], "ABC");
    assert.equal(applied.vtf, vectors);
  }
});

test("a question about one approach never activates a different one", () => {
  const h = host();
  h.s.route.push({ id: "FIX", type: "WPT", lat: 33, lon: -112, approach: "ILS RWY 36" });
  h.flow.open();
  h.flow.ent();
  assert.equal(h.flow.view, "ask");
  h.s.route[2] = { ...h.s.route[2], approach: "ILS RWY 18" };
  h.flow.ent();
  assert.deepEqual(h.changes, []);
});

test("an approval cannot transfer to a different airport's same-named approach or a new database entry", () => {
  const h = host();
  h.s.route.push({ id: "ONEIF", type: "WPT", lat: 33, lon: -112, approach: "ILS RWY 36" });
  h.flow.open();
  h.flow.ent();
  h.s.route[2] = { ...h.s.route[2], id: "TWOIF", lat: 35 };
  h.flow.ent();
  assert.deepEqual(h.changes, []);
  h.flow.loadApproach("KAAA", "ILS RWY 36");
  h.flow.ent();
  h.flow.ent();
  assert.equal(h.flow.view, "ask");
  h.s.procedures.reverse();
  h.flow.ent();
  assert.deepEqual(h.changes, []);
});

test("CLR steps back: NOT APPROVED FOR GPS, then the menu, then closes", () => {
  const h = host();
  h.flow.open();
  h.flow.ent();
  h.flow.clr();
  assert.equal(h.flow.view, "menu");
  h.flow.clr();
  assert.equal(h.closed, 1);
});

// Pilot's Guide: LD APR on the Nearest Airports page opens the approach loading page with the transitions field highlighted.
test("LD APR opens SELECT APPROACH on that airport and approach, at the transition", () => {
  const h = host();
  h.s.procedures[1].transitions = { VECTORS: [], ABC: [] };
  assert.equal(h.flow.loadApproach("KAAA", "RNAV (GPS) RWY 36"), true);
  assert.deepEqual([h.flow.view, h.flow.airport, h.flow.apr, h.flow.grp], ["select", "KAAA", 1, "TRANS"]);
  assert.equal(h.flow.loadApproach("KAAA", "ILS RWY 36"), true);
  assert.equal(h.flow.grp, "MIN", "one transition: straight to MINIMUMS");
  assert.equal(h.flow.loadApproach("KAAA", "VOR RWY 18"), false, "no procedure data for it");
});

// Pilot's Guide, approach loading: the transition (if more than one), then MINIMUMS (ENT skips them), then LOAD?.
test("SELECT APPROACH steps approach, transition, minimums, then LOAD?", () => {
  const h = host();
  h.s.procedures[0].transitions = { VECTORS: [], ABC: [] };
  h.flow.open();
  h.flow.ent();
  const steps = [];
  for (let i = 0; i < 4; i++) {
    steps.push(h.flow.grp);
    h.flow.ent();
  }
  assert.deepEqual(steps, ["APR", "TRANS", "MIN", "LOAD"]);
  assert.equal(h.flow.view, "ask", "the ILS: NOT APPROVED FOR GPS on LOAD? too");
  h.flow.ent(); // YES
  assert.equal(h.changes.length, 1, "YES loads it");
});

test("BARO minimums: on at the field elevation, 10 ft steps, and loading sets them", () => {
  const h = host();
  h.s.airports[0].elev = 1135;
  h.flow.open();
  h.flow.ent();
  h.flow.ent(); // to MINIMUMS
  h.flow.fms(false, 1); // BARO
  assert.equal(h.flow.baro, 1200);
  h.flow.ent();
  assert.equal(h.flow.grp, "MINALT");
  h.flow.fms(false, -2);
  h.flow.ent();
  assert.equal(h.flow.grp, "LOAD");
  h.flow.ent();
  h.flow.ent(); // YES to NOT APPROVED FOR GPS
  assert.equal(h.changes[0].minimums, 1180);
});

test("the loading page opens on the minimums already set, and OFF there turns them off", () => {
  const h = host();
  h.s.minimums = 1500;
  h.flow.open();
  h.flow.ent();
  assert.deepEqual([h.flow.baro, h.flow.loading(true).min.alt], [1500, "1500FT"]);
  h.flow.ent(); // to MINIMUMS
  h.flow.fms(false, 1); // OFF
  h.flow.ent();
  h.flow.ent(); // LOAD?
  h.flow.ent(); // YES to NOT APPROVED FOR GPS
  assert.equal(h.changes[0].minimums, null);
  assert.equal(h.flow.loadApproach("KAAA", "ILS RWY 36"), true);
  assert.equal(h.flow.baro, 1500, "LD APR too");
});

test("with one transition the large knob skips TRANS, as ENT does", () => {
  const h = host();
  h.flow.open();
  h.flow.ent();
  h.flow.fms(true, 1);
  assert.equal(h.flow.grp, "MIN");
  h.s.procedures[0].transitions = { VECTORS: [], ABC: [] };
  h.flow.fms(true, -1);
  assert.equal(h.flow.grp, "TRANS");
});

test("the minimum altitude stops at MIN_ALT_MAX and 0", () => {
  const h = host();
  h.s.minimums = MIN_ALT_MAX - 10;
  h.flow.open();
  h.flow.ent();
  h.flow.ent();
  h.flow.ent(); // MINALT
  h.flow.fms(false, 5);
  assert.equal(h.flow.baro, MIN_ALT_MAX);
  h.flow.fms(false, -5000);
  assert.equal(h.flow.baro, 0);
});

test("the loading page's points are the sequence it lists", () => {
  const h = host();
  h.flow.open();
  h.flow.ent();
  const v = h.flow.loading(true);
  assert.deepEqual(v.points.map((p) => p.id), v.sequence.map((r) => r.label));
});

test("the loading page's view: approaches, the fix sequence with roles, and LOAD? under the cursor", () => {
  const h = host();
  h.flow.open();
  h.flow.ent();
  h.flow.ent();
  h.flow.ent();
  const v = h.flow.loading(true);
  assert.deepEqual(v.approaches.map((r) => [r.label, r.cur]), [["ILS RWY 36", false], ["RNAV (GPS) RWY 36", false]]);
  assert.deepEqual(v.sequence.map((r) => [r.label, r.role]), [["ONEIF", "IF"], ["TWOFA", "FAF"], ["RW36", "MAP"], ["THREE", "MA"]]);
  assert.deepEqual([v.load, v.activate, v.min.mode], [true, false, "OFF"]);
});

test("an airport with no approach data lists NONE", () => {
  const h = host();
  h.s.procedures = [];
  h.flow.open();
  h.flow.ent();
  assert.deepEqual(h.flow.loading(true).approaches.map((r) => [r.label, r.cur, r.dim]), [["NONE", false, true]]);
});
