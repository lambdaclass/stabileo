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
for p in sorted(Path("FrictionIsolator").glob("*.lean")) + [Path("FrictionIsolator.lean")]:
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
print("PASS: FrictionIsolator/ contains zero sorry, admit, custom axioms, extern, or implemented_by.")
PY

echo "=== 2. Kernel axiom audit (#print axioms) ==="
OUT="$(lake env lean --stdin <<'EOF'
import FrictionIsolator

#print axioms FrictionIsolator.half_cycle_moment_identities
#print axioms FrictionIsolator.half_cycle_energy_lower_bound
#print axioms FrictionIsolator.hasDerivAt_C_fric
#print axioms FrictionIsolator.half_cycle_long_time_lower
#print axioms FrictionIsolator.exists_unique_sinc_inv
#print axioms FrictionIsolator.half_cycle_global_lower_regime1
#print axioms FrictionIsolator.half_cycle_global_lower_regime2
#print axioms FrictionIsolator.regime1_optimal_trajectory
#print axioms FrictionIsolator.regime2_optimal_trajectory
#print axioms FrictionIsolator.E0_exact_formula
#print axioms FrictionIsolator.E0_tendsto_two_div_pi
#print axioms FrictionIsolator.hasDerivAt_Phi_Psi_relation
#print axioms FrictionIsolator.exists_unique_T_of_Phi
#print axioms FrictionIsolator.hasDerivAt_V0
#print axioms FrictionIsolator.uniform_increments_optimal
#print axioms FrictionIsolator.EK_exact_parametric
#print axioms FrictionIsolator.EK_ge_min_E0_E1_of_ge_third
#print axioms FrictionIsolator.exists_unique_mu_c
#print axioms FrictionIsolator.monotonic_optimal_above_mu_c
#print axioms FrictionIsolator.reversal_beats_monotonic_below_mu_c
#print axioms FrictionIsolator.first_order_amplitude_jump
#print axioms FrictionIsolator.V_star_mono
#print axioms FrictionIsolator.V0_same_sign_subadd
#print axioms FrictionIsolator.bellman_subsolution_same_sign
#print axioms FrictionIsolator.bellman_subsolution_reversal_ge_mu
#print axioms FrictionIsolator.deadband_no_advantage
#print axioms FrictionIsolator.bellman_subsolution_upward
#print axioms FrictionIsolator.bellman_subsolution_downward
#print axioms FrictionIsolator.global_optimality_all_chains
#print axioms FrictionIsolator.polar_universal_lower_bound_4mu
#print axioms FrictionIsolator.C2_const_pos
#print axioms FrictionIsolator.EK_nonasymptotic_lower_C2
#print axioms FrictionIsolator.E_star_two_term_sandwich
#print axioms FrictionIsolator.weak_friction_tendsto_16_div_pi
#print axioms FrictionIsolator.weak_friction_second_order_limit
#print axioms FrictionIsolator.den_hartog_factor_of_two
#print axioms FrictionIsolator.drenick_viscous_exact_4zeta
#print axioms FrictionIsolator.epp_damped_lower_bound
#print axioms FrictionIsolator.epp_undamped_elastic_seed
#print axioms FrictionIsolator.epp_undamped_ratchet_cycle
#print axioms FrictionIsolator.epp_undamped_infimum_zero
EOF
)"

echo "$OUT"

python3 - "$OUT" <<'PY'
import re, sys
text = sys.argv[1]
allowed = {"propext", "Classical.choice", "Quot.sound"}
lines = [l.strip() for l in text.splitlines() if "depends on axioms:" in l or "does not depend on any axioms" in l]
if len(lines) < 41:
    print(f"FAIL: expected 41 axiom reports, got {len(lines)}")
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
