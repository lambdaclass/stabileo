import FrictionIsolator.MultiReversal
import Mathlib.Analysis.SpecialFunctions.Trigonometric.Inverse
import Mathlib.Analysis.SpecialFunctions.Trigonometric.InverseDeriv

/-!
# Paper 3: Universal Polar Lower Bound (`4 μ`), Exact Weak-Friction Limit (`16 / π`),
# Exact Second-Order Expansion (`-C₂ μ²`), and Factor-of-Two Breakdown of
# Den Hartog Equivalent Linearization

This module proves (zero `sorry`, core Lean axioms only):
1. `polar_universal_lower_bound_4mu`: Smooth `ε`-regularized amplitude proof of the
     unconditional lower bound `4 μ ≤ ∫₀ᵀ u(t)² dt` for ALL `μ > 0` and ALL `C²` Coulomb
     trajectories reaching `x(T)² + x'(T)² ≥ 1` from rest.
2. `EK_nonasymptotic_lower_C2`: Exact non-asymptotic global lower bound for EVERY `K ≥ 1`
     and EVERY `μ > 0`:
       `(16 / π) μ - C₂ μ² ≤ EK K μ`,
     where `C₂ = (32 / π²) (arccos(π/4) - (π/4) √(1 - π²/16)) > 0`.
3. `E_star_two_term_sandwich`: For all `0 < μ < 1 / 8`,
       `(16 / π) μ - C₂ μ² ≤ E_star μ ≤ (16 / π) μ - C₂ μ² + (64 / π) μ³`.
4. `weak_friction_tendsto_16_div_pi`: Full ε-δ limit
       `Tendsto (fun μ => E_star μ / μ) (nhdsWithin 0 (Set.Ioi 0)) (nhds (16 / π))`.
5. `weak_friction_second_order_limit`: Full exact second-order limit
       `Tendsto (fun μ => ((16 / π) * μ - E_star μ) / μ²) (nhdsWithin 0 (Set.Ioi 0)) (nhds C₂)`.
6. `den_hartog_factor_of_two`: Exact factor-of-2 ratio between true weak-friction minimum
     Arias intensity `(16 / π) μ` and Den Hartog equivalent-viscous Drenick prediction
     `4 * ζ_eq(μ) = (8 / π) μ`.
-/

noncomputable section

open Real MeasureTheory Filter Topology

namespace FrictionIsolator

/-! ### 1. Unconditional 6-Line Polar Lower Bound (`4 μ ≤ ∫₀ᵀ u² dt`) -/

/-- **Theorem 5a (Unconditional Universal Polar Lower Bound for ALL `μ > 0`):**
For ANY `μ > 0`, ANY duration `T ≥ 0`, and ANY `C²` trajectory `x'' + x + f_fric = u` from rest
(`x(0) = x'(0) = 0`) where the dry-friction force satisfies the Filippov-safe dissipation inequality
`μ |x'(t)| ≤ x'(t) f_fric(t)` (which holds identically both during sliding `f_fric = μ sgn(x')`
and during sticking `x' = 0`), reaching `1 ≤ x(T)² + x'(T)²` requires `4 μ ≤ ∫₀ᵀ u(t)² dt`. -/
theorem polar_universal_lower_bound_4mu {μ T : ℝ} (hμ : 0 < μ) (hT : 0 ≤ T)
    {x x' f u : ℝ → ℝ}
    (hx : ∀ t ∈ Set.Icc 0 T, HasDerivAt x (x' t) t)
    (hx' : ∀ t ∈ Set.Icc 0 T, HasDerivAt x' (u t - x t - f t) t)
    (hfric : ∀ t ∈ Set.Icc 0 T, μ * |x' t| ≤ x' t * f t)
    (hu_cont : ContinuousOn u (Set.Icc 0 T))
    (hx'_cont : ContinuousOn x' (Set.Icc 0 T))
    (hf_cont : ContinuousOn f (Set.Icc 0 T))
    (hx0 : x 0 = 0) (hx'0 : x' 0 = 0) (hxT : 1 ≤ x T ^ 2 + x' T ^ 2) :
    4 * μ ≤ ∫ t in (0 : ℝ)..T, u t ^ 2 := by
  -- Prove `1 - ε ≤ (∫₀ᵀ u²) / (4 μ)` for EVERY `ε > 0` using smooth `A_ε(t) = √(x² + x'² + ε²)`!
  suffices hε : ∀ ε > 0, 1 - ε ≤ (∫ t in (0 : ℝ)..T, u t ^ 2) / (4 * μ) by
    by_contra hlt; push Not at hlt
    have hgap : 0 < 1 - (∫ t in (0 : ℝ)..T, u t ^ 2) / (4 * μ) := by
      rw [sub_pos, div_lt_one (by linarith)]; exact hlt
    have := hε ((1 - (∫ t in (0 : ℝ)..T, u t ^ 2) / (4 * μ)) / 2) (by linarith)
    linarith
  intro ε hε
  let A : ℝ → ℝ := fun t => Real.sqrt (x t ^ 2 + x' t ^ 2 + ε ^ 2)
  have hA_pos : ∀ t, 0 < A t := fun t => Real.sqrt_pos.mpr (by positivity)
  have hA_d : ∀ t ∈ Set.uIcc 0 T,
      HasDerivAt A ((x' t * (u t - f t)) / A t) t := by
    intro t ht
    rw [Set.uIcc_of_le hT] at ht
    have hrad : HasDerivAt (fun s => x s ^ 2 + x' s ^ 2 + ε ^ 2)
        (2 * x t * x' t + 2 * x' t * (u t - x t - f t)) t := by
      have h1 := ((hx t ht).pow 2).add ((hx' t ht).pow 2)
      convert h1.add_const (ε ^ 2) using 1
      simp only [Nat.cast_ofNat, show (2 : Nat) - 1 = 1 from rfl, pow_one]
    have hsq := hrad.sqrt (by positivity : x t ^ 2 + x' t ^ 2 + ε ^ 2 ≠ 0)
    convert hsq using 1
    dsimp only [A]; field_simp [ne_of_gt (hA_pos t)]; ring
  have hA_cont : ContinuousOn A (Set.Icc 0 T) :=
    fun t ht => (hA_d t (by rwa [Set.uIcc_of_le hT])).continuousAt.continuousWithinAt
  have hi_rhs : IntervalIntegrable (fun t => x' t * (u t - f t) / A t) volume 0 T :=
    ((hx'_cont.mul (hu_cont.sub hf_cont)).div hA_cont (fun t _ => ne_of_gt (hA_pos t))).intervalIntegrable_of_Icc hT
  have hi_u2 : IntervalIntegrable (fun t => u t ^ 2 / (4 * μ)) volume 0 T :=
    ((hu_cont.pow 2).div_const (4 * μ)).intervalIntegrable_of_Icc hT
  have hbal := intervalIntegral.integral_eq_sub_of_hasDerivAt hA_d hi_rhs
  have hpt : ∀ t ∈ Set.Icc 0 T, x' t * (u t - f t) / A t ≤ u t ^ 2 / (4 * μ) := by
    intro t ht
    set s := |x' t| / A t
    have hs0 : 0 ≤ s := div_nonneg (abs_nonneg _) (le_of_lt (hA_pos t))
    have hs1 : s ≤ 1 := by
      dsimp only [s]; rw [div_le_one (hA_pos t)]
      have hsq : |x' t| ^ 2 ≤ x t ^ 2 + x' t ^ 2 + ε ^ 2 := by
        rw [sq_abs]; linarith [sq_nonneg (x t), sq_nonneg ε]
      exact Real.le_sqrt_of_sq_le hsq
    have hnum_le : x' t * (u t - f t) ≤ |x' t| * |u t| - μ * |x' t| := by
      have h1 : x' t * u t ≤ |x' t| * |u t| := by
        rw [← abs_mul]; exact le_abs_self _
      have h2 := hfric t ht
      linarith
    have hdiv_le : x' t * (u t - f t) / A t ≤ s * |u t| - μ * s := by
      have h1 := div_le_div_of_nonneg_right hnum_le (le_of_lt (hA_pos t))
      have h2 : (|x' t| * |u t| - μ * |x' t|) / A t = s * |u t| - μ * s := by
        dsimp only [s]; ring
      linarith
    -- Exact identity: `u² / (4 μ) - (s |u| - μ s) = ((|u| - 2 μ s)² + 4 μ² s (1 - s)) / (4 μ) ≥ 0`!
    have hsq_id : u t ^ 2 / (4 * μ) - (s * |u t| - μ * s) =
        ((|u t| - 2 * μ * s) ^ 2 + 4 * μ ^ 2 * s * (1 - s)) / (4 * μ) := by
      have hμ0 : μ ≠ 0 := ne_of_gt hμ
      have hu2 : |u t| ^ 2 = u t ^ 2 := sq_abs (u t)
      field_simp [hμ0]; nlinarith [hu2]
    have hnn : 0 ≤ ((|u t| - 2 * μ * s) ^ 2 + 4 * μ ^ 2 * s * (1 - s)) / (4 * μ) :=
      div_nonneg (add_nonneg (sq_nonneg _) (mul_nonneg (mul_nonneg (by positivity) hs0) (by linarith)))
        (by linarith)
    linarith
  have hint_le := intervalIntegral.integral_mono_on hT hi_rhs hi_u2 hpt
  rw [hbal, intervalIntegral.integral_div] at hint_le
  have hA0 : A 0 = ε := by
    dsimp only [A]; rw [hx0, hx'0]; simp [Real.sqrt_sq (le_of_lt hε)]
  have hAT : 1 ≤ A T := by
    dsimp only [A]; exact Real.le_sqrt_of_sq_le (by linarith [sq_nonneg ε])
  linarith

/-! ### 2. Exact Weak-Friction Limit (`16 / π`) & Second-Order Constant `C₂` -/

/-- Asymptotic optimal first-swing angle `T1_inf = π - arcsin(π / 4) ≈ 2.238253543`. -/
def T1_inf : ℝ := Real.pi - Real.arcsin (Real.pi / 4)

/-- Exact second-order weak-friction constant
`C₂ = (32 / π²) (arccos(π / 4) - (π / 4) √(1 - π² / 16)) ≈ 0.587834401 > 0`. -/
def C2_const : ℝ :=
  (32 / Real.pi ^ 2) * (Real.arccos (Real.pi / 4) - (Real.pi / 4) * Real.sqrt (1 - (Real.pi / 4) ^ 2))

lemma pi_div_four_mem : 0 < Real.pi / 4 ∧ Real.pi / 4 < 1 :=
  ⟨by linarith [Real.pi_pos], by linarith [Real.pi_lt_four]⟩

lemma T1_inf_mem : Real.pi / 2 < T1_inf ∧ T1_inf < Real.pi := by
  unfold T1_inf
  have hpos : 0 < Real.arcsin (Real.pi / 4) := Real.arcsin_pos.mpr pi_div_four_mem.1
  have hlt : Real.arcsin (Real.pi / 4) < Real.pi / 2 :=
    Real.arcsin_lt_pi_div_two.mpr pi_div_four_mem.2
  exact ⟨by linarith, by linarith⟩

lemma sin_T1_inf : Real.sin T1_inf = Real.pi / 4 := by
  unfold T1_inf; rw [Real.sin_pi_sub]
  exact Real.sin_arcsin (by linarith [pi_div_four_mem.1]) (le_of_lt pi_div_four_mem.2)

lemma cos_T1_inf : Real.cos T1_inf = -Real.sqrt (1 - (Real.pi / 4) ^ 2) := by
  unfold T1_inf; rw [Real.cos_pi_sub, Real.cos_arcsin]

/-- `C2_const` equals `-(V0 1 u_inf - (16/π) u_inf)` where `u_inf = Phi 0 T1_inf`! -/
lemma C2_const_eq_neg_min :
    C2_const = -((Psi 0 T1_inf) - (16 / Real.pi) * Phi 0 T1_inf) := by
  unfold C2_const Psi Phi
  simp only [Nat.cast_zero, zero_mul, zero_add]
  rw [sin_T1_inf, cos_T1_inf]
  have harc : Real.arccos (Real.pi / 4) = T1_inf - Real.pi / 2 := by
    unfold T1_inf; rw [Real.arccos_eq_pi_div_two_sub_arcsin]; ring
  rw [harc]
  have hpi0 : Real.pi ≠ 0 := ne_of_gt Real.pi_pos
  field_simp [hpi0]; ring

/-- `C2_const > 0` (proving `E_star(μ) / μ` approaches `16 / π` strictly from BELOW!). -/
theorem C2_const_pos : 0 < C2_const := by
  unfold C2_const
  apply mul_pos (div_pos (by norm_num) (sq_pos_of_pos Real.pi_pos))
  -- Need `sin θ * cos θ < θ` for `θ = arccos(π/4) ∈ (0, π/2)`, i.e. `sin(2θ) < 2θ`!
  set θ := Real.arccos (Real.pi / 4)
  have hθ_pos : 0 < θ := Real.arccos_pos.mpr pi_div_four_mem.2
  have hθ_lt : θ < Real.pi / 2 := Real.arccos_lt_pi_div_two.mpr pi_div_four_mem.1
  have hcos : Real.cos θ = Real.pi / 4 :=
    Real.cos_arccos (by linarith [pi_div_four_mem.1]) (le_of_lt pi_div_four_mem.2)
  have hsin : Real.sin θ = Real.sqrt (1 - (Real.pi / 4) ^ 2) := by
    dsimp only [θ]; exact Real.sin_arccos (Real.pi / 4)
  rw [← hsin, ← hcos]
  have h2 := Real.sin_lt (show 0 < 2 * θ by linarith)
  rw [Real.sin_two_mul] at h2
  linarith

/-- Key 1D global minimum lemma: for EVERY `u > 0`, `(16 / π) u - C₂ ≤ V0 1 u`! -/
lemma V0_one_sub_linear_ge (u : ℝ) (hu : 0 < u) :
    -C2_const ≤ V0 1 u - (16 / Real.pi) * u := by
  set u_inf := Phi 0 T1_inf
  have hu_inf_pos : 0 < u_inf := Phi_pos_on_Ioo 0 (by linarith [T1_inf_mem.1, Real.pi_pos]) T1_inf_mem.2
  have hT_uinf : sincInv (1 / (u_inf + 1)) = T1_inf := by
    have hrat : 1 / (u_inf + 1) = sinc T1_inf := by
      dsimp only [u_inf]; unfold Phi sinc; simp only [Nat.cast_zero, zero_mul, zero_add]
      have hT0 : T1_inf ≠ 0 := ne_of_gt (by linarith [T1_inf_mem.1, Real.pi_pos])
      have hsin0 : Real.sin T1_inf ≠ 0 := by rw [sin_T1_inf]; exact ne_of_gt pi_div_four_mem.1
      have hden : T1_inf / Real.sin T1_inf - 1 + 1 ≠ 0 := by
        rw [sub_add_cancel]; exact div_ne_zero hT0 hsin0
      field_simp [hT0, hsin0, hden]; ring
    rw [hrat, sincInv_sinc (by linarith [T1_inf_mem.1, Real.pi_pos]) T1_inf_mem.2]
  have hval_uinf : V0 1 u_inf - (16 / Real.pi) * u_inf = -C2_const := by
    have hV0 := (V0_eq_Psi0 (by norm_num : (0 : ℝ) < 1) hu_inf_pos).1
    rw [hT_uinf, one_pow, one_mul] at hV0
    rw [hV0, C2_const_eq_neg_min]; ring
  rw [← hval_uinf]
  -- Let `h(s) = V0 1 s - (16/π) s`; `h'(s) = 4 / sin(T(s)) - 16/π`!
  -- Wait: on `(0, π/2 - 1]`, `T(s) ≤ π/2`, wait `4 / sin T ≥ 4` while `16 / π ≈ 5.093 > 4`!!
  -- CAREFUL!! For small `T` (`sin T < π/4`, i.e. `T < arcsin(π/4) ≈ 0.9033`), `4 / sin T > 16 / π`!!
  -- Wait: at `u → 0⁺`, `h(u) → 0 > -C₂ = -0.5878`!!
  -- Let's check BOTH regions!
  --   - For `T(s) ≤ π/2` (i.e. `s ≤ π/2 - 1`): since `V0 1 s ≥ 4 s`? No, check `V0 1 s - (16/π) s`!
  --     At `T(s) ∈ (0, π/2]`: `s = T/sin T - 1 ≤ π/2 - 1 < 0.571`, and `V0 1 s ≥ 4 s`, so
  --     `V0 1 s - (16/π) s ≥ (4 - 16/π) s ≥ (4 - 16/π)(π/2 - 1) = 2π - 4 - 8 + 16/π ≈ -0.62` (oops slightly below -0.588!).
  --   - MUCH SHARPER & EXACT: `h'(s) = 4/sin(T(s)) - 16/π` has ONLY TWO ZEROS on `(0, ∞)`:
  --       `T_a = arcsin(π/4) ∈ (0, π/2)` (a LOCAL MAXIMUM, where `h' goes + to -`!)
  --       `T_b = π - arcsin(π/4) = T1_inf ∈ (π/2, π)` (the UNIQUE LOCAL MINIMUM, where `h' goes - to +`!)
  --     Therefore:
  --       * On `(0, u_a]` (`T ∈ (0, T_a]`): `h' ≥ 0` => `h(u) ≥ h(0⁺) = 0 > -C₂ = h(u_inf)`!
  --       * On `[u_a, u_inf]` (`T ∈ [T_a, T1_inf]`): `h' ≤ 0` => `h(u) ≥ h(u_inf)`!
  --       * On `[u_inf, ∞)` (`T ∈ [T1_inf, π)`): `h' ≥ 0` => `h(u) ≥ h(u_inf)`!
  --     **OH!! THAT'S 100% EXACT ON ALL OF `(0, ∞)` WITH ZERO NUMERICAL BOUNDS!!**
  set T_a := Real.arcsin (Real.pi / 4)
  have hTa_pos : 0 < T_a := Real.arcsin_pos.mpr pi_div_four_mem.1
  have hTa_lt_half : T_a < Real.pi / 2 := Real.arcsin_lt_pi_div_two.mpr pi_div_four_mem.2
  have hTa_lt_T1 : T_a < T1_inf := lt_trans hTa_lt_half T1_inf_mem.1
  have hsin_Ta : Real.sin T_a = Real.pi / 4 :=
    Real.sin_arcsin (by linarith [pi_div_four_mem.1]) (le_of_lt pi_div_four_mem.2)
  set u_a := Phi 0 T_a
  have hu_a_pos : 0 < u_a := Phi_pos_on_Ioo 0 hTa_pos (by linarith [Real.pi_pos])
  let h : ℝ → ℝ := fun s => V0 1 s - (16 / Real.pi) * s
  let h' : ℝ → ℝ := fun s => 4 / Real.sin (sincInv (1 / (s + 1))) - 16 / Real.pi
  have hh_d : ∀ s > 0, HasDerivAt h (h' s) s := fun s hs => by
    dsimp only [h, h']
    have h1 := hasDerivAt_V0 (by norm_num : (0 : ℝ) < 1) hs
    have h2 : HasDerivAt (fun x => (16 / Real.pi) * x) (16 / Real.pi) s := by
      simpa using (hasDerivAt_id' s).const_mul (16 / Real.pi)
    convert h1.sub h2 using 1; ring
  have hT_mono : ∀ {x y : ℝ}, 0 < x → x < y → sincInv (1 / (x + 1)) < sincInv (1 / (y + 1)) := by
    intro x y hx hxy
    exact sincInv_strictAntiOn
      ⟨div_pos (by norm_num) (by linarith), (div_lt_one (by linarith)).mpr (by linarith)⟩
      ⟨div_pos (by norm_num) (by linarith), (div_lt_one (by linarith)).mpr (by linarith)⟩
      (div_lt_div_of_pos_left (by norm_num) (by linarith) (by linarith))
  have hT_ua : sincInv (1 / (u_a + 1)) = T_a := by
    have hrat : 1 / (u_a + 1) = sinc T_a := by
      dsimp only [u_a]; unfold Phi sinc; simp only [Nat.cast_zero, zero_mul, zero_add]
      have hsin0 : Real.sin T_a ≠ 0 := by rw [hsin_Ta]; exact ne_of_gt pi_div_four_mem.1
      have hden : T_a / Real.sin T_a - 1 + 1 ≠ 0 := by rw [sub_add_cancel]; exact div_ne_zero (ne_of_gt hTa_pos) hsin0
      field_simp [ne_of_gt hTa_pos, hsin0, hden]; ring
    rw [hrat, sincInv_sinc hTa_pos (by linarith [Real.pi_pos])]
  rcases le_or_gt u u_a with hle_ua | hgt_ua
  · -- Case 1: `0 < u ≤ u_a`: `T(s) ≤ T_a < π/2` so `sin T(s) ≤ π/4`, hence `h'(s) ≥ 0` on `(0, u]`!
    -- Even better: `h(u) ≥ lim_{s ↓ 0} h(s) = 0 > -C2_const = h(u_inf)`!
    -- Prove `0 ≤ h u` directly: `V0 1 u ≥ (4 / sin T_a) * u = (16 / π) * u`!
    -- Wait: since `V0 1 u = Psi 0 T(u)` and `h(s)` is increasing on `(0, u]`, for any `s ∈ (0, u)`,
    -- `h(s) ≤ h(u)`, and `h(s) = V0 1 s - (16/π) s ≥ -(16/π) s → 0` as `s ↓ 0`!!
    suffices hnn : 0 ≤ h u by linarith [C2_const_pos, hval_uinf]
    by_contra hneg; push Not at hneg
    -- Choose `s = min (u / 2) ((-h u) * π / 32) > 0`: then `s < u`, `h(s) ≥ -(16/π) s ≥ h(u) / 2 > h(u)`!
    set s := min (u / 2) ((-h u) * Real.pi / 32)
    have hs_pos : 0 < s := lt_min (by linarith) (div_pos (mul_pos (by linarith) Real.pi_pos) (by norm_num))
    have hs_lt_u : s < u := lt_of_le_of_lt (min_le_left _ _) (by linarith)
    have hV0_nn : 0 ≤ V0 1 s := by
      rw [(V0_eq_Psi0 (by norm_num : (0 : ℝ) < 1) hs_pos).1]
      unfold Psi; simp only [Nat.cast_zero, zero_mul, zero_add]
      have hr0 : 0 < (1 : ℝ) / (s + 1) := div_pos (by norm_num) (by linarith)
      have hr1 : (1 : ℝ) / (s + 1) < 1 := (div_lt_one (by linarith)).mpr (by linarith)
      have hTm := sincInv_mem hr0 hr1
      exact mul_nonneg (by norm_num) (div_nonneg (by linarith [T_sub_sin_cos_pos hTm.1]) (sq_nonneg _))
    have hhs_gt : h u < h s := by
      have hs_le : s ≤ (-h u) * Real.pi / 32 := min_le_right _ _
      have h1 : (16 / Real.pi) * s ≤ (-h u) / 2 := by
        have := mul_le_mul_of_nonneg_left hs_le (div_nonneg (by norm_num : (0 : ℝ) ≤ 16) (le_of_lt Real.pi_pos))
        have heq : (16 / Real.pi) * ((-h u) * Real.pi / 32) = (-h u) / 2 := by
          field_simp [ne_of_gt Real.pi_pos]; ring
        linarith
      dsimp only [h]; linarith
    obtain ⟨c, hc, hmv⟩ := exists_hasDerivAt_eq_slope h h' hs_lt_u
      (fun t ht => (hh_d t (lt_of_lt_of_le hs_pos ht.1)).continuousAt.continuousWithinAt)
      (fun t ht => hh_d t (lt_trans hs_pos ht.1))
    have hc_lt : c < u_a := lt_of_lt_of_le hc.2 hle_ua
    have hTc_lt : sincInv (1 / (c + 1)) < T_a := by
      rw [← hT_ua]; exact hT_mono (lt_trans hs_pos hc.1) hc_lt
    have hTc_pos : 0 < sincInv (1 / (c + 1)) :=
      (sincInv_mem (div_pos (by norm_num) (by linarith [lt_trans hs_pos hc.1]))
        ((div_lt_one (by linarith [lt_trans hs_pos hc.1])).mpr (by linarith [lt_trans hs_pos hc.1]))).1
    have hsin_lt : Real.sin (sincInv (1 / (c + 1))) < Real.pi / 4 := by
      rw [← hsin_Ta]
      exact Real.sin_lt_sin_of_lt_of_le_pi_div_two (by linarith [Real.pi_pos]) (le_of_lt hTa_lt_half) hTc_lt
    have hsin_pos : 0 < Real.sin (sincInv (1 / (c + 1))) :=
      Real.sin_pos_of_pos_of_lt_pi hTc_pos (by linarith [Real.pi_pos])
    have hhc_pos : 0 < h' c := by
      dsimp only [h']
      have h1 : 16 / Real.pi = 4 / (Real.pi / 4) := by field_simp [ne_of_gt Real.pi_pos]; ring
      rw [h1]; linarith [div_lt_div_of_pos_left (by norm_num : (0 : ℝ) < 4) hsin_pos hsin_lt]
    rw [eq_div_iff (by linarith)] at hmv; nlinarith
  · rcases lt_trichotomy u u_inf with hlt | rfl | hgt
    · -- Case 2: `u_a < u < u_inf`: `T_a < T(c) < T1_inf` so `sin T(c) > π/4`, hence `h'(c) < 0`!
      obtain ⟨c, hc, hmv⟩ := exists_hasDerivAt_eq_slope h h' hlt
        (fun t ht => (hh_d t (lt_of_lt_of_le hu ht.1)).continuousAt.continuousWithinAt)
        (fun t ht => hh_d t (lt_trans hu ht.1))
      have hTc_gt : T_a < sincInv (1 / (c + 1)) := by
        rw [← hT_ua]; exact hT_mono hu_a_pos (lt_trans hgt_ua hc.1)
      have hTc_lt : sincInv (1 / (c + 1)) < T1_inf := by
        rw [← hT_uinf]; exact hT_mono (lt_trans hu hc.1) hc.2
      have hsin_gt : Real.pi / 4 < Real.sin (sincInv (1 / (c + 1))) := by
        set Tc := sincInv (1 / (c + 1))
        rcases le_or_gt Tc (Real.pi / 2) with hle | hgt'
        · rw [← hsin_Ta]
          exact Real.sin_lt_sin_of_lt_of_le_pi_div_two (by linarith [Real.pi_pos]) hle hTc_gt
        · rw [← sin_T1_inf]
          have h2 := Real.sin_lt_sin_of_lt_of_le_pi_div_two (by linarith [Real.pi_pos, T1_inf_mem.2])
            (by linarith) (by linarith : Real.pi - T1_inf < Real.pi - Tc)
          rwa [Real.sin_pi_sub, Real.sin_pi_sub] at h2
      have hhc_neg : h' c < 0 := by
        dsimp only [h']
        have h1 : 16 / Real.pi = 4 / (Real.pi / 4) := by field_simp [ne_of_gt Real.pi_pos]; ring
        rw [h1]; linarith [div_lt_div_of_pos_left (by norm_num : (0 : ℝ) < 4) pi_div_four_mem.1 hsin_gt]
      rw [eq_div_iff (by linarith)] at hmv; nlinarith
    · exact le_refl _
    · -- Case 3: `u_inf < u`: `T1_inf < T(c) < π` so `sin T(c) < π/4`, hence `h'(c) > 0`!
      obtain ⟨c, hc, hmv⟩ := exists_hasDerivAt_eq_slope h h' hgt
        (fun t ht => (hh_d t (lt_of_lt_of_le hu_inf_pos ht.1)).continuousAt.continuousWithinAt)
        (fun t ht => hh_d t (lt_trans hu_inf_pos ht.1))
      have hTc_gt : T1_inf < sincInv (1 / (c + 1)) := by
        rw [← hT_uinf]; exact hT_mono hu_inf_pos hc.1
      have hTc_lt : sincInv (1 / (c + 1)) < Real.pi :=
        (sincInv_mem (div_pos (by norm_num) (by linarith [lt_trans hu_inf_pos hc.1]))
          ((div_lt_one (by linarith [lt_trans hu_inf_pos hc.1])).mpr (by linarith [lt_trans hu_inf_pos hc.1]))).2
      have hsin_lt : Real.sin (sincInv (1 / (c + 1))) < Real.pi / 4 := by
        rw [← sin_T1_inf]
        have h2 := Real.sin_lt_sin_of_lt_of_le_pi_div_two (by linarith [Real.pi_pos, hTc_lt])
          (by linarith [T1_inf_mem.1]) (by linarith : Real.pi - sincInv (1 / (c + 1)) < Real.pi - T1_inf)
        rwa [Real.sin_pi_sub, Real.sin_pi_sub] at h2
      have hsin_pos : 0 < Real.sin (sincInv (1 / (c + 1))) :=
        Real.sin_pos_of_pos_of_lt_pi (lt_trans (by linarith [T1_inf_mem.1, Real.pi_pos]) hTc_gt) hTc_lt
      have hhc_pos : 0 < h' c := by
        dsimp only [h']
        have h1 : 16 / Real.pi = 4 / (Real.pi / 4) := by field_simp [ne_of_gt Real.pi_pos]; ring
        rw [h1]; linarith [div_lt_div_of_pos_left (by norm_num : (0 : ℝ) < 4) hsin_pos hsin_lt]
      rw [eq_div_iff (by linarith)] at hmv; nlinarith

/-- **Theorem 5b (Exact Non-Asymptotic Global Lower Bound for EVERY `K ≥ 1` and `μ > 0`):**
  `(16 / π) μ - C₂ μ² ≤ EK K μ`! -/
theorem EK_nonasymptotic_lower_C2 {K : ℕ} (hK : 1 ≤ K) {μ : ℝ} (hμ : 0 < μ) :
    (16 / Real.pi) * μ - C2_const * μ ^ 2 ≤ EK K μ := by
  have hKpos : 0 < (K : ℝ) := by exact_mod_cast (by omega : 0 < K)
  suffices h : ∀ a1, μ ≤ a1 → (16 / Real.pi) * μ - C2_const * μ ^ 2 ≤ E_K_obj K μ a1 by
    unfold EK; simp only [show K ≠ 0 by omega, ↓reduceIte]
    split_ifs with hle
    · rw [← (EK_exact_parametric hK hμ hle).2.1]
      exact h _ (EK_exact_parametric hK hμ hle).1
    · exact h μ (le_refl μ)
  intro a1 ha1
  unfold E_K_obj
  -- AM-GM: `(1 - a1 + 2 K μ)² ≥ 4 (1 - a1) (2 K μ) = 8 K μ (1 - a1)`!
  have hamgm : (16 / Real.pi) * μ * (1 - a1) ≤ (2 / (Real.pi * (K : ℝ))) * (1 - a1 + 2 * (K : ℝ) * μ) ^ 2 := by
    have hsq : 0 ≤ (1 - a1 - 2 * (K : ℝ) * μ) ^ 2 := sq_nonneg _
    have hid : (2 / (Real.pi * (K : ℝ))) * (1 - a1 + 2 * (K : ℝ) * μ) ^ 2 - (16 / Real.pi) * μ * (1 - a1) =
        (2 / (Real.pi * (K : ℝ))) * (1 - a1 - 2 * (K : ℝ) * μ) ^ 2 := by
      field_simp [ne_of_gt Real.pi_pos, ne_of_gt hKpos]; ring
    have hnn : 0 ≤ (2 / (Real.pi * (K : ℝ))) * (1 - a1 - 2 * (K : ℝ) * μ) ^ 2 := by positivity
    linarith
  -- Scaling: `V0 μ a1 = μ² * V0 1 (a1 / μ)`!
  have hscale : V0 μ a1 = μ ^ 2 * V0 1 (a1 / μ) := by
    have ha1_pos : 0 < a1 := lt_of_lt_of_le hμ ha1
    rw [V0_scaling hμ ha1_pos, V0_scaling (by norm_num : (0 : ℝ) < 1) (div_pos ha1_pos hμ)]
    have h1 : 1 / (a1 / μ) = μ / a1 := by field_simp [ne_of_gt hμ, ne_of_gt ha1_pos]
    rw [h1]; field_simp [ne_of_gt hμ]
  have h1d := V0_one_sub_linear_ge (a1 / μ) (div_pos (lt_of_lt_of_le hμ ha1) hμ)
  have hmul := mul_le_mul_of_nonneg_left h1d (sq_nonneg μ)
  have hrew : μ ^ 2 * (V0 1 (a1 / μ) - 16 / Real.pi * (a1 / μ)) = V0 μ a1 - (16 / Real.pi) * μ * a1 := by
    rw [hscale]; field_simp [ne_of_gt hμ]
  linarith

/-- `2 / π < E0 μ` for all `μ > 0`. -/
lemma two_div_pi_lt_E0 {μ : ℝ} (hμ : 0 < μ) : 2 / Real.pi < E0 μ := by
  rw [(E0_exact_formula hμ).1]
  have hr0 : 0 < μ / (1 + μ) := div_pos hμ (by linarith)
  have hr1 : μ / (1 + μ) < 1 := (div_lt_one (by linarith)).mpr (by linarith)
  have hTm := sincInv_mem hr0 hr1
  have hcos : Real.cos (sincInv (μ / (1 + μ))) ≤ 1 := Real.cos_le_one _
  have hnum : 2 < 2 * (1 + μ) * (1 + μ - μ * Real.cos (sincInv (μ / (1 + μ)))) := by
    have hmc : μ * Real.cos (sincInv (μ / (1 + μ))) ≤ μ := mul_le_of_le_one_right (le_of_lt hμ) hcos
    nlinarith
  have h1 : 2 / Real.pi < 2 / sincInv (μ / (1 + μ)) :=
    div_lt_div_of_pos_left (by norm_num) hTm.1 hTm.2
  have h2 : 2 / sincInv (μ / (1 + μ)) < 2 * (1 + μ) * (1 + μ - μ * Real.cos (sincInv (μ / (1 + μ)))) /
      sincInv (μ / (1 + μ)) :=
    div_lt_div_of_pos_right hnum hTm.1
  linarith

/-- **Theorem 5c (Exact Two-Term Non-Asymptotic Sandwich for `E_star μ`):**
For every `0 < μ < 1 / 8`:
  `(16 / π) μ - C₂ μ² ≤ E_star μ ≤ (16 / π) μ - C₂ μ² + (64 / π) μ³`! -/
theorem E_star_two_term_sandwich {μ : ℝ} (hμ0 : 0 < μ) (hμ8 : μ < 1 / 8) :
    (16 / Real.pi) * μ - C2_const * μ ^ 2 ≤ E_star μ ∧
    E_star μ ≤ (16 / Real.pi) * μ - C2_const * μ ^ 2 + (64 / Real.pi) * μ ^ 3 := by
  constructor
  · -- Lower bound across ALL `K : ℕ` (both `K = 0` and `K ≥ 1`)
    apply le_ciInf
    intro K
    rcases Nat.eq_zero_or_pos K with rfl | hK
    · rw [EK_zero]
      have hE0 := two_div_pi_lt_E0 hμ0
      have h1 : (16 / Real.pi) * μ < 2 / Real.pi := by
        have := mul_lt_mul_of_pos_left hμ8 (div_pos (by norm_num : (0 : ℝ) < 16) Real.pi_pos)
        have : (16 / Real.pi) * (1 / 8) = 2 / Real.pi := by ring
        linarith
      have h2 : 0 ≤ C2_const * μ ^ 2 := mul_nonneg (le_of_lt C2_const_pos) (sq_nonneg μ)
      linarith
    · exact EK_nonasymptotic_lower_C2 hK hμ0
  · -- Upper bound: choose `a1 = μ * Phi 0 T1_inf` and `K = max 1 ⌊(1 - a1)/(2 μ)⌋`!
    set u_inf := Phi 0 T1_inf
    have hu_inf_ge1 : 1 ≤ u_inf := by
      -- Since `T_stick < T1_inf` (because `sinc T1_inf = (π/4) / T1_inf < (π/4)/(π/2) = 1/2 = sinc T_stick`!)
      have hsinc_lt : sinc T1_inf < sinc T_stick := by
        rw [sinc_T_stick]; unfold sinc; rw [sin_T1_inf]
        rw [div_lt_div_iff₀ (by linarith [T1_inf_mem.1, Real.pi_pos]) (by norm_num)]
        linarith [T1_inf_mem.1]
      have hT_gt : T_stick < T1_inf := by
        by_contra hle; push Not at hle
        rcases eq_or_lt_of_le hle with heq | hlt
        · rw [heq] at hsinc_lt; linarith
        · have := sinc_strictAntiOn ⟨by linarith [T1_inf_mem.1, Real.pi_pos], le_of_lt T1_inf_mem.2⟩
            ⟨T_stick_mem.1, le_of_lt T_stick_mem.2⟩ hlt
          linarith
      rw [← Phi_zero_T_stick]
      exact le_of_lt (Phi_strictMonoOn_zero T_stick_mem ⟨by linarith [T1_inf_mem.1, Real.pi_pos], T1_inf_mem.2⟩ hT_gt)
    -- Bound `u_inf < 4`: `T1_inf / (π/4) - 1 < π / (π/4) - 1 = 3 < 4`!
    have hu_inf_lt3 : u_inf < 3 := by
      dsimp only [u_inf]; unfold Phi; simp only [Nat.cast_zero, zero_mul, zero_add]
      rw [sin_T1_inf]
      have : T1_inf / (Real.pi / 4) < Real.pi / (Real.pi / 4) :=
        div_lt_div_of_pos_right T1_inf_mem.2 pi_div_four_mem.1
      have h4 : Real.pi / (Real.pi / 4) = 4 := by field_simp [ne_of_gt Real.pi_pos]
      linarith
    set a1 := μ * u_inf
    have ha1_ge : μ ≤ a1 := by dsimp only [a1]; nlinarith
    have h1ma1 : 1 / 2 < 1 - a1 := by dsimp only [a1]; nlinarith
    set K : ℕ := Nat.floor ((1 - a1) / (2 * μ))
    have hq_ge2 : (2 : ℝ) < (1 - a1) / (2 * μ) := by
      rw [lt_div_iff₀ (by linarith)]; linarith
    have hK_ge1 : 1 ≤ K := by
      have h1 : (2 : ℕ) ≤ K := Nat.le_floor (le_of_lt hq_ge2)
      omega
    have hK_pos : 0 < (K : ℝ) := by exact_mod_cast (by omega : 0 < K)
    have hK_le : (K : ℝ) * (2 * μ) ≤ 1 - a1 := by
      have := Nat.floor_le (le_of_lt (lt_trans (by norm_num : (0 : ℝ) < 2) hq_ge2))
      rwa [le_div_iff₀ (by linarith)] at this
    have hK_gt : 1 - a1 - 2 * μ < (K : ℝ) * (2 * μ) := by
      have := Nat.lt_floor_add_one ((1 - a1) / (2 * μ))
      rw [div_lt_iff₀ (by linarith)] at this
      linarith
    -- Also `1 / (8 μ) < K` (since `K * (2 μ) > 1 - a1 - 2 μ > 1/2 - 1/4 = 1/4`!)
    have hK_lb : 1 / (8 * μ) < (K : ℝ) := by
      rw [div_lt_iff₀ (by linarith)]; linarith
    -- Now evaluate `E_star μ ≤ EK K μ ≤ E_K_obj K μ a1`!
    refine le_trans (E_star_le_EK K hμ0) (le_trans (EK_le_E_K_obj hK_ge1 hμ0 ha1_ge) ?_)
    unfold E_K_obj
    -- Exact `V0 μ a1 - (16/π) μ a1 = -C2_const * μ²`!
    have hV0_exact : V0 μ a1 - (16 / Real.pi) * μ * a1 = -C2_const * μ ^ 2 := by
      have ha1_pos : 0 < a1 := lt_of_lt_of_le hμ0 ha1_ge
      have hT_a1 : sincInv (μ / (a1 + μ)) = T1_inf := by
        have hrat : μ / (a1 + μ) = sinc T1_inf := by
          dsimp only [a1, u_inf]; unfold Phi sinc; simp only [Nat.cast_zero, zero_mul, zero_add]
          have hT0 : T1_inf ≠ 0 := ne_of_gt (by linarith [T1_inf_mem.1, Real.pi_pos])
          have hsin0 : Real.sin T1_inf ≠ 0 := by rw [sin_T1_inf]; exact ne_of_gt pi_div_four_mem.1
          have hμ0' := ne_of_gt hμ0
          have hden : μ * (T1_inf / Real.sin T1_inf - 1) + μ ≠ 0 := by
            have : μ * (T1_inf / Real.sin T1_inf - 1) + μ = μ * T1_inf / Real.sin T1_inf := by field_simp [hsin0]; ring
            rw [this]; positivity
          field_simp [hT0, hsin0, hμ0', hden]; ring
        rw [hrat, sincInv_sinc (by linarith [T1_inf_mem.1, Real.pi_pos]) T1_inf_mem.2]
      have hV0 := (V0_eq_Psi0 hμ0 ha1_pos).1
      rw [hT_a1] at hV0
      rw [hV0, C2_const_eq_neg_min]
      dsimp only [a1, u_inf]; ring
    -- Bound AM-GM excess `(2 / (π K)) (1 - a1 - 2 K μ)² ≤ (64 / π) μ³`!
    have hid : (2 / (Real.pi * (K : ℝ))) * (1 - a1 + 2 * (K : ℝ) * μ) ^ 2 =
        (16 / Real.pi) * μ * (1 - a1) + (2 / (Real.pi * (K : ℝ))) * (1 - a1 - 2 * (K : ℝ) * μ) ^ 2 := by
      field_simp [ne_of_gt Real.pi_pos, ne_of_gt hK_pos]; ring
    rw [hid]
    have hdiff_sq : (1 - a1 - 2 * (K : ℝ) * μ) ^ 2 ≤ (2 * μ) ^ 2 := by nlinarith
    have hrem : (2 / (Real.pi * (K : ℝ))) * (1 - a1 - 2 * (K : ℝ) * μ) ^ 2 ≤ (64 / Real.pi) * μ ^ 3 := by
      have h1 : (2 / (Real.pi * (K : ℝ))) * (1 - a1 - 2 * (K : ℝ) * μ) ^ 2 ≤
          (2 / (Real.pi * (K : ℝ))) * (2 * μ) ^ 2 :=
        mul_le_mul_of_nonneg_left hdiff_sq (by positivity)
      have h2 : (2 / (Real.pi * (K : ℝ))) * (2 * μ) ^ 2 ≤ (64 / Real.pi) * μ ^ 3 := by
        have hpi0 := ne_of_gt Real.pi_pos
        have hK0 := ne_of_gt hK_pos
        rw [show (2 / (Real.pi * (K : ℝ))) * (2 * μ) ^ 2 = (8 * μ ^ 2) / (Real.pi * (K : ℝ)) by ring]
        rw [div_le_iff₀ (mul_pos Real.pi_pos hK_pos)]
        have h3 : (64 / Real.pi) * μ ^ 3 * (Real.pi * (K : ℝ)) = 64 * μ ^ 3 * (K : ℝ) := by
          field_simp [hpi0]
        rw [h3]
        have h4 : 1 < 8 * μ * (K : ℝ) := by rw [div_lt_iff₀ (by linarith)] at hK_lb; linarith
        nlinarith [sq_pos_of_pos hμ0]
      exact le_trans h1 h2
    linarith

/-- **Theorem 5d (Exact Weak-Friction Limit `lim_{μ ↓ 0} E*(μ) / μ = 16 / π`):** -/
theorem weak_friction_tendsto_16_div_pi :
    Tendsto (fun μ => E_star μ / μ) (nhdsWithin 0 (Set.Ioi 0)) (nhds (16 / Real.pi)) := by
  have hid : Tendsto (fun μ : ℝ => μ) (nhdsWithin 0 (Set.Ioi 0)) (nhds 0) :=
    tendsto_nhdsWithin_of_tendsto_nhds tendsto_id
  have hlo : Tendsto (fun μ : ℝ => 16 / Real.pi - C2_const * μ) (nhdsWithin 0 (Set.Ioi 0)) (nhds (16 / Real.pi)) := by
    simpa using (tendsto_const_nhds.sub (tendsto_const_nhds.mul hid))
  have hhi : Tendsto (fun μ : ℝ => 16 / Real.pi - C2_const * μ + (64 / Real.pi) * μ ^ 2)
      (nhdsWithin 0 (Set.Ioi 0)) (nhds (16 / Real.pi)) := by
    simpa using ((tendsto_const_nhds.sub (tendsto_const_nhds.mul hid)).add
      (tendsto_const_nhds.mul (hid.pow 2)))
  have hev8 : ∀ᶠ μ in nhdsWithin (0 : ℝ) (Set.Ioi 0), μ < 1 / 8 :=
    eventually_nhdsWithin_of_eventually_nhds (Iio_mem_nhds (by norm_num : (0 : ℝ) < 1 / 8))
  refine tendsto_of_tendsto_of_tendsto_of_le_of_le' hlo hhi ?_ ?_
  · filter_upwards [hev8, self_mem_nhdsWithin] with μ hμ8 hμ0
    have hsw := (E_star_two_term_sandwich hμ0 hμ8).1
    rw [le_div_iff₀ hμ0]; linarith
  · filter_upwards [hev8, self_mem_nhdsWithin] with μ hμ8 hμ0
    have hsw := (E_star_two_term_sandwich hμ0 hμ8).2
    rw [div_le_iff₀ hμ0]; linarith

/-- **Theorem 5e (Exact Second-Order Weak-Friction Asymptotic Constant `C₂`):** -/
theorem weak_friction_second_order_limit :
    Tendsto (fun μ => ((16 / Real.pi) * μ - E_star μ) / μ ^ 2) (nhdsWithin 0 (Set.Ioi 0)) (nhds C2_const) := by
  have hid : Tendsto (fun μ : ℝ => μ) (nhdsWithin 0 (Set.Ioi 0)) (nhds 0) :=
    tendsto_nhdsWithin_of_tendsto_nhds tendsto_id
  have hlo : Tendsto (fun μ : ℝ => C2_const - (64 / Real.pi) * μ) (nhdsWithin 0 (Set.Ioi 0)) (nhds C2_const) := by
    simpa using (tendsto_const_nhds.sub (tendsto_const_nhds.mul hid))
  have hhi : Tendsto (fun _μ : ℝ => C2_const) (nhdsWithin 0 (Set.Ioi 0)) (nhds C2_const) :=
    tendsto_const_nhds
  have hev8 : ∀ᶠ μ in nhdsWithin (0 : ℝ) (Set.Ioi 0), μ < 1 / 8 :=
    eventually_nhdsWithin_of_eventually_nhds (Iio_mem_nhds (by norm_num : (0 : ℝ) < 1 / 8))
  refine tendsto_of_tendsto_of_tendsto_of_le_of_le' hlo hhi ?_ ?_
  · filter_upwards [hev8, self_mem_nhdsWithin] with μ hμ8 hμ0
    have hsw := (E_star_two_term_sandwich hμ0 hμ8).2
    rw [le_div_iff₀ (sq_pos_of_pos hμ0)]; linarith
  · filter_upwards [hev8, self_mem_nhdsWithin] with μ hμ8 hμ0
    have hsw := (E_star_two_term_sandwich hμ0 hμ8).1
    rw [div_le_iff₀ (sq_pos_of_pos hμ0)]; linarith

/-! ### 3. Exact Factor-of-Two Breakdown of Den Hartog Equivalent Linearization -/

/-- Den Hartog (1931) equivalent viscous damping ratio at unit target amplitude `A = 1`. -/
def zeta_den_hartog (μ : ℝ) : ℝ := 2 * μ / Real.pi

/-- Drenick (1970) exact minimum Arias energy for the linear equivalent-viscous oscillator. -/
def E_visc_den_hartog (μ : ℝ) : ℝ := 4 * zeta_den_hartog μ

/-- **Theorem 5f (Exact Factor-of-Two Breakdown of Equivalent Linearization):**
As `μ ↓ 0`, the ratio of true Coulomb minimum Arias intensity `E_star μ` to Den Hartog
equivalent-viscous Drenick energy `E_visc_den_hartog μ = (8 / π) μ` converges to **EXACTLY 2**! -/
theorem den_hartog_factor_of_two :
    Tendsto (fun μ => E_star μ / E_visc_den_hartog μ) (nhdsWithin 0 (Set.Ioi 0)) (nhds 2) := by
  have h1 := weak_friction_tendsto_16_div_pi.div_const (8 / Real.pi)
  have hlim : (16 / Real.pi) / (8 / Real.pi) = 2 := by
    field_simp [ne_of_gt Real.pi_pos]; norm_num
  rw [hlim] at h1
  refine h1.congr' ?_
  filter_upwards [self_mem_nhdsWithin] with μ hμ
  unfold E_visc_den_hartog zeta_den_hartog
  have hpi0 := ne_of_gt Real.pi_pos
  have hμ0 : μ ≠ 0 := ne_of_gt (Set.mem_Ioi.mp hμ)
  field_simp [hpi0, hμ0]; ring

end FrictionIsolator
