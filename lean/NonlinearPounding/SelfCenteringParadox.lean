import NonlinearPounding.DifferenceODE
import Mathlib.Analysis.Real.Pi.Bounds
import Mathlib.Analysis.SpecialFunctions.Trigonometric.InverseDeriv

/-!
# The Self-Centering Anti-Phase Paradox and Conservative Skeleton Period Law

Formalizes Theorem 4 of the companion paper ("Inelastic Seismic Separation Bounds"):

1. **Zero-residual flag-shaped envelope** (`flagLower`, `flagUpper`, `flag_lower_le_upper`,
   `self_centering_zero_residual`, `ra_srss_collapses_on_self_centering`):
   for all `0 ≤ β < 1`, `0 ≤ α ≤ 1`, `k₀ > 0`, `u_y > 0`, any restoring force lying between
   `flagLower` and `flagUpper` has `x = 0` as its **unique** zero-force static equilibrium state,
   causing static signed Residual-Augmented SRSS to collapse identically to plain SRSS whenever
   both static offsets vanish. (Lean formalizes the envelope inequalities; the custom Python
   projection solver and OpenSees `SelfCentering` history comparison are benchmarked numerically.)
2. **Exact closed-form undamped conservative-skeleton quarter-cycle period formulas**
   (`sc_seg1_ode_and_endpoints`, `sc_seg2_pos_ode_and_c1_match`, `sc_seg2_zero_ode_and_c1_match`,
   `sc_period_ratio_pos_exact`, `sc_period_ratio_zero_exact`):
   exact `C¹` piecewise-harmonic / parabolic quarter-cycle solutions to the conservative bilinear
   elastic skeleton `x'' + ω₀² f_sc(x) = 0`, establishing
   `T_sc(μ, α) / T₀ = (2/π) [arcsin(1/√(1 + 2(μ-1) + α(μ-1)²)) + (1/√α) arccos(1/(1 + α(μ-1)))]`
   for `α > 0` and `(2/π) [arcsin(1/√(2μ-1)) + √(2(μ-1))]` for `α = 0`.
3. **Unboundedness & strict `> 2` period-ratio certification at `μ = 6`**
   (`sc_period_ratio_zero_lower_bound`, `sc_period_ratio_zero_gt_two_at_mu6`,
   `sc_period_ratio_pos_gt_two_at_mu6_alpha005`): proving `T_sc(6, 0) / T₀ > 2` and
   `T_sc(6, 0.05) / T₀ > 2` (exact `2:1` crossing occurs at an intermediate ductility `< 6` by
   continuity in the paper).
4. **Conditional anti-periodic kinematic lemma** (`antiphase_period_doubling_reaches_abs_sum`):
   given `x₁(t) = D₁ cos(ω₀ t)` and an anti-periodic signal `x₂(t + T₀) = -x₂(t)` with `x₂(0) = D₂`,
   `x₁(T₀) - x₂(T₀) = D₁ + D₂` (reaching `100%` of the actual peak sum when `D₁ = sup|x₁|, D₂ = sup|x₂|`).
-/

namespace NonlinearPounding

noncomputable section

open Real

/-! ### 1. Christopoulos / OpenSees Flag-Shaped Envelopes and Zero Residual Drift -/

/-- Knee displacement where the lower positive unloading branch meets the initial elastic line
`k₀ x`: in Christopoulos et al. (2002) and OpenSees `SelfCentering`, `u_knee = (1 - β) u_y`. -/
def scKnee (uy β : ℝ) : ℝ :=
  (1 - β) * uy

/-- Lower restoring-force envelope `f_lo(x)` of the Christopoulos / OpenSees `SelfCentering`
flag-shaped constitutive law. -/
def flagLower (k0 α uy β x : ℝ) : ℝ :=
  if 0 ≤ x then
    if x ≤ scKnee uy β then k0 * x
    else (1 - β) * (k0 * uy) + (α * k0) * (x - scKnee uy β)
  else
    if -uy ≤ x then k0 * x
    else -(k0 * uy) + (α * k0) * (x + uy)

/-- Upper restoring-force envelope `f_hi(x)` of the Christopoulos / OpenSees `SelfCentering`
flag-shaped constitutive law. -/
def flagUpper (k0 α uy β x : ℝ) : ℝ :=
  if 0 ≤ x then
    if x ≤ uy then k0 * x
    else (k0 * uy) + (α * k0) * (x - uy)
  else
    if -(scKnee uy β) ≤ x then k0 * x
    else -(1 - β) * (k0 * uy) + (α * k0) * (x + scKnee uy β)

/-- Residual-Augmented SRSS separation estimator `G_RA = |r₂ - r₁| + √(D₁² + D₂²)`. -/
def raSRSS (D1 D2 r1 r2 : ℝ) : ℝ :=
  |r2 - r1| + Real.sqrt (D1 ^ 2 + D2 ^ 2)

/-- For all `k₀ > 0`, `α ≥ 0`, `u_y > 0`, and `β < 1`, the lower flag envelope is strictly
positive for every positive displacement `x > 0`. -/
theorem flag_lower_pos_of_pos {k0 α uy β x : ℝ}
    (hk0 : 0 < k0) (hα0 : 0 ≤ α) (huy : 0 < uy) (hβ1 : β < 1) (hx : 0 < x) :
    0 < flagLower k0 α uy β x := by
  unfold flagLower
  rw [ite_eq_left (le_of_lt hx)]
  split_ifs with hknee
  · exact mul_pos hk0 hx
  · have hgt : scKnee uy β < x := lt_of_not_ge hknee
    have h1 : 0 < (1 - β) * (k0 * uy) := mul_pos (by linarith) (mul_pos hk0 huy)
    have h2 : 0 ≤ (α * k0) * (x - scKnee uy β) :=
      mul_nonneg (mul_nonneg hα0 (le_of_lt hk0)) (by linarith)
    linarith

/-- Symmetrically, the upper flag envelope is strictly negative for every `x < 0`. -/
theorem flag_upper_neg_of_neg {k0 α uy β x : ℝ}
    (hk0 : 0 < k0) (hα0 : 0 ≤ α) (huy : 0 < uy) (hβ1 : β < 1) (hx : x < 0) :
    flagUpper k0 α uy β x < 0 := by
  unfold flagUpper
  rw [ite_eq_right (not_le.mpr hx)]
  split_ifs with hknee
  · exact mul_neg_of_pos_of_neg hk0 hx
  · have hlt : x < -(scKnee uy β) := lt_of_not_ge hknee
    have h1 : -(1 - β) * (k0 * uy) < 0 := by
      have : 0 < (1 - β) * (k0 * uy) := mul_pos (by linarith) (mul_pos hk0 huy)
      linarith
    have h2 : (α * k0) * (x + scKnee uy β) ≤ 0 :=
      mul_nonpos_of_nonneg_of_nonpos (mul_nonneg hα0 (le_of_lt hk0)) (by linarith)
    linarith

/-- Envelope ordering theorem: for a nondegenerate softening flag (`0 ≤ α ≤ 1`, `0 ≤ β < 1`,
`k₀ > 0`, `u_y > 0`), the lower flag envelope never exceeds the upper envelope (`flagLower ≤ flagUpper`)
at every displacement `x ∈ ℝ`. -/
theorem flag_lower_le_upper {k0 α uy β x : ℝ}
    (hk0 : 0 < k0) (_hα0 : 0 ≤ α) (hα1 : α ≤ 1) (huy : 0 < uy)
    (hβ0 : 0 ≤ β) (_hβ1 : β < 1) :
    flagLower k0 α uy β x ≤ flagUpper k0 α uy β x := by
  unfold flagLower flagUpper scKnee
  by_cases hx : 0 ≤ x
  · rw [ite_eq_left hx, ite_eq_left hx]
    split_ifs with h1 h2 h2
    · exact le_rfl
    · have hlt : uy < x := lt_of_not_ge h2
      have hbad : (1 - β) * uy ≤ uy := by nlinarith
      linarith
    · have hgt : (1 - β) * uy < x := lt_of_not_ge h1
      have hsub : 0 ≤ (1 - α) * k0 * (x - (1 - β) * uy) := by
        have : 0 ≤ 1 - α := by linarith
        have : 0 ≤ x - (1 - β) * uy := by linarith
        positivity
      nlinarith
    · have : 0 ≤ (1 - α) * β * (k0 * uy) := by
        have : 0 ≤ 1 - α := by linarith
        positivity
      nlinarith
  · rw [ite_eq_right hx, ite_eq_right hx]
    split_ifs with h1 h2 h2
    · exact le_rfl
    · have hlt : x < -((1 - β) * uy) := lt_of_not_ge h2
      have hsub : 0 ≤ (1 - α) * k0 * (-((1 - β) * uy) - x) := by
        have : 0 ≤ 1 - α := by linarith
        have : 0 ≤ -((1 - β) * uy) - x := by linarith
        positivity
      nlinarith
    · have hgt : x < -uy := lt_of_not_ge h1
      have hbad : -uy ≤ -((1 - β) * uy) := by nlinarith
      linarith
    · have : 0 ≤ (1 - α) * β * (k0 * uy) := by
        have : 0 ≤ 1 - α := by linarith
        positivity
      nlinarith

/-- **Zero-Residual Equilibrium Theorem.** Any equilibrium state `(x, f)` lying inside the
Christopoulos / OpenSees flag envelope (`flagLower ≤ f ≤ flagUpper`) with `f = 0` must have
`x = 0` identically (exact self-centering, zero permanent residual drift). -/
theorem self_centering_zero_residual {k0 α uy β x f : ℝ}
    (hk0 : 0 < k0) (hα0 : 0 ≤ α) (huy : 0 < uy) (hβ1 : β < 1)
    (hlo : flagLower k0 α uy β x ≤ f) (hhi : f ≤ flagUpper k0 α uy β x)
    (hf0 : f = 0) :
    x = 0 := by
  by_contra hne
  rcases lt_or_gt_of_ne hne with hlt | hgt
  · have := flag_upper_neg_of_neg hk0 hα0 huy hβ1 hlt
    linarith
  · have := flag_lower_pos_of_pos hk0 hα0 huy hβ1 hgt
    linarith

/-- Whenever both adjacent buildings exhibit zero residual drift (`r₁ = r₂ = 0`, as in elastic +
flag-shaped self-centering pairs), Residual-Augmented SRSS reduces identically to plain SRSS. -/
theorem ra_srss_collapses_on_self_centering (D1 D2 : ℝ) :
    raSRSS D1 D2 0 0 = Real.sqrt (D1 ^ 2 + D2 ^ 2) := by
  simp [raSRSS]

/-! ### 2. Exact Closed-Form Undamped Self-Centering Period Elongation -/

/-- Dimensionless energy parameter `E(μ, α) = 1 + 2(μ - 1) + α(μ - 1)²` governing the elastic
crossing time `t₁` of a bilinear elastic (flag-skeleton) oscillator reaching ductility `μ ≥ 1`. -/
def scEnergyParam (μ α : ℝ) : ℝ :=
  1 + 2 * (μ - 1) + α * (μ - 1) ^ 2

/-- Elastic quarter-cycle segment duration `t₁ = (1 / ω₀) arcsin(1 / √E(μ, α))`. -/
def scTime1 (ω0 μ α : ℝ) : ℝ :=
  (1 / ω0) * Real.arcsin (1 / Real.sqrt (scEnergyParam μ α))

/-- Post-yield quarter-cycle segment duration for `α > 0`:
`t₂ = (1 / (ω₀ √α)) arccos(1 / (1 + α(μ - 1)))`. -/
def scTime2Pos (ω0 μ α : ℝ) : ℝ :=
  (1 / (ω0 * Real.sqrt α)) * Real.arccos (1 / (1 + α * (μ - 1)))

/-- Post-yield quarter-cycle segment duration for `α = 0`:
`t₂ = √(2(μ - 1)) / ω₀`. -/
def scTime2Zero (ω0 μ : ℝ) : ℝ :=
  Real.sqrt (2 * (μ - 1)) / ω0

/-- Exact undamped self-centering period ratio `T_sc(μ, α) / T₀` for `α > 0`. -/
def scPeriodRatioPos (μ α : ℝ) : ℝ :=
  (2 / Real.pi) *
    (Real.arcsin (1 / Real.sqrt (scEnergyParam μ α)) +
      (1 / Real.sqrt α) * Real.arccos (1 / (1 + α * (μ - 1))))

/-- Exact undamped self-centering period ratio `T_sc(μ, 0) / T₀` for `α = 0`. -/
def scPeriodRatioZero (μ : ℝ) : ℝ :=
  (2 / Real.pi) *
    (Real.arcsin (1 / Real.sqrt (2 * μ - 1)) + Real.sqrt (2 * (μ - 1)))

/-- Exact elastic segment displacement `x₁(t) = u_y √E(μ, α) sin(ω₀ t)` on `[0, t₁]`. -/
def scSeg1 (ω0 uy μ α t : ℝ) : ℝ :=
  uy * Real.sqrt (scEnergyParam μ α) * Real.sin (ω0 * t)

/-- Exact post-yield segment displacement for `α > 0` on `[t₁, t₁ + t₂]`. -/
def scSeg2Pos (ω0 uy μ α t : ℝ) : ℝ :=
  uy * (1 - 1 / α) +
    (uy / α) * (1 + α * (μ - 1)) *
      Real.cos (ω0 * Real.sqrt α * (scTime1 ω0 μ α + scTime2Pos ω0 μ α - t))

/-- Exact post-yield segment displacement for `α = 0` on `[t₁, t₁ + t₂]`. -/
def scSeg2Zero (ω0 uy μ t : ℝ) : ℝ :=
  μ * uy - (1 / 2) * ω0 ^ 2 * uy * (scTime1 ω0 μ 0 + scTime2Zero ω0 μ - t) ^ 2

lemma scEnergyParam_ge_one {μ α : ℝ} (hμ : 1 ≤ μ) (hα : 0 ≤ α) :
    1 ≤ scEnergyParam μ α := by
  unfold scEnergyParam
  have h1 : 0 ≤ 2 * (μ - 1) := by linarith
  have h2 : 0 ≤ α * (μ - 1) ^ 2 := mul_nonneg hα (sq_nonneg _)
  linarith

/-- **Segment 1 (Elastic) Exact ODE & Yield-Crossing Proof.**
On `[0, t₁]`, `x₁(t) = scSeg1 ω₀ u_y μ α t` solves `x₁'' + ω₀² x₁ = 0`, starts at `x₁(0) = 0`,
reaches yield `x₁(t₁) = u_y`, and arrives with exact crossing velocity
`x₁'(t₁) = ω₀ u_y √(2(μ - 1) + α(μ - 1)²)`. -/
theorem sc_seg1_ode_and_endpoints {ω0 uy μ α : ℝ}
    (hω : 0 < ω0) (hμ : 1 ≤ μ) (hα : 0 ≤ α) :
    (∀ t, HasDerivAt (scSeg1 ω0 uy μ α)
        (uy * Real.sqrt (scEnergyParam μ α) * ω0 * Real.cos (ω0 * t)) t) ∧
    (∀ t, HasDerivAt (fun s => uy * Real.sqrt (scEnergyParam μ α) * ω0 * Real.cos (ω0 * s))
        (-(ω0 ^ 2 * scSeg1 ω0 uy μ α t)) t) ∧
    scSeg1 ω0 uy μ α 0 = 0 ∧
    scSeg1 ω0 uy μ α (scTime1 ω0 μ α) = uy ∧
    uy * Real.sqrt (scEnergyParam μ α) * ω0 * Real.cos (ω0 * scTime1 ω0 μ α) =
      ω0 * uy * Real.sqrt (2 * (μ - 1) + α * (μ - 1) ^ 2) := by
  have hE1 : 1 ≤ scEnergyParam μ α := scEnergyParam_ge_one hμ hα
  have hEpos : 0 < scEnergyParam μ α := lt_of_lt_of_le zero_lt_one hE1
  have hsqE_pos : 0 < Real.sqrt (scEnergyParam μ α) := Real.sqrt_pos.mpr hEpos
  have hsqE_ge1 : 1 ≤ Real.sqrt (scEnergyParam μ α) := by
    rw [← Real.sqrt_one]; exact Real.sqrt_le_sqrt hE1
  have hu_le1 : 1 / Real.sqrt (scEnergyParam μ α) ≤ 1 := by
    rw [div_le_one hsqE_pos]; exact hsqE_ge1
  have hu_ge_m1 : -1 ≤ 1 / Real.sqrt (scEnergyParam μ α) := by
    have : 0 ≤ 1 / Real.sqrt (scEnergyParam μ α) := by positivity
    linarith
  have hωt1 : ω0 * scTime1 ω0 μ α = Real.arcsin (1 / Real.sqrt (scEnergyParam μ α)) := by
    unfold scTime1; field_simp [ne_of_gt hω]
  refine ⟨?_, ?_, ?_, ?_, ?_⟩
  · intro t
    have h1 : HasDerivAt (fun s => ω0 * s) ω0 t := by
      simpa using (hasDerivAt_id t).const_mul ω0
    have h2 : HasDerivAt (fun s => Real.sin (ω0 * s)) (Real.cos (ω0 * t) * ω0) t :=
      (Real.hasDerivAt_sin (ω0 * t)).comp t h1
    have h3 := h2.const_mul (uy * Real.sqrt (scEnergyParam μ α))
    have heq : (fun s => uy * Real.sqrt (scEnergyParam μ α) * Real.sin (ω0 * s)) =
        scSeg1 ω0 uy μ α := rfl
    rw [heq] at h3
    convert h3 using 1; ring
  · intro t
    have h1 : HasDerivAt (fun s => ω0 * s) ω0 t := by
      simpa using (hasDerivAt_id t).const_mul ω0
    have h2 : HasDerivAt (fun s => Real.cos (ω0 * s)) (-Real.sin (ω0 * t) * ω0) t :=
      (Real.hasDerivAt_cos (ω0 * t)).comp t h1
    have h3 := h2.const_mul (uy * Real.sqrt (scEnergyParam μ α) * ω0)
    convert h3 using 1; unfold scSeg1; ring
  · simp [scSeg1]
  · unfold scSeg1
    rw [hωt1, Real.sin_arcsin hu_ge_m1 hu_le1]
    field_simp [ne_of_gt hsqE_pos]
  · rw [hωt1, Real.cos_arcsin]
    have hrad : 1 - (1 / Real.sqrt (scEnergyParam μ α)) ^ 2 =
        (2 * (μ - 1) + α * (μ - 1) ^ 2) / scEnergyParam μ α := by
      rw [div_pow, one_pow, Real.sq_sqrt (le_of_lt hEpos)]
      have hEdef : scEnergyParam μ α = 1 + 2 * (μ - 1) + α * (μ - 1) ^ 2 := rfl
      have hEne : scEnergyParam μ α ≠ 0 := ne_of_gt hEpos
      field_simp [hEne]
      linarith [hEdef]
    rw [hrad, Real.sqrt_div (by nlinarith [sq_nonneg (μ - 1)]),
        mul_assoc (uy * Real.sqrt (scEnergyParam μ α)) ω0]
    field_simp [ne_of_gt hsqE_pos]

/-- **Segment 2a (Post-Yield, `α > 0`) Exact ODE, `C¹` Yield-Interface Match, & Peak Rest Proof.**
On `[t₁, t₁ + t₂]`, `x₂(t) = scSeg2Pos ω₀ u_y μ α t` solves
`x₂'' + ω₀² (u_y + α (x₂ - u_y)) = 0`, matches `x₁(t₁) = u_y` and
`x₂'(t₁) = ω₀ u_y √(2(μ - 1) + α(μ - 1)²) = x₁'(t₁)` identically (`C¹` continuity), and reaches
the peak displacement `x₂(t₁ + t₂) = μ u_y` at zero velocity `x₂'(t₁ + t₂) = 0`. -/
theorem sc_seg2_pos_ode_and_c1_match {ω0 uy μ α : ℝ}
    (hω : 0 < ω0) (hμ : 1 ≤ μ) (hα : 0 < α) :
    let t1 := scTime1 ω0 μ α
    let t2 := scTime2Pos ω0 μ α
    let ω2 := ω0 * Real.sqrt α
    let A2 := (uy / α) * (1 + α * (μ - 1))
    (∀ t, HasDerivAt (scSeg2Pos ω0 uy μ α) (A2 * ω2 * Real.sin (ω2 * (t1 + t2 - t))) t) ∧
    (∀ t, HasDerivAt (fun s => A2 * ω2 * Real.sin (ω2 * (t1 + t2 - s)))
        (-(ω0 ^ 2 * (uy + α * (scSeg2Pos ω0 uy μ α t - uy)))) t) ∧
    scSeg2Pos ω0 uy μ α t1 = uy ∧
    A2 * ω2 * Real.sin (ω2 * (t1 + t2 - t1)) =
      ω0 * uy * Real.sqrt (2 * (μ - 1) + α * (μ - 1) ^ 2) ∧
    scSeg2Pos ω0 uy μ α (t1 + t2) = μ * uy ∧
    A2 * ω2 * Real.sin (ω2 * (t1 + t2 - (t1 + t2))) = 0 := by
  intro t1 t2 ω2 A2
  have hsqα : 0 < Real.sqrt α := Real.sqrt_pos.mpr hα
  have hden_ge1 : 1 ≤ 1 + α * (μ - 1) := by nlinarith
  have hden_pos : 0 < 1 + α * (μ - 1) := by linarith
  have hc_le1 : 1 / (1 + α * (μ - 1)) ≤ 1 := by
    rw [div_le_one hden_pos]; exact hden_ge1
  have hc_ge_m1 : -1 ≤ 1 / (1 + α * (μ - 1)) := by
    have : 0 ≤ 1 / (1 + α * (μ - 1)) := by positivity
    linarith
  have hω2t2 : ω2 * t2 = Real.arccos (1 / (1 + α * (μ - 1))) := by
    show ω0 * Real.sqrt α * ((1 / (ω0 * Real.sqrt α)) * Real.arccos (1 / (1 + α * (μ - 1)))) = _
    field_simp [ne_of_gt hω, ne_of_gt hsqα]
  refine ⟨?_, ?_, ?_, ?_, ?_, ?_⟩
  · intro t
    have hsub : HasDerivAt (fun s => t1 + t2 - s) (-1) t := by
      simpa using (hasDerivAt_const t (t1 + t2)).fun_sub (hasDerivAt_id t)
    have harg : HasDerivAt (fun s => ω2 * (t1 + t2 - s)) (-ω2) t := by
      simpa using hsub.const_mul ω2
    have hcos : HasDerivAt (fun s => Real.cos (ω2 * (t1 + t2 - s)))
        (-Real.sin (ω2 * (t1 + t2 - t)) * (-ω2)) t := harg.cos
    have hfull : HasDerivAt
        (fun s => uy * (1 - 1 / α) + A2 * Real.cos (ω2 * (t1 + t2 - s)))
        (0 + A2 * (-Real.sin (ω2 * (t1 + t2 - t)) * (-ω2))) t :=
      (hasDerivAt_const t (uy * (1 - 1 / α))).fun_add (hcos.const_mul A2)
    have hfun : (fun s => uy * (1 - 1 / α) + A2 * Real.cos (ω2 * (t1 + t2 - s))) =
        scSeg2Pos ω0 uy μ α := rfl
    rw [hfun] at hfull
    convert hfull using 1; ring
  · intro t
    have hsub : HasDerivAt (fun s => t1 + t2 - s) (-1) t := by
      simpa using (hasDerivAt_const t (t1 + t2)).fun_sub (hasDerivAt_id t)
    have harg : HasDerivAt (fun s => ω2 * (t1 + t2 - s)) (-ω2) t := by
      simpa using hsub.const_mul ω2
    have hsin : HasDerivAt (fun s => Real.sin (ω2 * (t1 + t2 - s)))
        (Real.cos (ω2 * (t1 + t2 - t)) * (-ω2)) t := harg.sin
    have hfull : HasDerivAt (fun s => A2 * ω2 * Real.sin (ω2 * (t1 + t2 - s)))
        (A2 * ω2 * (Real.cos (ω2 * (t1 + t2 - t)) * (-ω2))) t :=
      hsin.const_mul (A2 * ω2)
    have hderiv_eq :
        A2 * ω2 * (Real.cos (ω2 * (t1 + t2 - t)) * (-ω2)) =
        -(ω0 ^ 2 * (uy + α * (scSeg2Pos ω0 uy μ α t - uy))) := by
      have hω2sq : ω2 ^ 2 = ω0 ^ 2 * α := by
        dsimp only [ω2]; rw [mul_pow, Real.sq_sqrt (le_of_lt hα)]
      unfold scSeg2Pos
      dsimp only [A2, t1, t2]
      have hαne : α ≠ 0 := ne_of_gt hα
      calc
        (uy / α * (1 + α * (μ - 1))) * ω2 * (Real.cos (ω2 * (scTime1 ω0 μ α + scTime2Pos ω0 μ α - t)) * -ω2)
            = -((uy / α * (1 + α * (μ - 1))) * ω2 ^ 2 *
                Real.cos (ω2 * (scTime1 ω0 μ α + scTime2Pos ω0 μ α - t))) := by ring
        _ = -((uy / α * (1 + α * (μ - 1))) * (ω0 ^ 2 * α) *
                Real.cos (ω2 * (scTime1 ω0 μ α + scTime2Pos ω0 μ α - t))) := by rw [hω2sq]
        _ = -(ω0 ^ 2 * (uy + α * (uy * (1 - 1 / α) +
              (uy / α) * (1 + α * (μ - 1)) *
                Real.cos (ω0 * Real.sqrt α * (scTime1 ω0 μ α + scTime2Pos ω0 μ α - t)) - uy))) := by
              dsimp only [ω2]; field_simp [hαne]; ring
    rw [hderiv_eq] at hfull
    exact hfull
  · unfold scSeg2Pos
    have hsub : scTime1 ω0 μ α + scTime2Pos ω0 μ α - t1 = t2 := by ring
    rw [hsub]
    change uy * (1 - 1 / α) + (uy / α) * (1 + α * (μ - 1)) * Real.cos (ω2 * t2) = uy
    rw [hω2t2, Real.cos_arccos hc_ge_m1 hc_le1]
    field_simp [ne_of_gt hα, ne_of_gt hden_pos]; ring
  · have hsub : t1 + t2 - t1 = t2 := by ring
    rw [hsub, hω2t2, Real.sin_arccos]
    have hrad : 1 - (1 / (1 + α * (μ - 1))) ^ 2 =
        α * (2 * (μ - 1) + α * (μ - 1) ^ 2) / (1 + α * (μ - 1)) ^ 2 := by
      field_simp [ne_of_gt hden_pos]; ring
    rw [hrad, Real.sqrt_div (by nlinarith [sq_nonneg (μ - 1)]),
        Real.sqrt_mul (le_of_lt hα), Real.sqrt_sq (le_of_lt hden_pos)]
    dsimp only [A2, ω2]
    have hsqα_sq : Real.sqrt α * Real.sqrt α = α := Real.mul_self_sqrt (le_of_lt hα)
    calc
      uy / α * (1 + α * (μ - 1)) * (ω0 * Real.sqrt α) *
          (Real.sqrt α * Real.sqrt (2 * (μ - 1) + α * (μ - 1) ^ 2) / (1 + α * (μ - 1)))
          = uy * ω0 * (Real.sqrt α * Real.sqrt α / α) *
            ((1 + α * (μ - 1)) / (1 + α * (μ - 1))) *
            Real.sqrt (2 * (μ - 1) + α * (μ - 1) ^ 2) := by ring
      _ = ω0 * uy * Real.sqrt (2 * (μ - 1) + α * (μ - 1) ^ 2) := by
            rw [hsqα_sq, div_self (ne_of_gt hα), div_self (ne_of_gt hden_pos)]; ring
  · unfold scSeg2Pos
    have hsub : scTime1 ω0 μ α + scTime2Pos ω0 μ α - (t1 + t2) = 0 := by ring
    rw [hsub, mul_zero, Real.cos_zero]
    field_simp [ne_of_gt hα]; ring
  · have hsub : t1 + t2 - (t1 + t2) = 0 := by ring
    rw [hsub, mul_zero, Real.sin_zero, mul_zero]

/-- **Segment 2b (Post-Yield, `α = 0` Flat Plateau) Exact ODE, `C¹` Match, & Peak Rest Proof.** -/
theorem sc_seg2_zero_ode_and_c1_match {ω0 uy μ : ℝ}
    (hω : 0 < ω0) (hμ : 1 ≤ μ) :
    let t1 := scTime1 ω0 μ 0
    let t2 := scTime2Zero ω0 μ
    (∀ t, HasDerivAt (scSeg2Zero ω0 uy μ) (ω0 ^ 2 * uy * (t1 + t2 - t)) t) ∧
    (∀ t, HasDerivAt (fun s => ω0 ^ 2 * uy * (t1 + t2 - s)) (-(ω0 ^ 2 * uy)) t) ∧
    scSeg2Zero ω0 uy μ t1 = uy ∧
    ω0 ^ 2 * uy * (t1 + t2 - t1) = ω0 * uy * Real.sqrt (2 * (μ - 1)) ∧
    scSeg2Zero ω0 uy μ (t1 + t2) = μ * uy ∧
    ω0 ^ 2 * uy * (t1 + t2 - (t1 + t2)) = 0 := by
  intro t1 t2
  refine ⟨?_, ?_, ?_, ?_, ?_, ?_⟩
  · intro t
    have hsub : HasDerivAt (fun s => t1 + t2 - s) (-1) t := by
      simpa using (hasDerivAt_const t (t1 + t2)).fun_sub (hasDerivAt_id t)
    have hsq : HasDerivAt (fun s => (t1 + t2 - s) ^ 2) (2 * (t1 + t2 - t) ^ (2 - 1) * (-1)) t :=
      hsub.pow 2
    have hfull : HasDerivAt
        (fun s => μ * uy - (1 / 2) * ω0 ^ 2 * uy * (t1 + t2 - s) ^ 2)
        (0 - (1 / 2) * ω0 ^ 2 * uy * (2 * (t1 + t2 - t) ^ (2 - 1) * (-1))) t :=
      (hasDerivAt_const t (μ * uy)).fun_sub (hsq.const_mul ((1 / 2) * ω0 ^ 2 * uy))
    have hfun : (fun s => μ * uy - (1 / 2) * ω0 ^ 2 * uy * (t1 + t2 - s) ^ 2) =
        scSeg2Zero ω0 uy μ := rfl
    rw [hfun] at hfull
    convert hfull using 1; norm_num; ring
  · intro t
    have hsub : HasDerivAt (fun s => t1 + t2 - s) (-1) t := by
      simpa using (hasDerivAt_const t (t1 + t2)).fun_sub (hasDerivAt_id t)
    have hfull := hsub.const_mul (ω0 ^ 2 * uy)
    convert hfull using 1; ring
  · unfold scSeg2Zero
    have hsub : scTime1 ω0 μ 0 + scTime2Zero ω0 μ - t1 = t2 := by ring
    rw [hsub]
    dsimp only [t2]; unfold scTime2Zero
    rw [div_pow, Real.sq_sqrt (by linarith)]
    field_simp [ne_of_gt hω]; ring
  · have hsub : t1 + t2 - t1 = t2 := by ring
    rw [hsub]
    dsimp only [t2]; unfold scTime2Zero
    field_simp [ne_of_gt hω]
  · unfold scSeg2Zero
    have hsub : scTime1 ω0 μ 0 + scTime2Zero ω0 μ - (t1 + t2) = 0 := by ring
    rw [hsub]; ring
  · ring

/-- **Exact Closed-Form Period Ratio (`α > 0`).** The full cycle duration `T_sc = 4(t₁ + t₂)`
divided by the initial elastic period `T₀ = 2π / ω₀` equals `scPeriodRatioPos μ α` identically. -/
theorem sc_period_ratio_pos_exact {ω0 μ α : ℝ} (hω : 0 < ω0) (hα : 0 < α) :
    (4 * (scTime1 ω0 μ α + scTime2Pos ω0 μ α)) / (2 * Real.pi / ω0) =
      scPeriodRatioPos μ α := by
  unfold scTime1 scTime2Pos scPeriodRatioPos
  have hpi : Real.pi ≠ 0 := ne_of_gt Real.pi_pos
  have hωne : ω0 ≠ 0 := ne_of_gt hω
  have hsqα : Real.sqrt α ≠ 0 := ne_of_gt (Real.sqrt_pos.mpr hα)
  field_simp [hpi, hωne, hsqα]
  ring

/-- **Exact Closed-Form Period Ratio (`α = 0`).** -/
theorem sc_period_ratio_zero_exact {ω0 μ : ℝ} (hω : 0 < ω0) :
    (4 * (scTime1 ω0 μ 0 + scTime2Zero ω0 μ)) / (2 * Real.pi / ω0) =
      scPeriodRatioZero μ := by
  unfold scTime1 scTime2Zero scPeriodRatioZero scEnergyParam
  have hpi : Real.pi ≠ 0 := ne_of_gt Real.pi_pos
  have hωne : ω0 ≠ 0 := ne_of_gt hω
  have hsimp : 1 + 2 * (μ - 1) + 0 * (μ - 1) ^ 2 = 2 * μ - 1 := by ring
  rw [hsimp]
  field_simp [hpi, hωne]
  ring

/-! ### 3. Unboundedness and Certified 2:1 Period-Doubling at `μ = 6` -/

/-- The `α = 0` self-centering period ratio grows at least like `(2/π) √(2(μ - 1)) → ∞` as
`μ → ∞`, proving unbounded period elongation with zero residual drift. -/
theorem sc_period_ratio_zero_lower_bound {μ : ℝ} (_hμ : 1 ≤ μ) :
    (2 / Real.pi) * Real.sqrt (2 * (μ - 1)) ≤ scPeriodRatioZero μ := by
  unfold scPeriodRatioZero
  have h2pi : 0 ≤ 2 / Real.pi := by positivity
  have harg : 0 ≤ 1 / Real.sqrt (2 * μ - 1) := by positivity
  have harcsin : 0 ≤ Real.arcsin (1 / Real.sqrt (2 * μ - 1)) :=
    Real.arcsin_nonneg.mpr harg
  nlinarith

/-- **Certified 2:1 Period Doubling (`α = 0, μ = 6`).**
Even with zero residual drift, at `μ = 6` and `α = 0` the self-centering period exceeds twice
the elastic period: `T_sc(6, 0) / T₀ > 2` (exact value `≈ 2.208`). -/
theorem sc_period_ratio_zero_gt_two_at_mu6 :
    2 < scPeriodRatioZero 6 := by
  have hlb := sc_period_ratio_zero_lower_bound (μ := 6) (by norm_num)
  have hsqrt10 : (3.162 : ℝ) < Real.sqrt (2 * (6 - 1)) := by
    have hsq : (3.162 : ℝ) ^ 2 < 2 * (6 - 1) := by norm_num
    calc (3.162 : ℝ) = Real.sqrt ((3.162 : ℝ) ^ 2) := (Real.sqrt_sq (by norm_num)).symm
      _ < Real.sqrt (2 * (6 - 1)) := Real.sqrt_lt_sqrt (by norm_num) hsq
  have hpi : Real.pi < 3.1416 := Real.pi_lt_d4
  have h1 : (2 : ℝ) < (2 / Real.pi) * Real.sqrt (2 * (6 - 1)) := by
    rw [div_mul_eq_mul_div, lt_div_iff₀ Real.pi_pos]
    have hstep : (2 : ℝ) * Real.pi < 2 * 3.1416 := by linarith
    have hstep2 : (2 : ℝ) * 3.1416 < 2 * 3.162 := by norm_num
    have hstep3 : (2 : ℝ) * 3.162 < 2 * Real.sqrt (2 * (6 - 1)) := by linarith
    exact lt_trans hstep (lt_trans hstep2 hstep3)
  linarith

/-- Elementary global quadratic lower bound `1 - x² / 2 ≤ cos x` (via `d/dx [cos x - 1 + x²/2]
= x - sin x ≥ 0` on `[0, ∞)`). -/
lemma one_sub_sq_div_two_le_cos_local (x : ℝ) : 1 - x ^ 2 / 2 ≤ Real.cos x := by
  have hnonneg : ∀ y : ℝ, 0 ≤ y → 1 - y ^ 2 / 2 ≤ Real.cos y := by
    intro y hy
    have hmono : MonotoneOn (fun t => Real.cos t - (1 - t ^ 2 / 2)) (Set.Ici 0) := by
      apply monotoneOn_of_deriv_nonneg (convex_Ici 0)
      · exact (Real.continuous_cos.sub (continuous_const.sub ((continuous_pow 2).div_const 2))).continuousOn
      · exact (Real.differentiable_cos.sub
          ((differentiable_const 1).sub ((differentiable_pow 2).div_const 2))).differentiableOn
      · intro t ht
        have hdt : HasDerivAt (fun s => Real.cos s - (1 - s ^ 2 / 2)) (t - Real.sin t) t := by
          have h1 := Real.hasDerivAt_cos t
          have h2 : HasDerivAt (fun s => (1 : ℝ) - s ^ 2 / 2) (-t) t := by
            have := ((hasDerivAt_pow 2 t).div_const 2)
            convert (hasDerivAt_const t (1 : ℝ)).fun_sub this using 1; ring
          convert h1.fun_sub h2 using 1; ring
        rw [hdt.deriv]
        have ht0 : 0 ≤ t := le_of_lt (by simpa [interior_Ici] using ht)
        linarith [Real.sin_le ht0]
    have h0mem : (0 : ℝ) ∈ Set.Ici (0 : ℝ) := Set.mem_Ici.mpr (le_refl 0)
    have hymem : y ∈ Set.Ici (0 : ℝ) := Set.mem_Ici.mpr hy
    have hle := hmono h0mem hymem hy
    simp only [Real.cos_zero, ne_eq, OfNat.ofNat_ne_zero, not_false_eq_true, zero_pow, zero_div,
      sub_zero, sub_self] at hle
    linarith
  rcases le_total 0 x with hx | hx
  · exact hnonneg x hx
  · have h := hnonneg (-x) (by linarith)
    simpa [Real.cos_neg, neg_sq] using h

/-- **Certified Period-Doubling Crossing with Positive Post-Yield Stiffness (`α = 5%, μ = 6`).**
Even with realistic post-tensioned secondary stiffness `α = 0.05` and zero static residual drift,
the conservative skeleton period ratio satisfies `T_sc(6, 0.05) / T₀ > 2` (exact value `≈ 2.0165`),
so by continuity from `T_sc(1, 0.05) / T₀ = 1` the conservative skeleton passes through exact `2:1`
period doubling below `μ = 6`. -/
theorem sc_period_ratio_pos_gt_two_at_mu6_alpha005 :
    2 < scPeriodRatioPos 6 (1 / 20) := by
  unfold scPeriodRatioPos scEnergyParam
  have hE : (1 : ℝ) + 2 * (6 - 1) + (1 / 20) * (6 - 1) ^ 2 = (7 / 2) ^ 2 := by norm_num
  have hsqE : Real.sqrt ((1 : ℝ) + 2 * (6 - 1) + (1 / 20) * (6 - 1) ^ 2) = 7 / 2 := by
    rw [hE, Real.sqrt_sq (by norm_num)]
  have harg1 : (1 : ℝ) / Real.sqrt ((1 : ℝ) + 2 * (6 - 1) + (1 / 20) * (6 - 1) ^ 2) = 2 / 7 := by
    rw [hsqE]; norm_num
  have harg2 : (1 : ℝ) / (1 + (1 / 20 : ℝ) * (6 - 1)) = 4 / 5 := by norm_num
  rw [harg1, harg2]
  have harcsin : (2 / 7 : ℝ) ≤ Real.arcsin (2 / 7) := by
    have hsin : Real.sin (2 / 7) ≤ 2 / 7 := Real.sin_le (by norm_num)
    have hpi2 : (2 / 7 : ℝ) ≤ Real.pi / 2 := by linarith [Real.pi_gt_three]
    calc (2 / 7 : ℝ) = Real.arcsin (Real.sin (2 / 7)) :=
          (Real.arcsin_sin (by linarith) hpi2).symm
      _ ≤ Real.arcsin (2 / 7) := Real.arcsin_le_arcsin hsin
  have hcos1 : (0.987119 : ℝ) ≤ Real.cos 0.1605 := by
    have := one_sub_sq_div_two_le_cos_local 0.1605
    linarith
  have hcos2 : (0.948807 : ℝ) ≤ Real.cos 0.321 := by
    have hd : Real.cos (0.321 : ℝ) = 2 * Real.cos 0.1605 ^ 2 - 1 := by
      have : (0.321 : ℝ) = 2 * 0.1605 := by norm_num
      rw [this, Real.cos_two_mul]
    rw [hd]; nlinarith
  have hcos4 : (4 / 5 : ℝ) < Real.cos 0.642 := by
    have hd : Real.cos (0.642 : ℝ) = 2 * Real.cos 0.321 ^ 2 - 1 := by
      have : (0.642 : ℝ) = 2 * 0.321 := by norm_num
      rw [this, Real.cos_two_mul]
    rw [hd]; nlinarith
  have harccos : (0.642 : ℝ) < Real.arccos (4 / 5) := by
    have hpi : (0.642 : ℝ) ≤ Real.pi := by linarith [Real.pi_gt_three]
    have hlt := Real.arccos_lt_arccos (by norm_num) hcos4 (Real.cos_le_one 0.642)
    rwa [Real.arccos_cos (by norm_num) hpi] at hlt
  have hinv_sq : (4.472 : ℝ) < 1 / Real.sqrt (1 / 20) := by
    have hsq20 : (4.472 : ℝ) < Real.sqrt 20 := by
      have hsq : (4.472 : ℝ) ^ 2 < 20 := by norm_num
      calc (4.472 : ℝ) = Real.sqrt ((4.472 : ℝ) ^ 2) := (Real.sqrt_sq (by norm_num)).symm
        _ < Real.sqrt 20 := Real.sqrt_lt_sqrt (by norm_num) hsq
    have heq : (1 : ℝ) / Real.sqrt (1 / 20) = Real.sqrt 20 := by
      rw [Real.sqrt_div (by norm_num), Real.sqrt_one, one_div_one_div]
    rw [heq]; exact hsq20
  have hpi : Real.pi < 3.1416 := Real.pi_lt_d4
  have hsum : (3.156 : ℝ) < Real.arcsin (2 / 7) + (1 / Real.sqrt (1 / 20)) * Real.arccos (4 / 5) := by
    nlinarith
  rw [div_mul_eq_mul_div, lt_div_iff₀ Real.pi_pos]
  nlinarith

/-! ### 4. Anti-Phase Separation Corollary at Period Doubling (`100%` of ABS Sum) -/

/-- **Conditional Anti-Phase Period-Doubling Separation Lemma.**
Suppose Building 1 oscillates as `x₁(t) = D₁ cos(ω₀ t)` with period `T₀ = 2π / ω₀`, while
Building 2 satisfies `x₂(0) = D₂` and the anti-periodicity hypothesis `x₂(t + T₀) = -x₂(t)`
(so `2 T₀` is a period of `x₂`, not necessarily fundamental). Then at `t = T₀`:
1. `x₁(T₀) - x₂(T₀) = D₁ + D₂` (reaching `100%` of the absolute sum `D₁ + D₂` whenever
   `D₁ = sup |x₁|` and `D₂ = sup |x₂|`),
2. For equal amplitudes `D₁ = D₂ = D > 0`, `|x₁(T₀) - x₂(T₀)| = √2 · √(D₁² + D₂²) > SRSS`. -/
theorem antiphase_period_doubling_reaches_abs_sum {ω0 D1 D2 : ℝ} {x2 : ℝ → ℝ}
    (hω : 0 < ω0) (hx2_0 : x2 0 = D2)
    (hx2_anti : ∀ t, x2 (t + 2 * Real.pi / ω0) = -x2 t) :
    let T0 := 2 * Real.pi / ω0
    D1 * Real.cos (ω0 * T0) - x2 T0 = D1 + D2 ∧
    (D1 = D2 → 0 < D1 →
      |D1 * Real.cos (ω0 * T0) - x2 T0| = Real.sqrt 2 * Real.sqrt (D1 ^ 2 + D2 ^ 2)) := by
  intro T0
  have hωT0 : ω0 * T0 = 2 * Real.pi := by
    dsimp only [T0]; field_simp [ne_of_gt hω]
  have hx2T0 : x2 T0 = -D2 := by
    have := hx2_anti 0
    simpa [T0, hx2_0] using this
  have hsep : D1 * Real.cos (ω0 * T0) - x2 T0 = D1 + D2 := by
    rw [hωT0, Real.cos_two_pi, hx2T0]; ring
  refine ⟨hsep, ?_⟩
  intro hD hDpos
  rw [hsep, ← hD, abs_of_pos (by linarith)]
  have hsq : Real.sqrt (D1 ^ 2 + D1 ^ 2) = Real.sqrt 2 * D1 := by
    rw [show D1 ^ 2 + D1 ^ 2 = 2 * D1 ^ 2 by ring,
        Real.sqrt_mul (by norm_num), Real.sqrt_sq (le_of_lt hDpos)]
  rw [hsq]
  have h2 : Real.sqrt 2 * (Real.sqrt 2 * D1) = (Real.sqrt 2 * Real.sqrt 2) * D1 := by ring
  rw [h2, Real.mul_self_sqrt (by norm_num)]
  ring

end

end NonlinearPounding
