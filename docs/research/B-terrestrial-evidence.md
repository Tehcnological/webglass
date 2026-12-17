# Deliverable B: Terrestrial navigation modeling, available evidence

Track B research for WebGlass (optional hybrid VOR/DME reception model). This establishes what evidence and data exist. It does not design the model.
Research only: nothing in the WebGlass repo was changed. No organization was contacted, no request filed, no account created.
Date of research and of every retrieval below: 2026-12-15.

Legend:

- **[V]** verified: I read the file or counted the data myself; page, field or line given.
- **[I]** inference: my reading or judgment. Treat as a hypothesis.
- **[D]** from a secondary description (search summary, third-party page) that I did not confirm against the primary text.

Working files (scratchpad, not the repo): NASR extracts in `research/b-nasr/`, documents in `research/b-docs/`, NTIA license and README files in `research/b-src/`, the counting script `research/b-scripts/nasr_evidence.py` and its output `nasr_evidence.out`.

## 1. Data inventory

| Source | Access | License / terms | Size | Evidential value for reception |
|---|---|---|---|---|
| FAA NASR CSV, cycle 2026-11-26 (`26_Nov_2026_CSV.zip`) | Public download, no account | US Government work (no copyright in the US) [I] | 21.8 MB zip | High. Per-station SSV class, elevation, 1,224 parsed "unusable" restrictions, MRAs, COPs, MAAs, gap flags, directional and GNSS MEAs |
| AC 00-31A (1982-09-20, Active) | Public PDF | US Government work [I] | 4.0 MB, scanned | Medium. The only public FAA VOR signal-strength-in-space curve (one EIRP, one antenna), SSV lower-edge curves, the 60 degree overhead limit |
| Order 6050.32B with CHG 1-3 (Active) | Public PDF | US Government work [I] | 20.1 MB | Medium. ESV engineering method, -123 dBW VOR power requirement, "power available" curves, FPSV separation rules (interference side) |
| Order 8200.1D with CHG 1 and 2 (USSFIM) | Public PDF | US Government work [I] | 7.3 MB | Medium. How restrictions and VL/VH classes are produced by flight inspection; 5 uV / -93 dBm tolerance |
| Order 8260.3G (TERPS) and 8260.19K | Public PDF | US Government work [I] | 20.6 MB, 18.2 MB | Medium. Meaning of MEA, COP, gap, MRA; gap limits |
| 14 CFR 95.1, 91.177 (eCFR, 2026-12-01 point in time) | Public | Public law | small | High for semantics: MAA, MOCA 22 nm, MRA, COP |
| VOR MON (2016 FR notice 81 FR 48694; FAA Oshkosh 2025 slides) | Public PDF | US Government work [I] | 0.2 MB, 3.8 MB | Medium. VL/VH reclassification = flight inspected to 70 nm at 5,000 ft |
| ESV database (ESVMS) | Not public: FAA intranet / registered military module [V for intranet wording, D for the rest] | n/a | unknown | Would be high; unavailable |
| Flight inspection reports and facility data sheets (FIRPS) | Federal records; public may request in writing [V] | FOIA | unknown | Highest (measured signal and restriction basis); owner action only |
| USGS 3DEP 1 and 1/3 arc-second DEM | Public S3 download, TNM API | Public domain [V] | ~52 MB per 1x1 degree tile at 1"; CONUS tens of GB | Terrain for diffraction and blockage |
| SRTM GL1 (1 arc-second, global) | USGS EROS | Public domain [D] | global, ~30 m | Terrain outside the US |
| Copernicus DEM GLO-30-F / GLO-90-F | Copernicus Data Space | Free, worldwide, reproduce/distribute/adapt, mandatory notice and liability sentence; not public domain [V] | global | Terrain outside the US |
| NTIA ITM (Longley-Rice) `NTIA/itm` | GitHub | NTIA release: no US copyright, worldwide grant, mark modifications [V] | small | Terrain-aware baseline, but ground-to-ground origin, 3,000 m height cap |
| ITU-R P.528-5 text, data tables and integral software | ITU, free download | (c) ITU 2022, all rights reserved, no reproduction without written permission [V] | 0.9 MB PDF, 1.3 MB zip | The purpose-built air-ground curves, 100 MHz to 30 GHz |
| NTIA P.528 reference implementation `NTIA/p528` | GitHub | Same NTIA release as ITM [V] | small | Clean-license route to P.528 |
| NTIA IF-77 `NTIA/if77-gierhart-johnson` and FAA-RD-79-9 | GitHub, ITS PDF | NTIA release (license file present, not read) [D]; report US Government [I] | 13.2 MB PDF | Historical VOR flight measurements, as plots only |

## 2. Sources and hashes

All retrieved 2026-12-15. SHA-256 of the file as downloaded.

| File | URL | SHA-256 |
|---|---|---|
| NASR `26_Nov_2026_CSV.zip` | (already present; FAA NASR subscription) | `a533327422b14975c7b6a0987df4071cb8615351335e6a7bcf1a24d3b1daaa5e` |
| `AWY DATA LAYOUT.pdf` (eff. 09/03/2026) | inside zip | `9001f92e1e582aeb499006dd3c3c5aa0feefa9ab924860313ce36bfa2345d031` |
| `NAV DATA LAYOUT.pdf` (eff. 09/03/2026) | inside zip | `69268889e865c4fc46ee275bb9a521d88009937f9b76a608adaf3eb2fc68483a` |
| `FIX DATA LAYOUT.pdf` (eff. 11/30/2023) | inside zip | `b4827f5c7b33509320175e88d2a6f039ee34bd59f0bd904dea385d307d2f75d1` |
| `AWY_SEG_ALT.csv` | inside zip | `d404e5e3788ab6344e7c2de8454e6518d3a801b254e20a2d90b886dabc7beb2b` |
| `NAV_BASE.csv` | inside zip | `49e032debe9918c2358357763ca09d5e734b304161aefa483dcff8f0a7fa3e5e` |
| `NAV_RMK.csv` | inside zip | `b1bf683a6e4bc3db258c6042b108accd2a18e4c7b97a253efdff7b91d3e9aa74` |
| `FIX_BASE.csv` | inside zip | `42c2b32bd38ae9a1c9e65f12451641ab21165215e19a3f7ad0b7f2fe15125aca` |
| `FIX_NAV.csv` | inside zip | `690d92656d8aa8e2c7f2ca180234f6bc56929e5defd19488157479d9bb203a85` |
| `NAV_CKPT.csv` | inside zip | `a7c266df59a6a9fee6324d709cfd93a0edb0df4accfaa41dd51209ba11fcf7dc` |
| `AWY_BASE.csv` | inside zip | `b4aae06174108cbc341c6aeb01e133024f19a8695920fa958e7c5370071ba65c` |
| AC 00-31A | https://www.faa.gov/documentLibrary/media/Advisory_Circular/AC_00-31A.pdf | `246161df6f2dead50b0f11a9d1987055848a0cf86e2654ad14d054471c1990ba` |
| Order 8200.48 (eff. 9/20/2024) | https://www.faa.gov/documentLibrary/media/Order/Order_8200.48_Final.pdf | `872bc3a439be81fcfeb5a806b54dc1a5f1961fbc34d497acae3dfcc27f6cb2cf` |
| Order 8200.48 CHG 1 | https://www.faa.gov/documentLibrary/media/Order/Order_8200.48_CHG_1.pdf | `2f50c3d3fafb9fe97d95c4659f252db9c783d6d01feb51af58a67c727b81bc1d` |
| Order 8260.19K (eff. 01/15/2025) | https://www.faa.gov/documentLibrary/media/Order/Order_8260.19K.pdf | `43a7c6301c5cebb31412802948ea7ada826e98a35e3ec9d28eb0095618891d92` |
| Order 8260.3G (eff. 07/01/2024) | https://www.faa.gov/documentLibrary/media/Order/Order_8260.3G.pdf | `ea779404ff8d0cab17c7ff47976b1a45a88b51a9c82f8ba40ad330d574a93550` |
| Order 8200.1D CHG 1 and 2 (USSFIM, CHG 2 eff. 09/20/2024) | https://www.faa.gov/documentLibrary/media/Order/8200.1D_CHG_1_2_(Final).pdf | `c69268f5d12c8b356b5416c8cb18cd0a97a176a0b882969df5408a66cc252695` |
| Order 6050.32B with CHG 1-3 (base 11/17/2005) | https://www.faa.gov/documentLibrary/media/Order/6050.32B_with_Changes_1_2_3.pdf | `1e5c1cdde0f139f69e22733ecca79d6df7a0c070f38a6788cb5a65774474ed96` |
| Order 8240.36N (FIRPS, 08/30/2015) | https://www.faa.gov/documentLibrary/media/Order/8240.36N.pdf | `5a4cf238a11fcfe394ee5cfd61491bcbab1055d753c64b5a52a7ab690d0d3fd5` |
| VOR MON slides, 22 July 2025 | https://www.faa.gov/about/officeorg/headquartersoffices/ato/navigation-programs/vor-mon-outreach-presentations/2025-oshkosh-vor-mon-nextgen-dme-programs.pdf | `7fb019c07a0246fee0163cd2d39245f5bb58eb2fd998fd117f090f095f1a52d2` |
| Federal Register 2016-17579 (81 FR 48694) | https://www.govinfo.gov/content/pkg/FR-2016-07-26/pdf/2016-17579.pdf | `5d9b37aac91540a45b291e0fff6f64e77a1a897ffc2d62e5b00d9fedddad2b64` |
| ITU-R P.528-5 (09/2021) PDF | https://www.itu.int/dms_pubrec/itu-r/rec/p/R-REC-P.528-5-202109-I!!PDF-E.pdf | `d174c3a86553861169f35ecf5cad468351be48a4685e28d2d3dec22fbd13c87d` |
| ITU-R P.528-5 zip (data tables + integral software) | https://www.itu.int/dms_pubrec/itu-r/rec/p/R-REC-P.528-5-202109-I!!ZIP-E.zip | `64c28ec344773effc08db62b2c02489099bb29f051daaddd85c6b96e64b8a204` |
| FAA-RD-79-9 (IF-77 vs measurements, Aug 1979) | https://its.ntia.gov/publications/download/FAA-RD-79-9.pdf | `e51202ca945cf1a7fe1a25ff21486c90bb36f0d2abd9acea187811b8de82f4d2` |
| Copernicus DEM licences (v2, 2025-06) | https://dataspace.copernicus.eu/sites/default/files/media/files/2025-06/copernicus_contributing_mission_data_access_v2_cop_dem_licenses.pdf | `bb4a01dcd7f61acefa81c9ccd76af975e12096158169acf0d7b5c44c26c8701f` |
| NTIA `LICENSE.md` (identical in itm and p528) | `gh api repos/NTIA/{itm,p528}/contents/LICENSE.md` | `2e66fd45776db7cb35d0f087fbadaf193234b383ac89f6eac45fe3f1f7447147` |

Pinned repo heads: `NTIA/itm` 62168e686e8af4a234cf3f8067d80b543a5d52ef (2026-11-24, latest release v1.4); `NTIA/p528` 34c6e281ce9fe089ca06d915bb9061cb57750a52 (2026-11-24, latest release v5.1 = P.528-5); `NTIA/if77-gierhart-johnson` 2d7af39532ffa367cef227b7569776e33252f5a1.
eCFR text (14 CFR 91.177, 95.1) read via the eCFR versioner API at point-in-time 2026-12-01. AIM chapter 1 HTML hash as in the spec: `471cdf4b...3f9c2`.

## 3. Field analyses (NASR cycle 2026-11-26)

Counts are over every row in the file unless stated. "VOR-family" means NAV_TYPE VOR, VOR/DME or VORTAC. Script: `nasr_evidence.py`.

**Dating caveat [V]:** NAV, FIX and NAV_RMK rows carry EFF_DATE 2026/11/26; every AWY_SEG_ALT row carries 2026/10/29. The airway file is on its own update cycle, so a calibration set mixes two dates.

### 3.1 NAV_BASE

1,607 rows; 820 VOR-family (783 US, 37 foreign entries); 819 operational (613 OPERATIONAL RESTRICTED, 205 OPERATIONAL IFR, 1 VFR ONLY), 1 SHUTDOWN [V].

| Field | Layout meaning (NAV DATA LAYOUT.pdf) | Coverage over 820 VOR-family | Evidence value |
|---|---|---|---|
| `ALT_CODE` | "VOR Standard Service Volume", H/L/T/VH/VL, with a class table (p.6) | VH 283, VL 203, L 157, H 116, T 48, blank 13 [V] | Defines the published volume. Not a measurement. VL/VH imply a 70 nm / 5,000 ft flight inspection (section 4.4) |
| `DME_SSV` | "DME Standard Service Volume", H/L/T/DH/DL (p.6) | On 793 VOR/DME+VORTAC: H 341, L 236, DH 143, T 37, DL 6, blank 30; blank on all 27 plain VORs [V] | Same, for DME |
| `ELEV` | "Elevation in Tenth of a Foot (MSL)" (p.5) | 820/820 present, range -124.2 to 11,800.0, 506 non-integer [V]. Values are feet to one decimal, not tenths-of-feet integers [I] | Needed for ATH. Whether it is ground or antenna elevation is not stated (open question) |
| `PWR_OUTPUT` | "Power Output (In Watts)" (p.5) | **0 of 820** VOR-family rows populated; populated only for 151 NDB and 9 NDB/DME rows [V] | None. Transmitter power is not available for any VOR in NASR |
| `RESTRICTION_FLAG` | "NAVAID Restriction Flag" (p.7), no further definition | Y 15, N 1, blank 804 [V] | Unreliable: 651 operational stations carry restriction remarks |
| `NAV_STATUS` | status text | OPERATIONAL RESTRICTED on 610 of the 652 stations with an "unusable" remark; only 3 RESTRICTED stations lack one [V] | Good index of "has restrictions", better than RESTRICTION_FLAG |
| `MNT_CAT_CODE` | monitoring category 1-4 (p.5-6) | 1: 770, 3: 31, 4: 1, blank 18 [V] | Availability, not coverage |
| `LOW_NAV_ON_HIGH_CHART_FLAG` | low facility used in high structure | Y 207 [V] | Weak hint of use beyond class |
| `NAV_CKPT` (separate file) | receiver checkpoints, ALTITUDE "only when checkpoint is in air" (p.8) | 188 rows, all ground (G 187, G1 1); no airborne checkpoint with altitude [V] | None for airborne reception |

Two layout details matter for an implementation [V]: the NASR SSV table (NAV layout p.6) is the older form ("H Between 14,500' and 17,999' 100", "Above FL 450 100") and differs in wording from AIM TBL 1-1-1 ("14,500 to 60,000 ft: 100"); and the layout gives no datum (AGL, ATH, MSL) for its altitudes.

### 3.2 NAV_RMK ("unusable" restrictions)

2,007 rows; 1,338 on VOR-family stations (679 stations) [V]. Categories over those 1,338: unusable 1,224; survey/third-party 32; unmonitored 31; monitoring 8; scalloping/roughness 2; interference 1; other 39 (maintenance hours, location notes, one "VOR/DME COVERAGE 200NM." at CDO) [V].

The 1,224 "unusable" remarks by subject (text before UNUSBL): VOR azimuth 637, DME 378, TACAN azimuth 208 (military only, irrelevant to a civil VOR receiver) [V]. Stations: 614 of 819 operational stations have at least one VOR-azimuth restriction, 367 a DME restriction [V]. By class, 428 of 486 VL/VH stations carry a VOR restriction [V], consistent with restrictions produced by the 70 nm MON inspections [I].

Grammar, from the data: `<subject> UNUSBL <clause>[; <clause>]...`, clause = `RRR-RRR` (radial range, magnetic, clockwise) or a single radial, optionally `BYD n NM`, optionally `BLW|BLO n FT`. Variants seen: `UNUSABLE`, `BLO`, thousands commas, `DEG`, `ALL ALTS`, `WI` (16 times) [V]. No remark mentions ESV, the overhead cone, or true bearings [V].

Machine readability with one regular grammar (after normalizing thousands commas and dropping `ALL ALTS`/`BTN`) [V]:

- clauses: 6,358 of 6,390 parsed (99.5%);
- remarks: 1,198 of 1,224 fully parsed, 16 partially;
- stations: 642 of 652 with every restriction remark parsed;
- clause kinds: radial+distance+altitude 2,959; radial+distance 2,956; radial only 250; radial+altitude 169; omnidirectional 24.
- The 32 unparsed clauses are typos ("BLD", "BLOW", "FLW", "MN", "46 FT" for NM, ranges written "257-262 NM") and must be hand-curated.

Semantic caveats [I]: syntax parses, meaning does not always. "088-101, 240-250 BYD 10NM BLO 14900FT" (COU) can be read with or without the qualifier distributing over the comma. A bare radial range ("VOR UNUSBL 150-160.") means unusable at all distances and altitudes. "BYD n NM" without an altitude means at all altitudes beyond n. 2,478 of the 5,955 "BYD" clauses in VOR-family remarks (all subjects) start at exactly 40 NM, the L/VL low-band SSV radius, so many restrictions describe where the published volume (or the MON 70 nm extension) fails, not where the signal ends.

Evidential value: high, and the most direct negative evidence available. It is flight-inspection derived (USSFIM 11.4.f(2)(c), section 4.4) but rounded and grouped ("it may be appropriate to group those segments into larger, easier to understand restrictions", 8200.1D p.11-9, PDF p.138), so boundaries are conservative envelopes, not contours.

### 3.3 AWY_SEG_ALT

19,540 rows; by AWY_BASE designation: V 9,264, RN 5,887, J 1,979, AT 1,317, PA 527, SP 290, BF 159, PR 59, G 49, R 9 [V]. Only V and J are VOR-defined; the rest are RNAV, oceanic or colored airways.

| Field (layout AWY DATA LAYOUT.pdf p.4-5) | V airways (9,264) | J routes (1,979) | Reception meaning |
|---|---|---|---|
| `MIN_ENROUTE_ALT` (MEA) | 9,022 | 1,936 | Upper bound on the reception floor along the segment. Also set by obstacles and by communications (8260.19K 2-9-1, PDF p.41; 8260.3G Appendix definition 89, PDF p.441) |
| `..._OPPOSITE` + `_DIR` (directional MEA) | 856, all differing from the forward MEA | 0 | Direction-dependent MEAs; reason not stated (often climb/terrain) [I] |
| `MIN_OBSTN_CLNC_ALT` (MOCA) | 2,710; MOCA < MEA in 2,699 | 0 | Obstacle-only floor; reception assured only within 22 nm of the VOR (14 CFR 95.1(e), 91.177(a)(1)) |
| `GPS_MIN_ENROUTE_ALT` (GNSS MEA) | 667; lower than MEA in 626 | 32; lower in 29 | See below |
| `MIN_RECEP_ALT` (MRA) | 317 | 5 | Per-fix; always equals FIX_BASE MRA of `FROM_POINT` (322/322) [V] |
| `MAX_AUTH_ALT` (MAA) | 9,034: 17,500 on 8,793, 45,000 on 215, lower than 17,500 on 26 | 1,939: 45,000 on 1,843, lower on 96 | MAA is "the highest altitude ... at which adequate reception of VOR signals is assured" (14 CFR 95.1(b)); a non-default MAA is an interference ceiling [I] |
| `MIN_CROSS_ALT` (MCA) | 604 | 1 | Mostly obstacle-driven; weak |
| `CHGOVR_PT`, `CHGOVR_PT_DIST` | 361 | 103 | Offset COPs (published only when more than 1 nm from midpoint, layout p.4) |
| `SIGNAL_GAP_FLAG` = Y | 21 | 67 | MEA established with a gap in signal coverage |
| `AWY_SEG_GAP_FLAG` = Y | 136 | 24 | Airway discontinued (not a signal statement) |
| `MEA_GAP` U / N | 87 / 143 | 14 / 26 | "Unusable" segment / no MEA info |
| `REMARK` | 129 | 16 | 115 of V/J remarks contain UNUSABLE, 44 name a radial ("ALLENTOWN R-104 UNUSABLE. USE KENNEDY R-287.") |

Derived observations:

- **MEA minus GNSS MEA [V counts, I meaning]:** on 684 V/J segments with both, MEA exceeds the GNSS MEA on 655; median difference about 2,300 ft, deciles 1,000 to 6,000 ft, max 13,000 ft. The GNSS MEA carries the same obstacle and communication requirements but no VOR reception requirement, so this difference is the cleanest public isolation of a VOR-signal-driven floor. It brackets the reception floor: assured at the MEA, not certified at the GNSS MEA.
- **MEA minus MOCA [V]:** 2,710 V segments; deciles 0 to 4,100 ft, max 12,800. Weaker: the gap can be reception, communications or airspace.
- **Signal gaps [V]:** 88 V/J segments flagged; only 2 carry a remark. NASR gives no gap extent. 8260.3G 14-4-1 (p.14-19, PDF p.367) limits a gap to a length varying "directly with altitude from 0 NM at sea level to 65 NM at 45000 feet MSL", one per segment, not at turn points, and records the area "by distances from the navigation facilities" on FAA Form 8260-16, which is not in NASR. A gap is therefore negative evidence somewhere on the segment, extent unknown, bounded by that rule.
- **COP semantics:** FAA Form 8260-16 instructions: "If midpoint, leave blank. If not midpoint, enter the mileage from and the identifier of the nearest facility. If a gap exists, the changeover point may be at the middle of the gap; however, leave blank." (8260.19K 8-8-1.h, p.8-109, PDF p.314) [V]. In NASR, `CHGOVR_PT` is the `TO_POINT` on 72 of 464 V/J COP rows and neither endpoint on 392 [V], consistent with "nearest facility, distance from it" across multi-fix navaid-to-navaid spans [I]. An offset COP is placed "taking into consideration the signal strength, alignment error, or any other known condition which affects reception" (8260.3G 14-1-7, p.14-9) [V]: relative-quality evidence between two stations at the MEA.
- 688 V/J segments run VOR to VOR by identifier [V].

### 3.4 FIX_BASE, FIX_NAV (MRAs)

70,089 fixes; `MIN_RECEP_ALT` present on 232 (US 224, BS 7, CA 1); values 2,400 to 29,000 ft [V]. 231 of them have FIX_NAV rows referencing VORTAC 291, VOR/DME 211, VOR 4, LOC 4, TACAN 2, with distance on 359 [V].

Meaning [V]: "At certain navigational fixes, VOR reception from an off-course facility may not be adequate at the lowest MEA ... when the MRA at the fix is higher than the MEA ... the MRA must be established" and "will not be revised unless the reception altitude is changed by 200 feet or more" (8260.19K 2-10-7, p.2-29, PDF p.47). 14 CFR 95.1(f): "the lowest altitude at which the intersection can be determined using the ground-based navigation aids."

Value: the best point-wise positive evidence (reception assured at or above the MRA, at a known position, from a known set of stations). Limits [I]: FIX_NAV lists all defining facilities, not which off-course one is limiting; the 200 ft hysteresis and rounding blur the value; and an MRA exists only where it exceeds the MEA, a selection bias toward weak spots.

## 4. FAA documents

### 4.1 AC 00-31A (VOR/DME/TACAN National Aviation Standard), 1982-09-20, Active

Status verified on the FAA AC page (OPR AJW-143). Scanned; text extraction is noisy, figures read as images.

- Para 23 (Chap 2 p.3-5, PDF p.10-12) [V]: "Service volumes are predicated on both experience and empirical measurements." SSV altitudes are stated **AGL** ("From 1000 feet (305 m) AGL up to and including ..."), not ATH as in the AIM. Restrictions are published by NOTAM. ESVs need "the same signal standards/tolerances" and refer to "Figures 2 through 13 of Appendix 1".
- Para 23.d [V]: azimuth usable "from the radio horizon up to an elevation angle of approximately 60 degrees for VOR components and approximately 40 degrees for TACAN"; DME "not less than 60 degrees". This is the overhead-cone angle the AIM does not give.
- Figures 2-4 and 2-5 (Chap 2 p.7, PDF p.14) [V, values read by eye]: lower edge of the T SSV rises from about 0 ft at about 6.5 nm to 1,000 ft at 25 nm; of the L/H SSV from about 0 ft at about 10 nm to 1,000 ft at 40 nm. These are the curves behind AIM FIG 1-1-2/1-1-3 [I].
- Para 53 (p.20) [V]: VOR minimum signal power density -120 dBW/m2 (95% time availability) throughout the operational service volume; about -34 dBW/m2 maximum nearest the station; -120 dBW/m2 equals -123 dBW from a lossless isotropic antenna at 118 MHz.
- Appendix 1 (PDF p.40-48) [V]: "conservative assumptions have been made for the inputs to the propagation model"; "intervening terrain may increase the transmission path loss. Should this occur, it may be necessary to reduce the service volume accordingly." Airborne link budget examples (para 3.a). Figure 1: signal level vs percent time (95% is about 3 dB below the 50% level).
- **Figure 2, "VOR Signal Strength in Space - Long Range"** (Appendix 1 p.5, PDF p.44) [V]: contours of -100, -114 and -120 dBW/m2 versus distance (0 to 220 nmi) and altitude AGL (0 to 100,000 ft), for "100 W (20 dBW) Transmitter Power, 3 dB Cable Losses (Ground), 2.2 dBi Mainbeam Antenna Gain, 19.2 dBW EIRP, 118 MHz", 95% time, with the note that it does not show the cone of confusion. Approximate -120 dBW/m2 contour read by eye: about 10,000 ft at 100 nmi, 20,000 ft at 140 nmi, 34,000 ft at 180 nmi, 52,000 ft at 220 nmi [I, eye reading]. Figures 3 to 13 are TACAN and DME curves. The propagation model is not named [V]; IF-77 or its predecessor is likely [I].
- What it does not contain: no terrain-dependent curves, no per-station data, no short-range or low-angle VOR curve.

### 4.2 FAA Order 8200.48 is not service-volume policy

[V]: Order 8200.48 (eff. 9/20/2024, CHG 1 dated 04/02/2025) is "Flight Inspection Equipment Standards" (the FAA page titles it "Flight Inspection Equipment Requirements"). Relevant only for measurement accuracy: Appendix A (p.A-1) lists VOR coverage field strength 90 uV/m with 3 dB absolute maximum uncertainty; Appendix B lists DME coverage -89 dBW/m2 with 5 dB uncertainty. An unrelated cancelled 1994 *Notice* 8200.48 concerned a "22uv signal strength coverage requirement" [D].

Service volume and ESV policy actually live in:

- **Order 6050.32B** (Spectrum Management, Active since 2005-11-17, with CHG 1-3) Appendix 3 Section 6, para 51-57 (p.165-168, PDF p.414-417) [V]: ESVs are "frequency engineered just like the parent facility"; "power availability curves are in altitude AGL" while "ESVs are designated in altitude MSL"; Figure 165 minimum power available VOR -123.0 dBW at 117.95 MHz, DME/TACAN -114.5 dBW above 18,000 ft and -109.0 dBW below; Figure 166 "Power Available - VOR" curves with a worked example (160 nmi needs 26,000 ft AGL); "If the signal level requirement is marginal, flight inspection can determine the minimum altitude"; ESV radial tolerance +/-4.5 degrees; process runs through ESVMS. Its FPSV and D/U tables are the interference side (what sets MAAs) [I].
- **Order 8260.19K** 2-4-3 (p.2-6/2-7, PDF p.24-25) [V]: ESV requests go through the FMO, then flight inspection; "An ESV is prepared and processed electronically via the ESVMS via the FAA Intranet web site"; paired VOR and DME must have identical ESVs.
- **Order 8200.1D** Chapter 22 (ESV flight inspection) and 11.4.g [V]: "ESV(s) are required only when procedural use is predicated on a NAVAID's performance outside of the SSV"; evaluated on one transmitter.

### 4.3 Orders 8260.19K and 8260.3G (airway and navaid usability)

[V] 8260.19K 3-1-2.a (PDF p.62): MEA, MRA, MAA, MOCA, MCA and COP "are established after it has been determined that the navigation aids to be used are adequate and so oriented on the airways or routes that signal coverage is acceptable". 2-10-8: flight inspection confirms "facility performance at the proposed operational altitudes". 2-9-1: "Even though gaps in navigation course guidance may be approved, reliable communications coverage ... at minimum en route IFR altitudes (MEA) must be available" (so the MEA also carries a communications floor). 8260.3G Appendix definition 118: the service volume is a region "within which a signal of usable strength exists ... not operationally limited by co-channel interference", advertised as "a simple cylinder". 8260.3G chapter 14 (en route) carries the COP (14-1-7) and gap (14-4-1) rules quoted above.

### 4.4 Flight inspection (8200.1D) and VOR MON

- VOR tolerance [V]: "Received RF signal strength must equal or exceed 5 uv or -93 dbm" (8200.1D VOR tolerance table, p.11-29).
- Coverage check [V] (11.4.f(2), p.11-8/11-9, PDF p.137-138): FISSV for T is 25 nm and 1,000 ft above facility antenna elevation (or 1,000/2,000 ft above intervening terrain by map study); L/H 40 nm; "VL" and "VH" facilities "must be inspected to 70 nm and 5,000 ft above facility antenna elevation"; one orbit at the FISSV or at "Altitudes high enough to receive in-tolerance signals. If these altitudes are higher ... facility restrictions and NOTAM action are required"; restrictions are confirmed by radials and may be grouped.
- VOR MON [V]: FAA slides of 22 July 2025, slide 8: "MON VORs will be flight inspected, and their class codes changed to the new SSVs. To Date, 430 out of 502 new VOR SSVs have been published"; Phase 1 discontinued 82, Phase 2 plans 220; "200 out of 302 VORs have been discontinued". 8200.1D Appendix C para 2 (p.C-9) describes VOR MON SSVs. AIM 1-1-3.f promises "nearly continuous VOR signal coverage at 5,000 feet AGL across the NAS, outside of the Western U.S. Mountainous Area".
- **Station list:** no public list of retained MON VORs was found [V for the AIM and slides; search only otherwise]. The 2016 Federal Register notice lists discontinuance *candidates*. The usable proxy is NASR `ALT_CODE` in {VL, VH}: 486 stations in this cycle, against 502 planned [V counts, I equivalence].

### 4.5 Flight inspection reports and data sheets (owner action only)

[V] Order 8240.36N (FIRPS, 08/30/2015) p.1: "Flight inspection reports, data sheets, recordings, electronic media, photographs, and correspondence generated during the flight inspection of navigational aid (NAVAID) facilities ... are examples of federal records ... public may request access to federal records upon written request, unless classified". Custodian: Flight Inspection Records Team (405-954-1862, FIRPS@faa.gov), FIRPS is internal (fiog.faa.gov). Relevant forms: FAA 8240-22 Facility Data, 8240-3 VOR orbital worksheet [D]. The route is a written FOIA request to the FAA [I]. What a report would contain: orbit signal strength every 20 degrees, restriction basis, ESV results (8200.1D 11.4.f) [I].

### 4.6 ESV Management System

Not publicly downloadable. 8260.19K says FAA Intranet [V]. Secondary sources describe a separate military module (esvmsmil.faa.gov) requiring registration, and PIV-based internal access [D]. No public ESV listing or NASR field exists [V: no NASR column or remark mentions ESV]. ESVs are only indirectly visible: an airway, MRA or procedure beyond a station's SSV implies one [I].

## 5. Terrain

| Dataset | Resolution | Format | Size | License |
|---|---|---|---|---|
| USGS 3DEP 1 arc-second | ~30 m | GeoTIFF, 1x1 degree tiles (`StagedProducts/Elevation/1/TIFF/`), float32 | ~52 MB per tile (n40w099: 53,007,901 bytes) [V] | Public domain: "USGS-authored or produced data and information are considered to be in the U.S. Public Domain" (USGS copyrights page) [V] |
| USGS 3DEP 1/3 arc-second | ~10 m | same, 10,812 px tiles | up to ~470 MB per tile uncompressed [I]; TNM API returned total 4,799 1/3" GeoTIFF items for the CONUS bbox (all versions) [V] | Public domain |
| USGS 3DEP 1 m / 1/9" | 1-3 m | lidar-derived, partial coverage | very large | Public domain |
| SRTM GL1 | ~30 m global 60N-56S | GeoTIFF/HGT | ~25 MB per tile | Public domain per USGS EROS page [D] |
| Copernicus GLO-30-F / GLO-90-F | 30 m / 90 m global | COG | ~25-50 MB per GLO-30 tile [I] | Free, worldwide, without time limit; reproduction, distribution, adaptation; must carry "(c) DLR e.V. 2010-2014 and (c) Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved" (or "produced using ..." when modified) and the no-liability sentence; must not imply endorsement [V, licence PDF Articles 4-6] |

CONUS at 1 arc-second is roughly 850-950 land tiles, about 45-50 GB raw [I]. Copernicus is DSM (includes canopy and buildings), 3DEP and SRTM are closer to bare earth or mixed [I]; for VHF diffraction a DSM is arguably the better obstacle surface.

**Radial profile size per station** (int16 metres, one profile per radial) [V arithmetic]:

| Radius | 30 m, 360 radials | 90 m, 360 | 90 m, 720 | 250 m, 720 | 1 km, 360 |
|---|---|---|---|---|---|
| 40 nm | 1.8 MB | 0.6 MB | 1.2 MB | 0.4 MB | 0.05 MB |
| 70 nm | 3.1 MB | 1.0 MB | 2.1 MB | 0.75 MB | 0.09 MB |
| 130 nm | 5.8 MB | 1.9 MB | 3.9 MB | 1.4 MB | 0.17 MB |
| 200 nm | 8.9 MB | 3.0 MB | 5.9 MB | 2.1 MB | 0.27 MB |

All 820 stations at 130 nm: about 4.7 GB at 30 m, 1.6 GB at 90 m, 1.1 GB at 250 m with 720 radials. At 130 nm one degree of azimuth spans 4.2 km, so along-radial sampling finer than a few hundred metres buys little unless azimuth is also refined [I]. A per-station horizon-angle table (radial x distance) is orders of magnitude smaller than raw profiles [I]. Precomputation is offline work; nothing here would ship as a runtime dependency.

## 6. Propagation models

**NTIA ITM (Longley-Rice), `NTIA/itm` v1.4** [V README and LICENSE]: 20 MHz to 20 GHz; terminal heights 0.5 to 3,000 m; distance "greater than 1 km"; inputs: heights, climate (7 classes), surface refractivity N0 (250-400), frequency, polarization, ground permittivity and conductivity, variability mode, and either a terrain profile `pfl` (point-to-point) or delta-h and siting (area mode); time/location/situation percentages. License: NTIA release (17 U.S.C. 105, worldwide royalty-free grant, "Modified works should carry a notice stating that you changed the software", acknowledgment requested). Suitability [I]: frequency fits; the 3,000 m (about 9,800 ft) height cap excludes most en route altitudes; it was built and validated for ground-to-ground paths. Usable for low-altitude, terrain-shadowed cases only.

**ITU-R P.528-5 (09/2021), In force (Main)** [V, ITU page]: "A propagation prediction method for aeronautical mobile and radionavigation services using the VHF, UHF and SHF bands", 100 MHz to 30 GHz, so 108-118 MHz is in range. Inputs: distance, both terminal heights (1.5 to 20,000 m, h1 <= h2), frequency, polarization (VOR is horizontal, AC 00-31A para 51), time percentage (1-99). Outputs basic transmission loss, free-space loss, mode (LOS, diffraction, troposcatter). It assumes "a smooth (terrain parameter h = 0) Earth", a continental temperate climate, isotropic antennas (Annex 1) [V]; it ignores terrain blockage, so it is the natural physical baseline and terrain must come from elsewhere [I]. The ITU zip contains tabulated curves including 100 MHz and 125 MHz (1,005 rows each, Lb at 1, 5, 10, 50, 95%) and C++ integral software [V].

ITU availability and reuse [V]: page shows "Access : Free Download"; the PDF states "(c) ITU 2022 All rights reserved. No part of this publication may be reproduced, by any means whatsoever, without written permission of ITU." The zip's integral software carries no license file; its readme names NTIA/ITS as author [V]. So: free to read and use as a reference; bundling the ITU text or tables in a GPL repo would need ITU permission [I]; the clean route for code is `NTIA/p528` (v5.1 = P.528-5, same NTIA release as ITM) [V]. Ports exist under MIT (Python, Rust) [D].

**IF-77** (ITS-FAA-1977), `NTIA/if77-gierhart-johnson` [D]: 0.1 to 20 GHz air-ground model with irregular-terrain and horizon handling; P.528's ancestor and likely the model behind AC 00-31A Appendix 1 and 6050.32B power curves [I].

**Measurement datasets** [V where stated]: no public machine-readable aeronautical VHF dataset was found. NTIA's Legacy Radio Propagation Data page holds ground-to-ground sets (1944-1995) [D]. FAA-RD-79-9 (Johnson and Gierhart, Aug 1979) compares IF-77 with "approximately 870,000 hours of data" on 242 paths, including VOR ground-to-air flights at 110.5 MHz from FAA-RD-75-165,I (aircraft at 152 to 3,048 m, 40 nm and 25 nm D/U facility separations) [V, PDF p.3, 36-44]. Those exist only as plots; it notes measured levels about 5.5 dB lower on "from facility" flights and visible terrain-reflection lobing that the median model omits [V, PDF p.41].

**Receiver side (separate model)**: the only public anchors found are the -120 dBW/m2 / -123 dBW standard, the AC 00-31A airborne budget examples (-128 dBW receiver sensitivity in example 1), and the 5 uV (-93 dBm) inspection tolerance [V]. Receiver MOPS (RTCA DO-196) and ICAO Annex 10 / Doc 8071 are not free [I, not checked].

## 7. Validation strategy outline (what can and cannot be validated)

Independent evidence usable as held-out validation, in descending strength [I]:

1. **MRAs (232 fixes)**: point positives at known positions; withhold all, or a geographic fold. Test: model reception at MRA true, and ideally at MRA minus 200 to 500 ft from the off-course station plausibly false.
2. **Parsed NAV_RMK restrictions (6,358 clauses, 642 stations)**: sector, distance and altitude negatives. Hold out whole stations (not clauses) to avoid leakage between adjacent sectors.
3. **MEA minus GNSS MEA (655 segments)**: interval evidence for a signal-driven floor along a segment.
4. **Offset COPs (464)**: relative strength ordering of two stations along a segment.
5. **Non-default MAAs (26 V, 96 J)**: interference ceilings; only validate if the model includes co-channel interference.
6. **Signal gaps (88)**: weak negatives (somewhere on the segment, extent unknown, bounded by the 8260.3G gap length rule).
7. **VOR MON claims**: VL/VH stations should be received to 70 nm at 5,000 ft above antenna except inside published restrictions; and AIM's "nearly continuous coverage at 5,000 ft AGL" outside the WUSMA as a network-level check.
8. **AC 00-31A Figure 2 and P.528 tables**: physics regression for the flat-earth baseline, not field truth.

Rules [I]: decide the held-out sets before any calibration; never calibrate and score on the same station; report results by class (T/L/H/VL/VH) and terrain type, since the MON inspections and restrictions concentrate on VL/VH.

No public ground truth exists for: actual signal strength anywhere; reception outside the SSV where no airway, fix or procedure uses the station (ESVs are not public); restriction boundaries finer than the published envelope; time variability at a point; overhead-cone behavior beyond the 60 degree statement; DME downlink (aircraft-to-ground) limits; receiver-specific behavior (flag thresholds, capture of co-channel stations).

## 8. Possible owner actions (external requests, none taken)

1. FOIA request to the FAA for flight inspection reports and facility data sheets of a small sample of VORs (custodian: Flight Inspection Records Team; legal basis per 8240.36N p.1). Ask for orbit signal-strength recordings, restriction basis and ESV inspection results. Possibly fees and long delays.
2. FOIA request for an extract of the ESV database (ESVMS / national ESV database in 6050.32B 57.b-c): station, radials, distance, altitude limits.
3. Ask the FAA (VOR MON program office) for the authoritative MON station list and the 502 planned VL/VH reclassifications.
4. Ask ITU for written permission if WebGlass ever needs to redistribute P.528 text or tables (not needed if `NTIA/p528` is used).
5. Ask NTIA/ITS whether the FAA-RD-75-165 VOR flight measurement data survive in digital form.
6. Request FAA Form 8260-16 records for the 88 signal-gap segments to get gap extents.

## 9. Open questions

1. Is NASR `ELEV` the ground elevation or the antenna elevation? AIM uses ATH, AC 00-31A AGL, 8200.1D "above facility antenna elevation", 6050.32B AGL curves with MSL ESVs. The datum matters by tens of feet to over a hundred.
2. Which edition governs the SSV table for implementation: NAV DATA LAYOUT p.6 wording or AIM TBL 1-1-1? They agree on radii, differ in band wording and the above-FL450 case.
3. Does `CHGOVR_PT_DIST` always measure from `CHGOVR_PT`? Supported by the 8260-16 instructions, not stated in the layout.
4. 486 VL/VH in NASR against 502 planned: which 16 remain, and are any VL/VH stations not MON?
5. Do restriction radials refer to the station's published magnetic variation (MAG_VARN year) rather than current variation? Needed to place them geographically.
6. Is there any public record of gap extents (Part 95 Federal Register amendments, charts) that could be machine-extracted?
7. What propagation model and assumptions produced AC 00-31A Figure 2 and 6050.32B Figure 166 (IF-77 is likely, not stated)?

## 10. What this does not establish

- It does not establish that any model built from these sources reproduces real reception. All operational evidence is conservative, rounded and selection-biased (published where a procedure needs it, restricted where inspection failed).
- It does not provide transmitter power, antenna patterns or EIRP per station: NASR has no VOR power, and AC 00-31A gives one nominal 19.2 dBW EIRP.
- It does not give ESV contents, flight inspection measurements, or gap extents: all are non-public or owner-request only.
- It does not verify the IF-77 license text, the SRTM use constraints metadata, or the ESVMS access details beyond what is marked [D].
- It does not evaluate model accuracy of ITM, P.528 or IF-77 at 108-118 MHz against measurements; FAA-RD-79-9 contains such comparisons as plots, not read in detail.
- It does not make any legal determination about redistributing ITU or Copernicus material; terms are stated as written for Chris to decide.
- Counts are for one NASR cycle (2026-11-26, airways 2026-10-29) and will drift with VOR MON discontinuances.
