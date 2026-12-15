# Track B, deliverable C: GPS and WAAS for WebGlass

Research only. No repo changes, no accounts, no purchases, no contact with any organization. All downloads are public files, retrieved 2026-12-15, stored one source per directory under `scratchpad/research/gps/`. Garmin guides were already downloaded under `scratchpad/docs/`.

Markers:

- **[V]** verified: I read it in the downloaded file at the page given (PDF page = physical page; "p." = printed page label).
- **[C]** computed or measured by me from downloaded data (script `scratchpad/research/gps-scripts/bench.mjs`).
- **[I]** inference or design proposal.
- **[U]** reported by a search result or secondary page; not checked against the primary document.

Working Title (WT) code is reading-only (MSFS-only license, see deliverable A section 3). Nothing below is taken from WT code; algorithms come from IS-GPS-200, FAA/USG documents, Stanford papers and RTKLIB (BSD-2-Clause).

---

## 1. Data sources

### 1.1 Source register (all retrieved 2026-12-15)

| # | Source, revision | URL | SHA-256 | Access / license |
|---|---|---|---|---|
| S1 | NAVCEN current YUMA almanac (week 401 mod 1024, toa 405504 s) | https://navcen.uscg.gov/sites/default/files/gps/almanac/current_yuma.alm | `db022b7c8791d3455db1de4c19df6ad464db5f11a77d597532c284d1188adfa1` | Public, no login. USG work [I: 17 USC 105]; no terms found on the files |
| S2 | NAVCEN current SEM almanac | https://navcen.uscg.gov/sites/default/files/gps/almanac/current_sem.al3 | `c8a105234b919b3bd0121c12846d86d7f7eb110ce3ee5845380b1b577b847460` | As S1 |
| S3 | NAVCEN archive 2026 DOY 349 (YUMA, SEM): byte-identical to S1/S2 | `.../gps/almanac/2026/Yuma/349.alm`, `.../2026/Sem/349.al3` | same as S1, S2 | As S1 |
| S4 | NAVCEN archive 2000 file 001 (YUMA, SEM; YUMA week 18) | `.../gps/almanac/2000/Yuma/001.alm`, `.../2000/Sem/001.al3` | `a130f118...7085d` (YUMA), `b0b172c0...af070` (SEM) | As S1 |
| S5 | NANUs 2026001, 2026105, 2026106 | `.../gps/nanu/2026/2026106.nnu` etc. | `ed60e181...c33`, `1f53b810...f4f`, `5140de1d...03f` | As S1 |
| S6 | ICD-GPS-240D (NANU, OA, SOF, SEM, YUMA formats), 04-MAR-2021 | https://www.gps.gov/sites/default/files/2025-07/ICD-GPS-240D.pdf | `f458baf07aedac518c807fd21897539257183ba563bde6921ca54d8cdc7d77a5` | Public |
| S7 | IS-GPS-200N, 01-AUG-2022 | https://archive.gps.gov/technical/icwg/IS-GPS-200N.pdf | `54ec544bfe7e6acd97daaa1de0ca248e5abec6b418f23c1a69991e5c7bcf749a` | Public |
| S8 | IRN-IS-200N-003, 19-JAN-2024 | https://www.gps.gov/sites/default/files/2025-07/IRN-IS-200N-003.pdf | `a12ea313d380eb169d99d95fa1441bcd05e1a76cf1678e0c6a6f7a0524c2b391` | Public (not read in depth) |
| S9 | GPS SPS Performance Standard, 5th Ed., April 2020 | https://www.gps.gov/sites/default/files/2025-07/2020-SPS-performance-standard.pdf | `908dc28561b9b16d5a033a830fccc4ec1cf39f1881e3d0212070e25d6e71c556` | Public |
| S10 | WAAS Performance Standard, 1st Ed., 31 Oct 2008 | https://www.gps.gov/sites/default/files/2025-07/2008-WAAS-performance-standard.pdf | `745bbfddc975c17b3797da5a7d4802cb82c2ceb24c8bdd42d2d8b3da1383463f` | Public |
| S11 | FAA WAAS PAN Report #98 (Jul-Sep 2026), v1.0 10/30/2026 | https://www.nstb.tc.faa.gov/reports/FAA_WAAS_PAN_Report_98_v1.0.pdf | `da8f27f37faf06a2228f0c8012af8c9ac3823ac01dfc43b4c3341006329fc3fd` | Public |
| S12 | WAAS PAN #96, #97 (same URL pattern) | `.../FAA_WAAS_PAN_Report_96_v1.0.pdf`, `_97_` | `18a63364...2be`, `1e3c060a...dc` | Public |
| S13 | AC 20-138D with Changes 1-2 (4/7/16) | https://www.faa.gov/documentLibrary/media/Advisory_Circular/AC_20-138D_with_Change_1__2.pdf | `4b6684234ca4fae293fc128115221f8caa6040e528e00fe92faab818219fa26e` | Public |
| S14 | AC 90-105A (3/7/16) | https://www.faa.gov/documentLibrary/media/Advisory_Circular/AC_90-105A.pdf | `915f6b02dc9a95fea80aa410942e968c8a36cf0da13aa71c80bfed1adcb4e1af` | Public |
| S15 | AIM chapter 1 section 1 (HTML). AIM index page shows "Effective: 7/9/2026, Change: Change 3" | https://www.faa.gov/air_traffic/publications/atpubs/aim_html/chap1_section_1.html | `471cdf4b696ed24d5a8bc1e4b5cdc4ccbe5f515d79ed6c53d765fe311bc3f9c2` (HTML changes with site chrome) | Public |
| S16 | EASA ETSO-C145e A1 (CS-ETSO Amdt 16) | https://www.easa.europa.eu/download/etso/ETSO-C145e_A1.pdf | `3bd96dd0c052c6e0c30a4992ea3e06c15bcf41a7da477ed89b3dc54c9b50cb8f` | Public |
| S17 | EGNOS SoL for Aviation SDD, Issue 3.6 (EU, 2024) | https://egnos.gsc-europa.eu/sites/default/files/documents/egnos_sol_sdd_in_force.pdf | `9d5c9e48a2b71a9bb0e21000bdb4a8a5dea8ea1bbf78b83dedbc720688a48a3a` | Public, reuse with source line "Source: EGNOS SOL Service for Aviation - SDD, (c) European Union, 2024" (PDF p.4) [V] |
| S18 | Walter, Enge, "Weighted RAIM for Precision Approach", ION GPS-95 | https://web.stanford.edu/group/scpnt/gpslab/pubs/papers/Walter_IONGPS_1995_wraim.pdf | `c4619dc5d2356bfb49aeab18e5019a6fac9f0f087a01e44c3bc4780581c15121` | Public copy; ION copyright |
| S19 | Walter, Blanch, Kropp, "Satellite Selection for Multi-Constellation SBAS", ION GNSS+ 2016 | https://web.stanford.edu/group/scpnt/gpslab/pubs/papers/Walter_IONGNSS_2016_SatSelection.pdf | `ce1952a67612047917693a9d2265a9d1dfc1a3721eced863bf1c3d1aa54123cc` | As S18 |
| S20 | Blanch et al., "Advanced RAIM User Algorithm Description", ION GNSS 2012 | https://web.stanford.edu/group/scpnt/gpslab/pubs/papers/Blanch_et_al_IONGNSS_2012_B5_nr7_post_submission_rev3.pdf | `399b727f4659d259644aa9d96d5feaea65ebc47c7a08a6850b171090298adbe0` | As S18 |
| S21 | Stanford WAAS 95-G-005 Final Report (closeout) | https://web.stanford.edu/group/scpnt/gpslab/website_files/waas/Stanford_WAAS-95-G-005-Final_Report-Closeout.pdf | `4dc04a9eac340dbddb6580b3d1a9cd20909b0dcfd787387d1fcfb19b5efb3a4e` | Public |
| S22 | RTKLIB (rtklibexplorer) at `c89aadd88d17846874dc56cc76a4755e8790c127`: `src/pntpos.c`, `ephemeris.c`, `rtkcmn.c`, `sbas.c`, `rtklib.h`, `license.txt` | https://raw.githubusercontent.com/rtklibexplorer/RTKLIB/c89aadd8.../src/... | pntpos `fdfce742...712f`, ephemeris `7c3cbcc2...85d`, rtkcmn `ca50ae21...03a`, sbas `75eabf57...de4`, rtklib.h `0e2bef38...95` | BSD-2-Clause (license.txt) [V] |
| S23 | IGS daily merged broadcast nav, BRDC00IGS_R_20263480000_01D_MN.rnx.gz (RINEX 3.04), via BKG | https://igs.bkg.bund.de/root_ftp/IGS/BRDC/2026/348/BRDC00IGS_R_20263480000_01D_MN.rnx.gz | `29b83076d7a571e6188191be40015983edb64323cff0448d5e488e6d44fbaf94` | Anonymous HTTPS at BKG [V]. IGS terms (S24) |
| S24 | IGS Data and Product Disclaimer and Terms of Use, 5 Aug 2020 | https://igs.org/wp-content/uploads/2020/09/IGS-Data-and-Product-Disclaimer-and-Terms-of-Use-200805.pdf | `7b4e253c24073af930c38ac65b30ae5208850c4a5681a0e2c6bbf388e72f8226` | Public |
| G1 | Garmin G1000 NXi Pilot's Guide, Cessna Nav III, 190-02177-00 Rev. A (SW 2501.00 or later) | (already downloaded) `docs/nxi-02177/190-02177-00_A.pdf` | `e9c3cab8b46e65511b1b8d6808594c5d54393fcc8db184691c93fa3846c34fc7` | Garmin copyright; reading only |
| G2 | Garmin G1000 NXi Pilot's Guide, Diamond DA40NG, 190-02257-00 Rev. A (SW 1929.00 or later) | `docs/nxi-02257/190-02257-00_A.pdf` | `b61a59af2850613aa6d02858ca62db71ce5c0801f918139a79a3f1358f8baaf6` | As G1 |
| G3 | Garmin G1000 Pilot's Guide, Cessna Nav III, 190-00498-08 Rev. A (SW 0563.30 or later) | `docs/navIII/190-00498-08_0A_Web.pdf` | `4c0e6bdb875f6fad766e14871d4472e818c4dc4ad81b17d57ef3325a36cb65b4` | As G1 |

Full SHA-256 values for the truncated rows are in the `sha256sum` output reproducible by running it over `scratchpad/research/gps/`.

### 1.2 Almanacs (USCG NAVCEN)

- **Formats** [V S6 ICD-GPS-240D section 40, p.31-35]: the Control Segment provides the almanac in YUMA ("easy-to-read") and SEM ("intended as input for software tools") formats. SEM parameters are defined by IS-GPS-200 20.3.3.5.1.2 and Table 20-VI. Health: decimal representation of the 6-bit NAV health word (000 healthy, 063 etc.), Table 40-I, p.31.
- **Units differ** [C]: SEM stores angles in semicircles and inclination as an offset from 0.30 semicircles; YUMA stores radians and full inclination. Check on S1/S2: (0.30 + 4.158e-3) x pi = 0.95554 rad equals YUMA 0.9555406; my parser reproduces identical satellite positions from both files (max difference 0.0 m at 0.1 m resolution, 32 PRNs).
- **Week number is truncated** [V S1]: YUMA "week: 401" is the week modulo 1024 (third rollover era: 401 + 2048 = GPS week 2449, starting 2026-12-13) [C]. The S4 file from 2000 says "Week 18" (week 1042 mod 1024). Full week must come from the file date or archive context, never from the file alone [I].
- **Archive depth** [V]: the NAVCEN archive form (https://navcen.uscg.gov/archives, type GPS) accepts years 1995 to 2026, but returns no almanac or NANU files for 1995-1999. 2000 returns 54 YUMA / 50 SEM files (sparse); 2026 returns 346 files (001 to 349, daily, gaps). URL pattern `https://navcen.uscg.gov/sites/default/files/gps/almanac/YYYY/{Yuma|Sem}/NNN.{alm|al3}` (older years use upper-case `.ALM`, e.g. 2010). NNN is not always day-of-year in sparse years [V by listing, I for the meaning]. Older almanacs (pre-2000) were not found at NAVCEN; other archives (e.g. CelesTrak) were not checked.
- **Validity** [V S7 IS-GPS-200N 20.3.3.5.2.1-2, p.124-125]: almanac ephemeris URE (estimated, 1 sigma) is 900 m in normal operations, 900-3,600 m short-term extended, 3,600-300,000 m long-term extended; "URE values generally tend to degrade quadratically over time". toa is about 70 h after first transmission and GPS time differs from toa by less than 3.5 days during transmission. Almanac clock terms give a URE component under 135 m, truncation error up to 150 m plus 50 m/day (20.3.3.5.2.3, p.126). ICD-GPS-240D 40.3 (p.31): "the orbital description data is generally usable for months, the satellite health may change at any time." Consequence: the current almanac's toa (2026-12-17 16:38 GPST) is in the future relative to its retrieval [C].

### 1.3 NANUs

- Format and types [V S6 section 10, PDF p.23-25]: FCSTDV, FCSTMX, FCSTSUMM, UNUSUFN, UNUSABLE, UNUNOREF, USABINIT, LAUNCH, DECOM, plus general; machine-readable SOF (satellite outage file) as XML (PDF p.34-37). Sample S5 2026106: FCSTSUMM, SVN67/PRN06 unusable 03 DEC 2026 1609Z to 04 DEC 2026 0159Z [V].
- Archive: same NAVCEN form; 2000 onward (2000: 204 files; 2026: 106 files to date) [V]. URL `.../gps/nanu/YYYY/YYYYNNN.nnu`.
- Use [I]: NANUs are the authoritative source for historical "satellite unusable" intervals. A replay of a past date should apply them as health overrides on top of the almanac health word.

### 1.4 Broadcast ephemerides (CDDIS, IGS)

- **CDDIS** requires a NASA Earthdata login: `https://cddis.nasa.gov/archive/gnss/data/daily/2026/brdc/` answers HTTP 302 to `urs.earthdata.nasa.gov/oauth/authorize` [V]. Free, but an account; not used.
- **BKG (IGS regional data center)** serves the same IGS merged file anonymously over HTTPS [V]: `https://igs.bkg.bund.de/root_ftp/IGS/BRDC/YYYY/DDD/BRDC00IGS_R_YYYYDDD0000_01D_MN.rnx.gz` (also BRDC00WRD, BRDM00DLR, BRD400DLR). The year index starts at 1991 [V listing; contents of early years not checked].
- S23 contains 447 GPS records and 10,701 SBAS records for one day, RINEX 3.04 with `GPSA`/`GPSB` Klobuchar coefficients in the header [V]. SBAS records exist for S31, S33, S35 (= PRN 131, 133, 135), among others [V].
- **IGS terms** [V S24]: data "provided openly ... for use without restriction ... free of cost"; users "agree to appropriately cite and attribute"; "should not be used for any life-critical functions". No formal license (not CC). IGN and ESA GSSC mirrors were not tested.
- Why it matters [I]: broadcast ephemeris (2 h updates, 4 h fit) gives meter-level truth orbits for a date, and the Klobuchar alpha/beta that NAVCEN almanac files do not carry.

### 1.5 Performance standards and specifications

- **SPS PS 2020** (S9) [V]: URE 7.0 m 95% global over all AODs, 9.7 m 95% at any AOD, 388 m 95% after 14 days without upload (Table 3.4-1, p.44); URE NTE = 4.42 x IAURA, 1e-5/h probability, timely alert 8 s at the antenna plus 2 s receiver (3.5, Table 3.5-1, p.47); PDOP <= 6 at 98% global, 88% worst site, 5 degree mask (Table 3.8-1, p.57); baseline 24-slot constellation (Tables 3.2-1, 3.2-3, p.38-40); global ensemble DOP percentiles (Table B.3-1, p.B-25: 50% HDOP 0.945 / VDOP 1.535 / PDOP 1.815; 99% 1.655 / 2.925 / 3.305); position accuracy 8 m H / 13 m V 95% (p.B-26).
- **IS-GPS-200N** (S7) [V]: Table 20-IV user equations (p.106-109); Table 20-VI almanac parameters (p.115); almanac usage 20.3.3.5.2.1-3 (p.124-126); Klobuchar model 20.3.3.5.2.5 and Figure 20-4 (p.128-132; "at least a 50 percent reduction" in single-frequency RMS iono error, p.128); 50 bps, 1500-bit frame, subframes 4/5 subcommutated 25 times (20.3.2, p.79). Latest change notice IRN-IS-200N-003 (S8). Later PCNs (RFC-00519 integrity support message, RFC-00544) were under public review in 2025 [U].
- **WAAS PS 2008** (S10) [V]: protection cylinder concept and HMI definition (Figure 1.7-2, p.8); TTA 6.2 s (p.7, p.14); message types incl. MT 0, 1, 2-5, 6, 7, 9, 17 ... (Table 2.1-1, p.12); service requirements (Table 3.2-1, p.20): En Route HAL 2 NM, Terminal 1 NM, LNAV 556 m, LNAV/VNAV 556 m / VAL 50 m, LPV 40 m / 50 m, LPV-200 40 m / 35 m; TTA 15 s en route/terminal, 10 s LNAV and LNAV/VNAV, 6.2 s LPV/LPV-200. The PS defers PL equations to DO-229 ("as defined in ... RTCA/DO-229, incorporated by reference, in TSO-C145/146", p.8).
- **WAAS Test Team** (S11, S12) [V]: PAN #98 Table 1-1 (PDF p.8) service thresholds LNAV HPL <= 556 m, LNAV/VNAV HPL <= 556 m and VPL <= 50 m, LP HPL <= 40 m, LPV HPL <= 40 m and VPL <= 50 m, LPV200 HPL <= 40 m and VPL <= 35 m; PA-mode receiver rules (all corrections, corrected satellites only, no GEO mixing, UDRE <= 15 m) and NPA-mode rules (mixing allowed, Klobuchar allowed, FD/FDE without SBAS) on the same page. Quarterly since 1999; file pattern `FAA_WAAS_PAN_Report_NN_v1.0.pdf`.
- **WAAS GEO PRNs** [V S11 PDF p.8]: PRN 131 (SM9), 133 (S15), 135 (G30). Longitudes from S23 SBAS ephemeris [C]: PRN 131 at 117.00 W, PRN 133 at 129.16 W, PRN 135 at 125.00 W. PAN #81 (2022) still listed PRN 138 and noted PRN 135 added 25 Apr 2022 [U]. Garmin guides list SBAS PRNs as "120-138" (G1 p.21) [V].

### 1.6 RTCA DO-229, TSOs and what is public

- **DO-229 is paywalled.** DO-229F (11 June 2020, about 540 pages; "technically equivalent" to DO-229E) sells for about USD 551 at RTCA and USD 570 at Accuris [U]. Not purchased.
- **TSO-C145e/C146e** (effective 5 May 2017) invoke DO-229E [U for FAA dates; V for the EASA twin S16, PDF p.2-5: ETSO-C145e invokes DO-229E sections 1.4, 2.1.4.1.5, 2.4, 2.5, Appendix G]. Whether an FAA revision "f" exists was not confirmed.
- **AC 20-138D Change 2** (S13) [V]: still the published AC; AC 20-138E was "under review" with a 12/31/26 target in RTCA/FAA status reports [U]. Public content useful here: prediction program rules (para 5-2.3, p.29-30: mask >= 5 degrees for approach, max RAIM/FDE outage 5 min for approach, +/-15 min window in <= 5 min steps); TSO-C145 sensors remove the TSO-C129 "RAIM check 2 NM before FAF" (p.36); LP/LPV position output at a minimum 5 Hz (PDF p.130, about p.119).
- **AC 90-105A** (S14) [V PDF p.27, 9.3.2]: RAIM prediction via SAPT (sapt.faa.gov) or the receiver, each SAPT prediction valid within 5 min and 7.5 NM.
- **AIM 1-1-17 (GPS) and 1-1-18 (WAAS)** [V S15]: numbering confirmed. RAIM needs 5 satellites or 4 plus baro-aiding to detect, 6 or 5 plus baro to isolate/exclude; approach arming at 30 NM, active 2 NM before FAWP with CDI ramp +/-1 to +/-0.3 NM; RAIM failure before FAWP: do not descend, after FAWP: climb and miss; WAAS service-level annunciation rules and scaling (quoted in section 3).
- **Public route to DO-229 content** [V]: the Stanford closeout report (S21, PDF p.3) states Stanford "created Appendices E (Weighted RAIM), J (Protection Level Formulation), and P (IGP selection rules) of RTCA DO-229". The corresponding Stanford papers (S18, S19) are public and give the equations. RTKLIB `sbas.c` encodes the DO-229 UDREI and GIVEI variance tables and fast-correction degradation factors (section 2.7). The EGNOS SDD (S17, PDF p.48-49) defines HPL/VPL and points to DO-229 Appendix J. **Not public**: message timeouts by mode, MT 10 degradation formulas in full, the exact NPA K factor, Class 1-4 annunciation requirements, test procedures [I, from what was found].

### 1.7 Time validity: simulation date vs almanac epoch [I]

Rules for WebGlass (proposal):

1. Every almanac snapshot carries `{ fullWeek, toa, source, retrieved, sha256 }`. `fullWeek` is resolved at import (file date + truncated week), never at runtime.
2. The provider computes `age = tSim - tAlmanac` every epoch and exposes it in its output. Classes, using IS-GPS-200 values: `current` (|age| < 3.5 d, the broadcast span), `stale` (3.5 d to a configurable limit, e.g. 30 d; geometry fine for training, health unreliable), `expired` (beyond limit). `expired` never produces a fix silently: the host must have opted in with `allowExpiredAlmanac`, and the output carries `dataQuality: 'expired-almanac'`.
3. Policies, chosen explicitly by the host: `archive-exact` (use the NAVCEN archive file whose transmission window covers tSim, plus NANUs; for 2000 onward), `fixed-snapshot` (bundled almanac, age reported), `nominal-24` (SPS PS Table 3.2-1 slots, dateless, for deterministic tests), `external` (host supplies orbits).
4. The almanac is used as **truth geometry** in the simulation; it is not a real-world truth. The simulated receiver's "broadcast" orbit/clock error is modeled on top (section 2.3). For past dates where meter-level geometry matters (e.g. reproducing a known outage), use S23-type broadcast ephemerides instead.
5. Week rollover (1024) and end-of-week crossover (tk +/- 302,400 s, IS-GPS-200 Table 20-IV note, p.106) are unit-tested.

---

## 2. Algorithms (primary sources; RTKLIB as code reference)

### 2.1 Satellite position from the almanac [V S7]

IS-GPS-200N Table 20-IV (p.106-109) with the almanac substitutions of 20.3.3.5.2.1 (p.124): toe -> toa; all harmonic terms (Cuc, Cus, Crc, Crs, Cic, Cis), delta-n and IDOT are zero; inclination i = 0.30 semicircles + delta-i (SEM) or given directly (YUMA). Steps: A = sqrtA^2; n0 = sqrt(mu/A^3) with mu = 3.986005e14 m^3/s^2 and OmegaE_dot = 7.2921151467e-5 rad/s (p.106); tk = t - toa with week crossover; Mk = M0 + n0 tk; Kepler E = M + e sin E (minimum three iterations); true anomaly nu; u = nu + omega; r = A(1 - e cos E); Omega = Omega0 + (OmegaDot - OmegaE_dot) tk - OmegaE_dot toa; ECEF x = r cos u cos Omega - r sin u cos i sin Omega, y = r cos u sin Omega + r sin u cos i cos Omega, z = r sin u sin i (p.107). Clock: dt_sv = af0 + af1 tk (p.126). t is transmit time (receive time minus range/c), and Earth rotation during signal transit must be applied (Sagnac) [I standard; RTKLIB `geodist` rtkcmn.c:3612 applies it].

RTKLIB reference: `alm2pos` (ephemeris.c:149-190) [V]; broadcast-ephemeris version `eph2pos` (ephemeris.c:222), `eph2clk` (:191). Note: `alm2pos` uses `alm->i0` as full inclination, so a SEM reader must convert [V code].

### 2.2 Visibility, masks, channels, acquisition, starts

- **Elevation/azimuth** [V RTKLIB]: `satazel` (rtkcmn.c:3631) on ENU line-of-sight from `ecef2enu` (:2175); `ecef2pos` (:2123) for geodetic.
- **Masks**: elevation mask 5 degrees is the SPS PS service-volume convention (p.42) and the AC 20-138D minimum for approach prediction (p.30) [V]. Proposed additional masks [I]: (a) body-frame antenna mask from aircraft attitude (top-mounted patch, zero gain below the wing plane), (b) terrain mask from a horizon profile, (c) per-satellite C/N0 = f(elevation, antenna gain) with a tracking threshold. None of these have a public Garmin specification.
- **Health**: almanac health word (ICD-GPS-240D Table 40-I, p.31) plus NANU overrides; unhealthy SVs are tracked but never used [I].
- **Channels**: Garmin guides do not state channel counts (searched G1-G3; not found). WAAS PS mentions GEO ranging; the 2016 Stanford paper (S19 p.1-3) treats limited channels and selection by "downdate" C(i) = C + S_i S_i^T / p_ii (eq. 6-7). Channel count is a tunable [I].
- **Acquisition stages** (Garmin, G1 p.21) [V]: no bar = searching; hollow = found, collecting data; light cyan = data collected, usable; green = used in solution; checkered = excluded by FDE; "D" = used in differential computation. "Each satellite has a 30-second data transmission that must be collected ... before the satellite may be used" (G1 p.21; G2 p.20; G3 p.28).
- **Starts** [V S7 p.79 for frame timing; I for the model]: frame 30 s (subframes 1-3 carry clock/ephemeris every 30 s); full almanac needs 25 frames = 12.5 min. Model: hot start = valid ephemeris and position: tracking-limited, a few seconds; warm = valid almanac, position and time, no ephemeris: search plus >= 30 s per SV (Garmin's 30 s rule); cold = no almanac: blind search, then 30 s ephemeris per SV, almanac after 12.5 min. Garmin: "uses satellite orbital data ... and last known position to determine the satellites that should be in view" (G1 p.18). All durations are seeded tunables, not Garmin-specified.
- **Solution states** (G1 p.18) [V]: ACQUIRING, 2D NAV, 2D DIFF NAV, 3D NAV, 3D DIFF NAV; SBAS "Inactive" until differential fix complete, then 3D DIFF NAV and SBAS "Active".

### 2.3 Pseudorange measurement model (deterministic, seeded) [I, values sourced where marked]

rho_i = |r_sv(t_tx) - r_rx(t_rx)| + Sagnac + c(dt_rx - dt_sv,true) + I_i + T_i + E_orb/clk,i + M_i + n_i (+ fault_i)

| Term | Model | Source for magnitude |
|---|---|---|
| Receiver clock | random walk bias and drift, seeded; solved as a state | [I] |
| Satellite orbit and clock error (broadcast minus truth) | per-SV slowly varying process (Gauss-Markov, tau about 1-2 h) scaled so the global URE is 3.6 m 1 sigma (7.0 m 95%); grows with age of data | SPS PS Table 3.4-1 p.44, p.B-24 [V] |
| Ionosphere truth | Klobuchar(alpha, beta) x (1 + seeded field variation) or a separate "truth" map | IS-GPS-200 Figure 20-4 [V]; residual after Klobuchar about 50% of RMS (p.128) [V] |
| Ionosphere correction | Klobuchar (no SBAS) or WAAS grid (SBAS); residual = truth - correction | RTKLIB `ionmodel` rtkcmn.c:3688, `ionmapf` :3735, `sbsioncorr` sbas.c:670 [V] |
| Troposphere | Saastamoinen or MOPS model for both truth and correction, with a small residual | RTKLIB `tropmodel` rtkcmn.c:3791, `sbstropcorr` sbas.c:756 [V] |
| Multipath, noise | elevation-dependent sigma, a + b/sin(el), correlated multipath with tau of tens of seconds | RTKLIB `varerr` pntpos.c:51 form [V]; UEE 2.3 m 1 sigma for a modern SF receiver, SPS PS p.B-24 [V] |
| Faults | step, ramp, or "plausible but wrong" bias on one SV (or GEO correction) | [I] |

Determinism: one PRNG per error process, seeded from `(scenarioSeed, PRN, processId)`, advanced on simulation time, not wall-clock, so pause/replay is bit-reproducible [I]. "Plausible but wrong" faults: slow ramps (e.g. 0.1-1 m/s) that stay under the RAIM threshold for a while; a bias aligned with the worst "slope" satellite; a bad WAAS fast correction with a small UDRE (an underbound, i.e. potential HMI per WAAS PS p.8) [I].

### 2.4 DOP and weighted least squares [V]

- G rows [ -los_e, -los_n, -los_u, 1 ] (or ECEF). DOP from (G^T G)^-1: GDOP, PDOP, HDOP, VDOP (RTKLIB `dops` rtkcmn.c:3655-3686 [V]).
- WLS: x_hat = (G^T W G)^-1 G^T W y, W = diag(1/sigma_i^2), iterate (RTKLIB `estpos` pntpos.c:401, `lsq` rtkcmn.c:1428, `rescode` :277 [V]). Covariance C = (G^T W G)^-1 (S19 eq. 5 [V]).
- Garmin shows DOP "0.0 to 9.9", EPU (95% horizontal radius), HFOM/VFOM (95%) on the GPS Status page (G1 p.18) [V]. Mapping EPU/HFOM to C: HFOM about 2 x sqrt(c_ee + c_nn) [I, convention not stated by Garmin].

### 2.5 RAIM fault detection, FDE

- **Weighted chi-square (WSSE)** [V S18 PDF p.5]: residual w = (I - P) y with P = G (G^T W G)^-1 G^T W; WSSE = w^T W w is chi-square with N-4 degrees of freedom under fault-free conditions; threshold T(N, PFA) from the inverse incomplete gamma; Table 1 gives sqrt-WSSE thresholds (e.g. N=6, PFA 1e-7: 5.678; N=10: 6.583). Parity space is equivalent (same N-4 dimensional space) [I standard].
- **Protection against a single fault** [V S18 PDF p.5 section 3.3]: restricts geometries so a bias large enough to cause a large position error also drives the statistic over threshold; the classic "slope" form: Slope_i = sqrt(A_vi^2 + ...)/sqrt(W_ii (I-P)_ii) and PL = max_i Slope_i x T + k_md sigma [I paraphrase; exact form in S18 eq. 3.3 and DO-229 Appendix E].
- **FDE**: exclusion by testing N subsets with one SV removed, accept the subset whose test passes and whose PL is under the alert limit; RTKLIB `raim_fde` (pntpos.c:472-547) [V] does subset solutions and picks minimum residual RMS, requires >= 5 remaining SVs, triggered only when `estpos` fails, n >= 6 and the RAIM option is set (pntpos.c:688-690) [V]. **Caveat** [V]: in this fork `valsol` (pntpos.c:371-399) logs but no longer fails on the chi-square test (alpha 0.001 table `chisqr`, rtkcmn.c:192; the `return 0` is commented out "threshold too strict"), so RTKLIB here is a structure reference, not a DO-229-grade detector.
- **ARAIM (future, multi-constellation)** [V S20 p.3-6]: solution separation per fault mode, chi-square test, PFA allocations (e.g. 9e-8 for chi-square, Table on p.4), HPL/VPL from fault-tolerant subsets. Out of scope for G1000 (GPS L1 only) [I].

### 2.6 HPL and VPL

- **SBAS (fault-free, DO-229 Appendix J form)** [V S19 p.3 eq. 4-5]: C = (G^T W G)^-1 in ENU; HPL = K_H x d_major, d_major = sqrt((c_ee + c_nn)/2 + sqrt(((c_ee - c_nn)/2)^2 + c_en^2)); VPL = K_V x sqrt(c_uu); K_H = 6.0 and K_V = 5.33 (precision approach). sigma_i^2 = sigma_flt^2 + sigma_UIRE^2 + sigma_air^2 + sigma_tropo^2 (WAAS PS p.8 lists UDRE, GIVE, troposphere and receiver terms [V]; the exact composition is DO-229 Appendix J [not read]). NPA K_H 6.18 is widely cited [U].
- **RAIM HPL (no SBAS)**: slope-based HPL (S18) [V concept]. Garmin's stated RAIM limits: 2.0 NM oceanic/enroute, 1.0 NM terminal, 0.3 NM non-precision approach (G1 p.19; G3 p.253 lists 2.0 NM oceanic and enroute separately) [V].
- **Alert limits** (HAL/VAL): WAAS PS Table 3.2-1 p.20 and PAN Table 1-1 [V] (section 1.5).

### 2.7 WAAS as an augmentation and integrity layer (not a Boolean) [V code, I design]

State per GEO and per GPS SV, updated from a simulated SBAS message stream (or from a host feed):

- **GEO visibility**: GEO position from the WAAS almanac (MT 17) or fixed longitudes (117.0 W, 125.0 W, 129.16 W from S23 [C]); line-of-sight elevation >= mask; antenna and terrain masking apply; PRN selection per approach (PA rule: one GEO, no mixing, PAN PDF p.8 [V]).
- **Message decode and correction age**: MT 1 PRN mask, MT 2-5 fast corrections with UDREI, MT 6 integrity, MT 7 degradation and timeout, MT 9 GEO nav, MT 17 GEO almanac, MT 0 "don't use" (WAAS PS Table 2.1-1 p.12 [V]); MT 18/26 iono grid (GIVE), MT 24/25 long-term. RTKLIB `sbsupdatecorr` (sbas.c:426-450) decodes MT 1-7, 9, 18, 24-26 and treats MT 0 like MT 2; it does not decode MT 10 (degradation parameters) or MT 17 [V]. MT 10 handling must therefore be modeled as a tunable (WAAS PS Table 2.1-1 gives only message purposes), not ported [I].
- **Variances** [V RTKLIB sbas.c:101-125]: `varfcorr(UDREI)` table (0.052 to 2078.695 m^2, UDREI 14 not monitored), `varicorr(GIVEI)` (0.0084 to 187.0826 m^2), `degfcorr(AI)` 0 to 0.0058 m/s^2 and fast-correction variance growth var = varfcorr + degfcorr x t^2/2 (sbas.c:836-845).
- **Timeouts** [V RTKLIB rtklib.h:277-278]: RTKLIB uses fixed 30 s (fast) and 1800 s (long-term) limits; DO-229 uses mode-dependent timeouts and MT 7 per-AI timeouts [not public; I]. Model: corrections age; variance grows; past timeout the SV drops from the SBAS solution; PLs rise; service level falls (LPV -> LNAV/VNAV -> LNAV) or the receiver reverts to RAIM/FDE (NPA rules, PAN PDF p.8 [V]).
- **Service level** per epoch: LPV-200 if HPL <= 40 and VPL <= 35 m; LPV if HPL <= 40 and VPL <= 50; LP if HPL <= 40; LNAV/VNAV if HPL <= 556 and VPL <= 50; LNAV if HPL <= 556 (PAN Table 1-1 [V]). Approach-level latching per AIM 1-1-18 (section 3) [V].
- **Faults**: GEO outage, MT 0, iono storm (GIVE inflation, PAN PDF p.13-15 shows Kp 5.33 events degrading LPV-200 [V]), bad correction with too-small UDRE (HMI scenario).

### 2.8 Klobuchar [V S7 20.3.3.5.2.5, Figure 20-4 p.128-132; RTKLIB `ionmodel` rtkcmn.c:3688-3734]

Earth-centred angle psi = 0.0137/(E + 0.11) - 0.022 (semicircles); IPP latitude clamp +/-0.416; geomagnetic latitude phi_m = phi_i + 0.064 cos(lambda_i - 1.617); local time t = 4.32e4 lambda_i + GPS time (mod 86400); amplitude = sum alpha_n phi_m^n (>= 0), period = sum beta_n phi_m^n (>= 72000 s); obliquity F = 1 + 16(0.53 - E)^3; delay = F[5e-9 + AMP(1 - x^2/2 + x^4/24)] if |x| < 1.57 else F x 5e-9 (seconds) [V RTKLIB form; Figure 20-4 is the authority]. Alpha/beta come from the nav message (RINEX header in S23 [V]), not from the almanac files.

---

## 3. Garmin behavior (pilot's guides)

Primary: G1 = 190-02177-00 Rev. A (G1000 NXi, Cessna Nav III). Cross-checked in G2 (NXi DA40NG) and G3 (G1000 non-NXi, Nav III). Page = printed page (PDF page in brackets).

### 3.1 GPS Status page (Aux - GPS Status)

| Item | G1 | G2 | G3 |
|---|---|---|---|
| Sky view: north-up, outer circle horizon, inner circle 45 degrees, solid ovals = used | p.17 [31] | p.16 [32] | p.26 [42] |
| EPU (95% radius), DOP 0.0-9.9, HFOM/VFOM 95%, position/time/alt/GS/track | p.18 [32] | p.17 | p.27 |
| Solution type ACQUIRING / 2D NAV / 2D DIFF NAV / 3D NAV / 3D DIFF NAV; SBAS Inactive/Active | p.18 [32] | p.17 [33] | p.27 [43] |
| RAIM prediction: waypoint or present position, arrival time/date, +/-15 min, results "Compute RAIM?", "Computing Availability", "RAIM Available", "RAIM not Available" | p.19-20 [33-34] | p.18 | p.27-28 |
| SBAS selection: enable/disable EGNOS, MSAS, WAAS | p.20 [34] | | |
| Signal bars and FDE "checkered" exclusion, "D" differential, 30 s data rule, PRN 01-32 / 120-138 | p.21 [35] | p.20 [36] | p.28 [44] |

All [V]. Text from G1 p.19: "If RAIM is not predicted to be available for the final approach course, the approach does not become active, as indicated by the messages 'Approach is not active' and 'RAIM not available from FAF to MAP'. If RAIM is not available when crossing the FAF, the missed approach procedure must be flown." "In most cases performing a RAIM prediction is not necessary" with SBAS (p.18).

### 3.2 Approach service levels and downgrades

- Table 5-11 Approach Service Levels (G1 p.222 [236]; G2 Table 5-13 p.231 [247]; G3 p.242 [258]) [V]: LNAV; LNAV+V (advisory vertical, LNAV minima); L/VNAV, LP, LP+V, LPV "available only if SBAS available" and "downgrades to LNAV if SBAS unavailable". G3 (non-NXi) has no LP+V; the NXi adds LP+V and VISUAL [V].
- "If certain GPS parameters (SBAS, RAIM, etc.) are not available, some published approach procedures ... may not be displayed" (G1 p.222) [V]. Load vs "Load and Activate" (p.222) [V].
- Glidepath indicator (G1 p.52 [66]) [V]: shown when FAF is the active waypoint and GPS is the CDI source; full scale (two dots) angular, upper limit +/-492 ft (150 m), lower limit +/-148 ft (45 m) for LNAV/VNAV, LNAV+V, LP+V, Visual and +/-49 ft (15 m) for LPV; gray hollow preview diamond before the FAF; **"If the approach downgrades past the final approach fix (FAF), 'NO GP' is displayed in place of the diamond."** Same in G2 p.55, G3 p.56.
- Messages (G1 Appendix A) [V]: `APR DWNGRADE - Approach downgraded. Use LNAV minima when approach is downgraded.` (p.420 [434]); `APR INACTV - Approach is not active ... Activate approach when required.` (p.420); `ABORT APR - Loss of GPS navigation. Abort approach.` (p.419 [433]). G2 p.449-450, G3 p.599.
- AIM 1-1-18 (S15) [V]: the receiver annunciates "the most accurate level of service supported by the combination of the WAAS signal, the receiver, and the selected approach"; "Once the level of service notification has been given, the receiver will operate in this mode for the duration of the approach procedure, unless that level of service becomes unavailable. The receiver cannot change back to a more accurate level of service until the next time an approach is activated." Also: "Receivers do not 'fail down' to lower levels of service once the approach has been activated. If only the vertical off flag appears, the pilot may elect to use the LNAV minima"; on LP "a missed approach will be necessary" if the lateral limit is exceeded.
- **Tension to resolve** [I]: Garmin's `APR DWNGRADE` ("Use LNAV minima") and "NO GP" versus the AIM's "do not fail down" plus "vertical off flag". Likely reading: before the FAF the G1000 re-annunciates LNAV (downgrade); after the FAF vertical guidance is flagged (NO GP) and the lateral level is retained. Exact rules (when the downgrade is allowed, hysteresis) are in DO-229 / the AFMS and were not found publicly. Open question.

### 3.3 Loss of integrity (LOI) and loss of navigation

- HSI annunciations, Table 2-4 (G1 p.69 [83]; G2 p.86 [102]; G3 p.78 [94]) [V]: `GPS LOI` (right of HSI): "Loss of Integrity Monitoring - GPS integrity is insufficient for the current phase of flight"; `GPS INTEG OK`: "integrity has been restored to within normal limits (annunciation displayed for 5 seconds)"; `DR` (lower left of aircraft symbol).
- Message `LOI - GPS integrity lost. Crosscheck with other NAVS.` (G1 p.424 [438]) [V].
- FAQ (G1 p.451 [465]) [V]: RAIM not predicted for the final course -> approach not active, "RAIM not available from FAF to MAP" message "and the LOI annunciation flagging on the HSI".
- `GPS NAV LOST` with three causes: insufficient satellites, position error, GPS fail (G1 p.423 [437]) [V].
- Dead reckoning (G1 5.10, p.236 [250]) [V]: only in ENR/OCN; otherwise invalid GPS gives "NO GPS POSITION" and the system stops using GPS; DR shown amber; "The CDI deviation bar remains, but is removed from the display after 20 minutes in DR Mode. The autopilot will remain coupled in DR mode as long as the deviation info is available (20 min.)" plus `GPS NAV LOST`. **Inconsistency** [V]: G1 p.69 says "In Dead Reckoning Mode the CDI is removed from the display when GPS is the selected navigation source" (also G2 p.86). Treat as an open question; the AFMS or a sim/aircraft observation must decide.
- AFCS (G1 p.343 [357]) [V]: on loss of navigation data (VOR, LOC, GPS, VNV, SBAS) the mode annunciation flashes yellow, the FD reverts to Roll Hold or Pitch Hold for the affected axis, flashing stops on pilot action or after 10 s. GP capture conditions: approach with vertical guidance loaded, active waypoint at or after FAF, vertical deviation valid, CDI less than full scale, no SUSP (p.362 [376]).
- **LOI timing**: none of the three guides gives detection or annunciation timing. Public bounds [V]: WAAS TTA 6.2 s (LPV), 10 s (LNAV, LNAV/VNAV), 15 s (en route/terminal) (WAAS PS Table 3.2-1 p.20); GPS SIS timely alert 8 s + 2 s receiver (SPS PS p.47). Proposal [I]: annunciate LOI when PL > AL persists for a debounce well under the TTA (e.g. 1-2 epochs at 1 Hz), INTEG OK for 5 s on recovery (Garmin), all as tunables with these sources cited.

### 3.4 CDI scaling and transitions

- G1 Figure 2-23 and Table 2-2 (p.59-61 [73-75]) [V]: DPRT 0.3 NM; TERM 1.0; ENR 2.0; OCN 2.0 (if > 200 NM from nearest airport after departure); departure -> terminal on non-aligned or non-listed leg types; at 30 NM from departure airport ENR, scaling changes to 2.0 NM over 1.0 NM; within 31 NM of destination 2.0 -> 1.0 over 1.0 NM (or at first arrival waypoint beyond 31 NM); approach transition "normally occurs within 2.0 nm of the final approach fix", automatic when the approach is activated or VTF selected, if FAF active then track and bearing within 45 degrees of final course; missed approach 0.3 NM; back to terminal on non-aligned or non-listed legs. Figures 2-24/2-25: LNAV/LNAV+V/Visual 1.0 -> 0.3 NM over the 2 NM before the FAF; LNAV/VNAV, LPV, LP+V, LP "smaller of 0.3 nm or an angle set by the system", angular based on database, 350 ft at threshold. Table rows are garbled in text extraction; check the PDF figures visually before encoding [I]. Flight phase annunciation magenta, amber under cautionary conditions (Table 2-2 note) [V]. G2 Table 2-1 p.64 [80], G3 Table 2-1 p.66 [82].
- AIM 1-1-17 / 1-1-18 [V]: TSO-C129 ramp +/-1 -> +/-0.3 NM from 2 NM before FAWP; WAAS LNAV/VNAV/LPV: +/-1 NM linear until 2 NM before the FAF, then ILS-like angular, initial +/-0.3 NM on long finals, linear near threshold, about 700 ft total width at threshold; VTF linear +/-1 NM until the angular splay reaches +/-1 NM; missed approach: abrupt change at about the departure end or when missed approach guidance is selected; TF first missed leg within 3 degrees: 0.3 NM linear until the turn initiation point, then +/-1 NM.

### 3.5 Not found in the guides

Channel counts, LOI/INTEG timing, exact downgrade logic, WAAS correction age, the RAIM prediction algorithm and mask, HPL/VPL display (G1 p.409 lists "SBAS GPS horizontal/vertical protection" as data-logging fields [V], not displayed values), EPU/HFOM computation.

---

## 4. Runtime cost in a browser

Measured [C] with `bench.mjs` (Node v26.15, this Windows desktop, one thread), current almanac (S1), 40 N 105 W, 5 degree mask, 10 SVs visible, 20,000 epochs at 1 Hz simulated time:

| Workload per epoch | Measured |
|---|---|
| 32 almanac positions + az/el, seeded pseudoranges, 4-state WLS (iterated), covariance, SBAS HPL/VPL | 28.6 us average |
| Same plus RAIM exclusion every epoch (N extra WLS solves) | 70.0 us average |

At 1 Hz this is under 0.01% of one core; even 5 Hz (the AC 20-138D LPV output rate, PDF p.130) is negligible. A browser JIT should be within a small factor of Node [I]. Kepler iteration is 10 fixed iterations; Gauss-Jordan 4x4. No WASM or worker needed [I].

Memory and data [C]:

| Item | Size |
|---|---|
| One almanac in memory (32 SVs x 12 doubles) | about 3 KB |
| YUMA text / gzip | 19,008 B / 2,571 B |
| SEM text / gzip | 7,091 B / 2,734 B |
| One year of daily SEM (about 350 files) | about 2.5 MB raw, about 1 MB gzip [I estimate] |
| 2000-2026 NAVCEN archive (SEM) | order of tens of MB raw [I estimate; not downloaded] |
| One day IGS broadcast nav, all GNSS (S23) | 1,267,191 B gzip; GPS part 447 records |
| WAAS message stream (250 bps per GEO) | about 2.7 MB/day raw per GEO [I: 250 bit/s x 86,400 s / 8] |

Recommendation [I]: ship one or a few SEM snapshots as JSON (about 3 KB each), let hosts load others; synthesize SBAS messages from a correction model rather than shipping message logs.

---

## 5. Verification strategy

### 5.1 Independent oracles

| Check | Oracle | Validates |
|---|---|---|
| Almanac parser and propagation | Parse S1 YUMA and S2 SEM; identical positions [C, done: 0.0 m]. Then compare against RTKLIB `alm2pos` (BSD-2, compiled separately as a test-only differential reference) | Units, semicircle conversion, Kepler, Omega |
| Almanac vs truth orbit | Propagate S1 to a time inside S23's day and compare with `eph2pos` on S23; expect km-level differences consistent with 900 m 1 sigma (IS-GPS-200 p.125) | Gross errors, week handling |
| Week rollover, end-of-week | Synthetic cases at tk = +/-302,400 s and 1024-week boundary; S4 (week 18 of 2000) | Time handling |
| DOP | (a) RTKLIB `dops`; (b) SPS PS Table B.3-1 percentiles: run the 24-slot nominal constellation (Table 3.2-1/3.2-3) on a global grid, 5 degree mask; the weighted-constellation distribution should approach the published percentiles; the full 24-SV case alone should be better than the table | Geometry and DOP code |
| WLS | Noise-free pseudoranges must return the truth position to < 1 mm; with known sigma, Monte Carlo error covariance must match C | Estimator and weighting |
| Chi-square/WSSE threshold | S18 Table 1 values (e.g. N=6, PFA 1e-7: 5.678) and standard chi-square quantiles | Threshold function |
| RAIM detection | Inject bias on one SV; detection probability vs bias over many seeds must match the analytic noncentral chi-square | Detector |
| HPL/VPL | Hand-computed covariance cases against S19 eq. 4; RTKLIB does not compute PLs (verified grep: no PL code in pntpos.c/sbas.c) | PL formulas |
| Klobuchar | RTKLIB `ionmodel` with S23 header alpha/beta; IS-GPS-200 Figure 20-4 hand calculation | Iono model |
| SBAS variances | RTKLIB `varfcorr`/`varicorr`/`degfcorr` tables | Tables |
| Service availability (statistical) | WAAS PAN #98 LPV availability statistics and maps; FAA SAPT for RAIM outage windows at a given airport and time | Plausibility, not exact match |
| Garmin behavior | Page-cited rules from section 3, encoded as scenario tests (e.g. "no SBAS + LPV loaded -> LNAV annunciated"; "PL > AL after FAF -> NO GP") | UI state machine |

### 5.2 What can and cannot be validated

- Can: orbit math, DOP, WLS, chi-square thresholds, PL formulas, Klobuchar, SBAS variance tables, time handling, determinism (same seed, same output bit for bit), the published Garmin rules.
- Statistically only: availability and accuracy distributions vs SPS PS and PAN reports.
- Cannot (without paid or proprietary material): conformance to DO-229 timeouts, test procedures and exact annunciation requirements; the G1000's actual RAIM prediction algorithm, debounce timing, downgrade hysteresis and EPU/HFOM computation; real antenna patterns. These must be labeled as modeled assumptions in the README.

---

## 6. Proposed module boundary [I]

An optional entry point `webglass/environment` (separate export, like `glass-cockpit-web/navdata`; never imported by the displays). Zero runtime dependencies. The displays consume only a receiver-output interface, so any provider can be swapped.

```ts
// Displays depend only on this.
export interface GnssReceiverOutput {
  time: { gpsWeek: number; tow: number };
  fix: 'none' | 'acquiring' | '2d' | '2d-diff' | '3d' | '3d-diff';
  position?: { lat: number; lon: number; altM: number };   // estimated, never truth
  velocity?: { gsMps: number; trackDeg: number; vsMps: number };
  dop?: { g: number; p: number; h: number; v: number };
  hfomM?: number; vfomM?: number; epuM?: number;
  hplM?: number; vplM?: number;
  integrity: { mode: 'sbas' | 'raim' | 'none'; detected: boolean; excludedPrns: number[] };
  sbas: { state: 'disabled' | 'inactive' | 'active'; geoPrn?: number; serviceLevel?: 'LPV200' | 'LPV' | 'LP' | 'LNAVVNAV' | 'LNAV' | 'none' };
  satellites: Array<{ prn: number; azDeg: number; elDeg: number; cn0?: number;
    state: 'searching' | 'found' | 'data' | 'usable' | 'used' | 'excluded'; differential: boolean }>;
  dataQuality: { almanacAgeS?: number; source: string; flags: string[] };   // e.g. 'expired-almanac'
}

// Host -> provider: the only place truth enters.
export interface GnssTruthInput {
  time: { gpsWeek: number; tow: number };
  antenna: { ecef: [number, number, number] };
  attitude?: { rollDeg: number; pitchDeg: number; headingDeg: number };   // for antenna mask
  horizon?: (azDeg: number) => number;                                    // terrain mask
}

export interface GnssProvider { step(input: GnssTruthInput, dtS: number): GnssReceiverOutput; }
```

Built-in provider `createSimulatedGnss({ almanac, policy, seed, faults, sbas, tunables })`: orbit -> visibility -> acquisition state machine -> measurement model -> WLS -> RAIM/FDE -> SBAS layer -> output. Annunciation logic (LOI, service level latching, CDI scaling, NO GP) lives with the FMS/HSI code and reads only `GnssReceiverOutput` plus flight-plan state, so it is testable against section 3 independently [I].

External simulators can plug in at two levels:

1. **Raw measurements**: `createGnssFromMeasurements()` accepts `{ time, ephemerisOrAlmanac, obs: [{ prn, pseudorangeM, cn0, ... }], sbasMessages?: Uint8Array[] }` and runs the same WLS/RAIM/SBAS chain (e.g. a hardware-in-the-loop simulator or recorded RINEX). Same path RTKLIB uses (`pntpos`), so RTKLIB becomes a direct differential oracle.
2. **Receiver outputs**: the host implements `GnssProvider` itself (e.g. from a flight simulator that already models GPS, or from NMEA/ARINC 743A-like fields). WebGlass then does no GNSS math; the integrity fields must still be supplied, and absent fields display as unavailable rather than defaulted to "OK".

Invariant [I]: no code path copies `GnssTruthInput.antenna` into `GnssReceiverOutput.position`; a test asserts the estimate differs from truth by a nonzero, statistically plausible error, and that `position` is absent when `fix` is 'none'.

---

## 7. What this does not establish

- It does not establish DO-229 content beyond what public documents quote or Stanford/RTKLIB reproduce. Timeouts, MT 10 degradation details, NPA K_H, annunciation and test requirements remain unverified.
- It does not establish the G1000/NXi GIA 63W receiver's channel count, RAIM prediction algorithm, LOI timing, downgrade hysteresis, EPU/HFOM formulas, or which DO-229 revision/class it implements.
- It does not resolve the Garmin DR CDI inconsistency (p.69 vs p.236) or the AIM "do not fail down" vs Garmin `APR DWNGRADE` question.
- It did not verify NAVCEN almanac availability before 2000 elsewhere (CelesTrak, other archives), nor IGN/ESA GSSC anonymous access, nor BKG content for early years.
- It did not verify whether FAA TSO-C145f/C146f or AC 20-138E have been issued as of today.
- The runtime figures are from Node on one desktop, not measured in browsers or low-end devices.
- The measurement-model magnitudes are anchored to SPS PS ensemble statistics; they do not reproduce any specific real-world day, and real WAAS behavior during storms is only illustrated by PAN summaries.
- Licensing statements are factual readings (USG works, IGS terms, EGNOS reuse line, BSD-2 RTKLIB, Garmin and ION copyright); compatibility and risk calls are Chris's.
- AIM, NAVCEN "current" files and PAN reports change; SHA-256 values identify the copies read on 2026-12-15 only.

## 8. Open questions

1. Accept a test-only build of RTKLIB (C, BSD-2) as a differential oracle in CI, or keep it a manual check?
2. Which almanac policy should be the default for the demo: bundled fixed snapshot (with visible age) or nominal 24-slot?
3. Should WebGlass model SBAS from a synthetic correction generator (proposed) or replay real WAAS message logs (none located publicly in this research)?
4. Garmin DR CDI behavior and downgrade rules: is an AFMS (e.g. Cessna G1000 NXi AFM supplement) available to settle them?
