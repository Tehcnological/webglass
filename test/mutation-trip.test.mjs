// Mutation survivors in src/trip-planning.ts's arithmetic. Sources: the Pilot's Guide's AUX - TRIP PLANNING fields
// (efficiency, endurance, remaining fuel and endurance, fuel required, range), the FAA Pilot's Handbook of
// Aeronautical Knowledge (FAA-H-8083-25C) ch.4 and ch.11 (pressure altitude: 1000 ft per inHg from 29.92; density
// altitude rises about 120 ft per degree C above standard; true airspeed by the standard atmosphere), and arithmetic.
import { test } from "node:test";
import assert from "node:assert/strict";
import { densityAltitude, fuelStats, sunTimes, trueAirspeed } from "../dist/trip-planning.js";

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg ?? ""}: ${a} vs ${b}`);

test("fuel statistics: nm per gallon, hours on board, what the trip leaves and needs, range (Pilot's Guide AUX - TRIP PLANNING)", () => {
  assert.deepEqual(fuelStats(120, 10, 40, 2), { efficiency: 12, endurance: 4, remFuel: 20, remEndurance: 2, fuelReq: 20, range: 480 });
  assert.deepEqual(fuelStats(120, 0, 40, 2), { efficiency: null, endurance: null, remFuel: null, remEndurance: null, fuelReq: null, range: null }, "no fuel flow");
  assert.deepEqual(fuelStats(0, 10, 40, 2), { efficiency: null, endurance: 4, remFuel: 20, remEndurance: 2, fuelReq: 20, range: null }, "no ground speed");
  assert.deepEqual(fuelStats(120, 10, 40, null), { efficiency: 12, endurance: 4, remFuel: null, remEndurance: null, fuelReq: null, range: 480 }, "no trip");
  assert.equal(fuelStats(120, 10, 10, 2).remFuel, -10, "a trip longer than the fuel goes negative");
});

test("density altitude: pressure altitude corrected about 120 ft per degree C from standard (PHAK ch.4)", () => {
  near(densityAltitude(0, 29.92, 15), 0, 1e-9, "standard day at sea level");
  near(densityAltitude(0, 29.92, 25), 1188, 1, "10 C hot");
  near(densityAltitude(0, 28.92, 13), 1000, 1e-6, "an inch low is 1000 ft higher; 13 C is standard there");
  near(densityAltitude(5000, 29.92, 5), 5000, 1e-6, "standard at 5000 ft is 5 C");
  assert.ok(densityAltitude(5000, 29.92, 30) > 7500, "hot and high");
});

test("true airspeed: equal to calibrated at sea level standard, higher aloft (PHAK ch.11, about 2% per 1000 ft)", () => {
  near(trueAirspeed(100, 0, 29.92, 15), 100, 0.01);
  const tas = trueAirspeed(100, 10000, 29.92, -4.81);
  assert.ok(tas > 115 && tas < 120, `about 117 at 10000 ft standard, got ${tas}`);
  assert.ok(trueAirspeed(100, 0, 29.92, 35) > 100, "hotter air: faster");
  assert.ok(trueAirspeed(100, 0, 28.92, 15) > 100, "lower pressure: faster");
});

test("sunrise and sunset match the published almanac within 3 minutes (NOAA Solar Calculator / US Naval Observatory tables)", () => {
  const at = (iso) => Date.parse(iso);
  const within = (ms, iso, msg) => assert.ok(Math.abs(ms - at(iso)) <= 3 * 60000, `${msg}: ${new Date(ms).toISOString()} vs ${iso}`);
  const g = sunTimes(51.4769, 0, at("2024-06-21T12:00Z"));
  within(g.rise, "2024-06-21T03:43Z", "Greenwich, June solstice, rise");
  within(g.set, "2024-06-21T20:21Z", "set");
  const phx = sunTimes(33.43, -112.01, at("2024-12-21T19:00Z"));
  within(phx.rise, "2024-12-21T14:28Z", "Phoenix, December solstice, rise 07:28 MST");
  within(phx.set, "2024-12-22T00:24Z", "set 17:24 MST");
  const syd = sunTimes(-33.87, 151.21, at("2024-12-21T02:00Z"));
  within(syd.rise, "2024-12-20T18:41Z", "Sydney, rise 05:41 AEDT");
  within(syd.set, "2024-12-21T09:05Z", "set 20:05 AEDT");
  assert.deepEqual(sunTimes(80, 0, at("2024-06-21T12:00Z")), { rise: null, set: null }, "midnight sun");
  assert.deepEqual(sunTimes(80, 0, at("2024-12-21T12:00Z")), { rise: null, set: null }, "polar night");
});
