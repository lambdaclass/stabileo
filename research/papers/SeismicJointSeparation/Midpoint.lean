import SeismicJointSeparation.Endpoint
import Mathlib.Analysis.SpecialFunctions.Trigonometric.Basic
import Mathlib.Analysis.SpecialFunctions.Trigonometric.Deriv
import Mathlib.Analysis.SpecialFunctions.Trigonometric.Bounds
import Mathlib.Analysis.Real.Pi.Bounds
import Mathlib.Analysis.SpecificLimits.Normed

/-!
# Exact 3-Oscillator Midpoint Filter Identity and Closed-Form Bound `B₃(δ)`

Formalizes the 3-oscillator midpoint-constraint analysis of Paper 17
(*Sharp Bounds on Seismic Separation under a Common Response-Spectrum Constraint*):
- Steady unit-midpoint tone value `L_tone delta = 2 * delta / (1 + delta ^ 2)`,
- Closed-form midpoint-filter upper bound
  `B3 delta = (2 * delta / (1 + delta ^ 2)) * (1 + delta / Real.sinh (Real.pi / (2 * delta)))`,
- Exact midpoint-filter representation (`midpoint_filter_identity`),
- Exact half-wave Laplace integral `2 δ ∫₀^∞ e^{-u} |cos(δu)| du = B₃(δ)` (`abs_cos_laplace_integral`),
- Sharp midpoint-envelope upper bound `‖K δ f 0 - K (-δ) f 0‖ ≤ B₃(δ)` (`midpoint_upper_bound`),
- Exact exponential excess formula (`B3_sub_L_tone`), uniform small-detuning exponential bound
  (`B3_asymp_upper`), and strict separation `B₃(1/2) < M₂(1/2)` (`B3_lt_M2_small`).
-/

namespace SeismicJointSeparation

noncomputable section

open Real Complex MeasureTheory Filter Topology

/-- Steady unit-midpoint tone separation `L_tone(δ) = 2δ / (1 + δ²)`. -/
def L_tone (delta : ℝ) : ℝ :=
  2 * delta / (1 + delta ^ 2)

/-- Exact 3-oscillator midpoint-filter upper bound
`B₃(δ) = (2δ / (1 + δ²)) (1 + δ / sinh(π / (2δ)))`. -/
def B3 (delta : ℝ) : ℝ :=
  (2 * delta / (1 + delta ^ 2)) * (1 + delta / Real.sinh (Real.pi / (2 * delta)))

lemma L_tone_pos {delta : ℝ} (hdelta : 0 < delta) : 0 < L_tone delta := by
  unfold L_tone; positivity

/-! ### Exact Midpoint-Filter Representation -/

/-- Exact midpoint-filter representation of the relative displacement at `t = 0`:
`K δ f 0 - K (-δ) f 0 = -2 i δ ∫_{u > 0} e^{-u} cos(δu) K 0 f (-u) du`. -/
theorem midpoint_filter_identity (delta : ℝ) {f : ℝ → ℂ} {M : ℝ}
    (hf_meas : AEStronglyMeasurable f volume) (hf_bound : ∀ s, ‖f s‖ ≤ M) :
    K delta f 0 - K (-delta) f 0 =
      -2 * Complex.I * (delta : ℂ) *
        ∫ u in Set.Ioi (0 : ℝ), Complex.exp (-(u : ℂ)) * (Real.cos (delta * u) : ℂ) * K 0 f (-u) := by
  have hp := resolvent_identity delta 0 hf_meas hf_bound 0
  have hm := resolvent_identity (-delta) 0 hf_meas hf_bound 0
  have hK0_meas : AEStronglyMeasurable (K 0 f) volume :=
    (continuous_K 0 hf_meas hf_bound).aestronglyMeasurable
  have hK0_bd : ∀ s, ‖K 0 f s‖ ≤ M := fun s => norm_K_le 0 hf_meas hf_bound s
  have hsub : K delta f 0 - K (-delta) f 0 =
      -Complex.I * (delta : ℂ) * (K delta (K 0 f) 0 + K (-delta) (K 0 f) 0) := by
    have h1 : K delta f 0 - K (-delta) f 0 = (K delta f 0 - K 0 f 0) - (K (-delta) f 0 - K 0 f 0) := by
      ring
    rw [h1, hp, hm]
    push_cast
    ring
  rw [hsub]
  have hint_p := integrableOn_K_integrand delta hK0_meas hK0_bd 0
  have hint_m := integrableOn_K_integrand (-delta) hK0_meas hK0_bd 0
  have hsum : K delta (K 0 f) 0 + K (-delta) (K 0 f) 0 =
      2 * ∫ u in Set.Ioi (0 : ℝ),
        Complex.exp (-(u : ℂ)) * (Real.cos (delta * u) : ℂ) * K 0 f (-u) := by
    rw [K_eq_ker delta, K_eq_ker (-delta)]
    rw [← integral_add hint_p hint_m, ← integral_const_mul]
    congr 1 with u
    have hcos : ker delta u + ker (-delta) u =
        2 * (Complex.exp (-(u : ℂ)) * (Real.cos (delta * u) : ℂ)) := by
      unfold ker
      have h1 : -(1 + Complex.I * (delta : ℂ)) * (u : ℂ) = -(u : ℂ) + (-(delta * u : ℝ) : ℂ) * Complex.I := by
        push_cast; ring
      have h2 : -(1 + Complex.I * ((-delta : ℝ) : ℂ)) * (u : ℂ) = -(u : ℂ) + ((delta * u : ℝ) : ℂ) * Complex.I := by
        push_cast; ring
      rw [h1, h2, Complex.exp_add, Complex.exp_add]
      have hce : Complex.exp ((-(delta * u : ℝ) : ℂ) * Complex.I) +
          Complex.exp (((delta * u : ℝ) : ℂ) * Complex.I) = 2 * (Real.cos (delta * u) : ℂ) := by
        rw [Complex.ofReal_cos, Complex.cos]
        have hneg : (-(delta * u : ℝ) : ℂ) * Complex.I = -(((delta * u : ℝ) : ℂ) * Complex.I) := by
          push_cast; ring
        rw [hneg]
        ring
      calc Complex.exp (-(u : ℂ)) * Complex.exp ((-(delta * u : ℝ) : ℂ) * Complex.I) +
            Complex.exp (-(u : ℂ)) * Complex.exp (((delta * u : ℝ) : ℂ) * Complex.I)
          = Complex.exp (-(u : ℂ)) * (Complex.exp ((-(delta * u : ℝ) : ℂ) * Complex.I) +
              Complex.exp (((delta * u : ℝ) : ℂ) * Complex.I)) := by ring
        _ = Complex.exp (-(u : ℂ)) * (2 * (Real.cos (delta * u) : ℂ)) := by rw [hce]
        _ = 2 * (Complex.exp (-(u : ℂ)) * (Real.cos (delta * u) : ℂ)) := by ring
    simp only [zero_sub]
    calc ker delta u * K 0 f (-u) + ker (-delta) u * K 0 f (-u)
        = (ker delta u + ker (-delta) u) * K 0 f (-u) := by ring
      _ = 2 * (Complex.exp (-(u : ℂ)) * (Real.cos (delta * u) : ℂ)) * K 0 f (-u) := by rw [hcos]
      _ = 2 * (Complex.exp (-(u : ℂ)) * (Real.cos (delta * u) : ℂ) * K 0 f (-u)) := by ring
  rw [hsum]
  ring

/-! ### Exact Half-Wave Laplace Integral `2 δ ∫₀^∞ e^{-u} |cos(δu)| du = B₃(δ)` -/

private lemma abs_cos_add_nat_mul_pi (k : ℕ) (x : ℝ) :
    |Real.cos (x + (k : ℝ) * Real.pi)| = |Real.cos x| := by
  induction k with
  | zero => simp
  | succ k ih =>
    push_cast
    rw [show x + ((k : ℝ) + 1) * Real.pi = (x + (k : ℝ) * Real.pi) + Real.pi by ring,
      Real.cos_add_pi, abs_neg, ih]

private lemma integral_exp_abs_cos_first {delta : ℝ} (hdelta : 0 < delta) :
    ∫ u in (0 : ℝ)..(Real.pi / (2 * delta)), Real.exp (-u) * |Real.cos (delta * u)| =
      (1 + delta * Real.exp (-(Real.pi / (2 * delta)))) / (1 + delta ^ 2) := by
  set T : ℝ := Real.pi / (2 * delta)
  have hT_pos : 0 < T := by positivity
  have hcongr : ∫ u in (0 : ℝ)..T, Real.exp (-u) * |Real.cos (delta * u)| =
      ∫ u in (0 : ℝ)..T, Real.exp (-u) * Real.cos (delta * u) := by
    refine intervalIntegral.integral_congr (fun u hu => ?_)
    rw [Set.uIcc_of_le (le_of_lt hT_pos)] at hu
    have hlo : -(Real.pi / 2) ≤ delta * u := by
      have : 0 ≤ delta * u := mul_nonneg (le_of_lt hdelta) hu.1
      linarith [Real.pi_pos]
    have hhi : delta * u ≤ Real.pi / 2 := by
      have h1 : delta * u ≤ delta * T := mul_le_mul_of_nonneg_left hu.2 (le_of_lt hdelta)
      have h2 : delta * T = Real.pi / 2 := by
        dsimp only [T]
        have hne : delta ≠ 0 := ne_of_gt hdelta
        field_simp [hne]
      linarith
    rw [abs_of_nonneg (Real.cos_nonneg_of_mem_Icc ⟨hlo, hhi⟩)]
  rw [hcongr]
  have hderiv : ∀ u ∈ Set.uIcc (0 : ℝ) T,
      HasDerivAt (fun x : ℝ => Real.exp (-x) * (delta * Real.sin (delta * x) - Real.cos (delta * x)) / (1 + delta ^ 2))
        (Real.exp (-u) * Real.cos (delta * u)) u := by
    intro u _
    have hexp : HasDerivAt (fun x : ℝ => Real.exp (-x)) (-Real.exp (-u)) u := by
      simpa using (hasDerivAt_id u).neg.exp
    have h1 : HasDerivAt (fun x : ℝ => delta * x) delta u := by
      simpa using (hasDerivAt_id u).const_mul delta
    have hsin : HasDerivAt (fun x : ℝ => delta * Real.sin (delta * x)) (delta ^ 2 * Real.cos (delta * u)) u := by
      have h := (h1.sin).const_mul delta
      convert h using 1
      ring
    have hcos : HasDerivAt (fun x : ℝ => Real.cos (delta * x)) (-delta * Real.sin (delta * u)) u := by
      have h := h1.cos
      convert h using 1
      ring
    have hdiff : HasDerivAt (fun x : ℝ => delta * Real.sin (delta * x) - Real.cos (delta * x))
        (delta ^ 2 * Real.cos (delta * u) - (-delta * Real.sin (delta * u))) u := hsin.sub hcos
    have hmul : HasDerivAt (fun x : ℝ => Real.exp (-x) * (delta * Real.sin (delta * x) - Real.cos (delta * x)))
        (-Real.exp (-u) * (delta * Real.sin (delta * u) - Real.cos (delta * u)) +
          Real.exp (-u) * (delta ^ 2 * Real.cos (delta * u) - (-delta * Real.sin (delta * u)))) u :=
      hexp.mul hdiff
    have hdiv := hmul.div_const (1 + delta ^ 2)
    convert hdiv using 1
    have hne : (1 + delta ^ 2 : ℝ) ≠ 0 := by positivity
    field_simp [hne]
    ring
  have hcont : Continuous (fun u : ℝ => Real.exp (-u) * Real.cos (delta * u)) := by fun_prop
  rw [intervalIntegral.integral_eq_sub_of_hasDerivAt hderiv (hcont.intervalIntegrable 0 T)]
  have hdT : delta * T = Real.pi / 2 := by
    dsimp only [T]
    have hne : delta ≠ 0 := ne_of_gt hdelta
    field_simp [hne]
  rw [hdT, Real.sin_pi_div_two, Real.cos_pi_div_two]
  simp only [neg_zero, Real.exp_zero, mul_zero, Real.sin_zero, Real.cos_zero]
  ring

private lemma integral_exp_sin_half {delta : ℝ} (hdelta : 0 < delta) :
    ∫ v in (0 : ℝ)..(2 * (Real.pi / (2 * delta))), Real.exp (-v) * Real.sin (delta * v) =
      delta * (1 + Real.exp (-(2 * (Real.pi / (2 * delta))))) / (1 + delta ^ 2) := by
  set T : ℝ := Real.pi / (2 * delta)
  have hderiv : ∀ v ∈ Set.uIcc (0 : ℝ) (2 * T),
      HasDerivAt (fun x : ℝ => -Real.exp (-x) * (Real.sin (delta * x) + delta * Real.cos (delta * x)) / (1 + delta ^ 2))
        (Real.exp (-v) * Real.sin (delta * v)) v := by
    intro v _
    have hexp : HasDerivAt (fun x : ℝ => -Real.exp (-x)) (Real.exp (-v)) v := by
      have h : HasDerivAt (fun x : ℝ => Real.exp (-x)) (-Real.exp (-v)) v := by
        simpa using (hasDerivAt_id v).neg.exp
      convert h.neg using 1
      ring
    have h1 : HasDerivAt (fun x : ℝ => delta * x) delta v := by
      simpa using (hasDerivAt_id v).const_mul delta
    have hsin : HasDerivAt (fun x : ℝ => Real.sin (delta * x)) (delta * Real.cos (delta * v)) v := by
      convert h1.sin using 1
      ring
    have hcos : HasDerivAt (fun x : ℝ => delta * Real.cos (delta * x)) (-(delta ^ 2) * Real.sin (delta * v)) v := by
      convert (h1.cos).const_mul delta using 1
      ring
    have hsum : HasDerivAt (fun x : ℝ => Real.sin (delta * x) + delta * Real.cos (delta * x))
        (delta * Real.cos (delta * v) + -(delta ^ 2) * Real.sin (delta * v)) v := hsin.add hcos
    have hmul : HasDerivAt (fun x : ℝ => -Real.exp (-x) * (Real.sin (delta * x) + delta * Real.cos (delta * x)))
        (Real.exp (-v) * (Real.sin (delta * v) + delta * Real.cos (delta * v)) +
          -Real.exp (-v) * (delta * Real.cos (delta * v) + -(delta ^ 2) * Real.sin (delta * v))) v :=
      hexp.mul hsum
    have hdiv := hmul.div_const (1 + delta ^ 2)
    convert hdiv using 1
    have hne : (1 + delta ^ 2 : ℝ) ≠ 0 := by positivity
    field_simp [hne]
    ring
  have hcont : Continuous (fun v : ℝ => Real.exp (-v) * Real.sin (delta * v)) := by fun_prop
  rw [intervalIntegral.integral_eq_sub_of_hasDerivAt hderiv (hcont.intervalIntegrable 0 (2 * T))]
  have hd2T : delta * (2 * T) = Real.pi := by
    dsimp only [T]
    have hne : delta ≠ 0 := ne_of_gt hdelta
    field_simp [hne]
  rw [hd2T, Real.sin_pi, Real.cos_pi]
  simp only [neg_zero, Real.exp_zero, mul_zero, Real.sin_zero, Real.cos_zero]
  ring

private lemma integral_exp_abs_cos_block {delta : ℝ} (hdelta : 0 < delta) (k : ℕ) :
    let T := Real.pi / (2 * delta)
    ∫ u in ((2 * (k : ℝ) + 1) * T)..((2 * (k : ℝ) + 3) * T),
      Real.exp (-u) * |Real.cos (delta * u)| =
      (Real.exp (-(2 * T))) ^ k *
        (Real.exp (-T) * (delta * (1 + Real.exp (-(2 * T))) / (1 + delta ^ 2))) := by
  intro T
  have hT_pos : 0 < T := by positivity
  have hshift := intervalIntegral.integral_comp_add_left
    (f := fun u : ℝ => Real.exp (-u) * |Real.cos (delta * u)|)
    ((2 * (k : ℝ) + 1) * T) (a := (0 : ℝ)) (b := 2 * T)
  have hhi : (2 * (k : ℝ) + 1) * T + 2 * T = (2 * (k : ℝ) + 3) * T := by ring
  rw [add_zero, hhi] at hshift
  rw [← hshift]
  have hcongr : ∫ v in (0 : ℝ)..(2 * T),
      Real.exp (-((2 * (k : ℝ) + 1) * T + v)) * |Real.cos (delta * ((2 * (k : ℝ) + 1) * T + v))| =
      ∫ v in (0 : ℝ)..(2 * T),
        ((Real.exp (-(2 * T))) ^ k * Real.exp (-T)) * (Real.exp (-v) * Real.sin (delta * v)) := by
    refine intervalIntegral.integral_congr (fun v hv => ?_)
    rw [Set.uIcc_of_le (by positivity : (0 : ℝ) ≤ 2 * T)] at hv
    have hexp : Real.exp (-((2 * (k : ℝ) + 1) * T + v)) =
        ((Real.exp (-(2 * T))) ^ k * Real.exp (-T)) * Real.exp (-v) := by
      rw [← Real.exp_nat_mul, ← Real.exp_add, ← Real.exp_add]
      congr 1; ring
    have harg : delta * ((2 * (k : ℝ) + 1) * T + v) = (Real.pi / 2 + delta * v) + (k : ℝ) * Real.pi := by
      have hdT : delta * T = Real.pi / 2 := by
        dsimp only [T]
        have hne : delta ≠ 0 := ne_of_gt hdelta
        field_simp [hne]
      calc delta * ((2 * (k : ℝ) + 1) * T + v)
          = (2 * (k : ℝ) + 1) * (delta * T) + delta * v := by ring
        _ = (2 * (k : ℝ) + 1) * (Real.pi / 2) + delta * v := by rw [hdT]
        _ = (Real.pi / 2 + delta * v) + (k : ℝ) * Real.pi := by ring
    have hcos : |Real.cos (delta * ((2 * (k : ℝ) + 1) * T + v))| = Real.sin (delta * v) := by
      rw [harg, abs_cos_add_nat_mul_pi, Real.cos_add, Real.cos_pi_div_two, Real.sin_pi_div_two,
        zero_mul, one_mul, zero_sub, abs_neg]
      have hdv_lo : 0 ≤ delta * v := mul_nonneg (le_of_lt hdelta) hv.1
      have hdv_hi : delta * v ≤ Real.pi := by
        have h1 : delta * v ≤ delta * (2 * T) := mul_le_mul_of_nonneg_left hv.2 (le_of_lt hdelta)
        have h2 : delta * (2 * T) = Real.pi := by
          dsimp only [T]
          have hne : delta ≠ 0 := ne_of_gt hdelta
          field_simp [hne]
        linarith
      exact abs_of_nonneg (Real.sin_nonneg_of_mem_Icc ⟨hdv_lo, hdv_hi⟩)
    rw [hexp, hcos]
    ring
  rw [hcongr, intervalIntegral.integral_const_mul, integral_exp_sin_half hdelta]
  ring

private lemma integral_exp_abs_cos_partial {delta : ℝ} (hdelta : 0 < delta) (N : ℕ) :
    let T := Real.pi / (2 * delta)
    ∫ u in (0 : ℝ)..((2 * (N : ℝ) + 1) * T), Real.exp (-u) * |Real.cos (delta * u)| =
      (1 + delta * Real.exp (-T)) / (1 + delta ^ 2) +
        (∑ k ∈ Finset.range N, (Real.exp (-(2 * T))) ^ k) *
          (Real.exp (-T) * (delta * (1 + Real.exp (-(2 * T))) / (1 + delta ^ 2))) := by
  intro T
  have hcont : Continuous (fun u : ℝ => Real.exp (-u) * |Real.cos (delta * u)|) := by fun_prop
  induction N with
  | zero =>
    simpa [T] using integral_exp_abs_cos_first hdelta
  | succ N ih =>
    have hstep : (2 * ((N + 1 : ℕ) : ℝ) + 1) * T = (2 * (N : ℝ) + 3) * T := by
      push_cast; ring
    rw [hstep]
    have hadd := intervalIntegral.integral_add_adjacent_intervals
      (hcont.intervalIntegrable (μ := volume) 0 ((2 * (N : ℝ) + 1) * T))
      (hcont.intervalIntegrable (μ := volume) ((2 * (N : ℝ) + 1) * T) ((2 * (N : ℝ) + 3) * T))
    rw [← hadd, ih, integral_exp_abs_cos_block hdelta N, Finset.sum_range_succ]
    ring

/-- Exact half-wave Laplace integral identity:
`2 δ ∫_{u > 0} e^{-u} |cos(δu)| du = B₃(δ)` for all `δ > 0`. -/
theorem abs_cos_laplace_integral {delta : ℝ} (hdelta : 0 < delta) :
    2 * delta * ∫ u in Set.Ioi (0 : ℝ), Real.exp (-u) * |Real.cos (delta * u)| = B3 delta := by
  set T : ℝ := Real.pi / (2 * delta)
  have hT_pos : 0 < T := by positivity
  have hint : IntegrableOn (fun u : ℝ => Real.exp (-u) * |Real.cos (delta * u)|) (Set.Ioi 0) volume := by
    refine integrableOn_exp_neg_Ioi.mono'
      (by fun_prop : Continuous fun u : ℝ => Real.exp (-u) * |Real.cos (delta * u)|).aestronglyMeasurable ?_
    filter_upwards with u
    rw [Real.norm_of_nonneg (mul_nonneg (Real.exp_nonneg _) (abs_nonneg _))]
    exact mul_le_of_le_one_right (Real.exp_nonneg _) (Real.abs_cos_le_one _)
  have hseq_top : Tendsto (fun N : ℕ => (2 * (N : ℝ) + 1) * T) atTop atTop := by
    have h1 : Tendsto (fun N : ℕ => (2 : ℝ) * (N : ℝ) + 1) atTop atTop :=
      (tendsto_natCast_atTop_atTop.const_mul_atTop (by norm_num : (0 : ℝ) < 2)).atTop_add
        tendsto_const_nhds
    exact h1.atTop_mul_const hT_pos
  have hlhs_tend : Tendsto (fun N : ℕ => ∫ u in (0 : ℝ)..((2 * (N : ℝ) + 1) * T),
      Real.exp (-u) * |Real.cos (delta * u)|) atTop
      (𝓝 (∫ u in Set.Ioi (0 : ℝ), Real.exp (-u) * |Real.cos (delta * u)|)) :=
    (MeasureTheory.intervalIntegral_tendsto_integral_Ioi 0 hint tendsto_id).comp hseq_top
  set r : ℝ := Real.exp (-(2 * T))
  have hr_nonneg : 0 ≤ r := Real.exp_nonneg _
  have hr_lt : r < 1 := Real.exp_lt_one_iff.mpr (by linarith)
  have hgeom : Tendsto (fun N : ℕ => ∑ k ∈ Finset.range N, r ^ k) atTop (𝓝 ((1 - r)⁻¹)) :=
    (hasSum_geometric_of_lt_one hr_nonneg hr_lt).tendsto_sum_nat
  set c : ℝ := Real.exp (-T) * (delta * (1 + r) / (1 + delta ^ 2))
  have hrhs_tend : Tendsto (fun N : ℕ =>
      (1 + delta * Real.exp (-T)) / (1 + delta ^ 2) +
        (∑ k ∈ Finset.range N, r ^ k) * c) atTop
      (𝓝 ((1 + delta * Real.exp (-T)) / (1 + delta ^ 2) + (1 - r)⁻¹ * c)) :=
    tendsto_const_nhds.add (hgeom.mul_const c)
  have hfn_eq : (fun N : ℕ => ∫ u in (0 : ℝ)..((2 * (N : ℝ) + 1) * T),
      Real.exp (-u) * |Real.cos (delta * u)|) =
      fun N : ℕ => (1 + delta * Real.exp (-T)) / (1 + delta ^ 2) +
        (∑ k ∈ Finset.range N, r ^ k) * c := by
    ext N
    exact integral_exp_abs_cos_partial hdelta N
  rw [hfn_eq] at hlhs_tend
  have hint_eq : ∫ u in Set.Ioi (0 : ℝ), Real.exp (-u) * |Real.cos (delta * u)| =
      (1 + delta * Real.exp (-T)) / (1 + delta ^ 2) + (1 - r)⁻¹ * c :=
    tendsto_nhds_unique hlhs_tend hrhs_tend
  rw [hint_eq]
  unfold B3
  have hr_sq : r = Real.exp (-T) * Real.exp (-T) := by
    dsimp only [r]; rw [← Real.exp_add]; congr 1; ring
  have hsinh_pos : 0 < Real.sinh T := by
    rw [Real.sinh_eq]
    linarith [Real.exp_lt_exp.mpr (show -T < T by linarith)]
  have h1mr_ne : 1 - r ≠ 0 := ne_of_gt (by linarith)
  have hsinh_id : Real.exp (-T) + (1 - r)⁻¹ * (Real.exp (-T) * (1 + r)) = 1 / Real.sinh T := by
    rw [Real.sinh_eq]
    have hprod : Real.exp T * Real.exp (-T) = 1 := by rw [← Real.exp_add]; simp
    have hexp_pos : 0 < Real.exp T := Real.exp_pos T
    have hdiff_ne : Real.exp T - Real.exp (-T) ≠ 0 := by
      have : Real.exp (-T) < Real.exp T := Real.exp_lt_exp.mpr (by linarith)
      linarith
    have h1mr_eq : 1 - r = Real.exp (-T) * (Real.exp T - Real.exp (-T)) := by
      rw [hr_sq]
      calc 1 - Real.exp (-T) * Real.exp (-T)
          = Real.exp T * Real.exp (-T) - Real.exp (-T) * Real.exp (-T) := by rw [hprod]
        _ = Real.exp (-T) * (Real.exp T - Real.exp (-T)) := by ring
    have hnum : Real.exp (-T) * (1 - r) + Real.exp (-T) * (1 + r) = 2 * Real.exp (-T) := by ring
    have hexp_neg_ne : Real.exp (-T) ≠ 0 := ne_of_gt (Real.exp_pos _)
    calc Real.exp (-T) + (1 - r)⁻¹ * (Real.exp (-T) * (1 + r))
        = (Real.exp (-T) * (1 - r) + Real.exp (-T) * (1 + r)) / (1 - r) := by
          field_simp [h1mr_ne]
      _ = (2 * Real.exp (-T)) / (Real.exp (-T) * (Real.exp T - Real.exp (-T))) := by
          rw [hnum, h1mr_eq]
      _ = 1 / ((Real.exp T - Real.exp (-T)) / 2) := by
          field_simp [hexp_neg_ne, hdiff_ne]
  have hne_d : (1 + delta ^ 2 : ℝ) ≠ 0 := by positivity
  dsimp only [c]
  calc 2 * delta * ((1 + delta * Real.exp (-T)) / (1 + delta ^ 2) +
        (1 - r)⁻¹ * (Real.exp (-T) * (delta * (1 + r) / (1 + delta ^ 2))))
      = (2 * delta / (1 + delta ^ 2)) *
          (1 + delta * (Real.exp (-T) + (1 - r)⁻¹ * (Real.exp (-T) * (1 + r)))) := by
        field_simp [hne_d, h1mr_ne]; ring
    _ = (2 * delta / (1 + delta ^ 2)) * (1 + delta * (1 / Real.sinh T)) := by rw [hsinh_id]
    _ = (2 * delta / (1 + delta ^ 2)) * (1 + delta / Real.sinh T) := by ring

/-! ### 3-Oscillator Midpoint Upper Bound and Strict Small-Detuning Separation -/

/-- Exact 3-oscillator midpoint-filter upper bound:
whenever `∀ t ≤ 0, ‖K 0 f t‖ ≤ 1`, `‖K δ f 0 - K (-δ) f 0‖ ≤ B₃(δ)`. -/
theorem midpoint_upper_bound {delta M : ℝ} {f : ℝ → ℂ}
    (hdelta : 0 < delta)
    (hf_meas : AEStronglyMeasurable f volume) (hf_bound : ∀ s, ‖f s‖ ≤ M)
    (hK0_bd : ∀ t ≤ 0, ‖K 0 f t‖ ≤ 1) :
    ‖K delta f 0 - K (-delta) f 0‖ ≤ B3 delta := by
  rw [midpoint_filter_identity delta hf_meas hf_bound, norm_mul, norm_mul, norm_mul, norm_neg,
    Complex.norm_ofNat, Complex.norm_I, mul_one, Complex.norm_real, Real.norm_eq_abs,
    abs_of_pos hdelta, ← abs_cos_laplace_integral hdelta]
  refine mul_le_mul_of_nonneg_left ?_ (by positivity)
  have hint_abs : IntegrableOn (fun u : ℝ => Real.exp (-u) * |Real.cos (delta * u)|) (Set.Ioi 0) volume := by
    refine integrableOn_exp_neg_Ioi.mono'
      (by fun_prop : Continuous fun u : ℝ => Real.exp (-u) * |Real.cos (delta * u)|).aestronglyMeasurable ?_
    filter_upwards with u
    rw [Real.norm_of_nonneg (mul_nonneg (Real.exp_nonneg _) (abs_nonneg _))]
    exact mul_le_of_le_one_right (Real.exp_nonneg _) (Real.abs_cos_le_one _)
  have hint_lhs : IntegrableOn (fun u : ℝ => Complex.exp (-(u : ℂ)) * (Real.cos (delta * u) : ℂ) * K 0 f (-u))
      (Set.Ioi 0) volume := by
    have hcont : Continuous (fun u : ℝ => Complex.exp (-(u : ℂ)) * (Real.cos (delta * u) : ℂ) * K 0 f (-u)) :=
      ((by fun_prop : Continuous fun u : ℝ => Complex.exp (-(u : ℂ)) * (Real.cos (delta * u) : ℂ)).mul
        ((continuous_K 0 hf_meas hf_bound).comp continuous_neg))
    refine hint_abs.mono' hcont.aestronglyMeasurable ?_
    filter_upwards [ae_restrict_mem measurableSet_Ioi] with u hu
    rw [norm_mul, norm_mul, Complex.norm_exp, Complex.neg_re, Complex.ofReal_re,
      Complex.norm_real, Real.norm_eq_abs]
    have hK0_u : ‖K 0 f (-u)‖ ≤ 1 := hK0_bd (-u) (by linarith [Set.mem_Ioi.mp hu])
    exact mul_le_of_le_one_right (mul_nonneg (Real.exp_nonneg _) (abs_nonneg _)) hK0_u
  calc ‖∫ u in Set.Ioi (0 : ℝ), Complex.exp (-(u : ℂ)) * (Real.cos (delta * u) : ℂ) * K 0 f (-u)‖
      ≤ ∫ u in Set.Ioi (0 : ℝ), ‖Complex.exp (-(u : ℂ)) * (Real.cos (delta * u) : ℂ) * K 0 f (-u)‖ :=
        norm_integral_le_integral_norm _
    _ ≤ ∫ u in Set.Ioi (0 : ℝ), Real.exp (-u) * |Real.cos (delta * u)| := by
        refine setIntegral_mono_on hint_lhs.norm hint_abs measurableSet_Ioi (fun u hu => ?_)
        rw [norm_mul, norm_mul, Complex.norm_exp, Complex.neg_re, Complex.ofReal_re,
          Complex.norm_real, Real.norm_eq_abs]
        have hK0_u : ‖K 0 f (-u)‖ ≤ 1 := hK0_bd (-u) (by linarith [Set.mem_Ioi.mp hu])
        exact mul_le_of_le_one_right (mul_nonneg (Real.exp_nonneg _) (abs_nonneg _)) hK0_u

/-- Exact excess of `B₃(δ)` over the steady midpoint tone `L_tone(δ)`. -/
theorem B3_sub_L_tone (delta : ℝ) :
    B3 delta - L_tone delta =
      (2 * delta ^ 2 / (1 + delta ^ 2)) / Real.sinh (Real.pi / (2 * delta)) := by
  unfold B3 L_tone
  ring

/-- Uniform exponential small-detuning upper bound: for every `δ > 0`,
`B₃(δ) - L_tone(δ) ≤ 4 δ² e^{-π / (2δ)}`. -/
theorem B3_asymp_upper {delta : ℝ} (hdelta : 0 < delta) :
    B3 delta - L_tone delta ≤ 4 * delta ^ 2 * Real.exp (-Real.pi / (2 * delta)) := by
  rw [B3_sub_L_tone]
  set x : ℝ := Real.pi / (2 * delta)
  have hx_pos : 0 < x := by positivity
  have hsinh_pos : 0 < Real.sinh x := by
    rw [Real.sinh_eq]
    linarith [Real.exp_lt_exp.mpr (show -x < x by linarith)]
  have hexp_eq : Real.exp (-Real.pi / (2 * delta)) = Real.exp (-x) := by
    congr 1; dsimp only [x]; ring
  rw [hexp_eq]
  -- Show `(1 + δ²) * sinh x ≥ exp x / 2`, equivalently `2 * (1 + δ²) * sinh x ≥ exp x`
  have hexp_2x : 1 + 1 / delta ^ 2 < Real.exp (2 * x) := by
    have h2x : 2 * x = Real.pi / delta := by dsimp only [x]; ring
    rw [h2x]
    have htaylor : 1 + (Real.pi / delta) + (Real.pi / delta) ^ 2 / 2 ≤ Real.exp (Real.pi / delta) := by
      have h := Real.sum_le_exp_of_nonneg (by positivity : (0 : ℝ) ≤ Real.pi / delta) 3
      simp only [Finset.sum_range_succ, Finset.sum_range_zero, Nat.factorial] at h
      norm_num at h
      linarith
    have hpi : (3 : ℝ) < Real.pi := Real.pi_gt_three
    have hsq : 1 / delta ^ 2 < (Real.pi / delta) ^ 2 / 2 := by
      rw [div_pow, div_div, div_lt_div_iff₀ (by positivity) (by positivity)]
      have h9 : (2 : ℝ) < Real.pi ^ 2 := by nlinarith
      nlinarith [sq_pos_of_pos hdelta]
    have hpos : 0 < Real.pi / delta := by positivity
    linarith
  have h1m : 1 < (1 + delta ^ 2) * (1 - Real.exp (-(2 * x))) := by
    have hprod : Real.exp (2 * x) * Real.exp (-(2 * x)) = 1 := by
      rw [← Real.exp_add]; simp
    have hne : delta ≠ 0 := ne_of_gt hdelta
    have h2 : (1 + delta ^ 2) * Real.exp (-(2 * x)) < delta ^ 2 := by
      have hmul : (1 + 1 / delta ^ 2) * Real.exp (-(2 * x)) < 1 := by
        calc (1 + 1 / delta ^ 2) * Real.exp (-(2 * x))
            < Real.exp (2 * x) * Real.exp (-(2 * x)) :=
              mul_lt_mul_of_pos_right hexp_2x (Real.exp_pos _)
          _ = 1 := hprod
      have heq : (1 + 1 / delta ^ 2) * delta ^ 2 = 1 + delta ^ 2 := by
        field_simp [hne]; ring
      have hmul2 : (1 + 1 / delta ^ 2) * Real.exp (-(2 * x)) * delta ^ 2 < 1 * delta ^ 2 :=
        mul_lt_mul_of_pos_right hmul (sq_pos_of_pos hdelta)
      have hrearr : (1 + 1 / delta ^ 2) * Real.exp (-(2 * x)) * delta ^ 2 =
          (1 + 1 / delta ^ 2) * delta ^ 2 * Real.exp (-(2 * x)) := by ring
      rw [hrearr, heq] at hmul2
      linarith
    linarith
  have hsinh_rewrite : Real.sinh x = Real.exp x * (1 - Real.exp (-(2 * x))) / 2 := by
    rw [Real.sinh_eq]
    have h1 : Real.exp x * Real.exp (-(2 * x)) = Real.exp (-x) := by
      rw [← Real.exp_add]; congr 1; ring
    linarith
  have hprod_ge : Real.exp x ≤ 2 * (1 + delta ^ 2) * Real.sinh x := by
    rw [hsinh_rewrite]
    have h1 : 2 * (1 + delta ^ 2) * (Real.exp x * (1 - Real.exp (-(2 * x))) / 2) =
        Real.exp x * ((1 + delta ^ 2) * (1 - Real.exp (-(2 * x)))) := by ring
    rw [h1]
    nlinarith [Real.exp_pos x]
  have hprod_eq : Real.exp x * Real.exp (-x) = 1 := by rw [← Real.exp_add]; simp
  rw [div_le_iff₀ hsinh_pos, div_le_iff₀ (by positivity : 0 < 1 + delta ^ 2)]
  have hgoal : 2 * delta ^ 2 ≤ 4 * delta ^ 2 * Real.exp (-x) * (Real.sinh x * (1 + delta ^ 2)) := by
    have hstep : 2 * delta ^ 2 = 2 * delta ^ 2 * (Real.exp (-x) * Real.exp x) := by
      rw [mul_comm (Real.exp (-x)), hprod_eq, mul_one]
    rw [hstep]
    have hnonneg : 0 ≤ 2 * delta ^ 2 * Real.exp (-x) := by positivity
    have hmul := mul_le_mul_of_nonneg_left hprod_ge hnonneg
    linarith
  linarith

/-- Strict small-detuning separation between the 3-oscillator midpoint bound and the
2-oscillator endpoint extremum: `B₃(1/2) < M₂(1/2)`. -/
theorem B3_lt_M2_small : B3 (1 / 2) < M2_equal (1 / 2) := by
  have hbound := B3_asymp_upper (delta := (1 / 2 : ℝ)) (by norm_num)
  have hL : L_tone (1 / 2) = 4 / 5 := by unfold L_tone; norm_num
  have hexp_eq : -Real.pi / (2 * (1 / 2 : ℝ)) = -Real.pi := by ring
  rw [hL, hexp_eq] at hbound
  have hexp_pi : (13 : ℝ) < Real.exp Real.pi := by
    have hpi : (3 : ℝ) < Real.pi := Real.pi_gt_three
    have h1 : (13 : ℝ) ≤ Real.exp 3 := by
      have ht := Real.sum_le_exp_of_nonneg (by norm_num : (0 : ℝ) ≤ 3) 4
      simp only [Finset.sum_range_succ, Finset.sum_range_zero, Nat.factorial] at ht
      norm_num at ht
      linarith
    exact lt_of_le_of_lt h1 (Real.exp_lt_exp.mpr hpi)
  have hexp_neg : Real.exp (-Real.pi) < 1 / 13 := by
    rw [Real.exp_neg, inv_lt_comm₀ (Real.exp_pos _) (by norm_num)]
    linarith
  have hB3_lt : B3 (1 / 2) < 57 / 65 := by
    linarith
  have hM2_gt : (57 / 65 : ℝ) < M2_equal (1 / 2) := by
    unfold M2_equal
    have hsq_pos : 0 < Real.sqrt (1 + (1 / 2 : ℝ) ^ 2) := Real.sqrt_pos.mpr (by norm_num)
    rw [lt_div_iff₀ hsq_pos]
    have hsq : ((57 / 65 : ℝ) * Real.sqrt (1 + (1 / 2 : ℝ) ^ 2)) ^ 2 < (2 * (1 / 2 : ℝ)) ^ 2 := by
      rw [mul_pow, Real.sq_sqrt (by norm_num)]
      norm_num
    nlinarith [mul_nonneg (by norm_num : (0 : ℝ) ≤ 57 / 65) (le_of_lt hsq_pos)]
  linarith

end

end SeismicJointSeparation
