import Mathlib

/-!
# Parametric Building-Code Audit Theorems

Universal (all-parameter) proofs closing the building-code contradictions that
`codecheck/lean.py`'s single-point interval generator could not discharge:
1. `aci318_25_exact_three_eighths_residual_shear_cliff`: closes the unproved
   ACI 318M-25 §22.5.5.1.1 shear continuity check at `fc_crit`, proving a strict
   capacity drop for every deep beam `d > 250 mm` and an exact `3/8` (37.5%) cliff
   at `d = 1500 mm, r ≤ 0.14` independent of `Av, bw, fyt, s`.
2. `aisc360_cirsoc301_e3_rpow_transition_gap`: closes the unproved `Real.rpow`
   flexural-buckling transition discontinuity of AISC 360-22 §E3 / CIRSOC 301 §E.3
   at `λc = 1.5` (`Fy / Fe = 9/4`) for all `Fy > 0`.

Proved autonomously by `Goedel-Prover-V3-FP8` and machine-checked in Lean 4.34.1 + Mathlib
against strictly standard axioms `{propext, Classical.choice, Quot.sound}`.
-/

namespace CodeContradictions

/-- Universal ACI 318M-25 §22.5.5.1.1 residual shear cliff at `fc_crit`,
proving strict discontinuity for all `d > 250 mm` and the exact `3/8` (37.5%)
capacity drop at `d = 1500 mm, r ≤ 0.14`. -/
theorem aci318_25_exact_three_eighths_residual_shear_cliff
    {Av bw d fyt s r : ℝ}
    (hAv : 0 < Av) (hbw : 0 < bw) (hd : 250 < d)
    (hfyt : 0 < fyt) (hs : 0 < s) (hr : 0 < r) :
    let fc_crit := (Av * fyt / ((0.062 : ℝ) * bw * s)) ^ 2
    let lam_s := Real.sqrt (2 / (1 + (0.004 : ℝ) * d))
    let Vs := Av * fyt * d / s
    let Vn_ab := max (0.17 : ℝ) ((0.66 : ℝ) * r) * Real.sqrt fc_crit * bw * d + Vs
    let Vn_c25 := max (0.083 : ℝ) ((0.66 : ℝ) * lam_s * r) * Real.sqrt fc_crit * bw * d + Vs
    Vn_c25 < Vn_ab ∧
    (d = 1500 → r ≤ 0.14 → Vn_c25 = (5 / 8 : ℝ) * Vn_ab) := by
  let fc_crit : ℝ := (Av * fyt / ((0.062 : ℝ) * bw * s)) ^ 2
  let lam_s : ℝ := Real.sqrt (2 / (1 + (0.004 : ℝ) * d))
  let Vs : ℝ := Av * fyt * d / s
  let Vn_ab : ℝ := max (0.17 : ℝ) ((0.66 : ℝ) * r) * Real.sqrt fc_crit * bw * d + Vs
  let Vn_c25 : ℝ := max (0.083 : ℝ) ((0.66 : ℝ) * lam_s * r) * Real.sqrt fc_crit * bw * d + Vs
  change Vn_c25 < Vn_ab ∧ (d = 1500 → r ≤ 0.14 → Vn_c25 = (5 / 8 : ℝ) * Vn_ab)
  have hden_pos : 0 < (0.062 : ℝ) * bw * s := by positivity
  have hnum_pos : 0 < Av * fyt := mul_pos hAv hfyt
  have hfc_pos : 0 < fc_crit := by dsimp [fc_crit]; positivity
  have hsqrt_pos : 0 < Real.sqrt fc_crit := Real.sqrt_pos.mpr hfc_pos
  have hfac_pos : 0 < Real.sqrt fc_crit * bw * d := by positivity
  have hlam_lt_one : lam_s < 1 := by
    dsimp [lam_s]
    have hden : 0 < 1 + (0.004 : ℝ) * d := by nlinarith
    have hx_nonneg : 0 ≤ 2 / (1 + (0.004 : ℝ) * d) := by positivity
    have hx_lt : 2 / (1 + (0.004 : ℝ) * d) < 1 := by rw [div_lt_one hden]; nlinarith
    simpa using Real.sqrt_lt_sqrt hx_nonneg hx_lt
  have hcoef_lt :
      max (0.083 : ℝ) ((0.66 : ℝ) * lam_s * r) < max (0.17 : ℝ) ((0.66 : ℝ) * r) := by
    rw [max_lt_iff]
    constructor
    · exact lt_of_lt_of_le (by norm_num) (le_max_left _ _)
    · exact lt_of_lt_of_le (by nlinarith) (le_max_right _ _)
  have hmul_lt := mul_lt_mul_of_pos_right hcoef_lt hfac_pos
  constructor
  · dsimp [Vn_c25, Vn_ab]; nlinarith [hmul_lt]
  · intro hd1500 hr14
    have hlam_le : lam_s ≤ (4 / 5 : ℝ) := by
      dsimp [lam_s]
      rw [hd1500]
      have harg : 2 / (1 + (0.004 : ℝ) * 1500) = (2 : ℝ) / 7 := by norm_num
      rw [harg]
      calc
        Real.sqrt ((2 : ℝ) / 7) ≤ Real.sqrt ((4 / 5 : ℝ) ^ 2) :=
          Real.sqrt_le_sqrt (by norm_num)
        _ = 4 / 5 := Real.sqrt_sq (by norm_num)
    have hmax_c25 : max (0.083 : ℝ) ((0.66 : ℝ) * lam_s * r) = (0.083 : ℝ) := by
      apply max_eq_left
      have hlam_nonneg : 0 ≤ lam_s := by dsimp [lam_s]; positivity
      have h2 : (0.66 : ℝ) * lam_s ≤ (0.66 : ℝ) * (4 / 5) :=
        mul_le_mul_of_nonneg_left hlam_le (by norm_num)
      have h1 : (0.66 : ℝ) * lam_s * r ≤ (0.66 : ℝ) * (4 / 5) * (0.14 : ℝ) :=
        mul_le_mul h2 hr14 hr.le (by positivity)
      nlinarith
    have hmax_ab : max (0.17 : ℝ) ((0.66 : ℝ) * r) = (0.17 : ℝ) := by
      apply max_eq_left; nlinarith
    have hsqrt_eq : Real.sqrt fc_crit = Av * fyt / ((0.062 : ℝ) * bw * s) := by
      dsimp [fc_crit]
      rw [Real.sqrt_sq_eq_abs, abs_of_pos (div_pos hnum_pos hden_pos)]
    have hbw_ne : bw ≠ 0 := ne_of_gt hbw
    have hs_ne : s ≠ 0 := ne_of_gt hs
    have hbws_ne : (0.062 : ℝ) * bw * s ≠ 0 := by positivity
    dsimp [Vn_c25, Vn_ab, Vs]
    rw [hmax_c25, hmax_ab, hsqrt_eq, hd1500]
    field_simp [hbw_ne, hs_ne, hbws_ne]
    ring

/-- Exact `Real.rpow` discontinuity between the elastic (`0.877 / λc²`)
and inelastic (`0.658^(λc²)`) column flexural buckling formulas of AISC 360-22 §E3
and CIRSOC 301 §E.3 at the transition boundary `λc = 1.5` (`Fy / Fe = 9 / 4`). -/
theorem aisc360_cirsoc301_e3_rpow_transition_gap
    {Fy : ℝ} (hFy : 0 < Fy) :
    (0.877 : ℝ) / (9 / 4 : ℝ) * Fy < (0.658 : ℝ) ^ (9 / 4 : ℝ) * Fy := by
  let c : ℝ := (0.877 : ℝ) / (9 / 4 : ℝ)
  let b : ℝ := (0.658 : ℝ) ^ (9 / 4 : ℝ)
  have hc_pos : 0 < c := by dsimp [c]; positivity
  have hb_pos : 0 < b := by dsimp [b]; exact Real.rpow_pos_of_pos (by norm_num) _
  have hb4 : b ^ 4 = (0.658 : ℝ) ^ 9 := by
    dsimp [b]
    rw [← Real.rpow_natCast, ← Real.rpow_mul (by norm_num : (0 : ℝ) ≤ 0.658)]
    norm_num
  have hpow : c ^ 4 < b ^ 4 := by rw [hb4]; dsimp [c]; norm_num
  have hcoef : c < b :=
    (pow_lt_pow_iff_left₀ hc_pos.le hb_pos.le (by norm_num : (4 : ℕ) ≠ 0)).mp hpow
  simpa [c, b] using mul_lt_mul_of_pos_right hcoef hFy

end CodeContradictions
