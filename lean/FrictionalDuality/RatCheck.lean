import FrictionalDuality.Geometry
import FrictionalDuality.Relaxation
import Mathlib.Data.Rat.Cast.Defs
import Mathlib.Data.Rat.Cast.Order

/-!
# End-to-End Exact Rational Geometry-to-Bound Certificate Verifier

This module constructs all static equilibrium equations, endpoint opening gaps, tangential slips,
and Coulomb friction slacks directly from raw rational block/joint geometry (`AssemblyRat`) inside
Lean 4, verifies sparse exact-rational degree-2 Positivstellensatz sign-disjunction trees
(`SignSplitTreeRat`) via exact `ℚ` bilinear coefficient cancellation, and proves end-to-end
soundness over `ℝ`:

```
theorem checkTreeRat_sound :
  G.valid = true → checkTreeRat G tree = true →
  ∀ cs : CollapseState (G.toReal hG), (tree.bound : ℝ) ≤ cs.lam
```

Zero trust is placed in any external matrix assembler, LP solver, or certificate generator.
-/

namespace FrictionalDuality

open scoped BigOperators

/-! ### 1. Raw Exact-Rational Geometry & Cast to `Assembly` over `ℝ` -/

structure BlockRat where
  cx : ℚ
  cy : ℚ
  f0x : ℚ
  f0y : ℚ
  m0 : ℚ
  f1x : ℚ
  f1y : ℚ
  m1 : ℚ
  deriving Repr, BEq

structure JointRat where
  blkA : Option Nat
  blkB : Nat
  jx : ℚ
  jy : ℚ
  nx : ℚ
  ny : ℚ
  halfLen : ℚ
  mu : ℚ
  deriving Repr, BEq

structure AssemblyRat where
  blocks : Array BlockRat
  joints : Array JointRat
  deriving Repr, BEq

def JointRat.tx (jt : JointRat) : ℚ := -jt.ny
def JointRat.ty (jt : JointRat) : ℚ := jt.nx
def JointRat.pxPlus (jt : JointRat) : ℚ := jt.jx + jt.halfLen * jt.tx
def JointRat.pyPlus (jt : JointRat) : ℚ := jt.jy + jt.halfLen * jt.ty
def JointRat.pxMinus (jt : JointRat) : ℚ := jt.jx - jt.halfLen * jt.tx
def JointRat.pyMinus (jt : JointRat) : ℚ := jt.jy - jt.halfLen * jt.ty

def JointRat.valid (nb : Nat) (jt : JointRat) : Bool :=
  decide (jt.blkB < nb) &&
  (match jt.blkA with | none => true | some a => decide (a < nb)) &&
  decide (0 < jt.halfLen) &&
  decide (0 < jt.mu)

def AssemblyRat.valid (G : AssemblyRat) : Bool :=
  (List.finRange G.joints.size).all (fun j => (G.joints[j]).valid G.blocks.size)

lemma AssemblyRat.joint_valid {G : AssemblyRat} (hG : G.valid = true)
    (j : Fin G.joints.size) : (G.joints[j]).valid G.blocks.size = true := by
  unfold AssemblyRat.valid at hG
  rw [List.all_eq_true] at hG
  exact hG j (List.mem_finRange j)

def BlockRat.toReal (b : BlockRat) : Block where
  cx := (b.cx : ℝ)
  cy := (b.cy : ℝ)
  f0x := (b.f0x : ℝ)
  f0y := (b.f0y : ℝ)
  m0 := (b.m0 : ℝ)
  f1x := (b.f1x : ℝ)
  f1y := (b.f1y : ℝ)
  m1 := (b.m1 : ℝ)

private def optFin {nb : Nat} :
    (a : Option Nat) → (match a with | none => True | some x => x < nb) → Option (Fin nb)
  | none, _ => none
  | some x, hx => some ⟨x, hx⟩

/- Unused helper `optFin_cases` removed; see `optFin_cases_clean` below. -/

private lemma optFin_eq_some {nb : Nat} (a : Option Nat)
    (h : match a with | none => True | some x => x < nb) (k : Fin nb) :
    optFin a h = some k ↔ a = some k.val := by
  cases a with
  | none => simp [optFin]
  | some x => simp [optFin, Fin.ext_iff]

def JointRat.toReal {nb : Nat} (jt : JointRat) (hjt : jt.valid nb = true) : Joint nb :=
  have h1 : jt.blkB < nb := by
    unfold JointRat.valid at hjt; simp only [Bool.and_eq_true, decide_eq_true_eq] at hjt
    exact hjt.1.1.1
  have hA : match jt.blkA with | none => True | some a => a < nb := by
    unfold JointRat.valid at hjt; simp only [Bool.and_eq_true, decide_eq_true_eq] at hjt
    cases hopt : jt.blkA with
    | none => trivial
    | some a =>
      have := hjt.1.1.2
      rw [hopt] at this
      simpa using this
  have hh : 0 < jt.halfLen := by
    unfold JointRat.valid at hjt; simp only [Bool.and_eq_true, decide_eq_true_eq] at hjt
    exact hjt.1.2
  have hm : 0 < jt.mu := by
    unfold JointRat.valid at hjt; simp only [Bool.and_eq_true, decide_eq_true_eq] at hjt
    exact hjt.2
  { blkA := optFin jt.blkA hA
    blkB := ⟨jt.blkB, h1⟩
    jx := (jt.jx : ℝ)
    jy := (jt.jy : ℝ)
    nx := (jt.nx : ℝ)
    ny := (jt.ny : ℝ)
    halfLen := (jt.halfLen : ℝ)
    mu := (jt.mu : ℝ)
    halfLen_pos := by exact_mod_cast hh
    mu_pos := by exact_mod_cast hm }

def AssemblyRat.toReal (G : AssemblyRat) (hG : G.valid = true) :
    Assembly G.blocks.size G.joints.size where
  blocks := fun k => (G.blocks[k]).toReal
  joints := fun j => (G.joints[j]).toReal (G.joint_valid hG j)

/-! ### 2. Raw Unconstrained Static/Kinematic Bases & Sparse Exact-Rational Linear Forms -/

def numStaticVars (G : AssemblyRat) : Nat := 2 + 3 * G.joints.size
def numKinVars (G : AssemblyRat) : Nat := 1 + 3 * G.blocks.size + 2 * G.joints.size

/-- Sparse linear form over variable indices `0 .. n-1`. -/
abbrev LinForm := List (Nat × ℚ)

/-- Evaluate a sparse linear form against a real variable vector `v : Fin n → ℝ`. -/
def evalLin {n : Nat} (v : Fin n → ℝ) : LinForm → ℝ
  | [] => 0
  | (i, c) :: rest => (if h : i < n then (c : ℝ) * v ⟨i, h⟩ else 0) + evalLin v rest

lemma evalLin_append {n : Nat} (v : Fin n → ℝ) (l1 l2 : LinForm) :
    evalLin v (l1 ++ l2) = evalLin v l1 + evalLin v l2 := by
  induction l1 with
  | nil => simp [evalLin]
  | cons hd tl ih =>
    rcases hd with ⟨i, c⟩
    simp only [List.cons_append, evalLin, ih]
    ring

lemma evalLin_flatMap {α : Type} {n : Nat} (v : Fin n → ℝ) (xs : List α) (f : α → LinForm) :
    evalLin v (xs.flatMap f) = (xs.map (fun x => evalLin v (f x))).sum := by
  induction xs with
  | nil => simp [evalLin]
  | cons x xs ih =>
    simp only [List.flatMap_cons, List.map_cons, List.sum_cons, evalLin_append, ih]

/-- Static variable vector `zReal` of length `ns = 2 + 3*nj`:
`0 ↦ 1`, `1 ↦ lam`, `2 + 3*j + (0,1,2) ↦ (rPlus, rMinus, shear)`. -/
def zReal {G : AssemblyRat} (lam : ℝ) (r : Fin G.joints.size → JointForce) :
    Fin (numStaticVars G) → ℝ := fun i =>
  if i.val = 0 then 1
  else if i.val = 1 then lam
  else
    let idx := i.val - 2
    if h : idx / 3 < G.joints.size then
      let j : Fin G.joints.size := ⟨idx / 3, h⟩
      match idx % 3 with
      | 0 => (r j).rPlus
      | 1 => (r j).rMinus
      | _ => (r j).shear
    else 0

/-- Kinematic variable vector `wReal` of length `nk = 1 + 3*nb + 2*nj`:
`0 ↦ 1`, `1 + 3*k + (0,1,2) ↦ (vx, vy, omega)`, `1 + 3*nb + 2*j + (0,1) ↦ (sPlus, sMinus)`. -/
def wReal {G : AssemblyRat} (u : Fin G.blocks.size → BlockVel)
    (sPlus sMinus : Fin G.joints.size → ℝ) : Fin (numKinVars G) → ℝ := fun i =>
  if i.val = 0 then 1
  else if h1 : i.val - 1 < 3 * G.blocks.size then
    let idx := i.val - 1
    let k : Fin G.blocks.size := ⟨idx / 3, by omega⟩
    match idx % 3 with
    | 0 => (u k).vx
    | 1 => (u k).vy
    | _ => (u k).omega
  else
    let idx := i.val - 1 - 3 * G.blocks.size
    if h2 : idx / 2 < G.joints.size then
      let j : Fin G.joints.size := ⟨idx / 2, h2⟩
      if idx % 2 = 0 then sPlus j else sMinus j
    else 0

/-- Linear form for `pointVelX b u px py * dx + pointVelY b u px py * dy` on block `k` with scale `sgn`. -/
def pointVelDotLin (k : Nat) (b : BlockRat) (px py dx dy sgn : ℚ) : LinForm :=
  let base := 1 + 3 * k
  [(base,     sgn * dx),
   (base + 1, sgn * dy),
   (base + 2, sgn * (dy * (px - b.cx) - dx * (py - b.cy)))]

/-- Linear form for relative velocity dotted with `(dx, dy)` at `(px, py)` across joint `jt`. -/
def relVelDotLin (G : AssemblyRat) (jt : JointRat) (px py dx dy : ℚ) : LinForm :=
  let bB := G.blocks.getD jt.blkB ⟨0,0,0,0,0,0,0,0⟩
  let posPart := pointVelDotLin jt.blkB bB px py dx dy 1
  let negPart := match jt.blkA with
    | none => []
    | some a =>
      let bA := G.blocks.getD a ⟨0,0,0,0,0,0,0,0⟩
      pointVelDotLin a bA px py dx dy (-1)
  posPart ++ negPart

/-- Sparse linear form for static generator `p : Nat` (`0 .. 4*nj`). -/
def staticGenLin (G : AssemblyRat) (p : Nat) : LinForm :=
  let nj := G.joints.size
  if h : p < 4 * nj then
    let j := p / 4
    let jt := G.joints[j]'(by omega)
    let base := 2 + 3 * j
    match p % 4 with
    | 0 => [(base, jt.mu), (base + 1, jt.mu), (base + 2, 1)]
    | 1 => [(base, jt.mu), (base + 1, jt.mu), (base + 2, -1)]
    | 2 => [(base, 1)]
    | _ => [(base + 1, 1)]
  else if p = 4 * nj then
    [(0, 1)]
  else []

/-- Sparse linear form for kinematic generator `q : Nat` (`0 .. 4*nj`). -/
def kinGenLin (G : AssemblyRat) (q : Nat) : LinForm :=
  let nb := G.blocks.size
  let nj := G.joints.size
  if h : q < 4 * nj then
    let j := q / 4
    let jt := G.joints[j]'(by omega)
    let sBase := 1 + 3 * nb + 2 * j
    match q % 4 with
    | 0 => [(sBase, 1)]
    | 1 => [(sBase + 1, 1)]
    | 2 => relVelDotLin G jt jt.pxPlus jt.pyPlus jt.nx jt.ny
    | _ => relVelDotLin G jt jt.pxMinus jt.pyMinus jt.nx jt.ny
  else if q = 4 * nj then
    [(0, 1)]
  else []

def momentRat (cx cy px py fx fy : ℚ) : ℚ :=
  (px - cx) * fy - (py - cy) * fx

/-- Contribution of joint `j` to equilibrium equation `(k, comp)` where `comp ∈ {0: Fx, 1: Fy, 2: Mz}`. -/
def jointEqContrib (b : BlockRat) (k : Nat) (j : Nat) (jt : JointRat) (comp : Nat) : LinForm :=
  let sgn : ℚ := (if jt.blkB = k then 1 else 0) - (if jt.blkA = some k then 1 else 0)
  let base := 2 + 3 * j
  match comp with
  | 0 => [(base, sgn * jt.nx), (base + 1, sgn * jt.nx), (base + 2, sgn * jt.tx)]
  | 1 => [(base, sgn * jt.ny), (base + 1, sgn * jt.ny), (base + 2, sgn * jt.ty)]
  | _ =>
    let mp := momentRat b.cx b.cy jt.pxPlus jt.pyPlus jt.nx jt.ny
    let mm := momentRat b.cx b.cy jt.pxMinus jt.pyMinus jt.nx jt.ny
    let mv := momentRat b.cx b.cy jt.jx jt.jy jt.tx jt.ty
    [(base, sgn * mp), (base + 1, sgn * mm), (base + 2, sgn * mv)]

/-- Sparse linear form for static equilibrium residual `e < 3*nb` (`k = e/3`, `comp = e%3`). -/
def eqResLin (G : AssemblyRat) (e : Nat) : LinForm :=
  if h : e < 3 * G.blocks.size then
    let k := e / 3
    let comp := e % 3
    let b := G.blocks[k]'(by omega)
    let ext : LinForm := match comp with
      | 0 => [(0, b.f0x), (1, b.f1x)]
      | 1 => [(0, b.f0y), (1, b.f1y)]
      | _ => [(0, b.m0),  (1, b.m1)]
    let jointsPart : LinForm :=
      (List.finRange G.joints.size).flatMap (fun j => jointEqContrib b k j.val (G.joints[j]) comp)
    ext ++ jointsPart
  else []

/-- Sparse linear form for kinematic equality `t < 1 + nj`:
- `t = 0`: `livePower - 1`
- `t = 1 + j`: `slipVel j - (sPlus j - sMinus j)` -/
def kinEqLin (G : AssemblyRat) (t : Nat) : LinForm :=
  let nb := G.blocks.size
  let nj := G.joints.size
  if t = 0 then
    ([(0, (-1 : ℚ))] : LinForm) ++ (List.finRange nb).flatMap (fun k =>
      let b := G.blocks[k]
      let base := 1 + 3 * k.val
      [(base, b.f1x), (base + 1, b.f1y), (base + 2, b.m1)])
  else if h : t - 1 < nj then
    let j := t - 1
    let jt := G.joints[j]'h
    let sBase := 1 + 3 * nb + 2 * j
    relVelDotLin G jt jt.jx jt.jy jt.tx jt.ty ++ [(sBase, -1), (sBase + 1, 1)]
  else []

/-! ### 3. Evaluation Correctness Lemmas (Raw `ℚ` Forms = Exact `Geometry.lean` Definitions over `ℝ`) -/

private lemma zReal_zero {G : AssemblyRat} (lam : ℝ) (r : Fin G.joints.size → JointForce) :
    zReal lam r ⟨0, by unfold numStaticVars; omega⟩ = 1 := by
  unfold zReal; simp

private lemma zReal_one {G : AssemblyRat} (lam : ℝ) (r : Fin G.joints.size → JointForce) :
    zReal lam r ⟨1, by unfold numStaticVars; omega⟩ = lam := by
  unfold zReal; simp

private lemma zReal_rPlus {G : AssemblyRat} (lam : ℝ) (r : Fin G.joints.size → JointForce)
    (j : Fin G.joints.size) :
    zReal lam r ⟨2 + 3 * j.val, by unfold numStaticVars; omega⟩ = (r j).rPlus := by
  unfold zReal; dsimp only
  have hne0 : 2 + 3 * j.val ≠ 0 := by omega
  have hne1 : 2 + 3 * j.val ≠ 1 := by omega
  have hdiv : (2 + 3 * j.val - 2) / 3 = j.val := by omega
  have hmod : (2 + 3 * j.val - 2) % 3 = 0 := by omega
  simp only [hne0, hne1, hdiv, hmod, j.isLt, Fin.eta, ↓reduceIte, ↓reduceDIte]

private lemma zReal_rMinus {G : AssemblyRat} (lam : ℝ) (r : Fin G.joints.size → JointForce)
    (j : Fin G.joints.size) :
    zReal lam r ⟨2 + 3 * j.val + 1, by unfold numStaticVars; omega⟩ = (r j).rMinus := by
  unfold zReal; dsimp only
  have hne0 : 2 + 3 * j.val + 1 ≠ 0 := by omega
  have hne1 : 2 + 3 * j.val + 1 ≠ 1 := by omega
  have hdiv : (2 + 3 * j.val + 1 - 2) / 3 = j.val := by omega
  have hmod : (2 + 3 * j.val + 1 - 2) % 3 = 1 := by omega
  simp only [hne0, hne1, hdiv, hmod, j.isLt, Fin.eta, ↓reduceIte, ↓reduceDIte]

private lemma zReal_shear {G : AssemblyRat} (lam : ℝ) (r : Fin G.joints.size → JointForce)
    (j : Fin G.joints.size) :
    zReal lam r ⟨2 + 3 * j.val + 2, by unfold numStaticVars; omega⟩ = (r j).shear := by
  unfold zReal; dsimp only
  have hne0 : 2 + 3 * j.val + 2 ≠ 0 := by omega
  have hne1 : 2 + 3 * j.val + 2 ≠ 1 := by omega
  have hdiv : (2 + 3 * j.val + 2 - 2) / 3 = j.val := by omega
  have hmod : (2 + 3 * j.val + 2 - 2) % 3 = 2 := by omega
  simp only [hne0, hne1, hdiv, hmod, j.isLt, Fin.eta, ↓reduceIte, ↓reduceDIte]

private lemma wReal_zero {G : AssemblyRat} (u : Fin G.blocks.size → BlockVel)
    (sPlus sMinus : Fin G.joints.size → ℝ) :
    wReal u sPlus sMinus ⟨0, by unfold numKinVars; omega⟩ = 1 := by
  unfold wReal; simp

private lemma wReal_vx {G : AssemblyRat} (u : Fin G.blocks.size → BlockVel)
    (sPlus sMinus : Fin G.joints.size → ℝ) (k : Fin G.blocks.size) :
    wReal u sPlus sMinus ⟨1 + 3 * k.val, by unfold numKinVars; omega⟩ = (u k).vx := by
  unfold wReal; dsimp only
  have hne0 : 1 + 3 * k.val ≠ 0 := by omega
  have hlt : 1 + 3 * k.val - 1 < 3 * G.blocks.size := by omega
  have hdiv : (1 + 3 * k.val - 1) / 3 = k.val := by omega
  have hmod : (1 + 3 * k.val - 1) % 3 = 0 := by omega
  simp only [hne0, hlt, hdiv, hmod, Fin.eta, ↓reduceIte, ↓reduceDIte]

private lemma wReal_vy {G : AssemblyRat} (u : Fin G.blocks.size → BlockVel)
    (sPlus sMinus : Fin G.joints.size → ℝ) (k : Fin G.blocks.size) :
    wReal u sPlus sMinus ⟨1 + 3 * k.val + 1, by unfold numKinVars; omega⟩ = (u k).vy := by
  unfold wReal; dsimp only
  have hne0 : 1 + 3 * k.val + 1 ≠ 0 := by omega
  have hlt : 1 + 3 * k.val + 1 - 1 < 3 * G.blocks.size := by omega
  have hdiv : (1 + 3 * k.val + 1 - 1) / 3 = k.val := by omega
  have hmod : (1 + 3 * k.val + 1 - 1) % 3 = 1 := by omega
  simp only [hne0, hlt, hdiv, hmod, Fin.eta, ↓reduceIte, ↓reduceDIte]

private lemma wReal_omega {G : AssemblyRat} (u : Fin G.blocks.size → BlockVel)
    (sPlus sMinus : Fin G.joints.size → ℝ) (k : Fin G.blocks.size) :
    wReal u sPlus sMinus ⟨1 + 3 * k.val + 2, by unfold numKinVars; omega⟩ = (u k).omega := by
  unfold wReal; dsimp only
  have hne0 : 1 + 3 * k.val + 2 ≠ 0 := by omega
  have hlt : 1 + 3 * k.val + 2 - 1 < 3 * G.blocks.size := by omega
  have hdiv : (1 + 3 * k.val + 2 - 1) / 3 = k.val := by omega
  have hmod : (1 + 3 * k.val + 2 - 1) % 3 = 2 := by omega
  simp only [hne0, hlt, hdiv, hmod, Fin.eta, ↓reduceIte, ↓reduceDIte]

private lemma wReal_sPlus {G : AssemblyRat} (u : Fin G.blocks.size → BlockVel)
    (sPlus sMinus : Fin G.joints.size → ℝ) (j : Fin G.joints.size) :
    wReal u sPlus sMinus ⟨1 + 3 * G.blocks.size + 2 * j.val, by unfold numKinVars; omega⟩ = sPlus j := by
  unfold wReal; dsimp only
  have hne0 : 1 + 3 * G.blocks.size + 2 * j.val ≠ 0 := by omega
  have hge : ¬ (1 + 3 * G.blocks.size + 2 * j.val - 1 < 3 * G.blocks.size) := by omega
  have hdiv : (1 + 3 * G.blocks.size + 2 * j.val - 1 - 3 * G.blocks.size) / 2 = j.val := by omega
  have hmod : (1 + 3 * G.blocks.size + 2 * j.val - 1 - 3 * G.blocks.size) % 2 = 0 := by omega
  simp only [hne0, hge, hdiv, hmod, j.isLt, Fin.eta, ↓reduceIte, ↓reduceDIte]

private lemma wReal_sMinus {G : AssemblyRat} (u : Fin G.blocks.size → BlockVel)
    (sPlus sMinus : Fin G.joints.size → ℝ) (j : Fin G.joints.size) :
    wReal u sPlus sMinus ⟨1 + 3 * G.blocks.size + 2 * j.val + 1, by unfold numKinVars; omega⟩ = sMinus j := by
  unfold wReal; dsimp only
  have hne0 : 1 + 3 * G.blocks.size + 2 * j.val + 1 ≠ 0 := by omega
  have hge : ¬ (1 + 3 * G.blocks.size + 2 * j.val + 1 - 1 < 3 * G.blocks.size) := by omega
  have hdiv : (1 + 3 * G.blocks.size + 2 * j.val + 1 - 1 - 3 * G.blocks.size) / 2 = j.val := by omega
  have hmod : (1 + 3 * G.blocks.size + 2 * j.val + 1 - 1 - 3 * G.blocks.size) % 2 = 1 := by omega
  have hne_mod : (1 : Nat) ≠ 0 := by omega
  simp only [hne0, hge, hdiv, hmod, hne_mod, j.isLt, Fin.eta, ↓reduceIte, ↓reduceDIte]

private lemma evalLin_pointVelDotLin {G : AssemblyRat}
    (u : Fin G.blocks.size → BlockVel) (sPlus sMinus : Fin G.joints.size → ℝ)
    (k : Nat) (hk : k < G.blocks.size) (px py dx dy sgn : ℚ) :
    evalLin (wReal u sPlus sMinus) (pointVelDotLin k (G.blocks[k]'hk) px py dx dy sgn) =
    (sgn : ℝ) * (pointVelX (G.blocks[k]'hk).toReal (u ⟨k, hk⟩) (px : ℝ) (py : ℝ) * (dx : ℝ) +
                 pointVelY (G.blocks[k]'hk).toReal (u ⟨k, hk⟩) (px : ℝ) (py : ℝ) * (dy : ℝ)) := by
  have h0 : 1 + 3 * k < numKinVars G := by unfold numKinVars; omega
  have h1 : 1 + 3 * k + 1 < numKinVars G := by unfold numKinVars; omega
  have h2 : 1 + 3 * k + 2 < numKinVars G := by unfold numKinVars; omega
  have hvx := wReal_vx u sPlus sMinus ⟨k, hk⟩
  have hvy := wReal_vy u sPlus sMinus ⟨k, hk⟩
  have hom := wReal_omega u sPlus sMinus ⟨k, hk⟩
  dsimp only at hvx hvy hom
  simp only [pointVelDotLin, evalLin, h0, h1, h2, ↓reduceDIte, hvx, hvy, hom]
  unfold pointVelX pointVelY BlockRat.toReal
  dsimp only
  push_cast
  ring

private lemma optFin_cases_clean {nb : Nat} (o : Option Nat)
    (ho : match o with | none => True | some x => x < nb) (f : Fin nb → ℝ) :
    (match optFin o ho with | none => (0 : ℝ) | some k => f k) =
    Option.rec (0 : ℝ) (fun a => if ha : a < nb then f ⟨a, ha⟩ else 0) o := by
  cases o with
  | none => rfl
  | some a => simp [optFin, ho]

private lemma sideAVelX_toReal {G : AssemblyRat} (hG : G.valid = true)
    (u : Fin G.blocks.size → BlockVel) (j : Fin G.joints.size) (px py : ℝ) :
    sideAVelX (G.toReal hG).blocks u ((G.toReal hG).joints j).blkA px py =
    Option.rec (0 : ℝ)
      (fun a => if ha : a < G.blocks.size then pointVelX (G.blocks[a]'ha).toReal (u ⟨a, ha⟩) px py else 0)
      (G.joints[j]).blkA := by
  unfold sideAVelX AssemblyRat.toReal JointRat.toReal
  dsimp only
  exact optFin_cases_clean (G.joints[j]).blkA _ (fun k => pointVelX (G.blocks[k]).toReal (u k) px py)

private lemma sideAVelY_toReal {G : AssemblyRat} (hG : G.valid = true)
    (u : Fin G.blocks.size → BlockVel) (j : Fin G.joints.size) (px py : ℝ) :
    sideAVelY (G.toReal hG).blocks u ((G.toReal hG).joints j).blkA px py =
    Option.rec (0 : ℝ)
      (fun a => if ha : a < G.blocks.size then pointVelY (G.blocks[a]'ha).toReal (u ⟨a, ha⟩) px py else 0)
      (G.joints[j]).blkA := by
  unfold sideAVelY AssemblyRat.toReal JointRat.toReal
  dsimp only
  exact optFin_cases_clean (G.joints[j]).blkA _ (fun k => pointVelY (G.blocks[k]).toReal (u k) px py)

private lemma evalLin_relVelDotLin {G : AssemblyRat} (hG : G.valid = true)
    (u : Fin G.blocks.size → BlockVel) (sPlus sMinus : Fin G.joints.size → ℝ)
    (j : Nat) (hj : j < G.joints.size) (px py dx dy : ℚ) :
    evalLin (wReal u sPlus sMinus) (relVelDotLin G (G.joints[j]'hj) px py dx dy) =
    relVelX (G.toReal hG).blocks u ((G.toReal hG).joints ⟨j, hj⟩) (px : ℝ) (py : ℝ) * (dx : ℝ) +
    relVelY (G.toReal hG).blocks u ((G.toReal hG).joints ⟨j, hj⟩) (px : ℝ) (py : ℝ) * (dy : ℝ) := by
  have hjt := G.joint_valid hG ⟨j, hj⟩
  have hB : (G.joints[j]'hj).blkB < G.blocks.size := by
    unfold JointRat.valid at hjt; simp only [Bool.and_eq_true, decide_eq_true_eq] at hjt
    exact hjt.1.1.1
  have hgetB : G.blocks.getD (G.joints[j]'hj).blkB ⟨0,0,0,0,0,0,0,0⟩ = G.blocks[(G.joints[j]'hj).blkB]'hB := by
    simp [Array.getD, hB]
  have hblkA_lt : ∀ a, (G.joints[j]'hj).blkA = some a → a < G.blocks.size := by
    intro a ha
    unfold JointRat.valid at hjt; simp only [Bool.and_eq_true, decide_eq_true_eq] at hjt
    have h := hjt.1.1.2; rw [Fin.getElem_fin, ha] at h; simpa using h
  clear hjt
  unfold relVelDotLin
  rw [evalLin_append, hgetB, evalLin_pointVelDotLin u sPlus sMinus (G.joints[j]'hj).blkB hB px py dx dy 1]
  unfold relVelX relVelY
  rw [sideAVelX_toReal hG u ⟨j, hj⟩, sideAVelY_toReal hG u ⟨j, hj⟩]
  unfold AssemblyRat.toReal JointRat.toReal
  dsimp only
  simp only [Fin.getElem_fin]
  cases hopt : (G.joints[j]'hj).blkA with
  | none =>
    simp only [evalLin]
    push_cast; ring
  | some a =>
    have ha : a < G.blocks.size := hblkA_lt a hopt
    have hgetA : G.blocks.getD a ⟨0,0,0,0,0,0,0,0⟩ = G.blocks[a]'ha := by
      simp [Array.getD, ha]
    simp only [ha, ↓reduceDIte]
    rw [hgetA, evalLin_pointVelDotLin u sPlus sMinus a ha px py dx dy (-1)]
    push_cast; ring

lemma evalLin_staticGenLin {G : AssemblyRat} (hG : G.valid = true)
    (lam : ℝ) (r : Fin G.joints.size → JointForce) (p : Fin (4 * G.joints.size + 1)) :
    evalLin (zReal lam r) (staticGenLin G p.val) = staticGen (G.toReal hG) r p := by
  unfold staticGenLin staticGen
  by_cases hp : p.val < 4 * G.joints.size
  · simp only [hp, ↓reduceDIte]
    have hjlt : p.val / 4 < G.joints.size := by omega
    have h0 : 2 + 3 * (p.val / 4) < numStaticVars G := by unfold numStaticVars; omega
    have h1 : 2 + 3 * (p.val / 4) + 1 < numStaticVars G := by unfold numStaticVars; omega
    have h2 : 2 + 3 * (p.val / 4) + 2 < numStaticVars G := by unfold numStaticVars; omega
    have hrp := zReal_rPlus lam r ⟨p.val / 4, hjlt⟩
    have hrm := zReal_rMinus lam r ⟨p.val / 4, hjlt⟩
    have hsh := zReal_shear lam r ⟨p.val / 4, hjlt⟩
    dsimp only at hrp hrm hsh
    have hmod : p.val % 4 = 0 ∨ p.val % 4 = 1 ∨ p.val % 4 = 2 ∨ p.val % 4 = 3 := by omega
    rcases hmod with hm | hm | hm | hm
    · simp only [hm, evalLin, h0, h1, h2, ↓reduceDIte, hrp, hrm, hsh,
        yPlus, JointForce.normal, AssemblyRat.toReal, JointRat.toReal, Fin.getElem_fin]
      push_cast; ring
    · simp only [hm, evalLin, h0, h1, h2, ↓reduceDIte, hrp, hrm, hsh,
        yMinus, JointForce.normal, AssemblyRat.toReal, JointRat.toReal, Fin.getElem_fin]
      push_cast; ring
    · simp only [hm, evalLin, h0, ↓reduceDIte, hrp]
      push_cast; ring
    · simp only [hm, evalLin, h1, ↓reduceDIte, hrm]
      push_cast; ring
  · have heq : p.val = 4 * G.joints.size := by omega
    have h0 : 0 < numStaticVars G := by unfold numStaticVars; omega
    simp only [heq, Nat.lt_irrefl, ↓reduceDIte, ↓reduceIte]
    simp [evalLin, h0, zReal_zero]

lemma evalLin_kinGenLin {G : AssemblyRat} (hG : G.valid = true)
    (u : Fin G.blocks.size → BlockVel) (sPlus sMinus : Fin G.joints.size → ℝ)
    (q : Fin (4 * G.joints.size + 1)) :
    evalLin (wReal u sPlus sMinus) (kinGenLin G q.val) = kinGen (G.toReal hG) u sPlus sMinus q := by
  unfold kinGenLin kinGen
  by_cases hq : q.val < 4 * G.joints.size
  · simp only [hq, ↓reduceDIte]
    have hjlt : q.val / 4 < G.joints.size := by omega
    have h0 : 1 + 3 * G.blocks.size + 2 * (q.val / 4) < numKinVars G := by unfold numKinVars; omega
    have h1 : 1 + 3 * G.blocks.size + 2 * (q.val / 4) + 1 < numKinVars G := by unfold numKinVars; omega
    have hsp := wReal_sPlus u sPlus sMinus ⟨q.val / 4, hjlt⟩
    have hsm := wReal_sMinus u sPlus sMinus ⟨q.val / 4, hjlt⟩
    dsimp only at hsp hsm
    have hmod : q.val % 4 = 0 ∨ q.val % 4 = 1 ∨ q.val % 4 = 2 ∨ q.val % 4 = 3 := by omega
    rcases hmod with hm | hm | hm | hm
    · simp only [hm, evalLin, h0, ↓reduceDIte, hsp]
      push_cast; ring
    · simp only [hm, evalLin, h1, ↓reduceDIte, hsm]
      push_cast; ring
    · simp only [hm]
      rw [evalLin_relVelDotLin hG u sPlus sMinus (q.val / 4) hjlt]
      unfold gapPlus Joint.pxPlus Joint.pyPlus Joint.tx Joint.ty
      unfold JointRat.pxPlus JointRat.pyPlus JointRat.tx JointRat.ty AssemblyRat.toReal JointRat.toReal
      simp only [Fin.getElem_fin]; push_cast; ring
    · simp only [hm]
      rw [evalLin_relVelDotLin hG u sPlus sMinus (q.val / 4) hjlt]
      unfold gapMinus Joint.pxMinus Joint.pyMinus Joint.tx Joint.ty
      unfold JointRat.pxMinus JointRat.pyMinus JointRat.tx JointRat.ty AssemblyRat.toReal JointRat.toReal
      simp only [Fin.getElem_fin]; push_cast; ring
  · have heq : q.val = 4 * G.joints.size := by omega
    have h0 : 0 < numKinVars G := by unfold numKinVars; omega
    simp only [heq, Nat.lt_irrefl, ↓reduceDIte, ↓reduceIte]
    simp [evalLin, h0, wReal_zero]

private lemma list_sum_finRange_eq_finset_sum {n : Nat} (f : Fin n → ℝ) :
    ((List.finRange n).map f).sum = ∑ i : Fin n, f i := by
  rw [Fin.sum_univ_def]

private lemma toReal_blkB_eq {G : AssemblyRat} (hG : G.valid = true)
    (j : Fin G.joints.size) (k : Fin G.blocks.size) :
    ((G.toReal hG).joints j).blkB = k ↔ (G.joints[j]).blkB = k.val := by
  unfold AssemblyRat.toReal JointRat.toReal; simp [Fin.ext_iff]

private lemma toReal_blkA_eq {G : AssemblyRat} (hG : G.valid = true)
    (j : Fin G.joints.size) (k : Fin G.blocks.size) :
    ((G.toReal hG).joints j).blkA = some k ↔ (G.joints[j]).blkA = some k.val := by
  unfold AssemblyRat.toReal JointRat.toReal
  dsimp only
  exact optFin_eq_some _ _ k

lemma evalLin_eqResLin {G : AssemblyRat} (hG : G.valid = true)
    (lam : ℝ) (r : Fin G.joints.size → JointForce) (e : Nat) (he : e < 3 * G.blocks.size) :
    let k : Fin G.blocks.size := ⟨e / 3, by omega⟩
    evalLin (zReal lam r) (eqResLin G e) =
      match e % 3 with
      | 0 => eqResX (G.toReal hG) lam r k
      | 1 => eqResY (G.toReal hG) lam r k
      | _ => eqResM (G.toReal hG) lam r k := by
  have hklt : e / 3 < G.blocks.size := by omega
  let k : Fin G.blocks.size := ⟨e / 3, hklt⟩
  unfold eqResLin
  simp only [he, ↓reduceDIte]
  rw [evalLin_append, evalLin_flatMap, list_sum_finRange_eq_finset_sum]
  have h0 : 0 < numStaticVars G := by unfold numStaticVars; omega
  have h1 : 1 < numStaticVars G := by unfold numStaticVars; omega
  have hmod : e % 3 = 0 ∨ e % 3 = 1 ∨ e % 3 = 2 := by omega
  rcases hmod with hm | hm | hm
  · simp only [hm, evalLin, h0, h1, ↓reduceDIte, zReal_zero, zReal_one, eqResX]
    have hsum : (∑ j : Fin G.joints.size, evalLin (zReal lam r) (jointEqContrib (G.blocks[e / 3]'hklt) (e / 3) j.val (G.joints[j]) 0)) =
        ∑ j : Fin G.joints.size, jointFxOn ((G.toReal hG).joints j) (r j) k := by
      apply Finset.sum_congr rfl; intro j _
      have hj0 : 2 + 3 * j.val < numStaticVars G := by unfold numStaticVars; omega
      have hj1 : 2 + 3 * j.val + 1 < numStaticVars G := by unfold numStaticVars; omega
      have hj2 : 2 + 3 * j.val + 2 < numStaticVars G := by unfold numStaticVars; omega
      simp only [jointEqContrib, evalLin, hj0, hj1, hj2, ↓reduceDIte, zReal_rPlus, zReal_rMinus, zReal_shear]
      unfold jointFxOn
      simp only [toReal_blkB_eq hG j k, toReal_blkA_eq hG j k]
      dsimp only [k]
      unfold JointForce.normal Joint.tx JointRat.tx AssemblyRat.toReal JointRat.toReal
      by_cases hb : (G.joints[j]).blkB = e / 3 <;> by_cases ha : (G.joints[j]).blkA = some (e / 3) <;>
        simp only [hb, ha, ↓reduceIte] <;> push_cast <;> ring
    rw [hsum]
    unfold AssemblyRat.toReal BlockRat.toReal; simp only [k, Fin.getElem_fin]; ring
  · simp only [hm, evalLin, h0, h1, ↓reduceDIte, zReal_zero, zReal_one, eqResY]
    have hsum : (∑ j : Fin G.joints.size, evalLin (zReal lam r) (jointEqContrib (G.blocks[e / 3]'hklt) (e / 3) j.val (G.joints[j]) 1)) =
        ∑ j : Fin G.joints.size, jointFyOn ((G.toReal hG).joints j) (r j) k := by
      apply Finset.sum_congr rfl; intro j _
      have hj0 : 2 + 3 * j.val < numStaticVars G := by unfold numStaticVars; omega
      have hj1 : 2 + 3 * j.val + 1 < numStaticVars G := by unfold numStaticVars; omega
      have hj2 : 2 + 3 * j.val + 2 < numStaticVars G := by unfold numStaticVars; omega
      simp only [jointEqContrib, evalLin, hj0, hj1, hj2, ↓reduceDIte, zReal_rPlus, zReal_rMinus, zReal_shear]
      unfold jointFyOn
      simp only [toReal_blkB_eq hG j k, toReal_blkA_eq hG j k]
      dsimp only [k]
      unfold JointForce.normal Joint.ty JointRat.ty AssemblyRat.toReal JointRat.toReal
      by_cases hb : (G.joints[j]).blkB = e / 3 <;> by_cases ha : (G.joints[j]).blkA = some (e / 3) <;>
        simp only [hb, ha, ↓reduceIte] <;> push_cast <;> ring
    rw [hsum]
    unfold AssemblyRat.toReal BlockRat.toReal; simp only [k, Fin.getElem_fin]; ring
  · simp only [hm, evalLin, h0, h1, ↓reduceDIte, zReal_zero, zReal_one, eqResM]
    have hsum : (∑ j : Fin G.joints.size, evalLin (zReal lam r) (jointEqContrib (G.blocks[e / 3]'hklt) (e / 3) j.val (G.joints[j]) 2)) =
        ∑ j : Fin G.joints.size, jointMzOn ((G.toReal hG).blocks k) ((G.toReal hG).joints j) (r j) k := by
      apply Finset.sum_congr rfl; intro j _
      have hj0 : 2 + 3 * j.val < numStaticVars G := by unfold numStaticVars; omega
      have hj1 : 2 + 3 * j.val + 1 < numStaticVars G := by unfold numStaticVars; omega
      have hj2 : 2 + 3 * j.val + 2 < numStaticVars G := by unfold numStaticVars; omega
      simp only [jointEqContrib, evalLin, hj0, hj1, hj2, ↓reduceDIte, zReal_rPlus, zReal_rMinus, zReal_shear]
      unfold jointMzOn
      simp only [toReal_blkB_eq hG j k, toReal_blkA_eq hG j k]
      dsimp only [k]
      unfold momentAbout momentRat Joint.pxPlus Joint.pyPlus Joint.pxMinus Joint.pyMinus
        Joint.tx Joint.ty JointRat.pxPlus JointRat.pyPlus JointRat.pxMinus JointRat.pyMinus
        JointRat.tx JointRat.ty AssemblyRat.toReal BlockRat.toReal JointRat.toReal
      dsimp only
      simp only [Fin.getElem_fin]
      by_cases hb : (G.joints[j.val]).blkB = e / 3 <;> by_cases ha : (G.joints[j.val]).blkA = some (e / 3) <;>
        simp only [hb, ha, ↓reduceIte] <;> push_cast <;> ring
    rw [hsum]
    unfold AssemblyRat.toReal BlockRat.toReal; simp only [k, Fin.getElem_fin]; ring

lemma evalLin_kinEqLin_zero {G : AssemblyRat} (hG : G.valid = true)
    (u : Fin G.blocks.size → BlockVel) (sPlus sMinus : Fin G.joints.size → ℝ)
    (hk : KinematicallyAdmissible (G.toReal hG) u sPlus sMinus) :
    evalLin (wReal u sPlus sMinus) (kinEqLin G 0) = 0 := by
  unfold kinEqLin
  simp only [↓reduceIte]
  rw [evalLin_append, evalLin_flatMap, list_sum_finRange_eq_finset_sum]
  have h0 : 0 < numKinVars G := by unfold numKinVars; omega
  have hhead : evalLin (wReal u sPlus sMinus) [(0, -1)] = -1 := by
    simp [evalLin, h0, wReal_zero]
  have hsum : (∑ k : Fin G.blocks.size,
      evalLin (wReal u sPlus sMinus)
        [(1 + 3 * k.val, (G.blocks[k]).f1x),
         (1 + 3 * k.val + 1, (G.blocks[k]).f1y),
         (1 + 3 * k.val + 2, (G.blocks[k]).m1)]) = livePower (G.toReal hG) u := by
    unfold livePower
    apply Finset.sum_congr rfl; intro k _
    have hk0 : 1 + 3 * k.val < numKinVars G := by unfold numKinVars; omega
    have hk1 : 1 + 3 * k.val + 1 < numKinVars G := by unfold numKinVars; omega
    have hk2 : 1 + 3 * k.val + 2 < numKinVars G := by unfold numKinVars; omega
    simp only [evalLin, hk0, hk1, hk2, ↓reduceDIte, wReal_vx, wReal_vy, wReal_omega,
      AssemblyRat.toReal, BlockRat.toReal]
    ring
  rw [hhead, hsum, hk.live_norm]
  ring

lemma evalLin_kinEqLin_slip {G : AssemblyRat} (hG : G.valid = true)
    (u : Fin G.blocks.size → BlockVel) (sPlus sMinus : Fin G.joints.size → ℝ)
    (hk : KinematicallyAdmissible (G.toReal hG) u sPlus sMinus)
    (t : Nat) (ht_pos : t ≠ 0) (ht : t - 1 < G.joints.size) :
    evalLin (wReal u sPlus sMinus) (kinEqLin G t) = 0 := by
  unfold kinEqLin
  simp only [ht_pos, ↓reduceIte, ht, ↓reduceDIte]
  rw [evalLin_append]
  have hsp : 1 + 3 * G.blocks.size + 2 * (t - 1) < numKinVars G := by unfold numKinVars; omega
  have hsm : 1 + 3 * G.blocks.size + 2 * (t - 1) + 1 < numKinVars G := by unfold numKinVars; omega
  have hwsp := wReal_sPlus u sPlus sMinus ⟨t - 1, ht⟩
  have hwsm := wReal_sMinus u sPlus sMinus ⟨t - 1, ht⟩
  dsimp only at hwsp hwsm
  have h1 := evalLin_relVelDotLin hG u sPlus sMinus (t - 1) ht
    (G.joints[t - 1]'ht).jx (G.joints[t - 1]'ht).jy (G.joints[t - 1]'ht).tx (G.joints[t - 1]'ht).ty
  have hslip : slipVel (G.toReal hG).blocks u ((G.toReal hG).joints ⟨t - 1, ht⟩) =
      evalLin (wReal u sPlus sMinus)
        (relVelDotLin G (G.joints[t - 1]'ht) (G.joints[t - 1]'ht).jx (G.joints[t - 1]'ht).jy (G.joints[t - 1]'ht).tx (G.joints[t - 1]'ht).ty) := by
    rw [h1]
    unfold slipVel Joint.tx Joint.ty JointRat.tx JointRat.ty AssemblyRat.toReal JointRat.toReal
    simp only [Fin.getElem_fin]; push_cast; ring
  have htail : evalLin (wReal u sPlus sMinus)
      [(1 + 3 * G.blocks.size + 2 * (t - 1), -1), (1 + 3 * G.blocks.size + 2 * (t - 1) + 1, 1)] =
      -(sPlus ⟨t - 1, ht⟩) + sMinus ⟨t - 1, ht⟩ := by
    simp only [evalLin, hsp, hsm, ↓reduceDIte, hwsp, hwsm]
    push_cast; ring
  rw [← hslip, htail, hk.slip_decomp ⟨t - 1, ht⟩]
  ring

/-! ### 4. Flat Exact-Rational Bilinear Accumulator & Soundness Theorem -/

/-- Total bounds-safe array indexing into `Array ℚ`. -/
def arrGet (M : Array ℚ) (i : Nat) : ℚ :=
  if h : i < M.size then M[i] else 0

/-- Add `delta` to entry `(a, b)` of a flat `ns × nk` matrix `M`. -/
def matAddEntry (ns nk a b : Nat) (delta : ℚ) (M : Array ℚ) : Array ℚ :=
  if a < ns ∧ b < nk then
    let idx := a * nk + b
    if h : idx < M.size then M.set idx (M[idx] + delta) h else M
  else M

/-- Subtract `scale * (ls ⊗ lk)` from flat `ns × nk` matrix `M`. -/
def matSubOuter (ns nk : Nat) (scale : ℚ) (ls lk : LinForm) (M : Array ℚ) : Array ℚ :=
  ls.foldl (fun acc (a, ca) =>
    lk.foldl (fun acc2 (b, cb) =>
      matAddEntry ns nk a b (-(scale * ca * cb)) acc2) acc) M

/-- Evaluate a flat `ns × nk` matrix `M` as a real bilinear form `z^T M w`. -/
def evalMat {ns nk : Nat} (z : Fin ns → ℝ) (w : Fin nk → ℝ) (M : Array ℚ) : ℝ :=
  ∑ a : Fin ns, ∑ b : Fin nk, ((arrGet M (a.val * nk + b.val) : ℚ) : ℝ) * (z a * w b)

private lemma matAddEntry_size (ns nk a b : Nat) (delta : ℚ) (M : Array ℚ) :
    (matAddEntry ns nk a b delta M).size = M.size := by
  unfold matAddEntry
  split_ifs <;> try simp
  split_ifs <;> simp

private lemma matSubOuter_size (ns nk : Nat) (scale : ℚ) (ls lk : LinForm) (M : Array ℚ) :
    (matSubOuter ns nk scale ls lk M).size = M.size := by
  unfold matSubOuter
  induction ls generalizing M with
  | nil => rfl
  | cons hd tl ih =>
    rcases hd with ⟨a, ca⟩
    simp only [List.foldl_cons]
    rw [ih]
    clear ih tl
    induction lk generalizing M with
    | nil => rfl
    | cons hd2 tl2 ih2 =>
      rcases hd2 with ⟨b, cb⟩
      simp only [List.foldl_cons]
      rw [ih2, matAddEntry_size]

private lemma idx_injective {ns nk : Nat} {a a' : Fin ns} {b b' : Fin nk}
    (h : a.val * nk + b.val = a'.val * nk + b'.val) : a = a' ∧ b = b' := by
  have h1 : (a.val * nk + b.val) / nk = a.val := by
    rw [Nat.mul_comm, Nat.mul_add_div (by omega), Nat.div_eq_of_lt b.isLt, Nat.add_zero]
  have h2 : (a'.val * nk + b'.val) / nk = a'.val := by
    rw [Nat.mul_comm, Nat.mul_add_div (by omega), Nat.div_eq_of_lt b'.isLt, Nat.add_zero]
  have ha : a.val = a'.val := by rw [← h1, h, h2]
  have hb : b.val = b'.val := by
    have hmul : a.val * nk = a'.val * nk := congrArg (· * nk) ha
    omega
  exact ⟨Fin.ext ha, Fin.ext hb⟩

private lemma evalMat_matAddEntry {ns nk : Nat} (z : Fin ns → ℝ) (w : Fin nk → ℝ)
    (M : Array ℚ) (hsize : M.size = ns * nk) (a b : Nat) (delta : ℚ) :
    evalMat z w (matAddEntry ns nk a b delta M) =
      evalMat z w M + (if ha : a < ns then if hb : b < nk then (delta : ℝ) * (z ⟨a, ha⟩ * w ⟨b, hb⟩) else 0 else 0) := by
  by_cases hab : a < ns ∧ b < nk
  · rcases hab with ⟨ha, hb⟩
    have hidx : a * nk + b < M.size := by
      rw [hsize]
      calc a * nk + b < a * nk + nk := by omega
        _ = (a + 1) * nk := by ring
        _ ≤ ns * nk := Nat.mul_le_mul_right nk ha
    have hset : matAddEntry ns nk a b delta M = M.set (a * nk + b) (M[a * nk + b]'hidx + delta) hidx := by
      unfold matAddEntry; simp [ha, hb, hidx]
    rw [hset]
    simp only [ha, hb, ↓reduceDIte]
    unfold evalMat
    have hterm : ∀ (a' : Fin ns) (b' : Fin nk),
        ((arrGet (M.set (a * nk + b) (M[a * nk + b]'hidx + delta) hidx) (a'.val * nk + b'.val) : ℚ) : ℝ) * (z a' * w b') =
        ((arrGet M (a'.val * nk + b'.val) : ℚ) : ℝ) * (z a' * w b') +
        (if a' = ⟨a, ha⟩ ∧ b' = ⟨b, hb⟩ then (delta : ℝ) * (z a' * w b') else 0) := by
      intro a' b'
      have hidx' : a'.val * nk + b'.val < M.size := by
        rw [hsize]
        calc a'.val * nk + b'.val < a'.val * nk + nk := by omega
          _ = (a'.val + 1) * nk := by ring
          _ ≤ ns * nk := Nat.mul_le_mul_right nk a'.isLt
      have hidx'_set : a'.val * nk + b'.val < (M.set (a * nk + b) (M[a * nk + b]'hidx + delta) hidx).size := by
        simpa using hidx'
      by_cases heq : a' = ⟨a, ha⟩ ∧ b' = ⟨b, hb⟩
      · rcases heq with ⟨rfl, rfl⟩
        simp only [and_self, ↓reduceIte, arrGet, hidx', hidx'_set, ↓reduceDIte, Array.getElem_set_self]
        push_cast; ring
      · have hne : a * nk + b ≠ a'.val * nk + b'.val := by
          intro hsame
          have := idx_injective (a := ⟨a, ha⟩) (a' := a') (b := ⟨b, hb⟩) (b' := b') hsame
          exact heq ⟨this.1.symm, this.2.symm⟩
        simp only [heq, ↓reduceIte, add_zero, arrGet, hidx', hidx'_set, ↓reduceDIte]
        rw [Array.getElem_set_ne (h := hne)]
    simp_rw [hterm, Finset.sum_add_distrib]
    congr 1
    have hdelta : (∑ a' : Fin ns, ∑ b' : Fin nk,
        if a' = ⟨a, ha⟩ ∧ b' = ⟨b, hb⟩ then (delta : ℝ) * (z a' * w b') else 0) =
        (delta : ℝ) * (z ⟨a, ha⟩ * w ⟨b, hb⟩) := by
      rw [Finset.sum_eq_single ⟨a, ha⟩]
      · rw [Finset.sum_eq_single ⟨b, hb⟩]
        · simp
        · intro b' _ hnb; simp [hnb]
        · intro h; exact absurd (Finset.mem_univ _) h
      · intro a' _ hna
        apply Finset.sum_eq_zero; intro b' _; simp [hna]
      · intro h; exact absurd (Finset.mem_univ _) h
    exact hdelta
  · have hno : matAddEntry ns nk a b delta M = M := by
      unfold matAddEntry; simp [hab]
    rw [hno]
    by_cases ha : a < ns
    · have hb : ¬ (b < nk) := fun hb => hab ⟨ha, hb⟩
      simp [ha, hb]
    · simp [ha]

private lemma evalMat_matSubOuter_inner {ns nk : Nat} (z : Fin ns → ℝ) (w : Fin nk → ℝ)
    (M : Array ℚ) (hsize : M.size = ns * nk) (scale : ℚ) (a : Nat) (ca : ℚ) (lk : LinForm) :
    evalMat z w (lk.foldl (fun acc2 (b, cb) => matAddEntry ns nk a b (-(scale * ca * cb)) acc2) M) =
      evalMat z w M - (scale : ℝ) * (if ha : a < ns then (ca : ℝ) * z ⟨a, ha⟩ else 0) * evalLin w lk := by
  induction lk generalizing M with
  | nil => simp [evalLin]
  | cons hd tl ih =>
    rcases hd with ⟨b, cb⟩
    simp only [List.foldl_cons, evalLin]
    have hs1 : (matAddEntry ns nk a b (-(scale * ca * cb)) M).size = ns * nk := by
      rw [matAddEntry_size, hsize]
    rw [ih _ hs1, evalMat_matAddEntry z w M hsize]
    by_cases ha : a < ns <;> by_cases hb : b < nk <;> simp only [ha, hb, ↓reduceDIte] <;> push_cast <;> ring

lemma evalMat_matSubOuter {ns nk : Nat} (z : Fin ns → ℝ) (w : Fin nk → ℝ)
    (M : Array ℚ) (hsize : M.size = ns * nk) (scale : ℚ) (ls lk : LinForm) :
    evalMat z w (matSubOuter ns nk scale ls lk M) =
      evalMat z w M - (scale : ℝ) * evalLin z ls * evalLin w lk := by
  unfold matSubOuter
  induction ls generalizing M with
  | nil => simp [evalLin]
  | cons hd tl ih =>
    rcases hd with ⟨a, ca⟩
    simp only [List.foldl_cons, evalLin]
    have hs1 : (lk.foldl (fun acc2 (b, cb) => matAddEntry ns nk a b (-(scale * ca * cb)) acc2) M).size = ns * nk := by
      have := matSubOuter_size ns nk scale [(a, ca)] lk M
      simpa [matSubOuter] using this.trans hsize
    rw [ih _ hs1, evalMat_matSubOuter_inner z w M hsize]
    ring

/-! ### 5. Exact-Rational Certificate Structures, Checker, and End-to-End Soundness Theorem -/

/-- Exact-rational degree-2 Positivstellensatz leaf certificate (zero external matrix trust). -/
structure LeafCertRat where
  bound : ℚ
  /-- Sparse `(p, q, c)` multipliers for `c * staticGen p * kinGen q`. -/
  multC : List (Nat × Nat × ℚ)
  /-- Sparse `(e, kVar, α)` multipliers for `α * eqRes_e * w_{kVar}` (`e < 3*nb`, `kVar < nk`). -/
  multEq : List (Nat × Nat × ℚ)
  /-- Sparse `(sVar, t, β)` multipliers for `β * z_{sVar} * kinEq_t` (`sVar < ns`, `t < 1+nj`). -/
  multKinEq : List (Nat × Nat × ℚ)
  /-- Sparse `(sVar, q, γ)` multipliers for `γ * z_{sVar} * kinGen q` where `q` is forced zero on this leaf. -/
  multZeroK : List (Nat × Nat × ℚ)
  deriving Repr

/-- Exact-rational big-M-free sign-disjunction certificate tree. -/
inductive SignSplitTreeRat where
  | leaf (cert : LeafCertRat)
  | splitSlip (j : Nat) (left right : SignSplitTreeRat)
  deriving Repr

def SignSplitTreeRat.bound : SignSplitTreeRat → ℚ
  | .leaf cert => cert.bound
  | .splitSlip _ l r => min l.bound r.bound

/-- Build the exact `ℚ` bilinear residual matrix for a `LeafCertRat` against raw geometry `G`. -/
def checkLeafRatMat (G : AssemblyRat) (leaf : LeafCertRat) : Array ℚ :=
  let ns := numStaticVars G
  let nk := numKinVars G
  let m0 := Array.replicate (ns * nk) (0 : ℚ)
  let m1 := matAddEntry ns nk 1 0 1 m0
  let m2 := matAddEntry ns nk 0 0 (-leaf.bound) m1
  let m3 := leaf.multC.foldl (fun acc (p, q, c) =>
    matSubOuter ns nk c (staticGenLin G p) (kinGenLin G q) acc) m2
  let m4 := leaf.multEq.foldl (fun acc (e, kVar, α) =>
    matSubOuter ns nk α (eqResLin G e) [(kVar, 1)] acc) m3
  let m5 := leaf.multKinEq.foldl (fun acc (sVar, t, β) =>
    matSubOuter ns nk β [(sVar, 1)] (kinEqLin G t) acc) m4
  leaf.multZeroK.foldl (fun acc (sVar, q, γ) =>
    matSubOuter ns nk γ [(sVar, 1)] (kinGenLin G q) acc) m5

/-- Check validity of a single `LeafCertRat` against raw geometry `G` and forced zero list `activeZeros`. -/
def checkLeafRat (G : AssemblyRat) (activeZeros : List Nat) (leaf : LeafCertRat) : Bool :=
  let ns := numStaticVars G
  let nk := numKinVars G
  let nb := G.blocks.size
  let nj := G.joints.size
  let okC := leaf.multC.all (fun (p, q, c) =>
    decide (p < 4 * nj + 1) && decide (q < 4 * nj + 1) &&
    (if (p == q && p < 4 * nj) || activeZeros.contains q then true else decide (0 ≤ c)))
  let okEq := leaf.multEq.all (fun (e, kVar, _) => decide (e < 3 * nb) && decide (kVar < nk))
  let okKinEq := leaf.multKinEq.all (fun (sVar, t, _) => decide (sVar < ns) && decide (t < 1 + nj))
  let okZeroK := leaf.multZeroK.all (fun (sVar, q, _) =>
    decide (sVar < ns) && decide (q < 4 * nj) && activeZeros.contains q)
  okC && okEq && okKinEq && okZeroK && (checkLeafRatMat G leaf).all (· == 0)

def checkTreeRatAux (G : AssemblyRat) (activeZeros : List Nat) : SignSplitTreeRat → Bool
  | .leaf cert => checkLeafRat G activeZeros cert
  | .splitSlip j l r =>
      decide (j < G.joints.size) &&
      checkTreeRatAux G ((4 * j) :: activeZeros) l &&
      checkTreeRatAux G ((4 * j + 1) :: activeZeros) r

/-- Top-level exact-rational end-to-end certificate tree verifier. -/
def checkTreeRat (G : AssemblyRat) (tree : SignSplitTreeRat) : Bool :=
  G.valid && checkTreeRatAux G [] tree

/-! ### 6. End-to-End Soundness Proof over `ℝ` (Zero `sorry`, Core Axioms Only!) -/

private lemma foldl_matSubOuter_size {α : Type} (ns nk : Nat) (xs : List α)
    (f : α → ℚ × LinForm × LinForm) (M : Array ℚ) :
    (xs.foldl (fun acc x => let (s, ls, lk) := f x; matSubOuter ns nk s ls lk acc) M).size = M.size := by
  induction xs generalizing M with
  | nil => rfl
  | cons x xs ih =>
    simp only [List.foldl_cons]
    rw [ih, matSubOuter_size]

private lemma foldl_matSubOuter_eval {α : Type} {ns nk : Nat} (z : Fin ns → ℝ) (w : Fin nk → ℝ)
    (xs : List α) (f : α → ℚ × LinForm × LinForm) (M : Array ℚ) (hsize : M.size = ns * nk) :
    evalMat z w (xs.foldl (fun acc x => let (s, ls, lk) := f x; matSubOuter ns nk s ls lk acc) M) =
      evalMat z w M - (xs.map (fun x => let (s, ls, lk) := f x; (s : ℝ) * evalLin z ls * evalLin w lk)).sum := by
  induction xs generalizing M with
  | nil => simp
  | cons x xs ih =>
    simp only [List.foldl_cons, List.map_cons, List.sum_cons]
    have hs1 : (matSubOuter ns nk (f x).1 (f x).2.1 (f x).2.2 M).size = ns * nk := by
      rw [matSubOuter_size, hsize]
    rw [ih _ hs1, evalMat_matSubOuter z w M hsize]
    ring

private lemma evalMat_all_zero {ns nk : Nat} (z : Fin ns → ℝ) (w : Fin nk → ℝ)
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
  rw [hget]
  norm_num

private lemma list_sum_nonneg (xs : List ℝ) (h : ∀ x ∈ xs, 0 ≤ x) : 0 ≤ xs.sum := by
  induction xs with
  | nil => simp
  | cons x xs ih =>
    simp only [List.sum_cons]
    exact add_nonneg (h x (by simp)) (ih (fun y hy => h y (by simp [hy])))

private lemma list_sum_eq_zero (xs : List ℝ) (h : ∀ x ∈ xs, x = 0) : xs.sum = 0 := by
  induction xs with
  | nil => simp
  | cons x xs ih =>
    simp only [List.sum_cons]
    rw [h x (by simp), ih (fun y hy => h y (by simp [hy])), zero_add]

theorem checkLeafRat_sound {G : AssemblyRat} (hG : G.valid = true)
    (activeZeros : List Nat) (leaf : LeafCertRat)
    (hcheck : checkLeafRat G activeZeros leaf = true)
    (cs : CollapseState (G.toReal hG))
    (hact : ∀ q : Nat, activeZeros.contains q = true →
      ∀ hq : q < 4 * G.joints.size + 1, kinGen (G.toReal hG) cs.u cs.sPlus cs.sMinus ⟨q, hq⟩ = 0) :
    (leaf.bound : ℝ) ≤ cs.lam := by
  unfold checkLeafRat at hcheck
  simp only [Bool.and_eq_true] at hcheck
  rcases hcheck with ⟨⟨⟨⟨hokC, hokEq⟩, hokKinEq⟩, hokZeroK⟩, hzero_all⟩
  let z := zReal (G := G) cs.lam cs.r
  let w := wReal (G := G) cs.u cs.sPlus cs.sMinus
  let ns := numStaticVars G
  let nk := numKinVars G
  have h0s : 0 < ns := by unfold ns numStaticVars; omega
  have h1s : 1 < ns := by unfold ns numStaticVars; omega
  have h0k : 0 < nk := by unfold nk numKinVars; omega
  let m0 := Array.replicate (ns * nk) (0 : ℚ)
  let m1 := matAddEntry ns nk 1 0 1 m0
  let m2 := matAddEntry ns nk 0 0 (-leaf.bound) m1
  let m3 := leaf.multC.foldl (fun acc (p, q, c) => matSubOuter ns nk c (staticGenLin G p) (kinGenLin G q) acc) m2
  let m4 := leaf.multEq.foldl (fun acc (e, kVar, α) => matSubOuter ns nk α (eqResLin G e) [(kVar, 1)] acc) m3
  let m5 := leaf.multKinEq.foldl (fun acc (sVar, t, β) => matSubOuter ns nk β [(sVar, 1)] (kinEqLin G t) acc) m4
  let m6 := leaf.multZeroK.foldl (fun acc (sVar, q, γ) => matSubOuter ns nk γ [(sVar, 1)] (kinGenLin G q) acc) m5
  have hm6_eq : m6 = checkLeafRatMat G leaf := rfl
  have hs0 : m0.size = ns * nk := Array.size_replicate
  have hs1 : m1.size = ns * nk := (matAddEntry_size _ _ _ _ _ _).trans hs0
  have hs2 : m2.size = ns * nk := (matAddEntry_size _ _ _ _ _ _).trans hs1
  have hs3 : m3.size = ns * nk :=
    (foldl_matSubOuter_size ns nk leaf.multC (fun (p, q, c) => (c, staticGenLin G p, kinGenLin G q)) m2).trans hs2
  have hs4 : m4.size = ns * nk :=
    (foldl_matSubOuter_size ns nk leaf.multEq (fun (e, kVar, α) => (α, eqResLin G e, [(kVar, 1)])) m3).trans hs3
  have hs5 : m5.size = ns * nk :=
    (foldl_matSubOuter_size ns nk leaf.multKinEq (fun (sVar, t, β) => (β, [(sVar, 1)], kinEqLin G t)) m4).trans hs4
  have hev0 : evalMat z w m0 = 0 := by
    apply evalMat_all_zero
    rw [Array.all_eq_true]; intro i hi; simp [m0]
  have hev1 : evalMat z w m1 = cs.lam := by
    rw [show m1 = matAddEntry ns nk 1 0 1 m0 from rfl, evalMat_matAddEntry z w m0 hs0, hev0]
    dsimp only [ns, nk] at h1s h0k ⊢
    simp only [h1s, h0k, ↓reduceDIte, z, w, zReal_one, wReal_zero]
    norm_num
  have hev2 : evalMat z w m2 = cs.lam - (leaf.bound : ℝ) := by
    rw [show m2 = matAddEntry ns nk 0 0 (-leaf.bound) m1 from rfl, evalMat_matAddEntry z w m1 hs1, hev1]
    dsimp only [ns, nk] at h0s h0k ⊢
    simp only [h0s, h0k, ↓reduceDIte, z, w, zReal_zero, wReal_zero]
    push_cast; ring
  have hev3 : evalMat z w m3 = cs.lam - (leaf.bound : ℝ) -
      (leaf.multC.map (fun (p, q, c) => (c : ℝ) * evalLin z (staticGenLin G p) * evalLin w (kinGenLin G q))).sum := by
    have := foldl_matSubOuter_eval z w leaf.multC (fun (p, q, c) => (c, staticGenLin G p, kinGenLin G q)) m2 hs2
    rw [hev2] at this; exact this
  have hev4 : evalMat z w m4 = evalMat z w m3 -
      (leaf.multEq.map (fun (e, kVar, α) => (α : ℝ) * evalLin z (eqResLin G e) * evalLin w [(kVar, 1)])).sum :=
    foldl_matSubOuter_eval z w leaf.multEq (fun (e, kVar, α) => (α, eqResLin G e, [(kVar, 1)])) m3 hs3
  have hev5 : evalMat z w m5 = evalMat z w m4 -
      (leaf.multKinEq.map (fun (sVar, t, β) => (β : ℝ) * evalLin z [(sVar, 1)] * evalLin w (kinEqLin G t))).sum :=
    foldl_matSubOuter_eval z w leaf.multKinEq (fun (sVar, t, β) => (β, [(sVar, 1)], kinEqLin G t)) m4 hs4
  have hev6 : evalMat z w m6 = evalMat z w m5 -
      (leaf.multZeroK.map (fun (sVar, q, γ) => (γ : ℝ) * evalLin z [(sVar, 1)] * evalLin w (kinGenLin G q))).sum :=
    foldl_matSubOuter_eval z w leaf.multZeroK (fun (sVar, q, γ) => (γ, [(sVar, 1)], kinGenLin G q)) m5 hs5
  have hzero6 : evalMat z w m6 = 0 := by
    rw [hm6_eq]; exact evalMat_all_zero z w (checkLeafRatMat G leaf) hzero_all
  have hsumEq0 : (leaf.multEq.map (fun (e, kVar, α) => (α : ℝ) * evalLin z (eqResLin G e) * evalLin w [(kVar, 1)])).sum = 0 := by
    apply list_sum_eq_zero
    intro x hx
    rw [List.mem_map] at hx
    rcases hx with ⟨⟨e, kVar, α⟩, hmem, rfl⟩
    dsimp only
    have hbounds := (List.all_eq_true.mp hokEq) (e, kVar, α) hmem
    simp only [Bool.and_eq_true, decide_eq_true_eq] at hbounds
    have heq := evalLin_eqResLin hG cs.lam cs.r e hbounds.1
    have hres0 : evalLin z (eqResLin G e) = 0 := by
      dsimp only [z]
      rw [heq]
      have hmod : e % 3 = 0 ∨ e % 3 = 1 ∨ e % 3 = 2 := by omega
      rcases hmod with hm | hm | hm
      · simp [hm, cs.stat.eqX]
      · simp [hm, cs.stat.eqY]
      · simp [hm, cs.stat.eqM]
    rw [hres0]; ring
  have hsumKinEq0 : (leaf.multKinEq.map (fun (sVar, t, β) => (β : ℝ) * evalLin z [(sVar, 1)] * evalLin w (kinEqLin G t))).sum = 0 := by
    apply list_sum_eq_zero
    intro x hx
    rw [List.mem_map] at hx
    rcases hx with ⟨⟨sVar, t, β⟩, hmem, rfl⟩
    dsimp only
    have hbounds := (List.all_eq_true.mp hokKinEq) (sVar, t, β) hmem
    simp only [Bool.and_eq_true, decide_eq_true_eq] at hbounds
    have hres0 : evalLin w (kinEqLin G t) = 0 := by
      by_cases ht0 : t = 0
      · rw [ht0]; exact evalLin_kinEqLin_zero hG cs.u cs.sPlus cs.sMinus cs.kin
      · exact evalLin_kinEqLin_slip hG cs.u cs.sPlus cs.sMinus cs.kin t ht0 (by omega)
    rw [hres0]; ring
  have hsumZeroK0 : (leaf.multZeroK.map (fun (sVar, q, γ) => (γ : ℝ) * evalLin z [(sVar, 1)] * evalLin w (kinGenLin G q))).sum = 0 := by
    apply list_sum_eq_zero
    intro x hx
    rw [List.mem_map] at hx
    rcases hx with ⟨⟨sVar, q, γ⟩, hmem, rfl⟩
    dsimp only
    have hbounds := (List.all_eq_true.mp hokZeroK) (sVar, q, γ) hmem
    simp only [Bool.and_eq_true, decide_eq_true_eq] at hbounds
    have hq : q < 4 * G.joints.size + 1 := by omega
    have hk0 : evalLin w (kinGenLin G q) = 0 := by
      dsimp only [w]
      rw [evalLin_kinGenLin hG cs.u cs.sPlus cs.sMinus ⟨q, hq⟩]
      exact hact q hbounds.2 hq
    rw [hk0]; ring
  have hsumC_nn : 0 ≤ (leaf.multC.map (fun (p, q, c) =>
      (c : ℝ) * evalLin z (staticGenLin G p) * evalLin w (kinGenLin G q))).sum := by
    apply list_sum_nonneg
    intro x hx
    rw [List.mem_map] at hx
    rcases hx with ⟨⟨p, q, c⟩, hmem, rfl⟩
    have hbounds := (List.all_eq_true.mp hokC) (p, q, c) hmem
    simp only [Bool.and_eq_true, decide_eq_true_eq] at hbounds
    rcases hbounds with ⟨⟨hp, hq⟩, hsign⟩
    dsimp only [z, w]
    rw [evalLin_staticGenLin hG cs.lam cs.r ⟨p, hp⟩,
        evalLin_kinGenLin hG cs.u cs.sPlus cs.sMinus ⟨q, hq⟩]
    by_cases hdiag : p = q ∧ p < 4 * G.joints.size
    · rcases hdiag with ⟨rfl, hplt⟩
      have hdz := diag_comp_zero cs ⟨p, hp⟩ hplt
      have : (c : ℝ) * staticGen (G.toReal hG) cs.r ⟨p, hp⟩ *
          kinGen (G.toReal hG) cs.u cs.sPlus cs.sMinus ⟨p, hq⟩ =
          (c : ℝ) * (staticGen (G.toReal hG) cs.r ⟨p, hp⟩ *
          kinGen (G.toReal hG) cs.u cs.sPlus cs.sMinus ⟨p, hp⟩) := by ring
      rw [this, hdz, mul_zero]
    · by_cases hactq : activeZeros.contains q = true
      · rw [hact q hactq hq, mul_zero]
      · have hcond : ((p == q && p < 4 * G.joints.size) || activeZeros.contains q) = false := by
          simp only [Bool.or_eq_false_iff, Bool.and_eq_false_iff, beq_eq_false_iff_ne,
            decide_eq_false_iff_not]
          refine ⟨?_, ?_⟩
          · by_cases hpq : p = q
            · right; intro hlt; exact hdiag ⟨hpq, hlt⟩
            · left; exact hpq
          · cases h : activeZeros.contains q <;> simp_all
        rw [hcond] at hsign
        simp only [Bool.false_eq_true, ↓reduceIte, decide_eq_true_eq] at hsign
        have hc : (0 : ℝ) ≤ (c : ℝ) := by exact_mod_cast hsign
        have hs := staticGen_nonneg cs.stat ⟨p, hp⟩
        have hk := kinGen_nonneg cs.kin ⟨q, hq⟩
        exact mul_nonneg (mul_nonneg hc hs) hk
  linarith

private theorem checkTreeRatAux_sound {G : AssemblyRat} (hG : G.valid = true)
    (tree : SignSplitTreeRat) (activeZeros : List Nat)
    (hcheck : checkTreeRatAux G activeZeros tree = true)
    (cs : CollapseState (G.toReal hG))
    (honesided : ∀ j, cs.sPlus j = 0 ∨ cs.sMinus j = 0)
    (hact : ∀ q : Nat, activeZeros.contains q = true →
      ∀ hq : q < 4 * G.joints.size + 1, kinGen (G.toReal hG) cs.u cs.sPlus cs.sMinus ⟨q, hq⟩ = 0) :
    (tree.bound : ℝ) ≤ cs.lam := by
  induction tree generalizing activeZeros with
  | leaf cert =>
    exact checkLeafRat_sound hG activeZeros cert hcheck cs hact
  | splitSlip j l r ihl ihr =>
    unfold checkTreeRatAux at hcheck
    simp only [Bool.and_eq_true, decide_eq_true_eq] at hcheck
    rcases hcheck with ⟨⟨hj, hl⟩, hr⟩
    dsimp [SignSplitTreeRat.bound]
    rw [Rat.cast_min]
    rcases honesided ⟨j, hj⟩ with hsp | hsm
    · refine le_trans (min_le_left _ _) ?_
      apply ihl ((4 * j) :: activeZeros) hl
      intro q hqmem hqlt
      simp only [List.contains_cons, Bool.or_eq_true, beq_iff_eq] at hqmem
      rcases hqmem with rfl | hprev
      · unfold kinGen
        have hlt : 4 * j < 4 * G.joints.size := by omega
        have hdiv : (4 * j) / 4 = j := by omega
        have hmod : (4 * j) % 4 = 0 := by omega
        simp [hlt, hdiv, hmod, hsp]
      · exact hact q hprev hqlt
    · refine le_trans (min_le_right _ _) ?_
      apply ihr ((4 * j + 1) :: activeZeros) hr
      intro q hqmem hqlt
      simp only [List.contains_cons, Bool.or_eq_true, beq_iff_eq] at hqmem
      rcases hqmem with rfl | hprev
      · unfold kinGen
        have hlt : 4 * j + 1 < 4 * G.joints.size := by omega
        have hdiv : (4 * j + 1) / 4 = j := by omega
        have hmod : (4 * j + 1) % 4 = 1 := by omega
        simp [hlt, hdiv, hmod, hsm]
      · exact hact q hprev hqlt

/-- **Theorem (End-to-End Soundness of Exact-Rational Geometry-to-Bound Verification):**
If `checkTreeRat G tree = true`, then `G` is valid planar block/joint geometry AND EVERY physical
non-associative collapse state `cs : CollapseState (G.toReal hG)` satisfies
`(tree.bound : ℝ) ≤ cs.lam`! -/
theorem checkTreeRat_sound {G : AssemblyRat} {tree : SignSplitTreeRat}
    (hcheck : checkTreeRat G tree = true) :
    ∃ hG : G.valid = true, ∀ cs : CollapseState (G.toReal hG), (tree.bound : ℝ) ≤ cs.lam := by
  unfold checkTreeRat at hcheck
  simp only [Bool.and_eq_true] at hcheck
  rcases hcheck with ⟨hG, htree⟩
  refine ⟨hG, fun cs => ?_⟩
  rcases collapse_one_sided_slip cs with ⟨cs', hlam, _, _, hone⟩
  rw [← hlam]
  exact checkTreeRatAux_sound hG tree [] htree cs' hone (by intro _ h; cases h)

end FrictionalDuality
