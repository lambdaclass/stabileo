import Mathlib.Analysis.SpecialFunctions.Trigonometric.Basic
import Mathlib.Analysis.SpecialFunctions.Trigonometric.Deriv
import Mathlib.Analysis.SpecialFunctions.Trigonometric.DerivHyp
import Mathlib.Analysis.SpecialFunctions.ExpDeriv
import Mathlib.Analysis.SpecialFunctions.Log.Deriv
import Mathlib.Analysis.Calculus.Deriv.MeanValue
import Mathlib.LinearAlgebra.Matrix.Determinant.Basic
import Mathlib.Tactic.Linarith
import Mathlib.Tactic.FieldSimp
import Mathlib.Tactic.Ring
import Mathlib.Tactic.Positivity
import Mathlib.Tactic.FinCases

/-!
# Pad Stiffness Identities and Thompson-Metric Contraction Factor

Formalizes Lemmas 2.2 and 2.3 of *Rare-Gap Buckling in Intermittently Supported Members*:
- Exact dimensionless pad denominators `D₊(α) = cosh² α + cos² α` and
  `D₋(α) = sinh² α - sin² α`, proving `D₊(α) - D₋(α) = 2`,
  `D₋(α) = (cosh(2α) + cos(2α) - 2)/2 > 0` for all `α > 0`, and `R(α) = D₊(α)/D₋(α) > 1`.
- Exact matrix identities (Lemma 2.2): `det M₀(α) = 4 B² β⁴ D₊(α) D₋(α)`,
  `K_clamped(a) = R(α) K_free(a)`, `K_∞ C_∞ = I₂`, and `K_free(a) C_free(a) = I₂`.
- Exact Thompson-metric contraction inequality (Lemma 2.3(2)):
  for every `R > 1`, `ρ(R) = log(R - 1 + R⁻¹) / log R ∈ (0, 1)`, and for every `t ∈ [0, log R]`,
  `log(1 + (1 - R⁻¹)(e^t - 1)) ≤ ρ(R) * t` (strict for `t ∈ (0, log R)`).
- Exponential truncation slope bound (Lemma 2.3(3)):
  for `R > 1` and `t ∈ [0, log R]`, `e^t - 1 ≤ ((R - 1) / log R) * t`.
-/

namespace RareGapBuckling

noncomputable section

open Real Matrix

/-! ### 1. Dimensionless Pad Denominators `D₊`, `D₋`, and Contraction Ratio `R` (Lemma 2.2) -/

/-- Free-end pad denominator `D₊(α) = cosh² α + cos² α` (Lemma 2.2). -/
def D_plus (α : ℝ) : ℝ := Real.cosh α ^ 2 + Real.cos α ^ 2

/-- Clamped-end pad denominator `D₋(α) = sinh² α - sin² α` (Lemma 2.2). -/
def D_minus (α : ℝ) : ℝ := Real.sinh α ^ 2 - Real.sin α ^ 2

/-- Clamped-to-free proportionality ratio `R(α) = D₊(α) / D₋(α)` (Theorem 1(3), Lemma 2.2). -/
def R_ratio (α : ℝ) : ℝ := D_plus α / D_minus α

/-- **Lemma 2.2(1a):** `D₊(α) - D₋(α) = 2` identically for all `α ∈ ℝ`. -/
theorem D_plus_sub_D_minus (α : ℝ) : D_plus α - D_minus α = 2 := by
  unfold D_plus D_minus
  have h1 : Real.cosh α ^ 2 - Real.sinh α ^ 2 = 1 := Real.cosh_sq_sub_sinh_sq α
  have h2 : Real.cos α ^ 2 + Real.sin α ^ 2 = 1 := by linarith [Real.sin_sq_add_cos_sq α]
  linarith

/-- Double-angle identity `D₋(α) = (cosh(2α) + cos(2α) - 2) / 2`. -/
theorem D_minus_double_angle (α : ℝ) :
    D_minus α = (Real.cosh (2 * α) + Real.cos (2 * α) - 2) / 2 := by
  unfold D_minus
  rw [Real.cosh_two_mul, Real.cos_two_mul]
  have h1 : Real.cosh α ^ 2 = 1 + Real.sinh α ^ 2 := by linarith [Real.cosh_sq_sub_sinh_sq α]
  have h2 : Real.cos α ^ 2 = 1 - Real.sin α ^ 2 := by linarith [Real.sin_sq_add_cos_sq α]
  linarith

/-- Double-angle identity `D₊(α) = (cosh(2α) + cos(2α) + 2) / 2`. -/
theorem D_plus_double_angle (α : ℝ) :
    D_plus α = (Real.cosh (2 * α) + Real.cos (2 * α) + 2) / 2 := by
  have := D_plus_sub_D_minus α
  have := D_minus_double_angle α
  linarith

/-- Elementary hyperbolic inequality: `x < sinh x` for all `x > 0`. -/
theorem lt_sinh_of_pos {x : ℝ} (hx : 0 < x) : x < Real.sinh x := by
  have hcont : ContinuousOn (fun s => Real.sinh s - s) (Set.Icc 0 x) :=
    (Real.continuous_sinh.sub continuous_id).continuousOn
  have hdiff : ∀ s ∈ Set.Ioo (0 : ℝ) x, HasDerivAt (fun t => Real.sinh t - t) (Real.cosh s - 1) s :=
    fun s _ => (Real.hasDerivAt_sinh s).sub (hasDerivAt_id s)
  obtain ⟨c, hc, hmv⟩ := exists_hasDerivAt_eq_slope (fun t => Real.sinh t - t)
    (fun s => Real.cosh s - 1) hx hcont hdiff
  have hc_pos : 0 < c := hc.1
  have hcosh_gt : 1 < Real.cosh c := by
    have hsq : Real.cosh c ^ 2 = 1 + Real.sinh c ^ 2 := by linarith [Real.cosh_sq_sub_sinh_sq c]
    have hsinh_ne : Real.sinh c ≠ 0 := ne_of_gt (Real.sinh_pos_iff.mpr hc_pos)
    have hsinh_sq : 0 < Real.sinh c ^ 2 := sq_pos_of_ne_zero hsinh_ne
    have hcosh_pos : 0 < Real.cosh c := Real.cosh_pos c
    nlinarith
  have hslope_pos : 0 < (Real.sinh x - x - (Real.sinh 0 - 0)) / (x - 0) := by
    rw [← hmv]; linarith
  rw [Real.sinh_zero, sub_zero, sub_zero, sub_zero, div_pos_iff_of_pos_right hx] at hslope_pos
  linarith

/-- **Lemma 2.2(1b):** `D₋(α) > 0` for all `α > 0`. -/
theorem D_minus_pos {α : ℝ} (hα : 0 < α) : 0 < D_minus α := by
  unfold D_minus
  have h1 : α < Real.sinh α := lt_sinh_of_pos hα
  have h2 : |Real.sin α| ≤ α := by
    obtain ⟨c, _, hmv⟩ := exists_hasDerivAt_eq_slope Real.sin Real.cos hα
      Real.continuous_sin.continuousOn (fun x _ => Real.hasDerivAt_sin x)
    rw [Real.sin_zero, sub_zero, sub_zero] at hmv
    have hsin : Real.sin α = Real.cos c * α := by
      have := congrArg (· * α) hmv
      rw [div_mul_cancel₀ _ (ne_of_gt hα)] at this
      exact this.symm
    rw [hsin, abs_mul, abs_of_pos hα]
    have hcos : |Real.cos c| ≤ 1 := Real.abs_cos_le_one c
    nlinarith
  have h3 : |Real.sin α| < Real.sinh α := lt_of_le_of_lt h2 h1
  have h4 : |Real.sin α| ^ 2 < Real.sinh α ^ 2 :=
    sq_lt_sq' (by linarith [abs_nonneg (Real.sin α)]) h3
  rw [sq_abs] at h4
  linarith

/-- `D₊(α) > 2` for all `α > 0`. -/
theorem D_plus_gt_two {α : ℝ} (hα : 0 < α) : 2 < D_plus α := by
  linarith [D_plus_sub_D_minus α, D_minus_pos hα]

/-- Exact formula `R(α) = 1 + 2 / D₋(α)` and strict bound `R(α) > 1` for all `α > 0`. -/
theorem R_ratio_eq_and_gt_one {α : ℝ} (hα : 0 < α) :
    R_ratio α = 1 + 2 / D_minus α ∧ 1 < R_ratio α := by
  have hDm : 0 < D_minus α := D_minus_pos hα
  have hDm' : D_minus α ≠ 0 := ne_of_gt hDm
  have hdiff : D_plus α = D_minus α + 2 := by linarith [D_plus_sub_D_minus α]
  have heq : R_ratio α = 1 + 2 / D_minus α := by
    unfold R_ratio
    rw [hdiff]
    field_simp [hDm']
  refine ⟨heq, ?_⟩
  rw [heq]
  have : 0 < 2 / D_minus α := div_pos (by norm_num) hDm
  linarith

/-! ### 2. Exact Extremal Stiffness & Compliance Matrices (Lemma 2.2) -/

/-- Common numerator matrix `M₀(α)` of both `K_free(a)` and `K_clamped(a)` (Lemma 2.2). -/
def M0_mat (B β α : ℝ) : Matrix (Fin 2) (Fin 2) ℝ :=
  !![2 * B * β ^ 3 * (Real.sinh (2 * α) + Real.sin (2 * α)),
     2 * B * β ^ 2 * (Real.sinh α ^ 2 + Real.sin α ^ 2);
     2 * B * β ^ 2 * (Real.sinh α ^ 2 + Real.sin α ^ 2),
     B * β * (Real.sinh (2 * α) - Real.sin (2 * α))]

/-- Free-end single-pad stiffness matrix `K_free(a) = D₊(α)⁻¹ M₀(α)`. -/
def K_free (B β α : ℝ) : Matrix (Fin 2) (Fin 2) ℝ :=
  (D_plus α)⁻¹ • M0_mat B β α

/-- Clamped-end single-pad stiffness matrix `K_clamped(a) = D₋(α)⁻¹ M₀(α)`. -/
def K_clamped (B β α : ℝ) : Matrix (Fin 2) (Fin 2) ℝ :=
  (D_minus α)⁻¹ • M0_mat B β α

/-- Continuous Winkler half-line stiffness matrix `K_∞` (Lemma 2.2(3)). -/
def K_inf (B β : ℝ) : Matrix (Fin 2) (Fin 2) ℝ :=
  !![4 * B * β ^ 3, 2 * B * β ^ 2;
     2 * B * β ^ 2, 2 * B * β]

/-- Continuous Winkler half-line compliance matrix `C_∞ = K_∞⁻¹` (Lemma 2.2(3)). -/
def C_inf (B β : ℝ) : Matrix (Fin 2) (Fin 2) ℝ :=
  !![1 / (2 * B * β ^ 3), -1 / (2 * B * β ^ 2);
    -1 / (2 * B * β ^ 2),  1 / (B * β)]

/-- Free-end single-pad compliance matrix `C_free(a) = K_free(a)⁻¹` (Lemma 2.2(3)). -/
def C_free (B β α : ℝ) : Matrix (Fin 2) (Fin 2) ℝ :=
  (1 / (4 * B * β ^ 3 * D_minus α)) •
    !![Real.sinh (2 * α) - Real.sin (2 * α), -2 * β * (Real.sinh α ^ 2 + Real.sin α ^ 2);
      -2 * β * (Real.sinh α ^ 2 + Real.sin α ^ 2), 2 * β ^ 2 * (Real.sinh (2 * α) + Real.sin (2 * α))]

/-- **Lemma 2.2(1c):** `det M₀(α) = 4 B² β⁴ D₊(α) D₋(α)` identically. -/
theorem M0_mat_det (B β α : ℝ) :
    (M0_mat B β α).det = 4 * B ^ 2 * β ^ 4 * D_plus α * D_minus α := by
  rw [Matrix.det_fin_two]
  unfold M0_mat D_plus D_minus
  simp only [Matrix.of_apply, Matrix.cons_val', Matrix.cons_val_zero, Matrix.cons_val_one]
  rw [Real.sinh_two_mul, Real.sin_two_mul]
  have h1 : Real.cosh α ^ 2 = 1 + Real.sinh α ^ 2 := by linarith [Real.cosh_sq_sub_sinh_sq α]
  have h2 : Real.cos α ^ 2 = 1 - Real.sin α ^ 2 := by linarith [Real.sin_sq_add_cos_sq α]
  linear_combination
    (8 * B ^ 2 * β ^ 4 * Real.sinh α ^ 2 - 4 * B ^ 2 * β ^ 4 * (Real.sinh α ^ 2 - Real.sin α ^ 2)) * h1 +
    (-8 * B ^ 2 * β ^ 4 * Real.sin α ^ 2 - 4 * B ^ 2 * β ^ 4 * (Real.sinh α ^ 2 - Real.sin α ^ 2)) * h2

/-- **Lemma 2.2(2) (Exact Clamped–Free Proportionality):**
`K_clamped(a) = R(α) K_free(a)` for all `α > 0`. -/
theorem K_clamped_eq_R_smul_K_free (B β : ℝ) {α : ℝ} (hα : 0 < α) :
    K_clamped B β α = R_ratio α • K_free B β α := by
  unfold K_clamped K_free R_ratio
  rw [smul_smul]
  have hDp : D_plus α ≠ 0 := ne_of_gt (by linarith [D_plus_gt_two hα])
  have hDm : D_minus α ≠ 0 := ne_of_gt (D_minus_pos hα)
  congr 1
  field_simp [hDp, hDm]

/-- **Lemma 2.2(3a):** `K_∞ * C_∞ = I₂` for all `B ≠ 0, β ≠ 0`. -/
theorem K_inf_mul_C_inf {B β : ℝ} (hB : B ≠ 0) (hβ : β ≠ 0) :
    K_inf B β * C_inf B β = 1 := by
  ext i j
  fin_cases i <;> fin_cases j <;>
    simp [K_inf, C_inf, Matrix.mul_apply, Fin.sum_univ_two] <;>
    field_simp [hB, hβ] <;> ring

/-- **Lemma 2.2(3b):** `K_free(a) * C_free(a) = I₂` for all `B ≠ 0, β ≠ 0, α > 0`. -/
theorem K_free_mul_C_free {B β α : ℝ} (hB : B ≠ 0) (hβ : β ≠ 0) (hα : 0 < α) :
    K_free B β α * C_free B β α = 1 := by
  have hDp : D_plus α ≠ 0 := ne_of_gt (by linarith [D_plus_gt_two hα])
  have hDm : D_minus α ≠ 0 := ne_of_gt (D_minus_pos hα)
  have hdet : (Real.sinh (2 * α) + Real.sin (2 * α)) * (Real.sinh (2 * α) - Real.sin (2 * α)) -
      2 * (Real.sinh α ^ 2 + Real.sin α ^ 2) ^ 2 = 2 * D_plus α * D_minus α := by
    have hM := M0_mat_det 1 1 α
    rw [Matrix.det_fin_two] at hM
    unfold M0_mat at hM
    simp only [Matrix.of_apply, Matrix.cons_val', Matrix.cons_val_zero, Matrix.cons_val_one,
      one_pow, mul_one] at hM
    linarith
  ext i j
  fin_cases i <;> fin_cases j
  · simp [K_free, C_free, M0_mat, Matrix.mul_apply, Fin.sum_univ_two]
    field_simp [hB, hβ, hDp, hDm]
    linear_combination (2 : ℝ) * hdet
  · simp [K_free, C_free, M0_mat, Matrix.mul_apply, Fin.sum_univ_two]
    field_simp [hB, hβ, hDp, hDm]
    ring
  · simp [K_free, C_free, M0_mat, Matrix.mul_apply, Fin.sum_univ_two]
    field_simp [hB, hβ, hDp, hDm]
    ring
  · simp [K_free, C_free, M0_mat, Matrix.mul_apply, Fin.sum_univ_two]
    field_simp [hB, hβ, hDp, hDm]
    linear_combination (2 : ℝ) * hdet

/-! ### 3. Thompson-Metric Contraction Factor and Exact Secant Inequality (Lemma 2.3) -/

/-- Exact Thompson-metric contraction constant
`ρ(R) = log(R - 1 + R⁻¹) / log R` (Theorem 1(3), Lemma 2.3(2)). -/
def rho_contraction (R : ℝ) : ℝ :=
  Real.log (R - 1 + R⁻¹) / Real.log R

/-- Exact nonlinear Thompson-metric step function
`f_sec(R, t) = log(1 + (1 - R⁻¹)(e^t - 1))` (Lemma 2.3(2), eq. (2.4)). -/
def f_sec (R t : ℝ) : ℝ :=
  Real.log (1 + (1 - R⁻¹) * (Real.exp t - 1))

/-- Algebraic Möbius identity from Lemma 2.3(2):
setting `μ = 1 + (1 - R⁻¹)(γ - 1)`, we have `1 ≤ μ ≤ γ` and `(γ - μ)(R - 1) = μ - 1`. -/
theorem mobius_step_identity {R γ : ℝ} (hR : 1 < R) (hγ : 1 ≤ γ) :
    let μ := 1 + (1 - R⁻¹) * (γ - 1)
    1 ≤ μ ∧ μ ≤ γ ∧ (γ - μ) * (R - 1) = μ - 1 := by
  have hR_pos : 0 < R := by linarith
  have hR_ne : R ≠ 0 := ne_of_gt hR_pos
  have hinv_lt : R⁻¹ < 1 := inv_lt_one_of_one_lt₀ hR
  have hinv_pos : 0 < R⁻¹ := inv_pos.mpr hR_pos
  have hθ_pos : 0 < 1 - R⁻¹ := by linarith
  refine ⟨?_, ?_, ?_⟩
  · nlinarith
  · nlinarith
  · field_simp [hR_ne]; ring

/-- For every `R > 1`, `1 < R - 1 + R⁻¹ < R`, hence `ρ(R) ∈ (0, 1)` strictly (Lemma 2.3(2)). -/
theorem rho_contraction_mem_Ioo {R : ℝ} (hR : 1 < R) :
    rho_contraction R ∈ Set.Ioo (0 : ℝ) 1 := by
  have hR_pos : 0 < R := by linarith
  have hR_ne : R ≠ 0 := ne_of_gt hR_pos
  have hlogR_pos : 0 < Real.log R := Real.log_pos hR
  have hgt1 : 1 < R - 1 + R⁻¹ := by
    have hsq : 0 < (R - 1) ^ 2 / R := div_pos (sq_pos_of_pos (by linarith)) hR_pos
    have heq : R - 1 + R⁻¹ - 1 = (R - 1) ^ 2 / R := by field_simp [hR_ne]; ring
    linarith
  have hltR : R - 1 + R⁻¹ < R := by
    have : R⁻¹ < 1 := inv_lt_one_of_one_lt₀ hR
    linarith
  unfold rho_contraction
  constructor
  · exact div_pos (Real.log_pos hgt1) hlogR_pos
  · rw [div_lt_one hlogR_pos]
    exact Real.log_lt_log (by linarith) hltR

private lemma f_sec_arg_eq {R t : ℝ} :
    1 + (1 - R⁻¹) * (Real.exp t - 1) = R⁻¹ + (1 - R⁻¹) * Real.exp t := by
  ring

private lemma f_sec_arg_pos {R : ℝ} (hR : 1 < R) (t : ℝ) :
    0 < 1 + (1 - R⁻¹) * (Real.exp t - 1) := by
  rw [f_sec_arg_eq]
  have hR_pos : 0 < R := by linarith
  have hinv_pos : 0 < R⁻¹ := inv_pos.mpr hR_pos
  have hinv_lt : R⁻¹ < 1 := inv_lt_one_of_one_lt₀ hR
  have hexp : 0 < Real.exp t := Real.exp_pos t
  nlinarith

private lemma f_sec_hasDerivAt {R : ℝ} (hR : 1 < R) (t : ℝ) :
    HasDerivAt (f_sec R)
      ((1 - R⁻¹) * Real.exp t / (1 + (1 - R⁻¹) * (Real.exp t - 1))) t := by
  unfold f_sec
  have harg : HasDerivAt (fun s => 1 + (1 - R⁻¹) * (Real.exp s - 1))
      ((1 - R⁻¹) * Real.exp t) t := by
    have h1 : HasDerivAt (fun s => Real.exp s - 1) (Real.exp t) t := by
      convert (Real.hasDerivAt_exp t).sub_const (1 : ℝ) using 1
    convert (h1.const_mul (1 - R⁻¹)).const_add (1 : ℝ) using 1
  exact harg.log (ne_of_gt (f_sec_arg_pos hR t))

private lemma f_sec_deriv_strictMono {R : ℝ} (hR : 1 < R) {t₁ t₂ : ℝ} (ht : t₁ < t₂) :
    (1 - R⁻¹) * Real.exp t₁ / (1 + (1 - R⁻¹) * (Real.exp t₁ - 1)) <
    (1 - R⁻¹) * Real.exp t₂ / (1 + (1 - R⁻¹) * (Real.exp t₂ - 1)) := by
  have hR_pos : 0 < R := by linarith
  have hinv_pos : 0 < R⁻¹ := inv_pos.mpr hR_pos
  have hθ_pos : 0 < 1 - R⁻¹ := by linarith [inv_lt_one_of_one_lt₀ hR]
  have hd1 : 0 < 1 + (1 - R⁻¹) * (Real.exp t₁ - 1) := f_sec_arg_pos hR t₁
  have hd2 : 0 < 1 + (1 - R⁻¹) * (Real.exp t₂ - 1) := f_sec_arg_pos hR t₂
  rw [div_lt_div_iff₀ hd1 hd2]
  have hexp : Real.exp t₁ < Real.exp t₂ := Real.exp_lt_exp.mpr ht
  have hdiff :
      (1 - R⁻¹) * Real.exp t₂ * (1 + (1 - R⁻¹) * (Real.exp t₁ - 1)) -
        (1 - R⁻¹) * Real.exp t₁ * (1 + (1 - R⁻¹) * (Real.exp t₂ - 1)) =
      R⁻¹ * (1 - R⁻¹) * (Real.exp t₂ - Real.exp t₁) := by
    ring
  have hpos : 0 < R⁻¹ * (1 - R⁻¹) * (Real.exp t₂ - Real.exp t₁) := by
    have hsub : 0 < Real.exp t₂ - Real.exp t₁ := sub_pos.mpr hexp
    positivity
  linarith

theorem f_sec_zero (R : ℝ) : f_sec R 0 = 0 := by
  unfold f_sec; simp

theorem f_sec_log {R : ℝ} (hR : 1 < R) :
    f_sec R (Real.log R) = Real.log (R - 1 + R⁻¹) := by
  unfold f_sec
  rw [Real.exp_log (by linarith)]
  have hR_ne : R ≠ 0 := ne_of_gt (by linarith)
  congr 1
  field_simp [hR_ne]
  ring

/-- **Lemma 2.3(2) (Exact Thompson-Metric Secant Contraction Inequality, eq. (2.4)):**
For every `R > 1` and every `t ∈ [0, log R]`,
`log(1 + (1 - R⁻¹)(e^t - 1)) ≤ ρ(R) * t`, where `ρ(R) = log(R - 1 + R⁻¹) / log R ∈ (0, 1)`. -/
theorem thompson_secant_contraction {R t : ℝ} (hR : 1 < R)
    (ht : t ∈ Set.Icc (0 : ℝ) (Real.log R)) :
    Real.log (1 + (1 - R⁻¹) * (Real.exp t - 1)) ≤ rho_contraction R * t := by
  change f_sec R t ≤ rho_contraction R * t
  have hlogR_pos : 0 < Real.log R := Real.log_pos hR
  by_cases h0 : t = 0
  · rw [h0, f_sec_zero, mul_zero]
  by_cases h1 : t = Real.log R
  · rw [h1, f_sec_log hR]
    unfold rho_contraction
    rw [div_mul_cancel₀ _ (ne_of_gt hlogR_pos)]
  have ht_pos : 0 < t := lt_of_le_of_ne ht.1 (Ne.symm h0)
  have ht_lt : t < Real.log R := lt_of_le_of_ne ht.2 h1
  have hcont : Continuous (f_sec R) :=
    continuous_iff_continuousAt.mpr (fun s => (f_sec_hasDerivAt hR s).continuousAt)
  obtain ⟨c₁, hc₁, hmv₁⟩ := exists_hasDerivAt_eq_slope (f_sec R)
    (fun s => (1 - R⁻¹) * Real.exp s / (1 + (1 - R⁻¹) * (Real.exp s - 1)))
    ht_pos hcont.continuousOn (fun s _ => f_sec_hasDerivAt hR s)
  obtain ⟨c₂, hc₂, hmv₂⟩ := exists_hasDerivAt_eq_slope (f_sec R)
    (fun s => (1 - R⁻¹) * Real.exp s / (1 + (1 - R⁻¹) * (Real.exp s - 1)))
    ht_lt hcont.continuousOn (fun s _ => f_sec_hasDerivAt hR s)
  have hc_lt : c₁ < c₂ := lt_trans hc₁.2 hc₂.1
  have hslope_lt := f_sec_deriv_strictMono hR hc_lt
  rw [hmv₁, hmv₂, f_sec_zero, sub_zero, sub_zero, f_sec_log hR] at hslope_lt
  have hrem_pos : 0 < Real.log R - t := sub_pos.mpr ht_lt
  rw [div_lt_div_iff₀ ht_pos hrem_pos] at hslope_lt
  have hmul : f_sec R t * Real.log R < Real.log (R - 1 + R⁻¹) * t := by linarith
  have hdiv : f_sec R t < Real.log (R - 1 + R⁻¹) * t / Real.log R :=
    (lt_div_iff₀ hlogR_pos).mpr hmul
  unfold rho_contraction
  linarith [show Real.log (R - 1 + R⁻¹) * t / Real.log R =
    Real.log (R - 1 + R⁻¹) / Real.log R * t by ring]

/-- **Lemma 2.3(3) (Exponential Truncation Secant Bound):**
For every `R > 1` and `t ∈ [0, log R]`, `e^t - 1 ≤ ((R - 1) / log R) * t`. -/
theorem exp_sub_one_secant_le {R t : ℝ} (hR : 1 < R)
    (ht : t ∈ Set.Icc (0 : ℝ) (Real.log R)) :
    Real.exp t - 1 ≤ (R - 1) / Real.log R * t := by
  have hlogR_pos : 0 < Real.log R := Real.log_pos hR
  by_cases h0 : t = 0
  · rw [h0]; simp
  by_cases h1 : t = Real.log R
  · rw [h1, Real.exp_log (by linarith), div_mul_cancel₀ _ (ne_of_gt hlogR_pos)]
  have ht_pos : 0 < t := lt_of_le_of_ne ht.1 (Ne.symm h0)
  have ht_lt : t < Real.log R := lt_of_le_of_ne ht.2 h1
  have hcont : Continuous (fun s => Real.exp s - 1) := Real.continuous_exp.sub continuous_const
  have hder : ∀ s, HasDerivAt (fun u => Real.exp u - 1) (Real.exp s) s :=
    fun s => (Real.hasDerivAt_exp s).sub_const (1 : ℝ)
  obtain ⟨c₁, hc₁, hmv₁⟩ := exists_hasDerivAt_eq_slope (fun s => Real.exp s - 1) Real.exp
    ht_pos hcont.continuousOn (fun s _ => hder s)
  obtain ⟨c₂, hc₂, hmv₂⟩ := exists_hasDerivAt_eq_slope (fun s => Real.exp s - 1) Real.exp
    ht_lt hcont.continuousOn (fun s _ => hder s)
  have hlt : Real.exp c₁ < Real.exp c₂ := Real.exp_lt_exp.mpr (lt_trans hc₁.2 hc₂.1)
  rw [hmv₁, hmv₂, Real.exp_zero, sub_self, sub_zero, sub_zero, Real.exp_log (by linarith)] at hlt
  have hrem_pos : 0 < Real.log R - t := sub_pos.mpr ht_lt
  rw [div_lt_div_iff₀ ht_pos hrem_pos] at hlt
  have hmul : (Real.exp t - 1) * Real.log R < (R - 1) * t := by linarith
  have hdiv : Real.exp t - 1 < (R - 1) * t / Real.log R := (lt_div_iff₀ hlogR_pos).mpr hmul
  linarith [show (R - 1) * t / Real.log R = (R - 1) / Real.log R * t by ring]

end

end RareGapBuckling
