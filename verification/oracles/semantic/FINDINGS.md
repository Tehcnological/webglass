# Semantic oracle findings

Where a rendered display disagrees with its source. Each finding is recorded in its contract's `FINDINGS` list, which waives exactly one field of one assertion on the named profiles and pages, or accepts one exact alternative form. Nothing else is accepted in its place, so a further change in that field still fails. These are candidate defects for the owner to decide on. Production code has not been changed for any of them.

Guide page numbers are printed page numbers (Nav III 190-00498-08 Rev. A; NXi 190-02177-00 Rev. A).

## NRST pages (`contracts/nrst.mjs`)

| Id | Profiles | Source says | Display shows |
| --- | --- | --- | --- |
| SEM-F1 | Classic | Bearings in three digits: `080°`, `050°` (Nav III Figure 5-37, also 5-40 and 5-44) | Bearings under 100° without leading zeros (`25°`). The NXi pads them. |
| SEM-F2 | Classic | With no intersection in range, "text indicating that fact is displayed" (Nav III p.175) | Nothing. The NXi says so. |
| SEM-F3 | Classic | The airport information box shows the city (Nav III Figure 5-37: `FT LEAVENWORTH`) | No city. The NXi shows it. |
| SEM-F4 | Both | VOR and NDB information: "Facility Name/City" (Nav III Figures 5-42, 5-44) | No city |
| SEM-F5 | NXi | The same, facility name | No facility name. The Classic shows it. |
| SEM-F6 | Both | Reference VOR: "Bearing/Distance to VOR" (Nav III Figure 5-40) | The radial from the VOR to the intersection, the reciprocal direction. The guide's label may be loose: other Garmin units show the radial. Owner decision. |
| SEM-F7 | Classic | User waypoint information: comment (Nav III Figure 5-46) | No comment. The NXi shows it. |
| SEM-F8 | Both | VOR city with its region: `TOPEKA KS` (Nav III Figure 5-44) | No region |
| SEM-F9 | Classic | VOR class and magnetic variation: `LOW ALTITUDE 5°E` (Nav III Figure 5-44) | Neither. The NXi shows both. |

## PFD (`contracts/pfd.mjs`)

| Id | Profiles | Source says | Display shows |
| --- | --- | --- | --- |
| SEM-P4 | Both | With the Timer/References window open, MENU opens its menu: All References On, All References Off, Restore Defaults (Nav III p.51, Figure 2-5) | MENU opens the PFD setup menu; the references menu is not there |
| SEM-P5 | Both | On a speed's flag, the small FMS knob turns it ON clockwise and OFF counterclockwise (Nav III p.51) | Every click toggles the flag, in either direction: two counterclockwise clicks leave it ON |
| SEM-P3 | Classic | The navigation source label (`GPS`, `VOR1`) on the HSI (Nav III pp.58-59) | The course pointer can be drawn over the label, hiding most of it. The guides do not say which is drawn on top. |

## WPT pages (`contracts/wpt.mjs`, independent author)

| Id | Profiles | Source says | Display shows |
| --- | --- | --- | --- |
| WPT-F1 | Both | With a flight plan loaded, the airport page opens on the destination (Nav III p.167) | The nearest airport, or the one the aircraft is at |
| WPT-F2 to F4 | NXi | Usage type, region and fuel (NXi Figure 5-26: Public, N CEN USA, AVGAS) | None of the three |
| WPT-F5 | Classic | The surface type, HARD SURFACE (Nav III Figure 5-33, p.168) | The published surface (ASPHALT) |
| WPT-F13 | NXi | Gravel, dirt and water as their own surface types (NXi p.147) | TURF SURFACE for all three |
| WPT-F14 | NXi | A water runway's surface | None |
| WPT-F6 | Both | VOR class as LOW ALTITUDE, HIGH ALTITUDE or TERMINAL (Nav III p.178) | The class code (L). The NXi's NRST page spells it out. |
| WPT-F7 | Both | NDB frequency to one decimal (Nav III Figure 5-41: 521.0) | Whole kHz as given (338) |
| WPT-F8 | Classic | Bearings in three digits (Nav III Figures 5-37, 5-40) | No leading zeros (36°), as SEM-F1 |
| WPT-F9 | Both | The user waypoint list shows each waypoint's comment (Nav III Figure 5-45) | Its distance |
| WPT-F10 | Both | USED WPTS n / 1000 (Nav III Figure 5-45) | Missing |
| WPT-F11 | Classic | A COMMENT box (Nav III Figure 5-45) | The comment under the identifier, no box |
| WPT-F12 | Classic | REFERENCE WAYPOINTS box (Nav III Figure 5-45) | Labeled REFERENCE |

## AUX pages (`contracts/aux-pages.mjs`, independent author)

38 findings, each listed with its guide page in the contract's `FINDINGS`. In short:

- Trip Planning: a later leg shows that leg alone rather than from the present position along the plan (Nav III p.250, Figure 5-105); a flown leg shows numbers instead of dashes; DIS keeps tenths above 99.9 nm; ETE over an hour prints `1:43` (Classic figure `04:17`, NXi `4+59`); ESA always dashed; calibrated airspeed dashed in automatic mode; no page mode or flight plan number; NXi fuel unit `GL` for `GAL`; indicated altitude rounded to 100 ft; Classic endurance over 100 h cut short.
- Data bar: options the guides list are not offered (Classic: XTK, ESA, FOD, MSA, TAS, VSR; NXi also DEST, DTG, FLT).
- System Setup: Classic has no MAG VAR row; Classic SYSTEM CDI dashed.
- GPS Status and System Status: accuracy figures dashed, no sky view or signal bars, NXi no solution; no LRU versions, database information dashed, no LRU or ARFRM softkeys.
- Utility: Classic MENU opens no page menu (README says it does), so the resets cannot be reached; Classic departure time shows seconds.
- Invalid input: a NaN position, speed, altitude or track prints `NaN` (`S NaN°00NaN'`, `NaNFT`) and the displays log SVG attribute errors; a host `dtk` or `ete` that is not a number prints `NaN°`, `NaN:NaN`. These two cases run with `?invalid` only, as the logged errors fail the runner page.

## EIS (`contracts/eis.mjs`, independent author)

28 findings (SEM-E1 to SEM-E28), each listed with its source in the contract's `FINDINGS`; markings against Cessna 172S NAV III NXi POH 172SPHCUS-00 Figure 2-3 (`verification/specs/EIS-MARKINGS-172S-NXI.md`). In short:

- Gauges: the Classic RPM needle sweeps past its own arc (SEM-E1); NXi `egt` maps to 1100 to 1600 on a 1100 to 1700 dial (E11, E12); NXi reversionary fuel columns have no pointers (E27).
- Formats: OIL PSI in whole psi where both guides show 72.6 (E2); Classic ENG HRS not zero padded (E3).
- Missing on the NXi (NXi Figure 3-3): ENG HRS, VAC, and the Engine System page's RPM dial and fuel gauge (E4 to E6). Classic LEAN: no cylinder numbers under CHT (E14), opens on cylinder 1, not the hottest (E26).
- Readout colors: Classic readouts never turn yellow or red (E7, Nav III p.81); NXi normal readouts green where Figure 3-3 shows white (E8), white again past a gauge's end (E9), and colors from the strip's bands where they differ from the POH (E10); Classic LEAN readouts cyan (E13).
- Markings: NXi RPM dial ends at 2700 without the POH's 2700 to 3000 red arc (E20), OIL PSI amber arcs and no upper red arc (E21), fuel red 0 to 2 (E22). Classic markings (E15 to E19) are compared with the NXi POH, as the Nav III POH is not at hand: class 2 until it is.
- Invalid data: no red X (E23, the README's "Not ported" list names the engine invalid flags), pointers parked at a scale end (E24), `Infinity` and `NaN` printed (E25), NXi NaN written into SVG attributes (E28, not exercised: the console error fails the page).

## Navigation maps (`contracts/map.mjs`, independent author)

| Id | Profiles | Source says | Display shows |
| --- | --- | --- | --- |
| MAP-F1 | Classic | The range is the top-to-bottom distance of the map (Nav III pp.137, 142) | Twice the range top to bottom (aircraft to top edge is the range) |
| MAP-F2 | Both | `TRK UP` (Nav III p.140, NXi p.119) | `TRACK UP` |
| MAP-F3 | Both | `NO GPS POSITION` without a position (Nav III p.284) | No annunciation (no symbols, which is right) |
| MAP-F4, F5, F6, F11 | NXi | Class range defaults of NXi Table 5-2: VOR 50, NDB and intersection 25, airports to 100 nm | The Classic's: VOR 150, NDB and intersection 15, airports 150 |
| MAP-F7, F8 | NXi | Ranges 250 ft to 1000 nm (NXi p.124) | 500 ft to 2000 nm |
| MAP-F9, F10 | Classic | The inset removes items two range levels below their Map Setup range (Nav III p.155) | NDBs and intersections still at 10 nm |
| MAP-F12, F13 | Both | Other maps follow the Navigation Map's orientation (Nav III p.141, NXi p.123) | The PFD inset stays NORTH UP |
| MAP-F14 | NXi | Three orientations: North, Track, Heading up (NXi pp.119, 122) | DTK UP offered too |

## AFCS and flight director (`contracts/afcs.mjs`, independent author)

| Id | Profiles | Source says | Display shows |
| --- | --- | --- | --- |
| SEM-A1 | Both | After loss of the navigation signal the lost mode flashes yellow (Nav III Fig 7-4: VOR; NXi Fig 7-3: GPS) | ROL flashes yellow |
| SEM-A2 | Classic | The VS reference with a direction arrow before the digits (Nav III Figs 7-2, 7-8) | A signed number (`-700FPM`), no arrow. The NXi draws the arrow. |
| SEM-A3 | Classic | The command bars do not override the aircraft symbol (Nav III p.443) | The bars are drawn over it; just below it they hide most of a wing. The NXi draws the symbol on top. |

## Withdrawn

- SEM-P1, SEM-P2 (Classic AIRSPEED FAIL and ALTITUDE FAIL legends missing): the legends are drawn, as yellow glyph outlines from the FG1000 art, which the extractor could not read as text. The contract now also accepts a column of at least twelve legible letter-sized yellow or red shapes over the X (`glyphLegend`): weaker than reading the words, and an extraction case checks that hiding them fails.

## Not findings

Readings the guides do not settle are not counted as findings. The contracts accept any of the forms the guides allow, and name the assumption:

- Which runway shows first, and the order of an airport's frequencies, are not given. The contract takes the runway and frequency the display shows first, and checks that the cursor and the loaded frequency follow it.
- When a list scrolls is not given. The contract accepts any window that holds the highlighted entry in nearest-first order.
- The selected altitude's color is given only while alerting (Nav III p.75), so only its value is checked.
- Which altitude hundred the leading digits show within one drum step of a rollover is a display convention, so either reading is accepted there.
