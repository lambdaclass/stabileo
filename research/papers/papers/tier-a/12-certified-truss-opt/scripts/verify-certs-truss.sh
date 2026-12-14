#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../../../../../../lean" && pwd)"
PAPER_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$PAPER_DIR"

CERTCHECK="$ROOT/.lake/build/bin/certchecktruss"
if [[ ! -x "$CERTCHECK" ]]; then
  echo "ERROR: $CERTCHECK not found. Run 'lake build CertifiedTrussOpt certchecktruss' first."
  exit 1
fi

echo "=== 1. Positive verification of all exported exact-rational truss certificates ==="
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
echo "PASS: Verified $PASS / ${#CERTS[@]} exact-rational truss certificates directly from raw coordinates."

echo ""
echo "=== 2. Negative tampering tests (all must be REJECTED with exit code 1) ==="
TMPDIR="$(mktemp -d)"
trap 'rm -rf "$TMPDIR"' EXIT

python3 - "$TMPDIR" <<'PY'
import json, sys
from pathlib import Path
from fractions import Fraction

tmp = Path(sys.argv[1])
with open("certificates/truss_10bar_cantilever_buckling.json") as fh:
    base_buck = json.load(fh)
with open("certificates/kirsch_3bar_singular_345.json") as fh:
    base_kirsch = json.load(fh)

# Helper to collect all leaves in a truss tree
def all_leaves(node):
    if node["kind"] == "leaf":
        return [node]
    if node["kind"] == "splitVol":
        return all_leaves(node["left"]) + all_leaves(node["right"])
    return all_leaves(node["zeroBranch"]) + all_leaves(node["posBranch"])

# Test 1: Shift certified lower bound upward by +1/2 on all leaves (exceeding global optimum!)
t1 = json.loads(json.dumps(base_buck))
for lf in all_leaves(t1["tree"]):
    b = Fraction(int(lf["bound"]["n"]), int(lf["bound"]["d"])) + Fraction(1, 2)
    lf["bound"] = {"n": str(b.numerator), "d": str(b.denominator)}
(tmp / "tamper_1_bound_shift.json").write_text(json.dumps(t1))

# Test 2: Tamper a dual multiplier sign (negate a positive beta/tau/gamma/alphaLo entry)
t2 = json.loads(json.dumps(base_buck))
lf2 = all_leaves(t2["tree"])[0]
tampered = False
for field in ("beta", "tau", "gamma", "alphaLo"):
    for i, r in enumerate(lf2[field]):
        if int(r["n"]) > 0:
            lf2[field][i] = {"n": str(-int(r["n"])), "d": r["d"]}
            tampered = True
            break
    if tampered:
        break
assert tampered
(tmp / "tamper_2_neg_multiplier.json").write_text(json.dumps(t2))

# Test 3: Tamper raw truss geometry (inflate certified lenLo above true Euclidean length!)
t3 = json.loads(json.dumps(base_buck))
t3["truss"]["bars"][0]["lenLo"] = {"n": "999", "d": "1"}
(tmp / "tamper_3_invalid_lenlo.json").write_text(json.dumps(t3))

# Test 4: Tamper Kirsch singular certificate (claim wGlob > exact whisker optimum 50!)
t4 = json.loads(json.dumps(base_kirsch))
t4["cert"]["wGlob"] = {"n": "51", "d": "1"}
(tmp / "tamper_4_kirsch_bound.json").write_text(json.dumps(t4))

# Test 5: Tamper raw external load (reduce load fy at tip from -8 to -4 while keeping certificate!)
t5 = json.loads(json.dumps(base_buck))
for nd in t5["truss"]["nodes"]:
    if int(nd["fy"]["n"]) < 0:
        nd["fy"] = {"n": "-4", "d": "1"}
(tmp / "tamper_5_raw_load.json").write_text(json.dumps(t5))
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
echo "PASS: All 5 tampered certificates were rejected."
