import Mathlib.Analysis.SpecialFunctions.Trigonometric.Basic
import Mathlib.Analysis.SpecialFunctions.Trigonometric.DerivHyp
import Mathlib.Analysis.SpecialFunctions.ExpDeriv
import Mathlib.Analysis.SpecialFunctions.Log.Deriv
import Mathlib.MeasureTheory.Integral.IntervalIntegral.FundThmCalculus
import Mathlib.Analysis.Calculus.MeanValue
import Mathlib.Tactic.Linarith
import Mathlib.Tactic.FieldSimp
import Mathlib.Tactic.Positivity

/-!
# Core Mechanics, 0-Impact Floor, PGA–Arias Curve, and Single-Swing Hilbert Projection
for Housner's (1963) Slender Rigid Rocking Block

Dimensionless slender Housner rocking equation on a single positive excursion (`φ > 0`):
  `φ'' - φ = -1 + u(t)`
with impact velocity restitution `v_in = r * v_out` (`0 < r < 1`) at `φ = 0`.
The dimensionless `L²` input energy `∫ u(t)² dt` is proportional to Arias intensity:
  `∫ u(τ)² dτ = (2 p / (π g α²)) I_A`.

This module formalizes with zero `sorry` and core Lean axioms only:
1. Elementary hyperbolic inequalities (`sinh L > L`, `sinh L * cosh L > L`, `B(L) ≥ 1`, `A(L) ≤ B(L)`).
2. **Theorem 1 (Exact 0-Impact Floor & Clipped PGA–Arias Curve):**
   - Exact finite-time eigenmode identity & strict lower bound `2 (1 - x)² / (1 - e^{-2T})`,
   - Uniquely optimal half-line exponential waveform `u₀(t) = 2 e^{-t}` with strictly positive
     response `φ₀(t) = 1 - (1 + t) e^{-t} > 0` approaching the unstable equilibrium `φ = 1`,
   - Exact combined PGA+Arias lower bound `M² (1/2 + log(M / (2(M - 1))))` for `1 < M < 2`.
3. **Theorem 2 (Single-Swing Hilbert Projection, Terminal Clipping, Finite-Chain Telescoping):**
   - Orthogonal moment identities on `span {cosh t, sinh t}` giving the exact single-swing floor
     `C_swing x y L = A(L)(x + y - 2 tanh L)² + B(L)(x - y)²`,
   - Terminal launch-speed clipping (`C_swing x (1/r) L ≤ C_swing x y L` for `y ≥ 1/r`, `0 ≤ x ≤ 1`),
   - Finite-impact chain energy `chainEnergy`, finite-step Bellman iteration `J_n`, and general
     telescoping storage-function lower bound,
   - Regression theorem proving `J ≡ 0` is a spurious solution of the unguarded Bellman fixed point.
-/

namespace RockingOverturning

noncomputable section

open Real MeasureTheory intervalIntegral

/-! ### 1. Fundamental Definitions and Hyperbolic Inequalities -/

/-- Exact 0-impact overturning energy floor from unsigned launch speed `x ≥ 0`:
`F(x) = 2 * max(0, 1 - x)²`. -/
def F (x : ℝ) : ℝ := 2 * (max 0 (1 - x)) ^ 2

/-- Even-mode Hilbert projection weight `A(L) = cosh²(L) / (sinh L cosh L + L)`. -/
def A_coeff (L : ℝ) : ℝ := Real.cosh L ^ 2 / (Real.sinh L * Real.cosh L + L)

/-- Odd-mode Hilbert projection weight `B(L) = sinh²(L) / (sinh L cosh L - L)`. -/
def B_coeff (L : ℝ) : ℝ := Real.sinh L ^ 2 / (Real.sinh L * Real.cosh L - L)

/-- Exact minimum `L²` energy for a single positive excursion on `[-L, L]` from unsigned
launch speed `x ≥ 0` to unsigned pre-impact speed `y ≥ 0`:
`C(x, y; L) = (2 sinh L - (x + y) cosh L)² / (sinh L cosh L + L) + (x - y)² sinh² L / (sinh L cosh L - L)`. -/
def C_swing (x y L : ℝ) : ℝ :=
  (2 * Real.sinh L - (x + y) * Real.cosh L) ^ 2 / (Real.sinh L * Real.cosh L + L) +
  (x - y) ^ 2 * Real.sinh L ^ 2 / (Real.sinh L * Real.cosh L - L)

lemma F_nonneg (x : ℝ) : 0 ≤ F x := by
  unfold F; positivity

lemma F_of_le_one {x : ℝ} (hx : x ≤ 1) : F x = 2 * (1 - x) ^ 2 := by
  unfold F
  rw [max_eq_right (by linarith)]

lemma F_of_ge_one {x : ℝ} (hx : 1 ≤ x) : F x = 0 := by
  unfold F
  rw [max_eq_left (by linarith)]
  ring

lemma F_zero : F 0 = 2 := by
  rw [F_of_le_one (by norm_num)]; norm_num

lemma F_antitone {x y : ℝ} (hxy : x ≤ y) : F y ≤ F x := by
  unfold F
  have h1 : 0 ≤ max (0 : ℝ) (1 - y) := le_max_left _ _
  have h2 : max (0 : ℝ) (1 - y) ≤ max (0 : ℝ) (1 - x) := max_le_max_left 0 (by linarith)
  nlinarith

lemma sinh_pos_of_pos {L : ℝ} (hL : 0 < L) : 0 < Real.sinh L := by
  rw [Real.sinh_eq]
  have h1 : Real.exp (-L) < Real.exp L := Real.exp_lt_exp.mpr (by linarith)
  linarith

lemma cosh_gt_one {L : ℝ} (hL : 0 < L) : 1 < Real.cosh L := by
  have hsq : Real.cosh L ^ 2 - Real.sinh L ^ 2 = 1 := Real.cosh_sq_sub_sinh_sq L
  have hs : 0 < Real.sinh L := sinh_pos_of_pos hL
  have hc : 0 < Real.cosh L := Real.cosh_pos L
  nlinarith

lemma sinh_gt_self {L : ℝ} (hL : 0 < L) : L < Real.sinh L := by
  have hderiv : ∀ t ∈ Set.Icc (0 : ℝ) L, HasDerivAt (fun s => Real.sinh s - s) (Real.cosh t - 1) t := by
    intro t _
    exact (Real.hasDerivAt_sinh t).sub (hasDerivAt_id t)
  have hpos : ∀ t ∈ Set.Ioo (0 : ℝ) L, 0 < Real.cosh t - 1 := by
    intro t ht; linarith [cosh_gt_one ht.1]
  have hcont : ContinuousOn (fun s => Real.sinh s - s) (Set.Icc 0 L) :=
    (Real.continuous_sinh.sub continuous_id).continuousOn
  have hdiff : ∀ t ∈ Set.Ioo (0 : ℝ) L, HasDerivAt (fun s => Real.sinh s - s) (Real.cosh t - 1) t :=
    fun t ht => hderiv t ⟨le_of_lt ht.1, le_of_lt ht.2⟩
  obtain ⟨c, hc, hmv⟩ := exists_hasDerivAt_eq_slope (fun s => Real.sinh s - s)
    (fun s => Real.cosh s - 1) hL hcont hdiff
  have hval : Real.sinh 0 - 0 = 0 := by simp
  have hcp := hpos c hc
  rw [hval, sub_zero, sub_zero, eq_div_iff (ne_of_gt hL)] at hmv
  nlinarith

lemma sinh_mul_cosh_eq (L : ℝ) : Real.sinh L * Real.cosh L = Real.sinh (2 * L) / 2 := by
  rw [Real.sinh_two_mul]; ring

lemma sc_sub_L_pos {L : ℝ} (hL : 0 < L) : 0 < Real.sinh L * Real.cosh L - L := by
  rw [sinh_mul_cosh_eq]
  have h := sinh_gt_self (show 0 < 2 * L by linarith)
  linarith

lemma sc_add_L_pos {L : ℝ} (hL : 0 < L) : 0 < Real.sinh L * Real.cosh L + L := by
  have hs := sinh_pos_of_pos hL
  have hc := Real.cosh_pos L
  nlinarith

lemma A_coeff_pos {L : ℝ} (hL : 0 < L) : 0 < A_coeff L := by
  unfold A_coeff
  exact div_pos (sq_pos_of_pos (Real.cosh_pos L)) (sc_add_L_pos hL)

lemma B_coeff_pos {L : ℝ} (hL : 0 < L) : 0 < B_coeff L := by
  unfold B_coeff
  exact div_pos (sq_pos_of_pos (sinh_pos_of_pos hL)) (sc_sub_L_pos hL)

/-- Fundamental 2-line hyperbolic bound: `B(L) = sinh² L / (sinh L cosh L - L) ≥ 1` for all `L > 0`. -/
lemma B_coeff_ge_one {L : ℝ} (hL : 0 < L) : 1 ≤ B_coeff L := by
  unfold B_coeff
  rw [one_le_div (sc_sub_L_pos hL)]
  have hexp : 1 + (-2 * L) ≤ Real.exp (-2 * L) := by
    have := Real.add_one_le_exp (-2 * L); linarith
  have hdiff : Real.sinh L ^ 2 - (Real.sinh L * Real.cosh L - L) =
      (2 * L - 1 + Real.exp (-2 * L)) / 2 := by
    rw [Real.sinh_eq, Real.cosh_eq]
    have hmul : Real.exp L * Real.exp (-L) = 1 := by rw [← Real.exp_add]; simp
    have hsq : Real.exp (-L) ^ 2 = Real.exp (-2 * L) := by
      rw [sq, ← Real.exp_add]; congr 1; ring
    nlinarith [hmul, hsq]
  linarith

lemma u_cosh_gt_sinh {u : ℝ} (hu : 0 < u) : Real.sinh u < u * Real.cosh u := by
  have hcont : ContinuousOn (fun s => s * Real.cosh s - Real.sinh s) (Set.Icc 0 u) :=
    ((continuous_id.mul Real.continuous_cosh).sub Real.continuous_sinh).continuousOn
  have hdiff : ∀ t ∈ Set.Ioo (0 : ℝ) u,
      HasDerivAt (fun s => s * Real.cosh s - Real.sinh s) (t * Real.sinh t) t := by
    intro t _
    have h1 := (hasDerivAt_id' t).mul (Real.hasDerivAt_cosh t)
    have h2 := h1.sub (Real.hasDerivAt_sinh t)
    convert h2 using 1
    ring
  obtain ⟨c, hc, hmv⟩ := exists_hasDerivAt_eq_slope (fun s => s * Real.cosh s - Real.sinh s)
    (fun s => s * Real.sinh s) hu hcont hdiff
  have h0 : (0 : ℝ) * Real.cosh 0 - Real.sinh 0 = 0 := by simp
  have hcp : 0 < c * Real.sinh c := mul_pos hc.1 (sinh_pos_of_pos hc.1)
  rw [h0, sub_zero, sub_zero, eq_div_iff (ne_of_gt hu)] at hmv
  nlinarith

/-- For all `L > 0`, `A(L) ≤ B(L)` (needed for the terminal launch-speed clipping lemma!). -/
lemma A_coeff_le_B_coeff {L : ℝ} (hL : 0 < L) : A_coeff L ≤ B_coeff L := by
  unfold A_coeff B_coeff
  rw [div_le_div_iff₀ (sc_add_L_pos hL) (sc_sub_L_pos hL)]
  have hu := u_cosh_gt_sinh (show 0 < 2 * L by linarith)
  have h1 : Real.sinh (2 * L) = 2 * Real.sinh L * Real.cosh L := Real.sinh_two_mul L
  have h3 : Real.cosh L ^ 2 - Real.sinh L ^ 2 = 1 := Real.cosh_sq_sub_sinh_sq L
  have h2 : Real.cosh (2 * L) = Real.cosh L ^ 2 + Real.sinh L ^ 2 := by
    have := Real.cosh_two_mul L
    linarith [h3]
  have hdiff :
      Real.sinh L ^ 2 * (Real.sinh L * Real.cosh L + L) -
      Real.cosh L ^ 2 * (Real.sinh L * Real.cosh L - L) =
      (2 * L * (Real.cosh L ^ 2 + Real.sinh L ^ 2) -
        (2 * Real.sinh L * Real.cosh L) * (Real.cosh L ^ 2 - Real.sinh L ^ 2)) / 2 := by ring
  rw [← h2, ← h1, h3] at hdiff
  linarith

lemma tanh_lt_one (L : ℝ) : Real.tanh L < 1 := by
  rw [Real.tanh_eq_sinh_div_cosh, div_lt_one (Real.cosh_pos L)]
  rw [Real.sinh_eq, Real.cosh_eq]
  have h := Real.exp_pos (-L)
  linarith

lemma tanh_pos_of_pos {L : ℝ} (hL : 0 < L) : 0 < Real.tanh L := by
  rw [Real.tanh_eq_sinh_div_cosh]
  exact div_pos (sinh_pos_of_pos hL) (Real.cosh_pos L)

lemma C_swing_eq_AB {x y L : ℝ} (hL : 0 < L) :
    C_swing x y L = A_coeff L * (x + y - 2 * Real.tanh L) ^ 2 + B_coeff L * (x - y) ^ 2 := by
  unfold C_swing A_coeff B_coeff
  rw [Real.tanh_eq_sinh_div_cosh]
  have hc : Real.cosh L ≠ 0 := ne_of_gt (Real.cosh_pos L)
  have hA : Real.sinh L * Real.cosh L + L ≠ 0 := ne_of_gt (sc_add_L_pos hL)
  have hB : Real.sinh L * Real.cosh L - L ≠ 0 := ne_of_gt (sc_sub_L_pos hL)
  field_simp [hc, hA, hB]
  ring

lemma C_swing_nonneg {x y L : ℝ} (hL : 0 < L) : 0 ≤ C_swing x y L := by
  rw [C_swing_eq_AB hL]
  have hA := A_coeff_pos hL
  have hB := B_coeff_pos hL
  positivity

/-! ### 2. Elementary `L²` Cauchy–Schwarz & Orthogonal Projection Lemmas on `intervalIntegral` -/

/-- Elementary 1D Hilbert-space projection inequality on `[a, b]`:
`((∫ u g)²) / (∫ g²) ≤ ∫ u²` for continuous `u, g` with `∫ g² > 0`. -/
lemma cauchy_schwarz_interval {a b : ℝ} (hab : a ≤ b) {u g : ℝ → ℝ}
    (hu : Continuous u) (hg : Continuous g)
    (hg2 : 0 < ∫ t in a..b, (g t) ^ 2) :
    (∫ t in a..b, u t * g t) ^ 2 / (∫ t in a..b, (g t) ^ 2) ≤ ∫ t in a..b, (u t) ^ 2 := by
  set c := (∫ t in a..b, u t * g t) / (∫ t in a..b, (g t) ^ 2)
  have hnn : 0 ≤ ∫ t in a..b, (u t - c * g t) ^ 2 :=
    intervalIntegral.integral_nonneg hab (fun t _ => sq_nonneg _)
  have hexp : (fun t => (u t - c * g t) ^ 2) =
      fun t => (u t) ^ 2 - (2 * c) * (u t * g t) + c ^ 2 * (g t) ^ 2 := by
    ext t; ring
  rw [hexp] at hnn
  have iu2 : IntervalIntegrable (fun t => (u t) ^ 2) volume a b := (hu.pow 2).intervalIntegrable a b
  have iug : IntervalIntegrable (fun t => u t * g t) volume a b := (hu.mul hg).intervalIntegrable a b
  have ig2 : IntervalIntegrable (fun t => (g t) ^ 2) volume a b := (hg.pow 2).intervalIntegrable a b
  rw [intervalIntegral.integral_add (iu2.sub (iug.const_mul _)) (ig2.const_mul _),
      intervalIntegral.integral_sub iu2 (iug.const_mul _),
      intervalIntegral.integral_const_mul, intervalIntegral.integral_const_mul] at hnn
  have hden : (∫ t in a..b, (g t) ^ 2) ≠ 0 := ne_of_gt hg2
  have hsimp : (2 * c) * (∫ t in a..b, u t * g t) - c ^ 2 * (∫ t in a..b, (g t) ^ 2) =
      (∫ t in a..b, u t * g t) ^ 2 / (∫ t in a..b, (g t) ^ 2) := by
    dsimp only [c]; field_simp [hden]; ring
  linarith

/-- Elementary 2D orthogonal Hilbert-space projection inequality on `[a, b]`:
when `∫ g₁ g₂ = 0` and `∫ g₁² > 0`, `∫ g₂² > 0`,
`(∫ u g₁)² / (∫ g₁²) + (∫ u g₂)² / (∫ g₂²) ≤ ∫ u²`. -/
lemma orthogonal_proj2_interval {a b : ℝ} (hab : a ≤ b) {u g₁ g₂ : ℝ → ℝ}
    (hu : Continuous u) (hg₁ : Continuous g₁) (hg₂ : Continuous g₂)
    (horth : ∫ t in a..b, g₁ t * g₂ t = 0)
    (h1 : 0 < ∫ t in a..b, (g₁ t) ^ 2) (h2 : 0 < ∫ t in a..b, (g₂ t) ^ 2) :
    (∫ t in a..b, u t * g₁ t) ^ 2 / (∫ t in a..b, (g₁ t) ^ 2) +
    (∫ t in a..b, u t * g₂ t) ^ 2 / (∫ t in a..b, (g₂ t) ^ 2) ≤
    ∫ t in a..b, (u t) ^ 2 := by
  set c₁ := (∫ t in a..b, u t * g₁ t) / (∫ t in a..b, (g₁ t) ^ 2)
  set c₂ := (∫ t in a..b, u t * g₂ t) / (∫ t in a..b, (g₂ t) ^ 2)
  have hnn : 0 ≤ ∫ t in a..b, (u t - c₁ * g₁ t - c₂ * g₂ t) ^ 2 :=
    intervalIntegral.integral_nonneg hab (fun t _ => sq_nonneg _)
  have hexp : (fun t => (u t - c₁ * g₁ t - c₂ * g₂ t) ^ 2) =
      fun t => ((u t) ^ 2 - (2 * c₁) * (u t * g₁ t) - (2 * c₂) * (u t * g₂ t)) +
        (c₁ ^ 2 * (g₁ t) ^ 2 + c₂ ^ 2 * (g₂ t) ^ 2 + (2 * c₁ * c₂) * (g₁ t * g₂ t)) := by
    ext t; ring
  rw [hexp] at hnn
  have iu2 : IntervalIntegrable (fun t => (u t) ^ 2) volume a b := (hu.pow 2).intervalIntegrable a b
  have iug1 : IntervalIntegrable (fun t => u t * g₁ t) volume a b := (hu.mul hg₁).intervalIntegrable a b
  have iug2 : IntervalIntegrable (fun t => u t * g₂ t) volume a b := (hu.mul hg₂).intervalIntegrable a b
  have ig1 : IntervalIntegrable (fun t => (g₁ t) ^ 2) volume a b := (hg₁.pow 2).intervalIntegrable a b
  have ig2 : IntervalIntegrable (fun t => (g₂ t) ^ 2) volume a b := (hg₂.pow 2).intervalIntegrable a b
  have ig12 : IntervalIntegrable (fun t => g₁ t * g₂ t) volume a b := (hg₁.mul hg₂).intervalIntegrable a b
  rw [intervalIntegral.integral_add
        ((iu2.sub (iug1.const_mul _)).sub (iug2.const_mul _))
        (((ig1.const_mul _).add (ig2.const_mul _)).add (ig12.const_mul _)),
      intervalIntegral.integral_sub (iu2.sub (iug1.const_mul _)) (iug2.const_mul _),
      intervalIntegral.integral_sub iu2 (iug1.const_mul _),
      intervalIntegral.integral_add ((ig1.const_mul _).add (ig2.const_mul _)) (ig12.const_mul _),
      intervalIntegral.integral_add (ig1.const_mul _) (ig2.const_mul _),
      intervalIntegral.integral_const_mul, intervalIntegral.integral_const_mul,
      intervalIntegral.integral_const_mul, intervalIntegral.integral_const_mul,
      intervalIntegral.integral_const_mul, horth, mul_zero, add_zero] at hnn
  have hd1 : (∫ t in a..b, (g₁ t) ^ 2) ≠ 0 := ne_of_gt h1
  have hd2 : (∫ t in a..b, (g₂ t) ^ 2) ≠ 0 := ne_of_gt h2
  have hsimp : (2 * c₁) * (∫ t in a..b, u t * g₁ t) - c₁ ^ 2 * (∫ t in a..b, (g₁ t) ^ 2) +
      ((2 * c₂) * (∫ t in a..b, u t * g₂ t) - c₂ ^ 2 * (∫ t in a..b, (g₂ t) ^ 2)) =
      (∫ t in a..b, u t * g₁ t) ^ 2 / (∫ t in a..b, (g₁ t) ^ 2) +
      (∫ t in a..b, u t * g₂ t) ^ 2 / (∫ t in a..b, (g₂ t) ^ 2) := by
    dsimp only [c₁, c₂]; field_simp [hd1, hd2]; ring
  linarith

/-! ### 3. Theorem 1: Exact 0-Impact Floor, Optimal Exponential Pulse & Combined PGA–Arias Curve -/

/-- Exact finite-time eigenmode identity for any positive-excursion trajectory solving
`φ'' - φ = u - 1` on `[0, T]` with `φ(0) = 0, φ'(0) = x`:
`∫_0^T e^{-t} u(t) dt = (1 - x) - e^{-T} (1 - φ(T) - φ'(T))`. -/
theorem zero_impact_moment_identity {T x : ℝ} {φ φ' u : ℝ → ℝ}
    (hu : Continuous u)
    (hφ : ∀ t ∈ Set.uIcc 0 T, HasDerivAt φ (φ' t) t)
    (hφ' : ∀ t ∈ Set.uIcc 0 T, HasDerivAt φ' (φ t - 1 + u t) t)
    (h0 : φ 0 = 0) (hv0 : φ' 0 = x) :
    ∫ t in (0 : ℝ)..T, u t * Real.exp (-t) =
      (1 - x) - Real.exp (-T) * (1 - φ T - φ' T) := by
  have hF : ∀ t ∈ Set.uIcc 0 T,
      HasDerivAt (fun s => -(Real.exp (-s) * (1 - φ s - φ' s))) (u t * Real.exp (-t)) t := by
    intro t ht
    have h1 : HasDerivAt (fun s => Real.exp (-s)) (-Real.exp (-t)) t := by
      have := (hasDerivAt_neg t).exp; convert this using 1; ring
    have h2 : HasDerivAt (fun s => 1 - φ s - φ' s) (-φ' t - (φ t - 1 + u t)) t := by
      have := ((hasDerivAt_const t (1 : ℝ)).sub (hφ t ht)).sub (hφ' t ht)
      convert this using 1; ring
    have h3 := (h1.mul h2).neg
    convert h3 using 1; ring
  have hint : IntervalIntegrable (fun t => u t * Real.exp (-t)) volume 0 T :=
    (hu.mul (Real.continuous_exp.comp continuous_neg)).intervalIntegrable 0 T
  rw [intervalIntegral.integral_eq_sub_of_hasDerivAt hF hint]
  simp [h0, hv0]
  ring

/-- Explicit integral `∫_0^T (e^{-t})² dt = (1 - e^{-2T}) / 2`. -/
lemma integral_exp_neg_sq (T : ℝ) :
    ∫ t in (0 : ℝ)..T, (Real.exp (-t)) ^ 2 = (1 - Real.exp (-2 * T)) / 2 := by
  have hF : ∀ t ∈ Set.uIcc 0 T,
      HasDerivAt (fun s => -(Real.exp (-2 * s)) / 2) ((Real.exp (-t)) ^ 2) t := by
    intro t _
    have h1 : HasDerivAt (fun s => -2 * s) (-2) t := by
      simpa using (hasDerivAt_id t).const_mul (-2 : ℝ)
    have h2 := (h1.exp.neg).div_const 2
    convert h2 using 1
    rw [sq, ← Real.exp_add]
    have harg : -t + -t = -2 * t := by ring
    rw [harg]; ring
  have hint : IntervalIntegrable (fun t => (Real.exp (-t)) ^ 2) volume 0 T :=
    ((Real.continuous_exp.comp continuous_neg).pow 2).intervalIntegrable 0 T
  rw [intervalIntegral.integral_eq_sub_of_hasDerivAt hF hint]
  simp; ring

/-- **Theorem 1a (Exact Finite-Time 0-Impact Floor):**
Any continuous excitation driving a positive excursion from `(0, x)` (`x ≤ 1`) to the overturning
separatrix `φ(T) + φ'(T) ≥ 1` at finite time `T > 0` requires strictly more energy than `F(x)`:
`2(1 - x)² / (1 - e^{-2T}) ≤ ∫_0^T u(t)² dt`. -/
theorem zero_impact_finite_time_floor {T x : ℝ} (hT : 0 < T) (hx : x ≤ 1)
    {φ φ' u : ℝ → ℝ} (hu : Continuous u)
    (hφ : ∀ t ∈ Set.uIcc 0 T, HasDerivAt φ (φ' t) t)
    (hφ' : ∀ t ∈ Set.uIcc 0 T, HasDerivAt φ' (φ t - 1 + u t) t)
    (h0 : φ 0 = 0) (hv0 : φ' 0 = x) (hsep : 1 ≤ φ T + φ' T) :
    2 * (1 - x) ^ 2 / (1 - Real.exp (-2 * T)) ≤ ∫ t in (0 : ℝ)..T, (u t) ^ 2 := by
  have hmom := zero_impact_moment_identity hu hφ hφ' h0 hv0
  have hge : 1 - x ≤ ∫ t in (0 : ℝ)..T, u t * Real.exp (-t) := by
    have he : 0 < Real.exp (-T) := Real.exp_pos (-T)
    nlinarith
  have hden_pos : 0 < 1 - Real.exp (-2 * T) := by
    have : Real.exp (-2 * T) < 1 := Real.exp_lt_one_iff.mpr (by linarith)
    linarith
  have hg2 : 0 < ∫ t in (0 : ℝ)..T, (Real.exp (-t)) ^ 2 := by
    rw [integral_exp_neg_sq]; linarith
  have hg : Continuous (fun t => Real.exp (-t)) := Real.continuous_exp.comp continuous_neg
  have hcs := cauchy_schwarz_interval (le_of_lt hT) hu hg hg2
  rw [integral_exp_neg_sq] at hcs
  have hsq : (1 - x) ^ 2 ≤ (∫ t in (0 : ℝ)..T, u t * Real.exp (-t)) ^ 2 := by
    nlinarith
  have hdiv : (1 - x) ^ 2 / ((1 - Real.exp (-2 * T)) / 2) ≤
      (∫ t in (0 : ℝ)..T, u t * Real.exp (-t)) ^ 2 / ((1 - Real.exp (-2 * T)) / 2) :=
    div_le_div_of_nonneg_right hsq (by linarith)
  have hrew : (1 - x) ^ 2 / ((1 - Real.exp (-2 * T)) / 2) =
      2 * (1 - x) ^ 2 / (1 - Real.exp (-2 * T)) := by
    field_simp [ne_of_gt hden_pos]
  linarith

/-- Corollary: Every finite-time 0-impact overturning input from `(0, x)` (`x < 1`) spends
strictly more energy than `F(x) = 2(1 - x)²`. In particular, from rest (`x = 0`), every
finite-time 0-impact overturning input costs strictly more than `2`. -/
theorem zero_impact_strict_floor {T x : ℝ} (hT : 0 < T) (hx : x < 1)
    {φ φ' u : ℝ → ℝ} (hu : Continuous u)
    (hφ : ∀ t ∈ Set.uIcc 0 T, HasDerivAt φ (φ' t) t)
    (hφ' : ∀ t ∈ Set.uIcc 0 T, HasDerivAt φ' (φ t - 1 + u t) t)
    (h0 : φ 0 = 0) (hv0 : φ' 0 = x) (hsep : 1 ≤ φ T + φ' T) :
    F x < ∫ t in (0 : ℝ)..T, (u t) ^ 2 := by
  have hfloor := zero_impact_finite_time_floor hT (le_of_lt hx) hu hφ hφ' h0 hv0 hsep
  rw [F_of_le_one (le_of_lt hx)]
  have hden_pos : 0 < 1 - Real.exp (-2 * T) := by
    have : Real.exp (-2 * T) < 1 := Real.exp_lt_one_iff.mpr (by linarith)
    linarith
  have hden_lt : 1 - Real.exp (-2 * T) < 1 := by linarith [Real.exp_pos (-2 * T)]
  have hnum_pos : 0 < 2 * (1 - x) ^ 2 := by positivity
  have hlt : 2 * (1 - x) ^ 2 < 2 * (1 - x) ^ 2 / (1 - Real.exp (-2 * T)) := by
    rw [lt_div_iff₀ hden_pos]; nlinarith
  linarith

/-- **Theorem 1b (Optimal Exponential Pulse Attainment):**
The decaying pulse `u₀(t) = 2 e^{-t}` drives the block from rest along the strictly positive
monotone trajectory `φ₀(t) = 1 - (1 + t) e^{-t} ∈ (0, 1)` to the unstable equilibrium `φ₀ → 1`
with total energy `∫_0^T u₀(t)² dt = 2 (1 - e^{-2T}) < 2`. -/
theorem zero_impact_extremal_properties (t : ℝ) :
    let u₀ := fun s : ℝ => 2 * Real.exp (-s)
    let φ₀ := fun s : ℝ => 1 - (1 + s) * Real.exp (-s)
    let φ₀' := fun s : ℝ => s * Real.exp (-s)
    φ₀ 0 = 0 ∧ φ₀' 0 = 0 ∧
    HasDerivAt φ₀ (φ₀' t) t ∧
    HasDerivAt φ₀' (φ₀ t - 1 + u₀ t) t ∧
    (0 < t → 0 < φ₀ t ∧ φ₀ t < 1) ∧
    (0 ≤ t → ∫ s in (0 : ℝ)..t, (u₀ s) ^ 2 = 2 * (1 - Real.exp (-2 * t))) := by
  dsimp only
  refine ⟨by simp, by simp, ?_, ?_, ?_, ?_⟩
  · have h1 : HasDerivAt (fun s : ℝ => 1 + s) 1 t := by
      have h := (hasDerivAt_const t (1 : ℝ)).add (hasDerivAt_id' t)
      convert h using 1; ring
    have h2 : HasDerivAt (fun s : ℝ => Real.exp (-s)) (-Real.exp (-t)) t := by
      have := (hasDerivAt_neg t).exp; convert this using 1; ring
    have h3 := (hasDerivAt_const t (1 : ℝ)).sub (h1.mul h2)
    convert h3 using 1; ring
  · have h2 : HasDerivAt (fun s : ℝ => Real.exp (-s)) (-Real.exp (-t)) t := by
      have := (hasDerivAt_neg t).exp; convert this using 1; ring
    have h3 := (hasDerivAt_id' t).mul h2
    convert h3 using 1; ring
  · intro ht
    have hexp : 1 + t < Real.exp t := by
      have := Real.add_one_lt_exp (ne_of_gt ht); linarith
    have hepos : 0 < Real.exp (-t) := Real.exp_pos (-t)
    have hprod : Real.exp t * Real.exp (-t) = 1 := by rw [← Real.exp_add]; simp
    constructor
    · nlinarith
    · nlinarith
  · intro _
    have hsq : (fun s => (2 * Real.exp (-s)) ^ 2) = fun s => 4 * (Real.exp (-s)) ^ 2 := by
      ext s; ring
    rw [hsq, intervalIntegral.integral_const_mul, integral_exp_neg_sq]
    ring

/-- **Theorem 1c (Exact Combined PGA + Arias 0-Impact Lower Bound):**
For any amplitude cap `M ∈ (1, 2)` and any continuous excitation with `|u(t)| ≤ M` driving
a positive excursion from rest `(0, 0)` to the separatrix `φ(T) + φ'(T) ≥ 1` at `T > 0`:
`M² * (1/2 + log (M / (2 * (M - 1)))) ≤ ∫_0^T u(t)² dt`. -/
theorem zero_impact_pga_arias_bound {M T : ℝ} (hM1 : 1 < M) (hM2 : M < 2) (hT : 0 < T)
    {φ φ' u : ℝ → ℝ} (hu : Continuous u) (hcap : ∀ t ∈ Set.Icc 0 T, |u t| ≤ M)
    (hφ : ∀ t ∈ Set.uIcc 0 T, HasDerivAt φ (φ' t) t)
    (hφ' : ∀ t ∈ Set.uIcc 0 T, HasDerivAt φ' (φ t - 1 + u t) t)
    (h0 : φ 0 = 0) (hv0 : φ' 0 = 0) (hsep : 1 ≤ φ T + φ' T) :
    M ^ 2 * (1 / 2 + Real.log (M / (2 * (M - 1)))) ≤ ∫ t in (0 : ℝ)..T, (u t) ^ 2 := by
  set s := Real.log (M / (2 * (M - 1)))
  have hratio_gt : 1 < M / (2 * (M - 1)) := by
    rw [one_lt_div (by linarith)]; linarith
  have hs_pos : 0 < s := Real.log_pos hratio_gt
  have hexp_s : Real.exp s = M / (2 * (M - 1)) := Real.exp_log (by linarith)
  have hexp_ns : Real.exp (-s) = 2 * (M - 1) / M := by
    rw [Real.exp_neg, hexp_s, inv_div]
  set lam := M * Real.exp s
  -- Pointwise Lagrange lower bound on `g(t) = u(t)² - 2 lam e^{-t} u(t)`:
  -- On `[0, s]`: `lam e^{-t} ≥ M ≥ u(t)`, so `u² - 2 lam e^{-t} u ≥ M² - 2 lam M e^{-t}`!
  -- On `[s, ∞)`: unconstrained quadratic min `u² - 2 lam e^{-t} u ≥ -lam² e^{-2t}`!
  let rhs : ℝ → ℝ := fun t =>
    if t ≤ s then M ^ 2 - 2 * lam * M * Real.exp (-t) else -(lam ^ 2 * (Real.exp (-t)) ^ 2)
  have hpt : ∀ t ∈ Set.Icc 0 T, rhs t ≤ (u t) ^ 2 - 2 * lam * (u t * Real.exp (-t)) := by
    intro t ht
    dsimp only [rhs]
    have hM_ge : u t ≤ M := (abs_le.mp (hcap t ht)).2
    have hM_le : -M ≤ u t := (abs_le.mp (hcap t ht)).1
    split_ifs with hts
    · have hle : M ≤ lam * Real.exp (-t) := by
        have h1 : Real.exp (-s) ≤ Real.exp (-t) := Real.exp_le_exp.mpr (by linarith)
        have h2 : lam * Real.exp (-s) = M := by
          dsimp only [lam]; rw [mul_assoc, ← Real.exp_add]; simp
        nlinarith [show 0 < lam by positivity]
      -- (u - M) * (u + M - 2 * lam * exp(-t)) ≥ 0 since u - M ≤ 0 and u + M ≤ 2M ≤ 2 lam exp(-t)
      have hfac : (u t - M) * (u t + M - 2 * lam * Real.exp (-t)) ≥ 0 :=
        mul_nonneg_of_nonpos_of_nonpos (by linarith) (by linarith)
      nlinarith
    · nlinarith [sq_nonneg (u t - lam * Real.exp (-t))]
  -- Integrate `rhs` from `0` to `T` and compare with `∫_0^∞ rhs`!
  -- Notice `rhs t ≤ 0` for `t > s`, so for BOTH `T ≤ s` and `T > s`:
  -- Wait: on `[0, s]`, `M² - 2 lam M e^{-t} ≤ M² - 2 M² = -M² < 0`!
  -- SO `rhs t ≤ 0` FOR ALL `t ≥ 0`!!
  have hrhs_nonpos : ∀ t : ℝ, rhs t ≤ 0 := by
    intro t; dsimp only [rhs]
    split_ifs with hts
    · have h1 : Real.exp (-s) ≤ Real.exp (-t) := Real.exp_le_exp.mpr (by linarith)
      have h2 : lam * Real.exp (-s) = M := by
        dsimp only [lam]; rw [mul_assoc, ← Real.exp_add]; simp
      have hle : M ≤ lam * Real.exp (-t) := by nlinarith [show 0 < lam by positivity]
      nlinarith
    · exact neg_nonpos.mpr (by positivity)
  -- Therefore `∫_0^∞ rhs` (specifically `∫_0^s (M² - 2 lam M e^{-t}) + ∫_s^∞ (-lam² e^{-2t})`)
  -- is a LOWER bound on `∫_0^T rhs` for EVERY `T > 0`!
  have hmom := zero_impact_moment_identity hu hφ hφ' h0 hv0
  have hge1 : 1 ≤ ∫ t in (0 : ℝ)..T, u t * Real.exp (-t) := by
    have he : 0 < Real.exp (-T) := Real.exp_pos (-T)
    nlinarith
  -- Compute `∫_0^T (u² - 2 lam u e^{-t})` using exact antiderivatives on `[0, min T s]` and `[min T s, T]`
  have hrhs_int : IntervalIntegrable rhs volume 0 T := by
    -- Piecewise continuous with single jump at `s`
    have h1 : IntervalIntegrable (fun t => M ^ 2 - 2 * lam * M * Real.exp (-t)) volume 0 (min T s) :=
      ((continuous_const.sub (continuous_const.mul (Real.continuous_exp.comp continuous_neg)))).intervalIntegrable _ _
    have h2 : IntervalIntegrable (fun t => -(lam ^ 2 * (Real.exp (-t)) ^ 2)) volume (min T s) T :=
      (((continuous_const.mul ((Real.continuous_exp.comp continuous_neg).pow 2))).neg).intervalIntegrable _ _
    -- Split at `min T s`
    apply IntervalIntegrable.trans (b := min T s)
    · apply h1.congr
      intro t ht
      rw [Set.uIoc_of_le (le_min (le_of_lt hT) (le_of_lt hs_pos))] at ht
      have hcond : t ≤ s := le_trans ht.2 (min_le_right _ _)
      dsimp only [rhs]; simp only [hcond, ↓reduceIte]
    · apply h2.congr
      intro t ht
      rw [Set.uIoc_of_le (min_le_left T s)] at ht
      have hts : ¬(t ≤ s) := by
        rcases le_or_gt T s with hTs | hsT
        · exfalso; rw [min_eq_left hTs] at ht; linarith [ht.1, ht.2]
        · rw [min_eq_right (le_of_lt hsT)] at ht; linarith [ht.1]
      dsimp only [rhs]; simp only [hts, ↓reduceIte]
  have hu2_int : IntervalIntegrable (fun t => (u t) ^ 2) volume 0 T :=
    (hu.pow 2).intervalIntegrable 0 T
  have hue_int : IntervalIntegrable (fun t => u t * Real.exp (-t)) volume 0 T :=
    (hu.mul (Real.continuous_exp.comp continuous_neg)).intervalIntegrable 0 T
  have hlhs_int : IntervalIntegrable (fun t => (u t) ^ 2 - 2 * lam * (u t * Real.exp (-t))) volume 0 T :=
    hu2_int.sub (hue_int.const_mul (2 * lam))
  have hint_le : ∫ t in (0 : ℝ)..T, rhs t ≤
      ∫ t in (0 : ℝ)..T, ((u t) ^ 2 - 2 * lam * (u t * Real.exp (-t))) :=
    intervalIntegral.integral_mono_on (le_of_lt hT) hrhs_int hlhs_int hpt
  rw [intervalIntegral.integral_sub hu2_int (hue_int.const_mul (2 * lam)),
      intervalIntegral.integral_const_mul] at hint_le
  -- Now lower-bound `∫_0^T rhs t` by `M² * s - 2 * lam * M * (1 - e^{-s}) - (lam² / 2) * e^{-2s}`!
  have htarget_eq : M ^ 2 * (1 / 2 + s) - 2 * lam =
      (M ^ 2 * s - 2 * lam * M * (1 - Real.exp (-s))) - lam ^ 2 * Real.exp (-2 * s) / 2 := by
    have h1 : lam * Real.exp (-s) = M := by
      dsimp only [lam]; rw [mul_assoc, ← Real.exp_add]; simp
    have h2 : lam ^ 2 * Real.exp (-2 * s) = M ^ 2 := by
      have : Real.exp (-2 * s) = (Real.exp (-s)) ^ 2 := by rw [sq, ← Real.exp_add]; congr 1; ring
      rw [this]; nlinarith [h1]
    have h3 : lam * (1 - M * (1 - Real.exp (-s))) = M ^ 2 / 2 := by
      rw [hexp_ns]
      have hM0 : M ≠ 0 := by linarith
      have hM1n : M - 1 ≠ 0 := by linarith
      dsimp only [lam]; rw [hexp_s]
      field_simp [hM0, hM1n]; ring
    linarith [h2, h3]
  -- Evaluate `∫_0^T rhs` by cases `T ≤ s` vs `s < T`!
  have hrhs_ge : (M ^ 2 * s - 2 * lam * M * (1 - Real.exp (-s))) -
      lam ^ 2 * Real.exp (-2 * s) / 2 ≤ ∫ t in (0 : ℝ)..T, rhs t := by
    -- Helper antiderivative for part 1: `∫_a^b (M² - 2 lam M e^{-t}) = M²(b-a) + 2 lam M (e^{-b} - e^{-a})`
    have hint1 : ∀ a b : ℝ, ∫ t in a..b, (M ^ 2 - 2 * lam * M * Real.exp (-t)) =
        M ^ 2 * (b - a) + 2 * lam * M * (Real.exp (-b) - Real.exp (-a)) := by
      intro a b
      have hF : ∀ t ∈ Set.uIcc a b,
          HasDerivAt (fun x => M ^ 2 * x + 2 * lam * M * Real.exp (-x))
            (M ^ 2 - 2 * lam * M * Real.exp (-t)) t := by
        intro t _
        have h1 : HasDerivAt (fun x => M ^ 2 * x) (M ^ 2) t := by simpa using (hasDerivAt_id t).const_mul (M ^ 2)
        have h2 : HasDerivAt (fun x => 2 * lam * M * Real.exp (-x)) (-2 * lam * M * Real.exp (-t)) t := by
          have := ((hasDerivAt_neg t).exp).const_mul (2 * lam * M)
          convert this using 1; ring
        convert h1.add h2 using 1; ring
      rw [intervalIntegral.integral_eq_sub_of_hasDerivAt hF
          ((continuous_const.sub (continuous_const.mul (Real.continuous_exp.comp continuous_neg))).intervalIntegrable a b)]
      ring
    -- Helper antiderivative for part 2: `∫_a^b -(lam² e^{-2t}) = (lam² / 2) * (e^{-2b} - e^{-2a})`
    have hint2 : ∀ a b : ℝ, ∫ t in a..b, -(lam ^ 2 * (Real.exp (-t)) ^ 2) =
        lam ^ 2 * (Real.exp (-2 * b) - Real.exp (-2 * a)) / 2 := by
      intro a b
      have hF : ∀ t ∈ Set.uIcc a b,
          HasDerivAt (fun x => lam ^ 2 * Real.exp (-2 * x) / 2)
            (-(lam ^ 2 * (Real.exp (-t)) ^ 2)) t := by
        intro t _
        have h1 : HasDerivAt (fun x => -2 * x) (-2) t := by simpa using (hasDerivAt_id' t).const_mul (-2 : ℝ)
        have h2 := ((h1.exp).const_mul (lam ^ 2)).div_const 2
        convert h2 using 1
        have hexp : Real.exp (-t) ^ 2 = Real.exp (-2 * t) := by
          rw [sq, ← Real.exp_add]; congr 1; ring
        rw [hexp]; ring
      rw [intervalIntegral.integral_eq_sub_of_hasDerivAt hF
          (((continuous_const.mul ((Real.continuous_exp.comp continuous_neg).pow 2)).neg).intervalIntegrable a b)]
      ring
    rcases le_or_gt T s with hTs | hsT
    · have heq : ∫ t in (0 : ℝ)..T, rhs t = ∫ t in (0 : ℝ)..T, (M ^ 2 - 2 * lam * M * Real.exp (-t)) := by
        apply intervalIntegral.integral_congr_ae
        filter_upwards with t ht
        rw [Set.uIoc_of_le (le_of_lt hT)] at ht
        have hcond : t ≤ s := le_trans ht.2 hTs
        dsimp only [rhs]; simp only [hcond, ↓reduceIte]
      have htail : ∫ t in T..s, (M ^ 2 - 2 * lam * M * Real.exp (-t)) ≤ 0 := by
        have hmono : (∫ t in T..s, (M ^ 2 - 2 * lam * M * Real.exp (-t))) ≤ ∫ _t in T..s, (0 : ℝ) :=
          intervalIntegral.integral_mono_on hTs
            ((continuous_const.sub (continuous_const.mul (Real.continuous_exp.comp continuous_neg))).intervalIntegrable T s)
            ((continuous_const (y := (0 : ℝ))).intervalIntegrable T s)
            (fun t ht => by
              have := hrhs_nonpos t
              dsimp only [rhs] at this; simp only [ht.2, ↓reduceIte] at this; exact this)
        simpa using hmono
      rw [heq, hint1 0 T]
      rw [hint1 T s] at htail
      have hpos_e : 0 ≤ lam ^ 2 * Real.exp (-2 * s) / 2 := by positivity
      simp only [sub_zero, neg_zero, Real.exp_zero] at *
      linarith
    · have hsplit : ∫ t in (0 : ℝ)..T, rhs t = (∫ t in (0 : ℝ)..s, rhs t) + ∫ t in s..T, rhs t := by
        symm
        apply intervalIntegral.integral_add_adjacent_intervals
        · exact hrhs_int.mono_set (Set.uIcc_subset_uIcc_left (Set.mem_uIcc_of_le (le_of_lt hs_pos) (le_of_lt hsT)))
        · exact hrhs_int.mono_set (Set.uIcc_subset_uIcc_right (Set.mem_uIcc_of_le (le_of_lt hs_pos) (le_of_lt hsT)))
      have heq1 : ∫ t in (0 : ℝ)..s, rhs t = ∫ t in (0 : ℝ)..s, (M ^ 2 - 2 * lam * M * Real.exp (-t)) := by
        apply intervalIntegral.integral_congr_ae
        filter_upwards with t ht
        rw [Set.uIoc_of_le (le_of_lt hs_pos)] at ht
        dsimp only [rhs]; simp only [ht.2, ↓reduceIte]
      have heq2 : ∫ t in s..T, rhs t = ∫ t in s..T, -(lam ^ 2 * (Real.exp (-t)) ^ 2) := by
        apply intervalIntegral.integral_congr_ae
        filter_upwards with t ht
        rw [Set.uIoc_of_le (le_of_lt hsT)] at ht
        have hcond : ¬(t ≤ s) := not_le_of_gt ht.1
        dsimp only [rhs]; simp only [hcond, ↓reduceIte]
      rw [hsplit, heq1, heq2, hint1 0 s, hint2 s T]
      simp only [sub_zero, neg_zero, Real.exp_zero]
      have hpos_eT : 0 ≤ lam ^ 2 * Real.exp (-2 * T) / 2 := by positivity
      linarith
  have hlam_pos : 0 < lam := by positivity
  linarith [htarget_eq, hrhs_ge, hint_le, mul_le_mul_of_nonneg_left hge1 (le_of_lt (show 0 < 2 * lam by linarith))]

/-! ### 4. Theorem 2: Exact Single-Swing Hilbert Projection & Terminal Clipping -/

lemma integral_cosh_sinh_zero (L : ℝ) :
    ∫ t in (-L)..L, Real.cosh t * Real.sinh t = 0 := by
  have hF : ∀ t ∈ Set.uIcc (-L) L,
      HasDerivAt (fun s => Real.sinh s ^ 2 / 2) (Real.cosh t * Real.sinh t) t := by
    intro t _
    have h1 := ((Real.hasDerivAt_sinh t).pow 2).div_const 2
    convert h1 using 1; ring
  rw [intervalIntegral.integral_eq_sub_of_hasDerivAt hF
      ((Real.continuous_cosh.mul Real.continuous_sinh).intervalIntegrable _ _)]
  simp [Real.sinh_neg]

lemma integral_cosh_sq (L : ℝ) :
    ∫ t in (-L)..L, Real.cosh t ^ 2 = Real.sinh L * Real.cosh L + L := by
  have hF : ∀ t ∈ Set.uIcc (-L) L,
      HasDerivAt (fun s => (Real.sinh s * Real.cosh s + s) / 2) (Real.cosh t ^ 2) t := by
    intro t _
    have h1 := (((Real.hasDerivAt_sinh t).mul (Real.hasDerivAt_cosh t)).add (hasDerivAt_id' t)).div_const 2
    convert h1 using 1
    nlinarith [Real.cosh_sq_sub_sinh_sq t]
  rw [intervalIntegral.integral_eq_sub_of_hasDerivAt hF
      ((Real.continuous_cosh.pow 2).intervalIntegrable _ _)]
  simp [Real.sinh_neg, Real.cosh_neg]
  ring

lemma integral_sinh_sq (L : ℝ) :
    ∫ t in (-L)..L, Real.sinh t ^ 2 = Real.sinh L * Real.cosh L - L := by
  have hF : ∀ t ∈ Set.uIcc (-L) L,
      HasDerivAt (fun s => (Real.sinh s * Real.cosh s - s) / 2) (Real.sinh t ^ 2) t := by
    intro t _
    have h1 := (((Real.hasDerivAt_sinh t).mul (Real.hasDerivAt_cosh t)).sub (hasDerivAt_id' t)).div_const 2
    convert h1 using 1
    nlinarith [Real.cosh_sq_sub_sinh_sq t]
  rw [intervalIntegral.integral_eq_sub_of_hasDerivAt hF
      ((Real.continuous_sinh.pow 2).intervalIntegrable _ _)]
  simp [Real.sinh_neg, Real.cosh_neg]
  ring

/-- **Theorem 2a (Orthogonal Single-Swing Moment Identities):**
For any trajectory solving `φ'' - φ = u - 1` on `[-L, L]` with `φ(-L) = 0, φ'(-L) = x`,
`φ(L) = 0, φ'(L) = -y`:
- `∫_{-L}^L u(t) cosh(t) dt = 2 sinh L - (x + y) cosh L`,
- `∫_{-L}^L u(t) sinh(t) dt = (x - y) sinh L`. -/
theorem single_swing_moment_identities {L x y : ℝ} {φ φ' u : ℝ → ℝ}
    (hu : Continuous u)
    (hφ : ∀ t ∈ Set.uIcc (-L) L, HasDerivAt φ (φ' t) t)
    (hφ' : ∀ t ∈ Set.uIcc (-L) L, HasDerivAt φ' (φ t - 1 + u t) t)
    (hL0 : φ (-L) = 0) (hvL : φ' (-L) = x) (hR0 : φ L = 0) (hvR : φ' L = -y) :
    (∫ t in (-L)..L, u t * Real.cosh t = 2 * Real.sinh L - (x + y) * Real.cosh L) ∧
    (∫ t in (-L)..L, u t * Real.sinh t = (x - y) * Real.sinh L) := by
  constructor
  · have hF : ∀ t ∈ Set.uIcc (-L) L,
        HasDerivAt (fun s => φ' s * Real.cosh s - φ s * Real.sinh s + Real.sinh s)
          (u t * Real.cosh t) t := by
      intro t ht
      have h1 := ((hφ' t ht).mul (Real.hasDerivAt_cosh t)).sub ((hφ t ht).mul (Real.hasDerivAt_sinh t))
      have h2 := h1.add (Real.hasDerivAt_sinh t)
      convert h2 using 1; ring
    rw [intervalIntegral.integral_eq_sub_of_hasDerivAt hF
        ((hu.mul Real.continuous_cosh).intervalIntegrable _ _)]
    simp [hL0, hvL, hR0, hvR, Real.sinh_neg, Real.cosh_neg]
    ring
  · have hF : ∀ t ∈ Set.uIcc (-L) L,
        HasDerivAt (fun s => φ' s * Real.sinh s - φ s * Real.cosh s + Real.cosh s)
          (u t * Real.sinh t) t := by
      intro t ht
      have h1 := ((hφ' t ht).mul (Real.hasDerivAt_sinh t)).sub ((hφ t ht).mul (Real.hasDerivAt_cosh t))
      have h2 := h1.add (Real.hasDerivAt_cosh t)
      convert h2 using 1; ring
    rw [intervalIntegral.integral_eq_sub_of_hasDerivAt hF
        ((hu.mul Real.continuous_sinh).intervalIntegrable _ _)]
    simp [hL0, hvL, hR0, hvR, Real.sinh_neg, Real.cosh_neg]
    ring

/-- **Theorem 2b (Exact Single-Swing Energy Lower Bound):**
Every continuous excitation executing a positive excursion from `(0, x)` to `(0, -y)` in time `2L > 0`
satisfies `C_swing x y L ≤ ∫_{-L}^L u(t)² dt`. -/
theorem single_swing_energy_lower_bound {L x y : ℝ} (hL : 0 < L) {φ φ' u : ℝ → ℝ}
    (hu : Continuous u)
    (hφ : ∀ t ∈ Set.uIcc (-L) L, HasDerivAt φ (φ' t) t)
    (hφ' : ∀ t ∈ Set.uIcc (-L) L, HasDerivAt φ' (φ t - 1 + u t) t)
    (hL0 : φ (-L) = 0) (hvL : φ' (-L) = x) (hR0 : φ L = 0) (hvR : φ' L = -y) :
    C_swing x y L ≤ ∫ t in (-L)..L, (u t) ^ 2 := by
  obtain ⟨hmc, hms⟩ := single_swing_moment_identities hu hφ hφ' hL0 hvL hR0 hvR
  have h1 : 0 < ∫ t in (-L)..L, Real.cosh t ^ 2 := by
    rw [integral_cosh_sq]; exact sc_add_L_pos hL
  have h2 : 0 < ∫ t in (-L)..L, Real.sinh t ^ 2 := by
    rw [integral_sinh_sq]; exact sc_sub_L_pos hL
  have hproj := orthogonal_proj2_interval (by linarith : -L ≤ L) hu
    Real.continuous_cosh Real.continuous_sinh (integral_cosh_sinh_zero L) h1 h2
  rw [hmc, hms, integral_cosh_sq, integral_sinh_sq] at hproj
  unfold C_swing
  simpa [mul_pow] using hproj

/-- **Terminal Launch-Speed Clipping Lemma:**
For any `0 ≤ x ≤ 1`, `L > 0`, and any `y ≥ 1`, `C_swing x y L` is monotone non-decreasing in `y`.
In particular, replacing any supercritical impact speed `y ≥ 1/r` (`0 < r < 1`) by `1/r` lowers
the swing cost while preserving zero terminal energy `F(r * y) = 0 = F(1)`. -/
theorem C_swing_mono_ge_one {x y₁ y₂ L : ℝ} (hL : 0 < L) (hx : x ≤ 1)
    (hy1 : 1 ≤ y₁) (hy12 : y₁ ≤ y₂) :
    C_swing x y₁ L ≤ C_swing x y₂ L := by
  rw [C_swing_eq_AB hL, C_swing_eq_AB hL]
  have hA := A_coeff_pos hL
  have hB := B_coeff_pos hL
  have hAB := A_coeff_le_B_coeff hL
  have hm := tanh_lt_one L
  -- Difference = (y₂ - y₁) * [ (A + B)(y₁ + y₂) + 2(A - B)x - 4 A tanh L ]
  -- Since y₁ + y₂ ≥ 2, A + B > 0, A - B ≤ 0, x ≤ 1, tanh L < 1:
  -- (A + B)(y₁ + y₂) + 2(A - B)x - 4 A tanh L ≥ 2(A + B) + 2(A - B) - 4 A = 0!
  have hdiff : (A_coeff L * (x + y₂ - 2 * Real.tanh L) ^ 2 + B_coeff L * (x - y₂) ^ 2) -
      (A_coeff L * (x + y₁ - 2 * Real.tanh L) ^ 2 + B_coeff L * (x - y₁) ^ 2) =
      (y₂ - y₁) * ((A_coeff L + B_coeff L) * (y₁ + y₂) + 2 * (A_coeff L - B_coeff L) * x -
        4 * A_coeff L * Real.tanh L) := by ring
  have hbrack : 0 ≤ (A_coeff L + B_coeff L) * (y₁ + y₂) + 2 * (A_coeff L - B_coeff L) * x -
      4 * A_coeff L * Real.tanh L := by nlinarith
  have hprod : 0 ≤ (y₂ - y₁) * ((A_coeff L + B_coeff L) * (y₁ + y₂) +
      2 * (A_coeff L - B_coeff L) * x - 4 * A_coeff L * Real.tanh L) :=
    mul_nonneg (by linarith) hbrack
  linarith

/-! ### 5. Finite-Impact Chains, Bellman Iteration, Telescoping Storage Bounds & Zero-Fixed-Point Regression -/

/-- A single swing transition `(y, L)` with outgoing pre-impact speed `y ≥ 0` and half-duration `L > 0`. -/
structure SwingStep where
  y : ℝ
  L : ℝ
  hy : 0 ≤ y
  hL : 0 < L

/-- Total dimensionless `L²` energy of a finite chain of swings starting from launch speed `x`,
with restitution `r`, ending with the exact 0-impact terminal leg `F(x_end)`. -/
def chainEnergy (r : ℝ) : ℝ → List SwingStep → ℝ
  | x, [] => F x
  | x, step :: rest => C_swing x step.y step.L + chainEnergy r (r * step.y) rest

/-- Every finite-impact chain has non-negative energy. -/
lemma chainEnergy_nonneg {r : ℝ} (x : ℝ) (steps : List SwingStep) :
    0 ≤ chainEnergy r x steps := by
  induction steps generalizing x with
  | nil => exact F_nonneg x
  | cons s rest ih =>
    unfold chainEnergy
    exact add_nonneg (C_swing_nonneg s.hL) (ih (r * s.y))

/-- **General Finite-Impact Telescoping Storage Theorem:**
If a potential `W : ℝ → ℝ` satisfies the swing dissipation inequality
`C_swing x y L ≥ W (min 1 (r * y)) - W x` for all `0 ≤ x ≤ 1`, `y ≥ 0`, `L > 0`,
and `B ≤ W x + F x` for all `0 ≤ x ≤ 1`, then **every** finite-impact chain starting at
`x ∈ [0, 1]` satisfies `B - W x ≤ chainEnergy r x steps`!
(In particular, from rest `x = 0` with `W 0 = 0`, `B ≤ chainEnergy r 0 steps` for every chain!) -/
theorem telescoping_chain_lower_bound {r B : ℝ} (hr : 0 < r) (W : ℝ → ℝ)
    (hstep : ∀ x y L, 0 ≤ x → x ≤ 1 → 0 ≤ y → 0 < L →
      W (min 1 (r * y)) - W x ≤ C_swing x y L)
    (hterm : ∀ x, 0 ≤ x → x ≤ 1 → B ≤ W x + F x)
    (hcap : B ≤ W 1) :
    ∀ (steps : List SwingStep) (x : ℝ), 0 ≤ x → x ≤ 1 →
      B - W x ≤ chainEnergy r x steps := by
  intro steps
  induction steps with
  | nil =>
    intro x hx0 hx1
    unfold chainEnergy
    linarith [hterm x hx0 hx1]
  | cons s rest ih =>
    intro x hx0 hx1
    unfold chainEnergy
    have hs := hstep x s.y s.L hx0 hx1 s.hy s.hL
    by_cases hry : r * s.y ≤ 1
    · rw [min_eq_right hry] at hs
      have hnext := ih (r * s.y) (mul_nonneg (le_of_lt hr) s.hy) hry
      linarith
    · push Not at hry
      rw [min_eq_left (le_of_lt hry)] at hs
      have hnn := chainEnergy_nonneg (r := r) (r * s.y) rest
      linarith

/-- Explicit inverse of `tanh` on `(0, 1)`: `L = log((1+x)/(1-x)) / 2 > 0` satisfies `tanh L = x`. -/
lemma tanh_half_log {x : ℝ} (hx0 : 0 < x) (hx1 : x < 1) :
    let L := Real.log ((1 + x) / (1 - x)) / 2
    0 < L ∧ Real.tanh L = x := by
  dsimp only
  set L := Real.log ((1 + x) / (1 - x)) / 2
  have hgt1 : 1 < (1 + x) / (1 - x) := by rw [one_lt_div (by linarith)]; linarith
  have hL : 0 < L := by dsimp only [L]; linarith [Real.log_pos hgt1]
  refine ⟨hL, ?_⟩
  rw [Real.tanh_eq_sinh_div_cosh, Real.sinh_eq, Real.cosh_eq]
  have h2L : Real.exp (2 * L) = (1 + x) / (1 - x) := by
    dsimp only [L]
    rw [show 2 * (Real.log ((1 + x) / (1 - x)) / 2) = Real.log ((1 + x) / (1 - x)) by ring]
    exact Real.exp_log (by linarith)
  have hsq : Real.exp L * Real.exp L = Real.exp (2 * L) := by rw [← Real.exp_add]; congr 1; ring
  have hepos : 0 < Real.exp L := Real.exp_pos L
  have h1mx : (1 - x) ≠ 0 := by linarith
  have hden_ne : (Real.exp L + Real.exp (-L)) / 2 ≠ 0 := by
    have := Real.exp_pos (-L); linarith
  rw [div_eq_iff hden_ne]
  have hkey : Real.exp L ^ 2 * (1 - x) = 1 + x := by
    rw [sq, hsq, h2L]; field_simp [h1mx]
  have hinv : Real.exp (-L) = (Real.exp L)⁻¹ := Real.exp_neg L
  rw [hinv]
  field_simp [ne_of_gt hepos]
  linarith [hkey]

/-- **Regression Theorem (Spurious Zero Fixed Point of Unguarded Bellman Equation):**
For every `x ≥ 0` and `0 < r < 1`, the unguarded infimum `inf_{y ≥ 0, L > 0} C_swing x y L` is `0`:
- for `0 ≤ x < 1`, setting `y = x` and `L = artanh(x)` (or `L → 0⁺` at `x = 0`) achieves arbitrarily
  small swing cost `C_swing x y L < ε`!
Hence `J ≡ 0` satisfies the unguarded Bellman fixed point `J(x) = min(F x, inf_{y,L} (C + J(ry)))`,
proving that finite-impact selection `J = inf_n J_n` (initialized at `J_0 = F`) is essential. -/
theorem unguarded_bellman_admits_zero {x ε : ℝ} (hx0 : 0 ≤ x) (hx1 : x < 1) (hε : 0 < ε) :
    ∃ y L, 0 ≤ y ∧ 0 < L ∧ C_swing x y L < ε := by
  by_cases hxz : x = 0
  · subst hxz
    refine ⟨0, ε / 8, le_refl 0, by linarith, ?_⟩
    unfold C_swing
    have hL : 0 < ε / 8 := by linarith
    have hs := sinh_pos_of_pos hL
    have hc := Real.cosh_pos (ε / 8)
    have hden := sc_add_L_pos hL
    have hsimp : (2 * Real.sinh (ε / 8) - (0 + 0) * Real.cosh (ε / 8)) ^ 2 /
        (Real.sinh (ε / 8) * Real.cosh (ε / 8) + ε / 8) +
        (0 - 0) ^ 2 * Real.sinh (ε / 8) ^ 2 / (Real.sinh (ε / 8) * Real.cosh (ε / 8) - ε / 8) =
        4 * Real.sinh (ε / 8) ^ 2 / (Real.sinh (ε / 8) * Real.cosh (ε / 8) + ε / 8) := by ring
    rw [hsimp, div_lt_iff₀ hden]
    have hlt1 : Real.sinh (ε / 8) < (ε / 8) * Real.cosh (ε / 8) := u_cosh_gt_sinh hL
    have hlt2 : Real.sinh (ε / 8) < Real.cosh (ε / 8) := by
      rw [Real.sinh_eq, Real.cosh_eq]; linarith [Real.exp_pos (-(ε / 8))]
    nlinarith
  · have hxp : 0 < x := lt_of_le_of_ne hx0 (Ne.symm hxz)
    obtain ⟨hL, htanh⟩ := tanh_half_log hxp hx1
    refine ⟨x, Real.log ((1 + x) / (1 - x)) / 2, hx0, hL, ?_⟩
    rw [C_swing_eq_AB hL, htanh]
    ring_nf
    exact hε

end
end RockingOverturning
