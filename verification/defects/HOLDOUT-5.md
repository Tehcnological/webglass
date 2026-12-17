# Blind holdout campaign 5

- **Designed by:** a fresh agent that read only an export of the production sources at `142f24e` (src, vue, scripts/build-svg.mjs, package.json, tsconfig.json, README.md, NOTICE.md) and the Pilot's Guides. It saw no test, oracle, verification, earlier holdout or history content, ran no tests, and type-checked each defect alone. It wrote the catalog outside the repository without `expect` lists (SHA-256 `57ca6eb520b566e0f5fe6197db21fb949cf1d98fc90141a3ed978ccd96f1daf6`, copied here unchanged as `holdout-5.json`).
- **Run:** once, on 2026-12-16 and 17, after integration of every planned semantic contract (`verification/semantic-oracles`, head `b9b767d`, production identical to `142f24e`), with gates unit, base, integrity, Chromium browser and semantic (every registered contract whose outcome is a clean pass, Chromium), from a clean baseline, in three batches of five.
- **Status:** this is the initial blind result, kept as is. From now on the catalog is regression evidence, not blind evidence.

| Id | Class | Consequence | Result |
|---|---|---|---|
| H5-01 | wrong color (rendered) | Classic PFD marker beacon annunciation: the outer and middle marker colors are swapped, so passing the outer marker lights the box yellow an | detected (browser) |
| H5-02 | off-by-one (rendered placement/color) | Classic navigation map (MFD map page, the flight plan page's map and the PFD inset): the magenta active-leg color goes to the leg after the  | detected (unit) |
| H5-03 | missed failure flag (degraded mode: AHRS alignment) | Power-up start-up: once the air data phase ends (ADC_START_S, 5 s) the heading is marked valid even though the AHRS is still aligning, so fr | detected (unit) |
| H5-04 | wrong field (failure not presented) | NXi PFD HSI: the CDI validity check reads the other NAV receiver's failure flag. With VOR1/LOC1 driving the CDI and `failed.nav1` set, the d | detected (unit) |
| H5-05 | wrong sign | GFC 700 Flight Level Change: NOSE UP raises the airspeed reference and NOSE DN lowers it, so the FLC reference shown above the airspeed tape | detected (unit) |
| H5-06 | mis-ordered list (failure presentation) | AFCS status alert precedence: ROLL is ranked above PTCH, so with both a pitch and a roll servo fault the box above the airspeed tape reads R | **undetected** |
| H5-07 | mis-ordered list (navdata) | buildNasr sorts each airport's runways shortest first. The Classic PFD NRST window's RWY column (which reads `runways[0]`) then shows the sh | detected (unit) |
| H5-08 | swapped operands | The nearest VOR's radial is computed from the waypoint to the VOR instead of from the VOR to the waypoint, so it reads the reciprocal (off b | detected (semantic (SEM-WPT)) |
| H5-09 | wrong format | Latitude and longitude formatting pads the degrees the wrong way round: latitudes read N 033°05.92' (three digits) and longitudes under 100  | detected (unit) |
| H5-10 | inverted condition (radios) | COM transfer long press (emergency 121.5): the condition that saves the previous active frequency is inverted. Normally the old active frequ | detected (unit) |
| H5-11 | wrong field (failure presentation) | Classic surround (PFD and MFD top bar): the red X for a failed NAV radio is driven by the COM flag and vice versa. `failed: { nav1: true }`  | detected (browser) |
| H5-12 | missed reset | Engine strip SYSTEM page fuel calculator: RST FUEL sets GAL REM back to 53 gal but leaves GAL USED at its old total, so after a reset GAL US | detected (unit) |
| H5-13 | wrong sign (unit conversion) | AUX - TRIP PLANNING, MANUAL mode: pressure altitude adds the altimeter setting's difference from 29.92 the wrong way, so with a baro above 2 | detected (unit) |
| H5-14 | unit slip (rendered geometry) | NXi PFD vertical deviation indicator: the glideslope or glidepath deviation (`gs`, where +1 is two dots) is passed to the drawing as dots wi | detected (unit) |
| H5-15 | wrong sign (rendered geometry) | NXi navigation map in Track or Heading up: the compass arc's bearing labels and the heading bug on it convert the map's true up direction to | **undetected** |

**Result: 13/15 detected as intended, 2 undetected, no detection for another reason, no errors.** Holdout-4 was 9/15, holdout-3 7/15.

## The two misses

- **H5-06** (AFCS alert precedence, ROLL above PTCH): needs two servo faults at once. No unit test sets both, and the semantic AFCS contract leaves the Table 7-5 status alerts out of scope.
- **H5-15** (NXi track-up or heading-up compass arc and heading bug off by twice the variation): SEM-MAP checks symbol placement and map rotation, which stay right; nothing reads the compass arc's labels or the heading bug on the map.

Both are gaps in coverage, not in the observation layer. Closing checks come next, written from the sources (Nav III Table 7-5; NXi map compass arc), not from the catalog's edits.

## Closing tests

`test/gaps-holdout-5.test.mjs`, tests only (nothing under `src/`, `dist/` or `vue/` changed), written from Nav III Table 7-5 (p.483, increasing priority, one alert at a time) and NXi pp.119, 122 (heading up, magnetic headings) with the documented `faults` input and `mapIndicators`, not from the catalog's edits. Both pass on the current code. Rerun of the two misses with the unit gate: H5-06 and H5-15 now detected by these tests. The initial result above stays 13/15.
