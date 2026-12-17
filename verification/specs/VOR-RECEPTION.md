# Requirement proposal: VOR and DME reception

Status: **superseded as a final model (owner, 2026-12-15).** A binary service-volume cutoff is not the final VOR reception model. The hybrid propagation architecture (Track B, `docs/research/`) replaces it. What follows stays useful as:
1. The authoritative service-volume evidence (AIM TBL 1-1-1), which the hybrid model uses as one constraint among several.
2. A possible **interim** model: provisional, independently verified, behind an interface that can be swapped. The interface must not obstruct a continuous model. A receiver gets a signal quality in [0, 1] plus validity flags, not a Boolean, so a service-volume implementation is one function among several.

The "decisions for the owner" below are answered by the directive. Strict service volume is not adopted as final, and an interim model may be used only if necessary.

## Current behavior (an acknowledged approximation)

`tuneNav` (`src/radio.ts:27`) gives each NAV receiver the nearest VOR in `points` on its active frequency, at any distance and altitude. The station's ident, bearing and distance then drive the bearing pointer, the DME window, CRS centering and the CDI. `near` (`src/navdata.ts:96`) keeps navaids within `max(range, 200)` nm, so a station 450 nm away can be "received" at a 500 nm map range. README documents this as "nearest VOR on the frequency". No test covers a distant station (audit, `verification/reviews/pr49-classification-audit.md` section 6).

## Authoritative source

**AIM 1-1-8, NAVAID Service Volumes**, and TBL 1-1-1 "VOR/DME/TACAN Standard Service Volumes": `https://www.faa.gov/air_traffic/publications/atpubs/aim_html/chap1_section_1.html`. Retrieved 2026-12-15, HTML SHA-256 `471cdf4b696ed24d5a8bc1e4b5cdc4ccbe5f515d79ed6c53d765fe311bc3f9c2`. Key statements, quoted:

- "The SSV is a three-dimensional volume within which the FAA ensures that a signal can be received with adequate signal strength and course quality, and is free from interference from other NAVAIDs on similar frequencies ... However, the SSV signal protection does not include potential blockage from terrain or obstructions."
- Distances depend on "altitude Above the Transmitter Height (ATH)".
- "A conical area directly above the NAVAID is generally not usable for navigation." The AIM gives no angle.
- "A VOR/DME, for example, could have an SSV of VL for the VOR and DH for the DME." VOR and DME classes are independent.
- DME: "Reliable signals may be received at distances up to 199 NM at line-of-sight altitude"; DL and DH below 12,900 ft ATH are "a conservative estimate of the DME radio line of sight (RLOS) coverage" (AIM 1-1-7, 1-1-8). No formula is given.

TBL 1-1-1 (altitudes ATH, radial distance in NM):

| SSV | Volume |
|---|---|
| T | 1,000 to 12,000 ft: 25 |
| L | 1,000 to 18,000 ft: 40 |
| H | 1,000 to 14,500 ft: 40; 14,500 to 60,000 ft: 100; 18,000 to 45,000 ft: 130 |
| VL | 1,000 to below 5,000 ft: 40; 5,000 to below 18,000 ft: 70 |
| VH | 1,000 to below 5,000 ft: 40; 5,000 to below 14,500 ft: 70; 14,500 to 60,000 ft: 100; 18,000 to 45,000 ft: 130 |
| DL | up to 12,900 ft: radio line of sight; 12,900 to below 18,000 ft: 130 |
| DH | up to 12,900 ft: radio line of sight; 12,900 to 60,000 ft: 100; 12,900 to 45,000 ft: 130 |

Below 1,000 ft ATH, the lower edge is given only in figures (FIG 1-1-2 and 1-1-3), which the HTML carries as images. Those values are not yet transcribed or verified.

## What the data carries

The FAA NASR `NAV_BASE.csv` (cycle 2026-11-26), for the 820 VOR, VOR/DME and VORTAC rows:

- `ALT_CODE`, the VOR SSV: VH 283, VL 203, L 157, H 116, T 48, blank 13.
- `DME_SSV`: H 341, L 236, DH 143, blank 57, T 37, DL 6.
- `ELEV`, the station elevation in feet.
- `NAV_STATUS`. `buildNasr` already keeps only operational navaids.

Today `buildNasr` keeps none of these except a display name for the class, and that mapping is broken (see "Defect found"). The `Nasr` record, `MapPoint` and `tuneNav`'s signature would all have to carry the SSV codes, the station elevation and the aircraft altitude. That is a data-contract change for every host, including instrumentready.com, which is not changed from here.

## Defect found while researching

`buildNasr` maps the class with `CLASS[r.ALT_CODE?.[1]]`. That reads the second character, which works for `VH` and `VL` and yields "" for every one-letter legacy code (`H`, `L`, `T`). In the NASR fixtures, 57 of 74 VORs near KEWR, 19 of 43 near KORD and 3 of 28 near KPHX lose their class, which the NXi VOR information page displays. The test fixture has only `VH` and blank codes, so no test caught it. It is a demonstrated defect, fixed separately with a test derived from the NASR layout. It is independent of the reception model.

## Proposed model

A NAV receiver receives the VOR on its frequency that is nearest **among those whose service volume contains the aircraft**. If none does, it receives nothing:

- "Contains" means horizontal great-circle distance against TBL 1-1-1 for the station's `ALT_CODE`, at altitude ATH = aircraft altitude (MSL, from the PFD state) minus `ELEV`.
- Below 1,000 ft ATH: radio line of sight, as a stand-in for the figures, labeled a WebGlass decision.
- Above the highest band: not received.
- DME is evaluated separately, with `DME_SSV`. A station can give a course and no distance, or the reverse.
- Nothing received produces the behavior that already exists and is cited:
  - the CDI loses deviation and TO/FROM while the course pointer stays;
  - the bearing pointer shows NO DATA;
  - the DME window shows dashes;
  - the NXi NAV radio shows its frequency until a station is in range (Nav III pp.57-62, 594; NXi p.59).
- With GPS as the CDI source, reception affects only the bearing pointers and the DME.
- An AFCS mode coupled to a VOR that leaves service reverts as for any lost navigation data (README, Nav III p.443). That is a behavioral consequence the verification must cover.

What WebGlass would claim: "inside the published SSV, where the FAA ensures service". What it would not claim: reception outside the SSV (often possible in reality, and the basis of Extended Service Volumes), terrain blockage, the overhead cone, or propagation accuracy. The README would say so.

## Decisions for the owner

1. **Outside the SSV:** strict SSV, where a station outside its published volume is not received, or SSV plus radio line of sight up to the class's largest radius. Strict is defensible from the source and errs toward losing a signal a real pilot might still have. The second is closer to typical reception, but claims propagation the source does not establish. Recommended: strict SSV.
2. **A VOR with a blank `ALT_CODE` (13 rows):** treat it as Terminal (the most conservative), or keep the current unlimited behavior for it. Recommended: Terminal, documented.

The data-contract change (new fields on navaids and an altitude argument to `tuneNav`) is a consequence of either choice. It is listed in CHANGELOG when implemented.

## Verification (before implementation)

- **Independent oracle:** a function written by a separate agent from AIM TBL 1-1-1 and this document only, without access to `src/`. It gets the station's SSV code, the ATH and the distance, and returns whether the station is received. The oracle file, the AIM citation and the HTML hash live under `verification/oracles/` (protected), and an automated check confirms it imports nothing from `src/` or `dist/`.
- **Vectors:** boundary values from the table: each band edge at 0.5 ft and 0.1 nm either side, "up to but not including" versus "up to and including", the overlapping H and VH bands (14,500 to 60,000 at 100 nm versus 18,000 to 45,000 at 130 nm), ATH below 1,000 ft, and negative ATH.
- **Differential:** the implementation against the oracle over seeded random (class, ATH, distance) triples, and over every VOR in the NASR fixtures from fixed aircraft positions and altitudes.
- **Behavioral:** a VOR leaving service flags the CDI and the bearing pointer and dashes the DME. A coupled NAV mode reverts. GPS-source navigation is unaffected. A nearer station outside its volume loses to a farther one inside its own.
- **Seeded defects:** feet against meters for `ELEV`, MSL in place of ATH, an inclusive band edge where the table is exclusive, and the VOR class used for DME.
