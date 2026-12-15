// Map declutter by Garmin's itemized tables: Nav III Table 5-3 (p.157) for the Classic profile, NXi Table 5-4 (p.136)
// for the NXi. The owner chose the tables over the guides' contradicting softkey prose (verification/specs/MAP-DECLUTTER.md).
import { test } from "node:test";
import assert from "node:assert/strict";
import { AIRSPACE_DECLUTTER, symbolPoints } from "../dist/map.js";
import { drawNxiMap } from "../dist/nxi/map-draw.js";

const at = (id, type, i) => ({ id, type, lat: 45.05 + i * 0.01, lon: -93.05 - i * 0.01 });
const base = { lat: 45, lon: -93, heading: 0, range: 10, orientation: "NORTH UP", airspaces: [], route: [], activeLeg: -1 };

test("airway-defining VORs, NDBs and intersections never declutter; an airport or user waypoint on an airway still does", () => {
  const points = [at("V", "VOR", 1), at("N", "NDB", 2), at("F", "FIX", 3), at("A", "APT", 4), at("W", "WPT", 5)];
  const s = { ...base, points, airways: [{ id: "V1", type: "LO", points: ["V", "N", "F", "A", "W"] }] };
  for (const level of [0, 1, 2, 3]) {
    const ids = symbolPoints(s, level).map((p) => p.id);
    for (const id of ["V", "N", "F"]) assert.ok(ids.includes(id), `${id} at level ${level}`);
    assert.equal(ids.includes("A"), level < 1, `airport at level ${level}`);
    assert.equal(ids.includes("W"), level < 2, `user waypoint at level ${level}`);
  }
});

test("airspace classes declutter per profile: Classic B and C at level 2, D at 3; NXi B at Detail 2, C and D at Detail 1", () => {
  // Level n is the nth press: Classic DCLTR-n; NXi Detail 3, 2, 1 for n = 1, 2, 3. A class shows while level <= its entry.
  assert.deepEqual(AIRSPACE_DECLUTTER.classic, { B: 1, C: 1, D: 2 });
  assert.deepEqual(AIRSPACE_DECLUTTER.nxi, { B: 1, C: 2, D: 2 });
  const ring = (d) => [[[45 + d, -93 + d], [45 + d, -93 - d], [45 - d, -93 - d], [45 - d, -93 + d]]];
  const s = { ...base, points: [], airspaces: [{ cls: "B", rings: ring(0.05) }, { cls: "C", rings: ring(0.04) }, { cls: "D", rings: ring(0.03) }] };
  const m = { x: 0, y: 0, w: 600, h: 600, cx: 300, cy: 300, px: 300 };
  const outlines = (level) => drawNxiMap(s, m, level).match(/<path d="M[^"]*Z" fill="none"[^>]*stroke-width="1.5"/g)?.length ?? 0;
  assert.equal(outlines(0), 3, "all three at level 0");
  assert.equal(outlines(1), 3, "NXi Detail 3: all three stay");
  assert.equal(outlines(2), 2, "NXi Detail 2: B gone, C and D stay");
  assert.equal(outlines(3), 0, "NXi Detail 1: all airspace gone");
});
