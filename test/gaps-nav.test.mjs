// Closing tests for seeded-defect gaps B14 and B18 (verification/defects/GAPS.md): which way the VSI pointer moves, and a
// bearing pointer on NAV2 following NAV2, with NAV1 tuned, failed or on a localizer differently.
import { test } from "node:test";
import assert from "node:assert/strict";
import { vsiPointer } from "../dist/vsi.js";
import { bearingInfo } from "../dist/radio.js";

// Nav III Pilot's Guide p.55 and Figure 2-11, IFH (FAA-H-8083-15B) Figure 6-31: the VSI's climb side is up. vsiPointer is
// the offset in the PFD's SVG px, where y grows downward (SVG coordinate system), so a climb is negative.
test("VSI pointer: a climb moves it up (negative y), a descent down, 1000 fpm half as far as 2000", () => {
  for (const fpm of [100, 500, 1000, 1700, 2000]) {
    assert.ok(vsiPointer(fpm) < 0, `climb ${fpm} fpm moved ${vsiPointer(fpm)}`);
    assert.ok(vsiPointer(-fpm) > 0, `descent ${fpm} fpm moved ${vsiPointer(-fpm)}`);
  }
  // Labels at 1000 and 2000 fpm on a fixed scale (p.55): equal steps per 1000 fpm, either way.
  assert.ok(Math.abs(vsiPointer(2000) - 2 * vsiPointer(1000)) < 1e-9);
  assert.ok(Math.abs(vsiPointer(-1500) - 1.5 * vsiPointer(-1000)) < 1e-9);
});

// Nav III Pilot's Guide p.61: "When the NAV radio is tuned to an ILS frequency the bearing source and the bearing pointer
// is removed from the HSI. When NAV1 or NAV2 is the selected bearing source, the frequency is replaced by the station
// identifier when the station is within range." Each NAV source reads its own radio.
test("a NAV2 bearing follows NAV2's frequency, failure and localizer, not NAV1's", () => {
  const nav1 = { active: 113.9, standby: 110.1, id: "ABC" };
  const nav2 = { active: 112.3, standby: 108.2, id: "XYZ" };
  const p1 = { id: "ABC", bearing: 244, distance: 14.7 }, p2 = { id: "XYZ", bearing: 61, distance: 32.4 };
  const s = { radios: { nav1, nav2 }, bearings: { NAV1: p1, NAV2: p2 }, failed: {} };
  assert.deepEqual(bearingInfo(s, "NAV2"), { ident: "XYZ", bearing: 61, distance: 32.4 });
  assert.deepEqual(bearingInfo(s, "NAV1"), { ident: "ABC", bearing: 244, distance: 14.7 });
  // Out of range: NAV2's own frequency, not NAV1's.
  assert.deepEqual(bearingInfo({ ...s, bearings: { NAV1: p1 } }, "NAV2"), { ident: "112.30", bearing: null });
  // A failed NAV1 leaves NAV2's pointer; a failed NAV2 blanks it to its frequency and leaves NAV1's.
  assert.deepEqual(bearingInfo({ ...s, failed: { nav1: true } }, "NAV2"), { ident: "XYZ", bearing: 61, distance: 32.4 });
  assert.deepEqual(bearingInfo({ ...s, failed: { nav2: true } }, "NAV2"), { ident: "112.30", bearing: null });
  assert.deepEqual(bearingInfo({ ...s, failed: { nav2: true } }, "NAV1"), { ident: "ABC", bearing: 244, distance: 14.7 });
  // NAV1 on an ILS removes only NAV1's pointer; NAV2 on an ILS removes NAV2's.
  const ils1 = { ...s, radios: { nav1: { ...nav1, active: 110.1 }, nav2 } };
  assert.equal(bearingInfo(ils1, "NAV1"), null);
  assert.deepEqual(bearingInfo(ils1, "NAV2"), { ident: "XYZ", bearing: 61, distance: 32.4 });
  const ils2 = { ...s, radios: { nav1, nav2: { ...nav2, active: 109.3 } } };
  assert.equal(bearingInfo(ils2, "NAV2"), null);
  assert.deepEqual(bearingInfo(ils2, "NAV1"), { ident: "ABC", bearing: 244, distance: 14.7 });
});
