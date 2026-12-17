# Blind self-test of the semantic oracles

24 seeded defects (`semantic-blind.json`), designed by an independent agent that could not read the oracles, the semantic case modules or their catalog, across the 11 defect classes of the owner's directive (displayed value, units, missing field, color, geometry, visibility, swapped sources, rounding, stale data, failure behavior, active or selected state), in the NRST, WPT and AUX pages, the PFD and the radio boxes. Each defect is an edit to the production code in a disposable copy, built and run through the semantic gate (`verification/defects/run.mjs --gates semantic`).

## Initial blind result: 19 of 24

Run against the frozen oracle commit `cd0db36` (the designer's worktree, the FPL page removed there because it had no cases yet). The run was interrupted after SB08 by an application restart and resumed in the same worktree at the same commit with `--only SB09..SB24`; both parts began with a clean baseline. An earlier first attempt was invalid (its baseline failed on the empty FPL page) and is not counted.

| Class | Defects | Detected |
| --- | --- | --- |
| Incorrect displayed value | SB01, SB02, SB03 | 2 (SB03 missed) |
| Units or unit conversion | SB04, SB05 | 2 |
| Missing field | SB06, SB07 | 2 |
| Incorrect color | SB08, SB09 | 1 (SB09 missed) |
| Incorrect geometry | SB10, SB11 | 2 |
| Incorrect visibility | SB12, SB13 | 1 (SB13 missed) |
| Swapped data sources | SB14, SB15 | 2 |
| Incorrect rounding | SB16, SB17 | 2 |
| Stale information | SB18, SB19 | 2 |
| Incorrect failure behavior | SB20, SB21 | 1 (SB21 missed) |
| Incorrect active or selected state | SB22, SB23, SB24 | 2 (SB23 missed) |

No false positives (the baselines were clean) and no detection for a wrong reason.

## The misses

All five were gaps in what the contracts expect, not in the extraction:

| Defect | What it did | Why it passed | Corrective change |
| --- | --- | --- | --- |
| SB03 | Classic TMR/REF timer reads DN while counting up | The TMR contract read only the speed references | TMR-DIR: the timer direction field reads UP by default (Nav III Figure 2-5) and follows the knob |
| SB09 | NXi tuned and untuned standby colors reversed | The NXi standby color was left unchecked (README's statement only) | RAD-STBY-NXI from the NXi guide pp.96, 101: tuned standby white, the other gray (this also found SEM-R2: the NXi NAV box draws both white) |
| SB13 | Classic runway arrow shown on the last runway | Arrows were not read | NRST-RWY-ARROW: an arrow on each side with more runways, none at either end (also found SEM-F10: the NXi always draws both) |
| SB21 | NXi TAS still shown with the airspeed failed | FAIL-ASI checked the tape only | FAIL-ASI-TAS: no true airspeed with the airspeed failed |
| SB23 | PFD Nearest window cursor on the wrong row once scrolled | The window had no cursor walk | PNRST-CURSOR: one push and seven clicks, one highlight in a shown row, moving down at most one airport a click |

## Regression after the changes: 24 of 24

The same catalog, now with `expect` lists and each defect's first result in `blind_initial`, run against the corrected oracles (commit `3fc55d2`): 24 of 24 detected as intended, clean baseline. The catalog stays as regression evidence; the initial 19 of 24 remains the blind result.
