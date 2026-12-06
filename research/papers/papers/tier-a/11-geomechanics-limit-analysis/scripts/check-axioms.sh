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
files = sorted(Path("GeomechanicsLimit").glob("*.lean")) + [Path("GeomechanicsLimit.lean"), Path("CertCheckGeo.lean")]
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
print(f"PASS: Audited {len(files)} Lean files — zero sorry, admit, custom axioms, extern, or implemented_by.")
PY

echo "=== 2. Kernel axiom audit (#print axioms across 31 core theorems) ==="
OUT="$(lake env lean --stdin <<'EOF'
import GeomechanicsLimit

#print axioms GeomechanicsLimit.geo_gapPlus_eq_vn_sub
#print axioms GeomechanicsLimit.geo_gapMinus_eq_vn_add
#print axioms GeomechanicsLimit.geo_virtual_power_identity
#print axioms GeomechanicsLimit.geo_assoc_kin_is_nonassoc_kin
#print axioms GeomechanicsLimit.geo_collapse_dissipation_identity
#print axioms GeomechanicsLimit.geo_collapse_dissipation_nonneg
#print axioms GeomechanicsLimit.geo_associative_work_bound
#print axioms GeomechanicsLimit.geo_associative_upper_bound
#print axioms GeomechanicsLimit.geo_associative_static_lower_bound
#print axioms GeomechanicsLimit.geo_collapse_one_sided_slip
#print axioms GeomechanicsLimit.geo_dual_positivstellensatz_sound
#print axioms GeomechanicsLimit.geo_sign_split_tree_sound
#print axioms GeomechanicsLimit.geo_casapulla_cohesive_lower_bound
#print axioms GeomechanicsLimit.geo_radenkovic_dilation_lower_bound
#print axioms GeomechanicsLimit.davis_denom_pos
#print axioms GeomechanicsLimit.davis_beta_bounds
#print axioms GeomechanicsLimit.davis_reduced_friction_bound
#print axioms GeomechanicsLimit.davis_reduced_cohesion_bound
#print axioms GeomechanicsLimit.davis_assoc_recovery
#print axioms GeomechanicsLimit.davis_zero_dilation
#print axioms GeomechanicsLimit.davis_beta_strict_mono
#print axioms GeomechanicsLimit.dippingToe_subcritical_witness
#print axioms GeomechanicsLimit.dippingToe_assoc_exact
#print axioms GeomechanicsLimit.davis_pythagorean_values
#print axioms GeomechanicsLimit.davis_exact_strict_gap
#print axioms GeomechanicsLimit.davis_exact_5_12_counterexample
#print axioms GeomechanicsLimit.cohesive_no_simultaneous_yield
#print axioms GeomechanicsLimit.dilatant_gap_bounds_split_slip
#print axioms GeomechanicsLimit.cohesive_loaded_forbids_split_slip
#print axioms GeomechanicsLimit.cohesive_rlt_discontinuity_repair
#print axioms GeomechanicsLimit.checkGeoLeafRat_sound
#print axioms GeomechanicsLimit.checkGeoTreeRat_sound
EOF
)"

echo "$OUT"

python3 - "$OUT" <<'PY'
import re, sys
text = sys.argv[1]
allowed = {"propext", "Classical.choice", "Quot.sound"}
lines = [l.strip() for l in text.splitlines() if "depends on axioms:" in l or "does not depend on any axioms" in l]
if len(lines) < 32:
    print(f"FAIL: expected 32 axiom reports, got {len(lines)}")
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
