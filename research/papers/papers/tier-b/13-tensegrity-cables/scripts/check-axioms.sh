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
files = sorted(Path("TensegrityCables").glob("*.lean")) + [Path("TensegrityCables.lean"), Path("CertCheckTensegrity.lean")]
for p in files:
    text = p.read_text()
    text = re.sub(r"/-.*?-/", " ", text, flags=re.S)
    for lineno, line in enumerate(text.splitlines(), 1):
        code = re.sub(r"--.*$", "", line)
        if re.search(r"\b(sorry|admit)\b|^\s*axiom\b|@\[extern|@\[implemented_by", code):
            bad.append(f"{p}:{lineno}: {code.strip()}")
if bad:
    for b in bad:
        print("FAIL:", b)
    sys.exit(1)
print(f"PASS: All {len(files)} TensegrityCables files contain zero sorry, admit, custom axioms, extern, or implemented_by.")
PY

echo "=== 2. Kernel axiom audit (#print axioms) ==="
OUT="$(lake env lean --stdin <<'EOF'
import TensegrityCables

-- Module 1: Superstability.lean
#print axioms TensegrityCables.stressMatrix_symm
#print axioms TensegrityCables.stressMatrix_row_sum_zero
#print axioms TensegrityCables.stressMatrix_quad_scalar_identity
#print axioms TensegrityCables.stress_matrix_quadratic_form_identity
#print axioms TensegrityCables.self_stress_equilibrium_iff_stress_matrix_kernel
#print axioms TensegrityCables.self_stress_zero_energy
#print axioms TensegrityCables.maxwell_load_path_identity
#print axioms TensegrityCables.maxwell_self_stress_balance
#print axioms TensegrityCables.ldlt_cert_implies_psd
#print axioms TensegrityCables.exact_kernel_dimension_from_ldlt
#print axioms TensegrityCables.connelly_global_energy_nonneg
#print axioms TensegrityCables.connelly_affine_rigidity
#print axioms TensegrityCables.no_conic_at_infinity_implies_isometry
#print axioms TensegrityCables.connelly_superstability_strict_global_minimum
#print axioms TensegrityCables.unilateral_cable_energy_subgradient
#print axioms TensegrityCables.unilateral_strut_energy_subgradient
#print axioms TensegrityCables.unilateral_elastic_tensegrity_strict_global_minimum
#print axioms TensegrityCables.anchored_tensegrity_global_uniqueness

-- Module 2: CableSnapBack.lean
#print axioms TensegrityCables.hasDerivAt_half_sq_max_zero
#print axioms TensegrityCables.cablePairPotential_hasDerivAt
#print axioms TensegrityCables.symCablePotential_regimes
#print axioms TensegrityCables.cable_slackening_viscous_lower_bound
#print axioms TensegrityCables.cable_slackening_first_hit_lower_bound
#print axioms TensegrityCables.cable_slackening_instanton_exact_attainment
#print axioms TensegrityCables.cable_rupture_viscous_lower_bound
#print axioms TensegrityCables.prestressed_cable_linear_vs_slack_ratio
#print axioms TensegrityCables.asymmetric_cable_unconservatism_ratio
#print axioms TensegrityCables.cable_snapback_impact_velocity_bound
#print axioms TensegrityCables.cable_snapback_rebound_tension_bound
#print axioms TensegrityCables.single_cable_snapback_daf_bound

-- Module 3: RatCheckTensegrity.lean
#print axioms TensegrityCables.checkFreeSuperstabilityRat_sound
#print axioms TensegrityCables.checkAnchoredTensegrityRat_sound
#print axioms TensegrityCables.checkTensegrityCertRat_sound
EOF
)"

echo "$OUT"

python3 - "$OUT" <<'PY'
import re, sys
text = sys.argv[1]
allowed = {"propext", "Classical.choice", "Quot.sound"}
lines = [l.strip() for l in text.splitlines() if "depends on axioms:" in l or "does not depend on any axioms" in l]
if len(lines) < 33:
    print(f"FAIL: expected 33 axiom reports, got {len(lines)}")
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
