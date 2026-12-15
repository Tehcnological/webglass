# Blind holdout campaign 3

- **Designed by:** a fresh agent that saw no earlier defect catalog, gap test, mutation test or Classic-state check, and was told to favour less densely tested areas. It wrote the catalog outside the repository (SHA-256 `38b44a8c48cecf3c4d656a529fcccd3c978c2094fd25d0a291108a11e11f96d9`) without `expect` lists, and was scored detected or not.
- **Run:** once, on 2026-12-15, against the integrated stack (`integration/preview`, PR #68, head `29cb0fd`, which includes the holdout-1, holdout-2 and behavioral gap tests), with gates unit, base, integrity and Chromium browser, from a clean baseline.
- **Status:** exposed. From now on it is regression evidence, not blind evidence.

| Id | Class | Consequence | Result |
|---|---|---|---|
| H3-01 | missed-span / off-by-one | AUX - TRIP PLANNING's REM row leaves out the leg the aircraft is flying: the remaining distance covers only the legs after the active waypoi | detected |
| H3-02 | stale state | AUX - UTILITY scheduler: after CLR clears one message's text, moving the cursor to another message and pressing ENT blanks that other messag | **undetected** |
| H3-03 | missed reset | LST - CHECKLIST: pressing EMERGCY while the cursor is on NEXT CHECKLIST opens the emergency checklist with the cursor still on NEXT, so ENT  | **undetected** |
| H3-04 | missed update | Renaming a user waypoint that has a hold in the flight plan renames the plan's plain entry but not the hold: the hold keeps the old name and | detected |
| H3-05 | flipped boundary | NXi engine strip: a reading exactly at the top of a color band takes the next band's color or none, e.g. 5.0 gal of fuel reads green instead | **undetected** |
| H3-06 | flipped boundary | Navigation map airways vanish at exactly their range limit: with the default settings low airways are gone at the 200 nm map range and high  | detected |
| H3-07 | missed reset | WPT - APPROACH INFORMATION (and DP/STAR): turning to another procedure keeps the transition and runway picked on the previous one, so the pr | detected |
| H3-08 | stale state | PFD inset map: turning the inset off while panning and turning it back on (within the minute pan mode lasts) reopens it still panned, on the | **undetected** |
| H3-09 | wrong source | PFD DME window: with DME TUNING set to NAV2, the window's frequency still shows NAV1's active frequency (the distance does follow NAV2). | **undetected** |
| H3-10 | off-by-one | BRG1/BRG2 softkeys never cycle back to OFF: from OFF the first press goes to GPS instead of NAV1/NAV2, and ADF goes straight back to NAV, so | detected |
| H3-11 | flipped hysteresis | GPS CDI terminal/en route transition: the hysteresis is inverted, so the CDI goes to TERM at 31 nm on the way in and back to ENR already ins | detected |
| H3-12 | unit slip | PFD TMR/REF timer: past one hour the minutes are not wrapped, so 1 h 5 min reads 01:65:00 instead of 01:05:00. | **undetected** |
| H3-13 | wrong field | CIFP parsing: a leg with a 'between' altitude constraint (B) is given its upper altitude as an at-or-above floor, so the procedure's sequenc | **undetected** |
| H3-14 | swapped source | Display failure: when one display loses power, the surviving display in reversionary mode flags its own NAV/COM fields invalid (NAV/COM 1 on | detected |
| H3-15 | missed reset | MAP - TRAFFIC MAP: leaving the page with the ALT MODE softkeys up and coming back shows the ALT MODE keys instead of the page's top softkeys | **undetected** |

**Result: 7/15 detected, 8 undetected.** Because the designer targeted thinly tested areas on purpose, this measures detection there, not overall: the scheduler, checklist, NXi engine strip color boundaries, inset pan state, DME window source, timer formatting, CIFP altitude constraints and traffic page softkeys. Closing tests come next, written from sources. Holdout-4 should again be designed blind.

## Closing tests

Branch `verification/close-gaps-h3`, from `verification/holdout-3`. Tests only: nothing under `src/`, `dist/` or `vue/` changed. Each test was written from the source below and the documented API, not from the catalog's `edits`, and passes on the current code. No candidate defect turned up, so GAPS.md is unchanged. Node tests are in `test/gaps-holdout-3.test.mjs`. The Classic DME window and TMR/REF timer are drawn by `GlassPfd`, which needs a DOM, so those halves are browser cases in `test/browser/gaps.mjs` (`--page=gaps.html`); their NXi halves are node tests.

Sources, printed page numbers: Nav III is the G1000 Pilot's Guide for Cessna Nav III, 190-00498-08 Rev. A; NXi is the G1000 NXi Pilot's Guide for Cessna Nav III, 190-02177-00 Rev. A.

| Gap | New tests | Source of the expected behavior | Inputs chosen to separate right from wrong |
|---|---|---|---|
| H3-02 | `gaps-holdout-3.test.mjs :: H3-02 scheduler: CLR on one message, then ENT on another moves on and leaves that message whole`; `... CLR on another message clears and restores that message's own text`; `H3-02 AUX - UTILITY: CLR then ENT on another message, through the MFD's keys, on both profiles` | Nav III p.574 (ENT keeps the text, ENT again moves on to Type), p.575 (CLR clears the highlighted message's text, CLR again restores it, ENT on the cleared line clears its time) | message 0 one-time, message 1 periodic with its own text and timer; the cursor moved by the large FMS knob and directly; ENT and CLR on message 1 after CLR on message 0; message 1 compared whole and still coming due twice; through the MFD's FMS, CLR and ENT on Classic and NXi |
| H3-03 | `H3-03 checklist: EMERGCY with the cursor on NEXT CHECKLIST opens the emergency checklist on its first item` | Nav III pp.576-578 (ENT on the last item highlights GO TO NEXT CHECKLIST?; EMERGCY, then ENT or CHECK checks the selected emergency item and the next is highlighted) | NEXT reached by ENT and by the FMS knob; Classic EMERGCY and NXi Emergency; ENT must check item 0 of Engine Fire, not jump to Ditching; then the full list and its own NEXT |
| H3-05 | `H3-05 NXi engine strip: every band edge, both sides, takes the right color`; `... the drawn readouts at the band tops, and just past them` | NXi p.71 (green normal, amber caution, red warning, white or uncolored outside); the 172S markings `src/nxi/mfd-draw.ts` documents (`GAUGES_172S`), bands closed at both ends | every edge of every gauge as a literal color, on and just past it (5.0 gal yellow, 20 psi red, 2700 RPM and 26 gal green, 2099.9 RPM, 12.1 GPH and 99.9 F white), so a changed band is caught as well as a changed comparison; the readout fills in the drawn strip |
| H3-08 | `H3-08 PFD inset map: off and on again while panning reopens it centered on the aircraft, not panned` | Nav III p.137, NXi p.119 (OFF / Map Off removes the inset); Nav III p.146, NXi p.126 (the push removes the pointer and recenters on the aircraft); README, Joystick push | Classic INSET/OFF, NXi Inset Map/Map Off and Inset Map/HSI Map; pointer moved, still panned 10 s later with the inset on (the control), reopened at 20 s (inside the minute) after the aircraft moved; no pointer, joystick inert, a new push starts on the new position |
| H3-09 | node `H3-09 NXi DME window: the frequency follows DME TUNING, NAV1 or NAV2, and that radio's active frequency`; browser `Gaps H3-09: Classic DME window shows the frequency and distance of the DME TUNING radio, NAV1 or NAV2` | Nav III p.61, NXi p.56 (the window shows mode, frequency and distance); Nav III p.122, NXi p.106 (NAV1 or NAV2 pairs the DME with that radio's frequency; the small FMS knob selects it) | NAV1 113.90 and NAV2 112.30 with different standbys and distances; NAV1, then NAV2 through the DME window's knob, NAV2 swapped to 115.60, back to NAV1; nothing of the other radio, active not standby |
| H3-12 | node `H3-12 NXi timer: past an hour the minutes wrap, set by the knob and counting up`; browser `Gaps H3-12: Classic TMR/REF timer reads HH:MM:SS past an hour, set by the knob and counting up` | Nav III p.41 (HH:MM:SS), pp.50-51 (Timer/References window); NXi p.64 (timer field HH:MM:SS) | 65 min set with the small FMS knob (01:05:00); counting up through 3599, 3600, 3725, 7322 and 39541 s; NXi window and timer box both, hours with or without a leading zero; Classic on a fake `Date.now`, the clock pinned to a time no timer value matches |
| H3-13 | `H3-13 CIFP: a 'between' (B) constraint gives its floor, Altitude (2), as at or above`; `... the B floor reaches the procedure the units load` | ARINC 424-18 5.29 Altitude Description, the format `parseCifp` names: B is at or above to at or below, Altitude (1) the upper, Altitude (2) the lower; `ProcLeg.alt` (`src/nav.ts`) | the KPHX ILS RWY 08 records with JAMIL's constraint spliced: B 5000/3000, 4000/3500, FL190/12000, FL230/FL190, and +, - and at for contrast; the floor through `near()` |
| H3-15 | `H3-15 traffic map: leaving with ALT MODE up and returning shows the page's top softkeys` | Nav III p.416 (arriving on the Traffic Map Page, press OPERATE), p.417 (ALT MODE's keys, BACK returns); NXi p.318 | Classic and NXi; left by the next page, another group, and a direct page change, after choosing ABOVE; the top keys present and the ALT MODE keys gone |

## Detection, before and after

The `expect` lists of the eight were added (the catalog had none) with the new test names only, in their own commit ("closing tests"); the other seven entries are unchanged. Runs from a clean baseline each time (Windows 11, Playwright Chromium):

```sh
node verification/defects/run.mjs --catalog verification/defects/holdout-3.json --only H3-02,H3-03,H3-05,H3-08,H3-09,H3-12,H3-13,H3-15 --gates unit,base,integrity,browser
node verification/defects/run.mjs --catalog verification/defects/holdout-3.json --gates unit,base,integrity,browser
node verification/defects/run.mjs --catalog verification/defects/holdout-2.json --gates unit,base,integrity,browser
node verification/defects/run.mjs --catalog verification/defects/holdout-1.json --gates unit,base,integrity,browser
node verification/defects/run.mjs --catalog verification/defects/behavioral.json --only B02,B03,B05,B07,B08,B09,B11,B12,B14,B18,B31,B32,B33,B35,B36,B37,B38,B40,B41,B44 --gates unit,base,integrity,browser
node verification/defects/run.mjs --catalog verification/defects/behavioral.json --only <the other 24> --gates unit,base,integrity
```

| ID | Before | After | Caught by (gate: new test) |
|---|---|---|---|
| H3-02 | undetected | detected | unit, base: all three H3-02 tests |
| H3-03 | undetected | detected | unit, base: the H3-03 test |
| H3-05 | undetected | detected | unit, base: both H3-05 tests |
| H3-08 | undetected | detected | unit, base: the H3-08 test |
| H3-09 | undetected | detected | browser: Gaps H3-09 (the edit is in the Classic `GlassPfd`) |
| H3-12 | undetected | detected | browser: Gaps H3-12 (the edit is in the Classic `GlassPfd`) |
| H3-13 | undetected | detected | unit, base: both H3-13 tests |
| H3-15 | undetected | detected | unit, base: the H3-15 test |

In each of the eight, every failing test was a new one; no pre-existing test failed.

| Catalog | Before | Now |
|---|---|---|
| holdout-3 | 7/15, 8 undetected | **15/15** as intended |
| holdout-2 | 14/15 on `verification/close-gaps-h2` (H2-12 a stale anchor there) | 15/15 as intended (H2-12's anchor matches the integrated stack); nothing regressed |
| holdout-1 | 10/10 | 10/10, nothing regressed |
| behavioral | 44/44 on `verification/close-gaps-h2` | 41/44 as intended, 0 undetected, 0 for another reason; B05, B33 and B36 are runner errors, see below |

**B05, B33 and B36 on the integrated stack.** Their edits match 0 times: they anchor to code the integrated stack has since rewritten (B05 the meters text and B36 the rose labels in `src/glass-pfd.ts`, after the C1 fix and the `setStyle` change; B33 the STD BARO key in `src/profiles/classic.ts`, after the C2 fix). This branch changes no source, so the same three errors occur on `verification/holdout-3`; they are stale anchors, not regressions. The catalog is left as it is; re-anchoring it is separate work.

After the runs: `node verification/run.mjs` passes (761 tests, 93 files), and Chromium passes `gaps.html` 11/11.

`holdout-3.json` is a protected path; a PR with this branch needs `/approve-verification`.
