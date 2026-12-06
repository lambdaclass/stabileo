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
for p in sorted(Path("RockingOverturning").glob("*.lean")) + [Path("RockingOverturning.lean")]:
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
print("PASS: RockingOverturning/ contains zero sorry, admit, custom axioms, extern, or implemented_by.")
PY

echo "=== 2. Kernel axiom audit (#print axioms) ==="
OUT="$(lake env lean --stdin <<'EOF'
import RockingOverturning

#print axioms RockingOverturning.zero_impact_moment_identity
#print axioms RockingOverturning.zero_impact_finite_time_floor
#print axioms RockingOverturning.zero_impact_strict_floor
#print axioms RockingOverturning.zero_impact_extremal_properties
#print axioms RockingOverturning.zero_impact_pga_arias_bound
#print axioms RockingOverturning.single_swing_moment_identities
#print axioms RockingOverturning.single_swing_energy_lower_bound
#print axioms RockingOverturning.C_swing_mono_ge_one
#print axioms RockingOverturning.telescoping_chain_lower_bound
#print axioms RockingOverturning.unguarded_bellman_admits_zero
#print axioms RockingOverturning.completed_square_swing_lower
#print axioms RockingOverturning.Q_half_nonneg
#print axioms RockingOverturning.bellman_step_below_half
#print axioms RockingOverturning.phase_transition_below_half
#print axioms RockingOverturning.phase_transition_above_half_strict
#print axioms RockingOverturning.small_amp_local_pump_lower
#print axioms RockingOverturning.small_amp_local_pump_sharp
#print axioms RockingOverturning.sub_uplift_optimal_pump_threshold
#print axioms RockingOverturning.sub_uplift_bang_bang_amplifies
#print axioms RockingOverturning.linear_storage_all_real
#print axioms RockingOverturning.linear_storage_physical_branch
#print axioms RockingOverturning.linear_certificate_global_floor
#print axioms RockingOverturning.quad_cert_chain_lower_bound
#print axioms RockingOverturning.C_lim_integrable
#print axioms RockingOverturning.four_lt_C_lim
#print axioms RockingOverturning.weak_loss_step_lower
#print axioms RockingOverturning.weak_loss_step_localization
#print axioms RockingOverturning.weak_loss_step_upper
#print axioms RockingOverturning.quartic_slenderness_scaling
#print axioms RockingOverturning.projected_swing_ode_and_energy
#print axioms RockingOverturning.projected_swing_strictly_positive
#print axioms RockingOverturning.weak_loss_nonasymptotic_upper
#print axioms RockingOverturning.weak_loss_tendsto_C_lim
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
