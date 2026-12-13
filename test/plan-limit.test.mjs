// Nav III p.200. Count all the procedure fixes as well as the en route waypoints.
import { test } from "node:test";
import assert from "node:assert/strict";
import { MfdController } from "../dist/mfd-controller.js";
import { PfdController } from "../dist/pfd-controller.js";

const points = ["ABC", "ONE", "TWO"].map((id, i) => ({ id, type: "FIX", lat: 33 + i * .1, lon: -112 }));
const plan = n => Array.from({ length: n }, (_, i) => i === n - 1 ? "KAAA" : "ABC");
const airports = [{ id: "KAAA", name: "Field", lat: 33.4, lon: -112, runways: [], freqs: [], approaches: [] }];
const legs = ["IF", "FAF", "MAP", "MISSED"].map((role, i) => ({ fix: "FI" + i, role, type: "TF", lat: 33 + i / 10, lon: -112, alt: null }));
const procedures = [{ airport: "KAAA", name: "RNAV (GPS) RWY 36", transitions: { VECTORS: [] }, legs }];

for (const [name, Controller, profile, limit] of [["Classic PFD", PfdController, undefined, 99], ["Classic MFD", MfdController, undefined, 99]]) {
  const pfd = Controller === PfdController;
  const start = (t, n) => {
    const changes = [], c = new Controller({ startup: 0, onChange: p => changes.push(p) }, profile);
    t.after(() => c.destroy());
    c.set({ points, airports, procedures, route: plan(n), activeLeg: 0, minimums: 500 });
    const key = (control, value = 1) => c.input({ control, value });
    const type = id => { for (const ch of id) key("CHAR", ch.charCodeAt(0)); key("ENT"); };
    const sel = () => pfd ? c.fplView()?.sel : c.groupPage.sel;
    const warning = () => {
      const rows = (pfd ? c.windowView() : c.current.view())?.rows;
      assert.deepEqual(rows?.map(r => r.label).filter(Boolean), ["Flight plan is full.", "Remove unnecessary", "waypoints.", "OK"]);
      assert.equal(rows.at(-1).cur, true);
    };
    return { c, key, type, changes, warning, sel };
  };

  test(name + " accepts the last available slot, rejects another entry without advancing, and recovers", t => {
    const { c, key, type, changes, warning, sel } = start(t, limit - 1);
    key("FPL"); if (!pfd) key("FMS_CRSR");
    type("ONE");
    assert.equal(c.state.route.length, limit);
    assert.equal(sel(), 1);
    const before = c.state;
    type("TWO");
    assert.equal(c.state.route, before.route, "oversized plan must never reach the display");
    assert.equal(changes.length, 1);
    assert.deepEqual(c.ui.recent, ["ONE"]);
    warning();
    key("ENT");
    assert.equal(sel(), 1);
    key("CLR"); key("ENT");
    assert.equal(c.state.route.length, limit - 1);
    type("TWO");
    assert.equal(c.state.route.length, limit);
    assert.ok(c.state.route.includes("TWO"));
  });

  test(name + " rejects an entire over-capacity approach including its minimums", t => {
    const { c, key, changes, warning } = start(t, limit - 1);
    const before = c.state;
    key("PROC"); key("ENT"); key("ENT"); key("FMS_INNER", -1); // BARO to OFF
    key("ENT"); key("ENT");
    assert.equal(changes.length, 0);
    assert.equal(c.state.route, before.route);
    assert.equal(c.state.minimums, 500);
    warning();
    key("CLR");
    assert.equal(pfd ? c.windowView() : c.window, null);
  });

  test(name + " loads an approach that fits exactly, including minimums", t => {
    const { c, key, changes } = start(t, limit - legs.length);
    key("PROC"); key("ENT"); key("ENT"); key("FMS_INNER", -1); // BARO to OFF
    key("ENT"); key("ENT");
    assert.equal(changes.length, 1);
    assert.equal(c.state.route.length, limit);
    assert.equal(c.state.route.at(-1).role, "MISSED");
    assert.equal(c.state.minimums, null);
    assert.equal(pfd ? c.windowView() : c.window, null);
  });

  test(name + " can shrink an oversized host plan, counts each fix once with a hold, and never clips host input", t => {
    const { c, changes, warning } = start(t, limit + 4);
    assert.equal(c.state.route.length, limit + 4);
    c.change({ route: plan(limit + 2) });
    assert.equal(c.state.route.length, limit + 2);
    const hold = { ...points[0], hold: { course: 180, turn: "R", time: true, leg: 1 } };
    const route = ["ABC", hold, ...plan(limit - 1)];
    c.set({ route: plan(limit) });
    c.change({ route }); // hold at a waypoint already in the plan
    assert.equal(c.state.route, route);
    c.change({ route: [...route, "ONE"], activeLeg: 3 });
    assert.equal(c.state.route, route);
    assert.equal(c.state.activeLeg, 0);
    assert.equal(changes.length, 2);
    warning();
  });
}
