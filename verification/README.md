# Verification

This folder holds the evidence that the library does what it claims, and the machinery that stops that evidence from being quietly weakened. It adapts the verification architecture of Sentry Bridge (PR #42, commit `a9cf0804db421da99307f2c026e99de704bb3ced`, read-only reference; notes in [SENTRY-BRIDGE-REFERENCE.md](SENTRY-BRIDGE-REFERENCE.md)) to a TypeScript browser library. The rigor carries over. The C tooling does not.

Baseline: commit `8948fb012c0f30c8c4f8289b4727938f87ce1900`. Measurements, known failures and test classification are in [BASELINE.md](BASELINE.md).

## Status

| Component | State |
|---|---|
| Fail-closed runner (`run.mjs`) | Done. In PR CI. |
| Integrity inventory, base-revision policy (`integrity/`) | Done, with self-tests. In PR CI. |
| Browser checks in CI (`scripts/browser-check.mjs`) | Chromium in PR CI. Firefox and WebKit nightly, with known baseline failures listed in the policy. |
| Benchmark and structural performance gate (`bench/`, `scripts/bench.mjs`) | Done. Idle-mutation gate in PR CI. Timings recorded, not gated. |
| Requirements registry and traceability | Not started. The W0 test inventory is the input. |
| Sources and oracles, independent checks | Not started. |
| Mutation testing (StrykerJS) | Not started. |
| Seeded defects and blind holdouts | Not started. |
| Weekly tier, release qualification | Not started. |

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

The policy ([policy.json](policy.json)) lists protected paths, test file globs, thresholds and allowed skips. In a pull request, the `integrity` job:

1. Checks out the base revision in a separate worktree.
2. Runs the base revision's `integrity/inventory.mjs`, with the base revision's `policy.json`, against both trees. The candidate never supplies the yardstick. Sentry Bridge read the candidate's policy, which is a gap closed here.
3. Fails on any of these unless the owner approved:

| Violation | Meaning |
|---|---|
| `removed-test` | A test ID in base is gone. |
| `fewer-assertions` | An existing test has fewer `assert.*` / `check(` calls. |
| `assertion-changed` | An assertion of an existing test no longer appears verbatim (whitespace-normalized). This covers changed expected values, loosened tolerances, and a strict assertion replaced by a weaker one. |
| `skip-added`, `only-added` | `test.skip`, `{ skip }`, `t.skip()`, `todo`, `.only` on an existing test. |
| `new-test-skipped`, `new-test-without-assertions` | A new test that proves nothing. |
| `threshold-weakened`, `threshold-removed` | A `min` lowered, a `max` raised, or a threshold deleted. |
| `protected-changed`, `-added`, `-removed` | A protected file (workflows, policy, runner, fixtures, benchmark workload, oracle data) changed. |

Routine growth needs no approval: new tests with assertions, extra assertions in an existing test, and source changes. Sentry Bridge hashes every test file, so every test edit there needs approval. Here, test files are measured per test instead of hashed. That keeps ordinary development practical while still catching each kind of weakening.

Approval means the owner's latest non-comment review on the exact head commit. On a PR the owner opened (GitHub forbids self-approval), the `verification-change-approved` label counts instead. A new push voids a review. Re-run the job after approving.

Fail-closed runner: `run.mjs` runs every node:test file the policy names. It fails on any failure, cancellation, skip outside `allowed_skips`, todo, or a test count under the floor. It also fails if a statically named test did not appear in the run, such as a test hidden behind a dead branch.

### Known limits of the integrity design

- Plain `pull_request` means the workflow file comes from the candidate. A hostile PR can edit `ci.yml` to skip the job. The edit is caught as `protected-changed` only if the job still runs, so this guard is advisory against a hostile author, as in Sentry Bridge. The real protection is branch protection requiring the `CI / ci` check together with review of `.github/` changes. See the owner-only actions below.
- The TypeScript parser the base tool uses comes from the candidate's `node_modules`.
- Assertion matching is textual. A refactor that renames a variable inside an assertion shows as `assertion-changed` and needs approval. That is deliberate: the alternative misses changed expectations.
- On `push` to main, integrity runs and reports but does not fail, because the PR run held the approval decision.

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
node verification/integrity/inventory.mjs snapshot --root <base-worktree> --policy <base-worktree>/verification/policy.json --out base.json
node verification/integrity/inventory.mjs snapshot --root . --policy <base-worktree>/verification/policy.json --out cand.json
node verification/integrity/inventory.mjs check --base base.json --cand cand.json
```

## Owner-only actions

These need repository admin rights and have not been applied. As read on 2026-12-14, `main` requires only the `build-and-test` check, with `enforce_admins` off:

1. Branch protection on `main`: add `ci` (the aggregate job) to the required checks. Keep `build-and-test` until this lands, then `ci` alone covers it.
2. Optionally create the `verification-change-approved` label, for owner-authored PRs that change protected paths.
