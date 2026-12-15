# Pre-registered acceptance criteria (written before any measurement)

Research only. Nothing here ships. Committed before `scripts/` produced any result, so the git history shows
the order. "Reference" means the NTIA P.528 reference implementation (`NTIA/p528` @ 34c6e281, P.528-5), the same
unmodified MSVC build #71 validated against the ITU-R P.528-5 tables (DLL SHA-256 `6efbdec8...8a51`). No criterion
below is about measured RF field strength: there is none.

## A. Compact P.528 lookup table as an L1 candidate

Table under test: #71's `p528.i16` (201 distances, 0 to 500 km, 48 log-spaced aircraft heights 1.5 to 20,000 m,
h1 = 5 m, 113 MHz, p = 95 %, horizontal polarization, int16 at 0.1 dB, bilinear in (d, ln h2), frequency by
+20 log10(f / 113)). Test points are fresh reference calls drawn with a seed of my own (20261216), not #71's
vectors. "Operational region" = basic transmission loss between 122 and 162 dB, i.e. within +/-20 dB of the
AC 00-31A nominal budget (19.2 dBW EIRP, -123 dBW), where a lookup error can change an outcome.

| # | Criterion | Pass if |
|---|---|---|
| A1 | Interpolation error, 113 MHz, in domain | RMS <= 0.5 dB and P99 abs <= 1.5 dB over all points; P99 abs <= 1.0 dB in the operational region; max abs <= 6 dB anywhere |
| A2 | VOR band 108.00 to 117.95 MHz via 20 log10(f/113) | error added by the frequency correction (vs reference at f): RMS <= 0.3 dB, P99 abs <= 1.0 dB at both band edges |
| A3a | Domain edges (d near 0 and 500 km, h2 near 1.5 m and 20 km) | A1 thresholds hold in each edge slice |
| A3b | Station antenna height h1 fixed at 5 m | if the real h1 is anywhere in 3 to 10 m, the error from using h1 = 5 m is <= 3 dB at P95 in the operational region; otherwise the table needs an h1 axis (fail for a fixed-h1 table) |
| A3c | Aircraft below the station (h2 < h1 or negative height above station) | behavior is defined and documented: either correct by reciprocity or an explicit status |
| A4 | Out of range | every query outside the declared domain (d < 0, d > d_max, h2 > 20 km, f outside the band, NaN or Inf input) returns an explicit status and no silently clamped number. Pass/fail on a vector suite, applied to #71's lookup as written and to the candidate |
| A5 | Numerical stability | no NaN/Inf on 10^6 in-domain queries plus all edges; on node pairs where the reference is monotone beyond the radio horizon (loss non-decreasing in d at fixed h2, non-increasing in h2 at fixed d), the table has no reversal larger than 0.1 dB |
| A6 | Footprint | VOR table <= 64 KB raw and <= 32 KB gzip |
| A7 | Speed (Node 26, JIT warm, as a proxy for a browser; not a browser measurement) | <= 1,000 ns per lookup including bounds checks |
| A8 | Resolution trade-off | report only: error and bytes for coarser and finer grids; the smallest grid meeting A1 is named |
| A9 | DME band 962 to 1213 MHz | report only, with a pass/fail statement: does the 113 MHz table with 20 log10(f/113) meet A1 there? If not, size of a separate DME table that does |

The LUT is "qualified as an L1 candidate" only if A1, A2, A3a, A3c, A4 (for the candidate), A5, A6 and A7 pass.
A3b failing does not disqualify it but must be carried as a stated limitation or fixed with an h1 axis.

## B. Layered comparison (configurations 1 to 6)

Evidence and splits: #71's `data/evidence.json` and its seeded whole-station 5 folds and WEST / NORTHEAST region
hold-outs, so numbers are comparable. Restrictions of every test station are removed from the inputs of every
configuration (held-out restrictions), so a restriction can only be predicted, never reproduced. Airway, MRA
and MOCA assurances of test stations stay as inputs where a configuration uses constraints, except in a
separate segment hold-out.

Evidence is scored by class, never pooled across classes: published unusable (restrictions), published
specific assurance (airway MEA, MRA, MOCA within 22 nm), published generic assurance (SSV, VOR MON), inferred
coverage (#71's companion points), and uncertain (soft negatives, MEA/GNSS-MEA intervals, non-default MAA).

| # | Criterion | Pass if |
|---|---|---|
| B1 | Compliance with input constraints (an implementation test, not prediction) | 0 points where a configuration that takes constraints reports usable guidance inside an input restriction, after L4 smoothing and hysteresis included |
| B2 | Configuration 5 meaningfully improves on 4 | on held-out restriction negatives, false reception lower by >= 0.10 absolute with a station-bootstrap 95 % interval excluding 0, while false loss on published specific assurance rises by <= 0.02; and every assumption it needs is either cited or listed as unsupported |
| B3 | No silent blending | L4 never outputs a bearing that mixes two stations; a co-channel case either tracks one station or flags |
| B4 | Published restriction beats smoothing | the L4 guidance flag is invalid from the first update inside an input restriction, whatever the signal history |

"Unknown" is a legitimate output and is reported as uncertain coverage, never counted as usable or unusable.
False reception and false loss are always reported separately.

## C. Interpretation of published restrictions

An interpretation change is "material" if it changes the classification of more than 5 % of restriction
evidence points or more than 5 % of airway points' governing facility.
