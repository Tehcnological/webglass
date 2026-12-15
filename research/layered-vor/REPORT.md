# Layered VOR reception: L1 table qualification, layered comparison, restriction semantics

Research only. Nothing here goes into `src/`, `dist/`, `verification/` or `main`, and nothing is fit for
navigation. There is **no measured RF data** anywhere in this work: every "error" in task A is against the NTIA
P.528 reference implementation, and every rate in task B is agreement with published FAA operational data
(NASR), never with field strength.

Date 2026-12-15. Branch `research/layered-vor`, based on `research/propagation-prototype` (PR #71). Owner
decisions of 2026-12-15 applied: layered architecture, P.528 as the L1 candidate, no physical model as sole
predictor of usability, no naive P.528 + ITM sum, terrain only as an optional research direction.

## 1. Criteria first

`CRITERIA.md` was committed (`0d04f0d`) before any script produced a number. Summary of what was fixed in
advance:

- **A (L1 table):** A1 interpolation error at 113 MHz (RMS <= 0.5 dB, P99 <= 1.5 dB, P99 <= 1.0 dB where the
  loss is within +/-20 dB of the nominal budget, called "operational" below, max <= 6 dB anywhere); A2 the
  20 log10(f/113) band correction (RMS <= 0.3 dB, P99 <= 1.0 dB at 108.00 and 117.95 MHz); A3a the A1 thresholds
  in each domain-edge slice; A3b station antenna height 3 to 10 m within 3 dB P95 of the fixed 5 m; A3c defined
  behavior below the station; A4 explicit status for every out-of-range query; A5 no NaN/Inf and no
  table-made reversal beyond the radio horizon; A6 <= 64 KB raw and <= 32 KB gzip; A7 <= 1,000 ns per lookup
  in Node; A8 and A9 report only.
- **B (layers):** B1 zero usable-guidance outputs inside an input restriction after L4; B2 configuration 5
  "meaningfully improves" on 4 only if false reception on held-out restrictions falls by >= 0.10 with a
  station-bootstrap 95 % interval excluding 0, while false loss on published specific assurance rises by
  <= 0.02; B3 no blended bearings; B4 a published restriction invalidates guidance on the first update.
- **C:** an interpretation change is material above 5 % of restriction points or of airway points'
  governing facility.

## 2. Task A: the compact P.528 table as an L1 candidate

Reference: NTIA/p528 @ 34c6e281 (P.528-5), the unmodified MSVC build #71 validated against the ITU tables (DLL
SHA-256 checked). I generated 151,389 fresh grid values (801 distances x 189 heights) and 20,000 random test
points (seed 20261216), plus frequency, edge, antenna-height and DME sets, and a second test set (seed 20261217): about 331,000 reference calls in all
(`scripts/lut_ref.py`). #71's table matches the fresh reference at its 9,648 nodes to 0.050 dB (pure 0.1 dB
quantization), so its offline generation is confirmed independently.

### 2.1 #71's table as specified (T71: loss, 201 x 48 uniform, bilinear in d and ln h2)

| Criterion | Result | Pass |
|---|---|---|
| A1 all points | RMS 1.16 dB, P99 1.28, **max 50.1** | **fail** |
| A1 operational (n = 3,931) | RMS 0.23, **P99 1.17**, max 2.92 | **fail** |
| A3a edges | d < 2.5 km: RMS 15 dB, max 64; d 495 to 500 km: P99 2.46; h2 1.5 to 3 m: operational P99 1.91 | **fail** (3 of 4 slices) |
| A4 out of range | 11 of 15 probes give a silent number: d < 0 returns 89.4 dB (a strong signal), d = 1,000 km or Infinity returns 197 dB, h2 below 1.5 m or negative is clamped to 1.5 m, h2 = 25 km is clamped to 20 km, no frequency check | **fail** |
| A5 | no reversals beyond the horizon | pass |
| A6 | 19,296 B raw, 11,891 B gzip | pass |
| A7 | 47 ns per lookup | pass |

The large errors sit within 2.5 km of the station, where linear interpolation from the d = 0 node cannot follow
the free-space slope; they have losses under about 110 dB (more than 30 dB of margin), so they never change an
outcome. The operational P99 just misses 1.0 dB because 48 heights are too coarse.

### 2.2 Post-hoc candidate C2 (designed after seeing 2.1, then tested on a second, independent test set)

C2 stores the loss **minus the free-space loss over the straight chord** (added back analytically at lookup),
on 207 distances (0.625 km steps to 5 km, then 2.5 km to 500 km) and 95 log-spaced heights. Because it was
designed after the first results, it was re-tested on a fresh set (seed 20261217, 34,000 points).

| Criterion | First test set | Fresh test set | Pass |
|---|---|---|---|
| A1 all | RMS 0.109, P99 0.338, max 4.11 | RMS 0.106, P99 0.325, max 3.62 | pass |
| A1 operational | P99 0.498, max 1.95 | P99 0.451, max 2.06 | pass |
| A2 correction alone (exact values) | 108.00 MHz: RMS 0.21, P99 0.68; 117.95 MHz: RMS 0.19, P99 0.61 | | pass |
| A3a d < 2.5 km | P99 6.6, max 31 (no operational points) | P99 5.5, max 11.2 | **fail** |
| A3a h2 1.5 to 3 m | operational P99 1.87 (n = 58) | operational P99 1.58 (n = 48) | **fail** |
| A3a d 495 to 500 km, h2 15 to 20 km | operational P99 0.06 and 0.13 | 0.06 and 0.15 | pass |
| A3c | below 1.5 m the reference itself refuses (return code 2); C2 returns `BELOW_MIN_HEIGHT` | | pass |
| A4 (JS, `scripts/lut.mjs`) | all 15 probes return an explicit status (`NEGATIVE_DISTANCE`, `BEYOND_TABLE_DISTANCE`, `BELOW_MIN_HEIGHT`, `ABOVE_MAX_HEIGHT`, `FREQUENCY_OUT_OF_BAND`, `NOT_FINITE`) | | pass |
| A5 | 0 NaN/Inf in 1,000,040 queries; 0 table reversals beyond the horizon (the reference itself has 33 height reversals there and 443 lobing reversals inside line of sight) | | pass |
| A6 | 39,330 B raw, 15,878 B gzip | | pass |
| A7 (Node 26, JIT warm; a proxy, not a browser measurement) | 101 ns per lookup with bounds checks and the free-space term | | pass |

JS and Python agree to 1e-13 dB. Out-of-range policy: the reference still answers to 1,800 km and above 20 km
(with warning 11), so `BEYOND_TABLE_DISTANCE` is a table limit, not physics. At 20 km altitude the radio horizon
is about 505 km, so a caller may map it to "no usable signal" explicitly.

### 2.3 Properties of P.528 itself, whatever the table

- **A3b fails, and it matters most.** Using h1 = 5 m when the real antenna is 3, 8 or 10 m above ground moves
  the operational loss by 4.8, 5.4 and 6.9 dB at P95 (15 m: 10.5 dB; 30 m: 17.2 dB). The two-ray lobing near
  grazing depends on h1. NASR has no antenna height, so this is an uncertainty of L1, not a table error, and it
  is several times larger than any interpolation error.
- **A8 trade-off** (first test set, A1 pass/fail): storing loss, no uniform grid up to 801 x 189 (303 KB) meets
  A1 (the near-station max stays above 20 dB). Storing excess over free space, the smallest passing uniform grid
  is 401 x 95 (76 KB raw, 26.6 KB gzip, fails A6 raw); the piecewise C2 halves that. Full table in
  `results/lut_qualification.json`.
- **A9 DME, 962 to 1213 MHz:** the VOR table with 20 log10(f/113) is unusable for DME (operational P99 up to
  16.9 dB; also wrong polarization). A separate vertical-polarization table at 1087 MHz is still off by an
  operational P99 of 1.96 to 1.98 dB at the band edges (201 x 48 or 401 x 95, 19 to 76 KB): DME needs at least
  two or three frequency planes, roughly 40 to 120 KB raw, not measured here.
- Only p = 95 % is tabulated. A receiver model with time variability would need a second plane (p = 50 %),
  doubling the bytes.

**Verdict on the LUT.** #71's table fails the pre-registered A1, A3a and A4. C2 passes A1, A2, A3c, A4, A5, A6 and
A7 on an independent test set and fails A3a only within 2.5 km of the station (no operational points there) and
for aircraft 1.5 to 3 m above station ground. C2 is qualified as an L1 candidate **for airborne use outside
2.5 km, with h2 >= 3 m flagged as reduced accuracy**, under one large stated limitation: the unknown station
antenna height (A3b), worth about +/-5 dB.

## 3. Task B: layered comparison on #71's held-out evidence

Prototype: `scripts/layered.py` (L1 margin, L2 guidance quality, L3 published constraints, configurations,
scoring), `scripts/l4.py` (receiver, with its own self-test), L1 off evidence points from C2. #71's evidence,
its seeded station folds (asserted identical to #71's) and region hold-outs. In every station and region split,
**the test stations' restrictions are removed from every configuration's inputs**, so a restriction can only be
predicted. Airway, MRA and MOCA assurances stay as inputs, but a record never counts as its own input. The
segment and MRA hold-outs hide those records instead and keep restrictions as inputs.

L3 classes per point: `restricted`, `assured_specific` (input airway MEA within 4.5 nm, MRA within 1 nm,
MOCA within 22 nm, at or above the published altitude), `assured_generic` (SSV), `unknown`. MEA and MOCA only
grant assurance at or above them; below, configurations 4 to 6 fall back to the continuous L1 estimate, so they
are not altitude cliffs. 832 positive points inside the 60 degree overhead cone (airway records start at the
VOR) are not scored for any configuration, since no published assurance claims guidance there.

Configurations: 1 SSV binary; 2 constraints only (unknown stays unknown); 3 P.528 alone (usable if margin >= 0);
4 P.528 + constraints (restricted beats everything, assurance gives usable, unknown uses P.528); 5a = 4 plus the
documented L2 terms (cone of confusion, co-channel D/U) applied also inside the generic SSV assurance; 5b = 5a
plus a logistic L2 term fitted on training stations' restrictions; 6 = 5b with knife-edge terrain excess in L1
and terrain clearance and roughness in L2 (from #71's precomputed features; no new download).

### 3.1 Guidance availability, unseen stations (whole-station 5-fold)

Rates are record fractions; "unk." is the share left unknown (uncertain coverage, never counted as right or wrong).

| Config | False reception, restrictions (n = 328) | unk. | False loss, specific assurance (n = 635) | unk. | False loss, SSV/MON (n = 1,252) | False loss, inferred (n = 332) | AUC |
|---|---|---|---|---|---|---|---|
| 1 SSV | 0.881 | 0 | 0.153 | 0 | 0.000 | 0.003 | 0.54 |
| 2 constraints only | 0.884 | 0.116 | 0.000 | 0.106 | 0.000 | 0.000 | 0.50 |
| 3 P.528 | 0.982 | 0 | 0.011 | 0 | 0.000 | 0.000 | 0.43 |
| 4 P.528 + constraints | 0.982 | 0 | 0.009 | 0 | 0.000 | 0.000 | 0.54 |
| 5a + documented L2 | 0.982 | 0 | 0.009 | 0 | 0.000 | 0.000 | 0.45 |
| 5b + fitted L2 | 0.973 | 0 | 0.017 | 0 | 0.000 | 0.000 | 0.46 |
| 6 terrain extension | 0.738 | 0 | 0.008 | 0 | 0.081 | 0.021 | 0.66 |

Regions held out (false reception on restrictions / false loss on specific / false loss on SSV-MON):
WEST (167 / 203 / 289 records): 4: 0.988 / 0.010 / 0; 5b: 0.982 / 0.010 / 0; 6: 0.629 / 0.015 / 0.273.
NORTHEAST (52 / 151 / 289): 4: 0.962 / 0.013 / 0; 5b: 0.923 / 0.013 / 0; 6: 0.942 / 0.013 / 0.031.

Segment hold-out (579 airway records hidden, restrictions known): false loss 1: 0.128, 2: 0.076 (0.104
unknown), 3: 0.009, 4: 0.085, 5b: 0.092, 6: 0.116. MRA hold-out (44): 1: 0.455, 2: 0.023 (0.386 unknown), 3: 0.045,
4 to 6: 0.068. The rise from 3 to 4 on segments is **published data contradicting published data**: 35 airway
records (113 points) cross a published unusable sector of the facility #71 assigned to them, 71 of the points at
HTO ("VOR UNUSBL 010-240; 270-332") on V139. The restriction correctly wins (owner rule); the evidence label is
what is doubtful, because NASR does not say which facility a fix-to-fix segment is predicated on. An airway is not
proof of usable guidance from every nearby facility.

MEA/GNSS-MEA intervals (61, uncertain class, no right answer): usable at the GNSS MEA in 0.64 (2, with 0.34
unknown), 0.87 (3), 0.85 (4, 5a, 6), 0.84 (5b). Config 2 calls 64 % of GNSS-MEA floors SSV-assured, so the
MEA/GNSS-MEA difference is usually not explained by the published service volume either.

### 3.2 Does 5 improve on 4? (criterion B2, station bootstrap, 2,000 draws)

| Comparison | False reception change, restrictions | 95 % interval | False loss change, specific | 95 % interval | B2 |
|---|---|---|---|---|---|
| 5a vs 4 | 0.000 | [0, 0] | 0.000 | [0, 0] | fail |
| 5b vs 4 | -0.009 | [-0.020, 0.000] | +0.008 | [+0.001, +0.017] | fail |
| 6 vs 4 (optional extension) | -0.244 | [-0.349, -0.136] | -0.002 | [-0.010, +0.004] | meets the numbers |

**No.** The documented L2 terms never fire on this evidence (no evidence point is in the cone after the cone
exclusion, and no co-channel D/U falls below 20 dB, as #71 found). The fitted term ranks held-out restrictions
no better than chance (AUC 0.46) and buys 1 point of false reception for 1 point of false loss. Assumptions 5
needs, and their support:

- cone of confusion at about 60 degrees elevation: cited (AC 00-31A para. 23.d, "approximately"); the 2.5 degree
  soft edge is assumed;
- co-channel D/U threshold 20 dB: cited (ICAO via Order 6050.32B); equal EIRP for desired and undesired and a
  smooth-earth undesired path: **unsupported** (NASR has no power);
- fitted covariates (distance over SSV radius, elevation angle, height, VL/VH class): proxies for where flight
  inspection looked, not physics; the assumption that restrictions at one station predict another's:
  **unsupported** by the result;
- applying L2 inside the generic SSV assurance: supported in principle (AIM 1-1-8: SSV "does not include
  potential blockage from terrain"), but with no skill here it changes nothing.

Configuration 6 does cut false reception on unseen restrictions by 24 points without raising false loss on
airway, MRA or MOCA assurance, but it calls 8.1 % of SSV/MON positives unusable (27.3 % in the held-out WEST,
where 63 % of restrictions are still called usable) and 2.1 % of inferred positives. It depends on #71's 40 MB of
terrain and the knife-edge excess (12 KB per station). The excess and the terrain covariates were not separated.
It stays a research direction, as the owner decided.

### 3.3 Physical signal (L1 only; nothing measured to compare with)

Nominal P.528 margin, unseen stations, minimum over each record's points: restrictions median +12.8 dB (P10 +9.7,
1.8 % below 0); specific assurance median +26.3 (1.1 % below 0); SSV/MON +6.4 (P10 +5.6, none below 0); inferred
+22.6. Five specific-assurance points have a negative margin; they are reported as conflicts and L1 is not
changed to agree. Restrictions are not signal-limited under this budget, which is why L2 and L3 must stay
separate from L1.

### 3.4 Receiver behavior (L4)

Arcs at 140 kt across all 327 parsed restriction sectors (at the restriction point's distance and altitude,
1 s updates, scoring after a 15 s settle), and the 485 airway records flown at their MEA (5 s updates).

| | 1 SSV | 3 P.528 | 4 | 5b |
|---|---|---|---|---|
| Restriction known: guidance valid inside the sector | 0.924 | 0.986 | **0.000** | **0.000** |
| Restriction known: arcs valid on the first in-sector update | 288 / 327 | 321 / 327 | **0 / 327** | **0 / 327** |
| Restriction known: flag transitions per arc | 0 | 0 | 1.96 | 1.94 |
| Restriction hidden: guidance valid inside the sector | 0.924 | 0.986 | 0.986 | 0.980 |
| Ident available inside a known restricted sector | 0.924 | 0.986 | 0.986 | 0.986 |
| Airways at MEA: guidance valid | | 0.998 | 0.998 | |

B1 and B4 pass: with the restriction as input, no update inside a sector reports valid guidance, from the first
update, after acquisition, hysteresis and ident timing. About two transitions per arc means one clean flag on
entry and one clear on exit, no chatter. B3 passes in the L4 self-test: two co-channel stations within 20 dB give
an interference flag and no bearing; a station that overtakes by more than 20 dB is reacquired, and every
bearing comes from exactly one station. Independent equipment failure flags guidance whatever the signal.
Configuration 2 has no signal model and cannot drive a receiver outside assured airspace.

**Ident while guidance is unusable.** AIM 1-1-3: the VOR is identified by a 1020 Hz coded tone (or voice) on the
carrier; "During periods of maintenance, the facility may radiate a T-E-S-T code ... or the code may be removed";
"Some VOR equipment decodes the identifier and displays it"; "minor course roughness may be observed, evidenced
by course needle or brief flag alarm activity". AIM 1-1-1 also says pilots "should disregard any navigation
indication, regardless of its apparent validity, if the particular transmitter was identified by NOTAM or
otherwise as unusable". The Garmin G1000 guides (Cessna Nav III 190-00389-01 and the NXi guide) show the decoded
identifier when "its Morse code identifier signal is received". None of these ties ident to course usability, and
none says ident disappears in a published unusable sector. Since the ident rides on the carrier, I model it as
available wherever the carrier is tracked, independent of guidance (inference, labeled as such in `l4.py`). The
ident keying interval for VOR is not given in the AIM (about 30 s is given only for the DME tone); the 10 s decode
delay is an assumption.

## 4. Task C: interpretation of published restrictions

### 4.1 Magnetic datum of restricted radials

- **Source text.** Order 8260.19K 2-5-1.a: "a fixed value of MV is assigned to each NAVAID and airport as the MV
  of record. This value is applied to true directions to obtain the magnetic values for radials, courses,
  bearings, and headings published in instrument flight procedures." 2-5-3.b: a VOR's MV of record may drift up
  to 5.0 degrees from the nearest future epoch value before it must be changed. 2-4-3.d: "Facility rotation due to
  magnetic variation change should have no effect on coverage; however, radials used will change." IAC 8 (FAA
  charting specification, 18 Jan 2022) 3.1.2.1 requires the directory legend to state "All bearings, radials,
  courses, and tracks are magnetic", and its sample legend reads "All bearings and radials are magnetic unless
  otherwise specified." JO 7400.2 was not checked. No NAV_RMK remark uses true radials.
- **Empirical check (new).** For 17,150 NASR FIX_NAV radials from VORs, the true bearing from the VOR to the fix,
  minus the station's NASR MV of record (`MAG_VARN`), matches the published radial with a median residual of
  0.08 degrees; 99.2 % are within 0.6 degrees. With current WMM2025 variation only 6.1 % match (median residual
  4.0 degrees); read as true, 2.3 %. NASR radials are therefore referenced to the station's MV of record, which
  is what #71 used. The WMM implementation reproduces NOAA's test values to 0.005 degrees.
- **How far apart the datums are.** MV of record minus WMM2025 at 2026.9: national median 4.0 degrees; in #71's
  sample median 4.2, max 6.8 (BOI: 17E of record, epoch 1985).
- **Effect if wrong.** With current variation instead of the MV of record, 20.5 % of #71's restriction points fall
  outside their own sector and 2.9 % of all 5,461 evidence point placements change restricted status; read as true, 26.9 %
  and 7.1 %. Nationally the misplaced share of a sector is a median 25 % of its width (4,630 clauses, median width
  13 degrees). **Material** under criterion C, and #71's choice is the correct one.

### 4.2 Changeover points

- **Sources conflict.** NASR layout: `CHGOVR_PT_DIST` is "the distance in nautical miles of the changeover point
  between this NAVAID facility and the next NAVAID facility when the changeover point is more than one mile from
  half-way point". FAA Form 8260-16 instructions (8260.19K 8-8-1.h): "enter the mileage from and the identifier of
  the nearest facility". Distances are NM along the airway (MAG_COURSE_DIST agrees with my geodesic segment
  lengths to a median 0.02 nm).
- **Data.** Of 427 V/J rows with an offset COP, the named facility is the **next** VOR in sequence in 409, the
  previous one in none, so the NASR identifier does not encode "nearest facility". The distance is under half the
  span in only 239 of 409 (58 %), so "distance from the named, nearest facility" cannot hold for the other 42 %.
  Neither reading places the COP inside the row it is stored on more often (134 vs 139 of 409). Unresolved from
  NASR alone; Form 8260-16 records or charts would settle it (now in the FAA request).
- **Effect.** Nationally the two readings put the COP a median 18.9 nm apart (20 % of the span, P90 51 nm):
  material for any national use. In #71's sample only one span is affected (V194 SBI-LFT, 10.7 nm), about 2 of
  3,461 airway points, so #71's results do not move.

### 4.3 MEA gaps, MRAs and other encodings

- `SIGNAL_GAP_FLAG` = Y on 88 V/J rows, all with an MEA ("MEA established with a gap in navigation signal
  coverage"); only 2 remarks mention the gap; NASR gives no extent (8260.3G 14-4-1 bounds it; Form 8260-16 holds
  it). `MEA_GAP` = U ("unusable", 101 rows) never carries an MEA; N ("no MEA information") 169. `AWY_SEG_GAP_FLAG`
  (160) marks a discontinued airway, not a signal gap. 115 remarks say UNUSABLE, 44 name a radial.
- MRA: the segment `MIN_RECEP_ALT` equals the FIX_BASE MRA of its `FROM_POINT` in 322 of 322 rows (TO_POINT only
  9); 99 segment MRAs are at or below the segment MEA. FIX_NAV lists every defining facility, not the limiting one.
- MTR: `MTR_PT` references a VOR on 5,211 of 5,880 points, but only to define the point (bearing and distance);
  there is no reception altitude or usability field. MTRs carry no reception evidence.
- Comma distribution of qualifiers ("088-101, 240-250 BYD 10NM") remains an assumption; none of the 113
  airway-vs-restriction conflict points in 3.1 came from an inherited qualifier.

## 5. Limitations

- No measured RF data: task A measures agreement with a reference implementation, task B agreement with
  published constraints, which are conservative, grouped and selection-biased.
- One NASR cycle, 60 stations, 328 restriction records, 61 intervals, 44 MRAs; records within a station are
  correlated (the bootstrap resamples stations, so B2 intervals account for that).
- Airway evidence inherits #71's governing-facility rule, which section 3.1 shows is wrong for some fix-to-fix
  segments.
- C2 was designed after the first test set; it was re-tested on an independent set, but the design choice is
  still post hoc.
- L4 timing constants (acquisition 1 s, loss 0.5 s, 3 dB hysteresis, ident 10 s) are assumptions; only the
  20 dB D/U and the 60 degree cone are cited.
- Configuration 6 reuses #71's terrain features and does not separate the L1 excess from the L2 terrain terms.
- JO 7400.2 and the current Chart Supplement legend PDF were not read; the legend wording comes from IAC 8.

## 6. Recommendation for a future production spec

| Layer | Status | What would ship, and with what label |
|---|---|---|
| L1 physical reception | **Qualified as a candidate** (C2) | P.528-5, p = 95 %, h1 = 5 m, 113 MHz excess over free space, 39 KB raw / 16 KB gzip, about 100 ns per lookup, explicit out-of-range status. Labeled "smooth-earth estimate, not measured, station antenna height unknown (about +/-5 dB)". Use it for flag and needle behavior, never as the usability decision |
| L2 guidance quality | **Not qualified** as a predictor | Keep only the deterministic documented parts (overhead cone near 60 degrees; interference flag if a co-channel case is ever modeled). Do not ship a fitted restriction predictor: no skill on unseen stations (B2 fails) |
| L3 operational constraints | **Qualified** | Parsed NAV_RMK restrictions (radials on the MV of record, verified), SSV, MEA, MOCA (22 nm), MRA, MAA, signal-gap flags, kept as distinct classes: restricted, specific assurance, generic assurance, unknown. Restriction beats everything. Two open semantics must be documented as assumptions: the COP distance reference and the facility a fix-to-fix segment uses |
| L4 receiver | **Qualified in structure** | Continuous signal with acquisition hysteresis; restriction and failure gating with no smoothing; single-station bearings; ident from the carrier, independent of guidance. Timing constants need a cited receiver source (RTCA DO-196 or a Garmin installation manual) before they are claimed |
| Terrain extension | Research only | Promising against unseen restrictions (-24 points) but with 8 to 27 % false loss against the SSV and a 40 MB terrain dependency |
| DME | Not covered | Needs its own table with several frequency planes (vertical polarization) |

L1, L3 and L4 are independently testable as built here: `lut.mjs` and `lut_qualify.py` test L1 alone against the
reference, `layered.py`'s `Constraints` is pure published data, and `l4.py` has its own self-test with no L1 or L3
code.

## 7. Files and reproduction

`run.sh` lists the order and the inputs it needs (#71's DLL, NASR cycle 2026-11-26, WMM2025.COF, #71's feature
cache). Seeds 20261216 and 20261217 for task A, #71's 20261215 for the folds.

| File | Content |
|---|---|
| `CRITERIA.md` | pre-registered criteria (committed first) |
| `scripts/lut_ref.py`, `results/lut_qualification.json` | reference generation; every A metric, both tables, both test sets, the A8 grid sweep, A9 |
| `scripts/lut.mjs`, `results/lut_js.json` | C2 lookup in plain JS with explicit statuses; A4 suite on T71 and C2; A5; A7 |
| `scripts/wmm.py` | WMM2025 declination with NOAA self-check |
| `scripts/interp.py`, `results/interp.json` | task C |
| `scripts/l4.py` | L4 receiver and self-test |
| `scripts/layered.py`, `results/layered.json` | task B: all splits, bootstrap, physical margins, receiver outcomes, L2 coefficients |
| `../../docs/research/FAA-INFORMATION-REQUEST.md` | revised draft request (not submitted) |

Sources fetched for this work (2026-12-15): Order 8260.19K (SHA-256 `43a7c630...891d92`, same as Deliverable B),
AIM chapter 1 section 1 HTML (`471cdf4b...3f9c2`, same as the spec), IAC 8 (18 Jan 2022, `32469fe3...8653d`),
NOAA WMM2025COF.zip, and the NASR zip (`a5333274...daaa5e`, matching #71). The ITU tables were not used.
