# B36: replacing the source-text pin with behavioral checks (for owner approval)

Status: done. The owner approved the removal on condition that the behavioral checks are shown to subsume the three assertions first (2026-12-17). The demonstration below met that condition, and the assertions were then removed.

## What B36 is

Behavioral catalog defect B36 (`behavioral.json`, `BEHAVIORAL.md`): with a heading failure, the Classic PFD's compass rose keeps its labels, so it still looks usable. In round 1 it was caught only by a source-text pin. `test/attitude-heading-failure.test.mjs` regex-matches lines of `src/glass-pfd.ts`:

- `this.p.show("HDG-text", !failed.heading)`
- `for (const t of this.roseLabels) setStyle(t, "display", failed.heading ? "none" : "inline")`
- `this.roseLabels = [...this.p.el("Marks")!.querySelectorAll<SVGElement>("text")]`

The same pin style covers the attitude failure (`this.p.show("Horizon", !failed.attitude)`). A pin like this fails on a refactor that keeps the behavior, and passes a bug that is written differently but means the same.

## The proposed replacement

Three behavioral checks render the failure and read what is on the screen. None of them reads the source.

1. **`test/browser/gaps.mjs`, "Gaps B36"**: with a Classic heading failure, the rose keeps its graduations and loses its cardinal and numeric labels. This runs in Chromium, Firefox and WebKit.
2. **SEM-PFD FAIL-HDG** (`verification/oracles/semantic/contracts/pfd.mjs`, registered): with a heading failure, no rose labels are legible (Classic), no legible heading reading sits level with a HDG, CRS, DTK or BRG label, and the course pointer stands straight up. This holds while the heading changes during the failure, and the instruments recover with new values. It is checked on both profiles in three engines. The contract has no separate attitude assertion; FAIL-ISOLATE and the attitude readings cover the other instruments.
3. **Semantic self-test** (`verification/defects/semantic.json`): seeded defects S06 (B36 itself: the rose keeps its labels), S07 (the rose keeps turning with the invalid heading) and S08 (the course pointer keeps turning). The semantic gate must detect each one, and the negative controls C01 to C04 must stay clean.

## Qualification evidence

| Check | Result |
| --- | --- |
| Semantic self-test, all defects (S01 to S08) | 8/8 detected, controls 4/4 clean, clean baseline (run of 2026-12-16, before the field-association and EIS changes). A rerun against the current oracles is recorded below. |
| S06, S07, S08 | detected by SEM-PFD in Chromium (gate mode) |
| SEM-PFD in three engines | 10/10 cases, Chromium, Firefox, WebKit |
| Gaps B36 browser case | passes in three engines on the unaltered display |

Rerun against the current oracles: see "Rerun" below.

## The change

Remove the three `src/glass-pfd.ts` regex assertions from `test/attitude-heading-failure.test.mjs` ("a heading failure hides the heading readout and the rose's labels"). Keep its art checks, which read the compiled SVG (`dist/svg/pfd.js`) rather than the TypeScript source: the rose's labels are text and its ticks are paths. The attitude pin (`this.p.show("Horizon", !failed.attitude)`) stays. No behavioral oracle checks the blacked-out horizon yet, so replacing that pin would need its own check and its own seeded defect first.

## Rerun

Commit 85172f3 (every planned contract registered, field associations tightened, observation fixes in), 2026-12-16:

- Semantic self-test (`node verification/defects/run.mjs --catalog verification/defects/semantic.json --gates semantic`): clean baseline; S01 to S08 detected as intended (S06, S07, S08 by SEM-PFD); controls C01 to C04 clean; no false alarms, no errors.
- Qualification (`qualify.mjs --mode qualify`): valid; every registered contract passes in Chromium, Firefox and WebKit (SEM-PFD 10/10 in each), with 126 recorded, unresolved findings relied on (none of them on FAIL-HDG).

On this evidence the behavioral checks were qualified. The owner's conditional approval required the subsumption demonstration below before removal.

## Subsumption demonstration (2026-12-17, before the removal)

Catalog `b36-subsumption.json`: 7 defects, each a behavior change to one pinned line (or the code behind it), and 3 controls, each a rewrite of a pinned line that changes nothing displayed. Report files are in `b36-subsumption-reports/`.

| Run | Tree | Gates | Defects detected | Controls clean |
| --- | --- | --- | --- | --- |
| 1 | pin present | unit | 7/7, all by the pin | 0/3: the pin fails every behavior-preserving rewrite (K1, K2, K3) |
| 2 | pin removed | unit, browser, semantic | 6/7: **V6 undetected** (heading readout hidden on an attitude failure with heading valid) | 3/3 |
| 3 | pin removed, V6 closed | unit, browser, semantic | **7/7** | **3/3** |

V6 was a behavior change only the pin caught. It was closed by extending "Gaps B36" (`test/browser/gaps.mjs`) with what the display must keep on an attitude failure alone: the heading readout above the rose, its value, and all twelve rose labels. That case passes on the unaltered display in Chromium, Firefox and WebKit (16/16 each).

Detection by defect in run 3: V1 to V6 by "Gaps B36" (browser), V7 (stale readout kept during a heading failure) by SEM-PFD. Every behavior change the pin detected is detected without it, and the three rewrites the pin rejected now pass: the behavioral checks subsume the assertions.

Removed: the three `src/glass-pfd.ts` regex assertions. The test is renamed "the rose's labels are text and its ticks paths, and the heading readout exists" and keeps its art checks. FAIL-002 in `verification/requirements.json` now traces the renamed test, the Classic HSI case and Gaps B36; its exception no longer says a source-text test is the only evidence. The attitude pin (`this.p.show("Horizon", !failed.attitude)`) stays, as above.

The integrity workflow treats a change to a protected test as needing the owner's review; that review is the owner's, on the PR.
