# Blind holdout campaign 2

- **Designed by:** a fresh agent that had not seen any earlier defect catalog, gap test or holdout. It was told not to read `verification/defects/`, the gap tests or the Classic-state checks. It wrote the catalog outside the repository (SHA-256 `c169d40e33673dfe329d1f8b6d72a5acbff3e66aca9945d57ebc7d528be19e2b`), without `expect` lists, and was scored detected or not.
- **Run:** once, on 2026-12-15, against the fully integrated stack (`integration/preview`, PR #68, head `01dd14c`), with gates unit, base, integrity and Chromium browser, from a clean baseline.
- **Status:** exposed. From now on it is regression evidence, not blind evidence. Holdout-1's 10/10 is likewise regression evidence only.

| Id | Class | Consequence | Result |
|---|---|---|---|
| H2-01 | boundary | IDENT accepted with the transponder OFF | detected |
| H2-02 | missed reset | a countdown loses its initial time on RESET | detected |
| H2-03 | wrong reversion | when the navigation source changes under an active NAV mode, the AFCS reverts wrongly | **undetected** |
| H2-04 | wrong branch | DPRT no longer snaps the GPS CDI to 0.3 nm | detected |
| H2-05 | stale state | PROC keeps the previous procedure's transition and runway indexes | **undetected** |
| H2-06 | off by one | Hold At Waypoint on the FROM fix does not shift the active leg | detected |
| H2-07 | sign error | NRST bearings apply magnetic variation with the wrong sign | **undetected** |
| H2-08 | off by one | the NAV and COM large knobs wrap one MHz early | detected |
| H2-09 | unit slip | TRACK UP uses the magnetic track as true | detected |
| H2-10 | wrong source | a display failure flags the other unit's radios | detected |
| H2-11 | wrong parent | NXi SVT Back goes to the top level | detected |
| H2-12 | boundary | unusual attitude reads 0 to 360 roll naively | errored on the first run (its anchor text had changed with #63's IFH hysteresis rewrite); re-anchored to the same defect and **detected** |
| H2-13 | missed reset | RST FUEL leaves GAL USED | detected |
| H2-14 | unit slip | Glass.vue passes standard-rate units as degrees per second | **undetected** |
| H2-15 | lifecycle | destroying a PFD that shares a host Startup stops it for the other | detected |

**Result: 11/15 detected, 4 undetected (H2-03, H2-05, H2-07, H2-14).** The original run reported 10/15 plus one error. The error was an anchor that no longer matched, not a detection result.

Gaps exposed:
- AFCS reversion on a source change (which mode, which annunciation).
- PROC selection state when scrolling between procedures.
- Magnetic variation sign in the NRST bearings (only a test with nonzero variation away from symmetric geometry can see it).
- Vue `Glass.vue` turn-rate units (the Vue layer has almost no behavioral tests; see the W0 assessment).

Corrective work: closing tests for these four, written from their sources. Then a new, independently designed holdout 3 for fresh blind evidence.

## Closing tests

Branch `verification/close-gaps-h2`, from `verification/holdout-2`. Tests only: nothing under `src/`, `dist/` or `vue/` changed. Each test was written from the source below and the documented API, not from the catalog's `edits`, and passes on the current code. No candidate defect turned up, so GAPS.md is unchanged. All four are in `test/gaps-holdout-2.test.mjs`.

| Gap | New tests (`gaps-holdout-2.test.mjs :: ...`) | Source of the expected behavior | Inputs chosen to separate right from wrong |
|---|---|---|---|
| H2-03 | `H2-03: a navigation source change under an active NAV mode reverts to ROL, green and steady, wings level, from either bank`; `H2-03: a source change on a captured glideslope also returns the vertical mode to PIT, green and steady`; `H2-03: another VOR tuned under VOR or VAPP: ROL green, wings level, the mode armed again and recaptured`; control `H2-03 control: the mode's own key pressed again holds the bank in ROL ...` | README, Autopilot ("Switching the CDI or tuning another VOR reverts to ROL", "Retuning between a localizer and a VOR is treated as changing source", a retune between two localizers cancels the approach; ROL wings level under 6 degrees, holds to 22; a mode's key pressed again reverts to ROL); `afcs.test.mjs` (after a switch, ROL green and not flashing; after a retune, fd.roll 0) | the aircraft banked 15, -18 and 30 degrees (beyond ROL's 6 degree band, both ways) when the source changes; CDI switches NAV1, NAV2 and GPS each way under VOR, GPS, LOC, BC and VAPP; retunes LOC to VOR, VOR to LOC and LOC to LOC on NAV1 and NAV2; 3 s after, still wings level and nothing recaptured; GS to PIT; the key-press control holds the bank, so wings level is pinned to the reversion. The one `Afcs` serves both profiles' hosts |
| H2-05 | `H2-05: scrolling SELECT APPROACH, ARRIVAL or DEPARTURE opens each procedure on its own first transition and runway`; `H2-05: LOAD? after scrolling loads the new procedure from its first transition (and runway)`; `H2-05: through PROC on the Classic and NXi PFD and MFD, the next arrival opens on its first transition and runway` | Pilot's Guide PROC steps as `ProcFlow` cites them (the lists are the selected procedure's own); the flow's other entries (SELECT, PROC, a new airport, LD APR) open on the first transition and runway (`procedures.test.mjs`, `dp-star.test.mjs`) | three approaches, three departures and three arrivals with transition and runway lists of different names and lengths (2, 3, 4); the last transition and runway picked, then scrolled forward, back and by two; the selected rows, the preview sequence and what LOAD? puts in the plan (and that nothing of the other transitions, runways or the previous procedure is loaded); the PFD window and MFD page on both profiles through PROC, FMS and ENT |
| H2-07 | `H2-07: the expected bearings span the compass, and variation moves them both ways across north`; `H2-07: the Classic and NXi PFD NRST window shows magnetic bearing, true minus east variation`; `H2-07: the Classic and NXi MFD NRST pages show magnetic bearing, true minus east variation` | PHAK (FAA-H-8083-25C) ch. 16, magnetic variation (subtract east, add west); README (`magVar` east positive); `nearest`'s contract (magnetic bearing) | seven points at uneven true bearings (007, 035, 084, 126, 193, 256, 355; none opposite another) computed in the test from the spherical initial course; variation 12.5 E, 9 W, 0, 17 E (007 goes back past 360) and 14 W (355 goes past 0); the PFD NRST window and MFD Nearest Airports, VOR, NDB, Intersections, User WPTS and Frequencies (ARTCC, FSS, WX) on both profiles; 0.05 degree tolerance |
| H2-14 | `H2-14: Glass.vue gives the PFD the kit's turn rate in degrees per second (standard rate is 3), sign kept` | `vue/state.ts` (`FlightState.turnRate`: standard-rate units, 1 = 3 degrees/s right); README and `PfdState.turnRate` (degrees per second, positive right) | 1, -1, 0.5, -2/3, 2, 0, 1/3, -1.5 units, on mount and through the component's watcher; heading checked to pass unconverted |

**How H2-14 runs without Vue.** Vue is an optional peer and is not installed. The test reads `vue/Glass.vue`, takes its `<script setup lang="ts">`, strips the types with the TypeScript dev dependency (`transpileModule`), and runs it with stand-ins: `onMounted`, `onUnmounted`, `ref` and `watch` that record their arguments, `withDefaults`, `defineProps` and `defineEmits` as plain functions, the real `courseReadout` and `tuneNav`, and a `GlassPfd` that records each `set`. It then calls the mount hook and the watcher and reads `turnRate` from what the PFD was given. No runtime dependency and no Vue dev dependency were added. Its limit: it checks the script's logic, not Vue's reactivity or the template.

## Detection, before and after

The `expect` lists of H2-03, H2-05, H2-07 and H2-14 were added (the catalog had none) with the new test names only, in their own commit ("closing tests"); the other eleven entries are unchanged. Runs from a clean baseline each time (Windows 11, Node 26.15.0, Playwright Chromium):

```sh
node verification/defects/run.mjs --catalog verification/defects/holdout-2.json --only H2-03,H2-05,H2-07,H2-14 --gates unit,base,integrity
node verification/defects/run.mjs --catalog verification/defects/holdout-2.json --gates unit,base,integrity,browser
node verification/defects/run.mjs --catalog verification/defects/holdout-1.json --gates unit,base,integrity,browser
node verification/defects/run.mjs --catalog verification/defects/behavioral.json --only B02,B03,B05,B07,B08,B09,B11,B12,B14,B18,B31,B32,B33,B35,B36,B37,B38,B40,B41,B44 --gates unit,base,integrity,browser
node verification/defects/run.mjs --catalog verification/defects/behavioral.json --only <the other 24> --gates unit,base,integrity
```

| ID | Before | After | Caught by (gate: new test) |
|---|---|---|---|
| H2-03 | undetected | detected as intended | unit, base: the first two H2-03 tests (wings level; GS to PIT) |
| H2-05 | undetected | detected as intended | unit, base: all three H2-05 tests |
| H2-07 | undetected | detected as intended | unit, base: the PFD and MFD H2-07 tests |
| H2-14 | undetected | detected as intended | unit, base: the H2-14 test |

In each of the four, every failing test was a new one; no pre-existing test failed.

| Catalog | Before | Now |
|---|---|---|
| holdout-2 (this branch) | 11/15, 4 undetected | **14/15** as intended, 0 undetected; H2-12 is a runner error here, see below |
| holdout-1 | 10/10 as intended | 10/10, nothing regressed |
| behavioral | 43/44, B19 another reason (GAPS.md) | **44/44** as intended (B19 now by `afcs-capture-boundary.test.mjs`, already on this branch's base); nothing regressed |

**H2-12 on this branch.** Its catalog edit was re-anchored to the integrated stack's `unusualAttitude` after #63's IFH hysteresis rewrite. `verification/holdout-2` carries the older function, so the edit matches 0 times here and the runner reports an error, not a detection result. Seeded with the same defect anchored to this branch's code (`Math.abs(mod(roll + 180, 360) - 180) > 65` to `Math.abs(roll) > 65`, a scratch catalog outside the repository), it is detected (unit: `unusual-attitude.test.mjs :: unusual attitude: bank is read the short way round, so 350 is 10° left`), as on the integrated stack. The catalog entry is left as it is: it is right for the integrated stack.

After the runs: `node verification/run.mjs` passes (734 tests, 90 files).

`holdout-2.json` is a protected path; a PR with this branch needs `/approve-verification`.
