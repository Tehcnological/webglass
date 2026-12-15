# Baseline

Immutable baseline: `8948fb012c0f30c8c4f8289b4727938f87ce1900` on `main`, "NXi softkeys follow the 172's guide". Every later measurement compares against this commit.

Sentry Bridge reference: PR #42, branch `verification/adversarial-baseline`, commit `a9cf0804db421da99307f2c026e99de704bb3ced`. This was still the PR head on 2026-12-14.

## Build and tests

- `npm test`: tsc, then 671 node:test tests in 79 files. 671 pass, 0 skipped, 0 todo.
- `verification/run.mjs` (fail-closed): passes. Every statically named test appears in the run.
- `npm run build` reproduces the committed `dist/` and `src/svg/`. That is the existing CI check, unchanged.

## Browser checks (test/browser/verify.mjs, 23 checks)

These checks existed but never ran in CI. At baseline, under Playwright:

| Browser | Passed | Failing at baseline |
|---|---|---|
| Chromium 160 | 23/23 | none |
| Firefox (Playwright 1.66) | 20/23 | two AFCS audio checks; "Classic tapes: six-second trends, limits, rolling ink and negative altitude" (line 487, trend length vs tick spacing, tolerance 0.001) |
| WebKit 27.2 | 19/23 | three AFCS audio checks; "Classic ADC: invalid tapes stay blank through updates and recover independently" (line 566, element visibility) |

None of these is adjudicated yet. The audio checks use `OfflineAudioContext.suspend()` scheduling, which Firefox and WebKit implement differently, so they may be test portability problems rather than product defects. The tape and ADC checks measure rendered geometry and visibility, so they may be real cross-engine defects. They are listed under `known_browser_failures` in the policy. Any other failure fails the run.

The harness found one problem of its own: the cockpit checks load the demo at `/` and need a server that serves `index.html` for a directory. `scripts/serve.mjs` does.

## Performance

Raw data is in `bench/results/baseline-8948fb0.json`; reproduce it with `node scripts/bench.mjs`. Environment: Windows 11, AMD Ryzen 7 7800X3D (16 threads), Chromium 160 headless shell, 1x CPU, viewport 1700x1000, DPR 1. The run covers one machine and one pass, so variance has not been measured yet; the nightly tier adds repeated runs. Display refresh caps frame intervals at about 16.7 ms.

Workload: frame-indexed flight state (pitch, roll, tapes, heading, CDI, glideslope, a bearing), a moving MFD map at 10 nm, and a seeded synthetic dataset of 200 or 5000 points. "Idle" repeats one state on every frame.

| Profile | Scenario | set() ms p50 / p95 / p99 | frame ms p95 / p99 | task ms per frame | layout+style ms per frame | mutation records per frame p50 / max | DOM nodes |
|---|---|---|---|---|---|---|---|
| classic | idle-pfd | 0.20 / 0.40 / 0.60 | 16.8 / 16.8 | 2.15 | 0.63 | 14 / 96 | 2604 |
| classic | idle-dual | 0.40 / 0.60 / 0.80 | 16.8 / 16.8 | 3.01 | 0.57 | 25 / 107 | 5408 |
| classic | flight-pfd | 0.30 / 0.40 / 0.50 | 16.8 / 16.8 | 2.13 | 0.34 | 21 / 95 | 2604 |
| classic | flight-dual | 0.40 / 0.70 / 0.80 | 16.8 / 16.8 | 3.89 | 0.48 | 41 / 115 | 5408 |
| classic | flight-dual-dense (5000 pts) | 1.50 / 2.10 / 7.10 | 16.8 / 16.8 | 6.55 | 0.81 | 183 / 259 | 6111 |
| nxi | idle-pfd | 0.30 / 0.40 / 0.50 | 16.8 / 16.8 | 0.54 | 0.09 | 0 / 3 | 1094 |
| nxi | idle-dual | 0.60 / 0.80 / 0.90 | 16.7 / 16.8 | 0.97 | 0.13 | 0 / 3 | 2190 |
| nxi | flight-pfd | 0.60 / 1.10 / 4.40 | 16.7 / 16.8 | 1.93 | 0.44 | 3 / 4 | 1090 |
| nxi | flight-dual | 1.10 / 1.60 / 1.80 | 16.8 / 16.8 | 4.67 | 0.86 | 3 / 5 | 2186 |
| nxi | flight-dual-dense (5000 pts) | 11.40 / 14.60 / 27.20 | 33.4 / 33.5 | 22.78 | 5.51 | 4 / 5 | 3999 |

Mount: classic p50 78 ms per display (the first mount in a page is about 180 ms: fonts and SVG parse), NXi p50 6.4 ms. After 20 mount and destroy cycles, both profiles return to 18 nodes and 13 listeners in the page. No leak shows at this resolution.

"Task ms per frame" is CDP `TaskDuration` divided by frames. It includes the benchmark's own loop. CDP `ScriptDuration` reads near zero for rAF-driven work in this headless build, so per-call script time comes from the `set()` timings instead.

> **Correction (2026-12-15):** this table is one run made while other work was using the machine. A 5-run measurement on an idle machine (`bench/PERFORMANCE.md`, "Variance and the first A/B") does not reproduce the NXi dense frame p95 of 33 ms: it is 16.8 ms, with 13.7 ms of task time per frame. Item 1 below overstates the problem; the other items hold.

### What the baseline already shows

1. **NXi with a dense dataset misses 60 FPS.** At 5000 points, `set()` p95 is 14.6 ms, frame p95 is 33 ms (every other frame dropped), and layout plus style takes 5.5 ms per frame. The NXi map layer is regenerated as markup and reparsed whenever the aircraft moves.
2. **Classic writes DOM with unchanged state.** With an identical state on every frame, the classic PFD rewrites 13 attributes per `set()`: horizon, bank pointer, slip, ladder, rose, CDI, NAV1 CDI, OAT, PFD map transforms, VDI style twice, aircraft symbol `d` twice, selected altitude fill. That fails the "zero unnecessary mutations" objective. The idle gate pins it at its baseline value (25 records per frame, dual display) until it is fixed, then the threshold drops.
3. **Classic dense map mutation volume.** 183 mutation records per frame at 5000 points, but `set()` stays at about 2 ms p95, so the existing label-batching cache is effective.

## Test evidence classification

An independent assessment agent wrote [W0-ASSESSMENT.md](W0-ASSESSMENT.md) and `test-inventory.draft.json`; it did not write the tests. A second independent agent audited 83 sampled tests and agreed on 88%. Its corrections are applied. Totals over 683 tests (671 node:test plus 23 browser cases, counted statically):

| Class | Tests | Assertions |
|---|---|---|
| Regression pin | 294 | 1248 |
| Robustness | 180 | 572 |
| Independent | 164 | 793 |
| Requirement | 42 | 135 |
| Consistency | 3 | 15 |

- Of the independent tests, 68 cite a specific page, figure or table, 68 name a guide section without a page, and 27 rest on independent math or FAA data. About a third mix in values only the trainer or the code could supply.
- Weakest areas: attitude has no independent evidence on either profile, VSI has none, and the tapes have one test. GPS CDI scaling is regression-only, and one of its tests recomputes the code's own formula.
- Exercised only by the browser checks (now in CI): the classic PFD and MFD rendering classes, `src/mfd/fg1000/*`, `nxi/mfd.ts`, `afcs-audio.ts`. The generated `src/svg/*` files are exercised through the displays, but nothing checks their content directly.
- Thirteen tests check behavior by regex over the TypeScript source or the `.vue` files. They are now regression pins. They are listed in the assessment.
- One existing behavior to adjudicate: `tuneNav` (`src/radio.ts:33`) has no reception range, so a VOR hundreds of nm away gives a live bearing, DME and course. README documents this, so it is a recorded approximation, not an unknown defect. It stays as is until the owner decides.
