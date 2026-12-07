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
files = sorted(Path("CertifiedTrussOpt").glob("*.lean")) + [Path("CertifiedTrussOpt.lean"), Path("CertCheckTruss.lean")]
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
print(f"PASS: All {len(files)} CertifiedTrussOpt files contain zero sorry, admit, custom axioms, extern, or implemented_by.")
PY

echo "=== 2. Kernel axiom audit (#print axioms) ==="
OUT="$(lake env lean --stdin <<'EOF'
import CertifiedTrussOpt

#print axioms CertifiedTrussOpt.virtual_work_truss
#print axioms CertifiedTrussOpt.equilibrium_virtual_work
#print axioms CertifiedTrussOpt.totalWeight_nonneg
#print axioms CertifiedTrussOpt.zero_area_zero_force
#print axioms CertifiedTrussOpt.michell_lp_dual_lower_bound
#print axioms CertifiedTrussOpt.quadratic_amgm_sos
#print axioms CertifiedTrussOpt.totalWeight_sq_ge_sum_sq
#print axioms CertifiedTrussOpt.buckling_conic_dual_lower_bound
#print axioms CertifiedTrussOpt.buckling_conic_dual_weight_bound
#print axioms CertifiedTrussOpt.buckling_secant_psatz
#print axioms CertifiedTrussOpt.buckling_secant_dual_lower_bound
#print axioms CertifiedTrussOpt.weight_cut_self_consistent_bound
#print axioms CertifiedTrussOpt.euler_buckling_convex_envelope_tight
#print axioms CertifiedTrussOpt.buckling_nonconvexity_economy_of_scale
#print axioms CertifiedTrussOpt.kirsch_stiffness_solution
#print axioms CertifiedTrussOpt.kirsch_singular_whisker_feasible
#print axioms CertifiedTrussOpt.kirsch_whisker_exact_optimum
#print axioms CertifiedTrussOpt.kirsch_interior_strict_lower_bound
#print axioms CertifiedTrussOpt.kirsch_interior_optimum_attained
#print axioms CertifiedTrussOpt.kirsch_topological_disconnection
#print axioms CertifiedTrussOpt.kirsch_singular_optimum_exact_proof
#print axioms CertifiedTrussOpt.truss_branch_tree_sound
#print axioms CertifiedTrussOpt.weight_cut_tree_sound
#print axioms CertifiedTrussOpt.single_split_exact_for_buckling_strut
#print axioms CertifiedTrussOpt.checkTrussLeafRat_sound
#print axioms CertifiedTrussOpt.checkTrussCertRat_sound
#print axioms CertifiedTrussOpt.checkKirschCertRat_sound
EOF
)"

echo "$OUT"

python3 - "$OUT" <<'PY'
import re, sys
text = sys.argv[1]
allowed = {"propext", "Classical.choice", "Quot.sound"}
lines = [l.strip() for l in text.splitlines() if "depends on axioms:" in l or "does not depend on any axioms" in l]
if len(lines) < 27:
    print(f"FAIL: expected 27 axiom reports, got {len(lines)}")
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
