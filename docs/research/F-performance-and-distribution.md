# Deliverable F: Performance and distribution

Track B research for WebGlass. Research only: no production code, no change to `src/`, `dist/` or `verification/`. Date: 2026-12-15.

Markers:

- **[V]** verified: read in the pinned source.
- **[C]** computed or measured by me; script and machine named.
- **[I]** inference, estimate or proposal.
- **[U]** secondary source, not checked against the primary.

Machine for every [C] measurement unless stated: Windows 11 (10.0.26300), AMD Ryzen 7 7800X3D (16 logical cores), Node v26.15.0, Playwright Chromium 160.0.8195.19. Measurements were taken while other agent sessions may have been active on the same machine; the bench's own method notes that background load contaminates timings (`bench/PERFORMANCE.md`, "Clean machine").

Licensing statements are factual readings; compatibility and risk calls are the owner's. Deliverable A section 3 is the baseline and nothing below contradicts it.

---

## 0. Summary

- **Track B models are cheap.** Every model measured so far costs microseconds per update in Node: GNSS 28.6 us per epoch (70 us with RAIM exclusion) at 1 to 5 Hz (deliverable C 4), ILS/DME/markers 0.68 us (deliverable D 7), VOR reception 0.12 to 0.35 us (layered-vor), a P.528 lookup 0.1 us, a 60-node failure graph 0.9 us [C]. Together they are well under 0.1 ms per 16.7 ms frame on the desktop and, scaled by the 8x task-time growth measured at a 4x throttle setting, still under 1 ms [I]. The rendering path, not the models, sets the low-end limit: at 4x every flight scenario already misses 60 fps (frame p95 33 to 200 ms; NXi dense map 114 ms of task time per frame) before any Track B model is added [C].
- **Data, not code, is the footprint question.** Full-US NASR through `buildNasr`: 3.69 MB JSON, 1.28 MB gzip, 1.01 MB brotli, 14.7 MB of JS heap; CIFP procedures through `parseCifp`: 9.49 MB JSON, 1.70 MB gzip, 0.96 MB brotli, 33.4 MB heap [C]. Load-side gunzip plus `JSON.parse` takes 48 ms and 97 ms; CSV parsing is the slow step (1.2 to 1.8 s), which belongs in a build step or a worker [C].
- **Small tables can ship, large data should not be committed.** A qualified P.528 table is 39 KB (15.8 KB gzip); an almanac snapshot about 3 KB. NASR and CIFP stay host-generated per 28-day cycle (instrumentready.com owns downloads and the cycle, per CLAUDE.md), with WebGlass owning only the transformations.
- **Distribution constraints hold for every proposal:** zero runtime dependencies (platform `DecompressionStream`, Cache API, IndexedDB and `Worker` cover compression, storage and threading), `vue` stays an optional peer, `dist/` stays committed and grows by code only.
- **Licensing:** FAA, NAVCEN, USGS and NTIA sources are usable (NTIA asks for a modification notice and acknowledgment). RTKLIB (BSD-2) is compatible. GNSS-SDR (GPL-3.0-or-later) is not usable as code: the GPL FAQ's matrix says GPLv3 code copied into a GPLv2-or-later project gives "Combination is under GPLv3" [V], which amounts to the move to GPLv3 the owner rules out. Working Title stays an architectural reference only; every Track B proposal in A to F is built from primary or GPL/BSD/public-domain sources and avoids it (section 4).

---

## 1. Runtime budgets

### 1.1 What the existing bench measures

The bench is not on `main` or `research/track-b`. It lives on `perf/bench-methodology` at `3f72e953683b3a7895670d03408506ee87d55d42` (also merged into `integration/preview`) [V]:

- `bench/bench.mjs`: frame-indexed flight state (pitch, roll, tapes, heading, CDI, glideslope, a bearing) and a moving MFD map at 10 NM, 60 frames per simulated second, fixed frame counts; scenarios `idle-pfd`, `idle-dual`, `flight-pfd`, `flight-dual`, `flight-dual-dense` (5,000 synthetic points), three NASR fixtures (KPHX 100 NM 839 points, KORD 100 NM 1,989, KEWR 150 NM 3,723) and `lifecycle-mount` (`bench/bench.mjs:62-71`; `bench/PERFORMANCE.md` Method) [V].
- `scripts/bench.mjs`: fresh browser per run, discarded warmup of a quarter of the frames, CDP `Performance.getMetrics` task, layout and style durations, DOM mutation records, heap after GC; `--cpu=N` applies `Emulation.setCPUThrottlingRate`; only structural metrics (mutations with unchanged state) are gated, timings are reported with spread, never gated (`scripts/bench.mjs:1-10, 45`) [V].
- README on that branch: nightly CI runs the benchmark "unthrottled and at 4x CPU throttling" (README line 410 on `3f72e95`) [V]. No 4x result file is committed [V: `bench/results/` holds `baseline-8948fb0.json` and `ab-baseline-vs-classic-opt-r5.json` only].

Committed results, 5 runs, idle machine, task ms per frame, median [min-max] (`bench/PERFORMANCE.md`, "Variance and the first A/B"; raw `bench/results/ab-baseline-vs-classic-opt-r5.json`) [V]:

| Profile, scenario | Task ms/frame (library at 8948fb0) |
|---|---|
| classic idle-pfd | 0.95 [0.92-1.05] |
| classic flight-dual | 2.60 [2.57-2.91] |
| classic flight-dual-nasr-kewr | 4.87 [4.60-5.12] |
| nxi flight-dual | 2.74 [2.67-2.94] |
| nxi flight-dual-nasr-kewr | 9.69 [9.58-10.64] |
| nxi flight-dual-dense (5,000 points) | 13.69 [13.38-15.63], frame p95 16.8 ms |

Attribution (PERFORMANCE.md): NXi map label collision is O(N squared) and the map layer is reparsed every frame; Classic pays for per-point attribute writes [V].

### 1.2 New measurement: 4x CPU throttle

Run [C]: `node scripts/bench.mjs cpu4-r3 --runs=3 --cpu=4` on an export of `3f72e95` (library code as at 8948fb0, the same build as the "baseline" column in 1.1), Playwright Chromium 160, 2026-12-15T22:21Z, 0 page errors. Raw output kept in scratchpad `research/f-bench/wt/bench/results/cpu4-r3-cpu4.json`, SHA-256 `4ea8f32c16d0c30e300c99f4f0807dd0a9b4a516c71526f84c75f1a9ae730f25` (not committed; the bench branch owns results). Three runs, not five, and other sessions may have been active: treat spreads as wider than the committed 1x figures.

| Profile, scenario | Task ms/frame at 4x, median [min-max] | Ratio to 1x median | Frame p95 ms | Long tasks (median) |
|---|---|---|---|---|
| classic idle-pfd | 7.65 [6.07-11.12] | 8.1 | 16.7 | 0 |
| classic flight-pfd | 13.66 [12.63-13.87] | | 33.3 | 3 |
| classic flight-dual | 24.05 [22.87-26.57] | 9.2 | 50.0 | 26 |
| classic flight-dual-nasr-kewr | 43.45 [39.35-45.39] | 8.9 | 83.4 | 151 |
| nxi idle-dual | 4.55 [4.00-4.93] | 7.1 | 16.7 | 0 |
| nxi flight-pfd | 8.09 [8.06-10.69] | | 33.3 | 0 |
| nxi flight-dual | 21.73 [21.12-24.42] | 7.9 | 50.0 | 18 |
| nxi flight-dual-nasr-kewr | 78.70 [73.13-85.47] | 8.1 | 150.0 | 415 |
| nxi flight-dual-dense (5,000 points) | 113.98 [112.45-132.31] | 8.3 | 200.0 | 509 |

(1x medians from the table in 1.1; ratios blank where 1.1 has no 1x row.)

What it shows [C, interpretation I]:

- Measured CDP task time grows about 7x to 9x under a 4x throttle setting, not 4x. Part of this is likely queueing (frames overlap once the budget is exceeded) and part machine noise; the bench does not separate them. For budgeting, 8x is the observed factor.
- At 4x, every flight scenario misses 60 fps: frame p95 is 33 ms for a single PFD, 50 ms for both displays without real data, 83 ms (Classic) and 150 ms (NXi) with the KEWR NASR fixture. Idle displays still hold 16.7 ms.
- The dual-display flight case is already 22-24 ms of task time per frame, above the 16.7 ms budget, before any Track B model is added.

### 1.3 Cost of the Track B models

| Model | Cost per update | Rate needed | Per-frame share at 60 Hz | Source |
|---|---|---|---|---|
| GNSS: 32 almanac positions, pseudoranges, WLS, covariance, SBAS HPL/VPL | 28.6 us | 1 Hz (5 Hz for LPV output rate) | < 0.01 ms | deliverable C 4 [C there] |
| Same plus RAIM exclusion every epoch | 70.0 us | 1 Hz | < 0.01 ms | deliverable C 4 |
| ILS LOC, GS, DME slant range, three marker tests | 0.676 us | 20 Hz | < 0.001 ms | deliverable D 7 |
| VOR reception: SSV 117 ns, FG-style 151 ns, P.528 170 ns, ITM 268 ns, calibrated hybrid 355 ns (geodesy alone 79 ns) | 0.1-0.4 us | 10-20 Hz per receiver | < 0.001 ms | `research/layered-vor` at `7827d0531e10dabe9d7cc7ab9fc2767b16808d77`, `research/propagation/results/bench.json` [V file] |
| P.528 table lookup (qualified "c2" table) | 101 ns | per receiver update | negligible | same branch, `research/layered-vor/results/lut_js.json` A7 [V file] |
| Failure dependency graph, 60 nodes (200 nodes) | 0.87 us (3.08 us) | per frame or 20 Hz | < 0.001 ms | [C] `scratchpad/research/f-scripts/graph-bench.mjs`, 2,000,000 evaluations, measured while the 4x bench ran |

All model timings are Node, a proxy for a browser JIT, not a browser measurement (the layered-vor result says the same of itself) [V/I].

### 1.4 Proposed budget [I]

- Track B models combined: at most 0.5 ms per frame at 1x on the reference desktop and 4 ms at 4x throttle (the observed 8x growth, section 1.2), measured in the browser by a new bench scenario that runs the models without extra DOM work, so the cost is separable from rendering. Current estimates sit one to two orders of magnitude below this.
- Models run at fixed simulation rates decoupled from `requestAnimationFrame`: GNSS 1 Hz (5 Hz optional), NAV/DME/marker receivers 20 Hz, systems graph each host `step`. A frame that falls behind does not multiply model work.
- Presentation changes caused by failures (a red X appears) are state changes, not per-frame work; the bench's "unchanged state, zero mutations" gate must keep holding with the models attached.
- No WebAssembly: none of the measured costs justify a second toolchain, and WASM would add a build artifact to the committed `dist/` [I].

---

## 2. Data footprint and loading

### 2.1 Sizes

| Item | Raw | Compressed | Notes | Source |
|---|---|---|---|---|
| WebGlass `dist/*.js` (82 files) | 2,005,736 B | 377,841 B gzip (sum of per-file gzip -9) | of which generated SVG modules 1,171,002 B / 90,807 B; `navdata.js` 18,189 B / 6,516 B | [C] at `3da52e7` |
| Font `SairaSemiCondensed-Medium.ttf` | 95,548 B | | | [C] |
| NASR 28-day CSV zip, cycle 2026-11-26 | 21,782,771 B zip | | public download | deliverable B 1 [V]; [C] file size |
| NASR CSVs read by `buildNasr` (NAV_BASE, FIX_BASE, APT_BASE, APT_RWY, FRQ, ILS_BASE) | 32,920,308 B | | | [C] |
| `buildNasr` output, full US, no airspace shapes | 3,687,666 B JSON | 1,277,195 B gzip; 1,011,464 B brotli | 14.7 MB JS heap after `JSON.parse` | [C] `scratchpad/research/f-scripts/size.mjs`, `heap.mjs` |
| CIFP_261126.zip / FAACIFP18 | 9,116,096 B / 53,253,476 B | | ARINC 424 v18 | [C]; FAA CIFP page [V] |
| `parseCifp` output (14,240 procedures) | 9,487,314 B JSON | 1,696,373 B gzip; 956,326 B brotli | 33.4 MB JS heap | [C] |
| Regional NASR fixtures (bench) | 68,881 to 301,934 B | | 100-150 NM around one airport | [V] `perf/bench-methodology` |
| ILS facility table (about 1,554 systems) | 150-250 KB est. | 40-70 KB gzip est. | not built | deliverable D 7 [I there] |
| P.528 table, qualified (`c2`) | 39,330 B | 15,796 B gzip | 108-118 MHz, error vs reference reported in the qualification | layered-vor `lut_js.json` A6 [V file] |
| P.528 global table in propagation prototype | | 22,261 B gzip | | `research/propagation/results/bench.json` [V file] |
| GPS almanac in memory / YUMA text | about 3 KB / 19,008 B | 2,571 B gzip | weekly-ish refresh | deliverable C 4 |
| One day IGS broadcast nav, all GNSS | | 1,267,191 B gzip | optional, date-accurate orbits | deliverable C 4 |
| Terrain (optional) | about 52 MB per 1x1 degree tile at 1 arc-second | | CONUS 45-50 GB raw; per-station horizon tables far smaller | deliverable B 5 |

Load-side cost [C, Node, same script]: gunzip plus `JSON.parse` of the full-US NASR output 48 ms median of 5, CIFP 97 ms. CSV parsing of the six NASR files 1.2 to 1.8 s, `buildNasr` 161 to 271 ms, `parseCifp` 486 to 575 ms (two runs, contended machine).

### 2.2 Lazy loading [I]

- Keep the existing pattern: data code in separate entry points (`./navdata` is already a separate export that the displays never import, `package.json` exports [V]). Proposed `environment` (C 6, D 7) and `systems` (E 6) entries follow it, so a host that does not use Track B downloads nothing extra.
- Hosts load these with dynamic `import()`, and data by region: NASR and CIFP split into tiles (for example 2x2 degree cells, or per ARTCC) with procedures loaded per airport on demand. The bench's 150 NM KEWR fixture is 302 KB raw, so a regional working set is a few hundred KB.
- P.528 table and almanac snapshot are small enough to load with the environment module.

### 2.3 Web Workers [I]

- Use a worker for load-time work only: CSV parsing and transformation (seconds on the main thread), and decompression of large blobs. A module worker (`new Worker(new URL("./x.js", import.meta.url), { type: "module" })`) needs no dependency; module worker support across Chromium, Firefox and Safari [U, not verified against MDN here].
- Keep per-frame models on the main thread: their cost (microseconds) is below the cost and latency of a `postMessage` round trip plus structured cloning of the receiver outputs, and a worker would make failure presentation lag a frame [I, not measured].
- Better still, do transformation before distribution: the host (instrumentready.com) already owns downloads and the cycle; it can run `buildNasr`/`parseCifp` in its build and ship JSON, which turns seconds of CSV work into 50-100 ms of parse [C for the parse numbers].

### 2.4 Compression [V where marked]

- `CompressionStream` and `DecompressionStream`: "Widely available ... available across browsers since May 2023" and "available in Web Workers" (MDN, CompressionStream page, last modified 2026-09-28) [V]. MDN's page shows gzip in its example; brotli support in the stream API was not verified [V/U]. Gzip is the safe in-browser format [I].
- Over HTTP, the host's server can use brotli (`Content-Encoding`), which here is 21% smaller than gzip for NASR and 44% smaller for CIFP [C]. WebGlass need not decompress anything itself when the server does it.

### 2.5 Storage: Cache API and IndexedDB [V for quotas, I for design]

- Quotas (MDN "Storage quotas and eviction criteria", last modified 2026-01-05) [V]: Chromium "up to 60% of the total disk size"; Firefox the smaller of 10% of disk or a 10 GiB group limit; WebKit browser apps about 60%, other WebKit apps embedding web content about 15%; "cross-origin frames have a separate quota, amounting to roughly 1/10 of their parents"; LRU eviction under pressure except for origins granted `navigator.storage.persist()`; Safari deletes script-written data of an origin without user interaction in seven days of browser use when tracking prevention is on.
- Consequences [I]: (1) the cycle's full data (about 3 MB compressed) fits every quota with room; (2) an embedded WebGlass in a cross-origin iframe has a tenth of the parent's quota, still ample; (3) Safari's seven-day rule means cached data must always be re-fetchable, never the only copy.
- Design [I]: WebGlass should not own storage policy. It takes data through a small host-supplied loader (`load(name, cycle) => Promise<ArrayBuffer | Response>`), with an in-memory default. A host may back it with the Cache API (versioned URLs per cycle, simplest) or IndexedDB (parsed structures, avoids re-parse). Keys carry the cycle so an old cycle is never served after expiry.

### 2.6 28-day AIRAC updates [V]

- FAA 28-day NASR subscription page (retrieved 2026-12-15): "Preview Subscription effective December 24, 2026", "Current Subscription effective November 26, 2026", archives at 28-day steps (October 29, October 1, September 3 ...) [V, scratchpad `research/f-src/faa/nasr.html`, SHA-256 `fbc35ebae22f64e55379c98b82a7139ab3ca21bea94c859ebac81e7d7c3c2250`].
- FAA CIFP download page: "CIFP 261126 ... Nov 26, 2026 ... Dec 24, 2026" and "CIFP 261224 ... Dec 24, 2026 ... Jan 21, 2027"; "Currently, ARINC 424 version 18 is provided" [V, `cifp.html`, SHA-256 `c4e95552be476cfe0e58dd945e31a58a1e9b2a92afda0e02a309042ba1629863`].
- Proposal [I]: every data artifact WebGlass consumes carries its cycle and effective and expiry dates (`buildNasr(cycle, ...)` already takes the cycle string [V `src/navdata.ts:244`]); the preview cycle is available four weeks ahead, so a host can prefetch and switch at 0901Z on the effective date [I for the time of day; not verified here]. Almanac and ephemeris refresh on their own cadence (deliverable C 1.2-1.4), independent of AIRAC. Failure scenarios and P.528 tables are not cycle-bound.

---

## 3. Distribution constraints

### 3.1 Zero runtime dependencies, optional `vue`, committed `dist/` [V current state]

`package.json` at `3da52e7`: no `dependencies`; `peerDependencies: { vue: "^3.0.0" }` with `peerDependenciesMeta.vue.optional: true`; `files: ["dist", "src", "vue", "LICENSE", "NOTICE.md"]`; exports include `./navdata` [V]. (The package name on this commit is still `glass-cockpit-web`; the rename to `webglass` is on its own branch, per CLAUDE.md.)

How each Track B proposal stays inside these constraints [I]:

| Need | Without a dependency |
|---|---|
| Seeded random numbers for scenarios and measurement noise | A small counter-based PRNG in-repo (E 7) |
| Matrix math for WLS/RAIM | 4x4 Gauss-Jordan in-repo (deliverable C 4 already measured this) |
| Propagation | NTIA P.528 ported to TypeScript under the NTIA release, or a precomputed table (section 2.1) |
| Decompression | Platform `DecompressionStream` (2.4); no pako or fflate |
| Storage | Host loader backed by Cache API or IndexedDB (2.5); no idb wrapper |
| Threads | Platform `Worker` (2.3); no comlink |
| CSV parsing | In-repo (the measurement script's 15-line parser is enough for NASR CSV) [C] |

`dist/` stays committed and current; it grows by code only. Large data never goes into `dist/` or `src/` because `files` ships both in every install and the `github:` install path pins whole commits [I]. Small, cycle-independent tables (P.528 at 39 KB, an almanac snapshot at 3 KB) may ship as modules in `dist/`; the owner may prefer to keep even those host-supplied.

### 3.2 License compatibility of data sources and reference implementations

Target: WebGlass distributed under GPL-2.0-or-later.

What "or later" allows [V, GPL FAQ, archived copy of https://www.gnu.org/licenses/gpl-faq.html at web.archive.org timestamp 20261214033810, SHA-256 `6de32401dd1b4e649be36f1925965865cec8e96919fb68fa35d351f235b28b8a`; gnu.org itself timed out from this machine]:

- "Is GPLv3 compatible with GPLv2? No. ... However, if code is released under GPL 'version 2 or later,' that is compatible with GPLv3 because GPLv3 is one of the options it permits."
- Compatibility matrix, row "I want to copy code under: GPLv3", column "I license my code under: GPLv2 or later": "OK: Combination is under GPLv3 [3]". Footnote 3: "If you have the ability to release the project under GPLv2 or any later version, you can choose to release it under GPLv3 or any later version, and once you do that, you'll be able to incorporate the code released under GPLv3."
- Row "GPLv2 only", same column: "OK [2]"; footnote 2: the GPLv2-only code "must remain under GPLv2 only ... the work as a whole ... can only be conveyed under the terms of GPLv2."

So [I, standard reading]: copying GPL-3.0 code (GNSS-SDR) or LGPL-3.0 code (GNSSTk) into WebGlass is possible only by distributing the combination under GPLv3, which is the license move the owner excludes. Copying GPLv2-only code is possible but narrows the whole to GPLv2-only, which matters for fgdata files without "or later" headers (deliverable A open question 4).

| Source | License (where verified) | Use in WebGlass | Conditions |
|---|---|---|---|
| FAA NASR, CIFP | US Government work [I, A/B/D]; CIFP Readme mentions an error-notification arrangement on download (deliverable D 8) | Transform and redistribute derived data | Note the CIFP Readme point for the owner |
| FAA AIM, IFH, ACs, Orders | US Government works [I] | Cite, quote | None |
| USCG NAVCEN almanacs, NANUs | US Government [I, deliverable C 1.1] | Bundle snapshots | None found |
| IGS broadcast ephemerides | IGS terms: open use, cite and attribute, not for life-critical use (deliverable C 1.4) [V there] | Optional host download | Attribution |
| USGS 3DEP, SRTM | Public domain [V B 5 for 3DEP] | Optional terrain | None |
| Copernicus DEM | Free, attribution sentence and no-liability sentence required (deliverable B 5) [V there] | Optional terrain | Attribution text |
| EGNOS SoL SDD | Reuse with a source line (deliverable C 1.1) [V there] | Cite | Source line |
| ITU-R P.528-5 text and tables | (c) ITU, no reproduction without permission (deliverable B 6) [V there] | Read only | Do not bundle ITU tables |
| NTIA `p528` at `34c6e281ce9fe089ca06d915bb9061cb57750a52`, NTIA `itm` at `62168e686e8af4a234cf3f8067d80b543a5d52ef` | NTIA software release: no US copyright (17 USC 105), worldwide royalty-free grant to modify and distribute; "Modified works should carry a notice stating that you changed the software and should note the date and nature of any such change"; acknowledgment requested [V, p528 `LICENSE.md` SHA-256 `2e66fd45776db7cb35d0f087fbadaf193234b383ac89f6eac45fe3f1f7447147`; itm per deliverable A 3.2] | Port to TypeScript, or generate tables from it | Change notice, NTIA acknowledgment in NOTICE.md |
| FlightGear `src/`, fgdata FG1000 and FailureMgr | GPL-2.0-or-later (deliverable A 3.2) [V there] | Port with notices | Name the source file in the header (CLAUDE.md); check "or later" per file |
| RTKLIB (Takasu >= 2.4.2, rtklibexplorer) | BSD-2-Clause (deliverable A 3.2) [V there] | Port small functions (RAIM-FDE, SBAS) | Keep the copyright notice and disclaimer |
| GNSS-SDR | GPL-3.0-or-later (deliverable A 3.2) [V there] | Read as reference only | Code would force GPLv3 for the combination (above) |
| GNSSTk | LGPL-3.0 (deliverable A 3.2) [V there] | Read only | Same |
| laika | MIT (license field only, deliverable A) | Port allowed [I] | Keep notice; read the license file first |
| Stanford GPS Lab papers (Walter, Blanch, Enge) | ION copyright on the papers | Implement the published algorithms; do not copy text | Cite |
| Working Title / msfs-avionics-mirror | MIT plus "licensed only for usage in Microsoft Flight Simulator" (deliverable A 3.1) [V there] | Architectural reference only; no code, no close port | Section 4 |
| Garmin pilot's guides, Cessna POH | Copyright; reading only | Cite pages, short quotes | No art, tables or text copied |

---

## 4. Working Title: reference only

The owner's direction: the reported MSFS-only restriction must be respected; Working Title is an architectural reference, never copied or closely ported; no move to GPLv3. Deliverable A 3.1 verified the restriction text [V there].

Which proposals avoid it, and on what they rest instead [I]:

| Proposal | Built from | WT relation |
|---|---|---|
| GNSS provider, RAIM/FDE, HPL/VPL, SBAS service levels (C 2, 6) | IS-GPS-200N, SPS PS, WAAS PS, Stanford papers, RTKLIB (BSD-2) | None. WT's `GPSSatComputer` has no RAIM or protection levels (A 2.1), so there is nothing to copy even in principle |
| GPS annunciations (LOI, DR, APR DWNGRADE, NO GP) (C 3, E 4.1-4.2) | Garmin guides | None. WT ties LOI to GIA power (A 2.1); WebGlass would not follow that |
| ILS, DME, marker receivers (D 5) | FAA and ICAO public numbers, AIM, FlightGear (GPL) | None |
| VOR reception layers (B, layered-vor) | NASR, AC 00-31A, NTIA P.528/ITM | None |
| Failure graph, LRU states, cascades (E 6) | Garmin guides, C172S POH, IFH, FlightGear FailureMgr and `AbstractInstrument` (GPL) | Conceptual overlap only (LRU state with init timer is generic engineering, A 2.8). Record provenance of each timer: WebGlass's 45 s AHRS alignment comes from its own Line Maintenance Manual citation of 40 to 60 s (`pfd-controller.ts:117`), not from WT's identical 45 s constant (A 2.8) |
| Scenario API (E 7) | FlightGear FailureMgr trigger types (GPL), own design | None |
| Storage, workers, compression (F 2) | Web platform | None |

Recommendation [I]: adopt deliverable A's suggested clean-room note before implementation (who read WT source, which notes crossed over). Contributors who have read WT code should not write the corresponding WebGlass module from memory.

---

## 5. Low-end hardware

Assumptions [I]:

- "Low-end" is modeled as Chromium CPU throttling at 4x on the reference desktop, as the nightly CI already does (section 1.1). Throttling slows main-thread work in the renderer; it does not model a slower GPU, less memory, thermal throttling or a smaller screen. Real low-end devices (older tablets, Chromebooks) differ; 4x is a common proxy, not a device measurement.
- Memory: a 2 to 4 GB device can hold the full-US NASR (14.7 MB heap) and CIFP (33.4 MB heap) parsed structures, but regional loading (2.2) keeps the working set to a few MB [C for the heap figures, I for the conclusion].

Measured versus estimated:

| Claim | Status |
|---|---|
| Rendering cost at 1x (section 1.1 table) | Measured (committed bench) |
| Rendering cost at 4x (section 1.2) | Measured here, 3 runs |
| Track B model costs | Measured in Node at 1x; browser and 4x figures estimated by scaling with the observed 8x factor |
| Data sizes, parse and heap | Measured in Node |
| Worker overhead, IndexedDB and Cache API timings | Not measured |
| Any real low-end device | Not measured |

What can run on low-end hardware [I]: on the 4x proxy, idle displays hold 60 fps and every flight scenario drops to 30 fps or below (section 1.2), so low-end targets need the rendering work in PERFORMANCE.md first. Of the Track B additions: all Track B models, the failure graph and scenario engine, the P.528 table and the GNSS provider. What needs care: the NXi map at dense data (rendering, not Track B; see PERFORMANCE.md hypotheses 1 to 3), load-time CSV parsing (move to the host's build or a worker), and full-US data held in memory at once (load regionally).

---

## 6. What this does not establish

- Browser timings for the Track B models; only Node proxies exist.
- Real low-end devices; 4x throttling is a proxy.
- Worker, IndexedDB, Cache API and `postMessage` costs.
- Brotli support in `DecompressionStream`, and module-worker support per browser (not verified against MDN here).
- AIRAC switch time of day.
- Legal conclusions. License texts and the GPL FAQ were read; compatibility readings are standard interpretations, and the calls are the owner's.

## 7. Open questions

1. Should small tables (P.528, an almanac snapshot) ship inside `dist/`, or should all Track B data be host-supplied?
2. Should the bench gain a "models only" scenario so the 0.5 ms / 4 ms budget in 1.4 can be gated structurally (call counts) while timings stay ungated?
3. Should WebGlass provide a reference loader backed by the Cache API, or leave storage entirely to hosts?
4. Clean-room protocol for Working Title (deliverable A open question 2): adopt before any GNSS or systems implementation?
5. fgdata files without "or later" headers: avoid them, so that WebGlass stays GPL-2.0-or-later as a whole?
