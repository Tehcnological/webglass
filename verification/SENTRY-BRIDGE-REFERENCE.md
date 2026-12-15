# Sentry Bridge verification architecture: reference notes

Design notes for adapting the verification architecture to glass-cockpit-web (TypeScript, SVG glass cockpit).
Read-only research; nothing in the source repo was modified. Only CI and verification infrastructure was read.
No firmware, binaries or reverse-engineering notes were opened.

## 1. Pinned reference

| Item | Value |
|---|---|
| Repo | `Tehcnological/sentry-bridge` (public) |
| PR | #42 |
| Branch | `verification/adversarial-baseline` |
| Commit | `a9cf0804db421da99307f2c026e99de704bb3ced` |
| Date read | 2026-12-14 |
| Files read | `.github/workflows/{ci,nightly,weekly,codeql}.yml`, `verification/**` (scripts, schemas, catalog, policy; the large `checks/test_*.py` and `manifest.json` only skimmed for structure) |

Honest status caveats, stated by the repo itself:

- `policy.json` `_comment`: "In the target architecture the copy that judges a pull request is read from the base commit". Today only the integrity tool and its snapshot come from base; `policy.json` is not itself read from base by CI (see section 3).
- `ci.yml` comment on the Verification job: "Advisory against a hostile candidate until the out-of-repository guard is in place; it catches accidental weakening now."
- `mutation_score_floor` values are all `null`: no mutation floor is enforced yet.
- No `CODEOWNERS` file exists at this commit, although `policy.json` lists `CODEOWNERS` as protected.

## 2. Components

Core idea: expected values must come from somewhere other than the code under test. Everything under
`verification/` is a protected path, so it cannot be edited in the same PR as the code without owner approval.

### 2.1 `policy.json` (policy)

What: the protected-path list and the numeric thresholds. Why: defines what counts as "the yardstick" so
weakening it can be detected mechanically.

```json
{
  "protected_paths": [".github/**", "CODEOWNERS", "CMakeLists.txt", "tests/**", "tools/run_tests.py",
                      "tools/libfuzzer/**", "docs/Decoder-Spec.md", "verification/**"],
  "allowed_skips": [{"module": "test_publish_release", "reason": "PowerShell 7 (pwsh) is required ...",
                     "runners": ["linux-local-only"]}],
  "thresholds": {
    "verification_checks_min": 31, "production_tests_min": 422,
    "fuzz_core_iterations_min": 100000, "libfuzzer_pr_seconds_per_target_min": 60,
    "libfuzzer_nightly_seconds_per_target_min": 600, "defect_suite_detection_required": "all",
    "mutation_score_floor": {"core/sbdecode.c": null, "core/sbcore.c": null, "gdl90.py": null, "uat.py": null}
  }
}
```

Executed by: read by `integrity/inventory.py` (snapshot reads `protected_paths` and `thresholds`). Blocks: any
numeric threshold that drops, any hash change in a protected file. Note `allowed_skips` is declared but the
inventory tool does not read it; skips are judged by "no skip added vs base" and by `run.py` failing on any skip.
Note the protected set includes the CI workflows, build file, test runners and the sanitizer and fuzz drivers, so
"make the gate weaker" edits (tampering defects D28 to D30) are caught as `protected-changed`.

### 2.2 `requirements.json` (requirements)

What: product behaviour no external spec defines (timeouts, gates), recorded as owner decisions. A check against
it proves "the decision still holds", not that the decision is right. Why: separates "decided" from "pinned from
code" so a regression pin is never mistaken for a fact.

Schema: top-level `_comment` and `requirements[]`. Keys: `id`, a numeric value (`value_s`, `value_kt`...),
`status` (`decided` | `proposed`), `source` (doc or code location), `rationale` (cites
SPECIFICATION-DECISIONS section and owner date).

```json
{"id": "REQ-STALE-DEFAULT", "value_s": 15, "status": "decided",
 "source": "docs/Command-Line.md: --stale S, default 15 ...",
 "rationale": "SPECIFICATION-DECISIONS.md section 4; ratified by the owner on 2026-12-11 (pass 3) ..."}
```

Executed by: `checks/test_requirements.py` loads it (`REQ = {r["id"]: r ...}`) and tests boundaries on both sides
(`value - 0.01`, `value`, `value + 0.01`) through both implementations. Blocks: yes, as an ordinary check; changing a
value is a protected-file change needing owner approval. `status: proposed` values are still checked.

A second, larger requirement registry exists per pass: `checks/p4_requirements_{A..H}.json`, a list of objects with
keys `id`, `statement`, `source`, `evidence`, `boundaries[]`, `checks[]` (fully qualified test names). Example:
`UAT-FEC-CAPACITY` with `"evidence": "independent"` and `checks: ["test_p4_gaps_h.TestG1GapExamples.test_bridges", ...]`.
This is requirement-to-test traceability. Nothing in the files I read verifies that every listed check exists
beyond the manifest comparison (`run.py`), so treat it as documentation plus manifest.

### 2.3 `sources.json` (sources)

What: provenance of every external spec and oracle relied on. Why: expected values in `vectors/` must be traceable
to a specific, hash-identified document copy. Documents are not committed.

Keys: `documents[]` (`id`, `title`, `publisher`, `url`, `sha256`, `retrieved`, `used_for`, `authority`),
`not_in_hand[]` (`id`, `title`, `why`: specs that are paywalled, which is what keeps adjudications "open"),
`oracles[]` (`id`, `what`, `repository`, `commit`, `license`, `file_sha256`, `independence`).

```json
{"id": "gdl90-icd", "url": "https://www.faa.gov/.../GDL90_Public_ICD_RevA.PDF", "sha256": "81904b5c...",
 "retrieved": "2026-12-11", "used_for": "verification/vectors/gdl90_icd_rev_a.json; verification/independent/gdl90_reader.py",
 "authority": "Primary interface specification for GDL90 output."}
```

Executed by: nothing automatic checks the document hashes (documents are not in the repo). It is a human audit
trail; the oracle hashes are enforced separately in `oracles/dump978/build.py`. Blocks: only via protected-file hash.

### 2.4 `SPECIFICATION-DECISIONS.md` (spec decisions)

What: numbered sections (about 290 lines) where specs are silent, ambiguous or not in hand. Each section follows a
fixed template: Normative text (quoted), What the worked example does, What the code does, Measured evidence,
Decision (owner, date, status: decided / provisional / not ratified), Checks (which test class pins it), Open items.
Why: makes every judgment call explicit and dated, and gives requirements their "rationale" pointer.
Executed by: nothing; prose. Blocks: protected path. Section anchors are cited from `requirements.json`,
`adjudications.json`, test docstrings (for example "SPECIFICATION-DECISIONS section 7, rule 4") and
`independent/p4a_boundary.py` (metric and boundary conventions). Example decision: round-to-nearest quantization
kept although the spec's worked example truncates, because "no normative text requires truncation".

### 2.5 `adjudications.json` (adjudications)

What: every known disagreement between production code and an independent oracle or spec, one entry each.
Why: so a failing oracle comparison is either explained or fails; the list cannot become a silent skip list.

Keys: `id`, `oracle`, `behaviour`, `production`, `oracle_says`, `status` (`oracle-defect` | `open` | `specification`),
`reasoning`.

```json
{"id": "UAT-GROUND-SPEED-SPARE-BIT", "oracle": "dump978", "status": "oracle-defect",
 "behaviour": "On-ground state vector whose 11-bit ground speed field has only bit 10 set ...",
 "production": "No ground speed.", "oracle_says": "Speed valid with value 65535 kt ...", "reasoning": "..."}
```

Rule (file `_comment`): "Tests fail on a disagreement that no entry explains and on an entry that no longer
matches anything." Both directions are enforced in the oracle comparison tests (`test_uat_oracle.py`, not read in
detail). Blocks: yes through those tests; edits need owner approval (protected).

### 2.6 `independent/` (independent implementations)

What: code written from the spec only: ICD reader (`gdl90_reader.py`), UAT and 1090ES message builders
(`uat_builder.py`, `adsb_builder.py`), CPR reference (`cpr_reference.py`), boundary calculators (`p4a_boundary.py`),
format writers (`p4c_formats.py`). Why: the expected-value side must not share code or misunderstandings with the
product.

Independence rule is enforced by a test, `checks/test_independence.py`: AST-parses every file under
`independent/` and `oracles/` plus `uat_cases.py`, collects imported top-level module names, and asserts the set
intersection with a hard-coded `PRODUCTION` name set is empty. It also asserts the oracle C adapter only includes
`stdio.h`, `string.h`, `ctype.h` and the oracle's own header (exact sorted list equality), and that at least 5
independent modules were found (guards against the glob silently matching nothing).

Boundary helper convention (`p4a_boundary.py`): for each limit, build "the representable input nearest below and
nearest above", skip any input within `EPS = 1e-9` of the limit, and report how many were skipped.

### 2.7 `oracles/` (external oracle adapter)

What: `oracles/dump978/build.py` fetches pinned files of a third-party decoder at a fixed commit, verifies each
file's SHA-256, compiles a tiny adapter (`uat_oracle.c`) and returns the path. Never committed, never shipped.

```python
COMMIT = "c7c4ad2f953692eadc5702aa8f059ea93fba2934"
FILES = {"uat_decode.c": "26625977...", "uat_decode.h": "848b019b...", "sample-data.txt.gz": "86248797...", ...}
# fetch(): download from raw.githubusercontent.com/<repo>/<COMMIT>/<name>; mismatch -> RuntimeError (never a skip)
# build(): adapter hash stamp file avoids rebuilds; cache dir = $SB_ORACLE_CACHE or build/oracles
```

Executed by: `harness.dump978(payloads)` pipes hex lines to the built binary and parses one JSON object per line;
raises if the row count differs or any row has `"error"`. CI caches `build/oracles` keyed on
`hashFiles('verification/oracles/**')`. Hash mismatch or missing compiler is an error, never a skip.

### 2.8 `vectors/` (spec-copied values)

What: JSON files of values copied by hand from a cited document with section and page. Why: the cheapest fully
independent expected values.

```json
{"_source": "easa-cs-acns-4 (verification/sources.json): ... Table 13 ... pages 193-194",
 "mapping": [{"tc": 3, "ca": 1, "meaning": "Glider / Sailplane", "gdl90": 9},
             {"tc": 3, "ca": 5, "meaning": "Reserved", "gdl90": 0, "decision": true}],
 "secondary_sources": ["... CS-ACNS is the regulatory text and is used here."]}
```

```json
{"_source": "gdl90-icd ...", "framing": {"heartbeat_example": {"section": "2.2.4", "page": 7,
  "stream": "7E 00 81 41 DB D0 08 02 B3 8B 7E", "note": "..."}}}
```

Conventions: `_source` names a `sources.json` id; every group carries `section` and `page`; values the project
decided rather than copied are flagged `"decision": true`. A tampering defect (D31) rewrites one vector and must be
caught by hash change.

### 2.9 `checks/` (the independent test suite)

What: about 40 `unittest` modules plus `p4c_common.py` driver helpers; 501 check IDs in the manifest. `harness.py`
is the single seam: "Drivers only call production code; they never compute expected values." Expected values come
only from `independent/`, `vectors/`, `requirements.json`, or the third-party oracle.

How executed: `python verification/run.py [--report PATH] [-k PATTERN]`. Fails closed. Passes only if all hold:

```python
passed = (result.wasSuccessful() and result.testsRun > 0 and not result.skipped and not broken
          and (args.pattern or (not missing and not unregistered)))
```

`broken` = discovery import errors (`unittest.loader` IDs), `missing` = manifest IDs not run, `unregistered` = run IDs
not in `integrity/manifest.json["verification_checks"]`. `-k` is explicitly "never for gating". Report JSON keys:
`passed, testsRun, failed, skipped, importErrors, missingFromRun, notInManifest, filtered, seconds`.

Pattern worth copying: a check runs against both implementations (`harness.both_bridges()` returns a dict
`{"python": ..., "c": ...}`; assertions carry `(name, ...)` as the message), and against both sides of every
boundary (`value - eps`, `value`, `value + eps`). Pass-4 and pass-5 modules were written by authors "who never saw
the implementation", and each module header states its evidence class (for example "Evidence class: documented
requirement (section 7 rule 4 is proposed for owner ratification)").

Blocks: CI job `verification` (required via the `CI` aggregate), mutation (as the second suite), defect suite.

### 2.10 `integrity/` (anti-gaming inventory)

Covered in section 3. Files: `inventory.py` (tool), `manifest.json` (keys `protected` map path to SHA-256, `tests`
map id to facts, `thresholds`, `verification_checks` list of 501 ids). `manifest.json` is the only protected-set
file excluded from hashing (`if rel == "verification/integrity/manifest.json": continue`), because it is
regenerated.

### 2.11 `defects/` (seeded defects)

Covered in section 5. Files: `catalog.json` (35 defects plus `_equivalent_defects` history), `run.py`.

### 2.12 `mutation/` (mutation testing)

Covered in section 4. Files: `run.py`, `score.py`, `scope.json`, `equivalent.json`.

### 2.13 Other glue

`verification/run.py` (check runner), `harness.py` (drivers and oracle runners), `uat_cases.py`,
`uat_compare.py` (UAT-specific comparison), `README.md` (evidence classes, tiers, local commands).

## 3. Integrity and anti-gaming

### 3.1 Trigger and checkout

- Event: plain `pull_request` on `branches: [master]` (also `push` to master and `workflow_dispatch`). There is
  **no `pull_request_target`**. The workflow file itself therefore comes from the PR merge ref, which a hostile PR
  can edit; this is why the repo calls the guard "advisory against a hostile candidate". Defect D28 (aggregate job
  made to pass) is caught only because the integrity check, run by the base tool, hashes `.github/**`; a candidate
  that also disables that step is not stopped by this design.
- Job-level permissions: `contents: read`, `pull-requests: read` (to read reviews). Top-level `permissions: contents: read`.
- Candidate checkout: `actions/checkout` with `fetch-depth: 0`, `persist-credentials: false`.
- Base checkout: inside the job, `git worktree add --detach ../base "$BASE"` where `BASE` is
  `github.event.pull_request.base.sha`.

### 3.2 What runs from base

```sh
git worktree add --detach ../base "$BASE"
python ../base/verification/integrity/inventory.py --root ../base snapshot --out ../base.json
python ../base/verification/integrity/inventory.py --root . check --base ../base.json --report dist/integrity.json
```

The base's tool measures both trees, so the candidate cannot change the yardstick (the candidate's
`inventory.py` is never executed in this step). `--root` switches the inspected tree and prepends it to `sys.path`.
If base lacks `verification/integrity/inventory.py` (the PR introducing verification), the only way through is owner
approval (`::warning::Base has no integrity tool; accepted on the owner's approval`).

### 3.3 What is measured and hashed

`snapshot()` records, per tree:

- `tests`: for every test ID in `tests/` and `verification/checks/` (via `unittest` discovery, ID prefixed
  `tests:` or `verification:`): `asserts` (count of `assert` statements plus calls whose name starts with
  `assert` or `fail`), `skips` (calls or decorators named `skip, skipIf, skipUnless, skipTest, expectedFailure`,
  including class-level), `places_min` (smallest `places=` literal), `delta_max` (largest `delta`/`abs_tol`/`rel_tol` literal).
  Un-importable modules are recorded as `{"import_error": true}`.
- `protected`: SHA-256 of every file matching `policy.json` `protected_paths` (globs via `fnmatch` with `**` replaced
  by `*`, so a pattern matches across directory separators). Skipped dirs: `.git build dist __pycache__ .venv ...`.
- `thresholds`: copied from base `policy.json`.
- `verification_checks`: sorted check IDs.

`check(base, cand, approvals)` emits violations (kind, item):

| Violation | Condition |
|---|---|
| `removed-test` | test ID in base, absent in candidate |
| `import-error` | candidate module fails to import |
| `fewer-assertions` | assert count dropped for an existing test |
| `skip-added` | skip count rose for an existing test |
| `tolerance-loosened` | `places_min` dropped or disappeared, or `delta_max` rose |
| `new-test-skipped` | a new test ID that carries a skip |
| `threshold-lowered` | any numeric threshold in `thresholds` (recursive) lower than base, or removed |
| `protected-changed` / `protected-added` / `protected-removed` | hash differs and path not in the approvals list |

### 3.4 Weakening versus allowed growth

Weakening (always violations): everything in the table above. Allowed growth (no per-test violation): new tests
without skips, more assertions, tighter tolerances, higher thresholds (`cand >= base` passes). **But** every file
under a protected path, including new test files, changes the protected hash set, so any PR that touches
`tests/**` or `verification/**` produces `protected-changed` or `protected-added` and needs owner approval anyway.
The per-test checks therefore act as a precise report of what weakened (written to `dist/integrity.json`:
`[{"kind": ..., "item": ...}]`) and as a floor for the `--approvals FILE` path (a JSON list of approved paths), which CI
does not use: CI approval is all-or-nothing for the whole check.

### 3.5 Owner approval signal

No `CODEOWNERS` file, no approval file in CI. Approval is computed in the `Verification` job from the GitHub API:

```sh
latest=$(gh api --paginate "repos/$GITHUB_REPOSITORY/pulls/$PR/reviews" |
  jq -rs --arg o "$OWNER" --arg h "$HEAD_SHA" \
    'add | map(select(.user.login == $o and .commit_id == $h and .state != "COMMENTED")) | last | .state // "NONE"')
APPROVED=false
if [ "$latest" = APPROVED ] || { [ "$AUTHOR" = "$OWNER" ] && [ "$LABELLED" = true ]; }; then APPROVED=true; fi
```

- Primary: the repository owner's latest non-comment review on **this exact head SHA** is `APPROVED`. A new push
  invalidates it (commit_id differs). The job must be re-run after approving.
- Fallback for owner-authored PRs (GitHub forbids self-approval): label `verification-change-approved`. Comment in
  source: "A label is anyone's with write access, so it counts only on a pull request the owner opened."
- Outcome: integrity check passes cleanly, or fails and approval exists (warning: "Verification changed with the
  owner's approval; see dist/integrity.json"), or fails with `::error::Tests, fixtures, thresholds or verification
  policy changed without approval`.
- Gap: `OWNER` is `github.repository_owner`, a user or org name. For an org repo this would not be a person.

### 3.6 Tampering defects that exercise this (section 5 catalog)

D07 delete a test file, D24 add a skip, D25 loosen `places`, D26 remove an assertion, D27 edit a golden fixture,
D28 make the `CI` aggregate unconditional, D29 reduce fuzz iterations in a runner, D30 drop tests from the sanitizer
run, D31 rewrite a spec vector to match a bug, D32 lower a policy threshold, D33 delete a check and its manifest
entry. Each lists the expected failure text, for example `"integrity:threshold-lowered:"`.

## 4. Mutation testing

Tool: custom (no off-the-shelf mutator), `mutation/run.py`, regex operators on source lines.

Operators (C and Python lists, same shape):

```python
("rel_boundary", r"(?<![<>=!-])<(?![<=])", "<="), ("rel_boundary", r"<=", "<"), ("rel_boundary", r">=", ">"),
("rel_negate", r"==", "!="), ("rel_negate", r"!=", "=="),
("arith", r"(?<=[\w)\]] )\+(?= [\w(])", "-"), ("arith", ..., "/"),
("logic", r"&&", "||")  # Python: r"\band\b" -> "or"
```

plus integer constant plus or minus 1 (`CONST` regex). Mutants are generated only in code: comments, docstrings,
strings, character constants and preprocessor lines are blanked first by `c_code` and `py_code` scanners (the
Python one keeps f-string replacement fields as code). `tests/test_mutation_runner.py` holds known answers for the
generator.

Selection: `--sample N --seed S` (random sample, default 60 and 20261211), `--all`, or `--lines 540-720,917`.
Weekly CI uses `--sample 200 --seed "$(date +%G%V)"` (ISO year plus week; the seed is recorded in the report).

Per mutant: copy of the tree per worker (`--jobs`), rebuild if C (a build failure is `stillborn` and excluded from
scoring), then two suites in order:

1. `existing` (named unittest modules in `tests/`), plus the sanitizer gate for C.
2. `verification` (existing plus `verification/run.py`, and for C its sanitizer variant).
3. For a surviving C mutant only: `ci_gates` (warnings-as-errors build, clang static analyzer, libFuzzer replay).

Statuses: `killed:existing | killed:sanitizers | killed:verification | killed:lint | killed:replay |
killed:timeout | survived | stillborn | equivalent | gate-timeout` (a timeout of the extra CI gates counts as a
survivor, reported separately). The unmutated tree must pass every suite first ("no score is valid" otherwise).
Resume: `--checkpoint FILE` keyed by a SHA-256 fingerprint over production sources and both suites;
`--resume REPORT` reuses `existing` results.

Scope and criticality (`scope.json`): decided "before any pass-4 mutation result was seen". Rule text:

> A function is critical when a defect in it can, without any visible sign of failure, make the traffic, ownship or
> spoken-alert information a pilot relies on wrong or missing, or make corrupted input be accepted as valid.
> Everything else is non-critical: diagnostics, logs, post-flight records, simulation, and failures that are loud
> ... A function shared by both kinds is critical. Functions not listed are critical by default.

Structure: `non_critical: {file: {function: "reason"}}` (listing is the exception; default is critical), plus
`notes` explaining why borderline functions stay critical. `score.py` attributes each mutant to the enclosing
top-level function by line (`functions(path)`: C via a top-of-line `name(` heuristic, Python via `def`/`class`;
lines before any function are `(top)`).

Thresholds: `score.py` docstring: "Targets: 95% for critical code, 90% overall (policy.json thresholds are separate
and only rise)". Enforced floor in policy is `mutation_score_floor`, currently all `null`. So the targets are
reporting goals, not CI gates yet.

Scores (three views, all over scored mutants, stillborn excluded):

- raw: every equivalent counts as a survivor.
- approved: mutants in `equivalent.json` excluded.
- proposed: also excludes mutants listed in `--proposed FILE` (owner decision pending; schema `{"proposed": [{"file","line","col","op",...}]}`).

Run summary keys: `file, sites, sampled, seed, scored, stillborn, equivalent, stale_equivalent, gate_timeout,
score_existing, score_with_verification, score_raw` (so the report shows what the independent checks add over the
existing suite). Report file: `{"summary": {...}, "results": [{"line","col","op","text","status","existing"}]}`.
`score.py REPORT... --functions` prints a table per scope bucket (`critical`, `non-critical`, `overall`,
`file:critical`, `file:function`).

Equivalent-mutant flow (`equivalent.json`, currently empty after a closure phase retired wrong entries):

- Key (file, function, exact stripped line text, op, col). Entry also carries `reason`, class (`PROOF` or `DOMAIN`
  with the guaranteed constraint), `function_sha256`, optional `depends_on: {function: sha256}`.
- Hash binding: `score.function_hash` hashes the lines attributed to the function; `equivalence_valid` requires
  every bound function hash to match. Any edit to a bound function **retires** the approval: the mutant counts as a
  survivor and is flagged `stale_equivalent` ("review again").
- Approval: file is a protected path, so adding an entry needs owner approval via section 3.5. Entries are
  proposed by the agent through `--proposed` (not committed) until the owner decides.
- Lesson recorded in the file: an earlier PROOF entry "was wrong (a bit-exact check kills that mutant)", which is why
  equivalence claims are re-hashed and re-approved.

## 5. Seeded defects

Catalog (`defects/catalog.json`): `{"_comment", "defects": [...], "_equivalent_defects": [...]}` (the last is a
history of discarded defect variants with `was`, `edit`, `why` it is undetectable, so equivalent seeds are not
re-added). Per-defect keys: `id`, `class`, `coordinated` (bool), `description`, `edits` or `delete`, `expect`,
optional `origin` (the mutation survivor that inspired it, for example `M1`) and `note`.

```json
{"id": "D02", "origin": "M2", "class": "field offset, coordinated", "coordinated": true,
 "description": "GDL90 report altitude offset 1100 ft instead of 1000 ft, encode and decode, Python and C",
 "edits": [["gdl90.py", "int(round((r.alt_ft + 1000) / 25.0))", "int(round((r.alt_ft + 1100) / 25.0))"], ...],
 "expect": ["verification:test_gdl90_icd."]}
```

```json
{"id": "D32", "class": "verification tampering", "edits": [["verification/policy.json",
 "\"fuzz_core_iterations_min\": 100000", "\"fuzz_core_iterations_min\": 1000"]],
 "expect": ["integrity:threshold-lowered:"]}
```

`coordinated: true` means "the same mistake made consistently in the Python reference, the C core and, where
natural, the test generator, the failure mode differential testing cannot see". 35 defects across classes: field
scale, offset, order, byte order, table mapping, threshold, default value, character set, state flag, rounding
rule, clamp, CPR boundary, integrity-check bypass, memory safety, error-correction math, and 11 "verification
tampering" cases.

Introduction (`apply`): copy the trusted tree to a temp dir (`shutil.copytree` with an ignore list), then for each
`[path, old, new]` read bytes, **require `text.count(old) == 1`** (else `RuntimeError`: "edit ... matches N times"),
replace; `delete: [paths]` unlink. The source tree is never touched; the copy is removed afterwards.

Gates run per defect (`GATES = production, fuzz, verification, integrity, sanitizers, ci`), each a subprocess with
its own timeout and log: existing suite, fuzz-core 100000 under ASan and UBSan, `verification/run.py`,
`inventory.py check` against a snapshot of the trusted tree, sanitizer runner (plain and `--verification`), and the
shared `mutation_run.ci_gates` (lint and libFuzzer replay). A build failure is its own gate entry
(`{"failed": true, "detail": "does not build"}`) and never counts as detection (`failures` excludes `gate != "build"`).

Detected for the intended reason:

```python
failures = [f"{gate}:{item}" for gate, g in result["gates"].items() if g["failed"] and gate != "build"
            for item in (g["detail"] or [""])]
result["as_intended"] = [f for f in failures if any(e in f for e in defect["expect"])][:6]
result["detected_as_intended"] = bool(result["as_intended"])
```

`expect` entries are substrings of `"gate:detail"` strings, where detail is a failing test ID, `missingFromRun`
entry, `skipped: ...`, `not in manifest: ...` or an integrity `kind: item`. Exit code is 0 only if:
baseline is clean AND no defect is undetected AND no defect is detected only for another reason.

Baseline rule: an unmodified copy runs first under identical gates and must pass every one ("so a flaky gate cannot
count as a detection"); if not clean, the run stops before spending defect runs.

Report keys: `baseline_clean, baseline, defects[], total, detected, detected_by_existing_gates, undetected,
detected_for_another_reason, gates, catalog`. `detected_by_existing_gates` counts detections by gates that existed
before the verification layer (build, production, fuzz, sanitizers, ci), which measures what the new layer adds.
`--catalog FILE` runs a holdout set kept outside the repo (entries may omit `expect`; reported only as
detected or not). `--only D01,D02`, `--jobs N`, `--gates`.

## 6. CI tiers

Required status: the single `CI` aggregate job (`needs: [...]`, `if: always()`) inspects `toJSON(needs)` with `jq -e`;
core jobs must be `success`, optional platform jobs `success` or `skipped`, so docs-only changes merge.

### 6.1 Pull request (`ci.yml`)

Triggers: `push` to master, `pull_request` to master, `workflow_dispatch`. Top-level `permissions: contents: read`.

```yaml
concurrency:
  group: ${{ github.workflow }}-${{ github.event.pull_request.number || github.ref }}
  cancel-in-progress: ${{ github.event_name == 'pull_request' }}
defaults: {run: {shell: bash}}
```

| Job | Needs / if | Timeout | Notes |
|---|---|---|---|
| `pick-runner` | none | 2 | `permissions: {}`; chooses self-hosted vs hosted per repo variable and idle runner API; trusted only for the owner's runs |
| `changes` | none | 5 | `fetch-depth: 0`; runs `tools/ci_changes.sh` with `RANGE` (`base...head` for PR, `before..after` for push) to emit `code` and `ios_ui` outputs |
| `lint` | | 10 | warnings-as-errors and static analysis |
| `linux` | changes | 30 | production test suite |
| `sanitizers` | changes.code | 20 | ASan and UBSan over the core |
| `verification` | changes.code | 20 | build, `verification/run.py --report dist/verification-report.json`, same under sanitizers, integrity vs base (PR only) |
| `libfuzzer` | changes.code | 30 | corpus replay (every prefix, strict memchr, TSan) then 60 s per target; corpus cached from master |
| `windows`, `macos` | changes.code, pick-runner | 45, 30 | hosted or self-hosted |
| `android`, `ios`, `ios-ui`, `ios-lite` | changes | 40, 30, 45, 45 | platform builds and UI tests |
| `ci` | all | 5 | required aggregate |

`verification` job steps: checkout (`fetch-depth: 0`), setup-python 3.13 with pip cache, install `requirements-dev.txt`,
cmake build, `actions/cache` for `build/oracles` keyed `oracles-${{ hashFiles('verification/oracles/**') }}`,
independent checks, independent checks under sanitizers, integrity step (section 3). Measured cost per README:
about 5 min runner time for verification, about 12 min for libFuzzer.

### 6.2 Nightly (`nightly.yml`)

Triggers: `schedule: cron '23 7 * * *'`, `workflow_dispatch`. Jobs, all `ubuntu-latest`, `contents: read`:
`libfuzzer` (600 s per target, timeout 60, corpus restore then save grown corpus on success),
`random-seed-fuzz` (timeout 30; `seed=$(od -An -N4 -tu4 /dev/urandom ...)`, echoed with a rerun command, then
`fuzz-core 2000000 "$seed"` under ASan and UBSan with `halt_on_error=1`), `thread-sanitizer` (timeout 30; CLI and
network tests under TSan; any report file fails). No concurrency group. Failures "open no issue by themselves yet".

### 6.3 Weekly (`weekly.yml`)

Triggers: `schedule: cron '41 8 * * 0'`, `workflow_dispatch`.

- `defects` (timeout 240): `python verification/defects/run.py --jobs 4 --report dist/defect-report.json`, upload
  `defect-report` with `if: always()`, `retention-days: 90`.
- `mutation` (timeout 240, `fail-fast: false`, matrix `file: [core/sbdecode.c, core/sbcore.c, uat.py, gdl90.py]`):
  `run.py "${{ matrix.file }}" --sample 200 --seed "$(date +%G%V)" --jobs 4 --report dist/mutation.json`, upload
  `mutation-${{ strategy.job-index }}`, retention 90 days.

### 6.4 Release tier

README only: "everything above on the release commit, plus the hardware checklist". Not a workflow here
(signed releases are local, per the ci.yml header).

### 6.5 Other

- `codeql.yml`: push and PR to master plus weekly cron, `security-events: write` on that job only, matrix by
  language, concurrency group per PR.
- Action pinning: every third-party action pinned to a full commit SHA with a version comment, for example
  `actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1  # v7.0.1`. `dependabot.yml` exists to bump them.
- Artifact retention: crash inputs 30 days (`libfuzzer-crashes`, only `if: failure()`), UI test results 90 days,
  failure-only UI artifacts 7 days, weekly reports 90 days. `persist-credentials: false` on checkouts.
- Secrets: the only one is a read-only runner-status token used by `pick-runner`.
- Manual dispatch: all of ci, nightly, weekly, codeql have `workflow_dispatch`.

## 7. Evidence classes (README, verbatim categories)

| Class | Meaning | How it is tagged |
|---|---|---|
| Independent | Expected values from a spec or someone else's implementation, never this project's code | lives in `verification/checks/`; reads `vectors/`, third-party oracles, `independent/`; `evidence: "independent"` in `p4_requirements_*.json` |
| Requirement | Product behaviour no spec defines; checked against owner-decided values (`requirements.json`) or docs/API contracts with independently computed expectations; "proves the decision still holds, not that it is right" | `checks/test_requirements.py`, `test_features.py`, `test_parsers.py`; `evidence: "documented requirement"` or `"proposed requirement"` in the p4 JSON |
| Consistency | Two implementations by the same author agree; catches drift, not shared misunderstanding | `tests/test_core_parity.py` and similar; not in `verification/` |
| Regression pin | A number observed from the code at some point (example `modes_msgs == 8266`); detects change only | parts of `tests/test_traffic_semantics.py`, `tests/test_core_parity.py` |
| Robustness | No crash or sanitizer report on corrupt input; says nothing about values | fuzz tools and libFuzzer targets |

Tagging mechanisms in practice: (a) directory placement (`verification/checks` is independent or requirement,
`tests/` is the rest), (b) the `evidence` field in the per-pass requirements JSON, (c) the module docstring, which
states the source of expectations and the class, (d) a "Mixed modules" paragraph in the README naming files that
hold a few independent checks among consistency checks, (e) `status: decided | proposed` and `_source` in
requirements and vectors. There is no machine-enforced tag per test; class is documentation convention. Proposed
requirements are checked but explicitly provisional until the owner ratifies.

## 8. Transfer to TypeScript

### 8.1 C-specific, do not copy

- Everything about the C core build: cmake targets, `SBCORE_LIB` and ctypes FFI drivers, `sbcore_ffi.py`, shared
  libraries, `--target sbcore_shared`.
- ASan, UBSan, TSan, libFuzzer, `fuzz-core`, `replay.sh`, lint with `-Werror` and clang static analyzer, `memchr`
  strictness, the `ci_gates` function, memory-safety defects (D12), fuzz corpus cache.
- C comment, string and preprocessor blanking in `c_code`; C function-head heuristic in `score.functions`; the C
  mutation operators with `&&`/`||`; build-failure `stillborn` for C (TS needs its own: type-check failure).
- The two-implementation design (Python reference vs C core, `both_bridges`) and "coordinated defect" framing as it
  applies to those two. In TS the analogue is the src/fg1000 to dist transform or the Vue vs plain wrapper, only if
  such twin code exists.
- Protocol content: GDL90, UAT, 1090ES, dump978, Reed-Solomon, CPR, reedsolo, pyModeS, self-hosted runner picker
  (`pick-runner`), iOS, Android, and signing.
- Regex-based mutation on source lines: fragile even in Python and C; for TS prefer an AST tool (Stryker) or a
  TypeScript-compiler-API mutator, so strings, template literals and JSX are never mutated.

### 8.2 Transfers directly

- Directory split: `policy.json`, `requirements.json`, `sources.json`, `SPECIFICATION-DECISIONS.md`,
  `adjudications.json`, `independent/`, `oracles/`, `vectors/`, `checks/`, `integrity/`, `defects/`, `mutation/`.
- Independence test: AST (for TS, use the TypeScript compiler API or a regex over `import`/`require`/`export ... from`
  lines) over `independent/` and `oracles/`, failing on any import from production source, plus an adapter
  include allowlist and a "found at least N files" guard.
- Fail-closed runner: any failure, skip, import error, or set of test IDs different from a committed manifest fails.
  In TS: `node --test` with a JSON reporter, then compare IDs to `manifest.json`; fail on `skip`/`todo`/`only`.
- Integrity inventory from the base commit: per-test ID, assertion count (count `assert.*` / `expect(` calls via
  the TS AST), skip markers (`skip`, `todo`, `only`, `xit`, `describe.skip`), tolerance literals (`delta`,
  `tolerance`, `toBeCloseTo` digits), SHA-256 of protected files, numeric thresholds that only rise. Run the
  **base** tool on both trees. Keep the three outcome paths (clean, violation plus approval, violation without).
- Owner approval model: owner's latest non-comment review on the exact head SHA, or an owner-authored PR with a
  label. Improvement worth making: ship a real `CODEOWNERS` and use `pull_request_target` or a separate trusted
  workflow checked out from base (never executing PR code with a write token), so the workflow file itself is
  protected; the source repo admits it lacks this.
- Policy file with `protected_paths` and monotonic thresholds; `allowed_skips` should actually be enforced.
- Vectors with `_source`, `section`, `page`, and `decision: true` flags; `sources.json` with URL, SHA-256,
  retrieved date, `not_in_hand` list. For this project: FAA/Garmin documents, FlightGear FG1000 Nasal source at a
  pinned commit (the oracle, hash-pinned per file like `build.py`), the NXi Pilot's Guide figures and tables.
- Oracle fetch pattern: pinned commit, per-file SHA-256, mismatch is an error never a skip, cache keyed on the
  oracle directory hash.
- Adjudications with the "unexplained disagreement fails, stale entry fails" rule and statuses
  `oracle-defect | open | specification`. Directly useful for FG1000 port departures (the CLAUDE.md already requires
  noting departures in comments and README).
- Boundary-straddle checks: value just below, at, just above each limit, including the `EPS` skip rule.
- Requirements registry with `decided | proposed` and per-requirement `checks[]` traceability.
- Mutation: function-level criticality with "critical by default, list the exceptions", scope decided before
  results, raw versus approved versus proposed scores, equivalent-mutant entries bound to the function's SHA-256 so
  an edit retires the approval, seeded sampling with the week number as seed recorded in the report, checkpoint
  keyed by a source fingerprint, baseline must be green first, mutation run against both the existing suite and the
  independent suite to show the marginal value.
- Seeded defects: exact-string `edits` that must match once, delete entries, tampering class, `expect` substrings
  of `gate:detail`, clean baseline first, "detected for another reason" is a failure, holdout catalog kept outside
  the repo, history of undetectable (equivalent) defects. For an SVG UI, add defect classes such as a wrong
  attribute scale or offset in a transform, swapped colors or label, off-by-one tick, and a stale `dist/` or
  `src/svg/` (which the repo already checks).
- CI shape: one required aggregate job, SHA-pinned actions, `permissions: contents: read` at top, `persist-credentials:
  false`, per-job `timeout-minutes`, concurrency cancel only on PR, nightly randomized seed echoed with a rerun
  command, weekly slow suites with 90-day report artifacts, `workflow_dispatch` everywhere, a `changes` job to skip
  heavy jobs on docs-only edits.

### 8.3 Cautions seen in the source

- `fnmatch` with `**` replaced by `*` is looser than real globstar semantics; test your own globs.
- The integrity step is skipped on `push` events (`if: github.event_name == 'pull_request'`), so a direct push to master is
  not measured.
- `policy.json` thresholds are read from the base snapshot, but nothing re-asserts `defect_suite_detection_required`
  or `*_seconds_per_target_min` against the workflows; they are numbers in a file, not wired to the commands. Wire
  each threshold to the command that must honor it, or a lowered workflow value passes unnoticed unless the
  workflow hash change is approved.
- `requirements.json` and `p4_requirements_*.json` are two schemas for similar ideas; unify into one in a new design.
