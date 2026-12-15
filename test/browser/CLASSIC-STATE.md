# Classic unchanged-state checks

Protective checks for the planned change that makes the Classic PFD (`GlassPfd`, `src/glass-pfd.ts` and what it calls)
and MFD write an SVG attribute only when its value changes. They are meant to fail if that change leaves a cache stale
or loses an update. They read `dist/`, so build first.

```sh
node scripts/browser-check.mjs --page=classic-state.html [--browser=chromium|firefox|webkit]
node scripts/classic-state-baseline.mjs [--record] [--browser=...]   # without --record: report only
```

Files: `test/browser/classic-state.mjs` (the cases), `test/browser/classic-state.html` (runner page),
`test/fixtures/classic-state-baseline.json` (recorded values, one entry per engine), `scripts/classic-state-baseline.mjs`
(writes the fixture only with `--record`). `scripts/browser-check.mjs` gained `--page`, ported unchanged from
`verification/oracles-attitude-vsi` (that branch was not merged here), so the two branches agree on it.
`scripts/browser-check.mjs` and `test/fixtures/**` are protected paths in `verification/policy.json`: a PR with these
files needs the owner's approval.

## The checks (8)

The state sequences: the Classic PFD runs 47 steps, the MFD 15. The PFD's varies pitch, roll alone, slip, heading,
course, `cdiDots` (and past full scale), `cdiSource` NAV1, NAV2, GPS, OFF and back, OAT (both readout formats),
glideslope (low, lost, back), turn rate (both ways, and past 4 deg/s for the arrowhead), `selectedAlt` including null,
`minimums` including null, the inset map's position and points, returns to earlier states, toggles each failure flag
(attitude, heading, air data, nav1) on and off, reversionary on and off, an unusual attitude inside reversionary (VDI
written twice per call with different values), the inset off and on through the bezel, a level attitude (a new
display's first values), destroy and remount, and a final return to the base state. The MFD's varies every EIS pointer,
heading, position, range, the heading failure, the engine at the new display's values, destroy and remount.

1. **Regression pin: Classic PFD** and 2. **Regression pin: Classic MFD.** After each step, for each element the change
   touches (PFD: Horizon, bankPointer, SlipSkid, the glass-ladder clip path, Rose, CDI, NAV1/NAV2/GPS-CDI, OAT, PFD-Map,
   VDI, GS-ILS, the two turn-rate paths in aircraftSymbol, SelectedALT, its text, its bug, the minimums bug; MFD: the 9
   EIS pointers, NavigationMapLegend and its map layer): the `transform`, `d` and `fill` attributes, the inline
   display, the computed fill, whether it renders, and its getBBox box mapped through getScreenCTM into the root svg's
   user units (tolerance 0.05). Compared with the values recorded from the code at
   `origin/verification/w0-baseline` (4c628ae). These are regression pins, not a specification.
3. **Invariant: Classic PFD, same page** and 5. **the same for the MFD.** After every step the whole rendered screen
   (each rendered element's attributes, computed fill, stroke, opacity and visibility, and its text; a hidden subtree
   counts as one entry) equals that of a display freshly mounted and set straight to that step's state. Then one more
   `set({})` must leave it unchanged.
4. **Invariant: Classic PFD, module realms** and 6. **the same for the MFD.** As 3 and 5, but the history display runs
   in one iframe and each step's reference in a fresh iframe of its own, so the reference's modules have drawn nothing
   before it. A cache shared across instances or kept across destroy and remount cannot answer for both sides.
7. **Structural: Classic PFD** and 8. **Structural: Classic MFD.** MutationObserver records per `set({})` with an
   unchanged state, four calls after warming up, asserted equal to today's measured counts:

   | | Chromium | Firefox | WebKit |
   |---|---|---|---|
   | PFD, base state (inset on) | 23 | 23 | 23 |
   | PFD, unusual attitude in reversionary, no glideslope | 30 | 30 | 30 |
   | MFD, base state | 11 | 11 | 11 |

   **When the optimization lands, replace these expected counts with zero** (the comment in `classic-state.mjs` says
   so). The pins and invariants should then pass unchanged: re-record the pins only if a rendering change is intended.

The invariants compare two things loosely, both pre-existing behavior (see Findings): the CDI's rotation center (its
angle is still compared) and the center of a 0.05 degree text-glide rotation (it moves nothing by more than a thousandth
of a pixel). The pins compare both exactly.

## Results on the current code

All 8 pass in Chromium, Firefox and WebKit (Playwright 1.66), twice in a row each.

## Sensitivity

Each mutant was applied to `src/glass-pfd.ts` in a scratch copy outside the repository, built with `tsc`, and run
through `browser-check --page=classic-state.html` in all three engines. Neither mutant is committed.

**A: skip the horizon transform when only roll changes.** In `updateAI`:

```ts
if (pitch !== (this as any).lastPitch) this.p.tf("Horizon", { ty: pitch * 6.849, rot: -roll, glide: true, center: [459, 282.8 - 6.849 * pitch] });
(this as any).lastPitch = pitch;
```

**B: a write-if-changed cache that never invalidates on remount** (module level, keyed by element name):

```ts
const HORIZON_WRITTEN = new Map<string, string>();
// in updateAI:
const key = `${pitch} ${roll}`;
if (HORIZON_WRITTEN.get("Horizon") !== key) this.p.tf("Horizon", { ty: pitch * 6.849, rot: -roll, glide: true, center: [459, 282.8 - 6.849 * pitch] });
HORIZON_WRITTEN.set("Horizon", key);
```

| Check | A (all three engines) | B (all three engines) |
|---|---|---|
| 1 Pin PFD | FAIL: 82 pinned values (83 in WebKit), first at step 2 "roll left": Horizon transform `rotate(0.05 ...)`, want `rotate(15 ...)`; the ladder clip with it | FAIL: 3 pinned values at step 44 "destroy and remount": Horizon transform null (never written), want `rotate(0.05 459 282.8)`; its box and the ladder clip |
| 2 Pin MFD | pass (not affected) | pass (not affected) |
| 3 Invariant PFD, same page | FAIL at step 2 | FAIL at step 43 (the fresh reference is the one left wrong: its first draw hits the cache the history left) |
| 4 Invariant PFD, realms | FAIL at step 2 | FAIL at step 44 "destroy and remount" |
| 5, 6 Invariants MFD | pass (not affected) | pass (not affected) |
| 7 Structural PFD | FAIL: 22 and 29 records, baseline 23 and 30 | FAIL: 22 and 29, baseline 23 and 30 |
| 8 Structural MFD | pass | pass |

Totals: A fails 4 of 8 in each engine, B fails 4 of 8 in each engine; every failure is in a PFD check, as both mutants
touch only the PFD. The structural check fails for any change in write count, so it is not evidence of a bug by itself;
after the optimization it becomes the check that the writes stopped.

## Findings (pre-existing, not caused by the planned change)

- **CDI rotation center depends on history.** `Page.tf` caches an element's rotation center (its bbox center) the first
  time it rotates without an explicit center. The CDI group's box depends on which course pointer is showing then, so
  after the first non-zero CDI rotation with NAV1 selected, NAV2 rotates about (459.5, 586.5) where a fresh display
  rotates about (459.5, 585). Found by invariant 3; the invariants compare the CDI's angle only.
- **A display measures before its own font face is ready.** Each display declares its own `@font-face`. A display
  mounted with no other display on the page measures in its constructor and first `set()` before that face is usable:
  map label boxes (19.8 high in the fallback font against 26.3), rotation centers of glide text, and in WebKit the
  reversionary layout (OAT moved to y -237.04 instead of -233.17). WebKit measured every new PFD's reversionary layout
  with the fallback font in a probe, even with another display mounted. Map labels correct themselves on the next
  redraw; the constructor's measurements stay. The harness keeps a display of the other kind mounted off screen in every
  document and lets each new display's font settle before its first `set()`, so these do not make the checks flaky.

## Platforms (2026-12-15)

Text geometry depends on the platform's fonts, so a pin recorded on Windows does not match Linux, where CI runs (89.01 vs 89.38 px for a text box). The fixture is keyed by platform and engine (`win32-chromium`, `linux-chromium`, and so on). The Linux entries were recorded in `mcr.microsoft.com/playwright:v1.66.0-noble`, the image family CI uses. A local run checks its own platform's entry. The page can take minutes in Linux WebKit, so `browser-check.mjs` waits up to 300 s for a page.
