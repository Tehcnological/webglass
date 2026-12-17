# Mutation testing of browser-dependent code

Round 1 (`PROGRESS-1.md`) left 9,170 of 29,197 mutants with **no coverage**. Almost all of them are in code that needs a real DOM: `glass-pfd.ts` (1,895), `mfd/fg1000/*` (about 2,400), `nxi/pfd.ts` (646), `glass-mfd.ts` (357), `surround.ts`, `nxi/mfd.ts`, `afcs-audio.ts` and `vue/`. The node:test suite cannot load them; only the real-browser checks (`test/browser/*.mjs`, run by `scripts/browser-check.mjs`) exercise them. Those mutants count as undetected, so they cap the score at about 69% before any test quality question arises.

This note records the options compared, the one chosen and how it was qualified.

## Options

| Option | Verdict | Why |
|---|---|---|
| Stryker-compatible browser execution through an existing runner | Not available | StrykerJS's Vitest runner says "Browser Mode is not supported" ([docs](https://stryker-mutator.io/docs/stryker-js/vitest-runner/), [issue #4557](https://github.com/stryker-mutator/stryker-js/issues/4557)). The Karma runner needs Karma, which is deprecated and "not accepting new features or general bug fixes" ([README](https://github.com/karma-runner/karma#karma-is-deprecated-and-is-not-accepting-new-features-or-general-bug-fixes)), and a rewrite of the browser checks. The command runner reruns everything per mutant: about 100 s of browser checks times about 9,000 mutants. |
| Established lightweight DOM (jsdom, happy-dom) under the node runner | Rejected as qualification evidence | The checks measure geometry (`getBBox`, `getScreenCTM`, `getBoundingClientRect`, hit testing), visibility and SVG transforms, and lightweight DOMs do not lay out. A mutant that breaks drawing would survive or be killed for the wrong reason. The owner's direction: rendering, layout, SVG behavior and visibility are verified in real browsers. |
| Focused fake DOM adapters | Rejected | They reproduce the production code's own assumptions about the DOM. That is the anti-pattern the owner named. |
| **Custom Stryker test runner driving the real browser checks** | **Chosen** | `browser-runner.mjs`, details below. Stryker keeps mutant schemata, per-test coverage, timeouts, incremental mode and the report format. Chromium does the rendering. The checks run unmodified. |
| Batched browser execution (many mutants in one page) | Partly used | One browser per worker is reused for every mutant (no launch per mutant). Mutants are not batched within one page: a mutant can corrupt module state, so each mutant gets fresh pages. |
| Persistent browser processes with isolated contexts | Used | One Chromium per Stryker worker, one context, a fresh page per check module per mutant. |
| Module-level sharding | Used | `campaign.mjs` shards by whole files, resumable. |
| Playwright behavioral tests | Used as the oracle | The runner calls each check module's own `verify()`: the same cases and the same pages `scripts/browser-check.mjs` runs in CI. |

## The runner (`browser-runner.mjs`)

- A StrykerJS `TestRunner` plugin (`webglass-browser`), configured by `stryker.browser.config.mjs`.
- Each worker launches one Chromium and serves the Stryker sandbox, where `dist/` is built from the instrumented `src/`.
- For each check module it opens that module's own runner page (`index.html`, `gaps.html`, `oracle.html`, `classic-state.html`), with the page's module script stripped. The styles and root element are the same as in CI. The runner then imports the module and calls its `verify(root)`.
- **Per-case coverage:**
  - Where a module exports `cases`, the runner wraps each case to set Stryker's `currentTestId` before it runs.
  - `verify.mjs` exports no `cases`. Its coverage is attributed by watching `verify()` replace the root's child, which it does before each case.
  - Code a module runs outside its cases is attributed to `<module>::(setup)`.
  - Module-load code is static coverage, which Stryker answers by running every check.
- **Test filtering:** cases Stryker did not select are swapped for no-ops before `verify()` reads them, so each module's setup still runs exactly as in CI. `verify.mjs` always runs whole.
- **Isolation:** every mutant run uses fresh pages. A page that hangs (an endless-loop mutant) is abandoned at the timeout, and Chromium is relaunched if the page cannot be closed.
- **Hit limits:** Stryker's hit limit is honoured, so endless loops in static code end as timeouts.
- **Ordering:** check modules run cheapest first, using the dry-run times, with bail on the first failure. A mutant a quick check kills never waits for the slow modules. Cases keep their order inside a module, because the dry run ran them in that order.
- **Page errors:** an uncaught page error under a mutant counts as a failure, as it does in `browser-check.mjs`.

## Campaign (`campaign.mjs`)

1. **Inventory.** Every mutant the instrumenter makes over `scope.json`, keyed as `score.mjs` keys them, plus a hash of every input that can change a result. A different hash gives a new campaign directory, so stale results are never reused.
2. **Node phase.** Whole-file shards of up to 2,500 mutants. Each is a separate Stryker run with a bounded heap per Node process (`--max-old-space-size`), workers recycled every 100 runs, and the worker count set before each shard from free memory: `(free - reserve) / per-worker budget`. A shard's report is renamed into place only when Stryker exits cleanly. A rerun skips finished shards, and a failed shard is retried once at half the workers.
3. **Browser phase.** Only the mutants the node phase left undetected, passed to Stryker as exact ranges and sharded the same way.
4. **Merge.** One report in Stryker's schema. A mutant takes its best status from either phase (killed or timeout over survived over no coverage). `score.mjs` scores the merged report unchanged, and the merge summary counts the browser upgrades. Proposed equivalents are never excluded.

## Measurements

See the round 2 progress record for the pilot, the full-run timings and memory, and the scores.
