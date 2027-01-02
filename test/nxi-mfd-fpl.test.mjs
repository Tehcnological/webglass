// NXi MFD flight plan page: the guide's 100-waypoint limit and its message, and waypoint entry's selected facility.
import { test } from "node:test";
import assert from "node:assert/strict";
import { MfdController } from "../dist/mfd-controller.js";
import { NXI_MFD } from "../dist/nxi/mfd-profile.js";
import { FPL_WINDOWS } from "../dist/nxi/mfd-pages/fpl.js";

function nxi(route, activeLeg = 1) {
  const m = new MfdController({}, NXI_MFD);
  const points = Array.from({ length: 101 }, (_, i) => ({ id: `W${String(i).padStart(3, "0")}`, type: "FIX", lat: 33 + i * 0.01, lon: -112 }));
  m.set({ route, activeLeg, points });
  const key = (control, value = 1) => m.input({ control, value });
  const type = (id) => { for (const ch of id) key("CHAR", ch.charCodeAt(0)); };
  key("FPL");
  key("FMS_CRSR");
  return { m, key, type };
}
const ids = (n) => Array.from({ length: n }, (_, i) => `W${String(i).padStart(3, "0")}`);

test("NXi plans hold 100 waypoints (Pilot's Guide p.192): the 100th goes in", () => {
  const { m, key, type } = nxi(ids(99));
  type("W100");
  key("ENT");
  assert.equal(m.state.route.length, 100);
  m.destroy();
});

test("a 101st waypoint shows the guide's message with OK only and leaves the plan alone", () => {
  const { m, key, type } = nxi(ids(100));
  type("W100");
  key("ENT");
  assert.equal(m.state.route.length, 100);
  assert.equal(m.current.name, "FplTool");
  const svg = FPL_WINDOWS.FplTool(m, m.current);
  for (const line of ["Flight plan is full.", "Remove unnecessary", "waypoints."]) assert.match(svg, new RegExp(`>${line}<`));
  assert.match(svg, />OK</);
  assert.doesNotMatch(svg, />Cancel<|>or</, "one answer: the message offers no choice");
  key("ENT");
  assert.notEqual(m.current.name, "FplTool");
  assert.equal(m.state.route.length, 100);
  m.destroy();
});

test("waypoint entry previews and inserts the selected occurrence, before the highlighted fix", () => {
  const other = { id: "W001", type: "FIX", lat: 36, lon: -113, approach: "RNAV 22", role: "IF" };
  const { m, key } = nxi(["W000", other], 0);
  key("FMS_INNER", -1);
  key("FMS_OUTER"); key("FMS_OUTER");
  const v = m.current.view();
  assert.equal(v.sub.sel, 1);
  assert.equal(v.point.lat, 36);
  // The window's Location reads the selected fix's position, not the database's W001 (33.01).
  // kit.ts:t() XML-escapes "'" to "&#39;" by default, which renders identically in SVG/HTML DOM.
  const svg = FPL_WINDOWS.WaypointEntry(m, m.current);
  assert.match(svg, />N 36°00\.00&#39;</);
  key("ENT");
  assert.equal(m.state.route[0].lat, 36);
  assert.equal(m.state.route[0].approach, undefined);
  assert.equal(m.state.route[1], "W000");
  m.destroy();
});

test("Remove Approach asks first, naming the approach, OK or Cancel (Pilot's Guide p.235)", () => {
  const fx = (id, lat) => ({ id, type: "WPT", lat, lon: -112, approach: "RNAV 22", role: "IF" });
  const { m, key } = nxi(["W000", fx("AAA", 33.1), fx("BBB", 33.2)], 1);
  key("MENU");
  const at = m.current.view().options.findIndex((o) => o.label === "Remove Approach");
  while (m.current.view().at !== at) key("FMS_INNER");
  key("ENT");
  assert.equal(m.state.route.length, 3, "nothing removed before OK");
  const svg = FPL_WINDOWS.FplTool(m, m.current);
  assert.match(svg, />Remove RNAV 22<.*>from flight plan\?<.*>OK<.*>Cancel</);
  key("ENT");
  assert.deepEqual(m.state.route, ["W000"]);
  m.destroy();
});
