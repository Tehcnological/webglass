# Findings: attitude and VSI oracle

Chromium (Playwright 1.66.0), committed build at the branch base (`verification/w0-baseline`), 2026-12-15. 21 of 32 rows pass: Classic 11 of 16, NXi 10 of 16. The oracle was not changed to match any result. Each failure is a candidate defect (the display departs from a source that clearly applies) or a specification disagreement (sources disagree with each other or with the root README, so the owner must adjudicate).

| # | Profile | Kind | Source | Expected | Observed |
| --- | --- | --- | --- | --- | --- |
| F1 | NXi | candidate defect | NXi p.48: "numeric labels are shown for every 10 deg, up to 90 deg" | no pitch labels past 90 | label 100 from +80 pitch and 110 at +90; -100 at -85 and -90; each with its mark |
| F2 | NXi | candidate defect | NXi p.48: minors at intervening 5 deg to 25 below and 45 above; every 2.5 deg only between -20 and +20 | one minor in each of -30..-20, 20..30, 30..40, 40..50; none beyond | three minors (every 2.5 deg) in every 10 deg interval out to plus or minus 110 |
| F3 | both | specification disagreement | IFH 7-56: decluttered items reappear below 25 deg nose up, above 15 deg nose down, below 60 deg bank | after 35 deg, 27 deg is still decluttered; after -25, -17 still; after 70 bank, 62 still | all three restored at once (the root README: "Everything returns as the attitude recovers"; Garmin guides give only the removal thresholds) |
| F4 | both | specification disagreement | IFH 7-55: sky and land both retained at all times; the horizon line starts moving at about 47 deg up and 27 deg down | some ground in view at +90 pitch, some sky at -90 | +90: sky fills the view (768 units), no ground; -90: ground fills it, no sky. IFH only; no Garmin guide says this |
| F5 | Classic | candidate defect | IFH 7-56: on AHRS failure "the one key instrument that is no longer present is the slip/skid indicator"; Nav III Fig. 1-13 shows the zero index and pointer with no bar | no slip/skid bar with `failed.attitude`, or non-finite pitch or roll | the bar stays under the roll pointer in all four failure vectors (NXi removes it) |
| F6 | both | candidate defect, documented | Nav III p.55, NXi p.51: "Digits appear in the pointer when the climb or descent rate is greater than 100 fpm" | no digits at exactly 100 and -100 fpm | "100" and "-100". The root README documents "shows from 100 fpm", so README and guide disagree at the boundary. 99 and 50 show none; 101 and up show digits, as specified |
| F7 | NXi | specification disagreement | NXi Cessna guide 190-02177-00 Table 1-1 (p.12): red X over the VSI | red X | the X is amber (stroke yellow); pointer and digits are correctly gone. The DA40NG guide 190-02257-00 Table 1-1, which the root README cites for NXi failures, shows amber. The two NXi guides differ; this oracle follows the Cessna one |
| F8 | Classic | documented omission | Nav III p.448: the Vertical Speed Reference is shown above the VSI with a bug on the indicator | "700" above the VSI and a bug at 700 fpm for a 740 fpm entry (and -1300 for -1260) | neither. The root README lists "the VS reference box and bug above the vertical speed tape" under Not ported |

Consequence, not a separate finding: NXi "pitch reading" fails only at 45 deg, because F2's extra marks leave no single 45 deg mark between the 40 and 50 labels. All its other readings, including -90 and 90, pass.

## Incidental observation (not an oracle check)

`Afcs.update(state, now)` throws `TypeError: Cannot read properties of undefined (reading 'attitude')` when `state` has no `failed` field. The root README passes "the PFD's state" and does not say `failed` is required. The VS mode check passes `failed: {}` to get past it.

## Not findings

- The NXi pitch scale is not linear: spacing grows away from the horizon (about 6.7 units per degree near 0, 7.0 at 20). No source specifies spacing, and the checks do not depend on it.
- Passed on both profiles: pitch reading at the symbol (Classic all 16 vectors, NXi 17 of 18), horizon rotation sense and center including 180 deg and wraparound (350, -350, 370, 720), roll scale ticks and zero, fixed pointer with the scale turning, slip bar centered under the pointer, removal thresholds at +30, -20 and 65 (with wraparound 294, 296, 425.5), no declutter without valid attitude, chevron start and direction, VSI scale and pointer positions, pegging past 2000 fpm, readout values and signs, NXi VS reference and bug.

## Resolution (2026-12-15, branch fix/oracle-findings)

The oracle was not changed. The library was, and the Chromium oracle page went from 21 to 29 of 32:

| # | Status |
|---|---|
| F1, F2 | Fixed: NXi ladder marks and labels per NXi p.48. The NXi 45° pitch reading now passes too. |
| F3 | Fixed: recovery hysteresis per IFH 7-56. The Garmin guides are silent, and the IFH (FAA, describing PFD declutter) is the authority used. |
| F5 | Fixed: the Classic slip/skid bar hides with an attitude failure. |
| F6 | Fixed: digits only above 100 fpm (owner decision). The guides' illustrated "100" is consistent with rounding 101 to 124 fpm. |
| F7 | Fixed: NXi VSI failure X red (owner decision). |
| F4 | Fixed: the sky, ground and horizon line stop at their 47° up and 27° down positions (IFH 7-55) while the ladder keeps moving. Classic counter-shifts SkyAndGround and HorizonLine inside the Horizon group; NXi clamps the horizon y. The angles come from the IFH text; the exact stop position is a WebGlass reading of it, since no Garmin guide states one. |
| F8 | Fixed: the Classic VS reference box above the VSI and its bug (Nav III p.448). |

All 32 oracle rows pass in Chromium after F4 (2026-12-15).
