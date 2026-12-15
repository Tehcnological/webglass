#!/bin/sh
# Reproduce everything in research/propagation. Windows (Git Bash) with MSVC, Python 3.11, Node >= 20.
# NASR_ZIP: FAA NASR 28-day CSV subscription zip, cycle 2026-11-26 (sha256 a5333274...daaa5e).
# ITU_DIR:  directory holding the unzipped R-REC-P.528-5-202109-I!!ZIP-E.zip ("Data Tables"), for validation only.
# ITU_ZIP:  that zip itself (hash recorded only).
set -e
cd "$(dirname "$0")"
: "${NASR_ZIP:?set NASR_ZIP}" "${ITU_DIR:?set ITU_DIR}" "${ITU_ZIP:?set ITU_ZIP}"
sh scripts/fetch_refs.sh
cmd //c "scripts\\build_refs.bat"
[ -d .cache/venv ] || { python -m venv .cache/venv && .cache/venv/Scripts/python -m pip install -q -r scripts/requirements.txt; }
PY=.cache/venv/Scripts/python
mkdir -p .cache/nasr .cache/fg
$PY -I -c "import sys,zipfile;z=zipfile.ZipFile(sys.argv[1]);[open('.cache/nasr/'+n,'wb').write(z.read(n)) for n in ('NAV_BASE.csv','NAV_RMK.csv','AWY_SEG_ALT.csv','AWY_BASE.csv','FIX_BASE.csv','FIX_NAV.csv')]" "$NASR_ZIP"
for t in term low high; do
  [ -f .cache/fg/range.$t ] || curl -s -o .cache/fg/range.$t "https://gitlab.com/flightgear/fgdata/-/raw/6871bfbaf045cccea15e0b2957461b4141c0c25e/Navaids/range.$t"
done
cd scripts
../$PY validate_refs.py --itu "$ITU_DIR"
../$PY select_sample.py
../$PY terrain.py
../$PY build_evidence.py
../$PY compute_features.py
../$PY dc.py
../$PY tables.py
node bench.mjs
../$PY evaluate.py
../$PY identify.py
../$PY table.py --md > ../results/comparison_tables.md
../$PY provenance.py --nasr-zip "$NASR_ZIP" --itu-zip "$ITU_ZIP"
