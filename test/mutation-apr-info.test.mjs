// Mutation survivors in src/apr-info.ts's minimums helpers. Source: the Pilot's Guide's approach loading MINIMUMS
// field (BARO minimums set in 10 ft steps, from the field elevation; OFF shows blanks), as apr-info.ts documents it:
// BARO on starts at the field elevation rounded up to 100 ft, the limit is 16000 ft.
import { test } from "node:test";
import assert from "node:assert/strict";
import { MIN_ALT_MAX, MIN_BLANK, minView, stepBaro, toggleBaro } from "../dist/apr-info.js";

test("BARO minimums start at the field elevation rounded up to 100 ft; toggling again turns them off (apr-info.ts; Pilot's Guide MINIMUMS)", () => {
  assert.equal(toggleBaro(null, 1135), 1200);
  assert.equal(toggleBaro(null, 1100), 1100);
  assert.ok(toggleBaro(null, -12) === 0, "below sea level rounds up to 0");
  assert.equal(toggleBaro(1200, 1135), null);
});

test("BARO minimums step 10 ft, between 0 and 16000 ft (apr-info.ts; Pilot's Guide MINIMUMS)", () => {
  assert.equal(stepBaro(1200, 1), 1210);
  assert.equal(stepBaro(1200, -3), 1170);
  assert.equal(stepBaro(5, -1), 0);
  assert.equal(MIN_ALT_MAX, 16000);
  assert.equal(stepBaro(15995, 1), 16000);
});

test("the MINIMUMS box reads OFF with blanks, or BARO with the altitude in feet (Pilot's Guide MINIMUMS)", () => {
  assert.deepEqual(minView(null, true, false), { mode: "OFF", alt: MIN_BLANK, cur: true, altCur: false });
  assert.equal(MIN_BLANK, "_____FT");
  assert.deepEqual(minView(1200, false, true), { mode: "BARO", alt: "1200FT", cur: false, altCur: true });
  assert.deepEqual(minView(0, false, false), { mode: "BARO", alt: "0FT", cur: false, altCur: false }, "zero is a value, not off");
});
