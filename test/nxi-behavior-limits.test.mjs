// NXi flight plan capacity: 100 waypoints including airways and procedures, "Flight plan is full. Remove unnecessary
// waypoints." past that (G1000 NXi Pilot's Guide 190-02257-00, p.192 / PDF 208; p.186 / PDF 202). Classic stays at 99.
import { test } from "node:test";
import assert from "node:assert/strict";
import { MfdController } from "../dist/mfd-controller.js";
import { PfdController } from "../dist/pfd-controller.js";
import { NXI } from "../dist/nxi/profile.js";
import { NXI_MFD } from "../dist/nxi/mfd-profile.js";
import { CLASSIC, CLASSIC_MFD } from "../dist/profiles/classic.js";

const points = ["ABC", "ONE", "TWO"].map((id, i) => ({ id, type: "FIX", lat: 33 + i * .1, lon: -112 }));
const plan = (n) => Array.from({ length: n }, (_, i) => (i === n - 1 ? "KAAA" : "ABC"));
const airports = [{ id: "KAAA", name: "Field", lat: 33.4, lon: -112, runways: [], freqs: [], approaches: [] }];
const legs = ["IF", "FAF", "MAP", "MISSED"].map((role, i) => ({ fix: "FI" + i, role, type: "TF", lat: 33 + i / 10, lon: -112, alt: null }));
const procedures = [{ airport: "KAAA", name: "RNAV (GPS) RWY 36", transitions: { VECTORS: [] }, legs }];
const FULL = ["Flight plan is full.", "Remove unnecessary", "waypoints."];

function start(t, Controller, profile, n) {
  const changes = [], c = new Controller({ startup: 0, now: () => 0, later: () => () => {}, onChange: (p) => changes.push(p) }, profile);
  t.after(() => c.destroy());
  c.set({ points, airports, procedures, route: plan(n), activeLeg: 0, minimums: 500 });
  const key = (control, value = 1) => c.input({ control, value });
  return { c, key, changes };
}
const loadApproach = (key) => { key("PROC"); key("ENT"); key("ENT"); key("FMS_INNER", -1); key("ENT"); key("ENT"); };

test("NXi MFD takes a waypoint to the 100th slot and refuses the 101st", (t) => {
  const { c, key } = start(t, MfdController, NXI_MFD, 99);
  key("FPL"); key("FMS_CRSR");
  const type = (id) => { for (const ch of id) key("CHAR", ch.charCodeAt(0)); key("ENT"); };
  type("ONE");
  assert.equal(c.state.route.length, 100);
  const before = c.state.route;
  type("TWO");
  assert.equal(c.state.route, before);
  assert.deepEqual(c.current.view()?.rows?.map((r) => r.label).filter(Boolean).slice(0, 3), FULL);
});

test("NXi PFD loads an approach that fills the plan to 100 and refuses one that would pass it", (t) => {
  const fits = start(t, PfdController, NXI, 100 - legs.length);
  loadApproach(fits.key);
  assert.equal(fits.c.state.route.length, 100);
  const over = start(t, PfdController, NXI, 101 - legs.length);
  const before = over.c.state.route;
  loadApproach(over.key);
  assert.equal(over.c.state.route, before);
  assert.equal(over.changes.length, 0);
  assert.deepEqual(over.c.windowView()?.rows?.map((r) => r.label).filter(Boolean).slice(0, 3), FULL);
});

test("the profiles carry their own limits: Classic 99, NXi 100", () => {
  assert.equal(CLASSIC.maxWaypoints, 99);
  assert.equal(CLASSIC_MFD.maxWaypoints, 99);
  assert.equal(NXI.maxWaypoints, 100);
  assert.equal(NXI_MFD.maxWaypoints, 100);
});
