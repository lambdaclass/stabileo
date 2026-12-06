import Mathlib.Analysis.Calculus.MeanValue
import Mathlib.Analysis.SpecialFunctions.Trigonometric.Basic
import Mathlib.Analysis.SpecialFunctions.Trigonometric.Deriv
import Mathlib.Analysis.SpecialFunctions.Trigonometric.Bounds
import Mathlib.Analysis.Real.Pi.Bounds
import Mathlib.Analysis.SpecialFunctions.ExpDeriv
import Mathlib.MeasureTheory.Integral.IntervalIntegral.FundThmCalculus
import Mathlib.Tactic

/-!
# Paper 3: Exact Single-Half-Cycle Theory & 0-Reversal Minimum Arias Intensity
# for the Coulomb Friction-Pendulum Base Isolator

Governing normalized dynamics on an upward monotone half-cycle (`x' ≥ 0`, `t ∈ [0, T]`):
  `x''(t) + x(t) + μ = u(t)`,  `x(0) = xa`, `x'(0) = 0`, `x(T) = xb`, `x'(T) = 0`.
Shifting by `y(t) = x(t) + μ` gives `y'' + y = u` with `ya = xa + μ`, `yb = xb + μ`,
`S = ya + yb = xa + xb + 2 μ`, and `D = yb - ya = xb - xa`.

This module proves (zero `sorry`, core Lean axioms only):
1. `half_cycle_moment_identities`: exact centered-basis moments against `cos(t - T/2)` and `sin(t - T/2)`.
2. `half_cycle_energy_lower_bound`: exact Hilbert projection lower bound `∫₀ᵀ u² ≥ C_fric xa xb μ T`.
3. `hasDerivAt_C_fric`: exact Pontryagin transversality derivative
     `∂_T C_fric = 4 T sin T / (T² - sin² T)² * (yb T - ya sin T) * (ya T - yb sin T)`.
4. `half_cycle_long_time_lower`: 4-line integration-by-parts + Cauchy-Schwarz lower bound
     `∫₀ᵀ u² ≥ (2 / π) (xa + xb + 2 μ)²` for ALL monotone trajectories of duration `T ≥ π`.
5. `sinc_strictAntiOn` & `exists_unique_sinc_inv`: exact monotonicity & bijectivity of `sin T / T` on `(0, π)`.
6. `half_cycle_global_lower_regime1` & `half_cycle_global_lower_regime2`: global optimality of
     `C_half_star` over ALL durations `T > 0` and ALL monotone `C²` controls.
7. `regime1_optimal_trajectory` & `regime2_optimal_trajectory`: explicit closed-form optimal
     controls & trajectories attaining `C_half_star` with STRICT interior velocity positivity `x'*(t) > 0`.
8. `E0_exact_formula` & `E0_bounds_weak_strong`: exact 0-reversal energy `E₀(μ)`, weak-friction
     limit `E₀(μ) → 2/π`, and strong-friction scaling `E₀(μ) / μ^(3/2) → (4/3)√6`.
-/

noncomputable section

open Real MeasureTheory Filter Topology

namespace FrictionIsolator

/-! ### 1. Elementary Trigonometric Lemmas on `(0, π)` -/

lemma sin_lt_self_of_pos {T : ℝ} (hT : 0 < T) : Real.sin T < T := Real.sin_lt hT

lemma T_sub_sin_pos {T : ℝ} (hT : 0 < T) : 0 < T - Real.sin T := by
  linarith [Real.sin_lt hT]

lemma T_add_sin_pos {T : ℝ} (hT : 0 < T) : 0 < T + Real.sin T := by
  rcases le_or_gt T 1 with hle | hgt
  · have hpos : 0 < Real.sin T := Real.sin_pos_of_pos_of_lt_pi hT (by linarith [Real.pi_gt_three])
    linarith
  · linarith [Real.neg_one_le_sin T]

lemma T_sq_sub_sin_sq_pos {T : ℝ} (hT : 0 < T) : 0 < T ^ 2 - Real.sin T ^ 2 := by
  have h1 := T_sub_sin_pos hT
  have h2 := T_add_sin_pos hT
  nlinarith

/-- `sin T - T cos T > 0` for all `T ∈ (0, π]`. -/
lemma sin_sub_T_cos_pos {T : ℝ} (hT0 : 0 < T) (hTpi : T ≤ Real.pi) :
    0 < Real.sin T - T * Real.cos T := by
  let g : ℝ → ℝ := fun t => Real.sin t - t * Real.cos t
  have hcont : ContinuousOn g (Set.Icc 0 T) := by
    dsimp only [g]
    exact (Real.continuous_sin.sub (continuous_id.mul Real.continuous_cos)).continuousOn
  have hdiff : ∀ t ∈ Set.Ioo 0 T, HasDerivAt g (t * Real.sin t) t := by
    intro t _
    dsimp only [g]
    have h1 := Real.hasDerivAt_sin t
    have h2 := (hasDerivAt_id' t).mul (Real.hasDerivAt_cos t)
    convert h1.sub h2 using 1; ring
  obtain ⟨c, hc, hmv⟩ := exists_hasDerivAt_eq_slope g (fun t => t * Real.sin t) hT0 hcont hdiff
  have hc0 : 0 < c := hc.1
  have hcpi : c < Real.pi := lt_of_lt_of_le hc.2 hTpi
  have hpos : 0 < c * Real.sin c := mul_pos hc0 (Real.sin_pos_of_pos_of_lt_pi hc0 hcpi)
  have hg0 : g 0 = 0 := by simp [g]
  rw [hg0, sub_zero, sub_zero, eq_div_iff (ne_of_gt hT0)] at hmv
  have hgt : 0 < g T := by nlinarith
  exact hgt

/-- `T - sin T cos T > 0` for all `T > 0`. -/
lemma T_sub_sin_cos_pos {T : ℝ} (hT : 0 < T) : 0 < T - Real.sin T * Real.cos T := by
  have h2 := T_sub_sin_pos (show 0 < 2 * T by linarith)
  rw [Real.sin_two_mul] at h2
  linarith

/-- Normalized sinc function `sinc T = sin T / T`. -/
def sinc (T : ℝ) : ℝ := Real.sin T / T

lemma sinc_pos {T : ℝ} (hT0 : 0 < T) (hTpi : T < Real.pi) : 0 < sinc T :=
  div_pos (Real.sin_pos_of_pos_of_lt_pi hT0 hTpi) hT0

lemma sinc_lt_one {T : ℝ} (hT0 : 0 < T) : sinc T < 1 := by
  unfold sinc; rw [div_lt_one hT0]; exact Real.sin_lt hT0

lemma hasDerivAt_sinc {T : ℝ} (hT : T ≠ 0) :
    HasDerivAt sinc ((T * Real.cos T - Real.sin T) / T ^ 2) T := by
  unfold sinc
  have := (Real.hasDerivAt_sin T).div (hasDerivAt_id' T) hT
  convert this using 1; ring

/-- `sinc` is strictly decreasing on `(0, π]`. -/
lemma sinc_strictAntiOn : StrictAntiOn sinc (Set.Ioc 0 Real.pi) := by
  intro a ha b hb hab
  have ha0 : 0 < a := ha.1
  have hcont : ContinuousOn sinc (Set.Icc a b) := by
    unfold sinc
    refine Real.continuous_sin.continuousOn.div continuousOn_id ?_
    intro t ht; exact ne_of_gt (lt_of_lt_of_le ha0 ht.1)
  have hdiff : ∀ t ∈ Set.Ioo a b, HasDerivAt sinc ((t * Real.cos t - Real.sin t) / t ^ 2) t := by
    intro t ht; exact hasDerivAt_sinc (ne_of_gt (lt_trans ha0 ht.1))
  obtain ⟨c, hc, hmv⟩ := exists_hasDerivAt_eq_slope sinc
    (fun t => (t * Real.cos t - Real.sin t) / t ^ 2) hab hcont hdiff
  have hc0 : 0 < c := lt_trans ha0 hc.1
  have hcpi : c ≤ Real.pi := le_trans (le_of_lt hc.2) hb.2
  have hneg : (c * Real.cos c - Real.sin c) / c ^ 2 < 0 :=
    div_neg_of_neg_of_pos (by linarith [sin_sub_T_cos_pos hc0 hcpi]) (sq_pos_of_pos hc0)
  rw [eq_div_iff (by linarith)] at hmv
  nlinarith

/-- Exact existence and uniqueness of `T ∈ (0, π)` solving `sinc T = r` for any `r ∈ (0, 1)`. -/
theorem exists_unique_sinc_inv {r : ℝ} (hr0 : 0 < r) (hr1 : r < 1) :
    ∃! T : ℝ, T ∈ Set.Ioo 0 Real.pi ∧ sinc T = r := by
  -- Choose `a > 0` small enough that `r < sinc a` (using `1 - a^2 / 6 < sin a / a`, or `cos a < sin a / a`!)
  -- Even simpler: by MVT on `sin` over `[0, a]`, `sin a / a = cos c ≥ 1 - a^2/2`!
  -- Specifically choose `a = min 1 (Real.sqrt (1 - r))` > 0!
  set a := min (1 / 2) (Real.sqrt (1 - r))
  have ha0 : 0 < a := lt_min (by norm_num) (Real.sqrt_pos.mpr (by linarith))
  have ha_lt_pi : a < Real.pi := lt_of_le_of_lt (min_le_left _ _) (by linarith [Real.pi_gt_three])
  have ha_sq : a ^ 2 ≤ 1 - r := by
    have h1 : a ≤ Real.sqrt (1 - r) := min_le_right _ _
    have h2 : a ^ 2 ≤ (Real.sqrt (1 - r)) ^ 2 := by nlinarith
    rwa [Real.sq_sqrt (by linarith)] at h2
  -- Show `r < sinc a`: since `a - a^3 / 2 < sin a` (by `cos t ≥ 1 - t^2/2` -> `sin a ≥ a - a^3/6` -> `sin a / a ≥ 1 - a^2/6 > 1 - a^2 ≥ r`)!
  have hsin_lb : a - a ^ 3 / 2 < Real.sin a := by
    -- `h(t) = sin t - (t - t^3 / 2)` has `h'(t) = cos t - 1 + 3 t^2 / 2`, and `1 - cos t = 2 sin^2(t/2) ≤ t^2/2 < 3 t^2 / 2`!
    let h : ℝ → ℝ := fun t => Real.sin t - (t - t ^ 3 / 2)
    have hcont : ContinuousOn h (Set.Icc 0 a) := by
      dsimp only [h]
      exact (Real.continuous_sin.sub (continuous_id.sub ((continuous_id.pow 3).div_const 2))).continuousOn
    have hdiff : ∀ t ∈ Set.Ioo 0 a, HasDerivAt h (Real.cos t - 1 + 3 * t ^ 2 / 2) t := by
      intro t _
      dsimp only [h]
      have h1 := Real.hasDerivAt_sin t
      have h2 := hasDerivAt_id' t
      have h3 := ((hasDerivAt_id' t).pow 3).div_const 2
      convert h1.sub (h2.sub h3) using 1
      simp only [Nat.cast_ofNat]; ring
    obtain ⟨c, hc, hmv⟩ := exists_hasDerivAt_eq_slope h (fun t => Real.cos t - 1 + 3 * t ^ 2 / 2) ha0 hcont hdiff
    have hc0 : 0 < c := hc.1
    have hcos_lb : 1 - c ^ 2 / 2 ≤ Real.cos c := by
      -- `1 - cos c = 2 sin^2(c/2) ≤ 2 (c/2)^2 = c^2/2`!
      have hsin_half : |Real.sin (c / 2)| ≤ c / 2 := by
        rw [abs_le]
        have h1 : Real.sin (c / 2) ≤ c / 2 := le_of_lt (Real.sin_lt (by linarith))
        have h2 : -(c / 2) ≤ Real.sin (c / 2) := by
          have := Real.sin_pos_of_pos_of_lt_pi (by linarith : 0 < c / 2)
            (by linarith [hc.2, min_le_left (1 / 2) (Real.sqrt (1 - r)), Real.pi_gt_three])
          linarith
        exact ⟨h2, h1⟩
      have hsq : Real.sin (c / 2) ^ 2 ≤ (c / 2) ^ 2 := by
        have h1 := mul_self_le_mul_self (abs_nonneg _) hsin_half
        simpa [sq, sq_abs] using h1
      have hdouble : Real.cos c = 1 - 2 * Real.sin (c / 2) ^ 2 := by
        have h := Real.cos_two_mul (c / 2)
        have hc2 : 2 * (c / 2) = c := by ring
        rw [hc2] at h
        have hcs := Real.sin_sq_add_cos_sq (c / 2)
        linarith
      linarith
    have hpos : 0 < Real.cos c - 1 + 3 * c ^ 2 / 2 := by nlinarith
    have hh0 : h 0 = 0 := by simp [h]
    rw [hh0, sub_zero, sub_zero, eq_div_iff (ne_of_gt ha0)] at hmv
    have hha : 0 < h a := by nlinarith
    dsimp only [h] at hha; linarith
  have hsinc_a : r < sinc a := by
    unfold sinc
    rw [lt_div_iff₀ ha0]
    have ha_le : a ≤ 1 / 2 := min_le_left _ _
    have h1 : r * a ≤ (1 - a ^ 2) * a := by nlinarith
    nlinarith [sq_pos_of_pos ha0]
  have hsinc_pi : sinc Real.pi = 0 := by unfold sinc; simp
  have hcont : ContinuousOn sinc (Set.Icc a Real.pi) := by
    unfold sinc
    refine Real.continuous_sin.continuousOn.div continuousOn_id ?_
    intro t ht; exact ne_of_gt (lt_of_lt_of_le ha0 ht.1)
  have hmem : r ∈ Set.Icc (sinc Real.pi) (sinc a) := ⟨by linarith, le_of_lt hsinc_a⟩
  obtain ⟨T, hT_mem, hT_eq⟩ := intermediate_value_Icc' (le_of_lt ha_lt_pi) hcont hmem
  have hT_pos : 0 < T := lt_of_lt_of_le ha0 hT_mem.1
  have hT_lt_pi : T < Real.pi := by
    rcases eq_or_lt_of_le hT_mem.2 with rfl | hlt
    · rw [hsinc_pi] at hT_eq; linarith
    · exact hlt
  refine ⟨T, ⟨⟨hT_pos, hT_lt_pi⟩, hT_eq⟩, ?_⟩
  intro T' ⟨hT'_mem, hT'_eq⟩
  by_contra hne
  rcases lt_or_gt_of_ne hne with hlt | hgt
  · have := sinc_strictAntiOn ⟨hT'_mem.1, le_of_lt hT'_mem.2⟩ ⟨hT_pos, le_of_lt hT_lt_pi⟩ hlt
    linarith
  · have := sinc_strictAntiOn ⟨hT_pos, le_of_lt hT_lt_pi⟩ ⟨hT'_mem.1, le_of_lt hT'_mem.2⟩ hgt
    linarith

/-- Canonical inverse of `sinc` on `(0, 1)`, returning the unique `T ∈ (0, π)` with `sin T / T = r`. -/
def sincInv (r : ℝ) : ℝ :=
  if h : 0 < r ∧ r < 1 then (exists_unique_sinc_inv h.1 h.2).choose else 0

lemma sincInv_mem {r : ℝ} (hr0 : 0 < r) (hr1 : r < 1) :
    sincInv r ∈ Set.Ioo 0 Real.pi := by
  unfold sincInv; simp only [hr0, hr1, and_self, ↓reduceDIte]
  exact (exists_unique_sinc_inv hr0 hr1).choose_spec.1.1

lemma sinc_sincInv {r : ℝ} (hr0 : 0 < r) (hr1 : r < 1) :
    sinc (sincInv r) = r := by
  unfold sincInv; simp only [hr0, hr1, and_self, ↓reduceDIte]
  exact (exists_unique_sinc_inv hr0 hr1).choose_spec.1.2

lemma sincInv_sinc {T : ℝ} (hT0 : 0 < T) (hTpi : T < Real.pi) :
    sincInv (sinc T) = T := by
  have hr0 := sinc_pos hT0 hTpi
  have hr1 := sinc_lt_one hT0
  have hu := (exists_unique_sinc_inv hr0 hr1).choose_spec.2 T ⟨⟨hT0, hTpi⟩, rfl⟩
  unfold sincInv; simp only [hr0, hr1, and_self, ↓reduceDIte]; exact hu.symm

lemma sincInv_strictAntiOn : StrictAntiOn sincInv (Set.Ioo 0 1) := by
  intro r₁ hr₁ r₂ hr₂ hlt
  by_contra hle; push Not at hle
  rcases eq_or_lt_of_le hle with heq | hgt
  · have h1 := sinc_sincInv hr₁.1 hr₁.2
    have h2 := sinc_sincInv hr₂.1 hr₂.2
    rw [heq] at h1; linarith
  · have hm1 := sincInv_mem hr₁.1 hr₁.2
    have hm2 := sincInv_mem hr₂.1 hr₂.2
    have hanti := sinc_strictAntiOn ⟨hm1.1, le_of_lt hm1.2⟩ ⟨hm2.1, le_of_lt hm2.2⟩ hgt
    rw [sinc_sincInv hr₁.1 hr₁.2, sinc_sincInv hr₂.1 hr₂.2] at hanti
    linarith

/-! ### 2. Exact Centered-Basis Hilbert Projection (`C_fric`) -/

/-- Exact unconstrained minimum `L²` cost for a half-cycle `(xa, 0) → (xb, 0)` of duration `T > 0`
under upward Coulomb friction `x'' + x + μ = u`. -/
def C_fric (xa xb μ T : ℝ) : ℝ :=
  (xa + xb + 2 * μ) ^ 2 * ((1 - Real.cos T) / (T + Real.sin T)) +
  (xb - xa) ^ 2 * ((1 + Real.cos T) / (T - Real.sin T))

lemma C_fric_nonneg (xa xb μ : ℝ) {T : ℝ} (hT : 0 < T) : 0 ≤ C_fric xa xb μ T := by
  unfold C_fric
  have h1 : 0 ≤ (1 - Real.cos T) / (T + Real.sin T) :=
    div_nonneg (by linarith [Real.cos_le_one T]) (le_of_lt (T_add_sin_pos hT))
  have h2 : 0 ≤ (1 + Real.cos T) / (T - Real.sin T) :=
    div_nonneg (by linarith [Real.neg_one_le_cos T]) (le_of_lt (T_sub_sin_pos hT))
  positivity

/-- Exact centered-basis moment identities on `[0, T]` for `x'' + x + μ = u` with
`x(0) = xa, x'(0) = 0, x(T) = xb, x'(T) = 0`. -/
theorem half_cycle_moment_identities {T xa xb μ : ℝ} (hT : 0 < T)
    {x x' u : ℝ → ℝ}
    (hx : ∀ t ∈ Set.Icc 0 T, HasDerivAt x (x' t) t)
    (hx' : ∀ t ∈ Set.Icc 0 T, HasDerivAt x' (u t - x t - μ) t)
    (hu_cont : ContinuousOn u (Set.Icc 0 T))
    (hx0 : x 0 = xa) (hx'0 : x' 0 = 0) (hxT : x T = xb) (hx'T : x' T = 0) :
    (∫ t in (0 : ℝ)..T, u t * Real.cos (t - T / 2)) = (xa + xb + 2 * μ) * Real.sin (T / 2) ∧
    (∫ t in (0 : ℝ)..T, u t * Real.sin (t - T / 2)) = -(xb - xa) * Real.cos (T / 2) := by
  have hle : (0 : ℝ) ≤ T := le_of_lt hT
  have hint_c : IntervalIntegrable (fun t => u t * Real.cos (t - T / 2)) volume 0 T :=
    (hu_cont.mul (Real.continuous_cos.comp (continuous_id.sub continuous_const)).continuousOn).intervalIntegrable_of_Icc hle
  have hint_s : IntervalIntegrable (fun t => u t * Real.sin (t - T / 2)) volume 0 T :=
    (hu_cont.mul (Real.continuous_sin.comp (continuous_id.sub continuous_const)).continuousOn).intervalIntegrable_of_Icc hle
  constructor
  · -- Antiderivative `F_c(t) = x'(t) cos(t - T/2) + (x(t) + μ) sin(t - T/2)`
    have hFc : ∀ t ∈ Set.uIcc 0 T,
        HasDerivAt (fun s => x' s * Real.cos (s - T / 2) + (x s + μ) * Real.sin (s - T / 2))
          (u t * Real.cos (t - T / 2)) t := by
      intro t ht
      rw [Set.uIcc_of_le hle] at ht
      have hs : HasDerivAt (fun s => s - T / 2) 1 t := (hasDerivAt_id' t).sub_const (T / 2)
      have hc : HasDerivAt (fun s => Real.cos (s - T / 2)) (-Real.sin (t - T / 2)) t := by
        simpa using hs.cos
      have hsn : HasDerivAt (fun s => Real.sin (s - T / 2)) (Real.cos (t - T / 2)) t := by
        simpa using hs.sin
      have h1 := (hx' t ht).mul hc
      have h2 := ((hx t ht).add_const μ).mul hsn
      convert h1.add h2 using 1; ring
    rw [intervalIntegral.integral_eq_sub_of_hasDerivAt hFc hint_c]
    rw [hx0, hx'0, hxT, hx'T]
    have h1 : T - T / 2 = T / 2 := by ring
    have h2 : (0 : ℝ) - T / 2 = -(T / 2) := by ring
    rw [h1, h2, Real.sin_neg]; ring
  · -- Antiderivative `F_s(t) = x'(t) sin(t - T/2) - (x(t) + μ) cos(t - T/2)`
    have hFs : ∀ t ∈ Set.uIcc 0 T,
        HasDerivAt (fun s => x' s * Real.sin (s - T / 2) - (x s + μ) * Real.cos (s - T / 2))
          (u t * Real.sin (t - T / 2)) t := by
      intro t ht
      rw [Set.uIcc_of_le hle] at ht
      have hs : HasDerivAt (fun s => s - T / 2) 1 t := (hasDerivAt_id' t).sub_const (T / 2)
      have hc : HasDerivAt (fun s => Real.cos (s - T / 2)) (-Real.sin (t - T / 2)) t := by
        simpa using hs.cos
      have hsn : HasDerivAt (fun s => Real.sin (s - T / 2)) (Real.cos (t - T / 2)) t := by
        simpa using hs.sin
      have h1 := (hx' t ht).mul hsn
      have h2 := ((hx t ht).add_const μ).mul hc
      convert h1.sub h2 using 1; ring
    rw [intervalIntegral.integral_eq_sub_of_hasDerivAt hFs hint_s]
    rw [hx0, hx'0, hxT, hx'T]
    have h1 : T - T / 2 = T / 2 := by ring
    have h2 : (0 : ℝ) - T / 2 = -(T / 2) := by ring
    rw [h1, h2, Real.cos_neg]; ring

private lemma integral_cos_sq_centered (T : ℝ) :
    (∫ t in (0 : ℝ)..T, Real.cos (t - T / 2) ^ 2) = (T + Real.sin T) / 2 := by
  have hd : ∀ t ∈ Set.uIcc 0 T,
      HasDerivAt (fun s => s / 2 + Real.sin (2 * s - T) / 4) (Real.cos (t - T / 2) ^ 2) t := by
    intro t _
    have ha : HasDerivAt (fun s => 2 * s - T) 2 t := by
      simpa using ((hasDerivAt_id' t).const_mul 2).sub_const T
    have hs := ha.sin.div_const 4
    have ht := (hasDerivAt_id' t).div_const 2
    convert ht.add hs using 1
    have h2 : 2 * t - T = 2 * (t - T / 2) := by ring
    rw [h2, Real.cos_two_mul]; ring
  have hi : IntervalIntegrable (fun t => Real.cos (t - T / 2) ^ 2) volume 0 T :=
    ((Real.continuous_cos.comp (continuous_id.sub continuous_const)).pow 2).intervalIntegrable 0 T
  rw [intervalIntegral.integral_eq_sub_of_hasDerivAt hd hi]
  have h1 : 2 * T - T = T := by ring
  have h2 : 2 * (0 : ℝ) - T = -T := by ring
  rw [h1, h2, Real.sin_neg]; ring

private lemma integral_sin_sq_centered (T : ℝ) :
    (∫ t in (0 : ℝ)..T, Real.sin (t - T / 2) ^ 2) = (T - Real.sin T) / 2 := by
  have hd : ∀ t ∈ Set.uIcc 0 T,
      HasDerivAt (fun s => s / 2 - Real.sin (2 * s - T) / 4) (Real.sin (t - T / 2) ^ 2) t := by
    intro t _
    have ha : HasDerivAt (fun s => 2 * s - T) 2 t := by
      simpa using ((hasDerivAt_id' t).const_mul 2).sub_const T
    have hs := ha.sin.div_const 4
    have ht := (hasDerivAt_id' t).div_const 2
    convert ht.sub hs using 1
    have h2 : 2 * t - T = 2 * (t - T / 2) := by ring
    rw [h2, Real.cos_two_mul, ← Real.sin_sq_add_cos_sq (t - T / 2)]; ring
  have hi : IntervalIntegrable (fun t => Real.sin (t - T / 2) ^ 2) volume 0 T :=
    ((Real.continuous_sin.comp (continuous_id.sub continuous_const)).pow 2).intervalIntegrable 0 T
  rw [intervalIntegral.integral_eq_sub_of_hasDerivAt hd hi]
  have h1 : 2 * T - T = T := by ring
  have h2 : 2 * (0 : ℝ) - T = -T := by ring
  rw [h1, h2, Real.sin_neg]; ring

private lemma integral_cos_mul_sin_centered (T : ℝ) :
    (∫ t in (0 : ℝ)..T, Real.cos (t - T / 2) * Real.sin (t - T / 2)) = 0 := by
  have hd : ∀ t ∈ Set.uIcc 0 T,
      HasDerivAt (fun s => -(Real.cos (2 * s - T)) / 4)
        (Real.cos (t - T / 2) * Real.sin (t - T / 2)) t := by
    intro t _
    have ha : HasDerivAt (fun s => 2 * s - T) 2 t := by
      simpa using ((hasDerivAt_id' t).const_mul 2).sub_const T
    have hc := (ha.cos.neg).div_const 4
    convert hc using 1
    have h2 : 2 * t - T = 2 * (t - T / 2) := by ring
    rw [h2, Real.sin_two_mul]; ring
  have hi : IntervalIntegrable (fun t => Real.cos (t - T / 2) * Real.sin (t - T / 2)) volume 0 T :=
    ((Real.continuous_cos.comp (continuous_id.sub continuous_const)).mul
      (Real.continuous_sin.comp (continuous_id.sub continuous_const))).intervalIntegrable 0 T
  rw [intervalIntegral.integral_eq_sub_of_hasDerivAt hd hi]
  have h1 : 2 * T - T = T := by ring
  have h2 : 2 * (0 : ℝ) - T = -T := by ring
  rw [h1, h2, Real.cos_neg]; ring

/-- **Theorem 1a (Exact Half-Cycle Hilbert Projection Lower Bound):**
Every continuous control driving `(xa, 0) → (xb, 0)` under `x'' + x + μ = u` in duration `T > 0`
satisfies `C_fric xa xb μ T ≤ ∫₀ᵀ u(t)² dt`. -/
theorem half_cycle_energy_lower_bound {T xa xb μ : ℝ} (hT : 0 < T)
    {x x' u : ℝ → ℝ}
    (hx : ∀ t ∈ Set.Icc 0 T, HasDerivAt x (x' t) t)
    (hx' : ∀ t ∈ Set.Icc 0 T, HasDerivAt x' (u t - x t - μ) t)
    (hu_cont : ContinuousOn u (Set.Icc 0 T))
    (hx0 : x 0 = xa) (hx'0 : x' 0 = 0) (hxT : x T = xb) (hx'T : x' T = 0) :
    C_fric xa xb μ T ≤ ∫ t in (0 : ℝ)..T, u t ^ 2 := by
  obtain ⟨hmc, hms⟩ := half_cycle_moment_identities hT hx hx' hu_cont hx0 hx'0 hxT hx'T
  set S := xa + xb + 2 * μ
  set D := xb - xa
  set c1 := 2 * S * Real.sin (T / 2) / (T + Real.sin T)
  set c2 := -(2 * D * Real.cos (T / 2)) / (T - Real.sin T)
  have hle : (0 : ℝ) ≤ T := le_of_lt hT
  have hdiff_nn : 0 ≤ ∫ t in (0 : ℝ)..T,
      (u t - c1 * Real.cos (t - T / 2) - c2 * Real.sin (t - T / 2)) ^ 2 :=
    intervalIntegral.integral_nonneg hle (fun t _ => sq_nonneg _)
  have hi_u2 : IntervalIntegrable (fun t => u t ^ 2) volume 0 T :=
    (hu_cont.pow 2).intervalIntegrable_of_Icc hle
  have hi_uc : IntervalIntegrable (fun t => u t * Real.cos (t - T / 2)) volume 0 T :=
    (hu_cont.mul (Real.continuous_cos.comp (continuous_id.sub continuous_const)).continuousOn).intervalIntegrable_of_Icc hle
  have hi_us : IntervalIntegrable (fun t => u t * Real.sin (t - T / 2)) volume 0 T :=
    (hu_cont.mul (Real.continuous_sin.comp (continuous_id.sub continuous_const)).continuousOn).intervalIntegrable_of_Icc hle
  have hi_c2 : IntervalIntegrable (fun t => Real.cos (t - T / 2) ^ 2) volume 0 T :=
    ((Real.continuous_cos.comp (continuous_id.sub continuous_const)).pow 2).intervalIntegrable 0 T
  have hi_s2 : IntervalIntegrable (fun t => Real.sin (t - T / 2) ^ 2) volume 0 T :=
    ((Real.continuous_sin.comp (continuous_id.sub continuous_const)).pow 2).intervalIntegrable 0 T
  have hi_cs : IntervalIntegrable (fun t => Real.cos (t - T / 2) * Real.sin (t - T / 2)) volume 0 T :=
    ((Real.continuous_cos.comp (continuous_id.sub continuous_const)).mul
      (Real.continuous_sin.comp (continuous_id.sub continuous_const))).intervalIntegrable 0 T
  have hexp : (fun t => (u t - c1 * Real.cos (t - T / 2) - c2 * Real.sin (t - T / 2)) ^ 2) =
      (fun t => (u t ^ 2 + (-(2 * c1)) * (u t * Real.cos (t - T / 2))) +
        ((-(2 * c2)) * (u t * Real.sin (t - T / 2)) +
          ((c1 ^ 2) * Real.cos (t - T / 2) ^ 2 +
            ((c2 ^ 2) * Real.sin (t - T / 2) ^ 2 +
              (2 * c1 * c2) * (Real.cos (t - T / 2) * Real.sin (t - T / 2)))))) := by
    funext t; ring
  rw [hexp] at hdiff_nn
  rw [intervalIntegral.integral_add (hi_u2.add (hi_uc.const_mul _))
        ((hi_us.const_mul _).add ((hi_c2.const_mul _).add ((hi_s2.const_mul _).add (hi_cs.const_mul _)))),
      intervalIntegral.integral_add hi_u2 (hi_uc.const_mul _),
      intervalIntegral.integral_add (hi_us.const_mul _)
        ((hi_c2.const_mul _).add ((hi_s2.const_mul _).add (hi_cs.const_mul _))),
      intervalIntegral.integral_add (hi_c2.const_mul _) ((hi_s2.const_mul _).add (hi_cs.const_mul _)),
      intervalIntegral.integral_add (hi_s2.const_mul _) (hi_cs.const_mul _),
      intervalIntegral.integral_const_mul, intervalIntegral.integral_const_mul,
      intervalIntegral.integral_const_mul, intervalIntegral.integral_const_mul,
      intervalIntegral.integral_const_mul] at hdiff_nn
  rw [hmc, hms, integral_cos_sq_centered, integral_sin_sq_centered, integral_cos_mul_sin_centered] at hdiff_nn
  have hC_eq :
      (-(2 * c1)) * (S * Real.sin (T / 2)) +
      (-(2 * c2)) * (-(D * Real.cos (T / 2))) +
      c1 ^ 2 * ((T + Real.sin T) / 2) +
      c2 ^ 2 * ((T - Real.sin T) / 2) +
      2 * c1 * c2 * 0 = -C_fric xa xb μ T := by
    unfold C_fric
    have h1 : T + Real.sin T ≠ 0 := ne_of_gt (T_add_sin_pos hT)
    have h2 : T - Real.sin T ≠ 0 := ne_of_gt (T_sub_sin_pos hT)
    have hcos_half : Real.cos T = 1 - 2 * Real.sin (T / 2) ^ 2 := by
      have h := Real.cos_two_mul (T / 2)
      have ht : 2 * (T / 2) = T := by ring
      rw [ht] at h; have hcs := Real.sin_sq_add_cos_sq (T / 2); linarith
    have hcos_half2 : Real.cos T = 2 * Real.cos (T / 2) ^ 2 - 1 := by
      have h := Real.cos_two_mul (T / 2)
      have ht : 2 * (T / 2) = T := by ring
      rw [ht] at h; exact h
    dsimp only [c1, c2, S, D]
    have hsin2 : 1 - Real.cos T = 2 * Real.sin (T / 2) ^ 2 := by linarith
    have hcos2 : 1 + Real.cos T = 2 * Real.cos (T / 2) ^ 2 := by linarith
    rw [hsin2, hcos2]
    field_simp [h1, h2]
    ring
  linarith

/-! ### 3. Exact Transversality Derivative & 4-Line Long-Time (`T ≥ π`) Bound -/

/-- **Theorem 1b (Exact Pontryagin Transversality Derivative of `C_fric`):** -/
theorem hasDerivAt_C_fric (xa xb μ : ℝ) {T : ℝ} (hT : 0 < T) :
    HasDerivAt (fun t => C_fric xa xb μ t)
      (4 * T * Real.sin T / (T ^ 2 - Real.sin T ^ 2) ^ 2 *
        ((xb + μ) * T - (xa + μ) * Real.sin T) *
        ((xa + μ) * T - (xb + μ) * Real.sin T)) T := by
  unfold C_fric
  have h1 : T + Real.sin T ≠ 0 := ne_of_gt (T_add_sin_pos hT)
  have h2 : T - Real.sin T ≠ 0 := ne_of_gt (T_sub_sin_pos hT)
  have hd1 : HasDerivAt (fun t => (1 - Real.cos t) / (t + Real.sin t))
      (T * Real.sin T / (T + Real.sin T) ^ 2) T := by
    have hn : HasDerivAt (fun t => 1 - Real.cos t) (Real.sin T) T := by
      convert (hasDerivAt_const T (1 : ℝ)).sub (Real.hasDerivAt_cos T) using 1; ring
    have hm : HasDerivAt (fun t => t + Real.sin t) (1 + Real.cos T) T :=
      (hasDerivAt_id' T).add (Real.hasDerivAt_sin T)
    convert hn.div hm h1 using 1
    have hcs := Real.sin_sq_add_cos_sq T
    field_simp [h1]; nlinarith
  have hd2 : HasDerivAt (fun t => (1 + Real.cos t) / (t - Real.sin t))
      (-(T * Real.sin T) / (T - Real.sin T) ^ 2) T := by
    have hn : HasDerivAt (fun t => 1 + Real.cos t) (-Real.sin T) T := by
      convert (hasDerivAt_const T (1 : ℝ)).add (Real.hasDerivAt_cos T) using 1; ring
    have hm : HasDerivAt (fun t => t - Real.sin t) (1 - Real.cos T) T :=
      (hasDerivAt_id' T).sub (Real.hasDerivAt_sin T)
    convert hn.div hm h2 using 1
    have hcs := Real.sin_sq_add_cos_sq T
    field_simp [h2]; nlinarith
  have hsum := (hd1.const_mul ((xa + xb + 2 * μ) ^ 2)).add (hd2.const_mul ((xb - xa) ^ 2))
  convert hsum using 1
  have h12 : T ^ 2 - Real.sin T ^ 2 ≠ 0 := ne_of_gt (T_sq_sub_sin_sq_pos hT)
  have hfac : T ^ 2 - Real.sin T ^ 2 = (T + Real.sin T) * (T - Real.sin T) := by ring
  rw [hfac]
  field_simp [h1, h2]
  ring

/-- **Theorem 1c (4-Line Long-Time Monotone Lower Bound for ALL `T ≥ π`):**
If `x'' + x + μ = u` on `[0, T]` with `T ≥ π`, `x' ≥ 0` on `[0, T]`, `x(0) = xa`, `x(T) = xb`,
and `xa + xb + 2 μ ≥ 0`, then `(2 / π) (xa + xb + 2 μ)² ≤ ∫₀ᵀ u(t)² dt`. -/
theorem half_cycle_long_time_lower {T xa xb μ : ℝ} (hTpi : Real.pi ≤ T)
    (hS : 0 ≤ xa + xb + 2 * μ)
    {x x' u : ℝ → ℝ}
    (hx : ∀ t ∈ Set.Icc 0 T, HasDerivAt x (x' t) t)
    (hx' : ∀ t ∈ Set.Icc 0 T, HasDerivAt x' (u t - x t - μ) t)
    (hmono : ∀ t ∈ Set.Icc 0 T, 0 ≤ x' t)
    (hu_cont : ContinuousOn u (Set.Icc 0 T))
    (hx0 : x 0 = xa) (hxT : x T = xb) :
    (2 / Real.pi) * (xa + xb + 2 * μ) ^ 2 ≤ ∫ t in (0 : ℝ)..T, u t ^ 2 := by
  have hT0 : 0 < T := lt_of_lt_of_le Real.pi_pos hTpi
  have ha0 : 0 ≤ T - Real.pi := by linarith
  have haT : T - Real.pi ≤ T := by linarith [Real.pi_pos]
  -- Step 1: `x(T - π) ≥ x(0) = xa` by monotonicity (`x' ≥ 0` on `[0, T - π]`)
  have hx_ge : xa ≤ x (T - Real.pi) := by
    rw [← hx0]
    rcases eq_or_lt_of_le ha0 with heq | hpos
    · rw [← heq]
    · have hcont_x : ContinuousOn x (Set.Icc 0 (T - Real.pi)) :=
        fun t ht => (hx t ⟨ht.1, le_trans ht.2 haT⟩).continuousAt.continuousWithinAt
      have hdiff_x : ∀ t ∈ Set.Ioo 0 (T - Real.pi), HasDerivAt x (x' t) t :=
        fun t ht => hx t ⟨le_of_lt ht.1, le_trans (le_of_lt ht.2) haT⟩
      obtain ⟨c, hc, hmv⟩ := exists_hasDerivAt_eq_slope x x' hpos hcont_x hdiff_x
      have hc_nn : 0 ≤ x' c := hmono c ⟨le_of_lt hc.1, le_trans (le_of_lt hc.2) haT⟩
      rw [sub_zero, eq_div_iff (ne_of_gt hpos)] at hmv
      nlinarith
  -- Step 2: Integrate `u(t) sin(T - t)` on `[T - π, T]` via `F(t) = x'(t) sin(T - t) + (x(t) + μ) cos(T - t)`
  have hu_sub : ContinuousOn u (Set.Icc (T - Real.pi) T) :=
    hu_cont.mono (Set.Icc_subset_Icc ha0 (le_refl T))
  have hi_us : IntervalIntegrable (fun t => u t * Real.sin (T - t)) volume (T - Real.pi) T :=
    (hu_sub.mul (Real.continuous_sin.comp (continuous_const.sub continuous_id)).continuousOn).intervalIntegrable_of_Icc haT
  have hF : ∀ t ∈ Set.uIcc (T - Real.pi) T,
      HasDerivAt (fun s => x' s * Real.sin (T - s) + (x s + μ) * Real.cos (T - s))
        (u t * Real.sin (T - t)) t := by
    intro t ht
    rw [Set.uIcc_of_le haT] at ht
    have ht_all : t ∈ Set.Icc 0 T := ⟨le_trans ha0 ht.1, ht.2⟩
    have hsub : HasDerivAt (fun s => T - s) (-1) t := by
      convert (hasDerivAt_const t T).sub (hasDerivAt_id' t) using 1; ring
    have hsn : HasDerivAt (fun s => Real.sin (T - s)) (-Real.cos (T - t)) t := by
      convert hsub.sin using 1; ring
    have hcs : HasDerivAt (fun s => Real.cos (T - s)) (Real.sin (T - t)) t := by
      convert hsub.cos using 1; ring
    convert ((hx' t ht_all).mul hsn).add (((hx t ht_all).add_const μ).mul hcs) using 1; ring
  have hmom : (∫ t in (T - Real.pi)..T, u t * Real.sin (T - t)) = x T + x (T - Real.pi) + 2 * μ := by
    rw [intervalIntegral.integral_eq_sub_of_hasDerivAt hF hi_us]
    have h1 : T - (T - Real.pi) = Real.pi := by ring
    rw [sub_self, h1, Real.sin_zero, Real.cos_zero, Real.sin_pi, Real.cos_pi]; ring
  have hmom_ge : xa + xb + 2 * μ ≤ ∫ t in (T - Real.pi)..T, u t * Real.sin (T - t) := by
    rw [hmom, hxT]; linarith
  -- Step 3: Exact integral `∫_{T-π}^T sin²(T - t) dt = π / 2` and completion of the square
  have hsin2 : (∫ t in (T - Real.pi)..T, Real.sin (T - t) ^ 2) = Real.pi / 2 := by
    have hd : ∀ t ∈ Set.uIcc (T - Real.pi) T,
        HasDerivAt (fun s => s / 2 + Real.sin (2 * (T - s)) / 4) (Real.sin (T - t) ^ 2) t := by
      intro t _
      have ha : HasDerivAt (fun s => 2 * (T - s)) (-2) t := by
        convert ((hasDerivAt_const t T).sub (hasDerivAt_id' t)).const_mul 2 using 1; ring
      have hs := ha.sin.div_const 4
      have ht := (hasDerivAt_id' t).div_const 2
      convert ht.add hs using 1
      rw [Real.cos_two_mul, ← Real.sin_sq_add_cos_sq (T - t)]; ring
    have hi : IntervalIntegrable (fun t => Real.sin (T - t) ^ 2) volume (T - Real.pi) T :=
      ((Real.continuous_sin.comp (continuous_const.sub continuous_id)).pow 2).intervalIntegrable _ _
    rw [intervalIntegral.integral_eq_sub_of_hasDerivAt hd hi]
    have h1 : 2 * (T - (T - Real.pi)) = 2 * Real.pi := by ring
    rw [sub_self, mul_zero, Real.sin_zero, h1, Real.sin_two_pi]; ring
  set S := xa + xb + 2 * μ
  set c := 2 * S / Real.pi
  have hi_u2_sub : IntervalIntegrable (fun t => u t ^ 2) volume (T - Real.pi) T :=
    (hu_sub.pow 2).intervalIntegrable_of_Icc haT
  have hi_s2 : IntervalIntegrable (fun t => Real.sin (T - t) ^ 2) volume (T - Real.pi) T :=
    ((Real.continuous_sin.comp (continuous_const.sub continuous_id)).pow 2).intervalIntegrable _ _
  have hsq_nn : 0 ≤ ∫ t in (T - Real.pi)..T, (u t - c * Real.sin (T - t)) ^ 2 :=
    intervalIntegral.integral_nonneg haT (fun t _ => sq_nonneg _)
  have hexp : (fun t => (u t - c * Real.sin (T - t)) ^ 2) =
      (fun t => u t ^ 2 + (-(2 * c)) * (u t * Real.sin (T - t)) + c ^ 2 * Real.sin (T - t) ^ 2) := by
    funext t; ring
  rw [hexp, intervalIntegral.integral_add (hi_u2_sub.add (hi_us.const_mul _)) (hi_s2.const_mul _),
      intervalIntegral.integral_add hi_u2_sub (hi_us.const_mul _),
      intervalIntegral.integral_const_mul, intervalIntegral.integral_const_mul, hsin2] at hsq_nn
  have hc_nn : 0 ≤ c := div_nonneg (by linarith) (le_of_lt Real.pi_pos)
  have hsub_lb : (2 / Real.pi) * S ^ 2 ≤ ∫ t in (T - Real.pi)..T, u t ^ 2 := by
    have h1 : (2 * c) * S ≤ (2 * c) * (∫ t in (T - Real.pi)..T, u t * Real.sin (T - t)) :=
      mul_le_mul_of_nonneg_left hmom_ge (by linarith)
    have hpi : Real.pi ≠ 0 := ne_of_gt Real.pi_pos
    have h2 : 2 * c * S - c ^ 2 * (Real.pi / 2) = (2 / Real.pi) * S ^ 2 := by
      dsimp only [c]; field_simp [hpi]; ring
    linarith
  -- Step 4: Drop `[0, T - π]` since `u² ≥ 0`
  have hi_left : IntervalIntegrable (fun t => u t ^ 2) volume 0 (T - Real.pi) :=
    ((hu_cont.mono (Set.Icc_subset_Icc (le_refl 0) haT)).pow 2).intervalIntegrable_of_Icc ha0
  have hleft_nn : 0 ≤ ∫ t in (0 : ℝ)..(T - Real.pi), u t ^ 2 :=
    intervalIntegral.integral_nonneg ha0 (fun t _ => sq_nonneg _)
  have hsplit := intervalIntegral.integral_add_adjacent_intervals hi_left hi_u2_sub
  linarith

/-! ### 4. Exact Global Half-Cycle Minimum `C_half_star` (Regimes I & II) -/

/-- Exact closed-form minimum energy `C_half*(xa, xb; μ)` for an upward monotone arc
`(xa, 0) → (xb, 0)` with `xa < xb` and `xa + xb + 2 μ ≥ 0`. -/
def C_half_star (xa xb μ : ℝ) : ℝ :=
  if 0 < xa + μ then
    let T := sincInv ((xa + μ) / (xb + μ))
    2 * (xb + μ) * ((xb + μ) - (xa + μ) * Real.cos T) / T
  else
    (2 / Real.pi) * (xa + xb + 2 * μ) ^ 2

/-- Identity relating `C_fric` at `T* = sincInv(ya/yb)` to the compact closed form. -/
lemma C_fric_at_sincInv {xa xb μ : ℝ} (hya : 0 < xa + μ) (hab : xa < xb) :
    C_fric xa xb μ (sincInv ((xa + μ) / (xb + μ))) = C_half_star xa xb μ := by
  have hyb : 0 < xb + μ := by linarith
  have hr0 : 0 < (xa + μ) / (xb + μ) := div_pos hya hyb
  have hr1 : (xa + μ) / (xb + μ) < 1 := (div_lt_one hyb).mpr (by linarith)
  unfold C_half_star; simp only [hya, ↓reduceIte]
  unfold C_fric
  set T := sincInv ((xa + μ) / (xb + μ))
  have hTm := sincInv_mem hr0 hr1
  have hTs := sinc_sincInv hr0 hr1
  have hT0 : T ≠ 0 := ne_of_gt hTm.1
  have h1 : T + Real.sin T ≠ 0 := ne_of_gt (T_add_sin_pos hTm.1)
  have h2 : T - Real.sin T ≠ 0 := ne_of_gt (T_sub_sin_pos hTm.1)
  have hya_eq : (xa + μ) * T = (xb + μ) * Real.sin T := by
    unfold sinc at hTs
    have hyb0 : xb + μ ≠ 0 := ne_of_gt hyb
    change Real.sin T / T = (xa + μ) / (xb + μ) at hTs
    field_simp [hT0, hyb0] at hTs; linarith
  have hya_s : xa + μ = (xb + μ) * Real.sin T / T := by
    rw [eq_div_iff hT0]; exact hya_eq
  rw [show xa + xb + 2 * μ = (xa + μ) + (xb + μ) by ring,
      show xb - xa = (xb + μ) - (xa + μ) by ring, hya_s]
  field_simp [h1, h2, hT0]
  ring

/-- Equivalent form of Regime I cost: `C_half_star = 2 (xb + μ)² (T* - sin T* cos T*) / T*²`. -/
lemma C_half_star_regime1_alt {xa xb μ : ℝ} (hya : 0 < xa + μ) (hab : xa < xb) :
    C_half_star xa xb μ =
      let T := sincInv ((xa + μ) / (xb + μ))
      2 * (xb + μ) ^ 2 * (T - Real.sin T * Real.cos T) / T ^ 2 := by
  have hyb : 0 < xb + μ := by linarith
  have hr0 : 0 < (xa + μ) / (xb + μ) := div_pos hya hyb
  have hr1 : (xa + μ) / (xb + μ) < 1 := (div_lt_one hyb).mpr (by linarith)
  unfold C_half_star; simp only [hya, ↓reduceIte]
  set T := sincInv ((xa + μ) / (xb + μ))
  have hTm := sincInv_mem hr0 hr1
  have hTs := sinc_sincInv hr0 hr1
  have hT0 : T ≠ 0 := ne_of_gt hTm.1
  have hyb0 : xb + μ ≠ 0 := ne_of_gt hyb
  have hya_eq : (xa + μ) * T = (xb + μ) * Real.sin T := by
    unfold sinc at hTs
    change Real.sin T / T = (xa + μ) / (xb + μ) at hTs
    field_simp [hT0, hyb0] at hTs; linarith
  field_simp [hT0]
  have hmul : (xa + μ) * Real.cos T * T = (xb + μ) * Real.sin T * Real.cos T := by
    linear_combination hya_eq * Real.cos T
  linarith

/-- At `T = π`, `C_fric` collapses to `(2/π) S²`. -/
lemma C_fric_at_pi (xa xb μ : ℝ) :
    C_fric xa xb μ Real.pi = (2 / Real.pi) * (xa + xb + 2 * μ) ^ 2 := by
  unfold C_fric
  rw [Real.cos_pi, Real.sin_pi]
  have hpi : Real.pi ≠ 0 := ne_of_gt Real.pi_pos
  field_simp [hpi]; ring

/-- On `(0, π]`, `C_fric` attains its minimum at `T* = sincInv(ya/yb)` in Regime I (`0 < ya < yb`). -/
lemma C_fric_ge_regime1 {xa xb μ T : ℝ} (hya : 0 < xa + μ) (hab : xa < xb)
    (hT0 : 0 < T) (hTpi : T ≤ Real.pi) :
    C_half_star xa xb μ ≤ C_fric xa xb μ T := by
  have hyb : 0 < xb + μ := by linarith
  have hr0 : 0 < (xa + μ) / (xb + μ) := div_pos hya hyb
  have hr1 : (xa + μ) / (xb + μ) < 1 := (div_lt_one hyb).mpr (by linarith)
  set Ts := sincInv ((xa + μ) / (xb + μ))
  have hTm := sincInv_mem hr0 hr1
  have hTs := sinc_sincInv hr0 hr1
  rw [← C_fric_at_sincInv hya hab]
  have hcont : ContinuousOn (fun t => C_fric xa xb μ t) (Set.Ioc 0 Real.pi) := by
    unfold C_fric
    refine ContinuousOn.add
      (continuousOn_const.mul ((continuousOn_const.sub Real.continuous_cos.continuousOn).div
        (continuousOn_id.add Real.continuous_sin.continuousOn) (fun t ht => ne_of_gt (T_add_sin_pos ht.1))))
      (continuousOn_const.mul ((continuousOn_const.add Real.continuous_cos.continuousOn).div
        (continuousOn_id.sub Real.continuous_sin.continuousOn) (fun t ht => ne_of_gt (T_sub_sin_pos ht.1))))
  rcases lt_trichotomy T Ts with hlt | rfl | hgt
  · obtain ⟨c, hc, hmv⟩ := exists_hasDerivAt_eq_slope (fun t => C_fric xa xb μ t)
      (fun t => 4 * t * Real.sin t / (t ^ 2 - Real.sin t ^ 2) ^ 2 *
        ((xb + μ) * t - (xa + μ) * Real.sin t) * ((xa + μ) * t - (xb + μ) * Real.sin t))
      hlt (hcont.mono (fun t ht => ⟨lt_of_lt_of_le hT0 ht.1, le_trans ht.2 (le_of_lt hTm.2)⟩))
      (fun t ht => hasDerivAt_C_fric xa xb μ (lt_trans hT0 ht.1))
    have hc0 : 0 < c := lt_trans hT0 hc.1
    have hcpi : c < Real.pi := lt_trans hc.2 hTm.2
    have hfac1 : 0 < 4 * c * Real.sin c / (c ^ 2 - Real.sin c ^ 2) ^ 2 :=
      div_pos (mul_pos (by linarith) (Real.sin_pos_of_pos_of_lt_pi hc0 hcpi))
        (sq_pos_of_pos (T_sq_sub_sin_sq_pos hc0))
    have hfac2 : 0 < (xb + μ) * c - (xa + μ) * Real.sin c := by
      have := Real.sin_lt hc0; nlinarith
    have hsinc_gt : sinc Ts < sinc c :=
      sinc_strictAntiOn ⟨hc0, le_of_lt hcpi⟩ ⟨hTm.1, le_of_lt hTm.2⟩ hc.2
    rw [hTs] at hsinc_gt
    unfold sinc at hsinc_gt
    have hfac3 : (xa + μ) * c - (xb + μ) * Real.sin c < 0 := by
      rw [div_lt_div_iff₀ hyb hc0] at hsinc_gt; linarith
    have hneg : 4 * c * Real.sin c / (c ^ 2 - Real.sin c ^ 2) ^ 2 *
        ((xb + μ) * c - (xa + μ) * Real.sin c) * ((xa + μ) * c - (xb + μ) * Real.sin c) < 0 := by
      have h12 : 0 < 4 * c * Real.sin c / (c ^ 2 - Real.sin c ^ 2) ^ 2 *
          ((xb + μ) * c - (xa + μ) * Real.sin c) := mul_pos hfac1 hfac2
      exact mul_neg_of_pos_of_neg h12 hfac3
    rw [eq_div_iff (by linarith)] at hmv
    nlinarith
  · exact le_refl _
  · obtain ⟨c, hc, hmv⟩ := exists_hasDerivAt_eq_slope (fun t => C_fric xa xb μ t)
      (fun t => 4 * t * Real.sin t / (t ^ 2 - Real.sin t ^ 2) ^ 2 *
        ((xb + μ) * t - (xa + μ) * Real.sin t) * ((xa + μ) * t - (xb + μ) * Real.sin t))
      hgt (hcont.mono (fun t ht => ⟨lt_of_lt_of_le hTm.1 ht.1, le_trans ht.2 hTpi⟩))
      (fun t ht => hasDerivAt_C_fric xa xb μ (lt_trans hTm.1 ht.1))
    have hc0 : 0 < c := lt_trans hTm.1 hc.1
    have hcpi : c < Real.pi := lt_of_lt_of_le hc.2 hTpi
    have hfac1 : 0 < 4 * c * Real.sin c / (c ^ 2 - Real.sin c ^ 2) ^ 2 :=
      div_pos (mul_pos (by linarith) (Real.sin_pos_of_pos_of_lt_pi hc0 hcpi))
        (sq_pos_of_pos (T_sq_sub_sin_sq_pos hc0))
    have hfac2 : 0 < (xb + μ) * c - (xa + μ) * Real.sin c := by
      have := Real.sin_lt hc0; nlinarith
    have hsinc_lt : sinc c < sinc Ts :=
      sinc_strictAntiOn ⟨hTm.1, le_of_lt hTm.2⟩ ⟨hc0, le_of_lt hcpi⟩ hc.1
    rw [hTs] at hsinc_lt
    unfold sinc at hsinc_lt
    have hfac3 : 0 < (xa + μ) * c - (xb + μ) * Real.sin c := by
      rw [div_lt_div_iff₀ hc0 hyb] at hsinc_lt; linarith
    have hpos : 0 < 4 * c * Real.sin c / (c ^ 2 - Real.sin c ^ 2) ^ 2 *
        ((xb + μ) * c - (xa + μ) * Real.sin c) * ((xa + μ) * c - (xb + μ) * Real.sin c) :=
      mul_pos (mul_pos hfac1 hfac2) hfac3
    rw [eq_div_iff (by linarith)] at hmv
    nlinarith

/-- On `(0, π]`, `C_fric` is decreasing in Regime II (`ya ≤ 0 < yb`), attaining `(2/π) S²` at `T = π`. -/
lemma C_fric_ge_regime2 {xa xb μ T : ℝ} (hya : xa + μ ≤ 0) (hyb : 0 < xb + μ)
    (hT0 : 0 < T) (hTpi : T ≤ Real.pi) :
    C_half_star xa xb μ ≤ C_fric xa xb μ T := by
  unfold C_half_star; simp only [show ¬(0 < xa + μ) from not_lt_of_ge hya, ↓reduceIte]
  rw [← C_fric_at_pi xa xb μ]
  rcases eq_or_lt_of_le hTpi with rfl | hlt
  · exact le_refl _
  · have hcont : ContinuousOn (fun t => C_fric xa xb μ t) (Set.Icc T Real.pi) := by
      unfold C_fric
      refine ContinuousOn.add
        (continuousOn_const.mul ((continuousOn_const.sub Real.continuous_cos.continuousOn).div
          (continuousOn_id.add Real.continuous_sin.continuousOn) (fun t ht => ne_of_gt (T_add_sin_pos (lt_of_lt_of_le hT0 ht.1)))))
        (continuousOn_const.mul ((continuousOn_const.add Real.continuous_cos.continuousOn).div
          (continuousOn_id.sub Real.continuous_sin.continuousOn) (fun t ht => ne_of_gt (T_sub_sin_pos (lt_of_lt_of_le hT0 ht.1)))))
    obtain ⟨c, hc, hmv⟩ := exists_hasDerivAt_eq_slope (fun t => C_fric xa xb μ t)
      (fun t => 4 * t * Real.sin t / (t ^ 2 - Real.sin t ^ 2) ^ 2 *
        ((xb + μ) * t - (xa + μ) * Real.sin t) * ((xa + μ) * t - (xb + μ) * Real.sin t))
      hlt hcont (fun t ht => hasDerivAt_C_fric xa xb μ (lt_trans hT0 ht.1))
    have hc0 : 0 < c := lt_trans hT0 hc.1
    have hsin_pos : 0 < Real.sin c := Real.sin_pos_of_pos_of_lt_pi hc0 hc.2
    have hfac1 : 0 < 4 * c * Real.sin c / (c ^ 2 - Real.sin c ^ 2) ^ 2 :=
      div_pos (mul_pos (by linarith) hsin_pos) (sq_pos_of_pos (T_sq_sub_sin_sq_pos hc0))
    have hfac2 : 0 < (xb + μ) * c - (xa + μ) * Real.sin c := by nlinarith
    have hfac3 : (xa + μ) * c - (xb + μ) * Real.sin c < 0 := by nlinarith
    have hneg : 4 * c * Real.sin c / (c ^ 2 - Real.sin c ^ 2) ^ 2 *
        ((xb + μ) * c - (xa + μ) * Real.sin c) * ((xa + μ) * c - (xb + μ) * Real.sin c) < 0 :=
      mul_neg_of_pos_of_neg (mul_pos hfac1 hfac2) hfac3
    rw [eq_div_iff (by linarith)] at hmv
    nlinarith

/-- **Theorem 1d (Global Half-Cycle Optimality — Regime I: `xa + μ > 0`, `xa < xb`):**
For EVERY duration `T > 0` (both `T < π` and `T ≥ π`!) and EVERY continuous control generating a
monotone trajectory (`x' ≥ 0`) from `(xa, 0)` to `(xb, 0)`, `C_half_star xa xb μ ≤ ∫₀ᵀ u²`. -/
theorem half_cycle_global_lower_regime1 {T xa xb μ : ℝ} (hT : 0 < T)
    (hya : 0 < xa + μ) (hab : xa < xb)
    {x x' u : ℝ → ℝ}
    (hx : ∀ t ∈ Set.Icc 0 T, HasDerivAt x (x' t) t)
    (hx' : ∀ t ∈ Set.Icc 0 T, HasDerivAt x' (u t - x t - μ) t)
    (hmono : ∀ t ∈ Set.Icc 0 T, 0 ≤ x' t)
    (hu_cont : ContinuousOn u (Set.Icc 0 T))
    (hx0 : x 0 = xa) (hx'0 : x' 0 = 0) (hxT : x T = xb) (hx'T : x' T = 0) :
    C_half_star xa xb μ ≤ ∫ t in (0 : ℝ)..T, u t ^ 2 := by
  rcases le_or_gt T Real.pi with hle | hgt
  · exact le_trans (C_fric_ge_regime1 hya hab hT hle)
      (half_cycle_energy_lower_bound hT hx hx' hu_cont hx0 hx'0 hxT hx'T)
  · have hS : 0 ≤ xa + xb + 2 * μ := by linarith
    have h1 := C_fric_ge_regime1 hya hab Real.pi_pos (le_refl Real.pi)
    rw [C_fric_at_pi] at h1
    exact le_trans h1 (half_cycle_long_time_lower (le_of_lt hgt) hS hx hx' hmono hu_cont hx0 hxT)

/-- **Theorem 1e (Global Half-Cycle Optimality — Regime II: `xa + μ ≤ 0`, `xa + xb + 2 μ ≥ 0`, `xa < xb`):** -/
theorem half_cycle_global_lower_regime2 {T xa xb μ : ℝ} (hT : 0 < T)
    (hya : xa + μ ≤ 0) (hS : 0 ≤ xa + xb + 2 * μ) (hab : xa < xb)
    {x x' u : ℝ → ℝ}
    (hx : ∀ t ∈ Set.Icc 0 T, HasDerivAt x (x' t) t)
    (hx' : ∀ t ∈ Set.Icc 0 T, HasDerivAt x' (u t - x t - μ) t)
    (hmono : ∀ t ∈ Set.Icc 0 T, 0 ≤ x' t)
    (hu_cont : ContinuousOn u (Set.Icc 0 T))
    (hx0 : x 0 = xa) (hx'0 : x' 0 = 0) (hxT : x T = xb) (hx'T : x' T = 0) :
    C_half_star xa xb μ ≤ ∫ t in (0 : ℝ)..T, u t ^ 2 := by
  have hyb : 0 < xb + μ := by linarith
  rcases le_or_gt T Real.pi with hle | hgt
  · exact le_trans (C_fric_ge_regime2 hya hyb hT hle)
      (half_cycle_energy_lower_bound hT hx hx' hu_cont hx0 hx'0 hxT hx'T)
  · unfold C_half_star; simp only [show ¬(0 < xa + μ) from not_lt_of_ge hya, ↓reduceIte]
    exact half_cycle_long_time_lower (le_of_lt hgt) hS hx hx' hmono hu_cont hx0 hxT

/-! ### 5. Exact Attainment & Strict Interior Velocity Positivity (`x'*(t) > 0`) -/

/-- **Theorem 1f (Regime I Exact Attainment & Strict Interior Monotonicity):**
For `0 < xa + μ < xb + μ` with `T* = sincInv((xa+μ)/(xb+μ)) ∈ (0, π)`, the closed-form control
`u*(t) = 2(xb+μ)/T* · sin(T* - t)` generates `x*(t) = (xb+μ)/T* · (t cos(T*-t) + sin(T*-t)) - μ`
satisfying the exact ODE, boundary conditions, STRICT interior positivity `x'*(t) > 0` on `(0, T*)`,
and exact energy `∫₀^{T*} u*² = C_half_star xa xb μ`. -/
theorem regime1_optimal_trajectory {xa xb μ : ℝ} (hya : 0 < xa + μ) (hab : xa < xb) :
    let T := sincInv ((xa + μ) / (xb + μ))
    let u : ℝ → ℝ := fun t => 2 * (xb + μ) / T * Real.sin (T - t)
    let x : ℝ → ℝ := fun t => (xb + μ) / T * (t * Real.cos (T - t) + Real.sin (T - t)) - μ
    let x' : ℝ → ℝ := fun t => (xb + μ) / T * (t * Real.sin (T - t))
    (0 < T ∧ T < Real.pi) ∧
    (∀ t, HasDerivAt x (x' t) t) ∧
    (∀ t, HasDerivAt x' (u t - x t - μ) t) ∧
    (x 0 = xa ∧ x' 0 = 0 ∧ x T = xb ∧ x' T = 0) ∧
    (∀ t ∈ Set.Ioo 0 T, 0 < x' t) ∧
    (∫ t in (0 : ℝ)..T, u t ^ 2) = C_half_star xa xb μ := by
  have hyb : 0 < xb + μ := by linarith
  have hr0 : 0 < (xa + μ) / (xb + μ) := div_pos hya hyb
  have hr1 : (xa + μ) / (xb + μ) < 1 := (div_lt_one hyb).mpr (by linarith)
  set T := sincInv ((xa + μ) / (xb + μ))
  have hTm := sincInv_mem hr0 hr1
  have hTs := sinc_sincInv hr0 hr1
  have hT0 : T ≠ 0 := ne_of_gt hTm.1
  have hyb0 : xb + μ ≠ 0 := ne_of_gt hyb
  dsimp only []
  refine ⟨⟨hTm.1, hTm.2⟩, ?_, ?_, ?_, ?_, ?_⟩
  · intro t
    have hsub : HasDerivAt (fun s => T - s) (-1) t := by
      convert (hasDerivAt_const t T).sub (hasDerivAt_id' t) using 1; ring
    have hc : HasDerivAt (fun s => Real.cos (T - s)) (Real.sin (T - t)) t := by
      convert hsub.cos using 1; ring
    have hs : HasDerivAt (fun s => Real.sin (T - s)) (-Real.cos (T - t)) t := by
      convert hsub.sin using 1; ring
    have hprod := (hasDerivAt_id' t).mul hc
    have hall := ((hprod.add hs).const_mul ((xb + μ) / T)).sub_const μ
    convert hall using 1; ring
  · intro t
    have hsub : HasDerivAt (fun s => T - s) (-1) t := by
      convert (hasDerivAt_const t T).sub (hasDerivAt_id' t) using 1; ring
    have hs : HasDerivAt (fun s => Real.sin (T - s)) (-Real.cos (T - t)) t := by
      convert hsub.sin using 1; ring
    have hall := ((hasDerivAt_id' t).mul hs).const_mul ((xb + μ) / T)
    convert hall using 1; ring
  · refine ⟨?_, ?_, ?_, ?_⟩
    · simp only [zero_mul, zero_add, sub_zero]
      unfold sinc at hTs
      have h1 : Real.sin T / T = (xa + μ) / (xb + μ) := hTs
      have h2 : (xb + μ) / T * Real.sin T = xa + μ := by
        field_simp [hT0, hyb0] at h1 ⊢; linarith
      linarith
    · simp
    · rw [sub_self, Real.cos_zero, Real.sin_zero, mul_one, add_zero]
      field_simp [hT0]; ring
    · rw [sub_self, Real.sin_zero, mul_zero, mul_zero]
  · intro t ht
    have h1 : 0 < (xb + μ) / T := div_pos hyb hTm.1
    have h2 : 0 < Real.sin (T - t) :=
      Real.sin_pos_of_pos_of_lt_pi (by linarith [ht.2]) (by linarith [ht.1, hTm.2])
    exact mul_pos h1 (mul_pos ht.1 h2)
  · rw [C_half_star_regime1_alt hya hab]
    change (∫ t in (0 : ℝ)..T, (2 * (xb + μ) / T * Real.sin (T - t)) ^ 2) =
      2 * (xb + μ) ^ 2 * (T - Real.sin T * Real.cos T) / T ^ 2
    have hsq : (fun t => (2 * (xb + μ) / T * Real.sin (T - t)) ^ 2) =
        (fun t => (4 * (xb + μ) ^ 2 / T ^ 2) * Real.sin (T - t) ^ 2) := by
      funext t; ring
    rw [hsq, intervalIntegral.integral_const_mul]
    have hint : (∫ t in (0 : ℝ)..T, Real.sin (T - t) ^ 2) = (T - Real.sin T * Real.cos T) / 2 := by
      have hd : ∀ t ∈ Set.uIcc 0 T,
          HasDerivAt (fun s => s / 2 + Real.sin (2 * (T - s)) / 4) (Real.sin (T - t) ^ 2) t := by
        intro t _
        have ha : HasDerivAt (fun s => 2 * (T - s)) (-2) t := by
          convert ((hasDerivAt_const t T).sub (hasDerivAt_id' t)).const_mul 2 using 1; ring
        have hs := ha.sin.div_const 4
        have ht := (hasDerivAt_id' t).div_const 2
        convert ht.add hs using 1
        rw [Real.cos_two_mul, ← Real.sin_sq_add_cos_sq (T - t)]; ring
      have hi : IntervalIntegrable (fun t => Real.sin (T - t) ^ 2) volume 0 T :=
        ((Real.continuous_sin.comp (continuous_const.sub continuous_id)).pow 2).intervalIntegrable 0 T
      rw [intervalIntegral.integral_eq_sub_of_hasDerivAt hd hi]
      rw [sub_self, mul_zero, Real.sin_zero, sub_zero, Real.sin_two_mul]; ring
    rw [hint]; field_simp [hT0]; ring

/-- **Theorem 1g (Regime II Exact Attainment & Strict Interior Monotonicity):**
For `xa + μ ≤ 0`, `xa + xb + 2 μ ≥ 0`, `xa < xb`, the resonant half-sine control
`u*(t) = (2 S / π) sin t` on `[0, π]` generates `x*(t) = (xa+μ) cos t + (S/π)(sin t - t cos t) - μ`
satisfying the exact ODE, boundary conditions, STRICT interior positivity `x'*(t) > 0` on `(0, π)`,
and exact energy `∫₀^π u*² = C_half_star xa xb μ = (2/π) S²`. -/
theorem regime2_optimal_trajectory {xa xb μ : ℝ}
    (hya : xa + μ ≤ 0) (hS : 0 ≤ xa + xb + 2 * μ) (hab : xa < xb) :
    let S := xa + xb + 2 * μ
    let u : ℝ → ℝ := fun t => 2 * S / Real.pi * Real.sin t
    let x : ℝ → ℝ := fun t => (xa + μ) * Real.cos t + S / Real.pi * (Real.sin t - t * Real.cos t) - μ
    let x' : ℝ → ℝ := fun t => (S / Real.pi * t - (xa + μ)) * Real.sin t
    (∀ t, HasDerivAt x (x' t) t) ∧
    (∀ t, HasDerivAt x' (u t - x t - μ) t) ∧
    (x 0 = xa ∧ x' 0 = 0 ∧ x Real.pi = xb ∧ x' Real.pi = 0) ∧
    (∀ t ∈ Set.Ioo 0 Real.pi, 0 < x' t) ∧
    (∫ t in (0 : ℝ)..Real.pi, u t ^ 2) = C_half_star xa xb μ := by
  set S := xa + xb + 2 * μ
  have hpi : Real.pi ≠ 0 := ne_of_gt Real.pi_pos
  dsimp only []
  refine ⟨?_, ?_, ?_, ?_, ?_⟩
  · intro t
    have h1 := (Real.hasDerivAt_cos t).const_mul (xa + μ)
    have h2 := ((Real.hasDerivAt_sin t).sub ((hasDerivAt_id' t).mul (Real.hasDerivAt_cos t))).const_mul (S / Real.pi)
    convert (h1.add h2).sub_const μ using 1; ring
  · intro t
    have h1 : HasDerivAt (fun s => S / Real.pi * s - (xa + μ)) (S / Real.pi) t := by
      simpa using ((hasDerivAt_id' t).const_mul (S / Real.pi)).sub_const (xa + μ)
    convert h1.mul (Real.hasDerivAt_sin t) using 1; ring
  · refine ⟨?_, ?_, ?_, ?_⟩
    · simp
    · simp
    · rw [Real.cos_pi, Real.sin_pi]
      have : S / Real.pi * (0 - Real.pi * -1) = S := by field_simp [hpi]; ring
      dsimp only [S] at this ⊢; linarith
    · simp
  · intro t ht
    have hsin : 0 < Real.sin t := Real.sin_pos_of_pos_of_lt_pi ht.1 ht.2
    have hpos : 0 < S / Real.pi * t - (xa + μ) := by
      rcases eq_or_lt_of_le hS with hS0 | hSpos
      · have hya_neg : xa + μ < 0 := by dsimp only [S] at hS0; linarith
        rw [← hS0, zero_div, zero_mul, zero_sub]; linarith
      · have h1 : 0 < S / Real.pi * t := mul_pos (div_pos hSpos Real.pi_pos) ht.1
        linarith
    exact mul_pos hpos hsin
  · unfold C_half_star; simp only [show ¬(0 < xa + μ) from not_lt_of_ge hya, ↓reduceIte]
    have hsq : (fun t => (2 * S / Real.pi * Real.sin t) ^ 2) =
        (fun t => (4 * S ^ 2 / Real.pi ^ 2) * Real.sin t ^ 2) := by
      funext t; ring
    rw [hsq, intervalIntegral.integral_const_mul]
    have hint : (∫ t in (0 : ℝ)..Real.pi, Real.sin t ^ 2) = Real.pi / 2 := by
      have hd : ∀ t ∈ Set.uIcc 0 Real.pi,
          HasDerivAt (fun s => s / 2 - Real.sin (2 * s) / 4) (Real.sin t ^ 2) t := by
        intro t _
        have ha : HasDerivAt (fun s => 2 * s) 2 t := by simpa using (hasDerivAt_id' t).const_mul 2
        have hs := ha.sin.div_const 4
        convert ((hasDerivAt_id' t).div_const 2).sub hs using 1
        rw [Real.cos_two_mul, ← Real.sin_sq_add_cos_sq t]; ring
      have hi : IntervalIntegrable (fun t => Real.sin t ^ 2) volume 0 Real.pi :=
        (Real.continuous_sin.pow 2).intervalIntegrable 0 Real.pi
      rw [intervalIntegral.integral_eq_sub_of_hasDerivAt hd hi]
      rw [mul_zero, Real.sin_zero, Real.sin_two_pi]; ring
    rw [hint]; field_simp [hpi]; ring

/-! ### 6. Theorem 2: Exact 0-Reversal Minimum Energy `E0(μ)` and Limits -/

/-- Exact 0-reversal (monotonic) minimum Arias energy to reach `|x(T)| = 1` from rest. -/
def E0 (μ : ℝ) : ℝ := C_half_star 0 1 μ

/-- **Theorem 2a (Exact Parametric 0-Reversal Formula):**
For all `μ > 0`, with `T₀ = sincInv(μ / (1 + μ)) ∈ (0, π)`:
  `E0(μ) = 2(1 + μ)(1 + μ - μ cos T₀) / T₀ = 2 μ² (T₀ - sin T₀ cos T₀) / sin² T₀`. -/
theorem E0_exact_formula {μ : ℝ} (hμ : 0 < μ) :
    let T0 := sincInv (μ / (1 + μ))
    E0 μ = 2 * (1 + μ) * (1 + μ - μ * Real.cos T0) / T0 ∧
    E0 μ = 2 * μ ^ 2 * (T0 - Real.sin T0 * Real.cos T0) / Real.sin T0 ^ 2 := by
  have hya : 0 < (0 : ℝ) + μ := by linarith
  have hab : (0 : ℝ) < 1 := by norm_num
  have hr0 : 0 < μ / (1 + μ) := div_pos hμ (by linarith)
  have hr1 : μ / (1 + μ) < 1 := (div_lt_one (by linarith)).mpr (by linarith)
  set T0 := sincInv (μ / (1 + μ))
  have hTm := sincInv_mem hr0 hr1
  have hTs := sinc_sincInv hr0 hr1
  have hT0 : T0 ≠ 0 := ne_of_gt hTm.1
  have hsin0 : Real.sin T0 ≠ 0 := ne_of_gt (Real.sin_pos_of_pos_of_lt_pi hTm.1 hTm.2)
  have h1μ : 1 + μ ≠ 0 := by linarith
  constructor
  · unfold E0 C_half_star
    simp only [zero_add, hμ, ↓reduceIte]
    rfl
  · have halt := C_half_star_regime1_alt hya hab
    unfold E0; rw [halt]; simp only [zero_add]
    change 2 * (1 + μ) ^ 2 * (T0 - Real.sin T0 * Real.cos T0) / T0 ^ 2 =
      2 * μ ^ 2 * (T0 - Real.sin T0 * Real.cos T0) / Real.sin T0 ^ 2
    have hrat : (1 + μ) / T0 = μ / Real.sin T0 := by
      unfold sinc at hTs
      change Real.sin T0 / T0 = μ / (1 + μ) at hTs
      field_simp [hT0, hsin0, h1μ] at hTs ⊢; linarith
    have hsq : (1 + μ) ^ 2 / T0 ^ 2 = μ ^ 2 / Real.sin T0 ^ 2 := by
      have := congrArg (fun z => z ^ 2) hrat
      simpa [div_pow] using this
    have hlhs : 2 * (1 + μ) ^ 2 * (T0 - Real.sin T0 * Real.cos T0) / T0 ^ 2 =
        2 * ((1 + μ) ^ 2 / T0 ^ 2) * (T0 - Real.sin T0 * Real.cos T0) := by ring
    have hrhs : 2 * μ ^ 2 * (T0 - Real.sin T0 * Real.cos T0) / Real.sin T0 ^ 2 =
        2 * (μ ^ 2 / Real.sin T0 ^ 2) * (T0 - Real.sin T0 * Real.cos T0) := by ring
    rw [hlhs, hrhs, hsq]

/-- **Theorem 2b (Exact Weak-Friction Limit of `E0(μ)`):** `E0(μ) → 2 / π` as `μ ↓ 0`. -/
theorem E0_tendsto_two_div_pi :
    Tendsto E0 (nhdsWithin 0 (Set.Ioi 0)) (nhds (2 / Real.pi)) := by
  have hT0_tend : Tendsto (fun μ => sincInv (μ / (1 + μ))) (nhdsWithin 0 (Set.Ioi 0)) (nhds Real.pi) := by
    rw [Metric.tendsto_nhds]
    intro ε hε
    set δ := min (ε / 2) (Real.pi / 2)
    have hδ0 : 0 < δ := lt_min (by linarith) (by linarith [Real.pi_pos])
    have hδ_lt_pi : Real.pi - δ ∈ Set.Ioo 0 Real.pi := ⟨by linarith [min_le_right (ε / 2) (Real.pi / 2)], by linarith⟩
    set r0 := sinc (Real.pi - δ)
    have hr0_pos : 0 < r0 := sinc_pos hδ_lt_pi.1 hδ_lt_pi.2
    have hr0_lt1 : r0 < 1 := sinc_lt_one hδ_lt_pi.1
    have hev1 : ∀ᶠ μ in nhdsWithin (0 : ℝ) (Set.Ioi 0), dist μ 0 < r0 :=
      eventually_nhdsWithin_of_eventually_nhds (Metric.eventually_nhds_iff.mpr ⟨r0, hr0_pos, fun _ h => h⟩)
    filter_upwards [hev1, self_mem_nhdsWithin] with μ hμ_dist hμ_pos
    have hμ0 : 0 < μ := hμ_pos
    have hμ_lt : μ < r0 := by
      rw [Real.dist_eq, sub_zero, abs_of_pos hμ0] at hμ_dist; exact hμ_dist
    have hrat_pos : 0 < μ / (1 + μ) := div_pos hμ0 (by linarith)
    have hrat_lt : μ / (1 + μ) < r0 := lt_of_lt_of_le (by rw [div_lt_iff₀ (by linarith)]; nlinarith) (le_of_lt hμ_lt)
    have hrat_lt1 : μ / (1 + μ) < 1 := lt_trans hrat_lt hr0_lt1
    have hTm := sincInv_mem hrat_pos hrat_lt1
    have hT_gt : Real.pi - δ < sincInv (μ / (1 + μ)) := by
      have h1 := sincInv_strictAntiOn ⟨hrat_pos, hrat_lt1⟩ ⟨hr0_pos, hr0_lt1⟩ hrat_lt
      rwa [sincInv_sinc hδ_lt_pi.1 hδ_lt_pi.2] at h1
    rw [Real.dist_eq, abs_lt]
    have hδ_le : δ ≤ ε / 2 := min_le_left _ _
    exact ⟨by linarith, by linarith [hTm.2]⟩
  have hform : Tendsto (fun μ => 2 * (1 + μ) * (1 + μ - μ * Real.cos (sincInv (μ / (1 + μ)))) /
      sincInv (μ / (1 + μ))) (nhdsWithin 0 (Set.Ioi 0)) (nhds (2 / Real.pi)) := by
    have hid : Tendsto (fun μ : ℝ => μ) (nhdsWithin 0 (Set.Ioi 0)) (nhds 0) :=
      tendsto_nhdsWithin_of_tendsto_nhds tendsto_id
    have hcos : Tendsto (fun μ => Real.cos (sincInv (μ / (1 + μ)))) (nhdsWithin 0 (Set.Ioi 0)) (nhds (Real.cos Real.pi)) :=
      (Real.continuous_cos.tendsto Real.pi).comp hT0_tend
    have hnum : Tendsto (fun μ => 2 * (1 + μ) * (1 + μ - μ * Real.cos (sincInv (μ / (1 + μ)))))
        (nhdsWithin 0 (Set.Ioi 0)) (nhds (2 * (1 + 0) * (1 + 0 - 0 * Real.cos Real.pi))) :=
      ((tendsto_const_nhds.mul (tendsto_const_nhds.add hid)).mul
        ((tendsto_const_nhds.add hid).sub (hid.mul hcos)))
    have hdiv := hnum.div hT0_tend (ne_of_gt Real.pi_pos)
    convert hdiv using 1
    · simp
  refine hform.congr' ?_
  filter_upwards [self_mem_nhdsWithin] with μ hμ
  exact (E0_exact_formula hμ).1.symm

end FrictionIsolator
