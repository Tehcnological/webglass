# Specification conflict: map declutter levels

Status: **decided 2026-12-15: follow the itemized tables for both profiles** (owner). Implemented in #67. The contradictions below stay on record.

Original status: owner decision needed. The owner's rule (2026-12-15) is that Garmin takes precedence over FlightGear. Here, though, Garmin's own guides contradict themselves, identically in both profiles, so no reading can be called authoritative without a choice.

## Sources (text extracted from the downloaded PDFs; SHA-256 in verification/sources.json on #58)

**Cessna Nav III G1000, 190-00498-08 Rev. A.** The DCLTR softkey description (MFD and inset softkey tables, about pp.19 and 27):
> DCLTR-1: Declutters land data / DCLTR-2: Declutters land and SUA data / DCLTR-3: Removes everything except for the active flight plan

Table 5-3, p.157, "Navigation Map Items Decluttered for each Detail Level". An X means decluttered at that level; columns Declutter-1, -2, -3:

| Removed from | Items |
|---|---|
| Declutter-1 (and 2, 3) | Lightning, Airports, Safe Taxi, Runway labels |
| Declutter-2 (and 3) | TFRs, Restricted, MOA, User waypoints, Lat/lon grid, NAVAIDs and intersections (not if they define an airway), Class B, Class C |
| Declutter-3 only | NEXRAD, Class D, other airspace/ADIZ, obstacles, cities, roads, railroads, state boundaries |

**Cessna Nav III G1000 NXi, 190-02177-00 Rev. A.** The Detail softkey description, p.~27:
> Detail 3: Declutters land data / Detail 2: Declutters land and SUA data / Detail 1: Removes everything except for the active flight plan

Table 5-4, p.136. The columns are Detail 3, 2, 1, and the shape matches Table 5-3: airports first, and land data only at the deepest level (Detail 1). One difference: runway labels go at Detail 2, not Detail 3, and Class C goes at Detail 1.

## The conflict

The softkey descriptions remove **land data first** (cities, roads, railroads, boundaries) and leave only the active flight plan at the deepest level. The tables remove **airports first** and land data only at the deepest level, and their deepest level keeps airway navaids and fixes and more, which is not "everything except the active flight plan". FG1000 (`ConfigStore.nas`), which the code follows today, keeps airports through DCLTR-2 and never removes the WPT layer.

## Options

1. **Follow the tables** (itemized and more specific). Airports go at level 1, user waypoints at level 2, and NAVAIDs and intersections that define an airway never go.
2. **Follow the softkey descriptions** (stated twice per guide, in both guides). Land first, then SUA, then everything except the active flight plan. The tables then only guide which items count as "land" and "SUA".
3. **Keep FG1000**, documented as a departure.

Recommendation: option 1. The tables are the dedicated, itemized statement, and they agree with each other across both guides, while the softkey line is a one-line summary. The summary's "land data" clashes with them, and that should be reported as a Garmin documentation inconsistency. Either way, the choice is the owner's.

## Hysteresis (owner rule, independent of the choice above)

Automatic range-based visibility gets hysteresis where it prevents flicker. That is classified as a WebGlass engineering decision, since no Garmin source states it. Manual DCLTR changes apply immediately and deterministically.

## Verification once decided

- A table-driven oracle of item visibility per level and profile, written from this document only.
- The browser check B32 (layer content per level) is extended to every item class the map draws.
- Airway-defining navaids and fixes are tested at every level.
