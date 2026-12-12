// Classic XPDR IDENT and softkey timing against the Nav III Pilot's Guide (190-00498-08 Rev. A, pp. 123-128):
// IDENT is inoperative in standby, one 18 s IDNT per press, and the transponder softkeys go back to the top after 45 s.
import { test } from "node:test";
import assert from "node:assert/strict";
import { PfdController } from "../dist/pfd-controller.js";

function make() {
  let t = 0;
  const q = [];
  const later = (sec, fn) => {
    const e = { at: t + sec * 1000, fn };
    q.push(e);
    return () => (e.fn = null);
  };
  const run = (ms) => {
    t += ms;
    for (const e of q.filter((e) => e.fn && e.at <= t).sort((a, b) => a.at - b.at)) {
      const fn = e.fn;
      e.fn = null;
      fn();
    }
  };
  const changes = [];
  const pfd = new PfdController({ startup: 0, now: () => t, later, onChange: (p) => changes.push(p) });
  pfd.set({});
  const S = (n) => pfd.input({ control: "SOFTKEY", value: n });
  const pending = () => q.filter((e) => e.fn).length;
  return { pfd, S, run, changes, pending };
}
const XPDR = 8, IDENT = 9, STBY = 3, ALT = 5, CODE = 8;

test("IDENT does nothing in STBY or OFF (p.125, p.128), from any transponder level", () => {
  for (const mode of ["STBY", "OFF"]) {
    const { pfd, S, changes, pending } = make();
    pfd.set({ xpdr: { mode, code: "1200", ident: false } });
    const before = pending();
    S(IDENT);
    assert.equal(pfd.state.xpdr.ident, false, mode);
    assert.equal(pfd.xpdrView().mode, "STBY");
    assert.equal(pending(), before, "no IDNT timer");
    S(XPDR);
    S(CODE);
    S(2); // 1
    S(IDENT); // inoperative: the entry and the code level stay
    assert.deepEqual([pfd.ui.menu, pfd.ui.xpdrEdit, pfd.state.xpdr.ident], ["code", "1", false]);
    assert.ok(changes.every((c) => !c.xpdr?.ident), "never reported");
  }
});

test("IDENT still works in ON, ALT and GND", () => {
  for (const mode of ["ON", "ALT", "GND"]) {
    const { pfd, S } = make();
    pfd.set({ xpdr: { mode, code: "1200", ident: false } });
    S(IDENT);
    assert.equal(pfd.xpdrView().mode, "IDNT", mode);
  }
});

test("STBY during IDNT ends it, and the old 18 s timer cannot cut a later IDENT short", () => {
  const { pfd, S, run, changes } = make();
  S(IDENT);
  run(5000);
  S(XPDR);
  S(STBY);
  assert.equal(pfd.state.xpdr.ident, false);
  assert.equal(pfd.xpdrView().mode, "STBY");
  assert.deepEqual(changes.at(-1), { xpdr: { mode: "STBY", code: "1200", ident: false } });
  S(ALT);
  S(IDENT); // at 5 s; the first press's timer would have ended IDNT at 18 s
  run(13001);
  assert.equal(pfd.state.xpdr.ident, true);
  run(5000);
  assert.equal(pfd.state.xpdr.ident, false);
});

test("a host-set STBY or OFF during IDNT ends it and reports so", () => {
  for (const mode of ["STBY", "OFF"]) {
    const { pfd, S, changes, pending } = make();
    const base = pending();
    S(IDENT);
    const n = changes.length;
    pfd.set({ xpdr: { ...pfd.state.xpdr, mode } });
    assert.equal(pfd.state.xpdr.ident, false, mode);
    assert.equal(pfd.xpdrView().mode, "STBY");
    assert.deepEqual(changes.slice(n), [{ xpdr: { mode, code: "1200", ident: false } }]);
    assert.equal(pending(), base, "IDNT timer cancelled");
  }
});

test("IDENT pressed again restarts one 18 s IDNT", () => {
  const { pfd, S, run, pending } = make();
  const base = pending();
  S(IDENT);
  run(10000);
  S(XPDR);
  S(IDENT);
  assert.equal(pending(), base + 1, "one IDNT timer");
  run(8001); // 18 s after the first press
  assert.equal(pfd.state.xpdr.ident, true);
  run(10000); // 18 s after the second
  assert.equal(pfd.state.xpdr.ident, false);
});

test("the transponder softkeys go back to the top after 45 s without a press (p.123)", () => {
  const { pfd, S, run } = make();
  S(XPDR);
  run(30000);
  S(ALT); // a press restarts the 45 s
  run(44999); // A tick exactly at 45 s must already end the menu.
  assert.equal(pfd.tick(), false);
  assert.equal(pfd.ui.menu, "xpdr");
  run(1);
  assert.equal(pfd.tick(), true);
  assert.equal(pfd.ui.menu, "top");
  // Not from other menus.
  S(XPDR);
  S(11); // BACK
  run(46000);
  pfd.tick();
  assert.equal(pfd.ui.menu, "top");
});
