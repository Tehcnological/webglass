// Independent evidence for the CIFP "B" altitude description (H3-13), from FAA publications rather than the ARINC 424
// text cited from memory in gaps-holdout-3.test.mjs. Evidence record: verification/specs/CIFP-ALTITUDE-B.md.
//
// The records below are verbatim from the FAA CIFP, cycle 2612 (FAACIFP18 in CIFP_261126.zip, effective 26 Nov 2026).
// The CIFP Readme 2612 (p.2) says the CIFP adheres to ARINC 424-18. The FAA's own chart for the same procedure states
// the constraint in words. MOOOS TWO DEPARTURE (RNAV), Los Angeles Intl, AL-237 (FAA), 17AUG17, d-TPP 2612
// 00237MOOOS.PDF, departure route description: "cross MOOOS at or above 4900 and at or below 8000". The CIFP codes MOOOS
// as B 08000 04900: Altitude (1), the higher, is the at-or-below limit; Altitude (2), the lower, the at-or-above limit.
// SEAVU TWO ARRIVAL, AL-237 (FAA), d-TPP 2612 00237SEAVU.PDF, charts SEAVU's window as 14000 over 12000; the CIFP codes
// it B 14000 12000. Across all 4430 B records in that cycle's procedures, Altitude (1) is greater than Altitude (2).
// ProcLeg.alt (src/nav.ts) carries one altitude, so a window gives its floor with "+", as gaps-holdout-3 H3-13 expects.
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseCifp } from "../dist/navdata.js";

const MOOOS2 = `
SUSAEAENRT   IKAYE K20    C     N34083500W119003700                       E0115     NAR           IKAYE                    387302605
SUSAEAENRT   MOOOS K20    W     N34030469W118453892                       E0115     NAR           MOOOS                    447172605
SUSAP KLAXK2CDTAIL K20    W     N33591937W118351877                       E0114     NAR           DTAIL                    360892605
SUSAP KLAXK2DMOOOS24RW24B 010         0        VA                     2510        + 00640     18000                        365441709
SUSAP KLAXK2DMOOOS24RW24B 020         0        VM                     2510                                                 365451709
SUSAP KLAXK2DMOOOS24RW24B 030DTAILK2PC0EE      DF                                 + 03100                                  365461709
SUSAP KLAXK2DMOOOS25      010DTAILK2PC0E       IF                                 + 03100     18000                        365501709
SUSAP KLAXK2DMOOOS25      020MOOOSK2EA0EE      TF                                 B 0800004900                             365511709
SUSAP KLAXK2DMOOOS26IKAYE 010MOOOSK2EA0E       IF                                 B 080000490018000                        365521709
SUSAP KLAXK2DMOOOS26IKAYE 020IKAYEK2EA0EE      TF                                                                          365531709`;

test("CIFP B, FAA records: MOOOS2 crosses MOOOS at or above 4900 (the chart's floor), never 8000 as a floor", () => {
  const [sid] = parseCifp(MOOOS2);
  assert.equal(sid[0], "KLAX");
  assert.equal(sid[1], "MOOOS2");
  assert.equal(sid[4], "SID");
  const alt = (legs, fix) => legs.find((l) => l[0] === fix)?.[4];
  assert.equal(alt(sid[3], "DTAIL"), "3100+", "common route DTAIL: at or above 3100 (chart: 3100 underlined)");
  assert.equal(alt(sid[3], "MOOOS"), "4900+", "common route MOOOS: B 08000 04900 is at or above 4900 and at or below 8000");
  assert.equal(alt(sid[2].IKAYE, "MOOOS"), "4900+", "IKAYE transition's first fix carries the same window");
  assert.equal(alt(sid[5].RW24B, "DTAIL"), "3100+");
});
