import Mathlib.LinearAlgebra.Matrix.Determinant.Basic
import Mathlib.Basic.Real.Basic
import Mathlib.Tactic.Linarith
import Mathlib.Tactic.LinearCombination
import Mathlib.Tactic.FieldSimp
import Mathlib.Tactic.Ring
import Mathlib.Tactic.NormNum
import Mathlib.Tactic.Positivity
import Mathlib.Tactic.FinCases

/-!
# Exact N = 4 M2 Resultant Uniqueness Theorem (Nominal M2 Fiber Ratio = 3/2)

Formalizes the exact algebraic resultant uniqueness theorem for the benchmark `N = 4` M2 fiber
(Theorem 2e(3) and Section 6.1 of *What Can a Complete Vibration Spectrum Certify About Static
Load Capacity?*):
- Fixed-base 4-story unit-mass stiffness matrix `K4 k₁ k₂ k₃ k₄` and exact characteristic
  polynomial `det(λ I₄ - K4) = λ⁴ - tr4 λ³ + c2_4 λ² - c3_4 λ + det4`.
- **Exact N = 4 M2 Resultant Uniqueness Theorem:**
  Any positive real (in fact any nonzero real!) solution `(k₁, k₂, k₃, k₄)` to the 5-equation M2
  system:
  - `P(λ) = λ⁴ - 106 λ³ + 3380 λ² - 29600 λ + 32000`, AND
  - roof compliance `k₁⁻¹ + k₂⁻¹ + k₃⁻¹ + k₄⁻¹ = 2 / 5` (`= 16 / 40`)
  MUST equal `(40, 8, 5, 20)` OR `(40, 5, 20, 8)`!
  Proved purely algebraically via exact linear elimination in normalized compliance coordinates
  `x_i = 40 / k_i`, exact factorization of `(x₁ - 1)` from both reduced linear forms, and an
  exact integer Bézout certificate `U(x₁) Q₁₂(x₁) + V(x₁) Q_{C1}(x₁) = 286252663258747975432968 ≠ 0`.
- **Exact M2 Fiber Uniform-Load Capacity Ratio = 3/2:**
  Both `(40, 8, 5, 20)` and `(40, 5, 20, 8)` satisfy all 5 M2 equations with uniform-load
  capacities `5/2` and `5/3`, so the exact capacity ratio across the entire M2 fiber is `3/2`!
- **Parametric All-`t` Same-Stock Family (Theorem 2e(3), eq. (3.16)):**
  For every `t ∈ (0, 2)`, `kA(t) = (2t/(2-t), t, 1, t/(2-t))` and
  `kB(t) = (2t/(2-t), 1, t/(2-t), t)` share all 4 characteristic polynomial invariants AND
  static compliances on `{1, 4}`, with exact uniform-load capacity ratio `3/2` for `t ∈ [3/2, 2)`.
-/

namespace SpectralLoadCapacity

noncomputable section

open Matrix

/-- Fixed-base 4-story unit-mass shear-chain stiffness matrix `K(k₁, k₂, k₃, k₄)`. -/
def K4 (k₁ k₂ k₃ k₄ : ℝ) : Matrix (Fin 4) (Fin 4) ℝ :=
  !![k₁ + k₂, -k₂,      0,        0;
    -k₂,       k₂ + k₃, -k₃,      0;
     0,       -k₃,       k₃ + k₄, -k₄;
     0,        0,       -k₄,       k₄]

/-- Exact 4 characteristic polynomial invariants of `K4 k₁ k₂ k₃ k₄`. -/
def tr4 (k₁ k₂ k₃ k₄ : ℝ) : ℝ := k₁ + 2 * k₂ + 2 * k₃ + 2 * k₄
def c2_4 (k₁ k₂ k₃ k₄ : ℝ) : ℝ :=
  k₁ * k₂ + 2 * k₁ * k₃ + 2 * k₁ * k₄ + 3 * k₂ * k₃ + 4 * k₂ * k₄ + 3 * k₃ * k₄
def c3_4 (k₁ k₂ k₃ k₄ : ℝ) : ℝ :=
  k₁ * k₂ * k₃ + 2 * k₁ * k₂ * k₄ + 3 * k₁ * k₃ * k₄ + 4 * k₂ * k₃ * k₄
def det4 (k₁ k₂ k₃ k₄ : ℝ) : ℝ := k₁ * k₂ * k₃ * k₄

/-- Exact characteristic polynomial expansion of `K4 k₁ k₂ k₃ k₄`. -/
theorem charpoly_K4_eq (k₁ k₂ k₃ k₄ lam : ℝ) :
    (lam • (1 : Matrix (Fin 4) (Fin 4) ℝ) - K4 k₁ k₂ k₃ k₄).det =
      lam ^ 4 - tr4 k₁ k₂ k₃ k₄ * lam ^ 3 + c2_4 k₁ k₂ k₃ k₄ * lam ^ 2 -
        c3_4 k₁ k₂ k₃ k₄ * lam + det4 k₁ k₂ k₃ k₄ := by
  rw [Matrix.det_succ_row_zero]
  simp only [Fin.sum_univ_four, Matrix.det_fin_three, Matrix.submatrix_apply,
    Fin.succAbove, K4, tr4, c2_4, c3_4, det4,
    Matrix.sub_apply, Matrix.smul_apply, Matrix.one_apply, smul_eq_mul,
    Matrix.of_apply, Matrix.cons_val', Matrix.cons_val_zero, Matrix.cons_val_one]
  norm_num [Fin.lt_def]
  ring

/-- Uniform-load static limit capacity for `N = 4` (`V = (4, 3, 2, 1)`, linear strength):
`λ_c(k) = min(k₁/4, k₂/3, k₃/2, k₄/1)`. -/
def lamC4_unif (k₁ k₂ k₃ k₄ : ℝ) : ℝ :=
  min (min (k₁ / 4) (k₂ / 3)) (min (k₃ / 2) k₄)

/-- Predicate asserting `(k₁, k₂, k₃, k₄) > 0` lies in the nominal `N = 4` M2 fiber of
`P(λ) = λ⁴ - 106 λ³ + 3380 λ² - 29600 λ + 32000` with roof compliance `C₄₄ = 2/5`. -/
def InNominalM2Fiber4 (k₁ k₂ k₃ k₄ : ℝ) : Prop :=
  0 < k₁ ∧ 0 < k₂ ∧ 0 < k₃ ∧ 0 < k₄ ∧
  tr4 k₁ k₂ k₃ k₄ = 106 ∧
  c2_4 k₁ k₂ k₃ k₄ = 3380 ∧
  c3_4 k₁ k₂ k₃ k₄ = 29600 ∧
  det4 k₁ k₂ k₃ k₄ = 32000 ∧
  k₁⁻¹ + k₂⁻¹ + k₃⁻¹ + k₄⁻¹ = 2 / 5

theorem nominal_branchA_mem : InNominalM2Fiber4 40 8 5 20 := by
  unfold InNominalM2Fiber4 tr4 c2_4 c3_4 det4
  refine ⟨by norm_num, by norm_num, by norm_num, by norm_num,
    by norm_num, by norm_num, by norm_num, by norm_num, by norm_num⟩

theorem nominal_branchB_mem : InNominalM2Fiber4 40 5 20 8 := by
  unfold InNominalM2Fiber4 tr4 c2_4 c3_4 det4
  refine ⟨by norm_num, by norm_num, by norm_num, by norm_num,
    by norm_num, by norm_num, by norm_num, by norm_num, by norm_num⟩

/-- **Exact N = 4 M2 Resultant Uniqueness Theorem:**
Every positive real solution `(k₁, k₂, k₃, k₄)` to the 5-equation nominal M2 system
(`tr = 106, c2 = 3380, c3 = 29600, det = 32000, C₄₄ = 2/5`) MUST satisfy
`(k₁, k₂, k₃, k₄) = (40, 8, 5, 20)` OR `(k₁, k₂, k₃, k₄) = (40, 5, 20, 8)`! -/
theorem m2_resultant_uniqueness_N4 {k₁ k₂ k₃ k₄ : ℝ} (h : InNominalM2Fiber4 k₁ k₂ k₃ k₄) :
    (k₁ = 40 ∧ k₂ = 8 ∧ k₃ = 5 ∧ k₄ = 20) ∨
    (k₁ = 40 ∧ k₂ = 5 ∧ k₃ = 20 ∧ k₄ = 8) := by
  rcases h with ⟨hk1, hk2, hk3, hk4, htr, hc2, hc3, hdet, hcomp⟩
  have hk1' : k₁ ≠ 0 := ne_of_gt hk1
  have hk2' : k₂ ≠ 0 := ne_of_gt hk2
  have hk3' : k₃ ≠ 0 := ne_of_gt hk3
  have hk4' : k₄ ≠ 0 := ne_of_gt hk4
  -- Change to normalized compliance variables `xᵢ = 40 / kᵢ`
  set x₁ : ℝ := 40 / k₁
  set x₂ : ℝ := 40 / k₂
  set x₃ : ℝ := 40 / k₃
  set x₄ : ℝ := 40 / k₄
  unfold tr4 at htr
  unfold c2_4 at hc2
  unfold c3_4 at hc3
  unfold det4 at hdet
  -- Derive the 5 exact integer-coefficient polynomial equations in (x₁, x₂, x₃, x₄)
  have hA : x₁ + x₂ + x₃ + x₄ = 16 := by
    have : 40 * (k₁⁻¹ + k₂⁻¹ + k₃⁻¹ + k₄⁻¹) = 40 * (2 / 5 : ℝ) := congrArg (40 * ·) hcomp
    simp only [x₁, x₂, x₃, x₄]
    field_simp [hk1', hk2', hk3', hk4'] at this ⊢
    linarith
  have hB : 4 * x₁ + 3 * x₂ + 2 * x₃ + x₄ = 37 := by
    have : (k₁ * k₂ * k₃ + 2 * k₁ * k₂ * k₄ + 3 * k₁ * k₃ * k₄ + 4 * k₂ * k₃ * k₄) * 40 /
        (k₁ * k₂ * k₃ * k₄) = 29600 * 40 / 32000 := by
      rw [hc3, hdet]
    simp only [x₁, x₂, x₃, x₄]
    field_simp [hk1', hk2', hk3', hk4'] at this ⊢
    linarith
  have hC : 3 * x₁ * x₂ + 4 * x₁ * x₃ + 3 * x₁ * x₄ + 2 * x₂ * x₃ + 2 * x₂ * x₄ + x₃ * x₄ = 169 := by
    have : (k₁ * k₂ + 2 * k₁ * k₃ + 2 * k₁ * k₄ + 3 * k₂ * k₃ + 4 * k₂ * k₄ + 3 * k₃ * k₄) * 1600 /
        (k₁ * k₂ * k₃ * k₄) = 3380 * 1600 / 32000 := by
      rw [hc2, hdet]
    simp only [x₁, x₂, x₃, x₄]
    field_simp [hk1', hk2', hk3', hk4'] at this ⊢
    linarith
  have hD : 2 * x₁ * (x₂ * x₃ + x₂ * x₄ + x₃ * x₄) + x₂ * x₃ * x₄ = 212 := by
    have : (k₁ + 2 * k₂ + 2 * k₃ + 2 * k₄) * 64000 / (k₁ * k₂ * k₃ * k₄) = 106 * 64000 / 32000 := by
      rw [htr, hdet]
    simp only [x₁, x₂, x₃, x₄]
    field_simp [hk1', hk2', hk3', hk4'] at this ⊢
    linarith
  have hE : x₁ * x₂ * x₃ * x₄ = 80 := by
    simp only [x₁, x₂, x₃, x₄]
    field_simp [hk1', hk2', hk3', hk4']
    linarith
  -- Linear elimination of x₃ and x₄ from hA and hB
  have hx3 : x₃ = 21 - 3 * x₁ - 2 * x₂ := by linarith
  have hx4 : x₄ = 2 * x₁ + x₂ - 5 := by linarith
  -- Reduced bivariate equations in (x₁, x₂)
  have eqC : -4 * x₂ ^ 2 + (63 - 11 * x₁) * x₂ + (-12 * x₁ ^ 2 + 126 * x₁ - 274) = 0 := by
    rw [hx3, hx4] at hC; linarith
  have eqD : -2 * x₂ ^ 3 + (31 - 13 * x₁) * x₂ ^ 2 + (-105 + 151 * x₁ - 22 * x₁ ^ 2) * x₂ +
      (-212 - 210 * x₁ + 114 * x₁ ^ 2 - 12 * x₁ ^ 3) = 0 := by
    rw [hx3, hx4] at hD; linarith
  have eqE : (-2 * x₁) * x₂ ^ 3 + (31 * x₁ - 7 * x₁ ^ 2) * x₂ ^ 2 +
      (-105 * x₁ + 57 * x₁ ^ 2 - 6 * x₁ ^ 3) * x₂ - 80 = 0 := by
    rw [hx3, hx4] at hE; linarith
  -- Eliminate x₂³ and x₂² from eqD and eqE via eqC: BOTH resulting linear forms factor out (x₁ - 1)!
  have hL1 : (x₁ - 1) * ((37 * x₁ - 193) * x₂ + (84 * x₁ ^ 2 - 882 * x₁ + 1422)) = 0 := by
    linear_combination 8 * eqD + (-4 * x₂ - 1 - 15 * x₁) * eqC
  have hL2 : (x₁ - 1) * ((33 * x₁ ^ 2 - 193 * x₁) * x₂ +
      (36 * x₁ ^ 3 - 330 * x₁ ^ 2 + 366 * x₁ + 640)) = 0 := by
    linear_combination 8 * eqE + (-4 * x₁ * x₂ - x₁ - 3 * x₁ ^ 2) * eqC
  -- Prove `x₁ = 1` by contradiction via exact primitive Bezout certificate!
  have hx1 : x₁ = 1 := by
    by_contra hne
    have hsub_ne : x₁ - 1 ≠ 0 := sub_ne_zero.mpr hne
    have tL1 : (37 * x₁ - 193) * x₂ + (84 * x₁ ^ 2 - 882 * x₁ + 1422) = 0 :=
      (mul_eq_zero.mp hL1).resolve_left hsub_ne
    have tL2 : (33 * x₁ ^ 2 - 193 * x₁) * x₂ +
        (36 * x₁ ^ 3 - 330 * x₁ ^ 2 + 366 * x₁ + 640) = 0 :=
      (mul_eq_zero.mp hL2).resolve_left hsub_ne
    -- Eliminate x₂ from (tL1, tL2) -> primitive quartic Q12(x₁) = 0
    have hQ12 : 7720 - 14218 * x₁ + 8745 * x₁ ^ 2 - 1635 * x₁ ^ 3 + 90 * x₁ ^ 4 = 0 := by
      have h16 : (16 : ℝ) * (7720 - 14218 * x₁ + 8745 * x₁ ^ 2 - 1635 * x₁ ^ 3 + 90 * x₁ ^ 4) = 0 := by
        linear_combination (33 * x₁ ^ 2 - 193 * x₁) * tL1 - (37 * x₁ - 193) * tL2
      linarith
    -- Eliminate x₂ from (eqC, tL1) -> primitive quartic QC1(x₁) = 0
    have hQC1 : -62779 + 98903 * x₁ - 72523 * x₁ ^ 2 + 12717 * x₁ ^ 3 - 654 * x₁ ^ 4 = 0 := by
      have h16 : (16 : ℝ) * (-62779 + 98903 * x₁ - 72523 * x₁ ^ 2 + 12717 * x₁ ^ 3 - 654 * x₁ ^ 4) = 0 := by
        linear_combination
          (37 * x₁ - 193) ^ 2 * eqC +
          (4 * (37 * x₁ - 193) * x₂ - 4 * (84 * x₁ ^ 2 - 882 * x₁ + 1422) -
            (63 - 11 * x₁) * (37 * x₁ - 193)) * tL1
      linarith
    -- Exact primitive Bezout identity: U(x₁) * Q12(x₁) + V(x₁) * QC1(x₁) = 286252663258747975432968 ≠ 0!
    have hbez : (286252663258747975432968 : ℝ) = 0 := by
      linear_combination
        (-206685893482766815727 + 163274311110676315922 * x₁ -
          28656111473505214953 * x₁ ^ 2 + 1458913182723525306 * x₁ ^ 3) * hQ12 +
        (-29976070994213157152 + 19662854868216057330 * x₁ -
          3686862529020188415 * x₁ ^ 2 + 200767869182136510 * x₁ ^ 3) * hQC1
    norm_num at hbez
  -- Substitute `x₁ = 1` into `eqC`: `-4 (x₂ - 5)(x₂ - 8) = 0`!
  rw [hx1] at eqC
  have hfac2 : (x₂ - 5) * (x₂ - 8) = 0 := by linarith
  have hk1_eq : k₁ = 40 := by
    have : 40 / k₁ = 1 := hx1
    field_simp [hk1'] at this; linarith
  rcases mul_eq_zero.mp hfac2 with hx2_5 | hx2_8
  · left
    have hx2 : x₂ = 5 := by linarith
    have hx3_val : x₃ = 8 := by linarith
    have hx4_val : x₄ = 2 := by linarith
    have hk2_eq : k₂ = 8 := by
      have : 40 / k₂ = 5 := hx2; field_simp [hk2'] at this; linarith
    have hk3_eq : k₃ = 5 := by
      have : 40 / k₃ = 8 := hx3_val; field_simp [hk3'] at this; linarith
    have hk4_eq : k₄ = 20 := by
      have : 40 / k₄ = 2 := hx4_val; field_simp [hk4'] at this; linarith
    exact ⟨hk1_eq, hk2_eq, hk3_eq, hk4_eq⟩
  · right
    have hx2 : x₂ = 8 := by linarith
    have hx3_val : x₃ = 2 := by linarith
    have hx4_val : x₄ = 5 := by linarith
    have hk2_eq : k₂ = 5 := by
      have : 40 / k₂ = 8 := hx2; field_simp [hk2'] at this; linarith
    have hk3_eq : k₃ = 20 := by
      have : 40 / k₃ = 2 := hx3_val; field_simp [hk3'] at this; linarith
    have hk4_eq : k₄ = 8 := by
      have : 40 / k₄ = 5 := hx4_val; field_simp [hk4'] at this; linarith
    exact ⟨hk1_eq, hk2_eq, hk3_eq, hk4_eq⟩

/-- **Exact Nominal `N = 4` M2 Fiber Capacity Ratio = 3/2:**
Across the entire positive M2 fiber of `P(λ) = λ⁴ - 106 λ³ + 3380 λ² - 29600 λ + 32000`
with `C₄₄ = 2/5`, the uniform-load capacity ratio is bounded above by `3/2` and attains `3/2`
exactly on the unique pair `(40, 8, 5, 20)` vs. `(40, 5, 20, 8)`. -/
theorem m2_fiber_uniform_capacity_ratio_exact :
    lamC4_unif 40 8 5 20 = 5 / 2 ∧
    lamC4_unif 40 5 20 8 = 5 / 3 ∧
    lamC4_unif 40 8 5 20 / lamC4_unif 40 5 20 8 = 3 / 2 ∧
    (∀ a₁ a₂ a₃ a₄ b₁ b₂ b₃ b₄ : ℝ,
      InNominalM2Fiber4 a₁ a₂ a₃ a₄ → InNominalM2Fiber4 b₁ b₂ b₃ b₄ →
      lamC4_unif a₁ a₂ a₃ a₄ / lamC4_unif b₁ b₂ b₃ b₄ ≤ 3 / 2) := by
  have hA : lamC4_unif 40 8 5 20 = 5 / 2 := by unfold lamC4_unif; norm_num
  have hB : lamC4_unif 40 5 20 8 = 5 / 3 := by unfold lamC4_unif; norm_num
  refine ⟨hA, hB, by rw [hA, hB]; norm_num, ?_⟩
  intro a₁ a₂ a₃ a₄ b₁ b₂ b₃ b₄ ha hb
  rcases m2_resultant_uniqueness_N4 ha with ⟨rfl, rfl, rfl, rfl⟩ | ⟨rfl, rfl, rfl, rfl⟩ <;>
  rcases m2_resultant_uniqueness_N4 hb with ⟨rfl, rfl, rfl, rfl⟩ | ⟨rfl, rfl, rfl, rfl⟩ <;>
  simp only [hA, hB] <;> norm_num

/-! ### Parametric All-`t` Same-Stock `N = 4` Family (Theorem 2e(3), eq. (3.16)) -/

/-- **Theorem 2e(3) Parametric Same-Stock Family (`N = 4`):**
For every `t ∈ (0, 2)`, the pair `kA(t) = (2t/(2-t), t, 1, t/(2-t))` and
`kB(t) = (2t/(2-t), 1, t/(2-t), t)` share exact member stock, all 4 characteristic polynomial
invariants, and static compliances on `{1, 4}`, and for `t ∈ [3/2, 2)` yield exact uniform-load
capacity ratio `3/2`. -/
theorem parametric_same_stock_N4 {t : ℝ} (ht0 : 0 < t) (ht2 : t < 2) :
    let a1 := 2 * t / (2 - t)
    let a4 := t / (2 - t)
    tr4 a1 t 1 a4 = tr4 a1 1 a4 t ∧
    c2_4 a1 t 1 a4 = c2_4 a1 1 a4 t ∧
    c3_4 a1 t 1 a4 = c3_4 a1 1 a4 t ∧
    det4 a1 t 1 a4 = det4 a1 1 a4 t ∧
    (a1⁻¹ + t⁻¹ + (1 : ℝ)⁻¹ + a4⁻¹ = a1⁻¹ + (1 : ℝ)⁻¹ + a4⁻¹ + t⁻¹) ∧
    (3 / 2 ≤ t → lamC4_unif a1 t 1 a4 / lamC4_unif a1 1 a4 t = 3 / 2) := by
  have h2t : 2 - t ≠ 0 := ne_of_gt (by linarith)
  refine ⟨?_, ?_, ?_, ?_, ?_, ?_⟩
  · unfold tr4; field_simp [h2t]; ring
  · unfold c2_4; field_simp [h2t]; ring
  · unfold c3_4; field_simp [h2t]; ring
  · unfold det4; field_simp [h2t]
  · ring
  · intro ht32
    have h2t_pos : 0 < 2 - t := by linarith
    have ha1_div4 : 1 / 2 ≤ 2 * t / (2 - t) / 4 := by
      rw [le_div_iff₀ (by norm_num : (0 : ℝ) < 4), le_div_iff₀ h2t_pos]; linarith
    have ht_div3 : 1 / 2 ≤ t / 3 := by linarith
    have ha4_ge : 1 / 2 ≤ t / (2 - t) := by
      rw [le_div_iff₀ h2t_pos]; linarith
    have hA_val : lamC4_unif (2 * t / (2 - t)) t 1 (t / (2 - t)) = 1 / 2 := by
      unfold lamC4_unif
      have hleft : 1 / 2 ≤ min (2 * t / (2 - t) / 4) (t / 3) := le_min ha1_div4 ht_div3
      have hright : min ((1 : ℝ) / 2) (t / (2 - t)) = 1 / 2 := min_eq_left ha4_ge
      rw [hright, min_eq_right hleft]
    have ha4_div2 : 1 / 3 ≤ t / (2 - t) / 2 := by
      rw [le_div_iff₀ (by norm_num : (0 : ℝ) < 2), le_div_iff₀ h2t_pos]; linarith
    have hB_val : lamC4_unif (2 * t / (2 - t)) 1 (t / (2 - t)) t = 1 / 3 := by
      unfold lamC4_unif
      have hleft : min (2 * t / (2 - t) / 4) ((1 : ℝ) / 3) = 1 / 3 :=
        min_eq_right (by linarith)
      have hright : 1 / 3 ≤ min (t / (2 - t) / 2) t := le_min ha4_div2 (by linarith)
      rw [hleft, min_eq_left hright]
    rw [hA_val, hB_val]; norm_num

end

end SpectralLoadCapacity
