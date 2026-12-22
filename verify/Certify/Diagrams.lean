/-
Certified diagram, deflection, and reaction bounds (`engine/src/certify/stations.rs`,
`deflection.rs`, `reactions.rs`, `testing/docs/CERTIFY.md`,
"Diagrams, extremes, deflections and reactions").

Formalizes both post-processing soundness theorems (`DIAG-01`..`DIAG-02`):
* `beam_hermite_basis_and_quadratic_chord_bound`: unit-interval Hermite basis
  bounds `0 ≤ N₁(t), N₃(t) ≤ 1`, partition of unity `N₁ + N₃ = 1`, and exact
  quadratic inter-station chord bound `|q(t) - lerp(t)| ≤ |c₂| (b - a)² / 4`;
* `reaction_and_station_linear_bound`: certified error bound for any linear
  station/reaction functional `R = row · u - f_d` including f64 reporting mismatch.
-/
import Mathlib

namespace Certify

private lemma diag_dot_sub {n : ℕ} (row u v : Fin n → ℝ) :
    row ⬝ᵥ (u - v) = row ⬝ᵥ u - row ⬝ᵥ v := by
  change (∑ i, row i * (u i - v i)) =
    (∑ i, row i * u i) - (∑ i, row i * v i)
  rw [← Finset.sum_sub_distrib]
  apply Finset.sum_congr rfl
  intro i _
  ring

private lemma diag_abs_dot_le {n : ℕ} (row v : Fin n → ℝ) :
    |row ⬝ᵥ v| ≤ Real.sqrt (row ⬝ᵥ row) * Real.sqrt (v ⬝ᵥ v) := by
  have hrow_nonneg : 0 ≤ row ⬝ᵥ row := by
    change 0 ≤ ∑ i, row i * row i
    exact Finset.sum_nonneg (fun i _ => mul_self_nonneg (row i))
  have hv_nonneg : 0 ≤ v ⬝ᵥ v := by
    change 0 ≤ ∑ i, v i * v i
    exact Finset.sum_nonneg (fun i _ => mul_self_nonneg (v i))
  have hcs : (row ⬝ᵥ v) ^ 2 ≤ (row ⬝ᵥ row) * (v ⬝ᵥ v) := by
    change (∑ i, row i * v i) ^ 2 ≤
      (∑ i, row i * row i) * (∑ i, v i * v i)
    simpa [pow_two] using Finset.sum_mul_sq_le_sq_mul_sq Finset.univ row v
  calc
    |row ⬝ᵥ v| = Real.sqrt (|row ⬝ᵥ v| ^ 2) :=
      (Real.sqrt_sq (abs_nonneg _)).symm
    _ = Real.sqrt ((row ⬝ᵥ v) ^ 2) := by rw [sq_abs]
    _ ≤ Real.sqrt ((row ⬝ᵥ row) * (v ⬝ᵥ v)) := Real.sqrt_le_sqrt hcs
    _ = Real.sqrt (row ⬝ᵥ row) * Real.sqrt (v ⬝ᵥ v) :=
      Real.sqrt_mul hrow_nonneg _

/-- **DIAG-01:** Cubic Hermite beam shape functions `N₁(t) = 1 - 3t² + 2t³` and
`N₃(t) = 3t² - 2t³` satisfy endpoint interpolation, partition of unity, and `[0, 1]`
bounds on `[0, 1]`, and any quadratic `q(x) = c₀ + c₁ x + c₂ x²` deviates from its
linear chord on `[a, b]` by at most `|c₂| (b - a)² / 4` (`K h² / 8` with `K = 2|c₂|`). -/
theorem beam_hermite_basis_and_quadratic_chord_bound :
    let N1 (t : ℝ) : ℝ := 1 - 3 * t ^ 2 + 2 * t ^ 3
    let N3 (t : ℝ) : ℝ := 3 * t ^ 2 - 2 * t ^ 3
    (N1 0 = 1 ∧ N1 1 = 0 ∧ N3 0 = 0 ∧ N3 1 = 1 ∧ (∀ t : ℝ, N1 t + N3 t = 1)) ∧
    (∀ t : ℝ, 0 ≤ t → t ≤ 1 → 0 ≤ N1 t ∧ N1 t ≤ 1 ∧ 0 ≤ N3 t ∧ N3 t ≤ 1) ∧
    (∀ c0 c1 c2 a b t : ℝ, a < b → a ≤ t → t ≤ b →
      let q (x : ℝ) : ℝ := c0 + c1 * x + c2 * x ^ 2
      |q t - (((b - t) / (b - a)) * q a + ((t - a) / (b - a)) * q b)| ≤
        |c2| * (b - a) ^ 2 / 4) := by
  dsimp only
  constructor
  · constructor
    · norm_num
    · constructor
      · norm_num
      · constructor
        · norm_num
        · constructor
          · norm_num
          · intro t
            ring
  · constructor
    · intro t ht0 ht1
      have hN1nonneg : 0 ≤ 1 - 3 * t ^ 2 + 2 * t ^ 3 := by
        have hfac : 1 - 3 * t ^ 2 + 2 * t ^ 3 = (1 - t) ^ 2 * (1 + 2 * t) := by
          ring
        rw [hfac]
        exact mul_nonneg (sq_nonneg (1 - t)) (by linarith)
      have hN3nonneg : 0 ≤ 3 * t ^ 2 - 2 * t ^ 3 := by
        have hfac : 3 * t ^ 2 - 2 * t ^ 3 = t ^ 2 * (3 - 2 * t) := by
          ring
        rw [hfac]
        exact mul_nonneg (sq_nonneg t) (by linarith)
      have hsum : (1 - 3 * t ^ 2 + 2 * t ^ 3) + (3 * t ^ 2 - 2 * t ^ 3) = 1 := by
        ring
      constructor
      · exact hN1nonneg
      · constructor
        · nlinarith
        · constructor
          · exact hN3nonneg
          · nlinarith
    · intro c0 c1 c2 a b t hab hat htb
      have hba : b - a ≠ 0 := by linarith
      have hdiff :
          (c0 + c1 * t + c2 * t ^ 2) -
              (((b - t) / (b - a)) * (c0 + c1 * a + c2 * a ^ 2) +
                ((t - a) / (b - a)) * (c0 + c1 * b + c2 * b ^ 2))
            = c2 * (t - a) * (t - b) := by
        field_simp [hba]
        ring
      rw [hdiff]
      have hta : 0 ≤ t - a := by linarith
      have hbt : 0 ≤ b - t := by linarith
      have habs : |c2 * (t - a) * (t - b)| = |c2| * ((t - a) * (b - t)) := by
        calc
          |c2 * (t - a) * (t - b)| = |c2 * (t - a)| * |t - b| := by rw [abs_mul]
          _ = (|c2| * |t - a|) * |t - b| := by rw [abs_mul]
          _ = (|c2| * (t - a)) * (b - t) := by
            rw [abs_of_nonneg hta]
            have htbabs : |t - b| = b - t := by
              rw [show t - b = -(b - t) by ring, abs_neg, abs_of_nonneg hbt]
            rw [htbabs]
          _ = |c2| * ((t - a) * (b - t)) := by ring
      have hxy : (t - a) * (b - t) ≤ (b - a) ^ 2 / 4 := by
        have hsq : 0 ≤ ((t - a) - (b - t)) ^ 2 := sq_nonneg _
        nlinarith
      calc
        |c2 * (t - a) * (t - b)| = |c2| * ((t - a) * (b - t)) := habs
        _ ≤ |c2| * ((b - a) ^ 2 / 4) := by
          exact mul_le_mul_of_nonneg_left hxy (abs_nonneg c2)
        _ = |c2| * (b - a) ^ 2 / 4 := by ring

/-- **DIAG-02:** Linear reaction and diagram-station error bound including f64
evaluation mismatch: if `‖u* - u_hat‖₂ ≤ err_u`, then
`|(row · u* - f_d) - R_rep| ≤ ‖row‖₂ · err_u + |(row · u_hat - f_d) - R_rep|`. -/
theorem reaction_and_station_linear_bound
    {n : ℕ} (row u_star u_hat : Fin n → ℝ) (f_d R_rep : ℝ)
    {err_u : ℝ} (herr : Real.sqrt ((u_star - u_hat) ⬝ᵥ (u_star - u_hat)) ≤ err_u) :
    |(row ⬝ᵥ u_star - f_d) - R_rep| ≤
      Real.sqrt (row ⬝ᵥ row) * err_u + |(row ⬝ᵥ u_hat - f_d) - R_rep| := by
  have hdot : |row ⬝ᵥ (u_star - u_hat)| ≤
      Real.sqrt (row ⬝ᵥ row) * err_u := by
    have h := diag_abs_dot_le row (u_star - u_hat)
    have hR : 0 ≤ Real.sqrt (row ⬝ᵥ row) := Real.sqrt_nonneg _
    exact le_trans h (mul_le_mul_of_nonneg_left herr hR)
  calc
    |(row ⬝ᵥ u_star - f_d) - R_rep|
        = |(row ⬝ᵥ (u_star - u_hat)) +
            ((row ⬝ᵥ u_hat - f_d) - R_rep)| := by
          congr 1
          rw [diag_dot_sub]
          ring
    _ ≤ |row ⬝ᵥ (u_star - u_hat)| +
          |(row ⬝ᵥ u_hat - f_d) - R_rep| := abs_add_le _ _
    _ ≤ Real.sqrt (row ⬝ᵥ row) * err_u +
          |(row ⬝ᵥ u_hat - f_d) - R_rep| :=
        add_le_add_left hdot _

end Certify
