# Blind holdout campaign 2

- **Designed by:** a fresh agent that had not seen any earlier defect catalog, gap test or holdout. It was told not to read `verification/defects/`, the gap tests or the Classic-state checks. It wrote the catalog outside the repository (SHA-256 `c169d40e33673dfe329d1f8b6d72a5acbff3e66aca9945d57ebc7d528be19e2b`), without `expect` lists, and was scored detected or not.
- **Run:** once, on 2026-12-15, against the fully integrated stack (`integration/preview`, PR #68, head `01dd14c`), with gates unit, base, integrity and Chromium browser, from a clean baseline.
- **Status:** exposed. From now on it is regression evidence, not blind evidence. Holdout-1's 10/10 is likewise regression evidence only.

| Id | Class | Consequence | Result |
|---|---|---|---|
| H2-01 | boundary | IDENT accepted with the transponder OFF | detected |
| H2-02 | missed reset | a countdown loses its initial time on RESET | detected |
| H2-03 | wrong reversion | when the navigation source changes under an active NAV mode, the AFCS reverts wrongly | **undetected** |
| H2-04 | wrong branch | DPRT no longer snaps the GPS CDI to 0.3 nm | detected |
| H2-05 | stale state | PROC keeps the previous procedure's transition and runway indexes | **undetected** |
| H2-06 | off by one | Hold At Waypoint on the FROM fix does not shift the active leg | detected |
| H2-07 | sign error | NRST bearings apply magnetic variation with the wrong sign | **undetected** |
| H2-08 | off by one | the NAV and COM large knobs wrap one MHz early | detected |
| H2-09 | unit slip | TRACK UP uses the magnetic track as true | detected |
| H2-10 | wrong source | a display failure flags the other unit's radios | detected |
| H2-11 | wrong parent | NXi SVT Back goes to the top level | detected |
| H2-12 | boundary | unusual attitude reads 0 to 360 roll naively | errored on the first run (its anchor text had changed with #63's IFH hysteresis rewrite); re-anchored to the same defect and **detected** |
| H2-13 | missed reset | RST FUEL leaves GAL USED | detected |
| H2-14 | unit slip | Glass.vue passes standard-rate units as degrees per second | **undetected** |
| H2-15 | lifecycle | destroying a PFD that shares a host Startup stops it for the other | detected |

**Result: 11/15 detected, 4 undetected (H2-03, H2-05, H2-07, H2-14).** The original run reported 10/15 plus one error. The error was an anchor that no longer matched, not a detection result.

Gaps exposed:
- AFCS reversion on a source change (which mode, which annunciation).
- PROC selection state when scrolling between procedures.
- Magnetic variation sign in the NRST bearings (only a test with nonzero variation away from symmetric geometry can see it).
- Vue `Glass.vue` turn-rate units (the Vue layer has almost no behavioral tests; see the W0 assessment).

Corrective work: closing tests for these four, written from their sources. Then a new, independently designed holdout 3 for fresh blind evidence.
