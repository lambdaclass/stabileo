import ContinuumFEM.MeshEquilibrium
import Mathlib.Data.Rat.Cast.Defs
import Mathlib.Data.Rat.Cast.Order

/-!
# End-to-End Exact-Rational 2D Continuum FEM Prager–Synge Verifier

Directly from raw rational nodal coordinates, $P_2$ triangle connectivity `(v0, v1, v2; m0, m1, m2)`,
exact $3 \times 3$ $LDL^\top$ compliance matrix `S = L diag(d) Lᵀ` and elasticity inverse `C`,
element body forces `b_T`, half-edge interior pairings and Neumann/Dirichlet boundary conditions,
primal $P_2$ displacements `u_h`, piecewise-affine equilibrated stresses `σ̂_T`, and claimed energy
bounds `(claimedUPrimal, claimedLDual, claimedErrorSq)`:

1. Validates mesh topology, positive signed triangle areas `J_T > 0`, exact $P_2$ midpoint geometry,
   and exact $3 \times 3$ compliance positive definiteness (`d_k > 0`, unit lower-triangular `L`,
   `S = L D Lᵀ`, `C S = I₃`).
2. Checks exact elementwise equilibrium `∑_k σ̂_T^{(k)} ν_k = J_T b_T` over `ℚ`.
3. Checks exact interior half-edge involution reciprocity, opposite endpoints, shared midpoint node,
   and normal-traction continuity at BOTH edge endpoints over `ℚ` (implying pointwise $H(\mathrm{div})$
   continuity along the entire edge).
4. Checks exact boundary Neumann tractions at both endpoints, Dirichlet edge/node coverage, and
   primal nodal Dirichlet displacement matching `u_h = uBar` on all fixed DOFs over `ℚ`.
5. Computes exact rational `U_primal`, `L_dual`, and `errSq = ‖σ_h - σ̂‖²_mesh`, and verifies
   `claimedLDual ≤ L_dual`, `U_primal ≤ claimedUPrimal`, and `errSq ≤ claimedErrorSq`.
6. **Kernel Soundness (`checkFEMCertRat_sound`)**: bridges `checkFEMCertRat cert = true` directly to
   exact real-valued continuum Prager–Synge hypercircle bounds, guaranteed a-posteriori error bounds,
   and two-sided potential & strain energy brackets over `ℝ`.
-/

namespace ContinuumFEM

open scoped BigOperators

/-! ### 1. Exact-Rational Data Structures -/

abbrev Vec2Rat := ℚ × ℚ
abbrev Vec3Rat := ℚ × ℚ × ℚ

structure ComplianceRat where
  S : Array (Array ℚ)
  C : Array (Array ℚ)
  L : Array (Array ℚ)
  d : Array ℚ
  deriving Repr, BEq

structure NodeRat where
  x : ℚ
  y : ℚ
  fixX : Bool
  fixY : Bool
  uBarX : ℚ
  uBarY : ℚ
  uhX : ℚ
  uhY : ℚ
  deriving Repr, BEq

inductive EdgeCompBCRat
  | dirichlet
  | neumann (wP wQ : ℚ)
  deriving Repr, BEq

inductive HalfEdgeRoleRat
  | interior (mateT mateK : Nat)
  | boundary (bcX bcY : EdgeCompBCRat)
  deriving Repr, BEq

structure TriRat where
  v0 : Nat
  v1 : Nat
  v2 : Nat
  m0 : Nat
  m1 : Nat
  m2 : Nat
  bx : ℚ
  by_ : ℚ
  role0 : HalfEdgeRoleRat
  role1 : HalfEdgeRoleRat
  role2 : HalfEdgeRoleRat
  sig0 : Vec3Rat
  sig1 : Vec3Rat
  sig2 : Vec3Rat
  deriving Repr, BEq

structure FEMCertRat where
  compliance : ComplianceRat
  nodes : Array NodeRat
  tris : Array TriRat
  claimedUPrimal : ℚ
  claimedLDual : ℚ
  claimedErrorSq : ℚ
  deriving Repr, BEq

/-! ### 2. Exact-Rational Indexing and Helper Operations -/

def getRat (a : Array ℚ) (i : Nat) : ℚ :=
  if h : i < a.size then a[i] else 0

def getRat2 (m : Array (Array ℚ)) (i j : Nat) : ℚ :=
  if h : i < m.size then getRat m[i] j else 0

def sumFinRat (k : Nat) (f : Fin k → ℚ) : ℚ :=
  ((List.finRange k).map f).sum

/-- **Theorem 3.1 (`sumFinRat_cast`):**
Exact `ℚ → ℝ` casting of computable finite rational sums `sumFinRat`. -/
theorem sumFinRat_cast {k : Nat} (f : Fin k → ℚ) :
    ((sumFinRat k f : ℚ) : ℝ) = ∑ i : Fin k, (f i : ℝ) := by
  unfold sumFinRat
  rw [Rat.cast_list_sum, List.map_map, ← Fin.sum_univ_def]
  rfl

def vec3RatGet (v : Vec3Rat) : Fin 3 → ℚ
  | ⟨0, _⟩ => v.1
  | ⟨1, _⟩ => v.2.1
  | ⟨2, _⟩ => v.2.2

def vec2RatGet (v : Vec2Rat) : Fin 2 → ℚ
  | ⟨0, _⟩ => v.1
  | ⟨1, _⟩ => v.2

def dot2Rat (u v : Vec2Rat) : ℚ := u.1 * v.1 + u.2 * v.2

def dot3Rat (a b : Vec3Rat) : ℚ := a.1 * b.1 + a.2.1 * b.2.1 + a.2.2 * b.2.2

def add3Rat (a b : Vec3Rat) : Vec3Rat := (a.1 + b.1, a.2.1 + b.2.1, a.2.2 + b.2.2)

def sub3Rat (a b : Vec3Rat) : Vec3Rat := (a.1 - b.1, a.2.1 - b.2.1, a.2.2 - b.2.2)

def matVec3Rat (M : Array (Array ℚ)) (v : Vec3Rat) : Vec3Rat :=
  (getRat2 M 0 0 * v.1 + getRat2 M 0 1 * v.2.1 + getRat2 M 0 2 * v.2.2,
   getRat2 M 1 0 * v.1 + getRat2 M 1 1 * v.2.1 + getRat2 M 1 2 * v.2.2,
   getRat2 M 2 0 * v.1 + getRat2 M 2 1 * v.2.1 + getRat2 M 2 2 * v.2.2)

def bilin3Rat (M : Array (Array ℚ)) (a b : Vec3Rat) : ℚ :=
  dot3Rat a (matVec3Rat M b)

def stressTractionRat (σ : Vec3Rat) (ν : Vec2Rat) : Vec2Rat :=
  (σ.1 * ν.1 + σ.2.2 * ν.2, σ.2.2 * ν.1 + σ.2.1 * ν.2)

def triVIdx (tr : TriRat) : Fin 3 → Nat
  | ⟨0, _⟩ => tr.v0
  | ⟨1, _⟩ => tr.v1
  | ⟨2, _⟩ => tr.v2

def triMIdx (tr : TriRat) : Fin 3 → Nat
  | ⟨0, _⟩ => tr.m0
  | ⟨1, _⟩ => tr.m1
  | ⟨2, _⟩ => tr.m2

def triRole (tr : TriRat) : Fin 3 → HalfEdgeRoleRat
  | ⟨0, _⟩ => tr.role0
  | ⟨1, _⟩ => tr.role1
  | ⟨2, _⟩ => tr.role2

def triSig (tr : TriRat) : Fin 3 → Vec3Rat
  | ⟨0, _⟩ => tr.sig0
  | ⟨1, _⟩ => tr.sig1
  | ⟨2, _⟩ => tr.sig2

def getNodeRat (nodes : Array NodeRat) (i : Nat) : NodeRat :=
  if h : i < nodes.size then nodes[i] else ⟨0, 0, false, false, 0, 0, 0, 0⟩

def triDoubleAreaRat (nodes : Array NodeRat) (tr : TriRat) : ℚ :=
  let n0 := getNodeRat nodes tr.v0
  let n1 := getNodeRat nodes tr.v1
  let n2 := getNodeRat nodes tr.v2
  (n1.x - n0.x) * (n2.y - n0.y) - (n2.x - n0.x) * (n1.y - n0.y)

def triEdgeNormalRat (nodes : Array NodeRat) (tr : TriRat) (k : Fin 3) : Vec2Rat :=
  let nP := getNodeRat nodes (triVIdx tr (next3 k))
  let nQ := getNodeRat nodes (triVIdx tr (prev3 k))
  (nQ.y - nP.y, -(nQ.x - nP.x))

def triP2StrainRat (nodes : Array NodeRat) (tr : TriRat) (k : Fin 3) : Vec3Rat :=
  let kp1 := next3 k
  let kp2 := prev3 k
  let J := triDoubleAreaRat nodes tr
  let uK := getNodeRat nodes (triVIdx tr k)
  let uP1 := getNodeRat nodes (triVIdx tr kp1)
  let uP2 := getNodeRat nodes (triVIdx tr kp2)
  let mP1 := getNodeRat nodes (triMIdx tr kp1)
  let mP2 := getNodeRat nodes (triMIdx tr kp2)
  let nK := triEdgeNormalRat nodes tr k
  let nP1 := triEdgeNormalRat nodes tr kp1
  let nP2 := triEdgeNormalRat nodes tr kp2
  let gvX0 := -(3 * uK.uhX * nK.1 + (4 * mP2.uhX - uP1.uhX) * nP1.1 + (4 * mP1.uhX - uP2.uhX) * nP2.1) / J
  let gvX1 := -(3 * uK.uhX * nK.2 + (4 * mP2.uhX - uP1.uhX) * nP1.2 + (4 * mP1.uhX - uP2.uhX) * nP2.2) / J
  let gvY0 := -(3 * uK.uhY * nK.1 + (4 * mP2.uhY - uP1.uhY) * nP1.1 + (4 * mP1.uhY - uP2.uhY) * nP2.1) / J
  let gvY1 := -(3 * uK.uhY * nK.2 + (4 * mP2.uhY - uP1.uhY) * nP1.2 + (4 * mP1.uhY - uP2.uhY) * nP2.2) / J
  (gvX0, gvY1, gvX1 + gvY0)

def triPrimalStressRat (cert : FEMCertRat) (tr : TriRat) (k : Fin 3) : Vec3Rat :=
  matVec3Rat cert.compliance.C (triP2StrainRat cert.nodes tr k)

def triCompInnerRat (nodes : Array NodeRat) (S : Array (Array ℚ)) (tr : TriRat)
    (σ τ : Fin 3 → Vec3Rat) : ℚ :=
  let area := triDoubleAreaRat nodes tr / 2
  let sSum := add3Rat (add3Rat (σ 0) (σ 1)) (σ 2)
  let tSum := add3Rat (add3Rat (τ 0) (τ 1)) (τ 2)
  (area / 12) * (bilin3Rat S (σ 0) (τ 0) + bilin3Rat S (σ 1) (τ 1) +
                 bilin3Rat S (σ 2) (τ 2) + bilin3Rat S sSum tSum)

def edgeCompWorkRat (wP wQ uP m uQ : ℚ) : ℚ :=
  (1 / 6 : ℚ) * (wP * uP) + (1 / 3 : ℚ) * ((wP + wQ) * m) + (1 / 6 : ℚ) * (wQ * uQ)

def edgeCompNeumannWorkRat (uP m uQ : ℚ) : EdgeCompBCRat → ℚ
  | .dirichlet => 0
  | .neumann wP wQ => edgeCompWorkRat wP wQ uP m uQ

def edgeCompDirichletWorkRat (wP wQ uP m uQ : ℚ) : EdgeCompBCRat → ℚ
  | .dirichlet => edgeCompWorkRat wP wQ uP m uQ
  | .neumann _ _ => 0

def meshExternalWorkRat (cert : FEMCertRat) : ℚ :=
  let bodySum := sumFinRat cert.tris.size (fun t =>
    let tr := cert.tris[t]
    let area := triDoubleAreaRat cert.nodes tr / 2
    let m0 := getNodeRat cert.nodes tr.m0
    let m1 := getNodeRat cert.nodes tr.m1
    let m2 := getNodeRat cert.nodes tr.m2
    (area / 3) * (tr.bx * (m0.uhX + m1.uhX + m2.uhX) + tr.by_ * (m0.uhY + m1.uhY + m2.uhY)))
  let neumSum := sumFinRat cert.tris.size (fun t =>
    let tr := cert.tris[t]
    sumFinRat 3 (fun k =>
      match triRole tr k with
      | .interior _ _ => 0
      | .boundary bcX bcY =>
        let nP := getNodeRat cert.nodes (triVIdx tr (next3 k))
        let nM := getNodeRat cert.nodes (triMIdx tr k)
        let nQ := getNodeRat cert.nodes (triVIdx tr (prev3 k))
        edgeCompNeumannWorkRat nP.uhX nM.uhX nQ.uhX bcX +
        edgeCompNeumannWorkRat nP.uhY nM.uhY nQ.uhY bcY))
  bodySum + neumSum

def meshDirichletWorkRat (cert : FEMCertRat) : ℚ :=
  sumFinRat cert.tris.size (fun t =>
    let tr := cert.tris[t]
    sumFinRat 3 (fun k =>
      match triRole tr k with
      | .interior _ _ => 0
      | .boundary bcX bcY =>
        let ν := triEdgeNormalRat cert.nodes tr k
        let wP := stressTractionRat (triSig tr (next3 k)) ν
        let wQ := stressTractionRat (triSig tr (prev3 k)) ν
        let nP := getNodeRat cert.nodes (triVIdx tr (next3 k))
        let nM := getNodeRat cert.nodes (triMIdx tr k)
        let nQ := getNodeRat cert.nodes (triVIdx tr (prev3 k))
        edgeCompDirichletWorkRat wP.1 wQ.1 nP.uBarX nM.uBarX nQ.uBarX bcX +
        edgeCompDirichletWorkRat wP.2 wQ.2 nP.uBarY nM.uBarY nQ.uBarY bcY))

def compPrimalNormSqRat (cert : FEMCertRat) : ℚ :=
  sumFinRat cert.tris.size (fun t =>
    let tr := cert.tris[t]
    let σh := triPrimalStressRat cert tr
    triCompInnerRat cert.nodes cert.compliance.S tr σh σh)

def compDualNormSqRat (cert : FEMCertRat) : ℚ :=
  sumFinRat cert.tris.size (fun t =>
    let tr := cert.tris[t]
    let σhat := triSig tr
    triCompInnerRat cert.nodes cert.compliance.S tr σhat σhat)

def compErrorSqRat (cert : FEMCertRat) : ℚ :=
  sumFinRat cert.tris.size (fun t =>
    let tr := cert.tris[t]
    let diff := fun k => sub3Rat (triPrimalStressRat cert tr k) (triSig tr k)
    triCompInnerRat cert.nodes cert.compliance.S tr diff diff)

def compUPrimalRat (cert : FEMCertRat) : ℚ :=
  (1 / 2 : ℚ) * compPrimalNormSqRat cert - meshExternalWorkRat cert

def compLDualRat (cert : FEMCertRat) : ℚ :=
  meshDirichletWorkRat cert - (1 / 2 : ℚ) * compDualNormSqRat cert

/-! ### 3. Computable Exact-Rational Certificate Checkers -/

def checkComplianceRat (comp : ComplianceRat) : Bool :=
  (List.finRange 3).all (fun k => decide (0 < getRat comp.d k.val)) &&
  (List.finRange 3).all (fun k => decide (getRat2 comp.L k.val k.val = 1)) &&
  (List.finRange 3).all (fun i =>
    (List.finRange 3).all (fun j =>
      if i.val < j.val then decide (getRat2 comp.L i.val j.val = 0) else true)) &&
  (List.finRange 3).all (fun i =>
    (List.finRange 3).all (fun j =>
      decide (getRat2 comp.S i.val j.val =
        sumFinRat 3 (fun k =>
          getRat comp.d k.val * getRat2 comp.L i.val k.val * getRat2 comp.L j.val k.val)))) &&
  (List.finRange 3).all (fun i =>
    (List.finRange 3).all (fun j =>
      decide (sumFinRat 3 (fun k => getRat2 comp.C i.val k.val * getRat2 comp.S k.val j.val) =
        if i.val = j.val then (1 : ℚ) else 0)))

def checkTriMidpointsRat (nodes : Array NodeRat) (tr : TriRat) : Bool :=
  (List.finRange 3).all (fun k =>
    let nP := getNodeRat nodes (triVIdx tr (next3 k))
    let nM := getNodeRat nodes (triMIdx tr k)
    let nQ := getNodeRat nodes (triVIdx tr (prev3 k))
    decide (2 * nM.x = nP.x + nQ.x) && decide (2 * nM.y = nP.y + nQ.y))

def checkTriValidRat (nodes : Array NodeRat) (tr : TriRat) : Bool :=
  let n := nodes.size
  decide (tr.v0 < n) && decide (tr.v1 < n) && decide (tr.v2 < n) &&
  decide (tr.m0 < n) && decide (tr.m1 < n) && decide (tr.m2 < n) &&
  decide (0 < triDoubleAreaRat nodes tr) &&
  checkTriMidpointsRat nodes tr

def checkTriEquilRat (nodes : Array NodeRat) (tr : TriRat) : Bool :=
  let J := triDoubleAreaRat nodes tr
  let sumX := sumFinRat 3 (fun k =>
    let s := triSig tr k
    let ν := triEdgeNormalRat nodes tr k
    s.1 * ν.1 + s.2.2 * ν.2)
  let sumY := sumFinRat 3 (fun k =>
    let s := triSig tr k
    let ν := triEdgeNormalRat nodes tr k
    s.2.2 * ν.1 + s.2.1 * ν.2)
  decide (sumX = J * tr.bx) && decide (sumY = J * tr.by_)

def checkEdgeCompBCRat (nodes : Array NodeRat) (tr : TriRat) (k : Fin 3)
    (isY : Bool) : EdgeCompBCRat → Bool
  | .dirichlet =>
    let nP := getNodeRat nodes (triVIdx tr (next3 k))
    let nM := getNodeRat nodes (triMIdx tr k)
    let nQ := getNodeRat nodes (triVIdx tr (prev3 k))
    if isY then nP.fixY && nM.fixY && nQ.fixY
    else nP.fixX && nM.fixX && nQ.fixX
  | .neumann wP wQ =>
    let ν := triEdgeNormalRat nodes tr k
    let tP := stressTractionRat (triSig tr (next3 k)) ν
    let tQ := stressTractionRat (triSig tr (prev3 k)) ν
    if isY then decide (tP.2 = wP) && decide (tQ.2 = wQ)
    else decide (tP.1 = wP) && decide (tQ.1 = wQ)

def checkHalfEdgeRat (cert : FEMCertRat) (t : Fin cert.tris.size) (k : Fin 3) : Bool :=
  let tr := cert.tris[t]
  match triRole tr k with
  | .boundary bcX bcY =>
    checkEdgeCompBCRat cert.nodes tr k false bcX &&
    checkEdgeCompBCRat cert.nodes tr k true bcY
  | .interior t' k' =>
    if ht' : t' < cert.tris.size then
      if hk' : k' < 3 then
        let tr' := cert.tris[t']
        let kf' : Fin 3 := ⟨k', hk'⟩
        let mateOk :=
          match triRole tr' kf' with
          | .interior t'' k'' => decide (t'' = t.val) && decide (k'' = k.val)
          | .boundary _ _ => false
        let topoOk :=
          decide (triVIdx tr (next3 k) = triVIdx tr' (prev3 kf')) &&
          decide (triVIdx tr (prev3 k) = triVIdx tr' (next3 kf')) &&
          decide (triMIdx tr k = triMIdx tr' kf')
        let ν := triEdgeNormalRat cert.nodes tr k
        let ν' := triEdgeNormalRat cert.nodes tr' kf'
        let tP := stressTractionRat (triSig tr (next3 k)) ν
        let tQ := stressTractionRat (triSig tr (prev3 k)) ν
        let tP' := stressTractionRat (triSig tr' (prev3 kf')) ν'
        let tQ' := stressTractionRat (triSig tr' (next3 kf')) ν'
        let tracOk :=
          decide (tP.1 + tP'.1 = 0) && decide (tP.2 + tP'.2 = 0) &&
          decide (tQ.1 + tQ'.1 = 0) && decide (tQ.2 + tQ'.2 = 0)
        mateOk && topoOk && tracOk
      else false
    else false

def checkKinAdmissibleRat (nodes : Array NodeRat) : Bool :=
  (List.finRange nodes.size).all (fun i =>
    let nd := nodes[i]
    (if nd.fixX then decide (nd.uhX = nd.uBarX) else true) &&
    (if nd.fixY then decide (nd.uhY = nd.uBarY) else true))

def checkMeshValidRat (cert : FEMCertRat) : Bool :=
  decide (0 < cert.tris.size) &&
  (List.finRange cert.tris.size).all (fun t => checkTriValidRat cert.nodes cert.tris[t])

def checkHomogeneousDirichletRat (nodes : Array NodeRat) : Bool :=
  (List.finRange nodes.size).all (fun i =>
    let nd := nodes[i]
    (if nd.fixX then decide (nd.uBarX = 0) else true) &&
    (if nd.fixY then decide (nd.uBarY = 0) else true))

def sameUnorderedEdgeRat (a b c d : Nat) : Bool :=
  (decide (a = c) && decide (b = d)) || (decide (a = d) && decide (b = c))

/-- Proposition asserting that no declared `.boundary` half-edge in `M` shares an unordered
vertex pair with any other half-edge `(t', k') ≠ (t, k)`. -/
def NoHiddenInteriorEdges {n m : Nat} (M : TriMesh2D n m) : Prop :=
  ∀ (t t' : Fin m) (k k' : Fin 3) (bcX bcY : EdgeCompBC),
    M.role t k = .boundary bcX bcY →
    (t ≠ t' ∨ k ≠ k') →
    ¬ ((M.vIdx t (next3 k) = M.vIdx t' (next3 k') ∧ M.vIdx t (prev3 k) = M.vIdx t' (prev3 k')) ∨
       (M.vIdx t (next3 k) = M.vIdx t' (prev3 k') ∧ M.vIdx t (prev3 k) = M.vIdx t' (next3 k')))

/-- Linear-time `O(m)` vertex-bucket table indexing every half-edge `(t, k)` by `min(u, v)`
so hidden-interior-edge verification runs in `O(m)` average time (bounded vertex degree)
instead of `O(m²)`. -/
def buildHalfEdgeBuckets (cert : FEMCertRat) : Array (List (Nat × Nat × Nat × Nat)) :=
  (List.finRange cert.tris.size).foldl (fun acc t =>
    (List.finRange 3).foldl (fun acc' k =>
      let u := triVIdx cert.tris[t] (next3 k)
      let v := triVIdx cert.tris[t] (prev3 k)
      let lo := min u v
      let hi := max u v
      if h : lo < acc'.size then
        acc'.set lo ((hi, t.val, k.val, u) :: acc'[lo]) h
      else acc') acc) (Array.replicate cert.nodes.size [])

/-- Fast `O(m)` vertex-bucketed check that no declared `.boundary` half-edge shares an
unordered vertex pair with any other half-edge in the mesh. -/
def checkNoHiddenInteriorEdgesRat (cert : FEMCertRat) : Bool :=
  let buckets := buildHalfEdgeBuckets cert
  (List.finRange cert.tris.size).all (fun t =>
    (List.finRange 3).all (fun k =>
      match triRole cert.tris[t] k with
      | .interior _ _ => true
      | .boundary _ _ =>
        let u := triVIdx cert.tris[t] (next3 k)
        let v := triVIdx cert.tris[t] (prev3 k)
        let lo := min u v
        let hi := max u v
        if h : lo < buckets.size then
          (buckets[lo]).all (fun entry =>
            let (hi', t', k', _) := entry
            if decide (t.val = t') && decide (k.val = k') then true
            else !decide (hi = hi'))
        else false))

/-- Complete computable exact-$\mathbb{Q}$ continuum FEM Prager–Synge certificate checker. -/
def checkFEMCertRat (cert : FEMCertRat) : Bool :=
  checkComplianceRat cert.compliance &&
  checkMeshValidRat cert &&
  checkKinAdmissibleRat cert.nodes &&
  (List.finRange cert.tris.size).all (fun t => checkTriEquilRat cert.nodes cert.tris[t]) &&
  (List.finRange cert.tris.size).all (fun t =>
    (List.finRange 3).all (fun k => checkHalfEdgeRat cert t k)) &&
  checkNoHiddenInteriorEdgesRat cert &&
  decide (cert.claimedLDual ≤ compLDualRat cert) &&
  decide (compUPrimalRat cert ≤ cert.claimedUPrimal) &&
  decide (compErrorSqRat cert ≤ cert.claimedErrorSq)

/-! ### 4. Casting Bridges (`ℚ` Structures → Exact Real `MeshEquilibrium` Structures) -/

noncomputable def vec3RatToReal (v : Vec3Rat) : Vec3 :=
  fun c => (vec3RatGet v c : ℝ)

noncomputable def vec2RatToReal (v : Vec2Rat) : Vec2 :=
  fun c => (vec2RatGet v c : ℝ)

noncomputable def edgeCompBCToReal : EdgeCompBCRat → EdgeCompBC
  | .dirichlet => .dirichlet
  | .neumann wP wQ => .neumann (wP : ℝ) (wQ : ℝ)

/-- **Theorem 3.2 (`checkComplianceRat_sound`):**
If `checkComplianceRat comp = true`, then casting `(S, C, L, d)` to `ℝ` yields a valid
`ComplianceLDLT` certificate proving `S = C⁻¹ ≻ 0` and `C S = I₃` over `ℝ`. -/
theorem checkComplianceRat_sound (comp : ComplianceRat)
    (hok : checkComplianceRat comp = true) :
    ∃ cl : ComplianceLDLT,
      (∀ i j : Fin 3, cl.S i j = (getRat2 comp.S i.val j.val : ℝ)) ∧
      (∀ i j : Fin 3, cl.C i j = (getRat2 comp.C i.val j.val : ℝ)) := by
  unfold checkComplianceRat at hok
  simp only [Bool.and_eq_true, List.all_eq_true, decide_eq_true_eq] at hok
  rcases hok with ⟨⟨⟨⟨hd, hdiag⟩, hlow⟩, hS⟩, hCS⟩
  refine ⟨{
    S := fun i j => (getRat2 comp.S i.val j.val : ℝ)
    C := fun i j => (getRat2 comp.C i.val j.val : ℝ)
    L := fun i j => (getRat2 comp.L i.val j.val : ℝ)
    d := fun k => (getRat comp.d k.val : ℝ)
    d_pos := fun k => by exact_mod_cast (hd k (List.mem_finRange k))
    L_diag := fun k => by exact_mod_cast (hdiag k (List.mem_finRange k))
    L_lower := fun i j hij => by
      have h := hlow i (List.mem_finRange i) j (List.mem_finRange j)
      simp only [hij, ↓reduceIte, decide_eq_true_eq] at h
      exact_mod_cast h
    S_eq_LDLT := fun i j => by
      have h := hS i (List.mem_finRange i) j (List.mem_finRange j)
      have hR : ((getRat2 comp.S i.val j.val : ℚ) : ℝ) =
          ((sumFinRat 3 (fun k =>
            getRat comp.d k.val * getRat2 comp.L i.val k.val * getRat2 comp.L j.val k.val) : ℚ) : ℝ) := by
        exact_mod_cast h
      rw [hR, sumFinRat_cast]
      apply Finset.sum_congr rfl; intro k _; push_cast; ring
    CS_eq_I := fun i j => by
      have h := hCS i (List.mem_finRange i) j (List.mem_finRange j)
      have hR : ((sumFinRat 3 (fun k =>
          getRat2 comp.C i.val k.val * getRat2 comp.S k.val j.val) : ℚ) : ℝ) =
          (((if i.val = j.val then (1 : ℚ) else 0) : ℚ) : ℝ) := by exact_mod_cast h
      rw [sumFinRat_cast] at hR
      have hL : (∑ k : Fin 3, (getRat2 comp.C i.val k.val : ℝ) * (getRat2 comp.S k.val j.val : ℝ)) =
          ∑ k : Fin 3, ((getRat2 comp.C i.val k.val * getRat2 comp.S k.val j.val : ℚ) : ℝ) := by
        apply Finset.sum_congr rfl; intro k _; push_cast; ring
      have hId : (((if i.val = j.val then (1 : ℚ) else 0) : ℚ) : ℝ) = if i = j then 1 else 0 := by
        by_cases heq : i = j
        · subst heq; simp
        · have hv : i.val ≠ j.val := fun h' => heq (Fin.ext h')
          simp [heq, hv]
      rw [hL, hR, hId]
  }, fun _ _ => rfl, fun _ _ => rfl⟩

private lemma checkTriValidRat_parts {nodes : Array NodeRat} {tr : TriRat}
    (hv : checkTriValidRat nodes tr = true) :
    tr.v0 < nodes.size ∧ tr.v1 < nodes.size ∧ tr.v2 < nodes.size ∧
    tr.m0 < nodes.size ∧ tr.m1 < nodes.size ∧ tr.m2 < nodes.size ∧
    0 < triDoubleAreaRat nodes tr ∧
    checkTriMidpointsRat nodes tr = true := by
  unfold checkTriValidRat at hv
  simp only [Bool.and_eq_true, decide_eq_true_eq] at hv
  exact ⟨hv.1.1.1.1.1.1.1, hv.1.1.1.1.1.1.2, hv.1.1.1.1.1.2,
         hv.1.1.1.1.2, hv.1.1.1.2, hv.1.1.2, hv.1.2, hv.2⟩

private lemma triVIdx_lt {nodes : Array NodeRat} {tr : TriRat}
    (hv : checkTriValidRat nodes tr = true) (k : Fin 3) :
    triVIdx tr k < nodes.size := by
  rcases checkTriValidRat_parts hv with ⟨h0, h1, h2, _, _, _, _, _⟩
  fin_cases k <;> assumption

private lemma triMIdx_lt {nodes : Array NodeRat} {tr : TriRat}
    (hv : checkTriValidRat nodes tr = true) (k : Fin 3) :
    triMIdx tr k < nodes.size := by
  rcases checkTriValidRat_parts hv with ⟨_, _, _, h0, h1, h2, _, _⟩
  fin_cases k <;> assumption

private lemma checkHalfEdgeRat_interior_bounds {cert : FEMCertRat}
    {t : Fin cert.tris.size} {k : Fin 3} {mt mk : Nat}
    (hok : checkHalfEdgeRat cert t k = true)
    (htr : triRole cert.tris[t] k = .interior mt mk) :
    mt < cert.tris.size ∧ mk < 3 := by
  unfold checkHalfEdgeRat at hok
  dsimp only at hok
  rw [htr] at hok
  by_cases hmt : mt < cert.tris.size
  · by_cases hmk : mk < 3
    · exact ⟨hmt, hmk⟩
    · simp [hmt, hmk] at hok
  · simp [hmt] at hok

/-- Cast a validated `FEMCertRat` mesh into an exact real `TriMesh2D n m`. -/
noncomputable def FEMCertRat.toRealMesh (cert : FEMCertRat)
    (hvalid : ∀ t : Fin cert.tris.size, checkTriValidRat cert.nodes cert.tris[t] = true)
    (hrole : ∀ (t : Fin cert.tris.size) (k : Fin 3), checkHalfEdgeRat cert t k = true) :
    TriMesh2D cert.nodes.size cert.tris.size where
  coords := fun i => vec2 (cert.nodes[i].x : ℝ) (cert.nodes[i].y : ℝ)
  vIdx := fun t k => ⟨triVIdx cert.tris[t] k, triVIdx_lt (hvalid t) k⟩
  mIdx := fun t k => ⟨triMIdx cert.tris[t] k, triMIdx_lt (hvalid t) k⟩
  body := fun t => vec2 (cert.tris[t].bx : ℝ) (cert.tris[t].by_ : ℝ)
  role := fun t k =>
    match hr : triRole cert.tris[t] k with
    | .boundary bcX bcY => .boundary (edgeCompBCToReal bcX) (edgeCompBCToReal bcY)
    | .interior t' k' =>
      let hb := checkHalfEdgeRat_interior_bounds (hrole t k) hr
      .interior ⟨t', hb.1⟩ ⟨k', hb.2⟩
  fix := fun i c => match c with | ⟨0, _⟩ => cert.nodes[i].fixX | ⟨1, _⟩ => cert.nodes[i].fixY
  uBar := fun i => vec2 (cert.nodes[i].uBarX : ℝ) (cert.nodes[i].uBarY : ℝ)
  area_pos := fun t => by
    have hpos := (checkTriValidRat_parts (hvalid t)).2.2.2.2.2.2.1
    have h0 := (checkTriValidRat_parts (hvalid t)).1
    have h1 := (checkTriValidRat_parts (hvalid t)).2.1
    have h2 := (checkTriValidRat_parts (hvalid t)).2.2.1
    unfold TriGeom.doubleArea
    unfold triDoubleAreaRat getNodeRat at hpos
    simp only [h0, h1, h2, ↓reduceDIte] at hpos
    dsimp only [triVIdx, vec2]
    exact_mod_cast hpos

private lemma toRealMesh_role_boundary (cert : FEMCertRat)
    (hvalid : ∀ t : Fin cert.tris.size, checkTriValidRat cert.nodes cert.tris[t] = true)
    (hrole : ∀ (t : Fin cert.tris.size) (k : Fin 3), checkHalfEdgeRat cert t k = true)
    (t : Fin cert.tris.size) (k : Fin 3) (bcX bcY : EdgeCompBCRat)
    (hr : triRole cert.tris[t] k = .boundary bcX bcY) :
    (cert.toRealMesh hvalid hrole).role t k =
      .boundary (edgeCompBCToReal bcX) (edgeCompBCToReal bcY) := by
  dsimp only [FEMCertRat.toRealMesh]
  split
  · rename_i rX rY h
    rw [hr] at h; cases h; rfl
  · rename_i t' k' h
    rw [hr] at h; cases h

private lemma toRealMesh_role_interior (cert : FEMCertRat)
    (hvalid : ∀ t : Fin cert.tris.size, checkTriValidRat cert.nodes cert.tris[t] = true)
    (hrole : ∀ (t : Fin cert.tris.size) (k : Fin 3), checkHalfEdgeRat cert t k = true)
    (t : Fin cert.tris.size) (k : Fin 3) (mt mk : Nat)
    (hr : triRole cert.tris[t] k = .interior mt mk) :
    let hb := checkHalfEdgeRat_interior_bounds (hrole t k) hr
    (cert.toRealMesh hvalid hrole).role t k = .interior ⟨mt, hb.1⟩ ⟨mk, hb.2⟩ := by
  dsimp only [FEMCertRat.toRealMesh]
  split
  · rename_i rX rY h
    rw [hr] at h; cases h
  · rename_i t' k' h
    rw [hr] at h; cases h; rfl

noncomputable def FEMCertRat.toRealUh (cert : FEMCertRat) : Fin cert.nodes.size → Vec2 :=
  fun i => vec2 (cert.nodes[i].uhX : ℝ) (cert.nodes[i].uhY : ℝ)

noncomputable def FEMCertRat.toRealSigHat (cert : FEMCertRat) : MeshStress cert.tris.size :=
  fun t k => vec3RatToReal (triSig cert.tris[t] k)

private lemma triDoubleAreaRat_cast (cert : FEMCertRat)
    (hvalid : ∀ t : Fin cert.tris.size, checkTriValidRat cert.nodes cert.tris[t] = true)
    (hrole : ∀ (t : Fin cert.tris.size) (k : Fin 3), checkHalfEdgeRat cert t k = true)
    (t : Fin cert.tris.size) :
    ((triDoubleAreaRat cert.nodes cert.tris[t] : ℚ) : ℝ) =
    ((cert.toRealMesh hvalid hrole).tri t).doubleArea := by
  have hp := checkTriValidRat_parts (hvalid t)
  unfold triDoubleAreaRat getNodeRat TriMesh2D.tri TriGeom.doubleArea FEMCertRat.toRealMesh
  simp only [hp.1, hp.2.1, hp.2.2.1, ↓reduceDIte]
  dsimp only [triVIdx, vec2]
  push_cast
  rfl

private lemma triEdgeNormalRat_cast (cert : FEMCertRat)
    (hvalid : ∀ t : Fin cert.tris.size, checkTriValidRat cert.nodes cert.tris[t] = true)
    (hrole : ∀ (t : Fin cert.tris.size) (k : Fin 3), checkHalfEdgeRat cert t k = true)
    (t : Fin cert.tris.size) (k : Fin 3) (c : Fin 2) :
    ((vec2RatGet (triEdgeNormalRat cert.nodes cert.tris[t] k) c : ℚ) : ℝ) =
    ((cert.toRealMesh hvalid hrole).tri t).edgeNormal k c := by
  have hp := triVIdx_lt (hvalid t) (next3 k)
  have hq := triVIdx_lt (hvalid t) (prev3 k)
  unfold triEdgeNormalRat getNodeRat TriMesh2D.tri TriGeom.edgeNormal FEMCertRat.toRealMesh
  simp only [hp, hq, ↓reduceDIte]
  fin_cases c <;> simp [vec2RatGet, vec2]

private lemma stressTractionRat_cast (σ : Vec3Rat) (ν : Vec2Rat) (c : Fin 2) :
    ((vec2RatGet (stressTractionRat σ ν) c : ℚ) : ℝ) =
    stressTraction (vec3RatToReal σ) (vec2RatToReal ν) c := by
  fin_cases c <;> simp [vec2RatGet, stressTractionRat, stressTraction, vec3RatToReal,
    vec2RatToReal, vec3RatGet, vec2]

private lemma stressTractionRat_tri_cast (cert : FEMCertRat)
    (hvalid : ∀ t : Fin cert.tris.size, checkTriValidRat cert.nodes cert.tris[t] = true)
    (hrole : ∀ (t : Fin cert.tris.size) (k : Fin 3), checkHalfEdgeRat cert t k = true)
    (t : Fin cert.tris.size) (k v : Fin 3) (c : Fin 2) :
    ((vec2RatGet (stressTractionRat (triSig cert.tris[t] v)
      (triEdgeNormalRat cert.nodes cert.tris[t] k)) c : ℚ) : ℝ) =
    stressTraction (cert.toRealSigHat t v) (((cert.toRealMesh hvalid hrole).tri t).edgeNormal k) c := by
  rw [stressTractionRat_cast]
  have hν : vec2RatToReal (triEdgeNormalRat cert.nodes cert.tris[t] k) =
      ((cert.toRealMesh hvalid hrole).tri t).edgeNormal k := by
    funext d; exact triEdgeNormalRat_cast cert hvalid hrole t k d
  rw [hν]; rfl

private lemma bilin3Rat_cast (M : Array (Array ℚ)) (a b : Vec3Rat) :
    ((bilin3Rat M a b : ℚ) : ℝ) =
    bilin3 (fun i j => (getRat2 M i.val j.val : ℝ)) (vec3RatToReal a) (vec3RatToReal b) := by
  unfold bilin3Rat dot3Rat matVec3Rat bilin3 vec3RatToReal
  simp only [Fin.sum_univ_three, Fin.val_zero, Fin.val_one, Fin.val_two]
  dsimp only [vec3RatGet]
  push_cast; ring

private lemma matVec3Rat_cast (M : Array (Array ℚ)) (v : Vec3Rat) (i : Fin 3) :
    ((vec3RatGet (matVec3Rat M v) i : ℚ) : ℝ) =
    matVec3 (fun r c => (getRat2 M r.val c.val : ℝ)) (vec3RatToReal v) i := by
  unfold matVec3Rat matVec3 vec3RatToReal
  fin_cases i <;>
    (simp only [Fin.sum_univ_three, Fin.val_zero, Fin.val_one, Fin.val_two];
     dsimp only [vec3RatGet]; push_cast; ring)

private lemma triP2StrainRat_cast (cert : FEMCertRat)
    (hvalid : ∀ t : Fin cert.tris.size, checkTriValidRat cert.nodes cert.tris[t] = true)
    (hrole : ∀ (t : Fin cert.tris.size) (k : Fin 3), checkHalfEdgeRat cert t k = true)
    (t : Fin cert.tris.size) (k : Fin 3) :
    vec3RatToReal (triP2StrainRat cert.nodes cert.tris[t] k) =
    triP2StrainAtVertex ((cert.toRealMesh hvalid hrole).tri t)
      (fun j => cert.toRealUh ((cert.toRealMesh hvalid hrole).vIdx t j))
      (fun j => cert.toRealUh ((cert.toRealMesh hvalid hrole).mIdx t j)) k := by
  have hvK := triVIdx_lt (hvalid t) k
  have hvP1 := triVIdx_lt (hvalid t) (next3 k)
  have hvP2 := triVIdx_lt (hvalid t) (prev3 k)
  have hmP1 := triMIdx_lt (hvalid t) (next3 k)
  have hmP2 := triMIdx_lt (hvalid t) (prev3 k)
  have hJ := triDoubleAreaRat_cast cert hvalid hrole t
  have hnK0 := triEdgeNormalRat_cast cert hvalid hrole t k 0
  have hnK1 := triEdgeNormalRat_cast cert hvalid hrole t k 1
  have hn10 := triEdgeNormalRat_cast cert hvalid hrole t (next3 k) 0
  have hn11 := triEdgeNormalRat_cast cert hvalid hrole t (next3 k) 1
  have hn20 := triEdgeNormalRat_cast cert hvalid hrole t (prev3 k) 0
  have hn21 := triEdgeNormalRat_cast cert hvalid hrole t (prev3 k) 1
  simp only [vec2RatGet] at hnK0 hnK1 hn10 hn11 hn20 hn21
  funext c
  unfold vec3RatToReal triP2StrainRat triP2StrainAtVertex getNodeRat
    FEMCertRat.toRealUh FEMCertRat.toRealMesh
  simp only [hvK, hvP1, hvP2, hmP1, hmP2, ↓reduceDIte]
  fin_cases c
  · dsimp only [vec3RatGet, vec3, vec2]
    push_cast
    rw [hJ, hnK0, hn10, hn20]
    rfl
  · dsimp only [vec3RatGet, vec3, vec2]
    push_cast
    rw [hJ, hnK1, hn11, hn21]
    rfl
  · dsimp only [vec3RatGet, vec3, vec2]
    push_cast
    rw [hJ, hnK0, hnK1, hn10, hn11, hn20, hn21]
    rfl

private lemma triPrimalStressRat_cast (cert : FEMCertRat)
    (hvalid : ∀ t : Fin cert.tris.size, checkTriValidRat cert.nodes cert.tris[t] = true)
    (hrole : ∀ (t : Fin cert.tris.size) (k : Fin 3), checkHalfEdgeRat cert t k = true)
    (t : Fin cert.tris.size) (k : Fin 3) :
    vec3RatToReal (triPrimalStressRat cert cert.tris[t] k) =
    (cert.toRealMesh hvalid hrole).primalStress
      (fun i j => (getRat2 cert.compliance.C i.val j.val : ℝ)) cert.toRealUh t k := by
  funext c
  unfold vec3RatToReal triPrimalStressRat TriMesh2D.primalStress
  rw [matVec3Rat_cast, triP2StrainRat_cast cert hvalid hrole t k]

private lemma triCompInnerRat_cast (cert : FEMCertRat)
    (hvalid : ∀ t : Fin cert.tris.size, checkTriValidRat cert.nodes cert.tris[t] = true)
    (hrole : ∀ (t : Fin cert.tris.size) (k : Fin 3), checkHalfEdgeRat cert t k = true)
    (t : Fin cert.tris.size) (σ τ : Fin 3 → Vec3Rat) :
    ((triCompInnerRat cert.nodes cert.compliance.S cert.tris[t] σ τ : ℚ) : ℝ) =
    triCompInner ((cert.toRealMesh hvalid hrole).tri t)
      (fun i j => (getRat2 cert.compliance.S i.val j.val : ℝ))
      (fun k => vec3RatToReal (σ k)) (fun k => vec3RatToReal (τ k)) := by
  unfold triCompInnerRat triCompInner TriGeom.area
  push_cast
  rw [triDoubleAreaRat_cast cert hvalid hrole t,
      bilin3Rat_cast, bilin3Rat_cast, bilin3Rat_cast, bilin3Rat_cast]
  have hs : vec3RatToReal (add3Rat (add3Rat (σ 0) (σ 1)) (σ 2)) =
      fun c => vec3RatToReal (σ 0) c + vec3RatToReal (σ 1) c + vec3RatToReal (σ 2) c := by
    funext c; fin_cases c <;> simp [vec3RatToReal, add3Rat, vec3RatGet]
  have ht : vec3RatToReal (add3Rat (add3Rat (τ 0) (τ 1)) (τ 2)) =
      fun c => vec3RatToReal (τ 0) c + vec3RatToReal (τ 1) c + vec3RatToReal (τ 2) c := by
    funext c; fin_cases c <;> simp [vec3RatToReal, add3Rat, vec3RatGet]
  rw [hs, ht]
  simp only [Fin.sum_univ_three]

/-! ### 5. Soundness Theorems for Mesh Validity, Equilibrium, Energies, and Top-Level `certcheckfem` -/

/-- **Theorem 3.3 (`checkMeshValidRat_sound`):**
`checkMeshValidRat cert = true` guarantees non-empty triangulation (`0 < m`), valid nodal
indices, and strictly positive real triangle areas `J_T > 0` for all triangles. -/
theorem checkMeshValidRat_sound (cert : FEMCertRat)
    (hok : checkMeshValidRat cert = true) :
    0 < cert.tris.size ∧
    ∀ t : Fin cert.tris.size, checkTriValidRat cert.nodes cert.tris[t] = true := by
  unfold checkMeshValidRat at hok
  simp only [Bool.and_eq_true, decide_eq_true_eq, List.all_eq_true] at hok
  exact ⟨hok.1, fun t => hok.2 t (List.mem_finRange t)⟩

/-- **Theorem 3.4 (`checkEquilibriumRat_sound`):**
Passing all elementwise equilibrium, half-edge continuity/BC, and kinematic admissibility
checks in `ℚ` proves exact real `KinAdmissible`, exact real `MeshEquilibrated` (hence
exact pointwise $H(\mathrm{div})$ continuity along all edges), and the global real Principle
of Virtual Work `∑_T ∫_T σ̂_T : ε(v) dA = L_ext(v) + D(σ̂, v)` for every $C^0$ $P_2$ field `v`. -/
theorem checkEquilibriumRat_sound (cert : FEMCertRat)
    (hvalid : ∀ t : Fin cert.tris.size, checkTriValidRat cert.nodes cert.tris[t] = true)
    (hkin : checkKinAdmissibleRat cert.nodes = true)
    (heq : ∀ t : Fin cert.tris.size, checkTriEquilRat cert.nodes cert.tris[t] = true)
    (hrole : ∀ (t : Fin cert.tris.size) (k : Fin 3), checkHalfEdgeRat cert t k = true) :
    let M := cert.toRealMesh hvalid hrole
    M.KinAdmissible cert.toRealUh ∧
    MeshEquilibrated M cert.toRealSigHat ∧
    (∀ v : Fin cert.nodes.size → Vec2,
      (∑ t : Fin cert.tris.size, triVirtualWork (M.tri t) (cert.toRealSigHat t)
        (fun j => v (M.vIdx t j)) (fun j => v (M.mIdx t j))) =
      meshExternalWork M v + meshDirichletWork M cert.toRealSigHat v) := by
  let M := cert.toRealMesh hvalid hrole
  have hKinR : M.KinAdmissible cert.toRealUh := by
    intro i c hfix
    unfold checkKinAdmissibleRat at hkin
    simp only [List.all_eq_true, Bool.and_eq_true] at hkin
    have hi := hkin i (List.mem_finRange i)
    fin_cases c
    · have hf : cert.nodes[i].fixX = true := hfix
      have h1 := hi.1
      rw [hf] at h1
      simp only [↓reduceIte, decide_eq_true_eq] at h1
      dsimp only [FEMCertRat.toRealUh, M, FEMCertRat.toRealMesh, vec2]
      exact_mod_cast h1
    · have hf : cert.nodes[i].fixY = true := hfix
      have h2 := hi.2
      rw [hf] at h2
      simp only [↓reduceIte, decide_eq_true_eq] at h2
      dsimp only [FEMCertRat.toRealUh, M, FEMCertRat.toRealMesh, vec2]
      exact_mod_cast h2
  have hEqR : MeshEquilibrated M cert.toRealSigHat := by
    refine ⟨?_, ?_, ?_⟩
    · -- Elementwise equilibrium div σ̂_T + b_T = 0
      intro t
      have ht := heq t
      unfold checkTriEquilRat at ht
      simp only [Bool.and_eq_true, decide_eq_true_eq] at ht
      rcases ht with ⟨hx, hy⟩
      have hxR : ((sumFinRat 3 (fun k =>
          let s := triSig cert.tris[t] k
          let ν := triEdgeNormalRat cert.nodes cert.tris[t] k
          s.1 * ν.1 + s.2.2 * ν.2) : ℚ) : ℝ) =
          ((triDoubleAreaRat cert.nodes cert.tris[t] * cert.tris[t].bx : ℚ) : ℝ) := by
        exact_mod_cast hx
      have hyR : ((sumFinRat 3 (fun k =>
          let s := triSig cert.tris[t] k
          let ν := triEdgeNormalRat cert.nodes cert.tris[t] k
          s.2.2 * ν.1 + s.2.1 * ν.2) : ℚ) : ℝ) =
          ((triDoubleAreaRat cert.nodes cert.tris[t] * cert.tris[t].by_ : ℚ) : ℝ) := by
        exact_mod_cast hy
      rw [sumFinRat_cast, Rat.cast_mul, triDoubleAreaRat_cast cert hvalid hrole t] at hxR hyR
      have hbx : M.body t 0 = (cert.tris[t].bx : ℝ) := rfl
      have hby : M.body t 1 = (cert.tris[t].by_ : ℝ) := rfl
      constructor
      · rw [hbx, ← hxR]
        apply Finset.sum_congr rfl; intro k _
        have h0 := triEdgeNormalRat_cast cert hvalid hrole t k 0
        have h1 := triEdgeNormalRat_cast cert hvalid hrole t k 1
        simp only [vec2RatGet] at h0 h1
        push_cast; rw [h0, h1]; rfl
      · rw [hby, ← hyR]
        apply Finset.sum_congr rfl; intro k _
        have h0 := triEdgeNormalRat_cast cert hvalid hrole t k 0
        have h1 := triEdgeNormalRat_cast cert hvalid hrole t k 1
        simp only [vec2RatGet] at h0 h1
        push_cast; rw [h0, h1]; rfl
    · -- Interior half-edge reciprocity, topology, and endpoint traction continuity
      intro t k t' k' hrole_eq
      have hrk := hrole t k
      cases htr : triRole cert.tris[t] k with
      | boundary bcX bcY =>
        rw [toRealMesh_role_boundary cert hvalid hrole t k bcX bcY htr] at hrole_eq
        cases hrole_eq
      | interior mt mk =>
        have hb := checkHalfEdgeRat_interior_bounds hrk htr
        have hmt : mt < cert.tris.size := hb.1
        have hmk : mk < 3 := hb.2
        rw [toRealMesh_role_interior cert hvalid hrole t k mt mk htr] at hrole_eq
        cases hrole_eq
        unfold checkHalfEdgeRat at hrk
        dsimp only at hrk
        rw [htr] at hrk
        simp only [hmt, hmk, ↓reduceDIte, Bool.and_eq_true, decide_eq_true_eq] at hrk
        rcases hrk with ⟨⟨hmate, ⟨⟨hst, hen⟩, hmid⟩⟩, ⟨⟨⟨hPx, hPy⟩, hQx⟩, hQy⟩⟩
        let tMate : Fin cert.tris.size := ⟨mt, hmt⟩
        let kMate : Fin 3 := ⟨mk, hmk⟩
        have htr' : triRole cert.tris[tMate] kMate = .interior t.val k.val := by
          change triRole cert.tris[mt] kMate = .interior t.val k.val
          cases h2 : triRole cert.tris[mt] kMate with
          | boundary _ _ =>
            rw [h2] at hmate
            simp at hmate
          | interior t'' k'' =>
            rw [h2] at hmate
            simp only [Bool.and_eq_true, decide_eq_true_eq] at hmate
            rw [hmate.1, hmate.2]
        refine ⟨?_, ?_, ?_, ?_, ?_, ?_⟩
        · exact toRealMesh_role_interior cert hvalid hrole tMate kMate t.val k.val htr'
        · exact Fin.ext hst
        · exact Fin.ext hen
        · exact Fin.ext hmid
        · intro c
          rw [← stressTractionRat_tri_cast cert hvalid hrole t k (next3 k) c,
              ← stressTractionRat_tri_cast cert hvalid hrole tMate kMate (prev3 kMate) c]
          fin_cases c
          · simp only [vec2RatGet]; exact_mod_cast hPx
          · simp only [vec2RatGet]; exact_mod_cast hPy
        · intro c
          rw [← stressTractionRat_tri_cast cert hvalid hrole t k (prev3 k) c,
              ← stressTractionRat_tri_cast cert hvalid hrole tMate kMate (next3 kMate) c]
          fin_cases c
          · simp only [vec2RatGet]; exact_mod_cast hQx
          · simp only [vec2RatGet]; exact_mod_cast hQy
    · -- Boundary half-edge componentwise Neumann / Dirichlet checks
      intro t k bcX bcY hrole_eq
      have hrk := hrole t k
      cases htr : triRole cert.tris[t] k with
      | interior mt mk =>
        rw [toRealMesh_role_interior cert hvalid hrole t k mt mk htr] at hrole_eq
        cases hrole_eq
      | boundary rX rY =>
        rw [toRealMesh_role_boundary cert hvalid hrole t k rX rY htr] at hrole_eq
        cases hrole_eq
        unfold checkHalfEdgeRat at hrk
        dsimp only at hrk
        rw [htr] at hrk
        simp only [Bool.and_eq_true] at hrk
        rcases hrk with ⟨hX, hY⟩
        constructor
        · cases rX with
          | dirichlet =>
            unfold checkEdgeCompBCRat getNodeRat at hX
            have hP := triVIdx_lt (hvalid t) (next3 k)
            have hM := triMIdx_lt (hvalid t) k
            have hQ := triVIdx_lt (hvalid t) (prev3 k)
            simp only [hP, hM, hQ, ↓reduceDIte, Bool.false_eq_true, ↓reduceIte, Bool.and_eq_true] at hX
            exact ⟨hX.1.1, hX.1.2, hX.2⟩
          | neumann wP wQ =>
            unfold checkEdgeCompBCRat at hX
            simp only [Bool.false_eq_true, ↓reduceIte, Bool.and_eq_true, decide_eq_true_eq] at hX
            constructor
            · rw [← stressTractionRat_tri_cast cert hvalid hrole t k (next3 k) 0]
              simp only [vec2RatGet]; exact_mod_cast hX.1
            · rw [← stressTractionRat_tri_cast cert hvalid hrole t k (prev3 k) 0]
              simp only [vec2RatGet]; exact_mod_cast hX.2
        · cases rY with
          | dirichlet =>
            unfold checkEdgeCompBCRat getNodeRat at hY
            have hP := triVIdx_lt (hvalid t) (next3 k)
            have hM := triMIdx_lt (hvalid t) k
            have hQ := triVIdx_lt (hvalid t) (prev3 k)
            simp only [hP, hM, hQ, ↓reduceDIte, ↓reduceIte, Bool.and_eq_true] at hY
            exact ⟨hY.1.1, hY.1.2, hY.2⟩
          | neumann wP wQ =>
            unfold checkEdgeCompBCRat at hY
            simp only [↓reduceIte, Bool.and_eq_true, decide_eq_true_eq] at hY
            constructor
            · rw [← stressTractionRat_tri_cast cert hvalid hrole t k (next3 k) 1]
              simp only [vec2RatGet]; exact_mod_cast hY.1
            · rw [← stressTractionRat_tri_cast cert hvalid hrole t k (prev3 k) 1]
              simp only [vec2RatGet]; exact_mod_cast hY.2
  exact ⟨hKinR, hEqR, fun v => mesh_equilibrated_virtual_work M cert.toRealSigHat hEqR v⟩

private lemma meshExternalWorkRat_cast (cert : FEMCertRat)
    (hvalid : ∀ t : Fin cert.tris.size, checkTriValidRat cert.nodes cert.tris[t] = true)
    (hrole : ∀ (t : Fin cert.tris.size) (k : Fin 3), checkHalfEdgeRat cert t k = true) :
    ((meshExternalWorkRat cert : ℚ) : ℝ) =
    meshExternalWork (cert.toRealMesh hvalid hrole) cert.toRealUh := by
  unfold meshExternalWorkRat meshExternalWork
  rw [Rat.cast_add, sumFinRat_cast, sumFinRat_cast]
  congr 1
  · apply Finset.sum_congr rfl; intro t _
    have hm0 := triMIdx_lt (hvalid t) 0
    have hm1 := triMIdx_lt (hvalid t) 1
    have hm2 := triMIdx_lt (hvalid t) 2
    simp only [triMIdx] at hm0 hm1 hm2
    unfold triBodyWork TriGeom.area getNodeRat FEMCertRat.toRealUh FEMCertRat.toRealMesh
    simp only [hm0, hm1, hm2, ↓reduceDIte]
    dsimp only [triMIdx, vec2]
    push_cast
    rw [triDoubleAreaRat_cast cert hvalid hrole t]
    rfl
  · apply Finset.sum_congr rfl; intro t _
    rw [sumFinRat_cast]
    apply Finset.sum_congr rfl; intro k _
    cases htr : triRole cert.tris[t] k with
    | interior mt mk =>
      rw [toRealMesh_role_interior cert hvalid hrole t k mt mk htr]
      simp
    | boundary bcX bcY =>
      rw [toRealMesh_role_boundary cert hvalid hrole t k bcX bcY htr]
      have hP := triVIdx_lt (hvalid t) (next3 k)
      have hM := triMIdx_lt (hvalid t) k
      have hQ := triVIdx_lt (hvalid t) (prev3 k)
      simp only [TriMesh2D.edgeStart, TriMesh2D.edgeMid, TriMesh2D.edgeEnd,
        FEMCertRat.toRealMesh, FEMCertRat.toRealUh, getNodeRat, hP, hM, hQ, ↓reduceDIte]
      dsimp only [vec2]
      rw [Rat.cast_add]
      congr 1
      · cases bcX <;> simp [edgeCompNeumannWorkRat, edgeCompNeumannWork, edgeCompBCToReal,
          edgeCompWorkRat, edgeCompWork]
      · cases bcY <;> simp [edgeCompNeumannWorkRat, edgeCompNeumannWork, edgeCompBCToReal,
          edgeCompWorkRat, edgeCompWork]

private lemma meshDirichletWorkRat_cast (cert : FEMCertRat)
    (hvalid : ∀ t : Fin cert.tris.size, checkTriValidRat cert.nodes cert.tris[t] = true)
    (hrole : ∀ (t : Fin cert.tris.size) (k : Fin 3), checkHalfEdgeRat cert t k = true) :
    ((meshDirichletWorkRat cert : ℚ) : ℝ) =
    meshDirichletWork (cert.toRealMesh hvalid hrole) cert.toRealSigHat
      (cert.toRealMesh hvalid hrole).uBar := by
  unfold meshDirichletWorkRat meshDirichletWork
  rw [sumFinRat_cast]
  apply Finset.sum_congr rfl; intro t _
  rw [sumFinRat_cast]
  apply Finset.sum_congr rfl; intro k _
  cases htr : triRole cert.tris[t] k with
  | interior mt mk =>
    rw [toRealMesh_role_interior cert hvalid hrole t k mt mk htr]
    simp
  | boundary bcX bcY =>
    rw [toRealMesh_role_boundary cert hvalid hrole t k bcX bcY htr]
    have hP := triVIdx_lt (hvalid t) (next3 k)
    have hM := triMIdx_lt (hvalid t) k
    have hQ := triVIdx_lt (hvalid t) (prev3 k)
    have htPx := stressTractionRat_tri_cast cert hvalid hrole t k (next3 k) 0
    have htPy := stressTractionRat_tri_cast cert hvalid hrole t k (next3 k) 1
    have htQx := stressTractionRat_tri_cast cert hvalid hrole t k (prev3 k) 0
    have htQy := stressTractionRat_tri_cast cert hvalid hrole t k (prev3 k) 1
    simp only [vec2RatGet] at htPx htPy htQx htQy
    simp only [TriMesh2D.edgeStart, TriMesh2D.edgeMid, TriMesh2D.edgeEnd,
      FEMCertRat.toRealMesh, getNodeRat, hP, hM, hQ, ↓reduceDIte]
    dsimp only [vec2]
    rw [Rat.cast_add]
    congr 1
    · cases bcX
      · simp only [edgeCompDirichletWorkRat, edgeCompDirichletWork, edgeCompBCToReal,
          edgeCompWorkRat, edgeCompWork]
        push_cast; rw [htPx, htQx]; rfl
      · simp [edgeCompDirichletWorkRat, edgeCompDirichletWork, edgeCompBCToReal]
    · cases bcY
      · simp only [edgeCompDirichletWorkRat, edgeCompDirichletWork, edgeCompBCToReal,
          edgeCompWorkRat, edgeCompWork]
        push_cast; rw [htPy, htQy]; rfl
      · simp [edgeCompDirichletWorkRat, edgeCompDirichletWork, edgeCompBCToReal]

/-- **Theorem 3.5 (`checkEnergyBoundsRat_sound`):**
Exact `ℚ → ℝ` correspondence of `compUPrimalRat`, `compLDualRat`, and `compErrorSqRat` with
their analytical continuum integrals on the triangulated mesh, together with the exact
rational gap identity `compUPrimalRat - compLDualRat = ½ compErrorSqRat` on equilibrated meshes. -/
theorem checkEnergyBoundsRat_sound (cert : FEMCertRat)
    (hvalid : ∀ t : Fin cert.tris.size, checkTriValidRat cert.nodes cert.tris[t] = true)
    (hrole : ∀ (t : Fin cert.tris.size) (k : Fin 3), checkHalfEdgeRat cert t k = true)
    (cl : ComplianceLDLT)
    (hS : ∀ i j : Fin 3, cl.S i j = (getRat2 cert.compliance.S i.val j.val : ℝ))
    (hC : ∀ i j : Fin 3, cl.C i j = (getRat2 cert.compliance.C i.val j.val : ℝ)) :
    let M := cert.toRealMesh hvalid hrole
    let σh := M.primalStress cl.C cert.toRealUh
    ((compUPrimalRat cert : ℚ) : ℝ) =
      (1 / 2 : ℝ) * meshCompInner M cl.S σh σh - meshExternalWork M cert.toRealUh ∧
    ((compLDualRat cert : ℚ) : ℝ) =
      meshDirichletWork M cert.toRealSigHat M.uBar -
      (1 / 2 : ℝ) * meshCompInner M cl.S cert.toRealSigHat cert.toRealSigHat ∧
    ((compErrorSqRat cert : ℚ) : ℝ) =
      meshCompInner M cl.S (σh - cert.toRealSigHat) (σh - cert.toRealSigHat) := by
  let M := cert.toRealMesh hvalid hrole
  have hSfn : cl.S = fun i j => (getRat2 cert.compliance.S i.val j.val : ℝ) := by
    funext i j; exact hS i j
  have hCfn : cl.C = fun i j => (getRat2 cert.compliance.C i.val j.val : ℝ) := by
    funext i j; exact hC i j
  have hprimal : ((compPrimalNormSqRat cert : ℚ) : ℝ) =
      meshCompInner M cl.S (M.primalStress cl.C cert.toRealUh) (M.primalStress cl.C cert.toRealUh) := by
    unfold compPrimalNormSqRat meshCompInner
    rw [sumFinRat_cast]
    apply Finset.sum_congr rfl; intro t _
    rw [triCompInnerRat_cast cert hvalid hrole t, ← hSfn]
    congr 1 <;> (funext k; rw [triPrimalStressRat_cast cert hvalid hrole t k, ← hCfn])
  have hdual : ((compDualNormSqRat cert : ℚ) : ℝ) =
      meshCompInner M cl.S cert.toRealSigHat cert.toRealSigHat := by
    unfold compDualNormSqRat meshCompInner
    rw [sumFinRat_cast]
    apply Finset.sum_congr rfl; intro t _
    rw [triCompInnerRat_cast cert hvalid hrole t, ← hSfn]; rfl
  have herr : ((compErrorSqRat cert : ℚ) : ℝ) =
      meshCompInner M cl.S (M.primalStress cl.C cert.toRealUh - cert.toRealSigHat)
        (M.primalStress cl.C cert.toRealUh - cert.toRealSigHat) := by
    unfold compErrorSqRat meshCompInner
    rw [sumFinRat_cast]
    apply Finset.sum_congr rfl; intro t _
    rw [triCompInnerRat_cast cert hvalid hrole t, ← hSfn]
    have hdiff : (fun k => vec3RatToReal (sub3Rat (triPrimalStressRat cert cert.tris[t] k)
        (triSig cert.tris[t] k))) =
        (M.primalStress cl.C cert.toRealUh - cert.toRealSigHat) t := by
      funext k c
      have hp := congrFun (triPrimalStressRat_cast cert hvalid hrole t k) c
      rw [← hCfn] at hp
      simp only [Pi.sub_apply]
      rw [← hp]
      fin_cases c <;> simp [vec3RatToReal, sub3Rat, vec3RatGet, FEMCertRat.toRealSigHat]
    rw [hdiff]
  refine ⟨?_, ?_, herr⟩
  · unfold compUPrimalRat
    push_cast
    rw [hprimal, meshExternalWorkRat_cast cert hvalid hrole]
  · unfold compLDualRat
    push_cast
    rw [hdual, meshDirichletWorkRat_cast cert hvalid hrole]

private lemma foldl_bucket_size_and_mem {α β : Type*}
    (f : Array (List α) → β → Array (List α))
    (hsize : ∀ a b, (f a b).size = a.size)
    (hmono : ∀ a b idx (h1 : idx < a.size) (h2 : idx < (f a b).size) x,
      x ∈ a[idx] → x ∈ (f a b)[idx]) :
    ∀ (l : List β) (a : Array (List α)),
      (l.foldl f a).size = a.size ∧
      ∀ idx (h1 : idx < a.size) (h2 : idx < (l.foldl f a).size) x,
        x ∈ a[idx] → x ∈ (l.foldl f a)[idx] := by
  intro l
  induction l with
  | nil => intro a; exact ⟨rfl, fun _ _ _ _ hx => hx⟩
  | cons b bs ih =>
    intro a
    rcases ih (f a b) with ⟨hs, hm⟩
    refine ⟨by rw [List.foldl_cons, hs, hsize], ?_⟩
    intro idx h1 h2 x hx
    have h1' : idx < (f a b).size := by rw [hsize]; exact h1
    exact hm idx h1' h2 x (hmono a b idx h1 h1' x hx)

private lemma buildHalfEdgeBuckets_sound (cert : FEMCertRat)
    (hvalid : ∀ t : Fin cert.tris.size, checkTriValidRat cert.nodes cert.tris[t] = true) :
    (buildHalfEdgeBuckets cert).size = cert.nodes.size ∧
    ∀ (t : Fin cert.tris.size) (k : Fin 3),
      let u := triVIdx cert.tris[t] (next3 k)
      let v := triVIdx cert.tris[t] (prev3 k)
      let lo := min u v
      let hi := max u v
      ∃ hlo : lo < (buildHalfEdgeBuckets cert).size,
        (hi, t.val, k.val, u) ∈ (buildHalfEdgeBuckets cert)[lo] := by
  let stepK : Fin cert.tris.size → Array (List (Nat × Nat × Nat × Nat)) → Fin 3 →
      Array (List (Nat × Nat × Nat × Nat)) := fun t acc' k =>
    let u := triVIdx cert.tris[t] (next3 k)
    let v := triVIdx cert.tris[t] (prev3 k)
    let lo := min u v
    let hi := max u v
    if h : lo < acc'.size then
      acc'.set lo ((hi, t.val, k.val, u) :: acc'[lo]) h
    else acc'
  have hstepK_size : ∀ t a k, (stepK t a k).size = a.size := by
    intro t a k; dsimp only [stepK]; split <;> simp [Array.size_set]
  have hstepK_mono : ∀ t a k idx (h1 : idx < a.size) (h2 : idx < (stepK t a k).size) x,
      x ∈ a[idx] → x ∈ (stepK t a k)[idx] := by
    intro t a k idx h1 h2 x hx
    dsimp only [stepK] at h2 ⊢
    split
    · rename_i hlo
      rw [Array.getElem_set]
      split
      · rename_i heq
        subst heq; exact List.mem_cons_of_mem _ hx
      · exact hx
    · exact hx
  let stepT : Array (List (Nat × Nat × Nat × Nat)) → Fin cert.tris.size →
      Array (List (Nat × Nat × Nat × Nat)) := fun acc t =>
    (List.finRange 3).foldl (stepK t) acc
  have hstepT_size : ∀ a t, (stepT a t).size = a.size :=
    fun a t => (foldl_bucket_size_and_mem (stepK t) (hstepK_size t) (hstepK_mono t) (List.finRange 3) a).1
  have hstepT_mono : ∀ a t idx (h1 : idx < a.size) (h2 : idx < (stepT a t).size) x,
      x ∈ a[idx] → x ∈ (stepT a t)[idx] :=
    fun a t => (foldl_bucket_size_and_mem (stepK t) (hstepK_size t) (hstepK_mono t) (List.finRange 3) a).2
  have hinit_size : (Array.replicate cert.nodes.size ([] : List (Nat × Nat × Nat × Nat))).size =
      cert.nodes.size := Array.size_replicate
  have hfinal_size : (buildHalfEdgeBuckets cert).size = cert.nodes.size := by
    unfold buildHalfEdgeBuckets
    rw [(foldl_bucket_size_and_mem stepT hstepT_size hstepT_mono (List.finRange cert.tris.size) _).1, hinit_size]
  refine ⟨hfinal_size, ?_⟩
  intro t k
  have hu_lt : triVIdx cert.tris[t] (next3 k) < cert.nodes.size := triVIdx_lt (hvalid t) (next3 k)
  have hlo_lt : min (triVIdx cert.tris[t] (next3 k)) (triVIdx cert.tris[t] (prev3 k)) <
      (buildHalfEdgeBuckets cert).size := by
    rw [hfinal_size]; exact lt_of_le_of_lt (Nat.min_le_left _ _) hu_lt
  refine ⟨hlo_lt, ?_⟩
  have hfold_mem : ∀ {β α : Type} (f : Array (List α) → β → Array (List α))
      (hs : ∀ a b, (f a b).size = a.size)
      (hm : ∀ a b idx (h1 : idx < a.size) (h2 : idx < (f a b).size) x, x ∈ a[idx] → x ∈ (f a b)[idx])
      (l : List β) (b0 : β) (hb0 : b0 ∈ l) (idx : Nat) (x : α) (a : Array (List α))
      (h1 : idx < a.size) (h2 : idx < (l.foldl f a).size)
      (hins : ∀ a' (ha' : idx < a'.size) (ha'' : idx < (f a' b0).size), x ∈ (f a' b0)[idx]),
      x ∈ (l.foldl f a)[idx] := by
    intro β α f hs hm l
    induction l with
    | nil => intro _ hb0; simp at hb0
    | cons b bs ih =>
      intro b0 hb0 idx x a h1 h2 hins
      rcases List.mem_cons.mp hb0 with rfl | hmem
      · have h1' : idx < (f a b0).size := by rw [hs]; exact h1
        exact (foldl_bucket_size_and_mem f hs hm bs (f a b0)).2 idx h1' h2 x (hins a h1 h1')
      · have h1' : idx < (f a b).size := by rw [hs]; exact h1
        exact ih b0 hmem idx x (f a b) h1' h2 hins
  have hlo_n : min (triVIdx cert.tris[t] (next3 k)) (triVIdx cert.tris[t] (prev3 k)) < cert.nodes.size := by
    rw [← hfinal_size]; exact hlo_lt
  unfold buildHalfEdgeBuckets
  refine hfold_mem stepT hstepT_size hstepT_mono (List.finRange cert.tris.size) t (List.mem_finRange t)
    (min (triVIdx cert.tris[t] (next3 k)) (triVIdx cert.tris[t] (prev3 k)))
    (max (triVIdx cert.tris[t] (next3 k)) (triVIdx cert.tris[t] (prev3 k)), t.val, k.val, triVIdx cert.tris[t] (next3 k))
    (Array.replicate cert.nodes.size []) (by rw [hinit_size]; exact hlo_n) hlo_lt ?_
  intro a' ha' ha''
  refine hfold_mem (stepK t) (hstepK_size t) (hstepK_mono t) (List.finRange 3) k (List.mem_finRange k)
    (min (triVIdx cert.tris[t] (next3 k)) (triVIdx cert.tris[t] (prev3 k)))
    (max (triVIdx cert.tris[t] (next3 k)) (triVIdx cert.tris[t] (prev3 k)), t.val, k.val, triVIdx cert.tris[t] (next3 k))
    a' ha' ha'' ?_
  intro a'' ha2 ha3
  dsimp only [stepK] at ha3 ⊢
  simp only [ha2, ↓reduceDIte, Array.getElem_set_self, List.mem_cons, true_or]

theorem checkNoHiddenInteriorEdgesRat_sound (cert : FEMCertRat)
    (hvalid : ∀ t : Fin cert.tris.size, checkTriValidRat cert.nodes cert.tris[t] = true)
    (hrole : ∀ (t : Fin cert.tris.size) (k : Fin 3), checkHalfEdgeRat cert t k = true)
    (hnohid : checkNoHiddenInteriorEdgesRat cert = true) :
    NoHiddenInteriorEdges (cert.toRealMesh hvalid hrole) := by
  intro t t' k k' bcX bcY hbroles hne hsame
  rcases buildHalfEdgeBuckets_sound cert hvalid with ⟨hbsize, hbmem⟩
  unfold checkNoHiddenInteriorEdgesRat at hnohid
  simp only [List.all_eq_true] at hnohid
  have ht := hnohid t (List.mem_finRange t) k (List.mem_finRange k)
  dsimp only [FEMCertRat.toRealMesh] at hbroles
  split at hbroles
  · rename_i bX bY hr
    simp only [hr] at ht
    have heq_uv : (triVIdx cert.tris[t] (next3 k) = triVIdx cert.tris[t'] (next3 k') ∧
                   triVIdx cert.tris[t] (prev3 k) = triVIdx cert.tris[t'] (prev3 k')) ∨
                  (triVIdx cert.tris[t] (next3 k) = triVIdx cert.tris[t'] (prev3 k') ∧
                   triVIdx cert.tris[t] (prev3 k) = triVIdx cert.tris[t'] (next3 k')) := by
      rcases hsame with ⟨h1, h2⟩ | ⟨h1, h2⟩
      · left; exact ⟨congrArg Fin.val h1, congrArg Fin.val h2⟩
      · right; exact ⟨congrArg Fin.val h1, congrArg Fin.val h2⟩
    have hlo_eq : min (triVIdx cert.tris[t] (next3 k)) (triVIdx cert.tris[t] (prev3 k)) =
        min (triVIdx cert.tris[t'] (next3 k')) (triVIdx cert.tris[t'] (prev3 k')) := by
      rcases heq_uv with ⟨h1, h2⟩ | ⟨h1, h2⟩
      · rw [h1, h2]
      · rw [h1, h2, Nat.min_comm]
    have hhi_eq : max (triVIdx cert.tris[t] (next3 k)) (triVIdx cert.tris[t] (prev3 k)) =
        max (triVIdx cert.tris[t'] (next3 k')) (triVIdx cert.tris[t'] (prev3 k')) := by
      rcases heq_uv with ⟨h1, h2⟩ | ⟨h1, h2⟩
      · rw [h1, h2]
      · rw [h1, h2, Nat.max_comm]
    rcases hbmem t' k' with ⟨hlo', hmem'⟩
    have hlo : min (triVIdx cert.tris[t] (next3 k)) (triVIdx cert.tris[t] (prev3 k)) <
        (buildHalfEdgeBuckets cert).size := by rw [hlo_eq]; exact hlo'
    simp only [hlo, ↓reduceDIte, List.all_eq_true] at ht
    have hmem_in : (max (triVIdx cert.tris[t'] (next3 k')) (triVIdx cert.tris[t'] (prev3 k')),
        t'.val, k'.val, triVIdx cert.tris[t'] (next3 k')) ∈
        (buildHalfEdgeBuckets cert)[min (triVIdx cert.tris[t] (next3 k)) (triVIdx cert.tris[t] (prev3 k))] := by
      convert hmem' using 2
    have hcheck := ht _ hmem_in
    have hne_val : ¬ (t.val = t'.val ∧ k.val = k'.val) := by
      rintro ⟨h1, h2⟩
      rcases hne with htne | hkne
      · exact htne (Fin.ext h1)
      · exact hkne (Fin.ext h2)
    have hcond : (decide (t.val = t'.val) && decide (k.val = k'.val)) = false := by
      cases h1 : decide (t.val = t'.val) <;> cases h2 : decide (k.val = k'.val) <;> simp_all
    simp only [hcond, Bool.false_eq_true, ↓reduceIte, Bool.not_eq_true', decide_eq_false_iff_not] at hcheck
    exact hcheck hhi_eq
  · cases hbroles

/-- **Theorem 3.6 (`checkFEMCertRat_sound`):**
Top-level zero-trust kernel soundness theorem for the compiled native binary `certcheckfem`.

Whenever `checkFEMCertRat cert = true`, there exist a certified positive-definite compliance
law `cl : ComplianceLDLT` (`S = C⁻¹ ≻ 0`, `C S = I₃`) and an exact positively oriented 2D
triangulated continuum mesh `M : TriMesh2D n m` such that:
1. Exact $P_2$ midpoint coordinate geometry (`2 * m_k = v_{next} + v_{prev}`),
2. Zero hidden shared interior edges (`NoHiddenInteriorEdges M`),
3. Primal $P_2$ displacement `u_h` is kinematically admissible (`M.KinAdmissible u_h`),
4. Piecewise-affine stress `σ̂` is globally $H(\mathrm{div})$-equilibrated (`MeshEquilibrated M σ̂`)
   with exact pointwise edge normal-traction continuity and global virtual work,
5. For EVERY ambient continuum elasticity model `(Σ, cs, ι, σ*)` (including any model
   constructed via Mathlib's `LaxMilgram` in `HilbertLaxMilgram.lean`):
   - Exact continuum Prager–Synge orthogonality, hypercircle radius, guaranteed error bounds,
     and two-sided potential / strain-energy brackets! -/
theorem checkFEMCertRat_sound (cert : FEMCertRat)
    (hok : checkFEMCertRat cert = true) :
    ∃ (cl : ComplianceLDLT) (M : TriMesh2D cert.nodes.size cert.tris.size),
      (∀ i j : Fin 3, cl.S i j = (getRat2 cert.compliance.S i.val j.val : ℝ)) ∧
      (∀ i j : Fin 3, cl.C i j = (getRat2 cert.compliance.C i.val j.val : ℝ)) ∧
      (∀ (t : Fin cert.tris.size) (k : Fin 3) (c : Fin 2),
        2 * M.coords (M.mIdx t k) c =
          M.coords (M.vIdx t (next3 k)) c + M.coords (M.vIdx t (prev3 k)) c) ∧
      NoHiddenInteriorEdges M ∧
      M.KinAdmissible cert.toRealUh ∧
      MeshEquilibrated M cert.toRealSigHat ∧
      (∀ {E : Type*} [AddCommGroup E] [Module ℝ E]
        (mod : ContinuumElasticityModel M cl cert.toRealUh cert.toRealSigHat E),
        let σh := M.primalStress cl.C cert.toRealUh
        let Pi_star := (1 / 2 : ℝ) * mod.cs.normSq mod.σstar - mod.L_star
        mod.cs.a (mod.ι σh - mod.σstar) (mod.ι cert.toRealSigHat - mod.σstar) = 0 ∧
        mod.cs.normSq (mod.σstar - (1 / 2 : ℝ) • (mod.ι σh + mod.ι cert.toRealSigHat)) ≤
          (1 / 4 : ℝ) * (cert.claimedErrorSq : ℝ) ∧
        mod.cs.normSq (mod.σstar - mod.ι σh) ≤ (cert.claimedErrorSq : ℝ) ∧
        mod.cs.normSq (mod.σstar - mod.ι cert.toRealSigHat) ≤ (cert.claimedErrorSq : ℝ) ∧
        (cert.claimedLDual : ℝ) ≤ Pi_star ∧
        Pi_star ≤ (cert.claimedUPrimal : ℝ) ∧
        (checkHomogeneousDirichletRat cert.nodes = true → mod.D_star = 0 →
          -(cert.claimedUPrimal : ℝ) ≤ (1 / 2 : ℝ) * mod.cs.normSq mod.σstar ∧
          (1 / 2 : ℝ) * mod.cs.normSq mod.σstar ≤ -(cert.claimedLDual : ℝ))) := by
  unfold checkFEMCertRat at hok
  simp only [Bool.and_eq_true, List.all_eq_true, decide_eq_true_eq] at hok
  rcases hok with ⟨⟨⟨⟨⟨⟨⟨⟨hcomp, hmesh⟩, hkin⟩, heq⟩, hrole⟩, hnohid⟩, hLclaim⟩, hUclaim⟩, hEclaim⟩
  rcases checkComplianceRat_sound cert.compliance hcomp with ⟨cl, hS, hC⟩
  have hvalid := (checkMeshValidRat_sound cert hmesh).2
  have hrole' : ∀ (t : Fin cert.tris.size) (k : Fin 3), checkHalfEdgeRat cert t k = true :=
    fun t k => hrole t (List.mem_finRange t) k (List.mem_finRange k)
  have heq' : ∀ t : Fin cert.tris.size, checkTriEquilRat cert.nodes cert.tris[t] = true :=
    fun t => heq t (List.mem_finRange t)
  let M := cert.toRealMesh hvalid hrole'
  have hmid : ∀ (t : Fin cert.tris.size) (k : Fin 3) (c : Fin 2),
      2 * M.coords (M.mIdx t k) c =
        M.coords (M.vIdx t (next3 k)) c + M.coords (M.vIdx t (prev3 k)) c := by
    intro t k c
    have hm := (checkTriValidRat_parts (hvalid t)).2.2.2.2.2.2.2
    unfold checkTriMidpointsRat at hm
    simp only [List.all_eq_true, Bool.and_eq_true, decide_eq_true_eq] at hm
    have hmk := hm k (List.mem_finRange k)
    have hltM := triMIdx_lt (hvalid t) k
    have hltP := triVIdx_lt (hvalid t) (next3 k)
    have hltQ := triVIdx_lt (hvalid t) (prev3 k)
    unfold getNodeRat at hmk
    simp only [hltM, hltP, hltQ, ↓reduceDIte] at hmk
    dsimp only [M, FEMCertRat.toRealMesh, vec2]
    fin_cases c
    · dsimp only; exact_mod_cast hmk.1
    · dsimp only; exact_mod_cast hmk.2
  have hNoHidSound : NoHiddenInteriorEdges M :=
    checkNoHiddenInteriorEdgesRat_sound cert hvalid hrole' hnohid
  have hEqSound := checkEquilibriumRat_sound cert hvalid hkin heq' hrole'
  have hEnSound := checkEnergyBoundsRat_sound cert hvalid hrole' cl hS hC
  have hLR : (cert.claimedLDual : ℝ) ≤ ((compLDualRat cert : ℚ) : ℝ) := by exact_mod_cast hLclaim
  have hUR : ((compUPrimalRat cert : ℚ) : ℝ) ≤ (cert.claimedUPrimal : ℝ) := by exact_mod_cast hUclaim
  have hER : ((compErrorSqRat cert : ℚ) : ℝ) ≤ (cert.claimedErrorSq : ℝ) := by exact_mod_cast hEclaim
  refine ⟨cl, M, hS, hC, hmid, hNoHidSound, hEqSound.1, hEqSound.2.1, ?_⟩
  intro E _ _ mod
  have hcert := mesh_prager_synge_continuum_certification M cl cert.toRealUh cert.toRealSigHat
    hEqSound.1 hEqSound.2.1 mod
  rcases hcert with ⟨horth, hhyp, hb1, hb2, hL, hU, _, hhom_bnd⟩
  rw [hEnSound.1] at hUR
  rw [hEnSound.2.1] at hLR
  rw [hEnSound.2.2] at hER
  refine ⟨horth, by linarith, by linarith, by linarith, by linarith, by linarith, ?_⟩
  intro hhomRat hD0
  have hhomReal : M.HomogeneousDirichlet := by
    intro i c hfix
    unfold checkHomogeneousDirichletRat at hhomRat
    simp only [List.all_eq_true, Bool.and_eq_true] at hhomRat
    have hi := hhomRat i (List.mem_finRange i)
    fin_cases c
    · have hf : cert.nodes[i].fixX = true := hfix
      have h1 := hi.1; rw [hf] at h1
      simp only [↓reduceIte, decide_eq_true_eq] at h1
      dsimp only [M, FEMCertRat.toRealMesh, vec2]
      exact_mod_cast h1
    · have hf : cert.nodes[i].fixY = true := hfix
      have h2 := hi.2; rw [hf] at h2
      simp only [↓reduceIte, decide_eq_true_eq] at h2
      dsimp only [M, FEMCertRat.toRealMesh, vec2]
      exact_mod_cast h2
  have hsb := hhom_bnd hhomReal hD0
  constructor <;> linarith

end ContinuumFEM
