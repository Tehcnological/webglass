# Track B research

Research for WebGlass's future avionics simulation (navigation environment, GPS and WAAS, VOR, DME, ILS, failures). **Research only:** nothing here is production code, an approved design, or a commitment to implement. Each deliverable separates what was verified in source from what was inferred, and pins every source to a commit.

| Deliverable | Status |
|---|---|
| [A. Existing implementation audit](A-implementation-audit.md): FlightGear, Working Title, RTKLIB, GNSS-SDR, NTIA ITM | First pass done (2026-12-15) |
| [B. Terrestrial navigation: available evidence](B-terrestrial-evidence.md): NASR remarks, MRAs, airway altitudes, AC 00-31A, ITU-R P.528, terrain | First pass done (2026-12-15) |
| [C. GPS and WAAS](C-gps-waas.md): data sources and access, almanac validity, IS-GPS-200N algorithms, RAIM/FDE and protection levels, WAAS service levels, Garmin pages, runtime cost | First pass done (2026-12-15) |
| [D. ILS and DME](D-ils-dme.md): NASR and CIFP ILS data, AIM and FAA orders, Garmin pages, localizer, glideslope, DME and marker models (sourced versus approximate) | First pass done (2026-12-15) |
| [E. Aircraft systems and failures](E-systems-and-failures.md): G1000 LRU and data-link architecture, C172S bus structure and order of loss, failure catalogue against Garmin, POH, IFH and AIM indications, WebGlass gaps, proposed failure model and scenario API | First pass done (2026-12-15) |
| [F. Performance and distribution](F-performance-and-distribution.md): bench method and a new 4x throttle run, Track B model costs and budget, NASR/CIFP/P.528/almanac/terrain footprint, lazy loading, workers, compression, storage, AIRAC, zero-dependency and license compatibility, Working Title avoidance, low-end hardware | First pass done (2026-12-15) |

Licensing decisions recorded here are proposals for the owner, not approvals.
