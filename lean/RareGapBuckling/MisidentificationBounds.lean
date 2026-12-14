import RareGapBuckling.PadContraction
import Mathlib.Analysis.Real.Pi.Bounds
import Mathlib.Data.Finset.Lattice.Fold
import Mathlib.Data.Fintype.BigOperators
import Mathlib.Tactic.Linarith
import Mathlib.Tactic.FieldSimp
import Mathlib.Tactic.Ring
import Mathlib.Tactic.Positivity

/-!
# Deterministic Effective-Length Comparison and Proposition 1 Exponential Decay Bound

Formalizes the deterministic comparison inequality (Section 6) and the exact spread identity
and exponential decay bound of Proposition 1 in
*Rare-Gap Buckling in Intermittently Supported Members*:
1. **Deterministic effective-length comparison (Section 6):**
   For any finite `N ≥ 1`, `B ≥ 0`, bay gaps `G_i`, and outward compliances `C_i± ∈ [C_min, C_max]`,
   setting `L_i = G_i + B(C_i⁻ + C_i⁺)` yields
   `2 B C_min ≤ max_i L_i - max_i G_i ≤ 2 B C_max`.
2. **Exact dimensionless rotational compliance spread identity (Proposition 1):**
   `B β (C_max(a) - C_min) = (2 + sin(2z) - cos(2z) - e^{-2z}) / (cosh(2z) + cos(2z) - 2)`
   for `z = β a > 0`, proving `C_min < C_max(a)` strictly for ALL `a > 0`.
3. **Explicit `O(e^{-2z})` exponential decay bound (Proposition 1):**
   For every `z = β a ≥ 1`,
   `0 < B β (C_max(a) - C_min) ≤ 56 * e^{-2z}` (in fact `≤ 42 * e^{-2z}` via Taylor lower bound
   `e² > 36/5`), driving the deterministic misidentification ceiling
   `1 - exp(-2 λ B (C_max(a) - C_min))` to `0` at rate `O(e^{-2 β a})`.
-/

namespace RareGapBuckling

noncomputable section

open Real

/-! ### 1. Deterministic Comparison `2 B C_min ≤ max_i L_i - max_i G_i ≤ 2 B C_max` -/

/-- **Deterministic Effective-Length Comparison (Section 6):**
For any finite number of bays `N ≥ 1` (`NeZero N`), `B ≥ 0`, arbitrary gaps `G : Fin N → ℝ`,
and outward compliances `Cm Cp : Fin N → ℝ` bounded in `[C_min, C_max]`,
`2 B C_min ≤ max_i (G_i + B(Cm_i + Cp_i)) - max_i G_i ≤ 2 B C_max`. -/
theorem deterministic_max_L_sub_max_G {N : ℕ} [NeZero N] {B C_min C_max : ℝ} (hB : 0 ≤ B)
    (G Cm Cp : Fin N → ℝ)
    (hCm : ∀ i, C_min ≤ Cm i ∧ Cm i ≤ C_max)
    (hCp : ∀ i, C_min ≤ Cp i ∧ Cp i ≤ C_max) :
    let L : Fin N → ℝ := fun i => G i + B * (Cm i + Cp i)
    let maxG : ℝ := Finset.univ.sup' Finset.univ_nonempty G
    let maxL : ℝ := Finset.univ.sup' Finset.univ_nonempty L
    2 * B * C_min ≤ maxL - maxG ∧ maxL - maxG ≤ 2 * B * C_max := by
  intro L maxG maxL
  have hpoint : ∀ i : Fin N, G i + 2 * B * C_min ≤ L i ∧ L i ≤ G i + 2 * B * C_max := by
    intro i
    change G i + 2 * B * C_min ≤ G i + B * (Cm i + Cp i) ∧
      G i + B * (Cm i + Cp i) ≤ G i + 2 * B * C_max
    constructor
    · nlinarith [(hCm i).1, (hCp i).1]
    · nlinarith [(hCm i).2, (hCp i).2]
  constructor
  · -- Lower bound: maxG + 2 B C_min ≤ maxL
    have hle : maxG ≤ maxL - 2 * B * C_min := by
      refine Finset.sup'_le Finset.univ_nonempty G ?_
      intro i hi
      have hLi : L i ≤ maxL := Finset.le_sup' L hi
      linarith [(hpoint i).1]
    linarith
  · -- Upper bound: maxL ≤ maxG + 2 B C_max
    have hle : maxL ≤ maxG + 2 * B * C_max := by
      refine Finset.sup'_le Finset.univ_nonempty L ?_
      intro i hi
      have hGi : G i ≤ maxG := Finset.le_sup' G hi
      linarith [(hpoint i).2]
    linarith

/-! ### 2. Exact Rotational Compliance Spread Identity & Strict Positivity (Proposition 1) -/

/-- Continuous-Winkler minimum rotational end compliance `C_min = 1 / (B β)` (eq. (1.6)). -/
def C_min_comp (B β : ℝ) : ℝ := 1 / (B * β)

/-- Single-pad free-end maximum rotational end compliance (eq. (1.6)):
`C_max(B, β, a) = (sinh(2 β a) + sin(2 β a)) / (2 B β (sinh²(β a) - sin²(β a)))`. -/
def C_max_comp (B β a : ℝ) : ℝ :=
  (Real.sinh (2 * (β * a)) + Real.sin (2 * (β * a))) / (2 * B * β * D_minus (β * a))

/-- **Exact Dimensionless Spread Identity (Proposition 1):**
With `z = β a > 0`,
`B β (C_max(a) - C_min) = (2 + sin(2z) - cos(2z) - e^{-2z}) / (cosh(2z) + cos(2z) - 2)`. -/
theorem compliance_spread_identity {B β a : ℝ} (hB : 0 < B) (hβ : 0 < β) (ha : 0 < a) :
    let z := β * a
    B * β * (C_max_comp B β a - C_min_comp B β) =
      (2 + Real.sin (2 * z) - Real.cos (2 * z) - Real.exp (-(2 * z))) /
        (Real.cosh (2 * z) + Real.cos (2 * z) - 2) := by
  intro z
  have hz : 0 < z := mul_pos hβ ha
  have hDm_pos : 0 < D_minus z := D_minus_pos hz
  have hden_eq : 2 * D_minus z = Real.cosh (2 * z) + Real.cos (2 * z) - 2 := by
    rw [D_minus_double_angle]; ring
  have hden_ne : Real.cosh (2 * z) + Real.cos (2 * z) - 2 ≠ 0 := by
    rw [← hden_eq]; linarith
  have hB' : B ≠ 0 := ne_of_gt hB
  have hβ' : β ≠ 0 := ne_of_gt hβ
  have hDm' : D_minus z ≠ 0 := ne_of_gt hDm_pos
  have hexp : Real.sinh (2 * z) - Real.cosh (2 * z) = -Real.exp (-(2 * z)) := by
    rw [Real.sinh_eq, Real.cosh_eq]; ring
  unfold C_max_comp C_min_comp
  change B * β * ((Real.sinh (2 * z) + Real.sin (2 * z)) / (2 * B * β * D_minus z) - 1 / (B * β)) = _
  rw [show 2 * B * β * D_minus z = B * β * (2 * D_minus z) by ring, hden_eq]
  field_simp [hB', hβ', hden_ne]
  linarith

/-- Helper: elementary exponential Taylor lower bound `1 + x + x²/2 + x³/6 ≤ exp x` for `x ≥ 0`. -/
private lemma exp_ge_cubic {x : ℝ} (hx : 0 ≤ x) :
    1 + x + x ^ 2 / 2 + x ^ 3 / 6 ≤ Real.exp x := by
  have h := Real.sum_le_exp_of_nonneg hx 4
  simp [Finset.sum_range_succ, Nat.factorial] at h
  linarith

/-- Helper: sharper Taylor lower bound `e² > 36 / 5 = 7.2`. -/
private lemma exp_two_gt : (36 / 5 : ℝ) < Real.exp 2 := by
  have h := Real.sum_le_exp_of_nonneg (by norm_num : (0 : ℝ) ≤ 2) 6
  simp [Finset.sum_range_succ, Nat.factorial] at h
  linarith

/-- Numerator positivity: `0 < 2 + sin t - cos t - e^{-t}` for EVERY `t > 0`. -/
theorem spread_num_pos {t : ℝ} (ht : 0 < t) :
    0 < 2 + Real.sin t - Real.cos t - Real.exp (-t) := by
  by_cases hsmall : t ≤ Real.pi / 2
  · have hsin : 0 < Real.sin t := Real.sin_pos_of_pos_of_lt_pi ht (by linarith [Real.pi_pos])
    have hcos : Real.cos t ≤ 1 := Real.cos_le_one t
    have hexp : Real.exp (-t) < 1 := Real.exp_lt_one_iff.mpr (by linarith)
    linarith
  · push Not at hsmall
    -- For t > π/2 > 3/2: exp(t) > 4 ⇒ exp(-t) < 1/4, and |sin t - cos t| ≤ √2 < 3/2
    have hpi : (3 : ℝ) < Real.pi := Real.pi_gt_three
    have ht32 : (3 / 2 : ℝ) < t := by linarith
    have hexp_ge : 1 + t + t ^ 2 / 2 + t ^ 3 / 6 ≤ Real.exp t := exp_ge_cubic (le_of_lt ht)
    have hexp_gt4 : (4 : ℝ) < Real.exp t := by
      have hcubic : (4 : ℝ) < 1 + t + t ^ 2 / 2 + t ^ 3 / 6 := by nlinarith
      linarith
    have hexp_neg : Real.exp (-t) < 1 / 4 := by
      rw [Real.exp_neg, inv_lt_comm₀ (Real.exp_pos t) (by norm_num)]
      linarith
    have hsc_sq : (Real.sin t - Real.cos t) ^ 2 ≤ 2 := by
      have h1 : Real.sin t ^ 2 + Real.cos t ^ 2 = 1 := Real.sin_sq_add_cos_sq t
      have h2 : 0 ≤ (Real.sin t + Real.cos t) ^ 2 := sq_nonneg _
      nlinarith
    have hsc_ge : -(3 / 2 : ℝ) < Real.sin t - Real.cos t := by nlinarith
    linarith

/-- Strict inequality `C_min < C_max(a)` for EVERY `B > 0, β > 0, a > 0` (Lemma 2.2(4)). -/
theorem C_min_lt_C_max {B β a : ℝ} (hB : 0 < B) (hβ : 0 < β) (ha : 0 < a) :
    C_min_comp B β < C_max_comp B β a := by
  have hz : 0 < β * a := mul_pos hβ ha
  have hid := compliance_spread_identity hB hβ ha
  dsimp only at hid
  have hden_pos : 0 < Real.cosh (2 * (β * a)) + Real.cos (2 * (β * a)) - 2 := by
    have := D_minus_pos hz
    rw [D_minus_double_angle] at this
    linarith
  have hnum_pos : 0 < 2 + Real.sin (2 * (β * a)) - Real.cos (2 * (β * a)) - Real.exp (-(2 * (β * a))) :=
    spread_num_pos (by linarith)
  have hprod_pos : 0 < B * β * (C_max_comp B β a - C_min_comp B β) := by
    rw [hid]; exact div_pos hnum_pos hden_pos
  have hBβ : 0 < B * β := mul_pos hB hβ
  have hsub : 0 < C_max_comp B β a - C_min_comp B β := (mul_pos_iff_of_pos_left hBβ).mp hprod_pos
  linarith

/-! ### 3. Proposition 1 Explicit `O(e^{-2z})` Exponential Decay Bound -/

/-- **Proposition 1 Exponential Decay Bound:**
For every `B > 0, β > 0, a > 0` with `z = β a ≥ 1`,
`0 < B β (C_max(a) - C_min) ≤ 42 * e^{-2z}` (explicit `O(e^{-2 β a})` decay!). -/
theorem compliance_spread_exp_decay {B β a : ℝ} (hB : 0 < B) (hβ : 0 < β) (ha : 0 < a)
    (hz1 : 1 ≤ β * a) :
    let z := β * a
    0 < B * β * (C_max_comp B β a - C_min_comp B β) ∧
    B * β * (C_max_comp B β a - C_min_comp B β) ≤ 42 * Real.exp (-(2 * z)) := by
  intro z
  have hid := compliance_spread_identity hB hβ ha
  dsimp only at hid
  have hz_pos : 0 < z := mul_pos hβ ha
  have hden_pos : 0 < Real.cosh (2 * z) + Real.cos (2 * z) - 2 := by
    have := D_minus_pos hz_pos
    rw [D_minus_double_angle] at this
    linarith
  have hnum_pos : 0 < 2 + Real.sin (2 * z) - Real.cos (2 * z) - Real.exp (-(2 * z)) :=
    spread_num_pos (by linarith)
  constructor
  · rw [hid]; exact div_pos hnum_pos hden_pos
  · rw [hid]
    -- Numerator upper bound: 2 + sin(2z) - cos(2z) - e^{-2z} ≤ 2 + 3/2 = 7/2
    have hsc_le : Real.sin (2 * z) - Real.cos (2 * z) ≤ 3 / 2 := by
      have h1 : Real.sin (2 * z) ^ 2 + Real.cos (2 * z) ^ 2 = 1 := Real.sin_sq_add_cos_sq (2 * z)
      have h2 : 0 ≤ (Real.sin (2 * z) + Real.cos (2 * z)) ^ 2 := sq_nonneg _
      nlinarith
    have hnum_le : 2 + Real.sin (2 * z) - Real.cos (2 * z) - Real.exp (-(2 * z)) ≤ 7 / 2 := by
      linarith [Real.exp_pos (-(2 * z))]
    -- Denominator lower bound: cosh(2z) + cos(2z) - 2 ≥ (1/12) e^{2z} for z ≥ 1
    have hexp2z_ge : (36 / 5 : ℝ) < Real.exp (2 * z) := by
      have hle : Real.exp 2 ≤ Real.exp (2 * z) := Real.exp_le_exp.mpr (by linarith)
      linarith [exp_two_gt]
    have hden_ge : (1 / 12 : ℝ) * Real.exp (2 * z) ≤ Real.cosh (2 * z) + Real.cos (2 * z) - 2 := by
      rw [Real.cosh_eq]
      have hcos : -1 ≤ Real.cos (2 * z) := Real.neg_one_le_cos (2 * z)
      have hexp_neg : 0 < Real.exp (-(2 * z)) := Real.exp_pos _
      linarith
    have hdiv1 :
        (2 + Real.sin (2 * z) - Real.cos (2 * z) - Real.exp (-(2 * z))) /
          (Real.cosh (2 * z) + Real.cos (2 * z) - 2) ≤
        (7 / 2 : ℝ) / ((1 / 12 : ℝ) * Real.exp (2 * z)) := by
      refine div_le_div₀ (by norm_num) hnum_le (by positivity) hden_ge
    have hsimp : (7 / 2 : ℝ) / ((1 / 12 : ℝ) * Real.exp (2 * z)) = 42 * Real.exp (-(2 * z)) := by
      rw [Real.exp_neg]
      have he : Real.exp (2 * z) ≠ 0 := ne_of_gt (Real.exp_pos _)
      field_simp [he]; ring
    linarith

/-- **Proposition 1 Misidentification Pointwise Bound (eq. (1.19)):**
If `0 ≤ E_plus ≤ e^Δ - 1` (where `Δ = 2 λ B (C_max(a) - C_min) ≥ 0`), then
`1 - 1 / (1 + E_plus) ≤ 1 - e^{-Δ} ≤ Δ`. -/
theorem misid_pointwise_upper {Δ E_plus : ℝ} (_hΔ : 0 ≤ Δ) (hE0 : 0 ≤ E_plus)
    (hE : E_plus ≤ Real.exp Δ - 1) :
    1 - 1 / (1 + E_plus) ≤ 1 - Real.exp (-Δ) ∧ 1 - Real.exp (-Δ) ≤ Δ := by
  have h1E : 0 < 1 + E_plus := by linarith
  have hexp : 0 < Real.exp Δ := Real.exp_pos Δ
  constructor
  · have hle : 1 + E_plus ≤ Real.exp Δ := by linarith
    have hinv : Real.exp (-Δ) ≤ 1 / (1 + E_plus) := by
      rw [Real.exp_neg, one_div]
      exact inv_anti₀ h1E hle
    linarith
  · have hlin := Real.add_one_le_exp (-Δ)
    linarith

end

end RareGapBuckling
