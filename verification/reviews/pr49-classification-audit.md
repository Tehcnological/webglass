# Audit of the W0 test classification

Auditor: independent of the classifier. Subject: `verification/test-inventory.draft.json` (683 entries) and
`verification/W0-ASSESSMENT.md`, as committed on branch `verification/w0-baseline` at `fff5cbf`. No repo file was edited.

Note on method: during the audit the main checkout was switched to another branch by a different session, so the
working tree no longer held `verification/`. All reading was done on a `git archive` snapshot of `fff5cbf` extracted to
the scratchpad (`snap/`). The test files there match the ones the assessment describes (660 `test(` sites, 671 runtime
tests, confirmed by running `node --test`).

## 1. Sample

- Seed: `20261214`, PRNG mulberry32, Fisher-Yates shuffle within each class.
- Quotas: independent 30, regression 20, robustness 10, requirement 10, consistency 7 (all of them). Then, for each of
  the 29 areas not yet covered, one extra test drawn from that area with the same PRNG (added 3 independent and 3
  regression: labels, magvar, unusual attitude, attitude, bearings, vsi). Total 83 tests, all 29 areas covered.
- Scripts: `scratchpad/sample.mjs` (draw), `scratchpad/show.mjs` (extract bodies), `scratchpad/verdicts.mjs`
  (verdicts and agreement), `scratchpad/recount.mjs` (totals). Sample: `scratchpad/sample.json`.
- For each test I read the test body, its file header and the production function it calls, and decided the class
  against the README definitions. For "independent" the test was: could the asserted value be read off the cited
  source (or computed from math shown), or only obtained by running the code or the trainer.

## 2. Agreement

| Draft class | Sampled | Agree | Rate |
| --- | ---: | ---: | ---: |
| independent | 33 | 31 | 94% |
| regression | 23 | 22 | 96% |
| robustness | 10 | 10 | 100% |
| requirement | 10 | 7 | 70% |
| consistency | 7 | 3 | 43% |
| **all** | **83** | **73** | **88%** |

Independent, stricter view: 4 of the 31 agreed independent tests are mixed (a traceable headline claim plus asserted
literals that only the code or trainer could give: [5], [7], [18], [21]) and 6 more rest on a guide section with no page
([1], [4], [14], [20], [23], [28]), accepted on plausibility only. Clean, auditable independent: 21 of 33 (64%).

Requirement, lenient view: if source-text regex tests are allowed to count as requirement evidence, 10/10.

### Disagreements

| # | Test | Draft | Audited | Reason |
| --- | --- | --- | --- | --- |
| 3 | dp-star 132, loading an arrival does not activate it | independent | requirement | p.236 supports "loading is separate from guidance", but the asserted edge cases (empty plan, replaced active fix, hold at a fix) are labelled in the test itself "Our reading: the guide names no fallback". Owner interpretation. |
| 11 | nav 88, a published fix with no role before the FAF still starts its leg | independent | regression | The CIFP fixture only supplies "JAMIL has no role". The expected `{ activeLeg: 4, directFrom: null, vtf: true }` is GCW's VTF derivation; the draft note itself says "leg index is implementation detail". |
| 43 | bezel 115, a fast spin turns HDG and CRS five degrees a notch | regression | requirement | README line 218 states exactly this. The same behavior in knob-touch 199 is classed requirement. |
| 64 | toy-fly 60, Cockpit.vue wiring | requirement | regression | Only regexes `vue/Cockpit.vue` source. Proves the text exists, not the wiring. The assessment's own "weak tests" list names it. |
| 66 | knob-touch 194, no pan or zoom on the bezel | requirement | regression | One regex on `src/bezel.ts` (`touchAction = "none"`). |
| 69 | toy-fly 86, Glass.vue emits aligned | requirement | regression | Regex on `vue/Glass.vue` only. |
| 70 | nxi-mfd-map 25, CIFP fix one rounding unit from NASR drawn once | consistency | regression | One draw call deduplicating two data records. No second implementation is compared. |
| 73 | navigation 70, diversion and cancellation switch all fields together | consistency | independent | One function (`legReadout`). Expected 60 nm, 170 deg, 1800 s are hand-derivable: equator fixture, 10 E variation, 120 kt. |
| 74 | nxi-behavior-limits 51, Classic 99, NXi 100 | consistency | independent | Asserts that the profiles differ, each value cited (Nav III p.200, NXi p.192). The opposite of a consistency check. |
| 76 | navigation 14, same selected course on HSI and AFCS | consistency | independent | Only `courseReadout` is called; no HSI or AFCS consumer is compared. Course 80 = 090 true - 10 E, 170 off plan, OBS 253: hand-derivable. Broken-state half is robustness. |

### Agreed but flagged

- [5] afcs 533 (PFT retest): tone `start: 23700, end: 24542` comes from `PASS_TONE = 842`, "one cycle of the v13.02
  trainer's disconnect chime" (`src/afcs.ts:80`). Trainer pins inside an independent test.
- [7] pfd-fpl-cursor 105: asserts labels `["Remove ABC?", "YES", "NO"]`. README: "The trainer's button labels for this
  dialog are not known; YES and NO are ours."
- [12] xpdr-ident 104: the 45 s softkey timeout cites p.123, but 45 s is also FG1000's `transponderEditResetTimer`
  (`src/xpdr.ts:6`). Plausible, worth a page check, since a value that matches FlightGear is not independent if it was
  taken from the port.
- [18] turn-rate 28: the 24 deg follows from 4 deg/s x 6 s, but the asserted tip uses artwork origin 459.5,586.5 and
  ring radii. By the draft's own rule (pixel coordinate is regression) the pixel part is regression.
- [28] airways-profile 17 vs [40] map-setup-groups 26: same 200/300 nm values, both files carry only a generic
  "(Pilot's Guide)" header; one is independent, the other regression.
- [44] nxi-pfd-failures 127: magenta glidepath, green glideslope and NO GS are traceable G1000 conventions, but the test
  cites nothing, so regression is correct under the rule. A citation would promote it.

### Citations that look implausible or ambiguous (from the full JSON, not only the sample)

- `fpl-procedure-header` NXi test cites "Nav III PG PDF 231 (applied to NXi)": the classic guide cited for NXi
  behavior, classed independent. Not evidence for the NXi.
- `nxi-profile` SVT test cites "Nav III p.373". README places p.373 in the NXi guide for the Cessna Nav III
  (190-02177-00), but the label reads as the classic Nav III guide (190-00498-08).
- `nxi-mfd-aux-fpl` "NXi PG Fig 8-52", note "OK/Cancel wording; rest is markup pins", classed independent: most
  assertions are markup pins.
- `xpdr` "FAA AIM VFR code 1200", note "restore behavior trainer-observed": 1200 is AIM, the behavior in the test name
  (restoring the replaced code) is trainer.

## 3. Systematic biases

1. **Mixed tests take the class of their best assertion.** A traceable headline claim makes a test independent even
   when some asserted literals came from the trainer or the code. The JSON self-flags 10 independent entries with notes
   such as "pixel path pinned", "trainer-observed", "implementation detail", "GCW rule", "rest is markup pins". The
   sample adds [5] and [7]. Suggest a `mixed` flag, or splitting such tests.
2. **A data fact or page cited by the test counts as independent even when the asserted value is GCW's derived
   behavior or reading** ([3], [11]).
3. **Section without a page counts as independent.** 61 sources say "(no page)" and 3 more cite a block with no page.
   These cannot be audited as written. The values I checked are the kind the guide states (GFC 700 modes, +30/-20/65
   unusual attitude limits), so I accepted them, but that is plausibility, not traceability.
4. **"Consistency" is used for coherence, not for two implementations agreeing.** 4 of 7 are wrong by the README
   definition. Three of those are actually stronger (independent math or cited values) and one is weaker (a dedup pin).
5. **Source-text regex tests are credited as requirement or robustness.** Of the 12 the assessment lists as unable to
   observe behavior, 7 are classed requirement and 1 robustness (toy-fly 102). Only 4 are regression.
6. **Requirement vs regression depends on whether the test file mentions the README.** The README documents behavior in
   detail, so many regression-class tests (for example [43]) pin documented behavior. Moving them would grow
   requirement and shrink regression; it would not change the independent count.
7. **Generic file-header citations are applied unevenly** ([28] vs [40]).

Direction of the net error: the independent count is roughly right in membership (94% precision), but about a third of
those tests are weaker than "independent" implies (mixed or no page). Consistency is overstated as a class but its
members mostly understate their own evidence.

## 4. Headline totals (recounted by script)

| Claim in W0-ASSESSMENT.md | Recount | Result |
| --- | --- | --- |
| 683 entries | 683, no duplicate ids | match |
| 660 `test(` call sites, 671 runtime tests | 660 by grep; `node --test` reports 671 tests, 671 pass | match |
| Class totals 285 / 181 / 163 / 47 / 7, assertions 1211 / 573 / 782 / 164 / 33, total 2763 | identical | match |
| Profile table (shared 398, classic 192, nxi 93, and per-class cells) | identical | match |
| Area table (29 areas, every cell) | identical | match |
| Browser cases 23: 11 regression, 10 robustness, 2 independent | identical | match |
| Independent strength 60 page / 72 section / 31 math-data-standard | not reproducible: the JSON has no strength field. A regex on `source` gives 68 page, figure or table / 68 section only / 27 math, data or standard; 61 literally "(no page)" | mismatch, cannot verify |
| "All 11 `gps-cdi` tests are regression" | 10 regression, 1 robustness (line 31, "no ramp without a valid ground speed") | minor error |
| Criticality tally 63 critical / 11 standard / 1 generated | 63 / 11 / 1 rows | match |
| `gps-cdi` 51 tautological | test recomputes `Math.tan(2 deg) * (d + 3048) / 1852` capped at 0.3, the same formula as `src/gps-cdi.ts:21` | confirmed |

## 5. Coverage-gap and untested-file claims (5 files checked, plus the svg claim)

Method: grep of every `dist/...` import in `test/` and `test/browser/`, then of which `src` modules import each file
(runtime vs `import type`).

| File | Claim | Finding |
| --- | --- | --- |
| `src/glass-mfd.ts` | exercised only by browser checks | Confirmed. No unit test constructs `GlassMfd`. Unit tests that import `dist/glass-pfd.js` load the module through its re-export, and `aux-pages`, `eis`, `pfd-controller`, `trip-planning` import it type-only. The browser checks construct it. |
| `src/afcs-audio.ts` | exercised only by browser checks | Confirmed. Imported only by 3 cases in `test/browser/verify.mjs`; no src module imports it. |
| `src/nxi/mfd.ts` | exercised only by browser checks | Confirmed. One unit test imports `dist/nxi/index.js` (module load only); `NxiMfd` is constructed only in the browser checks. |
| `src/surround.ts` | reached only through controllers, never imported by a test | Confirmed. Imported at runtime by `pfd-controller`, `mfd-controller`, `bezel`, `display-backup`, `glass-pfd`, `glass-mfd`; no test imports it. |
| `src/waypoint-entry.ts` | reached only through controllers, never imported by a test | Confirmed. Imported by `pfd-controller`, `glass-pfd`, `mfd/fpl`, `mfd/windows`. |
| `src/svg/*` (8 files) | "Not exercised anywhere" | **Wrong.** `glass-pfd.ts` imports `svg/eis`, `fpl-pfd`, `nrst-pfd`, `nrst-info-pfd`, `surround-pfd`; `glass-mfd.ts` imports `mfd-pages`, `nav-map`, `surround-mfd`. Six unit test files import `dist/glass-pfd.js`, which loads the PFD set, and the browser checks render both displays from all of them and query their element ids. Their content is exercised to the same degree as `glass-mfd.ts`; only a content-specific check is missing. |

Small inaccuracy: the claim that unit tests import only `turnVector`, `Startup`, `sequencePatch`, `toyFly` from
`glass-pfd.js` misses `unusualAttitude`, `sequenceLeg`, `ADC_START_S`, `AHRS_ALIGN_S` and `import * as main`
(toy-fly). The substance, that the `GlassPfd` class body has no unit test, holds.

## 6. The radio.ts defect and the source-regex tests

### `src/radio.ts:33-36`, `tuneNav` has no reception range

Confirmed. Lines 33-37 loop over every `points` entry of type VOR on the active frequency and keep the nearest, with no
distance limit, no service volume and no line of sight. `src/navdata.ts:96` keeps navaids within
`Math.max(range, 200)` nm, so at a 500 nm map range a 450 nm station is in `points`. Even at 200 nm a station far
outside any VOR service volume is accepted. The result feeds the station ident (line 38), `bearings` (bearing and
distance, line 41), the DME text (`dmeText`) and `centerBearing` (CRS centering). Real callers: `vue/Glass.vue:42` and
`index.html:187`. README line 41 documents "nearest VOR on the frequency", so it is documented behavior and a fidelity
defect, not a contract violation, as the assessment says. No test covers a distant station (`radio.test.mjs` uses
nearby, antimeridian and polar stations).

### The 12 source-regex tests

All 12 listed are real source-text tests: `attitude-heading-failure` 21 and 29 (`src/glass-pfd.ts`, plus generated SVG
structure), `xpdr` 30 (`src/pfd-controller.ts` and `profiles/classic.ts`, plus exported constants), `alerts` 31 (same
two files), `bezel-touch` 88 (`src/display.ts`) and 94 (`src/bezel.ts`), `knob-touch` 194 (`src/bezel.ts`), and
`toy-fly` 46, 60, 86, 102, 107 (`.vue` files).

Missed: `display-ids` 31 regexes `src/display.ts` (bezel lettering CSS); classed regression, so the list should read
13. `toy-fly` 93 reads `dist/afcs.js` text to check the export has no runtime display imports; that is a legitimate
packaging check and fine as requirement.

Class of the 12 in the JSON: 7 requirement, 1 robustness, 4 regression (see bias 5).

## Not checked

- The Pilot's Guides themselves: every "independent" verdict is a traceability judgment, not a page check.
- Tests outside the sample, apart from the scripted scans of notes and citations.
- Criticality ratings (only the tally was recounted).
