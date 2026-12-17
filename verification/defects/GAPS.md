# Closing the behavioral gaps

[BEHAVIORAL.md](BEHAVIORAL.md) left 14 seeded behavioral defects that no gate detected: B05, B07, B08, B09, B11, B12, B14, B18, B31, B32, B33, B38, B41 and B44. This adds one or more tests for each, written from the defect's description (its consequence) and an authoritative statement of the correct behavior, without reading the catalog's `edits`. No file under `src/`, `dist/` or `vue/` changed.

Sources, with printed page numbers:

- **Nav III**: Garmin G1000 Pilot's Guide for Cessna Nav III, 190-00498-08 Rev. A (`verification/sources.json` on `verification/oracles-attitude-vsi` gives its URL and SHA-256; the copy used here matched it, 4c0e6bdb...65b4).
- **NXi**: the NXi Pilot's Guides the repo already cites (190-02177-00, and 190-02257-00 for the 45 s softkey timeout, as `src/nxi/pfd.ts` cites it).
- **PHAK** FAA-H-8083-25C and **IFH** FAA-H-8083-15B, as cited in `verification/oracles/attitude-vsi/README.md` on that branch.
- **FG1000** `ConfigStore.nas` layerRanges (fgdata `Aircraft/Instruments-3d/FG1000/Nasal/ConfigStore.nas`), which `src/map.ts` names as its source for declutter.
- **Math**: spherical longitude scale, heading arithmetic modulo 360, unit factors (1 inHg = 33.8639 hPa, 1 ft = 0.3048 m).
- **README** and the exported `PfdState` documentation (for example `cdiDots`: "positive is course to the right").

## New tests

Node tests run under `node verification/run.mjs` like every other `test/*.test.mjs`. The browser cases have their own runner page: `node scripts/browser-check.mjs --browser=chromium --page=gaps.html` (the `--page=` option is the one on `verification/oracles-attitude-vsi`, applied unchanged). The seeded-defect runner's browser gate now runs `gaps.html` after `index.html` when the trusted tree has it.

| Gap | New test | Source of the expected behavior | Inputs chosen to separate right from wrong |
|---|---|---|---|
| B05 | browser `Gaps B05: Classic METERS gives the meters box the selected altitude converted to meters` (the value given to the box: see C1); NXi half in `gaps-pfd.test.mjs :: NXi PFD: HPA shows ... Meters shows ...` | Nav III p.53 and Fig. 2-8 (METERS turns on metric readouts, reference altitude in meters above the selected altitude); 1 ft = 0.3048 m | 4321 ft (1317 m) and 5000 ft (1524 m); pressed through the bezel's PFD, ALT UNIT, METERS keys |
| B07 | `gaps-map.test.mjs :: track vector at 45 N and 33.4 S: ...` | Math: a degree of longitude is 60 cos(lat) nm | 45 N, 33.4 S and 60 N, east and west; a 030 track at 45 N |
| B08 | `gaps-heading.test.mjs :: HDG and CRS knobs wrap across north both ways ...`, `... the heading bug reported to the host after turning left from 000 ...` | Math: headings in [0, 360) | 000 left 1, 002 left 5, 358 right 5; CRS the same; the value reported through `onChange` on both PFD profiles |
| B09 | `gaps-heading.test.mjs :: HDG across north ...`, `... LOC and BC across north ...` | Nav III p.461 (turns follow the bug's movement); p.465 (LOC capture inhibited beyond 105 degrees) | heading 350 bug 010 and the mirror, the bug stepped across north both ways; LOC 010 on 350 and 340 on 005, BC 170 on 350 and 200 on 010 |
| B11 | browser `Gaps B11: Classic horizon turns against the bank, counterclockwise for a right bank` | PHAK p.8-18, Nav III Fig. 2-7, IFH Fig. 6-32 | bank 20 right, 35 left, 5 right; the horizon's rotation from getScreenCTM |
| B12 | browser `Gaps B12: Classic CDI bar deflects toward the course, both sides, on NAV1 and NAV2` | README / `PfdState.cdiDots` ("positive is course to the right"); Nav III p.57 (bar and course pointer turn with the card) | +1.2 and -0.8 dots, course 30 degrees right of heading on NAV1 and 45 left on NAV2 with distinct radios; position across the course line from getBBox and getScreenCTM |
| B14 | `gaps-nav.test.mjs :: VSI pointer: a climb moves it up ...`; NXi half `gaps-pfd.test.mjs :: NXi PFD: the drawn VSI pointer is above the center ...` | Nav III p.55, Fig. 2-11; NXi 190-02177-00 p.51; IFH Fig. 6-31 (climb up) | 100 to 2000 fpm both ways; the NXi pointer against the drawn 1000 fpm tick |
| B18 | `gaps-nav.test.mjs :: a NAV2 bearing follows NAV2's frequency, failure and localizer, not NAV1's` | Nav III p.61 (ILS removes that pointer; ident when in range, else the frequency) | NAV1 113.90 ABC and NAV2 112.30 XYZ with different bearings; each radio failed, out of range, or on a localizer in turn |
| B31 | `gaps-map.test.mjs :: MFD RANGE: clockwise steps the map range out and counterclockwise in, on the Classic and NXi MFD` | Nav III p.137 and p.142 (clockwise zooms out); README (RANGE + is clockwise) | through `MfdController.input`, both profiles, both directions |
| B32 | `gaps-map.test.mjs :: declutter: each layer stays through its own level and goes at the next; ...` | FG1000 ConfigStore.nas ("the maximum declutter level (0-3) that this layer is visible in": VOR, NDB, FIX 1; APT 2; WPT 3); Nav III p.157 Table 5-3 agrees for NAVAIDs and intersections | all five layers and a flight plan point at 10 nm, levels 0 to 3 |
| B33 | `gaps-pfd.test.mjs :: Classic PFD > STD BARO sets the baro to 29.92 and reports it; ...` | Nav III p.19 and p.54 (STD BARO sets 29.92 in Hg) | baro 30.12 first; the key found by label; both profiles |
| B38 | browser `Gaps B38: Classic marker beacon annunciator shows O, M and I ...` | Nav III p.74, Fig. 2-33 (left of the selected altitude); README (`marker`) | each of O, M, I, then none |
| B41 | `gaps-pfd.test.mjs :: NXi PFD destroyed after a keypress: the 45 s softkey timeout never fires on the removed display` | NXi 190-02257-00 PDF 40 (45 s timeout); the existing destroy contract (`nxi-behavior-isolation.test.mjs`) | PFD Opt pressed, then destroy, then 46 s on mocked timers; a live control display that does go back a level |
| B44 | `gaps-pfd.test.mjs :: NXi PFD: HPA shows 29.92 IN as 1013 ...`; browser `Gaps B44: Classic HPA shows 29.92 IN as 1013HPA and 30.12 as 1020HPA` | Nav III p.19 ("1013 hPa"), p.54; 1 inHg = 33.8639 hPa | 29.92 (1013) and 30.12 (1020) on each profile, through its own softkeys |

All new tests pass on the current code.

## Detection, before and after

The `expect` lists were extended only by adding the new test names, in their own commit ("closing tests"), so the original predictions of b9e9474 stay in history unchanged. Runs as in BEHAVIORAL.md, from a clean baseline each time (Windows 11, Node 26.15.0, Playwright Chromium):

```sh
node verification/defects/run.mjs --catalog verification/defects/behavioral.json --only B02,B03,B05,B07,B08,B09,B11,B12,B14,B18,B31,B32,B33,B35,B36,B37,B38,B40,B41,B44 --gates unit,base,integrity,browser --report verification/reports/gaps-browser20.json
node verification/defects/run.mjs --catalog verification/defects/behavioral.json --only <the other 24> --gates unit,base,integrity --report verification/reports/gaps-rest24.json
```

The first run is the proof for all 14 gaps (each is in it) and the second covers the rest of the catalog: together, the whole catalog once, with the same gate split as BEHAVIORAL.md.

| ID | Before | After | Caught by (gate: new test) |
|---|---|---|---|
| B05 | U | I | browser: Gaps B05 (Classic METERS value) |
| B07 | U | I | unit, base: gaps-map :: track vector at 45 N and 33.4 S |
| B08 | U | I | unit, base: gaps-heading :: HDG and CRS knobs wrap ...; ... reported to the host ... |
| B09 | U | I | unit, base: gaps-heading :: HDG across north; LOC and BC across north |
| B11 | U | I | browser: Gaps B11 (horizon rotation) |
| B12 | U | I | browser: Gaps B12 (CDI side) |
| B14 | U | I | unit, base: gaps-nav :: VSI pointer: a climb moves it up |
| B18 | U | I | unit, base: gaps-nav :: a NAV2 bearing follows NAV2 |
| B31 | U | I | unit, base: gaps-map :: MFD RANGE |
| B32 | U | I | unit, base: gaps-map :: declutter |
| B33 | U | I | unit, base: gaps-pfd :: Classic PFD > STD BARO |
| B38 | U | I | browser: Gaps B38 (marker annunciator) |
| B41 | U | I | unit, base: gaps-pfd :: NXi PFD destroyed after a keypress |
| B44 | U | I | unit, base: gaps-pfd :: NXi PFD: HPA ...; browser: Gaps B44 (Classic HPA) |

In every one of the 14, every failing test was a new one; no pre-existing test failed. Five original predictions were broad substrings ("meters", "declutter"/"DCLTR", "marker", "destroy", "HPA"/"baro") that the new tests' names or messages happen to contain, so they match too; the detections are still the new tests'.

Whole catalog:

| | BEHAVIORAL.md | Now |
|---|---|---|
| Detected as intended | 29 | **43** |
| Detected for another reason | 1 (B19) | 1 (B19, the same two AFCS tests) |
| Undetected | 14 | **0** |

No previously detected defect regressed: all 29 are still detected as intended, by the same tests, and B02, B03, B35 and B37 still only by the browser. Baselines were clean in both runs. Integrity never fired.

After the runs: `node verification/run.mjs` passes (715 tests, 86 files), and Chromium passes `index.html` 23/23 and `gaps.html` 5/5.

## Still open

- The new browser cases run in the seeded-defect runner but not in CI: `ci.yml`, `policy.json` (`test_files`, so integrity tracks `test/browser/gaps.mjs`) and the browser floor are protected, so adding them is an owner decision. `scripts/browser-check.mjs` and `verification/defects/run.mjs` are protected paths too; a PR with this branch needs `/approve-verification`.
- The B05 browser case checks the value the Classic METERS box is given, not drawn digits, because the box draws none (C1). The conversion gap is closed; the display is a candidate defect.

## Candidate defects

Expectations from the same sources that the current code does not meet. Per the rules for this work they are not committed as tests (a failing test would fail `node verification/run.mjs`, and a skip is not allowed); each is recorded here with the check that shows it, ready to add to `test/browser/gaps.mjs` when the behavior is decided.

**C1. Classic METERS draws an empty box: no digits, and no indicated altitude in meters.** Nav III p.53 and Fig. 2-8 show both the reference (selected) altitude and the indicated altitude in meters when METERS is on. On the Classic PFD, METERS shows `SelectedALT-meters`, which in the FG1000 art is a `<rect>`: `Page.text` writes "1524M" into the rect's text content, which SVG never renders. Nothing shows the indicated altitude in meters. The NXi draws both (`meters: { alt, sel }`). The README does not list this. Check:

```js
async "Candidate C1: Classic METERS shows the selected and indicated altitude in meters"(mount) {
  const { pfd, softkey } = classic(mount);
  try {
    pfd.set({ alt: 4321, selectedAlt: 5000 });
    softkey("PFD"); softkey("ALT UNIT"); softkey("METERS");
    const texts = [...pfd.svg.querySelectorAll("text, tspan")].filter(shown).map(t => t.textContent.replace(/\s/g, ""));
    check(texts.includes("1524M") && texts.includes("1317M"), "metric readouts drawn: " + texts.filter(t => /^\d+M$/.test(t)));
  } finally { pfd.destroy(); }
}
```

Today: "metric readouts drawn: " (none).

**C2. Classic STD BARO does not read STD BARO.** Nav III p.54: "Press the STD BARO Softkey; STD BARO is displayed in barometric setting box (Figure 2-9)." The Classic box reads `29.92IN` afterwards (the setting itself is right; B33's test covers that). Check:

```js
async "Candidate C2: Classic STD BARO shows STD BARO in the barometric setting box"(mount) {
  const { pfd, e, softkey } = classic(mount);
  try {
    pfd.set({ baro: 30.12 });
    softkey("PFD"); softkey("STD BARO");
    check(e("BARO-text").textContent.trim() === "STD BARO", "baro box reads " + e("BARO-text").textContent.trim());
  } finally { pfd.destroy(); }
}
```

Today: "baro box reads 29.92IN". The NXi side was not checked against its guide here.

**C3. Classic marker beacon colors.** Nav III p.74: "Outer marker reception is indicated in blue, middle in yellow, and inner in white." The Classic annunciator is black text on a white box for O, M and I alike. Check:

```js
async "Candidate C3: Classic marker annunciator is blue for O, yellow for M, white for I"(mount) {
  const { pfd, e } = classic(mount);
  try {
    const fills = () => [e("OMI"), ...e("OMI").querySelectorAll("*")].map(n => getComputedStyle(n).fill).filter(f => f !== "none");
    const hue = { O: ([r, g, b]) => b > 150 && r < 100, M: ([r, g, b]) => r > 150 && g > 150 && b < 100, I: ([r, g, b]) => r > 200 && g > 200 && b > 200 };
    for (const m of ["O", "M", "I"]) {
      pfd.set({ marker: m });
      check(fills().some(f => hue[m](f.match(/\d+/g).map(Number))), m + " fills: " + fills().join(" "));
    }
  } finally { pfd.destroy(); }
}
```

Today: fails at O ("O fills: rgb(0, 0, 0) rgb(255, 255, 255) rgb(0, 0, 0) rgb(0, 0, 0)"); M and I draw the same.

These came from the same pages the closing tests cite. All three were confirmed in Chromium on this branch's build; none was added to a test file.

## Specification disagreement (not a candidate defect)

**Map declutter levels.** The port follows FG1000's `ConfigStore.nas`, as the repo's rules require, and the B32 test checks that. The Nav III guide's Table 5-3 (p.157) differs for three layers: it removes airports at DCLTR-1 (FG1000 and the code keep them through DCLTR-2), removes user waypoints at DCLTR-2 (the code's WPT layer, FG1000's declutter 3, never goes), and does not declutter NAVAIDs or intersections that define an airway (the code declutters them; `symbolPoints` lets airway fixes past their range but "still decluttered"). The README does not list this as a departure. Owner decision: follow the guide, or document the departure.

## Resolution of C1 to C3 (2026-12-15, branch fix/gaps-defects)

All three were fixed in the Classic PFD, and their checks were added to `test/browser/gaps.mjs` unchanged. The page is 8/8 in Chromium, Firefox and WebKit. B05's two assertions now read the drawn text instead of the art's `rect`, which never rendered it (the limit noted above under "Still open"). The marker colors use the NXi's cyan, yellow and white. The indicated altitude's meters box sits above the altitude readout, as the NXi's does; Nav III Fig. 2-8 is the source for its content, not its exact position.
