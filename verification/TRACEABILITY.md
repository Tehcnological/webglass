# Traceability matrix

Generated from [requirements.json](requirements.json) (workstream A). Each requirement names its source, status, criticality, the strongest evidence class among its checks (classes from [test-inventory.draft.json](test-inventory.draft.json), audit corrections applied) and its checks. Check ids in requirements.json are the exact ids of the current `verification/integrity/inventory.mjs` snapshot; this page abbreviates them as `file:line` (`browser` is `test/browser/verify.mjs`). [checks/requirements.test.mjs](checks/requirements.test.mjs) keeps the registry honest: fields and values, unique ids, every check in the current inventory, every implementation path present, evidence matching the classes, every critical requirement without a check listed in `gaps`, and no page number the repository does not already cite.

Read the evidence column with the W0 audit in mind: about a third of the independent tests are mixed or cite a guide section without a page ([W0-ASSESSMENT.md](W0-ASSESSMENT.md)), so independent here means "the strongest check claims a source", not "verified against the page". No Pilot's Guide page was re-read for this registry.

## Totals

337 requirements, 281 critical and 56 standard. 180 critical requirements have no independent evidence, 28 of them no check at all (the `gaps` list). 683 product tests, 0 mapped to no requirement. 38 verification self-tests (verification/checks) are tooling, outside the product requirements.

| Status | Count |
| --- | ---: |
| specified | 180 |
| fg1000-port | 10 |
| trainer-observed | 50 |
| approximation | 26 |
| webglass-decision | 45 |
| unsupported | 17 |
| disputed | 9 |

| Profile | Count |
| --- | ---: |
| both | 217 |
| classic | 75 |
| nxi | 45 |

## (e) Evidence by area

Requirements per area by their strongest evidence class. Consistency is shown for completeness (3 requirements).

| Area | Requirements | Critical | independent | requirement | consistency | regression | robustness | none |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| attitude | 7 | 6 | 1 | 0 | 0 | 2 | 0 | 4 |
| tapes | 10 | 8 | 1 | 0 | 0 | 7 | 1 | 1 |
| vsi | 2 | 2 | 0 | 0 | 0 | 2 | 0 | 0 |
| hsi | 13 | 8 | 5 | 0 | 0 | 4 | 0 | 4 |
| cdi/gs | 14 | 14 | 3 | 0 | 0 | 10 | 0 | 1 |
| bearings | 7 | 6 | 2 | 0 | 0 | 3 | 0 | 2 |
| unusual attitude | 4 | 4 | 2 | 0 | 0 | 1 | 1 | 0 |
| ahrs | 4 | 4 | 1 | 2 | 0 | 0 | 1 | 0 |
| failures | 12 | 12 | 4 | 0 | 0 | 3 | 3 | 2 |
| reversionary | 5 | 5 | 2 | 0 | 0 | 3 | 0 | 0 |
| magvar | 1 | 1 | 1 | 0 | 0 | 0 | 0 | 0 |
| eis | 6 | 3 | 4 | 0 | 0 | 1 | 0 | 1 |
| afcs | 34 | 33 | 21 | 0 | 0 | 9 | 0 | 4 |
| annunciations | 11 | 11 | 5 | 1 | 0 | 5 | 0 | 0 |
| radios | 13 | 10 | 4 | 0 | 0 | 4 | 0 | 5 |
| xpdr | 9 | 9 | 3 | 0 | 0 | 4 | 1 | 1 |
| timers | 13 | 5 | 4 | 0 | 0 | 6 | 0 | 3 |
| fpl edit | 33 | 30 | 17 | 1 | 0 | 12 | 1 | 2 |
| direct-to | 9 | 9 | 2 | 0 | 0 | 5 | 2 | 0 |
| holds/missed | 11 | 11 | 5 | 0 | 0 | 3 | 2 | 1 |
| gps sequencing | 5 | 5 | 4 | 0 | 0 | 0 | 1 | 0 |
| procedures | 20 | 18 | 6 | 2 | 0 | 9 | 2 | 1 |
| map | 33 | 22 | 8 | 0 | 2 | 19 | 2 | 2 |
| navdata | 8 | 8 | 3 | 0 | 0 | 4 | 1 | 0 |
| input | 31 | 26 | 3 | 10 | 0 | 12 | 3 | 3 |
| labels | 7 | 0 | 0 | 0 | 0 | 3 | 2 | 2 |
| multi-display | 6 | 5 | 0 | 1 | 1 | 0 | 4 | 0 |
| api | 5 | 4 | 0 | 3 | 0 | 0 | 0 | 2 |
| vue | 4 | 2 | 0 | 0 | 0 | 3 | 0 | 1 |
| **all** | **337** | **281** | **111** | **20** | **3** | **134** | **27** | **42** |

Status by area:

| Area | specified | fg1000-port | trainer-observed | approximation | webglass-decision | unsupported | disputed |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| attitude | 3 | 2 | 1 | 0 | 1 | 0 | 0 |
| tapes | 5 | 1 | 2 | 1 | 1 | 0 | 0 |
| vsi | 0 | 0 | 1 | 1 | 0 | 0 | 0 |
| hsi | 6 | 1 | 2 | 0 | 1 | 3 | 0 |
| cdi/gs | 5 | 0 | 7 | 1 | 1 | 0 | 0 |
| bearings | 5 | 0 | 1 | 0 | 0 | 1 | 0 |
| unusual attitude | 3 | 0 | 0 | 0 | 1 | 0 | 0 |
| ahrs | 3 | 0 | 0 | 1 | 0 | 0 | 0 |
| failures | 8 | 0 | 1 | 1 | 1 | 1 | 0 |
| reversionary | 4 | 0 | 1 | 0 | 0 | 0 | 0 |
| magvar | 1 | 0 | 0 | 0 | 0 | 0 | 0 |
| eis | 3 | 1 | 0 | 1 | 1 | 0 | 0 |
| afcs | 25 | 0 | 3 | 3 | 1 | 1 | 1 |
| annunciations | 7 | 0 | 3 | 1 | 0 | 0 | 0 |
| radios | 5 | 0 | 1 | 2 | 0 | 2 | 3 |
| xpdr | 3 | 0 | 4 | 0 | 0 | 1 | 1 |
| timers | 7 | 0 | 3 | 2 | 0 | 1 | 0 |
| fpl edit | 19 | 0 | 2 | 5 | 4 | 2 | 1 |
| direct-to | 5 | 0 | 0 | 0 | 4 | 0 | 0 |
| holds/missed | 5 | 0 | 1 | 1 | 3 | 1 | 0 |
| gps sequencing | 4 | 0 | 0 | 1 | 0 | 0 | 0 |
| procedures | 11 | 0 | 4 | 2 | 2 | 1 | 0 |
| map | 14 | 2 | 5 | 3 | 6 | 1 | 2 |
| navdata | 7 | 0 | 0 | 0 | 0 | 0 | 1 |
| input | 9 | 3 | 6 | 0 | 11 | 2 | 0 |
| labels | 0 | 0 | 2 | 0 | 5 | 0 | 0 |
| multi-display | 4 | 0 | 0 | 0 | 2 | 0 | 0 |
| api | 5 | 0 | 0 | 0 | 0 | 0 | 0 |
| vue | 4 | 0 | 0 | 0 | 0 | 0 | 0 |

## Matrix by area

Crit: C critical, S standard. Profile: B both, C classic, N NXi.

### attitude

| Id | Profile | Crit | Status | Evidence | Source | Checks |
| --- | --- | --- | --- | --- | --- | --- |
| ATT-001 | C | C | fg1000-port | none | fg1000 | none |
| ATT-002 | C | S | trainer-observed | none | trainer | none |
| ATT-003 | C | C | specified | none | garmin-classic | none |
| ATT-004 | N | C | specified | regression | garmin-nxi | nxi-draw:262, nxi-draw:30 |
| ATT-005 | N | C | webglass-decision | regression | webglass-decision | nxi-draw:95 |
| ATT-006 | B | C | fg1000-port | none | fg1000 | none |
| ATT-007 | C | C | specified | independent | garmin-classic | afcs:239 |

### tapes

| Id | Profile | Crit | Status | Evidence | Source | Checks |
| --- | --- | --- | --- | --- | --- | --- |
| TAPE-001 | C | C | trainer-observed | regression | trainer | browser:475 |
| TAPE-002 | C | C | approximation | regression | approximation | browser:475 |
| TAPE-003 | C | C | specified | regression | garmin-classic | browser:475 |
| TAPE-004 | C | C | specified | regression | garmin-classic | browser:475 |
| TAPE-005 | C | C | specified | regression | garmin-classic | browser:475 |
| TAPE-006 | C | C | trainer-observed | none | trainer | none |
| TAPE-007 | B | C | fg1000-port | regression | fg1000 | nxi-draw:223, nxi-draw:213 |
| TAPE-008 | N | S | specified | regression | garmin-nxi | nxi-draw:78, nxi-draw:160 |
| TAPE-009 | N | C | specified | independent | garmin-nxi | nxi-pfd-failures:150, nxi-pfd-failures:143 |
| TAPE-010 | C | S | webglass-decision | robustness | webglass-decision | text-glide:18, text-glide:30 |

### vsi

| Id | Profile | Crit | Status | Evidence | Source | Checks |
| --- | --- | --- | --- | --- | --- | --- |
| VSI-001 | B | C | trainer-observed | regression | trainer | vsi:23 |
| VSI-002 | B | C | approximation | regression | garmin-nxi | vsi:13, vsi:6 |

### hsi

| Id | Profile | Crit | Status | Evidence | Source | Checks |
| --- | --- | --- | --- | --- | --- | --- |
| HSI-001 | C | C | fg1000-port | independent | fg1000 | browser:513 |
| HSI-002 | B | C | trainer-observed | independent | trainer | deg3:6 |
| HSI-003 | C | C | webglass-decision | regression | webglass-decision | deg3:15 |
| HSI-004 | B | C | specified | independent | garmin-classic | turn-rate:7, turn-rate:11, turn-rate:18, turn-rate:23, turn-rate:28 |
| HSI-005 | C | S | specified | none | garmin-classic | none |
| HSI-006 | C | S | trainer-observed | none | trainer | none |
| HSI-007 | B | C | specified | independent | owner | navigation:14 |
| HSI-008 | C | C | specified | regression | garmin-classic | bezel:53, radio:28 |
| HSI-009 | N | C | specified | regression | garmin-nxi | nxi-draw:187 |
| HSI-010 | N | S | specified | regression | garmin-nxi | nxi-profile:54 |
| HSI-011 | B | S | unsupported | none | unsupported | none |
| HSI-012 | B | C | unsupported | none | unsupported | none |
| HSI-013 | B | S | unsupported | independent | garmin-nxi | nxi-profile:41 |

### cdi/gs

| Id | Profile | Crit | Status | Evidence | Source | Checks |
| --- | --- | --- | --- | --- | --- | --- |
| CDI-001 | B | C | specified | regression | garmin-classic | pfd-controller:146 |
| CDI-002 | B | C | trainer-observed | independent | trainer | radio:119, radio:114 |
| CDI-003 | C | C | specified | independent | garmin-classic | glide:12, glide:23, browser:579 |
| CDI-004 | C | C | approximation | regression | garmin-classic | glide:33, glide:45, browser:579 |
| CDI-005 | C | C | webglass-decision | none | webglass-decision | none |
| CDI-006 | N | C | specified | regression | garmin-nxi | nxi-pfd-failures:127 |
| CDI-007 | N | C | specified | independent | garmin-nxi | nxi-pfd-failures:157 |
| CDI-GPS-001 | B | C | trainer-observed | regression | trainer | gps-cdi:9 |
| CDI-GPS-002 | B | C | trainer-observed | regression | trainer | gps-cdi:17, gps-cdi:31, gps-cdi:38, gps-cdi:44 |
| CDI-GPS-003 | B | C | trainer-observed | regression | trainer | gps-cdi:51, gps-cdi:57, gps-cdi:66 |
| CDI-GPS-004 | B | C | trainer-observed | regression | trainer | gps-cdi:84 |
| CDI-GPS-005 | B | C | trainer-observed | regression | trainer | gps-cdi:73 |
| CDI-GPS-006 | B | C | trainer-observed | regression | trainer | gps-cdi:91 |
| CDI-008 | C | C | specified | regression | garmin-classic | navigation:46, navigation:57 |

### bearings

| Id | Profile | Crit | Status | Evidence | Source | Checks |
| --- | --- | --- | --- | --- | --- | --- |
| BRG-001 | B | C | specified | regression | garmin-classic | radio:48 |
| BRG-002 | C | C | specified | regression | garmin-classic | radio:8, radio:22 |
| BRG-003 | N | C | specified | independent | garmin-nxi | nxi-pfd-failures:110, nxi-profile:69 |
| BRG-004 | B | C | specified | independent | faa | radio:65, radio:81, radio:100 |
| BRG-005 | B | C | trainer-observed | regression | trainer | radio:127, nxi-profile:109 |
| BRG-006 | B | S | unsupported | none | unsupported | none |
| BRG-007 | N | C | specified | none | garmin-nxi | none |

### unusual attitude

| Id | Profile | Crit | Status | Evidence | Source | Checks |
| --- | --- | --- | --- | --- | --- | --- |
| UA-001 | B | C | specified | independent | garmin-classic | unusual-attitude:7, unusual-attitude:13, unusual-attitude:19 |
| UA-002 | C | C | specified | regression | garmin-classic | pfd-controller:255, browser:579 |
| UA-003 | B | C | specified | independent | garmin-classic | unusual-attitude:25, unusual-attitude:35, keyboard:56 |
| UA-004 | B | C | webglass-decision | robustness | webglass-decision | nxi-pfd-failures:31 |

### ahrs

| Id | Profile | Crit | Status | Evidence | Source | Checks |
| --- | --- | --- | --- | --- | --- | --- |
| AHRS-001 | B | C | specified | requirement | garmin-classic | pfd-controller:283, startup:55, startup:80 |
| AHRS-002 | B | C | approximation | independent | approximation | startup:60 |
| AHRS-003 | B | C | specified | robustness | owner | afcs:26 |
| AHRS-004 | B | C | specified | requirement | owner | startup:9, startup:40 |

### failures

| Id | Profile | Crit | Status | Evidence | Source | Checks |
| --- | --- | --- | --- | --- | --- | --- |
| FAIL-001 | C | C | specified | regression | faa | attitude-heading-failure:21 |
| FAIL-002 | C | C | specified | independent | faa | attitude-heading-failure:29, browser:513 |
| FAIL-003 | C | C | specified | robustness | faa | browser:548 |
| FAIL-004 | B | C | webglass-decision | robustness | webglass-decision | pfd-controller:110 |
| FAIL-005 | C | C | specified | independent | faa | browser:513 |
| FAIL-006 | B | C | specified | regression | garmin-classic | nxi-draw:169, browser:244 |
| FAIL-007 | N | C | specified | regression | garmin-nxi | nxi-pfd-failures:47, nxi-draw:40, browser:712 |
| FAIL-008 | N | C | specified | robustness | garmin-nxi | nxi-pfd-failures:31 |
| FAIL-009 | N | C | specified | independent | garmin-nxi | nxi-pfd-failures:69 |
| FAIL-010 | N | C | approximation | independent | faa | nxi-pfd-failures:86, nxi-draw:78 |
| FAIL-011 | B | C | trainer-observed | none | trainer | none |
| FAIL-012 | B | C | unsupported | none | unsupported | none |

### reversionary

| Id | Profile | Crit | Status | Evidence | Source | Checks |
| --- | --- | --- | --- | --- | --- | --- |
| REV-001 | B | C | specified | regression | garmin-classic | reversionary:6 |
| REV-002 | C | C | trainer-observed | regression | trainer | reversionary:17, reversionary:23 |
| REV-003 | N | C | specified | independent | garmin-nxi | nxi-behavior-softkeys:17, nxi-profile:82 |
| REV-004 | B | C | specified | independent | garmin-classic | display-failure:7, display-failure:12, display-failure:21, display-failure:28 |
| REV-005 | B | C | specified | regression | garmin-classic | browser:350, browser:402 |

### magvar

| Id | Profile | Crit | Status | Evidence | Source | Checks |
| --- | --- | --- | --- | --- | --- | --- |
| MV-001 | B | C | specified | independent | faa | map-setup:24, trip-planning:46, navigation:70 |

### eis

| Id | Profile | Crit | Status | Evidence | Source | Checks |
| --- | --- | --- | --- | --- | --- | --- |
| EIS-001 | C | C | fg1000-port | none | fg1000 | none |
| EIS-002 | B | C | specified | independent | garmin-classic | lean:9, lean:108, lean:78 |
| EIS-003 | B | C | approximation | independent | garmin-classic | lean:18, lean:38 |
| EIS-004 | B | S | specified | independent | garmin-classic | lean:46, lean:71, lean:123 |
| EIS-005 | N | S | specified | independent | garmin-nxi | nxi-mfd-aux-fpl:117, nxi-mfd-visual:21, nxi-mfd-softkeys:30 |
| EIS-006 | N | S | webglass-decision | regression | webglass-decision | nxi-mfd-visual:29, nxi-draw:62 |

### afcs

| Id | Profile | Crit | Status | Evidence | Source | Checks |
| --- | --- | --- | --- | --- | --- | --- |
| AFCS-001 | B | C | specified | independent | garmin-classic | afcs:202, afcs:249 |
| AFCS-002 | B | C | specified | independent | garmin-classic | afcs:226 |
| AFCS-003 | B | C | specified | independent | garmin-classic | afcs:319, afcs:271, afcs:450 |
| AFCS-004 | B | C | trainer-observed | regression | trainer | bezel:120 |
| AFCS-LAT-001 | B | C | specified | independent | garmin-classic | afcs:212 |
| AFCS-LAT-002 | B | C | specified | independent | garmin-classic | afcs:371, afcs:703 |
| AFCS-LAT-003 | B | C | specified | independent | garmin-classic | afcs:301, afcs:312, afcs:465 |
| AFCS-LAT-004 | B | C | specified | none | garmin-classic | none |
| AFCS-LAT-005 | B | C | specified | independent | garmin-classic | afcs:342, afcs:356 |
| AFCS-LAT-006 | B | C | specified | regression | garmin-classic | afcs:365 |
| AFCS-LAT-007 | B | C | specified | independent | garmin-classic | afcs:333, afcs:718, afcs:733, afcs:746, afcs:479, afcs:151, afcs:456 |
| AFCS-LAT-008 | B | C | specified | independent | garmin-classic | afcs:325, afcs:138, afcs:51 |
| AFCS-LAT-009 | B | C | specified | regression | garmin-classic | afcs:179 |
| AFCS-LAT-010 | B | C | webglass-decision | regression | webglass-decision | afcs:97, afcs:111 |
| AFCS-VRT-001 | B | C | specified | independent | garmin-classic | afcs:218 |
| AFCS-VRT-002 | B | C | specified | independent | garmin-classic | afcs:271 |
| AFCS-VRT-003 | B | C | disputed | regression | garmin-classic | afcs:256 |
| AFCS-VRT-004 | B | C | specified | independent | garmin-classic | afcs:264 |
| AFCS-VRT-005 | B | C | specified | independent | garmin-classic | afcs:277, afcs:291, afcs:123 |
| AFCS-VRT-006 | B | C | specified | regression | garmin-classic | afcs:191, afcs:165 |
| AFCS-VRT-007 | B | C | specified | independent | garmin-classic | afcs:419, afcs:439, afcs:445, afcs:471 |
| AFCS-VRT-008 | B | C | approximation | independent | garmin-classic | afcs:677, afcs:694, afcs:703, afcs:79 |
| AFCS-VRT-009 | B | C | specified | independent | garmin-classic | afcs:397 |
| AFCS-VRT-010 | B | C | specified | independent | garmin-classic | afcs:410, afcs:67 |
| AFCS-VRT-011 | B | C | specified | none | garmin-classic | none |
| AFCS-CWS-001 | B | C | specified | independent | garmin-classic | afcs:383, afcs:37, afcs:663 |
| AFCS-PFT-001 | B | C | specified | independent | garmin-classic | afcs:580, afcs:606, afcs:26 |
| AFCS-PFT-002 | B | C | specified | independent | garmin-classic | afcs:606, afcs:533, afcs:555, afcs:651 |
| AFCS-FLT-001 | B | C | trainer-observed | regression | trainer | afcs:618 |
| AFCS-FLT-002 | B | C | trainer-observed | regression | trainer | afcs:633 |
| AFCS-DISC-001 | B | C | specified | independent | garmin-classic | afcs:239 |
| AFCS-TOY-001 | B | C | approximation | none | approximation | none |
| AFCS-TOY-002 | B | S | approximation | regression | approximation | toy-fly:13, toy-fly:19, toy-fly:27 |
| AFCS-NP-001 | B | C | unsupported | none | unsupported | none |

### annunciations

| Id | Profile | Crit | Status | Evidence | Source | Checks |
| --- | --- | --- | --- | --- | --- | --- |
| ANN-AP-001 | B | C | specified | independent | garmin-classic | afcs:123, afcs:277 |
| ANN-AP-002 | B | C | specified | independent | garmin-classic | afcs:490, afcs:505 |
| ANN-AP-003 | B | C | specified | independent | garmin-classic | afcs:517, afcs:570 |
| ANN-AP-004 | B | C | trainer-observed | independent | trainer | afcs:533 |
| ANN-AP-005 | B | C | trainer-observed | regression | trainer | browser:135, browser:155, browser:180 |
| ANN-AP-006 | N | C | specified | regression | garmin-nxi | nxi-draw:78, nxi-draw:160, nxi-draw:213 |
| ANN-ALR-001 | C | C | approximation | regression | garmin-classic | alerts:6, alerts:12, browser:272 |
| ANN-ALR-002 | C | C | specified | regression | garmin-classic | alerts:20, alerts:24, alerts:40, pfd-controller:354, pfd-controller:379 |
| ANN-ALR-003 | B | C | specified | requirement | owner | pfd-controller:78, nxi-pfd-alerts:25 |
| ANN-ALR-004 | N | C | specified | independent | garmin-nxi | nxi-behavior-alerts:16, nxi-behavior-alerts:34, nxi-pfd-alerts:38, nxi-pfd-alerts:53, nxi-pfd-alerts:59, browser:736 |
| ANN-TMR-001 | B | C | trainer-observed | regression | trainer | alerts:31 |

### radios

| Id | Profile | Crit | Status | Evidence | Source | Checks |
| --- | --- | --- | --- | --- | --- | --- |
| RAD-001 | B | C | specified | independent | garmin-classic | bezel:31, browser:244 |
| RAD-002 | B | C | specified | regression | garmin-classic | bezel:41 |
| RAD-003 | B | S | specified | regression | garmin-classic | bezel:53 |
| RAD-004 | B | C | trainer-observed | regression | trainer | mfd-controller:51, page-menu:82, page-menu:90 |
| RAD-005 | B | C | specified | independent | garmin-nxi | nxi-mfd-radios:9, nxi-mfd-radios:16, nxi-pfd-radios:19, browser:244, browser:668 |
| RAD-006 | N | S | specified | independent | garmin-nxi | nxi-mfd-radios:20 |
| RAD-007 | N | C | approximation | regression | approximation | nxi-profile:92, nxi-profile:109 |
| RAD-008 | B | S | unsupported | none | unsupported | none |
| RAD-009 | B | C | unsupported | none | unsupported | none |
| NAV-RCV-001 | B | C | approximation | independent | approximation | radio:65 |
| NAV-RCV-002 | B | C | disputed | none | faa | none |
| NAV-RCV-003 | B | C | disputed | none | faa | none |
| NAV-RCV-004 | B | C | disputed | none | garmin-classic | none |

### xpdr

| Id | Profile | Crit | Status | Evidence | Source | Checks |
| --- | --- | --- | --- | --- | --- | --- |
| XPDR-001 | B | C | trainer-observed | regression | trainer | xpdr:25, pfd-controller:158, browser:456 |
| XPDR-002 | B | C | trainer-observed | independent | trainer | xpdr:9 |
| XPDR-003 | B | C | trainer-observed | regression | trainer | xpdr:16, xpdr:30, pfd-controller:158, pfd-controller:179 |
| XPDR-004 | B | C | trainer-observed | regression | trainer | xpdr:30, pfd-controller:179 |
| XPDR-005 | B | C | disputed | independent | garmin-classic | xpdr-ident:104 |
| XPDR-006 | B | C | specified | independent | garmin-classic | xpdr-ident:32, xpdr-ident:50, xpdr-ident:59, xpdr-ident:76, xpdr-ident:90, browser:456 |
| XPDR-007 | B | C | specified | robustness | owner | pfd-controller:43, pfd-controller:58 |
| XPDR-008 | N | C | specified | regression | garmin-nxi | nxi-profile:69 |
| XPDR-009 | B | C | unsupported | none | unsupported | none |

### timers

| Id | Profile | Crit | Status | Evidence | Source | Checks |
| --- | --- | --- | --- | --- | --- | --- |
| TMR-001 | B | C | trainer-observed | regression | trainer | pfd-controller:100 |
| TMR-002 | B | C | specified | independent | garmin-classic | pfd-controller:304, pfd-controller:319, pfd-controller:336 |
| TMR-003 | B | C | trainer-observed | none | trainer | none |
| TMR-AUX-001 | C | S | specified | independent | garmin-classic | aux-pages:79 |
| TMR-AUX-002 | C | S | approximation | regression | approximation | aux-pages:99 |
| TMR-AUX-003 | C | S | specified | regression | garmin-classic | aux-pages:113, aux-pages:128 |
| TMR-AUX-004 | C | S | specified | independent | garmin-classic | scheduler:20, scheduler:26, scheduler:33, scheduler:43, scheduler:56, scheduler:69, scheduler:85, scheduler:94 |
| TMR-AUX-005 | C | S | specified | independent | garmin-classic | trip-planning:8, trip-planning:13, trip-planning:18, trip-planning:24, trip-planning:29, trip-planning:35, trip-planning:46, trip-planning:54, page-menu:98 |
| TMR-AUX-006 | C | C | trainer-observed | regression | trainer | aux-pages:21, aux-pages:29, aux-pages:48, aux-pages:53 |
| TMR-AUX-007 | B | C | specified | none | owner | none |
| TMR-AUX-008 | C | S | approximation | regression | garmin-classic | page-menu:107 |
| TMR-AUX-009 | N | S | specified | regression | garmin-nxi | nxi-mfd-visual:124 |
| TMR-AUX-010 | B | S | unsupported | none | unsupported | none |

### fpl edit

| Id | Profile | Crit | Status | Evidence | Source | Checks |
| --- | --- | --- | --- | --- | --- | --- |
| FPL-001 | C | C | specified | regression | garmin-classic | mfd-fpl-entry:34, mfd-fpl-entry:50, browser:645 |
| FPL-002 | B | C | specified | regression | garmin-classic | mfd-fpl-entry:104, pfd-fpl-entry:45 |
| FPL-003 | B | C | webglass-decision | robustness | webglass-decision | mfd-fpl-entry:18, mfd-fpl-entry:62, mfd-fpl-entry:79, nxi-mfd-fpl:44, pfd-fpl-entry:69, pfd-fpl-entry:84 |
| FPL-004 | C | C | specified | independent | garmin-classic | pfd-fpl-cursor:30, pfd-fpl-cursor:47, browser:209 |
| FPL-005 | C | C | specified | independent | garmin-classic | pfd-fpl-entry:21, pfd-fpl-entry:45, pfd-fpl-entry:98, browser:106 |
| FPL-006 | N | C | specified | independent | garmin-nxi | nxi-pfd-fpl:21, nxi-pfd-fpl:33, pfd-fpl-cursor:189 |
| FPL-007 | C | C | specified | independent | garmin-classic | plan-limit:30, plan-limit:51, plan-limit:64, plan-limit:75, nxi-behavior-limits:51 |
| FPL-008 | N | C | specified | independent | garmin-nxi | nxi-mfd-fpl:20, nxi-mfd-fpl:28, nxi-behavior-limits:27, nxi-behavior-limits:39 |
| FPL-009 | B | C | webglass-decision | regression | webglass-decision | nav:59, fpl-tools:132 |
| FPL-010 | B | C | approximation | independent | garmin-classic | fpl-tool-window:120, pfd-fpl-cursor:105, fpl-tool-window:199 |
| FPL-011 | C | C | specified | independent | garmin-classic | fpl-tool-window:15, pfd-fpl-cursor:135, browser:324 |
| FPL-012 | C | C | specified | independent | garmin-classic | fpl-tool-window:82, pfd-fpl-cursor:147, pfd-fpl-cursor:162, page-menu:16 |
| FPL-013 | C | C | specified | independent | garmin-classic | fpl-procedure-header:38, fpl-procedure-header:55, fpl-procedure-header:66, fpl-procedure-header:76 |
| FPL-014 | N | C | disputed | independent | garmin-nxi | fpl-procedure-header:86 |
| FPL-015 | B | C | unsupported | none | unsupported | none |
| FPL-016 | B | C | specified | regression | garmin-classic | page-menu:35, page-menu:44, page-menu:55, fpl-holds:184 |
| FPL-017 | B | C | trainer-observed | regression | trainer | page-menu:16, page-menu:6, fpl-tool-window:170, fpl-holds:157 |
| FPL-TOOL-001 | B | C | specified | independent | garmin-classic | fpl-tools:12, fpl-tools:23, fpl-tool-window:137, fpl-tool-window:189, longitude:42 |
| FPL-TOOL-002 | B | C | specified | independent | garmin-classic | fpl-tools:57, fpl-tools:85, fpl-tool-window:34 |
| FPL-TOOL-003 | B | C | trainer-observed | regression | trainer | fpl-tools:73, fpl-tools:128, fpl-tool-window:46, fpl-tool-window:62 |
| FPL-TOOL-004 | B | C | specified | regression | garmin-classic | fpl-tools:91, fpl-tools:106, fpl-tools:115 |
| FPL-TOOL-005 | B | C | approximation | independent | garmin-classic | fpl-tools:29, fpl-tools:39, fpl-tools:48, fpl-tools:99, fpl-tool-window:151, pfd-fpl-cursor:178 |
| FPL-TOOL-006 | B | C | specified | independent | faa | fpl-tool-window:162, fpl-tool-window:179, fpl-tool-window:208, fpl-tools:121, fpl-tools:140 |
| FPL-NXI-001 | N | C | specified | regression | garmin-nxi | nxi-mfd-aux-fpl:72, nxi-mfd-aux-fpl:85, nxi-mfd-aux-fpl:135, nxi-mfd-aux-fpl:156 |
| FPL-NXI-002 | N | C | specified | independent | garmin-nxi | nxi-mfd-aux-fpl:173 |
| FPL-NP-001 | B | C | unsupported | none | unsupported | none |
| FPL-USR-001 | B | C | specified | requirement | owner | user-wpt:12, user-wpt:27 |
| FPL-USR-002 | B | C | specified | independent | garmin-classic | user-wpt:16 |
| FPL-USR-003 | B | C | approximation | regression | approximation | user-wpt:35, user-wpt:48, user-wpt:58 |
| FPL-USR-004 | B | C | webglass-decision | regression | webglass-decision | user-wpt:66, user-wpt:76, user-wpt:92 |
| FPL-USR-005 | C | S | approximation | regression | garmin-classic | user-wpt:99 |
| FPL-USR-006 | C | S | approximation | regression | garmin-classic | user-wpt:84 |
| FPL-USR-007 | B | S | webglass-decision | independent | webglass-decision | page-menu:107, fpl-holds:111 |

### direct-to

| Id | Profile | Crit | Status | Evidence | Source | Checks |
| --- | --- | --- | --- | --- | --- | --- |
| DTO-001 | B | C | specified | regression | garmin-classic | mfd-controller:147, pfd-controller:198, pfd-controller:212 |
| DTO-002 | B | C | webglass-decision | regression | webglass-decision | direct-to:13, direct-to:20, diversion:92, pfd-fpl-cursor:80 |
| DTO-003 | B | C | specified | independent | garmin-classic | direct-to:25, diversion:80, plan-continuity:37 |
| DTO-004 | B | C | specified | regression | garmin-classic | direct-to:35, direct-to:40, direct-to:45, diversion:132 |
| DTO-005 | B | C | specified | independent | faa | navigation:57, navigation:70 |
| DTO-006 | B | C | webglass-decision | robustness | webglass-decision | duplicate-facility:33 |
| DTO-007 | B | C | webglass-decision | robustness | webglass-decision | diversion:53, diversion:70, diversion:110, fpl-tool-window:110 |
| DTO-008 | N | C | specified | regression | garmin-nxi | nxi-mfd-map:43 |
| DTO-009 | B | C | webglass-decision | regression | webglass-decision | direct-to:45 |

### holds/missed

| Id | Profile | Crit | Status | Evidence | Source | Checks |
| --- | --- | --- | --- | --- | --- | --- |
| HOLD-001 | B | C | specified | regression | owner | fpl-holds:19, navigation:96, mfd-fpl-entry:91 |
| HOLD-002 | B | C | specified | independent | garmin-classic | fpl-holds:35, fpl-holds:91, fpl-holds:105, pfd-fpl-cursor:178 |
| HOLD-003 | B | C | trainer-observed | regression | trainer | fpl-holds:62, fpl-holds:91 |
| HOLD-004 | B | C | specified | independent | garmin-classic | fpl-holds:111, fpl-holds:135 |
| HOLD-005 | B | C | webglass-decision | independent | garmin-classic | off-route-hold:18, off-route-hold:32, off-route-hold:46, off-route-hold:56 |
| HOLD-006 | B | C | webglass-decision | robustness | webglass-decision | plan-continuity:12 |
| HOLD-007 | B | C | specified | regression | garmin-classic | fpl-holds:143, fpl-holds:176, fpl-holds:157 |
| HOLD-008 | B | C | approximation | independent | faa | fpl-holds:189, fpl-holds:202 |
| HOLD-009 | B | C | webglass-decision | robustness | webglass-decision | dp-star:156, procedures:123 |
| HOLD-010 | B | C | unsupported | none | unsupported | none |
| HOLD-011 | B | C | specified | independent | garmin-classic | susp:39, susp:57 |

### gps sequencing

| Id | Profile | Crit | Status | Evidence | Source | Checks |
| --- | --- | --- | --- | --- | --- | --- |
| SEQ-001 | B | C | specified | independent | garmin-classic | susp:18, susp:27, susp:69, susp:82 |
| SEQ-002 | B | C | specified | independent | garmin-classic | susp:62, fpl-holds:211 |
| SEQ-003 | B | C | approximation | independent | garmin-classic | fpl-holds:168, fpl-holds:211, fpl-holds:219, fpl-holds:227 |
| SEQ-004 | B | C | specified | robustness | owner | plan-continuity:24, plan-continuity:49, susp:69 |
| SEQ-005 | B | C | specified | independent | owner | navigation:46, navigation:82, navigation:34, trip-planning:54 |

### procedures

| Id | Profile | Crit | Status | Evidence | Source | Checks |
| --- | --- | --- | --- | --- | --- | --- |
| PROC-001 | B | C | specified | regression | garmin-classic | dp-star:184, procedures:22 |
| PROC-002 | B | C | trainer-observed | regression | trainer | procedures:22, procedures:65 |
| PROC-003 | B | C | specified | independent | garmin-classic | procedures:217, procedures:233, procedures:251, procedures:267, procedures:278, procedures:311, procedures:195, dp-star:246 |
| PROC-004 | C | C | specified | regression | garmin-classic | procedures:291, procedures:299 |
| PROC-005 | B | C | specified | requirement | owner | nav:44, nav:36, nav:51 |
| PROC-006 | B | C | approximation | robustness | garmin-classic | procedures:87, procedures:108 |
| PROC-007 | B | C | trainer-observed | regression | trainer | nav:5, procedures:31, procedures:48, procedures:167, procedures:178, procedures:135 |
| PROC-008 | B | C | trainer-observed | regression | trainer | nav:10, nav:20, nav:24, nav:29, nav:70, nav:79, nav:88, procedures:152 |
| PROC-009 | B | C | trainer-observed | regression | trainer | nav:5 |
| PROC-010 | B | C | specified | independent | garmin-classic | dp-star:195, dp-star:222 |
| PROC-011 | B | C | specified | regression | garmin-classic | dp-star:67, dp-star:82, dp-star:119 |
| PROC-012 | B | C | webglass-decision | requirement | garmin-classic | dp-star:132, dp-star:100, dp-star:145 |
| PROC-013 | C | S | approximation | regression | approximation | dp-star:288 |
| PROC-014 | B | C | specified | independent | garmin-classic | dp-star:166, remove-procedure-confirm:31, remove-procedure-confirm:68, remove-procedure-confirm:111, remove-procedure-confirm:23, remove-procedure-confirm:41, remove-procedure-confirm:84, remove-procedure-confirm:121 |
| PROC-015 | N | C | specified | independent | garmin-nxi | nxi-mfd-fpl:62 |
| PROC-016 | N | S | webglass-decision | robustness | webglass-decision | nxi-mfd-aux-fpl:56 |
| PROC-017 | C | C | specified | independent | garmin-classic | procedures:206 |
| PROC-018 | C | C | specified | independent | garmin-classic | apr-info:17, apr-info:23, apr-info:33, apr-info:55, apr-info:67, apr-info:80, apr-info:93 |
| PROC-019 | C | C | specified | regression | garmin-classic | dp-star:254, dp-star:277 |
| PROC-NP-001 | B | C | unsupported | none | unsupported | none |

### map

| Id | Profile | Crit | Status | Evidence | Source | Checks |
| --- | --- | --- | --- | --- | --- | --- |
| MAP-001 | B | C | fg1000-port | regression | fg1000 | airways-profile:37, airways-profile:48 |
| MAP-002 | B | C | trainer-observed | regression | trainer | map-range:6, map-range:13, map-range:21 |
| MAP-003 | B | C | trainer-observed | regression | trainer | map-range:25 |
| MAP-004 | N | C | specified | regression | garmin-nxi | nxi-mfd-visual:47 |
| MAP-005 | C | C | specified | independent | garmin-classic | airways-profile:9, airways-profile:17, airways-profile:42 |
| MAP-006 | C | C | specified | independent | garmin-classic | map-setup-groups:11, map-setup-groups:17, map-setup-groups:26, map-setup-groups:34, map-setup-groups:44 |
| MAP-007 | B | C | specified | independent | garmin-classic | map-setup:8, map-setup:13 |
| MAP-008 | B | C | specified | independent | garmin-classic | map-setup:18 |
| MAP-009 | C | S | trainer-observed | regression | trainer | map-range:32 |
| MAP-010 | C | C | approximation | regression | garmin-classic | airways-profile:23 |
| MAP-011 | N | C | approximation | regression | garmin-nxi | nxi-mfd-visual:63, nxi-mfd-visual:92 |
| MAP-012 | B | S | webglass-decision | robustness | faa | longitude:59 |
| MAP-013 | B | C | webglass-decision | consistency | webglass-decision | longitude:11, longitude:27, nxi-mfd-map:54 |
| MAP-014 | C | C | webglass-decision | regression | webglass-decision | diversion:143, diversion:149, duplicate-facility:48, duplicate-facility:62 |
| MAP-015 | C | S | webglass-decision | robustness | webglass-decision | browser:35 |
| MAP-016 | N | C | webglass-decision | consistency | webglass-decision | nxi-mfd-map:17, nxi-mfd-map:25, nxi-mfd-map:33, nxi-draw:48 |
| MAP-017 | N | S | approximation | regression | garmin-nxi | nxi-draw:123, nxi-draw:142 |
| MAP-018 | N | C | disputed | independent | garmin-nxi | nxi-mfd-visual:112 |
| MAP-019 | N | S | webglass-decision | regression | webglass-decision | nxi-mfd-visual:39 |
| MAP-020 | C | S | specified | independent | garmin-classic | nearest-line:16, nearest-line:24 |
| MAP-NP-001 | B | S | unsupported | none | unsupported | none |
| MAP-PAN-001 | B | S | specified | regression | garmin-classic | pan:10, pan:15, pan:22, pan:28, pan:89 |
| MAP-PAN-002 | B | C | specified | regression | garmin-classic | pan:36, pan:50, pan:57, pan:64 |
| MAP-PAN-003 | C | S | specified | regression | garmin-classic | pan:105, pan:112 |
| MAP-PAN-004 | B | S | trainer-observed | regression | trainer | pan:116 |
| MAP-PAN-005 | C | S | specified | independent | garmin-classic | pan:71, pan:78 |
| MAP-NRST-001 | C | C | specified | regression | garmin-classic | mfd-controller:172, aux-pages:9 |
| MAP-NRST-002 | C | C | trainer-observed | regression | trainer | page-menu:82, page-menu:90 |
| MAP-NRST-003 | C | C | fg1000-port | regression | fg1000 | pfd-controller:243 |
| MAP-WPT-001 | C | C | specified | regression | garmin-classic | page-menu:66 |
| MAP-WPT-002 | N | C | specified | regression | garmin-nxi | nxi-mfd-pages:62, nxi-mfd-pages:68, nxi-mfd-pages:72, nxi-mfd-pages:82, nxi-mfd-visual:11 |
| MAP-WPT-003 | N | C | disputed | none | faa | none |
| MAP-WPT-004 | B | C | specified | independent | garmin-nxi | nxi-mfd-visual:139 |

### navdata

| Id | Profile | Crit | Status | Evidence | Source | Checks |
| --- | --- | --- | --- | --- | --- | --- |
| NAVD-001 | B | C | specified | regression | faa | navdata:10 |
| NAVD-002 | B | C | specified | regression | faa | navdata:20, navdata:34, navdata:40, navdata:49 |
| NAVD-003 | B | C | specified | regression | faa | navdata:62, navdata:66, navdata:70, navdata:76 |
| NAVD-004 | B | C | disputed | robustness | faa | navdata:26 |
| NAVD-005 | B | C | specified | independent | faa | navdata:163, dp-star:18, dp-star:30, dp-star:41, navdata:188 |
| NAVD-006 | B | C | specified | independent | faa | navdata:179 |
| NAVD-007 | B | C | specified | regression | owner | navdata:192, navdata:91, navdata:107, navdata:119, navdata:130, dp-star:60, longitude:49, longitude:71 |
| NAVD-008 | B | C | specified | independent | faa | duplicate-facility:12, duplicate-facility:27 |

### input

| Id | Profile | Crit | Status | Evidence | Source | Checks |
| --- | --- | --- | --- | --- | --- | --- |
| IN-001 | B | C | fg1000-port | regression | fg1000 | bezel:14, bezel:23 |
| IN-002 | B | C | trainer-observed | regression | trainer | bezel:65 |
| IN-003 | B | C | specified | regression | garmin-classic | bezel:74 |
| IN-004 | B | C | webglass-decision | regression | webglass-decision | bezel:83, bezel:100 |
| IN-005 | B | C | specified | requirement | owner | bezel:108, bezel:115, bezel-input:147 |
| IN-006 | B | C | specified | robustness | owner | bezel-input:63, bezel-input:74, bezel-input:90, bezel-input:99, bezel-input:130, bezel-input:173, browser:611 |
| IN-007 | B | C | specified | regression | owner | bezel:120 |
| IN-TOUCH-001 | B | C | webglass-decision | requirement | webglass-decision | bezel-touch:44, bezel-touch:58, bezel-touch:67, bezel-touch:77, bezel-touch:135, bezel-touch:101, bezel-touch:112, bezel-touch:122 |
| IN-TOUCH-002 | B | S | webglass-decision | regression | webglass-decision | bezel-touch:88, knob-touch:194 |
| IN-TOUCH-003 | B | C | webglass-decision | regression | webglass-decision | bezel-touch:94, bezel:137, bezel:145 |
| IN-TOUCH-004 | B | C | webglass-decision | requirement | webglass-decision | knob-touch:54, knob-touch:331, knob-touch:209 |
| IN-TOUCH-005 | B | C | webglass-decision | requirement | webglass-decision | knob-touch:80, knob-touch:107, knob-touch:199, knob-touch:156, knob-touch:382 |
| IN-TOUCH-006 | B | C | webglass-decision | requirement | webglass-decision | knob-touch:148 |
| IN-TOUCH-007 | B | C | webglass-decision | requirement | webglass-decision | knob-touch:99, knob-touch:120, knob-touch:128, knob-touch:138, knob-touch:298 |
| IN-TOUCH-008 | B | C | webglass-decision | requirement | webglass-decision | knob-touch:282, knob-touch:235, knob-touch:349, knob-touch:168, knob-touch:255 |
| IN-TOUCH-009 | B | C | webglass-decision | robustness | webglass-decision | knob-touch:176, knob-touch:271, knob-touch:310, knob-touch:321, knob-touch:360, knob-touch:370, knob-touch:395, knob-touch:412, knob-touch:427 |
| IN-KEY-001 | B | C | webglass-decision | requirement | webglass-decision | keyboard:10, keyboard:18, keyboard:32, keyboard:40, keyboard:49 |
| IN-KEY-002 | B | S | unsupported | none | unsupported | none |
| IN-SK-001 | C | C | trainer-observed | regression | trainer | pfd-controller:125, pfd-controller:146 |
| IN-SK-002 | C | C | trainer-observed | regression | trainer | mfd-controller:93, mfd-controller:270 |
| IN-SK-003 | B | C | trainer-observed | requirement | trainer | page-menu:27 |
| IN-SK-004 | N | C | specified | independent | garmin-nxi | nxi-profile:27, nxi-behavior-softkeys:37 |
| IN-SK-005 | N | C | specified | independent | garmin-nxi | nxi-mfd-softkeys:9, nxi-mfd-softkeys:19, browser:695 |
| IN-FMS-001 | C | C | fg1000-port | regression | fg1000 | mfd-controller:65, mfd-controller:207, mfd-controller:224, mfd-controller:239 |
| IN-FMS-002 | C | C | trainer-observed | regression | trainer | mfd-controller:117, mfd-controller:258 |
| IN-FMS-003 | C | C | trainer-observed | regression | trainer | pfd-controller:226 |
| IN-FMS-004 | C | S | specified | robustness | garmin-classic | mfd-controller:239 |
| IN-FMS-005 | N | C | specified | independent | garmin-nxi | nxi-pfd-failures:165, nxi-mfd-visual:104 |
| IN-FMS-006 | B | C | specified | requirement | owner | pfd-controller:268 |
| IN-NP-001 | B | S | unsupported | none | unsupported | none |
| IN-LST-001 | C | S | fg1000-port | none | fg1000 | none |

### labels

| Id | Profile | Crit | Status | Evidence | Source | Checks |
| --- | --- | --- | --- | --- | --- | --- |
| LBL-001 | B | S | trainer-observed | regression | trainer | highlighter:45, highlighter:17, highlighter:27, highlighter:35 |
| LBL-002 | B | S | webglass-decision | regression | webglass-decision | display-ids:31 |
| LBL-003 | C | S | trainer-observed | none | trainer | none |
| LBL-004 | C | S | webglass-decision | none | webglass-decision | none |
| LBL-005 | C | S | webglass-decision | robustness | webglass-decision | browser:87 |
| LBL-006 | N | S | webglass-decision | regression | webglass-decision | nxi-draw:234, nxi-pfd-layers:52 |
| LBL-007 | N | S | webglass-decision | robustness | webglass-decision | nxi-mfd-aux-fpl:41 |

### multi-display

| Id | Profile | Crit | Status | Evidence | Source | Checks |
| --- | --- | --- | --- | --- | --- | --- |
| MD-001 | B | C | webglass-decision | robustness | webglass-decision | stale-rows:36, stale-rows:45, stale-rows:53, stale-rows:63, stale-rows:82, stale-rows:91, stale-rows:99, stale-rows:107, stale-rows:116, stale-rows:125, stale-rows:141, stale-rows:154, stale-rows:163, stale-rows:186, stale-rows:197 |
| MD-002 | C | C | webglass-decision | robustness | webglass-decision | pfd-fpl-cursor:64, pfd-fpl-cursor:90, pfd-fpl-cursor:127, fpl-tool-window:100 |
| MD-003 | B | C | specified | consistency | owner | diversion:22, browser:350, browser:402 |
| MD-004 | B | C | specified | robustness | owner | nxi-behavior-isolation:20, nxi-behavior-isolation:29, nxi-behavior-isolation:41, nxi-behavior-isolation:48 |
| MD-005 | B | C | specified | requirement | owner | display-ids:12, display-ids:26 |
| MD-006 | N | S | specified | robustness | owner | nxi-pfd-layers:33, browser:668, browser:736 |

### api

| Id | Profile | Crit | Status | Evidence | Source | Checks |
| --- | --- | --- | --- | --- | --- | --- |
| API-001 | B | C | specified | requirement | owner | toy-fly:38, toy-fly:93 |
| API-002 | B | C | specified | requirement | owner | navdata:233 |
| API-003 | B | S | specified | requirement | owner | toy-fly:93 |
| API-004 | B | C | specified | none | owner | none |
| API-005 | B | C | specified | none | owner | none |

### vue

| Id | Profile | Crit | Status | Evidence | Source | Checks |
| --- | --- | --- | --- | --- | --- | --- |
| VUE-001 | B | C | specified | regression | owner | toy-fly:86 |
| VUE-002 | B | C | specified | regression | owner | toy-fly:60, toy-fly:102 |
| VUE-003 | B | S | specified | regression | owner | toy-fly:46, toy-fly:107 |
| VUE-004 | B | S | specified | none | owner | none |

## (a) Requirements with no check

42 requirements, 28 critical (each in `gaps` in requirements.json). Unsupported ones have nothing to check until they are ported.

| Id | Crit | Status | Requirement (abridged) |
| --- | --- | --- | --- |
| ATT-001 | C | fg1000-port | The attitude indicator moves the horizon (sky, ground, pitch ladder) with pitch and rotates it with bank against a fixed aircraft symbol; th... |
| ATT-002 | S | trainer-observed | The pitch ladder is drawn inside a circle under the roll scale, wide enough for the 20 degree labels, cut flat at the top of the heading box... |
| ATT-003 | C | specified | Red chevrons point to the horizon from 50 degrees nose up and from 30 degrees nose down. |
| ATT-006 | C | fg1000-port | The marker beacon annunciator shows the `marker` text (O, M, I) and hides with none. |
| TAPE-006 | C | trainer-observed | V-speed bugs (Vglide as GLIDE, Vr, Vx, Vy) appear on the airspeed tape only when turned on; all start off (`vspeedsOn`). |
| HSI-005 | S | specified | The turn rate band has ticks at half-standard and standard rate each side. |
| HSI-006 | S | trainer-observed | The heading box sits 17.2 px higher than FG1000's, on the turn rate band. |
| HSI-011 | S | unsupported | The arc HSI (PFD > HSI FRMT) is not available. |
| HSI-012 | C | unsupported | The GPS course-to-intercept diamond is not drawn. |
| CDI-005 | C | webglass-decision | Glideslope indications are suppressed when the heading needed for the 107 degree limit is unavailable. |
| BRG-006 | S | unsupported | DME HOLD is not available. |
| BRG-007 | C | specified | The NXi DME window shows dashes from a failed receiver. |
| FAIL-011 | C | trainer-observed | GPS failure is the host's: it adds 'Loss of GPS navigation. GPS fail.' to alerts and sets cdiValid false on GPS; FG1000's NO GPS POSITION fl... |
| FAIL-012 | C | unsupported | Transponder, engine data and OAT failure flags are not drawn. |
| EIS-001 | C | fg1000-port | The engine strip (ENGINE page) shows FG1000's gauges from `engine`: RPM, fuel flow, oil, EGT, vacuum, fuel quantity, volts, engine hours. |
| AFCS-LAT-004 | C | specified | Bank is limited to 22 degrees and standard rate, 10 degrees once established on a VOR or localizer. |
| AFCS-VRT-011 | C | specified | Command bars are limited to +20/-15 degrees pitch and 22 degrees bank. |
| AFCS-TOY-001 | C | approximation | The pitch and roll laws are this package's simple proportional ones: the command bars point the right way at sensible rates, not as a certif... |
| AFCS-NP-001 | C | unsupported | Not ported: mistrim alerts (ELE and AIL arrows), the GPS to LOC switch on an ILS keeping GPS active (it reverts to ROL as a manual switch do... |
| RAD-008 | S | unsupported | The audio panel (COM/NAV audio keys, MKR, intercom) is not modeled; only the DISPLAY BACKUP button exists. |
| RAD-009 | C | unsupported | The COM tuning failure that loads 121.500 automatically, and the MFD's red COM/NAV fields, are not modeled. |
| NAV-RCV-002 | C | disputed | Proposed: a NAV receiver receives the nearest VOR on its frequency among those whose standard service volume (AIM TBL 1-1-1 by ALT_CODE, alt... |
| NAV-RCV-003 | C | disputed | Proposed: DME reception is evaluated separately with DME_SSV (DL, DH: radio line of sight below 12,900 ft ATH), so a station can give a cour... |
| NAV-RCV-004 | C | disputed | Proposed: nothing received produces the existing cited behavior: the CDI loses deviation and TO/FROM with the course pointer kept, the beari... |
| XPDR-009 | C | unsupported | Not ported: the trainer's blinking cursor box on the next digit, its reply symbol and XPDR FAIL. |
| TMR-003 | C | trainer-observed | Minimums (BARO) set at TMR/REF or loaded with an approach drive the PFD's minimums display; V-speeds are turned on there or with vspeedsOn. |
| TMR-AUX-007 | C | specified | System Setup's GPS CDI SELECTED (AUTO, 2.0NM, 1.0NM, 0.3NM) is reported as gpsCdi (0 AUTO, 1 2.0 nm, 2 1.0 nm, 3 0.3 nm) through onChange. |
| TMR-AUX-010 | S | unsupported | Not ported: the flight data logger, typed scheduler times, the System Setup settings shown grey, Trip Planning's WPTS mode and ESA, GPS Stat... |
| FPL-015 | C | unsupported | Procedure header rows in the PFD flight plan windows (Classic and NXi), CLR on such a header, and the NXi's selectable Enroute header are no... |
| FPL-NP-001 | C | unsupported | Not ported: stored flight plans and the catalog, airways in the flight plan (load, collapse, expand) and the AIRWAY list, the duplicate wayp... |
| HOLD-010 | C | unsupported | Not ported: a hold's expect further clearance time and entry procedures, and procedure holding legs (CIFP HF, HM, HA), as the navdata has no... |
| PROC-NP-001 | C | unsupported | SID, STAR and approach legs without a fix (heading, altitude and vector legs) are left out. |
| MAP-NP-001 | S | unsupported | Not ported: weather, terrain, XM, TAWS, Stormscope and nearest airspaces pages and their softkeys (dim or No Data), map terrain and Profile ... |
| MAP-WPT-003 | C | disputed | The NXi VOR information page shows the VOR's class (HIGH ALT, LOW ALT, TERMINAL) from NASR. |
| IN-KEY-002 | S | unsupported | Typing the scheduler's messages on the keyboard is not supported. |
| IN-NP-001 | S | unsupported | Not ported: PAGE MENU on pages other than the navigation map, flight plan, DIRECT TO, nearest airports, nearest VOR, airport information, tr... |
| IN-LST-001 | S | fg1000-port | CHKLIST shows the host's checklists on the LST page. |
| LBL-003 | S | trainer-observed | MFD windows are drawn as the trainer draws them: light grey frame with black boxes whose titles step their top edge; PAGE MENU and tool wind... |
| LBL-004 | S | webglass-decision | FG1000's fascia shades its left column darker than its right; here both match the right. |
| API-004 | C | specified | set() takes any subset of PfdState or MfdState; the container must be visible when a display is created; the controller's change(patch, acce... |
| API-005 | C | specified | Custom profiles can set maxWaypoints or omit it for no limit. |
| VUE-004 | S | specified | The demo (index.html) loads dist/ as ES modules over HTTP; ?skin=nxi shows the NXi PFD and MFD; it shares the plan and navigation source acr... |

## (b) Requirements whose only evidence is regression or consistency

137 requirements (114 critical). Their checks pin today's output; none derives the expected value from a source. A further 27 requirements rest on robustness checks only (no crash, no stale state), which say nothing about correctness: TAPE-010, UA-004, AHRS-003, FAIL-003, FAIL-004, FAIL-008, XPDR-007, FPL-003, DTO-006, DTO-007, HOLD-006, HOLD-009, SEQ-004, PROC-006, PROC-016, MAP-012, MAP-015, NAVD-004, IN-006, IN-TOUCH-009, IN-FMS-004, LBL-005, LBL-007, MD-001, MD-002, MD-004, MD-006.

| Id | Crit | Evidence | Status |
| --- | --- | --- | --- |
| ATT-004 | C | regression | specified |
| ATT-005 | C | regression | webglass-decision |
| TAPE-001 | C | regression | trainer-observed |
| TAPE-002 | C | regression | approximation |
| TAPE-003 | C | regression | specified |
| TAPE-004 | C | regression | specified |
| TAPE-005 | C | regression | specified |
| TAPE-007 | C | regression | fg1000-port |
| TAPE-008 | S | regression | specified |
| VSI-001 | C | regression | trainer-observed |
| VSI-002 | C | regression | approximation |
| HSI-003 | C | regression | webglass-decision |
| HSI-008 | C | regression | specified |
| HSI-009 | C | regression | specified |
| HSI-010 | S | regression | specified |
| CDI-001 | C | regression | specified |
| CDI-004 | C | regression | approximation |
| CDI-006 | C | regression | specified |
| CDI-GPS-001 | C | regression | trainer-observed |
| CDI-GPS-002 | C | regression | trainer-observed |
| CDI-GPS-003 | C | regression | trainer-observed |
| CDI-GPS-004 | C | regression | trainer-observed |
| CDI-GPS-005 | C | regression | trainer-observed |
| CDI-GPS-006 | C | regression | trainer-observed |
| CDI-008 | C | regression | specified |
| BRG-001 | C | regression | specified |
| BRG-002 | C | regression | specified |
| BRG-005 | C | regression | trainer-observed |
| UA-002 | C | regression | specified |
| FAIL-001 | C | regression | specified |
| FAIL-006 | C | regression | specified |
| FAIL-007 | C | regression | specified |
| REV-001 | C | regression | specified |
| REV-002 | C | regression | trainer-observed |
| REV-005 | C | regression | specified |
| EIS-006 | S | regression | webglass-decision |
| AFCS-004 | C | regression | trainer-observed |
| AFCS-LAT-006 | C | regression | specified |
| AFCS-LAT-009 | C | regression | specified |
| AFCS-LAT-010 | C | regression | webglass-decision |
| AFCS-VRT-003 | C | regression | disputed |
| AFCS-VRT-006 | C | regression | specified |
| AFCS-FLT-001 | C | regression | trainer-observed |
| AFCS-FLT-002 | C | regression | trainer-observed |
| ANN-AP-005 | C | regression | trainer-observed |
| ANN-AP-006 | C | regression | specified |
| ANN-ALR-001 | C | regression | approximation |
| ANN-ALR-002 | C | regression | specified |
| ANN-TMR-001 | C | regression | trainer-observed |
| AFCS-TOY-002 | S | regression | approximation |
| RAD-002 | C | regression | specified |
| RAD-003 | S | regression | specified |
| RAD-004 | C | regression | trainer-observed |
| RAD-007 | C | regression | approximation |
| XPDR-001 | C | regression | trainer-observed |
| XPDR-003 | C | regression | trainer-observed |
| XPDR-004 | C | regression | trainer-observed |
| XPDR-008 | C | regression | specified |
| TMR-001 | C | regression | trainer-observed |
| TMR-AUX-002 | S | regression | approximation |
| TMR-AUX-003 | S | regression | specified |
| TMR-AUX-006 | C | regression | trainer-observed |
| TMR-AUX-008 | S | regression | approximation |
| TMR-AUX-009 | S | regression | specified |
| FPL-001 | C | regression | specified |
| FPL-002 | C | regression | specified |
| FPL-009 | C | regression | webglass-decision |
| FPL-016 | C | regression | specified |
| FPL-017 | C | regression | trainer-observed |
| FPL-TOOL-003 | C | regression | trainer-observed |
| FPL-TOOL-004 | C | regression | specified |
| FPL-NXI-001 | C | regression | specified |
| FPL-USR-003 | C | regression | approximation |
| FPL-USR-004 | C | regression | webglass-decision |
| FPL-USR-005 | S | regression | approximation |
| FPL-USR-006 | S | regression | approximation |
| DTO-001 | C | regression | specified |
| DTO-002 | C | regression | webglass-decision |
| DTO-004 | C | regression | specified |
| DTO-008 | C | regression | specified |
| DTO-009 | C | regression | webglass-decision |
| HOLD-001 | C | regression | specified |
| HOLD-003 | C | regression | trainer-observed |
| HOLD-007 | C | regression | specified |
| PROC-001 | C | regression | specified |
| PROC-002 | C | regression | trainer-observed |
| PROC-004 | C | regression | specified |
| PROC-007 | C | regression | trainer-observed |
| PROC-008 | C | regression | trainer-observed |
| PROC-009 | C | regression | trainer-observed |
| PROC-011 | C | regression | specified |
| PROC-013 | S | regression | approximation |
| PROC-019 | C | regression | specified |
| MAP-001 | C | regression | fg1000-port |
| MAP-002 | C | regression | trainer-observed |
| MAP-003 | C | regression | trainer-observed |
| MAP-004 | C | regression | specified |
| MAP-009 | S | regression | trainer-observed |
| MAP-010 | C | regression | approximation |
| MAP-011 | C | regression | approximation |
| MAP-013 | C | consistency | webglass-decision |
| MAP-014 | C | regression | webglass-decision |
| MAP-016 | C | consistency | webglass-decision |
| MAP-017 | S | regression | approximation |
| MAP-019 | S | regression | webglass-decision |
| MAP-PAN-001 | S | regression | specified |
| MAP-PAN-002 | C | regression | specified |
| MAP-PAN-003 | S | regression | specified |
| MAP-PAN-004 | S | regression | trainer-observed |
| MAP-NRST-001 | C | regression | specified |
| MAP-NRST-002 | C | regression | trainer-observed |
| MAP-NRST-003 | C | regression | fg1000-port |
| MAP-WPT-001 | C | regression | specified |
| MAP-WPT-002 | C | regression | specified |
| NAVD-001 | C | regression | specified |
| NAVD-002 | C | regression | specified |
| NAVD-003 | C | regression | specified |
| NAVD-007 | C | regression | specified |
| IN-001 | C | regression | fg1000-port |
| IN-002 | C | regression | trainer-observed |
| IN-003 | C | regression | specified |
| IN-004 | C | regression | webglass-decision |
| IN-007 | C | regression | specified |
| IN-TOUCH-002 | S | regression | webglass-decision |
| IN-TOUCH-003 | C | regression | webglass-decision |
| IN-SK-001 | C | regression | trainer-observed |
| IN-SK-002 | C | regression | trainer-observed |
| IN-FMS-001 | C | regression | fg1000-port |
| IN-FMS-002 | C | regression | trainer-observed |
| IN-FMS-003 | C | regression | trainer-observed |
| LBL-001 | S | regression | trainer-observed |
| LBL-002 | S | regression | webglass-decision |
| LBL-006 | S | regression | webglass-decision |
| MD-003 | C | consistency | specified |
| VUE-001 | C | regression | specified |
| VUE-002 | C | regression | specified |
| VUE-003 | S | regression | specified |

## (c) Tests that map to no requirement

None: all 683 product tests (test/*.test.mjs and test/browser/verify.mjs) are checks of at least one requirement. The 38 tests under verification/checks check the verification tooling itself (runner, integrity, workflows, this registry) and are outside the product requirements by design.

Mapping a test to a requirement does not upgrade its class: a regression pin on a cited behavior is still regression evidence for it.

## (d) Source conflicts and unresolved specification questions

### Conflicts between sources

1. **MAP-018, NXi Map Opt.** README's NXi MFD paragraph says Map Opt follows Table 1-5 of 190-02257-00 (Traffic, Up, Inset, Terrain, AWY, NXRD, DL LTNG, METAR, Legend; Up steps orientation and reports it). The code and `nxi-mfd-visual` follow Table 1-4 of the Cessna Nav III NXi guide 190-02177-00 (Traffic, Inset, TER, AWY, STRMSCP, NEXRAD, XM LTNG, METAR, Legend; orientation on MAP SETUP), since commit 8948fb0. README is stale or the two guides disagree.
2. **README against itself on the NXi skin.** "Not yet: ... reversionary mode's engine strip, the flight plan's wide view and section headers" and "the ADF and DME tuning fields beyond the DME source" contradict the paragraphs above it, which describe the NXi reversionary engine strip (REV-003), the Wide view and procedure headers (FPL-NXI-001) and the ADF window (RAD-007), all with tests.
3. **AFCS-PFT-001, PFT duration.** docs/parity.md: "pft, default 5 s, assumed". README and the code: PFT_S 10 s, the lower end of the LMM's 10 to 15 s (p.4-45). parity.md is stale.
4. **AFCS-FLT-002, trim faults.** docs/parity.md says PTRM is not ported; README and `afcs` 633 have PTRM, RTRM and YTRM. Mistrim arrows remain not ported.
5. **FPL-004, FPL-005, FPL-TOOL-005, HOLD-002, PFD flight plan.** docs/parity.md says the PFD has no cursor editing, so no ATK offset or Hold At Waypoint there, and "Hold At Wpt (MFD only)"; README and the tests have the Classic PFD cursor, waypoint entry, ATK offset and Hold At Waypoint on either Classic display.
6. **XPDR-005 and XPDR-004, transponder timeouts.** The 45 s menu timeout is cited to Nav III p.123 but equals FG1000's `transponderEditResetTimer`; the 10 s entry timeout is the trainer's against FG1000's 45 s. A value that matches the port is not independent until the page is read.
7. **NAV-RCV-001 against NAV-RCV-002, VOR reception.** README documents "nearest VOR on the frequency" at any range; AIM 1-1-8 service volumes say a station outside its SSV is not protected. The current behavior is labelled an approximation; the SSV model is proposed, not implemented.
8. **NAVD-004 and MAP-WPT-003, VOR class.** `buildNasr` reads `ALT_CODE[1]`, so one-letter codes (H, L, T) lose their class, which the NXi VOR page shows. The NASR fixture has only VH and blank codes, so `navdata` 26 passes. A fix exists on branch fix/nasr-vor-class, not on this baseline.
9. **FPL-014, NXi procedure headers.** The NXi test cites the classic guide (PDF 231, "applied to NXi"); README cites NXi pp.220, 244, 246, 251. The test is not NXi evidence.
10. **HSI-013, SVT.** `nxi-profile` cites "Nav III p.373"; README places p.373 in the NXi guide 190-02177-00. Three NXi part numbers are cited across the repo (190-02177-00, 190-02257-00, 190-03296-00, the last not public); which governs a given NXi behavior is not stated per requirement.
11. **FAIL-010 and FAIL-009, NXi failures.** The NXi heading-failure presentation is inferred from the classic unit's IFH figures because the NXi guide only says heading is flagged (p.31); the NXi CDI failure test cites the IFH figures, not NXi p.60.
12. **VSI-002.** The classic VSI readout's 50 fpm rounding is taken from the NXi; the trainer could not be climbed to check.
13. **IN-SK-003.** The inset's DCLTR works although the trainer dims it: a deliberate departure, recorded so it is not mistaken for parity.
14. **AFCS-VRT-003 and CDI-GPS-001.** The VS reference range (-2000 to +1500 fpm) and the oceanic GPS CDI full scale (4.0 nm) are pinned by regression tests only; W0 flags both for a guide check.

### Unresolved specification questions

Most consequential first.

1. NAV-RCV-002: strict SSV, or SSV plus radio line of sight up to the class's largest radius (owner decision 1 in VOR-RECEPTION.md).
2. NAV-RCV-002: a VOR with a blank `ALT_CODE` (13 rows): Terminal, or unlimited (owner decision 2).
3. NAV-RCV-002 and NAV-RCV-003: reception below 1,000 ft above the transmitter (AIM figures 1-1-2 and 1-1-3 not transcribed) and the DME radio line of sight formula (the AIM gives none).
4. AFCS-LAT-008 and AFCS-VRT-008: which individual sensor faults disconnect the autopilot or revert which axis; README calls the current dependencies the simulator's control laws.
5. AFCS-VRT-003: the VS reference limits against the Nav III AFCS section.
6. CDI-GPS-001: the oceanic full scale and whether the trainer-observed phase values match the guide.
7. CDI-005: partial-panel ILS behavior with heading failed (README: unverified).
8. PROC-006 and PROC-012: the trainer's fallback when replacing an active approach, and what LOAD activates for arrivals and departures, where the guide names no fallback.
9. MAP-018: which NXi guide's Map Opt table governs, and whether Up belongs there.
10. XPDR-005: whether the 45 s transponder menu timeout is on Nav III p.123 or inherited from FG1000.
11. FPL-010: the trainer's button labels for the flight plan confirmations (YES and NO are ours).
12. HOLD-005, HOLD-006 and SEQ-003: SUSP after an off-route present-position hold, a hold inside a hold, and SUSP at a hold last in the plan (all GCW conventions).
13. AHRS-002: the ADC's start-up time (5 s assumed; the manuals give only the AHRS time).
14. TAPE-002: the 20 kt IAS floor and the dashes below it.
15. ANN-ALR-001: the ADVISORY flash rate (1 Hz assumed).
16. EIS-002 and EIS-003: the LEAN bar scales and the 10 F peak detection drop.
17. AFCS-LAT-006: the source of the 105 degree localizer capture limit.
18. FPL-007: whether a hold counts in its fix's slot toward the 99-waypoint limit.
19. PROC-013: the departure and arrival loading pages' softkey slots.
20. FAIL-011: how the PFD should present GPS loss beyond the host's alert and `cdiValid: false`.
