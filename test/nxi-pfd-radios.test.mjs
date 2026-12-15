// NXi PFD COM box: the COM MIC transceiver's active frequency is green, as on the NXi MFD (Pilot's Guide PDF 21, 118).
import { test } from "node:test";
import assert from "node:assert/strict";
import { NxiPfd } from "../dist/nxi/pfd.js";
import { drawPfd } from "../dist/nxi/pfd-draw.js";
import { PfdController } from "../dist/pfd-controller.js";
import { NXI } from "../dist/nxi/profile.js";

const radios = { nav1: { active: 110.6, standby: 113.8, id: "" }, nav2: { active: 110.6, standby: 113.8, id: "" }, com1: { active: 118.1, standby: 119.1 }, com2: { active: 121.5, standby: 122 } };
function screen(patch) {
  const p = Object.create(NxiPfd.prototype);
  p.options = {};
  p.c = new PfdController({ startup: 0, later: () => () => {} }, NXI);
  p.c.set({ radios, ...patch });
  return drawPfd(p.view());
}
const ink = (svg, f) => svg.match(new RegExp(`style="fill:([^"]+)"[^>]*>${f.replace(".", "\\.")}<`))[1];

test("the PFD's COM box shows the comMic transceiver green: COM1 by default, COM2, or neither", () => {
  const one = screen({});
  assert.equal(ink(one, "118.100"), "#00ff00");
  assert.equal(ink(one, "121.500"), "#ffffff");
  const two = screen({ comMic: 2 });
  assert.equal(ink(two, "118.100"), "#ffffff");
  assert.equal(ink(two, "121.500"), "#00ff00");
  const none = screen({ comMic: null });
  for (const f of ["118.100", "121.500"]) assert.equal(ink(none, f), "#ffffff");
});
