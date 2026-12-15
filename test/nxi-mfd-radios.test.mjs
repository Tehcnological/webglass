// NXi COM box (MFD and PFD): the COM MIC transceiver's active frequency is green, the standby outside the tuning box gray (Pilot's Guide PDF 21, 118).
import { test } from "node:test";
import assert from "node:assert/strict";
import { comBar } from "../dist/nxi/kit.js";

const bar = (mic) => comBar({ act: ["118.000", "121.500"], stby: ["119.000", "122.000"], tune: 2, w: 255, mic });
const ink = (svg, f) => svg.match(new RegExp(`style="fill:([^"]+)"[^>]*>${f.replace(".", "\\.")}<`))[1];

test("green marks the transmitting COM, independent of the tuning box", () => {
  const one = bar(1);
  assert.equal(ink(one, "118.000"), "#00ff00");
  assert.equal(ink(one, "121.500"), "#ffffff");
  assert.equal(ink(bar(2), "121.500"), "#00ff00");
});

test("with neither selected (PA) both actives are white; without `mic` the bar is as before", () => {
  for (const svg of [bar(null), bar(undefined)]) for (const f of ["118.000", "121.500"]) assert.equal(ink(svg, f), "#ffffff");
});

test("the standby in the tuning box is white, the other standby gray (Pilot's Guide PDF 118, Figure 4-3)", () => {
  const two = bar(1);
  assert.equal(ink(two, "122.000"), "#ffffff");
  assert.equal(ink(two, "119.000"), "#808080");
  const one = comBar({ act: ["118.000", "121.500"], stby: ["119.000", "122.000"], tune: 1, w: 255, pfd: true });
  assert.equal(ink(one, "119.000"), "#ffffff");
  assert.equal(ink(one, "122.000"), "#808080");
});
