# Mutation qualification, round 3: semantic content oracles

Branch `verification/semantic-oracles`, from `verification/mutation-round-2b` (`7eccd59`). Baseline of record: round 2b, critical 49.59% (14,435/29,107), overall 49.21% (14,488/29,440), 10,703 executed survivors, 4,249 uncovered.

## Strategy

Round 2b showed that executing code is not checking it: the page-coverage oracle ran about 1,060 more mutants and detected about 200. Round 3 checks what each page and instrument shows a pilot, field by field, against values computed independently from the scenario. The framework is in `verification/oracles/semantic/` (its README explains the five layers, the legibility rules and the evidence classes). One contract evaluates many seeded scenarios on both profiles; nothing is written per mutant.

Where to start was decided by leverage, from the round 2b merged report: the MFD page families (Classic `mfd/*`, NXi `mfd-pages/*`, `kit`, `mfd-draw`) hold about 6,400 undetected mutants and show the same information on both profiles; the two PFDs hold about 3,100. So each contract is written once, for both profiles, with profile differences only where the two Garmin guides differ.

## Measuring

`targeted.mjs` runs the mutants a baseline left undetected in some files, in the browser, against some test modules only, from a worktree of a commit (so files being edited elsewhere cannot enter the run). It gives the marginal detection of one workstream without rerunning 29,447 mutants. The full campaign (`campaign.mjs`) stays the score of record and runs once the workstreams are integrated.

| Workstream | Files | Baseline undetected | Detected now | Run time |
| --- | --- | --- | --- | --- |
| NRST, first contract (lists, information boxes) | `mfd/nrst.ts`, `mfd/fg1000/nrst.ts`, `nxi/mfd-pages/nrst.ts` | 710 | 156 (22%) | 5.6 min |
| NRST, second contract (+ cursor highlight, runway and frequency boxes, loading a frequency, VOR class, Nearest Frequencies page) | same | 710 | 299 (42%) | 9.8 min |
| PFD tapes, rose, readouts, failures (first contract) | `glass-pfd.ts`, `nxi/pfd-draw.ts`, `nxi/pfd.ts` | 3,481 | 287 (8%) | about 1 h with dry run |
| PFD + Nearest Airports and Timer/References windows | same | 3,481 | 457 (13%) | 57 min (shared run with WPT) |
| WPT pages (independent author) | `mfd/wpt.ts`, `mfd/fg1000/wpt.ts`, `nxi/mfd-pages/wpt.ts` | 996 | 354 (36%) | (shared run) |
| Radios (all four displays) + full PFD (with CDI and bearing pointers) | `glass-pfd.ts` 247/1,368, `nxi/pfd-draw.ts` 173/1,151, `nxi/kit.ts` 44/810, `surround.ts` 35/99, `glass-mfd.ts` 27/302, `nxi/mfd-draw.ts` 0/541 | 4,271 | 526 (12%) | 1 h 52 min |
| EIS (independent author: strip, LEAN, SYSTEM, reversionary strip) | `nxi/mfd-draw.ts` 132/541, `eis.ts` 49/161, `lean.ts` 0/20 | 722 | 181 (25%) | 9.9 min, 5 workers |

The radios contract reaches the Classic surround (35 of 99) but little of the NXi kit, and nothing in `nxi/mfd-draw.ts`, which is mostly the engine strip: no contract covers engine indications yet. The PFD's CDI and bearing-pointer checks raised `glass-pfd.ts` from 214 to 247 and `nxi/pfd-draw.ts` from 142 to 173.

## Full Round 3 campaign (in progress)

Started at b9b767d (every planned contract registered), inputs hash `6f0f125b7c0043b4`, 29,447 mutants in 86 files, at most 6 workers. The node phase finished: 15 shards, 06:17 to 07:11 UTC. Browser shard 1 of 7 (1,200 mutants, 5 workers) was still running when the session's background command reached its two-hour limit, and was stopped. No orphaned process was left. The finished shards are kept under `reports/campaign-6f0f125b7c0043b4/`, and a rerun with the same inputs resumes from them. Each browser shard takes more than an hour, so the remaining six or seven need a longer background limit or a run outside the session. There is no score yet: raw and approved-equivalent-adjusted scores, and the 7 runtime-error mutants, will be reported when it completes.

## Page run times

Measured on this machine with the full runner (browser start included), Windows 11, Playwright engines:

| Page | Chromium | Firefox | WebKit |
| --- | --- | --- | --- |
| semantic-aux (24 cases) | 45 s | | 79 s |
| semantic-eis (10) | 38 s | 35 s | 122 s |
| semantic-map (27) | 34 s | 45 s | 110 s |
| semantic-pfd (10) | | | 78 s after shapes were read last in each filter |

No page needed a weaker assertion to fit: the WebKit PFD time came down by ordering filters so the costly legibility test runs last, and AUX runs within its budget as written.

## The tier B exit in round 2b

The round 2b campaign process exited at about 07:16 UTC during tier B shard 2, with no log line, no error output and no reboot. Findings:

- The System and Application event logs hold nothing between 00:05 and 00:25 local time (07:05 to 07:25 UTC): no Application Error (a Node crash), no resource exhaustion warning, no service event.
- The campaign process and the Stryker child it was blocked on stopped writing at the same instant (the log ends mid-progress line). A crash of the parent alone would have left the child writing; a crash of the child alone would have let the parent log the failure and retry. Both ended together: the process tree was terminated from outside.
- The session's last activity was at 07:10:31 UTC, the end of a turn. At that point no background wait was registered for the campaign (its waiter had reached its 2-hour limit at about 06:56 and was not restarted, as the tool instructed). The restarted campaign, with a registered wait, ran to completion.

The likely cause is the host ending the session's idle process tree, which a process started with PowerShell `Start-Process` from the session still belongs to. That is an inference from the timing and the evidence above, not a proof. Mitigation: a campaign runs with a registered background wait for its whole life. The campaign itself was not at fault: its shards are written under a temporary name and renamed only on a clean exit, so the restart reused every finished shard and redid only the interrupted one, and the merge accounted for all 29,447 mutants.

### Run 2 (2026-12-17): standalone

Resumed outside the agent session through a standalone runner (Windows WMI process, not a child of the session), so the session's two-hour limit no longer applies. The 15 node shards were reused, not rerun. Log, checkpoints and PID file are in the campaign directory; `PROVENANCE.md` there records both runs. Browser shard 1 took about 3 hours of mutation testing on a loaded machine; the whole browser phase needs about 40 to 50 hours. The final accounting is produced by `campaign-report.mjs` (see `../ROUND-3-DECISION.md`, section 1), including the quiet-machine recheck of browser-phase timeouts. Startup-failure dispositions: `STARTUP-FAILURES.md`.
