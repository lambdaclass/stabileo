import RockingOverturning.Core
import RockingOverturning.PhaseTransition
import Mathlib.MeasureTheory.Integral.Bochner.Set
import Mathlib.MeasureTheory.Integral.IntegralEqImproper
import Mathlib.Analysis.SpecialFunctions.ImproperIntegrals

/-!
# Theorem 5: Weak-Loss Limit (`r ↑ 1`), Exact Constant `C_lim`, and Quartic Slenderness Scaling

This module formalizes the mathematical core of Theorem 5 (weak-loss asymptotics as `r ↑ 1`,
`δ = 1 - r → 0⁺`) with zero `sorry` and core Lean axioms only:

1. **Exact Weak-Loss Integrand & Change of Variables:**
   - `weakLossIntegrand L = 4 * tanh³ L / (sinh L cosh L - L)` equals
     `4 * tanh L * B_coeff L * sech² L` (`weak_loss_integrand_eq`),
   - Uniform bounds `4 / cosh² L < weakLossIntegrand L < 6` for all `L > 0` and exponential
     tail bound `weakLossIntegrand L ≤ 64 * exp(-2L)` for all `L ≥ 1`,
   - Rigorous Lebesgue integrability on `(0, ∞)` (`C_lim_integrable`) and exact strict lower
     bound `4 < C_lim` (`four_lt_C_lim`), certifying why the sharp linear certificate `4(1 - r)`
     leaves a strict asymptotic gap (`4 / C_lim ≈ 72.69%`).
2. **Exact Stepwise Lower-Bound AM-GM Kernel & `O(√δ)` Localization:**
   - `weak_loss_step_lower`: on EVERY increasing swing (`x < r * y`),
     `(4 * (1 - r) / r²) * x * (r * y - x) * B_coeff L ≤ C_swing x y L`,
   - `weak_loss_A_localization`: any swing with cost `≤ E` localizes `x + y - 2 tanh L` and `y - x`
     within `O(√E)` (hence `O(√δ)` along `O(δ)` chains).
3. **Exact Vanishing-`A` Upper-Bound Riemann-Sum Step (`weak_loss_step_upper`):**
   - Choosing `z = (2 - r) * x`, `y = z / r`, and `L = artanh(x / r)` eliminates the even-mode
     `A_coeff` term identically and yields the exact Riemann-sum cost
     `C_swing x y L = ((1 - r) / r) * (4 * tanh L * B_coeff L) * (z - x)`.
4. **Exact Dimensional Quartic Slenderness Law (`quartic_slenderness_scaling`):**
   - Substituting Housner's rectangular restitution `1 - r = (3/2) sin² α` into
     `I_A = (π g α² / (2 p)) * E` gives `(3 π C_lim / 4) * (g α² sin² α / p) ~ (3 π C_lim / 4) (g α⁴ / p)`.
-/

namespace RockingOverturning

noncomputable section

open Real MeasureTheory Filter

/-! ### 1. Exact Weak-Loss Integrand, Uniform Bounds, Integrability & `4 < C_lim` -/

/-- Exact weak-loss integrand `4 tanh³ L / (sinh L cosh L - L)` on `L ∈ (0, ∞)`. -/
def weakLossIntegrand (L : ℝ) : ℝ :=
  4 * Real.tanh L ^ 3 / (Real.sinh L * Real.cosh L - L)

/-- The exact weak-loss constant `C_lim = ∫_0^∞ 4 tanh³ L / (sinh L cosh L - L) dL = 5.50302258872...`. -/
def C_lim : ℝ := ∫ L in Set.Ioi (0 : ℝ), weakLossIntegrand L

/-- Exact change-of-variables identity `x = tanh L`, `dx = sech² L dL`:
`4 tanh L * B(L) * (1 / cosh² L) = 4 tanh³ L / (sinh L cosh L - L)`. -/
lemma weak_loss_integrand_eq {L : ℝ} (hL : 0 < L) :
    4 * Real.tanh L * B_coeff L * (1 / Real.cosh L ^ 2) = weakLossIntegrand L := by
  unfold B_coeff weakLossIntegrand
  rw [Real.tanh_eq_sinh_div_cosh]
  have hc : Real.cosh L ≠ 0 := ne_of_gt (Real.cosh_pos L)
  have hden : Real.sinh L * Real.cosh L - L ≠ 0 := ne_of_gt (sc_sub_L_pos hL)
  field_simp [hc, hden]

/-- Fundamental identity: `tanh L * B(L) > 1` for ALL `L > 0` (equivalent to `sinh L < L cosh L`). -/
lemma tanh_mul_B_coeff_gt_one {L : ℝ} (hL : 0 < L) :
    1 < Real.tanh L * B_coeff L := by
  unfold B_coeff
  rw [Real.tanh_eq_sinh_div_cosh]
  have hc : 0 < Real.cosh L := Real.cosh_pos L
  have hden : 0 < Real.sinh L * Real.cosh L - L := sc_sub_L_pos hL
  have hprod : 0 < Real.cosh L * (Real.sinh L * Real.cosh L - L) := mul_pos hc hden
  have heq : Real.sinh L / Real.cosh L * (Real.sinh L ^ 2 / (Real.sinh L * Real.cosh L - L)) =
      Real.sinh L ^ 3 / (Real.cosh L * (Real.sinh L * Real.cosh L - L)) := by
    field_simp [ne_of_gt hc, ne_of_gt hden]
  rw [heq, one_lt_div hprod]
  have hcs : Real.cosh L ^ 2 - Real.sinh L ^ 2 = 1 := Real.cosh_sq_sub_sinh_sq L
  have hu : Real.sinh L < L * Real.cosh L := u_cosh_gt_sinh hL
  have hdiff : Real.sinh L ^ 3 - Real.cosh L * (Real.sinh L * Real.cosh L - L) =
      L * Real.cosh L - Real.sinh L * (Real.cosh L ^ 2 - Real.sinh L ^ 2) := by ring
  rw [hcs] at hdiff
  linarith

/-- Strict pointwise lower bound: `4 / cosh² L < weakLossIntegrand L` for all `L > 0`. -/
lemma four_sech_sq_lt_weakLossIntegrand {L : ℝ} (hL : 0 < L) :
    4 / Real.cosh L ^ 2 < weakLossIntegrand L := by
  rw [← weak_loss_integrand_eq hL]
  have hgt : 1 < Real.tanh L * B_coeff L := tanh_mul_B_coeff_gt_one hL
  have hpos : 0 < 1 / Real.cosh L ^ 2 := by positivity
  have hrew : 4 * Real.tanh L * B_coeff L * (1 / Real.cosh L ^ 2) =
      4 * (Real.tanh L * B_coeff L) * (1 / Real.cosh L ^ 2) := by ring
  have hlhs : 4 / Real.cosh L ^ 2 = 4 * 1 * (1 / Real.cosh L ^ 2) := by ring
  rw [hrew, hlhs]
  nlinarith

lemma weakLossIntegrand_pos {L : ℝ} (hL : 0 < L) : 0 < weakLossIntegrand L := by
  have h1 := four_sech_sq_lt_weakLossIntegrand hL
  have h2 : 0 < 4 / Real.cosh L ^ 2 := by positivity
  linarith

/-- Uniform global upper bound: `weakLossIntegrand L < 6` for ALL `L > 0`
(tight as `L → 0⁺`, since `4 tanh³ L / (sinh L cosh L - L) → 6`). -/
lemma weakLossIntegrand_lt_six {L : ℝ} (hL : 0 < L) : weakLossIntegrand L < 6 := by
  unfold weakLossIntegrand
  have hden : 0 < Real.sinh L * Real.cosh L - L := sc_sub_L_pos hL
  rw [div_lt_iff₀ hden]
  have htanh_lt : Real.tanh L < L := by
    rw [Real.tanh_eq_sinh_div_cosh, div_lt_iff₀ (Real.cosh_pos L)]
    exact u_cosh_gt_sinh hL
  have htanh_pos : 0 < Real.tanh L := tanh_pos_of_pos hL
  have hcube : Real.tanh L ^ 3 < L ^ 3 := pow_lt_pow_left₀ htanh_lt (le_of_lt htanh_pos) (by norm_num)
  have hsc : 2 / 3 * L ^ 3 < Real.sinh L * Real.cosh L - L := by
    rw [sinh_mul_cosh_eq]
    have := sinh_gt_cubic (show 0 < 2 * L by linarith)
    linarith
  linarith

/-- Exponential tail lower bound on denominator: `exp(2L) / 16 ≤ sinh L cosh L - L` for `L ≥ 1`. -/
lemma sc_sub_L_exp_lower {L : ℝ} (hL : 1 ≤ L) :
    Real.exp (2 * L) / 16 ≤ Real.sinh L * Real.cosh L - L := by
  -- Equivalent to `0 ≤ 3 * exp(2L) - 4 * exp(-2L) - 16 * L`
  have hrew : Real.sinh L * Real.cosh L - L =
      (Real.exp (2 * L) - Real.exp (-2 * L) - 4 * L) / 4 := by
    rw [sinh_mul_cosh_eq, Real.sinh_eq, show -(2 * L) = -2 * L by ring]; ring
  rw [hrew]
  -- Prove `3/4 * exp(2L) - exp(-2L) - 4L ≥ 0` for `L ≥ 1` via `exp(2L) = exp 2 * exp(2(L-1))`
  -- Wait: even simpler! `exp(2L) ≥ 1 + 2L + 2L² + (4/3)L³`? Or MVT from `L = 1`:
  -- At `L = 1`: `e > 2.718` (`Real.exp_one_gt_d9`) => `e² > 7.38`, so `(3/4)*7.38 - 1 - 4 = 0.535 > 0`!
  -- Derivative for `t ≥ 1`: `(3/2) exp(2t) + 2 exp(-2t) - 4 > (3/2)(1 + 2t) - 4 ≥ 9/2 - 4 = 1/2 > 0`!
  let g : ℝ → ℝ := fun s => 3 / 4 * Real.exp (2 * s) - Real.exp (-2 * s) - 4 * s
  have hg1 : 0 < g 1 := by
    dsimp only [g]
    have he1 : (27 / 10 : ℝ) < Real.exp 1 := lt_trans (by norm_num) Real.exp_one_gt_d9
    have he2 : (729 / 100 : ℝ) < Real.exp 2 := by
      have hsq : Real.exp 2 = Real.exp 1 * Real.exp 1 := by
        rw [← Real.exp_add]; norm_num
      rw [hsq]; nlinarith
    have hem2 : Real.exp (-2 : ℝ) < 1 := Real.exp_lt_one_iff.mpr (by norm_num)
    have h21 : (2 : ℝ) * 1 = 2 := by norm_num
    have hm21 : (-2 : ℝ) * 1 = -2 := by norm_num
    rw [h21, hm21]
    linarith
  have hg_ge : 0 ≤ g L := by
    rcases eq_or_lt_of_le hL with rfl | hgt
    · exact le_of_lt hg1
    · have hcont : ContinuousOn g (Set.Icc 1 L) := by
        dsimp only [g]
        have h1 : Continuous (fun s : ℝ => 3 / 4 * Real.exp (2 * s)) :=
          continuous_const.mul (Real.continuous_exp.comp (continuous_const.mul continuous_id))
        have h2 : Continuous (fun s : ℝ => Real.exp (-2 * s)) :=
          Real.continuous_exp.comp (continuous_const.mul continuous_id)
        exact ((h1.sub h2).sub (continuous_const.mul continuous_id)).continuousOn
      have hdiff : ∀ t ∈ Set.Ioo (1 : ℝ) L,
          HasDerivAt g (3 / 2 * Real.exp (2 * t) + 2 * Real.exp (-2 * t) - 4) t := by
        intro t _
        dsimp only [g]
        have ha : HasDerivAt (fun s : ℝ => 3 / 4 * Real.exp (2 * s)) (3 / 2 * Real.exp (2 * t)) t := by
          have harg : HasDerivAt (fun s : ℝ => 2 * s) 2 t := by
            simpa using (hasDerivAt_id' t).const_mul (2 : ℝ)
          have := harg.exp.const_mul (3 / 4 : ℝ)
          convert this using 1; ring
        have hb : HasDerivAt (fun s : ℝ => Real.exp (-2 * s)) (-2 * Real.exp (-2 * t)) t := by
          have harg : HasDerivAt (fun s : ℝ => -2 * s) (-2) t := by
            simpa using (hasDerivAt_id' t).const_mul (-2 : ℝ)
          have := harg.exp
          convert this using 1; ring
        have hc : HasDerivAt (fun s : ℝ => 4 * s) 4 t := by
          simpa using (hasDerivAt_id' t).const_mul (4 : ℝ)
        convert (ha.sub hb).sub hc using 1; ring
      obtain ⟨c, hc, hmv⟩ := exists_hasDerivAt_eq_slope g
        (fun t => 3 / 2 * Real.exp (2 * t) + 2 * Real.exp (-2 * t) - 4) hgt hcont hdiff
      have hcp : 0 < 3 / 2 * Real.exp (2 * c) + 2 * Real.exp (-2 * c) - 4 := by
        have hexp : 1 + 2 * c ≤ Real.exp (2 * c) := by
          have := Real.add_one_le_exp (2 * c); linarith
        have hem : 0 < Real.exp (-2 * c) := Real.exp_pos (-2 * c)
        have hc1 : 1 < c := hc.1
        linarith
      rw [eq_div_iff (by linarith)] at hmv
      nlinarith
  dsimp only [g] at hg_ge
  linarith

/-- Exponential tail upper bound: `weakLossIntegrand L ≤ 64 * exp(-2L)` for all `L ≥ 1`. -/
lemma weakLossIntegrand_exp_tail {L : ℝ} (hL : 1 ≤ L) :
    weakLossIntegrand L ≤ 64 * Real.exp (-2 * L) := by
  unfold weakLossIntegrand
  have hLpos : 0 < L := by linarith
  have hden : 0 < Real.sinh L * Real.cosh L - L := sc_sub_L_pos hLpos
  rw [div_le_iff₀ hden]
  have ht1 : Real.tanh L < 1 := tanh_lt_one L
  have ht0 : 0 < Real.tanh L := tanh_pos_of_pos hLpos
  have hcube : Real.tanh L ^ 3 < 1 := by nlinarith [sq_nonneg (Real.tanh L)]
  have hlb := sc_sub_L_exp_lower hL
  have hmul : Real.exp (-2 * L) * Real.exp (2 * L) = 1 := by rw [← Real.exp_add]; simp
  have hpos : 0 < Real.exp (-2 * L) := Real.exp_pos (-2 * L)
  nlinarith

/-- **Integrability of `weakLossIntegrand` on `(0, ∞)`** (ensuring `C_lim` is a well-defined
finite Lebesgue integral). -/
theorem C_lim_integrable : IntegrableOn weakLossIntegrand (Set.Ioi (0 : ℝ)) volume := by
  have hctanh : Continuous Real.tanh := by
    rw [show Real.tanh = fun s => Real.sinh s / Real.cosh s by ext s; exact Real.tanh_eq_sinh_div_cosh s]
    exact Real.continuous_sinh.div Real.continuous_cosh (fun x => ne_of_gt (Real.cosh_pos x))
  have hsplit : Set.Ioi (0 : ℝ) = Set.Ioc (0 : ℝ) 1 ∪ Set.Ioi (1 : ℝ) := by
    ext x; simp only [Set.mem_Ioi, Set.mem_union, Set.mem_Ioc]
    constructor
    · intro hx; rcases le_or_gt x 1 with h | h; exact Or.inl ⟨hx, h⟩; exact Or.inr h
    · rintro (⟨hx, _⟩ | hx); exact hx; linarith
  rw [hsplit]
  apply IntegrableOn.union
  · -- On `(0, 1]`, bounded by `6` and continuous on `(0, 1]`
    have hcont : ContinuousOn weakLossIntegrand (Set.Ioc (0 : ℝ) 1) := by
      unfold weakLossIntegrand
      refine ContinuousOn.div ?_ ?_ ?_
      · exact (continuous_const.mul (hctanh.pow 3)).continuousOn
      · exact ((Real.continuous_sinh.mul Real.continuous_cosh).sub continuous_id).continuousOn
      · intro x hx; exact ne_of_gt (sc_sub_L_pos hx.1)
    have hmeas : AEStronglyMeasurable weakLossIntegrand (volume.restrict (Set.Ioc (0 : ℝ) 1)) :=
      hcont.aestronglyMeasurable measurableSet_Ioc
    have hdom : IntegrableOn (fun _ : ℝ => (6 : ℝ)) (Set.Ioc (0 : ℝ) 1) volume :=
      integrableOn_const (by simp)
    refine hdom.mono' hmeas ?_
    filter_upwards [ae_restrict_mem measurableSet_Ioc] with x hx
    rw [Real.norm_of_nonneg (le_of_lt (weakLossIntegrand_pos hx.1))]
    exact le_of_lt (weakLossIntegrand_lt_six hx.1)
  · -- On `(1, ∞)`, dominated by `64 * exp(-2L)`
    have hcont : ContinuousOn weakLossIntegrand (Set.Ioi (1 : ℝ)) := by
      unfold weakLossIntegrand
      refine ContinuousOn.div ?_ ?_ ?_
      · exact (continuous_const.mul (hctanh.pow 3)).continuousOn
      · exact ((Real.continuous_sinh.mul Real.continuous_cosh).sub continuous_id).continuousOn
      · intro x hx; exact ne_of_gt (sc_sub_L_pos (by linarith [hx.out]))
    have hmeas : AEStronglyMeasurable weakLossIntegrand (volume.restrict (Set.Ioi (1 : ℝ))) :=
      hcont.aestronglyMeasurable measurableSet_Ioi
    have hexp_int : IntegrableOn (fun L : ℝ => Real.exp (-(2 : ℝ) * L)) (Set.Ioi (1 : ℝ)) volume :=
      integrableOn_exp_mul_Ioi (by norm_num : -(2 : ℝ) < 0) 1
    have hdom : IntegrableOn (fun L : ℝ => 64 * Real.exp (-2 * L)) (Set.Ioi (1 : ℝ)) volume :=
      hexp_int.const_mul (64 : ℝ)
    refine hdom.mono' hmeas ?_
    filter_upwards [ae_restrict_mem measurableSet_Ioi] with x hx
    have hx1 : (1 : ℝ) ≤ x := le_of_lt hx
    rw [Real.norm_of_nonneg (le_of_lt (weakLossIntegrand_pos (by linarith)))]
    exact weakLossIntegrand_exp_tail hx1

/-- Exact value of the comparison integral `∫_0^∞ 4 / cosh² L dL = 4`. -/
lemma integral_four_sech_sq_Ioi :
    ∫ L in Set.Ioi (0 : ℝ), (4 / Real.cosh L ^ 2) = 4 := by
  have hderiv : ∀ x ∈ Set.Ici (0 : ℝ),
      HasDerivAt (fun s => 4 * Real.tanh s) (4 / Real.cosh x ^ 2) x := by
    intro x _
    have ht : HasDerivAt Real.tanh (1 / Real.cosh x ^ 2) x := by
      rw [show Real.tanh = fun s => Real.sinh s / Real.cosh s by ext s; exact Real.tanh_eq_sinh_div_cosh s]
      have hdiv := (Real.hasDerivAt_sinh x).div (Real.hasDerivAt_cosh x) (ne_of_gt (Real.cosh_pos x))
      convert hdiv using 1
      have hcs : Real.cosh x ^ 2 - Real.sinh x ^ 2 = 1 := Real.cosh_sq_sub_sinh_sq x
      field_simp [ne_of_gt (Real.cosh_pos x)]
      nlinarith
    have := ht.const_mul (4 : ℝ)
    convert this using 1; ring
  have hlim : Tendsto (fun s : ℝ => 4 * Real.tanh s) atTop (nhds 4) := by
    have htanh_lim : Tendsto Real.tanh atTop (nhds 1) := by
      have hrew : Real.tanh = fun s => (1 - Real.exp (-2 * s)) / (1 + Real.exp (-2 * s)) := by
        ext s
        rw [Real.tanh_eq_sinh_div_cosh, Real.sinh_eq, Real.cosh_eq]
        have h1 : Real.exp s * Real.exp (-s) = 1 := by rw [← Real.exp_add]; simp
        have h2 : Real.exp (-s) * Real.exp (-s) = Real.exp (-2 * s) := by
          rw [← Real.exp_add]; congr 1; ring
        have h3 : Real.exp s * Real.exp (-2 * s) = Real.exp (-s) := by
          rw [← Real.exp_add]; congr 1; ring
        have hden1 : (Real.exp s + Real.exp (-s)) / 2 ≠ 0 := by linarith [Real.exp_pos s, Real.exp_pos (-s)]
        have hden2 : 1 + Real.exp (-2 * s) ≠ 0 := by linarith [Real.exp_pos (-2 * s)]
        rw [div_eq_div_iff hden1 hden2]
        have hdiff : (Real.exp s - Real.exp (-s)) / 2 * (1 + Real.exp (-2 * s)) -
            (1 - Real.exp (-2 * s)) * ((Real.exp s + Real.exp (-s)) / 2) =
            Real.exp s * Real.exp (-2 * s) - Real.exp (-s) := by ring
        rw [h3] at hdiff
        linarith
      rw [hrew]
      have hneg : Tendsto (fun s : ℝ => Real.exp (-2 * s)) atTop (nhds 0) := by
        have hlin : Tendsto (fun s : ℝ => -2 * s) atTop atBot :=
          Tendsto.const_mul_atTop_of_neg (by norm_num : (-2 : ℝ) < 0) tendsto_id
        exact Real.tendsto_exp_atBot.comp hlin
      have hnum : Tendsto (fun s : ℝ => 1 - Real.exp (-2 * s)) atTop (nhds (1 - 0)) :=
        tendsto_const_nhds.sub hneg
      have hden : Tendsto (fun s : ℝ => 1 + Real.exp (-2 * s)) atTop (nhds (1 + 0)) :=
        tendsto_const_nhds.add hneg
      have hdiv := hnum.div hden (by norm_num)
      convert hdiv using 1
      norm_num
    simpa using htanh_lim.const_mul (4 : ℝ)
  have hnn : ∀ x ∈ Set.Ioi (0 : ℝ), 0 ≤ 4 / Real.cosh x ^ 2 := fun x _ => by positivity
  have hint : IntegrableOn (fun L : ℝ => 4 / Real.cosh L ^ 2) (Set.Ioi (0 : ℝ)) volume :=
    integrableOn_Ioi_deriv_of_nonneg' hderiv hnn hlim
  have heval := integral_Ioi_of_hasDerivAt_of_tendsto' hderiv hint hlim
  simpa using heval

/-- **Strict Lower Bound `4 < C_lim`:**
Proves inside Lean 4 that the exact weak-loss constant `C_lim` is strictly greater than `4`
(the limiting slope of the best linear storage certificate `k_inf(r) ~ 4(1 - r)`). -/
theorem four_lt_C_lim : 4 < C_lim := by
  unfold C_lim
  have h4 := integral_four_sech_sq_Ioi
  have hsech_cont : Continuous (fun L : ℝ => 4 / Real.cosh L ^ 2) :=
    continuous_const.div (Real.continuous_cosh.pow 2) (fun x => ne_of_gt (sq_pos_of_pos (Real.cosh_pos x)))
  have hsech_int : IntegrableOn (fun L : ℝ => 4 / Real.cosh L ^ 2) (Set.Ioi (0 : ℝ)) volume := by
    refine C_lim_integrable.mono' hsech_cont.aestronglyMeasurable ?_
    filter_upwards [ae_restrict_mem measurableSet_Ioi] with x hx
    rw [Real.norm_of_nonneg (by positivity)]
    exact le_of_lt (four_sech_sq_lt_weakLossIntegrand hx)
  have hdiff_int : IntegrableOn (fun L : ℝ => weakLossIntegrand L - 4 / Real.cosh L ^ 2)
      (Set.Ioi (0 : ℝ)) volume := C_lim_integrable.sub hsech_int
  have hsub_eq : (∫ L in Set.Ioi (0 : ℝ), weakLossIntegrand L) -
      (∫ L in Set.Ioi (0 : ℝ), 4 / Real.cosh L ^ 2) =
      ∫ L in Set.Ioi (0 : ℝ), (weakLossIntegrand L - 4 / Real.cosh L ^ 2) :=
    (integral_sub C_lim_integrable hsech_int).symm
  have hnn_ae : 0 ≤ᵐ[volume.restrict (Set.Ioi (0 : ℝ))]
      (fun L : ℝ => weakLossIntegrand L - 4 / Real.cosh L ^ 2) := by
    filter_upwards [ae_restrict_mem measurableSet_Ioi] with x hx
    change (0 : ℝ) ≤ weakLossIntegrand x - 4 / Real.cosh x ^ 2
    linarith [four_sech_sq_lt_weakLossIntegrand hx]
  have hpos_int : 0 < ∫ L in Set.Ioi (0 : ℝ), (weakLossIntegrand L - 4 / Real.cosh L ^ 2) := by
    rw [integral_pos_iff_support_of_nonneg_ae hnn_ae hdiff_int]
    have hsup : Set.Ioi (0 : ℝ) ⊆ Function.support (fun L : ℝ => weakLossIntegrand L - 4 / Real.cosh L ^ 2) := by
      intro x hx
      simp only [Function.mem_support, ne_eq]
      exact ne_of_gt (sub_pos.mpr (four_sech_sq_lt_weakLossIntegrand hx))
    have hmeas_pos : 0 < volume.restrict (Set.Ioi (0 : ℝ)) (Set.Ioi (0 : ℝ)) := by
      rw [Measure.restrict_apply_self]
      simp
    exact lt_of_lt_of_le hmeas_pos (measure_mono hsup)
  linarith

/-! ### 2. Exact Weak-Loss AM-GM Lower Kernel & Vanishing-`A` Upper-Bound Riemann-Sum Step -/

/-- **Theorem 5a (Exact Weak-Loss AM-GM Step Lower Bound):**
For every `0 < r < 1`, `x ≥ 0`, `y ≥ 0`, `L > 0` with speed gain `z = r * y > x`:
`C_swing x y L ≥ (4 * (1 - r) / r²) * x * (r * y - x) * B_coeff L`.
This is the exact stepwise inequality driving the `r ↑ 1` lower bound `liminf E*(r)/(1-r) ≥ C_lim`. -/
theorem weak_loss_step_lower {r x y L : ℝ} (hr0 : 0 < r) (hL : 0 < L) :
    (4 * (1 - r) / r ^ 2) * x * (r * y - x) * B_coeff L ≤ C_swing x y L := by
  rw [C_swing_eq_AB hL]
  have hA : 0 ≤ A_coeff L * (x + y - 2 * Real.tanh L) ^ 2 :=
    mul_nonneg (le_of_lt (A_coeff_pos hL)) (sq_nonneg _)
  have hB : 0 < B_coeff L := B_coeff_pos hL
  -- AM-GM on `r * (y - x) = (r * y - x) + (1 - r) * x`:
  have hsplit : r * (y - x) = (r * y - x) + (1 - r) * x := by ring
  have hamgm : 4 * (1 - r) * x * (r * y - x) ≤ (r * (y - x)) ^ 2 := by
    rw [hsplit]
    nlinarith [sq_nonneg ((r * y - x) - (1 - r) * x)]
  have hdiv : 4 * (1 - r) / r ^ 2 * x * (r * y - x) ≤ (x - y) ^ 2 := by
    have hr2 : 0 < r ^ 2 := sq_pos_of_pos hr0
    have hrew : (4 * (1 - r) / r ^ 2) * x * (r * y - x) =
        (4 * (1 - r) * x * (r * y - x)) / r ^ 2 := by ring
    rw [hrew, div_le_iff₀ hr2]
    have hsq : (x - y) ^ 2 * r ^ 2 = (r * (y - x)) ^ 2 := by ring
    linarith
  have hmul : (4 * (1 - r) / r ^ 2) * x * (r * y - x) * B_coeff L ≤ B_coeff L * (x - y) ^ 2 := by
    nlinarith
  linarith

/-- **Stepwise Localization Lemma (`O(√E)` Concentration Near `tanh L = x`):**
Any swing with cost `C_swing x y L ≤ E` automatically satisfies both:
`(y - x)² ≤ E` (since `B(L) ≥ 1`) and `A(L) * (x + y - 2 tanh L)² ≤ E`.
Along any `O(δ)`-energy chain, this forces `|y - x| = O(√δ)` and `|tanh L - x| = O(√δ)`. -/
theorem weak_loss_step_localization {x y L E : ℝ} (hL : 0 < L)
    (hE : C_swing x y L ≤ E) :
    (y - x) ^ 2 ≤ E ∧ A_coeff L * (x + y - 2 * Real.tanh L) ^ 2 ≤ E := by
  rw [C_swing_eq_AB hL] at hE
  have hA : 0 ≤ A_coeff L * (x + y - 2 * Real.tanh L) ^ 2 :=
    mul_nonneg (le_of_lt (A_coeff_pos hL)) (sq_nonneg _)
  have hB1 : 1 ≤ B_coeff L := B_coeff_ge_one hL
  have hB_nn : 0 ≤ B_coeff L * (x - y) ^ 2 := mul_nonneg (le_of_lt (B_coeff_pos hL)) (sq_nonneg _)
  constructor
  · have : (y - x) ^ 2 ≤ B_coeff L * (x - y) ^ 2 := by
      have heq : (y - x) ^ 2 = (x - y) ^ 2 := by ring
      rw [heq]; nlinarith [sq_nonneg (x - y)]
    linarith
  · linarith

/-- **Theorem 5b (Exact Vanishing-`A` Upper-Bound Riemann-Sum Step):**
For every `0 < r < 1` and every launch speed `0 < x < r`, setting `z = (2 - r) * x = (1 + δ) x`,
`y = z / r`, and `L = artanh(x / r) > 0` eliminates the even-mode `A_coeff` penalty **identically**
and produces the exact Riemann-sum cost:
`C_swing x y L = ((1 - r) / r) * (4 * tanh L * B_coeff L) * (z - x)`. -/
theorem weak_loss_step_upper {r x : ℝ} (hr0 : 0 < r) (hr1 : r < 1)
    (hx0 : 0 < x) (hxr : x < r) :
    let z := (2 - r) * x
    let y := z / r
    let L := Real.log ((1 + x / r) / (1 - x / r)) / 2
    0 < L ∧ Real.tanh L = x / r ∧ x < z ∧
    C_swing x y L = ((1 - r) / r) * (4 * Real.tanh L * B_coeff L) * (z - x) := by
  dsimp only
  set z := (2 - r) * x
  set y := z / r
  set L := Real.log ((1 + x / r) / (1 - x / r)) / 2
  have hxr0 : 0 < x / r := div_pos hx0 hr0
  have hxr1 : x / r < 1 := (div_lt_one hr0).mpr hxr
  obtain ⟨hL, htanh⟩ := tanh_half_log hxr0 hxr1
  refine ⟨hL, htanh, ?_, ?_⟩
  · dsimp only [z]; nlinarith
  · rw [C_swing_eq_AB hL, htanh]
    have hAzero : x + y - 2 * (x / r) = 0 := by
      dsimp only [y, z]; field_simp [ne_of_gt hr0]; ring
    rw [hAzero, zero_pow (by norm_num : 2 ≠ 0), mul_zero, zero_add]
    have hcoeff : (x - y) ^ 2 = ((1 - r) / r) * (4 * (x / r)) * (z - x) := by
      dsimp only [y, z]; field_simp [ne_of_gt hr0]; ring
    rw [hcoeff]
    ring

/-! ### 3. Exact Dimensional Quartic Slenderness Scaling Law -/

/-- Dimensionless-to-Arias-intensity conversion factor `I_A = (π g α² / (2 p)) * E`. -/
def ariasOfDimless (g p α E : ℝ) : ℝ := (Real.pi * g * α ^ 2 / (2 * p)) * E

/-- **Theorem 5c (Exact Dimensional Quartic Slenderness Scaling Identity):**
Under the linearized slender Housner rocking model with rectangular-block restitution
`1 - r = (3/2) sin² α`, substituting `E = (1 - r) * C_lim` into `I_A = (π g α² / (2 p)) * E`
yields exact quartic slenderness scaling:
`ariasOfDimless g p α ((3/2) * sin² α * C_lim) = (3 π C_lim / 4) * (g α⁴ / p) * (sin α / α)²`. -/
theorem quartic_slenderness_scaling {g p α : ℝ} (hp : p ≠ 0) (hα : α ≠ 0) :
    ariasOfDimless g p α ((3 / 2) * Real.sin α ^ 2 * C_lim) =
      (3 * Real.pi * C_lim / 4) * (g * α ^ 4 / p) * (Real.sin α / α) ^ 2 := by
  unfold ariasOfDimless
  field_simp [hp, hα]
  ring

end
end RockingOverturning
