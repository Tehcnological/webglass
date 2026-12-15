// Structural oracle, source routing (verification/defects/STRUCTURAL-WEAKNESSES.md), NXi half; the Classic half is the
// browser case "Structural: Classic DME window ..." in test/browser/gaps.mjs. Every pairing of the DME TUNING source
// with each radio's failure flag, with distinct values per radio. NXi p.56 (the DME window shows source, frequency and
// distance), p.106 (DME TUNING pairs the DME with NAV1 or NAV2); a failed receiver's data is not shown, as the HSI
// already treats it. The other radio's failure changes nothing.
import { test } from "node:test";
import assert from "node:assert/strict";
import { PfdController } from "../dist/pfd-controller.js";
import { NXI } from "../dist/nxi/profile.js";
import { NxiPfd } from "../dist/nxi/pfd.js";
import { drawPfd } from "../dist/nxi/pfd-draw.js";

function nxiScreen() {
  const p = Object.create(NxiPfd.prototype);
  p.options = {};
  p.c = new PfdController({ startup: 0, now: () => 0, later: () => () => {} }, NXI);
  const S = (n) => p.c.input({ control: "SOFTKEY", value: n });
  const K = (control, value = 1) => p.c.input({ control, value });
  return { pfd: p.c, S, K, svg: () => drawPfd(p.view()) };
}
const dmeWindow = (svg) => {
  const g = svg.match(/<g data-nxi="dme">(.*?)<\/g>/s);
  assert.ok(g, "the DME window is drawn");
  return [...g[1].matchAll(/>([^<>]+)</g)].map((m) => m[1]).join(" ");
};
const RADIOS = {
  nav1: { active: 113.9, standby: 110.1, id: "ABC" }, nav2: { active: 112.3, standby: 108.2, id: "XYZ" },
  com1: { active: 118.1, standby: 119.1 }, com2: { active: 121.5, standby: 122 },
};
const DIST = { NAV1: "8.2", NAV2: "23.4" }, FREQ = { NAV1: "113.90", NAV2: "112.30" };

test("source routing: the NXi DME window follows the DME TUNING radio's own distance and failure, never the other radio's", () => {
  const { pfd, S, K, svg } = nxiScreen();
  pfd.set({ radios: RADIOS, bearings: { NAV1: { id: "ABC", bearing: 40, distance: 8.2 }, NAV2: { id: "XYZ", bearing: 200, distance: 23.4 } } });
  S(4); S(3); pfd.go("top"); // PFD Opt > DME
  for (const src of ["NAV1", "NAV2"]) {
    if (src === "NAV2") { S(7); K("FMS_INNER"); }
    assert.equal(pfd.ui.dmeSource, src);
    const other = src === "NAV1" ? "NAV2" : "NAV1";
    for (const failed of [{}, { nav1: true }, { nav2: true }]) {
      pfd.set({ failed });
      const w = dmeWindow(svg()), own = !!failed[src.toLowerCase()], what = `${src}, ${Object.keys(failed)[0] ?? "nothing"} failed: ${w}`;
      assert.ok(w.includes(FREQ[src]), `${what}: frequency`);
      assert.ok(!w.includes(DIST[other]), `${what}: the other radio's distance`);
      assert.equal(w.includes(DIST[src]), !own, `${what}: own distance ${own ? "shown although failed" : "missing"}`);
    }
    pfd.set({ failed: {} });
  }
});
