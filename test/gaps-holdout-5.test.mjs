// Closing tests for the two misses of blind holdout campaign 5 (verification/defects/HOLDOUT-5.md), written from the
// sources named below and the documented API, not from the catalog's edits.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Afcs } from "../dist/afcs.js";
import { mapIndicators } from "../dist/nxi/map-draw.js";

// ---------------------------------------------------------------------------------------------------------------------
// H5-06. Nav III Table 7-5 (p.483) lists the AFCS status alerts "in order of increasing priority", only one at a time:
// the mistrims, then pitch trim failure, ROLL failure, PTCH failure, then system failure. README: the host flags
// `faults` (`roll` ROLL, `pitch` PTCH, `system` AFCS, `pitchTrim`, `rollTrim`, `yawTrim`); the display's `alert` field.
const S = {
  pitch: 2, roll: 0, heading: 90, ias: 100, alt: 3000, vsi: 0, headingBug: 90, course: 90, selectedAlt: 5000, cdiSource: "NAV1",
  cdiDots: 0, cdiValid: true, gs: null, gpsMode: "ENR", failed: {}, vnv: null,
  radios: { nav1: { active: 113.9, standby: 110.1 }, nav2: { active: 109.3, standby: 110.1 }, com1: { active: 118, standby: 118 }, com2: { active: 118, standby: 118 } },
};
const alertFor = (faults) => new Afcs({ pft: 0 }).update({ ...S, faults }, 1000).display.alert.text;

test("H5-06 AFCS status alerts: with several faults the highest priority shows (Table 7-5)", () => {
  assert.equal(alertFor({ roll: true }), "ROLL");
  assert.equal(alertFor({ pitch: true }), "PTCH");
  assert.equal(alertFor({ roll: true, pitch: true }), "PTCH", "pitch failure outranks roll failure");
  assert.equal(alertFor({ roll: true, rollTrim: true }), "ROLL", "roll failure outranks a mistrim");
  assert.equal(alertFor({ roll: true, pitch: true, system: true }), "AFCS", "system failure outranks both");
});

// ---------------------------------------------------------------------------------------------------------------------
// H5-15. NXi pp.119, 122: in Heading Up the aircraft's heading is at the top of the map, with a compass arc. Headings are
// magnetic (the heading bug too, per mapIndicators' documentation), so the arc's label at the top reads the magnetic
// heading and the bug on the heading sits at the top, whatever the variation.
const M = { x: 150, y: 55, w: 440, h: 678, cx: 370, cy: 509, px: 300 };
function topLabel(markup) {
  const labels = [...markup.matchAll(/<text x="([\d.]+)" y="([\d.]+)"[^>]*>(\d{3})<\/text>/g)].map(([, x, y, t]) => ({ x: +x, y: +y, t }));
  return labels.sort((a, b) => Math.abs(a.x - M.cx) - Math.abs(b.x - M.cx))[0];
}
test("H5-15 NXi heading-up compass arc: the top reads the magnetic heading and the bug on it sits at the top, for east and west variation", () => {
  for (const magVar of [0, 12, -12]) for (const heading of [90, 300]) {
    const s = { orientation: "HDG UP", heading, magVar, headingBug: heading, track: heading, dtk: heading, lat: 33.4, lon: -112, range: 10, points: [] };
    const m = mapIndicators(s, M, ["10", "NM"]);
    const top = topLabel(m);
    assert.ok(top && Math.abs(top.x - M.cx) < 2, `variation ${magVar}, heading ${heading}: a label at the top center (${JSON.stringify(top)})`);
    assert.equal(top.t, String(heading).padStart(3, "0"), `variation ${magVar}, heading ${heading}`);
    const bug = /translate\(370 509\) rotate\((-?[\d.]+)\)/.exec(m);
    assert.ok(bug && Math.abs(+bug[1]) < 0.5, `variation ${magVar}: the heading bug at the top (${bug?.[1]})`);
  }
});
