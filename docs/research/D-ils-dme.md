# Deliverable D: ILS and DME

Track B research for WebGlass (optional `webglass/environment`). Research only: the WebGlass repo was not changed, no organization was contacted, no account was created, nothing was bought.
Date of research and of every retrieval below: 2026-12-15.

Legend:

- **[V]** verified: I read the primary text or counted the data myself; page, field or line given.
- **[I]** inference: my reading, derivation or judgment. Treat as a hypothesis.
- **[D]** from a secondary description that I did not confirm against the primary text.
- **[A]** a WebGlass approximation I propose. Not specified by any source.

Working files (scratchpad, not the repo), under `C:\Users\Chris\AppData\Local\Temp\claude\4b4ee746dcf2eca2\3721ad17-ff5a-48be-8f26-409daf3514a7\scratchpad\research\`:
sources in `ils-dme\{nasr,cifp,aim,o6750,dsb}\`; scripts and their outputs in `ils-dme-scripts\` (`ils_evidence.py`, `dme_coloc.py`, `rmk_parse.py`, `tch_check.py`, `ils_evidence.out`; `model.mjs`, `model.out`).

## 0. Summary

- **NASR has the transmitter geometry, not the course geometry.** ILS_BASE gives the localizer antenna position and elevation, approach bearing and back-course status; ILS_GS the GS antenna position, elevation and angle; ILS_DME the DME antenna and channel; ILS_MKR the markers. The CSV export has **no course width, no antenna distances from the runway, no ILS TCH** [V]. The only TCH in NASR (APT_RWY_END `THR_CROSSING_HGT`) is the **visual** glide path TCH (APT layout p. "THR_CROSSING_HGT") [V].
- **The CIFP adds what NASR lacks**: localizer width (1,278 of 1,278 PI records), ILS TCH, GS angle, GS elevation, localizer position relative to the runway end (1,142 with GS fields) [V]. It covers 1,234 of 1,554 NASR systems [V].
- **The data are internally consistent enough to separate transmitter from runway geometry**: implied course width at threshold from CIFP width and distance has median 700 ft, 1,015 of 1,224 within 650 to 750 ft [V]; GS antenna along/offset from the threshold p5/50/95 = 798/1,024/1,234 ft and 250/400/501 ft, matching AIM (750 to 1,250 ft, 250 to 650 ft) [V]; the GS cone from the antenna reproduces the CIFP TCH with median error 2.0 ft (776 of 1,142 within 3 ft) [V]; frequency to DME channel pairing matches for 2,024 of 2,024 NASR ILS and VOR/TACAN rows [V].
- **False glideslopes:** the requested "6 and 9 degree" oracle is only half right. A null-reference image model gives the on-course null at theta, a **carrier null (flag) near 2 theta**, a **reversed-sense false path near 3 theta**, and a normal-sense one near 5 theta [I, derived]. Dutch Safety Board flight measurements found reversal "always" at 9 degrees and "sometimes" at 6, varying by array type [V, DSB 2014 pp. 8, 43-47]. The IFH says the lowest false course is at "approximately 9 to 12 degrees" [V].
- **Localizer false courses are not specified anywhere public for FAA arrays.** FAA tolerances require clearance (no reversal) to 35 degrees; current unidirectional arrays give no usable back course and about 26 dB front-to-back [V, 6750.16E pp. 1-4, 2-5]. FlightGear's evenly spaced sawtooth has no source. Propose no default false courses; scenario-injected ones instead [A].
- **Garmin**: the guides give GS display gating (ILS tuned and heading within 107 degrees of course), NO GS, NO GP, DME window with NAV1/NAV2/HOLD and dashes when invalid, marker colors, LOC capture inhibit beyond 105 degrees, the 1-dot arm/capture rule, BC rules, and mode reversion with flashing yellow annunciation. They **do not** give a numeric GS capture criterion or GS-only failure behavior [V].
- **Current WebGlass** displays a DME distance that is the horizontal great-circle distance to the nearest VOR on the frequency, with no signal model, no slant range, no ILS DME and no HOLD (`src/radio.ts` 27-44, `src/glass-pfd.ts` 391, `src/pfd-controller.ts` 195) [V]. That conflicts with the requirement "never report a geometric distance without a usable DME signal".
- **Cost**: the proposed models cost about 0.7 microseconds per full LOC+GS+DME+3-marker update in Node 26 on this machine [V, `model.out`].

## 1. Sources

| # | Source (revision) | URL / location | Access, cost | SHA-256 |
|---|---|---|---|---|
| S1 | FAA NASR CSV, cycle 2026-11-26 (`26_Nov_2026_CSV.zip`) | FAA NASR subscription (file already in scratchpad) | Public, free | `a533327422b14975c7b6a0987df4071cb8615351335e6a7bcf1a24d3b1daaa5e` (from Deliverable B) |
| S1a | `ILS DATA LAYOUT.pdf`, "Information effective date 8/07/2025" | inside S1 | | `b735d3618dbf4f95c90a0ec9884d9a791be481a6426c55fdb1c0d5d9bb2499dd` |
| S1b | `ILS_BASE.csv` / `ILS_GS.csv` / `ILS_DME.csv` / `ILS_MKR.csv` / `ILS_RMK.csv` | inside S1 | | see note below table |
| S1c | `APT DATA LAYOUT.pdf` (eff. 09/03/2026), `APT_RWY_END.csv` | inside S1 | | `c6c4240dd96864e854f76a0d0fd836ecf8bf137cf54518d37375f8287cc1318a`, `4a981ea9782856808633221b924c7b8cd8d4652c6a6d462886cf897b801f64af` |
| S2 | FAA CIFP, volume 2612, effective 26 Nov 2026 to 24 Dec 2026 (`CIFP_261126.zip`; `FAACIFP18`, ARINC 424-18) | https://aeronav.faa.gov/Upload_313-d/cifp/CIFP_261126.zip | Public, free; the Readme (p.1) says a downloader agrees to an error-notification "Customer Agreement" | zip `9bf85e1d01882b215b0d4b0e3ed3c056034d24f453c8cbf9554aa84337ea8e64`; `FAACIFP18` `ef86afced999a8a335129abeafcc40508d0479b9d543bb4a80715e939a680269`; Readme `d1a5caa32b98250e26c4059ca1d827c3af33065b06da8a0620ef3256d0da6210` |
| S3 | AIM, chapter 1 section 1 (HTML; AIM index shows "Change 3", date 7/9/2026) | https://www.faa.gov/air_traffic/publications/atpubs/aim_html/chap1_section_1.html | Public, free | `471cdf4b696ed24d5a8bc1e4b5cdc4ccbe5f515d79ed6c53d765fe311bc3f9c2` (HTML includes site chrome) |
| S4 | FAA Order 6750.16E, Siting Criteria for ILS (4/10/2014) | https://www.faa.gov/documentLibrary/media/Order/FINAL_SIGNED_Order_6750_16E_ILS_Siting_Criteria_06-09-2014_for_Web_posting%5B1%5D.pdf | Public, free | `0385e14d530ea139f2954e0306040c4ae4d75cd6d08f040d7376b230aa55d99e` |
| S5 | FAA Order 8200.1D with CHG 1 and 2 (USSFIM; chapter 15 pages dated 04/15/2015) | https://www.faa.gov/documentLibrary/media/Order/8200.1D_CHG_1_2_(Final).pdf | Public, free | `c69268f5d12c8b356b5416c8cb18cd0a97a176a0b882969df5408a66cc252695` (Deliverable B copy) |
| S6 | FAA Order 6050.32B with CHG 1-3 (frequency pairing, App. 3 Fig. 1a/1b) | https://www.faa.gov/documentLibrary/media/Order/6050.32B_with_Changes_1_2_3.pdf | Public, free | `1e5c1cdde0f139f69e22733ecca79d6df7a0c070f38a6788cb5a65774474ed96` (Deliverable B copy) |
| S7 | FAA-H-8083-15B Instrument Flying Handbook | (scratchpad `docs\ifh`) | Public, free | `15cbf13fef6bf9810ad38d1f5bbff318133554a6ca118c4474bc1760ad9059d5` |
| S8 | Dutch Safety Board, "Pitch-up Upsets due to ILS False Glide Slope" (The Hague, June 2014) | https://skybrary.aero/sites/default/files/bookshelf/3452.pdf (also hosted by ICAO) | Public, free | `8e840f396c6e8629cb5127de53a22dec5c6cd3d1f5101f5e8021b903be50171d` |
| S9 | Garmin G1000 Pilot's Guide for Cessna Nav III, 190-00498-08 Rev. A | (scratchpad `docs\navIII`) | Public download | `4c0e6bdb875f6fad766e14871d4472e818c4dc4ad81b17d57ef3325a36cb65b4` |
| S10 | Garmin G1000 NXi Pilot's Guide for the Cessna Nav III, 190-02177-00 Rev. A | (scratchpad `docs\nxi-02177`) | Public download | `e9c3cab8b46e65511b1b8d6808594c5d54393fcc8db184691c93fa3846c34fc7` |
| S11 | ICAO Annex 10 Vol. I, Radio Navigation Aids, 8th ed. July 2023 | https://store.icao.int/en/annexes/annex-10 | **Not public.** USD 630.00; Amendment 94 USD 55.00, Amendment 95 USD 95.00 (store page read 2026-12-15) [V] | not obtained |
| S12 | FlightGear `navradio.cxx`, `newnavradio.cxx`, `dme.cxx`, `marker_beacon.cxx`; fgdata FG1000 `GFC700*.xml` (commit `6871bfba`) | Deliverable A; scratchpad `research\{flightgear,fgdata}` | GPL-2.0-or-later | per Deliverable A |

Note on S1b hashes: `ILS_BASE.csv` `9c0c2468db55e12e206f6001198036d977cee68c4ad6358a35afd7bff6ab87b8`; `ILS_GS.csv` `15bd9fb6635217e18b410f14f7c4fd1ee633754cf7df63cf45a38bc1b7bd1e4e`; `ILS_DME.csv` `04245b4aacbba5fbd118f0b26ec7b72084fda4bd4f132a3b41bd06effb88e384`; `ILS_MKR.csv` `2342577a53faa6cef8522bc2408c9bf14f48221c10009944db97622f0c48be2b`; `ILS_RMK.csv` `dede67098eb443d6dca6cccf28cd4e63c37c34ad24fd118d4fa9cc37c29b58f9`; `NAV_BASE.csv` `49e032debe9918c2358357763ca09d5e734b304161aefa483dcff8f0a7fa3e5e` (same as Deliverable B).

ARINC 424 itself (the CIFP field definitions) is a paid ARINC/SAE standard and was not consulted; the CIFP column positions below were decoded from the data and match the field values (e.g. KDEN I-ACX bearing 172.5, width 3.08, TCH 55) [V for values, D for official field names].

## 2. Data

### 2.1 NASR ILS files (cycle 2026-11-26), per `ILS DATA LAYOUT.pdf`

All counts from `ils_evidence.py` over every row [V].

| File, rows | Field (layout wording) | Coverage and values | Use |
|---|---|---|---|
| ILS_BASE 1,554 | `SYSTEM_TYPE_CODE` | LD (ILS/DME) 796, LS (ILS) 492, LE (LOC/DME) 109, LG (LOC/GS) 88, LC (LOC) 43, DD (LDA/DME) 23, LA (LDA) 2, SF (SDF) 1 | system composition |
| | `COMPONENT_STATUS` (of the localizer) | OPERATIONAL IFR 1,250, OPERATIONAL RESTRICTED 302, SHUTDOWN 2 | failure/availability |
| | `CATEGORY` | I 1,319, III 75, IIIB 54, II 41, blank 65 | |
| | `APCH_BEAR` "ILS Approach Bearing in Degrees Magnetic", `MAG_VAR`, `MAG_VAR_HEMIS` | 1,554/1,554, two decimals | **localizer course** (true = magnetic plus variation) |
| | `LAT/LONG_DECIMAL` "Localizer Antenna" | 1,554/1,554 | **transmitter position** |
| | `SITE_ELEVATION` "Site Elevation of Localizer Antenna in Tenth of a Foot (MSL)" | 1,554/1,554; values are feet with one decimal (e.g. 606.3) [I, same as Deliverable B for NAV] | |
| | `LOC_FREQ` | 108.30 to 111.95; 1,229 on odd tenths, 325 on x.x5 | pairing |
| | `BK_COURSE_STATUS_CODE` N no restrictions / R restricted / U unusable / Y usable | blank 1,206, N 138, U 129, Y 53, R 28 | **back course existence** |
| | `RWY_LEN`, `RWY_WIDTH` | 1,554/1,554 | |
| ILS_GS 1,380 | `LAT/LONG_DECIMAL` "Glide Slope Transmitter Antenna"; `SITE_ELEVATION` | 1,380/1,380 | **GS antenna** |
| | `G_S_ANGLE` | 3.00 on 1,252; range 2.05 to 4.20; 48 above 3, 80 below | published angle |
| | `G_S_TYPE_CODE` | GS 1,329, GD 51 (layout lists the long names "GLIDE SLOPE", "GLIDE SLOPE/DME"; data uses codes) | |
| | `COMPONENT_STATUS` | OPERATIONAL IFR 1,277, RESTRICTED 103 | independent GS failure/restriction |
| ILS_DME 926 | `LAT/LONG_DECIMAL` "DME Transponder Antenna"; `SITE_ELEVATION`; `CHANNEL` | 926/926; channels X 657, Y 269 | **DME antenna, channel** |
| ILS_MKR 383 | `ILS_COMP_TYPE_CODE` | OM 264, IM 106, MM 13 | |
| | `MKR_FAC_TYPE_CODE` | M 203, MR (marker/NDB) 174, R (NDB only) 5, MC 1 | 5 "R" rows are not markers |
| | position, `SITE_ELEVATION` | 383 / 378 | marker centre |
| | `COMPONENT_STATUS` | IFR 379, SHUTDOWN 3, RESTRICTED 1 | |
| ILS_RMK 3,049 | `TAB_NAME`, `ILS_COMP_TYPE_CODE`, `REF_COL_NAME`, `REMARK` | see 2.3 | restrictions |

Cross-file composition [V]: LD 794 have both GS and DME rows; LS 491 have GS only; LE 108 DME only; LG 88 GS only; DD 17 DME only, 6 both.

**Missing from the NASR CSV** [V by layout and header]: localizer course width, localizer and GS distances from the runway ends, ILS TCH, antenna heights above ground, transmitter power, marker orientation and power, any coverage or ESV data, any glide slope array type (null reference, sideband, capture effect, end-fire). `ILS_RMK.REF_COL_NAME` values `CRS_WIDTH` (1), `DIST_FRM_AER` (2) and `DIST_DIR_SOURCE_CODE` (29) show that NASR holds such columns internally but the CSV does not export them [V names; I meaning]. The legacy ILS.txt carried course width and distances [D, not re-checked].

### 2.2 CIFP (FAACIFP18, volume 2612)

PI (localizer and glide slope) primary records: **1,278 at 836 airports** [V]. Decoded columns (ARINC 424-18 positions as decoded, KDEN I-ACX as example): 14-17 ident, 18 ILS category (1: 930, 3: 125, 0: 123, 2: 83, A: 13, L: 4; meanings per ARINC 5.80 [D]), 23-27 frequency, 28-32 runway, 33-51 LOC position, 52-55 LOC bearing (tenths, magnetic), 56-74 GS position, 75-78 LOC position from the runway end (ft), 79 its reference (blank 1,224, "-" 53, "+" 1), 80-83 GS position from threshold (ft), **84-87 localizer width (hundredths)**, 88-90 GS angle, 91-95 station declination, **96-97 TCH (ft)**, 98-102 GS elevation [V values].

| Field | Populated | Values [V] |
|---|---|---|
| LOC width | 1,278 | min 2.36, p5 3.08, median 4.74, p95 6.00, max 6.52; 1 above 6.0, 17 below 3.0 |
| GS angle, GS position, GS elevation, TCH | 1,142 each | angle 3.00 on 1,070; TCH 20 to 80 ft, median 54, mode 55 (232) |
| LOC bearing, declination, LOC position | 1,278 | |

What the CIFP adds over NASR: course width, ILS TCH, positions relative to the runway, a second independent source for GS angle and antenna positions, and runway threshold records (PG: threshold position, elevation, displaced threshold, TCH) [V]. What it lacks: markers (0 PM records), back-course status, restrictions, ILS/DME bias (cols 86-87 blank on all 926 ILS/DME D records) [V]. The Readme says PI records are added "only for those procedures that are included in the CIFP" and approaches are coded "Category 1 only" (Readme p.4) [V]; 320 NASR systems have no PI record (LS 116, LD 89, LG 64, LE 23, LC 15, DD 11, LA 1, SF 1) [V].

### 2.3 ILS remarks (restrictions), ILS_RMK

578 remarks contain UNUSBL/UNUSABLE; subjects LOC 280, DME 122, GS 103, LOC BC 27, other 46 [V]. A simple grammar parses 517 (89%) [V, `rmk_parse.py`]. Clause kinds: "BYD n DEG(S) LEFT|RIGHT OF CRS" 399, altitude (BLO/ABV n FT) 113, "BYD n NM" 91, "WI n NM" (near field) 48 [V].

- LOC angular limits: 229 clauses, 3 to 34 degrees, median 20; **all below 35**, i.e. inside the AIM clearance sector [V]. GS angular limits: 51, 3 to 7 degrees (inside the 8 degree GS sector) [V]. DME: 87, median 25 [V].
- Other categories (regex, overlapping) [V]: classification code 1,239 (IE 403, IT 199, IA 179, IB 163, IIIE 121, IIE 93, ...); "unmonitored" 342; autopilot-coupled restrictions ("AUTOPILOT CPD APCHS NA BLW 590 FT DUE TO RATE OF CHG/REVERSAL") within 164 roughness/bend/coupled remarks; critical-area 7; reverse sensing 1 ("ASE PKN: 6.00 REVERSE SENSING."); TCH 3.

As with VOR (Deliverable B), the remarks are the only machine-usable negative evidence, they are flight-inspection envelopes, not signal contours [I].

### 2.4 Transmitter versus runway geometry

Fields that separate them [V]: NASR LOC antenna, GS antenna, DME antenna, marker positions and elevations (transmitters); NASR APT_RWY_END runway end, displaced threshold, TDZ elevation; CIFP PG threshold and PI relative distances (runway); CIFP/NASR course bearing (facility, not runway: offset LOCs and LDAs differ).

Checks, all [V] (`ils_evidence.py`, `tch_check.py`):

- LOC antenna versus the NASR runway: beyond the far end 1,492 of 1,546; within the runway 48; before the threshold 6. Lateral offset over 50 ft: 64 (29 of them LS/LD); over 500 ft: 15 (DD 11, LD 2, LG 2).
- GS antenna from the threshold along/abeam: p5/50/95 = 798/1,024/1,234 ft and 250/400/501 ft (n 1,377). AIM: "between 750 feet and 1,250 feet ... offset 250 to 650 feet"; 6750.16E p.3-1: preferred offset 400 ft.
- DME antenna: within 500 ft of the LOC antenna for 752 of 926; more than 2,000 ft away for 153; within 500 ft of the GS for 30 [V, `dme_coloc.py`]. So "ILS DME distance" is mostly distance to the localizer site, not the threshold.
- Course width at threshold, 2 d tan(w/2) with d = runway length minus displacement plus CIFP LOC position: p5/25/50/75/95 = 571/698/700/700/709 ft, 1,015 of 1,224 within 650-750 ft; 248 have width 6.00, 148 of them below 650 ft (consistent with the 6 degree cap) [V].
- TCH from the GS antenna geometry: tan(theta) times the slant horizontal distance from the GS antenna to the threshold plus (GS elevation minus threshold elevation) matches CIFP TCH with median 2.0 ft, p90 5.4 ft (776 of 1,142 within 3 ft); the along-track-only straight line gives median 3.6 ft [V]. The antenna is the cone apex; the published path is not a line from the threshold [I].

## 3. Authoritative specifications (public)

**ICAO Annex 10 Vol. I** is not public (USD 630, S11). Numbers commonly attributed to it (localizer coverage 25 NM within 10 degrees and 17 NM within 35, GS coverage to 1.75 theta, GS DDM 0.0875 at 0.12 theta) are [D] only. The FAA documents below cover what WebGlass needs for US facilities.

**AIM 1-1-9, ILS (S3)** [V]:
- Localizer 108.10 to 111.95 MHz; "adjusted for a course width (full scale fly-left to a full scale fly-right) of 700 feet at the runway threshold."
- Coverage: "from a distance of 18 NM from the antenna between an altitude of 1,000 feet above the highest terrain along the course line and 4,500 feet above the elevation of the antenna site"; off-course indications "to 10 degrees either side of the course along a radius of 18 NM" and "from 10 to 35 degrees ... along a radius of 10 NM". "Unreliable signals may be received outside of these areas." Charted use beyond 18 NM has an approved ESV.
- Back course: reverse sensing unless the equipment has reverse sensing capability; also when outbound on the front course; not for approach unless published.
- GS 329.15 to 335.00 MHz, "radiates its signals in the direction of the localizer front course"; beam 1.4 degrees; normally usable to 10 NM; "False courses and reverse sensing will occur at angles considerably greater than the published path." False GS signals may exist in the back-course area and "can cause the glide slope flag alarm to disappear".
- TCH "DOES NOT represent the height of the actual glide path on-course indication above the runway threshold".
- Markers: 3 W or less, elliptical pattern "at 1,000 feet above the antenna, of approximately 2,400 feet in width and 4,200 feet in length"; low sensitivity for ILS markers; OM dash, blue; MM dot-dash, amber; IM dots, white; BC dots, white.
- Frequency-pair table, 40 LOC/GS pairs (e.g. 108.10/334.70, 111.95/330.95).
- Inoperative localizer: no ILS approach. Inoperative GS: "the ILS reverts to a non-precision localizer approach."
- Category I not flight inspected below 100 ft under DA; critical areas; surface vehicles and aircraft disturb signals.

**AIM 1-1-7, DME (S3)** [V]: line of sight; "up to 199 NM"; accuracy "better than 1/2 mile or 3 percent of the distance, whichever is greater"; slant range; 960 to 1215 MHz; collocated components under a frequency pairing plan; DME ident 1350 Hz once per three or four VOR/LOC idents; "disregard any distance displays from automatically selected DME equipment when VOR or ILS facilities, which do not have the DME feature installed, are being used". AIM 1-1-8 TBL: DL/DH = line of sight up to 12,900 ft ATH [V].

**FAA Order 6750.16E (S4)** [V]:
- p.1-4 (PDF 12): current unidirectional arrays "will not provide a useable back-course"; new bidirectional arrays no longer authorized.
- p.2-1 (PDF 23): full scale is 150 microamps = 0.155 DDM; course width is the 150-0-150 angle; tailored to 700 ft at threshold; **"When the localizer antenna to threshold distance is less than 6678 feet, the course width is capped at a maximum of 6.0 degree"**; Cat I non-tailored allowed within 6.0 degrees maximum and 400 ft minimum.
- p.2-2 (PDF 24): clearance sector 1 (to 10 degrees) "Linear increase to 175 microamps and maintain at least 175"; sector 2 (10 to 35) 150 microamps.
- p.2-3 (PDF 25): SSV requires 5 microvolts plus flag and clearance, 18 NM in sector 1, 10 NM in sector 2, vertical "below a line 7 degrees from horizontal (referenced at the localizer antenna) to 4500 feet above site elevation". Little energy beyond 50 ft behind unidirectional arrays.
- p.2-5 (PDF 27): unidirectional LPD arrays cover plus or minus 35 degrees, front-to-back 26 dB, beamwidth 45 degrees; dual-frequency course/clearance capture.
- p.3-1 (PDF 41): GS path where 90 and 150 Hz are equal; angle depends on antenna heights in image systems; full scale +/-150 microamps defines the path sector width; path approaches "a theoretical hyperbolic curve"; GS SSV "10 nautical miles, with a horizontal coverage of 8 degrees on each side of the localizer course, abeam the glide slope origination point".

**FAA Order 8200.1D USSFIM (S5)** [V], doc page (PDF page):
- 15-65 (303): GS coverage check on course and 8 degrees each side at "0.45 times the commissioned angle at 10 nm"; end-fire arrays give only 150 Hz clearance at 8 degrees on the antenna side.
- 15-84 (322): LOC width maximum 6.0 (SDF 12.0), Cat II/III tailored to 700 ft, 400 ft minimum; 3.0 to 6.0 degrees; 2.49 to 7.02 in alarm.
- 15-85 (323): alignment tolerances (e.g. Cat I monitor 15 microamps).
- 15-87, 15-88 (325, 326): coverage requires 5 microvolts, no flag, clearance in tolerance; clearance sector 1 linear to 175 then 175 to 10 degrees, sectors 2 and 3 150 microamps; momentary dips allowed within 3 degrees of arc per quadrant, never below 100 microamps.
- 15-89 to 15-91 (327-329): GS width tolerances; clearance below path 180 microamps; "190 microamps of fly-up signal occurs at an angle which is at least 30% of the commissioned angle"; "150 microamps of fly-down signal occurs at some point prior to the first false path"; coverage 15 microvolts, 150 microamps fly-up/down, no flag; RDH Cat I maximum 60 ft.
- 15-92, 15-93 (330, 331): markers OM 400 Hz blue, MM 1,300 Hz amber, IM and FM 3,000 Hz white; at 1,700 microvolts in low sensitivity, minor-axis widths OM 1,350-4,000 ft, MM 675-1,325, IM 340-660; major axis OM 700-4,000, MM 350-1,325; separation at least 709 ft.
- para 11.10, p.11-20 (PDF 149): DME accuracy comparison; false reply pulses "usually ... within 25 miles"; 11-34 (163): DME within 0.2 NM; minimum signal -80 dBm "expected"; no distance unlock within a procedural final segment; en route at most one unlock up to 0.5 NM in 5 NM. Para 11.12, same page: DME coverage "to the same coverage requirements as the service ... it supports."

**FAA Order 6050.32B (S6)** [V]: Appendix 3 Section 1, "FIGURE 1a/1b. CHANNEL AND FREQUENCY PAIRING WITH DME PULSE TIME/CODES" (PDF pp. 272-273), e.g. 108.10 / 334.70 / interrogate 1042 MHz 12 us / reply 979 MHz. Appendix 3 Section 2 para 1.b: paired channels require collocation (coaxial or offset).

**FAA-H-8083-15B (S7)** [V], printed p. 9-37 to 9-40 (PDF 280-283): localizer "normally 5 degrees", full scale 2.5 either side; GS "radiates signals only in the direction of the final approach on the front course", "normally 1.4 degrees thick"; GS antenna 750 to 1,250 ft down the runway, 400 to 600 ft to the side (AIM says 250 to 650); angle 2.5 to 3.5, up to 4; flags show "when an unstable signal or receiver malfunction occurs"; marker identification rates; false GS "lowest ... approximately 9 to 12 degrees".

**Dutch Safety Board 2014 (S8)** [V]: three image array types (null reference, sideband reference, capture effect or M-array) plus non-image end-fire and waveguide (p.35, PDF 35); null-reference theory plot shows "No signal at 6-degree glide angle" (p.35); measured: M-array, Woensdrecht, small fly-up area around 6, fly-down 6 to 9, fly-up above 9; Eindhoven 21, fly-down 3 to 9, fly-up 9 to 15; FAA-measured null reference "signal reversal ... around 6 degrees", fly-down to 9, fly-up above 9; sideband reference, fly-down 3 to 9, reversal near 12 (pp. 43-47). Summary (p.8): "signal reversal with the ILS sometimes occurs at the 6 degree glide slope and always occurs at the 9 degree glide slope". Autopilot capture logic triggered on the 9 degree reversed path and pitched up (pp. 43-44).

## 4. Garmin behavior

Printed page (PDF page). Both guides read the same unless noted [V].

| Behavior | Nav III 190-00498-08 | NXi 190-02177-00 |
|---|---|---|
| GS indicator shown when an ILS frequency is in the active NAV field and heading and selected course are within 107 degrees; green diamond; "NO GS" in place of the diamond if a localizer frequency is tuned and there is no glideslope | 56 (72) | 51 (65) |
| "NO GP" when a GPS approach downgrades past the FAF | 56 (72) | 52 (66) |
| CDI: "If the course deviation data is not valid, the CDI is not displayed"; VOR/LOC uses "the same angular deviation as a mechanical CDI"; Arc HSI reverse sensing note for heading changes over 105 degrees (Nav III only) | 62 (78) | 56 (70), no reverse-sensing note |
| Bearing pointer removed when the NAV radio is tuned to an ILS frequency | 61 (77) | |
| DME window: label, mode NAV1/NAV2/HOLD, frequency, distance; "When a signal is invalid, the distance is replaced by -.- - NM" | 61 (77) | 56 (70) |
| DME tuning: automatic pairing from the NAV frequency; HOLD keeps the last paired frequency; remembered across power cycles | 122 (138) | 106 (120) |
| Marker annunciations left of the altimeter: Nav III outer blue, middle yellow, inner white; NXi outer (O) cyan, middle (M) amber, inner (I) white | 74 (90) | 66 (80) |
| Marker receiver always on; indications independent of audio; MKR/MUTE; HI SENS gives "an earlier indication", LO a "narrower marker dwell" | 121 (137) | 105-106 (119-120) |
| Automatic GPS to LOC CDI switch: LOC/ILS approach loaded, FAF active and under 15 nm and closing, valid LOC tuned, GPS CDI under 1.2 times full scale; GPS steering continues until LOC capture | 63 (79) | 58 (72); NXi adds the warning about being above the GS after the switch |
| FD activation requires a valid VOR or LOC signal (NAV, APR) and a valid LOC signal (BC) | 441 (457) | 341 (355) |
| Loss of navigation data: revert to default mode (ROL or PIT), flashing yellow mode annunciation for up to 10 s | 443 (459) | 343 (357) |
| LOC/BC capture and track roll limits 22 / 10 degrees | 459 (475) | 354 (368) |
| NAV, APR and BC: arm if CDI over 1 dot, capture immediately if under 1 dot | 462, 464, 466 (478, 480, 482) | 352, 360, 364 (366, 374, 378) |
| LOC Approach arms GS automatically; "LOC captures are inhibited if the difference between aircraft heading and localizer course exceeds 105" degrees; reversions on VTF, manual source switch, FAF crossed in GPS NAV after the switch | 465 (481) | 360-361 (374-375) |
| GS mode: "Upon reaching the glideslope, the flight director transitions to Glideslope Mode"; CWS does not cancel | 457 (473) | 363 (377) |
| BC: set the selected course to the front course; FD steers from course and deviation | 466 (482) | 352, 364 (366, 378) |

Not in either guide [V absence]: a numeric GS capture criterion, GS-only failure display (whether the diamond is removed or a flag shows), LOC flag behavior beyond "CDI not displayed", DME search or memory timing, the HI/LO sensitivity ratio. FG1000 (S12) captures GS when normalized deflection is between 0 and 0.2, "Must intercept the glideslope from below" (`GFC700-vertical-FSM.xml` 325-372), and NAV when deflection is within +/-4 (`GFC700.xml` 270-311) [V]. WebGlass AFCS captures GS when |gs| <= 0.1 or on a sign change (`src/afcs.ts` 566-569) [V], which would also capture a reversed false path, as real autopilots did (S8) [I].

## 5. Proposed simulation models

Common frame [A, from sourced geometry]: convert the aircraft and each antenna to ECEF from NASR lat/lon/elevation (CIFP as cross-check and for width and TCH); compute vectors in the antenna's local ENU. The localizer course is the published course (NASR APCH_BEAR magnetic plus MAG_VAR, or CIFP bearing plus declination), never the runway heading. All angles are from the transmitter.

### 5.1 Localizer

Azimuth phi: signed angle at the LOC antenna between the aircraft and the outbound front-course line; |phi| > 90 means the back-course side. The DDM sign is spatial (one lateral side is 90 Hz in both front and back sectors), so a receiver inbound on the back course sees reverse sensing [I, consistent with AIM and S4 bidirectional arrays].

| Element | Rule | Status |
|---|---|---|
| Half width a | CIFP width / 2; fallback atan(350 ft / d_thr), capped at 3.0 degrees (6678 ft rule) | Sourced (S4 2-1, S2 data) |
| Course sector | DDM = 0.155 phi / a for |phi| <= a; 0.155 = 150 microamps = full scale (2 dots on the G1000) | 0.155 and 150 microamps sourced (S4 2-1); 2 dots = full scale [I] |
| Clearance | |DDM| = min(0.181, 0.155 |phi| / a) to 35 degrees; never a sign change inside 35 | Minimums sourced (175 microamps to 10, 150 to 35; S4 2-2, S5 15-88); the exact ramp shape [A]. 0.181 = 175 microamps scaled from 0.155/150 [I] |
| Coverage (SSV) | valid inside |phi| <= 10 and R <= 18 NM, or 10 < |phi| <= 35 and R <= 10 NM; below 4,500 ft above the antenna and below 7 degrees elevation; floor 1,000 ft above terrain on course | Sourced (S3, S4 2-3) |
| ESV | extend the volume to cover the CIFP approach transitions and IAFs for that localizer | Inference from AIM ("All charted procedures with localizer coverage beyond the 18 NM SSV have been through ... ESV") [I] |
| Outside SSV, inside line of sight and +/-35 | default: deviation shown, flagged as "no service volume" internally (an optional noisy variant); outside 35 degrees front: flag | [A]. The prototype lesson applies: usability cannot be predicted from propagation, so the published volume and restrictions decide, not a link budget |
| Back course | if `BK_COURSE_STATUS_CODE` is Y, N or R: mirror the front model about the antenna (same half width, same spatial sign); if U or blank: flag behind the antenna | Status field sourced (S1); "no usable back course" for unidirectional arrays sourced (S4 1-4); same width [A] |
| Restrictions | parse ILS_RMK "LOC UNUSBL BYD n DEG LEFT/RIGHT", "WI n NM", altitude clauses; inside a restriction: default flag, or "unreliable" mode with injected erratic DDM | Remark data sourced; behavior inside [A] |
| False courses | none by default. Scenario injection: sectors {azimuth, half width, sense normal/reversed} outside 35 degrees | Not specified by any public FAA source [V absence]; FG sawtooth (60 degree spacing) unsourced [V, Deliverable A]; injection [A] |
| Acquisition and loss | valid after ident-free 0.5 s of in-volume signal; flag immediately on leaving coverage, on component failure, or on a 0.5 s dwell below threshold | timings [A]; flag-on-unstable-signal sourced qualitatively (S7 9-40) |
| Failures | `COMPONENT_STATUS` SHUTDOWN; injected: off (flag), alignment shift (bias in microamps, e.g. monitor limits 15/11/9), width change (S5 15-84 2.49 to 7.02), roughness (bounded noise to 30 microamps zone 1/2) | tolerance numbers sourced (S5 15-84..86); using them as failure amplitudes [A] |
| LDA/SDF/offset | same model with the facility course; SDF width 6 or 12 | AIM 1-1-9 (LDA paragraph) sourced; model [A] |

Do not copy FlightGear's `30*sawtooth(r/30)`: it puts reversed false courses at fixed azimuths inside the 35 degree clearance region where the FAA requires no reversal [I, from S4/S5 vs Deliverable A]. Do not copy `newnavradio` lobe tables either: hand-made, not FAA coverage [V, Deliverable A].

### 5.2 Glide slope

Elevation epsilon: angle at the GS antenna (its NASR elevation as the image plane) between the horizontal and the aircraft, using the slant horizontal distance; this makes the path the hyperbolic surface S4 describes and reproduces the CIFP TCH (2.4) [V/I].

| Element | Rule | Status |
|---|---|---|
| Path angle theta | NASR `G_S_ANGLE` (CIFP angle as check) | Sourced |
| DDM (null-reference image model) | x = (pi/2) sin(eps) / sin(theta); DDM = K cos(x), positive fly-up; K = 0.0875 / cos(0.44 pi) = 0.467 so 0.0875 at 0.12 theta below path | Shape: image theory for two antennas at h and 2h [I, derived], qualitatively matches S8 Fig. 10. Sensitivity 0.12 theta [D, ICAO]; result: full scale 0.175 DDM reached about 0.24 theta (0.72 degrees at 3), consistent with "1.4 degrees thick" (S3, S7) [V, `model.out`] |
| Carrier (signal) | c = |sin(x)|; flag when c < 0.1 (about -20 dB of the lobe) | [A] threshold; nulls at sin(eps) = 2k sin(theta): 6.0 and 12.1 degrees for theta 3 [I] |
| False paths | DDM zeros at sin(eps) = (2k+1) sin(theta): 3 theta (9.03 degrees) reversed, 5 theta (15.2) normal | Derived [I]; 9 degree reversal measured "always" (S8 p.8) [V]; 6 degree behavior varies by array (S8 pp. 43-47) |
| Array variants | `null-ref` (default), `m-array-1` / `m-array-2` (table of sign per band from S8 Table 2), `sideband` (S8 Table 3), `endfire` (no fly-down beyond 5 degrees on the antenna side, S5 15-65 note 2) | Bands sourced S8/S5; array type is **not in NASR or CIFP** [V], so per-facility type is unknown: default [A] |
| Coverage | R <= 10 NM from the GS antenna; |az| <= 8 degrees from the LOC course measured from the centreline point abeam the GS antenna; front sector only | Sourced (S3, S4 3-1, S5 15-65). Lower edge 0.45 theta at 10 NM is the inspection altitude (S5) |
| Back course area | default flag; option `bcFalseGs`: show an unflagged, unreliable deviation in the back-course sector | AIM note sourced; option [A] |
| Independence | GS validity never implies LOC validity or the reverse; separate status, restrictions, failure | Sourced (S1 separate status; S3 inoperative components) |
| Below DA | Cat I not inspected below 100 ft under DA: optional structure noise near the threshold | Sourced fact (S3), effect [A] |
| Display | dots = DDM / 0.175 * 2, clamped; "NO GS" only for a LOC-only frequency (no paired GS facility); invalid GS on an ILS: hide the diamond | NO GS rule sourced (S9 56 / S10 51); 0.175 full scale [D, ICAO; FAA states 150 microamps]; ILS-with-failed-GS display is **not documented** [A] |

The ideal published path is not reception: the model returns `valid=false` outside coverage, in carrier nulls, under remarks such as "GS UNUSBL BYD 5 DEG RIGHT OF CRS", or under failure, regardless of whether the aircraft is on the geometric path.

### 5.3 DME

| Element | Rule | Status |
|---|---|---|
| Channel | from the tuned NAV frequency (or HOLD frequency): 108.00-112.25 -> 17X..59Y, 112.30-117.95 -> 70X..126Y, x.x5 = Y | Sourced (S6 Fig. 1a/1b); formula verified on 926 ILS_DME and 1,098 NAV_BASE rows, 0 mismatches [V] |
| Transponder | every DME on that channel (ILS_DME, NAV_BASE incl. TACAN with its paired VHF frequency); choose the strongest in view, i.e. nearest within line of sight; not necessarily the tuned station | AIM 1-1-7 caution (wrong DME when the tuned facility has none) sourced; nearest-in-view rule [A] |
| In view | slant geometry, line of sight 1.23 (sqrt(h_ac) + sqrt(h_ant)) NM (ft above antenna site), cap 199 NM; ILS DME volume = the ILS volume; VOR DME = DL/DH SSV; NASR DME restrictions | 199 NM, LOS, SSV, "same coverage as the service it supports" sourced (S3, S5 para 11.12); 1.23 coefficient: standard 4/3-earth horizon [I], same as FG `dme.cxx` [V] |
| State machine | OFF -> SEARCH -> (in view for T_acq) TRACK -> (lost) MEMORY -> (in view) TRACK, or (T_mem elapsed) SEARCH. Channel change or HOLD release: SEARCH | Structure [A]. T_acq 1-2 s, T_mem 8 s are tunables [A]; no public Garmin or FAA timing found |
| Output | slant range only in TRACK and MEMORY; dashes ("-.- - NM") in OFF/SEARCH | Dashes sourced (S9 61, S10 56); slant sourced (S3) |
| Accuracy and filtering | r_disp = first-order filter (tau 0.5 s) of slant range plus bias and noise drawn so |error| stays under max(0.5 NM, 3%) (AIM) and typically under 0.2 NM (USSFIM); 0.1 NM display | Limits sourced; distribution and filter [A] |
| Intermittency | drop to MEMORY on restriction entry, terrain/LOS loss, injected "unlock" | S5 unlock criteria sourced; injection [A] |
| Independence | DME state never reads VOR/LOC validity; LOC can be valid with DME dashed and vice versa | Sourced (separate NASR status and remarks; AIM DME-only facilities) |
| TACAN/VORTAC | TACAN distance usable by civil DME via pairing; VORTAC TACAN antenna may be offset (NAV_BASE TACAN_DME lat/lon) | Sourced (S3 1-1-7, NAV layout) |
| HOLD | keep the channel at the moment HOLD is selected; NAV retune does not move it | Sourced (S9 122, S10 106) |

### 5.4 Marker beacons

| Element | Rule | Status |
|---|---|---|
| Position | NASR ILS_MKR (OM/MM/IM; ignore R rows); axes aligned to the LOC course | Positions sourced; alignment [I] |
| Volume | elliptical cone from the antenna: inside if (along / (h tan a))^2 + (cross / (h tan c))^2 <= 1, h <= 4,000 ft above the antenna; OM a = 50, c = 64.5 degrees (2,400 x 4,200 ft at 1,000 ft); MM and IM a = c = 68 degrees (gives 990 ft at 200 ft and 490 ft at 100 ft, mid-tolerance) | OM dimensions sourced (S3); widths tolerance sourced (S5 15-93); angles fitted [A]; 4,000 ft cap from FG [V Deliverable A, A] |
| Sensitivity | HI widens both half-angles by 25 percent | Direction sourced (S9 121); factor [A] |
| Annunciation and audio | O (Nav III blue, NXi cyan) 400 Hz dashes 2/s; M amber 1,300 Hz dot-dash 95/min; I white 3,000 Hz dots 6/s; BC white two dots 72-75/min | Sourced (S3, S5 15-92, S7 9-40, S9 74, S10 66) |
| Failure | SHUTDOWN status; injected off; "holes" under 300 ft allowed for OM (S5) | Sourced data; injection [A] |

### 5.5 Integration

| Item | Rule | Status |
|---|---|---|
| Source switching | Garmin automatic GPS-to-LOC switch, 4 conditions | Sourced (S9 63, S10 58) |
| LOC capture | inhibited beyond 105 degrees heading-course; 1-dot arm/capture; 22/10 degree roll | Sourced (section 4) |
| GS capture | armed with LOC approach; capture on |dev| <= 0.1 dot or sign change (current WebGlass), only after LOC capture | Garmin gives no number; current repo rule [V]; keeping it makes false-GS capture reproducible [I] |
| BC mode | requires valid LOC; inverts lateral steering sense; course set to the front course | Sourced (S9 441, 466) |
| Loss of LOC | CDI removed; LOC/BC/GS revert to ROL and PIT with flashing yellow; approach not authorized | Sourced (S9 62, 443; S3) |
| Loss of GS only | GS diamond removed; vertical GS reverts to PIT flashing; LOC mode continues; minima become LOC | Reversion sourced generically (S9 443); display [A]; AIM inoperative GS sourced |
| False course / false GS | no default LOC false course; GS 3 theta reversed path present by default in the null-ref model | as 5.1, 5.2 |
| DME display | from the DME model only; delete the current `bearings`-derived distance for DME | Requirement; repo finding [V] |

## 6. Independent verification

### 6.1 Oracles from public numbers (all pass in `model.mjs` [V, `model.out`])

| Oracle | Source | Expected |
|---|---|---|
| Course width at threshold | S3, S4 2-1 | 2 d tan(a) = 700 ft for d >= 6,678 ft; 6.0 degrees and under 700 ft for shorter d; never under 400 ft (Cat I) |
| Full scale at a | S4 2-1 | DDM 0.155 at phi = a; >= 0.181 (175 microamps) to 10 degrees, >= 0.155 to 35, no sign change |
| LOC SSV edges | S3, S4 2-3 | valid at (9.9 degrees, 18 NM), (34 degrees, 10 NM); invalid at (10.1, 12 NM), (36, 5 NM), 4,600 ft above the antenna, 7.1 degrees elevation |
| GS path and sector | S3, S7 | DDM 0 at theta; full scale at about theta - 0.72 degrees for theta 3 (1.4 degree beam) |
| False GS | S8, derivation | for theta 3: carrier null at 6.0 (flag), reversed zero crossing at 9.03, normal at 15.2 |
| GS coverage | S4 3-1, S5 15-65 | valid at 8 degrees azimuth and 10 NM at 0.45 theta altitude; invalid at 8.1 degrees or 10.1 NM |
| Markers | S3, S5 15-93 | OM 2,400 ft along at 1,000 ft (model 2,390); OM at 1,400 ft 1,350-4,000 (3,330); MM at 200 ft 675-1,325 (990); IM at 100 ft 340-660 (490) |
| DME pairing | S6, S3 table | 108.10 -> 18X, 108.15 -> 18Y, 111.95 -> 56Y, 112.30 -> 70X, 117.95 -> 126Y; all 2,024 NASR rows |
| DME accuracy | S3, S5 | error <= max(0.5 NM, 3%); slant > horizontal; equal at the same altitude far out |
| TCH | S2 | GS cone from the NASR/CIFP antenna gives CIFP TCH within 3 ft for at least 2/3 of systems |

### 6.2 Scenario tests

1. Intercept from 30 degrees at 12 NM: CDI pegged until a, then linear; APR arms over 1 dot, captures under 1 dot; no capture with heading-course over 105 degrees.
2. Arc at 12 NM from course to 40 degrees: pegged, no reversal to 35, flag beyond 35 (or the configured policy).
3. Back course, status Y: reverse sensing without BC; correct steering with BC mode and the front course set; status U or blank: flag.
4. Outbound on the front course: reverse sensing.
5. Level at 3,000 ft toward the GS from 10 NM: fly-up below, full scale until 0.24 theta, path, fly-down; climbing through 6 degrees: flag; through 9: reversed crossing; with GS armed the AFCS captures and commands pitch-up (DSB scenario).
6. GS failure during the approach: diamond removed, GS -> PIT flashing, LOC continues.
7. LOC failure: CDI removed, ROL and PIT flashing, DME unaffected.
8. Restriction remark "LOC UNUSBL BYD 16 DEGS RIGHT OF CRS": flag at 17 degrees right, valid at 17 left.
9. DME: retune -> dashes for T_acq; HOLD then retune NAV -> distance continues from the old DME; climb out of line of sight -> MEMORY extrapolation then dashes; never a number in SEARCH.
10. ILS without DME whose channel is used by a distant DME in view: a distance from the wrong station, with the wrong 1350 Hz ident (AIM caution).
11. Overfly OM at 1,500 ft: O annunciation and 400 Hz audio for about width / ground speed; HI SENS lengthens it; muted audio keeps the light.
12. Heading more than 107 degrees from the course with an ILS tuned: GS indicator hidden.
13. Automatic GPS-to-LOC CDI switch only when all four conditions hold.

## 7. Runtime cost and module boundary

Cost [V]: `model.mjs` runs one full update (geodetic to ECEF for the aircraft, LOC azimuth and DDM, GS elevation and DDM, DME slant range, three marker tests) in about **676 ns** (2 million iterations, Node 26.15, this machine). Two NAV receivers, one DME and the marker receiver at 20 Hz is under 0.01% of a core. Candidate selection (facilities within 50 NM, refreshed every few seconds) dominates only at startup. Data size: about 1,554 systems with LOC, GS, DME and marker positions, width, angle, TCH, status and parsed restrictions; estimated 150-250 KB JSON, 40-70 KB gzip [I, not built].

Boundary [A]:

- `webglass/environment` as a separate optional export (like `navdata`), zero runtime dependencies, never imported by the displays. Pure functions plus a small stateful DME/marker object: `receivers.update(aircraft, tuning, dtMs)`.
- Facility table produced by `src/navdata.ts` from NASR ILS_* and CIFP PI (GCW owns the transformations; `navdata.ts` already reads ILS_BASE, line 281) [V].
- Inputs: aircraft lat, lon, altitude MSL, heading, ground speed; tuning (NAV1/NAV2 active, DME source NAV1/NAV2/HOLD, marker HI/LO); failures and scenario injections (component off, bias, width, noise, false-course sectors, GS array type).
- Outputs, matching existing PFD/AFCS inputs: `cdiDots`, `cdiValid`, `from`, `gs` (dots or null), GS kind (`NO GS` when LOC-only), `marker` ("O", "M", "I", ""), DME {state, nm | null, ident}, plus diagnostics (phi, eps, DDM, inVolume, restriction id).

External simulators (X-Plane, MSFS, FlightGear, a lab rig) can bypass the environment at three levels [A]: (1) set the display/AFCS fields directly (`cdiDots`, `cdiValid`, `gs`, `marker`, DME text), which already works; (2) supply DDMs and flags and call a tiny `ddmToDots(locDdm, gsDdm)` (LOC full scale 0.155, GS 0.175, 2 dots); (3) supply raw geometry (slant range, azimuth, elevation, in-view booleans) and use only the receiver state machines (DME acquisition, markers, flags). A documented sign convention is required: positive LOC DDM = fly right (needle right), positive GS DDM = fly up.

## 8. What this does not establish

- No measured localizer or GS field for any US facility was obtained; the GS image model is a two-antenna idealization and the per-facility array type is unknown from public data. The DSB measurements are a handful of European M-array sites plus two FAA-measured US sites.
- Localizer behavior beyond 35 degrees, behind unidirectional arrays, near the antenna, and under multipath (course bends, scalloping, critical-area interference) is not specified publicly; the proposed behavior there is a choice, not a fact.
- ICAO Annex 10 numbers were not read (paid); ICAO-attributed values are [D].
- No DME receiver acquisition, search, memory or echo timing was found (TSO-C66c and RTCA DO-189 were not consulted; DO-189 is paid). The state-machine timings are tunables.
- Garmin GS-failure display, LOC flag rendering and GS capture thresholds are undocumented in both guides; NXi behavior was not run.
- CIFP column meanings came from decoding the data, not the paid ARINC 424 text. CIFP covers only 1,234 of 1,554 NASR systems.
- Remark parsing is syntactic (89%); some remarks are ambiguous or typo-ridden, and remarks are conservative inspection envelopes.
- Nothing here is legal advice. The CIFP Readme says downloading implies agreement to an error-notification arrangement (S2, Readme p.1); I downloaded with curl from the public URL without seeing a click-through. Whether that matters for redistribution of derived data is Chris's call.
- It is not for navigation or flight use, and was not tested against real avionics.

## 9. Open questions

1. Default outside-SSV localizer policy: strict flag, or valid to line of sight (trainer realism versus conservatism)?
2. Default GS array type: null reference (the derivation and the FAA-measured US site) or M-array (more installs worldwide, per S8 p.38, about 430 Thales LS420 installs [V quote, D for the count])?
3. Should WebGlass display any DME distance when HOLD is engaged and the held DME is out of view, or dashes after memory (proposed: dashes)?
4. Whether to request the FAA ILS facility data sheets or flight inspection reports (FOIA, owner action) to calibrate restrictions and array types.
