import GeomechanicsLimit.CohesiveContact
import Mathlib.Data.Rat.Cast.Defs
import Mathlib.Data.Rat.Cast.Order

/-!
# End-to-End Exact Rational Geometry-to-Bound Certificate Verifier for Cohesive-Frictional
# Non-Associative Geomechanics (`(c, φ, ψ)`)

Constructs all static equilibrium equations, dilated endpoint opening gaps
`d± = g±(u) - η_j(s_j⁺ + s_j⁻)`, tangential slips `v_t = s_j⁺ - s_j⁻`, and cohesive-frictional
Mohr-Coulomb slacks `y± = 2 c_j h_j + μ_j N_j ± V_j` directly from raw rational wedge/block
geometry (`GeoAssemblyRat`) inside Lean 4, verifies sparse exact-`ℚ` Positivstellensatz
sign-disjunction trees (`GeoSignSplitTreeRat`), and proves end-to-end soundness over `ℝ`:

```
theorem checkGeoTreeRat_sound :
  checkGeoTreeRat G tree = true →
  ∃ hG : G.valid = true, ∀ cs : GeoCollapseState (G.toReal hG), (tree.bound : ℝ) ≤ cs.lam
```

Zero trust is placed in any external matrix assembler, LP solver, or certificate generator.
-/

namespace GeomechanicsLimit

open scoped BigOperators

/-! ### 1. Raw Exact-Rational Geotechnical Geometry & Cast to `GeoAssembly` over `ℝ` -/

structure GeoBlockRat where
  cx : ℚ
  cy : ℚ
  f0x : ℚ
  f0y : ℚ
  m0 : ℚ
  f1x : ℚ
  f1y : ℚ
  m1 : ℚ
  deriving Repr, BEq

structure GeoJointRat where
  blkA : Option Nat
  blkB : Nat
  jx : ℚ
  jy : ℚ
  nx : ℚ
  ny : ℚ
  halfLen : ℚ
  cohesion : ℚ
  mu : ℚ
  eta : ℚ
  deriving Repr, BEq

structure GeoAssemblyRat where
  blocks : Array GeoBlockRat
  joints : Array GeoJointRat
  deriving Repr, BEq

def GeoJointRat.tx (jt : GeoJointRat) : ℚ := -jt.ny
def GeoJointRat.ty (jt : GeoJointRat) : ℚ := jt.nx
def GeoJointRat.pxPlus (jt : GeoJointRat) : ℚ := jt.jx + jt.halfLen * jt.tx
def GeoJointRat.pyPlus (jt : GeoJointRat) : ℚ := jt.jy + jt.halfLen * jt.ty
def GeoJointRat.pxMinus (jt : GeoJointRat) : ℚ := jt.jx - jt.halfLen * jt.tx
def GeoJointRat.pyMinus (jt : GeoJointRat) : ℚ := jt.jy - jt.halfLen * jt.ty
def GeoJointRat.cohesiveCap (jt : GeoJointRat) : ℚ := jt.cohesion * (2 * jt.halfLen)

def GeoJointRat.valid (nb : Nat) (jt : GeoJointRat) : Bool :=
  decide (jt.blkB < nb) &&
  (match jt.blkA with | none => true | some a => decide (a < nb)) &&
  decide (0 < jt.halfLen) &&
  decide (0 ≤ jt.cohesion) &&
  decide (0 < jt.mu) &&
  decide (0 ≤ jt.eta) &&
  decide (jt.eta ≤ jt.mu)

def GeoAssemblyRat.valid (G : GeoAssemblyRat) : Bool :=
  (List.finRange G.joints.size).all (fun j => (G.joints[j]).valid G.blocks.size)

lemma GeoAssemblyRat.joint_valid {G : GeoAssemblyRat} (hG : G.valid = true)
    (j : Fin G.joints.size) : (G.joints[j]).valid G.blocks.size = true := by
  unfold GeoAssemblyRat.valid at hG
  rw [List.all_eq_true] at hG
  exact hG j (List.mem_finRange j)

def GeoBlockRat.toReal (b : GeoBlockRat) : GeoBlock where
  cx := (b.cx : ℝ)
  cy := (b.cy : ℝ)
  f0x := (b.f0x : ℝ)
  f0y := (b.f0y : ℝ)
  m0 := (b.m0 : ℝ)
  f1x := (b.f1x : ℝ)
  f1y := (b.f1y : ℝ)
  m1 := (b.m1 : ℝ)

private def optFinGeo {nb : Nat} :
    (a : Option Nat) → (match a with | none => True | some x => x < nb) → Option (Fin nb)
  | none, _ => none
  | some x, hx => some ⟨x, hx⟩

private lemma optFinGeo_eq_some {nb : Nat} (a : Option Nat)
    (h : match a with | none => True | some x => x < nb) (k : Fin nb) :
    optFinGeo a h = some k ↔ a = some k.val := by
  cases a with
  | none => simp [optFinGeo]
  | some x => simp [optFinGeo, Fin.ext_iff]

def GeoJointRat.toReal {nb : Nat} (jt : GeoJointRat) (hjt : jt.valid nb = true) : GeoJoint nb :=
  have h1 : jt.blkB < nb := by
    unfold GeoJointRat.valid at hjt; simp only [Bool.and_eq_true, decide_eq_true_eq] at hjt
    exact hjt.1.1.1.1.1.1
  have hA : match jt.blkA with | none => True | some a => a < nb := by
    unfold GeoJointRat.valid at hjt; simp only [Bool.and_eq_true, decide_eq_true_eq] at hjt
    cases hopt : jt.blkA with
    | none => trivial
    | some a =>
      have := hjt.1.1.1.1.1.2
      rw [hopt] at this
      simpa using this
  have hh : 0 < jt.halfLen := by
    unfold GeoJointRat.valid at hjt; simp only [Bool.and_eq_true, decide_eq_true_eq] at hjt
    exact hjt.1.1.1.1.2
  have hc : 0 ≤ jt.cohesion := by
    unfold GeoJointRat.valid at hjt; simp only [Bool.and_eq_true, decide_eq_true_eq] at hjt
    exact hjt.1.1.1.2
  have hm : 0 < jt.mu := by
    unfold GeoJointRat.valid at hjt; simp only [Bool.and_eq_true, decide_eq_true_eq] at hjt
    exact hjt.1.1.2
  have he0 : 0 ≤ jt.eta := by
    unfold GeoJointRat.valid at hjt; simp only [Bool.and_eq_true, decide_eq_true_eq] at hjt
    exact hjt.1.2
  have hem : jt.eta ≤ jt.mu := by
    unfold GeoJointRat.valid at hjt; simp only [Bool.and_eq_true, decide_eq_true_eq] at hjt
    exact hjt.2
  { blkA := optFinGeo jt.blkA hA
    blkB := ⟨jt.blkB, h1⟩
    jx := (jt.jx : ℝ)
    jy := (jt.jy : ℝ)
    nx := (jt.nx : ℝ)
    ny := (jt.ny : ℝ)
    halfLen := (jt.halfLen : ℝ)
    cohesion := (jt.cohesion : ℝ)
    mu := (jt.mu : ℝ)
    eta := (jt.eta : ℝ)
    halfLen_pos := by exact_mod_cast hh
    cohesion_nonneg := by exact_mod_cast hc
    mu_pos := by exact_mod_cast hm
    eta_nonneg := by exact_mod_cast he0
    eta_le_mu := by exact_mod_cast hem }

def GeoAssemblyRat.toReal (G : GeoAssemblyRat) (hG : G.valid = true) :
    GeoAssembly G.blocks.size G.joints.size where
  blocks := fun k => (G.blocks[k]).toReal
  joints := fun j => (G.joints[j]).toReal (G.joint_valid hG j)

/-! ### 2. Raw Unconstrained Static/Kinematic Bases & Sparse Exact-Rational Linear Forms -/

def geoNumStaticVars (G : GeoAssemblyRat) : Nat := 2 + 3 * G.joints.size
def geoNumKinVars (G : GeoAssemblyRat) : Nat := 1 + 3 * G.blocks.size + 2 * G.joints.size

abbrev GeoLinForm := List (Nat × ℚ)

def geoEvalLin {n : Nat} (v : Fin n → ℝ) : GeoLinForm → ℝ
  | [] => 0
  | (i, c) :: rest => (if h : i < n then (c : ℝ) * v ⟨i, h⟩ else 0) + geoEvalLin v rest

lemma geoEvalLin_append {n : Nat} (v : Fin n → ℝ) (l1 l2 : GeoLinForm) :
    geoEvalLin v (l1 ++ l2) = geoEvalLin v l1 + geoEvalLin v l2 := by
  induction l1 with
  | nil => simp [geoEvalLin]
  | cons hd tl ih =>
    rcases hd with ⟨i, c⟩
    simp only [List.cons_append, geoEvalLin, ih]
    ring

lemma geoEvalLin_flatMap {α : Type} {n : Nat} (v : Fin n → ℝ) (xs : List α) (f : α → GeoLinForm) :
    geoEvalLin v (xs.flatMap f) = (xs.map (fun x => geoEvalLin v (f x))).sum := by
  induction xs with
  | nil => simp [geoEvalLin]
  | cons x xs ih =>
    simp only [List.flatMap_cons, List.map_cons, List.sum_cons, geoEvalLin_append, ih]

def geoZReal {G : GeoAssemblyRat} (lam : ℝ) (r : Fin G.joints.size → GeoJointForce) :
    Fin (geoNumStaticVars G) → ℝ := fun i =>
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

def geoWReal {G : GeoAssemblyRat} (u : Fin G.blocks.size → GeoBlockVel)
    (sPlus sMinus : Fin G.joints.size → ℝ) : Fin (geoNumKinVars G) → ℝ := fun i =>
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

def geoPointVelDotLin (k : Nat) (b : GeoBlockRat) (px py dx dy sgn : ℚ) : GeoLinForm :=
  let base := 1 + 3 * k
  [(base,     sgn * dx),
   (base + 1, sgn * dy),
   (base + 2, sgn * (dy * (px - b.cx) - dx * (py - b.cy)))]

def geoRelVelDotLin (G : GeoAssemblyRat) (jt : GeoJointRat) (px py dx dy : ℚ) : GeoLinForm :=
  let bB := G.blocks.getD jt.blkB ⟨0,0,0,0,0,0,0,0⟩
  let posPart := geoPointVelDotLin jt.blkB bB px py dx dy 1
  let negPart := match jt.blkA with
    | none => []
    | some a =>
      let bA := G.blocks.getD a ⟨0,0,0,0,0,0,0,0⟩
      geoPointVelDotLin a bA px py dx dy (-1)
  posPart ++ negPart

/-- Sparse exact-`ℚ` linear form for static generator `p` (`0 .. 4*nj`), including cohesion `c_j L_j` on `z₀ = 1`. -/
def geoStaticGenLin (G : GeoAssemblyRat) (p : Nat) : GeoLinForm :=
  let nj := G.joints.size
  if h : p < 4 * nj then
    let j := p / 4
    let jt := G.joints[j]'(by omega)
    let base := 2 + 3 * j
    match p % 4 with
    | 0 => [(0, jt.cohesiveCap), (base, jt.mu), (base + 1, jt.mu), (base + 2, 1)]
    | 1 => [(0, jt.cohesiveCap), (base, jt.mu), (base + 1, jt.mu), (base + 2, -1)]
    | 2 => [(base, 1)]
    | _ => [(base + 1, 1)]
  else if p = 4 * nj then
    [(0, 1)]
  else []

/-- Sparse exact-`ℚ` linear form for dilated kinematic generator `q` (`0 .. 4*nj`), including
`-η_j (s_j⁺ + s_j⁻)` on `d_j⁺` and `d_j⁻`. -/
def geoKinGenLin (G : GeoAssemblyRat) (q : Nat) : GeoLinForm :=
  let nb := G.blocks.size
  let nj := G.joints.size
  if h : q < 4 * nj then
    let j := q / 4
    let jt := G.joints[j]'(by omega)
    let sBase := 1 + 3 * nb + 2 * j
    match q % 4 with
    | 0 => [(sBase, 1)]
    | 1 => [(sBase + 1, 1)]
    | 2 => geoRelVelDotLin G jt jt.pxPlus jt.pyPlus jt.nx jt.ny ++ [(sBase, -jt.eta), (sBase + 1, -jt.eta)]
    | _ => geoRelVelDotLin G jt jt.pxMinus jt.pyMinus jt.nx jt.ny ++ [(sBase, -jt.eta), (sBase + 1, -jt.eta)]
  else if q = 4 * nj then
    [(0, 1)]
  else []

def geoMomentRat (cx cy px py fx fy : ℚ) : ℚ :=
  (px - cx) * fy - (py - cy) * fx

def geoJointEqContrib (b : GeoBlockRat) (k : Nat) (j : Nat) (jt : GeoJointRat) (comp : Nat) :
    GeoLinForm :=
  let sgn : ℚ := (if jt.blkB = k then 1 else 0) - (if jt.blkA = some k then 1 else 0)
  let base := 2 + 3 * j
  match comp with
  | 0 => [(base, sgn * jt.nx), (base + 1, sgn * jt.nx), (base + 2, sgn * jt.tx)]
  | 1 => [(base, sgn * jt.ny), (base + 1, sgn * jt.ny), (base + 2, sgn * jt.ty)]
  | _ =>
    let mp := geoMomentRat b.cx b.cy jt.pxPlus jt.pyPlus jt.nx jt.ny
    let mm := geoMomentRat b.cx b.cy jt.pxMinus jt.pyMinus jt.nx jt.ny
    let mv := geoMomentRat b.cx b.cy jt.jx jt.jy jt.tx jt.ty
    [(base, sgn * mp), (base + 1, sgn * mm), (base + 2, sgn * mv)]

def geoEqResLin (G : GeoAssemblyRat) (e : Nat) : GeoLinForm :=
  if h : e < 3 * G.blocks.size then
    let k := e / 3
    let comp := e % 3
    let b := G.blocks[k]'(by omega)
    let ext : GeoLinForm := match comp with
      | 0 => [(0, b.f0x), (1, b.f1x)]
      | 1 => [(0, b.f0y), (1, b.f1y)]
      | _ => [(0, b.m0),  (1, b.m1)]
    let jointsPart : GeoLinForm :=
      (List.finRange G.joints.size).flatMap (fun j => geoJointEqContrib b k j.val (G.joints[j]) comp)
    ext ++ jointsPart
  else []

def geoKinEqLin (G : GeoAssemblyRat) (t : Nat) : GeoLinForm :=
  let nb := G.blocks.size
  let nj := G.joints.size
  if t = 0 then
    ([(0, (-1 : ℚ))] : GeoLinForm) ++ (List.finRange nb).flatMap (fun k =>
      let b := G.blocks[k]
      let base := 1 + 3 * k.val
      [(base, b.f1x), (base + 1, b.f1y), (base + 2, b.m1)])
  else if h : t - 1 < nj then
    let j := t - 1
    let jt := G.joints[j]'h
    let sBase := 1 + 3 * nb + 2 * j
    geoRelVelDotLin G jt jt.jx jt.jy jt.tx jt.ty ++ [(sBase, -1), (sBase + 1, 1)]
  else []

/-! ### 3. Evaluation Correctness Lemmas (`ℚ` Forms = Exact `CohesiveContact.lean` Definitions over `ℝ`) -/

private lemma geoZReal_zero {G : GeoAssemblyRat} (lam : ℝ) (r : Fin G.joints.size → GeoJointForce) :
    geoZReal lam r ⟨0, by unfold geoNumStaticVars; omega⟩ = 1 := by
  unfold geoZReal; simp

private lemma geoZReal_one {G : GeoAssemblyRat} (lam : ℝ) (r : Fin G.joints.size → GeoJointForce) :
    geoZReal lam r ⟨1, by unfold geoNumStaticVars; omega⟩ = lam := by
  unfold geoZReal; simp

private lemma geoZReal_rPlus {G : GeoAssemblyRat} (lam : ℝ) (r : Fin G.joints.size → GeoJointForce)
    (j : Fin G.joints.size) :
    geoZReal lam r ⟨2 + 3 * j.val, by unfold geoNumStaticVars; omega⟩ = (r j).rPlus := by
  unfold geoZReal; dsimp only
  have hne0 : 2 + 3 * j.val ≠ 0 := by omega
  have hne1 : 2 + 3 * j.val ≠ 1 := by omega
  have hdiv : (2 + 3 * j.val - 2) / 3 = j.val := by omega
  have hmod : (2 + 3 * j.val - 2) % 3 = 0 := by omega
  simp only [hne0, hne1, hdiv, hmod, j.isLt, Fin.eta, ↓reduceIte, ↓reduceDIte]

private lemma geoZReal_rMinus {G : GeoAssemblyRat} (lam : ℝ) (r : Fin G.joints.size → GeoJointForce)
    (j : Fin G.joints.size) :
    geoZReal lam r ⟨2 + 3 * j.val + 1, by unfold geoNumStaticVars; omega⟩ = (r j).rMinus := by
  unfold geoZReal; dsimp only
  have hne0 : 2 + 3 * j.val + 1 ≠ 0 := by omega
  have hne1 : 2 + 3 * j.val + 1 ≠ 1 := by omega
  have hdiv : (2 + 3 * j.val + 1 - 2) / 3 = j.val := by omega
  have hmod : (2 + 3 * j.val + 1 - 2) % 3 = 1 := by omega
  simp only [hne0, hne1, hdiv, hmod, j.isLt, Fin.eta, ↓reduceIte, ↓reduceDIte]

private lemma geoZReal_shear {G : GeoAssemblyRat} (lam : ℝ) (r : Fin G.joints.size → GeoJointForce)
    (j : Fin G.joints.size) :
    geoZReal lam r ⟨2 + 3 * j.val + 2, by unfold geoNumStaticVars; omega⟩ = (r j).shear := by
  unfold geoZReal; dsimp only
  have hne0 : 2 + 3 * j.val + 2 ≠ 0 := by omega
  have hne1 : 2 + 3 * j.val + 2 ≠ 1 := by omega
  have hdiv : (2 + 3 * j.val + 2 - 2) / 3 = j.val := by omega
  have hmod : (2 + 3 * j.val + 2 - 2) % 3 = 2 := by omega
  simp only [hne0, hne1, hdiv, hmod, j.isLt, Fin.eta, ↓reduceIte, ↓reduceDIte]

private lemma geoWReal_zero {G : GeoAssemblyRat} (u : Fin G.blocks.size → GeoBlockVel)
    (sPlus sMinus : Fin G.joints.size → ℝ) :
    geoWReal u sPlus sMinus ⟨0, by unfold geoNumKinVars; omega⟩ = 1 := by
  unfold geoWReal; simp

private lemma geoWReal_vx {G : GeoAssemblyRat} (u : Fin G.blocks.size → GeoBlockVel)
    (sPlus sMinus : Fin G.joints.size → ℝ) (k : Fin G.blocks.size) :
    geoWReal u sPlus sMinus ⟨1 + 3 * k.val, by unfold geoNumKinVars; omega⟩ = (u k).vx := by
  unfold geoWReal; dsimp only
  have hne0 : 1 + 3 * k.val ≠ 0 := by omega
  have hlt : 1 + 3 * k.val - 1 < 3 * G.blocks.size := by omega
  have hdiv : (1 + 3 * k.val - 1) / 3 = k.val := by omega
  have hmod : (1 + 3 * k.val - 1) % 3 = 0 := by omega
  simp only [hne0, hlt, hdiv, hmod, Fin.eta, ↓reduceIte, ↓reduceDIte]

private lemma geoWReal_vy {G : GeoAssemblyRat} (u : Fin G.blocks.size → GeoBlockVel)
    (sPlus sMinus : Fin G.joints.size → ℝ) (k : Fin G.blocks.size) :
    geoWReal u sPlus sMinus ⟨1 + 3 * k.val + 1, by unfold geoNumKinVars; omega⟩ = (u k).vy := by
  unfold geoWReal; dsimp only
  have hne0 : 1 + 3 * k.val + 1 ≠ 0 := by omega
  have hlt : 1 + 3 * k.val + 1 - 1 < 3 * G.blocks.size := by omega
  have hdiv : (1 + 3 * k.val + 1 - 1) / 3 = k.val := by omega
  have hmod : (1 + 3 * k.val + 1 - 1) % 3 = 1 := by omega
  simp only [hne0, hlt, hdiv, hmod, Fin.eta, ↓reduceIte, ↓reduceDIte]

private lemma geoWReal_omega {G : GeoAssemblyRat} (u : Fin G.blocks.size → GeoBlockVel)
    (sPlus sMinus : Fin G.joints.size → ℝ) (k : Fin G.blocks.size) :
    geoWReal u sPlus sMinus ⟨1 + 3 * k.val + 2, by unfold geoNumKinVars; omega⟩ = (u k).omega := by
  unfold geoWReal; dsimp only
  have hne0 : 1 + 3 * k.val + 2 ≠ 0 := by omega
  have hlt : 1 + 3 * k.val + 2 - 1 < 3 * G.blocks.size := by omega
  have hdiv : (1 + 3 * k.val + 2 - 1) / 3 = k.val := by omega
  have hmod : (1 + 3 * k.val + 2 - 1) % 3 = 2 := by omega
  simp only [hne0, hlt, hdiv, hmod, Fin.eta, ↓reduceIte, ↓reduceDIte]

private lemma geoWReal_sPlus {G : GeoAssemblyRat} (u : Fin G.blocks.size → GeoBlockVel)
    (sPlus sMinus : Fin G.joints.size → ℝ) (j : Fin G.joints.size) :
    geoWReal u sPlus sMinus ⟨1 + 3 * G.blocks.size + 2 * j.val, by unfold geoNumKinVars; omega⟩ =
      sPlus j := by
  unfold geoWReal; dsimp only
  have hne0 : 1 + 3 * G.blocks.size + 2 * j.val ≠ 0 := by omega
  have hge : ¬ (1 + 3 * G.blocks.size + 2 * j.val - 1 < 3 * G.blocks.size) := by omega
  have hdiv : (1 + 3 * G.blocks.size + 2 * j.val - 1 - 3 * G.blocks.size) / 2 = j.val := by omega
  have hmod : (1 + 3 * G.blocks.size + 2 * j.val - 1 - 3 * G.blocks.size) % 2 = 0 := by omega
  simp only [hne0, hge, hdiv, hmod, j.isLt, Fin.eta, ↓reduceIte, ↓reduceDIte]

private lemma geoWReal_sMinus {G : GeoAssemblyRat} (u : Fin G.blocks.size → GeoBlockVel)
    (sPlus sMinus : Fin G.joints.size → ℝ) (j : Fin G.joints.size) :
    geoWReal u sPlus sMinus ⟨1 + 3 * G.blocks.size + 2 * j.val + 1, by unfold geoNumKinVars; omega⟩ =
      sMinus j := by
  unfold geoWReal; dsimp only
  have hne0 : 1 + 3 * G.blocks.size + 2 * j.val + 1 ≠ 0 := by omega
  have hge : ¬ (1 + 3 * G.blocks.size + 2 * j.val + 1 - 1 < 3 * G.blocks.size) := by omega
  have hdiv : (1 + 3 * G.blocks.size + 2 * j.val + 1 - 1 - 3 * G.blocks.size) / 2 = j.val := by omega
  have hmod : (1 + 3 * G.blocks.size + 2 * j.val + 1 - 1 - 3 * G.blocks.size) % 2 = 1 := by omega
  have hne_mod : (1 : Nat) ≠ 0 := by omega
  simp only [hne0, hge, hdiv, hmod, hne_mod, j.isLt, Fin.eta, ↓reduceIte, ↓reduceDIte]

private lemma geoEvalLin_pointVelDotLin {G : GeoAssemblyRat}
    (u : Fin G.blocks.size → GeoBlockVel) (sPlus sMinus : Fin G.joints.size → ℝ)
    (k : Nat) (hk : k < G.blocks.size) (px py dx dy sgn : ℚ) :
    geoEvalLin (geoWReal u sPlus sMinus) (geoPointVelDotLin k (G.blocks[k]'hk) px py dx dy sgn) =
    (sgn : ℝ) * (geoPointVelX (G.blocks[k]'hk).toReal (u ⟨k, hk⟩) (px : ℝ) (py : ℝ) * (dx : ℝ) +
                 geoPointVelY (G.blocks[k]'hk).toReal (u ⟨k, hk⟩) (px : ℝ) (py : ℝ) * (dy : ℝ)) := by
  have h0 : 1 + 3 * k < geoNumKinVars G := by unfold geoNumKinVars; omega
  have h1 : 1 + 3 * k + 1 < geoNumKinVars G := by unfold geoNumKinVars; omega
  have h2 : 1 + 3 * k + 2 < geoNumKinVars G := by unfold geoNumKinVars; omega
  have hvx := geoWReal_vx u sPlus sMinus ⟨k, hk⟩
  have hvy := geoWReal_vy u sPlus sMinus ⟨k, hk⟩
  have hom := geoWReal_omega u sPlus sMinus ⟨k, hk⟩
  dsimp only at hvx hvy hom
  simp only [geoPointVelDotLin, geoEvalLin, h0, h1, h2, ↓reduceDIte, hvx, hvy, hom]
  unfold geoPointVelX geoPointVelY GeoBlockRat.toReal
  dsimp only
  push_cast
  ring

private lemma optFinGeo_cases_clean {nb : Nat} (o : Option Nat)
    (ho : match o with | none => True | some x => x < nb) (f : Fin nb → ℝ) :
    (match optFinGeo o ho with | none => (0 : ℝ) | some k => f k) =
    Option.rec (0 : ℝ) (fun a => if ha : a < nb then f ⟨a, ha⟩ else 0) o := by
  cases o with
  | none => rfl
  | some a => simp [optFinGeo, ho]

private lemma geoSideAVelX_toReal {G : GeoAssemblyRat} (hG : G.valid = true)
    (u : Fin G.blocks.size → GeoBlockVel) (j : Fin G.joints.size) (px py : ℝ) :
    geoSideAVelX (G.toReal hG).blocks u ((G.toReal hG).joints j).blkA px py =
    Option.rec (0 : ℝ)
      (fun a => if ha : a < G.blocks.size then geoPointVelX (G.blocks[a]'ha).toReal (u ⟨a, ha⟩) px py else 0)
      (G.joints[j]).blkA := by
  unfold geoSideAVelX GeoAssemblyRat.toReal GeoJointRat.toReal
  dsimp only
  exact optFinGeo_cases_clean (G.joints[j]).blkA _ (fun k => geoPointVelX (G.blocks[k]).toReal (u k) px py)

private lemma geoSideAVelY_toReal {G : GeoAssemblyRat} (hG : G.valid = true)
    (u : Fin G.blocks.size → GeoBlockVel) (j : Fin G.joints.size) (px py : ℝ) :
    geoSideAVelY (G.toReal hG).blocks u ((G.toReal hG).joints j).blkA px py =
    Option.rec (0 : ℝ)
      (fun a => if ha : a < G.blocks.size then geoPointVelY (G.blocks[a]'ha).toReal (u ⟨a, ha⟩) px py else 0)
      (G.joints[j]).blkA := by
  unfold geoSideAVelY GeoAssemblyRat.toReal GeoJointRat.toReal
  dsimp only
  exact optFinGeo_cases_clean (G.joints[j]).blkA _ (fun k => geoPointVelY (G.blocks[k]).toReal (u k) px py)

private lemma geoEvalLin_relVelDotLin {G : GeoAssemblyRat} (hG : G.valid = true)
    (u : Fin G.blocks.size → GeoBlockVel) (sPlus sMinus : Fin G.joints.size → ℝ)
    (j : Nat) (hj : j < G.joints.size) (px py dx dy : ℚ) :
    geoEvalLin (geoWReal u sPlus sMinus) (geoRelVelDotLin G (G.joints[j]'hj) px py dx dy) =
    geoRelVelX (G.toReal hG).blocks u ((G.toReal hG).joints ⟨j, hj⟩) (px : ℝ) (py : ℝ) * (dx : ℝ) +
    geoRelVelY (G.toReal hG).blocks u ((G.toReal hG).joints ⟨j, hj⟩) (px : ℝ) (py : ℝ) * (dy : ℝ) := by
  have hjt := G.joint_valid hG ⟨j, hj⟩
  have hB : (G.joints[j]'hj).blkB < G.blocks.size := by
    unfold GeoJointRat.valid at hjt; simp only [Bool.and_eq_true, decide_eq_true_eq] at hjt
    exact hjt.1.1.1.1.1.1
  have hgetB : G.blocks.getD (G.joints[j]'hj).blkB ⟨0,0,0,0,0,0,0,0⟩ = G.blocks[(G.joints[j]'hj).blkB]'hB := by
    simp [Array.getD, hB]
  have hblkA_lt : ∀ a, (G.joints[j]'hj).blkA = some a → a < G.blocks.size := by
    intro a ha
    unfold GeoJointRat.valid at hjt; simp only [Bool.and_eq_true, decide_eq_true_eq] at hjt
    have h := hjt.1.1.1.1.1.2; rw [Fin.getElem_fin, ha] at h; simpa using h
  clear hjt
  unfold geoRelVelDotLin
  rw [geoEvalLin_append, hgetB, geoEvalLin_pointVelDotLin u sPlus sMinus (G.joints[j]'hj).blkB hB px py dx dy 1]
  unfold geoRelVelX geoRelVelY
  rw [geoSideAVelX_toReal hG u ⟨j, hj⟩, geoSideAVelY_toReal hG u ⟨j, hj⟩]
  unfold GeoAssemblyRat.toReal GeoJointRat.toReal
  dsimp only
  simp only [Fin.getElem_fin]
  cases hopt : (G.joints[j]'hj).blkA with
  | none =>
    simp only [geoEvalLin]
    push_cast; ring
  | some a =>
    have ha : a < G.blocks.size := hblkA_lt a hopt
    have hgetA : G.blocks.getD a ⟨0,0,0,0,0,0,0,0⟩ = G.blocks[a]'ha := by
      simp [Array.getD, ha]
    simp only [ha, ↓reduceDIte]
    rw [hgetA, geoEvalLin_pointVelDotLin u sPlus sMinus a ha px py dx dy (-1)]
    push_cast; ring

lemma geoEvalLin_staticGenLin {G : GeoAssemblyRat} (hG : G.valid = true)
    (lam : ℝ) (r : Fin G.joints.size → GeoJointForce) (p : Fin (4 * G.joints.size + 1)) :
    geoEvalLin (geoZReal lam r) (geoStaticGenLin G p.val) = geoStaticGen (G.toReal hG) r p := by
  unfold geoStaticGenLin geoStaticGen
  by_cases hp : p.val < 4 * G.joints.size
  · simp only [hp, ↓reduceDIte]
    have hjlt : p.val / 4 < G.joints.size := by omega
    have hz0 : 0 < geoNumStaticVars G := by unfold geoNumStaticVars; omega
    have h0 : 2 + 3 * (p.val / 4) < geoNumStaticVars G := by unfold geoNumStaticVars; omega
    have h1 : 2 + 3 * (p.val / 4) + 1 < geoNumStaticVars G := by unfold geoNumStaticVars; omega
    have h2 : 2 + 3 * (p.val / 4) + 2 < geoNumStaticVars G := by unfold geoNumStaticVars; omega
    have hzz := geoZReal_zero (G := G) lam r
    have hrp := geoZReal_rPlus lam r ⟨p.val / 4, hjlt⟩
    have hrm := geoZReal_rMinus lam r ⟨p.val / 4, hjlt⟩
    have hsh := geoZReal_shear lam r ⟨p.val / 4, hjlt⟩
    dsimp only at hzz hrp hrm hsh
    have hmod : p.val % 4 = 0 ∨ p.val % 4 = 1 ∨ p.val % 4 = 2 ∨ p.val % 4 = 3 := by omega
    rcases hmod with hm | hm | hm | hm
    · simp only [hm, geoEvalLin, hz0, h0, h1, h2, ↓reduceDIte, hzz, hrp, hrm, hsh,
        geoYPlus, GeoJoint.cohesiveCap, GeoJoint.length, GeoJointRat.cohesiveCap,
        GeoJointForce.normal, GeoAssemblyRat.toReal, GeoJointRat.toReal, Fin.getElem_fin]
      push_cast; ring
    · simp only [hm, geoEvalLin, hz0, h0, h1, h2, ↓reduceDIte, hzz, hrp, hrm, hsh,
        geoYMinus, GeoJoint.cohesiveCap, GeoJoint.length, GeoJointRat.cohesiveCap,
        GeoJointForce.normal, GeoAssemblyRat.toReal, GeoJointRat.toReal, Fin.getElem_fin]
      push_cast; ring
    · simp only [hm, geoEvalLin, h0, ↓reduceDIte, hrp]
      push_cast; ring
    · simp only [hm, geoEvalLin, h1, ↓reduceDIte, hrm]
      push_cast; ring
  · have heq : p.val = 4 * G.joints.size := by omega
    have h0 : 0 < geoNumStaticVars G := by unfold geoNumStaticVars; omega
    simp only [heq, Nat.lt_irrefl, ↓reduceDIte, ↓reduceIte]
    simp [geoEvalLin, h0, geoZReal_zero]

lemma geoEvalLin_kinGenLin {G : GeoAssemblyRat} (hG : G.valid = true)
    (u : Fin G.blocks.size → GeoBlockVel) (sPlus sMinus : Fin G.joints.size → ℝ)
    (q : Fin (4 * G.joints.size + 1)) :
    geoEvalLin (geoWReal u sPlus sMinus) (geoKinGenLin G q.val) =
      geoKinGen (G.toReal hG) u sPlus sMinus q := by
  unfold geoKinGenLin geoKinGen
  by_cases hq : q.val < 4 * G.joints.size
  · simp only [hq, ↓reduceDIte]
    have hjlt : q.val / 4 < G.joints.size := by omega
    have h0 : 1 + 3 * G.blocks.size + 2 * (q.val / 4) < geoNumKinVars G := by unfold geoNumKinVars; omega
    have h1 : 1 + 3 * G.blocks.size + 2 * (q.val / 4) + 1 < geoNumKinVars G := by unfold geoNumKinVars; omega
    have hsp := geoWReal_sPlus u sPlus sMinus ⟨q.val / 4, hjlt⟩
    have hsm := geoWReal_sMinus u sPlus sMinus ⟨q.val / 4, hjlt⟩
    dsimp only at hsp hsm
    have hmod : q.val % 4 = 0 ∨ q.val % 4 = 1 ∨ q.val % 4 = 2 ∨ q.val % 4 = 3 := by omega
    rcases hmod with hm | hm | hm | hm
    · simp only [hm, geoEvalLin, h0, ↓reduceDIte, hsp]
      push_cast; ring
    · simp only [hm, geoEvalLin, h1, ↓reduceDIte, hsm]
      push_cast; ring
    · simp only [hm]
      rw [geoEvalLin_append, geoEvalLin_relVelDotLin hG u sPlus sMinus (q.val / 4) hjlt]
      simp only [geoEvalLin, h0, h1, ↓reduceDIte, hsp, hsm]
      unfold geoDilGapPlus geoGapPlus GeoJoint.pxPlus GeoJoint.pyPlus GeoJoint.tx GeoJoint.ty
      unfold GeoJointRat.pxPlus GeoJointRat.pyPlus GeoJointRat.tx GeoJointRat.ty
        GeoAssemblyRat.toReal GeoJointRat.toReal
      simp only [Fin.getElem_fin]; push_cast; ring
    · simp only [hm]
      rw [geoEvalLin_append, geoEvalLin_relVelDotLin hG u sPlus sMinus (q.val / 4) hjlt]
      simp only [geoEvalLin, h0, h1, ↓reduceDIte, hsp, hsm]
      unfold geoDilGapMinus geoGapMinus GeoJoint.pxMinus GeoJoint.pyMinus GeoJoint.tx GeoJoint.ty
      unfold GeoJointRat.pxMinus GeoJointRat.pyMinus GeoJointRat.tx GeoJointRat.ty
        GeoAssemblyRat.toReal GeoJointRat.toReal
      simp only [Fin.getElem_fin]; push_cast; ring
  · have heq : q.val = 4 * G.joints.size := by omega
    have h0 : 0 < geoNumKinVars G := by unfold geoNumKinVars; omega
    simp only [heq, Nat.lt_irrefl, ↓reduceDIte, ↓reduceIte]
    simp [geoEvalLin, h0, geoWReal_zero]

private lemma geo_list_sum_finRange_eq_finset_sum {n : Nat} (f : Fin n → ℝ) :
    ((List.finRange n).map f).sum = ∑ i : Fin n, f i := by
  rw [Fin.sum_univ_def]

private lemma geo_toReal_blkB_eq {G : GeoAssemblyRat} (hG : G.valid = true)
    (j : Fin G.joints.size) (k : Fin G.blocks.size) :
    ((G.toReal hG).joints j).blkB = k ↔ (G.joints[j]).blkB = k.val := by
  unfold GeoAssemblyRat.toReal GeoJointRat.toReal; simp [Fin.ext_iff]

private lemma geo_toReal_blkA_eq {G : GeoAssemblyRat} (hG : G.valid = true)
    (j : Fin G.joints.size) (k : Fin G.blocks.size) :
    ((G.toReal hG).joints j).blkA = some k ↔ (G.joints[j]).blkA = some k.val := by
  unfold GeoAssemblyRat.toReal GeoJointRat.toReal
  dsimp only
  exact optFinGeo_eq_some _ _ k

lemma geoEvalLin_eqResLin {G : GeoAssemblyRat} (hG : G.valid = true)
    (lam : ℝ) (r : Fin G.joints.size → GeoJointForce) (e : Nat) (he : e < 3 * G.blocks.size) :
    let k : Fin G.blocks.size := ⟨e / 3, by omega⟩
    geoEvalLin (geoZReal lam r) (geoEqResLin G e) =
      match e % 3 with
      | 0 => geoEqResX (G.toReal hG) lam r k
      | 1 => geoEqResY (G.toReal hG) lam r k
      | _ => geoEqResM (G.toReal hG) lam r k := by
  have hklt : e / 3 < G.blocks.size := by omega
  let k : Fin G.blocks.size := ⟨e / 3, hklt⟩
  unfold geoEqResLin
  simp only [he, ↓reduceDIte]
  rw [geoEvalLin_append, geoEvalLin_flatMap, geo_list_sum_finRange_eq_finset_sum]
  have h0 : 0 < geoNumStaticVars G := by unfold geoNumStaticVars; omega
  have h1 : 1 < geoNumStaticVars G := by unfold geoNumStaticVars; omega
  have hmod : e % 3 = 0 ∨ e % 3 = 1 ∨ e % 3 = 2 := by omega
  rcases hmod with hm | hm | hm
  · simp only [hm, geoEvalLin, h0, h1, ↓reduceDIte, geoZReal_zero, geoZReal_one, geoEqResX]
    have hsum : (∑ j : Fin G.joints.size,
        geoEvalLin (geoZReal lam r) (geoJointEqContrib (G.blocks[e / 3]'hklt) (e / 3) j.val (G.joints[j]) 0)) =
        ∑ j : Fin G.joints.size, geoJointFxOn ((G.toReal hG).joints j) (r j) k := by
      apply Finset.sum_congr rfl; intro j _
      have hj0 : 2 + 3 * j.val < geoNumStaticVars G := by unfold geoNumStaticVars; omega
      have hj1 : 2 + 3 * j.val + 1 < geoNumStaticVars G := by unfold geoNumStaticVars; omega
      have hj2 : 2 + 3 * j.val + 2 < geoNumStaticVars G := by unfold geoNumStaticVars; omega
      simp only [geoJointEqContrib, geoEvalLin, hj0, hj1, hj2, ↓reduceDIte,
        geoZReal_rPlus, geoZReal_rMinus, geoZReal_shear]
      unfold geoJointFxOn
      simp only [geo_toReal_blkB_eq hG j k, geo_toReal_blkA_eq hG j k]
      dsimp only [k]
      unfold GeoJointForce.normal GeoJoint.tx GeoJointRat.tx GeoAssemblyRat.toReal GeoJointRat.toReal
      by_cases hb : (G.joints[j]).blkB = e / 3 <;> by_cases ha : (G.joints[j]).blkA = some (e / 3) <;>
        simp only [hb, ha, ↓reduceIte] <;> push_cast <;> ring
    rw [hsum]
    unfold GeoAssemblyRat.toReal GeoBlockRat.toReal; simp only [k, Fin.getElem_fin]; ring
  · simp only [hm, geoEvalLin, h0, h1, ↓reduceDIte, geoZReal_zero, geoZReal_one, geoEqResY]
    have hsum : (∑ j : Fin G.joints.size,
        geoEvalLin (geoZReal lam r) (geoJointEqContrib (G.blocks[e / 3]'hklt) (e / 3) j.val (G.joints[j]) 1)) =
        ∑ j : Fin G.joints.size, geoJointFyOn ((G.toReal hG).joints j) (r j) k := by
      apply Finset.sum_congr rfl; intro j _
      have hj0 : 2 + 3 * j.val < geoNumStaticVars G := by unfold geoNumStaticVars; omega
      have hj1 : 2 + 3 * j.val + 1 < geoNumStaticVars G := by unfold geoNumStaticVars; omega
      have hj2 : 2 + 3 * j.val + 2 < geoNumStaticVars G := by unfold geoNumStaticVars; omega
      simp only [geoJointEqContrib, geoEvalLin, hj0, hj1, hj2, ↓reduceDIte,
        geoZReal_rPlus, geoZReal_rMinus, geoZReal_shear]
      unfold geoJointFyOn
      simp only [geo_toReal_blkB_eq hG j k, geo_toReal_blkA_eq hG j k]
      dsimp only [k]
      unfold GeoJointForce.normal GeoJoint.ty GeoJointRat.ty GeoAssemblyRat.toReal GeoJointRat.toReal
      by_cases hb : (G.joints[j]).blkB = e / 3 <;> by_cases ha : (G.joints[j]).blkA = some (e / 3) <;>
        simp only [hb, ha, ↓reduceIte] <;> push_cast <;> ring
    rw [hsum]
    unfold GeoAssemblyRat.toReal GeoBlockRat.toReal; simp only [k, Fin.getElem_fin]; ring
  · simp only [hm, geoEvalLin, h0, h1, ↓reduceDIte, geoZReal_zero, geoZReal_one, geoEqResM]
    have hsum : (∑ j : Fin G.joints.size,
        geoEvalLin (geoZReal lam r) (geoJointEqContrib (G.blocks[e / 3]'hklt) (e / 3) j.val (G.joints[j]) 2)) =
        ∑ j : Fin G.joints.size, geoJointMzOn ((G.toReal hG).blocks k) ((G.toReal hG).joints j) (r j) k := by
      apply Finset.sum_congr rfl; intro j _
      have hj0 : 2 + 3 * j.val < geoNumStaticVars G := by unfold geoNumStaticVars; omega
      have hj1 : 2 + 3 * j.val + 1 < geoNumStaticVars G := by unfold geoNumStaticVars; omega
      have hj2 : 2 + 3 * j.val + 2 < geoNumStaticVars G := by unfold geoNumStaticVars; omega
      simp only [geoJointEqContrib, geoEvalLin, hj0, hj1, hj2, ↓reduceDIte,
        geoZReal_rPlus, geoZReal_rMinus, geoZReal_shear]
      unfold geoJointMzOn
      simp only [geo_toReal_blkB_eq hG j k, geo_toReal_blkA_eq hG j k]
      dsimp only [k]
      unfold geoMomentAbout geoMomentRat GeoJoint.pxPlus GeoJoint.pyPlus GeoJoint.pxMinus GeoJoint.pyMinus
        GeoJoint.tx GeoJoint.ty GeoJointRat.pxPlus GeoJointRat.pyPlus GeoJointRat.pxMinus GeoJointRat.pyMinus
        GeoJointRat.tx GeoJointRat.ty GeoAssemblyRat.toReal GeoBlockRat.toReal GeoJointRat.toReal
      dsimp only
      simp only [Fin.getElem_fin]
      by_cases hb : (G.joints[j.val]).blkB = e / 3 <;> by_cases ha : (G.joints[j.val]).blkA = some (e / 3) <;>
        simp only [hb, ha, ↓reduceIte] <;> push_cast <;> ring
    rw [hsum]
    unfold GeoAssemblyRat.toReal GeoBlockRat.toReal; simp only [k, Fin.getElem_fin]; ring

lemma geoEvalLin_kinEqLin_zero {G : GeoAssemblyRat} (hG : G.valid = true)
    (u : Fin G.blocks.size → GeoBlockVel) (sPlus sMinus : Fin G.joints.size → ℝ)
    (hk : GeoKinematicallyAdmissible (G.toReal hG) u sPlus sMinus) :
    geoEvalLin (geoWReal u sPlus sMinus) (geoKinEqLin G 0) = 0 := by
  unfold geoKinEqLin
  simp only [↓reduceIte]
  rw [geoEvalLin_append, geoEvalLin_flatMap, geo_list_sum_finRange_eq_finset_sum]
  have h0 : 0 < geoNumKinVars G := by unfold geoNumKinVars; omega
  have hhead : geoEvalLin (geoWReal u sPlus sMinus) [(0, -1)] = -1 := by
    simp [geoEvalLin, h0, geoWReal_zero]
  have hsum : (∑ k : Fin G.blocks.size,
      geoEvalLin (geoWReal u sPlus sMinus)
        [(1 + 3 * k.val, (G.blocks[k]).f1x),
         (1 + 3 * k.val + 1, (G.blocks[k]).f1y),
         (1 + 3 * k.val + 2, (G.blocks[k]).m1)]) = geoLivePower (G.toReal hG) u := by
    unfold geoLivePower
    apply Finset.sum_congr rfl; intro k _
    have hk0 : 1 + 3 * k.val < geoNumKinVars G := by unfold geoNumKinVars; omega
    have hk1 : 1 + 3 * k.val + 1 < geoNumKinVars G := by unfold geoNumKinVars; omega
    have hk2 : 1 + 3 * k.val + 2 < geoNumKinVars G := by unfold geoNumKinVars; omega
    simp only [geoEvalLin, hk0, hk1, hk2, ↓reduceDIte, geoWReal_vx, geoWReal_vy, geoWReal_omega,
      GeoAssemblyRat.toReal, GeoBlockRat.toReal]
    ring
  rw [hhead, hsum, hk.live_norm]
  ring

lemma geoEvalLin_kinEqLin_slip {G : GeoAssemblyRat} (hG : G.valid = true)
    (u : Fin G.blocks.size → GeoBlockVel) (sPlus sMinus : Fin G.joints.size → ℝ)
    (hk : GeoKinematicallyAdmissible (G.toReal hG) u sPlus sMinus)
    (t : Nat) (ht_pos : t ≠ 0) (ht : t - 1 < G.joints.size) :
    geoEvalLin (geoWReal u sPlus sMinus) (geoKinEqLin G t) = 0 := by
  unfold geoKinEqLin
  simp only [ht_pos, ↓reduceIte, ht, ↓reduceDIte]
  rw [geoEvalLin_append]
  have hsp : 1 + 3 * G.blocks.size + 2 * (t - 1) < geoNumKinVars G := by unfold geoNumKinVars; omega
  have hsm : 1 + 3 * G.blocks.size + 2 * (t - 1) + 1 < geoNumKinVars G := by unfold geoNumKinVars; omega
  have hwsp := geoWReal_sPlus u sPlus sMinus ⟨t - 1, ht⟩
  have hwsm := geoWReal_sMinus u sPlus sMinus ⟨t - 1, ht⟩
  dsimp only at hwsp hwsm
  have h1 := geoEvalLin_relVelDotLin hG u sPlus sMinus (t - 1) ht
    (G.joints[t - 1]'ht).jx (G.joints[t - 1]'ht).jy (G.joints[t - 1]'ht).tx (G.joints[t - 1]'ht).ty
  have hslip : geoSlipVel (G.toReal hG).blocks u ((G.toReal hG).joints ⟨t - 1, ht⟩) =
      geoEvalLin (geoWReal u sPlus sMinus)
        (geoRelVelDotLin G (G.joints[t - 1]'ht) (G.joints[t - 1]'ht).jx (G.joints[t - 1]'ht).jy
          (G.joints[t - 1]'ht).tx (G.joints[t - 1]'ht).ty) := by
    rw [h1]
    unfold geoSlipVel GeoJoint.tx GeoJoint.ty GeoJointRat.tx GeoJointRat.ty
      GeoAssemblyRat.toReal GeoJointRat.toReal
    simp only [Fin.getElem_fin]; push_cast; ring
  have htail : geoEvalLin (geoWReal u sPlus sMinus)
      [(1 + 3 * G.blocks.size + 2 * (t - 1), -1), (1 + 3 * G.blocks.size + 2 * (t - 1) + 1, 1)] =
      -(sPlus ⟨t - 1, ht⟩) + sMinus ⟨t - 1, ht⟩ := by
    simp only [geoEvalLin, hsp, hsm, ↓reduceDIte, hwsp, hwsm]
    push_cast; ring
  rw [← hslip, htail, hk.slip_decomp ⟨t - 1, ht⟩]
  ring

/-! ### 4. Flat Exact-Rational Bilinear Accumulator & Soundness Theorem -/

def geoArrGet (M : Array ℚ) (i : Nat) : ℚ :=
  if h : i < M.size then M[i] else 0

def geoMatAddEntry (ns nk a b : Nat) (delta : ℚ) (M : Array ℚ) : Array ℚ :=
  if a < ns ∧ b < nk then
    let idx := a * nk + b
    if h : idx < M.size then M.set idx (M[idx] + delta) h else M
  else M

def geoMatSubOuter (ns nk : Nat) (scale : ℚ) (ls lk : GeoLinForm) (M : Array ℚ) : Array ℚ :=
  ls.foldl (fun acc (a, ca) =>
    lk.foldl (fun acc2 (b, cb) =>
      geoMatAddEntry ns nk a b (-(scale * ca * cb)) acc2) acc) M

def geoEvalMat {ns nk : Nat} (z : Fin ns → ℝ) (w : Fin nk → ℝ) (M : Array ℚ) : ℝ :=
  ∑ a : Fin ns, ∑ b : Fin nk, ((geoArrGet M (a.val * nk + b.val) : ℚ) : ℝ) * (z a * w b)

private lemma geoMatAddEntry_size (ns nk a b : Nat) (delta : ℚ) (M : Array ℚ) :
    (geoMatAddEntry ns nk a b delta M).size = M.size := by
  unfold geoMatAddEntry
  split_ifs <;> try simp
  split_ifs <;> simp

private lemma geoMatSubOuter_size (ns nk : Nat) (scale : ℚ) (ls lk : GeoLinForm) (M : Array ℚ) :
    (geoMatSubOuter ns nk scale ls lk M).size = M.size := by
  unfold geoMatSubOuter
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
      rw [ih2, geoMatAddEntry_size]

private lemma geo_idx_injective {ns nk : Nat} {a a' : Fin ns} {b b' : Fin nk}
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

private lemma geoEvalMat_matAddEntry {ns nk : Nat} (z : Fin ns → ℝ) (w : Fin nk → ℝ)
    (M : Array ℚ) (hsize : M.size = ns * nk) (a b : Nat) (delta : ℚ) :
    geoEvalMat z w (geoMatAddEntry ns nk a b delta M) =
      geoEvalMat z w M +
        (if ha : a < ns then if hb : b < nk then (delta : ℝ) * (z ⟨a, ha⟩ * w ⟨b, hb⟩) else 0 else 0) := by
  by_cases hab : a < ns ∧ b < nk
  · rcases hab with ⟨ha, hb⟩
    have hidx : a * nk + b < M.size := by
      rw [hsize]
      calc a * nk + b < a * nk + nk := by omega
        _ = (a + 1) * nk := by ring
        _ ≤ ns * nk := Nat.mul_le_mul_right nk ha
    have hset : geoMatAddEntry ns nk a b delta M = M.set (a * nk + b) (M[a * nk + b]'hidx + delta) hidx := by
      unfold geoMatAddEntry; simp [ha, hb, hidx]
    rw [hset]
    simp only [ha, hb, ↓reduceDIte]
    unfold geoEvalMat
    have hterm : ∀ (a' : Fin ns) (b' : Fin nk),
        ((geoArrGet (M.set (a * nk + b) (M[a * nk + b]'hidx + delta) hidx) (a'.val * nk + b'.val) : ℚ) : ℝ) * (z a' * w b') =
        ((geoArrGet M (a'.val * nk + b'.val) : ℚ) : ℝ) * (z a' * w b') +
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
        simp only [and_self, ↓reduceIte, geoArrGet, hidx', hidx'_set, ↓reduceDIte, Array.getElem_set_self]
        push_cast; ring
      · have hne : a * nk + b ≠ a'.val * nk + b'.val := by
          intro hsame
          have := geo_idx_injective (a := ⟨a, ha⟩) (a' := a') (b := ⟨b, hb⟩) (b' := b') hsame
          exact heq ⟨this.1.symm, this.2.symm⟩
        simp only [heq, ↓reduceIte, add_zero, geoArrGet, hidx', hidx'_set, ↓reduceDIte]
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
  · have hno : geoMatAddEntry ns nk a b delta M = M := by
      unfold geoMatAddEntry; simp [hab]
    rw [hno]
    by_cases ha : a < ns
    · have hb : ¬ (b < nk) := fun hb => hab ⟨ha, hb⟩
      simp [ha, hb]
    · simp [ha]

private lemma geoEvalMat_matSubOuter_inner {ns nk : Nat} (z : Fin ns → ℝ) (w : Fin nk → ℝ)
    (M : Array ℚ) (hsize : M.size = ns * nk) (scale : ℚ) (a : Nat) (ca : ℚ) (lk : GeoLinForm) :
    geoEvalMat z w (lk.foldl (fun acc2 (b, cb) => geoMatAddEntry ns nk a b (-(scale * ca * cb)) acc2) M) =
      geoEvalMat z w M -
        (scale : ℝ) * (if ha : a < ns then (ca : ℝ) * z ⟨a, ha⟩ else 0) * geoEvalLin w lk := by
  induction lk generalizing M with
  | nil => simp [geoEvalLin]
  | cons hd tl ih =>
    rcases hd with ⟨b, cb⟩
    simp only [List.foldl_cons, geoEvalLin]
    have hs1 : (geoMatAddEntry ns nk a b (-(scale * ca * cb)) M).size = ns * nk := by
      rw [geoMatAddEntry_size, hsize]
    rw [ih _ hs1, geoEvalMat_matAddEntry z w M hsize]
    by_cases ha : a < ns <;> by_cases hb : b < nk <;> simp only [ha, hb, ↓reduceDIte] <;> push_cast <;> ring

lemma geoEvalMat_matSubOuter {ns nk : Nat} (z : Fin ns → ℝ) (w : Fin nk → ℝ)
    (M : Array ℚ) (hsize : M.size = ns * nk) (scale : ℚ) (ls lk : GeoLinForm) :
    geoEvalMat z w (geoMatSubOuter ns nk scale ls lk M) =
      geoEvalMat z w M - (scale : ℝ) * geoEvalLin z ls * geoEvalLin w lk := by
  unfold geoMatSubOuter
  induction ls generalizing M with
  | nil => simp [geoEvalLin]
  | cons hd tl ih =>
    rcases hd with ⟨a, ca⟩
    simp only [List.foldl_cons, geoEvalLin]
    have hs1 : (lk.foldl (fun acc2 (b, cb) => geoMatAddEntry ns nk a b (-(scale * ca * cb)) acc2) M).size = ns * nk := by
      have := geoMatSubOuter_size ns nk scale [(a, ca)] lk M
      simpa [geoMatSubOuter] using this.trans hsize
    rw [ih _ hs1, geoEvalMat_matSubOuter_inner z w M hsize]
    ring

/-! ### 5. Exact-Rational Certificate Structures, Checker, and End-to-End Soundness Theorem -/

structure GeoLeafCertRat where
  bound : ℚ
  multC : List (Nat × Nat × ℚ)
  multEq : List (Nat × Nat × ℚ)
  multKinEq : List (Nat × Nat × ℚ)
  multZeroK : List (Nat × Nat × ℚ)
  deriving Repr

inductive GeoSignSplitTreeRat where
  | leaf (cert : GeoLeafCertRat)
  | splitSlip (j : Nat) (left right : GeoSignSplitTreeRat)
  deriving Repr

def GeoSignSplitTreeRat.bound : GeoSignSplitTreeRat → ℚ
  | .leaf cert => cert.bound
  | .splitSlip _ l r => min l.bound r.bound

def checkGeoLeafRatMat (G : GeoAssemblyRat) (leaf : GeoLeafCertRat) : Array ℚ :=
  let ns := geoNumStaticVars G
  let nk := geoNumKinVars G
  let m0 := Array.replicate (ns * nk) (0 : ℚ)
  let m1 := geoMatAddEntry ns nk 1 0 1 m0
  let m2 := geoMatAddEntry ns nk 0 0 (-leaf.bound) m1
  let m3 := leaf.multC.foldl (fun acc (p, q, c) =>
    geoMatSubOuter ns nk c (geoStaticGenLin G p) (geoKinGenLin G q) acc) m2
  let m4 := leaf.multEq.foldl (fun acc (e, kVar, α) =>
    geoMatSubOuter ns nk α (geoEqResLin G e) [(kVar, 1)] acc) m3
  let m5 := leaf.multKinEq.foldl (fun acc (sVar, t, β) =>
    geoMatSubOuter ns nk β [(sVar, 1)] (geoKinEqLin G t) acc) m4
  leaf.multZeroK.foldl (fun acc (sVar, q, γ) =>
    geoMatSubOuter ns nk γ [(sVar, 1)] (geoKinGenLin G q) acc) m5

def checkGeoLeafRat (G : GeoAssemblyRat) (activeZeros : List Nat) (leaf : GeoLeafCertRat) : Bool :=
  let ns := geoNumStaticVars G
  let nk := geoNumKinVars G
  let nb := G.blocks.size
  let nj := G.joints.size
  let okC := leaf.multC.all (fun (p, q, c) =>
    decide (p < 4 * nj + 1) && decide (q < 4 * nj + 1) &&
    (if (p == q && p < 4 * nj) || activeZeros.contains q then true else decide (0 ≤ c)))
  let okEq := leaf.multEq.all (fun (e, kVar, _) => decide (e < 3 * nb) && decide (kVar < nk))
  let okKinEq := leaf.multKinEq.all (fun (sVar, t, _) => decide (sVar < ns) && decide (t < 1 + nj))
  let okZeroK := leaf.multZeroK.all (fun (sVar, q, _) =>
    decide (sVar < ns) && decide (q < 4 * nj) && activeZeros.contains q)
  okC && okEq && okKinEq && okZeroK && (checkGeoLeafRatMat G leaf).all (· == 0)

def checkGeoTreeRatAux (G : GeoAssemblyRat) (activeZeros : List Nat) : GeoSignSplitTreeRat → Bool
  | .leaf cert => checkGeoLeafRat G activeZeros cert
  | .splitSlip j l r =>
      decide (j < G.joints.size) &&
      checkGeoTreeRatAux G ((4 * j) :: activeZeros) l &&
      checkGeoTreeRatAux G ((4 * j + 1) :: activeZeros) r

/-- Top-level exact-rational end-to-end cohesive-frictional dilatant certificate tree verifier. -/
def checkGeoTreeRat (G : GeoAssemblyRat) (tree : GeoSignSplitTreeRat) : Bool :=
  G.valid && checkGeoTreeRatAux G [] tree

private lemma geo_foldl_matSubOuter_size {α : Type} (ns nk : Nat) (xs : List α)
    (f : α → ℚ × GeoLinForm × GeoLinForm) (M : Array ℚ) :
    (xs.foldl (fun acc x => let (s, ls, lk) := f x; geoMatSubOuter ns nk s ls lk acc) M).size = M.size := by
  induction xs generalizing M with
  | nil => rfl
  | cons x xs ih =>
    simp only [List.foldl_cons]
    rw [ih, geoMatSubOuter_size]

private lemma geo_foldl_matSubOuter_eval {α : Type} {ns nk : Nat} (z : Fin ns → ℝ) (w : Fin nk → ℝ)
    (xs : List α) (f : α → ℚ × GeoLinForm × GeoLinForm) (M : Array ℚ) (hsize : M.size = ns * nk) :
    geoEvalMat z w (xs.foldl (fun acc x => let (s, ls, lk) := f x; geoMatSubOuter ns nk s ls lk acc) M) =
      geoEvalMat z w M -
        (xs.map (fun x => let (s, ls, lk) := f x; (s : ℝ) * geoEvalLin z ls * geoEvalLin w lk)).sum := by
  induction xs generalizing M with
  | nil => simp
  | cons x xs ih =>
    simp only [List.foldl_cons, List.map_cons, List.sum_cons]
    have hs1 : (geoMatSubOuter ns nk (f x).1 (f x).2.1 (f x).2.2 M).size = ns * nk := by
      rw [geoMatSubOuter_size, hsize]
    rw [ih _ hs1, geoEvalMat_matSubOuter z w M hsize]
    ring

private lemma geoEvalMat_all_zero {ns nk : Nat} (z : Fin ns → ℝ) (w : Fin nk → ℝ)
    (M : Array ℚ) (hall : M.all (· == 0) = true) :
    geoEvalMat z w M = 0 := by
  unfold geoEvalMat
  apply Finset.sum_eq_zero; intro a _
  apply Finset.sum_eq_zero; intro b _
  have hget : geoArrGet M (a.val * nk + b.val) = 0 := by
    unfold geoArrGet
    split_ifs with h
    · have hidx := (Array.all_eq_true.mp hall) (a.val * nk + b.val) h
      simpa using hidx
    · rfl
  rw [hget]
  norm_num

private lemma geo_list_sum_nonneg (xs : List ℝ) (h : ∀ x ∈ xs, 0 ≤ x) : 0 ≤ xs.sum := by
  induction xs with
  | nil => simp
  | cons x xs ih =>
    simp only [List.sum_cons]
    exact add_nonneg (h x (by simp)) (ih (fun y hy => h y (by simp [hy])))

private lemma geo_list_sum_eq_zero (xs : List ℝ) (h : ∀ x ∈ xs, x = 0) : xs.sum = 0 := by
  induction xs with
  | nil => simp
  | cons x xs ih =>
    simp only [List.sum_cons]
    rw [h x (by simp), ih (fun y hy => h y (by simp [hy])), zero_add]

theorem checkGeoLeafRat_sound {G : GeoAssemblyRat} (hG : G.valid = true)
    (activeZeros : List Nat) (leaf : GeoLeafCertRat)
    (hcheck : checkGeoLeafRat G activeZeros leaf = true)
    (cs : GeoCollapseState (G.toReal hG))
    (hact : ∀ q : Nat, activeZeros.contains q = true →
      ∀ hq : q < 4 * G.joints.size + 1,
        geoKinGen (G.toReal hG) cs.u cs.sPlus cs.sMinus ⟨q, hq⟩ = 0) :
    (leaf.bound : ℝ) ≤ cs.lam := by
  unfold checkGeoLeafRat at hcheck
  simp only [Bool.and_eq_true] at hcheck
  rcases hcheck with ⟨⟨⟨⟨hokC, hokEq⟩, hokKinEq⟩, hokZeroK⟩, hzero_all⟩
  let z := geoZReal (G := G) cs.lam cs.r
  let w := geoWReal (G := G) cs.u cs.sPlus cs.sMinus
  let ns := geoNumStaticVars G
  let nk := geoNumKinVars G
  have h0s : 0 < ns := by unfold ns geoNumStaticVars; omega
  have h1s : 1 < ns := by unfold ns geoNumStaticVars; omega
  have h0k : 0 < nk := by unfold nk geoNumKinVars; omega
  let m0 := Array.replicate (ns * nk) (0 : ℚ)
  let m1 := geoMatAddEntry ns nk 1 0 1 m0
  let m2 := geoMatAddEntry ns nk 0 0 (-leaf.bound) m1
  let m3 := leaf.multC.foldl (fun acc (p, q, c) =>
    geoMatSubOuter ns nk c (geoStaticGenLin G p) (geoKinGenLin G q) acc) m2
  let m4 := leaf.multEq.foldl (fun acc (e, kVar, α) =>
    geoMatSubOuter ns nk α (geoEqResLin G e) [(kVar, 1)] acc) m3
  let m5 := leaf.multKinEq.foldl (fun acc (sVar, t, β) =>
    geoMatSubOuter ns nk β [(sVar, 1)] (geoKinEqLin G t) acc) m4
  let m6 := leaf.multZeroK.foldl (fun acc (sVar, q, γ) =>
    geoMatSubOuter ns nk γ [(sVar, 1)] (geoKinGenLin G q) acc) m5
  have hm6_eq : m6 = checkGeoLeafRatMat G leaf := rfl
  have hs0 : m0.size = ns * nk := Array.size_replicate
  have hs1 : m1.size = ns * nk := (geoMatAddEntry_size _ _ _ _ _ _).trans hs0
  have hs2 : m2.size = ns * nk := (geoMatAddEntry_size _ _ _ _ _ _).trans hs1
  have hs3 : m3.size = ns * nk :=
    (geo_foldl_matSubOuter_size ns nk leaf.multC
      (fun (p, q, c) => (c, geoStaticGenLin G p, geoKinGenLin G q)) m2).trans hs2
  have hs4 : m4.size = ns * nk :=
    (geo_foldl_matSubOuter_size ns nk leaf.multEq
      (fun (e, kVar, α) => (α, geoEqResLin G e, [(kVar, 1)])) m3).trans hs3
  have hs5 : m5.size = ns * nk :=
    (geo_foldl_matSubOuter_size ns nk leaf.multKinEq
      (fun (sVar, t, β) => (β, [(sVar, 1)], geoKinEqLin G t)) m4).trans hs4
  have hev0 : geoEvalMat z w m0 = 0 := by
    apply geoEvalMat_all_zero
    rw [Array.all_eq_true]; intro i hi; simp [m0]
  have hev1 : geoEvalMat z w m1 = cs.lam := by
    rw [show m1 = geoMatAddEntry ns nk 1 0 1 m0 from rfl, geoEvalMat_matAddEntry z w m0 hs0, hev0]
    dsimp only [ns, nk] at h1s h0k ⊢
    simp only [h1s, h0k, ↓reduceDIte, z, w, geoZReal_one, geoWReal_zero]
    norm_num
  have hev2 : geoEvalMat z w m2 = cs.lam - (leaf.bound : ℝ) := by
    rw [show m2 = geoMatAddEntry ns nk 0 0 (-leaf.bound) m1 from rfl,
        geoEvalMat_matAddEntry z w m1 hs1, hev1]
    dsimp only [ns, nk] at h0s h0k ⊢
    simp only [h0s, h0k, ↓reduceDIte, z, w, geoZReal_zero, geoWReal_zero]
    push_cast; ring
  have hev3 : geoEvalMat z w m3 = cs.lam - (leaf.bound : ℝ) -
      (leaf.multC.map (fun (p, q, c) =>
        (c : ℝ) * geoEvalLin z (geoStaticGenLin G p) * geoEvalLin w (geoKinGenLin G q))).sum := by
    have := geo_foldl_matSubOuter_eval z w leaf.multC
      (fun (p, q, c) => (c, geoStaticGenLin G p, geoKinGenLin G q)) m2 hs2
    rw [hev2] at this; exact this
  have hev4 : geoEvalMat z w m4 = geoEvalMat z w m3 -
      (leaf.multEq.map (fun (e, kVar, α) =>
        (α : ℝ) * geoEvalLin z (geoEqResLin G e) * geoEvalLin w [(kVar, 1)])).sum :=
    geo_foldl_matSubOuter_eval z w leaf.multEq
      (fun (e, kVar, α) => (α, geoEqResLin G e, [(kVar, 1)])) m3 hs3
  have hev5 : geoEvalMat z w m5 = geoEvalMat z w m4 -
      (leaf.multKinEq.map (fun (sVar, t, β) =>
        (β : ℝ) * geoEvalLin z [(sVar, 1)] * geoEvalLin w (geoKinEqLin G t))).sum :=
    geo_foldl_matSubOuter_eval z w leaf.multKinEq
      (fun (sVar, t, β) => (β, [(sVar, 1)], geoKinEqLin G t)) m4 hs4
  have hev6 : geoEvalMat z w m6 = geoEvalMat z w m5 -
      (leaf.multZeroK.map (fun (sVar, q, γ) =>
        (γ : ℝ) * geoEvalLin z [(sVar, 1)] * geoEvalLin w (geoKinGenLin G q))).sum :=
    geo_foldl_matSubOuter_eval z w leaf.multZeroK
      (fun (sVar, q, γ) => (γ, [(sVar, 1)], geoKinGenLin G q)) m5 hs5
  have hzero6 : geoEvalMat z w m6 = 0 := by
    rw [hm6_eq]; exact geoEvalMat_all_zero z w (checkGeoLeafRatMat G leaf) hzero_all
  have hsumEq0 : (leaf.multEq.map (fun (e, kVar, α) =>
      (α : ℝ) * geoEvalLin z (geoEqResLin G e) * geoEvalLin w [(kVar, 1)])).sum = 0 := by
    apply geo_list_sum_eq_zero
    intro x hx
    rw [List.mem_map] at hx
    rcases hx with ⟨⟨e, kVar, α⟩, hmem, rfl⟩
    dsimp only
    have hbounds := (List.all_eq_true.mp hokEq) (e, kVar, α) hmem
    simp only [Bool.and_eq_true, decide_eq_true_eq] at hbounds
    have heq := geoEvalLin_eqResLin hG cs.lam cs.r e hbounds.1
    have hres0 : geoEvalLin z (geoEqResLin G e) = 0 := by
      dsimp only [z]
      rw [heq]
      have hmod : e % 3 = 0 ∨ e % 3 = 1 ∨ e % 3 = 2 := by omega
      rcases hmod with hm | hm | hm
      · simp [hm, cs.stat.eqX]
      · simp [hm, cs.stat.eqY]
      · simp [hm, cs.stat.eqM]
    rw [hres0]; ring
  have hsumKinEq0 : (leaf.multKinEq.map (fun (sVar, t, β) =>
      (β : ℝ) * geoEvalLin z [(sVar, 1)] * geoEvalLin w (geoKinEqLin G t))).sum = 0 := by
    apply geo_list_sum_eq_zero
    intro x hx
    rw [List.mem_map] at hx
    rcases hx with ⟨⟨sVar, t, β⟩, hmem, rfl⟩
    dsimp only
    have hbounds := (List.all_eq_true.mp hokKinEq) (sVar, t, β) hmem
    simp only [Bool.and_eq_true, decide_eq_true_eq] at hbounds
    have hres0 : geoEvalLin w (geoKinEqLin G t) = 0 := by
      by_cases ht0 : t = 0
      · rw [ht0]; exact geoEvalLin_kinEqLin_zero hG cs.u cs.sPlus cs.sMinus cs.kin
      · exact geoEvalLin_kinEqLin_slip hG cs.u cs.sPlus cs.sMinus cs.kin t ht0 (by omega)
    rw [hres0]; ring
  have hsumZeroK0 : (leaf.multZeroK.map (fun (sVar, q, γ) =>
      (γ : ℝ) * geoEvalLin z [(sVar, 1)] * geoEvalLin w (geoKinGenLin G q))).sum = 0 := by
    apply geo_list_sum_eq_zero
    intro x hx
    rw [List.mem_map] at hx
    rcases hx with ⟨⟨sVar, q, γ⟩, hmem, rfl⟩
    dsimp only
    have hbounds := (List.all_eq_true.mp hokZeroK) (sVar, q, γ) hmem
    simp only [Bool.and_eq_true, decide_eq_true_eq] at hbounds
    have hq : q < 4 * G.joints.size + 1 := by omega
    have hk0 : geoEvalLin w (geoKinGenLin G q) = 0 := by
      dsimp only [w]
      rw [geoEvalLin_kinGenLin hG cs.u cs.sPlus cs.sMinus ⟨q, hq⟩]
      exact hact q hbounds.2 hq
    rw [hk0]; ring
  have hsumC_nn : 0 ≤ (leaf.multC.map (fun (p, q, c) =>
      (c : ℝ) * geoEvalLin z (geoStaticGenLin G p) * geoEvalLin w (geoKinGenLin G q))).sum := by
    apply geo_list_sum_nonneg
    intro x hx
    rw [List.mem_map] at hx
    rcases hx with ⟨⟨p, q, c⟩, hmem, rfl⟩
    have hbounds := (List.all_eq_true.mp hokC) (p, q, c) hmem
    simp only [Bool.and_eq_true, decide_eq_true_eq] at hbounds
    rcases hbounds with ⟨⟨hp, hq⟩, hsign⟩
    dsimp only [z, w]
    rw [geoEvalLin_staticGenLin hG cs.lam cs.r ⟨p, hp⟩,
        geoEvalLin_kinGenLin hG cs.u cs.sPlus cs.sMinus ⟨q, hq⟩]
    by_cases hdiag : p = q ∧ p < 4 * G.joints.size
    · rcases hdiag with ⟨rfl, hplt⟩
      have hdz := geo_diag_comp_zero cs ⟨p, hp⟩ hplt
      have : (c : ℝ) * geoStaticGen (G.toReal hG) cs.r ⟨p, hp⟩ *
          geoKinGen (G.toReal hG) cs.u cs.sPlus cs.sMinus ⟨p, hq⟩ =
          (c : ℝ) * (geoStaticGen (G.toReal hG) cs.r ⟨p, hp⟩ *
          geoKinGen (G.toReal hG) cs.u cs.sPlus cs.sMinus ⟨p, hp⟩) := by ring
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
        have hs := geoStaticGen_nonneg cs.stat ⟨p, hp⟩
        have hk := geoKinGen_nonneg cs.kin ⟨q, hq⟩
        exact mul_nonneg (mul_nonneg hc hs) hk
  linarith

private theorem checkGeoTreeRatAux_sound {G : GeoAssemblyRat} (hG : G.valid = true)
    (tree : GeoSignSplitTreeRat) (activeZeros : List Nat)
    (hcheck : checkGeoTreeRatAux G activeZeros tree = true)
    (cs : GeoCollapseState (G.toReal hG))
    (honesided : ∀ j, cs.sPlus j = 0 ∨ cs.sMinus j = 0)
    (hact : ∀ q : Nat, activeZeros.contains q = true →
      ∀ hq : q < 4 * G.joints.size + 1,
        geoKinGen (G.toReal hG) cs.u cs.sPlus cs.sMinus ⟨q, hq⟩ = 0) :
    (tree.bound : ℝ) ≤ cs.lam := by
  induction tree generalizing activeZeros with
  | leaf cert =>
    exact checkGeoLeafRat_sound hG activeZeros cert hcheck cs hact
  | splitSlip j l r ihl ihr =>
    unfold checkGeoTreeRatAux at hcheck
    simp only [Bool.and_eq_true, decide_eq_true_eq] at hcheck
    rcases hcheck with ⟨⟨hj, hl⟩, hr⟩
    dsimp [GeoSignSplitTreeRat.bound]
    rw [Rat.cast_min]
    rcases honesided ⟨j, hj⟩ with hsp | hsm
    · refine le_trans (min_le_left _ _) ?_
      apply ihl ((4 * j) :: activeZeros) hl
      intro q hqmem hqlt
      simp only [List.contains_cons, Bool.or_eq_true, beq_iff_eq] at hqmem
      rcases hqmem with rfl | hprev
      · unfold geoKinGen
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
      · unfold geoKinGen
        have hlt : 4 * j + 1 < 4 * G.joints.size := by omega
        have hdiv : (4 * j + 1) / 4 = j := by omega
        have hmod : (4 * j + 1) % 4 = 1 := by omega
        simp [hlt, hdiv, hmod, hsm]
      · exact hact q hprev hqlt

/-- **End-to-End Soundness Theorem for Cohesive-Frictional Dilatant Exact-`ℚ` Certification:**
If `checkGeoTreeRat G tree = true`, then `G` is valid cohesive-frictional dilatant wedge/block
geometry (`c_j ≥ 0, μ_j > 0, 0 ≤ η_j ≤ μ_j`) AND EVERY physical non-associative collapse state
`cs : GeoCollapseState (G.toReal hG)` satisfies `(tree.bound : ℝ) ≤ cs.lam` over `ℝ`! -/
theorem checkGeoTreeRat_sound {G : GeoAssemblyRat} {tree : GeoSignSplitTreeRat}
    (hcheck : checkGeoTreeRat G tree = true) :
    ∃ hG : G.valid = true, ∀ cs : GeoCollapseState (G.toReal hG), (tree.bound : ℝ) ≤ cs.lam := by
  unfold checkGeoTreeRat at hcheck
  simp only [Bool.and_eq_true] at hcheck
  rcases hcheck with ⟨hG, htree⟩
  refine ⟨hG, fun cs => ?_⟩
  rcases geo_collapse_one_sided_slip cs with ⟨cs', hlam, _, _, hone⟩
  rw [← hlam]
  exact checkGeoTreeRatAux_sound hG tree [] htree cs' hone (by intro _ h; cases h)

end GeomechanicsLimit
