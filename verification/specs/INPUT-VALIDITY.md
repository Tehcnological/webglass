# Input validity policy

What the displays do with a host value that is missing, not a number, infinite or out of range. Invalid data must never become a plausible but wrong indication, must never break the drawing (SVG attributes such as `NaN`), and must not stop unaffected indications.

## Rules

1. **Invalid is not zero.** A non-finite number (`NaN`, `Infinity`, `-Infinity`) or `null` for a value the host marks optional is invalid. It is never replaced by 0 or by a default that could be read as data.
2. **Invalid shows as invalid.** A readout of an invalid value is dashed in the field's own format (`___kts`, `--:--`, `_ __°__.__'`), or the instrument shows its failure indication where the guides give one (the `failed` flags: red X, as Nav III Figure 1-13).
3. **Geometry needs valid inputs.** Anything placed from an invalid value is not drawn: without a valid aircraft position, a map draws no symbols (they would be placed relative to an unknown point); without a valid heading, the rose is not turned (the `failed.heading` behavior).
4. **Only the affected indications change.** A non-finite ground speed dashes GS, ETE and ETA; it does not blank the position, the radios or the engine strip.
5. **Recovery is immediate.** The next valid value is shown at once; nothing is held from before the invalid period (the semantic oracles check "recovered with new values").
6. **Out of range is clamped only where the instrument itself clamps** (a tape's end, the VSI's ±2000 fpm stop, a CDI's full scale); elsewhere the value is shown as given.

## Where it applies (implemented)

| Value | Effect when invalid |
| --- | --- |
| `lat`, `lon` | Positions dashed (GPS Status, NRST and WPT information); maps draw no symbols; nearest lists empty (nothing can be measured from an unknown point) |
| `groundspeed` | GS dashed (data bar, GPS Status) |
| `alt` | GPS Status altitude dashed; on the PFD the altitude tape blanks as for `failed.altitude` (already, NXi guide pp.48-51) |
| `track` | TRK and TKE dashed |
| `dtk`, `ete` | DTK, TKE, ETE and ETA dashed (`null` already did; a non-finite number now does too) |
| `ias`, `vsi` | PFD instruments blank as for their failure (already) |

## Not covered yet

Stale data (a value that stops updating) needs a timestamp or a freshness signal from the host, which the state does not carry; the dependency-aware failure simulation (Track B) is where staleness and failure causes belong. Partial updates already merge into the last valid state; an invalid partial update follows the rules above for the fields it carries.

Evidence: the semantic contract SEM-AUX-INVALID (`?invalid` cases) runs these inputs on both MFDs and requires dashes and no browser errors; findings SEM-AUX-F22 and SEM-AUX-F23 are resolved by this policy.
