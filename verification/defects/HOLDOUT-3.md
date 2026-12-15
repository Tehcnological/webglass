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
