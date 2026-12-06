import Mathlib.Analysis.SpecialFunctions.Complex.Circle
import Mathlib.Analysis.SpecialFunctions.Integrals.Basic
import Mathlib.Analysis.SpecialFunctions.ImproperIntegrals
import Mathlib.Analysis.Calculus.Deriv.Basic
import Mathlib.Analysis.Calculus.Deriv.Comp
import Mathlib.Analysis.Calculus.Deriv.Mul
import Mathlib.MeasureTheory.Integral.Bochner.Basic
import Mathlib.MeasureTheory.Integral.Prod
import Mathlib.MeasureTheory.Integral.IntervalIntegral.FundThmCalculus
import Mathlib.MeasureTheory.Measure.Lebesgue.Integral
import Mathlib.Tactic.Linarith
import Mathlib.Tactic.Ring
import Mathlib.Tactic.FieldSimp
import Mathlib.Tactic.Positivity

/-!
# Causal Envelope Operator, Symmetrization, Resolvent Identity, and Cutoff Lemma

Formalizes the analytic foundations of Paper 17
(*Sharp Bounds on Seismic Separation under a Common Response-Spectrum Constraint*):
- Causal first-order complex envelope filter
  `K eta f t = ∫ u in Set.Ioi 0, Complex.exp (-(1 + Complex.I * eta) * u) * f (t - u)`,
- `L¹`-norm contraction `‖K eta f t‖ ≤ M`, continuity, and ODE `Z' + (1 + i η) Z = f`,
- Exact closed-form evaluation on exponential tones `K_exp`,
- Exact Symmetrization Lemma (`K_symmetrize`, `symmetrize_preserves_bound`,
  `symmetrize_preserves_objective`),
- Resolvent Identity (`resolvent_identity`) and Lipschitz continuity (`K_lipschitz_eta`,
  `K_diff_two_lipschitz`),
- Rest-Start Smooth Cutoff Identity (`cutoff_identity`) and uniform error bound
  (`cutoff_error_bound`).
-/

namespace SeismicJointSeparation

noncomputable section

open Real Complex MeasureTheory Filter Topology

/-- Causal damped-oscillator envelope kernel `e^{-(1 + i η) u}`. -/
def ker (eta : ℝ) (u : ℝ) : ℂ :=
  Complex.exp (-(1 + Complex.I * (eta : ℂ)) * (u : ℂ))

/-- Causal convolution operator `K eta f t = ∫_{u > 0} e^{-(1 + i η) u} f(t - u) du`. -/
def K (eta : ℝ) (f : ℝ → ℂ) (t : ℝ) : ℂ :=
  ∫ u in Set.Ioi (0 : ℝ), Complex.exp (-(1 + Complex.I * (eta : ℂ)) * (u : ℂ)) * f (t - u)

lemma K_eq_ker (eta : ℝ) (f : ℝ → ℂ) (t : ℝ) :
    K eta f t = ∫ u in Set.Ioi (0 : ℝ), ker eta u * f (t - u) := rfl

lemma norm_ker (eta u : ℝ) : ‖ker eta u‖ = Real.exp (-u) := by
  unfold ker
  rw [Complex.norm_exp]
  congr 1
  simp [Complex.mul_re, Complex.add_re, Complex.ofReal_re, Complex.ofReal_im,
    Complex.I_re, Complex.I_im]

lemma ker_zero (eta : ℝ) : ker eta 0 = 1 := by
  simp [ker]

lemma ker_add (eta u v : ℝ) : ker eta (u + v) = ker eta u * ker eta v := by
  unfold ker
  rw [← Complex.exp_add]
  congr 1
  push_cast
  ring

lemma star_ker (eta u : ℝ) : starRingEnd ℂ (ker (-eta) u) = ker eta u := by
  unfold ker
  rw [← Complex.exp_conj]
  congr 1
  simp [map_neg, map_mul, map_add, Complex.conj_I, Complex.conj_ofReal]

lemma continuous_ker (eta : ℝ) : Continuous (ker eta) := by
  unfold ker
  fun_prop

lemma hasDerivAt_ker (eta u : ℝ) :
    HasDerivAt (ker eta) (-(1 + Complex.I * (eta : ℂ)) * ker eta u) u := by
  unfold ker
  have hlin : HasDerivAt (fun x : ℝ => -(1 + Complex.I * (eta : ℂ)) * (x : ℂ))
      (-(1 + Complex.I * (eta : ℂ))) u := by
    simpa using (Complex.ofRealCLM.hasDerivAt (x := u)).const_mul (-(1 + Complex.I * (eta : ℂ)))
  simpa [mul_comm] using hlin.cexp

lemma one_add_I_mul_ne_zero (omega : ℝ) : (1 + Complex.I * (omega : ℂ)) ≠ 0 := by
  intro h
  have hre := congr_arg Complex.re h
  simp at hre

lemma norm_one_add_I_mul (omega : ℝ) :
    ‖(1 : ℂ) + Complex.I * (omega : ℂ)‖ = Real.sqrt (1 + omega ^ 2) := by
  rw [Complex.norm_def, Complex.normSq_apply]
  congr 1
  simp [sq]

lemma integrableOn_exp_neg_Ioi :
    IntegrableOn (fun u : ℝ => Real.exp (-u)) (Set.Ioi 0) volume := by
  have h := integrableOn_exp_mul_Ioi (a := (-1 : ℝ)) (by norm_num) (0 : ℝ)
  simpa using h

lemma integral_exp_neg_Ioi :
    ∫ u in Set.Ioi (0 : ℝ), Real.exp (-u) = 1 := by
  have h := integral_exp_neg_Ioi_zero
  simpa using h

lemma integrableOn_mul_exp_neg_Ioi :
    IntegrableOn (fun u : ℝ => u * Real.exp (-u)) (Set.Ioi 0) volume := by
  have h : IntegrableOn (fun u : ℝ => Real.exp (-u / 2)) (Set.Ioi 0) volume := by
    have h1 := integrableOn_exp_mul_Ioi (a := (-1 / 2 : ℝ)) (by norm_num) (0 : ℝ)
    simpa [neg_div, mul_comm, div_eq_mul_inv] using h1
  refine (h.const_mul 2).mono' ?_ ?_
  · exact (continuous_id.mul (Real.continuous_exp.comp continuous_neg)).aestronglyMeasurable
  · filter_upwards [ae_restrict_mem measurableSet_Ioi] with u hu
    have hu0 : 0 ≤ u := le_of_lt hu
    rw [Real.norm_of_nonneg (mul_nonneg hu0 (Real.exp_nonneg _))]
    have hexp : u / 2 ≤ Real.exp (u / 2) := by
      have := Real.add_one_le_exp (u / 2)
      linarith
    have hmul : u * Real.exp (-u) ≤ 2 * Real.exp (-u / 2) := by
      have hrewrite : Real.exp (-u) = Real.exp (-u / 2) * Real.exp (-u / 2) := by
        rw [← Real.exp_add]; ring_nf
      rw [hrewrite]
      have hpos : 0 < Real.exp (-u / 2) := Real.exp_pos _
      have hprod : (u / 2) * Real.exp (-u / 2) ≤ 1 := by
        have h1 : Real.exp (u / 2) * Real.exp (-u / 2) = 1 := by
          rw [← Real.exp_add]
          have : u / 2 + -u / 2 = 0 := by ring
          rw [this, Real.exp_zero]
        nlinarith
      nlinarith
    exact hmul

lemma integral_mul_exp_neg_Ioi :
    ∫ u in Set.Ioi (0 : ℝ), u * Real.exp (-u) = 1 := by
  have hderiv : ∀ x ∈ Set.Ici (0 : ℝ),
      HasDerivAt (fun u : ℝ => -(u + 1) * Real.exp (-u)) (x * Real.exp (-x)) x := by
    intro x _
    have h1 : HasDerivAt (fun u : ℝ => -(u + 1)) (-1) x := by
      exact ((hasDerivAt_id x).add_const (1 : ℝ)).neg
    have h2 : HasDerivAt (fun u : ℝ => Real.exp (-u)) (-Real.exp (-x)) x := by
      simpa using (hasDerivAt_id x).neg.exp
    convert h1.mul h2 using 1
    ring
  have htend : Tendsto (fun u : ℝ => -(u + 1) * Real.exp (-u)) atTop (𝓝 0) := by
    have h1 : Tendsto (fun u : ℝ => (u + 1) * Real.exp (-(u + 1))) atTop (𝓝 0) := by
      have := (Real.tendsto_pow_mul_exp_neg_atTop_nhds_zero 1).comp
        (tendsto_atTop_add_const_right atTop (1 : ℝ) tendsto_id)
      simpa [Function.comp_def, pow_one] using this
    have h2 : Tendsto (fun u : ℝ => -(Real.exp 1) * ((u + 1) * Real.exp (-(u + 1)))) atTop (𝓝 0) := by
      simpa using h1.const_mul (-Real.exp 1)
    refine h2.congr (fun u => ?_)
    have : Real.exp 1 * Real.exp (-(u + 1)) = Real.exp (-u) := by
      rw [← Real.exp_add]; ring_nf
    calc -(Real.exp 1) * ((u + 1) * Real.exp (-(u + 1)))
        = -(u + 1) * (Real.exp 1 * Real.exp (-(u + 1))) := by ring
      _ = -(u + 1) * Real.exp (-u) := by rw [this]
  have hint := integral_Ioi_of_hasDerivAt_of_tendsto' hderiv integrableOn_mul_exp_neg_Ioi htend
  simpa using hint

lemma integrableOn_ker_Ioi (omega : ℝ) :
    IntegrableOn (ker omega) (Set.Ioi 0) volume := by
  refine integrableOn_exp_neg_Ioi.mono' (continuous_ker omega).aestronglyMeasurable ?_
  filter_upwards with u
  rw [norm_ker]

lemma integral_ker_Ioi (omega : ℝ) :
    ∫ u in Set.Ioi (0 : ℝ), ker omega u = 1 / (1 + Complex.I * (omega : ℂ)) := by
  set c : ℂ := 1 + Complex.I * (omega : ℂ)
  have hc : c ≠ 0 := one_add_I_mul_ne_zero omega
  have hderiv : ∀ x ∈ Set.Ici (0 : ℝ),
      HasDerivAt (fun u : ℝ => -(ker omega u) / c) (ker omega x) x := by
    intro x _
    have h := ((hasDerivAt_ker omega x).neg).div_const c
    convert h using 1
    field_simp [hc]
    ring
  have htend : Tendsto (fun u : ℝ => -(ker omega u) / c) atTop (𝓝 0) := by
    rw [tendsto_zero_iff_norm_tendsto_zero]
    have hnorm : (fun u : ℝ => ‖-(ker omega u) / c‖) = fun u : ℝ => Real.exp (-u) / ‖c‖ := by
      ext u
      rw [norm_div, norm_neg, norm_ker]
    rw [hnorm]
    have hexp : Tendsto (fun u : ℝ => Real.exp (-u)) atTop (𝓝 0) :=
      Real.tendsto_exp_atBot.comp tendsto_neg_atTop_atBot
    simpa using hexp.div_const ‖c‖
  have hint := integral_Ioi_of_hasDerivAt_of_tendsto' hderiv (integrableOn_ker_Ioi omega) htend
  rw [hint, ker_zero]
  ring

lemma aestronglyMeasurable_sub_left {f : ℝ → ℂ} (hf : AEStronglyMeasurable f volume) (t : ℝ) :
    AEStronglyMeasurable (fun u => f (t - u)) volume :=
  hf.comp_measurePreserving (Measure.measurePreserving_sub_left volume t)

lemma integrableOn_K_integrand (eta : ℝ) {f : ℝ → ℂ} {M : ℝ}
    (hf_meas : AEStronglyMeasurable f volume) (hf_bound : ∀ s, ‖f s‖ ≤ M) (t : ℝ) :
    IntegrableOn (fun u => ker eta u * f (t - u)) (Set.Ioi 0) volume := by
  have hM : 0 ≤ M := le_trans (norm_nonneg (f 0)) (hf_bound 0)
  refine (integrableOn_exp_neg_Ioi.mul_const M).mono' ?_ ?_
  · exact (continuous_ker eta).aestronglyMeasurable.mul
      (aestronglyMeasurable_sub_left hf_meas t).restrict
  · filter_upwards with u
    rw [norm_mul, norm_ker]
    exact mul_le_mul_of_nonneg_left (hf_bound (t - u)) (Real.exp_nonneg _)

/-- `L¹`-norm contraction bound for the causal envelope operator `K`:
if `‖f s‖ ≤ M` for all `s`, then `‖K eta f t‖ ≤ M`. -/
theorem norm_K_le (eta : ℝ) {f : ℝ → ℂ} {M : ℝ}
    (hf_meas : AEStronglyMeasurable f volume) (hf_bound : ∀ s, ‖f s‖ ≤ M) (t : ℝ) :
    ‖K eta f t‖ ≤ M := by
  rw [K_eq_ker]
  calc ‖∫ u in Set.Ioi (0 : ℝ), ker eta u * f (t - u)‖
      ≤ ∫ u in Set.Ioi (0 : ℝ), ‖ker eta u * f (t - u)‖ := norm_integral_le_integral_norm _
    _ ≤ ∫ u in Set.Ioi (0 : ℝ), Real.exp (-u) * M := by
        refine setIntegral_mono_on ?_ (integrableOn_exp_neg_Ioi.mul_const M) measurableSet_Ioi ?_
        · exact (integrableOn_K_integrand eta hf_meas hf_bound t).norm
        · intro u _
          rw [norm_mul, norm_ker]
          exact mul_le_mul_of_nonneg_left (hf_bound (t - u)) (Real.exp_nonneg _)
    _ = (∫ u in Set.Ioi (0 : ℝ), Real.exp (-u)) * M := integral_mul_const M _
    _ = M := by rw [integral_exp_neg_Ioi, one_mul]

lemma K_add (eta : ℝ) {f g : ℝ → ℂ} {Mf Mg : ℝ}
    (hf_meas : AEStronglyMeasurable f volume) (hf_bound : ∀ s, ‖f s‖ ≤ Mf)
    (hg_meas : AEStronglyMeasurable g volume) (hg_bound : ∀ s, ‖g s‖ ≤ Mg) (t : ℝ) :
    K eta (fun s => f s + g s) t = K eta f t + K eta g t := by
  simp only [K_eq_ker, mul_add]
  exact integral_add (integrableOn_K_integrand eta hf_meas hf_bound t)
    (integrableOn_K_integrand eta hg_meas hg_bound t)

lemma K_sub (eta : ℝ) {f g : ℝ → ℂ} {Mf Mg : ℝ}
    (hf_meas : AEStronglyMeasurable f volume) (hf_bound : ∀ s, ‖f s‖ ≤ Mf)
    (hg_meas : AEStronglyMeasurable g volume) (hg_bound : ∀ s, ‖g s‖ ≤ Mg) (t : ℝ) :
    K eta (fun s => f s - g s) t = K eta f t - K eta g t := by
  simp only [K_eq_ker, mul_sub]
  exact integral_sub (integrableOn_K_integrand eta hf_meas hf_bound t)
    (integrableOn_K_integrand eta hg_meas hg_bound t)

lemma K_const_mul (eta : ℝ) (c : ℂ) (f : ℝ → ℂ) (t : ℝ) :
    K eta (fun s => c * f s) t = c * K eta f t := by
  simp only [K_eq_ker]
  have h : (fun u => ker eta u * (c * f (t - u))) = fun u => c * (ker eta u * f (t - u)) := by
    ext u; ring
  rw [h, integral_const_mul]

/-- Exact action of `K eta` on a complex exponential tone `s ↦ A e^{i ν s}`. -/
theorem K_exp (eta nu : ℝ) (A : ℂ) (t : ℝ) :
    K eta (fun s => A * Complex.exp (Complex.I * (nu : ℂ) * (s : ℂ))) t =
      A * Complex.exp (Complex.I * (nu : ℂ) * (t : ℂ)) / (1 + Complex.I * ((eta + nu : ℝ) : ℂ)) := by
  rw [K_eq_ker]
  have hrew : (fun u : ℝ => ker eta u * (A * Complex.exp (Complex.I * (nu : ℂ) * ((t - u : ℝ) : ℂ)))) =
      fun u : ℝ => (A * Complex.exp (Complex.I * (nu : ℂ) * (t : ℂ))) * ker (eta + nu) u := by
    ext u
    unfold ker
    calc Complex.exp (-(1 + Complex.I * (eta : ℂ)) * (u : ℂ)) *
          (A * Complex.exp (Complex.I * (nu : ℂ) * ((t - u : ℝ) : ℂ)))
        = A * (Complex.exp (-(1 + Complex.I * (eta : ℂ)) * (u : ℂ)) *
          Complex.exp (Complex.I * (nu : ℂ) * ((t - u : ℝ) : ℂ))) := by ring
      _ = A * Complex.exp (-(1 + Complex.I * (eta : ℂ)) * (u : ℂ) +
          Complex.I * (nu : ℂ) * ((t - u : ℝ) : ℂ)) := by rw [← Complex.exp_add]
      _ = A * Complex.exp (Complex.I * (nu : ℂ) * (t : ℂ) +
          (-(1 + Complex.I * ((eta + nu : ℝ) : ℂ)) * (u : ℂ))) := by
            congr 2; push_cast; ring
      _ = (A * Complex.exp (Complex.I * (nu : ℂ) * (t : ℂ))) *
          Complex.exp (-(1 + Complex.I * ((eta + nu : ℝ) : ℂ)) * (u : ℂ)) := by
            rw [Complex.exp_add]; ring
  rw [hrew, integral_const_mul, integral_ker_Ioi, mul_one_div]

/-- Exact action of `K eta` on a constant input `s ↦ c`. -/
theorem K_const (eta : ℝ) (c : ℂ) (t : ℝ) :
    K eta (fun _ => c) t = c / (1 + Complex.I * (eta : ℂ)) := by
  have h := K_exp eta 0 c t
  simpa using h

/-- Change-of-variables representation of `K eta f t` as an integral over `(-∞, t)`. -/
lemma K_eq_integral_Iio (eta : ℝ) (f : ℝ → ℂ) (t : ℝ) :
    K eta f t = Complex.exp (-(1 + Complex.I * (eta : ℂ)) * (t : ℂ)) *
      ∫ s in Set.Iio t, Complex.exp ((1 + Complex.I * (eta : ℂ)) * (s : ℂ)) * f s := by
  rw [K_eq_ker]
  have hpull : Complex.exp (-(1 + Complex.I * (eta : ℂ)) * (t : ℂ)) *
      ∫ s in Set.Iio t, Complex.exp ((1 + Complex.I * (eta : ℂ)) * (s : ℂ)) * f s =
      ∫ s in Set.Iio t, Complex.exp (-(1 + Complex.I * (eta : ℂ)) * ((t - s : ℝ) : ℂ)) * f s := by
    rw [← integral_const_mul]
    congr 1 with s
    rw [← mul_assoc, ← Complex.exp_add]
    congr 2
    push_cast
    ring
  rw [hpull]
  have hsub := MeasureTheory.integral_sub_left_eq_self
    (fun s : ℝ => Set.indicator (Set.Iio t)
      (fun r => Complex.exp (-(1 + Complex.I * (eta : ℂ)) * ((t - r : ℝ) : ℂ)) * f r) s)
    (μ := volume) t
  rw [← integral_indicator measurableSet_Iio, ← hsub, ← integral_indicator measurableSet_Ioi]
  congr 1 with u
  by_cases hu : 0 < u
  · have hmem : t - u ∈ Set.Iio t := by simp [Set.mem_Iio, hu]
    simp [Set.indicator_of_mem, hu, hmem, ker]
  · have hnot : t - u ∉ Set.Iio t := by simp [Set.mem_Iio, hu]
    simp [Set.indicator_of_notMem, hu, hnot]

lemma integrableOn_exp_Iio (a : ℝ) :
    IntegrableOn (fun s : ℝ => Real.exp s) (Set.Iio a) volume := by
  have h : IntegrableOn (fun u : ℝ => Real.exp (a - u)) (Set.Ioi 0) volume := by
    have hrew : (fun u : ℝ => Real.exp (a - u)) = fun u => Real.exp a * Real.exp (-u) := by
      ext u; rw [sub_eq_add_neg, Real.exp_add]
    rw [hrew]
    exact integrableOn_exp_neg_Ioi.const_mul (Real.exp a)
  have hmp := Measure.measurePreserving_sub_left volume a
  rw [← integrable_indicator_iff measurableSet_Iio]
  rw [← hmp.integrable_comp_emb (MeasurableEquiv.subLeft a).measurableEmbedding]
  have hcomp : ((Set.Iio a).indicator (fun s : ℝ => Real.exp s)) ∘ (fun u : ℝ => a - u) =
      Set.indicator (Set.Ioi 0) (fun u => Real.exp (a - u)) := by
    ext u
    simp only [Function.comp_apply]
    by_cases hu : 0 < u
    · simp [Set.indicator_of_mem, hu, Set.mem_Iio]
    · simp [Set.indicator_of_notMem, hu, Set.mem_Iio]
  rw [hcomp, integrable_indicator_iff measurableSet_Ioi]
  exact h

lemma integrableOn_G_Iio (eta : ℝ) {f : ℝ → ℂ} {M : ℝ}
    (hf_meas : AEStronglyMeasurable f volume) (hf_bound : ∀ s, ‖f s‖ ≤ M) (a : ℝ) :
    IntegrableOn (fun s : ℝ => Complex.exp ((1 + Complex.I * (eta : ℂ)) * (s : ℂ)) * f s)
      (Set.Iio a) volume := by
  have hM : 0 ≤ M := le_trans (norm_nonneg (f 0)) (hf_bound 0)
  refine ((integrableOn_exp_Iio a).mul_const M).mono' ?_ ?_
  · have hcont : Continuous (fun s : ℝ => Complex.exp ((1 + Complex.I * (eta : ℂ)) * (s : ℂ))) := by
      fun_prop
    exact hcont.aestronglyMeasurable.mul hf_meas.restrict
  · filter_upwards with s
    rw [norm_mul, Complex.norm_exp]
    have hre : ((1 + Complex.I * (eta : ℂ)) * (s : ℂ)).re = s := by
      simp [Complex.mul_re, Complex.add_re, Complex.ofReal_re, Complex.ofReal_im,
        Complex.I_re, Complex.I_im]
    rw [hre]
    exact mul_le_mul_of_nonneg_left (hf_bound s) (Real.exp_nonneg _)

lemma integral_Iio_eq_add_intervalIntegral {G : ℝ → ℂ}
    (hG : ∀ a : ℝ, IntegrableOn G (Set.Iio a) volume) (t : ℝ) :
    ∫ s in Set.Iio t, G s = (∫ s in Set.Iio (0 : ℝ), G s) + ∫ s in (0 : ℝ)..t, G s := by
  by_cases ht : 0 ≤ t
  · have hdisj : Disjoint (Set.Iio (0 : ℝ)) (Set.Ico 0 t) :=
      Set.disjoint_left.mpr (fun x hx1 hx2 => not_lt_of_ge hx2.1 hx1)
    have hunion : Set.Iio t = Set.Iio (0 : ℝ) ∪ Set.Ico 0 t := by
      ext x; simp only [Set.mem_Iio, Set.mem_union, Set.mem_Ico]
      constructor
      · intro hx; by_cases hx0 : x < 0; exact Or.inl hx0; exact Or.inr ⟨not_lt.mp hx0, hx⟩
      · rintro (hx | ⟨_, hx⟩); exact lt_of_lt_of_le hx ht; exact hx
    have hIco : IntegrableOn G (Set.Ico 0 t) volume :=
      (hG t).mono_set (fun x hx => hx.2)
    rw [hunion, setIntegral_union hdisj measurableSet_Ico (hG 0) hIco]
    congr 1
    rw [intervalIntegral.integral_of_le ht, integral_Ioc_eq_integral_Ioo,
      integral_Ico_eq_integral_Ioo]
  · push Not at ht
    have hdisj : Disjoint (Set.Iio t) (Set.Ico t 0) :=
      Set.disjoint_left.mpr (fun x hx1 hx2 => not_lt_of_ge hx2.1 hx1)
    have hunion : Set.Iio (0 : ℝ) = Set.Iio t ∪ Set.Ico t 0 := by
      ext x; simp only [Set.mem_Iio, Set.mem_union, Set.mem_Ico]
      constructor
      · intro hx; by_cases hxt : x < t; exact Or.inl hxt; exact Or.inr ⟨not_lt.mp hxt, hx⟩
      · rintro (hx | ⟨_, hx⟩); exact lt_trans hx ht; exact hx
    have hIco : IntegrableOn G (Set.Ico t 0) volume :=
      (hG 0).mono_set (fun x hx => hx.2)
    have hsplit : ∫ s in Set.Iio (0 : ℝ), G s =
        (∫ s in Set.Iio t, G s) + ∫ s in Set.Ico t 0, G s := by
      rw [hunion, setIntegral_union hdisj measurableSet_Ico (hG t) hIco]
    have hint : ∫ s in (0 : ℝ)..t, G s = -∫ s in Set.Ico t 0, G s := by
      rw [intervalIntegral.integral_symm, intervalIntegral.integral_of_le (le_of_lt ht),
        integral_Ioc_eq_integral_Ioo, integral_Ico_eq_integral_Ioo]
    rw [hsplit, hint]
    ring

/-- For any bounded measurable input `f`, `K eta f` is continuous on `ℝ`. -/
theorem continuous_K (eta : ℝ) {f : ℝ → ℂ} {M : ℝ}
    (hf_meas : AEStronglyMeasurable f volume) (hf_bound : ∀ s, ‖f s‖ ≤ M) :
    Continuous (K eta f) := by
  set G : ℝ → ℂ := fun s => Complex.exp ((1 + Complex.I * (eta : ℂ)) * (s : ℂ)) * f s
  have hG : ∀ a : ℝ, IntegrableOn G (Set.Iio a) volume := integrableOn_G_Iio eta hf_meas hf_bound
  have hrew : K eta f = fun (t : ℝ) => Complex.exp (-(1 + Complex.I * (eta : ℂ)) * (t : ℂ)) *
      ((∫ s in Set.Iio (0 : ℝ), G s) + ∫ s in (0 : ℝ)..t, G s) := by
    ext t
    rw [K_eq_integral_Iio, integral_Iio_eq_add_intervalIntegral hG t]
  rw [hrew]
  have hprim : Continuous (fun t : ℝ => ∫ s in (0 : ℝ)..t, G s) := by
    refine intervalIntegral.continuous_primitive (fun a b => ?_) 0
    have hab : IntegrableOn G (Set.Iio (max a b + 1)) volume := hG (max a b + 1)
    exact (hab.mono_set (fun x hx => by
      simp only [Set.mem_Iio]
      have : x ≤ max a b := hx.2
      linarith)).intervalIntegrable
  have hexp : Continuous (fun t : ℝ => Complex.exp (-(1 + Complex.I * (eta : ℂ)) * (t : ℂ))) := by
    fun_prop
  exact hexp.mul (continuous_const.add hprim)

/-- For any continuous bounded input `f`, `K eta f` is `C¹` and solves the complex envelope ODE
`(K eta f)'(t) + (1 + i η) (K eta f)(t) = f(t)`. -/
theorem hasDerivAt_K (eta : ℝ) {f : ℝ → ℂ} {M : ℝ}
    (hf_cont : Continuous f) (hf_bound : ∀ s, ‖f s‖ ≤ M) (t : ℝ) :
    HasDerivAt (K eta f) (f t - (1 + Complex.I * (eta : ℂ)) * K eta f t) t := by
  set c : ℂ := 1 + Complex.I * (eta : ℂ)
  set G : ℝ → ℂ := fun s => Complex.exp (c * (s : ℂ)) * f s
  have hG_cont : Continuous G := by
    have : Continuous (fun s : ℝ => Complex.exp (c * (s : ℂ))) := by fun_prop
    exact this.mul hf_cont
  have hG : ∀ a : ℝ, IntegrableOn G (Set.Iio a) volume :=
    integrableOn_G_Iio eta hf_cont.aestronglyMeasurable hf_bound
  have hrew : K eta f = fun (x : ℝ) => Complex.exp (-c * (x : ℂ)) *
      ((∫ s in Set.Iio (0 : ℝ), G s) + ∫ s in (0 : ℝ)..x, G s) := by
    ext x
    rw [K_eq_integral_Iio, integral_Iio_eq_add_intervalIntegral hG x]
  rw [hrew]
  have h1 : HasDerivAt (fun x : ℝ => Complex.exp (-c * (x : ℂ))) (-c * Complex.exp (-c * (t : ℂ))) t := by
    have hlin : HasDerivAt (fun x : ℝ => -c * (x : ℂ)) (-c) t := by
      simpa using (Complex.ofRealCLM.hasDerivAt (x := t)).const_mul (-c)
    simpa [mul_comm] using hlin.cexp
  have h2 : HasDerivAt (fun x : ℝ => (∫ s in Set.Iio (0 : ℝ), G s) + ∫ s in (0 : ℝ)..x, G s) (G t) t := by
    have hprim := intervalIntegral.integral_hasDerivAt_right (hG_cont.intervalIntegrable 0 t)
      (hG_cont.stronglyMeasurableAtFilter volume (𝓝 t)) hG_cont.continuousAt
    simpa using hprim.const_add (∫ s in Set.Iio (0 : ℝ), G s)
  have hprod := h1.mul h2
  convert hprod using 1
  have hcancel : Complex.exp (-c * (t : ℂ)) * Complex.exp (c * (t : ℂ)) = 1 := by
    rw [← Complex.exp_add]
    have : -c * (t : ℂ) + c * (t : ℂ) = 0 := by ring
    rw [this, Complex.exp_zero]
  dsimp only [G]
  calc f t - c * (Complex.exp (-c * (t : ℂ)) *
        ((∫ s in Set.Iio (0 : ℝ), Complex.exp (c * (s : ℂ)) * f s) +
          ∫ s in (0 : ℝ)..t, Complex.exp (c * (s : ℂ)) * f s))
      = -c * Complex.exp (-c * (t : ℂ)) *
          ((∫ s in Set.Iio (0 : ℝ), Complex.exp (c * (s : ℂ)) * f s) +
            ∫ s in (0 : ℝ)..t, Complex.exp (c * (s : ℂ)) * f s) +
          (Complex.exp (-c * (t : ℂ)) * Complex.exp (c * (t : ℂ))) * f t := by
        rw [hcancel]; ring
    _ = -c * Complex.exp (-c * (t : ℂ)) *
          ((∫ s in Set.Iio (0 : ℝ), Complex.exp (c * (s : ℂ)) * f s) +
            ∫ s in (0 : ℝ)..t, Complex.exp (c * (s : ℂ)) * f s) +
          Complex.exp (-c * (t : ℂ)) * (Complex.exp (c * (t : ℂ)) * f t) := by ring

/-! ### Exact Symmetrization Lemma -/

/-- Purely imaginary phase-symmetrization `f_sym(s) = (f(s) - conj(f(s))) / 2`. -/
def symmetrize (f : ℝ → ℂ) (s : ℝ) : ℂ :=
  (f s - starRingEnd ℂ (f s)) / 2

lemma symmetrize_re_eq_zero (f : ℝ → ℂ) (s : ℝ) : (symmetrize f s).re = 0 := by
  simp [symmetrize]

lemma aestronglyMeasurable_symmetrize {f : ℝ → ℂ} (hf : AEStronglyMeasurable f volume) :
    AEStronglyMeasurable (symmetrize f) volume := by
  have hrew : symmetrize f = fun s => (1 / 2 : ℂ) * (f s - starRingEnd ℂ (f s)) := by
    ext s; unfold symmetrize; ring
  rw [hrew]
  exact (hf.sub (Complex.continuous_conj.comp_aestronglyMeasurable hf)).const_mul (1 / 2 : ℂ)

lemma norm_symmetrize_le {f : ℝ → ℂ} {M : ℝ} (hf : ∀ s, ‖f s‖ ≤ M) (s : ℝ) :
    ‖symmetrize f s‖ ≤ M := by
  unfold symmetrize
  calc ‖(f s - starRingEnd ℂ (f s)) / 2‖
      = ‖f s - starRingEnd ℂ (f s)‖ / 2 := by rw [norm_div, Complex.norm_ofNat]
    _ ≤ (‖f s‖ + ‖starRingEnd ℂ (f s)‖) / 2 := by
        gcongr; exact norm_sub_le _ _
    _ = ‖f s‖ := by rw [Complex.norm_conj]; ring
    _ ≤ M := hf s

/-- Exact commutation of `K` with phase symmetrization:
`K eta (symmetrize f) t = (K eta f t - conj (K (-eta) f t)) / 2`. -/
theorem K_symmetrize (eta : ℝ) {f : ℝ → ℂ} {M : ℝ}
    (hf_meas : AEStronglyMeasurable f volume) (hf_bound : ∀ s, ‖f s‖ ≤ M) (t : ℝ) :
    K eta (symmetrize f) t = (K eta f t - starRingEnd ℂ (K (-eta) f t)) / 2 := by
  have hconj_int : ∫ u in Set.Ioi (0 : ℝ), ker eta u * starRingEnd ℂ (f (t - u)) =
      starRingEnd ℂ (K (-eta) f t) := by
    have hrew : (fun u => ker eta u * starRingEnd ℂ (f (t - u))) =
        fun u => Complex.conjCLE (ker (-eta) u * f (t - u)) := by
      ext u
      simp [map_mul, star_ker]
    rw [hrew, K_eq_ker]
    exact Complex.conjCLE.integral_comp_comm (fun u => ker (-eta) u * f (t - u))
  have h1 : IntegrableOn (fun u => ker eta u * f (t - u)) (Set.Ioi 0) volume :=
    integrableOn_K_integrand eta hf_meas hf_bound t
  have h2 : IntegrableOn (fun u => ker eta u * starRingEnd ℂ (f (t - u))) (Set.Ioi 0) volume := by
    refine integrableOn_K_integrand eta
      (Complex.continuous_conj.comp_aestronglyMeasurable hf_meas)
      (fun s => by rw [Complex.norm_conj]; exact hf_bound s) t
  rw [K_eq_ker]
  have hrew : (fun u => ker eta u * symmetrize f (t - u)) =
      fun u => ((1 / 2 : ℂ) * (ker eta u * f (t - u) - ker eta u * starRingEnd ℂ (f (t - u)))) := by
    ext u; unfold symmetrize; ring
  rw [hrew, integral_const_mul, integral_sub h1 h2, hconj_int]
  simp only [K_eq_ker]
  ring

/-- Symmetrization preserves the symmetric unit spectral envelope bound. -/
theorem symmetrize_preserves_bound (eta : ℝ) {f : ℝ → ℂ} {M : ℝ}
    (hf_meas : AEStronglyMeasurable f volume) (hf_bound : ∀ s, ‖f s‖ ≤ M) (t : ℝ)
    (hp : ‖K eta f t‖ ≤ 1) (hm : ‖K (-eta) f t‖ ≤ 1) :
    ‖K eta (symmetrize f) t‖ ≤ 1 := by
  rw [K_symmetrize eta hf_meas hf_bound t, norm_div, Complex.norm_ofNat]
  have hsub : ‖K eta f t - starRingEnd ℂ (K (-eta) f t)‖ ≤ 2 := by
    calc ‖K eta f t - starRingEnd ℂ (K (-eta) f t)‖
        ≤ ‖K eta f t‖ + ‖starRingEnd ℂ (K (-eta) f t)‖ := norm_sub_le _ _
      _ = ‖K eta f t‖ + ‖K (-eta) f t‖ := by rw [Complex.norm_conj]
      _ ≤ 1 + 1 := add_le_add hp hm
      _ = 2 := by norm_num
  linarith

/-- Symmetrization preserves the real part of the relative displacement objective
and annihilates its imaginary part. -/
theorem symmetrize_preserves_objective (delta : ℝ) {f : ℝ → ℂ} {M : ℝ}
    (hf_meas : AEStronglyMeasurable f volume) (hf_bound : ∀ s, ‖f s‖ ≤ M) :
    (K delta (symmetrize f) 0 - K (-delta) (symmetrize f) 0).re =
      (K delta f 0 - K (-delta) f 0).re := by
  rw [K_symmetrize delta hf_meas hf_bound 0, K_symmetrize (-delta) hf_meas hf_bound 0, neg_neg]
  simp [Complex.sub_re, Complex.div_ofNat_re, Complex.conj_re]
  ring

theorem symmetrize_objective_im_zero (delta : ℝ) {f : ℝ → ℂ} {M : ℝ}
    (hf_meas : AEStronglyMeasurable f volume) (hf_bound : ∀ s, ‖f s‖ ≤ M) :
    (K delta (symmetrize f) 0 - K (-delta) (symmetrize f) 0).im = 0 := by
  rw [K_symmetrize delta hf_meas hf_bound 0, K_symmetrize (-delta) hf_meas hf_bound 0, neg_neg]
  simp [Complex.sub_im, Complex.div_ofNat_im, Complex.conj_im]
  ring

/-! ### Triangular Fubini Swap, Resolvent Identity, and Lipschitz Continuity -/

private lemma integrable_tri_exp_neg :
    Integrable (fun p : ℝ × ℝ => Set.indicator {q : ℝ × ℝ | q.1 < q.2} (fun q => Real.exp (-q.2)) p)
      ((volume.restrict (Set.Ioi (0 : ℝ))).prod (volume.restrict (Set.Ioi (0 : ℝ)))) := by
  have hmeas_set : MeasurableSet {q : ℝ × ℝ | q.1 < q.2} :=
    measurableSet_lt measurable_fst measurable_snd
  have hmeas : AEStronglyMeasurable
      (fun p : ℝ × ℝ => Set.indicator {q : ℝ × ℝ | q.1 < q.2} (fun q => Real.exp (-q.2)) p)
      ((volume.restrict (Set.Ioi (0 : ℝ))).prod (volume.restrict (Set.Ioi (0 : ℝ)))) :=
    ((Real.continuous_exp.comp continuous_neg).comp continuous_snd).aestronglyMeasurable.indicator
      hmeas_set
  rw [MeasureTheory.integrable_prod_iff' hmeas]
  constructor
  · filter_upwards [ae_restrict_mem measurableSet_Ioi] with w hw
    have hrew : (fun u => Set.indicator {q : ℝ × ℝ | q.1 < q.2} (fun q => Real.exp (-q.2)) (u, w)) =
        Set.indicator (Set.Iio w) (fun _ => Real.exp (-w)) := by
      ext u; by_cases h : u < w <;> simp [h]
    rw [hrew, integrable_indicator_iff measurableSet_Iio]
    have hfin : volume.restrict (Set.Ioi (0 : ℝ)) (Set.Iio w) < ⊤ := by
      rw [Measure.restrict_apply measurableSet_Iio]
      have : Set.Iio w ∩ Set.Ioi (0 : ℝ) = Set.Ioo 0 w := by
        ext x; simp [Set.mem_Ioo, Set.mem_Iio, Set.mem_Ioi, and_comm]
      rw [this, Real.volume_Ioo]
      exact ENNReal.ofReal_lt_top
    exact integrableOn_const (hs := hfin.ne)
  · have heq : ∀ᵐ w ∂(volume.restrict (Set.Ioi (0 : ℝ))),
        (∫ u in Set.Ioi (0 : ℝ),
          ‖Set.indicator {q : ℝ × ℝ | q.1 < q.2} (fun q => Real.exp (-q.2)) (u, w)‖) =
        w * Real.exp (-w) := by
      filter_upwards [ae_restrict_mem measurableSet_Ioi] with w hw
      have hw0 : 0 ≤ w := le_of_lt hw
      have hrew : (fun u => ‖Set.indicator {q : ℝ × ℝ | q.1 < q.2} (fun q => Real.exp (-q.2)) (u, w)‖) =
          Set.indicator (Set.Iio w) (fun _ => Real.exp (-w)) := by
        ext u
        by_cases h : u < w
        · simp [h, Real.norm_of_nonneg (Real.exp_nonneg _)]
        · simp [h]
      rw [hrew, integral_indicator measurableSet_Iio, Measure.restrict_restrict measurableSet_Iio]
      have hset : Set.Iio w ∩ Set.Ioi (0 : ℝ) = Set.Ioo 0 w := by
        ext x; simp [Set.mem_Ioo, Set.mem_Iio, Set.mem_Ioi, and_comm]
      rw [hset, setIntegral_const, smul_eq_mul, Real.volume_real_Ioo_of_le hw0, sub_zero]
    exact integrableOn_mul_exp_neg_Ioi.congr_fun_ae (heq.mono fun _ h => h.symm)

private lemma integral_Ioi_Ioo_swap {g : ℝ → ℝ → ℂ} {C : ℝ}
    (hg_meas : AEStronglyMeasurable (Function.uncurry g)
      ((volume.restrict (Set.Ioi (0 : ℝ))).prod (volume.restrict (Set.Ioi (0 : ℝ)))))
    (hg_bound : ∀ u w, 0 < u → u < w → ‖g u w‖ ≤ C * Real.exp (-w)) :
    ∫ w in Set.Ioi (0 : ℝ), ∫ u in Set.Ioo (0 : ℝ) w, g u w =
      ∫ u in Set.Ioi (0 : ℝ), ∫ w in Set.Ioi u, g u w := by
  set S : Set (ℝ × ℝ) := {q : ℝ × ℝ | q.1 < q.2}
  have hS : MeasurableSet S := measurableSet_lt measurable_fst measurable_snd
  set F : ℝ × ℝ → ℂ := S.indicator (Function.uncurry g)
  have hC : 0 ≤ C := by
    by_contra hlt
    push Not at hlt
    have h0 := hg_bound 1 2 zero_lt_one (by norm_num)
    have hneg : C * Real.exp (-2) < 0 := mul_neg_of_neg_of_pos hlt (Real.exp_pos _)
    linarith [norm_nonneg (g 1 2)]
  have hF_int : Integrable F
      ((volume.restrict (Set.Ioi (0 : ℝ))).prod (volume.restrict (Set.Ioi (0 : ℝ)))) := by
    refine (integrable_tri_exp_neg.const_mul C).mono' (hg_meas.indicator hS) ?_
    have hprod_ae : ∀ᵐ p ∂((volume.restrict (Set.Ioi (0 : ℝ))).prod (volume.restrict (Set.Ioi (0 : ℝ)))),
        p ∈ Set.Ioi (0 : ℝ) ×ˢ Set.Ioi (0 : ℝ) := by
      rw [Measure.prod_restrict]
      exact ae_restrict_mem (measurableSet_Ioi.prod measurableSet_Ioi)
    filter_upwards [hprod_ae] with ⟨u, w⟩ ⟨hu, _⟩
    dsimp only [F, Function.uncurry]
    by_cases huw : u < w
    · have hmem : (u, w) ∈ S := huw
      rw [Set.indicator_of_mem hmem, Set.indicator_of_mem hmem]
      exact hg_bound u w hu huw
    · have hnot : (u, w) ∉ S := huw
      rw [Set.indicator_of_notMem hnot, Set.indicator_of_notMem hnot]
      simp
  have hswap := MeasureTheory.integral_integral_swap (f := fun u w => F (u, w)) hF_int
  have hlhs : (∫ w in Set.Ioi (0 : ℝ), ∫ u in Set.Ioi (0 : ℝ), F (u, w)) =
      ∫ w in Set.Ioi (0 : ℝ), ∫ u in Set.Ioo (0 : ℝ) w, g u w := by
    refine setIntegral_congr_fun measurableSet_Ioi (fun w hw => ?_)
    have hrew : (fun u => F (u, w)) = Set.indicator (Set.Iio w) (fun u => g u w) := by
      ext u; by_cases h : u < w <;> simp [F, S, h]
    rw [hrew, integral_indicator measurableSet_Iio, Measure.restrict_restrict measurableSet_Iio]
    have hset : Set.Iio w ∩ Set.Ioi (0 : ℝ) = Set.Ioo 0 w := by
      ext x; simp [Set.mem_Ioo, Set.mem_Iio, Set.mem_Ioi, and_comm]
    rw [hset]
  have hrhs : (∫ u in Set.Ioi (0 : ℝ), ∫ w in Set.Ioi (0 : ℝ), F (u, w)) =
      ∫ u in Set.Ioi (0 : ℝ), ∫ w in Set.Ioi u, g u w := by
    refine setIntegral_congr_fun measurableSet_Ioi (fun u hu => ?_)
    have hrew : (fun w => F (u, w)) = Set.indicator (Set.Ioi u) (fun w => g u w) := by
      ext w; by_cases h : u < w <;> simp [F, S, h]
    rw [hrew, integral_indicator measurableSet_Ioi, Measure.restrict_restrict measurableSet_Ioi]
    have hset : Set.Ioi u ∩ Set.Ioi (0 : ℝ) = Set.Ioi u :=
      Set.inter_eq_left.mpr (fun x hx => lt_trans (Set.mem_Ioi.mp hu) (Set.mem_Ioi.mp hx))
    rw [hset]
  rw [← hlhs, ← hrhs]
  exact hswap.symm

lemma integral_Ioi_shift {h : ℝ → ℂ} (u : ℝ) :
    ∫ w in Set.Ioi u, h (w - u) = ∫ v in Set.Ioi (0 : ℝ), h v := by
  have hsub := MeasureTheory.integral_add_left_eq_self
    (fun v : ℝ => Set.indicator (Set.Ioi u) (fun w => h (w - u)) v) (μ := volume) u
  rw [← integral_indicator measurableSet_Ioi, ← hsub, ← integral_indicator measurableSet_Ioi]
  congr 1 with v
  by_cases hv : 0 < v
  · have hmem : u + v ∈ Set.Ioi u := by simp [Set.mem_Ioi, hv]
    simp [Set.indicator_of_mem, hv, hmem]
  · have hnot : u + v ∉ Set.Ioi u := by simp [Set.mem_Ioi, hv]
    simp [Set.indicator_of_notMem, hv, hnot]

/-- Exact resolvent identity for the causal envelope operator:
`K eta f t - K nu f t = -i (eta - nu) K eta (K nu f) t`. -/
theorem resolvent_identity (eta nu : ℝ) {f : ℝ → ℂ} {M : ℝ}
    (hf_meas : AEStronglyMeasurable f volume) (hf_bound : ∀ s, ‖f s‖ ≤ M) (t : ℝ) :
    K eta f t - K nu f t = -Complex.I * ((eta - nu : ℝ) : ℂ) * K eta (K nu f) t := by
  by_cases hEq : eta = nu
  · subst hEq; simp
  have hne : -Complex.I * ((eta - nu : ℝ) : ℂ) ≠ 0 := by
    intro h
    have hsub : ((eta - nu : ℝ) : ℂ) = 0 := by
      have hI : (-Complex.I : ℂ) ≠ 0 := neg_ne_zero.mpr Complex.I_ne_zero
      exact (mul_eq_zero.mp h).resolve_left hI
    exact hEq (sub_eq_zero.mp (Complex.ofReal_eq_zero.mp hsub))
  have hinner : ∀ w : ℝ, 0 < w →
      -Complex.I * ((eta - nu : ℝ) : ℂ) *
        ∫ u in Set.Ioo (0 : ℝ) w, ker eta u * ker nu (w - u) = ker eta w - ker nu w := by
    intro w hw
    rw [← integral_Ioc_eq_integral_Ioo, ← intervalIntegral.integral_of_le (le_of_lt hw)]
    set c : ℂ := -Complex.I * ((eta - nu : ℝ) : ℂ)
    have hrew : (fun u : ℝ => ker eta u * ker nu (w - u)) =
        fun u : ℝ => ker nu w * Complex.exp (c * (u : ℂ)) := by
      ext u
      unfold ker
      rw [← Complex.exp_add, ← Complex.exp_add]
      congr 1
      dsimp only [c]
      push_cast
      ring
    rw [hrew, intervalIntegral.integral_const_mul]
    have hderiv : ∀ u ∈ Set.uIcc (0 : ℝ) w,
        HasDerivAt (fun x : ℝ => Complex.exp (c * (x : ℂ)) / c) (Complex.exp (c * (u : ℂ))) u := by
      intro u _
      have hlin : HasDerivAt (fun x : ℝ => c * (x : ℂ)) c u := by
        simpa using (Complex.ofRealCLM.hasDerivAt (x := u)).const_mul c
      have h1 := (hlin.cexp).div_const c
      convert h1 using 1
      field_simp [hne]
    have hint := intervalIntegral.integral_eq_sub_of_hasDerivAt hderiv
      ((by fun_prop : Continuous fun x : ℝ => Complex.exp (c * (x : ℂ))).intervalIntegrable 0 w)
    rw [hint]
    simp only [Complex.ofReal_zero, mul_zero, Complex.exp_zero]
    have hexp_mul : ker nu w * Complex.exp (c * (w : ℂ)) = ker eta w := by
      unfold ker
      rw [← Complex.exp_add]
      congr 1
      dsimp only [c]
      push_cast
      ring
    calc c * (ker nu w * (Complex.exp (c * (w : ℂ)) / c - 1 / c))
        = ker nu w * Complex.exp (c * (w : ℂ)) - ker nu w := by
          field_simp [hne]
      _ = ker eta w - ker nu w := by rw [hexp_mul]
  have houter : K eta (K nu f) t =
      ∫ u in Set.Ioi (0 : ℝ), ∫ w in Set.Ioi u, ker eta u * ker nu (w - u) * f (t - w) := by
    rw [K_eq_ker]
    refine setIntegral_congr_fun measurableSet_Ioi (fun u _ => ?_)
    rw [K_eq_ker, ← integral_const_mul]
    have hshift := integral_Ioi_shift (h := fun v => ker eta u * (ker nu v * f (t - u - v))) u
    rw [← hshift]
    refine setIntegral_congr_fun measurableSet_Ioi (fun w _ => ?_)
    have ht : t - u - (w - u) = t - w := by ring
    rw [ht, mul_assoc]
  have hmeas_g : AEStronglyMeasurable
      (Function.uncurry fun u w : ℝ => ker eta u * ker nu (w - u) * f (t - w))
      ((volume.restrict (Set.Ioi (0 : ℝ))).prod (volume.restrict (Set.Ioi (0 : ℝ)))) := by
    have h1 : Continuous (fun p : ℝ × ℝ => ker eta p.1 * ker nu (p.2 - p.1)) :=
      ((continuous_ker eta).comp continuous_fst).mul
        ((continuous_ker nu).comp (continuous_snd.sub continuous_fst))
    have h2 : AEStronglyMeasurable (fun p : ℝ × ℝ => f (t - p.2))
        ((volume.restrict (Set.Ioi (0 : ℝ))).prod (volume.restrict (Set.Ioi (0 : ℝ)))) :=
      (aestronglyMeasurable_sub_left hf_meas t).restrict.comp_snd
    exact h1.aestronglyMeasurable.mul h2
  have hbound_g : ∀ u w, 0 < u → u < w → ‖ker eta u * ker nu (w - u) * f (t - w)‖ ≤ M * Real.exp (-w) := by
    intro u w _ _
    rw [norm_mul, norm_mul, norm_ker, norm_ker, ← Real.exp_add]
    have hexp : -u + -(w - u) = -w := by ring
    rw [hexp, mul_comm M]
    exact mul_le_mul_of_nonneg_left (hf_bound (t - w)) (Real.exp_nonneg _)
  rw [houter, ← integral_Ioi_Ioo_swap hmeas_g hbound_g, ← integral_const_mul]
  have hdiff : K eta f t - K nu f t =
      ∫ w in Set.Ioi (0 : ℝ), (ker eta w - ker nu w) * f (t - w) := by
    simp only [K_eq_ker, sub_mul]
    exact (integral_sub (integrableOn_K_integrand eta hf_meas hf_bound t)
      (integrableOn_K_integrand nu hf_meas hf_bound t)).symm
  rw [hdiff]
  refine (setIntegral_congr_fun measurableSet_Ioi (fun w hw => ?_)).symm
  rw [integral_mul_const, ← mul_assoc, hinner w hw]

/-- `1`-Lipschitz continuity of `eta ↦ K eta f t` when `‖K nu f‖_∞ ≤ M`. -/
theorem K_lipschitz_eta (eta nu : ℝ) {f : ℝ → ℂ} {Mf M : ℝ}
    (hf_meas : AEStronglyMeasurable f volume) (hf_bound : ∀ s, ‖f s‖ ≤ Mf)
    (hK_bound : ∀ s, ‖K nu f s‖ ≤ M) (t : ℝ) :
    ‖K eta f t - K nu f t‖ ≤ |eta - nu| * M := by
  rw [resolvent_identity eta nu hf_meas hf_bound t, norm_mul, norm_mul, norm_neg,
    Complex.norm_I, one_mul, Complex.norm_real, Real.norm_eq_abs]
  exact mul_le_mul_of_nonneg_left
    (norm_K_le eta (continuous_K nu hf_meas hf_bound).aestronglyMeasurable hK_bound t)
    (abs_nonneg _)

/-- `2`-Lipschitz continuity of `eta ↦ K eta f t - K (-eta) f t` when `‖K (±nu) f‖_∞ ≤ M`. -/
theorem K_diff_two_lipschitz (eta nu : ℝ) {f : ℝ → ℂ} {Mf M : ℝ}
    (hf_meas : AEStronglyMeasurable f volume) (hf_bound : ∀ s, ‖f s‖ ≤ Mf)
    (hp : ∀ s, ‖K nu f s‖ ≤ M) (hm : ∀ s, ‖K (-nu) f s‖ ≤ M) (t : ℝ) :
    ‖(K eta f t - K (-eta) f t) - (K nu f t - K (-nu) f t)‖ ≤ 2 * |eta - nu| * M := by
  have hrew : (K eta f t - K (-eta) f t) - (K nu f t - K (-nu) f t) =
      (K eta f t - K nu f t) - (K (-eta) f t - K (-nu) f t) := by ring
  rw [hrew]
  have h1 := K_lipschitz_eta eta nu hf_meas hf_bound hp t
  have h2 := K_lipschitz_eta (-eta) (-nu) hf_meas hf_bound hm t
  have habs : |-eta - -nu| = |eta - nu| := by
    rw [show -eta - -nu = -(eta - nu) by ring, abs_neg]
  rw [habs] at h2
  calc ‖(K eta f t - K nu f t) - (K (-eta) f t - K (-nu) f t)‖
      ≤ ‖K eta f t - K nu f t‖ + ‖K (-eta) f t - K (-nu) f t‖ := norm_sub_le _ _
    _ ≤ |eta - nu| * M + |eta - nu| * M := add_le_add h1 h2
    _ = 2 * |eta - nu| * M := by ring

/-! ### Rest-Start Smooth Cutoff Identity -/

/-- Exact rest-start smooth cutoff identity:
for any `C¹` ramp `χ : ℝ → ℝ` with bounded derivative `|χ'| ≤ L` and any bounded measurable `f`,
`K eta (χ * f) t = χ t * K eta f t - K eta (χ' * K eta f) t`. -/
theorem cutoff_identity (eta : ℝ) {f : ℝ → ℂ} {M : ℝ}
    (hf_meas : AEStronglyMeasurable f volume) (hf_bound : ∀ s, ‖f s‖ ≤ M)
    {χ χ' : ℝ → ℝ} {L : ℝ}
    (hχ_deriv : ∀ s, HasDerivAt χ (χ' s) s) (hχ'_cont : Continuous χ')
    (hχ'_bound : ∀ s, |χ' s| ≤ L) (t : ℝ) :
    K eta (fun s => (χ s : ℂ) * f s) t =
      (χ t : ℂ) * K eta f t - K eta (fun s => (χ' s : ℂ) * K eta f s) t := by
  have hM : 0 ≤ M := le_trans (norm_nonneg (f 0)) (hf_bound 0)
  have hL : 0 ≤ L := le_trans (abs_nonneg (χ' 0)) (hχ'_bound 0)
  have hftc : ∀ u : ℝ, 0 < u →
      ((χ (t - u) : ℂ) - (χ t : ℂ)) = -∫ v in Set.Ioo (0 : ℝ) u, (χ' (t - v) : ℂ) := by
    intro u hu
    rw [← integral_Ioc_eq_integral_Ioo, ← intervalIntegral.integral_of_le (le_of_lt hu)]
    have hder : ∀ v ∈ Set.uIcc (0 : ℝ) u,
        HasDerivAt (fun x : ℝ => (χ (t - x) : ℂ)) (-(χ' (t - v) : ℂ)) v := by
      intro v _
      have hsub : HasDerivAt (fun x : ℝ => t - x) (-1) v := by
        simpa using (hasDerivAt_id v).const_sub t
      have hcomp := (hχ_deriv (t - v)).comp v hsub
      simpa using hcomp.ofReal_comp
    have hint := intervalIntegral.integral_eq_sub_of_hasDerivAt hder
      (((Complex.continuous_ofReal.comp (hχ'_cont.comp (continuous_const.sub continuous_id))).neg).intervalIntegrable 0 u)
    rw [intervalIntegral.integral_neg] at hint
    simpa [sub_zero] using hint.symm
  have hχ_lip : ∀ u : ℝ, 0 ≤ u → ‖(χ (t - u) : ℂ) - (χ t : ℂ)‖ ≤ L * u := by
    intro u hu
    rw [← Complex.ofReal_sub, Complex.norm_real, Real.norm_eq_abs]
    have hmv := Convex.norm_image_sub_le_of_norm_hasDerivWithin_le
      (f := χ) (f' := χ') (s := Set.univ)
      (fun x _ => (hχ_deriv x).hasDerivWithinAt)
      (fun x _ => by simpa [Real.norm_eq_abs] using hχ'_bound x)
      convex_univ (Set.mem_univ (t - u)) (Set.mem_univ t)
    rw [abs_sub_comm]
    simpa [Real.norm_eq_abs, abs_of_nonneg hu] using hmv
  have hint_diff : IntegrableOn (fun u => ker eta u * (((χ (t - u) : ℂ) - (χ t : ℂ)) * f (t - u)))
      (Set.Ioi 0) volume := by
    have hχ_cont : Continuous χ := continuous_iff_continuousAt.mpr (fun s => (hχ_deriv s).continuousAt)
    have hmeas : AEStronglyMeasurable
        (fun u => ker eta u * (((χ (t - u) : ℂ) - (χ t : ℂ)) * f (t - u))) volume := by
      have h1 : Continuous (fun u : ℝ => ker eta u * ((χ (t - u) : ℂ) - (χ t : ℂ))) :=
        (continuous_ker eta).mul
          ((Complex.continuous_ofReal.comp (hχ_cont.comp (continuous_const.sub continuous_id))).sub continuous_const)
      have hrew : (fun u => ker eta u * (((χ (t - u) : ℂ) - (χ t : ℂ)) * f (t - u))) =
          fun u => (ker eta u * ((χ (t - u) : ℂ) - (χ t : ℂ))) * f (t - u) := by
        ext u; ring
      rw [hrew]
      exact h1.aestronglyMeasurable.mul (aestronglyMeasurable_sub_left hf_meas t)
    refine (integrableOn_mul_exp_neg_Ioi.const_mul (L * M)).mono' hmeas.restrict ?_
    filter_upwards [ae_restrict_mem measurableSet_Ioi] with u hu
    rw [norm_mul, norm_mul, norm_ker]
    have h1 := hχ_lip u (le_of_lt hu)
    have h2 := hf_bound (t - u)
    have hprod : ‖(χ (t - u) : ℂ) - (χ t : ℂ)‖ * ‖f (t - u)‖ ≤ (L * u) * M :=
      mul_le_mul h1 h2 (norm_nonneg _) (mul_nonneg hL (le_of_lt hu))
    calc Real.exp (-u) * (‖(χ (t - u) : ℂ) - (χ t : ℂ)‖ * ‖f (t - u)‖)
        ≤ Real.exp (-u) * ((L * u) * M) := mul_le_mul_of_nonneg_left hprod (Real.exp_nonneg _)
      _ = L * M * (u * Real.exp (-u)) := by ring
  have hint_const : IntegrableOn (fun u => ker eta u * ((χ t : ℂ) * f (t - u))) (Set.Ioi 0) volume := by
    have hrew : (fun u => ker eta u * ((χ t : ℂ) * f (t - u))) =
        fun u => (χ t : ℂ) * (ker eta u * f (t - u)) := by ext u; ring
    rw [hrew]
    exact (integrableOn_K_integrand eta hf_meas hf_bound t).const_mul (χ t : ℂ)
  have hK_split : K eta (fun s => (χ s : ℂ) * f s) t - (χ t : ℂ) * K eta f t =
      ∫ u in Set.Ioi (0 : ℝ), ker eta u * (((χ (t - u) : ℂ) - (χ t : ℂ)) * f (t - u)) := by
    have h1 : K eta (fun s => (χ s : ℂ) * f s) t =
        (∫ u in Set.Ioi (0 : ℝ), ker eta u * (((χ (t - u) : ℂ) - (χ t : ℂ)) * f (t - u))) +
        ∫ u in Set.Ioi (0 : ℝ), ker eta u * ((χ t : ℂ) * f (t - u)) := by
      rw [← integral_add hint_diff hint_const, K_eq_ker]
      congr 1 with u; ring
    have h2 : ∫ u in Set.Ioi (0 : ℝ), ker eta u * ((χ t : ℂ) * f (t - u)) =
        (χ t : ℂ) * K eta f t := by
      rw [K_eq_ker, ← integral_const_mul]
      congr 1 with u; ring
    rw [h1, h2]
    ring
  have hmeas_g : AEStronglyMeasurable
      (Function.uncurry fun v u : ℝ => ker eta u * (χ' (t - v) : ℂ) * f (t - u))
      ((volume.restrict (Set.Ioi (0 : ℝ))).prod (volume.restrict (Set.Ioi (0 : ℝ)))) := by
    have h1 : Continuous (fun p : ℝ × ℝ => ker eta p.2 * (χ' (t - p.1) : ℂ)) :=
      ((continuous_ker eta).comp continuous_snd).mul
        (Complex.continuous_ofReal.comp (hχ'_cont.comp (continuous_const.sub continuous_fst)))
    have h2 : AEStronglyMeasurable (fun p : ℝ × ℝ => f (t - p.2))
        ((volume.restrict (Set.Ioi (0 : ℝ))).prod (volume.restrict (Set.Ioi (0 : ℝ)))) :=
      (aestronglyMeasurable_sub_left hf_meas t).restrict.comp_snd
    exact h1.aestronglyMeasurable.mul h2
  have hbound_g : ∀ v u, 0 < v → v < u →
      ‖ker eta u * (χ' (t - v) : ℂ) * f (t - u)‖ ≤ (L * M) * Real.exp (-u) := by
    intro v u _ _
    rw [norm_mul, norm_mul, norm_ker, Complex.norm_real, Real.norm_eq_abs]
    have h1 := hχ'_bound (t - v)
    have h2 := hf_bound (t - u)
    have hprod : |χ' (t - v)| * ‖f (t - u)‖ ≤ L * M := mul_le_mul h1 h2 (norm_nonneg _) hL
    calc Real.exp (-u) * |χ' (t - v)| * ‖f (t - u)‖
        = Real.exp (-u) * (|χ' (t - v)| * ‖f (t - u)‖) := by ring
      _ ≤ Real.exp (-u) * (L * M) := mul_le_mul_of_nonneg_left hprod (Real.exp_nonneg _)
      _ = L * M * Real.exp (-u) := by ring
  have hswap := integral_Ioi_Ioo_swap hmeas_g hbound_g
  have hlhs : ∫ u in Set.Ioi (0 : ℝ), ker eta u * (((χ (t - u) : ℂ) - (χ t : ℂ)) * f (t - u)) =
      -(∫ u in Set.Ioi (0 : ℝ), ∫ v in Set.Ioo (0 : ℝ) u, ker eta u * (χ' (t - v) : ℂ) * f (t - u)) := by
    rw [← integral_neg]
    refine setIntegral_congr_fun measurableSet_Ioi (fun u hu => ?_)
    rw [hftc u hu]
    have hpull : ker eta u * ((-(∫ v in Set.Ioo (0 : ℝ) u, (χ' (t - v) : ℂ))) * f (t - u)) =
        -((ker eta u * f (t - u)) * ∫ v in Set.Ioo (0 : ℝ) u, (χ' (t - v) : ℂ)) := by ring
    rw [hpull, ← integral_const_mul]
    congr 1
    congr 1 with v
    ring
  have hrhs : ∫ v in Set.Ioi (0 : ℝ), ∫ u in Set.Ioi v, ker eta u * (χ' (t - v) : ℂ) * f (t - u) =
      K eta (fun s => (χ' s : ℂ) * K eta f s) t := by
    rw [K_eq_ker]
    refine setIntegral_congr_fun measurableSet_Ioi (fun v _ => ?_)
    have hshift := integral_Ioi_shift
      (h := fun w => ker eta (v + w) * (χ' (t - v) : ℂ) * f (t - (v + w))) v
    have hinner : (∫ u in Set.Ioi v, ker eta u * (χ' (t - v) : ℂ) * f (t - u)) =
        ∫ w in Set.Ioi (0 : ℝ), ker eta (v + w) * (χ' (t - v) : ℂ) * f (t - (v + w)) := by
      rw [← hshift]
      refine setIntegral_congr_fun measurableSet_Ioi (fun u _ => ?_)
      have h1 : v + (u - v) = u := by ring
      rw [h1]
    rw [hinner, K_eq_ker]
    have hrew : (fun w => ker eta (v + w) * (χ' (t - v) : ℂ) * f (t - (v + w))) =
        fun w => (ker eta v * (χ' (t - v) : ℂ)) * (ker eta w * f (t - v - w)) := by
      ext w
      rw [ker_add, show t - (v + w) = t - v - w by ring]
      ring
    rw [hrew, integral_const_mul, mul_assoc]
  rw [hlhs, hswap, hrhs] at hK_split
  exact eq_sub_of_add_eq (by linear_combination hK_split)

/-- Uniform rest-start smooth cutoff error bound: if `‖K eta f‖_∞ ≤ M` and `|χ'| ≤ L`, then
`‖K eta (χ * f) t - χ t * K eta f t‖ ≤ L * M`. -/
theorem cutoff_error_bound_general (eta : ℝ) {f : ℝ → ℂ} {Mf M : ℝ}
    (hf_meas : AEStronglyMeasurable f volume) (hf_bound : ∀ s, ‖f s‖ ≤ Mf)
    (hZ_bound : ∀ s, ‖K eta f s‖ ≤ M)
    {χ χ' : ℝ → ℝ} {L : ℝ}
    (hχ_deriv : ∀ s, HasDerivAt χ (χ' s) s) (hχ'_cont : Continuous χ')
    (hχ'_bound : ∀ s, |χ' s| ≤ L) (t : ℝ) :
    ‖K eta (fun s => (χ s : ℂ) * f s) t - (χ t : ℂ) * K eta f t‖ ≤ L * M := by
  have hL : 0 ≤ L := le_trans (abs_nonneg (χ' 0)) (hχ'_bound 0)
  rw [cutoff_identity eta hf_meas hf_bound hχ_deriv hχ'_cont hχ'_bound t]
  rw [show (χ t : ℂ) * K eta f t - K eta (fun s => (χ' s : ℂ) * K eta f s) t - (χ t : ℂ) * K eta f t =
      -K eta (fun s => (χ' s : ℂ) * K eta f s) t by ring, norm_neg]
  have hmeas : AEStronglyMeasurable (fun s => (χ' s : ℂ) * K eta f s) volume :=
    ((Complex.continuous_ofReal.comp hχ'_cont).mul (continuous_K eta hf_meas hf_bound)).aestronglyMeasurable
  have hbd : ∀ s, ‖(χ' s : ℂ) * K eta f s‖ ≤ L * M := fun s => by
    rw [norm_mul, Complex.norm_real, Real.norm_eq_abs]
    exact mul_le_mul (hχ'_bound s) (hZ_bound s) (norm_nonneg _) hL
  exact norm_K_le eta hmeas hbd t

/-- Unit-envelope uniform rest-start smooth cutoff error bound:
if `‖K eta f‖_∞ ≤ 1` and `|χ'| ≤ L`, then `‖K eta (χ * f) t - χ t * K eta f t‖ ≤ L`,
uniformly in all `eta : ℝ` and `t : ℝ`. -/
theorem cutoff_error_bound (eta : ℝ) {f : ℝ → ℂ} {Mf : ℝ}
    (hf_meas : AEStronglyMeasurable f volume) (hf_bound : ∀ s, ‖f s‖ ≤ Mf)
    (hZ_bound : ∀ s, ‖K eta f s‖ ≤ 1)
    {χ χ' : ℝ → ℝ} {L : ℝ}
    (hχ_deriv : ∀ s, HasDerivAt χ (χ' s) s) (hχ'_cont : Continuous χ')
    (hχ'_bound : ∀ s, |χ' s| ≤ L) (t : ℝ) :
    ‖K eta (fun s => (χ s : ℂ) * f s) t - (χ t : ℂ) * K eta f t‖ ≤ L := by
  simpa using cutoff_error_bound_general eta hf_meas hf_bound hZ_bound hχ_deriv hχ'_cont hχ'_bound t

end

end SeismicJointSeparation
