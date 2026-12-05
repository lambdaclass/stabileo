import Mathlib.MeasureTheory.Integral.Bochner.Basic
import Mathlib.MeasureTheory.Integral.Lebesgue.Markov
import Mathlib.Probability.Moments.Basic
import Mathlib.Probability.Distributions.Gaussian.Real
import Mathlib.Probability.Independence.Basic
import Mathlib.Analysis.SpecialFunctions.Gaussian.GaussianIntegral
import Mathlib.Analysis.SpecialFunctions.Log.Deriv
import Mathlib.Analysis.Calculus.MeanValue

/-!
# StochasticFragility — Module 1: Deterministic Exclusion & Measure-Theoretic Chernoff Core

Authors: Federico Carrone, Bautista Chesta, and Diego Kingston

This module builds the measure-theoretic probability foundation solving Open Problem `OP-10`:
1. Exact distribution-free deterministic exclusion (`deterministic_exclusion_zero_tail`)
   showing `μ (Fail ∩ {ω | IM ω < B}) = 0` and `μ Fail ≤ μ {ω | B ≤ IM ω}`.
2. Measure-theoretic exponential Markov / Chernoff inequalities in both extended-nonnegative
   Lebesgue form (`ennreal_exponential_markov_collapse_bound` directly via
   `MeasureTheory.mul_meas_ge_le_lintegral₀`) and Bochner probability form
   (`exponential_markov_collapse_bound`).
3. First-principles derivation of the exact chi-square MGF `𝔼[exp(t Z²)] = (1 - 2t)^(-1/2)`
   for `Z ~ gaussianReal 0 1` directly from `integral_gaussian` (`gaussian_sq_mgf_exact`,
   `gaussian_sq_mgf_bound`), plus full Bochner integrability of weighted Karhunen–Loève /
   Fourier Parseval quadratic energies `E = ∑ k, σ_k² Z_k²` (`weighted_chi_square_exp_integrable`).
4. Convexity / superlinearity of `x ↦ -log(1 - x) / x` on `(0, 1)` (`neg_log_one_sub_div_mono`),
   yielding the exact sharp spectral-bandwidth cumulant bound
   `∑ k, (-1/2) log(1 - 2 t σ_k²) ≤ -(N_eff / 2) log(1 - 2 t σ_max²)`
   where `N_eff = (∑ σ_k²) / σ_max²` (`weighted_chi_square_mgf_log_bound`,
   `weighted_chi_square_mgf_exp_upper_bound`).
-/

open MeasureTheory ProbabilityTheory Set Finset
open scoped BigOperators ENNReal

namespace StochasticFragility

/-- **Theorem 1 (Deterministic Exclusion & Zero Sub-Barrier Tail Mass):**
For any measure `μ` on `(Ω, ℱ)`, if a deterministic structural certification theorem guarantees
`Fail ⊆ {ω | B ≤ IM ω}`, then:
(i) collapse has exact zero measure below the barrier `B`, i.e., `μ (Fail ∩ {ω | IM ω < B}) = 0`;
(ii) total collapse probability is bounded above by the intensity exceedance measure
`μ Fail ≤ μ {ω | B ≤ IM ω}`. -/
theorem deterministic_exclusion_zero_tail
    {Ω : Type*} [MeasurableSpace Ω] (μ : Measure Ω)
    {Fail : Set Ω} {IM : Ω → ℝ} {B : ℝ}
    (hbarrier : Fail ⊆ {ω | B ≤ IM ω}) :
    μ (Fail ∩ {ω | IM ω < B}) = 0 ∧ μ Fail ≤ μ {ω | B ≤ IM ω} := by
  have hempty : Fail ∩ {ω | IM ω < B} = ∅ := by
    ext ω
    simp only [mem_inter_iff, mem_ofPred_eq, mem_empty_iff_false, iff_false, not_and, not_lt]
    exact fun hF => hbarrier hF
  exact ⟨by rw [hempty, measure_empty], measure_mono hbarrier⟩

/-- **Theorem 2 (Lebesgue / ENNReal Exponential Markov Collapse Bound):**
Directly from `MeasureTheory.mul_meas_ge_le_lintegral₀`, for any measure `μ`, any measurable
intensity measure `IM : Ω → ℝ`, any exponential tilting parameter `t > 0`, and any barrier `B`
with `Fail ⊆ {ω | B ≤ IM ω}`:
  `ENNReal.ofReal (Real.exp (t * B)) * μ Fail ≤ ∫⁻ ω, ENNReal.ofReal (Real.exp (t * IM ω)) ∂μ`. -/
theorem ennreal_exponential_markov_collapse_bound
    {Ω : Type*} [MeasurableSpace Ω] (μ : Measure Ω)
    {Fail : Set Ω} {IM : Ω → ℝ} {B t : ℝ}
    (ht : 0 < t)
    (hmeas : Measurable IM)
    (hbarrier : Fail ⊆ {ω | B ≤ IM ω}) :
    ENNReal.ofReal (Real.exp (t * B)) * μ Fail ≤
      ∫⁻ ω, ENNReal.ofReal (Real.exp (t * IM ω)) ∂μ := by
  have hsub : Fail ⊆ {ω | ENNReal.ofReal (Real.exp (t * B)) ≤ ENNReal.ofReal (Real.exp (t * IM ω))} := by
    intro ω hω
    have hB : B ≤ IM ω := hbarrier hω
    exact ENNReal.ofReal_le_ofReal (Real.exp_le_exp.mpr (mul_le_mul_of_nonneg_left hB ht.le))
  have hae : AEMeasurable (fun ω => ENNReal.ofReal (Real.exp (t * IM ω))) μ :=
    ((measurable_const.mul hmeas).exp.ennreal_ofReal).aemeasurable
  calc
    ENNReal.ofReal (Real.exp (t * B)) * μ Fail
        ≤ ENNReal.ofReal (Real.exp (t * B)) *
            μ {ω | ENNReal.ofReal (Real.exp (t * B)) ≤ ENNReal.ofReal (Real.exp (t * IM ω))} := by
          gcongr
    _ ≤ ∫⁻ ω, ENNReal.ofReal (Real.exp (t * IM ω)) ∂μ :=
          MeasureTheory.mul_meas_ge_le_lintegral₀ hae _

/-- **Theorem 3 (Measure-Theoretic Exponential Markov / Chernoff Collapse Bound):**
For any probability measure `μ`, any `t > 0`, any deterministic barrier `B` with
`Fail ⊆ {ω | B ≤ IM ω}`, and Bochner-integrable exponential tilt `ω ↦ exp (t * IM ω)`:
  `(μ Fail).toReal ≤ Real.exp (-t * B) * ∫ ω, Real.exp (t * IM ω) ∂μ`. -/
theorem exponential_markov_collapse_bound
    {Ω : Type*} [MeasurableSpace Ω] (μ : Measure Ω) [IsProbabilityMeasure μ]
    {Fail : Set Ω} {IM : Ω → ℝ} {B t : ℝ}
    (ht : 0 < t)
    (hbarrier : Fail ⊆ {ω | B ≤ IM ω})
    (hint : Integrable (fun ω => Real.exp (t * IM ω)) μ) :
    (μ Fail).toReal ≤ Real.exp (-t * B) * ∫ ω, Real.exp (t * IM ω) ∂μ := by
  have hmono : (μ Fail).toReal ≤ μ.real {ω | B ≤ IM ω} := by
    rw [Measure.real_def]
    exact ENNReal.toReal_mono (measure_ne_top μ _) (measure_mono hbarrier)
  have hchernoff := ProbabilityTheory.measure_ge_le_exp_mul_mgf (μ := μ) (X := IM) B ht.le hint
  simpa [ProbabilityTheory.mgf] using hmono.trans hchernoff

/-- Auxiliary lemma: integrability of `x ↦ exp (t * x²)` under `gaussianReal 0 1` for `2 t < 1`. -/
private lemma gaussian_sq_exp_integrable_aux {t : ℝ} (ht : 2 * t < 1) :
    Integrable (fun x : ℝ => Real.exp (t * x ^ 2)) (ProbabilityTheory.gaussianReal 0 1) := by
  have h1 : (1 : NNReal) ≠ 0 := one_ne_zero
  rw [ProbabilityTheory.gaussianReal_of_var_ne_zero 0 h1]
  have hpdf_eq : ProbabilityTheory.gaussianPDF 0 1 =
      fun x => ((Real.toNNReal (ProbabilityTheory.gaussianPDFReal 0 1 x) : NNReal) : ℝ≥0∞) := by
    funext x
    simp [ProbabilityTheory.gaussianPDF, ENNReal.ofReal]
  rw [hpdf_eq, integrable_withDensity_iff_integrable_smul₀
    (ProbabilityTheory.measurable_gaussianPDFReal 0 1).real_toNNReal.aemeasurable]
  have hb : 0 < (1 - 2 * t) / 2 := by linarith
  have hint_g : Integrable (fun x : ℝ => (Real.sqrt (2 * Real.pi))⁻¹ * Real.exp (-((1 - 2 * t) / 2) * x ^ 2)) volume :=
    (integrable_exp_neg_mul_sq hb).const_mul _
  refine hint_g.congr (Filter.Eventually.of_forall fun x => ?_)
  have hnn : 0 ≤ ProbabilityTheory.gaussianPDFReal 0 1 x := ProbabilityTheory.gaussianPDFReal_nonneg 0 1 x
  change (Real.sqrt (2 * Real.pi))⁻¹ * Real.exp (-((1 - 2 * t) / 2) * x ^ 2) =
    (Real.toNNReal (ProbabilityTheory.gaussianPDFReal 0 1 x) : ℝ) * Real.exp (t * x ^ 2)
  rw [Real.coe_toNNReal _ hnn, ProbabilityTheory.gaussianPDFReal_def]
  simp only [NNReal.coe_one, mul_one, sub_zero]
  rw [mul_assoc, ← Real.exp_add]
  congr 2
  ring

/-- **Theorem 4 (Exact Chi-Square-1 MGF from Gaussian Measure):**
For a standard Gaussian `Z ~ gaussianReal 0 1` and any `t` with `2 * t < 1`:
  `∫ x, Real.exp (t * x ^ 2) ∂(gaussianReal 0 1) = (Real.sqrt (1 - 2 * t))⁻¹`
  `= Real.exp (-(1 / 2 : ℝ) * Real.log (1 - 2 * t))`. -/
theorem gaussian_sq_mgf_exact {t : ℝ} (ht : 2 * t < 1) :
    (∫ x : ℝ, Real.exp (t * x ^ 2) ∂(ProbabilityTheory.gaussianReal 0 1)) =
      (Real.sqrt (1 - 2 * t))⁻¹ ∧
    (∫ x : ℝ, Real.exp (t * x ^ 2) ∂(ProbabilityTheory.gaussianReal 0 1)) =
      Real.exp (-(1 / 2 : ℝ) * Real.log (1 - 2 * t)) := by
  have h1 : (1 : NNReal) ≠ 0 := one_ne_zero
  have hpos : 0 < 1 - 2 * t := by linarith
  have hpi : 0 < Real.pi := Real.pi_pos
  have hint_eq :
      (∫ x : ℝ, Real.exp (t * x ^ 2) ∂(ProbabilityTheory.gaussianReal 0 1)) =
        (Real.sqrt (1 - 2 * t))⁻¹ := by
    rw [ProbabilityTheory.integral_gaussianReal_eq_integral_smul h1]
    have hfun :
        (fun x : ℝ => ProbabilityTheory.gaussianPDFReal 0 1 x • Real.exp (t * x ^ 2)) =
        (fun x : ℝ => (Real.sqrt (2 * Real.pi))⁻¹ * Real.exp (-((1 - 2 * t) / 2) * x ^ 2)) := by
      funext x
      simp only [ProbabilityTheory.gaussianPDFReal_def, NNReal.coe_one, mul_one, sub_zero, smul_eq_mul]
      rw [mul_assoc, ← Real.exp_add]
      congr 2
      ring
    rw [hfun, integral_const_mul, integral_gaussian]
    have hdiv : Real.pi / ((1 - 2 * t) / 2) = (2 * Real.pi) / (1 - 2 * t) := by
      field_simp [ne_of_gt hpos]
    rw [hdiv, Real.sqrt_div (by positivity)]
    have hsq2pi : Real.sqrt (2 * Real.pi) ≠ 0 := Real.sqrt_ne_zero'.mpr (by positivity)
    have hsq1t : Real.sqrt (1 - 2 * t) ≠ 0 := Real.sqrt_ne_zero'.mpr hpos
    field_simp [hsq2pi, hsq1t]
  refine ⟨hint_eq, ?_⟩
  rw [hint_eq]
  have hlog : -(1 / 2 : ℝ) * Real.log (1 - 2 * t) = -Real.log (Real.sqrt (1 - 2 * t)) := by
    rw [Real.log_sqrt hpos.le]
    ring
  rw [hlog, Real.exp_neg, Real.exp_log (Real.sqrt_pos.mpr hpos)]

/-- **Theorem 5 (Exact Scaled Gaussian Quadratic MGF & Integrability):**
For any probability measure `μ`, any measurable standard Gaussian variable `Z : Ω → ℝ`
(`Measure.map Z μ = gaussianReal 0 1`), any modal amplitude `σ : ℝ`, and any `t : ℝ` with
`2 * t * σ ^ 2 < 1`:
(i) `ω ↦ Real.exp (t * (σ ^ 2 * (Z ω) ^ 2))` is Bochner integrable under `μ`;
(ii) `ProbabilityTheory.mgf (fun ω => σ ^ 2 * (Z ω) ^ 2) μ t = Real.exp (-(1 / 2 : ℝ) * Real.log (1 - 2 * t * σ ^ 2))`. -/
theorem gaussian_sq_mgf_bound
    {Ω : Type*} [MeasurableSpace Ω] (μ : Measure Ω)
    {Z : Ω → ℝ} {σ t : ℝ}
    (hZ_meas : Measurable Z)
    (hZ_law : Measure.map Z μ = ProbabilityTheory.gaussianReal 0 1)
    (ht : 2 * t * σ ^ 2 < 1) :
    Integrable (fun ω => Real.exp (t * (σ ^ 2 * (Z ω) ^ 2))) μ ∧
    ProbabilityTheory.mgf (fun ω => σ ^ 2 * (Z ω) ^ 2) μ t =
      Real.exp (-(1 / 2 : ℝ) * Real.log (1 - 2 * t * σ ^ 2)) := by
  have ht' : 2 * (t * σ ^ 2) < 1 := by linarith
  have hint_g := gaussian_sq_exp_integrable_aux ht'
  have hcont : Continuous (fun x : ℝ => Real.exp ((t * σ ^ 2) * x ^ 2)) := by fun_prop
  have hcomp_int : Integrable (fun ω => Real.exp ((t * σ ^ 2) * (Z ω) ^ 2)) μ := by
    have hiff := MeasureTheory.integrable_map_measure (μ := μ)
      (f := Z) (g := fun x : ℝ => Real.exp ((t * σ ^ 2) * x ^ 2))
      hcont.aestronglyMeasurable hZ_meas.aemeasurable
    rw [hZ_law] at hiff
    exact hiff.mp hint_g
  have hfun_eq : (fun ω => Real.exp (t * (σ ^ 2 * (Z ω) ^ 2))) =
      (fun ω => Real.exp ((t * σ ^ 2) * (Z ω) ^ 2)) := by
    funext ω; congr 1; ring
  refine ⟨hfun_eq ▸ hcomp_int, ?_⟩
  simp only [ProbabilityTheory.mgf]
  rw [hfun_eq]
  have himap := MeasureTheory.integral_map (μ := μ) (φ := Z)
    (f := fun x : ℝ => Real.exp ((t * σ ^ 2) * x ^ 2))
    hZ_meas.aemeasurable hcont.aestronglyMeasurable
  rw [hZ_law] at himap
  rw [← himap, (gaussian_sq_mgf_exact ht').2]
  congr 3; ring

/-- **Theorem 6 (Full Bochner Integrability of Weighted Karhunen–Loève / Fourier Energy):**
For any `m` independent standard Gaussian modes `Z : Fin m → Ω → ℝ` (`iIndepFun Z μ`,
`Measure.map (Z k) μ = gaussianReal 0 1`) and modal weights `σ : Fin m → ℝ`, whenever
`∀ k, 2 * t * (σ k) ^ 2 < 1`, the exponentially tilted total Parseval / Arias energy
`ω ↦ Real.exp (t * ∑ k : Fin m, (σ k) ^ 2 * (Z k ω) ^ 2)` is Bochner integrable under `μ`. -/
theorem weighted_chi_square_exp_integrable
    {Ω : Type*} [MeasurableSpace Ω] (μ : Measure Ω) [IsProbabilityMeasure μ]
    {m : ℕ} {Z : Fin m → Ω → ℝ} {σ : Fin m → ℝ} {t : ℝ}
    (hindep : ProbabilityTheory.iIndepFun Z μ)
    (hmeas : ∀ k, Measurable (Z k))
    (hlaw : ∀ k, Measure.map (Z k) μ = ProbabilityTheory.gaussianReal 0 1)
    (ht : ∀ k, 2 * t * (σ k) ^ 2 < 1) :
    Integrable (fun ω => Real.exp (t * ∑ k : Fin m, (σ k) ^ 2 * (Z k ω) ^ 2)) μ := by
  let Y : Fin m → Ω → ℝ := fun k ω => (σ k) ^ 2 * (Z k ω) ^ 2
  have hY_meas : ∀ k, Measurable (Y k) := fun k => measurable_const.mul ((hmeas k).pow_const 2)
  have hY_indep : ProbabilityTheory.iIndepFun Y μ :=
    hindep.comp (fun k x => (σ k) ^ 2 * x ^ 2) (fun k => measurable_const.mul (measurable_id.pow_const 2))
  have hY_int : ∀ k, Integrable (fun ω => Real.exp (t * Y k ω)) μ := fun k =>
    (gaussian_sq_mgf_bound μ (hmeas k) (hlaw k) (ht k)).1
  suffices hfin : ∀ s : Finset (Fin m),
      Integrable (fun ω => Real.exp (t * ∑ k ∈ s, Y k ω)) μ by
    exact hfin Finset.univ
  intro s
  classical
  induction s using Finset.induction_on with
  | empty =>
    simp only [Finset.sum_empty, mul_zero, Real.exp_zero]
    exact integrable_const 1
  | @insert a s ha ih =>
    have hsplit : (fun ω => Real.exp (t * ∑ k ∈ insert a s, Y k ω)) =
        (fun ω => Real.exp (t * Y a ω)) * (fun ω => Real.exp (t * ∑ k ∈ s, Y k ω)) := by
      funext ω
      simp only [Pi.mul_apply, Finset.sum_insert ha, mul_add, Real.exp_add]
    rw [hsplit]
    have hind_sum : ProbabilityTheory.IndepFun (Y a) (fun ω => ∑ k ∈ s, Y k ω) μ := by
      have h' := (hY_indep.indepFun_finsetSum_of_notMem hY_meas ha).symm
      have hfun : (∑ j ∈ s, Y j) = (fun ω => ∑ k ∈ s, Y k ω) := by
        funext ω; simp
      rwa [hfun] at h'
    have hind_exp : ProbabilityTheory.IndepFun
        (fun ω => Real.exp (t * Y a ω)) (fun ω => Real.exp (t * ∑ k ∈ s, Y k ω)) μ :=
      hind_sum.comp (measurable_const.mul measurable_id).exp (measurable_const.mul measurable_id).exp
    exact hind_exp.integrable_mul (hY_int a) ih

/-- **Theorem 7 (Superlinearity / Convexity of `-log(1 - x) / x` on `(0, 1)`):**
For all `0 ≤ x ≤ y < 1` with `0 < y`:
  `-Real.log (1 - x) ≤ (x / y) * (-Real.log (1 - y))`.
This is the exact analytic mechanism driving the spectral-bandwidth cumulant bound:
concentrating energy into fewer modes strictly increases the logarithmic cumulant. -/
theorem neg_log_one_sub_div_mono {x y : ℝ}
    (hx0 : 0 ≤ x) (hy0 : 0 < y) (hxy : x ≤ y) (hy1 : y < 1) :
    -Real.log (1 - x) ≤ (x / y) * (-Real.log (1 - y)) := by
  rcases eq_or_lt_of_le hx0 with rfl | hx_pos
  · simp
  · -- Prove h(u) = (-log(1 - u)) / u is monotone on (0, 1) via h'(u) ≥ 0
    let h : ℝ → ℝ := fun u => (-Real.log (1 - u)) / u
    have hderiv : ∀ u ∈ Set.Ioo (0 : ℝ) 1,
        HasDerivAt h ((u / (1 - u) + Real.log (1 - u)) / u ^ 2) u := by
      intro u hu
      have hu0 : u ≠ 0 := ne_of_gt hu.1
      have h1u : 1 - u ≠ 0 := by linarith [hu.2]
      have hd1 : HasDerivAt (fun s : ℝ => 1 - s) (-1) u := by
        simpa [Pi.sub_def] using (hasDerivAt_const u (1 : ℝ)).sub (hasDerivAt_id' u)
      have hd2 : HasDerivAt (fun s => -Real.log (1 - s)) (1 / (1 - u)) u := by
        have hlog := (hd1.log h1u).neg
        convert hlog using 1
        field_simp [h1u]
      have hq := hd2.div (hasDerivAt_id' u) hu0
      convert hq using 1
      field_simp [hu0, h1u]
      ring
    have hmono : MonotoneOn h (Set.Ioo (0 : ℝ) 1) := by
      refine monotoneOn_of_deriv_nonneg (convex_Ioo 0 1)
        (fun u hu => (hderiv u hu).continuousAt.continuousWithinAt)
        (fun u hu => (hderiv u (by rwa [interior_Ioo] at hu)).differentiableAt.differentiableWithinAt)
        (fun u hu => ?_)
      rw [interior_Ioo] at hu
      rw [(hderiv u hu).deriv]
      apply div_nonneg _ (sq_nonneg u)
      have h1u_pos : 0 < 1 - u := by linarith [hu.2]
      have hinv : 0 < (1 - u)⁻¹ := inv_pos.mpr h1u_pos
      have hlog_le : Real.log ((1 - u)⁻¹) ≤ (1 - u)⁻¹ - 1 := Real.log_le_sub_one_of_pos hinv
      rw [Real.log_inv] at hlog_le
      have halg : (1 - u)⁻¹ - 1 = u / (1 - u) := by
        field_simp [ne_of_gt h1u_pos]
        ring
      linarith
    have hle : h x ≤ h y := hmono ⟨hx_pos, lt_of_le_of_lt hxy hy1⟩ ⟨hy0, hy1⟩ hxy
    dsimp only [h] at hle
    have hmul := mul_le_mul_of_nonneg_left hle hx_pos.le
    rw [mul_div_cancel₀ _ (ne_of_gt hx_pos)] at hmul
    convert hmul using 1
    ring

/-- **Theorem 8 (Exact Spectral-Bandwidth Cumulant Bound):**
For `m` modal weights `σ : Fin m → ℝ`, peak modal amplitude `σ_max > 0` obeying
`∀ k, (σ k) ^ 2 ≤ σ_max ^ 2`, total mean energy `μ_E := ∑ k : Fin m, (σ k) ^ 2`,
effective spectral bandwidth `N_eff := μ_E / σ_max ^ 2`, and any `0 < t` with `2 * t * σ_max ^ 2 < 1`:
  `∑ k : Fin m, (-(1 / 2 : ℝ) * Real.log (1 - 2 * t * (σ k) ^ 2))`
  `≤ -(N_eff / 2) * Real.log (1 - 2 * t * σ_max ^ 2)`. -/
theorem weighted_chi_square_mgf_log_bound
    {m : ℕ} {σ : Fin m → ℝ} {σ_max t : ℝ}
    (hσ_pos : 0 < σ_max)
    (hσ_le : ∀ k, (σ k) ^ 2 ≤ σ_max ^ 2)
    (ht0 : 0 < t)
    (ht1 : 2 * t * σ_max ^ 2 < 1) :
    (∑ k : Fin m, (-(1 / 2 : ℝ) * Real.log (1 - 2 * t * (σ k) ^ 2))) ≤
      -(((∑ k : Fin m, (σ k) ^ 2) / σ_max ^ 2) / 2) * Real.log (1 - 2 * t * σ_max ^ 2) := by
  have hy0 : 0 < 2 * t * σ_max ^ 2 := by positivity
  have hterm : ∀ k : Fin m,
      -(1 / 2 : ℝ) * Real.log (1 - 2 * t * (σ k) ^ 2) ≤
        ((σ k) ^ 2 / σ_max ^ 2) * (-(1 / 2 : ℝ) * Real.log (1 - 2 * t * σ_max ^ 2)) := by
    intro k
    have hx0 : 0 ≤ 2 * t * (σ k) ^ 2 := by positivity
    have hxy : 2 * t * (σ k) ^ 2 ≤ 2 * t * σ_max ^ 2 :=
      mul_le_mul_of_nonneg_left (hσ_le k) (by positivity)
    have hmono := neg_log_one_sub_div_mono hx0 hy0 hxy ht1
    have hratio : (2 * t * (σ k) ^ 2) / (2 * t * σ_max ^ 2) = (σ k) ^ 2 / σ_max ^ 2 := by
      have h2t : (2 * t : ℝ) ≠ 0 := by positivity
      field_simp [h2t, ne_of_gt hσ_pos]
    rw [hratio] at hmono
    have hhalf := mul_le_mul_of_nonneg_left hmono (by norm_num : (0 : ℝ) ≤ 1 / 2)
    linarith
  calc
    (∑ k : Fin m, (-(1 / 2 : ℝ) * Real.log (1 - 2 * t * (σ k) ^ 2)))
        ≤ ∑ k : Fin m, ((σ k) ^ 2 / σ_max ^ 2) * (-(1 / 2 : ℝ) * Real.log (1 - 2 * t * σ_max ^ 2)) :=
          Finset.sum_le_sum (fun k _ => hterm k)
    _ = (∑ k : Fin m, (σ k) ^ 2 / σ_max ^ 2) * (-(1 / 2 : ℝ) * Real.log (1 - 2 * t * σ_max ^ 2)) := by
          rw [← Finset.sum_mul]
    _ = -(((∑ k : Fin m, (σ k) ^ 2) / σ_max ^ 2) / 2) * Real.log (1 - 2 * t * σ_max ^ 2) := by
          rw [← Finset.sum_div]
          ring

/-- **Theorem 9 (Exact Exponential MGF Upper Bound for Weighted Gaussian KL Processes):**
For `m` independent standard Gaussian Karhunen–Loève / Fourier modes `Z : Fin m → Ω → ℝ`
with Parseval energy `E ω = ∑ k : Fin m, (σ k) ^ 2 * (Z k ω) ^ 2`, peak weight `σ_max > 0`,
and `0 < t` with `2 * t * σ_max ^ 2 < 1`:
  `ProbabilityTheory.mgf (fun ω => ∑ k : Fin m, (σ k) ^ 2 * (Z k ω) ^ 2) μ t`
  `≤ Real.exp (-(((∑ k : Fin m, (σ k) ^ 2) / σ_max ^ 2) / 2) * Real.log (1 - 2 * t * σ_max ^ 2))`. -/
theorem weighted_chi_square_mgf_exp_upper_bound
    {Ω : Type*} [MeasurableSpace Ω] (μ : Measure Ω) [IsProbabilityMeasure μ]
    {m : ℕ} {Z : Fin m → Ω → ℝ} {σ : Fin m → ℝ} {σ_max t : ℝ}
    (hindep : ProbabilityTheory.iIndepFun Z μ)
    (hmeas : ∀ k, Measurable (Z k))
    (hlaw : ∀ k, Measure.map (Z k) μ = ProbabilityTheory.gaussianReal 0 1)
    (hσ_pos : 0 < σ_max)
    (hσ_le : ∀ k, (σ k) ^ 2 ≤ σ_max ^ 2)
    (ht0 : 0 < t)
    (ht1 : 2 * t * σ_max ^ 2 < 1) :
    ProbabilityTheory.mgf (fun ω => ∑ k : Fin m, (σ k) ^ 2 * (Z k ω) ^ 2) μ t ≤
      Real.exp (-(((∑ k : Fin m, (σ k) ^ 2) / σ_max ^ 2) / 2) * Real.log (1 - 2 * t * σ_max ^ 2)) := by
  let Y : Fin m → Ω → ℝ := fun k ω => (σ k) ^ 2 * (Z k ω) ^ 2
  have hY_meas : ∀ k, Measurable (Y k) := fun k => measurable_const.mul ((hmeas k).pow_const 2)
  have hY_indep : ProbabilityTheory.iIndepFun Y μ :=
    hindep.comp (fun k x => (σ k) ^ 2 * x ^ 2) (fun k => measurable_const.mul (measurable_id.pow_const 2))
  have hsum_eq : (fun ω => ∑ k : Fin m, (σ k) ^ 2 * (Z k ω) ^ 2) = ∑ k ∈ Finset.univ, Y k := by
    funext ω; simp [Y]
  rw [hsum_eq, hY_indep.mgf_sum hY_meas Finset.univ]
  have hprod :
      (∏ k : Fin m, ProbabilityTheory.mgf (Y k) μ t) =
        Real.exp (∑ k : Fin m, (-(1 / 2 : ℝ) * Real.log (1 - 2 * t * (σ k) ^ 2))) := by
    rw [Real.exp_sum]
    refine Finset.prod_congr rfl fun k _ => ?_
    have htk : 2 * t * (σ k) ^ 2 < 1 :=
      lt_of_le_of_lt (mul_le_mul_of_nonneg_left (hσ_le k) (by positivity)) ht1
    exact (gaussian_sq_mgf_bound μ (hmeas k) (hlaw k) htk).2
  rw [hprod]
  exact Real.exp_le_exp.mpr (weighted_chi_square_mgf_log_bound hσ_pos hσ_le ht0 ht1)

end StochasticFragility
