import Mathlib

/-!
# Engineering axioms against code formulas

`axioms.py` asks Z3 for violations and writes the witnesses to `certificates/axioms.json`. This file re-checks
every witness with exact rational arithmetic and proves the general statements: which formulas respect the axiom
for every input, and that each proposed repair is never less safe than the rule it replaces.
-/

namespace Axioms

/-! ## AX1. Partition allowance: asking for more live load gives less total load -/

/-- ASCE 7-22 §4.3.2: 15 psf (0.72 kN/m²) of partitions unless L0 is 80 psf (3.83 kN/m²) or more. -/
def asceTotal (L : ℚ) : ℚ := L + if L ≥ 383 / 100 then 0 else 72 / 100
/-- CIRSOC 101-2025 §4.3.2: 0.75 kN/m² unless L0 exceeds 3.85 kN/m². -/
def cirsocTotal (L : ℚ) : ℚ := L + if L > 385 / 100 then 0 else 75 / 100
/-- Proposed: partitions = min(0.75, max(0, 4.60 − L0)). -/
def taperTotal (L : ℚ) : ℚ := L + if 46 / 10 ≤ L then 0 else if L ≤ 385 / 100 then 75 / 100 else 46 / 10 - L

theorem asce_not_monotone : asceTotal 4 < asceTotal (19 / 5) := by norm_num [asceTotal]
theorem cirsoc_not_monotone : cirsocTotal 4 < cirsocTotal (19 / 5) := by norm_num [cirsocTotal]

/-- The largest drop: 4.60 kN/m² at L0 = 3.85 against 3.85+ just above, 16 % less. -/
theorem cirsoc_drop_size : cirsocTotal (385 / 100) - cirsocTotal (386 / 100) = 74 / 100 := by
  norm_num [cirsocTotal]

theorem taper_monotone : Monotone taperTotal := by
  intro a b hab
  unfold taperTotal
  split_ifs <;> linarith

theorem taper_never_below_cirsoc (L : ℚ) : cirsocTotal L ≤ taperTotal L := by
  unfold cirsocTotal taperTotal
  split_ifs <;> linarith

/-! ## AX2. Snow at the low-slope limit -/

def asceSnow (pg ce slope : ℚ) : ℚ :=
  if slope < 15 then max (7 / 10 * ce * pg) (min pg (144 / 100)) else 7 / 10 * ce * pg

def cirsocSnow (pg ce slope : ℚ) : ℚ :=
  if slope < 15 then max (7 / 10 * ce * pg) (min pg 1) else 7 / 10 * ce * pg

/-- Minimum kept to 15°, then reduced linearly to nothing at 20°. -/
def taperSnow (pg ce slope : ℚ) : ℚ :=
  max (7 / 10 * ce * pg)
    (if slope < 15 then min pg (144 / 100) else if 20 ≤ slope then 0 else min pg (144 / 100) * (20 - slope) / 5)

/-- 14.9° against 15°: 30 % less snow, with pg = 1 kN/m², Ce = Ct = Cs = 1. -/
theorem asce_snow_cliff : asceSnow 1 1 15 < 8 / 10 * asceSnow 1 1 (149 / 10) := by
  norm_num [asceSnow]
theorem cirsoc_snow_cliff : cirsocSnow 1 1 15 < 8 / 10 * cirsocSnow 1 1 (149 / 10) := by
  norm_num [cirsocSnow]

theorem taper_snow_never_below (pg ce slope : ℚ) : asceSnow pg ce slope ≤ taperSnow pg ce slope := by
  unfold asceSnow taperSnow
  split_ifs <;> simp

/-! ## AX3. Lateral-torsional buckling of plate girders at Lr -/

/-- CIRSOC 301-2018: F.5.3 gives Cb·Fr at Lr, F.5.4 gives Cb·(Fyf − Fr). They agree only when Fyf = 2·Fr. -/
theorem cirsoc_F53_jumps (Fyf Fr Cb : ℝ) (hCb : Cb ≠ 0) (h : Fyf ≠ 2 * Fr) : Cb * Fr ≠ Cb * (Fyf - Fr) := by
  intro heq
  exact h (by linarith [mul_left_cancel₀ hCb heq])

/-- F-36 welded (Fyf 355, Fr 114): 114 against 241 MPa. -/
theorem cirsoc_F53_F36 : (114 : ℝ) ≠ 355 - 114 := by norm_num

/-- AISC 360-16 F5-3 and F5-4 meet at Lr = π·rt·√(E/(0.7·Fy)) for every steel and section. -/
theorem aisc_F5_continuous (E Fy rt : ℝ) (hE : 0 < E) (hFy : 0 < Fy) (hrt : 0 < rt) :
    Real.pi ^ 2 * E / ((Real.pi * rt * Real.sqrt (E / (0.7 * Fy))) / rt) ^ 2 = Fy - 0.3 * Fy := by
  have hs : Real.sqrt (E / (0.7 * Fy)) ^ 2 = E / (0.7 * Fy) := Real.sq_sqrt (by positivity)
  have hpi : Real.pi ≠ 0 := Real.pi_ne_zero
  rw [mul_div_assoc, show Real.pi * rt * Real.sqrt (E / (0.7 * Fy)) / rt = Real.pi * Real.sqrt (E / (0.7 * Fy)) by
    field_simp]
  rw [mul_pow, hs]
  field_simp
  ring

/-! ## AX4. Flange local buckling of rolled I-shapes at λrf -/

/-- AISC 360-16: at λrf = √(E/Fy), F3-1 gives 0.7·Fy·Sx and F3-2 gives 0.9·kc·Fy·Sx, lower for every kc ≤ 0.76. -/
theorem aisc_F3_rolled_drops (kc : ℝ) (hk : kc ≤ 0.76) : 0.9 * kc < 0.7 := by linarith

/-- With kc = 0.4 (h/tw = 100) the drop is 49 %. -/
theorem aisc_F3_rolled_example : (0.9 : ℝ) * 0.4 / 0.7 < 0.52 := by norm_num

/-- CIRSOC 301 (LRFD 1999 form): λrf = 0.83·√(E/FL) and 0.69·E·Sx/λ² meet within 0.2 %. -/
theorem cirsoc_F3_rolled_continuous : |(0.69 : ℝ) / 0.83 ^ 2 - 1| < 0.002 := by
  rw [abs_lt]; constructor <;> norm_num

/-! ## AX5. φ·Mn and the strain-dependent φ (ACI 318-19 Table 21.2.2, CIRSOC 201-2025) -/

def beta1 (fc : ℚ) : ℚ := if fc ≤ 28 then 85 / 100 else max (65 / 100) (85 / 100 - 5 / 100 * (fc - 28) / 7)
/-- Neutral axis depth over d, for b = d = 1. -/
def cd (rho fy fc : ℚ) : ℚ := rho * fy / (85 / 100 * fc * beta1 fc)
def epsT (rho fy fc : ℚ) : ℚ := 3 / 1000 * (1 - cd rho fy fc) / cd rho fy fc
def phi (et ety : ℚ) : ℚ :=
  if ety + 3 / 1000 ≤ et then 9 / 10 else if et ≤ ety then 65 / 100 else 65 / 100 + 25 / 100 * (et - ety) / (3 / 1000)
def phiMn (rho fy ety fc : ℚ) : ℚ :=
  phi (epsT rho fy fc) ety * rho * fy * (1 - beta1 fc * cd rho fy fc / 2)

/-- ACI 318-19 (9.3.3.1, 8.3.3.1; CIRSOC 201-2025 the same) requires beams and slabs to be tension-controlled, so
φ = 0.9 and φMn = 0.9·(ρ·fy − (ρ·fy)²/(1.7·f'c)) for b = d = 1. It grows with the grade whenever a = ρ·fy/(0.85·f'c)
stays below d, which tension control guarantees: the 2019 edition closed the anomaly for beams. -/
theorem aci19_tension_controlled_monotone (ρ fc f₁ f₂ : ℝ) (hρ : 0 < ρ) (hfc : 0 < fc)
    (h12 : f₁ ≤ f₂) (ha : ρ * f₂ / (0.85 * fc) ≤ 1) :
    0.9 * (ρ * f₁ - (ρ * f₁) ^ 2 / (1.7 * fc)) ≤ 0.9 * (ρ * f₂ - (ρ * f₂) ^ 2 / (1.7 * fc)) := by
  have ha' : ρ * f₂ ≤ 0.85 * fc := by
    have := (div_le_iff₀ (by positivity : (0 : ℝ) < 0.85 * fc)).mp ha; linarith
  have hmul : ρ * f₁ ≤ ρ * f₂ := mul_le_mul_of_nonneg_left h12 hρ.le
  have hfac : (ρ * f₁ + ρ * f₂) / (1.7 * fc) ≤ 1 := by
    rw [div_le_one (by positivity)]; nlinarith
  have hdiff : (ρ * f₂) ^ 2 / (1.7 * fc) - (ρ * f₁) ^ 2 / (1.7 * fc) =
      (ρ * f₂ - ρ * f₁) * ((ρ * f₁ + ρ * f₂) / (1.7 * fc)) := by
    field_simp; ring
  have hnn : 0 ≤ ρ * f₂ - ρ * f₁ := sub_nonneg.mpr hmul
  have := mul_le_of_le_one_right hnn hfac
  nlinarith

/-- ACI 318-14 (tension-controlled at a fixed 0.005): 500 to 550 MPa, same area (ρ = 1.4 %, f'c = 25 MPa), φMn
falls by more than 2 %. The anomaly is as old as the strain-dependent φ (ACI 318-02). -/
def phi14 (et ety : ℚ) : ℚ :=
  if 5 / 1000 ≤ et then 9 / 10 else if et ≤ ety then 65 / 100 else 65 / 100 + 25 / 100 * (et - ety) / (5 / 1000 - ety)
def phiMn14 (rho fy ety fc : ℚ) : ℚ :=
  phi14 (epsT rho fy fc) ety * rho * fy * (1 - beta1 fc * cd rho fy fc / 2)

theorem aci14_stronger_grade_weaker :
    epsT (14 / 1000) 550 25 ≥ 4 / 1000 ∧
    phiMn14 (14 / 1000) 550 (275 / 100000) 25 < 98 / 100 * phiMn14 (14 / 1000) 500 (25 / 10000) 25 := by
  refine ⟨?_, ?_⟩ <;> norm_num [phiMn14, phi14, epsT, cd, beta1]

/-- EN 1992-1-1: with x/d ≤ 0.45, MRd = ρ·fyd·(1 − 0.4·x/d) grows with the steel grade, for every input. -/
theorem en_stronger_grade_stronger (ρ fcd f₁ f₂ : ℝ) (hρ : 0 < ρ) (hfcd : 0 < fcd) (h₁ : 0 < f₁) (h12 : f₁ ≤ f₂)
    (hx : ρ * f₂ / (0.8 * fcd) ≤ 0.45) :
    ρ * f₁ * (1 - 0.4 * (ρ * f₁ / (0.8 * fcd))) ≤ ρ * f₂ * (1 - 0.4 * (ρ * f₂ / (0.8 * fcd))) := by
  have hx' : ρ * f₂ ≤ 0.36 * fcd := by
    have := (div_le_iff₀ (by positivity : (0 : ℝ) < 0.8 * fcd)).mp hx
    linarith
  have key : ρ * f₁ * (1 - 0.4 * (ρ * f₁ / (0.8 * fcd))) = ρ * f₁ - ρ ^ 2 * f₁ ^ 2 / (2 * fcd) := by
    field_simp; ring
  have key2 : ρ * f₂ * (1 - 0.4 * (ρ * f₂ / (0.8 * fcd))) = ρ * f₂ - ρ ^ 2 * f₂ ^ 2 / (2 * fcd) := by
    field_simp; ring
  rw [key, key2]
  have hmul : ρ * f₁ ≤ ρ * f₂ := mul_le_mul_of_nonneg_left h12 hρ.le
  have hfac : ρ * (f₁ + f₂) / (2 * fcd) ≤ 1 := by
    rw [div_le_one (by positivity)]; nlinarith
  have hdiff : ρ ^ 2 * f₂ ^ 2 / (2 * fcd) - ρ ^ 2 * f₁ ^ 2 / (2 * fcd) =
      ρ * (f₂ - f₁) * (ρ * (f₁ + f₂) / (2 * fcd)) := by
    field_simp; ring
  have hnn : 0 ≤ ρ * (f₂ - f₁) := mul_nonneg hρ.le (sub_nonneg.mpr h12)
  have := mul_le_of_le_one_right hnn hfac
  nlinarith

/-- Repair for AX5: a bar may be credited at any lower grade. Over grades indexed 0, 1, 2… in increasing
strength, the credited strength is the running maximum, which is monotone and never below the code's value. -/
def creditLower (f : ℕ → ℚ) : ℕ → ℚ
  | 0 => f 0
  | n + 1 => max (creditLower f n) (f (n + 1))

theorem creditLower_monotone (f : ℕ → ℚ) : Monotone (creditLower f) :=
  monotone_nat_of_le_succ fun _ => le_max_left _ _

theorem creditLower_never_below (f : ℕ → ℚ) (n : ℕ) : f n ≤ creditLower f n := by
  cases n <;> simp [creditLower]

/-- On the ACI 318-14 witness the repair keeps the 500 MPa value for the 550 MPa bars. -/
theorem creditLower_aci14 :
    creditLower (fun n => if n = 0 then phiMn14 (14 / 1000) 500 (25 / 10000) 25
      else phiMn14 (14 / 1000) 550 (275 / 100000) 25) 1 = phiMn14 (14 / 1000) 500 (25 / 10000) 25 := by
  simp only [creditLower, if_true, one_ne_zero, if_false, zero_add]
  have h := aci14_stronger_grade_weaker.2
  have hpos : 0 < phiMn14 (14 / 1000) 500 (25 / 10000) 25 := by
    norm_num [phiMn14, phi14, epsT, cd, beta1]
  exact max_eq_left (by linarith)

/-! ## AX6. ACI 318-19 Table 22.5.5.1: the size factor applies only below Av,min -/

/-- At d = 1750 mm, λs = √(2/(1 + 0.004·d)) = 1/2: one stirrup less than Av,min halves Vc. -/
theorem aci_shear_cliff : Real.sqrt (2 / (1 + 0.004 * 1750)) = 1 / 2 := by
  rw [show (2 : ℝ) / (1 + 0.004 * 1750) = (1 / 2) ^ 2 by norm_num]
  exact Real.sqrt_sq (by norm_num)

/-! ## AX7. Rounding direction of SI constants -/

/-- √f'c in psi = √145.038·√f'c in MPa; force and area convert by 4.448 N/lb and 645.16 mm²/in², so a
coefficient c of √f'c in US units becomes c·k in SI, k = 4.448·√145.038/645.16 ≈ 0.08303. -/
noncomputable def k : ℝ := (4448 / 1000) * Real.sqrt (145038 / 1000) / (64516 / 100)

theorem k_bounds : 0.083030 < k ∧ k < 0.083031 := by
  have h1 : (120431 / 10000 : ℝ) < Real.sqrt (145038 / 1000) := by
    rw [Real.lt_sqrt (by norm_num)]; norm_num
  have h2 : Real.sqrt (145038 / 1000) < 120432 / 10000 := by
    rw [Real.sqrt_lt' (by norm_num)]; norm_num
  unfold k; constructor <;> linarith

/-- ACI 318-19 SI: 0.17 for 2√f'c rounds up, against the member (+2.4 %). -/
theorem aci_017_unsafe : 2 * k < 0.17 := by linarith [k_bounds.2]
/-- 0.66 for 8√f'c rounds down, in favour of the member. -/
theorem aci_066_safe : 0.66 < 8 * k := by linarith [k_bounds.1]
/-- 0.33 for 4√f'c (punching) rounds down too. -/
theorem aci_033_safe : 0.33 < 4 * k := by linarith [k_bounds.1]
/-- CIRSOC 201-2005's 1/6 is closer, still above the exact 0.16606. -/
theorem cirsoc_sixth_closer : 2 * k < 1 / 6 ∧ (1 : ℝ) / 6 < 0.17 := by
  constructor
  · linarith [k_bounds.2]
  · norm_num

/-- E-01: CIRSOC 201-2025 §11.6.1 prints 0.04·φ·αc (αc = 0.25 in SI). ACI 318-19 (US) has 0.5·φ·αc with
αc = 3 √psi, and 3·k ≈ 0.249 is already the SI αc, so the 0.5 should stay. 0.5/12 ≈ 0.04: converted twice. -/
theorem e01_sicoefficient : |3 * k - 0.25| < 0.001 ∧ (0.5 : ℝ) / 0.04 = 12.5 := by
  constructor
  · rw [abs_lt]; constructor <;> linarith [k_bounds.1, k_bounds.2]
  · norm_num

/-- Minimum wind load on walls: CIRSOC 102's 0.75 kN/m² is below ASCE's 16 psf (0.766 kN/m²). -/
theorem cirsoc_wall_minimum_low : (0.75 : ℝ) < 16 * 0.04788 := by norm_num

/-! ## AX8. Wind factor against wind basis -/

/-- Guatemala: NSE 2-2024 factors its 50-year, UBC 1997 wind by 1.3 (CR6, CR7); NSE 7.1-2024 §4.1.3 also permits
ASCE 7-22's combinations, whose 1.0·W assumes strength-level maps. With NSE 2's pressures the option drops the wind
by more than 23 %, and to 0.74 of the ASCE 7-05 service format (1.6 with Kd = 0.85). -/
theorem nse_wind_option_drop : (1 : ℚ) < 77 / 100 * (13 / 10) ∧ (1 : ℚ) / (16 / 10 * 85 / 100) < 74 / 100 := by
  constructor <;> norm_num

/-! ## AX9. Factors and allowances that step down as the demand grows (from the corpus sweep) -/

/-- Any allowance that vanishes above a cut-off makes the total non-monotone: just above the cut-off c the total is
lower than at c. One theorem covers ASCE 7-22 (0.72 to 3.83), CIRSOC 101-2025 (0.75 to 3.85), NCh 1537 (0.7 to 4.0),
KDS 41 12 00 (1.0 to 4.0), REP-2021 (0.75 to 4.0) and the German annex (to 5.0). -/
theorem cutoff_not_monotone (p c ε : ℚ) (hp : 0 < p) (hε : 0 < ε) (hεp : ε < p) :
    (c + ε) + (if c + ε ≤ c then p else 0) < c + (if c ≤ c then p else 0) := by
  have h1 : ¬ (c + ε ≤ c) := by linarith
  simp only [h1, if_false, le_refl, if_true]; linarith

/-- SP 20.13330: live load factor 1.3 below 2.0 kPa and 1.2 from 2.0: 1.99 kPa is designed for more than 2.10. -/
theorem sp20_factor_step : (2.10 : ℚ) * 1.2 < 1.99 * 1.3 := by norm_num
/-- TCVN 2737:2023 applies 1.3 to every uniform floor load: the step is gone. -/
theorem tcvn_monotone (a b : ℚ) (h : a ≤ b) : a * 1.3 ≤ b * 1.3 := by linarith
/-- GB 55001: γQ 1.5, but 1.4 for industrial floors above 4 kN/m²: 4.0 gives 6.0, 4.25 gives 5.95. -/
theorem gb_factor_step : (4.25 : ℚ) * 1.4 < 4 * 1.5 := by norm_num
/-- TBDY 2018 4.7.4: the torsional amplification (ηbi/1.2)² is defined only up to ηbi = 2.0, where it reaches
2.78; beyond it the 5 % eccentricity is not amplified, so the more irregular building gets less torsion. -/
theorem tbdy_torsion_step : (5 : ℚ) / 100 * 1 < 5 / 100 * (2 / (12 / 10)) ^ 2 := by norm_num

end Axioms
