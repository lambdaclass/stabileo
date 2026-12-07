#!/usr/bin/env bash
set -euo pipefail

export PATH="$HOME/.elan/bin:$PATH"
ROOT="$(cd "$(dirname "$0")/../../../../../../lean" && pwd)"
cd "$ROOT"

echo "=== 1. Static source audit (zero sorry / admit / custom axiom / extern / implemented_by / native_decide) ==="
python3 - <<'PY'
import re, sys
from pathlib import Path

bad = []
files = sorted(Path("BiaxialTorsion").glob("*.lean")) + [Path("BiaxialTorsion.lean")]
for p in files:
    text = p.read_text()
    text = re.sub(r"/-.*?-/", " ", text, flags=re.S)
    for lineno, line in enumerate(text.splitlines(), 1):
        code = re.sub(r"--.*$", "", line)
        if re.search(r"\b(sorry|admit|native_decide)\b|^\s*axiom\b|@\[extern|@\[implemented_by", code):
            bad.append(f"{p}:{lineno}: {code.strip()}")
if bad:
    for b in bad:
        print("FAIL:", b)
    sys.exit(1)
print(f"PASS: All {len(files)} BiaxialTorsion files contain zero sorry, admit, native_decide, custom axioms, extern, or implemented_by.")
PY

echo "=== 2. Kernel axiom audit (#print axioms across all 36 core theorems) ==="
OUT="$(lake env lean --stdin <<'EOF'
import BiaxialTorsion

-- Module 1: Core.lean (10 declarations, 9 core + integrated isotropic spectral barrier)
#print axioms BiaxialTorsion.compliance_matrix_symm_and_psd
#print axioms BiaxialTorsion.biaxial_damping_square_completion
#print axioms BiaxialTorsion.biaxial_torsional_damping_barrier
#print axioms BiaxialTorsion.ndof_biaxial_ode_damping_barrier
#print axioms BiaxialTorsion.biaxial_anisotropic_ellipse_envelope
#print axioms BiaxialTorsion.biaxial_isotropic_spectral_barrier
#print axioms BiaxialTorsion.biaxial_critical_incidence_angle
#print axioms BiaxialTorsion.biaxial_optimal_incidence_attainment
#print axioms BiaxialTorsion.biaxial_rayleigh_damping_matrix_monotone
#print axioms BiaxialTorsion.biaxial_damping_exact_attainment_witness

-- Module 2: BiaxialYieldInteraction.lean (9 core theorems)
#print axioms BiaxialTorsion.biaxial_radial_storage_identity
#print axioms BiaxialTorsion.biaxial_drucker_normality_projection
#print axioms BiaxialTorsion.biaxial_coupled_ode_barrier
#print axioms BiaxialTorsion.biaxial_circular_yield_capacity_reduction
#print axioms BiaxialTorsion.asce7_100_30_rule_unsafe_factor_two
#print axioms BiaxialTorsion.exact_inscribed_octagon_threshold_sqrt2_minus_1
#print axioms BiaxialTorsion.biaxial_elliptical_yield_interaction_barrier
#print axioms BiaxialTorsion.biaxial_pdelta_radial_collapse_barrier
#print axioms BiaxialTorsion.biaxial_circular_yield_nonvacuous_witness

-- Module 3: TorsionalCoupling.lean (9 core theorems)
#print axioms BiaxialTorsion.torsional_diaphragm_strain_energy_cs_decomp
#print axioms BiaxialTorsion.torsional_corner_min_energy_cliff
#print axioms BiaxialTorsion.torsional_stiffness_matrix_psd
#print axioms BiaxialTorsion.torsional_coupled_two_way_stiffness_certificate
#print axioms BiaxialTorsion.torsional_two_way_eigenvalues_exact
#print axioms BiaxialTorsion.torsional_eccentricity_cliff_exact
#print axioms BiaxialTorsion.torsional_nonlinear_multi_element_3dof_ode_barrier
#print axioms BiaxialTorsion.symmetric_plan_zero_torsion_invariance
#print axioms BiaxialTorsion.torsional_asymmetric_concrete_example

-- Module 4: PerimeterSpineCure.lean (8 core theorems)
#print axioms BiaxialTorsion.balanced_perimeter_spine_torsional_cure
#print axioms BiaxialTorsion.perimeter_vs_core_torsional_ratio
#print axioms BiaxialTorsion.biaxial_3d_rocking_spine_exact_barrier
#print axioms BiaxialTorsion.biaxial_3d_rocking_spine_amplification_ge_N
#print axioms BiaxialTorsion.biaxial_2d_radial_mixed_barrier
#print axioms BiaxialTorsion.biaxial_pt_undamped_polar_barrier
#print axioms BiaxialTorsion.biaxial_pt_self_centering_isotropy
#print axioms BiaxialTorsion.biaxial_spine_nonvacuous_pt_witness
EOF
)"

echo "$OUT"

python3 - "$OUT" <<'PY'
import re, sys
text = sys.argv[1]
allowed = {"propext", "Classical.choice", "Quot.sound"}
lines = [l.strip() for l in text.splitlines() if "depends on axioms:" in l or "does not depend on any axioms" in l]
if len(lines) != 36:
    print(f"FAIL: expected 36 axiom reports, got {len(lines)}")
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
