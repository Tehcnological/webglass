# G1000 buttonology parity

What every control does on every page, where it comes from, and where this package stands. The target is the original
G1000 in the Cessna Nav III (172S), in behavior and labels: full parity. NXi is a newer G1000 and is only a reference. No
Garmin art, screenshots, data or manual text is copied.

## Sources, in order of authority

1. **Garmin's manuals**: the G1000 Pilot's Guide for Cessna Nav III (190-00498-08 Rev. A, system software 0563.30) and
   the Nav III Line Maintenance Manual. Behavior read from them is noted as "Pilot's Guide".
2. **v13 trainer** (Cessna NAVIII Trainer v13.02), driven by hand. Noted as "trainer".
3. **NXi G1000** (Working Title, msfs-avionics-mirror): a newer software version, read for behavior only. Its license
   covers use inside MSFS, so none of its code is copied. Its softkey layouts differ from v13 (PFD Opt, Map/HSI, TFC Map)
   and are not followed.
4. **FG1000** (FlightGear, GPL): the code and art this package is ported from, and the fallback.

## Status

- **Done**: matches the trainer, or the trainer could not be checked and NXi or FG1000 is followed.
- **Partial**: works, with the gaps listed.
- **Missing**: the control does nothing, or the window or page does not exist.
- **No data**: needs data this package has no source for (weather, terrain, charts, XM, databases).

## Bezel controls, both units

| Control | Trainer / NXi behavior | Status |
| --- | --- | --- |
| NAV vol / push | Volume; push: ident audio | Done |
| NAV ⇄ | Swap NAV active and standby | Done |
| NAV dual knob / push | Tune standby; push: move the tuning box NAV1/NAV2 | Done |
| HDG / push | Heading bug; push: sync to heading. Both units drive the same bug | Done (shared through `onChange`; the host must pass it on) |
| ALT dual knob | Selected altitude, 1000 and 100 ft | Done |
| ALT push | Nothing on the 172S | Done (no-op) |
| COM vol / push | Volume; push: squelch off (audio only; the trainer shows nothing) | Done (no-op) |
| COM ⇄ / hold | Swap; hold 2 s: 121.5 in the active COM | Done (hold 2 s or Shift+click) |
| COM dual knob / push | Tune standby; push: COM1/COM2 box | Done |
| CRS/BARO / push | Course, baro; push: course to the station | Done |
| RANGE | Map range, PFD inset or MFD map | Done |
| Joystick push | Pilot's Guide and trainer: the map pointer and an info bar (lat/lon, bearing and distance from the aircraft, ground elevation; the name of an object under it); again removes it and recenters. RANGE while panning recenters on the pointer. NXi: the PFD inset pans too | Partial: MFD navigation map, the flight plan page's map and PFD inset, with the flashing pointer, ENT for waypoint info (MFD; airports, VORs, NDBs, intersections and user waypoints) and the 60 s idle recenter. Missing: elevation, airspace info (no terrain or airspace data) |
| Joystick 8 ways | Moves the pointer; at the map's edge the map scrolls | Done |
| DIRECT TO | Direct-to window; again closes on the PFD | Done |
| FPL | PFD: flight plan window toggles. MFD: FPL page, again goes back | Done |
| CLR / hold | Back out; hold (MFD only, Pilot's Guide): navigation map | Done (hold 2 s or Shift+click) |
| MENU | PAGE MENU for the page; PFD with no window: PFD SETUP MENU | Partial: see Page menus |
| PROC | Procedures window; again closes | Done |
| ENT | Accept | Done where a page uses it |
| FMS dual knob | Outer moves the cursor, inner changes the field or opens WPT entry; with no cursor the MFD outer/inner select page group/page | Done on the ported pages |
| FMS push (CRSR) | Cursor on and off | Done on the ported pages |
| Keyboard typing | Not on the real unit (NXi takes a keypad: letters, digits, BKSP, SPC). Wanted here for waypoint entry | Done: identifiers on both units (Enter is ENT, Escape CLR); not the scheduler's messages |
| Audio panel | GMA 1347 between the units: COM/NAV audio keys, MKR, intercom, and the red DISPLAY BACKUP (reversionary) button. The trainer has none; its Options menu toggles reversionary mode. FG1000's GMA1347 has all 21 keys with LEDs, both volume knobs and the red knob; its texture face is 128 x 512 px. FG1000 does not wire reversionary mode | Partial: no panel (audio only); a round red DISPLAY BACKUP button (`display-backup.ts`, in the demo between the units) that puts both units in reversionary mode |
| Autopilot keys (MFD bezel) | Trainer: GFC 700 keys in the MFD's left column (AP, FD, HDG, ALT, NAV, VNV, APR, BC, VS, FLC, UP, DN). FG1000's 2D bezel has none; its 3D GDU-1044B texture has their labels, and fgdata has the GFC700 logic | Done (`Afcs`, `afcsKeys`; keys drawn as copies of the bezel's FPL key) |
| Reversionary mode | Trainer and Pilot's Guide: the PFD with the engine strip down the left, OAT under TAS, the inset map lower right; softkeys ENGINE, INSET, PFD, OBS, CDI, DME, XPDR, IDENT, TMR/REF, NRST, ALERTS | Done (`reversionary`; the host shows a PFD in the MFD's place; `Glass.vue` takes it too) |

## PFD softkeys (trainer layout, followed)

| Menu | Keys | Status |
| --- | --- | --- |
| Root | INSET, PFD, OBS, CDI, DME, XPDR, IDENT, TMR/REF, NRST, ALERTS/ADVISORY | Done |
| INSET | OFF, DCLTR, WX LGND, TRAFFIC, TOPO, TERRAIN, PRECIP, METAR, BACK | Partial: weather, topo and terrain keys No data |
| PFD | SYN VIS, DFLTS, WIND, DME, BRG1, HSI FRMT, BRG2, ALT UNIT, STD BARO, BACK | Partial: SYN VIS No data; HSI FRMT (arc HSI) missing |
| XPDR | STBY, ON, ALT, VFR, CODE, IDENT, BACK; CODE: digits 0 to 7, BKSP | Done |
| OBS, SUSP | OBS; becomes SUSP, lit, while waypoint sequencing is suspended at the missed approach point or a hold (Pilot's Guide) | Done |
| Unusual attitude | Past +30°/-20° pitch or 65° bank (Pilot's Guide): the PFD declutters, its windows and inset go, and their keys dim | Done |

## PFD windows

| Window | Status |
| --- | --- |
| Flight plan (FPL) | Partial: shown and its PAGE MENU works (Invert, Delete, Remove Departure, Remove Arrival, Remove Approach, Closest Point of FPL, Parallel Track, Hold At Present Position); no cursor editing on the PFD, so no ATK offset or Hold At Waypoint there |
| PROC (PROCEDURES, SELECT APPROACH and so on) | Done (the MFD's flow, in the NRST window's place) |
| DIRECT TO | Done (no VNV fields) |
| NRST | Done |
| TMR/REF (REFERENCES) | Done |
| ALERTS | Done |
| DME, DME TUNING | Done (no HOLD) |
| PFD SETUP MENU | Partial: shown, brightness not ported |
| Wind, bearing pointers, inset map | Done |

## MFD pages

| Group | Page | Status |
| --- | --- | --- |
| MAP | Navigation map | Partial: Map Setup's Map, Airways and Profile groups only |
| MAP | Traffic map | Done (shows what the host passes) |
| MAP | Stormscope, weather data link, TAWS | No data |
| WPT | Airport information | Partial: info, DEPARTURE INFORMATION (DP), ARRIVAL INFORMATION (STAR) and APPROACH INFORMATION (APR) done, DP and STAR grey where the airport has none; weather (WX) grey with no data; INFO-2 directory missing |
| WPT | Intersection, NDB, VOR information | Done |
| WPT | User waypoint information | Partial: identifier (FMS knob or keyboard; ENT on a new name creates one at the aircraft), the user waypoint list, position (degrees and minutes on the small knob, applied at once rather than on ENT), reference (nearest VOR radial and airport bearing, display only), map. Missing: editing the comment (shows `name`), reference waypoint (RAD/RAD, RAD/DIS) entry, temporary waypoints. Our own layout: FG1000 has no such page |
| AUX | Utility | Partial: timers, trip statistics and scheduler done (times stepped, not typed); flight data logger missing |
| AUX | Trip planning | Partial: AUTO and MANUAL, flight plan mode; WPTS mode and ESA missing |
| AUX | GPS status, system status | Partial: aircraft position and LRUs; no satellite, RAIM, SBAS, version or database data |
| AUX | XM | No data |
| AUX | System setup | Partial: time format and offset, MFD data bar fields, page navigation, nearest airport criteria done; display units, alerts, GPS CDI, COM spacing shown grey |
| FPL | Active flight plan | Partial: insert, delete, activate leg, PAGE MENU; no VNV, no airways, no stored plans |
| FPL | Flight plan catalog, stored plans | Missing |
| LST | Checklists | Done |
| NRST | Airports | Done |
| NRST | Intersections, NDB, VOR | Done (VOR and FREQ keys on NEAREST VOR) |
| NRST | Frequencies | Done |
| NRST | User waypoints, airspaces | User waypoints Done (up to 25 within 200 nm, bearing and distance, position; ENT opens the WPT page, DIRECT TO takes the selected one; our own layout). Airspaces: No data |

## MFD softkeys

| Menu | Trainer keys | Status |
| --- | --- | --- |
| Root | ENGINE, MAP, DCLTR, SHW CHRT, CHKLIST | Done (SHW CHRT No data) |
| MAP | TRAFFIC, PROFILE, TOPO, TERRAIN, AIRWAYS, PRECIP, METAR, LEGEND, BACK | Partial: PROFILE (no terrain) and AIRWAYS (host data) done; the rest No data |
| ENGINE, LEAN, SYSTEM | CYL SLCT, ASSIST, RST FUEL, GAL REM (+/- 1, 10 GAL) | Done (our own art, FG1000 has none; MFD and reversionary PFD): LEAN with EGT and CHT bars per cylinder (`engine.cylinders`), CYL SLCT, ASSIST (first cylinder to peak, ΔPEAK, fuel flow at peak); SYSTEM with oil, fuel calculator (GAL USED, GAL REM, RST FUEL, -10/-1/+1/+10 GAL). Assumed: peak at a 10 F drop, bar scales, GAL REM key slots; no battery amps or time remaining |
| Nearest airports | APT, RNWY, FREQ, APR, LD APR | Done |
| Procedures page | DP, STAR, APR, GO BACK | Done on the PROC loading pages (slots assumed: DP, STAR, APR as the airport page's, GO BACK eleventh) |

## Page menus (MENU)

Options per page from the Pilot's Guide (trainer lists where read). "No data" means the option needs weather, traffic,
terrain, charts, Iridium or a database WebGlass does not carry.

| Page | Options | Status |
| --- | --- | --- |
| Navigation map | Map Setup (orientation, auto zoom, track vector, wind vector, nav range ring, fuel range, field of view, topo, airways, land, aviation, traffic, weather groups), Declutter, Measure Bearing/Distance, Show/Hide Profile View, Show Chart | Partial: Map Setup (Map group: orientation, track vector; Airways group; Profile group grey), Declutter, Measure Bearing/Distance (no elevation), Show/Hide Profile View |
| Active flight plan | Activate Leg, Load Waypoint, Store Flight Plan, Invert Flight Plan, Delete Flight Plan, Create ATK Offset Waypoint, Parallel Track, Closest Point of FPL, Collapse/Expand Airways, Hold At Wpt, Hold At Present Position, Remove Departure/Arrival/Approach, Enable/Cancel VNV, VNV Direct-To, Select VNV Profile Window | Partial: Invert (drops departure, arrival and approach), Delete, Remove Departure/Arrival/Approach, Closest Point of FPL, Parallel Track (no overlap cancel, no VNV), Create ATK Offset Waypoint (10 nm / 1 nm knob steps), Hold At Wpt (MFD only; Remove Hold on a hold), Hold At Present Position (no EFC time) |
| Flight plan catalog | Create New, Activate, Invert & Activate, Copy, Edit, Delete, Delete All | Missing (no stored plans) |
| Direct-to window | Cancel Direct-To NAV, Clear Vertical Constraints | Partial: Cancel Direct-To NAV (no VNV) |
| Airport information | View Destination Airport, Show Directory/Departure/Arrival/Approach/Weather Page, View NOTAMs, Chart Mode On | Partial: View Destination Airport (the flight plan's last airport), Show Departure, Arrival and Approach Page (Departure and Arrival grey where the airport has none, as their softkeys); Directory and Weather grey as their softkeys; NOTAMs and Chart Mode No data |
| Departure and arrival loading (PROC) | Load Departure, Load Arrival | Done through PROC: PROC - DEPARTURE LOADING and PROC - ARRIVAL LOADING pages with map preview |
| Approach loading (PROC) | Load Approach, Load & Activate Approach | Done through PROC: PROC - APPROACH LOADING page with map preview and BARO minimums |
| User waypoint information | Create New User Waypoint, Delete User Waypoint, Rename User Waypoint, Delete All User Waypoints, Waypoint Setup (temporary or normal), Use Present Position | Partial: all but Waypoint Setup (grey: no temporary waypoints). Deleting a waypoint in the flight plan removes it from the plan too |
| Nearest airports | Select Airport/Runway/Frequency/Approach Window, Load Approach | Done |
| Nearest VOR | Select VOR Window, Select Frequency Window | Done |
| Nearest airspaces | Select Alerts Window | Missing / No data |
| Trip planning | Flight Plan Mode, Waypoints Mode, Auto Mode, Manual Mode | Partial: Flight Plan, Auto and Manual Mode (and their softkeys); Waypoints Mode grey (WPTS not ported) |
| Utility | Reset Flight Timer, Reset Departure Time, Reset Trip ODOM/AVG GS, Reset Odometer, Reset Maximum Speed, Reset All | Done |
| AUX GPS status | Set WPT to Present Position (RAIM prediction) | Partial: adds a PPOS user waypoint to `points` and shows it in RAIM PREDICTION's waypoint field; the prediction itself grey (no satellites) |
| Weather (XM, FIS-B, Connext), traffic, TAWS, terrain, Stormscope, Iridium phone and text | Product groups, legends, operate/standby/test, inhibit, show flight IDs, call and message actions | No data |

## Dialogs and flows

| Flow | Status |
| --- | --- |
| Waypoint entry (FMS inner knob spells the identifier, with the matching name) | Done on the MFD |
| Direct-to, including from a page's cursor or the pan pointer | Done |
| PROC: activate vector-to-final, approach, missed; NOT APPROVED FOR GPS | Done on the MFD |
| PROC: select arrival, select departure | Done on both units (procedure, runway and transition, LOAD?; no header rows in the flight plan list) |
| Hold at waypoint / present position | Partial: PAGE MENU windows (inbound course, turns, time or distance legs, LOAD?), a hold leg in the plan with a racetrack on the map, Remove Hold, `sequenceLeg` keeps a hold active; Hold At Waypoint MFD only (no PFD cursor); an active hold suspends sequencing and SUSP resumes on the leg after it; no EFC time, no entry procedures; procedure holding legs (CIFP HF, HM, HA) are not holds yet, as the navdata has no hold course, turn or leg length |
| Airways (load, collapse, expand) | Missing (airway data is there since `buildNasr` airways; the flight plan cannot load them yet) |
| Duplicate waypoint picker | Missing |
| Approach suspend (SUSP) and missed approach sequencing | Done (`susp`; the host sequences the plan and must hold at the MAP while `susp` is set) |
| VNAV | Missing |

## From the Line Maintenance Manual

| Behavior | Status |
| --- | --- |
| DISPLAY BACKUP: one push puts both displays in reversionary mode (flight instruments and engine strip on each); a second push returns them | Done in the demo (the host shows a second PFD in the MFD's place) |
| A display that loses power sends the other into reversionary mode on its own; the failed side's COM/NAV fields flag invalid | Done (`displayModes`; the demo's fail PFD and fail MFD) |
| A failed sensor or unit red-X's its fields: attitude (AHRS), heading (AHRS or magnetometer), air data (ADC), COM/NAV 1 or 2 (GIA), transponder, engine data, OAT | Partial: `failed` flags attitude, airspeed, altitude, vertical speed, heading and COM/NAV 1 and 2 on the PFD; not transponder, engine or OAT (FG1000 has no art for them) |
| Start-up: attitude, airspeed and altitude invalid for the first 40 to 60 s of PFD power-up while the AHRS aligns | Done (`startup: AHRS_ALIGN_S`, 20 s; off by default, as in flight: attitude and heading red X'd with AHRS ALIGN: Keep Wings Level in our own box and no horizon; air data for the first 5 s, an assumption; `aligning` for the host's autopilot) |
| GFC 700: AFCS and PFT annunciations above the airspeed tape; the autopilot cannot engage until the preflight test passes | Partial: PFT after the AHRS aligns (`pft`, default 5 s, assumed; `onPreflightPass` once for the host's tone; keys ignored until then), ROLL, PTCH and SYS from the host's `faults`, a failed PFT in red, all in our own box (FG1000 has none). MAXSPD is done. PTRM and mistrim (ELE, AIL) not ported: no servo or trim model |
| AUX SYSTEM STATUS: unit health and software versions on the MFD | Partial: every LRU in; no versions |
| System message advisories: about 150 messages in the Pilot's Guide appendix | Host data: WebGlass shows what the host posts |

## Not checked on the trainer yet

Each needs a pass on the trainer before it is built: the page menus above against the trainer's lists, the WPT
airport sub-pages, the AUX pages, the SUSP key (built from the Pilot's Guide) and hold entry. Read the Pilot's Guide first.

Not checked on a real tablet yet (built in a desktop browser): `Cockpit.vue`'s single layout on an iPad, taps, long
presses, the knob arrows' touch hotspots, knob slides and popouts (timing), the joystick's pan arrows, and redraw cost with the autopilot flying.

## Phases

1. **Controls that did nothing:** joystick pan mode, COM squelch, PFD DIRECT TO and PROC, long presses. Done.
2. **Page menus:** read each page's options off the trainer, then wire the ones this package can carry out. Partial:
   navigation map, flight plan, direct-to, nearest airports, utility, user waypoint information; the rest above are missing.
3. **Missing pages and softkeys:** nearest airport RNWY/FREQ/APR/LD APR, MAP PROFILE and AIRWAYS, Map Setup's Airways
   and Profile groups, the AUX pages (system setup, utility and its scheduler, trip planning, GPS status, system
   status), the user waypoint pages. Done. Left: WPT airport INFO-2, the flight plan catalog.
4. **Flows:** holds (partial: no EFC time or entries, no procedure holding legs), duplicate waypoints, airways in the flight plan. SUSP and missed approach
   sequencing, departures and arrivals are done.
5. **Later, by request:** the audio panel. Keyboard typing, display failures and the autopilot are done.
