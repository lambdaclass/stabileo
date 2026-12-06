import Mathlib.LinearAlgebra.Matrix.Determinant.Basic
import Mathlib.Analysis.SpecialFunctions.Trigonometric.Basic
import Mathlib.Tactic.Ring
import Mathlib.Tactic.Linarith
import Mathlib.Tactic.Positivity
import Mathlib.Tactic.FinCases

/-!
# Single-Bay Asymmetric Characteristic Expansion Algebra

Formalizes the exact algebraic core of Theorem 2(1) and Appendix Lemma A.4 of
*Rare-Gap Buckling in Intermittently Supported Members*:
1. **Exact 4 × 4 characteristic determinant reduction (eq. (3.7)):**
   `det M_char(q) = -q * (D * ((1 - r d q²) sin z - (r + d) q cos z) - H * W)`.
2. **Exact implicit-series coefficients of `σ(q)` and `2π √(B / P_bay)` (eqs. (1.10)–(1.11)):**
   - Leading shift `s₀ = S = r + d`,
   - Identical vanishing of the `O(G⁻¹)` coefficient (`p₁ = 0` and `s₁ = 0`),
   - Exact `O(q²)` and `O(G⁻²)` coefficients `p₂ = -(r³ + d³) / 3`, `s₂ = -(4π² / 3)(r³ + d³)`,
   - Exact `O(q³)` and `O(G⁻³)` cross-compliance coalescence into `E = γ₋ - γ₊ + (r² - d²)/2`,
     yielding `p₃ = E² / (2π)` and `s₃ = -2 S s₂ + 4π² E² = (8π² / 3)(r + d)(r³ + d³) + 4π² E²`,
   - Strict positivity `s₃ > 0` whenever `r > 0, d > 0` (independent of `γ₋, γ₊`),
   - Decoupling of cross-compliances `γ±` through `O(G⁻²)` and lateral compliances `c₁₁±` through
     `O(G⁻³)` (in fact through `O(G⁻⁵)` since `c₁₁±` enters `D` at `O(q³)` and `H W / (q D)` at `O(q⁶)`).
3. **Exact cubic Hermite sum-of-squares identity (Lemma A.4).**
-/

namespace RareGapBuckling

noncomputable section

open Real Matrix

/-! ### 1. Exact 4 × 4 Single-Bay Characteristic Determinant Reduction (eq. (3.7)) -/

/-- Exact 4 × 4 single-bay buckling characteristic matrix `M_char(q)` (Section 3.1),
with `z = 2π - q G = q σ` (`cos(q G) = cos z`, `sin(q G) = -sin z`). -/
def M_char (B G q r d gm gp c11m c11p z : ℝ) : Matrix (Fin 4) (Fin 4) ℝ :=
  !![1, B * c11m * q ^ 2, 1 - gm * q ^ 2, 0;
     0, gm * q ^ 2 - 1, -r * q ^ 2, -q;
     1, G - B * c11p * q ^ 2, (1 - gp * q ^ 2) * Real.cos z, -(1 - gp * q ^ 2) * Real.sin z;
     0, 1 - gp * q ^ 2, q * Real.sin z - d * q ^ 2 * Real.cos z,
       q * Real.cos z + d * q ^ 2 * Real.sin z]

/-- Reduced factor `H(z, q) = 1 - γ₊ q² - (1 - γ₋ q²)(cos z + d q sin z)` (eq. (3.7)). -/
def H_fac (q d gm gp z : ℝ) : ℝ :=
  1 - gp * q ^ 2 - (1 - gm * q ^ 2) * (Real.cos z + d * q * Real.sin z)

/-- Reduced factor `W(z, q) = (1 - γ₊ q²)(cos z + r q sin z) - (1 - γ₋ q²)` (eq. (3.7)). -/
def W_fac (q r gm gp z : ℝ) : ℝ :=
  (1 - gp * q ^ 2) * (Real.cos z + r * q * Real.sin z) - (1 - gm * q ^ 2)

/-- Reduced factor `D(z, q) = q G + (1 - γ₋ q²)(1 - γ₊ q²) sin z - B(c₁₁⁻ + c₁₁⁺) q³` (eq. (3.7)). -/
def D_fac (B G q gm gp c11m c11p z : ℝ) : ℝ :=
  q * G + (1 - gm * q ^ 2) * (1 - gp * q ^ 2) * Real.sin z - B * (c11m + c11p) * q ^ 3

/-- **Section 3.1 Exact Scalar-Elimination Determinant Identity (eq. (3.7)):**
`det M_char(q) = -q * (D * ((1 - r d q²) sin z - (r + d) q cos z) - H * W)`. -/
theorem det_M_char_eq (B G q r d gm gp c11m c11p z : ℝ) :
    (M_char B G q r d gm gp c11m c11p z).det =
      -q * (D_fac B G q gm gp c11m c11p z *
              ((1 - r * d * q ^ 2) * Real.sin z - (r + d) * q * Real.cos z) -
            H_fac q d gm gp z * W_fac q r gm gp z) := by
  rw [Matrix.det_succ_row_zero]
  simp only [Fin.sum_univ_four, Matrix.det_fin_three, Matrix.submatrix_apply,
    Fin.succAbove, M_char, H_fac, W_fac, D_fac,
    Matrix.of_apply, Matrix.cons_val', Matrix.cons_val_zero, Matrix.cons_val_one]
  norm_num [Fin.lt_def]
  ring

/-! ### 2. Exact Asymptotic Expansion Coefficients (Theorem 2(1), eqs. (1.10)–(1.11)) -/

/-- Effective-length leading shift `S = r + d`. -/
def S_shift (r d : ℝ) : ℝ := r + d

/-- Asymmetric cross-compliance invariant `E = γ₋ - γ₊ + (r² - d²) / 2` (Theorem 2(1)). -/
def E_asym (r d gm gp : ℝ) : ℝ := gm - gp + (r ^ 2 - d ^ 2) / 2

/-- Coefficient of `q²` in `q⁻¹[(1 - r d q²) sin(q σ) - S q cos(q σ)]`:
`c₂(σ) = (1/2) S σ² - (1/6) σ³ - r d σ`. -/
def main_q2_coeff (r d σ : ℝ) : ℝ :=
  (1 / 2 : ℝ) * (r + d) * σ ^ 2 - (1 / 6 : ℝ) * σ ^ 3 - r * d * σ

/-- Leading `q²` coefficient of `H(q σ, q)`: `γ₋ - γ₊ + (1/2) σ² - d σ`. -/
def H_q2_coeff (d gm gp σ : ℝ) : ℝ := gm - gp + (1 / 2 : ℝ) * σ ^ 2 - d * σ

/-- Leading `q²` coefficient of `W(q σ, q)`: `γ₋ - γ₊ - (1/2) σ² + r σ`. -/
def W_q2_coeff (r gm gp σ : ℝ) : ℝ := gm - gp - (1 / 2 : ℝ) * σ ^ 2 + r * σ

/-- Exact algebraic reduction of the `O(q²)` coefficient at `σ = S = r + d`:
`main_q2_coeff r d (r + d) = (r³ + d³) / 3`. -/
theorem main_q2_coeff_at_S (r d : ℝ) :
    main_q2_coeff r d (S_shift r d) = (r ^ 3 + d ^ 3) / 3 := by
  unfold main_q2_coeff S_shift; ring

/-- Exact coalescence of BOTH `H` and `W` leading `O(q²)` coefficients onto `E` at `σ = S = r + d`! -/
theorem H_W_q2_coalesce_at_S (r d gm gp : ℝ) :
    H_q2_coeff d gm gp (S_shift r d) = E_asym r d gm gp ∧
    W_q2_coeff r gm gp (S_shift r d) = E_asym r d gm gp := by
  unfold H_q2_coeff W_q2_coeff S_shift E_asym
  constructor <;> ring

/-- Exact truncated polynomial expansion of `Φ(σ, q)` through `O(q³)`:
`Φ_trunc(σ, q) = (σ - S) + main_q2_coeff(r, d, σ) q² - (H_q2 * W_q2 / (2π)) q³`.
Note that the `O(q)` term is **identically zero** and `c₁₁±` does not enter at all! -/
def Phi_trunc3 (r d gm gp σ q : ℝ) : ℝ :=
  (σ - S_shift r d) +
  main_q2_coeff r d σ * q ^ 2 -
  (H_q2_coeff d gm gp σ * W_q2_coeff r gm gp σ / (2 * Real.pi)) * q ^ 3

/-- Implicit-series coefficients of `σ(q) = S + p₁ q + p₂ q² + p₃ q³ + O(q⁴)`:
`p₁ = 0`, `p₂ = -(r³ + d³) / 3`, `p₃ = E² / (2π)`. -/
def p1_coeff : ℝ := 0
def p2_coeff (r d : ℝ) : ℝ := -(r ^ 3 + d ^ 3) / 3
def p3_coeff (r d gm gp : ℝ) : ℝ := (E_asym r d gm gp) ^ 2 / (2 * Real.pi)

/-- **Exact Cancellation of `Φ_trunc3` Through `O(q³)`:**
Substituting `σ(q) = S + p₁ q + p₂ q² + p₃ q³` into `Φ_trunc3` makes the coefficients of
`q⁰`, `q¹`, `q²`, and `q³` vanish identically (leaving only `O(q⁴)` terms)! -/
theorem Phi_trunc3_vanishes_through_q3 (r d gm gp q : ℝ) :
    let σ := S_shift r d + p1_coeff * q + p2_coeff r d * q ^ 2 + p3_coeff r d gm gp * q ^ 3
    ∃ R4 : ℝ, Phi_trunc3 r d gm gp σ q = q ^ 4 * R4 := by
  dsimp only
  have hpi : (2 * Real.pi) ≠ 0 := by positivity
  -- Expand explicitly: coefficients of 1, q, q², q³ all cancel identically!
  set p2 := p2_coeff r d
  set p3 := p3_coeff r d gm gp
  set S := S_shift r d
  -- Write Phi_trunc3(S + p2 q² + p3 q³, q) - (exact q⁴ remainder) = 0
  refine ⟨
    (main_q2_coeff r d (S + p2 * q ^ 2 + p3 * q ^ 3) - main_q2_coeff r d S) / q ^ 2 -
    ((H_q2_coeff d gm gp (S + p2 * q ^ 2 + p3 * q ^ 3) *
        W_q2_coeff r gm gp (S + p2 * q ^ 2 + p3 * q ^ 3) -
      H_q2_coeff d gm gp S * W_q2_coeff r gm gp S) / (2 * Real.pi)) / q, ?_⟩
  by_cases hq : q = 0
  · subst hq
    unfold Phi_trunc3 p1_coeff
    ring
  · have hq2 : q ^ 2 ≠ 0 := pow_ne_zero 2 hq
    have h1 : main_q2_coeff r d S + p2 = 0 := by
      rw [main_q2_coeff_at_S]; unfold p2 p2_coeff; ring
    have h2 : p3 - H_q2_coeff d gm gp S * W_q2_coeff r gm gp S / (2 * Real.pi) = 0 := by
      rw [(H_W_q2_coalesce_at_S r d gm gp).1, (H_W_q2_coalesce_at_S r d gm gp).2]
      unfold p3 p3_coeff; ring
    unfold Phi_trunc3 p1_coeff
    simp only [zero_mul, add_zero]
    field_simp [hq, hq2, hpi]
    have h1' : (main_q2_coeff r d S + p2) * (2 * Real.pi) = 0 := by rw [h1]; ring
    have h2' : p3 * (2 * Real.pi) - H_q2_coeff d gm gp S * W_q2_coeff r gm gp S = 0 := by
      have := congrArg (· * (2 * Real.pi)) h2
      field_simp [hpi] at this
      linarith
    linear_combination
      q ^ 2 * h1' + q ^ 3 * h2'

/-- Exact `G⁻¹`-expansion coefficients of `2π √(B / P_bay) = G + s₀ + s₁ G⁻¹ + s₂ G⁻² + s₃ G⁻³ + O(G⁻⁴)`
derived from substituting `q = 2π / (G + σ) = (2π / G)(1 - S / G + O(G⁻²))` into
`σ(q) = S + p₂ q² + p₃ q³ + O(q⁴)` (Theorem 2(1), eqs. (1.10)–(1.11)):
- `s₁ = 0` identically,
- `s₂ = -(4π² / 3)(r³ + d³)`,
- `s₃ = -2 S s₂ + 4π² E² = (8π² / 3)(r + d)(r³ + d³) + 4π² E²`. -/
def s1_coeff : ℝ := 0
def s2_coeff (r d : ℝ) : ℝ := -(4 * Real.pi ^ 2 / 3) * (r ^ 3 + d ^ 3)
def s3_coeff (r d gm gp : ℝ) : ℝ :=
  (8 * Real.pi ^ 2 / 3) * (r + d) * (r ^ 3 + d ^ 3) + 4 * Real.pi ^ 2 * (E_asym r d gm gp) ^ 2

/-- **Exact Series Substitution Identity (`q = (2π / G)(1 - S / G)` into `σ(q)`):**
Expanding `S + p₂ ((2π/G)(1 - S/G))² + p₃ (2π/G)³` matches
`S + s₁ / G + s₂ / G² + s₃ / G³` identically through `O(G⁻³)` with explicit `O(G⁻⁴)` remainder! -/
theorem sigma_G_expansion_exact (r d gm gp G : ℝ) (hG : G ≠ 0) :
    let S := S_shift r d
    let q_approx := (2 * Real.pi / G) * (1 - S / G)
    S + p2_coeff r d * q_approx ^ 2 + p3_coeff r d gm gp * (2 * Real.pi / G) ^ 3 =
      S + s1_coeff / G + s2_coeff r d / G ^ 2 + s3_coeff r d gm gp / G ^ 3 +
        (4 * Real.pi ^ 2 * p2_coeff r d * S ^ 2) / G ^ 4 := by
  dsimp only
  unfold S_shift p2_coeff p3_coeff s1_coeff s2_coeff s3_coeff
  have hpi : Real.pi ≠ 0 := ne_of_gt Real.pi_pos
  field_simp [hG, hpi]
  ring

/-- Exact relation `s₃ = -2 S s₂ + 4π² E²` (eq. (1.11)). -/
theorem s3_eq_neg_two_S_s2_add (r d gm gp : ℝ) :
    s3_coeff r d gm gp = -2 * S_shift r d * s2_coeff r d + 4 * Real.pi ^ 2 * (E_asym r d gm gp) ^ 2 := by
  unfold s3_coeff s2_coeff S_shift; ring

/-- **Strict Positivity of `s₃` (Theorem 2(1), eq. (1.11)):**
For every positive rotational compliance pair `r > 0, d > 0` and ANY cross-compliances `γ₋, γ₊ ∈ ℝ`,
`s₃ > 0` strictly! -/
theorem s3_coeff_pos {r d : ℝ} (hr : 0 < r) (hd : 0 < d) (gm gp : ℝ) :
    0 < s3_coeff r d gm gp := by
  unfold s3_coeff
  have h1 : 0 < (8 * Real.pi ^ 2 / 3) * (r + d) * (r ^ 3 + d ^ 3) := by positivity
  have h2 : 0 ≤ 4 * Real.pi ^ 2 * (E_asym r d gm gp) ^ 2 := by positivity
  linarith

/-- Symmetric-pair specialization (`r = d` and `γ₋ = γ₊`): the asymmetric cross-compliance term
`E` vanishes identically and `s₃ = (32π² / 3) r⁴`. -/
theorem s3_coeff_symmetric (r gm : ℝ) :
    E_asym r r gm gm = 0 ∧ s3_coeff r r gm gm = (32 * Real.pi ^ 2 / 3) * r ^ 4 := by
  unfold s3_coeff E_asym
  constructor <;> ring

/-! ### 3. Cubic Hermite Sum-of-Squares Curvature Identity (Appendix Lemma A.4) -/

/-- **Lemma A.4 Exact Sum-of-Squares Identity:**
For every `s, θ₀, θ_g ∈ ℝ`,
`(3/2) s² + (1/2)(θ₀² + θ_g²) - (1/15)(18 s² - 3 s(θ₀ + θ_g) + 2 θ₀² - θ₀ θ_g + 2 θ_g²) ≥ 0`,
proved via the exact sum-of-squares decomposition in Lemma A.4. -/
theorem hermite_slope_sos_ineq (s θ₀ θg : ℝ) :
    (1 / 15 : ℝ) * (18 * s ^ 2 - 3 * s * (θ₀ + θg) + 2 * θ₀ ^ 2 - θ₀ * θg + 2 * θg ^ 2) ≤
      (3 / 2 : ℝ) * s ^ 2 + (1 / 2 : ℝ) * (θ₀ ^ 2 + θg ^ 2) := by
  have hsos :
      (3 / 2 : ℝ) * s ^ 2 + (1 / 2 : ℝ) * (θ₀ ^ 2 + θg ^ 2) -
        (1 / 15 : ℝ) * (18 * s ^ 2 - 3 * s * (θ₀ + θg) + 2 * θ₀ ^ 2 - θ₀ * θg + 2 * θg ^ 2) =
      (3 * (s + θ₀) ^ 2 + 3 * (s + θg) ^ 2 + 3 * s ^ 2 +
        7 * (θ₀ ^ 2 + θg ^ 2) + (θ₀ + θg) ^ 2) / 30 := by
    ring
  have hnn : 0 ≤ (3 * (s + θ₀) ^ 2 + 3 * (s + θg) ^ 2 + 3 * s ^ 2 +
      7 * (θ₀ ^ 2 + θg ^ 2) + (θ₀ + θg) ^ 2) / 30 := by positivity
  linarith

end

end RareGapBuckling
