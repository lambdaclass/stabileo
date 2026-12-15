# Paper 3 — Exact Minimum Arias Intensity for a Coulomb Friction-Pendulum Base Isolator

**Exact Minimum Arias Intensity for a Coulomb Friction-Pendulum Base Isolator: First-Order Reversal Cascade, Weak-Friction Asymptotics, and the Factor-of-Two Breakdown of Equivalent Linearization**

Part of [`research-structural-engineering`](../../README.md).

## Contents

| Path | Description |
|---|---|
| [`main.typ`](main.typ), [`refs.bib`](refs.bib) | Publication-ready Typst manuscript & BibTeX bibliography. |
| [`paper.md`](paper.md) | Full manuscript in Markdown (*Proc. R. Soc. A* / *Earthq. Eng. Struct. Dyn.* structure: Theorems 1–6, 1960–2026 literature audit, certified tables, 6 real FPS isolator benchmarks, elastoplastic ratcheting contrast, honest scope & limitations). |
| [`main.tex`](main.tex) | Companion LaTeX manuscript. |
| [`../../FrictionIsolator/HalfCycle.lean`](../../FrictionIsolator/HalfCycle.lean) | Lean 4 formalization of Theorems 1 & 2: exact centered-basis Hilbert projection `C_fric`, Pontryagin transversality derivative `hasDerivAt_C_fric`, 4-line long-time bound `half_cycle_long_time_lower` ($T \ge \pi$), global Regime I & II lower bounds, exact closed-form trajectory attainment with strict interior velocity positivity $\dot x^*(t) > 0$, and exact 0-reversal formula `E0_exact_formula` with limit $E_0(\mu) \to 2/\pi$. |
| [`../../FrictionIsolator/MultiReversal.lean`](../../FrictionIsolator/MultiReversal.lean) | Lean 4 formalization of Theorems 3 & 4: unified $(\Phi_K, \Psi_K)$ differential identity $\Psi_K' = \frac{4}{\sin T}\Phi_K'$, Cauchy–Schwarz uniform-increment collapse, exact $K$-reversal parametric solution `EK_exact_parametric`, $K \ge 2$ elimination above $\mu \ge 1/3$, exact first-order threshold $\mu_c \in (7/20, 2/5)$ (`monotonic_optimal_above_mu_c`, `reversal_beats_monotonic_below_mu_c`), and discontinuous amplitude jump `first_order_amplitude_jump`. |
| [`../../FrictionIsolator/GlobalOptimality.lean`](../../FrictionIsolator/GlobalOptimality.lean) | Lean 4 formalization of complete global Bellman optimality across ALL finite-reversal piecewise-monotone trajectories: `V_star_mono`, same-sign continuation subadditivity (`V0_same_sign_subadd`, `bellman_subsolution_same_sign`), Regime II reversal subsolution, complete 2-case analytic deadband lemma (`deadband_no_advantage`), upward/downward master Bellman subsolution, and `global_optimality_all_chains`. |
| [`../../FrictionIsolator/WeakFriction.lean`](../../FrictionIsolator/WeakFriction.lean) | Lean 4 formalization of Theorem 5: Filippov-safe smooth polar universal bound `polar_universal_lower_bound_4mu` ($\ge 4\mu$), non-asymptotic global lower bound `(16/π)μ - C₂ μ² ≤ EK K μ`, exact two-term sandwich `E_star_two_term_sandwich`, full $\varepsilon$–$\delta$ first- and second-order limits (`weak_friction_tendsto_16_div_pi`, `weak_friction_second_order_limit`), and exact factor-of-2 Den Hartog breakdown (`den_hartog_factor_of_two`). |
| [`../../FrictionIsolator/ElastoplasticContrast.lean`](../../FrictionIsolator/ElastoplasticContrast.lean) | Lean 4 formalization of Theorem 6: Drenick's exact viscous bound `drenick_viscous_exact_4zeta` ($\ge 4\zeta$), damped elastoplastic (EPP) bound `epp_damped_lower_bound` ($\ge 8\zeta(\Delta - 1/2)$), and the undamped EPP ratcheting paradox `epp_undamped_infimum_zero` ($\inf \mathcal{E}_{\text{EPP}}(\Delta; 0) = 0$ for all $\Delta > 1$). |
| [`code/verify_isolator.py`](code/verify_isolator.py) | Zero-dependency Python 3 verification suite: 34-digit directed-rounding (`ROUND_FLOOR`/`ROUND_CEILING`) interval certification of $\mu_c^{(K)}$ for $K = 1,\dots,10$, independent RK4 ODE integration across $\mu \in [0.01, 1.0]$ ($K^* = 0\dots 49$), exhaustive Bellman subsolution check, 6 real FPS base-isolator engineering benchmarks, and RK4 verification of undamped EPP ratcheting. |
| [`code/verified_results.json`](code/verified_results.json) | Machine-readable JSON output emitted by `code/verify_isolator.py`. |
| [`scripts/check-axioms.sh`](scripts/check-axioms.sh) | Static source audit + Lean 4 kernel `#print axioms` audit across all 41 core theorems. |
| [`scripts/run-benchmarks.sh`](scripts/run-benchmarks.sh) | Re-runs `code/verify_isolator.py` end-to-end. |

## Quick Reproduction

From the repository root:

```bash
# 1. Build the Lean 4 proof library
lake build FrictionIsolator

# 2. Verify zero sorry and core axioms only across all 41 theorems
./papers/07-friction-pendulum-arias/scripts/check-axioms.sh

# 3. Run the directed-rounding interval-arithmetic & RK4 ODE verification suite
./papers/07-friction-pendulum-arias/scripts/run-benchmarks.sh
```
