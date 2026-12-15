# VOR reception propagation models: a research prototype comparison

Research prototype only. Nothing here is production code, nothing merges into `src/`, `dist/` or `vue/`, and
nothing here is fit for navigation. Every "validation" below is agreement with **published operational
constraints** (FAA NASR), never with measured field strength: no public VOR field-strength measurements exist
(Deliverable B, section 7).

Date: 2026-12-15. Branch `research/propagation-prototype`, based on `origin/research/track-b`.
Inputs: `docs/research/A-implementation-audit.md`, `docs/research/B-terrestrial-evidence.md`.

## 1. Summary

- **Reference code.** NTIA P.528 and ITM were built unmodified from pinned commits with MSVC and checked
  against their published vectors: P.528 216,750 of 216,750 ITU table cells within the 0.05 dB rounding of the
  tables (all 180,150 cells at 100 and 125 MHz); ITM 77 of 77 published vectors within their printed precision.
- **No model predicts where published VOR usability ends.** On unseen stations (whole-station 5-fold), the
  candidate models M1 to M6 call 77 to 100 % of published "unusable" restriction points usable, and none places
  more than 6 % of the MEA versus GNSS-MEA floors inside the published interval (the physical models put 93 to
  98 % of them below the GNSS MEA). Low false loss (0.2 to 4.5 % for M1, M3, M5, M6) is easy, because most
  published positives sit far inside the radio horizon.
- **Restrictions are mostly not signal-limited** under any physical model with the AC 00-31A link budget: their
  median nominal P.528 margin is +13 dB. The data fit restrictions driven by guidance quality and the
  flight-inspection process, which a received-power model cannot see.
- **Terrain helps only in the mountains, and costs false losses there.** Held-out WEST region: the hybrid (M6)
  lowers false reception on restrictions from 99 % (P.528 + calibration) to 71 %, but raises false loss from
  0.3 % to 11.5 %.
- **Double counting is real and measurable.** P.528's smooth-earth excess loss and ITM's own smooth-earth
  attenuation correlate at 0.995 in the diffraction region (medians 41.5 and 39.2 dB). Adding ITM's terrain
  attenuation to P.528 (the naive sum) adds a median 4.1 dB, 40 dB in diffraction geometry, and raises false loss
  on unseen stations from 4.4 % to 39 %. The hybrid uses a **difference**: terrain loss minus the same model's
  smooth-earth loss, so the smooth-earth part comes from P.528 alone.
- **Identifiability.** Transmitter power and receiver threshold are not separately identifiable: the likelihood
  is flat (within 1.1 log units) for thresholds from -150 to -105 dBW while the fitted VH EIRP moves from 47 to
  90 dBW. Only a link-margin offset is constrained, and only from below (about +5 to +10 dB over the nominal
  budget for the hybrid, no upper bound). Station offsets and directional terms come back at their prior width
  (posterior to prior s.d. 0.87 to 1.15): the evidence cannot recover per-station power or patterns.
- **Recommendation.** No propagation model deserves production work as a predictor of operational usability.
  If WebGlass wants VOR reception, take usability from the published operational data directly (SSV, parsed
  restrictions, MEA, MRA) and signal strength from P.528 in table form (11.9 KB shared, about 170 ns per update)
  for flag and needle behavior. The terrain hybrid (M6) is the only candidate worth further research, and only
  for low-altitude mountain shadowing; section 9 says what qualifying it would take.

## 2. Scope and sample

60 VORs, 15 per stratum, drawn with a seeded RNG (seed 20261215) from the 723 eligible stations (NASR
VOR/VOR-DME/VORTAC, US, CONUS box, operational, ALT_CODE in T/L/H/VL/VH) **before any model was run**. Strata are
positional so the draw cannot depend on model behavior:

| Stratum | Rule | Stations (class, 10 nm terrain interdecile range) |
|---|---|---|
| WEST | lon < -104.5 (approximates the WUSMA plus the Pacific coast) | BOI (VH, 446 m), CCR (T, 216), CIM (VH, 454), DSD (VH, 207), EHK (VH, 729), FHU (T, 529), FQF (VH, 191), IMB (VH, 730), LAR (VL, 80), LCU (VH, 349), LHS (H, 542), MZB (VH, 131), PVU (T, 909), SGD (VL, 171), TRM (VH, 625) |
| CENTRAL | remaining: plains and Midwest | ANW (VL, 83), BJB (T, 77), BUM (VH, 38), ECS (VL, 354), EMG (VL, 19), EWO (L, 112), LMN (VH, 62), LOA (L, 59), MAF (VL, 54), MCI (H, 69), MMB (VH, 78), ONL (H, 44), PVW (VL, 48), SBI (VL, 2), SPW (VL, 33) |
| SOUTHEAST | lat < 37.5, lon >= -92 | BZM (VL, 157), CAE (VH, 97), DHP (VH, 2), EWN (VL, 11), GZG (L, 287), HPW (VL, 35), LFT (L, 8), LSU (VL, 16), MCB (VH, 35), MLB (VL, 8), ODF (H, 298), OKW (L, 72), RQZ (VL, 69), SOT (L, 762), SUG (L, 564) |
| NORTHEAST | lat >= 37.5, lon >= -85 | ART (L, 152), BOS (VH, 45), CRI (T, 20), ENE (VH, 111), ETG (H, 269), FBC (L, 44), FJC (L, 156), FNT (VH, 43), HTO (H, 15), HVQ (H, 105), MGW (L, 301), MOL (VL, 524), PUT (H, 104), SEG (L, 119), SLT (H, 206) |

Why this sample: it spans flat coastal plain (2 m relief) to high mountain sites (900 m relief), every SSV
class, and the two regions the brief names for hold-out (WUSMA, Northeast). The draw started at 12 per stratum
and was raised to 15 before any model ran, because 48 stations gave only 27 MEA/GNSS-MEA intervals. Classes:
VH 18, VL 16, L 12, H 9, T 5. 39 of the 60 carry VOR-azimuth restrictions (329 clauses).

Terrain: USGS 3DEP via the public `3DEPElevation` ImageServer, one box of radius 120 nm per sampled station,
30 arc-seconds (about 0.9 km), int16 metres: 60 files, 40 MB in all (public domain; SHA-256 and URL per file in
`data/provenance_terrain.json`). Nothing else was downloaded beyond the two NTIA repositories and three
FlightGear range tables.

## 3. Method

### 3.1 Evidence and what it means

All evidence is built by `scripts/build_evidence.py` from NASR cycle 2026-11-26 (airways 2026-10-29). Each
record is operational evidence about **usability**, with one of three likelihood forms: positive (usable at
every point), negative (unusable at a point, or somewhere among points), interval (floor between two altitudes).

| Kind | Records | Meaning used | Weight |
|---|---|---|---|
| `restr_neg` | 327 (+1 omnidirectional "facility" restriction) | NAV_RMK "VOR UNUSBL" clause, parsed (329 clauses, 1 unparsed); one point at the middle of the sector, halfway through the restricted distance band, 1,000 ft below the BLW ceiling (or 5,000 ft above the station if no ceiling) | 1 |
| `restr_ceiling_pos` | 81 | 1,000 ft above a BLW ceiling, same point, only if inside the SSV and no other clause applies | 1 |
| `restr_inside_pos` | 251 | 3 nm inside a BYD distance, same altitude, only if inside the SSV and unrestricted | 1 |
| `ssv_pos` | 989 | AIM TBL 1-1-1 SSV, 12 azimuths, only in unrestricted directions (330 candidates dropped as restricted) | 1 |
| `mon_pos` | 263 | VOR MON: VL/VH inspected to 70 nm at 5,000 ft above the facility (8200.1D 11.4.f); points at 66 nm, 5,100 ft above, unrestricted directions | 1 |
| `mra_pos` | 44 | Fix MRA (FIX_BASE), reception from each defining VOR (FIX_NAV) at the MRA | 1 |
| `mra_soft_neg` | 44 | At the adjacent MEA (or MRA - 1,000 ft): "off-course reception may not be adequate". Which facility limits is not published, so each defining VOR carries 1/n of the evidence | 0.5/n |
| `seg_mea_pos` | 485 | Every point (5 nm spacing) of a V/J fix-to-fix segment at its MEA, each point governed by its airway facility up to the changeover point | 1 |
| `seg_gnss_interval` | 60 | MEA above GNSS MEA: floor in (GNSS MEA, MEA], likelihood-weighted (below) | 1 |
| `seg_moca_pos` | 94 | MOCA assures reception within 22 nm only (14 CFR 95.1): points within 22 nm at the MOCA | 1 |
| `seg_maa_neg` | 8 | Non-default MAA: not assured 1,000 ft above it (interference side) | 0.5 |
| `seg_gap_neg` | 0 | Signal-gap segments: none fell entirely on sampled stations | 0.5 |

A segment is used only when every point of it is governed by a sampled station. The changeover point is the
midpoint unless NASR gives an offset COP; NASR's `CHGOVR_PT` always names the next facility on the span, and
`CHGOVR_PT_DIST` is read as measured from the span's first facility (the layout's "between this NAVAID facility
and the next"; Deliverable B open question 3 remains open). A bare radial range followed by a comma inherits the
next item's qualifiers. Restriction radials are magnetic, converted with each station's NASR variation (B open
question 5). Points more than 118 nm from the station (9) or less than 100 ft above terrain (53) were dropped.

**MEA minus GNSS MEA as uncertain evidence.** With m(h) the record's minimum margin at altitude h and s the
predictive scale, the interval likelihood is
`(1 - w) * [Phi(m(MEA)/s) - Phi(m(GNSS)/s)] + w * Phi(m(MEA)/s)`, where w = 0.3 is the assumed probability that
the difference has a cause other than VOR reception (course quality, alignment, a legacy MEA never lowered).
It is never used as a threshold. Section 7 shows how the fit moves with w.

**SSV caution.** `ssv_pos` and `mon_pos` are published standards, so M1 matches them by construction. They are
kept because the brief lists them; per-fold metrics are in `results/comparison.json`.

### 3.2 Four quantities

The calibrated models (M5, M6) keep four quantities separate:

1. **Reception strength**: margin `m = EIRP_class + u_station + g_station(az) - L - T` (dB).
2. **Guidance quality**: a probability `q_g` that the course is unusable although the signal is adequate,
   logistic in covariates. M5: intercept only. M6: intercept, station terrain roughness, and the terrain
   clearance angle toward the point (terrain-derived).
3. **Interference**: `q_i = Phi((20 - D/U) / 3 dB)` from power-summed co-channel NASR VORs within 600 km
   (P.528, nominal equal EIRP; ICAO 20 dB, which Order 6050.32B para. 1003 raises by 3 dB for assignment).
4. **Operational validity**: `P(usable) = Phi(m/s) (1 - q_g) (1 - q_i)`, the only quantity the evidence speaks to.

A restriction therefore lowers P(usable) without implying low received power. The uncalibrated physical models
(M3, M4, M6u) report reception only.

### 3.3 Models

| Model | Definition |
|---|---|
| M1 SSV | AIM TBL 1-1-1 volumes (ATH), with the AC 00-31A Fig. 2-4/2-5 lower edge below 1,000 ft. P = 0.98 inside, 0.02 outside |
| M2 FG | FlightGear `newnavradio.cxx` (flightgear@13b78725) `VOR::ServiceVolume::adjustRange` with fgdata@6871bfba `Navaids/range.{term,low,high}`, x1.3 usability factor, 1/r^2 decay outside, cone of confusion, in range if quality > 0.2. Reimplemented from the GPL-2.0-or-later source in `scripts/evaluate.py` (`fg_quality`) and `scripts/bench.mjs`. Nominal ranges T 25, L/VL 40, H/VH 130 nm |
| M3 P.528 | NTIA P.528, p = 95 %, h1 = 5 m above station ground, h2 = aircraft height above station ground, station frequency; margin = 19.2 dBW (AC 00-31A App. 1 Fig. 2) - L - (-123 dBW, AC 00-31A para. 53); P = Phi(m / 6 dB) |
| M4 ITM | NTIA ITM point-to-point, 3DEP profile at 500 m spacing, surveyed station elevation at the origin, time 95 / location 50 / situation 50, continental temperate, N0 301, eps 15, sigma 0.005, horizontal. Same link budget. Terminal height capped at ITM's 3,000 m limit (964 of 4,491 points) |
| M5 P.528 + calibration | M3 loss with the calibrated four-quantity model (3.4) |
| M6 hybrid | P.528 + terrain excess + calibration. Terrain excess = principal-edge knife-edge loss over the 3DEP profile minus the same loss over a smooth profile at station elevation, same 4/3 earth and terminals (valid at any height). Guidance uses terrain covariates |
| M6b | As M6, with the terrain excess from ITM: ITM(real profile) - ITM(flat profile at station elevation), both capped at 3,000 m |
| M6u | M6 physics without calibration (separates the terrain gain from the calibration gain) |
| M6x | Naive double-counted sum: P.528 + ITM attenuation relative to free space, no calibration |

### 3.4 Calibration and priors

MAP fit (L-BFGS, analytic gradient checked against finite differences, worst relative error 6e-5):

| Parameter | Prior | Physical basis |
|---|---|---|
| Receiver-equivalent acquisition threshold T | N(-123, 4^2) dBW | AC 00-31A para. 53 (-120 dBW/m^2 = -123 dBW isotropic); 8200.1D 5 uV (-93 dBm = -123 dBW) |
| Class EIRP offset from 19.2 dBW | N(0, 3^2); T class N(-3, 3^2) | AC 00-31A App. 1 Fig. 2: 100 W, 3 dB cable loss, 2.2 dBi = 19.2 dBW EIRP. The -3 dB for terminal VORs is an unsourced assumption |
| Station offset u | N(0, 3^2) | unmodeled site, antenna and power differences |
| Directional terms g(az) | 4 Fourier coefficients (1st and 2nd harmonic), each N(0, 2^2) | counterpoise and siting asymmetry |
| Model scale s | log-normal, median 6 dB, 0.5 log-s.d. | location and time variability |
| Guidance logit | intercept N(-3, 2^2), slopes N(0, 1) | rare course-quality failures |

Held-out stations get u = 0 and g = 0, and their predictive scale adds the prior variances
(`s_pred^2 = s^2 + 3^2 + 2*2^2`): a station the model has not seen is predicted with its prior uncertainty
rather than with memorized corrections. Each calibrated model is also fit without directional terms (`_nodir`
rows in `results/comparison.json`).

### 3.5 Splits and metrics

Splits, fixed before fitting (`evaluate.splits`, seeded):
- **Whole stations**: 5 folds stratified by region (3 stations per stratum per fold). A record touching a test
  station is test; training uses only records whose stations are all in training.
- **Region**: WEST held out (approximate WUSMA); NORTHEAST held out.
- **Evidence type**: airway segments, MRA records, restriction records held out in turn. These keep the same
  stations in training, so they test cross-evidence consistency, **not** geographic generalization.

Metrics on test records: false loss (published positive predicted unusable), false reception on restriction
negatives and on soft negatives (weighted), reported separately; interval placement; log loss and ECE
(probabilities clipped to [1e-4, 1 - 1e-4]); AUC of P(usable) for positives against restriction negatives; the
fraction of uncertain predictions (0.2 < P < 0.8); the mean predictive sigma. Decisions use P >= 0.5, except
FG's own in-range rule. M1 and M2 probabilities are fixed (0.02/0.98 and clipped quality), which handicaps their
log loss; compare them on the rates.

## 4. Reference implementation validation

| Code | Commit | License | Build | Vectors | Result |
|---|---|---|---|---|---|
| NTIA/p528 (Rec. ITU-R P.528-5) | `34c6e281ce9fe089ca06d915bb9061cb57750a52` | NTIA release: US Government work (17 U.S.C. 105), worldwide royalty-free grant; used unmodified (LICENSE.md git blob `196d7d40`) | MSVC x64 DLL (Visual Studio 18, vcvars64), `scripts/build_refs.bat` | ITU-R P.528-5 data tables (zip sha256 `64c28ec3...b204`): all 1,000 distances x 18 height pairs x 5 time percentages at 100 and 125 MHz; every 20th distance at the other 9 frequencies | **216,750 / 216,750** cells within 0.05 dB (the tables print 0.1 dB); in band 180,150 / 180,150; max abs diff 0.050 dB; 0 cells rejected. Tables match horizontal polarization (probe: 735 vs 662 cells at 0.05 dB) |
| NTIA/itm (ITM v1.4) | `62168e686e8af4a234cf3f8067d80b543a5d52ef` | Same NTIA release, used unmodified | MSVC x64 DLL | `p2p.csv` + `pfls.csv` (5 cases, tol. 0.005 dB), `area.csv` (5), `cmd_examples` outputs (p2p TLS, p2p CR, p2p CR table of 9, area TLS, area CR, area CR table of 54), tol. 0.05 dB for 0.1 dB prints | **77 / 77**, max abs diff 0.0496 dB |

The ITU tables are ITU copyright and were read from a local scratch copy only; they are not in this repository.
Details: `results/ref_validation.json`. One P.528 call costs about 12 ms in this build, so runtime use needs a
table (section 5, cost).

## 5. Model comparison on identical held-out evidence

All rates are fractions of test records. "Floor below GNSS MEA" is the interval analogue of false reception.
Calibrated models' sigma includes the held-out-station prior width. Generated by `scripts/report_table.py`.

**Whole stations, 5-fold (generalization to unseen stations).** Test records: 2,219 positive, 328 restriction
negatives, 53 soft negatives, 61 MEA/GNSS-MEA intervals.

| Model | False loss | False recep. (restr.) | False recep. (soft) | Floor in (GNSS, MEA] | Floor below GNSS MEA | NLL | ECE | AUC pos vs restr. | Uncertain (0.2-0.8) | Pred. sigma dB |
|---|---|---|---|---|---|---|---|---|---|---|
| M1_SSV | 0.045 | 0.888 | 0.411 | 0.042 | 0.770 | 0.619 | 0.139 | 0.534 | 0.000 | - |
| M2_FG | 0.138 | 1.000 | 0.695 | 0.000 | 0.576 | 0.985 | 0.279 | 0.440 | 0.108 | - |
| M3_P528 | 0.003 | 0.983 | 0.814 | 0.060 | 0.934 | 0.819 | 0.189 | 0.425 | 0.020 | - |
| M4_ITM | 0.096 | 0.766 | 0.874 | 0.045 | 0.940 | 1.039 | 0.173 | 0.616 | 0.127 | - |
| M5_P528_cal | 0.002 | 0.986 | 0.934 | 0.027 | 0.973 | 0.407 | 0.041 | 0.417 | 0.042 | 6.9 |
| M6_hybrid_cal | 0.019 | 0.919 | 0.969 | 0.021 | 0.979 | 0.393 | 0.064 | 0.591 | 0.141 | 11.3 |
| M6b_hybrid_itm_cal | 0.026 | 0.892 | 1.000 | 0.015 | 0.985 | 0.380 | 0.069 | 0.691 | 0.208 | 22.0 |
| M6u_hybrid_uncal | 0.044 | 0.831 | 0.819 | 0.060 | 0.934 | 0.728 | 0.131 | 0.566 | 0.088 | - |
| M6x_naive_sum | 0.390 | 0.509 | 0.705 | 0.098 | 0.806 | 2.031 | 0.376 | 0.568 | 0.157 | - |

**Region held out: WEST (approx. WUSMA).** Test records: 652 positive, 167 restriction negatives, 14 soft
negatives, 10 intervals.

| Model | False loss | False recep. (restr.) | False recep. (soft) | Floor in (GNSS, MEA] | Floor below GNSS MEA | NLL | ECE | AUC pos vs restr. | Uncertain (0.2-0.8) | Pred. sigma dB |
|---|---|---|---|---|---|---|---|---|---|---|
| M1_SSV | 0.028 | 0.892 | 0.683 | 0.100 | 0.800 | 0.820 | 0.191 | 0.540 | 0.000 | - |
| M2_FG | 0.137 | 1.000 | 0.873 | 0.000 | 0.900 | 1.157 | 0.298 | 0.474 | 0.054 | - |
| M3_P528 | 0.003 | 0.988 | 0.778 | 0.000 | 1.000 | 1.174 | 0.241 | 0.573 | 0.011 | - |
| M4_ITM | 0.175 | 0.599 | 0.921 | 0.000 | 1.000 | 1.389 | 0.215 | 0.742 | 0.134 | - |
| M5_P528_cal | 0.003 | 0.988 | 0.778 | 0.000 | 1.000 | 0.590 | 0.162 | 0.565 | 0.011 | 4.4 |
| M6_hybrid_cal | 0.115 | 0.713 | 0.730 | 0.000 | 1.000 | 0.787 | 0.143 | 0.616 | 0.091 | 4.3 |
| M6b_hybrid_itm_cal | 0.121 | 0.605 | 0.889 | 0.000 | 1.000 | 0.626 | 0.118 | 0.698 | 0.193 | 8.4 |
| M6u_hybrid_uncal | 0.120 | 0.701 | 0.730 | 0.000 | 1.000 | 0.903 | 0.182 | 0.741 | 0.126 | - |
| M6x_naive_sum | 0.294 | 0.299 | 0.667 | 0.200 | 0.700 | 1.839 | 0.281 | 0.715 | 0.113 | - |

**Region held out: NORTHEAST.** Test records: 494 positive, 52 restriction negatives, 19 soft negatives,
32 intervals.

| Model | False loss | False recep. (restr.) | False recep. (soft) | Floor in (GNSS, MEA] | Floor below GNSS MEA | NLL | ECE | AUC pos vs restr. | Uncertain (0.2-0.8) | Pred. sigma dB |
|---|---|---|---|---|---|---|---|---|---|---|
| M1_SSV | 0.071 | 0.788 | 0.320 | 0.000 | 0.594 | 0.570 | 0.125 | 0.570 | 0.000 | - |
| M2_FG | 0.132 | 1.000 | 0.440 | 0.000 | 0.844 | 0.901 | 0.239 | 0.379 | 0.048 | - |
| M3_P528 | 0.004 | 0.962 | 0.893 | 0.125 | 0.844 | 0.681 | 0.166 | 0.405 | 0.030 | - |
| M4_ITM | 0.075 | 0.904 | 0.933 | 0.094 | 0.906 | 0.940 | 0.176 | 0.539 | 0.076 | - |
| M5_P528_cal | 0.002 | 1.000 | 1.000 | 0.062 | 0.938 | 0.344 | 0.033 | 0.379 | 0.012 | 8.1 |
| M6_hybrid_cal | 0.000 | 1.000 | 1.000 | 0.031 | 0.969 | 0.359 | 0.020 | 0.566 | 0.044 | 6.3 |
| M6b_hybrid_itm_cal | 0.004 | 1.000 | 1.000 | 0.000 | 1.000 | 0.342 | 0.046 | 0.612 | 0.085 | 18.5 |
| M6u_hybrid_uncal | 0.020 | 0.962 | 0.893 | 0.125 | 0.844 | 0.677 | 0.119 | 0.445 | 0.069 | - |
| M6x_naive_sum | 0.342 | 0.635 | 0.853 | 0.094 | 0.781 | 1.748 | 0.348 | 0.499 | 0.216 | - |

**Airway segments held out (same stations).** 579 positive, 8 soft negatives, 60 intervals.

| Model | False loss | False recep. (soft) | Floor in (GNSS, MEA] | Floor below GNSS MEA | NLL | ECE | Pred. sigma dB |
|---|---|---|---|---|---|---|---|
| M1_SSV | 0.128 | 0.375 | 0.050 | 0.650 | 0.524 | 0.136 | - |
| M2_FG | 0.518 | 0.125 | 0.000 | 0.767 | 2.050 | 0.526 | - |
| M3_P528 | 0.009 | 1.000 | 0.117 | 0.867 | 0.089 | 0.027 | - |
| M4_ITM | 0.012 | 1.000 | 0.100 | 0.883 | 0.097 | 0.026 | - |
| M5_P528_cal | 0.002 | 1.000 | 0.050 | 0.950 | 0.197 | 0.156 | 6.6 |
| M6_hybrid_cal | 0.000 | 1.000 | 0.033 | 0.967 | 0.135 | 0.092 | 4.9 |
| M6b_hybrid_itm_cal | 0.002 | 1.000 | 0.017 | 0.983 | 0.103 | 0.065 | 30.2 |
| M6u_hybrid_uncal | 0.005 | 1.000 | 0.117 | 0.867 | 0.082 | 0.024 | - |
| M6x_naive_sum | 0.076 | 1.000 | 0.167 | 0.717 | 0.362 | 0.092 | - |

**MRA records held out (same stations).** 44 positive (at the MRA), 44 soft negatives (below it).

| Model | False loss | False recep. (soft) | NLL | ECE | Pred. sigma dB |
|---|---|---|---|---|---|
| M1_SSV | 0.455 | 0.502 | 1.821 | 0.457 | - |
| M2_FG | 0.023 | 0.964 | 0.676 | 0.375 | - |
| M3_P528 | 0.045 | 0.738 | 1.087 | 0.374 | - |
| M4_ITM | 0.023 | 0.842 | 1.153 | 0.405 | - |
| M5_P528_cal | 0.045 | 0.765 | 0.727 | 0.303 | 1.1 |
| M6_hybrid_cal | 0.023 | 0.964 | 0.620 | 0.376 | 2.4 |
| M6b_hybrid_itm_cal | 0.000 | 1.000 | 0.500 | 0.379 | 25.7 |
| M6u_hybrid_uncal | 0.045 | 0.751 | 1.053 | 0.372 | - |
| M6x_naive_sum | 0.318 | 0.606 | 1.528 | 0.409 | - |

**Restriction records held out (same stations).** 332 positive companions, 328 restriction negatives.

| Model | False loss | False recep. (restr.) | NLL | ECE | AUC pos vs restr. |
|---|---|---|---|---|---|
| M1_SSV | 0.003 | 0.881 | 1.730 | 0.419 | 0.558 |
| M2_FG | 0.000 | 1.000 | 1.589 | 0.423 | 0.607 |
| M3_P528 | 0.000 | 0.982 | 2.756 | 0.477 | 0.824 |
| M4_ITM | 0.018 | 0.756 | 2.360 | 0.359 | 0.778 |
| M5_P528_cal | 0.000 | 1.000 | 2.536 | 0.491 | 0.830 |
| M6_hybrid_cal | 0.000 | 0.997 | 2.662 | 0.488 | 0.343 |
| M6b_hybrid_itm_cal | 0.000 | 0.982 | 2.475 | 0.480 | 0.329 |
| M6u_hybrid_uncal | 0.000 | 0.826 | 2.094 | 0.394 | 0.839 |
| M6x_naive_sum | 0.072 | 0.497 | 1.397 | 0.238 | 0.816 |

**Cost.** Runtime: Node 26, 2,000,000 updates, JIT warm, every update including the same great-circle distance
and bearing (79 ns on its own), `scripts/bench.mjs`. Offline: the P.528 table is 9,648 reference calls,
106 CPU-s, once; per-station tables (ITM real and smooth, knife-edge) 4.4 CPU-s median per station plus a 0.4 to
0.8 MB terrain download; each calibration fit takes seconds. Table approximation error against the exact values
used above (4,490 points): P.528 table RMS 0.22 dB (95th percentile 0.39); knife-edge excess RMS 0.44 dB; ITM
excess RMS 1.2 dB; ITM absolute loss RMS 1.9 dB, 95th percentile 7.0 dB (the 5 deg x 48 x 16 grid is too coarse
for ITM's sharp terrain structure).

| Model | Runtime per update (ns) | Per-station data (gzip) | Shared table (gzip) |
|---|---|---|---|
| M1_SSV | 117 | class code | - |
| M2_FG | 151 | class code | - |
| M3_P528 | 170 | 0 | 11.9 KB |
| M4_ITM | 268 | 44 KB (max 50) | - |
| M5_P528_cal | 205 | about 20 B of parameters | 11.9 KB |
| M6_hybrid_cal | 355 | 12 KB (max 25) + 144 B horizon | 11.9 KB |
| M6b_hybrid_itm_cal | about 355 | 22 KB (max 34) | 11.9 KB |

Direct reference calls are not viable per update: P.528 about 12 ms, ITM 0.04 ms plus profile extraction.

### 5.1 Reading the numbers

- **False loss and false reception trade against each other.** Every model that lowers false reception on
  restrictions does it by predicting loss where the published data say usable (M4, M6 in the West, M6x
  everywhere).
- **What is easy.** Published positives are mostly deep inside line of sight: P.528 at the nominal budget calls
  99.7 % of them usable on unseen stations. Near-zero false loss is not evidence of skill.
- **What is hard.** Restriction negatives have a median nominal P.528 margin of +13 dB (10th to 90th percentile
  +10 to +26 dB), against +23 dB for their adjacent positives. Physics ranks them (AUC 0.82 to 0.84 for P.528 and
  the hybrid physics on the restriction hold-out, partly because companions are nearer or higher by
  construction), but the absolute level says "signal adequate". Restrictions are therefore mostly guidance or
  inspection outcomes, the reason for the separate guidance quantity.
- **The MEA/GNSS-MEA intervals are reproduced by no model.** At the GNSS MEA the median nominal margin is
  +20 dB. Either the operational floor is set by course quality and process rather than received power, or the
  nominal budget is wrong by about 20 dB in a way the rest of the evidence contradicts.
- **Calibration buys calibration, not discrimination.** M5 and M6 have the best log loss and ECE because they
  learn base rates; their held-out false-reception rates barely move. On the restriction hold-out, M6's terrain
  guidance term, fit without any restriction data, ranks restrictions backwards (AUC 0.34): its slope is learned
  only from restrictions, so it does not transfer.
- **Interference explains nothing here.** No evidence point had a predicted co-channel D/U below 20 dB, so the
  8 non-default MAAs stay unexplained; adjacent-channel and ESV interference are not modeled.
- **M4's false loss comes from the 3,000 m cap.** Positives with any point above 3,000 m above ground: false loss
  26 % (541 records); below: 4.5 % (1,666), all evidence pooled.
- **Uncertainty where evidence is sparse.** Small sets have wide intervals: WEST intervals n = 10 (any rate
  +/- 0.3 at 95 %), MRA n = 44 (+/- 0.15), unseen-station restrictions n = 328 (+/- 0.05). Records of one station
  are correlated, so these binomial widths understate the true uncertainty; a station-level bootstrap is the
  next step. The calibrated models carry their own predictive sigma (1 to 11 dB for M5 and M6; 18 to 31 dB for
  M6b, which signals misfit rather than knowledge).

## 6. Double counting: P.528 with terrain diffraction

P.528 is a smooth-earth model with its own line-of-sight lobing, smooth-earth diffraction, troposcatter and
time variability. ITM computes diffraction over the actual profile **on the same curved earth**, so its loss
already contains the smooth-earth component plus the terrain's departure from it, and it carries its own time
variability. Measured on the 4,491 evidence points (`scripts/dc.py`, `results/double_counting.json`):

| Comparison | Result |
|---|---|
| P.528 excess over free space vs ITM smooth-profile attenuation, P.528 diffraction mode (n = 14) | medians 41.5 vs 39.2 dB, correlation 0.995 |
| Same, line-of-sight mode (n = 3,510) | medians 10.2 vs 3.9 dB, correlation 0.950 |
| Naive sum (P.528 + ITM attenuation relative to free space) minus the difference construction | median +4.1 dB, 90th percentile +26.9 dB; diffraction mode median +39.6 dB |
| Effect on unseen stations | false loss 39 % (naive, M6x) vs 4.4 % (difference, M6u) |

Conclusion: adding ITM's terrain loss to P.528 **does** double-count: the smooth-earth diffraction (both models
compute it), the free-space reference if the absolute ITM loss is used, and the time variability if both are
taken at 95 %. The hybrid avoids it with a difference of two runs of the same terrain model that differ only in
the profile (real terrain versus a smooth profile at station elevation; identical terminals, earth radius and
variability settings), added to P.528:

`L_hybrid = L_P528(d, h1, h2, p) + [L_terrain(real profile) - L_terrain(smooth profile)]`

The bracket is zero on flat terrain, negative for a station above its surroundings (the elevated-site gain that
smooth-earth P.528 with h1 = 5 m cannot see), positive behind ridges, and contains no free-space or smooth-earth
term and no second time variability. Two terrain models were tried for the bracket:

- ITM (M6b): the right construction, but capped at 3,000 m above ground, and its effective-height terms move the
  excess by -14 to +6 dB (10th to 90th percentile), more than terrain blockage alone. Calibration answered with
  an 18 to 31 dB predictive sigma.
- Principal-edge knife-edge (M6): same construction, any altitude, -2.6 to +1.2 dB (10th to 90th), correlation
  0.73 with the ITM excess where ITM is valid (RMS difference 7.9 dB). Cheaper and better behaved; it misses
  multiple edges and the effective-height gain.

Residual overlap the difference cannot remove: P.528's two-ray lobing near grazing and the terrain model's
obstruction loss both respond to low clearance angles, so near the horizon the hybrid may still lean toward
loss. This is visible in M6's WEST false loss (11.5 %).

## 7. Identifiability

`scripts/identify.py`, fit on all evidence (analysis, not validation); `results/identifiability.json`.

**ERP and receiver threshold.** The margin depends on EIRP and T only through EIRP - T, so T cannot be
identified from this evidence. Checked numerically with flat priors on both: the log likelihood stays within
1.1 units (M5) and 0.1 units (M6) for T from -150 to -105 dBW, while the fitted VH EIRP moves from 47 to 90 dBW
(M5). With the informative priors, the MAP values (M5: T -132 dBW, class EIRP 16 to 21 dBW; M6: T -139 dBW,
class EIRP 16 to 25 dBW) are prior compromises, not measurements. **No transmitter power is recovered, at
station or at class level.**

**What is constrained: a margin offset, from below only.** The identifiable quantity is the class margin offset
(EIRP_c - T) relative to the nominal 19.2 dBW / -123 dBW budget; its posterior s.d. is 2.4 to 3.9 dB against a
prior of 5 dB. M6's likelihood profile over a common offset rises steeply to about +10 dB (log likelihood
-1,229 at -10 dB, -1,053 at 0 dB, -1,003 at +10 dB) and then stays within 10 units up to +30 dB: the evidence
says receivers plus stations do at least this well, never how much better. M5's offset profile is not well
behaved (its -10 dB point scores better than 0 to +30 dB because the scale parameter absorbs the shift), so M5's
offset is not identified either. The reasons: positives dominate, restrictions are absorbed by the guidance
term, and the interval evidence is down-weighted.

**Posterior s.d. over prior s.d.** (1 = the data say nothing):

| Group | M5 | M6 |
|---|---|---|
| Receiver threshold T | 0.63 | 0.57 (prior-driven, see above) |
| Class EIRP (5) | 0.72 to 1.00 | 0.80 to 0.98 |
| Station offsets (60) | median 0.96, range 0.87 to 1.15 | median 1.00, range 0.91 to 1.06 |
| Directional terms (240) | median 0.99, range 0.95 to 1.09 | median 1.00, range 0.96 to 1.02 |
| Model sigma | 0.31 | 0.78 |
| Guidance logit | 0.03 | 0.03 to 0.08 |

Station offsets and directional patterns are **not identified**, even for the best-evidenced station (122
records; ratio 1.02 in M5, 0.93 in M6): its records sit where the probit saturates, so they carry almost no
information about level. Dropping the directional terms changes held-out rates by up to 0.08 in either
direction (largest: M6, WEST restriction false reception 0.71 with, 0.80 without), and in-sample AUC by 0.01, so
under these priors they neither help nor memorize. Wider priors would let them memorize restrictions at training
stations without transfer, which is the per-station fit the brief rules out; it is not done here.

**Sensitivity to the interval weight w.** Fitted VH margin offset (no directional terms): M5 +9.1, +11.8,
+12.4 dB and M6 +16.0, +23.1, +23.3 dB for w = 0.05, 0.3, 0.6. At w = 0.05 M6's sigma jumps to 27 dB: if the
MEA/GNSS-MEA difference is forced to be a reception floor, it contradicts the rest of the evidence and the fit
gives up precision. Besides the lower bound on the offset, only the model sigma and the guidance base rate are
well constrained.

**Optimizer caveat.** The record margin is a minimum over points, which is not smooth; L-BFGS reported
non-convergence on 17 to 19 % of the no-directional fold fits, and profiles show jumps of a few log units between
neighboring grid points. The conclusions above rest on differences of tens of log units or on exact algebraic
invariance.

## 8. Limitations

- Operational evidence is conservative, rounded, grouped (8200.1D p. 11-9) and selection-biased (MRAs exist
  where reception is weak, restrictions where inspection failed). Agreement with it is not validation against
  field strength, and disagreement is not proof of a wrong signal model.
- One NASR cycle (airways from the previous cycle). Restriction semantics (comma distribution, radial datum,
  COP distance reference) are assumptions, listed in 3.1.
- SSV and MON positives are standards, not observations; M1 matches them by construction.
- Terrain at 30 arc-seconds smooths summits by up to about 185 m (station elevations come from NASR instead);
  no clutter or buildings; undesired stations have no terrain.
- Antenna height 5 m and isotropic antennas everywhere; no aircraft or counterpoise pattern; no cone of
  confusion in M3 to M6 (no evidence point lies inside it).
- ITM capped at 3,000 m above ground (21 % of points). The knife-edge excess uses one edge.
- Guidance quality and interference are crude: one logistic term and a co-channel-only D/U.
- 60 stations, 61 intervals, 44 MRAs, 8 MAA records: small, and correlated within station.
- The priors, w = 0.3 and the fixed 6 dB scale of the uncalibrated models are assumptions; the -3 dB prior for
  terminal VORs is unsourced.
- FlightGear behavior was reimplemented from source and the audit, not run.

## 9. Recommendation

1. **Do not productionize any of these as a predictor of where a VOR is usable.** On unseen stations none of
   them reproduces published restrictions (77 % or more false reception) or the MEA/GNSS-MEA floors (at most 6 %
   placed inside the interval), and the parameters a calibration would need (station power, patterns, receiver
   threshold) are not identifiable from public evidence.
2. **For WebGlass, keep the quantities separate at runtime.** Operational validity from the published data,
   deterministically: parsed NAV_RMK restrictions (99.5 % of clauses parse nationally, Deliverable B), SSV
   class, MEA, MRA, MOCA. Signal strength for flag and needle behavior from the P.528 table (M3 physics, 11.9 KB
   shared, about 170 ns per update, 0.22 dB RMS from the validated reference), which claims no more than
   smooth-earth physics. This needs no per-station fitting.
3. **Only the hybrid (M6) deserves further research**, as a low-altitude terrain-shadowing layer for mountain
   regions, where it is the only model that predicts any published restrictions on unseen stations (WEST false
   reception 71 % against 99 %). It costs 12 KB per station and about 355 ns per update. Its false loss (11.5 %
   in the West) has to come down first: try multi-edge diffraction (Deygout, 3 edges) and a clearance-dependent
   treatment of the near-grazing overlap with P.528.
4. **What qualifying any propagation model for production would take:**
   - measured field strength: FAA flight-inspection orbit recordings for a sample of stations (FOIA, Deliverable B
     section 8, owner action only), or the FAA-RD-75-165 flight data if it survives in digital form;
   - acceptance thresholds registered before testing, on held-out stations and regions (for example false loss
     below 2 % on published positives and a stated false-reception target on signal-limited restrictions), with
     station-level bootstrap intervals;
   - restriction labels split into signal-limited and guidance-limited, which only inspection reports can give;
   - a fixed receiver model (threshold and flag logic) from a cited source rather than a fit, since the evidence
     cannot identify it;
   - independent review of the hybrid's double-counting argument and of the terrain pipeline, and a browser
     implementation tested point for point against the Python reference;
   - re-running every NASR cycle, since VOR MON keeps changing stations and restrictions.

## 10. Reproduction and provenance

`run.sh` runs everything in order on Windows with Git Bash, MSVC (Visual Studio 18), Python 3.11
(`scripts/requirements.txt`: numpy 2.4.6, scipy 1.17.1) and Node (tested 26.15). It needs the NASR zip and the
ITU P.528-5 zip, which are not in the repository. Seed 20261215 throughout. Large and licensed intermediates go
to `research/propagation/.cache/` (git-ignored): NTIA sources and DLLs, NASR CSVs, terrain, per-point features,
runtime tables.

| File | Content |
|---|---|
| `data/sample.json`, `data/stations_all.json` | the 60-station sample with its selection rule; all NASR VOR-family stations (for co-channel) |
| `data/evidence.json`, `data/restrictions_parsed.json` | evidence records with points and source fields; parsed clauses |
| `data/station_features.json` | terrain roughness per station |
| `data/provenance.json`, `data/provenance_terrain.json` | SHA-256 of the NASR zip (`a5333274...daaa5e`) and each CSV, the ITU zip, NTIA commits, license blobs and DLLs, FlightGear range tables, every terrain file with its URL, and every derived JSON |
| `results/ref_validation.json` | reference-vector validation |
| `results/comparison.json`, `results/comparison_tables.md` | per-fold and aggregated metrics, assumptions |
| `results/double_counting.json`, `results/identifiability.json` | sections 6 and 7 |
| `results/tables.json`, `results/bench.json` | runtime table sizes, offline cost, approximation error, runtime cost |

Licenses: the NTIA code is a US Government work, used unmodified; FlightGear logic reimplemented here is
GPL-2.0-or-later, as is this directory; NASR and 3DEP are US Government public data; the ITU tables were used
locally for validation only and are not redistributed.
