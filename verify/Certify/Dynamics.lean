/-
Certified linear time-history integration (`engine/src/certify/dynamics.rs`,
`testing/docs/CERTIFY.md`).

Core mathematical soundness theorems proved autonomously by `Goedel-Prover-V3-FP8`
and machine-checked against Lean's standard axioms only:
* `newmark_unconditional_and_conditional_stability` (`CERT-06`): exact Jury/Schur
  stability characterization of the 2x2 Newmark(β, γ) amplification matrix across
  all three branches of `dynamics.rs::scheme_stability` (`unconditionally_stable`,
  `high_frequency_complex`, `conditionally_stable` with exact `omega_crit_sq`);
* `symm_quad_form_diff` (`DYN-01`): exact symmetric bilinear difference-of-squares
  identity `v1ᵀ M v1 - v0ᵀ M v0 = (v1 - v0)ᵀ M (v1 + v0)` underpinning
  `dynamics.rs::EnergyReport`.
-/
import Mathlib

open Matrix Finset

namespace Certify

variable {n : ℕ}

/-- Exact Jury/Schur stability characterization of the Newmark(β, γ)
amplification matrix for all `Ω² = (ω Δt)² ≥ 0`, justifying `scheme_stability`
in `engine/src/certify/dynamics.rs`. -/
theorem newmark_unconditional_and_conditional_stability
    {β γ O2 : ℝ} (hβ : 0 ≤ β) (hO2 : 0 ≤ O2) :
    let D := 1 + β * O2
    let A00 := (1 - (1 / 2 - β) * O2) / D
    let A01 := 1 / D
    let A10 := -(1 - γ) * O2 - γ * O2 * A00
    let A11 := 1 - γ * O2 * A01
    let tr := A00 + A11
    let det := A00 * A11 - A01 * A10
    (1 / 2 ≤ γ → γ ≤ 2 * β →
      det ≤ 1 ∧ 0 ≤ 1 - tr + det ∧ 0 ≤ 1 + tr + det) ∧
    (1 / 2 ≤ γ → (2 * γ + 1) ^ 2 ≤ 16 * β →
      tr ^ 2 ≤ 4 * det) ∧
    (1 / 2 ≤ γ → 2 * β < γ → O2 ≤ 1 / (γ / 2 - β) →
      det ≤ 1 ∧ 0 ≤ 1 - tr + det ∧ 0 ≤ 1 + tr + det) := by
  dsimp only
  set D : ℝ := 1 + β * O2 with hD
  set A00 : ℝ := (1 - (1 / 2 - β) * O2) / D with hA00
  set A01 : ℝ := 1 / D with hA01
  set A10 : ℝ := -(1 - γ) * O2 - γ * O2 * A00 with hA10
  set A11 : ℝ := 1 - γ * O2 * A01 with hA11
  set tr : ℝ := A00 + A11 with htr
  set det : ℝ := A00 * A11 - A01 * A10 with hdet
  have hDpos : 0 < D := by rw [hD]; nlinarith [mul_nonneg hβ hO2]
  have hDne : D ≠ 0 := ne_of_gt hDpos
  have hA00' : A00 = (1 + (β - 1 / 2) * O2) / D := by rw [hA00]; ring
  have hA11' : A11 = (1 + (β - γ) * O2) / D := by rw [hA11, hA01]; field_simp [hDne]; ring
  have htr' : tr = (2 + (2 * β - 1 / 2 - γ) * O2) / D := by
    rw [htr, hA00', hA11']; field_simp [hDne]; ring
  have hdet' : det = (1 + (β + 1 / 2 - γ) * O2) / D := by
    rw [hdet, hA10, hA00', hA11', hA01]; field_simp [hDne]; ring
  have hminus : 1 - tr + det = O2 / D := by rw [htr', hdet']; field_simp [hDne]; ring
  have hplus : 1 + tr + det = (4 + 2 * (2 * β - γ) * O2) / D := by
    rw [htr', hdet']; field_simp [hDne]; ring
  constructor
  · intro hγ hβγ
    refine ⟨?_, ?_, ?_⟩
    · rw [hdet', div_le_one hDpos, hD]; nlinarith
    · rw [hminus]; exact div_nonneg hO2 hDpos.le
    · rw [hplus]
      exact div_nonneg (by nlinarith [mul_nonneg (show 0 ≤ 2 * β - γ by nlinarith) hO2]) hDpos.le
  · constructor
    · intro hγ hfreq
      have hq : (γ + 1 / 2) ^ 2 - 4 * β ≤ 0 := by nlinarith
      have hnum : (2 + (2 * β - 1 / 2 - γ) * O2) ^ 2 ≤
          4 * (1 + (β + 1 / 2 - γ) * O2) * D := by
        rw [hD]; nlinarith [mul_nonneg (sq_nonneg O2) (neg_nonneg.mpr hq)]
      rw [htr', hdet', div_pow, div_le_iff₀ (sq_pos_of_pos hDpos)]
      have hR : 4 * ((1 + (β + 1 / 2 - γ) * O2) / D) * D ^ 2 =
          4 * (1 + (β + 1 / 2 - γ) * O2) * D := by field_simp [hDne]
      rw [hR]; exact hnum
    · intro hγ hlt hO2bound
      have hdenpos : 0 < γ / 2 - β := by nlinarith
      have hx : (γ / 2 - β) * O2 ≤ 1 := by
        rw [mul_comm]; exact (le_div_iff₀ hdenpos).mp hO2bound
      refine ⟨?_, ?_, ?_⟩
      · rw [hdet', div_le_one hDpos, hD]; nlinarith
      · rw [hminus]; exact div_nonneg hO2 hDpos.le
      · rw [hplus]; exact div_nonneg (by nlinarith [hx]) hDpos.le

/-- For any real symmetric matrix `M` (`M.transpose = M`), the bilinear form
is symmetric and satisfies the exact difference-of-squares identity
`v1ᵀ M v1 - v0ᵀ M v0 = (v1 - v0)ᵀ M (v1 + v0)`. -/
theorem symm_quad_form_diff
    (M : Matrix (Fin n) (Fin n) ℝ) (hM : M.transpose = M) :
    (∀ x y : Fin n → ℝ, x ⬝ᵥ Matrix.mulVec M y = y ⬝ᵥ Matrix.mulVec M x) ∧
    (∀ v0 v1 : Fin n → ℝ,
      v1 ⬝ᵥ Matrix.mulVec M v1 - v0 ⬝ᵥ Matrix.mulVec M v0 =
        (v1 - v0) ⬝ᵥ Matrix.mulVec M (v1 + v0)) := by
  have hsymm_all : ∀ x y : Fin n → ℝ,
      x ⬝ᵥ Matrix.mulVec M y = y ⬝ᵥ Matrix.mulVec M x := by
    intro x y
    change (∑ i, x i * (∑ j, M i j * y j)) = ∑ i, y i * (∑ j, M i j * x j)
    simp only [Finset.mul_sum]
    conv_lhs => rw [Finset.sum_comm]
    refine Finset.sum_congr rfl fun j _ => Finset.sum_congr rfl fun i _ => ?_
    have hij : M j i = M i j := by
      calc
        M j i = M.transpose j i := by rw [hM]
        _ = M i j := by simp
    rw [hij]; ring
  have mulVec_add' : ∀ x y : Fin n → ℝ,
      Matrix.mulVec M (x + y) = Matrix.mulVec M x + Matrix.mulVec M y :=
    fun x y => Matrix.mulVec_add M x y
  have dot_add_right' : ∀ x y z : Fin n → ℝ, x ⬝ᵥ (y + z) = x ⬝ᵥ y + x ⬝ᵥ z := by
    intro x y z
    change (∑ i, x i * (y i + z i)) = (∑ i, x i * y i) + ∑ i, x i * z i
    rw [← Finset.sum_add_distrib]
    refine Finset.sum_congr rfl fun i _ => by ring
  have dot_sub_left' : ∀ x y z : Fin n → ℝ, (x - y) ⬝ᵥ z = x ⬝ᵥ z - y ⬝ᵥ z := by
    intro x y z
    change (∑ i, (x i - y i) * z i) = (∑ i, x i * z i) - ∑ i, y i * z i
    rw [← Finset.sum_sub_distrib]
    refine Finset.sum_congr rfl fun i _ => by ring
  constructor
  · exact hsymm_all
  · intro v0 v1
    have hsymm := hsymm_all v0 v1
    rw [mulVec_add', dot_add_right', dot_sub_left', dot_sub_left', hsymm]
    ring

end Certify
