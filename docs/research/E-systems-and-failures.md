# Deliverable E: Aircraft systems and failure simulation

Track B research for WebGlass. Research only: no production code, no change to `src/`, `dist/` or `verification/`. The failure model in sections 6 and 7 is a proposal for the owner, not an approved design. Date: 2026-12-15.

Markers:

- **[V]** verified: read in the pinned source at the page or line given.
- **[R]** cited by WebGlass code or README at the pinned commit; the underlying manual page was not re-read for this deliverable.
- **[C]** computed or measured by me (scripts named where used).
- **[I]** inference or design proposal.
- **[U]** secondary source or search result only; not checked against the primary document.

Page references: "p." is the printed page label, "PDF" is the physical page. WebGlass code references are `file:line` at commit `3da52e71bb228b9f90a8d8bb6eee272e90d34ade` (branch `research/track-b`), whose library code equals `main` as of 2026-12-14.

Boundary kept throughout: WebGlass is an embeddable avionics component. The host supplies aircraft state (attitude, position, air data truth, electrical switch positions if it has them). WebGlass models avionics behavior and failure presentation. Nothing here proposes a flight model, aerodynamics, engine or electrical-load physics.

---

## 0. Summary

Top failure-presentation gaps in the current code [V code, I for "should"]:

1. **No electrical model and no annunciation window.** The PFD hides FG1000's `Annunciation` group (`glass-pfd.ts:81`), so LOW VOLTS, STBY BATT, LOW VACUUM and the other Nav III warnings and cautions (Nav III p.590-591) cannot be shown. The EIS writes the main bus voltage into both the M and E fields (`eis.ts:19-20`), although the POH measures them at different points (POH p.7-50). Nothing removes power from LRUs in bus order.
2. **No GPS integrity presentation.** There is no LOI, GPS INTEG OK, DR, NO GPS POSITION or yellow/amber DR data anywhere in `src/` (grep, section 4.1). GPS failure is a host recipe: post the message string and set `cdiValid: false` (README lines 301-308). Approach downgrade (APR DWNGRADE, NO GP) is not modeled.
3. **Failures are display flags, not causes.** `PfdState.failed` (`pfd-controller.ts:98-115`) has nine booleans; there is no LRU, no dependency and no cascade. A GIA failure does not take the flight director or autopilot (Nav III p.437 says it must), a magnetometer failure cannot be distinguished from an AHRS failure, and an AHRS GPS or air-data input loss changes nothing.
4. **No erroneous-but-valid faults.** Blocked pitot or static ports, a stuck or biased sensor, or a valid-looking but unusable navigation signal can only be produced by a host that computes wrong numbers itself. WebGlass has no notion of an indication that is wrong without a flag, which is what pitot-static and "strong but unreliable" training needs (IFH p.5-2 to 5-3; AIM 1-1-1, 1-1-11, 1-1-13).
5. **No scenario layer.** No timed or conditional trigger, no seed, no replay. Startup alignment (`pfd-controller.ts:124-150`) is the only scripted sequence.

The proposed model (section 6) separates LRU health, signal and environment conditions, and pilot-visible presentation, joins them with a declarative dependency graph that includes redundant (OR) paths, and emits the existing `PfdState` fields so current hosts keep working.

---

## 1. Sources

| # | Source, revision | Location | SHA-256 | Access / license |
|---|---|---|---|---|
| G3 | Garmin G1000 Pilot's Guide, Cessna Nav III, 190-00498-08 Rev. A (system software 0563.30 or later) | scratchpad `docs/navIII/190-00498-08_0A_Web.pdf` (same file as deliverable C, G3) | `4c0e6bdb875f6fad766e14871d4472e818c4dc4ad81b17d57ef3325a36cb65b4` | Garmin copyright; reading only |
| G1 | Garmin G1000 NXi Pilot's Guide, Cessna Nav III, 190-02177-00 Rev. A | scratchpad `docs/nxi-02177/190-02177-00_A.pdf` (deliverable C, G1) | `e9c3cab8b46e65511b1b8d6808594c5d54393fcc8db184691c93fa3846c34fc7` | Garmin copyright; reading only |
| P1 | Cessna Model 172S NAV III Information Manual (duplicate of the POH/AFM at issuance), Original Issue 25 Feb 2005, Revision 3, 12 Oct 2006; pages carry 172SPHAUS-00 to -04. Equipped with the KAP 140 autopilot, not the GFC 700 | https://aceshighaviation.com/wp-content/uploads/2017/03/172S-G1000-POH.pdf, retrieved 2026-12-15, scratchpad `research/e-poh/` | `2ee729856d72359d3bfa12772df9ed22c9f9b92eef73716a269ff029d57e1887` | Cessna/Textron copyright; third-party hosted copy; reading only. The cover says it "WILL NOT BE KEPT CURRENT" [V, PDF 1] |
| F1 | FAA-H-8083-15B Instrument Flying Handbook (2012) | scratchpad `docs/ifh/FAA-H-8083-15B.pdf` (deliverable D, S7) | `15cbf13fef6bf9810ad38d1f5bbff318133554a6ca118c4474bc1760ad9059d5` | US Government work [I] |
| F2 | AIM chapter 1 section 1 (HTML), index page "Effective: 7/9/2026, Change 3" | https://www.faa.gov/air_traffic/publications/atpubs/aim_html/chap1_section_1.html (deliverable C, S15) | `471cdf4b696ed24d5a8bc1e4b5cdc4ccbe5f515d79ed6c53d765fe311bc3f9c2` (HTML with site chrome) | US Government work [I] |
| W | WebGlass at `3da52e7` | this repo | git | GPL-2.0-or-later |
| A-D | Track B deliverables A to D | `docs/research/` | git | |

Not available here: the G1000 Line Maintenance Manual that WebGlass cites (`pfd-controller.ts:117`, `afcs.ts:78`, `docs/parity.md` section "From the Line Maintenance Manual"); claims taken from it are marked [R]. No GFC 700-equipped C172S POH was read; P1 is a KAP 140 airplane. RTCA DO-229 and ARINC 429 specifications are paid and were not read.

Search helpers (scratchpad `research/e-scripts/find.py`, `pages.py`) map text hits to PDF pages via form feeds in `pdftotext` output.

---

## 2. G1000 system architecture (what each LRU hosts and how they talk)

### 2.1 LRUs and data links, Nav III (G3 p.1-5, PDF 17-21) [V]

| LRU | Function | Links (as stated) |
|---|---|---|
| GDU 1040/1044B PFD, MFD | Displays, database cards | Displays to each other over HSDB (Ethernet). "Each display is also paired via an Ethernet connection with a GIA 63W" (p.2) |
| GIA 63W x2 | "main communication hub, linking all LRUs with the PFD. Each GIA 63W contains a GPS receiver, VHF COM/NAV/GS receivers, a flight director (FD) and system integration microprocessors ... GPS SBAS receiver ... The GIAs are not paired together and do not communicate with each other directly." (p.2) | HSDB to its display |
| GDC 74A ADC | Pressure altitude, airspeed, vertical speed, OAT | ARINC 429 to GIA 63W, GDU, GRS 77 (p.2) |
| GRS 77 AHRS | Attitude, heading | ARINC 429 to both GDUs and the GIA; gets magnetic field from GMU 44, air data from GDC 74A, GPS from both GIAs (p.3) |
| GMU 44 magnetometer | Magnetic field | RS-485 to the GRS 77, which also powers it (p.3) |
| GEA 71 | Engine and airframe sensors | RS-485 to both GIAs (p.2) |
| GMA 1347 audio panel | Audio, marker receiver, DISPLAY BACKUP | RS-232 to both GIAs (p.3) |
| GTX 33 | Transponder | RS-232 to both GIAs (p.3) |
| GSA 81 x3 | Roll, pitch, pitch trim servos | "interface with each GIA 63W" (p.4) |

### 2.2 NXi differences (G1 p.1-3, PDF 15-17) [V]

- PFD (GDU 1050) talks to GIA #1, MFD (GDU 1054) to GIA #2, both over HSDB; the GIA bullet also says "Each GIA 63W is paired with the PFD and MFD via HSDB connection" (p.1). The two statements read differently; treat the pairing as PFD-GIA1, MFD-GIA2 for failure purposes, matching G1 Figure 1-5 ("NAV1 and COM1 Flagged Invalid (provided by the failed PFD)", p.10) [V/I].
- GSU 75 ADAHRS combines air data and attitude in one LRU; GDC 72/74A and GRS 77/79 are optional separate units (p.1).
- GMA 1347 "communicates with the #1 GIA63(W)" only (p.2), where Nav III says both.
- ADAHRS has eight modes from the combination of GPS, magnetometer and air data (Table 1-2, p.14); AHRS has four (Figure 1-7, p.15).

### 2.3 GIA hosting, the failure-relevant facts [V]

| Function | GIA #1 | GIA #2 | Source |
|---|---|---|---|
| COM, NAV (VOR/LOC), G/S, GPS/SBAS receivers | COM1, NAV1, G/S1, GPS1 | COM2, NAV2, G/S2, GPS2 | G3 p.2, p.5; message names p.598-600 |
| Flight director | yes ("primary (#1) IAU") | no | G3 p.437; G1 p.337 |
| Autopilot and MET | both required: "Any IAU failure results in loss of the autopilot and manual electric trim" | | G3 p.437 |
| Voice and audio alerts | "provided to the G1000 by GIA 63W #1. Should this unit fail, audio and voice alerts are no longer available" | | G3 p.594; G1 p.419 |
| AHRS GPS input | primary or backup path | primary or backup path | G3 p.16, p.601 ("AHRS1 GPS - AHRS1 using backup GPS source") |
| GEA engine data, GTX, GMA | via both GIAs (Nav III) | | G3 p.2-3 |

### 2.4 What a failed link shows [V unless marked]

- Generic rule: "When an LRU or an LRU function fails, a large red 'X' is typically displayed on windows associated with the failed data" (G3 p.17, p.592; G1 p.11). Figure 1-13 (G3 p.17) maps each flag to the responsible LRUs: COM/NAV fields to GIA; air data to GDC; attitude to GRS; heading to GRS or GMU; engine fields to GEA or GIA; transponder to GTX or GIA; a database mismatch flag [V figure labels in text extraction].
- `FAILED PATH - A data path has failed.` "A data path connected to the GDU, GSD 41, or the GIA 63W has failed" (G3 p.604; G1 p.421 without GSD 41) [V].
- `XTALK ERROR - A flight display crosstalk error has occurred.` "The MFD and PFD are not communicating with each other" (G3 p.595) [V].
- `MANIFEST - <LRU> software mismatch, communication halted.` for GIA, GFC, COM, NAV, GEA, GTX, GRS, GMU, GDC, GDL, GTS (G3 p.597-602) [V]. A mismatch halts that LRU's communication, so it presents as that LRU failing [I].
- Backup paths: "The system reverts to backup paths for the AHRS, ADC, Engine/Airframe Unit, and Transponder, as required. The change to backup paths is completely automated for all LRUs and no pilot action is required." (G3 p.15; G1 p.10) and "The G1000 System alerts the pilot when backup paths are utilized by the LRUs" (G3 p.14).
- Not found: per-link failure annunciations for individual ARINC 429 or RS-232 links beyond the messages above. The guides describe effects per function, not per wire [V by search; I].

---

## 3. Electrical system, C172S Nav III (P1 Section 7 and Section 3; F1 Chapter 11)

### 3.1 Topology [V unless marked]

- 28 V DC, 60 A alternator, 24 V main battery (P1 p.7-43). "Power is supplied to most electrical circuits through two primary buses (ELECTRICAL BUS 1 and ELECTRICAL BUS 2), with an Essential Bus and a crossfeed bus connected between the two primary buses to support essential equipment." (p.7-43)
- "Each primary bus is also connected to an avionics bus through a circuit breaker and the AVIONICS BUS 1 and BUS 2 switches." (p.7-44)
- Standby battery "available to supply power to the Essential Bus in the event that alternator and main battery power sources have both failed" (p.7-44). STBY BATT switch ARM/OFF/TEST; OFF "prevents the Standby battery from charging and from automatically providing power" (p.7-49).
- Voltmeter "M BUS E": main bus measured at the WARN breaker on the crossfeed bus, essential bus measured at the NAV1 ENG breaker on the Essential bus; both turn red at or below 24.5 V (p.7-50). Ammeter "M BATT S", discharge shown amber (p.7-50).
- LOW VOLTS: red, from the alternator control unit, main bus below 24.5 V (p.7-51). The ACU can open ALT FIELD on overvoltage (p.7-51).
- PFD annunciations supported: OIL PRESSURE, LOW FUEL L/R, LOW VOLTS, HIGH VOLTS, STBY BAT, LOW VACUUM, PITCH TRIM, CO LVL HIGH (p.7-48). Garmin lists LOW VOLTS and HIGH VOLTS as warnings, STBY BATT and LOW VACUUM as cautions (G3 p.590-591).
- Dual-fed AHRS and ADC: every AHRS and ADC red X checklist says "ADC/AHRS Circuit Breakers - CHECK IN (ESS BUS and AVN BUS 1)" (P1 p.3-19, 3-20). So the AHRS and ADC are fed from the Essential bus and Avionics bus 1 [V text; I that it is diode OR-ing].
- Essential bus contents per the IFH (generic, "usually"): AHRS, ADC, PFD, NAV 1, COM 1, standby indicator light (F1 p.11-6). The POH's essential-bus measurement point "NAV1 ENG" is consistent with NAV1 (GIA 1) and engine data on that bus [I]. The exact breaker list is in P1 Figure 7-7, which is an image and was not transcribed [V that it is an image].
- Avionics bus 2 off removes (KAP 140 airplane): "KAP 140 Autopilot, COMM 2, GTX 33 Transponder, GMA 1347 Audio Panel, NAV 2, GDU 1040 MFD" (P1 p.3-16) [V]. Search results disagree for other variants [U]; a GFC 700 airplane's bus list was not verified.

### 3.2 What loses power in what order (alternator failure, P1 p.3-15 to 3-19, 3-35; F1 p.11-5 to 11-6) [V, ordering I]

| Stage | Trigger | Indications | Powered |
|---|---|---|---|
| 0 | Alternator off line (failure or ALT FIELD opened) | M BATT amps negative (amber); when main bus < 24.5 V: LOW VOLTS (red warning, aural tone inhibited on ground per G3 p.590) and M/E volts red (P1 p.7-50, 7-51) | Everything, from the main battery |
| 1 | Pilot load shed (AVIONICS BUS 1 off per HIGH VOLTS checklist; AVIONICS BUS 2 off "KEEP ON if in clouds") | MFD, NAV2, COM2, audio panel, XPDR, autopilot lost when BUS 2 off (p.3-16). Losing the MFD sends the PFD to reversionary mode (section 4.8) [I] | Main and essential buses |
| 2 | Main bus below 20 V | "the Standby Battery System will automatically supply electrical power to the Essential Bus for at least 30 minutes" (p.3-15). STBY BATT caution. "cannot provide power for transponder (XPDR) operation" (p.3-35) | Essential bus only: PFD, AHRS, ADC, NAV1/COM1 per F1 list [I for exact list] |
| 3 | Essential bus near 20 V | "At 20 Volts, the standby battery has little or no capacity remaining." (p.7-48) | Standby instruments only: vacuum attitude indicator, pneumatic airspeed and altimeter, magnetic compass (P1 p.7-11; F1 p.11-6) |

F1 gives "approximately 40 minutes" of main battery after a charging failure as a rough figure, "should not be relied upon" (p.11-5), and "approximately 19 volts" for standby battery takeover (p.11-6) where P1 says 20 V. Durations are aircraft-condition dependent; a simulator should take them as scenario parameters, not constants [I].

### 3.3 WebGlass today versus should

| Item | Today [V code] | Should [I] | Gap |
|---|---|---|---|
| Bus voltages | One `engine.volts` written to both M and E (`eis.ts:19-20`, comment "FG1000 shows the main bus on both") | Separate main and essential bus voltages and two battery currents, red at <= 24.5 V, discharge amber (P1 p.7-50) | Wrong for any electrical scenario (both read the same) |
| Annunciation window | Hidden (`glass-pfd.ts:81` lists `Annunciation`); NXi profile states Warning/Caution/Advisory CAS levels "do not apply" (`nxi/profile.ts:45`) | Warnings red with continuous tone, cautions yellow/amber with single tone, acknowledge via softkey (G3 p.589-590; G1 p.418) | No CAS at all |
| LRU power | Only whole-display power via `displayModes(backup, pfd, mfd)` (`display-backup.ts:21-26`) | Bus nodes feeding LRUs; LRU init timers on power-up (AHRS align already modeled for startup, `pfd-controller.ts:118-150`) | No partial power, no bus order |

---

## 4. Failure catalogue: authoritative indication, WebGlass today, gap

Each row: authoritative indication (sources), what WebGlass shows today (code), what it should show [I], gap.

### 4.1 GPS satellite and measurement failures

| Failure | Authoritative indication | WebGlass today | Gap |
|---|---|---|---|
| Too few satellites | `GPS NAV LOST - Loss of GPS navigation. Insufficient satellites.` (G3 p.599; G1 p.423); DR in ENR/OCN, "NO GPS POSITION" on the map in other phases (G3 p.284; G1 p.236) | Message string exists (`gps-cdi.ts:92`); host must post it | No state behind it; no DR, no NO GPS POSITION |
| Position error (FDE detects a bad satellite) | `GPS NAV LOST - ... Position error.` (G3 p.599). RAIM "second type" message: inconsistency detected (AIM 1-1-17) | String only (`gps-cdi.ts:93`) | No FDE, no excluded satellite on AUX GPS STATUS (deliverable C 3.1, README "Not ported" line 432) |
| Receiver failure | `GPS NAV LOST - ... GPS fail.`; `GPS1 SERVICE`/`GPS2 SERVICE` (G3 p.599). "No annunciation is provided for loss of GPS2." Check GPS STATUS (P1 p.4-17) | README recipe: post `gpsFail`, set `cdiValid: false` (README 307) | GPS2 loss is silent on the real system; WebGlass cannot represent GPS1 versus GPS2 at all |
| Satellite unhealthy, unflagged range error | Detected only if RAIM/FDE or SBAS catches it; otherwise wrong position without a flag [I from AIM 1-1-13 re-radiator text] | none | Needs the measurement model of deliverable C 2.3 to exist first |
| Dead reckoning | `DR` yellow (Nav III) or amber (NXi) over the aircraft symbol and on the HSI; GPS-derived data yellow/amber; CDI removed after 20 min; autopilot stays coupled up to 20 min; TAWS disabled (G3 p.78, p.284; G1 p.69, p.236). G1 p.69 and p.236 disagree on whether the CDI is removed at once (deliverable C 3.3) | Nothing (grep "DR", "dead reck" in `src/`: none) | Missing |

### 4.2 WAAS and integrity degradation

| Condition | Authoritative indication | WebGlass today | Gap |
|---|---|---|---|
| Integrity insufficient for phase | HSI `LOI` (Nav III, lower left of aircraft symbol) / `GPS LOI` (NXi, right of HSI); `INTEG OK` / `GPS INTEG OK` 5 s on recovery (G3 p.78; G1 p.69); `LOI - GPS integrity lost. Crosscheck with other NAVS.` (G3 p.599) | String `integrityLost` (`gps-cdi.ts:94`); no HSI annunciation | Missing annunciation and timing |
| RAIM not predicted for final | Approach not active, "RAIM not available from FAF to MAP", LOI on HSI (G1 p.451; G3 FAQ PDF 643) | String `raimUnavailable` (`gps-cdi.ts:96`) | No availability logic |
| LPV or L/VNAV lost (SBAS lost) | Downgrade to LNAV, `APR DWNGRADE - Approach downgraded.` "Use LNAV minima" (G1 p.420); "Vertical guidance generated by SBAS is unavailable, use LNAV only minimums" (G3 p.599); after the FAF "NO GP" replaces the glidepath diamond (G1 p.52, deliverable C 3.2). AIM 1-1-18: receivers do not "fail down" after activation; vertical flag only (deliverable C 3.2 tension) | `gpsMode` is a host string (`pfd-controller.ts:59`); a GP to LNAV/LP change after GP is latched as lost (`pfd-controller.ts:352-353`) | No service-level model; no APR DWNGRADE; no NO GP |
| Loss of GPS on approach | `ABORT APR - Loss of GPS navigation. Abort approach.` (G3 p.599; G1 p.419) | String `gpsLost` (`gps-cdi.ts:89`) | No trigger |
| WAAS NOTAM conditions | "WAAS VNAV/LPV/LP MINIMA MAY NOT BE AVBL" is predictive; in flight the avionics' indicated level governs (AIM 1-1-18) | none | Scenario parameter only; WebGlass shows what the receiver model decides |

Deliverable C section 6 proposes `GnssReceiverOutput` with `integrity`, `sbas.serviceLevel`, `hplM`, `vplM`. The annunciation logic above should read only that interface plus flight-plan phase (C section 6, last paragraph) [I].

### 4.3 Independent VOR, DME, localizer and glideslope failures

| Failure | Authoritative indication | WebGlass today | Gap |
|---|---|---|---|
| NAV receiver failed (GIA data) | Red X on the CDI "not receiving valid data from the corresponding GIA. Does not apply when the CDI is set to GPS." (G3 p.594); `NAV1 SERVICE` "receiver may still be available" (G3 p.600) | `failed.nav1/nav2` crosses the radio field (`surround.ts:95-100`) and the deviation scale (`glass-pfd.ts:231-237, 907-913`); NXi takes the CDI off (`nxi/pfd.ts:142, 164`) | Adequate for the flag; no SERVICE (degraded but working) state |
| VOR signal lost or out of range | HSI has no flag; "the course deviation bar (D-bar) ... is not shown ... The missing D-bar is considered to be the warning flag." (P1 p.4-17, 4-21); bearing pointer NO DATA (G3 p.57, 61, 62 [R]) | `cdiValid: false` removes deviation and TO/FROM, course stays (`glass-pfd.ts:910-911`); NO DATA bearings (`radio.ts:82-90`) | Matches, given a host signal model (deliverables B, D) |
| DME lost | Dashes in the DME window (NXi 190-02257-00 p.60 [R], per README line 108) | `dmeText` dashes from a failed receiver (`glass-pfd.ts:391`); distance comes from `bearings`, not a DME model (deliverable D 5.5) | DME as its own receiver (KN 63, optional, G3 p.6) has no failure input separate from NAV |
| Localizer lost | CDI removed; LOC/BC/GS revert to ROL/PIT flashing yellow (G3 p.443; deliverable D 5.5) | `afcs.ts:494-498` | Matches |
| Glideslope only | `G/S1 FAIL - G/S1 is inoperative.` / `G/S1 SERVICE` (G3 p.600; G1 p.422); GS mode reverts to PIT flashing (G3 p.443) | `gs: null` hides the diamond; `afcs.ts:537` reverts | No G/S receiver failure distinct from NAV; message not raised |
| Marker receiver | In the GMA 1347 (G3 p.3) | `marker` host string | No link to audio panel failure |

### 4.4 Strong but unreliable navigation signals

Authoritative statements [V]:

- "Pilots should disregard any navigation indication, regardless of its apparent validity, if the particular transmitter was identified by NOTAM or otherwise as unusable or inoperative." and "momentary erroneous indications ... when the primary signal generator ... is inoperative" (AIM 1-1-1).
- Identifier removal "serves as a warning to pilots that the facility is officially off the air for tune-up or repair and may be unreliable even though intermittent or constant signals are received"; T-E-S-T code during maintenance (AIM 1-1-11).
- "False glide slope signals may exist in the area of the localizer back course approach which can cause the glide slope flag alarm to disappear and present unreliable glide slope information"; false courses and reverse sensing at angles well above the path; unreliable signals outside service volume (AIM 1-1-9).
- ILS critical area interference by vehicles and aircraft; "momentary deviation to ILS course or glide slope signals" (AIM 1-1-9).
- GPS re-radiators: "unflagged, erroneous position-information output to primary flight displays ... RAIM is only partially effective against this type of disruption (effectively a 'signal spoofing')" (AIM 1-1-13).
- ADF: no flag; "a steady false bearing" with erroneous identification (AIM 1-1-2).

WebGlass today: no concept. The host can feed a wrong `cdiDots`, `gs` or position, and the PFD draws it as valid, which is the correct presentation (the avionics cannot know). What is missing [I]: (a) NAV identifier audio content (Morse ident, absent ident, T-E-S-T) so the pilot's only cue exists; `navIdent` is a switch only (`pfd-controller.ts` state `navIdent`); (b) a signal-condition layer that can make a station radiate a valid-looking but displaced, reversed or noisy course (false GS lobes and false LOC courses are already modeled in deliverable D 5.1-5.2); (c) for GNSS, an injected range bias below or above the FDE threshold so the trainer can show both "caught" (GPS NAV LOST position error) and "not caught" (silent drift) cases.

### 4.5 AHRS and magnetometer

| Failure | Authoritative indication | WebGlass today | Gap |
|---|---|---|---|
| AHRS internal sensor failure | Red X over attitude and heading (G3 p.15); "Display system is not receiving attitude information from the AHRS" (G3 p.593); POH: standby attitude indicator and compass (P1 p.3-20) | `failed.attitude` (and `heading`); attitude area black, roll scale stays (`glass-pfd.ts:374-382`); AP disconnects automatically (`afcs.ts:238`) | Flag adequate; the AHRS is not a node, so its consumers (AFCS, HSI, DR, map heading-up) are not driven from one place |
| Aligning | `AHRS ALIGN: Keep Wings Level` (G3 p.13); NXi `ADAHRS/DG ALIGN: Remain Stationary` (G1 p.8); in-flight alignment without GPS above about 200 KTAS not guaranteed (G3 p.16) | Startup only (`pfd-controller.ts:124-150`), NXi text `attMsg` (`nxi/pfd-draw.ts:38`) | No realignment after power loss; Classic text used for NXi needs checking |
| Magnetometer failure | Heading red X, attitude valid (G3 p.16); NXi: heading invalid "if the aircraft is airborne" (G1 p.16); `HDG FAULT - AHRS1 magnetometer fault has occurred.` (G3 p.601) | `failed.heading` only; README says the trainer's magnetometer failure was not checked (README 314) | No message; no on-ground/airborne distinction for NXi |
| GPS input to AHRS lost | One path: `AHRS1 GPS - AHRS1 using backup GPS source.` Both: `AHRS1 GPS - AHRS1 not receiving any GPS information.` / `operating exclusively in no-GPS mode.` AHRS continues if mag and air data valid (G3 p.16, p.601) | none | Missing; needed for correlated GPS + ADC scenarios |
| Air data input to AHRS lost | `AHRS1 TAS - AHRS1 not receiving airspeed.` No effect while GPS is valid; with GPS also lost, attitude and heading lost (G3 p.16, p.601; G1 p.16) | none | Missing cascade (section 5) |
| AHRS monitor trip with AP engaged | An annunciation "only seen when the autopilot is engaged ... possibly caused by strong turbulence ... should correct itself within a few seconds. If there is an actual failure, a red X soon appears" (G3 p.593). The label is a graphic in the PDF; its text was not extracted [V comment; label not verified] | none | Missing |
| Geographic limits | `GEO LIMITS - AHRS1 too far North/South, no magnetic compass.` Heading invalid (G3 p.601) | none | Low priority |

### 4.6 ADC and pitot-static (flagged failure versus blockage)

The training point: a flagged ADC failure shows red X; a blocked port shows wrong numbers with no flag [V for the indications below, I for "no flag" on the G1000, which no source states explicitly; the ADC computes from whatever pressure reaches it].

| Condition | Authoritative indication | WebGlass today | Gap |
|---|---|---|---|
| ADC failed | Red X on airspeed, altitude, vertical speed (G3 p.593; P1 p.3-19 "RED X - PFD AIRSPEED INDICATOR", "RED X - PFD ALTITUDE INDICATOR"); use standby instruments | `failed.airspeed/altitude/vsi` blank tapes, trends, bugs (`glass-pfd.ts:825-836`; NXi `nxi/pfd.ts:199`); AFCS air-data modes revert to PIT (`afcs.ts:527-529`) | Adequate. OAT red X not drawn (`docs/parity.md` "From the Line Maintenance Manual" row 3) |
| Pitot blocked, drain open | "static pressure equalizes on both sides of the diaphram in the ASI and the indicated airspeed slowly drops to zero" (F1 p.5-2 to 5-3) | Host must compute | No sensor-fault layer |
| Pitot and drain blocked | "the ASI operates like an altimeter as the aircraft climbs and descends" (F1 p.5-3) | Host must compute | Same |
| Static blocked | Altimeter "freeze[s] at the altitude where the blockage occurred"; VSI "continuous zero"; airspeed reads low above the blockage altitude, high below (F1 p.5-3) | Host must compute | Same |
| Alternate static in use | Altimeter slightly high, airspeed high, momentary VSI climb (F1 p.5-3); C172S: max 11 kt and under 50 ft variation (P1 p.3-30) | none | Same |
| Shared ports | Standby airspeed and altimeter "share the airplane pitot head and static ports with the GDC 74A" (P1 p.7-11) | Standby instruments are out of scope (no standby gauges) | A blockage corrupts both primary and standby; a host drawing standby gauges needs the same faulted pressures |
| Error correction lost (NXi) | `ADC1 ALT EC`, `ADC1 AS EC` "error correction is unavailable" (G1 p.419) | none | Low priority |

Proposal [I]: a small pneumatic sensor stage in WebGlass that converts host-supplied truth (pressure altitude or static pressure, calibrated or true airspeed, OAT) into the pressures the GDC sees, applies port faults (blocked with frozen pressure, blocked with drain open decaying to static with a time constant, alternate static offset), and recomputes indicated values with standard ISA and pitot relations. This is avionics sensor modeling, not a flight model: it needs no aerodynamics, only the host's air-data truth. The same faulted pressures can be exported for a host's standby gauges.

### 4.7 GIA failures

| Failure | Authoritative indication | WebGlass today | Gap |
|---|---|---|---|
| GIA 1 | COM1/NAV1 red X; GPS1 lost (AHRS uses GPS2 path, message); flight director lost; autopilot and MET lost; voice/audio alerts lost (G3 p.437, p.594, p.601) | README: set `com1` and `nav1` (README 308). AFCS unaffected unless the host also sets `faults.system` (`afcs.ts:30-35`) | FD and AP survive a GIA 1 failure in WebGlass; they must not |
| GIA 2 | COM2/NAV2 red X; GPS2 lost (silent for GPS2, P1 p.4-17); autopilot and MET lost (G3 p.437); AHRS backup GPS path message | `com2`, `nav2` | Autopilot survives; GPS2 not represented |
| GIA degraded | `GIA1 SERVICE`, `COM1 SERVICE`, `NAV1 SERVICE`, `GIA1 COOLING`, `COM1 TEMP - Reducing transmitter power` (G3 p.598-599) | none | Advisory-only states missing |
| COM tuning failure | Emergency frequency 121.500 tuned automatically; red X on the frequency depending on failure mode (G3 p.135) | Not modeled (README 114 says so) | Known gap |
| Stuck mic | Transmitter stops after 35 s; alert; COM MIC annunciator flashes (G3 p.135); `COM1 PTT` (p.599) | none | Missing |
| Audio panel failure | Fail-safe: pilot headset and mic direct to COM1, no speaker (G3 p.135); `GMA1 FAIL` (p.597) | Audio panel not ported (README 439) | Out of scope until the audio panel exists |

### 4.8 Display failures and reversion

| Condition | Authoritative indication | WebGlass today | Gap |
|---|---|---|---|
| One display fails (Nav III) | "the G1000 System automatically switches to reversionary (backup) mode"; NAV/COM functions provided to the failed display by its IAU flagged invalid; backup paths for AHRS, ADC, GEA, XPDR (G3 p.14-15) | `displayModes` sets the survivor reversionary and flags the lost side's COM/NAV (`display-backup.ts:18-26`); reversionary layout (`glass-pfd.ts:489`) | Matches for power loss. No "failed but powered" (blank or frozen screen) case where the system does not detect it and the pilot must press DISPLAY BACKUP (G3 p.15) |
| One display fails (NXi) | "the system can be manually switched to reversionary (backup) mode" (G1 p.10), wording differs from Nav III "automatically" | Same `displayModes` | Automatic versus manual for NXi is an open question |
| VNV on reversion | VPTH reverts to PIT when a display enters reversionary mode (G3 p.453) | Not modeled (README 441 lists VNV gaps) | Missing |
| Display cooling/voltage | `PFD1 COOLING`, `PFD1 VOLTAGE` dimming (G3 p.595); POH cooling advisory procedure (P1 p.3-20) | none | Low priority |
| Database mismatch | `DB MISMATCH ... Xtalk is off` (G3 p.597) | none | Low priority |

### 4.9 Electrical

See section 3. Summary gap: no buses, no LOW VOLTS/STBY BATT, wrong E BUS value, no staged loss of LRUs.

### 4.10 Data communication faults

| Fault | Authoritative indication | WebGlass today | Gap |
|---|---|---|---|
| GDU to GIA HSDB lost | That GIA's COM/NAV flagged on the remaining display (G3 p.15); `FAILED PATH` (G3 p.604) | Only via display power (`displayModes`) | No link-level fault |
| GDU to GDU HSDB lost | `XTALK ERROR` (G3 p.595) | none | Missing |
| ARINC 429 AHRS or ADC to one GDU lost | Backup path through the other units, alert "when backup paths are utilized" (G3 p.14-15); exact message per path not found | none | Model as edges with OR groups (section 6) |
| RS-485 GMU to GRS lost | Heading invalid, `HDG FAULT` (G3 p.601) [I that a link loss presents like a GMU fault] | none | Same node as magnetometer |
| RS-232 GTX lost | Transponder red X "Display is not receiving valid transponder information" (G3 p.594); `XPDR1 FAIL - There is no communication with the #1 transponder` (p.600) | No transponder failure (docs/parity.md "From the Line Maintenance Manual" row 3) | Missing |
| RS-485 GEA lost | Engine fields red X (G3 p.594; P1 p.4-12 "no red X's through ENGINE page indicators") | none | Missing |

### 4.11 Autopilot dependencies (GFC 700)

Inputs [V]: flight director in GIA 1; autopilot in the servos, flying "in response to flight director steering commands, AHRS attitude and rate information, and airspeed" (G3 p.437; G1 p.337). Mode data: ADC for ALT, VS, FLC, VNV; navigation source for GPS, VOR, LOC, BC, GS, GP (G3 p.443).

Disconnect and reversion [V]:

- Automatic disengagement: "System failure; Invalid sensor data; Inability to compute default flight director modes (FD also disengages automatically)"; red flashing AP and continuous aural until acknowledged (G3 p.468; G1 p.368 red and white).
- "The flight director is automatically disabled if the attitude information required to compute the default flight director modes becomes invalid" (G3 p.443).
- Loss of sensor (ADC) or navigation data: revert to ROL or PIT, flashing yellow, 10 s (G3 p.443).
- GIA 1 failure loses the FD; any GIA failure loses AP and MET (G3 p.437).
- AFCS status alerts (PFT, AFCS, PTCH, ROLL, PTRM ...) (G3 p.483).

WebGlass today [V]: attitude loss disconnects automatically and turns the FD off (`afcs.ts:238-242`); HDG lost reverts (`afcs.ts:462-465`); nav lost reverts (`afcs.ts:494-498`); air data lost reverts vertical (`afcs.ts:527-529`); host `faults` for servo and system faults (`afcs.ts:30-35`). Gaps [I]: GIA-to-AFCS dependency; servo power from the electrical model (`cycleServos`, `afcs.ts:145-146` exists but nothing calls it from power state); AHRS rate data and the AHRS monitor trip; DR's 20-minute coupled limit.

### 4.12 Other

- Vacuum: LOW VACUUM caution; standby AI gyro flag; "IF VACUUM POINTER IS OUT OF THE GREEN ARC ... THE STANDBY ATTITUDE INDICATOR MUST NOT BE USED" (P1 p.3-21). WebGlass draws the vacuum gauge (`eis.ts:12`) but has no LOW VACUUM annunciation.
- Transponder, engine and OAT red X: listed in section 4.10.

---

## 5. Cascades and correlated failures

Verified cascades [V, sources as cited], each needing the graph in section 6:

| Initiator | Cascade |
|---|---|
| Alternator failure | LOW VOLTS; at 20 V main bus the standby battery takes the essential bus; AVIONICS BUS 2 off removes MFD, NAV2, COM2, audio panel, XPDR, KAP 140 (P1 p.3-15 to 3-16); MFD loss gives PFD reversionary (G3 p.14) [I for the link]; XPDR not powered from the standby battery (P1 p.3-35); battery exhaustion leaves standby instruments only (F1 p.11-6) |
| GPS lost (both receivers) | DR or NO GPS POSITION (G3 p.284); AHRS "no-GPS" mode, messages (G3 p.16, 601); TAWS disabled in DR (G3 p.284); AP coupled up to 20 min in DR (G3 p.284) |
| GPS lost, then air data lost | AHRS loses attitude and heading: "Invalid/unavailable airspeed data in addition to GPS failure results in loss of all attitude and heading information." (G3 p.16) then automatic AP disconnect (G3 p.468) |
| Magnetometer lost | Heading red X; AHRS no-mag mode; HDG mode reverts (G3 p.16, 443); DR loses heading input, DR position "should not be used" (G3 p.284) |
| GIA 1 lost | COM1/NAV1/G/S1/GPS1 lost; FD lost; AP and MET lost; aural alerts lost; AHRS on backup GPS path (G3 p.437, 594, 601) |
| PFD lost | Auto reversion on MFD; NAV1/COM1 flagged (Nav III pairing) (G3 p.14-15) |
| Pitot icing (pitot heat off or failed) | ASI decays (drain open) or acts as altimeter; AHRS TAS input wrong but not flagged [I]; FLC flies a wrong speed [I]; standby ASI shares the pitot (P1 p.7-11) |
| Static icing | Altimeter frozen, VSI zero; ALT and VNV hold a wrong altitude without flag [I]; standby altimeter also frozen |

Correlated (common-cause) cases a scenario engine should express [I]: one ionospheric event that removes SBAS for both GPS receivers; a single icing condition that blocks both static ports; an electrical bus that takes several LRUs at once; a GIA that takes four receivers at once. These are the reason failures need causes rather than per-flag booleans.

---

## 6. Proposed failure model [I]

### 6.1 Three layers

1. **LRU health** (component state, set by an instructor or a scenario): per LRU or sub-function, `ok | degraded | failed | off`, plus optional erroneous-output modes `stuck | bias | drift | noise | intermittent | frozen`. Examples: `gia1`, `gia1.com`, `gia1.nav`, `gia1.gs`, `gia1.gps`, `gia1.fd`, `grs`, `gmu`, `gdc`, `gea`, `gtx`, `gma`, `pfd`, `mfd`, `servo.pitch`, links (`hsdb.pfd-gia1`, `a429.grs-pfd` ...), buses (`bus.main`, `bus.ess`, `bus.avn1`, `bus.avn2`), `alternator`, `battery.main`, `battery.stby`, `vacuum`.
2. **Signal and environment conditions** (outside the airplane, or physical inputs): GNSS constellation and SBAS state (deliverable C provider), VOR/DME/ILS station status and radiated faults (deliverable D model), NOTAM-style facility states (unusable, identifier removed, TEST), pitot/static port states, icing, magnetic anomaly. These do not fail LRUs; they make LRU outputs wrong or invalid through physics or receiver logic.
3. **Pilot-visible presentation** (derived, never set directly by a scenario): red X flags, CDI validity, annunciations (LOI, DR, INTEG OK, NO GP), CAS warnings and cautions, alert messages, AFCS reversion inputs, EIS values, reversionary mode. This layer produces today's `PfdState.failed`, `cdiValid`, `gs`, `alerts`, `gpsMode`, `reversionary` and AFCS `faults`, so existing hosts and displays need no change.

Hosts that already model failures keep setting `PfdState` directly; the model is an optional producer of those fields, in a separate export (for example `webglass/systems`, never imported by the displays, like `webglass/navdata`).

### 6.2 Dependency graph (C172S Nav III, first cut)

Nodes are functions; an edge means "requires". `any(...)` is a redundant group (one healthy member suffices). Bus membership for GFC 700 airplanes is unverified (section 3.1) and must be data, not code.

```
alternator, battery.main          -> bus.main = any(alternator, battery.main)
bus.ess   = any(bus.main, battery.stby[armed])         (P1 p.7-44, 7-49)
bus.avn1  = bus.main & switch.avn1 ; bus.avn2 = bus.main & switch.avn2   (P1 p.7-44)
pfd, gia1, gea, nav1/com1    <- bus.ess               (F1 p.11-6; P1 p.7-50 [I])
grs, gdc                      <- any(bus.ess, bus.avn1) (P1 p.3-19, 3-20)
mfd, gia2, gma, gtx, servos   <- bus.avn2              (P1 p.3-16, KAP 140 airplane)
gmu                           <- grs (power and RS-485)  (G3 p.3)
gps1 <- gia1 ; gps2 <- gia2 ; nav1, gs1, com1 <- gia1 ; nav2, gs2, com2 <- gia2
pfd.navcom1 <- hsdb(pfd, gia1) ; mfd.navcom2 <- hsdb(mfd, gia2)   (G3 p.15)
ahrs.gps  = any(gps1, gps2)                            (G3 p.16)
attitude  = grs & (ahrs.gps | gdc)                      (G3 p.16, Figure 1-12)
heading   = attitude & gmu & airborne-rule             (G3 p.16; G1 p.16 for NXi on ground)
airdata   = gdc & pitot/static (wrong-but-valid if blocked)
fd        = gia1 & attitude                            (G3 p.437, 443)
ap        = fd & gia1 & gia2 & servos & bus(servos)    (G3 p.437)
gpsnav    = any(gps1, gps2) & integrity(phase)          (deliverable C)
dr        = !gpsnav & phase in {ENR, OCN} & lastFix    (G3 p.284)
voice     = gia1                                       (G3 p.594)
display-reversion = !pfd | !mfd | displayBackup        (G3 p.14-15)
```

### 6.3 Propagation semantics

- Evaluate in topological order every step; the graph is acyclic by construction (AHRS GPS input and GPS do not feed back) [I].
- Each node yields `{ state: ok | degraded | invalid | off, why: NodeId[] }`. `why` keeps the root causes so a message can name the right LRU and a test can assert the cause chain.
- Redundant groups produce `degraded` when some members are lost (for example AHRS on its backup GPS path, which is exactly when Garmin posts a message, G3 p.601).
- Timing lives in nodes, not edges: power-up initialization (AHRS 40 to 60 s [R]), alignment restarts, debounce for integrity (deliverable C 3.3 proposes LOI debounce under the TTA), INTEG OK 5 s, DR 20 min CDI timeout, stuck-mic 35 s, AP disconnect latch until acknowledged.
- Erroneous-output modes act on values, not validity: `stuck` holds the last value, `bias` adds an offset, `drift` adds a ramp, `noise` adds seeded noise, `frozen` stops updating while staying valid. Presentation stays "valid" unless a monitor in the model would catch it (for example AHRS monitor with AP engaged, FDE for a GNSS range bias).
- Presentation rules are a table from node states to the existing fields, each row citing its page (sections 4.1 to 4.11), so the table doubles as the test oracle.

### 6.4 Testability in isolation

- The graph evaluator is a pure function `evaluate(graph, health, conditions, prev, dtS) -> { nodes, presentation }` with no DOM, no clock, no globals. Time is the caller's `dtS`.
- Unit tests per presentation row, citing the page (for example "magnetometer failed, airborne: heading invalid, attitude valid, HDG FAULT message, HDG mode reverts").
- Property tests: monotonicity (failing an additional LRU never makes a flag go valid, except for explicit backup-path rows); idempotence (same inputs, same outputs); every flag has a non-empty `why`.
- Cascade tests: the table in section 5 as end-to-end cases on the graph plus `Afcs.update`.
- Cost: a 60-node random graph with AND/OR inputs evaluated in about 0.9 us per step and 200 nodes in about 3.1 us in Node 26.15 on this desktop, measured while a browser benchmark ran on the same machine [C, `scratchpad/research/f-scripts/graph-bench.mjs`]. Negligible against a 16.7 ms frame (deliverable F section 1).

---

## 7. Deterministic instructor scenarios [I]

Requirements: scripted; time-, condition- or event-triggered; reproducible from a seed; replayable; no wall clock inside the model.

```ts
// Proposal only. Lives in the optional systems export; displays never import it.
type NodeId = string;                       // "gia1", "gmu", "port.static", "station.KPHX-ILS-08.gs" ...
type Fault =
  | { mode: "fail" | "off" | "degraded" }
  | { mode: "stuck" | "frozen" }
  | { mode: "bias"; value: number } | { mode: "drift"; perSecond: number }
  | { mode: "noise"; sigma: number } | { mode: "intermittent"; meanOnS: number; meanOffS: number };

type Condition =                             // evaluated on host state + model state, never on wall time
  | { simTimeS: number }
  | { phase: "DPRT" | "TERM" | "ENR" | "OCN" | "APR" | "MAPR" }
  | { altitudeFt: { above?: number; below?: number } }
  | { withinNm: { fix: string; nm: number } } | { pastFix: string }
  | { afcs: { ap?: boolean; mode?: string } }
  | { node: NodeId; state: "ok" | "degraded" | "invalid" | "off" }
  | { all: Condition[] } | { any: Condition[] };

interface Step {
  id: string;
  when: Condition;
  holdS?: number;                              // condition must hold this long
  delayS?: number | { min: number; max: number }; // random delays drawn from the scenario seed
  probability?: number;                        // drawn from the seed
  do: Array<{ set: NodeId; fault: Fault } | { clear: NodeId } | { condition: string; value: unknown } | { message: string }>;
  once?: boolean;                              // default true
}

interface Scenario { id: string; title: string; seed: number; aircraft: "C172S-NAV3" | "C172S-NXI"; steps: Step[] }

interface SystemsModel {
  load(s: Scenario): void;
  step(host: HostState, dtS: number): Presentation;     // HostState: what the host already supplies
  inject(id: NodeId, fault: Fault): void;               // instructor station, logged as an event at sim time
  clear(id?: NodeId): void;                             // repair one or all
  snapshot(): Uint8Array; restore(s: Uint8Array): void; // pause, rewind, branch
  events(): ReadonlyArray<{ t: number; kind: string; detail: unknown }>; // replay log
}
```

Determinism rules [I]:

- One seeded PRNG per scenario, split per step by step id (so adding a step does not shift other steps' draws). A small counter-based generator written in-repo (no dependency).
- Simulation time only: `dtS` from the host; no `Date.now()` or `performance.now()` in the model. The existing `Afcs` already takes the host clock (`afcs.ts:214-215`).
- Replay = scenario + seed + recorded host inputs + instructor events. A replay test asserts identical `Presentation` sequences.
- Stable iteration order (graph topological order, then step order) so two browsers produce the same trace.
- Existing FlightGear FailureMgr trigger types (altitude band, waypoint proximity, MTBF, timeout, MCBF) are GPL-2.0-or-later and may be ported with notices (deliverable A 2.8), which keeps the trigger vocabulary close to FG1000's lineage.

---

## 8. Integration with today's API [I]

- Output compatibility: `Presentation` maps onto `PfdState.failed` (nine flags), `cdiValid`, `gs`, `gpsMode`, `alerts`, `reversionary`, `engine.volts` (to be split M/E), and `AfcsInput.faults`. A host calls `model.step()` then spreads the result into `pfd.set()` and `afcs.update()`.
- New display work needed, in order of training value: CAS annunciation window (Classic group exists in FG1000 art and is hidden today, `glass-pfd.ts:81`); HSI LOI/INTEG OK/DR annunciations; DR yellow/amber data; NO GP; split M/E bus volts; transponder, engine and OAT red X.
- New inputs the host may supply (all optional): switch positions (MASTER, AVIONICS 1/2, STBY BATT), pitot heat, alternate static, air-data truth in pressure terms.

---

## 9. What this does not establish

- Real G1000 or NXi behavior beyond the pages cited. Annunciation labels that are graphics in the PDFs (for example the AHRS monitor annunciation on G3 p.593) were not read as text.
- The C172S GFC 700 bus distribution. P1 is a 2006 KAP 140 Information Manual, not kept current; Figure 7-7 (schematic) is an image and was not transcribed.
- Per-link ARINC 429 or RS-232 failure behavior; no Garmin installation manual was read.
- Timing for LOI, downgrade, AHRS realignment in flight, or backup-path switching.
- Whether the G1000 flags any pitot-static blockage (no source says it does; the "no flag" reading is inference).
- Durations of battery endurance for a particular airplane.
- It is not legal advice; Garmin and Cessna documents were read for reference only and no text, art or tables were copied beyond short quotations.

## 10. Open questions

1. GFC 700 C172S bus list (which avionics bus feeds the servos, GIA 2, MFD): is a current POH or wiring diagram available to the owner?
2. NXi display failure: automatic or manual reversion (G1 p.10 versus G3 p.14)?
3. DR CDI on the NXi: removed at once (G1 p.69) or after 20 minutes (G1 p.236)? (Same question as deliverable C 8.4.)
4. Should WebGlass own the pneumatic sensor stage (section 4.6) or leave blockages entirely to hosts?
5. Should the CAS window and its aural tones be in scope for the Classic PFD (FG1000 art exists) and the NXi PFD (needs new art; visual direction from the owner first, per CLAUDE.md)?
6. Priority order for implementation: proposed electrical + CAS, then GIA/AFCS dependency, then GPS integrity presentation (needs deliverable C's provider), then pitot-static, then scenarios.
