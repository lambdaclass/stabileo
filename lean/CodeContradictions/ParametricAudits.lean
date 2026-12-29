import Mathlib

/-!
# Parametric Building-Code Audit Theorems

Universal (all-parameter) proofs closing the building-code contradictions that
`codecheck/lean.py`'s single-point interval generator could not discharge:
1. `aci318_25_exact_three_eighths_residual_shear_cliff` (`CODE-02`)
2. `aisc360_cirsoc301_e3_rpow_transition_gap` (`CODE-03`)
3. `aisc360_22_e7_round_hss_exceeds_gross_area` (`CODE-08`)
4. `aisc360_22_g2_kv_step_discontinuity` (`CODE-09`)
5. `eurocode8_4_3_3_lambda_base_shear_cliff` (`CODE-10`)
6. `eurocode8_4_4_2_pdelta_theta_cliff` (`CODE-11`)
7. `cirsoc103_7_3_4_double_R_underestimation` (`CODE-12`)
8. `cirsoc103_8_4_4_pdelta_empty_interval` (`CODE-13`)
9. `eurocode3_table52_class3_4_plate_cliff` (`CODE-14`)
10. `eurocode3_annex_b2_kzy_decreases_with_slenderness` (`CODE-15`)
11. `cirsoc301_f7_16_printed_denominator_inversion` (`CODE-16`)
12. `aci318_19_universal_shear_cliff_no_floor` (`CODE-17`)

Proved by `Goedel-Prover-V3-FP8` and `Claude Sonnet 5.5`, and machine-checked in
Lean 4.34.1 + Mathlib against strictly standard axioms
`{propext, Classical.choice, Quot.sound}`.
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

/-- **CODE-08:** Universal parametric proof of AISC 360-22 §E7.2 Eq. (E7-6) for round HSS:
for every modulus `E > 0` and yield strength `Fy > 0`, at the slenderness transition
`D/t = 0.11 E/Fy`, the reduced area exceeds gross area (`Ae/Ag = 167/165 > 1`),
and `Ae/Ag > 1` throughout `[0.11 E/Fy, 0.114 E/Fy)`. -/
theorem aisc360_22_e7_round_hss_exceeds_gross_area
    {E Fy Dt : ℝ} (hE : 0 < E) (hFy : 0 < Fy) :
    let ae_ratio (x : ℝ) : ℝ := (38 / 1000 : ℝ) * E / (Fy * x) + 2 / 3
    (ae_ratio ((11 / 100 : ℝ) * E / Fy) = 167 / 165) ∧
    (1 < ae_ratio ((11 / 100 : ℝ) * E / Fy)) ∧
    ((11 / 100 : ℝ) * E / Fy ≤ Dt → Dt < (114 / 1000 : ℝ) * E / Fy → 1 < ae_ratio Dt) := by
  have hE_ne : E ≠ 0 := ne_of_gt hE
  have hFy_ne : Fy ≠ 0 := ne_of_gt hFy
  dsimp only
  have hmain :
      (38 / 1000 : ℝ) * E / (Fy * ((11 / 100 : ℝ) * E / Fy)) + 2 / 3 = 167 / 165 := by
    have hden : Fy * ((11 / 100 : ℝ) * E / Fy) = (11 / 100 : ℝ) * E := by
      field_simp [hFy_ne]
    rw [hden]
    field_simp [hE_ne]
    ring
  refine ⟨hmain, ?_, ?_⟩
  · rw [hmain]
    norm_num
  · intro hlow hhigh
    have hpos_t : 0 < (11 / 100 : ℝ) * E / Fy := by
      have h11 : (0 : ℝ) < 11 / 100 := by norm_num
      exact div_pos (mul_pos h11 hE) hFy
    have hDt_pos : 0 < Dt := lt_of_lt_of_le hpos_t hlow
    have hden_pos : 0 < Fy * Dt := mul_pos hFy hDt_pos
    have hden_lt : Fy * Dt < (114 / 1000 : ℝ) * E := by
      calc
        Fy * Dt < Fy * ((114 / 1000 : ℝ) * E / Fy) := by
          exact mul_lt_mul_of_pos_left hhigh hFy
        _ = (114 / 1000 : ℝ) * E := by
          field_simp [hFy_ne]
    have hkey : (1 / 3 : ℝ) * (Fy * Dt) < (38 / 1000 : ℝ) * E := by
      nlinarith [hden_lt]
    have hratio : (1 / 3 : ℝ) < (38 / 1000 : ℝ) * E / (Fy * Dt) := by
      rw [lt_div_iff₀ hden_pos]
      exact hkey
    nlinarith

/-- **CODE-09:** Universal parametric proof of AISC 360-22 §G2.1(b)(2) Eqs. (G2-5)/(G2-6):
at `a/h = 3`, `kv = 5 + 5/(a/h)² = 50/9` drops discontinuously to `5.34` by exact
step `97/450` (relative drop `-97/2500 = -3.88%`), and `5 + 5/(a/h)² > 5.34` holds
for every `0 < a/h ≤ 3`. -/
theorem aisc360_22_g2_kv_step_discontinuity
    {ah : ℝ} (hah_pos : 0 < ah) (hah_le : ah ≤ 3) :
    let kv_stiff (x : ℝ) : ℝ := 5 + 5 / x ^ 2
    let kv_unstiff : ℝ := 534 / 100
    (kv_stiff 3 = 50 / 9) ∧
    (kv_stiff 3 - kv_unstiff = 97 / 450) ∧
    ((kv_unstiff - kv_stiff 3) / kv_stiff 3 = -(97 / 2500 : ℝ)) ∧
    (kv_unstiff < kv_stiff ah) := by
  dsimp only
  constructor
  · norm_num
  constructor
  · norm_num
  constructor
  · norm_num
  · have hsq_pos : 0 < ah ^ 2 := pow_pos hah_pos 2
    have hsq_le : ah ^ 2 ≤ 9 := by
      have h1 : 0 ≤ 3 - ah := by linarith
      have h2 : 0 ≤ 3 + ah := by linarith
      nlinarith [mul_nonneg h1 h2]
    have hdiv : (5 : ℝ) / 9 ≤ 5 / ah ^ 2 :=
      div_le_div_of_nonneg_left (by norm_num) hsq_pos hsq_le
    have hnum : (534 : ℝ) / 100 < 5 + 5 / 9 := by norm_num
    linarith

/-- **CODE-10:** Universal parametric proof of EN 1998-1:2004 §4.3.3.2.2(1)
`λ` correction factor step at `T₁ = 2 T_C`: for every mass `m > 0` and spectral
ordinate `Sd > 0`, base shear jumps discontinuously by exact ratio `20/17` (`+3/17 ≈ +17.65%`). -/
theorem eurocode8_4_3_3_lambda_base_shear_cliff
    {m Sd : ℝ} (hm : 0 < m) (hSd : 0 < Sd) :
    let Fb_low : ℝ := (85 / 100 : ℝ) * Sd * m
    let Fb_high : ℝ := Sd * m
    (Fb_low < Fb_high) ∧
    (Fb_high / Fb_low = 20 / 17) ∧
    ((Fb_high - Fb_low) / Fb_low = 3 / 17) := by
  dsimp only
  have hlow_pos : 0 < (85 / 100 : ℝ) * Sd * m := by positivity
  have hlow_ne : (85 / 100 : ℝ) * Sd * m ≠ 0 := hlow_pos.ne'
  constructor
  · nlinarith [mul_pos hSd hm]
  constructor
  · field_simp [hlow_ne]
    ring
  · field_simp [hlow_ne]
    ring

/-- **CODE-11:** Universal parametric proof of EN 1998-1:2004 §4.4.2.2(2):
for every first-order action effect `M1 > 0` and drift sensitivity `0.10 < θ ≤ 0.20`,
switching from `1.0` (`θ ≤ 0.10`) to `1/(1 - θ)` creates an exact right-limit step
of `+1/9` (`+11.11%`) and strictly satisfies `M1 / (1 - θ) > (10/9) * M1`. -/
theorem eurocode8_4_4_2_pdelta_theta_cliff
    {M1 θ : ℝ} (hM1 : 0 < M1) (hθ_lo : (1 / 10 : ℝ) < θ) (hθ_hi : θ ≤ 1 / 5) :
    ((1 : ℝ) / (1 - (1 / 10 : ℝ)) = 10 / 9) ∧
    ((1 : ℝ) / (1 - (1 / 10 : ℝ)) - 1 = 1 / 9) ∧
    ((10 / 9 : ℝ) * M1 < M1 * (1 / (1 - θ))) := by
  have _ := hθ_hi
  refine ⟨?_, ?_, ?_⟩
  · norm_num
  · norm_num
  · have hden : 0 < 1 - θ := by linarith
    have hmain : (10 / 9 : ℝ) < 1 / (1 - θ) := by
      rw [lt_div_iff₀ hden]
      nlinarith
    calc
      (10 / 9 : ℝ) * M1 < (1 / (1 - θ)) * M1 := by
        exact mul_lt_mul_of_pos_right hmain hM1
      _ = M1 * (1 / (1 - θ)) := by ring

/-- **CODE-12:** Universal parametric proof of CIRSOC 103-I §7.3.4 [7.7] vs §6.4 [6.17]:
for every reduction factor `R > 1`, amplification factor `Cd > 0`, and unreduced
elastic displacement `d_el > 0`, dividing an already-reduced displacement `de = d_el / R`
by `R` a second time underestimates ultimate displacement by exact factor `1/R`. -/
theorem cirsoc103_7_3_4_double_R_underestimation
    {R Cd d_el : ℝ} (hR : 1 < R) (hCd : 0 < Cd) (hd : 0 < d_el) :
    let de : ℝ := d_el / R
    let du_correct : ℝ := Cd * de
    let du_printed : ℝ := (Cd / R) * de
    (du_printed < du_correct) ∧
    (du_printed / du_correct = 1 / R) ∧
    (du_correct - du_printed = Cd * d_el * (R - 1) / R ^ 2) := by
  have hR0 : (0 : ℝ) < R := by linarith
  have hRne : R ≠ 0 := ne_of_gt hR0
  have hCde : Cd * (d_el / R) ≠ 0 :=
    mul_ne_zero (ne_of_gt hCd) (div_ne_zero (ne_of_gt hd) hRne)
  dsimp only
  constructor
  · have hlt : Cd / R < Cd := by
      rw [div_lt_iff₀ hR0]
      nlinarith [mul_pos hCd (sub_pos.mpr hR)]
    exact mul_lt_mul_of_pos_right hlt (div_pos hd hR0)
  · constructor
    · field_simp [hRne, hCde]
    · field_simp [hRne]

/-- **CODE-13:** Universal parametric proof of CIRSOC 103-I §8.4.4.1 [8.5]-[8.6]:
for every `β > 0` and `Cd > 0`, the printed ceiling `CEMAX = min(0.5/(β·Cd), 0.25)`
drops strictly below the lower P-Delta trigger `0.10` if and only if `β · Cd > 5`,
rendering the amplification interval `(0.10, CEMAX]` empty. -/
theorem cirsoc103_8_4_4_pdelta_empty_interval
    {β Cd : ℝ} (hβ : 0 < β) (hCd : 0 < Cd) :
    let CE_max : ℝ := min ((1 / 2 : ℝ) / (β * Cd)) (1 / 4 : ℝ)
    (CE_max < 1 / 10 ↔ 5 < β * Cd) ∧
    ((1 : ℝ) / (1 - (1 / 10 : ℝ)) - 1 = 1 / 9) := by
  dsimp only
  constructor
  · rw [min_lt_iff]
    constructor
    · intro h
      rcases h with h | h
      · have hp : 0 < β * Cd := mul_pos hβ hCd
        rw [div_lt_iff₀ hp] at h
        nlinarith
      · norm_num at h
    · intro h
      left
      have hp : 0 < β * Cd := mul_pos hβ hCd
      rw [div_lt_iff₀ hp]
      nlinarith
  · norm_num

/-- **CODE-14:** Universal parametric proof for EVERY steel yield grade `fy > 0`:
at 1st-gen EN 1993-1-1:2005 Table 5.2 limit `c/t = 42 ε` (`ε = √(235/fy)`),
EN 1993-1-5 Eq. (4.2) gives `λp = 105/142` and `ρ = 261848/275625 < 1` (a grade-independent
`-5.0%` plate cliff); at the 2nd-gen EN 1993-1-1:2022 limit `c/t = 38 ε`,
`λp = 95/142` and `(λp - 0.22)/λp² = 226348/225625 > 1`, eliminating the cliff. -/
theorem eurocode3_table52_class3_4_plate_cliff
    {fy : ℝ} (hfy : 0 < fy) :
    let eps : ℝ := Real.sqrt (235 / fy)
    let lp_2005 : ℝ := (42 * eps) / ((568 / 10 : ℝ) * eps)
    let rho_2005 : ℝ := (lp_2005 - 22 / 100) / lp_2005 ^ 2
    let lp_2022 : ℝ := (38 * eps) / ((568 / 10 : ℝ) * eps)
    let rho_2022_raw : ℝ := (lp_2022 - 22 / 100) / lp_2022 ^ 2
    (lp_2005 = 105 / 142) ∧
    (rho_2005 = 261848 / 275625) ∧
    (rho_2005 < 1) ∧
    (lp_2022 = 95 / 142) ∧
    (rho_2022_raw = 226348 / 225625) ∧
    (1 < rho_2022_raw) := by
  intro eps lp_2005 rho_2005 lp_2022 rho_2022_raw
  have hε : 0 < eps := Real.sqrt_pos.mpr (by positivity)
  have h1 : lp_2005 = 105 / 142 := by
    show (42 * eps) / ((568 / 10 : ℝ) * eps) = 105 / 142
    field_simp
    norm_num
  have h2 : lp_2022 = 95 / 142 := by
    show (38 * eps) / ((568 / 10 : ℝ) * eps) = 95 / 142
    field_simp
    norm_num
  have h3 : rho_2005 = 261848 / 275625 := by
    show (lp_2005 - 22 / 100) / lp_2005 ^ 2 = _
    rw [h1]; norm_num
  have h4 : rho_2022_raw = 226348 / 225625 := by
    show (lp_2022 - 22 / 100) / lp_2022 ^ 2 = _
    rw [h2]; norm_num
  refine ⟨h1, h3, ?_, h2, h4, ?_⟩
  · rw [h3]; norm_num
  · rw [h4]; norm_num

/-- **CODE-15:** Universal parametric proof of EN 1993-1-1:2005 Annex B Table B.2
(Class 1/2 open sections): for every `0.4 ≤ CmLT ≤ 1`, axial utilization `nz > 0`,
and any two minor-axis slendernesses `0.4 ≤ lz1 < lz2 ≤ 1`, increasing slenderness
strictly decreases the interaction factor `k_zy(lz2) < k_zy(lz1)`. -/
theorem eurocode3_annex_b2_kzy_decreases_with_slenderness
    {CmLT nz lz1 lz2 : ℝ}
    (hCm_lo : (2 / 5 : ℝ) ≤ CmLT) (hCm_hi : CmLT ≤ 1)
    (hnz : 0 < nz)
    (hlz1 : (2 / 5 : ℝ) ≤ lz1) (hlt : lz1 < lz2) (hlz2 : lz2 ≤ 1) :
    let kzy (lz : ℝ) : ℝ :=
      max (1 - (1 / 10 : ℝ) * lz * nz / (CmLT - 1 / 4))
          (1 - (1 / 10 : ℝ) * nz / (CmLT - 1 / 4))
    kzy lz2 < kzy lz1 := by
  have _ := hCm_hi
  have _ := hlz1
  intro kzy
  have hd : 0 < CmLT - 1 / 4 := by linarith
  have key : ∀ lz : ℝ, lz ≤ 1 → kzy lz = 1 - (1 / 10 : ℝ) * lz * nz / (CmLT - 1 / 4) := by
    intro lz hl
    show max _ _ = _
    apply max_eq_left
    have : (1 / 10 : ℝ) * lz * nz / (CmLT - 1 / 4) ≤ (1 / 10 : ℝ) * nz / (CmLT - 1 / 4) := by
      apply div_le_div_of_nonneg_right _ hd.le
      nlinarith
    linarith
  rw [key lz2 hlz2, key lz1 (by linarith)]
  have : (1 / 10 : ℝ) * lz1 * nz / (CmLT - 1 / 4) < (1 / 10 : ℝ) * lz2 * nz / (CmLT - 1 / 4) := by
    apply div_lt_div_of_pos_right _ hd
    nlinarith
  linarith

/-- **CODE-16:** Universal parametric proof of CIRSOC 301 §F.7.16 printed denominator
bug (`λrw - λw` instead of `λrw - λpw`): for every box section with `0 < Mr < Mp`
and non-compact web `0 < lpw < lamw < lrw`:
(1) `Mn_printed < Mn_fixed` strictly everywhere on `(lpw, lrw)`,
(2) `Mr < Mn_fixed < Mp`, and
(3) the threshold `lam_zero = (Mp lrw + (Mp - Mr) lpw) / (2 Mp - Mr)` lies strictly
inside `(lpw, lrw)` and every `lamw > lam_zero` yields a strictly negative `Mn_printed < 0`. -/
theorem cirsoc301_f7_16_printed_denominator_inversion
    {Mp Mr lpw lrw lamw : ℝ}
    (hMr : 0 < Mr) (hMp : Mr < Mp)
    (hlpw : 0 < lpw) (hlo : lpw < lamw) (hhi : lamw < lrw) :
    let Mn_printed : ℝ := Mp - (Mp - Mr) * ((lamw - lpw) / (lrw - lamw))
    let Mn_fixed : ℝ := Mp - (Mp - Mr) * ((lamw - lpw) / (lrw - lpw))
    let lam_zero : ℝ := (Mp * lrw + (Mp - Mr) * lpw) / (2 * Mp - Mr)
    (Mn_printed < Mn_fixed) ∧
    (Mr < Mn_fixed ∧ Mn_fixed < Mp) ∧
    (lpw < lam_zero ∧ lam_zero < lrw) ∧
    (lam_zero < lamw → Mn_printed < 0) := by
  have _ := hlpw
  intro Mn_printed Mn_fixed lam_zero
  have ha : 0 < Mp - Mr := by linarith
  have hd1 : 0 < lamw - lpw := by linarith
  have hd2 : 0 < lrw - lamw := by linarith
  have hD : 0 < lrw - lpw := by linarith
  have hMp0 : 0 < Mp := by linarith
  have hden : 0 < 2 * Mp - Mr := by linarith
  have hq1 : (lamw - lpw) / (lrw - lpw) < (lamw - lpw) / (lrw - lamw) :=
    div_lt_div_of_pos_left hd1 hd2 (by linarith)
  have hq2 : (lamw - lpw) / (lrw - lpw) < 1 := by
    rw [div_lt_one hD]; linarith
  have hq3 : 0 < (lamw - lpw) / (lrw - lpw) := div_pos hd1 hD
  refine ⟨?_, ⟨?_, ?_⟩, ⟨?_, ?_⟩, ?_⟩
  · show Mp - (Mp - Mr) * ((lamw - lpw) / (lrw - lamw)) < Mp - (Mp - Mr) * ((lamw - lpw) / (lrw - lpw))
    nlinarith [mul_lt_mul_of_pos_left hq1 ha]
  · show Mr < Mp - (Mp - Mr) * ((lamw - lpw) / (lrw - lpw))
    nlinarith [mul_lt_mul_of_pos_left hq2 ha]
  · show Mp - (Mp - Mr) * ((lamw - lpw) / (lrw - lpw)) < Mp
    nlinarith [mul_pos ha hq3]
  · show lpw < (Mp * lrw + (Mp - Mr) * lpw) / (2 * Mp - Mr)
    rw [lt_div_iff₀ hden]; nlinarith [mul_pos hMp0 hD]
  · show (Mp * lrw + (Mp - Mr) * lpw) / (2 * Mp - Mr) < lrw
    rw [div_lt_iff₀ hden]; nlinarith [mul_pos ha (show 0 < lrw - lpw from hD)]
  · intro h
    have h' : (Mp * lrw + (Mp - Mr) * lpw) / (2 * Mp - Mr) < lamw := h
    rw [div_lt_iff₀ hden] at h'
    show Mp - (Mp - Mr) * ((lamw - lpw) / (lrw - lamw)) < 0
    have : Mp < (Mp - Mr) * ((lamw - lpw) / (lrw - lamw)) := by
      rw [← mul_div_assoc, lt_div_iff₀ hd2]; nlinarith
    linarith

/-- **CODE-17:** Universal parametric proof of ACI 318-19 & CIRSOC 201-2025 Table 22.5.5.1:
for every positive section/material tuple `(s_fc, bw, d, lam, r)` (`s_fc = √f'c`,
`r = ρ_w^(1/3)`), size-effect factor `0 < lam_s ≤ 1`, and stirrup shear `Vs ≥ 0`:
(1) crossing from row (a)/(b) to row (c) strictly drops both `Vc` and `Vn = Vc + Vs`
whenever `lam_s < 1` or `0.66 r < 0.17`;
(2) when `0.66 r ≤ 0.17`, `Vc_c / Vc_ab ≤ lam_s`; and
(3) in the deep-beam regime `lam_s² ≤ 2/7` (`d ≥ 1500 mm`), `Vc_c / Vc_ab < 535/1000`
(> 46.5% concrete shear loss). -/
theorem aci318_19_universal_shear_cliff_no_floor
    {s_fc bw d lam r lam_s Vs : ℝ}
    (hsfc : 0 < s_fc) (hbw : 0 < bw) (hd : 0 < d) (hlam : 0 < lam)
    (hr : 0 < r) (hlams_pos : 0 < lam_s) (hlams_le : lam_s ≤ 1) (hVs : 0 ≤ Vs) :
    let Vc_ab : ℝ := max (17 / 100 : ℝ) ((66 / 100 : ℝ) * r) * lam * s_fc * bw * d
    let Vc_c : ℝ := (66 / 100 : ℝ) * lam_s * lam * r * s_fc * bw * d
    ((lam_s < 1 ∨ (66 / 100 : ℝ) * r < 17 / 100) →
      Vc_c < Vc_ab ∧ Vc_c + Vs < Vc_ab + Vs) ∧
    ((66 / 100 : ℝ) * r ≤ 17 / 100 → Vc_c / Vc_ab ≤ lam_s) ∧
    ((66 / 100 : ℝ) * r ≤ 17 / 100 → lam_s ^ 2 ≤ 2 / 7 →
      Vc_c / Vc_ab < 535 / 1000) := by
  have _hVs := hVs
  intro Vc_ab Vc_c
  have hK : 0 < lam * s_fc * bw * d := by positivity
  have hM1 : (17 / 100 : ℝ) ≤ max (17 / 100 : ℝ) ((66 / 100 : ℝ) * r) := le_max_left _ _
  have hM2 : (66 / 100 : ℝ) * r ≤ max (17 / 100 : ℝ) ((66 / 100 : ℝ) * r) := le_max_right _ _
  have hVab : Vc_ab = max (17 / 100 : ℝ) ((66 / 100 : ℝ) * r) * (lam * s_fc * bw * d) := by
    simp only [Vc_ab]; ring
  have hVc : Vc_c = ((66 / 100 : ℝ) * r * lam_s) * (lam * s_fc * bw * d) := by
    simp only [Vc_c]; ring
  have hpos : 0 < Vc_ab := by
    rw [hVab]; exact mul_pos (by linarith) hK
  have hlt : (66 / 100 : ℝ) * r * lam_s ≤ (66 / 100 : ℝ) * r := by
    have : 0 < (66 / 100 : ℝ) * r := by positivity
    nlinarith
  have hratio : (66 / 100 : ℝ) * r ≤ 17 / 100 → Vc_c / Vc_ab ≤ lam_s := by
    intro h
    have hmax : max (17 / 100 : ℝ) ((66 / 100 : ℝ) * r) = 17 / 100 := max_eq_left h
    rw [div_le_iff₀ hpos, hVab, hVc, hmax]
    have : 0 < (66 / 100 : ℝ) * r := by positivity
    nlinarith [mul_pos hK hlams_pos]
  refine ⟨?_, hratio, ?_⟩
  · intro h
    have hs : Vc_c < Vc_ab := by
      rw [hVab, hVc]
      apply mul_lt_mul_of_pos_right _ hK
      rcases h with h | h
      · have : 0 < (66 / 100 : ℝ) * r := by positivity
        nlinarith
      · linarith
    exact ⟨hs, by linarith⟩
  · intro h h2
    have h3 : lam_s < 535 / 1000 := by nlinarith
    have := hratio h
    linarith

end CodeContradictions
