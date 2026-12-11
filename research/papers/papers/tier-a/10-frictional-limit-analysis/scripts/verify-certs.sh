#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../../../../../../lean" && pwd)"
PAPER_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$PAPER_DIR"

CERTCHECK="$ROOT/.lake/build/bin/certcheck"
if [[ ! -x "$CERTCHECK" ]]; then
  echo "ERROR: $CERTCHECK not found. Run 'lake build' first."
  exit 1
fi

echo "=== 1. Positive verification of all exported exact-rational certificates ==="
shopt -s nullglob
CERTS=(certificates/*.json)
if [[ ${#CERTS[@]} -eq 0 ]]; then
  echo "ERROR: No certificates found in certificates/*.json"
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
echo "PASS: Verified $PASS / ${#CERTS[@]} exact-rational certificates from raw geometry."

echo ""
echo "=== 2. Negative tampering tests (all must be REJECTED with exit code 1) ==="
TMPDIR="$(mktemp -d)"
trap 'rm -rf "$TMPDIR"' EXIT

python3 - "$TMPDIR" <<'PY'
import json, sys
from pathlib import Path
from fractions import Fraction

tmp = Path(sys.argv[1])
with open("certificates/pier_mu_0.80.json") as fh:
    base_tree = json.load(fh)
with open("certificates/pier_mu_0.60.json") as fh:
    base_leaf = json.load(fh)

# Test 1: Shift bound upward by +1/1000 on left leaf of pier_mu_0.80
t1 = json.loads(json.dumps(base_tree))
leaf_l = t1["tree"]["left"]
b = Fraction(int(leaf_l["bound"]["n"]), int(leaf_l["bound"]["d"])) + Fraction(1, 1000)
leaf_l["bound"] = {"n": str(b.numerator), "d": str(b.denominator)}
(tmp / "tamper_bound_shift.json").write_text(json.dumps(t1))

# Test 2: Negate an off-diagonal multiplier in multC on pier_mu_0.60
t2 = json.loads(json.dumps(base_leaf))
for entry in t2["tree"]["multC"]:
    p, q, r = entry
    if p != q and int(r["n"]) > 0:
        entry[2] = {"n": str(-int(r["n"])), "d": r["d"]}
        break
(tmp / "tamper_neg_multc.json").write_text(json.dumps(t2))

# Test 3: Drop one equilibrium multiplier from multEq on pier_mu_0.60
t3 = json.loads(json.dumps(base_leaf))
t3["tree"]["multEq"] = t3["tree"]["multEq"][1:]
(tmp / "tamper_drop_eq.json").write_text(json.dumps(t3))

# Test 4: Tamper raw geometry (change block 0 weight f0y from -3 to -2)
t4 = json.loads(json.dumps(base_leaf))
t4["geometry"]["blocks"][0]["f0y"] = {"n": "-2", "d": "1"}
(tmp / "tamper_raw_geom.json").write_text(json.dumps(t4))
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
echo "PASS: All 4 tampered certificates were rejected."
