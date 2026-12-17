# Mutation baseline

Raw StrykerJS results for the whole main scope, run in full (no sampling) on 2026-12-14/15. Scope and criticality
were committed before any mutation run: [scope.json](scope.json), commit `6b89be723038faf0488db1caa95e6776fdd330f2`.
Tooling and measurements: [TOOLING.md](TOOLING.md).

## Run

| | |
|---|---|
| Commit | `02e6636` on `verification/mutation`. `src/`, `vue/`, `test/` and `scripts/` are identical to `fff5cbf` (the W0 baseline branch head); only mutation tooling was added. |
| Command | `npx stryker run --incremental --reporters json,progress-append-only,clear-text` (config `stryker.config.mjs`) |
| Machine | Ryzen 7 7800X3D, 16 threads, Windows 11, Node 26.15.0, concurrency 15 |
| Mutants | 29205 instrumented in 86 files (85 have mutants; `src/nxi/index.ts` has none) |
| Time | 11 s dry run, 26 min 30 s of mutant runs |
| Reports | Full JSON (12 MB) and incremental file (21 MB) are over the 5 MB limit and not committed. Regenerate both with `npm run mutation` (about 27 minutes on this machine). Committed instead: [reports/baseline-summary.json](reports/baseline-summary.json) (the per-module counts below) and [reports/baseline-undetected.tsv](reports/baseline-undetected.tsv) (every survived, no coverage and runtime error mutant: file, line, column, mutator, status, replacement; 1.2 MB). |

Raw score = (killed + timeout) / (killed + timeout + survived + no coverage). Runtime and compile errors are listed but
not scored. No mutant is treated as equivalent. Five survivors are proposed as equivalent in
[proposed-equivalents.json](proposed-equivalents.json); they still count as survivors here, and excluding them would
move the critical score by under 0.02 percentage points.

## Scores by bucket

Targets (policy.json, not enforced): 95% critical, 90% overall. Both are missed by a wide margin.

| Bucket | Raw score | Scored | Killed | Timeout | Survived | No coverage | Runtime error | Compile error |
|---|---|---|---|---|---|---|---|---|
| critical | 40.51% | 28864 | 11514 | 179 | 8318 | 8853 | 8 | 0 |
| standard | 1.50% | 333 | 5 | 0 | 11 | 317 | 0 | 0 |
| overall | 40.07% | 29197 | 11519 | 179 | 8329 | 9170 | 8 | 0 |

For context only, not a score: over covered mutants alone (killed + timeout against killed + timeout + survived), critical
is 58.43% and overall 58.41%. No coverage is 31% of all mutants, mostly in DOM-bound modules that no node:test file
drives (the Playwright browser checks reach some of them, and they are not part of the mutation suite): `glass-pfd.ts` (1895), `nxi/pfd.ts` (646),
`mfd/fg1000/*` (2190 together, 2076 of them critical), `glass-mfd.ts` (357), `profiles/classic.ts` (293), `mfd/wpt.ts` (261), `nxi/mfd-draw.ts`
(228), `nxi/kit.ts` (219), `vue/*` (326), `afcs-audio.ts` (97, WebAudio).

Generator (`scripts/build-svg.mjs`, separate command-runner run, critical):

| File | Raw score | Scored | Killed | Timeout | Survived | No coverage | Runtime error | Compile error |
|---|---|---|---|---|---|---|---|---|
| scripts/build-svg.mjs | 39.47% | 114 | 45 | 0 | 69 | 0 | 0 | 0 |

114 mutants, 9 min 59 s at concurrency 1 (5.3 s per mutant: regenerate, compile, full suite). 39 of the 69 survivors are
regex mutants in `clean()` and `font()` and 17 are string literals: the tests do not look at editor metadata stripping
or font fallbacks. CI's staleness check (`dist/` and `src/svg/` must match a fresh build) would catch any of these that
changes the generated output, but that check is a regression pin against committed output and is not part of the
mutation suite, so it is not counted here.

With the generator included: critical 40.51% (11738 of 28978), overall 40.06% (11743 of 29311).

## Scores by module

| Module | Bucket | Raw score | Scored | Killed | Timeout | Survived | No coverage | Runtime error | Compile error |
|---|---|---|---|---|---|---|---|---|---|
| src/afcs-audio.ts | critical | 0.00% | 97 | 0 | 0 | 0 | 97 | 0 | 0 |
| src/afcs.ts | critical | 74.88% | 1477 | 1106 | 0 | 342 | 29 | 0 | 0 |
| src/alerts.ts | critical | 79.41% | 68 | 54 | 0 | 8 | 6 | 0 | 0 |
| src/apr-info.ts | critical | 67.80% | 295 | 200 | 0 | 73 | 22 | 0 | 0 |
| src/aux-pages.ts | critical | 76.91% | 498 | 383 | 0 | 94 | 21 | 0 | 0 |
| src/bezel.ts | critical | 70.25% | 837 | 574 | 14 | 202 | 47 | 4 | 0 |
| src/display-backup.ts | critical | 40.00% | 40 | 16 | 0 | 2 | 22 | 0 | 0 |
| src/display.ts | critical | 17.91% | 67 | 12 | 0 | 28 | 27 | 0 | 0 |
| src/eis.ts | critical | 42.21% | 289 | 122 | 0 | 105 | 62 | 0 | 0 |
| src/fpl-tools.ts | critical | 79.43% | 768 | 610 | 0 | 124 | 34 | 0 | 0 |
| src/glass-mfd.ts | critical | 0.00% | 362 | 0 | 0 | 5 | 357 | 0 | 0 |
| src/glass-pfd.ts | critical | 1.63% | 2025 | 33 | 0 | 97 | 1895 | 0 | 0 |
| src/gps-cdi.ts | critical | 81.88% | 138 | 113 | 0 | 21 | 4 | 0 | 0 |
| src/knob-touch.ts | critical | 63.74% | 546 | 326 | 22 | 193 | 5 | 0 | 0 |
| src/lean.ts | critical | 81.67% | 60 | 49 | 0 | 11 | 0 | 0 | 0 |
| src/map-setup.ts | critical | 84.93% | 73 | 62 | 0 | 9 | 2 | 3 | 0 |
| src/map.ts | critical | 53.43% | 642 | 341 | 2 | 127 | 172 | 0 | 0 |
| src/mfd-controller.ts | critical | 61.58% | 531 | 319 | 8 | 134 | 70 | 0 | 0 |
| src/mfd/aux-group.ts | critical | 13.62% | 213 | 29 | 0 | 60 | 124 | 0 | 0 |
| src/mfd/fg1000/aux-group.ts | critical | 0.00% | 488 | 0 | 0 | 11 | 477 | 0 | 0 |
| src/mfd/fg1000/fpl.ts | critical | 0.00% | 166 | 0 | 0 | 1 | 165 | 0 | 0 |
| src/mfd/fg1000/lst.ts | standard | 0.00% | 114 | 0 | 0 | 0 | 114 | 0 | 0 |
| src/mfd/fg1000/map.ts | critical | 0.00% | 19 | 0 | 0 | 0 | 19 | 0 | 0 |
| src/mfd/fg1000/nrst.ts | critical | 0.00% | 247 | 0 | 0 | 0 | 247 | 0 | 0 |
| src/mfd/fg1000/page.ts | critical | 0.00% | 28 | 0 | 0 | 0 | 28 | 0 | 0 |
| src/mfd/fg1000/pages.ts | critical | 0.00% | 51 | 0 | 0 | 0 | 51 | 0 | 0 |
| src/mfd/fg1000/panel.ts | critical | 0.00% | 383 | 0 | 0 | 11 | 372 | 0 | 0 |
| src/mfd/fg1000/windows.ts | critical | 0.00% | 428 | 0 | 0 | 5 | 423 | 0 | 0 |
| src/mfd/fg1000/wpt.ts | critical | 0.00% | 296 | 0 | 0 | 2 | 294 | 0 | 0 |
| src/mfd/fpl.ts | critical | 82.91% | 158 | 130 | 1 | 19 | 8 | 0 | 0 |
| src/mfd/lst.ts | standard | 4.90% | 102 | 5 | 0 | 11 | 86 | 0 | 0 |
| src/mfd/map.ts | critical | 11.32% | 53 | 6 | 0 | 9 | 38 | 0 | 0 |
| src/mfd/nrst.ts | critical | 15.77% | 241 | 38 | 0 | 67 | 136 | 0 | 0 |
| src/mfd/page.ts | critical | 22.89% | 83 | 17 | 2 | 56 | 8 | 0 | 0 |
| src/mfd/windows.ts | critical | 65.24% | 233 | 146 | 6 | 50 | 31 | 0 | 0 |
| src/mfd/wpt.ts | critical | 10.63% | 348 | 37 | 0 | 50 | 261 | 0 | 0 |
| src/nav.ts | critical | 84.02% | 1289 | 1067 | 16 | 172 | 34 | 0 | 0 |
| src/navdata.ts | critical | 78.49% | 832 | 652 | 1 | 171 | 8 | 0 | 0 |
| src/navigation.ts | critical | 87.64% | 89 | 78 | 0 | 11 | 0 | 0 | 0 |
| src/nxi/kit.ts | critical | 18.79% | 995 | 187 | 0 | 589 | 219 | 0 | 0 |
| src/nxi/map-draw.ts | critical | 41.00% | 678 | 275 | 3 | 344 | 56 | 0 | 0 |
| src/nxi/mfd-draw.ts | critical | 10.91% | 669 | 73 | 0 | 368 | 228 | 0 | 0 |
| src/nxi/mfd-pages/aux-group.ts | critical | 12.13% | 742 | 90 | 0 | 586 | 66 | 0 | 0 |
| src/nxi/mfd-pages/fpl.ts | critical | 26.32% | 1151 | 303 | 0 | 779 | 69 | 0 | 0 |
| src/nxi/mfd-pages/map.ts | critical | 24.53% | 371 | 89 | 2 | 183 | 97 | 0 | 0 |
| src/nxi/mfd-pages/nrst.ts | critical | 7.28% | 302 | 22 | 0 | 245 | 35 | 0 | 0 |
| src/nxi/mfd-pages/page.ts | critical | 21.39% | 201 | 42 | 1 | 134 | 24 | 0 | 0 |
| src/nxi/mfd-pages/windows.ts | critical | 4.48% | 223 | 10 | 0 | 98 | 115 | 0 | 0 |
| src/nxi/mfd-pages/wpt.ts | critical | 13.19% | 417 | 55 | 0 | 313 | 49 | 0 | 0 |
| src/nxi/mfd-profile.ts | critical | 36.22% | 450 | 162 | 1 | 94 | 193 | 1 | 0 |
| src/nxi/mfd.ts | critical | 0.00% | 164 | 0 | 0 | 0 | 164 | 0 | 0 |
| src/nxi/pfd-draw.ts | critical | 26.21% | 1606 | 401 | 20 | 977 | 208 | 0 | 0 |
| src/nxi/pfd.ts | critical | 21.46% | 1207 | 250 | 9 | 302 | 646 | 0 | 0 |
| src/nxi/profile.ts | critical | 61.36% | 308 | 189 | 0 | 90 | 29 | 0 | 0 |
| src/page-menu.ts | critical | 95.74% | 188 | 163 | 17 | 8 | 0 | 0 | 0 |
| src/page.ts | critical | 39.63% | 164 | 65 | 0 | 52 | 47 | 0 | 0 |
| src/pan.ts | critical | 63.74% | 182 | 114 | 2 | 65 | 1 | 0 | 0 |
| src/pfd-controller.ts | critical | 68.65% | 1493 | 983 | 42 | 310 | 158 | 0 | 0 |
| src/procedures.ts | critical | 70.21% | 527 | 370 | 0 | 112 | 45 | 0 | 0 |
| src/profiles/classic.ts | critical | 29.88% | 666 | 196 | 3 | 174 | 293 | 0 | 0 |
| src/radio.ts | critical | 87.29% | 236 | 206 | 0 | 26 | 4 | 0 | 0 |
| src/scheduler.ts | critical | 75.57% | 131 | 99 | 0 | 31 | 1 | 0 | 0 |
| src/surround.ts | critical | 2.59% | 193 | 0 | 5 | 18 | 170 | 0 | 0 |
| src/svg/bezel.ts | critical | 100.00% | 1 | 1 | 0 | 0 | 0 | 0 | 0 |
| src/svg/eis.ts | critical | 0.00% | 1 | 0 | 0 | 1 | 0 | 0 | 0 |
| src/svg/fpl-pfd.ts | critical | 0.00% | 1 | 0 | 0 | 1 | 0 | 0 | 0 |
| src/svg/mfd-pages.ts | critical | 0.00% | 15 | 0 | 0 | 15 | 0 | 0 | 0 |
| src/svg/nav-map.ts | critical | 0.00% | 1 | 0 | 0 | 1 | 0 | 0 | 0 |
| src/svg/nrst-info-pfd.ts | critical | 0.00% | 1 | 0 | 0 | 1 | 0 | 0 | 0 |
| src/svg/nrst-pfd.ts | critical | 0.00% | 1 | 0 | 0 | 1 | 0 | 0 | 0 |
| src/svg/pfd.ts | critical | 100.00% | 1 | 1 | 0 | 0 | 0 | 0 | 0 |
| src/svg/surround-mfd.ts | critical | 0.00% | 1 | 0 | 0 | 1 | 0 | 0 | 0 |
| src/svg/surround-pfd.ts | critical | 0.00% | 1 | 0 | 0 | 1 | 0 | 0 | 0 |
| src/trip-planning.ts | critical | 73.86% | 153 | 112 | 1 | 37 | 3 | 0 | 0 |
| src/ui-model.ts | critical | 75.00% | 132 | 99 | 0 | 28 | 5 | 0 | 0 |
| src/ui.ts | critical | 18.99% | 179 | 34 | 0 | 24 | 121 | 0 | 0 |
| src/unusual-attitude.ts | critical | 97.92% | 48 | 47 | 0 | 1 | 0 | 0 | 0 |
| src/user-wpt.ts | critical | 91.53% | 177 | 161 | 1 | 15 | 0 | 0 | 0 |
| src/vsi.ts | critical | 89.47% | 19 | 17 | 0 | 2 | 0 | 0 | 0 |
| src/waypoint-entry.ts | critical | 84.83% | 145 | 123 | 0 | 20 | 2 | 0 | 0 |
| src/xpdr.ts | critical | 98.21% | 56 | 55 | 0 | 1 | 0 | 0 | 0 |
| vue/Cockpit.vue | critical | 0.00% | 52 | 0 | 0 | 0 | 52 | 0 | 0 |
| vue/Glass.vue | critical | 0.00% | 157 | 0 | 0 | 0 | 157 | 0 | 0 |
| vue/KitDemo.vue | standard | 0.00% | 115 | 0 | 0 | 0 | 115 | 0 | 0 |
| vue/state.ts | standard | 0.00% | 2 | 0 | 0 | 0 | 2 | 0 | 0 |

## The 30 most consequential survivors in critical code

Chosen by what the defect would do in the cockpit, from the survivors (not the no coverage mutants, which are summarized
above). Every one is killed by no test today. Line and column are 1-based.

| # | Location | Mutator: change | Why it matters |
|---|---|---|---|
| 1 | src/afcs.ts:566:21 | ConditionalExpression: `crossed` becomes `true` | GS or GP captures at any deviation as soon as it is armed with the lateral mode captured, instead of near center or on crossing. Wrong AFCS vertical mode and FD command. |
| 2 | src/afcs.ts:564:23 | ConditionalExpression: `lateralOk` becomes `true` | GS captures without LOC, or GP without GPS, as the lateral mode. Wrong AFCS state. |
| 3 | src/afcs.ts:567:11 | ConditionalExpression: `(apprV !== "GP" \|\| canCaptureGp(prev))` becomes `true` | GP captures by crossing even when the previous state did not permit a GP capture. |
| 4 | src/afcs.ts:376:24 | ConditionalExpression: `s.cdiSource === "OFF"` becomes `false` | Lateral guidance is computed with no CDI source selected. |
| 5 | src/afcs.ts:456:31 | ConditionalExpression: BC capture window becomes `true` | Back course captures at any heading, not only within 105 degrees of the reciprocal course. |
| 6 | src/afcs.ts:443:71 | UnaryOperator: `-ROLL` becomes `+ROLL` | ROL reference after CWS clamps to full right bank: `clamp(roll, ROLL, ROLL)`. Wrong FD roll command. |
| 7 | src/afcs.ts:353:9 | ConditionalExpression: `if (this.airDataLost) return` never returns | ALT, VS or FLC engage with air data failed. |
| 8 | src/afcs.ts:208:9 | LogicalOperator: CWS guard `a \|\| b \|\| c` becomes `(a \|\| b) && c` | CWS acts during the preflight test or with attitude lost. |
| 9 | src/afcs.ts:520:12 | LogicalOperator: `vnvSel && s.vnv` becomes `vnvSel \|\| s.vnv` | ALTV annunciated instead of ALTS without VNV selected. Wrong annunciation. |
| 10 | src/nxi/pfd-draw.ts:88:67 | UnaryOperator: `rotate(${-s.roll})` becomes `+s.roll` | NXi attitude indicator banks the wrong way. |
| 11 | src/nxi/pfd-draw.ts:82:41 | ArithmeticOperator: `p - s.pitch` becomes `p + s.pitch` | NXi pitch ladder moves the wrong way. |
| 12 | src/nxi/pfd-draw.ts:82:89 | ArithmeticOperator: `AY + tanY(s.pitch)` becomes `AY - tanY(s.pitch)` | NXi horizon line moves opposite to the ladder. |
| 13 | src/nxi/pfd-draw.ts:86:32 | ArithmeticOperator: `READ_Y - (kt - IAS) * 5.675` becomes `+` | NXi airspeed tape runs backwards. |
| 14 | src/nxi/pfd-draw.ts:86:134 | ArithmeticOperator: `ALT_Y - fpm * 0.0675` becomes `+` | NXi VSI pointer moves opposite to the vertical speed. |
| 15 | src/vsi.ts:8:35 | UnaryOperator: `-0.0693` becomes `+0.0693` | Classic VSI pointer moves opposite to the vertical speed. The tests check magnitude only. |
| 16 | src/vsi.ts:8:10 | ArithmeticOperator: `* -0.0693` becomes `/ -0.0693` | Classic VSI pointer scale wrong by a factor of about 200. |
| 17 | src/nav.ts:75:31 | ArithmeticOperator: `brg - magVar` becomes `brg + magVar` | Magnetic bearing to nearest airports, VORs and so on is off by twice the variation. The tests use zero variation. |
| 18 | src/nav.ts:367:20 | ArithmeticOperator: `ay * hy` becomes `ay / hy` | "Past the missed approach point" test is wrong, so missed approach sequencing misfires. |
| 19 | src/gps-cdi.ts:14:26 | ArithmeticOperator: `350 / (NM / 0.3048)` becomes `350 / (NM * 0.3048)` | GPS CDI full-scale floor becomes 0.62 nm instead of 350 ft. Wrong deflection near the runway. |
| 20 | src/gps-cdi.ts:64:11 | ConditionalExpression: `phase === 5 && target !== this.to` becomes `true` | The angular approach scale restarts its ramp on every update. |
| 21 | src/gps-cdi.ts:54:60 | EqualityOperator: `phase < 4` becomes `phase <= 4` | In LNAV approach (phase 4) the target is read past the end of the four-entry scale table (undefined) instead of 0. Nothing pins phase 4's target. |
| 22 | src/radio.ts:74:15 | ConditionalExpression: `n === 1 ? "nav1" : "nav2"` always `"nav1"` | CRS centering on NAV2 checks NAV1's failure flag and frequency. Wrong radio source. |
| 23 | src/radio.ts:76:7 | ConditionalExpression: guard never returns null | CRS centers on a failed radio or a localizer bearing. |
| 24 | src/radio.ts:53:7 | LogicalOperator: `!s.route \|\| s.activeLeg === undefined` becomes `&&` | planTarget (may GPS APR arm for this plan?) answers wrongly when the host gives a plan without an active leg, or an active leg without a plan. |
| 25 | src/procedures.ts:258:68 | EqualityOperator: `name === "VECTORS"` becomes `!==` | Activating an approach applies the vectors-to-final patch to ordinary transitions and the full approach to VTF. Wrong active procedure. |
| 26 | src/pfd-controller.ts:353:30 | LogicalOperator: `prev.cdiSource === "GPS" && hasGlidepath(...)` becomes `\|\|` | A glidepath downgrade is remembered when the previous mode never had a glidepath. Wrong GPS approach mode state. |
| 27 | src/fpl-tools.ts:336:34 | ArithmeticOperator: `((brg - leg) * Math.PI) / 180` becomes `* 180` | Along-track projection for the ATK offset waypoint uses a garbage angle. Wrong waypoint in the active plan. |
| 28 | src/navigation.ts:24:42 | ConditionalExpression: `groundspeed > 0` becomes `true` | Negative ground speed gives a negative ETE. |
| 29 | src/navdata.ts:246:30 | EqualityOperator: `Number(f) >= 118` becomes `> 118` | 118.000 MHz is dropped from the VHF frequency set built from NASR. |
| 30 | src/xpdr.ts:25:10 | ConditionalExpression: VFR restore condition becomes `true` | Pressing VFR restores the saved code (or null when none) instead of setting 1200. Wrong transponder code. |

## Tool limitations that affect these numbers

- Source-text tests (seven files) see pristine source in the sandbox, so they cannot kill a mutant. Can only lower the score.
- No TypeScript checker: type-invalid mutants run instead of being set aside as compile errors. Can only lower the score.
- Per test file coverage, not per test. Affects time, not results.
- Browser checks are outside the mutation suite. This is most of the no coverage count.
- 179 timeouts count as detected, as StrykerJS counts them.
- 8 runtime errors (bezel.ts 4, map-setup.ts 3, nxi/mfd-profile.ts 1) are excluded from scoring, as StrykerJS does.

## Reproduce

```sh
git checkout 02e6636
npm ci
npx stryker run --incremental            # or npm run mutation; about 27 min at concurrency 15
node verification/mutation/score.mjs verification/mutation/reports/mutation.json
```
