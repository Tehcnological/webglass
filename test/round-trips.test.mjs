// Structural oracle, leave and return (verification/defects/STRUCTURAL-WEAKNESSES.md). Six blind misses (H2-05, H3-02,
// H3-03, H3-08, H3-15, H4-06) were state left over from an earlier visit. These tests leave partway, let the world move
// on, come back, and compare with the documented on-entry state.
//
// PFD flight plan window: pressing FPL shows the window with the cursor on the active waypoint (Nav III Pilot's Guide
// pp.190, 201, as pfd-fpl-cursor.test.mjs cites them: "FPL opens with the cursor on the active waypoint"). That holds every time it
// opens, however it was left and whatever sequenced while it was closed.
import { test } from "node:test";
import assert from "node:assert/strict";
import { PfdController } from "../dist/pfd-controller.js";
import { NXI } from "../dist/nxi/profile.js";

const P = (id, lat, lon) => ({ id, type: "FIX", lat, lon });
const points = [P("AAAAA", 33.0, -112.0), P("BBBBB", 33.62, -111.71), P("CCCCC", 33.31, -110.95), P("DDDDD", 32.55, -111.33), P("EEEEE", 32.71, -112.57), P("FFFFF", 33.40, -112.43)];
const ROUTE = points.map((p) => p.id);

test("round trip: the PFD flight plan window reopens on the active waypoint after the cursor moved and the plan sequenced", () => {
  for (const [name, profile] of [["Classic", undefined], ["NXi", NXI]]) for (const moved of [-1, 2]) for (const sequenced of [0, 1, 2]) {
    const pfd = new PfdController({ startup: 0 }, profile);
    try {
      pfd.set({ points, airports: [], lat: 33.1, lon: -111.9, magVar: 0, route: [...ROUTE], activeLeg: 1, directFrom: null, vtf: false, susp: false });
      const k = (control, value = 1) => pfd.input({ control, value });
      k("FPL");
      assert.equal(pfd.fplView().sel, 1, `${name}: opens on the active waypoint`);
      for (let i = 0; i < Math.abs(moved); i++) k("FMS_OUTER", Math.sign(moved));
      assert.equal(pfd.fplView().sel, 1 + moved, `${name}: the cursor moved ${moved}`);
      k("FPL"); // closed
      assert.equal(pfd.fplView(), null, `${name}: closed`);
      if (sequenced) pfd.set({ activeLeg: 1 + sequenced });
      k("FPL"); // reopened
      const v = pfd.fplView();
      assert.equal(v.active, 1 + sequenced, `${name}: active leg after sequencing ${sequenced}`);
      assert.equal(v.sel, 1 + sequenced, `${name}: moved ${moved}, sequenced ${sequenced}: reopened with the cursor on row ${v.sel}, not the active waypoint`);
    } finally {
      pfd.destroy();
    }
  }
});
