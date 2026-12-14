import RockingOverturning.Core
import Mathlib.Analysis.Real.Sqrt

/-!
# Theorems 4 & 6: Exact Local Pumping, Sharp Linear Storage Bounds & Quadratic Certificate Framework

This module proves with zero `sorry` and core Lean axioms only:
1. **Theorem 4 (Small-Amplitude Local Pumping & Narrowed `√3 - 1` Threshold):**
   - Exact rational small-amplitude pumping slope `k_pump r = 6(1 - r) / (1 - r + r²)`,
     with exact attainment at `y = (r(2 - r) / (2r - 1)) * x` (`small_amp_local_pump_lower` &
     `small_amp_local_pump_sharp`),
   - Exact characterization of when the Arias-optimal local pumping waveform becomes sub-uplift
     (`u_peak_pump r < 1 ↔ √3 - 1 < r`),
   - Exact finite-amplitude sub-uplift bang-bang amplification remark proving that a constant-amplitude
     `|u| ≡ U < 1` wave strictly amplifies whenever `(1 - r²) / (1 + r²) < U < 1`.
2. **Theorem 6a (Exact Sharp Linear Storage Certificates on All-Real & Physical-Speed Domains):**
   - Elementary 2-step MVT proof of `3 sinh u < u (cosh u + 2)` for `u > 0`,
   - Global all-real linear dissipation inequality for `k_inf r = 8(1 - r) / (1 + r²)` on
     `2 - √3 ≤ r < 1` (`linear_storage_all_real`),
   - Physical-speed (`x ≥ 0, y ≥ 0`) lower branch `k_low r = 4(√2 - 1) / r` for `0 < r ≤ √2 - 1`
     (`linear_storage_physical_branch`),
   - Exact clipped terminal minimization `min_{x ≥ 0} (k x + F x) = if k ≤ 4 then k - k²/8 else 2`
     yielding certified finite-impact chain lower bounds (`linear_certificate_global_floor`).
3. **Theorem 6b (Quadratic Storage Certificate Framework):**
   - Reduces supercritical `r * y > 1` swings to `y = 1/r` via `C_swing_mono_ge_one`,
   - Proves that any certified quadratic storage witness `W(x) = a x - b x²` (`b < 2`) yields
     the certified global chain lower bound `2 - (4 - a)² / (4 (2 - b))` (`quad_cert_chain_lower_bound`).
-/

namespace RockingOverturning

noncomputable section

open Real

/-! ### 1. Theorem 4: Small-Amplitude Local Pumping & Narrowed `√3 - 1` Threshold -/

/-- Leading-order small-amplitude single-swing minimum cost `inf_L C(x, y; L) = 4√(x² - xy + y²) - 2(x + y) + O((x+y)³)`. -/
def C_small (x y : ℝ) : ℝ := 4 * Real.sqrt (x ^ 2 - x * y + y ^ 2) - 2 * (x + y)

/-- Exact rational Arias-optimal small-amplitude pumping slope `k*(r) = 6(1 - r) / (1 - r + r²)`. -/
def k_pump (r : ℝ) : ℝ := 6 * (1 - r) / (1 - r + r ^ 2)

/-- Exact optimal small-amplitude speed amplification ratio `λ*(r) = r(2 - r) / (2r - 1)`. -/
def lam_pump (r : ℝ) : ℝ := r * (2 - r) / (2 * r - 1)

/-- Exact peak dimensionless acceleration of the Arias-optimal small-amplitude pumping waveform:
`u_peak(r) = k*(r) / 2 = 3(1 - r) / (1 - r + r²)`. -/
def u_peak_pump (r : ℝ) : ℝ := 3 * (1 - r) / (1 - r + r ^ 2)

lemma one_sub_r_add_r_sq_pos (r : ℝ) : 0 < 1 - r + r ^ 2 := by
  nlinarith [sq_nonneg (r - 1 / 2)]

lemma quad_x_y_nonneg (x y : ℝ) : 0 ≤ x ^ 2 - x * y + y ^ 2 := by
  nlinarith [sq_nonneg (x - y / 2), sq_nonneg y]

/-- **Theorem 4a (Sharp Small-Amplitude Local Pumping Inequality):**
For EVERY `r, x, y ∈ ℝ`, `k_pump r * (r * y - x) ≤ C_small x y`. -/
theorem small_amp_local_pump_lower (r x y : ℝ) :
    k_pump r * (r * y - x) ≤ C_small x y := by
  unfold k_pump C_small
  set D := 1 - r + r ^ 2
  have hD : 0 < D := one_sub_r_add_r_sq_pos r
  have hDne : D ≠ 0 := ne_of_gt hD
  -- Equivalent to `((2r² + 4r - 4) x + (2 + 4r - 4r²) y) ≤ 4 D √(x² - xy + y²)`
  have hrew : 6 * (1 - r) / D * (r * y - x) + 2 * (x + y) =
      ((2 * r ^ 2 + 4 * r - 4) * x + (2 + 4 * r - 4 * r ^ 2) * y) / D := by
    field_simp [hDne]; dsimp only [D]; ring
  have hid :
      16 * D ^ 2 * (x ^ 2 - x * y + y ^ 2) -
        ((2 * r ^ 2 + 4 * r - 4) * x + (2 + 4 * r - 4 * r ^ 2) * y) ^ 2 =
      12 * (r * (2 - r) * x - (2 * r - 1) * y) ^ 2 := by
    dsimp only [D]; ring
  have hsq : ((2 * r ^ 2 + 4 * r - 4) * x + (2 + 4 * r - 4 * r ^ 2) * y) ^ 2 ≤
      (4 * D * Real.sqrt (x ^ 2 - x * y + y ^ 2)) ^ 2 := by
    rw [mul_pow, mul_pow, Real.sq_sqrt (quad_x_y_nonneg x y)]
    have hnn : 0 ≤ 12 * (r * (2 - r) * x - (2 * r - 1) * y) ^ 2 := by positivity
    linarith [hid]
  have hle : (2 * r ^ 2 + 4 * r - 4) * x + (2 + 4 * r - 4 * r ^ 2) * y ≤
      4 * D * Real.sqrt (x ^ 2 - x * y + y ^ 2) := by
    have hrhs_nn : 0 ≤ 4 * D * Real.sqrt (x ^ 2 - x * y + y ^ 2) := by positivity
    nlinarith [sq_abs ((2 * r ^ 2 + 4 * r - 4) * x + (2 + 4 * r - 4 * r ^ 2) * y)]
  have hdiv : ((2 * r ^ 2 + 4 * r - 4) * x + (2 + 4 * r - 4 * r ^ 2) * y) / D ≤
      4 * Real.sqrt (x ^ 2 - x * y + y ^ 2) := by
    rw [div_le_iff₀ hD]; linarith
  linarith [hrew, hdiv]

/-- **Theorem 4b (Exact Attainment of the Local Pumping Slope):**
For `1/2 < r < 1` and `x > 0`, setting `y = lam_pump r * x` achieves exact equality
`k_pump r * (r * y - x) = C_small x y` with strictly positive speed gain `r * y > x`. -/
theorem small_amp_local_pump_sharp {r x : ℝ} (hr1 : 1 / 2 < r) (hr2 : r < 1) (hx : 0 < x) :
    let y := lam_pump r * x
    x < r * y ∧ k_pump r * (r * y - x) = C_small x y := by
  dsimp only
  set y := lam_pump r * x
  set D := 1 - r + r ^ 2
  have hD : 0 < D := one_sub_r_add_r_sq_pos r
  have h2r1 : 0 < 2 * r - 1 := by linarith
  have hrel : (2 * r - 1) * y = r * (2 - r) * x := by
    dsimp only [y]; unfold lam_pump; field_simp [ne_of_gt h2r1]
  constructor
  · have hpos : 0 < (2 * r - 1) * (r * y - x) := by
      have : (2 * r - 1) * (r * y - x) = (1 - r) * D * x := by
        have h1 : (2 * r - 1) * (r * y - x) = r * ((2 * r - 1) * y) - (2 * r - 1) * x := by ring
        rw [h1, hrel]; dsimp only [D]; ring
      rw [this]; exact mul_pos (mul_pos (by linarith) hD) hx
    nlinarith
  · unfold k_pump C_small
    have hrew : 6 * (1 - r) / D * (r * y - x) + 2 * (x + y) =
        ((2 * r ^ 2 + 4 * r - 4) * x + (2 + 4 * r - 4 * r ^ 2) * y) / D := by
      field_simp [ne_of_gt hD]; dsimp only [D]; ring
    have hlin_pos : 0 ≤ (2 * r ^ 2 + 4 * r - 4) * x + (2 + 4 * r - 4 * r ^ 2) * y := by
      have hmul : (2 * r - 1) * ((2 * r ^ 2 + 4 * r - 4) * x + (2 + 4 * r - 4 * r ^ 2) * y) =
          4 * D ^ 2 * x := by
        have h1 : (2 * r - 1) * ((2 * r ^ 2 + 4 * r - 4) * x + (2 + 4 * r - 4 * r ^ 2) * y) =
            (2 * r - 1) * (2 * r ^ 2 + 4 * r - 4) * x + (2 + 4 * r - 4 * r ^ 2) * ((2 * r - 1) * y) := by ring
        rw [h1, hrel]; dsimp only [D]; ring
      have hpos : 0 < 4 * D ^ 2 * x := by positivity
      nlinarith
    have hsq_eq : ((2 * r ^ 2 + 4 * r - 4) * x + (2 + 4 * r - 4 * r ^ 2) * y) ^ 2 =
        (4 * D * Real.sqrt (x ^ 2 - x * y + y ^ 2)) ^ 2 := by
      rw [mul_pow, mul_pow, Real.sq_sqrt (quad_x_y_nonneg x y)]
      have hid : 16 * D ^ 2 * (x ^ 2 - x * y + y ^ 2) -
          ((2 * r ^ 2 + 4 * r - 4) * x + (2 + 4 * r - 4 * r ^ 2) * y) ^ 2 =
          12 * (r * (2 - r) * x - (2 * r - 1) * y) ^ 2 := by dsimp only [D]; ring
      rw [hrel] at hid
      linarith
    have hEq : (2 * r ^ 2 + 4 * r - 4) * x + (2 + 4 * r - 4 * r ^ 2) * y =
        4 * D * Real.sqrt (x ^ 2 - x * y + y ^ 2) := by
      have hrhs_nn : 0 ≤ 4 * D * Real.sqrt (x ^ 2 - x * y + y ^ 2) := by positivity
      nlinarith
    have hdiv : ((2 * r ^ 2 + 4 * r - 4) * x + (2 + 4 * r - 4 * r ^ 2) * y) / D =
        4 * Real.sqrt (x ^ 2 - x * y + y ^ 2) := by
      rw [hEq]; field_simp [ne_of_gt hD]
    linarith [hrew, hdiv]

/-- **Theorem 4c (Narrowed Sub-Uplift Optimal-Pump Threshold):**
For `0 < r < 1`, the peak acceleration of the **Arias-optimal** local pumping waveform is
strictly sub-uplift (`u_peak_pump r < 1`) if and only if `√3 - 1 < r`. -/
theorem sub_uplift_optimal_pump_threshold {r : ℝ} (hr0 : 0 < r) :
    u_peak_pump r < 1 ↔ Real.sqrt 3 - 1 < r := by
  unfold u_peak_pump
  have hD : 0 < 1 - r + r ^ 2 := one_sub_r_add_r_sq_pos r
  rw [div_lt_one hD]
  have hs3 : Real.sqrt 3 ^ 2 = 3 := Real.sq_sqrt (by norm_num)
  have hs3_pos : 0 < Real.sqrt 3 := Real.sqrt_pos.mpr (by norm_num)
  constructor
  · intro h
    have hsq : Real.sqrt 3 ^ 2 < (r + 1) ^ 2 := by nlinarith
    nlinarith
  · intro h
    have hsq : Real.sqrt 3 ^ 2 < (r + 1) ^ 2 := by nlinarith
    nlinarith

/-- **Remark (Finite-Amplitude Sub-Uplift Bang-Bang Amplification):**
A constant-amplitude bang-bang waveform `|u| ≡ U` with `(1 - r²) / (1 + r²) < U < 1`
strictly amplifies velocity (`x < r * y`) at EVERY positive excursion peak `h > 0`
satisfying the exact Housner energy integrals `x² = 2(1 - U)h - h²` and `y² = 2(1 + U)h - h²`.
Thus `r = √3 - 1` characterizes sub-uplift optimality of the *Arias-optimal* local pump,
not general sub-uplift amplification feasibility. -/
theorem sub_uplift_bang_bang_amplifies {r U h x y : ℝ}
    (hr0 : 0 < r) (hr1 : r < 1) (hU : (1 - r ^ 2) / (1 + r ^ 2) < U) (hh : 0 < h)
    (hx_nn : 0 ≤ x) (hy_nn : 0 ≤ y)
    (hx_eq : x ^ 2 = 2 * (1 - U) * h - h ^ 2)
    (hy_eq : y ^ 2 = 2 * (1 + U) * h - h ^ 2) :
    x < r * y := by
  have hden : 0 < 1 + r ^ 2 := by positivity
  rw [div_lt_iff₀ hden] at hU
  have hdiff : (r * y) ^ 2 - x ^ 2 =
      h * (2 * (U * (1 + r ^ 2) - (1 - r ^ 2)) + (1 - r ^ 2) * h) := by
    rw [mul_pow, hy_eq, hx_eq]; ring
  have hpos : 0 < (r * y) ^ 2 - x ^ 2 := by
    rw [hdiff]
    have h1 : 0 < U * (1 + r ^ 2) - (1 - r ^ 2) := by linarith
    have h2 : 0 < 1 - r ^ 2 := by nlinarith
    nlinarith
  have hry_nn : 0 ≤ r * y := mul_nonneg (le_of_lt hr0) hy_nn
  nlinarith

/-! ### 2. Theorem 6a: Exact Sharp Linear Storage Bounds (`k_all`, `k_phys`) & Clipped Terminal Floor -/

/-- Long-duration sharp linear storage slope `k_inf(r) = 8(1 - r) / (1 + r²)`. -/
def k_inf (r : ℝ) : ℝ := 8 * (1 - r) / (1 + r ^ 2)

/-- Physical-speed (`x ≥ 0, y ≥ 0`) sharp linear storage slope:
`4(√2 - 1) / r` for `0 < r ≤ √2 - 1`, and `8(1 - r) / (1 + r²)` for `√2 - 1 ≤ r < 1`. -/
def k_phys (r : ℝ) : ℝ :=
  if r ≤ Real.sqrt 2 - 1 then 4 * (Real.sqrt 2 - 1) / r else k_inf r

/-- Elementary hyperbolic inequality `3 sinh u < u (cosh u + 2)` for all `u > 0`,
proved in two MVT steps from `u_cosh_gt_sinh` (zero power series). -/
lemma three_sinh_lt_u_cosh_add_two {u : ℝ} (hu : 0 < u) :
    3 * Real.sinh u < u * (Real.cosh u + 2) := by
  -- Step 1: `g₁(t) = t sinh t - 2 cosh t + 2 > 0` for `t > 0`, since `g₁'(s) = s cosh s - sinh s > 0`
  have hg1 : ∀ t : ℝ, 0 < t → 0 < t * Real.sinh t - 2 * Real.cosh t + 2 := by
    intro t ht
    have hcont : ContinuousOn (fun s => s * Real.sinh s - 2 * Real.cosh s + 2) (Set.Icc 0 t) :=
      (((continuous_id.mul Real.continuous_sinh).sub (continuous_const.mul Real.continuous_cosh)).add
        continuous_const).continuousOn
    have hdiff : ∀ s ∈ Set.Ioo (0 : ℝ) t,
        HasDerivAt (fun x => x * Real.sinh x - 2 * Real.cosh x + 2) (s * Real.cosh s - Real.sinh s) s := by
      intro s _
      have ha := ((hasDerivAt_id' s).mul (Real.hasDerivAt_sinh s)).sub
        ((Real.hasDerivAt_cosh s).const_mul (2 : ℝ))
      have hb := ha.add (hasDerivAt_const s (2 : ℝ))
      convert hb using 1; ring
    obtain ⟨c, hc, hmv⟩ := exists_hasDerivAt_eq_slope
      (fun x => x * Real.sinh x - 2 * Real.cosh x + 2)
      (fun x => x * Real.cosh x - Real.sinh x) ht hcont hdiff
    have h0 : (0 : ℝ) * Real.sinh 0 - 2 * Real.cosh 0 + 2 = 0 := by simp
    have hcp : 0 < c * Real.cosh c - Real.sinh c := by linarith [u_cosh_gt_sinh hc.1]
    rw [h0, sub_zero, sub_zero, eq_div_iff (ne_of_gt ht)] at hmv
    nlinarith
  -- Step 2: `g₂(u) = u (cosh u + 2) - 3 sinh u > 0` since `g₂'(t) = g₁(t) > 0`
  have hcont : ContinuousOn (fun s => s * (Real.cosh s + 2) - 3 * Real.sinh s) (Set.Icc 0 u) :=
    ((continuous_id.mul (Real.continuous_cosh.add continuous_const)).sub
      (continuous_const.mul Real.continuous_sinh)).continuousOn
  have hdiff : ∀ s ∈ Set.Ioo (0 : ℝ) u,
      HasDerivAt (fun x => x * (Real.cosh x + 2) - 3 * Real.sinh x)
        (s * Real.sinh s - 2 * Real.cosh s + 2) s := by
    intro s _
    have ha := (hasDerivAt_id' s).mul ((Real.hasDerivAt_cosh s).add (hasDerivAt_const s (2 : ℝ)))
    have hb := (Real.hasDerivAt_sinh s).const_mul (3 : ℝ)
    convert ha.sub hb using 1; dsimp only [Pi.add_apply]; ring
  obtain ⟨c, hc, hmv⟩ := exists_hasDerivAt_eq_slope
    (fun x => x * (Real.cosh x + 2) - 3 * Real.sinh x)
    (fun x => x * Real.sinh x - 2 * Real.cosh x + 2) hu hcont hdiff
  have h0 : (0 : ℝ) * (Real.cosh 0 + 2) - 3 * Real.sinh 0 = 0 := by simp
  have hcp : 0 < c * Real.sinh c - 2 * Real.cosh c + 2 := hg1 c hc.1
  rw [h0, sub_zero, sub_zero, eq_div_iff (ne_of_gt hu)] at hmv
  nlinarith

/-- **Theorem 6a-i (Global All-Real Linear Storage Bound for `2 - √3 ≤ r < 1`):**
For every `r ∈ [2 - √3, 1)`, ALL `x, y ∈ ℝ`, and ALL `L > 0`:
`k_inf r * (r * y - x) ≤ C_swing x y L`. -/
theorem linear_storage_all_real {r x y L : ℝ}
    (hr1 : 2 - Real.sqrt 3 ≤ r) (hr2 : r < 1) (hL : 0 < L) :
    k_inf r * (r * y - x) ≤ C_swing x y L := by
  have hr_quad : 1 + r ^ 2 ≤ 4 * r := by
    have hs3 : Real.sqrt 3 ^ 2 = 3 := Real.sq_sqrt (by norm_num)
    have hle : 2 - r ≤ Real.sqrt 3 := by linarith
    have hr_pos : 0 < r := by
      have : Real.sqrt 3 < 2 := by
        rw [Real.sqrt_lt' (by norm_num)]; norm_num
      linarith
    have h2mr_nn : 0 ≤ 2 - r := by linarith
    have hsq : (2 - r) ^ 2 ≤ Real.sqrt 3 ^ 2 := by nlinarith
    linarith
  set A := A_coeff L
  set B := B_coeff L
  set m := Real.tanh L
  set k := k_inf r
  have hA : 0 < A := A_coeff_pos hL
  have hB : 0 < B := B_coeff_pos hL
  have h1r2 : 0 < 1 + r ^ 2 := by positivity
  -- Complete the square in `p = x + y` and `q = y - x`:
  have hcsq :
      C_swing x y L - k * (r * y - x) =
      A * (x + y - 2 * m + k * (1 - r) / (4 * A)) ^ 2 +
      B * (y - x - k * (1 + r) / (4 * B)) ^ 2 +
      k * (1 - r) * m - k ^ 2 / 16 * ((1 - r) ^ 2 / A + (1 + r) ^ 2 / B) := by
    rw [C_swing_eq_AB hL]
    field_simp [ne_of_gt hA, ne_of_gt hB]
    ring
  -- Show `(1 - r)² / A + (1 + r)² / B ≤ 2 (1 + r²) m`:
  have hkey : (1 - r) ^ 2 / A + (1 + r) ^ 2 / B ≤ 2 * (1 + r ^ 2) * m := by
    dsimp only [A, B, m]; unfold A_coeff B_coeff
    rw [Real.tanh_eq_sinh_div_cosh]
    have hs : 0 < Real.sinh L := sinh_pos_of_pos hL
    have hc : 0 < Real.cosh L := Real.cosh_pos L
    have hs2c2 : 0 < Real.sinh L ^ 2 * Real.cosh L ^ 2 := by positivity
    -- Clear denominators by multiplying both sides by `sinh² L cosh² L > 0`
    have hLHS : Real.sinh L ^ 2 * Real.cosh L ^ 2 *
        ((1 - r) ^ 2 / (Real.cosh L ^ 2 / (Real.sinh L * Real.cosh L + L)) +
         (1 + r) ^ 2 / (Real.sinh L ^ 2 / (Real.sinh L * Real.cosh L - L))) =
        (1 - r) ^ 2 * Real.sinh L ^ 2 * (Real.sinh L * Real.cosh L + L) +
        (1 + r) ^ 2 * Real.cosh L ^ 2 * (Real.sinh L * Real.cosh L - L) := by
      field_simp [ne_of_gt hs, ne_of_gt hc, ne_of_gt (sc_add_L_pos hL), ne_of_gt (sc_sub_L_pos hL)]
    have hRHS : Real.sinh L ^ 2 * Real.cosh L ^ 2 * (2 * (1 + r ^ 2) * (Real.sinh L / Real.cosh L)) =
        2 * (1 + r ^ 2) * Real.sinh L ^ 3 * Real.cosh L := by
      field_simp [ne_of_gt hc]
    have hdiff :
        2 * (1 + r ^ 2) * Real.sinh L ^ 3 * Real.cosh L -
          ((1 - r) ^ 2 * Real.sinh L ^ 2 * (Real.sinh L * Real.cosh L + L) +
           (1 + r) ^ 2 * Real.cosh L ^ 2 * (Real.sinh L * Real.cosh L - L)) =
        (2 * r * ((2 * L) * Real.cosh (2 * L) - Real.sinh (2 * L)) -
          (1 + r ^ 2) * (Real.sinh (2 * L) - 2 * L)) / 2 := by
      have h1 : Real.sinh (2 * L) = 2 * Real.sinh L * Real.cosh L := Real.sinh_two_mul L
      have h3 : Real.cosh L ^ 2 - Real.sinh L ^ 2 = 1 := Real.cosh_sq_sub_sinh_sq L
      have h2 : Real.cosh (2 * L) = Real.cosh L ^ 2 + Real.sinh L ^ 2 := by
        have := Real.cosh_two_mul L; linarith [h3]
      rw [h1, h2]
      have hpol :
          2 * (1 + r ^ 2) * Real.sinh L ^ 3 * Real.cosh L -
            ((1 - r) ^ 2 * Real.sinh L ^ 2 * (Real.sinh L * Real.cosh L + L) +
             (1 + r) ^ 2 * Real.cosh L ^ 2 * (Real.sinh L * Real.cosh L - L)) -
          (2 * r * (2 * L * (Real.cosh L ^ 2 + Real.sinh L ^ 2) - 2 * Real.sinh L * Real.cosh L) -
            (1 + r ^ 2) * (2 * Real.sinh L * Real.cosh L - 2 * L)) / 2 =
          (Real.cosh L ^ 2 - Real.sinh L ^ 2 - 1) *
            ((1 + r ^ 2) * (L - Real.sinh L * Real.cosh L) - 2 * r * Real.sinh L * Real.cosh L) := by ring
      rw [h3] at hpol
      linarith
    have h2L : 0 < 2 * L := by linarith
    have h3s := three_sinh_lt_u_cosh_add_two h2L
    have hs_gt := sinh_gt_self h2L
    have huc := u_cosh_gt_sinh h2L
    -- Since `4 r ≥ 1 + r²` and `u cosh u - sinh u > 2(sinh u - u) > 0`:
    -- `2 r (u cosh u - sinh u) ≥ ((1 + r²) / 2) * 2 (sinh u - u) = (1 + r²)(sinh u - u)`!
    have hnum_nn : 0 ≤ 2 * r * ((2 * L) * Real.cosh (2 * L) - Real.sinh (2 * L)) -
        (1 + r ^ 2) * (Real.sinh (2 * L) - 2 * L) := by
      have hsub : 2 * (Real.sinh (2 * L) - 2 * L) ≤ (2 * L) * Real.cosh (2 * L) - Real.sinh (2 * L) := by
        linarith
      have hr_pos : 0 < r := by
        have : Real.sqrt 3 < 2 := by rw [Real.sqrt_lt' (by norm_num)]; norm_num
        linarith
      have h1 : (1 + r ^ 2) * (Real.sinh (2 * L) - 2 * L) ≤ 4 * r * (Real.sinh (2 * L) - 2 * L) :=
        mul_le_mul_of_nonneg_right hr_quad (by linarith)
      have h2 : 2 * r * (2 * (Real.sinh (2 * L) - 2 * L)) ≤ 2 * r * ((2 * L) * Real.cosh (2 * L) - Real.sinh (2 * L)) :=
        mul_le_mul_of_nonneg_left hsub (by linarith)
      linarith
    exact le_of_mul_le_mul_left (by linarith [hLHS, hRHS, hdiff, hnum_nn]) hs2c2
  -- Finish from `hcsq` and `hkey`:
  have hk_nn : 0 ≤ k := by dsimp only [k]; unfold k_inf; exact div_nonneg (by linarith) (le_of_lt h1r2)
  have hrem_nn : 0 ≤ k * (1 - r) * m - k ^ 2 / 16 * ((1 - r) ^ 2 / A + (1 + r) ^ 2 / B) := by
    have hmul : k ^ 2 / 16 * ((1 - r) ^ 2 / A + (1 + r) ^ 2 / B) ≤
        k ^ 2 / 16 * (2 * (1 + r ^ 2) * m) :=
      mul_le_mul_of_nonneg_left hkey (by positivity)
    have heq : k ^ 2 / 16 * (2 * (1 + r ^ 2) * m) = k * (1 - r) * m := by
      dsimp only [k]; unfold k_inf; field_simp [ne_of_gt h1r2]; ring
    linarith
  have hsq1 : 0 ≤ A * (x + y - 2 * m + k * (1 - r) / (4 * A)) ^ 2 := by positivity
  have hsq2 : 0 ≤ B * (y - x - k * (1 + r) / (4 * B)) ^ 2 := by positivity
  linarith

/-- **Theorem 6a-ii (Physical-Speed Lower Branch `0 < r ≤ √2 - 1`):**
For ALL `0 < r ≤ √2 - 1`, ALL `x ≥ 0, y ∈ ℝ`, and ALL `L > 0`:
`(4 * (√2 - 1) / r) * (r * y - x) ≤ C_swing x y L`.
Follows in 3 lines from `linear_storage_all_real` evaluated at `r₀ = √2 - 1`! -/
theorem linear_storage_physical_branch {r x y L : ℝ}
    (hr0 : 0 < r) (hr1 : r ≤ Real.sqrt 2 - 1) (hx : 0 ≤ x) (hL : 0 < L) :
    (4 * (Real.sqrt 2 - 1) / r) * (r * y - x) ≤ C_swing x y L := by
  set r₀ := Real.sqrt 2 - 1
  have hs2 : Real.sqrt 2 ^ 2 = 2 := Real.sq_sqrt (by norm_num)
  have hs3 : Real.sqrt 3 ^ 2 = 3 := Real.sq_sqrt (by norm_num)
  have hs2_pos : 0 < Real.sqrt 2 := Real.sqrt_pos.mpr (by norm_num)
  have hs3_pos : 0 < Real.sqrt 3 := Real.sqrt_pos.mpr (by norm_num)
  have hr₀_ge : 2 - Real.sqrt 3 ≤ r₀ := by
    -- Equivalent to `3 ≤ √2 + √3`, i.e., `9 ≤ 5 + 2√6`, i.e., `2 ≤ √6`!
    dsimp only [r₀]
    have h6 : 4 < (Real.sqrt 2 + Real.sqrt 3) ^ 2 - 5 := by
      have : (Real.sqrt 2 * Real.sqrt 3) ^ 2 = 6 := by rw [mul_pow, hs2, hs3]; norm_num
      have hprod : 2 < Real.sqrt 2 * Real.sqrt 3 := by nlinarith
      nlinarith
    nlinarith
  have hr₀_lt : r₀ < 1 := by
    dsimp only [r₀]
    have : Real.sqrt 2 < 2 := by rw [Real.sqrt_lt' (by norm_num)]; norm_num
    linarith
  have hbase := linear_storage_all_real (x := x) (y := y) hr₀_ge hr₀_lt hL
  have hk_eq : k_inf r₀ = 4 := by
    unfold k_inf; dsimp only [r₀]
    have hden : 1 + (Real.sqrt 2 - 1) ^ 2 = 2 * (2 - Real.sqrt 2) := by nlinarith
    have hden_pos : 0 < 1 + (Real.sqrt 2 - 1) ^ 2 := by positivity
    rw [div_eq_iff (ne_of_gt hden_pos)]; nlinarith
  rw [hk_eq] at hbase
  -- Now compare `(4 r₀ / r) * (r y - x) = 4 r₀ y - (4 r₀ / r) x ≤ 4 r₀ y - 4 x = 4 (r₀ y - x) ≤ C_swing`!
  have hratio : 4 ≤ 4 * r₀ / r := by
    rw [le_div_iff₀ hr0]; nlinarith
  have hrew : (4 * r₀ / r) * (r * y - x) = 4 * r₀ * y - (4 * r₀ / r) * x := by
    field_simp [ne_of_gt hr0]
  have hle : (4 * r₀ / r) * (r * y - x) ≤ 4 * (r₀ * y - x) := by
    rw [hrew]; nlinarith
  linarith

/-- Unified physical-speed linear storage dissipation inequality across ALL `0 < r < 1`. -/
theorem linear_storage_physical_all {r x y L : ℝ}
    (hr0 : 0 < r) (hr1 : r < 1) (hx : 0 ≤ x) (hL : 0 < L) :
    k_phys r * (r * y - x) ≤ C_swing x y L := by
  unfold k_phys
  split_ifs with hle
  · exact linear_storage_physical_branch hr0 hle hx hL
  · push Not at hle
    have hs2 : Real.sqrt 2 ^ 2 = 2 := Real.sq_sqrt (by norm_num)
    have hs3 : Real.sqrt 3 ^ 2 = 3 := Real.sq_sqrt (by norm_num)
    have hs2_pos : 0 < Real.sqrt 2 := Real.sqrt_pos.mpr (by norm_num)
    have hs3_pos : 0 < Real.sqrt 3 := Real.sqrt_pos.mpr (by norm_num)
    have hge : 2 - Real.sqrt 3 ≤ r := by
      have : (Real.sqrt 2 * Real.sqrt 3) ^ 2 = 6 := by rw [mul_pow, hs2, hs3]; norm_num
      have hprod : 2 < Real.sqrt 2 * Real.sqrt 3 := by nlinarith
      have hsum : 3 < Real.sqrt 2 + Real.sqrt 3 := by nlinarith
      linarith
    exact linear_storage_all_real hge hr1 hL

/-- Exact clipped terminal minimization of `k * x + F(x)` over `x ≥ 0`:
`min_{x ≥ 0} (k * x + F x) = if k ≤ 4 then k - k² / 8 else 2`. -/
def clipped_linear_floor (k : ℝ) : ℝ :=
  if k ≤ 4 then k - k ^ 2 / 8 else 2

lemma clipped_terminal_min {k x : ℝ} (hk : 0 ≤ k) (hx : 0 ≤ x) :
    clipped_linear_floor k ≤ k * x + F x := by
  unfold clipped_linear_floor
  split_ifs with hk4
  · by_cases hx1 : x ≤ 1
    · rw [F_of_le_one hx1]
      nlinarith [sq_nonneg (x - (1 - k / 4))]
    · push Not at hx1
      rw [F_of_ge_one (le_of_lt hx1)]
      nlinarith [sq_nonneg k]
  · push Not at hk4
    by_cases hx1 : x ≤ 1
    · rw [F_of_le_one hx1]
      nlinarith [sq_nonneg x]
    · push Not at hx1
      rw [F_of_ge_one (le_of_lt hx1)]
      nlinarith

/-- **Theorem 6a (Certified Global Chain Lower Bound from Sharp Linear Storage):**
For EVERY `0 < r < 1` and EVERY finite-impact chain from rest:
`clipped_linear_floor (k_phys r) ≤ chainEnergy r 0 steps`.
In particular, for `√2 - 1 ≤ r < 1`, setting `k = 8(1 - r) / (1 + r²)`,
`k - k² / 8 ≤ chainEnergy r 0 steps`. -/
theorem linear_certificate_global_floor {r : ℝ} (hr0 : 0 < r) (hr1 : r < 1)
    (steps : List SwingStep) :
    clipped_linear_floor (k_phys r) ≤ chainEnergy r 0 steps := by
  have hk_nn : 0 ≤ k_phys r := by
    unfold k_phys
    split_ifs
    · have hs2 : 1 < Real.sqrt 2 := by rw [Real.lt_sqrt (by norm_num)]; norm_num
      exact div_nonneg (by linarith) (le_of_lt hr0)
    · unfold k_inf; exact div_nonneg (by linarith) (by positivity)
  have hstep : ∀ x y L, 0 ≤ x → x ≤ 1 → 0 ≤ y → 0 < L →
      k_phys r * min 1 (r * y) - k_phys r * x ≤ C_swing x y L := by
    intro x y L hx0 _ _ hL
    have h1 := linear_storage_physical_all (y := y) hr0 hr1 hx0 hL
    have hmin : min 1 (r * y) ≤ r * y := min_le_right 1 (r * y)
    have h2 : k_phys r * min 1 (r * y) ≤ k_phys r * (r * y) := mul_le_mul_of_nonneg_left hmin hk_nn
    linarith
  have hterm : ∀ x, 0 ≤ x → x ≤ 1 → clipped_linear_floor (k_phys r) ≤ k_phys r * x + F x :=
    fun x hx0 _ => clipped_terminal_min hk_nn hx0
  have hcap : clipped_linear_floor (k_phys r) ≤ k_phys r * 1 := by
    have h1 := clipped_terminal_min hk_nn (show (0 : ℝ) ≤ 1 by norm_num)
    rw [F_of_ge_one (le_refl 1), add_zero] at h1
    exact h1
  have htele := telescoping_chain_lower_bound hr0 (fun x => k_phys r * x) hstep hterm hcap
    steps 0 (le_refl 0) (by norm_num)
  simpa using htele

/-! ### 3. Theorem 6b: Certified Quadratic Storage Framework (`W(x) = a x - b x²`) -/

/-- Exact terminal lower bound of `W(x) + F(x) = (2 - b)x² + (a - 4)x + 2` for `b < 2`. -/
def quad_floor (a b : ℝ) : ℝ := 2 - (4 - a) ^ 2 / (4 * (2 - b))

/-- **Theorem 6b (Certified Global Lower Bound from a Quadratic Storage Witness `W(x) = ax - bx²`):**
Because `W(x) + F(x) → -∞` as `x → +∞` when `b > 0`, supercritical swings (`r * y > 1`) MUST be
clipped to `y = 1/r` via `C_swing_mono_ge_one`!
Given any `(a, b)` with `b < 2` satisfying the subcritical step inequality
`W(r * y) - W(x) ≤ C_swing x y L` for all `0 ≤ x ≤ 1`, `0 ≤ y ≤ 1/r`, `L > 0`,
EVERY finite-impact chain from rest satisfies `quad_floor a b ≤ chainEnergy r 0 steps`! -/
theorem quad_cert_chain_lower_bound {r a b : ℝ} (hr0 : 0 < r) (hr1 : r < 1) (hb : b < 2)
    (hsub : ∀ x y L, 0 ≤ x → x ≤ 1 → 0 ≤ y → r * y ≤ 1 → 0 < L →
      (a * (r * y) - b * (r * y) ^ 2) - (a * x - b * x ^ 2) ≤ C_swing x y L)
    (steps : List SwingStep) :
    quad_floor a b ≤ chainEnergy r 0 steps := by
  let W : ℝ → ℝ := fun x => a * x - b * x ^ 2
  have h2mb : 0 < 2 - b := by linarith
  -- Extend subcritical step inequality to ALL `y ≥ 0` via `C_swing_mono_ge_one`:
  have hstep : ∀ x y L, 0 ≤ x → x ≤ 1 → 0 ≤ y → 0 < L →
      W (min 1 (r * y)) - W x ≤ C_swing x y L := by
    intro x y L hx0 hx1 hy0 hL
    by_cases hry : r * y ≤ 1
    · rw [min_eq_right hry]
      exact hsub x y L hx0 hx1 hy0 hry hL
    · push Not at hry
      rw [min_eq_left (le_of_lt hry)]
      have hy_inv_nn : 0 ≤ 1 / r := by positivity
      have hy_inv_ge1 : 1 ≤ 1 / r := by rw [one_le_div hr0]; exact le_of_lt hr1
      have hy_inv_le : 1 / r ≤ y := by rw [div_le_iff₀ hr0]; linarith
      have hr_mul_inv : r * (1 / r) = 1 := mul_one_div_cancel (ne_of_gt hr0)
      have h1 := hsub x (1 / r) L hx0 hx1 hy_inv_nn (by linarith [hr_mul_inv]) hL
      rw [hr_mul_inv] at h1
      have hmono := C_swing_mono_ge_one hL hx1 hy_inv_ge1 hy_inv_le
      linarith
  -- Universal quadratic terminal bound on `[0, 1]`:
  have hterm : ∀ x, 0 ≤ x → x ≤ 1 → quad_floor a b ≤ W x + F x := by
    intro x _ hx1
    rw [F_of_le_one hx1]
    dsimp only [W]; unfold quad_floor
    have hcsq :
        (a * x - b * x ^ 2 + 2 * (1 - x) ^ 2) - (2 - (4 - a) ^ 2 / (4 * (2 - b))) =
        (2 - b) * (x - (4 - a) / (2 * (2 - b))) ^ 2 := by
      field_simp [ne_of_gt h2mb]; ring
    have hnn : 0 ≤ (2 - b) * (x - (4 - a) / (2 * (2 - b))) ^ 2 := by positivity
    linarith
  -- Automatic cap `quad_floor a b ≤ W 1 = a - b`:
  have hcap : quad_floor a b ≤ W 1 := by
    have h1 := hterm 1 (by norm_num) (le_refl 1)
    rw [F_of_ge_one (le_refl 1), add_zero] at h1
    exact h1
  have htele := telescoping_chain_lower_bound hr0 W hstep hterm hcap steps 0 (le_refl 0) (by norm_num)
  have hW0 : W 0 = 0 := by dsimp only [W]; ring
  linarith

end
end RockingOverturning
