# Mutation qualification, round 2

Branch `verification/mutation-round-2`, on the integrated candidate (`664df99`, #73). The tooling is described in [BROWSER.md](BROWSER.md). Scope and criticality are unchanged ([scope.json](scope.json)). Proposed equivalents are not excluded from any number here.

## Full campaign (actual, not extrapolated)

- **Inputs:** `cba0363ff317fbcc` (every source, test, config and lockfile).
- **Inventory:** 29,447 mutants in 86 files. All 29,447 are in the merged report, none missing.
- **Machine:** the owner's machine, shared with other sessions.

| Phase | Shards | Workers | Wall time | Result |
|---|---|---|---|---|
| Node, all mutants | 15 | 1 to 15, set before each shard from free memory (1.2 to 8 GB free) | about 1 h 35 min after a restart (shard 1 at 1 worker: 29 min) | no failure |
| Browser tier A: node no-coverage | 7 | 10 to 15 | about 1 h 42 min | 9,228 runs (nested mutants included), no failure |
| Browser tier B: node survivors | 7 | 15 | about 1 h 22 min | 11,116 runs, no failure |

The round 1 crash came from 15 fixed workers when the machine had 1.2 GB free. This campaign never ran out of memory. With 1.2 GB free it used 1 worker. It was stopped once on purpose by its own PID, at a shard boundary, to change the browser phase. The restart reused the finished shard.

| Bucket | Node only | Node + browser tier A | **Node + browser, both tiers** | Target |
|---|---|---|---|---|
| critical | 41.69% (12,133/29,106) | 47.18% (13,732/29,106) | **48.52% (14,124/29,107)** | 95% |
| standard | 14.41% (48/333) | 14.41% | **14.41% (48/333)** | |
| overall | 41.38% (12,181/29,439) | 46.81% (13,780/29,439) | **48.14% (14,172/29,440)** | 90% |

**The real-browser checks detected 2,001 mutants that no node test detects:** 1,599 from tier A and 402 from tier B. They also reached about 2,000 mutants that had no coverage without detecting them, so those now count as survived rather than no coverage. One node runtime error ran cleanly in the browser and is now scored, hence the denominators move by one.

**The targets are far off.** What remains, from `score.json`:

| Remaining undetected | Where | What it says |
|---|---|---|
| 5,310 no coverage | Classic MFD AUX, WPT and NRST page drawing (`mfd/fg1000/aux-group.ts` 477, `wpt.ts` 274, `panel.ts` 217, `nrst.ts` 202, `mfd/wpt.ts` 261), parts of the NXi PFD (`nxi/pfd.ts` 509) and `vue/` (272) | Code no check runs at all. The page-coverage oracle in #81 opens every Classic MFD page, and the next campaign measures it. |
| 9,958 survived | String-building NXi draw modules (`nxi/pfd-draw.ts` 897, `nxi/mfd-pages/fpl.ts` 779, `nxi/mfd-pages/aux-group.ts` 586, `nxi/kit.ts` 575), `glass-pfd.ts` 820, the controllers (`pfd-controller.ts` 316, `afcs.ts` 319) | Code that runs but whose output is not checked closely enough. This is what [STRUCTURAL-WEAKNESSES.md](../defects/STRUCTURAL-WEAKNESSES.md)'s category oracles are for, rather than one test per expression. |

## Next

The same campaign on a branch that combines this one with the structural oracles (#81). That includes the page-coverage, geometry, source-routing, magnetic-variation and round-trip oracles. Then category oracles for the NXi draw modules' survivors, by the same pattern.
