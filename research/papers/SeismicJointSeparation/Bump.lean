import SeismicJointSeparation.Midpoint
import Mathlib.Analysis.SpecialFunctions.ExpDeriv
import Mathlib.Analysis.Complex.ExponentialBounds

/-!
# Uniformly Feasible Midpoint Bump and Matching Exponential Lower Bound

Formalizes the constructive lower-bound bump of Paper 17
(*Sharp Bounds on Seismic Separation under a Common Response-Spectrum Constraint*):
- Compactly supported `C¹` unimodal polynomial bump `phi(s) = 16 s² (1 - s)²` on `[0, 1]`
  with exact range `[0, 1]`, `phi(1/2) = 1`, and exact total variation `∫ |phi'| = 2`,
- Scaled midpoint-dip forcing `bump_f delta t = p'(t) + p(t)` where `p(t) = 1 - (1/16) h(t)`
  and `h(t) = phi((-t - a) / w)` with `a = π / (2δ)` and `w = min(1, π / (2δ))`,
- Uniform full-spectrum feasibility `‖K eta (bump_f delta) t‖ ≤ 1` for EVERY `eta : ℝ` and
  EVERY `t : ℝ` (`bump_uniformly_feasible`),
- Strict improvement over the steady midpoint tone `‖K δ f 0 - K (-δ) f 0‖ > L_tone(δ)`
  for EVERY `δ > 0` (`bump_strictly_beats_midpoint`),
- Matching exponential lower bound
  `‖K δ f 0 - K (-δ) f 0‖ - L_tone(δ) ≥ (1 / 180) δ² e^{-π / (2δ)}` for all `0 < δ ≤ 1`
  (`bump_exponential_lower_bound`).
-/

namespace SeismicJointSeparation

noncomputable section

open Real Complex MeasureTheory Filter Topology

/-! ### Compactly Supported `C¹` Unimodal Polynomial Bump `φ` -/

/-- Explicit `C¹` unimodal polynomial bump `φ(s) = 16 s² (1 - s)²` supported on `[0, 1]`. -/
def phi (s : ℝ) : ℝ :=
  if 0 ≤ s ∧ s ≤ 1 then 16 * s ^ 2 * (1 - s) ^ 2 else 0

/-- Continuous derivative `φ'(s) = 32 s (1 - s) (1 - 2s)` supported on `[0, 1]`. -/
def phi' (s : ℝ) : ℝ :=
  if 0 ≤ s ∧ s ≤ 1 then 32 * s * (1 - s) * (1 - 2 * s) else 0

lemma phi_nonneg (s : ℝ) : 0 ≤ phi s := by
  unfold phi
  split_ifs
  · positivity
  · exact le_rfl

lemma phi_le_one (s : ℝ) : phi s ≤ 1 := by
  unfold phi
  split_ifs with h
  · have h1 : s * (1 - s) ≤ 1 / 4 := by nlinarith [sq_nonneg (s - 1 / 2)]
    have h2 : 0 ≤ s * (1 - s) := mul_nonneg h.1 (by linarith)
    have h3 : 16 * s ^ 2 * (1 - s) ^ 2 = 16 * (s * (1 - s)) ^ 2 := by ring
    rw [h3]
    nlinarith
  · norm_num

lemma phi_half : phi (1 / 2) = 1 := by
  unfold phi
  norm_num

lemma phi_zero : phi 0 = 0 := by
  unfold phi
  norm_num

lemma phi_one : phi 1 = 0 := by
  unfold phi
  norm_num

lemma phi_eq_zero_of_lt_zero {s : ℝ} (hs : s < 0) : phi s = 0 := by
  unfold phi
  rw [ite_eq_right_iff]
  intro h; linarith

lemma phi_eq_zero_of_one_lt {s : ℝ} (hs : 1 < s) : phi s = 0 := by
  unfold phi
  rw [ite_eq_right_iff]
  intro h; linarith

lemma phi'_zero : phi' 0 = 0 := by
  unfold phi'; norm_num

lemma phi'_one : phi' 1 = 0 := by
  unfold phi'; norm_num

lemma abs_phi'_le (s : ℝ) : |phi' s| ≤ 32 := by
  unfold phi'
  split_ifs with h
  · have h1 : |s| ≤ 1 := by rw [abs_of_nonneg h.1]; exact h.2
    have h2 : |1 - s| ≤ 1 := by rw [abs_of_nonneg (by linarith)]; linarith
    have h3 : |1 - 2 * s| ≤ 1 := abs_le.mpr ⟨by linarith, by linarith⟩
    rw [abs_mul, abs_mul, abs_mul, abs_of_pos (by norm_num : (0 : ℝ) < 32)]
    have hprod : |s| * |1 - s| * |1 - 2 * s| ≤ 1 := by
      have h12 : |s| * |1 - s| ≤ 1 := by nlinarith [abs_nonneg s, abs_nonneg (1 - s)]
      nlinarith [abs_nonneg s, abs_nonneg (1 - s), abs_nonneg (1 - 2 * s)]
    linarith
  · simp

lemma continuous_phi' : Continuous phi' := by
  rw [continuous_iff_continuousAt]
  intro s
  by_cases hs0 : s < 0
  · refine ContinuousAt.congr (continuousAt_const (y := (0 : ℝ))) ?_
    filter_upwards [gt_mem_nhds hs0] with x hx
    symm
    unfold phi'
    rw [ite_eq_right_iff]
    intro h; linarith
  · by_cases hs1 : 1 < s
    · refine ContinuousAt.congr (continuousAt_const (y := (0 : ℝ))) ?_
      filter_upwards [lt_mem_nhds hs1] with x hx
      symm
      unfold phi'
      rw [ite_eq_right_iff]
      intro h; linarith
    · push Not at hs0 hs1
      by_cases h0 : s = 0
      · subst h0
        rw [Metric.continuousAt_iff]
        intro ε hε
        refine ⟨min (ε / 64) 1, by positivity, fun x hx => ?_⟩
        rw [Real.dist_eq, phi'_zero, sub_zero]
        rw [Real.dist_eq, sub_zero] at hx
        unfold phi'
        split_ifs with h
        · have hx1 : |x| < ε / 64 := lt_of_lt_of_le hx (min_le_left _ _)
          have h1 : |1 - x| ≤ 1 := by rw [abs_of_nonneg (by linarith)]; linarith
          have h2 : |1 - 2 * x| ≤ 1 := abs_le.mpr ⟨by linarith, by linarith⟩
          rw [abs_mul, abs_mul, abs_mul, abs_of_pos (by norm_num : (0 : ℝ) < 32)]
          have hprod : |1 - x| * |1 - 2 * x| ≤ 1 := by
            nlinarith [abs_nonneg (1 - x), abs_nonneg (1 - 2 * x)]
          have hle : 32 * |x| * |1 - x| * |1 - 2 * x| ≤ 32 * |x| := by
            calc 32 * |x| * |1 - x| * |1 - 2 * x|
                = 32 * |x| * (|1 - x| * |1 - 2 * x|) := by ring
              _ ≤ 32 * |x| * 1 := mul_le_mul_of_nonneg_left hprod (by positivity)
              _ = 32 * |x| := mul_one _
          linarith
        · simpa using hε
      · by_cases h1 : s = 1
        · subst h1
          rw [Metric.continuousAt_iff]
          intro ε hε
          refine ⟨min (ε / 64) 1, by positivity, fun x hx => ?_⟩
          rw [Real.dist_eq, phi'_one, sub_zero]
          rw [Real.dist_eq] at hx
          unfold phi'
          split_ifs with h
          · have hx1 : |x - 1| < ε / 64 := lt_of_lt_of_le hx (min_le_left _ _)
            have h1x : |1 - x| = |x - 1| := abs_sub_comm 1 x
            have hsx : |x| ≤ 1 := by rw [abs_of_nonneg h.1]; exact h.2
            have h2x : |1 - 2 * x| ≤ 1 := abs_le.mpr ⟨by linarith, by linarith⟩
            rw [abs_mul, abs_mul, abs_mul, abs_of_pos (by norm_num : (0 : ℝ) < 32)]
            have hprod : |x| * |1 - 2 * x| ≤ 1 := by
              nlinarith [abs_nonneg x, abs_nonneg (1 - 2 * x)]
            have hle : 32 * |x| * |1 - x| * |1 - 2 * x| ≤ 32 * |1 - x| := by
              calc 32 * |x| * |1 - x| * |1 - 2 * x|
                  = 32 * |1 - x| * (|x| * |1 - 2 * x|) := by ring
                _ ≤ 32 * |1 - x| * 1 := mul_le_mul_of_nonneg_left hprod (by positivity)
                _ = 32 * |1 - x| := mul_one _
            linarith
          · simpa using hε
        · have hs_int : s ∈ Set.Ioo (0 : ℝ) 1 := ⟨lt_of_le_of_ne hs0 (Ne.symm h0), lt_of_le_of_ne hs1 h1⟩
          have hcont_poly : ContinuousAt (fun x : ℝ => 32 * x * (1 - x) * (1 - 2 * x)) s := by
            fun_prop
          refine hcont_poly.congr ?_
          filter_upwards [isOpen_Ioo.mem_nhds hs_int] with x hx
          unfold phi'
          rw [ite_eq_left_iff.mpr (fun hn => absurd ⟨le_of_lt hx.1, le_of_lt hx.2⟩ hn)]

/-- `φ` is everywhere differentiable on `ℝ` with derivative `φ'`. -/
theorem hasDerivAt_phi (s : ℝ) : HasDerivAt phi (phi' s) s := by
  by_cases hs0 : s < 0
  · have heq : phi =ᶠ[𝓝 s] fun _ => (0 : ℝ) := by
      filter_upwards [gt_mem_nhds hs0] with x hx
      exact phi_eq_zero_of_lt_zero hx
    have hval : phi' s = 0 := by unfold phi'; rw [ite_eq_right_iff]; intro h; linarith
    rw [hval]
    exact (hasDerivAt_const s (0 : ℝ)).congr_of_eventuallyEq heq
  · by_cases hs1 : 1 < s
    · have heq : phi =ᶠ[𝓝 s] fun _ => (0 : ℝ) := by
        filter_upwards [lt_mem_nhds hs1] with x hx
        exact phi_eq_zero_of_one_lt hx
      have hval : phi' s = 0 := by unfold phi'; rw [ite_eq_right_iff]; intro h; linarith
      rw [hval]
      exact (hasDerivAt_const s (0 : ℝ)).congr_of_eventuallyEq heq
    · push Not at hs0 hs1
      by_cases h0 : s = 0
      · subst h0
        rw [phi'_zero, hasDerivAt_iff_tendsto_slope_zero]
        refine squeeze_zero_norm' (a := fun t : ℝ => 16 * |t|) ?_ ?_
        · filter_upwards [self_mem_nhdsWithin] with t ht
          have htne : t ≠ 0 := ht
          simp only [zero_add, phi_zero, sub_zero, smul_eq_mul, Real.norm_eq_abs, abs_mul, abs_inv]
          unfold phi
          split_ifs with h
          · have h1 : (1 - t) ^ 2 ≤ 1 := by nlinarith [h.1, h.2]
            rw [abs_of_nonneg (by positivity : 0 ≤ 16 * t ^ 2 * (1 - t) ^ 2)]
            have htpos : 0 < t := lt_of_le_of_ne h.1 (Ne.symm htne)
            rw [abs_of_pos htpos]
            have hsimp : t⁻¹ * (16 * t ^ 2 * (1 - t) ^ 2) = 16 * t * (1 - t) ^ 2 := by
              field_simp [htne]
            rw [hsimp]
            nlinarith
          · simp
        · have htend : Tendsto (fun t : ℝ => 16 * |t|) (𝓝[≠] (0 : ℝ)) (𝓝 (16 * |(0 : ℝ)|)) :=
            (continuous_const.mul continuous_abs).continuousAt.tendsto.mono_left nhdsWithin_le_nhds
          simpa using htend
      · by_cases h1 : s = 1
        · subst h1
          rw [phi'_one, hasDerivAt_iff_tendsto_slope_zero]
          refine squeeze_zero_norm' (a := fun t : ℝ => 16 * |t|) ?_ ?_
          · filter_upwards [self_mem_nhdsWithin] with t ht
            have htne : t ≠ 0 := ht
            simp only [phi_one, sub_zero, smul_eq_mul, Real.norm_eq_abs, abs_mul, abs_inv]
            unfold phi
            split_ifs with h
            · have h1t : (1 + t) ^ 2 ≤ 1 := by nlinarith [h.1, h.2]
              have hneg : t < 0 := lt_of_le_of_ne (by linarith [h.2]) htne
              rw [abs_of_nonneg (by positivity : 0 ≤ 16 * (1 + t) ^ 2 * (1 - (1 + t)) ^ 2),
                abs_of_neg hneg]
              have hsimp : (-t)⁻¹ * (16 * (1 + t) ^ 2 * (1 - (1 + t)) ^ 2) = 16 * (-t) * (1 + t) ^ 2 := by
                field_simp [htne]; ring
              rw [hsimp]
              nlinarith
            · simp
          · have htend : Tendsto (fun t : ℝ => 16 * |t|) (𝓝[≠] (0 : ℝ)) (𝓝 (16 * |(0 : ℝ)|)) :=
              (continuous_const.mul continuous_abs).continuousAt.tendsto.mono_left nhdsWithin_le_nhds
            simpa using htend
        · have hs_int : s ∈ Set.Ioo (0 : ℝ) 1 := ⟨lt_of_le_of_ne hs0 (Ne.symm h0), lt_of_le_of_ne hs1 h1⟩
          have heq : phi =ᶠ[𝓝 s] fun x => 16 * x ^ 2 * (1 - x) ^ 2 := by
            filter_upwards [isOpen_Ioo.mem_nhds hs_int] with x hx
            unfold phi
            rw [ite_eq_left_iff.mpr (fun hn => absurd ⟨le_of_lt hx.1, le_of_lt hx.2⟩ hn)]
          have hval : phi' s = 32 * s * (1 - s) * (1 - 2 * s) := by
            unfold phi'
            rw [ite_eq_left_iff.mpr (fun hn => absurd ⟨le_of_lt hs_int.1, le_of_lt hs_int.2⟩ hn)]
          rw [hval]
          have hd1 : HasDerivAt (fun x : ℝ => 16 * x ^ 2) (32 * s) s := by
            convert ((hasDerivAt_pow 2 s).const_mul (16 : ℝ)) using 1; ring
          have hd2 : HasDerivAt (fun x : ℝ => (1 - x) ^ 2) (-2 * (1 - s)) s := by
            have hsub : HasDerivAt (fun x : ℝ => 1 - x) (-1) s := by
              simpa using (hasDerivAt_id s).const_sub (1 : ℝ)
            convert (hsub.pow 2) using 1; ring
          have hd : HasDerivAt (fun x : ℝ => 16 * x ^ 2 * (1 - x) ^ 2)
              (32 * s * (1 - s) * (1 - 2 * s)) s := by
            convert hd1.mul hd2 using 1; ring
          exact hd.congr_of_eventuallyEq heq

/-- Exact total variation of the unimodal bump `φ`: `∫_ℝ |φ'(s)| ds = 2`. -/
theorem integral_abs_phi' : ∫ s : ℝ, |phi' s| = 2 := by
  have hsupp : ∀ s ∉ Set.Ioc (0 : ℝ) 1, |phi' s| = 0 := by
    intro s hs
    simp only [Set.mem_Ioc, not_and_or, not_le, not_lt] at hs
    rcases hs with hs | hs
    · by_cases h0 : s = 0
      · subst h0; simp [phi'_zero]
      · have : s < 0 := lt_of_le_of_ne hs h0
        unfold phi'; rw [ite_eq_right_iff.mpr (fun h => by linarith)]; simp
    · unfold phi'; rw [ite_eq_right_iff.mpr (fun h => by linarith)]; simp
  have hfull : ∫ s : ℝ, |phi' s| = ∫ s in Set.Ioc (0 : ℝ) 1, |phi' s| := by
    rw [← integral_indicator measurableSet_Ioc]
    congr 1 with s
    by_cases hs : s ∈ Set.Ioc (0 : ℝ) 1
    · simp [Set.indicator_of_mem, hs]
    · simp [Set.indicator_of_notMem, hs, hsupp s hs]
  rw [hfull, ← intervalIntegral.integral_of_le (by norm_num : (0 : ℝ) ≤ 1)]
  have hcont_abs : Continuous (fun s : ℝ => |phi' s|) := continuous_abs.comp continuous_phi'
  rw [← intervalIntegral.integral_add_adjacent_intervals
    (hcont_abs.intervalIntegrable 0 (1 / 2)) (hcont_abs.intervalIntegrable (1 / 2) 1)]
  have hleft : ∫ s in (0 : ℝ)..(1 / 2), |phi' s| = 1 := by
    have hcongr : ∫ s in (0 : ℝ)..(1 / 2), |phi' s| = ∫ s in (0 : ℝ)..(1 / 2), phi' s := by
      refine intervalIntegral.integral_congr (fun s hs => ?_)
      rw [Set.uIcc_of_le (by norm_num : (0 : ℝ) ≤ 1 / 2)] at hs
      have hge : 0 ≤ phi' s := by
        unfold phi'
        rw [ite_eq_left_iff.mpr (fun hn => absurd ⟨hs.1, by linarith [hs.2]⟩ hn)]
        have hs0 : 0 ≤ s := hs.1
        have h1s : 0 ≤ 1 - s := by linarith [hs.2]
        have h2s : 0 ≤ 1 - 2 * s := by linarith [hs.2]
        positivity
      exact abs_of_nonneg hge
    rw [hcongr, intervalIntegral.integral_eq_sub_of_hasDerivAt (fun s _ => hasDerivAt_phi s)
      (continuous_phi'.intervalIntegrable 0 (1 / 2)), phi_half, phi_zero, sub_zero]
  have hright : ∫ s in (1 / 2 : ℝ)..1, |phi' s| = 1 := by
    have hcongr : ∫ s in (1 / 2 : ℝ)..1, |phi' s| = ∫ s in (1 / 2 : ℝ)..1, -phi' s := by
      refine intervalIntegral.integral_congr (fun s hs => ?_)
      rw [Set.uIcc_of_le (by norm_num : (1 / 2 : ℝ) ≤ 1)] at hs
      have hle : phi' s ≤ 0 := by
        unfold phi'
        rw [ite_eq_left_iff.mpr (fun hn => absurd ⟨by linarith [hs.1], hs.2⟩ hn)]
        have h1 : 0 ≤ 32 * s * (1 - s) := by
          have : 0 ≤ s := by linarith [hs.1]
          have : 0 ≤ 1 - s := by linarith [hs.2]
          positivity
        have h2 : 1 - 2 * s ≤ 0 := by linarith [hs.1]
        nlinarith
      exact abs_of_nonpos hle
    rw [hcongr, intervalIntegral.integral_neg,
      intervalIntegral.integral_eq_sub_of_hasDerivAt (fun s _ => hasDerivAt_phi s)
        (continuous_phi'.intervalIntegrable (1 / 2) 1), phi_one, phi_half]
    norm_num
  rw [hleft, hright]
  norm_num

/-! ### Scaled Midpoint-Dip Input `bump_f` -/

/-- First negative half-wave onset `a(δ) = π / (2δ)`. -/
def bump_a (delta : ℝ) : ℝ := Real.pi / (2 * delta)

/-- Bump support width `w(δ) = min(1, π / (2δ))`. -/
def bump_w (delta : ℝ) : ℝ := min 1 (Real.pi / (2 * delta))

/-- Fixed bump amplitude `ε = 1 / 16`. -/
def bump_eps : ℝ := 1 / 16

/-- Scaled midpoint dip `h(t) = φ((-t - a) / w)` supported on `[-(a + w), -a]`. -/
def bump_h (delta t : ℝ) : ℝ :=
  phi ((-t - bump_a delta) / bump_w delta)

/-- Derivative `h'(t) = -(1 / w) φ'((-t - a) / w)`. -/
def bump_h' (delta t : ℝ) : ℝ :=
  -(1 / bump_w delta) * phi' ((-t - bump_a delta) / bump_w delta)

/-- Target midpoint-oscillator trajectory `p(t) = 1 - ε h(t)`. -/
def bump_p (delta t : ℝ) : ℝ :=
  1 - bump_eps * bump_h delta t

/-- Derivative `p'(t) = -ε h'(t)`. -/
def bump_p' (delta t : ℝ) : ℝ :=
  -bump_eps * bump_h' delta t

/-- Explicit forcing `f(t) = p'(t) + p(t)` inducing `K 0 f = p`. -/
def bump_f (delta t : ℝ) : ℂ :=
  ((bump_p' delta t + bump_p delta t : ℝ) : ℂ)

lemma bump_a_pos {delta : ℝ} (hdelta : 0 < delta) : 0 < bump_a delta := by
  unfold bump_a; positivity

lemma bump_w_pos {delta : ℝ} (hdelta : 0 < delta) : 0 < bump_w delta := by
  unfold bump_w
  exact lt_min zero_lt_one (by positivity)

lemma bump_w_le_one (delta : ℝ) : bump_w delta ≤ 1 := min_le_left _ _

lemma bump_w_le_a (delta : ℝ) : bump_w delta ≤ bump_a delta := min_le_right _ _

lemma bump_h_nonneg (delta t : ℝ) : 0 ≤ bump_h delta t := phi_nonneg _

lemma bump_h_le_one (delta t : ℝ) : bump_h delta t ≤ 1 := phi_le_one _

lemma hasDerivAt_bump_h (delta t : ℝ) :
    HasDerivAt (bump_h delta) (bump_h' delta t) t := by
  unfold bump_h bump_h'
  have hlin : HasDerivAt (fun x : ℝ => (-x - bump_a delta) / bump_w delta) (-(1 / bump_w delta)) t := by
    have h1 : HasDerivAt (fun x : ℝ => -x - bump_a delta) (-1) t := by
      simpa using ((hasDerivAt_id t).neg).sub_const (bump_a delta)
    convert h1.div_const (bump_w delta) using 1
    ring
  have hc := (hasDerivAt_phi ((-t - bump_a delta) / bump_w delta)).comp t hlin
  change HasDerivAt (phi ∘ fun x : ℝ => (-x - bump_a delta) / bump_w delta) _ t
  convert hc using 1
  ring

lemma continuous_bump_h (delta : ℝ) : Continuous (bump_h delta) :=
  continuous_iff_continuousAt.mpr (fun t => (hasDerivAt_bump_h delta t).continuousAt)

lemma continuous_bump_h' (delta : ℝ) : Continuous (bump_h' delta) := by
  unfold bump_h'
  exact continuous_const.mul (continuous_phi'.comp
    (((continuous_neg.sub continuous_const).div_const (bump_w delta))))

lemma abs_bump_h'_le {delta : ℝ} (hdelta : 0 < delta) (t : ℝ) :
    |bump_h' delta t| ≤ 32 / bump_w delta := by
  unfold bump_h'
  have hw : 0 < bump_w delta := bump_w_pos hdelta
  rw [abs_mul, abs_neg, abs_of_pos (by positivity : 0 < 1 / bump_w delta)]
  have hle := abs_phi'_le ((-t - bump_a delta) / bump_w delta)
  calc 1 / bump_w delta * |phi' ((-t - bump_a delta) / bump_w delta)|
      ≤ 1 / bump_w delta * 32 := mul_le_mul_of_nonneg_left hle (by positivity)
    _ = 32 / bump_w delta := by ring

lemma continuous_bump_f (delta : ℝ) : Continuous (bump_f delta) := by
  unfold bump_f bump_p bump_p'
  exact Complex.continuous_ofReal.comp
    ((continuous_const.mul (continuous_bump_h' delta)).add
      (continuous_const.sub (continuous_const.mul (continuous_bump_h delta))))

lemma norm_bump_f_le {delta : ℝ} (hdelta : 0 < delta) (t : ℝ) :
    ‖bump_f delta t‖ ≤ 1 + bump_eps * (1 + 32 / bump_w delta) := by
  unfold bump_f bump_p bump_p'
  rw [Complex.norm_real, Real.norm_eq_abs]
  have hh0 : 0 ≤ bump_h delta t := bump_h_nonneg delta t
  have hh1 : bump_h delta t ≤ 1 := bump_h_le_one delta t
  have hh' : |bump_h' delta t| ≤ 32 / bump_w delta := abs_bump_h'_le hdelta t
  have heps : 0 ≤ bump_eps := by unfold bump_eps; norm_num
  have h1 : |-bump_eps * bump_h' delta t| ≤ bump_eps * (32 / bump_w delta) := by
    rw [abs_mul, abs_neg, abs_of_nonneg heps]
    exact mul_le_mul_of_nonneg_left hh' heps
  have h2 : |1 - bump_eps * bump_h delta t| ≤ 1 + bump_eps := by
    rw [abs_le]
    constructor <;> nlinarith
  have htri := abs_add_le (-bump_eps * bump_h' delta t) (1 - bump_eps * bump_h delta t)
  linarith

lemma integrable_abs_phi' : Integrable (fun s : ℝ => |phi' s|) volume := by
  have hsupp : ∀ s ∉ Set.Icc (0 : ℝ) 1, |phi' s| = 0 := by
    intro s hs
    unfold phi'
    rw [ite_eq_right_iff.mpr (fun h => absurd ⟨h.1, h.2⟩ hs)]
    simp
  have hrew : (fun s : ℝ => |phi' s|) = Set.indicator (Set.Icc 0 1) (fun s => |phi' s|) := by
    ext s
    by_cases hs : s ∈ Set.Icc (0 : ℝ) 1
    · simp [Set.indicator_of_mem, hs]
    · simp [Set.indicator_of_notMem, hs, hsupp s hs]
  rw [hrew, integrable_indicator_iff measurableSet_Icc]
  exact (continuous_abs.comp continuous_phi').continuousOn.integrableOn_Icc

lemma integrable_abs_bump_h' {delta : ℝ} (hdelta : 0 < delta) :
    Integrable (fun s : ℝ => |bump_h' delta s|) volume := by
  have hw : 0 < bump_w delta := bump_w_pos hdelta
  have hrew : (fun s : ℝ => |bump_h' delta s|) =
      fun s => (1 / bump_w delta) * |phi' (((-bump_a delta) - s) / bump_w delta)| := by
    ext s
    unfold bump_h'
    rw [abs_mul, abs_neg, abs_of_pos (by positivity : 0 < 1 / bump_w delta),
      show -s - bump_a delta = -bump_a delta - s by ring]
  rw [hrew]
  have hdiv : Integrable (fun u : ℝ => |phi' (u / bump_w delta)|) volume :=
    integrable_abs_phi'.comp_div (ne_of_gt hw)
  exact (hdiv.comp_sub_left (-bump_a delta)).const_mul (1 / bump_w delta)

lemma integral_abs_bump_h' {delta : ℝ} (hdelta : 0 < delta) :
    ∫ s : ℝ, |bump_h' delta s| = 2 := by
  have hw : 0 < bump_w delta := bump_w_pos hdelta
  have hrew : (fun s : ℝ => |bump_h' delta s|) =
      fun s => (1 / bump_w delta) * |phi' (((-bump_a delta) - s) / bump_w delta)| := by
    ext s
    unfold bump_h'
    rw [abs_mul, abs_neg, abs_of_pos (by positivity : 0 < 1 / bump_w delta),
      show -s - bump_a delta = -bump_a delta - s by ring]
  rw [hrew, integral_const_mul]
  have hsub : ∫ s : ℝ, |phi' (((-bump_a delta) - s) / bump_w delta)| =
      ∫ u : ℝ, |phi' (u / bump_w delta)| :=
    MeasureTheory.integral_sub_left_eq_self (μ := volume) (fun u => |phi' (u / bump_w delta)|)
      (-bump_a delta)
  rw [hsub, Measure.integral_comp_div (fun s => |phi' s|) (bump_w delta),
    abs_of_pos hw, smul_eq_mul, integral_abs_phi']
  have hne : bump_w delta ≠ 0 := ne_of_gt hw
  field_simp [hne]

/-! ### Perturbation Operator `V_eta` and Uniform Full-Spectrum Feasibility -/

/-- Auxiliary perturbation response `V_η(t) = K_η(h + h')(t)`. -/
def bump_V (eta delta t : ℝ) : ℂ :=
  K eta (fun s => ((bump_h delta s + bump_h' delta s : ℝ) : ℂ)) t

lemma K_bump_f_eq {delta : ℝ} (hdelta : 0 < delta) (eta t : ℝ) :
    K eta (bump_f delta) t = 1 / (1 + Complex.I * (eta : ℂ)) - (bump_eps : ℂ) * bump_V eta delta t := by
  have hmeas_h : AEStronglyMeasurable (fun s => ((bump_h delta s + bump_h' delta s : ℝ) : ℂ)) volume :=
    (Complex.continuous_ofReal.comp ((continuous_bump_h delta).add (continuous_bump_h' delta))).aestronglyMeasurable
  have hbd_h : ∀ s, ‖((bump_h delta s + bump_h' delta s : ℝ) : ℂ)‖ ≤ 1 + 32 / bump_w delta := by
    intro s
    rw [Complex.norm_real, Real.norm_eq_abs]
    have h1 : |bump_h delta s| ≤ 1 := by
      rw [abs_of_nonneg (bump_h_nonneg delta s)]; exact bump_h_le_one delta s
    have h2 : |bump_h' delta s| ≤ 32 / bump_w delta := abs_bump_h'_le hdelta s
    linarith [abs_add_le (bump_h delta s) (bump_h' delta s)]
  have hrew : bump_f delta = fun s =>
      (1 : ℂ) - (bump_eps : ℂ) * ((bump_h delta s + bump_h' delta s : ℝ) : ℂ) := by
    ext s; unfold bump_f bump_p bump_p'; push_cast; ring
  rw [hrew, K_sub eta aestronglyMeasurable_const (fun _ => by simp : ∀ _ : ℝ, ‖(1 : ℂ)‖ ≤ 1)
    (hmeas_h.const_mul (bump_eps : ℂ))
    (fun s => by
      rw [norm_mul, Complex.norm_real, Real.norm_eq_abs, abs_of_nonneg (by unfold bump_eps; norm_num)]
      exact mul_le_mul_of_nonneg_left (hbd_h s) (by unfold bump_eps; norm_num)) t,
    K_const, K_const_mul, bump_V]

/-- Exact integration-by-parts identity for the perturbation response:
`V_η(t) = h(t) - i η K_η(h)(t)`. -/
lemma bump_V_ibp {delta : ℝ} (hdelta : 0 < delta) (eta t : ℝ) :
    bump_V eta delta t =
      (bump_h delta t : ℂ) - Complex.I * (eta : ℂ) * K eta (fun s => (bump_h delta s : ℂ)) t := by
  have hderiv : ∀ u ∈ Set.Ici (0 : ℝ),
      HasDerivAt (fun x : ℝ => ker eta x * (bump_h delta (t - x) : ℂ))
        (-ker eta u * ((bump_h delta (t - u) + bump_h' delta (t - u) : ℝ) : ℂ) -
          Complex.I * (eta : ℂ) * (ker eta u * (bump_h delta (t - u) : ℂ))) u := by
    intro u _
    have h1 := hasDerivAt_ker eta u
    have hsub : HasDerivAt (fun x : ℝ => t - x) (-1) u := by
      simpa using (hasDerivAt_id u).const_sub t
    have h2 : HasDerivAt (fun x : ℝ => (bump_h delta (t - x) : ℂ)) (-(bump_h' delta (t - u) : ℂ)) u := by
      have hc := ((hasDerivAt_bump_h delta (t - u)).comp u hsub).ofReal_comp
      simpa using hc
    convert h1.mul h2 using 1
    push_cast
    ring
  have hmeas_sum : AEStronglyMeasurable (fun s => ((bump_h delta s + bump_h' delta s : ℝ) : ℂ)) volume :=
    (Complex.continuous_ofReal.comp ((continuous_bump_h delta).add (continuous_bump_h' delta))).aestronglyMeasurable
  have hbd_sum : ∀ s, ‖((bump_h delta s + bump_h' delta s : ℝ) : ℂ)‖ ≤ 1 + 32 / bump_w delta := by
    intro s
    rw [Complex.norm_real, Real.norm_eq_abs]
    have h1 : |bump_h delta s| ≤ 1 := by
      rw [abs_of_nonneg (bump_h_nonneg delta s)]; exact bump_h_le_one delta s
    have h2 : |bump_h' delta s| ≤ 32 / bump_w delta := abs_bump_h'_le hdelta s
    linarith [abs_add_le (bump_h delta s) (bump_h' delta s)]
  have hmeas_h : AEStronglyMeasurable (fun s => (bump_h delta s : ℂ)) volume :=
    (Complex.continuous_ofReal.comp (continuous_bump_h delta)).aestronglyMeasurable
  have hbd_h : ∀ s, ‖(bump_h delta s : ℂ)‖ ≤ 1 := by
    intro s
    rw [Complex.norm_real, Real.norm_eq_abs, abs_of_nonneg (bump_h_nonneg delta s)]
    exact bump_h_le_one delta s
  have hint1 : IntegrableOn (fun u => -ker eta u * ((bump_h delta (t - u) + bump_h' delta (t - u) : ℝ) : ℂ))
      (Set.Ioi 0) volume := by
    have h := (integrableOn_K_integrand eta hmeas_sum hbd_sum t).neg
    have hrew : (fun u => -ker eta u * ((bump_h delta (t - u) + bump_h' delta (t - u) : ℝ) : ℂ)) =
        -fun u => ker eta u * ((bump_h delta (t - u) + bump_h' delta (t - u) : ℝ) : ℂ) := by
      ext u; simp [Pi.neg_apply]
    rwa [hrew]
  have hint2 : IntegrableOn (fun u => Complex.I * (eta : ℂ) * (ker eta u * (bump_h delta (t - u) : ℂ)))
      (Set.Ioi 0) volume :=
    (integrableOn_K_integrand eta hmeas_h hbd_h t).const_mul (Complex.I * (eta : ℂ))
  have htend : Tendsto (fun u : ℝ => ker eta u * (bump_h delta (t - u) : ℂ)) atTop (𝓝 0) := by
    rw [tendsto_zero_iff_norm_tendsto_zero]
    refine squeeze_zero (fun _ => norm_nonneg _) (fun u => ?_)
      (Real.tendsto_exp_atBot.comp tendsto_neg_atTop_atBot)
    rw [norm_mul, norm_ker]
    exact mul_le_of_le_one_right (Real.exp_nonneg _) (hbd_h (t - u))
  have hint := integral_Ioi_of_hasDerivAt_of_tendsto' hderiv (hint1.sub hint2) htend
  rw [integral_sub hint1 hint2, ker_zero, one_mul, sub_zero] at hint
  have hI1 : ∫ u in Set.Ioi (0 : ℝ), -ker eta u * ((bump_h delta (t - u) + bump_h' delta (t - u) : ℝ) : ℂ) =
      -bump_V eta delta t := by
    rw [bump_V, K_eq_ker, ← integral_neg]
    congr 1 with u; ring
  have hI2 : ∫ u in Set.Ioi (0 : ℝ), Complex.I * (eta : ℂ) * (ker eta u * (bump_h delta (t - u) : ℂ)) =
      Complex.I * (eta : ℂ) * K eta (fun s => (bump_h delta s : ℂ)) t := by
    rw [integral_const_mul, K_eq_ker]
  rw [hI1, hI2] at hint
  linear_combination -hint

lemma K_zero_bump_f {delta : ℝ} (hdelta : 0 < delta) (t : ℝ) :
    K 0 (bump_f delta) t = (bump_p delta t : ℂ) := by
  rw [K_bump_f_eq hdelta 0 t, bump_V_ibp hdelta 0 t]
  unfold bump_p
  simp

lemma norm_bump_V_le_three {delta : ℝ} (hdelta : 0 < delta) (eta t : ℝ) :
    ‖bump_V eta delta t‖ ≤ 3 := by
  have hmeas_h : AEStronglyMeasurable (fun s => (bump_h delta s : ℂ)) volume :=
    (Complex.continuous_ofReal.comp (continuous_bump_h delta)).aestronglyMeasurable
  have hbd_h : ∀ s, ‖(bump_h delta s : ℂ)‖ ≤ 1 := by
    intro s
    rw [Complex.norm_real, Real.norm_eq_abs, abs_of_nonneg (bump_h_nonneg delta s)]
    exact bump_h_le_one delta s
  have hmeas_h' : AEStronglyMeasurable (fun s => (bump_h' delta s : ℂ)) volume :=
    (Complex.continuous_ofReal.comp (continuous_bump_h' delta)).aestronglyMeasurable
  have hbd_h' : ∀ s, ‖(bump_h' delta s : ℂ)‖ ≤ 32 / bump_w delta := by
    intro s
    rw [Complex.norm_real, Real.norm_eq_abs]
    exact abs_bump_h'_le hdelta s
  have hsplit : bump_V eta delta t =
      K eta (fun s => (bump_h delta s : ℂ)) t + K eta (fun s => (bump_h' delta s : ℂ)) t := by
    unfold bump_V
    have hrew : (fun s => ((bump_h delta s + bump_h' delta s : ℝ) : ℂ)) =
        fun s => (bump_h delta s : ℂ) + (bump_h' delta s : ℂ) := by ext s; push_cast; rfl
    rw [hrew]
    exact K_add eta hmeas_h hbd_h hmeas_h' hbd_h' t
  rw [hsplit]
  have h1 : ‖K eta (fun s => (bump_h delta s : ℂ)) t‖ ≤ 1 := norm_K_le eta hmeas_h hbd_h t
  have h2 : ‖K eta (fun s => (bump_h' delta s : ℂ)) t‖ ≤ 2 := by
    rw [K_eq_ker]
    have hint_full : Integrable (fun u : ℝ => |bump_h' delta (t - u)|) volume :=
      (integrable_abs_bump_h' hdelta).comp_sub_left t
    calc ‖∫ u in Set.Ioi (0 : ℝ), ker eta u * (bump_h' delta (t - u) : ℂ)‖
        ≤ ∫ u in Set.Ioi (0 : ℝ), ‖ker eta u * (bump_h' delta (t - u) : ℂ)‖ :=
          norm_integral_le_integral_norm _
      _ ≤ ∫ u in Set.Ioi (0 : ℝ), |bump_h' delta (t - u)| := by
          refine setIntegral_mono_on (integrableOn_K_integrand eta hmeas_h' hbd_h' t).norm
            hint_full.integrableOn measurableSet_Ioi (fun u hu => ?_)
          rw [norm_mul, norm_ker, Complex.norm_real, Real.norm_eq_abs]
          have hexp : Real.exp (-u) ≤ 1 := Real.exp_le_one_iff.mpr (by linarith [Set.mem_Ioi.mp hu])
          exact mul_le_of_le_one_left (abs_nonneg _) hexp
      _ ≤ ∫ u : ℝ, |bump_h' delta (t - u)| :=
          setIntegral_le_integral hint_full (ae_of_all _ (fun _ => abs_nonneg _))
      _ = ∫ s : ℝ, |bump_h' delta s| :=
          MeasureTheory.integral_sub_left_eq_self (μ := volume) (fun s => |bump_h' delta s|) t
      _ = 2 := integral_abs_bump_h' hdelta
  calc ‖K eta (fun s => (bump_h delta s : ℂ)) t + K eta (fun s => (bump_h' delta s : ℂ)) t‖
      ≤ ‖K eta (fun s => (bump_h delta s : ℂ)) t‖ + ‖K eta (fun s => (bump_h' delta s : ℂ)) t‖ :=
        norm_add_le _ _
    _ ≤ 1 + 2 := add_le_add h1 h2
    _ = 3 := by norm_num

private lemma abs_im_K_bump_h_le (delta eta t : ℝ) :
    |(K eta (fun s => (bump_h delta s : ℂ)) t).im| ≤ |eta| := by
  have hmeas_h : AEStronglyMeasurable (fun s => (bump_h delta s : ℂ)) volume :=
    (Complex.continuous_ofReal.comp (continuous_bump_h delta)).aestronglyMeasurable
  have hbd_h : ∀ s, ‖(bump_h delta s : ℂ)‖ ≤ 1 := by
    intro s
    rw [Complex.norm_real, Real.norm_eq_abs, abs_of_nonneg (bump_h_nonneg delta s)]
    exact bump_h_le_one delta s
  have hint := integrableOn_K_integrand eta hmeas_h hbd_h t
  have him_comm : (K eta (fun s => (bump_h delta s : ℂ)) t).im =
      ∫ u in Set.Ioi (0 : ℝ), (ker eta u * (bump_h delta (t - u) : ℂ)).im := by
    rw [K_eq_ker]
    exact (Complex.imCLM.integral_comp_comm hint).symm
  rw [him_comm]
  have him_eval : ∀ u : ℝ, (ker eta u * (bump_h delta (t - u) : ℂ)).im =
      -Real.exp (-u) * Real.sin (eta * u) * bump_h delta (t - u) := by
    intro u
    rw [Complex.mul_im, Complex.ofReal_re, Complex.ofReal_im, mul_zero, zero_add]
    unfold ker
    have hre : (-(1 + Complex.I * (eta : ℂ)) * (u : ℂ)).re = -u := by
      simp [Complex.mul_re, Complex.add_re, Complex.ofReal_re, Complex.ofReal_im,
        Complex.I_re, Complex.I_im]
    have him : (-(1 + Complex.I * (eta : ℂ)) * (u : ℂ)).im = -(eta * u) := by
      simp [Complex.mul_im, Complex.add_im, Complex.ofReal_re, Complex.ofReal_im,
        Complex.I_re, Complex.I_im]
    rw [Complex.exp_im, hre, him, Real.sin_neg]
    ring
  have hnorm_le : |∫ u in Set.Ioi (0 : ℝ), (ker eta u * (bump_h delta (t - u) : ℂ)).im| ≤
      ∫ u in Set.Ioi (0 : ℝ), |eta| * (u * Real.exp (-u)) := by
    rw [← Real.norm_eq_abs]
    calc ‖∫ u in Set.Ioi (0 : ℝ), (ker eta u * (bump_h delta (t - u) : ℂ)).im‖
        ≤ ∫ u in Set.Ioi (0 : ℝ), ‖(ker eta u * (bump_h delta (t - u) : ℂ)).im‖ :=
          norm_integral_le_integral_norm _
      _ ≤ ∫ u in Set.Ioi (0 : ℝ), |eta| * (u * Real.exp (-u)) := by
          refine setIntegral_mono_on (Complex.imCLM.integrable_comp hint).norm
            (integrableOn_mul_exp_neg_Ioi.const_mul |eta|) measurableSet_Ioi (fun u hu => ?_)
          rw [Real.norm_eq_abs, him_eval u, abs_mul, abs_mul, abs_neg,
            abs_of_pos (Real.exp_pos _), abs_of_nonneg (bump_h_nonneg delta (t - u))]
          have hsin : |Real.sin (eta * u)| ≤ |eta| * u := by
            calc |Real.sin (eta * u)| ≤ |eta * u| := Real.abs_sin_le_abs
              _ = |eta| * |u| := abs_mul eta u
              _ = |eta| * u := by rw [abs_of_pos (Set.mem_Ioi.mp hu)]
          have hh : bump_h delta (t - u) ≤ 1 := bump_h_le_one delta (t - u)
          have hu0 : 0 ≤ u := le_of_lt (Set.mem_Ioi.mp hu)
          calc Real.exp (-u) * |Real.sin (eta * u)| * bump_h delta (t - u)
              ≤ Real.exp (-u) * |Real.sin (eta * u)| :=
                mul_le_of_le_one_right (mul_nonneg (Real.exp_nonneg _) (abs_nonneg _)) hh
            _ ≤ Real.exp (-u) * (|eta| * u) :=
                mul_le_mul_of_nonneg_left hsin (Real.exp_nonneg _)
            _ = |eta| * (u * Real.exp (-u)) := by ring
  calc |∫ u in Set.Ioi (0 : ℝ), (ker eta u * (bump_h delta (t - u) : ℂ)).im|
      ≤ ∫ u in Set.Ioi (0 : ℝ), |eta| * (u * Real.exp (-u)) := hnorm_le
    _ = |eta| * ∫ u in Set.Ioi (0 : ℝ), u * Real.exp (-u) := integral_const_mul |eta| _
    _ = |eta| := by rw [integral_mul_exp_neg_Ioi, mul_one]

/-- **Uniform Full-Spectrum Feasibility**: for EVERY `δ > 0`, EVERY frequency detuning `η : ℝ`,
and EVERY time `t : ℝ`, the bumped forcing `bump_f delta` satisfies `‖K η (bump_f δ) t‖ ≤ 1`. -/
theorem bump_uniformly_feasible {delta : ℝ} (hdelta : 0 < delta) (eta t : ℝ) :
    ‖K eta (bump_f delta) t‖ ≤ 1 := by
  rw [K_bump_f_eq hdelta eta t]
  set b : ℂ := 1 / (1 + Complex.I * (eta : ℂ))
  set V : ℂ := bump_V eta delta t
  have hb_norm : ‖b‖ = 1 / Real.sqrt (1 + eta ^ 2) := by
    dsimp only [b]
    rw [norm_div, norm_one, norm_one_add_I_mul]
  by_cases heta : 1 ≤ |eta|
  · -- Case 1: |η| ≥ 1
    have hV_bd : ‖V‖ ≤ 3 := norm_bump_V_le_three hdelta eta t
    have hsq_ge : 2 ≤ 1 + eta ^ 2 := by
      have : 1 ≤ eta ^ 2 := by nlinarith [sq_abs eta]
      linarith
    have hb_le : ‖b‖ ≤ 1 / Real.sqrt 2 := by
      rw [hb_norm]
      exact one_div_le_one_div_of_le (Real.sqrt_pos.mpr (by norm_num)) (Real.sqrt_le_sqrt hsq_ge)
    have h1s2 : 1 / Real.sqrt 2 ≤ 13 / 16 := by
      rw [div_le_div_iff₀ (Real.sqrt_pos.mpr (by norm_num)) (by norm_num)]
      have hsq : (16 : ℝ) ^ 2 ≤ (13 * Real.sqrt 2) ^ 2 := by
        rw [mul_pow, Real.sq_sqrt (by norm_num)]
        norm_num
      nlinarith [Real.sqrt_nonneg 2]
    calc ‖b - (bump_eps : ℂ) * V‖
        ≤ ‖b‖ + ‖(bump_eps : ℂ) * V‖ := norm_sub_le _ _
      _ = ‖b‖ + bump_eps * ‖V‖ := by
          rw [norm_mul, Complex.norm_real, Real.norm_eq_abs,
            abs_of_nonneg (by unfold bump_eps; norm_num)]
      _ ≤ 1 / Real.sqrt 2 + bump_eps * 3 := by
          have heps0 : 0 ≤ bump_eps := by unfold bump_eps; norm_num
          gcongr
      _ ≤ 13 / 16 + (1 / 16) * 3 := by unfold bump_eps; linarith
      _ = 1 := by norm_num
  · -- Case 2: |η| < 1
    push Not at heta
    have heta_sq : eta ^ 2 ≤ 1 := by nlinarith [sq_abs eta, abs_nonneg eta]
    set h : ℝ := bump_h delta t
    set H : ℂ := K eta (fun s => (bump_h delta s : ℂ)) t
    have hh0 : 0 ≤ h := bump_h_nonneg delta t
    have hh1 : h ≤ 1 := bump_h_le_one delta t
    have hH_norm : ‖H‖ ≤ 1 := by
      refine norm_K_le eta (Complex.continuous_ofReal.comp (continuous_bump_h delta)).aestronglyMeasurable
        (fun s => ?_) t
      dsimp only [Function.comp_apply]
      rw [Complex.norm_real, Real.norm_eq_abs, abs_of_nonneg (bump_h_nonneg delta s)]
      exact bump_h_le_one delta s
    have hH_im : |H.im| ≤ |eta| := abs_im_K_bump_h_le delta eta t
    have hV_eq : V = (h : ℂ) - Complex.I * (eta : ℂ) * H := bump_V_ibp hdelta eta t
    -- Bound 1: ‖V‖² ≤ 2 h² + 2 η²
    have hV_sq : ‖V‖ ^ 2 ≤ 2 * h ^ 2 + 2 * eta ^ 2 := by
      have htri : ‖V‖ ≤ h + |eta| := by
        rw [hV_eq]
        calc ‖(h : ℂ) - Complex.I * (eta : ℂ) * H‖
            ≤ ‖(h : ℂ)‖ + ‖Complex.I * (eta : ℂ) * H‖ := norm_sub_le _ _
          _ = h + |eta| * ‖H‖ := by
              rw [Complex.norm_real, Real.norm_eq_abs, abs_of_nonneg hh0,
                norm_mul, norm_mul, Complex.norm_I, one_mul, Complex.norm_real, Real.norm_eq_abs]
          _ ≤ h + |eta| * 1 := by gcongr
          _ = h + |eta| := by ring
      have hsq : ‖V‖ ^ 2 ≤ (h + |eta|) ^ 2 :=
        pow_le_pow_left₀ (norm_nonneg _) htri 2
      have hcs : (h + |eta|) ^ 2 ≤ 2 * h ^ 2 + 2 * eta ^ 2 := by
        nlinarith [sq_nonneg (h - |eta|), sq_abs eta]
      linarith
    -- Bound 2: Re(conj b * V) ≥ h / 2 - 2 η²
    have hRe_ge : h / 2 - 2 * eta ^ 2 ≤ (starRingEnd ℂ b * V).re := by
      have hconj_b : starRingEnd ℂ b = (1 + Complex.I * (eta : ℂ)) / (((1 + eta ^ 2 : ℝ) : ℂ)) := by
        dsimp only [b]
        have h1 : (1 + Complex.I * (eta : ℂ)) ≠ 0 := one_add_I_mul_ne_zero eta
        have h2 : (1 - Complex.I * (eta : ℂ)) ≠ 0 := by
          have := one_add_I_mul_ne_zero (-eta)
          convert this using 1; push_cast; ring
        have hprod : (1 - Complex.I * (eta : ℂ)) * (1 + Complex.I * (eta : ℂ)) =
            ((1 + eta ^ 2 : ℝ) : ℂ) := by
          push_cast; linear_combination -(eta : ℂ) ^ 2 * Complex.I_mul_I
        simp only [map_div₀, map_one, map_add, map_mul, Complex.conj_I, Complex.conj_ofReal]
        rw [show (1 : ℂ) + -Complex.I * (eta : ℂ) = 1 - Complex.I * (eta : ℂ) by ring]
        rw [div_eq_div_iff h2 (Complex.ofReal_ne_zero.mpr (by positivity))]
        linear_combination -hprod
      have hprod_re : (starRingEnd ℂ b * V).re =
          (h + eta * H.im + eta ^ 2 * H.re) / (1 + eta ^ 2) := by
        rw [hconj_b, hV_eq,
          show (1 + Complex.I * (eta : ℂ)) / ((1 + eta ^ 2 : ℝ) : ℂ) *
            ((h : ℂ) - Complex.I * (eta : ℂ) * H) =
            ((1 + Complex.I * (eta : ℂ)) * ((h : ℂ) - Complex.I * (eta : ℂ) * H)) /
            ((1 + eta ^ 2 : ℝ) : ℂ) by ring]
        rw [div_eq_mul_inv, ← Complex.ofReal_inv, mul_comm, Complex.re_ofReal_mul, ← div_eq_inv_mul]
        congr 1
        simp [Complex.mul_re, Complex.mul_im, Complex.sub_re, Complex.sub_im,
          Complex.add_re, Complex.add_im, Complex.ofReal_re, Complex.ofReal_im,
          Complex.I_re, Complex.I_im]
        ring
      rw [hprod_re]
      have hH_re : -1 ≤ H.re := by
        have := Complex.abs_re_le_norm H
        linarith [abs_le.mp (le_trans this hH_norm)]
      have hterm1 : -eta ^ 2 ≤ eta * H.im := by
        have h1 : |eta * H.im| ≤ eta ^ 2 := by
          rw [abs_mul, ← sq_abs eta]
          nlinarith [abs_nonneg eta, hH_im]
        linarith [(abs_le.mp h1).1]
      have hterm2 : -eta ^ 2 ≤ eta ^ 2 * H.re := by nlinarith [sq_nonneg eta]
      have hnum : h - 2 * eta ^ 2 ≤ h + eta * H.im + eta ^ 2 * H.re := by linarith
      have h1 : h / 2 ≤ h / (1 + eta ^ 2) := by
        rw [div_le_div_iff₀ (by norm_num) (by positivity)]
        nlinarith
      have h2 : -(2 * eta ^ 2) ≤ -(2 * eta ^ 2) / (1 + eta ^ 2) := by
        rw [le_div_iff₀ (by positivity)]
        nlinarith [sq_nonneg eta]
      have h3 : (h - 2 * eta ^ 2) / (1 + eta ^ 2) ≤ (h + eta * H.im + eta ^ 2 * H.re) / (1 + eta ^ 2) :=
        div_le_div_of_nonneg_right hnum (by positivity)
      have h4 : (h - 2 * eta ^ 2) / (1 + eta ^ 2) = h / (1 + eta ^ 2) + -(2 * eta ^ 2) / (1 + eta ^ 2) := by
        ring
      linarith
    -- Bound 3: 1 - ‖b‖² ≥ η² / 2
    have hb_gap : eta ^ 2 / 2 ≤ 1 - ‖b‖ ^ 2 := by
      rw [hb_norm, div_pow, one_pow, Real.sq_sqrt (by positivity)]
      have hne : (1 + eta ^ 2 : ℝ) ≠ 0 := by positivity
      have heq : 1 - 1 / (1 + eta ^ 2) = eta ^ 2 / (1 + eta ^ 2) := by
        field_simp [hne]; ring
      rw [heq, div_le_div_iff₀ (by norm_num) (by positivity)]
      nlinarith [sq_nonneg eta]
    -- Combine: 1 - ‖b - ε V‖² ≥ ε h (1 - 2 ε h) + η² (1/2 - 4 ε - 2 ε²) ≥ 0
    have hexpand : ‖b - (bump_eps : ℂ) * V‖ ^ 2 =
        ‖b‖ ^ 2 - 2 * bump_eps * (starRingEnd ℂ b * V).re + bump_eps ^ 2 * ‖V‖ ^ 2 := by
      simp only [Complex.sq_norm, Complex.normSq_apply, Complex.sub_re, Complex.sub_im,
        Complex.mul_re, Complex.mul_im, Complex.conj_re, Complex.conj_im,
        Complex.ofReal_re, Complex.ofReal_im]
      ring
    have hsq_le : ‖b - (bump_eps : ℂ) * V‖ ^ 2 ≤ 1 := by
      rw [hexpand]
      unfold bump_eps
      nlinarith [sq_nonneg eta, sq_nonneg h]
    nlinarith [norm_nonneg (b - (bump_eps : ℂ) * V)]

/-! ### Strict Improvement and Matching Exponential Lower Bound -/

/-- Exact separation formula for `bump_f delta` at `t = 0`. -/
theorem bump_objective_identity {delta : ℝ} (hdelta : 0 < delta) :
    ‖K delta (bump_f delta) 0 - K (-delta) (bump_f delta) 0‖ =
      L_tone delta + 2 * delta * bump_eps *
        ∫ u in (bump_a delta)..(bump_a delta + bump_w delta),
          Real.exp (-u) * Real.sin (delta * (u - bump_a delta)) *
            phi ((u - bump_a delta) / bump_w delta) := by
  have hf_meas : AEStronglyMeasurable (bump_f delta) volume :=
    (continuous_bump_f delta).aestronglyMeasurable
  have hf_bd := norm_bump_f_le hdelta
  rw [midpoint_filter_identity delta hf_meas hf_bd]
  have hK0_eval : ∀ u : ℝ, K 0 (bump_f delta) (-u) = ((1 - bump_eps * phi ((u - bump_a delta) / bump_w delta) : ℝ) : ℂ) := by
    intro u
    rw [K_zero_bump_f hdelta (-u)]
    unfold bump_p bump_h
    simp
  have h1_int : IntegrableOn (fun u : ℝ => Real.exp (-u) * Real.cos (delta * u)) (Set.Ioi 0) volume := by
    refine integrableOn_exp_neg_Ioi.mono'
      (by fun_prop : Continuous fun u : ℝ => Real.exp (-u) * Real.cos (delta * u)).aestronglyMeasurable ?_
    filter_upwards with u
    rw [Real.norm_eq_abs, abs_mul, abs_of_pos (Real.exp_pos _)]
    exact mul_le_of_le_one_right (Real.exp_nonneg _) (Real.abs_cos_le_one _)
  have h2_int : IntegrableOn (fun u : ℝ => Real.exp (-u) * Real.cos (delta * u) *
      phi ((u - bump_a delta) / bump_w delta)) (Set.Ioi 0) volume := by
    have hcont : Continuous (fun u : ℝ => Real.exp (-u) * Real.cos (delta * u) *
        phi ((u - bump_a delta) / bump_w delta)) := by
      have hphi_cont : Continuous phi :=
        continuous_iff_continuousAt.mpr (fun s => (hasDerivAt_phi s).continuousAt)
      exact ((Real.continuous_exp.comp continuous_neg).mul (Real.continuous_cos.comp (continuous_const.mul continuous_id))).mul
        (hphi_cont.comp ((continuous_id.sub continuous_const).div_const _))
    refine integrableOn_exp_neg_Ioi.mono' hcont.aestronglyMeasurable ?_
    filter_upwards with u
    rw [Real.norm_eq_abs, abs_mul, abs_mul, abs_of_pos (Real.exp_pos _),
      abs_of_nonneg (phi_nonneg _)]
    have hprod : |Real.cos (delta * u)| * phi ((u - bump_a delta) / bump_w delta) ≤ 1 := by
      have h1 := Real.abs_cos_le_one (delta * u)
      have h2 := phi_nonneg ((u - bump_a delta) / bump_w delta)
      have h3 := phi_le_one ((u - bump_a delta) / bump_w delta)
      nlinarith [abs_nonneg (Real.cos (delta * u))]
    calc Real.exp (-u) * |Real.cos (delta * u)| * phi ((u - bump_a delta) / bump_w delta)
        = Real.exp (-u) * (|Real.cos (delta * u)| * phi ((u - bump_a delta) / bump_w delta)) := by ring
      _ ≤ Real.exp (-u) * 1 := mul_le_mul_of_nonneg_left hprod (Real.exp_nonneg _)
      _ = Real.exp (-u) := mul_one _
  have hreal_int : ∫ u in Set.Ioi (0 : ℝ),
      Complex.exp (-(u : ℂ)) * (Real.cos (delta * u) : ℂ) * K 0 (bump_f delta) (-u) =
      (((∫ u in Set.Ioi (0 : ℝ), Real.exp (-u) * Real.cos (delta * u)) -
        bump_eps * ∫ u in Set.Ioi (0 : ℝ), Real.exp (-u) * Real.cos (delta * u) *
          phi ((u - bump_a delta) / bump_w delta) : ℝ) : ℂ) := by
    have hrew : (fun u : ℝ => Complex.exp (-(u : ℂ)) * (Real.cos (delta * u) : ℂ) * K 0 (bump_f delta) (-u)) =
        fun u : ℝ => Complex.ofRealCLM (Real.exp (-u) * Real.cos (delta * u) -
          bump_eps * (Real.exp (-u) * Real.cos (delta * u) * phi ((u - bump_a delta) / bump_w delta))) := by
      ext u
      rw [hK0_eval u, Complex.ofRealCLM_apply]
      rw [show Complex.exp (-(u : ℂ)) = ((Real.exp (-u) : ℝ) : ℂ) by rw [Complex.ofReal_exp, Complex.ofReal_neg]]
      push_cast
      ring
    have hdiff_int : IntegrableOn (fun u : ℝ => Real.exp (-u) * Real.cos (delta * u) -
        bump_eps * (Real.exp (-u) * Real.cos (delta * u) * phi ((u - bump_a delta) / bump_w delta)))
        (Set.Ioi 0) volume := h1_int.sub (h2_int.const_mul bump_eps)
    rw [hrew, Complex.ofRealCLM.integral_comp_comm hdiff_int,
      Complex.ofRealCLM_apply, integral_sub h1_int (h2_int.const_mul bump_eps), integral_const_mul]
  have hcos_eval : ∫ u in Set.Ioi (0 : ℝ), Real.exp (-u) * Real.cos (delta * u) = 1 / (1 + delta ^ 2) := by
    have hre_ker : (∫ u in Set.Ioi (0 : ℝ), ker delta u).re =
        ∫ u in Set.Ioi (0 : ℝ), (ker delta u).re :=
      (Complex.reCLM.integral_comp_comm (integrableOn_ker_Ioi delta)).symm
    have hker_re_pt : ∀ u : ℝ, (ker delta u).re = Real.exp (-u) * Real.cos (delta * u) := by
      intro u
      unfold ker
      have h1 : (-(1 + Complex.I * (delta : ℂ)) * (u : ℂ)).re = -u := by
        simp [Complex.mul_re, Complex.add_re, Complex.ofReal_re, Complex.ofReal_im,
          Complex.I_re, Complex.I_im]
      have h2 : (-(1 + Complex.I * (delta : ℂ)) * (u : ℂ)).im = -(delta * u) := by
        simp [Complex.mul_im, Complex.add_im, Complex.ofReal_re, Complex.ofReal_im,
          Complex.I_re, Complex.I_im]
      rw [Complex.exp_re, h1, h2, Real.cos_neg]
    simp_rw [← hker_re_pt]
    rw [← hre_ker, integral_ker_Ioi delta]
    have hconj : 1 / (1 + Complex.I * (delta : ℂ)) =
        (1 - Complex.I * (delta : ℂ)) / ((1 + delta ^ 2 : ℝ) : ℂ) := by
      have hne1 : (1 + Complex.I * (delta : ℂ)) ≠ 0 := one_add_I_mul_ne_zero delta
      have hne2 : ((1 + delta ^ 2 : ℝ) : ℂ) ≠ 0 := Complex.ofReal_ne_zero.mpr (by positivity)
      rw [div_eq_div_iff hne1 hne2]
      push_cast
      linear_combination (delta : ℂ) ^ 2 * Complex.I_mul_I
    rw [hconj, div_eq_mul_inv, ← Complex.ofReal_inv, mul_comm, Complex.re_ofReal_mul]
    simp [div_eq_inv_mul]
  have hbump_int : -(∫ u in Set.Ioi (0 : ℝ), Real.exp (-u) * Real.cos (delta * u) *
      phi ((u - bump_a delta) / bump_w delta)) =
      ∫ u in (bump_a delta)..(bump_a delta + bump_w delta),
        Real.exp (-u) * Real.sin (delta * (u - bump_a delta)) *
          phi ((u - bump_a delta) / bump_w delta) := by
    have ha_pos : 0 < bump_a delta := bump_a_pos hdelta
    have hw_pos : 0 < bump_w delta := bump_w_pos hdelta
    have hsupp : ∀ u ∉ Set.Ioc (bump_a delta) (bump_a delta + bump_w delta),
        Real.exp (-u) * Real.cos (delta * u) * phi ((u - bump_a delta) / bump_w delta) = 0 := by
      intro u hu
      simp only [Set.mem_Ioc, not_and_or, not_le, not_lt] at hu
      rcases hu with hu | hu
      · by_cases heq : u = bump_a delta
        · subst heq; simp [phi_zero]
        · have hlt : (u - bump_a delta) / bump_w delta < 0 :=
            div_neg_of_neg_of_pos (by linarith [lt_of_le_of_ne hu heq]) hw_pos
          rw [phi_eq_zero_of_lt_zero hlt, mul_zero]
      · have hgt : 1 < (u - bump_a delta) / bump_w delta := by
          rw [one_lt_div hw_pos]; linarith
        rw [phi_eq_zero_of_one_lt hgt, mul_zero]
    have hIoi_to_Ioc : ∫ u in Set.Ioi (0 : ℝ), Real.exp (-u) * Real.cos (delta * u) *
        phi ((u - bump_a delta) / bump_w delta) =
        ∫ u in Set.Ioc (bump_a delta) (bump_a delta + bump_w delta),
          Real.exp (-u) * Real.cos (delta * u) * phi ((u - bump_a delta) / bump_w delta) := by
      rw [← integral_indicator measurableSet_Ioi, ← integral_indicator measurableSet_Ioc]
      congr 1 with u
      by_cases hu : u ∈ Set.Ioc (bump_a delta) (bump_a delta + bump_w delta)
      · have hu0 : u ∈ Set.Ioi (0 : ℝ) := lt_trans ha_pos hu.1
        simp [Set.indicator_of_mem, hu, hu0]
      · by_cases hu0 : u ∈ Set.Ioi (0 : ℝ)
        · simp [Set.indicator_of_notMem, hu, Set.indicator_of_mem, hu0, hsupp u hu]
        · simp [Set.indicator_of_notMem, hu, hu0]
    rw [hIoi_to_Ioc, ← intervalIntegral.integral_of_le (by linarith : bump_a delta ≤ bump_a delta + bump_w delta),
      ← intervalIntegral.integral_neg]
    refine intervalIntegral.integral_congr (fun u _ => ?_)
    have harg : delta * u = Real.pi / 2 + delta * (u - bump_a delta) := by
      unfold bump_a
      have hne : delta ≠ 0 := ne_of_gt hdelta
      field_simp [hne]; ring
    rw [harg, Real.cos_add, Real.cos_pi_div_two, Real.sin_pi_div_two,
      zero_mul, one_mul, zero_sub]
    ring
  have hI_nonneg : 0 ≤ ∫ u in (bump_a delta)..(bump_a delta + bump_w delta),
      Real.exp (-u) * Real.sin (delta * (u - bump_a delta)) *
        phi ((u - bump_a delta) / bump_w delta) := by
    refine intervalIntegral.integral_nonneg (by linarith [bump_w_pos hdelta]) (fun u hu => ?_)
    have hlo : 0 ≤ delta * (u - bump_a delta) :=
      mul_nonneg (le_of_lt hdelta) (by linarith [hu.1])
    have hhi : delta * (u - bump_a delta) ≤ Real.pi := by
      have h1 : u - bump_a delta ≤ bump_w delta := by linarith [hu.2]
      have h2 : bump_w delta ≤ bump_a delta := bump_w_le_a delta
      have h3 : delta * (u - bump_a delta) ≤ delta * bump_a delta :=
        mul_le_mul_of_nonneg_left (le_trans h1 h2) (le_of_lt hdelta)
      have h4 : delta * bump_a delta = Real.pi / 2 := by
        unfold bump_a
        have hne : delta ≠ 0 := ne_of_gt hdelta
        field_simp [hne]
      linarith [Real.pi_pos]
    exact mul_nonneg (mul_nonneg (Real.exp_nonneg _) (Real.sin_nonneg_of_mem_Icc ⟨hlo, hhi⟩))
      (phi_nonneg _)
  rw [hreal_int, hcos_eval]
  have hcomb : (1 / (1 + delta ^ 2) - bump_eps *
      ∫ u in Set.Ioi (0 : ℝ), Real.exp (-u) * Real.cos (delta * u) *
        phi ((u - bump_a delta) / bump_w delta)) =
      1 / (1 + delta ^ 2) + bump_eps *
        ∫ u in (bump_a delta)..(bump_a delta + bump_w delta),
          Real.exp (-u) * Real.sin (delta * (u - bump_a delta)) *
            phi ((u - bump_a delta) / bump_w delta) := by
    rw [← hbump_int]
    ring
  rw [hcomb, norm_mul, norm_mul, norm_mul, norm_neg, Complex.norm_ofNat, Complex.norm_I,
    mul_one, Complex.norm_real, Complex.norm_real, Real.norm_eq_abs, Real.norm_eq_abs,
    abs_of_pos hdelta]
  have hpos_sum : 0 ≤ 1 / (1 + delta ^ 2) + bump_eps *
      ∫ u in (bump_a delta)..(bump_a delta + bump_w delta),
        Real.exp (-u) * Real.sin (delta * (u - bump_a delta)) *
          phi ((u - bump_a delta) / bump_w delta) := by
    have : 0 ≤ bump_eps := by unfold bump_eps; norm_num
    positivity
  rw [abs_of_nonneg hpos_sum]
  unfold L_tone
  ring

/-- **Strict Improvement for ALL `δ > 0`**: the uniformly feasible bumped input `bump_f delta`
strictly beats the steady midpoint tone `L_tone delta` for every detuning `δ > 0`. -/
theorem bump_strictly_beats_midpoint {delta : ℝ} (hdelta : 0 < delta) :
    L_tone delta < ‖K delta (bump_f delta) 0 - K (-delta) (bump_f delta) 0‖ := by
  rw [bump_objective_identity hdelta]
  set a := bump_a delta
  set w := bump_w delta
  have hw_pos : 0 < w := bump_w_pos hdelta
  have hw_le_a : w ≤ a := bump_w_le_a delta
  set g : ℝ → ℝ := fun u => Real.exp (-u) * Real.sin (delta * (u - a)) * phi ((u - a) / w)
  have hg_cont : Continuous g := by
    have hphi_cont : Continuous phi :=
      continuous_iff_continuousAt.mpr (fun s => (hasDerivAt_phi s).continuousAt)
    exact ((Real.continuous_exp.comp continuous_neg).mul
      (Real.continuous_sin.comp (continuous_const.mul (continuous_id.sub continuous_const)))).mul
      (hphi_cont.comp ((continuous_id.sub continuous_const).div_const _))
  have hg_nonneg : ∀ u ∈ Set.Icc a (a + w), 0 ≤ g u := by
    intro u hu
    have hlo : 0 ≤ delta * (u - a) := mul_nonneg (le_of_lt hdelta) (by linarith [hu.1])
    have hhi : delta * (u - a) ≤ Real.pi := by
      have h1 : delta * (u - a) ≤ delta * a :=
        mul_le_mul_of_nonneg_left (by linarith [hu.2, hw_le_a]) (le_of_lt hdelta)
      have h2 : delta * a = Real.pi / 2 := by
        dsimp only [a, bump_a]
        have hne : delta ≠ 0 := ne_of_gt hdelta
        field_simp [hne]
      linarith [Real.pi_pos]
    exact mul_nonneg (mul_nonneg (Real.exp_nonneg _) (Real.sin_nonneg_of_mem_Icc ⟨hlo, hhi⟩))
      (phi_nonneg _)
  have hg_mid : 0 < g (a + w / 2) := by
    dsimp only [g]
    have hphi_val : phi ((a + w / 2 - a) / w) = 1 := by
      have hne : w ≠ 0 := ne_of_gt hw_pos
      have : (a + w / 2 - a) / w = 1 / 2 := by field_simp [hne]; ring
      rw [this, phi_half]
    rw [hphi_val, mul_one]
    have hsin_pos : 0 < Real.sin (delta * (a + w / 2 - a)) := by
      have harg_pos : 0 < delta * (a + w / 2 - a) := by
        have : a + w / 2 - a = w / 2 := by ring
        rw [this]; positivity
      have harg_lt : delta * (a + w / 2 - a) < Real.pi := by
        have h1 : delta * (a + w / 2 - a) = delta * (w / 2) := by ring
        have h2 : delta * (w / 2) ≤ delta * (a / 2) :=
          mul_le_mul_of_nonneg_left (by linarith) (le_of_lt hdelta)
        have h3 : delta * (a / 2) = Real.pi / 4 := by
          dsimp only [a, bump_a]
          have hne : delta ≠ 0 := ne_of_gt hdelta
          field_simp [hne]; ring
        linarith [Real.pi_pos]
      exact Real.sin_pos_of_pos_of_lt_pi harg_pos harg_lt
    exact mul_pos (Real.exp_pos _) hsin_pos
  have hint_pos : 0 < ∫ u in a..(a + w), g u :=
    intervalIntegral.integral_pos (by linarith) hg_cont.continuousOn
      (fun u hu => hg_nonneg u ⟨le_of_lt hu.1, hu.2⟩)
      ⟨a + w / 2, ⟨by linarith, by linarith⟩, hg_mid⟩
  have hcoeff : 0 < 2 * delta * bump_eps := by unfold bump_eps; positivity
  linarith [mul_pos hcoeff hint_pos]

/-- Explicit positive constant `c_bump = 1 / 180` in the matching exponential lower bound. -/
def c_bump : ℝ := 1 / 180

lemma c_bump_pos : 0 < c_bump := by unfold c_bump; norm_num

/-- **Matching Exponential Lower Bound**: for all `0 < δ ≤ 1`,
`‖K δ (bump_f δ) 0 - K (-δ) (bump_f δ) 0‖ - L_tone(δ) ≥ (1 / 180) δ² e^{-π / (2δ)}`. -/
theorem bump_exponential_lower_bound {delta : ℝ} (hdelta : 0 < delta) (hle : delta ≤ 1) :
    c_bump * delta ^ 2 * Real.exp (-Real.pi / (2 * delta)) ≤
      ‖K delta (bump_f delta) 0 - K (-delta) (bump_f delta) 0‖ - L_tone delta := by
  rw [bump_objective_identity hdelta, add_sub_cancel_left]
  set a := bump_a delta
  have hw_eq : bump_w delta = 1 := by
    unfold bump_w
    refine min_eq_left ?_
    have hpi : (3 : ℝ) < Real.pi := Real.pi_gt_three
    rw [le_div_iff₀ (by positivity : 0 < 2 * delta)]
    linarith
  rw [hw_eq]
  -- Change of variables u = a + s on [0, 1]
  have hshift : ∫ u in a..(a + 1), Real.exp (-u) * Real.sin (delta * (u - a)) * phi ((u - a) / 1) =
      Real.exp (-a) * ∫ s in (0 : ℝ)..1, Real.exp (-s) * Real.sin (delta * s) * phi s := by
    have hcomp := intervalIntegral.integral_comp_add_left
      (f := fun u : ℝ => Real.exp (-u) * Real.sin (delta * (u - a)) * phi ((u - a) / 1))
      a (a := (0 : ℝ)) (b := (1 : ℝ))
    rw [add_zero] at hcomp
    rw [← hcomp, ← intervalIntegral.integral_const_mul]
    refine intervalIntegral.integral_congr (fun s _ => ?_)
    have hexp : Real.exp (-(a + s)) = Real.exp (-a) * Real.exp (-s) := by
      rw [← Real.exp_add]; congr 1; ring
    have hsub : a + s - a = s := by ring
    rw [hexp, hsub, div_one]
    ring
  rw [hshift]
  have hphi_cont : Continuous phi :=
    continuous_iff_continuousAt.mpr (fun s => (hasDerivAt_phi s).continuousAt)
  have hcont_lhs : Continuous (fun s : ℝ => Real.exp (-s) * Real.sin (delta * s) * phi s) :=
    ((Real.continuous_exp.comp continuous_neg).mul
      (Real.continuous_sin.comp (continuous_const.mul continuous_id))).mul hphi_cont
  have hcont_rhs : Continuous (fun s : ℝ => (delta / 6) * (16 * s ^ 3 * (1 - s) ^ 2)) := by fun_prop
  have hpt : ∀ s ∈ Set.Icc (0 : ℝ) 1,
      (delta / 6) * (16 * s ^ 3 * (1 - s) ^ 2) ≤ Real.exp (-s) * Real.sin (delta * s) * phi s := by
    intro s hs
    have hphi_eq : phi s = 16 * s ^ 2 * (1 - s) ^ 2 := by
      unfold phi; rw [ite_eq_left_iff.mpr (fun hn => absurd ⟨hs.1, hs.2⟩ hn)]
    have hexp_ge : 1 / 3 ≤ Real.exp (-s) := by
      have h1 : Real.exp (-1) ≤ Real.exp (-s) := Real.exp_le_exp.mpr (by linarith [hs.2])
      have h2 : Real.exp 1 < 3 := lt_trans Real.exp_one_lt_d9 (by norm_num)
      have h3 : 1 / 3 < Real.exp (-1) := by
        rw [Real.exp_neg, one_div, inv_lt_inv₀ (by norm_num) (Real.exp_pos 1)]
        exact h2
      linarith
    have hsin_ge : (1 / 2) * (delta * s) ≤ Real.sin (delta * s) := by
      have hds_lo : 0 ≤ delta * s := mul_nonneg (le_of_lt hdelta) hs.1
      have hds_hi : delta * s ≤ Real.pi / 2 := by
        have h1 : delta * s ≤ 1 := by nlinarith [hs.1, hs.2]
        linarith [Real.pi_gt_three]
      have hjordan : 2 / Real.pi * (delta * s) ≤ Real.sin (delta * s) :=
        Real.mul_le_sin hds_lo hds_hi
      have h2pi : 1 / 2 ≤ 2 / Real.pi := by
        rw [div_le_div_iff₀ (by norm_num) Real.pi_pos]
        linarith [Real.pi_lt_four]
      have hmul : (1 / 2) * (delta * s) ≤ (2 / Real.pi) * (delta * s) :=
        mul_le_mul_of_nonneg_right h2pi hds_lo
      linarith
    rw [hphi_eq]
    have hs0 : 0 ≤ s := hs.1
    have hprod : (1 / 3) * ((1 / 2) * (delta * s)) ≤ Real.exp (-s) * Real.sin (delta * s) :=
      mul_le_mul hexp_ge hsin_ge (by positivity) (Real.exp_nonneg _)
    have hpoly_nonneg : 0 ≤ 16 * s ^ 2 * (1 - s) ^ 2 := by positivity
    calc (delta / 6) * (16 * s ^ 3 * (1 - s) ^ 2)
        = ((1 / 3) * ((1 / 2) * (delta * s))) * (16 * s ^ 2 * (1 - s) ^ 2) := by ring
      _ ≤ (Real.exp (-s) * Real.sin (delta * s)) * (16 * s ^ 2 * (1 - s) ^ 2) :=
          mul_le_mul_of_nonneg_right hprod hpoly_nonneg
  have hpoly_int : ∫ s in (0 : ℝ)..1, 16 * s ^ 3 * (1 - s) ^ 2 = 4 / 15 := by
    have hderiv : ∀ s ∈ Set.uIcc (0 : ℝ) 1,
        HasDerivAt (fun x : ℝ => 4 * x ^ 4 - (32 / 5) * x ^ 5 + (8 / 3) * x ^ 6)
          (16 * s ^ 3 * (1 - s) ^ 2) s := by
      intro s _
      have h4 : HasDerivAt (fun x : ℝ => 4 * x ^ 4) (4 * (4 * s ^ 3)) s := by
        simpa using (hasDerivAt_pow 4 s).const_mul (4 : ℝ)
      have h5 : HasDerivAt (fun x : ℝ => (32 / 5) * x ^ 5) ((32 / 5) * (5 * s ^ 4)) s := by
        simpa using (hasDerivAt_pow 5 s).const_mul (32 / 5 : ℝ)
      have h6 : HasDerivAt (fun x : ℝ => (8 / 3) * x ^ 6) ((8 / 3) * (6 * s ^ 5)) s := by
        simpa using (hasDerivAt_pow 6 s).const_mul (8 / 3 : ℝ)
      convert (h4.sub h5).add h6 using 1
      ring
    rw [intervalIntegral.integral_eq_sub_of_hasDerivAt hderiv
      ((by fun_prop : Continuous fun x : ℝ => 16 * x ^ 3 * (1 - x) ^ 2).intervalIntegrable 0 1)]
    norm_num
  have hint_ge : (delta / 6) * (4 / 15) ≤ ∫ s in (0 : ℝ)..1, Real.exp (-s) * Real.sin (delta * s) * phi s := by
    have hmono := intervalIntegral.integral_mono_on (by norm_num : (0 : ℝ) ≤ 1)
      (hcont_rhs.intervalIntegrable (μ := volume) 0 1)
      (hcont_lhs.intervalIntegrable (μ := volume) 0 1) hpt
    rw [intervalIntegral.integral_const_mul, hpoly_int] at hmono
    exact hmono
  have hexp_eq : Real.exp (-a) = Real.exp (-Real.pi / (2 * delta)) := by
    congr 1; dsimp only [a, bump_a]; ring
  rw [hexp_eq]
  have hmul := mul_le_mul_of_nonneg_left hint_ge
    (by unfold bump_eps; positivity : 0 ≤ 2 * delta * bump_eps * Real.exp (-Real.pi / (2 * delta)))
  unfold c_bump bump_eps at *
  linarith

end

end SeismicJointSeparation
