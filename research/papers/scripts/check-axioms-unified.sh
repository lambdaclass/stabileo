#!/usr/bin/env bash
set -euo pipefail

export PATH="$HOME/.elan/bin:$HOME/.local/bin:$HOME/.cargo/bin:$PATH"
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../../lean" && pwd)"
cd "$ROOT_DIR"

echo "=== 0. Ensuring Fresh Kernel Build (UnifiedContinuum + certcheckmesh2d) ==="
lake build UnifiedContinuum certcheckmesh2d

echo "=== 1. Static Source Hygiene Scan (UnifiedContinuum + CertCheckMesh2D) ==="
python3 - <<'PY'
import pathlib, re, sys

def strip_lean_comments_and_literals(src: str) -> str:
    out = []
    i = 0
    n = len(src)
    depth = 0
    in_str = False
    while i < n:
        if in_str:
            if src[i] == '\\' and i + 1 < n:
                if src[i + 1] == '\n':
                    out.append('\n')
                i += 2
                continue
            if src[i] == '"':
                in_str = False
                out.append(' ')
            elif src[i] == '\n':
                out.append('\n')
            i += 1
        elif depth > 0:
            if src[i:i+2] == '/-':
                depth += 1
                i += 2
            elif src[i:i+2] == '-/':
                depth -= 1
                i += 2
            else:
                if src[i] == '\n':
                    out.append('\n')
                i += 1
        else:
            if src[i] == '"':
                in_str = True
                out.append(' ')
                i += 1
            elif src[i] == "'" and i + 2 < n and src[i + 1] != "'" and (
                (src[i + 1] == '\\' and i + 3 < n and src[i + 3] == "'") or
                (src[i + 1] != '\\' and src[i + 2] == "'")
            ):
                out.append(' ')
                i += 4 if src[i + 1] == '\\' else 3
            elif src[i:i+2] == '/-':
                depth += 1
                i += 2
            elif src[i:i+2] == '--':
                while i < n and src[i] != '\n':
                    i += 1
            else:
                out.append(src[i])
                i += 1
    return ''.join(out)

pat = re.compile(
    r'\b(sorry|admit|native_decide|implemented_by|axiom|extern|csimp|unsafe)\b'
    r'|debug\.skipKernelTC|\bskipKernelTC\b',
    re.MULTILINE,
)
files = [
    pathlib.Path("UnifiedContinuum.lean"),
    pathlib.Path("CertCheckMesh2D.lean"),
] + sorted(pathlib.Path("UnifiedContinuum").rglob("*.lean"))

hits = []
for f in files:
    cleaned = strip_lean_comments_and_literals(f.read_text(encoding="utf-8"))
    for m in pat.finditer(cleaned):
        line_no = cleaned[:m.start()].count('\n') + 1
        hits.append(f"{f}:{line_no}: {m.group(0).strip()}")
if hits:
    print("ERROR: Forbidden axiom/escape hatch found in non-comment Lean code:")
    for h in hits:
        print(" ", h)
    sys.exit(1)
print(
    f"OK: Scanned {len(files)} Lean files (comments & literals stripped) — zero sorry, admit, "
    "axiom, native_decide, extern, implemented_by, csimp, unsafe, or skipKernelTC."
)
PY

echo "=== 2. Kernel Axiom Audit Across All 83 UnifiedContinuum Theorems ==="
AUDIT_TMP="$(mktemp)"
trap 'rm -f "$AUDIT_TMP"' EXIT
if ! lake env lean --stdin <<'EOF' >"$AUDIT_TMP" 2>&1
import UnifiedContinuum

-- Layer 1–3: Real Simplex Green, Constitutive Kernel, Arbitrary Triangle Refinement
#print axioms UnifiedContinuum.refTriangle_flux
#print axioms UnifiedContinuum.GeomTri2D.triangle_flux
#print axioms UnifiedContinuum.GeomTri2D.triangle_virtual_work
#print axioms UnifiedContinuum.GeomTri2D.refTriangle_integral_affine_mul
#print axioms UnifiedContinuum.GeomTri2D.aeDisjoint_of_separating_line
#print axioms UnifiedContinuum.MaterialLaw2D.unified_constitutive_gap_identity
#print axioms UnifiedContinuum.MaterialLaw2D.unified_constitutive_gap_nonneg
#print axioms UnifiedContinuum.MaterialLaw2D.primalDensityEReal_le_witness
#print axioms UnifiedContinuum.frob_nsd_psd_nonpos
#print axioms UnifiedContinuum.isNSD2_convex
#print axioms UnifiedContinuum.no_tension_zero_gap_constitutive
#print axioms UnifiedContinuum.unified_continuum_energy_bracket
#print axioms UnifiedContinuum.unified_continuum_gap_integral
#print axioms UnifiedContinuum.unrestricted_continuum_limit_capacity
#print axioms UnifiedContinuum.elastic_exact_error_sum_identity
#print axioms UnifiedContinuum.GeomTri2D.bdryFlux_bisect0
#print axioms UnifiedContinuum.GeomTri2D.triangle_split_by_lines
#print axioms UnifiedContinuum.GeomTri2D.triangle_virtual_work_piecewise
-- Unstructured Simplicial Mesh Core (MeshDomain2D, MeshFields2D, MaterialsExt2D, MeshVerifier2D)
#print axioms UnifiedContinuum.Tri2DRat.volume_set
#print axioms UnifiedContinuum.Tri2DRat.triSubsetQ_sound
#print axioms UnifiedContinuum.Tri2DRat.trisDisjointQ_sound
#print axioms UnifiedContinuum.Tri2DRat.checkPairwiseDisjointSorted_sound
#print axioms UnifiedContinuum.Tri2DRat.volume_listUnionSet_of_pairwise
#print axioms UnifiedContinuum.Tri2DRat.integrableOn_listUnionSet_iff
#print axioms UnifiedContinuum.Tri2DRat.setIntegral_listUnionSet_of_pairwise
#print axioms UnifiedContinuum.Tri2DRat.ae_listUnionSet_iff
#print axioms UnifiedContinuum.Tri2DRat.checkRefinesTri_ae_eq
#print axioms UnifiedContinuum.Tri2DRat.eq_of_closed_subset_ae_eq
#print axioms UnifiedContinuum.Tri2DRat.checkRefinesTri_set_eq
#print axioms UnifiedContinuum.Tri2DRat.checkRefinesDomain_set_eq
#print axioms UnifiedContinuum.Tri2DRat.checkRefinesDomain_sound
#print axioms UnifiedContinuum.segAffMulScalarQ_eq_interval
#print axioms UnifiedContinuum.segAffDotQ_eq_interval
#print axioms UnifiedContinuum.fastSort_perm
#print axioms UnifiedContinuum.checkPerm_sound
#print axioms UnifiedContinuum.HalfEdgeFlux.checkMatedPair_cancel
#print axioms UnifiedContinuum.frob_integrable_on_cell
#print axioms UnifiedContinuum.mesh_stress_virtual_work
#print axioms UnifiedContinuum.checkSepAndAgreeQ_sound
#print axioms UnifiedContinuum.trisCompatQ_sound
#print axioms UnifiedContinuum.checkCompatSorted_sound
#print axioms UnifiedContinuum.evalMeshVel_eq_on_cell
#print axioms UnifiedContinuum.evalMeshVel_continuousOn
#print axioms UnifiedContinuum.vonMisesPlaneStress_support
#print axioms UnifiedContinuum.vonMisesPlaneStrain_support
#print axioms UnifiedContinuum.mohrCoulomb_support
#print axioms UnifiedContinuum.MeshMatSpecRat.triDualEnergyQ_eq_bochner
#print axioms UnifiedContinuum.MeshMatSpecRat.checkStressPt_sound
#print axioms UnifiedContinuum.MeshMatSpecRat.stress_convex_on_tri
#print axioms UnifiedContinuum.MeshMatSpecRat.witnessOfCheck_limit_support
#print axioms UnifiedContinuum.checkMeshStress_sound
#print axioms UnifiedContinuum.checkMeshKin_sound
#print axioms UnifiedContinuum.checkMeshLimit_sound
#print axioms UnifiedContinuum.checkMeshLimit_capacity
#print axioms UnifiedContinuum.checkMeshEnergy_sound
#print axioms UnifiedContinuum.checkMeshEnergy_le
-- Gate 1 Kernel-Replayed Specimens & Adversarial Tamper Rejections (MeshSpecimens2D)
#print axioms UnifiedContinuum.MeshSpecimens2D.specimenM1_cert_ok
#print axioms UnifiedContinuum.MeshSpecimens2D.specimenM1_capacity
#print axioms UnifiedContinuum.MeshSpecimens2D.specimenM2_cert_ok
#print axioms UnifiedContinuum.MeshSpecimens2D.specimenM2_capacity
#print axioms UnifiedContinuum.MeshSpecimens2D.specimenM3_cert_ok
#print axioms UnifiedContinuum.MeshSpecimens2D.specimenM3_capacity
#print axioms UnifiedContinuum.MeshSpecimens2D.specimenM4_cert_ok
#print axioms UnifiedContinuum.MeshSpecimens2D.specimenM4_capacity
#print axioms UnifiedContinuum.MeshSpecimens2D.specimenM5_cert_ok
#print axioms UnifiedContinuum.MeshSpecimens2D.specimenM5_energy_bracket
#print axioms UnifiedContinuum.MeshSpecimens2D.specimenM6_cert_ok
#print axioms UnifiedContinuum.MeshSpecimens2D.specimenM7_cert_ok
#print axioms UnifiedContinuum.MeshSpecimens2D.tamperM1_overlapping_tris_rejected
#print axioms UnifiedContinuum.MeshSpecimens2D.tamperM2_inverted_tri_rejected
#print axioms UnifiedContinuum.MeshSpecimens2D.tamperM3_missing_mated_edge_rejected
#print axioms UnifiedContinuum.MeshSpecimens2D.tamperM4_traction_jump_rejected
#print axioms UnifiedContinuum.MeshSpecimens2D.tamperM5_non_incompressible_vm_rejected
#print axioms UnifiedContinuum.MeshSpecimens2D.tamperM6_tensile_heyman_masonry_rejected
#print axioms UnifiedContinuum.MeshSpecimens2D.tamperM7_mohr_coulomb_dilatancy_rejected
#print axioms UnifiedContinuum.MeshSpecimens2D.tamperM8_wrong_roller_bc_rejected
#print axioms UnifiedContinuum.MeshSpecimens2D.tamperM9_boundary_gap_rejected
#print axioms UnifiedContinuum.MeshSpecimens2D.tamperM10_kin_jump_rejected
#print axioms UnifiedContinuum.MeshSpecimens2D.tamperM11_interior_segment_pair_rejected
#print axioms UnifiedContinuum.MeshSpecimens2D.tamperM12_clockwise_bdry_seg_rejected
#print axioms UnifiedContinuum.MeshSpecimens2D.tamperM13_nonzero_dirichlet_in_limit_rejected
#print axioms UnifiedContinuum.MeshSpecimens2D.tamperM14_nonzero_live_in_energy_rejected
#print axioms UnifiedContinuum.MeshSpecimens2D.tamperM15_hanging_node_stress_rejected
EOF
then
  cat "$AUDIT_TMP"
  exit 1
fi

AUDIT_OUT="$(cat "$AUDIT_TMP")"
echo "$AUDIT_OUT"

python3 - "$AUDIT_OUT" <<'PY'
import re, sys

text = sys.argv[1]
allowed = {"propext", "Classical.choice", "Quot.sound"}
count = 0
bad = []
for m in re.finditer(r"^'([^']+)' (?:does not depend on any axioms|depends on axioms: \[([^\]]*)\])", text, re.MULTILINE):
    count += 1
    name = m.group(1)
    if m.group(2) is not None:
        axioms = {a.strip() for a in m.group(2).split(",") if a.strip()}
        extra = axioms - allowed
        if extra:
            bad.append((name, sorted(extra)))

if count != 83:
    print(f"ERROR: Expected 83 audited theorems, found {count}!")
    sys.exit(1)
if bad:
    print("ERROR: Disallowed axioms found:", bad)
    sys.exit(1)
print(f"OK: {count}/83 UnifiedContinuum theorems verified — strictly subset of {{propext, Classical.choice, Quot.sound}} (ZERO sorryAx, ZERO Lean.ofReduceBool, ZERO Lean.trustCompiler)!")
PY

echo "=== 3. Running Gate 1 Unstructured Self-Test (certcheckmesh2d --self-test) ==="
.lake/build/bin/certcheckmesh2d --self-test

echo "=== 4. Running Gate 2 Non-Manufactured Engineering Landmarks & Asserting Exact Bounds ==="
python3 - <<'PY'
import json, subprocess, sys
from pathlib import Path

bin_path = Path(".lake/build/bin/certcheckmesh2d")
bench_dir = Path("UnifiedContinuum/benchmarks")
expected = json.loads((bench_dir / "verified_results.json").read_text())

for item in expected:
    name = item["name"]
    prob = bench_dir / f"{name}_problem.json"
    cert = bench_dir / f"{name}_cert.json"
    proc = subprocess.run(
        [str(bin_path), "--problem", str(prob), str(cert)],
        capture_output=True, text=True, check=False,
    )
    if proc.returncode != 0:
        print(f"FAIL: {name} rejected (rc={proc.returncode}):\n{proc.stdout}\n{proc.stderr}")
        sys.exit(1)
    got = {}
    for line in proc.stdout.splitlines():
        for tok in line.split():
            if "=" in tok:
                k, v = tok.split("=", 1)
                got[k] = v
    for field in ("lo", "hi", "gap", "coarse_regions", "stress_tris", "kin_tris"):
        if got.get(field) != item.get(field):
            print(f"FAIL: {name} mismatch on {field}: got={got.get(field)} expected={item.get(field)}")
            sys.exit(1)
    print(f"  [PASS] {name}: lo={got['lo_floor6']}, hi={got['hi_ceil6']}, gap={got['gap_ceil6']} (exact lo={got['lo']}, hi={got['hi']})")
print(f"OK: All {len(expected)}/{len(expected)} Gate 2 JSON landmarks verified against pinned verified_results.json!")
PY
