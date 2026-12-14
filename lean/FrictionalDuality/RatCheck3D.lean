import FrictionalDuality.Geometry3D
import FrictionalDuality.RatCheck
import Mathlib.Data.Rat.Cast.Defs
import Mathlib.Data.Rat.Cast.Order

/-!
# End-to-End Exact Rational 3D Geometry-to-Bound Certificate Verifier (`RatCheck3D`)

This module extends Paper 1's zero-trust exact-`ℚ` verifier (`RatCheck.lean`) to full **3D
6-DOF rigid-block assemblies with polygonal unilateral contacts and polyhedral Coulomb
friction cones** (`FrictionalDuality3D`):

- Constructs all `6 * nb` 6-DOF block equilibrium residuals, `nj` tangent-plane shear
  orthogonality equations (`shear · n = 0`), `1 + 2 * nj` kinematic live-power and tangential
  slip-decomposition equations, vertex normal/gap generators, and polyhedral Coulomb
  yield/slip generators directly from raw rational 3D coordinates (`Assembly3DRat`).
- Verifies off-diagonal multiplier nonnegativity and exact cancellation of the `ns × nk`
  bilinear residual matrix in `ℚ`.
- Proves end-to-end soundness over `ℝ` (`checkCert3DRat_sound` and
  `checkCert3DRat_unconditional_sound`) **directly from
  `FrictionalDuality3D.dual_positivstellensatz_sound_3d`** (zero `sorry`, core axioms only!).
-/

namespace FrictionalDuality3D

open scoped BigOperators
open FrictionalDuality (LinForm evalLin evalLin_append evalLin_flatMap arrGet matAddEntry matSubOuter evalMat evalMat_matSubOuter)

/-! ### 1. Raw Exact-Rational 3D Geometry & Cast to `Assembly3D` over `ℝ` -/

structure Vec3Rat where
  x : ℚ
  y : ℚ
  z : ℚ
  deriving Repr, BEq

def Vec3Rat.dot (a b : Vec3Rat) : ℚ := a.x * b.x + a.y * b.y + a.z * b.z

def Vec3Rat.sub (a b : Vec3Rat) : Vec3Rat := ⟨a.x - b.x, a.y - b.y, a.z - b.z⟩

def Vec3Rat.cross (a b : Vec3Rat) : Vec3Rat :=
  ⟨a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x⟩

def Vec3Rat.toReal (a : Vec3Rat) : Vec3 := ⟨(a.x : ℝ), (a.y : ℝ), (a.z : ℝ)⟩

/-- Canonical rational tangent basis vector 1 orthogonal to `n`:
for horizontal contacts `n = (0, 0, nz)`, returns `(1, 0, 0)`; otherwise `(-ny, nx, 0)`. -/
def Vec3Rat.tang1 (n : Vec3Rat) : Vec3Rat :=
  if n.x == 0 && n.y == 0 then ⟨1, 0, 0⟩ else ⟨-n.y, n.x, 0⟩

/-- Canonical rational tangent basis vector 2 orthogonal to `n`:
for horizontal contacts `n = (0, 0, nz)`, returns `(0, 1, 0)`; otherwise `n × (-ny, nx, 0)`. -/
def Vec3Rat.tang2 (n : Vec3Rat) : Vec3Rat :=
  if n.x == 0 && n.y == 0 then ⟨0, 1, 0⟩ else n.cross ⟨-n.y, n.x, 0⟩

lemma Vec3Rat.tang1_dot_n (n : Vec3Rat) : n.tang1.toReal.dot n.toReal = 0 := by
  unfold Vec3Rat.tang1 Vec3Rat.toReal Vec3.dot
  by_cases h : (n.x == 0 && n.y == 0) = true
  · simp only [h, ↓reduceIte]
    simp only [Bool.and_eq_true, beq_iff_eq] at h
    rw [h.1, h.2]; norm_num
  · simp only [h, Bool.false_eq_true, ↓reduceIte]; push_cast; ring

lemma Vec3Rat.tang2_dot_n (n : Vec3Rat) : n.tang2.toReal.dot n.toReal = 0 := by
  unfold Vec3Rat.tang2 Vec3Rat.toReal Vec3Rat.cross Vec3.dot
  by_cases h : (n.x == 0 && n.y == 0) = true
  · simp only [h, ↓reduceIte]
    simp only [Bool.and_eq_true, beq_iff_eq] at h
    rw [h.1, h.2]; norm_num
  · simp only [h, Bool.false_eq_true, ↓reduceIte]; push_cast; ring

structure Block3DRat where
  c : Vec3Rat
  f0 : Vec3Rat
  m0 : Vec3Rat
  f1 : Vec3Rat
  m1 : Vec3Rat
  deriving Repr, BEq

structure Joint3DRat where
  blockA : Option Nat
  blockB : Option Nat
  verts : Array Vec3Rat
  center : Vec3Rat
  n : Vec3Rat
  tangDirs : Array Vec3Rat
  mu : ℚ
  deriving Repr, BEq

structure Assembly3DRat where
  nv : Nat
  nf : Nat
  blocks : Array Block3DRat
  joints : Array Joint3DRat
  deriving Repr, BEq

def Joint3DRat.valid (nb nv nf : Nat) (jt : Joint3DRat) : Bool :=
  (match jt.blockA with | none => true | some a => decide (a < nb)) &&
  (match jt.blockB with | none => true | some b => decide (b < nb)) &&
  (jt.verts.size == nv) &&
  (jt.tangDirs.size == nf) &&
  decide (0 < jt.mu)

def Assembly3DRat.valid (G : Assembly3DRat) : Bool :=
  (List.finRange G.joints.size).all (fun j => (G.joints[j]).valid G.blocks.size G.nv G.nf)

lemma Assembly3DRat.joint_valid {G : Assembly3DRat} (hG : G.valid = true)
    (j : Fin G.joints.size) : (G.joints[j]).valid G.blocks.size G.nv G.nf = true := by
  unfold Assembly3DRat.valid at hG
  rw [List.all_eq_true] at hG
  exact hG j (List.mem_finRange j)

def Block3DRat.toReal (b : Block3DRat) : Block3D where
  c := b.c.toReal
  f0 := b.f0.toReal
  m0 := b.m0.toReal
  f1 := b.f1.toReal
  m1 := b.m1.toReal

private def optFin3D {nb : Nat} :
    (a : Option Nat) → (match a with | none => True | some x => x < nb) → Option (Fin nb)
  | none, _ => none
  | some x, hx => some ⟨x, hx⟩

private lemma optFin3D_eq_some {nb : Nat} (a : Option Nat)
    (h : match a with | none => True | some x => x < nb) (k : Fin nb) :
    optFin3D a h = some k ↔ a = some k.val := by
  cases a with
  | none => simp [optFin3D]
  | some x => simp [optFin3D, Fin.ext_iff]

def Joint3DRat.toReal {nb nv nf : Nat} (jt : Joint3DRat)
    (hjt : jt.valid nb nv nf = true) : Joint3D nb nv nf :=
  have hA : match jt.blockA with | none => True | some a => a < nb := by
    unfold Joint3DRat.valid at hjt
    simp only [Bool.and_eq_true, beq_iff_eq, decide_eq_true_eq] at hjt
    cases hopt : jt.blockA with
    | none => trivial
    | some a =>
      have := hjt.1.1.1.1
      rw [hopt] at this; simpa using this
  have hB : match jt.blockB with | none => True | some b => b < nb := by
    unfold Joint3DRat.valid at hjt
    simp only [Bool.and_eq_true, beq_iff_eq, decide_eq_true_eq] at hjt
    cases hopt : jt.blockB with
    | none => trivial
    | some b =>
      have := hjt.1.1.1.2
      rw [hopt] at this; simpa using this
  have hv : jt.verts.size = nv := by
    unfold Joint3DRat.valid at hjt
    simp only [Bool.and_eq_true, beq_iff_eq, decide_eq_true_eq] at hjt
    exact hjt.1.1.2
  have hf : jt.tangDirs.size = nf := by
    unfold Joint3DRat.valid at hjt
    simp only [Bool.and_eq_true, beq_iff_eq, decide_eq_true_eq] at hjt
    exact hjt.1.2
  have hm : 0 < jt.mu := by
    unfold Joint3DRat.valid at hjt
    simp only [Bool.and_eq_true, beq_iff_eq, decide_eq_true_eq] at hjt
    exact hjt.2
  { blockA := optFin3D jt.blockA hA
    blockB := optFin3D jt.blockB hB
    verts := fun i => (jt.verts[i.val]'(by omega)).toReal
    center := jt.center.toReal
    n := jt.n.toReal
    tangDirs := fun d => (jt.tangDirs[d.val]'(by omega)).toReal
    mu := (jt.mu : ℝ)
    mu_pos := by exact_mod_cast hm }

def Assembly3DRat.toReal (G : Assembly3DRat) (hG : G.valid = true) :
    Assembly3D G.blocks.size G.joints.size G.nv G.nf where
  blocks := fun k => (G.blocks[k]).toReal
  joints := fun j => (G.joints[j]).toReal (G.joint_valid hG j)

/-! ### 2. Generator Index Bijection `GenIdx3D nj nv nf ≃ Fin (nj * (nv + nf) + 1)` -/

def genIdxToNat3D {nj nv nf : Nat} : GenIdx3D nj nv nf → Nat
  | Sum.inl (j, Sum.inl i) => j.val * (nv + nf) + i.val
  | Sum.inl (j, Sum.inr d) => j.val * (nv + nf) + (nv + d.val)
  | Sum.inr () => nj * (nv + nf)

lemma genIdxToNat3D_lt {nj nv nf : Nat} (p : GenIdx3D nj nv nf) :
    genIdxToNat3D p < nj * (nv + nf) + 1 := by
  cases p with
  | inr _ => simp [genIdxToNat3D]
  | inl jp =>
    rcases jp with ⟨j, i | d⟩
    · simp only [genIdxToNat3D]
      have h1 : j.val * (nv + nf) + i.val < (j.val + 1) * (nv + nf) := by
        rw [Nat.add_mul, Nat.one_mul]; omega
      have h2 : (j.val + 1) * (nv + nf) ≤ nj * (nv + nf) := Nat.mul_le_mul_right _ j.isLt
      omega
    · simp only [genIdxToNat3D]
      have h1 : j.val * (nv + nf) + (nv + d.val) < (j.val + 1) * (nv + nf) := by
        rw [Nat.add_mul, Nat.one_mul]; omega
      have h2 : (j.val + 1) * (nv + nf) ≤ nj * (nv + nf) := Nat.mul_le_mul_right _ j.isLt
      omega

lemma genIdxToNat3D_lt_left {nj nv nf : Nat} (p : GenIdx3D nj nv nf) :
    genIdxToNat3D p < nj * (nv + nf) ↔ p.isLeft = true := by
  cases p with
  | inr _ => simp [genIdxToNat3D]
  | inl jp =>
    simp only [Sum.isLeft_inl, iff_true]
    rcases jp with ⟨j, i | d⟩
    · simp only [genIdxToNat3D]
      have h1 : j.val * (nv + nf) + i.val < (j.val + 1) * (nv + nf) := by
        rw [Nat.add_mul, Nat.one_mul]; omega
      have h2 : (j.val + 1) * (nv + nf) ≤ nj * (nv + nf) := Nat.mul_le_mul_right _ j.isLt
      omega
    · simp only [genIdxToNat3D]
      have h1 : j.val * (nv + nf) + (nv + d.val) < (j.val + 1) * (nv + nf) := by
        rw [Nat.add_mul, Nat.one_mul]; omega
      have h2 : (j.val + 1) * (nv + nf) ≤ nj * (nv + nf) := Nat.mul_le_mul_right _ j.isLt
      omega

lemma genIdxToNat3D_injective {nj nv nf : Nat} {p q : GenIdx3D nj nv nf}
    (h : genIdxToNat3D p = genIdxToNat3D q) : p = q := by
  cases p with
  | inr u1 =>
    cases q with
    | inr u2 => cases u1; cases u2; rfl
    | inl jq =>
      have hlt : genIdxToNat3D (Sum.inl jq) < nj * (nv + nf) :=
        (genIdxToNat3D_lt_left (Sum.inl jq)).mpr rfl
      have h1 : nj * (nv + nf) = genIdxToNat3D (Sum.inl jq) := h
      exact absurd h1.symm (ne_of_lt hlt)
  | inl jp =>
    cases q with
    | inr _ =>
      have hlt : genIdxToNat3D (Sum.inl jp) < nj * (nv + nf) :=
        (genIdxToNat3D_lt_left (Sum.inl jp)).mpr rfl
      have h1 : genIdxToNat3D (Sum.inl jp) = nj * (nv + nf) := h
      exact absurd h1 (ne_of_lt hlt)
    | inl jq =>
      rcases jp with ⟨j1, x1⟩
      rcases jq with ⟨j2, x2⟩
      have hpos : 0 < nv + nf := by
        cases x1 with
        | inl i => have := i.isLt; omega
        | inr d => have := d.isLt; omega
      let off : Fin nv ⊕ Fin nf → Nat := fun | Sum.inl i => i.val | Sum.inr d => nv + d.val
      have hoff1 : off x1 < nv + nf := by
        cases x1 with
        | inl i => dsimp [off]; have := i.isLt; omega
        | inr d => dsimp [off]; have := d.isLt; omega
      have hoff2 : off x2 < nv + nf := by
        cases x2 with
        | inl i => dsimp [off]; have := i.isLt; omega
        | inr d => dsimp [off]; have := d.isLt; omega
      have heq : j1.val * (nv + nf) + off x1 = j2.val * (nv + nf) + off x2 := by
        cases x1 <;> cases x2 <;> simpa [genIdxToNat3D, off] using h
      have hdiv1 : (j1.val * (nv + nf) + off x1) / (nv + nf) = j1.val := by
        rw [Nat.mul_comm, Nat.mul_add_div hpos, Nat.div_eq_of_lt hoff1, Nat.add_zero]
      have hdiv2 : (j2.val * (nv + nf) + off x2) / (nv + nf) = j2.val := by
        rw [Nat.mul_comm, Nat.mul_add_div hpos, Nat.div_eq_of_lt hoff2, Nat.add_zero]
      have hj : j1 = j2 := Fin.ext (by rw [← hdiv1, heq, hdiv2])
      subst hj
      have hoff : off x1 = off x2 := by omega
      cases x1 with
      | inl i1 =>
        cases x2 with
        | inl i2 =>
          have : i1 = i2 := Fin.ext (by simpa [off] using hoff)
          subst this; rfl
        | inr d2 => dsimp [off] at hoff; have := i1.isLt; omega
      | inr d1 =>
        cases x2 with
        | inl i2 => dsimp [off] at hoff; have := i2.isLt; omega
        | inr d2 =>
          have : d1 = d2 := Fin.ext (by dsimp [off] at hoff; omega)
          subst this; rfl

def natToGenIdx3D {nj nv nf : Nat} (idx : Nat) (_h : idx < nj * (nv + nf) + 1) :
    GenIdx3D nj nv nf :=
  if hlt : idx < nj * (nv + nf) then
    have hpos : 0 < nv + nf := by
      by_contra h0
      have hz : nv + nf = 0 := by omega
      rw [hz, Nat.mul_zero] at hlt; omega
    let j : Fin nj := ⟨idx / (nv + nf), Nat.div_lt_of_lt_mul (by rwa [Nat.mul_comm])⟩
    let rem := idx % (nv + nf)
    have hrem : rem < nv + nf := Nat.mod_lt idx hpos
    if hr : rem < nv then Sum.inl (j, Sum.inl ⟨rem, hr⟩)
    else Sum.inl (j, Sum.inr ⟨rem - nv, by omega⟩)
  else Sum.inr ()

lemma genIdxToNat3D_natToGenIdx3D {nj nv nf : Nat} (idx : Nat) (h : idx < nj * (nv + nf) + 1) :
    genIdxToNat3D (natToGenIdx3D (nj := nj) (nv := nv) (nf := nf) idx h) = idx := by
  unfold natToGenIdx3D
  by_cases hlt : idx < nj * (nv + nf)
  · simp only [hlt, ↓reduceDIte]
    by_cases hr : idx % (nv + nf) < nv
    · simp only [hr, ↓reduceDIte, genIdxToNat3D]
      have hmod := Nat.div_add_mod idx (nv + nf)
      rw [Nat.mul_comm]; exact hmod
    · simp only [hr, ↓reduceDIte, genIdxToNat3D]
      have hmod := Nat.div_add_mod idx (nv + nf)
      rw [Nat.mul_comm]
      have hmul : idx / (nv + nf) * (nv + nf) = (nv + nf) * (idx / (nv + nf)) := Nat.mul_comm _ _
      omega
  · simp only [hlt, ↓reduceDIte, genIdxToNat3D]; omega

/-! ### 3. Raw Unconstrained 3D Bases & Exact-Rational Linear Forms -/

def numStaticVars3D (G : Assembly3DRat) : Nat := 2 + (G.nv + 3) * G.joints.size
def numKinVars3D (G : Assembly3DRat) : Nat := 1 + 6 * G.blocks.size + G.nf * G.joints.size
def numGen3D (G : Assembly3DRat) : Nat := G.joints.size * (G.nv + G.nf) + 1

/-- Static variable vector `zReal3D` of length `2 + (nv + 3) * nj`:
`0 ↦ 1`, `1 ↦ lam`, `2 + (nv + 3) * j + (0..nv-1) ↦ rVert`, `+ nv + (0,1,2) ↦ shear.{x,y,z}`. -/
def zReal3D {G : Assembly3DRat} (lam : ℝ) (r : Fin G.joints.size → JointForce3D G.nv) :
    Fin (numStaticVars3D G) → ℝ := fun i =>
  if i.val = 0 then 1
  else if i.val = 1 then lam
  else
    let stride := G.nv + 3
    let idx := i.val - 2
    if h : idx / stride < G.joints.size then
      let j : Fin G.joints.size := ⟨idx / stride, h⟩
      let rem := idx % stride
      if hr : rem < G.nv then (r j).rVert ⟨rem, hr⟩
      else match rem - G.nv with
        | 0 => (r j).shear.x
        | 1 => (r j).shear.y
        | _ => (r j).shear.z
    else 0

/-- Kinematic variable vector `wReal3D` of length `1 + 6 * nb + nf * nj`:
`0 ↦ 1`, `1 + 6*k + (0..5) ↦ (vx, vy, vz, ωx, ωy, ωz)`,
`1 + 6*nb + nf*j + d ↦ sDir j d`. -/
def wReal3D {G : Assembly3DRat} (u : Fin G.blocks.size → Twist3D)
    (sDir : Fin G.joints.size → Fin G.nf → ℝ) : Fin (numKinVars3D G) → ℝ := fun i =>
  if i.val = 0 then 1
  else if h1 : i.val - 1 < 6 * G.blocks.size then
    let idx := i.val - 1
    let k : Fin G.blocks.size := ⟨idx / 6, by omega⟩
    match idx % 6 with
    | 0 => (u k).v.x
    | 1 => (u k).v.y
    | 2 => (u k).v.z
    | 3 => (u k).ω.x
    | 4 => (u k).ω.y
    | _ => (u k).ω.z
  else
    let idx := i.val - 1 - 6 * G.blocks.size
    if hnf : 0 < G.nf then
      if h2 : idx / G.nf < G.joints.size then
        let j : Fin G.joints.size := ⟨idx / G.nf, h2⟩
        let d : Fin G.nf := ⟨idx % G.nf, Nat.mod_lt idx hnf⟩
        sDir j d
      else 0
    else 0

/-- Linear form for `sgn * (pointVel3D b u p · dir)` on block `k`. -/
def pointVelDot3DLin (k : Nat) (b : Block3DRat) (p dir : Vec3Rat) (sgn : ℚ) : LinForm :=
  let base := 1 + 6 * k
  let m := (p.sub b.c).cross dir
  [(base,     sgn * dir.x),
   (base + 1, sgn * dir.y),
   (base + 2, sgn * dir.z),
   (base + 3, sgn * m.x),
   (base + 4, sgn * m.y),
   (base + 5, sgn * m.z)]

/-- Linear form for `relPointVel3D blocks u jt p · dir` across joint `jt`. -/
def relPointVelDot3DLin (G : Assembly3DRat) (jt : Joint3DRat) (p dir : Vec3Rat) : LinForm :=
  let zeroBlk : Block3DRat := ⟨⟨0,0,0⟩, ⟨0,0,0⟩, ⟨0,0,0⟩, ⟨0,0,0⟩, ⟨0,0,0⟩⟩
  let posPart := match jt.blockB with
    | none => []
    | some b => pointVelDot3DLin b (G.blocks.getD b zeroBlk) p dir 1
  let negPart := match jt.blockA with
    | none => []
    | some a => pointVelDot3DLin a (G.blocks.getD a zeroBlk) p dir (-1)
  posPart ++ negPart

/-- Sparse linear form for 3D static generator `p : Nat` (`0 .. nj * (nv + nf)`). -/
def staticGen3DLin (G : Assembly3DRat) (p : Nat) : LinForm :=
  let nj := G.joints.size
  let perJ := G.nv + G.nf
  if h : p < nj * perJ then
    have hpos : 0 < perJ := by
      by_contra h0; have hz : perJ = 0 := by omega
      rw [hz, Nat.mul_zero] at h; omega
    let j := p / perJ
    have hj : j < nj := Nat.div_lt_of_lt_mul (by rwa [Nat.mul_comm])
    let rem := p % perJ
    let jt := G.joints[j]'hj
    let sBase := 2 + (G.nv + 3) * j
    if rem < G.nv then
      [(sBase + rem, 1)]
    else
      let d := rem - G.nv
      let td := jt.tangDirs.getD d ⟨0, 0, 0⟩
      let normPart := (List.finRange G.nv).map (fun i => (sBase + i.val, jt.mu))
      normPart ++ [(sBase + G.nv, td.x), (sBase + G.nv + 1, td.y), (sBase + G.nv + 2, td.z)]
  else if p = nj * perJ then
    [(0, 1)]
  else []

/-- Sparse linear form for 3D kinematic generator `q : Nat` (`0 .. nj * (nv + nf)`). -/
def kinGen3DLin (G : Assembly3DRat) (q : Nat) : LinForm :=
  let nb := G.blocks.size
  let nj := G.joints.size
  let perJ := G.nv + G.nf
  if h : q < nj * perJ then
    have hpos : 0 < perJ := by
      by_contra h0; have hz : perJ = 0 := by omega
      rw [hz, Nat.mul_zero] at h; omega
    let j := q / perJ
    have hj : j < nj := Nat.div_lt_of_lt_mul (by rwa [Nat.mul_comm])
    let rem := q % perJ
    let jt := G.joints[j]'hj
    if rem < G.nv then
      let v := jt.verts.getD rem ⟨0, 0, 0⟩
      relPointVelDot3DLin G jt v jt.n
    else
      let d := rem - G.nv
      [(1 + 6 * nb + G.nf * j + d, 1)]
  else if q = nj * perJ then
    [(0, 1)]
  else []

/-- Contribution of joint `j` to 6-DOF equilibrium equation `(k, comp)` (`comp ∈ 0..5`). -/
def jointEq3DContrib (nv : Nat) (b : Block3DRat) (k : Nat) (j : Nat) (jt : Joint3DRat)
    (comp : Nat) : LinForm :=
  let sgn : ℚ := (if jt.blockB == some k then 1 else 0) - (if jt.blockA == some k then 1 else 0)
  let sBase := 2 + (nv + 3) * j
  let rc := jt.center.sub b.c
  match comp with
  | 0 => (List.finRange nv).map (fun i => (sBase + i.val, sgn * jt.n.x)) ++ [(sBase + nv, sgn)]
  | 1 => (List.finRange nv).map (fun i => (sBase + i.val, sgn * jt.n.y)) ++ [(sBase + nv + 1, sgn)]
  | 2 => (List.finRange nv).map (fun i => (sBase + i.val, sgn * jt.n.z)) ++ [(sBase + nv + 2, sgn)]
  | 3 =>
      (List.finRange nv).map (fun i =>
        let v := jt.verts.getD i.val ⟨0, 0, 0⟩
        (sBase + i.val, sgn * ((v.sub b.c).cross jt.n).x)) ++
      [(sBase + nv + 1, -sgn * rc.z), (sBase + nv + 2, sgn * rc.y)]
  | 4 =>
      (List.finRange nv).map (fun i =>
        let v := jt.verts.getD i.val ⟨0, 0, 0⟩
        (sBase + i.val, sgn * ((v.sub b.c).cross jt.n).y)) ++
      [(sBase + nv, sgn * rc.z), (sBase + nv + 2, -sgn * rc.x)]
  | _ =>
      (List.finRange nv).map (fun i =>
        let v := jt.verts.getD i.val ⟨0, 0, 0⟩
        (sBase + i.val, sgn * ((v.sub b.c).cross jt.n).z)) ++
      [(sBase + nv, -sgn * rc.y), (sBase + nv + 1, sgn * rc.x)]

/-- Sparse linear form for static equality `e < 6 * nb + nj`:
- `e < 6 * nb`: block `k = e / 6`, 6-DOF force/moment residual `comp = e % 6`,
- `6 * nb ≤ e < 6 * nb + nj`: joint `j = e - 6 * nb`, tangent-plane orthogonality `(r j).shear · n = 0`. -/
def eqRes3DLin (G : Assembly3DRat) (e : Nat) : LinForm :=
  let nb := G.blocks.size
  let nj := G.joints.size
  if h1 : e < 6 * nb then
    let k := e / 6
    let comp := e % 6
    let b := G.blocks[k]'(by omega)
    let ext : LinForm := match comp with
      | 0 => [(0, b.f0.x), (1, b.f1.x)]
      | 1 => [(0, b.f0.y), (1, b.f1.y)]
      | 2 => [(0, b.f0.z), (1, b.f1.z)]
      | 3 => [(0, b.m0.x), (1, b.m1.x)]
      | 4 => [(0, b.m0.y), (1, b.m1.y)]
      | _ => [(0, b.m0.z), (1, b.m1.z)]
    let jointsPart : LinForm :=
      (List.finRange nj).flatMap (fun j => jointEq3DContrib G.nv b k j.val (G.joints[j]) comp)
    ext ++ jointsPart
  else if h2 : e - 6 * nb < nj then
    let j := e - 6 * nb
    let jt := G.joints[j]'h2
    let sBase := 2 + (G.nv + 3) * j
    [(sBase + G.nv, jt.n.x), (sBase + G.nv + 1, jt.n.y), (sBase + G.nv + 2, jt.n.z)]
  else []

/-- Sparse linear form for kinematic equality `t < 1 + 2 * nj`:
- `t = 0`: `livePower3D - 1`,
- `t = 1 + 2 * j + 0`: `tang1(n_j) · (relCenterVel3D - ∑ d, sDir j d • tangDirs d)`,
- `t = 1 + 2 * j + 1`: `tang2(n_j) · (relCenterVel3D - ∑ d, sDir j d • tangDirs d)`. -/
def kinEq3DLin (G : Assembly3DRat) (t : Nat) : LinForm :=
  let nb := G.blocks.size
  let nj := G.joints.size
  if t = 0 then
    ([(0, (-1 : ℚ))] : LinForm) ++ (List.finRange nb).flatMap (fun k =>
      let b := G.blocks[k]
      let base := 1 + 6 * k.val
      [(base,     b.f1.x), (base + 1, b.f1.y), (base + 2, b.f1.z),
       (base + 3, b.m1.x), (base + 4, b.m1.y), (base + 5, b.m1.z)])
  else if h : (t - 1) / 2 < nj then
    let j := (t - 1) / 2
    let jt := G.joints[j]'h
    let dir := if (t - 1) % 2 = 0 then jt.n.tang1 else jt.n.tang2
    let slipBase := 1 + 6 * nb + G.nf * j
    let slipPart := (List.finRange G.nf).map (fun d =>
      let td := jt.tangDirs.getD d.val ⟨0, 0, 0⟩
      (slipBase + d.val, -(dir.dot td)))
    relPointVelDot3DLin G jt jt.center dir ++ slipPart
  else []

/-! ### 4. Evaluation Correctness Lemmas (`ℚ` Forms = Exact `Geometry3D.lean` Definitions over `ℝ`) -/

private lemma list_sum_finRange_eq_finset_sum_3d {n : Nat} (f : Fin n → ℝ) :
    ((List.finRange n).map f).sum = ∑ i : Fin n, f i := by
  rw [Fin.sum_univ_def]

private lemma evalLin_map_single {α : Type} {n : Nat} (v : Fin n → ℝ)
    (xs : List α) (f : α → Nat × ℚ) :
    evalLin v (xs.map f) =
      (xs.map (fun x => let (i, c) := f x; if h : i < n then (c : ℝ) * v ⟨i, h⟩ else 0)).sum := by
  induction xs with
  | nil => simp [evalLin]
  | cons x xs ih =>
    simp only [List.map_cons, List.sum_cons, evalLin, ih]

private lemma zReal3D_zero {G : Assembly3DRat} (lam : ℝ)
    (r : Fin G.joints.size → JointForce3D G.nv) :
    zReal3D lam r ⟨0, by unfold numStaticVars3D; omega⟩ = 1 := by
  unfold zReal3D; simp

private lemma zReal3D_one {G : Assembly3DRat} (lam : ℝ)
    (r : Fin G.joints.size → JointForce3D G.nv) :
    zReal3D lam r ⟨1, by unfold numStaticVars3D; omega⟩ = lam := by
  unfold zReal3D; simp

private lemma zReal3D_rVert {G : Assembly3DRat} (lam : ℝ)
    (r : Fin G.joints.size → JointForce3D G.nv) (j : Fin G.joints.size) (i : Fin G.nv) :
    zReal3D lam r ⟨2 + (G.nv + 3) * j.val + i.val, by
      unfold numStaticVars3D
      have h1 : (G.nv + 3) * (j.val + 1) ≤ (G.nv + 3) * G.joints.size :=
        Nat.mul_le_mul_left _ j.isLt
      have h2 : (G.nv + 3) * j.val + i.val < (G.nv + 3) * (j.val + 1) := by
        rw [Nat.mul_add, Nat.mul_one]; omega
      omega⟩ = (r j).rVert i := by
  unfold zReal3D; dsimp only
  have hne0 : 2 + (G.nv + 3) * j.val + i.val ≠ 0 := by omega
  have hne1 : 2 + (G.nv + 3) * j.val + i.val ≠ 1 := by omega
  have hsub : 2 + (G.nv + 3) * j.val + i.val - 2 = (G.nv + 3) * j.val + i.val := by omega
  have hpos : 0 < G.nv + 3 := by omega
  have hilt : i.val < G.nv + 3 := by omega
  have hdiv : ((G.nv + 3) * j.val + i.val) / (G.nv + 3) = j.val := by
    rw [Nat.mul_add_div hpos, Nat.div_eq_of_lt hilt, Nat.add_zero]
  have hmod : ((G.nv + 3) * j.val + i.val) % (G.nv + 3) = i.val := by
    rw [Nat.mul_add_mod, Nat.mod_eq_of_lt hilt]
  simp only [hne0, hne1, hsub, hdiv, hmod, j.isLt, i.isLt, Fin.eta, ↓reduceIte, ↓reduceDIte]

private lemma zReal3D_shearX {G : Assembly3DRat} (lam : ℝ)
    (r : Fin G.joints.size → JointForce3D G.nv) (j : Fin G.joints.size) :
    zReal3D lam r ⟨2 + (G.nv + 3) * j.val + G.nv, by
      unfold numStaticVars3D
      have h1 : (G.nv + 3) * (j.val + 1) ≤ (G.nv + 3) * G.joints.size :=
        Nat.mul_le_mul_left _ j.isLt
      have h2 : (G.nv + 3) * j.val + G.nv < (G.nv + 3) * (j.val + 1) := by
        rw [Nat.mul_add, Nat.mul_one]; omega
      omega⟩ = (r j).shear.x := by
  unfold zReal3D; dsimp only
  have hne0 : 2 + (G.nv + 3) * j.val + G.nv ≠ 0 := by omega
  have hne1 : 2 + (G.nv + 3) * j.val + G.nv ≠ 1 := by omega
  have hsub : 2 + (G.nv + 3) * j.val + G.nv - 2 = (G.nv + 3) * j.val + G.nv := by omega
  have hpos : 0 < G.nv + 3 := by omega
  have hlt : G.nv < G.nv + 3 := by omega
  have hdiv : ((G.nv + 3) * j.val + G.nv) / (G.nv + 3) = j.val := by
    rw [Nat.mul_add_div hpos, Nat.div_eq_of_lt hlt, Nat.add_zero]
  have hmod : ((G.nv + 3) * j.val + G.nv) % (G.nv + 3) = G.nv := by
    rw [Nat.mul_add_mod, Nat.mod_eq_of_lt hlt]
  simp only [hne0, hne1, hsub, hdiv, hmod, j.isLt, Nat.lt_irrefl, Nat.sub_self, Fin.eta,
    ↓reduceIte, ↓reduceDIte]

private lemma zReal3D_shearY {G : Assembly3DRat} (lam : ℝ)
    (r : Fin G.joints.size → JointForce3D G.nv) (j : Fin G.joints.size) :
    zReal3D lam r ⟨2 + (G.nv + 3) * j.val + G.nv + 1, by
      unfold numStaticVars3D
      have h1 : (G.nv + 3) * (j.val + 1) ≤ (G.nv + 3) * G.joints.size :=
        Nat.mul_le_mul_left _ j.isLt
      have h2 : (G.nv + 3) * j.val + G.nv + 1 < (G.nv + 3) * (j.val + 1) := by
        rw [Nat.mul_add, Nat.mul_one]; omega
      omega⟩ = (r j).shear.y := by
  unfold zReal3D; dsimp only
  have hne0 : 2 + (G.nv + 3) * j.val + G.nv + 1 ≠ 0 := by omega
  have hne1 : 2 + (G.nv + 3) * j.val + G.nv + 1 ≠ 1 := by omega
  have hsub : 2 + (G.nv + 3) * j.val + G.nv + 1 - 2 = (G.nv + 3) * j.val + (G.nv + 1) := by omega
  have hpos : 0 < G.nv + 3 := by omega
  have hlt : G.nv + 1 < G.nv + 3 := by omega
  have hdiv : ((G.nv + 3) * j.val + (G.nv + 1)) / (G.nv + 3) = j.val := by
    rw [Nat.mul_add_div hpos, Nat.div_eq_of_lt hlt, Nat.add_zero]
  have hmod : ((G.nv + 3) * j.val + (G.nv + 1)) % (G.nv + 3) = G.nv + 1 := by
    rw [Nat.mul_add_mod, Nat.mod_eq_of_lt hlt]
  have hnlt : ¬ (G.nv + 1 < G.nv) := by omega
  have hdiff : G.nv + 1 - G.nv = 1 := by omega
  simp only [hne0, hne1, hsub, hdiv, hmod, j.isLt, hnlt, hdiff, Fin.eta, ↓reduceIte, ↓reduceDIte]

private lemma zReal3D_shearZ {G : Assembly3DRat} (lam : ℝ)
    (r : Fin G.joints.size → JointForce3D G.nv) (j : Fin G.joints.size) :
    zReal3D lam r ⟨2 + (G.nv + 3) * j.val + G.nv + 2, by
      unfold numStaticVars3D
      have h1 : (G.nv + 3) * (j.val + 1) ≤ (G.nv + 3) * G.joints.size :=
        Nat.mul_le_mul_left _ j.isLt
      have h2 : (G.nv + 3) * j.val + G.nv + 2 < (G.nv + 3) * (j.val + 1) := by
        rw [Nat.mul_add, Nat.mul_one]; omega
      omega⟩ = (r j).shear.z := by
  unfold zReal3D; dsimp only
  have hne0 : 2 + (G.nv + 3) * j.val + G.nv + 2 ≠ 0 := by omega
  have hne1 : 2 + (G.nv + 3) * j.val + G.nv + 2 ≠ 1 := by omega
  have hsub : 2 + (G.nv + 3) * j.val + G.nv + 2 - 2 = (G.nv + 3) * j.val + (G.nv + 2) := by omega
  have hpos : 0 < G.nv + 3 := by omega
  have hlt : G.nv + 2 < G.nv + 3 := by omega
  have hdiv : ((G.nv + 3) * j.val + (G.nv + 2)) / (G.nv + 3) = j.val := by
    rw [Nat.mul_add_div hpos, Nat.div_eq_of_lt hlt, Nat.add_zero]
  have hmod : ((G.nv + 3) * j.val + (G.nv + 2)) % (G.nv + 3) = G.nv + 2 := by
    rw [Nat.mul_add_mod, Nat.mod_eq_of_lt hlt]
  have hnlt : ¬ (G.nv + 2 < G.nv) := by omega
  have hdiff : G.nv + 2 - G.nv = 2 := by omega
  simp only [hne0, hne1, hsub, hdiv, hmod, j.isLt, hnlt, hdiff, Fin.eta, ↓reduceIte, ↓reduceDIte]

private lemma wReal3D_zero {G : Assembly3DRat} (u : Fin G.blocks.size → Twist3D)
    (sDir : Fin G.joints.size → Fin G.nf → ℝ) :
    wReal3D u sDir ⟨0, by unfold numKinVars3D; omega⟩ = 1 := by
  unfold wReal3D; simp

private lemma wReal3D_twist {G : Assembly3DRat} (u : Fin G.blocks.size → Twist3D)
    (sDir : Fin G.joints.size → Fin G.nf → ℝ) (k : Fin G.blocks.size) :
    wReal3D u sDir ⟨1 + 6 * k.val, by unfold numKinVars3D; omega⟩ = (u k).v.x ∧
    wReal3D u sDir ⟨1 + 6 * k.val + 1, by unfold numKinVars3D; omega⟩ = (u k).v.y ∧
    wReal3D u sDir ⟨1 + 6 * k.val + 2, by unfold numKinVars3D; omega⟩ = (u k).v.z ∧
    wReal3D u sDir ⟨1 + 6 * k.val + 3, by unfold numKinVars3D; omega⟩ = (u k).ω.x ∧
    wReal3D u sDir ⟨1 + 6 * k.val + 4, by unfold numKinVars3D; omega⟩ = (u k).ω.y ∧
    wReal3D u sDir ⟨1 + 6 * k.val + 5, by unfold numKinVars3D; omega⟩ = (u k).ω.z := by
  refine ⟨?_, ?_, ?_, ?_, ?_, ?_⟩
  · unfold wReal3D; dsimp only
    have h0 : 1 + 6 * k.val ≠ 0 := by omega
    have h1 : 1 + 6 * k.val - 1 < 6 * G.blocks.size := by omega
    have h2 : (1 + 6 * k.val - 1) / 6 = k.val := by omega
    have h3 : (1 + 6 * k.val - 1) % 6 = 0 := by omega
    simp only [h0, h1, h2, h3, Fin.eta, ↓reduceIte, ↓reduceDIte]
  · unfold wReal3D; dsimp only
    have h0 : 1 + 6 * k.val + 1 ≠ 0 := by omega
    have h1 : 1 + 6 * k.val + 1 - 1 < 6 * G.blocks.size := by omega
    have h2 : (1 + 6 * k.val + 1 - 1) / 6 = k.val := by omega
    have h3 : (1 + 6 * k.val + 1 - 1) % 6 = 1 := by omega
    simp only [h0, h1, h2, h3, Fin.eta, ↓reduceIte, ↓reduceDIte]
  · unfold wReal3D; dsimp only
    have h0 : 1 + 6 * k.val + 2 ≠ 0 := by omega
    have h1 : 1 + 6 * k.val + 2 - 1 < 6 * G.blocks.size := by omega
    have h2 : (1 + 6 * k.val + 2 - 1) / 6 = k.val := by omega
    have h3 : (1 + 6 * k.val + 2 - 1) % 6 = 2 := by omega
    simp only [h0, h1, h2, h3, Fin.eta, ↓reduceIte, ↓reduceDIte]
  · unfold wReal3D; dsimp only
    have h0 : 1 + 6 * k.val + 3 ≠ 0 := by omega
    have h1 : 1 + 6 * k.val + 3 - 1 < 6 * G.blocks.size := by omega
    have h2 : (1 + 6 * k.val + 3 - 1) / 6 = k.val := by omega
    have h3 : (1 + 6 * k.val + 3 - 1) % 6 = 3 := by omega
    simp only [h0, h1, h2, h3, Fin.eta, ↓reduceIte, ↓reduceDIte]
  · unfold wReal3D; dsimp only
    have h0 : 1 + 6 * k.val + 4 ≠ 0 := by omega
    have h1 : 1 + 6 * k.val + 4 - 1 < 6 * G.blocks.size := by omega
    have h2 : (1 + 6 * k.val + 4 - 1) / 6 = k.val := by omega
    have h3 : (1 + 6 * k.val + 4 - 1) % 6 = 4 := by omega
    simp only [h0, h1, h2, h3, Fin.eta, ↓reduceIte, ↓reduceDIte]
  · unfold wReal3D; dsimp only
    have h0 : 1 + 6 * k.val + 5 ≠ 0 := by omega
    have h1 : 1 + 6 * k.val + 5 - 1 < 6 * G.blocks.size := by omega
    have h2 : (1 + 6 * k.val + 5 - 1) / 6 = k.val := by omega
    have h3 : (1 + 6 * k.val + 5 - 1) % 6 = 5 := by omega
    simp only [h0, h1, h2, h3, Fin.eta, ↓reduceIte, ↓reduceDIte]

private lemma wReal3D_sDir {G : Assembly3DRat} (u : Fin G.blocks.size → Twist3D)
    (sDir : Fin G.joints.size → Fin G.nf → ℝ) (j : Fin G.joints.size) (d : Fin G.nf) :
    wReal3D u sDir ⟨1 + 6 * G.blocks.size + G.nf * j.val + d.val, by
      unfold numKinVars3D
      have h1 : G.nf * (j.val + 1) ≤ G.nf * G.joints.size := Nat.mul_le_mul_left _ j.isLt
      have h2 : G.nf * j.val + d.val < G.nf * (j.val + 1) := by
        rw [Nat.mul_add, Nat.mul_one]; omega
      omega⟩ = sDir j d := by
  unfold wReal3D; dsimp only
  have hne0 : 1 + 6 * G.blocks.size + G.nf * j.val + d.val ≠ 0 := by omega
  have hge : ¬ (1 + 6 * G.blocks.size + G.nf * j.val + d.val - 1 < 6 * G.blocks.size) := by omega
  have hsub : 1 + 6 * G.blocks.size + G.nf * j.val + d.val - 1 - 6 * G.blocks.size =
      G.nf * j.val + d.val := by omega
  have hpos : 0 < G.nf := by omega
  have hdiv : (G.nf * j.val + d.val) / G.nf = j.val := by
    rw [Nat.mul_add_div hpos, Nat.div_eq_of_lt d.isLt, Nat.add_zero]
  have hmod : (G.nf * j.val + d.val) % G.nf = d.val := by
    rw [Nat.mul_add_mod, Nat.mod_eq_of_lt d.isLt]
  simp only [hne0, hge, hsub, hpos, hdiv, hmod, j.isLt, Fin.eta, ↓reduceIte, ↓reduceDIte]

private lemma evalLin_pointVelDot3DLin {G : Assembly3DRat}
    (u : Fin G.blocks.size → Twist3D) (sDir : Fin G.joints.size → Fin G.nf → ℝ)
    (k : Nat) (hk : k < G.blocks.size) (p dir : Vec3Rat) (sgn : ℚ) :
    evalLin (wReal3D u sDir) (pointVelDot3DLin k (G.blocks[k]'hk) p dir sgn) =
      (sgn : ℝ) * (pointVel3D (G.blocks[k]'hk).toReal (u ⟨k, hk⟩) p.toReal).dot dir.toReal := by
  have h0 : 1 + 6 * k < numKinVars3D G := by unfold numKinVars3D; omega
  have h1 : 1 + 6 * k + 1 < numKinVars3D G := by unfold numKinVars3D; omega
  have h2 : 1 + 6 * k + 2 < numKinVars3D G := by unfold numKinVars3D; omega
  have h3 : 1 + 6 * k + 3 < numKinVars3D G := by unfold numKinVars3D; omega
  have h4 : 1 + 6 * k + 4 < numKinVars3D G := by unfold numKinVars3D; omega
  have h5 : 1 + 6 * k + 5 < numKinVars3D G := by unfold numKinVars3D; omega
  obtain ⟨hvx, hvy, hvz, hwx, hwy, hwz⟩ := wReal3D_twist u sDir ⟨k, hk⟩
  dsimp only at hvx hvy hvz hwx hwy hwz
  simp only [pointVelDot3DLin, evalLin, h0, h1, h2, h3, h4, h5, ↓reduceDIte,
    hvx, hvy, hvz, hwx, hwy, hwz]
  unfold pointVel3D Block3DRat.toReal Vec3Rat.toReal Vec3Rat.sub Vec3Rat.cross
    Vec3.dot Vec3.add Vec3.cross Vec3.sub
  dsimp only; push_cast; ring

private lemma evalLin_relPointVelDot3DLin {G : Assembly3DRat} (hG : G.valid = true)
    (u : Fin G.blocks.size → Twist3D) (sDir : Fin G.joints.size → Fin G.nf → ℝ)
    (j : Fin G.joints.size) (p dir : Vec3Rat) :
    evalLin (wReal3D u sDir) (relPointVelDot3DLin G (G.joints[j]) p dir) =
      (relPointVel3D (G.toReal hG).blocks u ((G.toReal hG).joints j) p.toReal).dot dir.toReal := by
  have hterm : ∀ (ob : Option Nat) (sgn : ℚ) (hob : match ob with | none => True | some x => x < G.blocks.size),
      evalLin (wReal3D u sDir)
        (match (generalizing := false) ob with
          | none => []
          | some b => pointVelDot3DLin b (G.blocks.getD b ⟨⟨0,0,0⟩,⟨0,0,0⟩,⟨0,0,0⟩,⟨0,0,0⟩,⟨0,0,0⟩⟩) p dir sgn) =
      (sgn : ℝ) * (match (generalizing := false) optFin3D ob hob with
        | some k => pointVel3D (G.blocks[k]).toReal (u k) p.toReal
        | none => ⟨0, 0, 0⟩).dot dir.toReal := by
    intro ob sgn hob
    cases ob with
    | none => simp [optFin3D, evalLin, Vec3.dot]
    | some b =>
      have hb : b < G.blocks.size := hob
      have hget : G.blocks.getD b ⟨⟨0,0,0⟩,⟨0,0,0⟩,⟨0,0,0⟩,⟨0,0,0⟩,⟨0,0,0⟩⟩ = G.blocks[b]'hb := by
        simp only [Array.getD, hb, ↓reduceDIte]; rfl
      simp only [optFin3D, hget, Fin.getElem_fin]
      exact evalLin_pointVelDot3DLin u sDir b hb p dir sgn
  have hB_pf : match G.joints[j].blockB with | none => True | some x => x < G.blocks.size := by
    have hjt := G.joint_valid hG j
    unfold Joint3DRat.valid at hjt
    simp only [Bool.and_eq_true, beq_iff_eq, decide_eq_true_eq] at hjt
    cases hopt : G.joints[j].blockB with
    | none => trivial
    | some b => have h := hjt.1.1.1.2; rw [hopt] at h; simpa using h
  have hA_pf : match G.joints[j].blockA with | none => True | some x => x < G.blocks.size := by
    have hjt := G.joint_valid hG j
    unfold Joint3DRat.valid at hjt
    simp only [Bool.and_eq_true, beq_iff_eq, decide_eq_true_eq] at hjt
    cases hopt : G.joints[j].blockA with
    | none => trivial
    | some a => have h := hjt.1.1.1.1; rw [hopt] at h; simpa using h
  have h1 := hterm G.joints[j].blockB 1 hB_pf
  have h2 := hterm G.joints[j].blockA (-1) hA_pf
  unfold relPointVelDot3DLin relPointVel3D
  rw [evalLin_append]
  unfold Assembly3DRat.toReal Joint3DRat.toReal
  dsimp only
  have hsub_dot : ∀ (v1 v2 d : Vec3), (v1.sub v2).dot d = v1.dot d - v2.dot d := by
    intro v1 v2 d; simp only [Vec3.sub, Vec3.dot]; ring
  rw [hsub_dot, h1, h2]
  push_cast
  rw [one_mul, neg_one_mul, ← sub_eq_add_neg]
  congr 1
  · cases optFin3D G.joints[j].blockB hB_pf <;> rfl
  · cases optFin3D G.joints[j].blockA hA_pf <;> rfl

lemma evalLin_staticGen3DLin {G : Assembly3DRat} (hG : G.valid = true)
    (lam : ℝ) (r : Fin G.joints.size → JointForce3D G.nv)
    (p : GenIdx3D G.joints.size G.nv G.nf) :
    evalLin (zReal3D lam r) (staticGen3DLin G (genIdxToNat3D p)) =
      staticGen3D (G.toReal hG) r p := by
  cases p with
  | inr u =>
    cases u
    unfold staticGen3DLin genIdxToNat3D staticGen3D
    have h0 : 0 < numStaticVars3D G := by unfold numStaticVars3D; omega
    simp only [Nat.lt_irrefl, ↓reduceDIte, ↓reduceIte, evalLin, h0, zReal3D_zero]
    norm_num
  | inl jp =>
    rcases jp with ⟨j, i | d⟩
    · have hlt : j.val * (G.nv + G.nf) + i.val < G.joints.size * (G.nv + G.nf) := by
        simpa [genIdxToNat3D] using (genIdxToNat3D_lt_left (nj := G.joints.size) (nv := G.nv) (nf := G.nf)
          (Sum.inl (j, Sum.inl i))).mpr rfl
      have hpos : 0 < G.nv + G.nf := by have := i.isLt; omega
      have hdiv : (j.val * (G.nv + G.nf) + i.val) / (G.nv + G.nf) = j.val := by
        rw [Nat.mul_comm, Nat.mul_add_div hpos, Nat.div_eq_of_lt (by omega : i.val < G.nv + G.nf), Nat.add_zero]
      have hmod : (j.val * (G.nv + G.nf) + i.val) % (G.nv + G.nf) = i.val := by
        rw [Nat.mul_comm, Nat.mul_add_mod, Nat.mod_eq_of_lt (by omega : i.val < G.nv + G.nf)]
      unfold staticGen3DLin genIdxToNat3D staticGen3D
      dsimp only
      simp only [hlt, ↓reduceDIte, hdiv, hmod, i.isLt, ↓reduceIte]
      have hs : 2 + (G.nv + 3) * j.val + i.val < numStaticVars3D G := by
        unfold numStaticVars3D
        have h1 : (G.nv + 3) * (j.val + 1) ≤ (G.nv + 3) * G.joints.size := Nat.mul_le_mul_left _ j.isLt
        have h2 : (G.nv + 3) * j.val + i.val < (G.nv + 3) * (j.val + 1) := by rw [Nat.mul_add, Nat.mul_one]; omega
        omega
      simp only [evalLin, hs, ↓reduceDIte, zReal3D_rVert]
      norm_num
    · have hlt : j.val * (G.nv + G.nf) + (G.nv + d.val) < G.joints.size * (G.nv + G.nf) := by
        simpa [genIdxToNat3D] using (genIdxToNat3D_lt_left (nj := G.joints.size) (nv := G.nv) (nf := G.nf)
          (Sum.inl (j, Sum.inr d))).mpr rfl
      have hpos : 0 < G.nv + G.nf := by have := d.isLt; omega
      have hdiv : (j.val * (G.nv + G.nf) + (G.nv + d.val)) / (G.nv + G.nf) = j.val := by
        rw [Nat.mul_comm, Nat.mul_add_div hpos, Nat.div_eq_of_lt (by omega : G.nv + d.val < G.nv + G.nf), Nat.add_zero]
      have hmod : (j.val * (G.nv + G.nf) + (G.nv + d.val)) % (G.nv + G.nf) = G.nv + d.val := by
        rw [Nat.mul_comm, Nat.mul_add_mod, Nat.mod_eq_of_lt (by omega : G.nv + d.val < G.nv + G.nf)]
      have hnlt : ¬ (G.nv + d.val < G.nv) := by omega
      have hdiff : G.nv + d.val - G.nv = d.val := by omega
      have hjt := G.joint_valid hG j
      have hf : (G.joints[j]).tangDirs.size = G.nf := by
        unfold Joint3DRat.valid at hjt
        simp only [Bool.and_eq_true, beq_iff_eq, decide_eq_true_eq] at hjt
        exact hjt.1.2
      have hdl : d.val < (G.joints[j.val]).tangDirs.size := by
        simp only [Fin.getElem_fin] at hf; omega
      have hget : (G.joints[j.val]).tangDirs.getD d.val ⟨0, 0, 0⟩ = (G.joints[j.val]).tangDirs[d.val]'hdl := by
        simp only [Array.getD, hdl, ↓reduceDIte]; rfl
      unfold staticGen3DLin genIdxToNat3D staticGen3D
      dsimp only
      simp only [hlt, ↓reduceDIte, hdiv, hmod, hnlt, hdiff, ↓reduceIte]
      rw [evalLin_append, evalLin_map_single, list_sum_finRange_eq_finset_sum_3d]
      have hsum_norm : (∑ i : Fin G.nv,
          if h : 2 + (G.nv + 3) * j.val + i.val < numStaticVars3D G then
            ((G.joints[j.val]).mu : ℝ) * zReal3D lam r ⟨2 + (G.nv + 3) * j.val + i.val, h⟩
          else 0) = ((G.joints[j]).mu : ℝ) * (r j).normal := by
        unfold JointForce3D.normal
        rw [Finset.mul_sum]
        apply Finset.sum_congr rfl; intro i _
        have hs : 2 + (G.nv + 3) * j.val + i.val < numStaticVars3D G := by
          unfold numStaticVars3D
          have h1 : (G.nv + 3) * (j.val + 1) ≤ (G.nv + 3) * G.joints.size := Nat.mul_le_mul_left _ j.isLt
          have h2 : (G.nv + 3) * j.val + i.val < (G.nv + 3) * (j.val + 1) := by rw [Nat.mul_add, Nat.mul_one]; omega
          omega
        simp only [hs, ↓reduceDIte, zReal3D_rVert, Fin.getElem_fin]
      have hs0 : 2 + (G.nv + 3) * j.val + G.nv < numStaticVars3D G := by
        unfold numStaticVars3D
        have h1 : (G.nv + 3) * (j.val + 1) ≤ (G.nv + 3) * G.joints.size := Nat.mul_le_mul_left _ j.isLt
        have h2 : (G.nv + 3) * j.val + G.nv < (G.nv + 3) * (j.val + 1) := by rw [Nat.mul_add, Nat.mul_one]; omega
        omega
      have hs1 : 2 + (G.nv + 3) * j.val + G.nv + 1 < numStaticVars3D G := by
        unfold numStaticVars3D
        have h1 : (G.nv + 3) * (j.val + 1) ≤ (G.nv + 3) * G.joints.size := Nat.mul_le_mul_left _ j.isLt
        have h2 : (G.nv + 3) * j.val + G.nv + 1 < (G.nv + 3) * (j.val + 1) := by rw [Nat.mul_add, Nat.mul_one]; omega
        omega
      have hs2 : 2 + (G.nv + 3) * j.val + G.nv + 2 < numStaticVars3D G := by
        unfold numStaticVars3D
        have h1 : (G.nv + 3) * (j.val + 1) ≤ (G.nv + 3) * G.joints.size := Nat.mul_le_mul_left _ j.isLt
        have h2 : (G.nv + 3) * j.val + G.nv + 2 < (G.nv + 3) * (j.val + 1) := by rw [Nat.mul_add, Nat.mul_one]; omega
        omega
      rw [hsum_norm]
      simp only [evalLin, hs0, hs1, hs2, ↓reduceDIte, zReal3D_shearX, zReal3D_shearY, zReal3D_shearZ, hget]
      unfold yieldSlack3D Assembly3DRat.toReal Joint3DRat.toReal Vec3Rat.toReal Vec3.dot
      dsimp only; simp only [Fin.getElem_fin]; ring

lemma evalLin_kinGen3DLin {G : Assembly3DRat} (hG : G.valid = true)
    (u : Fin G.blocks.size → Twist3D) (sDir : Fin G.joints.size → Fin G.nf → ℝ)
    (q : GenIdx3D G.joints.size G.nv G.nf) :
    evalLin (wReal3D u sDir) (kinGen3DLin G (genIdxToNat3D q)) =
      kinGen3D (G.toReal hG) u sDir q := by
  cases q with
  | inr u0 =>
    cases u0
    unfold kinGen3DLin genIdxToNat3D kinGen3D
    have h0 : 0 < numKinVars3D G := by unfold numKinVars3D; omega
    simp only [Nat.lt_irrefl, ↓reduceDIte, ↓reduceIte, evalLin, h0, wReal3D_zero]
    norm_num
  | inl jq =>
    rcases jq with ⟨j, i | d⟩
    · have hlt : j.val * (G.nv + G.nf) + i.val < G.joints.size * (G.nv + G.nf) := by
        simpa [genIdxToNat3D] using (genIdxToNat3D_lt_left (nj := G.joints.size) (nv := G.nv) (nf := G.nf)
          (Sum.inl (j, Sum.inl i))).mpr rfl
      have hpos : 0 < G.nv + G.nf := by have := i.isLt; omega
      have hdiv : (j.val * (G.nv + G.nf) + i.val) / (G.nv + G.nf) = j.val := by
        rw [Nat.mul_comm, Nat.mul_add_div hpos, Nat.div_eq_of_lt (by omega : i.val < G.nv + G.nf), Nat.add_zero]
      have hmod : (j.val * (G.nv + G.nf) + i.val) % (G.nv + G.nf) = i.val := by
        rw [Nat.mul_comm, Nat.mul_add_mod, Nat.mod_eq_of_lt (by omega : i.val < G.nv + G.nf)]
      have hjt := G.joint_valid hG j
      have hv : (G.joints[j]).verts.size = G.nv := by
        unfold Joint3DRat.valid at hjt
        simp only [Bool.and_eq_true, beq_iff_eq, decide_eq_true_eq] at hjt
        exact hjt.1.1.2
      have hil : i.val < (G.joints[j.val]).verts.size := by
        simp only [Fin.getElem_fin] at hv; omega
      have hget : (G.joints[j.val]).verts.getD i.val ⟨0, 0, 0⟩ = (G.joints[j.val]).verts[i.val]'hil := by
        simp only [Array.getD, hil, ↓reduceDIte]; rfl
      unfold kinGen3DLin genIdxToNat3D kinGen3D
      dsimp only
      simp only [hlt, ↓reduceDIte, hdiv, hmod, i.isLt, ↓reduceIte, hget]
      have hrel := evalLin_relPointVelDot3DLin hG u sDir j ((G.joints[j.val]).verts[i.val]'hil) (G.joints[j.val]).n
      simp only [Fin.getElem_fin] at hrel
      rw [hrel]
      unfold gap3D Assembly3DRat.toReal Joint3DRat.toReal
      dsimp only; simp only [Fin.getElem_fin]
    · have hlt : j.val * (G.nv + G.nf) + (G.nv + d.val) < G.joints.size * (G.nv + G.nf) := by
        simpa [genIdxToNat3D] using (genIdxToNat3D_lt_left (nj := G.joints.size) (nv := G.nv) (nf := G.nf)
          (Sum.inl (j, Sum.inr d))).mpr rfl
      have hpos : 0 < G.nv + G.nf := by have := d.isLt; omega
      have hdiv : (j.val * (G.nv + G.nf) + (G.nv + d.val)) / (G.nv + G.nf) = j.val := by
        rw [Nat.mul_comm, Nat.mul_add_div hpos, Nat.div_eq_of_lt (by omega : G.nv + d.val < G.nv + G.nf), Nat.add_zero]
      have hmod : (j.val * (G.nv + G.nf) + (G.nv + d.val)) % (G.nv + G.nf) = G.nv + d.val := by
        rw [Nat.mul_comm, Nat.mul_add_mod, Nat.mod_eq_of_lt (by omega : G.nv + d.val < G.nv + G.nf)]
      have hnlt : ¬ (G.nv + d.val < G.nv) := by omega
      have hdiff : G.nv + d.val - G.nv = d.val := by omega
      unfold kinGen3DLin genIdxToNat3D kinGen3D
      dsimp only
      simp only [hlt, ↓reduceDIte, hdiv, hmod, hnlt, hdiff, ↓reduceIte]
      have hk : 1 + 6 * G.blocks.size + G.nf * j.val + d.val < numKinVars3D G := by
        unfold numKinVars3D
        have h1 : G.nf * (j.val + 1) ≤ G.nf * G.joints.size := Nat.mul_le_mul_left _ j.isLt
        have h2 : G.nf * j.val + d.val < G.nf * (j.val + 1) := by rw [Nat.mul_add, Nat.mul_one]; omega
        omega
      simp only [evalLin, hk, ↓reduceDIte, wReal3D_sDir]
      norm_num

private lemma blockSign3D_toReal {G : Assembly3DRat} (hG : G.valid = true)
    (j : Fin G.joints.size) (k : Fin G.blocks.size) :
    blockSign3D ((G.toReal hG).joints j) k =
      ((if (G.joints[j]).blockB == some k.val then (1 : ℚ) else 0) -
       (if (G.joints[j]).blockA == some k.val then (1 : ℚ) else 0) : ℚ) := by
  unfold blockSign3D Assembly3DRat.toReal Joint3DRat.toReal
  dsimp only
  simp only [optFin3D_eq_some, Fin.getElem_fin]
  by_cases hB : (G.joints[j.val]).blockB = some k.val <;>
    by_cases hA : (G.joints[j.val]).blockA = some k.val
  · simp [hB, hA]
  · simp [hB, hA]
  · simp [hB, hA]
  · simp [hB, hA]

lemma evalLin_eqRes3DLin {G : Assembly3DRat} (hG : G.valid = true)
    (lam : ℝ) (r : Fin G.joints.size → JointForce3D G.nv)
    (hstat : StaticallyAdmissible3D (G.toReal hG) lam r)
    (e : Nat) (he : e < 6 * G.blocks.size + G.joints.size) :
    evalLin (zReal3D lam r) (eqRes3DLin G e) = 0 := by
  unfold eqRes3DLin
  by_cases h1 : e < 6 * G.blocks.size
  · simp only [h1, ↓reduceDIte]
    have hklt : e / 6 < G.blocks.size := by omega
    let k : Fin G.blocks.size := ⟨e / 6, hklt⟩
    rw [evalLin_append, evalLin_flatMap, list_sum_finRange_eq_finset_sum_3d]
    have h0 : 0 < numStaticVars3D G := by unfold numStaticVars3D; omega
    have h1s : 1 < numStaticVars3D G := by unfold numStaticVars3D; omega
    have hF0 := hstat.eqF k
    have hM0 := hstat.eqM k
    have hFx : (eqForceRes3D (G.toReal hG) lam r k).x = 0 := congrArg Vec3.x hF0
    have hFy : (eqForceRes3D (G.toReal hG) lam r k).y = 0 := congrArg Vec3.y hF0
    have hFz : (eqForceRes3D (G.toReal hG) lam r k).z = 0 := congrArg Vec3.z hF0
    have hMx : (eqMomentRes3D (G.toReal hG) lam r k).x = 0 := congrArg Vec3.x hM0
    have hMy : (eqMomentRes3D (G.toReal hG) lam r k).y = 0 := congrArg Vec3.y hM0
    have hMz : (eqMomentRes3D (G.toReal hG) lam r k).z = 0 := congrArg Vec3.z hM0
    have hmod : e % 6 = 0 ∨ e % 6 = 1 ∨ e % 6 = 2 ∨ e % 6 = 3 ∨ e % 6 = 4 ∨ e % 6 = 5 := by omega
    have hbounds : ∀ j : Fin G.joints.size,
        (∀ i : Fin G.nv, 2 + (G.nv + 3) * j.val + i.val < numStaticVars3D G) ∧
        (2 + (G.nv + 3) * j.val + G.nv < numStaticVars3D G) ∧
        (2 + (G.nv + 3) * j.val + G.nv + 1 < numStaticVars3D G) ∧
        (2 + (G.nv + 3) * j.val + G.nv + 2 < numStaticVars3D G) := by
      intro j
      have hj1 : (G.nv + 3) * (j.val + 1) ≤ (G.nv + 3) * G.joints.size := Nat.mul_le_mul_left _ j.isLt
      have hj2 : (G.nv + 3) * (j.val + 1) = (G.nv + 3) * j.val + (G.nv + 3) := by rw [Nat.mul_add, Nat.mul_one]
      refine ⟨fun i => by unfold numStaticVars3D; omega, by unfold numStaticVars3D; omega,
        by unfold numStaticVars3D; omega, by unfold numStaticVars3D; omega⟩
    rcases hmod with hm | hm | hm | hm | hm | hm
    · -- comp = 0 (Fx)
      simp only [hm, evalLin, h0, h1s, ↓reduceDIte, zReal3D_zero, zReal3D_one]
      have hsum : (∑ j : Fin G.joints.size,
          evalLin (zReal3D lam r) (jointEq3DContrib G.nv (G.blocks[e / 6]'hklt) (e / 6) j.val (G.joints[j]) 0)) =
          ∑ j : Fin G.joints.size, (jointForceOn3D ((G.toReal hG).joints j) (r j) k).x := by
        apply Finset.sum_congr rfl; intro j _
        obtain ⟨hi_lt, hs0, _, _⟩ := hbounds j
        simp only [jointEq3DContrib]
        rw [evalLin_append, evalLin_map_single, list_sum_finRange_eq_finset_sum_3d]
        simp only [evalLin, hs0, ↓reduceDIte, zReal3D_shearX]
        have hvn : (∑ i : Fin G.nv,
            if h : 2 + (G.nv + 3) * j.val + i.val < numStaticVars3D G then
              (((if (G.joints[j]).blockB == some (e / 6) then (1 : ℚ) else 0) -
                (if (G.joints[j]).blockA == some (e / 6) then (1 : ℚ) else 0)) * (G.joints[j]).n.x : ℚ) *
                zReal3D lam r ⟨2 + (G.nv + 3) * j.val + i.val, h⟩
            else 0) =
            blockSign3D ((G.toReal hG).joints j) k * (r j).normal * ((G.toReal hG).joints j).n.x := by
          unfold JointForce3D.normal
          rw [Finset.mul_sum, Finset.sum_mul]
          apply Finset.sum_congr rfl; intro i _
          simp only [hi_lt i, ↓reduceDIte, zReal3D_rVert]
          have hbs := blockSign3D_toReal hG j k
          dsimp only [k] at hbs
          rw [hbs]; unfold Assembly3DRat.toReal Joint3DRat.toReal Vec3Rat.toReal; dsimp only; push_cast; ring
        rw [hvn]
        have hbs := blockSign3D_toReal hG j k; dsimp only [k] at hbs
        unfold jointForceOn3D Vec3.add Vec3.scale; dsimp only; rw [hbs]; ring
      rw [hsum]
      unfold eqForceRes3D at hFx; dsimp only at hFx
      have hf0 : ((G.toReal hG).blocks k).f0.x = ((G.blocks[e / 6]'hklt).f0.x : ℝ) := rfl
      have hf1 : ((G.toReal hG).blocks k).f1.x = ((G.blocks[e / 6]'hklt).f1.x : ℝ) := rfl
      rw [hf0, hf1] at hFx; linarith
    · -- comp = 1 (Fy)
      simp only [hm, evalLin, h0, h1s, ↓reduceDIte, zReal3D_zero, zReal3D_one]
      have hsum : (∑ j : Fin G.joints.size,
          evalLin (zReal3D lam r) (jointEq3DContrib G.nv (G.blocks[e / 6]'hklt) (e / 6) j.val (G.joints[j]) 1)) =
          ∑ j : Fin G.joints.size, (jointForceOn3D ((G.toReal hG).joints j) (r j) k).y := by
        apply Finset.sum_congr rfl; intro j _
        obtain ⟨hi_lt, _, hs1, _⟩ := hbounds j
        simp only [jointEq3DContrib]
        rw [evalLin_append, evalLin_map_single, list_sum_finRange_eq_finset_sum_3d]
        simp only [evalLin, hs1, ↓reduceDIte, zReal3D_shearY]
        have hvn : (∑ i : Fin G.nv,
            if h : 2 + (G.nv + 3) * j.val + i.val < numStaticVars3D G then
              (((if (G.joints[j]).blockB == some (e / 6) then (1 : ℚ) else 0) -
                (if (G.joints[j]).blockA == some (e / 6) then (1 : ℚ) else 0)) * (G.joints[j]).n.y : ℚ) *
                zReal3D lam r ⟨2 + (G.nv + 3) * j.val + i.val, h⟩
            else 0) =
            blockSign3D ((G.toReal hG).joints j) k * (r j).normal * ((G.toReal hG).joints j).n.y := by
          unfold JointForce3D.normal
          rw [Finset.mul_sum, Finset.sum_mul]
          apply Finset.sum_congr rfl; intro i _
          simp only [hi_lt i, ↓reduceDIte, zReal3D_rVert]
          have hbs := blockSign3D_toReal hG j k; dsimp only [k] at hbs
          rw [hbs]; unfold Assembly3DRat.toReal Joint3DRat.toReal Vec3Rat.toReal; dsimp only; push_cast; ring
        rw [hvn]
        have hbs := blockSign3D_toReal hG j k; dsimp only [k] at hbs
        unfold jointForceOn3D Vec3.add Vec3.scale; dsimp only; rw [hbs]; ring
      rw [hsum]
      unfold eqForceRes3D at hFy; dsimp only at hFy
      have hf0 : ((G.toReal hG).blocks k).f0.y = ((G.blocks[e / 6]'hklt).f0.y : ℝ) := rfl
      have hf1 : ((G.toReal hG).blocks k).f1.y = ((G.blocks[e / 6]'hklt).f1.y : ℝ) := rfl
      rw [hf0, hf1] at hFy; linarith
    · -- comp = 2 (Fz)
      simp only [hm, evalLin, h0, h1s, ↓reduceDIte, zReal3D_zero, zReal3D_one]
      have hsum : (∑ j : Fin G.joints.size,
          evalLin (zReal3D lam r) (jointEq3DContrib G.nv (G.blocks[e / 6]'hklt) (e / 6) j.val (G.joints[j]) 2)) =
          ∑ j : Fin G.joints.size, (jointForceOn3D ((G.toReal hG).joints j) (r j) k).z := by
        apply Finset.sum_congr rfl; intro j _
        obtain ⟨hi_lt, _, _, hs2⟩ := hbounds j
        simp only [jointEq3DContrib]
        rw [evalLin_append, evalLin_map_single, list_sum_finRange_eq_finset_sum_3d]
        simp only [evalLin, hs2, ↓reduceDIte, zReal3D_shearZ]
        have hvn : (∑ i : Fin G.nv,
            if h : 2 + (G.nv + 3) * j.val + i.val < numStaticVars3D G then
              (((if (G.joints[j]).blockB == some (e / 6) then (1 : ℚ) else 0) -
                (if (G.joints[j]).blockA == some (e / 6) then (1 : ℚ) else 0)) * (G.joints[j]).n.z : ℚ) *
                zReal3D lam r ⟨2 + (G.nv + 3) * j.val + i.val, h⟩
            else 0) =
            blockSign3D ((G.toReal hG).joints j) k * (r j).normal * ((G.toReal hG).joints j).n.z := by
          unfold JointForce3D.normal
          rw [Finset.mul_sum, Finset.sum_mul]
          apply Finset.sum_congr rfl; intro i _
          simp only [hi_lt i, ↓reduceDIte, zReal3D_rVert]
          have hbs := blockSign3D_toReal hG j k; dsimp only [k] at hbs
          rw [hbs]; unfold Assembly3DRat.toReal Joint3DRat.toReal Vec3Rat.toReal; dsimp only; push_cast; ring
        rw [hvn]
        have hbs := blockSign3D_toReal hG j k; dsimp only [k] at hbs
        unfold jointForceOn3D Vec3.add Vec3.scale; dsimp only; rw [hbs]; ring
      rw [hsum]
      unfold eqForceRes3D at hFz; dsimp only at hFz
      have hf0 : ((G.toReal hG).blocks k).f0.z = ((G.blocks[e / 6]'hklt).f0.z : ℝ) := rfl
      have hf1 : ((G.toReal hG).blocks k).f1.z = ((G.blocks[e / 6]'hklt).f1.z : ℝ) := rfl
      rw [hf0, hf1] at hFz; linarith
    · -- comp = 3 (Mx)
      simp only [hm, evalLin, h0, h1s, ↓reduceDIte, zReal3D_zero, zReal3D_one]
      have hsum : (∑ j : Fin G.joints.size,
          evalLin (zReal3D lam r) (jointEq3DContrib G.nv (G.blocks[e / 6]'hklt) (e / 6) j.val (G.joints[j]) 3)) =
          ∑ j : Fin G.joints.size, (jointMomentOn3D ((G.toReal hG).blocks k) ((G.toReal hG).joints j) (r j) k).x := by
        apply Finset.sum_congr rfl; intro j _
        obtain ⟨hi_lt, _, hs1, hs2⟩ := hbounds j
        have hjt := G.joint_valid hG j
        have hv : (G.joints[j]).verts.size = G.nv := by
          unfold Joint3DRat.valid at hjt; simp only [Bool.and_eq_true, beq_iff_eq, decide_eq_true_eq] at hjt
          exact hjt.1.1.2
        simp only [jointEq3DContrib]
        rw [evalLin_append, evalLin_map_single, list_sum_finRange_eq_finset_sum_3d]
        simp only [evalLin, hs1, hs2, ↓reduceDIte, zReal3D_shearY, zReal3D_shearZ]
        have hbs := blockSign3D_toReal hG j k; dsimp only [k] at hbs
        unfold jointMomentOn3D Vec3.add Vec3.scale Vec3.cross Vec3.sub
        dsimp only
        have hvn : (∑ i : Fin G.nv,
            if h : 2 + (G.nv + 3) * j.val + i.val < numStaticVars3D G then
              ((((if (G.joints[j]).blockB == some (e / 6) then (1 : ℚ) else 0) -
                 (if (G.joints[j]).blockA == some (e / 6) then (1 : ℚ) else 0)) *
                ((((G.joints[j]).verts.getD i.val ⟨0, 0, 0⟩).sub (G.blocks[e / 6]'hklt).c).cross (G.joints[j]).n).x : ℚ) : ℝ) *
                zReal3D lam r ⟨2 + (G.nv + 3) * j.val + i.val, h⟩
            else 0) =
            ∑ i : Fin G.nv, blockSign3D ((G.toReal hG).joints j) k * (r j).rVert i *
              ((((G.toReal hG).joints j).verts i).sub ((G.toReal hG).blocks k).c |>.cross ((G.toReal hG).joints j).n).x := by
          apply Finset.sum_congr rfl; intro i _
          have hil : i.val < (G.joints[j.val]).verts.size := by simp only [Fin.getElem_fin] at hv; omega
          have hget : (G.joints[j.val]).verts.getD i.val ⟨0, 0, 0⟩ = (G.joints[j.val]).verts[i.val]'hil := by
            simp only [Array.getD, hil, ↓reduceDIte]; rfl
          simp only [hi_lt i, ↓reduceDIte, zReal3D_rVert, Fin.getElem_fin, hget]
          rw [hbs]
          unfold Assembly3DRat.toReal Block3DRat.toReal Joint3DRat.toReal Vec3Rat.toReal Vec3Rat.sub Vec3Rat.cross Vec3.sub Vec3.cross
          dsimp only [k]; simp only [Fin.getElem_fin]; push_cast; ring
        rw [hvn]
        congr 1
        rw [hbs]
        unfold Assembly3DRat.toReal Block3DRat.toReal Joint3DRat.toReal Vec3Rat.toReal Vec3Rat.sub
        dsimp only [k]; simp only [Fin.getElem_fin]; push_cast; ring
      rw [hsum]
      unfold eqMomentRes3D at hMx; dsimp only at hMx
      have hm0 : ((G.toReal hG).blocks k).m0.x = ((G.blocks[e / 6]'hklt).m0.x : ℝ) := rfl
      have hm1 : ((G.toReal hG).blocks k).m1.x = ((G.blocks[e / 6]'hklt).m1.x : ℝ) := rfl
      rw [hm0, hm1] at hMx; linarith
    · -- comp = 4 (My)
      simp only [hm, evalLin, h0, h1s, ↓reduceDIte, zReal3D_zero, zReal3D_one]
      have hsum : (∑ j : Fin G.joints.size,
          evalLin (zReal3D lam r) (jointEq3DContrib G.nv (G.blocks[e / 6]'hklt) (e / 6) j.val (G.joints[j]) 4)) =
          ∑ j : Fin G.joints.size, (jointMomentOn3D ((G.toReal hG).blocks k) ((G.toReal hG).joints j) (r j) k).y := by
        apply Finset.sum_congr rfl; intro j _
        obtain ⟨hi_lt, hs0, _, hs2⟩ := hbounds j
        have hjt := G.joint_valid hG j
        have hv : (G.joints[j]).verts.size = G.nv := by
          unfold Joint3DRat.valid at hjt; simp only [Bool.and_eq_true, beq_iff_eq, decide_eq_true_eq] at hjt
          exact hjt.1.1.2
        simp only [jointEq3DContrib]
        rw [evalLin_append, evalLin_map_single, list_sum_finRange_eq_finset_sum_3d]
        simp only [evalLin, hs0, hs2, ↓reduceDIte, zReal3D_shearX, zReal3D_shearZ]
        have hbs := blockSign3D_toReal hG j k; dsimp only [k] at hbs
        unfold jointMomentOn3D Vec3.add Vec3.scale Vec3.cross Vec3.sub
        dsimp only
        have hvn : (∑ i : Fin G.nv,
            if h : 2 + (G.nv + 3) * j.val + i.val < numStaticVars3D G then
              ((((if (G.joints[j]).blockB == some (e / 6) then (1 : ℚ) else 0) -
                 (if (G.joints[j]).blockA == some (e / 6) then (1 : ℚ) else 0)) *
                ((((G.joints[j]).verts.getD i.val ⟨0, 0, 0⟩).sub (G.blocks[e / 6]'hklt).c).cross (G.joints[j]).n).y : ℚ) : ℝ) *
                zReal3D lam r ⟨2 + (G.nv + 3) * j.val + i.val, h⟩
            else 0) =
            ∑ i : Fin G.nv, blockSign3D ((G.toReal hG).joints j) k * (r j).rVert i *
              ((((G.toReal hG).joints j).verts i).sub ((G.toReal hG).blocks k).c |>.cross ((G.toReal hG).joints j).n).y := by
          apply Finset.sum_congr rfl; intro i _
          have hil : i.val < (G.joints[j.val]).verts.size := by simp only [Fin.getElem_fin] at hv; omega
          have hget : (G.joints[j.val]).verts.getD i.val ⟨0, 0, 0⟩ = (G.joints[j.val]).verts[i.val]'hil := by
            simp only [Array.getD, hil, ↓reduceDIte]; rfl
          simp only [hi_lt i, ↓reduceDIte, zReal3D_rVert, Fin.getElem_fin, hget]
          rw [hbs]
          unfold Assembly3DRat.toReal Block3DRat.toReal Joint3DRat.toReal Vec3Rat.toReal Vec3Rat.sub Vec3Rat.cross Vec3.sub Vec3.cross
          dsimp only [k]; simp only [Fin.getElem_fin]; push_cast; ring
        rw [hvn]
        congr 1
        rw [hbs]
        unfold Assembly3DRat.toReal Block3DRat.toReal Joint3DRat.toReal Vec3Rat.toReal Vec3Rat.sub
        dsimp only [k]; simp only [Fin.getElem_fin]; push_cast; ring
      rw [hsum]
      unfold eqMomentRes3D at hMy; dsimp only at hMy
      have hm0 : ((G.toReal hG).blocks k).m0.y = ((G.blocks[e / 6]'hklt).m0.y : ℝ) := rfl
      have hm1 : ((G.toReal hG).blocks k).m1.y = ((G.blocks[e / 6]'hklt).m1.y : ℝ) := rfl
      rw [hm0, hm1] at hMy; linarith
    · -- comp = 5 (Mz)
      simp only [hm, evalLin, h0, h1s, ↓reduceDIte, zReal3D_zero, zReal3D_one]
      have hsum : (∑ j : Fin G.joints.size,
          evalLin (zReal3D lam r) (jointEq3DContrib G.nv (G.blocks[e / 6]'hklt) (e / 6) j.val (G.joints[j]) 5)) =
          ∑ j : Fin G.joints.size, (jointMomentOn3D ((G.toReal hG).blocks k) ((G.toReal hG).joints j) (r j) k).z := by
        apply Finset.sum_congr rfl; intro j _
        obtain ⟨hi_lt, hs0, hs1, _⟩ := hbounds j
        have hjt := G.joint_valid hG j
        have hv : (G.joints[j]).verts.size = G.nv := by
          unfold Joint3DRat.valid at hjt; simp only [Bool.and_eq_true, beq_iff_eq, decide_eq_true_eq] at hjt
          exact hjt.1.1.2
        simp only [jointEq3DContrib]
        rw [evalLin_append, evalLin_map_single, list_sum_finRange_eq_finset_sum_3d]
        simp only [evalLin, hs0, hs1, ↓reduceDIte, zReal3D_shearX, zReal3D_shearY]
        have hbs := blockSign3D_toReal hG j k; dsimp only [k] at hbs
        unfold jointMomentOn3D Vec3.add Vec3.scale Vec3.cross Vec3.sub
        dsimp only
        have hvn : (∑ i : Fin G.nv,
            if h : 2 + (G.nv + 3) * j.val + i.val < numStaticVars3D G then
              ((((if (G.joints[j]).blockB == some (e / 6) then (1 : ℚ) else 0) -
                 (if (G.joints[j]).blockA == some (e / 6) then (1 : ℚ) else 0)) *
                ((((G.joints[j]).verts.getD i.val ⟨0, 0, 0⟩).sub (G.blocks[e / 6]'hklt).c).cross (G.joints[j]).n).z : ℚ) : ℝ) *
                zReal3D lam r ⟨2 + (G.nv + 3) * j.val + i.val, h⟩
            else 0) =
            ∑ i : Fin G.nv, blockSign3D ((G.toReal hG).joints j) k * (r j).rVert i *
              ((((G.toReal hG).joints j).verts i).sub ((G.toReal hG).blocks k).c |>.cross ((G.toReal hG).joints j).n).z := by
          apply Finset.sum_congr rfl; intro i _
          have hil : i.val < (G.joints[j.val]).verts.size := by simp only [Fin.getElem_fin] at hv; omega
          have hget : (G.joints[j.val]).verts.getD i.val ⟨0, 0, 0⟩ = (G.joints[j.val]).verts[i.val]'hil := by
            simp only [Array.getD, hil, ↓reduceDIte]; rfl
          simp only [hi_lt i, ↓reduceDIte, zReal3D_rVert, Fin.getElem_fin, hget]
          rw [hbs]
          unfold Assembly3DRat.toReal Block3DRat.toReal Joint3DRat.toReal Vec3Rat.toReal Vec3Rat.sub Vec3Rat.cross Vec3.sub Vec3.cross
          dsimp only [k]; simp only [Fin.getElem_fin]; push_cast; ring
        rw [hvn]
        congr 1
        rw [hbs]
        unfold Assembly3DRat.toReal Block3DRat.toReal Joint3DRat.toReal Vec3Rat.toReal Vec3Rat.sub
        dsimp only [k]; simp only [Fin.getElem_fin]; push_cast; ring
      rw [hsum]
      unfold eqMomentRes3D at hMz; dsimp only at hMz
      have hm0 : ((G.toReal hG).blocks k).m0.z = ((G.blocks[e / 6]'hklt).m0.z : ℝ) := rfl
      have hm1 : ((G.toReal hG).blocks k).m1.z = ((G.blocks[e / 6]'hklt).m1.z : ℝ) := rfl
      rw [hm0, hm1] at hMz; linarith
  · have h2 : e - 6 * G.blocks.size < G.joints.size := by omega
    simp only [h1, h2, ↓reduceDIte]
    let j : Fin G.joints.size := ⟨e - 6 * G.blocks.size, h2⟩
    have hj1 : (G.nv + 3) * (j.val + 1) ≤ (G.nv + 3) * G.joints.size := Nat.mul_le_mul_left _ j.isLt
    have hj2 : (G.nv + 3) * (j.val + 1) = (G.nv + 3) * j.val + (G.nv + 3) := by rw [Nat.mul_add, Nat.mul_one]
    have hs0 : 2 + (G.nv + 3) * j.val + G.nv < numStaticVars3D G := by unfold numStaticVars3D; omega
    have hs1 : 2 + (G.nv + 3) * j.val + G.nv + 1 < numStaticVars3D G := by unfold numStaticVars3D; omega
    have hs2 : 2 + (G.nv + 3) * j.val + G.nv + 2 < numStaticVars3D G := by unfold numStaticVars3D; omega
    have htan := hstat.shear_tangent j
    have hx := zReal3D_shearX lam r j
    have hy := zReal3D_shearY lam r j
    have hz := zReal3D_shearZ lam r j
    unfold Assembly3DRat.toReal Joint3DRat.toReal Vec3Rat.toReal Vec3.dot at htan
    dsimp only [j] at hs0 hs1 hs2 hx hy hz htan ⊢
    simp only [evalLin, hs0, hs1, hs2, ↓reduceDIte, hx, hy, hz]
    simp only [Fin.getElem_fin] at htan
    linarith

lemma evalLin_kinEq3DLin {G : Assembly3DRat} (hG : G.valid = true)
    (u : Fin G.blocks.size → Twist3D) (sDir : Fin G.joints.size → Fin G.nf → ℝ)
    (hk : KinematicallyAdmissible3D (G.toReal hG) u sDir)
    (t : Nat) (ht : t < 1 + 2 * G.joints.size) :
    evalLin (wReal3D u sDir) (kinEq3DLin G t) = 0 := by
  unfold kinEq3DLin
  by_cases ht0 : t = 0
  · simp only [ht0, ↓reduceIte]
    rw [evalLin_append, evalLin_flatMap, list_sum_finRange_eq_finset_sum_3d]
    have h0 : 0 < numKinVars3D G := by unfold numKinVars3D; omega
    have hhead : evalLin (wReal3D u sDir) [(0, -1)] = -1 := by
      simp [evalLin, h0, wReal3D_zero]
    have hsum : (∑ k : Fin G.blocks.size,
        evalLin (wReal3D u sDir)
          [(1 + 6 * k.val, (G.blocks[k]).f1.x),
           (1 + 6 * k.val + 1, (G.blocks[k]).f1.y),
           (1 + 6 * k.val + 2, (G.blocks[k]).f1.z),
           (1 + 6 * k.val + 3, (G.blocks[k]).m1.x),
           (1 + 6 * k.val + 4, (G.blocks[k]).m1.y),
           (1 + 6 * k.val + 5, (G.blocks[k]).m1.z)]) = livePower3D (G.toReal hG) u := by
      unfold livePower3D
      apply Finset.sum_congr rfl; intro k _
      have hk0 : 1 + 6 * k.val < numKinVars3D G := by unfold numKinVars3D; omega
      have hk1 : 1 + 6 * k.val + 1 < numKinVars3D G := by unfold numKinVars3D; omega
      have hk2 : 1 + 6 * k.val + 2 < numKinVars3D G := by unfold numKinVars3D; omega
      have hk3 : 1 + 6 * k.val + 3 < numKinVars3D G := by unfold numKinVars3D; omega
      have hk4 : 1 + 6 * k.val + 4 < numKinVars3D G := by unfold numKinVars3D; omega
      have hk5 : 1 + 6 * k.val + 5 < numKinVars3D G := by unfold numKinVars3D; omega
      obtain ⟨hvx, hvy, hvz, hwx, hwy, hwz⟩ := wReal3D_twist u sDir k
      simp only [evalLin, hk0, hk1, hk2, hk3, hk4, hk5, ↓reduceDIte,
        hvx, hvy, hvz, hwx, hwy, hwz, Assembly3DRat.toReal, Block3DRat.toReal, Vec3Rat.toReal, Vec3.dot]
      ring
    rw [hhead, hsum, hk.live_norm]; ring
  · have hlt : (t - 1) / 2 < G.joints.size := by omega
    simp only [ht0, ↓reduceIte, hlt, ↓reduceDIte]
    let j : Fin G.joints.size := ⟨(t - 1) / 2, hlt⟩
    let dir : Vec3Rat := if (t - 1) % 2 = 0 then (G.joints[j]).n.tang1 else (G.joints[j]).n.tang2
    have hdir_orth : dir.toReal.dot ((G.toReal hG).joints j).n = 0 := by
      unfold Assembly3DRat.toReal Joint3DRat.toReal
      dsimp only [dir]
      split_ifs
      · exact Vec3Rat.tang1_dot_n (G.joints[j]).n
      · exact Vec3Rat.tang2_dot_n (G.joints[j]).n
    have hslip := hk.slip_decomp j ⟨fun _ => 0, dir.toReal⟩ hdir_orth
    rw [evalLin_append, evalLin_map_single, list_sum_finRange_eq_finset_sum_3d]
    have hrel : evalLin (wReal3D u sDir) (relPointVelDot3DLin G (G.joints[j]) (G.joints[j]).center dir) =
        dir.toReal.dot (relCenterVel3D (G.toReal hG).blocks u ((G.toReal hG).joints j)) := by
      rw [evalLin_relPointVelDot3DLin hG u sDir j]
      unfold relCenterVel3D Assembly3DRat.toReal Joint3DRat.toReal Vec3.dot
      dsimp only; ring
    have hjt := G.joint_valid hG j
    have hf : (G.joints[j]).tangDirs.size = G.nf := by
      unfold Joint3DRat.valid at hjt; simp only [Bool.and_eq_true, beq_iff_eq, decide_eq_true_eq] at hjt
      exact hjt.1.2
    have htail : (∑ d : Fin G.nf,
        if h : 1 + 6 * G.blocks.size + G.nf * j.val + d.val < numKinVars3D G then
          ((-(dir.dot ((G.joints[j]).tangDirs.getD d.val ⟨0, 0, 0⟩)) : ℚ) : ℝ) *
            wReal3D u sDir ⟨1 + 6 * G.blocks.size + G.nf * j.val + d.val, h⟩
        else 0) =
        -(∑ d : Fin G.nf, sDir j d * dir.toReal.dot (((G.toReal hG).joints j).tangDirs d)) := by
      rw [← Finset.sum_neg_distrib]
      apply Finset.sum_congr rfl; intro d _
      have hdlt : 1 + 6 * G.blocks.size + G.nf * j.val + d.val < numKinVars3D G := by
        unfold numKinVars3D
        have h1 : G.nf * (j.val + 1) ≤ G.nf * G.joints.size := Nat.mul_le_mul_left _ j.isLt
        have h2 : G.nf * j.val + d.val < G.nf * (j.val + 1) := by rw [Nat.mul_add, Nat.mul_one]; omega
        omega
      have hdl : d.val < (G.joints[j.val]).tangDirs.size := by simp only [Fin.getElem_fin] at hf; omega
      have hget : (G.joints[j.val]).tangDirs.getD d.val ⟨0, 0, 0⟩ = (G.joints[j.val]).tangDirs[d.val]'hdl := by
        simp only [Array.getD, hdl, ↓reduceDIte]; rfl
      simp only [hdlt, ↓reduceDIte, wReal3D_sDir, Fin.getElem_fin, hget]
      unfold Assembly3DRat.toReal Joint3DRat.toReal Vec3Rat.toReal Vec3Rat.dot Vec3.dot
      dsimp only; simp only [Fin.getElem_fin]; push_cast; ring
    change evalLin (wReal3D u sDir) (relPointVelDot3DLin G (G.joints[j]) (G.joints[j]).center dir) +
      (∑ d : Fin G.nf,
        if h : 1 + 6 * G.blocks.size + G.nf * j.val + d.val < numKinVars3D G then
          ((-(dir.dot ((G.joints[j]).tangDirs.getD d.val ⟨0, 0, 0⟩)) : ℚ) : ℝ) *
            wReal3D u sDir ⟨1 + 6 * G.blocks.size + G.nf * j.val + d.val, h⟩
        else 0) = 0
    rw [hrel, htail]
    dsimp only at hslip
    linarith

/-! ### 5. Exact-Rational 3D Certificate Checker & Direct Soundness via `dual_positivstellensatz_sound_3d` -/

/-- Exact-rational 3D degree-2 Positivstellensatz certificate (zero external matrix trust). -/
structure Cert3DRat where
  bound : ℚ
  /-- Optional list of active zero kinematic generator indices (empty `[]` for unconditional root certificates). -/
  activeZeros : List Nat
  /-- Sparse `(p, q, c)` multipliers for `c * staticGen3D p * kinGen3D q`. -/
  multC : List (Nat × Nat × ℚ)
  /-- Sparse `(e, kVar, α)` multipliers for `α * eqRes3D_e * w_{kVar}` (`e < 6*nb + nj`). -/
  multEq : List (Nat × Nat × ℚ)
  /-- Sparse `(sVar, t, β)` multipliers for `β * z_{sVar} * kinEq3D_t` (`t < 1 + 2*nj`). -/
  multKinEq : List (Nat × Nat × ℚ)
  /-- Sparse `(sVar, q, γ)` multipliers for `γ * z_{sVar} * kinGen3D q` where `q ∈ activeZeros`. -/
  multZeroK : List (Nat × Nat × ℚ)
  deriving Repr

/-- Build the exact `ℚ` bilinear residual matrix for a `Cert3DRat` against raw 3D geometry `G`. -/
def checkCert3DRatMat (G : Assembly3DRat) (cert : Cert3DRat) : Array ℚ :=
  let ns := numStaticVars3D G
  let nk := numKinVars3D G
  let m0 := Array.replicate (ns * nk) (0 : ℚ)
  let m1 := matAddEntry ns nk 1 0 1 m0
  let m2 := matAddEntry ns nk 0 0 (-cert.bound) m1
  let m3 := cert.multC.foldl (fun acc (p, q, c) =>
    matSubOuter ns nk c (staticGen3DLin G p) (kinGen3DLin G q) acc) m2
  let m4 := cert.multEq.foldl (fun acc (e, kVar, α) =>
    matSubOuter ns nk α (eqRes3DLin G e) [(kVar, 1)] acc) m3
  let m5 := cert.multKinEq.foldl (fun acc (sVar, t, β) =>
    matSubOuter ns nk β [(sVar, 1)] (kinEq3DLin G t) acc) m4
  cert.multZeroK.foldl (fun acc (sVar, q, γ) =>
    matSubOuter ns nk γ [(sVar, 1)] (kinGen3DLin G q) acc) m5

/-- Top-level exact-rational 3D certificate verifier. -/
def checkCert3DRat (G : Assembly3DRat) (cert : Cert3DRat) : Bool :=
  let ns := numStaticVars3D G
  let nk := numKinVars3D G
  let nb := G.blocks.size
  let nj := G.joints.size
  let ng := numGen3D G
  let ngLeft := nj * (G.nv + G.nf)
  let okC := cert.multC.all (fun (p, q, c) =>
    decide (p < ng) && decide (q < ng) &&
    (if (p == q && p < ngLeft) || cert.activeZeros.contains q then true else decide (0 ≤ c)))
  let okEq := cert.multEq.all (fun (e, kVar, _) =>
    decide (e < 6 * nb + nj) && decide (kVar < nk))
  let okKinEq := cert.multKinEq.all (fun (sVar, t, _) =>
    decide (sVar < ns) && decide (t < 1 + 2 * nj))
  let okZeroK := cert.multZeroK.all (fun (sVar, q, _) =>
    decide (sVar < ns) && decide (q < ng) && cert.activeZeros.contains q)
  G.valid && okC && okEq && okKinEq && okZeroK && (checkCert3DRatMat G cert).all (· == 0)

/-! ### 6. Local Matrix & List Summation Helpers -/

private lemma matAddEntry_size_3d (ns nk a b : Nat) (delta : ℚ) (M : Array ℚ) :
    (matAddEntry ns nk a b delta M).size = M.size := by
  unfold matAddEntry
  split_ifs <;> try simp
  split_ifs <;> simp

private lemma matSubOuter_size_3d (ns nk : Nat) (scale : ℚ) (ls lk : LinForm) (M : Array ℚ) :
    (matSubOuter ns nk scale ls lk M).size = M.size := by
  unfold matSubOuter
  induction ls generalizing M with
  | nil => rfl
  | cons hd tl ih =>
    rcases hd with ⟨a, ca⟩
    simp only [List.foldl_cons]; rw [ih]; clear ih tl
    induction lk generalizing M with
    | nil => rfl
    | cons hd2 tl2 ih2 =>
      rcases hd2 with ⟨b, cb⟩
      simp only [List.foldl_cons]; rw [ih2, matAddEntry_size_3d]

private lemma foldl_matSubOuter_size_3d {α : Type} (ns nk : Nat) (xs : List α)
    (f : α → ℚ × LinForm × LinForm) (M : Array ℚ) :
    (xs.foldl (fun acc x => let (s, ls, lk) := f x; matSubOuter ns nk s ls lk acc) M).size = M.size := by
  induction xs generalizing M with
  | nil => rfl
  | cons x xs ih =>
    simp only [List.foldl_cons]; rw [ih, matSubOuter_size_3d]

private lemma foldl_matSubOuter_eval_3d {α : Type} {ns nk : Nat} (z : Fin ns → ℝ) (w : Fin nk → ℝ)
    (xs : List α) (f : α → ℚ × LinForm × LinForm) (M : Array ℚ) (hsize : M.size = ns * nk) :
    evalMat z w (xs.foldl (fun acc x => let (s, ls, lk) := f x; matSubOuter ns nk s ls lk acc) M) =
      evalMat z w M - (xs.map (fun x => let (s, ls, lk) := f x; (s : ℝ) * evalLin z ls * evalLin w lk)).sum := by
  induction xs generalizing M with
  | nil => simp
  | cons x xs ih =>
    simp only [List.foldl_cons, List.map_cons, List.sum_cons]
    have hs1 : (matSubOuter ns nk (f x).1 (f x).2.1 (f x).2.2 M).size = ns * nk := by
      rw [matSubOuter_size_3d, hsize]
    rw [ih _ hs1, evalMat_matSubOuter z w M hsize]; ring

private lemma evalMat_all_zero_3d {ns nk : Nat} (z : Fin ns → ℝ) (w : Fin nk → ℝ)
    (M : Array ℚ) (hall : M.all (· == 0) = true) :
    evalMat z w M = 0 := by
  unfold evalMat
  apply Finset.sum_eq_zero; intro a _
  apply Finset.sum_eq_zero; intro b _
  have hget : arrGet M (a.val * nk + b.val) = 0 := by
    unfold arrGet
    split_ifs with h
    · have hidx := (Array.all_eq_true.mp hall) (a.val * nk + b.val) h
      simpa using hidx
    · rfl
  rw [hget]; norm_num

private lemma evalMat_matAddEntry_3d {ns nk : Nat} (z : Fin ns → ℝ) (w : Fin nk → ℝ)
    (M : Array ℚ) (hsize : M.size = ns * nk) (a b : Nat) (ha : a < ns) (hb : b < nk) (delta : ℚ) :
    evalMat z w (matAddEntry ns nk a b delta M) =
      evalMat z w M + (delta : ℝ) * (z ⟨a, ha⟩ * w ⟨b, hb⟩) := by
  have hsub := evalMat_matSubOuter z w M hsize (-delta) [(a, 1)] [(b, 1)]
  have hmat : matSubOuter ns nk (-delta) [(a, 1)] [(b, 1)] M = matAddEntry ns nk a b delta M := by
    unfold matSubOuter
    simp only [List.foldl_cons, List.foldl_nil, mul_one, neg_neg]
  rw [← hmat, hsub]
  simp only [evalLin, ha, hb, ↓reduceDIte]
  push_cast; ring

private lemma list_sum_eq_zero_3d (xs : List ℝ) (h : ∀ x ∈ xs, x = 0) : xs.sum = 0 := by
  induction xs with
  | nil => simp
  | cons x xs ih =>
    simp only [List.sum_cons]
    rw [h x (by simp), ih (fun y hy => h y (by simp [hy])), zero_add]

private lemma list_sum_nonneg_3d (xs : List ℝ) (h : ∀ x ∈ xs, 0 ≤ x) : 0 ≤ xs.sum := by
  induction xs with
  | nil => simp
  | cons x xs ih =>
    simp only [List.sum_cons]
    exact add_nonneg (h x (by simp)) (ih (fun y hy => h y (by simp [hy])))

/-- Aggregated dense coefficient matrix extracted from sparse `multC` for `PositivstellensatzCert3D`. -/
def certCoeff3D {nj nv nf : Nat} (multC : List (Nat × Nat × ℚ))
    (p q : GenIdx3D nj nv nf) : ℝ :=
  ((multC.filter (fun (pi, qi, _) =>
      pi == genIdxToNat3D p && qi == genIdxToNat3D q)).map (fun (_, _, c) => (c : ℝ))).sum

private lemma certCoeff3D_sum_eq {nj nv nf : Nat}
    (multC : List (Nat × Nat × ℚ))
    (hbounds : ∀ e ∈ multC, e.1 < nj * (nv + nf) + 1 ∧ e.2.1 < nj * (nv + nf) + 1)
    (f g : Nat → ℝ) :
    (multC.map (fun (pi, qi, c) => (c : ℝ) * f pi * g qi)).sum =
      ∑ p : GenIdx3D nj nv nf, ∑ q : GenIdx3D nj nv nf,
        certCoeff3D multC p q * (f (genIdxToNat3D p) * g (genIdxToNat3D q)) := by
  induction multC with
  | nil => simp [certCoeff3D]
  | cons hd tl ih =>
    rcases hd with ⟨pi, qi, c⟩
    have hhd := hbounds (pi, qi, c) (by simp)
    have htl : ∀ e ∈ tl, e.1 < nj * (nv + nf) + 1 ∧ e.2.1 < nj * (nv + nf) + 1 :=
      fun e he => hbounds e (by simp [he])
    simp only [List.map_cons, List.sum_cons, ih htl]
    let p0 : GenIdx3D nj nv nf := natToGenIdx3D pi hhd.1
    let q0 : GenIdx3D nj nv nf := natToGenIdx3D qi hhd.2
    have hp0 : genIdxToNat3D p0 = pi := genIdxToNat3D_natToGenIdx3D pi hhd.1
    have hq0 : genIdxToNat3D q0 = qi := genIdxToNat3D_natToGenIdx3D qi hhd.2
    have hstep : ∀ p q : GenIdx3D nj nv nf,
        certCoeff3D ((pi, qi, c) :: tl) p q * (f (genIdxToNat3D p) * g (genIdxToNat3D q)) =
        (if p = p0 ∧ q = q0 then (c : ℝ) * f pi * g qi else 0) +
        certCoeff3D tl p q * (f (genIdxToNat3D p) * g (genIdxToNat3D q)) := by
      intro p q
      unfold certCoeff3D
      simp only [List.filter_cons]
      by_cases hpq : p = p0 ∧ q = q0
      · rcases hpq with ⟨rfl, rfl⟩
        simp only [and_self, ↓reduceIte, hp0, hq0, beq_self_eq_true, Bool.and_self,
          List.map_cons, List.sum_cons]
        ring
      · have hcond : (pi == genIdxToNat3D p && qi == genIdxToNat3D q) = false := by
          simp only [Bool.and_eq_false_iff, beq_eq_false_iff_ne]
          by_cases h1 : pi = genIdxToNat3D p
          · right; intro h2
            have hp : p = p0 := genIdxToNat3D_injective (by rw [hp0, h1])
            have hq : q = q0 := genIdxToNat3D_injective (by rw [hq0, h2])
            exact hpq ⟨hp, hq⟩
          · left; exact h1
        simp only [hpq, ↓reduceIte, hcond, Bool.false_eq_true, zero_add]
    simp_rw [hstep, Finset.sum_add_distrib]
    congr 1
    rw [Finset.sum_eq_single p0]
    · rw [Finset.sum_eq_single q0]
      · simp
      · intro q _ hnq; simp [hnq]
      · intro h; exact absurd (Finset.mem_univ _) h
    · intro p _ hnp
      apply Finset.sum_eq_zero; intro q _; simp [hnp]
    · intro h; exact absurd (Finset.mem_univ _) h

/-- **Theorem (End-to-End Soundness of Exact-Rational 3D Geometry-to-Bound Verification):**
If `checkCert3DRat G cert = true`, then `G` is a valid 3D rigid-block assembly and EVERY
3D non-associative collapse state `cs : CollapseState3D (G.toReal hG)` matching `cert.activeZeros`
obeys `(cert.bound : ℝ) ≤ cs.lam`, proved **directly from `dual_positivstellensatz_sound_3d`**! -/
theorem checkCert3DRat_sound {G : Assembly3DRat} {cert : Cert3DRat}
    (hcheck : checkCert3DRat G cert = true) :
    ∃ hG : G.valid = true,
      ∀ cs : CollapseState3D (G.toReal hG),
        (∀ q : GenIdx3D G.joints.size G.nv G.nf,
          cert.activeZeros.contains (genIdxToNat3D q) = true →
          kinGen3D (G.toReal hG) cs.u cs.sDir q = 0) →
        (cert.bound : ℝ) ≤ cs.lam := by
  unfold checkCert3DRat at hcheck
  simp only [Bool.and_eq_true] at hcheck
  rcases hcheck with ⟨⟨⟨⟨⟨hG, hokC⟩, hokEq⟩, hokKinEq⟩, hokZeroK⟩, hzero_all⟩
  refine ⟨hG, fun cs hbranch => ?_⟩
  let A := G.toReal hG
  let pcert : PositivstellensatzCert3D A := {
    bound := (cert.bound : ℝ)
    zeroK := fun q => cert.activeZeros.contains (genIdxToNat3D q)
    coeff := certCoeff3D cert.multC
    coeff_nonneg := by
      intro p q hndiag hzf
      unfold certCoeff3D
      apply list_sum_nonneg_3d
      intro x hx
      rw [List.mem_map] at hx
      rcases hx with ⟨⟨pi, qi, c⟩, hmem_filt, rfl⟩
      rw [List.mem_filter] at hmem_filt
      rcases hmem_filt with ⟨hmem, hcond⟩
      simp only [Bool.and_eq_true, beq_iff_eq] at hcond
      rcases hcond with ⟨rfl, rfl⟩
      have hok := (List.all_eq_true.mp hokC) (genIdxToNat3D p, genIdxToNat3D q, c) hmem
      simp only [Bool.and_eq_true, decide_eq_true_eq] at hok
      have hif_false :
          ((genIdxToNat3D p == genIdxToNat3D q &&
            genIdxToNat3D p < G.joints.size * (G.nv + G.nf)) ||
           cert.activeZeros.contains (genIdxToNat3D q)) = false := by
        simp only [Bool.or_eq_false_iff, Bool.and_eq_false_iff, beq_eq_false_iff_ne,
          decide_eq_false_iff_not]
        refine ⟨?_, hzf⟩
        by_cases hpq : genIdxToNat3D p = genIdxToNat3D q
        · right; intro hlt
          exact hndiag ⟨genIdxToNat3D_injective hpq, (genIdxToNat3D_lt_left p).mp hlt⟩
        · left; exact hpq
      have hsign := hok.2
      rw [hif_false] at hsign
      simp only [Bool.false_eq_true, ↓reduceIte, decide_eq_true_eq] at hsign
      dsimp only
      exact_mod_cast hsign
    identity := by
      intro lam r u sDir hstat hkin hact
      let z := zReal3D (G := G) lam r
      let w := wReal3D (G := G) u sDir
      let ns := numStaticVars3D G
      let nk := numKinVars3D G
      have h0s : 0 < ns := by unfold ns numStaticVars3D; omega
      have h1s : 1 < ns := by unfold ns numStaticVars3D; omega
      have h0k : 0 < nk := by unfold nk numKinVars3D; omega
      let m0 := Array.replicate (ns * nk) (0 : ℚ)
      let m1 := matAddEntry ns nk 1 0 1 m0
      let m2 := matAddEntry ns nk 0 0 (-cert.bound) m1
      let m3 := cert.multC.foldl (fun acc (p, q, c) =>
        matSubOuter ns nk c (staticGen3DLin G p) (kinGen3DLin G q) acc) m2
      let m4 := cert.multEq.foldl (fun acc (e, kVar, α) =>
        matSubOuter ns nk α (eqRes3DLin G e) [(kVar, 1)] acc) m3
      let m5 := cert.multKinEq.foldl (fun acc (sVar, t, β) =>
        matSubOuter ns nk β [(sVar, 1)] (kinEq3DLin G t) acc) m4
      let m6 := cert.multZeroK.foldl (fun acc (sVar, q, γ) =>
        matSubOuter ns nk γ [(sVar, 1)] (kinGen3DLin G q) acc) m5
      have hm6_eq : m6 = checkCert3DRatMat G cert := rfl
      have hs0 : m0.size = ns * nk := Array.size_replicate
      have hs1 : m1.size = ns * nk := (matAddEntry_size_3d _ _ _ _ _ _).trans hs0
      have hs2 : m2.size = ns * nk := (matAddEntry_size_3d _ _ _ _ _ _).trans hs1
      have hs3 : m3.size = ns * nk :=
        (foldl_matSubOuter_size_3d ns nk cert.multC
          (fun (p, q, c) => (c, staticGen3DLin G p, kinGen3DLin G q)) m2).trans hs2
      have hs4 : m4.size = ns * nk :=
        (foldl_matSubOuter_size_3d ns nk cert.multEq
          (fun (e, kVar, α) => (α, eqRes3DLin G e, [(kVar, 1)])) m3).trans hs3
      have hs5 : m5.size = ns * nk :=
        (foldl_matSubOuter_size_3d ns nk cert.multKinEq
          (fun (sVar, t, β) => (β, [(sVar, 1)], kinEq3DLin G t)) m4).trans hs4
      have hev0 : evalMat z w m0 = 0 := by
        apply evalMat_all_zero_3d
        rw [Array.all_eq_true]; intro i _; simp [m0]
      have hev1 : evalMat z w m1 = lam := by
        rw [show m1 = matAddEntry ns nk 1 0 1 m0 from rfl,
          evalMat_matAddEntry_3d z w m0 hs0 1 0 h1s h0k 1, hev0]
        dsimp only [z, w]; rw [zReal3D_one, wReal3D_zero]; norm_num
      have hev2 : evalMat z w m2 = lam - (cert.bound : ℝ) := by
        rw [show m2 = matAddEntry ns nk 0 0 (-cert.bound) m1 from rfl,
          evalMat_matAddEntry_3d z w m1 hs1 0 0 h0s h0k (-cert.bound), hev1]
        dsimp only [z, w]; rw [zReal3D_zero, wReal3D_zero]; push_cast; ring
      have hev3 : evalMat z w m3 = lam - (cert.bound : ℝ) -
          (cert.multC.map (fun (p, q, c) =>
            (c : ℝ) * evalLin z (staticGen3DLin G p) * evalLin w (kinGen3DLin G q))).sum := by
        have := foldl_matSubOuter_eval_3d z w cert.multC
          (fun (p, q, c) => (c, staticGen3DLin G p, kinGen3DLin G q)) m2 hs2
        rw [hev2] at this; exact this
      have hev4 : evalMat z w m4 = evalMat z w m3 -
          (cert.multEq.map (fun (e, kVar, α) =>
            (α : ℝ) * evalLin z (eqRes3DLin G e) * evalLin w [(kVar, 1)])).sum :=
        foldl_matSubOuter_eval_3d z w cert.multEq
          (fun (e, kVar, α) => (α, eqRes3DLin G e, [(kVar, 1)])) m3 hs3
      have hev5 : evalMat z w m5 = evalMat z w m4 -
          (cert.multKinEq.map (fun (sVar, t, β) =>
            (β : ℝ) * evalLin z [(sVar, 1)] * evalLin w (kinEq3DLin G t))).sum :=
        foldl_matSubOuter_eval_3d z w cert.multKinEq
          (fun (sVar, t, β) => (β, [(sVar, 1)], kinEq3DLin G t)) m4 hs4
      have hev6 : evalMat z w m6 = evalMat z w m5 -
          (cert.multZeroK.map (fun (sVar, q, γ) =>
            (γ : ℝ) * evalLin z [(sVar, 1)] * evalLin w (kinGen3DLin G q))).sum :=
        foldl_matSubOuter_eval_3d z w cert.multZeroK
          (fun (sVar, q, γ) => (γ, [(sVar, 1)], kinGen3DLin G q)) m5 hs5
      have hzero6 : evalMat z w m6 = 0 := by
        rw [hm6_eq]; exact evalMat_all_zero_3d z w (checkCert3DRatMat G cert) hzero_all
      have hsumEq0 : (cert.multEq.map (fun (e, kVar, α) =>
          (α : ℝ) * evalLin z (eqRes3DLin G e) * evalLin w [(kVar, 1)])).sum = 0 := by
        apply list_sum_eq_zero_3d
        intro x hx; rw [List.mem_map] at hx
        rcases hx with ⟨⟨e, kVar, α⟩, hmem, rfl⟩
        dsimp only
        have hb := (List.all_eq_true.mp hokEq) (e, kVar, α) hmem
        simp only [Bool.and_eq_true, decide_eq_true_eq] at hb
        dsimp only [z]
        rw [evalLin_eqRes3DLin hG lam r hstat e hb.1]; ring
      have hsumKinEq0 : (cert.multKinEq.map (fun (sVar, t, β) =>
          (β : ℝ) * evalLin z [(sVar, 1)] * evalLin w (kinEq3DLin G t))).sum = 0 := by
        apply list_sum_eq_zero_3d
        intro x hx; rw [List.mem_map] at hx
        rcases hx with ⟨⟨sVar, t, β⟩, hmem, rfl⟩
        dsimp only
        have hb := (List.all_eq_true.mp hokKinEq) (sVar, t, β) hmem
        simp only [Bool.and_eq_true, decide_eq_true_eq] at hb
        dsimp only [w]
        rw [evalLin_kinEq3DLin hG u sDir hkin t hb.2]; ring
      have hsumZeroK0 : (cert.multZeroK.map (fun (sVar, q, γ) =>
          (γ : ℝ) * evalLin z [(sVar, 1)] * evalLin w (kinGen3DLin G q))).sum = 0 := by
        apply list_sum_eq_zero_3d
        intro x hx; rw [List.mem_map] at hx
        rcases hx with ⟨⟨sVar, q, γ⟩, hmem, rfl⟩
        dsimp only
        have hb := (List.all_eq_true.mp hokZeroK) (sVar, q, γ) hmem
        simp only [Bool.and_eq_true, decide_eq_true_eq] at hb
        have hqlt : q < G.joints.size * (G.nv + G.nf) + 1 := hb.1.2
        let qIdx : GenIdx3D G.joints.size G.nv G.nf := natToGenIdx3D q hqlt
        have hqeq : genIdxToNat3D qIdx = q := genIdxToNat3D_natToGenIdx3D q hqlt
        have hk0 : evalLin w (kinGen3DLin G q) = 0 := by
          dsimp only [w]
          rw [← hqeq, evalLin_kinGen3DLin hG u sDir qIdx]
          exact hact qIdx (by rw [hqeq]; exact hb.2)
        rw [hk0]; ring
      have hC_bounds : ∀ e ∈ cert.multC,
          e.1 < G.joints.size * (G.nv + G.nf) + 1 ∧ e.2.1 < G.joints.size * (G.nv + G.nf) + 1 := by
        intro e he
        have hb := (List.all_eq_true.mp hokC) e he
        simp only [Bool.and_eq_true, decide_eq_true_eq] at hb
        exact hb.1
      have hC_sum := certCoeff3D_sum_eq (nj := G.joints.size) (nv := G.nv) (nf := G.nf)
        cert.multC hC_bounds (fun pi => evalLin z (staticGen3DLin G pi))
        (fun qi => evalLin w (kinGen3DLin G qi))
      have hC_eval : (∑ p : GenIdx3D G.joints.size G.nv G.nf, ∑ q : GenIdx3D G.joints.size G.nv G.nf,
            certCoeff3D cert.multC p q *
              (evalLin z (staticGen3DLin G (genIdxToNat3D p)) * evalLin w (kinGen3DLin G (genIdxToNat3D q)))) =
          ∑ p : GenIdx3D G.joints.size G.nv G.nf, ∑ q : GenIdx3D G.joints.size G.nv G.nf,
            certCoeff3D cert.multC p q * (staticGen3D A r p * kinGen3D A u sDir q) := by
        apply Finset.sum_congr rfl; intro p _
        apply Finset.sum_congr rfl; intro q _
        dsimp only [z, w, A]
        rw [evalLin_staticGen3DLin hG lam r p, evalLin_kinGen3DLin hG u sDir q]
      linarith
  }
  exact dual_positivstellensatz_sound_3d pcert cs hbranch

/-- Unconditional specialization when `cert.activeZeros = []`:
certifies `(cert.bound : ℝ) ≤ cs.lam` globally across ALL 3D collapse states `cs`! -/
theorem checkCert3DRat_unconditional_sound {G : Assembly3DRat} {cert : Cert3DRat}
    (hcheck : checkCert3DRat G cert = true) (hnozero : cert.activeZeros = []) :
    ∃ hG : G.valid = true, ∀ cs : CollapseState3D (G.toReal hG), (cert.bound : ℝ) ≤ cs.lam := by
  obtain ⟨hG, hsound⟩ := checkCert3DRat_sound hcheck
  exact ⟨hG, fun cs => hsound cs (fun _ h => by simp [hnozero] at h)⟩

end FrictionalDuality3D
