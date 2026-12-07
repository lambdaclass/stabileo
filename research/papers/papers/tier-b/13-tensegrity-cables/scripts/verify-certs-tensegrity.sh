#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../../../../../../lean" && pwd)"
PAPER_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$PAPER_DIR"

CERTCHECK="$ROOT/.lake/build/bin/certchecktensegrity"
if [[ ! -x "$CERTCHECK" ]]; then
  echo "ERROR: $CERTCHECK not found. Run 'lake build TensegrityCables certchecktensegrity' first."
  exit 1
fi

echo "=== 1. Positive verification of all 8 exported exact-rational tensegrity certificates ==="
shopt -s nullglob
CERTS=(certificates/*.json)
if [[ ${#CERTS[@]} -lt 8 ]]; then
  echo "ERROR: Expected at least 8 certificates in certificates/*.json, found ${#CERTS[@]}"
  exit 1
fi

PASS=0
for f in "${CERTS[@]}"; do
  OUT="$("$CERTCHECK" "$f")"
  if [[ "$OUT" != VERIFIED* ]]; then
    echo "FAIL on $f: $OUT"
    exit 1
  fi
  echo "  $OUT"
  PASS=$((PASS + 1))
done
echo "PASS: Verified $PASS / ${#CERTS[@]} exact-rational tensegrity certificates directly from raw coordinates."

echo ""
echo "=== 2. Negative tampering tests (all 4 must be REJECTED with exit code 1) ==="
TMPDIR="$(mktemp -d)"
trap 'rm -rf "$TMPDIR"' EXIT

python3 - "$TMPDIR" <<'PY'
import json, sys
from pathlib import Path
from fractions import Fraction

tmp = Path(sys.argv[1])
with open("certificates/tensegrity_3d_expanded_octahedron.json") as fh:
    base_oct = json.load(fh)
with open("certificates/tensegrity_3d_4prism.json") as fh:
    base_4p = json.load(fh)

# Tamper 1: Broken self-stress equilibrium (perturb node 0 x-coordinate by +1/100)
t1 = json.loads(json.dumps(base_oct))
q = Fraction(int(t1["tensegrity"]["nodes"][0][0]["n"]), int(t1["tensegrity"]["nodes"][0][0]["d"])) + Fraction(1, 100)
t1["tensegrity"]["nodes"][0][0] = {"n": str(q.numerator), "d": str(q.denominator)}
(tmp / "tamper_1_broken_equilibrium.json").write_text(json.dumps(t1))

# Tamper 2: Negative LDL^T pivot d_0 < 0 (destroys PSD certificate!)
t2 = json.loads(json.dumps(base_4p))
p0 = Fraction(int(t2["cert"]["pivots"][0]["n"]), int(t2["cert"]["pivots"][0]["d"]))
t2["cert"]["pivots"][0] = {"n": str(-abs(p0.numerator)), "d": str(p0.denominator)}
(tmp / "tamper_2_negative_pivot.json").write_text(json.dumps(t2))

# Tamper 3: Wrong cable sign (flip cable omega <= 0 while keeping isCable=true!)
t3 = json.loads(json.dumps(base_4p))
for mb in t3["tensegrity"]["members"]:
    if mb["isCable"]:
        mb["omega"] = {"n": "-1", "d": "1"}
        break
(tmp / "tamper_3_wrong_cable_sign.json").write_text(json.dumps(t3))

# Tamper 4: Rank-deficient witness (drop last pivot & factor row, lowering rank from n-d-1 to n-d-2!)
t4 = json.loads(json.dumps(base_oct))
t4["cert"]["rank"] = t4["cert"]["rank"] - 1
t4["cert"]["pivots"] = t4["cert"]["pivots"][:-1]
t4["cert"]["factors"] = t4["cert"]["factors"][:-1]
t4["cert"]["W"] = [row[:-1] for row in t4["cert"]["W"]]
(tmp / "tamper_4_rank_deficient.json").write_text(json.dumps(t4))
PY

for tf in "$TMPDIR"/tamper_*.json; do
  set +e
  OUT="$("$CERTCHECK" "$tf" 2>&1)"
  RC=$?
  set -e
  if [[ $RC -eq 0 ]] || [[ "$OUT" != REJECTED* ]]; then
    echo "FAIL: tampered cert $(basename "$tf") was NOT rejected (rc=$RC, out=$OUT)"
    exit 1
  fi
  echo "  [OK] $(basename "$tf") -> $OUT (exit $RC)"
done
echo "PASS: All 4 / 4 tampered certificates were rejected."
