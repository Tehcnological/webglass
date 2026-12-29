# CIFP altitude description "B": independent evidence

**Question (H3-13).** In an FAA CIFP procedure record, column 83 "B" marks an altitude window. Which of Altitude (1) (columns 85 to 89) and Altitude (2) (columns 90 to 94) is the at-or-below limit, and which the at-or-above?

**Earlier basis:** ARINC 424-18 section 5.29, cited from memory. ARINC 424 is paywalled and was not fetched, so the owner ruled that basis insufficient. This record replaces it with FAA publications anyone can download.

## Sources

| Source | What it shows | SHA-256 of the file used |
|---|---|---|
| FAA CIFP cycle 2612, `CIFP_261126.zip` (aeronav.faa.gov/Upload_313-d/cifp/), effective 26 Nov 2026 to 24 Dec 2026 | The records | `9bf85e1d01882b215b0d4b0e3ed3c056034d24f453c8cbf9554aa84337ea8e64` |
| CIFP Readme 2612, page 2 | "The CIFP adheres to ARINC 424-18 specifications, with exceptions noted forthwith." The exceptions (pages 2 to 7) do not mention the altitude description or altitude fields. | in the zip |
| MOOOS TWO DEPARTURE (RNAV), Los Angeles Intl, AL-237 (FAA), 17AUG17, d-TPP 2612 `00237MOOOS.PDF` | Departure route description, in words: "cross MOOOS at or above 4900 and at or below 8000" | `51293723b69d506ef941f31657796b89c6f140398e7fc890c3865a9cb0bd7dc5` |
| SEAVU TWO ARRIVAL, Los Angeles Intl, AL-237 (FAA), 25SEP08, d-TPP 2612 `00237SEAVU.PDF` | SEAVU charted as a window, 14000 over 12000 | `ad4fdfd056c52d8b45ec00f2708adb314094af9d1bb1473ca341d23ea9cdf892` |

## Findings

1. **The chart states the window in words, and the record matches it.**
   - MOOOS2's record is `SUSAP KLAXK2DMOOOS25      020MOOOSK2EA0EE      TF ... B 0800004900`.
   - The chart's text: cross MOOOS at or above 4900 and at or below 8000.
   - So Altitude (1), 8000, is the at-or-below limit, and Altitude (2), 4900, the at-or-above limit.
2. **SEAVU2 agrees.** SEAVU is coded `B 1400012000` and charted as the window 14000 over 12000.
3. **The whole cycle is consistent.**
   - Every procedure record (SID, STAR, approach) in FAACIFP18 with column 83 "B" was scanned: 4430 records.
   - In every one, Altitude (1) is greater than Altitude (2). Flight levels were read as hundreds of feet.
   - None is equal and none is reversed.

**Conclusion:** in the FAA CIFP, a B constraint is "at or below Altitude (1), at or above Altitude (2)", with Altitude (1) the higher. WebGlass's `ProcLeg.alt` carries one altitude, so it gives the floor, Altitude (2), with "+". That last step is a WebGlass representation decision, not an FAA statement.

## Evidence class

- `test/cifp-altitude-window-faa.test.mjs` parses the verbatim MOOOS2 records and expects the chart's floor (4900+).
  - Its expected values come from the FAA chart text, not from production code, so it is proposed as **independent** evidence for the field order.
  - The "+" floor representation stays requirement-level: it is a WebGlass decision.
- It detects holdout-3 H3-13 and holdout-4 H4-13.
- The existing H3-13 tests in `gaps-holdout-3.test.mjs` stay unchanged. They are now backed by this record rather than by memory. Reclassifying them is the owner's call.

## Limits

- Two procedures were compared against charts by hand. The 4430-record consistency check shows the convention holds across the cycle. It does not compare each record with its chart.
- The ARINC 424-18 text itself was not consulted. The FAA Readme incorporates it by reference, and this record rests only on FAA documents.

## Reproduce

Download the cycle zip and the two charts. Then scan FAACIFP18 for lines where column 1 is S, column 5 is P, column 13 is D, E or F, and column 83 is B. Compare columns 85 to 89 with 90 to 94, reading FLnnn as nnn00.
