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
