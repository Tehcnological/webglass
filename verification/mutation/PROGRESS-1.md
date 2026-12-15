# Mutation survivors, round 1

Branch `verification/mutation-survivors-1`, from `verification/mutation` at `8e300cc`. Tests only: nothing in `src/`,
`dist/`, `vue/`, the existing tests, `scope.json` or the thresholds changed. 14 new files, `test/mutation-*.test.mjs`,
121 tests. Targets (95% critical, 90% overall) are still far off.

## Scores

| | Raw | Critical | Standard | Overall |
|---|---|---|---|---|
| Before ([BASELINE.md](BASELINE.md)) | 40.07% | 40.51% (11693/28864) | 1.50% (5/333) | 40.07% (11698/29197) |
| After | 42.23% | 42.70% (12324/28864) | 1.50% (5/333) | 42.23% (12329/29197) |

Raw is overall, as BASELINE.md scores it (no equivalents excluded). Generator (`scripts/build-svg.mjs`) not rerun: no
generator tests were added.

How it was measured:

- Before is the committed full baseline (`reports/baseline-summary.json`). `src/` is unchanged since, so it is the same
  code. A local full incremental rerun to regenerate the incremental file was started at 15 workers and crashed at 35%
  with `spawn UNKNOWN` (a worker exited 0xC0000409) while the machine had 1.2 GB of 32 GB free, other sessions running.
  It wrote no report or incremental file.
- After is a non-incremental run over the 20 modules the new tests aim at (11,227 mutants, `--concurrency 6`, 39 min 48 s,
  `MUTATION_MUTATE_FILE` with the 20 paths), merged with the baseline counts for the other 66 files. That is a lower
  bound: the new tests load other modules too, and any mutant they kill there is not counted.
- Timeouts in the 20 modules rose from 82 to 117 (35 more, 28 of them in `pfd-controller.ts`). They count as detected,
  as StrykerJS counts them, but some may come from load rather than from the new tests. Without those 35, critical is
  42.58%. Killed alone went from 6867 to 7463 (+596) in the 20 modules.
- Three tests were added after the run (GS crossing capture with the FAF not active, NAV1 CRS centering with NAV2 on
  the CDI, `courseReadout` ETE) to kill survivors it showed (`afcs.ts` 567:11, `radio.ts` 76:7, `navigation.ts` 36:36).
  Each was checked by applying the mutant to `dist/` by hand and running the file. They are not in the numbers above.

## Before and after by bucket and module

Only modules whose detected count changed. Every other module keeps its baseline numbers.

| Bucket | Before | After | Survived before | Survived after | No coverage before | No coverage after |
|---|---|---|---|---|---|---|
| critical | 40.51% (11693/28864) | 42.70% (12324/28864) | 8318 | 7843 | 8853 | 8697 |
| standard | 1.50% (5/333) | 1.50% (5/333) | 11 | 11 | 317 | 317 |
| overall | 40.07% (11698/29197) | 42.23% (12329/29197) | 8329 | 7854 | 9170 | 9014 |

| Module | Before | After | Detected +/- | Survived before | Survived after | Timeout before | Timeout after |
|---|---|---|---|---|---|---|---|
| src/afcs.ts | 74.88% | 84.43% | +141 | 342 | 210 | 0 | 0 |
| src/nxi/pfd-draw.ts | 26.21% | 34.25% | +129 | 977 | 889 | 20 | 28 |
| src/pfd-controller.ts | 68.65% | 73.88% | +78 | 310 | 246 | 42 | 70 |
| src/nxi/kit.ts | 18.79% | 26.13% | +73 | 589 | 579 | 0 | 0 |
| src/eis.ts | 42.21% | 55.71% | +39 | 105 | 80 | 0 | 0 |
| src/nav.ts | 84.02% | 87.04% | +39 | 172 | 133 | 16 | 15 |
| src/scheduler.ts | 75.57% | 94.66% | +25 | 31 | 7 | 0 | 0 |
| src/ui-model.ts | 75.00% | 93.94% | +25 | 28 | 8 | 0 | 0 |
| src/radio.ts | 87.29% | 96.19% | +21 | 26 | 9 | 0 | 0 |
| src/trip-planning.ts | 73.86% | 85.62% | +18 | 37 | 19 | 1 | 1 |
| src/gps-cdi.ts | 81.88% | 90.58% | +12 | 21 | 13 | 0 | 0 |
| src/lean.ts | 81.67% | 95.00% | +8 | 11 | 3 | 0 | 0 |
| src/map.ts | 53.43% | 54.36% | +6 | 127 | 121 | 2 | 2 |
| src/procedures.ts | 70.21% | 71.16% | +5 | 112 | 108 | 0 | 0 |
| src/navdata.ts | 78.49% | 78.85% | +3 | 171 | 168 | 1 | 1 |
| src/apr-info.ts | 67.80% | 68.47% | +2 | 73 | 71 | 0 | 0 |
| src/fpl-tools.ts | 79.43% | 79.69% | +2 | 124 | 122 | 0 | 0 |
| src/navigation.ts | 87.64% | 89.89% | +2 | 11 | 9 | 0 | 0 |
| src/vsi.ts | 89.47% | 100.00% | +2 | 2 | 0 | 0 | 0 |
| src/xpdr.ts | 98.21% | 100.00% | +1 | 1 | 0 | 0 | 0 |

## The 30 listed survivors

28 of 30 are killed (every mutant at those locations was checked in the after report). The other two are proposed as
equivalent, with a proof each:

- #6 `afcs.ts` 443:71 `-ROLL` to `+ROLL`: the reference written while CWS is held is never read (see below).
- #21 `gps-cdi.ts` 54:60 `phase < 4` to `phase <= 4`: phase 4's target is never read.

Survivors that remain at the same locations as other mutators: `afcs.ts` 566:21 (five, `s.gs !== null` and
`prev.gs != null` replacements: proposed equivalent), 208:9 (two, proposed equivalent), `gps-cdi.ts` 64:11 (operand
`phase === 5` to true: proposed equivalent), `navigation.ts` 24:42 (`>= 0`: proposed equivalent), `afcs.ts` 567:11 and
`radio.ts` 76:7 (killed by tests added after the run).

## Tests added, and their sources

| File | Tests | Modules | Sources |
|---|---|---|---|
| mutation-afcs.test.mjs | 34 | afcs.ts (survivors #1-#9) | GFC 700 sections of the Nav III Pilot's Guide as afcs.ts cites them (GS/GP capture, BC and LOC 105 degrees, CWS references, Roll Hold 6 degrees, limits, MAXSPD, pp.443, 455, 468, 483), Line Maintenance Manual p.2-81, README "Autopilot" (the bars point the right way; toyFly rates) |
| mutation-core.test.mjs | 17 | vsi, xpdr, radio, navigation, gps-cdi, nav (#15-#24, #28, #30) | PFDInstruments.svg VSI label positions, Nav III Pilot's Guide p.124 (VFR), p.61 (bearing window), pp.192, 455 (GPS APR), AIM 1-1-9 (localizer frequencies), AIM 1-1-17 / TSO-C146 (350 ft LPV floor), PHAK ch.16 (variation), README legReadout/courseReadout, gps-cdi.ts documented trainer behavior |
| mutation-plan.test.mjs | 5 | procedures, pfd-controller, fpl-tools, navdata (#25-#27, #29) | Pilot's Guide vectors to final, Nav III Fig. 2-11, Create ATK Offset Waypoint, 47 CFR 87.173 (VHF band) |
| mutation-nxi-pfd-draw.test.mjs | 20 | nxi/pfd-draw.ts (#10-#14) | NXi Pilot's Guide Figure 2-1 measurements recorded in pfd-draw.ts, pp.48, 61, 75, 105, IFH ch.5 and ch.7, AIM 1-1-9 (marker colors) |
| mutation-pfd-windows.test.mjs | 5 | pfd-controller.ts window keys | README MENU, Nav III Pilot's Guide pp.201, 214, 222 |
| mutation-nav.test.mjs | 6 | nav.ts plan helpers | README ATK offset 1 to 999 nm, Parallel Track 1 to 99 nm; plan name; arithmetic |
| mutation-nxi-kit.test.mjs | 4 | nxi/kit.ts | NXi Pilot's Guide heading format and traffic symbols; geometry |
| mutation-eis.test.mjs | 3 | eis.ts drawEis | FG1000 EIS.nas pointer ranges and RPM arc |
| mutation-map.test.mjs | 6 | map.ts helpers | README MAP SETUP, PHAK ch.16, trainer range list, dead reckoning |
| mutation-trip.test.mjs | 4 | trip-planning.ts | AUX - TRIP PLANNING fields, PHAK ch.4 and ch.11, NOAA solar calculator values |
| mutation-scheduler.test.mjs | 6 | scheduler.ts | Pilot's Guide AUX - UTILITY scheduler |
| mutation-lean.test.mjs | 4 | lean.ts | 172S G1000 Pilot's Guide LEAN and SYSTEM pages |
| mutation-ui-model.test.mjs | 4 | ui-model.ts | FG1000 GroupElement/DataEntryElement, Pilot's Guide identifier entry; scrolling-list invariants |
| mutation-apr-info.test.mjs | 3 | apr-info.ts minimums | Pilot's Guide MINIMUMS as apr-info.ts documents it |

One expectation is labelled a regression pin: ALTS (not ALTV) when the VNV target equals the selected altitude
(`mutation-afcs.test.mjs`); the guide gives no rule for the tie. Before the run every listed survivor's mutant was also
applied to `dist/` by hand to confirm the new test fails on it.

## Notable survivors remaining, and why

- DOM-bound modules, unchanged: `glass-pfd.ts` (1895 no coverage), `mfd/fg1000/*` (2190), `nxi/pfd.ts` (646),
  `glass-mfd.ts` (357), `profiles/classic.ts` (293), `mfd/wpt.ts` (261), `nxi/mfd-draw.ts` (228), `vue/*` (326). No new
  node test drives them; see the feasibility note.
- `nxi/pfd-draw.ts` (889 survived) and `nxi/kit.ts` (579): mostly string literals and coordinates inside SVG markup.
  The new tests pin the directions and the Figure 2-1 scales; most of the rest has no source finer than the art itself,
  and asserting it would be a regression pin.
- `afcs.ts` (210): control-law gains and clamps (README: "simple proportional ones", no source for the numbers),
  Heading Select's turn-direction memory (`hdgErr`, lines 244-247), whose mutants mostly converge through the reset
  below 170 degrees, and flash and tone details.
- `pfd-controller.ts` (246), `nav.ts` (133), `navdata.ts` (168), `fpl-tools.ts` (122), `procedures.ts` (108): untouched
  beyond the listed survivors; next round.
- `gps-cdi.ts` 60:36 (`fafNm > 2` at exactly 2 nm on entering the approach phase): the module's doc says both "ramps from
  1.0 nm" and "restarts from where it is", which disagree when the approach phase starts at exactly 2 nm from a scale
  other than 1.0. Left untested; needs the owner's reading.
- `radio.ts` 34:33 and 36:11 (the 0.005 MHz tuning tolerance and the nearest-VOR tie): exact float boundaries with no
  source; not pinned.

## Candidate defects

None. No test written from a source failed on the current code, so `CANDIDATE-DEFECTS.md` was not created.

Two notes, not behavior defects:

- `ui-model.ts` `IdSpeller.typed` documents Backspace as `""`, but the code compares with the control character U+0008,
  which is what both controllers pass (`String.fromCharCode(8)` from the CHAR input). Behavior is consistent; the doc
  comment is wrong. A test that followed the doc failed and was rewritten to the controllers' contract.
- `apr-info.ts` `toggleBaro` returns `-0` for a field below sea level. It renders as `0FT`.

## Proposed equivalents

24 entries added to [proposed-equivalents.json](proposed-equivalents.json) (29 in all), each with its argument, none
counted: `afcs.ts` 443:71 and 443:9 (the CWS-held roll reference is never read), 208:9 twice (CWS during the preflight
test or attitude loss is undone by the next update before any output), 456:45 (wrap by 360, as the existing 97:35
entry), 566:21/566:38 five times (`crossed` is only used where `s.gs` must be finite); `gps-cdi.ts` 51:17, 54:60 twice,
60:48, 64:11; `navigation.ts` 24:42, 16:23, 16:38; `radio.ts` 55:29, 55:44, 56:53, 56:68, 78:10, 87:7. All but 456:45
(DOMAIN) are PROOF.

## Browser-in-mutation feasibility (not built)

Feasible for one module, at a real cost.

- Mechanism: a command-runner Stryker config for one DOM-bound module (say `src/glass-pfd.ts`, 2025 mutants), the
  existing `sandbox-build.mjs` as build command, and a command that starts `scripts/serve.mjs`, launches Chromium and runs
  the page checks. The instrumenter reads the active mutant from `globalThis.__stryker__.activeMutant`, falling back to
  `process.env.__STRYKER_ACTIVE_MUTANT__` only where `process` exists, so the page needs
  `page.addInitScript((id) => (globalThis.__stryker__ = { activeMutant: id }), process.env.__STRYKER_ACTIVE_MUTANT__)`.
  Each worker needs its own server port and browser.
- Cost: the command runner has no coverage analysis, so every mutant runs the whole browser suite. `node
  scripts/browser-check.mjs` takes 7.4 s here (Chromium, 23 checks). `glass-pfd.ts` alone is about 4.2 worker-hours,
  roughly 17 minutes at 15 workers; all DOM-bound no-coverage mutants (about 5,800) about 12 worker-hours, 50 minutes at
  15. Fifteen Chromium instances need several GB; this round's 15-worker node run already failed under memory pressure,
  so expect 6 to 8 workers and twice those times. Building it is about half a day.
- Value: the 23 browser checks are integration checks; they would kill crashes and structural mutants, not most drawing
  arithmetic. The gain depends on writing sourced browser assertions per instrument, as the node tests here do.
- Cheaper first step: `nxi/pfd.ts`, `nxi/mfd.ts` and `mfd/fg1000/*` build markup as strings and partly run on the
  existing node DOM stubs (`test/nxi-pfd-layers.test.mjs`), which keeps the tap runner's per-file coverage. Extending
  those stubs reaches more of them at node speed. `glass-pfd.ts` and `glass-mfd.ts` depend on SVG layout (bounding
  boxes, transforms of the FG1000 art), which stubs do not have: they are the Playwright candidates.

## Reproduce

```sh
git checkout verification/mutation-survivors-1 && npm ci
# the 20 modules, as measured here (about 40 min at 6 workers)
echo '["src/afcs.ts","src/vsi.ts","src/xpdr.ts","src/radio.ts","src/navigation.ts","src/gps-cdi.ts","src/nav.ts","src/procedures.ts","src/pfd-controller.ts","src/fpl-tools.ts","src/navdata.ts","src/nxi/pfd-draw.ts","src/nxi/kit.ts","src/eis.ts","src/map.ts","src/trip-planning.ts","src/scheduler.ts","src/lean.ts","src/ui-model.ts","src/apr-info.ts"]' > mutate.json
MUTATION_MUTATE_FILE=mutate.json npx stryker run --concurrency 6
node verification/mutation/score.mjs verification/mutation/reports/mutation.json
# or the whole scope: npm run mutation
```
