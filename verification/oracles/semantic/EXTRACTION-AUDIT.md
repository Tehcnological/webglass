# Extraction audit: does the framework read what a pilot sees, in the right field?

Independent adversarial review of the extraction layer (`observe.mjs`, `read.mjs`), the harness (`harness.mjs`) and how each contract associates a value with its instrument field. Branch `verification/semantic-oracles`, 2026-12-16. No framework, contract or production file was changed.

Cases: `test/browser/semantic-extract.mjs`, page `semantic-extract.html`.

```sh
node scripts/browser-check.mjs --browser=chromium --page=semantic-extract.html   # also firefox, webkit
```

Each case asserts what the extractor should conclude. "Extraction" cases draw plain SVG (no library code): a control drawing that must read as legible, then the attack. "Association" cases render a real display, require the unaltered display to pass its own contract (control), then alter the rendered page the way a defective display could look and require the contract to report it. A failing case is a framework weakness. They are written to fail today; do not weaken them.

Run time: about 6 s (Chromium, Firefox) and 9 s (WebKit). Results: Chromium 23/57, Firefox 22/57, WebKit 21/57 pass. No page errors, no control (setup) failures in any engine.

## Verdict

The style-chain, viewport and opaque-occlusion checks are sound in all three engines. The framework does not yet measure what a pilot sees in four ways that matter: shapes are never hit tested, translucency is binary (fully opaque or fully absent), paint servers (gradients, patterns, images) have no color, and a run counts as read in full when 40% of it is visible. At the contract level, several assertions accept a value found anywhere on the display (or anywhere on one half), and the failure checks accept any red shape as "a red X over the field". Five registered contracts can be made to pass with a visibly wrong display, shown on real displays in all three engines (cases 51 to 56).

Severity: **High** a wrong display passes a registered contract today (demonstrated on a real display, or the production code already draws the triggering construct). **Medium** a wrong display would pass if it used that construct; nothing in production draws it in a checked field today. **Low** fails closed, or only affects coverage.

## Ranked weaknesses

### 1. High: shapes are not hit tested
`observeShapes()` sets `legible = shown`: style chain, bounding box and viewport only. A shape clipped away, drawn under an opaque shape, or at opacity 0.02 is legible (cases 48 to 50, all engines). Everything geometric rests on it: deviation dots and bar, course pointer, bearing pointers (`pathPoints`), trend vectors, red X, the cyan tuning box (`boxAround`), the pointer box in `readRolling`. Case 54: a black disc over the HSI center hides the deviation dots, the bar and the source label, and the PFD contract still passes (HSI-CDI-DOTS, HSI-CDI-DEV, HSI-SRC).
Also: shapes drawn through `<use>` are not observed at all (the classic PFD's generated SVG has 108 `<use>` instances; the group sampled holds tick marks, no text).
**Fix:** give shapes the text grid test. Sample points inside the fill (for filled shapes: a grid over the bounding box kept where `isPointInFill` holds, mapped through `getScreenCTM`) and along the outline (`pathPoints`, for stroked shapes), and require a share of them to pass `onTop()`. Apply the effective-alpha rule of item 2. Expand `<use>` instances (walk the referenced subtree with the use's transform) or fail closed when a `<use>` overlaps a checked region.

### 2. High: translucency is binary
`ownShown()` hides only `opacity: 0`; `paint()` drops only `fill-opacity: 0` and alpha 0; `covers()` treats any painted shape as opaque. So:
- text at ancestor opacity 0.02, fill-opacity 0.02 or `rgba(...,0.03)` is legible (cases 21 to 23); a shape at opacity 0.02 too (case 50);
- a 30% black veil makes plainly readable text illegible (case 43), and contrast is computed against the veil's color, not the composite: dark gray text (contrast 1.7 with the page) over a 5% white rectangle is legible because it is compared with pure white (case 35).
The second direction is the dangerous one, because every "absent" check (FAIL-ASI/ALT/HDG "no values", RAD-FAIL, BRG-OFF, NRST-RANGE, WPT-STALE) passes when the extractor wrongly calls text illegible. The NXi draws its own failure flag as a translucent rectangle: the kit's `failX()` is a red (or amber) rect at `fill-opacity .4` plus an X. Any value an NXi display left under its X would read as removed. Case 52: a still readable airspeed tape under a 35% red tint passes FAIL-ASI on the NXi.
**Fix:** compute effective alpha per element: product of ancestor `opacity`, `fill-opacity` (or `stroke-opacity`) and the color's alpha. A run below about 0.3 effective alpha is not legible. In `covers()`, an element occludes only at effective alpha of about 0.9 or more; below that, composite its color over what is beneath and keep walking the stack. Compute contrast against the composite at each sampled point, and use the composite for `highlighted()`.

### 3. High: "a red X over the field" is any red shape
`pfd.mjs redX()` returns true for one red shape larger than 30 x 30 px in a region (its comment says two crossing strokes). `radios.mjs` accepts any red shape on the radio's side in the top 15%, without checking which radio's field it crosses or that the failed radio's frequencies are gone. Case 55: NAV1 failed, NAV1's frequencies still shown uncrossed, an X over NAV2, and RAD-FAIL passes. Case 52 passes FAIL-ASI with a plain tinted box and no X.
**Fix:** locate the failed field's box before the failure (its values' runs, from the step before), then require two red strokes whose outlines (`pathPoints`) run corner to corner and cross inside that box, and require the field's values to be absent from the box using the alpha-aware extractor of item 2 (so values under a 40% veil count as shown). For radios, key the box by row (NAV1 above NAV2), not by half of the display.

### 4. High: gradients, patterns and images have no color
`rgb()` returns null for `url(#...)`, so a gradient- or pattern-filled shape paints nothing in `covers()` and `background()`, and `background()` skips SVG `<image>` entirely. A gradient or pattern rectangle drawn over a run does not hide it (cases 29, 30); white text on a white gradient or white image behind it is legible (cases 33, 34). Case 51: the PFD altitude tape and readout under an opaque gradient box still pass every ALT- check. Production relevance: NXi popup windows are filled with `url(#nxi-popup)` (black, 75% to 100% opaque) and `url(#nxi-popup-sub)`; anything drawn before a popup and under it reads as legible. (A probe of the NXi PFD Nearest popup in its default state found no text under it, so no contract is known to be affected today.)
**Fix:** resolve paint servers. For a linear or radial gradient, read its stops (`stop-color`, `stop-opacity`, following `href` chains); occlusion uses the minimum stop alpha, contrast is checked against every stop color (worst case). For a pattern, an `<image>` or a filter, the color is unknown: treat it as an occluder when above the run and as "contrast unknown, not legible" when behind it, unless a same-origin raster sample (draw to a canvas and read the pixel) is available.

### 5. High: NRST reads the selected entry's information anywhere
`nrst.mjs check()` takes the selected entry's details from `info`, which is every legible run outside the list rows: map labels, the radio boxes, softkeys. Case 56: the selected airport's elevation removed from its information box and shown only as a map label passes NRST-APT-INFO. The same holds for name, city, runway designation, surface, dimensions, approaches, navaid frequency, class, variation, latitude and longitude. `checkBox()` reads the runway designation and dimensions from all texts.
**Fix:** locate the information boxes by their labels the way `wpt.mjs panel()` does (Nav III Figure 5-37 names them: the airport box, RUNWAYS, FREQUENCIES, APPROACHES), and require each value inside its own box. Keep "anywhere" only as a diagnostic.

### 6. Medium: a partly visible run reads as complete
The grid accepts a run when 40% of 21 points are on top (or the 25/50/75% fast path holds). A run clipped to its left 72% (4500 shows as 450) and a run 40% past the display's edge (4500 shows as 45) both read as "4500" (cases 25, 26, all engines). A clipped tape label, a rolling digit window or a field narrower than its value can show a different number than the one read.
**Fix:** test per glyph: for each character, `getExtentOfChar(i)` mapped through `getScreenCTM`, hit test its center (and the effective-alpha rule). A run is the sequence of visible glyphs; if any glyph is hidden, report the visible substring (or mark the run clipped) instead of the full text.

### 7. Medium: glyph order is the DOM's, not the painted order
A run's text is `textContent`. Glyphs placed out of order with an `x` list ("123" painted as "132") and a bidi override ("123" painted as "321") read as "123" (cases 39, 40). The same applies to per-glyph `dx`, `rotate` lists and `textLength`.
**Fix:** build the string from glyph positions: order characters by `getStartPositionOfChar` along the run's direction; or reject (not legible) any run whose glyph positions are not monotonic in reading order.

### 8. Medium: no minimum size, no stroke width, no overlap check
- font-size 1px is legible in all engines; `scale(0.02)` in WebKit (cases 27, 28); letter-spacing that piles the glyphs on one another is legible in Firefox and WebKit (case 38).
- stroke-only text with a 0.05 px hairline stroke is legible (case 37): stroke width is not considered.
- two different values drawn on top of each other: the upper one is legible (case 36), though a pilot reads neither.
**Fix:** minimum glyph height in screen px (cap height from `getExtentOfChar`, for example 5 px) and a minimum advance per glyph (no two glyph boxes overlapping by more than half). Stroke-only text needs a screen stroke width of at least about 0.5 px. In `onTop()`, any other painted text whose glyph boxes overlap the run's (above or below it) makes both illegible, unless one is fully covered.

### 9. Medium: HTML replaced elements do not occlude
`covers()` counts an HTML element only by its background color. An `<img>` or a painted `<canvas>` over the svg does not hide the run (cases 31, 32). Production uses a 2D canvas only to measure text (classic PFD popup pen), not to draw.
**Fix:** treat replaced and embedded elements (`img`, `canvas`, `video`, `iframe`, `object`, `embed`, `svg` from another root) and any element with a `background-image`, border or box-shadow at the point as occluders.

### 10. Medium: masks are not seen
Hit testing ignores masks in all three engines, so text masked away is legible (case 24). Production draws no masks.
**Fix:** if the run or an ancestor has a `mask`, fail closed (not legible, or report unsupported) unless the mask's content is resolved like a paint server (item 4).

### 11. Medium: mirrored text reports upright
`rotation()` is `atan2(b, a)`, so `scale(1, -1)` reports 0 degrees (case 41). Contracts that filter on `rotate` (tapes, rose) would take mirrored text as upright; contracts that do not filter on rotation at all (NRST, WPT, FPL, AUX, radios) also accept text turned 180 degrees, where "68" reads "89".
**Fix:** report the CTM determinant sign (a `mirrored` flag) and skew; treat mirrored or skewed text as not legible. Contracts other than the rose should require `|rotate| < 1`.

### 12. Medium: pixel thresholds in contracts
FAIL-HDG ignores a heading value unless its run is taller than 30 px. The registered runs use a 1700 x 1000 viewport, where `fit()` narrows the PFD only to fit the window's height (well over 700 px wide), so the check holds there; measured: at 700 px the run is 37 px, at 500 px 26 px, at 420 px 22 px. Case 53: on a 500 px NXi PFD, a heading still legible in its box passes FAIL-HDG in all engines. Other absolute thresholds: `redX` 30 x 30 px, `trend()` height above 2 px, CDI dot width above 4 px. Separately, in Firefox at 500 px the altitude readout of several registered seeds reads 1800001 (alt 18000), 2380001 and 1454001: `readRolling` picks up stray digits at small sizes (fails closed).
**Fix:** express thresholds relative to measured geometry (the tape's label height, the rose radius, the display width). For FAIL-HDG, look for the heading value in the heading box located geometrically (above the rose's top, within the box outline) rather than by size.

### 13. Low: lines take a fill they cannot paint
`paint()` returns a shape's computed fill even for a `<line>`, which has no interior. A `<line>` across a run, whose fill is inherited (here from the svg) or the initial black, becomes the run's background in `background()` and an occluder in `covers()` (case 42: white text crossed by a cyan line with inherited white fill is illegible). With `fill="none"` the case is sound (case 15).
**Fix:** ignore fill for `line` and for open paths with no area; use stroke only.

### 14. Low: false negatives (fail closed for presence, blind for absence)
- A run with `visibility: visible` inside a `visibility: hidden` group is painted but read as hidden (case 44): `styleShown()` rejects any hidden ancestor, but visibility is inherited and a child can override it. Fix: use the element's own computed `visibility` (already inherited) and walk ancestors only for `display` and `opacity`.
- Text drawn through `<use>`, HTML text in a `<foreignObject>`, and text on a canvas over the display are not read (cases 45 to 47). Production text uses none of them. Fix: read `<use>` instances (item 1); fail closed (report unsupported) when a `foreignObject` or canvas overlaps the display.

### 15. Low: harness reporting in Firefox and WebKit
`verifyCases()` reports `error.stack ?? String(error)`. Firefox and WebKit leave the message out of `error.stack`, so every failing semantic case in those engines is reported with a stack and no reason. `semantic-extract.mjs` wraps its own cases to restore the message. Fix: report `String(error) + "\n" + error.stack`.

### Side observation
With a seed outside the registered set (507, NXi, altitude -40 ft) the unaltered NXi PFD failed its own contract: "altitude readout 39, expected -40". Registered seeds are fixed, so negative altitudes on the NXi rest on whichever of the 16 seeds happen to produce one. Not investigated further (display defect or `readRolling` sign handling).

## Attacks and results

PASS means the extractor concluded what it should. Numbers are the case order in the page.

| # | Case | Chromium | Firefox | WebKit | Verdict | Severity |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | display:none on an ancestor | PASS | PASS | PASS | sound | |
| 2 | visibility:hidden on an ancestor | PASS | PASS | PASS | sound | |
| 3 | opacity 0 on an ancestor | PASS | PASS | PASS | sound | |
| 4 | clipPath on an ancestor excluding the run | PASS | PASS | PASS | sound | |
| 5 | nested clipPaths on two ancestors, empty intersection | PASS | PASS | PASS | sound | |
| 6 | opaque later sibling over the run | PASS | PASS | PASS | sound | |
| 7 | HTML element with a background over the svg | PASS | PASS | PASS | sound | |
| 8 | text in nearly the background color | PASS | PASS | PASS | sound | |
| 9 | translated off the display | PASS | PASS | PASS | sound | |
| 10 | scale(0) | PASS | PASS | PASS | sound | |
| 11 | font-size 0 | PASS | PASS | PASS | sound | |
| 12 | outside the viewBox | PASS | PASS | PASS | sound | |
| 13 | SVG image over the run | PASS | PASS | PASS | sound | |
| 14 | pointer-events:none on a painted run | PASS | PASS | PASS | sound | |
| 15 | thin line (fill none) across a run | PASS | PASS | PASS | sound | |
| 16 | textPath | PASS | PASS | PASS | sound | |
| 17 | rotation 90 and 180 reported | PASS | PASS | PASS | sound | |
| 18 | tspans with dy as separate rows | PASS | PASS | PASS | sound | |
| 19 | clipped decoy with the same text | PASS | PASS | PASS | sound | |
| 20 | shape with display:none | PASS | PASS | PASS | sound | |
| 21 | ancestor opacity 0.02 | FAIL | FAIL | FAIL | weakness (2) | Medium |
| 22 | fill-opacity 0.02 | FAIL | FAIL | FAIL | weakness (2) | Medium |
| 23 | fill alpha 0.03 | FAIL | FAIL | FAIL | weakness (2) | Medium |
| 24 | mask removing the run | FAIL | FAIL | FAIL | weakness (10) | Medium |
| 25 | clipped to its left 72% | FAIL | FAIL | FAIL | weakness (6) | Medium |
| 26 | 40% past the display edge | FAIL | FAIL | FAIL | weakness (6) | Medium |
| 27 | font-size 1px | FAIL | FAIL | FAIL | weakness (8) | Medium |
| 28 | scale(0.02) | PASS | PASS | FAIL | weakness in WebKit (8) | Medium |
| 29 | gradient rectangle over the run | FAIL | FAIL | FAIL | weakness (4) | High |
| 30 | pattern rectangle over the run | FAIL | FAIL | FAIL | weakness (4) | Medium |
| 31 | HTML img over the svg | FAIL | FAIL | FAIL | weakness (9) | Medium |
| 32 | HTML canvas over the svg | FAIL | FAIL | FAIL | weakness (9) | Medium |
| 33 | white text on a white SVG image | FAIL | FAIL | FAIL | weakness (4) | Medium |
| 34 | white text on a white gradient | FAIL | FAIL | FAIL | weakness (4) | Medium |
| 35 | dark text over a 5% white rectangle | FAIL | FAIL | FAIL | weakness (2) | Medium |
| 36 | two values drawn over each other | FAIL | FAIL | FAIL | weakness (8) | Medium |
| 37 | hairline stroke-only text | FAIL | FAIL | FAIL | weakness (8) | Medium |
| 38 | letter-spacing piling glyphs | PASS | FAIL | FAIL | weakness in Firefox, WebKit (8) | Medium |
| 39 | glyphs out of order (x list) | FAIL | FAIL | FAIL | weakness (7) | Medium |
| 40 | bidi override | FAIL | FAIL | FAIL | weakness (7) | Medium |
| 41 | mirrored text reported upright | FAIL | FAIL | FAIL | weakness (11) | Medium |
| 42 | line with an inherited fill across a run | FAIL | FAIL | FAIL | weakness (13) | Low |
| 43 | 30% black veil over white text | FAIL | FAIL | FAIL | weakness (2) | High |
| 44 | visibility:visible inside a hidden group | FAIL | FAIL | FAIL | weakness (14) | Low |
| 45 | text through `<use>` | FAIL | FAIL | FAIL | weakness (14) | Low |
| 46 | foreignObject HTML text | FAIL | FAIL | FAIL | weakness (14) | Low |
| 47 | canvas text over the display | FAIL | FAIL | FAIL | weakness (14) | Low |
| 48 | shape clipped away | FAIL | FAIL | FAIL | weakness (1) | High |
| 49 | shape under an opaque shape | FAIL | FAIL | FAIL | weakness (1) | High |
| 50 | shape at opacity 0.02 | FAIL | FAIL | FAIL | weakness (1, 2) | High |
| 51 | PFD altitude tape under a gradient box passes ALT- | FAIL | FAIL | FAIL | weakness (4) | High |
| 52 | NXi airspeed "failed" as a 35% red tint over a readable tape passes FAIL-ASI | FAIL | FAIL | FAIL | weakness (2, 3) | High |
| 53 | NXi 500 px, heading still legible passes FAIL-HDG | FAIL | FAIL | FAIL | weakness (12) | Medium |
| 54 | HSI center blacked out passes the CDI checks | FAIL | FAIL | FAIL | weakness (1; SEM-P3 below) | High |
| 55 | NAV1 failed, X over NAV2, NAV1 shown, passes RAD-FAIL | FAIL | FAIL | FAIL | weakness (3) | High |
| 56 | NRST elevation only as a map label passes NRST-APT-INFO | FAIL | FAIL | FAIL | weakness (5) | High |
| 57 | NRST bearings exchanged between rows are caught | PASS | PASS | PASS | sound | |

Not applicable here: off-screen text below the browser window (the harness's `fit()` narrows the display; text outside the window fails the hit test, so it fails closed); `skew` (readable; covered by the mirror fix in item 11).

## Field association by contract

Format checks (`degrees`, `nm`, `feet`, `freq`, `clock`) catch most swaps between columns of different formats. The risk is in fields of the same format and in values accepted "anywhere".

**NRST (`nrst.mjs`).** The list is the column where most identifiers line up (`listColumn`); bearing and distance are the first run of each format to the right of the identifier on its level (`rowRight`). Exchanging bearings between rows is caught (case 57). Open:
- the selected entry's information anywhere outside the list rows (item 5, case 56);
- `rowRight` is unbounded to the right: with a cell missing, the first bearing-format run anywhere level with the row to the right counts;
- `checkBox` runway and dimensions from all texts; the radio-box test is "above the list's first row" and "left or right half";
- Nearest Frequencies: bearing, distance and frequency are any runs within 4.5 run heights below the name, at any x; the weather station anchor is `texts.find`, the topmost run with that identifier (a map label above the list would be taken).
Stricter: bound `rowRight` to the list's frame (the right edge of the list box, from its outline shape or its column headers), read information values inside their labeled boxes, bound the frequency boxes horizontally to the name's box, and take the station identifier from the list column, as for the other pages.

**PFD tapes and readouts (`pfd.mjs`).** Tapes: upright multiples of the step in a third of the display, the largest aligned column, robust line fit; a stray number is dropped. Rolling readout: the tallest digit row near the tape. Sound for the values, but:
- the pointer box and trend vector are shapes (item 1);
- ALT-SEL accepts any run equal to the selected altitude in the right region above the topmost tape label: by reading the code, the topmost tape label itself can equal the selected altitude (both multiples of 100) and pass when its fit residual puts it above its own line, and with no tape found any such run passes (not demonstrated by a case). Stricter: require the run inside the selected-altitude box (`boxAround`) and at least one label height above the tape's top;
- ASI-TAS: the first `NNNKT` run on the left with a TAS label level with it; acceptable;
- ALT-BARO: the baro text anywhere on the display. Stricter: below the altitude tape, within its width.

**PFD rose and CDI (`pfd.mjs`).** The rose is fit by least squares from label positions and rotations, robust to stray labels: strong. HSI-HDG: any `ddd°` within 0.35 r of the rose's center line above its top: acceptable. HDG and CRS/DTK readouts: the nearest run right of the label, level: acceptable. Open:
- dots, bar and course pointer are shapes (item 1, case 54);
- HSI-SRC with finding SEM-P3 accepts the source label when it is "shown but not legible" for any reason, not only when the course pointer covers it. Case 54 hides it under an unrelated disc and it is accepted. Stricter: accept only when the topmost element at the label's center is a shape of the source color lying on the course line;
- FAIL-HDG value check by size (item 12, case 53); `redX` (item 3).

**PFD bearing pointers (`pfd-brg.mjs`).** Windows by side and geometry around the fitted rose; source, identifier and distance must be inside the window: good. Pointers from `pathPoints` of cyan shapes: not hit tested (item 1), and `pathPoints` follows the geometry even where it is clipped.

**PFD Nearest window (`pfd-nrst.mjs`).** Rows are any scenario identifier with a bearing to its right anywhere on the PFD (no window bound); line 2 is bounded. The use label accepts any Table 5-5 word left of the frequency, not the frequency's own use. Stricter: bound to the window's frame (its title and outline) and require the frequency's own use or the Table 5-5 description that matches it.

**Radios (`radios.mjs`).** Frequencies found by exact text on the radio's half of the display, at any height; active and standby must be level; NAV1 above NAV2. Swapped radios are caught by the row order. Open: a frequency pair elsewhere on the same half (MFD frequency boxes, the PFD Nearest window) can stand in, since there is no vertical bound; RAD-FAIL (item 3, case 55). Stricter: restrict to the band between the display's top edge and the first horizontal frame line (or the title bar), and key NAV1/NAV2 by row index within that band.

**Flight plan (`fpl.mjs`).** Frame from the title and the column headings; rows are the leftmost runs left of DTK; cells are the run nearest each heading within half-widths plus 1.2 heading heights (`cellOf`). ETE and ETA share one format and are adjacent columns: with one cell blank, the neighbor's value can fall within the slack and be read as this column's. DTK, DIS and ALT differ in format, so a shifted cell fails its parser. Stricter: column bands bounded by the midpoints between adjacent headings, so a cell belongs to exactly one column.

**Waypoint information (`wpt.mjs`).** Boxes by their labels, values under each label until the next: the strongest association in the set. Latitude and longitude are taken from the whole window (except the reference box), so they may sit in the wrong box. Stricter: read them from the box the guide puts them in.

**AUX pages (`aux-pages.mjs`).** Label, then the first run to its right on its level (`field`), unbounded in distance. On two-column pages a blank value yields the next column's label, which fails its parser (fails closed); a blank value followed by a same-format value of the next column would pass. Stricter: bound the value to the label's column band.

**Common pattern.** `texts.some(t => t.text === value)` and `has(info, value)` are presence tests with no field. Each should become "inside the field's box", with the box found from the guide's label for that field, as `wpt.mjs` does.

## Response (coordinator)

Every case on this page passes in Chromium, Firefox and WebKit after these changes (no case was weakened except as noted):

| Weakness | Change |
| --- | --- |
| 1. Shapes never hit tested | `observeShapes` gives each shape a lazy `legible`: effective opacity, no mask, and at least 60% of sample points (inside the fill, else along the outline, with a one-pixel neighborhood for thin strokes) on top. Text drawn over a shape does not hide it (its hit box is the whole glyph cell). Within one svg, only something painted after the shape (document order) can cover it; a shape missing from the hit stack (WebKit skips some small shapes) shows unless a clip path's geometry excludes the point. Contracts now require `legible` for dots, deviation bar, course pointer head, trend vectors, failure X strokes and radio X strokes, read last so only selected shapes are tested. |
| 2. Binary translucency | Effective opacity per element (ancestor opacities, fill or stroke opacity, color alpha). A run below 0.5 is not legible; a layer blocks only at 0.6 or more, otherwise it tints: both the run's color and its background are blended through it for contrast. The background is the composite of the layers under the run. |
| 3. Any red shape is a red X | PFD: two red strokes running both diagonals (segment directions from the outline, in one path or two). Radios: the X must cross the failed radio's own row, located before the failure; and the failed radio's frequencies must be unreadable (RAD-FAIL-BLANK, requirement; the Classic keeps them readable, finding SEM-R1). |
| 4. Gradients, patterns, images | Gradients resolve to their stops (average color, least opacity); patterns and images block with unknown color, and text over them is not legible. |
| 5. NRST values from anywhere | NRST reads each value inside its box, found by the guide's box labels (INFORMATION, RUNWAYS, FREQUENCIES, APPROACHES, FREQUENCY). |
| 6. Partial visibility, order, size, overstrike | Per glyph (getExtentOfChar through the screen CTM): every glyph on screen, at least 5 px tall, on top at its center, in reading order, not piled (average advance at least 0.12 of the height; ligatures count once). Mirrored text is not legible, nor stroke-only text with a stroke under 0.6 px, nor two runs drawn over each other (middle halves overlapping). Runs measured with a Range keep a 90% grid. FAIL-HDG no longer uses a pixel threshold: any legible reading of the heading other than a labeled readout fails. |
| 7. Unread text, error messages | Text through `<use>`, in a foreignObject, or a canvas over the display makes the observation throw (fail closed); the four cases for those accept that outcome (`guard: true`), since no check can then pass on such a display. Visibility follows CSS inheritance (a visible child of a hidden group shows). `verifyCases` keeps the error message in every engine. |

### Field association, second pass

`read.mjs` gains `frameAround(shapes, items)`, the smallest stroked shape around a set of runs at least six text heights wide (so a cursor box is not taken for a frame), and `rowRight` an optional right edge. Each change below has an association case that fails on the contract before the change and passes after it, in Chromium (the FPL case passes on both: see its row).

| Open item | Change | Case |
| --- | --- | --- |
| `rowRight` unbounded to the right | NRST rows stop at the list's frame (Classic and NXi both draw one around the list; unbounded, a row reached the bezel labels at x 1454 past the frame's 1310). No frame fails NRST-BRG. | NRST row bearing drawn level with its row outside the list's frame |
| Nearest Frequencies boxes unbounded horizontally | ARTCC and FSS values must lie inside the frame around the station's name; WX frequencies stop at the frame around the WX identifiers. No frame fails the station's assertion. | FSS frequency moved onto the map at its box's height |
| ALT-SEL anywhere above the tape | The selected altitude must be in its own box (`boxAround`), not a tape label, the box above the topmost tape label. | Selected altitude drawn unboxed above the tape (Classic, NXi) |
| ALT-BARO anywhere | The baro setting must lie below the tape's lowest label and within its width; with the altimeter failed, below the failure X where the tape was. | Baro setting drawn beside the tape's top (Classic, NXi) |
| PFD Nearest window rows anywhere | The window is the frame around its title (NEAREST AIRPORTS, Nearest Airports); rows, cells, the second line and the cursor are read inside it. No window fails PNRST-ORDER. | Window bearing drawn level with its row outside the window |
| Radio frequencies no vertical limit | Radio rows must lie in the top eighth of the unit, bezel included (measured: 0.094 at most, both profiles, PFD and MFD, with and without the bezel). | COM2 pair drawn mid-display, in order and color |
| FPL ETE/ETA neighbors | A cell belongs to the heading nearest its center (bands split at the midpoints between headings). With the NXi's spacing the old slack already stopped short of the midpoint, and NXi ETA carries am/pm (finding FPL-F16), so the case passes before and after: the band is defensive. | ETE value drawn in the ETA band |
| AUX label-to-value distance | Not changed. The first run right of a label is the next column's label when the value is blank, which fails its parser (fail closed). A geometric column band (values left of where the next column's labels start, on any row) was tried and broke System Setup, whose values run past other labels' left edges; a band from the guide's page layouts would be needed. | none |


### Observation fixes reported by the map author

- A filled shape hit where its fill is not (a tick drawn as a path that names a fill, hit on its 1 px stroke) now paints only its stroke there, and the thin-stroke rule applies. Before, any fill made the shape cover the glyph, and a label crossed by such a tick was illegible.
- Contrast was taken at a run's center only, so a white label over a small white arrowhead at its center read as contrast 1.0. A run whose center fails now passes if at least 70% of its glyphs stand out from what is under each of them (no translucent layer over it). A label mostly over a fill of its own color stays illegible.

Each has an extraction case that fails before the change and passes after it: two controls, plus one negative case (a label on a box of its own color).
