# Proposed FAA information request (draft, not submitted)

Status: **draft for the owner.** Nothing has been sent, no account has been created and no fee has been agreed. The owner decides whether to submit, under what name, and with what fee limit.

## Purpose

Calibrating and validating WebGlass's research VOR and DME reception model needs measured or inspected signal data that is not in the public NASR subscription (deliverable B, `B-terrestrial-evidence.md`). The model is a training simulation, not for navigation, and the data would not be redistributed beyond what the FAA's release terms allow.

## Start small: a representative sample before any nationwide request

A sample is enough to test whether the operational-evidence calibration agrees with measured or inspected coverage. Nationwide records are worth requesting only if the sample shows that the model gains materially from them.

Proposed sample: about 12 VORs, chosen to span:

| Stratum | Examples (to be confirmed against the current NASR cycle) | Why |
|---|---|---|
| Mountainous (WUSMA) | 3 VORs around KPHX and the Mogollon Rim, or the Colorado Front Range | terrain blocking, published "unusable" sectors |
| Flat interior | 3 VORs around KORD and the Midwest | baseline propagation with little terrain |
| Dense coastal and terminal | 3 VORs around KEWR and the New York area | co-channel interference, many restrictions |
| VOR MON and VL/VH stations | 3 stations reclassified VL or VH | inspected to 70 nm at 5,000 ft AGL |

Each station is also held out, or not, by the validation plan. That choice is made before the data arrives, so the data cannot steer it.

## Records requested (per sampled station)

1. **Flight inspection reports and data sheets**, most recent periodic and commissioning inspection: the measured signal strength (field strength or receiver AGC), the course structure and alignment, the radials and altitudes flown, unusable sectors found, and any restrictions issued.
2. **Expanded (extended) service volume records** that reference the station: the volume approved, the procedure or route it supports, the date, and the flight inspection basis.
3. **Station characteristics:** transmitter power output and ERP, antenna type and height above ground, counterpoise or ground plane, site elevation, and the facility class history (T, L, H, VL, VH, and DME DL or DH).
4. **The basis for published restrictions:** for each NAV_RMK "unusable" restriction, whether it came from signal strength, course roughness, alignment or interference, if recorded.

## Format and handling

- Electronic copies (PDF or native data) are preferred. Paper is acceptable for older reports.
- Partial release is acceptable. Personal names and security-sensitive details may be redacted.
- A request for a fee estimate before any work that would exceed the limit the owner sets.

## Channel (for the owner's decision)

- **Route:** a FOIA request to the FAA through the DOT/FAA FOIA portal, with the requester category declared honestly: "other" for an individual, or "commercial" if the owner considers WebGlass commercial. The category sets the fee schedule. Confirm the current rules on the FAA FOIA site before filing.
- **Alternative:** contact the FAA Flight Inspection Services data sheet process, if it serves the public. Deliverable B found that flight inspection reports and data sheets are released by written request. Confirm the current procedure first.
- No external contact has been made.

## What this would and would not establish

- **Would:** measured or inspected signal and coverage evidence at a few stations, to test the calibrated model against data that does not come from operational constraints.
- **Would not:** a nationwide field-strength map, or transmitter characteristics for stations outside the sample. Any model would still state its uncertainty there.
