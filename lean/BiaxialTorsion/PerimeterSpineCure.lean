import BiaxialTorsion.TorsionalCoupling
import Mathlib.Analysis.SpecialFunctions.Pow.Deriv
import Mathlib.Analysis.SpecialFunctions.Sqrt

/-!
# Paper 18 (Module 4): Idealized Balanced Framing, Kinematically Constrained
# N-Story Biaxial Spines, and Mixed Viscous–Polar Dissipation Bounds

Formalizes conditional lower-bound identities for idealized balanced perimeter framing
(`kXY = 0`, `ex = ey = 0`), kinematically constrained uniform-tilt `N`-story biaxial spines,
mixed viscous plus polar-friction dissipation barriers, and `SO(2)` rotational invariance of
the total two-component input intensity `∫₀ᵀ (aX² + aY²) dt`.

This module proves (8 core theorems, zero `sorry`, core Lean axioms only):
1. `balanced_perimeter_spine_torsional_cure`: Conditional on supplying static counter-moments
   (`MxAdd = -Kx ey, MyAdd = -Ky ex`), annihilates net eccentricity (`exTot = eyTot = 0`),
   eliminates cross-compliance (`kXY = 0`), increases torsional stiffness, and raises the
   stiffness-damped lower bound by at least `(1 + ηx² + ηy²)(1 + ηc²)`.
2. `perimeter_vs_core_torsional_ratio`: Relocating wall stiffness `Kw` from radius `rc` to
   perimeter half-width `L / 2 > rc` multiplies that element's torsional stiffness contribution
   by `(L/(2 rc))²` and strictly contracts `1 + K0 e² / Kθ`.
3. `biaxial_3d_rocking_spine_exact_barrier`: Coupled 2D biaxial `N`-story kinematically
   constrained uniform-tilt ODE theorem (`uX i = H i * φX`, `uY i = H i * φY`, `θZ = 0`)
   certifying `(4 * Cθ / Lθ²) * ∑ i, biaxialPotential (ke i) (kp i) (uy i) (h i * √(φX T² + φY T²))
      ≤ ∫₀ᵀ (aX(t)² + aY(t)²) dt`.
4. `biaxial_3d_rocking_spine_amplification_ge_N`: Using self-contained Faulhaber sums, computes
   the exact ratio between the uniform-tilt `N`-story spine barrier and the specified
   soft-story-with-corner-factor comparator: `(2 N (2 N + 1) / (3 (N + 1))) * (1 + ηc²) ≥ N * (1 + ηc²)`.
5. `biaxial_2d_radial_mixed_barrier`: 2D biaxial mixed viscous + polar-dissipation barrier:
   `8 ζ E(T) + 4 μ √(2 E(T)) ≤ ∫₀ᵀ (aX(t)² + aY(t)²) dt`.
6. `biaxial_pt_undamped_polar_barrier`: Specialization of the mixed barrier at `ζ = 0` under
   continuous polar dissipation `μ √(vX² + vY²) ≤ vX fX + vY fY`, yielding
   `4 μ √(2 U(T)) ≤ ∫₀ᵀ (aX(t)² + aY(t)²) dt` (strictly positive when `μ > 0` and `U(T) > 0`).
7. `biaxial_pt_self_centering_isotropy`: Exact `SO(2)` rotational invariance of the total
   two-component input intensity `∫₀ᵀ (aX(t)² + aY(t)²) dt` under arbitrary input rotation `φ ∈ ℝ`.
8. `biaxial_spine_nonvacuous_pt_witness`: Constructive non-vacuous smooth 2D trajectory from rest
   discharging all hypotheses of `biaxial_pt_undamped_polar_barrier` with `U(1) > 0`.
-/

noncomputable section

open Real MeasureTheory Set BigOperators Filter Topology

namespace BiaxialTorsion

/-! ### 1. Balanced Perimeter Framing & Perimeter-vs-Core Torsional Supremacy -/

/-- **Theorem 28 (Balanced Perimeter Framing Torsional Cure):**
Given an asymmetric floor with translational stiffnesses `Kx, Ky > 0`, torsional stiffness about
CS `Kθ > 0`, and two-way eccentricity `(ex, ey)`, adding balanced perimeter framing with added
stiffnesses `KxAdd ≥ 0, KyAdd ≥ 0`, static first moments `MxAdd = -Kx * ey` and
`MyAdd = -Ky * ex`, and positive perimeter torsional stiffness `KθPerim > 0`:
1. Annihilates net plan eccentricity (`exTot = 0`, `eyTot = 0`) and eliminates cross-compliance
   (`kXY_tot = 0`);
2. Strictly increases torsional stiffness (`Kθ < KθTot`) where
   `KθTot = Kθ + Kx * ey² + Ky * ex² + KθPerim`;
3. For isotropic baseline `Kx = Ky = K0` with corner lever arm `ηc² = K0 (xc - ex)² / Kθ`,
   amplifies the certified stiffness-damped corner Arias floor by AT LEAST
   `(1 + ηx² + ηy²) * (1 + ηc²)`! -/
theorem balanced_perimeter_spine_torsional_cure
    {m β K0 Kθ ex ey xc KxAdd KyAdd KθPerim : ℝ}
    (hm : 0 < m) (hβ : 0 < β) (hK0 : 0 < K0) (hKθ : 0 < Kθ)
    (hKxAdd : 0 < KxAdd) (hKyAdd : 0 < KyAdd) (hKθP : 0 < KθPerim) :
    let KxTot := K0 + KxAdd
    let KyTot := K0 + KyAdd
    let exTot := (K0 * ex + (-K0 * ex)) / KyTot
    let eyTot := (K0 * ey + (-K0 * ey)) / KxTot
    let KθTot := Kθ + K0 * ey ^ 2 + K0 * ex ^ 2 + KθPerim
    let kXYTot := -(m ^ 2 / β) * (exTot * eyTot / KθTot)
    let ηx2 := K0 * ex ^ 2 / Kθ
    let ηy2 := K0 * ey ^ 2 / Kθ
    let ηc2 := K0 * (xc - ex) ^ 2 / Kθ
    let cAsym := (4 * β * K0 / m ^ 2) / ((1 + ηx2 + ηy2) * (1 + ηc2))
    let cCured := 4 * β * KyTot / m ^ 2
    exTot = 0 ∧ eyTot = 0 ∧ kXYTot = 0 ∧ K0 ≤ KxTot ∧ Kθ < KθTot ∧
    (1 + ηx2 + ηy2) * (1 + ηc2) ≤ cCured / cAsym := by
  intro KxTot KyTot exTot eyTot KθTot kXYTot ηx2 ηy2 ηc2 cAsym cCured
  have hex0 : exTot = 0 := by dsimp only [exTot]; ring
  have hey0 : eyTot = 0 := by dsimp only [eyTot]; ring
  have hkxy0 : kXYTot = 0 := by dsimp only [kXYTot]; rw [hex0, hey0]; ring
  have hKx_le : K0 ≤ KxTot := by dsimp only [KxTot]; linarith
  have hKθ_lt : Kθ < KθTot := by
    dsimp only [KθTot]
    nlinarith [sq_nonneg ex, sq_nonneg ey]
  refine ⟨hex0, hey0, hkxy0, hKx_le, hKθ_lt, ?_⟩
  have hηx_nn : 0 ≤ ηx2 := by dsimp only [ηx2]; positivity
  have hηy_nn : 0 ≤ ηy2 := by dsimp only [ηy2]; positivity
  have hηc_nn : 0 ≤ ηc2 := by dsimp only [ηc2]; positivity
  have hη1 : 0 < 1 + ηx2 + ηy2 := by linarith
  have hη2 : 0 < 1 + ηc2 := by linarith
  have hcAsym_pos : 0 < cAsym := by dsimp only [cAsym]; positivity
  rw [le_div_iff₀ hcAsym_pos]
  have hcancel : (1 + ηx2 + ηy2) * (1 + ηc2) * cAsym = 4 * β * K0 / m ^ 2 := by
    dsimp only [cAsym]
    have hne : (1 + ηx2 + ηy2) * (1 + ηc2) ≠ 0 := ne_of_gt (mul_pos hη1 hη2)
    field_simp [hne]
  rw [hcancel]
  dsimp only [cCured, KyTot]
  have hnum : 4 * β * K0 ≤ 4 * β * (K0 + KyAdd) := by nlinarith
  exact div_le_div_of_nonneg_right hnum (by positivity)

/-- **Theorem 29 (Perimeter vs. Interior-Core Torsional Stiffness Supremacy):**
Placing equal lateral wall stiffness `Kw > 0` symmetrically at perimeter half-width `L / 2`
versus an interior core radius `rc` (`0 < rc < L / 2`) multiplies torsional stiffness by
  `Kθ_perim / Kθ_core = (L / (2 * rc))² > 1`
and strictly shrinks the torsional compliance amplification factor `1 + K0 e² / Kθ` whenever
eccentricity `e ≠ 0`. -/
theorem perimeter_vs_core_torsional_ratio {Kw K0 L rc e : ℝ}
    (hKw : 0 < Kw) (hK0 : 0 < K0) (hrc : 0 < rc) (hL : 2 * rc < L) :
    let KθCore := Kw * rc ^ 2
    let KθPerim := Kw * (L / 2) ^ 2
    KθPerim / KθCore = (L / (2 * rc)) ^ 2 ∧
    1 < KθPerim / KθCore ∧
    (e ≠ 0 → 1 + K0 * e ^ 2 / KθPerim < 1 + K0 * e ^ 2 / KθCore) := by
  intro KθCore KθPerim
  have hKwne : Kw ≠ 0 := ne_of_gt hKw
  have hrcne : rc ≠ 0 := ne_of_gt hrc
  have hratio : KθPerim / KθCore = (L / (2 * rc)) ^ 2 := by
    dsimp only [KθPerim, KθCore]
    field_simp [hKwne, hrcne]
  have hgt1 : 1 < L / (2 * rc) := (one_lt_div (by positivity)).mpr hL
  have hsq_gt1 : 1 < (L / (2 * rc)) ^ 2 := by nlinarith
  refine ⟨hratio, by rw [hratio]; exact hsq_gt1, ?_⟩
  intro he
  have he2 : 0 < K0 * e ^ 2 := mul_pos hK0 (sq_pos_of_ne_zero he)
  have hKcore_pos : 0 < KθCore := by dsimp only [KθCore]; positivity
  have hKlt : KθCore < KθPerim := by
    dsimp only [KθCore, KθPerim]
    have hsq : rc ^ 2 < (L / 2) ^ 2 := by nlinarith
    exact mul_lt_mul_of_pos_left hsq hKw
  have hdiv : K0 * e ^ 2 / KθPerim < K0 * e ^ 2 / KθCore :=
    div_lt_div_of_pos_left he2 hKcore_pos hKlt
  linarith

/-! ### 2. `N`-Story 3D Biaxial Vertical Rocking-Spine Theorems -/

/-- **Theorem 30 (Exact `N`-Story 3D Biaxial Rocking-Spine Barrier):**
Coupling an `N`-story building (arbitrary floor masses `m i > 0`, story heights `h i > 0`,
cumulative floor heights `H i`, rotational inertia `Iθ = ∑ mᵢ Hᵢ²`, overturning participation
`Lθ = ∑ mᵢ Hᵢ`, isotropic rotational viscous damping `Cθ > 0`, and circular-yield stories
`(ke i ≥ 0, kp i ∈ ℝ, uy i ≥ 0)`) to orthogonal balanced perimeter rocking spines enforcing
`uXᵢ(t) = Hᵢ φX(t)`, `uYᵢ(t) = Hᵢ φY(t)`, `θZᵢ(t) = 0` certifies directly from the coupled 2D
rocking-spine ODE from rest:
  `(4 * Cθ / Lθ²) * ∑ i : Fin N, biaxialPotential (ke i) (kp i) (uy i) (h i * √(φX T² + φY T²))
     ≤ ∫₀ᵀ (aX(t)² + aY(t)²) dt`. -/
theorem biaxial_3d_rocking_spine_exact_barrier {N : ℕ}
    {m h H ke kp uy : Fin N → ℝ} {Cθ T : ℝ}
    (hm : ∀ i, 0 < m i) (hH : ∀ i, 0 < H i)
    (hke : ∀ i, 0 ≤ ke i) (huy : ∀ i, 0 ≤ uy i)
    (hCθ : 0 < Cθ) (hT : 0 ≤ T) (hN : 0 < N)
    {φX φY ωX ωY αX αY aX aY : ℝ → ℝ}
    {pX pY pX' pY' : Fin N → ℝ → ℝ}
    (hφX_c : ContinuousOn φX (Set.Icc 0 T)) (hφY_c : ContinuousOn φY (Set.Icc 0 T))
    (hωX_c : ContinuousOn ωX (Set.Icc 0 T)) (hωY_c : ContinuousOn ωY (Set.Icc 0 T))
    (hαX_c : ContinuousOn αX (Set.Icc 0 T)) (hαY_c : ContinuousOn αY (Set.Icc 0 T))
    (haX_c : ContinuousOn aX (Set.Icc 0 T)) (haY_c : ContinuousOn aY (Set.Icc 0 T))
    (hpX_c : ∀ i, ContinuousOn (pX i) (Set.Icc 0 T))
    (hpY_c : ∀ i, ContinuousOn (pY i) (Set.Icc 0 T))
    (hpX'_c : ∀ i, ContinuousOn (pX' i) (Set.Icc 0 T))
    (hpY'_c : ∀ i, ContinuousOn (pY' i) (Set.Icc 0 T))
    (hφX_d : ∀ t ∈ Set.Ioo 0 T, HasDerivAt φX (ωX t) t)
    (hφY_d : ∀ t ∈ Set.Ioo 0 T, HasDerivAt φY (ωY t) t)
    (hωX_d : ∀ t ∈ Set.Ioo 0 T, HasDerivAt ωX (αX t) t)
    (hωY_d : ∀ t ∈ Set.Ioo 0 T, HasDerivAt ωY (αY t) t)
    (hpX_d : ∀ i, ∀ t ∈ Set.Ioo 0 T, HasDerivAt (pX i) (pX' i t) t)
    (hpY_d : ∀ i, ∀ t ∈ Set.Ioo 0 T, HasDerivAt (pY i) (pY' i t) t)
    (hodeX : ∀ t ∈ Set.Icc 0 T,
      (∑ i : Fin N, m i * H i ^ 2) * αX t + Cθ * ωX t +
        ∑ i : Fin N, h i * (kp i * (h i * φX t) + ke i * (h i * φX t - pX i t)) =
        -(∑ i : Fin N, m i * H i) * aX t)
    (hodeY : ∀ t ∈ Set.Icc 0 T,
      (∑ i : Fin N, m i * H i ^ 2) * αY t + Cθ * ωY t +
        ∑ i : Fin N, h i * (kp i * (h i * φY t) + ke i * (h i * φY t - pY i t)) =
        -(∑ i : Fin N, m i * H i) * aY t)
    (hnorm : ∀ i : Fin N, ∀ t ∈ Set.Icc 0 T,
      uy i * Real.sqrt (pX' i t ^ 2 + pY' i t ^ 2) ≤
        (h i * φX t - pX i t) * pX' i t + (h i * φY t - pY i t) * pY' i t)
    (hinit : φX 0 = 0 ∧ φY 0 = 0 ∧ ωX 0 = 0 ∧ ωY 0 = 0 ∧
      (∀ i, pX i 0 = 0 ∧ pY i 0 = 0)) :
    let Lθ : ℝ := ∑ i : Fin N, m i * H i
    (4 * Cθ / Lθ ^ 2) *
        (∑ i : Fin N, biaxialPotential (ke i) (kp i) (uy i)
          (h i * Real.sqrt (φX T ^ 2 + φY T ^ 2))) ≤
      ∫ t in (0 : ℝ)..T, (aX t ^ 2 + aY t ^ 2) := by
  intro Lθ
  set Iθ : ℝ := ∑ i : Fin N, m i * H i ^ 2
  have hIθ_nn : 0 ≤ Iθ := Finset.sum_nonneg (fun i _ => mul_nonneg (hm i).le (sq_nonneg _))
  have hLθ_pos : 0 < Lθ := by
    have hne : (Finset.univ : Finset (Fin N)).Nonempty := ⟨⟨0, hN⟩, Finset.mem_univ _⟩
    exact Finset.sum_pos (fun i _ => mul_pos (hm i) (hH i)) hne
  set rφ : ℝ := Real.sqrt (φX T ^ 2 + φY T ^ 2)
  set c : ℝ := if rφ = 0 then 1 else φX T / rφ
  set s : ℝ := if rφ = 0 then 0 else φY T / rφ
  have hunit : c ^ 2 + s ^ 2 = 1 := by
    dsimp only [c, s]
    split_ifs with hr0
    · norm_num
    · have hr2 : rφ ^ 2 = φX T ^ 2 + φY T ^ 2 := Real.sq_sqrt (by positivity)
      field_simp [hr0]; linarith
  have hprojR : c * φX T + s * φY T = rφ := by
    dsimp only [c, s]
    split_ifs with hr0
    · have h0 : φX T ^ 2 + φY T ^ 2 = 0 := by
        have hsq := Real.sq_sqrt (show 0 ≤ φX T ^ 2 + φY T ^ 2 by positivity)
        change rφ ^ 2 = _ at hsq; rw [hr0] at hsq; linarith
      have hx0 : φX T = 0 := by nlinarith
      rw [hx0, hr0]; ring
    · have hr2 : rφ ^ 2 = φX T ^ 2 + φY T ^ 2 := Real.sq_sqrt (by positivity)
      field_simp [hr0]; linarith
  have hprojP : -s * φX T + c * φY T = 0 := by
    dsimp only [c, s]
    split_ifs with hr0
    · have h0 : φX T ^ 2 + φY T ^ 2 = 0 := by
        have hsq := Real.sq_sqrt (show 0 ≤ φX T ^ 2 + φY T ^ 2 by positivity)
        change rφ ^ 2 = _ at hsq; rw [hr0] at hsq; linarith
      have hy0 : φY T = 0 := by nlinarith
      rw [hy0]; ring
    · field_simp [hr0]; ring
  let St : ℝ → ℝ := fun t =>
    Iθ * (ωX t ^ 2 + ωY t ^ 2) / 2 +
    (∑ i : Fin N, (kp i * ((h i * φX t) ^ 2 + (h i * φY t) ^ 2) / 2 +
      ke i * ((h i * φX t - pX i t) ^ 2 + (h i * φY t - pY i t) ^ 2) / 2)) +
    (∑ i : Fin N, ke i * uy i * (c * pX i t + s * pY i t))
  let St' : ℝ → ℝ := fun t =>
    Iθ * (ωX t * αX t + ωY t * αY t) +
    (∑ i : Fin N, (kp i * ((h i * φX t) * (h i * ωX t) + (h i * φY t) * (h i * ωY t)) +
      ke i * ((h i * φX t - pX i t) * (h i * ωX t - pX' i t) +
              (h i * φY t - pY i t) * (h i * ωY t - pY' i t)))) +
    (∑ i : Fin N, ke i * uy i * (c * pX' i t + s * pY' i t))
  have hSt_c : ContinuousOn St (Set.Icc 0 T) := by
    dsimp only [St]
    refine ((continuousOn_const.mul ((hωX_c.pow 2).add (hωY_c.pow 2)) |>.div_const 2).add ?_).add ?_
    · refine continuousOn_finsetSum _ (fun i _ => ?_)
      have hX : ContinuousOn (fun t => h i * φX t) (Set.Icc 0 T) := continuousOn_const.mul hφX_c
      have hY : ContinuousOn (fun t => h i * φY t) (Set.Icc 0 T) := continuousOn_const.mul hφY_c
      exact ((continuousOn_const.mul ((hX.pow 2).add (hY.pow 2))).div_const 2).add
        ((continuousOn_const.mul (((hX.sub (hpX_c i)).pow 2).add ((hY.sub (hpY_c i)).pow 2))).div_const 2)
    · refine continuousOn_finsetSum _ (fun i _ => ?_)
      exact continuousOn_const.mul ((continuousOn_const.mul (hpX_c i)).add
        (continuousOn_const.mul (hpY_c i)))
  have hSt'_c : ContinuousOn St' (Set.Icc 0 T) := by
    dsimp only [St']
    refine ((continuousOn_const.mul ((hωX_c.mul hαX_c).add (hωY_c.mul hαY_c))).add ?_).add ?_
    · refine continuousOn_finsetSum _ (fun i _ => ?_)
      have hX : ContinuousOn (fun t => h i * φX t) (Set.Icc 0 T) := continuousOn_const.mul hφX_c
      have hY : ContinuousOn (fun t => h i * φY t) (Set.Icc 0 T) := continuousOn_const.mul hφY_c
      have hwX : ContinuousOn (fun t => h i * ωX t) (Set.Icc 0 T) := continuousOn_const.mul hωX_c
      have hwY : ContinuousOn (fun t => h i * ωY t) (Set.Icc 0 T) := continuousOn_const.mul hωY_c
      exact (continuousOn_const.mul ((hX.mul hwX).add (hY.mul hwY))).add
        (continuousOn_const.mul (((hX.sub (hpX_c i)).mul (hwX.sub (hpX'_c i))).add
          ((hY.sub (hpY_c i)).mul (hwY.sub (hpY'_c i)))))
    · refine continuousOn_finsetSum _ (fun i _ => ?_)
      exact continuousOn_const.mul ((continuousOn_const.mul (hpX'_c i)).add
        (continuousOn_const.mul (hpY'_c i)))
  have hSt_d : ∀ t ∈ Set.Ioo 0 T, HasDerivAt St (St' t) t := by
    intro t ht
    have hkin : HasDerivAt (fun s => Iθ * (ωX s ^ 2 + ωY s ^ 2) / 2)
        (Iθ * (ωX t * αX t + ωY t * αY t)) t := by
      have h1 := (((hωX_d t ht).pow 2).add ((hωY_d t ht).pow 2)).const_mul Iθ |>.div_const 2
      convert h1 using 1
      simp only [Nat.cast_ofNat, show (2 : ℕ) - 1 = 1 from rfl, pow_one]; ring
    have hpot : HasDerivAt
        (fun s => ∑ i : Fin N, (kp i * ((h i * φX s) ^ 2 + (h i * φY s) ^ 2) / 2 +
          ke i * ((h i * φX s - pX i s) ^ 2 + (h i * φY s - pY i s) ^ 2) / 2))
        (∑ i : Fin N, (kp i * ((h i * φX t) * (h i * ωX t) + (h i * φY t) * (h i * ωY t)) +
          ke i * ((h i * φX t - pX i t) * (h i * ωX t - pX' i t) +
                  (h i * φY t - pY i t) * (h i * ωY t - pY' i t)))) t := by
      apply HasDerivAt.fun_sum
      intro i _
      have hdX : HasDerivAt (fun s => h i * φX s) (h i * ωX t) t := (hφX_d t ht).const_mul (h i)
      have hdY : HasDerivAt (fun s => h i * φY s) (h i * ωY t) t := (hφY_d t ht).const_mul (h i)
      have h1 := ((hdX.pow 2).add (hdY.pow 2)).const_mul (kp i) |>.div_const 2
      have h2 := (((hdX.sub (hpX_d i t ht)).pow 2).add
        ((hdY.sub (hpY_d i t ht)).pow 2)).const_mul (ke i) |>.div_const 2
      convert h1.add h2 using 1
      simp only [Pi.sub_apply, Nat.cast_ofNat, show (2 : ℕ) - 1 = 1 from rfl, pow_one]; ring
    have hpl : HasDerivAt
        (fun τ => ∑ i : Fin N, ke i * uy i * (c * pX i τ + s * pY i τ))
        (∑ i : Fin N, ke i * uy i * (c * pX' i t + s * pY' i t)) t := by
      apply HasDerivAt.fun_sum
      intro i _
      exact (((hpX_d i t ht).const_mul c).add ((hpY_d i t ht).const_mul s)).const_mul _
    exact (hkin.add hpot).add hpl
  let C : Fin 2 → Fin 2 → ℝ := fun r col => if r = col then Cθ else 0
  let bX : Fin 2 → ℝ := fun r => if r = 0 then Lθ else 0
  let bY : Fin 2 → ℝ := fun r => if r = 1 then Lθ else 0
  let zX : Fin 2 → ℝ := fun r => if r = 0 then Lθ / Cθ else 0
  let zY : Fin 2 → ℝ := fun r => if r = 1 then Lθ / Cθ else 0
  have hCSymm : IsSymmMat C := by intro i j; fin_cases i <;> fin_cases j <;> simp [C]
  have hCPSD : IsPSDMat C := by
    intro v; unfold quadForm bilinForm; simp [Fin.sum_univ_two, C]
    have hrew : v 0 * Cθ * v 0 + v 1 * Cθ * v 1 = Cθ * v 0 ^ 2 + Cθ * v 1 ^ 2 := by ring
    have h1 : 0 ≤ Cθ * v 0 ^ 2 := by positivity
    have h2 : 0 ≤ Cθ * v 1 ^ 2 := by positivity
    linarith
  have hCert : DampingCert C bX bY zX zY := by
    have hcne : Cθ ≠ 0 := ne_of_gt hCθ
    constructor <;> intro i <;> fin_cases i <;>
      (unfold matVec; simp [C, bX, bY, zX, zY]; try field_simp [hcne])
  let vVec : Fin 2 → ℝ → ℝ := fun i t => if i = 0 then ωX t else ωY t
  have hpower : ∀ t ∈ Set.Icc 0 T,
      St' t ≤ -(dot bX (fun i => vVec i t) * aX t + dot bY (fun i => vVec i t) * aY t) -
        quadForm C (fun i => vVec i t) := by
    intro t ht
    have hX := hodeX t ht
    have hY := hodeY t ht
    have hdbX : dot bX (fun i => vVec i t) = Lθ * ωX t := by
      unfold dot; simp [Fin.sum_univ_two, bX, vVec]
    have hdbY : dot bY (fun i => vVec i t) = Lθ * ωY t := by
      unfold dot; simp [Fin.sum_univ_two, bY, vVec]
    have hqC : quadForm C (fun i => vVec i t) = Cθ * ωX t ^ 2 + Cθ * ωY t ^ 2 := by
      unfold quadForm bilinForm; simp [Fin.sum_univ_two, C, vVec]; ring
    rw [hdbX, hdbY, hqC]
    have hpow_sum :
        ∑ i : Fin N, (kp i * ((h i * φX t) * (h i * ωX t) + (h i * φY t) * (h i * ωY t)) +
          ke i * ((h i * φX t - pX i t) * (h i * ωX t - pX' i t) +
                  (h i * φY t - pY i t) * (h i * ωY t - pY' i t))) =
        ωX t * (∑ i : Fin N, h i * (kp i * (h i * φX t) + ke i * (h i * φX t - pX i t))) +
        ωY t * (∑ i : Fin N, h i * (kp i * (h i * φY t) + ke i * (h i * φY t - pY i t))) -
        ∑ i : Fin N, ke i * ((h i * φX t - pX i t) * pX' i t + (h i * φY t - pY i t) * pY' i t) := by
      simp_rw [Finset.mul_sum]
      rw [← Finset.sum_add_distrib, ← Finset.sum_sub_distrib]
      exact Finset.sum_congr rfl (fun i _ => by ring)
    have hpl_le :
        ∑ i : Fin N, ke i * uy i * (c * pX' i t + s * pY' i t) ≤
        ∑ i : Fin N, ke i * ((h i * φX t - pX i t) * pX' i t + (h i * φY t - pY i t) * pY' i t) := by
      apply Finset.sum_le_sum
      intro i _
      have hproj := biaxial_drucker_normality_projection (huy i) hunit (hnorm i t ht)
      have hmul := mul_le_mul_of_nonneg_left hproj (hke i)
      linarith
    dsimp only [St']
    rw [hpow_sum]
    have hX' : Iθ * αX t + Cθ * ωX t +
        ∑ i : Fin N, h i * (kp i * (h i * φX t) + ke i * (h i * φX t - pX i t)) =
        -Lθ * aX t := hX
    have hY' : Iθ * αY t + Cθ * ωY t +
        ∑ i : Fin N, h i * (kp i * (h i * φY t) + ke i * (h i * φY t - pY i t)) =
        -Lθ * aY t := hY
    have hlin :
        Iθ * (ωX t * αX t + ωY t * αY t) +
        ωX t * (∑ i : Fin N, h i * (kp i * (h i * φX t) + ke i * (h i * φX t - pX i t))) +
        ωY t * (∑ i : Fin N, h i * (kp i * (h i * φY t) + ke i * (h i * φY t - pY i t))) +
        (Lθ * ωX t * aX t + Lθ * ωY t * aY t) +
        (Cθ * ωX t ^ 2 + Cθ * ωY t ^ 2) = 0 := by
      linear_combination ωX t * hX' + ωY t * hY'
    linarith
  have hcomp_eq : ∀ t : ℝ,
      compForm (dot bX zX) (dot bX zY) (dot bY zY) (aX t) (aY t) =
        (Lθ ^ 2 / Cθ) * (aX t ^ 2 + aY t ^ 2) := by
    intro t; unfold compForm dot; simp [bX, bY, zX, zY]; ring
  have hcomp_c : ContinuousOn
      (fun t => compForm (dot bX zX) (dot bX zY) (dot bY zY) (aX t) (aY t)) (Set.Icc 0 T) := by
    simp_rw [hcomp_eq]; fun_prop (disch := assumption)
  have hbar := biaxial_torsional_damping_barrier hT hCSymm hCPSD hCert hSt_c hSt_d
    (hSt'_c.intervalIntegrable_of_Icc hT) (hcomp_c.intervalIntegrable_of_Icc hT) hpower
  simp_rw [hcomp_eq] at hbar
  rw [intervalIntegral.integral_const_mul] at hbar
  have hS0 : St 0 = 0 := by
    dsimp only [St]
    rcases hinit with ⟨hφX0, hφY0, hωX0, hωY0, hp0⟩
    rw [hφX0, hφY0, hωX0, hωY0]
    have hs1 : ∑ i : Fin N, (kp i * ((h i * 0) ^ 2 + (h i * 0) ^ 2) / 2 +
        ke i * ((h i * 0 - pX i 0) ^ 2 + (h i * 0 - pY i 0) ^ 2) / 2) = 0 :=
      Finset.sum_eq_zero (fun i _ => by rw [(hp0 i).1, (hp0 i).2]; ring)
    have hs2 : ∑ i : Fin N, ke i * uy i * (c * pX i 0 + s * pY i 0) = 0 :=
      Finset.sum_eq_zero (fun i _ => by rw [(hp0 i).1, (hp0 i).2]; ring)
    rw [hs1, hs2]; ring
  have hST : ∑ i : Fin N, biaxialPotential (ke i) (kp i) (uy i) (h i * rφ) ≤ St T := by
    have hkin : 0 ≤ Iθ * (ωX T ^ 2 + ωY T ^ 2) / 2 := by positivity
    have hsum : ∑ i : Fin N, biaxialPotential (ke i) (kp i) (uy i) (h i * rφ) ≤
        (∑ i : Fin N, (kp i * ((h i * φX T) ^ 2 + (h i * φY T) ^ 2) / 2 +
          ke i * ((h i * φX T - pX i T) ^ 2 + (h i * φY T - pY i T) ^ 2) / 2)) +
        (∑ i : Fin N, ke i * uy i * (c * pX i T + s * pY i T)) := by
      rw [← Finset.sum_add_distrib]
      apply Finset.sum_le_sum
      intro i _
      have hid := biaxial_radial_storage_identity hunit (ke i) (kp i) (uy i)
        (h i * φX T) (h i * φY T) (pX i T) (pY i T)
      have hR : c * (h i * φX T) + s * (h i * φY T) = h i * rφ := by
        linear_combination h i * hprojR
      have hP : -s * (h i * φX T) + c * (h i * φY T) = 0 := by
        linear_combination h i * hprojP
      rw [hR, hP] at hid
      have hkei : 0 ≤ ke i := hke i
      have hsq1 : 0 ≤ ke i * (h i * rφ - (c * pX i T + s * pY i T) - uy i) ^ 2 / 2 := by
        positivity
      have hsq2 : 0 ≤ ke i * (-s * (h i * φX T - pX i T) + c * (h i * φY T - pY i T)) ^ 2 / 2 := by
        positivity
      linarith
    dsimp only [St]
    linarith
  rw [hS0, sub_zero] at hbar
  have hmul : 4 * (∑ i : Fin N, biaxialPotential (ke i) (kp i) (uy i) (h i * rφ)) ≤
      (Lθ ^ 2 / Cθ) * ∫ t in (0 : ℝ)..T, (aX t ^ 2 + aY t ^ 2) := by linarith
  have hfac_pos : 0 < Cθ / Lθ ^ 2 := by positivity
  have hscaled := mul_le_mul_of_nonneg_left hmul hfac_pos.le
  have hcancel : (Cθ / Lθ ^ 2) * ((Lθ ^ 2 / Cθ) * ∫ t in (0 : ℝ)..T, (aX t ^ 2 + aY t ^ 2)) =
      ∫ t in (0 : ℝ)..T, (aX t ^ 2 + aY t ^ 2) := by
    field_simp [ne_of_gt hCθ, ne_of_gt hLθ_pos]
  have hlhs : (Cθ / Lθ ^ 2) * (4 * ∑ i : Fin N, biaxialPotential (ke i) (kp i) (uy i) (h i * rφ)) =
      (4 * Cθ / Lθ ^ 2) * ∑ i : Fin N, biaxialPotential (ke i) (kp i) (uy i) (h i * rφ) := by ring
  dsimp only [rφ] at hscaled hlhs
  linarith

private lemma faulhaber_linear_sum (N : ℕ) :
    (∑ i : Fin N, ((i.val : ℝ) + 1)) = (N : ℝ) * ((N : ℝ) + 1) / 2 := by
  induction N with
  | zero => simp
  | succ n ih =>
    rw [Fin.sum_univ_castSucc]
    simp only [Fin.val_castSucc, Fin.val_last, ih, Nat.cast_succ]
    ring

private lemma faulhaber_square_sum (N : ℕ) :
    (∑ i : Fin N, ((i.val : ℝ) + 1) ^ 2) =
      (N : ℝ) * ((N : ℝ) + 1) * (2 * (N : ℝ) + 1) / 6 := by
  induction N with
  | zero => simp
  | succ n ih =>
    rw [Fin.sum_univ_castSucc]
    simp only [Fin.val_castSucc, Fin.val_last, ih, Nat.cast_succ]
    ring

/-- **Theorem 31 (Uniform-Tilt `N`-Story Spine vs. Soft-Story Comparator Ratio):**
For a uniform `N`-story frame (`N ≥ 1`, floor masses `m > 0`, story heights `h > 0`,
mass-proportional damping `cM > 0`, story potential `V > 0`, corner parameter `ηc² ≥ 0`),
the ratio between the kinematically constrained uniform-tilt `N`-story spine barrier and the
stipulated single-story-with-corner-factor comparator equals
  `Λ_3D_spine(N, ηc) = (2 N (2 N + 1) / (3 (N + 1))) * (1 + ηc²) ≥ N * (1 + ηc²)`. -/
theorem biaxial_3d_rocking_spine_amplification_ge_N {N : ℕ} (hN : 0 < N)
    {m h cM V ηc2 : ℝ} (hm : 0 < m) (hh : 0 < h) (hcM : 0 < cM) (hV : 0 < V) (hη : 0 ≤ ηc2) :
    let H : Fin N → ℝ := fun i => ((i.val : ℝ) + 1) * h
    let Lθ : ℝ := ∑ i : Fin N, m * H i
    let Iθ : ℝ := ∑ i : Fin N, m * H i ^ 2
    let E_spine : ℝ := (4 * (cM * Iθ) / Lθ ^ 2) * ((N : ℝ) * V)
    let E_asym_soft : ℝ := ((4 * cM / ((N : ℝ) * m)) * V) / (1 + ηc2)
    E_spine / E_asym_soft =
      (2 * (N : ℝ) * (2 * (N : ℝ) + 1) / (3 * ((N : ℝ) + 1))) * (1 + ηc2) ∧
    (N : ℝ) * (1 + ηc2) ≤ E_spine / E_asym_soft := by
  intro H Lθ Iθ E_spine E_asym_soft
  have hNpos : (0 : ℝ) < (N : ℝ) := Nat.cast_pos.mpr hN
  have hLθ : Lθ = m * h * ((N : ℝ) * ((N : ℝ) + 1) / 2) := by
    dsimp only [Lθ, H]
    have h1 : ∑ i : Fin N, m * (((i.val : ℝ) + 1) * h) =
        (m * h) * ∑ i : Fin N, ((i.val : ℝ) + 1) := by
      rw [Finset.mul_sum]; exact Finset.sum_congr rfl (fun i _ => by ring)
    rw [h1, faulhaber_linear_sum N]
  have hIθ : Iθ = m * h ^ 2 * ((N : ℝ) * ((N : ℝ) + 1) * (2 * (N : ℝ) + 1) / 6) := by
    dsimp only [Iθ, H]
    have h1 : ∑ i : Fin N, m * (((i.val : ℝ) + 1) * h) ^ 2 =
        (m * h ^ 2) * ∑ i : Fin N, ((i.val : ℝ) + 1) ^ 2 := by
      rw [Finset.mul_sum]; exact Finset.sum_congr rfl (fun i _ => by ring)
    rw [h1, faulhaber_square_sum N]
  have hratio : E_spine / E_asym_soft =
      (2 * (N : ℝ) * (2 * (N : ℝ) + 1) / (3 * ((N : ℝ) + 1))) * (1 + ηc2) := by
    dsimp only [E_spine, E_asym_soft]
    rw [hLθ, hIθ]
    have h1η : (1 + ηc2 : ℝ) ≠ 0 := by linarith
    have hN1 : ((N : ℝ) + 1) ≠ 0 := by positivity
    field_simp [ne_of_gt hm, ne_of_gt hh, ne_of_gt hcM, ne_of_gt hV, ne_of_gt hNpos, h1η, hN1]
    ring
  refine ⟨hratio, ?_⟩
  rw [hratio]
  have hspine_ge : (N : ℝ) ≤ 2 * (N : ℝ) * (2 * (N : ℝ) + 1) / (3 * ((N : ℝ) + 1)) := by
    rw [le_div_iff₀ (by positivity)]
    have hNge1 : (1 : ℝ) ≤ (N : ℝ) := by exact_mod_cast hN
    nlinarith
  exact mul_le_mul_of_nonneg_right hspine_ge (by linarith)

/-! ### 3. Universal 2D Biaxial Mixed Viscous–Polar Barrier & PT Self-Centering Isotropy -/

/-- **Theorem 32 (Universal 2D Biaxial Mixed Viscous + Polar-Friction Barrier):**
For ANY 2D biaxial system with viscous damping `ζ ≥ 0` and isotropic Coulomb / PT-flag
dissipation `μ ≥ 0`, and storage `E(t) ≥ (vX(t)² + vY(t)²)/2` (`E(0) = 0`) obeying
  `E'(t) ≤ -(vX t * aX t + vY t * aY t) - 2 ζ (vX t² + vY t²) - μ √(vX t² + vY t²)`,
regularizing `H_ε(t) = 8 ζ E(t) + 4 μ (√(2 E(t) + ε²) - ε)` and taking `ε → 0⁺` proves:
  `8 * ζ * E T + 4 * μ * Real.sqrt (2 * E T) ≤ ∫ t in (0 : ℝ)..T, (aX t ^ 2 + aY t ^ 2)`. -/
theorem biaxial_2d_radial_mixed_barrier {ζ μ T : ℝ}
    (hζ : 0 ≤ ζ) (hμ : 0 ≤ μ) (hT : 0 ≤ T)
    {E E' vX vY aX aY : ℝ → ℝ}
    (hE_c : ContinuousOn E (Set.Icc 0 T))
    (hE_d : ∀ t ∈ Set.Ioo 0 T, HasDerivAt E (E' t) t)
    (hE'_c : ContinuousOn E' (Set.Icc 0 T))
    (haX_c : ContinuousOn aX (Set.Icc 0 T)) (haY_c : ContinuousOn aY (Set.Icc 0 T))
    (hE0 : E 0 = 0)
    (hkin : ∀ t ∈ Set.Icc 0 T, (vX t ^ 2 + vY t ^ 2) / 2 ≤ E t)
    (hpower : ∀ t ∈ Set.Icc 0 T,
      E' t ≤ -(vX t * aX t + vY t * aY t) - 2 * ζ * (vX t ^ 2 + vY t ^ 2) -
        μ * Real.sqrt (vX t ^ 2 + vY t ^ 2)) :
    8 * ζ * E T + 4 * μ * Real.sqrt (2 * E T) ≤ ∫ t in (0 : ℝ)..T, (aX t ^ 2 + aY t ^ 2) := by
  have hET_nn : 0 ≤ E T := le_trans (by positivity) (hkin T ⟨hT, le_refl T⟩)
  have hstep_eps : ∀ ε : ℝ, 0 < ε →
      8 * ζ * E T + 4 * μ * (Real.sqrt (2 * E T + ε ^ 2) - ε) ≤
        ∫ t in (0 : ℝ)..T, (aX t ^ 2 + aY t ^ 2) := by
    intro ε hε
    let R : ℝ → ℝ := fun t => Real.sqrt (2 * E t + ε ^ 2)
    let H : ℝ → ℝ := fun t => 8 * ζ * E t + 4 * μ * (R t - ε)
    let H' : ℝ → ℝ := fun t => (8 * ζ + 4 * μ / R t) * E' t
    have hR_pos : ∀ t ∈ Set.Icc 0 T, 0 < R t := by
      intro t ht
      have hEt : 0 ≤ E t := le_trans (by positivity) (hkin t ht)
      exact Real.sqrt_pos.mpr (by positivity)
    have hR_c : ContinuousOn R (Set.Icc 0 T) := by
      dsimp only [R]; fun_prop (disch := assumption)
    have hH_c : ContinuousOn H (Set.Icc 0 T) := by
      dsimp only [H]; fun_prop (disch := assumption)
    have hH'_c : ContinuousOn H' (Set.Icc 0 T) := by
      dsimp only [H']
      refine (continuousOn_const.add (continuousOn_const.div hR_c ?_)).mul hE'_c
      intro t ht; exact ne_of_gt (hR_pos t ht)
    have hH_d : ∀ t ∈ Set.Ioo 0 T, HasDerivAt H (H' t) t := by
      intro t ht
      have ht' : t ∈ Set.Icc 0 T := ⟨ht.1.le, ht.2.le⟩
      have hEt : 0 ≤ E t := le_trans (by positivity) (hkin t ht')
      have hpos : 2 * E t + ε ^ 2 ≠ 0 := ne_of_gt (by positivity)
      have hinner : HasDerivAt (fun s => 2 * E s + ε ^ 2) (2 * E' t) t :=
        ((hE_d t ht).const_mul 2).add_const (ε ^ 2)
      have hRd : HasDerivAt R (E' t / R t) t := by
        have hs : HasDerivAt R (1 / (2 * R t) * (2 * E' t)) t := by
          simpa [Function.comp_def, R] using (Real.hasDerivAt_sqrt hpos).comp t hinner
        convert hs using 1
        field_simp [ne_of_gt (hR_pos t ht')]
      have h1 := ((hE_d t ht).const_mul (8 * ζ)).add ((hRd.sub_const ε).const_mul (4 * μ))
      convert h1 using 1
      dsimp only [H']; ring
    have hpt : ∀ t ∈ Set.Icc 0 T, H' t ≤ aX t ^ 2 + aY t ^ 2 := by
      intro t ht
      set vn := Real.sqrt (vX t ^ 2 + vY t ^ 2)
      set an := Real.sqrt (aX t ^ 2 + aY t ^ 2)
      set rt := R t
      have hrt_pos : 0 < rt := hR_pos t ht
      have hvn_nn : 0 ≤ vn := Real.sqrt_nonneg _
      have han_nn : 0 ≤ an := Real.sqrt_nonneg _
      have hvn_sq : vn ^ 2 = vX t ^ 2 + vY t ^ 2 := Real.sq_sqrt (by positivity)
      have han_sq : an ^ 2 = aX t ^ 2 + aY t ^ 2 := Real.sq_sqrt (by positivity)
      have hcs : -(vX t * aX t + vY t * aY t) ≤ vn * an := by
        have hsq : (-(vX t * aX t + vY t * aY t)) ^ 2 ≤ (vn * an) ^ 2 := by
          rw [mul_pow, hvn_sq, han_sq]
          have hid : (vX t ^ 2 + vY t ^ 2) * (aX t ^ 2 + aY t ^ 2) -
              (-(vX t * aX t + vY t * aY t)) ^ 2 = (vX t * aY t - vY t * aX t) ^ 2 := by ring
          nlinarith [sq_nonneg (vX t * aY t - vY t * aX t)]
        nlinarith [mul_nonneg hvn_nn han_nn]
      have hvn_le_rt : vn ≤ rt := by
        have h2E : vX t ^ 2 + vY t ^ 2 ≤ 2 * E t + ε ^ 2 := by linarith [hkin t ht, sq_nonneg ε]
        exact Real.sqrt_le_sqrt h2E
      have hμ_ge : (μ / rt) * vn ^ 2 ≤ μ * vn := by
        have h1 : vn ^ 2 / rt ≤ vn := by
          rw [div_le_iff₀ hrt_pos]; nlinarith
        have h2 := mul_le_mul_of_nonneg_left h1 hμ
        linarith [show μ * (vn ^ 2 / rt) = (μ / rt) * vn ^ 2 by ring]
      set c := 2 * ζ + μ / rt
      have hc_nn : 0 ≤ c := by dsimp only [c]; positivity
      have hE'_le : E' t ≤ an * vn - c * vn ^ 2 := by
        have hp := hpower t ht
        change E' t ≤ -(vX t * aX t + vY t * aY t) - 2 * ζ * (vX t ^ 2 + vY t ^ 2) - μ * vn at hp
        rw [← hvn_sq] at hp
        dsimp only [c]
        linarith
      have h4c : 8 * ζ + 4 * μ / rt = 4 * c := by dsimp only [c]; ring
      dsimp only [H']
      change (8 * ζ + 4 * μ / rt) * E' t ≤ aX t ^ 2 + aY t ^ 2
      rw [h4c, ← han_sq]
      have hmul := mul_le_mul_of_nonneg_left hE'_le (show 0 ≤ 4 * c by linarith)
      have hsq : 0 ≤ (an - 2 * c * vn) ^ 2 := sq_nonneg _
      nlinarith
    have hH'_int : IntervalIntegrable H' volume 0 T := hH'_c.intervalIntegrable_of_Icc hT
    have hftc : ∫ t in (0 : ℝ)..T, H' t = H T - H 0 :=
      intervalIntegral.integral_eq_sub_of_hasDerivAt_of_le hT hH_c hH_d hH'_int
    have hnorm_c : ContinuousOn (fun t => aX t ^ 2 + aY t ^ 2) (Set.Icc 0 T) := by
      fun_prop (disch := assumption)
    have hnorm_int : IntervalIntegrable (fun t => aX t ^ 2 + aY t ^ 2) volume 0 T :=
      hnorm_c.intervalIntegrable_of_Icc hT
    have hmono := intervalIntegral.integral_mono_on hT hH'_int hnorm_int hpt
    rw [hftc] at hmono
    have hH0 : H 0 = 0 := by
      dsimp only [H, R]; rw [hE0]; simp [Real.sqrt_sq hε.le]
    rw [hH0, sub_zero] at hmono
    exact hmono
  -- Let ε → 0⁺ via clean ε-squeeze: √(2 E T) ≤ √(2 E T + ε²) so
  -- 8 ζ E T + 4 μ √(2 E T) ≤ ∫ + 4 μ ε for every ε > 0!
  by_contra hlt
  push Not at hlt
  set gap := (8 * ζ * E T + 4 * μ * Real.sqrt (2 * E T)) - ∫ t in (0 : ℝ)..T, (aX t ^ 2 + aY t ^ 2)
  have hgap : 0 < gap := by dsimp only [gap]; linarith
  by_cases hμ0 : μ = 0
  · have h1 := hstep_eps 1 one_pos
    rw [hμ0] at h1 hlt; linarith
  · have hμpos : 0 < μ := lt_of_le_of_ne hμ (Ne.symm hμ0)
    have hε : 0 < gap / (8 * μ) := by positivity
    have h1 := hstep_eps (gap / (8 * μ)) hε
    have hrt : Real.sqrt (2 * E T) ≤ Real.sqrt (2 * E T + (gap / (8 * μ)) ^ 2) :=
      Real.sqrt_le_sqrt (by linarith [sq_nonneg (gap / (8 * μ))])
    have h4rt : 4 * μ * Real.sqrt (2 * E T) ≤
        4 * μ * Real.sqrt (2 * E T + (gap / (8 * μ)) ^ 2) :=
      mul_le_mul_of_nonneg_left hrt (by positivity)
    have h4με : 4 * μ * (gap / (8 * μ)) = gap / 2 := by
      field_simp [ne_of_gt hμpos]; ring
    have h1' : 8 * ζ * E T + 4 * μ * Real.sqrt (2 * E T + (gap / (8 * μ)) ^ 2) - gap / 2 ≤
        ∫ t in (0 : ℝ)..T, (aX t ^ 2 + aY t ^ 2) := by
      rw [← h4με]; linear_combination h1
    have hstep : 8 * ζ * E T + 4 * μ * Real.sqrt (2 * E T) - gap / 2 ≤
        ∫ t in (0 : ℝ)..T, (aX t ^ 2 + aY t ^ 2) :=
      le_trans (sub_le_sub_right (add_le_add (le_refl _) h4rt) _) h1'
    have h2 : gap ≤ gap / 2 := by
      have hsub := sub_le_iff_le_add.mp hstep
      have hgap_def : gap = (8 * ζ * E T + 4 * μ * Real.sqrt (2 * E T)) -
          ∫ t in (0 : ℝ)..T, (aX t ^ 2 + aY t ^ 2) := rfl
      rw [hgap_def]
      exact sub_le_iff_le_add'.mpr hsub
    exact not_lt.mpr h2 (half_lt_self hgap)

/-- **Theorem 33 (Undamped 2D Biaxial Post-Tensioned Self-Centering Polar Barrier):**
Directly on a coupled 2D biaxial PT self-centering spine at **ZERO viscous damping (`ζ = 0`)**:
  `vX' + ∂U_X + fX = -aX`,  `vY' + ∂U_Y + fY = -aY`,
with nonnegative radial self-centering potential `U(t) ≥ 0` (`U(0) = 0`) and isotropic PT-flag
dissipation `μ √(vX² + vY²) ≤ vX fX + vY fY` (`μ > 0`), proves the strictly positive undamped
biaxial Arias floor:
  `4 * μ * Real.sqrt (2 * U T) ≤ ∫ t in (0 : ℝ)..T, (aX t ^ 2 + aY t ^ 2)`. -/
theorem biaxial_pt_undamped_polar_barrier {μ T : ℝ} (hμ : 0 ≤ μ) (hT : 0 ≤ T)
    {vX vY aUX aUY fX fY gX gY U U' aX aY : ℝ → ℝ}
    (hvX_c : ContinuousOn vX (Set.Icc 0 T)) (hvY_c : ContinuousOn vY (Set.Icc 0 T))
    (haUX_c : ContinuousOn aUX (Set.Icc 0 T)) (haUY_c : ContinuousOn aUY (Set.Icc 0 T))
    (hU_c : ContinuousOn U (Set.Icc 0 T)) (hU'_c : ContinuousOn U' (Set.Icc 0 T))
    (haX_c : ContinuousOn aX (Set.Icc 0 T)) (haY_c : ContinuousOn aY (Set.Icc 0 T))
    (hvX_d : ∀ t ∈ Set.Ioo 0 T, HasDerivAt vX (aUX t) t)
    (hvY_d : ∀ t ∈ Set.Ioo 0 T, HasDerivAt vY (aUY t) t)
    (hU_d : ∀ t ∈ Set.Ioo 0 T, HasDerivAt U (U' t) t)
    (hodeX : ∀ t ∈ Set.Icc 0 T, aUX t + gX t + fX t = -aX t)
    (hodeY : ∀ t ∈ Set.Icc 0 T, aUY t + gY t + fY t = -aY t)
    (hpot : ∀ t ∈ Set.Icc 0 T, U' t = vX t * gX t + vY t * gY t)
    (hflag : ∀ t ∈ Set.Icc 0 T, μ * Real.sqrt (vX t ^ 2 + vY t ^ 2) ≤ vX t * fX t + vY t * fY t)
    (hU_nn : ∀ t ∈ Set.Icc 0 T, 0 ≤ U t)
    (hinit : vX 0 = 0 ∧ vY 0 = 0 ∧ U 0 = 0) :
    4 * μ * Real.sqrt (2 * U T) ≤ ∫ t in (0 : ℝ)..T, (aX t ^ 2 + aY t ^ 2) := by
  let E : ℝ → ℝ := fun t => (vX t ^ 2 + vY t ^ 2) / 2 + U t
  let E' : ℝ → ℝ := fun t => (vX t * aUX t + vY t * aUY t) + U' t
  have hE_c : ContinuousOn E (Set.Icc 0 T) := by
    dsimp only [E]; fun_prop (disch := assumption)
  have hE'_c : ContinuousOn E' (Set.Icc 0 T) := by
    dsimp only [E']; fun_prop (disch := assumption)
  have hE_d : ∀ t ∈ Set.Ioo 0 T, HasDerivAt E (E' t) t := by
    intro t ht
    have hkin := (((hvX_d t ht).pow 2).add ((hvY_d t ht).pow 2)).div_const 2
    convert hkin.add (hU_d t ht) using 1
    dsimp only [E']
    simp only [Nat.cast_ofNat, show (2 : ℕ) - 1 = 1 from rfl, pow_one]; ring
  have hbar := biaxial_2d_radial_mixed_barrier (ζ := 0) (μ := μ) (T := T)
    le_rfl hμ hT hE_c hE_d hE'_c haX_c haY_c
    (by dsimp only [E]; rw [hinit.1, hinit.2.1, hinit.2.2]; ring)
    (fun t ht => by dsimp only [E]; linarith [hU_nn t ht])
    (fun t ht => by
      dsimp only [E']
      have hX := hodeX t ht
      have hY := hodeY t ht
      have hp := hpot t ht
      have hf := hflag t ht
      have hid : vX t * aUX t + vY t * aUY t + U' t =
          -(vX t * aX t + vY t * aY t) - (vX t * fX t + vY t * fY t) := by
        linear_combination vX t * hX + vY t * hY + hp
      linarith)
  have hU_le_E : 2 * U T ≤ 2 * E T := by
    dsimp only [E]; linarith [sq_nonneg (vX T), sq_nonneg (vY T)]
  have hrt : Real.sqrt (2 * U T) ≤ Real.sqrt (2 * E T) := Real.sqrt_le_sqrt hU_le_E
  nlinarith

/-- **Theorem 34 (Exact `SO(2)` Rotational Invariance of Total Biaxial Input Intensity):**
Under ANY horizontal ground-motion rotation `φ ∈ ℝ`,
  `aX_φ(t) = cos φ * aX(t) - sin φ * aY(t)`,  `aY_φ(t) = sin φ * aX(t) + cos φ * aY(t)`,
the total two-component input intensity is **IDENTICALLY INVARIANT** pointwise and integrally:
  `∫₀ᵀ (aX_φ(t)² + aY_φ(t)²) dt = ∫₀ᵀ (aX(t)² + aY(t)²) dt`. -/
theorem biaxial_pt_self_centering_isotropy (aX aY : ℝ → ℝ) (φ T : ℝ) :
    let aXφ : ℝ → ℝ := fun t => Real.cos φ * aX t - Real.sin φ * aY t
    let aYφ : ℝ → ℝ := fun t => Real.sin φ * aX t + Real.cos φ * aY t
    (∀ t : ℝ, aXφ t ^ 2 + aYφ t ^ 2 = aX t ^ 2 + aY t ^ 2) ∧
    (∫ t in (0 : ℝ)..T, (aXφ t ^ 2 + aYφ t ^ 2)) = ∫ t in (0 : ℝ)..T, (aX t ^ 2 + aY t ^ 2) := by
  intro aXφ aYφ
  have hpt : ∀ t : ℝ, aXφ t ^ 2 + aYφ t ^ 2 = aX t ^ 2 + aY t ^ 2 := by
    intro t
    dsimp only [aXφ, aYφ]
    have hcs := Real.sin_sq_add_cos_sq φ
    linear_combination (aX t ^ 2 + aY t ^ 2) * hcs
  refine ⟨hpt, ?_⟩
  simp_rw [hpt]

/-- **Theorem 35 (Non-Vacuity Witness for Undamped Biaxial PT Self-Centering Spine):**
Constructs a concrete smooth 2D trajectory `(uX(t), uY(t)) = (t²/2, t²/2)` on `[0, 1]` from
exact rest (`u = 0, v = 0, U = 0`) with linear self-centering stiffness `k = 1` (`U(t) = (uX² + uY²)/2`)
and constant isotropic PT-flag dissipation `μ = 1` (`fX = fY = 1/√2`), discharging EVERY
hypothesis of `biaxial_pt_undamped_polar_barrier` with `U(1) = 1/4 > 0`! -/
theorem biaxial_spine_nonvacuous_pt_witness :
    let U : ℝ → ℝ := fun t => t ^ 4 / 4
    let aX : ℝ → ℝ := fun t => -(1 + t ^ 2 / 2 + 1 / Real.sqrt 2)
    let aY : ℝ → ℝ := fun t => -(1 + t ^ 2 / 2 + 1 / Real.sqrt 2)
    U 0 = 0 ∧ 0 < U 1 ∧
    4 * (1 : ℝ) * Real.sqrt (2 * U 1) ≤ ∫ t in (0 : ℝ)..1, (aX t ^ 2 + aY t ^ 2) := by
  intro U aX aY
  let vX : ℝ → ℝ := fun t => t
  let vY : ℝ → ℝ := fun t => t
  have hsq2 : Real.sqrt 2 ^ 2 = 2 := Real.sq_sqrt (by norm_num)
  have hne2 : Real.sqrt 2 ≠ 0 := ne_of_gt (Real.sqrt_pos.mpr (by norm_num))
  refine ⟨by dsimp only [U]; norm_num, by dsimp only [U]; norm_num, ?_⟩
  exact biaxial_pt_undamped_polar_barrier (μ := 1) (T := 1) zero_le_one zero_le_one
    (vX := vX) (vY := vY) (aUX := fun _ => 1) (aUY := fun _ => 1)
    (fX := fun _ => 1 / Real.sqrt 2) (fY := fun _ => 1 / Real.sqrt 2)
    (gX := fun t => t ^ 2 / 2) (gY := fun t => t ^ 2 / 2)
    (U := U) (U' := fun t => t ^ 3) (aX := aX) (aY := aY)
    (by dsimp only [vX]; fun_prop) (by dsimp only [vY]; fun_prop)
    continuousOn_const continuousOn_const
    (by dsimp only [U]; fun_prop) (by fun_prop)
    (by dsimp only [aX]; fun_prop) (by dsimp only [aY]; fun_prop)
    (fun t _ => by dsimp only [vX]; exact hasDerivAt_id t)
    (fun t _ => by dsimp only [vY]; exact hasDerivAt_id t)
    (fun t _ => by
      dsimp only [U]
      convert (hasDerivAt_pow 4 t).div_const 4 using 1
      norm_num)
    (fun t _ => by dsimp only [aX]; ring)
    (fun t _ => by dsimp only [aY]; ring)
    (fun t _ => by dsimp only [vX, vY]; ring)
    (fun t ht => by
      dsimp only [vX, vY]
      have ht0 : 0 ≤ t := ht.1
      have hrt : Real.sqrt (t ^ 2 + t ^ 2) = t * Real.sqrt 2 := by
        rw [show t ^ 2 + t ^ 2 = t ^ 2 * 2 by ring, Real.sqrt_mul (sq_nonneg t), Real.sqrt_sq ht0]
      rw [hrt]
      have hid : t * (1 / Real.sqrt 2) + t * (1 / Real.sqrt 2) = t * Real.sqrt 2 := by
        field_simp [hne2]; linear_combination -t * hsq2
      linarith)
    (fun t _ => by dsimp only [U]; positivity)
    ⟨rfl, rfl, by dsimp only [U]; norm_num⟩

end BiaxialTorsion
