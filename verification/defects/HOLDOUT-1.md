# Blind holdout campaign 1

- **Designed by:** the agent that designed the behavioral catalog (`behavioral.json`), at the same time, and kept outside the repository (SHA-256 `9a672dffc8c7ca2a33c1feb74b9f7755fcceb8957a7089f9909c928d4514d182`).
- **Never seen by:** the agent that closed the behavioral gaps (#60), nor by anyone writing tests.
- **Run:** once, on 2026-12-15, against branch `verification/close-gaps-b` at `5fc17ce`, with gates unit, base, integrity and browser (Chromium), from a clean baseline.
- **Status:** now exposed. From here on it is ordinary regression evidence, not blind evidence. A future blind campaign needs a new, independently designed set.

| Id | Class | Consequence | Result | Detected by |
|---|---|---|---|---|
| H01 | state transition | VFR forgets the code it replaced | detected as intended | `xpdr.test.mjs` VFR sets 1200, and again restores the code it replaced |
| H02 | frequency tuning | COM inner knob steps 50 kHz | detected as intended | `bezel.test.mjs` frequencies wrap within their band |
| H03 | lost or misrouted input | ALT inner and outer knobs swapped | detected as intended | `bezel.test.mjs` heading, course, baro, altitude |
| H04 | sign error | FLC NOSE UP raises the reference | detected as intended | `afcs.test.mjs` FLC: NOSE UP slows the reference 1 kt |
| H05 | sign error | BC steers with front-course sense | **undetected** | none |
| H06 | units | Bank limit computed in radians, used as degrees | detected as intended | `afcs.test.mjs` HDG: no more than standard rate |
| H07 | display limit | Glideslope shown to 117 degrees off course, not 107 | detected as intended | `glide.test.mjs` Nav III fig. 2-11 |
| H08 | units | Sub-nautical-mile ranges read in feet wrongly | detected as intended | `map-range.test.mjs` the trainer's 28 ranges |
| H09 | lifecycle leak | Surround destroy leaves the NAV volume timer running | **undetected** | none |
| H10 | flight plan | Cancel Direct-To skips the plan's first leg | detected, another reason | only a generic runner failure (`node --test` exited 1), with no named test |

**Result: 7/10 detected as intended, 2 undetected, 1 for another reason.**

Gaps exposed:
- **Back-course steering sense in the AFCS** (H05): no test flies a back course.
- **Teardown of the surround's timers** (H09): the destroy tests don't touch the NAV volume first.
- **Cancel Direct-To resumption** (H10): its failure surfaces only as a runner error, so the test that should name it is missing or crashes before reporting.

Corrective work: closing tests for H05, H09 and H10, from the consequences above. After that, these three count only as regression evidence.

## Closing tests

Branch `verification/close-gaps-h`, from `verification/close-gaps-b`. Tests only: nothing under `src/`, `dist/` or `vue/` changed. Each test was written from the source below and the documented API, not from the catalog's `edits`, and passes on the current code. No candidate defect turned up.

| Gap | New test | Source of the expected behavior | Inputs chosen to separate right from wrong |
|---|---|---|---|
| H05 | `gaps-holdout-1.test.mjs :: BC: the flight director banks toward the back course, needle sense reversed from LOC, either side, on NAV1 and NAV2`; `... BC: on the back course centerline it tracks the reciprocal of the front course ...`; `... BC: flown on its flight director, the aircraft converges on the back course from either side, on NAV1 and NAV2` | Nav III AFCS, Back Course Mode (the selected course is the front course; p.465's capture window, as `gaps-heading.test.mjs` cites); IFH (FAA-H-8083-15B) ch. 9, back-course reverse sensing; README / `PfdState.cdiDots` ("positive is course to the right") | front courses 090, 350 and 005; +-0.3, +-0.6 and +-2 dots; NAV1 and NAV2 both on localizers; LOC on the front course as the control (opposite bank); 20 degrees either side of the reciprocal; 240 s closed loop with `toyFly` from +-0.9 dots. The one `Afcs` serves both profiles' hosts |
| H09 | browser `Gaps H09: destroy() leaves no timer, interval, frame or listener running, NAV and COM volume timers included, on the Classic and NXi PFD and MFD` (`test/browser/gaps.mjs`) | `destroy()` ("Stops the clock. Call when the display is removed"); `PfdState.navVolume` (a change shows for 2 s); the destroy contract in `nxi-behavior-isolation.test.mjs` | each display built with alignment running and its bezel on, NAV and COM volumes changed (the Classic 2 s timers checked to have started), then destroyed; pending timeouts, intervals, frames and live listeners on window, document or connected elements counted per display, then 2.5 s on the real clock with any late callback noted |
| H10 | `gaps-holdout-1.test.mjs :: Cancel Direct-To NAV resumes the plan's first leg when it is the closest, and each later leg the same way`; `... Cancel Direct-To NAV from the DIRECT TO window resumes the first leg on the Classic and NXi PFD and MFD` | Nav III p.192 (README: "Cancel Direct-To NAV resumes the nearest leg"; README MENU: "the flight plan resumes on the leg closest to the aircraft") | abeam each of three legs and short of the first waypoint, from a direct-to on each leg; a two-waypoint plan; DTO, MENU, ENT on the PFD and MFD of both profiles, with the plan kept |

**Why H10 read as "only a generic runner failure".** No test file crashed. With the defect seeded, two named tests fail (`longitude.test.mjs :: a remote date-line leg stays eligible ...` and `navigation.test.mjs :: off-plan diversion and cancellation switch all navigation fields together`), and they were in the runner's `failures`. But no test checked resumption on the first leg (`direct-to.test.mjs :: cancel direct-to resumes the plan on the closest leg` resumes leg 2), so the `expect` matched nothing, and the console line printed `failures[0]`, which is always the unit gate's own `runner: node --test exited 1`. Fixes to the evidence: the missing tests above, and `run.mjs` now prints a named failing test ahead of that runner line.

## Detection, before and after

The `expect` lists of H05, H09 and H10 were extended only by adding the new test names, in their own commit ("closing tests"). Runs from a clean baseline each time (Windows 11, Node 26.15.0, Playwright Chromium):

```sh
node verification/defects/run.mjs --catalog verification/defects/holdout-1.json --only H05,H09,H10 --gates unit,base,integrity,browser
node verification/defects/run.mjs --catalog verification/defects/holdout-1.json --gates unit,base,integrity,browser
node verification/defects/run.mjs --catalog verification/defects/behavioral.json --only B02,B03,B05,B07,B08,B09,B11,B12,B14,B18,B31,B32,B33,B35,B36,B37,B38,B40,B41,B44 --gates unit,base,integrity,browser
node verification/defects/run.mjs --catalog verification/defects/behavioral.json --only <the other 24> --gates unit,base,integrity
```

| ID | Before | After | Caught by (gate: new test) |
|---|---|---|---|
| H05 | undetected | detected as intended | unit, base: both BC sense tests (the centerline test passes with this defect: it pins the reciprocal, a different mistake) |
| H09 | undetected | detected as intended | browser: Gaps H09 ("Classic PFD: still pending after destroy(): timeout 2000 ms") |
| H10 | another reason | detected as intended | unit, base: both Cancel Direct-To NAV tests, alongside the two existing ones above |

| Catalog | Before | Now |
|---|---|---|
| holdout-1 | 7/10 as intended, 2 undetected, 1 another reason | **10/10** as intended |
| behavioral | 43/44 as intended, B19 another reason (GAPS.md) | 43/44, B19 another reason, the same tests; nothing regressed |

After the runs: `node verification/run.mjs` passes (720 tests, 87 files), and Chromium passes `gaps.html` 6/6.

The H09 case runs in the seeded-defect runner's browser gate, not in CI: as GAPS.md notes for the other gap cases, adding `gaps.html` to CI is an owner decision (protected paths). `holdout-1.json` and `run.mjs` are protected too; a PR with this branch needs `/approve-verification`.
