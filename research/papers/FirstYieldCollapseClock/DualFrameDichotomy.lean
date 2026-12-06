import Mathlib.Analysis.SpecialFunctions.Sqrt
import Mathlib.Data.Matrix.Basic
import Mathlib.LinearAlgebra.Matrix.Determinant.Basic
import Mathlib.Tactic

/-!
# FirstYieldCollapseClock: Algebraic & Exact-Witness Lemmas for Theorems 6 and 7

Machine-checked finite-dimensional algebraic, matrix, Schur-complement, Kalman
controllability, positive-`B` power, plastic-drift sign, energy-splitting,
Perron-progress, and exact rational witness theorems supporting Theorems 6 and 7 of
Paper 01 (*First Yield Sets the Small-Noise Collapse Exponent in Elastoplastic P–Δ
Oscillators*, JMPS).

**Scope boundary:** This module formalizes only the finite-dimensional algebraic,
matrix, energy, and rational parameter-witness identities listed below (and in
Theorems 20–21, the exact rational bottleneck check ends at `S_CS_bot3 > Sy1`, not
`Lambda_II_low` or box-covering bounds). All stochastic-process, stopping-time,
large-deviation, Kamke-flow, and stiff-tie asymptotic arguments are proved analytically
in Appendices A.12 and A.13, while moderate-tie box-covering upper-bound estimates are
computed numerically in `code/verify_dual_frame_dichotomy.py`.

All **21 `theorem` declarations** (18 general identities + 3 exact rational witness
theorems) are proved with **zero `sorry`** and core Lean axioms only:
1. `schur_redistribution_criterion`: `detK1 = (a2 + a3) * (kred - b1)` and
   equivalences `R1 < 1 ↔ detK1 < 0 ↔ 1 < lEff` and `1 < R1 ↔ 0 < detK1 ↔ lEff < 1`.
2. `detK0_identities`: Both factorizations `detK0 = a1*a2 + a1*a3 + a2*a3`,
   `detK0 = (a2 + a3) * aeff`, `detK0 = (a1 + a2) * (a3 + kred3)`, and `0 < detK0`.
3. `detK3_identity`: Spine-3 Schur-complement identity `detK3 = (a1 + a2) * (kred3 - b3)`.
4. `detK13_expansion`: Explicit joint determinant expansion `detK13 = -(a2*(b1+b3) - b1*b3)`.
5. `joint_yield_det_neg`: `detK13 < 0` for `b1 > 0`, `b3 ≥ 0`, `b1 < a2`.
6. `regime2_implies_b1_lt_a2`: `1 < R1 → b1 < a2`.
7. `controllability_det_exact`: `det [b, A b, A² b, A³ b] = -(a1/m1 - a3/m2)²`.
8. `controllability_iff_freq_mismatch`: `det [b, A b, A² b, A³ b] ≠ 0 ↔ a1/m1 ≠ a3/m2`.
9. `entryNonneg_mul`: Entrywise nonnegativity is preserved under `2 × 2` multiplication.
10. `positive_B_powers_and_strict_pos`: Under `c²/4 ≥ max((a1+a2)/m1, (a2+a3)/m2)`,
    `B = (c²/4) I - M⁻¹ K_eff` has nonnegative entries, strictly positive off-diagonals,
    `EntryNonneg (B ^ n)` for all `n`, and `EntryPos (τ • I + (τ³/6) • B)` for all `τ > 0`.
11. `plastic_drift_energy_dissipation_nonpos`: All-sign nonpositivity of the active-slip
    plastic increment of `E = H + kbar1 * y1 * |p1|` on both `±y1` yield walls.
12. `cross_term_damping_domination`: Proportional damping absorbs `+γ0 vᵀ M v` and the
    active-slip plastic cross-term `-γ0 (m1 l1 v1² + m2 l2 v1 v2)`.
13. `hardening_energy_and_barrier_gap`: For `p ≥ 0`, exact energy split
    `2 c V_cons(y + p) = 2 c E_eq(p) + B+(p)`, unclipped polynomial identity
    `B+(p) - B-(p) = 4 c βh k y p`, and global clipped-barrier inequality
    `B+(p) - B-^clip(p) ≥ 4 c βh k y p` (with equality when `βh * p ≤ a * y`).
14. `sum_of_squares_bottleneck_identity`: Exact SoS decomposition of `2 V_eff^(1)(y1+p1, u2)`.
15. `regime2_bottleneck_strict`: Strict inequality `2 V_eff^(1)(y1+p1, u2) > aeff * y1²`
    in Regime II whenever `p1 ≥ 0` and `(p1 > 0 ∨ u2 ≠ (a2/(a2+a3))*y1)`.
16. `bottleneck_minimizer_exact`: Exact square-completion identity around `u1*` for the
    extended Story-1 yielded quadratic polynomial `twoVeff1` at `u2 = y3` (global
    minimization of the piecewise potential uses the extra branch check `u1* > y1`).
17. `perron_progress_identity`: Exact weight formulas `c1 = (a1 + b1 - lam) ψ1`,
    `c2 = (a3 + b3 - lam) ψ2`, positivity of `(c1, c2)` when `ψ1, ψ2 > 0` and
    `lam < min(a1 + b1, a3 + b3)`, and `c1 Δ1+ + c2 Δ3+ = (c1 y1 + c2 y3) - lam (ψ1 p1 + ψ2 p3)`.
18. `balance_line_spine_softening_exact`: Along `p1 = p3 / m_flip`, `Δ1+ = y1` and
    `Δ3+ = y3 - (-detK13 / ((a2 + a3) * (kred - b1))) * p3`.
19. `witness_regime1_posB_certified`: Exact rational verification of `W_I` (including
    controllability, strict positive-`B`, `R1 = 10/21 < 1`, `detK1 < 0`, `1 < lEff`,
    `u1_coll = 7/4`, `u_coll > max(y1, y3, u1_coll)`, exact `4 × 4` Lyapunov covariance
    equation `A Σ + Σ Aᵀ = -b bᵀ`, and `Sy1 < Sy3`).
20. `witness_regime2A_posB_certified`: Exact rational verification of `W_{II-A}` (including
    `1 < R1`, `0 < detK1`, `detK3 < 0`, `detK13 < 0`, `y1 < u1*`, joint saddle admissibility,
    all four vertices of `M_eq^safe` and `((a2+a3)/a2)*y3` strictly below `u_coll`,
    Perron positive-weight matrix positivity, exact `4 × 4` Lyapunov covariance equation,
    `Sy1 < Sy3`, and `S_CS_bot3 > Sy1`).
21. `witness_regime2B_posB_certified`: Same full exact rational verification for `W_{II-B}`
    with both single-element frame tangents positive definite (`0 < detK1`, `0 < detK3`)
    and joint tangent indefinite (`detK13 < 0`).
-/

noncomputable section

open Real

namespace FirstYieldCollapseClock

/-! ### 1. Schur-Complement Redistribution Stability Criterion (`R1 = kred / b1`) -/

/-- Condensed reserve stiffness seen by Story 1 through elastic Story 2 (`a2`) and Spine 3 (`a3`). -/
def kred (a2 a3 : ℝ) : ℝ := a2 * a3 / (a2 + a3)

/-- Condensed frame stiffness seen by Spine 3 through Story 1 (`a1`) and Story 2 (`a2`). -/
def kred3 (a1 a2 : ℝ) : ℝ := a1 * a2 / (a1 + a2)

/-- Effective virgin stiffness seen by Story 1 after static condensation of Floor 2. -/
def aeff (a1 a2 a3 : ℝ) : ℝ := a1 + kred a2 a3

/-- Redistribution stability number `R1 = kred / b1`. -/
def R1 (a2 a3 b1 : ℝ) : ℝ := kred a2 a3 / b1

/-- Effective equilibrium-shift multiplier `l_eff = (a1 + b1) / (a1 + kred)`. -/
def lEff (a1 b1 a2 a3 : ℝ) : ℝ := (a1 + b1) / aeff a1 a2 a3

/-- Determinant of virgin stiffness matrix `K_eff = [[a1+a2, -a2], [-a2, a2+a3]]`. -/
def detK0 (a1 a2 a3 : ℝ) : ℝ := (a1 + a2) * (a2 + a3) - a2 ^ 2

/-- Determinant of Story-1-yielded tangent stiffness `K^(1) = [[a2 - b1, -a2], [-a2, a2 + a3]]`. -/
def detK1 (b1 a2 a3 : ℝ) : ℝ := (a2 - b1) * (a2 + a3) - a2 ^ 2

/-- Determinant of joint Story-1 + Spine-3 yielded tangent stiffness `K^(1,3) = [[a2 - b1, -a2], [-a2, a2 - b3]]`. -/
def detK13 (b1 a2 b3 : ℝ) : ℝ := (a2 - b1) * (a2 - b3) - a2 ^ 2

/-- Determinant of Spine-3-only yielded tangent stiffness `K^(3) = [[a1 + a2, -a2], [-a2, a2 - b3]]`. -/
def detK3 (a1 a2 b3 : ℝ) : ℝ := (a1 + a2) * (a2 - b3) - a2 ^ 2

/-- **Theorem 1 (Exact Schur-Complement Redistribution Dichotomy):**
For all positive `a1, a2, a3, b1`, `det(K^(1)) = (a2 + a3) * (kred - b1)`, so:
* Weak Reserve (`R1 < 1`) ↔ `det(K^(1)) < 0` ↔ `l_eff > 1`;
* Strong Reserve (`R1 > 1`) ↔ `det(K^(1)) > 0` ↔ `l_eff < 1`. -/
theorem schur_redistribution_criterion {a1 a2 a3 b1 : ℝ}
    (ha1 : 0 < a1) (ha2 : 0 < a2) (ha3 : 0 < a3) (hb1 : 0 < b1) :
    detK1 b1 a2 a3 = (a2 + a3) * (kred a2 a3 - b1) ∧
    (R1 a2 a3 b1 < 1 ↔ detK1 b1 a2 a3 < 0) ∧
    (R1 a2 a3 b1 < 1 ↔ 1 < lEff a1 b1 a2 a3) ∧
    (1 < R1 a2 a3 b1 ↔ 0 < detK1 b1 a2 a3) ∧
    (1 < R1 a2 a3 b1 ↔ lEff a1 b1 a2 a3 < 1) := by
  have h23 : 0 < a2 + a3 := by linarith
  have hkred_pos : 0 < kred a2 a3 := by
    unfold kred; positivity
  have haeff_pos : 0 < aeff a1 a2 a3 := by
    unfold aeff; linarith
  have hdet : detK1 b1 a2 a3 = (a2 + a3) * (kred a2 a3 - b1) := by
    unfold detK1 kred
    field_simp [ne_of_gt h23]
    ring
  have hR1_lt : R1 a2 a3 b1 < 1 ↔ kred a2 a3 < b1 := by
    unfold R1
    rw [div_lt_one hb1]
  have hR1_gt : 1 < R1 a2 a3 b1 ↔ b1 < kred a2 a3 := by
    unfold R1
    rw [one_lt_div hb1]
  refine ⟨hdet, ?_, ?_, ?_, ?_⟩
  · rw [hR1_lt, hdet]
    constructor <;> intro h <;> nlinarith
  · rw [hR1_lt]
    unfold lEff
    rw [one_lt_div haeff_pos]
    unfold aeff
    constructor <;> intro h <;> linarith
  · rw [hR1_gt, hdet]
    constructor <;> intro h <;> nlinarith
  · rw [hR1_gt]
    unfold lEff
    rw [div_lt_one haeff_pos]
    unfold aeff
    constructor <;> intro h <;> linarith

/-- **Theorem 2 (Both Schur Factorizations & Positivity of `detK0`):**
`detK0 = a1*a2 + a1*a3 + a2*a3 = (a2 + a3) * aeff = (a1 + a2) * (a3 + kred3) > 0`. -/
theorem detK0_identities {a1 a2 a3 : ℝ}
    (ha1 : 0 < a1) (ha2 : 0 < a2) (ha3 : 0 < a3) :
    detK0 a1 a2 a3 = a1 * a2 + a1 * a3 + a2 * a3 ∧
    detK0 a1 a2 a3 = (a2 + a3) * aeff a1 a2 a3 ∧
    detK0 a1 a2 a3 = (a1 + a2) * (a3 + kred3 a1 a2) ∧
    0 < detK0 a1 a2 a3 := by
  have h23 : 0 < a2 + a3 := by linarith
  have h12 : 0 < a1 + a2 := by linarith
  have h1 : detK0 a1 a2 a3 = a1 * a2 + a1 * a3 + a2 * a3 := by
    unfold detK0; ring
  have h2 : detK0 a1 a2 a3 = (a2 + a3) * aeff a1 a2 a3 := by
    unfold detK0 aeff kred
    field_simp [ne_of_gt h23]
    ring
  have h3 : detK0 a1 a2 a3 = (a1 + a2) * (a3 + kred3 a1 a2) := by
    unfold detK0 kred3
    field_simp [ne_of_gt h12]
    ring
  have h4 : 0 < detK0 a1 a2 a3 := by rw [h1]; positivity
  exact ⟨h1, h2, h3, h4⟩

/-- **Theorem 3 (Spine-3 Schur-Complement Identity):**
`det(K^(3)) = (a1 + a2) * (kred3 - b3)`. -/
theorem detK3_identity {a1 a2 b3 : ℝ} (ha1 : 0 < a1) (ha2 : 0 < a2) :
    detK3 a1 a2 b3 = (a1 + a2) * (kred3 a1 a2 - b3) := by
  have h12 : a1 + a2 ≠ 0 := ne_of_gt (by linarith)
  unfold detK3 kred3
  field_simp [h12]
  ring

/-- **Theorem 4 (Explicit Joint `(1, 3)` Tangent Determinant Expansion):**
`det(K^(1,3)) = -(a2 * (b1 + b3) - b1 * b3)`. -/
theorem detK13_expansion (b1 a2 b3 : ℝ) :
    detK13 b1 a2 b3 = -(a2 * (b1 + b3) - b1 * b3) := by
  unfold detK13
  ring

/-- **Theorem 5 (Joint `(1, 3)` Tangent Instability):**
Whenever `b1 > 0`, `b3 ≥ 0`, and `a2 > b1`, `det(K^(1,3)) < 0`. -/
theorem joint_yield_det_neg {b1 a2 b3 : ℝ}
    (hb1 : 0 < b1) (hb3 : 0 ≤ b3) (ha2 : b1 < a2) :
    detK13 b1 a2 b3 < 0 := by
  rw [detK13_expansion]
  nlinarith

/-- **Theorem 6:** In Regime II (`R1 > 1`), `b1 < a2` holds automatically whenever `a2, a3 > 0`
(via the local strict chain `b1 < kred < a2`). -/
theorem regime2_implies_b1_lt_a2 {a2 a3 b1 : ℝ}
    (ha2 : 0 < a2) (ha3 : 0 < a3) (hb1 : 0 < b1) (hR1 : 1 < R1 a2 a3 b1) :
    b1 < a2 := by
  have h23 : 0 < a2 + a3 := by linarith
  have hkb : b1 < kred a2 a3 := by
    unfold R1 at hR1; rwa [one_lt_div hb1] at hR1
  have hka : kred a2 a3 < a2 := by
    unfold kred
    rw [div_lt_iff₀ h23]
    nlinarith
  linarith

/-! ### 2. Exact `4 × 4` Kalman Controllability Determinant under Rank-One Base Input -/

/-- Exact `4 × 4` state matrix `A` for the virgin 2-DOF kinetic dual frame under `C = c M`. -/
def stateMatrixA (m1 m2 c a1 a2 a3 : ℝ) : Matrix (Fin 4) (Fin 4) ℝ :=
  !![0, 0, 1, 0;
     0, 0, 0, 1;
     -(a1 + a2) / m1, a2 / m1, -c, 0;
     a2 / m2, -(a2 + a3) / m2, 0, -c]

/-- Rank-one base-acceleration input vector `b = (0, 0, 1, 1)ᵀ`. -/
def inputVecB : Fin 4 → ℝ := ![0, 0, 1, 1]

/-- Rank-one input covariance matrix `b bᵀ`. -/
def inputCovBB : Matrix (Fin 4) (Fin 4) ℝ :=
  !![0, 0, 0, 0;
     0, 0, 0, 0;
     0, 0, 1, 1;
     0, 0, 1, 1]

/-- Kalman controllability matrix `[b, A b, A² b, A³ b]`. -/
def ctrbMatrix (m1 m2 c a1 a2 a3 : ℝ) : Matrix (Fin 4) (Fin 4) ℝ :=
  let A := stateMatrixA m1 m2 c a1 a2 a3
  let v0 := inputVecB
  let v1 := A.mulVec v0
  let v2 := A.mulVec v1
  let v3 := A.mulVec v2
  Matrix.of fun i j =>
    match j with
    | ⟨0, _⟩ => v0 i
    | ⟨1, _⟩ => v1 i
    | ⟨2, _⟩ => v2 i
    | ⟨3, _⟩ => v3 i

/-- **Theorem 7 (Exact Kalman Controllability Criterion):**
`det [b, A b, A² b, A³ b] = -(a1/m1 - a3/m2)²`, independent of `c` and `a2`. -/
theorem controllability_det_exact {m1 m2 c a1 a2 a3 : ℝ}
    (hm1 : m1 ≠ 0) (hm2 : m2 ≠ 0) :
    (ctrbMatrix m1 m2 c a1 a2 a3).det = -((a1 / m1 - a3 / m2) ^ 2) := by
  unfold ctrbMatrix stateMatrixA inputVecB
  rw [Matrix.det_succ_row_zero]
  simp [Fin.sum_univ_four, Matrix.det_fin_three, Fin.succAbove, Matrix.mulVec, dotProduct]
  field_simp [hm1, hm2]
  ring

/-- **Theorem 8:** `(A, b)` is Kalman controllable if and only if `a1/m1 ≠ a3/m2`. -/
theorem controllability_iff_freq_mismatch {m1 m2 c a1 a2 a3 : ℝ}
    (hm1 : m1 ≠ 0) (hm2 : m2 ≠ 0) :
    (ctrbMatrix m1 m2 c a1 a2 a3).det ≠ 0 ↔ a1 / m1 ≠ a3 / m2 := by
  rw [controllability_det_exact hm1 hm2]
  constructor
  · intro h heq
    apply h
    rw [heq]; ring
  · intro hne hzero
    apply hne
    have hsq : (a1 / m1 - a3 / m2) ^ 2 = 0 := by linarith
    have hsub : a1 / m1 - a3 / m2 = 0 := sq_eq_zero_iff.mp hsq
    linarith

/-! ### 3. Positive-`B` Kinetic Subordination Matrix & Entrywise Positivity -/

/-- The `2 × 2` kinetic subordination matrix `B = (c²/4) I - M⁻¹ K_eff`. -/
def subordB (m1 m2 c a1 a2 a3 : ℝ) : Matrix (Fin 2) (Fin 2) ℝ :=
  !![c ^ 2 / 4 - (a1 + a2) / m1, a2 / m1;
     a2 / m2, c ^ 2 / 4 - (a2 + a3) / m2]

/-- Entrywise nonnegativity predicate for `2 × 2` matrices. -/
def EntryNonneg (M : Matrix (Fin 2) (Fin 2) ℝ) : Prop :=
  ∀ i j : Fin 2, 0 ≤ M i j

/-- Entrywise strict positivity predicate for `2 × 2` matrices. -/
def EntryPos (M : Matrix (Fin 2) (Fin 2) ℝ) : Prop :=
  ∀ i j : Fin 2, 0 < M i j

/-- **Theorem 9:** Entrywise nonnegativity is closed under `2 × 2` matrix multiplication. -/
theorem entryNonneg_mul {A B : Matrix (Fin 2) (Fin 2) ℝ}
    (hA : EntryNonneg A) (hB : EntryNonneg B) : EntryNonneg (A * B) := by
  intro i j
  simp only [Matrix.mul_apply, Fin.sum_univ_two]
  exact add_nonneg (mul_nonneg (hA i 0) (hB 0 j)) (mul_nonneg (hA i 1) (hB 1 j))

/-- **Theorem 10 (Positive-`B` Matrix Power & Leading-Sum Positivity):**
Whenever `c²/4 ≥ max((a1+a2)/m1, (a2+a3)/m2)` with `a2, m1, m2 > 0`:
1. `B` is entrywise nonnegative with strictly positive off-diagonals;
2. Every power `B^n` (`n ≥ 0`) is entrywise nonnegative;
3. For every `τ > 0`, the two-term leading sum `τ • I + (τ³/6) • B` is entrywise
   strictly positive. (Series convergence to `H(τ) > 0`, `J'(τ) > 0`, `k(τ) > 0`,
   and Volterra comparison are proved analytically in Appendix A.13.) -/
theorem positive_B_powers_and_strict_pos {m1 m2 c a1 a2 a3 : ℝ}
    (hm1 : 0 < m1) (hm2 : 0 < m2) (ha2 : 0 < a2)
    (hc1 : (a1 + a2) / m1 ≤ c ^ 2 / 4) (hc2 : (a2 + a3) / m2 ≤ c ^ 2 / 4) :
    let B := subordB m1 m2 c a1 a2 a3
    EntryNonneg B ∧ 0 < B 0 1 ∧ 0 < B 1 0 ∧
    (∀ n : ℕ, EntryNonneg (B ^ n)) ∧
    (∀ τ : ℝ, 0 < τ → EntryPos (τ • (1 : Matrix (Fin 2) (Fin 2) ℝ) + (τ ^ 3 / 6) • B)) := by
  intro B
  have hB00 : 0 ≤ B 0 0 := by simp [B, subordB]; linarith
  have hB11 : 0 ≤ B 1 1 := by simp [B, subordB]; linarith
  have hB01 : 0 < B 0 1 := by simp [B, subordB]; exact div_pos ha2 hm1
  have hB10 : 0 < B 1 0 := by simp [B, subordB]; exact div_pos ha2 hm2
  have hBnn : EntryNonneg B := by
    intro i j
    fin_cases i <;> fin_cases j
    · exact hB00
    · exact le_of_lt hB01
    · exact le_of_lt hB10
    · exact hB11
  have hpow : ∀ n : ℕ, EntryNonneg (B ^ n) := by
    intro n
    induction n with
    | zero =>
      intro i j
      fin_cases i <;> fin_cases j <;> simp
    | succ k ih =>
      rw [pow_succ]
      exact entryNonneg_mul ih hBnn
  have hlead : ∀ τ : ℝ, 0 < τ →
      EntryPos (τ • (1 : Matrix (Fin 2) (Fin 2) ℝ) + (τ ^ 3 / 6) • B) := by
    intro τ hτ i j
    have hτ3 : 0 < τ ^ 3 / 6 := by positivity
    fin_cases i <;> fin_cases j
    · simp only [Matrix.add_apply, Matrix.smul_apply, Matrix.one_apply_eq, smul_eq_mul, mul_one]
      exact add_pos_of_pos_of_nonneg hτ (mul_nonneg (le_of_lt hτ3) hB00)
    · simp only [Matrix.add_apply, Matrix.smul_apply, Fin.isValue, Fin.zero_eta, Fin.mk_one,
        ne_eq, zero_ne_one, not_false_eq_true, Matrix.one_apply_ne, smul_eq_mul, mul_zero,
        zero_add]
      exact mul_pos hτ3 hB01
    · simp only [Matrix.add_apply, Matrix.smul_apply, Fin.isValue, Fin.mk_one, Fin.zero_eta,
        ne_eq, one_ne_zero, not_false_eq_true, Matrix.one_apply_ne, smul_eq_mul, mul_zero,
        zero_add]
      exact mul_pos hτ3 hB10
    · simp only [Matrix.add_apply, Matrix.smul_apply, Matrix.one_apply_eq, smul_eq_mul, mul_one]
      exact add_pos_of_pos_of_nonneg hτ (mul_nonneg (le_of_lt hτ3) hB11)
  exact ⟨hBnn, hB01, hB10, hpow, hlead⟩

/-! ### 4. All-Sign Plastic-Drift Nonpositivity & Damping Domination (Theorems 6 & 7) -/

/-- **Theorem 11 (All-Sign Plastic-Drift Nonpositivity of `E = H + kbar1 * y1 * |p1|`):**
During active plastic slip of Story 1 (either `+y1` wall with `u1 - p1 = +y1, dp1 ≥ 0`
or `-y1` wall with `u1 - p1 = -y1, dp1 ≤ 0`), the plastic increment
`kbar1 * (-(u1 - p1) * dp1 + y1 * s * dp1)` is nonpositive for every sign `s` consistent
with `p1` (`s = +1` if `p1 > 0`, `s = -1` if `p1 < 0`, and `s * dp1 = |dp1|` at `p1 = 0`).
In particular, slip opposite the current sign of `p1` decreases `E`, while slip in the
same direction as `p1` (or leaving `p1 = 0`) leaves `E` unchanged. -/
theorem plastic_drift_energy_dissipation_nonpos {kbar1 y1 u1 p1 dp1 : ℝ}
    (hk : 0 < kbar1) (hy : 0 < y1)
    (hslip : (u1 - p1 = y1 ∧ 0 ≤ dp1) ∨ (u1 - p1 = -y1 ∧ dp1 ≤ 0)) :
    (0 < p1 → kbar1 * (-(u1 - p1) * dp1 + y1 * dp1) ≤ 0) ∧
    (p1 < 0 → kbar1 * (-(u1 - p1) * dp1 - y1 * dp1) ≤ 0) ∧
    (kbar1 * (-(u1 - p1) * dp1 + y1 * |dp1|) = 0) := by
  rcases hslip with ⟨hwall, hdp⟩ | ⟨hwall, hdp⟩
  · refine ⟨?_, ?_, ?_⟩
    · intro _; rw [hwall]; linarith
    · intro _; rw [hwall]
      have hpos : 0 ≤ kbar1 * y1 * dp1 := by positivity
      linarith
    · rw [hwall, abs_of_nonneg hdp]; ring
  · refine ⟨?_, ?_, ?_⟩
    · intro _; rw [hwall]
      have hneg : 0 ≤ kbar1 * y1 * (-dp1) := by
        have : 0 ≤ -dp1 := by linarith
        positivity
      linarith
    · intro _; rw [hwall]; linarith
    · rw [hwall, abs_of_nonpos hdp]; ring

/-- **Theorem 12 (2-DOF Proportional Damping Absorbs Active-Slip Plastic Cross-Term):**
Whenever `γ0 * (1 + (|l2| * √(m2 / m1)) / 2) ≤ c * ρ / 2` and `l1 ≥ 0`, the proportional
velocity damping `-c ρ (m1 v1² + m2 v2²)` dominates `+γ0 (m1 v1² + m2 v2²)` plus the
active-slip plastic cross-term `-γ0 (m1 l1 v1² + m2 l2 v1 v2)` uniformly over all
`(v1, v2) ∈ ℝ²`, leaving at least `-(c ρ / 2) (m1 v1² + m2 v2²)`. -/
theorem cross_term_damping_domination {m1 m2 c ρ γ0 l1 l2 v1 v2 : ℝ}
    (hm1 : 0 < m1) (hm2 : 0 < m2) (hγ : 0 ≤ γ0) (hl1 : 0 ≤ l1)
    (hdom : γ0 * (1 + |l2| * Real.sqrt (m2 / m1) / 2) ≤ c * ρ / 2) :
    -c * ρ * (m1 * v1 ^ 2 + m2 * v2 ^ 2) + γ0 * (m1 * v1 ^ 2 + m2 * v2 ^ 2)
      - γ0 * (m1 * l1 * v1 ^ 2 + m2 * l2 * v1 * v2)
    ≤ -(c * ρ / 2) * (m1 * v1 ^ 2 + m2 * v2 ^ 2) := by
  set r : ℝ := Real.sqrt (m2 / m1)
  have hr_nonneg : 0 ≤ r := Real.sqrt_nonneg _
  have hr_sq : r ^ 2 = m2 / m1 := Real.sq_sqrt (div_nonneg (le_of_lt hm2) (le_of_lt hm1))
  have hm2_eq : m2 = m1 * r ^ 2 := by
    rw [hr_sq]; field_simp [ne_of_gt hm1]
  have hyoung : -m2 * l2 * v1 * v2 ≤ (|l2| * r / 2) * (m1 * v1 ^ 2 + m2 * v2 ^ 2) := by
    have hbound : m2 * |v1 * v2| ≤ (r / 2) * (m1 * v1 ^ 2 + m2 * v2 ^ 2) := by
      have hprod : 2 * r * |v1 * v2| ≤ v1 ^ 2 + r ^ 2 * v2 ^ 2 := by
        rw [abs_mul]
        have h1 : 0 ≤ (|v1| - r * |v2|) ^ 2 := sq_nonneg _
        have h2 : |v1| ^ 2 = v1 ^ 2 := sq_abs v1
        have h3 : |v2| ^ 2 = v2 ^ 2 := sq_abs v2
        nlinarith
      have hmul : m1 * r * (2 * r * |v1 * v2|) ≤ m1 * r * (v1 ^ 2 + r ^ 2 * v2 ^ 2) :=
        mul_le_mul_of_nonneg_left hprod (mul_nonneg (le_of_lt hm1) hr_nonneg)
      have hLHS : m1 * r * (2 * r * |v1 * v2|) = 2 * m2 * |v1 * v2| := by
        rw [hm2_eq]; ring
      have hRHS : m1 * r * (v1 ^ 2 + r ^ 2 * v2 ^ 2) = r * (m1 * v1 ^ 2 + m2 * v2 ^ 2) := by
        rw [hm2_eq]; ring
      linarith
    have hneg : -m2 * l2 * v1 * v2 ≤ |l2| * (m2 * |v1 * v2|) := by
      have h1 : -(l2 * (v1 * v2)) ≤ |l2 * (v1 * v2)| := neg_le_abs _
      rw [abs_mul] at h1
      nlinarith
    have hstep : |l2| * (m2 * |v1 * v2|) ≤ |l2| * ((r / 2) * (m1 * v1 ^ 2 + m2 * v2 ^ 2)) :=
      mul_le_mul_of_nonneg_left hbound (abs_nonneg l2)
    linarith
  have hv_nonneg : 0 ≤ m1 * v1 ^ 2 + m2 * v2 ^ 2 := by positivity
  have hl1_term : 0 ≤ γ0 * (m1 * l1 * v1 ^ 2) := by positivity
  have hcross_bound : -(γ0 * (m2 * l2 * v1 * v2))
      ≤ γ0 * ((|l2| * r / 2) * (m1 * v1 ^ 2 + m2 * v2 ^ 2)) := by
    have := mul_le_mul_of_nonneg_left hyoung hγ
    linarith
  have hcomb : γ0 * (1 + |l2| * r / 2) * (m1 * v1 ^ 2 + m2 * v2 ^ 2)
      ≤ (c * ρ / 2) * (m1 * v1 ^ 2 + m2 * v2 ^ 2) :=
    mul_le_mul_of_nonneg_right hdom hv_nonneg
  linarith

/-! ### 5. 1-DOF Kinetic Hardening Algebraic Identities (Theorem 6) -/

/-- Conservative twin potential in hardening (`βh = α - θ > 0`, `a = 1 - θ > 0`) at `q = y + p` (`p ≥ 0`). -/
def Vcons1D (a βh k y p : ℝ) : ℝ :=
  a * k * y ^ 2 / 2 + a * k * y * p + βh * k * p ^ 2 / 2

/-- Stored equilibrium energy plus dissipation `E_eq(p) = W(q_eq(p), p) + kbar y p` for `p ≥ 0`. -/
def Eeq1D (a βh k y p : ℝ) : ℝ :=
  (a - βh) * k * (βh / a) * p ^ 2 / 2 + (a - βh) * k * y * p

/-- Forward local elastic barrier `B₊(p)` in 1D hardening. -/
def Bplus1D (c a βh k y p : ℝ) : ℝ := c * a * k * (y + (βh / a) * p) ^ 2

/-- Unclipped reverse polynomial barrier `B₋^unclip(p)` in 1D hardening. -/
def Bminus1D (c a βh k y p : ℝ) : ℝ := c * a * k * (y - (βh / a) * p) ^ 2

/-- Clipped reverse elastic barrier `B₋(p) = c a k (y - (βh/a) p)_+²` in 1D hardening. -/
def BminusClip1D (c a βh k y p : ℝ) : ℝ := c * a * k * (max 0 (y - (βh / a) * p)) ^ 2

/-- **Theorem 13 (Hardening Energy Split & Global Clipped Barrier Gap):**
For all `c, a, βh, k, y > 0` and `p ≥ 0`:
1. Exact outward-wall split `2 c V_cons(y + p) = 2 c E_eq(p) + B₊(p)`;
2. Exact unclipped polynomial identity `B₊(p) - B₋^unclip(p) = 4 c βh k y p`;
3. Global clipped-barrier lower bound `4 c βh k y p ≤ B₊(p) - B₋(p)`, with equality
   whenever `βh * p ≤ a * y` (and strict positivity whenever `p > 0`). -/
theorem hardening_energy_and_barrier_gap {c a βh k y p : ℝ}
    (hc : 0 < c) (ha : 0 < a) (hβ : 0 < βh) (hk : 0 < k) (hy : 0 < y) (hp : 0 ≤ p) :
    2 * c * Vcons1D a βh k y p = 2 * c * Eeq1D a βh k y p + Bplus1D c a βh k y p ∧
    Bplus1D c a βh k y p - Bminus1D c a βh k y p = 4 * c * βh * k * y * p ∧
    4 * c * βh * k * y * p ≤ Bplus1D c a βh k y p - BminusClip1D c a βh k y p ∧
    0 ≤ Bplus1D c a βh k y p - BminusClip1D c a βh k y p ∧
    (0 < p → 0 < Bplus1D c a βh k y p - BminusClip1D c a βh k y p) ∧
    (βh * p ≤ a * y →
      Bplus1D c a βh k y p - BminusClip1D c a βh k y p = 4 * c * βh * k * y * p) := by
  have ha_ne : a ≠ 0 := ne_of_gt ha
  have h1 : 2 * c * Vcons1D a βh k y p = 2 * c * Eeq1D a βh k y p + Bplus1D c a βh k y p := by
    unfold Vcons1D Eeq1D Bplus1D
    field_simp [ha_ne]
    ring
  have h2 : Bplus1D c a βh k y p - Bminus1D c a βh k y p = 4 * c * βh * k * y * p := by
    unfold Bplus1D Bminus1D
    field_simp [ha_ne]
    ring
  have hclip_le : BminusClip1D c a βh k y p ≤ Bminus1D c a βh k y p := by
    unfold BminusClip1D Bminus1D
    have hcak : 0 ≤ c * a * k := by positivity
    apply mul_le_mul_of_nonneg_left _ hcak
    by_cases hle : 0 ≤ y - (βh / a) * p
    · rw [max_eq_right hle]
    · push Not at hle
      rw [max_eq_left (le_of_lt hle)]
      simp only [ne_eq, OfNat.ofNat_ne_zero, not_false_eq_true, zero_pow]
      exact sq_nonneg _
  have h3 : 4 * c * βh * k * y * p ≤ Bplus1D c a βh k y p - BminusClip1D c a βh k y p := by
    linarith
  have h3_nn : 0 ≤ Bplus1D c a βh k y p - BminusClip1D c a βh k y p := by
    have : 0 ≤ 4 * c * βh * k * y * p := by positivity
    linarith
  have h3_pos : 0 < p → 0 < Bplus1D c a βh k y p - BminusClip1D c a βh k y p := by
    intro hpp
    have : 0 < 4 * c * βh * k * y * p := by positivity
    linarith
  have h4 : βh * p ≤ a * y →
      Bplus1D c a βh k y p - BminusClip1D c a βh k y p = 4 * c * βh * k * y * p := by
    intro hbound
    have hnonneg : 0 ≤ y - (βh / a) * p := by
      have hdiv : (βh / a) * p ≤ y := by
        rw [div_mul_eq_mul_div, div_le_iff₀ ha]
        linarith
      linarith
    have heq : BminusClip1D c a βh k y p = Bminus1D c a βh k y p := by
      unfold BminusClip1D Bminus1D
      rw [max_eq_right hnonneg]
    rw [heq, h2]
  exact ⟨h1, h2, h3, h3_nn, h3_pos, h4⟩

/-! ### 6. Regime II Sum-of-Squares Bottleneck Identity & Strict Separation -/

/-- Twice the Story-1-yielded conservative potential `2 V_eff^(1)(y1 + p1, u2)` (with Spine 3 elastic). -/
def twoVeff1 (a1 b1 a2 a3 y1 p1 u2 : ℝ) : ℝ :=
  a1 * y1 ^ 2 + 2 * a1 * y1 * p1 - b1 * p1 ^ 2 + a2 * (u2 - (y1 + p1)) ^ 2 + a3 * u2 ^ 2

/-- **Theorem 14 (Exact Sum-of-Squares Bottleneck Identity):**
`2 V_eff^(1)(y1 + p1, u2) = aeff y1² + 2 aeff y1 p1 + (kred - b1) p1² + (a2 + a3) (u2 - a2/(a2+a3) (y1+p1))²`. -/
theorem sum_of_squares_bottleneck_identity {a1 b1 a2 a3 y1 p1 u2 : ℝ}
    (ha2 : 0 < a2) (ha3 : 0 < a3) :
    twoVeff1 a1 b1 a2 a3 y1 p1 u2 =
      aeff a1 a2 a3 * y1 ^ 2
      + 2 * aeff a1 a2 a3 * y1 * p1
      + (kred a2 a3 - b1) * p1 ^ 2
      + (a2 + a3) * (u2 - (a2 / (a2 + a3)) * (y1 + p1)) ^ 2 := by
  have h23 : a2 + a3 ≠ 0 := ne_of_gt (by linarith)
  unfold twoVeff1 aeff kred
  field_simp [h23]
  ring

/-- **Theorem 15 (Strict Regime-II Potential Separation on the Story-1 Yielded Branch):**
In Regime II (`kred > b1`), for every `p1 ≥ 0` and `u2 ∈ ℝ` with either `p1 > 0` or
`u2 ≠ (a2 / (a2 + a3)) * y1`, `2 V_eff^(1)(y1 + p1, u2) > aeff * y1²` strictly. -/
theorem regime2_bottleneck_strict {a1 b1 a2 a3 y1 p1 u2 : ℝ}
    (ha1 : 0 < a1) (ha2 : 0 < a2) (ha3 : 0 < a3) (hy1 : 0 < y1)
    (hreg2 : b1 < kred a2 a3) (hp1 : 0 ≤ p1)
    (hne : 0 < p1 ∨ u2 ≠ (a2 / (a2 + a3)) * y1) :
    aeff a1 a2 a3 * y1 ^ 2 < twoVeff1 a1 b1 a2 a3 y1 p1 u2 := by
  rw [sum_of_squares_bottleneck_identity ha2 ha3]
  have hkred_pos : 0 < kred a2 a3 := by unfold kred; positivity
  have haeff_pos : 0 < aeff a1 a2 a3 := by unfold aeff; linarith
  have h23 : 0 < a2 + a3 := by linarith
  have hquad_nonneg : 0 ≤ (kred a2 a3 - b1) * p1 ^ 2 := by
    exact mul_nonneg (by linarith) (sq_nonneg p1)
  have hsq_nonneg : 0 ≤ (a2 + a3) * (u2 - (a2 / (a2 + a3)) * (y1 + p1)) ^ 2 := by
    exact mul_nonneg (le_of_lt h23) (sq_nonneg _)
  rcases hne with hp_pos | hu_ne
  · have hlin_pos : 0 < 2 * aeff a1 a2 a3 * y1 * p1 := by positivity
    linarith
  · by_cases hp_zero : p1 = 0
    · subst hp_zero
      have hdiff_ne : u2 - (a2 / (a2 + a3)) * (y1 + 0) ≠ 0 := by
        simpa [add_zero, sub_eq_zero] using hu_ne
      have hsq_pos : 0 < (a2 + a3) * (u2 - (a2 / (a2 + a3)) * (y1 + 0)) ^ 2 :=
        mul_pos h23 (sq_pos_of_ne_zero hdiff_ne)
      linarith
    · have hp_pos : 0 < p1 := lt_of_le_of_ne hp1 (Ne.symm hp_zero)
      have hlin_pos : 0 < 2 * aeff a1 a2 a3 * y1 * p1 := by positivity
      linarith

/-- **Theorem 16 (Exact Square-Completion Identity for the Yielded-Branch Polynomial at `u2 = y3`):**
For `b1 < a2`, the yielded-branch quadratic polynomial `twoVeff1` (extended to all `u1 ∈ ℝ`)
completes the square around `u1* = (a2 y3 - (a1 + b1) y1) / (a2 - b1)` with positive coefficient
`a2 - b1`, from which unique minimization of this quadratic polynomial over `u1 ∈ ℝ` follows
immediately (global minimization of the piecewise potential `V_eff^(1)(·, y3)` uses the extra
branch check `u1* > y1` verified in the manuscript and witness theorems). -/
theorem bottleneck_minimizer_exact {a1 b1 a2 a3 y1 y3 u1 : ℝ}
    (ha2b : b1 < a2) :
    let u1s : ℝ := (a2 * y3 - (a1 + b1) * y1) / (a2 - b1)
    twoVeff1 a1 b1 a2 a3 y1 (u1 - y1) y3 =
      twoVeff1 a1 b1 a2 a3 y1 (u1s - y1) y3 + (a2 - b1) * (u1 - u1s) ^ 2 := by
  intro u1s
  have hne : a2 - b1 ≠ 0 := ne_of_gt (by linarith)
  unfold twoVeff1
  dsimp only [u1s]
  field_simp [hne]
  ring

/-! ### 7. Exact Perron Progress Identity & Cooperative Spine Softening (Regime II Upper Bound) -/

/-- Forward yield distance `Δ1+(p1, p3) = (p1 + y1) - u1_eq(p1, p3)`. -/
def Delta1Plus (a1 b1 a2 a3 b3 y1 p1 p3 : ℝ) : ℝ :=
  let D0 := detK0 a1 a2 a3
  let u1eq := ((a2 + a3) * (a1 + b1) * p1 + a2 * (a3 + b3) * p3) / D0
  (p1 + y1) - u1eq

/-- Forward yield distance `Δ3+(p1, p3) = (p3 + y3) - u2_eq(p1, p3)`. -/
def Delta3Plus (a1 b1 a2 a3 b3 y3 p1 p3 : ℝ) : ℝ :=
  let D0 := detK0 a1 a2 a3
  let u2eq := (a2 * (a1 + b1) * p1 + (a1 + a2) * (a3 + b3) * p3) / D0
  (p3 + y3) - u2eq

/-- **Theorem 17 (Weighted Perron Progress Identity and Component Weight Formulas):**
For any positive stiffnesses `a1, a2, a3 > 0`, any `b1, b3, y1, y3, p1, p3 ∈ ℝ`, and any
eigenpair `(lam, ψ1, ψ2)` of `-K^(1,3)`:
1. The weight vector `c₊ = K_eff ψ₊` equals `((a1 + b1 - lam) ψ1, (a3 + b3 - lam) ψ2)`;
2. If `ψ1 > 0`, `ψ2 > 0`, `lam < a1 + b1`, and `lam < a3 + b3`, then `c1 > 0` and `c2 > 0`;
3. For every `(p1, p3) ∈ ℝ²`:
   `c1 Δ1+(p1, p3) + c2 Δ3+(p1, p3) = (c1 y1 + c2 y3) - lam (ψ1 p1 + ψ2 p3)`. -/
theorem perron_progress_identity {a1 b1 a2 a3 b3 y1 y3 p1 p3 lam ψ1 ψ2 : ℝ}
    (ha1 : 0 < a1) (ha2 : 0 < a2) (ha3 : 0 < a3)
    (heig1 : -(a2 - b1) * ψ1 + a2 * ψ2 = lam * ψ1)
    (heig2 : a2 * ψ1 - (a2 - b3) * ψ2 = lam * ψ2) :
    let c1 : ℝ := (a1 + a2) * ψ1 - a2 * ψ2
    let c2 : ℝ := -a2 * ψ1 + (a2 + a3) * ψ2
    c1 = (a1 + b1 - lam) * ψ1 ∧
    c2 = (a3 + b3 - lam) * ψ2 ∧
    (0 < ψ1 → 0 < ψ2 → lam < a1 + b1 → lam < a3 + b3 → 0 < c1 ∧ 0 < c2) ∧
    c1 * Delta1Plus a1 b1 a2 a3 b3 y1 p1 p3 + c2 * Delta3Plus a1 b1 a2 a3 b3 y3 p1 p3 =
      (c1 * y1 + c2 * y3) - lam * (ψ1 * p1 + ψ2 * p3) := by
  intro c1 c2
  have hD0_pos : 0 < detK0 a1 a2 a3 := (detK0_identities ha1 ha2 ha3).2.2.2
  have hD0_ne : detK0 a1 a2 a3 ≠ 0 := ne_of_gt hD0_pos
  have hc1 : c1 = (a1 + b1 - lam) * ψ1 := by
    dsimp only [c1]; linarith
  have hc2 : c2 = (a3 + b3 - lam) * ψ2 := by
    dsimp only [c2]; linarith
  have hpos : 0 < ψ1 → 0 < ψ2 → lam < a1 + b1 → lam < a3 + b3 → 0 < c1 ∧ 0 < c2 := by
    intro hψ1 hψ2 hl1 hl2
    rw [hc1, hc2]
    exact ⟨mul_pos (by linarith) hψ1, mul_pos (by linarith) hψ2⟩
  have hmain :
      c1 * Delta1Plus a1 b1 a2 a3 b3 y1 p1 p3 + c2 * Delta3Plus a1 b1 a2 a3 b3 y3 p1 p3 =
      (c1 * y1 + c2 * y3) - lam * (ψ1 * p1 + ψ2 * p3) := by
    unfold Delta1Plus Delta3Plus detK0 at *
    dsimp only [c1, c2]
    have hD0_ne' : (a1 + a2) * (a2 + a3) - a2 ^ 2 ≠ 0 := hD0_ne
    field_simp [hD0_ne']
    have h1 : lam * ψ1 = -(a2 - b1) * ψ1 + a2 * ψ2 := heig1.symm
    have h2 : lam * ψ2 = a2 * ψ1 - (a2 - b3) * ψ2 := heig2.symm
    calc
      ((a1 + a2) * ψ1 - a2 * ψ2) *
          ((p1 + y1) * ((a1 + a2) * (a2 + a3) - a2 ^ 2) -
            (p1 * (a2 + a3) * (a1 + b1) + a2 * (a3 + b3) * p3)) +
        (-(a2 * ψ1) + ψ2 * (a2 + a3)) *
          (((a1 + a2) * (a2 + a3) - a2 ^ 2) * (p3 + y3) -
            (a2 * p1 * (a1 + b1) + (a1 + a2) * (a3 + b3) * p3))
        = ((a1 + a2) * (a2 + a3) - a2 ^ 2) *
            (((a1 + a2) * ψ1 - a2 * ψ2) * y1 + (-(a2 * ψ1) + ψ2 * (a2 + a3)) * y3 -
              ((-(a2 - b1) * ψ1 + a2 * ψ2) * p1 + (a2 * ψ1 - (a2 - b3) * ψ2) * p3)) := by ring
      _ = ((a1 + a2) * (a2 + a3) - a2 ^ 2) *
            (((a1 + a2) * ψ1 - a2 * ψ2) * y1 + (-(a2 * ψ1) + ψ2 * (a2 + a3)) * y3 -
              lam * (ψ1 * p1 + ψ2 * p3)) := by
            rw [← h1, ← h2]; ring
  exact ⟨hc1, hc2, hpos, hmain⟩

/-- **Theorem 18 (Exact Cooperative Spine-Softening Along the Story-1 Balance Line):**
In Regime II (`b1 < kred`), along `p1 = (a2 (a3 + b3)) / ((a2 + a3)(kred - b1)) * p3`,
`Δ1+ = y1` and `Δ3+ = y3 - (-detK13 / ((a2 + a3)(kred - b1))) * p3`. -/
theorem balance_line_spine_softening_exact {a1 b1 a2 a3 b3 y1 y3 p3 : ℝ}
    (ha1 : 0 < a1) (ha2 : 0 < a2) (ha3 : 0 < a3) (hβ : b1 < kred a2 a3) :
    let p1bal : ℝ := (a2 * (a3 + b3)) / ((a2 + a3) * (kred a2 a3 - b1)) * p3
    Delta1Plus a1 b1 a2 a3 b3 y1 p1bal p3 = y1 ∧
    Delta3Plus a1 b1 a2 a3 b3 y3 p1bal p3 =
      y3 - (-detK13 b1 a2 b3 / ((a2 + a3) * (kred a2 a3 - b1))) * p3 := by
  intro p1bal
  have h23 : 0 < a2 + a3 := by linarith
  have h23_ne : a2 + a3 ≠ 0 := ne_of_gt h23
  have hD0_ne : detK0 a1 a2 a3 ≠ 0 := ne_of_gt (detK0_identities ha1 ha2 ha3).2.2.2
  have hden_ne : (a2 + a3) * (kred a2 a3 - b1) ≠ 0 := by
    have : 0 < (a2 + a3) * (kred a2 a3 - b1) := mul_pos h23 (by linarith)
    exact ne_of_gt this
  have hden_eq : (a2 + a3) * (kred a2 a3 - b1) = a2 * a3 - (a2 + a3) * b1 := by
    unfold kred; field_simp [h23_ne]
  set d1 : ℝ := a2 * a3 - (a2 + a3) * b1 with hd1_def
  set d0 : ℝ := a1 * a2 + a1 * a3 + a2 * a3 with hd0_def
  have hd1 : d1 ≠ 0 := by rw [← hden_eq]; exact hden_ne
  have hD0_eq : detK0 a1 a2 a3 = d0 := (detK0_identities ha1 ha2 ha3).1
  have hd0 : d0 ≠ 0 := by rw [← hD0_eq]; exact hD0_ne
  have h1 : Delta1Plus a1 b1 a2 a3 b3 y1 p1bal p3 = y1 := by
    unfold Delta1Plus
    dsimp only [p1bal]
    rw [hden_eq, hD0_eq]
    field_simp [hd0, hd1]
    rw [hd0_def, hd1_def]
    ring
  have h2 : Delta3Plus a1 b1 a2 a3 b3 y3 p1bal p3 =
      y3 - (-detK13 b1 a2 b3 / ((a2 + a3) * (kred a2 a3 - b1))) * p3 := by
    unfold Delta3Plus detK13
    dsimp only [p1bal]
    rw [hden_eq, hD0_eq]
    field_simp [hd0, hd1]
    rw [hd0_def, hd1_def]
    ring
  exact ⟨h1, h2⟩

/-! ### 8. Exact Rational Witness Theorems (Regimes I, II-A, II-B) -/

/-- Exact stationary `4 × 4` Lyapunov covariance for witness `W_I` (`A Σ + Σ Aᵀ = -b bᵀ`). -/
def sigmaWI : Matrix (Fin 4) (Fin 4) ℝ :=
  !![1227995 / 8235612, 141425 / 915068, 0, 25 / 20797;
     141425 / 915068, 2639275 / 16471224, -25 / 20797, 0;
     0, -25 / 20797, 34495 / 249564, 25990 / 187173;
     25 / 20797, 0, 25990 / 187173, 104485 / 748692]

/-- Exact stationary `4 × 4` Lyapunov covariance for witnesses `W_{II-A}` and `W_{II-B}`. -/
def sigmaWII : Matrix (Fin 4) (Fin 4) ℝ :=
  !![1750697 / 28840938, 1719125 / 28840938, 0, -5 / 32442;
     1719125 / 28840938, 241165 / 4120134, 5 / 32442, 0;
     0, 5 / 32442, 16271 / 227094, 8110 / 113547;
     -5 / 32442, 0, 8110 / 113547, 16171 / 227094]

/-- Vertex displacement `u = -(K^(1,3))⁻¹ D_{kbar} r` for `r = (r1, r3)` on `M_eq^safe`. -/
def vertexU1 (a1 b1 a2 a3 b3 r1 r3 : ℝ) : ℝ :=
  -((a2 - b3) * (a1 + b1) * r1 + a2 * (a3 + b3) * r3) / detK13 b1 a2 b3

/-- Second-floor vertex displacement `u2` on `M_eq^safe`. -/
def vertexU2 (a1 b1 a2 a3 b3 r1 r3 : ℝ) : ℝ :=
  -(a2 * (a1 + b1) * r1 + (a2 - b1) * (a3 + b3) * r3) / detK13 b1 a2 b3

/-- **Theorem 19 (Exact Rational Checks for Regime I Witness `W_I`):**
Verifies the listed exact rational algebraic, cutoff, and Lyapunov checks on `W_I`:
`b3 = 3/5 ≥ 0`, controllability, strict positive-`B` damping, `R1 = 10/21 < 1`, `detK1 < 0`,
`1 < lEff`, `u1_coll = 7/4`, threshold clearance `u_coll = 12 > max(y1, y3, u1_coll)`, exact
stationary Lyapunov equation `A Σ + Σ Aᵀ = -b bᵀ`, and virgin yield ordering
`Sy1 = y1² / (2 Σ₁₁) < y3² / (2 Σ₂₂) = Sy3`. -/
theorem witness_regime1_posB_certified :
    let m1 : ℝ := 1; let m2 : ℝ := 1; let c : ℝ := 18 / 5
    let a1 : ℝ := 1; let b1 : ℝ := 6 / 5; let a2 : ℝ := 2; let a3 : ℝ := 4 / 5
    let b3 : ℝ := 3 / 5
    let y1 : ℝ := 1 / 2; let y3 : ℝ := 5 / 2; let u_coll : ℝ := 12
    let u1_coll : ℝ := ((a1 + b1) * y1) / (b1 - kred a2 a3)
    let A := stateMatrixA m1 m2 c a1 a2 a3
    0 ≤ b3 ∧
    a1 / m1 ≠ a3 / m2 ∧
    (a1 + a2) / m1 < c ^ 2 / 4 ∧
    (a2 + a3) / m2 < c ^ 2 / 4 ∧
    R1 a2 a3 b1 = 10 / 21 ∧ R1 a2 a3 b1 < 1 ∧
    detK1 b1 a2 a3 < 0 ∧ 1 < lEff a1 b1 a2 a3 ∧
    u1_coll = 7 / 4 ∧
    y1 < u_coll ∧ y3 < u_coll ∧ u1_coll < u_coll ∧
    A * sigmaWI + sigmaWI * A.transpose = -inputCovBB ∧
    y1 ^ 2 / (2 * sigmaWI 0 0) < y3 ^ 2 / (2 * sigmaWI 1 1) := by
  refine ⟨?_, ?_, ?_, ?_, ?_, ?_, ?_, ?_, ?_, ?_, ?_, ?_, ?_, ?_⟩
  · norm_num
  · norm_num
  · norm_num
  · norm_num
  · unfold R1 kred; norm_num
  · unfold R1 kred; norm_num
  · unfold detK1; norm_num
  · unfold lEff aeff kred; norm_num
  · unfold kred; norm_num
  · norm_num
  · norm_num
  · unfold kred; norm_num
  · ext i j
    fin_cases i <;> fin_cases j <;>
      simp [stateMatrixA, sigmaWI, inputCovBB, Matrix.transpose_apply,
        Matrix.vecMul, dotProduct, Fin.sum_univ_four] <;>
      norm_num
  · simp [sigmaWI]; norm_num

/-- **Theorem 20 (Exact Rational Checks for Regime II-A Witness `W_{II-A}`):**
Verifies the listed exact rational algebraic, geometric-cutoff, rational positive-definiteness
Perron test (implying `λ_+ < min(kbar1, kbar3)`), `4 × 4` Lyapunov covariance, `Sy1 < Sy3`,
and `S_CS_bot3 > Sy1` checks on `W_{II-A}` (stopping at `S_CS_bot3 > Sy1`; `Lambda_II_low`
and numerical box-covering diagnostics are evaluated separately in `code/verify_dual_frame_dichotomy.py`). -/
theorem witness_regime2A_posB_certified :
    let m1 : ℝ := 1; let m2 : ℝ := 1; let c : ℝ := 7
    let a1 : ℝ := 1; let b1 : ℝ := 19 / 20; let a2 : ℝ := 10
    let a3 : ℝ := 7 / 5; let b3 : ℝ := 6 / 5
    let y1 : ℝ := 7 / 50; let y3 : ℝ := 19 / 50; let u_coll : ℝ := 5 / 2
    let u1s : ℝ := (a2 * y3 - (a1 + b1) * y1) / (a2 - b1)
    let mu : ℝ := a1 + b1
    let A := stateMatrixA m1 m2 c a1 a2 a3
    a1 / m1 ≠ a3 / m2 ∧
    (a1 + a2) / m1 < c ^ 2 / 4 ∧
    (a2 + a3) / m2 < c ^ 2 / 4 ∧
    1 < R1 a2 a3 b1 ∧ 0 < detK1 b1 a2 a3 ∧
    detK3 a1 a2 b3 < 0 ∧ detK13 b1 a2 b3 < 0 ∧
    y1 < u1s ∧
    y1 < vertexU1 a1 b1 a2 a3 b3 y1 y3 ∧ y3 < vertexU2 a1 b1 a2 a3 b3 y1 y3 ∧
    |vertexU1 a1 b1 a2 a3 b3 y1 y3| < u_coll ∧ |vertexU2 a1 b1 a2 a3 b3 y1 y3| < u_coll ∧
    |vertexU1 a1 b1 a2 a3 b3 (-y1) y3| < u_coll ∧ |vertexU2 a1 b1 a2 a3 b3 (-y1) y3| < u_coll ∧
    ((a2 + a3) / a2) * y3 < u_coll ∧
    mu ≤ a3 + b3 ∧ 0 < mu + a2 - b1 ∧ 0 < mu + a2 - b3 ∧
    0 < (mu + a2 - b1) * (mu + a2 - b3) - a2 ^ 2 ∧
    A * sigmaWII + sigmaWII * A.transpose = -inputCovBB ∧
    y1 ^ 2 / (2 * sigmaWII 0 0) < y3 ^ 2 / (2 * sigmaWII 1 1) ∧
    y1 ^ 2 / (2 * sigmaWII 0 0) < (c / (m1 + m2)) * twoVeff1 a1 b1 a2 a3 y1 (u1s - y1) y3 := by
  refine ⟨?_, ?_, ?_, ?_, ?_, ?_, ?_, ?_, ?_, ?_, ?_, ?_, ?_, ?_, ?_, ?_, ?_, ?_, ?_, ?_, ?_, ?_⟩
  · norm_num
  · norm_num
  · norm_num
  · unfold R1 kred; norm_num
  · unfold detK1; norm_num
  · unfold detK3; norm_num
  · unfold detK13; norm_num
  · norm_num
  · unfold vertexU1 detK13; norm_num
  · unfold vertexU2 detK13; norm_num
  · unfold vertexU1 detK13; norm_num
  · unfold vertexU2 detK13; norm_num
  · unfold vertexU1 detK13; norm_num
  · unfold vertexU2 detK13; norm_num
  · norm_num
  · norm_num
  · norm_num
  · norm_num
  · norm_num
  · ext i j
    fin_cases i <;> fin_cases j <;>
      simp [stateMatrixA, sigmaWII, inputCovBB, Matrix.transpose_apply,
        Matrix.vecMul, dotProduct, Fin.sum_univ_four] <;>
      norm_num
  · simp [sigmaWII]; norm_num
  · unfold twoVeff1; simp [sigmaWII]; norm_num

/-- **Theorem 21 (Exact Rational Checks for Regime II-B Witness `W_{II-B}` — Pure Coupled Collapse):**
Verifies the listed exact rational algebraic, geometric-cutoff, rational positive-definiteness
Perron test (implying `λ_+ < min(kbar1, kbar3)`), `4 × 4` Lyapunov covariance, `Sy1 < Sy3`,
and `S_CS_bot3 > Sy1` checks on `W_{II-B}`, where **both** singly yielded frame tangents are
strictly positive definite (`detK1 > 0` and `detK3 > 0`), yet the joint `(1, 3)` tangent is
indefinite (`detK13 < 0`). Stops at `S_CS_bot3 > Sy1` (`Lambda_II_low` and numerical
box-covering diagnostics are evaluated separately in `code/verify_dual_frame_dichotomy.py`). -/
theorem witness_regime2B_posB_certified :
    let m1 : ℝ := 1; let m2 : ℝ := 1; let c : ℝ := 7
    let a1 : ℝ := 1; let b1 : ℝ := 19 / 20; let a2 : ℝ := 10
    let a3 : ℝ := 7 / 5; let b3 : ℝ := 17 / 20
    let y1 : ℝ := 7 / 50; let y3 : ℝ := 19 / 50; let u_coll : ℝ := 5 / 2
    let u1s : ℝ := (a2 * y3 - (a1 + b1) * y1) / (a2 - b1)
    let mu : ℝ := a1 + b1
    let A := stateMatrixA m1 m2 c a1 a2 a3
    a1 / m1 ≠ a3 / m2 ∧
    (a1 + a2) / m1 < c ^ 2 / 4 ∧
    (a2 + a3) / m2 < c ^ 2 / 4 ∧
    1 < R1 a2 a3 b1 ∧ 0 < detK1 b1 a2 a3 ∧
    0 < detK3 a1 a2 b3 ∧ detK13 b1 a2 b3 < 0 ∧
    y1 < u1s ∧
    y1 < vertexU1 a1 b1 a2 a3 b3 y1 y3 ∧ y3 < vertexU2 a1 b1 a2 a3 b3 y1 y3 ∧
    |vertexU1 a1 b1 a2 a3 b3 y1 y3| < u_coll ∧ |vertexU2 a1 b1 a2 a3 b3 y1 y3| < u_coll ∧
    |vertexU1 a1 b1 a2 a3 b3 (-y1) y3| < u_coll ∧ |vertexU2 a1 b1 a2 a3 b3 (-y1) y3| < u_coll ∧
    ((a2 + a3) / a2) * y3 < u_coll ∧
    mu ≤ a3 + b3 ∧ 0 < mu + a2 - b1 ∧ 0 < mu + a2 - b3 ∧
    0 < (mu + a2 - b1) * (mu + a2 - b3) - a2 ^ 2 ∧
    A * sigmaWII + sigmaWII * A.transpose = -inputCovBB ∧
    y1 ^ 2 / (2 * sigmaWII 0 0) < y3 ^ 2 / (2 * sigmaWII 1 1) ∧
    y1 ^ 2 / (2 * sigmaWII 0 0) < (c / (m1 + m2)) * twoVeff1 a1 b1 a2 a3 y1 (u1s - y1) y3 := by
  refine ⟨?_, ?_, ?_, ?_, ?_, ?_, ?_, ?_, ?_, ?_, ?_, ?_, ?_, ?_, ?_, ?_, ?_, ?_, ?_, ?_, ?_, ?_⟩
  · norm_num
  · norm_num
  · norm_num
  · unfold R1 kred; norm_num
  · unfold detK1; norm_num
  · unfold detK3; norm_num
  · unfold detK13; norm_num
  · norm_num
  · unfold vertexU1 detK13; norm_num
  · unfold vertexU2 detK13; norm_num
  · unfold vertexU1 detK13; norm_num
  · unfold vertexU2 detK13; norm_num
  · unfold vertexU1 detK13; norm_num
  · unfold vertexU2 detK13; norm_num
  · norm_num
  · norm_num
  · norm_num
  · norm_num
  · norm_num
  · ext i j
    fin_cases i <;> fin_cases j <;>
      simp [stateMatrixA, sigmaWII, inputCovBB, Matrix.transpose_apply,
        Matrix.vecMul, dotProduct, Fin.sum_univ_four] <;>
      norm_num
  · simp [sigmaWII]; norm_num
  · unfold twoVeff1; simp [sigmaWII]; norm_num

end FirstYieldCollapseClock
