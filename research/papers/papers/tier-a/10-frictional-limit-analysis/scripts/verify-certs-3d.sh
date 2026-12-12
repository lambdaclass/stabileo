#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../../../../../../lean" && pwd)"
PAPER_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$PAPER_DIR"

CERTCHECK3D="$ROOT/.lake/build/bin/certcheck3d"
if [[ ! -x "$CERTCHECK3D" ]]; then
  echo "ERROR: $CERTCHECK3D not found. Run 'lake build certcheck3d' first."
  exit 1
fi

echo "=== 1. Positive verification of canonical 3D exact-rational certificates ==="
VALID_CERTS=(
  certificates_3d/block3d_slide_tilt.json
  certificates_3d/block3d_torsion_4pad.json
  certificates_3d/pier3d_2block_corner.json
)

PASS=0
for f in "${VALID_CERTS[@]}"; do
  if [[ ! -f "$f" ]]; then
    echo "ERROR: Missing expected 3D certificate: $f"
    exit 1
  fi
  OUT="$("$CERTCHECK3D" "$f")"
  if [[ "$OUT" != VERIFIED_3D* ]]; then
    echo "FAIL on $f: $OUT"
    exit 1
  fi
  echo "  $OUT"
  PASS=$((PASS + 1))
done
echo "PASS: Verified $PASS / ${#VALID_CERTS[@]} canonical 3D exact-rational certificates from raw 3D geometry."

echo ""
echo "=== 2. Negative tampering tests (all must be REJECTED_3D with exit code 1) ==="
TAMPER_CERTS=(
  certificates_3d/tamper_bound_shift_3d.json
  certificates_3d/tamper_neg_multc_3d.json
)

for tf in "${TAMPER_CERTS[@]}"; do
  if [[ ! -f "$tf" ]]; then
    echo "ERROR: Missing expected tampered 3D certificate: $tf"
    exit 1
  fi
  set +e
  OUT="$("$CERTCHECK3D" "$tf" 2>&1)"
  RC=$?
  set -e
  if [[ $RC -ne 1 ]] || [[ "$OUT" != REJECTED_3D* ]]; then
    echo "FAIL: tampered 3D cert $(basename "$tf") was NOT rejected with exit 1 (rc=$RC, out=$OUT)"
    exit 1
  fi
  echo "  [OK] $(basename "$tf") -> $OUT (exit $RC)"
done
echo "PASS: All ${#TAMPER_CERTS[@]} tampered 3D certificates were rejected with exit code 1."
