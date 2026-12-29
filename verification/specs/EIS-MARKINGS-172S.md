# Cessna 172S engine instrument markings: sources against the code (H3-05)

**Question.** Where do the NXi engine strip's color bands (`GAUGES_172S` in `src/nxi/mfd-draw.ts`) come from? Do they match the airplane's approved markings?

The H3-05 tests check every band edge against `GAUGES_172S`. Their expected values are copied from production code, so they are **requirement-level evidence**, not independent evidence. The owner asked for aircraft-specific authoritative sources.

## Source found

**Cessna Model 172S NAV III Information Manual** (KAP 140 autopilot option), Revision 5, 29 August 2014, Section 2 Operating Limitations, **Figure 2-3 Powerplant Instrument Markings**, page 2-7, FAA Approved.
- Copy used: SHA-256 `ec0738a561a5e7e173d500845b0dabc5e881fa207ebaa991990d93ba1ab721fa`. It was a public training copy marked "For Training Purposes Only".
- Its notice says that at issuance it "was an exact duplicate of the official Pilot's Operating Handbook and FAA Approved Airplane Flight Manual".
- Page 2-7 says: "Operation with indications in the red range is prohibited. Avoid operating with indicators in the yellow range." Footnote: "Maximum operating limit is lower end of red arc."

| Instrument | Red line (min) | Red arc (lower) | Yellow arc | Green arc | Red arc (upper) |
|---|---|---|---|---|---|
| Tachometer | | | | 2100 to 2500 RPM at sea level, 2100 to 2600 at 5000 ft, 2100 to 2700 at 10,000 ft | 2700 to 3000 RPM |
| Cylinder head temperature | | | | 200 to 500 F | |
| Oil temperature | | | | 100 to 245 F | 245 to 250 F |
| Oil pressure | | 0 to 20 PSI | (none) | 50 to 90 PSI | 115 to 120 PSI |
| Fuel quantity | 0 (1.5 gal unusable each tank) | | 0 to 5 gal | 5 to 24 gal | |
| Fuel flow | | | | 0 to 12 GPH | |
| Vacuum | | | | 4.5 to 5.5 in Hg | |

## Comparison with `GAUGES_172S`

| Gauge | Code | Figure 2-3 | Agrees? |
|---|---|---|---|
| Oil temperature | green 100 to 245, red 245 to 250 | same | yes |
| Fuel flow | green 0 to 12 | same | yes |
| Tachometer | green 2100 to 2700, scale to 2700, red limit line at 2700 | green ends at 2500 (sea level) / 2600 (5000 ft) / 2700 (10,000 ft); red arc 2700 to 3000 | **no**: the code uses the 10,000 ft green arc at every altitude and has no red arc above 2700 |
| Oil pressure | red 0 to 20, **yellow 20 to 50, green 50 to 90, yellow 90 to 115**, red limit line at 115, scale to 115 | red 0 to 20, **no yellow arc**, green 50 to 90, red 115 to 120 | **no**: Figure 2-3 has no yellow arcs; 20 to 50 and 90 to 115 are unmarked; the scale runs to 120 |
| Fuel quantity | **red 0 to 2**, yellow 2 to 5, green 5 to **26** | red line at 0, **yellow 0 to 5**, green 5 to **24** | **no**: Figure 2-3 has no red arc (a red line at 0) and green ends at 24 |
| Cylinder head temperature | not drawn (the 172S NXi strip shows EGT) | green 200 to 500 F | n/a |
| Volts, amps, vacuum | volts red/green/red, amps green/red | Figure 2-3 does not mark volts or amps | not sourced here |

## Open points for the owner

1. **Which authority wins.** `GAUGES_172S` cites "Pilot's Guide, the EIS figures". The pilot's guide is a Garmin document about the avionics. The POH is the FAA-approved document about the airplane, and Garmin configures the EIS per airframe from it. Unless a Garmin figure clearly shows the 172S's own configuration, Figure 2-3 should be the authority for band values. That would make three bands candidate defects: tachometer, oil pressure and fuel quantity. This is the owner's call, as for the declutter tables. The code is unchanged.
2. **Variant.** This copy is the NAV III **KAP 140** variant (serials 172S9810 and up, listed on its title page). The NXi with GFC 700 has its own POH supplement. Figure 2-3 for that variant was not found in a public copy. The engine (IO-360-L2A) and these limits are not avionics-dependent, but that is an inference.
3. **Altitude-dependent tachometer arc.** A G1000 EIS cannot draw three arcs at once. How the 172S configuration shows it (one arc, the sea-level arc, or a changing arc) needs a Garmin 172S configuration source. None was found publicly.
4. **Garmin equipment configuration documentation** (the G1000 Line Maintenance and Configuration Manual) is not public.

## Evidence class after this note

- The H3-05 tests stay **requirement-level**: they pin the code's documented values.
- Oil temperature and fuel flow can be reclassified as **independent**, since Figure 2-3 confirms them.
- Tachometer, oil pressure and fuel quantity **disagree** with Figure 2-3 and need the owner's decision before any test is changed.
