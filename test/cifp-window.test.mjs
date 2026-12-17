// CIFP "between" (B) altitude windows, kept whole (H3-13 follow-up). ARINC 424-18 5.29: B is at or above Altitude (2) and
// at or below Altitude (1). Checked against the published chart: FAA CIFP cycle 2612 (FAACIFP18, 26 NOV 2026), KPHX
// BRUSR ONE (RNAV) arrival, runway 7L transition, and its chart's route description (d-TPP 2612, AL-322, 00322BRUSR_C2.PDF):
// "From BRUSR on track 173 to cross BDWIL at/above 9000 and at/below 12000 ..., ENSEA at/above 8000 and at/below 10000
// ..., FBALL at/above 7000 and at/below 10000 ..., PGSKN at 6000 ..., TLMAN, ... FOWLE at/above 4000", and "cross BRUSR
// at/above 13000 and at/below 17000". The records below are the FAA's, unchanged.
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseCifp, near } from "../dist/navdata.js";
import { procedurePoints } from "../dist/nav.js";

const RECORDS = `
SUSAP KPHXK2CBDWIL K20    W     N33543398W112092463                       E0098     NAR           BDWIL                    878352403
SUSAP KPHXK2CBRUSR K20    C     N34051029W112081350                       E0098     NAR           BRUSR                    878412605
SUSAP KPHXK2CENSEA K20    W     N33450207W112112571                       E0097     NAR           ENSEA                    878542605
SUSAP KPHXK2CFBALL K20    W     N33405417W112121800                       E0097     NAR           FBALL                    878592605
SUSAP KPHXK2CFOWLE K20    C     N33255172W112122496                       E0097     NAR           FOWLE                    878632605
SUSAP KPHXK2CPGSKN K20    W     N33351664W112132919                       E0097     NAR           PGSKN                    879072605
SUSAP KPHXK2CTLMAN K20    W     N33273345W112150885                       E0097     NAR           TLMAN                    879372605
SUSAP KPHXK2EBRUSR16RW07L 010BRUSRK2PC0E       IF                                 B 170001300018000250                     885052103
SUSAP KPHXK2EBRUSR16RW07L 020BDWILK2PC0E       TF                                 B 1200009000     250                     885062103
SUSAP KPHXK2EBRUSR16RW07L 030ENSEAK2PC0E       TF                                 B 1000008000     230                     885072103
SUSAP KPHXK2EBRUSR16RW07L 040FBALLK2PC0E       TF                                 B 1000007000     210                     885082103
SUSAP KPHXK2EBRUSR16RW07L 050PGSKNK2PC0E       TF                                   06000          210                     885092103
SUSAP KPHXK2EBRUSR16RW07L 060TLMANK2PC0E       TF                                                                          885102103
SUSAP KPHXK2EBRUSR16RW07L 070FOWLEK2PC0EE      TF                                 + 04000                                  885112103`;

// [fix, alt, ceiling] from the chart's description.
const CHART = [["BRUSR", "13000+", 17000], ["BDWIL", "9000+", 12000], ["ENSEA", "8000+", 10000], ["FBALL", "7000+", 10000],
  ["PGSKN", "6000", undefined], ["TLMAN", null, undefined], ["FOWLE", "4000+", undefined]];

const parsed = () => parseCifp(RECORDS).find((p) => p[1] === "BRUSR1");

test("CIFP B window: the floor as at or above and the upper altitude kept, as the chart gives them", () => {
  const p = parsed();
  assert.ok(p, "BRUSR1 parsed");
  const legs = p[5].RW07L;
  assert.deepEqual(legs.map((l) => [l[0], l[4], l[6]]), CHART);
  for (const l of legs) if (l[6] === undefined) assert.equal(l.length, 6, `${l[0]}: no window, no seventh element`);
});

test("CIFP B window: the upper altitude reaches the procedure and the flight plan points", () => {
  const nasr = { cycle: "2026-11-26", navaids: [], fixes: [], stations: [], airways: [], airspace: [],
    airports: [["PHX", "KPHX", "PHOENIX SKY HARBOR INTL", 33.43, -112.01, [], 1135, [], "PHOENIX", "AZ", ""]] };
  const proc = near(nasr, { cycle: "2612", procedures: [parsed()] }, 33.43, -112.01, 40).procedures.find((x) => x.name === "BRUSR1");
  assert.ok(proc, "the arrival is kept");
  assert.deepEqual(proc.runways.RW07L.map((l) => [l.fix, l.alt, l.ceiling]), CHART);
  const pts = procedurePoints(proc, "", "RW07L");
  assert.deepEqual(pts.map((q) => [q.id, q.alt, q.ceiling]), CHART);
  assert.ok(pts.filter((q) => q.ceiling === undefined).every((q) => !("ceiling" in q)), "no ceiling key without a window");
});

test("CIFP B window: legs from records built before the window load as before", () => {
  const nasr = { cycle: "2026-11-26", navaids: [], fixes: [], stations: [], airways: [], airspace: [],
    airports: [["PHX", "KPHX", "PHOENIX SKY HARBOR INTL", 33.43, -112.01, [], 1135, [], "PHOENIX", "AZ", ""]] };
  const old = ["KPHX", "BRUSR1", {}, [], "STAR", { RW07L: [["BRUSR", 34.08, -112.13, "IF", "13000+", null]] }];
  const [leg] = near(nasr, { cycle: "2612", procedures: [old] }, 33.43, -112.01, 40).procedures[0].runways.RW07L;
  assert.deepEqual(leg, { fix: "BRUSR", lat: 34.08, lon: -112.13, type: "IF", alt: "13000+" });
});
