/-
Executable checker for general second-order cone (Lorentz-cone) structural limit-analysis,
shakedown, stress-field, and optimal-design certificate bundles (`stabileo.conic-certificate.v1`).

All arithmetic uses exact rationals (`Rat`, Lean core only — no Mathlib dependency, so
`lake exe certcheck` compiles natively). `Certify.ConicSound` proves `check_sound` about
the `check` defined here.

The problem maximizes a linear objective `obj(z) = Σ cᵢ zᵢ` over `z ∈ ℝ^nv` subject to:
* affine equilibrium rows `Σ aᵢ zᵢ = rhs`;
* Lorentz (second-order) cones `q`: with scalar head `t_q(z) = Σ αᵢ zᵢ + β_q` (where the
  material capacity parameter `β_q` lies in `[betaLo, betaHi]`) and body entries
  `v_{q,j}(z) = Σ m_{j,i} zᵢ + const_j`, admissibility requires
  `0 ≤ t_q(z)` and `Σ_j v_{q,j}(z)² ≤ t_q(z)²`.

Special cases include:
* 2D/3D frame plastic collapse with coupled `N–My–Mz–V–T` interaction (ellipsoids and exact
  parabolic rotated cones),
* Melan–Koiter cyclic/seismic shakedown over a load-combination polytope,
* 2D reinforced-concrete stress fields (exact Nielsen no-tension + compression cap) and
  automated strut-and-tie minimum-rebar design (`obj = −steel_volume`),
* unreinforced masonry arches with no-tension thrust lines, finite crushing, and Coulomb
  sliding friction.
-/

namespace Certify.Conic

structure Aff where
  terms : List (Nat × Rat)
  const : Rat
  deriving Inhabited

structure EqRow where
  terms : List (Nat × Rat)
  rhs : Rat
  deriving Inhabited

structure Cone where
  tTerms : List (Nat × Rat)
  betaLo : Rat
  betaHi : Rat
  body : Array Aff
  deriving Inhabited

structure DualCone where
  s : Rat
  w : Array Rat
  deriving Inhabited

structure ConicBundle where
  nv : Nat
  obj : List (Nat × Rat)
  rows : Array EqRow
  cones : Array Cone
  /-- primal certificate -/
  objLo : Rat
  z : Array Rat
  /-- dual certificate -/
  mult : Array Rat
  dualCones : Array DualCone
  objUp : Rat

def termsEval (l : List (Nat × Rat)) (z : Array Rat) : Rat :=
  (l.map fun p => p.2 * z.getD p.1 0).sum

def affEval (a : Aff) (z : Array Rat) : Rat :=
  termsEval a.terms z + a.const

def sqSum (xs : List Rat) : Rat :=
  (xs.map fun v => v * v).sum

def conesOk (d : ConicBundle) : Bool :=
  d.cones.all fun q => decide (q.betaLo ≤ q.betaHi)

/-! ### Primal certificate -/

def rowOk (z : Array Rat) (r : EqRow) : Bool :=
  decide (termsEval r.terms z = r.rhs)

def primalConeOk (z : Array Rat) (q : Cone) : Bool :=
  let t := termsEval q.tTerms z + q.betaLo
  let bodySq := sqSum ((List.range q.body.size).map fun j => affEval (q.body.getD j default) z)
  decide (0 ≤ t) && decide (bodySq ≤ t * t)

def primalOk (d : ConicBundle) : Bool :=
  decide (d.objLo ≤ termsEval d.obj d.z) &&
  d.rows.all (rowOk d.z) &&
  d.cones.all (primalConeOk d.z)

/-! ### Dual certificate -/

def scaleTerms (k : Rat) (l : List (Nat × Rat)) : List (Nat × Rat) :=
  l.map fun p => (p.1, k * p.2)

def rowDualTerms (d : ConicBundle) : List (Nat × Rat) :=
  (List.range d.rows.size).flatMap fun r =>
    scaleTerms (d.mult.getD r 0) (d.rows.getD r default).terms

def coneDualTerms (q : Cone) (dq : DualCone) : List (Nat × Rat) :=
  scaleTerms dq.s q.tTerms ++
    (List.range q.body.size).flatMap fun j =>
      scaleTerms (dq.w.getD j 0) (q.body.getD j default).terms

def allDualTerms (d : ConicBundle) : List (Nat × Rat) :=
  d.obj ++ rowDualTerms d ++
    (List.range d.cones.size).flatMap fun i =>
      coneDualTerms (d.cones.getD i default) (d.dualCones.getD i default)

def accum (nv : Nat) (l : List (Nat × Rat)) : Array Rat :=
  l.foldl (fun A p => A.modify p.1 (· + p.2)) (Array.replicate nv 0)

def dualConeOk (q : Cone) (dq : DualCone) : Bool :=
  let wSq := sqSum ((List.range q.body.size).map fun j => dq.w.getD j 0)
  decide (0 ≤ dq.s) && decide (wSq ≤ dq.s * dq.s)

def dualBound (d : ConicBundle) : Rat :=
  -((List.range d.rows.size).map fun r =>
      d.mult.getD r 0 * (d.rows.getD r default).rhs).sum +
    ((List.range d.cones.size).map fun i =>
      let q := d.cones.getD i default
      let dq := d.dualCones.getD i default
      dq.s * q.betaHi +
        ((List.range q.body.size).map fun j =>
          dq.w.getD j 0 * (q.body.getD j default).const).sum).sum

def dualOk (d : ConicBundle) : Bool :=
  let A := allDualTerms d
  A.all (fun p => decide (p.1 < d.nv)) &&
  (accum d.nv A).all (fun v => decide (v = 0)) &&
  (List.range d.cones.size).all (fun i =>
    dualConeOk (d.cones.getD i default) (d.dualCones.getD i default)) &&
  decide (dualBound d ≤ d.objUp)

def check (d : ConicBundle) : Bool :=
  conesOk d && primalOk d && dualOk d

end Certify.Conic
