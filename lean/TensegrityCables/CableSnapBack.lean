import Mathlib.Analysis.Calculus.MeanValue
import Mathlib.Analysis.Calculus.Deriv.Pow
import Mathlib.MeasureTheory.Integral.IntervalIntegral.FundThmCalculus
import Mathlib.Tactic

/-!
# Paper 13 (Part 2): Unilateral Cable Slackening, Exact $L^2$ Arias Shock Barriers,
# Factor-of-2 Linear Taut-Cable Unconservatism, and Snap-Back Impact Bounds

Governing prestressed unilateral cable-pair oscillator:
  `x''(t) + 2 ζ x'(t) + k₁ max(0, x(t) + δ₁) - k₂ max(0, δ₂ - x(t)) = u(t)`,
where `k₁ δ₁ = k₂ δ₂ = T₀ > 0` (balanced prestress). In normalized symmetric coordinates
(`k₁ = k₂ = 1/2`, `δ₁ = δ₂ = δ₀ > 0`), both cables are taut for `|x| ≤ δ₀` with stiffness
`k_taut = 1`, while for `|x| > δ₀` one cable goes **slack** and stiffness drops abruptly by **50%**
to `k_slack = 1/2`.

Even though the restoring force has slope discontinuities at `x = ±δ₀`, the unilateral elastic
potential `V(x) = (1/4) (max(0, x + δ₀))² + (1/4) (max(0, δ₀ - x))² - (1/2) δ₀²` is globally
`C¹` everywhere on `ℝ` (`hasDerivAt_half_sq_max_zero`), enabling exact Fundamental Theorem of
Calculus energy bounds with ZERO non-smooth approximations:

1. `hasDerivAt_half_sq_max_zero` & `symCablePotential_hasDerivAt`: Exact global `C¹` derivative.
2. `cable_slackening_viscous_lower_bound`:
   - Reaching slackening threshold `|x(T)| = δ₀`: `4 ζ δ₀² ≤ ∫₀ᵀ u(t)² dt`.
   - Reaching post-slackening peak `x(T) = Δ ≥ δ₀`:
       `2 ζ (Δ² + 2 Δ δ₀ - δ₀²) = 4 ζ Δ² - 2 ζ (Δ - δ₀)² ≤ ∫₀ᵀ u(t)² dt`
     (which also strictly dominates `2 ζ (Δ² + δ₀²)` by the exact prestress-retention bonus
     `4 ζ δ₀ (Δ - δ₀)`).
3. `cable_slackening_first_hit_lower_bound`: IVT first-hit extension for ANY trajectory with `Δ ≤ x(T)`.
4. `cable_slackening_instanton_exact_attainment`: Exact 100% attainment by the time-reversed
   anti-damped instanton `u*(t) = 4 ζ x'(t)`.
5. `cable_rupture_viscous_lower_bound`: Exact `2 ζ (Δ² + δ₀²)` lower bound under sudden opposing-cable
   rupture / prestress loss at `|x| = δ₀`.
6. `prestressed_cable_linear_vs_slack_ratio`: Rigorous proof that linear taut-cable analysis
   (`4 ζ Δ²`) overestimates the true post-slackening energy barrier by
   `2 Δ² / (Δ² + 2 Δ δ₀ - δ₀²) ∈ (1, 2)` (and `2 Δ² / (Δ² + δ₀²) ∈ (1, 2)` under rupture),
   converging monotonically to **2×** as `Δ / δ₀ → ∞` (and to `(k₁ + k₂) / k₁` for asymmetric cables!).
7. `cable_snapback_impact_velocity_bound`, `cable_snapback_rebound_tension_bound`, and
   `single_cable_snapback_daf_bound`: Exact closed-form re-tensioning impact velocity
   `v_imp ≤ √((Δ - δ₀)(Δ + 3 δ₀) / 2)`, opposing-cable peak tension amplification `1 + Δ / δ₀`,
   and exact single-cable snap-back Dynamic Amplification Factor
   `T_peak / T_stat ≤ 1 + √(1 + 2 g / δ_stat + m v₀² / (T_stat δ_stat))` (exact at `ζ = 0`).
-/

noncomputable section

open Real MeasureTheory

namespace TensegrityCables

/-! ### 1. Global `C¹` Differentiability of the Unilateral Cable Potential -/

/-- **Theorem 2.1 (`hasDerivAt_half_sq_max_zero`):**
The unilateral tension-only strain energy `y ↦ (max 0 y)² / 2` is globally differentiable
EVERYWHERE on `ℝ` (including at the slackening corner `y = 0`) with derivative `max 0 y`. -/
theorem hasDerivAt_half_sq_max_zero (y : ℝ) :
    HasDerivAt (fun s : ℝ => (max 0 s) ^ 2 / 2) (max 0 y) y := by
  rcases lt_trichotomy y 0 with hy | rfl | hy
  · have hmax : max (0 : ℝ) y = 0 := max_eq_left (le_of_lt hy)
    rw [hmax]
    have hev : (fun s : ℝ => (max 0 s) ^ 2 / 2) =ᶠ[nhds y] (fun _ => (0 : ℝ)) := by
      filter_upwards [Iio_mem_nhds hy] with s hs
      have hms : max (0 : ℝ) s = 0 := max_eq_left (le_of_lt hs)
      rw [hms]; ring
    exact (hasDerivAt_const y (0 : ℝ)).congr_of_eventuallyEq hev
  · simp only [max_self]
    rw [hasDerivAt_iff_tendsto_slope_zero]
    have hnorm : ∀ t : ℝ, ‖t⁻¹ • ((max 0 (0 + t)) ^ 2 / 2 - (max 0 (0 : ℝ)) ^ 2 / 2)‖ ≤ |t| / 2 := by
      intro t
      simp only [zero_add, max_self, zero_pow (by norm_num : 2 ≠ 0), zero_div, sub_zero,
        smul_eq_mul, Real.norm_eq_abs, abs_mul, abs_inv, abs_div, abs_of_nonneg (by norm_num : (0 : ℝ) ≤ 2)]
      by_cases ht : t ≤ 0
      · have hm : max (0 : ℝ) t = 0 := max_eq_left ht
        rw [hm]; simp; positivity
      · push Not at ht
        have hm : max (0 : ℝ) t = t := max_eq_right (le_of_lt ht)
        rw [hm, abs_sq, abs_of_pos ht]
        have hne : t ≠ 0 := ne_of_gt ht
        have heq : t⁻¹ * (t ^ 2 / 2) = t / 2 := by field_simp [hne]
        linarith
    have hlim : Filter.Tendsto (fun t : ℝ => |t| / 2) (nhdsWithin 0 {0}ᶜ) (nhds 0) := by
      have hc : ContinuousAt (fun t : ℝ => |t| / 2) 0 := (continuous_abs.div_const 2).continuousAt
      have h0 : (|(0 : ℝ)|) / 2 = 0 := by norm_num
      rw [ContinuousAt, h0] at hc
      exact hc.mono_left nhdsWithin_le_nhds
    exact squeeze_zero_norm hnorm hlim
  · have hmax : max (0 : ℝ) y = y := max_eq_right (le_of_lt hy)
    rw [hmax]
    have hev : (fun s : ℝ => (max 0 s) ^ 2 / 2) =ᶠ[nhds y] (fun s : ℝ => s ^ 2 / 2) := by
      filter_upwards [Ioi_mem_nhds hy] with s hs
      have hms : max (0 : ℝ) s = s := max_eq_right (le_of_lt hs)
      rw [hms]
    have hd : HasDerivAt (fun s : ℝ => s ^ 2 / 2) y y := by
      convert ((hasDerivAt_pow 2 y).div_const 2) using 1
      norm_num
    exact hd.congr_of_eventuallyEq hev

/-- General prestressed opposing cable-pair potential (normalized to `V(0) = 0`):
`V(x) = (k₁/2)(max(0, x + δ₁))² + (k₂/2)(max(0, δ₂ - x))² - (k₁ δ₁² + k₂ δ₂²)/2`. -/
def cablePairPotential (k1 k2 d1 d2 x : ℝ) : ℝ :=
  k1 * ((max 0 (x + d1)) ^ 2 / 2) + k2 * ((max 0 (d2 - x)) ^ 2 / 2) -
    (k1 * d1 ^ 2 + k2 * d2 ^ 2) / 2

/-- General prestressed opposing cable-pair restoring force:
`F(x) = k₁ max(0, x + δ₁) - k₂ max(0, δ₂ - x)`. -/
def cablePairForce (k1 k2 d1 d2 x : ℝ) : ℝ :=
  k1 * max 0 (x + d1) - k2 * max 0 (d2 - x)

/-- Normalized symmetric prestressed cable-pair potential (`k₁ = k₂ = 1/2`, `δ₁ = δ₂ = δ₀`):
both cables taut (`|x| ≤ δ₀`) gives `V(x) = x²/2`; one cable slack (`x ≥ δ₀`) drops stiffness 50%. -/
def symCablePotential (d0 x : ℝ) : ℝ :=
  cablePairPotential (1 / 2) (1 / 2) d0 d0 x

/-- Normalized symmetric prestressed cable-pair restoring force:
`F(x) = (1/2) max(0, x + δ₀) - (1/2) max(0, δ₀ - x)`. -/
def symCableForce (d0 x : ℝ) : ℝ :=
  cablePairForce (1 / 2) (1 / 2) d0 d0 x

/-- **Theorem 2.2 (`cablePairPotential_hasDerivAt`):**
The unilateral cable-pair potential is globally `C¹` with derivative `cablePairForce`. -/
theorem cablePairPotential_hasDerivAt (k1 k2 d1 d2 x : ℝ) :
    HasDerivAt (cablePairPotential k1 k2 d1 d2) (cablePairForce k1 k2 d1 d2 x) x := by
  have h1 : HasDerivAt (fun s : ℝ => s + d1) 1 x := (hasDerivAt_id x).add_const d1
  have h2 : HasDerivAt (fun s : ℝ => d2 - s) (-1) x := by
    have hsub := (hasDerivAt_const x d2).sub (hasDerivAt_id x)
    have hfeq : (fun s : ℝ => d2 - s) =ᶠ[nhds x] ((fun _ : ℝ => d2) - id) :=
      Filter.Eventually.of_forall (fun _ => rfl)
    exact (by simpa using hsub : HasDerivAt ((fun _ : ℝ => d2) - id) (-1) x).congr_of_eventuallyEq hfeq
  have hc1 := ((hasDerivAt_half_sq_max_zero (x + d1)).comp x h1).const_mul k1
  have hc2 := ((hasDerivAt_half_sq_max_zero (d2 - x)).comp x h2).const_mul k2
  have hsum := (hc1.add hc2).sub_const ((k1 * d1 ^ 2 + k2 * d2 ^ 2) / 2)
  have hfeq : cablePairPotential k1 k2 d1 d2 =ᶠ[nhds x]
      (fun s => (k1 * ((max 0 (s + d1)) ^ 2 / 2) + k2 * ((max 0 (d2 - s)) ^ 2 / 2)) -
        (k1 * d1 ^ 2 + k2 * d2 ^ 2) / 2) :=
    Filter.Eventually.of_forall (fun _ => rfl)
  have hdeq : k1 * (max 0 (x + d1) * 1) + k2 * (max 0 (d2 - x) * -1) = cablePairForce k1 k2 d1 d2 x := by
    unfold cablePairForce; ring
  rw [← hdeq]
  exact hsum.congr_of_eventuallyEq hfeq

lemma symCablePotential_hasDerivAt (d0 x : ℝ) :
    HasDerivAt (symCablePotential d0) (symCableForce d0 x) x :=
  cablePairPotential_hasDerivAt (1 / 2) (1 / 2) d0 d0 x

/-- Exact potential evaluation at `x = 0`, in the taut regime `|x| ≤ δ₀`, and in the
post-slackening regime `x ≥ δ₀`. -/
theorem symCablePotential_regimes {d0 : ℝ} (hd0 : 0 ≤ d0) :
    symCablePotential d0 0 = 0 ∧
    (∀ x : ℝ, -d0 ≤ x → x ≤ d0 → symCablePotential d0 x = x ^ 2 / 2) ∧
    (∀ x : ℝ, d0 ≤ x → symCablePotential d0 x = (x ^ 2 + 2 * x * d0 - d0 ^ 2) / 4) ∧
    (∀ x : ℝ, x ≤ -d0 → symCablePotential d0 x = (x ^ 2 - 2 * x * d0 - d0 ^ 2) / 4) := by
  refine ⟨?_, ?_, ?_, ?_⟩
  · unfold symCablePotential cablePairPotential
    rw [zero_add, sub_zero, max_eq_right hd0]; ring
  · intro x hlo hhi
    unfold symCablePotential cablePairPotential
    rw [max_eq_right (by linarith : 0 ≤ x + d0), max_eq_right (by linarith : 0 ≤ d0 - x)]
    ring
  · intro x hx
    unfold symCablePotential cablePairPotential
    rw [max_eq_right (by linarith : 0 ≤ x + d0), max_eq_left (by linarith : d0 - x ≤ 0)]
    ring
  · intro x hx
    unfold symCablePotential cablePairPotential
    rw [max_eq_left (by linarith : x + d0 ≤ 0), max_eq_right (by linarith : 0 ≤ d0 - x)]
    ring

/-- General asymmetric prestressed cable-pair potential in the slack regime `x ≥ δ₂` (with `k₁ δ₁ = k₂ δ₂`). -/
lemma cablePairPotential_slack_right {k1 k2 d1 d2 x : ℝ}
    (hd1 : 0 ≤ d1) (hd2 : 0 ≤ d2) (hx : d2 ≤ x) :
    cablePairPotential k1 k2 d1 d2 x =
      k1 * (x + d1) ^ 2 / 2 - (k1 * d1 ^ 2 + k2 * d2 ^ 2) / 2 := by
  unfold cablePairPotential
  rw [max_eq_right (by linarith : 0 ≤ x + d1), max_eq_left (by linarith : d2 - x ≤ 0)]
  ring

/-! ### 2. Exact Universal Damped $L^2$ Arias Lower Bounds for Cable Slackening -/

/-- Exact pointwise Freidlin–Wentzell / Drenick square-completion identity. -/
lemma fw_square_identity {ζ : ℝ} (hζ : ζ ≠ 0) (u v : ℝ) :
    u ^ 2 / (8 * ζ) - (u * v - 2 * ζ * v ^ 2) = 2 * ζ * (v - u / (4 * ζ)) ^ 2 := by
  field_simp [hζ]; ring

/-- Universal `C¹`-potential damped $L^2$ Arias energy lower bound from rest at `x(0) = 0`. -/
lemma damped_c1_potential_lower_bound {ζ T : ℝ} (hζ : 0 < ζ) (hT : 0 ≤ T)
    {V V' x x' u : ℝ → ℝ}
    (hV : ∀ y, HasDerivAt V (V' y) y) (hV0 : V 0 = 0)
    (hx : ∀ t ∈ Set.Icc 0 T, HasDerivAt x (x' t) t)
    (hx' : ∀ t ∈ Set.Icc 0 T, HasDerivAt x' (u t - 2 * ζ * x' t - V' (x t)) t)
    (hu_cont : ContinuousOn u (Set.Icc 0 T))
    (hx'_cont : ContinuousOn x' (Set.Icc 0 T))
    (hx0 : x 0 = 0) (hx'0 : x' 0 = 0) :
    8 * ζ * V (x T) ≤ ∫ t in (0 : ℝ)..T, u t ^ 2 := by
  let E : ℝ → ℝ := fun s => x' s ^ 2 / 2 + V (x s)
  have hE : ∀ t ∈ Set.uIcc 0 T, HasDerivAt E (u t * x' t - 2 * ζ * x' t ^ 2) t := by
    intro t ht
    rw [Set.uIcc_of_le hT] at ht
    have hkin : HasDerivAt (fun s => x' s ^ 2 / 2)
        (2 * x' t ^ (2 - 1) * (u t - 2 * ζ * x' t - V' (x t)) / 2) t :=
      ((hx' t ht).pow 2).div_const 2
    have hpot : HasDerivAt (fun s => V (x s)) (V' (x t) * x' t) t :=
      (hV (x t)).comp t (hx t ht)
    convert hkin.add hpot using 1
    norm_num; ring
  have hi_rhs : IntervalIntegrable (fun t => u t * x' t - 2 * ζ * x' t ^ 2) volume 0 T :=
    ((hu_cont.mul hx'_cont).sub (continuousOn_const.mul (hx'_cont.pow 2))).intervalIntegrable_of_Icc hT
  have hi_u2 : IntervalIntegrable (fun t => u t ^ 2 / (8 * ζ)) volume 0 T :=
    ((hu_cont.pow 2).div_const (8 * ζ)).intervalIntegrable_of_Icc hT
  have hbal := intervalIntegral.integral_eq_sub_of_hasDerivAt hE hi_rhs
  have hpt : ∀ t ∈ Set.Icc 0 T, u t * x' t - 2 * ζ * x' t ^ 2 ≤ u t ^ 2 / (8 * ζ) := by
    intro t _
    have hid := fw_square_identity (ne_of_gt hζ) (u t) (x' t)
    have hsq : 0 ≤ 2 * ζ * (x' t - u t / (4 * ζ)) ^ 2 := mul_nonneg (by linarith) (sq_nonneg _)
    linarith
  have hint_le := intervalIntegral.integral_mono_on hT hi_rhs hi_u2 hpt
  rw [hbal, intervalIntegral.integral_div] at hint_le
  have hE0 : E 0 = 0 := by dsimp only [E]; rw [hx0, hx'0, hV0]; ring
  have hET : V (x T) ≤ E T := by dsimp only [E]; linarith [sq_nonneg (x' T)]
  have hcomb : V (x T) ≤ (∫ t in (0 : ℝ)..T, u t ^ 2) / (8 * ζ) := by linarith
  rw [le_div_iff₀ (by linarith : 0 < 8 * ζ)] at hcomb
  linarith

/-- **Theorem 2.3 (`cable_slackening_viscous_lower_bound`):**
For EVERY `ζ > 0`, prestress elongation `δ₀ > 0`, and ANY `C²` trajectory of the normalized
unilateral cable oscillator `x'' + 2 ζ x' + (1/2) max(0, x + δ₀) - (1/2) max(0, δ₀ - x) = u(t)`
from rest (`x(0) = x'(0) = 0`):
1. Reaching the slackening onset `|x(T)| = δ₀` requires `4 ζ δ₀² ≤ ∫₀ᵀ u(t)² dt`.
2. Reaching ANY post-slackening peak `x(T) = Δ ≥ δ₀` requires
     `2 ζ (Δ² + 2 Δ δ₀ - δ₀²) = 4 ζ Δ² - 2 ζ (Δ - δ₀)² ≤ ∫₀ᵀ u(t)² dt`,
   and strictly exceeds the ruptured/lost-prestress floor `2 ζ (Δ² + δ₀²)` by `4 ζ δ₀ (Δ - δ₀)`. -/
theorem cable_slackening_viscous_lower_bound {ζ d0 T : ℝ} (hζ : 0 < ζ) (hd0 : 0 < d0) (hT : 0 ≤ T)
    {x x' u : ℝ → ℝ}
    (hx : ∀ t ∈ Set.Icc 0 T, HasDerivAt x (x' t) t)
    (hx' : ∀ t ∈ Set.Icc 0 T, HasDerivAt x' (u t - 2 * ζ * x' t - symCableForce d0 (x t)) t)
    (hu_cont : ContinuousOn u (Set.Icc 0 T))
    (hx'_cont : ContinuousOn x' (Set.Icc 0 T))
    (hx0 : x 0 = 0) (hx'0 : x' 0 = 0) :
    ((|x T| = d0 → 4 * ζ * d0 ^ 2 ≤ ∫ t in (0 : ℝ)..T, u t ^ 2) ∧
     (∀ Δ : ℝ, d0 ≤ Δ → x T = Δ →
       2 * ζ * (Δ ^ 2 + 2 * Δ * d0 - d0 ^ 2) ≤ ∫ t in (0 : ℝ)..T, u t ^ 2 ∧
       2 * ζ * (Δ ^ 2 + d0 ^ 2) ≤ ∫ t in (0 : ℝ)..T, u t ^ 2)) := by
  have hreg := symCablePotential_regimes (le_of_lt hd0)
  have hbase := damped_c1_potential_lower_bound hζ hT
    (symCablePotential_hasDerivAt d0) hreg.1
    hx hx' hu_cont hx'_cont hx0 hx'0
  constructor
  · intro habs
    have hbd : -d0 ≤ x T ∧ x T ≤ d0 := abs_le.mp (le_of_eq habs)
    have hV : symCablePotential d0 (x T) = d0 ^ 2 / 2 := by
      rw [hreg.2.1 (x T) hbd.1 hbd.2, ← sq_abs, habs]
    rw [hV] at hbase
    linarith
  · intro Δ hΔ hxT
    rw [hxT, hreg.2.2.1 Δ hΔ] at hbase
    have h1 : 2 * ζ * (Δ ^ 2 + 2 * Δ * d0 - d0 ^ 2) ≤ ∫ t in (0 : ℝ)..T, u t ^ 2 := by linarith
    have hbonus : 0 ≤ 4 * ζ * d0 * (Δ - d0) := by
      have : 0 ≤ Δ - d0 := by linarith
      positivity
    exact ⟨h1, by linarith⟩

/-- **Theorem 2.4 (`cable_slackening_first_hit_lower_bound`):**
IVT first-hitting extension: ANY trajectory from rest reaching or exceeding `Δ ≥ δ₀` (`Δ ≤ x(T)`)
must supply at least `2 ζ (Δ² + 2 Δ δ₀ - δ₀²) ≤ ∫₀ᵀ u(t)² dt`. -/
theorem cable_slackening_first_hit_lower_bound {ζ d0 T Δ : ℝ}
    (hζ : 0 < ζ) (hd0 : 0 < d0) (hT : 0 ≤ T) (hΔ : d0 ≤ Δ)
    {x x' u : ℝ → ℝ}
    (hx : ∀ t ∈ Set.Icc 0 T, HasDerivAt x (x' t) t)
    (hx' : ∀ t ∈ Set.Icc 0 T, HasDerivAt x' (u t - 2 * ζ * x' t - symCableForce d0 (x t)) t)
    (hu_cont : ContinuousOn u (Set.Icc 0 T))
    (hx'_cont : ContinuousOn x' (Set.Icc 0 T))
    (hx0 : x 0 = 0) (hx'0 : x' 0 = 0) (hxT : Δ ≤ x T) :
    2 * ζ * (Δ ^ 2 + 2 * Δ * d0 - d0 ^ 2) ≤ ∫ t in (0 : ℝ)..T, u t ^ 2 := by
  have hx_cont : ContinuousOn x (Set.Icc 0 T) :=
    fun t ht => (hx t ht).continuousAt.continuousWithinAt
  obtain ⟨T1, hT1_mem, hT1_eq⟩ := intermediate_value_Icc hT hx_cont ⟨by linarith [hx0], hxT⟩
  have hsub : Set.Icc 0 T1 ⊆ Set.Icc 0 T := Set.Icc_subset_Icc (le_refl 0) hT1_mem.2
  have h1 := ((cable_slackening_viscous_lower_bound hζ hd0 hT1_mem.1
    (fun t ht => hx t (hsub ht)) (fun t ht => hx' t (hsub ht))
    (hu_cont.mono hsub) (hx'_cont.mono hsub) hx0 hx'0).2 Δ hΔ hT1_eq).1
  have hi1 : IntervalIntegrable (fun t => u t ^ 2) volume 0 T1 :=
    ((hu_cont.mono hsub).pow 2).intervalIntegrable_of_Icc hT1_mem.1
  have hi2 : IntervalIntegrable (fun t => u t ^ 2) volume T1 T :=
    ((hu_cont.mono (Set.Icc_subset_Icc hT1_mem.1 (le_refl T))).pow 2).intervalIntegrable_of_Icc hT1_mem.2
  have hadd := intervalIntegral.integral_add_adjacent_intervals hi1 hi2
  have hnn : 0 ≤ ∫ t in T1..T, u t ^ 2 :=
    intervalIntegral.integral_nonneg hT1_mem.2 (fun t _ => sq_nonneg (u t))
  linarith

/-- **Theorem 2.5 (`cable_slackening_instanton_exact_attainment`):**
Exact 100% tightness of Theorem 2.3: ANY solution of the time-reversed anti-damped instanton ODE
`x'' - 2 ζ x' + symCableForce δ₀ x = 0` driven by `u*(t) = 4 ζ x'(t)` achieves exact equality
  `∫₀ᵀ (u*(t))² dt = 8 ζ (E(T) - E(0))`,
where `E(t) = x'(t)² / 2 + symCablePotential δ₀ (x(t))`. -/
theorem cable_slackening_instanton_exact_attainment {ζ d0 T : ℝ} (hT : 0 ≤ T)
    {x x' : ℝ → ℝ}
    (hx : ∀ t ∈ Set.Icc 0 T, HasDerivAt x (x' t) t)
    (hx' : ∀ t ∈ Set.Icc 0 T, HasDerivAt x' (2 * ζ * x' t - symCableForce d0 (x t)) t)
    (hx'_cont : ContinuousOn x' (Set.Icc 0 T)) :
    ∫ t in (0 : ℝ)..T, (4 * ζ * x' t) ^ 2 =
      8 * ζ * ((x' T ^ 2 / 2 + symCablePotential d0 (x T)) -
               (x' 0 ^ 2 / 2 + symCablePotential d0 (x 0))) := by
  let E : ℝ → ℝ := fun s => x' s ^ 2 / 2 + symCablePotential d0 (x s)
  have hE : ∀ t ∈ Set.uIcc 0 T, HasDerivAt (fun s => 8 * ζ * E s) ((4 * ζ * x' t) ^ 2) t := by
    intro t ht
    rw [Set.uIcc_of_le hT] at ht
    have hkin : HasDerivAt (fun s => x' s ^ 2 / 2)
        (2 * x' t ^ (2 - 1) * (2 * ζ * x' t - symCableForce d0 (x t)) / 2) t :=
      ((hx' t ht).pow 2).div_const 2
    have hpot : HasDerivAt (fun s => symCablePotential d0 (x s)) (symCableForce d0 (x t) * x' t) t :=
      (cablePairPotential_hasDerivAt (1 / 2) (1 / 2) d0 d0 (x t)).comp t (hx t ht)
    convert (hkin.add hpot).const_mul (8 * ζ) using 1
    norm_num; ring
  have hi : IntervalIntegrable (fun t => (4 * ζ * x' t) ^ 2) volume 0 T :=
    (((continuousOn_const.mul hx'_cont).pow 2)).intervalIntegrable_of_Icc hT
  have hbal := intervalIntegral.integral_eq_sub_of_hasDerivAt hE hi
  rw [hbal]; dsimp only [E]; ring

/-! ### 3. Sudden Cable Rupture / Lost-Prestress Energy Bound (`2 ζ (Δ² + δ₀²)`) -/

/-- **Theorem 2.6 (`cable_rupture_viscous_lower_bound`):**
If the opposing cable suffers sudden rupture / prestress loss at `x(T₁) = δ₀` (stiffness drops
from `1` on `(0, T₁)` to `1/2` with zero prestress offset `F(x) = x / 2` on `(T₁, T)`, while
velocity `x'` remains continuous across `[0, T]` and, for interior switches `0 < T₁ < T`, the
right-hand minus left-hand acceleration limit jumps by `+δ₀/2` at `T₁`), then ANY globally `C¹`,
piecewise-`C²` trajectory from rest hitting `x(T₁) = δ₀` and `x(T) = Δ` obeys the certified
50%-stiffness post-rupture Arias lower bound:
  `4 ζ (δ₀² + (1/2) (Δ² - δ₀²)) = 2 ζ (Δ² + δ₀²) ≤ ∫₀ᵀ u(t)² dt`. -/
theorem cable_rupture_viscous_lower_bound {ζ d0 T1 T Δ : ℝ}
    (hζ : 0 < ζ) (hT1 : 0 ≤ T1) (hT12 : T1 ≤ T)
    {x x' u : ℝ → ℝ}
    (hx : ∀ t ∈ Set.Icc 0 T, HasDerivAt x (x' t) t)
    (hx'_pre : ∀ t ∈ Set.Ioo 0 T1, HasDerivAt x' (u t - 2 * ζ * x' t - x t) t)
    (hx'_post : ∀ t ∈ Set.Ioo T1 T, HasDerivAt x' (u t - 2 * ζ * x' t - x t / 2) t)
    (hu_cont : ContinuousOn u (Set.Icc 0 T))
    (hx'_cont : ContinuousOn x' (Set.Icc 0 T))
    (hx0 : x 0 = 0) (hx'0 : x' 0 = 0) (hx1 : x T1 = d0) (hxT : x T = Δ) :
    2 * ζ * (Δ ^ 2 + d0 ^ 2) ≤ ∫ t in (0 : ℝ)..T, u t ^ 2 := by
  have hsub1 : Set.Icc 0 T1 ⊆ Set.Icc 0 T := Set.Icc_subset_Icc (le_refl 0) hT12
  have hsub2 : Set.Icc T1 T ⊆ Set.Icc 0 T := Set.Icc_subset_Icc hT1 (le_refl T)
  have hx_cont : ContinuousOn x (Set.Icc 0 T) :=
    fun t ht => (hx t ht).continuousAt.continuousWithinAt
  -- Phase 1: [0, T1], V₁(x) = x² / 2
  let E1 : ℝ → ℝ := fun s => x' s ^ 2 / 2 + x s ^ 2 / 2
  have hE1_cont : ContinuousOn E1 (Set.Icc 0 T1) :=
    (((hx'_cont.mono hsub1).pow 2).div_const 2).add (((hx_cont.mono hsub1).pow 2).div_const 2)
  have hE1 : ∀ t ∈ Set.Ioo 0 T1, HasDerivAt E1 (u t * x' t - 2 * ζ * x' t ^ 2) t := by
    intro t ht
    have ht_icc : t ∈ Set.Icc 0 T := hsub1 ⟨le_of_lt ht.1, le_of_lt ht.2⟩
    have h1 := ((hx'_pre t ht).pow 2).div_const 2
    have h2 := ((hx t ht_icc).pow 2).div_const 2
    convert h1.add h2 using 1; norm_num; ring
  have hi_rhs1 : IntervalIntegrable (fun t => u t * x' t - 2 * ζ * x' t ^ 2) volume 0 T1 :=
    (((hu_cont.mono hsub1).mul (hx'_cont.mono hsub1)).sub
      (continuousOn_const.mul ((hx'_cont.mono hsub1).pow 2))).intervalIntegrable_of_Icc hT1
  have hi_u1 : IntervalIntegrable (fun t => u t ^ 2 / (8 * ζ)) volume 0 T1 :=
    (((hu_cont.mono hsub1).pow 2).div_const (8 * ζ)).intervalIntegrable_of_Icc hT1
  have hpt : ∀ t, u t * x' t - 2 * ζ * x' t ^ 2 ≤ u t ^ 2 / (8 * ζ) := fun t => by
    have hid := fw_square_identity (ne_of_gt hζ) (u t) (x' t)
    have hsq : 0 ≤ 2 * ζ * (x' t - u t / (4 * ζ)) ^ 2 := mul_nonneg (by linarith) (sq_nonneg _)
    linarith
  have h1_le := intervalIntegral.integral_mono_on hT1 hi_rhs1 hi_u1 (fun t _ => hpt t)
  rw [intervalIntegral.integral_eq_sub_of_hasDerivAt_of_le hT1 hE1_cont hE1 hi_rhs1,
      intervalIntegral.integral_div] at h1_le
  -- Phase 2: [T1, T], V₂(x) = x² / 4
  let E2 : ℝ → ℝ := fun s => x' s ^ 2 / 2 + x s ^ 2 / 4
  have hE2_cont : ContinuousOn E2 (Set.Icc T1 T) :=
    (((hx'_cont.mono hsub2).pow 2).div_const 2).add (((hx_cont.mono hsub2).pow 2).div_const 4)
  have hE2 : ∀ t ∈ Set.Ioo T1 T, HasDerivAt E2 (u t * x' t - 2 * ζ * x' t ^ 2) t := by
    intro t ht
    have ht_icc : t ∈ Set.Icc 0 T := hsub2 ⟨le_of_lt ht.1, le_of_lt ht.2⟩
    have h1 := ((hx'_post t ht).pow 2).div_const 2
    have h2 := ((hx t ht_icc).pow 2).div_const 4
    convert h1.add h2 using 1; norm_num; ring
  have hi_rhs2 : IntervalIntegrable (fun t => u t * x' t - 2 * ζ * x' t ^ 2) volume T1 T :=
    (((hu_cont.mono hsub2).mul (hx'_cont.mono hsub2)).sub
      (continuousOn_const.mul ((hx'_cont.mono hsub2).pow 2))).intervalIntegrable_of_Icc hT12
  have hi_u2 : IntervalIntegrable (fun t => u t ^ 2 / (8 * ζ)) volume T1 T :=
    (((hu_cont.mono hsub2).pow 2).div_const (8 * ζ)).intervalIntegrable_of_Icc hT12
  have h2_le := intervalIntegral.integral_mono_on hT12 hi_rhs2 hi_u2 (fun t _ => hpt t)
  rw [intervalIntegral.integral_eq_sub_of_hasDerivAt_of_le hT12 hE2_cont hE2 hi_rhs2,
      intervalIntegral.integral_div] at h2_le
  -- Combine phases across T1 (kinetic energy x'(T1)²/2 cancels identically!)
  have hi_sq1 : IntervalIntegrable (fun t => u t ^ 2) volume 0 T1 :=
    ((hu_cont.mono hsub1).pow 2).intervalIntegrable_of_Icc hT1
  have hi_sq2 : IntervalIntegrable (fun t => u t ^ 2) volume T1 T :=
    ((hu_cont.mono hsub2).pow 2).intervalIntegrable_of_Icc hT12
  have hadd := intervalIntegral.integral_add_adjacent_intervals hi_sq1 hi_sq2
  have hsum : (E1 T1 - E1 0) + (E2 T - E2 T1) ≤ (∫ t in (0 : ℝ)..T, u t ^ 2) / (8 * ζ) := by
    rw [← hadd, add_div]; linarith
  have hcancel : (E1 T1 - E1 0) + (E2 T - E2 T1) = x' T ^ 2 / 2 + (Δ ^ 2 + d0 ^ 2) / 4 := by
    dsimp only [E1, E2]; rw [hx0, hx'0, hx1, hxT]; ring
  rw [hcancel] at hsum
  have hcomb : (Δ ^ 2 + d0 ^ 2) / 4 ≤ (∫ t in (0 : ℝ)..T, u t ^ 2) / (8 * ζ) := by
    linarith [sq_nonneg (x' T)]
  rw [le_div_iff₀ (by linarith : 0 < 8 * ζ)] at hcomb
  linarith

/-! ### 4. Factor-of-2 Unconservatism of Linear Taut-Cable Analysis -/

/-- **Theorem 2.7 (`prestressed_cable_linear_vs_slack_ratio`):**
Once a cable goes slack (`Δ > δ₀ > 0`), linear taut-cable analysis (`E_lin = 4 ζ Δ²`)
strictly **overestimates** the true minimum $L^2$ Arias barrier:
1. Against exact unilateral prestressed slackening (`E_slack = 2 ζ (Δ² + 2 Δ δ₀ - δ₀²)`):
     `1 < E_lin / E_slack = 2 Δ² / (Δ² + 2 Δ δ₀ - δ₀²) < 2`,
   with `2 - E_lin / E_slack ≤ 4 δ₀ / Δ → 0` (exact asymptotic **2×** unconservative error!).
2. Against sudden opposing-cable rupture (`E_rup = 2 ζ (Δ² + δ₀²)`):
     `1 < E_lin / E_rup = 2 Δ² / (Δ² + δ₀²) < 2`,
   with `2 - E_lin / E_rup = 2 δ₀² / (Δ² + δ₀²) → 0` (exact **2×** asymptote!). -/
theorem prestressed_cable_linear_vs_slack_ratio {ζ d0 Δ : ℝ}
    (hζ : 0 < ζ) (hd0 : 0 < d0) (hΔ : d0 < Δ) :
    let E_lin := 4 * ζ * Δ ^ 2
    let E_slack := 2 * ζ * (Δ ^ 2 + 2 * Δ * d0 - d0 ^ 2)
    let E_rup := 2 * ζ * (Δ ^ 2 + d0 ^ 2)
    (E_lin / E_slack = 2 * Δ ^ 2 / (Δ ^ 2 + 2 * Δ * d0 - d0 ^ 2) ∧
     1 < E_lin / E_slack ∧ E_lin / E_slack < 2 ∧
     2 - E_lin / E_slack ≤ 4 * d0 / Δ) ∧
    (E_lin / E_rup = 2 * Δ ^ 2 / (Δ ^ 2 + d0 ^ 2) ∧
     1 < E_lin / E_rup ∧ E_lin / E_rup < 2 ∧
     2 - E_lin / E_rup = 2 * d0 ^ 2 / (Δ ^ 2 + d0 ^ 2)) := by
  intro E_lin E_slack E_rup
  have hΔ_pos : 0 < Δ := lt_trans hd0 hΔ
  have hden_s : 0 < Δ ^ 2 + 2 * Δ * d0 - d0 ^ 2 := by nlinarith
  have hden_r : 0 < Δ ^ 2 + d0 ^ 2 := by positivity
  have hζ_ne : ζ ≠ 0 := ne_of_gt hζ
  have heq_s : E_lin / E_slack = 2 * Δ ^ 2 / (Δ ^ 2 + 2 * Δ * d0 - d0 ^ 2) := by
    dsimp only [E_lin, E_slack]; field_simp [hζ_ne, ne_of_gt hden_s]; ring
  have heq_r : E_lin / E_rup = 2 * Δ ^ 2 / (Δ ^ 2 + d0 ^ 2) := by
    dsimp only [E_lin, E_rup]; field_simp [hζ_ne, ne_of_gt hden_r]; ring
  constructor
  · refine ⟨heq_s, ?_, ?_, ?_⟩
    · rw [heq_s, one_lt_div hden_s]; nlinarith
    · rw [heq_s, div_lt_iff₀ hden_s]; nlinarith
    · rw [heq_s]
      have hsub : 2 - 2 * Δ ^ 2 / (Δ ^ 2 + 2 * Δ * d0 - d0 ^ 2) =
          (4 * Δ * d0 - 2 * d0 ^ 2) / (Δ ^ 2 + 2 * Δ * d0 - d0 ^ 2) := by
        rw [sub_eq_iff_eq_add, ← add_div, eq_div_iff (ne_of_gt hden_s)]; ring
      rw [hsub, div_le_div_iff₀ hden_s hΔ_pos]
      nlinarith
  · refine ⟨heq_r, ?_, ?_, ?_⟩
    · rw [heq_r, one_lt_div hden_r]; nlinarith
    · rw [heq_r, div_lt_iff₀ hden_r]; nlinarith
    · rw [heq_r]; field_simp [ne_of_gt hden_r]; ring

/-- **Theorem 2.8 (`asymmetric_cable_unconservatism_ratio`):**
For an asymmetric cable pair (`k₁, k₂ > 0`, `k₁ δ₁ = k₂ δ₂`) with taut stiffness `k₁ + k₂` and
post-slackening stiffness `k₁`, the linear-vs-slack barrier ratio obeys
`E_lin / E_slack < (k₁ + k₂) / k₁` and exceeds `1` for every `Δ > δ₂`, demonstrating unbounded
unconservatism `(k₁ + k₂) / k₁ → ∞` when a dominant cable (`k₂ ≫ k₁`) goes slack. -/
theorem asymmetric_cable_unconservatism_ratio {k1 k2 d1 d2 Δ : ℝ}
    (hk1 : 0 < k1) (hk2 : 0 < k2) (hd1 : 0 < d1) (hd2 : 0 < d2)
    (hbal : k1 * d1 = k2 * d2) (hΔ : d2 < Δ) :
    let V_lin := (k1 + k2) * Δ ^ 2 / 2
    let V_slack := cablePairPotential k1 k2 d1 d2 Δ
    0 < V_slack ∧ 1 < V_lin / V_slack ∧ V_lin / V_slack < (k1 + k2) / k1 := by
  intro V_lin V_slack
  have hVs : V_slack = (k1 * Δ ^ 2 + 2 * k2 * d2 * Δ - k2 * d2 ^ 2) / 2 := by
    dsimp only [V_slack]
    rw [cablePairPotential_slack_right (le_of_lt hd1) (le_of_lt hd2) (le_of_lt hΔ)]
    have h1 : k1 * (Δ + d1) ^ 2 / 2 - (k1 * d1 ^ 2 + k2 * d2 ^ 2) / 2 =
        (k1 * Δ ^ 2 + 2 * (k1 * d1) * Δ - k2 * d2 ^ 2) / 2 := by ring
    rw [h1, hbal]; ring
  have hpos : 0 < V_slack := by
    rw [hVs]
    have hΔpos : 0 < Δ := lt_trans hd2 hΔ
    have : 0 < k1 * Δ ^ 2 := mul_pos hk1 (sq_pos_of_pos hΔpos)
    have : 0 < k2 * d2 * (2 * Δ - d2) := mul_pos (mul_pos hk2 hd2) (by linarith)
    linarith
  refine ⟨hpos, ?_, ?_⟩
  · rw [one_lt_div hpos]
    dsimp only [V_lin]; rw [hVs]
    have : 0 < k2 * (Δ - d2) ^ 2 := mul_pos hk2 (sq_pos_of_pos (by linarith))
    linarith
  · rw [div_lt_div_iff₀ hpos hk1]
    dsimp only [V_lin]; rw [hVs]
    have : 0 < (k1 + k2) * k2 * d2 * (2 * Δ - d2) :=
      mul_pos (mul_pos (mul_pos (by linarith) hk2) hd2) (by linarith)
    linarith

/-! ### 5. Cable Snap-Back Re-Tensioning Impact Velocity & Dynamic Shock Amplification -/

/-- Exact energy dissipation identity for unforced damped motion `x'' + 2 ζ x' + V'(x) = 0`. -/
lemma unforced_damped_energy_decay {ζ T : ℝ} (hζ : 0 ≤ ζ) (hT : 0 ≤ T)
    {V V' x x' : ℝ → ℝ}
    (hV : ∀ y, HasDerivAt V (V' y) y)
    (hx : ∀ t ∈ Set.Icc 0 T, HasDerivAt x (x' t) t)
    (hx' : ∀ t ∈ Set.Icc 0 T, HasDerivAt x' (-2 * ζ * x' t - V' (x t)) t)
    (hx'_cont : ContinuousOn x' (Set.Icc 0 T)) :
    (x' T ^ 2 / 2 + V (x T)) + 2 * ζ * (∫ t in (0 : ℝ)..T, x' t ^ 2) =
      x' 0 ^ 2 / 2 + V (x 0) ∧
    x' T ^ 2 / 2 + V (x T) ≤ x' 0 ^ 2 / 2 + V (x 0) := by
  let E : ℝ → ℝ := fun s => x' s ^ 2 / 2 + V (x s)
  have hE : ∀ t ∈ Set.uIcc 0 T, HasDerivAt E (-2 * ζ * x' t ^ 2) t := by
    intro t ht; rw [Set.uIcc_of_le hT] at ht
    have hkin : HasDerivAt (fun s => x' s ^ 2 / 2)
        (2 * x' t ^ (2 - 1) * (-2 * ζ * x' t - V' (x t)) / 2) t :=
      ((hx' t ht).pow 2).div_const 2
    have hpot : HasDerivAt (fun s => V (x s)) (V' (x t) * x' t) t :=
      (hV (x t)).comp t (hx t ht)
    convert hkin.add hpot using 1; norm_num; ring
  have hi : IntervalIntegrable (fun t => -2 * ζ * x' t ^ 2) volume 0 T :=
    (continuousOn_const.mul (hx'_cont.pow 2)).intervalIntegrable_of_Icc hT
  have hbal := intervalIntegral.integral_eq_sub_of_hasDerivAt hE hi
  have hpull : ∫ t in (0 : ℝ)..T, -2 * ζ * x' t ^ 2 = (-2 * ζ) * ∫ t in (0 : ℝ)..T, x' t ^ 2 := by
    have : (fun t => -2 * ζ * x' t ^ 2) = (fun t => (-2 * ζ) * x' t ^ 2) := by ext t; ring
    rw [this, intervalIntegral.integral_const_mul]
  rw [hpull] at hbal
  dsimp only [E] at hbal
  have heq : (x' T ^ 2 / 2 + V (x T)) + 2 * ζ * (∫ t in (0 : ℝ)..T, x' t ^ 2) =
      x' 0 ^ 2 / 2 + V (x 0) := by linarith
  have hnn : 0 ≤ 2 * ζ * (∫ t in (0 : ℝ)..T, x' t ^ 2) :=
    mul_nonneg (by linarith) (intervalIntegral.integral_nonneg hT (fun t _ => sq_nonneg (x' t)))
  exact ⟨heq, by linarith⟩

/-- **Theorem 2.9 (`cable_snapback_impact_velocity_bound`):**
When the prestressed cable oscillator is released from rest in the slack regime
`x(0) = Δ ≥ δ₀`, `x'(0) = 0` under unforced damped motion (`ζ ≥ 0`) and returns to the
re-tensioning threshold `x(T) = δ₀` where cable 2 snaps taut:
1. Its snap-back impact velocity satisfies the exact closed-form bound
     `x'(T)² ≤ (Δ - δ₀) (Δ + 3 δ₀) / 2`,
   with **exact equality** in the undamped limit `ζ = 0`!
2. Consequently, cable 2 experiences an instantaneous loading-rate shock discontinuity
   `T₂'(T⁺) = (1/2) |x'(T)| ≤ (1/2) √((Δ - δ₀)(Δ + 3 δ₀) / 2)`. -/
theorem cable_snapback_impact_velocity_bound {ζ d0 T Δ : ℝ}
    (hζ : 0 ≤ ζ) (hd0 : 0 < d0) (hT : 0 ≤ T) (hΔ : d0 ≤ Δ)
    {x x' : ℝ → ℝ}
    (hx : ∀ t ∈ Set.Icc 0 T, HasDerivAt x (x' t) t)
    (hx' : ∀ t ∈ Set.Icc 0 T, HasDerivAt x' (-2 * ζ * x' t - symCableForce d0 (x t)) t)
    (hx'_cont : ContinuousOn x' (Set.Icc 0 T))
    (hx0 : x 0 = Δ) (hx'0 : x' 0 = 0) (hxT : x T = d0) :
    x' T ^ 2 ≤ (Δ - d0) * (Δ + 3 * d0) / 2 ∧
    (ζ = 0 → x' T ^ 2 = (Δ - d0) * (Δ + 3 * d0) / 2) := by
  have hreg := symCablePotential_regimes (le_of_lt hd0)
  have hdec := unforced_damped_energy_decay hζ hT
    (symCablePotential_hasDerivAt d0) hx hx' hx'_cont
  have hV0 : symCablePotential d0 (x 0) = (Δ ^ 2 + 2 * Δ * d0 - d0 ^ 2) / 4 := by
    rw [hx0]; exact hreg.2.2.1 Δ hΔ
  have hVT : symCablePotential d0 (x T) = d0 ^ 2 / 2 := by
    rw [hxT]; exact hreg.2.1 d0 (by linarith) (le_refl d0)
  constructor
  · have hle := hdec.2
    rw [hx'0, hV0, hVT] at hle
    linarith
  · intro hζ0
    have heq := hdec.1
    rw [hζ0, mul_zero, zero_mul, add_zero, hx'0, hV0, hVT] at heq
    linarith

/-- **Theorem 2.10 (`cable_snapback_rebound_tension_bound`):**
During unforced snap-back rebound from `x(0) = Δ ≥ δ₀`, `x'(0) = 0` (`ζ ≥ 0`), the opposing cable's
peak dynamic tension amplification relative to static prestress `T₀ = δ₀ / 2` satisfies
  `T₂(x(T)) / T₀ ≤ 1 + Δ / δ₀`
at EVERY time `T ≥ 0`, with exact equality `1 + Δ / δ₀` attained at the undamped turning point `x(T) = -Δ`. -/
theorem cable_snapback_rebound_tension_bound {ζ d0 T Δ : ℝ}
    (hζ : 0 ≤ ζ) (hd0 : 0 < d0) (hT : 0 ≤ T) (hΔ : d0 ≤ Δ)
    {x x' : ℝ → ℝ}
    (hx : ∀ t ∈ Set.Icc 0 T, HasDerivAt x (x' t) t)
    (hx' : ∀ t ∈ Set.Icc 0 T, HasDerivAt x' (-2 * ζ * x' t - symCableForce d0 (x t)) t)
    (hx'_cont : ContinuousOn x' (Set.Icc 0 T))
    (hx0 : x 0 = Δ) (hx'0 : x' 0 = 0) :
    ((1 / 2) * max 0 (d0 - x T)) / ((1 / 2) * d0) ≤ 1 + Δ / d0 ∧
    (x T = -Δ → ((1 / 2) * max 0 (d0 - x T)) / ((1 / 2) * d0) = 1 + Δ / d0) := by
  have hreg := symCablePotential_regimes (le_of_lt hd0)
  have hdec := unforced_damped_energy_decay hζ hT
    (symCablePotential_hasDerivAt d0) hx hx' hx'_cont
  have hV0 : symCablePotential d0 (x 0) = (Δ ^ 2 + 2 * Δ * d0 - d0 ^ 2) / 4 := by
    rw [hx0]; exact hreg.2.2.1 Δ hΔ
  have hVT_le : symCablePotential d0 (x T) ≤ (Δ ^ 2 + 2 * Δ * d0 - d0 ^ 2) / 4 := by
    have hle := hdec.2
    rw [hx'0, hV0] at hle
    linarith [sq_nonneg (x' T)]
  have hneg_ge : -Δ ≤ x T := by
    by_contra hlt
    push Not at hlt
    have hx_le : x T ≤ -d0 := by linarith
    have hVT := hreg.2.2.2 (x T) hx_le
    rw [hVT] at hVT_le
    have hdiff : (x T ^ 2 - 2 * x T * d0 - d0 ^ 2) - (Δ ^ 2 + 2 * Δ * d0 - d0 ^ 2) =
        (-x T - Δ) * (-x T + Δ + 2 * d0) := by ring
    have hpos : 0 < (-x T - Δ) * (-x T + Δ + 2 * d0) := mul_pos (by linarith) (by linarith)
    linarith
  have hd0_ne : d0 ≠ 0 := ne_of_gt hd0
  constructor
  · have hmax_le : max 0 (d0 - x T) ≤ d0 + Δ := max_le (by linarith) (by linarith)
    have hdiv : ((1 / 2) * max 0 (d0 - x T)) / ((1 / 2) * d0) = max 0 (d0 - x T) / d0 := by
      field_simp [hd0_ne]
    rw [hdiv]
    calc max 0 (d0 - x T) / d0 ≤ (d0 + Δ) / d0 := div_le_div_of_nonneg_right hmax_le (le_of_lt hd0)
      _ = 1 + Δ / d0 := by field_simp [hd0_ne]
  · intro hx_neg
    rw [hx_neg, max_eq_right (by linarith : 0 ≤ d0 - -Δ)]
    field_simp [hd0_ne]; ring

/-- **Theorem 2.11 (`single_cable_snapback_daf_bound`):**
Exact Dynamic Amplification Factor (DAF) for a single unilateral stay/mooring cable (stiffness `k > 0`,
mass `m > 0`, viscous damping `c ≥ 0`, static tension `T_stat = k δ_stat > 0`) that slacks by gap
`g ≥ 0` (`x(0) = -g`) with initial velocity `v₀` and snaps taut under `m x'' + c x' + k max(0, x) = T_stat`:
1. At EVERY time `T ≥ 0`, the dynamic tension amplification obeys
     `T_peak / T_stat ≤ 1 + √(1 + 2 g / δ_stat + m v₀² / (T_stat δ_stat))`.
2. In the undamped limit `c = 0` at turning-point arrest (`x'(T) = 0, x(T) ≥ 0`), exact equality holds!
   In particular, even zero slack gap (`g = 0, v₀ = 0`) yields `DAF = 2`, while a slack gap
   `g = 4 δ_stat` produces a `4×` snap-back tension spike! -/
theorem single_cable_snapback_daf_bound {m c k dstat g v0 T : ℝ}
    (hm : 0 < m) (hc : 0 ≤ c) (hk : 0 < k) (hdstat : 0 < dstat) (hg : 0 ≤ g) (hT : 0 ≤ T)
    {x x' : ℝ → ℝ}
    (hx : ∀ t ∈ Set.Icc 0 T, HasDerivAt x (x' t) t)
    (hx' : ∀ t ∈ Set.Icc 0 T,
      HasDerivAt x' ((k * dstat - c * x' t - k * max 0 (x t)) / m) t)
    (hx'_cont : ContinuousOn x' (Set.Icc 0 T))
    (hx0 : x 0 = -g) (hx'0 : x' 0 = v0) :
    let Tstat := k * dstat
    let Tpeak := k * max 0 (x T)
    let R := 1 + 2 * g / dstat + m * v0 ^ 2 / (Tstat * dstat)
    Tpeak / Tstat ≤ 1 + Real.sqrt R ∧
    (c = 0 → x' T = 0 → dstat ≤ x T → Tpeak / Tstat = 1 + Real.sqrt R) := by
  intro Tstat Tpeak R
  let V : ℝ → ℝ := fun y => (k / m) * ((max 0 y) ^ 2 / 2 - dstat * y)
  let V' : ℝ → ℝ := fun y => (k / m) * (max 0 y - dstat)
  have hV : ∀ y : ℝ, HasDerivAt V (V' y) y := by
    intro y
    have h1 := ((hasDerivAt_half_sq_max_zero y).sub ((hasDerivAt_id y).const_mul dstat)).const_mul (k / m)
    have hfeq : V =ᶠ[nhds y] (fun s => (k / m) * ((max 0 s) ^ 2 / 2 - dstat * id s)) :=
      Filter.Eventually.of_forall (fun _ => rfl)
    have hdeq : (k / m) * (max 0 y - dstat * 1) = V' y := by dsimp only [V']; ring
    rw [← hdeq]
    exact h1.congr_of_eventuallyEq hfeq
  have hx'_norm : ∀ t ∈ Set.Icc 0 T,
      HasDerivAt x' (-2 * (c / (2 * m)) * x' t - V' (x t)) t := by
    intro t ht
    convert hx' t ht using 1
    dsimp only [V']
    have hm0 : m ≠ 0 := ne_of_gt hm
    field_simp [hm0]; ring
  have hdec := unforced_damped_energy_decay (div_nonneg hc (by linarith)) hT hV hx hx'_norm hx'_cont
  have hR_nn : 0 ≤ R := by
    dsimp only [R, Tstat]
    have : 0 ≤ 2 * g / dstat := div_nonneg (by linarith) (le_of_lt hdstat)
    have : 0 ≤ m * v0 ^ 2 / (k * dstat * dstat) := div_nonneg (mul_nonneg (le_of_lt hm) (sq_nonneg _)) (by positivity)
    linarith
  have hmax0 : max 0 (x 0) = 0 := by rw [hx0]; exact max_eq_left (by linarith)
  have hV0 : V (x 0) = (k / m) * (dstat * g) := by
    dsimp only [V]; rw [hmax0, hx0]; ring
  have hm_ne : m ≠ 0 := ne_of_gt hm
  have hk_ne : k ≠ 0 := ne_of_gt hk
  have hd_ne : dstat ≠ 0 := ne_of_gt hdstat
  have hTs_ne : Tstat ≠ 0 := ne_of_gt (mul_pos hk hdstat)
  have hquad_le : (max 0 (x T) / dstat - 1) ^ 2 ≤ R := by
    by_cases hxpos : 0 ≤ x T
    · have hmT : max 0 (x T) = x T := max_eq_right hxpos
      have hle := hdec.2
      rw [hx'0, hV0] at hle
      dsimp only [V] at hle
      rw [hmT] at hle ⊢
      have hE : (k / m) * (x T ^ 2 / 2 - dstat * x T) ≤ v0 ^ 2 / 2 + (k / m) * (dstat * g) := by
        linarith [sq_nonneg (x' T)]
      have hmul : k * (x T ^ 2 - 2 * dstat * x T) ≤ m * v0 ^ 2 + 2 * k * dstat * g := by
        have h2 := mul_le_mul_of_nonneg_left hE (by linarith : 0 ≤ 2 * m)
        have hL : 2 * m * ((k / m) * (x T ^ 2 / 2 - dstat * x T)) = k * (x T ^ 2 - 2 * dstat * x T) := by
          field_simp [hm_ne]
        have hR : 2 * m * (v0 ^ 2 / 2 + (k / m) * (dstat * g)) = m * v0 ^ 2 + 2 * k * dstat * g := by
          field_simp [hm_ne]
        linarith
      have hdiv := div_le_div_of_nonneg_right hmul (by positivity : 0 ≤ k * dstat ^ 2)
      have hL2 : k * (x T ^ 2 - 2 * dstat * x T) / (k * dstat ^ 2) = (x T / dstat - 1) ^ 2 - 1 := by
        field_simp [hk_ne, hd_ne]; ring
      have hR2 : (m * v0 ^ 2 + 2 * k * dstat * g) / (k * dstat ^ 2) = R - 1 := by
        dsimp only [R, Tstat]; field_simp [hk_ne, hd_ne]; ring
      linarith
    · push Not at hxpos
      have hmT : max 0 (x T) = 0 := max_eq_left (le_of_lt hxpos)
      rw [hmT]; dsimp only [R, Tstat]
      have : 0 ≤ 2 * g / dstat := div_nonneg (by linarith) (le_of_lt hdstat)
      have : 0 ≤ m * v0 ^ 2 / (k * dstat * dstat) := div_nonneg (mul_nonneg (le_of_lt hm) (sq_nonneg _)) (by positivity)
      norm_num; linarith
  have hrat : Tpeak / Tstat = max 0 (x T) / dstat := by
    dsimp only [Tpeak, Tstat]; field_simp [hk_ne, hd_ne]
  constructor
  · rw [hrat]
    have hsqrt : |max 0 (x T) / dstat - 1| ≤ Real.sqrt R := by
      rw [← Real.sqrt_sq_eq_abs]; exact Real.sqrt_le_sqrt hquad_le
    linarith [(abs_le.mp hsqrt).2]
  · intro hc0 hx'T hxge
    have hxpos : 0 ≤ x T := le_trans (le_of_lt hdstat) hxge
    rw [hrat]
    have hmT : max 0 (x T) = x T := max_eq_right hxpos
    rw [hmT]
    have heq := hdec.1
    rw [hc0, zero_div, mul_zero, zero_mul, add_zero, hx'T, hx'0, hV0] at heq
    dsimp only [V] at heq
    rw [hmT] at heq
    have hE : (k / m) * (x T ^ 2 / 2 - dstat * x T) = v0 ^ 2 / 2 + (k / m) * (dstat * g) := by
      linarith
    have hmul : k * (x T ^ 2 - 2 * dstat * x T) = m * v0 ^ 2 + 2 * k * dstat * g := by
      have h2 := congrArg (fun z => 2 * m * z) hE
      have hL : 2 * m * ((k / m) * (x T ^ 2 / 2 - dstat * x T)) = k * (x T ^ 2 - 2 * dstat * x T) := by
        field_simp [hm_ne]
      have hR : 2 * m * (v0 ^ 2 / 2 + (k / m) * (dstat * g)) = m * v0 ^ 2 + 2 * k * dstat * g := by
        field_simp [hm_ne]
      linarith
    have hsq_eq : (x T / dstat - 1) ^ 2 = R := by
      have hdiv := congrArg (fun z => z / (k * dstat ^ 2)) hmul
      have hL2 : k * (x T ^ 2 - 2 * dstat * x T) / (k * dstat ^ 2) = (x T / dstat - 1) ^ 2 - 1 := by
        field_simp [hk_ne, hd_ne]; ring
      have hR2 : (m * v0 ^ 2 + 2 * k * dstat * g) / (k * dstat ^ 2) = R - 1 := by
        dsimp only [R, Tstat]; field_simp [hk_ne, hd_ne]; ring
      linarith
    have hge1 : 1 ≤ x T / dstat := (le_div_iff₀ hdstat).mpr (by linarith)
    have hsr := congrArg Real.sqrt hsq_eq
    rw [Real.sqrt_sq (by linarith : 0 ≤ x T / dstat - 1)] at hsr
    linarith

end TensegrityCables
