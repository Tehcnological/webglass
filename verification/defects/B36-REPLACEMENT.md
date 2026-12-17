# B36: replacing the source-text pin with behavioral checks (for owner approval)

Status: proposed. Nothing is removed until the owner approves.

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

## Proposed change (not made)

Remove the three `src/glass-pfd.ts` regex assertions from `test/attitude-heading-failure.test.mjs` ("a heading failure hides the heading readout and the rose's labels"). Keep its art checks, which read the compiled SVG (`dist/svg/pfd.js`) rather than the TypeScript source: the rose's labels are text and its ticks are paths. The attitude pin (`this.p.show("Horizon", !failed.attitude)`) stays. No behavioral oracle checks the blacked-out horizon yet, so replacing that pin would need its own check and its own seeded defect first.

## Rerun

Commit 85172f3 (every planned contract registered, field associations tightened, observation fixes in), 2026-12-16:

- Semantic self-test (`node verification/defects/run.mjs --catalog verification/defects/semantic.json --gates semantic`): clean baseline; S01 to S08 detected as intended (S06, S07, S08 by SEM-PFD); controls C01 to C04 clean; no false alarms, no errors.
- Qualification (`qualify.mjs --mode qualify`): valid; every registered contract passes in Chromium, Firefox and WebKit (SEM-PFD 10/10 in each), with 126 recorded, unresolved findings relied on (none of them on FAIL-HDG).

On this evidence the behavioral checks are qualified. Removing the three source-text assertions is the owner's decision.
