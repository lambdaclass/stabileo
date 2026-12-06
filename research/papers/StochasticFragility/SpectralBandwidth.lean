import StochasticFragility.ChernoffCore

/-!
# StochasticFragility — Module 2: Exact Non-Asymptotic Sub-Gaussian & Spectral-Bandwidth Fragility Envelopes

Authors: Federico Carrone, Bautista Chesta, and Diego Kingston

Proves the main OP-10 closed-form collapse probability envelopes above the deterministic Lean 4
barrier `B*`:
1. Exact properties of the Chernoff–Cramér rate function `Φ(r) = r - 1 - log r`: strict positivity,
   strict monotonicity on `[1, ∞)`, and exact sharp rational lower bound `(r - 1)² / (2r) ≤ Φ(r)`.
2. Exact optimal Chernoff tilt `t* = (1 - μ_E / B*) / (2 σ_max²)` and global optimality across
   `[0, 1 / (2 σ_max²))`.
3. **Main Theorem (`broadband_collapse_probability_upper_bound`)**: For ANY mean Arias / gust
   energy `μ_E < B*` (`r = B* / μ_E > 1`), effective spectral bandwidth `N_eff = μ_E / σ_max²`:
     `(μ Fail).toReal ≤ Real.exp (-(N_eff / 2) * (r - 1 - Real.log r))`.
   Also proved for abstract sub-gamma / sub-Gaussian quadratic intensities
   (`subgaussian_quad_collapse_probability_upper_bound`).
4. **Laurent–Massart (2000) Quadratic Tail Bounds** (`laurent_massart_quadratic_tail_bound` &
   explicit closed-form inverted threshold `laurent_massart_inverted_threshold_bound`).
5. **Spectral-Bandwidth Sandwich & Exponential Narrowband Vulnerability**
   (`spectral_bandwidth_bounds_1_to_m` proving `1 ≤ N_eff ≤ N_PR ≤ m` with exact single-mode and
   white-noise attainment, and `narrowband_vs_broadband_exponential_vulnerability` proving exact
   multiplicative amplification `exp (((N₂ - N₁) / 2) * (r - 1 - log r)) > 1`).
-/

open MeasureTheory ProbabilityTheory Set Finset
open scoped BigOperators ENNReal

namespace StochasticFragility

/-- The exact non-asymptotic chi-square / gamma Cramér rate function `Φ(r) = r - 1 - log r`. -/
noncomputable def rateFunction (r : ℝ) : ℝ := r - 1 - Real.log r

/-- **Theorem 10 (Strict Positivity of the Rate Function):**
For every safety ratio `r > 1`, `rateFunction r = r - 1 - Real.log r > 0`. -/
theorem rate_function_strictly_positive {r : ℝ} (hr : 1 < r) :
    0 < rateFunction r := by
  dsimp only [rateFunction]
  have h := Real.log_lt_sub_one_of_pos (by linarith : 0 < r) (ne_of_gt hr)
  linarith

/-- Helper: derivative of `rateFunction` at any nonzero `x`. -/
private lemma hasDerivAt_rateFunction {x : ℝ} (hx0 : x ≠ 0) :
    HasDerivAt rateFunction (1 - x⁻¹) x := by
  have h : HasDerivAt (fun i : ℝ => i - 1 - Real.log i) (1 - x⁻¹) x :=
    ((hasDerivAt_id' x).sub_const 1).sub (Real.hasDerivAt_log hx0)
  exact h

/-- **Theorem 11 (Strict Monotonicity of the Rate Function on `[1, ∞)`):**
Increasing the safety ratio `r = B* / μ_E` strictly increases the exponential decay rate `Φ(r)`. -/
theorem rate_function_strictMonoOn :
    StrictMonoOn rateFunction (Set.Ici (1 : ℝ)) := by
  refine strictMonoOn_of_deriv_pos (convex_Ici 1) ?_ ?_
  · intro x hx
    have hx0 : x ≠ 0 := by linarith [Set.mem_Ici.mp hx]
    exact (hasDerivAt_rateFunction hx0).continuousAt.continuousWithinAt
  · intro x hx
    rw [interior_Ici] at hx
    have hx_gt : 1 < x := Set.mem_Ioi.mp hx
    have hx0 : x ≠ 0 := by linarith
    rw [(hasDerivAt_rateFunction hx0).deriv]
    have hinv : x⁻¹ < 1 := (inv_lt_one_iff₀).mpr (Or.inr hx_gt)
    linarith

/-- **Theorem 12 (Exact Sharp Rational Lower Bound on the Rate Function):**
For every `r ≥ 1`, `rateFunction r = r - 1 - Real.log r ≥ (r - 1) ^ 2 / (2 * r)`,
with exact equality at `r = 1`. -/
theorem rate_function_quadratic_lower_bound {r : ℝ} (hr : 1 ≤ r) :
    (r - 1) ^ 2 / (2 * r) ≤ rateFunction r := by
  let g : ℝ → ℝ := fun u => rateFunction u - (u - 1) ^ 2 / (2 * u)
  have hg1 : g 1 = 0 := by simp [g, rateFunction]
  have hderiv : ∀ u ∈ Set.Ici (1 : ℝ), HasDerivAt g ((u - 1) ^ 2 / (2 * u ^ 2)) u := by
    intro u hu
    have hu0 : u ≠ 0 := by linarith [Set.mem_Ici.mp hu]
    have h1 : HasDerivAt rateFunction (1 - u⁻¹) u := hasDerivAt_rateFunction hu0
    have h2 : HasDerivAt (fun s => (s - 1) ^ 2) (2 * (u - 1) ^ 1 * 1) u :=
      ((hasDerivAt_id' u).sub_const 1).pow 2
    have h3 : HasDerivAt (fun s => 2 * s) (2 * 1) u := (hasDerivAt_id' u).const_mul 2
    have hq : HasDerivAt (fun s => (s - 1) ^ 2 / (2 * s))
        ((2 * (u - 1) ^ 1 * 1 * (2 * u) - (u - 1) ^ 2 * (2 * 1)) / (2 * u) ^ 2) u :=
      h2.div h3 (by positivity)
    have hsub := h1.sub hq
    convert hsub using 1
    field_simp [hu0]
    ring
  have hmono : MonotoneOn g (Set.Ici (1 : ℝ)) := by
    refine monotoneOn_of_deriv_nonneg (convex_Ici 1)
      (fun u hu => (hderiv u hu).continuousAt.continuousWithinAt)
      (fun u hu => (hderiv u (interior_subset hu)).differentiableAt.differentiableWithinAt)
      (fun u hu => ?_)
    rw [interior_Ici] at hu
    have hu_ci : u ∈ Set.Ici (1 : ℝ) := le_of_lt (Set.mem_Ioi.mp hu)
    rw [(hderiv u hu_ci).deriv]
    positivity
  have hge : g 1 ≤ g r := hmono (le_rfl : (1 : ℝ) ≤ 1) hr hr
  rw [hg1] at hge
  dsimp only [g] at hge
  linarith

/-- **Theorem 13 (Exact Chernoff Optimal Tilting Parameter `t*`):**
For any mean energy `μ_E > 0`, peak modal weight `σ_max > 0`, and barrier `B > μ_E`, setting
`t* := (1 - μ_E / B) / (2 * σ_max ^ 2)` and `N_eff := μ_E / σ_max ^ 2`:
(i) `0 < t*` and `2 * t* * σ_max ^ 2 < 1` (with `1 - 2 * t* * σ_max ^ 2 = μ_E / B`);
(ii) `-t* * B - (N_eff / 2) * Real.log (1 - 2 * t* * σ_max ^ 2) = -(N_eff / 2) * rateFunction (B / μ_E)`. -/
theorem spectral_bandwidth_chernoff_optimal_t
    {μ_E σ_max B : ℝ} (hμ : 0 < μ_E) (hσ : 0 < σ_max) (hB : μ_E < B) :
    let tStar := (1 - μ_E / B) / (2 * σ_max ^ 2)
    let N_eff := μ_E / σ_max ^ 2
    0 < tStar ∧ 2 * tStar * σ_max ^ 2 < 1 ∧
    -tStar * B - (N_eff / 2) * Real.log (1 - 2 * tStar * σ_max ^ 2) =
      -(N_eff / 2) * rateFunction (B / μ_E) := by
  intro tStar N_eff
  have hBpos : 0 < B := lt_trans hμ hB
  have hratio_lt : μ_E / B < 1 := (div_lt_one hBpos).mpr hB
  have ht_pos : 0 < tStar := div_pos (by linarith) (by positivity)
  have h2t : 2 * tStar * σ_max ^ 2 = 1 - μ_E / B := by
    dsimp only [tStar]
    have hσ2 : σ_max ^ 2 ≠ 0 := by positivity
    field_simp [hσ2]
  have h2t_lt : 2 * tStar * σ_max ^ 2 < 1 := by
    rw [h2t]
    have : 0 < μ_E / B := div_pos hμ hBpos
    linarith
  refine ⟨ht_pos, h2t_lt, ?_⟩
  have h1sub : 1 - 2 * tStar * σ_max ^ 2 = (B / μ_E)⁻¹ := by
    rw [h2t, inv_div]
    ring
  rw [h1sub, Real.log_inv]
  dsimp only [tStar, N_eff, rateFunction]
  have hσ2 : σ_max ^ 2 ≠ 0 := by positivity
  have hμ0 : μ_E ≠ 0 := ne_of_gt hμ
  have hB0 : B ≠ 0 := ne_of_gt hBpos
  field_simp [hσ2, hμ0, hB0]
  ring

/-- **Theorem 14 (Global Minimality of the Chernoff Exponent at `t*`):**
For every admissible tilt `t ∈ [0, 1 / (2 σ_max²))`, the closed-form spectral-bandwidth exponent
`-(N_eff / 2) * rateFunction (B / μ_E)` is the exact global minimum of the Chernoff objective
`t ↦ -t * B - (N_eff / 2) * Real.log (1 - 2 * t * σ_max ^ 2)`. -/
theorem spectral_bandwidth_chernoff_exponent_minimality
    {μ_E σ_max B t : ℝ} (hμ : 0 < μ_E) (hσ : 0 < σ_max) (hB : μ_E < B)
    (ht1 : 2 * t * σ_max ^ 2 < 1) :
    let N_eff := μ_E / σ_max ^ 2;
    -(N_eff / 2) * rateFunction (B / μ_E) ≤
      -t * B - (N_eff / 2) * Real.log (1 - 2 * t * σ_max ^ 2) := by
  intro N_eff
  have hBpos : 0 < B := lt_trans hμ hB
  have h1t : 0 < 1 - 2 * t * σ_max ^ 2 := by linarith
  have hr_pos : 0 < B / μ_E := div_pos hBpos hμ
  let u := (1 - 2 * t * σ_max ^ 2) * (B / μ_E)
  have hu_pos : 0 < u := mul_pos h1t hr_pos
  have hlog_u : Real.log u ≤ u - 1 := Real.log_le_sub_one_of_pos hu_pos
  have hlog_split : Real.log u = Real.log (1 - 2 * t * σ_max ^ 2) + Real.log (B / μ_E) :=
    Real.log_mul (ne_of_gt h1t) (ne_of_gt hr_pos)
  have hN_nn : 0 ≤ N_eff / 2 := by dsimp only [N_eff]; positivity
  have hdiff :
      (-t * B - (N_eff / 2) * Real.log (1 - 2 * t * σ_max ^ 2)) -
        (-(N_eff / 2) * rateFunction (B / μ_E)) =
        (N_eff / 2) * (u - 1 - Real.log u) := by
    rw [hlog_split]
    dsimp only [u, N_eff, rateFunction]
    have hσ2 : σ_max ^ 2 ≠ 0 := by positivity
    have hμ0 : μ_E ≠ 0 := ne_of_gt hμ
    field_simp [hσ2, hμ0]
    ring
  have hnn : 0 ≤ (N_eff / 2) * (u - 1 - Real.log u) :=
    mul_nonneg hN_nn (by linarith)
  linarith

/-- **Theorem 15 (General Sub-Gamma / Sub-Gaussian Quadratic Collapse Envelope):**
For ANY probability measure `μ`, ANY intensity measure `IM : Ω → ℝ` obeying the spectral-bandwidth
MGF envelope `mgf IM μ t ≤ exp (-(N_eff / 2) * log (1 - 2 t σ_max²))` for `0 < t < 1 / (2 σ_max²)`
(where `μ_E = N_eff * σ_max² > 0`), and ANY deterministic Lean 4 barrier `B > μ_E` with
`Fail ⊆ {ω | B ≤ IM ω}`:
  `(μ Fail).toReal ≤ Real.exp (-(N_eff / 2) * rateFunction (B / μ_E))`. -/
theorem subgaussian_quad_collapse_probability_upper_bound
    {Ω : Type*} [MeasurableSpace Ω] (μ : Measure Ω) [IsProbabilityMeasure μ]
    {Fail : Set Ω} {IM : Ω → ℝ} {μ_E σ_max B : ℝ}
    (hμ : 0 < μ_E) (hσ : 0 < σ_max) (hB : μ_E < B)
    (hbarrier : Fail ⊆ {ω | B ≤ IM ω})
    (hmgf : ∀ t : ℝ, 0 < t → 2 * t * σ_max ^ 2 < 1 →
      Integrable (fun ω => Real.exp (t * IM ω)) μ ∧
      ProbabilityTheory.mgf IM μ t ≤
        Real.exp (-((μ_E / σ_max ^ 2) / 2) * Real.log (1 - 2 * t * σ_max ^ 2))) :
    (μ Fail).toReal ≤
      Real.exp (-((μ_E / σ_max ^ 2) / 2) * rateFunction (B / μ_E)) := by
  let tStar := (1 - μ_E / B) / (2 * σ_max ^ 2)
  have hopt := spectral_bandwidth_chernoff_optimal_t hμ hσ hB
  rcases hopt with ⟨ht_pos, ht_lt, hident⟩
  have ⟨hint, hbound⟩ := hmgf tStar ht_pos ht_lt
  have hmarkov := exponential_markov_collapse_bound μ ht_pos hbarrier hint
  calc
    (μ Fail).toReal
        ≤ Real.exp (-tStar * B) * ∫ ω, Real.exp (tStar * IM ω) ∂μ := hmarkov
    _ = Real.exp (-tStar * B) * ProbabilityTheory.mgf IM μ tStar := rfl
    _ ≤ Real.exp (-tStar * B) *
          Real.exp (-((μ_E / σ_max ^ 2) / 2) * Real.log (1 - 2 * tStar * σ_max ^ 2)) :=
        mul_le_mul_of_nonneg_left hbound (Real.exp_pos _).le
    _ = Real.exp (-tStar * B - ((μ_E / σ_max ^ 2) / 2) * Real.log (1 - 2 * tStar * σ_max ^ 2)) := by
        rw [← Real.exp_add]; congr 1; ring
    _ = Real.exp (-((μ_E / σ_max ^ 2) / 2) * rateFunction (B / μ_E)) := by
        rw [hident]

/-- **Theorem 16 (Main OP-10 Theorem — Exact Non-Asymptotic Broadband Collapse Probability Bound):**
Let a stochastic ground-motion or wind excitation admit a Karhunen–Loève / Fourier expansion with
`m` independent standard Gaussian modes `Z : Fin m → Ω → ℝ` (`iIndepFun Z μ`,
`Measure.map (Z k) μ = gaussianReal 0 1`) and modal energies `(σ k)² ≤ σ_max²`, yielding total
Parseval / Arias energy `E ω = ∑ k, (σ k)² (Z k ω)²` with mean `μ_E = ∑ k, (σ k)² > 0` and
effective spectral bandwidth `N_eff = μ_E / σ_max²`. If a deterministic Lean 4 barrier `B > μ_E`
certifies `Fail ⊆ {ω | B ≤ E ω}`, then the exact non-asymptotic collapse probability obeys:
  `(μ Fail).toReal ≤ Real.exp (-(N_eff / 2) * (B / μ_E - 1 - Real.log (B / μ_E)))`. -/
theorem broadband_collapse_probability_upper_bound
    {Ω : Type*} [MeasurableSpace Ω] (μ : Measure Ω) [IsProbabilityMeasure μ]
    {Fail : Set Ω} {m : ℕ} {Z : Fin m → Ω → ℝ} {σ : Fin m → ℝ} {σ_max B : ℝ}
    (hindep : ProbabilityTheory.iIndepFun Z μ)
    (hmeas : ∀ k, Measurable (Z k))
    (hlaw : ∀ k, Measure.map (Z k) μ = ProbabilityTheory.gaussianReal 0 1)
    (hσ_pos : 0 < σ_max)
    (hσ_le : ∀ k, (σ k) ^ 2 ≤ σ_max ^ 2)
    (hμ_pos : 0 < ∑ k : Fin m, (σ k) ^ 2)
    (hB : (∑ k : Fin m, (σ k) ^ 2) < B)
    (hbarrier : Fail ⊆ {ω | B ≤ ∑ k : Fin m, (σ k) ^ 2 * (Z k ω) ^ 2}) :
    let μ_E := ∑ k : Fin m, (σ k) ^ 2
    let N_eff := μ_E / σ_max ^ 2
    (μ Fail).toReal ≤ Real.exp (-(N_eff / 2) * rateFunction (B / μ_E)) := by
  refine subgaussian_quad_collapse_probability_upper_bound μ hμ_pos hσ_pos hB hbarrier ?_
  intro t ht0 ht1
  have htk : ∀ k, 2 * t * (σ k) ^ 2 < 1 := fun k =>
    lt_of_le_of_lt (mul_le_mul_of_nonneg_left (hσ_le k) (by positivity)) ht1
  exact ⟨weighted_chi_square_exp_integrable μ hindep hmeas hlaw htk,
    weighted_chi_square_mgf_exp_upper_bound μ hindep hmeas hlaw hσ_pos hσ_le ht0 ht1⟩

/-- Auxiliary Laurent–Massart scalar cumulant lemma: `-log(1 - y) - y ≤ y² / (2 (1 - y))` on `[0, 1)`. -/
private lemma laurent_massart_scalar_cumulant {y : ℝ} (hy0 : 0 ≤ y) (hy1 : y < 1) :
    -Real.log (1 - y) - y ≤ y ^ 2 / (2 * (1 - y)) := by
  let h : ℝ → ℝ := fun u => u ^ 2 / (2 * (1 - u)) + u + Real.log (1 - u)
  have hh0 : h 0 = 0 := by simp [h]
  have hderiv : ∀ u ∈ Set.Ico (0 : ℝ) 1, HasDerivAt h (u ^ 2 / (2 * (1 - u) ^ 2)) u := by
    intro u hu
    have h1u : 1 - u ≠ 0 := by linarith [hu.2]
    have hd_num : HasDerivAt (fun s => s ^ 2) (2 * u ^ 1) u := hasDerivAt_pow 2 u
    have hd_den : HasDerivAt (fun s => 2 * (1 - s)) (2 * (0 - 1)) u :=
      ((hasDerivAt_const u (1 : ℝ)).sub (hasDerivAt_id' u)).const_mul 2
    have hd_q := hd_num.div hd_den (by linarith [hu.2])
    have hd_1u : HasDerivAt (fun s => 1 - s) (0 - 1) u :=
      (hasDerivAt_const u (1 : ℝ)).sub (hasDerivAt_id' u)
    have hd_log := hd_1u.log h1u
    have hd_all := (hd_q.add (hasDerivAt_id' u)).add hd_log
    convert hd_all using 1
    field_simp [h1u]
    ring
  have hmono : MonotoneOn h (Set.Ico (0 : ℝ) 1) := by
    refine monotoneOn_of_deriv_nonneg (convex_Ico 0 1)
      (fun u hu => (hderiv u hu).continuousAt.continuousWithinAt)
      (fun u hu => (hderiv u (interior_subset hu)).differentiableAt.differentiableWithinAt)
      (fun u hu => ?_)
    rw [interior_Ico] at hu
    have hu_ico : u ∈ Set.Ico (0 : ℝ) 1 := ⟨le_of_lt hu.1, hu.2⟩
    rw [(hderiv u hu_ico).deriv]
    positivity
  have hge : h 0 ≤ h y := hmono ⟨le_rfl, zero_lt_one⟩ ⟨hy0, hy1⟩ hy0
  rw [hh0] at hge
  dsimp only [h] at hge
  linarith

/-- **Theorem 17 (Exact Laurent–Massart (2000) Quadratic Tail Bound):**
For `m` independent standard Gaussian modes with mean energy `μ_E = ∑ k, (σ k)²`,
variance proxy `v = ∑ k, (σ k)⁴ > 0`, peak modal weight `σ_max > 0` (`∀ k, (σ k)² ≤ σ_max²`),
and any tail parameter `x > 0`, if `Fail ⊆ {ω | μ_E + 2 √(v x) + 2 σ_max² x ≤ E ω}`, then:
  `(μ Fail).toReal ≤ Real.exp (-x)`. -/
theorem laurent_massart_quadratic_tail_bound
    {Ω : Type*} [MeasurableSpace Ω] (μ : Measure Ω) [IsProbabilityMeasure μ]
    {Fail : Set Ω} {m : ℕ} {Z : Fin m → Ω → ℝ} {σ : Fin m → ℝ} {σ_max x : ℝ}
    (hindep : ProbabilityTheory.iIndepFun Z μ)
    (hmeas : ∀ k, Measurable (Z k))
    (hlaw : ∀ k, Measure.map (Z k) μ = ProbabilityTheory.gaussianReal 0 1)
    (hσ_pos : 0 < σ_max)
    (hσ_le : ∀ k, (σ k) ^ 2 ≤ σ_max ^ 2)
    (hv_pos : 0 < ∑ k : Fin m, (σ k) ^ 4)
    (hx : 0 < x)
    (hbarrier : Fail ⊆ {ω | (∑ k : Fin m, (σ k) ^ 2) +
        2 * Real.sqrt ((∑ k : Fin m, (σ k) ^ 4) * x) + 2 * σ_max ^ 2 * x ≤
        ∑ k : Fin m, (σ k) ^ 2 * (Z k ω) ^ 2}) :
    (μ Fail).toReal ≤ Real.exp (-x) := by
  let μ_E := ∑ k : Fin m, (σ k) ^ 2
  let v := ∑ k : Fin m, (σ k) ^ 4
  let c := σ_max ^ 2
  let s := Real.sqrt (v * x)
  have hc_pos : 0 < c := by dsimp only [c]; positivity
  have hs_pos : 0 < s := Real.sqrt_pos.mpr (mul_pos hv_pos hx)
  have hden_pos : 0 < s + 2 * c * x := by positivity
  let t := x / (s + 2 * c * x)
  have ht_pos : 0 < t := div_pos hx hden_pos
  have h1_sub : 1 - 2 * c * t = s / (s + 2 * c * x) := by
    dsimp only [t]
    field_simp [ne_of_gt hden_pos]
    ring
  have ht_lt : 2 * t * σ_max ^ 2 < 1 := by
    have hpos : 0 < 1 - 2 * c * t := by rw [h1_sub]; exact div_pos hs_pos hden_pos
    dsimp only [c] at hpos
    linarith
  have htk : ∀ k, 2 * t * (σ k) ^ 2 < 1 := fun k =>
    lt_of_le_of_lt (mul_le_mul_of_nonneg_left (hσ_le k) (by positivity)) ht_lt
  have hint := weighted_chi_square_exp_integrable μ hindep hmeas hlaw htk
  have hmarkov := exponential_markov_collapse_bound μ ht_pos hbarrier hint
  -- Compute exact MGF of E and bound by Laurent-Massart cumulant inequality
  let Y : Fin m → Ω → ℝ := fun k ω => (σ k) ^ 2 * (Z k ω) ^ 2
  have hY_meas : ∀ k, Measurable (Y k) := fun k => measurable_const.mul ((hmeas k).pow_const 2)
  have hY_indep : ProbabilityTheory.iIndepFun Y μ :=
    hindep.comp (fun k z => (σ k) ^ 2 * z ^ 2) (fun k => measurable_const.mul (measurable_id.pow_const 2))
  have hmgf_eq :
      (∫ ω, Real.exp (t * ∑ k : Fin m, (σ k) ^ 2 * (Z k ω) ^ 2) ∂μ) =
        Real.exp (∑ k : Fin m, (-(1 / 2 : ℝ) * Real.log (1 - 2 * t * (σ k) ^ 2))) := by
    have hsum_eq : (fun ω => ∑ k : Fin m, (σ k) ^ 2 * (Z k ω) ^ 2) = ∑ k ∈ Finset.univ, Y k := by
      funext ω; simp [Y]
    change ProbabilityTheory.mgf (fun ω => ∑ k : Fin m, (σ k) ^ 2 * (Z k ω) ^ 2) μ t = _
    rw [hsum_eq, hY_indep.mgf_sum hY_meas Finset.univ, Real.exp_sum]
    refine Finset.prod_congr rfl fun k _ => (gaussian_sq_mgf_bound μ (hmeas k) (hlaw k) (htk k)).2
  -- Termwise cumulant bound: -(1/2) log(1 - 2 t σ_k²) ≤ t σ_k² + t² σ_k⁴ / (1 - 2 c t)
  have hcum_le :
      (∑ k : Fin m, (-(1 / 2 : ℝ) * Real.log (1 - 2 * t * (σ k) ^ 2))) ≤
        t * μ_E + t ^ 2 * v / (1 - 2 * c * t) := by
    have h1ct_pos : 0 < 1 - 2 * c * t := by rw [h1_sub]; exact div_pos hs_pos hden_pos
    have hterm : ∀ k : Fin m,
        -(1 / 2 : ℝ) * Real.log (1 - 2 * t * (σ k) ^ 2) ≤
          t * (σ k) ^ 2 + t ^ 2 * (σ k) ^ 4 / (1 - 2 * c * t) := by
      intro k
      have hy0 : 0 ≤ 2 * t * (σ k) ^ 2 := by positivity
      have hsc := laurent_massart_scalar_cumulant hy0 (htk k)
      have h1k_ge : 1 - 2 * c * t ≤ 1 - 2 * t * (σ k) ^ 2 := by
        dsimp only [c]
        nlinarith [hσ_le k]
      have hden_le : (2 * t * (σ k) ^ 2) ^ 2 / (2 * (1 - 2 * t * (σ k) ^ 2)) ≤
          (2 * t * (σ k) ^ 2) ^ 2 / (2 * (1 - 2 * c * t)) :=
        div_le_div_of_nonneg_left (sq_nonneg _) (by positivity) (by linarith)
      have hcomb := le_trans hsc hden_le
      have hhalf := mul_le_mul_of_nonneg_left hcomb (by norm_num : (0 : ℝ) ≤ 1 / 2)
      have halg : (1 / 2 : ℝ) * ((2 * t * (σ k) ^ 2) ^ 2 / (2 * (1 - 2 * c * t))) =
          t ^ 2 * (σ k) ^ 4 / (1 - 2 * c * t) := by
        field_simp [ne_of_gt h1ct_pos]
      linarith
    calc
      (∑ k : Fin m, (-(1 / 2 : ℝ) * Real.log (1 - 2 * t * (σ k) ^ 2)))
          ≤ ∑ k : Fin m, (t * (σ k) ^ 2 + t ^ 2 * (σ k) ^ 4 / (1 - 2 * c * t)) :=
            Finset.sum_le_sum (fun k _ => hterm k)
      _ = (∑ k : Fin m, t * (σ k) ^ 2) + ∑ k : Fin m, t ^ 2 * (σ k) ^ 4 / (1 - 2 * c * t) :=
            Finset.sum_add_distrib
      _ = t * μ_E + t ^ 2 * v / (1 - 2 * c * t) := by
            dsimp only [μ_E, v]
            rw [← Finset.mul_sum, ← Finset.sum_div, ← Finset.mul_sum]
  -- Exact algebraic cancellation: -t (μ_E + 2 s + 2 c x) + t μ_E + t² v / (1 - 2 c t) = -x
  have hexp_eq :
      -t * (μ_E + 2 * s + 2 * c * x) + (t * μ_E + t ^ 2 * v / (1 - 2 * c * t)) = -x := by
    rw [h1_sub]
    have hs2 : s ^ 2 = v * x := Real.sq_sqrt (mul_nonneg hv_pos.le hx.le)
    dsimp only [t]
    field_simp [ne_of_gt hden_pos, ne_of_gt hs_pos]
    nlinarith [hs2]
  calc
    (μ Fail).toReal
        ≤ Real.exp (-t * (μ_E + 2 * s + 2 * c * x)) *
            ∫ ω, Real.exp (t * ∑ k : Fin m, (σ k) ^ 2 * (Z k ω) ^ 2) ∂μ := hmarkov
    _ = Real.exp (-t * (μ_E + 2 * s + 2 * c * x)) *
            Real.exp (∑ k : Fin m, (-(1 / 2 : ℝ) * Real.log (1 - 2 * t * (σ k) ^ 2))) := by
        rw [hmgf_eq]
    _ = Real.exp (-t * (μ_E + 2 * s + 2 * c * x) +
            ∑ k : Fin m, (-(1 / 2 : ℝ) * Real.log (1 - 2 * t * (σ k) ^ 2))) := by
        rw [← Real.exp_add]
    _ ≤ Real.exp (-t * (μ_E + 2 * s + 2 * c * x) + (t * μ_E + t ^ 2 * v / (1 - 2 * c * t))) :=
        Real.exp_le_exp.mpr (by linarith)
    _ = Real.exp (-x) := by rw [hexp_eq]

/-- **Theorem 18 (Closed-Form Inverted Laurent–Massart Fragility Bound for Arbitrary Barrier `B > μ_E`):**
Given any deterministic Lean 4 barrier `B > μ_E`, inverting `μ_E + 2 √(v x) + 2 σ_max² x = B`
yields the explicit positive exponent
  `x*(B) = (√(v + 2 σ_max² (B - μ_E)) - √v)² / (4 σ_max⁴) > 0`
and guarantees `(μ Fail).toReal ≤ Real.exp (-x*(B))`. -/
theorem laurent_massart_inverted_threshold_bound
    {Ω : Type*} [MeasurableSpace Ω] (μ : Measure Ω) [IsProbabilityMeasure μ]
    {Fail : Set Ω} {m : ℕ} {Z : Fin m → Ω → ℝ} {σ : Fin m → ℝ} {σ_max B : ℝ}
    (hindep : ProbabilityTheory.iIndepFun Z μ)
    (hmeas : ∀ k, Measurable (Z k))
    (hlaw : ∀ k, Measure.map (Z k) μ = ProbabilityTheory.gaussianReal 0 1)
    (hσ_pos : 0 < σ_max)
    (hσ_le : ∀ k, (σ k) ^ 2 ≤ σ_max ^ 2)
    (hv_pos : 0 < ∑ k : Fin m, (σ k) ^ 4)
    (hB : (∑ k : Fin m, (σ k) ^ 2) < B)
    (hbarrier : Fail ⊆ {ω | B ≤ ∑ k : Fin m, (σ k) ^ 2 * (Z k ω) ^ 2}) :
    let μ_E := ∑ k : Fin m, (σ k) ^ 2
    let v := ∑ k : Fin m, (σ k) ^ 4
    let xStar := (Real.sqrt (v + 2 * σ_max ^ 2 * (B - μ_E)) - Real.sqrt v) ^ 2 / (4 * σ_max ^ 4)
    0 < xStar ∧ (μ Fail).toReal ≤ Real.exp (-xStar) := by
  intro μ_E v xStar
  have hΔ : 0 < B - μ_E := by linarith
  have hrad_gt : v < v + 2 * σ_max ^ 2 * (B - μ_E) := by nlinarith [sq_pos_of_pos hσ_pos]
  have hdiff_pos : 0 < Real.sqrt (v + 2 * σ_max ^ 2 * (B - μ_E)) - Real.sqrt v :=
    sub_pos.mpr (Real.sqrt_lt_sqrt hv_pos.le hrad_gt)
  have hx_pos : 0 < xStar := div_pos (sq_pos_of_pos hdiff_pos) (by positivity)
  refine ⟨hx_pos, ?_⟩
  have hsqrt_x : Real.sqrt xStar =
      (Real.sqrt (v + 2 * σ_max ^ 2 * (B - μ_E)) - Real.sqrt v) / (2 * σ_max ^ 2) := by
    dsimp only [xStar]
    have h4 : (4 * σ_max ^ 4 : ℝ) = (2 * σ_max ^ 2) ^ 2 := by ring
    rw [h4, ← div_pow, Real.sqrt_sq (div_nonneg hdiff_pos.le (by positivity))]
  have hB_eq : μ_E + 2 * Real.sqrt (v * xStar) + 2 * σ_max ^ 2 * xStar = B := by
    rw [Real.sqrt_mul hv_pos.le, hsqrt_x]
    have hsq1 : (Real.sqrt (v + 2 * σ_max ^ 2 * (B - μ_E))) ^ 2 = v + 2 * σ_max ^ 2 * (B - μ_E) :=
      Real.sq_sqrt (by linarith)
    have hsq2 : (Real.sqrt v) ^ 2 = v := Real.sq_sqrt hv_pos.le
    dsimp only [xStar]
    have hσ2 : σ_max ^ 2 ≠ 0 := by positivity
    field_simp [hσ2]
    nlinarith [hsq1, hsq2]
  have hbar' : Fail ⊆ {ω | μ_E + 2 * Real.sqrt (v * xStar) + 2 * σ_max ^ 2 * xStar ≤
      ∑ k : Fin m, (σ k) ^ 2 * (Z k ω) ^ 2} := by
    rw [hB_eq]
    exact hbarrier
  exact laurent_massart_quadratic_tail_bound μ hindep hmeas hlaw hσ_pos hσ_le hv_pos hx_pos hbar'

/-- **Theorem 19 (Exact Spectral-Bandwidth Sandwich `1 ≤ N_eff ≤ N_PR ≤ m` & Attainment):**
For any `m ≥ 1` modal weights `σ : Fin m → ℝ` with peak attained (`∃ k₀, (σ k₀)² = σ_max²`,
`∀ k, (σ k)² ≤ σ_max²`, `σ_max > 0`), the effective spectral bandwidth `N_eff = (∑ σ_k²) / σ_max²`
and spectral participation ratio `N_PR = (∑ σ_k²)² / (∑ σ_k⁴)` satisfy:
  (i) `1 ≤ N_eff ∧ N_eff ≤ N_PR ∧ N_PR ≤ (m : ℝ)`;
  (ii) single-mode resonant pulses (`σ k = σ_max` at `k₀`, `0` elsewhere) attain `N_eff = 1`;
  (iii) flat white noise (`∀ k, (σ k)² = σ_max²`) attains `N_eff = (m : ℝ)`. -/
theorem spectral_bandwidth_bounds_1_to_m
    {m : ℕ} {σ : Fin m → ℝ} {σ_max : ℝ}
    (hσ_pos : 0 < σ_max)
    (hσ_le : ∀ k, (σ k) ^ 2 ≤ σ_max ^ 2)
    (hσ_att : ∃ k₀ : Fin m, (σ k₀) ^ 2 = σ_max ^ 2) :
    let μ_E := ∑ k : Fin m, (σ k) ^ 2
    let v := ∑ k : Fin m, (σ k) ^ 4
    let N_eff := μ_E / σ_max ^ 2
    let N_PR := μ_E ^ 2 / v
    1 ≤ N_eff ∧ N_eff ≤ N_PR ∧ N_PR ≤ (m : ℝ) ∧
    ((∃ k₀ : Fin m, (σ k₀) ^ 2 = σ_max ^ 2 ∧ ∀ k ≠ k₀, σ k = 0) → N_eff = 1) ∧
    ((∀ k : Fin m, (σ k) ^ 2 = σ_max ^ 2) → N_eff = (m : ℝ)) := by
  intro μ_E v N_eff N_PR
  rcases hσ_att with ⟨k₀, hk₀⟩
  have hσ2_pos : 0 < σ_max ^ 2 := by positivity
  have hμ_ge : σ_max ^ 2 ≤ μ_E := by
    calc σ_max ^ 2 = (σ k₀) ^ 2 := hk₀.symm
      _ ≤ ∑ k ∈ Finset.univ, (σ k) ^ 2 :=
          Finset.single_le_sum (fun k _ => sq_nonneg (σ k)) (Finset.mem_univ k₀)
  have hμ_pos : 0 < μ_E := lt_of_lt_of_le hσ2_pos hμ_ge
  have hv_ge : σ_max ^ 4 ≤ v := by
    have hk04 : (σ k₀) ^ 4 = σ_max ^ 4 := by
      calc (σ k₀) ^ 4 = ((σ k₀) ^ 2) ^ 2 := by ring
        _ = (σ_max ^ 2) ^ 2 := by rw [hk₀]
        _ = σ_max ^ 4 := by ring
    calc σ_max ^ 4 = (σ k₀) ^ 4 := hk04.symm
      _ ≤ ∑ k ∈ Finset.univ, (σ k) ^ 4 :=
          Finset.single_le_sum (f := fun k => (σ k) ^ 4) (fun k _ => by positivity) (Finset.mem_univ k₀)
  have hv_pos : 0 < v := lt_of_lt_of_le (by positivity) hv_ge
  -- 1 ≤ N_eff
  have h1_le : 1 ≤ N_eff := (one_le_div hσ2_pos).mpr hμ_ge
  -- N_eff ≤ N_PR because v = ∑ σ_k⁴ ≤ σ_max² ∑ σ_k² = σ_max² μ_E
  have hv_le : v ≤ σ_max ^ 2 * μ_E := by
    calc v = ∑ k : Fin m, (σ k) ^ 2 * (σ k) ^ 2 := by
            refine Finset.sum_congr rfl fun k _ => by ring
      _ ≤ ∑ k : Fin m, σ_max ^ 2 * (σ k) ^ 2 :=
            Finset.sum_le_sum fun k _ => mul_le_mul_of_nonneg_right (hσ_le k) (sq_nonneg _)
      _ = σ_max ^ 2 * μ_E := by rw [← Finset.mul_sum]
  have hNeff_le_NPR : N_eff ≤ N_PR := by
    dsimp only [N_eff, N_PR]
    rw [div_le_div_iff₀ hσ2_pos hv_pos]
    nlinarith [hv_le]
  -- N_PR ≤ m by Cauchy-Schwarz: 0 ≤ ∑_j ∑_k ((σ j)² - (σ k)²)² = 2 m v - 2 μ_E²
  have hcs : μ_E ^ 2 ≤ (m : ℝ) * v := by
    have hnn : (0 : ℝ) ≤ ∑ j : Fin m, ∑ k : Fin m, ((σ j) ^ 2 - (σ k) ^ 2) ^ 2 :=
      Finset.sum_nonneg fun j _ => Finset.sum_nonneg fun k _ => sq_nonneg _
    have hexpand : (∑ j : Fin m, ∑ k : Fin m, ((σ j) ^ 2 - (σ k) ^ 2) ^ 2) =
        2 * (m : ℝ) * v - 2 * μ_E ^ 2 := by
      have hterm : ∀ j k : Fin m,
          ((σ j) ^ 2 - (σ k) ^ 2) ^ 2 = (σ j) ^ 4 - 2 * (σ j) ^ 2 * (σ k) ^ 2 + (σ k) ^ 4 :=
        fun j k => by ring
      simp_rw [hterm, Finset.sum_add_distrib, Finset.sum_sub_distrib, Finset.sum_const,
        Finset.card_univ, Fintype.card_fin, nsmul_eq_mul]
      have hmid : (∑ j : Fin m, ∑ k : Fin m, 2 * (σ j) ^ 2 * (σ k) ^ 2) = 2 * μ_E ^ 2 := by
        dsimp only [μ_E]
        rw [sq, Finset.sum_mul, Finset.mul_sum]
        refine Finset.sum_congr rfl fun j _ => ?_
        rw [Finset.mul_sum, Finset.mul_sum]
        refine Finset.sum_congr rfl fun k _ => by ring
      have hleft : (∑ j : Fin m, (m : ℝ) * (σ j) ^ 4) = (m : ℝ) * v := by
        dsimp only [v]; rw [← Finset.mul_sum]
      rw [hmid, hleft]
      dsimp only [v]
      ring
    linarith
  have hNPR_le_m : N_PR ≤ (m : ℝ) := (div_le_iff₀ hv_pos).mpr (by linarith)
  refine ⟨h1_le, hNeff_le_NPR, hNPR_le_m, ?_, ?_⟩
  · rintro ⟨k₁, hk₁, hzero⟩
    have hsum1 : μ_E = σ_max ^ 2 := by
      dsimp only [μ_E]
      rw [Finset.sum_eq_single k₁]
      · exact hk₁
      · intro k _ hne; simp [hzero k hne]
      · intro habs; exact absurd (Finset.mem_univ k₁) habs
    dsimp only [N_eff]
    rw [hsum1, div_self (ne_of_gt hσ2_pos)]
  · intro hwhite
    have hsumW : μ_E = (m : ℝ) * σ_max ^ 2 := by
      dsimp only [μ_E]
      simp [hwhite]
    dsimp only [N_eff]
    rw [hsumW, mul_div_cancel_right₀ _ (ne_of_gt hσ2_pos)]

/-- **Theorem 20 (Exponential Narrowband-vs-Broadband Vulnerability Amplification):**
At identical mean Arias intensity `μ_E < B*` (fixed safety ratio `r = B* / μ_E > 1`),
shrinking effective spectral bandwidth from broadband `N₂` to narrowband `N₁ < N₂` strictly
inflates the certified collapse-tail envelope by the exact exponential amplification factor
`exp (((N₂ - N₁) / 2) * rateFunction r) > 1`. -/
theorem narrowband_vs_broadband_exponential_vulnerability
    {r N₁ N₂ : ℝ} (hr : 1 < r) (hN : N₁ < N₂) :
    Real.exp (-(N₂ / 2) * rateFunction r) < Real.exp (-(N₁ / 2) * rateFunction r) ∧
    Real.exp (-(N₁ / 2) * rateFunction r) / Real.exp (-(N₂ / 2) * rateFunction r) =
      Real.exp (((N₂ - N₁) / 2) * rateFunction r) ∧
    1 < Real.exp (((N₂ - N₁) / 2) * rateFunction r) := by
  have hΦ : 0 < rateFunction r := rate_function_strictly_positive hr
  have hgap : 0 < ((N₂ - N₁) / 2) * rateFunction r := by
    have : 0 < (N₂ - N₁) / 2 := by linarith
    exact mul_pos this hΦ
  refine ⟨?_, ?_, Real.one_lt_exp_iff.mpr hgap⟩
  · apply Real.exp_lt_exp.mpr
    nlinarith
  · rw [← Real.exp_sub]
    congr 1
    ring

end StochasticFragility
