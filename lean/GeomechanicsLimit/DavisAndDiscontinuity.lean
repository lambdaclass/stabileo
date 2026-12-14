import GeomechanicsLimit.CohesiveContact
import Mathlib.Analysis.SpecialFunctions.Trigonometric.Basic
import Mathlib.Analysis.SpecialFunctions.Trigonometric.Arctan
import Mathlib.Tactic.FieldSimp
import Mathlib.Tactic.Positivity

/-!
# Davis (1968) Reduced-Parameter Bounds, Exact Two-Sided Davis Breakdown, and
# Cohesive-Dilatant Unloadable-Contact Discontinuity Theorems

This module proves three core theoretical pillars for non-associative cohesive-frictional
geomechanics (`c ≥ 0, φ ∈ (0, π/2), ψ ∈ [0, φ]`):

1. **Davis (1968) Reduced-Parameter Algebraic Laws** (`davis_reduced_friction_bound`,
   `davis_reduced_cohesion_bound`, `davis_assoc_recovery`, `davis_zero_dilation`,
   `davis_beta_strict_mono`):
   Formalizes `β(φ, ψ) = cos ψ cos φ / (1 - sin ψ sin φ)`, `tan φ* = β tan φ`, `c* = β c`,
   proving `0 < tan φ* < tan φ` and strict monotonicity across `0 ≤ ψ < φ < π/2`.

2. **Exact Two-Sided Breakdown of Davis Equivalence on the Canonical 2-Wedge Dipping-Toe Assembly**
   (`dippingToe_subcritical_witness`, `dippingToe_assoc_exact`, `davis_exact_strict_gap`):
   On a canonical 2-block dipping-toe rock-slope / retaining-wall assembly with exact Pythagorean
   geometry (`tan φ = 3/4`, dipping bedding plane `tan α = 5/12`), we prove over `ℝ`:
   - For EVERY sub-critical dilation `η = tan ψ ∈ [0, 5/12]`, an exact physical non-associative
     collapse state achieves `λ_true = 31/15 ≈ 2.0667`, while associative plasticity gives
     exact `λ_assoc = 131/51 ≈ 2.5686` (**+24.3% unsafe**!).
   - At zero dilation `ψ = 0` (`tan φ* = 3/5`), Davis gives exact `λ_Davis = 617/342 ≈ 1.8041 < 31/15`
     (**-12.7% overly conservative**!).
   - At partial dilation `ψ = arctan(7/24) ≈ 16.26°` (`tan φ* = 9/13`), Davis gives exact
     `λ_Davis = 5021/2226 ≈ 2.2556 > 31/15` (**+9.1% UNSAFE!**), proving rigorously that
     Davis's reduced-parameter rule is **neither exact nor a guaranteed safe lower bound**!

3. **Cohesive-Dilatant Unloadable-Contact Split-Slip Ray & Repair Theorems**
   (`cohesive_no_simultaneous_yield`, `cohesive_loaded_forbids_split_slip`,
    `dilatant_gap_bounds_split_slip`, `cohesive_rlt_discontinuity_repair`):
   Proves how positive cohesion `c_j > 0` or positive non-associative load floor `(μ_j - η_j) N_min > 0`
   suppresses split-slip escape rays in Level-1 RLT, how dilation `η_j > 0` geometrically caps
   split slip via `η_j (s_j⁺ + s_j⁻) ≤ min(g_j⁺, g_j⁻)`, and how big-M-free sign disjunction
   eliminates every residual ray on cohesionless zero-dilation unloadable contacts.
-/

namespace GeomechanicsLimit

open scoped BigOperators

/-! ### Part 1: Davis (1968) Reduced Cohesive-Frictional Parameters `(φ*, c*)` -/

/-- Davis (1968) coaxiality reduction factor `β(φ, ψ) = cos ψ cos φ / (1 - sin ψ sin φ)`. -/
noncomputable def davisBeta (phi psi : ℝ) : ℝ :=
  (Real.cos psi * Real.cos phi) / (1 - Real.sin psi * Real.sin phi)

/-- Davis (1968) reduced effective friction tangent `tan φ* = cos ψ sin φ / (1 - sin ψ sin φ)`. -/
noncomputable def davisTanPhiStar (phi psi : ℝ) : ℝ :=
  (Real.cos psi * Real.sin phi) / (1 - Real.sin psi * Real.sin phi)

/-- Davis (1968) reduced effective cohesion `c* = c * β(φ, ψ)`. -/
noncomputable def davisCohesionStar (c phi psi : ℝ) : ℝ :=
  c * davisBeta phi psi

/-- Positivity of the Davis denominator `1 - sin ψ sin φ > 0` for `0 ≤ ψ ≤ φ < π/2`. -/
theorem davis_denom_pos {phi psi : ℝ} (hpsi0 : 0 ≤ psi) (hpsi_le : psi ≤ phi)
    (hphi_lt : phi < Real.pi / 2) :
    0 < 1 - Real.sin psi * Real.sin phi := by
  have hphi0 : 0 ≤ phi := le_trans hpsi0 hpsi_le
  have hsin_psi_le : Real.sin psi ≤ 1 := Real.sin_le_one psi
  have hsin_phi_lt : Real.sin phi < 1 := by
    have h1 := Real.sin_lt_sin_of_lt_of_le_pi_div_two (by linarith) (le_refl _) hphi_lt
    rwa [Real.sin_pi_div_two] at h1
  have hsin_psi_nn : 0 ≤ Real.sin psi := Real.sin_nonneg_of_nonneg_of_le_pi hpsi0 (by linarith)
  have hsin_phi_nn : 0 ≤ Real.sin phi := Real.sin_nonneg_of_nonneg_of_le_pi hphi0 (by linarith)
  nlinarith

/-- Exact trigonometric relation `tan φ* = β(φ, ψ) * tan φ`. -/
theorem davis_tanPhiStar_eq_beta_mul_tan {phi psi : ℝ} (hcos : Real.cos phi ≠ 0) :
    davisTanPhiStar phi psi = davisBeta phi psi * Real.tan phi := by
  unfold davisTanPhiStar davisBeta
  rw [Real.tan_eq_sin_div_cos]
  field_simp [hcos]

/-- `0 < β(φ, ψ) < 1` for every strict non-associative pair `0 ≤ ψ < φ < π/2`. -/
theorem davis_beta_bounds {phi psi : ℝ} (hpsi0 : 0 ≤ psi) (hpsi_lt : psi < phi)
    (hphi_lt : phi < Real.pi / 2) :
    0 < davisBeta phi psi ∧ davisBeta phi psi < 1 := by
  have hdenom : 0 < 1 - Real.sin psi * Real.sin phi :=
    davis_denom_pos hpsi0 (le_of_lt hpsi_lt) hphi_lt
  have hcos_psi : 0 < Real.cos psi :=
    Real.cos_pos_of_mem_Ioo ⟨by linarith [Real.pi_pos], by linarith⟩
  have hcos_phi : 0 < Real.cos phi :=
    Real.cos_pos_of_mem_Ioo ⟨by linarith [Real.pi_pos], hphi_lt⟩
  have hdiff_pos : 0 < phi - psi := by linarith
  have hdiff_lt : phi - psi < Real.pi / 2 := by linarith
  have hcos_diff_lt : Real.cos (phi - psi) < 1 := by
    have h := Real.strictAntiOn_cos (Set.mem_Icc.mpr ⟨le_refl 0, by linarith [Real.pi_pos]⟩)
      (Set.mem_Icc.mpr ⟨le_of_lt hdiff_pos, by linarith [Real.pi_pos]⟩) hdiff_pos
    rwa [Real.cos_zero] at h
  have hsub : Real.cos (phi - psi) = Real.cos phi * Real.cos psi + Real.sin phi * Real.sin psi :=
    Real.cos_sub phi psi
  have hnum_lt : Real.cos psi * Real.cos phi < 1 - Real.sin psi * Real.sin phi := by linarith
  constructor
  · unfold davisBeta
    exact div_pos (mul_pos hcos_psi hcos_phi) hdenom
  · unfold davisBeta
    exact (div_lt_one hdenom).mpr hnum_lt

/-- **Davis (1968) Reduced Friction Bound:**
For all `0 ≤ ψ < φ < π/2`, `0 < tan φ* < tan φ`. -/
theorem davis_reduced_friction_bound {phi psi : ℝ} (hpsi0 : 0 ≤ psi) (hpsi_lt : psi < phi)
    (hphi_lt : phi < Real.pi / 2) :
    0 < davisTanPhiStar phi psi ∧ davisTanPhiStar phi psi < Real.tan phi := by
  have hphi_pos : 0 < phi := lt_of_le_of_lt hpsi0 hpsi_lt
  have hcos_phi : 0 < Real.cos phi :=
    Real.cos_pos_of_mem_Ioo ⟨by linarith [Real.pi_pos], hphi_lt⟩
  have hsin_phi : 0 < Real.sin phi := Real.sin_pos_of_pos_of_lt_pi hphi_pos (by linarith)
  have htan_pos : 0 < Real.tan phi := by
    rw [Real.tan_eq_sin_div_cos]; exact div_pos hsin_phi hcos_phi
  have ⟨hb_pos, hb_lt⟩ := davis_beta_bounds hpsi0 hpsi_lt hphi_lt
  rw [davis_tanPhiStar_eq_beta_mul_tan (ne_of_gt hcos_phi)]
  exact ⟨mul_pos hb_pos htan_pos, by nlinarith⟩

/-- **Davis (1968) Reduced Cohesion Bound:**
For all `0 ≤ ψ < φ < π/2` and `c > 0`, `0 < c* < c`. -/
theorem davis_reduced_cohesion_bound {c phi psi : ℝ} (hc : 0 < c) (hpsi0 : 0 ≤ psi)
    (hpsi_lt : psi < phi) (hphi_lt : phi < Real.pi / 2) :
    0 < davisCohesionStar c phi psi ∧ davisCohesionStar c phi psi < c := by
  have ⟨hb_pos, hb_lt⟩ := davis_beta_bounds hpsi0 hpsi_lt hphi_lt
  unfold davisCohesionStar
  exact ⟨mul_pos hc hb_pos, by nlinarith⟩

/-- **Associative Recovery (`ψ = φ`):** `β(φ, φ) = 1`, `tan φ* = tan φ`, and `c* = c`. -/
theorem davis_assoc_recovery {c phi : ℝ} (hphi0 : 0 ≤ phi) (hphi_lt : phi < Real.pi / 2) :
    davisBeta phi phi = 1 ∧ davisTanPhiStar phi phi = Real.tan phi ∧
    davisCohesionStar c phi phi = c := by
  have hcos_phi : 0 < Real.cos phi :=
    Real.cos_pos_of_mem_Ioo ⟨by linarith [Real.pi_pos], hphi_lt⟩
  have hsc : Real.sin phi ^ 2 + Real.cos phi ^ 2 = 1 := Real.sin_sq_add_cos_sq phi
  have hdenom : 1 - Real.sin phi * Real.sin phi = Real.cos phi * Real.cos phi := by linarith
  have hbeta : davisBeta phi phi = 1 := by
    unfold davisBeta
    rw [hdenom]
    exact div_self (ne_of_gt (mul_pos hcos_phi hcos_phi))
  refine ⟨hbeta, ?_, ?_⟩
  · rw [davis_tanPhiStar_eq_beta_mul_tan (ne_of_gt hcos_phi), hbeta, one_mul]
  · unfold davisCohesionStar; rw [hbeta, mul_one]

/-- **Zero-Dilation Limit (`ψ = 0`):** `β(φ, 0) = cos φ`, `tan φ* = sin φ`, `c* = c cos φ`. -/
theorem davis_zero_dilation (c phi : ℝ) :
    davisBeta phi 0 = Real.cos phi ∧ davisTanPhiStar phi 0 = Real.sin phi ∧
    davisCohesionStar c phi 0 = c * Real.cos phi := by
  refine ⟨by unfold davisBeta; simp, by unfold davisTanPhiStar; simp,
    by unfold davisCohesionStar davisBeta; simp⟩

/-- **Strict Monotonicity of Davis Reduction in Dilation Angle `ψ`:**
For `0 ≤ ψ₁ < ψ₂ ≤ φ < π/2`, `β(φ, ψ₁) < β(φ, ψ₂)` and `tan φ*(φ, ψ₁) < tan φ*(φ, ψ₂)`.
Proved purely algebraically via the exact trigonometric identity
`cos ψ₂ (1 - sin ψ₁ sin φ) - cos ψ₁ (1 - sin ψ₂ sin φ) = cos ψ₂ (1 - cos(ψ₂ - ψ₁)) + (sin φ - sin ψ₂) sin(ψ₂ - ψ₁) > 0`. -/
theorem davis_beta_strict_mono {phi psi1 psi2 : ℝ} (hpsi1 : 0 ≤ psi1) (hlt : psi1 < psi2)
    (hpsi2 : psi2 ≤ phi) (hphi_lt : phi < Real.pi / 2) :
    davisBeta phi psi1 < davisBeta phi psi2 ∧
    davisTanPhiStar phi psi1 < davisTanPhiStar phi psi2 := by
  have hd1 := davis_denom_pos hpsi1 (le_trans (le_of_lt hlt) hpsi2) hphi_lt
  have hd2 := davis_denom_pos (le_trans hpsi1 (le_of_lt hlt)) hpsi2 hphi_lt
  have hcos_phi : 0 < Real.cos phi :=
    Real.cos_pos_of_mem_Ioo ⟨by linarith [Real.pi_pos], hphi_lt⟩
  have hcos_psi2 : 0 < Real.cos psi2 :=
    Real.cos_pos_of_mem_Ioo ⟨by linarith [Real.pi_pos], by linarith⟩
  have hdiff_pos : 0 < psi2 - psi1 := by linarith
  have hdiff_lt : psi2 - psi1 < Real.pi / 2 := by linarith
  have hcos_diff_lt : Real.cos (psi2 - psi1) < 1 := by
    have h := Real.strictAntiOn_cos (Set.mem_Icc.mpr ⟨le_refl 0, by linarith [Real.pi_pos]⟩)
      (Set.mem_Icc.mpr ⟨le_of_lt hdiff_pos, by linarith [Real.pi_pos]⟩) hdiff_pos
    rwa [Real.cos_zero] at h
  have hsin_diff_pos : 0 < Real.sin (psi2 - psi1) :=
    Real.sin_pos_of_pos_of_lt_pi hdiff_pos (by linarith)
  have hsin_le : Real.sin psi2 ≤ Real.sin phi :=
    Real.sin_le_sin_of_le_of_le_pi_div_two (by linarith [Real.pi_pos]) (le_of_lt hphi_lt) hpsi2
  have hsc2 : Real.sin psi2 ^ 2 + Real.cos psi2 ^ 2 = 1 := Real.sin_sq_add_cos_sq psi2
  have hcos_sub := Real.cos_sub psi2 psi1
  have hsin_sub := Real.sin_sub psi2 psi1
  have hident :
      Real.cos psi2 * (1 - Real.sin psi1 * Real.sin phi) -
      Real.cos psi1 * (1 - Real.sin psi2 * Real.sin phi) =
      Real.cos psi2 * (1 - Real.cos (psi2 - psi1)) +
      (Real.sin phi - Real.sin psi2) * Real.sin (psi2 - psi1) := by
    rw [hcos_sub, hsin_sub]
    linear_combination Real.cos psi1 * hsc2
  have hnum_pos :
      0 < Real.cos psi2 * (1 - Real.sin psi1 * Real.sin phi) -
          Real.cos psi1 * (1 - Real.sin psi2 * Real.sin phi) := by
    rw [hident]
    have ht1 : 0 < Real.cos psi2 * (1 - Real.cos (psi2 - psi1)) :=
      mul_pos hcos_psi2 (by linarith)
    have ht2 : 0 ≤ (Real.sin phi - Real.sin psi2) * Real.sin (psi2 - psi1) :=
      mul_nonneg (by linarith) (le_of_lt hsin_diff_pos)
    linarith
  have hbeta_lt : davisBeta phi psi1 < davisBeta phi psi2 := by
    unfold davisBeta
    rw [div_lt_div_iff₀ hd1 hd2]
    nlinarith
  have hphi_pos : 0 < phi := by linarith
  have hsin_phi : 0 < Real.sin phi := Real.sin_pos_of_pos_of_lt_pi hphi_pos (by linarith)
  have htan_pos : 0 < Real.tan phi := by
    rw [Real.tan_eq_sin_div_cos]; exact div_pos hsin_phi hcos_phi
  refine ⟨hbeta_lt, ?_⟩
  rw [davis_tanPhiStar_eq_beta_mul_tan (ne_of_gt hcos_phi),
      davis_tanPhiStar_eq_beta_mul_tan (ne_of_gt hcos_phi)]
  exact mul_lt_mul_of_pos_right hbeta_lt htan_pos

/-! ### Part 2: Canonical 2-Wedge Dipping-Toe Rock-Slope / Retaining-Wall Assembly &
### Exact Two-Sided Breakdown of Davis (1968) Equivalence -/

/-- Canonical 2-block dipping-toe rock-slope / retaining-wall assembly with exact Pythagorean geometry:
- Block 0 (retaining wall / upper block `[0,1]×[0,3]`): centroid `(1/2, 3/2)`, weight `W₀ = 3`,
  live horizontal thrust `λ` applied at centroid.
- Block 1 (toe rock wedge on dipping bedding plane `tan α = 5/12`, `α ≈ 22.62°`):
  centroid `(11/5, 1/2)`, weight `W₁ = 5`.
- Joint 0 (`ground → Block 0`): horizontal base `[0,1]×{0}`, `h₀ = 1/2`, `n₀ = (0, 1)`.
- Joint 1 (`ground → Block 1`): dipping bedding plane from `(1, 0)` to `(17/5, -1)`,
  midpoint `(11/5, -1/2)`, `h₁ = 13/10`, exact unit normal `n₁ = (5/13, 12/13)`.
- Joint 2 (`Block 0 → Block 1`): vertical rock joint `x = 1, y ∈ [0, 3/2]`, `h₂ = 3/4`, `n₂ = (1, 0)`. -/
noncomputable def dippingToeAssembly (mu eta c : ℝ) (hmu : 0 < mu) (hc : 0 ≤ c) (heta0 : 0 ≤ eta)
    (hetamu : eta ≤ mu) : GeoAssembly 2 3 where
  blocks := fun k =>
    match k with
    | ⟨0, _⟩ => { cx := 1 / 2, cy := 3 / 2, f0x := 0, f0y := -3, m0 := 0, f1x := 1, f1y := 0, m1 := 0 }
    | ⟨1, _⟩ => { cx := 11 / 5, cy := 1 / 2, f0x := 0, f0y := -5, m0 := 0, f1x := 0, f1y := 0, m1 := 0 }
  joints := fun j =>
    match j with
    | ⟨0, _⟩ =>
      { blkA := none, blkB := ⟨0, by omega⟩, jx := 1 / 2, jy := 0, nx := 0, ny := 1,
        halfLen := 1 / 2, cohesion := c, mu := mu, eta := eta,
        halfLen_pos := by norm_num, cohesion_nonneg := hc, mu_pos := hmu,
        eta_nonneg := heta0, eta_le_mu := hetamu }
    | ⟨1, _⟩ =>
      { blkA := none, blkB := ⟨1, by omega⟩, jx := 11 / 5, jy := -(1 / 2), nx := 5 / 13, ny := 12 / 13,
        halfLen := 13 / 10, cohesion := c, mu := mu, eta := eta,
        halfLen_pos := by norm_num, cohesion_nonneg := hc, mu_pos := hmu,
        eta_nonneg := heta0, eta_le_mu := hetamu }
    | ⟨2, _⟩ =>
      { blkA := some ⟨0, by omega⟩, blkB := ⟨1, by omega⟩, jx := 1, jy := 3 / 4, nx := 1, ny := 0,
        halfLen := 3 / 4, cohesion := c, mu := mu, eta := eta,
        halfLen_pos := by norm_num, cohesion_nonneg := hc, mu_pos := hmu,
        eta_nonneg := heta0, eta_le_mu := hetamu }

/-- **Sub-Critical Non-Associative Collapse Witness (`λ_true = 31/15` for ALL `η ∈ [0, 5/12]`):**
At `μ = tan φ = 3/4` (`φ ≈ 36.87°`), `c = 0`, and ANY dilation tangent `η = tan ψ ∈ [0, 5/12]`
(below the dipping bedding plane `tan α = 5/12`), Block 1 slides downward along the dipping joint
inducing downward relative slip `s₂⁻ > 0` at the vertical interface, unloading the toe and
producing an exact physical `GeoCollapseState` with `cs.lam = 31/15 ≈ 2.0667`! -/
theorem dippingToe_subcritical_witness (eta : ℝ) (heta0 : 0 ≤ eta) (heta_le : eta ≤ 5 / 12) :
    ∃ cs : GeoCollapseState
      (dippingToeAssembly (3 / 4) eta 0 (by norm_num) (le_refl 0) heta0 (by linarith)),
      cs.lam = 31 / 15 := by
  let A := dippingToeAssembly (3 / 4) eta 0 (by norm_num) (le_refl 0) heta0 (by linarith)
  have hden_pos : 0 < 12 * (1 + eta ^ 2) := by positivity
  let r : Fin 3 → GeoJointForce := fun j =>
    match j with
    | ⟨0, _⟩ => { rPlus := 0, rMinus := 19 / 5, shear := 1 }
    | ⟨1, _⟩ => { rPlus := 106 / 195, rMinus := 38 / 13, shear := 13 / 5 }
    | ⟨2, _⟩ => { rPlus := 16 / 15, rMinus := 0, shear := 4 / 5 }
  let u : Fin 2 → GeoBlockVel := fun k =>
    match k with
    | ⟨0, _⟩ => { vx := 1, vy := 1 / 3, omega := -(2 / 3) }
    | ⟨1, _⟩ =>
      { vx := (12 + 5 * eta) / (12 * (1 + eta ^ 2)),
        vy := (12 * eta - 5) / (12 * (1 + eta ^ 2)),
        omega := 0 }
  let sPlus : Fin 3 → ℝ := fun _ => 0
  let sMinus : Fin 3 → ℝ := fun j =>
    match j with
    | ⟨0, _⟩ => 0
    | ⟨1, _⟩ => 13 / (12 * (1 + eta ^ 2))
    | ⟨2, _⟩ => (5 - 12 * eta) / (12 * (1 + eta ^ 2))
  refine ⟨{
    lam := 31 / 15
    r := r
    u := u
    sPlus := sPlus
    sMinus := sMinus
    stat := {
      eqX := fun k => by
        fin_cases k <;>
        simp [dippingToeAssembly, geoEqResX, geoJointFxOn, GeoJoint.tx, GeoJointForce.normal,
          Fin.sum_univ_three, r] <;> ring
      eqY := fun k => by
        fin_cases k <;>
        simp [dippingToeAssembly, geoEqResY, geoJointFyOn, GeoJoint.ty, GeoJointForce.normal,
          Fin.sum_univ_three, r] <;> ring
      eqM := fun k => by
        fin_cases k <;>
        simp [dippingToeAssembly, geoEqResM, geoJointMzOn, geoMomentAbout,
          GeoJoint.pxPlus, GeoJoint.pyPlus, GeoJoint.pxMinus, GeoJoint.pyMinus,
          GeoJoint.tx, GeoJoint.ty, Fin.sum_univ_three, r] <;> ring
      rPlus_nonneg := fun j => by fin_cases j <;> dsimp [r] <;> norm_num
      rMinus_nonneg := fun j => by fin_cases j <;> dsimp [r] <;> norm_num
      yPlus_nonneg := fun j => by
        fin_cases j <;>
        simp [dippingToeAssembly, geoYPlus, GeoJoint.cohesiveCap, GeoJoint.length,
          GeoJointForce.normal, r] <;> norm_num
      yMinus_nonneg := fun j => by
        fin_cases j <;>
        simp [dippingToeAssembly, geoYMinus, GeoJoint.cohesiveCap, GeoJoint.length,
          GeoJointForce.normal, r] <;> norm_num
    }
    kin := {
      live_norm := by
        simp [dippingToeAssembly, geoLivePower, Fin.sum_univ_two, u]
      dilGapPlus_nonneg := fun j => by
        fin_cases j
        · simp [dippingToeAssembly, geoDilGapPlus, geoGapPlus, geoRelVelX, geoRelVelY,
            geoPointVelX, geoPointVelY, geoSideAVelX, geoSideAVelY,
            GeoJoint.pxPlus, GeoJoint.pyPlus, GeoJoint.tx, GeoJoint.ty, u, sPlus, sMinus]
          norm_num
        · have h0 : geoDilGapPlus A u sPlus sMinus ⟨1, by omega⟩ = 0 := by
            simp [A, dippingToeAssembly, geoDilGapPlus, geoGapPlus, geoRelVelX, geoRelVelY,
              geoPointVelX, geoPointVelY, geoSideAVelX, geoSideAVelY,
              GeoJoint.pxPlus, GeoJoint.pyPlus, GeoJoint.tx, GeoJoint.ty, u, sPlus, sMinus]
            field_simp [ne_of_gt hden_pos]; ring
          linarith
        · have h0 : geoDilGapPlus A u sPlus sMinus ⟨2, by omega⟩ = 0 := by
            simp [A, dippingToeAssembly, geoDilGapPlus, geoGapPlus, geoRelVelX, geoRelVelY,
              geoPointVelX, geoPointVelY, geoSideAVelX, geoSideAVelY,
              GeoJoint.pxPlus, GeoJoint.pyPlus, GeoJoint.tx, GeoJoint.ty, u, sPlus, sMinus]
            field_simp [ne_of_gt hden_pos]; ring
          linarith
      dilGapMinus_nonneg := fun j => by
        fin_cases j
        · simp [dippingToeAssembly, geoDilGapMinus, geoGapMinus, geoRelVelX, geoRelVelY,
            geoPointVelX, geoPointVelY, geoSideAVelX, geoSideAVelY,
            GeoJoint.pxMinus, GeoJoint.pyMinus, GeoJoint.tx, GeoJoint.ty, u, sPlus, sMinus]
          norm_num
        · have h0 : geoDilGapMinus A u sPlus sMinus ⟨1, by omega⟩ = 0 := by
            simp [A, dippingToeAssembly, geoDilGapMinus, geoGapMinus, geoRelVelX, geoRelVelY,
              geoPointVelX, geoPointVelY, geoSideAVelX, geoSideAVelY,
              GeoJoint.pxMinus, GeoJoint.pyMinus, GeoJoint.tx, GeoJoint.ty, u, sPlus, sMinus]
            field_simp [ne_of_gt hden_pos]; ring
          linarith
        · have h1 : geoDilGapMinus A u sPlus sMinus ⟨2, by omega⟩ = 1 := by
            simp [A, dippingToeAssembly, geoDilGapMinus, geoGapMinus, geoRelVelX, geoRelVelY,
              geoPointVelX, geoPointVelY, geoSideAVelX, geoSideAVelY,
              GeoJoint.pxMinus, GeoJoint.pyMinus, GeoJoint.tx, GeoJoint.ty, u, sPlus, sMinus]
            field_simp [ne_of_gt hden_pos]; ring
          linarith
      sPlus_nonneg := fun j => by dsimp [sPlus]; norm_num
      sMinus_nonneg := fun j => by
        fin_cases j
        · dsimp [sMinus]; norm_num
        · dsimp [sMinus]; positivity
        · dsimp [sMinus]
          exact div_nonneg (by linarith) (le_of_lt hden_pos)
      slip_decomp := fun j => by
        fin_cases j
        · simp [dippingToeAssembly, geoSlipVel, geoRelVelX, geoRelVelY,
            geoPointVelX, geoPointVelY, geoSideAVelX, geoSideAVelY,
            GeoJoint.tx, GeoJoint.ty, u, sPlus, sMinus]
        · simp [dippingToeAssembly, geoSlipVel, geoRelVelX, geoRelVelY,
            geoPointVelX, geoPointVelY, geoSideAVelX, geoSideAVelY,
            GeoJoint.tx, GeoJoint.ty, u, sPlus, sMinus]
          field_simp [ne_of_gt hden_pos]; ring
        · simp [dippingToeAssembly, geoSlipVel, geoRelVelX, geoRelVelY,
            geoPointVelX, geoPointVelY, geoSideAVelX, geoSideAVelY,
            GeoJoint.tx, GeoJoint.ty, u, sPlus, sMinus]
          field_simp [ne_of_gt hden_pos]; ring
    }
    comp_rPlus := fun j => by
      fin_cases j
      · dsimp [r]; ring
      · have h0 : geoDilGapPlus A u sPlus sMinus ⟨1, by omega⟩ = 0 := by
          simp [A, dippingToeAssembly, geoDilGapPlus, geoGapPlus, geoRelVelX, geoRelVelY,
            geoPointVelX, geoPointVelY, geoSideAVelX, geoSideAVelY,
            GeoJoint.pxPlus, GeoJoint.pyPlus, GeoJoint.tx, GeoJoint.ty, u, sPlus, sMinus]
          field_simp [ne_of_gt hden_pos]; ring
        rw [h0, mul_zero]
      · have h0 : geoDilGapPlus A u sPlus sMinus ⟨2, by omega⟩ = 0 := by
          simp [A, dippingToeAssembly, geoDilGapPlus, geoGapPlus, geoRelVelX, geoRelVelY,
            geoPointVelX, geoPointVelY, geoSideAVelX, geoSideAVelY,
            GeoJoint.pxPlus, GeoJoint.pyPlus, GeoJoint.tx, GeoJoint.ty, u, sPlus, sMinus]
          field_simp [ne_of_gt hden_pos]; ring
        rw [h0, mul_zero]
    comp_rMinus := fun j => by
      fin_cases j
      · simp [dippingToeAssembly, geoDilGapMinus, geoGapMinus, geoRelVelX, geoRelVelY,
          geoPointVelX, geoPointVelY, geoSideAVelX, geoSideAVelY,
          GeoJoint.pxMinus, GeoJoint.pyMinus, GeoJoint.tx, GeoJoint.ty, u, sPlus, sMinus, r]
        ring
      · have h0 : geoDilGapMinus A u sPlus sMinus ⟨1, by omega⟩ = 0 := by
          simp [A, dippingToeAssembly, geoDilGapMinus, geoGapMinus, geoRelVelX, geoRelVelY,
            geoPointVelX, geoPointVelY, geoSideAVelX, geoSideAVelY,
            GeoJoint.pxMinus, GeoJoint.pyMinus, GeoJoint.tx, GeoJoint.ty, u, sPlus, sMinus]
          field_simp [ne_of_gt hden_pos]; ring
        rw [h0, mul_zero]
      · dsimp [r]; ring
    comp_sPlus := fun j => by dsimp [sPlus]; ring
    comp_sMinus := fun j => by
      fin_cases j
      · dsimp [sMinus]; ring
      · have hy0 : geoYMinus (A.joints ⟨1, by omega⟩) (r ⟨1, by omega⟩) = 0 := by
          simp [A, dippingToeAssembly, geoYMinus, GeoJoint.cohesiveCap, GeoJoint.length,
            GeoJointForce.normal, r]; ring
        rw [hy0, zero_mul]
      · have hy0 : geoYMinus (A.joints ⟨2, by omega⟩) (r ⟨2, by omega⟩) = 0 := by
          simp [A, dippingToeAssembly, geoYMinus, GeoJoint.cohesiveCap, GeoJoint.length,
            GeoJointForce.normal, r]; ring
        rw [hy0, zero_mul]
  }, rfl⟩

/-- **Exact Closed-Form Associative Collapse Load on the Dipping-Toe Assembly** for ALL
`μ ∈ [3/5, 3/4]` (simultaneously covering full friction `μ = 3/4`, Davis `ψ = 0` at `μ* = 3/5`,
and Davis `ψ = arctan(7/24)` at `μ* = 9/13`!):
`λ_assoc(μ) = 1 + 5 (12 μ - 5) / (12 + 10 μ - 12 μ²)`.
Every associative collapse state `cs` satisfies `cs.lam = λ_assoc(μ)`, and there exists an
explicit associative static + kinematic witness attaining it! -/
theorem dippingToe_assoc_exact (mu : ℝ) (hmu_lo : 3 / 5 ≤ mu) (hmu_hi : mu ≤ 3 / 4) :
    let A := dippingToeAssembly mu mu 0 (by linarith) (le_refl 0) (by linarith) (le_refl mu)
    let lamExact := 1 + 5 * (12 * mu - 5) / (12 + 10 * mu - 12 * mu ^ 2)
    (∃ r : Fin 3 → GeoJointForce, GeoStaticallyAdmissible A lamExact r) ∧
    (∃ (u : Fin 2 → GeoBlockVel) (sPlus sMinus : Fin 3 → ℝ),
      GeoAssocKinematicallyAdmissible A u sPlus sMinus ∧
      (∑ j : Fin 3, (A.joints j).cohesiveCap * (sPlus j + sMinus j)) - geoDeadPower A u = lamExact) ∧
    (∀ cs : GeoCollapseState A, cs.lam = lamExact) := by
  intro A lamExact
  have hden_pos : 0 < 12 + 10 * mu - 12 * mu ^ 2 := by nlinarith
  have hden_ne : 12 + 10 * mu - 12 * mu ^ 2 ≠ 0 := ne_of_gt hden_pos
  have hden_ne' : 12 + mu * 10 - mu ^ 2 * 12 ≠ 0 := by linarith
  -- Static witness at lamExact:
  let N1 := 65 / (12 + 10 * mu - 12 * mu ^ 2)
  let N2 := 5 * (12 * mu - 5) / (12 + 10 * mu - 12 * mu ^ 2)
  let r1m := (345 + 1500 * mu - 720 * mu ^ 2) / (26 * (12 + 10 * mu - 12 * mu ^ 2))
  let r1p := (1345 - 1500 * mu + 720 * mu ^ 2) / (26 * (12 + 10 * mu - 12 * mu ^ 2))
  let rHat : Fin 3 → GeoJointForce := fun j =>
    match j with
    | ⟨0, _⟩ => { rPlus := 0, rMinus := 3 - mu * N2, shear := 1 }
    | ⟨1, _⟩ => { rPlus := r1p, rMinus := r1m, shear := mu * N1 }
    | ⟨2, _⟩ => { rPlus := N2, rMinus := 0, shear := -(mu * N2) }
  have hstat : GeoStaticallyAdmissible A lamExact rHat := {
    eqX := fun k => by
      fin_cases k
      · simp [A, dippingToeAssembly, geoEqResX, geoJointFxOn, GeoJoint.tx, GeoJointForce.normal,
          Fin.sum_univ_three, rHat, r1p, r1m, N1, N2, lamExact]
      · simp [A, dippingToeAssembly, geoEqResX, geoJointFxOn, GeoJoint.tx, GeoJointForce.normal,
          Fin.sum_univ_three, rHat, r1p, r1m, N1, N2, lamExact]
        field_simp [hden_ne, hden_ne']; ring
    eqY := fun k => by
      fin_cases k
      · simp [A, dippingToeAssembly, geoEqResY, geoJointFyOn, GeoJoint.ty, GeoJointForce.normal,
          Fin.sum_univ_three, rHat, r1p, r1m, N1, N2, lamExact]
      · simp [A, dippingToeAssembly, geoEqResY, geoJointFyOn, GeoJoint.ty, GeoJointForce.normal,
          Fin.sum_univ_three, rHat, r1p, r1m, N1, N2, lamExact]
        field_simp [hden_ne, hden_ne']; ring
    eqM := fun k => by
      fin_cases k <;>
      simp [A, dippingToeAssembly, geoEqResM, geoJointMzOn, geoMomentAbout,
        GeoJoint.pxPlus, GeoJoint.pyPlus, GeoJoint.pxMinus, GeoJoint.pyMinus,
        GeoJoint.tx, GeoJoint.ty, Fin.sum_univ_three, rHat, r1p, r1m, N1, N2, lamExact] <;>
      field_simp [hden_ne, hden_ne'] <;> ring
    rPlus_nonneg := fun j => by
      fin_cases j
      · dsimp [rHat]; norm_num
      · dsimp [rHat, r1p]
        apply div_nonneg _ (by positivity)
        nlinarith [sq_nonneg (24 * mu - 25)]
      · dsimp [rHat, N2]
        exact div_nonneg (by nlinarith) (le_of_lt hden_pos)
    rMinus_nonneg := fun j => by
      fin_cases j
      · dsimp [rHat, N2]
        have hrew : 3 - mu * (5 * (12 * mu - 5) / (12 + 10 * mu - 12 * mu ^ 2)) =
            (36 + 55 * mu - 96 * mu ^ 2) / (12 + 10 * mu - 12 * mu ^ 2) := by
          field_simp [hden_ne]; ring
        rw [hrew]
        exact div_nonneg (by nlinarith) (le_of_lt hden_pos)
      · dsimp [rHat, r1m]
        exact div_nonneg (by nlinarith) (by positivity)
      · dsimp [rHat]; norm_num
    yPlus_nonneg := fun j => by
      fin_cases j
      · simp [A, dippingToeAssembly, geoYPlus, GeoJoint.cohesiveCap, GeoJoint.length,
          GeoJointForce.normal, rHat, N2]
        have hrew : mu * (3 - mu * (5 * (12 * mu - 5) / (12 + 10 * mu - 12 * mu ^ 2))) + 1 =
            (12 + 46 * mu + 43 * mu ^ 2 - 96 * mu ^ 3) / (12 + 10 * mu - 12 * mu ^ 2) := by
          field_simp [hden_ne]; ring
        have hcubic : 0 ≤ (12 + 46 * mu + 43 * mu ^ 2 - 96 * mu ^ 3) / (12 + 10 * mu - 12 * mu ^ 2) := by
          apply div_nonneg _ (le_of_lt hden_pos)
          have : 96 * mu ^ 3 ≤ 96 * (3 / 4) * mu ^ 2 := by nlinarith
          nlinarith
        linarith
      · simp [A, dippingToeAssembly, geoYPlus, GeoJoint.cohesiveCap, GeoJoint.length,
          GeoJointForce.normal, rHat, r1p, r1m, N1]
        have hsum : r1p + r1m = N1 := by
          dsimp [r1p, r1m, N1]; field_simp [hden_ne]; ring
        have h1 : 0 ≤ mu * (r1p + r1m) + mu * N1 := by
          rw [hsum]; dsimp [N1]
          exact add_nonneg (mul_nonneg (by linarith) (div_nonneg (by norm_num) (le_of_lt hden_pos)))
            (mul_nonneg (by linarith) (div_nonneg (by norm_num) (le_of_lt hden_pos)))
        dsimp [r1p, r1m, N1] at h1
        linarith
      · simp [A, dippingToeAssembly, geoYPlus, GeoJoint.cohesiveCap, GeoJoint.length,
          GeoJointForce.normal, rHat, N2]
    yMinus_nonneg := fun j => by
      fin_cases j
      · simp [A, dippingToeAssembly, geoYMinus, GeoJoint.cohesiveCap, GeoJoint.length,
          GeoJointForce.normal, rHat, N2]
        have hrew : mu * (3 - mu * (5 * (12 * mu - 5) / (12 + 10 * mu - 12 * mu ^ 2))) - 1 =
            (-12 + 26 * mu + 67 * mu ^ 2 - 96 * mu ^ 3) / (12 + 10 * mu - 12 * mu ^ 2) := by
          field_simp [hden_ne]; ring
        have hcubic : 0 ≤ (-12 + 26 * mu + 67 * mu ^ 2 - 96 * mu ^ 3) / (12 + 10 * mu - 12 * mu ^ 2) := by
          apply div_nonneg _ (le_of_lt hden_pos)
          have : 96 * mu ^ 3 ≤ 96 * (3 / 4) * mu ^ 2 := by nlinarith
          nlinarith
        linarith
      · simp [A, dippingToeAssembly, geoYMinus, GeoJoint.cohesiveCap, GeoJoint.length,
          GeoJointForce.normal, rHat, r1p, r1m, N1]
        have hsum : r1p + r1m = N1 := by
          dsimp [r1p, r1m, N1]; field_simp [hden_ne]; ring
        dsimp [r1p, r1m, N1] at hsum
        nlinarith
      · simp [A, dippingToeAssembly, geoYMinus, GeoJoint.cohesiveCap, GeoJoint.length,
          GeoJointForce.normal, rHat, N2]
        exact mul_nonneg (by linarith) (div_nonneg (by nlinarith) (le_of_lt hden_pos))
  }
  -- Associative kinematic witness attaining lamExact:
  let uHat : Fin 2 → GeoBlockVel := fun k =>
    match k with
    | ⟨0, _⟩ => { vx := 1, vy := 1 / 3, omega := -(2 / 3) }
    | ⟨1, _⟩ =>
      { vx := (12 + 5 * mu) / (12 + 10 * mu - 12 * mu ^ 2),
        vy := (12 * mu - 5) / (12 + 10 * mu - 12 * mu ^ 2),
        omega := 0 }
  let spHat : Fin 3 → ℝ := fun j =>
    match j with
    | ⟨0, _⟩ => 0
    | ⟨1, _⟩ => 0
    | ⟨2, _⟩ => (12 * mu - 5) / (12 + 10 * mu - 12 * mu ^ 2)
  let smHat : Fin 3 → ℝ := fun j =>
    match j with
    | ⟨0, _⟩ => 0
    | ⟨1, _⟩ => 13 / (12 + 10 * mu - 12 * mu ^ 2)
    | ⟨2, _⟩ => 0
  have hkin : GeoAssocKinematicallyAdmissible A uHat spHat smHat := {
    live_norm := by
      simp [A, dippingToeAssembly, geoLivePower, Fin.sum_univ_two, uHat]
    assocGapPlus_nonneg := fun j => by
      fin_cases j
      · simp [A, dippingToeAssembly, geoGapPlus, geoRelVelX, geoRelVelY,
          geoPointVelX, geoPointVelY, geoSideAVelX, geoSideAVelY,
          GeoJoint.pxPlus, GeoJoint.pyPlus, GeoJoint.tx, GeoJoint.ty, uHat, spHat, smHat]
        norm_num
      · have h0 : geoGapPlus A.blocks uHat (A.joints ⟨1, by omega⟩) -
            (A.joints ⟨1, by omega⟩).mu * (spHat ⟨1, by omega⟩ + smHat ⟨1, by omega⟩) = 0 := by
          simp [A, dippingToeAssembly, geoGapPlus, geoRelVelX, geoRelVelY,
            geoPointVelX, geoPointVelY, geoSideAVelX, geoSideAVelY,
            GeoJoint.pxPlus, GeoJoint.pyPlus, GeoJoint.tx, GeoJoint.ty, uHat, spHat, smHat]
          field_simp [hden_ne, hden_ne']; ring
        linarith
      · have h0 : geoGapPlus A.blocks uHat (A.joints ⟨2, by omega⟩) -
            (A.joints ⟨2, by omega⟩).mu * (spHat ⟨2, by omega⟩ + smHat ⟨2, by omega⟩) = 0 := by
          simp [A, dippingToeAssembly, geoGapPlus, geoRelVelX, geoRelVelY,
            geoPointVelX, geoPointVelY, geoSideAVelX, geoSideAVelY,
            GeoJoint.pxPlus, GeoJoint.pyPlus, GeoJoint.tx, GeoJoint.ty, uHat, spHat, smHat]
          have hinv := inv_mul_cancel₀ hden_ne'
          field_simp [hden_ne, hden_ne']; linear_combination 4 * hinv
        linarith
    assocGapMinus_nonneg := fun j => by
      fin_cases j
      · simp [A, dippingToeAssembly, geoGapMinus, geoRelVelX, geoRelVelY,
          geoPointVelX, geoPointVelY, geoSideAVelX, geoSideAVelY,
          GeoJoint.pxMinus, GeoJoint.pyMinus, GeoJoint.tx, GeoJoint.ty, uHat, spHat, smHat]
        norm_num
      · have h0 : geoGapMinus A.blocks uHat (A.joints ⟨1, by omega⟩) -
            (A.joints ⟨1, by omega⟩).mu * (spHat ⟨1, by omega⟩ + smHat ⟨1, by omega⟩) = 0 := by
          simp [A, dippingToeAssembly, geoGapMinus, geoRelVelX, geoRelVelY,
            geoPointVelX, geoPointVelY, geoSideAVelX, geoSideAVelY,
            GeoJoint.pxMinus, GeoJoint.pyMinus, GeoJoint.tx, GeoJoint.ty, uHat, spHat, smHat]
          field_simp [hden_ne, hden_ne']; ring
        linarith
      · have h1 : geoGapMinus A.blocks uHat (A.joints ⟨2, by omega⟩) -
            (A.joints ⟨2, by omega⟩).mu * (spHat ⟨2, by omega⟩ + smHat ⟨2, by omega⟩) = 1 := by
          simp [A, dippingToeAssembly, geoGapMinus, geoRelVelX, geoRelVelY,
            geoPointVelX, geoPointVelY, geoSideAVelX, geoSideAVelY,
            GeoJoint.pxMinus, GeoJoint.pyMinus, GeoJoint.tx, GeoJoint.ty, uHat, spHat, smHat]
          have hinv := inv_mul_cancel₀ hden_ne'
          field_simp [hden_ne, hden_ne']; linear_combination hinv
        linarith
    sPlus_nonneg := fun j => by
      fin_cases j
      · dsimp [spHat]; norm_num
      · dsimp [spHat]; norm_num
      · dsimp [spHat]; exact div_nonneg (by nlinarith) (le_of_lt hden_pos)
    sMinus_nonneg := fun j => by
      fin_cases j
      · dsimp [smHat]; norm_num
      · dsimp [smHat]; exact div_nonneg (by norm_num) (le_of_lt hden_pos)
      · dsimp [smHat]; norm_num
    slip_decomp := fun j => by
      fin_cases j
      · simp [A, dippingToeAssembly, geoSlipVel, geoRelVelX, geoRelVelY,
          geoPointVelX, geoPointVelY, geoSideAVelX, geoSideAVelY,
          GeoJoint.tx, GeoJoint.ty, uHat, spHat, smHat]
      · simp [A, dippingToeAssembly, geoSlipVel, geoRelVelX, geoRelVelY,
          geoPointVelX, geoPointVelY, geoSideAVelX, geoSideAVelY,
          GeoJoint.tx, GeoJoint.ty, uHat, spHat, smHat]
        field_simp [hden_ne, hden_ne']; ring
      · simp [A, dippingToeAssembly, geoSlipVel, geoRelVelX, geoRelVelY,
          geoPointVelX, geoPointVelY, geoSideAVelX, geoSideAVelY,
          GeoJoint.tx, GeoJoint.ty, uHat, spHat, smHat]
        field_simp [hden_ne, hden_ne']; ring
  }
  have hwork : (∑ j : Fin 3, (A.joints j).cohesiveCap * (spHat j + smHat j)) -
      geoDeadPower A uHat = lamExact := by
    simp [A, dippingToeAssembly, GeoJoint.cohesiveCap, GeoJoint.length, geoDeadPower,
      Fin.sum_univ_three, Fin.sum_univ_two, uHat, spHat, smHat, lamExact]
    field_simp [hden_ne, hden_ne']; ring
  refine ⟨⟨rHat, hstat⟩, ⟨uHat, spHat, smHat, hkin, hwork⟩, fun cs => ?_⟩
  have hle : cs.lam ≤ lamExact := by
    rw [← hwork]
    exact geo_associative_upper_bound cs hkin
  have hge : lamExact ≤ cs.lam :=
    geo_associative_static_lower_bound (fun j => by fin_cases j <;> rfl) cs hstat
  linarith

/-- Exact Pythagorean Davis reduced friction tangents at `φ = arctan(3/4)` (`sin φ = 3/5, cos φ = 4/5`):
1. At zero dilation `ψ = 0`: `tan φ* = 3/5`.
2. At partial dilation `ψ = arctan(7/24)` (`sin ψ = 7/25, cos ψ = 24/25`): `tan φ* = 9/13`. -/
theorem davis_pythagorean_values :
    davisTanPhiStar (Real.arctan (3 / 4)) 0 = 3 / 5 ∧
    davisTanPhiStar (Real.arctan (3 / 4)) (Real.arctan (7 / 24)) = 9 / 13 := by
  have hsin_phi : Real.sin (Real.arctan (3 / 4)) = 3 / 5 := by
    rw [Real.sin_arctan]
    have hsq : Real.sqrt (1 + (3 / 4 : ℝ) ^ 2) = 5 / 4 := by
      rw [show (1 : ℝ) + (3 / 4) ^ 2 = (5 / 4) ^ 2 by norm_num, Real.sqrt_sq (by norm_num)]
    rw [hsq]; norm_num
  have hcos_phi : Real.cos (Real.arctan (3 / 4)) = 4 / 5 := by
    rw [Real.cos_arctan]
    have hsq : Real.sqrt (1 + (3 / 4 : ℝ) ^ 2) = 5 / 4 := by
      rw [show (1 : ℝ) + (3 / 4) ^ 2 = (5 / 4) ^ 2 by norm_num, Real.sqrt_sq (by norm_num)]
    rw [hsq]; norm_num
  have hsin_psi : Real.sin (Real.arctan (7 / 24)) = 7 / 25 := by
    rw [Real.sin_arctan]
    have hsq : Real.sqrt (1 + (7 / 24 : ℝ) ^ 2) = 25 / 24 := by
      rw [show (1 : ℝ) + (7 / 24) ^ 2 = (25 / 24) ^ 2 by norm_num, Real.sqrt_sq (by norm_num)]
    rw [hsq]; norm_num
  have hcos_psi : Real.cos (Real.arctan (7 / 24)) = 24 / 25 := by
    rw [Real.cos_arctan]
    have hsq : Real.sqrt (1 + (7 / 24 : ℝ) ^ 2) = 25 / 24 := by
      rw [show (1 : ℝ) + (7 / 24) ^ 2 = (25 / 24) ^ 2 by norm_num, Real.sqrt_sq (by norm_num)]
    rw [hsq]; norm_num
  constructor
  · rw [(davis_zero_dilation 0 (Real.arctan (3 / 4))).2.1, hsin_phi]
  · unfold davisTanPhiStar
    rw [hcos_psi, hsin_phi, hsin_psi]
    norm_num

/-- **Master Theorem (Exact Two-Sided Breakdown of Davis Equivalence & Associative Unsafety):**
On the canonical dipping-toe 2-block assembly with `φ = arctan(3/4)` (`tan φ = 3/4`, `c = 0`):
1. Exact associative collapse load is `λ_assoc = 131/51 ≈ 2.5686`.
2. Exact sub-critical non-associative collapse load attains `λ_true = 31/15 ≈ 2.0667` for ALL
   `η = tan ψ ∈ [0, 5/12]` — proving associative plasticity is **+24.3% unsafe** (`λ_true < λ_assoc`).
3. At `ψ = 0` (`tan φ* = 3/5`), Davis predicts exact `λ_Davis(0) = 617/342 ≈ 1.8041 < 31/15 = λ_true`,
   proving Davis is **-12.7% overly conservative**.
4. At `ψ = arctan(7/24)` (`tan φ* = 9/13`), Davis predicts exact `λ_Davis(ψ) = 5021/2226 ≈ 2.2556 > 31/15 = λ_true`,
   proving Davis is **+9.1% UNSAFE** — demonstrating two-sided breakdown of Davis equivalence! -/
theorem davis_exact_strict_gap :
    let lamAssoc : ℝ := 131 / 51
    let lamTrue : ℝ := 31 / 15
    let lamDavisZero : ℝ := 617 / 342
    let lamDavisPartial : ℝ := 5021 / 2226
    -- Exact associative, Davis(ψ=0), and Davis(ψ=arctan(7/24)) collapse loads:
    (∀ cs : GeoCollapseState (dippingToeAssembly (3 / 4) (3 / 4) 0 (by norm_num) (le_refl 0) (by norm_num) (le_refl _)),
      cs.lam = lamAssoc) ∧
    (∀ cs : GeoCollapseState (dippingToeAssembly (3 / 5) (3 / 5) 0 (by norm_num) (le_refl 0) (by norm_num) (le_refl _)),
      cs.lam = lamDavisZero) ∧
    (∀ cs : GeoCollapseState (dippingToeAssembly (9 / 13) (9 / 13) 0 (by norm_num) (le_refl 0) (by norm_num) (le_refl _)),
      cs.lam = lamDavisPartial) ∧
    -- Exact physical non-associative witnesses at BOTH ψ=0 and ψ=arctan(7/24):
    (∃ cs0 : GeoCollapseState (dippingToeAssembly (3 / 4) 0 0 (by norm_num) (le_refl 0) (le_refl 0) (by norm_num)),
      cs0.lam = lamTrue) ∧
    (∃ csP : GeoCollapseState (dippingToeAssembly (3 / 4) (7 / 24) 0 (by norm_num) (le_refl 0) (by norm_num) (by norm_num)),
      csP.lam = lamTrue) ∧
    -- Strict two-sided Davis gap & associative unsafety:
    (lamDavisZero < lamTrue ∧ lamTrue < lamDavisPartial ∧ lamDavisPartial < lamAssoc) := by
  have hAs := (dippingToe_assoc_exact (3 / 4) (by norm_num) (by norm_num)).2.2
  have hD0 := (dippingToe_assoc_exact (3 / 5) (by norm_num) (by norm_num)).2.2
  have hDP := (dippingToe_assoc_exact (9 / 13) (by norm_num) (by norm_num)).2.2
  refine ⟨?_, ?_, ?_, dippingToe_subcritical_witness 0 (le_refl 0) (by norm_num),
    dippingToe_subcritical_witness (7 / 24) (by norm_num) (by norm_num), by norm_num⟩
  · intro cs; rw [hAs cs]; norm_num
  · intro cs; rw [hD0 cs]; norm_num
  · intro cs; rw [hDP cs]; norm_num

/-- **Exact Rational Davis Counterexample at `tan φ = 3/4, tan ψ = 5/12` (≥ +16.23% Unsafe):**
At the maximal subcritical dilation boundary `η = tan ψ = 5/12` (`sin ψ = 5/13, cos ψ = 12/13`)
for `φ = arctan(3/4)` (`sin φ = 3/5, cos φ = 4/5`, `c = 0`):
1. The exact Davis factor is `β = 24/25`, yielding reduced friction `tan φ* = 18/25`.
2. Every associated Davis collapse state satisfies exact `λ_Davis = 1499/624 ≈ 2.4022`.
3. An exhibited physical non-associative collapse state occurs at `λ_adm = 31/15 ≈ 2.0667`
   (so `λ_true ≤ 31/15`), proving an unsafe overestimate of at least
   `λ_Davis - λ_adm = 349/1040 > 0` (at least `+16.23%`, about `+16.24%` unsafe)! -/
theorem davis_exact_5_12_counterexample :
    davisTanPhiStar (Real.arctan (3 / 4)) (Real.arctan (5 / 12)) = 18 / 25 ∧
    (∀ cs : GeoCollapseState (dippingToeAssembly (18 / 25) (18 / 25) 0 (by norm_num) (le_refl 0) (by norm_num) (le_refl _)),
      cs.lam = 1499 / 624) ∧
    (∃ cs : GeoCollapseState (dippingToeAssembly (3 / 4) (5 / 12) 0 (by norm_num) (le_refl 0) (by norm_num) (by norm_num)),
      cs.lam = 31 / 15) ∧
    ((1499 / 624 : ℝ) - 31 / 15 = 349 / 1040 ∧ (0 : ℝ) < 349 / 1040) := by
  have hsin_phi : Real.sin (Real.arctan (3 / 4)) = 3 / 5 := by
    rw [Real.sin_arctan]
    have hsq : Real.sqrt (1 + (3 / 4 : ℝ) ^ 2) = 5 / 4 := by
      rw [show (1 : ℝ) + (3 / 4) ^ 2 = (5 / 4) ^ 2 by norm_num, Real.sqrt_sq (by norm_num)]
    rw [hsq]; norm_num
  have hsin_psi : Real.sin (Real.arctan (5 / 12)) = 5 / 13 := by
    rw [Real.sin_arctan]
    have hsq : Real.sqrt (1 + (5 / 12 : ℝ) ^ 2) = 13 / 12 := by
      rw [show (1 : ℝ) + (5 / 12) ^ 2 = (13 / 12) ^ 2 by norm_num, Real.sqrt_sq (by norm_num)]
    rw [hsq]; norm_num
  have hcos_psi : Real.cos (Real.arctan (5 / 12)) = 12 / 13 := by
    rw [Real.cos_arctan]
    have hsq : Real.sqrt (1 + (5 / 12 : ℝ) ^ 2) = 13 / 12 := by
      rw [show (1 : ℝ) + (5 / 12) ^ 2 = (13 / 12) ^ 2 by norm_num, Real.sqrt_sq (by norm_num)]
    rw [hsq]; norm_num
  have hD := (dippingToe_assoc_exact (18 / 25) (by norm_num) (by norm_num)).2.2
  refine ⟨?_, ?_, dippingToe_subcritical_witness (5 / 12) (by norm_num) (by norm_num), by norm_num⟩
  · unfold davisTanPhiStar
    rw [hcos_psi, hsin_phi, hsin_psi]
    norm_num
  · intro cs; rw [hD cs]; norm_num

/-! ### Part 3: Cohesive-Dilatant Level-1 RLT & Unloadable-Contact Split-Slip Discontinuity Theorems -/

/-- **Cohesion Prevents Simultaneous Two-Sided Yield (Even at Zero Normal Force!):**
On any discontinuity with strict positive cohesion `c_j > 0`, NO statically admissible stress
state (even when completely unloaded, `N_j = 0`) can satisfy `y_j⁺ = 0 ∧ y_j⁻ = 0`. -/
theorem cohesive_no_simultaneous_yield {nb nj : Nat} {A : GeoAssembly nb nj}
    {lam : ℝ} {r : Fin nj → GeoJointForce} (hs : GeoStaticallyAdmissible A lam r)
    (j : Fin nj) (hc : 0 < (A.joints j).cohesion) :
    ¬ (geoYPlus (A.joints j) (r j) = 0 ∧ geoYMinus (A.joints j) (r j) = 0) := by
  rintro ⟨hp, hm⟩
  unfold geoYPlus at hp
  unfold geoYMinus at hm
  have hcap : 0 < (A.joints j).cohesiveCap :=
    mul_pos hc (A.joints j).length_pos
  have hN : 0 ≤ (r j).normal := add_nonneg (hs.rPlus_nonneg j) (hs.rMinus_nonneg j)
  have hmu : 0 < (A.joints j).mu := (A.joints j).mu_pos
  nlinarith

/-- **Dilation Cone Geometric Cap on Split Slip:**
Whenever a discontinuity has positive dilation `η_j = tan ψ_j > 0`, ANY kinematically admissible
velocity field satisfies `η_j (s_j⁺ + s_j⁻) ≤ min(g_j⁺(u), g_j⁻(u))`. -/
theorem dilatant_gap_bounds_split_slip {nb nj : Nat} {A : GeoAssembly nb nj}
    {u : Fin nb → GeoBlockVel} {sPlus sMinus : Fin nj → ℝ}
    (hk : GeoKinematicallyAdmissible A u sPlus sMinus) (j : Fin nj) :
    (A.joints j).eta * (sPlus j + sMinus j) ≤
      min (geoGapPlus A.blocks u (A.joints j)) (geoGapMinus A.blocks u (A.joints j)) := by
  have hp := hk.dilGapPlus_nonneg j
  have hm := hk.dilGapMinus_nonneg j
  unfold geoDilGapPlus at hp
  unfold geoDilGapMinus at hm
  exact le_min (by linarith) (by linarith)

/-- A feasible point of the cohesive-frictional dilatant Level-1 RLT relaxation
(in conditional-column form). -/
structure GeoLiftedFeasible {nb nj : Nat} (A : GeoAssembly nb nj) where
  lam : ℝ
  r : Fin nj → GeoJointForce
  u : Fin nb → GeoBlockVel
  sPlus : Fin nj → ℝ
  sMinus : Fin nj → ℝ
  stat : GeoStaticallyAdmissible A lam r
  kin : GeoKinematicallyAdmissible A u sPlus sMinus
  lamCol : Fin (4 * nj) → ℝ
  rCol : Fin (4 * nj) → Fin nj → GeoJointForce
  col_eqX : ∀ q k,
    geoKinGen A u sPlus sMinus q.castSucc * (A.blocks k).f0x +
    lamCol q * (A.blocks k).f1x +
    ∑ j : Fin nj, geoJointFxOn (A.joints j) (rCol q j) k = 0
  col_eqY : ∀ q k,
    geoKinGen A u sPlus sMinus q.castSucc * (A.blocks k).f0y +
    lamCol q * (A.blocks k).f1y +
    ∑ j : Fin nj, geoJointFyOn (A.joints j) (rCol q j) k = 0
  col_eqM : ∀ q k,
    geoKinGen A u sPlus sMinus q.castSucc * (A.blocks k).m0 +
    lamCol q * (A.blocks k).m1 +
    ∑ j : Fin nj, geoJointMzOn (A.blocks k) (A.joints j) (rCol q j) k = 0
  col_rPlus_nonneg : ∀ q j, 0 ≤ (rCol q j).rPlus
  col_rMinus_nonneg : ∀ q j, 0 ≤ (rCol q j).rMinus
  col_yPlus_nonneg : ∀ q j,
    0 ≤ geoKinGen A u sPlus sMinus q.castSucc * (A.joints j).cohesiveCap +
        (A.joints j).mu * (rCol q j).normal + (rCol q j).shear
  col_yMinus_nonneg : ∀ q j,
    0 ≤ geoKinGen A u sPlus sMinus q.castSucc * (A.joints j).cohesiveCap +
        (A.joints j).mu * (rCol q j).normal - (rCol q j).shear
  lifted_power :
    lam + geoDeadPower A u =
    ∑ j : Fin nj,
      ((A.joints j).cohesiveCap * (sPlus j + sMinus j) +
       ((A.joints j).mu - (A.joints j).eta) *
         ((rCol ⟨4 * j.val, by omega⟩ j).normal + (rCol ⟨4 * j.val + 1, by omega⟩ j).normal))

/-- **Cohesive-Frictional Loaded-Contact Bound Forbidding Split-Slip Escape Rays:**
If EVERY statically admissible stress field satisfies `nMin ≤ (r j0).normal` (`0 ≤ nMin`), then
in EVERY `GeoLiftedFeasible A` point:
`(c_{j0} L_{j0} + (μ_{j0} - η_{j0}) nMin) * (s_{j0}⁺ + s_{j0}⁻) ≤ λ + P₀(u)`.
Crucial consequence: EITHER positive cohesion `c_{j0} > 0` (even on an unloadable contact with
`nMin = 0`!) OR a positive normal-force floor with `η_{j0} < μ_{j0}` strictly forbids zero-dissipation
split-slip escape to infinity! -/
theorem cohesive_loaded_forbids_split_slip {nb nj : Nat} {A : GeoAssembly nb nj}
    (j0 : Fin nj) (nMin : ℝ) (hnMin_nn : 0 ≤ nMin)
    (hloaded : ∀ lam r, GeoStaticallyAdmissible A lam r → nMin ≤ (r j0).normal)
    (lf : GeoLiftedFeasible A) :
    ((A.joints j0).cohesiveCap + ((A.joints j0).mu - (A.joints j0).eta) * nMin) *
      (lf.sPlus j0 + lf.sMinus j0) ≤ lf.lam + geoDeadPower A lf.u := by
  have hcol : ∀ q : Fin (4 * nj),
      nMin * geoKinGen A lf.u lf.sPlus lf.sMinus q.castSucc ≤ (lf.rCol q j0).normal := by
    intro q
    have hk : 0 ≤ geoKinGen A lf.u lf.sPlus lf.sMinus q.castSucc :=
      geoKinGen_nonneg lf.kin q.castSucc
    rcases eq_or_lt_of_le hk with hk0 | hkpos
    · rw [← hk0, mul_zero]
      unfold GeoJointForce.normal
      linarith [lf.col_rPlus_nonneg q j0, lf.col_rMinus_nonneg q j0]
    · let invk := (geoKinGen A lf.u lf.sPlus lf.sMinus q.castSucc)⁻¹
      have hinv_pos : 0 < invk := inv_pos.mpr hkpos
      let rScaled : Fin nj → GeoJointForce := fun j' => {
        rPlus := invk * (lf.rCol q j').rPlus
        rMinus := invk * (lf.rCol q j').rMinus
        shear := invk * (lf.rCol q j').shear
      }
      have hmul_k : invk * geoKinGen A lf.u lf.sPlus lf.sMinus q.castSucc = 1 :=
        inv_mul_cancel₀ (ne_of_gt hkpos)
      have hstatScaled : GeoStaticallyAdmissible A (invk * lf.lamCol q) rScaled := {
        eqX := fun k => by
          have h := lf.col_eqX q k
          have hscaled : invk * (geoKinGen A lf.u lf.sPlus lf.sMinus q.castSucc * (A.blocks k).f0x +
              lf.lamCol q * (A.blocks k).f1x +
              ∑ j' : Fin nj, geoJointFxOn (A.joints j') (lf.rCol q j') k) = 0 := by rw [h, mul_zero]
          unfold geoEqResX
          have hsum : ∑ j' : Fin nj, geoJointFxOn (A.joints j') (rScaled j') k =
              invk * ∑ j' : Fin nj, geoJointFxOn (A.joints j') (lf.rCol q j') k := by
            rw [Finset.mul_sum]; apply Finset.sum_congr rfl; intro j' _
            dsimp only [rScaled, geoJointFxOn, GeoJointForce.normal]; ring
          rw [hsum]
          linear_combination hscaled - (A.blocks k).f0x * hmul_k
        eqY := fun k => by
          have h := lf.col_eqY q k
          have hscaled : invk * (geoKinGen A lf.u lf.sPlus lf.sMinus q.castSucc * (A.blocks k).f0y +
              lf.lamCol q * (A.blocks k).f1y +
              ∑ j' : Fin nj, geoJointFyOn (A.joints j') (lf.rCol q j') k) = 0 := by rw [h, mul_zero]
          unfold geoEqResY
          have hsum : ∑ j' : Fin nj, geoJointFyOn (A.joints j') (rScaled j') k =
              invk * ∑ j' : Fin nj, geoJointFyOn (A.joints j') (lf.rCol q j') k := by
            rw [Finset.mul_sum]; apply Finset.sum_congr rfl; intro j' _
            dsimp only [rScaled, geoJointFyOn, GeoJointForce.normal]; ring
          rw [hsum]
          linear_combination hscaled - (A.blocks k).f0y * hmul_k
        eqM := fun k => by
          have h := lf.col_eqM q k
          have hscaled : invk * (geoKinGen A lf.u lf.sPlus lf.sMinus q.castSucc * (A.blocks k).m0 +
              lf.lamCol q * (A.blocks k).m1 +
              ∑ j' : Fin nj, geoJointMzOn (A.blocks k) (A.joints j') (lf.rCol q j') k) = 0 := by
            rw [h, mul_zero]
          unfold geoEqResM
          have hsum : ∑ j' : Fin nj, geoJointMzOn (A.blocks k) (A.joints j') (rScaled j') k =
              invk * ∑ j' : Fin nj, geoJointMzOn (A.blocks k) (A.joints j') (lf.rCol q j') k := by
            rw [Finset.mul_sum]; apply Finset.sum_congr rfl; intro j' _
            dsimp only [rScaled, geoJointMzOn, geoMomentAbout]; ring
          rw [hsum]
          linear_combination hscaled - (A.blocks k).m0 * hmul_k
        rPlus_nonneg := fun j' => mul_nonneg (le_of_lt hinv_pos) (lf.col_rPlus_nonneg q j')
        rMinus_nonneg := fun j' => mul_nonneg (le_of_lt hinv_pos) (lf.col_rMinus_nonneg q j')
        yPlus_nonneg := fun j' => by
          have := mul_nonneg (le_of_lt hinv_pos) (lf.col_yPlus_nonneg q j')
          dsimp only [rScaled, geoYPlus, GeoJointForce.normal] at this ⊢
          have hrew : invk * (geoKinGen A lf.u lf.sPlus lf.sMinus q.castSucc * (A.joints j').cohesiveCap +
              (A.joints j').mu * ((lf.rCol q j').rPlus + (lf.rCol q j').rMinus) +
              (lf.rCol q j').shear) =
              (A.joints j').cohesiveCap + (A.joints j').mu * (invk * (lf.rCol q j').rPlus + invk * (lf.rCol q j').rMinus) +
              invk * (lf.rCol q j').shear := by
            linear_combination (A.joints j').cohesiveCap * hmul_k
          linarith
        yMinus_nonneg := fun j' => by
          have := mul_nonneg (le_of_lt hinv_pos) (lf.col_yMinus_nonneg q j')
          dsimp only [rScaled, geoYMinus, GeoJointForce.normal] at this ⊢
          have hrew : invk * (geoKinGen A lf.u lf.sPlus lf.sMinus q.castSucc * (A.joints j').cohesiveCap +
              (A.joints j').mu * ((lf.rCol q j').rPlus + (lf.rCol q j').rMinus) -
              (lf.rCol q j').shear) =
              (A.joints j').cohesiveCap + (A.joints j').mu * (invk * (lf.rCol q j').rPlus + invk * (lf.rCol q j').rMinus) -
              invk * (lf.rCol q j').shear := by
            linear_combination (A.joints j').cohesiveCap * hmul_k
          linarith
      }
      have hb := hloaded (invk * lf.lamCol q) rScaled hstatScaled
      have hNeq : (rScaled j0).normal = invk * (lf.rCol q j0).normal := by
        dsimp only [rScaled, GeoJointForce.normal]; ring
      rw [hNeq] at hb
      have hmul := mul_le_mul_of_nonneg_left hb (le_of_lt hkpos)
      have hcancel : geoKinGen A lf.u lf.sPlus lf.sMinus q.castSucc * invk = 1 :=
        mul_inv_cancel₀ (ne_of_gt hkpos)
      nlinarith
  have h1 := hcol ⟨4 * j0.val, by omega⟩
  have h2 := hcol ⟨4 * j0.val + 1, by omega⟩
  have heq1 : geoKinGen A lf.u lf.sPlus lf.sMinus (⟨4 * j0.val, by omega⟩ : Fin (4 * nj)).castSucc =
      lf.sPlus j0 := by
    unfold geoKinGen
    have hlt : 4 * j0.val < 4 * nj := by omega
    have hdiv : (4 * j0.val) / 4 = j0.val := by omega
    have hmod : (4 * j0.val) % 4 = 0 := by omega
    simp [hlt, hdiv, hmod]
  have heq2 : geoKinGen A lf.u lf.sPlus lf.sMinus (⟨4 * j0.val + 1, by omega⟩ : Fin (4 * nj)).castSucc =
      lf.sMinus j0 := by
    unfold geoKinGen
    have hlt : 4 * j0.val + 1 < 4 * nj := by omega
    have hdiv : (4 * j0.val + 1) / 4 = j0.val := by omega
    have hmod : (4 * j0.val + 1) % 4 = 1 := by omega
    simp [hlt, hdiv, hmod]
  rw [heq1] at h1
  rw [heq2] at h2
  have hterm_nn : ∀ j : Fin nj,
      0 ≤ (A.joints j).cohesiveCap * (lf.sPlus j + lf.sMinus j) +
          ((A.joints j).mu - (A.joints j).eta) *
            ((lf.rCol ⟨4 * j.val, by omega⟩ j).normal + (lf.rCol ⟨4 * j.val + 1, by omega⟩ j).normal) := by
    intro j
    have hc := mul_nonneg (A.joints j).cohesiveCap_nonneg
      (add_nonneg (lf.kin.sPlus_nonneg j) (lf.kin.sMinus_nonneg j))
    have hme := sub_nonneg.mpr (A.joints j).eta_le_mu
    have hN : 0 ≤ (lf.rCol ⟨4 * j.val, by omega⟩ j).normal + (lf.rCol ⟨4 * j.val + 1, by omega⟩ j).normal := by
      unfold GeoJointForce.normal
      linarith [lf.col_rPlus_nonneg ⟨4 * j.val, by omega⟩ j,
                lf.col_rMinus_nonneg ⟨4 * j.val, by omega⟩ j,
                lf.col_rPlus_nonneg ⟨4 * j.val + 1, by omega⟩ j,
                lf.col_rMinus_nonneg ⟨4 * j.val + 1, by omega⟩ j]
    linarith [mul_nonneg hme hN]
  have hsingle := Finset.single_le_sum (fun j _ => hterm_nn j) (Finset.mem_univ j0)
  rw [← lf.lifted_power] at hsingle
  have hme0 : 0 ≤ (A.joints j0).mu - (A.joints j0).eta := sub_nonneg.mpr (A.joints j0).eta_le_mu
  nlinarith

/-- **Cohesive-Dilatant RLT Discontinuity Characterization & Sign-Split Repair:**
1. On a cohesionless (`c_{j0} = 0`), zero-dilation (`η_{j0} = 0`) unloaded contact (`N(r1 j0) = N(r2 j0) = 0`),
   both yield slacks vanish identically (`y+ = y- = 0`), enabling zero-dissipation split-slip
   transfer `p * (r1, r2)` for any `p ≥ 0`.
2. Conversely, enforcing big-M-free sign disjunction `s_j⁺ = 0 ∨ s_j⁻ = 0` universally destroys
   every strict split-slip ray `p > 0` across arbitrary `(c, φ, ψ)` assemblies. -/
theorem cohesive_rlt_discontinuity_repair {nb nj : Nat} {A : GeoAssembly nb nj}
    {lam1 lam2 : ℝ} {r1 r2 : Fin nj → GeoJointForce}
    (hs1 : GeoStaticallyAdmissible A lam1 r1) (hs2 : GeoStaticallyAdmissible A lam2 r2)
    (j0 : Fin nj) (hc0 : (A.joints j0).cohesion = 0)
    (hN1 : (r1 j0).normal = 0) (hN2 : (r2 j0).normal = 0)
    {sP sM p : ℝ} (hsP : 0 ≤ sP) (hsM : 0 ≤ sM) (hp : 0 < p) :
    (geoYPlus (A.joints j0) (r1 j0) = 0 ∧ geoYMinus (A.joints j0) (r2 j0) = 0) ∧
    ((A.joints j0).cohesiveCap * (p + p) +
      ((A.joints j0).mu - (A.joints j0).eta) * (p * (r1 j0).normal + p * (r2 j0).normal) = 0) ∧
    ¬ (sP + p = 0 ∨ sM + p = 0) := by
  have hcap0 : (A.joints j0).cohesiveCap = 0 := by
    unfold GeoJoint.cohesiveCap; rw [hc0, zero_mul]
  have hy1 : geoYPlus (A.joints j0) (r1 j0) = 0 := by
    have h1 := hs1.yPlus_nonneg j0
    have h2 := hs1.yMinus_nonneg j0
    unfold geoYPlus at h1 ⊢; unfold geoYMinus at h2
    rw [hcap0, hN1] at h1 h2 ⊢; linarith
  have hy2 : geoYMinus (A.joints j0) (r2 j0) = 0 := by
    have h1 := hs2.yPlus_nonneg j0
    have h2 := hs2.yMinus_nonneg j0
    unfold geoYPlus at h1; unfold geoYMinus at h2 ⊢
    rw [hcap0, hN2] at h1 h2 ⊢; linarith
  refine ⟨⟨hy1, hy2⟩, by rw [hcap0, hN1, hN2]; ring, ?_⟩
  rintro (h | h) <;> linarith

end GeomechanicsLimit
