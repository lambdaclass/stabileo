import Mathlib.Analysis.Calculus.Deriv.Pow
import Mathlib.Analysis.Calculus.Deriv.MeanValue
import Mathlib.MeasureTheory.Integral.IntervalIntegral.FundThmCalculus
import Mathlib.Tactic.Linarith
import Mathlib.Tactic.Ring
import Mathlib.Tactic.NormNum
import Mathlib.Tactic.Positivity

/-!
# Quintic C² Smootherstep Profile and Exact Rational Moment Integrals

Formalizes the quintic C² uncertain-second-reversal (USR) ramp profile
`S(ξ) = 10 ξ³ - 15 ξ⁴ + 6 ξ⁵` from Section 3.1 and Theorem 3 of
*The Price of Having No Preview in Stroke-Limited Seismic Isolation*:
- C² regularity (`HasDerivAt` for `S` and `S'`),
- Exact endpoint values and first/second derivatives (`S(0)=0, S(1)=1, S'(0)=S'(1)=S''(0)=S''(1)=0`),
- Antisymmetry `S(1 - ξ) = 1 - S(ξ)`, strict monotonicity on `[0, 1]`, and range `[0, 1]`,
- Exact rational moment integrals (`∫₀¹ S = 1/2`, `∫₀¹ S² = 181/462`, cross-blend energy integral),
- Exact blind-displacement and velocity-split polynomial integrals yielding the exact canonical
  pure-inertia constants `5589/2293760`, `1/140`, `1053/8192`, `1/4`, and leading delay-blowup
  constants `1108809/536870912`, `1108809/268435456`, `1/128`, `1/64`.
-/

namespace NoPreviewIsolation

noncomputable section

open Real MeasureTheory intervalIntegral

/-- Quintic C² smootherstep profile `S(ξ) = 10 ξ³ - 15 ξ⁴ + 6 ξ⁵`. -/
def S (ξ : ℝ) : ℝ := 10 * ξ ^ 3 - 15 * ξ ^ 4 + 6 * ξ ^ 5

/-- First derivative of the quintic smootherstep `S'(ξ) = 30 ξ² (1 - ξ)²`. -/
def S' (ξ : ℝ) : ℝ := 30 * ξ ^ 2 - 60 * ξ ^ 3 + 30 * ξ ^ 4

/-- Second derivative of the quintic smootherstep `S''(ξ) = 60 ξ (1 - ξ) (1 - 2 ξ)`. -/
def S'' (ξ : ℝ) : ℝ := 60 * ξ - 180 * ξ ^ 2 + 120 * ξ ^ 3

theorem S_hasDerivAt (ξ : ℝ) : HasDerivAt S (S' ξ) ξ := by
  unfold S S'
  have h3 : HasDerivAt (fun x : ℝ => 10 * x ^ 3) (10 * (3 * ξ ^ 2)) ξ := by
    simpa using ((hasDerivAt_pow 3 ξ).const_mul (10 : ℝ))
  have h4 : HasDerivAt (fun x : ℝ => 15 * x ^ 4) (15 * (4 * ξ ^ 3)) ξ := by
    simpa using ((hasDerivAt_pow 4 ξ).const_mul (15 : ℝ))
  have h5 : HasDerivAt (fun x : ℝ => 6 * x ^ 5) (6 * (5 * ξ ^ 4)) ξ := by
    simpa using ((hasDerivAt_pow 5 ξ).const_mul (6 : ℝ))
  convert (h3.sub h4).add h5 using 1
  ring

theorem S'_hasDerivAt (ξ : ℝ) : HasDerivAt S' (S'' ξ) ξ := by
  unfold S' S''
  have h2 : HasDerivAt (fun x : ℝ => 30 * x ^ 2) (30 * (2 * ξ)) ξ := by
    simpa using ((hasDerivAt_pow 2 ξ).const_mul (30 : ℝ))
  have h3 : HasDerivAt (fun x : ℝ => 60 * x ^ 3) (60 * (3 * ξ ^ 2)) ξ := by
    simpa using ((hasDerivAt_pow 3 ξ).const_mul (60 : ℝ))
  have h4 : HasDerivAt (fun x : ℝ => 30 * x ^ 4) (30 * (4 * ξ ^ 3)) ξ := by
    simpa using ((hasDerivAt_pow 4 ξ).const_mul (30 : ℝ))
  convert (h2.sub h3).add h4 using 1
  ring

theorem S_continuous : Continuous S :=
  continuous_iff_continuousAt.mpr (fun ξ => (S_hasDerivAt ξ).continuousAt)

theorem S_zero : S 0 = 0 := by unfold S; norm_num
theorem S_one : S 1 = 1 := by unfold S; norm_num
theorem S'_zero : S' 0 = 0 := by unfold S'; norm_num
theorem S'_one : S' 1 = 0 := by unfold S'; norm_num
theorem S''_zero : S'' 0 = 0 := by unfold S''; norm_num
theorem S''_one : S'' 1 = 0 := by unfold S''; norm_num

theorem S_antisymm (ξ : ℝ) : S (1 - ξ) = 1 - S ξ := by
  unfold S; ring

theorem S'_eq_factored (ξ : ℝ) : S' ξ = 30 * ξ ^ 2 * (1 - ξ) ^ 2 := by
  unfold S'; ring

theorem S''_eq_factored (ξ : ℝ) : S'' ξ = 60 * ξ * (1 - ξ) * (1 - 2 * ξ) := by
  unfold S''; ring

theorem S'_nonneg (ξ : ℝ) : 0 ≤ S' ξ := by
  rw [S'_eq_factored]; positivity

theorem S'_pos_of_mem_Ioo {ξ : ℝ} (hξ : ξ ∈ Set.Ioo (0 : ℝ) 1) : 0 < S' ξ := by
  rw [S'_eq_factored]
  have h1 : 0 < ξ := hξ.1
  have h2 : 0 < 1 - ξ := sub_pos.mpr hξ.2
  positivity

theorem S_strictMonoOn : StrictMonoOn S (Set.Icc (0 : ℝ) 1) := by
  intro a ha b hb hab
  obtain ⟨c, hc, hslope⟩ := exists_hasDerivAt_eq_slope S S' hab S_continuous.continuousOn
    (fun x _ => S_hasDerivAt x)
  have hc_mem : c ∈ Set.Ioo (0 : ℝ) 1 := ⟨lt_of_le_of_lt ha.1 hc.1, lt_of_lt_of_le hc.2 hb.2⟩
  have hpos : 0 < S' c := S'_pos_of_mem_Ioo hc_mem
  have hsub : 0 < b - a := sub_pos.mpr hab
  have hdiv : 0 < (S b - S a) / (b - a) := hslope.symm ▸ hpos
  have hnum : 0 < S b - S a := (div_pos_iff_of_pos_right hsub).mp hdiv
  linarith

theorem S_monoOn : MonotoneOn S (Set.Icc (0 : ℝ) 1) :=
  S_strictMonoOn.monotoneOn

theorem S_mem_Icc {ξ : ℝ} (hξ : ξ ∈ Set.Icc (0 : ℝ) 1) : S ξ ∈ Set.Icc (0 : ℝ) 1 := by
  constructor
  · rw [← S_zero]
    exact S_monoOn (Set.left_mem_Icc.mpr zero_le_one) hξ hξ.1
  · rw [← S_one]
    exact S_monoOn hξ (Set.right_mem_Icc.mpr zero_le_one) hξ.2

theorem S_pos_of_mem_Ioc {ξ : ℝ} (hξ : ξ ∈ Set.Ioc (0 : ℝ) 1) : 0 < S ξ := by
  rw [← S_zero]
  exact S_strictMonoOn (Set.left_mem_Icc.mpr zero_le_one) ⟨le_of_lt hξ.1, hξ.2⟩ hξ.1

/-! ### Exact Rational Moment Integrals -/

/-- Exact antiderivative of `S`: `P₁(ξ) = (5/2) ξ⁴ - 3 ξ⁵ + ξ⁶`. -/
def S_prim1 (ξ : ℝ) : ℝ := (5 / 2 : ℝ) * ξ ^ 4 - 3 * ξ ^ 5 + ξ ^ 6

theorem S_prim1_hasDerivAt (ξ : ℝ) : HasDerivAt S_prim1 (S ξ) ξ := by
  unfold S_prim1 S
  have h4 : HasDerivAt (fun x : ℝ => (5 / 2 : ℝ) * x ^ 4) ((5 / 2 : ℝ) * (4 * ξ ^ 3)) ξ := by
    simpa using ((hasDerivAt_pow 4 ξ).const_mul (5 / 2 : ℝ))
  have h5 : HasDerivAt (fun x : ℝ => 3 * x ^ 5) (3 * (5 * ξ ^ 4)) ξ := by
    simpa using ((hasDerivAt_pow 5 ξ).const_mul (3 : ℝ))
  have h6 : HasDerivAt (fun x : ℝ => x ^ 6) (6 * ξ ^ 5) ξ := by
    simpa using hasDerivAt_pow 6 ξ
  convert (h4.sub h5).add h6 using 1
  ring

/-- Exact velocity-split integral `∫₀^ξ S(η) dη = (5/2) ξ⁴ - 3 ξ⁵ + ξ⁶`. -/
theorem integral_S (ξ : ℝ) :
    ∫ η in (0 : ℝ)..ξ, S η = (5 / 2 : ℝ) * ξ ^ 4 - 3 * ξ ^ 5 + ξ ^ 6 := by
  rw [intervalIntegral.integral_eq_sub_of_hasDerivAt (fun x _ => S_prim1_hasDerivAt x)
    (S_continuous.intervalIntegrable 0 ξ)]
  unfold S_prim1; ring

/-- Exact first moment `∫₀¹ S(ξ) dξ = 1/2`. -/
theorem integral_S_unit : ∫ ξ in (0 : ℝ)..1, S ξ = 1 / 2 := by
  rw [integral_S]; norm_num

/-- Exact antiderivative of `S(ξ)²`. -/
def S_sq_prim (ξ : ℝ) : ℝ :=
  (100 / 7 : ℝ) * ξ ^ 7 - (75 / 2 : ℝ) * ξ ^ 8 + (115 / 3 : ℝ) * ξ ^ 9
    - 18 * ξ ^ 10 + (36 / 11 : ℝ) * ξ ^ 11

theorem S_sq_prim_hasDerivAt (ξ : ℝ) : HasDerivAt S_sq_prim (S ξ ^ 2) ξ := by
  unfold S_sq_prim S
  have h7 : HasDerivAt (fun x : ℝ => (100 / 7 : ℝ) * x ^ 7) ((100 / 7 : ℝ) * (7 * ξ ^ 6)) ξ := by
    simpa using ((hasDerivAt_pow 7 ξ).const_mul (100 / 7 : ℝ))
  have h8 : HasDerivAt (fun x : ℝ => (75 / 2 : ℝ) * x ^ 8) ((75 / 2 : ℝ) * (8 * ξ ^ 7)) ξ := by
    simpa using ((hasDerivAt_pow 8 ξ).const_mul (75 / 2 : ℝ))
  have h9 : HasDerivAt (fun x : ℝ => (115 / 3 : ℝ) * x ^ 9) ((115 / 3 : ℝ) * (9 * ξ ^ 8)) ξ := by
    simpa using ((hasDerivAt_pow 9 ξ).const_mul (115 / 3 : ℝ))
  have h10 : HasDerivAt (fun x : ℝ => (18 : ℝ) * x ^ 10) ((18 : ℝ) * (10 * ξ ^ 9)) ξ := by
    simpa using ((hasDerivAt_pow 10 ξ).const_mul (18 : ℝ))
  have h11 : HasDerivAt (fun x : ℝ => (36 / 11 : ℝ) * x ^ 11) ((36 / 11 : ℝ) * (11 * ξ ^ 10)) ξ := by
    simpa using ((hasDerivAt_pow 11 ξ).const_mul (36 / 11 : ℝ))
  convert (((h7.sub h8).add h9).sub h10).add h11 using 1
  ring

/-- Exact `L²` energy of the quintic smootherstep `∫₀¹ S(ξ)² dξ = 181/462`. -/
theorem integral_S_sq_unit : ∫ ξ in (0 : ℝ)..1, S ξ ^ 2 = 181 / 462 := by
  have hcont : Continuous (fun ξ : ℝ => S ξ ^ 2) := S_continuous.pow 2
  rw [intervalIntegral.integral_eq_sub_of_hasDerivAt (fun x _ => S_sq_prim_hasDerivAt x)
    (hcont.intervalIntegrable 0 1)]
  unfold S_sq_prim; norm_num

/-- Exact `L²` energy of the reversed ramp `∫₀¹ (1 - S(ξ))² dξ = 181/462`. -/
theorem integral_one_sub_S_sq_unit : ∫ ξ in (0 : ℝ)..1, (1 - S ξ) ^ 2 = 181 / 462 := by
  have hexp : (fun ξ : ℝ => (1 - S ξ) ^ 2) = fun ξ => (1 : ℝ) - 2 * S ξ + S ξ ^ 2 := by
    ext ξ; ring
  rw [hexp]
  have hc1 : IntervalIntegrable (fun _ : ℝ => (1 : ℝ)) volume 0 1 := intervalIntegrable_const
  have hc2 : IntervalIntegrable (fun ξ : ℝ => 2 * S ξ) volume 0 1 :=
    (continuous_const.mul S_continuous).intervalIntegrable 0 1
  have hc3 : IntervalIntegrable (fun ξ : ℝ => S ξ ^ 2) volume 0 1 :=
    (S_continuous.pow 2).intervalIntegrable 0 1
  rw [intervalIntegral.integral_add (hc1.sub hc2) hc3,
    intervalIntegral.integral_sub hc1 hc2,
    intervalIntegral.integral_const_mul,
    intervalIntegral.integral_const,
    integral_S_unit, integral_S_sq_unit]
  norm_num

/-- Exact reversal-ramp energy integral (Lemma 2.1, eq. (3.3)):
`∫₀¹ (A₁ - (A₁ + A₂) S(ξ))² dξ = (181/462)(A₁² + A₂²) - (50/231) A₁ A₂`. -/
theorem integral_reversal_ramp_sq (A₁ A₂ : ℝ) :
    ∫ ξ in (0 : ℝ)..1, (A₁ - (A₁ + A₂) * S ξ) ^ 2 =
      (181 / 462 : ℝ) * (A₁ ^ 2 + A₂ ^ 2) - (50 / 231 : ℝ) * A₁ * A₂ := by
  have hexp : (fun ξ : ℝ => (A₁ - (A₁ + A₂) * S ξ) ^ 2) =
      fun ξ => A₁ ^ 2 - (2 * A₁ * (A₁ + A₂)) * S ξ + (A₁ + A₂) ^ 2 * S ξ ^ 2 := by
    ext ξ; ring
  rw [hexp]
  have hc1 : IntervalIntegrable (fun _ : ℝ => A₁ ^ 2) volume 0 1 := intervalIntegrable_const
  have hc2 : IntervalIntegrable (fun ξ : ℝ => (2 * A₁ * (A₁ + A₂)) * S ξ) volume 0 1 :=
    (continuous_const.mul S_continuous).intervalIntegrable 0 1
  have hc3 : IntervalIntegrable (fun ξ : ℝ => (A₁ + A₂) ^ 2 * S ξ ^ 2) volume 0 1 :=
    (continuous_const.mul (S_continuous.pow 2)).intervalIntegrable 0 1
  rw [intervalIntegral.integral_add (hc1.sub hc2) hc3,
    intervalIntegral.integral_sub hc1 hc2,
    intervalIntegral.integral_const_mul,
    intervalIntegral.integral_const_mul,
    intervalIntegral.integral_const,
    integral_S_unit, integral_S_sq_unit]
  simp only [smul_eq_mul]
  ring

/-- Antiderivative of `η * S(η)`: `Q₁(η) = 2 η⁵ - (5/2) η⁶ + (6/7) η⁷`. -/
def mul_S_prim (η : ℝ) : ℝ := 2 * η ^ 5 - (5 / 2 : ℝ) * η ^ 6 + (6 / 7 : ℝ) * η ^ 7

theorem mul_S_prim_hasDerivAt (η : ℝ) : HasDerivAt mul_S_prim (η * S η) η := by
  unfold mul_S_prim S
  have h5 : HasDerivAt (fun x : ℝ => (2 : ℝ) * x ^ 5) ((2 : ℝ) * (5 * η ^ 4)) η := by
    simpa using ((hasDerivAt_pow 5 η).const_mul (2 : ℝ))
  have h6 : HasDerivAt (fun x : ℝ => (5 / 2 : ℝ) * x ^ 6) ((5 / 2 : ℝ) * (6 * η ^ 5)) η := by
    simpa using ((hasDerivAt_pow 6 η).const_mul (5 / 2 : ℝ))
  have h7 : HasDerivAt (fun x : ℝ => (6 / 7 : ℝ) * x ^ 7) ((6 / 7 : ℝ) * (7 * η ^ 6)) η := by
    simpa using ((hasDerivAt_pow 7 η).const_mul (6 / 7 : ℝ))
  convert (h5.sub h6).add h7 using 1
  ring

theorem integral_mul_S (ξ : ℝ) :
    ∫ η in (0 : ℝ)..ξ, η * S η = 2 * ξ ^ 5 - (5 / 2 : ℝ) * ξ ^ 6 + (6 / 7 : ℝ) * ξ ^ 7 := by
  have hcont : Continuous (fun η : ℝ => η * S η) := continuous_id.mul S_continuous
  rw [intervalIntegral.integral_eq_sub_of_hasDerivAt (fun x _ => mul_S_prim_hasDerivAt x)
    (hcont.intervalIntegrable 0 ξ)]
  unfold mul_S_prim; ring

/-- Exact blind-displacement convolution integral (Theorem 3(1)):
`∫₀^ξ (ξ - η) S(η) dη = (1/2) ξ⁵ - (1/2) ξ⁶ + (1/7) ξ⁷`. -/
theorem integral_blind_kernel_S (ξ : ℝ) :
    ∫ η in (0 : ℝ)..ξ, (ξ - η) * S η = (1 / 2 : ℝ) * ξ ^ 5 - (1 / 2 : ℝ) * ξ ^ 6 + (1 / 7 : ℝ) * ξ ^ 7 := by
  have hsplit : (fun η : ℝ => (ξ - η) * S η) = fun η => ξ * S η - η * S η := by
    ext η; ring
  rw [hsplit]
  have hc1 : IntervalIntegrable (fun η : ℝ => ξ * S η) volume 0 ξ :=
    (continuous_const.mul S_continuous).intervalIntegrable 0 ξ
  have hc2 : IntervalIntegrable (fun η : ℝ => η * S η) volume 0 ξ :=
    (continuous_id.mul S_continuous).intervalIntegrable 0 ξ
  rw [intervalIntegral.integral_sub hc1 hc2,
    intervalIntegral.integral_const_mul,
    integral_S, integral_mul_S]
  ring

/-! ### Exact Rational Delay-Threshold Constants (Theorem 3, Curves A & B) -/

/-- Exact pure-inertia blind displacement threshold `D_blind(τ_d)` for `τ_d ∈ (0, δ_r]`
(Theorem 3(1), eq. (4.4)):
`D_blind(τ_d) = ((A₁ + A₂)/2) * δ_r² * ∫₀^(τ_d/δ_r) (τ_d/δ_r - η) S(η) dη`. -/
def D_blind_di (A₁ A₂ δ_r τ_d : ℝ) : ℝ :=
  ((A₁ + A₂) / 2) * δ_r ^ 2 * ∫ η in (0 : ℝ)..(τ_d / δ_r), (τ_d / δ_r - η) * S η

/-- Exact pure-inertia velocity split `Δv(t_d)` at decision split `t_d = t₁ + τ_d` for `τ_d ∈ (0, δ_r]`:
`Δv(t_d) = (A₁ + A₂) * δ_r * ∫₀^(τ_d/δ_r) S(η) dη`. -/
def Δv_di (A₁ A₂ δ_r τ_d : ℝ) : ℝ :=
  (A₁ + A₂) * δ_r * ∫ η in (0 : ℝ)..(τ_d / δ_r), S η

/-- Closed-form polynomial formula for `D_blind_di`. -/
theorem D_blind_di_eq (A₁ A₂ δ_r τ_d : ℝ) :
    D_blind_di A₁ A₂ δ_r τ_d =
      ((A₁ + A₂) / 2) * δ_r ^ 2 *
        ((1 / 2 : ℝ) * (τ_d / δ_r) ^ 5 - (1 / 2 : ℝ) * (τ_d / δ_r) ^ 6 + (1 / 7 : ℝ) * (τ_d / δ_r) ^ 7) := by
  unfold D_blind_di
  rw [integral_blind_kernel_S]

/-- Closed-form polynomial formula for `Δv_di`. -/
theorem Δv_di_eq (A₁ A₂ δ_r τ_d : ℝ) :
    Δv_di A₁ A₂ δ_r τ_d =
      (A₁ + A₂) * δ_r *
        ((5 / 2 : ℝ) * (τ_d / δ_r) ^ 4 - 3 * (τ_d / δ_r) ^ 5 + (τ_d / δ_r) ^ 6) := by
  unfold Δv_di
  rw [integral_S]

/-- Curve A (`τ_d = 0.15 s`, canonical `A₁ = 1, A₂ = 3/2, δ_r = 1/5`):
`D_blind(0.15) = 5589 / 2293760`. -/
theorem D_blind_curveA_exact :
    D_blind_di 1 (3 / 2) (1 / 5) (3 / 20) = 5589 / 2293760 := by
  rw [D_blind_di_eq]; norm_num

/-- Curve B (`τ_d = 0.20 s`, canonical `A₁ = 1, A₂ = 3/2, δ_r = 1/5`):
`D_blind(0.20) = 1 / 140`. -/
theorem D_blind_curveB_exact :
    D_blind_di 1 (3 / 2) (1 / 5) (1 / 5) = 1 / 140 := by
  rw [D_blind_di_eq]; norm_num

/-- Curve A velocity split (`τ_d = 0.15 s`): `Δv(t_d) = 1053 / 8192`. -/
theorem Δv_curveA_exact :
    Δv_di 1 (3 / 2) (1 / 5) (3 / 20) = 1053 / 8192 := by
  rw [Δv_di_eq]; norm_num

/-- Curve B velocity split (`τ_d = 0.20 s`): `Δv(t_d) = 1 / 4`. -/
theorem Δv_curveB_exact :
    Δv_di 1 (3 / 2) (1 / 5) (1 / 5) = 1 / 4 := by
  rw [Δv_di_eq]; norm_num

/-- Exact Curve A pair and continuum `δ U*` asymptotic leading constants:
`Δv² / 8 = 1108809 / 536870912`, `Δv² / 4 = 1108809 / 268435456`. -/
theorem curveA_effort_constants_exact :
    (Δv_di 1 (3 / 2) (1 / 5) (3 / 20)) ^ 2 / 8 = 1108809 / 536870912 ∧
    (Δv_di 1 (3 / 2) (1 / 5) (3 / 20)) ^ 2 / 4 = 1108809 / 268435456 := by
  rw [Δv_curveA_exact]; constructor <;> norm_num

/-- Exact Curve B pair and continuum `δ U*` asymptotic leading constants:
`Δv² / 8 = 1 / 128`, `Δv² / 4 = 1 / 64`. -/
theorem curveB_effort_constants_exact :
    (Δv_di 1 (3 / 2) (1 / 5) (1 / 5)) ^ 2 / 8 = 1 / 128 ∧
    (Δv_di 1 (3 / 2) (1 / 5) (1 / 5)) ^ 2 / 4 = 1 / 64 := by
  rw [Δv_curveB_exact]; constructor <;> norm_num

end

end NoPreviewIsolation
