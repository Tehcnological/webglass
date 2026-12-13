// The NXi PFD's Flight Plan window: the cursor is on as it opens (no FMS push on the PFD) and the small FMS knob opens the
// Waypoint Information window (NXi Pilot's Guide 190-02257-00 pp.187, 193, 203, 210).
import { test } from "node:test";
import assert from "node:assert/strict";
import { NxiPfd } from "../dist/nxi/pfd.js";
import { PfdController } from "../dist/pfd-controller.js";
import { NXI } from "../dist/nxi/profile.js";

const points = ["ABC", "FIXEE", "KAAA"].map((id, i) => ({ id, type: ["VOR", "FIX", "APT"][i], lat: 33 + i * .1, lon: -112, name: id + " NAME" }));
function nxi(patch) {
  const p = Object.create(NxiPfd.prototype);
  p.options = {};
  p.c = new PfdController({ startup: 0, later: () => () => {}, onChange: (c) => p.c.set(c) }, NXI);
  p.c.set({ points, ...patch });
  const key = (control, value = 1) => p.c.input({ control, value });
  return { p, key, popup: () => p.view().popups[0] };
}
// The highlighted text: black on the cursor's cyan box.
const cursorText = (body) => /fill="#00ffff"\/><text[^>]*style="fill:#000000"[^>]*>(.*?)<\/text>/.exec(body)?.[1].replace(/<[^>]*>/g, "");

test("the Flight Plan window opens with the cursor, which the large FMS knob moves apart from the active arrow", () => {
  const { key, popup } = nxi({ route: ["ABC", "KAAA"], activeLeg: 1 });
  key("FPL");
  assert.equal(popup().title, "Flight Plan");
  assert.equal(cursorText(popup().body), "KAAA"); // on the active waypoint first
  key("FMS_OUTER", -1);
  assert.equal(cursorText(popup().body), "ABC");
  assert.match(popup().body, /fill="#ff00ff"\/>/); // the active arrow stays on KAAA
  key("FMS_OUTER"); key("FMS_OUTER");
  assert.match(cursorText(popup().body), /^_+$/); // the blank row after the plan
});

test("the small FMS knob opens Waypoint Information; ENT puts the waypoint in the plan", () => {
  const { p, key, popup } = nxi({ route: ["ABC", "KAAA"], activeLeg: 1 });
  key("FPL");
  key("FMS_INNER");
  assert.equal(popup().title, "Waypoint Information");
  for (const ch of "FIXEE") key("CHAR", ch.charCodeAt(0));
  assert.match(popup().body, /FIXEE NAME/);
  key("ENT");
  assert.deepEqual(p.c.state.route, ["ABC", "FIXEE", "KAAA"]);
  assert.equal(popup().title, "Flight Plan");
});
