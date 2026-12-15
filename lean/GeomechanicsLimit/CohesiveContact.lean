import FrictionalDuality.BilinearRLT
import Mathlib.Basic.Real.Basic
import Mathlib.Data.Fin.Basic
import Mathlib.Algebra.BigOperators.Group.Finset.Basic
import Mathlib.Algebra.BigOperators.Ring.Finset
import Mathlib.Algebra.BigOperators.Fin
import Mathlib.Algebra.Order.BigOperators.Group.Finset
import Mathlib.Tactic.Ring
import Mathlib.Tactic.Linarith
import Mathlib.Tactic.LinearCombination

/-!
# Cohesive-Frictional Mohr-Coulomb Contact Mechanics with General Dilation `ψ ∈ [0, φ]`

This module generalizes Paper 1 (`FrictionalDuality`) to **cohesive-frictional soil and rock
discontinuities** parameterized by:
- cohesion `c_j ≥ 0` across contact length `L_j = 2 * h_j > 0` (cohesive shear capacity `C_j = c_j * L_j`),
- friction tangent `μ_j = tan φ_j > 0`, and
- arbitrary dilation tangent `η_j = tan ψ_j ∈ [0, μ_j]` spanning:
  - `η_j = 0` (`ψ_j = 0`, zero-dilation non-associative),
  - `0 < η_j < μ_j` (`0 < ψ_j < φ_j`, partial-dilation non-associative soils/rocks), and
  - `η_j = μ_j` (`ψ_j = φ_j`, classical associative normality plasticity).

Core proved theorems (zero `sorry`, core Lean axioms only):
1. `geo_virtual_power_identity`: exact virtual power directly from raw wedge/block coordinates.
2. `geo_collapse_dissipation_identity`: exact non-associative dissipation identity
   `λ + P₀(u) = ∑_j (c_j L_j + (μ_j - η_j) N_j) (s_j⁺ + s_j⁻)`, isolating the exact
   **non-associativity dissipation defect `(μ_j - η_j) N_j`**.
3. `geo_associative_work_bound`, `geo_associative_upper_bound`, `geo_associative_static_lower_bound`:
   classical convex associative upper-bound theorem showing `λ_NA ≤ λ_assoc` for all `η_j ∈ [0, μ_j]`,
   and exact strong duality when `η_j = μ_j`.
4. `geo_collapse_one_sided_slip`: unconditional reduction to mutually exclusive slip
   `s_j⁺ = 0 ∨ s_j⁻ = 0` for all `c_j ≥ 0`, `μ_j > 0`, `η_j ∈ [0, μ_j]`.
5. `geo_dual_positivstellensatz_sound`, `geo_sign_split_tree_sound`: exact degree-2 bilinear
   Positivstellensatz and big-M-free sign-disjunction soundness over `ℝ`.
6. `geo_radenkovic_lower_bound`, `geo_casapulla_cohesive_lower_bound`: cohesive-dilatant
   generalizations of classical safe lower bounds.
-/

namespace GeomechanicsLimit

open scoped BigOperators

/-- A planar rigid soil/rock wedge or structural block with centroid `(cx, cy)`, dead wrench
`(f0x, f0y, m0)` (e.g., self-weight, fixed overburden, prestress), and proportional live wrench
`(f1x, f1y, m1)` (e.g., bearing load, slope surcharge, retaining-wall thrust, seismic load). -/
structure GeoBlock where
  cx : ℝ
  cy : ℝ
  f0x : ℝ
  f0y : ℝ
  m0 : ℝ
  f1x : ℝ
  f1y : ℝ
  m1 : ℝ

/-- A planar Mohr-Coulomb cohesive-frictional discontinuity connecting `blkA` (`none` = bedrock /
rigid boundary) to `blkB`, centered at `(jx, jy)`, with normal `(nx, ny)` pointing from `blkA`
into `blkB`, half-length `halfLen > 0` (`L = 2 * halfLen`), cohesion `cohesion ≥ 0`,
friction tangent `mu = tan φ > 0`, and dilation tangent `eta = tan ψ ∈ [0, mu]`. -/
structure GeoJoint (nb : Nat) where
  blkA : Option (Fin nb)
  blkB : Fin nb
  jx : ℝ
  jy : ℝ
  nx : ℝ
  ny : ℝ
  halfLen : ℝ
  cohesion : ℝ
  mu : ℝ
  eta : ℝ
  halfLen_pos : 0 < halfLen
  cohesion_nonneg : 0 ≤ cohesion
  mu_pos : 0 < mu
  eta_nonneg : 0 ≤ eta
  eta_le_mu : eta ≤ mu

/-- A planar rigid-block / multi-wedge geotechnical assembly. -/
structure GeoAssembly (nb nj : Nat) where
  blocks : Fin nb → GeoBlock
  joints : Fin nj → GeoJoint nb

/-- Tangent vector `(tx, ty) = (-ny, nx)` (90° CCW from normal). -/
def GeoJoint.tx {nb : Nat} (jt : GeoJoint nb) : ℝ := -jt.ny
def GeoJoint.ty {nb : Nat} (jt : GeoJoint nb) : ℝ := jt.nx

/-- Total discontinuity length `L_j = 2 * h_j > 0`. -/
def GeoJoint.length {nb : Nat} (jt : GeoJoint nb) : ℝ := 2 * jt.halfLen

/-- Total cohesive shear capacity `C_j = c_j * L_j = 2 * c_j * h_j ≥ 0`. -/
def GeoJoint.cohesiveCap {nb : Nat} (jt : GeoJoint nb) : ℝ := jt.cohesion * jt.length

lemma GeoJoint.length_pos {nb : Nat} (jt : GeoJoint nb) : 0 < jt.length := by
  unfold GeoJoint.length; linarith [jt.halfLen_pos]

lemma GeoJoint.cohesiveCap_nonneg {nb : Nat} (jt : GeoJoint nb) : 0 ≤ jt.cohesiveCap :=
  mul_nonneg jt.cohesion_nonneg (le_of_lt jt.length_pos)

/-- Positive and negative endpoints `p± = p_j ± halfLen * t` of a discontinuity. -/
def GeoJoint.pxPlus {nb : Nat} (jt : GeoJoint nb) : ℝ := jt.jx + jt.halfLen * jt.tx
def GeoJoint.pyPlus {nb : Nat} (jt : GeoJoint nb) : ℝ := jt.jy + jt.halfLen * jt.ty
def GeoJoint.pxMinus {nb : Nat} (jt : GeoJoint nb) : ℝ := jt.jx - jt.halfLen * jt.tx
def GeoJoint.pyMinus {nb : Nat} (jt : GeoJoint nb) : ℝ := jt.jy - jt.halfLen * jt.ty

/-- Generalized velocity of a rigid wedge/block: `(vx, vy, omega)` at its centroid (`omega` CCW). -/
structure GeoBlockVel where
  vx : ℝ
  vy : ℝ
  omega : ℝ

/-- Rigid-body velocity `(vx_p, vy_p)` at planar point `(px, py)` on block `b`. -/
def geoPointVelX (b : GeoBlock) (u : GeoBlockVel) (_px py : ℝ) : ℝ :=
  u.vx - u.omega * (py - b.cy)

def geoPointVelY (b : GeoBlock) (u : GeoBlockVel) (px _py : ℝ) : ℝ :=
  u.vy + u.omega * (px - b.cx)

/-- Velocity of side A (zero if bedrock/rigid boundary) at `(px, py)`. -/
def geoSideAVelX {nb : Nat} (blocks : Fin nb → GeoBlock) (u : Fin nb → GeoBlockVel)
    (a : Option (Fin nb)) (px py : ℝ) : ℝ :=
  match a with
  | none => 0
  | some k => geoPointVelX (blocks k) (u k) px py

def geoSideAVelY {nb : Nat} (blocks : Fin nb → GeoBlock) (u : Fin nb → GeoBlockVel)
    (a : Option (Fin nb)) (px py : ℝ) : ℝ :=
  match a with
  | none => 0
  | some k => geoPointVelY (blocks k) (u k) px py

/-- Relative velocity `(dvx, dvy)` of `blkB` minus `blkA` at `(px, py)`. -/
def geoRelVelX {nb : Nat} (blocks : Fin nb → GeoBlock) (u : Fin nb → GeoBlockVel)
    (jt : GeoJoint nb) (px py : ℝ) : ℝ :=
  geoPointVelX (blocks jt.blkB) (u jt.blkB) px py - geoSideAVelX blocks u jt.blkA px py

def geoRelVelY {nb : Nat} (blocks : Fin nb → GeoBlock) (u : Fin nb → GeoBlockVel)
    (jt : GeoJoint nb) (px py : ℝ) : ℝ :=
  geoPointVelY (blocks jt.blkB) (u jt.blkB) px py - geoSideAVelY blocks u jt.blkA px py

/-- Geometric endpoint normal opening velocities `g+`, `g-`, center normal velocity `vn`,
relative angular velocity `domega`, and center tangential slip `vt`. -/
def geoGapPlus {nb : Nat} (blocks : Fin nb → GeoBlock) (u : Fin nb → GeoBlockVel)
    (jt : GeoJoint nb) : ℝ :=
  geoRelVelX blocks u jt jt.pxPlus jt.pyPlus * jt.nx +
  geoRelVelY blocks u jt jt.pxPlus jt.pyPlus * jt.ny

def geoGapMinus {nb : Nat} (blocks : Fin nb → GeoBlock) (u : Fin nb → GeoBlockVel)
    (jt : GeoJoint nb) : ℝ :=
  geoRelVelX blocks u jt jt.pxMinus jt.pyMinus * jt.nx +
  geoRelVelY blocks u jt jt.pxMinus jt.pyMinus * jt.ny

def geoCenterNormalVel {nb : Nat} (blocks : Fin nb → GeoBlock) (u : Fin nb → GeoBlockVel)
    (jt : GeoJoint nb) : ℝ :=
  geoRelVelX blocks u jt jt.jx jt.jy * jt.nx +
  geoRelVelY blocks u jt jt.jx jt.jy * jt.ny

def geoRelOmega {nb : Nat} (u : Fin nb → GeoBlockVel) (jt : GeoJoint nb) : ℝ :=
  (u jt.blkB).omega - match jt.blkA with | none => 0 | some k => (u k).omega

def geoSlipVel {nb : Nat} (blocks : Fin nb → GeoBlock) (u : Fin nb → GeoBlockVel)
    (jt : GeoJoint nb) : ℝ :=
  geoRelVelX blocks u jt jt.jx jt.jy * jt.tx +
  geoRelVelY blocks u jt jt.jx jt.jy * jt.ty

/-- Non-associative dilated endpoint opening slacks:
`d± = g±(u) - η_j * (s_j⁺ + s_j⁻) ≥ 0`. -/
def geoDilGapPlus {nb nj : Nat} (A : GeoAssembly nb nj) (u : Fin nb → GeoBlockVel)
    (sPlus sMinus : Fin nj → ℝ) (j : Fin nj) : ℝ :=
  geoGapPlus A.blocks u (A.joints j) - (A.joints j).eta * (sPlus j + sMinus j)

def geoDilGapMinus {nb nj : Nat} (A : GeoAssembly nb nj) (u : Fin nb → GeoBlockVel)
    (sPlus sMinus : Fin nj → ℝ) (j : Fin nj) : ℝ :=
  geoGapMinus A.blocks u (A.joints j) - (A.joints j).eta * (sPlus j + sMinus j)

/-- Exact kinematic endpoint formulas for unit normal (`nx^2 + ny^2 = 1`). -/
theorem geo_gapPlus_eq_vn_sub {nb : Nat} (blocks : Fin nb → GeoBlock) (u : Fin nb → GeoBlockVel)
    (jt : GeoJoint nb) (hunit : jt.nx ^ 2 + jt.ny ^ 2 = 1) :
    geoGapPlus blocks u jt = geoCenterNormalVel blocks u jt - jt.halfLen * geoRelOmega u jt := by
  unfold geoGapPlus geoCenterNormalVel geoRelOmega geoRelVelX geoRelVelY geoSideAVelX geoSideAVelY
  unfold geoPointVelX geoPointVelY GeoJoint.pxPlus GeoJoint.pyPlus GeoJoint.tx GeoJoint.ty
  cases hA : jt.blkA with
  | none =>
    dsimp only
    linear_combination -jt.halfLen * (u jt.blkB).omega * hunit
  | some k =>
    dsimp only
    linear_combination -jt.halfLen * ((u jt.blkB).omega - (u k).omega) * hunit

theorem geo_gapMinus_eq_vn_add {nb : Nat} (blocks : Fin nb → GeoBlock) (u : Fin nb → GeoBlockVel)
    (jt : GeoJoint nb) (hunit : jt.nx ^ 2 + jt.ny ^ 2 = 1) :
    geoGapMinus blocks u jt = geoCenterNormalVel blocks u jt + jt.halfLen * geoRelOmega u jt := by
  unfold geoGapMinus geoCenterNormalVel geoRelOmega geoRelVelX geoRelVelY geoSideAVelX geoSideAVelY
  unfold geoPointVelX geoPointVelY GeoJoint.pxMinus GeoJoint.pyMinus GeoJoint.tx GeoJoint.ty
  cases hA : jt.blkA with
  | none =>
    dsimp only
    linear_combination jt.halfLen * (u jt.blkB).omega * hunit
  | some k =>
    dsimp only
    linear_combination jt.halfLen * ((u jt.blkB).omega - (u k).omega) * hunit

/-- Contact reactions exerted by `blkA` on `blkB`:
endpoint compressive normal forces `rPlus, rMinus ≥ 0` (tension cutoff) and tangential shear `shear`. -/
structure GeoJointForce where
  rPlus : ℝ
  rMinus : ℝ
  shear : ℝ

/-- Total compressive normal force `N = rPlus + rMinus`. -/
def GeoJointForce.normal (rf : GeoJointForce) : ℝ := rf.rPlus + rf.rMinus

/-- Cohesive-frictional Mohr-Coulomb yield slacks:
`y+ = c*L + mu*N + V ≥ 0`, `y- = c*L + mu*N - V ≥ 0`. -/
def geoYPlus {nb : Nat} (jt : GeoJoint nb) (rf : GeoJointForce) : ℝ :=
  jt.cohesiveCap + jt.mu * rf.normal + rf.shear

def geoYMinus {nb : Nat} (jt : GeoJoint nb) (rf : GeoJointForce) : ℝ :=
  jt.cohesiveCap + jt.mu * rf.normal - rf.shear

/-- 2D cross product `(px - cx) * fy - (py - cy) * fx`. -/
def geoMomentAbout (cx cy px py fx fy : ℝ) : ℝ :=
  (px - cx) * fy - (py - cy) * fx

/-- Force `(fx, fy)` and moment `mz` exerted by joint `jt` carrying `rf` onto block `k`. -/
def geoJointFxOn {nb : Nat} (jt : GeoJoint nb) (rf : GeoJointForce) (k : Fin nb) : ℝ :=
  (if jt.blkB = k then 1 else 0) * (rf.normal * jt.nx + rf.shear * jt.tx) -
  (if jt.blkA = some k then 1 else 0) * (rf.normal * jt.nx + rf.shear * jt.tx)

def geoJointFyOn {nb : Nat} (jt : GeoJoint nb) (rf : GeoJointForce) (k : Fin nb) : ℝ :=
  (if jt.blkB = k then 1 else 0) * (rf.normal * jt.ny + rf.shear * jt.ty) -
  (if jt.blkA = some k then 1 else 0) * (rf.normal * jt.ny + rf.shear * jt.ty)

def geoJointMzOn {nb : Nat} (b : GeoBlock) (jt : GeoJoint nb) (rf : GeoJointForce) (k : Fin nb) : ℝ :=
  let mTot :=
    geoMomentAbout b.cx b.cy jt.pxPlus jt.pyPlus (rf.rPlus * jt.nx) (rf.rPlus * jt.ny) +
    geoMomentAbout b.cx b.cy jt.pxMinus jt.pyMinus (rf.rMinus * jt.nx) (rf.rMinus * jt.ny) +
    geoMomentAbout b.cx b.cy jt.jx jt.jy (rf.shear * jt.tx) (rf.shear * jt.ty)
  (if jt.blkB = k then 1 else 0) * mTot -
  (if jt.blkA = some k then 1 else 0) * mTot

/-- Equilibrium residuals `(Ex, Ey, Em)` on block `k` under dead load + `lam` * live load + joints. -/
def geoEqResX {nb nj : Nat} (A : GeoAssembly nb nj) (lam : ℝ) (r : Fin nj → GeoJointForce)
    (k : Fin nb) : ℝ :=
  (A.blocks k).f0x + lam * (A.blocks k).f1x + ∑ j : Fin nj, geoJointFxOn (A.joints j) (r j) k

def geoEqResY {nb nj : Nat} (A : GeoAssembly nb nj) (lam : ℝ) (r : Fin nj → GeoJointForce)
    (k : Fin nb) : ℝ :=
  (A.blocks k).f0y + lam * (A.blocks k).f1y + ∑ j : Fin nj, geoJointFyOn (A.joints j) (r j) k

def geoEqResM {nb nj : Nat} (A : GeoAssembly nb nj) (lam : ℝ) (r : Fin nj → GeoJointForce)
    (k : Fin nb) : ℝ :=
  (A.blocks k).m0 + lam * (A.blocks k).m1 +
  ∑ j : Fin nj, geoJointMzOn (A.blocks k) (A.joints j) (r j) k

/-- Dead-load and live-load external power. -/
def geoDeadPower {nb nj : Nat} (A : GeoAssembly nb nj) (u : Fin nb → GeoBlockVel) : ℝ :=
  ∑ k : Fin nb,
    ((A.blocks k).f0x * (u k).vx + (A.blocks k).f0y * (u k).vy + (A.blocks k).m0 * (u k).omega)

def geoLivePower {nb nj : Nat} (A : GeoAssembly nb nj) (u : Fin nb → GeoBlockVel) : ℝ :=
  ∑ k : Fin nb,
    ((A.blocks k).f1x * (u k).vx + (A.blocks k).f1y * (u k).vy + (A.blocks k).m1 * (u k).omega)

private lemma single_joint_virtual_work_geo {nb : Nat} (blocks : Fin nb → GeoBlock)
    (u : Fin nb → GeoBlockVel) (jt : GeoJoint nb) (rf : GeoJointForce) :
    (∑ k : Fin nb,
      (geoJointFxOn jt rf k * (u k).vx +
       geoJointFyOn jt rf k * (u k).vy +
       geoJointMzOn (blocks k) jt rf k * (u k).omega)) =
    rf.rPlus * geoGapPlus blocks u jt +
    rf.rMinus * geoGapMinus blocks u jt +
    rf.shear * geoSlipVel blocks u jt := by
  have hsplit : ∀ k : Fin nb,
      geoJointFxOn jt rf k * (u k).vx + geoJointFyOn jt rf k * (u k).vy +
        geoJointMzOn (blocks k) jt rf k * (u k).omega =
      (if jt.blkB = k then
        rf.rPlus * (geoPointVelX (blocks k) (u k) jt.pxPlus jt.pyPlus * jt.nx +
                    geoPointVelY (blocks k) (u k) jt.pxPlus jt.pyPlus * jt.ny) +
        rf.rMinus * (geoPointVelX (blocks k) (u k) jt.pxMinus jt.pyMinus * jt.nx +
                     geoPointVelY (blocks k) (u k) jt.pxMinus jt.pyMinus * jt.ny) +
        rf.shear * (geoPointVelX (blocks k) (u k) jt.jx jt.jy * jt.tx +
                    geoPointVelY (blocks k) (u k) jt.jx jt.jy * jt.ty)
       else 0) -
      (if jt.blkA = some k then
        rf.rPlus * (geoPointVelX (blocks k) (u k) jt.pxPlus jt.pyPlus * jt.nx +
                    geoPointVelY (blocks k) (u k) jt.pxPlus jt.pyPlus * jt.ny) +
        rf.rMinus * (geoPointVelX (blocks k) (u k) jt.pxMinus jt.pyMinus * jt.nx +
                     geoPointVelY (blocks k) (u k) jt.pxMinus jt.pyMinus * jt.ny) +
        rf.shear * (geoPointVelX (blocks k) (u k) jt.jx jt.jy * jt.tx +
                    geoPointVelY (blocks k) (u k) jt.jx jt.jy * jt.ty)
       else 0) := by
    intro k
    unfold geoJointFxOn geoJointFyOn geoJointMzOn GeoJointForce.normal geoMomentAbout
      geoPointVelX geoPointVelY
    by_cases hb : jt.blkB = k <;> by_cases ha : jt.blkA = some k <;> simp [hb, ha] <;> ring
  simp_rw [hsplit, Finset.sum_sub_distrib]
  have hB :
      (∑ k : Fin nb,
        if jt.blkB = k then
          rf.rPlus * (geoPointVelX (blocks k) (u k) jt.pxPlus jt.pyPlus * jt.nx +
                      geoPointVelY (blocks k) (u k) jt.pxPlus jt.pyPlus * jt.ny) +
          rf.rMinus * (geoPointVelX (blocks k) (u k) jt.pxMinus jt.pyMinus * jt.nx +
                       geoPointVelY (blocks k) (u k) jt.pxMinus jt.pyMinus * jt.ny) +
          rf.shear * (geoPointVelX (blocks k) (u k) jt.jx jt.jy * jt.tx +
                      geoPointVelY (blocks k) (u k) jt.jx jt.jy * jt.ty)
        else 0) =
      rf.rPlus * (geoPointVelX (blocks jt.blkB) (u jt.blkB) jt.pxPlus jt.pyPlus * jt.nx +
                  geoPointVelY (blocks jt.blkB) (u jt.blkB) jt.pxPlus jt.pyPlus * jt.ny) +
      rf.rMinus * (geoPointVelX (blocks jt.blkB) (u jt.blkB) jt.pxMinus jt.pyMinus * jt.nx +
                   geoPointVelY (blocks jt.blkB) (u jt.blkB) jt.pxMinus jt.pyMinus * jt.ny) +
      rf.shear * (geoPointVelX (blocks jt.blkB) (u jt.blkB) jt.jx jt.jy * jt.tx +
                  geoPointVelY (blocks jt.blkB) (u jt.blkB) jt.jx jt.jy * jt.ty) := by
    rw [Finset.sum_ite_eq Finset.univ jt.blkB]
    simp
  have hA :
      (∑ k : Fin nb,
        if jt.blkA = some k then
          rf.rPlus * (geoPointVelX (blocks k) (u k) jt.pxPlus jt.pyPlus * jt.nx +
                      geoPointVelY (blocks k) (u k) jt.pxPlus jt.pyPlus * jt.ny) +
          rf.rMinus * (geoPointVelX (blocks k) (u k) jt.pxMinus jt.pyMinus * jt.nx +
                       geoPointVelY (blocks k) (u k) jt.pxMinus jt.pyMinus * jt.ny) +
          rf.shear * (geoPointVelX (blocks k) (u k) jt.jx jt.jy * jt.tx +
                      geoPointVelY (blocks k) (u k) jt.jx jt.jy * jt.ty)
        else 0) =
      rf.rPlus * (geoSideAVelX blocks u jt.blkA jt.pxPlus jt.pyPlus * jt.nx +
                  geoSideAVelY blocks u jt.blkA jt.pxPlus jt.pyPlus * jt.ny) +
      rf.rMinus * (geoSideAVelX blocks u jt.blkA jt.pxMinus jt.pyMinus * jt.nx +
                   geoSideAVelY blocks u jt.blkA jt.pxMinus jt.pyMinus * jt.ny) +
      rf.shear * (geoSideAVelX blocks u jt.blkA jt.jx jt.jy * jt.tx +
                  geoSideAVelY blocks u jt.blkA jt.jx jt.jy * jt.ty) := by
    cases hopt : jt.blkA with
    | none =>
      simp [geoSideAVelX, geoSideAVelY]
    | some k0 =>
      simp only [Option.some.injEq, geoSideAVelX, geoSideAVelY]
      rw [Finset.sum_ite_eq Finset.univ k0]
      simp
  rw [hB, hA]
  unfold geoGapPlus geoGapMinus geoSlipVel geoRelVelX geoRelVelY
  ring

/-- **Exact Virtual-Power Identity for Cohesive-Frictional Geotechnical Assemblies:**
holds identically for arbitrary trial velocities `u` and contact reactions `r`. -/
theorem geo_virtual_power_identity {nb nj : Nat} (A : GeoAssembly nb nj) (lam : ℝ)
    (r : Fin nj → GeoJointForce) (u : Fin nb → GeoBlockVel) :
    (∑ k : Fin nb, (geoEqResX A lam r k * (u k).vx + geoEqResY A lam r k * (u k).vy +
                    geoEqResM A lam r k * (u k).omega)) =
    geoDeadPower A u + lam * geoLivePower A u +
    ∑ j : Fin nj,
      ((r j).rPlus * geoGapPlus A.blocks u (A.joints j) +
       (r j).rMinus * geoGapMinus A.blocks u (A.joints j) +
       (r j).shear * geoSlipVel A.blocks u (A.joints j)) := by
  unfold geoEqResX geoEqResY geoEqResM geoDeadPower geoLivePower
  have h1 : ∀ k : Fin nb,
      ((A.blocks k).f0x + lam * (A.blocks k).f1x +
        ∑ j : Fin nj, geoJointFxOn (A.joints j) (r j) k) * (u k).vx +
      ((A.blocks k).f0y + lam * (A.blocks k).f1y +
        ∑ j : Fin nj, geoJointFyOn (A.joints j) (r j) k) * (u k).vy +
      ((A.blocks k).m0 + lam * (A.blocks k).m1 +
        ∑ j : Fin nj, geoJointMzOn (A.blocks k) (A.joints j) (r j) k) * (u k).omega =
      ((A.blocks k).f0x * (u k).vx + (A.blocks k).f0y * (u k).vy + (A.blocks k).m0 * (u k).omega) +
      lam * ((A.blocks k).f1x * (u k).vx + (A.blocks k).f1y * (u k).vy + (A.blocks k).m1 * (u k).omega) +
      ∑ j : Fin nj, (geoJointFxOn (A.joints j) (r j) k * (u k).vx +
                     geoJointFyOn (A.joints j) (r j) k * (u k).vy +
                     geoJointMzOn (A.blocks k) (A.joints j) (r j) k * (u k).omega) := by
    intro k
    simp only [add_mul, Finset.sum_mul, Finset.sum_add_distrib]
    ring
  simp_rw [h1]
  rw [Finset.sum_add_distrib, Finset.sum_add_distrib, ← Finset.mul_sum]
  congr 1
  rw [Finset.sum_comm]
  apply Finset.sum_congr rfl
  intro j _
  exact single_joint_virtual_work_geo A.blocks u (A.joints j) (r j)

/-- Static admissibility under no-tension Mohr-Coulomb yield `(c_j, φ_j)`:
equilibrium + compressive reactions `r_j± ≥ 0` + Mohr-Coulomb slacks `y_j± = c_j L_j + μ_j N_j ± V_j ≥ 0`. -/
structure GeoStaticallyAdmissible {nb nj : Nat} (A : GeoAssembly nb nj) (lam : ℝ)
    (r : Fin nj → GeoJointForce) : Prop where
  eqX : ∀ k, geoEqResX A lam r k = 0
  eqY : ∀ k, geoEqResY A lam r k = 0
  eqM : ∀ k, geoEqResM A lam r k = 0
  rPlus_nonneg : ∀ j, 0 ≤ (r j).rPlus
  rMinus_nonneg : ∀ j, 0 ≤ (r j).rMinus
  yPlus_nonneg : ∀ j, 0 ≤ geoYPlus (A.joints j) (r j)
  yMinus_nonneg : ∀ j, 0 ≤ geoYMinus (A.joints j) (r j)

/-- Non-associative kinematic admissibility with arbitrary dilation tangent `η_j = tan ψ_j ∈ [0, μ_j]`:
unit live power, split tangential slip `v_t = s+ - s-`, and dilated opening `g±(u) - η_j(s+ + s-) ≥ 0`. -/
structure GeoKinematicallyAdmissible {nb nj : Nat} (A : GeoAssembly nb nj)
    (u : Fin nb → GeoBlockVel) (sPlus sMinus : Fin nj → ℝ) : Prop where
  live_norm : geoLivePower A u = 1
  dilGapPlus_nonneg : ∀ j, 0 ≤ geoDilGapPlus A u sPlus sMinus j
  dilGapMinus_nonneg : ∀ j, 0 ≤ geoDilGapMinus A u sPlus sMinus j
  sPlus_nonneg : ∀ j, 0 ≤ sPlus j
  sMinus_nonneg : ∀ j, 0 ≤ sMinus j
  slip_decomp : ∀ j, geoSlipVel A.blocks u (A.joints j) = sPlus j - sMinus j

/-- Classical associative kinematic admissibility (`ψ_j = φ_j`, i.e., `g±(u) - μ_j(s+ + s-) ≥ 0`). -/
structure GeoAssocKinematicallyAdmissible {nb nj : Nat} (A : GeoAssembly nb nj)
    (u : Fin nb → GeoBlockVel) (sPlus sMinus : Fin nj → ℝ) : Prop where
  live_norm : geoLivePower A u = 1
  assocGapPlus_nonneg : ∀ j, 0 ≤ geoGapPlus A.blocks u (A.joints j) - (A.joints j).mu * (sPlus j + sMinus j)
  assocGapMinus_nonneg : ∀ j, 0 ≤ geoGapMinus A.blocks u (A.joints j) - (A.joints j).mu * (sPlus j + sMinus j)
  sPlus_nonneg : ∀ j, 0 ≤ sPlus j
  sMinus_nonneg : ∀ j, 0 ≤ sMinus j
  slip_decomp : ∀ j, geoSlipVel A.blocks u (A.joints j) = sPlus j - sMinus j

/-- Kinematic cone monotonicity: every associative mechanism (`ψ = φ`) is automatically
kinematically admissible for any non-associative dilation angle `ψ ≤ φ` (`η ≤ μ`). -/
theorem geo_assoc_kin_is_nonassoc_kin {nb nj : Nat} {A : GeoAssembly nb nj}
    {u : Fin nb → GeoBlockVel} {sPlus sMinus : Fin nj → ℝ}
    (hk : GeoAssocKinematicallyAdmissible A u sPlus sMinus) :
    GeoKinematicallyAdmissible A u sPlus sMinus where
  live_norm := hk.live_norm
  dilGapPlus_nonneg := fun j => by
    unfold geoDilGapPlus
    have h1 := hk.assocGapPlus_nonneg j
    have h2 : 0 ≤ ((A.joints j).mu - (A.joints j).eta) * (sPlus j + sMinus j) :=
      mul_nonneg (sub_nonneg.mpr (A.joints j).eta_le_mu)
        (add_nonneg (hk.sPlus_nonneg j) (hk.sMinus_nonneg j))
    linarith
  dilGapMinus_nonneg := fun j => by
    unfold geoDilGapMinus
    have h1 := hk.assocGapMinus_nonneg j
    have h2 : 0 ≤ ((A.joints j).mu - (A.joints j).eta) * (sPlus j + sMinus j) :=
      mul_nonneg (sub_nonneg.mpr (A.joints j).eta_le_mu)
        (add_nonneg (hk.sPlus_nonneg j) (hk.sMinus_nonneg j))
    linarith
  sPlus_nonneg := hk.sPlus_nonneg
  sMinus_nonneg := hk.sMinus_nonneg
  slip_decomp := hk.slip_decomp

/-- Exact non-associative cohesive-frictional collapse state for general `(c_j, φ_j, ψ_j)`. -/
structure GeoCollapseState {nb nj : Nat} (A : GeoAssembly nb nj) where
  lam : ℝ
  r : Fin nj → GeoJointForce
  u : Fin nb → GeoBlockVel
  sPlus : Fin nj → ℝ
  sMinus : Fin nj → ℝ
  stat : GeoStaticallyAdmissible A lam r
  kin : GeoKinematicallyAdmissible A u sPlus sMinus
  comp_rPlus : ∀ j, (r j).rPlus * geoDilGapPlus A u sPlus sMinus j = 0
  comp_rMinus : ∀ j, (r j).rMinus * geoDilGapMinus A u sPlus sMinus j = 0
  comp_sPlus : ∀ j, geoYPlus (A.joints j) (r j) * sPlus j = 0
  comp_sMinus : ∀ j, geoYMinus (A.joints j) (r j) * sMinus j = 0

/-- **Exact Non-Associative Dissipation Identity:**
`λ + P₀(u) = ∑_j (c_j L_j + (μ_j - η_j) N_j) (s_j⁺ + s_j⁻)`.
Isolates the exact **non-associativity dissipation defect** `(μ_j - η_j) N_j` which vanishes
identically at associative normality (`η_j = μ_j`) and drives non-convex MPEC behavior whenever
`η_j < μ_j`. -/
theorem geo_collapse_dissipation_identity {nb nj : Nat} {A : GeoAssembly nb nj}
    (cs : GeoCollapseState A) :
    cs.lam + geoDeadPower A cs.u =
    ∑ j : Fin nj,
      ((A.joints j).cohesiveCap + ((A.joints j).mu - (A.joints j).eta) * (cs.r j).normal) *
        (cs.sPlus j + cs.sMinus j) := by
  have hvp := geo_virtual_power_identity A cs.lam cs.r cs.u
  have hzero : (∑ k : Fin nb, (geoEqResX A cs.lam cs.r k * (cs.u k).vx +
      geoEqResY A cs.lam cs.r k * (cs.u k).vy + geoEqResM A cs.lam cs.r k * (cs.u k).omega)) = 0 := by
    apply Finset.sum_eq_zero
    intro k _
    rw [cs.stat.eqX k, cs.stat.eqY k, cs.stat.eqM k]
    ring
  rw [hzero, cs.kin.live_norm, mul_one] at hvp
  have hterm : ∀ j : Fin nj,
      (cs.r j).rPlus * geoGapPlus A.blocks cs.u (A.joints j) +
      (cs.r j).rMinus * geoGapMinus A.blocks cs.u (A.joints j) +
      (cs.r j).shear * geoSlipVel A.blocks cs.u (A.joints j) =
      -(((A.joints j).cohesiveCap + ((A.joints j).mu - (A.joints j).eta) * (cs.r j).normal) *
          (cs.sPlus j + cs.sMinus j)) := by
    intro j
    have hrp := cs.comp_rPlus j
    have hrm := cs.comp_rMinus j
    have hsp := cs.comp_sPlus j
    have hsm := cs.comp_sMinus j
    unfold geoDilGapPlus at hrp
    unfold geoDilGapMinus at hrm
    unfold geoYPlus at hsp
    unfold geoYMinus at hsm
    rw [cs.kin.slip_decomp j]
    unfold GeoJointForce.normal at hsp hsm ⊢
    linarith
  simp_rw [hterm, Finset.sum_neg_distrib] at hvp
  linarith

/-- Nonnegativity of total cohesive-frictional plastic dissipation on every collapse state. -/
theorem geo_collapse_dissipation_nonneg {nb nj : Nat} {A : GeoAssembly nb nj}
    (cs : GeoCollapseState A) :
    0 ≤ cs.lam + geoDeadPower A cs.u := by
  rw [geo_collapse_dissipation_identity cs]
  apply Finset.sum_nonneg
  intro j _
  have hc : 0 ≤ (A.joints j).cohesiveCap := (A.joints j).cohesiveCap_nonneg
  have hme : 0 ≤ (A.joints j).mu - (A.joints j).eta := sub_nonneg.mpr (A.joints j).eta_le_mu
  have hN : 0 ≤ (cs.r j).normal := add_nonneg (cs.stat.rPlus_nonneg j) (cs.stat.rMinus_nonneg j)
  have hs : 0 ≤ cs.sPlus j + cs.sMinus j := add_nonneg (cs.kin.sPlus_nonneg j) (cs.kin.sMinus_nonneg j)
  exact mul_nonneg (add_nonneg hc (mul_nonneg hme hN)) hs

/-- **Fundamental Associative Static-Kinematic Work Inequality:**
For ANY statically admissible stress field `(lam, r)` and ANY associative kinematically
admissible mechanism `(u, sPlus, sMinus)`,
`lam ≤ ∑_j c_j L_j (s_j⁺ + s_j⁻) - P₀(u)`. -/
theorem geo_associative_work_bound {nb nj : Nat} {A : GeoAssembly nb nj}
    {lam : ℝ} {r : Fin nj → GeoJointForce} (hs : GeoStaticallyAdmissible A lam r)
    {u : Fin nb → GeoBlockVel} {sPlus sMinus : Fin nj → ℝ}
    (hk : GeoAssocKinematicallyAdmissible A u sPlus sMinus) :
    lam ≤ (∑ j : Fin nj, (A.joints j).cohesiveCap * (sPlus j + sMinus j)) - geoDeadPower A u := by
  have hvp := geo_virtual_power_identity A lam r u
  have hzero : (∑ k : Fin nb, (geoEqResX A lam r k * (u k).vx +
      geoEqResY A lam r k * (u k).vy + geoEqResM A lam r k * (u k).omega)) = 0 := by
    apply Finset.sum_eq_zero
    intro k _
    rw [hs.eqX k, hs.eqY k, hs.eqM k]
    ring
  rw [hzero, hk.live_norm, mul_one] at hvp
  have hsum_nn : 0 ≤ ∑ j : Fin nj,
      ((r j).rPlus * (geoGapPlus A.blocks u (A.joints j) - (A.joints j).mu * (sPlus j + sMinus j)) +
       (r j).rMinus * (geoGapMinus A.blocks u (A.joints j) - (A.joints j).mu * (sPlus j + sMinus j)) +
       geoYPlus (A.joints j) (r j) * sPlus j +
       geoYMinus (A.joints j) (r j) * sMinus j) := by
    apply Finset.sum_nonneg
    intro j _
    have h1 := mul_nonneg (hs.rPlus_nonneg j) (hk.assocGapPlus_nonneg j)
    have h2 := mul_nonneg (hs.rMinus_nonneg j) (hk.assocGapMinus_nonneg j)
    have h3 := mul_nonneg (hs.yPlus_nonneg j) (hk.sPlus_nonneg j)
    have h4 := mul_nonneg (hs.yMinus_nonneg j) (hk.sMinus_nonneg j)
    linarith
  have hrew : ∀ j : Fin nj,
      (r j).rPlus * (geoGapPlus A.blocks u (A.joints j) - (A.joints j).mu * (sPlus j + sMinus j)) +
      (r j).rMinus * (geoGapMinus A.blocks u (A.joints j) - (A.joints j).mu * (sPlus j + sMinus j)) +
      geoYPlus (A.joints j) (r j) * sPlus j +
      geoYMinus (A.joints j) (r j) * sMinus j =
      ((r j).rPlus * geoGapPlus A.blocks u (A.joints j) +
       (r j).rMinus * geoGapMinus A.blocks u (A.joints j) +
       (r j).shear * geoSlipVel A.blocks u (A.joints j)) +
      (A.joints j).cohesiveCap * (sPlus j + sMinus j) := by
    intro j
    rw [hk.slip_decomp j]
    unfold geoYPlus geoYMinus GeoJointForce.normal
    ring
  simp_rw [hrew] at hsum_nn
  rw [Finset.sum_add_distrib] at hsum_nn
  linarith

/-- **Associative Upper-Bound Theorem (Safety Warning for Classical Plasticity):**
Every physical non-associative collapse state `cs` (for arbitrary dilation `η_j ∈ [0, μ_j]`)
is upper-bounded by EVERY classical associative kinematic mechanism:
`cs.lam ≤ λ_assoc(u, s⁺, s⁻)`. Thus associative limit analysis is systematically an UPPER bound
and can be unsafe when `ψ < φ`. -/
theorem geo_associative_upper_bound {nb nj : Nat} {A : GeoAssembly nb nj}
    (cs : GeoCollapseState A)
    {u : Fin nb → GeoBlockVel} {sPlus sMinus : Fin nj → ℝ}
    (hk : GeoAssocKinematicallyAdmissible A u sPlus sMinus) :
    cs.lam ≤ (∑ j : Fin nj, (A.joints j).cohesiveCap * (sPlus j + sMinus j)) - geoDeadPower A u :=
  geo_associative_work_bound cs.stat hk

/-- **Convexity & Static Lower-Bound Theorem at Associative Normality (`ψ = φ`):**
When every joint is associative (`η_j = μ_j`), EVERY statically admissible load `lamHat` is a
valid lower bound on `cs.lam`, proving exact convex strong duality and uniqueness of the
associative collapse multiplier. -/
theorem geo_associative_static_lower_bound {nb nj : Nat} {A : GeoAssembly nb nj}
    (hassoc : ∀ j, (A.joints j).eta = (A.joints j).mu)
    (cs : GeoCollapseState A)
    {lamHat : ℝ} {rHat : Fin nj → GeoJointForce}
    (hstatHat : GeoStaticallyAdmissible A lamHat rHat) :
    lamHat ≤ cs.lam := by
  have hkAssoc : GeoAssocKinematicallyAdmissible A cs.u cs.sPlus cs.sMinus := {
    live_norm := cs.kin.live_norm
    assocGapPlus_nonneg := fun j => by
      have := cs.kin.dilGapPlus_nonneg j
      unfold geoDilGapPlus at this
      rwa [hassoc j] at this
    assocGapMinus_nonneg := fun j => by
      have := cs.kin.dilGapMinus_nonneg j
      unfold geoDilGapMinus at this
      rwa [hassoc j] at this
    sPlus_nonneg := cs.kin.sPlus_nonneg
    sMinus_nonneg := cs.kin.sMinus_nonneg
    slip_decomp := cs.kin.slip_decomp
  }
  have hle := geo_associative_work_bound hstatHat hkAssoc
  have hdiss := geo_collapse_dissipation_identity cs
  have heq : (∑ j : Fin nj,
      ((A.joints j).cohesiveCap + ((A.joints j).mu - (A.joints j).eta) * (cs.r j).normal) *
        (cs.sPlus j + cs.sMinus j)) =
      ∑ j : Fin nj, (A.joints j).cohesiveCap * (cs.sPlus j + cs.sMinus j) := by
    apply Finset.sum_congr rfl
    intro j _
    rw [hassoc j]
    ring
  rw [heq] at hdiss
  linarith

/-- **Unconditional One-Sided Slip Reduction for Cohesive-Frictional Dilatant Contacts:**
Every `GeoCollapseState A` (for arbitrary `c_j ≥ 0, μ_j > 0, η_j ∈ [0, μ_j]`) admits an equivalent
`GeoCollapseState A` with identical `(lam, r, u)` and mutually exclusive slip
`s_j⁺ = 0 ∨ s_j⁻ = 0` at every joint!
(Key mechanism: if both `s_j⁺ > 0` and `s_j⁻ > 0`, complementarity forces `y_j⁺ = y_j⁻ = 0`,
hence `c_j L_j + μ_j N_j = 0`, which forces `r_j⁺ = r_j⁻ = 0`, preserving dilated normal
complementarity when reducing `s_j⁺ + s_j⁻` to `|v_{t,j}|`!) -/
theorem geo_collapse_one_sided_slip {nb nj : Nat} {A : GeoAssembly nb nj}
    (cs : GeoCollapseState A) :
    ∃ cs' : GeoCollapseState A,
      cs'.lam = cs.lam ∧ cs'.r = cs.r ∧ cs'.u = cs.u ∧
      (∀ j, cs'.sPlus j = 0 ∨ cs'.sMinus j = 0) := by
  let sp' : Fin nj → ℝ := fun j => max (geoSlipVel A.blocks cs.u (A.joints j)) 0
  let sm' : Fin nj → ℝ := fun j => max (-(geoSlipVel A.blocks cs.u (A.joints j))) 0
  have hsum_le : ∀ j, sp' j + sm' j ≤ cs.sPlus j + cs.sMinus j := by
    intro j
    dsimp [sp', sm']
    have hdec := cs.kin.slip_decomp j
    have hsp := cs.kin.sPlus_nonneg j
    have hsm := cs.kin.sMinus_nonneg j
    by_cases h : 0 ≤ geoSlipVel A.blocks cs.u (A.joints j)
    · rw [max_eq_left h, max_eq_right (by linarith)]; linarith
    · push Not at h
      rw [max_eq_right (le_of_lt h), max_eq_left (by linarith)]; linarith
  have hsum_eq_or_zero : ∀ j,
      (sp' j + sm' j = cs.sPlus j + cs.sMinus j) ∨ ((cs.r j).rPlus = 0 ∧ (cs.r j).rMinus = 0) := by
    intro j
    by_cases h1 : cs.sPlus j = 0
    · left
      dsimp [sp', sm']
      have hdec := cs.kin.slip_decomp j
      have hsm := cs.kin.sMinus_nonneg j
      rw [hdec, h1, zero_sub]
      rw [max_eq_right (by linarith), max_eq_left (by linarith)]
      ring
    · by_cases h2 : cs.sMinus j = 0
      · left
        dsimp [sp', sm']
        have hdec := cs.kin.slip_decomp j
        have hsp := cs.kin.sPlus_nonneg j
        rw [hdec, h2, sub_zero]
        rw [max_eq_left hsp, max_eq_right (by linarith)]
      · right
        have hyp0 : geoYPlus (A.joints j) (cs.r j) = 0 :=
          (mul_eq_zero.mp (cs.comp_sPlus j)).resolve_right h1
        have hym0 : geoYMinus (A.joints j) (cs.r j) = 0 :=
          (mul_eq_zero.mp (cs.comp_sMinus j)).resolve_right h2
        unfold geoYPlus GeoJointForce.normal at hyp0
        unfold geoYMinus GeoJointForce.normal at hym0
        have hc := (A.joints j).cohesiveCap_nonneg
        have hmu := (A.joints j).mu_pos
        have hrp := cs.stat.rPlus_nonneg j
        have hrm := cs.stat.rMinus_nonneg j
        have hN0 : (cs.r j).rPlus + (cs.r j).rMinus = 0 := by nlinarith
        exact ⟨by linarith, by linarith⟩
  refine ⟨{
    lam := cs.lam
    r := cs.r
    u := cs.u
    sPlus := sp'
    sMinus := sm'
    stat := cs.stat
    kin := {
      live_norm := cs.kin.live_norm
      dilGapPlus_nonneg := fun j => by
        unfold geoDilGapPlus
        have h0 := cs.kin.dilGapPlus_nonneg j
        unfold geoDilGapPlus at h0
        have he := (A.joints j).eta_nonneg
        have hl := hsum_le j
        nlinarith
      dilGapMinus_nonneg := fun j => by
        unfold geoDilGapMinus
        have h0 := cs.kin.dilGapMinus_nonneg j
        unfold geoDilGapMinus at h0
        have he := (A.joints j).eta_nonneg
        have hl := hsum_le j
        nlinarith
      sPlus_nonneg := fun j => le_max_right _ _
      sMinus_nonneg := fun j => le_max_right _ _
      slip_decomp := fun j => by
        dsimp [sp', sm']
        by_cases h : 0 ≤ geoSlipVel A.blocks cs.u (A.joints j)
        · rw [max_eq_left h, max_eq_right (by linarith)]; ring
        · push Not at h
          rw [max_eq_right (le_of_lt h), max_eq_left (by linarith)]; ring
    }
    comp_rPlus := fun j => by
      rcases hsum_eq_or_zero j with heq | ⟨hrp0, _⟩
      · unfold geoDilGapPlus
        rw [heq]
        exact cs.comp_rPlus j
      · rw [hrp0, zero_mul]
    comp_rMinus := fun j => by
      rcases hsum_eq_or_zero j with heq | ⟨_, hrm0⟩
      · unfold geoDilGapMinus
        rw [heq]
        exact cs.comp_rMinus j
      · rw [hrm0, zero_mul]
    comp_sPlus := fun j => by
      dsimp [sp']
      by_cases h : 0 < geoSlipVel A.blocks cs.u (A.joints j)
      · have hspos : 0 < cs.sPlus j := by
          have := cs.kin.slip_decomp j
          have := cs.kin.sMinus_nonneg j
          linarith
        have hy0 : geoYPlus (A.joints j) (cs.r j) = 0 :=
          (mul_eq_zero.mp (cs.comp_sPlus j)).resolve_right (ne_of_gt hspos)
        rw [hy0, zero_mul]
      · push Not at h
        rw [max_eq_right h, mul_zero]
    comp_sMinus := fun j => by
      dsimp [sm']
      by_cases h : geoSlipVel A.blocks cs.u (A.joints j) < 0
      · have hsneg : 0 < cs.sMinus j := by
          have := cs.kin.slip_decomp j
          have := cs.kin.sPlus_nonneg j
          linarith
        have hy0 : geoYMinus (A.joints j) (cs.r j) = 0 :=
          (mul_eq_zero.mp (cs.comp_sMinus j)).resolve_right (ne_of_gt hsneg)
        rw [hy0, zero_mul]
      · push Not at h
        rw [max_eq_right (by linarith), mul_zero]
  }, rfl, rfl, rfl, fun j => by
    dsimp [sp', sm']
    by_cases h : 0 ≤ geoSlipVel A.blocks cs.u (A.joints j)
    · right; exact max_eq_right (by linarith)
    · left; exact max_eq_right (le_of_not_ge h)⟩

/-! ### Bilinear Positivstellensatz & Big-M-Free Sign-Disjunction Trees for Cohesive-Dilatant Geomechanics -/

/-- The `4*nj + 1` nonnegative static generators:
`4*j + 0 ↦ y+`, `4*j + 1 ↦ y-`, `4*j + 2 ↦ r+`, `4*j + 3 ↦ r-`, `4*nj ↦ 1`. -/
def geoStaticGen {nb nj : Nat} (A : GeoAssembly nb nj) (r : Fin nj → GeoJointForce)
    (p : Fin (4 * nj + 1)) : ℝ :=
  if h : p.val < 4 * nj then
    let j : Fin nj := ⟨p.val / 4, by omega⟩
    match p.val % 4 with
    | 0 => geoYPlus (A.joints j) (r j)
    | 1 => geoYMinus (A.joints j) (r j)
    | 2 => (r j).rPlus
    | _ => (r j).rMinus
  else 1

/-- The `4*nj + 1` nonnegative dilated kinematic generators:
`4*j + 0 ↦ s+`, `4*j + 1 ↦ s-`, `4*j + 2 ↦ d+ = g+ - η(s++s-)`, `4*j + 3 ↦ d- = g- - η(s++s-)`, `4*nj ↦ 1`. -/
def geoKinGen {nb nj : Nat} (A : GeoAssembly nb nj) (u : Fin nb → GeoBlockVel)
    (sPlus sMinus : Fin nj → ℝ) (q : Fin (4 * nj + 1)) : ℝ :=
  if h : q.val < 4 * nj then
    let j : Fin nj := ⟨q.val / 4, by omega⟩
    match q.val % 4 with
    | 0 => sPlus j
    | 1 => sMinus j
    | 2 => geoDilGapPlus A u sPlus sMinus j
    | _ => geoDilGapMinus A u sPlus sMinus j
  else 1

lemma geoStaticGen_nonneg {nb nj : Nat} {A : GeoAssembly nb nj} {lam : ℝ}
    {r : Fin nj → GeoJointForce} (hs : GeoStaticallyAdmissible A lam r) (p : Fin (4 * nj + 1)) :
    0 ≤ geoStaticGen A r p := by
  unfold geoStaticGen
  split_ifs with h
  · have hmod : p.val % 4 = 0 ∨ p.val % 4 = 1 ∨ p.val % 4 = 2 ∨ p.val % 4 = 3 := by omega
    rcases hmod with h0 | h1 | h2 | h3
    · simp [h0, hs.yPlus_nonneg]
    · simp [h1, hs.yMinus_nonneg]
    · simp [h2, hs.rPlus_nonneg]
    · simp [h3, hs.rMinus_nonneg]
  · norm_num

lemma geoKinGen_nonneg {nb nj : Nat} {A : GeoAssembly nb nj} {u : Fin nb → GeoBlockVel}
    {sPlus sMinus : Fin nj → ℝ} (hk : GeoKinematicallyAdmissible A u sPlus sMinus)
    (q : Fin (4 * nj + 1)) :
    0 ≤ geoKinGen A u sPlus sMinus q := by
  unfold geoKinGen
  split_ifs with h
  · have hmod : q.val % 4 = 0 ∨ q.val % 4 = 1 ∨ q.val % 4 = 2 ∨ q.val % 4 = 3 := by omega
    rcases hmod with h0 | h1 | h2 | h3
    · simp [h0, hk.sPlus_nonneg]
    · simp [h1, hk.sMinus_nonneg]
    · simp [h2, hk.dilGapPlus_nonneg]
    · simp [h3, hk.dilGapMinus_nonneg]
  · norm_num

lemma geo_diag_comp_zero {nb nj : Nat} {A : GeoAssembly nb nj} (cs : GeoCollapseState A)
    (i : Fin (4 * nj + 1)) (hi : i.val < 4 * nj) :
    geoStaticGen A cs.r i * geoKinGen A cs.u cs.sPlus cs.sMinus i = 0 := by
  unfold geoStaticGen geoKinGen
  simp only [hi, ↓reduceDIte]
  have hmod : i.val % 4 = 0 ∨ i.val % 4 = 1 ∨ i.val % 4 = 2 ∨ i.val % 4 = 3 := by omega
  rcases hmod with h0 | h1 | h2 | h3
  · simp [h0, cs.comp_sPlus]
  · simp [h1, cs.comp_sMinus]
  · simp [h2, cs.comp_rPlus]
  · simp [h3, cs.comp_rMinus]

/-- Degree-2 Positivstellensatz certificate for cohesive-frictional dilatant geomechanics. -/
structure GeoPositivstellensatzCert {nb nj : Nat} (A : GeoAssembly nb nj) where
  bound : ℝ
  zeroK : Fin (4 * nj + 1) → Bool
  coeff : Fin (4 * nj + 1) → Fin (4 * nj + 1) → ℝ
  coeff_nonneg : ∀ p q, ¬ (p = q ∧ p.val < 4 * nj) → zeroK q = false → 0 ≤ coeff p q
  identity : ∀ (lam : ℝ) (r : Fin nj → GeoJointForce) (u : Fin nb → GeoBlockVel)
      (sPlus sMinus : Fin nj → ℝ),
      GeoStaticallyAdmissible A lam r →
      GeoKinematicallyAdmissible A u sPlus sMinus →
      (∀ q, zeroK q = true → geoKinGen A u sPlus sMinus q = 0) →
      lam - bound = ∑ p : Fin (4 * nj + 1), ∑ q : Fin (4 * nj + 1),
        coeff p q * (geoStaticGen A r p * geoKinGen A u sPlus sMinus q)

/-- Instantiation of the shared `FrictionalDuality.BilinearRLTSystem` core for a cohesive-frictional
dilatant geotechnical assembly `A`. -/
def geoAssemblyRLTSystem {nb nj : Nat} (A : GeoAssembly nb nj) :
    FrictionalDuality.BilinearRLTSystem nj where
  State := GeoCollapseState A
  lam := fun cs => cs.lam
  staticGen := fun cs p => geoStaticGen A cs.r p
  kinGen := fun cs q => geoKinGen A cs.u cs.sPlus cs.sMinus q
  staticGen_nonneg := fun cs p => geoStaticGen_nonneg cs.stat p
  kinGen_nonneg := fun cs q => geoKinGen_nonneg cs.kin q
  diag_comp_zero := fun cs i hi => geo_diag_comp_zero cs i hi
  one_sided_slip := fun cs => by
    rcases geo_collapse_one_sided_slip cs with ⟨cs', hlam, _, _, hone⟩
    refine ⟨cs', hlam, fun j => ?_⟩
    rcases hone j with hsp | hsm
    · left
      unfold geoKinGen
      have hlt : 4 * j.val < 4 * nj := by omega
      have hdiv : (4 * j.val) / 4 = j.val := by omega
      have hmod : (4 * j.val) % 4 = 0 := by omega
      simp [hlt, hdiv, hmod, hsp]
    · right
      unfold geoKinGen
      have hlt : 4 * j.val + 1 < 4 * nj := by omega
      have hdiv : (4 * j.val + 1) / 4 = j.val := by omega
      have hmod : (4 * j.val + 1) % 4 = 1 := by omega
      simp [hlt, hdiv, hmod, hsm]

/-- Embed a `GeoPositivstellensatzCert A` into the shared `BilinearRLTCert`. -/
def GeoPositivstellensatzCert.toBilinear {nb nj : Nat} {A : GeoAssembly nb nj}
    (cert : GeoPositivstellensatzCert A) :
    FrictionalDuality.BilinearRLTCert (geoAssemblyRLTSystem A) where
  bound := cert.bound
  zeroK := cert.zeroK
  coeff := cert.coeff
  coeff_nonneg := cert.coeff_nonneg
  identity := fun cs hbranch => cert.identity cs.lam cs.r cs.u cs.sPlus cs.sMinus cs.stat cs.kin hbranch

/-- **Soundness of Degree-2 Cohesive-Dilatant Positivstellensatz Duality**
(delegating directly to `FrictionalDuality.bilinear_rlt_cert_sound`). -/
theorem geo_dual_positivstellensatz_sound {nb nj : Nat} {A : GeoAssembly nb nj}
    (cert : GeoPositivstellensatzCert A) (cs : GeoCollapseState A)
    (hbranch : ∀ q, cert.zeroK q = true → geoKinGen A cs.u cs.sPlus cs.sMinus q = 0) :
    cert.bound ≤ cs.lam :=
  FrictionalDuality.bilinear_rlt_cert_sound cert.toBilinear cs hbranch

/-- Big-M-free exact sign-disjunction tree on `s_j⁺ = 0 ∨ s_j⁻ = 0`. -/
inductive GeoSignSplitTree {nb nj : Nat} (A : GeoAssembly nb nj) where
  | leaf (cert : GeoPositivstellensatzCert A)
  | splitSlip (j : Fin nj) (left right : GeoSignSplitTree A)

def GeoSignSplitTree.bound {nb nj : Nat} {A : GeoAssembly nb nj} : GeoSignSplitTree A → ℝ
  | .leaf cert => cert.bound
  | .splitSlip _ l r => min l.bound r.bound

def GeoSignSplitTree.validPath {nb nj : Nat} {A : GeoAssembly nb nj}
    (activeZeros : Fin (4 * nj + 1) → Bool) : GeoSignSplitTree A → Prop
  | .leaf cert => ∀ q, cert.zeroK q = true → activeZeros q = true
  | .splitSlip j l r =>
      let idxPlus : Fin (4 * nj + 1) := ⟨4 * j.val, by omega⟩
      let idxMinus : Fin (4 * nj + 1) := ⟨4 * j.val + 1, by omega⟩
      l.validPath (fun q => activeZeros q || decide (q = idxPlus)) ∧
      r.validPath (fun q => activeZeros q || decide (q = idxMinus))

/-- Embed a `GeoSignSplitTree A` into the shared `BilinearSignSplitTree`. -/
def GeoSignSplitTree.toBilinear {nb nj : Nat} {A : GeoAssembly nb nj} :
    GeoSignSplitTree A → FrictionalDuality.BilinearSignSplitTree (geoAssemblyRLTSystem A)
  | .leaf cert => .leaf cert.toBilinear
  | .splitSlip j l r => .splitSlip j l.toBilinear r.toBilinear

private lemma GeoSignSplitTree.toBilinear_bound {nb nj : Nat} {A : GeoAssembly nb nj}
    (t : GeoSignSplitTree A) : t.toBilinear.bound = t.bound := by
  induction t with
  | leaf _ => rfl
  | splitSlip _ _ _ ihl ihr =>
    simp [GeoSignSplitTree.toBilinear, GeoSignSplitTree.bound,
      FrictionalDuality.BilinearSignSplitTree.bound, ihl, ihr]

private lemma GeoSignSplitTree.toBilinear_validPath {nb nj : Nat} {A : GeoAssembly nb nj}
    (t : GeoSignSplitTree A) (activeZeros : Fin (4 * nj + 1) → Bool)
    (hvalid : t.validPath activeZeros) : t.toBilinear.validPath activeZeros := by
  induction t generalizing activeZeros with
  | leaf _ => exact hvalid
  | splitSlip _ _ _ ihl ihr => exact ⟨ihl _ hvalid.1, ihr _ hvalid.2⟩

/-- **Soundness of Big-M-Free Cohesive-Dilatant Sign-Disjunction Trees**
(delegating directly to `FrictionalDuality.bilinear_sign_split_tree_sound`). -/
theorem geo_sign_split_tree_sound {nb nj : Nat} {A : GeoAssembly nb nj}
    (t : GeoSignSplitTree A) (hvalid : t.validPath (fun _ => false)) (cs : GeoCollapseState A) :
    t.bound ≤ cs.lam := by
  rw [← t.toBilinear_bound]
  exact FrictionalDuality.bilinear_sign_split_tree_sound t.toBilinear
    (t.toBilinear_validPath _ hvalid) cs

/-- **Cohesive-Dilatant Radenković-Casapulla Safe Lower-Bound Theorem:**
If every statically admissible state satisfies `nMin j ≤ (r j).normal` (`0 ≤ nMin j`), and
`(lamHat, rHat)` is a statically equilibrated comparison stress field with `rHat± ≥ 0` and
`|rHat_shear| ≤ c_j L_j + (μ_j - η_j) * nMin j + η_j * (rHat j).normal`
(in particular, `|rHat_shear| ≤ c_j L_j + η_j * (rHat j).normal` is ALWAYS safe even with `nMin = 0`,
which is the **cohesive-dilatant Radenković lower bound** reducing to `φ_eff = ψ`!),
then `lamHat ≤ cs.lam` on every non-associative collapse state `cs`! -/
theorem geo_casapulla_cohesive_lower_bound {nb nj : Nat} {A : GeoAssembly nb nj}
    (nMin : Fin nj → ℝ)
    (hnMin : ∀ lam r, GeoStaticallyAdmissible A lam r → ∀ j, nMin j ≤ (r j).normal)
    (lamHat : ℝ) (rHat : Fin nj → GeoJointForce)
    (heqX : ∀ k, geoEqResX A lamHat rHat k = 0)
    (heqY : ∀ k, geoEqResY A lamHat rHat k = 0)
    (heqM : ∀ k, geoEqResM A lamHat rHat k = 0)
    (hrp : ∀ j, 0 ≤ (rHat j).rPlus)
    (hrm : ∀ j, 0 ≤ (rHat j).rMinus)
    (hcoh : ∀ j, |(rHat j).shear| ≤
      (A.joints j).cohesiveCap + ((A.joints j).mu - (A.joints j).eta) * nMin j +
      (A.joints j).eta * (rHat j).normal)
    (cs : GeoCollapseState A) :
    lamHat ≤ cs.lam := by
  have hvpHat := geo_virtual_power_identity A lamHat rHat cs.u
  have hzHat : (∑ k : Fin nb, (geoEqResX A lamHat rHat k * (cs.u k).vx +
      geoEqResY A lamHat rHat k * (cs.u k).vy + geoEqResM A lamHat rHat k * (cs.u k).omega)) = 0 := by
    apply Finset.sum_eq_zero; intro k _; rw [heqX k, heqY k, heqM k]; ring
  rw [hzHat, cs.kin.live_norm, mul_one] at hvpHat
  have hdiss := geo_collapse_dissipation_identity cs
  have hle : 0 ≤ ∑ j : Fin nj,
      ((rHat j).rPlus * geoGapPlus A.blocks cs.u (A.joints j) +
       (rHat j).rMinus * geoGapMinus A.blocks cs.u (A.joints j) +
       (rHat j).shear * geoSlipVel A.blocks cs.u (A.joints j) +
       ((A.joints j).cohesiveCap + ((A.joints j).mu - (A.joints j).eta) * (cs.r j).normal) *
         (cs.sPlus j + cs.sMinus j)) := by
    apply Finset.sum_nonneg
    intro j _
    have hd1 := mul_nonneg (hrp j) (cs.kin.dilGapPlus_nonneg j)
    have hd2 := mul_nonneg (hrm j) (cs.kin.dilGapMinus_nonneg j)
    unfold geoDilGapPlus at hd1
    unfold geoDilGapMinus at hd2
    have hN : nMin j ≤ (cs.r j).normal := hnMin cs.lam cs.r cs.stat j
    have hme : 0 ≤ (A.joints j).mu - (A.joints j).eta := sub_nonneg.mpr (A.joints j).eta_le_mu
    have hV : |(rHat j).shear| ≤
        (A.joints j).cohesiveCap + ((A.joints j).mu - (A.joints j).eta) * (cs.r j).normal +
        (A.joints j).eta * (rHat j).normal := by
      have hm := mul_le_mul_of_nonneg_left hN hme
      linarith [hcoh j]
    have hVb := abs_le.mp hV
    have hsp := cs.kin.sPlus_nonneg j
    have hsm := cs.kin.sMinus_nonneg j
    rw [cs.kin.slip_decomp j]
    unfold GeoJointForce.normal at hVb ⊢
    nlinarith
  rw [Finset.sum_add_distrib] at hle
  linarith

/-- **Dilatant Radenković Lower-Bound Corollary (Replacing `φ` by `ψ` is ALWAYS a Safe Lower Bound):**
Any statically equilibrated stress field satisfying the reduced Mohr-Coulomb cone with friction
angle lowered all the way to the dilation angle `ψ` (`|V_j| ≤ c_j L_j + η_j N_j`, i.e., `φ_eff = ψ`)
is a mathematically guaranteed global lower bound on EVERY non-associative collapse load `cs.lam`!
(Notice the sharp contrast with Davis's `φ* > ψ`, which we prove in `DavisAndDiscontinuity.lean`
can be UNSAFE!) -/
theorem geo_radenkovic_dilation_lower_bound {nb nj : Nat} {A : GeoAssembly nb nj}
    (lamHat : ℝ) (rHat : Fin nj → GeoJointForce)
    (heqX : ∀ k, geoEqResX A lamHat rHat k = 0)
    (heqY : ∀ k, geoEqResY A lamHat rHat k = 0)
    (heqM : ∀ k, geoEqResM A lamHat rHat k = 0)
    (hrp : ∀ j, 0 ≤ (rHat j).rPlus)
    (hrm : ∀ j, 0 ≤ (rHat j).rMinus)
    (hpsi : ∀ j, |(rHat j).shear| ≤ (A.joints j).cohesiveCap + (A.joints j).eta * (rHat j).normal)
    (cs : GeoCollapseState A) :
    lamHat ≤ cs.lam :=
  geo_casapulla_cohesive_lower_bound (fun _ => 0)
    (fun _ r hs j => add_nonneg (hs.rPlus_nonneg j) (hs.rMinus_nonneg j))
    lamHat rHat heqX heqY heqM hrp hrm
    (fun j => by simpa using hpsi j) cs

end GeomechanicsLimit
