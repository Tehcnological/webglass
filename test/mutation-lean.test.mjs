// Mutation survivors in src/lean.ts. Source: the Cessna 172S G1000 Pilot's Guide's LEAN page (ASSIST: as the pilot
// leans, the first cylinder to pass its peak EGT is marked and selected, with the difference from its peak and the fuel
// flow at the peak) and SYSTEM page fuel calculator (GAL USED counts up and GAL REM down by fuel flow), as lean.ts
// cites them; PEAK_DROP (10 F) is lean.ts's documented threshold.
import { test } from "node:test";
import assert from "node:assert/strict";
import { FuelCalc, LeanAssist, PEAK_DROP } from "../dist/lean.js";

const cyl = (...egts) => egts.map((egt) => ({ egt, cht: 350 }));

test("lean assist marks the first cylinder to fall past its peak, at the peak's fuel flow (Pilot's Guide LEAN page)", () => {
  const l = new LeanAssist();
  l.assist();
  l.update(cyl(1300, 1300, 1300, 1300), 12);
  l.update(cyl(1400, 1350, 1350, 1350), 11);
  l.update(cyl(1400 - PEAK_DROP + 1, 1360, 1360, 1360), 10.5);
  assert.equal(l.peak, null, "a drop under the threshold is not a peak");
  l.update(cyl(1400 - PEAK_DROP, 1370, 1370, 1370), 10);
  assert.deepEqual(l.peak, { cyl: 0, egt: 1400, flow: 11 });
  assert.equal(l.selected, 0);
  assert.equal(l.delta(cyl(1380, 0, 0, 0)), -20, "the change from its peak");
  assert.equal(l.delta(undefined), null, "no cylinder data");
  l.update(cyl(1500, 1500, 1500, 1500), 9);
  assert.deepEqual(l.peak, { cyl: 0, egt: 1400, flow: 11 }, "kept once found");
});

test("lean assist marks a later cylinder too, and selects it (Pilot's Guide LEAN page)", () => {
  const l = new LeanAssist();
  l.assist();
  l.update(cyl(1300, 1400, 1300, 1300), 12);
  l.update(cyl(1310, 1380, 1310, 1310), 11);
  assert.deepEqual(l.peak, { cyl: 1, egt: 1400, flow: 12 });
  assert.equal(l.selected, 1);
});

test("lean assist ignores missing cylinder data and does nothing while off (Pilot's Guide LEAN page)", () => {
  const l = new LeanAssist();
  l.assist();
  assert.doesNotThrow(() => l.update(undefined, 10));
  const off = new LeanAssist();
  off.update(cyl(1400, 1300, 1300, 1300), 12);
  off.update(cyl(1300, 1300, 1300, 1300), 11);
  assert.equal(off.peak, null);
  off.assist();
  off.update(cyl(1300, 1300, 1300, 1300), 10);
  assert.equal(off.peak, null, "nothing remembered from before ASSIST");
});

test("fuel calculator: GAL USED and GAL REM follow fuel flow over time, REM not below empty (Pilot's Guide SYSTEM page)", () => {
  const f = new FuelCalc();
  f.burn(10, 0);
  assert.equal(f.used, 0, "the first call only starts the clock");
  f.burn(10, 3_600_000);
  assert.equal(f.used, 10);
  assert.equal(f.remaining, 43);
  f.burn(100, 3_600_000 * 2);
  assert.equal(f.remaining, 0);
  assert.equal(f.used, 110);
  f.reset();
  assert.deepEqual([f.used, f.remaining], [0, 53]);
  f.adjust(10);
  assert.equal(f.remaining, 53, "not above full");
  f.adjust(-60);
  assert.equal(f.remaining, 0);
});
