#!/usr/bin/env bash
set -euo pipefail

# Verify zero-sorry build and strict allow-list axiom footprints for all 43 core theorems in NonlinearPounding.
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../../../../../lean" && pwd)"
cd "$ROOT"

export PATH="$HOME/.elan/bin:$PATH"
BUILD_OUT="$(lake build NonlinearPounding 2>&1)"
echo "$BUILD_OUT"
if echo "$BUILD_OUT" | grep -E '(^| )(error|warning):' >/dev/null; then
  echo "ERROR: lake build NonlinearPounding emitted warnings or errors!" >&2
  exit 1
fi

if grep -rn '\bsorry\b' NonlinearPounding/ NonlinearPounding.lean; then
  echo "ERROR: found sorry in NonlinearPounding!" >&2
  exit 1
fi

TMP_FILE="$(mktemp --suffix=.lean)"
trap 'rm -f "$TMP_FILE"' EXIT

THEOREMS=(
  # DifferenceODE (12 theorems)
  NonlinearPounding.equal_period_difference_ode_exact
  NonlinearPounding.bilinear_inelastic_deficit_eq
  NonlinearPounding.play_operator_maximum_principle
  NonlinearPounding.play_operator_elastic_zero
  NonlinearPounding.damped_impulse_antideriv_hasDerivAt
  NonlinearPounding.damped_impulse_half_cycle_integral
  NonlinearPounding.damped_impulse_L1_norm_exact
  NonlinearPounding.duhamel_difference_ode_solution
  NonlinearPounding.duhamel_Linf_bound
  NonlinearPounding.equal_period_universal_separation_bound
  NonlinearPounding.equal_period_srss_safe_zone
  NonlinearPounding.equal_period_asymmetric_srss_safe_zone
  # ReboundBreakdown (8 theorems)
  NonlinearPounding.free_vibration_exact_ode
  NonlinearPounding.epp_free_rebound_no_reverse_yield
  NonlinearPounding.equal_period_rebound_separation_exact
  NonlinearPounding.equal_peak_rebound_srss_factorization
  NonlinearPounding.equal_period_srss_threshold_exact
  NonlinearPounding.equal_period_ec8_07srss_threshold_exact
  NonlinearPounding.equal_period_zeta5_concrete_bounds
  NonlinearPounding.bilinear_hardening_rebound_separation
  # SelfCenteringParadox (14 theorems)
  NonlinearPounding.flag_lower_pos_of_pos
  NonlinearPounding.flag_upper_neg_of_neg
  NonlinearPounding.flag_lower_le_upper
  NonlinearPounding.self_centering_zero_residual
  NonlinearPounding.ra_srss_collapses_on_self_centering
  NonlinearPounding.sc_seg1_ode_and_endpoints
  NonlinearPounding.sc_seg2_pos_ode_and_c1_match
  NonlinearPounding.sc_seg2_zero_ode_and_c1_match
  NonlinearPounding.sc_period_ratio_pos_exact
  NonlinearPounding.sc_period_ratio_zero_exact
  NonlinearPounding.sc_period_ratio_zero_lower_bound
  NonlinearPounding.sc_period_ratio_zero_gt_two_at_mu6
  NonlinearPounding.sc_period_ratio_pos_gt_two_at_mu6_alpha005
  NonlinearPounding.antiphase_period_doubling_reaches_abs_sum
  # UnequalPeriodAndDDC (9 theorems)
  NonlinearPounding.symmetric_yielding_zero_separation
  NonlinearPounding.residual_plus_dynamic_decomposition
  NonlinearPounding.residual_plus_dynamic_attained
  NonlinearPounding.residual_plus_dynamic_attained_nonpos
  NonlinearPounding.kasai_ddc_rho_pos
  NonlinearPounding.kasai_ddc_rho_le_one
  NonlinearPounding.kasai_ddc_strictly_below_srss
  NonlinearPounding.kasai_ddc_fails_in_rebound_regime
  NonlinearPounding.linear_safe_zone_destroyed_by_asymmetry
)

{
  echo "import NonlinearPounding"
  for thm in "${THEOREMS[@]}"; do
    echo "#print axioms $thm"
  done
} > "$TMP_FILE"

OUT="$(lake env lean "$TMP_FILE" 2>&1)"
echo "$OUT"

EXPECTED_COUNT=43
if [ "${#THEOREMS[@]}" -ne "$EXPECTED_COUNT" ]; then
  echo "ERROR: THEOREMS manifest has ${#THEOREMS[@]} entries, expected $EXPECTED_COUNT!" >&2
  exit 1
fi
python3 - "$OUT" "$EXPECTED_COUNT" "${THEOREMS[@]}" <<'PY'
import re
import sys

out = sys.argv[1]
expected_count = int(sys.argv[2])
expected = set(sys.argv[3:])
allowed = {"propext", "Classical.choice", "Quot.sound"}

if "error:" in out or "warning:" in out:
    print("ERROR: Lean reported errors or warnings!", file=sys.stderr)
    sys.exit(1)

# Normalize Lean line-wrapping inside axiom lists `[propext,\n Classical.choice,\n Quot.sound]`
norm = re.sub(r"\n\s+", " ", out.strip())
seen = set()
for line in norm.splitlines():
    line = line.strip()
    if not line:
        continue
    m_none = re.match(r"^'([^']+)' does not depend on any axioms$", line)
    if m_none:
        seen.add(m_none.group(1))
        continue
    m_ax = re.match(r"^'([^']+)' depends on axioms: \[([^\]]*)\]$", line)
    if m_ax:
        name = m_ax.group(1)
        axs = {a.strip() for a in m_ax.group(2).split(",") if a.strip()}
        bad = axs - allowed
        if bad:
            print(f"ERROR: {name} uses disallowed axioms: {sorted(bad)}", file=sys.stderr)
            sys.exit(1)
        seen.add(name)
        continue
    print(f"ERROR: unexpected line in axiom output: {line}", file=sys.stderr)
    sys.exit(1)

if seen != expected or len(seen) != expected_count:
    missing = sorted(expected - seen)
    extra = sorted(seen - expected)
    print(f"ERROR: theorem mismatch (seen={len(seen)}, expected={expected_count}, missing={missing}, extra={extra})", file=sys.stderr)
    sys.exit(1)

print(f"PASS: NonlinearPounding strict allow-list axiom audit clean ({len(seen)}/{expected_count} core theorems verified, axioms subset of {sorted(allowed)}, 0 sorry).")
PY
