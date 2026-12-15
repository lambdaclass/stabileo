import Mathlib

/-!
# Dimensional types for code formulas

Under Curry–Howard a well-typed term is a proof of its type. If every quantity carries its dimension in its type,
writing a code formula at all is a proof that it is dimensionally consistent, and every constant whose type is not
dimensionless is exposed as unit-bearing: its number changes between unit systems and a conversion must be shown.

Empirical concrete formulas use √f'c, so dimensions are tracked with doubled exponents (√MPa stays integral).
The example is ACI 318-19 §11.6.1 and its copy in CIRSOC 201-2025 (erratum E-01).
-/

namespace Units

/-- Exponents of length, mass and time, doubled. -/
structure Dim where
  l : Int
  m : Int
  t : Int
  deriving DecidableEq, Repr

def Dim.mul (a b : Dim) : Dim := ⟨a.l + b.l, a.m + b.m, a.t + b.t⟩

def none : Dim := ⟨0, 0, 0⟩
def force : Dim := ⟨2, 2, -4⟩
def area : Dim := ⟨4, 0, 0⟩
def sqrtStress : Dim := ⟨-1, 1, -2⟩

/-- A number in a unit system, typed by its dimension. -/
structure Q (d : Dim) where
  val : Rat

def mul {a b : Dim} (x : Q a) (y : Q b) : Q (a.mul b) := ⟨x.val * y.val⟩

/-- The threshold of §11.6.1 has to be a force; with √f'c and Acv, the coefficient k·αc must carry √stress, so the
type checker itself says αc is unit-bearing and k is not. -/
theorem threshold_coefficient_dim : (sqrtStress.mul (sqrtStress.mul area)) = force := by decide

/-- The coefficient of √f'c converts between psi and MPa by c = √145.038·4.448/645.16 ≈ 0.0830; bounds that a
kernel can compute: 0.08303 < c < 0.08304. -/
def convLo : Rat := 8303 / 100000
def convHi : Rat := 8304 / 100000

/-- `converts us si` holds when the SI coefficient is the US one times c, within 1 % for the code's rounding. -/
def converts (us si : Rat) : Prop := us * convLo * 99 / 100 ≤ si ∧ si ≤ us * convHi * 101 / 100

/-- ACI 318-19 US: 0.5·φ·αc with αc = 3 (√psi). ACI's SI αc = 0.25 is the conversion of 3, within rounding. -/
theorem aci_alpha_converts : converts 3 (25 / 100) := by
  unfold converts convLo convHi; norm_num

/-- The whole unit-bearing coefficient k·αc: US 0.5·3 = 1.5; its SI value must be about 0.1245. -/
theorem aci_threshold_si : converts (1 / 2 * 3) (1 / 2 * (25 / 100)) := by
  unfold converts convLo convHi; norm_num

/-- CIRSOC 201-2025 prints 0.04·αc = 0.01 in SI: not the conversion of 1.5, and twelve times too small. -/
theorem cirsoc_threshold_does_not_convert : ¬ converts (1 / 2 * 3) (4 / 100 * (25 / 100)) := by
  unfold converts convLo convHi; norm_num

/-- The 0.04 is what converting the dimensionless 0.5 a second time gives: 0.5/12. -/
theorem cirsoc_double_conversion : (4 : Rat) / 100 < 1 / 2 / 12 ∧ 1 / 2 / 12 < (5 : Rat) / 100 := by norm_num

end Units
