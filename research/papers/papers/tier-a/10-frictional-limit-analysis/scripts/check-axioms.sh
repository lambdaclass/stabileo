#!/usr/bin/env bash
set -euo pipefail

export PATH="$HOME/.elan/bin:$PATH"
ROOT="$(cd "$(dirname "$0")/../../../../../../lean" && pwd)"
cd "$ROOT"

echo "=== 1. Static source audit (zero sorry / admit / custom axiom / extern / implemented_by) ==="
python3 - <<'PY'
import re, sys
from pathlib import Path

bad = []
for p in sorted(Path("FrictionalDuality").glob("*.lean")):
    text = p.read_text()
    # Strip block comments /- ... -/ and line comments -- ...
    text = re.sub(r"/-.*?-/", " ", text, flags=re.S)
    for lineno, line in enumerate(text.splitlines(), 1):
        code = re.sub(r"--.*$", "", line)
        if re.search(r"\b(sorry|admit)\b|^\s*axiom\b|@\[extern|@\[implemented_by", code):
            bad.append(f"{p}:{lineno}: {code.strip()}")
if bad:
    for b in bad:
        print("FAIL:", b)
    sys.exit(1)
print("PASS: FrictionalDuality/ contains zero sorry, admit, custom axioms, extern, or implemented_by.")
PY

echo "=== 2. Kernel axiom audit (#print axioms) ==="
OUT="$(lake env lean --stdin <<'EOF'
import FrictionalDuality

#print axioms FrictionalDuality.virtual_power_identity
#print axioms FrictionalDuality.collapse_dissipation_identity
#print axioms FrictionalDuality.collapse_one_sided_slip
#print axioms FrictionalDuality.bilinear_rlt_cert_sound
#print axioms FrictionalDuality.bilinear_sign_split_tree_sound
#print axioms FrictionalDuality.dual_positivstellensatz_sound
#print axioms FrictionalDuality.sign_split_tree_sound
#print axioms FrictionalDuality.radenkovic_yields_degree2_cert
#print axioms FrictionalDuality.casapulla_lower_bound
#print axioms FrictionalDuality.loaded_joint_bounds_split_slip
#print axioms FrictionalDuality.unloaded_split_slip_zero_cost_transfer
#print axioms FrictionalDuality.pier_threshold_lower_bound
#print axioms FrictionalDuality.pier_right_branch_lifted_feasible
#print axioms FrictionalDuality.pier_rlt_discontinuity_at_inv_sqrt2
#print axioms FrictionalDuality.pier_four_fifths_exact_lower_bound
#print axioms FrictionalDuality.checkTreeRat_sound
#print axioms FrictionalDuality.unloadable_face_ray_preserves_lifted_constraints
#print axioms FrictionalDuality.sign_split_kills_split_slip_ray
#print axioms FrictionalDuality3D.virtual_power_identity_3d
#print axioms FrictionalDuality3D.collapse_dissipation_identity_3d
#print axioms FrictionalDuality3D.dual_positivstellensatz_sound_3d
#print axioms FrictionalDuality3D.loaded_joint_bounds_slip_3d
#print axioms FrictionalDuality3D.checkCert3DRat_sound
#print axioms FrictionalDuality3D.checkCert3DRat_unconditional_sound
EOF
)"

echo "$OUT"

python3 - "$OUT" <<'PY'
import re, sys
text = sys.argv[1]
allowed = {"propext", "Classical.choice", "Quot.sound"}
lines = [l.strip() for l in text.splitlines() if "depends on axioms:" in l or "does not depend on any axioms" in l]
if len(lines) < 24:
    print(f"FAIL: expected 24 axiom reports, got {len(lines)}")
    sys.exit(1)
bad = []
for line in lines:
    m = re.search(r"depends on axioms:\s*\[([^\]]*)\]", line)
    if m:
        axioms = {a.strip() for a in m.group(1).split(",") if a.strip()}
        extra = axioms - allowed
        if extra:
            bad.append((line, sorted(extra)))
if bad:
    for line, extra in bad:
        print(f"FAIL: disallowed axioms {extra} in: {line}")
    sys.exit(1)
print(f"PASS: All {len(lines)} core theorems depend ONLY on {sorted(allowed)} (zero sorryAx, zero ofReduceBool).")
PY
