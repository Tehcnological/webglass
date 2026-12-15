// NXi MFD softkey sublevels go back a level after 45 s without input (Pilot's Guide 190-02257-00 p.21, PDF 37).
import { test } from "node:test";
import assert from "node:assert/strict";
import { MfdController } from "../dist/mfd-controller.js";
import { NXI_MFD, fplView, softkeyRevert } from "../dist/nxi/mfd-profile.js";

const nxi = () => new MfdController({ later: () => () => {} }, NXI_MFD);

test("Inset goes back to Map Opt, then Map Opt to the top level", () => {
  const c = nxi();
  c.ui.menu = "inset";
  assert.equal(softkeyRevert(c), true);
  assert.equal(c.ui.menu, "map");
  assert.equal(softkeyRevert(c), true);
  assert.equal(c.ui.menu, "top");
  assert.equal(softkeyRevert(c), false, "the top level stays");
});

test("FPL View and the traffic map's ALT Mode go back to their page's keys", () => {
  const c = nxi();
  fplView(c).menu = true;
  assert.equal(softkeyRevert(c), true);
  assert.equal(fplView(c).menu, false);
  const p = c.page("TrafficMap");
  p.menu = "alt";
  assert.equal(softkeyRevert(c), true);
  assert.equal(p.menu, "top");
});

test("engine levels stay: they choose the strip's page, as on the NXi PFD", () => {
  const c = nxi();
  for (const m of ["engine", "lean", "system", "galrem"]) {
    c.ui.menu = m;
    assert.equal(softkeyRevert(c), false);
    assert.equal(c.ui.menu, m);
  }
});
