# Track B research

Research for WebGlass's future avionics simulation (navigation environment, GPS and WAAS, VOR, DME, ILS, failures). **Research only:** nothing here is production code, an approved design, or a commitment to implement. Each deliverable separates what was verified in source from what was inferred, and pins every source to a commit.

| Deliverable | Status |
|---|---|
| [A. Existing implementation audit](A-implementation-audit.md): FlightGear, Working Title, RTKLIB, GNSS-SDR, NTIA ITM | First pass done (2026-12-15) |
| [B. Terrestrial navigation: available evidence](B-terrestrial-evidence.md): NASR remarks, MRAs, airway altitudes, AC 00-31A, ITU-R P.528, terrain | First pass done (2026-12-15) |
| C. GPS and WAAS | Not started |
| D. ILS and DME | Not started |
| E. Aircraft systems and failures | Not started |
| F. Performance and distribution | Not started |

Licensing decisions recorded here are proposals for the owner, not approvals.

## Prototypes and proposals

- [VOR propagation model comparison](../../research/propagation/REPORT.md): six models on held-out FAA operational evidence. Research only, isolated from `src/`, not for production.
- [Proposed FAA information request](FAA-INFORMATION-REQUEST.md): a draft for the owner. Not submitted, no fees.
