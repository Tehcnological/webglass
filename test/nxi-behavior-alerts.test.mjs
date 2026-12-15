// The NXi Alerts softkey (G1000 NXi Pilot's Guide 190-02257-00): a system message turns it into Message until pressed
// (p.23, p.42, p.447); while messages remain after acknowledgement it reads Alerts in inverse video (p.21, p.446).
import { test } from "node:test";
import assert from "node:assert/strict";
import { PfdController } from "../dist/pfd-controller.js";
import { NXI } from "../dist/nxi/profile.js";

function make(t) {
  const pfd = new PfdController({ startup: 0, now: () => 0, later: () => () => {} }, NXI);
  t.after(() => pfd.destroy());
  pfd.set({});
  const key = () => pfd.softkeys()[11];
  return { pfd, key, press: () => pfd.input({ control: "SOFTKEY", value: 12 }) };
}

test("NXi Alerts reads Message for a new message, then Alerts inverse while it remains", (t) => {
  const { pfd, key, press } = make(t);
  assert.equal(key().label, "Alerts");
  assert.ok(!key().lit);
  pfd.set({ alerts: ["SCHEDULER - Reminder"] });
  assert.equal(key().label, "Message");
  assert.ok(key().lit);
  press(); // opens the window and acknowledges
  assert.equal(pfd.ui.window, "ALERTS");
  assert.equal(key().label, "Alerts");
  press(); // closes it; the message is still posted
  assert.equal(pfd.ui.window, null);
  assert.equal(key().label, "Alerts");
  assert.ok(key().lit, "inverse video while messages remain");
  pfd.set({ alerts: [] });
  assert.ok(!key().lit);
});

test("NXi Alerts stays on key 12 of every level", (t) => {
  const { pfd, key } = make(t);
  pfd.set({ alerts: ["X - y"] });
  for (const m of Object.keys(NXI.menus).filter((m) => !["engine", "lean", "system", "galrem"].includes(m))) {
    pfd.go(m);
    assert.equal(key().label, "Message", m);
  }
});
