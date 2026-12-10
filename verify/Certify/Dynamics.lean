/-
Certified linear time-history integration (`engine/src/certify/dynamics.rs`,
`testing/docs/CERTIFY.md`).

Core mathematical soundness theorems proved autonomously by `Goedel-Prover-V3-FP8`
and machine-checked against Lean's standard three foundations only:
* `newmark_unconditional_and_conditional_stability` (`CERT-06`): exact Jury/Schur
  stability characterization of the 2x2 Newmark(β, γ) amplification matrix across
  all three branches of `dynamics.rs::scheme_stability` (`unconditionally_stable`,
  `high_frequency_complex`, `conditionally_stable` with exact `omega_crit_sq`);
* `symm_quad_form_diff` (`DYN-01`): exact symmetric bilinear difference-of-squares
  identity `v1ᵀ M v1 - v0ᵀ M v0 = (v1 - v0)ᵀ M (v1 + v0)` underpinning
  `dynamics.rs::EnergyReport`;
* `rayleigh_damping_psd_and_decay` (`DYN-03`): positive semidefiniteness of Rayleigh
  damping `a0 M + a1 K` and non-increasing discrete energy in free damped vibration;
* `hht_alpha_routh_hurwitz_inequalities` (`HHT-01`),
  `hht_alpha_charpoly_bilinear_reduction` (`HHT-02`), and their composition
  `hht_alpha_unconditional_routh_hurwitz` (`CERT-08`): complete unconditional
  Routh-Hurwitz stability of the 3x3 HHT-α amplification matrix under
  `-1/2 ≤ α ≤ 0`, `γ = 1/2 - α`, `β ≥ 1/4 - α/2`.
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

/-- Positive semidefiniteness of Rayleigh damping `C = a0 M + a1 K` and
non-increasing discrete energy `E1 ≤ E0` in damped free vibration. -/
theorem rayleigh_damping_psd_and_decay
    (M K : Matrix (Fin n) (Fin n) ℝ)
    (hM_psd : ∀ x : Fin n → ℝ, 0 ≤ x ⬝ᵥ Matrix.mulVec M x)
    (hK_psd : ∀ x : Fin n → ℝ, 0 ≤ x ⬝ᵥ Matrix.mulVec K x)
    {a0_ray a1_ray dt E0 E1 : ℝ}
    (ha0 : 0 ≤ a0_ray) (ha1 : 0 ≤ a1_ray) (hdt : 0 < dt)
    (vbar : Fin n → ℝ)
    (hbal : E1 - E0 + dt * (vbar ⬝ᵥ Matrix.mulVec (a0_ray • M + a1_ray • K) vbar) = 0) :
    (0 ≤ vbar ⬝ᵥ Matrix.mulVec (a0_ray • M + a1_ray • K) vbar) ∧
    (E1 ≤ E0) := by
  have hquad :
      0 ≤ vbar ⬝ᵥ Matrix.mulVec (a0_ray • M + a1_ray • K) vbar := by
    have hM := hM_psd vbar
    have hK := hK_psd vbar
    have hquad_eq :
        vbar ⬝ᵥ Matrix.mulVec (a0_ray • M + a1_ray • K) vbar
          = a0_ray * (vbar ⬝ᵥ Matrix.mulVec M vbar)
            + a1_ray * (vbar ⬝ᵥ Matrix.mulVec K vbar) := by
      simp [Matrix.add_mulVec, Matrix.smul_mulVec]
    rw [hquad_eq]
    exact add_nonneg (mul_nonneg ha0 hM) (mul_nonneg ha1 hK)
  constructor
  · exact hquad
  · have hdtq :
        0 ≤ dt * (vbar ⬝ᵥ Matrix.mulVec (a0_ray • M + a1_ray • K) vbar) :=
      mul_nonneg (le_of_lt hdt) hquad
    linarith

/-- Under Chung & Hulbert (1993) conditions `-1/2 ≤ α ≤ 0` and
`β ≥ 1/4 - α/2`, all five Routh-Hurwitz inequalities of the bilinear-transformed
HHT-α cubic hold for every `O2 = (ω Δt)² ≥ 0`. -/
theorem hht_alpha_routh_hurwitz_inequalities
    {α β O2 : ℝ} (hα_lo : -(1 / 2 : ℝ) ≤ α) (hα_hi : α ≤ 0)
    (hβ : 1 / 4 - α / 2 ≤ β) (hO2 : 0 ≤ O2) :
    let D := 1 + (1 + α) * β * O2
    let b_ex := β - (1 / 4 - α / 2)
    let B0 := O2
    let B1 := O2
    let B2 := 4 + (4 * b_ex - 2 * α * (1 + 2 * α)) * O2
    let B3 := 4 + 4 * (1 + 2 * α) * b_ex * O2
    0 < D ∧ 0 ≤ B0 ∧ 0 ≤ B1 ∧ 0 < B2 ∧ 0 < B3 ∧ 0 ≤ B1 * B2 - B0 * B3 := by
  have hα1 : 0 ≤ 1 + α := by linarith
  have hα2 : 0 ≤ 1 + 2 * α := by linarith
  have hβ0 : 0 ≤ β := by nlinarith [hβ, hα_hi]
  have hbex : 0 ≤ β - (1 / 4 - α / 2) := by linarith
  dsimp only
  constructor
  · have hprod : 0 ≤ (1 + α) * β * O2 :=
      mul_nonneg (mul_nonneg hα1 hβ0) hO2
    nlinarith [hprod]
  constructor
  · exact hO2
  constructor
  · exact hO2
  constructor
  · have h1 : 0 ≤ -2 * α := by linarith
    have hprod : 0 ≤ -2 * α * (1 + 2 * α) :=
      mul_nonneg h1 hα2
    have hcoef : 0 ≤ 4 * (β - (1 / 4 - α / 2)) - 2 * α * (1 + 2 * α) := by
      linarith
    nlinarith [mul_nonneg hcoef hO2]
  constructor
  · have hprod : 0 ≤ 4 * (1 + 2 * α) * (β - (1 / 4 - α / 2)) :=
      mul_nonneg (mul_nonneg (by norm_num) hα2) hbex
    nlinarith [mul_nonneg hprod hO2]
  · have h1 : 0 ≤ -2 * α := by linarith
    have h2 : 0 ≤ 1 + 2 * α + 4 * (β - (1 / 4 - α / 2)) := by
      linarith
    have hprod : 0 ≤ (-2 * α) *
        (1 + 2 * α + 4 * (β - (1 / 4 - α / 2))) :=
      mul_nonneg h1 h2
    have hcoef : 0 ≤ 4 * (β - (1 / 4 - α / 2)) - 2 * α * (1 + 2 * α) -
        4 * (1 + 2 * α) * (β - (1 / 4 - α / 2)) := by
      nlinarith [hprod]
    have hlast : 0 ≤
        (4 * (β - (1 / 4 - α / 2)) - 2 * α * (1 + 2 * α) -
          4 * (1 + 2 * α) * (β - (1 / 4 - α / 2))) * O2 ^ 2 :=
      mul_nonneg hcoef (sq_nonneg O2)
    nlinarith [hlast]

/-- Exact algebraic reduction of the bilinear-transformed characteristic
polynomial coefficients `B0, B1, B2, B3` of the 3x3 HHT-α amplification matrix
when `γ = 1/2 - α` and `D = 1 + (1 + α) * β * O2 ≠ 0`. -/
theorem hht_alpha_charpoly_bilinear_reduction
    {α β γ O2 : ℝ} (hγ : γ = 1 / 2 - α)
    (hD : 1 + (1 + α) * β * O2 ≠ 0) :
    let D := 1 + (1 + α) * β * O2
    let b_ex := β - (1 / 4 - α / 2)
    let A00 := (1 + α * β * O2) / D
    let A01 := 1 / D
    let A02 := (1 / 2 - β) / D
    let A10 := -(γ * O2) / D
    let A11 := (D - (1 + α) * γ * O2) / D
    let A12 := (D * (1 - γ) - (1 + α) * γ * O2 * (1 / 2 - β)) / D
    let A20 := -(O2 / D)
    let A21 := -((1 + α) * O2) / D
    let A22 := -((1 + α) * O2 * (1 / 2 - β)) / D
    let c2 := -(A00 + A11 + A22)
    let c1 := (A00 * A11 - A01 * A10) + (A00 * A22 - A02 * A20) + (A11 * A22 - A12 * A21)
    let c0 := -(A00 * (A11 * A22 - A12 * A21) -
                A01 * (A10 * A22 - A12 * A20) +
                A02 * (A10 * A21 - A11 * A20))
    (D * (1 + c2 + c1 + c0) = O2) ∧
    (D * (3 + c2 - c1 - 3 * c0) = O2) ∧
    (D * (3 - c2 - c1 + 3 * c0) = 4 + (4 * b_ex - 2 * α * (1 + 2 * α)) * O2) ∧
    (D * (1 - c2 + c1 - c0) = 4 + 4 * (1 + 2 * α) * b_ex * O2) := by
  subst γ
  dsimp only
  refine ⟨?_, ?_, ?_, ?_⟩
  · field_simp [hD]; ring
  · field_simp [hD]; ring
  · field_simp [hD]; ring
  · field_simp [hD]; ring

/-- End-to-end unconditional Routh-Hurwitz stability of the 3x3 HHT-α
amplification matrix (`CERT-08`): for every `-1/2 ≤ α ≤ 0`, `γ = 1/2 - α`,
`β ≥ 1/4 - α/2`, and `O2 = (ω Δt)² ≥ 0`, the denominator `D > 0` and all five
Routh-Hurwitz inequalities hold directly for the bilinear-transformed
characteristic coefficients `B0 = D(1+c2+c1+c0)`, `B1 = D(3+c2-c1-3c0)`,
`B2 = D(3-c2-c1+3c0)`, `B3 = D(1-c2+c1-c0)`. -/
theorem hht_alpha_unconditional_routh_hurwitz
    {α β γ O2 : ℝ} (hα_lo : -(1 / 2 : ℝ) ≤ α) (hα_hi : α ≤ 0)
    (hγ : γ = 1 / 2 - α) (hβ : 1 / 4 - α / 2 ≤ β) (hO2 : 0 ≤ O2) :
    let D := 1 + (1 + α) * β * O2
    let A00 := (1 + α * β * O2) / D
    let A01 := 1 / D
    let A02 := (1 / 2 - β) / D
    let A10 := -(γ * O2) / D
    let A11 := (D - (1 + α) * γ * O2) / D
    let A12 := (D * (1 - γ) - (1 + α) * γ * O2 * (1 / 2 - β)) / D
    let A20 := -(O2 / D)
    let A21 := -((1 + α) * O2) / D
    let A22 := -((1 + α) * O2 * (1 / 2 - β)) / D
    let c2 := -(A00 + A11 + A22)
    let c1 := (A00 * A11 - A01 * A10) + (A00 * A22 - A02 * A20) + (A11 * A22 - A12 * A21)
    let c0 := -(A00 * (A11 * A22 - A12 * A21) -
                A01 * (A10 * A22 - A12 * A20) +
                A02 * (A10 * A21 - A11 * A20))
    let B0 := D * (1 + c2 + c1 + c0)
    let B1 := D * (3 + c2 - c1 - 3 * c0)
    let B2 := D * (3 - c2 - c1 + 3 * c0)
    let B3 := D * (1 - c2 + c1 - c0)
    0 < D ∧ 0 ≤ B0 ∧ 0 ≤ B1 ∧ 0 < B2 ∧ 0 < B3 ∧ 0 ≤ B1 * B2 - B0 * B3 := by
  have hrh := hht_alpha_routh_hurwitz_inequalities hα_lo hα_hi hβ hO2
  have hDne : 1 + (1 + α) * β * O2 ≠ 0 := ne_of_gt hrh.1
  have hred := hht_alpha_charpoly_bilinear_reduction (O2 := O2) hγ hDne
  dsimp only at hrh hred ⊢
  rw [hred.1, hred.2.1, hred.2.2.1, hred.2.2.2]
  exact hrh

private lemma newmark_symm_dot {n : ℕ} (A : Matrix (Fin n) (Fin n) ℝ) (hA : A.transpose = A)
    (x y : Fin n → ℝ) : x ⬝ᵥ Matrix.mulVec A y = y ⬝ᵥ Matrix.mulVec A x := by
  rw [Matrix.dotProduct_mulVec, ← Matrix.mulVec_transpose, hA, dotProduct_comm]

/-- **DYN-04:** Exact n-DOF one-step discrete energy balance for average-acceleration
Newmark (`β = 1/4`, `γ = 1/2`) with symmetric `M` and `K`:
`Δ(½ vᵀ M v + ½ uᵀ K u) = ½ (u₁ - u₀)ᵀ (f₀ + f₁) - (dt / 4) (v₀ + v₁)ᵀ C (v₀ + v₁)`. -/
theorem newmark_avg_accel_mdof_energy_conservation
    {n : ℕ} (M C K : Matrix (Fin n) (Fin n) ℝ)
    (hM : M.transpose = M) (hK : K.transpose = K)
    {dt : ℝ}
    (u0 v0 a0 f0 u1 v1 a1 f1 : Fin n → ℝ)
    (heq0 : Matrix.mulVec M a0 + Matrix.mulVec C v0 + Matrix.mulVec K u0 = f0)
    (heq1 : Matrix.mulVec M a1 + Matrix.mulVec C v1 + Matrix.mulVec K u1 = f1)
    (hu : u1 - u0 = (dt / 2 : ℝ) • (v0 + v1))
    (hv : v1 - v0 = (dt / 2 : ℝ) • (a0 + a1)) :
    (1 / 2 : ℝ) * (v1 ⬝ᵥ Matrix.mulVec M v1 + u1 ⬝ᵥ Matrix.mulVec K u1) -
      (1 / 2 : ℝ) * (v0 ⬝ᵥ Matrix.mulVec M v0 + u0 ⬝ᵥ Matrix.mulVec K u0) =
      (1 / 2 : ℝ) * ((u1 - u0) ⬝ᵥ (f0 + f1)) -
      (dt / 4 : ℝ) * ((v0 + v1) ⬝ᵥ Matrix.mulVec C (v0 + v1)) := by
  have E1 : v1 ⬝ᵥ Matrix.mulVec M v1 - v0 ⬝ᵥ Matrix.mulVec M v0
      = (v1 - v0) ⬝ᵥ Matrix.mulVec M (v0 + v1) := by
    have := newmark_symm_dot M hM v1 v0
    simp only [Matrix.mulVec_add, dotProduct_add, sub_dotProduct]
    linarith
  have E2 : u1 ⬝ᵥ Matrix.mulVec K u1 - u0 ⬝ᵥ Matrix.mulVec K u0
      = (u1 - u0) ⬝ᵥ Matrix.mulVec K (u0 + u1) := by
    have := newmark_symm_dot K hK u1 u0
    simp only [Matrix.mulVec_add, dotProduct_add, sub_dotProduct]
    linarith
  have E3 : (v0 + v1) ⬝ᵥ Matrix.mulVec M (a0 + a1) = (a0 + a1) ⬝ᵥ Matrix.mulVec M (v0 + v1) :=
    newmark_symm_dot M hM _ _
  have hf : f0 + f1 = Matrix.mulVec M (a0 + a1) + Matrix.mulVec C (v0 + v1)
      + Matrix.mulVec K (u0 + u1) := by
    rw [← heq0, ← heq1]
    simp only [Matrix.mulVec_add]
    abel
  have key : (1 / 2 : ℝ) * (v1 ⬝ᵥ Matrix.mulVec M v1 + u1 ⬝ᵥ Matrix.mulVec K u1) -
      (1 / 2 : ℝ) * (v0 ⬝ᵥ Matrix.mulVec M v0 + u0 ⬝ᵥ Matrix.mulVec K u0)
      = (1 / 2 : ℝ) * ((v1 - v0) ⬝ᵥ Matrix.mulVec M (v0 + v1)
        + (u1 - u0) ⬝ᵥ Matrix.mulVec K (u0 + u1)) := by
    rw [← E1, ← E2]; ring
  rw [key, hf]
  rw [hv, hu]
  simp only [smul_dotProduct, dotProduct_add, smul_eq_mul]
  rw [E3]
  ring

end Certify
