import Mathlib.Analysis.SpecialFunctions.Integrals.Basic
import Mathlib.Analysis.SpecialFunctions.Trigonometric.Deriv
import Mathlib.Analysis.Calculus.MeanValue
import Mathlib.Analysis.SpecificLimits.Normed
import Mathlib.MeasureTheory.Integral.IntervalIntegral.FundThmCalculus
import Mathlib.MeasureTheory.Integral.IntervalIntegral.IntegrationByParts
import Mathlib.Tactic.Linarith
import Mathlib.Tactic.Ring
import Mathlib.Tactic.FieldSimp
import Mathlib.Tactic.Positivity

/-!
# Equal-Period Difference ODE, Associative Play Operator, and Universal Duhamel Separation Bound

Formalizes the analytic foundations of nonlinear seismic pounding between equal-period,
equal-damping adjacent structures:

1. Exact cancellation of ground acceleration `a_g(t)` in the relative-displacement ODE
   `z'' + 2 ζ ω₀ z' + ω₀² z = ω₀² (q₂ - q₁)` (`equal_period_difference_ode_exact`),
2. Exact bilinear inelastic deficit identity `x - f / ω₀² = (1 - α) p`
   (`bilinear_inelastic_deficit_eq`),
3. Associative 1D play-operator maximum principle `|p(t)| ≤ max(0, D - u_y)` via last-crossing
   and Mean Value Theorem (`play_operator_maximum_principle`, `play_operator_elastic_zero`),
4. Exact closed-form antiderivative, half-cycle `L¹` integrals, geometric series `L¹` norm
   `(1 + γ) / (1 - γ)`, and `coth` identity for the damped impulse response `h(τ)`
   (`damped_impulse_antideriv_hasDerivAt`, `damped_impulse_half_cycle_integral`,
   `damped_impulse_L1_norm_exact`),
5. Exact Duhamel integral ODE verification (`duhamel_difference_ode_solution`) and sharp
   `L∞` / half-cycle step-overshoot bounds (`duhamel_Linf_bound`),
6. Universal equal-period separation envelope and explicit hardening/ductility SRSS safe zone
   (`equal_period_universal_separation_bound`, `equal_period_srss_safe_zone`).
-/

namespace NonlinearPounding

noncomputable section

open Real MeasureTheory Filter Topology intervalIntegral

/-! ### Core Definitions -/

/-- Damped circular frequency `ω_d = ω₀ √(1 - ζ²)`. -/
def dampedFreq (ω0 ζ : ℝ) : ℝ :=
  ω0 * Real.sqrt (1 - ζ ^ 2)

/-- Half-cycle viscous decay factor `γ(ζ) = exp(-π ζ / √(1 - ζ²))`. -/
def decayRatio (ζ : ℝ) : ℝ :=
  Real.exp (-Real.pi * ζ / Real.sqrt (1 - ζ ^ 2))

/-- Normalized damped oscillator impulse response `h(τ) = (ω₀² / ω_d) e^{-ζ ω₀ τ} sin(ω_d τ)`. -/
def impulseResp (ω0 ζ τ : ℝ) : ℝ :=
  (ω0 ^ 2 / dampedFreq ω0 ζ) * Real.exp (-ζ * ω0 * τ) * Real.sin (dampedFreq ω0 ζ * τ)

/-- Exact antiderivative of `impulseResp`:
`F(τ) = -e^{-ζ ω₀ τ} (cos(ω_d τ) + (ζ / √(1 - ζ²)) sin(ω_d τ))`. -/
def impulseAntideriv (ω0 ζ τ : ℝ) : ℝ :=
  -Real.exp (-ζ * ω0 * τ) *
    (Real.cos (dampedFreq ω0 ζ * τ) +
      (ζ / Real.sqrt (1 - ζ ^ 2)) * Real.sin (dampedFreq ω0 ζ * τ))

/-- Duhamel convolution response `z(t) = ∫₀ᵗ h(t - s) Δq(s) ds`. -/
def duhamelResp (ω0 ζ : ℝ) (Δq : ℝ → ℝ) (t : ℝ) : ℝ :=
  ∫ s in (0 : ℝ)..t, impulseResp ω0 ζ (t - s) * Δq s

/-! ### Basic Positivity and Parameter Lemmas -/

lemma one_sub_sq_pos {ζ : ℝ} (hζ0 : 0 < ζ) (hζ1 : ζ < 1) : 0 < 1 - ζ ^ 2 := by
  nlinarith

lemma sqrt_one_sub_sq_pos {ζ : ℝ} (hζ0 : 0 < ζ) (hζ1 : ζ < 1) : 0 < Real.sqrt (1 - ζ ^ 2) :=
  Real.sqrt_pos.mpr (one_sub_sq_pos hζ0 hζ1)

lemma dampedFreq_pos {ω0 ζ : ℝ} (hω : 0 < ω0) (hζ0 : 0 < ζ) (hζ1 : ζ < 1) :
    0 < dampedFreq ω0 ζ :=
  mul_pos hω (sqrt_one_sub_sq_pos hζ0 hζ1)

lemma decayRatio_pos (ζ : ℝ) : 0 < decayRatio ζ :=
  Real.exp_pos _

lemma decayRatio_lt_one {ζ : ℝ} (hζ0 : 0 < ζ) (hζ1 : ζ < 1) : decayRatio ζ < 1 := by
  unfold decayRatio
  rw [Real.exp_lt_one_iff]
  have hs : 0 < Real.sqrt (1 - ζ ^ 2) := sqrt_one_sub_sq_pos hζ0 hζ1
  have hnum : -Real.pi * ζ < 0 := by nlinarith [Real.pi_pos]
  exact div_neg_of_neg_of_pos hnum hs

lemma continuous_impulseResp (ω0 ζ : ℝ) : Continuous (impulseResp ω0 ζ) := by
  unfold impulseResp
  fun_prop

/-! ### 1. Exact Equal-Period Difference ODE and Bilinear Deficit -/

/-- Exact cancellation of ground acceleration `a_g(t)` in the relative displacement
`z(t) = x₂(t) - x₁(t)` of two equal-period, equal-damping nonlinear oscillators. -/
theorem equal_period_difference_ode_exact
    {ω0 ζ : ℝ} {x1 x1' x1'' x2 x2' x2'' q1 q2 ag : ℝ → ℝ} {t : ℝ}
    (hx1 : HasDerivAt x1 (x1' t) t) (hx1' : HasDerivAt x1' (x1'' t) t)
    (hx2 : HasDerivAt x2 (x2' t) t) (hx2' : HasDerivAt x2' (x2'' t) t)
    (hode1 : x1'' t + 2 * ζ * ω0 * x1' t + ω0 ^ 2 * (x1 t - q1 t) = -ag t)
    (hode2 : x2'' t + 2 * ζ * ω0 * x2' t + ω0 ^ 2 * (x2 t - q2 t) = -ag t) :
    HasDerivAt (fun s => x2 s - x1 s) (x2' t - x1' t) t ∧
    HasDerivAt (fun s => x2' s - x1' s) (x2'' t - x1'' t) t ∧
    (x2'' t - x1'' t) + 2 * ζ * ω0 * (x2' t - x1' t) + ω0 ^ 2 * (x2 t - x1 t) =
      ω0 ^ 2 * (q2 t - q1 t) := by
  refine ⟨hx2.sub hx1, hx2'.sub hx1', ?_⟩
  linarith

/-- For a bilinear restoring force `f = ω₀² (α x + (1 - α)(x - p))`, the normalized inelastic
force deficit `x - f / ω₀²` equals `(1 - α) p` identically. -/
theorem bilinear_inelastic_deficit_eq {ω0 α x p f : ℝ} (hω : ω0 ≠ 0)
    (hf : f = ω0 ^ 2 * (α * x + (1 - α) * (x - p))) :
    x - f / ω0 ^ 2 = (1 - α) * p := by
  rw [hf]
  have hω2 : ω0 ^ 2 ≠ 0 := pow_ne_zero 2 hω
  field_simp [hω2]
  ring

/-! ### 2. Associative 1D Play-Operator Maximum Principle -/

private lemma play_operator_upper_bound
    {x p p' : ℝ → ℝ} {T uy D : ℝ}
    (hp_cont : ContinuousOn p (Set.Icc 0 T))
    (hp0 : p 0 = 0)
    (hp_deriv : ∀ t ∈ Set.Ioo 0 T, HasDerivAt p (p' t) t)
    (h_norm_pos : ∀ t ∈ Set.Ioo 0 T, p' t > 0 → x t - p t = uy)
    (hx_upper : ∀ t ∈ Set.Icc 0 T, x t ≤ D) :
    ∀ t ∈ Set.Icc 0 T, p t ≤ max 0 (D - uy) := by
  intro t ht
  set M : ℝ := max 0 (D - uy)
  by_contra hgt
  push Not at hgt
  have hM0 : 0 ≤ M := le_max_left 0 (D - uy)
  have hMD : D - uy ≤ M := le_max_right 0 (D - uy)
  set S : Set ℝ := Set.Icc 0 t ∩ p ⁻¹' Set.Iic M
  have h0S : (0 : ℝ) ∈ S := ⟨⟨le_rfl, ht.1⟩, by simpa [hp0] using hM0⟩
  have hS_ne : S.Nonempty := ⟨0, h0S⟩
  have hS_bdd : BddAbove S := ⟨t, fun u hu => hu.1.2⟩
  have hS_closed : IsClosed S :=
    (hp_cont.mono (Set.Icc_subset_Icc_right ht.2)).preimage_isClosed_of_isClosed
      isClosed_Icc isClosed_Iic
  set s : ℝ := sSup S
  have hs_mem : s ∈ S := hS_closed.csSup_mem hS_ne hS_bdd
  have hps : p s ≤ M := hs_mem.2
  have hs_le_t : s ≤ t := hs_mem.1.2
  have hs_lt_t : s < t := lt_of_le_of_ne hs_le_t (fun heq => not_le.mpr hgt (heq ▸ hps))
  have hp_cont_st : ContinuousOn p (Set.Icc s t) :=
    hp_cont.mono (Set.Icc_subset_Icc hs_mem.1.1 ht.2)
  have hp_deriv_st : ∀ c ∈ Set.Ioo s t, HasDerivAt p (p' c) c := fun c hc =>
    hp_deriv c ⟨lt_of_le_of_lt hs_mem.1.1 hc.1, lt_of_lt_of_le hc.2 ht.2⟩
  obtain ⟨c, hc_mem, hc_slope⟩ := exists_hasDerivAt_eq_slope p p' hs_lt_t hp_cont_st hp_deriv_st
  have hpc_gt_M : M < p c := by
    by_contra hle
    push Not at hle
    have hcS : c ∈ S := ⟨⟨le_trans hs_mem.1.1 (le_of_lt hc_mem.1), le_of_lt hc_mem.2⟩, hle⟩
    have hcs : c ≤ s := le_csSup hS_bdd hcS
    linarith [hc_mem.1]
  have hp'_pos : 0 < p' c := by
    rw [hc_slope]
    exact div_pos (by linarith [hps, hgt]) (sub_pos.mpr hs_lt_t)
  have hc_Ioo : c ∈ Set.Ioo 0 T :=
    ⟨lt_of_le_of_lt hs_mem.1.1 hc_mem.1, lt_of_lt_of_le hc_mem.2 ht.2⟩
  have h_yield_eq : x c - p c = uy := h_norm_pos c hc_Ioo hp'_pos
  have hc_Icc : c ∈ Set.Icc 0 T := ⟨le_of_lt hc_Ioo.1, le_of_lt hc_Ioo.2⟩
  have hxc_le : x c ≤ D := hx_upper c hc_Icc
  linarith

/-- Associative 1D play-operator maximum principle:
for any continuous plastic drift `p` starting at `p(0) = 0`, differentiable on `(0, T)` and
obeying 1D associative normality with yield limit `u_y ≥ 0` under a displacement `|x(t)| ≤ D`,
the plastic drift satisfies `|p(t)| ≤ max(0, D - u_y)` for all `t ∈ [0, T]`. -/
theorem play_operator_maximum_principle
    {x p p' : ℝ → ℝ} {T uy D : ℝ}
    (_hT : 0 ≤ T) (_huy : 0 ≤ uy)
    (_hx_cont : ContinuousOn x (Set.Icc 0 T))
    (hp_cont : ContinuousOn p (Set.Icc 0 T))
    (hp0 : p 0 = 0)
    (hp_deriv : ∀ t ∈ Set.Ioo 0 T, HasDerivAt p (p' t) t)
    (_h_yield : ∀ t ∈ Set.Icc 0 T, |x t - p t| ≤ uy)
    (h_norm_pos : ∀ t ∈ Set.Ioo 0 T, p' t > 0 → x t - p t = uy)
    (h_norm_neg : ∀ t ∈ Set.Ioo 0 T, p' t < 0 → x t - p t = -uy)
    (hx_bound : ∀ t ∈ Set.Icc 0 T, |x t| ≤ D) :
    ∀ t ∈ Set.Icc 0 T, |p t| ≤ max 0 (D - uy) := by
  intro t ht
  rw [abs_le]
  refine ⟨?_, play_operator_upper_bound hp_cont hp0 hp_deriv h_norm_pos
    (fun s hs => (abs_le.mp (hx_bound s hs)).2) t ht⟩
  have hneg : (-p) t ≤ max 0 (D - uy) := by
    apply play_operator_upper_bound (x := fun s => -x s) (p := fun s => -p s)
      (p' := fun s => -p' s) hp_cont.neg (by simp [hp0])
      (fun s hs => (hp_deriv s hs).neg)
    · intro s hs hneg'
      have hlt : p' s < 0 := by linarith
      have h := h_norm_neg s hs hlt
      linarith
    · intro s hs
      have h := (abs_le.mp (hx_bound s hs)).1
      linarith
    · exact ht
  simpa using neg_le.mp hneg

/-- Elastic corollary of the play-operator maximum principle: if `|x(t)| ≤ D ≤ u_y` on `[0, T]`,
then no plastic slip can develop (`p(t) = 0` identically on `[0, T]`). -/
theorem play_operator_elastic_zero
    {x p p' : ℝ → ℝ} {T uy D : ℝ}
    (hT : 0 ≤ T) (huy : 0 ≤ uy) (hD_le : D ≤ uy)
    (hx_cont : ContinuousOn x (Set.Icc 0 T))
    (hp_cont : ContinuousOn p (Set.Icc 0 T))
    (hp0 : p 0 = 0)
    (hp_deriv : ∀ t ∈ Set.Ioo 0 T, HasDerivAt p (p' t) t)
    (h_yield : ∀ t ∈ Set.Icc 0 T, |x t - p t| ≤ uy)
    (h_norm_pos : ∀ t ∈ Set.Ioo 0 T, p' t > 0 → x t - p t = uy)
    (h_norm_neg : ∀ t ∈ Set.Ioo 0 T, p' t < 0 → x t - p t = -uy)
    (hx_bound : ∀ t ∈ Set.Icc 0 T, |x t| ≤ D) :
    ∀ t ∈ Set.Icc 0 T, p t = 0 := by
  intro t ht
  have h := play_operator_maximum_principle hT huy hx_cont hp_cont hp0 hp_deriv
    h_yield h_norm_pos h_norm_neg hx_bound t ht
  have hmax : max 0 (D - uy) = 0 := max_eq_left (by linarith)
  rw [hmax] at h
  exact abs_nonpos_iff.mp h

/-! ### 3. Damped Impulse Response Antiderivative, Half-Cycle Integrals, and `L¹` Norm -/

/-- Exact antiderivative identity `(impulseAntideriv ω₀ ζ)'(τ) = impulseResp ω₀ ζ τ`. -/
theorem damped_impulse_antideriv_hasDerivAt {ω0 ζ : ℝ}
    (hω : 0 < ω0) (hζ0 : 0 < ζ) (hζ1 : ζ < 1) (τ : ℝ) :
    HasDerivAt (impulseAntideriv ω0 ζ) (impulseResp ω0 ζ τ) τ := by
  set s : ℝ := Real.sqrt (1 - ζ ^ 2)
  have hs_pos : 0 < s := sqrt_one_sub_sq_pos hζ0 hζ1
  have hs_ne : s ≠ 0 := ne_of_gt hs_pos
  have hs_sq : s ^ 2 = 1 - ζ ^ 2 := Real.sq_sqrt (le_of_lt (one_sub_sq_pos hζ0 hζ1))
  have hω_ne : ω0 ≠ 0 := ne_of_gt hω
  have h1 : HasDerivAt (fun u => -Real.exp (-ζ * ω0 * u))
      (-((-ζ * ω0) * Real.exp (-ζ * ω0 * τ))) τ := by
    have hlin : HasDerivAt (fun u => -ζ * ω0 * u) (-ζ * ω0) τ := by
      simpa using (hasDerivAt_id τ).const_mul (-ζ * ω0)
    have hexp : HasDerivAt (fun u => Real.exp (-ζ * ω0 * u))
        (Real.exp (-ζ * ω0 * τ) * (-ζ * ω0)) τ := hlin.exp
    convert hexp.neg using 1
    ring
  have hlin_d : HasDerivAt (fun u => dampedFreq ω0 ζ * u) (dampedFreq ω0 ζ) τ := by
    simpa using (hasDerivAt_id τ).const_mul (dampedFreq ω0 ζ)
  have h2 : HasDerivAt
      (fun u => Real.cos (dampedFreq ω0 ζ * u) + (ζ / s) * Real.sin (dampedFreq ω0 ζ * u))
      (-Real.sin (dampedFreq ω0 ζ * τ) * dampedFreq ω0 ζ +
        (ζ / s) * (Real.cos (dampedFreq ω0 ζ * τ) * dampedFreq ω0 ζ)) τ :=
    (hlin_d.cos).add ((hlin_d.sin).const_mul (ζ / s))
  have hprod := h1.mul h2
  have hfun : impulseAntideriv ω0 ζ =
      (fun u => -Real.exp (-ζ * ω0 * u)) *
        (fun u => Real.cos (dampedFreq ω0 ζ * u) + (ζ / s) * Real.sin (dampedFreq ω0 ζ * u)) := by
    rfl
  rw [hfun]
  convert hprod using 1
  unfold impulseResp dampedFreq
  change (ω0 ^ 2 / (ω0 * s)) * Real.exp (-ζ * ω0 * τ) * Real.sin (ω0 * s * τ) =
    -(-ζ * ω0 * Real.exp (-ζ * ω0 * τ)) * (Real.cos (ω0 * s * τ) + ζ / s * Real.sin (ω0 * s * τ)) +
      -Real.exp (-ζ * ω0 * τ) *
        (-Real.sin (ω0 * s * τ) * (ω0 * s) + ζ / s * (Real.cos (ω0 * s * τ) * (ω0 * s)))
  field_simp [hs_ne, hω_ne]
  calc Real.sin (ω0 * s * τ)
      = Real.sin (ω0 * s * τ) * (ζ ^ 2 + (1 - ζ ^ 2)) := by ring
    _ = Real.sin (ω0 * s * τ) * (ζ ^ 2 + s ^ 2) := by rw [hs_sq]
    _ = _ := by ring

private lemma impulseAntideriv_half_cycle_val {ω0 ζ : ℝ}
    (hω : 0 < ω0) (hζ0 : 0 < ζ) (hζ1 : ζ < 1) (k : ℕ) :
    impulseAntideriv ω0 ζ ((k : ℝ) * Real.pi / dampedFreq ω0 ζ) =
      (-1 : ℝ) ^ (k + 1) * decayRatio ζ ^ k := by
  have hωd_ne : dampedFreq ω0 ζ ≠ 0 := ne_of_gt (dampedFreq_pos hω hζ0 hζ1)
  have hω_ne : ω0 ≠ 0 := ne_of_gt hω
  have hs_ne : Real.sqrt (1 - ζ ^ 2) ≠ 0 := ne_of_gt (sqrt_one_sub_sq_pos hζ0 hζ1)
  have harg : dampedFreq ω0 ζ * ((k : ℝ) * Real.pi / dampedFreq ω0 ζ) = (k : ℝ) * Real.pi := by
    field_simp [hωd_ne]
  have hexp_arg : -ζ * ω0 * ((k : ℝ) * Real.pi / dampedFreq ω0 ζ) =
      (k : ℝ) * (-Real.pi * ζ / Real.sqrt (1 - ζ ^ 2)) := by
    unfold dampedFreq
    field_simp [hω_ne, hs_ne]
  unfold impulseAntideriv decayRatio
  rw [harg, hexp_arg, Real.sin_nat_mul_pi, Real.cos_nat_mul_pi, ← Real.exp_nat_mul]
  ring

private lemma abs_impulseResp_on_half_cycle {ω0 ζ τ : ℝ}
    (hω : 0 < ω0) (hζ0 : 0 < ζ) (hζ1 : ζ < 1) (k : ℕ)
    (hτ1 : (k : ℝ) * Real.pi / dampedFreq ω0 ζ ≤ τ)
    (hτ2 : τ ≤ ((k + 1 : ℕ) : ℝ) * Real.pi / dampedFreq ω0 ζ) :
    |impulseResp ω0 ζ τ| = (-1 : ℝ) ^ k * impulseResp ω0 ζ τ := by
  have hωd_pos : 0 < dampedFreq ω0 ζ := dampedFreq_pos hω hζ0 hζ1
  have hcoeff_pos : 0 < (ω0 ^ 2 / dampedFreq ω0 ζ) * Real.exp (-ζ * ω0 * τ) := by
    positivity
  have hθ1 : (k : ℝ) * Real.pi ≤ dampedFreq ω0 ζ * τ := by
    have h := mul_le_mul_of_nonneg_left hτ1 (le_of_lt hωd_pos)
    rwa [mul_div_cancel₀ _ (ne_of_gt hωd_pos)] at h
  have hθ2 : dampedFreq ω0 ζ * τ ≤ ((k + 1 : ℕ) : ℝ) * Real.pi := by
    have h := mul_le_mul_of_nonneg_left hτ2 (le_of_lt hωd_pos)
    rwa [mul_div_cancel₀ _ (ne_of_gt hωd_pos)] at h
  have hsin_shift : Real.sin (dampedFreq ω0 ζ * τ - (k : ℝ) * Real.pi) =
      (-1 : ℝ) ^ k * Real.sin (dampedFreq ω0 ζ * τ) := by
    have h := Real.sin_add_nat_mul_pi (dampedFreq ω0 ζ * τ - (k : ℝ) * Real.pi) k
    have heq : dampedFreq ω0 ζ * τ - (k : ℝ) * Real.pi + (k : ℝ) * Real.pi =
        dampedFreq ω0 ζ * τ := by ring
    rw [heq] at h
    have hsign_sq : ((-1 : ℝ) ^ k) * ((-1 : ℝ) ^ k) = 1 := by
      rw [← mul_pow]; norm_num
    calc Real.sin (dampedFreq ω0 ζ * τ - (k : ℝ) * Real.pi)
        = (-1 : ℝ) ^ k * ((-1 : ℝ) ^ k * Real.sin (dampedFreq ω0 ζ * τ - (k : ℝ) * Real.pi)) := by
            rw [← mul_assoc, hsign_sq, one_mul]
      _ = (-1 : ℝ) ^ k * Real.sin (dampedFreq ω0 ζ * τ) := by rw [← h]
  have hsin_nonneg : 0 ≤ (-1 : ℝ) ^ k * Real.sin (dampedFreq ω0 ζ * τ) := by
    rw [← hsin_shift]
    apply Real.sin_nonneg_of_nonneg_of_le_pi
    · linarith
    · push_cast at hθ2; linarith
  have hprod_nonneg : 0 ≤ (-1 : ℝ) ^ k * impulseResp ω0 ζ τ := by
    unfold impulseResp
    have heq : (-1 : ℝ) ^ k * ((ω0 ^ 2 / dampedFreq ω0 ζ) * Real.exp (-ζ * ω0 * τ) *
        Real.sin (dampedFreq ω0 ζ * τ)) =
        ((ω0 ^ 2 / dampedFreq ω0 ζ) * Real.exp (-ζ * ω0 * τ)) *
          ((-1 : ℝ) ^ k * Real.sin (dampedFreq ω0 ζ * τ)) := by ring
    rw [heq]
    exact mul_nonneg (le_of_lt hcoeff_pos) hsin_nonneg
  have habs_sign : |(-1 : ℝ) ^ k| = 1 := by simp
  calc |impulseResp ω0 ζ τ|
      = |(-1 : ℝ) ^ k| * |impulseResp ω0 ζ τ| := by rw [habs_sign, one_mul]
    _ = |(-1 : ℝ) ^ k * impulseResp ω0 ζ τ| := (abs_mul _ _).symm
    _ = (-1 : ℝ) ^ k * impulseResp ω0 ζ τ := abs_of_nonneg hprod_nonneg

/-- Exact half-cycle integrals of the damped impulse response:
(1) `∫₀^{π/ω_d} h(τ) dτ = 1 + γ`, and
(2) for every half-cycle `k ∈ ℕ`, `∫_{kπ/ω_d}^{(k+1)π/ω_d} |h(τ)| dτ = γ^k (1 + γ)`. -/
theorem damped_impulse_half_cycle_integral {ω0 ζ : ℝ}
    (hω : 0 < ω0) (hζ0 : 0 < ζ) (hζ1 : ζ < 1) :
    (∫ τ in (0 : ℝ)..(Real.pi / dampedFreq ω0 ζ), impulseResp ω0 ζ τ = 1 + decayRatio ζ) ∧
    (∀ k : ℕ, ∫ τ in ((k : ℝ) * Real.pi / dampedFreq ω0 ζ)..
        (((k + 1 : ℕ) : ℝ) * Real.pi / dampedFreq ω0 ζ),
        |impulseResp ω0 ζ τ| = decayRatio ζ ^ k * (1 + decayRatio ζ)) := by
  have hint_h : ∀ a b : ℝ, IntervalIntegrable (impulseResp ω0 ζ) volume a b :=
    fun a b => (continuous_impulseResp ω0 ζ).intervalIntegrable a b
  have hfirst : ∫ τ in (0 : ℝ)..(Real.pi / dampedFreq ω0 ζ), impulseResp ω0 ζ τ =
      1 + decayRatio ζ := by
    have hftc := intervalIntegral.integral_eq_sub_of_hasDerivAt
      (fun τ _ => damped_impulse_antideriv_hasDerivAt hω hζ0 hζ1 τ)
      (hint_h 0 (Real.pi / dampedFreq ω0 ζ))
    have h0 := impulseAntideriv_half_cycle_val hω hζ0 hζ1 0
    have h1 := impulseAntideriv_half_cycle_val hω hζ0 hζ1 1
    simp only [Nat.cast_zero, zero_mul, zero_div, zero_add, pow_one, pow_zero, mul_one,
      Nat.cast_one, one_mul] at h0 h1
    rw [hftc, h1, h0]
    ring
  refine ⟨hfirst, ?_⟩
  intro k
  set a : ℝ := (k : ℝ) * Real.pi / dampedFreq ω0 ζ
  set b : ℝ := ((k + 1 : ℕ) : ℝ) * Real.pi / dampedFreq ω0 ζ
  have hab : a ≤ b := by
    have hωd : 0 < dampedFreq ω0 ζ := dampedFreq_pos hω hζ0 hζ1
    apply div_le_div_of_nonneg_right _ (le_of_lt hωd)
    push_cast
    nlinarith [Real.pi_pos]
  have hcongr : ∫ τ in a..b, |impulseResp ω0 ζ τ| =
      ∫ τ in a..b, (-1 : ℝ) ^ k * impulseResp ω0 ζ τ := by
    apply intervalIntegral.integral_congr
    intro τ hτ
    rw [Set.uIcc_of_le hab] at hτ
    exact abs_impulseResp_on_half_cycle hω hζ0 hζ1 k hτ.1 hτ.2
  rw [hcongr, intervalIntegral.integral_const_mul]
  have hftc := intervalIntegral.integral_eq_sub_of_hasDerivAt
    (fun τ _ => damped_impulse_antideriv_hasDerivAt hω hζ0 hζ1 τ) (hint_h a b)
  rw [hftc, impulseAntideriv_half_cycle_val hω hζ0 hζ1 (k + 1),
    impulseAntideriv_half_cycle_val hω hζ0 hζ1 k]
  have hsign : ((-1 : ℝ) ^ k) ^ 2 = 1 := by
    rw [← pow_mul, mul_comm, pow_mul]; norm_num
  calc (-1 : ℝ) ^ k * ((-1) ^ (k + 1 + 1) * decayRatio ζ ^ (k + 1) -
          (-1) ^ (k + 1) * decayRatio ζ ^ k)
      = ((-1 : ℝ) ^ k) ^ 2 * (decayRatio ζ ^ (k + 1) + decayRatio ζ ^ k) := by ring
    _ = decayRatio ζ ^ k * (1 + decayRatio ζ) := by rw [hsign]; ring

/-- Exact `L¹` norm of the damped impulse response:
(1) `∑' k, γ^k (1 + γ) = (1 + γ) / (1 - γ)`,
(2) exact finite-horizon integral over `N` half-cycles
    `∫₀^{Nπ/ω_d} |h(τ)| dτ = (1 - γ^N) (1 + γ) / (1 - γ)`,
(3) uniform bound `∫₀^T |h(τ)| dτ ≤ (1 + γ) / (1 - γ)` for all `T ≥ 0`,
(4) hyperbolic cotangent identity `(1 + γ) / (1 - γ) = coth(π ζ / (2 √(1 - ζ²)))`. -/
theorem damped_impulse_L1_norm_exact {ω0 ζ : ℝ}
    (hω : 0 < ω0) (hζ0 : 0 < ζ) (hζ1 : ζ < 1) :
    (∑' k : ℕ, decayRatio ζ ^ k * (1 + decayRatio ζ)) =
      (1 + decayRatio ζ) / (1 - decayRatio ζ) ∧
    (∀ N : ℕ, ∫ τ in (0 : ℝ)..((N : ℝ) * Real.pi / dampedFreq ω0 ζ), |impulseResp ω0 ζ τ| =
      (1 - decayRatio ζ ^ N) * ((1 + decayRatio ζ) / (1 - decayRatio ζ))) ∧
    (∀ T : ℝ, 0 ≤ T → ∫ τ in (0 : ℝ)..T, |impulseResp ω0 ζ τ| ≤
      (1 + decayRatio ζ) / (1 - decayRatio ζ)) ∧
    ((1 + decayRatio ζ) / (1 - decayRatio ζ) =
      (Real.exp (Real.pi * ζ / (2 * Real.sqrt (1 - ζ ^ 2))) +
        Real.exp (-(Real.pi * ζ / (2 * Real.sqrt (1 - ζ ^ 2))))) /
      (Real.exp (Real.pi * ζ / (2 * Real.sqrt (1 - ζ ^ 2))) -
        Real.exp (-(Real.pi * ζ / (2 * Real.sqrt (1 - ζ ^ 2)))))) := by
  have hγ_pos : 0 < decayRatio ζ := decayRatio_pos ζ
  have hγ_lt : decayRatio ζ < 1 := decayRatio_lt_one hζ0 hζ1
  have h1mγ_pos : 0 < 1 - decayRatio ζ := by linarith
  have h1mγ_ne : 1 - decayRatio ζ ≠ 0 := ne_of_gt h1mγ_pos
  have htsum : (∑' k : ℕ, decayRatio ζ ^ k * (1 + decayRatio ζ)) =
      (1 + decayRatio ζ) / (1 - decayRatio ζ) := by
    rw [tsum_mul_right, tsum_geometric_of_lt_one (le_of_lt hγ_pos) hγ_lt]
    ring
  have hhalf := (damped_impulse_half_cycle_integral hω hζ0 hζ1).2
  have hcont_abs : Continuous (fun τ => |impulseResp ω0 ζ τ|) :=
    (continuous_impulseResp ω0 ζ).abs
  have hN : ∀ N : ℕ, ∫ τ in (0 : ℝ)..((N : ℝ) * Real.pi / dampedFreq ω0 ζ),
      |impulseResp ω0 ζ τ| =
      (1 - decayRatio ζ ^ N) * ((1 + decayRatio ζ) / (1 - decayRatio ζ)) := by
    intro N
    induction N with
    | zero => simp
    | succ n ih =>
      have hsplit := intervalIntegral.integral_add_adjacent_intervals
        (hcont_abs.intervalIntegrable (μ := volume) 0 ((n : ℝ) * Real.pi / dampedFreq ω0 ζ))
        (hcont_abs.intervalIntegrable (μ := volume) ((n : ℝ) * Real.pi / dampedFreq ω0 ζ)
          (((n + 1 : ℕ) : ℝ) * Real.pi / dampedFreq ω0 ζ))
      rw [← hsplit, ih, hhalf n]
      field_simp [h1mγ_ne]
      ring
  have hT_bound : ∀ T : ℝ, 0 ≤ T → ∫ τ in (0 : ℝ)..T, |impulseResp ω0 ζ τ| ≤
      (1 + decayRatio ζ) / (1 - decayRatio ζ) := by
    intro T hT
    have hstep_pos : 0 < Real.pi / dampedFreq ω0 ζ :=
      div_pos Real.pi_pos (dampedFreq_pos hω hζ0 hζ1)
    obtain ⟨N, hN_gt⟩ := exists_nat_gt (T / (Real.pi / dampedFreq ω0 ζ))
    have hT_le_N : T ≤ (N : ℝ) * Real.pi / dampedFreq ω0 ζ := by
      have h := mul_le_mul_of_nonneg_right (le_of_lt hN_gt) (le_of_lt hstep_pos)
      rw [div_mul_cancel₀ _ (ne_of_gt hstep_pos)] at h
      simpa [mul_div_assoc] using h
    have hmono : ∫ τ in (0 : ℝ)..T, |impulseResp ω0 ζ τ| ≤
        ∫ τ in (0 : ℝ)..((N : ℝ) * Real.pi / dampedFreq ω0 ζ), |impulseResp ω0 ζ τ| := by
      have hsplit := intervalIntegral.integral_add_adjacent_intervals
        (hcont_abs.intervalIntegrable (μ := volume) 0 T)
        (hcont_abs.intervalIntegrable (μ := volume) T ((N : ℝ) * Real.pi / dampedFreq ω0 ζ))
      have hrem : 0 ≤ ∫ τ in T..((N : ℝ) * Real.pi / dampedFreq ω0 ζ),
          |impulseResp ω0 ζ τ| :=
        intervalIntegral.integral_nonneg hT_le_N (fun _ _ => abs_nonneg _)
      linarith
    rw [hN N] at hmono
    have hγN_nonneg : 0 ≤ decayRatio ζ ^ N := pow_nonneg (le_of_lt hγ_pos) N
    have hratio_nonneg : 0 ≤ (1 + decayRatio ζ) / (1 - decayRatio ζ) := by positivity
    nlinarith
  have hcoth : (1 + decayRatio ζ) / (1 - decayRatio ζ) =
      (Real.exp (Real.pi * ζ / (2 * Real.sqrt (1 - ζ ^ 2))) +
        Real.exp (-(Real.pi * ζ / (2 * Real.sqrt (1 - ζ ^ 2))))) /
      (Real.exp (Real.pi * ζ / (2 * Real.sqrt (1 - ζ ^ 2))) -
        Real.exp (-(Real.pi * ζ / (2 * Real.sqrt (1 - ζ ^ 2))))) := by
    set u : ℝ := Real.pi * ζ / (2 * Real.sqrt (1 - ζ ^ 2))
    have hγ_eq : decayRatio ζ = Real.exp (-u) * Real.exp (-u) := by
      unfold decayRatio
      rw [← Real.exp_add]
      congr 1
      dsimp [u]
      ring
    have hu_pos : 0 < u := by
      have hs := sqrt_one_sub_sq_pos hζ0 hζ1
      dsimp [u]
      positivity
    have hexp_pos : 0 < Real.exp u := Real.exp_pos u
    have hexp_ne : Real.exp u ≠ 0 := ne_of_gt hexp_pos
    have hden_ne : Real.exp u - Real.exp (-u) ≠ 0 := by
      have hlt : Real.exp (-u) < Real.exp u := Real.exp_lt_exp.mpr (by linarith)
      linarith
    have hmul_inv : Real.exp u * Real.exp (-u) = 1 := by
      rw [← Real.exp_add]; simp
    have h1m_ne : 1 - Real.exp (-u) * Real.exp (-u) ≠ 0 := by
      rwa [← hγ_eq]
    rw [hγ_eq, div_eq_div_iff h1m_ne hden_ne]
    calc (1 + Real.exp (-u) * Real.exp (-u)) * (Real.exp u - Real.exp (-u))
        = Real.exp u - Real.exp (-u) +
            (Real.exp u * Real.exp (-u)) * Real.exp (-u) - Real.exp (-u) ^ 3 := by ring
      _ = Real.exp u - Real.exp (-u) + 1 * Real.exp (-u) - Real.exp (-u) ^ 3 := by rw [hmul_inv]
      _ = (Real.exp u + Real.exp (-u)) -
            (Real.exp u * Real.exp (-u)) * Real.exp (-u) - Real.exp (-u) ^ 3 := by
            rw [hmul_inv]; ring
      _ = (Real.exp u + Real.exp (-u)) * (1 - Real.exp (-u) * Real.exp (-u)) := by ring
  exact ⟨htsum, hN, hT_bound, hcoth⟩

/-! ### 4. Exact Duhamel ODE Solution and Sharp `L∞` / Half-Cycle Bounds -/

private def duhamelCosInt (ω0 ζ : ℝ) (Δq : ℝ → ℝ) (t : ℝ) : ℝ :=
  ∫ s in (0 : ℝ)..t, Real.exp (ζ * ω0 * s) * Real.cos (dampedFreq ω0 ζ * s) * Δq s

private def duhamelSinInt (ω0 ζ : ℝ) (Δq : ℝ → ℝ) (t : ℝ) : ℝ :=
  ∫ s in (0 : ℝ)..t, Real.exp (ζ * ω0 * s) * Real.sin (dampedFreq ω0 ζ * s) * Δq s

private lemma duhamelResp_eq_decomp (ω0 ζ : ℝ) (Δq : ℝ → ℝ) (hΔq : Continuous Δq) (t : ℝ) :
    duhamelResp ω0 ζ Δq t =
      (ω0 ^ 2 / dampedFreq ω0 ζ) * Real.exp (-ζ * ω0 * t) *
        (Real.sin (dampedFreq ω0 ζ * t) * duhamelCosInt ω0 ζ Δq t -
          Real.cos (dampedFreq ω0 ζ * t) * duhamelSinInt ω0 ζ Δq t) := by
  set c : ℝ := ω0 ^ 2 / dampedFreq ω0 ζ
  set ωd : ℝ := dampedFreq ω0 ζ
  have hcont_c : Continuous (fun s => Real.exp (ζ * ω0 * s) * Real.cos (ωd * s) * Δq s) := by
    fun_prop
  have hcont_s : Continuous (fun s => Real.exp (ζ * ω0 * s) * Real.sin (ωd * s) * Δq s) := by
    fun_prop
  have hpt : ∀ s : ℝ, impulseResp ω0 ζ (t - s) * Δq s =
      (c * Real.exp (-ζ * ω0 * t) * Real.sin (ωd * t)) *
          (Real.exp (ζ * ω0 * s) * Real.cos (ωd * s) * Δq s) -
      (c * Real.exp (-ζ * ω0 * t) * Real.cos (ωd * t)) *
          (Real.exp (ζ * ω0 * s) * Real.sin (ωd * s) * Δq s) := by
    intro s
    unfold impulseResp
    have hexp : Real.exp (-ζ * ω0 * (t - s)) =
        Real.exp (-ζ * ω0 * t) * Real.exp (ζ * ω0 * s) := by
      rw [← Real.exp_add]; congr 1; ring
    have hsin : Real.sin (ωd * (t - s)) =
        Real.sin (ωd * t) * Real.cos (ωd * s) - Real.cos (ωd * t) * Real.sin (ωd * s) := by
      rw [mul_sub, Real.sin_sub]
    change c * Real.exp (-ζ * ω0 * (t - s)) * Real.sin (ωd * (t - s)) * Δq s = _
    rw [hexp, hsin]
    ring
  unfold duhamelResp duhamelCosInt duhamelSinInt
  simp_rw [hpt]
  rw [intervalIntegral.integral_sub
    ((hcont_c.const_mul _).intervalIntegrable 0 t)
    ((hcont_s.const_mul _).intervalIntegrable 0 t),
    intervalIntegral.integral_const_mul, intervalIntegral.integral_const_mul]
  ring

/-- Exact verification that the Duhamel convolution `z(t) = ∫₀ᵗ h(t - s) Δq(s) ds` solves
the equal-period difference ODE `z'' + 2 ζ ω₀ z' + ω₀² z = ω₀² Δq` with rest initial
conditions `z(0) = 0, z'(0) = 0` for every continuous forcing `Δq`. -/
theorem duhamel_difference_ode_solution {ω0 ζ : ℝ} {Δq : ℝ → ℝ}
    (hω : 0 < ω0) (hζ0 : 0 < ζ) (hζ1 : ζ < 1) (hΔq : Continuous Δq) :
    ∃ z' z'' : ℝ → ℝ,
      duhamelResp ω0 ζ Δq 0 = 0 ∧
      z' 0 = 0 ∧
      (∀ t, HasDerivAt (duhamelResp ω0 ζ Δq) (z' t) t) ∧
      (∀ t, HasDerivAt z' (z'' t) t) ∧
      (∀ t, z'' t + 2 * ζ * ω0 * z' t + ω0 ^ 2 * duhamelResp ω0 ζ Δq t = ω0 ^ 2 * Δq t) := by
  set ωd : ℝ := dampedFreq ω0 ζ
  set c : ℝ := ω0 ^ 2 / ωd
  have hωd_ne : ωd ≠ 0 := ne_of_gt (dampedFreq_pos hω hζ0 hζ1)
  have hωd_sq : ωd ^ 2 = ω0 ^ 2 * (1 - ζ ^ 2) := by
    dsimp [ωd, dampedFreq]
    rw [mul_pow, Real.sq_sqrt (le_of_lt (one_sub_sq_pos hζ0 hζ1))]
  let C : ℝ → ℝ := duhamelCosInt ω0 ζ Δq
  let S : ℝ → ℝ := duhamelSinInt ω0 ζ Δq
  let fC : ℝ → ℝ := fun s => Real.exp (ζ * ω0 * s) * Real.cos (ωd * s) * Δq s
  let fS : ℝ → ℝ := fun s => Real.exp (ζ * ω0 * s) * Real.sin (ωd * s) * Δq s
  have hfC_cont : Continuous fC := by dsimp [fC]; fun_prop
  have hfS_cont : Continuous fS := by dsimp [fS]; fun_prop
  have hC_deriv : ∀ t, HasDerivAt C (fC t) t := fun t =>
    intervalIntegral.integral_hasDerivAt_right (hfC_cont.intervalIntegrable 0 t)
      hfC_cont.stronglyMeasurable.stronglyMeasurableAtFilter hfC_cont.continuousAt
  have hS_deriv : ∀ t, HasDerivAt S (fS t) t := fun t =>
    intervalIntegral.integral_hasDerivAt_right (hfS_cont.intervalIntegrable 0 t)
      hfS_cont.stronglyMeasurable.stronglyMeasurableAtFilter hfS_cont.continuousAt
  let a : ℝ → ℝ := fun t => c * Real.exp (-ζ * ω0 * t) * Real.sin (ωd * t)
  let b : ℝ → ℝ := fun t => c * Real.exp (-ζ * ω0 * t) * Real.cos (ωd * t)
  let a' : ℝ → ℝ := fun t =>
    c * Real.exp (-ζ * ω0 * t) * (-ζ * ω0 * Real.sin (ωd * t) + ωd * Real.cos (ωd * t))
  let b' : ℝ → ℝ := fun t =>
    c * Real.exp (-ζ * ω0 * t) * (-ζ * ω0 * Real.cos (ωd * t) - ωd * Real.sin (ωd * t))
  let a'' : ℝ → ℝ := fun t => -2 * ζ * ω0 * a' t - ω0 ^ 2 * a t
  let b'' : ℝ → ℝ := fun t => -2 * ζ * ω0 * b' t - ω0 ^ 2 * b t
  have ha_deriv : ∀ t, HasDerivAt a (a' t) t := by
    intro t
    have h1 : HasDerivAt (fun u => c * Real.exp (-ζ * ω0 * u))
        (c * (Real.exp (-ζ * ω0 * t) * (-ζ * ω0))) t := by
      have hl : HasDerivAt (fun u => -ζ * ω0 * u) (-ζ * ω0) t := by
        simpa using (hasDerivAt_id t).const_mul (-ζ * ω0)
      exact hl.exp.const_mul c
    have h2 : HasDerivAt (fun u => Real.sin (ωd * u)) (Real.cos (ωd * t) * ωd) t := by
      have hl : HasDerivAt (fun u => ωd * u) ωd t := by
        simpa using (hasDerivAt_id t).const_mul ωd
      exact hl.sin
    convert h1.mul h2 using 1
    dsimp [a']; ring
  have hb_deriv : ∀ t, HasDerivAt b (b' t) t := by
    intro t
    have h1 : HasDerivAt (fun u => c * Real.exp (-ζ * ω0 * u))
        (c * (Real.exp (-ζ * ω0 * t) * (-ζ * ω0))) t := by
      have hl : HasDerivAt (fun u => -ζ * ω0 * u) (-ζ * ω0) t := by
        simpa using (hasDerivAt_id t).const_mul (-ζ * ω0)
      exact hl.exp.const_mul c
    have h2 : HasDerivAt (fun u => Real.cos (ωd * u)) (-Real.sin (ωd * t) * ωd) t := by
      have hl : HasDerivAt (fun u => ωd * u) ωd t := by
        simpa using (hasDerivAt_id t).const_mul ωd
      exact hl.cos
    convert h1.mul h2 using 1
    dsimp [b']; ring
  have ha'_deriv : ∀ t, HasDerivAt a' (a'' t) t := by
    intro t
    have h1 : HasDerivAt (fun u => c * Real.exp (-ζ * ω0 * u))
        (c * (Real.exp (-ζ * ω0 * t) * (-ζ * ω0))) t := by
      have hl : HasDerivAt (fun u => -ζ * ω0 * u) (-ζ * ω0) t := by
        simpa using (hasDerivAt_id t).const_mul (-ζ * ω0)
      exact hl.exp.const_mul c
    have hl : HasDerivAt (fun u => ωd * u) ωd t := by
      simpa using (hasDerivAt_id t).const_mul ωd
    have h2 : HasDerivAt (fun u => -ζ * ω0 * Real.sin (ωd * u) + ωd * Real.cos (ωd * u))
        (-ζ * ω0 * (Real.cos (ωd * t) * ωd) + ωd * (-Real.sin (ωd * t) * ωd)) t :=
      (hl.sin.const_mul (-ζ * ω0)).add (hl.cos.const_mul ωd)
    convert h1.mul h2 using 1
    dsimp [a'', a', a]
    calc -2 * ζ * ω0 * (c * Real.exp (-ζ * ω0 * t) * (-ζ * ω0 * Real.sin (ωd * t) + ωd * Real.cos (ωd * t))) -
            ω0 ^ 2 * (c * Real.exp (-ζ * ω0 * t) * Real.sin (ωd * t))
        = c * Real.exp (-ζ * ω0 * t) *
            ((2 * ζ ^ 2 * ω0 ^ 2 - ω0 ^ 2) * Real.sin (ωd * t) - 2 * ζ * ω0 * ωd * Real.cos (ωd * t)) := by ring
      _ = c * Real.exp (-ζ * ω0 * t) *
            ((ζ ^ 2 * ω0 ^ 2 - ωd ^ 2) * Real.sin (ωd * t) - 2 * ζ * ω0 * ωd * Real.cos (ωd * t)) := by
            rw [hωd_sq]; ring
      _ = c * (Real.exp (-ζ * ω0 * t) * (-ζ * ω0)) * (-ζ * ω0 * Real.sin (ωd * t) + ωd * Real.cos (ωd * t)) +
            c * Real.exp (-ζ * ω0 * t) * (-ζ * ω0 * (Real.cos (ωd * t) * ωd) + ωd * (-Real.sin (ωd * t) * ωd)) := by
            ring
  have hb'_deriv : ∀ t, HasDerivAt b' (b'' t) t := by
    intro t
    have h1 : HasDerivAt (fun u => c * Real.exp (-ζ * ω0 * u))
        (c * (Real.exp (-ζ * ω0 * t) * (-ζ * ω0))) t := by
      have hl : HasDerivAt (fun u => -ζ * ω0 * u) (-ζ * ω0) t := by
        simpa using (hasDerivAt_id t).const_mul (-ζ * ω0)
      exact hl.exp.const_mul c
    have hl : HasDerivAt (fun u => ωd * u) ωd t := by
      simpa using (hasDerivAt_id t).const_mul ωd
    have h2 : HasDerivAt (fun u => -ζ * ω0 * Real.cos (ωd * u) - ωd * Real.sin (ωd * u))
        (-ζ * ω0 * (-Real.sin (ωd * t) * ωd) - ωd * (Real.cos (ωd * t) * ωd)) t :=
      (hl.cos.const_mul (-ζ * ω0)).sub (hl.sin.const_mul ωd)
    convert h1.mul h2 using 1
    dsimp [b'', b', b]
    calc -2 * ζ * ω0 * (c * Real.exp (-ζ * ω0 * t) * (-ζ * ω0 * Real.cos (ωd * t) - ωd * Real.sin (ωd * t))) -
            ω0 ^ 2 * (c * Real.exp (-ζ * ω0 * t) * Real.cos (ωd * t))
        = c * Real.exp (-ζ * ω0 * t) *
            ((2 * ζ ^ 2 * ω0 ^ 2 - ω0 ^ 2) * Real.cos (ωd * t) + 2 * ζ * ω0 * ωd * Real.sin (ωd * t)) := by ring
      _ = c * Real.exp (-ζ * ω0 * t) *
            ((ζ ^ 2 * ω0 ^ 2 - ωd ^ 2) * Real.cos (ωd * t) + 2 * ζ * ω0 * ωd * Real.sin (ωd * t)) := by
            rw [hωd_sq]; ring
      _ = c * (Real.exp (-ζ * ω0 * t) * (-ζ * ω0)) * (-ζ * ω0 * Real.cos (ωd * t) - ωd * Real.sin (ωd * t)) +
            c * Real.exp (-ζ * ω0 * t) * (-ζ * ω0 * (-Real.sin (ωd * t) * ωd) - ωd * (Real.cos (ωd * t) * ωd)) := by
            ring
  let z' : ℝ → ℝ := fun t => a' t * C t - b' t * S t
  let z'' : ℝ → ℝ := fun t => a'' t * C t - b'' t * S t + ω0 ^ 2 * Δq t
  refine ⟨z', z'', ?_, ?_, ?_, ?_, ?_⟩
  · simp [duhamelResp]
  · simp [z', C, S, duhamelCosInt, duhamelSinInt]
  · intro t
    have hfun : duhamelResp ω0 ζ Δq = fun u => a u * C u - b u * S u := by
      funext u
      rw [duhamelResp_eq_decomp ω0 ζ Δq hΔq u]
      dsimp [a, b, C, S, c, ωd]
      ring
    rw [hfun]
    have hd := ((ha_deriv t).mul (hC_deriv t)).sub ((hb_deriv t).mul (hS_deriv t))
    convert hd using 1
    dsimp [z', a, b, fC, fS]
    ring
  · intro t
    have hd := ((ha'_deriv t).mul (hC_deriv t)).sub ((hb'_deriv t).mul (hS_deriv t))
    convert hd using 1
    have hexp_mul : Real.exp (-ζ * ω0 * t) * Real.exp (ζ * ω0 * t) = 1 := by
      rw [← Real.exp_add]; simp
    have htrig := Real.sin_sq_add_cos_sq (ωd * t)
    dsimp [z'', a', b', fC, fS, c]
    have hclean :
        (ω0 ^ 2 / ωd * Real.exp (-ζ * ω0 * t) *
            (-ζ * ω0 * Real.sin (ωd * t) + ωd * Real.cos (ωd * t))) *
          (Real.exp (ζ * ω0 * t) * Real.cos (ωd * t) * Δq t) -
        (ω0 ^ 2 / ωd * Real.exp (-ζ * ω0 * t) *
            (-ζ * ω0 * Real.cos (ωd * t) - ωd * Real.sin (ωd * t))) *
          (Real.exp (ζ * ω0 * t) * Real.sin (ωd * t) * Δq t) =
        ω0 ^ 2 * Δq t := by
      calc _ = ω0 ^ 2 * (Real.exp (-ζ * ω0 * t) * Real.exp (ζ * ω0 * t)) *
              (Real.sin (ωd * t) ^ 2 + Real.cos (ωd * t) ^ 2) * Δq t := by
                field_simp [hωd_ne]; ring
        _ = ω0 ^ 2 * Δq t := by rw [hexp_mul, htrig]; ring
    linarith
  · intro t
    rw [duhamelResp_eq_decomp ω0 ζ Δq hΔq t]
    dsimp [z'', z', a'', b'', a', b', a, b, C, S, c, ωd]
    ring

/-- Sharp `L∞` and half-cycle bounds for the Duhamel convolution:
(1) `|z(t)| ≤ (∫₀ᵗ |h(τ)| dτ) Q`,
(2) `|z(t)| ≤ ((1 + γ) / (1 - γ)) Q`,
(3) on `[0, π / ω_d]`, any nonnegative forcing `0 ≤ Δq ≤ Q` obeys `z(π / ω_d) ≤ (1 + γ) Q`,
(4) exact step-overshoot sharpness: constant `Δq ≡ Q` achieves `z(π / ω_d) = (1 + γ) Q`. -/
theorem duhamel_Linf_bound {ω0 ζ Q : ℝ} {Δq : ℝ → ℝ}
    (hω : 0 < ω0) (hζ0 : 0 < ζ) (hζ1 : ζ < 1)
    (hΔq : Continuous Δq) (hQ : 0 ≤ Q) :
    (∀ t : ℝ, 0 ≤ t → (∀ s ∈ Set.Icc 0 t, |Δq s| ≤ Q) →
      |duhamelResp ω0 ζ Δq t| ≤ (∫ τ in (0 : ℝ)..t, |impulseResp ω0 ζ τ|) * Q ∧
      |duhamelResp ω0 ζ Δq t| ≤ ((1 + decayRatio ζ) / (1 - decayRatio ζ)) * Q) ∧
    ((∀ s ∈ Set.Icc 0 (Real.pi / dampedFreq ω0 ζ), 0 ≤ Δq s ∧ Δq s ≤ Q) →
      duhamelResp ω0 ζ Δq (Real.pi / dampedFreq ω0 ζ) ≤ (1 + decayRatio ζ) * Q) ∧
    (duhamelResp ω0 ζ (fun _ => Q) (Real.pi / dampedFreq ω0 ζ) = (1 + decayRatio ζ) * Q) := by
  have hL1 := (damped_impulse_L1_norm_exact hω hζ0 hζ1).2.2.1
  have hhalf := (damped_impulse_half_cycle_integral hω hζ0 hζ1).1
  have hcont_h : Continuous (impulseResp ω0 ζ) := continuous_impulseResp ω0 ζ
  have hmain : ∀ t : ℝ, 0 ≤ t → (∀ s ∈ Set.Icc 0 t, |Δq s| ≤ Q) →
      |duhamelResp ω0 ζ Δq t| ≤ (∫ τ in (0 : ℝ)..t, |impulseResp ω0 ζ τ|) * Q ∧
      |duhamelResp ω0 ζ Δq t| ≤ ((1 + decayRatio ζ) / (1 - decayRatio ζ)) * Q := by
    intro t ht hbd
    have hint1 : IntervalIntegrable (fun s => |impulseResp ω0 ζ (t - s) * Δq s|) volume 0 t :=
      (((hcont_h.comp (continuous_const.sub continuous_id)).mul hΔq).abs).intervalIntegrable 0 t
    have hint2 : IntervalIntegrable (fun s => |impulseResp ω0 ζ (t - s)| * Q) volume 0 t :=
      (((hcont_h.comp (continuous_const.sub continuous_id)).abs).mul
        continuous_const).intervalIntegrable 0 t
    have h1 : |duhamelResp ω0 ζ Δq t| ≤ ∫ s in (0 : ℝ)..t, |impulseResp ω0 ζ (t - s) * Δq s| := by
      unfold duhamelResp
      simpa [Real.norm_eq_abs] using
        intervalIntegral.norm_integral_le_integral_norm ht
          (f := fun s => impulseResp ω0 ζ (t - s) * Δq s)
    have h2 : ∫ s in (0 : ℝ)..t, |impulseResp ω0 ζ (t - s) * Δq s| ≤
        ∫ s in (0 : ℝ)..t, |impulseResp ω0 ζ (t - s)| * Q := by
      apply intervalIntegral.integral_mono_on ht hint1 hint2
      intro s hs
      rw [abs_mul]
      exact mul_le_mul_of_nonneg_left (hbd s hs) (abs_nonneg _)
    have hsub : ∫ s in (0 : ℝ)..t, |impulseResp ω0 ζ (t - s)| * Q =
        (∫ τ in (0 : ℝ)..t, |impulseResp ω0 ζ τ|) * Q := by
      rw [intervalIntegral.integral_mul_const,
        intervalIntegral.integral_comp_sub_left (fun τ => |impulseResp ω0 ζ τ|) t]
      simp
    have hstep1 : |duhamelResp ω0 ζ Δq t| ≤ (∫ τ in (0 : ℝ)..t, |impulseResp ω0 ζ τ|) * Q := by
      linarith
    have hstep2 : |duhamelResp ω0 ζ Δq t| ≤ ((1 + decayRatio ζ) / (1 - decayRatio ζ)) * Q :=
      le_trans hstep1 (mul_le_mul_of_nonneg_right (hL1 t ht) hQ)
    exact ⟨hstep1, hstep2⟩
  have hsharp : duhamelResp ω0 ζ (fun _ => Q) (Real.pi / dampedFreq ω0 ζ) =
      (1 + decayRatio ζ) * Q := by
    unfold duhamelResp
    rw [intervalIntegral.integral_mul_const,
      intervalIntegral.integral_comp_sub_left (impulseResp ω0 ζ) (Real.pi / dampedFreq ω0 ζ)]
    simp [hhalf]
  refine ⟨hmain, ?_, hsharp⟩
  intro hpos
  set t1 : ℝ := Real.pi / dampedFreq ω0 ζ
  have ht1 : 0 ≤ t1 := le_of_lt (div_pos Real.pi_pos (dampedFreq_pos hω hζ0 hζ1))
  have hint_l : IntervalIntegrable (fun s => impulseResp ω0 ζ (t1 - s) * Δq s) volume 0 t1 :=
    ((hcont_h.comp (continuous_const.sub continuous_id)).mul hΔq).intervalIntegrable 0 t1
  have hint_r : IntervalIntegrable (fun s => impulseResp ω0 ζ (t1 - s) * Q) volume 0 t1 :=
    ((hcont_h.comp (continuous_const.sub continuous_id)).mul continuous_const).intervalIntegrable 0 t1
  have hmono : duhamelResp ω0 ζ Δq t1 ≤ duhamelResp ω0 ζ (fun _ => Q) t1 := by
    apply intervalIntegral.integral_mono_on ht1 hint_l hint_r
    intro s hs
    have hτ_pos : 0 ≤ impulseResp ω0 ζ (t1 - s) := by
      have hτ1 : ((0 : ℕ) : ℝ) * Real.pi / dampedFreq ω0 ζ ≤ t1 - s := by
        simp; linarith [hs.2]
      have hτ2 : t1 - s ≤ ((0 + 1 : ℕ) : ℝ) * Real.pi / dampedFreq ω0 ζ := by
        simp only [zero_add, Nat.cast_one, one_mul]
        linarith [hs.1]
      have habs := abs_impulseResp_on_half_cycle hω hζ0 hζ1 0 hτ1 hτ2
      simp only [pow_zero, one_mul] at habs
      rw [← habs]
      exact abs_nonneg _
    exact mul_le_mul_of_nonneg_left (hpos s hs).2 hτ_pos
  linarith [hsharp]

/-! ### 5. Universal Equal-Period Separation Bound and SRSS Safe Zone -/

/-- Universal equal-period separation envelope: combining the kinematic triangle bound
`|x₂ - x₁| ≤ D₁ + D₂` with the Duhamel `L¹` bound and associative play-operator maximum
principle gives
`|x₂(t) - x₁(t)| ≤ min(D₁ + D₂, ((1 + γ)/(1 - γ)) ((1 - α₂) max(0, D₂ - u_{y2}) + (1 - α₁) max(0, D₁ - u_{y1})))`. -/
theorem equal_period_universal_separation_bound
    {ω0 ζ T α1 α2 uy1 uy2 D1 D2 : ℝ}
    {x1 p1 p1' x2 p2 p2' : ℝ → ℝ}
    (hω : 0 < ω0) (hζ0 : 0 < ζ) (hζ1 : ζ < 1)
    (hT : 0 ≤ T) (hα1_le : α1 ≤ 1) (hα2_le : α2 ≤ 1)
    (huy1 : 0 ≤ uy1) (huy2 : 0 ≤ uy2)
    (hx1_cont : ContinuousOn x1 (Set.Icc 0 T))
    (hp1_cont : Continuous p1) (hp10 : p1 0 = 0)
    (hp1_deriv : ∀ t ∈ Set.Ioo 0 T, HasDerivAt p1 (p1' t) t)
    (h_yield1 : ∀ t ∈ Set.Icc 0 T, |x1 t - p1 t| ≤ uy1)
    (h_norm1_pos : ∀ t ∈ Set.Ioo 0 T, p1' t > 0 → x1 t - p1 t = uy1)
    (h_norm1_neg : ∀ t ∈ Set.Ioo 0 T, p1' t < 0 → x1 t - p1 t = -uy1)
    (hx1_bound : ∀ t ∈ Set.Icc 0 T, |x1 t| ≤ D1)
    (hx2_cont : ContinuousOn x2 (Set.Icc 0 T))
    (hp2_cont : Continuous p2) (hp20 : p2 0 = 0)
    (hp2_deriv : ∀ t ∈ Set.Ioo 0 T, HasDerivAt p2 (p2' t) t)
    (h_yield2 : ∀ t ∈ Set.Icc 0 T, |x2 t - p2 t| ≤ uy2)
    (h_norm2_pos : ∀ t ∈ Set.Ioo 0 T, p2' t > 0 → x2 t - p2 t = uy2)
    (h_norm2_neg : ∀ t ∈ Set.Ioo 0 T, p2' t < 0 → x2 t - p2 t = -uy2)
    (hx2_bound : ∀ t ∈ Set.Icc 0 T, |x2 t| ≤ D2)
    (hduhamel : ∀ t ∈ Set.Icc 0 T,
      x2 t - x1 t = duhamelResp ω0 ζ (fun s => (1 - α2) * p2 s - (1 - α1) * p1 s) t) :
    ∀ t ∈ Set.Icc 0 T,
      |x2 t - x1 t| ≤
        min (D1 + D2)
          (((1 + decayRatio ζ) / (1 - decayRatio ζ)) *
            ((1 - α2) * max 0 (D2 - uy2) + (1 - α1) * max 0 (D1 - uy1))) := by
  intro t ht
  apply le_min
  · calc |x2 t - x1 t| ≤ |x2 t| + |x1 t| := abs_sub (x2 t) (x1 t)
      _ ≤ D2 + D1 := add_le_add (hx2_bound t ht) (hx1_bound t ht)
      _ = D1 + D2 := add_comm D2 D1
  · set Q : ℝ := (1 - α2) * max 0 (D2 - uy2) + (1 - α1) * max 0 (D1 - uy1)
    have hQ : 0 ≤ Q := by
      have h1 : 0 ≤ 1 - α1 := by linarith
      have h2 : 0 ≤ 1 - α2 := by linarith
      have hm1 : 0 ≤ max 0 (D1 - uy1) := le_max_left _ _
      have hm2 : 0 ≤ max 0 (D2 - uy2) := le_max_left _ _
      positivity
    have hp1_bd := play_operator_maximum_principle hT huy1 hx1_cont hp1_cont.continuousOn
      hp10 hp1_deriv h_yield1 h_norm1_pos h_norm1_neg hx1_bound
    have hp2_bd := play_operator_maximum_principle hT huy2 hx2_cont hp2_cont.continuousOn
      hp20 hp2_deriv h_yield2 h_norm2_pos h_norm2_neg hx2_bound
    have hΔq_cont : Continuous (fun s => (1 - α2) * p2 s - (1 - α1) * p1 s) := by
      fun_prop
    have hΔq_bd : ∀ s ∈ Set.Icc 0 t, |(1 - α2) * p2 s - (1 - α1) * p1 s| ≤ Q := by
      intro s hs
      have hsT : s ∈ Set.Icc 0 T := ⟨hs.1, le_trans hs.2 ht.2⟩
      have h1 : 0 ≤ 1 - α1 := by linarith
      have h2 : 0 ≤ 1 - α2 := by linarith
      calc |(1 - α2) * p2 s - (1 - α1) * p1 s|
          ≤ |(1 - α2) * p2 s| + |(1 - α1) * p1 s| := abs_sub _ _
        _ = (1 - α2) * |p2 s| + (1 - α1) * |p1 s| := by
              rw [abs_mul, abs_mul, abs_of_nonneg h2, abs_of_nonneg h1]
        _ ≤ (1 - α2) * max 0 (D2 - uy2) + (1 - α1) * max 0 (D1 - uy1) :=
              add_le_add (mul_le_mul_of_nonneg_left (hp2_bd s hsT) h2)
                (mul_le_mul_of_nonneg_left (hp1_bd s hsT) h1)
    rw [hduhamel t ht]
    exact ((duhamel_Linf_bound hω hζ0 hζ1 hΔq_cont hQ).1 t ht.1 hΔq_bd).2

/-- Explicit equal-period SRSS safe zone: whenever the post-yield hardening and ductility
parameters satisfy the universal deficit criterion
`(1 - α₁)(1 - 1/μ₁) + (1 - α₂)(1 - 1/μ₂) < √2 (1 - γ)/(1 + γ)` (for equal peak drifts `D > 0`),
the universal Duhamel-play bound certifies `G < √(D² + D²)` strictly below SRSS. -/
theorem equal_period_srss_safe_zone
    {ζ D α1 α2 μ1 μ2 : ℝ}
    (hζ0 : 0 < ζ) (hζ1 : ζ < 1) (hD : 0 < D)
    (hμ1 : 1 ≤ μ1) (hμ2 : 1 ≤ μ2)
    (hsafe : (1 - α2) * (1 - 1 / μ2) + (1 - α1) * (1 - 1 / μ1) <
      Real.sqrt 2 * ((1 - decayRatio ζ) / (1 + decayRatio ζ))) :
    ((1 + decayRatio ζ) / (1 - decayRatio ζ)) *
      ((1 - α2) * max 0 (D - D / μ2) + (1 - α1) * max 0 (D - D / μ1)) <
      Real.sqrt (D ^ 2 + D ^ 2) := by
  have hγ_pos : 0 < decayRatio ζ := decayRatio_pos ζ
  have hγ_lt : decayRatio ζ < 1 := decayRatio_lt_one hζ0 hζ1
  have h1pγ : 0 < 1 + decayRatio ζ := by linarith
  have h1mγ : 0 < 1 - decayRatio ζ := by linarith
  have hμ1_pos : 0 < μ1 := by linarith
  have hμ2_pos : 0 < μ2 := by linarith
  have hd1_eq : D - D / μ1 = D * (1 - 1 / μ1) := by ring
  have hd2_eq : D - D / μ2 = D * (1 - 1 / μ2) := by ring
  have h1m1 : 0 ≤ 1 - 1 / μ1 := by
    rw [sub_nonneg, div_le_one hμ1_pos]; exact hμ1
  have h1m2 : 0 ≤ 1 - 1 / μ2 := by
    rw [sub_nonneg, div_le_one hμ2_pos]; exact hμ2
  rw [hd1_eq, hd2_eq, max_eq_right (mul_nonneg (le_of_lt hD) h1m1),
    max_eq_right (mul_nonneg (le_of_lt hD) h1m2)]
  have hsrss : Real.sqrt (D ^ 2 + D ^ 2) = Real.sqrt 2 * D := by
    rw [show D ^ 2 + D ^ 2 = 2 * D ^ 2 by ring, Real.sqrt_mul (by norm_num),
      Real.sqrt_sq (le_of_lt hD)]
  rw [hsrss]
  have hratio_pos : 0 < (1 + decayRatio ζ) / (1 - decayRatio ζ) := div_pos h1pγ h1mγ
  have hmul := mul_lt_mul_of_pos_left hsafe hratio_pos
  have hcancel : ((1 + decayRatio ζ) / (1 - decayRatio ζ)) *
      (Real.sqrt 2 * ((1 - decayRatio ζ) / (1 + decayRatio ζ))) = Real.sqrt 2 := by
    field_simp [ne_of_gt h1pγ, ne_of_gt h1mγ]
  rw [hcancel] at hmul
  have hmulD := mul_lt_mul_of_pos_right hmul hD
  linarith

/-- Asymmetric equal-period safe-zone corollary (Building 1 elastic `D₁ ≤ u_{y1}`, arbitrary
nonnegative peaks `D₁, D₂ ≥ 0`): whenever
`((1 + γ)/(1 - γ)) * (1 - α₂) * max 0 (D₂ - u_{y2}) ≤ D₂`,
the universal Duhamel-play bound stays `≤ D₂ ≤ √(D₁² + D₂²)` (and strictly `< √(D₁² + D₂²)`
whenever `D₁ > 0`). In particular, setting `C = (1 - α₂)(1 + γ)/(1 - γ)`, this holds for all
ductilities if `C ≤ 1` and for `μ₂ ≤ C / (C - 1)` if `C > 1`. -/
theorem equal_period_asymmetric_srss_safe_zone
    {ζ α1 α2 uy1 uy2 D1 D2 : ℝ}
    (_hD1 : 0 ≤ D1) (hD2 : 0 ≤ D2)
    (hel1 : D1 ≤ uy1)
    (hsafe : ((1 + decayRatio ζ) / (1 - decayRatio ζ)) *
      ((1 - α2) * max 0 (D2 - uy2)) ≤ D2) :
    ((1 + decayRatio ζ) / (1 - decayRatio ζ)) *
      ((1 - α2) * max 0 (D2 - uy2) + (1 - α1) * max 0 (D1 - uy1)) ≤ D2 ∧
    D2 ≤ Real.sqrt (D1 ^ 2 + D2 ^ 2) ∧
    (0 < D1 → D2 < Real.sqrt (D1 ^ 2 + D2 ^ 2)) := by
  have hm1 : max 0 (D1 - uy1) = 0 := max_eq_left (by linarith)
  have h1 : ((1 + decayRatio ζ) / (1 - decayRatio ζ)) *
      ((1 - α2) * max 0 (D2 - uy2) + (1 - α1) * max 0 (D1 - uy1)) ≤ D2 := by
    rw [hm1, mul_zero, add_zero]
    exact hsafe
  have h2 : D2 ≤ Real.sqrt (D1 ^ 2 + D2 ^ 2) := by
    have hsq : D2 ^ 2 ≤ D1 ^ 2 + D2 ^ 2 := by nlinarith
    calc D2 = Real.sqrt (D2 ^ 2) := (Real.sqrt_sq hD2).symm
      _ ≤ Real.sqrt (D1 ^ 2 + D2 ^ 2) := Real.sqrt_le_sqrt hsq
  have h3 : 0 < D1 → D2 < Real.sqrt (D1 ^ 2 + D2 ^ 2) := by
    intro hD1_pos
    have hsq : D2 ^ 2 < D1 ^ 2 + D2 ^ 2 := by nlinarith
    calc D2 = Real.sqrt (D2 ^ 2) := (Real.sqrt_sq hD2).symm
      _ < Real.sqrt (D1 ^ 2 + D2 ^ 2) := Real.sqrt_lt_sqrt (sq_nonneg D2) hsq
  exact ⟨h1, h2, h3⟩

end

end NonlinearPounding
