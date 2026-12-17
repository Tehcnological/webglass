# Round 3 verification: decision package

For the owner's verification decision on #83 (verification) and #85 (production fixes). Both stay drafts until the owner decides. Nothing here approves, merges or releases anything.

**Closed on 2026-12-17.** The owner decided (section 8): #83 and #85 are merged, release 0.2.0 is prepared, and the mutation campaign is deferred.

Status on 2026-12-17: everything in Round 3 is closed except the full mutation campaign, which is running (section 1). Its scores go into section 1 when it finishes; nothing else in this package depends on them.

## 0. Summary

| Item | Status | Evidence |
| --- | --- | --- |
| Full Round 3 mutation campaign | **Deferred** (owner, 2026-12-17). Node phase complete; browser shard 1 of 14 complete; results kept | Sections 1 and 8 |
| Startup-failure (RuntimeError) mutants | Closed: all 8 reproduced, dispositions recorded | `mutation/STARTUP-FAILURES.md` |
| B36 replacement | Closed: subsumption shown (7/7, controls 3/3), then removed | `defects/B36-REPLACEMENT.md` |
| NXi engine colours and markings | Preserved unchanged; 6 findings recorded as disputed | Section 4 |
| Findings reconciliation | Closed: 134 findings, each with one disposition | `findings/RECONCILIATION.md` (#85) |
| #83 and #85 validated together | Closed: three-engine qualification valid, 0 failures; full runner 776/776 | Section 6 |
| Regression testing of the 34 fixes | Closed: every fix has a check that fails when it is reverted | `findings/fix-regression.json` (#85) |
| Holdout-5 | Preserved: initial blind result 13/15, unchanged | `defects/HOLDOUT-5.md` |

## 1. Mutation campaign

- **Provenance.** Campaign `campaign-6f0f125b7c0043b4`, commit b9b767d, inputs hash 6f0f125b7c0043b4, 29,447 mutants in 86 files. Run 1 (in session) completed the node phase: 15 shards, all 29,447 mutants. Run 2 is a standalone runner launched outside the agent session (`resume.cmd`, log `run.log`, PID in `runner.pid`, all in the campaign directory, recorded in its `PROVENANCE.md`). It reused the 15 node shards without rerunning any of them. Resource limits are campaign.mjs's own: workers from free memory (3,072 MB reserve, 900 MB per browser worker), at most 8.
- **Scope.** Unchanged: tier A (7,337 ranges the node tests do not reach) then tier B (the node survivors), as campaign.mjs defines them. No mutant is excluded. No assertion was weakened.
- **Progress.** Browser shard 1 of 7 (tier A) took about 3 hours of mutation testing after a 45-minute dry run on a loaded machine. The tier B shards follow. At that rate the browser phase needs about 40 to 50 hours in all. A stop at any point loses only the shard in flight; rerunning `resume.cmd` resumes.
- **When it finishes.** `node verification/mutation/campaign-report.mjs <campaign dir>` writes `REPORT.md`, `report.json` and `survivors.tsv` there. They give raw and adjusted scores (overall, critical, standard), the denominator reconciliation against the inventory, every survived and uncovered mutant, and the startup failures with sensitivity bounds. Self-check: on the Round 2 campaign it reproduces score.mjs exactly (48.14% overall, 14,172 / 29,440; balanced).
- **Timeouts.** Timeouts count as detected. A loaded machine can produce timeouts that are not the mutant's, so the browser-phase timeouts are listed (`timeouts-browser.json`) and rerun at low concurrency before the final figures. A timeout that does not recur takes its rerun status (`--rechecked`). Until that recheck, the report labels the scores as upper bounds.
- **Approved equivalences: none.** `equivalent.json` does not exist. The 5 entries in `proposed-equivalents.json` await the owner and are still counted as survivors. The adjusted score therefore equals the raw score until the owner approves any.
- **Startup failures.** 8 RuntimeError mutants (earlier reports said 7: Round 2's merge scored one after a clean browser run). Each was reproduced outside Stryker: the type checker rejects it, and without types it throws at module load in the test file Stryker names. Disposition for each: an invalid program, neither a kill nor a survivor, excluded from both denominators. The report gives the scores with all 8 counted as killed and as survived.
- **Expectation, stated plainly.** Round 2's full campaign measured 48.14% overall and 48.52% critical, against acceptance objectives of 90% overall and 95% critical. Round 3 added oracles but did not change that scale. Expect the objectives to remain unmet. The objectives are not lowered.

## 2. B36

The owner's condition was met before the removal. With the three source-text assertions removed, the behavioral checks detect all 7 behavior changes to the pinned lines, and all 3 behavior-preserving rewrites pass (the pin had rejected all three). The one variant only the pin caught (V6: the heading readout hidden on an attitude failure while heading is valid) was closed first by extending Gaps B36. The removal is a change to a protected test, so the integrity workflow will ask for the owner's review on #83.

## 3. Holdout-5

The initial blind result stays 13/15 (H5-06 and H5-15 undetected). The closing tests added afterwards detect both. They are recorded as closing tests, not folded into the initial result.

## 4. NXi engine colours and markings

Unchanged. SEM-E8, E9, E10, E20, E21 and E22 are recorded as **disputed**. The H3-05 specification and the profile's bands disagree with POH Figure 2-3 and NXi Figure 3-3, and the owner keeps the current colours and markings until those are reconciled against authoritative references. The contracts still record the six findings, so the qualification is honest about them. No production change was made.

## 5. Findings reconciliation

134 findings: **34 resolved, 82 unresolved, 10 disputed, 8 accepted**. Rules and the full table are in `RECONCILIATION.md` on #85, generated by `reconcile.mjs`.

- Resolved: the contract no longer records the finding, so its case asserts the fix.
- Unresolved: class 1 confirmed defects with a correction pending, class 2 probable defects needing more evidence, and class 3 missing portions.
- Disputed: the six engine findings above; FPL-F16, whose expected format comes from a Nav III figure with no NXi figure cited; and the three class 6 documentation ambiguities.
- Accepted: the seven class 7 documented approximations, and one class 4 feature not planned.
- Duplicates: 3 (WPT-F8 of SEM-F1, FPL-F2 of FPL-F1, SEM-E12 of SEM-E11), each counted once under its own disposition.
- The 126 and the 134: 126 is the number of findings the 85172f3 qualification relied on. The other 8 were dormant: recorded, but their waivers never fired. Two causes are confirmed in the contract code (UT-RESET has no check; nothing passes the FAIL-X svg field). Six are not established and are open verification items. On the combined branch, qualification relies on 95 of the 100 open findings. The 5 it does not rely on are the open dormant ones.

## 6. #83 and #85 together

Combined branch (#85 with #83 merged in):

- Semantic qualification in qualify mode: valid. All 11 contracts pass every registered case in Chromium, Firefox and WebKit, with 0 failures. The AUX contracts were requalified in all three engines after their closing case was added (26/26 and 30/30).
- Full verification runner (`verification/run.mjs`): 776/776. It found a broken requirement trace that `npm test` does not run (MAP-019 still named a test that the WPT-F13/F14 fix had renamed). The trace was fixed.
- Gaps page: 16/16 in all three engines.
- **Regression of the 34 fixes.** The combined checks were run against #83's unchanged production code (a frozen baseline):
  - 98 semantic cases fail, and 8 unit tests fail.
  - 28 fixes fail their own assertion there, 3 more fail their own unit test, and 3 were shown by reverting each fix alone.
  - Two of those single reverts were not detected at first: the Trip Planning endurance of 100 hours or more (SEM-AUX-F26), and the PFD window's DTK after a Direct-To (FPL-F12). Each got a closing check, after which all 4 single reverts are detected.

## 7. For the owner

1. The verification decision on #83 and #85 (both drafts), including the integrity review of the B36 test change.
2. The 5 proposed mutation equivalents (`proposed-equivalents.json`): approve or reject each.
3. The NXi engine colours and markings (section 4), when authoritative references are chosen.
4. The other disputed findings: FPL-F16 and the class 6 ambiguities.
5. Whether to accept a campaign result below the acceptance objectives as the Round 3 measurement, or hold Round 3 open.

## 8. Owner decisions and closure (2026-12-17)

The owner directed an intermediate release and a development pause. Decisions:

| Item | Decision |
| --- | --- |
| B36 replacement | Approved and done (section 2) |
| The eight invalid-program mutants | Excluded from both denominators, with the sensitivity analysis kept (`mutation/STARTUP-FAILURES.md`) |
| The five proposed equivalents | Not approved: they stay survivors |
| NXi engine colours and markings | Preserved; the disputed findings stay open until the references are reconciled |
| Unresolved and disputed findings | Kept in the backlog (`findings/RECONCILIATION.md`, `RESUMING.md`); none is release-blocking |
| Round 3 mutation completion and the objectives | **Deferred: not waived, not passed** |

What happened:

- **#83 and #85 merged into main in dependency order:** 75aa652, then 51cca52. Both had passing build-and-test, browser, ci and license/cla checks.
  - The `verification/integrity` workflow could not judge either PR. For #83 it was not on main yet. For #85 it was refused at startup, because GitHub restricts `pull_request_target` on public repositories until an Actions policy allows it, which is an owner setting.
  - The base revision's integrity tool was instead run locally on each PR, and every flagged item was reviewed. The PR descriptions have the details.
- **The release smoke run found one defect in #85, fixed before merging (6e5fd46):** the Classic engine strip wrote `display: inline` on valid pointers. That broke the `classic-state` regression pin in all three engines.
- **Final production review:** no blockers, and 3 minor items (backlog).
- **The mutation campaign:** deferred, not waived and not passed. It stopped because the WMI-launched runner had no PATH: Stryker could not run `taskkill` to stop its workers, so every shard exited 1 after testing all its mutants. The node phase is complete. Browser shard 1 of 14 is complete (its second attempt; the first attempt's report was deleted by the retry). The rest has not run. The results, checkpoints and logs are kept: `RESUMING.md`, "Mutation campaign".
