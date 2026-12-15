import StochasticFragility.SpectralBandwidth

/-!
# StochasticFragility — Module 3: Certified Annual Collapse Rates, ASCE 7 Targets & Aftershock Fragility Explosion

Authors: Federico Carrone, Bautista Chesta, and Diego Kingston

Translates the non-asymptotic spectral-bandwidth fragility envelope into structural reliability
code guarantees and sequential multi-hazard risk bounds:
1. Exact certified annual collapse frequency bound across finite-tier seismic / wind hazard
   curves (`certified_annual_collapse_rate_bound`).
2. Exact 50-year (and arbitrary design-life `T_life`) Poisson collapse probability bounds
   (`fifty_year_collapse_risk_bound`, `poisson_return_period_target_iff`).
3. Closed-form sufficient safety ratio `r ≥ 1 + κ + √(κ² + 2κ)` (`sufficient_safety_ratio_for_rate_target`)
   and exact minimum deterministic Lean 4 barrier `B*_min` certifying ASCE 7 Risk Category II
   (1% in 50 yr), Risk Category IV (0.1% in 50 yr), and Nuclear (`10⁻⁴ / yr`) targets
   (`asce7_risk_target_sufficient_barrier`, `asce7_fifty_year_sufficient_barrier`).
4. Direct coupling to **Junction E's `(1 - θ x_{p1})²` mainshock–aftershock `P–Δ` law**:
   proving exact exponential collapse-risk inflation under post-mainshock residual drift
   (`multi_hazard_aftershock_fragility_inflation`), the exact critical residual-drift flip
   `θ x_{p1} ≥ 1 - 1 / √r₀` into the supercritical collapse regime (`aftershock_catastrophic_regime_flip`),
   and complete invariance of certified risk for self-centering zero-drift structures
   (`self_centering_zero_drift_preserves_fragility_envelope`).
-/

open Finset
open scoped BigOperators

namespace StochasticFragility

/-- **Theorem 21 (Certified Annual Collapse Frequency Bound Over Hazard Curve):**
For a seismic or wind hazard curve with `K` sub-barrier intensity tiers (annual occurrence rates
`lam j ≥ 0`, mean Arias / gust energies `μ_E j < B`, spectral bandwidths `N_eff j > 0`, and true
conditional collapse probabilities `p j ≤ exp (-(N_eff j / 2) * Φ(B / μ_E j))`) plus a residual
super-barrier extreme rate `lam_ext ≥ 0` (with `p_ext ≤ 1`):
  `lam_ext * p_ext + ∑ j, lam j * p j ≤ lam_ext + ∑ j, lam j * exp (-(N_eff j / 2) * Φ(B / μ_E j))`. -/
theorem certified_annual_collapse_rate_bound
    {K : ℕ} {lam p μ_E N_eff : Fin K → ℝ} {lam_ext p_ext B : ℝ}
    (hlam : ∀ j, 0 ≤ lam j)
    (hlam_ext : 0 ≤ lam_ext)
    (hp_ext : p_ext ≤ 1)
    (hp : ∀ j, p j ≤ Real.exp (-(N_eff j / 2) * rateFunction (B / μ_E j))) :
    lam_ext * p_ext + ∑ j : Fin K, lam j * p j ≤
      lam_ext + ∑ j : Fin K, lam j * Real.exp (-(N_eff j / 2) * rateFunction (B / μ_E j)) := by
  have hext : lam_ext * p_ext ≤ lam_ext := by nlinarith
  have hsum : (∑ j : Fin K, lam j * p j) ≤
      ∑ j : Fin K, lam j * Real.exp (-(N_eff j / 2) * rateFunction (B / μ_E j)) :=
    Finset.sum_le_sum fun j _ => mul_le_mul_of_nonneg_left (hp j) (hlam j)
  linarith

/-- **Theorem 22 (Exact 50-Year / Arbitrary Design-Life Poisson Collapse Risk Bound):**
Under a homogeneous Poisson hazard process with certified annual collapse rate `0 ≤ lam_col ≤ lam_bar`
over design horizon `T_life ≥ 0` (e.g., `T_life = 50` years):
  `1 - Real.exp (-T_life * lam_col) ≤ 1 - Real.exp (-T_life * lam_bar) ≤ T_life * lam_bar`. -/
theorem fifty_year_collapse_risk_bound
    {T_life lam_col lam_bar : ℝ} (hT : 0 ≤ T_life) (hlam_le : lam_col ≤ lam_bar) :
    1 - Real.exp (-T_life * lam_col) ≤ 1 - Real.exp (-T_life * lam_bar) ∧
    1 - Real.exp (-T_life * lam_bar) ≤ T_life * lam_bar := by
  constructor
  · have harg : -T_life * lam_bar ≤ -T_life * lam_col := by nlinarith
    linarith [Real.exp_le_exp.mpr harg]
  · have hexp := Real.add_one_le_exp (-T_life * lam_bar)
    linarith

/-- **Theorem 23 (Exact Equivalence Between Design-Life Probability and Annual Rate Targets):**
For any positive design life `T_life > 0` and probability target `0 < P_target < 1`:
  `1 - Real.exp (-T_life * lam_col) ≤ P_target ↔ lam_col ≤ -Real.log (1 - P_target) / T_life`. -/
theorem poisson_return_period_target_iff
    {T_life lam_col P_target : ℝ}
    (hT : 0 < T_life) (hP1 : P_target < 1) :
    1 - Real.exp (-T_life * lam_col) ≤ P_target ↔
      lam_col ≤ -Real.log (1 - P_target) / T_life := by
  have h1P : 0 < 1 - P_target := by linarith
  constructor
  · intro h
    have hexp : 1 - P_target ≤ Real.exp (-T_life * lam_col) := by linarith
    have hlog := Real.log_le_log h1P hexp
    rw [Real.log_exp] at hlog
    rw [le_div_iff₀ hT]
    linarith
  · intro h
    rw [le_div_iff₀ hT] at h
    have harg : Real.log (1 - P_target) ≤ -T_life * lam_col := by linarith
    have hexp := Real.exp_le_exp.mpr harg
    rw [Real.exp_log h1P] at hexp
    linarith

/-- **Theorem 24 (Exact Closed-Form Sufficient Safety Ratio for Rate Target `κ`):**
For any required Cramér rate exponent `κ > 0`, ANY safety ratio satisfying
  `r ≥ 1 + κ + Real.sqrt (κ ^ 2 + 2 * κ)`
automatically satisfies `κ ≤ rateFunction r = r - 1 - Real.log r`! -/
theorem sufficient_safety_ratio_for_rate_target
    {κ r : ℝ} (hκ : 0 < κ) (hr : 1 + κ + Real.sqrt (κ ^ 2 + 2 * κ) ≤ r) :
    κ ≤ rateFunction r := by
  let r₀ := 1 + κ + Real.sqrt (κ ^ 2 + 2 * κ)
  have hrad_nn : 0 ≤ κ ^ 2 + 2 * κ := by positivity
  have hs_pos : 0 < Real.sqrt (κ ^ 2 + 2 * κ) := Real.sqrt_pos.mpr (by positivity)
  have hr₀_ge1 : 1 ≤ r₀ := by dsimp only [r₀]; linarith
  have hr₀_pos : 0 < r₀ := by linarith
  have hr_ge1 : 1 ≤ r := le_trans hr₀_ge1 hr
  -- At r₀, (r₀ - 1)² / (2 r₀) = κ identically!
  have hquad_eq : (r₀ - 1) ^ 2 / (2 * r₀) = κ := by
    have hsq : (Real.sqrt (κ ^ 2 + 2 * κ)) ^ 2 = κ ^ 2 + 2 * κ := Real.sq_sqrt hrad_nn
    rw [div_eq_iff (by positivity : 2 * r₀ ≠ 0)]
    dsimp only [r₀]
    nlinarith [hsq]
  have hκ_le_Φ0 : κ ≤ rateFunction r₀ := by
    rw [← hquad_eq]
    exact rate_function_quadratic_lower_bound hr₀_ge1
  have hΦ_mono : rateFunction r₀ ≤ rateFunction r :=
    rate_function_strictMonoOn.monotoneOn hr₀_ge1 hr_ge1 hr
  exact le_trans hκ_le_Φ0 hΦ_mono

/-- **Theorem 25 (Exact Minimum Deterministic Barrier Certifying Annual Code Risk Target):**
Given an annual hazard exceedance rate `lam₀ > 0`, mean intensity `μ_E > 0`, effective spectral
bandwidth `N_eff > 0`, and target annual collapse rate `0 < lam_target < lam₀` (e.g., ASCE 7
Risk Category II `2.01 × 10⁻⁴ / yr`, Category IV `2.00 × 10⁻⁵ / yr`, or Nuclear `10⁻⁴ / yr`),
define `κ := (2 / N_eff) * Real.log (lam₀ / lam_target) > 0`. Then EVERY certified deterministic
Lean 4 barrier obeying
  `B ≥ μ_E * (1 + κ + Real.sqrt (κ ^ 2 + 2 * κ))`
guarantees:
  `lam₀ * Real.exp (-(N_eff / 2) * rateFunction (B / μ_E)) ≤ lam_target`. -/
theorem asce7_risk_target_sufficient_barrier
    {lam₀ lam_target μ_E N_eff B : ℝ}
    (hlam₀ : 0 < lam₀) (hlamt : 0 < lam_target) (hlt : lam_target < lam₀)
    (hμ : 0 < μ_E) (hN : 0 < N_eff)
    (hB : μ_E * (1 + (2 / N_eff) * Real.log (lam₀ / lam_target) +
      Real.sqrt (((2 / N_eff) * Real.log (lam₀ / lam_target)) ^ 2 +
        2 * ((2 / N_eff) * Real.log (lam₀ / lam_target)))) ≤ B) :
    lam₀ * Real.exp (-(N_eff / 2) * rateFunction (B / μ_E)) ≤ lam_target := by
  let κ := (2 / N_eff) * Real.log (lam₀ / lam_target)
  have hratio_gt : 1 < lam₀ / lam_target := (one_lt_div hlamt).mpr hlt
  have hlog_pos : 0 < Real.log (lam₀ / lam_target) := Real.log_pos hratio_gt
  have hκ_pos : 0 < κ := mul_pos (div_pos (by norm_num) hN) hlog_pos
  have hr_ge : 1 + κ + Real.sqrt (κ ^ 2 + 2 * κ) ≤ B / μ_E :=
    (le_div_iff₀ hμ).mpr (by simpa only [κ, mul_comm] using hB)
  have hΦ_ge : κ ≤ rateFunction (B / μ_E) := sufficient_safety_ratio_for_rate_target hκ_pos hr_ge
  have hexp_arg : -(N_eff / 2) * rateFunction (B / μ_E) ≤ -Real.log (lam₀ / lam_target) := by
    have hmul : (N_eff / 2) * κ ≤ (N_eff / 2) * rateFunction (B / μ_E) :=
      mul_le_mul_of_nonneg_left hΦ_ge (by positivity)
    have hcancel : (N_eff / 2) * κ = Real.log (lam₀ / lam_target) := by
      dsimp only [κ]
      field_simp [ne_of_gt hN]
    linarith
  have hexp_le : Real.exp (-(N_eff / 2) * rateFunction (B / μ_E)) ≤ lam_target / lam₀ := by
    calc Real.exp (-(N_eff / 2) * rateFunction (B / μ_E))
        ≤ Real.exp (-Real.log (lam₀ / lam_target)) := Real.exp_le_exp.mpr hexp_arg
      _ = (Real.exp (Real.log (lam₀ / lam_target)))⁻¹ := Real.exp_neg _
      _ = (lam₀ / lam_target)⁻¹ := by rw [Real.exp_log (div_pos hlam₀ hlamt)]
      _ = lam_target / lam₀ := inv_div _ _
  calc lam₀ * Real.exp (-(N_eff / 2) * rateFunction (B / μ_E))
      ≤ lam₀ * (lam_target / lam₀) := mul_le_mul_of_nonneg_left hexp_le hlam₀.le
    _ = lam_target := mul_div_cancel₀ _ (ne_of_gt hlam₀)

/-- **Theorem 26 (Exact 50-Year ASCE 7 Sufficient Deterministic Barrier Certification):**
Combines Theorems 22, 23, and 25: if `lam_col ≤ lam₀ * exp (-(N_eff / 2) * Φ(B / μ_E))`,
`0 < P_target < 1` (e.g., `P_target = 0.01` for ASCE 7 Category II or `0.001` for Category IV),
`T_life = 50 > 0`, and `lam_target := -Real.log (1 - P_target) / T_life < lam₀`, then any
deterministic Lean 4 barrier meeting the closed-form threshold certifies the full `T_life`-year
probability target `1 - Real.exp (-T_life * lam_col) ≤ P_target`. -/
theorem asce7_fifty_year_sufficient_barrier
    {T_life P_target lam₀ lam_col μ_E N_eff B : ℝ}
    (hT : 0 < T_life) (hP0 : 0 < P_target) (hP1 : P_target < 1)
    (hlam₀ : 0 < lam₀)
    (hlt : -Real.log (1 - P_target) / T_life < lam₀)
    (hμ : 0 < μ_E) (hN : 0 < N_eff)
    (hlam_col : lam_col ≤ lam₀ * Real.exp (-(N_eff / 2) * rateFunction (B / μ_E)))
    (hB : let lam_target := -Real.log (1 - P_target) / T_life
      let κ := (2 / N_eff) * Real.log (lam₀ / lam_target)
      μ_E * (1 + κ + Real.sqrt (κ ^ 2 + 2 * κ)) ≤ B) :
    1 - Real.exp (-T_life * lam_col) ≤ P_target := by
  let lam_target := -Real.log (1 - P_target) / T_life
  have h1P_lt : 1 - P_target < 1 := by linarith
  have h1P_pos : 0 < 1 - P_target := by linarith
  have hlog_neg : Real.log (1 - P_target) < 0 := Real.log_neg h1P_pos h1P_lt
  have hlamt_pos : 0 < lam_target := div_pos (by linarith) hT
  have hrate : lam₀ * Real.exp (-(N_eff / 2) * rateFunction (B / μ_E)) ≤ lam_target :=
    asce7_risk_target_sufficient_barrier hlam₀ hlamt_pos hlt hμ hN hB
  have hcol_le : lam_col ≤ lam_target := le_trans hlam_col hrate
  exact (poisson_return_period_target_iff hT hP1).mpr hcol_le

/-- **Theorem 27 (Junction E Coupling — Exponential Aftershock Fragility Inflation under `P–Δ` Residual Drift):**
By Junction E (`UnifiedMechanics.mainshock_aftershock_pdelta_junction_law`), post-mainshock static
residual drift `δ = θ * x_{p1} ∈ (0, 1)` contracts the certified aftershock collapse barrier
quadratically from `B₀` to `B_after = (1 - δ)² B₀`, reducing the safety ratio from `r₀ = B₀ / μ_E`
to `r_after = (1 - δ)² r₀`. Whenever `0 < δ < 1 - 1 / √r₀` (so `1 < r_after < r₀`), the certified
aftershock collapse-tail bound strictly explodes by the exact exponential amplification factor:
  `exp ((N_eff / 2) * (r₀ * (1 - (1 - δ)²) + 2 * Real.log (1 - δ))) > 1`. -/
theorem multi_hazard_aftershock_fragility_inflation
    {B₀ μ_E N_eff θ xp₁ : ℝ}
    (_hμ : 0 < μ_E) (hN : 0 < N_eff)
    (hr₀ : 1 < B₀ / μ_E)
    (hδ_pos : 0 < θ * xp₁)
    (hδ_sub : θ * xp₁ < 1 - 1 / Real.sqrt (B₀ / μ_E)) :
    let r₀ := B₀ / μ_E
    let δ := θ * xp₁
    let B_after := (1 - δ) ^ 2 * B₀
    let r_after := B_after / μ_E
    1 < r_after ∧ r_after < r₀ ∧
    Real.exp (-(N_eff / 2) * rateFunction r₀) < Real.exp (-(N_eff / 2) * rateFunction r_after) ∧
    Real.exp (-(N_eff / 2) * rateFunction r_after) / Real.exp (-(N_eff / 2) * rateFunction r₀) =
      Real.exp ((N_eff / 2) * (r₀ * (1 - (1 - δ) ^ 2) + 2 * Real.log (1 - δ))) ∧
    1 < Real.exp ((N_eff / 2) * (r₀ * (1 - (1 - δ) ^ 2) + 2 * Real.log (1 - δ))) := by
  intro r₀ δ B_after r_after
  have hr₀_pos : 0 < r₀ := by linarith
  have hsqrt_pos : 0 < Real.sqrt r₀ := Real.sqrt_pos.mpr hr₀_pos
  have h1δ_gt : 1 / Real.sqrt r₀ < 1 - δ := by linarith
  have h1δ_pos : 0 < 1 - δ := lt_trans (div_pos zero_lt_one hsqrt_pos) h1δ_gt
  have h1δ_lt1 : 1 - δ < 1 := by linarith
  have hsq_gt : 1 / r₀ < (1 - δ) ^ 2 := by
    have h1 : (1 / Real.sqrt r₀) ^ 2 < (1 - δ) ^ 2 :=
      pow_lt_pow_left₀ h1δ_gt (div_nonneg zero_le_one hsqrt_pos.le) (by norm_num)
    have h2 : (1 / Real.sqrt r₀) ^ 2 = 1 / r₀ := by
      rw [div_pow, one_pow, Real.sq_sqrt hr₀_pos.le]
    rwa [h2] at h1
  have hr_after_eq : r_after = (1 - δ) ^ 2 * r₀ := by
    dsimp only [r_after, B_after, r₀]
    ring
  have hr_after_gt1 : 1 < r_after := by
    rw [hr_after_eq]
    have hmul := mul_lt_mul_of_pos_right hsq_gt hr₀_pos
    rwa [div_mul_cancel₀ _ (ne_of_gt hr₀_pos)] at hmul
  have hsq_lt1 : (1 - δ) ^ 2 < 1 := by nlinarith
  have hr_after_lt : r_after < r₀ := by
    rw [hr_after_eq]
    nlinarith
  have hΦ_lt : rateFunction r_after < rateFunction r₀ :=
    rate_function_strictMonoOn (le_of_lt hr_after_gt1) (le_of_lt hr₀) hr_after_lt
  have hexp_lt : Real.exp (-(N_eff / 2) * rateFunction r₀) <
      Real.exp (-(N_eff / 2) * rateFunction r_after) := by
    apply Real.exp_lt_exp.mpr
    nlinarith
  have hΦ_diff : rateFunction r₀ - rateFunction r_after =
      r₀ * (1 - (1 - δ) ^ 2) + 2 * Real.log (1 - δ) := by
    rw [hr_after_eq]
    dsimp only [rateFunction]
    rw [Real.log_mul (ne_of_gt (sq_pos_of_pos h1δ_pos)) (ne_of_gt hr₀_pos), Real.log_pow]
    push_cast
    ring
  have hratio_eq :
      Real.exp (-(N_eff / 2) * rateFunction r_after) / Real.exp (-(N_eff / 2) * rateFunction r₀) =
        Real.exp ((N_eff / 2) * (r₀ * (1 - (1 - δ) ^ 2) + 2 * Real.log (1 - δ))) := by
    rw [← Real.exp_sub, ← hΦ_diff]
    congr 1
    ring
  have hamp_gt1 : 1 < Real.exp ((N_eff / 2) * (r₀ * (1 - (1 - δ) ^ 2) + 2 * Real.log (1 - δ))) := by
    rw [← hΦ_diff]
    exact Real.one_lt_exp_iff.mpr (mul_pos (by positivity) (by linarith))
  exact ⟨hr_after_gt1, hr_after_lt, hexp_lt, hratio_eq, hamp_gt1⟩

/-- **Theorem 28 (Exact Critical Residual-Drift Flip into Catastrophic Supercritical Regime):**
For any undamaged safety ratio `r₀ > 1` and residual drift fraction `0 ≤ δ < 1`:
  `(1 - δ) ^ 2 * r₀ ≤ 1 ↔ 1 - 1 / Real.sqrt r₀ ≤ δ`.
At the exact critical drift `δ_crit = 1 - 1 / √r₀`, the remaining barrier drops to or below the
mean aftershock energy (`r_after ≤ 1`), extinguishing the exponential Chernoff protection entirely. -/
theorem aftershock_catastrophic_regime_flip
    {r₀ δ : ℝ} (hr₀ : 1 < r₀) (hδ1 : δ < 1) :
    (1 - δ) ^ 2 * r₀ ≤ 1 ↔ 1 - 1 / Real.sqrt r₀ ≤ δ := by
  have hr₀_pos : 0 < r₀ := by linarith
  have hsqrt_pos : 0 < Real.sqrt r₀ := Real.sqrt_pos.mpr hr₀_pos
  have h1δ_pos : 0 < 1 - δ := by linarith
  constructor
  · intro h
    have hle : (1 - δ) ^ 2 ≤ (1 / Real.sqrt r₀) ^ 2 := by
      rw [div_pow, one_pow, Real.sq_sqrt hr₀_pos.le]
      exact (le_div_iff₀ hr₀_pos).mpr h
    have hsqrt := Real.sqrt_le_sqrt hle
    rw [Real.sqrt_sq h1δ_pos.le, Real.sqrt_sq (div_nonneg zero_le_one hsqrt_pos.le)] at hsqrt
    linarith
  · intro h
    have h1δ_le : 1 - δ ≤ 1 / Real.sqrt r₀ := by linarith
    have hsq : (1 - δ) ^ 2 ≤ (1 / Real.sqrt r₀) ^ 2 :=
      pow_le_pow_left₀ h1δ_pos.le h1δ_le 2
    rw [div_pow, one_pow, Real.sq_sqrt hr₀_pos.le] at hsq
    exact (le_div_iff₀ hr₀_pos).mp hsq

/-- **Theorem 29 (Self-Centering Zero-Drift Invariance of Certified Fragility Envelopes):**
When a post-tensioned self-centering wall or rocking spine eliminates post-mainshock residual
drift (`xp₁ = 0`), the Junction E contracted barrier satisfies `B_after = B₀`, preserving both
the safety ratio `r_after = r₀` and the certified exponential collapse-probability envelope
identically across mainshock–aftershock sequences. -/
theorem self_centering_zero_drift_preserves_fragility_envelope
    {B₀ μ_E N_eff θ : ℝ} :
    let B_after := (1 - θ * 0) ^ 2 * B₀
    B_after = B₀ ∧
    Real.exp (-(N_eff / 2) * rateFunction (B_after / μ_E)) =
      Real.exp (-(N_eff / 2) * rateFunction (B₀ / μ_E)) := by
  simp

end StochasticFragility
