// Structural oracles, drawn geometry (verification/defects/STRUCTURAL-WEAKNESSES.md), for markup the node suite can
// read. The property is stated from the guide and checked by the shape's own geometry, not against constants copied
// from production code.
//
// The altitude trend vector shows the altitude predicted in 6 seconds (README: `altTrend` is the "predicted change ...
// in feet over six seconds"; PfdState.altTrend). So the vector starts at the altitude pointer and grows away from it: in a
// climb its lower end is the pointer and its upper end moves up with the rate; in a descent
// its upper end is the pointer and its lower end moves down. The pointer's place is not taken from the code: it is the
// end that stays put as the rate changes, and climb and descent must share it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { PfdController } from "../dist/pfd-controller.js";
import { NXI } from "../dist/nxi/profile.js";
import { NxiPfd } from "../dist/nxi/pfd.js";
import { drawPfd } from "../dist/nxi/pfd-draw.js";

function nxi() {
  const p = Object.create(NxiPfd.prototype);
  p.options = {};
  p.c = new PfdController({ startup: 0, now: () => 0, later: () => () => {} }, NXI);
  return { pfd: p.c, svg: () => drawPfd(p.view()) };
}
/** The altitude trend vector: the one magenta bar 4 wide; its top and bottom y. */
const trend = (svg) => {
  const bars = [...svg.matchAll(/<rect x="[\d.]+" y="([-\d.]+)" width="4" height="([\d.]+)" fill="#ff00ff"/g)];
  assert.equal(bars.length, 1, `one altitude trend vector, found ${bars.length}`);
  const [y, h] = [Number(bars[0][1]), Number(bars[0][2])];
  return { top: y, bottom: y + h };
};

test("geometry: the NXi altitude trend vector starts at the pointer and grows up in a climb, down in a descent", () => {
  const { pfd, svg } = nxi();
  // altTrend: the host's predicted altitude change over 6 seconds, feet (README, PfdState.altTrend).
  const at = (altTrend) => { pfd.set({ alt: 6000, altTrend }); return trend(svg()); };
  const [c1, c2, d1, d2] = [at(150), at(300), at(-150), at(-300)];
  const near = (a, b, what) => assert.ok(Math.abs(a - b) < 0.6, `${what}: ${a} vs ${b}`);
  near(c1.bottom, c2.bottom, "climb: the lower end stays at the pointer as the rate doubles");
  assert.ok(c2.top < c1.top - 1, `climb: the upper end moves up with the rate (${c1.top} then ${c2.top})`);
  near(d1.top, d2.top, "descent: the upper end stays at the pointer as the rate doubles");
  assert.ok(d2.bottom > d1.bottom + 1, `descent: the lower end moves down with the rate (${d1.bottom} then ${d2.bottom})`);
  near(c1.bottom, d1.top, "climb and descent start from the same place, the pointer");
  near(c2.bottom - c2.top, d2.bottom - d2.top, "equal and opposite rates draw equal lengths");
  pfd.destroy();
});
