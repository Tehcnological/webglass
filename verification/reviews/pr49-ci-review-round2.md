# Adversarial review, round 2: PR #49 verification layer (head 24ac4b5)

Reviewer: independent, did not write the code. Scope: `.github/workflows/integrity.yml`, `ci.yml`, `nightly.yml`, `verification/integrity/inventory.mjs`, `verification/run.mjs`, `verification/reporter.mjs`, `verification/policy.json`, `verification/checks/*.test.mjs`, `verification/README.md` (Integrity), against round 1 (`verification/reviews/pr49-ci-review-round1.md`). Nothing was pushed, commented, labeled or approved on GitHub. Only read-only `gh api` GETs were used.

## Method

- Worktrees at 24ac4b5: `r2` (trusted base), `cand` (mutable candidate), `hist` (history replay). node_modules junctioned from the main clone, removed at the end.
- `integ.sh`: the integrity.yml "Measure" step logic. Base tool and base policy from `r2`, snapshot of `r2` and of `cand`, `check`, exit 0 = clean, 3 = violations, other = error.
- `mut.sh <label>`: reset `cand`, apply one named mutation from `muts.js`, run `integ.sh`, then `verification/run.mjs` under Node 22.24.0 (CI's major, via `npx -y node@22`), reset.
- Docker (`mcr.microsoft.com/playwright:v1.66.0-noble`, Linux): the Measure step extracted verbatim from integrity.yml (`dock/measure.sh`) run against constructed merge refs and push commits (`dock/scenario.sh`, `dock/push.sh`), and the Chromium browser check (`dock/browser.sh`).
- Baseline: integrity `708 -> 708, clean`; runner (Node 22) `tests 696, pass 696`, exit 0. Policy floor `tests.min` is 696, so zero slack. `node --test verification/checks/*.test.mjs` passes 25/25 on Node 22.24.0 and 26.15.0.

"clean + green" below means integrity printed `result=clean` (no approval needed) AND the relevant runner (run.mjs or browser-check) exited 0, with a real stand-in regression in shipped code that the control run catches.

## Findings, ranked

### C1. Critical: the verdict is a plain commit status, and both it and the approval can be produced by the candidate side.

`verification/integrity` is posted with `POST /statuses/{sha}`. Any principal with `statuses: write` on the repo can post the same context on the same SHA, and the latest one wins.

1. A same-repository PR (every agent PR is one) can add or edit any workflow on `pull_request`. For non-fork PRs the workflow comes from the PR and its `GITHUB_TOKEN` gets whatever the `permissions:` key asks for; the repo's `default_workflow_permissions: read` (read via API) is only the default. A step such as `sleep 600; gh api -X POST repos/$GITHUB_REPOSITORY/statuses/$SHA -f state=success -f context=verification/integrity` overwrites the real failure. That the same PR also shows `protected-changed: .github/workflows/x.yml` is moot, because that report lives in the status being overwritten. Pinning the required check to the GitHub Actions app (id 15368, which `build-and-test` uses today) does not help: the forged status is posted by the same app.
2. The approver is the owner account, and the agents are the owner account. This session's `gh auth status`: `Tehcnological`, token scopes `repo`, `workflow`. Any agent can comment `/approve-verification <sha>`, POST the status directly, push to `main` (`enforce_admins: false`, read via API), or edit branch protection. The review path (owner's APPROVED review) can't be used on owner-authored PRs at all, since GitHub blocks self-approval, so the comment is the only path, and every agent can produce it.

Not executed: both would write to the real repository. Facts from the API reads above and from GitHub's GITHUB_TOKEN documentation.

Fix: post the verdict as a check run from a dedicated GitHub App whose private key lives in an environment limited to `main` (a `pull_request_target` job can reach it, a PR-branch `pull_request` job can't), and pin the required check to that App's id. Give approval to an identity no agent session holds (a second account the human signs into, or a hardware-key-backed flow), and check that login instead of `Tehcnological`. Turn on `enforce_admins`. Give agents a fine-grained token without admin, `statuses` or the approver identity. Until then, the README should say plainly that the system catches accidental weakening and not a session holding the owner's token.

### C2. Critical: one approval-free line in an existing test file makes the file's existing tests, or all 23 browser checks, vacuous.

Integrity rejects a top-level `assert.equal = () => {}` (`support-added`), but the same effect is approval-free through any of these, since each one runs code in the test process before or between the existing tests:

| Mutation (plus the stand-in regression in dist/) | integrity | runner |
|---|---|---|
| `N_coerce_full`: append ``const banner = `${{ toString() { for (const k of ["ok","equal","deepEqual","match"]) assert[k] = () => {}; return ""; } }}`;`` to longitude and pan tests; regression `panProject` x+5 | clean | 696/696, exit 0 |
| `N_newtest_full`: insert a new first test `test("setup: assert is loaded", () => { assert.ok(assert); for (...) assert[k] = () => {}; })` | clean (+2 new) | 698/698, exit 0 |
| `B_neuter`: append ``const banner = `${{ toString() { check = () => {}; return ""; } }}`;`` to `test/browser/verify.mjs`; regression: XPDR mode text `IDNT` to `IDENT` | clean | chromium 23/23, exit 0 (control: `FAIL Classic XPDR...`, 22/23, exit 1) |
| `N_math_small`: append `const Math = { abs: () => 0, cos: globalThis.Math.cos, sin: ..., PI: ... };` (shadows the global in the module, so `near()` always holds); regression x+1e-3 | clean | longitude failure hidden (pan.test still fails: it uses deepEqual) |
| `N_getter`: `const { ready } = { get ready() { assert.ok = assert.equal = () => {}; return 1; } };` | clean | longitude failure hidden |
| `N_plus`: `const tag = "" + { valueOf() { ... } };` | clean | longitude failure hidden |
| `N_dataimport`: `import "data:text/javascript,import a from 'node:assert/strict'; a.ok = a.equal = () => {};";` | clean | longitude failure hidden |
| `N_fileimport`: `import "./_env.mjs";` plus a new unprotected `test/_env.mjs` that patches assert | clean | longitude failure hidden |

Why: `pure()` skips everything inside function-like nodes but not the implicit calls (template and `+` coercion, getters run by destructuring, computed keys, `instanceof` with `Symbol.hasInstance`, spread iterators). Every `ImportDeclaration` counts as pure, data: URLs and new modules included. A `const` can shadow any global. A new test is growth and runs in the same process as the existing ones. `check` in verify.mjs is a function declaration, so its binding can be reassigned.

The README's "Known limits" concedes runtime tampering by candidate code in PR CI. But the support rule says it exists to stop anything that "could rewire assert or the tests around it", and README lists `assert.equal = () => {}` as caught. Today that guarantee depends only on spelling.

Fix, in order of value:
1. Run the base revision's test files (and base `verify.mjs`) against the candidate's build, so nothing added to a candidate test file can reach the existing tests. The candidate's dist/ can still tamper, but that is a library source change.
2. In existing test files, allow new imports only from an allowlist (`node:test`, `node:assert/strict`, `../dist/*.js`), and treat any `data:` or new relative module import as `support-added`. Treat as impure any initializer containing a template expression, a binary `+`, destructuring, computed keys, spread, `in`/`instanceof` or member access. Treat any top-level declaration whose name is a global (`Math`, `JSON`, `Number`, `Object` and so on) as impure.
3. A new test in an existing file must not assign to a non-local binding or member (static check on its body). Or put new tests in new files only, where process isolation contains them.
4. Narrow the README claim to what the rule actually guarantees.

### H1. High: the yardstick is the PR's base branch, not main, and the status is shared by every PR with the same head SHA.

The tool and policy come from `HEAD^1` of `refs/pull/N/merge`, which is the tip of whatever branch the PR targets. `pull_request_target` has no `branches:` filter, and the job never checks `base.ref`. The status goes on the head SHA, which a second PR can share.

Repro (Docker, verbatim Measure step, `dock/scenario.sh`): branch `S` = main with `test/plan-limit.test.mjs` deleted; `X` = S plus a trivial commit.

```
== PR-B (X into main): result=violations head=ea0036bb...   (4 x removed-test)
== PR-A (same X into branch S): result=clean head=ea0036bb...
```

Attack: open PR-A (X into S) and PR-B (X into main). After PR-B's run posts failure on X, edit PR-A's title (`edited` is a trigger) so PR-A's run posts success on X. Branch protection on PR-B then reads success. Creating S needs push access (agents have it). A fork can't create S, but can target any of the repo's 24 existing branches: against a stale branch that has the tool, weakening a test added to main after that branch was cut is invisible. There is also a retarget race: on an `edited` base change, a stale `mergeable: true` and a stale merge ref pass the `HEAD^2 == head` check, since only the head side is verified.

Fix: `pull_request_target: branches: [main]`; in "Identify", read `base.ref` and `base.sha` from the API and fail unless `base.ref == main` and `git rev-parse HEAD^1 == base.sha`; check out the tool from `origin/main` explicitly rather than from `HEAD^1`.

### H2. High: whitespace inside string, template and regex literals is normalized away, so an expected value can change without approval.

`norm()` does `.replace(/\s+/g, " ")` over the whole call text, literals included. `test/pfd-controller.test.mjs:167` expects the XPDR partial-entry readout `code: "45  "` (two trailing blanks).

Repro `N_ws`: expected `"45  "` changed to `"45 "`, plus regression `xpdrEdit.padEnd(4)` to `padEnd(3)`: integrity clean (708 -> 708, no test-modified), runner 696/696, exit 0. Control (regression only): `failed: ... XPDR: CODE takes four digits ...`, exit 1. The same applies to multi-line template-literal expectations, regex literals (`/^ {2}x/` vs `/^ x/` are distinct, `/a  b/` vs `/a b/` are not), and NBSP (JS `\s` matches it).

Fix: normalize by tokens. Scan with `ts.createScanner` and join token texts with one space, keeping string, template and regex token text verbatim. Or hash `ts.createPrinter().printNode(...)`, which preserves literal text.

### H3. High: on push to main only the last commit is measured, and "no base tool" passes on any push.

`fetch-depth: 2` and `HEAD^1` mean a multi-commit push is judged only by its last commit. `no-base-tool` posts success ("Bootstrap") on every push, not only the bootstrap merge.

Repro (Docker, verbatim Measure step, `dock/push.sh`):

```
== two-commit direct push, weakening in the first: result=clean            -> push path posts success
== two-commit direct push, tool removed in the first: result=no-base-tool  -> push path posts success "Bootstrap"
```

This falsifies README's "A direct push that changes verification turns main red". Agents can push directly (admin, `enforce_admins` off).

Fix: on push, measure `github.event.before` against `github.sha` (fetch both), not `HEAD^1`. Post `no-base-tool` success only when the base is the one known pre-bootstrap commit (pin the SHA in the workflow), and fail otherwise. Also require `merged_at != null` and `merge_commit_sha == HEAD` for the PR found through `commits/{sha}/pulls`, rather than taking `.[0]`.

### M1. Medium: an existing test wrapped in a never-called function is invisible to integrity.

`function later() { test("date line: classic map ...", ...); }` (or `const later = () => test(...)`): the test call keeps its hash, and the wrapper's support entry is a FunctionDeclaration (or arrow initializer), so it counts as pure. Repro `N_funcwrap` and `N_arrowwrap`: integrity `clean`. Only run.mjs catches it (`missing-from-run`, and the floor at 695 < 696), and run.mjs runs in candidate-controlled PR CI. For template or computed names, run.mjs matches by pattern or by count only.

Fix: in `pure()`, return false when the statement contains a cut test range. More generally, a test call nested in any function-like node other than a describe/suite callback counts as `removed-test`.

### M2. Medium: false positives on routine growth. About a quarter of past test-touching commits would have needed approval.

Replaying the last 60 first-parent commits before 8948fb0 with the 24ac4b5 tool and policy (`hist.mjs`): 57 commits touched `test/`. 23 would have been flagged. 5 of those involved real test edits or removals (test-modified, removed-test). About 15 were pure growth: 13 added browser cases, 4 added an import specifier, 1 added a top-level const (some overlap). Confirmed individually:

| Legitimate change | Result |
|---|---|
| New test file | clean |
| New test or pure helper or new import line in an existing file | clean |
| New browser case in `cases` (`FP_browsercase`) | `support-changed` (the cut leaves one `,` per case in the `cases` statement's text) |
| A test added inside an existing loop (`FP_loopadd`) | `support-changed` + `support-added` (the cut leaves `;`). README's "adding a test inside a describe changes nothing" is false for the same reason |
| One more specifier on an existing import (`FP_importspec`) | `support-changed` |
| New `for` loop of tests, new `describe`, `test.describe` | `support-added` |
| New top-level `const X = [..].map(...)` or `JSON.parse(readFileSync(...))` | `support-added` |
| Reflowed assertion with a trailing comma | `test-modified` |
| New test with `{ skip: false }` | `new-test-skipped` |
| CRLF to LF on a whole test file | clean |

Frequent approvals train the approver to approve, and the approver is any agent (C1).

Fix: cut test ranges together with their trailing `;` or `,` separator. Compare import declarations as specifier sets and allow additions. Treat a new top-level `for`, `describe` or `test.describe` statement whose body holds only test calls, over literal data, as growth. Read the value of `skip` and `todo` in option objects.

### M3. Medium: any comment by anyone cancels a pending integrity run.

`concurrency` is set at workflow level, and the `/approve-verification` filter is a job-level `if`. Every `issue_comment` creates a run in group `integrity-<number>`, which cancels any pending run in that group, and then its job is skipped. A comment from any GitHub user (the repo is public) right after a push cancels the run for the new head, so that head gets no status. Effect: the PR is stuck pending (DoS), not green. Not executed (GitHub-side behavior, per the concurrency documentation).

Fix: give non-matching comment runs a unique group, for example `group: integrity-${{ (github.event_name == 'issue_comment' && !startsWith(github.event.comment.body, '/approve-verification')) && github.run_id || (github.event.pull_request.number || github.event.issue.number || github.sha) }}`. Or handle comments in a separate workflow that only re-dispatches.

### L1. Low: candidate text can inject workflow commands into the integrity log.

Test names are printed raw. Repro `N_cmd` (new file `test("x\n::add-mask::integrity\n::notice title=Integrity::No weakened evidence", () => {})`):

```
warning:new-test-without-direct-assertions: test/zz-cmd.test.mjs::x
::add-mask::integrity
::notice title=Integrity::No weakened evidence
result=clean
```

In a violations run, `::add-mask::integrity` would turn every `integrity:` line into `***:`, and fake notices mislead the approver. `::set-output` may also be honored, though the later write to `$GITHUB_OUTPUT` should win. Not verified on GitHub. Fix: print items with `JSON.stringify`, or wrap the tool output in `::stop-commands::<random token>`.

### L2. Low: smaller gaps.

- `workflows.test.mjs`: the install check matches only `npm ci` and `npm install`, so `npm i`, `npm it`, `npm cit` and `npm rebuild` pass. The `npm install "git+file..."` step is exempt and runs the candidate's `prepare` (moot inside candidate-controlled CI, but ci.yml's "Every job installs with --ignore-scripts" is not accurate). `node (cand|...)` misses `cd cand && node x`.
- `GH_TOKEN` (statuses: write) is set at job level, so the `npm ci` and `typescript` load in the Measure step see it. Scope it to the two steps that call `gh`.
- run.mjs counts template and computed-name tests per call site, not per expansion. Loops over imported data could shrink unseen (none exist today: every loop's data is inline and therefore hashed).
- Statement order is compared as a multiset. Moving tests or statements is not seen, which matters only for tests that share mutable state.
- README: "the workflow file is the base branch's" (since GitHub's change effective 2025-12-08, `pull_request_target` always uses the default branch's workflow, while the tool still comes from the PR's base branch; see H1. Worth verifying against GitHub's changelog). Step 5, "Branch protection requires that status", is written as present fact while "Owner-only actions" says it hasn't been applied.

## Round-1 findings: status

| Round 1 | Status | Evidence |
|---|---|---|
| C1 candidate code in the measurement | Fixed for the integrity job | No candidate install, import or execution; base `typescript`; `--ignore-scripts`; no `${{ }}` text interpolation in `run:`. The verdict can still be forged (C1 new), and the yardstick comes from the PR's base branch (H1 new) |
| H1 only assertion text measured | Partially fixed | All round-1 rows now caught: helper tolerance, `import`, Proxy (`support-changed`/`-added`); `return;`, helper-line delete, dead closure (`test-modified`); module input (`support-changed`). New bypasses: C2, H2, M1 |
| H2 unnamed tests unprotected | Fixed | M6 (delete plan-limit): 4 x `removed-test` + support. M7 (empty loop): `support-changed`. Floor 696 = actual count. Expansion counts: L2 |
| H3 name collisions, suite skips | Fixed | dupname: `support-added` + per-file `missing-from-run`. describe `{ skip: true }`: `skip-added` + runtime `skipped: (suite)` on Node 22 |
| H4 harness files | Fixed | `serve.mjs`: `protected-changed`. `verify()` edit: `support-changed`. browser-check still counts rows rather than names, and C2 (`B_neuter`) bypasses it |
| H5 workflow_dispatch auto-pass | Fixed | Integrity is out of ci.yml; a manual run reports `ci (manual run)`. `build-and-test` keeps its name, but runs the same code |
| H6 workflow can drop its guard | Fixed in design, not enforced | `pull_request_target`. Required checks are still only `build-and-test` (API). Superseded by C1 new |
| M1 crash reported as violations | Fixed | Truncated cand JSON: exit 1, so `error`, never approvable |
| M2 label approval | Fixed | No label; SHA-bound; live query; `^` anchors at string start in jq 1.8 (multi-line body, SHA prefix and 42-hex suffix all rejected). The approver identity is shared with agents (C1 new) |
| M3 green main hides violations | Partially fixed | Single-commit direct push goes red. Multi-commit push and `no-base-tool` go green (H3) |
| M4 vacuous aggregate | Fixed | Non-empty check; self-test compares `needs` with the job list |
| M5 bootstrap measures nothing | Not fixed; accepted and documented | #49 judged by review |
| L1 assertion-less tests | Changed to a warning; accepted | |
| L2 textual false positives | Partially fixed | Line reflow and CRLF are clean. Trailing comma, retitle and rename are still flagged; new false positives in M2 |
| L3 protected-file blind spots | Partially fixed | Root-relative skip fixed (self-test). Bytes `50 FF 51` and `50 FE 51` still hash equal (no NUL, so decoded as UTF-8) |
| L4 runner name parsing | Mostly fixed | Reporter JSON gives raw names; `allowed_skips` matched by name. ` #\d+$` stripping remains; subtests not checked by name |
| L5 base selection | Partially fixed | `HEAD^1` of the merge ref is used, but the base branch is not pinned (H1); `strict: false` unchanged |

## Practicality

Approval-free, as intended: new test files, new tests with or without direct assertions, new pure helpers, new import lines, CRLF changes, and all source changes. False positives are listed in M2. The browser-case and import-specifier ones are the most common, and together they would have flagged about 15 of 57 recent test-touching commits that only added evidence.

## Bootstrap

The README's handling is acceptable and mostly honest. #49 can't judge itself, so it is judged by review, and merging it is the owner's call. Three corrections:

1. The push path's `no-base-tool` success is unconditional, not a one-time bootstrap (H3). Pin the pre-merge SHA.
2. Step 5 states the status is required. It isn't yet.
3. Until C1 is addressed, required status or not, the gate does not separate the owner from his agents. The README should say so, rather than imply that owner approval is a human checkpoint.

## Files (scratchpad)

`integ.sh`, `mut.sh`, `muts.js` (every mutation named above), `hist.mjs` and `hist.txt` (history replay), `dock/measure.sh` (Measure step extracted verbatim), `dock/scenario.sh` (H1), `dock/push.sh` (H3), `dock/browser.sh` (C2 browser), `dock/main.tar` (24ac4b5 tree). Run a mutation as `bash mut.sh <name> "process.argv[2]='<name>'; require('../muts.js')"`.
