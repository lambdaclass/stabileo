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
files = sorted(Path("ContinuumFEM").glob("*.lean")) + [
    Path("ContinuumFEM.lean"),
    Path("CertCheckFEM.lean"),
    Path("CertCheckFEMFast.lean"),
    Path("CertCheckFEM3D.lean"),
    Path("CertCheckFEM3DP2.lean"),
    Path("CertCheckLimit.lean"),
]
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
print(f"PASS: All {len(files)} ContinuumFEM files contain zero sorry, admit, native_decide, custom axioms, extern, or implemented_by.")
PY

echo "=== 2. Kernel axiom audit (#print axioms) ==="
OUT="$(lake env lean --stdin <<'EOF'
import ContinuumFEM

-- Module 1: PragerSynge.lean (14 core theorems)
#print axioms ContinuumFEM.ComplianceSpace.compliance_normSq_add
#print axioms ContinuumFEM.ComplianceSpace.compliance_normSq_sub
#print axioms ContinuumFEM.ComplianceSpace.compliance_parallelogram_law
#print axioms ContinuumFEM.ComplianceSpace.compliance_cauchy_schwarz
#print axioms ContinuumFEM.ComplianceSpace.prager_synge_pythagoras
#print axioms ContinuumFEM.ComplianceSpace.prager_synge_hypercircle_identity
#print axioms ContinuumFEM.ComplianceSpace.prager_synge_hypercircle_radius
#print axioms ContinuumFEM.ComplianceSpace.prager_synge_guaranteed_error_bounds
#print axioms ContinuumFEM.ComplianceSpace.prager_synge_exact_zero_gap_characterization
#print axioms ContinuumFEM.ComplianceSpace.prager_synge_potential_energy_bracket
#print axioms ContinuumFEM.ComplianceSpace.prager_synge_strain_energy_bracket
#print axioms ContinuumFEM.ComplianceSpace.prager_synge_displacement_energy_bracket
#print axioms ContinuumFEM.ComplianceSpace.prager_synge_relative_error_bound
#print axioms ContinuumFEM.ComplianceSpace.prager_synge_goal_oriented_qoi_bracket

-- Module 2: MeshEquilibrium.lean (14 core theorems)
#print axioms ContinuumFEM.compliance_ldlt_symm
#print axioms ContinuumFEM.compliance_ldlt_psd
#print axioms ContinuumFEM.compliance_ldlt_pd
#print axioms ContinuumFEM.compliance_stiffness_inverse_symm
#print axioms ContinuumFEM.triangle_edge_normals_sum_zero
#print axioms ContinuumFEM.triangle_affine_energy_pos_def
#print axioms ContinuumFEM.triangle_p2_divergence_identity
#print axioms ContinuumFEM.triangle_p1_divergence_identity
#print axioms ContinuumFEM.triangle_equilibrium_virtual_work_identity
#print axioms ContinuumFEM.mesh_interelement_traction_cancellation
#print axioms ContinuumFEM.mesh_pointwise_Hdiv_continuity
#print axioms ContinuumFEM.mesh_equilibrated_virtual_work
#print axioms ContinuumFEM.mesh_compliance_space_pd
#print axioms ContinuumFEM.mesh_prager_synge_continuum_certification

-- Module 3: RatVerifier.lean (7 core theorems)
#print axioms ContinuumFEM.sumFinRat_cast
#print axioms ContinuumFEM.checkComplianceRat_sound
#print axioms ContinuumFEM.checkMeshValidRat_sound
#print axioms ContinuumFEM.checkEquilibriumRat_sound
#print axioms ContinuumFEM.checkEnergyBoundsRat_sound
#print axioms ContinuumFEM.checkNoHiddenInteriorEdgesRat_sound
#print axioms ContinuumFEM.checkFEMCertRat_sound

-- Module 4: HilbertLaxMilgram.lean (5 core theorems)
#print axioms ContinuumFEM.hilbert_elasticity_lax_milgram_existence_uniqueness
#print axioms ContinuumFEM.hilbert_elasticity_prager_synge_from_lax_milgram
#print axioms ContinuumFEM.hilbert_elasticity_perturbed_residual_prager_synge
#print axioms ContinuumFEM.continuum_1d_integration_by_parts
#print axioms ContinuumFEM.continuum_1d_exact_prager_synge

-- Module 5: Tet3D.lean (15 core theorems)
#print axioms ContinuumFEM.compliance3d_ldlt_symm
#print axioms ContinuumFEM.compliance3d_ldlt_psd
#print axioms ContinuumFEM.compliance3d_ldlt_pd
#print axioms ContinuumFEM.compliance3d_stiffness_inverse_symm
#print axioms ContinuumFEM.tet_face_normals_sum_zero
#print axioms ContinuumFEM.cross3D_odd_perm_neg
#print axioms ContinuumFEM.tetMesh3D_interior_face_opposite_normal
#print axioms ContinuumFEM.tet_affine_energy_pos_def
#print axioms ContinuumFEM.tet_p1_divergence_identity
#print axioms ContinuumFEM.tet_equilibrium_virtual_work_identity
#print axioms ContinuumFEM.mesh3d_pointwise_Hdiv_continuity
#print axioms ContinuumFEM.mesh3d_interelement_traction_cancellation
#print axioms ContinuumFEM.mesh3d_equilibrated_virtual_work
#print axioms ContinuumFEM.mesh3d_compliance_space_pd
#print axioms ContinuumFEM.mesh3d_prager_synge_continuum_certification

-- Module 6: IntervalVerifier.lean (12 core theorems)
#print axioms ContinuumFEM.fixIv_ofRat_sound
#print axioms ContinuumFEM.fixIv_add_sub_sound
#print axioms ContinuumFEM.fixIv_mul_sound
#print axioms ContinuumFEM.fixIv_divNat_sound
#print axioms ContinuumFEM.sumFinIv_sound
#print axioms ContinuumFEM.checkNoHiddenInteriorEdgesFast2D_sound
#print axioms ContinuumFEM.compEnergiesFast2D_sound
#print axioms ContinuumFEM.checkFEMFast2D_sound
#print axioms ContinuumFEM.checkCompliance3DRat_sound
#print axioms ContinuumFEM.checkNoHiddenInteriorFacesFast3D_sound
#print axioms ContinuumFEM.compEnergiesFast3D_sound
#print axioms ContinuumFEM.checkFEMFast3D_sound

-- Module 7: Tet3DP2.lean (6 core theorems)
#print axioms ContinuumFEM.tet_p2_divergence_identity
#print axioms ContinuumFEM.tet_p2_p1_special_case
#print axioms ContinuumFEM.tet_p2_equilibrium_virtual_work_identity
#print axioms ContinuumFEM.mesh3d_p2_interelement_traction_cancellation
#print axioms ContinuumFEM.mesh3d_p2_equilibrated_virtual_work
#print axioms ContinuumFEM.mesh3d_p2_prager_synge_continuum_certification

-- Module 8: HybridVerifier3D.lean (4 core theorems)
#print axioms ContinuumFEM.checkValidFaceIncidenceHybrid3D_sound
#print axioms ContinuumFEM.compEnergiesHybrid3D_sound
#print axioms ContinuumFEM.checkFEM3DP2Hybrid_sound
#print axioms ContinuumFEM.checkFEM3DP2WithInstance_sound

-- Module 9: ContinuumLimitAnalysis.lean (13 core theorems)
#print axioms ContinuumFEM.continuum_static_cert_le_multiplier
#print axioms ContinuumFEM.continuum_limit_weak_duality
#print axioms ContinuumFEM.nonassociated_comparison_bound
#print axioms ContinuumFEM.dead_load_convex_blending
#print axioms ContinuumFEM.yield2DVonMises_convex
#print axioms ContinuumFEM.yield2DMohrCoulomb_convex
#print axioms ContinuumFEM.yield3DVonMises_convex
#print axioms ContinuumFEM.yield3DDruckerPrager_convex
#print axioms ContinuumFEM.tri_vertices_yield_implies_pointwise
#print axioms ContinuumFEM.tet_vertices_yield_implies_pointwise
#print axioms ContinuumFEM.mesh2d_limit_virtual_work_and_weak_duality
#print axioms ContinuumFEM.mesh3d_limit_virtual_work_and_weak_duality
#print axioms ContinuumFEM.unit_cube_3d_von_mises_exact_collapse

-- Module 10: LimitVerifier.lean (6 core theorems)
#print axioms ContinuumFEM.checkValidEdgeIncidence2DRat_sound
#print axioms ContinuumFEM.checkLimitCert2DRat_sound
#print axioms ContinuumFEM.checkLimit2DWithInstance_sound
#print axioms ContinuumFEM.checkValidFaceIncidence3DRat_sound
#print axioms ContinuumFEM.checkLimitCert3DRat_sound
#print axioms ContinuumFEM.checkLimit3DWithInstance_sound
EOF
)"

echo "$OUT"

python3 - "$OUT" "$0" <<'PY'
import re, sys
from pathlib import Path

text = sys.argv[1]
script_src = Path(sys.argv[2]).read_text()
expected = re.findall(r"^#print axioms\s+([A-Za-z0-9_.']+)", script_src, flags=re.M)
assert len(expected) == 96 and len(set(expected)) == 96, f"Expected 96 unique theorems in script, got {len(expected)}"
allowed = {"propext", "Classical.choice", "Quot.sound"}
pattern = re.compile(
    r"'([^']+)'\s+(?:depends on axioms:\s*\[([^\]]*)\]|(does not depend on any axioms))",
    flags=re.S,
)
seen = {}
bad = []
for m in pattern.finditer(text):
    name, ax_str = m.group(1), m.group(2)
    if name in seen:
        print(f"FAIL: duplicate axiom report for {name}")
        sys.exit(1)
    seen[name] = ax_str
    if ax_str is not None:
        axioms = {a.strip() for a in ax_str.split(",") if a.strip()}
        extra = axioms - allowed
        if extra:
            bad.append((name, sorted(extra)))

missing = [t for t in expected if t not in seen]
unexpected = [t for t in seen if t not in set(expected)]
if missing or unexpected:
    print(f"FAIL: theorem set mismatch! missing={missing}, unexpected={unexpected}")
    sys.exit(1)
if bad:
    for name, extra in bad:
        print(f"FAIL: disallowed axioms {extra} in: {name}")
    sys.exit(1)
print(f"PASS: Exact set of {len(seen)}/{len(expected)} unique core theorems depend ONLY on {sorted(allowed)} (zero sorryAx, zero ofReduceBool; multiline brackets parsed completely).")
PY
