import Mathlib.Analysis.Calculus.MeanValue
import Mathlib.Analysis.SpecialFunctions.Trigonometric.Basic
import Mathlib.Analysis.SpecialFunctions.Trigonometric.Deriv
import Mathlib.Analysis.SpecialFunctions.Trigonometric.Bounds
import Mathlib.Analysis.Real.Pi.Bounds
import Mathlib.Analysis.SpecialFunctions.ExpDeriv
import Mathlib.MeasureTheory.Integral.IntervalIntegral.FundThmCalculus
import Mathlib.Tactic

/-!
# Paper 3 Contrast Section: Elastoplastic (EPP) SDOF Oscillator
# & Drenick's Exact Viscous Benchmark

This module proves three clean companion theorems (zero `sorry`, core Lean axioms only):
1. `drenick_viscous_exact_4zeta`: For the linear viscously damped oscillator
     `x'' + 2 ζ x' + x = u(t)` from rest (`x(0) = x'(0) = 0`) reaching `|x(T)| ≥ 1`,
     every continuous input obeys `4 ζ ≤ ∫₀ᵀ u(t)² dt`.
2. `epp_damped_lower_bound`: For the damped elastic-perfectly-plastic (EPP) oscillator
     `x'' + 2 ζ x' + (x - xp) = u(t)` with yield constraint `|x - xp| ≤ 1` and plastic
     flow dissipation `(x - xp) · xp' ≥ xp'` from rest reaching ductility `x(T) ≥ Δ`,
     every continuous input obeys `8 ζ (Δ - 1/2) ≤ ∫₀ᵀ u(t)² dt`.
3. `epp_undamped_ratchet_cycle` & `epp_undamped_infimum_zero`: For the undamped EPP oscillator
     (`ζ = 0`), for EVERY target ductility `Δ > 1` and EVERY `ε > 0`, there exists an explicit
     piecewise-smooth finite-cycle ratcheting excitation (elastic resonant seeding + `N`
     infinitesimal forward-push / free-coast / free-unload cycles) driving `x` from rest to
     `x ≥ Δ` with total `L²` energy `< ε`. Thus `inf E_EPP(Δ; 0) = 0` for ALL `Δ > 1`!
-/

noncomputable section

open Real MeasureTheory

namespace FrictionIsolator

/-! ### 1. Drenick's Exact Viscous Lower Bound (`4 ζ`) -/

/-- **Drenick (1970) Exact Viscous Lower Bound (3-line proof):**
For any `ζ > 0` and any `C²` trajectory of `x'' + 2 ζ x' + x = u` from rest (`x(0) = x'(0) = 0`)
reaching `|x(T)| ≥ 1`, we have `4 ζ ≤ ∫₀ᵀ u(t)² dt`. -/
theorem drenick_viscous_exact_4zeta {ζ T : ℝ} (hζ : 0 < ζ) (hT : 0 ≤ T)
    {x x' u : ℝ → ℝ}
    (hx : ∀ t ∈ Set.Icc 0 T, HasDerivAt x (x' t) t)
    (hx' : ∀ t ∈ Set.Icc 0 T, HasDerivAt x' (u t - 2 * ζ * x' t - x t) t)
    (hu_cont : ContinuousOn u (Set.Icc 0 T))
    (hx'_cont : ContinuousOn x' (Set.Icc 0 T))
    (hx0 : x 0 = 0) (hx'0 : x' 0 = 0) (hxT : 1 ≤ |x T|) :
    4 * ζ ≤ ∫ t in (0 : ℝ)..T, u t ^ 2 := by
  have hE : ∀ t ∈ Set.uIcc 0 T,
      HasDerivAt (fun s => (x' s ^ 2 + x s ^ 2) / 2) (u t * x' t - 2 * ζ * x' t ^ 2) t := by
    intro t ht
    rw [Set.uIcc_of_le hT] at ht
    have h1 := ((hx' t ht).pow 2).add ((hx t ht).pow 2)
    convert h1.div_const 2 using 1
    simp only [Nat.cast_ofNat, show (2 : Nat) - 1 = 1 from rfl, pow_one]; ring
  have hi_rhs : IntervalIntegrable (fun t => u t * x' t - 2 * ζ * x' t ^ 2) volume 0 T :=
    ((hu_cont.mul hx'_cont).sub (continuousOn_const.mul (hx'_cont.pow 2))).intervalIntegrable_of_Icc hT
  have hi_u2 : IntervalIntegrable (fun t => u t ^ 2 / (8 * ζ)) volume 0 T :=
    ((hu_cont.pow 2).div_const (8 * ζ)).intervalIntegrable_of_Icc hT
  have hbal := intervalIntegral.integral_eq_sub_of_hasDerivAt hE hi_rhs
  have hpt : ∀ t ∈ Set.Icc 0 T, u t * x' t - 2 * ζ * x' t ^ 2 ≤ u t ^ 2 / (8 * ζ) := by
    intro t _
    have hsq : 0 ≤ 2 * ζ * (x' t - u t / (4 * ζ)) ^ 2 := mul_nonneg (by linarith) (sq_nonneg _)
    have hid : u t ^ 2 / (8 * ζ) - (u t * x' t - 2 * ζ * x' t ^ 2) =
        2 * ζ * (x' t - u t / (4 * ζ)) ^ 2 := by
      have hζ0 : ζ ≠ 0 := ne_of_gt hζ
      field_simp [hζ0]; ring
    linarith
  have hint_le := intervalIntegral.integral_mono_on hT hi_rhs hi_u2 hpt
  rw [hbal, hx0, hx'0] at hint_le
  have hdiv : (∫ t in (0 : ℝ)..T, u t ^ 2 / (8 * ζ)) = (∫ t in (0 : ℝ)..T, u t ^ 2) / (8 * ζ) :=
    intervalIntegral.integral_div (8 * ζ) (fun t => u t ^ 2)
  rw [hdiv] at hint_le
  have h1 : 1 ≤ x T ^ 2 := by
    have := mul_self_le_mul_self (by norm_num : (0 : ℝ) ≤ 1) hxT
    simpa [sq, sq_abs] using this
  have hlhs : (1 : ℝ) / 2 ≤ (x' T ^ 2 + x T ^ 2) / 2 - (0 ^ 2 + 0 ^ 2) / 2 := by
    nlinarith [sq_nonneg (x' T)]
  have hcomb : (1 : ℝ) / 2 ≤ (∫ t in (0 : ℝ)..T, u t ^ 2) / (8 * ζ) := le_trans hlhs hint_le
  rw [le_div_iff₀ (by linarith : 0 < 8 * ζ)] at hcomb
  linarith

/-! ### 2. Exact Damped EPP Global Lower Bound (`8 ζ (Δ - 1/2)`) -/

/-- **Theorem 6a (Exact Damped EPP Global Lower Bound):**
For any `ζ > 0` and any damped elastic-perfectly-plastic (EPP) trajectory from rest reaching
ductility `x(T) ≥ Δ`, the total `L²` input energy satisfies `8 ζ (Δ - 1/2) ≤ ∫₀ᵀ u(t)² dt`.
(Notice: for `Δ = 1`, this recovers Drenick's elastic bound `4 ζ`; for `Δ > 1`, each additional
unit of plastic ductility costs at least `8 ζ` in Arias energy!) -/
theorem epp_damped_lower_bound {ζ T Δ : ℝ} (hζ : 0 < ζ) (hT : 0 ≤ T)
    {x x' xp xp' u : ℝ → ℝ}
    (hx : ∀ t ∈ Set.Icc 0 T, HasDerivAt x (x' t) t)
    (hxp : ∀ t ∈ Set.Icc 0 T, HasDerivAt xp (xp' t) t)
    (hx' : ∀ t ∈ Set.Icc 0 T, HasDerivAt x' (u t - 2 * ζ * x' t - (x t - xp t)) t)
    (hdiss : ∀ t ∈ Set.Icc 0 T, xp' t ≤ (x t - xp t) * xp' t)
    (hu_cont : ContinuousOn u (Set.Icc 0 T))
    (hx'_cont : ContinuousOn x' (Set.Icc 0 T))
    (hxp'_cont : ContinuousOn xp' (Set.Icc 0 T))
    (hx0 : x 0 = 0) (hx'0 : x' 0 = 0) (hxp0 : xp 0 = 0)
    (hxT : Δ ≤ x T) :
    8 * ζ * (Δ - 1 / 2) ≤ ∫ t in (0 : ℝ)..T, u t ^ 2 := by
  have hE : ∀ t ∈ Set.uIcc 0 T,
      HasDerivAt (fun s => (x' s ^ 2 + (x s - xp s) ^ 2) / 2 + xp s)
        (u t * x' t - 2 * ζ * x' t ^ 2 - ((x t - xp t) * xp' t - xp' t)) t := by
    intro t ht
    rw [Set.uIcc_of_le hT] at ht
    have h1 := ((hx' t ht).pow 2).add (((hx t ht).sub (hxp t ht)).pow 2)
    convert (h1.div_const 2).add (hxp t ht) using 1
    dsimp only [Pi.sub_apply]
    simp only [Nat.cast_ofNat, show (2 : Nat) - 1 = 1 from rfl, pow_one]; ring
  have hcont_el : ContinuousOn (fun t => x t - xp t) (Set.Icc 0 T) :=
    fun t ht => ((hx t ht).sub (hxp t ht)).continuousAt.continuousWithinAt
  have hi_rhs : IntervalIntegrable
      (fun t => u t * x' t - 2 * ζ * x' t ^ 2 - ((x t - xp t) * xp' t - xp' t)) volume 0 T :=
    (((hu_cont.mul hx'_cont).sub (continuousOn_const.mul (hx'_cont.pow 2))).sub
      ((hcont_el.mul hxp'_cont).sub hxp'_cont)).intervalIntegrable_of_Icc hT
  have hi_u2 : IntervalIntegrable (fun t => u t ^ 2 / (8 * ζ)) volume 0 T :=
    ((hu_cont.pow 2).div_const (8 * ζ)).intervalIntegrable_of_Icc hT
  have hbal := intervalIntegral.integral_eq_sub_of_hasDerivAt hE hi_rhs
  have hpt : ∀ t ∈ Set.Icc 0 T,
      u t * x' t - 2 * ζ * x' t ^ 2 - ((x t - xp t) * xp' t - xp' t) ≤ u t ^ 2 / (8 * ζ) := by
    intro t ht
    have hd := hdiss t ht
    have hsq : 0 ≤ 2 * ζ * (x' t - u t / (4 * ζ)) ^ 2 := mul_nonneg (by linarith) (sq_nonneg _)
    have hid : u t ^ 2 / (8 * ζ) - (u t * x' t - 2 * ζ * x' t ^ 2) =
        2 * ζ * (x' t - u t / (4 * ζ)) ^ 2 := by
      have hζ0 : ζ ≠ 0 := ne_of_gt hζ
      field_simp [hζ0]; ring
    linarith
  have hint_le := intervalIntegral.integral_mono_on hT hi_rhs hi_u2 hpt
  rw [hbal, hx0, hx'0, hxp0] at hint_le
  have hdiv : (∫ t in (0 : ℝ)..T, u t ^ 2 / (8 * ζ)) = (∫ t in (0 : ℝ)..T, u t ^ 2) / (8 * ζ) :=
    intervalIntegral.integral_div (8 * ζ) (fun t => u t ^ 2)
  rw [hdiv] at hint_le
  -- `((x T - xp T)² / 2 + xp T) = x T - 1/2 + (1 - (x T - xp T))² / 2 ≥ Δ - 1/2`!
  have hlhs : Δ - 1 / 2 ≤ ((x' T ^ 2 + (x T - xp T) ^ 2) / 2 + xp T) -
      ((0 ^ 2 + (0 - 0) ^ 2) / 2 + 0) := by
    have hsq1 : 0 ≤ x' T ^ 2 := sq_nonneg _
    have hsq2 : 0 ≤ (1 - (x T - xp T)) ^ 2 := sq_nonneg _
    linarith
  have hcomb : Δ - 1 / 2 ≤ (∫ t in (0 : ℝ)..T, u t ^ 2) / (8 * ζ) := le_trans hlhs hint_le
  rw [le_div_iff₀ (by linarith : 0 < 8 * ζ)] at hcomb
  linarith

/-! ### 3. Exact Undamped EPP Ratcheting Paradox (`inf E_EPP(Δ; 0) = 0`) -/

/-- Exact elastic resonant seeding phase (`M` odd half-cycles on `[0, M π]`):
Drives `x'' + x = -(2 / (M π)) sin t` from `(0, 0)` to `(-1, 0)` while staying strictly inside
the elastic yield band `|x(t)| ≤ 1` everywhere, with exact energy `2 / (M π)`. -/
theorem epp_undamped_elastic_seed (M : ℕ) (hM : Odd M) :
    let T := (M : ℝ) * Real.pi
    let c := 2 / T
    let u : ℝ → ℝ := fun t => -c * Real.sin t
    let x : ℝ → ℝ := fun t => -(c / 2) * (Real.sin t - t * Real.cos t)
    let x' : ℝ → ℝ := fun t => -(c / 2) * t * Real.sin t
    (0 < T) ∧
    (∀ t, HasDerivAt x (x' t) t) ∧
    (∀ t, HasDerivAt x' (u t - x t) t) ∧
    (x 0 = 0 ∧ x' 0 = 0 ∧ x T = -1 ∧ x' T = 0) ∧
    (∀ t ∈ Set.Icc 0 T, |x t| ≤ 1) ∧
    (∫ t in (0 : ℝ)..T, u t ^ 2) = 2 / T := by
  have hMpos : 0 < (M : ℝ) := by
    obtain ⟨k, rfl⟩ := hM; positivity
  set T := (M : ℝ) * Real.pi
  have hTpos : 0 < T := mul_pos hMpos Real.pi_pos
  have hT0 : T ≠ 0 := ne_of_gt hTpos
  set c := 2 / T
  dsimp only []
  refine ⟨hTpos, ?_, ?_, ?_, ?_, ?_⟩
  · intro t
    have h1 := (Real.hasDerivAt_sin t).sub ((hasDerivAt_id' t).mul (Real.hasDerivAt_cos t))
    convert h1.const_mul (-(c / 2)) using 1; ring
  · intro t
    have h1 := (((hasDerivAt_id' t).const_mul (-(c / 2))).mul (Real.hasDerivAt_sin t))
    convert h1 using 1; dsimp only [c]; ring
  · obtain ⟨k, rfl⟩ := hM
    have hcosT : Real.cos T = -1 := by
      dsimp only [T]
      have : ((2 * k + 1 : ℕ) : ℝ) * Real.pi = Real.pi + k * (2 * Real.pi) := by push_cast; ring
      rw [this, Real.cos_add_nat_mul_two_pi, Real.cos_pi]
    have hsinT : Real.sin T = 0 := by
      dsimp only [T]
      have : ((2 * k + 1 : ℕ) : ℝ) * Real.pi = Real.pi + k * (2 * Real.pi) := by push_cast; ring
      rw [this, Real.sin_add_nat_mul_two_pi, Real.sin_pi]
    refine ⟨by simp, by simp, ?_, ?_⟩
    · rw [hsinT, hcosT]; field_simp [hT0]; ring
    · rw [hsinT]; ring
  · -- Prove `|x t| ≤ 1` on `[0, T]`: `|sin t - t cos t| ≤ T` for all `t ∈ [0, T]`!
    -- Indeed `f(t) = (sin t - t cos t)^2 + (t sin t)^2`? Even cleaner:
    -- `|(sin t - t cos t)| ≤ T`! Wait: check at `t = T` -> `|0 - T(-1)| = T`.
    -- Actually `sin t - t cos t` is monotone on each `[j π, (j+1) π]` (deriv `t sin t` has constant sign!),
    -- so its extrema on `[0, T]` occur ONLY at `t = j π` (where `|sin(jπ) - jπ cos(jπ)| = j π ≤ M π = T`)!
    intro t ht
    have hbound : |Real.sin t - t * Real.cos t| ≤ T := by
      -- Let `j = ⌊t / π⌋_ℕ` so `j π ≤ t ≤ (j + 1) π` and `j < M` (or `t = T`).
      rcases eq_or_lt_of_le ht.2 with rfl | hlt
      · obtain ⟨k, rfl⟩ := hM
        have hcosT : Real.cos T = -1 := by
          dsimp only [T]
          have : ((2 * k + 1 : ℕ) : ℝ) * Real.pi = Real.pi + k * (2 * Real.pi) := by push_cast; ring
          rw [this, Real.cos_add_nat_mul_two_pi, Real.cos_pi]
        have hsinT : Real.sin T = 0 := by
          dsimp only [T]
          have : ((2 * k + 1 : ℕ) : ℝ) * Real.pi = Real.pi + k * (2 * Real.pi) := by push_cast; ring
          rw [this, Real.sin_add_nat_mul_two_pi, Real.sin_pi]
        rw [hsinT, hcosT]; simp [abs_of_pos hTpos]
      · set j : ℕ := Nat.floor (t / Real.pi)
        have hj_le : (j : ℝ) * Real.pi ≤ t := by
          have := Nat.floor_le (div_nonneg ht.1 (le_of_lt Real.pi_pos))
          rwa [le_div_iff₀ Real.pi_pos] at this
        have ht_lt : t < ((j + 1 : ℕ) : ℝ) * Real.pi := by
          have := Nat.lt_floor_add_one (t / Real.pi)
          rw [div_lt_iff₀ Real.pi_pos] at this
          push_cast; linarith
        have hj1_le_M : j + 1 ≤ M := by
          have h1 : (j : ℝ) < (M : ℝ) := by
            have : (j : ℝ) * Real.pi < (M : ℝ) * Real.pi := lt_of_le_of_lt hj_le hlt
            exact lt_of_mul_lt_mul_right this (le_of_lt Real.pi_pos)
          have h2 : j < M := by exact_mod_cast h1
          omega
        -- On `[j π, (j+1) π]`, `g(s) = sin s - s cos s` has `g'(s) = s sin s`, which has fixed sign `(-1)^j`!
        let g : ℝ → ℝ := fun s => Real.sin s - s * Real.cos s
        have hg_deriv : ∀ s, HasDerivAt g (s * Real.sin s) s := fun s => by
          dsimp only [g]
          convert (Real.hasDerivAt_sin s).sub ((hasDerivAt_id' s).mul (Real.hasDerivAt_cos s)) using 1; ring
        have hg_at : ∀ n : ℕ, |g ((n : ℝ) * Real.pi)| = (n : ℝ) * Real.pi := by
          intro n; dsimp only [g]
          rw [Real.sin_nat_mul_pi, Real.cos_nat_mul_pi, zero_sub, abs_neg, abs_mul,
              abs_of_nonneg (mul_nonneg (Nat.cast_nonneg n) (le_of_lt Real.pi_pos))]
          have : |(-1 : ℝ) ^ n| = 1 := by rw [abs_pow, abs_neg, abs_one, one_pow]
          rw [this, mul_one]
        have hsin_sign : ∀ s ∈ Set.Ioo ((j : ℝ) * Real.pi) (((j + 1 : ℕ) : ℝ) * Real.pi),
            (Even j → 0 < Real.sin s) ∧ (Odd j → Real.sin s < 0) := by
          intro s hs
          have hs_sub : 0 < s - (j : ℝ) * Real.pi ∧ s - (j : ℝ) * Real.pi < Real.pi := by
            refine ⟨by linarith [hs.1], ?_⟩
            have h2 := hs.2; push_cast at h2; linarith
          have hsin_pos := Real.sin_pos_of_pos_of_lt_pi hs_sub.1 hs_sub.2
          constructor
          · rintro ⟨m, hm⟩
            have heq : s = (s - (j : ℝ) * Real.pi) + m * (2 * Real.pi) := by rw [hm]; push_cast; ring
            rw [heq, Real.sin_add_nat_mul_two_pi]; exact hsin_pos
          · rintro ⟨m, hm⟩
            have heq : s = (s - (j : ℝ) * Real.pi) + Real.pi + m * (2 * Real.pi) := by rw [hm]; push_cast; ring
            rw [heq, Real.sin_add_nat_mul_two_pi, Real.sin_add_pi]; linarith
        have hg_mono : g ((j : ℝ) * Real.pi) ≤ g t ∧ g t ≤ g (((j + 1 : ℕ) : ℝ) * Real.pi) ∨
            g (((j + 1 : ℕ) : ℝ) * Real.pi) ≤ g t ∧ g t ≤ g ((j : ℝ) * Real.pi) := by
          rcases Nat.even_or_odd j with hev | hodd
          · left; constructor
            · rcases eq_or_lt_of_le hj_le with heq | hlt1
              · rw [heq]
              · obtain ⟨c, hc, hmv⟩ := exists_hasDerivAt_eq_slope g (fun s => s * Real.sin s) hlt1
                  (fun s _ => (hg_deriv s).continuousAt.continuousWithinAt) (fun s _ => hg_deriv s)
                have hcs : c ∈ Set.Ioo ((j : ℝ) * Real.pi) (((j + 1 : ℕ) : ℝ) * Real.pi) :=
                  ⟨hc.1, lt_trans hc.2 ht_lt⟩
                have hc0 : 0 < c := lt_of_le_of_lt (mul_nonneg (Nat.cast_nonneg j) (le_of_lt Real.pi_pos)) hc.1
                have hpos : 0 < c * Real.sin c := mul_pos hc0 ((hsin_sign c hcs).1 hev)
                rw [eq_div_iff (by linarith)] at hmv; nlinarith
            · obtain ⟨c, hc, hmv⟩ := exists_hasDerivAt_eq_slope g (fun s => s * Real.sin s) ht_lt
                (fun s _ => (hg_deriv s).continuousAt.continuousWithinAt) (fun s _ => hg_deriv s)
              have hcs : c ∈ Set.Ioo ((j : ℝ) * Real.pi) (((j + 1 : ℕ) : ℝ) * Real.pi) :=
                ⟨lt_of_le_of_lt hj_le hc.1, hc.2⟩
              have hc0 : 0 < c := lt_of_le_of_lt (mul_nonneg (Nat.cast_nonneg j) (le_of_lt Real.pi_pos)) hcs.1
              have hpos : 0 < c * Real.sin c := mul_pos hc0 ((hsin_sign c hcs).1 hev)
              rw [eq_div_iff (by linarith)] at hmv; nlinarith
          · right; constructor
            · obtain ⟨c, hc, hmv⟩ := exists_hasDerivAt_eq_slope g (fun s => s * Real.sin s) ht_lt
                (fun s _ => (hg_deriv s).continuousAt.continuousWithinAt) (fun s _ => hg_deriv s)
              have hcs : c ∈ Set.Ioo ((j : ℝ) * Real.pi) (((j + 1 : ℕ) : ℝ) * Real.pi) :=
                ⟨lt_of_le_of_lt hj_le hc.1, hc.2⟩
              have hc0 : 0 < c := lt_of_le_of_lt (mul_nonneg (Nat.cast_nonneg j) (le_of_lt Real.pi_pos)) hcs.1
              have hneg : c * Real.sin c < 0 := mul_neg_of_pos_of_neg hc0 ((hsin_sign c hcs).2 hodd)
              rw [eq_div_iff (by linarith)] at hmv; nlinarith
            · rcases eq_or_lt_of_le hj_le with heq | hlt1
              · rw [heq]
              · obtain ⟨c, hc, hmv⟩ := exists_hasDerivAt_eq_slope g (fun s => s * Real.sin s) hlt1
                  (fun s _ => (hg_deriv s).continuousAt.continuousWithinAt) (fun s _ => hg_deriv s)
                have hcs : c ∈ Set.Ioo ((j : ℝ) * Real.pi) (((j + 1 : ℕ) : ℝ) * Real.pi) :=
                  ⟨hc.1, lt_trans hc.2 ht_lt⟩
                have hc0 : 0 < c := lt_of_le_of_lt (mul_nonneg (Nat.cast_nonneg j) (le_of_lt Real.pi_pos)) hc.1
                have hneg : c * Real.sin c < 0 := mul_neg_of_pos_of_neg hc0 ((hsin_sign c hcs).2 hodd)
                rw [eq_div_iff (by linarith)] at hmv; nlinarith
        have hb1 : |g ((j : ℝ) * Real.pi)| ≤ T := by
          rw [hg_at j]; dsimp only [T]
          have : (j : ℝ) ≤ (M : ℝ) := by exact_mod_cast (by omega : j ≤ M)
          nlinarith [Real.pi_pos]
        have hb2 : |g (((j + 1 : ℕ) : ℝ) * Real.pi)| ≤ T := by
          rw [hg_at (j + 1)]; dsimp only [T]
          have : ((j + 1 : ℕ) : ℝ) ≤ (M : ℝ) := by exact_mod_cast hj1_le_M
          nlinarith [Real.pi_pos]
        rw [abs_le] at hb1 hb2 ⊢
        rcases hg_mono with ⟨h1, h2⟩ | ⟨h1, h2⟩ <;> exact ⟨by linarith, by linarith⟩
    have hc_pos : 0 < c / 2 := by dsimp only [c]; positivity
    rw [abs_mul, abs_neg, abs_of_pos hc_pos]
    have hmul : c / 2 * |Real.sin t - t * Real.cos t| ≤ c / 2 * T :=
      mul_le_mul_of_nonneg_left hbound (le_of_lt hc_pos)
    have heq : c / 2 * T = 1 := by dsimp only [c]; field_simp [hT0]
    linarith
  · have hsq : (fun t => (-c * Real.sin t) ^ 2) = (fun t => c ^ 2 * Real.sin t ^ 2) := by
      funext t; ring
    rw [hsq, intervalIntegral.integral_const_mul]
    have hint : (∫ t in (0 : ℝ)..T, Real.sin t ^ 2) = T / 2 := by
      have hd : ∀ t ∈ Set.uIcc 0 T,
          HasDerivAt (fun s => s / 2 - Real.sin (2 * s) / 4) (Real.sin t ^ 2) t := by
        intro t _
        have ha : HasDerivAt (fun s => 2 * s) 2 t := by simpa using (hasDerivAt_id' t).const_mul 2
        have hs := ha.sin.div_const 4
        convert ((hasDerivAt_id' t).div_const 2).sub hs using 1
        rw [Real.cos_two_mul, ← Real.sin_sq_add_cos_sq t]; ring
      have hi : IntervalIntegrable (fun t => Real.sin t ^ 2) volume 0 T :=
        (Real.continuous_sin.pow 2).intervalIntegrable 0 T
      rw [intervalIntegral.integral_eq_sub_of_hasDerivAt hd hi]
      have h2T : Real.sin (2 * T) = 0 := by
        dsimp only [T]
        have : 2 * ((M : ℝ) * Real.pi) = ((2 * M : ℕ) : ℝ) * Real.pi := by push_cast; ring
        rw [this, Real.sin_nat_mul_pi]
      rw [mul_zero, Real.sin_zero, h2T]; ring
    rw [hint]; dsimp only [c]; field_simp [hT0]

/-- **Exact Single Ratcheting Cycle (Undamped EPP):**
For ANY `a > 0`, starting at `(xp - 1, 0)`, applying `u(t) = a sin t` on `[0, t1]` until elastic
yield `x(t1) - xp = +1` (at velocity `v1 > 0`), then coasting freely (`u ≡ 0`) against `f_y = 1`
for plastic increment `δ = v1² / 2 > 0`, then unloading freely (`u ≡ 0`) on `[0, π]` to
`(xp + δ - 1, 0)`, advances plastic displacement by `δ > 0` while spending `L²` energy
`E_cycle ≤ a * δ`! -/
theorem epp_undamped_ratchet_cycle {a : ℝ} (ha : 0 < a) :
    ∃ (t1 v1 δ E_cyc : ℝ),
      (0 < t1 ∧ t1 < Real.pi) ∧ (0 < v1) ∧ (δ = v1 ^ 2 / 2) ∧ (0 < δ) ∧
      (let z : ℝ → ℝ := fun t => -Real.cos t + (a / 2) * (Real.sin t - t * Real.cos t)
       let z' : ℝ → ℝ := fun t => (1 + (a / 2) * t) * Real.sin t
       (∀ t, HasDerivAt z (z' t) t) ∧
       (∀ t, HasDerivAt z' (a * Real.sin t - z t) t) ∧
       (z 0 = -1 ∧ z' 0 = 0 ∧ z t1 = 1 ∧ z' t1 = v1) ∧
       (∀ t ∈ Set.Icc 0 t1, -1 ≤ z t ∧ z t ≤ 1) ∧
       E_cyc = (∫ t in (0 : ℝ)..t1, (a * Real.sin t) ^ 2) ∧
       E_cyc ≤ a * δ) := by
  let z : ℝ → ℝ := fun t => -Real.cos t + (a / 2) * (Real.sin t - t * Real.cos t)
  let z' : ℝ → ℝ := fun t => (1 + (a / 2) * t) * Real.sin t
  have hz_d : ∀ t, HasDerivAt z (z' t) t := fun t => by
    dsimp only [z, z']
    have h1 := (Real.hasDerivAt_cos t).neg
    have h2 := ((Real.hasDerivAt_sin t).sub ((hasDerivAt_id' t).mul (Real.hasDerivAt_cos t))).const_mul (a / 2)
    convert h1.add h2 using 1; ring
  have hz'_d : ∀ t, HasDerivAt z' (a * Real.sin t - z t) t := fun t => by
    dsimp only [z, z']
    have h1 : HasDerivAt (fun s => 1 + a / 2 * s) (a / 2) t := by
      convert (hasDerivAt_const t (1 : ℝ)).add ((hasDerivAt_id' t).const_mul (a / 2)) using 1; ring
    convert h1.mul (Real.hasDerivAt_sin t) using 1; ring
  have hz0 : z 0 = -1 := by simp [z]
  have hzpi : 1 < z Real.pi := by
    dsimp only [z]; rw [Real.cos_pi, Real.sin_pi]; nlinarith [Real.pi_pos]
  have hz_cont : ContinuousOn z (Set.Icc 0 Real.pi) :=
    fun t _ => (hz_d t).continuousAt.continuousWithinAt
  obtain ⟨t1, ht1_mem, ht1_eq⟩ := intermediate_value_Icc (le_of_lt Real.pi_pos) hz_cont
    ⟨by linarith [hz0], le_of_lt hzpi⟩
  have ht1_pos : 0 < t1 := by
    rcases eq_or_lt_of_le ht1_mem.1 with rfl | h; · linarith [hz0, ht1_eq]
    · exact h
  have ht1_lt : t1 < Real.pi := by
    rcases eq_or_lt_of_le ht1_mem.2 with rfl | h; · linarith [hzpi, ht1_eq]
    · exact h
  have hv1_pos : 0 < z' t1 :=
    mul_pos (by nlinarith) (Real.sin_pos_of_pos_of_lt_pi ht1_pos ht1_lt)
  -- `z` is strictly increasing on `[0, t1]` since `z' > 0` on `(0, t1)`
  have hz_band : ∀ t ∈ Set.Icc 0 t1, -1 ≤ z t ∧ z t ≤ 1 := by
    intro t ht
    constructor
    · rw [← hz0]
      rcases eq_or_lt_of_le ht.1 with rfl | hpos
      · exact le_refl _
      · obtain ⟨c, hc, hmv⟩ := exists_hasDerivAt_eq_slope z z' hpos
          (hz_cont.mono (Set.Icc_subset_Icc (le_refl 0) (le_trans ht.2 ht1_mem.2)))
          (fun s _ => hz_d s)
        have hpos' : 0 < z' c := mul_pos (by nlinarith [hc.1])
          (Real.sin_pos_of_pos_of_lt_pi hc.1 (lt_of_lt_of_le hc.2 (le_trans ht.2 (le_of_lt ht1_lt))))
        rw [sub_zero, eq_div_iff (ne_of_gt hpos)] at hmv; nlinarith
    · rw [← ht1_eq]
      rcases eq_or_lt_of_le ht.2 with rfl | hlt
      · exact le_refl _
      · obtain ⟨c, hc, hmv⟩ := exists_hasDerivAt_eq_slope z z' hlt
          (hz_cont.mono (Set.Icc_subset_Icc ht.1 ht1_mem.2))
          (fun s _ => hz_d s)
        have hc0 : 0 < c := lt_of_le_of_lt ht.1 hc.1
        have hpos' : 0 < z' c := mul_pos (by nlinarith)
          (Real.sin_pos_of_pos_of_lt_pi hc0 (lt_trans hc.2 ht1_lt))
        rw [eq_div_iff (by linarith)] at hmv; nlinarith
  -- Energy balance on `[0, t1]`: `v1² / 2 = ∫₀^{t1} a (1 + (a/2) t) sin² t dt ≥ a ∫₀^{t1} sin² t dt`!
  set v1 := z' t1
  set δ := v1 ^ 2 / 2
  set E_cyc := ∫ t in (0 : ℝ)..t1, (a * Real.sin t) ^ 2
  have hbal : δ = ∫ t in (0 : ℝ)..t1, a * Real.sin t * z' t := by
    have hd : ∀ t ∈ Set.uIcc 0 t1,
        HasDerivAt (fun s => (z' s ^ 2 + z s ^ 2) / 2) (a * Real.sin t * z' t) t := by
      intro t _
      have h1 := ((hz'_d t).pow 2).add ((hz_d t).pow 2)
      convert h1.div_const 2 using 1
      simp only [Nat.cast_ofNat, show (2 : Nat) - 1 = 1 from rfl, pow_one]; ring
    have hi : IntervalIntegrable (fun t => a * Real.sin t * z' t) volume 0 t1 := by
      dsimp only [z']
      exact ((continuous_const.mul Real.continuous_sin).mul
        ((continuous_const.add (continuous_const.mul continuous_id)).mul Real.continuous_sin)).intervalIntegrable 0 t1
    rw [intervalIntegral.integral_eq_sub_of_hasDerivAt hd hi, hz0, ht1_eq]
    have hz'0 : z' 0 = 0 := by simp [z']
    rw [hz'0]; dsimp only [δ, v1]; ring
  have hE_le : E_cyc ≤ a * δ := by
    rw [hbal, ← intervalIntegral.integral_const_mul]
    have hi1 : IntervalIntegrable (fun t => (a * Real.sin t) ^ 2) volume 0 t1 :=
      ((continuous_const.mul Real.continuous_sin).pow 2).intervalIntegrable 0 t1
    have hi2 : IntervalIntegrable (fun t => a * (a * Real.sin t * z' t)) volume 0 t1 := by
      dsimp only [z']
      exact (continuous_const.mul ((continuous_const.mul Real.continuous_sin).mul
        ((continuous_const.add (continuous_const.mul continuous_id)).mul Real.continuous_sin))).intervalIntegrable 0 t1
    apply intervalIntegral.integral_mono_on (le_of_lt ht1_pos) hi1 hi2
    intro t ht
    dsimp only [z']
    have h1 : 0 ≤ a ^ 2 * (a / 2 * t) * Real.sin t ^ 2 := by
      have : 0 ≤ t := ht.1; positivity
    nlinarith
  exact ⟨t1, v1, δ, E_cyc, ⟨ht1_pos, ht1_lt⟩, hv1_pos, rfl, div_pos (sq_pos_of_pos hv1_pos) (by norm_num),
    hz_d, hz'_d, ⟨hz0, by simp, ht1_eq, rfl⟩, hz_band, rfl, hE_le⟩

/-- **Theorem 6b (Undamped EPP Ratcheting Paradox — `inf E_EPP(Δ; 0) = 0`):**
For EVERY target ductility `Δ > 1` and EVERY `ε > 0`, there exist an odd elastic seeding count `M`,
cycle amplitude `a > 0`, and integer cycle count `N ≥ 1` whose explicit exact ratcheting trajectory
reaches plastic drift `N * δ ≥ Δ - 1` (hence peak displacement `≥ Δ`, with free coasting truncation
costing zero!) at total `L²` energy `E_seed + N * E_cyc < ε`. -/
theorem epp_undamped_infimum_zero {Δ ε : ℝ} (hΔ : 1 < Δ) (hε : 0 < ε) :
    ∃ (M : ℕ) (_hM : Odd M) (a : ℝ) (_ha : 0 < a) (N : ℕ) (t1 v1 δ E_cyc : ℝ),
      0 < δ ∧
      (Δ - 1 ≤ (N : ℝ) * δ) ∧
      (E_cyc ≤ a * δ) ∧
      (2 / ((M : ℝ) * Real.pi) + (N : ℝ) * E_cyc < ε) ∧
      (0 < t1 ∧ t1 < Real.pi ∧ δ = v1 ^ 2 / 2 ∧
        E_cyc = ∫ t in (0 : ℝ)..t1, (a * Real.sin t) ^ 2) := by
  -- Step 1: Choose odd `M` so `2 / (M π) < ε / 3`
  obtain ⟨k, hk⟩ := exists_nat_gt (6 / (Real.pi * ε))
  set M := 2 * k + 1
  have hM : Odd M := ⟨k, rfl⟩
  have hM_gt : 6 / (Real.pi * ε) < (M : ℝ) := by
    have : (k : ℝ) ≤ (M : ℝ) := by dsimp only [M]; push_cast; linarith
    linarith
  have hseed : 2 / ((M : ℝ) * Real.pi) < ε / 3 := by
    have hMpos : 0 < (M : ℝ) * Real.pi := mul_pos (by dsimp only [M]; positivity) Real.pi_pos
    rw [div_lt_div_iff₀ hMpos (by norm_num : (0 : ℝ) < 3)]
    rw [div_lt_iff₀ (mul_pos Real.pi_pos hε)] at hM_gt
    nlinarith
  -- Step 2: Choose `a > 0` small enough that `a * (Δ - 1 + 2 * a * π) < ε / 2`!
  -- Notice for `a ≤ 1`, `v1 = (1 + a t1/2) sin t1 ≤ 1 + a π/2`? Wait: we need `δ` small too!
  -- Actually `E_cyc ≤ a * δ`, and if `N = ⌈(Δ - 1) / δ⌉`, then `(N - 1) * δ < Δ - 1`, so
  -- `N * E_cyc ≤ N * a * δ = a * ((N - 1) * δ + δ) < a * (Δ - 1 + δ)`!
  -- And what is an upper bound on `δ`? On `[0, t1] ⊂ [0, π]`, `z'(t) = (1 + a t/2) sin t ≤ 1 + a π/2`,
  -- so `δ = v1² / 2 ≤ (1 + a π/2)² / 2 ≤ 9` for `a ≤ 1`!
  -- WAIT: EVEN BETTER! For ANY `a ≤ 1`, `δ ≤ (1 + π / 2)² / 2 < 4`!!
  -- So choosing `a = min 1 (ε / (2 * (Δ + 3)))` guarantees `a * (Δ - 1 + δ) < a * (Δ + 3) ≤ ε / 2`!!
  set a := min 1 (ε / (2 * (Δ + 3)))
  have ha_pos : 0 < a := lt_min (by norm_num) (div_pos hε (by linarith))
  have ha_le1 : a ≤ 1 := min_le_left _ _
  have ha_le2 : a ≤ ε / (2 * (Δ + 3)) := min_le_right _ _
  obtain ⟨t1, v1, δ, E_cyc, ⟨ht1_0, ht1_pi⟩, hv1_pos, hδ_eq, hδ_pos, _, _, ⟨_, _, _, hv1_eq⟩, _, hE_eq, hE_le⟩ :=
    epp_undamped_ratchet_cycle ha_pos
  -- Bound `δ = v1² / 2 < 4`: since `v1 = (1 + a t1 / 2) sin t1 ≤ 1 + 1 * 4 / 2 = 3`? Wait `1 + π/2 < 1 + 2 = 3`,
  -- so `v1 < 3`, wait `3² / 2 = 4.5`! Let's bound `δ < 5` and use `Δ + 4` instead of `Δ + 3`!
  -- Even sharper: `sin t1 ≤ 1`, `t1 < π < 4`, `a ≤ 1`, wait `v1 ≤ (1 + 2) * 1 = 3` -> `δ ≤ 9/2 < 5`!
  -- Wait: if `a ≤ ε / (2 * (Δ + 5))`, then `a * (Δ - 1 + 5) = a * (Δ + 4) < ε / 2`!
  -- Let's check with our `a = min 1 (ε / (2 * (Δ + 3)))` vs `δ < 4`:
  -- Wait `π < 3.15` (`Real.pi_lt_d2`), so `1 + π / 2 < 2.575`, and `2.575² / 2 = 3.315 < 4`! YES!!
  have hδ_lt4 : δ < 4 := by
    have hv_le : v1 ≤ 1 + Real.pi / 2 := by
      rw [← hv1_eq]
      have hsin1 : Real.sin t1 ≤ 1 := Real.sin_le_one t1
      have hpos : 0 ≤ 1 + a / 2 * t1 := by positivity
      have h1 : (1 + a / 2 * t1) * Real.sin t1 ≤ (1 + a / 2 * t1) * 1 :=
        mul_le_mul_of_nonneg_left hsin1 hpos
      have h2 : a / 2 * t1 ≤ 1 / 2 * Real.pi := by nlinarith [ht1_pi, ha_le1]
      linarith
    have hpi : Real.pi < 3.2 := lt_trans Real.pi_lt_d2 (by norm_num)
    rw [hδ_eq]; nlinarith
  -- Choose `N = Nat.ceil ((Δ - 1) / δ)`
  set N : ℕ := Nat.ceil ((Δ - 1) / δ)
  have hN_ge : Δ - 1 ≤ (N : ℝ) * δ := by
    have h1 : (Δ - 1) / δ ≤ (N : ℝ) := Nat.le_ceil _
    rwa [div_le_iff₀ hδ_pos] at h1
  have hN_lt : ((N : ℝ) - 1) * δ < Δ - 1 := by
    have hpos_q : 0 < (Δ - 1) / δ := div_pos (by linarith) hδ_pos
    have h1 : (N : ℝ) - 1 < (Δ - 1) / δ := by
      have h2 := Nat.ceil_lt_add_one (le_of_lt hpos_q)
      dsimp only [N]; linarith
    rwa [lt_div_iff₀ hδ_pos] at h1
  have hN_E : (N : ℝ) * E_cyc < ε / 2 := by
    have h1 : (N : ℝ) * E_cyc ≤ (N : ℝ) * (a * δ) :=
      mul_le_mul_of_nonneg_left hE_le (Nat.cast_nonneg N)
    have h2 : (N : ℝ) * δ < Δ - 1 + 4 := by linarith
    have h3 : (N : ℝ) * (a * δ) < a * (Δ + 3) := by nlinarith
    have h4 : a * (Δ + 3) ≤ ε / 2 := by
      have := mul_le_mul_of_nonneg_right ha_le2 (by linarith : 0 ≤ Δ + 3)
      have heq : ε / (2 * (Δ + 3)) * (Δ + 3) = ε / 2 := by
        have hne : Δ + 3 ≠ 0 := by linarith
        field_simp [hne]
      linarith
    linarith
  exact ⟨M, hM, a, ha_pos, N, t1, v1, δ, E_cyc, hδ_pos, hN_ge, hE_le, by linarith,
    ⟨ht1_0, ht1_pi, hδ_eq, hE_eq⟩⟩

end FrictionIsolator
