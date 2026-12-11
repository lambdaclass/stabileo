/-
Certified inclined-support rotation bounds (`testing/docs/CERTIFY.md`,
"Inclined supports").

Formalizes both rotation-transfer soundness theorems (`INCL-01`..`INCL-02`):
* `inclined_rotation_frobenius_norm_bound`: `‖R x‖₂² ≤ (1 + ‖Rᵀ R - I‖_F) ‖x‖₂²`
  for any real `n × n` matrix `R` without assuming exact orthogonality;
* `inclined_global_error_bound`: maps a rotated-axis displacement bound
  `‖u*_rot - u_rot_hat‖₂ ≤ b` back to global axes `u*_glob = Tᵀ u*_rot`, giving
  `‖u*_glob - u_glob_hat‖₂ ≤ Lt · b + ‖Tᵀ u_rot_hat - u_glob_hat‖₂`.
-/
import Mathlib

namespace Certify

/-- **INCL-01:** For any real `n × n` matrix `R` (without assuming exact orthogonality),
`‖R x‖₂² ≤ (1 + ‖Rᵀ R - I‖_F) * ‖x‖₂²`, justifying the inclined-support rotation
norm bound in `testing/docs/CERTIFY.md`. -/
theorem inclined_rotation_frobenius_norm_bound
    {n : ℕ} (R : Matrix (Fin n) (Fin n) ℝ) :
    let E : Matrix (Fin n) (Fin n) ℝ := R.transpose * R - (1 : Matrix (Fin n) (Fin n) ℝ)
    let frobE : ℝ := Real.sqrt (∑ i : Fin n, ∑ j : Fin n, (E i j) ^ 2)
    ∀ x : Fin n → ℝ,
      (Matrix.mulVec R x) ⬝ᵥ (Matrix.mulVec R x) ≤ (1 + frobE) * (x ⬝ᵥ x) := by
  intro E frobE x
  have key : (Matrix.mulVec R x) ⬝ᵥ (Matrix.mulVec R x)
      = x ⬝ᵥ x + ∑ i : Fin n, ∑ j : Fin n, E i j * (x i * x j) := by
    have h1 : (Matrix.mulVec R x) ⬝ᵥ (Matrix.mulVec R x) = x ⬝ᵥ (R.transpose * R).mulVec x := by
      rw [← Matrix.mulVec_mulVec, Matrix.dotProduct_mulVec x R.transpose, Matrix.vecMul_transpose]
    have h2 : (R.transpose * R) = E + 1 := by simp [E]
    rw [h1, h2, Matrix.add_mulVec, dotProduct_add, Matrix.one_mulVec, add_comm]
    congr 1
    simp only [dotProduct, Matrix.mulVec, Finset.mul_sum]
    refine Finset.sum_congr rfl fun i _ => Finset.sum_congr rfl fun j _ => ?_
    ring
  set S : ℝ := ∑ i : Fin n, ∑ j : Fin n, E i j * (x i * x j) with hS
  have hxx : 0 ≤ x ⬝ᵥ x := by
    simp only [dotProduct]; exact Finset.sum_nonneg fun i _ => mul_self_nonneg _
  have hS2 : S ^ 2 ≤ (∑ i : Fin n, ∑ j : Fin n, (E i j) ^ 2) * (x ⬝ᵥ x) ^ 2 := by
    have := Finset.sum_mul_sq_le_sq_mul_sq (Finset.univ : Finset (Fin n × Fin n))
      (fun p => E p.1 p.2) (fun p => x p.1 * x p.2)
    simp only [Fintype.sum_prod_type] at this
    have h3 : (∑ i : Fin n, ∑ j : Fin n, (x i * x j) ^ 2) = (x ⬝ᵥ x) ^ 2 := by
      simp only [dotProduct, sq, Finset.sum_mul_sum]
      exact Finset.sum_congr rfl fun i _ => Finset.sum_congr rfl fun j _ => by ring
    rw [h3] at this
    exact this
  have hb : 0 ≤ frobE * (x ⬝ᵥ x) := mul_nonneg (Real.sqrt_nonneg _) hxx
  have habs : |S| ≤ frobE * (x ⬝ᵥ x) := by
    apply abs_le_of_sq_le_sq _ hb
    have hf : frobE ^ 2 = ∑ i : Fin n, ∑ j : Fin n, (E i j) ^ 2 :=
      Real.sq_sqrt (Finset.sum_nonneg fun i _ => Finset.sum_nonneg fun j _ => sq_nonneg _)
    rw [mul_pow, hf]
    exact hS2
  rw [key]
  have := le_abs_self S
  nlinarith

/-- **INCL-02:** Mapping a certified rotated-axis bound `‖u*_rot - ũ_rot‖₂ ≤ b` back
to global axes `u*_glob = Tᵀ u*_rot` satisfies
`‖u*_glob - ũ_glob‖₂ ≤ Lt * b + ‖Tᵀ ũ_rot - ũ_glob‖₂` whenever `‖Tᵀ v‖₂ ≤ Lt ‖v‖₂`. -/
theorem inclined_global_error_bound
    {n : ℕ} (T : Matrix (Fin n) (Fin n) ℝ)
    (u_rot_star u_rot_hat u_glob_hat : Fin n → ℝ)
    {Lt b : ℝ} (hLt : 0 ≤ Lt) (hb : 0 ≤ b)
    (hTnorm : ∀ v : Fin n → ℝ,
      (Matrix.mulVec T.transpose v) ⬝ᵥ (Matrix.mulVec T.transpose v) ≤ Lt ^ 2 * (v ⬝ᵥ v))
    (hrot : Real.sqrt ((u_rot_star - u_rot_hat) ⬝ᵥ (u_rot_star - u_rot_hat)) ≤ b) :
    let u_glob_star : Fin n → ℝ := Matrix.mulVec T.transpose u_rot_star
    Real.sqrt ((u_glob_star - u_glob_hat) ⬝ᵥ (u_glob_star - u_glob_hat)) ≤
      Lt * b +
      Real.sqrt ((Matrix.mulVec T.transpose u_rot_hat - u_glob_hat) ⬝ᵥ
        (Matrix.mulVec T.transpose u_rot_hat - u_glob_hat)) := by
  have _hb := hb
  dsimp only
  let d : Fin n → ℝ := u_rot_star - u_rot_hat
  let x : Fin n → ℝ := Matrix.mulVec T.transpose d
  let y : Fin n → ℝ := Matrix.mulVec T.transpose u_rot_hat - u_glob_hat
  have hdecomp :
      Matrix.mulVec T.transpose u_rot_star - u_glob_hat = x + y := by
    simp only [x, y, d, Matrix.mulVec_sub]
    abel
  have hxx : 0 ≤ x ⬝ᵥ x := by
    simp only [dotProduct]
    exact Finset.sum_nonneg (fun i _ => mul_self_nonneg (x i))
  have hyy : 0 ≤ y ⬝ᵥ y := by
    simp only [dotProduct]
    exact Finset.sum_nonneg (fun i _ => mul_self_nonneg (y i))
  have h_expand :
      (x + y) ⬝ᵥ (x + y) = x ⬝ᵥ x + 2 * (x ⬝ᵥ y) + y ⬝ᵥ y := by
    simp only [dotProduct, Pi.add_apply, add_mul, mul_add, Finset.sum_add_distrib]
    have hcomm : (∑ i : Fin n, y i * x i) = ∑ i : Fin n, x i * y i := by
      exact Finset.sum_congr rfl (fun i _ => by ring)
    rw [hcomm]
    ring
  have htri :
      Real.sqrt ((x + y) ⬝ᵥ (x + y)) ≤
        Real.sqrt (x ⬝ᵥ x) + Real.sqrt (y ⬝ᵥ y) := by
    have hxy : x ⬝ᵥ y ≤
        Real.sqrt (x ⬝ᵥ x) * Real.sqrt (y ⬝ᵥ y) := by
      have hcs : (x ⬝ᵥ y) ^ 2 ≤ (x ⬝ᵥ x) * (y ⬝ᵥ y) := by
        have h := Finset.sum_mul_sq_le_sq_mul_sq (Finset.univ : Finset (Fin n))
          (fun i => x i) (fun i => y i)
        simpa [dotProduct, pow_two] using h
      by_cases hxy_nonneg : 0 ≤ x ⬝ᵥ y
      · have hsqrt : Real.sqrt ((x ⬝ᵥ y) ^ 2) ≤
            Real.sqrt ((x ⬝ᵥ x) * (y ⬝ᵥ y)) := Real.sqrt_le_sqrt hcs
        rw [Real.sqrt_sq hxy_nonneg, Real.sqrt_mul hxx (y ⬝ᵥ y)] at hsqrt
        exact hsqrt
      · have hxy_nonpos : x ⬝ᵥ y ≤ 0 := le_of_lt (lt_of_not_ge hxy_nonneg)
        have hnonneg : 0 ≤ Real.sqrt (x ⬝ᵥ x) * Real.sqrt (y ⬝ᵥ y) :=
          mul_nonneg (Real.sqrt_nonneg _) (Real.sqrt_nonneg _)
        linarith
    have hsq :
        (x + y) ⬝ᵥ (x + y) ≤
          (Real.sqrt (x ⬝ᵥ x) + Real.sqrt (y ⬝ᵥ y)) ^ 2 := by
      rw [h_expand]
      nlinarith [Real.sq_sqrt hxx, Real.sq_sqrt hyy]
    calc
      Real.sqrt ((x + y) ⬝ᵥ (x + y)) ≤
          Real.sqrt ((Real.sqrt (x ⬝ᵥ x) + Real.sqrt (y ⬝ᵥ y)) ^ 2) :=
        Real.sqrt_le_sqrt hsq
      _ = Real.sqrt (x ⬝ᵥ x) + Real.sqrt (y ⬝ᵥ y) := by
        rw [Real.sqrt_sq (by positivity)]
  have hx_bound : Real.sqrt (x ⬝ᵥ x) ≤
      Lt * Real.sqrt (d ⬝ᵥ d) := by
    have hsq : x ⬝ᵥ x ≤ Lt ^ 2 * (d ⬝ᵥ d) := by
      simpa [x] using hTnorm d
    calc
      Real.sqrt (x ⬝ᵥ x) ≤ Real.sqrt (Lt ^ 2 * (d ⬝ᵥ d)) :=
        Real.sqrt_le_sqrt hsq
      _ = Real.sqrt (Lt ^ 2) * Real.sqrt (d ⬝ᵥ d) :=
        Real.sqrt_mul (sq_nonneg Lt) _
      _ = Lt * Real.sqrt (d ⬝ᵥ d) := by rw [Real.sqrt_sq hLt]
  have hd_bound : Real.sqrt (d ⬝ᵥ d) ≤ b := by
    simpa [d] using hrot
  have hx_le : Real.sqrt (x ⬝ᵥ x) ≤ Lt * b := by
    calc
      Real.sqrt (x ⬝ᵥ x) ≤ Lt * Real.sqrt (d ⬝ᵥ d) := hx_bound
      _ ≤ Lt * b := mul_le_mul_of_nonneg_left hd_bound hLt
  calc
    Real.sqrt ((Matrix.mulVec T.transpose u_rot_star - u_glob_hat) ⬝ᵥ
        (Matrix.mulVec T.transpose u_rot_star - u_glob_hat))
        = Real.sqrt ((x + y) ⬝ᵥ (x + y)) := by rw [hdecomp]
    _ ≤ Real.sqrt (x ⬝ᵥ x) + Real.sqrt (y ⬝ᵥ y) := htri
    _ ≤ Lt * b + Real.sqrt (y ⬝ᵥ y) := add_le_add hx_le (le_refl _)
    _ = Lt * b +
        Real.sqrt ((Matrix.mulVec T.transpose u_rot_hat - u_glob_hat) ⬝ᵥ
          (Matrix.mulVec T.transpose u_rot_hat - u_glob_hat)) := by rfl

end Certify
