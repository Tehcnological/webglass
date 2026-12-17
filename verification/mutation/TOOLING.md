# Mutation testing: tooling

Evaluated on 2026-12-14 and 15 on the owner's machine (AMD Ryzen 7 7800X3D, 8 cores / 16 threads, 31 GB, Windows 11,
Node 26.15.0). Scope and criticality: [scope.json](scope.json), committed in its own commit (`6b89be7`) before any
mutation run. Results: [BASELINE.md](BASELINE.md).

## Choice

StrykerJS 10.1.1 (`@stryker-mutator/core`) with `@stryker-mutator/tap-runner` 10.1.1 for `src/` and `vue/`, and
StrykerJS's built-in command runner for the SVG generator `scripts/build-svg.mjs`. All three packages are pinned exactly
as dev dependencies (`@stryker-mutator/instrumenter` too, which `sample.mjs` uses to enumerate mutants). Nothing was
added to runtime dependencies.

Why the tap runner: node:test emits TAP, and the tap runner runs each test file in its own Node process with a hook
that records which mutants that process reached. That gives coverage analysis per test file, so a mutant runs only the
files that reach it (2.28 files per mutant on average over the whole baseline, against 79 for a run of everything).
The command runner has no coverage analysis: every mutant would run the whole suite (about 7 s), roughly 3x the
cost of the measured campaign, and `node --test` would also fan out its own processes under Stryker's workers.

No separate mutation tool was needed. A hand-written regex mutator like the reference's (`mutation/run.py`) would
lose schemata, coverage analysis and incremental mode, which are what make a full run fit in half an hour here.

## What was checked

| Question | Finding |
|---|---|
| node:test compatibility | Works with one setting. Node 26 prints the spec reporter even when stdout is a pipe (measured: `node test/vsi.test.mjs \| head` shows spec output), and the tap runner parses TAP, so `tap.nodeArgs` is `["--test-reporter=tap"]`. Explicit, so it also holds on Node 22 in CI. |
| Per-test coverage | Per test file, not per `test()`. The tap runner has no per-test hook inside node:test; each file is one "test" to Stryker, and `perTest` coverage maps mutants to the files whose process reached them. Static (module-load) mutants count as covered by every file that loads the module. |
| Mutant schemata with a TypeScript build | Works. Stryker instruments `src/**/*.ts` (adding `// @ts-nocheck`), `buildCommand` runs `tsc` in the sandbox, and the tests import the instrumented `dist/`. The active mutant comes from the `__STRYKER_ACTIVE_MUTANT__` environment variable the tap runner sets per process. One build per run, not per mutant. |
| Tests that read source text | Seven test files read `src/*.ts` or `vue/*.vue` as text (xpdr, alerts, display-ids, bezel-touch, knob-touch, attitude-heading-failure, toy-fly). Against instrumented source their regexes fail and Stryker refuses to start ("failed tests in the initial test run"; first xpdr, then toy-fly). [sandbox-build.mjs](sandbox-build.mjs), the build command, runs `tsc` and then copies the pristine `src/` and `vue/` back into the sandbox. Mutants stay active through `dist/`. |
| buildCommand and shells | `buildCommand` runs without a shell on Windows (`npx tsc && ...` failed with tsc exit 2 on the literal `&&`), hence one Node script. The sandbox has no `node_modules` of its own; the script resolves `typescript` with `createRequire`. |
| Incremental mode | Works. `npm run mutation:incremental` (`stryker run --incremental`) reads and rewrites `verification/mutation/reports/stryker-incremental.json` (override with `MUTATION_INCREMENTAL_FILE`). A rerun with nothing changed reused 29204 of 29205 results and finished in 25 s (it reported 0 changed source and test files; it did not log which one mutant it retested). The file is 21 MB, so it is gitignored; the weekly job carries it from week to week as an artifact. |
| Concurrency | 15 workers on 16 threads (`concurrency: 15` in the config; CI passes `--concurrency 4`). Workers share nothing they write in the main run: the sandbox is built once and only read afterwards. The generator run must be concurrency 1, since each of its mutants rewrites `src/svg` and `dist/` in the one sandbox. |
| Windows | The tap runner does not kill a test file on its first failing test on win32 (its own source: "Bailout within a test file is not supported on windows"); bail between files still works, so a killed mutant stops at the first failing file. |
| TypeScript checker | `@stryker-mutator/typescript-checker` was not used. It would type-check every mutant and mark type-invalid ones as compile errors, which are not scored. Without it those mutants run, and if no test notices them they count as survivors. This can only lower the raw score. |
| Sampling | StrykerJS has no sampling option. [sample.mjs](sample.mjs) enumerates the mutants with the instrumenter (the same 29205 Stryker creates), picks a seeded sample with a quota per file, and passes each pick as an exact `file:line:col-line:col` mutate range. Stryker also runs mutants nested inside a picked range; [score.mjs](score.mjs) `--sample` scores only the picks. |

## Measurements

| Run | Mutants | Wall time | Notes |
|---|---|---|---|
| Dry run, 79 test files | 0 | 11 s | net 6.2 s of tests, 5.7 s process overhead |
| Pilot `src/vsi.ts` | 19 | 15 s total, about 1 s of mutant runs | dominated by setup and dry run |
| Pilot `src/nav.ts` | 1289 | 66 s total, 52 s of mutant runs | 40 ms wall per mutant at 15 workers, 0.6 worker-s per mutant, 2.65 files per mutant |
| Full baseline, main config | 29205 | 26 min 30 s of mutant runs, plus about 20 s setup | 54 ms wall per mutant at 15 workers; 1.19 worker-s per covered mutant (9170 had no coverage and cost nothing) |
| Incremental rerun, nothing changed | 29205 (29204 reused) | 25 s | |
| Generator config | 114 | 9 min 59 s | command runner, concurrency 1: 5.3 s per mutant |
| Sample, seed 202651, `--size 300` | 386 picked (the 5-per-file floor over 86 files exceeds 300), 1549 run | 90 s total | every one of the 1549 statuses matched the full baseline |

Extrapolation to a 4 vCPU GitHub-hosted runner: the full main run is about 400 worker-minutes here. At 4 workers and
assuming a hosted vCPU is 1.5 to 2 times slower than one thread of this machine, a full run takes about 2.5 to 3.5 hours,
inside the 6 hour job limit but without much margin as the code grows. A 1500-mutant weekly sample picks about 5% of the mutants,
but Stryker also runs the mutants nested inside each picked range (4 per pick in the trial above), so expect about
20% of a full run: 30 to 45 minutes on the runner. The generator run is about 10 minutes here and 20 to 30 on the runner.

Plan chosen: the full local baseline fit well inside the 2 hour budget, so it was run in full (no sampling for the
baseline). The weekly job runs a fresh deterministic sample, an incremental run that carries the previous week's
results, and the generator.

## Commands

```sh
npm run mutation                 # full main run; JSON report at verification/mutation/reports/mutation.json
npm run mutation:incremental     # reuse verification/mutation/reports/stryker-incremental.json
npm run mutation:generator       # scripts/build-svg.mjs, command runner, concurrency 1
npm run mutation:sample -- --seed 202651 --size 1500 [-- --concurrency 4]
node verification/mutation/score.mjs verification/mutation/reports/mutation.json [--json out.json]
```

Environment overrides read by the configs: `MUTATION_REPORT` (JSON report path), `MUTATION_INCREMENTAL_FILE`,
`MUTATION_MUTATE_FILE` (a JSON array of mutate patterns; sample.mjs writes it).

## Limitations

- Source-text assertions cannot kill a mutant (the sandbox restores pristine source for them). Under-counts kills.
- Coverage is per test file. A file that reaches a mutant runs in full even if only one of its tests is relevant;
  this costs time, not accuracy.
- `vue/*.vue` and `vue/state.ts` are instrumented but nothing in the node:test suite executes them, so every one of
  their mutants is "no coverage". They stay in scope and count against the score.
- The generated `src/svg/*.ts` files are each one string literal; Stryker makes one mutant per literal (the whole
  SVG replaced by ""). The generator's own logic is covered by the separate generator run.
- Browser checks (`scripts/browser-check.mjs`, Playwright) are not part of the mutation suite. Code that only the
  browser checks exercise, notably the DOM drawing in `glass-pfd.ts`, `glass-mfd.ts`, `mfd/fg1000/*` and `nxi/mfd.ts`,
  shows as no coverage.
- No mutant is classified equivalent. Candidates go to [proposed-equivalents.json](proposed-equivalents.json), which
  no score reads.
