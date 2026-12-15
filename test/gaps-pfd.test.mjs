// Closing tests for seeded-defect gaps B33, B44 and B41 (verification/defects/GAPS.md), with the NXi halves of B05 and
// B14: what STD BARO does, the baro in hPa and the altitudes in meters, the drawn VSI pointer, and an NXi PFD destroyed
// after a keypress. NxiPfd runs on a minimal fake DOM, as in nxi-pfd-layers.test.mjs.
import { test, mock } from "node:test";
import assert from "node:assert/strict";

function layer() {
  const L = {
    children: [], writes: [],
    get childElementCount() { return this.children.length; },
    set innerHTML(v) {
      L.writes.push("all");
      L.children = (v.match(/<g><\/g>/g) ?? []).map((_, i) => ({ set innerHTML(m) { L.writes.push(i); this.markup = m; }, querySelectorAll: () => [] }));
    },
    querySelectorAll: () => [],
  };
  return L;
}
function el() {
  return {
    children: [], style: { setProperty() {} }, classList: { add() {} }, attrs: {}, innerHTML: "",
    appendChild(c) { this.children.push(c); return c; },
    setAttribute(k, v) { this.attrs[k] = v; },
    querySelector() { return el(); },
    querySelectorAll() { return []; },
    insertAdjacentHTML() {},
    lastElementChild: layer(),
  };
}
globalThis.document = { createElementNS: () => el() };
const { PfdController } = await import("../dist/pfd-controller.js");
const { NXI } = await import("../dist/nxi/profile.js");
const { NxiPfd } = await import("../dist/nxi/pfd.js");
const { drawPfd } = await import("../dist/nxi/pfd-draw.js");

// Press the softkey with this label on the controller's current level.
const press = (c, input, label) => {
  const i = c.softkeys().findIndex((k) => k.label === label);
  assert.ok(i >= 0, `no ${label} key in ${c.softkeys().map((k) => k.label).join(",")}`);
  input({ control: "SOFTKEY", value: i + 1 });
};

// Nav III Pilot's Guide p.19 (softkey table): STD BARO "Sets barometric pressure to 29.92 in Hg"; p.54 "Selecting standard
// barometric pressure: 1) Press the PFD Softkey ... 2) Press the STD BARO Softkey". README, Bezel controls: "STD BARO".
test("Classic PFD > STD BARO sets the baro to 29.92 and reports it; the NXi's STD Baro does the same", () => {
  for (const [profile, pfdKey, stdKey] of [[undefined, "PFD", "STD BARO"], [NXI, "PFD Opt", "STD Baro"]]) {
    const changes = [];
    const c = new PfdController({ startup: 0, onChange: (p) => changes.push(p) }, profile);
    try {
      c.set({ baro: 30.12 });
      press(c, (i) => c.input(i), pfdKey);
      press(c, (i) => c.input(i), stdKey);
      assert.equal(c.state.baro, 29.92, profile ? "NXi" : "Classic");
      assert.deepEqual(changes.at(-1), { baro: 29.92 });
    } finally {
      c.destroy();
    }
  }
});

// Simple math: 1 inHg = 33.8639 hPa, 1 ft = 0.3048 m. Nav III Pilot's Guide p.19: STD BARO is 29.92 in Hg, "1013 hPa if
// METRIC Softkey is selected"; p.53: METERS turns on metric altitude readouts. NXi: PFD Opt > ALT Units > HPA, Meters.
test("NXi PFD: HPA shows 29.92 IN as 1013 and 30.12 as 1020; Meters shows 4321 ft as 1317 m and 5000 ft as 1524 m", () => {
  const pfd = new NxiPfd(el(), { startup: 0 });
  try {
    pfd.set({ time: 43200, baro: 29.92, alt: 4321, selectedAlt: 5000 });
    const c = pfd.c, input = (i) => pfd.input(i);
    press(c, input, "PFD Opt");
    press(c, input, "ALT Units");
    press(c, input, "HPA");
    assert.deepEqual([pfd.view().baro, pfd.view().baroUnit], ["1013", "HPA"]);
    pfd.set({ baro: 30.12 });
    assert.equal(pfd.view().baro, "1020");
    press(c, input, "Meters");
    assert.deepEqual(pfd.view().meters, { alt: 1317, sel: 1524 });
  } finally {
    pfd.destroy();
  }
});

// Nav III p.55 and NXi Pilot's Guide 190-02177-00 p.51: labels at 1000 and 2000 fpm, climb up. The NXi draws the scale's
// major ticks as "M810 <y>h15" and the pointer's tip at "M810 <y-1>"; the center notch is at y 284.5.
test("NXi PFD: the drawn VSI pointer is above the center at +1000 fpm, on the upper 1000 tick, and below it at -1500", () => {
  const pfd = new NxiPfd(el(), { startup: 0 });
  try {
    const tip = (vsi) => {
      pfd.set({ time: 43200, vsi });
      const svg = drawPfd(pfd.view());
      const ptr = svg.match(/data-nxi="vsi-pointer"[^]*?<path d="M810 ([-\d.]+)L/);
      assert.ok(ptr, "no VSI pointer");
      const majors = [...svg.matchAll(/<path d="M810 ([-\d.]+)h15"/g)].map((m) => Number(m[1])).sort((a, b) => a - b);
      return { y: Number(ptr[1]) + 1, majors };
    };
    const up = tip(1000);
    assert.equal(up.majors.length, 4);
    assert.ok(up.y < 284.5, `+1000 fpm drawn at y ${up.y}, below the center`);
    assert.ok(Math.abs(up.y - up.majors[1]) < 1, `+1000 fpm at ${up.y}, upper 1000 tick at ${up.majors[1]}`);
    const down = tip(-1500);
    assert.ok(down.y > 284.5 && down.y > up.majors[2] && down.y < up.majors[3], `-1500 fpm drawn at y ${down.y}`);
  } finally {
    pfd.destroy();
  }
});

// The NXi guide's 45 s softkey timeout (190-02257-00, PDF 40, as src/nxi/pfd.ts cites) starts on any input. After destroy()
// nothing of a display may run (nxi-behavior-isolation.test.mjs: "destroy() leaves no timer pending on either profile"),
// so a display destroyed after a keypress never redraws.
test("NXi PFD destroyed after a keypress: the 45 s softkey timeout never fires on the removed display", (t) => {
  mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
  t.after(() => mock.timers.reset());
  const pfd = new NxiPfd(el(), { startup: 0 });
  pfd.set({ time: 43200, ias: 100 });
  press(pfd.c, (i) => pfd.input(i), "PFD Opt");
  assert.notEqual(pfd.c.ui.menu, "top");
  pfd.destroy();
  const L = pfd.layer;
  L.writes.length = 0;
  mock.timers.tick(46_000);
  assert.deepEqual(L.writes, [], "the removed display was redrawn");
  // The control: without destroy() the same timeout takes the softkeys back a level and redraws.
  const live = new NxiPfd(el(), { startup: 0 });
  live.set({ time: 43200, ias: 100 });
  press(live.c, (i) => live.input(i), "PFD Opt");
  const menu = live.c.ui.menu;
  mock.timers.tick(46_000);
  assert.notEqual(live.c.ui.menu, menu, "the timeout went back a level");
  live.destroy();
});
