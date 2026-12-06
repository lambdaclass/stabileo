/-!
# Numeric claims the kernel can check by computation

Each value is scaled to whole numbers (factors × 10⁵, drifts × 10⁴), so `decide` settles the claim by computing.
The claims with roots and real powers live in `claims.py`, where Z3 and interval arithmetic check them.
-/

namespace Numbers

/-- 6.10a and 6.10b with ξ in thousandths; factors × 10⁵, loads D and L in units. -/
def en (xi d l : Nat) : Nat := max (135000 * d + 105000 * l) (xi * 135 * d + 150000 * l)
def asce (d l : Nat) : Nat := max (120000 * d + 160000 * l) (140000 * d)

/-- C6, each sum rounded to 0.01 (± 500 in these units): 2.80, 5.20; EN 2.65, 5.10; UK 2.75, 5.25. -/
theorem c6_sums :
    asce 1 1 = 280000 ∧ asce 3 1 = 520000 ∧
    264500 ≤ en 850 1 1 ∧ en 850 1 1 < 265500 ∧ en 850 3 1 = 510000 ∧
    274500 ≤ en 925 1 1 ∧ en 925 1 1 < 275500 ∧ 524500 ≤ en 925 3 1 ∧ en 925 3 1 < 525500 := by decide

/-- Heavy permanent load: 6.10 alone (1.35 D + 1.5 L) asks more than 1.2 D + 1.6 L whenever D ≥ L. -/
theorem eq610_above_asce (d l : Nat) (h : l ≤ d) : 120 * d + 160 * l ≤ 135 * d + 150 * l := by omega

/-- C8 at 0.2 s: TBDY's Sae/Ra = 1/(3 + 5·0.5) = 2/11 against ASCE's 1/8, so +45 % (16/11 = 1.4545…). -/
theorem c8_short_period : 145 * 11 ≤ 16 * 100 ∧ 16 * 100 < 146 * 11 := by decide

/-- Elastic drift allowed under reduced forces, × 10⁴ (NSR-10 four ways, E.030, NCh 433). -/
def drifts : List Nat := [13, 18, 14, 20, 12, 20]

/-- The old sentence: "three to four times stricter than ASCE 7 (0.0036)". False: NCh 433 is 1.8 times. -/
theorem old_claim_false : ¬ (drifts.all (fun k => 3 * k ≤ 36 && 36 ≤ 4 * k) = true) := by decide

/-- The new one: ASCE/k between 1.8 and 3.0 for every code, and IS 1893 (0.004) between 2.0 and 3.34. -/
theorem new_claim : drifts.all (fun k => 18 * k ≤ 360 && 36 ≤ 3 * k && 2 * k ≤ 40 && 300 * k ≥ 3600) = true := by
  decide

/-- Beam minimum steel at f'c 30: 0.25·√30 < 1.4 because 0.0625·30 = 1.875 < 1.96, so 1.4/fy governs. -/
theorem aci_min_steel_governs : 625 * 30 < 19600 := by decide

/-- TBDY Ct 0.1 against EN 1998's 0.075 on the same H^0.75: exactly 4/3, at every height. -/
theorem tbdy_en_period (h : Nat) : 1000 * (75 * h) * 4 = 1000 * (100 * h) * 3 := by omega

end Numbers
