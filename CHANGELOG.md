# Changelog

Notable changes. The package is installed from GitHub, so a version here is the `version` in `package.json`, not an npm release.

## Unreleased

- The `?faa` demo's data is rebuilt with OpenFlightNav 0.2.1. Phoenix runway 26 and Prescott runway 30 departures give the end of the pavement as the origin of their first leg. It was the opposite landing threshold, short of the end where that one is displaced. Nothing drawn changes.

## 0.3.0 (2026-12-29)

Simulation and training only, not for navigation or flight use. Install it as `github:Tehcnological/webglass#v0.3.0`.

**Upgrading from 0.2.0:**

- A host that wants the power-up alignment passes `startup: AHRS_ALIGN_S`. The displays no longer show it by default.
- Regenerate a `cifp.json` built with 0.2.0 to gain the legs `parseCifp` used to drop.

Known limitations:

- **Curved legs are drawn, not flown.** DTK and distance point straight at the next fix, so they do not match the arc on the map.
- **Legs with no published track** (headings, vectors, climbs to an altitude) have no path of their own. The map joins the fixes on either side with a plain solid line.
- **Fidelity backlog.** The 82 unresolved and 10 disputed findings of 0.2.0 stand, with the same wrong values listed there. The NXi engine strip is unchanged. The full list is in `verification/findings/RECONCILIATION.md`.
- **Mutation testing is deferred, not passed.** The last complete measurement is still Round 2: 48.14% overall and 48.52% critical, against objectives of 90% and 95%.
- **Integrity check:** it runs on the owner's approval comment and on every push to main, but fails to start by itself on a pull request. The cause is not known.
- **Dev dependency advisories:** Dependabot reports moderate advisories in development tooling only. The package has no runtime dependencies.
- **Not ported:** see README.

Changes:

- **The displays start already aligned.** `startup` defaults to 0: AHRS ALIGN shows only when a host asks for a power-up (`startup: AHRS_ALIGN_S`). It defaulted to 45 seconds, which put a red X on an aircraft in flight. `AHRS_ALIGN_S` is 20 seconds, not 45. `Cockpit.vue` and `KitDemo.vue` follow. The demo starts in flight and has a Power up from cold button.
- **OpenFlightNav Schema v2 procedures.** `importOpenFlightNavProcedures` (`webglass/navdata`) turns an OpenFlightNav bundle into `Procedure`s. The maps on both skins draw its RF and AF legs along their published arcs, and its distance-coded holds, on the flight plan and in PROC and WPT previews. They were straight lines. Guidance is unchanged: DTK and distance are straight to the fix. Checked against `parseCifp` on the whole of cycle 2613: 14,262 procedures, every fix, position, path type, altitude, window and role the same.
- A leg that names a fix it does not go to is no longer a waypoint. In the OpenFlightNav import a heading leg to vectors (VM, 566 of them in the cycle) put the airport into the plan. In both imports a course flown from a navaid (FA, FM) after an open leg put the navaid there: KSHD SNDOA3 off runway 05 went to MOL, away from its track. An approach the FAA publishes with no final legs is not listed.
- `parseCifp` keeps legs to a DME or TACAN that has no VOR (and the one course to an airport's reference point, at PHKO). It dropped them: at 3F6 the RNAV (GPS) RWY 36 lost its GTH transition. A `cifp.json` needs regenerating to gain them.
- Classic PFD: the failed heading flag covers the heading box, with its text centered. It sat about 17 units low and ran out of its left side.
- Classic MFD: a hold's distance reads `7.0nm`, as its other rows do. It read `7.0NM`.
- NXi flight plan: a hold with a distance that is not a finite number reads `LEFT` or `RIGHT`. It read `LEFTNM`.
- Engine hours below zero are dashed. They read `00-0.3`.
- The demo shows real FAA procedures with `?faa`.
- 121 tests from mutation round 1 (#70) and an independent check of the CIFP altitude windows against FAA records and charts (#77). Track B research C to F (#80) and the C172S marking sources (#79) are in `docs/research/` and `verification/specs/`.

## 0.2.0 (2026-12-17)

Intermediate release before a development pause. Simulation and training only, not for navigation or flight use. It collects the verification work of December 2026 and the display fixes it led to: the entries below, from the rename to WebGlass onward. Install it as `github:Tehcnological/webglass#v0.2.0`. The package name is `webglass`, so imports move from `glass-cockpit-web/...` to `webglass/...`.

Known limitations:

- **Fidelity backlog.** 82 findings from the semantic oracles are unresolved (one a duplicate), all display fidelity against the Pilot's Guides. None of them crashes or throws. Ten more are disputed, awaiting a decision on references. These show a wrong value:
  - The Classic map spans twice its range from top to bottom (MAP-F1).
  - The Classic RPM needle sweeps past its arc: about 70 rpm high at 0, and over 200 high near the top (SEM-E1).
  - On the NXi, `egt` maps to 1100 to 1600 °F on a dial labeled 1100 to 1700 (SEM-E11).
  - Trip Planning gives a later leg's statistics for that leg alone, not from the present position along the plan, and shows a flown leg's instead of dashing them (SEM-AUX-F1, F2).
  - The Classic Utility page has no page menu to reset its timers (SEM-AUX-F24).
  - Map defaults and range lists differ from the guides: for example NXi VORs show to 150 nm (default 50), the NXi's largest range is 2000 nm (1000), and Classic inset items are not removed two range levels early (MAP-F4 to F11, F14).
  - The full list is in `verification/findings/RECONCILIATION.md`.
- **NXi engine strip.** Colours and markings stay as they are, by owner decision, until the conflicting references are reconciled (SEM-E8 to E10, E20 to E22, disputed).
- **Three minor items from the release review:**
  - A hold whose distance is not a finite number reads "LEFTNM" on the NXi flight plan.
  - The Classic MFD shows a hold's distance as "7.0NM" where its other rows read "nm".
  - Negative `engineHours` pads as "00-0.3".
- **Mutation testing is deferred, not passed.** The last complete measurement (Round 2) is 48.14% overall and 48.52% critical, against objectives of 90% and 95%. The Round 3 campaign stopped partway through, with its results kept. See `RESUMING.md`.
- **Integrity gate:** the `verification/integrity` workflow cannot start on pull requests until the repository's Actions policy allows `pull_request_target`.
- **Dev dependency advisories:** Dependabot reports moderate advisories in development tooling only (glob, minimatch, qs, via Stryker and Playwright). The package has no runtime dependencies.
- **Not ported:** see README.

- From the semantic oracles' findings (`verification/findings/LEDGER.md`):
  - Classic MFD bearings (NRST, WPT and nearest lists) read in three digits, 360 for north (Nav III Figures 5-37, 5-40, 5-44). They read 25° for 025° and 0° for north.
  - TMR/REF speed reference flags: the small FMS knob turns a flag ON clockwise and OFF counterclockwise (Nav III p.51). Every click toggled it before.
  - WPT VOR information spells the class out: LOW ALTITUDE, HIGH ALTITUDE, TERMINAL (Nav III p.178; the NXi in its mixed case, Figure 5-35). It showed the code (L).
  - WPT NDB frequencies show one decimal (Nav III Figure 5-41: 521.0).
  - Distances of 100 nm and more read in whole miles on the flight plan pages (both profiles) and trip planning, and on the Classic MFD's other distance fields (Nav III p.251, Figures 5-86, 5-88). They kept a tenth (204.6).
  - Invalid inputs (`verification/specs/INPUT-VALIDITY.md`): a position, ground speed, altitude or track that is not a finite number is dashed on GPS Status and in the data bar (`___kts`, `_ __°__.__'`), a non-finite `dtk` or `ete` dashes DTK, TKE, ETE and ETA, and the maps draw no symbols without a valid position. They printed `NaN` and the browser logged SVG attribute errors.
  - Classic Nearest Intersections says NONE WITHIN 200NM when none is in range (Nav III p.175). It showed nothing.
  - Trip Planning ETE of an hour or more prints as the figures do: HH:MM on the Classic (Nav III Figure 5-104, 04:17), H+MM on the NXi (NXi Figure 5-82, 4+59). It printed 1:43 on both.
  - NXi Trip Planning prints gallons as GAL, GAL/HR and NM/GAL (NXi Figure 5-82). It printed GL.
  - Classic Trip Planning dashes an endurance of 100 hours or more. It cut it short (285:4 for 285:40).
  - Classic Utility departure time in hours and minutes (Nav III Figure 1-31). It showed seconds.
  - NXi airport information names gravel, dirt, water and soft runways as their own surface types (NXi p.147). Gravel and dirt read TURF SURFACE and water showed nothing.
  - The user waypoint list shows each waypoint's comment (Nav III Figure 5-45, NXi Figure 5-39). It showed the distance.
  - Classic user waypoint page titles its reference box REFERENCE WAYPOINTS (Nav III Figure 5-45). It read REFERENCE.
  - Flight plan: the active waypoint's DIS is the distance from the aircraft on the Classic MFD page and on both PFD windows (Nav III Figures 5-56, 5-86), as the NXi MFD already showed; it was the leg's length. The PFD window reads whole miles from 100 nm.
  - Maps annunciate track up as TRK UP (Nav III p.140, NXi p.119). The `orientation` value stays `"TRACK UP"`.
  - NXi flight plan distances carry NM, as altitudes carry FT (NXi Figures 5-47, 5-66). The page showed bare numbers with (NM) under the heading.
  - Flight plan: a hold defined by distance shows that distance in DIS (NXi Figure 5-70: HOLD 297° 7.0NM), on the MFD pages and PFD windows. It showed the turn direction; a timed hold still does.
  - Flight plan: the Classic MFD page dashes DTK and DIS for the From waypoint and earlier (___° ____NM, Nav III Figures 5-56, 5-86).
  - Engine strip (both profiles): a value that is not a finite number dashes its readout and draws no pointer, needle or fuel column (input validity policy). It printed Infinity or NaN, parked the pointer at a scale end, and on the NXi wrote NaN into SVG attributes. An invalid fuel flow burns nothing in the fuel calculator.
  - LEAN: the selected cylinder is the hottest until CYL SLCT picks one, and again after ASSIST (Nav III pp.88-89, NXi p.85). It started on cylinder 1. Classic LEAN EGT and CHT readouts are white (Nav III Figure 3-8); they were cyan.
  - Engine strip: oil pressure to a tenth (Nav III Figure 3-10, NXi Figure 3-3: 72.6); Classic ENG HRS with four digits before the point (0000.3).
  - Flight plan: after a Direct-To to a plan waypoint, its DTK is the course from where the Direct-To started (Nav III pp.190, 192; NXi p.175), on the MFD pages and PFD windows. It kept the plan leg's course.
- CIFP "between" (B) altitude windows keep their upper altitude: a `CifpLeg` gains an optional seventh element, `ceiling`, and `ProcLeg` and flight plan `MapPoint`s an optional `ceiling`, while `alt` keeps the floor as at or above ("13000+"). Checked against the FAA's BRUSR ONE arrival (cycle 2612) and its chart. Records built before this load as before. The flight plan still shows the floor only: neither guide shows how a window is drawn (Nav III Figure 5-93, NXi Figure 5-70 show at, at or above and at or below).
- Map declutter follows Garmin's itemized tables (Nav III Table 5-3, NXi Table 5-4) on both profiles, by owner decision, where FG1000's ConfigStore was followed before. Airports go at level 1 (was 3), and user waypoints at level 2 (were never removed). NAVAIDs and intersections that define an airway never declutter (they went at level 2). Airspace declutters by class per profile. `AIRSPACE_DECLUTTER` is exported from the map module. The guides' softkey prose contradicts their tables; this is recorded in `verification/specs/MAP-DECLUTTER.md`.
- Classic PFD, from candidate defects found while closing verification gaps (`verification/defects/GAPS.md`, C1 to C3):
  - METERS draws the selected altitude in meters in its box and the indicated altitude in meters above the altitude readout (Nav III p.53, Fig. 2-8). The box was empty, because the art's element is a `rect`.
  - After STD BARO the barometric box reads STD BARO (Nav III p.54), until the BARO knob dials a setting.
  - The marker beacon box is blue (cyan) for the outer marker, yellow for the middle and white for the inner (Nav III p.74). It was white for all three.
- Attitude and VSI, from findings of the independent oracle (`verification/oracles/attitude-vsi/FINDINGS.md`):
  - VSI digits appear when the rate is greater than 100 fpm, not from 100 (Nav III p.55, NXi p.51; owner decision 2026-12-15). Exactly 100 fpm shows nothing; 101 to 124 fpm reads 100.
  - NXi: the VSI failure X is red, as the Cessna NXi guide (190-02177-00 Table 1-1) shows. It was amber.
  - NXi: the pitch ladder follows NXi p.48. Labels stop at 90 (100 and 110 appeared near ±90); 5° marks run only from 25° below to 45° above, and 2.5° marks only between ±20°.
  - Classic: the slip/skid bar goes with an attitude failure (IFH 7-56, Nav III Fig. 1-13), as on the NXi.
  - Both: some sky and some ground stay in view at any pitch (IFH 7-55). Past 47° up and 27° down the sky, ground and horizon line stop while the pitch scale keeps moving, so the ladder still reads the true pitch. Before, ±90° filled the view with one color.
  - Classic: in VS mode the reference (nearest 100 fpm) shows in a box above the VSI with a cyan bug on its scale (Nav III p.448), as the NXi draws them. It was listed as not ported.
  - Both: unusual-attitude declutter clears only below 25° up, above 15° down and below 60° bank (IFH 7-56); it was undone as soon as the entry limits were no longer exceeded. `unusualAttitude` takes an optional third argument, `was`.
- Classic PFD and MFD: a `set()` that changes nothing now writes nothing to the DOM (was 23 attribute and style writes per call on the PFD, 11 on the MFD). Attributes and inline styles are written only when their value differs, read from the live DOM, never a cache. Two writers that fought on every draw (the VDI shown then hidden, and the AFCS alert text) now write once. No visible change.

- Verification: a fail-closed test runner, an integrity check that measures each pull request against its base revision with the base's own tool and policy (removed tests, fewer or changed assertions, skips, weakened thresholds, protected files), the browser checks in CI under Playwright (Chromium per PR, Firefox and WebKit nightly), and a deterministic benchmark with a structural gate on DOM mutations while the state is unchanged. CI actions are pinned to commit SHAs, and a `ci` job aggregates the others. See `verification/README.md` and `verification/BASELINE.md`. No library code changed.
- Fixed: `buildNasr` gave no class to VORs with a one-letter NASR service volume code (`T`, `L`, `H`). Only `VL` and `VH` were read, so most VORs near KEWR (57 of 74 in cycle 2026-11-26) showed a blank class on the VOR information page. All five codes now map to TERMINAL, LOW ALT or HIGH ALT.
- Renamed to WebGlass (by skycake). The repository is now `Tehcnological/webglass`, and GitHub redirects the old `glass-cockpit-web` URLs, so existing pins keep installing. The package name is now `webglass`, so imports change from `glass-cockpit-web/...` to `webglass/...` when a site moves its pin past this commit. Class names (`GlassPfd`, `GlassMfd`, `NxiPfd`, `NxiMfd`), exports and behavior are unchanged. Earlier entries keep the old name.

- The CSS classes and data attributes the displays add are prefixed `webglass-` instead of `gcw-` (`webglass-display`, `webglass-screen`, `webglass-flash`, `webglass-arrow`, `data-webglass-slide`, `data-webglass-pop`). A host stylesheet that targets the old names needs the new ones.

- NXi softkeys now follow the 172's guide (Cessna Nav III NXi Pilot's Guide 190-02177-00, Figure 1-9, Tables 1-3 and 1-4). PFD: the first key is blank (was CAS), DME (was ADF/DME) and Tmr/Ref (was TMR/REF); Map/HSI has Topo, Rel Ter and Lightning (was Terrain, WX LGND, DL LTNG); Layout has TFC Map and Wx LGND (Inset Trfc, HSI Trfc and HSI Track removed); PFD Opt holds Wind and ALT Units (More Opts removed); SVT is Pathways, Terrain, HDG LBL and APT Sign on `ui.synvis` (the Auto/Flight/Off modes, SVT Opts and INSTR removed). MFD: Map Opt is Traffic, Inset, TER, AWY, STRMSCP, NEXRAD, XM LTNG, METAR, Legend (Up removed: set orientation on MAP SETUP), and the Engine level no longer adds Tabs, DEC Fuel and INC Fuel (fuel is set from System and GAL REM, CYL SLCT in capitals).

- NXi COM box (MFD and PFD, through `comBar`): the standby frequency outside the tuning box is gray, the one inside it white, as the NXi Pilot's Guide's Figure 4-3 shows (PDF 118). Both were white. The Classic profile is unchanged.

- MFD flight plan page, both profiles: the large FMS knob stops on each procedure's header row, and CLR there asks "Remove <procedure name> from flight plan?" (OK or CANCEL) and removes the whole departure, arrival or approach, as the Pilot's Guides describe. The Classic page now draws those header rows (white, in FG1000's Header column). On a header, Activate Leg, Hold At Waypoint and Create ATK Offset Waypoint are dim. CLR on a waypoint row still removes only that waypoint.

- The NXi PFD replaces only the screen layers a change touches (`pfdLayers`), as the NXi MFD does. An airspeed-only update now rebuilds the airspeed tape, not the whole screen, and a flashing label keeps its phase through unrelated updates.

- A failed heading now removes the deviation bar and TO/FROM on both PFDs, leaving the course pointer straight up over the dots, as IFH Figures 7-73 and 7-74 show. Both drew the deviation on the upright pointer.

- The NXi PFD now blanks failed air data, attitude and heading cues the Classic PFD already blanked: TAS, the speed reference, MAXSPD and the VSI bugs on an air data failure; a level roll scale and no declutter on an attitude failure; an unturned rose, course pointer and HSI map on a heading failure. The CDI hides with invalid deviation or a failed receiver. Bearings follow the guide (none on an ILS frequency, NO DATA without a station). Vertical deviation distinguishes magenta GP, green GS, NO GS and NO GP. The airspeed pointer turns red at VNE, the trend vector stays on the tape, and XTK shows past two dots.

- The NXi PFD's Flight Plan window has its cursor and Waypoint Information window (`NXI.fplCursor`, `ENTRY`), per the NXi Pilot's Guide.

- NXi PFD alerts: the Message label flashes, text wraps to the window's width, `onAlertsClosed` is reported, and questions read OK or Cancel.

- NXi MFD softkey sublevels (Map Opt, Inset, View, ALT Mode) go back a level after 45 s without input, as the NXi PFD's do.

- The NXi MFD replaces only the screen layers a change touches (`mfdLayers`). A speed-only update now rebuilds the data bar, not the whole screen of about 1,080 elements.

- The NXi MFD and PFD show the `comMic` transceiver's active COM frequency in green (`comBar` takes an optional `mic`).

- The NXi MFD message window shows every line of a message, and a single OK when there is no choice (the full-plan warning dropped its last line and offered Cancel).

- The NXi map no longer throws legs, symbols and airspace to the far side of the screen near the date line.

- The NXi map draws an off-route Direct To's magenta course and its present-position hold, and highlights its target. Before, the map showed no active leg.

- The NXi map's legs and magenta waypoint follow the facility navigation targets when identifiers repeat or NASR and CIFP positions differ by one digit. A plan entry missing from the map's points no longer shifts the active leg.

- NXi PFD in reversionary mode: Back from Lean or System returns to Engine, and from GAL REM to System (it went to the top level).

- The NXi PFD's Alerts key reads Message (was Advisory) for an unread message and stays lit while messages remain after acknowledgement, per the NXi Pilot's Guide.

- NXi enforces its 100-waypoint flight plan limit on the PFD and MFD (`NXI.maxWaypoints`, `NXI_MFD.maxWaypoints`); it had none.

- Classic maps preserve symbol and label nodes during movement, measure labels together when they change, and skip redraws of unchanged layers.

- A Classic map leg to a repeated facility identifier now ends at the position used for guidance. Only the correct waypoint gets the active color. The same fix can differ by one last digit in NASR and CIFP positions without breaking sequencing. Direct-To and waypoint entry retain a selected facility's position.

- Classic enforces the 99-waypoint limit on both displays. A rejected procedure leaves the plan, active leg and minimums intact.

- The Classic PFD can create, append to and edit a flight plan with the FMS knobs or keyboard. The new ENTRY window shares the MFD's identifier editor and lists. Long popup labels fit the available width.

- FPL waypoint entry uses the selected plan fix's coordinates even if the database has another fix with that identifier.

- ACTIVATE MISSED APPROACH stays disabled after the first missed leg, including at a hold. Approach and vector activation clear Parallel Track. Equal copies of a plan or procedure retain their confirmation.

- Emptying and rebuilding the plan during a diversion preserves the off-route target. A new present-position hold no longer separates an active hold from its fix.

- The demo has optional AFCS sound, MET ARM, and CWS with keyboard, cancellation and focus handling. The `afcs-audio` subpath exports a Web Audio player for hosts.

- GFC 700 disconnects now expose a timed `tone` and require AP DISC or MET to acknowledge an automatic disconnect. Preflight tests default to 10 seconds, notify failures and require `cycleServos()` after a failed test. `press` accepts an optional event timestamp.

- Classic PFD flight plan selection now drives DIRECT TO, removal, Activate Leg, Hold At Waypoint and ATK offsets. Profiles can enable the cursor with `fplCursor` and read `fplView().sel`.

- Classic active COM colour follows `comMic` independently of tuning. A two-second transfer preserves the prior active frequency. Classic MFD radio failures now display the artwork's red crosses.

- Removing a departure, arrival or approach on the Classic flight plan now requires confirmation. An old confirmation cannot remove a different procedure with the same name.

- The Classic PFD flashes ADVISORY, indicates posted messages after acknowledgement and scrolls long message lists with the large FMS knob.

- TMR/REF resets a stopped countdown and counts up from the actual expiry. ALERTS awaits acknowledgement of new messages even while open. Classic PFD hosts can use `onAlertsClosed` to retire acknowledged scheduler reminders.

- The last IDENT press on either PFD controls the shared 18-second interval, even if the backup is removed. Vue restores automatic GPS track immediately after a CRS turn.

- Vue shares the selected CDI, radio settings, transponder and flight plan across DISPLAY BACKUP. Both displays and KitDemo's autopilot follow the same course, including Direct-To and OBS.

- Loading an arrival no longer targets its last fix in an empty plan or clears an off-route diversion. Loading a departure preserves a hold at its airport.

- Pending flight plan edits and Direct-To follow the chosen row through edits on the other display. Ambiguous repeated fixes no longer redirect an open action.

- An off-route present-position hold no longer sends the pilot back to the departure airport on resume. It retains the diversion and leaves the stored route intact.

- CLR and ENT can no longer remove a loaded approach's FAF or MAP individually and bypass SUSP.

- The demo keeps GPS selection through redraws and shares the active leg, backup settings and radio tuning with the appropriate units. A failed or covered display releases keyboard focus.

- Added `legReadout` in `glass-cockpit-web/navigation` for consistent active-leg, bearing, desired track and time displays across route changes.

- The transponder ignores IDENT in standby and off. IDNT lasts 18 seconds from the last press, ends on standby and uses a single timer. XPDR menus return to the top after 45 seconds of softkey inactivity.

- Classic trends and bugs follow the tape graduations. The IAS pointer warns on a predicted VNE crossing and turns red at VNE. Negative altitudes keep scrolling below -1000 ft. VSI half-steps round symmetrically.

- Classic HSI separates lost heading, lost signal and receiver failure. Invalid data cannot drive a bearing pointer or be copied into the heading bug or course. Switching CDI off removes GPS flags and cross-track text.

- Classic flags now suppress moving air data, speed and altitude bugs, trend vectors and invalid flight director bars underneath. Invalid numeric inputs flag their respective instruments.

- Both PFDs in the demo and Vue cockpit share ADC and AHRS startup. Switching to backup during alignment keeps the same instruments flagged on both screens.

- Classic PFD vertical guidance uses the selected source, correct diamond colors and two-dot full scale. It distinguishes a localizer without a glideslope from a lost GPS glidepath past the FAF.

- AFCS approach guidance follows the selected lateral mode and station. Mode changes clear stale flashes. GPS APR and glidepath capture check the supplied plan, sequencing, approach type and CDI deviation.

- NAV station selection and bearing pointers use the same great-circle geometry as NRST. The classic map, panning, track vectors and local route calculations follow the short way across 180° longitude.

- Direct-To preserves a loaded plan during a diversion. Hosts can read the new `activeWaypoint(state)` helper or `directFrom.offRoute` when `activeLeg` is -1. Both units preview the identifier being entered, reject unknown fixes and keep a selected flight plan occurrence. Cancelling with missing database entries keeps the plan. The classic map preserves gaps in incomplete routes and resolves airports supplied separately.

- Bezel presses survive another pointer lifting. Losing focus or cancelling a gesture releases held controls. Enter and Escape auto-repeat cannot confirm the next dialog. Wheel detents and acceleration stay with one direction and knob. Display teardown stops input even during a repeat callback.

- AFCS disconnects and accepts AP DISC after a preflight test failure. Invalid attitude releases CWS. Failed air data no longer cycles PIT and ALTS, captures paths or drives overspeed commands. A lost heading or coupled receiver drops dependent lateral guidance. Retuning an armed VOR or switching station type no longer leaves stale coupling.

- Classic waypoint entry clips the map to the artwork above the coordinates. Moving the cursor restores the original text color, including letters with their own inline style.

- MFD flight plan entry previews the entire identifier, accepts up to six characters and inserts before the selected waypoint on ENT. New plans track the first leg. Unknown identifiers and edits to the insertion point on another display cannot insert a stale selection. The classic window separates facility and location text and keeps tenths of a mile.

- PROC keeps an enroute target through approach replacement. Loading without a surviving active waypoint reports `activeLeg: -1` until activation, with no stale vectors or direct-to origin. A confirmation cannot activate a different named approach loaded on the other display.

- A delayed MFD page change can no longer close a newly opened window or undo a return to the map. Softkeys use the visible labels while selecting a page.

- Flight plan sequencing stops at the missed approach point. The new `sequencePatch` helper clears the previous direct-to origin and vectors intercept on advancement. Deleting a direct-to target clears its origin. ACTIVATE LEG checks both endpoints again when confirmed.

- NXi per the Pilot's Guide: the PFD measured against its full-resolution figures (attitude center 285, a tangent pitch scale, tape scales, readouts, rose, HSI map, CDI strip, HDG and CRS boxes, wind, DME, BARO MIN, the FEET label, the strip and softkeys; text sized to the figures; boxes fitted with measured text widths); the inset map 242 x 226 from y 481; message-window questions read OK or Cancel; NRST titles take an en dash; Map Opt keys in Table 1-5's order with Up, AWY and NXRD; no Page Navigation box on System Setup (`MfdProfile.setupHidden`); flight plan headers centered over their columns with (NM) and (GAL), Fuel REM as GAL / h+mm.
- Latitude and longitude zero-padded on both skins (N 33°05.92', W112°04.98'), as the Pilot's Guide shows them.
- NXi MFD position fixes: boxes fitted to text with the face's measured widths (orientation, range and plan label boxes, page group tabs, pan readout, cursor highlights); no-data underscores spaced so they read as dashes; the dial title and unit drawn over the needle on a halo; Direct To's Activate? and Hold? spread evenly, MSL 4 after the altitude and its entry centered in its box; the Waypoint Information and flight plan tool windows start under their titles; the Active VNV Profile's altitude and TOD in their own slots; the ATK window's NM clear of its value; the fuel gauge's row spread evenly; the Nearest and WPT pages' panel gray; map labels kept inside the map and off each other, compass bearings kept off the range box; the VSD's distance labels clear of the softkeys.
- NXi visual additions: the Navigation Map's Profile View becomes the Vertical Situation Display (Pilot's Guide p.206), a 230-tall strip under a shorter map with Track mode's scales, mode, selected altitude and aircraft, shown from Map Opt > Inset (Off, VSD) or the Page Menu's Show/Hide VSD; the flight plan's Wide view keeps the map under a 5-row plan with FUEL REM (gallons and endurance), ETE, ETA and BRG columns and the VNV and weather boxes in the right column; CUM replaces the DIS header; the ALT cell is empty on the origin, departure legs, runway fixes and legs flown, and a missed approach leg shows its altitude; the waypoint submenu is a small popup; Direct To's VNV fields are cyan; Create ATK Offset Waypoint and the Delete Flight Plan question get their own windows.
- NXi PFD visual pass: the status box shows the active leg with DIS and BRG (Pilot's Guide p.139) in place of DTK, TRK and GS; the airspeed reference box only with a reference speed; airspeed and altitude readout boxes, tape labels, selected altitude, meters and selected VS redrawn; HSI map with a short course needle, bearing pointers, the CRS box and a new deviation strip; hollow NAV2 needle; inset map 244 x 232 over the strip; wind boxes; Page Menu, PROC, TMR/REF, flight plan, ADF/DME and Nearest popups; vertical deviation scale and flashing marker beacons; softkey labels at one height with values on the same line.
- NXi MFD look, closer to the G1000 NXi: heading-up maps put the aircraft 67% down with the range and compass arc at 34% of the height (inward ticks, three-digit bearings inside the arc, the selected heading bug), a shaded mini compass with an upright N, waypoint labels and airport runway lines, a smaller pan readout and an arrow pointer; dial gauges with a 210-degree arc, needle, end values and a large value; a twin-scale fuel gauge; the Lean and System views take the whole strip with metal cylinder bars; full-height Direct To and Procedures windows (Direct To with VNV, a map, Location, Course, Activate? and Hold?; Procedures with what is loaded); Nearest, WPT, flight plan, System Setup, page group window and Traffic Map layouts; en dash titles, the title always naming the page underneath, KT for knots, Engine, Lean and System as indicator keys.
- New: `MfdState.failed` (NAV and COM radio failures, as the PFD takes them); the NXi MFD crosses out failed radios. The classic MFD ignores it.
- New: `radios.adf` (optional, kHz), tuned in the PFD's ADF/DME window (outer knob to ADF, inner knob 1 kHz steps, ENT swaps). NXi: AFCS mode and MAXSPD flashing, the flight plan's Wide view and CUM distance, procedure headers in the flight plan, the guide's Engine fuel keys, the MFD map's range ring and heading-up compass arc at the guide's scale, and the meters boxes no longer cover the altitude tape's labels.
- Internal: the MFD's behavior (state, page groups and the page group window, PAGE MENU, DIRECT TO, PROC and the other windows, pan mode, timers, FMS and window keys, and every page's) moved out of `GlassMfd` into a DOM-free `MfdController` (`src/mfd-controller.ts`), with the page groups, softkeys and PAGE MENUs in an `MfdProfile` (`CLASSIC_MFD` in `src/profiles/classic.ts`). `src/mfd-pages.ts` is split by page group into page models (`src/mfd/`) and FG1000's drawing of them (`src/mfd/fg1000/`). `MfdState` and `Engine` now live in `mfd-controller.ts` and are still exported from `glass-mfd` and the main entry. `GlassMfd`'s API and output are unchanged. `IdSpeller` exposes `size` and `cursor`; `ListView.draw` and the new `drawIdEntry` draw a selection or speller a model keeps.
- New: `NxiPfd` (`glass-cockpit-web/nxi`), the PFD drawn as a G1000 NXi from its Pilot's Guide, on the same `PfdController` with its own softkey profile (`NXI`). `NxiMfd`, the MFD the same way on `MfdController` (`NXI_MFD`). Both from `glass-cockpit-web/nxi`; the demo shows them at `index.html?skin=nxi`.
- Internal: the PFD's behavior (state, softkeys, windows, transponder, timer, FMS and window keys) moved out of `GlassPfd` into a DOM-free `PfdController` (`src/pfd-controller.ts`), with the softkey trees and window list in a `PfdProfile` (`src/profiles/classic.ts`), so another skin can draw the same behavior. `GlassPfd`'s API and output are unchanged. The shared widgets split the same way: `IdSpeller` and `ListCursor` (`src/ui-model.ts`) under `IdEntry` and `ListView`, `EngineCalc` under `EisStrip`; `Startup` and `PanIdle` take an optional timer function.
- **Breaking:** `Steam.vue` is removed, and OpenAttitude with it (the README and NOTICE entries are gone). `KitDemo.vue` no longer shows steam gauges (its sliders, displays and autopilot are unchanged). A host that used `Steam.vue` needs its own gauges.
- Behavior from Garmin's G1000 trainer (v13.02, Cessna 172S), written fresh here from its behavior (see "Where it follows the G1000 trainer" in the README):
  - PFD XPDR: VFR toggles back to the previous code; code entry times out 10 s after the last key, not 45 s; BKSP on an empty entry, BACK and CLR cancel it; OFF and TEST read STBY; a chosen mode or code holds on the readout for 2 s. New module `xpdr.ts`.
  - Three-digit heading, course and bearing readouts show north as 360, not 000; the PFD heading box has 0.7 deg hysteresis.
  - PFD: BRG1 cycles NAV1, GPS, ADF, OFF and BRG2 NAV2, GPS, ADF, OFF.
  - PFD TMR/REF: the countdown reaching zero posts the TIMER EXPIRD advisory.
  - PROC opens on the most relevant ACTIVATE item; ACTIVATE MISSED APPROACH needs the approach active; NOT APPROVED FOR GPS is asked on LOAD? too.
  - FPL PAGE MENU: Activate Leg first, opening an ACTIVATE LEG window; ENT on a row opens it too. CLR, Delete Flight Plan and Invert Flight Plan ask first. Edit Hold replaces Remove Hold; Expand Airways reads Collapse Airways.
  - Parallel Track: LEFT/RIGHT, a status and reason line, fields locked while active. New export `parallelUnavailable`.
  - Hold windows: INBOUND/OUTBOUND, TIME/DIST, altitude-based defaults, limits 0:30 to 9:59 and 1.0 to 99.9 nm. ToolState takes an optional `alt`. New exports `holdTime`, `holdDistance`, `holdLabel`, `activateLegConfirm`, `removeConfirm`, `MENU_QUESTIONS`.
  - MFD map: the trainer's 28 RANGE steps (500 ft to 2000 nm), starting at 5 nm instead of 10. New export `DEFAULT_RANGE`; `RANGES` changed. The traffic map steps 1, 2, 6, 12, 24 and 40 nm, starting at 6.
  - Changed: `orientation` TRK UP is now TRACK UP. MAP SETUP shows North up, Track up, DTK up and HDG up.
  - MFD: Declutter in the PAGE MENU names the current level; NRST - NEAREST FREQUENCIES has a PAGE MENU; AUX - SYSTEM SETUP uses the trainer's labels.
  - EIS: GAL REM keeps ENGINE, LEAN and SYSTEM in slots 1 to 3, with -10, -1, +1, +10 GAL and new 35 GAL and 53 GAL presets in slots 4 to 9. New export `TABS_GAL` (35).
  - New `GpsCdi` (`gps-cdi.ts`): the trainer's GPS CDI full scale by phase (4.0, 2.0, 1.0, 0.3 nm), 1 nm ramps between en route, terminal and angular, the approach ramp over the 2 nm before the FAF and the selected GPS CDI cap; with `CDI_SCALE`, `cdiDots`, `approachWidth`, `terminal` (30 nm in, 31 nm out) and `GPS_MESSAGES`.
  - AUX - SYSTEM SETUP: GPS CDI SELECTED (AUTO, 2.0NM, 1.0NM, 0.3NM) works and is reported as the new `MfdState.gpsCdi`. The README's GPS failure alert text is now the trainer's "Loss of GPS navigation. GPS fail."
  - AFCS: a system failure shows AFCS, not SYS. New `faults.pitchTrim`, `rollTrim` and `yawTrim` show PTRM, RTRM and YTRM; the autopilot stays engaged.
- Fixed: the PFD's attitude and heading failures now look as IFH Figure 7-73 shows an AHRS failure. `failed.attitude` blacks out the attitude area behind the red X (no sky, ground or pitch ladder; the roll scale and aircraft symbol stay), and `failed.heading` blanks the heading readout under the HDG flag and the compass rose's labels (the ticks, selected heading and course boxes stay). FG1000 left both up behind its flags. The same applies while the AHRS aligns at power-up.
- `KitDemo.vue`: on a tablet, where the cockpit covers the whole window and the site's nav, the bar has Exit (to `/`) beside the credit line.
- Knobs by touch or pen (new `knob-touch.ts`): slide a single knob to turn it and tap to push; tap a dual knob or RANGE for a see-through popout beside it with finger-sized turn, direction and push keys (hold to repeat, CRS 5° a repeat; a tap anywhere outside the keys, the knob included, only closes it). A pressed single knob shows a long vertical line with a dot in the middle. By touch or pen the knob arrows (and RANGE's printed ones) are bezel art: a press on one is its knob's, and they light on hover only for the mouse. Timing constants (`MOVE_PX`, `SLIDE_PX`, `TAP_MS`, `GUARD_MS`, `IDLE_MS`, `KEY_PX`) are internal to `src/knob-touch.ts`. A fast HDG slide turns 5° a detent. The mouse is unchanged.
- Bezel lettering: drawn without fascia.svg's white outline (it showed as a doubled, offset copy of each label) and its negative letter spacing (it ran D into G, L into T). The display's root svg has class `gcw-display`.
- Fixed: a pen or finger slide could be taken over by the browser as a pan (`pointercancel`, no `pointerup`): a single knob kept turning as the pen hovered after, and popout keys stopped mid-press. A display with its bezel now takes `touch-action: none` on its root (Chrome ignores it on SVG children), a knob press ends on any pointerup or pointercancel, and hover moves turn nothing. Popout keys light while pressed.
- Fixed: a pen press on the bezel threw (releasing a pointer the browser never captured) and did nothing on knob arrows or long presses.
- Tablets and touch. New `Cockpit.vue`: both units and the red DISPLAY BACKUP button, laid out for the device (`layout`: `auto`, `both`, `single`, `none`): a desktop gets both, a touch screen one at a time with a PFD | MFD switcher over the whole window, sized to fit with no scrolling (the PFD draws the GFC 700 keys; a `bar` slot for the host's line), a phone a notice in the `phone` slot. `autopilot: false` drops the GFC 700. `KitDemo.vue` uses it, takes `layout` and `autopilot`, and shows its sliders and steam gauges only with both displays. The bezel takes touch: no scroll, zoom, selection or callout on a press, and wherever any input is touch (`any-pointer: coarse`) bigger arrow hotspots (`touchBoxes` and `TOUCH_PAD` in `bezel.ts`). Not yet checked on a real tablet.
- Fixed: on `KitDemo.vue` (instrumentready.com's `/kit`) the GFC 700 keys on the MFD did nothing: it had no `Afcs`, did not listen for `Glass.vue`'s `key` event and passed no `afcs` or `fd` to the PFD. It now owns one, holds it off until the PFD's AHRS has aligned, and while the autopilot is engaged flies its sliders toward the command bars (about 30 times a second; 10 while it only annunciates). The demo's toy model is now `toyFly(aircraft, fd, dt)` in `afcs.ts` (exported; the demo uses it too). New export subpath `glass-cockpit-web/afcs` (`Afcs`, `toyFly` and the rest of `afcs.ts`, without the displays). `Glass.vue` emits a new `aligned` event once when the PFD's AHRS has aligned (on mount when `startup` is `0`). On the kit the autopilot's NAV modes follow NAV1 whatever the PFD's CDI softkey shows.
- Departures and arrivals (Pilot's Guide). `parseCifp` now also returns SIDs and STARs: a `CifpProcedure` tuple gains `kind` (`"SID"` or `"STAR"`) and `runways` (runway transitions), with `transitions` the en route transitions and `legs` the common legs; four-element approach records still load, so old `cifp.json` files keep working, and flight levels come in feet. `near` passes them on as `Procedure`s with `kind` and `runways`, and `Airport.approaches` lists approaches only. Consumers regenerate `cifp.json` (`npm run nasr` in instrumentready.com) to get them. PROC's SELECT DEPARTURE and SELECT ARRIVAL are live on both units: procedure, runway and transition (an arrival's transition before its runway), a map preview on the MFD's PROC - DEPARTURE LOADING and PROC - ARRIVAL LOADING pages, then LOAD?, which puts a departure after its airport and an arrival before the approach, replacing one loaded before. The MFD loading pages gain DP, STAR, APR and GO BACK softkeys. Loaded fixes carry `departure` or `arrival` (new `MapPoint` fields); the flight plan PAGE MENU's Remove Departure and Remove Arrival work, and Invert drops all procedures. WPT - AIRPORT INFORMATION's DP and STAR softkeys and Show Departure Page and Show Arrival Page open departure and arrival views, grey where the airport has none. New in `nav.ts`: `procedurePoints`, `procedurePatch`, `isDeparture`, `isArrival`, `procKind`, `ProcKind`; `ProcFlow` gains `kind`, `rwy`, `runways()` and `select()`, and `ProcHost.s()` now includes `activeLeg`. The demo has a made-up departure and arrival at KAAA.
- Engine strip: the LEAN and SYSTEM pages (Pilot's Guide; FG1000 has no art for them, so they are drawn here), on the MFD and the reversionary PFD. LEAN: EGT and CHT bars per cylinder from new optional `Engine.cylinders` (four `{ egt, cht }`, degrees F), CYL SLCT, and ASSIST lean assist (the first cylinder to peak, ΔPEAK and the fuel flow at peak). SYSTEM: oil pressure and temperature and a fuel calculator in the unit (GAL USED, GAL REM; RST FUEL and GAL REM's -10, -1, +1, +10 GAL). New module `lean.ts` (`LeanAssist`, `FuelCalc`, `PEAK_DROP`, `FULL_GAL`); `eis.ts` gains `EisStrip`, `eisView`, `engineBack`, `leanMarkup` and `systemMarkup`, and `EngineMenu` gains `galrem`. The demo has a mixture slider feeding four cylinders.
- Autopilot: the GFC 700 preflight test and AFCS status alerts (Pilot's Guide). Once attitude is valid `Afcs` runs the preflight test for the new option `pft` (seconds, default `PFT_S`, 5, assumed; `0` skips it): PFT shows in white above the airspeed tape and every AFCS key, switch and CWS press is ignored until it passes, when the new option `onPreflightPass` is called once (for the host's tone). New `AfcsInput.faults`: `roll`, `pitch` and `system` show ROLL, PTCH or SYS in red and disconnect the autopilot automatically, keeping it off; `pft` fails the test (PFT in red). `AfcsDisplay` gains `alert`, drawn by the PFD in a box of this package's own (FG1000 has none). The demo runs the test after the AHRS aligns. PTRM and mistrim stay not ported. Hosts that build `Afcs` and want no test pass `pft: 0`.
- PFD and MFD: a hold suspends waypoint sequencing (Pilot's Guide). While a hold in the plan is the active leg, `susp` is set and reported through `onChange`, the OBS softkey reads SUSP and the HSI's GPS annunciation reads SUSP (not in OBS mode). Pressing SUSP makes the leg after the hold active, from the hold fix; a hold last in the plan keeps holding. Remove Hold also resumes and clears it. New `resumePatch(s)` in `nav.ts`: the SUSP key's patch at a hold or the missed approach point. Procedure holding legs (CIFP HF, HM, HA) are not holds yet: the navdata has no hold course, turn or leg length.

- MFD: WPT - USER WPT INFORMATION and NRST - NEAREST USER WPTS (Pilot's Guide; FG1000 has neither, drawn in the AUX pages' box style). User waypoints are `points` of type `WPT`. The WPT page spells an identifier (ENT on a new name creates one at the aircraft's position), steps its position by degrees and minutes, shows a reference to the nearest VOR and airport, lists every user waypoint and maps it; its PAGE MENU creates, renames, deletes (one or all) and moves to the present position (Waypoint Setup grey). Deleting one the flight plan uses removes it from the plan. Changes go out through `onChange` as `points` (and `route`). The NRST page lists up to 25 within 200 nm; ENT opens the WPT page, DIRECT TO takes one. Pan mode's ENT opens a user waypoint's page, and WAYPOINT ENTRY and DIRECT TO have the USER list. New module `user-wpt.ts`.
- PFD: AHRS alignment at power-up (Line Maintenance Manual). New option `startup` (seconds, default `AHRS_ALIGN_S`, 45; `0` skips it): attitude and heading are flagged while the AHRS aligns, the attitude area with no horizon and AHRS ALIGN: Keep Wings Level in a box of this package's own over the red X, and airspeed, altitude and vertical speed for the first `ADC_START_S` (5 s, assumed). `pfd.aligning` and a one-time `onChange({ aligning: false })` let the host hold the autopilot off. New exports `Startup`, `AHRS_ALIGN_S` and `ADC_START_S`. The demo and `KitDemo.vue` align on load; `Glass.vue` takes a `startup` prop.
- MFD PAGE MENUs (Pilot's Guide; FG1000 has none) on four more pages. WPT - AIRPORT INFORMATION: View Destination Airport (the flight plan's last airport) and Show Approach Page; its directory, departure, arrival, weather, NOTAM and chart options are grey. NRST - NEAREST VOR: Select VOR Window and Select Frequency Window. AUX - TRIP PLANNING: Flight Plan, Auto and Manual Mode (Waypoints Mode grey). AUX - GPS STATUS: Set WPT to Present Position adds a PPOS user waypoint to `points`, reported through `onChange`, and shows it as RAIM PREDICTION's waypoint. `page-menu.ts` gains `destination`, `airportInfoMenu`, `nearestVorMenu`, `tripMenu` and `gpsStatusMenu`.
- Flight plan PAGE MENU: Hold At Waypoint (MFD, on the waypoint under the cursor) and Hold At Present Position (both units) open hold windows: inbound course, turns, legs by time or distance, LOAD?. A hold is a `route` entry after its fix carrying `hold: { course, turn, time?, distance? }` (`Hold`); the flight plan shows a HOLD row, the map a racetrack. Present position adds a PPOS user waypoint to `points` and goes direct to it. Remove Hold replaces Hold At Waypoint on a hold. New `sequenceLeg(route, activeLeg)` for hosts that sequence the plan: a hold stays active. CLR on a fix deletes its hold; inverting the plan drops holds.
- PFD and MFD: approach suspend and missed approach sequencing (Pilot's Guide). Past the loaded approach's missed approach point the units set new state `susp` (reported through `onChange`): the MAP stays active, the PFD's OBS softkey reads SUSP, lit, and the HSI's GPS annunciation reads SUSP. SUSP, or ACTIVATE MISSED APPROACH, makes the leg from the MAP to the first missed approach fix active. No SUSP in OBS mode. A direct-to, loading an approach or leaving the MAP clears it. `pastMap`, `suspended` and `missedPatch` in `nav.ts`; `Glass.vue` shares `susp`.
- Pan mode (Pilot's Guide): the pointer flashes; 60 s without joystick input ends pan mode and recenters the map (MFD and PFD inset); on the MFD, ENT with the pointer on an airport, VOR, NDB or intersection opens its WPT page, and the joystick push or CLR goes back to the map; the flight plan page's map pans too. `pan.ts` gains `panUnder`, `PanIdle`, `PAN_IDLE_MS` and `PAN_WPT_PAGES`.
- Fixed: on the bezel's RANGE knob, the hover glow sat beside the printed arrows: FG1000's boxes for the knob and the up and down arrows are 6 px right of the art, and those for left and right 8 px low. The knob, its arrows, - and + and the diagonals now sit on the art. Text on the displays and the DISPLAY BACKUP button no longer selects on a click or drag.
- MFD: PROC's SELECT APPROACH opens a full PROC - APPROACH LOADING page, as the Pilot's Guide has it (was a window over the page): the approach previewed on the map, the airport, approach, transition, minimums and sequence boxes, LOAD? and ACTIVATE?. The PROCEDURES menu stays a window over the page. Both units' PROC flows gain BARO minimums between the transition and LOAD? (ENT skips them), opening on the minimums already set; loading sets `minimums` (null for OFF), now in `MfdState` and reported through `onChange`. The minimum altitude stops at 16,000 ft here and on TMR/REF. `ProcFlow` gains `baro` and `loading()` (with the approach's `points` for the map). The demo and `Glass.vue` share `minimums` between the units.
- Fixed: the altimeter's and airspeed tape's numbers, the VSI pointer's, the pitch ladder's and the map labels stepped a whole pixel at a time while their ticks glided, so a slow climb looked jittery in Chrome. They now move as smoothly as the ticks. The demo's autopilot flies every frame instead of ten times a second.
- Fixed: with two displays on a page and one hidden with `display:none`, the other's bezel keys drew black. Both displays inline the same FlightGear art, so its gradient and filter ids repeated and every `url(#id)` used the hidden copy. `buildDisplay` now prefixes each display's referenced ids (`scopeIds` in `display.ts`); ids nothing references keep their names.
- Font: the screens now draw all text in Saira Semi Condensed Medium, bundled under the SIL Open Font License (`src/fonts/`), instead of naming Liberation Sans Narrow and falling back to whatever the machine has. Digits are tabular. The displays load the font file through `new URL(..., import.meta.url)`, which bundlers such as Vite and webpack 5 emit as an asset, so a site's CSP can keep `font-src 'self'`. Text widths change with it.
- MFD: the windows follow the trainer's: a light grey frame, black boxes under stepped titles. PAGE MENU and the flight plan tools' windows are dark grey and sized to their contents, with a full-width cursor bar; MAP SETUP, DIRECT TO, the waypoint approach panel (and PROC - APPROACH LOADING's) and the AUX pages are full-height and mid grey; the PROCEDURES menu is mid grey and fits its options. `Highlighter.set` takes an optional `span` for a row-wide cursor.
- Fixed: a PAGE MENU option the cursor had passed over turned white when the list scrolled. `Highlighter.set(t, false)` now clears only its own black, not a color the page set.
- Autopilot: the GFC 700 flight director and autopilot (Pilot's Guide). `Afcs` (in `afcs.ts`, exported from the package) takes the AFCS keys and the yoke's AP DISC, CWS and GA, and each `update` returns the command bars (`fd`), whether the autopilot flies (`ap`) and the annunciations (`display`). New PFD state `afcs` draws the AFCS status box and FLC's airspeed reference or MAXSPD above the tape. New display option `afcsKeys` draws AP, FD, HDG, ALT, NAV, VNV, APR, BC, VS, FLC, NOSE UP and NOSE DN in the bezel's left column (on by default for the MFD); new bezel inputs of those names and `AFCS_SPOTS` in `bezel.ts`. The demo wires it and flies its sliders toward the command bars, with AP DISC, CWS and GA buttons and a glideslope slider. `Glass.vue` takes `afcs`, `fd` and `afcsKeys` props and emits `key` for an AFCS key.
- Keyboard typing: a letter or digit on the display last clicked types into the identifier under the cursor, Backspace clears back, Enter is ENT and Escape is CLR. New bezel input `CHAR` (character code) and `keyInput` in `bezel.ts`.
- Display failures (Line Maintenance Manual): `displayModes` in `display-backup.ts` sends the display left into reversionary mode, and the PFD's `failed` takes `com1`, `nav1`, `com2` and `nav2` (FG1000's red X over the radio field). The demo has fail PFD and fail MFD. `Glass.vue` takes a `reversionary` prop. `DisplayBackup`, `displayModes` and `RadioFailure` are exported from the package.
- PFD: reversionary mode (Pilot's Guide), new state `reversionary` and `engine`: the engine strip down the left, OAT under TAS, the inset map in the lower right, and ENGINE (LEAN, SYSTEM) on the first softkey. The demo's DISPLAY BACKUP button puts both units in it, a second PFD over the MFD. The engine strip's drawing and softkeys moved to `eis.ts`, shared with the MFD.
- MFD: AUX - TRIP PLANNING (AUTO or MANUAL, REM or a leg: trip, fuel, sunrise and sunset, density altitude and true airspeed), AUX - GPS STATUS (position, time, altitude, groundspeed and track; accuracy, RAIM and SBAS grey) and AUX - SYSTEM STATUS (LRUs in; airframe and database grey), from the Pilot's Guide. The sums are in `trip-planning.ts`.
- MFD: AUX - UTILITY's scheduler: ten One-time, Periodic or Event messages typed with the FMS knobs (`scheduler.ts`). New MFD option `onScheduler(message)` hands one to the host when it comes due; the demo adds it to the PFD's `alerts`.
- MFD: MAP SETUP's Airways group (AIRWAYS and the low and high airway ranges) and Profile group (grey). `shownAirways` takes the ranges; `AIRWAY_RANGE` exported from `map.ts`; `map-setup.ts` holds the groups.
- MFD: NRST - NEAREST AIRPORTS draws a dashed white line from the aircraft to the selected airport (Pilot's Guide). `MapData` gains `nearestLine`.
- PFD: the pitch ladder no longer moves its cut-off with the horizon. It shows inside a circle under the roll scale, wide enough for the 20° labels, cut flat at the heading box, and gains red extreme pitch chevrons (from 50° up and 30° down). The heading box sits on the turn rate band, whose ticks and trend vector now lie inside it; past 4°/s the trend vector ends in an arrowhead. New export `turnVector`. The airspeed tape gains its color strip, from new option `speedRanges` (default `SPEEDS_172S`), whose `vne` also reds the IAS box when `vne` is not set. The demo's pitch runs to ±80° and its turn rate follows bank and airspeed. Past +30°/-20° pitch or 65° bank the PFD declutters as the Pilot's Guide describes unusual attitudes, and their softkeys dim; new export `unusualAttitude`.

- Navdata: `buildNasr` builds V, T, J and Q airways from NASR's `AWY_SEG_ALT.csv` (optional in `NasrCsv`, any row order; `Nasr` gains `airways`, each point an id and its type), and `near` returns `airways` for the MFD, the segments within range with every point they use in `points`.
- MFD: the map's AIRWAYS key draws airways from new state `airways` (low grey, high green, with their range limits), and PROFILE or the PAGE MENU shows Profile View: altitude and distance scales, the aircraft, and its path on the map, with no terrain (Pilot's Guide). `shownAirways`, `profileView` and `symbolPoints` (which points the map draws: airway fixes past their range but still decluttered, a previewed fix once) in `map.ts`; `MapData` gains `airways` and `profilePath`.
- MFD: AUX - SYSTEM SETUP (time format and offset, MFD data bar fields, page navigation, nearest airport criteria) and AUX - UTILITY (timers, trip statistics, PAGE MENU resets), from the Pilot's Guide. The AUX group gains SYSTEM SETUP after GPS STATUS. `aux-pages.ts` holds their logic; `ete` moved there and is still exported from `glass-mfd`.
- MFD: WPT - APPROACH INFORMATION from the airport page's APR softkey: approaches, transitions, BARO minimums and the fix sequence, previewed on the map (Pilot's Guide). The airport page gains INFO-1, APR and grey DP, STAR and WX. `approachPoints` in `nav.ts`, the page's logic in `apr-info.ts`; `MapData` gains `preview`.
- MFD: Nearest Airports gains LD APR and a PAGE MENU (Select Airport/Runway/Frequency/Approach Window, Load Approach); ENT on the airport list moves to the next airport (Pilot's Guide). `ProcFlow.loadApproach`.
- PFD and MFD: the flight plan PAGE MENU's Closest Point Of FPL and Parallel Track, and on the MFD Create ATK Offset Waypoint, open their windows (Pilot's Guide). `MapPoint` gains `parallel`; `closestPointOfFpl`, `atkOffset`, `parallelTrack` and `cancelParallel` in `nav.ts`, the windows' logic in `fpl-tools.ts`. Direct-to, loading an approach and editing the plan cancel Parallel Track. The demo and the Vue component share `points` between the units, so a user waypoint reaches both.
- MFD: MAP SETUP from the navigation map's PAGE MENU: ORIENTATION and TRACK VECTOR (Pilot's Guide). `orientation` gains TRK UP and DTK UP. The demo's heading-up checkbox is gone; MAP SETUP sets it. Changed: heading, track and desired track are taken as magnetic, so HDG UP, TRK UP, DTK UP and the track vector add `magVar` to point true.
- MFD: the navigation map's Measure Bearing/Distance (Pilot's Guide), built on pan mode.
- Demo: a round red DISPLAY BACKUP button between the units (`display-backup.ts`); the displays have no reversionary mode yet.
- PFD and MFD: MENU in DIRECT TO offers Cancel Direct-To NAV, which resumes the flight plan on the closest leg (Pilot's Guide). PFD state gains `vtf`, which dims it during vector-to-final.
- Softkeys follow the G1000 trainer (v13.02, 172S): its layouts on the PFD and MFD menus, and dim keys for what is unavailable.
- PFD: the ALERTS key reads ADVISORY while a message is unread.
- PFD: the CDI label reads VOR1, LOC1, VOR2 or LOC2, and the course box DTK on GPS. `cdiLabel` and `isLocalizer` in `glass-cockpit-web/radio`.
- Changed: the PFD's speed references start off, as the trainer has them. A host that relied on the bugs showing by default sets `vspeedsOn`. TMR/REF follows the trainer's REFERENCES layout.
- PFD: `failed` shows FG1000's failure flags for attitude, airspeed, altitude, vertical speed and heading.
- PFD: the DME window and DME TUNING. `dmeText` in `glass-cockpit-web/radio`.
- MFD: PROC opens a PROCEDURES menu (activate vector-to-final, approach, missed approach), asks NOT APPROVED FOR GPS before activating a non-GPS approach, and activates vector-to-final with the VECTORS transition. New MFD state `vtf`, and route points PROC loads carry `approach`; `gpsApproved` and `vtfLeg` exported.
- Bezel: clicking an arrow at a knob's top corner turns it one detent (Shift: the outer ring), as clicking beside a knob does on the trainer; RANGE turns on its printed - and +. The wheel still works.
- Bezel: two pairs of arrows on dual knobs (outer and inner), arrows on HDG and the volume knobs, the joystick in eight directions; holding an arrow keeps turning. A fast wheel spin turns HDG and CRS 5°. The ALT knob pushes. Arrows glow under the pointer.
- PFD: the VSI scale stops at ±2000 fpm, its readout rounded to 50 fpm. MENU opens the PFD SETUP MENU, or the flight plan's PAGE MENU.
- MFD: MENU opens a PAGE MENU on the navigation map and flight plan pages (Declutter; Invert, Delete, Remove Approach). FPL again goes back to the previous page; PROC again closes PROCEDURES.
- Bezel: the left column is no longer shaded darker than the right.
- PFD: the pitch ladder no longer overlaps the roll pointer, and the turn rate indicator has half-standard and standard rate ticks.
- MFD and PFD inset: the joystick push starts pan mode: a pointer, and an info bar with the point under it, its distance and bearing, latitude and longitude. RANGE recenters on the pointer. DIRECT TO takes the point under the pointer.
- PFD: DIRECT TO and PROC open their windows, sharing the MFD's flow. New PFD state `procedures`, and `directFrom` so the inset draws a direct leg without a host round trip. Vue passes both from `mfd`.
- Bezel: holding COM ⇄ or CLR for 2 s is a long press, as Shift+click is.
- Demo: the PFD and MFD share their knobs and flight plan, so HDG, ALT, CRS, BARO and the radios on either unit change both. Vue: `mfd.selectedAlt`, when given, is shared by both units.
- Colors: the cursor is full cyan, and the page group window shows the selected page in cyan, the rest white, as on the trainer.
- ALT knob: the selected altitude stays on 100 ft steps, even when the host set an odd value. The demo slider steps 100 ft.
- `glass-cockpit-web/navdata`: NASR and CIFP transformations (`buildNasr`, `parseCifp`, `near`, `approachName`) moved from instrumentready.com, unchanged output. A separate export; the displays don't load it.
- Community docs: CONTRIBUTING, SECURITY, NOTICE, issue and PR templates. README reorganised.
- GitHub Actions CI: type check, unit tests, stale `dist/` check, install from git.

## 0.1.0 (2026-11-04)

First version, ported from FlightGear's FG1000.

- PFD: attitude, tapes, vertical speed, HSI with CDI, glideslope, bearing pointers, marker beacons, radios, active leg, flight plan window, and the softkey menus (inset map, nearest airports, transponder, wind, timer and references, alerts).
- MFD: engine strip, navigation and traffic maps, NRST, WPT, FPL with waypoint entry, checklists, DIRECT TO and PROC.
- Bezel: knobs, buttons and softkeys worked with the mouse, NAV/COM tuning and volume, CRS push.
- Vue components (`Glass.vue`, `Steam.vue`, `KitDemo.vue`) and `tuneNav` exported for instrumentready.com.
