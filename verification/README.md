# Verification

This folder holds the evidence that the library does what it claims, and the machinery that stops that evidence from being quietly weakened. It adapts the verification architecture of Sentry Bridge (PR #42, commit `a9cf0804db421da99307f2c026e99de704bb3ced`, read-only reference; notes in [SENTRY-BRIDGE-REFERENCE.md](SENTRY-BRIDGE-REFERENCE.md)) to a TypeScript browser library. The rigor carries over. The C tooling does not.

Baseline: commit `8948fb012c0f30c8c4f8289b4727938f87ce1900`. Measurements, known failures and test classification are in [BASELINE.md](BASELINE.md).

## Status

| Component | State |
|---|---|
| Fail-closed runner (`run.mjs`, `reporter.mjs`) | Done, with self-tests. In PR CI. |
| Integrity inventory, base-revision policy (`integrity/`, `integrity.yml`) | Done, with self-tests. Runs from the base revision on `pull_request_target` and posts `verification/integrity`. |
| Browser checks in CI (`scripts/browser-check.mjs`) | Chromium in PR CI. Firefox and WebKit nightly. A missing platform feature reports UNSUPPORTED, accepted only where the policy lists it with evidence ([BROWSERS.md](BROWSERS.md)). |
| Benchmark and structural performance gate (`bench/`, `scripts/bench.mjs`) | Done. Idle-mutation gate in PR CI. Timings recorded, not gated. |
| Requirements registry and traceability | [requirements.json](requirements.json) (337 requirements, both profiles) and [TRACEABILITY.md](TRACEABILITY.md), checked by `checks/requirements.test.mjs`. Every product test maps to a requirement; 28 critical requirements have no check (`gaps`). |
| Sources and oracles, independent checks | Started: [sources.json](sources.json); attitude and VSI oracle in [oracles/attitude-vsi/](oracles/attitude-vsi/) (17 behaviors, 32 browser rows via `browser-check.mjs --page=oracle.html`, not yet in CI; failures in its FINDINGS.md); [checks/oracle-independence.test.mjs](checks/oracle-independence.test.mjs) keeps oracles off the code under test. |
| Mutation testing (StrykerJS) | Tooling, scope and a full baseline (`mutation/`: [TOOLING.md](mutation/TOOLING.md), [BASELINE.md](mutation/BASELINE.md)). Weekly sample, incremental and generator runs drafted in `weekly.yml`. Reported, not gated. |
| Seeded defects (`defects/`) | Runner done, after Sentry Bridge: exact-string edits in a disposable copy, the same gates as CI, detection only for the intended reason, a clean baseline first. 17 verification-tampering defects (T01 to T17, including every bypass from both PR #49 reviews), all detected as intended. Behavioral defects pending an independently designed catalog. |
| Blind holdouts | Procedure: a catalog kept outside the repository, run with `--catalog`. Not yet run. |
| Weekly tier, release qualification | Weekly mutation jobs drafted (`weekly.yml`). Release qualification not started. |

## Evidence classes

Every check is tagged with what it actually proves. These are the Sentry Bridge classes, plus two for a display library.

| Class | Meaning |
|---|---|
| Independent | Expected behavior derived from an authoritative document (Garmin Pilot's Guide page, FAA publication) or an independently written implementation, never from running this code. |
| Requirement | Behavior the owner specified or the documented public API promises. |
| Consistency | Two implementations here agree (classic and NXi, PFD and MFD). Does not establish correctness. |
| Regression pin | Previously observed output stays the same. Golden values and snapshots are this, unless independently validated. |
| Robustness | No crash, invalid state, leak, hang or uncontrolled failure. |
| Visual | Rendered geometry, color or visibility measured in a real browser. Independent only when the expected geometry comes from an authoritative source. |
| Performance | Structural (DOM mutations, node counts: deterministic, gated) or timing (wall clock: reported with variance, not gated on shared runners). |

Agreement with FlightGear is not independent evidence for code ported from FlightGear. The previous version of this library is a regression oracle, not a correctness oracle.

## Integrity

The policy ([policy.json](policy.json)) lists protected paths, test file globs, thresholds and allowed skips. The design was hardened after two adversarial reviews ([round 1](reviews/pr49-ci-review-round1.md), [round 2](reviews/pr49-ci-review-round2.md)). Every bypass they reproduced is now a seeded defect in [defects/catalog.json](defects/catalog.json) (T01 to T17), and all are detected for their intended reason.

[`.github/workflows/integrity.yml`](../.github/workflows/integrity.yml) judges every pull request from the base revision only:

1. It runs on `pull_request_target`, only for pull requests into `main`, so the workflow file is `main`'s. A pull request cannot remove or edit the job that judges it.
2. It checks out GitHub's merge ref as data. Its second parent must be the current head, and its first parent, the base, must be a commit of `main`.
3. It installs the base revision's dependencies with `--ignore-scripts`. It never installs, imports or executes anything from the candidate.
4. It runs the base revision's `integrity/inventory.mjs`, with the base revision's `policy.json` and the base's `typescript`, against both trees.
5. It posts the commit status `verification/integrity` on the pull request's head commit. Branch protection should require that status, which is an owner action not yet taken.

| Violation | Meaning |
|---|---|
| `removed-test` | A test in base is gone. Tests with computed names are tracked by their source expression. |
| `test-modified` | Anything in an existing test's call changed, exact to the token (whitespace inside strings counts, layout does not): expected values, tolerances, an early `return`, an assertion moved into a dead closure, a weaker assertion. So does the chain of constructs around the test, such as a test moved into a never-called function or behind an `if`. The report lists the assertions that disappeared. |
| `support-changed` | A top-level statement of a test file changed or went away: imports (`node:assert/strict` to `node:assert`), helpers (a tolerance in `near()`), data tables a loop of tests reads, `describe` wrappers, the browser checks' `verify()` loop. Tests are cut out before hashing, so adding a test inside a `describe` changes nothing. |
| `support-added` | A new top-level statement in an existing test file that is not provably inert. Inert means: an import from `node:` or `../dist/`; a declaration whose value is a literal, a reference, or an array, object or function literal of those (no call, coercion, template substitution, getter run, spread or destructuring); a function declaration; or a `describe` or simple loop holding only tests. New code inside it must not write to the file's imports, its top-level names or core globals, and a new name must not shadow one the file already uses (a new `const Math`). |
| `new-test-writes-outside` | A new test in an existing file writes to an imported binding, a top-level name of the file or a core global (by assignment, `delete`, `Object.defineProperty`, `Reflect.*` or a global `mock`). Stubbing `globalThis.document` is allowed. |
| `skip-added`, `only-added`, `new-test-skipped` | `.skip`, `.todo`, `.only`, `{ skip }`, an options object passed as a variable or spread, `t.skip()`, `requires(...)`, and any of these on an enclosing `describe`. |
| `threshold-weakened`, `threshold-removed` | A `min` lowered, a `max` raised, or a threshold deleted. |
| `protected-changed`, `-added`, `-removed` | A protected file (workflows, policy, runner, reporter, local server, fixtures, benchmark workload, oracle data) changed, and `package.json#scripts`, because npm scripts decide what CI executes. Binary files are hashed byte for byte. |

Routine growth needs no approval: new test files, new tests in existing files (also inside an existing `describe` or loop), new names on an existing import, inert helpers, new `describe` groups, new browser cases, and all source changes. Editing an existing test needs approval, because that changes existing evidence.

`check` exits 0 when clean and 3 on violations. Any other exit is a tool error. It fails the status and can never be approved.

Approval: the owner comments `/approve-verification <head-sha>` on the pull request (the comment re-runs the check), or the owner's latest review on that exact head commit is APPROVED. The approval is bound to that commit, so a new push needs a new approval. No label can approve.

On a push to `main`, the same measurement runs over the whole push, from the commit before it. Violations pass only if the merged pull request was approved for its final head commit. A direct push that changes verification turns `main` red. "Bootstrap" is posted only when the commit before the push has no tool and the push adds it.

Bootstrap: the pull request that introduces this workflow (#49) cannot be judged by it, because its base has neither the workflow nor the tool. That pull request is judged by independent review instead ([reviews/](reviews/)), and merging it is the owner's explicit decision. The first push run after it reports "Bootstrap".

Run-time protection (PR CI): every test process preloads [`harden.mjs`](harden.mjs), which freezes `node:assert`, `node:assert/strict`, `Math`, `JSON` and `Reflect`, and the browser check freezes the same globals in the page. PR CI also runs the base revision's tests that the change left unchanged (`run.mjs --base`) against the candidate's build, so nothing a pull request adds to a test file can reach the tests that already existed. A base file whose helpers, imports or data changed is left out of that run, since its base copy would test against code that legitimately moved on (a renamed attribute, say). Integrity reports that file as `support-changed` for the owner's review, so the change is still seen. A file that changes a helper and also hides a regression is therefore caught by review, not by the base run.

Fail-closed runner (PR CI): [`run.mjs`](run.mjs) runs every node:test file through [`reporter.mjs`](reporter.mjs), which reports each test and suite with its file. The run fails on:

- any failure, or any skip or todo on a test or a suite, outside `allowed_skips`;
- a test count under the floor;
- a statically listed test that did not pass in its own file. A same-named test in another file cannot stand in for it. Template names match by pattern, and computed names by count.

[`checks/workflows.test.mjs`](checks/workflows.test.mjs) checks the workflows themselves:

- `ci` needs every other job;
- a manual run cannot report the required `ci` check;
- every `npm ci` uses `--ignore-scripts`;
- every action is pinned to a commit SHA;
- `integrity.yml` runs npm only in the base checkout.

### Known limits

- **Approval is not yet a human checkpoint** (round 2, C1). Every agent working on this repository runs `gh` with the owner's token, so an agent could post `/approve-verification <sha>`, post the `verification/integrity` status itself, or push to `main`. A pull request from a branch of this repository could also add a `pull_request` workflow with `statuses: write` that overwrites the status. Until the owner-only actions below are taken, integrity reliably reports, but its "approved" and its required status can be forged by anyone holding that token. The fix is structural: an approver identity no agent holds, a status posted by a GitHub App whose key lives in an environment only `main` can use, and `enforce_admins`.

- PR CI (`ci.yml`, plain `pull_request`) runs the candidate's code by design, since it has to execute the tests. Code in `dist/` or a test could tamper with its own process at run time, for example by faking reporter output. Integrity cannot see that: it judges evidence statically. Such tampering is a visible source change for review, and mutation testing and the seeded-defect suite measure whether tests actually detect defects.
- A new test that asserts nothing meaningful is not detectable statically. It shows as a warning when it has no direct assertion, and mutation testing measures it.
- Matching is by exact tokens. Renaming a variable inside an existing test needs approval.
- Integrity runs only for pull requests into `main`. A stacked pull request gets no integrity status until it is retargeted to `main`.

## Performance gates

`scripts/bench.mjs` drives a deterministic workload from `bench/bench.mjs`: frame-indexed flight state, a seeded synthetic dataset, and fixed frame counts. It records per-frame `set()` time, frame intervals, DOM mutation records, long tasks, CDP task, layout and style time, heap and node counts. Only structural metrics are gated (`thresholds.performance.max`), because shared runners make timings noisy. The workload is protected: shortening it or thinning its dataset is a policy change.

Limit: the dense dataset is synthetic, seeded points around KPHX, not an FAA NASR extract. A NASR-derived fixture is still to come.

## Local reproduction

```sh
npm ci
npm test                                  # tsc, then node:test
npm run verify                            # fail-closed run, includes verification/checks/
npx playwright install chromium firefox webkit
npm run browser-check -- --browser=chromium
npm run bench -- local --gate=verification/policy.json
git worktree add ../base origin/main && (cd ../base && npm ci --ignore-scripts)
node ../base/verification/integrity/inventory.mjs snapshot --root ../base --policy ../base/verification/policy.json --out base.json
node ../base/verification/integrity/inventory.mjs snapshot --root . --policy ../base/verification/policy.json --out cand.json
node ../base/verification/integrity/inventory.mjs check --base base.json --cand cand.json   # exit 3: violations
```

## Owner-only actions

These need repository admin rights and have not been applied. As read on 2026-12-14, `main` requires only the `build-and-test` check, with `enforce_admins` off:

1. After #49 merges and `ci` and `verification/integrity` have each reported on a pull request, add both to the required checks on `main`. Keep `build-and-test` until then. The README's CI section has the command.
2. To make approval a human checkpoint (round 2, C1):
   - Create a GitHub App (repository permissions: commit statuses write, pull requests read, contents read), install it on this repository, and put its private key in an environment secret of an environment restricted to the `main` branch. Then switch integrity.yml to post as the App, and pin the required `verification/integrity` check to that App in branch protection.
   - Approve verification changes from an account, or with a token, that no agent session has. Agents use the owner's `gh` login, so `OWNER` in integrity.yml should name that separate approver.
   - Turn on `enforce_admins`.
