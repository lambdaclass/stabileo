/-
Executable checker for P-Delta (second-order) certificate bundles (CERTIFY.md,
"P-Delta (second-order) displacements" and "Independent checking: certificate bundles").

Everything uses exact dyadic arithmetic (`Certify.Bundle.Dy`) with zero rounding, zero
division, and zero square roots:
* element axial-stiffness ratios `c_e = E A / L` and initial axial forces
  `N_e(ũ) = E A (t_eᵀ ũ / L - α ΔT)` are enclosed by dyadic intervals `[cLo, cHi]` and
  `[nLo, nHi]`, verified by exact multiplication by `L > 0`;
* `sym(J(ũ))` and (optionally) `sym((K + K_G(ũ))_FF)` are enclosed by exact dyadic
  interval triplets whose midpoints are checked with `Certify.Bundle.gershSums` and whose
  radii are subtracted from each Gershgorin row margin;
* the Newton-step residual `F(ũ) - J(ũ) d` is enclosed directly from the exact P-Delta
  model `(K, f, ũ, terms)` and checked via `‖d‖₂² ≤ dn²` and `‖F(ũ) - J(ũ) d‖₂² ≤ ((η - dn) μ)²`;
* the quadratic curvature bound `β` is checked via per-element Cauchy-Schwarz weights
  `w_e² ≥ max(|cLo|, |cHi|)² ‖t_{e,F}‖₂² ‖G_{e,FF}‖_F²` and nodal loads `Σ_{e ∋ k} w_e ≤ β`;
* the Newton-Kantorovich contraction and uniqueness conditions are checked by exact
  polynomial inequalities (`4 β η < μ²`, `η μ + β r² ≤ μ r`, `2 β r < μ`, `2 β r_u ≤ μ`).

Core and `Std` only (like `Certify.BundleCheck`), so `lake exe certcheck` compiles natively
without Mathlib. `Certify.PDeltaSound` proves `check_sound` and `check_sound_stability`
about the `check` defined here.
-/
import Certify.BundleCheck

namespace Certify.PDelta

open Certify.Bundle

/-- Exact dyadic interval `[lo, hi]`. -/
structure DyIv where
  lo : Dy
  hi : Dy
  deriving Inhabited, Repr

namespace DyIv

instance : OfNat DyIv 0 := ⟨⟨0, 0⟩⟩

@[inline] def point (x : Dy) : DyIv := ⟨x, x⟩

@[inline] def add (a b : DyIv) : DyIv := ⟨a.lo + b.lo, a.hi + b.hi⟩

@[inline] def neg (a : DyIv) : DyIv := ⟨-a.hi, -a.lo⟩

@[inline] def sub (a b : DyIv) : DyIv := add a (neg b)

@[inline] def scale (c : Dy) (a : DyIv) : DyIv :=
  if c.nonneg then ⟨c * a.lo, c * a.hi⟩ else ⟨c * a.hi, c * a.lo⟩

/-- Exact halving `x / 2 = m · 2^(e - 1)`. -/
@[inline] def dyHalf (x : Dy) : Dy := ⟨x.m, x.e - 1⟩

@[inline] def mid (a : DyIv) : Dy := dyHalf (a.lo + a.hi)

@[inline] def rad (a : DyIv) : Dy := dyHalf (a.hi - a.lo)

@[inline] def mag (a : DyIv) : Dy := Dy.max a.lo.abs a.hi.abs

end DyIv

/-- Strict dyadic inequality `a < b`. -/
@[inline] def dyLt (a b : Dy) : Bool := (b - a).pos

/-- Exact dyadic list sum. -/
def dsum (l : List Dy) : Dy := l.foldr (· + ·) 0

/-- One affine geometric-stiffness element term `N_e(u) G_e` with verified dyadic enclosures. -/
structure Term where
  dofs : Array Nat
  g : Array Dy
  elongation : List (Nat × Dy)
  e : Dy
  a : Dy
  l : Dy
  alpha : Dy
  dt : Dy
  cLo : Dy
  cHi : Dy
  nLo : Dy
  nHi : Dy
  w : Dy
  deriving Inhabited

/-- Optional Gram/Gershgorin certificate for `sym((K + K_G(ũ))_FF) ⪰ μ_A I` and stability
margin `0 < margin ≤ μ_A - β r`. -/
structure StabilityCert where
  permA : Array Nat
  lACols : Array (List (Nat × Dy))
  muA : Dy
  margin : Dy
  deriving Inhabited

/-- Complete P-Delta certificate bundle. -/
structure PDBundle where
  nTotal : Nat
  nFree : Nat
  kEnt : List (Nat × Nat × Dy)
  f : Array Dy
  u : Array Dy
  terms : Array Term
  d : Array Dy
  dn : Dy
  permJ : Array Nat
  lJCols : Array (List (Nat × Dy))
  mu : Dy
  beta : Dy
  eta : Dy
  radius : Dy
  uniquenessRadius : Option Dy
  stability : Option StabilityCert

/-! ### Helper checks on element terms -/

/-- Pairwise distinctness of a small `Array Nat` (`nd ≤ 14`). -/
def nodupArr (a : Array Nat) : Bool :=
  (List.range a.size).all fun i =>
    (List.range' (i + 1) (a.size - (i + 1))).all fun j =>
      decide (a.getD i 0 != a.getD j 0)

/-- Sum of elongation coefficients attached to global DOF `dof`. -/
def tCoef (t : Term) (dof : Nat) : Dy :=
  dsum (t.elongation.map fun p => if p.1 == dof then p.2 else 0)

/-- `‖t_{e,F}‖₂²` summed over the free DOFs in `t.dofs`. -/
def tFreeNorm2 (nFree : Nat) (t : Term) : Dy :=
  dsum ((List.range t.dofs.size).map fun r =>
    let dr := t.dofs.getD r 0
    if dr < nFree then
      let c := tCoef t dr
      c * c
    else 0)

/-- `‖G_{e,FF}‖_F²` over free-DOF rows and columns of `t.dofs`. -/
def gFreeFrob2 (nFree : Nat) (t : Term) : Dy :=
  let nd := t.dofs.size
  dsum ((List.range nd).map fun r =>
    if t.dofs.getD r 0 < nFree then
      dsum ((List.range nd).map fun s =>
        if t.dofs.getD s 0 < nFree then
          let g := t.g.getD (r * nd + s) 0
          g * g
        else 0)
    else 0)

/-- `(G_e v)_r` for local row `r < t.dofs.size`. -/
def gMulRow (t : Term) (v : Nat → Dy) (r : Nat) : Dy :=
  let nd := t.dofs.size
  dsum ((List.range nd).map fun s => t.g.getD (r * nd + s) 0 * v (t.dofs.getD s 0))

/-- `t_eᵀ v` over all DOFs in `t.elongation`. -/
def elongDot (t : Term) (v : Nat → Dy) : Dy :=
  dsum (t.elongation.map fun p => p.2 * v p.1)

/-- `t_{e,F}ᵀ d` restricted to free DOFs (`p.1 < nFree`). -/
def elongFreeDot (nFree : Nat) (t : Term) (d : Array Dy) : Dy :=
  dsum (t.elongation.map fun p => if p.1 < nFree then p.2 * d.getD p.1 0 else 0)

/-- Check shape, index bounds, `c_e` and `N_e(ũ)` enclosures (via exact multiplication by
`l > 0`), and the Cauchy-Schwarz weight `w_e` for a single affine term. -/
def termOk (nTotal nFree : Nat) (u : Array Dy) (t : Term) : Bool :=
  let nd := t.dofs.size
  t.g.size == nd * nd &&
  t.l.pos &&
  t.dofs.all (fun d => decide (d < nTotal)) &&
  nodupArr t.dofs &&
  t.elongation.all (fun p =>
    decide (p.1 < nTotal) && (decide (nFree ≤ p.1) || t.dofs.any (fun d => d == p.1))) &&
  Dy.le t.cLo t.cHi &&
  Dy.le (t.cLo * t.l) (t.e * t.a) &&
  Dy.le (t.e * t.a) (t.cHi * t.l) &&
  Dy.le t.nLo t.nHi &&
  (let ea := t.e * t.a
   let numN := ea * (elongDot t (fun i => u.getD i 0) - t.alpha * t.dt * t.l)
   Dy.le (t.nLo * t.l) numN && Dy.le numN (t.nHi * t.l)) &&
  t.w.nonneg &&
  (let cm := DyIv.mag ⟨t.cLo, t.cHi⟩
   Dy.le ((cm * cm) * (tFreeNorm2 nFree t * gFreeFrob2 nFree t)) (t.w * t.w))

/-! ### Exact symmetric interval triplets for `sym(A₀)` and `sym(J)` -/

/-- Exact dyadic interval triplets for `sym((K + K_G(ũ))_FF)` (indices `< nFree`). -/
def a0Entries (b : PDBundle) : List (Nat × Nat × DyIv) :=
  let kFree := b.kEnt.filterMap fun e =>
    if e.1 < b.nFree && e.2.1 < b.nFree then some (e.1, e.2.1, DyIv.point e.2.2) else none
  let kgFree := b.terms.toList.flatMap fun t =>
    let nd := t.dofs.size
    let nIv : DyIv := ⟨t.nLo, t.nHi⟩
    (List.range nd).flatMap fun r =>
      let dx := t.dofs.getD r 0
      if dx < b.nFree then
        (List.range nd).filterMap fun s =>
          let dy := t.dofs.getD s 0
          if dy < b.nFree then
            let g := t.g.getD (r * nd + s) 0
            if g.m == 0 then none
            else if dx == dy then some (dx, dx, DyIv.scale g nIv)
            else some (max dx dy, min dx dy, DyIv.scale (DyIv.dyHalf g) nIv)
          else none
      else []
  kFree ++ kgFree

/-- Exact dyadic interval triplets for `sym(J(ũ)) = sym(A₀ + Σ c_e (G_e ũ)_F t_{e,F}ᵀ)`. -/
def jEntries (b : PDBundle) : List (Nat × Nat × DyIv) :=
  let uAt : Nat → Dy := fun i => b.u.getD i 0
  let rank1 := b.terms.toList.flatMap fun t =>
    let nd := t.dofs.size
    let cIv : DyIv := ⟨t.cLo, t.cHi⟩
    (List.range nd).flatMap fun r =>
      let dx := t.dofs.getD r 0
      if dx < b.nFree then
        let gu := gMulRow t uAt r
        if gu.m == 0 then []
        else
          t.elongation.filterMap fun p =>
            let dy := p.1
            if dy < b.nFree then
              let v := gu * p.2
              if v.m == 0 then none
              else if dx == dy then some (dx, dx, DyIv.scale v cIv)
              else some (max dx dy, min dx dy, DyIv.scale (DyIv.dyHalf v) cIv)
            else none
      else []
  a0Entries b ++ rank1

/-! ### Interval Gram/Gershgorin check (reuses `Bundle.prep` and `Bundle.gershSums`) -/

/-- Midpoint `Bundle` for a list of symmetric interval triplets. -/
def midBundle (n : Nat) (ents : List (Nat × Nat × DyIv)) (perm : Array Nat)
    (lCols : Array (List (Nat × Dy))) (mu : Dy) : Bundle :=
  { n
    kEnt := ents.map fun e => (e.1, e.2.1, e.2.2.mid)
    fLo := #[]
    fHi := #[]
    u := #[]
    perm
    lCols
    mu
    bound := 0 }

/-- Add `v` at index `i` of a `Dy` array (no-op out of range). -/
@[inline] def addDyAt (w : Array Dy) (i : Nat) (v : Dy) : Array Dy := w.modify i (· + v)

/-- Gershgorin row-sum of entrywise radii: for each `(a, b, iv)`, adds `iv.rad` to row `a`
and (if `a ≠ b`) to row `b`. -/
def radRows (n : Nat) (ents : List (Nat × Nat × DyIv)) : Array Dy :=
  ents.foldl (fun w e =>
    let r := e.2.2.rad
    let w := addDyAt w e.1 r
    if e.1 == e.2.1 then w else addDyAt w e.2.1 r) (Array.replicate n 0)

/-- Certify `∀ x, μ ‖x‖₂² ≤ xᵀ M x` for every symmetric matrix `M` enclosed by `ents`,
using the exact midpoint Gram residual `R_mid = M_mid - L' L'ᵀ` minus the row radii. -/
def ivGershgorinOk (n : Nat) (ents : List (Nat × Nat × DyIv)) (perm : Array Nat)
    (lCols : Array (List (Nat × Dy))) (mu : Dy) : Bool :=
  let mb := midBundle n ents perm lCols mu
  let P := prep mb
  let g := gershSums mb P
  let rr := radRows n ents
  (List.range n).all fun i => Dy.le (mu + rr.getD i 0) ⟨g.getD i 0, P.E2⟩

/-! ### Exact Newton-step residual `F(ũ) - J(ũ) d` -/

@[inline] def addIvAt (w : Array DyIv) (i : Nat) (v : DyIv) : Array DyIv :=
  w.modify i (fun a => DyIv.add a v)

/-- Shifted displacement `ũ - d_ext` (`d` on free DOFs, `0` on restrained DOFs). -/
def uMinusD (b : PDBundle) (i : Nat) : Dy :=
  if i < b.nFree then b.u.getD i 0 - b.d.getD i 0 else b.u.getD i 0

/-- Exact dyadic interval enclosure of `F(ũ) - J(ũ) d` on free DOFs `0 .. nFree - 1`. -/
def newtonResIv (b : PDBundle) : Array DyIv :=
  let init : Array DyIv := Array.ofFn (n := b.nFree) fun i => DyIv.point (-(b.f.getD i.val 0))
  let um := uMinusD b
  let afterK := b.kEnt.foldl (fun w e =>
    let w := if e.1 < b.nFree then addIvAt w e.1 (DyIv.point (e.2.2 * um e.2.1)) else w
    if e.1 == e.2.1 then w
    else if e.2.1 < b.nFree then addIvAt w e.2.1 (DyIv.point (e.2.2 * um e.1)) else w) init
  let uAt : Nat → Dy := fun i => b.u.getD i 0
  b.terms.foldl (fun w t =>
    let nd := t.dofs.size
    let nIv : DyIv := ⟨t.nLo, t.nHi⟩
    let cIv : DyIv := ⟨t.cLo, t.cHi⟩
    let td := elongFreeDot b.nFree t b.d
    (List.range nd).foldl (fun w r =>
      let dx := t.dofs.getD r 0
      if dx < b.nFree then
        let gUm := gMulRow t um r
        let gu := gMulRow t uAt r
        let contrib := DyIv.sub (DyIv.scale gUm nIv) (DyIv.scale (td * gu) cIv)
        addIvAt w dx contrib
      else w) w) afterK

/-- `en² = Σ_{i < nFree} max(|lo_i|, |hi_i|)²` for `F(ũ) - J(ũ) d`. -/
def newtonResNorm2 (b : PDBundle) : Dy :=
  let eIv := newtonResIv b
  dsum ((List.range b.nFree).map fun i =>
    let m := (eIv.getD i 0).mag
    m * m)

/-- `‖d‖₂²`. -/
def dNorm2 (b : PDBundle) : Dy :=
  dsum ((List.range b.nFree).map fun i =>
    let x := b.d.getD i 0
    x * x)

/-- Check `‖d‖₂ ≤ dn` and `‖F(ũ) - J(ũ) d‖₂ ≤ (η - dn) μ` without square roots. -/
def newtonStepOk (b : PDBundle) : Bool :=
  b.dn.nonneg &&
  Dy.le (dNorm2 b) (b.dn * b.dn) &&
  (b.eta - b.dn).nonneg &&
  Dy.le (newtonResNorm2 b) (((b.eta - b.dn) * b.mu) * ((b.eta - b.dn) * b.mu))

/-! ### Quadratic curvature bound `β` and Kantorovich / stability checks -/

/-- For every free DOF `k`, the sum of weights `w_e` of terms incident on `k` is `≤ β`. -/
def betaOk (b : PDBundle) : Bool :=
  let loads := b.terms.foldl (fun w t =>
    t.dofs.foldl (fun w d => if d < b.nFree then addDyAt w d t.w else w) w)
    (Array.replicate b.nFree 0)
  b.beta.nonneg && (List.range b.nFree).all fun k => Dy.le (loads.getD k 0) b.beta

/-- Exact polynomial Newton-Kantorovich checks (no square roots or divisions). -/
def kantorovichOk (b : PDBundle) : Bool :=
  b.mu.pos && b.beta.nonneg && b.eta.nonneg && b.radius.nonneg &&
  if b.beta.m == 0 then
    Dy.le b.eta b.radius && b.uniquenessRadius.isNone
  else
    let two : Dy := ⟨2, 0⟩
    let four : Dy := ⟨4, 0⟩
    dyLt (four * b.beta * b.eta) (b.mu * b.mu) &&
    Dy.le (b.eta * b.mu + b.beta * b.radius * b.radius) (b.mu * b.radius) &&
    dyLt (two * b.beta * b.radius) b.mu &&
    match b.uniquenessRadius with
    | some ru => ru.pos && Dy.le (two * b.beta * ru) b.mu
    | none => false

/-- Optional exact-solution stability margin check (`sym(A₀) ⪰ μ_A I` and `0 < margin ≤ μ_A - β r`). -/
def stabilityOk (b : PDBundle) : Bool :=
  match b.stability with
  | none => true
  | some st =>
    st.permA.size == b.nFree &&
    st.lACols.size == b.nFree &&
    st.muA.pos &&
    st.margin.pos &&
    Dy.le (st.margin + b.beta * b.radius) st.muA &&
    ivGershgorinOk b.nFree (a0Entries b) st.permA st.lACols st.muA

/-- Structural shape and index checks. -/
def shapeOk (b : PDBundle) : Bool :=
  decide (0 < b.nFree) &&
  decide (b.nFree ≤ b.nTotal) &&
  b.f.size == b.nFree &&
  b.u.size == b.nTotal &&
  b.d.size == b.nFree &&
  b.permJ.size == b.nFree &&
  b.lJCols.size == b.nFree &&
  b.kEnt.all (fun e => decide (e.1 < b.nTotal) && decide (e.2.1 < b.nTotal)) &&
  b.terms.all (termOk b.nTotal b.nFree b.u)

/-- The verified P-Delta bundle checker (`Certify.PDelta.check_sound`,
`Certify.PDelta.check_sound_stability`). -/
def check (b : PDBundle) : Bool :=
  shapeOk b &&
  kantorovichOk b &&
  betaOk b &&
  ivGershgorinOk b.nFree (jEntries b) b.permJ b.lJCols b.mu &&
  newtonStepOk b &&
  stabilityOk b

end Certify.PDelta
