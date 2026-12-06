import SeismicJointSeparation.Envelope
import Mathlib.Analysis.Calculus.MeanValue
import Mathlib.Analysis.SpecialFunctions.Pow.Real
import Mathlib.Analysis.SpecialFunctions.Pow.Continuity

/-!
# Sharp 2-Oscillator Extremum, Unequal-Radius Closed Form, SRSS Crossing, Rigidity, and DDC Limit

Formalizes the 2-oscillator endpoint theory of Paper 17
(*Sharp Bounds on Seismic Separation under a Common Response-Spectrum Constraint*):
- Sharp equal-radius extremum `M2_equal delta = 2 * delta / Real.sqrt (1 + delta ^ 2)`,
- Parallelogram differential inequality (`endpoint_radial_ineq`),
- Exponential-barrier Lyapunov monotonicity (`M2_lyapunov_antitone`) and sharp upper bounds
  (`M2_upper_bound_rest_start`, `M2_upper_bound`, `M2_upper_bound_K`),
- Exact rigidity at equality (`M2_rigidity`),
- Exact attainment by the steady midpoint tone (`M2_attained_by_midpoint`), including strict
  violation of the midpoint constraint `‖K 0 f 0‖ = √(1 + δ²) > 1`,
- Exact two-branch unequal-radius closed form `M2_unequal delta dp dm`, geometric defining
  equation (`M2_unequal_geom_case1`, `M2_unequal_geom_case2`), and displaced-tone realization
  (`M2_unequal_closed`),
- Exact SRSS crossing theorem (`delta_srss_ge_one`, `delta2_srss_exact`),
- Exact Der Kiureghian CQC/DDC limiting identity (`rho_cqc_tendsto`, `ddc_limit_identity`).
-/

namespace SeismicJointSeparation

noncomputable section

open Real Complex MeasureTheory Filter Topology

/-- Sharp 2-oscillator equal-radius separation bound `M₂(δ) = 2δ / √(1 + δ²)`. -/
def M2_equal (delta : ℝ) : ℝ :=
  2 * delta / Real.sqrt (1 + delta ^ 2)

lemma M2_equal_nonneg {delta : ℝ} (hdelta : 0 ≤ delta) : 0 ≤ M2_equal delta := by
  unfold M2_equal
  positivity

lemma M2_equal_sq (delta : ℝ) :
    (M2_equal delta) ^ 2 = 4 * delta ^ 2 / (1 + delta ^ 2) := by
  unfold M2_equal
  rw [div_pow, Real.sq_sqrt (by positivity)]
  ring

/-! ### Parallelogram Differential Inequality and Sharp Upper Bound -/

lemma hasDerivAt_norm_sq_complex {W : ℝ → ℂ} {W' : ℂ} {t : ℝ}
    (hW : HasDerivAt W W' t) :
    HasDerivAt (fun s => ‖W s‖ ^ 2) (2 * (starRingEnd ℂ (W t) * W').re) t := by
  have hre : HasDerivAt (fun s => (W s).re) W'.re t :=
    Complex.reCLM.hasFDerivAt.comp_hasDerivAt t hW
  have him : HasDerivAt (fun s => (W s).im) W'.im t :=
    Complex.imCLM.hasFDerivAt.comp_hasDerivAt t hW
  have hsq : (fun s => ‖W s‖ ^ 2) = fun s => (W s).re ^ 2 + (W s).im ^ 2 := by
    ext s
    rw [Complex.sq_norm, Complex.normSq_apply]
    ring
  rw [hsq]
  convert (hre.pow 2).add (him.pow 2) using 1
  simp [Complex.mul_re, Complex.conj_re, Complex.conj_im]
  ring

lemma complex_parallelogram_sq (a b : ℂ) :
    ‖a + b‖ ^ 2 + ‖a - b‖ ^ 2 = 2 * (‖a‖ ^ 2 + ‖b‖ ^ 2) := by
  simp only [Complex.sq_norm, Complex.normSq_apply, Complex.add_re, Complex.add_im,
    Complex.sub_re, Complex.sub_im]
  ring

/-- Bridge from causal convolution envelopes `K (±delta) f` to the coupled difference ODE
`W' + W = -i δ S`. -/
theorem K_pair_ode (delta : ℝ) {f : ℝ → ℂ} {M : ℝ}
    (hf_cont : Continuous f) (hf_bound : ∀ s, ‖f s‖ ≤ M) (t : ℝ) :
    HasDerivAt (fun s => K delta f s - K (-delta) f s)
      (-(K delta f t - K (-delta) f t) -
        Complex.I * (delta : ℂ) * (K delta f t + K (-delta) f t)) t := by
  have hp := hasDerivAt_K delta hf_cont hf_bound t
  have hm := hasDerivAt_K (-delta) hf_cont hf_bound t
  convert hp.sub hm using 1
  push_cast
  ring

/-- Parallelogram bound and radial differential inequality for any `C¹` solution of
`W' + W = -i δ S` with `‖Wp t‖ ≤ 1` and `‖Wm t‖ ≤ 1`. -/
theorem endpoint_radial_ineq {Wp Wm : ℝ → ℂ} {Wp' Wm' : ℂ} {delta t : ℝ}
    (hdelta : 0 ≤ delta)
    (hWp : HasDerivAt Wp Wp' t) (hWm : HasDerivAt Wm Wm' t)
    (hWp_bd : ‖Wp t‖ ≤ 1) (hWm_bd : ‖Wm t‖ ≤ 1)
    (hode : (Wp' - Wm') + (Wp t - Wm t) = -Complex.I * (delta : ℂ) * (Wp t + Wm t)) :
    ‖Wp t + Wm t‖ ^ 2 + ‖Wp t - Wm t‖ ^ 2 ≤ 4 ∧
      deriv (fun s => ‖Wp s - Wm s‖ ^ 2) t + 2 * ‖Wp t - Wm t‖ ^ 2 ≤
        2 * delta * ‖Wp t - Wm t‖ * Real.sqrt (4 - ‖Wp t - Wm t‖ ^ 2) := by
  set W : ℝ → ℂ := fun s => Wp s - Wm s
  set S : ℂ := Wp t + Wm t
  set W' : ℂ := Wp' - Wm'
  have hpara : ‖S‖ ^ 2 + ‖W t‖ ^ 2 ≤ 4 := by
    have hp := complex_parallelogram_sq (Wp t) (Wm t)
    have h1 : ‖Wp t‖ ^ 2 ≤ 1 := by nlinarith [norm_nonneg (Wp t)]
    have h2 : ‖Wm t‖ ^ 2 ≤ 1 := by nlinarith [norm_nonneg (Wm t)]
    linarith
  have hS_le : ‖S‖ ≤ Real.sqrt (4 - ‖W t‖ ^ 2) := by
    rw [← Real.sqrt_sq (norm_nonneg S)]
    exact Real.sqrt_le_sqrt (by linarith)
  have hW_deriv : HasDerivAt W W' t := hWp.sub hWm
  have hnorm_deriv : HasDerivAt (fun s => ‖W s‖ ^ 2) (2 * (starRingEnd ℂ (W t) * W').re) t :=
    hasDerivAt_norm_sq_complex hW_deriv
  have hW'_eq : W' = -W t - Complex.I * (delta : ℂ) * S := by
    linear_combination hode
  have hre_id : (starRingEnd ℂ (W t) * W').re =
      -‖W t‖ ^ 2 + (starRingEnd ℂ (W t) * (-Complex.I * (delta : ℂ) * S)).re := by
    rw [hW'_eq, show starRingEnd ℂ (W t) * (-W t - Complex.I * (delta : ℂ) * S) =
      -(starRingEnd ℂ (W t) * W t) + starRingEnd ℂ (W t) * (-Complex.I * (delta : ℂ) * S) by ring]
    rw [Complex.add_re, Complex.neg_re, Complex.conj_mul', ← Complex.ofReal_pow,
      Complex.ofReal_re]
  have hcs : (starRingEnd ℂ (W t) * (-Complex.I * (delta : ℂ) * S)).re ≤
      delta * ‖W t‖ * ‖S‖ := by
    calc (starRingEnd ℂ (W t) * (-Complex.I * (delta : ℂ) * S)).re
        ≤ ‖starRingEnd ℂ (W t) * (-Complex.I * (delta : ℂ) * S)‖ := Complex.re_le_norm _
      _ = ‖starRingEnd ℂ (W t)‖ * (‖-Complex.I‖ * ‖(delta : ℂ)‖ * ‖S‖) := by
          rw [norm_mul, norm_mul, norm_mul]
      _ = delta * ‖W t‖ * ‖S‖ := by
          rw [Complex.norm_conj, norm_neg, Complex.norm_I, Complex.norm_real,
            Real.norm_eq_abs, abs_of_nonneg hdelta]
          ring
  refine ⟨hpara, ?_⟩
  rw [hnorm_deriv.deriv, hre_id]
  have hmul : delta * ‖W t‖ * ‖S‖ ≤ delta * ‖W t‖ * Real.sqrt (4 - ‖W t‖ ^ 2) :=
    mul_le_mul_of_nonneg_left hS_le (mul_nonneg hdelta (norm_nonneg _))
  linarith

/-- Key exponential-barrier Lyapunov inequality: the weighted excess
`e^{(1 + δ²) t} (‖W(t)‖² - M₂(δ)²)` is antitone on any interval where `W' + W = -i δ S`
and `‖Wp‖, ‖Wm‖ ≤ 1`. -/
theorem M2_lyapunov_antitone {Wp Wm Wp' Wm' : ℝ → ℂ} {delta : ℝ} {I : Set ℝ}
    (hI : Convex ℝ I) (hdelta : 0 ≤ delta)
    (hWp : ∀ t ∈ I, HasDerivAt Wp (Wp' t) t)
    (hWm : ∀ t ∈ I, HasDerivAt Wm (Wm' t) t)
    (hWp_bd : ∀ t ∈ I, ‖Wp t‖ ≤ 1)
    (hWm_bd : ∀ t ∈ I, ‖Wm t‖ ≤ 1)
    (hode : ∀ t ∈ I, (Wp' t - Wm' t) + (Wp t - Wm t) = -Complex.I * (delta : ℂ) * (Wp t + Wm t)) :
    AntitoneOn (fun t => Real.exp ((1 + delta ^ 2) * t) *
      (‖Wp t - Wm t‖ ^ 2 - (M2_equal delta) ^ 2)) I := by
  set α : ℝ := 1 + delta ^ 2
  set qstar : ℝ := (M2_equal delta) ^ 2
  have hα_pos : 0 < α := by positivity
  have hqstar : α * qstar = 4 * delta ^ 2 := by
    dsimp only [α, qstar]
    rw [M2_equal_sq]
    have hne : (1 + delta ^ 2 : ℝ) ≠ 0 := ne_of_gt hα_pos
    field_simp [hne]
  refine antitoneOn_of_deriv_nonpos hI ?_ ?_ ?_
  · refine ContinuousOn.mul ?_ ?_
    · exact (Real.continuous_exp.comp (continuous_const.mul continuous_id)).continuousOn
    · refine ContinuousOn.sub ?_ continuousOn_const
      intro t ht
      exact (hasDerivAt_norm_sq_complex ((hWp t ht).sub (hWm t ht))).continuousAt.continuousWithinAt
  · intro t ht
    have h1 : HasDerivAt (fun s => Real.exp (α * s)) (α * Real.exp (α * t)) t := by
      have := ((hasDerivAt_id t).const_mul α).exp
      simpa [mul_comm] using this
    have h2 : HasDerivAt (fun s => ‖Wp s - Wm s‖ ^ 2 - qstar)
        (deriv (fun s => ‖Wp s - Wm s‖ ^ 2) t) t := by
      have hd := hasDerivAt_norm_sq_complex ((hWp t (interior_subset ht)).sub (hWm t (interior_subset ht)))
      rw [← hd.deriv] at hd
      exact hd.sub_const qstar
    exact (h1.mul h2).differentiableAt.differentiableWithinAt
  · intro t ht
    have htI : t ∈ I := interior_subset ht
    have hrad := endpoint_radial_ineq hdelta (hWp t htI) (hWm t htI)
      (hWp_bd t htI) (hWm_bd t htI) (hode t htI)
    have h1 : HasDerivAt (fun s => Real.exp (α * s)) (α * Real.exp (α * t)) t := by
      have := ((hasDerivAt_id t).const_mul α).exp
      simpa [mul_comm] using this
    have hd := hasDerivAt_norm_sq_complex ((hWp t htI).sub (hWm t htI))
    have h2 : HasDerivAt (fun s => ‖Wp s - Wm s‖ ^ 2 - qstar)
        (deriv (fun s => ‖Wp s - Wm s‖ ^ 2) t) t := by
      rw [← hd.deriv] at hd
      exact hd.sub_const qstar
    have hprod : HasDerivAt (fun s => Real.exp (α * s) * (‖Wp s - Wm s‖ ^ 2 - qstar))
        (α * Real.exp (α * t) * (‖Wp t - Wm t‖ ^ 2 - qstar) +
          Real.exp (α * t) * deriv (fun s => ‖Wp s - Wm s‖ ^ 2) t) t :=
      h1.mul h2
    rw [hprod.deriv]
    set r : ℝ := ‖Wp t - Wm t‖
    have hr2_le : r ^ 2 ≤ 4 := by
      have := hrad.1
      nlinarith [sq_nonneg ‖Wp t + Wm t‖]
    have hs_sq : (Real.sqrt (4 - r ^ 2)) ^ 2 = 4 - r ^ 2 := Real.sq_sqrt (by linarith)
    have hamgm : 2 * delta * r * Real.sqrt (4 - r ^ 2) ≤ r ^ 2 + delta ^ 2 * (4 - r ^ 2) := by
      have hsq : 0 ≤ (r - delta * Real.sqrt (4 - r ^ 2)) ^ 2 := sq_nonneg _
      nlinarith [hs_sq]
    have hderiv_le : deriv (fun s => ‖Wp s - Wm s‖ ^ 2) t + α * (r ^ 2 - qstar) ≤ 0 := by
      have hrad2 := hrad.2
      have hαr : α * (r ^ 2 - qstar) = (1 + delta ^ 2) * r ^ 2 - 4 * delta ^ 2 := by
        calc α * (r ^ 2 - qstar) = α * r ^ 2 - α * qstar := by ring
          _ = (1 + delta ^ 2) * r ^ 2 - 4 * delta ^ 2 := by rw [hqstar]
      linarith
    have hexp_pos : 0 ≤ Real.exp (α * t) := Real.exp_nonneg _
    have hfac : α * Real.exp (α * t) * (r ^ 2 - qstar) +
        Real.exp (α * t) * deriv (fun s => ‖Wp s - Wm s‖ ^ 2) t =
        Real.exp (α * t) * (deriv (fun s => ‖Wp s - Wm s‖ ^ 2) t + α * (r ^ 2 - qstar)) := by
      ring
    rw [hfac]
    exact mul_nonpos_of_nonneg_of_nonpos hexp_pos hderiv_le

/-- Finite-horizon / rest-start sharp 2-oscillator upper bound: if `‖W(-T)‖ ≤ M₂(δ)`
(in particular `W(-T) = 0`), then `‖W(0)‖ ≤ M₂(δ)`. -/
theorem M2_upper_bound_rest_start {Wp Wm Wp' Wm' : ℝ → ℂ} {delta T : ℝ}
    (hdelta : 0 ≤ delta) (hT : 0 ≤ T)
    (hWp : ∀ t ∈ Set.Icc (-T) 0, HasDerivAt Wp (Wp' t) t)
    (hWm : ∀ t ∈ Set.Icc (-T) 0, HasDerivAt Wm (Wm' t) t)
    (hWp_bd : ∀ t ∈ Set.Icc (-T) 0, ‖Wp t‖ ≤ 1)
    (hWm_bd : ∀ t ∈ Set.Icc (-T) 0, ‖Wm t‖ ≤ 1)
    (hode : ∀ t ∈ Set.Icc (-T) 0, (Wp' t - Wm' t) + (Wp t - Wm t) = -Complex.I * (delta : ℂ) * (Wp t + Wm t))
    (hinit : ‖Wp (-T) - Wm (-T)‖ ≤ M2_equal delta) :
    ‖Wp 0 - Wm 0‖ ≤ M2_equal delta := by
  have hanti := M2_lyapunov_antitone (convex_Icc (-T) 0) hdelta hWp hWm hWp_bd hWm_bd hode
  have hle := hanti ⟨le_rfl, by linarith⟩ ⟨by linarith, le_rfl⟩ (by linarith : -T ≤ 0)
  simp only [mul_zero, Real.exp_zero, one_mul] at hle
  have hinit_sq : ‖Wp (-T) - Wm (-T)‖ ^ 2 - (M2_equal delta) ^ 2 ≤ 0 := by
    have : ‖Wp (-T) - Wm (-T)‖ ^ 2 ≤ (M2_equal delta) ^ 2 :=
      pow_le_pow_left₀ (norm_nonneg _) hinit 2
    linarith
  have hrhs_nonpos : Real.exp ((1 + delta ^ 2) * (-T)) *
      (‖Wp (-T) - Wm (-T)‖ ^ 2 - (M2_equal delta) ^ 2) ≤ 0 :=
    mul_nonpos_of_nonneg_of_nonpos (Real.exp_nonneg _) hinit_sq
  have h0_sq : ‖Wp 0 - Wm 0‖ ^ 2 ≤ (M2_equal delta) ^ 2 := by linarith
  nlinarith [norm_nonneg (Wp 0 - Wm 0), M2_equal_nonneg hdelta]

/-- Whole-past sharp 2-oscillator upper bound: if `Wp, Wm` solve `W' + W = -i δ S`
with `‖Wp t‖ ≤ 1` and `‖Wm t‖ ≤ 1` for all `t ≤ 0`, then `‖W 0‖ ≤ M₂(δ)`. -/
theorem M2_upper_bound {Wp Wm Wp' Wm' : ℝ → ℂ} {delta : ℝ}
    (hdelta : 0 ≤ delta)
    (hWp : ∀ t ≤ 0, HasDerivAt Wp (Wp' t) t)
    (hWm : ∀ t ≤ 0, HasDerivAt Wm (Wm' t) t)
    (hWp_bd : ∀ t ≤ 0, ‖Wp t‖ ≤ 1)
    (hWm_bd : ∀ t ≤ 0, ‖Wm t‖ ≤ 1)
    (hode : ∀ t ≤ 0, (Wp' t - Wm' t) + (Wp t - Wm t) = -Complex.I * (delta : ℂ) * (Wp t + Wm t)) :
    ‖Wp 0 - Wm 0‖ ≤ M2_equal delta := by
  have hanti := M2_lyapunov_antitone (convex_Iic (0 : ℝ)) hdelta hWp hWm hWp_bd hWm_bd hode
  have hbd_all : ∀ T : ℝ, 0 ≤ T →
      ‖Wp 0 - Wm 0‖ ^ 2 - (M2_equal delta) ^ 2 ≤ Real.exp (-(1 + delta ^ 2) * T) * 4 := by
    intro T hT
    have hle := hanti (Set.mem_Iic.mpr (by linarith : -T ≤ 0)) (Set.mem_Iic.mpr le_rfl)
      (by linarith : -T ≤ 0)
    simp only [mul_zero, Real.exp_zero, one_mul] at hle
    have hpara := (endpoint_radial_ineq hdelta (hWp (-T) (by linarith)) (hWm (-T) (by linarith))
      (hWp_bd (-T) (by linarith)) (hWm_bd (-T) (by linarith)) (hode (-T) (by linarith))).1
    have hW_le : ‖Wp (-T) - Wm (-T)‖ ^ 2 - (M2_equal delta) ^ 2 ≤ 4 := by
      nlinarith [sq_nonneg ‖Wp (-T) + Wm (-T)‖, sq_nonneg (M2_equal delta)]
    have hexp_eq : (1 + delta ^ 2) * (-T) = -(1 + delta ^ 2) * T := by ring
    rw [hexp_eq] at hle
    exact le_trans hle (mul_le_mul_of_nonneg_left hW_le (Real.exp_nonneg _))
  have htend : Tendsto (fun T : ℝ => Real.exp (-(1 + delta ^ 2) * T) * 4) atTop (𝓝 0) := by
    have hlin : Tendsto (fun T : ℝ => -(1 + delta ^ 2) * T) atTop atBot := by
      have hpos : 0 < 1 + delta ^ 2 := by positivity
      have := tendsto_id.const_mul_atTop hpos
      refine (tendsto_neg_atTop_atBot.comp this).congr (fun T => ?_)
      simp only [Function.comp_apply, id_eq]
      ring
    simpa using (Real.tendsto_exp_atBot.comp hlin).mul_const (4 : ℝ)
  have h0_le : ‖Wp 0 - Wm 0‖ ^ 2 - (M2_equal delta) ^ 2 ≤ 0 := by
    refine le_of_tendsto_of_tendsto tendsto_const_nhds htend ?_
    filter_upwards [eventually_ge_atTop (0 : ℝ)] with T hT
    exact hbd_all T hT
  nlinarith [norm_nonneg (Wp 0 - Wm 0), M2_equal_nonneg hdelta]

/-- Sharp 2-oscillator upper bound directly for the causal envelope operator `K (±delta) f`. -/
theorem M2_upper_bound_K {delta M : ℝ} {f : ℝ → ℂ}
    (hdelta : 0 ≤ delta) (hf_cont : Continuous f) (hf_bound : ∀ s, ‖f s‖ ≤ M)
    (hp : ∀ t ≤ 0, ‖K delta f t‖ ≤ 1) (hm : ∀ t ≤ 0, ‖K (-delta) f t‖ ≤ 1) :
    ‖K delta f 0 - K (-delta) f 0‖ ≤ M2_equal delta := by
  refine M2_upper_bound hdelta
    (fun t _ => hasDerivAt_K delta hf_cont hf_bound t)
    (fun t _ => hasDerivAt_K (-delta) hf_cont hf_bound t)
    hp hm (fun t _ => ?_)
  push_cast
  ring

/-- Rigidity at the sharp 2-oscillator extremum `‖W(t)‖ = M₂(δ)`:
if `deriv (‖W‖²) t ≥ 0`, then `‖Wp t‖ = 1`, `‖Wm t‖ = 1`, `S t = (i / δ) W t`, and `W' t = 0`. -/
theorem M2_rigidity {Wp Wm : ℝ → ℂ} {Wp' Wm' : ℂ} {delta t : ℝ}
    (hdelta : 0 < delta)
    (hWp : HasDerivAt Wp Wp' t) (hWm : HasDerivAt Wm Wm' t)
    (hWp_bd : ‖Wp t‖ ≤ 1) (hWm_bd : ‖Wm t‖ ≤ 1)
    (hode : (Wp' - Wm') + (Wp t - Wm t) = -Complex.I * (delta : ℂ) * (Wp t + Wm t))
    (heq : ‖Wp t - Wm t‖ = M2_equal delta)
    (hstat : 0 ≤ deriv (fun s => ‖Wp s - Wm s‖ ^ 2) t) :
    ‖Wp t‖ = 1 ∧ ‖Wm t‖ = 1 ∧
      Wp t + Wm t = (Complex.I / (delta : ℂ)) * (Wp t - Wm t) ∧
      Wp' - Wm' = 0 := by
  set W : ℂ := Wp t - Wm t
  set S : ℂ := Wp t + Wm t
  set W' : ℂ := Wp' - Wm'
  have hW_sq : ‖W‖ ^ 2 = 4 * delta ^ 2 / (1 + delta ^ 2) := by
    rw [heq, M2_equal_sq]
  have hpara_eq : ‖S‖ ^ 2 + ‖W‖ ^ 2 = 2 * (‖Wp t‖ ^ 2 + ‖Wm t‖ ^ 2) :=
    complex_parallelogram_sq (Wp t) (Wm t)
  have hS_sq_le : ‖S‖ ^ 2 ≤ 4 / (1 + delta ^ 2) := by
    have h1 : ‖Wp t‖ ^ 2 ≤ 1 := by nlinarith [norm_nonneg (Wp t)]
    have h2 : ‖Wm t‖ ^ 2 ≤ 1 := by nlinarith [norm_nonneg (Wm t)]
    have h4 : 4 - 4 * delta ^ 2 / (1 + delta ^ 2) = 4 / (1 + delta ^ 2) := by
      have hpos : (1 + delta ^ 2 : ℝ) ≠ 0 := by positivity
      field_simp [hpos]; ring
    linarith
  have hsub_deriv : HasDerivAt (fun s => Wp s - Wm s) (Wp' - Wm') t := hWp.sub hWm
  have hnorm_deriv := hasDerivAt_norm_sq_complex hsub_deriv
  rw [hnorm_deriv.deriv] at hstat
  have hW'_eq : W' = -W - Complex.I * (delta : ℂ) * S := by linear_combination hode
  have hre_id : (starRingEnd ℂ W * W').re = -‖W‖ ^ 2 + delta * (starRingEnd ℂ W * (-Complex.I * S)).re := by
    rw [hW'_eq, show starRingEnd ℂ W * (-W - Complex.I * (delta : ℂ) * S) =
      -(starRingEnd ℂ W * W) + (delta : ℂ) * (starRingEnd ℂ W * (-Complex.I * S)) by ring]
    rw [Complex.add_re, Complex.neg_re, Complex.conj_mul', ← Complex.ofReal_pow,
      Complex.ofReal_re, Complex.re_ofReal_mul]
  have hre_ge : ‖W‖ ^ 2 / delta ≤ (starRingEnd ℂ W * (-Complex.I * S)).re := by
    rw [div_le_iff₀ hdelta]
    linarith
  have hdiff_sq : ‖S - (Complex.I / (delta : ℂ)) * W‖ ^ 2 =
      ‖S‖ ^ 2 + ‖W‖ ^ 2 / delta ^ 2 - (2 / delta) * (starRingEnd ℂ W * (-Complex.I * S)).re := by
    have hne : (delta : ℂ) ≠ 0 := Complex.ofReal_ne_zero.mpr (ne_of_gt hdelta)
    have hnorm_mul : ‖(Complex.I / (delta : ℂ)) * W‖ ^ 2 = ‖W‖ ^ 2 / delta ^ 2 := by
      rw [norm_mul, norm_div, Complex.norm_I, Complex.norm_real, Real.norm_eq_abs,
        abs_of_pos hdelta, mul_pow, one_div, inv_pow, div_eq_inv_mul]
    have hre_cross : (starRingEnd ℂ ((Complex.I / (delta : ℂ)) * W) * S).re =
        (1 / delta) * (starRingEnd ℂ W * (-Complex.I * S)).re := by
      have hconj : starRingEnd ℂ ((Complex.I / (delta : ℂ)) * W) * S =
          ((1 / delta : ℝ) : ℂ) * (starRingEnd ℂ W * (-Complex.I * S)) := by
        simp only [map_mul, map_div₀, Complex.conj_I, Complex.conj_ofReal, Complex.ofReal_div,
          Complex.ofReal_one]
        field_simp [hne]
      rw [hconj, Complex.re_ofReal_mul]
    have hexpand : ∀ a b : ℂ, ‖a - b‖ ^ 2 = ‖a‖ ^ 2 + ‖b‖ ^ 2 - 2 * (starRingEnd ℂ b * a).re := by
      intro a b
      simp only [Complex.sq_norm, Complex.normSq_apply, Complex.sub_re, Complex.sub_im,
        Complex.mul_re, Complex.conj_re, Complex.conj_im]
      ring
    rw [hexpand S ((Complex.I / (delta : ℂ)) * W), hnorm_mul, hre_cross]
    ring
  have hratio : ‖W‖ ^ 2 / delta ^ 2 = 4 / (1 + delta ^ 2) := by
    rw [hW_sq]
    have hne1 : (delta : ℝ) ≠ 0 := ne_of_gt hdelta
    have hne2 : (1 + delta ^ 2 : ℝ) ≠ 0 := by positivity
    field_simp [hne1, hne2]
  have hdiff_nonpos : ‖S - (Complex.I / (delta : ℂ)) * W‖ ^ 2 ≤ 0 := by
    have hterm : (2 / delta) * (‖W‖ ^ 2 / delta) ≤ (2 / delta) * (starRingEnd ℂ W * (-Complex.I * S)).re :=
      mul_le_mul_of_nonneg_left hre_ge (by positivity)
    have h2 : (2 / delta) * (‖W‖ ^ 2 / delta) = 2 * (‖W‖ ^ 2 / delta ^ 2) := by ring
    linarith
  have hS_eq : S = (Complex.I / (delta : ℂ)) * W := by
    have h0 : ‖S - (Complex.I / (delta : ℂ)) * W‖ = 0 := by
      nlinarith [norm_nonneg (S - (Complex.I / (delta : ℂ)) * W)]
    exact sub_eq_zero.mp (norm_eq_zero.mp h0)
  have hS_sq_eq : ‖S‖ ^ 2 = 4 / (1 + delta ^ 2) := by
    rw [hS_eq, norm_mul, norm_div, Complex.norm_I, Complex.norm_real, Real.norm_eq_abs,
      abs_of_pos hdelta, mul_pow, one_div, inv_pow, ← div_eq_inv_mul, hratio]
  have hsum_sq : ‖Wp t‖ ^ 2 + ‖Wm t‖ ^ 2 = 2 := by
    have h4 : 4 / (1 + delta ^ 2) + 4 * delta ^ 2 / (1 + delta ^ 2) = 4 := by
      have hpos : (1 + delta ^ 2 : ℝ) ≠ 0 := by positivity
      field_simp [hpos]
    linarith
  have hWp_eq : ‖Wp t‖ = 1 := by
    have h1 : ‖Wp t‖ ^ 2 ≤ 1 := by nlinarith [norm_nonneg (Wp t)]
    have h2 : ‖Wm t‖ ^ 2 ≤ 1 := by nlinarith [norm_nonneg (Wm t)]
    nlinarith [norm_nonneg (Wp t)]
  have hWm_eq : ‖Wm t‖ = 1 := by
    have h1 : ‖Wp t‖ ^ 2 ≤ 1 := by nlinarith [norm_nonneg (Wp t)]
    have h2 : ‖Wm t‖ ^ 2 ≤ 1 := by nlinarith [norm_nonneg (Wm t)]
    nlinarith [norm_nonneg (Wm t)]
  have hW'_zero : W' = 0 := by
    rw [hW'_eq, hS_eq]
    have hne : (delta : ℂ) ≠ 0 := Complex.ofReal_ne_zero.mpr (ne_of_gt hdelta)
    have hI2 : Complex.I * Complex.I = -1 := Complex.I_mul_I
    calc -W - Complex.I * (delta : ℂ) * (Complex.I / (delta : ℂ) * W)
        = -W - (Complex.I * Complex.I) * ((delta : ℂ) / (delta : ℂ)) * W := by ring
      _ = -W - (-1) * 1 * W := by rw [hI2, div_self hne]
      _ = 0 := by ring
  exact ⟨hWp_eq, hWm_eq, hS_eq, hW'_zero⟩

/-! ### Exact Attainment by Steady Midpoint Tone -/

/-- Exact attainment of `M2_equal delta` by the constant midpoint tone `f(t) = √(1 + δ²)`,
which simultaneously violates the midpoint spectral envelope `‖K 0 f 0‖ = √(1 + δ²) > 1`. -/
theorem M2_attained_by_midpoint {delta : ℝ} (hdelta : 0 < delta) :
    let f : ℝ → ℂ := fun _ => ((Real.sqrt (1 + delta ^ 2) : ℝ) : ℂ)
    (∀ t, K delta f t = ((Real.sqrt (1 + delta ^ 2) : ℝ) : ℂ) / (1 + Complex.I * (delta : ℂ))) ∧
    (∀ t, K (-delta) f t = ((Real.sqrt (1 + delta ^ 2) : ℝ) : ℂ) / (1 - Complex.I * (delta : ℂ))) ∧
    (∀ t, ‖K delta f t‖ = 1) ∧
    (∀ t, ‖K (-delta) f t‖ = 1) ∧
    ‖K delta f 0 - K (-delta) f 0‖ = M2_equal delta ∧
    ‖K 0 f 0‖ = Real.sqrt (1 + delta ^ 2) ∧
    1 < ‖K 0 f 0‖ := by
  intro f
  have hsq_pos : 0 < Real.sqrt (1 + delta ^ 2) := Real.sqrt_pos.mpr (by positivity)
  have hKp : ∀ t, K delta f t = ((Real.sqrt (1 + delta ^ 2) : ℝ) : ℂ) / (1 + Complex.I * (delta : ℂ)) :=
    fun t => K_const delta _ t
  have hKm : ∀ t, K (-delta) f t = ((Real.sqrt (1 + delta ^ 2) : ℝ) : ℂ) / (1 - Complex.I * (delta : ℂ)) := by
    intro t
    rw [K_const (-delta)]
    congr 1; push_cast; ring
  have hnorm_p : ∀ t, ‖K delta f t‖ = 1 := by
    intro t
    rw [hKp t, norm_div, Complex.norm_real, Real.norm_eq_abs, abs_of_pos hsq_pos,
      norm_one_add_I_mul, div_self (ne_of_gt hsq_pos)]
  have hnorm_m : ∀ t, ‖K (-delta) f t‖ = 1 := by
    intro t
    rw [K_const (-delta), norm_div, Complex.norm_real, Real.norm_eq_abs, abs_of_pos hsq_pos,
      norm_one_add_I_mul]
    simp [div_self (ne_of_gt hsq_pos)]
  have hdiff : ‖K delta f 0 - K (-delta) f 0‖ = M2_equal delta := by
    rw [hKp 0, hKm 0]
    have h1 : (1 + Complex.I * (delta : ℂ)) ≠ 0 := one_add_I_mul_ne_zero delta
    have h2 : (1 - Complex.I * (delta : ℂ)) ≠ 0 := by
      have := one_add_I_mul_ne_zero (-delta)
      convert this using 1; push_cast; ring
    have halg : ((Real.sqrt (1 + delta ^ 2) : ℝ) : ℂ) / (1 + Complex.I * (delta : ℂ)) -
        ((Real.sqrt (1 + delta ^ 2) : ℝ) : ℂ) / (1 - Complex.I * (delta : ℂ)) =
        -Complex.I * ((2 * delta : ℝ) : ℂ) * ((Real.sqrt (1 + delta ^ 2) : ℝ) : ℂ) /
          (((1 + delta ^ 2 : ℝ) : ℂ)) := by
      have hprod : (1 + Complex.I * (delta : ℂ)) * (1 - Complex.I * (delta : ℂ)) =
          ((1 + delta ^ 2 : ℝ) : ℂ) := by
        push_cast
        linear_combination -(delta : ℂ) ^ 2 * Complex.I_mul_I
      rw [div_sub_div _ _ h1 h2, hprod]
      push_cast
      ring
    rw [halg, norm_div, norm_mul, norm_mul, norm_neg, Complex.norm_I, one_mul,
      Complex.norm_real, Complex.norm_real, Complex.norm_real,
      Real.norm_eq_abs, Real.norm_eq_abs, Real.norm_eq_abs,
      abs_of_pos (by positivity : 0 < 2 * delta),
      abs_of_pos hsq_pos,
      abs_of_pos (by positivity : 0 < 1 + delta ^ 2)]
    unfold M2_equal
    have hne : Real.sqrt (1 + delta ^ 2) ≠ 0 := ne_of_gt hsq_pos
    field_simp [hne]
    rw [Real.sq_sqrt (by positivity)]
  have hK0 : ‖K 0 f 0‖ = Real.sqrt (1 + delta ^ 2) := by
    rw [K_const 0]
    simp [Complex.norm_real, Real.norm_eq_abs, abs_of_pos hsq_pos]
  have hgt : 1 < ‖K 0 f 0‖ := by
    rw [hK0]
    have : (1 : ℝ) < 1 + delta ^ 2 := by nlinarith
    exact (Real.lt_sqrt (by norm_num)).mpr (by linarith)
  exact ⟨hKp, hKm, hnorm_p, hnorm_m, hdiff, hK0, hgt⟩

/-! ### Exact Closed-Form Unequal-Radius Formula & Exact SRSS Crossing -/

/-- Exact two-branch unequal-radius 2-oscillator separation bound for `dp ≥ dm > 0`, `δ > 0`. -/
def M2_unequal (delta dp dm : ℝ) : ℝ :=
  if 4 * delta ^ 2 * dm ^ 2 ≤ dp ^ 2 - dm ^ 2 then
    2 * delta * dm
  else
    (delta / Real.sqrt (1 + delta ^ 2)) *
      Real.sqrt (dp ^ 2 + dm ^ 2 + Real.sqrt (4 * dp ^ 2 * dm ^ 2 - (dp ^ 2 - dm ^ 2) ^ 2 / delta ^ 2))

lemma M2_unequal_equal {delta d : ℝ} (hdelta : 0 < delta) (hd : 0 < d) :
    M2_unequal delta d d = d * M2_equal delta := by
  unfold M2_unequal M2_equal
  have hcond : ¬ (4 * delta ^ 2 * d ^ 2 ≤ d ^ 2 - d ^ 2) := by
    have : 0 < 4 * delta ^ 2 * d ^ 2 := by positivity
    linarith
  rw [ite_eq_right_iff.mpr (fun h => absurd h hcond)]
  have hinner : 4 * d ^ 2 * d ^ 2 - (d ^ 2 - d ^ 2) ^ 2 / delta ^ 2 = (2 * d ^ 2) ^ 2 := by ring
  rw [hinner, Real.sqrt_sq (by positivity)]
  have houter : d ^ 2 + d ^ 2 + 2 * d ^ 2 = (2 * d) ^ 2 := by ring
  rw [houter, Real.sqrt_sq (by positivity)]
  ring

private lemma M2_unequal_disc_pos {delta dp dm : ℝ}
    (hdelta : 0 < delta) (hdm : 0 < dm) (hge : dm ≤ dp)
    (hcase2 : dp ^ 2 - dm ^ 2 < 4 * delta ^ 2 * dm ^ 2) :
    0 < 4 * dp ^ 2 * dm ^ 2 - (dp ^ 2 - dm ^ 2) ^ 2 / delta ^ 2 := by
  have hP_nonneg : 0 ≤ dp ^ 2 - dm ^ 2 := by nlinarith
  have hP2_lt : (dp ^ 2 - dm ^ 2) ^ 2 < 4 * delta ^ 2 * dp ^ 2 * dm ^ 2 := by
    have h1 : (dp ^ 2 - dm ^ 2) ^ 2 ≤ (4 * delta ^ 2 * dm ^ 2) * (dp ^ 2 - dm ^ 2) := by
      nlinarith
    have h2 : (4 * delta ^ 2 * dm ^ 2) * (dp ^ 2 - dm ^ 2) < (4 * delta ^ 2 * dm ^ 2) * dp ^ 2 := by
      have : 0 < 4 * delta ^ 2 * dm ^ 2 := by positivity
      nlinarith
    linarith
  rw [sub_pos, div_lt_iff₀ (by positivity : 0 < delta ^ 2)]
  linarith

/-- Geometric defining inequality in Case 1 (`4 δ² d₋² ≤ d₊² - d₋²`):
`y = r / (2δ) = d₋` and `r ≤ √(d₊² - y²) + √(d₋² - y²)`. -/
theorem M2_unequal_geom_case1 {delta dp dm : ℝ}
    (hdelta : 0 < delta) (hdm : 0 < dm)
    (hcase1 : 4 * delta ^ 2 * dm ^ 2 ≤ dp ^ 2 - dm ^ 2) :
    let r := M2_unequal delta dp dm
    let y := r / (2 * delta)
    y = dm ∧ r ≤ Real.sqrt (dp ^ 2 - y ^ 2) + Real.sqrt (dm ^ 2 - y ^ 2) := by
  intro r y
  have hr : r = 2 * delta * dm := by simp [r, M2_unequal, hcase1]
  have hy : y = dm := by
    dsimp only [y]
    rw [hr]
    have hne : (2 * delta : ℝ) ≠ 0 := by positivity
    field_simp [hne]
  refine ⟨hy, ?_⟩
  rw [hr, hy, sub_self, Real.sqrt_zero, add_zero]
  exact (Real.le_sqrt (by positivity) (by nlinarith)).mpr (by nlinarith)

/-- Exact geometric defining equation in Case 2 (`d₊² - d₋² < 4 δ² d₋²`):
`y = r / (2δ) ≤ d₋` and `r = √(d₊² - y²) + √(d₋² - y²)`. -/
theorem M2_unequal_geom_case2 {delta dp dm : ℝ}
    (hdelta : 0 < delta) (hdm : 0 < dm) (hge : dm ≤ dp)
    (hcase2 : dp ^ 2 - dm ^ 2 < 4 * delta ^ 2 * dm ^ 2) :
    let r := M2_unequal delta dp dm
    let y := r / (2 * delta)
    y ≤ dm ∧ r = Real.sqrt (dp ^ 2 - y ^ 2) + Real.sqrt (dm ^ 2 - y ^ 2) := by
  intro r y
  have hdisc_pos := M2_unequal_disc_pos hdelta hdm hge hcase2
  set S : ℝ := dp ^ 2 + dm ^ 2
  set P : ℝ := dp ^ 2 - dm ^ 2
  set sD : ℝ := Real.sqrt (4 * dp ^ 2 * dm ^ 2 - P ^ 2 / delta ^ 2)
  have hsD_pos : 0 < sD := Real.sqrt_pos.mpr hdisc_pos
  have hsD_sq : sD ^ 2 = 4 * dp ^ 2 * dm ^ 2 - P ^ 2 / delta ^ 2 :=
    Real.sq_sqrt (le_of_lt hdisc_pos)
  have hS_pos : 0 < S := by positivity
  have hr : r = (delta / Real.sqrt (1 + delta ^ 2)) * Real.sqrt (S + sD) := by
    simp [r, M2_unequal, not_le.mpr hcase2, S, P, sD]
  have hr_nonneg : 0 ≤ r := by rw [hr]; positivity
  have hy_nonneg : 0 ≤ y := by dsimp only [y]; positivity
  have hr_sq : r ^ 2 = delta ^ 2 * (S + sD) / (1 + delta ^ 2) := by
    rw [hr, mul_pow, div_pow, Real.sq_sqrt (by positivity), Real.sq_sqrt (by positivity)]
    ring
  have hy_sq : y ^ 2 = (S + sD) / (4 * (1 + delta ^ 2)) := by
    dsimp only [y]
    rw [div_pow, hr_sq]
    have hne : delta ≠ 0 := ne_of_gt hdelta
    have hne2 : (1 + delta ^ 2 : ℝ) ≠ 0 := by positivity
    field_simp [hne, hne2]
    ring
  have hX_pos : 0 < 4 * delta ^ 2 * dm ^ 2 - P := by linarith
  have hsD_le : sD ≤ 2 * dm ^ 2 + (4 * delta ^ 2 * dm ^ 2 - P) := by
    have hdiff : (2 * dm ^ 2 + (4 * delta ^ 2 * dm ^ 2 - P)) ^ 2 - sD ^ 2 =
        (1 + 1 / delta ^ 2) * (4 * delta ^ 2 * dm ^ 2 - P) ^ 2 := by
      rw [hsD_sq]
      have hne : delta ≠ 0 := ne_of_gt hdelta
      have hdp2 : dp ^ 2 = dm ^ 2 + P := by dsimp only [P]; ring
      rw [hdp2]
      field_simp [hne]
      ring
    have hnonneg : 0 ≤ (2 * dm ^ 2 + (4 * delta ^ 2 * dm ^ 2 - P)) ^ 2 - sD ^ 2 := by
      rw [hdiff]; positivity
    nlinarith [hsD_pos]
  have hy_sq_le_dm : y ^ 2 ≤ dm ^ 2 := by
    rw [hy_sq, div_le_iff₀ (by positivity : 0 < 4 * (1 + delta ^ 2))]
    have : S = 2 * dm ^ 2 + P := by dsimp only [S, P]; ring
    linarith
  have hy_le_dm : y ≤ dm := by nlinarith
  have hy_sq_le_dp : y ^ 2 ≤ dp ^ 2 := by nlinarith
  have hmid_nonneg : 0 ≤ r ^ 2 + 2 * y ^ 2 - S := by
    have hmid_eq : r ^ 2 + 2 * y ^ 2 - S = ((1 + 2 * delta ^ 2) * sD - S) / (2 * (1 + delta ^ 2)) := by
      rw [hr_sq, hy_sq]
      have hne : (1 + delta ^ 2 : ℝ) ≠ 0 := by positivity
      field_simp [hne]
      ring
    rw [hmid_eq]
    refine div_nonneg ?_ (by positivity)
    have hsq_diff : ((1 + 2 * delta ^ 2) * sD) ^ 2 - S ^ 2 =
        ((1 + delta ^ 2) / delta ^ 2) * (4 * delta ^ 2 * dm ^ 2 - P) *
          (2 * delta ^ 2 * S + (1 + 2 * delta ^ 2) * P) := by
      rw [mul_pow, hsD_sq]
      have hne : delta ≠ 0 := ne_of_gt hdelta
      have h4 : 4 * dp ^ 2 * dm ^ 2 = S ^ 2 - P ^ 2 := by dsimp only [S, P]; ring
      have hS2 : S = 2 * dm ^ 2 + P := by dsimp only [S, P]; ring
      rw [h4]
      field_simp [hne]
      rw [hS2]
      ring
    have hP_nonneg : 0 ≤ P := by dsimp only [P]; nlinarith
    have hprod_nonneg : 0 ≤ ((1 + 2 * delta ^ 2) * sD) ^ 2 - S ^ 2 := by
      rw [hsq_diff]; positivity
    have hpos_lhs : 0 < (1 + 2 * delta ^ 2) * sD := by positivity
    nlinarith
  have hgeom_sq : (r ^ 2 + 2 * y ^ 2 - S) ^ 2 = 4 * (dp ^ 2 - y ^ 2) * (dm ^ 2 - y ^ 2) := by
    have h1 : (r ^ 2 + 2 * y ^ 2 - S) ^ 2 - 4 * (dp ^ 2 - y ^ 2) * (dm ^ 2 - y ^ 2) =
        delta ^ 2 * (16 * (1 + delta ^ 2) * y ^ 4 - 8 * S * y ^ 2 + P ^ 2 / delta ^ 2) := by
      have hr2 : r ^ 2 = 4 * delta ^ 2 * y ^ 2 := by
        dsimp only [y]
        have hne : (2 * delta : ℝ) ≠ 0 := by positivity
        field_simp [hne]; ring
      have hne : delta ≠ 0 := ne_of_gt hdelta
      have hS_def : S = dp ^ 2 + dm ^ 2 := rfl
      have hP_def : P = dp ^ 2 - dm ^ 2 := rfl
      rw [hr2]
      field_simp [hne]
      rw [hS_def, hP_def]
      ring
    have h2 : 16 * (1 + delta ^ 2) * y ^ 4 - 8 * S * y ^ 2 + P ^ 2 / delta ^ 2 = 0 := by
      have hy4 : y ^ 4 = (y ^ 2) ^ 2 := by ring
      rw [hy4, hy_sq]
      have hne1 : delta ≠ 0 := ne_of_gt hdelta
      have hne2 : (1 + delta ^ 2 : ℝ) ≠ 0 := by positivity
      have h4 : delta ^ 2 * (sD ^ 2 - S ^ 2) = -P ^ 2 * (1 + delta ^ 2) := by
        rw [hsD_sq]
        have hS4 : 4 * dp ^ 2 * dm ^ 2 - S ^ 2 = -P ^ 2 := by dsimp only [S, P]; ring
        field_simp [hne1]
        linarith
      field_simp [hne1, hne2]
      linear_combination 16 * h4
    rw [h2, mul_zero] at h1
    linarith
  refine ⟨hy_le_dm, ?_⟩
  have hrhs_nonneg : 0 ≤ Real.sqrt (dp ^ 2 - y ^ 2) + Real.sqrt (dm ^ 2 - y ^ 2) := by positivity
  have hsq_eq : r ^ 2 = (Real.sqrt (dp ^ 2 - y ^ 2) + Real.sqrt (dm ^ 2 - y ^ 2)) ^ 2 := by
    have hsp : (Real.sqrt (dp ^ 2 - y ^ 2)) ^ 2 = dp ^ 2 - y ^ 2 := Real.sq_sqrt (by linarith)
    have hsm : (Real.sqrt (dm ^ 2 - y ^ 2)) ^ 2 = dm ^ 2 - y ^ 2 := Real.sq_sqrt (by linarith)
    have hprod_sqrt : 2 * (Real.sqrt (dp ^ 2 - y ^ 2) * Real.sqrt (dm ^ 2 - y ^ 2)) =
        r ^ 2 + 2 * y ^ 2 - S := by
      have hsq_p : (2 * (Real.sqrt (dp ^ 2 - y ^ 2) * Real.sqrt (dm ^ 2 - y ^ 2))) ^ 2 =
          (r ^ 2 + 2 * y ^ 2 - S) ^ 2 := by
        rw [hgeom_sq]
        calc (2 * (Real.sqrt (dp ^ 2 - y ^ 2) * Real.sqrt (dm ^ 2 - y ^ 2))) ^ 2
            = 4 * (Real.sqrt (dp ^ 2 - y ^ 2)) ^ 2 * (Real.sqrt (dm ^ 2 - y ^ 2)) ^ 2 := by ring
          _ = 4 * (dp ^ 2 - y ^ 2) * (dm ^ 2 - y ^ 2) := by rw [hsp, hsm]
      have hnn : 0 ≤ 2 * (Real.sqrt (dp ^ 2 - y ^ 2) * Real.sqrt (dm ^ 2 - y ^ 2)) := by positivity
      exact (sq_eq_sq₀ hnn hmid_nonneg).mp hsq_p
    have hcalc : (Real.sqrt (dp ^ 2 - y ^ 2) + Real.sqrt (dm ^ 2 - y ^ 2)) ^ 2 = r ^ 2 := by
      calc (Real.sqrt (dp ^ 2 - y ^ 2) + Real.sqrt (dm ^ 2 - y ^ 2)) ^ 2
          = (Real.sqrt (dp ^ 2 - y ^ 2)) ^ 2 + (Real.sqrt (dm ^ 2 - y ^ 2)) ^ 2 +
              2 * (Real.sqrt (dp ^ 2 - y ^ 2) * Real.sqrt (dm ^ 2 - y ^ 2)) := by ring
        _ = (dp ^ 2 - y ^ 2) + (dm ^ 2 - y ^ 2) + (r ^ 2 + 2 * y ^ 2 - S) := by
              rw [hsp, hsm, hprod_sqrt]
        _ = r ^ 2 := by dsimp only [S]; ring
    exact hcalc.symm
  exact (sq_eq_sq₀ hr_nonneg hrhs_nonneg).mp hsq_eq

/-- Exact single displaced-tone realization of the closed-form unequal-radius formula
`M2_unequal delta dp dm` across both regimes: there exist `A ≥ 0` and `nu : ℝ` such that
`f(s) = A e^{i ν s}` satisfies `‖K delta f t‖ ≤ dp`, `‖K (-delta) f t‖ ≤ dm`, and
`‖K delta f t - K (-delta) f t‖ = M2_unequal delta dp dm` for all `t : ℝ`. -/
theorem M2_unequal_closed {delta dp dm : ℝ}
    (hdelta : 0 < delta) (hdm : 0 < dm) (hge : dm ≤ dp) :
    ∃ (A nu : ℝ), 0 ≤ A ∧
      let f : ℝ → ℂ := fun s => (A : ℂ) * Complex.exp (Complex.I * (nu : ℂ) * (s : ℂ))
      (∀ t, ‖K delta f t‖ ≤ dp) ∧
      (∀ t, ‖K (-delta) f t‖ ≤ dm) ∧
      (∀ t, ‖K delta f t - K (-delta) f t‖ = M2_unequal delta dp dm) := by
  have htone_norms : ∀ (A nu : ℝ) (hA : 0 ≤ A) (t : ℝ),
      let f : ℝ → ℂ := fun s => (A : ℂ) * Complex.exp (Complex.I * (nu : ℂ) * (s : ℂ))
      ‖K delta f t‖ = A / Real.sqrt (1 + (delta + nu) ^ 2) ∧
      ‖K (-delta) f t‖ = A / Real.sqrt (1 + (-delta + nu) ^ 2) ∧
      ‖K delta f t - K (-delta) f t‖ =
        2 * delta * A / (Real.sqrt (1 + (delta + nu) ^ 2) * Real.sqrt (1 + (-delta + nu) ^ 2)) := by
    intro A nu hA t f
    have hKp : K delta f t = (A : ℂ) * Complex.exp (Complex.I * (nu : ℂ) * (t : ℂ)) /
        (1 + Complex.I * ((delta + nu : ℝ) : ℂ)) := K_exp delta nu (A : ℂ) t
    have hKm : K (-delta) f t = (A : ℂ) * Complex.exp (Complex.I * (nu : ℂ) * (t : ℂ)) /
        (1 + Complex.I * ((-delta + nu : ℝ) : ℂ)) := K_exp (-delta) nu (A : ℂ) t
    have hexp_norm : ‖Complex.exp (Complex.I * (nu : ℂ) * (t : ℂ))‖ = 1 := by
      rw [Complex.norm_exp]
      have : (Complex.I * (nu : ℂ) * (t : ℂ)).re = 0 := by simp
      rw [this, Real.exp_zero]
    have h1 : ‖K delta f t‖ = A / Real.sqrt (1 + (delta + nu) ^ 2) := by
      rw [hKp, norm_div, norm_mul, Complex.norm_real, Real.norm_eq_abs, abs_of_nonneg hA,
        hexp_norm, mul_one, norm_one_add_I_mul]
    have h2 : ‖K (-delta) f t‖ = A / Real.sqrt (1 + (-delta + nu) ^ 2) := by
      rw [hKm, norm_div, norm_mul, Complex.norm_real, Real.norm_eq_abs, abs_of_nonneg hA,
        hexp_norm, mul_one, norm_one_add_I_mul]
    have h3 : ‖K delta f t - K (-delta) f t‖ =
        2 * delta * A / (Real.sqrt (1 + (delta + nu) ^ 2) * Real.sqrt (1 + (-delta + nu) ^ 2)) := by
      rw [hKp, hKm]
      have hne1 : (1 + Complex.I * ((delta + nu : ℝ) : ℂ)) ≠ 0 := one_add_I_mul_ne_zero (delta + nu)
      have hne2 : (1 + Complex.I * ((-delta + nu : ℝ) : ℂ)) ≠ 0 := one_add_I_mul_ne_zero (-delta + nu)
      have hsub : (A : ℂ) * Complex.exp (Complex.I * (nu : ℂ) * (t : ℂ)) /
          (1 + Complex.I * ((delta + nu : ℝ) : ℂ)) -
          (A : ℂ) * Complex.exp (Complex.I * (nu : ℂ) * (t : ℂ)) /
          (1 + Complex.I * ((-delta + nu : ℝ) : ℂ)) =
          (-Complex.I * ((2 * delta : ℝ) : ℂ) * (A : ℂ) * Complex.exp (Complex.I * (nu : ℂ) * (t : ℂ))) /
          ((1 + Complex.I * ((delta + nu : ℝ) : ℂ)) * (1 + Complex.I * ((-delta + nu : ℝ) : ℂ))) := by
        rw [div_sub_div _ _ hne1 hne2]
        congr 1
        push_cast
        ring
      rw [hsub, norm_div, norm_mul, norm_mul, norm_mul, norm_mul, norm_neg, Complex.norm_I,
        one_mul, Complex.norm_real, Complex.norm_real, Real.norm_eq_abs, Real.norm_eq_abs,
        abs_of_pos (by positivity : 0 < 2 * delta), abs_of_nonneg hA, hexp_norm, mul_one,
        norm_one_add_I_mul, norm_one_add_I_mul]
    exact ⟨h1, h2, h3⟩
  by_cases hcase1 : 4 * delta ^ 2 * dm ^ 2 ≤ dp ^ 2 - dm ^ 2
  · refine ⟨dm * Real.sqrt (1 + 4 * delta ^ 2), -delta, by positivity, ?_, ?_, ?_⟩
    · intro t
      rw [(htone_norms _ _ (by positivity) t).1]
      have h0 : 1 + (delta + -delta) ^ 2 = 1 := by ring
      rw [h0, Real.sqrt_one, div_one]
      have hsq : (dm * Real.sqrt (1 + 4 * delta ^ 2)) ^ 2 ≤ dp ^ 2 := by
        rw [mul_pow, Real.sq_sqrt (by positivity)]
        linarith
      nlinarith [mul_nonneg (le_of_lt hdm) (Real.sqrt_nonneg (1 + 4 * delta ^ 2))]
    · intro t
      rw [(htone_norms _ _ (by positivity) t).2.1]
      have h1 : 1 + (-delta + -delta) ^ 2 = 1 + 4 * delta ^ 2 := by ring
      rw [h1, mul_div_cancel_right₀ _ (ne_of_gt (Real.sqrt_pos.mpr (by positivity)))]
    · intro t
      rw [(htone_norms _ _ (by positivity) t).2.2]
      have h0 : 1 + (delta + -delta) ^ 2 = 1 := by ring
      have h1 : 1 + (-delta + -delta) ^ 2 = 1 + 4 * delta ^ 2 := by ring
      rw [h0, h1, Real.sqrt_one, one_mul]
      have hne : Real.sqrt (1 + 4 * delta ^ 2) ≠ 0 := ne_of_gt (Real.sqrt_pos.mpr (by positivity))
      simp only [M2_unequal, hcase1, ↓reduceIte]
      field_simp [hne]
  · push Not at hcase1
    have hdp : 0 < dp := lt_of_lt_of_le hdm hge
    have hnot : ¬ (4 * delta ^ 2 * dm ^ 2 ≤ dp ^ 2 - dm ^ 2) := not_le.mpr hcase1
    have hdisc_pos := M2_unequal_disc_pos hdelta hdm hge hcase1
    set S : ℝ := dp ^ 2 + dm ^ 2
    set P : ℝ := dp ^ 2 - dm ^ 2
    set sD : ℝ := Real.sqrt (4 * dp ^ 2 * dm ^ 2 - P ^ 2 / delta ^ 2)
    have hsD_pos : 0 < sD := Real.sqrt_pos.mpr hdisc_pos
    have hsD_sq : sD ^ 2 = 4 * dp ^ 2 * dm ^ 2 - P ^ 2 / delta ^ 2 :=
      Real.sq_sqrt (le_of_lt hdisc_pos)
    have hSsD_pos : 0 < S + sD := by positivity
    set nu : ℝ := -P * (1 + delta ^ 2) / (delta * (S + sD))
    set A : ℝ := 2 * dp * dm * Real.sqrt (1 + delta ^ 2) / Real.sqrt (S + sD)
    have hA_nonneg : 0 ≤ A := by positivity
    have hprod_S : (S + sD) * (S - sD) = P ^ 2 * (1 + delta ^ 2) / delta ^ 2 := by
      have hne : delta ≠ 0 := ne_of_gt hdelta
      have hS2 : S ^ 2 - 4 * dp ^ 2 * dm ^ 2 = P ^ 2 := by dsimp only [S, P]; ring
      calc (S + sD) * (S - sD) = S ^ 2 - sD ^ 2 := by ring
        _ = S ^ 2 - (4 * dp ^ 2 * dm ^ 2 - P ^ 2 / delta ^ 2) := by rw [hsD_sq]
        _ = P ^ 2 + P ^ 2 / delta ^ 2 := by linarith
        _ = P ^ 2 * (1 + delta ^ 2) / delta ^ 2 := by field_simp [hne]; ring
    have hnu_sq : nu ^ 2 = (1 + delta ^ 2) * (S - sD) / (S + sD) := by
      dsimp only [nu]
      have hne1 : delta ≠ 0 := ne_of_gt hdelta
      have hne2 : S + sD ≠ 0 := ne_of_gt hSsD_pos
      calc (-P * (1 + delta ^ 2) / (delta * (S + sD))) ^ 2
          = (P ^ 2 * (1 + delta ^ 2) / delta ^ 2) * (1 + delta ^ 2) / (S + sD) ^ 2 := by
            field_simp [hne1, hne2]
        _ = ((S + sD) * (S - sD)) * (1 + delta ^ 2) / (S + sD) ^ 2 := by rw [← hprod_S]
        _ = (1 + delta ^ 2) * (S - sD) / (S + sD) := by field_simp [hne2]
    have h2dnu : 2 * delta * nu = -2 * P * (1 + delta ^ 2) / (S + sD) := by
      dsimp only [nu]
      have hne1 : delta ≠ 0 := ne_of_gt hdelta
      have hne2 : S + sD ≠ 0 := ne_of_gt hSsD_pos
      field_simp [hne1, hne2]
    have hplus_sq : 1 + (delta + nu) ^ 2 = 4 * dm ^ 2 * (1 + delta ^ 2) / (S + sD) := by
      have hne : S + sD ≠ 0 := ne_of_gt hSsD_pos
      have hSP : S - P = 2 * dm ^ 2 := by dsimp only [S, P]; ring
      calc 1 + (delta + nu) ^ 2 = (1 + delta ^ 2) + nu ^ 2 + 2 * delta * nu := by ring
        _ = (1 + delta ^ 2) + (1 + delta ^ 2) * (S - sD) / (S + sD) +
              (-2 * P * (1 + delta ^ 2) / (S + sD)) := by rw [hnu_sq, h2dnu]
        _ = 2 * (1 + delta ^ 2) * (S - P) / (S + sD) := by field_simp [hne]; ring
        _ = 4 * dm ^ 2 * (1 + delta ^ 2) / (S + sD) := by rw [hSP]; ring
    have hminus_sq : 1 + (-delta + nu) ^ 2 = 4 * dp ^ 2 * (1 + delta ^ 2) / (S + sD) := by
      have hne : S + sD ≠ 0 := ne_of_gt hSsD_pos
      have hSP : S + P = 2 * dp ^ 2 := by dsimp only [S, P]; ring
      calc 1 + (-delta + nu) ^ 2 = (1 + delta ^ 2) + nu ^ 2 - 2 * delta * nu := by ring
        _ = (1 + delta ^ 2) + (1 + delta ^ 2) * (S - sD) / (S + sD) -
              (-2 * P * (1 + delta ^ 2) / (S + sD)) := by rw [hnu_sq, h2dnu]
        _ = 2 * (1 + delta ^ 2) * (S + P) / (S + sD) := by field_simp [hne]; ring
        _ = 4 * dp ^ 2 * (1 + delta ^ 2) / (S + sD) := by rw [hSP]; ring
    have hsqrt_p : Real.sqrt (1 + (delta + nu) ^ 2) =
        2 * dm * Real.sqrt (1 + delta ^ 2) / Real.sqrt (S + sD) := by
      rw [hplus_sq, Real.sqrt_div (by positivity),
        show 4 * dm ^ 2 * (1 + delta ^ 2) = (2 * dm) ^ 2 * (1 + delta ^ 2) by ring,
        Real.sqrt_mul (by positivity), Real.sqrt_sq (by positivity)]
    have hsqrt_m : Real.sqrt (1 + (-delta + nu) ^ 2) =
        2 * dp * Real.sqrt (1 + delta ^ 2) / Real.sqrt (S + sD) := by
      rw [hminus_sq, Real.sqrt_div (by positivity),
        show 4 * dp ^ 2 * (1 + delta ^ 2) = (2 * dp) ^ 2 * (1 + delta ^ 2) by ring,
        Real.sqrt_mul (by positivity), Real.sqrt_sq (by positivity)]
    have hne_s1 : Real.sqrt (1 + delta ^ 2) ≠ 0 := ne_of_gt (Real.sqrt_pos.mpr (by positivity))
    have hne_s2 : Real.sqrt (S + sD) ≠ 0 := ne_of_gt (Real.sqrt_pos.mpr hSsD_pos)
    have hne_dm : dm ≠ 0 := ne_of_gt hdm
    have hne_dp : dp ≠ 0 := ne_of_gt hdp
    refine ⟨A, nu, hA_nonneg, ?_, ?_, ?_⟩
    · intro t
      rw [(htone_norms A nu hA_nonneg t).1, hsqrt_p]
      dsimp only [A]
      have : 2 * dp * dm * Real.sqrt (1 + delta ^ 2) / Real.sqrt (S + sD) /
          (2 * dm * Real.sqrt (1 + delta ^ 2) / Real.sqrt (S + sD)) = dp := by
        field_simp [hne_s1, hne_s2, hne_dm]
      rw [this]
    · intro t
      rw [(htone_norms A nu hA_nonneg t).2.1, hsqrt_m]
      dsimp only [A]
      have : 2 * dp * dm * Real.sqrt (1 + delta ^ 2) / Real.sqrt (S + sD) /
          (2 * dp * Real.sqrt (1 + delta ^ 2) / Real.sqrt (S + sD)) = dm := by
        field_simp [hne_s1, hne_s2, hne_dp]
      rw [this]
    · intro t
      rw [(htone_norms A nu hA_nonneg t).2.2, hsqrt_p, hsqrt_m]
      rw [M2_unequal, ite_eq_right_iff.mpr (fun h => absurd h hnot)]
      dsimp only [A, S, P, sD]
      field_simp [hne_s1, hne_s2, hne_dm, hne_dp]

/-- Exact SRSS crossing detuning `δ₂^{SRSS} = (d₊² + d₋²) / (2 d₊ d₋)`. -/
def delta_srss (dp dm : ℝ) : ℝ :=
  (dp ^ 2 + dm ^ 2) / (2 * dp * dm)

/-- The SRSS crossing detuning always satisfies `δ_srss ≥ 1`, with equality iff `dp = dm`. -/
theorem delta_srss_ge_one {dp dm : ℝ} (hdp : 0 < dp) (hdm : 0 < dm) :
    1 ≤ delta_srss dp dm ∧ (delta_srss dp dm = 1 ↔ dp = dm) := by
  unfold delta_srss
  have hden : 0 < 2 * dp * dm := by positivity
  constructor
  · rw [one_le_div hden]
    nlinarith [sq_nonneg (dp - dm)]
  · rw [div_eq_one_iff_eq (ne_of_gt hden)]
    constructor
    · intro h
      have hsq : (dp - dm) ^ 2 = 0 := by linarith
      linarith [sq_eq_zero_iff.mp hsq]
    · intro h; subst h; ring

/-- Exact SRSS Crossing Theorem: at `δ = δ_srss(d₊, d₋)`, the sharp 2-oscillator bound
equals the SRSS combination `√(d₊² + d₋²)`. -/
theorem delta2_srss_exact {dp dm : ℝ} (hdm : 0 < dm) (hge : dm ≤ dp) :
    M2_unequal (delta_srss dp dm) dp dm = Real.sqrt (dp ^ 2 + dm ^ 2) := by
  have hdp : 0 < dp := lt_of_lt_of_le hdm hge
  set d := delta_srss dp dm
  have hd_pos : 0 < d := by dsimp only [d, delta_srss]; positivity
  have hcase2 : dp ^ 2 - dm ^ 2 < 4 * d ^ 2 * dm ^ 2 := by
    have hcalc : 4 * d ^ 2 * dm ^ 2 - (dp ^ 2 - dm ^ 2) =
        (3 * dp ^ 2 * dm ^ 2 + dm ^ 4) / dp ^ 2 := by
      dsimp only [d, delta_srss]
      have hne1 : dp ≠ 0 := ne_of_gt hdp
      have hne2 : dm ≠ 0 := ne_of_gt hdm
      field_simp [hne1, hne2]
      ring
    have hpos : 0 < (3 * dp ^ 2 * dm ^ 2 + dm ^ 4) / dp ^ 2 := by positivity
    linarith
  unfold M2_unequal
  rw [ite_eq_right_iff.mpr (fun h => absurd h (not_le.mpr hcase2))]
  have hS_pos : 0 < dp ^ 2 + dm ^ 2 := by positivity
  have hdisc : 4 * dp ^ 2 * dm ^ 2 - (dp ^ 2 - dm ^ 2) ^ 2 / d ^ 2 =
      (4 * dp ^ 2 * dm ^ 2 / (dp ^ 2 + dm ^ 2)) ^ 2 := by
    dsimp only [d, delta_srss]
    have hne1 : dp ≠ 0 := ne_of_gt hdp
    have hne2 : dm ≠ 0 := ne_of_gt hdm
    have hneS : dp ^ 2 + dm ^ 2 ≠ 0 := ne_of_gt hS_pos
    field_simp [hne1, hne2, hneS]
    ring
  rw [hdisc, Real.sqrt_sq (by positivity)]
  set Q : ℝ := (dp ^ 2 + dm ^ 2) ^ 2 + 4 * dp ^ 2 * dm ^ 2
  have hQ_pos : 0 < Q := by positivity
  have h1d : 1 + d ^ 2 = Q / (4 * dp ^ 2 * dm ^ 2) := by
    dsimp only [d, delta_srss, Q]
    have hne1 : dp ≠ 0 := ne_of_gt hdp
    have hne2 : dm ≠ 0 := ne_of_gt hdm
    field_simp [hne1, hne2]
    ring
  have hsum : dp ^ 2 + dm ^ 2 + 4 * dp ^ 2 * dm ^ 2 / (dp ^ 2 + dm ^ 2) =
      Q / (dp ^ 2 + dm ^ 2) := by
    dsimp only [Q]
    have hneS : dp ^ 2 + dm ^ 2 ≠ 0 := ne_of_gt hS_pos
    field_simp [hneS]
  rw [h1d, hsum, Real.sqrt_div (le_of_lt hQ_pos), Real.sqrt_div (le_of_lt hQ_pos)]
  have hsq4 : Real.sqrt (4 * dp ^ 2 * dm ^ 2) = 2 * dp * dm := by
    rw [show 4 * dp ^ 2 * dm ^ 2 = (2 * dp * dm) ^ 2 by ring, Real.sqrt_sq (by positivity)]
  rw [hsq4]
  have hneQ : Real.sqrt Q ≠ 0 := ne_of_gt (Real.sqrt_pos.mpr hQ_pos)
  have hneS : Real.sqrt (dp ^ 2 + dm ^ 2) ≠ 0 := ne_of_gt (Real.sqrt_pos.mpr hS_pos)
  have hne1 : dp ≠ 0 := ne_of_gt hdp
  have hne2 : dm ≠ 0 := ne_of_gt hdm
  dsimp only [d, delta_srss]
  field_simp [hneQ, hneS, hne1, hne2]
  rw [Real.sq_sqrt (le_of_lt hS_pos)]

/-! ### Exact √2 DDC / CQC Limiting Identity -/

/-- Der Kiureghian (1981) CQC modal correlation coefficient for equal damping `ζ`
and frequency ratio `b`. -/
def rho_cqc (b ζ : ℝ) : ℝ :=
  8 * ζ ^ 2 * b ^ ((3 : ℝ) / 2) / ((1 + b) * ((1 - b) ^ 2 + 4 * ζ ^ 2 * b))

/-- Exact small-damping limit of the Der Kiureghian CQC correlation coefficient
at frequency ratio `b(ζ) = (1 - ζ δ) / (1 + ζ δ)`: `ρ(b(ζ), ζ) → 1 / (1 + δ²)` as `ζ → 0⁺`. -/
theorem rho_cqc_tendsto {delta : ℝ} (hdelta : 0 < delta) :
    Tendsto (fun ζ : ℝ => rho_cqc ((1 - ζ * delta) / (1 + ζ * delta)) ζ)
      (𝓝[>] 0) (𝓝 (1 / (1 + delta ^ 2))) := by
  have heq : (fun ζ : ℝ => rho_cqc ((1 - ζ * delta) / (1 + ζ * delta)) ζ) =ᶠ[𝓝[>] 0]
      fun ζ : ℝ => (1 + ζ * delta) ^ 3 * ((1 - ζ * delta) / (1 + ζ * delta)) ^ ((3 : ℝ) / 2) /
        (1 + delta ^ 2 - ζ ^ 2 * delta ^ 2) := by
    have hmem : Set.Ioo (0 : ℝ) (1 / delta) ∈ 𝓝[>] (0 : ℝ) :=
      Ioo_mem_nhdsGT (by positivity)
    filter_upwards [hmem] with ζ hζ
    have hζ_pos : 0 < ζ := hζ.1
    have hζd_lt : ζ * delta < 1 := by
      have := hζ.2
      rw [lt_div_iff₀ hdelta] at this
      exact this
    have h1p : 1 + ζ * delta ≠ 0 := by linarith [mul_pos hζ_pos hdelta]
    have hden_ne : 1 + delta ^ 2 - ζ ^ 2 * delta ^ 2 ≠ 0 := by
      have : ζ ^ 2 * delta ^ 2 < 1 := by nlinarith [mul_pos hζ_pos hdelta]
      nlinarith
    have hζ_ne : ζ ≠ 0 := ne_of_gt hζ_pos
    set b : ℝ := (1 - ζ * delta) / (1 + ζ * delta)
    have hden_eq : (1 + b) * ((1 - b) ^ 2 + 4 * ζ ^ 2 * b) =
        8 * ζ ^ 2 * (1 + delta ^ 2 - ζ ^ 2 * delta ^ 2) / (1 + ζ * delta) ^ 3 := by
      dsimp only [b]
      field_simp [h1p]
      ring
    unfold rho_cqc
    rw [hden_eq]
    field_simp [h1p, hden_ne, hζ_ne]
  refine Tendsto.congr' heq.symm ?_
  have h0 : Tendsto (fun ζ : ℝ => ζ) (𝓝[>] 0) (𝓝 (0 : ℝ)) := tendsto_nhdsWithin_of_tendsto_nhds tendsto_id
  have h1p : Tendsto (fun ζ : ℝ => 1 + ζ * delta) (𝓝[>] 0) (𝓝 (1 : ℝ)) := by
    simpa using tendsto_const_nhds.add (h0.mul_const delta)
  have h1m : Tendsto (fun ζ : ℝ => 1 - ζ * delta) (𝓝[>] 0) (𝓝 (1 : ℝ)) := by
    simpa using tendsto_const_nhds.sub (h0.mul_const delta)
  have hfrac : Tendsto (fun ζ : ℝ => (1 - ζ * delta) / (1 + ζ * delta)) (𝓝[>] 0) (𝓝 (1 : ℝ)) := by
    simpa [Pi.div_def] using h1m.div h1p one_ne_zero
  have hpow : Tendsto (fun ζ : ℝ => ((1 - ζ * delta) / (1 + ζ * delta)) ^ ((3 : ℝ) / 2))
      (𝓝[>] 0) (𝓝 (1 : ℝ)) := by
    have hcont : ContinuousAt (fun x : ℝ => x ^ ((3 : ℝ) / 2)) 1 :=
      continuousAt_rpow_const 1 ((3 : ℝ) / 2) (Or.inl one_ne_zero)
    simpa [Function.comp_def] using hcont.tendsto.comp hfrac
  have hnum : Tendsto (fun ζ : ℝ => (1 + ζ * delta) ^ 3 *
      ((1 - ζ * delta) / (1 + ζ * delta)) ^ ((3 : ℝ) / 2)) (𝓝[>] 0) (𝓝 (1 : ℝ)) := by
    simpa using (h1p.pow 3).mul hpow
  have hden : Tendsto (fun ζ : ℝ => 1 + delta ^ 2 - ζ ^ 2 * delta ^ 2)
      (𝓝[>] 0) (𝓝 (1 + delta ^ 2)) := by
    simpa using tendsto_const_nhds.sub ((h0.pow 2).mul_const (delta ^ 2))
  exact hnum.div hden (by positivity)

/-- Exact `√2` DDC / CQC limiting identity:
`√(2 (1 - ρ(b(ζ), ζ))) → M₂(δ) / √2` as `ζ → 0⁺`. -/
theorem ddc_limit_identity {delta : ℝ} (hdelta : 0 < delta) :
    Tendsto (fun ζ : ℝ => Real.sqrt (2 * (1 - rho_cqc ((1 - ζ * delta) / (1 + ζ * delta)) ζ)))
      (𝓝[>] 0) (𝓝 (M2_equal delta / Real.sqrt 2)) := by
  have hlim := ((tendsto_const_nhds (x := (1 : ℝ))).sub (rho_cqc_tendsto hdelta)).const_mul 2
  have hsqrt : Tendsto (fun ζ : ℝ => Real.sqrt (2 * (1 - rho_cqc ((1 - ζ * delta) / (1 + ζ * delta)) ζ)))
      (𝓝[>] 0) (𝓝 (Real.sqrt (2 * (1 - 1 / (1 + delta ^ 2))))) :=
    (Real.continuous_sqrt.tendsto _).comp hlim
  have hval : Real.sqrt (2 * (1 - 1 / (1 + delta ^ 2))) = M2_equal delta / Real.sqrt 2 := by
    have hne : (1 + delta ^ 2 : ℝ) ≠ 0 := by positivity
    have halg : 2 * (1 - 1 / (1 + delta ^ 2)) = 2 * delta ^ 2 / (1 + delta ^ 2) := by
      field_simp [hne]; ring
    rw [halg, Real.sqrt_div (by positivity), Real.sqrt_mul (by norm_num),
      Real.sqrt_sq (le_of_lt hdelta)]
    unfold M2_equal
    have hs2 : Real.sqrt 2 ≠ 0 := ne_of_gt (Real.sqrt_pos.mpr (by norm_num))
    have hsd : Real.sqrt (1 + delta ^ 2) ≠ 0 := ne_of_gt (Real.sqrt_pos.mpr (by positivity))
    field_simp [hs2, hsd]
    rw [Real.sq_sqrt (by norm_num)]
  rwa [hval] at hsqrt

end

end SeismicJointSeparation
