import NonlinearPounding.DifferenceODE
import NonlinearPounding.ReboundBreakdown
import NonlinearPounding.SelfCenteringParadox

/-!
# Symmetric Yielding Cancellation, Residual-Augmented Decomposition, and Breakdown of
Equivalent-Linear / Kasai–Jagiasi–Jeng (1996) DDC Rules

Formalizes Theorem 5 and the design-rule implications of the companion paper
("Inelastic Seismic Separation Bounds"):

1. **Exact Symmetric Yielding Cancellation** (`symmetric_yielding_zero_separation`):
   when two equal-period, equal-damping buildings share identical inelastic deficit trajectories
   `q₁(t) = q₂(t)` (e.g., identical yield strength and post-yield stiffness under common ground
   motion), the Duhamel difference response vanishes identically (`z(t) = 0`) at ANY ductility `μ`.
2. **Residual-Plus-Dynamic Triangle Decomposition** (`residual_plus_dynamic_decomposition`):
   for any permanent residual offsets `(r₁, r₂)`, the total pounding separation decomposes into
   `|x₂(t) - x₁(t)| ≤ |r₂ - r₁| + |x̃₂(t) - x̃₁(t)|`, explaining why Residual-Augmented SRSS
   repairs asymmetric EPP/bilinear residual bias while collapsing to plain SRSS on zero-residual
   self-centering pairs.
3. **Exact Algebraic Ceiling of Kasai–Jagiasi–Jeng (1996) Inelastic DDC**
   (`kasai_ddc_rho_pos`, `kasai_ddc_rho_le_one`, `kasai_ddc_strictly_below_srss`,
   `kasai_ddc_fails_in_rebound_regime`):
   proves that the spectral correlation coefficient `ρ_DDC(r, ζ₁, ζ₂)` satisfies `0 < ρ_DDC ≤ 1`
   for EVERY positive period ratio `r > 0` and positive effective dampings `ζ₁, ζ₂ > 0`.
   Consequently, `G_DDC = √(D₁² + D₂² - 2 ρ_DDC D₁ D₂) < SRSS` **strictly and unconditionally**
   for every positive pair `(D₁, D₂)` — proving that NO positive-damping effective-period
   substitution into DDC (including Kasai–Jagiasi–Jeng 1996) can ever capture the
   `G > SRSS` regime produced by equal-period yield asymmetry (Theorem 2) or self-centering
   period doubling (Theorem 4).
4. **Destruction of the Linear Safe Zone `δ < 1.20`** (`linear_safe_zone_destroyed_by_asymmetry`):
   at equal elastic periods (`ω₁ = ω₂`, so the linear frequency-separation parameter
   `δ = |ω₂ - ω₁| / (ζ₁ ω₁ + ζ₂ ω₂) = 0 < 1.20`), linear separation is identically zero, whereas
   asymmetric inelasticity exceeds both Eurocode 8's `0.7 SRSS` (for `μ > 2.15` at `ζ = 5%`) and
   ASCE 7's `SRSS` (for `μ > 4.22` at `ζ = 5%`).
-/

namespace NonlinearPounding

noncomputable section

open Real

/-! ### 1. Exact Symmetric Yielding Cancellation -/

/-- **Symmetric Yielding Cancellation Theorem.**
If two equal-period, equal-damping buildings experience identical inelastic deficit histories
`q₁(t) = q₂(t)` (e.g., identical elastic periods `T₁ = T₂`, dampings `ζ₁ = ζ₂`, yield strengths
`u_{y1} = u_{y2}`, and hysteresis laws starting from rest under common ground acceleration `a_g`),
then the Duhamel difference response `z(t) = x₂(t) - x₁(t)` vanishes identically for ALL `t ≥ 0`
and ALL ductility demands `μ ≥ 1`. -/
theorem symmetric_yielding_zero_separation {ω0 ζ t : ℝ} {q : ℝ → ℝ} :
    duhamelResp ω0 ζ (fun s => q s - q s) t = 0 := by
  unfold duhamelResp
  simp

/-! ### 2. Residual-Plus-Dynamic Decomposition -/

/-- **Exact Residual-Plus-Dynamic Triangle Bound.**
Writing `xᵢ(t) = rᵢ + x̃ᵢ(t)` (permanent residual offset `rᵢ` plus zero-residual dynamic
oscillation `x̃ᵢ(t)`), the instantaneous separation obeys
`|x₂(t) - x₁(t)| ≤ |r₂ - r₁| + |x̃₂(t) - x̃₁(t)|`. -/
theorem residual_plus_dynamic_decomposition (x1 x2 r1 r2 : ℝ) :
    |x2 - x1| ≤ |r2 - r1| + |(x2 - r2) - (x1 - r1)| := by
  have heq : x2 - x1 = (r2 - r1) + ((x2 - r2) - (x1 - r1)) := by ring
  rw [heq]
  exact abs_add_le _ _

/-- **Sharpness of Residual Addition:** when the residual difference `(r₂ - r₁)` and dynamic
relative swing `(x̃₂ - x̃₁)` have the same sign, the triangle bound is attained with equality. -/
theorem residual_plus_dynamic_attained {x1 x2 r1 r2 : ℝ}
    (h1 : 0 ≤ r2 - r1) (h2 : 0 ≤ (x2 - r2) - (x1 - r1)) :
    |x2 - x1| = |r2 - r1| + |(x2 - r2) - (x1 - r1)| := by
  have heq : x2 - x1 = (r2 - r1) + ((x2 - r2) - (x1 - r1)) := by ring
  rw [heq, abs_of_nonneg (by linarith), abs_of_nonneg h1, abs_of_nonneg h2]

/-- Symmetric nonpositive same-sign attainment of the residual-plus-dynamic triangle bound. -/
theorem residual_plus_dynamic_attained_nonpos {x1 x2 r1 r2 : ℝ}
    (h1 : r2 - r1 ≤ 0) (h2 : (x2 - r2) - (x1 - r1) ≤ 0) :
    |x2 - x1| = |r2 - r1| + |(x2 - r2) - (x1 - r1)| := by
  have heq : x2 - x1 = (r2 - r1) + ((x2 - r2) - (x1 - r1)) := by ring
  rw [heq, abs_of_nonpos (by linarith), abs_of_nonpos h1, abs_of_nonpos h2]
  ring

/-! ### 3. Algebraic Ceiling and Structural Failure of Kasai–Jagiasi–Jeng (1996) DDC -/

/-- The Der Kiureghian (1980) / Jeng–Kasai–Maison (1992) / Kasai–Jagiasi–Jeng (1996) Double
Difference Combination (DDC) modal correlation coefficient `ρ_DDC(r, ζ₁, ζ₂)`, where
`r = T₂* / T₁* > 0` is the effective period ratio and `ζ₁*, ζ₂* > 0` are the effective dampings. -/
def kasaiRho (r z1 z2 : ℝ) : ℝ :=
  (8 * Real.sqrt (z1 * z2) * (z2 + z1 * r) * r * Real.sqrt r) /
    ((1 - r ^ 2) ^ 2 + 4 * z1 * z2 * r * (1 + r ^ 2) + 4 * (z1 ^ 2 + z2 ^ 2) * r ^ 2)

/-- The Double Difference Combination (DDC) separation estimate
`G_DDC = √(D₁² + D₂² - 2 ρ_DDC D₁ D₂)`. -/
def kasaiDDC (D1 D2 r z1 z2 : ℝ) : ℝ :=
  Real.sqrt (D1 ^ 2 + D2 ^ 2 - 2 * kasaiRho r z1 z2 * D1 * D2)

/-- The denominator of `kasaiRho` is strictly positive for all `r > 0`, `z₁ > 0`, `z₂ > 0`. -/
lemma kasai_denom_pos {r z1 z2 : ℝ} (hr : 0 < r) (hz1 : 0 < z1) (hz2 : 0 < z2) :
    0 < (1 - r ^ 2) ^ 2 + 4 * z1 * z2 * r * (1 + r ^ 2) + 4 * (z1 ^ 2 + z2 ^ 2) * r ^ 2 := by
  have h1 : 0 ≤ (1 - r ^ 2) ^ 2 := sq_nonneg _
  have h2 : 0 < 4 * z1 * z2 * r * (1 + r ^ 2) := by positivity
  have h3 : 0 < 4 * (z1 ^ 2 + z2 ^ 2) * r ^ 2 := by positivity
  linarith

/-- **Strict Positivity of DDC Correlation.** For every positive period ratio `r > 0` and
positive effective dampings `z₁, z₂ > 0`, `0 < ρ_DDC(r, z₁, z₂)`. -/
theorem kasai_ddc_rho_pos {r z1 z2 : ℝ} (hr : 0 < r) (hz1 : 0 < z1) (hz2 : 0 < z2) :
    0 < kasaiRho r z1 z2 := by
  unfold kasaiRho
  have hnum : 0 < 8 * Real.sqrt (z1 * z2) * (z2 + z1 * r) * r * Real.sqrt r := by
    have hsq1 : 0 < Real.sqrt (z1 * z2) := Real.sqrt_pos.mpr (mul_pos hz1 hz2)
    have hsq2 : 0 < Real.sqrt r := Real.sqrt_pos.mpr hr
    positivity
  exact div_pos hnum (kasai_denom_pos hr hz1 hz2)

/-- **Upper Bound `ρ_DDC ≤ 1`.** By AM–GM on `(z₁, z₂)` and `(1, r)`, the DDC correlation never
exceeds `1`, with equality iff `r = 1` and `z₁ = z₂` (guaranteeing a nonnegative radicand inside
`G_DDC` for all `D₁, D₂`). -/
theorem kasai_ddc_rho_le_one {r z1 z2 : ℝ} (hr : 0 < r) (hz1 : 0 < z1) (hz2 : 0 < z2) :
    kasaiRho r z1 z2 ≤ 1 := by
  unfold kasaiRho
  rw [div_le_one (kasai_denom_pos hr hz1 hz2)]
  -- With `u = √z₁`, `v = √z₂`, `s = √r`, the difference between denominator and numerator is
  -- `(1 - r²)² + 4 s² [(u v - v² s)² + (u v s² - u² s)²] ≥ 0` (exact sum of squares).
  set u := Real.sqrt z1
  set v := Real.sqrt z2
  set s := Real.sqrt r
  have hu : u ^ 2 = z1 := Real.sq_sqrt (le_of_lt hz1)
  have hv : v ^ 2 = z2 := Real.sq_sqrt (le_of_lt hz2)
  have hs : s ^ 2 = r := Real.sq_sqrt (le_of_lt hr)
  have huv : Real.sqrt (z1 * z2) = u * v := Real.sqrt_mul (le_of_lt hz1) z2
  rw [huv]
  have hid :
      (1 - r ^ 2) ^ 2 + 4 * z1 * z2 * r * (1 + r ^ 2) + 4 * (z1 ^ 2 + z2 ^ 2) * r ^ 2 -
        8 * (u * v) * (z2 + z1 * r) * r * s =
      (1 - r ^ 2) ^ 2 + 4 * s ^ 2 * ((u * v - v ^ 2 * s) ^ 2 + (u * v * s ^ 2 - u ^ 2 * s) ^ 2) := by
    rw [← hu, ← hv, ← hs]; ring
  have hnonneg :
      0 ≤ (1 - r ^ 2) ^ 2 +
        4 * s ^ 2 * ((u * v - v ^ 2 * s) ^ 2 + (u * v * s ^ 2 - u ^ 2 * s) ^ 2) := by
    positivity
  linarith

/-- **Universal Strict Ceiling of Equivalent-Linear DDC (`G_DDC < SRSS`).**
For ALL positive peak displacements `D₁, D₂ > 0`, ANY positive effective period ratio `r > 0`,
and ANY positive effective dampings `z₁, z₂ > 0`, the Kasai–Jagiasi–Jeng (1996) DDC formula is
**strictly smaller than SRSS**: `G_DDC < √(D₁² + D₂²)`. -/
theorem kasai_ddc_strictly_below_srss {D1 D2 r z1 z2 : ℝ}
    (hD1 : 0 < D1) (hD2 : 0 < D2) (hr : 0 < r) (hz1 : 0 < z1) (hz2 : 0 < z2) :
    kasaiDDC D1 D2 r z1 z2 < Real.sqrt (D1 ^ 2 + D2 ^ 2) := by
  unfold kasaiDDC
  have hρpos : 0 < kasaiRho r z1 z2 := kasai_ddc_rho_pos hr hz1 hz2
  have hρle1 : kasaiRho r z1 z2 ≤ 1 := kasai_ddc_rho_le_one hr hz1 hz2
  have hrad_nonneg : 0 ≤ D1 ^ 2 + D2 ^ 2 - 2 * kasaiRho r z1 z2 * D1 * D2 := by
    have hsq : 0 ≤ (D1 - D2) ^ 2 := sq_nonneg _
    nlinarith [mul_pos hD1 hD2]
  have hlt : D1 ^ 2 + D2 ^ 2 - 2 * kasaiRho r z1 z2 * D1 * D2 < D1 ^ 2 + D2 ^ 2 := by
    have : 0 < 2 * kasaiRho r z1 z2 * D1 * D2 := by positivity
    linarith
  exact Real.sqrt_lt_sqrt hrad_nonneg hlt

/-- **Equal-Peak EPP Rebound Comparison Against Equivalent-Linear DDC.**
Because `G_DDC < SRSS` unconditionally for all positive effective parameters `(r, z₁, z₂)` given
identical positive peaks `(D, D)`, every equal-peak elastic–EPP free-rebound release state with
`μ > μ_SRSS(ζ)` (Theorem 2) satisfies `G_DDC < SRSS < reboundSep ζ D D μ` for **every** choice
of effective period shift `r > 0` and effective dampings `z₁, z₂ > 0`. (Note: this theorem proves
the equal-peak EPP release comparison; it does not formalize SC trajectories or forced locking.) -/
theorem kasai_ddc_fails_in_rebound_regime {D ζ μ r z1 z2 : ℝ}
    (hD : 0 < D)
    (hγ : Real.sqrt 2 < 1 + decayRatio ζ)
    (hμ : muSRSS ζ < μ)
    (hr : 0 < r) (hz1 : 0 < z1) (hz2 : 0 < z2) :
    kasaiDDC D D r z1 z2 < Real.sqrt (D ^ 2 + D ^ 2) ∧
    Real.sqrt (D ^ 2 + D ^ 2) < reboundSep ζ D D μ := by
  have hμ_pos : 0 < μ := by
    have h1 : 0 < 1 + decayRatio ζ - Real.sqrt 2 := by linarith
    have h2 : 0 < 1 + decayRatio ζ := by linarith [Real.sqrt_pos.mpr (by norm_num : (0 : ℝ) < 2)]
    have hmu0 : 0 < muSRSS ζ := div_pos h2 h1
    linarith
  refine ⟨kasai_ddc_strictly_below_srss hD hD hr hz1 hz2, ?_⟩
  exact ((equal_period_srss_threshold_exact hD hμ_pos hγ).2.1).mpr hμ

/-! ### 4. Destruction of Paper 17's Linear Safe Zone (`δ < 1.20`) -/

/-- Linear frequency-separation parameter `δ = |ω₂ - ω₁| / (ζ₁ ω₁ + ζ₂ ω₂)` from the linear
companion study (Paper 17), where `δ < 1.20` guarantees `G_lin ≤ SRSS` across all excitations
compatible with a common response spectrum. -/
def linearDelta (ω1 ω2 z1 z2 : ℝ) : ℝ :=
  |ω2 - ω1| / (z1 * ω1 + z2 * ω2)

/-- At equal elastic periods (`ω₁ = ω₂`), `δ = 0 < 1.20` (deepest inside Paper 17's linear safe
zone, where linear pounding separation is identically zero), yet at `ζ = 5%`:
- `μ = 2.15` already strictly breaks Eurocode 8's `0.7 SRSS` rule, and
- `μ = 4.22` already strictly breaks ASCE 7's full `SRSS` rule! -/
theorem linear_safe_zone_destroyed_by_asymmetry {ω0 D : ℝ} (_hω : 0 < ω0) (hD : 0 < D) :
    linearDelta ω0 ω0 (1 / 20) (1 / 20) = 0 ∧
    (7 / 10 : ℝ) * Real.sqrt (D ^ 2 + D ^ 2) < reboundSep (1 / 20) D D (215 / 100) ∧
    Real.sqrt (D ^ 2 + D ^ 2) < reboundSep (1 / 20) D D (422 / 100) := by
  have h5 := equal_period_zeta5_concrete_bounds
  have hsq2 : Real.sqrt 2 < 1.415 := by
    have : (2 : ℝ) < 1.415 ^ 2 := by norm_num
    calc Real.sqrt 2 < Real.sqrt (1.415 ^ 2) := Real.sqrt_lt_sqrt (by norm_num) this
      _ = 1.415 := Real.sqrt_sq (by norm_num)
  have hγ_srss : Real.sqrt 2 < 1 + decayRatio (1 / 20) := by linarith [h5.1]
  have hγ_ec8 : 7 / 10 * Real.sqrt 2 < 1 + decayRatio (1 / 20) := by linarith [h5.1]
  refine ⟨by simp [linearDelta], ?_, ?_⟩
  · exact ((equal_period_ec8_07srss_threshold_exact hD (by norm_num) hγ_ec8).2).mpr h5.2.2.2
  · exact ((equal_period_srss_threshold_exact hD (by norm_num) hγ_srss).2.1).mpr h5.2.2.1

end

end NonlinearPounding
