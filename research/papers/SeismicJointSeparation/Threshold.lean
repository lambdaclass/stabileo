import SeismicJointSeparation.Bump
import Mathlib.Analysis.SpecialFunctions.Complex.Arg
import Mathlib.Analysis.SpecialFunctions.Trigonometric.Basic

/-!
# Dilation Monotonicity, Analytic `δ = 2` SRSS Witness, EC8 `0.7`-SRSS Violation, and Third-Harmonic Cancellation

Formalizes the threshold and multi-harmonic structural results of Paper 17
(*Sharp Bounds on Seismic Separation under a Common Response-Spectrum Constraint*):
- Exact causal dilation scaling identity (`dilation_identity`, `dilation_norm_le`, `dilation_at_zero`),
- Elementary analytic full-spectrum SRSS witness at `δ = 2` (`analytic_witness_delta2`),
  proving `M_∞(2) ≥ 6 / √17 > √2` with strict uniform full-spectrum feasibility `< 1`,
- Exact single-tone EC8 `0.7`-SRSS violation at `δ = 1` (`midpoint_beats_ec8_0p7`),
- Theorem 5A third-harmonic cancellation supremum (`third_harmonic_bound_general`,
  `third_harmonic_sup_eq`) and strict dominance over `B₃(1/4)` (`third_harmonic_beats_B3`).
-/

namespace SeismicJointSeparation

noncomputable section

open Real Complex MeasureTheory Filter Topology

/-! ### Dilation Scaling Identity and Monotonicity -/

/-- Causal time-dilation rescaling `g(t) = c e^{(c - 1) t} f(c t)`. -/
def dilate (c : ℝ) (f : ℝ → ℂ) (t : ℝ) : ℂ :=
  ((c * Real.exp ((c - 1) * t) : ℝ) : ℂ) * f (c * t)

/-- Exact dilation scaling identity for the causal envelope operator:
for every `c > 0`, `η : ℝ`, and `t : ℝ`,
`K (c * η) (dilate c f) t = e^{(c - 1) t} K η f (c t)`. -/
theorem dilation_identity {c : ℝ} (hc : 0 < c) (eta : ℝ) (f : ℝ → ℂ) (t : ℝ) :
    K (c * eta) (dilate c f) t = ((Real.exp ((c - 1) * t) : ℝ) : ℂ) * K eta f (c * t) := by
  rw [K_eq_ker, K_eq_ker]
  have hrew : (fun u : ℝ => ker (c * eta) u * dilate c f (t - u)) =
      fun u : ℝ => ((Real.exp ((c - 1) * t) : ℝ) : ℂ) * (c : ℂ) *
        (ker eta (c * u) * f (c * t - c * u)) := by
    ext u
    unfold ker dilate
    push_cast
    have hmul_exp : Complex.exp (-(1 + Complex.I * ((c : ℂ) * (eta : ℂ))) * (u : ℂ)) *
        Complex.exp (((c : ℂ) - 1) * ((t : ℂ) - (u : ℂ))) =
        Complex.exp (((c : ℂ) - 1) * (t : ℂ)) *
        Complex.exp (-(1 + Complex.I * (eta : ℂ)) * ((c : ℂ) * (u : ℂ))) := by
      rw [← Complex.exp_add, ← Complex.exp_add]
      congr 1
      ring
    have harg : c * (t - u) = c * t - c * u := by ring
    rw [harg]
    calc Complex.exp (-(1 + Complex.I * ((c : ℂ) * (eta : ℂ))) * (u : ℂ)) *
          ((c : ℂ) * Complex.exp (((c : ℂ) - 1) * ((t : ℂ) - (u : ℂ))) * f (c * t - c * u))
        = (c : ℂ) * (Complex.exp (-(1 + Complex.I * ((c : ℂ) * (eta : ℂ))) * (u : ℂ)) *
            Complex.exp (((c : ℂ) - 1) * ((t : ℂ) - (u : ℂ)))) * f (c * t - c * u) := by ring
      _ = (c : ℂ) * (Complex.exp (((c : ℂ) - 1) * (t : ℂ)) *
            Complex.exp (-(1 + Complex.I * (eta : ℂ)) * ((c : ℂ) * (u : ℂ)))) * f (c * t - c * u) := by
          rw [hmul_exp]
      _ = Complex.exp (((c : ℂ) - 1) * (t : ℂ)) * (c : ℂ) *
            (Complex.exp (-(1 + Complex.I * (eta : ℂ)) * ((c : ℂ) * (u : ℂ))) * f (c * t - c * u)) := by
          ring
  rw [hrew, integral_const_mul]
  have hscale : ∫ u in Set.Ioi (0 : ℝ), ker eta (c * u) * f (c * t - c * u) =
      ((c⁻¹ : ℝ) : ℂ) * ∫ v in Set.Ioi (0 : ℝ), ker eta v * f (c * t - v) := by
    rw [← integral_indicator measurableSet_Ioi, ← integral_indicator measurableSet_Ioi]
    have hcomp : (fun u : ℝ => Set.indicator (Set.Ioi (0 : ℝ)) (fun u => ker eta (c * u) * f (c * t - c * u)) u) =
        fun u : ℝ => (Set.indicator (Set.Ioi (0 : ℝ)) (fun v => ker eta v * f (c * t - v))) (c * u) := by
      ext u
      by_cases hu : 0 < u
      · have hcu : 0 < c * u := mul_pos hc hu
        simp [Set.indicator_of_mem, hu, hcu]
      · have hcu : ¬ (0 < c * u) := fun h => hu (pos_of_mul_pos_right h (le_of_lt hc))
        simp [Set.indicator_of_notMem, hu, hcu]
    rw [hcomp, Measure.integral_comp_mul_left (fun v => Set.indicator (Set.Ioi (0 : ℝ))
      (fun v => ker eta v * f (c * t - v)) v) c]
    rw [abs_of_pos (inv_pos.mpr hc), Complex.real_smul]
  rw [hscale]
  have hne : (c : ℂ) ≠ 0 := Complex.ofReal_ne_zero.mpr (ne_of_gt hc)
  push_cast
  field_simp [hne]

/-- Dilation preserves past spectral bounds for all `c ≥ 1` and `t ≤ 0`. -/
theorem dilation_norm_le {c : ℝ} (hc : 1 ≤ c) (eta : ℝ) (f : ℝ → ℂ) {t : ℝ} (ht : t ≤ 0) :
    ‖K (c * eta) (dilate c f) t‖ ≤ ‖K eta f (c * t)‖ := by
  rw [dilation_identity (by linarith) eta f t, norm_mul, Complex.norm_real, Real.norm_eq_abs,
    abs_of_pos (Real.exp_pos _)]
  have hexp : Real.exp ((c - 1) * t) ≤ 1 :=
    Real.exp_le_one_iff.mpr (mul_nonpos_of_nonneg_of_nonpos (by linarith) ht)
  exact mul_le_of_le_one_left (norm_nonneg _) hexp

/-- Dilation leaves the `t = 0` response strictly invariant. -/
theorem dilation_at_zero {c : ℝ} (hc : 0 < c) (eta : ℝ) (f : ℝ → ℂ) :
    K (c * eta) (dilate c f) 0 = K eta f 0 := by
  rw [dilation_identity hc eta f 0]
  simp

/-! ### Elementary Analytic Full-Spectrum SRSS Witness at `δ = 2` -/

/-- Analytic single-cosine full-spectrum SRSS witness at `δ = 2`:
`f_witness α t = (3/4) (e^{i(2t + α)} + e^{-i(2t + α)}) = (3/2) cos(2t + α)`. -/
def f_witness (α : ℝ) (t : ℝ) : ℂ :=
  (3 / 4 : ℂ) * (Complex.exp (Complex.I * (2 * (t : ℂ) + (α : ℂ))) +
    Complex.exp (-Complex.I * (2 * (t : ℂ) + (α : ℂ))))

lemma f_witness_eq_cos (α t : ℝ) :
    f_witness α t = (3 / 2 : ℂ) * Complex.cos (2 * (t : ℂ) + (α : ℂ)) := by
  unfold f_witness
  rw [Complex.cos]
  have h1 : Complex.I * (2 * (t : ℂ) + (α : ℂ)) = (2 * (t : ℂ) + (α : ℂ)) * Complex.I := by ring
  have h2 : -Complex.I * (2 * (t : ℂ) + (α : ℂ)) = -(2 * (t : ℂ) + (α : ℂ)) * Complex.I := by ring
  rw [h1, h2]
  ring

lemma K_f_witness (α eta t : ℝ) :
    K eta (f_witness α) t =
      (3 / 4 : ℂ) * Complex.exp (Complex.I * (2 * (t : ℂ) + (α : ℂ))) / (1 + Complex.I * ((eta + 2 : ℝ) : ℂ)) +
      (3 / 4 : ℂ) * Complex.exp (-Complex.I * (2 * (t : ℂ) + (α : ℂ))) / (1 + Complex.I * ((eta - 2 : ℝ) : ℂ)) := by
  set A1 : ℂ := (3 / 4 : ℂ) * Complex.exp (Complex.I * (α : ℂ))
  set A2 : ℂ := (3 / 4 : ℂ) * Complex.exp (-Complex.I * (α : ℂ))
  have hrew : f_witness α =
      fun s : ℝ => A1 * Complex.exp (Complex.I * ((2 : ℝ) : ℂ) * (s : ℂ)) +
        A2 * Complex.exp (Complex.I * ((-2 : ℝ) : ℂ) * (s : ℂ)) := by
    ext s
    unfold f_witness
    dsimp only [A1, A2]
    have e1 : Complex.exp (Complex.I * (α : ℂ)) * Complex.exp (Complex.I * ((2 : ℝ) : ℂ) * (s : ℂ)) =
        Complex.exp (Complex.I * (2 * (s : ℂ) + (α : ℂ))) := by
      rw [← Complex.exp_add]; congr 1; push_cast; ring
    have e2 : Complex.exp (-Complex.I * (α : ℂ)) * Complex.exp (Complex.I * ((-2 : ℝ) : ℂ) * (s : ℂ)) =
        Complex.exp (-Complex.I * (2 * (s : ℂ) + (α : ℂ))) := by
      rw [← Complex.exp_add]; congr 1; push_cast; ring
    calc (3 / 4 : ℂ) * (Complex.exp (Complex.I * (2 * (s : ℂ) + (α : ℂ))) +
            Complex.exp (-Complex.I * (2 * (s : ℂ) + (α : ℂ))))
        = (3 / 4 : ℂ) * (Complex.exp (Complex.I * (α : ℂ)) * Complex.exp (Complex.I * ((2 : ℝ) : ℂ) * (s : ℂ))) +
          (3 / 4 : ℂ) * (Complex.exp (-Complex.I * (α : ℂ)) * Complex.exp (Complex.I * ((-2 : ℝ) : ℂ) * (s : ℂ))) := by
            rw [e1, e2]; ring
      _ = _ := by ring
  have hcont1 : Continuous (fun s : ℝ => A1 * Complex.exp (Complex.I * ((2 : ℝ) : ℂ) * (s : ℂ))) := by
    fun_prop
  have hcont2 : Continuous (fun s : ℝ => A2 * Complex.exp (Complex.I * ((-2 : ℝ) : ℂ) * (s : ℂ))) := by
    fun_prop
  have hbd1 : ∀ s : ℝ, ‖A1 * Complex.exp (Complex.I * ((2 : ℝ) : ℂ) * (s : ℂ))‖ ≤ ‖A1‖ := by
    intro s
    rw [norm_mul, Complex.norm_exp]
    have : (Complex.I * ((2 : ℝ) : ℂ) * (s : ℂ)).re = 0 := by simp
    rw [this, Real.exp_zero, mul_one]
  have hbd2 : ∀ s : ℝ, ‖A2 * Complex.exp (Complex.I * ((-2 : ℝ) : ℂ) * (s : ℂ))‖ ≤ ‖A2‖ := by
    intro s
    rw [norm_mul, Complex.norm_exp]
    have : (Complex.I * ((-2 : ℝ) : ℂ) * (s : ℂ)).re = 0 := by simp
    rw [this, Real.exp_zero, mul_one]
  rw [hrew, K_add eta hcont1.aestronglyMeasurable hbd1 hcont2.aestronglyMeasurable hbd2 t,
    K_exp eta 2 A1 t, K_exp eta (-2) A2 t]
  have e1 : A1 * Complex.exp (Complex.I * ((2 : ℝ) : ℂ) * (t : ℂ)) =
      (3 / 4 : ℂ) * Complex.exp (Complex.I * (2 * (t : ℂ) + (α : ℂ))) := by
    dsimp only [A1]
    rw [mul_assoc, ← Complex.exp_add]
    congr 2; push_cast; ring
  have e2 : A2 * Complex.exp (Complex.I * ((-2 : ℝ) : ℂ) * (t : ℂ)) =
      (3 / 4 : ℂ) * Complex.exp (-Complex.I * (2 * (t : ℂ) + (α : ℂ))) := by
    dsimp only [A2]
    rw [mul_assoc, ← Complex.exp_add]
    congr 2; push_cast; ring
  rw [e1, e2, show eta + -2 = eta - 2 by ring]

private lemma inv_sqrt_eq_rpow {x : ℝ} (hx : 0 < x) :
    1 / Real.sqrt x = x ^ (-(1 : ℝ) / 2) := by
  rw [Real.sqrt_eq_rpow, one_div, ← Real.rpow_neg (le_of_lt hx)]
  congr 1; ring

private lemma witness_envelope_lt_one (eta : ℝ) :
    (3 / 4 : ℝ) * ((1 + (eta - 2) ^ 2) ^ (-(1 : ℝ) / 2) + (1 + (eta + 2) ^ 2) ^ (-(1 : ℝ) / 2)) < 1 := by
  rw [← inv_sqrt_eq_rpow (by positivity), ← inv_sqrt_eq_rpow (by positivity)]
  -- Symmetry η ↔ |η|
  have hsym : 1 / Real.sqrt (1 + (eta - 2) ^ 2) + 1 / Real.sqrt (1 + (eta + 2) ^ 2) =
      1 / Real.sqrt (1 + (|eta| - 2) ^ 2) + 1 / Real.sqrt (1 + (|eta| + 2) ^ 2) := by
    rcases le_total 0 eta with h | h
    · rw [abs_of_nonneg h]
    · rw [abs_of_nonpos h, add_comm]
      have h1 : (-eta - 2) ^ 2 = (eta + 2) ^ 2 := by ring
      have h2 : (-eta + 2) ^ 2 = (eta - 2) ^ 2 := by ring
      rw [h1, h2]
  rw [hsym]
  set x : ℝ := |eta|
  have hx0 : 0 ≤ x := abs_nonneg eta
  by_cases hx1 : x ≤ 1
  · -- Case 0 ≤ |η| ≤ 1
    have h1 : 2 ≤ 1 + (x - 2) ^ 2 := by nlinarith
    have h2 : 5 ≤ 1 + (x + 2) ^ 2 := by nlinarith
    have hs1 : 1 / Real.sqrt (1 + (x - 2) ^ 2) ≤ 1 / Real.sqrt 2 :=
      one_div_le_one_div_of_le (Real.sqrt_pos.mpr (by norm_num)) (Real.sqrt_le_sqrt h1)
    have hs2 : 1 / Real.sqrt (1 + (x + 2) ^ 2) ≤ 1 / Real.sqrt 5 :=
      one_div_le_one_div_of_le (Real.sqrt_pos.mpr (by norm_num)) (Real.sqrt_le_sqrt h2)
    have hb1 : 1 / Real.sqrt 2 < 71 / 100 := by
      rw [div_lt_div_iff₀ (Real.sqrt_pos.mpr (by norm_num)) (by norm_num)]
      have : (100 : ℝ) ^ 2 < (71 * Real.sqrt 2) ^ 2 := by
        rw [mul_pow, Real.sq_sqrt (by norm_num)]; norm_num
      nlinarith [Real.sqrt_nonneg 2]
    have hb2 : 1 / Real.sqrt 5 < 45 / 100 := by
      rw [div_lt_div_iff₀ (Real.sqrt_pos.mpr (by norm_num)) (by norm_num)]
      have : (100 : ℝ) ^ 2 < (45 * Real.sqrt 5) ^ 2 := by
        rw [mul_pow, Real.sq_sqrt (by norm_num)]; norm_num
      nlinarith [Real.sqrt_nonneg 5]
    linarith
  · -- Case |η| > 1
    push Not at hx1
    have h1 : 1 ≤ 1 + (x - 2) ^ 2 := by nlinarith
    have h2 : 10 ≤ 1 + (x + 2) ^ 2 := by nlinarith
    have hs1 : 1 / Real.sqrt (1 + (x - 2) ^ 2) ≤ 1 := by
      have := one_div_le_one_div_of_le (Real.sqrt_pos.mpr zero_lt_one) (Real.sqrt_le_sqrt h1)
      simpa using this
    have hs2 : 1 / Real.sqrt (1 + (x + 2) ^ 2) ≤ 1 / Real.sqrt 10 :=
      one_div_le_one_div_of_le (Real.sqrt_pos.mpr (by norm_num)) (Real.sqrt_le_sqrt h2)
    have hb2 : 1 / Real.sqrt 10 < 1 / 3 := by
      rw [div_lt_div_iff₀ (Real.sqrt_pos.mpr (by norm_num)) (by norm_num)]
      have : (3 : ℝ) ^ 2 < (Real.sqrt 10) ^ 2 := by
        rw [Real.sq_sqrt (by norm_num)]; norm_num
      nlinarith [Real.sqrt_nonneg 10]
    linarith

/-- **Elementary Analytic Full-Spectrum SRSS Witness at `δ = 2`**:
there exists `α : ℝ` such that `f_witness α t = (3/2) cos(2t + α)` satisfies:
1. For EVERY `η, t : ℝ`, `‖K η (f_witness α) t‖ ≤ (3/4)((1+(η-2)²)^{-1/2} + (1+(η+2)²)^{-1/2}) < 1`,
2. `‖K 2 (f_witness α) 0 - K (-2) (f_witness α) 0‖ = 6 / √17 > √2`. -/
theorem analytic_witness_delta2 :
    ∃ α : ℝ,
      (∀ eta t : ℝ,
        ‖K eta (f_witness α) t‖ ≤
          (3 / 4 : ℝ) * ((1 + (eta - 2) ^ 2) ^ (-(1 : ℝ) / 2) + (1 + (eta + 2) ^ 2) ^ (-(1 : ℝ) / 2)) ∧
        ‖K eta (f_witness α) t‖ < 1) ∧
      ‖K 2 (f_witness α) 0 - K (-2) (f_witness α) 0‖ = 6 / Real.sqrt 17 ∧
      Real.sqrt 2 < 6 / Real.sqrt 17 := by
  set z : ℂ := 1 + 4 * Complex.I
  set α : ℝ := Complex.arg z
  have hz_norm : ‖z‖ = Real.sqrt 17 := by
    dsimp only [z]
    rw [Complex.norm_def, Complex.normSq_apply]
    congr 1; simp; norm_num
  have hz_ne : z ≠ 0 := by
    intro h
    have := congr_arg Complex.re h
    simp [z] at this
  have hexp_pos : Complex.exp (Complex.I * (α : ℂ)) = z / ((Real.sqrt 17 : ℝ) : ℂ) := by
    have hpolar := Complex.norm_mul_exp_arg_mul_I z
    rw [hz_norm] at hpolar
    have hne : ((Real.sqrt 17 : ℝ) : ℂ) ≠ 0 :=
      Complex.ofReal_ne_zero.mpr (ne_of_gt (Real.sqrt_pos.mpr (by norm_num)))
    rw [mul_comm Complex.I (α : ℂ)]
    exact eq_div_of_mul_eq hne (by rw [mul_comm]; exact hpolar)
  have hexp_neg : Complex.exp (-Complex.I * (α : ℂ)) = (1 - 4 * Complex.I) / ((Real.sqrt 17 : ℝ) : ℂ) := by
    have hconj := congr_arg (starRingEnd ℂ) hexp_pos
    rw [← Complex.exp_conj] at hconj
    have harg : starRingEnd ℂ (Complex.I * (α : ℂ)) = -Complex.I * (α : ℂ) := by
      simp [map_mul, Complex.conj_I, Complex.conj_ofReal]
    have hzr : starRingEnd ℂ z = 1 - 4 * Complex.I := by
      dsimp only [z]
      simp [map_add, map_mul, map_ofNat, Complex.conj_I]
      ring
    rw [harg, map_div₀, hzr, Complex.conj_ofReal] at hconj
    exact hconj
  refine ⟨α, ?_, ?_, ?_⟩
  · intro eta t
    have hbd : ‖K eta (f_witness α) t‖ ≤
        (3 / 4 : ℝ) * ((1 + (eta - 2) ^ 2) ^ (-(1 : ℝ) / 2) + (1 + (eta + 2) ^ 2) ^ (-(1 : ℝ) / 2)) := by
      rw [K_f_witness α eta t, ← inv_sqrt_eq_rpow (by positivity), ← inv_sqrt_eq_rpow (by positivity)]
      have he1 : ‖Complex.exp (Complex.I * (2 * (t : ℂ) + (α : ℂ)))‖ = 1 := by
        rw [Complex.norm_exp]
        have : (Complex.I * (2 * (t : ℂ) + (α : ℂ))).re = 0 := by simp
        rw [this, Real.exp_zero]
      have he2 : ‖Complex.exp (-Complex.I * (2 * (t : ℂ) + (α : ℂ)))‖ = 1 := by
        rw [Complex.norm_exp]
        have : (-Complex.I * (2 * (t : ℂ) + (α : ℂ))).re = 0 := by simp
        rw [this, Real.exp_zero]
      have hn34 : ‖(3 / 4 : ℂ)‖ = 3 / 4 := by norm_num
      have ht1 : ‖(3 / 4 : ℂ) * Complex.exp (Complex.I * (2 * (t : ℂ) + (α : ℂ))) /
          (1 + Complex.I * ((eta + 2 : ℝ) : ℂ))‖ = (3 / 4 : ℝ) * (1 / Real.sqrt (1 + (eta + 2) ^ 2)) := by
        rw [norm_div, norm_mul, hn34, he1, mul_one, norm_one_add_I_mul]; ring
      have ht2 : ‖(3 / 4 : ℂ) * Complex.exp (-Complex.I * (2 * (t : ℂ) + (α : ℂ))) /
          (1 + Complex.I * ((eta - 2 : ℝ) : ℂ))‖ = (3 / 4 : ℝ) * (1 / Real.sqrt (1 + (eta - 2) ^ 2)) := by
        rw [norm_div, norm_mul, hn34, he2, mul_one, norm_one_add_I_mul]; ring
      calc ‖(3 / 4 : ℂ) * Complex.exp (Complex.I * (2 * (t : ℂ) + (α : ℂ))) /
              (1 + Complex.I * ((eta + 2 : ℝ) : ℂ)) +
            (3 / 4 : ℂ) * Complex.exp (-Complex.I * (2 * (t : ℂ) + (α : ℂ))) /
              (1 + Complex.I * ((eta - 2 : ℝ) : ℂ))‖
          ≤ ‖(3 / 4 : ℂ) * Complex.exp (Complex.I * (2 * (t : ℂ) + (α : ℂ))) /
              (1 + Complex.I * ((eta + 2 : ℝ) : ℂ))‖ +
            ‖(3 / 4 : ℂ) * Complex.exp (-Complex.I * (2 * (t : ℂ) + (α : ℂ))) /
              (1 + Complex.I * ((eta - 2 : ℝ) : ℂ))‖ := norm_add_le _ _
        _ = (3 / 4 : ℝ) * (1 / Real.sqrt (1 + (eta + 2) ^ 2)) +
            (3 / 4 : ℝ) * (1 / Real.sqrt (1 + (eta - 2) ^ 2)) := by rw [ht1, ht2]
        _ = (3 / 4 : ℝ) * (1 / Real.sqrt (1 + (eta - 2) ^ 2) + 1 / Real.sqrt (1 + (eta + 2) ^ 2)) := by ring
    exact ⟨hbd, lt_of_le_of_lt hbd (witness_envelope_lt_one eta)⟩
  · rw [K_f_witness α 2 0, K_f_witness α (-2) 0]
    simp only [Complex.ofReal_zero, mul_zero, zero_add]
    have h14 : (1 : ℂ) + Complex.I * (((2 + 2 : ℝ) : ℂ)) = z := by
      dsimp only [z]; push_cast; ring
    have h1m4 : (1 : ℂ) + Complex.I * (((-2 - 2 : ℝ) : ℂ)) = 1 - 4 * Complex.I := by
      push_cast; ring
    have h0a : (1 : ℂ) + Complex.I * (((2 - 2 : ℝ) : ℂ)) = 1 := by norm_num
    have h0b : (1 : ℂ) + Complex.I * (((-2 + 2 : ℝ) : ℂ)) = 1 := by norm_num
    rw [h14, h1m4, h0a, h0b, div_one, div_one, hexp_pos, hexp_neg]
    have hzm_ne : (1 - 4 * Complex.I : ℂ) ≠ 0 := by
      intro h; have := congr_arg Complex.re h; simp at this
    have hs17_ne : ((Real.sqrt 17 : ℝ) : ℂ) ≠ 0 :=
      Complex.ofReal_ne_zero.mpr (ne_of_gt (Real.sqrt_pos.mpr (by norm_num)))
    have hval : (3 / 4 : ℂ) * (z / ((Real.sqrt 17 : ℝ) : ℂ)) / z +
        (3 / 4 : ℂ) * ((1 - 4 * Complex.I) / ((Real.sqrt 17 : ℝ) : ℂ)) -
        ((3 / 4 : ℂ) * (z / ((Real.sqrt 17 : ℝ) : ℂ)) +
          (3 / 4 : ℂ) * ((1 - 4 * Complex.I) / ((Real.sqrt 17 : ℝ) : ℂ)) / (1 - 4 * Complex.I)) =
        -Complex.I * ((6 : ℝ) : ℂ) / ((Real.sqrt 17 : ℝ) : ℂ) := by
      field_simp [hz_ne, hzm_ne, hs17_ne]
      dsimp only [z]
      push_cast
      ring
    rw [hval, norm_div, norm_mul, norm_neg, Complex.norm_I, one_mul,
      Complex.norm_real, Complex.norm_real, Real.norm_eq_abs, Real.norm_eq_abs,
      abs_of_pos (by norm_num : (0 : ℝ) < 6),
      abs_of_pos (Real.sqrt_pos.mpr (by norm_num : (0 : ℝ) < 17))]
  · rw [lt_div_iff₀ (Real.sqrt_pos.mpr (by norm_num))]
    have hsq : (Real.sqrt 2 * Real.sqrt 17) ^ 2 < (6 : ℝ) ^ 2 := by
      rw [mul_pow, Real.sq_sqrt (by norm_num), Real.sq_sqrt (by norm_num)]
      norm_num
    nlinarith [mul_nonneg (Real.sqrt_nonneg 2) (Real.sqrt_nonneg 17)]

/-! ### Exact Single-Tone EC8 `0.7`-SRSS Violation -/

/-- Exact single-tone EC8 `0.7`-SRSS violation at `δ = 1`:
the steady midpoint tone `f(t) = 1` is uniformly full-spectrum feasible (`‖K η f t‖ ≤ 1`),
achieves `L_tone 1 = 1`, and strictly violates `0.7 √2` (`100 > 98`). -/
theorem midpoint_beats_ec8_0p7 :
    L_tone 1 = 1 ∧
    (7 / 10 : ℝ) * Real.sqrt 2 < L_tone 1 ∧
    (∀ eta t : ℝ, ‖K eta (fun _ => (1 : ℂ)) t‖ ≤ 1) ∧
    ‖K 1 (fun _ => (1 : ℂ)) 0 - K (-1) (fun _ => (1 : ℂ)) 0‖ = L_tone 1 := by
  have hL : L_tone 1 = 1 := by unfold L_tone; norm_num
  have hlt : (7 / 10 : ℝ) * Real.sqrt 2 < 1 := by
    have hsq : ((7 / 10 : ℝ) * Real.sqrt 2) ^ 2 < 1 ^ 2 := by
      rw [mul_pow, Real.sq_sqrt (by norm_num)]
      norm_num
    nlinarith [mul_nonneg (by norm_num : (0 : ℝ) ≤ 7 / 10) (Real.sqrt_nonneg 2)]
  have hfeas : ∀ eta t : ℝ, ‖K eta (fun _ => (1 : ℂ)) t‖ ≤ 1 := by
    intro eta t
    rw [K_const, norm_div, norm_one, norm_one_add_I_mul]
    rw [div_le_one (Real.sqrt_pos.mpr (by positivity))]
    exact Real.le_sqrt_of_sq_le (by nlinarith)
  have hval : ‖K 1 (fun _ => (1 : ℂ)) 0 - K (-1) (fun _ => (1 : ℂ)) 0‖ = 1 := by
    rw [K_const, K_const]
    have h1 : (1 : ℂ) + Complex.I * ((1 : ℝ) : ℂ) ≠ 0 := one_add_I_mul_ne_zero 1
    have h2 : (1 : ℂ) + Complex.I * (((-1 : ℝ) : ℂ)) ≠ 0 := one_add_I_mul_ne_zero (-1)
    have hdiff : (1 : ℂ) / (1 + Complex.I * ((1 : ℝ) : ℂ)) -
        (1 : ℂ) / (1 + Complex.I * (((-1 : ℝ) : ℂ))) = -Complex.I := by
      rw [div_sub_div _ _ h1 h2]
      have hden : (1 + Complex.I * ((1 : ℝ) : ℂ)) * (1 + Complex.I * (((-1 : ℝ) : ℂ))) = 2 := by
        push_cast; linear_combination -Complex.I_mul_I
      rw [hden]
      push_cast; ring
    rw [hdiff, norm_neg, Complex.norm_I]
  exact ⟨hL, hL.symm ▸ hlt, hfeas, hL.symm ▸ hval⟩

/-! ### Theorem 5A Third-Harmonic Cancellation Inequality -/

/-- General third-harmonic cancellation bound: for any `A, b` with `0 ≤ b` and `18 b ≤ A`,
`A / 2 + |A / 2 * cos θ - b * cos (3 θ)| ≤ A - b` for all `θ : ℝ`. -/
theorem third_harmonic_bound_general {A b : ℝ} (hb : 0 ≤ b) (hAb : 18 * b ≤ A) (θ : ℝ) :
    A / 2 + |A / 2 * Real.cos θ - b * Real.cos (3 * θ)| ≤ A - b := by
  set y : ℝ := Real.cos θ
  have hy_lo : -1 ≤ y := Real.neg_one_le_cos θ
  have hy_hi : y ≤ 1 := Real.cos_le_one θ
  have hcos3 : Real.cos (3 * θ) = 4 * y ^ 3 - 3 * y := Real.cos_three_mul θ
  rw [hcos3]
  have habs_le : |A / 2 * y - b * (4 * y ^ 3 - 3 * y)| ≤ A / 2 - b := by
    rw [abs_le]
    have h1 : (A / 2 - b) - (A / 2 * y - b * (4 * y ^ 3 - 3 * y)) =
        (1 - y) * (A / 2 - b - 4 * b * y - 4 * b * y ^ 2) := by ring
    have h2 : (A / 2 * y - b * (4 * y ^ 3 - 3 * y)) + (A / 2 - b) =
        (1 + y) * (A / 2 - b + 4 * b * y - 4 * b * y ^ 2) := by ring
    have hy2 : y ^ 2 ≤ 1 := by nlinarith
    have hf1 : 0 ≤ A / 2 - b - 4 * b * y - 4 * b * y ^ 2 := by nlinarith
    have hf2 : 0 ≤ A / 2 - b + 4 * b * y - 4 * b * y ^ 2 := by nlinarith
    have hp1 : 0 ≤ (1 - y) * (A / 2 - b - 4 * b * y - 4 * b * y ^ 2) :=
      mul_nonneg (by linarith) hf1
    have hp2 : 0 ≤ (1 + y) * (A / 2 - b + 4 * b * y - 4 * b * y ^ 2) :=
      mul_nonneg (by linarith) hf2
    constructor <;> linarith
  linarith

/-- Theorem 5A exact third-harmonic supremum for `A = 101 / 100`, `b = 2 / 100`:
the envelope is uniformly bounded by `A - b = 99 / 100 < 1` for all `θ : ℝ`,
with exact equality at `θ = 0`. -/
theorem third_harmonic_sup_eq :
    let A : ℝ := 101 / 100
    let b : ℝ := 2 / 100
    (∀ θ : ℝ, A / 2 + |A / 2 * Real.cos θ - b * Real.cos (3 * θ)| ≤ A - b) ∧
    A - b = 99 / 100 ∧
    (99 / 100 : ℝ) < 1 ∧
    A / 2 + |A / 2 * Real.cos 0 - b * Real.cos (3 * 0)| = A - b := by
  intro A b
  refine ⟨fun θ => third_harmonic_bound_general (by norm_num) (by norm_num) θ,
    by norm_num, by norm_num, ?_⟩
  simp only [mul_zero, Real.cos_zero, mul_one]
  dsimp only [A, b]
  norm_num

/-- Strict dominance of the third-harmonic amplitude over `B₃(1/4)`:
`B₃(1/4) < (101 / 100) * L_tone(1/4)`. -/
theorem third_harmonic_beats_B3 :
    B3 (1 / 4) < (101 / 100 : ℝ) * L_tone (1 / 4) := by
  unfold B3 L_tone
  have harg : Real.pi / (2 * (1 / 4 : ℝ)) = 2 * Real.pi := by ring
  rw [harg]
  have hexp6 : (64 : ℝ) < Real.exp (2 * Real.pi) := by
    have h2 : (2 : ℝ) < Real.exp 1 := lt_trans (by norm_num) Real.exp_one_gt_d9
    have hpow : (2 : ℝ) ^ 6 < (Real.exp 1) ^ 6 := pow_lt_pow_left₀ h2 (by norm_num) (by norm_num)
    have h6 : (Real.exp 1) ^ 6 = Real.exp 6 := by
      rw [← Real.exp_nat_mul]; norm_num
    have h6lt : (6 : ℝ) < 2 * Real.pi := by linarith [Real.pi_gt_three]
    have hexp_lt : Real.exp 6 < Real.exp (2 * Real.pi) := Real.exp_lt_exp.mpr h6lt
    norm_num at hpow
    linarith
  have hexp_neg : Real.exp (-(2 * Real.pi)) < 1 :=
    Real.exp_lt_one_iff.mpr (by linarith [Real.pi_pos])
  have hsinh_gt : (25 : ℝ) < Real.sinh (2 * Real.pi) := by
    rw [Real.sinh_eq]
    linarith
  have hsinh_pos : 0 < Real.sinh (2 * Real.pi) := by linarith
  have hfrac : (1 / 4 : ℝ) / Real.sinh (2 * Real.pi) < 1 / 100 := by
    rw [div_lt_div_iff₀ hsinh_pos (by norm_num)]
    linarith
  have hL_pos : 0 < 2 * (1 / 4 : ℝ) / (1 + (1 / 4 : ℝ) ^ 2) := by norm_num
  nlinarith

end

end SeismicJointSeparation
