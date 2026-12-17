# Attitude and VSI oracle

Independent evidence for the attitude indicator and the vertical speed indicator, on both profiles. W0-ASSESSMENT.md found none for either. Every expected value here comes from a Garmin Pilot's Guide or FAA handbook page listed in [../../sources.json](../../sources.json). None comes from running this library or reading its code.

| File | What it is |
| --- | --- |
| `oracle.mjs` | Expected values, relationships and tolerances (pure data and functions), and `SPEC`: each behavior with its source pages, the checks covering it, and any limit or disagreement |
| `../../vectors/attitude-vsi.json` | Inputs and expected outputs: boundaries, sign conventions, wraparound, non-finite input, failure states |
| `../../../test/browser/oracle-attitude-vsi.mjs` | Browser checks of the rendered displays against the oracle (one case per behavior, per profile) |
| `../../../test/browser/oracle.html` | Their runner page |
| `FINDINGS.md` | Checks that fail: candidate defects and specification disagreements |
| `../../checks/oracle-independence.test.mjs` | Fails if anything under `verification/oracles/` or `verification/vectors/` names the library's source, build output or Vue components; also checks the vectors against the oracle |

Run, after `npm ci` (the build is committed):

```sh
npx playwright install chromium
node scripts/browser-check.mjs --browser=chromium --page=oracle.html
```

The script fails closed: every FAIL row, page error or console error fails the run, and the row count must equal the number of cases the page declares. CI does not run this page yet. Adding it to `ci.yml` (and the case file to `test_files` in `policy.json`) is an owner decision, since both are protected and it fails today (see FINDINGS.md).

## How the checks observe the displays

Black box: only the public API in the root README (`GlassPfd`, `NxiPfd`, `set()`, `failed`, `Afcs` for VS mode) and the rendered SVG. Positions are taken with `getBBox`, `getTotalLength`/`getPointAtLength` and `getScreenCTM`, in the root SVG's user units, never `getBoundingClientRect`. Elements are found by what a pilot sees, not by id:

- Aircraft symbol: the wide yellow shapes; its reference is their meeting point at the top (IFH 6-20: the point of the chevron is the nose).
- Pitch scale: numeric labels that come in level, symmetric left and right pairs; each labels the major mark between them. Labels are unsigned, so the sign comes from the scale's shape (magnitudes fall toward the horizon and rise past it). Minor marks between two adjacent majors get their nominal angles by order, so nothing assumes the scale is linear.
- Roll scale: short white radial strokes; their common center is fitted. Zero index, pointer and slip bar are the small white shapes near the top, told apart by shape (apex down, apex up, bar).
- VSI: the column of labels 2, 1, 1, 2; its ticks; the pointer is the closed shape whose tip touches the scale; the readout is the text inside the pointer.
- Declutter: visibility of OAT and the barometric setting, two items on the guides' removal list.
- Failure: red strokes slanting both ways (an X) over the instrument.

While writing the locators I inspected the rendered DOM in a browser to learn its structure. The checks use no ids or data attributes. Reading the last lines of `test/browser/verify.mjs` for the harness conventions showed the end of one NXi case; nothing from it is used.

## Behaviors specified

Attitude, 12 items (both profiles; profile values where the guides differ):

| Spec item | Sources | Checked |
| --- | --- | --- |
| ATT-PITCH-SCALE: majors every 10 deg to 80 (Classic) or 90 (NXi); 5 deg minors from -25 to +45; 2.5 deg minors within plus or minus 20; nothing else | Nav III p.52; NXi p.48 | yes |
| ATT-PITCH-READ: the scale value at the symbol equals pitch; positive pitch moves the horizon below the symbol | Nav III p.52; IFH 6-20; PHAK 8-18 | yes |
| ATT-ROLL-SENSE: right bank turns horizon and scale counterclockwise about the symbol; bank read the short way round | PHAK 8-18; Nav III Fig. 2-7; IFH Fig. 6-32 | yes |
| ATT-ROLL-SCALE: ticks at 10, 20, 30, 45, 60 each side, majors 30 and 60; zero an inverted white triangle | Nav III p.52; NXi p.48; IFH 6-20 | yes |
| ATT-ROLL-POINTER: pointer fixed at the top, scale and zero turn with the horizon | Nav III Figs. 2-6, 2-7; IFH Fig. 6-32 | yes |
| ATT-SLIP: bar beneath the pointer, moves with it; laterally like the ball | Nav III p.52; NXi p.48; IFH 6-24; PHAK 8-18 | partly |
| ATT-DECLUTTER: past +30 or -20 pitch or 65 bank, listed items removed | Nav III p.79; NXi p.70 | yes |
| ATT-DECLUTTER-RESTORE: items reappear below 25 up, above 15 down, below 60 bank | IFH 7-56 | yes |
| ATT-CHEVRONS: red, pointing to the horizon, from 50 up and 30 down | Nav III p.79 Fig. 2-41; NXi p.70; IFH 7-56 | yes |
| ATT-ROLL-EXTENSION: white line continues the roll index past 60 deg | IFH 7-56 Fig. 7-71 | no |
| ATT-SKY-GROUND: some sky and some ground always visible | IFH 7-55 | yes |
| ATT-FAIL: red X; no sky, pitch scale or slip bar; roll scale and symbol stay, level; no declutter; Classic reads ATTITUDE FAIL | Nav III Fig. 1-13; NXi Table 1-1; IFH 7-56, Fig. 7-73 | yes |

VSI, 5 items (identical text in both guides, Nav III p.55, NXi p.51):

| Spec item | Sources | Checked |
| --- | --- | --- |
| VSI-SCALE: labels 1000 and 2000 fpm each way (drawn 1 and 2), minor ticks every 500, climb up | Nav III p.55, Fig. 2-11; NXi p.51; IFH Fig. 6-31 | yes |
| VSI-POINTER: indicates the rate; past 2000 fpm it stays at the edge | Nav III p.55; NXi p.51 | yes |
| VSI-READOUT: digits only above 100 fpm, also past 2000; minus sign descending | Nav III p.55; NXi p.51; IFH Fig. 6-31 | yes |
| VSI-FAIL: red X, no pointer, no digits | Nav III Fig. 1-13; NXi Table 1-1; IFH Fig. 7-74 | yes |
| VSI-BUG: in VS mode the reference (rate to the nearest 100 fpm) above the VSI, a bug at it | Nav III p.448; NXi p.348 Fig. 7-8 | yes |

## Check classification

All 16 cases run once per profile (32 rows). Class per verification/README.md.

| Case | Class | Sources |
| --- | --- | --- |
| pitch reading at the aircraft symbol equals pitch | independent | Nav III p.52; NXi p.48; IFH 6-20 (0.5 deg tolerance); PHAK 8-18 |
| pitch scale marks: majors every 10 deg to the label limit, minors per the guide, nothing else | independent | Nav III p.52; NXi p.48 |
| bank rotates the horizon counterclockwise for right bank, about the symbol, the short way round | independent | PHAK 8-18; Nav III Fig. 2-7; IFH Fig. 6-32 |
| roll scale ticks at 10, 20, 30, 45 and 60 each side, majors longer, zero an inverted triangle | independent | Nav III p.52; NXi p.48; IFH 6-20 |
| roll pointer stays at the top, the scale and its zero turn with the horizon, slip bar under the pointer | independent | Nav III p.52, Figs. 2-6, 2-7; IFH Fig. 6-32 |
| unusual attitude declutter at +30, -20 and 65 deg bank | independent | Nav III p.79; NXi p.70 |
| declutter restores below 25 up, above 15 down, below 60 bank (IFH) | independent | IFH 7-56 |
| no declutter without valid attitude | independent (input mapping: requirement) | IFH 7-56 |
| red chevrons start at 50 deg up and 30 deg down and point to the horizon | independent | Nav III p.79 Fig. 2-41; NXi p.70; IFH 7-56 |
| some sky and some ground stay visible at extreme pitch (IFH) | independent | IFH 7-55 |
| attitude failure: red X, no sky, no pitch scale, no slip bar, level roll scale | independent (input mapping: requirement) | Nav III Fig. 1-13; NXi Table 1-1; IFH 7-56, Fig. 7-73 |
| VSI scale 1 and 2 thousand fpm with 500 fpm ticks; pointer indicates the rate, climb up | independent | Nav III p.55; NXi p.51; IFH Fig. 6-31 |
| VSI pointer stays at the edge of the tape beyond 2000 fpm | independent | Nav III p.55; NXi p.51 |
| VSI digits only above 100 fpm, the rate with its sign | independent (non-finite row: requirement mapping) | Nav III p.55; NXi p.51; IFH Fig. 6-31 |
| VSI failure: red X, no pointer, no digits | independent (input mapping: requirement) | Nav III Fig. 1-13; NXi Table 1-1; IFH Fig. 7-74 |
| VS mode: reference to the nearest 100 fpm above the VSI and a bug at it | independent | Nav III p.448; NXi p.348 |

## What could not be made independent, or was not specified

- Non-finite input. That NaN or Infinity in `pitch`, `roll` or `vsi` counts as failed data is the root README's rule, not a guide's. The presentation then expected (red X and the rest) is independent; the mapping is requirement-class.
- Slip/skid lateral displacement. The guides specify it (one bar width per ball width on Nav III; inside in a slip, outside in a skid), but the root README documents no slip input, so it is not checked. Only "beneath the pointer, moving with it" is.
- Roll index continuation past 60 deg (IFH Fig. 7-71): specified, not checked; no black-box way to tell it from the scale's own end.
- VSI readout rounding: no source gives one. The readout value is checked only for rates in whole hundreds, which any rounding to 10, 25, 50 or 100 fpm leaves unchanged. (IFH Figures 6-30 and 6-31 show readouts such as -375 and -250; they illustrate, they do not specify.)
- Pitch scale spacing: not specified. The NXi's scale is not linear (spacing grows away from the horizon); the checks do not depend on spacing.
- Chevron visibility thresholds (IFH 7-56: nose-high chevrons appear near 30 deg, nose-low past 15 deg): only position and direction are checked, since visibility depends on the ladder window, which no source fixes.
- Tolerances: pitch 0.5 deg is IFH 6-20's reading precision. The roll (1 deg), VSI (50 fpm), chevron start (1 deg) and half-unit tolerances are this oracle's choices, stated in `TOL`.
- Text of the NXi attitude failure: Table 1-1 shows no words, so nothing is specified for it.
