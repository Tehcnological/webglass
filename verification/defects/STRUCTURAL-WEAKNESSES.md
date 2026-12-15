# Structural weaknesses behind the blind misses

This covers four blind campaigns: 55 defects, 34 detected on first run (61.8%). The 40/40 and 55/55 figures after the closing tests are regression evidence, not blind qualification. This note asks why whole categories escaped, so the fix can be a category-level oracle rather than one test per seeded edit.

## The 21 first-run misses, by category

| Category | Misses | What the existing tests had in common |
|---|---|---|
| **Stale state across leave and return** | H2-05, H3-02, H3-03, H3-08, H3-15, H4-06 | Each test drove one path forward from a fresh display and checked where it arrived. None left a page, window or mode partway and came back, and none checked the documented "on entry" state. |
| **Wrong source or routing** | H2-03, H3-09, H4-02 | The fixtures gave both candidate sources the same or no distinguishing values: NAV1 and NAV2 with equal frequencies, only NAV1 failed, no source change under an active mode. Swapping the source changed nothing observable. |
| **Sign and datum conventions** | H05 (back course sense), H2-07 (NRST magnetic bearing), H4-04 (FPL DTK magnetic) | Magnetic variation was zero or one-signed in most fixtures, and each display that converts true to magnetic computes it separately. A test on one surface says nothing about the others. |
| **Drawn geometry no test measures** | H09 (lifecycle leak, browser), H4-01 (bearing pointer mirrored), H4-05 (trend vector anchored wrong) | The state and text were right; only an angle, an anchor or a timer left running was wrong. The node tests read state and markup strings. The browser checks measure some geometry (horizon, pitch ladder, VSI) but not every pointer and vector. |
| **Values outside the typical range** | H3-05 (band edges), H3-12 (timer past an hour), H4-07 (active-leg boundary row), H3-13 (rare CIFP code) | Mid-range inputs only: no boundary-value analysis, and no rare encodings in the fixtures. |
| **Host-facing units** | H2-14 (Glass.vue turn rate) | `vue/` is never executed by the node:test suite (also visible as "no coverage" in mutation testing). |
| **Reported for another reason** | H10 | The defect made the runner fail without a named test, which the protocol does not count. |

The same categories show up in mutation testing:
- *no coverage* is concentrated in the DOM drawing modules (`glass-pfd.ts`, `glass-mfd.ts`, `mfd/fg1000/*`, `nxi/mfd.ts`, `vue/`). That is the geometry category.
- surviving mutants are concentrated in string-building draw modules (`nxi/pfd-draw.ts`, `nxi/mfd-pages/*`, `nxi/kit.ts`), whose output is only partly asserted.

## What would close a category rather than a defect

Each item is an invariant or independent oracle applied across every surface of its kind. None is a test written from a seeded edit.

1. **Leave-and-return round trips.**
   - For every page, window and softkey level: enter it, change state partway, leave by each documented way (another page, another group, a direct page change, a timeout), come back, and compare with the documented on-entry state from the pilot's guide.
   - Generate the cases from the page and window tables, so a new page is covered by default.
2. **Distinct-source fixtures.**
   - Every source-selectable quantity gets fixtures where each source has distinct values and an independent failure flag: NAV1/NAV2, GPS/NAV, BRG1/BRG2, DME TUNING, COM1/COM2, PFD/MFD unit.
   - Then for each display element, assert that it follows the selected source and only that source. This is the pairwise pattern H3-09's and H4-02's closing tests should share, not two separate tests.
3. **One magnetic-variation property across all surfaces.**
   - For east, west and zero variation, and tracks across north, every surface that shows a magnetic bearing, track, course or DTK must agree with one independent reference.
   - The reference is true minus east variation, computed in the test from the inputs, not from production code.
   - Surfaces: PFD FPL window, MFD FPL page, NRST windows and pages, WPT and airport info, Direct-To, the bearing pointers and the map heading-up modes.
4. **A browser geometry oracle for every pointer and vector.**
   - The state-to-geometry rule is stated from the guide, for example: a bearing pointer points at the station's relative bearing, clockwise from the lubber line; the trend vector starts at the pointer and extends toward the predicted altitude.
   - It is measured with the browser's own geometry (`getScreenCTM`, `getBBox`, hit testing). It never reads element ids beyond locating the instrument.
   - Run on Classic and NXi.
5. **Boundary-value fixtures**, derived from the documented limits: every color band edge, field rollover (59 to 00, 99:59 to 100:00) and list boundary (the flown, active and next rows), plus each rare encoding the data format defines.
6. **Execute `vue/`.** A node:test or browser test that mounts the Vue components with the optional peer, so host-facing unit conversions are tested. They are now invisible to both campaigns and mutation testing.

## Relation to mutation qualification

Items 1 to 5 are also how the drawing modules' survivors should be killed. One geometry or round-trip invariant covers every mutant in the code it exercises, where expression-targeted tests would need hundreds of tests and would copy the implementation's own assumptions. Mutation round 2 measures this: the browser runner (`verification/mutation/BROWSER.md`) puts these checks inside the mutation score, so their effect on the DOM modules is counted rather than estimated.
