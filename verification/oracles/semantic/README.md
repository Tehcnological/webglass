# Semantic content oracles

Independent evidence for what each page and instrument communicates to a pilot. Round 2b showed that running a page and checking its title runs its code without checking what it draws. These oracles check the drawn content itself, field by field, against values computed from the scenario alone.

Every check passes through five separate layers:

| Layer | File | What it is |
| --- | --- | --- |
| 1. Input | `scenario.mjs`, each contract's `scenario()` | Seeded aircraft and navigation state. A seed always gives the same scenario. |
| 2. Expectation | `model.mjs`, each contract's `check()` | What the avionics should show, computed from the scenario with formulas and rules taken from the Garmin guides and FAA handbooks. Never from the library. |
| 3. Rendering | the browser | The real display, built through its public API (`set()`, bezel `input()`), drawn by the browser. |
| 4. Extraction | `observe.mjs`, `read.mjs` | What a pilot can read: legible text runs and painted shapes, with screen position, color, rotation, and layout found by geometry (a row is the runs level with an anchor; a box's contents are the runs under its label). |
| 5. Comparison | `compare.mjs` | Each mismatch tagged with its contract assertion and field. Findings (known, documented disagreements) waive one field or accept one exact alternative form. Everything else fails. |

`harness.mjs` runs a contract over many seeds on a display, minimizes a failing scenario and reports its seed. Browser cases are in `test/browser/semantic-*.mjs`, each with its own runner page (so each stays inside the runner's time limit):

```sh
node scripts/browser-check.mjs --browser=chromium --page=semantic-nrst.html   # also semantic-wpt, -aux, -pfd, -fpl, -radios, -eis, -map, -afcs, -extract
```

## Registry and qualification

`registry.json` lists every contract: its identifier, status (`registered` or `development`), contract files, case module and page, required browsers, its exact case inventory and minimum count, its requirement identifiers and evidence counts, and its registered outcome (`pass`, or `known-failures` for cases that must run and fail as recorded findings). `qualify.mjs` runs them through `scripts/browser-check.mjs` and fails closed:

- a registered contract that does not run, runs zero cases, omits a registered case, runs an unregistered one, runs below its minimum, reports a case unsupported, or fails a case the registry does not list as known, fails;
- a known failure that passes fails too, until the registry is updated;
- a contract in `development` makes a `qualify` campaign invalid; `--mode development` leaves it out and says so;
- cases that pass only by a recorded finding are reported as unresolved discrepancies, not as passing requirements.

```sh
node verification/oracles/semantic/qualify.mjs --mode qualify              # every contract, every required browser
node verification/oracles/semantic/qualify.mjs --mode development --browsers chromium
node verification/oracles/semantic/qualify.mjs --inventory --only SEM-NRST  # case names, for registering
```

The seeded-defect runner's `semantic` gate is `qualify.mjs --mode gate` (Chromium, contracts registered to pass). Optional case sets behind a query word (the AUX invalid-input cases, `?invalid`) are registered as their own contract (`SEM-AUX-INVALID`), so they cannot drop out of qualification.

## What counts as legible

`observe.mjs` keeps a text run only if all of these hold. Each one closes a way to show correct data invisibly.

- No ancestor is `display: none`, `visibility: hidden` or `opacity: 0`, and the run has a painted fill.
- It has an area and lies inside the display's viewport.
- A hit test at its center (or near its ends) finds the run itself on top. Clipping, masks and anything drawn over it all count. Pointer events are forced on during observation, so `pointer-events: none` cannot hide a run from the test.
- Its color contrasts (WCAG ratio at least 2) with whatever is painted under it, so text in the background color does not count.

Nothing reads ids, classes, data attributes, element order or any state of the code under test. A page redrawn another way (persistent nodes, selective updates, one text per cell or per row) reads the same. Metadata that disagrees with the visible output has no effect, because only the visible output is read.

## Evidence classes

Each contract lists its assertions with a class and a source:

- **independent**: from a Garmin pilot's guide or an FAA handbook (`verification/sources.json` has their hashes and URLs), computed here.
- **requirement**: from this package's README, an owner decision, or an interpretation where the guides are silent or ambiguous. Not independent.

A finding records where the display disagrees with a source. It names the assertion, the field and the profiles and pages it applies to. It is not a pass: it is evidence of a candidate defect, listed in `FINDINGS.md`, that the owner decides on. Production code is not changed to make an oracle pass.

## Adding a contract

1. Read the guide pages for the page or instrument. Note each displayed item and its format, with the page number.
2. Write `contracts/<name>.mjs` exporting `assertions`, `FINDINGS`, `scenario(seed, ...)`, `state(scenario, profile)`, `check(texts, scenario, page, profile, R, selected)` and, for control behavior, `walk(scenario, seed, profile, page)`.
3. Compute every expected value in the contract or `model.mjs` from the scenario. Do not read or import the library to find out what it shows. Observing the rendered page as a black box, to learn where things are drawn, is allowed.
4. Add `test/browser/semantic-<name>.mjs` (exporting `cases` and `verify = verifyCases(cases)`) and its page `semantic-<name>.html`, and add both to `verification/mutation/browser-runner.mjs` and the defects runner's semantic gate.
5. Run with `?survey` (see `harness.mjs`) to see every distinct mismatch across all seeds at once, then decide for each one whether the contract is wrong (fix it, citing the source) or the display is (add a finding).

`verification/checks/oracle-independence.test.mjs` fails if anything in this directory names the library's source, build output or Vue components.
