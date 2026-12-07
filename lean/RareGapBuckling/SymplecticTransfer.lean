import Mathlib.LinearAlgebra.Matrix.Determinant.Basic
import Mathlib.LinearAlgebra.Matrix.Trace
import Mathlib.Data.Matrix.Basic
import Mathlib.Basic.Real.Basic
import Mathlib.Tactic.Ring
import Mathlib.Tactic.FieldSimp
import Mathlib.Tactic.Linarith
import Mathlib.Tactic.Positivity
import Mathlib.Tactic.FinCases

/-!
# 4 × 4 Symplectic Transfer Matrices and 2 × 2 Riccati Gap Maps

Formalizes Lemma 2.1 of *Rare-Gap Buckling in Intermittently Supported Members*:
- Standard 4 × 4 symplectic form `J4`,
- Beam–Winkler Hamiltonian generator `H_mat B k` satisfying `Hᵀ J4 + J4 H = 0`,
- Unsupported-bay transfer matrix `T_gap B g` built from `S_gap g` and `D_gap B g`,
- Exact symplecticity `T_gapᵀ J4 T_gap = J4`, identity `T_gap B 0 = 1`, and exact group
  homomorphism `T_gap B g₁ * T_gap B g₂ = T_gap B (g₁ + g₂)`,
- Strict positive definiteness of the gap compliance increment `D_gap B g` (`xᵀ D_gap x > 0`
  for `x ≠ 0`, `g > 0, B > 0`), exact determinant `det D_gap = g⁴ / (12 B²)`, and exact trace,
- Riccati affine gap compliance map `Psi_gap B g C = S_gapᵀ C S_gap + D_gap`: group composition,
  symmetry preservation, and strict SPD preservation.
-/

namespace RareGapBuckling

noncomputable section

open Matrix

/-- Standard 4 × 4 symplectic form `J₄ = [[0, I₂], [-I₂, 0]]`. -/
def J4 : Matrix (Fin 4) (Fin 4) ℝ :=
  !![0, 0, 1, 0;
     0, 0, 0, 1;
    -1, 0, 0, 0;
     0, -1, 0, 0]

/-- Beam–Winkler Hamiltonian generator `H(B, k)` for `B v'''' + k v = 0` in state coordinates
`z = (v, v', B v''', -B v'')ᵀ` (Lemma 2.1(2)). -/
def H_mat (B k : ℝ) : Matrix (Fin 4) (Fin 4) ℝ :=
  !![0,  1,  0,  0;
     0,  0,  0, -B⁻¹;
    -k,  0,  0,  0;
     0,  0, -1,  0]

/-- Shear–moment shift matrix `S_g = [[1, 0], [-g, 1]]` across an unsupported bay of length `g`. -/
def S_gap (g : ℝ) : Matrix (Fin 2) (Fin 2) ℝ :=
  !![1, 0;
    -g, 1]

/-- Inverse shift matrix `S_g⁻¹ = [[1, 0], [g, 1]]`. -/
def S_gap_inv (g : ℝ) : Matrix (Fin 2) (Fin 2) ℝ :=
  !![1, 0;
     g, 1]

/-- Gap compliance increment matrix `D_g = (1/B) [[g³/3, -g²/2], [-g²/2, g]]` (eq. (2.1)). -/
def D_gap (B g : ℝ) : Matrix (Fin 2) (Fin 2) ℝ :=
  !![g ^ 3 / (3 * B), -g ^ 2 / (2 * B);
    -g ^ 2 / (2 * B),  g / B]

/-- Right-to-left 4 × 4 unsupported-bay transfer matrix
`T_gap(g) = [[S_gᵀ, D_g S_g⁻¹], [0, S_g⁻¹]]` (eq. (2.1)). -/
def T_gap (B g : ℝ) : Matrix (Fin 4) (Fin 4) ℝ :=
  !![1, -g, -g ^ 3 / (6 * B), -g ^ 2 / (2 * B);
     0,  1,  g ^ 2 / (2 * B),  g / B;
     0,  0,  1,                0;
     0,  0,  g,                1]

/-! ### 1. Symplectic Form and Beam–Winkler Hamiltonian Generator -/

theorem J4_transpose : J4ᵀ = -J4 := by
  ext i j; fin_cases i <;> fin_cases j <;> simp [J4]

theorem J4_sq : J4 * J4 = -1 := by
  ext i j
  fin_cases i <;> fin_cases j <;>
    simp [J4, Matrix.mul_apply, Fin.sum_univ_four]

/-- **Lemma 2.1(2) (Infinitesimal Symplecticity of the Beam–Winkler Generator):**
`H(B, k)ᵀ J₄ + J₄ H(B, k) = 0`. -/
theorem H_mat_hamiltonian (B k : ℝ) :
    (H_mat B k)ᵀ * J4 + J4 * H_mat B k = 0 := by
  ext i j
  fin_cases i <;> fin_cases j <;>
    simp [H_mat, J4, Matrix.mul_apply, Fin.sum_univ_four]

/-! ### 2. Block Consistency and Exact Group Structure of `T_gap` -/

theorem S_gap_mul_inv (g : ℝ) : S_gap g * S_gap_inv g = 1 := by
  ext i j
  fin_cases i <;> fin_cases j <;>
    simp [S_gap, S_gap_inv, Matrix.mul_apply, Fin.sum_univ_two]

theorem S_gap_inv_mul (g : ℝ) : S_gap_inv g * S_gap g = 1 := by
  ext i j
  fin_cases i <;> fin_cases j <;>
    simp [S_gap, S_gap_inv, Matrix.mul_apply, Fin.sum_univ_two]

theorem S_gap_det (g : ℝ) : (S_gap g).det = 1 := by
  rw [Matrix.det_fin_two]; simp [S_gap]

/-- Verifies the upper-right 2 × 2 block of `T_gap` equals `D_g * S_g⁻¹` identically. -/
theorem D_gap_mul_S_gap_inv (B g : ℝ) :
    D_gap B g * S_gap_inv g =
      !![-g ^ 3 / (6 * B), -g ^ 2 / (2 * B);
          g ^ 2 / (2 * B),  g / B] := by
  ext i j
  fin_cases i <;> fin_cases j <;>
    simp [D_gap, S_gap_inv, Matrix.mul_apply, Fin.sum_univ_two] <;> ring

/-- **Lemma 2.1(1) (Exact Symplecticity of `T_gap`):**
`T_gap(g)ᵀ J₄ T_gap(g) = J₄` for all `B, g ∈ ℝ`. -/
theorem T_gap_symplectic (B g : ℝ) :
    (T_gap B g)ᵀ * J4 * T_gap B g = J4 := by
  ext i j
  fin_cases i <;> fin_cases j <;>
    simp [T_gap, J4, Matrix.mul_apply, Fin.sum_univ_four] <;> ring

/-- Identity element `T_gap B 0 = I₄`. -/
theorem T_gap_zero (B : ℝ) : T_gap B 0 = 1 := by
  ext i j
  fin_cases i <;> fin_cases j <;>
    simp [T_gap]

/-- **Exact One-Parameter Symplectic Group Homomorphism:**
`T_gap B g₁ * T_gap B g₂ = T_gap B (g₁ + g₂)` for all `B, g₁, g₂ ∈ ℝ`. -/
theorem T_gap_mul (B g₁ g₂ : ℝ) :
    T_gap B g₁ * T_gap B g₂ = T_gap B (g₁ + g₂) := by
  ext i j
  fin_cases i <;> fin_cases j <;>
    simp [T_gap, Matrix.mul_apply, Fin.sum_univ_four] <;> ring

/-- Exact inverse `T_gap B g * T_gap B (-g) = I₄`. -/
theorem T_gap_mul_neg (B g : ℝ) :
    T_gap B g * T_gap B (-g) = 1 := by
  rw [T_gap_mul, add_neg_cancel, T_gap_zero]

/-! ### 3. Symmetry, Determinant, Trace, and Strict Positive Definiteness of `D_gap` -/

theorem D_gap_transpose (B g : ℝ) : (D_gap B g)ᵀ = D_gap B g := by
  ext i j; fin_cases i <;> fin_cases j <;> simp [D_gap]

/-- Exact determinant `det D_g = g⁴ / (12 B²)` (Lemma 2.2 proof). -/
theorem D_gap_det (B g : ℝ) : (D_gap B g).det = g ^ 4 / (12 * B ^ 2) := by
  rw [Matrix.det_fin_two]
  simp [D_gap]
  ring

/-- Exact trace `tr D_g = (g³ / 3 + g) / B`. -/
theorem D_gap_trace (B g : ℝ) : (D_gap B g).trace = (g ^ 3 / 3 + g) / B := by
  simp [Matrix.trace, D_gap, Fin.sum_univ_two]
  ring

/-- Exact sum-of-squares representation of the gap compliance quadratic form:
`xᵀ D_g x = (g / B) * ((g² / 12) x₀² + ((g / 2) x₀ - x₁)²)`. -/
theorem D_gap_quadForm_eq (B g : ℝ) (x : Fin 2 → ℝ) :
    dotProduct x ((D_gap B g).mulVec x) =
      (g / B) * ((g ^ 2 / 12) * x 0 ^ 2 + ((g / 2) * x 0 - x 1) ^ 2) := by
  simp [dotProduct, Matrix.mulVec, D_gap, Fin.sum_univ_two]
  ring

/-- **Strict Positive Definiteness of `D_gap`:**
For `B > 0` and `g > 0`, `xᵀ D_g x > 0` for every nonzero `x ∈ ℝ²`. -/
theorem D_gap_posDef {B g : ℝ} (hB : 0 < B) (hg : 0 < g) {x : Fin 2 → ℝ} (hx : x ≠ 0) :
    0 < dotProduct x ((D_gap B g).mulVec x) := by
  rw [D_gap_quadForm_eq]
  have hgb : 0 < g / B := div_pos hg hB
  refine mul_pos hgb ?_
  by_cases hx0 : x 0 = 0
  · have hx1 : x 1 ≠ 0 := by
      intro h1
      apply hx
      ext i
      fin_cases i
      · exact hx0
      · exact h1
    rw [hx0]
    have hsq : 0 < (-x 1) ^ 2 := sq_pos_of_ne_zero (neg_ne_zero.mpr hx1)
    linarith [hsq]
  · have h1 : 0 < (g ^ 2 / 12) * x 0 ^ 2 := by positivity
    have h2 : 0 ≤ ((g / 2) * x 0 - x 1) ^ 2 := sq_nonneg _
    linarith

/-- Positive semidefiniteness of `D_gap` for `B > 0, g ≥ 0`. -/
theorem D_gap_posSemidef {B g : ℝ} (hB : 0 < B) (hg : 0 ≤ g) (x : Fin 2 → ℝ) :
    0 ≤ dotProduct x ((D_gap B g).mulVec x) := by
  rw [D_gap_quadForm_eq]
  positivity

/-! ### 4. Affine Riccati Gap Compliance Map `Ψ_g` (eq. (2.2)) -/

/-- Affine Riccati compliance update across an unsupported bay of length `g`:
`Ψ_g(C) = S_gᵀ C S_g + D_g` (eq. (2.2)). -/
def Psi_gap (B g : ℝ) (C : Matrix (Fin 2) (Fin 2) ℝ) : Matrix (Fin 2) (Fin 2) ℝ :=
  (S_gap g)ᵀ * C * S_gap g + D_gap B g

/-- Exact composition law `Ψ_{g₁}(Ψ_{g₂}(C)) = Ψ_{g₁ + g₂}(C)`. -/
theorem Psi_gap_comp (B g₁ g₂ : ℝ) (C : Matrix (Fin 2) (Fin 2) ℝ) :
    Psi_gap B g₁ (Psi_gap B g₂ C) = Psi_gap B (g₁ + g₂) C := by
  ext i j
  fin_cases i <;> fin_cases j <;>
    simp [Psi_gap, S_gap, D_gap, Matrix.mul_apply, Fin.sum_univ_two] <;> ring

/-- `Ψ_g` preserves matrix symmetry. -/
theorem Psi_gap_symm (B g : ℝ) {C : Matrix (Fin 2) (Fin 2) ℝ} (hC : Cᵀ = C) :
    (Psi_gap B g C)ᵀ = Psi_gap B g C := by
  unfold Psi_gap
  rw [Matrix.transpose_add, Matrix.transpose_mul, Matrix.transpose_mul,
    Matrix.transpose_transpose, hC, D_gap_transpose, Matrix.mul_assoc]

/-- `Ψ_g` preserves strict positive definiteness for every `B > 0, g ≥ 0`. -/
theorem Psi_gap_posDef {B g : ℝ} (hB : 0 < B) (hg : 0 ≤ g)
    {C : Matrix (Fin 2) (Fin 2) ℝ}
    (hC : ∀ v : Fin 2 → ℝ, v ≠ 0 → 0 < dotProduct v (C.mulVec v))
    {x : Fin 2 → ℝ} (hx : x ≠ 0) :
    0 < dotProduct x ((Psi_gap B g C).mulVec x) := by
  have hsplit : dotProduct x ((Psi_gap B g C).mulVec x) =
      dotProduct ((S_gap g).mulVec x) (C.mulVec ((S_gap g).mulVec x)) +
        dotProduct x ((D_gap B g).mulVec x) := by
    simp [Psi_gap, dotProduct, Matrix.mulVec, Matrix.mul_apply, S_gap, D_gap, Fin.sum_univ_two]
    ring
  rw [hsplit]
  have hSx_ne : (S_gap g).mulVec x ≠ 0 := by
    intro h0
    apply hx
    have hinv := congrArg (fun v => (S_gap_inv g).mulVec v) h0
    rw [Matrix.mulVec_mulVec, S_gap_inv_mul, Matrix.one_mulVec, Matrix.mulVec_zero] at hinv
    exact hinv
  have h1 : 0 < dotProduct ((S_gap g).mulVec x) (C.mulVec ((S_gap g).mulVec x)) :=
    hC _ hSx_ne
  have h2 : 0 ≤ dotProduct x ((D_gap B g).mulVec x) := D_gap_posSemidef hB hg x
  linarith

end

end RareGapBuckling
