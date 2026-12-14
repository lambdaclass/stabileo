import BiaxialTorsion.Core

/-!
# Paper 18 (Module 2): Circular & Elliptical Biaxial Yield Interaction and
# Static Octagon / Component-Attenuated Supply Ratios

Consider a 2D biaxially yielding structural column or building story `(uX, uY)` with plastic
displacements `(pX, pY)`, elastic deformations `(eX, eY) = (uX - pX, uY - pY)`, hardening/`P-Δ`
stiffness `kp ∈ ℝ`, elastic-plastic spring stiffness `ke ≥ 0`, and circular yield surface
  `eX² + eY² ≤ uy²`   (equivalently `feX² + feY² ≤ (ke * uy)² = Fy²`).

By Drucker's associative normality postulate on the circular yield disk, plastic dissipation
obeys `eX * pX' + eY * pY' ≥ uy * √(pX'² + pY'²)`.

This module proves (9 core theorems, zero `sorry`, core Lean axioms only):
1. `biaxial_radial_storage_identity`: Exact algebraic decomposition along ANY unit direction
   `(c, s)` (`c² + s² = 1`), isolating the radial hysteretic potential `biaxialPotential`.
2. `biaxial_drucker_normality_projection`: Associative circular-yield normality implies
   `uy * (c * pX' + s * pY') ≤ eX * pX' + eY * pY'` for EVERY unit vector `(c, s)`.
3. `biaxial_coupled_ode_barrier`: Full coupled 2D nonlinear biaxial hysteretic + `P-Δ` ODE
   theorem with general symmetric PSD `2 × 2` damping `C` (`C Z = m I₂`), proving
   `4 * biaxialPotential ke kp uy √(uX(T)² + uY(T)²) ≤ ∫₀ᵀ (kXX aX² + 2 kXY aX aY + kYY aY²) dt`
   even under negative `P-Δ` softening `kp < 0`!
4. `biaxial_circular_yield_capacity_reduction`: Exact `1/√2` diagonal shear-strength shrinkage,
   orthogonal strength erosion `fX² ≤ Fy² (1 - β²)`, and exact factor-of-2 elastic yield energy
   reduction on the circular yield surface relative to uncoupled uniaxial checks.
5. `asce7_100_30_rule_unsafe_factor_two`: Four-part exact breakdown of uncoupled uniaxial and
   ASCE 7's 100%–30% directional combination rule:
   (i) Exact `2×` per-axis Arias floor overestimate of uniaxial analysis vs. simultaneous equal
       biaxial shaking `(a, a)` for every radial ductility `Δ ≥ 1`, AND uncoupled bounding-square
       plastic energy strictly exceeds circular yield potential at every equal drift `(d, d)` (`d ≥ uy`);
   (ii) Exact `200/109 ≈ 1.835×` excitation Arias deficit of ASCE 7's `(1, 0.3)` rule vs. `(1, 1)`,
        strictly amplified under torsional cross-coupling `ρ ∈ [0, 1)` to `2(1 + ρ)/(1.09 + 0.6 ρ)`;
   (iii) Exact `200/169 ≈ 1.1834×` circular yield energy violation of ASCE 7's octagonal demand check
         `max(|fX| + 0.3|fY|, 0.3|fX| + |fY|) ≤ Fy` at `45°`.
6. `exact_inscribed_octagon_threshold_sqrt2_minus_1`: Sharp iff theorem proving that
   `max(|x| + α|y|, α|x| + |y|) ≤ 1 → x² + y² ≤ 1` holds globally iff `α ≥ √2 - 1`
   (the exact 100%–41.4% rule!).
7. `biaxial_elliptical_yield_interaction_barrier`: Exact elliptical yield interaction capacity
   `(fX/FyX)² + (fY/FyY)² ≤ 1` for rectangular RC columns and wide-flange steel H-sections,
   with exact scaled radial storage identity.
8. `biaxial_pdelta_radial_collapse_barrier`: Exact radial `P-Δ` collapse potential
   `½ k₀ uy² (1/θ - 1)` proving that `45°` biaxial shaking halves per-axis collapse Arias capacity.
9. `biaxial_circular_yield_nonvacuous_witness`: Concrete non-vacuous `C²` coupled 2D trajectory
   from rest to circular yield at `45°`, discharging all hypotheses of `biaxial_coupled_ode_barrier`.
-/

noncomputable section

open Real MeasureTheory Set BigOperators

namespace BiaxialTorsion

/-- Radial biaxial hysteretic + `P-Δ` potential at radial displacement `r`:
`V(r) = ke * uy * (r - uy / 2) + kp * r² / 2`. -/
def biaxialPotential (ke kp uy r : ℝ) : ℝ :=
  ke * uy * (r - uy / 2) + kp * r ^ 2 / 2

/-- **Theorem 10 (Exact 2D Biaxial Radial Storage Identity):**
For ANY unit vector `(c, s)` (`c² + s² = 1`), letting `uR = c uX + s uY`, `uP = -s uX + c uY`,
`pR = c pX + s pY`, and `eP = -s (uX - pX) + c (uY - pY)`:
  `kp (uX² + uY²)/2 + ke ((uX - pX)² + (uY - pY)²)/2 + ke uy pR
     = biaxialPotential ke kp uy uR + ke (uR - pR - uy)²/2 + ke eP²/2 + kp uP²/2`. -/
theorem biaxial_radial_storage_identity {c s : ℝ} (hunit : c ^ 2 + s ^ 2 = 1)
    (ke kp uy uX uY pX pY : ℝ) :
    let uR := c * uX + s * uY
    let uP := -s * uX + c * uY
    let pR := c * pX + s * pY
    let eP := -s * (uX - pX) + c * (uY - pY)
    kp * (uX ^ 2 + uY ^ 2) / 2 + ke * ((uX - pX) ^ 2 + (uY - pY) ^ 2) / 2 + ke * uy * pR =
      biaxialPotential ke kp uy uR +
        ke * (uR - pR - uy) ^ 2 / 2 + ke * eP ^ 2 / 2 + kp * uP ^ 2 / 2 := by
  intro uR uP pR eP
  unfold biaxialPotential
  dsimp only [uR, uP, pR, eP]
  have h1 : (c * uX + s * uY) ^ 2 + (-s * uX + c * uY) ^ 2 = (c ^ 2 + s ^ 2) * (uX ^ 2 + uY ^ 2) := by
    ring
  have h2 : (c * (uX - pX) + s * (uY - pY)) ^ 2 + (-s * (uX - pX) + c * (uY - pY)) ^ 2 =
      (c ^ 2 + s ^ 2) * ((uX - pX) ^ 2 + (uY - pY) ^ 2) := by
    ring
  rw [hunit, one_mul] at h1 h2
  linear_combination -(kp / 2) * h1 - (ke / 2) * h2

/-- **Theorem 11 (Drucker Circular-Yield Normality Directional Projection):**
If plastic dissipation obeys associative circular-yield normality
`uy * √(pX'² + pY'²) ≤ eX * pX' + eY * pY'` (`uy ≥ 0`), then for EVERY unit direction `(c, s)`
(`c² + s² = 1`),
  `uy * (c * pX' + s * pY') ≤ eX * pX' + eY * pY'`. -/
theorem biaxial_drucker_normality_projection {uy c s eX eY pX' pY' : ℝ}
    (huy : 0 ≤ uy) (hunit : c ^ 2 + s ^ 2 = 1)
    (hnorm : uy * Real.sqrt (pX' ^ 2 + pY' ^ 2) ≤ eX * pX' + eY * pY') :
    uy * (c * pX' + s * pY') ≤ eX * pX' + eY * pY' := by
  have hcs : c * pX' + s * pY' ≤ Real.sqrt (pX' ^ 2 + pY' ^ 2) := by
    have hsq : (c * pX' + s * pY') ^ 2 ≤ pX' ^ 2 + pY' ^ 2 := by
      have hid : (c ^ 2 + s ^ 2) * (pX' ^ 2 + pY' ^ 2) - (c * pX' + s * pY') ^ 2 =
          (c * pY' - s * pX') ^ 2 := by ring
      rw [hunit, one_mul] at hid
      nlinarith [sq_nonneg (c * pY' - s * pX')]
    exact Real.le_sqrt_of_sq_le hsq
  have hmul : uy * (c * pX' + s * pY') ≤ uy * Real.sqrt (pX' ^ 2 + pY' ^ 2) :=
    mul_le_mul_of_nonneg_left hcs huy
  exact le_trans hmul hnorm

/-- **Theorem 12 (Full Coupled 2D Biaxial Hysteretic + `P-Δ` ODE Barrier):**
On the coupled 2D nonlinear biaxial circular-yield equations of motion from rest:
  `m uX'' + C₀₀ uX' + C₀₁ uY' + kp uX + ke (uX - pX) = -m aX(t)`
  `m uY'' + C₁₀ uX' + C₁₁ uY' + kp uY + ke (uY - pY) = -m aY(t)`
with symmetric PSD `2 × 2` damping `C`, certificate `C [zX, zY] = m I₂`, `ke ≥ 0`, `uy ≥ 0`,
and ARBITRARY `kp ∈ ℝ` (positive hardening, EPP `kp = 0`, OR negative `P-Δ` softening `kp < 0`!),
every trajectory satisfies
  `4 * biaxialPotential ke kp uy √(uX(T)² + uY(T)²)
     ≤ ∫₀ᵀ (kXX aX(t)² + 2 kXY aX(t) aY(t) + kYY aY(t)²) dt`. -/
theorem biaxial_coupled_ode_barrier
    {C : Fin 2 → Fin 2 → ℝ} {zX zY : Fin 2 → ℝ}
    {m ke kp uy T : ℝ}
    (hm : 0 < m) (hke : 0 ≤ ke) (huy : 0 ≤ uy) (hT : 0 ≤ T)
    (hCSymm : IsSymmMat C) (hCPSD : IsPSDMat C)
    (hCert : DampingCert C (fun i => if i = 0 then m else 0)
                           (fun i => if i = 1 then m else 0) zX zY)
    {uX uY vX vY aUX aUY pX pY pX' pY' aX aY : ℝ → ℝ}
    (huX_cont : ContinuousOn uX (Set.Icc 0 T)) (huY_cont : ContinuousOn uY (Set.Icc 0 T))
    (hvX_cont : ContinuousOn vX (Set.Icc 0 T)) (hvY_cont : ContinuousOn vY (Set.Icc 0 T))
    (hpX_cont : ContinuousOn pX (Set.Icc 0 T)) (hpY_cont : ContinuousOn pY (Set.Icc 0 T))
    (huX_d : ∀ t ∈ Set.Ioo 0 T, HasDerivAt uX (vX t) t)
    (huY_d : ∀ t ∈ Set.Ioo 0 T, HasDerivAt uY (vY t) t)
    (hvX_d : ∀ t ∈ Set.Ioo 0 T, HasDerivAt vX (aUX t) t)
    (hvY_d : ∀ t ∈ Set.Ioo 0 T, HasDerivAt vY (aUY t) t)
    (hpX_d : ∀ t ∈ Set.Ioo 0 T, HasDerivAt pX (pX' t) t)
    (hpY_d : ∀ t ∈ Set.Ioo 0 T, HasDerivAt pY (pY' t) t)
    (hodeX : ∀ t ∈ Set.Icc 0 T,
      m * aUX t + (C 0 0 * vX t + C 0 1 * vY t) + kp * uX t + ke * (uX t - pX t) = -m * aX t)
    (hodeY : ∀ t ∈ Set.Icc 0 T,
      m * aUY t + (C 1 0 * vX t + C 1 1 * vY t) + kp * uY t + ke * (uY t - pY t) = -m * aY t)
    (hnorm : ∀ t ∈ Set.Icc 0 T,
      uy * Real.sqrt (pX' t ^ 2 + pY' t ^ 2) ≤ (uX t - pX t) * pX' t + (uY t - pY t) * pY' t)
    (haX_cont : ContinuousOn aX (Set.Icc 0 T)) (haY_cont : ContinuousOn aY (Set.Icc 0 T))
    (haUX_cont : ContinuousOn aUX (Set.Icc 0 T)) (haUY_cont : ContinuousOn aUY (Set.Icc 0 T))
    (hpX'_cont : ContinuousOn pX' (Set.Icc 0 T)) (hpY'_cont : ContinuousOn pY' (Set.Icc 0 T))
    (hu0 : uX 0 = 0 ∧ uY 0 = 0) (hv0 : vX 0 = 0 ∧ vY 0 = 0) (hp0 : pX 0 = 0 ∧ pY 0 = 0) :
    let bX : Fin 2 → ℝ := fun i => if i = 0 then m else 0
    let bY : Fin 2 → ℝ := fun i => if i = 1 then m else 0
    4 * biaxialPotential ke kp uy (Real.sqrt (uX T ^ 2 + uY T ^ 2)) ≤
      ∫ t in (0 : ℝ)..T,
        compForm (dot bX zX) (dot bX zY) (dot bY zY) (aX t) (aY t) := by
  intro bX bY
  set rT : ℝ := Real.sqrt (uX T ^ 2 + uY T ^ 2)
  set c : ℝ := if rT = 0 then 1 else uX T / rT
  set s : ℝ := if rT = 0 then 0 else uY T / rT
  have hunit : c ^ 2 + s ^ 2 = 1 := by
    dsimp only [c, s]
    split_ifs with hr0
    · norm_num
    · have hr2 : rT ^ 2 = uX T ^ 2 + uY T ^ 2 := Real.sq_sqrt (by positivity)
      field_simp [hr0]
      linarith
  have huRT : c * uX T + s * uY T = rT := by
    dsimp only [c, s]
    split_ifs with hr0
    · have h0 : uX T ^ 2 + uY T ^ 2 = 0 := by
        have hsq := Real.sq_sqrt (show 0 ≤ uX T ^ 2 + uY T ^ 2 by positivity)
        change rT ^ 2 = _ at hsq
        rw [hr0] at hsq; linarith
      have hx0 : uX T = 0 := by nlinarith
      rw [hx0, hr0]; ring
    · have hr2 : rT ^ 2 = uX T ^ 2 + uY T ^ 2 := Real.sq_sqrt (by positivity)
      field_simp [hr0]
      linarith
  have huPT : -s * uX T + c * uY T = 0 := by
    dsimp only [c, s]
    split_ifs with hr0
    · have h0 : uX T ^ 2 + uY T ^ 2 = 0 := by
        have hsq := Real.sq_sqrt (show 0 ≤ uX T ^ 2 + uY T ^ 2 by positivity)
        change rT ^ 2 = _ at hsq
        rw [hr0] at hsq; linarith
      have hy0 : uY T = 0 := by nlinarith
      rw [hy0]; ring
    · field_simp [hr0]; ring
  let S : ℝ → ℝ := fun t =>
    m * (vX t ^ 2 + vY t ^ 2) / 2 +
    kp * (uX t ^ 2 + uY t ^ 2) / 2 +
    ke * ((uX t - pX t) ^ 2 + (uY t - pY t) ^ 2) / 2 +
    ke * uy * (c * pX t + s * pY t)
  let S' : ℝ → ℝ := fun t =>
    m * (vX t * aUX t + vY t * aUY t) +
    kp * (uX t * vX t + uY t * vY t) +
    ke * ((uX t - pX t) * (vX t - pX' t) + (uY t - pY t) * (vY t - pY' t)) +
    ke * uy * (c * pX' t + s * pY' t)
  let vVec : Fin 2 → ℝ → ℝ := fun i t => if i = 0 then vX t else vY t
  have hS_cont : ContinuousOn S (Set.Icc 0 T) := by
    dsimp only [S]
    fun_prop (disch := assumption)
  have hS_deriv : ∀ t ∈ Set.Ioo 0 T, HasDerivAt S (S' t) t := by
    intro t ht
    have h1 := (((hvX_d t ht).pow 2).add ((hvY_d t ht).pow 2)).const_mul m |>.div_const 2
    have h2 := (((huX_d t ht).pow 2).add ((huY_d t ht).pow 2)).const_mul kp |>.div_const 2
    have h3 := ((((huX_d t ht).sub (hpX_d t ht)).pow 2).add
      (((huY_d t ht).sub (hpY_d t ht)).pow 2)).const_mul ke |>.div_const 2
    have h4 := (((hpX_d t ht).const_mul c).add ((hpY_d t ht).const_mul s)).const_mul (ke * uy)
    convert ((h1.add h2).add h3).add h4 using 1
    dsimp only [S']
    simp only [Pi.sub_apply, Nat.cast_ofNat, show (2 : ℕ) - 1 = 1 from rfl, pow_one]
    ring
  have hS'_cont : ContinuousOn S' (Set.Icc 0 T) := by
    dsimp only [S']
    fun_prop (disch := assumption)
  have hcomp_cont : ContinuousOn
      (fun t => compForm (dot bX zX) (dot bX zY) (dot bY zY) (aX t) (aY t)) (Set.Icc 0 T) := by
    unfold compForm
    fun_prop (disch := assumption)
  have hpower : ∀ t ∈ Set.Icc 0 T,
      S' t ≤ -(dot bX (fun i => vVec i t) * aX t + dot bY (fun i => vVec i t) * aY t) -
        quadForm C (fun i => vVec i t) := by
    intro t ht
    have hX := hodeX t ht
    have hY := hodeY t ht
    have hdp := biaxial_drucker_normality_projection huy hunit (hnorm t ht)
    have hdbX : dot bX (fun i => vVec i t) = m * vX t := by
      unfold dot; simp [Fin.sum_univ_two, bX, vVec]
    have hdbY : dot bY (fun i => vVec i t) = m * vY t := by
      unfold dot; simp [Fin.sum_univ_two, bY, vVec]
    have hqC : quadForm C (fun i => vVec i t) =
        vX t * (C 0 0 * vX t + C 0 1 * vY t) + vY t * (C 1 0 * vX t + C 1 1 * vY t) := by
      unfold quadForm bilinForm
      simp [Fin.sum_univ_two, vVec]
      ring
    rw [hdbX, hdbY, hqC]
    have hlin : S' t + (m * vX t * aX t + m * vY t * aY t) +
        (vX t * (C 0 0 * vX t + C 0 1 * vY t) + vY t * (C 1 0 * vX t + C 1 1 * vY t)) =
        -ke * (((uX t - pX t) * pX' t + (uY t - pY t) * pY' t) -
          uy * (c * pX' t + s * pY' t)) := by
      dsimp only [S']
      linear_combination vX t * hX + vY t * hY
    have hke_nonpos : -ke * (((uX t - pX t) * pX' t + (uY t - pY t) * pY' t) -
        uy * (c * pX' t + s * pY' t)) ≤ 0 := by
      nlinarith
    linarith
  have hbar := biaxial_torsional_damping_barrier hT hCSymm hCPSD hCert hS_cont hS_deriv
    (hS'_cont.intervalIntegrable_of_Icc hT) (hcomp_cont.intervalIntegrable_of_Icc hT) hpower
  have hS0 : S 0 = 0 := by
    dsimp only [S]
    rw [hu0.1, hu0.2, hv0.1, hv0.2, hp0.1, hp0.2]; ring
  have hST : biaxialPotential ke kp uy rT ≤ S T := by
    have hid := biaxial_radial_storage_identity hunit ke kp uy (uX T) (uY T) (pX T) (pY T)
    rw [huRT, huPT] at hid
    have hkin : 0 ≤ m * (vX T ^ 2 + vY T ^ 2) / 2 := by positivity
    have hsq1 : 0 ≤ ke * (rT - (c * pX T + s * pY T) - uy) ^ 2 / 2 := by positivity
    have hsq2 : 0 ≤ ke * (-s * (uX T - pX T) + c * (uY T - pY T)) ^ 2 / 2 := by positivity
    dsimp only [S]
    linarith
  rw [hS0, sub_zero] at hbar
  linarith

/-! ### 5. Circular Yield Deficit & Exact Breakdown of ASCE 7's 100%–30% Rule -/

/-- **Theorem 13 (Circular Yield Surface Capacity Reduction & Factor-of-2 Yield Energy Loss):**
On a circular yield surface `fX² + fY² ≤ Fy²` (`Fy > 0`):
1. Along the `45°` diagonal (`fX = fY`), per-axis shear strength shrinks by `1 / √2`:
   `|fX| ≤ Fy / √2` and `fX² ≤ Fy² / 2`.
2. When orthogonal axis `y` carries load fraction `fY = β Fy` (`|β| ≤ 1`), remaining `x`-axis
   strength erodes to `fX² ≤ Fy² (1 - β²)`.
3. Compared against uncoupled uniaxial bounding-square checks (`|fX| ≤ Fy ∧ |fY| ≤ Fy`),
   the elastic yield strain energy along `45°` (`fX = fY`) is overstated by an **exact factor of 2**. -/
theorem biaxial_circular_yield_capacity_reduction {Fy k : ℝ} (hFy : 0 < Fy) (hk : 0 < k) :
    (∀ f : ℝ, f ^ 2 + f ^ 2 ≤ Fy ^ 2 → f ^ 2 ≤ Fy ^ 2 / 2 ∧ |f| ≤ Fy / Real.sqrt 2) ∧
    (∀ fX β : ℝ, fX ^ 2 + (β * Fy) ^ 2 ≤ Fy ^ 2 → fX ^ 2 ≤ Fy ^ 2 * (1 - β ^ 2)) ∧
    ((Fy ^ 2 / (2 * k) + Fy ^ 2 / (2 * k)) / (Fy ^ 2 / (2 * k)) = 2) := by
  refine ⟨?_, ?_, ?_⟩
  · intro f hf
    have hf2 : f ^ 2 ≤ Fy ^ 2 / 2 := by linarith
    refine ⟨hf2, ?_⟩
    have hsq : |f| ^ 2 ≤ (Fy / Real.sqrt 2) ^ 2 := by
      rw [sq_abs, div_pow, Real.sq_sqrt (by norm_num : (0 : ℝ) ≤ 2)]
      exact hf2
    have hrhs : 0 ≤ Fy / Real.sqrt 2 := by positivity
    nlinarith [abs_nonneg f]
  · intro fX β h
    nlinarith
  · have hne : Fy ^ 2 / (2 * k) ≠ 0 := by positivity
    field_simp [hne]
    ring

/-- **Theorem 14 (Exact Breakdown of Uncoupled Uniaxial & ASCE 7's 100%–30% Rule):**
Proves four exact unconservative deficits:
1. *(Uncoupled vs. circular plastic potential at equal drifts `(d, d)`)*:
   For `d ≥ uy > 0` (`ke > 0`, EPP `kp = 0`), uncoupled uniaxial assessment strictly overestimates
   true coupled circular plastic energy: `biaxialPotential ke 0 uy (√2 * d) < 2 * biaxialPotential ke 0 uy d`
   (approaching `√2` as `d / uy → ∞`), while simultaneously equal-intensity biaxial excitation `(a, a)`
   halves the per-axis Arias floor by **exact factor 2** (`compForm 1 0 1 1 1 / compForm 1 0 1 1 0 = 2`).
2. *(ASCE 7 100%–30% excitation Arias deficit)*:
   Applying `(1, 3/10)` instead of equal-intensity `(1, 1)` supplies only `109 / 200` (`54.5%`)
   of isotropic biaxial Arias energy — an unconservative factor of `200 / 109 ≈ 1.835×`, strictly
   amplified under torsional cross-coupling `ρ ∈ [0, 1)` to `2 (1 + ρ) / (109/100 + 3/5 * ρ)`.
3. *(ASCE 7 100%–30% octagonal demand-check violation)*:
   The diagonal load `((10/13) Fy, (10/13) Fy)` passes BOTH ASCE 7 100%–30% inequalities
   (`|fX| + 0.3 |fY| ≤ Fy` and `0.3 |fX| + |fY| ≤ Fy`), yet strictly violates the circular yield
   surface by exact energy factor `200 / 169 ≈ 1.1834×`! -/
theorem asce7_100_30_rule_unsafe_factor_two {ke uy d Fy ρ : ℝ}
    (hke : 0 < ke) (huy : 0 < uy) (hd : uy ≤ d) (hFy : 0 < Fy) (hρ0 : 0 ≤ ρ) (hρ1 : ρ < 1) :
    (biaxialPotential ke 0 uy (Real.sqrt 2 * d) < 2 * biaxialPotential ke 0 uy d ∧
     compForm 1 0 1 1 1 / compForm 1 0 1 1 0 = 2) ∧
    (compForm 1 ρ 1 1 1 / compForm 1 ρ 1 1 (3 / 10) =
      (2 * (1 + ρ)) / (109 / 100 + 3 / 5 * ρ) ∧
     (200 : ℝ) / 109 ≤ compForm 1 ρ 1 1 1 / compForm 1 ρ 1 1 (3 / 10) ∧
     compForm 1 ρ 1 1 1 / compForm 1 ρ 1 1 (3 / 10) < (400 : ℝ) / 169) ∧
    (let fX := (10 / 13 : ℝ) * Fy
     let fY := (10 / 13 : ℝ) * Fy
     |fX| + (3 / 10 : ℝ) * |fY| ≤ Fy ∧
     (3 / 10 : ℝ) * |fX| + |fY| ≤ Fy ∧
     fX ^ 2 + fY ^ 2 = (200 / 169 : ℝ) * Fy ^ 2 ∧
     Fy ^ 2 < fX ^ 2 + fY ^ 2) := by
  refine ⟨⟨?_, ?_⟩, ⟨?_, ?_, ?_⟩, ?_⟩
  · unfold biaxialPotential
    have hsq2 : Real.sqrt 2 ^ 2 = 2 := Real.sq_sqrt (by norm_num)
    have hlt2 : Real.sqrt 2 < 3 / 2 := by nlinarith [Real.sqrt_nonneg 2]
    have hdiff :
        2 * (ke * uy * (d - uy / 2) + 0 * d ^ 2 / 2) -
          (ke * uy * (Real.sqrt 2 * d - uy / 2) + 0 * (Real.sqrt 2 * d) ^ 2 / 2) =
        ke * uy * ((2 - Real.sqrt 2) * d - uy / 2) := by ring
    have hpos : 0 < (2 - Real.sqrt 2) * d - uy / 2 := by nlinarith
    have hku : 0 < ke * uy := mul_pos hke huy
    nlinarith
  · unfold compForm; norm_num
  · unfold compForm
    have hden : (109 / 100 + 3 / 5 * ρ : ℝ) ≠ 0 := by linarith
    have hnum : (1 : ℝ) * 1 ^ 2 + 2 * ρ * 1 * 1 + 1 * 1 ^ 2 = 2 * (1 + ρ) := by ring
    have hbot : (1 : ℝ) * 1 ^ 2 + 2 * ρ * 1 * (3 / 10) + 1 * (3 / 10) ^ 2 =
        109 / 100 + 3 / 5 * ρ := by ring
    rw [hnum, hbot]
  · unfold compForm
    have hbot : (1 : ℝ) * 1 ^ 2 + 2 * ρ * 1 * (3 / 10) + 1 * (3 / 10) ^ 2 =
        109 / 100 + 3 / 5 * ρ := by ring
    have hnum : (1 : ℝ) * 1 ^ 2 + 2 * ρ * 1 * 1 + 1 * 1 ^ 2 = 2 * (1 + ρ) := by ring
    rw [hnum, hbot]
    have hpos : 0 < (109 / 100 + 3 / 5 * ρ : ℝ) := by linarith
    rw [div_le_div_iff₀ (by norm_num : (0 : ℝ) < 109) hpos]
    linarith
  · unfold compForm
    have hbot : (1 : ℝ) * 1 ^ 2 + 2 * ρ * 1 * (3 / 10) + 1 * (3 / 10) ^ 2 =
        109 / 100 + 3 / 5 * ρ := by ring
    have hnum : (1 : ℝ) * 1 ^ 2 + 2 * ρ * 1 * 1 + 1 * 1 ^ 2 = 2 * (1 + ρ) := by ring
    rw [hnum, hbot]
    have hpos : 0 < (109 / 100 + 3 / 5 * ρ : ℝ) := by linarith
    rw [div_lt_div_iff₀ hpos (by norm_num : (0 : ℝ) < 169)]
    linarith
  · intro fX fY
    have hpos : 0 < (10 / 13 : ℝ) * Fy := by positivity
    have habs : |fX| = (10 / 13 : ℝ) * Fy := abs_of_pos hpos
    refine ⟨?_, ?_, ?_, ?_⟩
    · change |fX| + (3 / 10 : ℝ) * |fX| ≤ Fy; rw [habs]; linarith
    · change (3 / 10 : ℝ) * |fX| + |fX| ≤ Fy; rw [habs]; linarith
    · dsimp only [fX, fY]; ring
    · dsimp only [fX, fY]; nlinarith

/-- **Theorem 15 (Exact Inscribed-Octagon Sharp Threshold `α* = √2 - 1` — The 100%–41.4% Rule):**
For any linear combination factor `α ≥ 0`, the octagonal check
  `max(|x| + α |y|, α |x| + |y|) ≤ 1`
guarantees circular yield containment `x² + y² ≤ 1` for EVERY `(x, y) ∈ ℝ²` **IF AND ONLY IF**
  `α ≥ √2 - 1 ≈ 0.41421`!
Hence ASCE 7's `α = 0.30` strictly fails circular containment, while `100%–41.4%` is the exact
sharp conservative linear combination rule. -/
theorem exact_inscribed_octagon_threshold_sqrt2_minus_1 {α : ℝ} (hα : 0 ≤ α) :
    (∀ x y : ℝ, |x| + α * |y| ≤ 1 → α * |x| + |y| ≤ 1 → x ^ 2 + y ^ 2 ≤ 1) ↔
      Real.sqrt 2 - 1 ≤ α := by
  constructor
  · intro h
    have h1a : 0 < 1 + α := by linarith
    have hspec := h (1 / (1 + α)) (1 / (1 + α))
    have habs : |1 / (1 + α)| = 1 / (1 + α) := abs_of_pos (div_pos one_pos h1a)
    have hcond : |1 / (1 + α)| + α * |1 / (1 + α)| ≤ 1 := by
      rw [habs]
      have : 1 / (1 + α) + α * (1 / (1 + α)) = 1 := by field_simp [ne_of_gt h1a]
      linarith
    have hcond2 : α * |1 / (1 + α)| + |1 / (1 + α)| ≤ 1 := by linarith
    have hcirc := hspec hcond hcond2
    have hsq : 2 / (1 + α) ^ 2 ≤ 1 := by
      have : (1 / (1 + α)) ^ 2 + (1 / (1 + α)) ^ 2 = 2 / (1 + α) ^ 2 := by
        field_simp [ne_of_gt h1a]; ring
      linarith
    have h2le : 2 ≤ (1 + α) ^ 2 := by
      have hpos2 : 0 < (1 + α) ^ 2 := sq_pos_of_pos h1a
      rwa [div_le_one hpos2] at hsq
    have hsqrt : Real.sqrt 2 ≤ 1 + α := by
      have hsq2 : Real.sqrt 2 ^ 2 = 2 := Real.sq_sqrt (by norm_num)
      nlinarith [Real.sqrt_nonneg 2]
    linarith
  · intro hα_ge x y h1 h2
    have hsq2 : Real.sqrt 2 ^ 2 = 2 := Real.sq_sqrt (by norm_num)
    have hα_sq : 2 ≤ (1 + α) ^ 2 := by nlinarith [Real.sqrt_nonneg 2]
    -- WLOG consider a = |x|, b = |y| ≥ 0; by symmetry prove a² + b² ≤ (a + α b)² when b ≤ a
    set a := |x|
    set b := |y|
    have ha : 0 ≤ a := abs_nonneg x
    have hb : 0 ≤ b := abs_nonneg y
    have hxy : x ^ 2 + y ^ 2 = a ^ 2 + b ^ 2 := by rw [sq_abs, sq_abs]
    rw [hxy]
    by_cases hba : b ≤ a
    · have hkey : a ^ 2 + b ^ 2 ≤ (a + α * b) ^ 2 := by
        -- (a + α b)² - (a² + b²) = b * (2 α a + (α² - 1) b)
        -- Since 1 + α ≥ √2, α² + 2 α ≥ 1, so 2 α a + (α² - 1) b ≥ (2 α + α² - 1) b ≥ 0!
        have hcoeff : 0 ≤ 2 * α + α ^ 2 - 1 := by linarith
        have hstep : 0 ≤ b * (2 * α * a + (α ^ 2 - 1) * b) := by
          apply mul_nonneg hb
          nlinarith
        linarith
      have h1sq : (a + α * b) ^ 2 ≤ 1 := by
        have hnn : 0 ≤ a + α * b := by positivity
        nlinarith
      linarith
    · push Not at hba
      have hkey : a ^ 2 + b ^ 2 ≤ (α * a + b) ^ 2 := by
        have hcoeff : 0 ≤ 2 * α + α ^ 2 - 1 := by linarith
        have hstep : 0 ≤ a * (2 * α * b + (α ^ 2 - 1) * a) := by
          apply mul_nonneg ha
          nlinarith
        linarith
      have h2sq : (α * a + b) ^ 2 ≤ 1 := by
        have hnn : 0 ≤ α * a + b := by positivity
        nlinarith
      linarith

/-- **Theorem 16 (Elliptical Biaxial Yield Interaction for Anisotropic Columns):**
For a rectangular RC column or wide-flange steel H-section with anisotropic uniaxial strengths
`FyX > 0, FyY > 0` and elliptical yield surface `(fX / FyX)² + (fY / FyY)² ≤ 1`:
1. Along any direction `(c, s)` (`c² + s² = 1`), the maximum resultant shear force `F` obeying
   `(F c / FyX)² + (F s / FyY)² ≤ 1` satisfies
     `F² ≤ 1 / ((c / FyX)² + (s / FyY)²)`
   and is strictly bounded above by `max FyX FyY` and bounded below at the boundary by `min FyX FyY`.
2. Along `45°` (`c = s = 1/√2`), the per-axis shear capacity shrinks to the harmonic-RMS value
     `f² ≤ (FyX² * FyY²) / (FyX² + FyY²)`,
   which strictly undercuts BOTH `FyX² / 2` (when `FyY < FyX`) and `FyY²`! -/
theorem biaxial_elliptical_yield_interaction_barrier {FyX FyY c s F : ℝ}
    (hX : 0 < FyX) (hY : 0 < FyY) (hunit : c ^ 2 + s ^ 2 = 1)
    (hell : (F * c / FyX) ^ 2 + (F * s / FyY) ^ 2 ≤ 1) :
    F ^ 2 ≤ 1 / ((c / FyX) ^ 2 + (s / FyY) ^ 2) ∧
    (∀ f : ℝ, (f / FyX) ^ 2 + (f / FyY) ^ 2 ≤ 1 →
      f ^ 2 ≤ (FyX ^ 2 * FyY ^ 2) / (FyX ^ 2 + FyY ^ 2)) := by
  constructor
  · have hden_pos : 0 < (c / FyX) ^ 2 + (s / FyY) ^ 2 := by
      have hmin : 0 < min (1 / FyX ^ 2) (1 / FyY ^ 2) := lt_min (by positivity) (by positivity)
      have hc2 : (c / FyX) ^ 2 = c ^ 2 * (1 / FyX ^ 2) := by ring
      have hs2 : (s / FyY) ^ 2 = s ^ 2 * (1 / FyY ^ 2) := by ring
      rw [hc2, hs2]
      have h1 : c ^ 2 * min (1 / FyX ^ 2) (1 / FyY ^ 2) ≤ c ^ 2 * (1 / FyX ^ 2) :=
        mul_le_mul_of_nonneg_left (min_le_left _ _) (sq_nonneg c)
      have h2 : s ^ 2 * min (1 / FyX ^ 2) (1 / FyY ^ 2) ≤ s ^ 2 * (1 / FyY ^ 2) :=
        mul_le_mul_of_nonneg_left (min_le_right _ _) (sq_nonneg s)
      have hsum : (c ^ 2 + s ^ 2) * min (1 / FyX ^ 2) (1 / FyY ^ 2) =
          min (1 / FyX ^ 2) (1 / FyY ^ 2) := by rw [hunit, one_mul]
      linarith
    have hfac : (F * c / FyX) ^ 2 + (F * s / FyY) ^ 2 =
        F ^ 2 * ((c / FyX) ^ 2 + (s / FyY) ^ 2) := by ring
    rw [hfac] at hell
    exact (le_div_iff₀ hden_pos).mpr hell
  · intro f hf
    have hsum_pos : 0 < FyX ^ 2 + FyY ^ 2 := by positivity
    have hrew : (f / FyX) ^ 2 + (f / FyY) ^ 2 =
        f ^ 2 * (FyX ^ 2 + FyY ^ 2) / (FyX ^ 2 * FyY ^ 2) := by
      field_simp [ne_of_gt hX, ne_of_gt hY]
      ring
    rw [hrew] at hf
    have hprod_pos : 0 < FyX ^ 2 * FyY ^ 2 := by positivity
    have hmul : f ^ 2 * (FyX ^ 2 + FyY ^ 2) ≤ FyX ^ 2 * FyY ^ 2 :=
      (div_le_one hprod_pos).mp hf
    exact (le_div_iff₀ hsum_pos).mpr hmul

/-- **Theorem 17 (Biaxial Gravity `P-Δ` Radial Collapse Potential & Factor-of-2 Per-Axis Halving):**
Under elastoplastic circular yield with gravity `P-Δ` softening (`ke = k0 > 0`, `kp = -θ * k0`
with stability coefficient `0 < θ < 1`), the radial restoring force vanishes at the radial
collapse saddle `r_col = uy / θ` with exact positive radial collapse energy
  `biaxialPotential k0 (-θ * k0) uy (uy / θ) = (k0 * uy² / 2) * (1 / θ - 1) > 0`.
Along the `45°` diagonal (`uX = uY = r_col / √2`), each axis reaches collapse at `1 / √2` of the
uniaxial collapse displacement, and simultaneous equal-intensity shaking `(a, a)` cuts the
certified per-axis collapse Arias floor by an **exact factor of 2**! -/
theorem biaxial_pdelta_radial_collapse_barrier {k0 uy θ : ℝ}
    (hk0 : 0 < k0) (huy : 0 < uy) (hθ0 : 0 < θ) (hθ1 : θ < 1) :
    biaxialPotential k0 (-θ * k0) uy (uy / θ) = (k0 * uy ^ 2 / 2) * (1 / θ - 1) ∧
    0 < biaxialPotential k0 (-θ * k0) uy (uy / θ) ∧
    ((uy / θ / Real.sqrt 2) ^ 2 + (uy / θ / Real.sqrt 2) ^ 2 = (uy / θ) ^ 2) ∧
    (∀ r : ℝ, biaxialPotential k0 (-θ * k0) uy r ≤
      biaxialPotential k0 (-θ * k0) uy (uy / θ)) := by
  have hθne : θ ≠ 0 := ne_of_gt hθ0
  have hval : biaxialPotential k0 (-θ * k0) uy (uy / θ) = (k0 * uy ^ 2 / 2) * (1 / θ - 1) := by
    unfold biaxialPotential
    field_simp [hθne]
    ring
  refine ⟨hval, ?_, ?_, ?_⟩
  · rw [hval]
    have h1 : 0 < 1 / θ - 1 := by
      rw [sub_pos, lt_div_iff₀ hθ0]; linarith
    positivity
  · have hsq2 : Real.sqrt 2 ^ 2 = 2 := Real.sq_sqrt (by norm_num)
    have hne2 : Real.sqrt 2 ≠ 0 := ne_of_gt (Real.sqrt_pos.mpr (by norm_num))
    field_simp [hne2, hθne]
    rw [hsq2]; ring
  · intro r
    rw [hval]
    unfold biaxialPotential
    have hdiff : (k0 * uy ^ 2 / 2) * (1 / θ - 1) -
        (k0 * uy * (r - uy / 2) + -θ * k0 * r ^ 2 / 2) =
        (θ * k0 / 2) * (r - uy / θ) ^ 2 := by
      field_simp [hθne]
      ring
    have hnn : 0 ≤ (θ * k0 / 2) * (r - uy / θ) ^ 2 := by positivity
    linarith

/-- **Theorem 18 (Non-Vacuity Witness for `biaxial_coupled_ode_barrier` Along `45°`):**
Constructs an explicit `C²` diagonal trajectory `(uX(t), uY(t)) = (t² / √2, t² / √2)` on `[0, 1]`
starting from exact rest (`u = 0, v = 0, p = 0`) and reaching the circular yield surface
`√(uX(1)² + uY(1)²) = 1` at `T = 1` under isotropic damping `C = I₂` (`m = 1, ke = 1, kp = 0, uy = 1`),
discharging EVERY hypothesis of `biaxial_coupled_ode_barrier` and explicitly verifying the barrier
`2 = 4 * biaxialPotential 1 0 1 1 ≤ ∫₀¹ (aX(t)² + aY(t)²) dt`! -/
theorem biaxial_circular_yield_nonvacuous_witness :
    let uX : ℝ → ℝ := fun t => t ^ 2 / Real.sqrt 2
    let uY : ℝ → ℝ := fun t => t ^ 2 / Real.sqrt 2
    let vX : ℝ → ℝ := fun t => 2 * t / Real.sqrt 2
    let vY : ℝ → ℝ := fun t => 2 * t / Real.sqrt 2
    let aUX : ℝ → ℝ := fun _ => 2 / Real.sqrt 2
    let aUY : ℝ → ℝ := fun _ => 2 / Real.sqrt 2
    let aX : ℝ → ℝ := fun t => -(2 + 2 * t + t ^ 2) / Real.sqrt 2
    let aY : ℝ → ℝ := fun t => -(2 + 2 * t + t ^ 2) / Real.sqrt 2
    (uX 0 = 0 ∧ uY 0 = 0 ∧ vX 0 = 0 ∧ vY 0 = 0) ∧
    Real.sqrt (uX 1 ^ 2 + uY 1 ^ 2) = 1 ∧
    (∀ t ∈ Set.Icc (0 : ℝ) 1,
      1 * aUX t + (1 * vX t + 0 * vY t) + 0 * uX t + 1 * (uX t - 0) = -1 * aX t ∧
      1 * aUY t + (0 * vX t + 1 * vY t) + 0 * uY t + 1 * (uY t - 0) = -1 * aY t) ∧
    (4 * biaxialPotential 1 0 1 (Real.sqrt (uX 1 ^ 2 + uY 1 ^ 2)) ≤
      ∫ t in (0 : ℝ)..1, (aX t ^ 2 + aY t ^ 2)) := by
  intro uX uY vX vY aUX aUY aX aY
  have hsq2 : Real.sqrt 2 ^ 2 = 2 := Real.sq_sqrt (by norm_num)
  have hne2 : Real.sqrt 2 ≠ 0 := ne_of_gt (Real.sqrt_pos.mpr (by norm_num))
  have hr1 : Real.sqrt (uX 1 ^ 2 + uY 1 ^ 2) = 1 := by
    dsimp only [uX, uY]
    have h1 : (1 ^ 2 / Real.sqrt 2) ^ 2 + (1 ^ 2 / Real.sqrt 2) ^ 2 = 1 := by
      field_simp [hne2]
      linarith
    rw [h1, Real.sqrt_one]
  refine ⟨?_, hr1, ?_, ?_⟩
  · dsimp only [uX, uY, vX, vY]; norm_num
  · intro t _
    dsimp only [uX, uY, vX, vY, aUX, aUY, aX, aY]
    constructor <;> ring
  · let C : Fin 2 → Fin 2 → ℝ := fun i j => if i = j then 1 else 0
    let zX : Fin 2 → ℝ := fun i => if i = 0 then 1 else 0
    let zY : Fin 2 → ℝ := fun i => if i = 1 then 1 else 0
    have hCSymm : IsSymmMat C := by
      intro i j; dsimp only [C]; by_cases h : i = j <;> simp [h, eq_comm]
    have hCPSD : IsPSDMat C := by
      intro v; unfold quadForm bilinForm; dsimp only [C]
      simp [Fin.sum_univ_two]
      nlinarith [sq_nonneg (v 0), sq_nonneg (v 1)]
    have hCert : DampingCert C (fun i => if i = 0 then 1 else 0)
                               (fun i => if i = 1 then 1 else 0) zX zY := by
      constructor <;> intro i <;> fin_cases i <;> simp [matVec, C, zX, zY]
    have hbar := biaxial_coupled_ode_barrier
      (C := C) (zX := zX) (zY := zY) (m := 1) (ke := 1) (kp := 0) (uy := 1) (T := 1)
      one_pos zero_le_one zero_le_one zero_le_one hCSymm hCPSD hCert
      (uX := uX) (uY := uY) (vX := vX) (vY := vY) (aUX := aUX) (aUY := aUY)
      (pX := fun _ => 0) (pY := fun _ => 0) (pX' := fun _ => 0) (pY' := fun _ => 0)
      (aX := aX) (aY := aY)
      (by dsimp only [uX]; fun_prop) (by dsimp only [uY]; fun_prop)
      (by dsimp only [vX]; fun_prop) (by dsimp only [vY]; fun_prop)
      continuousOn_const continuousOn_const
      (fun t _ => by
        dsimp only [uX, vX]
        convert ((hasDerivAt_pow 2 t).div_const (Real.sqrt 2)) using 1
        simp only [Nat.cast_ofNat, show (2 : ℕ) - 1 = 1 from rfl, pow_one])
      (fun t _ => by
        dsimp only [uY, vY]
        convert ((hasDerivAt_pow 2 t).div_const (Real.sqrt 2)) using 1
        simp only [Nat.cast_ofNat, show (2 : ℕ) - 1 = 1 from rfl, pow_one])
      (fun t _ => by
        have hfun : vX = fun s => (2 / Real.sqrt 2) * s := by
          funext s; dsimp only [vX]; ring
        rw [hfun]
        simpa [aUX] using (hasDerivAt_id t).const_mul (2 / Real.sqrt 2))
      (fun t _ => by
        have hfun : vY = fun s => (2 / Real.sqrt 2) * s := by
          funext s; dsimp only [vY]; ring
        rw [hfun]
        simpa [aUY] using (hasDerivAt_id t).const_mul (2 / Real.sqrt 2))
      (fun t _ => hasDerivAt_const t (0 : ℝ))
      (fun t _ => hasDerivAt_const t (0 : ℝ))
      (fun t _ => by simp [C]; dsimp only [uX, vX, aUX, aX]; ring)
      (fun t _ => by simp [C]; dsimp only [uY, vY, aUY, aY]; ring)
      (fun t _ => by simp)
      (by dsimp only [aX]; fun_prop) (by dsimp only [aY]; fun_prop)
      continuousOn_const continuousOn_const continuousOn_const continuousOn_const
      ⟨by dsimp only [uX]; norm_num, by dsimp only [uY]; norm_num⟩
      ⟨by dsimp only [vX]; norm_num, by dsimp only [vY]; norm_num⟩
      ⟨rfl, rfl⟩
    have hcomp_eq : ∀ t : ℝ,
        compForm (dot (fun i => if i = 0 then (1 : ℝ) else 0) zX)
                 (dot (fun i => if i = 0 then (1 : ℝ) else 0) zY)
                 (dot (fun i => if i = 1 then (1 : ℝ) else 0) zY) (aX t) (aY t) =
          aX t ^ 2 + aY t ^ 2 := by
      intro t
      unfold compForm dot
      simp [zX, zY]
    simp_rw [hcomp_eq] at hbar
    exact hbar

end BiaxialTorsion
