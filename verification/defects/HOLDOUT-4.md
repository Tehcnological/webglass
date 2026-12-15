# Blind holdout campaign 4

- **Designed by:** a fresh agent that read only `src/`, `vue/`, `scripts/build-svg.mjs`, `README.md`, `NOTICE.md` and public avionics references. It opened no file under `verification/` or `test/`, no TRACEABILITY or CHANGELOG, and no history diffs. It designed against a `git archive` export of commit `664df99` and type-checked each defect alone. It ran no tests. It wrote the catalog outside the repository (SHA-256 `7efdf700205c4c3e76228aca111159a9e4d2ac8802990b81b14a1b2bccebcb05`, committed byte for byte as `holdout-4.json`) without `expect` lists. Its brief:
  - at least 4 defects in DOM drawing code and at least 3 in failure or degraded modes;
  - favour thinly exercised areas;
  - no more than 3 defects per file.
- **Run:** once to completion, on 2026-12-15, against the integrated candidate `664df99` (`verification/close-gaps-h3`, #73). Gates: unit, base, integrity and Chromium browser, from a clean baseline. A first attempt was cut off by a session restart after H4-07. Its results for H4-01 to H4-07 were the same as the complete run's.
- **Status:** exposed. From now on it is regression evidence, not blind evidence.

| Id | File | Class | Consequence | Result |
|---|---|---|---|---|
| H4-01 | glass-pfd.ts | rendering-only (rotation sign) | Classic PFD: the BRG1/BRG2 bearing pointers on the HSI are mirrored about the lubber line | **undetected** |
| H4-02 | glass-pfd.ts | failure handling (wrong source) | Classic PFD DME window: the distance is blanked according to NAV1's failure flag whatever radio DME TUNING selects | **undetected** |
| H4-03 | surround.ts | failure presentation (wrong element) | Classic PFD and MFD top bar: the red X over a COM frequency field follows the NAV radio's failure flag instead of the COM's | detected |
| H4-04 | mfd/fg1000/fpl.ts | unit/sign slip (true vs magnetic) | Classic MFD active flight plan: every DTK applies magnetic variation with the wrong sign | **undetected** |
| H4-05 | nxi/pfd-draw.ts | rendering-only (wrong position) | NXi PFD altitude tape: the trend vector is anchored at the wrong end | **undetected** |
| H4-06 | pfd-controller.ts | stale state (missed reset) | PFD flight plan window: reopening it leaves the cursor where it was, even after the plan sequenced | **undetected** |
| H4-07 | pfd-controller.ts | off-by-one | PFD flight plan window: the active leg's DTK and distance read blank as if already flown | **undetected** |
| H4-08 | unusual-attitude.ts | hysteresis | Unusual attitude declutter: no hysteresis on the nose-down recovery | detected |
| H4-09 | nav.ts | boundary | Vector-to-final: an insert just before the active FAF keeps VTF, skipping the new waypoint | detected |
| H4-10 | mfd-controller.ts | failure handling (degraded mode) | MFD HDG push syncs the bug to a stale heading while heading is flagged failed | detected |
| H4-11 | afcs.ts | swapped sign | FLC: NOSE UP raises the airspeed reference | detected |
| H4-12 | afcs.ts | inverted condition | VNV: ALTS armed instead of ALTV when the VNV target is above the selected altitude | detected |
| H4-13 | navdata.ts | swapped operand (navdata) | CIFP B (window) constraint given its upper altitude as a floor | detected |
| H4-14 | procedures.ts | ordering | SELECT DEPARTURE: the cursor visits the transition before the runway | detected |
| H4-15 | aux-pages.ts | wrong default | MFD data bar: the fourth field defaults to ETA instead of ETE | detected |

**Result: 9/15 detected, 6 undetected.**

Two of the nine are repeats of defects that earlier campaigns had already exposed, so they are not fresh blind evidence:
- H4-11 is the same mistake as holdout-1's H04 (FLC NOSE UP sign);
- H4-13 is the same mistake as holdout-3's H3-13 (CIFP B floor). It was caught by the H3-13 closing test.

**Fresh detections: 7/13 (53.8%).**

Blind totals, first runs only:

| Campaign | Detected |
|---|---|
| holdout-1 | 7/10 |
| holdout-2 | 11/15 |
| holdout-3 | 7/15 |
| holdout-4 | 9/15 |
| **Total** | **34/55 (61.8%)** |

The misses fall into the classes earlier campaigns found: magnetic-variation sign (H4-04, like H2-07), wrong source (H4-02, like H3-09 and H2-03), stale state on reopening (H4-06, like H2-05, H3-02, H3-03, H3-08 and H3-15), and drawn geometry no test measures (H4-01, H4-05, like H09). [STRUCTURAL-WEAKNESSES.md](STRUCTURAL-WEAKNESSES.md) analyses the classes. The closing work targets the classes rather than these six edits.
