# Resuming WebGlass

Development paused on 2026-12-17, after release 0.2.0, and resumed on 2026-12-29 with a reconciliation (below) and release 0.3.0. This page is the starting point for picking work up: what state everything is in, what is waiting on the owner, and what to do first.

## State at the pause

- **main** has everything through #85: the verification stack (#49 to #83) and the 34 production fixes from the semantic findings, plus one fix found in the release smoke run (the Classic engine strip's pointer visibility). CI passes on main.
- **Release 0.2.0** is tagged `v0.2.0`. CHANGELOG.md has its notes and known limitations.
- **Checks to rerun first.** All pass at the pause.
  - `npm test`
  - `node verification/run.mjs`
  - `node scripts/browser-check.mjs --browser=<chromium|firefox|webkit> --page=<index|gaps|oracle|classic-state>.html`
  - `node verification/oracles/semantic/qualify.mjs --mode gate --browsers chromium,firefox,webkit` (the semantic contracts)
- **Decision record:** `verification/ROUND-3-DECISION.md`.
- **Findings and backlog:** `verification/findings/RECONCILIATION.md` (dispositions) and `LEDGER.md` (each finding's source, expected, current and correction).

## Owner decisions in force (2026-12-17)

- The B36 replacement is approved and done: behavioral checks replace the source-text pin (`verification/defects/B36-REPLACEMENT.md`).
- The eight invalid-program (startup-failure) mutants are excluded from the mutation denominators, with the sensitivity analysis kept (`verification/mutation/STARTUP-FAILURES.md`).
- The five proposed equivalent mutants stay **unapproved**, so they count as survivors (`verification/mutation/proposed-equivalents.json`).
- NXi engine colours and markings stay as they are until the conflicting references are reconciled.
- Round 3 mutation completion and the mutation objectives (95% critical, 90% overall) are **deferred**: not waived, and not passed.
- Holdout-5 stays at its first-run result, 13/15.

## Waiting on the owner

1. **NXi engine strip references** (disputed SEM-E8, E9, E10, E20, E21, E22). The Nav III readout-colour rule and the NXi guide's figures disagree. Choose the authority, then fix or close.
2. **Other disputed findings:**
   - FPL-F16: NXi wide-view ETA format.
   - SEM-F6: intersection reference VOR bearing direction.
   - SEM-P3: course pointer over the source label.
   - SEM-E19: Classic band markings against POH Figure 2-3.
3. **The five proposed equivalent mutants.**
4. **The mutation campaign** (below): finish Round 3 at its frozen inputs, or start a fresh campaign on main.

## Backlog, in suggested order

1. **Wrong-value findings** (CHANGELOG 0.2.0, "Known limitations"): MAP-F1, SEM-E1, SEM-E11, SEM-AUX-F1, SEM-AUX-F2, SEM-AUX-F24, MAP-F4 to F11 and F14.
2. **The other unresolved findings** in `RECONCILIATION.md`, mostly formats and presentation.
3. The three minor items from the 0.2.0 release review are fixed (CHANGELOG 0.3.0).
4. **Open verification items:** at 85172f3, the waivers of six findings never fired, and the cause is not established: SEM-AUX-F9, FPL-F14, FPL-F16 and MAP-F5 (still open), and SEM-AUX-F25 and F26 (since fixed). Two more have a confirmed cause: their check was never called. See `RECONCILIATION.md`, "Dormant".
5. **Dev dependency advisories:** six moderate Dependabot alerts, all in development tooling (glob, minimatch, qs, via Stryker and Playwright). `npm audit --omit=dev` finds none.
6. **CI:** `verification/integrity` fails at startup on `pull_request_target`, cause unknown (the Actions policy allows all actions). It does run on the owner's `/approve-verification` comment and on pushes to main.
7. **Tooling:** `qualify.mjs --report` writes `report.findings` before computing it, so the field is always empty. Read `unresolved[].findings` until that is fixed.

## Mutation campaign (deferred)

Round 3 has **no complete measurement**. Do not quote partial counts as a score. The last complete measurement is Round 2: 48.14% overall (14,172 of 29,440) and 48.52% critical.

**Scope.** Round 3's inputs are frozen at b9b767d (inventory `6f0f125b7c0043b4`): 29,447 mutants in 86 files.

**What ran.**
- **Node phase:** complete, 15 shards.
  - Killed 12,001
  - Survived 8,359
  - NoCoverage 8,906
  - Timeout 173
  - RuntimeError 8 (the invalid programs, excluded)
- **Browser phase, tier A** (the mutants no node test reaches; 7 shards):
  - Shard 1 ran twice. Its second attempt's report is kept: 1,581 mutants: Killed 772, Survived 491, NoCoverage 313, Timeout 5. Stryker finished every mutant ("Done in 345 minutes"); the timeouts have not been rechecked.
  - Shards 2 to 7 never ran.
- **Browser phase, tier B** (node survivors, rerun in browsers; 7 shards): never ran.

**Why it stopped.**
- The runner was started through WMI (`Win32_Process.Create`) so it would outlive the agent session. That gives it no PATH.
- On Windows, Stryker stops its test-runner processes with `taskkill`, and without PATH it could not find it. Every Stryker run tested all its mutants and wrote its report, then threw while shutting down its workers and exited 1.
- `campaign.mjs` treats exit 1 as a failed shard. It retries once at half the workers, deleting the earlier partial report first, so the first attempt's 180-minute result was lost.
- Each worker recycle also left the old worker process running.
- On 2026-12-17 the runner was stopped after the second attempt's report was written and before shard 2 began. Only its own process tree (cmd 17548) was stopped. Shard 2 would have failed the same way.

**Where the results are.**
- `verification/mutation/reports/campaign-6f0f125b7c0043b4/` in the main checkout (gitignored), copied from the session scratchpad. It contains:
  - `inventory.json`
  - the 15 node shard reports `node-000.json` to `node-014.json`
  - `browser-targets.json` and the shard mutate lists
  - `browser-000.attempt2.json`, shard 1's report from its second attempt
  - `run.log`, `run-attempt0-nopath.log`, `PROVENANCE.md`, `resume.cmd`
- `verification/mutation/PROGRESS-3.md` and `ROUND-3-DECISION.md` (sections 1 and 8) record the history.

**To resume.** Choose one:
1. **Finish Round 3 at its frozen inputs.**
   - Check out b9b767d in a worktree and copy the campaign folder into its `verification/mutation/reports/`.
   - Run from a normal shell, or give the runner a PATH that includes `C:\Windows\System32` so `taskkill` resolves. The PATH line in `resume.cmd` is garbled: fix it before using it.
   - `node verification/mutation/campaign.mjs --phase all --max-workers 8` reuses the 15 node shards.
   - Shard 1 runs again unless the owner accepts promoting `browser-000.attempt2.json` to `browser-000.json`. Stryker finished all of that shard's mutants; only the worker shutdown failed. That decision is the owner's.
   - At about 3 hours per browser shard on this machine, the 14 browser shards take about 40 to 50 hours.
   - Then run `node verification/mutation/campaign-report.mjs` and the quiet-machine timeout recheck it describes.
2. **Start a new campaign on main.** The inputs have changed (the 34 fixes and the verification work), so the inventory hash changes and nothing is reused. This measures what was released.

## Reconciliation of 2026-12-29

Every pull request left open at the pause, and every branch with commits not on main, was compared with main.

- **Integrated:** #64 and #80 (research documents), #77 (test and evidence), #79 (evidence for SEM-E19; the owner's decision is still open), the 14 test files of #70.
- **Superseded, already on main:** #61 and #62 (main has the same change, renamed), #71 (contained in #78).
- **Waiting on the owner:** #76, and #70's `PROGRESS-1.md`. They add files under `verification/defects/` and `verification/mutation/`, which only the owner approves. #70's 24 proposed equivalents point at old line numbers and are not integrated.
- **Deferred:** #78, the VOR propagation prototype. Research code and 1.7 MB of evidence that no display uses.
- **Local branches:** the ten unpushed `t3/*` fix branches and `worktree-agent-afc091c4bf118273f` are on main in later form (their tests, or their successors, pass there). `trainer-map`'s range ladder was replaced by the trainer's own 28 ranges. Nothing was deleted.

## Constraints that still bind

- GPL-2.0-or-later and FlightGear attribution (NOTICE.md). No runtime dependencies.
- `dist/` and `src/svg/` stay committed and current.
- Simulation and training only, not for navigation. Not affiliated with Garmin.
- Never change instrumentready.com from this repo. Its pin is its own decision.
- The human approval boundary for verification evidence: only the owner approves a change the integrity check flags (`/approve-verification <sha>` or an owner review on that head).
