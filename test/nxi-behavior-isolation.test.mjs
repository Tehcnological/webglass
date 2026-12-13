// Classic and NXi controllers side by side, or one after the other: no shared settings, menus or pending timers.
import { test } from "node:test";
import assert from "node:assert/strict";
import { PfdController, Startup } from "../dist/pfd-controller.js";
import { MfdController } from "../dist/mfd-controller.js";
import { NXI, nxiUi } from "../dist/nxi/profile.js";
import { NXI_MFD, fplView } from "../dist/nxi/mfd-profile.js";

// A clock whose timers can be listed: those still pending after destroy() would keep a swapped-out display alive.
function clock() {
  const pending = new Set();
  const later = (_sec, fn) => {
    const t = { fn };
    pending.add(t);
    return () => pending.delete(t);
  };
  return { pending, later, now: () => 0 };
}

test("NXi settings are per controller and share no objects", () => {
  const a = new PfdController({ startup: 0 }, NXI), b = new PfdController({ startup: 0 }, NXI);
  const ua = nxiUi(a), ub = nxiUi(b);
  ua.layout = "hsi";
  ua.svtOpts.Pathways = true;
  assert.equal(ub.layout, "off");
  assert.equal(ub.svtOpts.Pathways, false);
  for (const key of Object.keys(ua)) if (typeof ua[key] === "object") assert.notEqual(ua[key], ub[key], key);
  a.destroy(); b.destroy();
});

test("a Classic and an NXi PFD keep their own menus and windows", () => {
  const classic = new PfdController({ startup: 0 }), nxi = new PfdController({ startup: 0 }, NXI);
  nxi.input({ control: "SOFTKEY", value: 4 }); // PFD Opt
  classic.input({ control: "SOFTKEY", value: 4 }); // PFD
  assert.equal(nxi.ui.menu, "pfdopt");
  assert.equal(classic.ui.menu, "pfd");
  classic.input({ control: "FPL", value: 1 });
  assert.equal(nxi.ui.fpl, false);
  assert.deepEqual(nxi.softkeys().map((k) => k.label).slice(0, 2), ["SVT", "DME"]);
  classic.destroy(); nxi.destroy();
});

test("NXi MFD's View level is per controller", () => {
  const a = new MfdController({}, NXI_MFD), b = new MfdController({}, NXI_MFD);
  fplView(a).wide = true;
  assert.equal(fplView(b).wide, false);
  a.destroy(); b.destroy();
});

test("destroy() leaves no timer pending on either profile, with its own or a shared alignment", () => {
  for (const profile of [undefined, NXI]) {
    const c = clock();
    const pfd = new PfdController({ startup: 45, later: c.later, now: c.now }, profile);
    pfd.set({ xpdr: { mode: "ALT", code: "1200", ident: false } });
    pfd.ident(); // the 18 s IDNT
    pfd.ui.inset = true;
    pfd.input({ control: "JOYSTICK_PRESS", value: 1 }); // pan mode's idle timer
    assert.ok(pfd.ui.pan);
    assert.ok(c.pending.size >= 3); // alignment, IDNT, pan
    pfd.destroy();
    assert.equal(c.pending.size, 0, profile ? "NXi" : "Classic");
  }
  const c = clock();
  const shared = new Startup(45, undefined, c.later);
  const classic = new PfdController({ startup: shared, later: c.later, now: c.now });
  const nxi = new PfdController({ startup: shared, later: c.later, now: c.now }, NXI);
  classic.destroy(); // swapping one display out leaves the other aligning
  assert.ok(shared.aligning);
  nxi.destroy();
  shared.stop();
  assert.equal(c.pending.size, 0);
});
