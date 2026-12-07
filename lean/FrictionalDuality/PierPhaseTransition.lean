import FrictionalDuality.Geometry
import FrictionalDuality.Relaxation
import Mathlib.Analysis.Real.Sqrt
import Mathlib.Tactic.FinCases
import Mathlib.Tactic.Positivity
import Mathlib.Tactic.FieldSimp

/-!
# The 2-Block Buttressed Pier: Exact Non-Associative Phase Transition,
# Discontinuous Degree-2 RLT Jump at `μ = 1 / √2`, and Big-M-Free Sign-Split Repair

This module constructs the canonical 2-block buttressed pier directly from raw planar
coordinates (`Block` and `Joint`) and proves over `ℝ` (with zero `sorry`):
1. `pier_radenkovic_eq_zero`: the frictionless Radenković lower bound is identically `0`.
2. `pier_min_branch1` and `pier_min_branch2`: exact closed-form physical collapse witnesses
   on both lower branches (`(1 + 3μ + μ²) / (1 + μ²)` for `μ ≤ 1/2` and `(4 + 3μ) / (4 - 3μ)`
   for `μ ≥ 1/2`).
3. `pier_unsafe_fixed_point_at_three_fifths`: at `μ = 3/5`, BOTH `λ = 29/11` and `λ = 317/100`
   are exact `CollapseState`s for the IDENTICAL velocity field `u` (demonstrating why fixed-point
   iteration can converge to an unsafe non-minimal collapse state).
4. `pier_regression_mu_six_fifths`: exact `CollapseState` at `μ = 6/5` with `λ = 7`.
5. `pier_floor0_unloadable_iff`: block-0 floor is statically unloadable (`N_0 = 0`) if and only if
   `1 ≤ 2 * μ²`, with a singleton unloaded face at `μ = 1/√2` and a positive-length unloaded
   interval `[3/μ, min(6μ, 7)]` for `μ > 1/√2`.
6. `pier_threshold_dual_exact`: exact 36-multiplier `PositivstellensatzCert` over `ℚ(√2)` at
   `μ = 1/√2` proving `41/23 + (24/23)√2 ≤ cs.lam` (zero duality gap at the threshold!).
7. `pier_right_branch_lifted_feasible` and `pier_rlt_discontinuity_at_inv_sqrt2`: for ALL
   `μ ∈ (1/√2, 1)`, an explicit exact `LiftedFeasible` point achieving
   `(21 + 37μ + 18μ²) / (15 + 19μ - 18μ²)`, proving a strict discontinuous drop of `> 0.36`
   immediately above `μ = 1/√2`!
8. `pier_sign_split_repair_at_four_fifths`: an explicit 2-leaf big-M-free `SignSplitTree`
   splitting ONLY `s+_0 = 0 ∨ s-_0 = 0` at `μ = 4/5`, certifying `4 ≤ cs.lam` and closing the
   entire drop from `1553/467` back to exact `4`.
-/

noncomputable section

namespace FrictionalDuality

open scoped BigOperators

/-- Canonical 2-block buttressed pier:
- Block 0 (pier): `[0, 1] × [0, 3]`, centroid `(1/2, 3/2)`, dead load `(0, -3, 0)`, live load `(1, 0, 0)`.
- Block 1 (buttress): `[1, 3] × [0, 3/2]`, centroid `(2, 3/4)`, dead load `(0, -3, 0)`, live load `(0, 0, 0)`.
- Joint 0 (floor → B0): center `(1/2, 0)`, normal `(0, 1)`, halfLen `1/2`.
- Joint 1 (floor → B1): center `(2, 0)`, normal `(0, 1)`, halfLen `1`.
- Joint 2 (B0 → B1): center `(1, 3/4)`, normal `(1, 0)`, halfLen `3/4`. -/
def pier (mu : ℝ) (hmu : 0 < mu) : Assembly 2 3 where
  blocks := fun k =>
    if k.val = 0 then
      { cx := 1/2, cy := 3/2, f0x := 0, f0y := -3, m0 := 0, f1x := 1, f1y := 0, m1 := 0 }
    else
      { cx := 2,   cy := 3/4, f0x := 0, f0y := -3, m0 := 0, f1x := 0, f1y := 0, m1 := 0 }
  joints := fun j =>
    if j.val = 0 then
      { blkA := none,   blkB := 0, jx := 1/2, jy := 0,   nx := 0, ny := 1, halfLen := 1/2, mu := mu, halfLen_pos := by norm_num, mu_pos := hmu }
    else if j.val = 1 then
      { blkA := none,   blkB := 1, jx := 2,   jy := 0,   nx := 0, ny := 1, halfLen := 1,   mu := mu, halfLen_pos := by norm_num, mu_pos := hmu }
    else
      { blkA := some 0, blkB := 1, jx := 1,   jy := 3/4, nx := 1, ny := 0, halfLen := 3/4, mu := mu, halfLen_pos := by norm_num, mu_pos := hmu }

/-- Helper: expand `∑ i : Fin 13, f i` explicitly. -/
private lemma sum_fin13 (f : Fin 13 → ℝ) :
    (∑ i : Fin 13, f i) =
      f 0 + f 1 + f 2 + f 3 + f 4 + f 5 + f 6 + f 7 + f 8 + f 9 + f 10 + f 11 + f 12 := by
  simp only [Fin.sum_univ_succ, Fin.sum_univ_zero]
  change f 0 + (f 1 + (f 2 + (f 3 + (f 4 + (f 5 + (f 6 + (f 7 + (f 8 + (f 9 + (f 10 + (f 11 + (f 12 + 0)))))))))))) = _
  ring

private lemma sum_fin3 (f : Fin 3 → ℝ) : (∑ j : Fin 3, f j) = f 0 + f 1 + f 2 := by
  simp only [Fin.sum_univ_three]

private lemma sum_fin2 (f : Fin 2 → ℝ) : (∑ k : Fin 2, f k) = f 0 + f 1 := by
  simp only [Fin.sum_univ_two]

/-! ### Exact Equilibrium Elimination & Parametric Static Constructor for `pier` -/

/-- Exact static equilibrium residuals of `pier mu`. -/
private lemma pier_eq_formulas {mu : ℝ} (hmu : 0 < mu) (lam : ℝ) (r : Fin 3 → JointForce) :
    eqResX (pier mu hmu) lam r 0 = lam - (r 0).shear - ((r 2).rPlus + (r 2).rMinus) ∧
    eqResY (pier mu hmu) lam r 0 = -3 + ((r 0).rPlus + (r 0).rMinus) - (r 2).shear ∧
    eqResM (pier mu hmu) lam r 0 =
      -(1/2) * (r 0).rPlus + (1/2) * (r 0).rMinus - (3/2) * (r 0).shear
      - (3/2) * (r 2).rMinus - (1/2) * (r 2).shear ∧
    eqResX (pier mu hmu) lam r 1 = -(r 1).shear + ((r 2).rPlus + (r 2).rMinus) ∧
    eqResY (pier mu hmu) lam r 1 = -3 + ((r 1).rPlus + (r 1).rMinus) + (r 2).shear ∧
    eqResM (pier mu hmu) lam r 1 =
      -(r 1).rPlus + (r 1).rMinus - (3/4) * (r 1).shear
      - (3/4) * (r 2).rPlus + (3/4) * (r 2).rMinus - (r 2).shear := by
  refine ⟨?_, ?_, ?_, ?_, ?_, ?_⟩ <;>
  · simp only [eqResX, eqResY, eqResM, sum_fin3, pier, jointFxOn, jointFyOn, jointMzOn,
      JointForce.normal, momentAbout, Joint.pxPlus, Joint.pyPlus, Joint.pxMinus, Joint.pyMinus,
      Joint.tx, Joint.ty]
    norm_num
    try ring

/-- Exact static elimination: every equilibrated force field on `pier mu` is uniquely determined
by `(lam, H, V, Q)` where `H = N_2`, `V = V_2`, `Q = (3/2) * r2+`. -/
private lemma pier_static_elim {mu : ℝ} (hmu : 0 < mu) {lam : ℝ} {r : Fin 3 → JointForce}
    (hs : StaticallyAdmissible (pier mu hmu) lam r) :
    let H := (r 2).rPlus + (r 2).rMinus
    let V := (r 2).shear
    let Q := (3/2) * (r 2).rPlus
    (r 0).rPlus = 3/2 - (3/2) * lam + Q ∧
    (r 0).rMinus = 3/2 + (3/2) * lam + V - Q ∧
    (r 0).shear = lam - H ∧
    (r 1).rPlus = 3/2 - V - (1/2) * Q ∧
    (r 1).rMinus = 3/2 + (1/2) * Q ∧
    (r 1).shear = H ∧
    (r 2).rPlus = (2/3) * Q ∧
    (r 2).rMinus = H - (2/3) * Q ∧
    (r 2).shear = V := by
  have heq := pier_eq_formulas hmu lam r
  have h0x : eqResX (pier mu hmu) lam r 0 = 0 := hs.eqX 0
  have h0y : eqResY (pier mu hmu) lam r 0 = 0 := hs.eqY 0
  have h0m : eqResM (pier mu hmu) lam r 0 = 0 := hs.eqM 0
  have h1x : eqResX (pier mu hmu) lam r 1 = 0 := hs.eqX 1
  have h1y : eqResY (pier mu hmu) lam r 1 = 0 := hs.eqY 1
  have h1m : eqResM (pier mu hmu) lam r 1 = 0 := hs.eqM 1
  dsimp only
  refine ⟨by linarith, by linarith, by linarith, by linarith, by linarith,
          by linarith, by linarith, by linarith, rfl⟩

/-- Homogenized parametric force field `pierForce c0 lam H V Q` satisfying
`c0 * f0 + lam * f1 + B^T r = 0` identically for ALL `(c0, lam, H, V, Q)`. -/
def pierForce (c0 lam H V Q : ℝ) : Fin 3 → JointForce := fun j =>
  if j.val = 0 then
    { rPlus := (3/2) * c0 - (3/2) * lam + Q, rMinus := (3/2) * c0 + (3/2) * lam + V - Q, shear := lam - H }
  else if j.val = 1 then
    { rPlus := (3/2) * c0 - V - (1/2) * Q,   rMinus := (3/2) * c0 + (1/2) * Q,             shear := H }
  else
    { rPlus := (2/3) * Q,                   rMinus := H - (2/3) * Q,                      shear := V }

private lemma pierForce_homog_eq {mu : ℝ} (hmu : 0 < mu) (c0 lam H V Q : ℝ) :
    (∀ k : Fin 2,
      c0 * ((pier mu hmu).blocks k).f0x + lam * ((pier mu hmu).blocks k).f1x +
        ∑ j : Fin 3, jointFxOn ((pier mu hmu).joints j) (pierForce c0 lam H V Q j) k = 0) ∧
    (∀ k : Fin 2,
      c0 * ((pier mu hmu).blocks k).f0y + lam * ((pier mu hmu).blocks k).f1y +
        ∑ j : Fin 3, jointFyOn ((pier mu hmu).joints j) (pierForce c0 lam H V Q j) k = 0) ∧
    (∀ k : Fin 2,
      c0 * ((pier mu hmu).blocks k).m0 + lam * ((pier mu hmu).blocks k).m1 +
        ∑ j : Fin 3, jointMzOn ((pier mu hmu).blocks k) ((pier mu hmu).joints j) (pierForce c0 lam H V Q j) k = 0) := by
  refine ⟨fun k => ?_, fun k => ?_, fun k => ?_⟩ <;> fin_cases k <;>
  · simp only [sum_fin3, pier, pierForce, jointFxOn, jointFyOn, jointMzOn, JointForce.normal,
      momentAbout, Joint.pxPlus, Joint.pyPlus, Joint.pxMinus, Joint.pyMinus, Joint.tx, Joint.ty]
    norm_num
    try ring

private lemma pierForce_eq_one {mu : ℝ} (hmu : 0 < mu) (lam H V Q : ℝ) :
    (∀ k, eqResX (pier mu hmu) lam (pierForce 1 lam H V Q) k = 0) ∧
    (∀ k, eqResY (pier mu hmu) lam (pierForce 1 lam H V Q) k = 0) ∧
    (∀ k, eqResM (pier mu hmu) lam (pierForce 1 lam H V Q) k = 0) := by
  rcases pierForce_homog_eq hmu 1 lam H V Q with ⟨hx, hy, hm⟩
  refine ⟨fun k => ?_, fun k => ?_, fun k => ?_⟩
  · unfold eqResX; simpa using hx k
  · unfold eqResY; simpa using hy k
  · unfold eqResM; simpa using hm k

/-- Exact kinematic formulas of `pier mu`. -/
private lemma pier_kin_formulas {mu : ℝ} (hmu : 0 < mu) (u : Fin 2 → BlockVel) :
    livePower (pier mu hmu) u = (u 0).vx ∧
    deadPower (pier mu hmu) u = -3 * (u 0).vy - 3 * (u 1).vy ∧
    gapPlus (pier mu hmu).blocks u ((pier mu hmu).joints 0) = (u 0).vy - (1/2) * (u 0).omega ∧
    gapMinus (pier mu hmu).blocks u ((pier mu hmu).joints 0) = (u 0).vy + (1/2) * (u 0).omega ∧
    slipVel (pier mu hmu).blocks u ((pier mu hmu).joints 0) = -((u 0).vx + (3/2) * (u 0).omega) ∧
    gapPlus (pier mu hmu).blocks u ((pier mu hmu).joints 1) = (u 1).vy - (u 1).omega ∧
    gapMinus (pier mu hmu).blocks u ((pier mu hmu).joints 1) = (u 1).vy + (u 1).omega ∧
    slipVel (pier mu hmu).blocks u ((pier mu hmu).joints 1) = -((u 1).vx + (3/4) * (u 1).omega) ∧
    gapPlus (pier mu hmu).blocks u ((pier mu hmu).joints 2) =
      (u 1).vx - (3/4) * (u 1).omega - (u 0).vx ∧
    gapMinus (pier mu hmu).blocks u ((pier mu hmu).joints 2) =
      (u 1).vx + (3/4) * (u 1).omega - ((u 0).vx + (3/2) * (u 0).omega) ∧
    slipVel (pier mu hmu).blocks u ((pier mu hmu).joints 2) =
      ((u 1).vy - (u 1).omega) - ((u 0).vy + (1/2) * (u 0).omega) := by
  refine ⟨?_, ?_, ?_, ?_, ?_, ?_, ?_, ?_, ?_, ?_, ?_⟩ <;>
  · simp only [livePower, deadPower, gapPlus, gapMinus, slipVel, relVelX, relVelY,
      sideAVelX, sideAVelY, pointVelX, pointVelY, Joint.pxPlus, Joint.pyPlus,
      Joint.pxMinus, Joint.pyMinus, Joint.tx, Joint.ty, sum_fin2, pier]
    norm_num
    try ring

/-! ### 1. Radenković Frictionless Lower Bound = 0 -/

/-- **Proposition (Radenković 1961 on the Buttressed Pier):**
Every frictionless statically admissible stress field on `pier mu` has `lam = 0`. -/
theorem pier_radenkovic_eq_zero {mu : ℝ} (hmu : 0 < mu) (lam : ℝ) (r : Fin 3 → JointForce)
    (hs : StaticallyAdmissible (pier mu hmu) lam r)
    (hfr : ∀ j, (r j).shear = 0) :
    lam = 0 := by
  have he := pier_static_elim hmu hs
  have hV0 : (r 0).shear = 0 := hfr 0
  have hV1 : (r 1).shear = 0 := hfr 1
  linarith [he.2.2.1, he.2.2.2.2.2.1]

/-! ### 2. Exact Physical Collapse Witnesses (Both Branches, Unsafe Fixed Point, and `μ = 6/5` Regression) -/

/-- Standard rocking-sliding velocity field on `pier`:
block 0 rocks CW about `(1, 0)` with `vx = 1, vy = 1/3, omega = -2/3`; block 1 slides right `vx = 1`. -/
def pierRockSlideVel : Fin 2 → BlockVel := fun k =>
  if k.val = 0 then { vx := 1, vy := 1/3, omega := -2/3 }
  else { vx := 1, vy := 0, omega := 0 }

/-- Construct an exact `CollapseState (pier mu)` for the rocking-sliding mechanism `pierRockSlideVel`
given any `(H, V)` satisfying the 5 mechanical inequalities. -/
private def mkRockSlideState {mu : ℝ} (hmu : 0 < mu) (H V : ℝ)
    (hN0 : 0 ≤ 3 + V) (hV0 : 1 ≤ mu * (3 + V))
    (hH_slide : H = mu * (3 - V))
    (hV_hi : V ≤ mu * H) (hV_lo : -mu * H ≤ V)
    (hToe : (3/4) * H + V ≤ 3/2) (hH_nn : 0 ≤ H) :
    CollapseState (pier mu hmu) :=
  let lam := 1 + H
  let Q := (3/2) * H
  let r := pierForce 1 lam H V Q
  let sp : Fin 3 → ℝ := fun _ => 0
  let sm : Fin 3 → ℝ := fun j => if j.val = 1 then 1 else 0
  { lam := lam
    r := r
    u := pierRockSlideVel
    sPlus := sp
    sMinus := sm
    stat := {
      eqX := (pierForce_eq_one hmu lam H V Q).1
      eqY := (pierForce_eq_one hmu lam H V Q).2.1
      eqM := (pierForce_eq_one hmu lam H V Q).2.2
      rPlus_nonneg := fun j => by
        fin_cases j <;> simp only [r, pierForce, lam, Q] <;> norm_num <;> linarith
      rMinus_nonneg := fun j => by
        fin_cases j <;> simp only [r, pierForce, lam, Q] <;> norm_num <;> linarith
      yPlus_nonneg := fun j => by
        fin_cases j <;> simp only [r, pierForce, pier, yPlus, JointForce.normal, lam, Q] <;> norm_num <;> linarith
      yMinus_nonneg := fun j => by
        fin_cases j <;> simp only [r, pierForce, pier, yMinus, JointForce.normal, lam, Q] <;> norm_num <;> linarith
    }
    kin := {
      live_norm := by
        have hk := pier_kin_formulas hmu pierRockSlideVel
        rw [hk.1]; simp [pierRockSlideVel]
      gapPlus_nonneg := fun j => by
        have hk := pier_kin_formulas hmu pierRockSlideVel
        fin_cases j <;> dsimp only
        · rw [show (⟨0, by decide⟩ : Fin 3) = 0 from rfl, hk.2.2.1]; simp [pierRockSlideVel]; norm_num
        · rw [show (⟨1, by decide⟩ : Fin 3) = 1 from rfl, hk.2.2.2.2.2.1]; simp [pierRockSlideVel]
        · rw [show (⟨2, by decide⟩ : Fin 3) = 2 from rfl, hk.2.2.2.2.2.2.2.2.1]; simp [pierRockSlideVel]
      gapMinus_nonneg := fun j => by
        have hk := pier_kin_formulas hmu pierRockSlideVel
        fin_cases j <;> dsimp only
        · rw [show (⟨0, by decide⟩ : Fin 3) = 0 from rfl, hk.2.2.2.1]; simp [pierRockSlideVel]; norm_num
        · rw [show (⟨1, by decide⟩ : Fin 3) = 1 from rfl, hk.2.2.2.2.2.2.1]; simp [pierRockSlideVel]
        · rw [show (⟨2, by decide⟩ : Fin 3) = 2 from rfl, hk.2.2.2.2.2.2.2.2.2.1]; simp [pierRockSlideVel]
      sPlus_nonneg := fun j => by fin_cases j <;> simp only [sp] <;> norm_num
      sMinus_nonneg := fun j => by fin_cases j <;> simp only [sm] <;> norm_num
      slip_decomp := fun j => by
        have hk := pier_kin_formulas hmu pierRockSlideVel
        fin_cases j <;> dsimp only
        · rw [show (⟨0, by decide⟩ : Fin 3) = 0 from rfl, hk.2.2.2.2.1]; simp [pierRockSlideVel, sp, sm]
        · rw [show (⟨1, by decide⟩ : Fin 3) = 1 from rfl, hk.2.2.2.2.2.2.2.1]; simp [pierRockSlideVel, sp, sm]
        · rw [show (⟨2, by decide⟩ : Fin 3) = 2 from rfl, hk.2.2.2.2.2.2.2.2.2.2]; simp [pierRockSlideVel, sp, sm]; norm_num
    }
    comp_rPlus := fun j => by
      have hk := pier_kin_formulas hmu pierRockSlideVel
      fin_cases j <;> dsimp only
      · rw [show (⟨0, by decide⟩ : Fin 3) = 0 from rfl, hk.2.2.1]; simp [r, pierForce, pierRockSlideVel, lam, Q]; left; ring
      · rw [show (⟨1, by decide⟩ : Fin 3) = 1 from rfl, hk.2.2.2.2.2.1]; simp [r, pierForce, pierRockSlideVel, lam, Q]
      · rw [show (⟨2, by decide⟩ : Fin 3) = 2 from rfl, hk.2.2.2.2.2.2.2.2.1]; simp [r, pierForce, pierRockSlideVel, lam, Q]
    comp_rMinus := fun j => by
      have hk := pier_kin_formulas hmu pierRockSlideVel
      fin_cases j <;> dsimp only
      · rw [show (⟨0, by decide⟩ : Fin 3) = 0 from rfl, hk.2.2.2.1]; simp [r, pierForce, pierRockSlideVel, lam, Q]; norm_num
      · rw [show (⟨1, by decide⟩ : Fin 3) = 1 from rfl, hk.2.2.2.2.2.2.1]; simp [r, pierForce, pierRockSlideVel, lam, Q]
      · rw [show (⟨2, by decide⟩ : Fin 3) = 2 from rfl, hk.2.2.2.2.2.2.2.2.2.1]; simp only [r, pierForce, pierRockSlideVel, lam, Q]; norm_num; ring
    comp_sPlus := fun j => by fin_cases j <;> simp only [sp] <;> ring
    comp_sMinus := fun j => by
      fin_cases j <;> simp only [r, pierForce, pier, yMinus, JointForce.normal, sm, lam, Q] <;> norm_num
      linarith
  }

/-- **Exact Branch 1 Witness (`μ ≤ 1/2`, head-joint shear limit `V = μ H`):**
`λ = (1 + 3μ + μ²) / (1 + μ²)`. -/
theorem pier_min_branch1 {mu : ℝ} (hmu : 0 < mu) (hle : mu ≤ 1/2)
    (hfloor0 : 1 ≤ mu * (3 + 3 * mu^2 / (1 + mu^2))) :
    ∃ cs : CollapseState (pier mu hmu),
      cs.lam = (1 + 3 * mu + mu^2) / (1 + mu^2) := by
  have hden : 0 < 1 + mu^2 := by positivity
  have hden_ne : 1 + mu^2 ≠ 0 := ne_of_gt hden
  let H := 3 * mu / (1 + mu^2)
  let V := 3 * mu^2 / (1 + mu^2)
  have hH_nn : 0 ≤ H := by positivity
  have hN0 : 0 ≤ 3 + V := by positivity
  have hH_slide : H = mu * (3 - V) := by
    dsimp [H, V]; field_simp [hden_ne]; ring
  have hV_hi : V ≤ mu * H := by
    dsimp [H, V]; rw [show mu * (3 * mu / (1 + mu^2)) = 3 * mu^2 / (1 + mu^2) by ring]
  have hV_lo : -mu * H ≤ V := by
    have : 0 ≤ V := by positivity
    nlinarith
  have hToe : (3/4) * H + V ≤ 3/2 := by
    dsimp [H, V]
    have hnum : (3/4) * (3 * mu) + 3 * mu^2 ≤ (3/2) * (1 + mu^2) := by nlinarith
    have hmul : ((3/4) * (3 * mu / (1 + mu^2)) + 3 * mu^2 / (1 + mu^2)) * (1 + mu^2) =
        (3/4) * (3 * mu) + 3 * mu^2 := by field_simp [hden_ne]
    nlinarith
  refine ⟨mkRockSlideState hmu H V hN0 hfloor0 hH_slide hV_hi hV_lo hToe hH_nn, ?_⟩
  dsimp [mkRockSlideState, H]; field_simp [hden_ne]; ring

/-- **Exact Branch 2 Witness (`1/2 ≤ μ`, buttress right-toe limit `a = 2`):**
`λ = (4 + 3μ) / (4 - 3μ)`, with `H = 6μ / (4 - 3μ)` and `V = (6 - 9μ) / (4 - 3μ)`. -/
theorem pier_min_branch2 {mu : ℝ} (hmu : 0 < mu) (hge : 1/2 ≤ mu) (hlt : mu < 4/3)
    (hfloor0 : 1 ≤ mu * (3 + (6 - 9 * mu) / (4 - 3 * mu))) :
    ∃ cs : CollapseState (pier mu hmu),
      cs.lam = (4 + 3 * mu) / (4 - 3 * mu) := by
  have hden : 0 < 4 - 3 * mu := by linarith
  have hden_ne : 4 - 3 * mu ≠ 0 := ne_of_gt hden
  let H := 6 * mu / (4 - 3 * mu)
  let V := (6 - 9 * mu) / (4 - 3 * mu)
  have hH_nn : 0 ≤ H := by positivity
  have hN0 : 0 ≤ 3 + V := by
    have h1 : 0 < mu * (3 + V) := by linarith
    nlinarith
  have hH_slide : H = mu * (3 - V) := by
    dsimp [H, V]
    have h1 : (mu * (3 - (6 - 9 * mu) / (4 - 3 * mu))) * (4 - 3 * mu) =
        3 * mu * (4 - 3 * mu) - mu * ((6 - 9 * mu) / (4 - 3 * mu) * (4 - 3 * mu)) := by ring
    have hmul : (6 * mu / (4 - 3 * mu)) * (4 - 3 * mu) =
        (mu * (3 - (6 - 9 * mu) / (4 - 3 * mu))) * (4 - 3 * mu) := by
      rw [div_mul_cancel₀ _ hden_ne, h1, div_mul_cancel₀ _ hden_ne]; ring
    exact mul_right_cancel₀ hden_ne hmul
  have hV_hi : V ≤ mu * H := by
    dsimp [H, V]
    have hdiff : mu * (6 * mu / (4 - 3 * mu)) - (6 - 9 * mu) / (4 - 3 * mu) =
        3 * (2 * mu - 1) * (mu + 2) / (4 - 3 * mu) := by
      rw [← mul_div_assoc, ← sub_div]; congr 1; ring
    have hpos : 0 ≤ 3 * (2 * mu - 1) * (mu + 2) / (4 - 3 * mu) := by
      apply div_nonneg _ (le_of_lt hden); nlinarith
    linarith
  have hV_lo : -mu * H ≤ V := by
    dsimp [H, V]
    have hsum : (6 - 9 * mu) / (4 - 3 * mu) + mu * (6 * mu / (4 - 3 * mu)) =
        3 * (2 * mu^2 - 3 * mu + 2) / (4 - 3 * mu) := by
      rw [← mul_div_assoc, ← add_div]; congr 1; ring
    have hq : 0 ≤ 2 * mu^2 - 3 * mu + 2 := by nlinarith [sq_nonneg (2 * mu - 3/2)]
    have hpos : 0 ≤ 3 * (2 * mu^2 - 3 * mu + 2) / (4 - 3 * mu) := by
      apply div_nonneg _ (le_of_lt hden); linarith
    linarith
  have hToe : (3/4) * H + V ≤ 3/2 := by
    dsimp [H, V]
    have heq : (3/4) * (6 * mu / (4 - 3 * mu)) + (6 - 9 * mu) / (4 - 3 * mu) = 3/2 := by
      rw [← mul_div_assoc, ← add_div, div_eq_iff hden_ne]; ring
    linarith
  refine ⟨mkRockSlideState hmu H V hN0 hfloor0 hH_slide hV_hi hV_lo hToe hH_nn, ?_⟩
  dsimp [mkRockSlideState, H]
  rw [eq_div_iff hden_ne, add_mul, one_mul, div_mul_cancel₀ _ hden_ne]; ring

/-- **Non-Uniqueness / Unsafe Fixed-Point Witness at `μ = 3/5`:**
BOTH `λ = 29/11` (the global minimum) AND `λ = 317/100` (an unsafe intermediate fixed point,
20.2% higher!) are exact `CollapseState`s of `pier (3/5)` with the **IDENTICAL** velocity field! -/
theorem pier_unsafe_fixed_point_at_three_fifths :
    ∃ csMin csUnsafe : CollapseState (pier (3/5) (by norm_num)),
      csMin.lam = 29 / 11 ∧ csUnsafe.lam = 317 / 100 ∧ csMin.u = csUnsafe.u := by
  let cs1 := mkRockSlideState (mu := 3/5) (by norm_num) (18/11) (3/11)
    (by norm_num) (by norm_num) (by norm_num) (by norm_num) (by norm_num) (by norm_num) (by norm_num)
  let cs2 := mkRockSlideState (mu := 3/5) (by norm_num) (217/100) (-37/60)
    (by norm_num) (by norm_num) (by norm_num) (by norm_num) (by norm_num) (by norm_num) (by norm_num)
  exact ⟨cs1, cs2, by norm_num [cs1, mkRockSlideState], by norm_num [cs2, mkRockSlideState], rfl⟩

/-- **Regression Witness at `μ = 6/5` (`λ = 7`, rank-1 whole-pier overturning about `(3, 0)`):**
Block-0 floor is completely unloaded (`N_0 = 0`) and both blocks rotate together CW about `(3, 0)`. -/
theorem pier_regression_mu_six_fifths :
    ∃ cs : CollapseState (pier (6/5) (by norm_num)), cs.lam = 7 := by
  let r := pierForce 1 7 7 (-3) 9
  let u : Fin 2 → BlockVel := fun k =>
    if k.val = 0 then { vx := 1,   vy := 5/3, omega := -2/3 }
    else { vx := 1/2, vy := 2/3, omega := -2/3 }
  let sp : Fin 3 → ℝ := fun _ => 0
  let sm : Fin 3 → ℝ := fun _ => 0
  refine ⟨{
    lam := 7
    r := r
    u := u
    sPlus := sp
    sMinus := sm
    stat := {
      eqX := (pierForce_eq_one (by norm_num) 7 7 (-3) 9).1
      eqY := (pierForce_eq_one (by norm_num) 7 7 (-3) 9).2.1
      eqM := (pierForce_eq_one (by norm_num) 7 7 (-3) 9).2.2
      rPlus_nonneg := fun j => by fin_cases j <;> simp only [r, pierForce] <;> norm_num
      rMinus_nonneg := fun j => by fin_cases j <;> simp only [r, pierForce] <;> norm_num
      yPlus_nonneg := fun j => by
        fin_cases j <;> simp only [r, pierForce, pier, yPlus, JointForce.normal] <;> norm_num
      yMinus_nonneg := fun j => by
        fin_cases j <;> simp only [r, pierForce, pier, yMinus, JointForce.normal] <;> norm_num
    }
    kin := {
      live_norm := by
        have hk := pier_kin_formulas (mu := 6/5) (by norm_num) u
        rw [hk.1]; simp [u]
      gapPlus_nonneg := fun j => by
        have hk := pier_kin_formulas (mu := 6/5) (by norm_num) u
        fin_cases j <;> dsimp only
        · rw [show (⟨0, by decide⟩ : Fin 3) = 0 from rfl, hk.2.2.1]; simp [u]; norm_num
        · rw [show (⟨1, by decide⟩ : Fin 3) = 1 from rfl, hk.2.2.2.2.2.1]; simp [u]; norm_num
        · rw [show (⟨2, by decide⟩ : Fin 3) = 2 from rfl, hk.2.2.2.2.2.2.2.2.1]; simp [u]; norm_num
      gapMinus_nonneg := fun j => by
        have hk := pier_kin_formulas (mu := 6/5) (by norm_num) u
        fin_cases j <;> dsimp only
        · rw [show (⟨0, by decide⟩ : Fin 3) = 0 from rfl, hk.2.2.2.1]; simp [u]; norm_num
        · rw [show (⟨1, by decide⟩ : Fin 3) = 1 from rfl, hk.2.2.2.2.2.2.1]; simp [u]; norm_num
        · rw [show (⟨2, by decide⟩ : Fin 3) = 2 from rfl, hk.2.2.2.2.2.2.2.2.2.1]; simp [u]; norm_num
      sPlus_nonneg := fun j => by fin_cases j <;> simp only [sp] <;> norm_num
      sMinus_nonneg := fun j => by fin_cases j <;> simp only [sm] <;> norm_num
      slip_decomp := fun j => by
        have hk := pier_kin_formulas (mu := 6/5) (by norm_num) u
        fin_cases j <;> dsimp only
        · rw [show (⟨0, by decide⟩ : Fin 3) = 0 from rfl, hk.2.2.2.2.1]; simp [u, sp, sm]; try norm_num
        · rw [show (⟨1, by decide⟩ : Fin 3) = 1 from rfl, hk.2.2.2.2.2.2.2.1]; simp [u, sp, sm]; norm_num
        · rw [show (⟨2, by decide⟩ : Fin 3) = 2 from rfl, hk.2.2.2.2.2.2.2.2.2.2]; simp [u, sp, sm]; norm_num
    }
    comp_rPlus := fun j => by
      have hk := pier_kin_formulas (mu := 6/5) (by norm_num) u
      fin_cases j <;> dsimp only
      · rw [show (⟨0, by decide⟩ : Fin 3) = 0 from rfl, hk.2.2.1]; simp [r, pierForce, u]; norm_num
      · rw [show (⟨1, by decide⟩ : Fin 3) = 1 from rfl, hk.2.2.2.2.2.1]; simp [r, pierForce, u]; norm_num
      · rw [show (⟨2, by decide⟩ : Fin 3) = 2 from rfl, hk.2.2.2.2.2.2.2.2.1]; simp [r, pierForce, u]; norm_num
    comp_rMinus := fun j => by
      have hk := pier_kin_formulas (mu := 6/5) (by norm_num) u
      fin_cases j <;> dsimp only
      · rw [show (⟨0, by decide⟩ : Fin 3) = 0 from rfl, hk.2.2.2.1]; simp [r, pierForce, u]; norm_num
      · rw [show (⟨1, by decide⟩ : Fin 3) = 1 from rfl, hk.2.2.2.2.2.2.1]; simp [r, pierForce, u]; norm_num
      · rw [show (⟨2, by decide⟩ : Fin 3) = 2 from rfl, hk.2.2.2.2.2.2.2.2.2.1]; simp [r, pierForce, u]; norm_num
    comp_sPlus := fun j => by fin_cases j <;> simp only [sp] <;> ring
    comp_sMinus := fun j => by fin_cases j <;> simp only [sm] <;> ring
  }, rfl⟩

/-! ### 3. Unloadability of Block-0 Floor iff `μ ≥ 1 / √2` (Singleton at `1 / √2`, Interval Above!) -/

/-- Exact static unloadability family `pierUnloadedForce x = pierForce 1 x x (-3) ((3/2)*(x - 1))`. -/
def pierUnloadedForce (x : ℝ) : Fin 3 → JointForce :=
  pierForce 1 x x (-3) ((3/2) * (x - 1))

private lemma pierUnloadedForce_stat {mu : ℝ} (hmu : 0 < mu) {x : ℝ}
    (hx_lo : 3 ≤ mu * x) (hx_hi : x ≤ 6 * mu) (hx_toe : x ≤ 7) (hx_one : 1 ≤ x) :
    StaticallyAdmissible (pier mu hmu) x (pierUnloadedForce x) ∧
    (pierUnloadedForce x 0).normal = 0 := by
  refine ⟨{
    eqX := (pierForce_eq_one hmu x x (-3) ((3/2) * (x - 1))).1
    eqY := (pierForce_eq_one hmu x x (-3) ((3/2) * (x - 1))).2.1
    eqM := (pierForce_eq_one hmu x x (-3) ((3/2) * (x - 1))).2.2
    rPlus_nonneg := fun j => by fin_cases j <;> simp only [pierUnloadedForce, pierForce] <;> norm_num <;> linarith
    rMinus_nonneg := fun j => by fin_cases j <;> simp only [pierUnloadedForce, pierForce] <;> norm_num <;> linarith
    yPlus_nonneg := fun j => by
      fin_cases j <;> simp only [pierUnloadedForce, pierForce, pier, yPlus, JointForce.normal] <;> norm_num <;> nlinarith
    yMinus_nonneg := fun j => by
      fin_cases j <;> simp only [pierUnloadedForce, pierForce, pier, yMinus, JointForce.normal] <;> norm_num <;> nlinarith
  }, by simp only [pierUnloadedForce, pierForce, JointForce.normal]; norm_num; ring⟩

/-- **Exact Unloadability Threshold Theorem:**
Block-0 floor admits a statically admissible force state with `N_0 = 0` if and only if
`1 ≤ 2 * μ²` (i.e., `μ ≥ 1 / √2`). -/
theorem pier_floor0_unloadable_iff {mu : ℝ} (hmu : 0 < mu) :
    (∃ lam r, StaticallyAdmissible (pier mu hmu) lam r ∧ (r 0).normal = 0) ↔
    1 ≤ 2 * mu^2 := by
  constructor
  · rintro ⟨lam, r, hs, hN0⟩
    rcases unloaded_state_zero_all_slacks hs 0 hN0 with ⟨hr0p, hr0m, hv0, _, _⟩
    have he := pier_static_elim hmu hs
    have hV : (r 2).shear = -3 := by
      unfold JointForce.normal at hN0; linarith [he.1, he.2.1]
    have hH : (r 2).rPlus + (r 2).rMinus = lam := by linarith [he.2.2.1, hv0]
    have hy1m : 0 ≤ mu * ((r 1).rPlus + (r 1).rMinus) - (r 1).shear := by
      simpa [pier, yMinus, JointForce.normal] using hs.yMinus_nonneg 1
    have hy2p : 0 ≤ mu * ((r 2).rPlus + (r 2).rMinus) + (r 2).shear := by
      simpa [pier, yPlus, JointForce.normal] using hs.yPlus_nonneg 2
    have hN1 : (r 1).rPlus + (r 1).rMinus = 6 := by linarith [he.2.2.2.1, he.2.2.2.2.1, hV]
    have hlam_hi : lam ≤ 6 * mu := by nlinarith [he.2.2.2.2.2.1, hH, hN1, hy1m]
    have hlam_lo : 3 ≤ mu * lam := by nlinarith [hH, hV, hy2p]
    nlinarith
  · intro h2
    by_cases h67 : 6 * mu ≤ 7
    · refine ⟨6 * mu, pierUnloadedForce (6 * mu), ?_⟩
      apply pierUnloadedForce_stat hmu
      · nlinarith
      · linarith
      · exact h67
      · nlinarith
    · push Not at h67
      refine ⟨7, pierUnloadedForce 7, ?_⟩
      apply pierUnloadedForce_stat hmu
      · nlinarith
      · linarith
      · norm_num
      · norm_num

/-- At `2 * μ² = 1`, every unloaded state on block-0 floor has the UNIQUE load `lam = 6 * μ`. -/
theorem pier_floor0_unloaded_singleton_at_threshold {mu : ℝ} (hmu : 0 < mu) (hcrit : 2 * mu^2 = 1)
    {lam : ℝ} {r : Fin 3 → JointForce}
    (hs : StaticallyAdmissible (pier mu hmu) lam r) (hN0 : (r 0).normal = 0) :
    lam = 6 * mu := by
  rcases unloaded_state_zero_all_slacks hs 0 hN0 with ⟨_, _, hv0, _, _⟩
  have he := pier_static_elim hmu hs
  have hV : (r 2).shear = -3 := by unfold JointForce.normal at hN0; linarith [he.1, he.2.1]
  have hH : (r 2).rPlus + (r 2).rMinus = lam := by linarith [he.2.2.1, hv0]
  have hy1m : 0 ≤ mu * ((r 1).rPlus + (r 1).rMinus) - (r 1).shear := by
    simpa [pier, yMinus, JointForce.normal] using hs.yMinus_nonneg 1
  have hy2p : 0 ≤ mu * ((r 2).rPlus + (r 2).rMinus) + (r 2).shear := by
    simpa [pier, yPlus, JointForce.normal] using hs.yPlus_nonneg 2
  have hN1 : (r 1).rPlus + (r 1).rMinus = 6 := by linarith [he.2.2.2.1, he.2.2.2.2.1, hV]
  have hlam_hi : lam ≤ 6 * mu := by nlinarith [he.2.2.2.2.2.1, hH, hN1, hy1m]
  have hlam_lo : 3 ≤ mu * lam := by nlinarith [hH, hV, hy2p]
  nlinarith

/-! ### 4. Exact 36-Multiplier `ℚ(√2)` Positivstellensatz Certificate at `μ = 1 / √2` -/

private lemma inv_sqrt2_pos : 0 < (1 : ℝ) / Real.sqrt 2 := by
  have h : 0 < Real.sqrt 2 := Real.sqrt_pos.mpr (by norm_num)
  positivity

private lemma sqrt2_gt_1414 : (1414 : ℝ) / 1000 < Real.sqrt 2 := by
  have h1 : (1414 / 1000 : ℝ) ^ 2 < 2 := by norm_num
  have h2 : 0 ≤ (1414 / 1000 : ℝ) := by norm_num
  nlinarith [Real.sq_sqrt (show (0 : ℝ) ≤ 2 by norm_num), Real.sqrt_nonneg 2]

private lemma sqrt2_lt_1415 : Real.sqrt 2 < (1415 : ℝ) / 1000 := by
  have h1 : (2 : ℝ) < (1415 / 1000 : ℝ) ^ 2 := by norm_num
  nlinarith [Real.sq_sqrt (show (0 : ℝ) ≤ 2 by norm_num), Real.sqrt_nonneg 2]

/-- Exact 35 nonzero multipliers over `ℚ(√2)` for `pier (1/√2)` achieving `L = 41/23 + (24/23)√2`. -/
private def pierThresholdCoeff (p q : Fin 13) : ℝ :=
  match p.val, q.val with
  | 0,  0  => -5324/6417 - 1985/6417 * Real.sqrt 2
  | 1,  1  => -3760/6417 - 3250/6417 * Real.sqrt 2
  | 2,  2  => -1
  | 3,  3  => -1
  | 4,  4  => -1376/6417 + 358/6417 * Real.sqrt 2
  | 5,  5  => -32/23 - 12/23 * Real.sqrt 2
  | 6,  6  => -6563/2139 + 1400/2139 * Real.sqrt 2
  | 7,  7  => -47/69 + 14/69 * Real.sqrt 2
  | 8,  8  => -2
  | 10, 10 => -1807/1173 - 2/1173 * Real.sqrt 2
  | 11, 11 => -80/69 - 76/69 * Real.sqrt 2
  | 1,  0  => -932/6417 + 2767/6417 * Real.sqrt 2
  | 1,  6  => 1230/713 - 660/713 * Real.sqrt 2
  | 1,  7  => -4/23 + 10/23 * Real.sqrt 2
  | 1,  10 => -196/391 + 214/391 * Real.sqrt 2
  | 0,  1  => 632/6417 + 1502/6417 * Real.sqrt 2
  | 0,  10 => 106/391 - 12/391 * Real.sqrt 2
  | 2,  1  => -150/713 + 352/713 * Real.sqrt 2
  | 2,  6  => 3613/2139 - 2443/2139 * Real.sqrt 2
  | 3,  0  => -150/713 + 352/713 * Real.sqrt 2
  | 3,  6  => 6073/2139 - 3763/2139 * Real.sqrt 2
  | 3,  7  => -8/69 + 20/69 * Real.sqrt 2
  | 3,  10 => -604/1173 + 452/1173 * Real.sqrt 2
  | 5,  1  => 1016/2139 + 772/2139 * Real.sqrt 2
  | 5,  3  => Real.sqrt 2
  | 5,  4  => 7552/6417 + 3706/6417 * Real.sqrt 2
  | 4,  10 => 634/1173 + 2/1173 * Real.sqrt 2
  | 6,  5  => -716/6417 + 1376/6417 * Real.sqrt 2
  | 6,  7  => 22/69 + 14/69 * Real.sqrt 2
  | 6,  11 => 4064/6417 + 3088/6417 * Real.sqrt 2
  | 7,  4  => -716/6417 + 1376/6417 * Real.sqrt 2
  | 8,  0  => 1544/2139 + 1016/2139 * Real.sqrt 2
  | 8,  9  => 2
  | 9,  6  => 2126/713 - 1106/713 * Real.sqrt 2
  | 11, 12 => -16/69 + 40/69 * Real.sqrt 2
  | _,  _  => 0

private lemma pierThresholdCoeff_nonneg (p q : Fin 13) (hnd : ¬(p = q ∧ p.val < 12)) :
    0 ≤ pierThresholdCoeff p q := by
  have hs2_lo := sqrt2_gt_1414
  have hs2_hi := sqrt2_lt_1415
  unfold pierThresholdCoeff
  split <;>
    first
    | (exfalso; apply hnd; exact ⟨Fin.ext (by omega), by omega⟩)
    | linarith

set_option maxHeartbeats 800000 in
/-- **Theorem (Zero-Gap Exact Degree-2 Dual Certificate at the Threshold `μ = 1/√2`):**
At `μ = 1/√2`, the base Level-1 RLT relaxation (with NO sign splitting!) certifies the EXACT
physical minimum collapse load `L(1/√2) = (4 + 3/√2)/(4 - 3/√2) = 41/23 + (24/23)√2`! -/
theorem pier_threshold_dual_exact :
    ∃ cert : PositivstellensatzCert (pier (1 / Real.sqrt 2) inv_sqrt2_pos),
      cert.bound = 41/23 + (24/23) * Real.sqrt 2 ∧ (∀ q, cert.zeroK q = false) := by
  have hsq2 : Real.sqrt 2 ^ 2 = 2 := Real.sq_sqrt (by norm_num)
  have hinv_s2 : 1 / Real.sqrt 2 = Real.sqrt 2 / 2 := by
    have hpos : Real.sqrt 2 ≠ 0 := ne_of_gt (Real.sqrt_pos.mpr (by norm_num))
    field_simp [hpos]; linarith
  refine ⟨{
    bound := 41/23 + (24/23) * Real.sqrt 2
    zeroK := fun _ => false
    coeff := pierThresholdCoeff
    coeff_nonneg := fun p q hnd _ => pierThresholdCoeff_nonneg p q hnd
    identity := by
      intro lam r u sPlus sMinus hs hk _
      have he := pier_static_elim inv_sqrt2_pos hs
      have hkf := pier_kin_formulas inv_sqrt2_pos u
      have hvx0 : (u 0).vx = 1 := by linarith [hk.live_norm, hkf.1]
      have hsp0 : sPlus 0 = -(1 + (3/2) * (u 0).omega) + sMinus 0 := by
        have := hk.slip_decomp 0; linarith [hkf.2.2.2.2.1]
      have hsp1 : sPlus 1 = -((u 1).vx + (3/4) * (u 1).omega) + sMinus 1 := by
        have := hk.slip_decomp 1; linarith [hkf.2.2.2.2.2.2.2.1]
      have hsp2 : sPlus 2 = ((u 1).vy - (u 1).omega) - ((u 0).vy + (1/2) * (u 0).omega) + sMinus 2 := by
        have := hk.slip_decomp 2; linarith [hkf.2.2.2.2.2.2.2.2.2.2]
      change _ = ∑ p : Fin 13, ∑ q : Fin 13,
        pierThresholdCoeff p q *
          (staticGen (pier (1 / Real.sqrt 2) inv_sqrt2_pos) r p *
           kinGen (pier (1 / Real.sqrt 2) inv_sqrt2_pos) u sPlus sMinus q)
      let f : Fin 13 → Fin 13 → ℝ := fun p q =>
        staticGen (pier (1 / Real.sqrt 2) inv_sqrt2_pos) r p *
        kinGen (pier (1 / Real.sqrt 2) inv_sqrt2_pos) u sPlus sMinus q
      change _ = ∑ p : Fin 13, ∑ q : Fin 13, pierThresholdCoeff p q * f p q
      rw [sum_fin13]; simp_rw [sum_fin13]
      simp only [pierThresholdCoeff, Fin.val_zero, Fin.val_one, Fin.val_two,
        show (3 : Fin 13).val = 3 from rfl, show (4 : Fin 13).val = 4 from rfl,
        show (5 : Fin 13).val = 5 from rfl, show (6 : Fin 13).val = 6 from rfl,
        show (7 : Fin 13).val = 7 from rfl, show (8 : Fin 13).val = 8 from rfl,
        show (9 : Fin 13).val = 9 from rfl, show (10 : Fin 13).val = 10 from rfl,
        show (11 : Fin 13).val = 11 from rfl, show (12 : Fin 13).val = 12 from rfl,
        zero_mul, add_zero, zero_add]
      -- Now unfold `f` ONLY on the 35 nonzero entries (keep `pier` AND `1 / √2` untouched until after rewriting `hkf`!)
      dsimp only [f, staticGen, kinGen, yPlus, yMinus, JointForce.normal]
      simp only [Fin.val_zero, Fin.val_one, Fin.val_two,
        show (3 : Fin 13).val = 3 from rfl, show (4 : Fin 13).val = 4 from rfl,
        show (5 : Fin 13).val = 5 from rfl, show (6 : Fin 13).val = 6 from rfl,
        show (7 : Fin 13).val = 7 from rfl, show (8 : Fin 13).val = 8 from rfl,
        show (9 : Fin 13).val = 9 from rfl, show (10 : Fin 13).val = 10 from rfl,
        show (11 : Fin 13).val = 11 from rfl, show (12 : Fin 13).val = 12 from rfl,
        show (0 : Nat) < 4 * 3 by omega, show (1 : Nat) < 4 * 3 by omega,
        show (2 : Nat) < 4 * 3 by omega, show (3 : Nat) < 4 * 3 by omega,
        show (4 : Nat) < 4 * 3 by omega, show (5 : Nat) < 4 * 3 by omega,
        show (6 : Nat) < 4 * 3 by omega, show (7 : Nat) < 4 * 3 by omega,
        show (8 : Nat) < 4 * 3 by omega, show (9 : Nat) < 4 * 3 by omega,
        show (10 : Nat) < 4 * 3 by omega, show (11 : Nat) < 4 * 3 by omega,
        show ¬((12 : Nat) < 4 * 3) by omega, ↓reduceDIte]
      have h0 : (⟨0 / 4, by omega⟩ : Fin 3) = 0 := rfl
      have h4 : (⟨4 / 4, by omega⟩ : Fin 3) = 1 := rfl
      have h8 : (⟨8 / 4, by omega⟩ : Fin 3) = 2 := rfl
      simp only [h0, h4, h8]
      rw [hkf.2.2.1, hkf.2.2.2.1, hkf.2.2.2.2.2.1, hkf.2.2.2.2.2.2.1,
          hkf.2.2.2.2.2.2.2.2.1, hkf.2.2.2.2.2.2.2.2.2.1]
      dsimp only [pier]
      norm_num
      have hinv_s2' : (Real.sqrt 2)⁻¹ = Real.sqrt 2 / 2 := by rw [inv_eq_one_div]; exact hinv_s2
      rw [hinv_s2']
      rw [he.1, he.2.1, he.2.2.1, he.2.2.2.1, he.2.2.2.2.1, he.2.2.2.2.2.1]
      rw [hvx0, hsp0, hsp1, hsp2]
      ring_nf
      rw [hsq2]
      ring
  }, rfl, fun _ => rfl⟩

/-- Corollary: at `μ = 1/√2`, EVERY physical collapse state of `pier (1/√2)` satisfies
`41/23 + (24/23)√2 ≤ cs.lam`, matching `pier_min_branch2` with ZERO duality gap! -/
theorem pier_threshold_lower_bound (cs : CollapseState (pier (1 / Real.sqrt 2) inv_sqrt2_pos)) :
    41/23 + (24/23) * Real.sqrt 2 ≤ cs.lam := by
  rcases pier_threshold_dual_exact with ⟨cert, hbound, hzero⟩
  have h := dual_positivstellensatz_sound cert cs (fun q hq => by rw [hzero q] at hq; cases hq)
  linarith

/-! ### 5. Exact Right-Branch `LiftedFeasible` Family for `μ ∈ (1/√2, 1)` & Discontinuity Proof -/

/-- Closed-form right-branch objective `L_right(μ) = (21 + 37μ + 18μ²) / (15 + 19μ - 18μ²)`. -/
def pierRightBranchObj (mu : ℝ) : ℝ :=
  (21 + 37 * mu + 18 * mu^2) / (15 + 19 * mu - 18 * mu^2)

set_option maxHeartbeats 600000 in
/-- Abstract factored constructor for the right-branch `LiftedFeasible` point, parameterized by
opaque `(mu, d, h, p)` so Lean never unfolds rational expressions during column checks. -/
private lemma pier_right_branch_from_params {mu d h p : ℝ} (hmu : 0 < mu)
    (hgt : 1 < 2 * mu^2) (hlt : mu < 1)
    (hd_pos : 0 < d) (h1md_pos : 0 < 1 - d) (hh_pos : 0 < h) (hp_pos : 0 < p)
    (hh_eq : (3 + 4 * mu) * h = 6)
    (hy0m_A_nn : 0 ≤ mu * (3 + mu * h) - 1)
    (hy1m_A_nn : 0 ≤ mu * (3 - mu * h) - h)
    (hy1m_Z_eq : (1 - d) * (mu * (3 - mu * h) - h) - d * (7 - 6 * mu) = 0)
    (hcol1_eq : (d + p) * (6 * mu) = 7 * d + p * (3 / mu)) :
    ∃ lf : LiftedFeasible (pier mu hmu), lf.lam = (1 - d) * (1 + h) + 7 * d := by
  let lamA := (1 - d) * (1 + h)
  let HA := (1 - d) * h
  let VA := (1 - d) * (mu * h)
  let QA := (1 - d) * ((3/2) * h)
  let lamZ := lamA + 7 * d
  let HZ := HA + 7 * d
  let VZ := VA - 3 * d
  let QZ := QA + 9 * d
  let rA := pierForce (1 - d) lamA HA VA QA
  let rZ := pierForce 1 lamZ HZ VZ QZ
  let rF3 := pierForce p (p * (3 / mu)) (p * (3 / mu)) (p * (-3)) (p * ((3/2) * (3 / mu - 1)))
  let rF6 := pierForce (d + p) ((d + p) * (6 * mu)) ((d + p) * (6 * mu)) ((d + p) * (-3))
               ((d + p) * ((3/2) * (6 * mu - 1)))
  let rA23 := pierForce ((2/3) * (1 - d)) ((2/3) * lamA) ((2/3) * HA) ((2/3) * VA) ((2/3) * QA)
  let rZero := pierForce 0 0 0 0 0
  have hy1m_Z : mu * (3 - VZ) - HZ = 0 := by
    dsimp [VZ, HZ, VA, HA]; linarith [hy1m_Z_eq]
  have hr1p_A : (3/2) * (1 - d) - VA - (1/2) * QA = 0 := by
    dsimp [VA, QA]; nlinarith [hh_eq]
  have hrA_nn : ∀ j : Fin 3,
      0 ≤ (rA j).rPlus ∧ 0 ≤ (rA j).rMinus ∧
      0 ≤ yPlus ((pier mu hmu).joints j) (rA j) ∧
      0 ≤ yMinus ((pier mu hmu).joints j) (rA j) := by
    intro j
    have h1 : 0 < (1 - d) * h := mul_pos h1md_pos hh_pos
    have h2 : 0 ≤ (1 - d) * (mu * (3 + mu * h) - 1) := mul_nonneg (le_of_lt h1md_pos) hy0m_A_nn
    have h3 : 0 ≤ (1 - d) * (mu * (3 - mu * h) - h) := mul_nonneg (le_of_lt h1md_pos) hy1m_A_nn
    fin_cases j <;> simp only [rA, pierForce, pier, yPlus, yMinus, JointForce.normal, lamA, HA, VA, QA] <;> norm_num
    · exact ⟨by ring_nf; linarith, by nlinarith, by nlinarith, by nlinarith⟩
    · exact ⟨by nlinarith [hh_eq], by nlinarith, by nlinarith, by nlinarith⟩
    · exact ⟨by nlinarith, by ring_nf; linarith, by nlinarith, by ring_nf; linarith⟩
  have hrZ_nn : ∀ j : Fin 3,
      0 ≤ (rZ j).rPlus ∧ 0 ≤ (rZ j).rMinus ∧
      0 ≤ yPlus ((pier mu hmu).joints j) (rZ j) ∧
      0 ≤ yMinus ((pier mu hmu).joints j) (rZ j) := by
    intro j
    rcases hrA_nn j with ⟨hap, ham, hayp, haym⟩
    fin_cases j <;>
      simp only [rZ, rA, pierForce, pier, yPlus, yMinus, JointForce.normal, lamZ, HZ, VZ, QZ] at hap ham hayp haym ⊢ <;>
      norm_num at hap ham hayp haym ⊢
    · exact ⟨by linarith, by linarith, by linarith, by linarith⟩
    · exact ⟨by linarith, by linarith, by nlinarith, by dsimp [VZ, HZ] at hy1m_Z; linarith⟩
    · exact ⟨by linarith, by linarith, by nlinarith, by nlinarith⟩
  have hrF3_nn : ∀ j : Fin 3,
      0 ≤ (rF3 j).rPlus ∧ 0 ≤ (rF3 j).rMinus ∧
      0 ≤ yPlus ((pier mu hmu).joints j) (rF3 j) ∧
      0 ≤ yMinus ((pier mu hmu).joints j) (rF3 j) := by
    intro j
    have h3mu_gt1 : 1 < 3 / mu := by rw [lt_div_iff₀ hmu]; linarith
    have h3mu_lt7 : 3 / mu < 7 := by rw [div_lt_iff₀ hmu]; nlinarith only [hmu, hgt]
    have hmu3 : mu * (3 / mu) = 3 := mul_div_cancel₀ 3 (ne_of_gt hmu)
    have h3mu_le6mu : 3 / mu < 6 * mu := by rw [div_lt_iff₀ hmu]; nlinarith only [hmu, hgt]
    have hp3 : mu * (p * (3 / mu)) = 3 * p := by linear_combination p * hmu3
    fin_cases j
    · refine ⟨?_, ?_, ?_, ?_⟩ <;> simp only [rF3, pierForce, pier, yPlus, yMinus, JointForce.normal] <;> norm_num <;> ring_nf <;> linarith only []
    · refine ⟨?_, ?_, ?_, ?_⟩ <;> simp only [rF3, pierForce, pier, yPlus, yMinus, JointForce.normal] <;> norm_num <;>
        nlinarith only [hp_pos, hmu, h3mu_gt1, h3mu_lt7, h3mu_le6mu]
    · refine ⟨?_, ?_, ?_, ?_⟩ <;> simp only [rF3, pierForce, pier, yPlus, yMinus, JointForce.normal] <;> norm_num <;>
        nlinarith only [hp_pos, hmu, h3mu_gt1, hp3]
  have hrF6_nn : ∀ j : Fin 3,
      0 ≤ (rF6 j).rPlus ∧ 0 ≤ (rF6 j).rMinus ∧
      0 ≤ yPlus ((pier mu hmu).joints j) (rF6 j) ∧
      0 ≤ yMinus ((pier mu hmu).joints j) (rF6 j) := by
    intro j
    have hdp_pos : 0 < d + p := by linarith only [hd_pos, hp_pos]
    have h6mu_gt1 : 1 < 6 * mu := by nlinarith only [hmu, hgt]
    have h6mu_lt7 : 6 * mu < 7 := by linarith only [hlt]
    have hmu6 : 3 < mu * (6 * mu) := by nlinarith only [hgt]
    fin_cases j
    · refine ⟨?_, ?_, ?_, ?_⟩ <;> simp only [rF6, pierForce, pier, yPlus, yMinus, JointForce.normal] <;> norm_num <;> ring_nf <;> linarith only []
    · refine ⟨?_, ?_, ?_, ?_⟩ <;> simp only [rF6, pierForce, pier, yPlus, yMinus, JointForce.normal] <;> norm_num <;>
        first | (ring_nf; linarith only []) | nlinarith only [hdp_pos, hmu, h6mu_gt1, h6mu_lt7]
    · refine ⟨?_, ?_, ?_, ?_⟩ <;> simp only [rF6, pierForce, pier, yPlus, yMinus, JointForce.normal] <;> norm_num <;>
        nlinarith only [hdp_pos, hmu, h6mu_gt1, hmu6]
  let uMean : Fin 2 → BlockVel := fun k =>
    if k.val = 0 then { vx := 1, vy := (1/3) * (1 - d), omega := -(2/3) * (1 - d) }
    else { vx := 1, vy := 0, omega := 0 }
  let sP : Fin 3 → ℝ := fun j => if j.val = 0 then p else 0
  let sM : Fin 3 → ℝ := fun j => if j.val = 0 then d + p else if j.val = 1 then 1 else 0
  let lamCol : Fin 12 → ℝ := fun q =>
    if q.val = 0 then p * (3 / mu)
    else if q.val = 1 then (d + p) * (6 * mu)
    else if q.val = 2 then (2/3) * lamA
    else if q.val = 5 then lamZ
    else if q.val = 11 then lamA
    else 0
  let rCol : Fin 12 → Fin 3 → JointForce := fun q =>
    if q.val = 0 then rF3
    else if q.val = 1 then rF6
    else if q.val = 2 then rA23
    else if q.val = 5 then rZ
    else if q.val = 11 then rA
    else rZero
  let uCol : Fin 12 → Fin 2 → BlockVel := fun pIdx k =>
    let sz := staticGen (pier mu hmu) rZ pIdx.castSucc
    let sa := staticGen (pier mu hmu) rA pIdx.castSucc
    if k.val = 0 then { vx := sz, vy := (1/3) * sa, omega := -(2/3) * sa }
    else { vx := sz, vy := 0, omega := 0 }
  have hkmean : ∀ q : Fin 12,
      kinGen (pier mu hmu) uMean sP sM q.castSucc =
        if q.val = 0 then p
        else if q.val = 1 then d + p
        else if q.val = 2 then (2/3) * (1 - d)
        else if q.val = 5 then 1
        else if q.val = 11 then 1 - d
        else 0 := by
    have hkf := pier_kin_formulas hmu uMean
    intro q; fin_cases q <;> dsimp only <;> simp only [kinGen, sP, sM] <;> norm_num
    · rw [hkf.2.2.1]; simp [uMean]; ring
    · rw [hkf.2.2.2.1]; simp [uMean]; ring
    · rw [hkf.2.2.2.2.2.1]; simp [uMean]
    · rw [hkf.2.2.2.2.2.2.1]; simp [uMean]
    · rw [hkf.2.2.2.2.2.2.2.2.1]; simp [uMean]
    · rw [hkf.2.2.2.2.2.2.2.2.2.1]; simp [uMean]; ring
  have hS_diff : ∀ pIdx : Fin 12,
      staticGen (pier mu hmu) rF3 pIdx.castSucc - staticGen (pier mu hmu) rF6 pIdx.castSucc =
      -(staticGen (pier mu hmu) rZ pIdx.castSucc - staticGen (pier mu hmu) rA pIdx.castSucc) := by
    have hmu_ne : mu ≠ 0 := ne_of_gt hmu
    have hcol1_poly : (d + p) * (6 * mu ^ 2) = 7 * d * mu + 3 * p := by
      have h1 := congrArg (· * mu) hcol1_eq
      field_simp [hmu_ne] at h1
      linarith
    have hcol1_exp : p * 3 - p * mu ^ 2 * 6 + mu * d * 7 - mu ^ 2 * d * 6 = 0 := by
      linear_combination -hcol1_poly
    intro pIdx
    fin_cases pIdx <;> dsimp only <;>
      simp only [staticGen, rF3, rF6, rZ, rA, pierForce, pier, yPlus, yMinus, JointForce.normal,
        lamZ, HZ, VZ, QZ] <;> norm_num <;>
      field_simp [hmu_ne] <;>
      ring_nf <;> linarith [hcol1_exp]
  have hS_scaleA : ∀ pIdx : Fin 12,
      staticGen (pier mu hmu) rA23 pIdx.castSucc =
      (2/3) * staticGen (pier mu hmu) rA pIdx.castSucc := by
    intro pIdx
    fin_cases pIdx <;> dsimp only <;>
      simp only [staticGen, rA23, rA, pierForce, pier, yPlus, yMinus, JointForce.normal] <;> norm_num <;> ring
  have hS_zero : ∀ pIdx : Fin 12, staticGen (pier mu hmu) rZero pIdx.castSucc = 0 := by
    intro pIdx
    fin_cases pIdx <;> dsimp only <;>
      simp only [staticGen, rZero, pierForce, pier, yPlus, yMinus, JointForce.normal] <;> norm_num
  refine ⟨{
    lam := lamZ
    r := rZ
    u := uMean
    sPlus := sP
    sMinus := sM
    stat := {
      eqX := (pierForce_eq_one hmu lamZ HZ VZ QZ).1
      eqY := (pierForce_eq_one hmu lamZ HZ VZ QZ).2.1
      eqM := (pierForce_eq_one hmu lamZ HZ VZ QZ).2.2
      rPlus_nonneg := fun j => (hrZ_nn j).1
      rMinus_nonneg := fun j => (hrZ_nn j).2.1
      yPlus_nonneg := fun j => (hrZ_nn j).2.2.1
      yMinus_nonneg := fun j => (hrZ_nn j).2.2.2
    }
    kin := {
      live_norm := by
        have hkf := pier_kin_formulas hmu uMean
        rw [hkf.1]; simp [uMean]
      gapPlus_nonneg := fun j => by
        have hkf := pier_kin_formulas hmu uMean
        fin_cases j <;> dsimp only
        · rw [show (⟨0, by decide⟩ : Fin 3) = 0 from rfl, hkf.2.2.1]; simp [uMean]; linarith only [h1md_pos]
        · rw [show (⟨1, by decide⟩ : Fin 3) = 1 from rfl, hkf.2.2.2.2.2.1]; simp [uMean]
        · rw [show (⟨2, by decide⟩ : Fin 3) = 2 from rfl, hkf.2.2.2.2.2.2.2.2.1]; simp [uMean]
      gapMinus_nonneg := fun j => by
        have hkf := pier_kin_formulas hmu uMean
        fin_cases j <;> dsimp only
        · rw [show (⟨0, by decide⟩ : Fin 3) = 0 from rfl, hkf.2.2.2.1]; simp [uMean]; ring_nf; norm_num
        · rw [show (⟨1, by decide⟩ : Fin 3) = 1 from rfl, hkf.2.2.2.2.2.2.1]; simp [uMean]
        · rw [show (⟨2, by decide⟩ : Fin 3) = 2 from rfl, hkf.2.2.2.2.2.2.2.2.2.1]; simp [uMean]; linarith only [h1md_pos]
      sPlus_nonneg := fun j => by fin_cases j <;> simp only [sP] <;> norm_num; linarith only [hp_pos]
      sMinus_nonneg := fun j => by fin_cases j <;> simp only [sM] <;> norm_num; linarith only [hd_pos, hp_pos]
      slip_decomp := fun j => by
        have hkf := pier_kin_formulas hmu uMean
        fin_cases j <;> dsimp only
        · rw [show (⟨0, by decide⟩ : Fin 3) = 0 from rfl, hkf.2.2.2.2.1]; simp [uMean, sP, sM]; ring
        · rw [show (⟨1, by decide⟩ : Fin 3) = 1 from rfl, hkf.2.2.2.2.2.2.2.1]; simp [uMean, sP, sM]
        · rw [show (⟨2, by decide⟩ : Fin 3) = 2 from rfl, hkf.2.2.2.2.2.2.2.2.2.2]; simp [uMean, sP, sM]; ring
    }
    lamCol := lamCol
    rCol := rCol
    col_eqX := fun q k => by
      have h0 := pierForce_homog_eq hmu 0 0 0 0 0
      rw [hkmean q]; fin_cases q <;> dsimp only <;>
        simp only [lamCol, rCol, rF3, rF6, rA23, rZ, rA, rZero] <;> norm_num <;>
        first
        | exact (pierForce_homog_eq hmu _ _ _ _ _).1 k
        | exact (pierForce_eq_one hmu _ _ _ _).1 k
        | simpa using h0.1 k
    col_eqY := fun q k => by
      have h0 := pierForce_homog_eq hmu 0 0 0 0 0
      rw [hkmean q]; fin_cases q <;> dsimp only <;>
        simp only [lamCol, rCol, rF3, rF6, rA23, rZ, rA, rZero] <;> norm_num <;>
        first
        | exact (pierForce_homog_eq hmu _ _ _ _ _).2.1 k
        | exact (pierForce_eq_one hmu _ _ _ _).2.1 k
        | simpa using h0.2.1 k
    col_eqM := fun q k => by
      have h0 := pierForce_homog_eq hmu 0 0 0 0 0
      rw [hkmean q]; fin_cases q <;> dsimp only <;>
        simp only [lamCol, rCol, rF3, rF6, rA23, rZ, rA, rZero] <;> norm_num <;>
        first
        | exact (pierForce_homog_eq hmu _ _ _ _ _).2.2 k
        | exact (pierForce_eq_one hmu _ _ _ _).2.2 k
        | simpa using h0.2.2 k
    col_rPlus_nonneg := fun q j => by
      fin_cases q <;> simp only [rCol] <;> norm_num
      · exact (hrF3_nn j).1
      · exact (hrF6_nn j).1
      · have := (hrA_nn j).1; fin_cases j <;> simp only [rA23, rA, pierForce] at this ⊢ <;> norm_num at this ⊢ <;> linarith
      · fin_cases j <;> simp only [rZero, pierForce] <;> norm_num
      · fin_cases j <;> simp only [rZero, pierForce] <;> norm_num
      · exact (hrZ_nn j).1
      · fin_cases j <;> simp only [rZero, pierForce] <;> norm_num
      · fin_cases j <;> simp only [rZero, pierForce] <;> norm_num
      · fin_cases j <;> simp only [rZero, pierForce] <;> norm_num
      · fin_cases j <;> simp only [rZero, pierForce] <;> norm_num
      · fin_cases j <;> simp only [rZero, pierForce] <;> norm_num
      · exact (hrA_nn j).1
    col_rMinus_nonneg := fun q j => by
      fin_cases q <;> simp only [rCol] <;> norm_num
      · exact (hrF3_nn j).2.1
      · exact (hrF6_nn j).2.1
      · have := (hrA_nn j).2.1; fin_cases j <;> simp only [rA23, rA, pierForce] at this ⊢ <;> norm_num at this ⊢ <;> linarith
      · fin_cases j <;> simp only [rZero, pierForce] <;> norm_num
      · fin_cases j <;> simp only [rZero, pierForce] <;> norm_num
      · exact (hrZ_nn j).2.1
      · fin_cases j <;> simp only [rZero, pierForce] <;> norm_num
      · fin_cases j <;> simp only [rZero, pierForce] <;> norm_num
      · fin_cases j <;> simp only [rZero, pierForce] <;> norm_num
      · fin_cases j <;> simp only [rZero, pierForce] <;> norm_num
      · fin_cases j <;> simp only [rZero, pierForce] <;> norm_num
      · exact (hrA_nn j).2.1
    col_yPlus_nonneg := fun q j => by
      fin_cases q <;> simp only [rCol] <;> norm_num
      · exact (hrF3_nn j).2.2.1
      · exact (hrF6_nn j).2.2.1
      · have := (hrA_nn j).2.2.1
        fin_cases j <;> simp only [rA23, rA, pierForce, pier, yPlus, JointForce.normal] at this ⊢ <;> norm_num at this ⊢ <;> linarith
      · fin_cases j <;> simp only [rZero, pierForce, pier, yPlus, JointForce.normal] <;> norm_num
      · fin_cases j <;> simp only [rZero, pierForce, pier, yPlus, JointForce.normal] <;> norm_num
      · exact (hrZ_nn j).2.2.1
      · fin_cases j <;> simp only [rZero, pierForce, pier, yPlus, JointForce.normal] <;> norm_num
      · fin_cases j <;> simp only [rZero, pierForce, pier, yPlus, JointForce.normal] <;> norm_num
      · fin_cases j <;> simp only [rZero, pierForce, pier, yPlus, JointForce.normal] <;> norm_num
      · fin_cases j <;> simp only [rZero, pierForce, pier, yPlus, JointForce.normal] <;> norm_num
      · fin_cases j <;> simp only [rZero, pierForce, pier, yPlus, JointForce.normal] <;> norm_num
      · exact (hrA_nn j).2.2.1
    col_yMinus_nonneg := fun q j => by
      fin_cases q <;> simp only [rCol] <;> norm_num
      · exact (hrF3_nn j).2.2.2
      · exact (hrF6_nn j).2.2.2
      · have := (hrA_nn j).2.2.2
        fin_cases j <;> simp only [rA23, rA, pierForce, pier, yMinus, JointForce.normal] at this ⊢ <;> norm_num at this ⊢ <;> linarith
      · fin_cases j <;> simp only [rZero, pierForce, pier, yMinus, JointForce.normal] <;> norm_num
      · fin_cases j <;> simp only [rZero, pierForce, pier, yMinus, JointForce.normal] <;> norm_num
      · exact (hrZ_nn j).2.2.2
      · fin_cases j <;> simp only [rZero, pierForce, pier, yMinus, JointForce.normal] <;> norm_num
      · fin_cases j <;> simp only [rZero, pierForce, pier, yMinus, JointForce.normal] <;> norm_num
      · fin_cases j <;> simp only [rZero, pierForce, pier, yMinus, JointForce.normal] <;> norm_num
      · fin_cases j <;> simp only [rZero, pierForce, pier, yMinus, JointForce.normal] <;> norm_num
      · fin_cases j <;> simp only [rZero, pierForce, pier, yMinus, JointForce.normal] <;> norm_num
      · exact (hrA_nn j).2.2.2
    col_diag_zero := fun q => by
      fin_cases q <;> dsimp only <;>
        simp only [staticGen, rCol, rF3, rF6, rA23, rZ, rA, rZero, pier, yPlus, yMinus, JointForce.normal] <;>
        norm_num <;> simp only [pierForce] <;> norm_num
      · exact Or.inr (by ring)
      · exact Or.inr (by ring)
      · dsimp only [lamA, QA]; ring
      · dsimp only [VZ, HZ] at hy1m_Z ⊢; linarith
      · dsimp only [HA, QA]; ring
    uCol := uCol
    uCol_live := fun pIdx => by
      have hkf := pier_kin_formulas hmu (uCol pIdx)
      rw [hkf.1]; simp [uCol]
    uCol_gapPlus := fun pIdx j => by
      have hkf := pier_kin_formulas hmu (uCol pIdx)
      fin_cases j
      · change gapPlus (pier mu hmu).blocks (uCol pIdx) ((pier mu hmu).joints 0) =
          staticGen (pier mu hmu) (rCol 2) pIdx.castSucc
        rw [hkf.2.2.1]; simp only [uCol, rCol]; norm_num; rw [hS_scaleA pIdx]; ring
      · change gapPlus (pier mu hmu).blocks (uCol pIdx) ((pier mu hmu).joints 1) =
          staticGen (pier mu hmu) (rCol 6) pIdx.castSucc
        rw [hkf.2.2.2.2.2.1]; simp only [uCol, rCol]; norm_num; rw [hS_zero pIdx]
      · change gapPlus (pier mu hmu).blocks (uCol pIdx) ((pier mu hmu).joints 2) =
          staticGen (pier mu hmu) (rCol 10) pIdx.castSucc
        rw [hkf.2.2.2.2.2.2.2.2.1]; simp only [uCol, rCol]; norm_num; rw [hS_zero pIdx]
    uCol_gapMinus := fun pIdx j => by
      have hkf := pier_kin_formulas hmu (uCol pIdx)
      fin_cases j
      · change gapMinus (pier mu hmu).blocks (uCol pIdx) ((pier mu hmu).joints 0) =
          staticGen (pier mu hmu) (rCol 3) pIdx.castSucc
        rw [hkf.2.2.2.1]; simp only [uCol, rCol]; norm_num; rw [hS_zero pIdx]; ring
      · change gapMinus (pier mu hmu).blocks (uCol pIdx) ((pier mu hmu).joints 1) =
          staticGen (pier mu hmu) (rCol 7) pIdx.castSucc
        rw [hkf.2.2.2.2.2.2.1]; simp only [uCol, rCol]; norm_num; rw [hS_zero pIdx]
      · change gapMinus (pier mu hmu).blocks (uCol pIdx) ((pier mu hmu).joints 2) =
          staticGen (pier mu hmu) (rCol 11) pIdx.castSucc
        rw [hkf.2.2.2.2.2.2.2.2.2.1]; simp only [uCol, rCol]; norm_num; ring
    uCol_slip := fun pIdx j => by
      have hkf := pier_kin_formulas hmu (uCol pIdx)
      fin_cases j
      · change slipVel (pier mu hmu).blocks (uCol pIdx) ((pier mu hmu).joints 0) =
          staticGen (pier mu hmu) (rCol 0) pIdx.castSucc - staticGen (pier mu hmu) (rCol 1) pIdx.castSucc
        rw [hkf.2.2.2.2.1]; simp only [uCol, rCol]; norm_num; rw [hS_diff pIdx]; ring
      · change slipVel (pier mu hmu).blocks (uCol pIdx) ((pier mu hmu).joints 1) =
          staticGen (pier mu hmu) (rCol 4) pIdx.castSucc - staticGen (pier mu hmu) (rCol 5) pIdx.castSucc
        rw [hkf.2.2.2.2.2.2.2.1]; simp only [uCol, rCol]; norm_num; rw [hS_zero pIdx]; ring
      · change slipVel (pier mu hmu).blocks (uCol pIdx) ((pier mu hmu).joints 2) =
          staticGen (pier mu hmu) (rCol 8) pIdx.castSucc - staticGen (pier mu hmu) (rCol 9) pIdx.castSucc
        rw [hkf.2.2.2.2.2.2.2.2.2.2]; simp only [uCol, rCol]; norm_num; ring
    lifted_power := by
      have hkf := pier_kin_formulas hmu uMean
      rw [hkf.2.1, sum_fin3]
      simp only [uMean, rCol, rF3, rF6, rZ, rZero, pier, JointForce.normal]
      norm_num
      simp only [pierForce]
      norm_num
      dsimp only [lamZ, lamA, HZ, HA, VZ] at hy1m_Z ⊢
      linarith
  }, rfl⟩

/-- **Theorem (Exact Split-Slip Escape Family for ALL `μ ∈ (1/√2, 1)`):**
For every `μ` with `1 < 2 * μ²` and `μ < 1`, there exists an exact `LiftedFeasible (pier mu)`
point achieving `pierRightBranchObj mu = (21 + 37μ + 18μ²) / (15 + 19μ - 18μ²)`. -/
theorem pier_right_branch_lifted_feasible {mu : ℝ} (hmu : 0 < mu)
    (hgt : 1 < 2 * mu^2) (hlt : mu < 1) :
    ∃ lf : LiftedFeasible (pier mu hmu), lf.lam = pierRightBranchObj mu := by
  have hmu_gt_half : (1 : ℝ) / 2 < mu := by nlinarith
  have h34_pos : 0 < 3 + 4 * mu := by linarith
  have hden_pos : 0 < 15 + 19 * mu - 18 * mu^2 := by nlinarith
  have h76_pos : 0 < 7 - 6 * mu := by linarith
  have h2m1_pos : 0 < 2 * mu^2 - 1 := by linarith
  let h := 6 / (3 + 4 * mu)
  let d := (3 * (2 * mu - 1) * (mu + 2)) / (15 + 19 * mu - 18 * mu^2)
  let p := (d * (7 - 6 * mu) * mu) / (3 * (2 * mu^2 - 1))
  have hh_pos : 0 < h := div_pos (by norm_num) h34_pos
  have hd_pos : 0 < d := div_pos (by nlinarith) hden_pos
  have hden_ne : 15 + 19 * mu - 18 * mu^2 ≠ 0 := ne_of_gt hden_pos
  have h34_ne : 3 + 4 * mu ≠ 0 := ne_of_gt h34_pos
  have h2m1_ne : 3 * (2 * mu^2 - 1) ≠ 0 := by linarith
  have hmu_ne : mu ≠ 0 := ne_of_gt hmu
  have h1md_eq : 1 - d = ((7 - 6 * mu) * (3 + 4 * mu)) / (15 + 19 * mu - 18 * mu^2) := by
    dsimp [d]; rw [eq_div_iff hden_ne, sub_mul, one_mul, div_mul_cancel₀ _ hden_ne]; ring
  have h1md_pos : 0 < 1 - d := by rw [h1md_eq]; apply div_pos (mul_pos h76_pos h34_pos) hden_pos
  have hp_pos : 0 < p := div_pos (mul_pos (mul_pos hd_pos h76_pos) hmu) (by linarith)
  have hh_eq : (3 + 4 * mu) * h = 6 := mul_div_cancel₀ 6 h34_ne
  have hy0m_A_nn : 0 ≤ mu * (3 + mu * h) - 1 := by
    have : mu * (3 + mu * h) - 1 = (18 * mu^2 + 5 * mu - 3) / (3 + 4 * mu) := by
      dsimp [h]; rw [eq_div_iff h34_ne]
      have : mu * (3 + mu * (6 / (3 + 4 * mu))) * (3 + 4 * mu) =
          3 * mu * (3 + 4 * mu) + mu^2 * ((6 / (3 + 4 * mu)) * (3 + 4 * mu)) := by ring
      rw [sub_mul, one_mul, this, div_mul_cancel₀ _ h34_ne]; ring
    rw [this]; apply div_nonneg (by nlinarith) (le_of_lt h34_pos)
  have hy1m_A_eq : mu * (3 - mu * h) - h = (3 * (2 * mu - 1) * (mu + 2)) / (3 + 4 * mu) := by
    dsimp [h]; rw [eq_div_iff h34_ne]
    have : (mu * (3 - mu * (6 / (3 + 4 * mu))) - 6 / (3 + 4 * mu)) * (3 + 4 * mu) =
        3 * mu * (3 + 4 * mu) - (mu^2 + 1) * ((6 / (3 + 4 * mu)) * (3 + 4 * mu)) := by ring
    rw [this, div_mul_cancel₀ _ h34_ne]; ring
  have hy1m_A_nn : 0 ≤ mu * (3 - mu * h) - h := by
    rw [hy1m_A_eq]; apply div_nonneg (by nlinarith) (le_of_lt h34_pos)
  have hy1m_Z_eq : (1 - d) * (mu * (3 - mu * h) - h) - d * (7 - 6 * mu) = 0 := by
    rw [h1md_eq, hy1m_A_eq]; dsimp [d]
    have hprod_ne : (15 + 19 * mu - 18 * mu^2) * (3 + 4 * mu) ≠ 0 := mul_ne_zero hden_ne h34_ne
    have hmul : (((7 - 6 * mu) * (3 + 4 * mu)) / (15 + 19 * mu - 18 * mu^2)) *
        ((3 * (2 * mu - 1) * (mu + 2)) / (3 + 4 * mu)) =
        ((3 * (2 * mu - 1) * (mu + 2)) / (15 + 19 * mu - 18 * mu^2)) * (7 - 6 * mu) := by
      rw [div_mul_div_comm, div_mul_eq_mul_div, div_eq_div_iff hprod_ne hden_ne]
      ring
    linarith
  have hcol1_eq : (d + p) * (6 * mu) = 7 * d + p * (3 / mu) := by
    have hp_mul : p * (3 * (2 * mu^2 - 1)) = d * (7 - 6 * mu) * mu := div_mul_cancel₀ _ h2m1_ne
    have hdiff : ((d + p) * (6 * mu) - (7 * d + p * (3 / mu))) * mu = 0 := by
      have : ((d + p) * (6 * mu) - (7 * d + p * (3 / mu))) * mu =
          p * (3 * (2 * mu^2 - 1)) - d * (7 - 6 * mu) * mu + p * (3 - (3 / mu) * mu) := by ring
      rw [this, hp_mul, div_mul_cancel₀ _ hmu_ne]; ring
    have := mul_eq_zero.mp hdiff
    rcases this with h0 | h0
    · linarith
    · exact absurd h0 hmu_ne
  rcases pier_right_branch_from_params hmu hgt hlt hd_pos h1md_pos hh_pos hp_pos
      hh_eq hy0m_A_nn hy1m_A_nn hy1m_Z_eq hcol1_eq with ⟨lf, hlam⟩
  refine ⟨lf, ?_⟩
  rw [hlam, h1md_eq]; dsimp [d, h, pierRightBranchObj]
  rw [eq_div_iff hden_ne]
  have hterm1 : ((7 - 6 * mu) * (3 + 4 * mu)) / (15 + 19 * mu - 18 * mu^2) * (1 + 6 / (3 + 4 * mu)) *
      (15 + 19 * mu - 18 * mu^2) = (7 - 6 * mu) * ((3 + 4 * mu) + 6) := by
    have : ((7 - 6 * mu) * (3 + 4 * mu)) / (15 + 19 * mu - 18 * mu^2) * (1 + 6 / (3 + 4 * mu)) *
        (15 + 19 * mu - 18 * mu^2) =
        (((7 - 6 * mu) * (3 + 4 * mu)) / (15 + 19 * mu - 18 * mu^2) * (15 + 19 * mu - 18 * mu^2)) *
        (1 + 6 / (3 + 4 * mu)) := by ring
    rw [this, div_mul_cancel₀ _ hden_ne]
    have : (7 - 6 * mu) * (3 + 4 * mu) * (1 + 6 / (3 + 4 * mu)) =
        (7 - 6 * mu) * ((3 + 4 * mu) + (3 + 4 * mu) * (6 / (3 + 4 * mu))) := by ring
    rw [this, mul_div_cancel₀ _ h34_ne]
  have hterm2 : 7 * (3 * (2 * mu - 1) * (mu + 2) / (15 + 19 * mu - 18 * mu^2)) *
      (15 + 19 * mu - 18 * mu^2) = 7 * (3 * (2 * mu - 1) * (mu + 2)) := by
    rw [mul_assoc, div_mul_cancel₀ _ hden_ne]
  rw [add_mul, hterm1, hterm2]; ring

/-- **Theorem (Strict Discontinuous Jump of Degree-2 RLT at `μ = 1/√2`):**
At `μ = 1/√2`, the base Level-1 RLT lower bound equals `41/23 + (24/23)√2 > 3.258`, whereas
the right-hand limit of `pierRightBranchObj μ` as `μ ↓ 1/√2` is strictly below `2.890`,
a machine-checked discontinuous drop exceeding `0.368`! -/
theorem pier_rlt_discontinuity_at_inv_sqrt2 :
    pierRightBranchObj (1 / Real.sqrt 2) + 36/100 < 41/23 + (24/23) * Real.sqrt 2 := by
  have hs2_lo := sqrt2_gt_1414
  have hs2_hi := sqrt2_lt_1415
  have hsq2 : Real.sqrt 2 ^ 2 = 2 := Real.sq_sqrt (by norm_num)
  have hinv_s2 : 1 / Real.sqrt 2 = Real.sqrt 2 / 2 := by
    have hpos : Real.sqrt 2 ≠ 0 := ne_of_gt (Real.sqrt_pos.mpr (by norm_num))
    field_simp [hpos]; linarith
  unfold pierRightBranchObj
  rw [hinv_s2]
  have hsq_half : (Real.sqrt 2 / 2) ^ 2 = 1 / 2 := by
    rw [div_pow, hsq2]; norm_num
  rw [hsq_half]
  have hden_pos : 0 < 15 + 19 * (Real.sqrt 2 / 2) - 18 * (1 / 2) := by linarith
  have hlt : (21 + 37 * (Real.sqrt 2 / 2) + 18 * (1 / 2)) /
      (15 + 19 * (Real.sqrt 2 / 2) - 18 * (1 / 2)) < 289/100 := by
    rw [div_lt_iff₀ hden_pos]
    linarith
  linarith

/-! ### 6. Big-M-Free 2-Leaf Sign-Split Repair at `μ = 4/5` (Closes `1553/467` Back to Exact `4`!) -/

/-- Leaf 1 (`s0+ = 0`) exact rational 36-term Positivstellensatz coefficients at `μ = 4/5`. -/
private def pierFourFifthsLeafLeftCoeff (p q : Fin 13) : ℝ :=
  match p.val, q.val with
  | 0,  1  => 10/33
  | 0,  4  => 40/319
  | 1,  1  => -35/33
  | 1,  3  => 1845/5036
  | 1,  10 => 32765/98202
  | 2,  1  => 8/33
  | 2,  2  => -1
  | 2,  4  => 80/957
  | 2,  7  => 5/8
  | 3,  3  => -1903/2518
  | 3,  7  => 5/8
  | 3,  10 => 32765/147303
  | 4,  4  => -170/957
  | 4,  10 => 89755/294606
  | 5,  1  => 40385/27698
  | 5,  2  => 1215/2518
  | 5,  4  => 209285/83094
  | 5,  5  => -7105/2518
  | 5,  7  => 1215/5036
  | 5,  10 => 141410/147303
  | 6,  2  => 1001/2518
  | 6,  5  => 16/33
  | 6,  6  => -10499/5036
  | 6,  7  => 8297/10072
  | 6,  11 => 17313/13849
  | 7,  7  => -3/8
  | 8,  8  => -89523/80576
  | 8,  9  => 28029/40288
  | 9,  6  => 1125/2518
  | 9,  8  => 10893/80576
  | 9,  9  => -22179/40288
  | 10, 4  => 76/319
  | 10, 9  => 6693/10072
  | 10, 10 => -169913/196404
  | 11, 8  => 6693/10072
  | 11, 11 => -5/2
  | _,  _  => 0

private lemma pierFourFifthsLeafLeftCoeff_nonneg (p q : Fin 13) (hnd : ¬(p = q ∧ p.val < 12)) :
    0 ≤ pierFourFifthsLeafLeftCoeff p q := by
  unfold pierFourFifthsLeafLeftCoeff
  split <;>
    first
    | (exfalso; apply hnd; exact ⟨Fin.ext (by omega), by omega⟩)
    | norm_num

/-- Leaf 2 (`s0- = 0`) exact rational 36-term Positivstellensatz coefficients at `μ = 4/5`. -/
private def pierFourFifthsLeafRightCoeff (p q : Fin 13) : ℝ :=
  match p.val, q.val with
  | 0,  0  => -95245/84816
  | 0,  3  => 565/496
  | 0,  4  => 3/2
  | 0,  10 => 1595/2232
  | 1,  0  => 116795/84816
  | 1,  3  => 565/496
  | 1,  7  => 16350/54529
  | 1,  10 => 335/2232
  | 2,  2  => -5/2
  | 2,  4  => 58/93
  | 2,  5  => 35/93
  | 2,  6  => 35/124
  | 2,  12 => 58/93
  | 3,  3  => -5/2
  | 3,  7  => 105165/218116
  | 4,  0  => 2365/10602
  | 4,  4  => -679/400
  | 5,  2  => 105/124
  | 5,  4  => 17199/12400
  | 5,  5  => -95/31
  | 5,  7  => 418095/436232
  | 6,  5  => 2
  | 6,  6  => -135/62
  | 6,  10 => 319/279
  | 7,  7  => -32729/54529
  | 8,  0  => 4525/10602
  | 8,  8  => -1197/992
  | 8,  9  => 1197/992
  | 9,  4  => 19/10
  | 9,  6  => 15/31
  | 9,  7  => 64125/218116
  | 9,  8  => 147/992
  | 9,  9  => -147/992
  | 10, 10 => -263/372
  | 11, 6  => 219/248
  | 11, 11 => -5/2
  | _,  _  => 0

private lemma pierFourFifthsLeafRightCoeff_nonneg (p q : Fin 13) (hnd : ¬(p = q ∧ p.val < 12)) :
    0 ≤ pierFourFifthsLeafRightCoeff p q := by
  unfold pierFourFifthsLeafRightCoeff
  split <;>
    first
    | (exfalso; apply hnd; exact ⟨Fin.ext (by omega), by omega⟩)
    | norm_num

set_option maxHeartbeats 800000 in
private def pierFourFifthsCertL : PositivstellensatzCert (pier (4/5) (by norm_num)) where
  bound := 4
  zeroK := fun q => decide (q = (0 : Fin 13))
  coeff := pierFourFifthsLeafLeftCoeff
  coeff_nonneg := fun p q hnd _ => pierFourFifthsLeafLeftCoeff_nonneg p q hnd
  identity := by
    intro lam r u sPlus sMinus hs hk hzero
    have he := pier_static_elim (mu := 4/5) (by norm_num) hs
    have hkf := pier_kin_formulas (mu := 4/5) (by norm_num) u
    have hvx0 : (u 0).vx = 1 := by linarith [hk.live_norm, hkf.1]
    have hs0p_zero : sPlus 0 = 0 := by
      have h := hzero 0 (by decide)
      unfold kinGen at h; norm_num at h; exact h
    have hsm0 : sMinus 0 = 1 + (3/2) * (u 0).omega := by
      have := hk.slip_decomp 0; linarith [hkf.2.2.2.2.1, hs0p_zero]
    have hsp1 : sPlus 1 = -((u 1).vx + (3/4) * (u 1).omega) + sMinus 1 := by
      have := hk.slip_decomp 1; linarith [hkf.2.2.2.2.2.2.2.1]
    have hsp2 : sPlus 2 = ((u 1).vy - (u 1).omega) - ((u 0).vy + (1/2) * (u 0).omega) + sMinus 2 := by
      have := hk.slip_decomp 2; linarith [hkf.2.2.2.2.2.2.2.2.2.2]
    let f : Fin 13 → Fin 13 → ℝ := fun p q =>
      staticGen (pier (4/5) (by norm_num)) r p *
      kinGen (pier (4/5) (by norm_num)) u sPlus sMinus q
    change _ = ∑ p : Fin 13, ∑ q : Fin 13, pierFourFifthsLeafLeftCoeff p q * f p q
    rw [sum_fin13]; simp_rw [sum_fin13]
    simp only [pierFourFifthsLeafLeftCoeff, Fin.val_zero, Fin.val_one, Fin.val_two,
      show (3 : Fin 13).val = 3 from rfl, show (4 : Fin 13).val = 4 from rfl,
      show (5 : Fin 13).val = 5 from rfl, show (6 : Fin 13).val = 6 from rfl,
      show (7 : Fin 13).val = 7 from rfl, show (8 : Fin 13).val = 8 from rfl,
      show (9 : Fin 13).val = 9 from rfl, show (10 : Fin 13).val = 10 from rfl,
      show (11 : Fin 13).val = 11 from rfl, show (12 : Fin 13).val = 12 from rfl,
      zero_mul, add_zero, zero_add]
    dsimp only [f, staticGen, kinGen, yPlus, yMinus, JointForce.normal]
    norm_num
    rw [hkf.2.2.1, hkf.2.2.2.1, hkf.2.2.2.2.2.1, hkf.2.2.2.2.2.2.1,
        hkf.2.2.2.2.2.2.2.2.1, hkf.2.2.2.2.2.2.2.2.2.1]
    dsimp only [pier]
    norm_num
    rw [he.1, he.2.1, he.2.2.1, he.2.2.2.1, he.2.2.2.2.1, he.2.2.2.2.2.1]
    rw [hvx0, hsm0, hsp1, hsp2]
    ring

set_option maxHeartbeats 800000 in
private def pierFourFifthsCertR : PositivstellensatzCert (pier (4/5) (by norm_num)) where
  bound := 4
  zeroK := fun q => decide (q = (1 : Fin 13))
  coeff := pierFourFifthsLeafRightCoeff
  coeff_nonneg := fun p q hnd _ => pierFourFifthsLeafRightCoeff_nonneg p q hnd
  identity := by
    intro lam r u sPlus sMinus hs hk hzero
    have he := pier_static_elim (mu := 4/5) (by norm_num) hs
    have hkf := pier_kin_formulas (mu := 4/5) (by norm_num) u
    have hvx0 : (u 0).vx = 1 := by linarith [hk.live_norm, hkf.1]
    have hs0m_zero : sMinus 0 = 0 := by
      have h := hzero 1 (by decide)
      unfold kinGen at h; norm_num at h; exact h
    have hsp0 : sPlus 0 = -(1 + (3/2) * (u 0).omega) := by
      have := hk.slip_decomp 0; linarith [hkf.2.2.2.2.1, hs0m_zero]
    have hsp1 : sPlus 1 = -((u 1).vx + (3/4) * (u 1).omega) + sMinus 1 := by
      have := hk.slip_decomp 1; linarith [hkf.2.2.2.2.2.2.2.1]
    have hsp2 : sPlus 2 = ((u 1).vy - (u 1).omega) - ((u 0).vy + (1/2) * (u 0).omega) + sMinus 2 := by
      have := hk.slip_decomp 2; linarith [hkf.2.2.2.2.2.2.2.2.2.2]
    let f : Fin 13 → Fin 13 → ℝ := fun p q =>
      staticGen (pier (4/5) (by norm_num)) r p *
      kinGen (pier (4/5) (by norm_num)) u sPlus sMinus q
    change _ = ∑ p : Fin 13, ∑ q : Fin 13, pierFourFifthsLeafRightCoeff p q * f p q
    rw [sum_fin13]; simp_rw [sum_fin13]
    simp only [pierFourFifthsLeafRightCoeff, Fin.val_zero, Fin.val_one, Fin.val_two,
      show (3 : Fin 13).val = 3 from rfl, show (4 : Fin 13).val = 4 from rfl,
      show (5 : Fin 13).val = 5 from rfl, show (6 : Fin 13).val = 6 from rfl,
      show (7 : Fin 13).val = 7 from rfl, show (8 : Fin 13).val = 8 from rfl,
      show (9 : Fin 13).val = 9 from rfl, show (10 : Fin 13).val = 10 from rfl,
      show (11 : Fin 13).val = 11 from rfl, show (12 : Fin 13).val = 12 from rfl,
      zero_mul, add_zero, zero_add]
    dsimp only [f, staticGen, kinGen, yPlus, yMinus, JointForce.normal]
    norm_num
    rw [hkf.2.2.1, hkf.2.2.2.1, hkf.2.2.2.2.2.1, hkf.2.2.2.2.2.2.1,
        hkf.2.2.2.2.2.2.2.2.1, hkf.2.2.2.2.2.2.2.2.2.1]
    dsimp only [pier]
    norm_num
    rw [he.1, he.2.1, he.2.2.1, he.2.2.2.1, he.2.2.2.2.1, he.2.2.2.2.2.1]
    rw [hvx0, hsp0, hsp1, hsp2]
    ring

/-- **Theorem (Big-M-Free Exact Sign-Split Repair at `μ = 4/5`):**
While base Level-1 RLT drops to `1553/467 ≈ 3.325` at `μ = 4/5`, splitting ONLY the single
unloadable joint `0` on `s+_0 = 0 ∨ s-_0 = 0` yields a valid 2-leaf `SignSplitTree` certifying
the EXACT physical collapse load `4 ≤ cs.lam` across ALL physical collapse states! -/
theorem pier_sign_split_repair_at_four_fifths :
    ∃ t : SignSplitTree (pier (4/5) (by norm_num)),
      t.bound = 4 ∧ t.validPath (fun _ => false) := by
  refine ⟨SignSplitTree.splitSlip 0 (SignSplitTree.leaf pierFourFifthsCertL) (SignSplitTree.leaf pierFourFifthsCertR), ?_, ?_⟩
  · dsimp [SignSplitTree.bound, pierFourFifthsCertL, pierFourFifthsCertR]; norm_num
  · dsimp [SignSplitTree.validPath, pierFourFifthsCertL, pierFourFifthsCertR]
    constructor <;> intro q hq <;> simpa using hq

/-- Corollary: at `μ = 4/5`, EVERY physical collapse state satisfies `4 ≤ cs.lam`! -/
theorem pier_four_fifths_exact_lower_bound (cs : CollapseState (pier (4/5) (by norm_num))) :
    4 ≤ cs.lam := by
  rcases pier_sign_split_repair_at_four_fifths with ⟨t, hbound, hvalid⟩
  have h := sign_split_tree_sound t hvalid cs
  linarith

end FrictionalDuality

end
