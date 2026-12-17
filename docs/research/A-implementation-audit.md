# Deliverable A: Existing Implementation Audit

Track B research for WebGlass (optional navigation environment and failure simulation).
Research only. Nothing in the WebGlass repo was read for this audit or changed by it.
Date of audit: 2026-12-15.

Legend used throughout:

- **[V]** verified: I read the code or license text at the pinned revision; file:line given.
- **[I]** inference: my reading or judgment, not directly stated by the code. Treat as a hypothesis.
- **[D]** from public documentation or papers, not from code in the pinned trees.

Line numbers refer to the pinned commits below. Paths are relative to each repo root.

---

## 1. Pinned sources

| Source | URL | Pinned revision | Commit date | How fetched |
|---|---|---|---|---|
| FlightGear (sim core) | https://gitlab.com/flightgear/flightgear | `13b78725aefdc219852938b2f1c72bd3b085b59c` (branch `next`) | 2026-12-15 | `--depth 1 --filter=blob:none --sparse`, `src/` only |
| FlightGear fgdata (FG1000, FailureMgr) | https://gitlab.com/flightgear/fgdata | `6871bfbaf045cccea15e0b2957461b4141c0c25e` | 2026-12-15 | sparse: `Aircraft/Instruments-3d/FG1000`, `Aircraft/Generic/Systems`, `Nasal/FailureMgr` |
| Working Title / MSFS avionics mirror | https://github.com/microsoft/msfs-avionics-mirror | `366be5056166c639a2189e09e5af7143174fd910` (branch `main`, MSFS 2024 "V2") | 2026-04-30 | sparse: `src/sdk/{instruments,autopilot,navigation}`, `src/garminsdk`, `src/workingtitle-instruments-g1000`, `LICENSE` |
| npm `@microsoft/msfs-sdk` | https://registry.npmjs.org/@microsoft/msfs-sdk | version `2.3.3` tarball | n/a | `package.json` read only |
| RTKLIB (Takasu) | https://github.com/tomojitakasu/RTKLIB | `71db0ffa0d9735697c6adfd06fdf766d0e5ce807` | last push 2024-05-28 | GitHub API (readme.txt, pntpos.c, sbas.c) |
| RTKLIB (rtklibexplorer fork) | https://github.com/rtklibexplorer/RTKLIB | `c89aadd88d17846874dc56cc76a4755e8790c127` | 2026-12-10 | GitHub API (license.txt) |
| GNSS-SDR | https://github.com/gnss-sdr/gnss-sdr | `3fcb502aeb618968cd24492010fb8186f122efda` | 2026-12-14 | GitHub API (README SPDX) |
| NTIA ITM (C++) | https://github.com/NTIA/itm | `62168e686e8af4a234cf3f8067d80b543a5d52ef` | 2026-11-24 | GitHub API (LICENSE.md, README.md, file list) |
| GNSSTk (ex GPSTk) | https://github.com/SGL-UT/gnsstk | `55ea33448ed76b3ec0dae3f28aea70e3574c26ca` | 2026-09-09 | GitHub API (LICENSE.md) |
| laika (comma.ai) | https://github.com/commaai/laika | `28bb3777b3d89fad2a9b0e97be7d05dbc4b935a1` | 2026-09-25 | GitHub API (license field only) |

Local scratch clones (outside the WebGlass repo):
`C:\Users\Chris\AppData\Local\Temp\claude\4b4ee746dcf2eca2\3721ad17-ff5a-48be-8f26-409daf3514a7\scratchpad\research\{flightgear,fgdata,wt}`.

Note: the FlightGear and fgdata commit dates equal the audit date because `next` moves daily. Re-pin
by hash, not by branch, when citing.

---

## 2. Per-subsystem audit

### 2.1 GPS / GNSS position, integrity, CDI scaling

| Implementation | What it models | Simplifications | Reuse candidate | Licensing |
|---|---|---|---|---|
| FG `src/Instrumentation/gps.cxx` (1617 lines) | Flight-plan leg sequencing, OBS/LEG/direct modes, fly-by turn anticipation, overflight arm logic (`Config` 60-73) [V]; track/GS derived from successive positions (`updateBasicData` 551-603) [V]; CDI as linear XTK with a fixed full-scale (`getCDIDeflection` 908-925, default `_cdiMaxDeflectionNm(3.0)` line 69) [V]; serviceable + electrical gating (328-332) [V] | **Uses true aircraft position**: `_indicated_pos = globals->get_aircraft_position();` (340) [V]. **RAIM is a constant**: `_raim_node->setDoubleValue(1.0);` every frame (339) [V]. No satellites, DOP, SBAS, acquisition time, dead reckoning, or LOI anywhere in `src/` (repo-wide grep for raim/sbas/waas/satellite/dop: only the three `_raim_node` lines) [V]. No automatic ENR/TERM/APR scaling: one configurable peg [V]. "allow a realistic delay in the future, here" (381) is an empty placeholder [V] | Algorithm only: leg sequencing/overflight thresholds as a reference for sequencing tests [I]. Not useful for GNSS realism | GPL-2.0-or-later (SPDX line 1) [V]. Compatible |
| FG1000 Nasal (fgdata) `PFDInstrumentsController.nas` | CDI source cycle GPS/NAV1/NAV2 (`CDI_SOURCE` line 20; `incrCDISource` 167-199) [V]; GPS CDI from FG GPS `course-error-nm` [V] | **GPS annunciation hard-coded** `annun: "ENR"` (376) [V]; deflection = `FMSLegCourseError / 2.0` dots (307), a fixed scale regardless of phase [V]. GPS glidepath reuses Nav1 GS when CDI is GPS (490-492) [V]. No LOI/INTEG messages [V] | UI behavior reference only; WebGlass already ports FG1000 displays [I] | GPL-2.0-or-later (file header lines 1-12) [V] |
| WT `src/sdk/instruments/GPSSat.ts` (3990 lines), class `GPSSatComputer` (756) | Real broadcast-ephemeris Kepler propagation (IS-GPS-200 style constants `mu`, `omegae_dot`; `computeSatellitePositions` 2136-2240) [V]; per-satellite state machine None/Unreachable/Acquired/DataCollected/InUse/InUseDiffApplied (enum 67-90, `updateStateTracked` 2372-2520) [V]; receiver channel count and separate SBAS-only channels (options 979-999 region, `initChannels` 2826) [V]; acquisition, ephemeris and almanac download timings with randomized ranges (defaults 991-999: acquisition 30 s +/- 7.5 s, 15 s with ephemeris, ephemeris expiry 2 h, almanac expiry 90 d, almanac download 750 s) [V]; last-known-position 100 NM rule for warm start (2992-3001, 3046-3054) [V]; satellite selection with PDOP target using the published "downdate" algorithm of Walter, Blanch and Kropp 2016 (3459-3584, citation comment 3497) [V]; covariance `C = (LᵀL)⁻¹` and PDOP/HDOP/VDOP (`calculateCovarMatrix` 3627 ff., `setDop` 1908) [V]; SBAS: coverage polygon point-in-polygon per group (`updateAvailableSbasGroups` 3019-3031), GEO correction download time, `DiffSolutionAcquired` when corrections usable (2969-2990) [V]; prediction contexts for "what-if" availability (3786-3990) [V]; PRN inhibit (1610) [V] | **Uses true position**: `PLANE LATITUDE/LONGITUDE/ALTITUDE` SimVars feed the context (791-793, `updatePosition` 1700-1707); no pseudorange solution, no position error [V]. Signal strength is linear in zenith angle only (`calculateSignalStrength` 2275-2283, threshold `> 0.05` at 3046) [V]: no aircraft attitude/antenna masking, no terrain masking, no C/N0 [V]. Covariance is unit-weighted geometry (no UERE, no elevation weighting) [V]. **No RAIM/FDE, no HPL/VPL/HAL/VAL, no fault injection besides PRN inhibit** (grep for raim/fde/protection level/HPL/VPL/integrity in GPSSat.ts: none) [V]. GPS week handled by `t = (now - 86400*3 + 1735) % 604800` (2151): a static ephemeris snapshot replayed every week [V]; constellation therefore never ages realistically [I]. SBAS "availability" is a polygon test, not message-based integrity [V] | **Not code** (license, see section 3). Algorithms are reproducible from public primary sources: IS-GPS-200 ephemeris equations [D], Walter/Blanch/Kropp 2016 downdate selection [D]. Architecture ideas (state machine, channel budget, timings as tunables, prediction context) are useful as design input [I] | MIT plus MSFS-only addendum; **not GPL compatible** (section 3) [V] |
| WT `src/garminsdk/autopilot/GlidepathServiceLevelCalculator.ts` (173 lines) | Downgrades LPV/LNAV+V/L/VNAV service levels by `GPSSystemState` (`Searching`/`Acquiring` -> none at 32; Diff vs non-Diff branches 82-163) [V] | In the **G1000 NXi** the glidepath computer is built without a `gpsSystemState` option (`WTG1000_MFD.tsx` 405-409) so it defaults to `Subject.create(GPSSystemState.DiffSolutionAcquired)` (`GarminGlidepathComputer.ts` 171) [V]: service level never degrades from GNSS state in the NXi [V]. `allowPlusVWithoutSbas: true` (MFD 408) [V] | Logic table is a useful checklist of which states gate which approach type [I] | Same WT license |
| WT G1000 NXi package (`src/workingtitle-instruments-g1000`) | "GPS LOI" / "GPS INTEG OK" HSI message (`HSI.tsx` 137-155) [V] | **LOI is tied to the GIA (avionics computer 1) power state**, not to satellites: `avionicscomputer_state_1` On -> "GPS INTEG OK", else "GPS LOI" [V]. `AvionicsComputerSystem` = 10 s init timer on `elec_circuit_nav_on_${index}` (`AvionicsComputerSystem.ts` 12, 22) [V]. The NXi package does not instantiate `GPSSatComputer`, `GpsReceiverSystem` or `FmsPositionSystem` (grep over the package: no matches) [V] | None | Same WT license |
| WT `src/garminsdk/system/FmsPositionSystem.ts`, `navigation/GpsIntegrityDataProvider.ts` | FMS position modes GPS / DR / DR expired (>20 min) (`FmsPositionMode` 10-27, transitions 229-239) [V]; "integrity sufficient" = DR only allowed in ENR/OCN CDI scaling (provider 80-93) [V] | Integrity is a mode table, not a statistic [V]. Used by other Garmin packages (G3000/G3X), not by the NXi package [V by grep] | Mode table useful as behavioral reference [I] | Same WT license |

### 2.2 VOR

| Implementation | What it models | Simplifications | Reuse candidate | Licensing |
|---|---|---|---|---|
| FG `navradio.cxx` (`FGNavRadio`, **the default**: `NavRadio::createInstance` returns it unless `/instrumentation/use-new-navradio` is true, `newnavradio.cxx` 950-957) [V] | Geodesic radial from station with station declination ("twist" from the nav record, 452, 913) [V]; altitude-dependent service volumes from AIM tables (terminal/low/high) x 1.3 usability (`adjustNavRange` 266-302) [V]; signal quality 1 inside range, `1/x²` outside, low-passed (487-505); in-range if quality > 0.2 (507) [V]; TO/FROM by 90 deg split (513-524) [V]; CDI +/-10 deg full scale, multiplied by signal quality (553-561) [V] | **No cone of confusion** (the only "cone" text is the service-volume comment at 277-278) [V]. **No bearing error or noise** [V]. TO/FROM switches instantly at abeam, no ambiguity/flag band [V]. No terrain shielding, no scalloping, no station outages [V]. Flag behavior reduced to "in range" [I] | Service-volume tables (AIM 1-1-8) and the geodesic approach as algorithm [I]; easy to port the math | GPL-2.0-or-later (SPDX line 5) [V] |
| FG `newnavradio.cxx` (`NavRadioImpl`, opt-in) | Same service volumes (338-364) [V]; **cone of confusion**: quality falls to 0 overhead within `0.5 NM per 6000 ft` radius (392-405) [V]; **bearing error**: `0.5*(sin(t/11)+sin(t/23))` scaled from 1% (full signal) to 50% (no signal) of +/-10 deg (418-424) [V] | Error is a deterministic two-sine wobble, "an arbitrary error function" (418) [V], not a VOR accuracy model (no +/-1.4 deg 2-sigma ground station error, no site errors) [I]. Cone modeled as signal loss only (no needle swing or flag behavior beyond quality scaling) [V/I] | Cone-of-confusion geometry and weak-signal error coupling as a starting algorithm [I] | GPL-2.0-or-later (SPDX 6-8) [V] |
| WT (any package) | VOR deviation, TO/FROM, signal are SimVars from the proprietary MSFS sim (`NAV CDI`, `NAV RADIAL ERROR`, `NAV TOFROM`, `NAV SIGNAL`, `NavCom.ts` 320-345) [V] | Modeling is in MSFS, **not in the repo** [V] | None | n/a |

### 2.3 DME

| Implementation | What it models | Simplifications | Reuse candidate | Licensing |
|---|---|---|---|---|
| FG `dme.cxx` (261 lines) | **Slant range** (ECEF distance, 186-187) [V]; per-record range bias subtracted (`get_multiuse`, 205) [V]; radio horizon `1.23*sqrt(dh)` clamped to [20 NM, published range] (`adjust_range` 28-42) [V]; ground speed and TTS from range rate (200-230) [V]; 1 s station search (163-171) [V]; DME may fall back to ILS/LOC-DME (`DMEFilter`, 46-62) [V]; power/serviceable gating (174-177) [V] | Range randomized per update: `range_nm + range_nm*rand*rand` (40-41), so in-range flickers at the edge [V]. No search/track/memory (hold) modes, no acquisition delay, no 0.1 NM resolution or accuracy model, no echo/beacon saturation, no co-channel interference [V/I]. Range rate is closure rate, which is correct for real DME GS (not ground speed off-axis) [I] | Small; slant range + LOS horizon trivially reimplemented [I] | GPL-2.0-or-later (SPDX line 2) [V] |
| WT | `NAV DME:#index#` SimVar from MSFS (`NavCom.ts` 330) [V] | Not in repo | None | n/a |

### 2.4 Localizer

| Implementation | What it models | Simplifications | Reuse candidate | Licensing |
|---|---|---|---|---|
| FG `navradio.cxx` (default) | **False courses and back course**: `30*sawtooth(r/30)` gives one front, one back and four false courses, three reverse sensing (`sawtooth` 42-45, use 530-534) [V]; toggled by `/sim/realism/false-radio-courses-enabled` (default true, 176-182) [V]; back course with reverse sensing when disabled (536-544) [V]; per-runway course width from nav data (`_localizerWidth`, default 5.0 at 101, set 921) [V]; BC button inverts sensing (549-551) [V] | ILS service volume is a constant (`adjustILSRange` returns `FG_LOC_DEFAULT_RANGE`, 304-329; the azimuth model is commented out) [V]. Sawtooth false courses are evenly spaced every 60 deg, an idealization [I]. No clearance signal, no course bends/scalloping from multipath, no critical-area interference, no flag on low DDM/sum [V/I]. Width is angular, not 700 ft at threshold tailoring beyond what the data gives [I] | **Sawtooth false-course function** and the back-course sign logic as algorithm (or direct port with GPL header) [I] | GPL-2.0-or-later [V] |
| FG `newnavradio.cxx` LOC | Same sawtooth (588) unconditionally [V]; coarse azimuth/elevation lobe tables ("very rough abstraction of a 5-element yagi", 477-506) scaling usable range [V] | Lobe tables are hand-made, not ICAO Annex 10 coverage (+/-10 deg 18 NM, +/-35 deg 10 NM) [V comment / I] | Table approach could be refit to Annex 10 coverage [I] | GPL-2.0-or-later [V] |
| WT | `NAV CDI`, `NAV HAS LOCALIZER`, `NAV LOCALIZER` SimVars (NavCom.ts 329-335) [V]; SDK has a back-course AP director (`APBackCourseDirector.ts`) [V] | Signal modeling in MSFS, not in repo [V] | None | n/a |

### 2.5 Glideslope

| Implementation | What it models | Simplifications | Reuse candidate | Licensing |
|---|---|---|---|---|
| FG `navradio.cxx` `updateGlideSlope` (569-660) | Elevation angle from the GS antenna in a local frame built from runway heading (`tangentVector`, `_gsAxis`, `_gsVertical`) [V]; +/-0.7 deg full scale (630) [V]; **false glideslopes above the true path** via `1.5*sawtooth(...)`: zeros at 3, 6r, 9, 12r deg, none below (610-627) [V]; GS range from record (576-577) [V] | False lobes at fixed multiples of 3 deg regardless of the published angle [V]; the code comments that this follows "pilot lore" and conflicts with a patent source (614-618) [V]. No ground-reflection (image) antenna model, no sector width tailoring, no flag below/out of sector beyond range [V/I] | Local-frame elevation computation is clean and portable [I] | GPL-2.0-or-later [V] |
| FG `newnavradio.cxx` GS (673-785) | Lobes scaled to the actual GS angle: `offset = gs/2 * sawtooth(2*offset/gs)` above path only (769-772) [V] | Same idealization; better than the default because spacing follows the station angle [I] | Prefer this variant if porting [I] | GPL-2.0-or-later [V] |
| WT | `NAV GLIDE SLOPE ERROR`, `NAV RAW GLIDE SLOPE` SimVars (NavCom.ts 340-341) [V] | Not in repo | None | n/a |

### 2.6 Marker beacons

| Implementation | What it models | Simplifications | Reuse candidate | Licensing |
|---|---|---|---|---|
| FG `marker_beacon.cxx` (392 lines) | OM/MM/IM from nav data; closest beacon within 1 NM searched every 0.5 s (283-293) [V]; reception volume `r = 2.4*h` up to 1538 ft, then `r² = 4000² - h²`, none above 4000 ft (`check_beacon_range` 227-262) [V]; audio with standard keying, blink synced to audio (144-193) [V] | Circularly symmetric volume, not the fan/elliptical pattern aligned with the course [V/I]. **No HI/LO sensitivity** (no such property in the file) [V]. No signal strength or dwell time model beyond geometry [V] | Small; the volume formula is a simple reference [I] | GPL-2.0-or-later (SPDX line 2) [V] |
| WT | `MARKER BEACON STATE`, `MARKER BEACON SENSITIVITY HIGH` SimVars (NavCom.ts 393-396) [V] | Modeled in MSFS, not repo [V] | None | n/a |

### 2.7 Radio propagation (FG `src/Radio/`, Longley-Rice / ITM)

| Implementation | What it models | Simplifications | Reuse candidate | Licensing |
|---|---|---|---|---|
| FG `src/Radio/itm.cpp` (1826 lines) | ITM point-to-point, derived from NTIA's public domain `ITMDLL.cpp` of 2007, reformatted by H. Schurig (header 1-29) [V] | Older ITM 1.2.2 lineage [V header / D]. No SPDX line in the file; provenance stated as public domain (line 3) [V] | Prefer the current NTIA C++ (v1.3, functionally identical to 1.2.2 FORTRAN per NTIA README line 5) as the reference [D] | Public domain origin [V]; compiled into GPL-2.0-or-later FG [V] |
| FG `src/Radio/radio.cxx` (931 lines) `FGRadioTransmission` | Link budget: TX power, antenna gains/heights, line losses, receiver sensitivity -105 dBm (20-52) [V]; propagation model selector 0 none / 1 free-space round earth / 2 ITM (135-160) [V]; **terrain profile sampled from loaded FG scenery** via `scenery->get_elevation_m` every `sampling-distance` (default 90 m) (241-300) [V]; optional clutter attenuation and antenna patterns (361-407) [V] | **Wired only into ATC comm text**: the sole caller is `ATC/ATCController.cxx` 402-413, gated by `/sim/radio/use-itm-attenuation` (default false) [V]. `receiveNav()` (81-93) and `receiveBeacon()` (96-117) exist but have **no callers** in `src/` [V]; `receiveNav` is still marked "TODO" in `radio.hxx` 111-115 [V]. Navigation radios (`navradio.cxx`, `newnavradio.cxx`, `dme.cxx`, `marker_beacon.cxx`) do not include `radio.hxx` [V]. Aircraft enable it with that property; there is no per-instrument hook [V]. ITM is a median path-loss model; it does not produce localizer course bends or multipath [I] | Link-budget structure and parameter defaults as reference [I]. For WebGlass the dependency on scenery elevation is the hard part: a browser needs its own terrain source (DEM tiles) [I] | radio.cxx GPL-2.0-or-later (SPDX 5-6) [V] |

### 2.8 Failure management, serviceability, electrical dependencies

| Implementation | What it models | Simplifications | Reuse candidate | Licensing |
|---|---|---|---|---|
| FG C++ `AbstractInstrument.cxx` | Uniform `serviceable`, `power-btn`, configurable `power-supply` path with `minimum-supply-volts` (default 1.0) and a derived read-only `operable` (`readConfig` 11-28, `initServicePowerProperties` 35-50, `isServiceableAndPowered` 63-71) [V] | Binary: serviceable or not; power is a voltage threshold on one property; no partial/degraded modes [V] | **Pattern worth copying**: serviceable AND powered -> operable, as one derived signal per instrument [I] | GPL-2.0-or-later [V] |
| FG C++ `Systems/electrical.cxx` (750 lines) | Generic XML-configured network of suppliers, buses, outputs, connectors, switches (`electrical.hxx` 22-202) [V]; outputs land on `/systems/electrical/outputs/*` which instruments read [V] | Steady-state voltage propagation; no transient/load-shed logic in the generic model [I, not fully read] | Network topology concept [I] | GPL-2.0-or-later (SPDX 1-5) [V] |
| fgdata `Nasal/FailureMgr/public.nas` (332), `private.nas` (361) | Failure modes registered by id with an actuator; per-mode triggers; failure level; events; repair-all; log (`add_failure_mode` 76, `set_trigger` 112, `set_failure_level` 131, `Trigger` 185, `FailureActuator` 320) [V] | No dependency graph: each mode is independent [V]. Downstream effects happen only because instruments read their own `serviceable`/power props [I] | **Trigger model** (altitude band, waypoint proximity, MTBF, timeout, MCBF cycle counter: `Aircraft/Generic/Systems/failures.nas` 121-400) is a good, small, portable design [I] | GPL-2.0-or-later (headers) [V] |
| fgdata `Aircraft/Generic/Systems/failures.nas`, `compat_failure_modes.nas` | Actuators `set_unserviceable` (32-45), `set_readonly` "jam" (51-65), `fail_engine` (71-100) [V]; default catalogue: ADF, DME, ASI, altimeter, AI, HI, compass, Nav1/2 GS and CDI, slip ball, TC, VSI, electrical, pitot, static, vacuum, control jams (`compat_modes` 33-60) [V] | Failure = `serviceable=0` when level > 0, so "level" is effectively boolean for these [V]. **No GPS failure mode** in the default list [V]. No erroneous-but-valid outputs (stuck, drift, bias) except via `set_readonly` jamming [V/I] | Catalogue as a starting checklist [I] | GPL-2.0-or-later [V] |
| WT NXi `Shared/Systems/*.ts` | Per-LRU state machines Off/Initializing/On/Failed with init timers: AHRS 45 s (`AHRSSystem.ts` 12), ADC 15 s, magnetometer 5 s, GIA 10 s [V]; **dependency**: AHRS requires `elec_av1_bus` AND magnetometer On, otherwise Failed (47-80) [V]; AHRS alignment restarts if bank >= 20 deg during init (86-95) [V]; consumers switch display states (`AttitudeIndicator.tsx` 131-149 failed/align/ok; HSI, altimeter, VSI, map integrity subscribe) [V] | Inputs are MSFS power SimVars (`elec_av1_bus`, `CIRCUIT NAV ON`) from the proprietary electrical sim (`sdk/instruments/Electrical.ts` 142, 211-228) [V]. Failure is only via power or magnetometer power, not injectable faults [V]. Attitude values still come from MSFS gauges (`ATTITUDE INDICATOR PITCH/BANK DEGREES`, `Ahrs.ts` 88-99) [V] | Design pattern (LRU state + init timer + upstream dependency) is generic engineering, reimplementable without the code [I] | WT license, not GPL compatible |

### 2.9 Pitot-static and ADC

| Implementation | What it models | Simplifications | Reuse candidate | Licensing |
|---|---|---|---|---|
| FG `Systems/pitot.cxx` | Total pressure with alpha/beta projection, probe stall beyond configurable angle (default 60 deg), Rayleigh supersonic correction (`update` 61-82) [V] | **Failure freezes total pressure** (output not updated when unserviceable) [V]: this models a pitot blocked with drain also blocked; no "pitot blocked, drain open" (decays to static) variant [I]. No icing/heat dependency [V] | Freeze-on-fail is a good default for "pitot blocked" [I] | GPL-2.0-or-later [V] |
| FG `Systems/static.cxx` | Static pressure with first-order lag `tau`, sideslip/AoA position error for two port types (`update` 71-106) [V] | Failure freezes static pressure (blocked static) [V]; no alternate static source [V] | Same | GPL-2.0-or-later [V] |
| FG `airspeed_indicator.cxx`, `altimeter.cxx` | Instruments read pitot/static outputs [V by file list, not deeply read] | Not fully read | | GPL-2.0-or-later |
| fgdata FG1000 `GenericADCPublisher.nas` | Publishes ASI/altimeter/VSI from FG steam-gauge instrument props (45-63) [V] | **Pitch/roll/heading taken from true sim orientation** (`/orientation/pitch-deg`, `/orientation/roll-deg`, `/orientation/heading-magnetic-deg`, lines 49-57) [V]: no AHRS model, no red X [V] | None for realism | GPL-2.0-or-later [V] |
| WT NXi | ADC state machine 15 s init on `elec_av1_bus` (`ADCAvionicsSystem.ts`) [V]; air data from MSFS SimVars [V] | Pitot/static physics in MSFS, not in repo [V] | None | WT license |

### 2.10 AHRS and attitude sensors

| Implementation | What it models | Simplifications | Reuse candidate | Licensing |
|---|---|---|---|---|
| FG `attitude_indicator.cxx`, `attitude_indicator_electric.cxx`, `heading_indicator_dg.cxx`, `gyro.cxx` | Vacuum or electric gyro spin-up (4 s) / spin-down (180 s), tumble beyond limits, caging, max roll/pitch error (`attitude_indicator.cxx` 32-87) [V] | Mechanical gyros, not AHRS [V]. **No AHRS anywhere in FG `src/`** (grep "ahrs": none) [V] | Spin-down/tumble is a good model for the standby attitude indicator [I] | GPL-2.0-or-later [V] |
| FG1000 / GFC700 (fgdata) | Uses true orientation (see 2.9) [V] | No alignment, no failure, no magnetometer dependency [V] | None | GPL-2.0-or-later |
| WT NXi `AHRSSystem.ts` | See 2.8: alignment time, bank restart, mag dependency, power [V] | No sensor errors, no "ATT/HDG reversion to standby", no "AHRS too slow" behaviors; outputs remain the MSFS gauge values [V/I] | Behavior list as design input only | WT license |

### 2.11 Autopilot / flight director, nav source selection

| Implementation | What it models | Simplifications | Reuse candidate | Licensing |
|---|---|---|---|---|
| FG `src/Autopilot/` | Generic XML-configured components: PID, PI, digital filters, logic, flip-flops, predictor, state machines (file list) [V] | Framework, not a GFC 700 [V] | Not needed: WebGlass would not consume XML AP configs [I] | GPL-2.0-or-later |
| fgdata `FG1000/GFC700*.xml` | GFC 700 lateral/vertical mode FSMs (ROL, HDG, NAV-SRC -> NAV-GPS/NAV-LOC/NAV-VOR, GPS-ARM, GA ...; `GFC700-lateral-FSM.xml` 7-251) [V]; heading error from `/orientation/heading-magnetic-deg` (GFC700.xml 20) [V] | **AP disconnect only by button** (AP/GA), no disconnect on AHRS/ADC failure or signal loss (`GFC700-AP-off-FSM.xml` 1-64) [V]. Uses true orientation [V] | FSM state list is a direct FG1000 source for WebGlass (already the project's lineage) [I] | GPL-2.0-or-later |
| WT SDK + garminsdk autopilot | Mode directors (`sdk/autopilot/directors/*`: ROL, HDG, NAV, BC, GS, GP, VNAV path, FLC, VS, ALT, ALTCAP, TOGA ...) [V]; NAV director deactivates when its data is invalid (`APNavDirector.ts` 598-600, 686-689) and Garmin AP reverts lateral mode with `lateralModeFailed` for the flashing FMA (`GarminAutopilot.ts` 637-650) [V]; NXi FMA (`Fma.tsx`) [V]; nav-to-nav (LOC capture after GPS) config (MFD ~420) [V] | **Servo loop is in MSFS**: directors write `AUTOPILOT BANK HOLD REF` / `AUTOPILOT PITCH HOLD REF` (`AutopilotDriver.ts` 339-352) [V]. NAV director validity is bank-data validity, not radio flags (598-600) [V]; how the NXi wires bank validity to AHRS state is not established (open question) | Mode-logic behaviors are worth documenting as test expectations; code not reusable [I] | WT license |
| WT NXi nav source selection | CDI cycling via `cdi_src_set` / `cdi_src_gps_toggle` events; intercepts `AP_NAV_SELECT_SET` and `TOGGLE_GPS_DRIVES_NAV1` (`ActiveNavSourceManager.ts`) [V]; sensitivity labels DPRT/TERM/ENR/OCN/LNAV/LNAV+V/VISUAL/L/VNAV/LPV/LP/LP+V/MAPR/VOR/ILS (`garminsdk/navigation/NavIndicatorController.ts` 12-27) [V] | | Label set is a useful completeness checklist [I] | WT license |
| WT NXi reversionary | PFD enters reversionary when on and MFD unpowered, or when body attr `reversionary=true` (`WTG1000_PFD.tsx` 672-688); EIS moved to PFD (640-666) [V] | Power-driven only; no GDU failure injection [V] | Behavior reference [I] | WT license |

---

## 3. Licensing

### 3.1 Working Title license, exact text (read at the pinned commit)

`LICENSE` (repo root, the only LICENSE/COPYING/NOTICE file in the tree [V]) opens with:

> This source code, software, and/or graphics, sounds, and other assets (collectively, the "Software") and any derivative works thereof are licensed only for usage in Microsoft Flight Simulator. Licensing is strictly prohibited otherwise.

followed by the standard MIT text, "Copyright (c) Microsoft Corporation." [V]

README: "This repository is solely a mirror for the provided source for reference purposes and community usage. Contributions to the source are not able to be accepted at this time." [V]

Package metadata (conflicting signals) [V]:
- `src/workingtitle-instruments-g1000/package.json` line 20: `"license": "Modified MIT"`.
- `src/sdk/package.json` and `src/garminsdk/package.json`: `"license": "MIT"`.
- npm `@microsoft/msfs-sdk@2.3.3` `package.json` line 12: `"license": "MIT"`, with **no LICENSE file in the tarball**.

What this means (facts plus my reading; legal and risk calls are Chris's):
- **Copying code into WebGlass**: not permitted by the repo LICENSE. WebGlass is not "usage in Microsoft Flight Simulator", and the addendum covers "derivative works thereof" [V text]. A translated or line-by-line port is a derivative work [I].
- **GPL-2.0-or-later compatibility**: no. GPL-2.0 section 6 forbids imposing further restrictions on recipients; a field-of-use limit ("only for usage in MSFS") is such a restriction, so code under this license cannot be combined into a GPL work [I, standard reading of GPL-2.0 s.6/s.7].
- **Porting algorithms**: ideas and published methods are not what the license grants or withholds [I]. The safe route is to implement from the primary sources the WT code itself relies on (IS-GPS-200 ephemeris math; Walter, Blanch, Kropp 2016 satellite selection; RTCA DO-229 for SBAS), not from WT source [I].
- **Reading as reference**: the README presents the mirror "for reference purposes"; reading is not restricted by the license text [V text]. Reading does create contamination risk for any later "independent implementation" claim; a clean-room note (who read what) would help [I].
- **npm "MIT" field**: the npm package declares plain MIT and ships no LICENSE file. Whether that metadata grants broader rights than the repo LICENSE is unresolved; I would not rely on it [I]. Listed as an open question.
- **Open avionics code vs proprietary sim**: the repo contains the avionics UI, FMS, AP mode logic, `GPSSatComputer`, systems state machines. It does **not** contain: nav radio signal modeling (VOR/LOC/GS/DME/marker values arrive as SimVars, `NavCom.ts` 320-396), attitude/heading gauge physics (`Ahrs.ts` 88-99), the electrical network (`Electrical.ts` 211-228), aircraft position (`GNSS.ts` 117-123), or the autopilot servo loop (`AutopilotDriver.ts` 339-352) [V]. Those are MSFS proprietary and unavailable.

### 3.2 Compatibility matrix (target: WebGlass distributed under GPL-2.0-or-later)

| Source | License (verified where) | Copy code into WebGlass? | Port algorithm? | Read as reference? | Notes |
|---|---|---|---|---|---|
| FlightGear `src/` | GPL-2.0-or-later (SPDX headers, LICENSE.md) [V] | **Yes**, keep notices, name source file in header (WebGlass rule) | Yes | Yes | Same license family as WebGlass |
| fgdata FG1000, FailureMgr | GPL-2.0-or-later in file headers [V]; repo LICENSE.md is GPL v2 text [V] | **Yes** | Yes | Yes | Files without headers: blanket GPL; "v2 only vs or-later" for header-less files is unstated (open question) |
| FG `src/Radio/itm.cpp` | Derived from public domain NTIA ITMDLL.cpp (header line 3) [V], distributed inside GPL FG | Yes | Yes | Yes | Prefer NTIA upstream for provenance |
| NTIA ITM (github NTIA/itm) | US Gov work, 17 USC 105, worldwide royalty-free grant to modify/distribute; modified works "should carry a notice"; acknowledgment requested (LICENSE.md) [V] | **Yes** | Yes | Yes | Add change notice and NTIA acknowledgment |
| Working Title mirror | MIT + "only for usage in Microsoft Flight Simulator" addendum [V] | **No** | From primary sources, not from WT code [I] | Yes (contamination caveat) | Not GPL compatible [I] |
| npm `@microsoft/msfs-sdk` | `"license": "MIT"` metadata, no LICENSE file [V] | Unresolved; treat as WT license [I] | As above | Yes | Open question |
| RTKLIB (Takasu, >= 2.4.2) | BSD-2-Clause plus a clause about bundled Windows binaries (readme.txt 104-141) [V]; <= 2.4.1 was GPLv3 [V] | **Yes** (BSD-2 is GPL compatible) [I standard] | Yes | Yes | Keep copyright notice. Has RAIM-FDE (`pntpos.c` `raim_fde` 377) and DO-229 SBAS corrections (`sbas.c` 425-896) [V] |
| RTKLIB (rtklibexplorer) | BSD-2-Clause text (license.txt) [V] | Yes | Yes | Yes | Actively maintained fork |
| GNSS-SDR | GPL-3.0-or-later (README SPDX line 3) [V] | **Only if WebGlass distribution becomes GPL-3.0** [I]. GPL-2.0-or-later code may be combined with GPL-3.0 code, but the combination is then distributed under GPL-3.0 [I standard] | Yes (ideas) | Yes | Software-defined receiver; far deeper than needed |
| GNSSTk | LGPL-3.0 (LICENSE.md) [V] | Same LGPLv3/GPLv2 problem as above: LGPLv3 is compatible with GPLv3, not GPLv2-only; with "or later" the result is GPLv3 [I] | Yes | Yes | C++ toolkit |
| laika (comma.ai) | MIT (GitHub license field) [V field only] | Yes [I] | Yes | Yes | Python GNSS processing; license file not read |
| Misc. GitHub RAIM repos (e.g. `MichaelBeechan/RAIM`, `gduenas001/RB-KF_RAIM`) | No license declared [V via search API] | **No** (no license = all rights reserved) [I] | Ideas only | Yes | Not suitable |

### 3.3 Brief survey: suitability (no deep dive)

| Project | Suitability for WebGlass (browser, TS, zero runtime deps) |
|---|---|
| RTKLIB | C. Best permissive reference for **snapshot RAIM-FDE** (chi-square residual test) and **SBAS fast/long-term/iono corrections and their degradation terms**. Port small functions, not the library [I]. |
| GNSS-SDR | Signal-level receiver (acquisition/tracking loops on IF samples). Overkill for a cockpit trainer and license-incompatible unless WebGlass moves to GPLv3 [I]. |
| NTIA ITM | The authoritative Longley-Rice implementation, public domain in the US. Point-to-point mode needs a terrain profile per path; in a browser that means DEM tiles and per-station path sampling at a few Hz at most [I]. |
| Open SBAS/RAIM references | RTKLIB is the only permissive, maintained code found that does both. Stanford's MAAST (WAAS availability, MATLAB) and ESA/UPC gLAB are known references [D] but were not inspected or license-verified here (open question). |

---

## 4. Shortcomings worth improving (training-grade gaps)

GNSS (both FG and WT):
1. **True position everywhere**: neither produces a position solution with error; both read sim truth (FG gps.cxx 340; WT GPSSat.ts 791-793) [V]. A trainer needs a position error that grows with DOP and UERE and a dead-reckoning drift after loss.
2. **No integrity math**: FG sets RAIM to 1 (gps.cxx 339); WT has DOP but no protection levels, alert limits, RAIM availability, FDE, or fault injection [V]. G1000 behaviors such as "LOI", "approach downgrade", "RAIM not available at FAF" need HPL/VPL vs HAL/VAL by phase [I].
3. **No antenna or terrain masking**: WT signal strength is zenith-angle only (2275-2283) [V]. Bank angle masking during turns and terrain masking in valleys are training-relevant [I].
4. **Static ephemeris replayed weekly** (WT 2151) [V]: availability scenarios cannot be tied to a real date unless a current almanac/ephemeris can be loaded [I].
5. **NXi wiring**: even WT's NXi ignores its own GNSS model (no `GPSSatComputer` in the package; LOI tied to GIA power, HSI.tsx 137-155; glidepath service level pinned to `DiffSolutionAcquired`, GarminGlidepathComputer.ts 171) [V].
6. **FG1000 GPS CDI**: fixed scale and hard-coded "ENR" (PFDInstrumentsController.nas 307, 376) [V]. WebGlass needs automatic DPRT/TERM/ENR/APR/LPV scaling transitions with the 1 NM / 0.3 NM / angular behavior [I].

VOR / DME / LOC / GS / markers (FG):
7. Default VOR has no cone of confusion and no error [V]; the opt-in model has a cone but a two-sine "arbitrary" error [V]. Need ground-station accuracy, cone with flag and needle behavior, TO/FROM ambiguity band [I].
8. DME: random range flicker at the edge (dme.cxx 40-41), no search/track/memory, no hold function [V].
9. LOC: constant service volume in the default model (navradio.cxx 304-329); idealized evenly spaced false courses [V]. No clearance signal, no flag on low signal, no critical-area or course-bend scenarios [I].
10. GS: false lobes at fixed 3 deg multiples in the default model (navradio.cxx 619-623); better in newnavradio (771) [V]. No below-path fly-up clearance or flag behavior near the ground [I].
11. Markers: circular volume, no HI/LO sensitivity [V].
12. Propagation: ITM exists in FG but is wired only to ATC text and off by default; nav radios use table/geometry ranges [V].

Failures and dependencies:
13. FG failures are independent booleans with no dependency graph (FailureMgr) [V]. WT has one hard-coded dependency (AHRS on magnetometer and AV1 bus) [V]. A training system needs a declarative graph: bus -> LRU (GIA, GRS/AHRS, GDC/ADC, GMU) -> function (attitude, heading, air data, GPS, NAV/COM) -> display (red X, flags, reversion) -> AFCS (mode reversion, disconnect) [I].
14. No "erroneous but valid" faults in either (bias, drift, stuck values, intermittent) except FG's property jamming [V/I]. These are what instrument-failure training needs most [I].
15. AP disconnect on AHRS/ADC failure is absent in FG1000 (button only) and not established in WT NXi [V/open].

What is worth reusing (summary) [I]:
- FG: `AbstractInstrument` serviceable+power -> operable pattern; sawtooth false-course/false-lobe functions (prefer newnavradio GS); GS local-frame geometry; AIM service-volume tables; FailureMgr trigger types (altitude, waypoint, MTBF, timeout, MCBF); pitot/static freeze-on-fail; gyro spin-down/tumble for the standby instrument. All GPL-2.0-or-later, so code ports are allowed with notices.
- WT: nothing as code. As design input: the satellite state machine, channel budget, timing tunables, prediction context, Garmin sensitivity label set, LRU init timers. Reimplement from primary sources.
- RTKLIB (BSD-2): RAIM-FDE and SBAS correction math as a permissive reference.
- NTIA ITM (public domain in the US): if terrain-aware range is wanted.

---

## 5. Open questions

1. npm `@microsoft/msfs-sdk` declares plain MIT and ships no LICENSE file; the repo LICENSE adds an MSFS-only restriction. Which governs the npm artifact? (Affects only whether reading/porting from the npm build differs from the mirror; my working assumption is "treat as restricted".)
2. Does Chris want a written clean-room protocol (who may read WT source, what notes may cross over) before any GNSS implementation work starts?
3. WebGlass's license is GPL-2.0-or-later. Is moving to GPL-3.0 ever acceptable? That is the only path to reuse GNSS-SDR or GNSSTk code.
4. fgdata files without per-file headers: GPL v2 only or v2-or-later? (FG1000 and FailureMgr files that matter here do carry "or later" headers.)
5. NXi: how is AP bank-data validity (`APNavDirector.ts` 598-600) tied to AHRS state, if at all? Not traced.
6. NXi: what do the NAV CDI flags show on VOR/LOC signal loss? Depends on MSFS SimVar behavior not in the repo.
7. Source of a current GPS almanac/ephemeris for date-specific availability (e.g. a bundled YUMA/SEM almanac, CelesTrak/USCG NAVCEN feeds) and its terms: not researched here.
8. MAAST and gLAB licenses and suitability: not verified.
9. Terrain data source for any ITM or terrain-masking feature in a browser, and its license: not researched.
10. Should WebGlass model the FG `newnavradio` behaviors (cone, lobes scaled to GS angle) or the default `navradio`? FG itself defaults to the older one (`newnavradio.cxx` 952-956).

---

## 6. What this audit does NOT establish

- It does not establish real G1000/G1000 NXi behavior. FG1000 and WT are both third-party approximations; no Garmin documentation was consulted. Garmin behavior claims here are labeled [I].
- It is not legal advice. License texts were read exactly; compatibility conclusions are standard readings marked [I]. The legal and risk call is Chris's.
- It did not run FlightGear, MSFS, or any of the code. All findings are from static reading. Runtime behavior (for example how often FG's DME edge flickers) is inferred.
- It did not read every file. FG `electrical.cxx`, `airspeed_indicator.cxx`, `altimeter.cxx`, `heading_indicator_dg.cxx`, `tacan.cxx`, `adf.cxx`, and most of WT's garminsdk were sampled or skipped. "None found" claims are grep-based over the checked-out subtrees and are scoped to those paths.
- It did not inspect the WebGlass repo or decide any design. It does not pick algorithms for WebGlass.
- It did not verify the accuracy of WT's ephemeris data, the SBAS coverage polygons in `gps_sbas.json`, or FG's service-volume tables against FAA/ICAO sources.
- It did not deep-dive RTKLIB, GNSS-SDR, ITM, or GNSSTk beyond license text and the presence of named functions.
