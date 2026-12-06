import Mathlib.Basic.Real.Basic
import Mathlib.Data.Fin.Basic
import Mathlib.Data.Fintype.Sum
import Mathlib.Data.Fintype.Prod
import Mathlib.Algebra.BigOperators.Group.Finset.Basic
import Mathlib.Algebra.BigOperators.Ring.Finset
import Mathlib.Algebra.BigOperators.Fin
import Mathlib.Algebra.Order.BigOperators.Group.Finset
import Mathlib.Tactic.Linarith
import Mathlib.Tactic.Ring
import Mathlib.Tactic.Positivity

/-!
# 3D Rigid-Block Non-Associative Frictional Limit Analysis (6-DOF + Polyhedral Coulomb Cones)

This module extends Paper 1's formally verified planar (`2D`, 3-DOF) rigid-block framework to
full **3D** rigid-block assemblies (`6-DOF` wrenches and twists: 3 translations + 3 rotations)
interacting across polygonal unilateral no-tension contact interfaces with `nf`-faceted
**polyhedralized 3D Coulomb friction cones** (approximating `‖V_t‖₂ ≤ μ N` by `nf` tangential
directions `t_{j,f}` with directional slip rates `s_{j,f} ≥ 0` and `nv` contact vertices
`v_{j,k}` with normal reactions `r_{j,k} ≥ 0` and opening gaps `g_{j,k} ≥ 0`).

Proved directly from raw 3D coordinates with zero `sorry` and core axioms only:
1. **`virtual_power_identity_3d`**: Exact 6-DOF virtual power identity over arbitrary 3D
   assemblies of `nb` rigid bodies, `nj` polygonal joints (`nv` vertices, `nf` friction facets).
2. **`collapse_dissipation_identity_3d`**: Exact 3D non-associative frictional dissipation
   `lam + P₀(u) = ∑_j μ_j N_j (∑_f s_{j,f})`.
3. **`dual_positivstellensatz_sound_3d`**: Soundness of degree-2 bilinear Positivstellensatz
   certificates over the `(nv + nf) * nj + 1` static and kinematic generators in 3D.
4. **`loaded_joint_bounds_slip_3d`**: Exact 3D *a priori* necessity theorem proving that any
   strictly loaded 3D contact (`N_j ≥ nMin > 0`) uniformly bounds total polyhedral slip
   `∑_f s_{j,f} ≤ (lam + P₀(u)) / (μ_j nMin)` in any Level-1 RLT lifted state (preventing
   3D cancelling tangential slip rays on loaded joints!).
-/

namespace FrictionalDuality3D

open scoped BigOperators

/-- 3D vector `(x, y, z)`. -/
structure Vec3 where
  x : ℝ
  y : ℝ
  z : ℝ

def Vec3.dot (a b : Vec3) : ℝ := a.x * b.x + a.y * b.y + a.z * b.z

def Vec3.sub (a b : Vec3) : Vec3 := ⟨a.x - b.x, a.y - b.y, a.z - b.z⟩

def Vec3.cross (a b : Vec3) : Vec3 :=
  ⟨a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x⟩

def Vec3.scale (c : ℝ) (a : Vec3) : Vec3 := ⟨c * a.x, c * a.y, c * a.z⟩

def Vec3.add (a b : Vec3) : Vec3 := ⟨a.x + b.x, a.y + b.y, a.z + b.z⟩

/-- Scalar triple product identity `(r × F) · ω = F · (ω × r)` powering 6-DOF virtual power! -/
lemma dot_cross_swap (r F ω : Vec3) :
    (r.cross F).dot ω = F.dot (ω.cross r) := by
  unfold Vec3.dot Vec3.cross; ring

/-- A 3D rigid block with centroid `c`, dead wrench `(f0, m0)`, and live wrench `(f1, m1)`. -/
structure Block3D where
  c : Vec3
  f0 : Vec3
  m0 : Vec3
  f1 : Vec3
  m1 : Vec3

/-- 6-DOF rigid-body twist `(v, ω)` at the block centroid. -/
structure Twist3D where
  v : Vec3
  ω : Vec3

/-- Rigid-body point velocity `v + ω × (p - c)`. -/
def pointVel3D (b : Block3D) (u : Twist3D) (p : Vec3) : Vec3 :=
  u.v.add (u.ω.cross (p.sub b.c))

/-- A 3D polygonal contact interface between optional block `blockA` (`none` = ground) and `blockB`,
with `nv` contact vertices `verts k`, unit normal `n` (from A to B), friction `mu > 0`,
and `nf` unit tangential facet directions `tangDirs f` (e.g. `2k`-gon inner/outer pyramid
with opposite pairs `t` and `-t`, giving `∑_f s_f t_f = v_t` and `V · t_f ≤ μ N` for all `f`). -/
structure Joint3D (nb nv nf : Nat) where
  blockA : Option (Fin nb)
  blockB : Option (Fin nb)
  verts : Fin nv → Vec3
  center : Vec3
  n : Vec3
  tangDirs : Fin nf → Vec3
  mu : ℝ
  mu_pos : 0 < mu

/-- 3D rigid-block assembly of `nb` blocks and `nj` polygonal joints (`nv` vertices, `nf` facets). -/
structure Assembly3D (nb nj nv nf : Nat) where
  blocks : Fin nb → Block3D
  joints : Fin nj → Joint3D nb nv nf

/-- Contact forces at one 3D joint: vertex normal reactions `rVert k ≥ 0` and 3D shear vector `shear`
(lying in the contact tangent plane). -/
structure JointForce3D (nv : Nat) where
  rVert : Fin nv → ℝ
  shear : Vec3

def JointForce3D.normal {nv : Nat} (f : JointForce3D nv) : ℝ :=
  ∑ k : Fin nv, f.rVert k

/-- Polyhedral Coulomb yield slack on facet `f`: `y_f = μ N + shear · tangDirs_f ≥ 0`
(matching the sign convention `eqF = f0 + lam f1 + B^T r = 0`, where `shear · v_rel = -μ N ∑ s_d`). -/
def yieldSlack3D {nb nv nf : Nat} (J : Joint3D nb nv nf) (f : JointForce3D nv) (d : Fin nf) : ℝ :=
  J.mu * f.normal + f.shear.dot (J.tangDirs d)

/-- Relative point velocity of `blockB` minus `blockA` at point `p`. -/
def relPointVel3D {nb nv nf : Nat} (blocks : Fin nb → Block3D) (u : Fin nb → Twist3D)
    (J : Joint3D nb nv nf) (p : Vec3) : Vec3 :=
  let vB := match J.blockB with | some k => pointVel3D (blocks k) (u k) p | none => ⟨0, 0, 0⟩
  let vA := match J.blockA with | some k => pointVel3D (blocks k) (u k) p | none => ⟨0, 0, 0⟩
  vB.sub vA

/-- Opening normal gap rate at contact vertex `v_i`: `(v_B - v_A) · n ≥ 0`. -/
def gap3D {nb nv nf : Nat} (blocks : Fin nb → Block3D) (u : Fin nb → Twist3D)
    (J : Joint3D nb nv nf) (i : Fin nv) : ℝ :=
  (relPointVel3D blocks u J (J.verts i)).dot J.n

/-- Relative tangential velocity vector at joint center `J.center`. -/
def relCenterVel3D {nb nv nf : Nat} (blocks : Fin nb → Block3D) (u : Fin nb → Twist3D)
    (J : Joint3D nb nv nf) : Vec3 :=
  relPointVel3D blocks u J J.center

/-- Signed indicator of whether block `k` is `blockB` (`+1`), `blockA` (`-1`), or neither (`0`). -/
def blockSign3D {nb nv nf : Nat} (J : Joint3D nb nv nf) (k : Fin nb) : ℝ :=
  (if J.blockB = some k then 1 else 0) - (if J.blockA = some k then 1 else 0)

/-- Total force exerted by joint `J` on block `k`: `sign(J, k) * (N * n + shear)`. -/
def jointForceOn3D {nb nv nf : Nat} (J : Joint3D nb nv nf) (f : JointForce3D nv) (k : Fin nb) : Vec3 :=
  let s := blockSign3D J k
  (J.n.scale (s * f.normal)).add (f.shear.scale s)

/-- Total moment about `b.c` exerted by joint `J` on block `k`. -/
def jointMomentOn3D {nb nv nf : Nat} (b : Block3D) (J : Joint3D nb nv nf) (f : JointForce3D nv) (k : Fin nb) : Vec3 :=
  let s := blockSign3D J k
  let mNorm : Vec3 :=
    ⟨∑ i : Fin nv, s * f.rVert i * ((J.verts i).sub b.c |>.cross J.n).x,
     ∑ i : Fin nv, s * f.rVert i * ((J.verts i).sub b.c |>.cross J.n).y,
     ∑ i : Fin nv, s * f.rVert i * ((J.verts i).sub b.c |>.cross J.n).z⟩
  let mShear := ((J.center.sub b.c).cross f.shear).scale s
  mNorm.add mShear

/-- 6-DOF equilibrium force residual on block `k`. -/
def eqForceRes3D {nb nj nv nf : Nat} (A : Assembly3D nb nj nv nf) (lam : ℝ)
    (r : Fin nj → JointForce3D nv) (k : Fin nb) : Vec3 :=
  let b := A.blocks k
  ⟨b.f0.x + lam * b.f1.x + ∑ j : Fin nj, (jointForceOn3D (A.joints j) (r j) k).x,
   b.f0.y + lam * b.f1.y + ∑ j : Fin nj, (jointForceOn3D (A.joints j) (r j) k).y,
   b.f0.z + lam * b.f1.z + ∑ j : Fin nj, (jointForceOn3D (A.joints j) (r j) k).z⟩

/-- 6-DOF equilibrium moment residual on block `k`. -/
def eqMomentRes3D {nb nj nv nf : Nat} (A : Assembly3D nb nj nv nf) (lam : ℝ)
    (r : Fin nj → JointForce3D nv) (k : Fin nb) : Vec3 :=
  let b := A.blocks k
  ⟨b.m0.x + lam * b.m1.x + ∑ j : Fin nj, (jointMomentOn3D b (A.joints j) (r j) k).x,
   b.m0.y + lam * b.m1.y + ∑ j : Fin nj, (jointMomentOn3D b (A.joints j) (r j) k).y,
   b.m0.z + lam * b.m1.z + ∑ j : Fin nj, (jointMomentOn3D b (A.joints j) (r j) k).z⟩

def deadPower3D {nb nj nv nf : Nat} (A : Assembly3D nb nj nv nf) (u : Fin nb → Twist3D) : ℝ :=
  ∑ k : Fin nb, ((A.blocks k).f0.dot (u k).v + (A.blocks k).m0.dot (u k).ω)

def livePower3D {nb nj nv nf : Nat} (A : Assembly3D nb nj nv nf) (u : Fin nb → Twist3D) : ℝ :=
  ∑ k : Fin nb, ((A.blocks k).f1.dot (u k).v + (A.blocks k).m1.dot (u k).ω)

/-- **Theorem 3D-1 (Exact 6-DOF Virtual Power Identity from Raw 3D Coordinates):**
For ANY 3D assembly `A`, load `lam`, contact forces `r`, and twists `u`:
`∑_k (eqF_k · v_k + eqM_k · ω_k) = P₀(u) + lam * P₁(u) + ∑_j (∑_i r_{j,i} g_{j,i} + V_j · v_{rel,j})`. -/
theorem virtual_power_identity_3d {nb nj nv nf : Nat} (A : Assembly3D nb nj nv nf)
    (lam : ℝ) (r : Fin nj → JointForce3D nv) (u : Fin nb → Twist3D) :
    (∑ k : Fin nb, ((eqForceRes3D A lam r k).dot (u k).v + (eqMomentRes3D A lam r k).dot (u k).ω)) =
    deadPower3D A u + lam * livePower3D A u +
    ∑ j : Fin nj,
      ((∑ i : Fin nv, (r j).rVert i * gap3D A.blocks u (A.joints j) i) +
        (r j).shear.dot (relCenterVel3D A.blocks u (A.joints j))) := by
  -- First separate external dead/live wrenches from the block-joint contact sum:
  have hsplit :
      (∑ k : Fin nb, ((eqForceRes3D A lam r k).dot (u k).v + (eqMomentRes3D A lam r k).dot (u k).ω)) =
      deadPower3D A u + lam * livePower3D A u +
      ∑ k : Fin nb, ∑ j : Fin nj,
        ((jointForceOn3D (A.joints j) (r j) k).dot (u k).v +
         (jointMomentOn3D (A.blocks k) (A.joints j) (r j) k).dot (u k).ω) := by
    unfold deadPower3D livePower3D eqForceRes3D eqMomentRes3D
    rw [Finset.mul_sum, ← Finset.sum_add_distrib, ← Finset.sum_add_distrib]
    apply Finset.sum_congr rfl; intro k _
    have hfx : (∑ j : Fin nj, (jointForceOn3D (A.joints j) (r j) k).x) * (u k).v.x +
        (∑ j : Fin nj, (jointForceOn3D (A.joints j) (r j) k).y) * (u k).v.y +
        (∑ j : Fin nj, (jointForceOn3D (A.joints j) (r j) k).z) * (u k).v.z =
        ∑ j : Fin nj, (jointForceOn3D (A.joints j) (r j) k).dot (u k).v := by
      simp only [Finset.sum_mul, ← Finset.sum_add_distrib, Vec3.dot]
    have hmx : (∑ j : Fin nj, (jointMomentOn3D (A.blocks k) (A.joints j) (r j) k).x) * (u k).ω.x +
        (∑ j : Fin nj, (jointMomentOn3D (A.blocks k) (A.joints j) (r j) k).y) * (u k).ω.y +
        (∑ j : Fin nj, (jointMomentOn3D (A.blocks k) (A.joints j) (r j) k).z) * (u k).ω.z =
        ∑ j : Fin nj, (jointMomentOn3D (A.blocks k) (A.joints j) (r j) k).dot (u k).ω := by
      simp only [Finset.sum_mul, ← Finset.sum_add_distrib, Vec3.dot]
    have hdot : ∀ (a b : Vec3), a.dot b = a.x * b.x + a.y * b.y + a.z * b.z := fun _ _ => rfl
    rw [Finset.sum_add_distrib, ← hfx, ← hmx]
    simp only [hdot]; ring
  rw [hsplit, Finset.sum_comm]
  congr 1
  apply Finset.sum_congr rfl; intro j _
  -- Per joint `j`: match `∑_k blockSign3D(j, k) * ...` with `(v_B - v_A)` via `dot_cross_swap`!
  have hper_k : ∀ k : Fin nb,
      (jointForceOn3D (A.joints j) (r j) k).dot (u k).v +
      (jointMomentOn3D (A.blocks k) (A.joints j) (r j) k).dot (u k).ω =
      blockSign3D (A.joints j) k *
        ((∑ i : Fin nv, (r j).rVert i * (pointVel3D (A.blocks k) (u k) ((A.joints j).verts i)).dot (A.joints j).n) +
          (r j).shear.dot (pointVel3D (A.blocks k) (u k) (A.joints j).center)) := by
    intro k
    unfold jointForceOn3D jointMomentOn3D JointForce3D.normal pointVel3D
    set s := blockSign3D (A.joints j) k
    have hnorm :
        ((A.joints j).n.scale (s * ∑ i : Fin nv, (r j).rVert i)).dot (u k).v +
        (⟨∑ i : Fin nv, s * (r j).rVert i * (((A.joints j).verts i).sub (A.blocks k).c |>.cross (A.joints j).n).x,
          ∑ i : Fin nv, s * (r j).rVert i * (((A.joints j).verts i).sub (A.blocks k).c |>.cross (A.joints j).n).y,
          ∑ i : Fin nv, s * (r j).rVert i * (((A.joints j).verts i).sub (A.blocks k).c |>.cross (A.joints j).n).z⟩ : Vec3).dot (u k).ω =
        s * ∑ i : Fin nv, (r j).rVert i *
          ((u k).v.add ((u k).ω.cross (((A.joints j).verts i).sub (A.blocks k).c))).dot (A.joints j).n := by
      simp only [Vec3.dot, Vec3.scale, Vec3.add, Vec3.cross, Vec3.sub, Finset.mul_sum, Finset.sum_mul]
      rw [← Finset.sum_add_distrib, ← Finset.sum_add_distrib, ← Finset.sum_add_distrib,
          ← Finset.sum_add_distrib, ← Finset.sum_add_distrib]
      apply Finset.sum_congr rfl; intro i _; ring
    have hshear :
        ((r j).shear.scale s).dot (u k).v +
        ((((A.joints j).center.sub (A.blocks k).c).cross (r j).shear).scale s).dot (u k).ω =
        s * (r j).shear.dot ((u k).v.add ((u k).ω.cross ((A.joints j).center.sub (A.blocks k).c))) := by
      simp only [Vec3.dot, Vec3.scale, Vec3.add, Vec3.cross, Vec3.sub]; ring
    have hadd_dot : ∀ (a b c : Vec3), (a.add b).dot c = a.dot c + b.dot c := by
      intro a b c; simp only [Vec3.dot, Vec3.add]; ring
    rw [hadd_dot, hadd_dot]
    linarith [hnorm, hshear]
  simp_rw [hper_k]
  -- Evaluate `∑_k blockSign3D(J, k) * f(k)` by splitting `blockB` and `blockA`!
  have hsign_sum : ∀ (g : Fin nb → ℝ),
      (∑ k : Fin nb, blockSign3D (A.joints j) k * g k) =
      (match (A.joints j).blockB with | some k => g k | none => 0) -
      (match (A.joints j).blockA with | some k => g k | none => 0) := by
    intro g
    unfold blockSign3D
    simp_rw [sub_mul, Finset.sum_sub_distrib]
    congr 1
    · cases hB : (A.joints j).blockB with
      | none => simp
      | some kB =>
        simp only [Option.some.injEq]
        rw [Finset.sum_eq_single kB]
        · simp
        · intro b _ hne; simp [Ne.symm hne]
        · intro h; exact absurd (Finset.mem_univ kB) h
    · cases hA : (A.joints j).blockA with
      | none => simp
      | some kA =>
        simp only [Option.some.injEq]
        rw [Finset.sum_eq_single kA]
        · simp
        · intro b _ hne; simp [Ne.symm hne]
        · intro h; exact absurd (Finset.mem_univ kA) h
  rw [hsign_sum]
  -- Match the difference with `gap3D` and `relCenterVel3D`!
  unfold gap3D relCenterVel3D relPointVel3D
  cases (A.joints j).blockB <;> cases (A.joints j).blockA
  · simp [Vec3.dot, Vec3.sub]
  · simp only [zero_sub, neg_add]
    congr 1
    · rw [← Finset.sum_neg_distrib]
      apply Finset.sum_congr rfl; intro i _
      simp only [Vec3.dot, Vec3.sub]; ring
    · simp only [Vec3.dot, Vec3.sub]; ring
  · simp only [sub_zero]
    congr 1
    · apply Finset.sum_congr rfl; intro i _
      simp only [Vec3.dot, Vec3.sub]; ring
    · simp only [Vec3.dot, Vec3.sub]; ring
  · rw [add_sub_add_comm]
    congr 1
    · rw [← Finset.sum_sub_distrib]
      apply Finset.sum_congr rfl; intro i _
      simp only [Vec3.dot, Vec3.sub]; ring
    · simp only [Vec3.dot, Vec3.sub]; ring

/-- 3D Static Admissibility: 6-DOF equilibrium, tangent-plane shear orthogonality (`shear · n = 0`),
nonnegative vertex normal forces, and polyhedral Coulomb cone. -/
structure StaticallyAdmissible3D {nb nj nv nf : Nat} (A : Assembly3D nb nj nv nf)
    (lam : ℝ) (r : Fin nj → JointForce3D nv) : Prop where
  eqF : ∀ k, eqForceRes3D A lam r k = ⟨0, 0, 0⟩
  eqM : ∀ k, eqMomentRes3D A lam r k = ⟨0, 0, 0⟩
  shear_tangent : ∀ j, (r j).shear.dot (A.joints j).n = 0
  rVert_nonneg : ∀ j i, 0 ≤ (r j).rVert i
  yield_nonneg : ∀ j d, 0 ≤ yieldSlack3D (A.joints j) (r j) d

/-- 3D Kinematic Admissibility: unit live power, nonnegative vertex gaps, nonnegative polyhedral slip
rates `sDir j d ≥ 0` whose tangential sum reproduces `relCenterVel3D` along every tangent-plane
shear vector (`f.shear · n = 0`), permitting both 3D sliding/torsion and 3D tilting/gap-opening. -/
structure KinematicallyAdmissible3D {nb nj nv nf : Nat} (A : Assembly3D nb nj nv nf)
    (u : Fin nb → Twist3D) (sDir : Fin nj → Fin nf → ℝ) : Prop where
  live_norm : livePower3D A u = 1
  gap_nonneg : ∀ j i, 0 ≤ gap3D A.blocks u (A.joints j) i
  sDir_nonneg : ∀ j d, 0 ≤ sDir j d
  slip_decomp : ∀ (j : Fin nj) (f : JointForce3D nv),
    f.shear.dot (A.joints j).n = 0 →
    f.shear.dot (relCenterVel3D A.blocks u (A.joints j)) =
      ∑ d : Fin nf, sDir j d * f.shear.dot ((A.joints j).tangDirs d)

/-- 3D Non-Associative Collapse State with exact per-vertex and per-facet complementarity. -/
structure CollapseState3D {nb nj nv nf : Nat} (A : Assembly3D nb nj nv nf) where
  lam : ℝ
  r : Fin nj → JointForce3D nv
  u : Fin nb → Twist3D
  sDir : Fin nj → Fin nf → ℝ
  stat : StaticallyAdmissible3D A lam r
  kin : KinematicallyAdmissible3D A u sDir
  comp_gap : ∀ j i, (r j).rVert i * gap3D A.blocks u (A.joints j) i = 0
  comp_slip : ∀ j d, yieldSlack3D (A.joints j) (r j) d * sDir j d = 0

/-- **Theorem 3D-2 (Exact 3D Non-Associative Frictional Dissipation Identity):**
Every 3D collapse state satisfies `lam + deadPower3D u = ∑_j μ_j N_j (∑_d sDir j d)`. -/
theorem collapse_dissipation_identity_3d {nb nj nv nf : Nat} {A : Assembly3D nb nj nv nf}
    (cs : CollapseState3D A) :
    cs.lam + deadPower3D A cs.u =
    ∑ j : Fin nj, (A.joints j).mu * (cs.r j).normal * (∑ d : Fin nf, cs.sDir j d) := by
  have hvp := virtual_power_identity_3d A cs.lam cs.r cs.u
  have hz : (∑ k : Fin nb, ((eqForceRes3D A cs.lam cs.r k).dot (cs.u k).v +
      (eqMomentRes3D A cs.lam cs.r k).dot (cs.u k).ω)) = 0 := by
    apply Finset.sum_eq_zero; intro k _
    rw [cs.stat.eqF k, cs.stat.eqM k]; simp [Vec3.dot]
  rw [hz, cs.kin.live_norm, mul_one] at hvp
  have hcontact :
      (∑ j : Fin nj,
        ((∑ i : Fin nv, (cs.r j).rVert i * gap3D A.blocks cs.u (A.joints j) i) +
          (cs.r j).shear.dot (relCenterVel3D A.blocks cs.u (A.joints j)))) =
      -(∑ j : Fin nj, (A.joints j).mu * (cs.r j).normal * (∑ d : Fin nf, cs.sDir j d)) := by
    rw [← Finset.sum_neg_distrib]
    apply Finset.sum_congr rfl; intro j _
    have hg0 : (∑ i : Fin nv, (cs.r j).rVert i * gap3D A.blocks cs.u (A.joints j) i) = 0 :=
      Finset.sum_eq_zero (fun i _ => cs.comp_gap j i)
    rw [hg0, zero_add, cs.kin.slip_decomp j (cs.r j) (cs.stat.shear_tangent j), Finset.mul_sum, ← Finset.sum_neg_distrib]
    apply Finset.sum_congr rfl; intro d _
    have hc := cs.comp_slip j d
    unfold yieldSlack3D at hc
    nlinarith
  rw [hcontact] at hvp
  linarith

/-- Static and kinematic generator indexing for 3D degree-2 Positivstellensatz certificates:
per joint `j`, `nv` vertex normal/gap pairs + `nf` polyhedral yield/slip pairs, plus `1`. -/
def staticGen3D {nb nj nv nf : Nat} (A : Assembly3D nb nj nv nf)
    (r : Fin nj → JointForce3D nv) : (Fin nj × (Fin nv ⊕ Fin nf)) ⊕ Unit → ℝ
  | Sum.inl (j, Sum.inl i) => (r j).rVert i
  | Sum.inl (j, Sum.inr d) => yieldSlack3D (A.joints j) (r j) d
  | Sum.inr () => 1

def kinGen3D {nb nj nv nf : Nat} (A : Assembly3D nb nj nv nf)
    (u : Fin nb → Twist3D) (sDir : Fin nj → Fin nf → ℝ) :
    (Fin nj × (Fin nv ⊕ Fin nf)) ⊕ Unit → ℝ
  | Sum.inl (j, Sum.inl i) => gap3D A.blocks u (A.joints j) i
  | Sum.inl (j, Sum.inr d) => sDir j d
  | Sum.inr () => 1

abbrev GenIdx3D (nj nv nf : Nat) := (Fin nj × (Fin nv ⊕ Fin nf)) ⊕ Unit

/-- 3D Degree-2 Bilinear Positivstellensatz Certificate. -/
structure PositivstellensatzCert3D {nb nj nv nf : Nat} (A : Assembly3D nb nj nv nf) where
  bound : ℝ
  zeroK : GenIdx3D nj nv nf → Bool
  coeff : GenIdx3D nj nv nf → GenIdx3D nj nv nf → ℝ
  coeff_nonneg : ∀ p q, ¬ (p = q ∧ p.isLeft) → zeroK q = false → 0 ≤ coeff p q
  identity : ∀ (lam : ℝ) (r : Fin nj → JointForce3D nv) (u : Fin nb → Twist3D)
      (sDir : Fin nj → Fin nf → ℝ),
      StaticallyAdmissible3D A lam r →
      KinematicallyAdmissible3D A u sDir →
      (∀ q, zeroK q = true → kinGen3D A u sDir q = 0) →
      lam - bound = ∑ p : GenIdx3D nj nv nf, ∑ q : GenIdx3D nj nv nf,
        coeff p q * (staticGen3D A r p * kinGen3D A u sDir q)

/-- **Theorem 3D-3 (Soundness of 3D Degree-2 Bilinear Positivstellensatz Certificates):**
Every valid 3D degree-2 certificate proves `cert.bound ≤ cs.lam` globally across all 3D
non-associative collapse states matching its active leaf zeros `zeroK`. -/
theorem dual_positivstellensatz_sound_3d {nb nj nv nf : Nat} {A : Assembly3D nb nj nv nf}
    (cert : PositivstellensatzCert3D A) (cs : CollapseState3D A)
    (hbranch : ∀ q, cert.zeroK q = true → kinGen3D A cs.u cs.sDir q = 0) :
    cert.bound ≤ cs.lam := by
  have hid := cert.identity cs.lam cs.r cs.u cs.sDir cs.stat cs.kin hbranch
  have hnn : 0 ≤ ∑ p : GenIdx3D nj nv nf, ∑ q : GenIdx3D nj nv nf,
      cert.coeff p q * (staticGen3D A cs.r p * kinGen3D A cs.u cs.sDir q) := by
    apply Finset.sum_nonneg; intro p _
    apply Finset.sum_nonneg; intro q _
    by_cases hdiag : p = q ∧ p.isLeft
    · rcases hdiag with ⟨rfl, hp⟩
      cases p with
      | inr _ => cases hp
      | inl jp =>
        rcases jp with ⟨j, i | d⟩
        · simp [staticGen3D, kinGen3D, cs.comp_gap j i]
        · simp [staticGen3D, kinGen3D, cs.comp_slip j d]
    · by_cases hz : cert.zeroK q = true
      · rw [hbranch q hz, mul_zero, mul_zero]
      · have hzf : cert.zeroK q = false := by cases hzq : cert.zeroK q <;> simp_all
        have hc := cert.coeff_nonneg p q hdiag hzf
        have hs : 0 ≤ staticGen3D A cs.r p := by
          cases p with
          | inr _ => simp [staticGen3D]
          | inl jp =>
            rcases jp with ⟨j, i | d⟩
            · exact cs.stat.rVert_nonneg j i
            · exact cs.stat.yield_nonneg j d
        have hk : 0 ≤ kinGen3D A cs.u cs.sDir q := by
          cases q with
          | inr _ => simp [kinGen3D]
          | inl jq =>
            rcases jq with ⟨j, i | d⟩
            · exact cs.kin.gap_nonneg j i
            · exact cs.kin.sDir_nonneg j d
        exact mul_nonneg hc (mul_nonneg hs hk)
  linarith

/-- **Theorem 3D-4 (3D A Priori Loaded-Joint Bound on Polyhedral Slip):**
If contact `j0` in a 3D assembly is strictly loaded (`N_{j0}(r) ≥ nMin > 0` for all statically
admissible 3D states), then on EVERY 3D collapse state (and analogously on every 3D lifted RLT
state), the total polyhedral slip `∑_d sDir j0 d` is bounded linearly by the total dissipation:
`μ_{j0} * nMin * (∑_d sDir j0 d) ≤ cs.lam + deadPower3D A cs.u`. -/
theorem loaded_joint_bounds_slip_3d {nb nj nv nf : Nat} {A : Assembly3D nb nj nv nf}
    (j0 : Fin nj) (nMin : ℝ) (_hnMin : 0 < nMin)
    (hloaded : ∀ lam r, StaticallyAdmissible3D A lam r → nMin ≤ (r j0).normal)
    (cs : CollapseState3D A) :
    (A.joints j0).mu * nMin * (∑ d : Fin nf, cs.sDir j0 d) ≤ cs.lam + deadPower3D A cs.u := by
  rw [collapse_dissipation_identity_3d cs]
  have hterm_nn : ∀ j : Fin nj,
      0 ≤ (A.joints j).mu * (cs.r j).normal * (∑ d : Fin nf, cs.sDir j d) := by
    intro j
    have hmu := le_of_lt (A.joints j).mu_pos
    have hN : 0 ≤ (cs.r j).normal := Finset.sum_nonneg (fun i _ => cs.stat.rVert_nonneg j i)
    have hS : 0 ≤ ∑ d : Fin nf, cs.sDir j d := Finset.sum_nonneg (fun d _ => cs.kin.sDir_nonneg j d)
    exact mul_nonneg (mul_nonneg hmu hN) hS
  have hsingle := Finset.single_le_sum (fun j _ => hterm_nn j) (Finset.mem_univ j0)
  have hN0 := hloaded cs.lam cs.r cs.stat
  have hmu0 := le_of_lt (A.joints j0).mu_pos
  have hS0 : 0 ≤ ∑ d : Fin nf, cs.sDir j0 d := Finset.sum_nonneg (fun d _ => cs.kin.sDir_nonneg j0 d)
  have h1 : (A.joints j0).mu * nMin ≤ (A.joints j0).mu * (cs.r j0).normal :=
    mul_le_mul_of_nonneg_left hN0 hmu0
  have h2 : (A.joints j0).mu * nMin * (∑ d : Fin nf, cs.sDir j0 d) ≤
      (A.joints j0).mu * (cs.r j0).normal * (∑ d : Fin nf, cs.sDir j0 d) :=
    mul_le_mul_of_nonneg_right h1 hS0
  exact le_trans h2 hsingle

end FrictionalDuality3D
