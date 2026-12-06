# Paper 2 — Minimum Arias Intensity for Overturning a Slender Rocking Block

**Minimum Arias Intensity for Overturning a Slender Rocking Block: A Restitution Threshold and a Weak-Loss Limit**

Part of [`research-structural-engineering`](../../README.md).

## Contents

| Path | Description |
|---|---|
| [`main.typ`](main.typ), [`refs.bib`](refs.bib) | Publication-ready Typst manuscript & BibTeX bibliography. |
| [`paper.md`](paper.md) | Full manuscript in Markdown (*Proc. R. Soc. A* structure, Theorems 1–6, certified tables, physical benchmarks, honest scope & limitations). |
| [`main.tex`](main.tex) | Companion LaTeX manuscript. |
| [`../../RockingOverturning/Core.lean`](../../RockingOverturning/Core.lean) | Lean 4 formalization of Theorem 1 (exact 0-impact floor `F(x) = 2(1-x)_+^2`, optimal pulse `u₀(t) = 2 e^{-t}`, combined PGA–Arias curve) and Theorem 2 (exact single-swing Hilbert projection `C_swing`, terminal launch-speed clipping `C_swing_mono_ge_one`, finite-chain telescoping `telescoping_chain_lower_bound`, and zero-fixed-point Bellman regression `unguarded_bellman_admits_zero`). |
| [`../../RockingOverturning/ExcursionPositivity.lean`](../../RockingOverturning/ExcursionPositivity.lean) | Lean 4 formalization of exact single-swing ODE attainment (`projected_swing_ode_and_energy`) and strict interior excursion positivity `φ*(t) > 0` on `(-L, L)` for all `x, y ≥ 0, L > 0` (`projected_swing_strictly_positive`). |
| [`../../RockingOverturning/PhaseTransition.lean`](../../RockingOverturning/PhaseTransition.lean) | Lean 4 formalization of Theorem 3: exact global restitution phase transition at `r_c = 1/2` (`phase_transition_below_half` for all `0 < r ≤ 1/2`, and explicit 1-impact strict converse `phase_transition_above_half_strict` for all `1/2 < r < 1`). |
| [`../../RockingOverturning/Certificates.lean`](../../RockingOverturning/Certificates.lean) | Lean 4 formalization of Theorem 4 (exact rational local pumping slope `k*(r) = 6(1-r)/(1-r+r²)`, narrowed `√3 - 1` optimal-pump sub-uplift threshold, and finite-amplitude sub-uplift bang-bang remark) and Theorem 6 (both branches of sharp linear storage `k_phys(r)`, clipped terminal floor, and certified quadratic storage framework `quad_cert_chain_lower_bound`). |
| [`../../RockingOverturning/WeakLossLimit.lean`](../../RockingOverturning/WeakLossLimit.lean) | Lean 4 formalization of Theorem 5 core ingredients: exact weak-loss integrand, Lebesgue integrability `C_lim_integrable`, strict lower bound `4 < C_lim`, AM-GM stepwise lower kernel, `O(√δ)` localization, exact vanishing-`A` Riemann-sum upper step, and exact quartic slenderness scaling. |
| [`../../RockingOverturning/WeakLossAsymptotics.lean`](../../RockingOverturning/WeakLossAsymptotics.lean) | Complete Lean 4 formalization of Theorem 5: exact non-asymptotic upper bound `infChainEnergy r / (1-r) ≤ C_lim/r + 16(1-r)/r` for all `r ∈ (1/2, 1)` (`weak_loss_nonasymptotic_upper`) and the full ε–δ limit `Tendsto (fun r => infChainEnergy r / (1 - r)) (nhdsWithin 1 (Set.Iio 1)) (nhds C_lim)` (`weak_loss_tendsto_C_lim`). |
| [`code/verify_rocking.py`](code/verify_rocking.py) | Zero-dependency Python 3 verification suite: high-precision `C_lim = 5.50302258872...`, directed-rounding (`ROUND_FLOOR`/`ROUND_CEILING`, 34-digit `Decimal`) all-$L \in (0, \infty)$ interval-arithmetic certificates for exact rational quadratic witnesses `(a, b) ∈ ℚ²`, independent RK4 ODE verification of every feasible multi-impact upper chain, classical pulse & DeJong (2012) bang-bang comparisons, nonlinear 0-impact Housner shooting check, and six real rocking structures. |
| [`code/verify_nonlinear_multi.py`](code/verify_nonlinear_multi.py) | Exact nonlinear multi-impact Housner Pontryagin 2-point BVP shooting verification (`θ'' = -sin(α - θ) + u_g cos(α - θ)`): single-swing error vs. linear/tan², nonlinear 1-impact restitution threshold `r_c(α)`, and multi-impact Theorem 5 chains up to `N = 372` impacts (`nonlinear_multi_results.json`). |
| [`code/verified_results.json`](code/verified_results.json), [`code/nonlinear_multi_results.json`](code/nonlinear_multi_results.json) | Machine-readable JSON outputs emitted by both verification suites. |
| [`scripts/check-axioms.sh`](scripts/check-axioms.sh) | Static source audit + Lean 4 kernel `#print axioms` audit across all 33 core theorems. |
| [`scripts/run-benchmarks.sh`](scripts/run-benchmarks.sh) | Re-runs both `code/verify_rocking.py` and `code/verify_nonlinear_multi.py` end-to-end. |

## Quick Reproduction

From the repository root:

```bash
# 1. Build the Lean 4 proof library
lake build RockingOverturning

# 2. Verify zero sorry and core axioms only across all 33 theorems
./papers/06-rocking-overturning/scripts/check-axioms.sh

# 3. Run the directed-rounding interval-arithmetic, RK4 ODE, and nonlinear multi-impact suites
./papers/06-rocking-overturning/scripts/run-benchmarks.sh
```
