#!/bin/sh
# Reproduce research/layered-vor (Windows, Git Bash, Python 3.11, Node >= 20). Research only.
# Needs: research/propagation (PR #71) data and results; the NTIA P.528 DLL #71 built (scripts/build_refs.bat there),
# copied to .cache/build/p528.dll; NASR CSVs (cycle 2026-11-26) in .cache/nasr; the NASR zip in .cache/dl/nasr/nasr.zip;
# NOAA WMM2025.COF in .cache/dl/wmm; #71's per-point features (.cache/features.json from its compute_features.py)
# and its p528.i16 table copied to .cache/p528_pr71.i16.
set -e
cd "$(dirname "$0")"
[ -d .cache/venv ] || { python -m venv .cache/venv && .cache/venv/Scripts/python -m pip install -q numpy==2.4.6; }
PY=../.cache/venv/Scripts/python
cd scripts
$PY -I lut_ref.py 8            # fresh reference values, seed 20261216
$PY -I lut_ref.py 8 fresh      # second, independent test set, seed 20261217 (for the post-hoc candidate)
$PY -I lut_qualify.py          # task A
node lut.mjs                   # task A: JS port, out-of-range suite, NaN check, speed
$PY -I wmm.py ../.cache/dl/wmm/WMM2025.COF ../.cache/dl/wmm/WMM2025_TestValues.txt
$PY -I interp.py               # task C
$PY -I l4.py                   # L4 self-test
$PY -I layered.py              # task B
