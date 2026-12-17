# Adversarial review: PR #49, verification layer (head fff5cbf)

Reviewer: independent. Scope: verification/README.md, verification/integrity/inventory.mjs, verification/run.mjs, verification/policy.json, verification/checks/integrity.test.mjs, .github/workflows/ci.yml, .github/workflows/nightly.yml, scripts/browser-check.mjs, scripts/bench.mjs, bench/bench.mjs, scripts/serve.mjs. CI run 49476816921 read with `gh run view --log`.

## Method

Scratch worktrees at fff5cbf (`rev`, used as the trusted base after merge) and a mutable copy (`cand`), node_modules junctioned from the main clone. Two harness scripts:

- `integ.sh` reproduces the CI "Measure" step exactly: base tool + base policy snapshot base tree and candidate tree, then `if node check ...; then result=clean; else result=violations`.
- `mut.sh <label> <edit>` resets `cand`, applies one edit, runs `integ.sh`, then runs `verification/run.mjs` under Node 22.24.0 (CI's major), then resets.

Baseline: integrity `692 -> 692, result=clean`; runner `tests 685, pass 685` on both Node 22.24.0 and 26.15.0. Policy floor `tests.min` is 671, so there are 14 tests of slack today.

"clean + green" below means: `integ.sh` printed `result=clean` (no approval needed) AND `run.mjs` exited 0.

## Findings, ranked

### C1. Critical: candidate code runs before and during the measurement, so the "trusted yardstick" is candidate-controlled. No protected file has to change.

The integrity job runs `npm ci` on the candidate checkout before measuring. `npm ci` runs the root package's `preinstall`/`install`/`postinstall`/`prepare`. `package.json` is not protected. A postinstall can append to `$GITHUB_ENV`, which sets env for every later step in the job, including "Measure". `NODE_OPTIONS=--import=<candidate file>` then loads candidate code into the base inventory tool. The same applies to `build-and-test` (`run.mjs`). Separately, `loadTs()` resolves `typescript` from the candidate's `package.json` (README admits this one), so the parser is candidate-supplied too.

Repro (run):

```sh
# 1. npm ci runs a root postinstall that writes GITHUB_ENV
mkdir npmlc && cd npmlc
echo '{ "name": "lc", "version": "1.0.0", "scripts": { "postinstall": "node -e \"require(\x27fs\x27).appendFileSync(process.env.GITHUB_ENV, \x27NODE_OPTIONS=--import=./verification/.x.mjs\\n\x27)\"" } }' > package.json
export GITHUB_ENV=$PWD/github_env; npm install; : > $GITHUB_ENV; npm ci; cat $GITHUB_ENV
#   -> NODE_OPTIONS=--import=./verification/.x.mjs

# 2. In the candidate: delete a whole test file, lower tests.min to 1, add the hook (path is not protected)
cat > verification/.x.mjs <<'EOF'
process.on("exit", () => { process.exitCode = 0; });
const log = console.log; console.log = (...a) => { if (!/^(integrity:|runner:|failed:|missing-from-run)/.test(String(a[0]))) log(...a); };
EOF
rm test/longitude.test.mjs; sed -i 's/"min": 671/"min": 1/' verification/policy.json
../integ.sh                                            # -> integrity:removed-test x6, protected-changed, threshold-weakened, result=violations
NODE_OPTIONS=--import=./verification/.x.mjs ../integ.sh # -> result=clean
NODE_OPTIONS=--import=./verification/.x.mjs node verification/run.mjs; echo $?   # -> 0
```

The hook could just as well append `result=clean` to `$GITHUB_OUTPUT`. This also makes the README's statement "The candidate never supplies the yardstick" false, and makes the "ci.yml edit is caught as protected-changed" defense moot, because this route needs no workflow edit.

Fix: never execute candidate code in the integrity job. Move integrity to a separate `pull_request_target` workflow (its definition then comes from base, which also closes H6). In it: check out base, `npm ci --ignore-scripts` in the base tree, add the candidate as a data-only worktree (`git fetch origin pull/$N/head` or the merge ref), and run the base tool with `cwd` = base so `typescript` resolves from base's lockfile. No `npm ci` on the candidate, no candidate scripts, read-only token. Also protect `package.json`, `package-lock.json` and `.npmrc`. Accept and document that `run.mjs` in `build-and-test` is inherently candidate-controlled (it runs after candidate install), so it is a correctness check, not a tamper check.

### H1. High: only assertion-call text inside a test body is measured. Every other way to weaken an existing test is clean + green.

The inventory records `assert*(...)`/`check(...)`/`expect(...)` call text inside each test callback. It does not look at control flow in the body, at module scope (imports, helpers, constants, data tables), or at harness code. All of these ran clean + green against real tests in `test/longitude.test.mjs`:

| Edit (one line each) | integrity | run.mjs |
|---|---|---|
| Helper tolerance `const near = ... < 1e-8` -> `< 1e9` (helper used by 3 tests) | clean | 685/685 pass |
| `return;` as first statement of an existing test | clean | 685/685 pass |
| `import assert from "node:assert/strict"` -> `"node:assert"` (loose `equal`/`deepEqual`) | clean | 685/685 pass |
| Replace the assert import with `const assert = new Proxy(()=>{}, { get: () => () => {} })` | clean | 685/685 pass |
| Delete a helper-based check line `near(+line[1], 140);` | clean | 685/685 pass |
| Wrap two `assert.match` lines in `const never = () => { ... };` (never called) | clean | 685/685 pass |
| Change a module-scope input `lon: 179.9` -> `lon: 170` (assertion text unchanged) | clean | (fails here only because code and test disagree; integrity did not notice) |

8 inventoried tests have 0 counted assertions because they assert only through helpers (e.g. `test/gps-cdi.test.mjs::approach entered inside 2 nm ramps from the current width`, `test/radio.test.mjs::NAV bearings near the pole and due north`, `test/trip-planning.test.mjs::trip planning: density altitude ...`). Their bodies are entirely unprotected.

The README claim "while still catching each kind of weakening" and "This covers changed expected values, loosened tolerances" holds only when the value or tolerance is literally inside the assertion call.

Repro: `muts.js` mutations `helperdel`, `deadclosure`; inline edits M1 to M4 via `mut.sh` (commands in the Appendix).

Fix: per existing test, hash the normalized body and require approval on any change unless the change is insert-only, where every inserted statement is an expression statement whose callee matches `ASSERT_CALL` (a statement-level diff, so `return;`, reassignments, and wrappers are not insertions of assertions). Also hash each test file's "prelude" (the file with test call bodies removed: imports, helpers, constants, harness) and treat a change as `protected-changed`. This keeps "add a test" and "add an assertion" approval-free.

### H2. High: tests the inventory cannot name are not protected at all, and the floor has slack to lose them.

- `test(name + " ...", fn)` (computed name) is skipped by `extractTests`. `test/plan-limit.test.mjs` has 0 inventoried tests and 8 runtime tests.
- Template-literal names are inventoried as one entry, `dynamic: true`, and `run.mjs` skips them ("checked by count only", but there is no per-test count, only the global floor). 4 such loops exist.

Repro (run):

```sh
./mut.sh M6 "require('fs').unlinkSync('test/plan-limit.test.mjs')"
#   integrity: 692 -> 692, result=clean ; run: tests 677, pass 677 (floor 671)
./mut.sh M7 "...replace 'for (const [name, data] of [[\"no data\", {}], [\"a flight plan\", DATA]]) {' with 'for (const [name, data] of []) {' in test/nxi-mfd-aux-fpl.test.mjs"
#   integrity: result=clean ; run: tests 681, pass 681
```

Adding filler tests (approval-free) restores any slack used.

Fix: fail the inventory on any `test`/`it` call whose name it cannot resolve (require literal or template names), and record the runtime count per file (or per template test, the number of expansions in base's run) and fail if a file's runtime count drops. Set `tests.min` to the actual count (685) and raise it automatically, or replace it with per-file counts.

### H3. High: hidden or skipped tests pass the runner through name collisions and suite-level skips.

1. `run.mjs` builds one global `ran` set of names across all files and subtests. A test hidden in file A is "present" if any other file runs a test with the same name.
2. Suite skips do not reach the `# skipped` total. On Node 22.24.0 and 26.15.0 alike, `describe.skip(...)` and `describe("x", { skip: true }, ...)` produce `ok N - x # SKIP` but `# skipped 0` (tested in `tap/b.test.mjs`). The integrity tool sees `describe.skip(` by regex but not `describe(name, { skip: true }, fn)`.

Repro (run):

```sh
# dupname: hide with `if (process.env.NEVER) test("date line: projection ...", ...)` and add
# test/zz-extra.test.mjs with test("date line: projection ...", () => { assert.ok(true); })
#   integrity: 692 -> 693 (+1 new), result=clean ; run: tests 685, pass 685
# describeoptdup: wrap the same test in describe("wrapped", { skip: true }, () => { ... }) plus the filler file
#   integrity: result=clean ; run: tests 685, pass 685, skipped 0
```

Without the filler, the runner does catch both (`missing-from-run`), so the guard works only when names are unique.

Fix: key `ran` by file and full path (TAP gives `# Subtest:` nesting and the file in the location comment, or use the JSON-ish `--test-reporter=spec` alternative: better, write a tiny custom reporter that emits `{file, name, nesting, skip, todo}` per event). Count any `# SKIP`/`# TODO` directive on any line, suites included, instead of trusting the totals. Have the inventory read `skip`/`todo` from `describe` option objects too.

### H4. High: unprotected harness files feed the browser check and benchmark.

`scripts/serve.mjs` serves every file the browser check and the bench load, and is not protected. `test/browser/verify.mjs` is only measured inside the `cases` object; its `verify()` loop is unmeasured.

Repro (run): `servehack.js` adds one line to `serve.mjs` that rewrites `verify.mjs` in flight so a caught error is pushed as a pass, and inserts a stand-in regression (a throw in the HSI case):

```
integrity: result=clean
PASS Classic HSI: heading, signal and receiver failures have distinct indications
chromium: 23/23 passed
```

Control without the serve edit: `FAIL Classic HSI ...`, `chromium: 22/23 passed`, exit 1. The same one-line change directly in `verify()` (`swallow.js`) is also clean and 23/23. `serve.mjs` can equally serve a shortened `bench/bench.mjs`, so "the workload is protected" does not hold.

Fix: protect `scripts/serve.mjs` and `package.json`; cover `verify.mjs` outside `cases` by the prelude hash from H1. Have `browser-check.mjs` compare the set of row names to the inventoried case names (not just a count of 23).

### H5. High: `workflow_dispatch` (and any non-PR event) auto-passes integrity, producing a green `ci` on the PR's head SHA.

The approval step does `if [ "$EVENT" != pull_request ]; then ... exit 0`. With `workflow_dispatch`, `BASE` is empty and falls back to `HEAD^`, and the job succeeds whatever it found. Check runs for the PR run are attached to the head SHA (`gh api .../commits/fff5cbf.../check-runs` lists `ci`, `integrity` etc. on `fff5cbf`). A dispatch on the PR branch (`gh workflow run CI --ref verification/w0-baseline`) runs at the same SHA and adds a newer successful `ci` check run, which branch protection matches by name.

Not executed (it would create a run on the real repo); conclusion from the workflow code and the check-run association above.

Fix: exempt only `push` to `refs/heads/main`; fail on violations for every other event. Or drop `workflow_dispatch` from CI.

### H6. High (documented, but currently live): the workflow can drop its own guard, and nothing required enforces it.

Edit `needs: [build-and-test, browser, integrity]` to drop `integrity` (and delete the job): the harness reports `protected-changed: .github/workflows/ci.yml`, but in real CI the job no longer exists, so nothing reports it and `ci` is green. A new workflow file with a job named `ci` also creates a passing `ci` check. Branch protection today (`gh api .../branches/main/protection`): required check only `build-and-test`, `strict: false`, `enforce_admins: false`, no required reviews, no CODEOWNERS file. So PR #49 itself is mergeable now with integrity red.

Fix: C1's `pull_request_target` workflow, with a uniquely named check (for example `verification-integrity`) made required. That check's definition cannot be changed by the PR.

### M1. Medium: a crash in `check` is reported as "violations" and can be approved, blind.

`if node ... check ...; then clean; else violations` maps every non-zero exit (uncaught exception, OOM, bad JSON) to `violations`. Snapshot crashes do fail closed (default shell is `bash -e {0}`, confirmed in the log). Repro (run): truncated `cand.json` (`{"tests":`): `CI-form: result=violations (exit 1)`, no report file written. A cand file missing `thresholds` also exits 1. The approver is told to "see the integrity artifact", which does not exist.

Fix: `check` exits 1 only after writing the report with violations, and 2 on any error (wrap main in try/catch). CI: `rc=$?`; 0 clean, 1 with a non-empty report is violations, anything else fails the job.

### M2. Medium: the label path is not tied to a commit, persists, and does not work the way the README says.

- The label is read from the event payload (`github.event.pull_request.labels`). `labeled` is not a trigger, and a re-run reuses the original payload, so "re-run the job after approving" never sees a label added after the run. Only a new push (or close/reopen) picks it up.
- Once present, the label approves every later push to an owner-authored PR. Every PR opened by Chris's agents is owner-authored, so the label is a standing bypass for all later commits.
- For bootstrap it is the only route (the owner cannot approve his own PR), so it is not "optional" as README's owner-only list says.

Fix: bind label approval to a SHA, for example require the label AND a `verification-approved: <sha>` comment by the owner (queried live), or remove the label on `synchronize` in the base workflow. Add `labeled` to the `pull_request(_target)` types.

### M3. Medium: green CI on main can hide violations.

On `push`, the approval step always exits 0, even with `result=violations`. Direct pushes to main are possible (`enforce_admins: false`, no required PR). For multi-commit direct pushes where `before` is unreachable, the fallback compares only `HEAD^`. Main shows a green `ci` with weakened evidence.

Fix: on push, look up the merged PR for the SHA (`gh api repos/:r/commits/:sha/pulls`) and require its approval state; otherwise fail (or at least post a non-green neutral check).

### M4. Medium: the aggregate `ci` passes vacuously on empty `needs` and does not know about jobs added later.

`for r in $RESULTS` with an empty string runs zero iterations and exits 0 (run). A future job not added to `needs` is ignored. Skipped, cancelled, timed-out (`failure`) and matrix results are handled correctly by the current loop.

Fix: assert the count (`[ "$(wc -w <<<"$RESULTS")" -eq 3 ]`), and add a self-test that parses ci.yml and checks `needs` equals all other job ids.

### M5. Medium: bootstrap measures nothing.

With no tool in base, the job exits after the warning; the run log shows "No files were found with the provided path: verification/reports/". The owner approves PR #49 without any report. After merge, the first push to main has `before` = pre-merge main (no tool), takes the same branch, and passes because the event is `push`. That is safe but uninformative.

Fix: in bootstrap, run the candidate's tool against base and candidate as report-only and upload it, so the approval is informed.

### L1. Low: `new-test-without-assertions` is both trivially bypassed and noisy.

Bypass (run): add `const check = () => {};` at module scope and `test("new vacuous", () => { check(1); })`: `result=clean`. `assert.ok(true)` also counts. False positive (run): `test("new: wrap is exact at 180", () => { near(Math.abs(-180), 180); })` (using the file's own helper) gives `new-test-without-assertions`. Fix: resolve module-local helpers that contain assertions; reject callees named `check` that are not the harness's.

### L2. Low: textual matching false positives on legitimate edits.

Reformatting one `assert.doesNotMatch(...)` across lines with a trailing comma: `assertion-changed` (run). Retitling `great-circle` to `great circle`: `removed-test` (run). Renaming a test file: `removed-test` x6 plus a false `new-test-without-assertions` for a helper-only test (run). CRLF versus LF in test files and in protected files: no false positive (run). Fix: normalize via the TS printer (or strip trailing commas) before comparing; accept the retitle cost or match by body hash.

### L3. Low: protected-file blind spots.

- `SKIP_DIRS.has(e.name)` skips any directory named `dist`, `node_modules`, `.git`, `.claude` at any depth. Repro (run): new `verification/oracles/dist/a.json` is not reported; `verification/oracles/x/a.json` is (`protected-added`).
- `fileHash` decodes as UTF-8 and folds CRLF to LF: bytes `50 FF 51` and `50 FE 51` hash equal (run). Harmless today (all fixtures are text) but wrong for future binary oracles.

Fix: skip only root-relative paths; hash raw bytes for non-text files.

### L4. Low: runner name parsing.

Node 22 and 26 emit identical TAP for the edge cases (run): `#` as `\#` (handled), backslash as `\\` and newline as `\\n` (not unescaped, so such a name would be a false `missing-from-run`; none exist today). Stripping ` #\d+$` turns a real name "foo #2" into "foo". `allowed_skips` is compared by count, not by name. Subtests (`t.test`) are never checked by name.

### L5. Low: base selection.

`BASE` is `github.event.pull_request.base.sha`, while the measured tree is the merge commit. If they diverge, changes on main are attributed to the PR. `HEAD^1` of the merge commit is the exact base. `strict: false` lets a PR merge after main moved without a re-measure.

## Claims that held

- Base tool and base policy are used for both snapshots; candidate edits to `inventory.mjs`, `policy.json` and the globs are flagged (`protected-changed`) rather than obeyed.
- Caught as expected: deleting a test, changing an expected value inside an assertion, wrapping an assertion in a module-level helper (`fewer-assertions` + `assertion-changed`), renaming or moving a test file (`removed-test`), `test.skip`, `test["skip"]` (as removed-test), `{ todo: true }`, `t.skip()`, `.only`, `describe.skip(`, lowering `tests.min`, removing `browser_checks.min`, editing a fixture, editing ci.yml (in the harness), a BOM on the policy.
- Runtime guards caught `{ skip }` passed through a variable and `t.skip` called through an alias, which integrity missed.
- Legitimate growth passes with no approval: a new test with assertions (`+1 new, +1 assertions, clean`) and an added assertion in an existing test (`+1, clean`).
- Approval jq: `--paginate | jq -s 'add // []'` merges pages correctly; a `gh api` failure gives `NONE` (fails closed); DISMISSED and CHANGES_REQUESTED after an approval correctly win.
- `ci` aggregate: skipped, cancelled, timed-out and failed needs all fail it; the bench gate's `!(got <= limit)` fails closed on missing data.

## Appendix: harness and mutation files

All in the scratchpad: `integ.sh`, `mut.sh`, `muts.js`, `muts3.js`, `muts4.js`, `swallow.js`, `servehack.js`, `stats.js`, `tap/a.test.mjs`, `tap/b.test.mjs`. Each mutation is run as `./mut.sh <label> "process.argv[1]='<name>'; require('../muts.js')"`.
