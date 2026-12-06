#!/bin/sh
# Regenerate the lineage data, build the Lean proofs, print their axioms, and run the SMT, interval and
# reliability checks.
set -e
cd "$(dirname "$0")"
python3 -I gen_lineage.py
git diff --exit-code -- lean/BuildingCodes/Lineage.lean
(cd lean && lake build && lake env lean Axioms.lean)
python3 -I claims.py
python3 -I axioms.py
git diff --exit-code -- certificates/axioms.json
python3 -I crosscode.py
