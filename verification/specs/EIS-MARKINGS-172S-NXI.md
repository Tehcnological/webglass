# Engine instrument markings, Cessna 172S NAV III NXi (H3-05)

Source: Cessna Model 172S NAV III NXi Avionics, GFC 700 AFCS, FAA-approved POH/AFM 172SPHCUS-00, original issue 12 April 2024, serials 172S13231 and on. Public copy: https://ilwg.cap.gov/media/cms/N123CP_POH_F1DC68544C81D.pdf (7,661,512 bytes, sha256 cf08d6a8edb86384ee280f0054a85396b5208e0296c19a908a7a0507c9f0b05e, retrieved 2026-12-16). Figure 2-3, printed page 2-7 (PDF page 53): Powerplant Instrument Markings. "Operation with indications in the red range is prohibited. Avoid operating with indicators in the yellow range." A footnote: "Maximum operating limit is lower end of red arc."

## Figure 2-3

| Instrument | Red line (min) | Red arc (lower) | Yellow arc | Green arc (normal) | Red arc (upper) |
| --- | --- | --- | --- | --- | --- |
| Tachometer | | | | sea level 2100 to 2500; 5000 ft 2100 to 2600; 10,000 ft 2100 to 2700 RPM | 2700* to 3000 RPM |
| Cylinder head temperature | | | | 200 to 500 °F | |
| Oil temperature | | | | 100 to 245 °F | 245* to 250 °F |
| Oil pressure | | 0 to 20 PSI | | 50 to 90 PSI | 115* to 120 PSI |
| Fuel quantity | 0 (1.5 gallons unusable each tank) | | 0 to 5 gallons | 5 to 24 gallons | |
| Fuel flow | | | | 0 to 12 GPH | |

The figure has no electrical (volts, amps) or vacuum markings: those are not set by this POH.

## Against the NXi engine strip (`GAUGES_172S`)

Read from the code only to compare; the expectations above come from the POH.

| Instrument | Display | POH Figure 2-3 | Kind |
| --- | --- | --- | --- |
| Tachometer | green 2100 to 2700 at every altitude; scale ends at 2700 with a red line | green upper end 2500 at sea level, 2600 at 5000 ft, 2700 at 10,000 ft; red arc 2700 to 3000 | Marking difference. Whether the G1000 NXi moves the green arc's top with altitude is a Garmin configuration question the POH does not settle (it gives the graphical marking per altitude). The red arc and the scale to 3000 are the POH's. |
| Oil pressure | red 0 to 20, yellow 20 to 50, green 50 to 90, yellow 90 to 115, red line at 115 (scale ends at 115) | red 0 to 20, green 50 to 90, red arc 115 to 120; no yellow arcs | Two yellow arcs the POH does not have; the upper red arc missing. Between 20 and 50 and between 90 and 115 the POH marks nothing (white). |
| Oil temperature | green 100 to 245, red 245 to 250 | same | Agrees |
| Fuel quantity | red 0 to 2, yellow 2 to 5, green 5 to 26, scale to 26 | red line at 0, yellow 0 to 5, green 5 to 24 | A red arc where the POH has a red line at 0; green to 26 where the POH stops at 24. Usable fuel is 26.5 gallons each tank, total 28.0, unusable 1.5 (fuel limitations, p.2-18); the marking stops at 24, and the red line at 0 is where "fuel remaining ... cannot be safely used in flight". |
| Fuel flow | green 0 to 12 | same | Agrees |
| CHT | (lean page bars, 200 to 500 with a red line at the top, an assumption per README) | green 200 to 500 | Agrees on the range; the red line is not in the POH |

## Three different things

- Operating limitations (Section 2 text, pp.2-6): maximum RPM 2700, oil temperature 245 °F, oil pressure minimum 20 PSI, maximum 115 PSI (p.2-6). They bound the arcs; they are not display colors.
- Graphical instrument markings (Figure 2-3): the arcs and lines above.
- Garmin numerical readout colors: the G1000 colors a digital readout by the band it falls in (Nav III and NXi pilot's guides, EIS sections). The POH does not say how a readout exactly on a boundary is colored, nor whether altitude-dependent arcs are drawn dynamically. Those are not asserted from this POH.

## Classic and NXi

The Classic (Nav III) engine strip follows FG1000's 172 EIS. The earlier comparison (Nav III POH, KAP 140 variant, Rev 5) found the same tachometer, oil pressure and fuel quantity differences. This NXi POH is the reference for the NXi profile; the serial-number range (172S13231 and on) is the NXi installation. The Classic profile's reference remains the NAV III POH for its serials.
