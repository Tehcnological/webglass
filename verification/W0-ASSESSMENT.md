# W0 assessment: test evidence, coverage gaps, criticality

Independent read of `test/*.test.mjs` (660 `test(` call sites, 671 runtime tests after loops expand) and the 23
cases in `test/browser/verify.mjs`, against `src/` at commit 8948fb0. Per-test data is in
`verification/test-inventory.draft.json` (683 entries). Draft: classification is one reviewer's judgment and should be
spot-checked before it gates anything.

## Independent audit (2026-12-15)

A second agent, independent of both the tests and this draft, audited a stratified sample of 83 tests (seed
20261214, mulberry32, every area covered). Agreement with the draft: 73/83 (88%). By class: independent 31/33,
regression 22/23, robustness 10/10, requirement 7/10, consistency 3/7. The 10 disagreements, plus the source-regex
tests below, are applied to `test-inventory.draft.json` (each change carries an `audit:` note). Corrected totals:

| Class | Tests | Assertions |
| --- | ---: | ---: |
| regression | 294 | 1248 |
| robustness | 180 | 572 |
| independent | 164 | 793 |
| requirement | 42 | 135 |
| consistency | 3 | 15 |

The tables below this section keep the draft's original counts.

Systematic biases the audit found, which still apply to unsampled tests:
- A test with a traceable headline claim was classed independent even when some of its literals came from the trainer
  or the code. About a third of the independent tests are mixed or cite a section without a page, so they are weaker
  than the class implies.
- "Consistency" was used for internal coherence, not for two implementations agreeing. 4 of 7 were wrong, and 3 of
  those are really independent.
- Source-text regex tests (13, including `display-ids` 31, which the draft missed) were credited as requirement or
  robustness. They prove the text exists, not the behavior, and are now regression.
- Requirement versus regression depended on whether a test mentions the README. Many regression tests pin documented
  behavior.

The classification stays a draft until the requirements registry (workstream A) assigns each check a requirement,
which re-reviews every entry.

## Method

- Names, lines and assertion counts were extracted by script (counts `assert*(`, `t.assert.*(` and `check(` inside
  each test body; a static count, so an assert inside a loop counts once). Eight tests that assert only through a
  file-local `near()` helper carry the helper call count instead, noted per entry.
- Classification rules applied:
  - **independent**: the expected value can be checked against a source named in the test, its comment or its file
    header (Garmin guide, FAA IFH/AIM/CIFP/NASR data, ICAO channel plan), or is derived by math the test shows
    (spherical geometry on the equator, ISA/E6B, almanac). A cited figure whose asserted literal is a pixel coordinate
    or an SVG string is **regression**.
  - **requirement**: README API/behavior text or a CLAUDE.md rule (navdata isolation, exports, no runtime deps).
  - **consistency**: two paths are compared (map vs navigation resolution, PFD vs MFD as source, projection vs pan).
  - **regression**: everything pinned without a traceable source, including trainer-observed behavior (unverifiable
    outside the trainer) and "review:" bug-fix pins.
  - **robustness**: invalid input, stale state, cross-display edit races, teardown, no-crash.
- A citation counts only where the test carries it. The same behavior cited in another file does not promote a test.

## 1. Totals

### By class

| Class | Tests | Share | Assertions |
| --- | ---: | ---: | ---: |
| regression | 285 | 41.7% | 1211 |
| robustness | 181 | 26.5% | 573 |
| independent | 163 | 23.9% | 782 |
| requirement | 47 | 6.9% | 164 |
| consistency | 7 | 1.0% | 33 |
| **total** | **683** | | **2763** |

Strength of the 163 independent tests (audit recount by regex over `source`, since the draft's own split could not be
reproduced): 68 cite a specific page, PDF page, figure or table; 68 name a guide section or block without a page (61
literally "(no page)"); 27 rest on independent math, FAA data or a published standard.

Browser cases (23): 11 regression, 10 robustness, 2 independent. At 8948fb0, CI does not run them (`ci.yml` runs
`npm test` only). The same pull request as this assessment adds a Playwright `browser` job to CI, which gives the
"browser-only" gaps below CI coverage. They stay regression-class evidence.

### By profile

| Profile | Tests | independent | requirement | consistency | regression | robustness |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| shared | 398 | 84 | 40 | 5 | 155 | 114 |
| classic | 192 | 48 | 6 | 0 | 93 | 45 |
| nxi | 93 | 31 | 1 | 2 | 37 | 22 |

### By area (independent / requirement / consistency / regression / robustness)

| Area | Total | I | Q | C | R | B |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| input | 89 | 6 | 27 | 0 | 30 | 26 |
| fpl edit | 82 | 30 | 0 | 1 | 39 | 12 |
| afcs | 61 | 33 | 0 | 0 | 17 | 11 |
| procedures | 60 | 14 | 0 | 0 | 34 | 12 |
| map | 56 | 10 | 0 | 3 | 32 | 11 |
| multi-display | 34 | 0 | 0 | 1 | 2 | 31 |
| navdata | 26 | 5 | 0 | 0 | 8 | 13 |
| timers | 25 | 11 | 0 | 0 | 10 | 4 |
| direct-to | 24 | 1 | 0 | 1 | 11 | 11 |
| holds/missed | 24 | 5 | 0 | 0 | 13 | 6 |
| annunciations | 22 | 6 | 0 | 0 | 13 | 3 |
| cdi/gs | 19 | 2 | 0 | 0 | 15 | 2 |
| api | 19 | 0 | 14 | 0 | 5 | 0 |
| labels | 19 | 1 | 0 | 0 | 5 | 13 |
| radios | 17 | 5 | 0 | 0 | 7 | 5 |
| xpdr | 16 | 5 | 0 | 0 | 7 | 4 |
| gps sequencing | 13 | 3 | 0 | 0 | 5 | 5 |
| eis | 13 | 4 | 0 | 0 | 7 | 2 |
| failures | 12 | 3 | 0 | 0 | 4 | 5 |
| hsi | 9 | 4 | 0 | 1 | 4 | 0 |
| reversionary | 9 | 4 | 0 | 0 | 5 | 0 |
| bearings | 7 | 4 | 0 | 0 | 2 | 1 |
| unusual attitude | 7 | 3 | 0 | 0 | 3 | 1 |
| vue | 5 | 0 | 4 | 0 | 0 | 1 |
| ahrs | 4 | 1 | 2 | 0 | 1 | 0 |
| tapes | 4 | 1 | 0 | 0 | 2 | 1 |
| vsi | 3 | 0 | 0 | 0 | 2 | 1 |
| magvar | 2 | 2 | 0 | 0 | 0 | 0 |
| attitude | 2 | 0 | 0 | 0 | 2 | 0 |

## 2. Coverage gaps

### Areas with no or only regression-class evidence

- **attitude**: 2 tests, both NXi markup pins (`nxi-draw` 95, 262). Nothing checks pitch ladder scale, roll sense,
  slip/skid sign or FD command bar sense on either profile against a source. Classic attitude rendering
  (`GlassPfd.updateAI`, `updateFD`) is exercised only by hand in the browser.
- **vsi**: 0 independent. Pointer scale and 50 fpm rounding are trainer/NXi-derived pins.
- **tapes**: 1 independent (NXi VNE red, p.48). Classic IAS/ALT tapes, trend vectors (6 s), V-speed bugs, selected
  altitude bug and the yellow trend-past-VNE readout have only a browser regression check, not run in CI.
- **cdi/gs**: 2 independent (glideslope 107 deg window, Fig 2-11; XTK past 2 dots, p.60). Of the 11 `gps-cdi` tests, 10 are
  regression and 1 robustness (no ramp without a valid ground speed). The regression ones cover full-scale values, 1 nm ramp, 2 nm FAF ramp, approach width formula (the test recomputes the
  implementation's own formula) and 30/31 nm terminal hysteresis carry no citation.
- **direct-to**: 1 independent (pp.192, 455). Activation and cancel logic is regression plus robustness.
- **gps sequencing**: 3 independent (SUSP behavior, block-level guide reference). Auto-sequencing turn anticipation
  is not modeled; `sequenceLeg`/`sequencePatch` correctness rests on regression and robustness tests.
- **multi-display, labels**: robustness only; acceptable for their nature.
- **hsi**: 4 independent, but they are heading-readout convention and turn-vector thresholds. Classic HSI course
  pointer rotation, CDI deflection scale (`updateCDI`: 80 px at 2.4 dots) and bearing pointer rotation are browser-only.
- **magvar**: 2 independent tests (trip leg DTK, map orientation); NAV bearing variation in `radio` 65/100 adds two
  more under bearings. No test covers variation in the GPS DTK/course path (`navigation.legReadout`) with a nonzero
  `magVar` against a hand value.
- **ahrs**: alignment time 40 to 60 s is a pin; only "ADC valid before AHRS" traces to the LMM.
- **eis**: engine gauge ranges, redlines and colors (`eis.ts` drawing) untested; tests cover lean assist and fuel
  calculator logic.
- **failures (classic)**: `attitude-heading-failure` asserts regexes on `src/glass-pfd.ts` text and SVG structure, not
  behavior, so the classic red X / heading flag path has no behavioral unit test.

### Src files no unit test imports or exercises

Exercised only by `test/browser/verify.mjs` (manual at 8948fb0):

- `src/glass-mfd.ts` (Classic MFD DOM class)
- `src/mfd/fg1000/aux-group.ts`, `fpl.ts`, `lst.ts`, `map.ts`, `nrst.ts`, `page.ts`, `pages.ts`, `panel.ts`,
  `windows.ts`, `wpt.ts` (all Classic MFD page drawing)
- `src/nxi/mfd.ts` (NxiMfd DOM class)
- `src/afcs-audio.ts`
- The `GlassPfd` class body in `src/glass-pfd.ts` (unit tests import only its pure exports: `turnVector`,
  `Startup`, `sequencePatch`, `toyFly`)

No content-specific check: `src/svg/eis.ts`, `fpl-pfd.ts`, `mfd-pages.ts`, `nav-map.ts`, `nrst-info-pfd.ts`,
`nrst-pfd.ts`, `surround-mfd.ts`, `surround-pfd.ts` (generated). Correction from the audit: they are exercised, since
`glass-pfd.ts` and `glass-mfd.ts` import them, six unit test files load them through `dist/glass-pfd.js`, and the
browser checks render both displays from them. CI checks they are current, but nothing checks their content directly.

Reached only indirectly through `mfd-controller`/`pfd-controller` tests, never imported by a test:
`src/surround.ts`, `src/ui-model.ts`, `src/waypoint-entry.ts`, `src/mfd/aux-group.ts`, `fpl.ts`, `lst.ts`,
`map.ts`, `nrst.ts`, `page.ts`, `windows.ts`, `wpt.ts`.

### Traceability issues

- Three NXi guide part numbers are cited across src and tests (190-02177-00, 190-02257-00, 190-03296-00). Several
  NXi tests cite bare page numbers ("NXi PG p.21") whose document is only identifiable from the file header.
- 72 independent tests cite a guide section without a page; adding the page would make them auditable.

## 3. Proposed criticality per src module

critical: a defect could silently give a wrong instrument indication, nav calculation, active plan, AFCS/FD state,
failure indication, radio/nav source or annunciation. standard: no such path found. generated: build output.

| Module | Criticality | Reason |
| --- | --- | --- |
| afcs.ts | critical | AFCS/FD modes, captures, disconnect and PFT state |
| afcs-audio.ts | critical | Aural AP disconnect and warning tones |
| alerts.ts | critical | ALERTS/ADVISORY key state and unread tracking |
| apr-info.ts | critical | Approach sequence preview; `minView` feeds PFD minimums |
| aux-pages.ts | critical | GPS CDI selection and data bar fields feed nav displays |
| bezel.ts | critical | Knob math for frequencies, COM transfer, BARO, CRS, HDG, ALT |
| display-backup.ts | critical | Reversionary mode and COM/NAV failure flags |
| display.ts | standard | SVG assembly and id scoping; visual only |
| eis.ts | critical | Engine indications and reversionary layout |
| fpl-tools.ts | critical | Writes the active plan (parallel track, ATK offset, holds) |
| glass-mfd.ts | critical | Classic MFD: map, plan and data bar rendering |
| glass-pfd.ts | critical | Classic PFD instruments; re-exports sequencing |
| gps-cdi.ts | critical | GPS CDI full scale and deflection |
| knob-touch.ts | critical | Touch input that turns HDG/CRS/BARO/ALT knobs |
| lean.ts | standard | Lean assist and advisory fuel calculator |
| map-setup.ts | critical | Map orientation and track vector |
| map.ts | critical | Ownship, active leg, plan and holds on the map |
| mfd-controller.ts | critical | MFD state: plan edits, direct-to, tuning |
| mfd/aux-group.ts | critical | System Setup (GPS CDI, data bar) page model |
| mfd/fpl.ts | critical | FPL page edits to the active plan |
| mfd/lst.ts | standard | Checklists |
| mfd/map.ts | critical | Map pages, pan and direct-to from the map |
| mfd/nrst.ts | critical | Nearest pages feed direct-to and frequency loading |
| mfd/page.ts | critical | Base for every MFD page model |
| mfd/windows.ts | critical | DIRECT TO window |
| mfd/wpt.ts | critical | WPT pages load frequencies |
| mfd/fg1000/aux-group.ts | standard | AUX page drawing |
| mfd/fg1000/fpl.ts | critical | Draws the active plan (DTK, DIS, active row) |
| mfd/fg1000/lst.ts | standard | Checklist drawing |
| mfd/fg1000/map.ts | critical | Map page drawing |
| mfd/fg1000/nrst.ts | critical | Bearing, distance and frequencies on NRST pages |
| mfd/fg1000/page.ts | critical | Shared MFD page drawing base |
| mfd/fg1000/pages.ts | critical | Builds every MFD page drawing |
| mfd/fg1000/panel.ts | critical | Shared bearing/distance/frequency text formats |
| mfd/fg1000/windows.ts | critical | DIRECT TO window drawing |
| mfd/fg1000/wpt.ts | critical | Frequencies and positions on WPT pages |
| nav.ts | critical | Plan, direct-to, sequencing, SUSP, VTF, geometry |
| navdata.ts | critical | NASR/CIFP to positions, roles and altitudes |
| navigation.ts | critical | DTK, ETE and course/CDI validity for HSI and AFCS |
| nxi/index.ts | standard | Re-exports |
| nxi/kit.ts | critical | COM box colors and shared NXi chrome |
| nxi/map-draw.ts | critical | NXi map plan and ownship |
| nxi/mfd-draw.ts | critical | NXi engine gauges and data bar |
| nxi/mfd-pages/aux-group.ts | critical | NXi System Setup page (GPS CDI) |
| nxi/mfd-pages/fpl.ts | critical | NXi active plan page |
| nxi/mfd-pages/map.ts | critical | NXi map and VSD |
| nxi/mfd-pages/nrst.ts | critical | NXi nearest pages |
| nxi/mfd-pages/page.ts | standard | Page frame markup |
| nxi/mfd-pages/windows.ts | critical | NXi Direct To and Procedures windows |
| nxi/mfd-pages/wpt.ts | critical | NXi WPT pages (frequencies) |
| nxi/mfd-profile.ts | critical | NXi MFD softkey actions |
| nxi/mfd.ts | critical | NxiMfd DOM wiring |
| nxi/pfd-draw.ts | critical | NXi attitude, tapes, HSI, failure flags |
| nxi/pfd.ts | critical | NXi PFD view state, failure handling |
| nxi/profile.ts | critical | NXi softkeys: CDI, BRG, XPDR, layout |
| page-menu.ts | critical | Remove/activate/delete actions on the plan |
| page.ts | critical | Element lookup and `deg3` heading readout |
| pan.ts | standard | Map pointer and measure readout, informational |
| pfd-controller.ts | critical | PFD state: CDI source, XPDR, timers, startup, plan |
| procedures.ts | critical | Approach/SID/STAR loading and activation |
| profiles/classic.ts | critical | Classic softkey and window actions |
| radio.ts | critical | NAV tuning, bearings, localizer detection, CDI label |
| scheduler.ts | standard | Reminder messages |
| surround.ts | critical | NAV/COM frequency fields and radio failure flags |
| svg/*.ts (10 files) | generated | Built from FG1000 art; CI checks they are current |
| trip-planning.ts | standard | Advisory planning sums |
| ui-model.ts | critical | Softkeys and identifier speller used by both controllers |
| ui.ts | critical | FMS cursor and lists shared by PFD and MFD |
| unusual-attitude.ts | critical | Declutter thresholds |
| user-wpt.ts | critical | User waypoint positions flow into the active plan |
| vsi.ts | critical | VSI pointer and readout |
| waypoint-entry.ts | critical | Identifier selection into plan entries |
| xpdr.ts | critical | Transponder code, mode and IDENT |
| vue/Glass.vue, vue/Cockpit.vue | critical | Host wiring: AFCS gating, DISPLAY BACKUP, aligned |
| vue/KitDemo.vue, vue/state.ts | standard | Demo wiring and sample state |

Tally: 63 rows critical, 11 standard, 1 generated row (covering 10 files).

## 4. Existing defects and weak tests

### Defects

1. `src/radio.ts:33-36` `tuneNav` has no reception range: the nearest VOR on the frequency anywhere in `points`
   becomes the receiver's station, with a live ident, bearing and distance. `near()` keeps navaids to
   `max(range, 200)` nm (`src/navdata.ts:96`), so at a 500 nm map range a station 450 nm away drives the BRG pointer,
   the DME window and CRS centering (`centerBearing`) instead of NO DATA. README line 41 documents "nearest VOR on the
   frequency", so this is documented behavior, but it produces an indication a real receiver would flag.

No other defect could be shown concretely from code alone. Two values to verify against the guide before trusting
their tests: `src/afcs.ts:85` VS reference range `[-2000, 1500]` and `src/gps-cdi.ts:5` oceanic full scale 4 nm.
Both are pinned by regression tests only.

### Weak tests

- Source-text assertions that cannot observe behavior: `attitude-heading-failure` 21 and 29 (regex on
  `src/glass-pfd.ts`), `xpdr` 30 and `alerts` 31 (regex on `src/pfd-controller.ts`), `bezel-touch` 88 and 94 and
  `knob-touch` 194 (regex on `display.ts`/`bezel.ts`), and the five Vue tests in `toy-fly` (46 to 107) that regex
  `.vue` source. A refactor that keeps behavior fails them; a behavior change that keeps the text passes.
- `gps-cdi` 51 computes its expected approach width with the same formula as `src/gps-cdi.ts:21`: tautological.
- Markup-pinning tests with many unrelated assertions (`nxi-draw` 78 and 95, `nxi-mfd-aux-fpl` 72): one failure
  hides the rest, and pixel/regex literals came from the code's output.
- `nxi-draw` 262 cites Figures 2-1 and 5-1 but asserts path coordinates (`M405.5 217.47h109`) only the code can
  produce; classed regression.
- Browser checks hold most of the classic rendering evidence (tapes, HSI, glide diamond calibration). At 8948fb0
  CI does not run them, so they can break without anyone noticing.
