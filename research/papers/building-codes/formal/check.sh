#!/bin/sh
# Regenerate the lineage data, build the Lean proofs in lean/ (the archive's, else the repository's) and scan
# their axioms, and run the SMT, interval and reliability checks.
set -e
cd "$(dirname "$0")"
lean=../../lean
[ -f "$lean/lakefile.toml" ] || lean=../../../../lean
python3 -I gen_lineage.py
git diff --exit-code -- "$lean/BuildingCodes/Lineage.lean"
(cd "$lean" && lake build BuildingCodes && ./scripts/check-axioms.sh)
python3 -I claims.py
python3 -I axioms.py
git diff --exit-code -- certificates/axioms.json
python3 -I crosscode.py
python3 -I docs.py
