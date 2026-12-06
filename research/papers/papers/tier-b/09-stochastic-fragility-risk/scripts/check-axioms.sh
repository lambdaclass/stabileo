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
files = sorted(Path("StochasticFragility").glob("*.lean")) + [Path("StochasticFragility.lean")]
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
print(f"PASS: All {len(files)} StochasticFragility files contain zero sorry, admit, custom axioms, extern, or implemented_by.")
PY

echo "=== 2. Kernel axiom audit (#print axioms) ==="
OUT="$(lake env lean --stdin <<'EOF'
import StochasticFragility

-- Module 1: ChernoffCore.lean (9 theorems)
#print axioms StochasticFragility.deterministic_exclusion_zero_tail
#print axioms StochasticFragility.ennreal_exponential_markov_collapse_bound
#print axioms StochasticFragility.exponential_markov_collapse_bound
#print axioms StochasticFragility.gaussian_sq_mgf_exact
#print axioms StochasticFragility.gaussian_sq_mgf_bound
#print axioms StochasticFragility.weighted_chi_square_exp_integrable
#print axioms StochasticFragility.neg_log_one_sub_div_mono
#print axioms StochasticFragility.weighted_chi_square_mgf_log_bound
#print axioms StochasticFragility.weighted_chi_square_mgf_exp_upper_bound

-- Module 2: SpectralBandwidth.lean (11 theorems)
#print axioms StochasticFragility.rate_function_strictly_positive
#print axioms StochasticFragility.rate_function_strictMonoOn
#print axioms StochasticFragility.rate_function_quadratic_lower_bound
#print axioms StochasticFragility.spectral_bandwidth_chernoff_optimal_t
#print axioms StochasticFragility.spectral_bandwidth_chernoff_exponent_minimality
#print axioms StochasticFragility.subgaussian_quad_collapse_probability_upper_bound
#print axioms StochasticFragility.broadband_collapse_probability_upper_bound
#print axioms StochasticFragility.laurent_massart_quadratic_tail_bound
#print axioms StochasticFragility.laurent_massart_inverted_threshold_bound
#print axioms StochasticFragility.spectral_bandwidth_bounds_1_to_m
#print axioms StochasticFragility.narrowband_vs_broadband_exponential_vulnerability

-- Module 3: AnnualRiskAndCodes.lean (9 theorems)
#print axioms StochasticFragility.certified_annual_collapse_rate_bound
#print axioms StochasticFragility.fifty_year_collapse_risk_bound
#print axioms StochasticFragility.poisson_return_period_target_iff
#print axioms StochasticFragility.sufficient_safety_ratio_for_rate_target
#print axioms StochasticFragility.asce7_risk_target_sufficient_barrier
#print axioms StochasticFragility.asce7_fifty_year_sufficient_barrier
#print axioms StochasticFragility.multi_hazard_aftershock_fragility_inflation
#print axioms StochasticFragility.aftershock_catastrophic_regime_flip
#print axioms StochasticFragility.self_centering_zero_drift_preserves_fragility_envelope

-- Module 4: LognormalBreakdown.lean (6 theorems)
#print axioms StochasticFragility.stdNormalCDF_mem_Ioo
#print axioms StochasticFragility.stdNormalCDF_strictMono
#print axioms StochasticFragility.lognormal_fragility_violates_deterministic_barrier
#print axioms StochasticFragility.lognormal_subbarrier_spurious_risk_mass
#print axioms StochasticFragility.narrowband_single_mode_exact_tail
#print axioms StochasticFragility.broadband_lognormal_underestimates_narrowband_pulse
EOF
)"

echo "$OUT"

python3 - "$OUT" <<'PY'
import re, sys
text = sys.argv[1]
allowed = {"propext", "Classical.choice", "Quot.sound"}
matches = re.findall(
    r"'([^']+)'\s+(?:depends on axioms:\s*\[([^\]]*)\]|does not depend on any axioms)",
    text,
    flags=re.S,
)
if len(matches) < 35:
    print(f"FAIL: expected 35 axiom reports, got {len(matches)}")
    sys.exit(1)
bad = []
for name, ax_str in matches:
    axioms = {a.strip() for a in ax_str.split(",") if a.strip()}
    extra = axioms - allowed
    if extra:
        bad.append((name, sorted(extra)))
if bad:
    for name, extra in bad:
        print(f"FAIL: disallowed axioms {extra} in: {name}")
    sys.exit(1)
print(f"PASS: All {len(matches)} core theorems depend ONLY on {sorted(allowed)} (zero sorryAx, zero ofReduceBool).")
PY
