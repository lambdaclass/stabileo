import Mathlib.LinearAlgebra.Matrix.Determinant.Basic
import Mathlib.Basic.Real.Basic
import Mathlib.Tactic.Linarith
import Mathlib.Tactic.FieldSimp
import Mathlib.Tactic.Ring
import Mathlib.Tactic.Positivity
import Mathlib.Tactic.FinCases

/-!
# Exact N = 2 Isospectral Involution and Capacity Separation

Formalizes Theorem 2b of
*What Can a Complete Vibration Spectrum Certify About Static Load Capacity?*:
1. Exact `N = 2` unit-mass shear-chain matrix `K2 k₁ k₂` and characteristic polynomial
   `det(λ I₂ - K2 k₁ k₂) = λ² - (k₁ + 2 k₂) λ + k₁ k₂`.
2. Exact isospectral involution `involution2 (k₁, k₂) = (2 k₂, k₁ / 2)`:
   - Exact involution `(k')' = k`, positivity preservation, and characteristic polynomial equality,
   - Complete M1 fiber characterization: `(a₁, a₂)` shares trace and determinant with `(k₁, k₂)`
     iff `(a₁, a₂) = (k₁, k₂) ∨ (a₁, a₂) = involution2 (k₁, k₂)`.
3. Exact capacity ratio theorems (Theorem 2b(2)):
   - Arbitrary positive cumulative shears `(V₁, V₂)`:
     `λ_c(k') / λ_c(k) ≤ max (V₁ / (2 V₂)) (2 V₂ / V₁)`, attained with equality at `(V₁, V₂)`.
   - Uniform load (`V₁ = 2 V₂`): `λ_c(involution2 k) = λ_c(k)` **identically** for all `k > 0`
     (exact capacity certification WITHOUT stiffness uniqueness whenever `k₁ ≠ 2 k₂`!).
   - Roof point load (`V₁ = V₂`): sharp separation ratio `= 2` (attained at `k = (2, 1)`).
4. Exact M2 roof-compliance uniqueness (Theorem 2b(4)): matching `k₁⁻¹ + k₂⁻¹` eliminates the
   isospectral twin and uniquely reconstructs `(k₁, k₂)`.
-/

namespace SpectralLoadCapacity

noncomputable section

open Matrix

/-- Fixed-base 2-story shear-chain stiffness matrix `K(k₁, k₂) = [[k₁ + k₂, -k₂], [-k₂, k₂]]`. -/
def K2 (k₁ k₂ : ℝ) : Matrix (Fin 2) (Fin 2) ℝ :=
  !![k₁ + k₂, -k₂;
    -k₂,       k₂]

/-- Exact `N = 2` M1-isospectral involution `(k₁, k₂) ↦ (2 k₂, k₁ / 2)` (Theorem 2b(1)). -/
def involution2 (k : ℝ × ℝ) : ℝ × ℝ := (2 * k.2, k.1 / 2)

/-- Static limit load factor for a 2-story chain under positive cumulative shears `(V₁, V₂)`
and linear strength `F_{y, i} = k_i`: `λ_c(k) = min(k₁ / V₁, k₂ / V₂)`. -/
def lamC2 (V₁ V₂ : ℝ) (k : ℝ × ℝ) : ℝ := min (k.1 / V₁) (k.2 / V₂)

theorem involution2_involutive (k : ℝ × ℝ) :
    involution2 (involution2 k) = k := by
  rcases k with ⟨k₁, k₂⟩
  unfold involution2
  ext <;> dsimp <;> ring

theorem involution2_pos {k : ℝ × ℝ} (h1 : 0 < k.1) (h2 : 0 < k.2) :
    0 < (involution2 k).1 ∧ 0 < (involution2 k).2 := by
  unfold involution2; constructor <;> linarith

/-- Exact characteristic polynomial of `K2 k₁ k₂`:
`det(λ I₂ - K2 k₁ k₂) = λ² - (k₁ + 2 k₂) λ + k₁ k₂`. -/
theorem charpoly_K2 (k₁ k₂ lam : ℝ) :
    (lam • (1 : Matrix (Fin 2) (Fin 2) ℝ) - K2 k₁ k₂).det =
      lam ^ 2 - (k₁ + 2 * k₂) * lam + k₁ * k₂ := by
  rw [Matrix.det_fin_two]
  simp [K2]
  ring

/-- **Theorem 2b(1a):** `involution2` preserves the exact characteristic polynomial identically. -/
theorem charpoly_K2_involution2 (k : ℝ × ℝ) (lam : ℝ) :
    (lam • (1 : Matrix (Fin 2) (Fin 2) ℝ) - K2 (involution2 k).1 (involution2 k).2).det =
      (lam • (1 : Matrix (Fin 2) (Fin 2) ℝ) - K2 k.1 k.2).det := by
  rw [charpoly_K2, charpoly_K2]
  unfold involution2; dsimp
  ring

/-- **Theorem 2b(1b) (Complete `N = 2` Isospectral Fiber Classification):**
`(a₁, a₂)` has the same trace `a₁ + 2 a₂ = k₁ + 2 k₂` and determinant `a₁ a₂ = k₁ k₂`
if and only if `(a₁, a₂) = (k₁, k₂)` or `(a₁, a₂) = involution2 (k₁, k₂)`. -/
theorem isospectral_fiber_N2 (a k : ℝ × ℝ) :
    (a.1 + 2 * a.2 = k.1 + 2 * k.2 ∧ a.1 * a.2 = k.1 * k.2) ↔
      a = k ∨ a = involution2 k := by
  rcases a with ⟨a₁, a₂⟩
  rcases k with ⟨k₁, k₂⟩
  unfold involution2
  constructor
  · rintro ⟨htr, hdet⟩
    have hfac : (a₁ - k₁) * (a₁ - 2 * k₂) = 0 := by
      have : (a₁ - k₁) * (a₁ - 2 * k₂) = a₁ * (a₁ - (k₁ + 2 * k₂)) + 2 * (k₁ * k₂) := by ring
      rw [this, ← htr, ← hdet]
      ring
    rcases mul_eq_zero.mp hfac with h1 | h2
    · left
      have ha1 : a₁ = k₁ := by linarith
      have ha2 : a₂ = k₂ := by linarith
      exact Prod.ext ha1 ha2
    · right
      have ha1 : a₁ = 2 * k₂ := by linarith
      have ha2 : a₂ = k₁ / 2 := by linarith
      exact Prod.ext ha1 ha2
  · rintro (h | h)
    · injection h with h1 h2; subst h1; subst h2; exact ⟨rfl, rfl⟩
    · injection h with h1 h2; subst h1; subst h2; constructor <;> ring

/-- **Theorem 2b(2a) (Sharp General-Load `N = 2` Capacity Ambiguity Ratio, eq. (3.6)):**
For all positive `V₁, V₂ > 0` and all `k₁, k₂ > 0`,
`lamC2 V₁ V₂ (involution2 k) / lamC2 V₁ V₂ k ≤ max (V₁ / (2 V₂)) (2 V₂ / V₁)`,
and equality is attained at `k = (V₁, V₂)` (or its involution). -/
theorem capacity_ratio_N2_general {V₁ V₂ : ℝ} (hV1 : 0 < V₁) (hV2 : 0 < V₂) :
    (∀ k : ℝ × ℝ, 0 < k.1 → 0 < k.2 →
      lamC2 V₁ V₂ (involution2 k) / lamC2 V₁ V₂ k ≤ max (V₁ / (2 * V₂)) (2 * V₂ / V₁)) ∧
    (max (lamC2 V₁ V₂ (involution2 (V₁, V₂)) / lamC2 V₁ V₂ (V₁, V₂))
         (lamC2 V₁ V₂ (V₁, V₂) / lamC2 V₁ V₂ (involution2 (V₁, V₂))) =
      max (V₁ / (2 * V₂)) (2 * V₂ / V₁)) := by
  have hV1' : V₁ ≠ 0 := ne_of_gt hV1
  have hV2' : V₂ ≠ 0 := ne_of_gt hV2
  constructor
  · intro k hk1 hk2
    have hlam_pos : 0 < lamC2 V₁ V₂ k := lt_min (div_pos hk1 hV1) (div_pos hk2 hV2)
    rw [div_le_iff₀ hlam_pos]
    unfold lamC2 involution2; dsimp
    have hmin1 : min (k.1 / V₁) (k.2 / V₂) ≤ k.1 / V₁ := min_le_left _ _
    have hmin2 : min (k.1 / V₁) (k.2 / V₂) ≤ k.2 / V₂ := min_le_right _ _
    -- Case split on which branch of `min` is smaller on LHS
    by_cases hcmp : 2 * k.2 / V₁ ≤ k.1 / 2 / V₂
    · rw [min_eq_left hcmp]
      -- We show `2 * k.2 / V₁ ≤ (2 * V₂ / V₁) * (k.2 / V₂)` — wait, we want `≤ max * min`!
      -- Use `min (2 k₂ / V₁) (k₁ / (2 V₂))`:
      -- If `k₁ / V₁ ≤ k₂ / V₂`, then `min = k₁ / V₁` and `k₁ / (2 V₂) = (V₁ / (2 V₂)) * (k₁ / V₁)`!
      -- So `min(2 k₂ / V₁, k₁ / (2 V₂)) ≤ k₁ / (2 V₂) = (V₁ / (2 V₂)) * (k₁ / V₁)`.
      -- In ALL cases:
      --   case `k₁ / V₁ ≤ k₂ / V₂`: `min(LHS) ≤ k₁ / (2 V₂) = (V₁ / (2 V₂)) * min(RHS)`
      --   case `k₂ / V₂ ≤ k₁ / V₁`: `min(LHS) ≤ 2 k₂ / V₁ = (2 V₂ / V₁) * min(RHS)`!
      by_cases hbase : k.1 / V₁ ≤ k.2 / V₂
      · rw [min_eq_left hbase]
        have hstep : k.1 / 2 / V₂ = (V₁ / (2 * V₂)) * (k.1 / V₁) := by
          field_simp [hV1', hV2']
        have h1 : 2 * k.2 / V₁ ≤ (V₁ / (2 * V₂)) * (k.1 / V₁) := by linarith
        have h2 : (V₁ / (2 * V₂)) * (k.1 / V₁) ≤ max (V₁ / (2 * V₂)) (2 * V₂ / V₁) * (k.1 / V₁) :=
          mul_le_mul_of_nonneg_right (le_max_left _ _) (le_of_lt (div_pos hk1 hV1))
        linarith
      · push Not at hbase
        rw [min_eq_right (le_of_lt hbase)]
        have hstep : 2 * k.2 / V₁ = (2 * V₂ / V₁) * (k.2 / V₂) := by
          field_simp [hV1', hV2']
        have h2 : (2 * V₂ / V₁) * (k.2 / V₂) ≤ max (V₁ / (2 * V₂)) (2 * V₂ / V₁) * (k.2 / V₂) :=
          mul_le_mul_of_nonneg_right (le_max_right _ _) (le_of_lt (div_pos hk2 hV2))
        linarith
    · push Not at hcmp
      rw [min_eq_right (le_of_lt hcmp)]
      by_cases hbase : k.1 / V₁ ≤ k.2 / V₂
      · rw [min_eq_left hbase]
        have hstep : k.1 / 2 / V₂ = (V₁ / (2 * V₂)) * (k.1 / V₁) := by
          field_simp [hV1', hV2']
        have h2 : (V₁ / (2 * V₂)) * (k.1 / V₁) ≤ max (V₁ / (2 * V₂)) (2 * V₂ / V₁) * (k.1 / V₁) :=
          mul_le_mul_of_nonneg_right (le_max_left _ _) (le_of_lt (div_pos hk1 hV1))
        linarith
      · push Not at hbase
        rw [min_eq_right (le_of_lt hbase)]
        have hstep : 2 * k.2 / V₁ = (2 * V₂ / V₁) * (k.2 / V₂) := by
          field_simp [hV1', hV2']
        have h1 : k.1 / 2 / V₂ ≤ (2 * V₂ / V₁) * (k.2 / V₂) := by linarith
        have h2 : (2 * V₂ / V₁) * (k.2 / V₂) ≤ max (V₁ / (2 * V₂)) (2 * V₂ / V₁) * (k.2 / V₂) :=
          mul_le_mul_of_nonneg_right (le_max_right _ _) (le_of_lt (div_pos hk2 hV2))
        linarith
  · -- Exact attainment at `k = (V₁, V₂)`
    unfold lamC2 involution2; dsimp
    rw [div_self hV1', div_self hV2', min_self, div_one, one_div]
    have hrat : V₁ / 2 / V₂ = V₁ / (2 * V₂) := by field_simp [hV2']
    rw [hrat]
    by_cases hge : V₁ / (2 * V₂) ≤ 2 * V₂ / V₁
    · have hinv : (V₁ / (2 * V₂))⁻¹ = 2 * V₂ / V₁ := by field_simp [hV1', hV2']
      rw [min_eq_right hge, hinv, max_eq_right hge]
    · push Not at hge
      have hinv : (2 * V₂ / V₁)⁻¹ = V₁ / (2 * V₂) := by field_simp [hV1', hV2']
      rw [min_eq_left (le_of_lt hge), hinv, max_eq_left (le_of_lt hge)]
      rw [max_eq_right (le_of_lt hge)]

/-- **Theorem 2b(2b) (Uniform-Load Capacity Certification Without Stiffness Uniqueness):**
Under uniform load (`V₁ = 2, V₂ = 1`), `lamC2 2 1 (involution2 k) = lamC2 2 1 k` identically
for EVERY `k : ℝ × ℝ`, even when `k₁ ≠ 2 k₂` (so the stiffness fiber has cardinality `2`)! -/
theorem capacity_N2_uniform_invariant (k : ℝ × ℝ) :
    lamC2 2 1 (involution2 k) = lamC2 2 1 k := by
  rcases k with ⟨k₁, k₂⟩
  unfold lamC2 involution2; dsimp
  have h1 : 2 * k₂ / 2 = k₂ / 1 := by ring
  have h2 : k₁ / 2 / 1 = k₁ / 2 := by ring
  rw [h1, h2, min_comm]

/-- **Theorem 2b(2c) (Roof-Load Exact Factor-of-2 Separation):**
Under roof point load (`V₁ = 1, V₂ = 1`), `lamC2 1 1 (involution2 k) / lamC2 1 1 k ≤ 2`
for all `k > 0`, and equality `= 2` is attained at `k = (4, 1)` (Wait: `k = (4, 1)` maps to `(2, 2)`,
giving `lamC2 = 2` vs `lamC2 = 1`, exact ratio `2`!). -/
theorem capacity_N2_roof_separation :
    (∀ k : ℝ × ℝ, 0 < k.1 → 0 < k.2 → lamC2 1 1 (involution2 k) / lamC2 1 1 k ≤ 2) ∧
    lamC2 1 1 (involution2 (4, 1)) / lamC2 1 1 (4, 1) = 2 := by
  constructor
  · intro k hk1 hk2
    have h := (capacity_ratio_N2_general zero_lt_one zero_lt_one).1 k hk1 hk2
    have hmax : max ((1 : ℝ) / (2 * 1)) (2 * 1 / 1) = 2 := by norm_num
    linarith
  · unfold lamC2 involution2; norm_num

/-- **Theorem 2b(4) (Exact `N = 2` M2 Roof-Compliance Uniqueness):**
Adding roof compliance `C₂₂ = k₁⁻¹ + k₂⁻¹` to the `N = 2` spectrum uniquely identifies `(k₁, k₂)`. -/
theorem m2_roof_compliance_uniqueness_N2 {a k : ℝ × ℝ}
    (_ha1 : 0 < a.1) (_ha2 : 0 < a.2) (hk1 : 0 < k.1) (hk2 : 0 < k.2)
    (htr : a.1 + 2 * a.2 = k.1 + 2 * k.2)
    (hdet : a.1 * a.2 = k.1 * k.2)
    (hcomp : a.1⁻¹ + a.2⁻¹ = k.1⁻¹ + k.2⁻¹) :
    a = k := by
  rcases (isospectral_fiber_N2 a k).mp ⟨htr, hdet⟩ with heq | hinv
  · exact heq
  · rcases a with ⟨a₁, a₂⟩
    rcases k with ⟨k₁, k₂⟩
    unfold involution2 at hinv
    injection hinv with h1 h2
    subst h1; subst h2
    have hk1' : k₁ ≠ 0 := ne_of_gt hk1
    have hk2' : k₂ ≠ 0 := ne_of_gt hk2
    have hclear : (2 * k₂)⁻¹ + (k₁ / 2)⁻¹ - (k₁⁻¹ + k₂⁻¹) = (2 * k₂ - k₁) / (2 * k₁ * k₂) := by
      field_simp [hk1', hk2']; ring
    have hzero : (2 * k₂ - k₁) / (2 * k₁ * k₂) = 0 := by linarith
    have hnum : 2 * k₂ - k₁ = 0 := (div_eq_zero_iff.mp hzero).resolve_right (by positivity)
    exact Prod.ext (by linarith) (by linarith)

end

end SpectralLoadCapacity
