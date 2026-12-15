# Proposed FAA information request (draft, not submitted)

Status: **draft for the owner.** Nothing has been sent, no account has been created and no fee has been agreed. The owner decides whether to submit, under what name, and with what fee limit. No personal information appears here; the owner adds requester details only when filing.

Revised 2026-12-15 after the layered-VOR research (`research/layered-vor/REPORT.md`): the request now names 12 stations and asks first for measurement traces, station characteristics and the documented reason for each restriction, the three things the public data cannot supply. Broad administrative records are dropped.

## Purpose

WebGlass is a training simulation, not for navigation. Its research VOR model keeps physical reception (ITU-R P.528), guidance quality and published operational constraints as separate layers. Public FAA data (NASR) gives the constraints. It gives no measured signal anywhere, no station antenna height or power, and no reason for any "unusable" restriction. The research found that:

- restrictions are mostly not signal-limited under the nominal AC 00-31A budget (median P.528 margin +13 dB at restriction points), so only the documented reason can tell a signal limit from a course-quality limit;
- the P.528 estimate moves by 4 to 7 dB (P95) when the station antenna height changes from 5 m to anywhere in 3 to 10 m, and NASR carries no antenna height;
- the NASR changeover-point distance (`CHGOVR_PT_DIST`) cannot be tied to a facility from NASR alone: the two readings move the changeover point by a median 19 nm.

The records would be used for comparison only and not redistributed beyond what the FAA's release terms allow.

## Sample: 12 stations, fixed before any data arrives

Drawn from the 60-station research sample (NASR cycle 2026-11-26), so every one already has a model prediction to test. Whether a station is used for fitting or held out is decided before the data arrives.

| Station | Class | Why this one |
|---|---|---|
| BOI Boise, ID | VH | Mountain site (446 m terrain relief within 10 nm), 25 restriction clauses; magnetic variation of record 17E, epoch 1985 |
| EHK Enoch, UT | VH | Highest-relief VH site in the sample (729 m), 12 clauses |
| PVU Provo, UT | T | Terminal VOR, 909 m relief, one restriction: a low-power, high-terrain case |
| ONL O'Neill, NE | H | Flat interior, no restrictions: baseline for smooth-earth P.528 |
| MCI Kansas City, MO | H | Flat interior, no restrictions, busy terminal area |
| LMN Lamoni, IA | VH | Flat VOR MON site with 7 clauses: restrictions without terrain |
| BOS Boston, MA | VH | Dense coastal terminal area, 20 clauses |
| HTO Hampton, NY | H | "VOR UNUSBL 010-240; 270-332" while airway segments near it carry MEAs: which facility those segments use |
| PUT Putnam, CT | H | Northeast, no restrictions, moderate terrain |
| ODF Foothills, SC | H | Appalachian edge, 8 clauses with distance and altitude limits |
| GZG Glade Spring, VA | L | Low class, Appalachian terrain, an 85-degree sector unusable at all distances and altitudes |
| SBI Sabine Pass, TX | VL | Coastal flat (2 m relief); V194 offset changeover point toward LFT |

## Records requested, in priority order (per station)

1. **Flight inspection measurement traces** from the most recent periodic or commissioning inspection: received signal level (field strength or calibrated receiver AGC) against azimuth on the coverage orbit, and against distance on any radial flown to confirm a restriction, with the altitude and position of each sample. Course alignment, roughness and scalloping on the same runs.
2. **Station characteristics** (facility data sheet): antenna type, conventional or Doppler, antenna and counterpoise height above ground, site elevation, transmitter power and ERP, and the magnetic variation of record with the date of the last rotation.
3. **Documented reason for each published "unusable" restriction:** whether it came from low signal, course roughness or scalloping, alignment, interference, or a procedural decision, and the inspection that set it.
4. **For the airway segments that use the station:** FAA Form 8260-16 changeover-point and gap entries (which facility the changeover distance is measured from, and gap extents), and which facility each segment between named fixes is predicated on.
5. **Expanded service volumes** that reference the station, only if they exist: the volume, the supporting procedure or route, and the inspection basis.

Nothing else is requested. Item 1 alone would be useful if the rest is unavailable.

## Format and handling

- Electronic copies (PDF or native data) are preferred. Scans of paper recordings are acceptable.
- Partial release is acceptable. Personal names and security-sensitive details may be redacted.
- A fee estimate before any work that would exceed the limit the owner sets.

## Channel (for the owner's decision)

- **Route:** a FOIA request to the FAA through the DOT/FAA FOIA portal, with the requester category declared honestly: "other" for an individual, or "commercial" if the owner considers WebGlass commercial. The category sets the fee schedule. Confirm the current rules on the FAA FOIA site before filing.
- **Custodian:** Order 8240.36N names flight inspection reports, data sheets and recordings as federal records available on written request (Deliverable B, section 4.5). Confirm the current procedure first.
- No external contact has been made.

## What this would and would not establish

- **Would:** a first check of the P.528 layer against measured levels at 12 stations; antenna heights to remove the largest known L1 uncertainty; restriction reasons to split signal-limited from guidance-limited restrictions, which no model run can do; and the changeover-point convention.
- **Would not:** a nationwide field-strength map, or characteristics for stations outside the sample. Any model would still state its uncertainty there.
