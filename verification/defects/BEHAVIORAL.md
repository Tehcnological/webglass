# Behavioral seeded defects

Workstream B, part 2: an independent catalog of 44 behavioral defects ([behavioral.json](behavioral.json), B01 to B44), each a plausible developer mistake with a user-visible consequence. The catalog was designed from `src/` and the test names, without reading or running the tests' assertions, and committed (b9e9474) with its `expect` predictions before any run. No defect was edited after the run, and none failed to apply. The T series in [catalog.json](catalog.json) (verification tampering) is a different class and is not repeated here.

## How it was run

```sh
node verification/defects/run.mjs --catalog verification/defects/behavioral.json --gates unit,base,integrity --report verification/reports/behavioral.json
node verification/defects/run.mjs --catalog verification/defects/behavioral.json --only <20 ids> --gates unit,base,integrity,browser --report verification/reports/behavioral-browser.json
```

All 44 went through unit, base and integrity. The 20 that are visual, lifecycle, or were still undetected after the first run also went through the Chromium browser checks (B02, B03, B05, B07, B08, B09, B11, B12, B14, B18, B31, B32, B33, B35, B36, B37, B38, B40, B41, B44). Every run started from a clean baseline. The JSON reports are written to `verification/reports/`, which is gitignored; the numbers below are copied from them. Windows 11, Node 26.15.0, Playwright Chromium.

"Detected as intended" means a failure string contained one of the defect's predicted `expect` substrings. "Another reason" means some gate failed, but not on a predicted test.

## Results

| | Count |
|---|---|
| Detected as intended | **29** (25 by unit and base, 4 more by the browser) |
| Detected for another reason | **1** (B19) |
| Undetected | **14** (B05, B07, B08, B09, B11, B12, B14, B18, B31, B32, B33, B38, B41, B44) |

Integrity never fired, as expected: these defects change only `src/`. When unit failed, base failed too, on the same tests.

## Per defect

I: detected as intended. O: another reason. U: undetected. "Caught by" names the first matching failure.

| ID | Class | Consequence | Prediction | Result | Caught by |
|---|---|---|---|---|---|
| B01 | rounding | VSI readout truncates to 50 fpm (1025 reads 1000) | vsi tests | I | unit: vsi :: a half-step rounds away from zero ... |
| B02 | rounding | Classic altimeter hundreds round: 1060 ft reads 11 hundred | browser Classic tapes / ADC | I | browser: Classic tapes: six-second trends, limits, rolling ink and negative altitude |
| B03 | rounding | COM standby shows 2 decimals: 132.475 reads 132.47/132.48 | browser Classic radios | I | browser: Classic radios: tuning and transmit selection ... |
| B04 | nm against km | All great-circle distances in km (x1.852) | radio, navigation, longitude, browser cockpit | I | unit: longitude :: great-circle distance stays finite ...; also diversion, aux-pages, fpl-tool-window |
| B05 | feet against meters | Classic METERS readout divides by 0.3048 (5000 ft reads 16404M) | browser Classic tapes, "meters" | U | none |
| B06 | magnetic against true | DTK and GPS course left true | navigation, trip-planning | I | unit: navigation :: GPS, OBS and a radio use the same selected course ... |
| B07 | degrees against radians | Track vector's longitude scale uses cos(lat) of degrees as radians | map-setup track vector | U | none |
| B08 | heading wrap 0/360 | HDG knob left from 000 gives bug -1 instead of 359 | bezel heading, course, baro, altitude | U | none |
| B09 | heading wrap 180 | AFCS angle wrap uses JS remainder: HDG across north turns the long way | afcs HDG, BC | U | none |
| B10 | heading wrap 0/360 | North reads 000 instead of 360 | deg3 | I | unit: deg3 :: north reads 360, never 000 |
| B11 | sign: roll | Classic horizon rotates with the bank | browser Classic | U | none |
| B12 | sign: CDI | Classic CDI bar deflects to the wrong side | browser Classic HSI | U | none |
| B13 | sign: glideslope | NXi glideslope diamond on the wrong side | nxi-pfd-failures vertical deviation | I | unit: nxi-pfd-failures :: vertical deviation ... |
| B14 | sign: VSI | VSI pointer moves down in a climb | vsi pointer test | U | none |
| B15 | sign: variation | NAV bearings add east variation instead of subtracting | radio nearest VOR | I | unit: radio :: NAV radios find the nearest VOR ... with magnetic bearing |
| B16 | nav source | Classic CDI cycles GPS and NAV1 only | pfd-controller CDI cycles | I | unit: pfd-controller :: softkeys: CDI cycles and reports ... |
| B17 | nav source | BRG1 starts on NAV2, BRG2 on NAV1 | radio BRG cycle, nxi-profile Bearing keys | I | unit: nxi-profile :: Bearing keys ...; radio :: BRG1 cycles ... |
| B18 | NAV1 against NAV2 | A bearing pointer on NAV2 follows NAV1's frequency and failure | radio bearing windows, nxi-pfd-failures bearings | U | none |
| B19 | AFCS capture | Armed NAV/LOC/GPS captures under 2 dots instead of 1 | afcs NAV: captured inside one dot | O | unit: afcs :: HDG keeps an armed intercept ...; afcs :: APR on a localizer ... |
| B20 | AFCS reversion | CDI source switch no longer reverts NAV to ROL | afcs source switch tests | I | unit: afcs :: capture flashes end with their mode on source switch ...; NAV: switching the CDI source ... |
| B21 | XPDR mode | IDENT works in STBY | xpdr-ident STBY tests | I | unit: xpdr-ident :: IDENT does nothing in STBY or OFF ... |
| B22 | timer state | RESET? zeroes a stopped countdown instead of restoring it | pfd-controller TMR/REF countdown | I | unit: pfd-controller :: TMR/REF: a countdown stopped short of zero ... |
| B23 | stale state | Attitude loss during PFT keeps the stale deadline; PFT passes without attitude | afcs PFT | I | unit: afcs :: PFT cannot report a pass while attitude is unavailable |
| B24 | annunciation | ALTS reads ALT during capture | afcs altitude capture | I | unit: afcs :: altitude capture: ALTS near the selected altitude ... |
| B25 | annunciation | .x5 localizers (108.15) read as VOR | radio localizer, CDI label | I | unit: radio :: localizer frequencies |
| B26 | FPL: missed approach | Sequencing passes the MAP instead of SUSP | susp | I | unit: susp :: automatic sequencing never skips the MAP ... |
| B27 | FPL: direct-to | On-plan Direct-To no longer reports susp: false | susp direct-to | I | unit: susp :: loading an approach and a direct-to clear SUSP; also direct-to, fpl-tools, mfd-controller |
| B28 | FPL: holds | Hold racetrack on the wrong side | fpl-holds racetrack | I | unit: fpl-holds :: the racetrack ... |
| B29 | FPL: activeLeg | Sequencing continues in OBS mode | susp, fpl-holds | I | unit: susp :: automatic sequencing never skips the MAP ... |
| B30 | map orientation | TRACK UP turns to the heading | map-setup orientations | I | unit: map-setup :: the four orientations ... |
| B31 | map range | MFD RANGE knob reversed | mfd-controller, map-range | U | none |
| B32 | map declutter | Each declutter level drops a layer one level early | declutter, nxi-mfd-map, browser map | U | none |
| B33 | lost input: softkey | Classic STD BARO does nothing | pfd-controller softkeys | U | none |
| B34 | lost input: knob | CRS knob dropped | bezel | I | unit: bezel :: heading, course, baro, altitude; a fast spin turns HDG and CRS ... |
| B35 | failure: flags | Classic red-X failure flags never show | browser Classic HSI / ADC | I | browser: Classic ADC: invalid tapes stay blank ... |
| B36 | failure: not blanked | Classic rose keeps its labels with heading failed | attitude-heading-failure, browser Classic HSI | I | unit: attitude-heading-failure :: a heading failure hides ... (a source-text pin; the browser HSI check passed) |
| B37 | visual: misplaced | Classic GS diamond moves half as far | browser Classic glide | I | browser: Classic PFD: glide sources, dot calibration, loss and declutter |
| B38 | visual: missing | Classic marker beacon annunciator never shows | browser Classic, "marker" | U | none |
| B39 | timer expiry | Countdown reaches zero without TIMER EXPIRD | pfd-controller TMR/REF, "TIMER EXPIRD" | I | unit: alerts :: the countdown timer reaching zero posts TIMER EXPIRD ...; pfd-controller TMR/REF late tick |
| B40 | lifecycle: listeners | Bezel teardown leaves its listeners | bezel-input teardown, browser bezel | I | unit: bezel-input :: after teardown a retained display reports nothing; browser: Classic bezel ... teardown |
| B41 | lifecycle: timer | NXi PFD destroy leaves the 45 s softkey idle timer | "destroy", browser NXi PFD | U | none |
| B42 | lifecycle: timer | PfdController.destroy leaves the IDNT timer | pfd-controller removed PFD IDENT | I | unit: pfd-controller :: a second PFD can restart IDENT ...; nxi-behavior-isolation :: destroy() leaves no timer pending ... |
| B43 | coordinated | Classic and NXi CDI both cycle GPS, NAV2, NAV1 | pfd-controller CDI cycles | I | unit: pfd-controller :: softkeys: CDI cycles and reports ... |
| B44 | coordinated | Classic and NXi both show 29.92 IN as 760 HPA | "HPA", "baro" | U | none |

## Undetected: the gaps

| ID | Area | Gap |
|---|---|---|
| B05 | Classic PFD, unit conversion | No test reads the Classic METERS readout. The NXi meters tests feed `drawPfd` literal meter values, below the conversion. |
| B07 | Map, track vector | Both track vector tests use latitude 0, where cos(0 degrees) and cos(0 radians) are both 1. The assertion is exact, but the input cannot tell the units apart. |
| B08 | Bezel, heading wraparound | The HDG test turns right from 359 to 0 (`360 % 360` is still 0). Nothing turns left from 000. |
| B09 | AFCS, heading wraparound | The HDG tests never put the bug across north from the heading, so no difference falls below -180. |
| B11 | Classic PFD, attitude | No check measures which way the horizon rotates. The browser cases cover failures and declutter, not roll sense. |
| B12 | Classic PFD, HSI | The browser HSI case checks failure and signal-loss indications. It never asserts which side the bar deflects to. |
| B14 | VSI | The pointer test asserts only relations that survive a sign flip (0 at 0, `p(2000) = -2 * p(-1000)`, clamping). Nothing says up is negative. The direction is asserted nowhere. |
| B18 | Nav source, NAV2 | The `bearingInfo` tests use NAV1 only. The NXi bearing test never gives NAV2 a frequency or failure that differs from NAV1's in a way it checks. |
| B31 | MFD map range | `stepRange` is tested directly. No test sends RANGE to the MFD controller, so the knob's direction is untested. |
| B32 | Map declutter | Declutter tests check the softkey and menu labels (DCLTR-1, "Declutter (Current ...)"), not which layers `symbolPoints` keeps at each level. |
| B33 | Classic PFD softkeys | Softkey tests compare label rows. None presses STD BARO or checks `baro` afterwards. A dropped action with the label intact passes. |
| B38 | Classic PFD, marker beacon | No test sets `marker` or looks at OMI. |
| B41 | NXi PFD lifecycle | "destroy() leaves no timer pending on either profile" destroys without any input first, and the idle timer is armed only by input. A display destroyed after a keypress is never checked. |
| B44 | Both PFDs, baro units | No test reads the HPA value on either profile. Since Classic and NXi agree, a profile comparison would not catch it either. That was the point of this defect. |

## Detected for another reason

**B19** (capture under 2 dots instead of 1). The predicted test, "NAV: captured inside one dot, armed beyond it", arms at exactly 2 dots and captures at 0.9. So it never probes the band between 1 and 2 dots, and it passed. The defect was caught by two other AFCS tests that arm at 1 to 2 dots and expect the mode to stay armed: "HDG keeps an armed intercept ..." and "APR on a localizer: LOC with GS armed ...". That is the right behavior caught by tests I did not predict, not a spurious failure. The prediction was too narrow, and it stays as recorded.

## Notes on how things were caught

- **B36 was caught by a source-text pin, not by behavior.** `attitude-heading-failure.test.mjs` regex-matches a line of `src/glass-pfd.ts`. The browser HSI case, which renders the failure, passed with the labels still showing. A refactor that keeps the behavior would fail that pin, and a semantically equal bug written differently would pass. B39 also tripped a source regex (`alerts.test.mjs`, `/redraw = u\.timerExpired = true/`), but a behavioral TMR/REF test caught it too.
- **The coordinated defects split.** B43 (CDI order in both profiles) was caught because a test asserts the absolute order on one profile. B44 (hPa in both) was not, because nothing asserts the value on either. Consistency checks alone would miss both.
- **The browser layer earns its place.** It was the only detection for B02, B03, B35 and B37.

## Weakest areas

1. **Classic PFD rendering sense and conversions**: roll (B11), CDI side (B12), VSI direction (B14), marker (B38), METERS (B05). The browser cases check presence and failure states, not direction or value.
2. **Heading wraparound outside the display formatter**: knob (B08) and AFCS (B09). `deg3` is well covered (B10). The arithmetic that feeds it is not.
3. **Map controls**: range knob direction (B31), declutter layers (B32), track vector geometry (B07).
4. **Second-receiver paths**: NAV2 bearings (B18). Tests exercise NAV1 almost exclusively.
5. **Softkey actions behind labels**: B33. Label rows are asserted, not what each key does.
6. **Lifecycle after input**: B41.

Areas with strong detection: the AFCS mode logic (B20, B23, B24, and B19 in effect), flight plan sequencing, SUSP and holds (B26 to B29), the transponder (B21), the timer (B22, B39), and the shared radio and navigation helpers (B04, B06, B15, B16, B17, B25).
