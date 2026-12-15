# Performance research

Workstream D: measurement methodology, attribution of costs, and comparative evidence for architecture decisions. No production rendering change is made here: those wait until independent verification protects the affected behavior.

## Method

- **Workload** (`bench/bench.mjs`, protected): frame-indexed flight state (pitch, roll, tapes, heading, CDI, glideslope, a bearing), a moving MFD map at 10 nm, 60 frames per simulated second, fixed frame counts. Datasets: a seeded synthetic set (200 or 5000 points) and three FAA NASR extracts.
- **NASR fixtures** (`bench/fixtures/`, built by `scripts/nasr-fixture.mjs` through the library's own `buildNasr` and `near`): cycle 2026-11-26, zip SHA-256 `a533327422b14975c7b6a0987df4071cb8615351335e6a7bcf1a24d3b1daaa5e` from `https://nfdc.faa.gov/webContent/28DaySub/extra/26_Nov_2026_CSV.zip` (public domain). Airspace (from a shapefile) and procedures (CIFP) are absent.

| Fixture | Center | Range | Points | Airway runs |
|---|---|---|---|---|
| nasr-kphx-100 | KPHX | 100 nm | 839 (32 APT, 28 VOR, 2 NDB, 777 FIX) | 46 |
| nasr-kord-100 | KORD | 100 nm | 1989 (103 APT, 43 VOR, 43 NDB, 1800 FIX) | 58 |
| nasr-kewr-150 | KEWR | 150 nm | 3723 (215 APT, 74 VOR, 18 NDB, 3416 FIX) | 167 |

- **Runs** (`scripts/bench.mjs`): every run is a fresh browser. Each scenario gets a discarded warmup pass (a quarter of its frames), then one measured pass. The summary is the median of per-run statistics, with min, max and coefficient of variation across runs. The default is 5 runs.
- **A/B** (`--base=<checkout>`): the other build's `dist/` and font are copied in and measured in the same browser on the same workload. The two builds alternate order (ABBA) across runs.
- **Gating**: only structural metrics (DOM mutations with unchanged state) are gated. Timings are reported with their spread, never gated.
- **Attribution** (`scripts/profile.mjs`): a CDP CPU profile of one measured pass, sampled every 100 µs, as self time per file and per function.
- **Clean machine**: background load on the machine contaminates timings. Runs are made with no other CPU-heavy work. The machine, browser and run count are recorded in each results file.

## Attribution at baseline (8948fb0 behavior)

One profiled pass per scenario, Chromium 160, Windows 11, Ryzen 7 7800X3D. Shares are of sampled script time, so they don't count layout, style or paint, which the benchmark reports separately.

### NXi, KEWR 150 nm (3723 points): 9.5 ms of script per frame

| Share | Where | What it is |
|---|---|---|
| 36% | `nxi/map-draw.ts`, the label collision lambda | `hit()` scans every shown point (`shown.some`) and every placed box for each label candidate, so cost grows with the square of the shown points. |
| 19% | `nxi/mfd.ts` `draw()` | `innerHTML` replacement of a changed layer. Because the aircraft moves every frame, the map layer is reparsed every frame. |
| 13% | `nxi/map-draw.ts` `xy` | Projection of every point every frame, on or off the map, with two `toFixed` string round trips per point. |
| 5% | `hit` | The function itself. |
| 4% | GC | Markup strings. |
| 2% | `map.ts` `mapPlan` | |

With the synthetic 5000-point set it is 13.0 ms of script per frame: 44% `map-draw`, 35% `mfd.ts` (layer reparse). That matches the 33 ms frame p95 in BASELINE.md, about one frame in two dropped.

### Classic, KEWR 150 nm: 2.7 ms of script per frame

| Share | Where |
|---|---|
| 23% | `setAttribute`, the map's per-point transform writes (331 mutation records per frame) |
| 11% | `map.ts` `xy` projection |
| 7% | `getBBox` label measurement, batched (BASELINE.md) |
| 7% | `drawMap` |
| 3% | `getCTM` |

Classic keeps persistent SVG nodes and moves them. That costs mutations, but no reparse.

## What the evidence points to (hypotheses, not yet changes)

1. **NXi label collision is the largest single cost and is algorithmic.** A uniform grid over the map window, holding shown points and placed boxes, would make each `hit()` query cost about constant time instead of O(N). This changes no output when the grid is exact: same candidates in the same order. It can be verified by differential testing against the current function over many seeded and NASR maps.
2. **NXi projects and emits markup for points off the map.** Culling to the map window (plus a label margin) before projection cuts `xy` and the markup in proportion to the off-map share. At 10 nm on a 150 nm extract, most points are off the map.
3. **NXi map reparse every frame.** Persistent SVG nodes for map symbols, moved with transforms, would replace about 1000 node rebuilds per frame with attribute writes. That trades parse cost for mutation records, as Classic shows: 331 records per frame at 2.7 ms script. This is an architectural change, needing visual and DOM verification first.
4. **Classic writes unchanged attributes.** 13 per `set()` with identical state (BASELINE.md). Writing only on change is small and local, and is the approved first optimization once its behavior is protected.

## Variance

The 5-run baseline and its variance are pending a clean machine (see "Clean machine" above). A 2-run smoke test on the KEWR scenario gave a coefficient of variation of 1 to 3% for `set()` p95 and task time per frame.
