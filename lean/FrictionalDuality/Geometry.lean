import Mathlib.Basic.Real.Basic
import Mathlib.Data.Fin.Basic
import Mathlib.Algebra.BigOperators.Group.Finset.Basic
import Mathlib.Algebra.BigOperators.Ring.Finset
import Mathlib.Algebra.BigOperators.Fin
import Mathlib.Tactic.Ring
import Mathlib.Tactic.Linarith
import Mathlib.Tactic.LinearCombination

/-!
# Planar Rigid-Block Geometry, Static Equilibrium, Contact Kinematics, and Virtual Power

All static equilibrium equations, endpoint opening gaps, tangential slips, and Coulomb friction
slacks are constructed directly from raw planar block/joint geometry without trusting any external
matrix assembler.
-/

namespace FrictionalDuality

open scoped BigOperators

/-- A planar rigid block with centroid `(cx, cy)`, dead load `(f0x, f0y, m0)`,
and proportional live load `(f1x, f1y, m1)` applied at its centroid. -/
structure Block where
  cx : ℝ
  cy : ℝ
  f0x : ℝ
  f0y : ℝ
  m0 : ℝ
  f1x : ℝ
  f1y : ℝ
  m1 : ℝ

/-- A straight planar dry-frictional contact joint connecting `blkA` (`none` = rigid ground)
to `blkB`, centered at `(jx, jy)`, with normal `(nx, ny)` pointing from `blkA` into `blkB`,
half-length `halfLen > 0`, and friction coefficient `mu > 0`.
Tangent vector is `(tx, ty) = (-ny, nx)` (90° CCW from normal). -/
structure Joint (nb : Nat) where
  blkA : Option (Fin nb)
  blkB : Fin nb
  jx : ℝ
  jy : ℝ
  nx : ℝ
  ny : ℝ
  halfLen : ℝ
  mu : ℝ
  halfLen_pos : 0 < halfLen
  mu_pos : 0 < mu

/-- A planar rigid-block assembly. -/
structure Assembly (nb nj : Nat) where
  blocks : Fin nb → Block
  joints : Fin nj → Joint nb

/-- Tangent vector `(tx, ty) = (-ny, nx)` of a joint. -/
def Joint.tx {nb : Nat} (jt : Joint nb) : ℝ := -jt.ny
def Joint.ty {nb : Nat} (jt : Joint nb) : ℝ := jt.nx

/-- Positive and negative endpoints `p± = p_j ± halfLen * t` of a joint. -/
def Joint.pxPlus {nb : Nat} (jt : Joint nb) : ℝ := jt.jx + jt.halfLen * jt.tx
def Joint.pyPlus {nb : Nat} (jt : Joint nb) : ℝ := jt.jy + jt.halfLen * jt.ty
def Joint.pxMinus {nb : Nat} (jt : Joint nb) : ℝ := jt.jx - jt.halfLen * jt.tx
def Joint.pyMinus {nb : Nat} (jt : Joint nb) : ℝ := jt.jy - jt.halfLen * jt.ty

/-- Generalized velocity of a block: `(vx, vy, omega)` at its centroid, with `omega` CCW. -/
structure BlockVel where
  vx : ℝ
  vy : ℝ
  omega : ℝ

/-- Rigid-body velocity `(vx_p, vy_p)` at planar point `(px, py)` on block `b`. -/
def pointVelX (b : Block) (u : BlockVel) (_px py : ℝ) : ℝ :=
  u.vx - u.omega * (py - b.cy)

def pointVelY (b : Block) (u : BlockVel) (px _py : ℝ) : ℝ :=
  u.vy + u.omega * (px - b.cx)

/-- Velocity of side A (zero if ground) at `(px, py)`. -/
def sideAVelX {nb : Nat} (blocks : Fin nb → Block) (u : Fin nb → BlockVel)
    (a : Option (Fin nb)) (px py : ℝ) : ℝ :=
  match a with
  | none => 0
  | some k => pointVelX (blocks k) (u k) px py

def sideAVelY {nb : Nat} (blocks : Fin nb → Block) (u : Fin nb → BlockVel)
    (a : Option (Fin nb)) (px py : ℝ) : ℝ :=
  match a with
  | none => 0
  | some k => pointVelY (blocks k) (u k) px py

/-- Relative velocity `(dvx, dvy)` of `blkB` minus `blkA` at `(px, py)`. -/
def relVelX {nb : Nat} (blocks : Fin nb → Block) (u : Fin nb → BlockVel)
    (jt : Joint nb) (px py : ℝ) : ℝ :=
  pointVelX (blocks jt.blkB) (u jt.blkB) px py - sideAVelX blocks u jt.blkA px py

def relVelY {nb : Nat} (blocks : Fin nb → Block) (u : Fin nb → BlockVel)
    (jt : Joint nb) (px py : ℝ) : ℝ :=
  pointVelY (blocks jt.blkB) (u jt.blkB) px py - sideAVelY blocks u jt.blkA px py

/-- Endpoint normal opening gaps `w+`, `w-` and center tangential slip `vt`, center normal jump `vn`. -/
def gapPlus {nb : Nat} (blocks : Fin nb → Block) (u : Fin nb → BlockVel) (jt : Joint nb) : ℝ :=
  relVelX blocks u jt jt.pxPlus jt.pyPlus * jt.nx +
  relVelY blocks u jt jt.pxPlus jt.pyPlus * jt.ny

def gapMinus {nb : Nat} (blocks : Fin nb → Block) (u : Fin nb → BlockVel) (jt : Joint nb) : ℝ :=
  relVelX blocks u jt jt.pxMinus jt.pyMinus * jt.nx +
  relVelY blocks u jt jt.pxMinus jt.pyMinus * jt.ny

def centerNormalVel {nb : Nat} (blocks : Fin nb → Block) (u : Fin nb → BlockVel) (jt : Joint nb) : ℝ :=
  relVelX blocks u jt jt.jx jt.jy * jt.nx +
  relVelY blocks u jt jt.jx jt.jy * jt.ny

def relOmega {nb : Nat} (u : Fin nb → BlockVel) (jt : Joint nb) : ℝ :=
  (u jt.blkB).omega - match jt.blkA with | none => 0 | some k => (u k).omega

def slipVel {nb : Nat} (blocks : Fin nb → Block) (u : Fin nb → BlockVel) (jt : Joint nb) : ℝ :=
  relVelX blocks u jt jt.jx jt.jy * jt.tx +
  relVelY blocks u jt jt.jx jt.jy * jt.ty

/-- Exact kinematic endpoint formula: for a unit normal (`nx^2 + ny^2 = 1`),
`w+ = vn - h * domega` and `w- = vn + h * domega`. -/
theorem gapPlus_eq_vn_sub {nb : Nat} (blocks : Fin nb → Block) (u : Fin nb → BlockVel)
    (jt : Joint nb) (hunit : jt.nx ^ 2 + jt.ny ^ 2 = 1) :
    gapPlus blocks u jt = centerNormalVel blocks u jt - jt.halfLen * relOmega u jt := by
  unfold gapPlus centerNormalVel relOmega relVelX relVelY sideAVelX sideAVelY
  unfold pointVelX pointVelY Joint.pxPlus Joint.pyPlus Joint.tx Joint.ty
  cases hA : jt.blkA with
  | none =>
    dsimp only
    linear_combination -jt.halfLen * (u jt.blkB).omega * hunit
  | some k =>
    dsimp only
    linear_combination -jt.halfLen * ((u jt.blkB).omega - (u k).omega) * hunit

theorem gapMinus_eq_vn_add {nb : Nat} (blocks : Fin nb → Block) (u : Fin nb → BlockVel)
    (jt : Joint nb) (hunit : jt.nx ^ 2 + jt.ny ^ 2 = 1) :
    gapMinus blocks u jt = centerNormalVel blocks u jt + jt.halfLen * relOmega u jt := by
  unfold gapMinus centerNormalVel relOmega relVelX relVelY sideAVelX sideAVelY
  unfold pointVelX pointVelY Joint.pxMinus Joint.pyMinus Joint.tx Joint.ty
  cases hA : jt.blkA with
  | none =>
    dsimp only
    linear_combination jt.halfLen * (u jt.blkB).omega * hunit
  | some k =>
    dsimp only
    linear_combination jt.halfLen * ((u jt.blkB).omega - (u k).omega) * hunit

/-- Pure separation spanning lemma: for a unit normal, nonnegativity of the two endpoint gaps
`w+ ≥ 0` and `w- ≥ 0` is equivalent to `vn ≥ halfLen * |domega|`, automatically spanning pure
normal separation (`vn > halfLen * |domega|`) without an extra separation generator. -/
theorem gaps_nonneg_iff_separation {nb : Nat} (blocks : Fin nb → Block) (u : Fin nb → BlockVel)
    (jt : Joint nb) (hunit : jt.nx ^ 2 + jt.ny ^ 2 = 1) :
    (0 ≤ gapPlus blocks u jt ∧ 0 ≤ gapMinus blocks u jt) ↔
    jt.halfLen * |relOmega u jt| ≤ centerNormalVel blocks u jt := by
  rw [gapPlus_eq_vn_sub blocks u jt hunit, gapMinus_eq_vn_add blocks u jt hunit]
  have hh : 0 < jt.halfLen := jt.halfLen_pos
  constructor
  · rintro ⟨hp, hm⟩
    by_cases h : 0 ≤ relOmega u jt
    · rw [abs_of_nonneg h]; linarith
    · rw [abs_of_neg (lt_of_not_ge h)]; linarith
  · intro h
    by_cases h0 : 0 ≤ relOmega u jt
    · rw [abs_of_nonneg h0] at h
      constructor <;> nlinarith
    · rw [abs_of_neg (lt_of_not_ge h0)] at h
      constructor <;> nlinarith

/-- Joint contact forces exerted by `blkA` on `blkB`:
endpoint compressive normal reactions `rPlus, rMinus` at `p+, p-`, and tangential shear `shear` along `t`. -/
structure JointForce where
  rPlus : ℝ
  rMinus : ℝ
  shear : ℝ

/-- Total normal force `N = rPlus + rMinus`. -/
def JointForce.normal (rf : JointForce) : ℝ := rf.rPlus + rf.rMinus

/-- Coulomb friction slacks `yPlus = mu * N + V` and `yMinus = mu * N - V`. -/
def yPlus {nb : Nat} (jt : Joint nb) (rf : JointForce) : ℝ :=
  jt.mu * rf.normal + rf.shear

def yMinus {nb : Nat} (jt : Joint nb) (rf : JointForce) : ℝ :=
  jt.mu * rf.normal - rf.shear

/-- 2D cross product `(px - cx) * fy - (py - cy) * fx`: moment about `(cx, cy)` of force `(fx, fy)` at `(px, py)`. -/
def momentAbout (cx cy px py fx fy : ℝ) : ℝ :=
  (px - cx) * fy - (py - cy) * fx

/-- Force `(fx, fy)` and moment `mz` exerted by joint `jt` carrying `rf` onto block `k`. -/
def jointFxOn {nb : Nat} (jt : Joint nb) (rf : JointForce) (k : Fin nb) : ℝ :=
  (if jt.blkB = k then 1 else 0) * (rf.normal * jt.nx + rf.shear * jt.tx) -
  (if jt.blkA = some k then 1 else 0) * (rf.normal * jt.nx + rf.shear * jt.tx)

def jointFyOn {nb : Nat} (jt : Joint nb) (rf : JointForce) (k : Fin nb) : ℝ :=
  (if jt.blkB = k then 1 else 0) * (rf.normal * jt.ny + rf.shear * jt.ty) -
  (if jt.blkA = some k then 1 else 0) * (rf.normal * jt.ny + rf.shear * jt.ty)

def jointMzOn {nb : Nat} (b : Block) (jt : Joint nb) (rf : JointForce) (k : Fin nb) : ℝ :=
  let mTot :=
    momentAbout b.cx b.cy jt.pxPlus jt.pyPlus (rf.rPlus * jt.nx) (rf.rPlus * jt.ny) +
    momentAbout b.cx b.cy jt.pxMinus jt.pyMinus (rf.rMinus * jt.nx) (rf.rMinus * jt.ny) +
    momentAbout b.cx b.cy jt.jx jt.jy (rf.shear * jt.tx) (rf.shear * jt.ty)
  (if jt.blkB = k then 1 else 0) * mTot -
  (if jt.blkA = some k then 1 else 0) * mTot

/-- Equilibrium residuals `(Ex, Ey, Em)` on block `k` under dead load + `lam` * live load + joint forces. -/
def eqResX {nb nj : Nat} (A : Assembly nb nj) (lam : ℝ) (r : Fin nj → JointForce) (k : Fin nb) : ℝ :=
  (A.blocks k).f0x + lam * (A.blocks k).f1x + ∑ j : Fin nj, jointFxOn (A.joints j) (r j) k

def eqResY {nb nj : Nat} (A : Assembly nb nj) (lam : ℝ) (r : Fin nj → JointForce) (k : Fin nb) : ℝ :=
  (A.blocks k).f0y + lam * (A.blocks k).f1y + ∑ j : Fin nj, jointFyOn (A.joints j) (r j) k

def eqResM {nb nj : Nat} (A : Assembly nb nj) (lam : ℝ) (r : Fin nj → JointForce) (k : Fin nb) : ℝ :=
  (A.blocks k).m0 + lam * (A.blocks k).m1 + ∑ j : Fin nj, jointMzOn (A.blocks k) (A.joints j) (r j) k

/-- Dead-load and live-load external power. -/
def deadPower {nb nj : Nat} (A : Assembly nb nj) (u : Fin nb → BlockVel) : ℝ :=
  ∑ k : Fin nb, ((A.blocks k).f0x * (u k).vx + (A.blocks k).f0y * (u k).vy + (A.blocks k).m0 * (u k).omega)

def livePower {nb nj : Nat} (A : Assembly nb nj) (u : Fin nb → BlockVel) : ℝ :=
  ∑ k : Fin nb, ((A.blocks k).f1x * (u k).vx + (A.blocks k).f1y * (u k).vy + (A.blocks k).m1 * (u k).omega)

/-- Point-force virtual-work lemma: `(Fx * vx + Fy * vy + ((p - c) × F) * omega) = F · v(p)`. -/
private lemma point_force_virtual_work (b : Block) (u : BlockVel) (px py fx fy : ℝ) :
    fx * u.vx + fy * u.vy + momentAbout b.cx b.cy px py fx fy * u.omega =
    fx * pointVelX b u px py + fy * pointVelY b u px py := by
  unfold momentAbout pointVelX pointVelY
  ring

/-- Single-joint virtual-work identity summed over all blocks `k`. -/
private lemma single_joint_virtual_work {nb : Nat} (blocks : Fin nb → Block)
    (u : Fin nb → BlockVel) (jt : Joint nb) (rf : JointForce) :
    (∑ k : Fin nb,
      (jointFxOn jt rf k * (u k).vx +
       jointFyOn jt rf k * (u k).vy +
       jointMzOn (blocks k) jt rf k * (u k).omega)) =
    rf.rPlus * gapPlus blocks u jt +
    rf.rMinus * gapMinus blocks u jt +
    rf.shear * slipVel blocks u jt := by
  -- Split each block term into `blkB` contribution minus `blkA` contribution
  have hsplit : ∀ k : Fin nb,
      jointFxOn jt rf k * (u k).vx + jointFyOn jt rf k * (u k).vy +
        jointMzOn (blocks k) jt rf k * (u k).omega =
      (if jt.blkB = k then
        rf.rPlus * (pointVelX (blocks k) (u k) jt.pxPlus jt.pyPlus * jt.nx +
                    pointVelY (blocks k) (u k) jt.pxPlus jt.pyPlus * jt.ny) +
        rf.rMinus * (pointVelX (blocks k) (u k) jt.pxMinus jt.pyMinus * jt.nx +
                     pointVelY (blocks k) (u k) jt.pxMinus jt.pyMinus * jt.ny) +
        rf.shear * (pointVelX (blocks k) (u k) jt.jx jt.jy * jt.tx +
                    pointVelY (blocks k) (u k) jt.jx jt.jy * jt.ty)
       else 0) -
      (if jt.blkA = some k then
        rf.rPlus * (pointVelX (blocks k) (u k) jt.pxPlus jt.pyPlus * jt.nx +
                    pointVelY (blocks k) (u k) jt.pxPlus jt.pyPlus * jt.ny) +
        rf.rMinus * (pointVelX (blocks k) (u k) jt.pxMinus jt.pyMinus * jt.nx +
                     pointVelY (blocks k) (u k) jt.pxMinus jt.pyMinus * jt.ny) +
        rf.shear * (pointVelX (blocks k) (u k) jt.jx jt.jy * jt.tx +
                    pointVelY (blocks k) (u k) jt.jx jt.jy * jt.ty)
       else 0) := by
    intro k
    unfold jointFxOn jointFyOn jointMzOn JointForce.normal momentAbout pointVelX pointVelY
    by_cases hb : jt.blkB = k <;> by_cases ha : jt.blkA = some k <;> simp [hb, ha] <;> ring
  simp_rw [hsplit, Finset.sum_sub_distrib]
  have hB :
      (∑ k : Fin nb,
        if jt.blkB = k then
          rf.rPlus * (pointVelX (blocks k) (u k) jt.pxPlus jt.pyPlus * jt.nx +
                      pointVelY (blocks k) (u k) jt.pxPlus jt.pyPlus * jt.ny) +
          rf.rMinus * (pointVelX (blocks k) (u k) jt.pxMinus jt.pyMinus * jt.nx +
                       pointVelY (blocks k) (u k) jt.pxMinus jt.pyMinus * jt.ny) +
          rf.shear * (pointVelX (blocks k) (u k) jt.jx jt.jy * jt.tx +
                      pointVelY (blocks k) (u k) jt.jx jt.jy * jt.ty)
        else 0) =
      rf.rPlus * (pointVelX (blocks jt.blkB) (u jt.blkB) jt.pxPlus jt.pyPlus * jt.nx +
                  pointVelY (blocks jt.blkB) (u jt.blkB) jt.pxPlus jt.pyPlus * jt.ny) +
      rf.rMinus * (pointVelX (blocks jt.blkB) (u jt.blkB) jt.pxMinus jt.pyMinus * jt.nx +
                   pointVelY (blocks jt.blkB) (u jt.blkB) jt.pxMinus jt.pyMinus * jt.ny) +
      rf.shear * (pointVelX (blocks jt.blkB) (u jt.blkB) jt.jx jt.jy * jt.tx +
                  pointVelY (blocks jt.blkB) (u jt.blkB) jt.jx jt.jy * jt.ty) := by
    rw [Finset.sum_ite_eq Finset.univ jt.blkB]
    simp
  have hA :
      (∑ k : Fin nb,
        if jt.blkA = some k then
          rf.rPlus * (pointVelX (blocks k) (u k) jt.pxPlus jt.pyPlus * jt.nx +
                      pointVelY (blocks k) (u k) jt.pxPlus jt.pyPlus * jt.ny) +
          rf.rMinus * (pointVelX (blocks k) (u k) jt.pxMinus jt.pyMinus * jt.nx +
                       pointVelY (blocks k) (u k) jt.pxMinus jt.pyMinus * jt.ny) +
          rf.shear * (pointVelX (blocks k) (u k) jt.jx jt.jy * jt.tx +
                      pointVelY (blocks k) (u k) jt.jx jt.jy * jt.ty)
        else 0) =
      rf.rPlus * (sideAVelX blocks u jt.blkA jt.pxPlus jt.pyPlus * jt.nx +
                  sideAVelY blocks u jt.blkA jt.pxPlus jt.pyPlus * jt.ny) +
      rf.rMinus * (sideAVelX blocks u jt.blkA jt.pxMinus jt.pyMinus * jt.nx +
                   sideAVelY blocks u jt.blkA jt.pxMinus jt.pyMinus * jt.ny) +
      rf.shear * (sideAVelX blocks u jt.blkA jt.jx jt.jy * jt.tx +
                  sideAVelY blocks u jt.blkA jt.jx jt.jy * jt.ty) := by
    cases hopt : jt.blkA with
    | none =>
      simp [sideAVelX, sideAVelY]
    | some k0 =>
      simp only [Option.some.injEq, sideAVelX, sideAVelY]
      rw [Finset.sum_ite_eq Finset.univ k0]
      simp
  rw [hB, hA]
  unfold gapPlus gapMinus slipVel relVelX relVelY
  ring

/-- **Exact Virtual-Power Identity directly from raw block/joint geometry** (for arbitrary trial
velocities `u` and forces `r`, BEFORE imposing complementarity or equilibrium). -/
theorem virtual_power_identity {nb nj : Nat} (A : Assembly nb nj) (lam : ℝ)
    (r : Fin nj → JointForce) (u : Fin nb → BlockVel) :
    (∑ k : Fin nb, (eqResX A lam r k * (u k).vx + eqResY A lam r k * (u k).vy +
                    eqResM A lam r k * (u k).omega)) =
    deadPower A u + lam * livePower A u +
    ∑ j : Fin nj,
      ((r j).rPlus * gapPlus A.blocks u (A.joints j) +
       (r j).rMinus * gapMinus A.blocks u (A.joints j) +
       (r j).shear * slipVel A.blocks u (A.joints j)) := by
  unfold eqResX eqResY eqResM deadPower livePower
  have h1 : ∀ k : Fin nb,
      ((A.blocks k).f0x + lam * (A.blocks k).f1x + ∑ j : Fin nj, jointFxOn (A.joints j) (r j) k) * (u k).vx +
      ((A.blocks k).f0y + lam * (A.blocks k).f1y + ∑ j : Fin nj, jointFyOn (A.joints j) (r j) k) * (u k).vy +
      ((A.blocks k).m0 + lam * (A.blocks k).m1 + ∑ j : Fin nj, jointMzOn (A.blocks k) (A.joints j) (r j) k) * (u k).omega =
      ((A.blocks k).f0x * (u k).vx + (A.blocks k).f0y * (u k).vy + (A.blocks k).m0 * (u k).omega) +
      lam * ((A.blocks k).f1x * (u k).vx + (A.blocks k).f1y * (u k).vy + (A.blocks k).m1 * (u k).omega) +
      ∑ j : Fin nj, (jointFxOn (A.joints j) (r j) k * (u k).vx +
                     jointFyOn (A.joints j) (r j) k * (u k).vy +
                     jointMzOn (A.blocks k) (A.joints j) (r j) k * (u k).omega) := by
    intro k
    simp only [add_mul, Finset.sum_mul, Finset.sum_add_distrib]
    ring
  simp_rw [h1]
  rw [Finset.sum_add_distrib, Finset.sum_add_distrib, ← Finset.mul_sum]
  congr 1
  rw [Finset.sum_comm]
  apply Finset.sum_congr rfl
  intro j _
  exact single_joint_virtual_work A.blocks u (A.joints j) (r j)

/-- Static admissibility: equilibrium + unilateral compressive reactions + Coulomb friction cone. -/
structure StaticallyAdmissible {nb nj : Nat} (A : Assembly nb nj) (lam : ℝ)
    (r : Fin nj → JointForce) : Prop where
  eqX : ∀ k, eqResX A lam r k = 0
  eqY : ∀ k, eqResY A lam r k = 0
  eqM : ∀ k, eqResM A lam r k = 0
  rPlus_nonneg : ∀ j, 0 ≤ (r j).rPlus
  rMinus_nonneg : ∀ j, 0 ≤ (r j).rMinus
  yPlus_nonneg : ∀ j, 0 ≤ yPlus (A.joints j) (r j)
  yMinus_nonneg : ∀ j, 0 ≤ yMinus (A.joints j) (r j)

/-- Zero-dilation non-associative kinematic admissibility with split tangential slip `vt = s+ - s-`. -/
structure KinematicallyAdmissible {nb nj : Nat} (A : Assembly nb nj)
    (u : Fin nb → BlockVel) (sPlus sMinus : Fin nj → ℝ) : Prop where
  live_norm : livePower A u = 1
  gapPlus_nonneg : ∀ j, 0 ≤ gapPlus A.blocks u (A.joints j)
  gapMinus_nonneg : ∀ j, 0 ≤ gapMinus A.blocks u (A.joints j)
  sPlus_nonneg : ∀ j, 0 ≤ sPlus j
  sMinus_nonneg : ∀ j, 0 ≤ sMinus j
  slip_decomp : ∀ j, slipVel A.blocks u (A.joints j) = sPlus j - sMinus j

/-- Exact non-associative zero-dilation Coulomb collapse state `S_NA`. -/
structure CollapseState {nb nj : Nat} (A : Assembly nb nj) where
  lam : ℝ
  r : Fin nj → JointForce
  u : Fin nb → BlockVel
  sPlus : Fin nj → ℝ
  sMinus : Fin nj → ℝ
  stat : StaticallyAdmissible A lam r
  kin : KinematicallyAdmissible A u sPlus sMinus
  comp_rPlus : ∀ j, (r j).rPlus * gapPlus A.blocks u (A.joints j) = 0
  comp_rMinus : ∀ j, (r j).rMinus * gapMinus A.blocks u (A.joints j) = 0
  comp_sPlus : ∀ j, yPlus (A.joints j) (r j) * sPlus j = 0
  comp_sMinus : ∀ j, yMinus (A.joints j) (r j) * sMinus j = 0

/-- **Exact Frictional Dissipation Identity** on every non-associative collapse state:
`lam + deadPower = ∑_j mu_j * N_j * (s+_j + s-_j) = (1/2) * ∑_j (y-_j * s+_j + y+_j * s-_j) ≥ 0`. -/
theorem collapse_dissipation_identity {nb nj : Nat} {A : Assembly nb nj} (cs : CollapseState A) :
    cs.lam + deadPower A cs.u =
    ∑ j : Fin nj, (A.joints j).mu * (cs.r j).normal * (cs.sPlus j + cs.sMinus j) := by
  have hvp := virtual_power_identity A cs.lam cs.r cs.u
  have hzero : (∑ k : Fin nb, (eqResX A cs.lam cs.r k * (cs.u k).vx +
      eqResY A cs.lam cs.r k * (cs.u k).vy + eqResM A cs.lam cs.r k * (cs.u k).omega)) = 0 := by
    apply Finset.sum_eq_zero
    intro k _
    rw [cs.stat.eqX k, cs.stat.eqY k, cs.stat.eqM k]
    ring
  rw [hzero, cs.kin.live_norm, mul_one] at hvp
  have hterm : ∀ j : Fin nj,
      (cs.r j).rPlus * gapPlus A.blocks cs.u (A.joints j) +
      (cs.r j).rMinus * gapMinus A.blocks cs.u (A.joints j) +
      (cs.r j).shear * slipVel A.blocks cs.u (A.joints j) =
      -((A.joints j).mu * (cs.r j).normal * (cs.sPlus j + cs.sMinus j)) := by
    intro j
    rw [cs.comp_rPlus j, cs.comp_rMinus j, cs.kin.slip_decomp j]
    have hp := cs.comp_sPlus j
    have hm := cs.comp_sMinus j
    unfold yPlus at hp
    unfold yMinus at hm
    linarith
  simp_rw [hterm, Finset.sum_neg_distrib] at hvp
  linarith

/-- One-sided slip reduction: every physical collapse state admits an equivalent collapse state
with the SAME `(lam, r, u)` and mutually exclusive slip `s+_j = 0 ∨ s-_j = 0` at every joint! -/
theorem collapse_one_sided_slip {nb nj : Nat} {A : Assembly nb nj} (cs : CollapseState A) :
    ∃ cs' : CollapseState A,
      cs'.lam = cs.lam ∧ cs'.r = cs.r ∧ cs'.u = cs.u ∧
      (∀ j, cs'.sPlus j = 0 ∨ cs'.sMinus j = 0) := by
  let sp' : Fin nj → ℝ := fun j => max (slipVel A.blocks cs.u (A.joints j)) 0
  let sm' : Fin nj → ℝ := fun j => max (-(slipVel A.blocks cs.u (A.joints j))) 0
  refine ⟨{
    lam := cs.lam
    r := cs.r
    u := cs.u
    sPlus := sp'
    sMinus := sm'
    stat := cs.stat
    kin := {
      live_norm := cs.kin.live_norm
      gapPlus_nonneg := cs.kin.gapPlus_nonneg
      gapMinus_nonneg := cs.kin.gapMinus_nonneg
      sPlus_nonneg := fun j => le_max_right _ _
      sMinus_nonneg := fun j => le_max_right _ _
      slip_decomp := fun j => by
        dsimp [sp', sm']
        by_cases h : 0 ≤ slipVel A.blocks cs.u (A.joints j)
        · rw [max_eq_left h, max_eq_right (by linarith)]; ring
        · push Not at h
          rw [max_eq_right (le_of_lt h), max_eq_left (by linarith)]; ring
    }
    comp_rPlus := cs.comp_rPlus
    comp_rMinus := cs.comp_rMinus
    comp_sPlus := fun j => by
      dsimp [sp']
      by_cases h : 0 < slipVel A.blocks cs.u (A.joints j)
      · have hspos : 0 < cs.sPlus j := by
          have := cs.kin.slip_decomp j
          have := cs.kin.sMinus_nonneg j
          linarith
        have hy0 : yPlus (A.joints j) (cs.r j) = 0 :=
          (mul_eq_zero.mp (cs.comp_sPlus j)).resolve_right (ne_of_gt hspos)
        rw [hy0, zero_mul]
      · push Not at h
        rw [max_eq_right h, mul_zero]
    comp_sMinus := fun j => by
      dsimp [sm']
      by_cases h : slipVel A.blocks cs.u (A.joints j) < 0
      · have hsneg : 0 < cs.sMinus j := by
          have := cs.kin.slip_decomp j
          have := cs.kin.sPlus_nonneg j
          linarith
        have hy0 : yMinus (A.joints j) (cs.r j) = 0 :=
          (mul_eq_zero.mp (cs.comp_sMinus j)).resolve_right (ne_of_gt hsneg)
        rw [hy0, zero_mul]
      · push Not at h
        rw [max_eq_right (by linarith), mul_zero]
  }, rfl, rfl, rfl, fun j => by
    dsimp [sp', sm']
    by_cases h : 0 ≤ slipVel A.blocks cs.u (A.joints j)
    · right; exact max_eq_right (by linarith)
    · left; exact max_eq_right (le_of_not_ge h)⟩

end FrictionalDuality
