// Start-up (Line Maintenance Manual, Pilot's Guide): attitude and heading are invalid while the AHRS aligns, air data for
// the first few seconds while the ADC comes up.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ADC_START_S, AHRS_ALIGN_S, Startup } from "../dist/glass-pfd.js";

import { PfdController } from "../dist/pfd-controller.js";

test("a backup PFD joins the same startup before or after the ADC, with no second alignment", t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const startup = new Startup(45);
  const changes = [], draws = [];
  const unit = id => new PfdController({ startup, draw: () => draws.push(id), onChange: p => changes.push([id, p]) });
  const primary = unit("P");
  t.mock.timers.tick(3000);
  const early = unit("early");
  assert.equal(early.aligning, true);
  assert.equal(early.failed().altitude, true);
  t.mock.timers.tick(2000);
  assert.deepEqual(draws, ["P", "early"]);
  assert.equal(early.failed().altitude, undefined);
  early.destroy();
  t.mock.timers.tick(18000);
  const late = unit("late");
  assert.deepEqual(late.failed(), { attitude: true, heading: true });
  t.mock.timers.tick(21999);
  assert.equal(late.aligning, true);
  t.mock.timers.tick(1);
  assert.equal(late.aligning, false);
  assert.equal(primary.aligning, false);
  assert.deepEqual(changes, [["P", { aligning: false }], ["late", { aligning: false }]]);
  const after = unit("after");
  assert.deepEqual(after.failed(), {});
  primary.destroy();
  late.destroy();
  after.destroy();
  startup.stop();
});

test("destroying a PFD detaches its clock listener without stopping a host-owned clock", t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const clock = new Startup(10);
  let calls = 0;
  const p = new PfdController({ startup: clock, draw: () => calls++ });
  p.destroy();
  const backup = new PfdController({ startup: clock });
  assert.equal(backup.aligning, true);
  t.mock.timers.tick(10000);
  assert.equal(backup.aligning, false);
  assert.equal(calls, 0);
  backup.destroy();
  clock.stop();
});

test("the AHRS aligns for 40 to 60 s by default, the ADC for a few", () => {
  assert.ok(AHRS_ALIGN_S >= 40 && AHRS_ALIGN_S <= 60);
  assert.ok(ADC_START_S > 0 && ADC_START_S < AHRS_ALIGN_S);
});

test("air data comes valid first, then attitude and heading", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let calls = 0;
  const s = new Startup(AHRS_ALIGN_S, () => calls++);
  assert.deepEqual(s.failed, { attitude: true, heading: true, airspeed: true, altitude: true, vsi: true });
  assert.equal(s.aligning, true);
  t.mock.timers.tick(ADC_START_S * 1000 - 1);
  assert.equal(s.failed.airspeed, true);
  t.mock.timers.tick(1);
  assert.deepEqual(s.failed, { attitude: true, heading: true });
  assert.equal(s.aligning, true);
  assert.equal(calls, 1);
  t.mock.timers.tick((AHRS_ALIGN_S - ADC_START_S) * 1000 - 1);
  assert.equal(s.aligning, true);
  t.mock.timers.tick(1);
  assert.deepEqual(s.failed, {});
  assert.equal(s.aligning, false);
  assert.equal(calls, 2);
});

test("0 skips the start-up; stop cancels it", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let calls = 0;
  const off = new Startup(0, () => calls++);
  assert.deepEqual(off.failed, {});
  assert.equal(off.aligning, false);
  const short = new Startup(2, () => calls++); // shorter than the ADC's: both end together, air data first
  t.mock.timers.tick(2000);
  assert.deepEqual(short.failed, {});
  assert.equal(calls, 2);
  const stopped = new Startup(AHRS_ALIGN_S, () => calls++);
  stopped.stop();
  t.mock.timers.tick(AHRS_ALIGN_S * 1000);
  assert.equal(calls, 2);
  assert.equal(stopped.aligning, true);
});
