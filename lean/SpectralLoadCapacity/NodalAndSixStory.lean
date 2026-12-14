import SpectralLoadCapacity.FourStoryResultant
import Mathlib.Tactic.Linarith
import Mathlib.Tactic.FieldSimp
import Mathlib.Tactic.Ring
import Mathlib.Tactic.NormNum
import Mathlib.Tactic.FinCases

/-!
# Exact N = 4 Nodal-Discontinuity Counterexample, N = 6 Base M3 Non-Uniqueness Pair,
and Non-Endpoint / Wide-Box Polynomial Identities

Formalizes the exact rational counterexamples and polynomial identities from Sections 3–5 of
*What Can a Complete Vibration Spectrum Certify About Static Load Capacity?*:
1. **Exact N = 4 Nodal-Discontinuity Localization Counterexample (Remark 5.1):**
   For `A = (4, 2, 3, 2)` and `B = (6, 2, 2, 2)` (`M = I₄, S = {2}, p = (10, 0, 0, 1)`):
   - Exact equality of all 4 characteristic polynomial coefficients:
     `det(λ I₄ - K4 A) = det(λ I₄ - K4 B) = λ⁴ - 18 λ³ + 100 λ² - 176 λ + 48`
     (`tr = 18, c₂ = 100, c₃ = 176, det = 48`).
   - Floor 2 is a node at `λ = 6` for `A`: both deleted blocks `K_L^A = [6]` and
     `K_U^A = [[5, -2], [-2, 2]]` vanish at `λ = 6`, with exact nonzero eigenvector
     `vA = ![3, 0, -2, 1]` satisfying `K4 A *ᵥ vA = 6 • vA` and `vA 1 = 0`.
   - No floor-2 node exists for `B`: the lower deleted block `K_L^B = [8]` vanishes uniquely at
     `λ = 8`, where the upper deleted block `K_U^B = [[4, -2], [-2, 2]]` evaluates to `20 ≠ 0`,
     and formally every eigenvector `v` of `K4 B` with `v 1 = 0` must be `v = 0`.
   - Exact spectral Jacobian determinant `det J_spec4(A) = -192`, `det J_spec4(B) = +192`, and
     normalized determinant `|det J_spec4| / (det K)² = 1 / 12` identically for both `A` and `B`.
   - Exact load capacities under `p = (10, 0, 0, 1)` (`V = (11, 1, 1, 1)`):
     `λ_c(A) = 4 / 11`, `λ_c(B) = 6 / 11`, exact ratio `λ_c(B) / λ_c(A) = 3 / 2`.
2. **Exact Rational N = 6 Base M3 Non-Uniqueness Pair (Theorem 2e(4) / Theorem 3a(3)):**
   `kA6 = (4, 3, 2, 1, 1, 4)` vs. `kB6 = (4, 3, 1, 4, 1, 2)` (`M = I₆`):
   - Exact characteristic polynomial equality
     `λ⁶ - 26 λ⁵ + 243 λ⁴ - 986 λ³ + 1690 λ² - 1000 λ + 96` (proved via exact 3-term Jacobi
     recurrence matching `det(λ I₆ - K6)`),
   - Identical static compliances on `{1, 2, 6}`,
   - Identical base M3 mode-shape ratios `φ₂ / φ₁ = (7 - λ) / 3` on `S = {1, 2}` for every eigenpair,
   - Strictly different uniform-load capacities `λ_c(kA6) = 1 / 3 ≠ 1 / 4 = λ_c(kB6)` (ratio `4 / 3`).
3. **Exact N = 4 Non-Endpoint M3 Failure Witnesses (Theorem 3a(4)) and Wide-Box Bivariate
   Polynomial Identity (Theorem 3b(3)).**
-/

namespace SpectralLoadCapacity

noncomputable section

open Matrix

/-! ### 1. Exact N = 4 Nodal-Discontinuity Localization Counterexample (Remark 5.1) -/

/-- Exact spectral invariant Jacobian `∂(tr4, c2_4, c3_4, det4) / ∂(k₁, k₂, k₃, k₄)`. -/
def J_spec4 (k₁ k₂ k₃ k₄ : ℝ) : Matrix (Fin 4) (Fin 4) ℝ :=
  !![1, 2, 2, 2;
     k₂ + 2 * k₃ + 2 * k₄, k₁ + 3 * k₃ + 4 * k₄, 2 * k₁ + 3 * k₂ + 3 * k₄, 2 * k₁ + 4 * k₂ + 3 * k₃;
     k₂ * k₃ + 2 * k₂ * k₄ + 3 * k₃ * k₄, k₁ * k₃ + 2 * k₁ * k₄ + 4 * k₃ * k₄,
       k₁ * k₂ + 3 * k₁ * k₄ + 4 * k₂ * k₄, 2 * k₁ * k₂ + 3 * k₁ * k₃ + 4 * k₂ * k₃;
     k₂ * k₃ * k₄, k₁ * k₃ * k₄, k₁ * k₂ * k₄, k₁ * k₂ * k₃]

/-- Lower deleted block `K_L` (floor 1) upon deleting floor 2 from `K4 k₁ k₂ k₃ k₄`. -/
def KL_del2 (k₁ k₂ : ℝ) : Matrix (Fin 1) (Fin 1) ℝ := !![k₁ + k₂]

/-- Upper deleted block `K_U` (floors 3–4) upon deleting floor 2 from `K4 k₁ k₂ k₃ k₄`. -/
def KU_del2 (k₃ k₄ : ℝ) : Matrix (Fin 2) (Fin 2) ℝ :=
  !![k₃ + k₄, -k₄;
    -k₄,       k₄]

/-- Load capacity under `p = (10, 0, 0, 1)` (cumulative shears `V = (11, 1, 1, 1)`). -/
def lamC4_p10001 (k₁ k₂ k₃ k₄ : ℝ) : ℝ :=
  min (min (k₁ / 11) k₂) (min k₃ k₄)

/-- **Remark 5.1(a): Exact Isospectrality of `A = (4, 2, 3, 2)` and `B = (6, 2, 2, 2)`.**
All 4 characteristic polynomial invariants agree identically:
`tr = 18, c₂ = 100, c₃ = 176, det = 48`. -/
theorem nodal_pair_isospectral (lam : ℝ) :
    (lam • (1 : Matrix (Fin 4) (Fin 4) ℝ) - K4 4 2 3 2).det =
      lam ^ 4 - 18 * lam ^ 3 + 100 * lam ^ 2 - 176 * lam + 48 ∧
    (lam • (1 : Matrix (Fin 4) (Fin 4) ℝ) - K4 6 2 2 2).det =
      lam ^ 4 - 18 * lam ^ 3 + 100 * lam ^ 2 - 176 * lam + 48 := by
  rw [charpoly_K4_eq, charpoly_K4_eq]
  unfold tr4 c2_4 c3_4 det4
  constructor <;> ring

/-- **Remark 5.1(b): Floor 2 is a Node at `λ = 6` for `A = (4, 2, 3, 2)`.**
Both deleted blocks `K_L^A` and `K_U^A` vanish at `λ = 6`, and the explicit nonzero eigenvector
`vA = ![3, 0, -2, 1]` satisfies `K4 4 2 3 2 *ᵥ vA = 6 • vA` with `vA 1 = 0`. -/
theorem nodal_pair_A_has_floor2_node :
    ((6 : ℝ) • (1 : Matrix (Fin 1) (Fin 1) ℝ) - KL_del2 4 2).det = 0 ∧
    ((6 : ℝ) • (1 : Matrix (Fin 2) (Fin 2) ℝ) - KU_del2 3 2).det = 0 ∧
    (K4 4 2 3 2).mulVec (![3, 0, -2, 1] : Fin 4 → ℝ) = (6 : ℝ) • ![3, 0, -2, 1] ∧
    (![3, 0, -2, 1] : Fin 4 → ℝ) 1 = 0 ∧
    (![3, 0, -2, 1] : Fin 4 → ℝ) ≠ 0 := by
  refine ⟨?_, ?_, ?_, ?_, ?_⟩
  · simp [KL_del2]; norm_num
  · rw [Matrix.det_fin_two]; simp [KU_del2]; norm_num
  · ext i; fin_cases i <;> simp [K4, Matrix.mulVec, dotProduct, Fin.sum_univ_four] <;> norm_num
  · simp
  · intro h0
    have h00 := congrFun h0 0
    norm_num at h00

/-- **Remark 5.1(c): `B = (6, 2, 2, 2)` Has NO Floor-2 Node.**
The lower deleted block `K_L^B = [8]` vanishes uniquely at `λ = 8`, where the upper deleted block
evaluates to `det(8 I₂ - K_U^B) = 20 ≠ 0`; consequently EVERY eigenvector `v` of `K4 6 2 2 2`
with `v 1 = 0` is identically zero. -/
theorem nodal_pair_B_no_floor2_node :
    ((8 : ℝ) • (1 : Matrix (Fin 1) (Fin 1) ℝ) - KL_del2 6 2).det = 0 ∧
    ((8 : ℝ) • (1 : Matrix (Fin 2) (Fin 2) ℝ) - KU_del2 2 2).det = 20 ∧
    (∀ (lam : ℝ) (v : Fin 4 → ℝ),
      (K4 6 2 2 2).mulVec v = lam • v → v 1 = 0 → v = 0) := by
  refine ⟨?_, ?_, ?_⟩
  · simp [KL_del2]; norm_num
  · rw [Matrix.det_fin_two]; simp [KU_del2]; norm_num
  · intro lam v heig hv1
    have h0 := congrFun heig 0
    have h1 := congrFun heig 1
    have h2 := congrFun heig 2
    have h3 := congrFun heig 3
    simp only [K4, Matrix.mulVec, dotProduct, Fin.sum_univ_four, Pi.smul_apply, smul_eq_mul,
      Matrix.of_apply, Matrix.cons_val', Matrix.cons_val_zero, Matrix.cons_val_one, hv1,
      mul_zero, add_zero] at h0 h1 h2 h3
    norm_num at h0 h1 h2 h3
    have hv0 : v 0 = 0 := by
      by_contra hv0_ne
      have hlam8 : lam = 8 := (h0.resolve_right hv0_ne).symm
      rw [hlam8] at h2 h3
      have : 20 * v 0 = 0 := by linarith
      exact hv0_ne (by linarith)
    have hv2 : v 2 = 0 := by linarith
    have hv3 : v 3 = 0 := by rw [hv2] at h2; linarith
    ext i
    fin_cases i
    · exact hv0
    · exact hv1
    · exact hv2
    · exact hv3

/-- **Remark 5.1(d): Exact Spectral Jacobian Determinant & Capacity Ratio `3/2`.**
- `det J_spec4(A) = -192`, `det J_spec4(B) = 192` (both isolated regular isospectral points),
- Normalized Jacobian determinant `|det J_spec4| / (det K)² = 1 / 12` for both `A` and `B`,
- Under `p = (10, 0, 0, 1)`, `λ_c(A) = 4 / 11`, `λ_c(B) = 6 / 11`, and `λ_c(B) / λ_c(A) = 3 / 2`. -/
theorem nodal_pair_jacobian_and_capacity :
    (J_spec4 4 2 3 2).det = -192 ∧
    (J_spec4 6 2 2 2).det = 192 ∧
    |(J_spec4 4 2 3 2).det| / (det4 4 2 3 2) ^ 2 = 1 / 12 ∧
    |(J_spec4 6 2 2 2).det| / (det4 6 2 2 2) ^ 2 = 1 / 12 ∧
    lamC4_p10001 4 2 3 2 = 4 / 11 ∧
    lamC4_p10001 6 2 2 2 = 6 / 11 ∧
    lamC4_p10001 6 2 2 2 / lamC4_p10001 4 2 3 2 = 3 / 2 := by
  have hJA : (J_spec4 4 2 3 2).det = -192 := by
    rw [Matrix.det_succ_row_zero]
    simp only [Fin.sum_univ_four, Matrix.det_fin_three, Matrix.submatrix_apply,
      Fin.succAbove, J_spec4,
      Matrix.of_apply, Matrix.cons_val', Matrix.cons_val_zero, Matrix.cons_val_one]
    norm_num [Fin.lt_def]
  have hJB : (J_spec4 6 2 2 2).det = 192 := by
    rw [Matrix.det_succ_row_zero]
    simp only [Fin.sum_univ_four, Matrix.det_fin_three, Matrix.submatrix_apply,
      Fin.succAbove, J_spec4,
      Matrix.of_apply, Matrix.cons_val', Matrix.cons_val_zero, Matrix.cons_val_one]
    norm_num [Fin.lt_def]
  have hcA : lamC4_p10001 4 2 3 2 = 4 / 11 := by unfold lamC4_p10001; norm_num
  have hcB : lamC4_p10001 6 2 2 2 = 6 / 11 := by unfold lamC4_p10001; norm_num
  refine ⟨hJA, hJB, ?_, ?_, hcA, hcB, by rw [hcA, hcB]; norm_num⟩
  · rw [hJA]; unfold det4; norm_num
  · rw [hJB]; unfold det4; norm_num

/-! ### 2. Exact Rational `N = 6` Base M3 Non-Uniqueness Pair (Theorem 2e(4) / Theorem 3a(3)) -/

/-- Fixed-base 6-story unit-mass shear-chain stiffness matrix `K6`. -/
def K6 (k₁ k₂ k₃ k₄ k₅ k₆ : ℝ) : Matrix (Fin 6) (Fin 6) ℝ :=
  !![k₁ + k₂, -k₂,      0,        0,        0,        0;
    -k₂,       k₂ + k₃, -k₃,      0,        0,        0;
     0,       -k₃,       k₃ + k₄, -k₄,      0,        0;
     0,        0,       -k₄,       k₄ + k₅, -k₅,      0;
     0,        0,        0,       -k₅,       k₅ + k₆, -k₆;
     0,        0,        0,        0,       -k₆,       k₆]

/-- Exact 3-term Jacobi characteristic polynomial recurrence for a 6-story shear chain
(Lemma 3.1, eq. (4.2)): `p_i(λ) = (λ - d_i) p_{i-1}(λ) - k_i² p_{i-2}(λ)`. -/
def charpoly6_rec (k₁ k₂ k₃ k₄ k₅ k₆ lam : ℝ) : ℝ :=
  let p0 : ℝ := 1
  let p1 : ℝ := lam - (k₁ + k₂)
  let p2 : ℝ := (lam - (k₂ + k₃)) * p1 - k₂ ^ 2 * p0
  let p3 : ℝ := (lam - (k₃ + k₄)) * p2 - k₃ ^ 2 * p1
  let p4 : ℝ := (lam - (k₄ + k₅)) * p3 - k₄ ^ 2 * p2
  let p5 : ℝ := (lam - (k₅ + k₆)) * p4 - k₅ ^ 2 * p3
  (lam - k₆) * p5 - k₆ ^ 2 * p4

/-- Helper: determinant of a `4 × 4` matrix via Laplace expansion along row 0. -/
private lemma det_fin4_expand (M : Matrix (Fin 4) (Fin 4) ℝ) :
    M.det =
      M 0 0 * (M.submatrix Fin.succ (Fin.succAbove 0)).det -
      M 0 1 * (M.submatrix Fin.succ (Fin.succAbove 1)).det +
      M 0 2 * (M.submatrix Fin.succ (Fin.succAbove 2)).det -
      M 0 3 * (M.submatrix Fin.succ (Fin.succAbove 3)).det := by
  rw [Matrix.det_succ_row_zero, Fin.sum_univ_four]
  simp only [Fin.val_zero, Fin.val_one, Fin.val_two, pow_zero, pow_one, one_mul, neg_one_mul]
  norm_num
  ring

/-- Helper: determinant of a `5 × 5` matrix whose row 0 has at most 2 nonzero entries `(0,0)` and `(0,1)`. -/
private lemma det_fin5_bidiag_row0 (M : Matrix (Fin 5) (Fin 5) ℝ)
    (h2 : M 0 2 = 0) (h3 : M 0 3 = 0) (h4 : M 0 4 = 0) :
    M.det =
      M 0 0 * (M.submatrix Fin.succ (Fin.succAbove 0)).det -
      M 0 1 * (M.submatrix Fin.succ (Fin.succAbove 1)).det := by
  rw [Matrix.det_succ_row_zero, Fin.sum_univ_five]
  rw [h2, h3, h4]
  simp only [Fin.val_zero, Fin.val_one, pow_zero, pow_one, one_mul, neg_one_mul, mul_zero, zero_mul,
    add_zero]
  ring

/-- Helper: determinant of a `6 × 6` matrix whose row 0 has at most 2 nonzero entries `(0,0)` and `(0,1)`. -/
private lemma det_fin6_bidiag_row0 (M : Matrix (Fin 6) (Fin 6) ℝ)
    (h2 : M 0 2 = 0) (h3 : M 0 3 = 0) (h4 : M 0 4 = 0) (h5 : M 0 5 = 0) :
    M.det =
      M 0 0 * (M.submatrix Fin.succ (Fin.succAbove 0)).det -
      M 0 1 * (M.submatrix Fin.succ (Fin.succAbove 1)).det := by
  rw [Matrix.det_succ_row_zero, Fin.sum_univ_six]
  rw [h2, h3, h4, h5]
  simp only [Fin.val_zero, Fin.val_one, pow_zero, pow_one, one_mul, neg_one_mul, mul_zero, zero_mul,
    add_zero]
  ring

/-- Exact `det(λ I₆ - K6)` equals the 3-term Jacobi recurrence `charpoly6_rec` (Lemma 3.1). -/
theorem det_K6_eq_charpoly6_rec (k₁ k₂ k₃ k₄ k₅ k₆ lam : ℝ) :
    (lam • (1 : Matrix (Fin 6) (Fin 6) ℝ) - K6 k₁ k₂ k₃ k₄ k₅ k₆).det =
      charpoly6_rec k₁ k₂ k₃ k₄ k₅ k₆ lam := by
  let A : Matrix (Fin 6) (Fin 6) ℝ := lam • 1 - K6 k₁ k₂ k₃ k₄ k₅ k₆
  change A.det = _
  have hA6 : A.det =
      A 0 0 * (A.submatrix Fin.succ (Fin.succAbove 0)).det -
      A 0 1 * (A.submatrix Fin.succ (Fin.succAbove 1)).det := by
    refine det_fin6_bidiag_row0 A ?_ ?_ ?_ ?_ <;> simp [A, K6]
  rw [hA6]
  let B0 : Matrix (Fin 5) (Fin 5) ℝ := A.submatrix Fin.succ (Fin.succAbove 0)
  let B1 : Matrix (Fin 5) (Fin 5) ℝ := A.submatrix Fin.succ (Fin.succAbove 1)
  have hB0 : B0.det =
      B0 0 0 * (B0.submatrix Fin.succ (Fin.succAbove 0)).det -
      B0 0 1 * (B0.submatrix Fin.succ (Fin.succAbove 1)).det := by
    refine det_fin5_bidiag_row0 B0 ?_ ?_ ?_ <;> simp [B0, A, K6]
  have hB1 : B1.det =
      B1 0 0 * (B1.submatrix Fin.succ (Fin.succAbove 0)).det -
      B1 0 1 * (B1.submatrix Fin.succ (Fin.succAbove 1)).det := by
    refine det_fin5_bidiag_row0 B1 ?_ ?_ ?_ <;> simp [B1, A, K6, Fin.succAbove]
  change A 0 0 * B0.det - A 0 1 * B1.det = _
  rw [hB0, hB1, det_fin4_expand, det_fin4_expand, det_fin4_expand, det_fin4_expand]
  simp only [B0, B1, A, K6, charpoly6_rec, Matrix.det_fin_three, Matrix.submatrix_apply,
    Fin.succAbove, Matrix.sub_apply, Matrix.smul_apply, Matrix.one_apply, smul_eq_mul,
    Matrix.of_apply, Matrix.cons_val', Matrix.cons_val_zero, Matrix.cons_val_one]
  norm_num [Fin.lt_def]
  ring

/-- Uniform-load static limit capacity for `N = 6` (`V = (6, 5, 4, 3, 2, 1)`). -/
def lamC6_unif (k₁ k₂ k₃ k₄ k₅ k₆ : ℝ) : ℝ :=
  min (min (min (k₁ / 6) (k₂ / 5)) (k₃ / 4)) (min (min (k₄ / 3) (k₅ / 2)) k₆)

/-- **Theorem 2e(4) & Theorem 3a(3): Exact Rational `N = 6` Base M3 Non-Uniqueness Witness.**
`kA6 = (4, 3, 2, 1, 1, 4)` and `kB6 = (4, 3, 1, 4, 1, 2)` (`M = I₆`):
1. Share the identical degree-6 characteristic polynomial
   `λ⁶ - 26 λ⁵ + 243 λ⁴ - 986 λ³ + 1690 λ² - 1000 λ + 96`.
2. Share identical static compliances on `{1, 2, 6}` (`c₁ = 1/4, c₂ = 7/12, c₆ = 17/6`).
3. Share identical uncalibrated base M3 mode-shape ratio `φ₁ / φ₀ = (7 - λ) / 3` on `S = {1, 2}`
   for EVERY eigenpair `(λ, φ)` of either chain.
4. Have strictly distinct uniform-load capacities `λ_c(kA6) = 1/3 ≠ 1/4 = λ_c(kB6)` (ratio `4/3`). -/
theorem six_story_base_M3_nonuniqueness :
    (∀ lam : ℝ,
      (lam • (1 : Matrix (Fin 6) (Fin 6) ℝ) - K6 4 3 2 1 1 4).det =
        lam ^ 6 - 26 * lam ^ 5 + 243 * lam ^ 4 - 986 * lam ^ 3 + 1690 * lam ^ 2 - 1000 * lam + 96 ∧
      (lam • (1 : Matrix (Fin 6) (Fin 6) ℝ) - K6 4 3 1 4 1 2).det =
        lam ^ 6 - 26 * lam ^ 5 + 243 * lam ^ 4 - 986 * lam ^ 3 + 1690 * lam ^ 2 - 1000 * lam + 96) ∧
    ((4 : ℝ)⁻¹ + 3⁻¹ + 2⁻¹ + 1⁻¹ + 1⁻¹ + 4⁻¹ = 4⁻¹ + 3⁻¹ + 1⁻¹ + 4⁻¹ + 1⁻¹ + 2⁻¹) ∧
    (∀ (lam : ℝ) (φ : Fin 6 → ℝ),
      (K6 4 3 2 1 1 4).mulVec φ = lam • φ → φ 0 ≠ 0 → φ 1 / φ 0 = (7 - lam) / 3) ∧
    (∀ (lam : ℝ) (φ : Fin 6 → ℝ),
      (K6 4 3 1 4 1 2).mulVec φ = lam • φ → φ 0 ≠ 0 → φ 1 / φ 0 = (7 - lam) / 3) ∧
    lamC6_unif 4 3 2 1 1 4 = 1 / 3 ∧
    lamC6_unif 4 3 1 4 1 2 = 1 / 4 ∧
    lamC6_unif 4 3 2 1 1 4 / lamC6_unif 4 3 1 4 1 2 = 4 / 3 := by
  refine ⟨?_, by norm_num, ?_, ?_, ?_, ?_, ?_⟩
  · intro lam
    rw [det_K6_eq_charpoly6_rec, det_K6_eq_charpoly6_rec]
    unfold charpoly6_rec
    constructor <;> ring
  · intro lam φ heig hφ0
    have h0 := congrFun heig 0
    simp only [K6, Matrix.mulVec, dotProduct, Fin.sum_univ_six, Pi.smul_apply, smul_eq_mul,
      Matrix.of_apply, Matrix.cons_val', Matrix.cons_val_zero, Matrix.cons_val_one] at h0
    norm_num at h0
    field_simp [hφ0]; linarith
  · intro lam φ heig hφ0
    have h0 := congrFun heig 0
    simp only [K6, Matrix.mulVec, dotProduct, Fin.sum_univ_six, Pi.smul_apply, smul_eq_mul,
      Matrix.of_apply, Matrix.cons_val', Matrix.cons_val_zero, Matrix.cons_val_one] at h0
    norm_num at h0
    field_simp [hφ0]; linarith
  · unfold lamC6_unif; norm_num
  · unfold lamC6_unif; norm_num
  · unfold lamC6_unif; norm_num

/-! ### 3. Exact `N = 4` Non-Endpoint M3 Witnesses (Theorem 3a(4)) & Wide-Box Identity (Theorem 3b(3)) -/

/-- Roof-load static limit capacity for `N = 4` (`V = (1, 1, 1, 1)`). -/
def lamC4_roof (k₁ k₂ k₃ k₄ : ℝ) : ℝ := min (min k₁ k₂) (min k₃ k₄)

/-- **Theorem 3a(4): Exact Integer Non-Endpoint M3 Failure Witnesses for `{1, 3}` and `{2, 4}`.**
- `S = {1, 3}`: `(32, 3, 4, 7)` vs. `(28, 6, 2, 8)` share `charpoly` and mode ratio
  `φ₃ / φ₁ = (1/12) λ² - (7/2) λ + 59/3` for every eigenpair, with roof capacity ratio `3/2`.
- `S = {2, 4}`: `(44, 12, 42, 14)` vs. `(16, 33, 28, 21)` share `charpoly` and mode ratio
  `φ₂ / φ₄ = (1/588) λ² - (5/42) λ + 1` for every eigenpair, with roof capacity ratio `4/3`. -/
theorem four_story_non_endpoint_M3_witnesses :
    (∀ lam : ℝ,
      (lam • (1 : Matrix (Fin 4) (Fin 4) ℝ) - K4 32 3 4 7).det =
        (lam • (1 : Matrix (Fin 4) (Fin 4) ℝ) - K4 28 6 2 8).det) ∧
    (∀ (lam : ℝ) (φ : Fin 4 → ℝ),
      (K4 32 3 4 7).mulVec φ = lam • φ → φ 0 ≠ 0 →
      φ 2 / φ 0 = (1 / 12 : ℝ) * lam ^ 2 - (7 / 2 : ℝ) * lam + 59 / 3) ∧
    (∀ (lam : ℝ) (φ : Fin 4 → ℝ),
      (K4 28 6 2 8).mulVec φ = lam • φ → φ 0 ≠ 0 →
      φ 2 / φ 0 = (1 / 12 : ℝ) * lam ^ 2 - (7 / 2 : ℝ) * lam + 59 / 3) ∧
    lamC4_roof 32 3 4 7 / lamC4_roof 28 6 2 8 = 3 / 2 ∧
    (∀ lam : ℝ,
      (lam • (1 : Matrix (Fin 4) (Fin 4) ℝ) - K4 44 12 42 14).det =
        (lam • (1 : Matrix (Fin 4) (Fin 4) ℝ) - K4 16 33 28 21).det) ∧
    (∀ (lam : ℝ) (φ : Fin 4 → ℝ),
      (K4 44 12 42 14).mulVec φ = lam • φ → φ 3 ≠ 0 →
      φ 1 / φ 3 = (1 / 588 : ℝ) * lam ^ 2 - (5 / 42 : ℝ) * lam + 1) ∧
    (∀ (lam : ℝ) (φ : Fin 4 → ℝ),
      (K4 16 33 28 21).mulVec φ = lam • φ → φ 3 ≠ 0 →
      φ 1 / φ 3 = (1 / 588 : ℝ) * lam ^ 2 - (5 / 42 : ℝ) * lam + 1) ∧
    lamC4_roof 16 33 28 21 / lamC4_roof 44 12 42 14 = 4 / 3 := by
  refine ⟨?_, ?_, ?_, by unfold lamC4_roof; norm_num, ?_, ?_, ?_, by unfold lamC4_roof; norm_num⟩
  · intro lam; rw [charpoly_K4_eq, charpoly_K4_eq]; unfold tr4 c2_4 c3_4 det4; ring
  · intro lam φ heig hφ0
    have h0 := congrFun heig 0
    have h1 := congrFun heig 1
    simp only [K4, Matrix.mulVec, dotProduct, Fin.sum_univ_four, Pi.smul_apply, smul_eq_mul,
      Matrix.of_apply, Matrix.cons_val', Matrix.cons_val_zero, Matrix.cons_val_one] at h0 h1
    norm_num at h0 h1
    have h12 : 12 * φ 2 = (lam ^ 2 - 42 * lam + 236) * φ 0 := by
      linear_combination -3 * h1 - (7 - lam) * h0
    field_simp [hφ0]; linarith
  · intro lam φ heig hφ0
    have h0 := congrFun heig 0
    have h1 := congrFun heig 1
    simp only [K4, Matrix.mulVec, dotProduct, Fin.sum_univ_four, Pi.smul_apply, smul_eq_mul,
      Matrix.of_apply, Matrix.cons_val', Matrix.cons_val_zero, Matrix.cons_val_one] at h0 h1
    norm_num at h0 h1
    have h12 : 12 * φ 2 = (lam ^ 2 - 42 * lam + 236) * φ 0 := by
      linear_combination -6 * h1 - (8 - lam) * h0
    field_simp [hφ0]; linarith
  · intro lam; rw [charpoly_K4_eq, charpoly_K4_eq]; unfold tr4 c2_4 c3_4 det4; ring
  · intro lam φ heig hφ3
    have h2 := congrFun heig 2
    have h3 := congrFun heig 3
    simp only [K4, Matrix.mulVec, dotProduct, Fin.sum_univ_four, Pi.smul_apply, smul_eq_mul,
      Matrix.of_apply, Matrix.cons_val', Matrix.cons_val_zero, Matrix.cons_val_one] at h2 h3
    norm_num at h2 h3
    have h588 : 588 * φ 1 = (lam ^ 2 - 70 * lam + 588) * φ 3 := by
      linear_combination -14 * h2 - (56 - lam) * h3
    field_simp [hφ3]; linarith
  · intro lam φ heig hφ3
    have h2 := congrFun heig 2
    have h3 := congrFun heig 3
    simp only [K4, Matrix.mulVec, dotProduct, Fin.sum_univ_four, Pi.smul_apply, smul_eq_mul,
      Matrix.of_apply, Matrix.cons_val', Matrix.cons_val_zero, Matrix.cons_val_one] at h2 h3
    norm_num at h2 h3
    have h588 : 588 * φ 1 = (lam ^ 2 - 70 * lam + 588) * φ 3 := by
      linear_combination -21 * h2 - (49 - lam) * h3
    field_simp [hφ3]; linarith

/-- **Theorem 3b(3) Exact Bivariate Wide-Box Characteristic Polynomial (`N = 4, r = 2`):**
`det(λ I₄ - K4 100 100 x y) = λ²(λ² - 300 λ + 10000) - λ(2 λ² - 500 λ + 10000) x
  - λ(2 λ² - 600 λ + 20000) y + (3 λ² - 700 λ + 10000) x y`. -/
theorem wide_box_N4_bivariate_charpoly (x y lam : ℝ) :
    (lam • (1 : Matrix (Fin 4) (Fin 4) ℝ) - K4 100 100 x y).det =
      lam ^ 2 * (lam ^ 2 - 300 * lam + 10000) -
      lam * (2 * lam ^ 2 - 500 * lam + 10000) * x -
      lam * (2 * lam ^ 2 - 600 * lam + 20000) * y +
      (3 * lam ^ 2 - 700 * lam + 10000) * x * y := by
  rw [charpoly_K4_eq]
  unfold tr4 c2_4 c3_4 det4
  ring

end

end SpectralLoadCapacity
