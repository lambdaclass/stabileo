import ContinuumFEM.Tet3DP2
import ContinuumFEM.IntervalVerifier

/-!
# Hybrid Exact-ℚ Equilibrium + Outward-Rounded `FixIv` Energy 3D $P_2$ Verifier

Implements the zero-tolerance (`divTol = jmpTol = 0` by construction!) hybrid verifier for
unstructured 3D conforming quadratic ($P_2$) tetrahedral elasticity with strongly-symmetric
piecewise-affine $H(\mathrm{div})$ stresses (`continuum-fem-3d-p2.v1`):

1. **Exact-`ℚ` Equilibrium & Geometry (Zero Tolerance, Zero Korn Constants):**
   - Exact $6\times 6$ $LDL^\top$ compliance (`Compliance3DRat`, `d_k > 0`, `C S = I₆`),
   - Exact positive tetrahedral six-volumes (`0 < V₆`) and exact $P_2$ edge midpoints (`2 m_e = v_i + v_j`),
   - Exact elementwise divergence equilibrium (`∑_k σ̂_k ν_k = V₆ b`) over `ℚ`,
   - Exact interior triangular face involution with odd (orientation-reversing) permutation (`ν' = -ν`),
     shared 3 corners + 3 edge midpoints, and exact zero normal-traction jump (`t + t' = 0`) over `ℚ`,
   - Exact componentwise Neumann traction equality and 6-node Dirichlet face fixing,
   - $O(m)$ vertex-bucketed strict manifold face-incidence check (`ValidFaceIncidence3DP2`:
     multiplicity 1 for every boundary face, exact multiplicity 2 for every interior face).
2. **Bounded-Bit Outward-Rounded `FixIv` Energy Summation (`O(m)`):**
   - Local exact-`ℚ` primal stress `σ_h` and error stress `σ_h - σ̂` per tetrahedron (preserving
     exact `[0, 0]` enclosure on exact zero-gap analytic solutions!),
   - Outward-rounded conversion via `FixIv.ofRat S` and $O(m)$ bounded-bit interval summation
     eliminating global rational denominator blowup across large 3D meshes.
3. **Independent Problem-Instance Binding (`FEMInstance3DP2`):**
   - Separates problem specification (compliance, geometry, BCs, body forces, Neumann loads) from
     the solver's certificate (`u_h`, `σ̂`, energy bounds), proving
     `checkFEM3DP2WithInstance inst cert = true → cert.toInstance = inst ∧ ...`.
-/

namespace ContinuumFEM

open scoped BigOperators

/-! ### 1. Exact-ℚ 3D $P_2$ Certificate & Independent Problem Instance Types -/

abbrev Vec3DQ := ℚ × ℚ × ℚ
abbrev Voigt6Q := ℚ × ℚ × ℚ × ℚ × ℚ × ℚ

structure NodeHybrid3D where
  x : ℚ
  y : ℚ
  z : ℚ
  fixX : Bool
  fixY : Bool
  fixZ : Bool
  uBarX : ℚ
  uBarY : ℚ
  uBarZ : ℚ
  uhX : ℚ
  uhY : ℚ
  uhZ : ℚ
  deriving Repr, BEq

inductive FaceCompBCHybrid3D
  | dirichlet : FaceCompBCHybrid3D
  | neumann (w0 w1 w2 : ℚ) : FaceCompBCHybrid3D
  deriving Repr, DecidableEq

inductive HalfFaceRoleHybrid3D
  | interior (mateT mateF p0 p1 p2 : Nat) : HalfFaceRoleHybrid3D
  | boundary (bcX bcY bcZ : FaceCompBCHybrid3D) : HalfFaceRoleHybrid3D
  deriving Repr, DecidableEq

structure TetHybrid3D where
  v0 : Nat
  v1 : Nat
  v2 : Nat
  v3 : Nat
  m0 : Nat
  m1 : Nat
  m2 : Nat
  m3 : Nat
  m4 : Nat
  m5 : Nat
  bx : ℚ
  by_ : ℚ
  bz : ℚ
  role0 : HalfFaceRoleHybrid3D
  role1 : HalfFaceRoleHybrid3D
  role2 : HalfFaceRoleHybrid3D
  role3 : HalfFaceRoleHybrid3D
  sig0 : Voigt6Q
  sig1 : Voigt6Q
  sig2 : Voigt6Q
  sig3 : Voigt6Q
  deriving Repr, BEq

/-- Complete zero-tolerance hybrid exact-`ℚ` / `FixIv` 3D $P_2$ FEM certificate
(`continuum-fem-3d-p2.v1`). Note that no equilibrium or jump tolerance field exists! -/
structure FEMHybridCert3D where
  energyShift : Nat
  compliance : Compliance3DRat
  nodes : Array NodeHybrid3D
  tets : Array TetHybrid3D
  claimedLDual : ℚ
  claimedUPrimal : ℚ
  claimedErrorSq : ℚ
  deriving Repr

/-- Independent problem-instance specification (geometry, compliance, BCs, loads — no `u_h` or `σ̂`),
used to bind a certificate against an externally supplied problem definition. -/
structure NodeSpec3D where
  x : ℚ
  y : ℚ
  z : ℚ
  fixX : Bool
  fixY : Bool
  fixZ : Bool
  uBarX : ℚ
  uBarY : ℚ
  uBarZ : ℚ
  deriving Repr, DecidableEq

structure TetSpec3DP2 where
  v0 : Nat
  v1 : Nat
  v2 : Nat
  v3 : Nat
  m0 : Nat
  m1 : Nat
  m2 : Nat
  m3 : Nat
  m4 : Nat
  m5 : Nat
  bx : ℚ
  by_ : ℚ
  bz : ℚ
  role0 : HalfFaceRoleHybrid3D
  role1 : HalfFaceRoleHybrid3D
  role2 : HalfFaceRoleHybrid3D
  role3 : HalfFaceRoleHybrid3D
  deriving Repr, DecidableEq

instance : DecidableEq Compliance3DRat := fun a b =>
  match a, b with
  | ⟨S1, C1, L1, d1⟩, ⟨S2, C2, L2, d2⟩ =>
    if h : S1 = S2 ∧ C1 = C2 ∧ L1 = L2 ∧ d1 = d2 then
      isTrue (by rcases h with ⟨rfl, rfl, rfl, rfl⟩; rfl)
    else
      isFalse (by intro heq; cases heq; exact h ⟨rfl, rfl, rfl, rfl⟩)

structure FEMInstance3DP2 where
  compliance : Compliance3DRat
  nodes : Array NodeSpec3D
  tets : Array TetSpec3DP2
  deriving Repr, DecidableEq

def FEMHybridCert3D.toInstance (cert : FEMHybridCert3D) : FEMInstance3DP2 where
  compliance := cert.compliance
  nodes := cert.nodes.map (fun nd =>
    { x := nd.x, y := nd.y, z := nd.z,
      fixX := nd.fixX, fixY := nd.fixY, fixZ := nd.fixZ,
      uBarX := nd.uBarX, uBarY := nd.uBarY, uBarZ := nd.uBarZ })
  tets := cert.tets.map (fun t =>
    { v0 := t.v0, v1 := t.v1, v2 := t.v2, v3 := t.v3,
      m0 := t.m0, m1 := t.m1, m2 := t.m2, m3 := t.m3, m4 := t.m4, m5 := t.m5,
      bx := t.bx, by_ := t.by_, bz := t.bz,
      role0 := t.role0, role1 := t.role1, role2 := t.role2, role3 := t.role3 })

/-! ### 2. Exact-ℚ Local Tetrahedral Geometry, Equilibrium & Face Incidence Checkers -/

def tetVIdxH3 (t : TetHybrid3D) : Fin 4 → Nat
  | ⟨0, _⟩ => t.v0 | ⟨1, _⟩ => t.v1 | ⟨2, _⟩ => t.v2 | ⟨3, _⟩ => t.v3

def tetMIdxH3 (t : TetHybrid3D) : Fin 6 → Nat
  | ⟨0, _⟩ => t.m0 | ⟨1, _⟩ => t.m1 | ⟨2, _⟩ => t.m2
  | ⟨3, _⟩ => t.m3 | ⟨4, _⟩ => t.m4 | ⟨5, _⟩ => t.m5

def tetRoleH3 (t : TetHybrid3D) : Fin 4 → HalfFaceRoleHybrid3D
  | ⟨0, _⟩ => t.role0 | ⟨1, _⟩ => t.role1 | ⟨2, _⟩ => t.role2 | ⟨3, _⟩ => t.role3

def tetSigH3 (t : TetHybrid3D) : Fin 4 → Voigt6Q
  | ⟨0, _⟩ => t.sig0 | ⟨1, _⟩ => t.sig1 | ⟨2, _⟩ => t.sig2 | ⟨3, _⟩ => t.sig3

def voigt6QGet (v : Voigt6Q) : Fin 6 → ℚ
  | ⟨0, _⟩ => v.1 | ⟨1, _⟩ => v.2.1 | ⟨2, _⟩ => v.2.2.1
  | ⟨3, _⟩ => v.2.2.2.1 | ⟨4, _⟩ => v.2.2.2.2.1 | ⟨5, _⟩ => v.2.2.2.2.2

def vec3DQGet (v : Vec3DQ) : Fin 3 → ℚ
  | ⟨0, _⟩ => v.1 | ⟨1, _⟩ => v.2.1 | ⟨2, _⟩ => v.2.2

def getNodeH3 (nodes : Array NodeHybrid3D) (idx : Nat) : NodeHybrid3D :=
  if h : idx < nodes.size then nodes[idx]
  else { x := 0, y := 0, z := 0, fixX := false, fixY := false, fixZ := false,
         uBarX := 0, uBarY := 0, uBarZ := 0, uhX := 0, uhY := 0, uhZ := 0 }

def sub3Q (a b : Vec3DQ) : Vec3DQ := (a.1 - b.1, a.2.1 - b.2.1, a.2.2 - b.2.2)

def dot3Q (a b : Vec3DQ) : ℚ := a.1 * b.1 + a.2.1 * b.2.1 + a.2.2 * b.2.2

def cross3Q (a b : Vec3DQ) : Vec3DQ :=
  (a.2.1 * b.2.2 - a.2.2 * b.2.1,
   a.2.2 * b.1 - a.1 * b.2.2,
   a.1 * b.2.1 - a.2.1 * b.1)

def nodeCoordQ3 (nodes : Array NodeHybrid3D) (idx : Nat) : Vec3DQ :=
  let nd := getNodeH3 nodes idx
  (nd.x, nd.y, nd.z)

def tetSixVolQ (nodes : Array NodeHybrid3D) (t : TetHybrid3D) : ℚ :=
  let p0 := nodeCoordQ3 nodes t.v0
  let p1 := nodeCoordQ3 nodes t.v1
  let p2 := nodeCoordQ3 nodes t.v2
  let p3 := nodeCoordQ3 nodes t.v3
  dot3Q (sub3Q p1 p0) (cross3Q (sub3Q p2 p0) (sub3Q p3 p0))

def tetFaceNormalQ (nodes : Array NodeHybrid3D) (t : TetHybrid3D) (f : Fin 4) : Vec3DQ :=
  let a := nodeCoordQ3 nodes (tetVIdxH3 t (tetFaceVerts f 0))
  let b := nodeCoordQ3 nodes (tetVIdxH3 t (tetFaceVerts f 1))
  let c := nodeCoordQ3 nodes (tetVIdxH3 t (tetFaceVerts f 2))
  cross3Q (sub3Q b a) (sub3Q c a)

def stressTractionQ3 (σ : Voigt6Q) (ν : Vec3DQ) : Vec3DQ :=
  (σ.1 * ν.1 + σ.2.2.2.2.2 * ν.2.1 + σ.2.2.2.2.1 * ν.2.2,
   σ.2.2.2.2.2 * ν.1 + σ.2.1 * ν.2.1 + σ.2.2.2.1 * ν.2.2,
   σ.2.2.2.2.1 * ν.1 + σ.2.2.2.1 * ν.2.1 + σ.2.2.1 * ν.2.2)

/-- Exact tetrahedron validity: index bounds, positive six-volume, and exact $P_2$ edge midpoints. -/
def checkTetValidHybrid3D (nodes : Array NodeHybrid3D) (t : TetHybrid3D) : Bool :=
  decide (t.v0 < nodes.size) && decide (t.v1 < nodes.size) &&
  decide (t.v2 < nodes.size) && decide (t.v3 < nodes.size) &&
  decide (t.m0 < nodes.size) && decide (t.m1 < nodes.size) &&
  decide (t.m2 < nodes.size) && decide (t.m3 < nodes.size) &&
  decide (t.m4 < nodes.size) && decide (t.m5 < nodes.size) &&
  decide (0 < tetSixVolQ nodes t) &&
  (List.finRange 6).all (fun e =>
    let pm := getNodeH3 nodes (tetMIdxH3 t e)
    let pa := getNodeH3 nodes (tetVIdxH3 t (tetEdgeEndpoints e).1)
    let pb := getNodeH3 nodes (tetVIdxH3 t (tetEdgeEndpoints e).2)
    decide (2 * pm.x = pa.x + pb.x) &&
    decide (2 * pm.y = pa.y + pb.y) &&
    decide (2 * pm.z = pa.z + pb.z))

def checkKinAdmissibleHybrid3D (nodes : Array NodeHybrid3D) : Bool :=
  (List.finRange nodes.size).all (fun i =>
    let nd := nodes[i]
    (if nd.fixX then decide (nd.uhX = nd.uBarX) else true) &&
    (if nd.fixY then decide (nd.uhY = nd.uBarY) else true) &&
    (if nd.fixZ then decide (nd.uhZ = nd.uBarZ) else true))

def checkHomogeneousDirichletHybrid3D (nodes : Array NodeHybrid3D) : Bool :=
  (List.finRange nodes.size).all (fun i =>
    let nd := nodes[i]
    (if nd.fixX then decide (nd.uBarX = 0) else true) &&
    (if nd.fixY then decide (nd.uBarY = 0) else true) &&
    (if nd.fixZ then decide (nd.uBarZ = 0) else true))

/-- Exact-`ℚ` zero-residual elementwise divergence equilibrium check: `∑_k σ̂_k ν_k = V₆ b`. -/
def checkTetEquilHybrid3D (nodes : Array NodeHybrid3D) (t : TetHybrid3D) : Bool :=
  let V6 := tetSixVolQ nodes t
  let tr0 := stressTractionQ3 t.sig0 (tetFaceNormalQ nodes t 0)
  let tr1 := stressTractionQ3 t.sig1 (tetFaceNormalQ nodes t 1)
  let tr2 := stressTractionQ3 t.sig2 (tetFaceNormalQ nodes t 2)
  let tr3 := stressTractionQ3 t.sig3 (tetFaceNormalQ nodes t 3)
  decide (tr0.1 + tr1.1 + tr2.1 + tr3.1 = V6 * t.bx) &&
  decide (tr0.2.1 + tr1.2.1 + tr2.2.1 + tr3.2.1 = V6 * t.by_) &&
  decide (tr0.2.2 + tr1.2.2 + tr2.2.2 + tr3.2.2 = V6 * t.bz)

/-- Exact-`ℚ` zero-residual half-face check: odd interior face permutation, matched corners +
edge midpoints, exact `t + t' = 0`, exact Neumann BC, and 6-node Dirichlet face fixing. -/
def checkHalfFaceHybrid3D (cert : FEMHybridCert3D) (t : Fin cert.tets.size) (f : Fin 4) : Bool :=
  let tet := cert.tets[t]
  let ν := tetFaceNormalQ cert.nodes tet f
  let tr0 := stressTractionQ3 (tetSigH3 tet (tetFaceVerts f 0)) ν
  let tr1 := stressTractionQ3 (tetSigH3 tet (tetFaceVerts f 1)) ν
  let tr2 := stressTractionQ3 (tetSigH3 tet (tetFaceVerts f 2)) ν
  match tetRoleH3 tet f with
  | .interior mt mf p0 p1 p2 =>
    if hmt : mt < cert.tets.size then
      if hmf : mf < 4 then
        if hp0 : p0 < 3 then
          if hp1 : p1 < 3 then
            if hp2 : p2 < 3 then
              let t' : Fin cert.tets.size := ⟨mt, hmt⟩
              let f' : Fin 4 := ⟨mf, hmf⟩
              let q0 : Fin 3 := ⟨p0, hp0⟩
              let q1 : Fin 3 := ⟨p1, hp1⟩
              let q2 : Fin 3 := ⟨p2, hp2⟩
              let tet' := cert.tets[t']
              match tetRoleH3 tet' f' with
              | .interior mt2 mf2 _ _ _ =>
                let ν' := tetFaceNormalQ cert.nodes tet' f'
                let tr0' := stressTractionQ3 (tetSigH3 tet' (tetFaceVerts f' q0)) ν'
                let tr1' := stressTractionQ3 (tetSigH3 tet' (tetFaceVerts f' q1)) ν'
                let tr2' := stressTractionQ3 (tetSigH3 tet' (tetFaceVerts f' q2)) ν'
                decide (mt2 = t.val) && decide (mf2 = f.val) &&
                isOddPerm3Nat p0 p1 p2 &&
                decide (tetVIdxH3 tet (tetFaceVerts f 0) = tetVIdxH3 tet' (tetFaceVerts f' q0)) &&
                decide (tetVIdxH3 tet (tetFaceVerts f 1) = tetVIdxH3 tet' (tetFaceVerts f' q1)) &&
                decide (tetVIdxH3 tet (tetFaceVerts f 2) = tetVIdxH3 tet' (tetFaceVerts f' q2)) &&
                decide (tetMIdxH3 tet (tetFaceEdge f 0) = tetMIdxH3 tet' (tetFaceEdge f' q0)) &&
                decide (tetMIdxH3 tet (tetFaceEdge f 1) = tetMIdxH3 tet' (tetFaceEdge f' q1)) &&
                decide (tetMIdxH3 tet (tetFaceEdge f 2) = tetMIdxH3 tet' (tetFaceEdge f' q2)) &&
                decide (tr0.1 + tr0'.1 = 0) && decide (tr0.2.1 + tr0'.2.1 = 0) && decide (tr0.2.2 + tr0'.2.2 = 0) &&
                decide (tr1.1 + tr1'.1 = 0) && decide (tr1.2.1 + tr1'.2.1 = 0) && decide (tr1.2.2 + tr1'.2.2 = 0) &&
                decide (tr2.1 + tr2'.1 = 0) && decide (tr2.2.1 + tr2'.2.1 = 0) && decide (tr2.2.2 + tr2'.2.2 = 0)
              | .boundary _ _ _ => false
            else false
          else false
        else false
      else false
    else false
  | .boundary bcX bcY bcZ =>
    let n0 := getNodeH3 cert.nodes (tetVIdxH3 tet (tetFaceVerts f 0))
    let n1 := getNodeH3 cert.nodes (tetVIdxH3 tet (tetFaceVerts f 1))
    let n2 := getNodeH3 cert.nodes (tetVIdxH3 tet (tetFaceVerts f 2))
    let e0 := getNodeH3 cert.nodes (tetMIdxH3 tet (tetFaceEdge f 0))
    let e1 := getNodeH3 cert.nodes (tetMIdxH3 tet (tetFaceEdge f 1))
    let e2 := getNodeH3 cert.nodes (tetMIdxH3 tet (tetFaceEdge f 2))
    let okX := match bcX with
      | .dirichlet => n0.fixX && n1.fixX && n2.fixX && e0.fixX && e1.fixX && e2.fixX
      | .neumann w0 w1 w2 => decide (tr0.1 = w0) && decide (tr1.1 = w1) && decide (tr2.1 = w2)
    let okY := match bcY with
      | .dirichlet => n0.fixY && n1.fixY && n2.fixY && e0.fixY && e1.fixY && e2.fixY
      | .neumann w0 w1 w2 => decide (tr0.2.1 = w0) && decide (tr1.2.1 = w1) && decide (tr2.2.1 = w2)
    let okZ := match bcZ with
      | .dirichlet => n0.fixZ && n1.fixZ && n2.fixZ && e0.fixZ && e1.fixZ && e2.fixZ
      | .neumann w0 w1 w2 => decide (tr0.2.2 = w0) && decide (tr1.2.2 = w1) && decide (tr2.2.2 = w2)
    okX && okY && okZ

/-- Strict combinatorial manifold face-incidence predicate for a 3D $P_2$ mesh:
1. Every `.boundary` half-face has exact multiplicity 1 (`NoHiddenInteriorFaces3D`),
2. Every `.interior` half-face `(t, f)` with mate `(mt, mf)` has exact multiplicity 2 (no third
   tetrahedron shares its unordered vertex triple `{a, b, c}`). -/
def ValidFaceIncidence3DP2 {n m : Nat} (M : TetMesh3DP2 n m) : Prop :=
  NoHiddenInteriorFaces3D M.toP1 ∧
  ∀ (t t' mt : Fin m) (f f' mf : Fin 4) (p0 p1 p2 : Fin 3),
    M.role t f = .interior mt mf p0 p1 p2 →
    sort3Nat (M.vIdx t (tetFaceVerts f 0)).val (M.vIdx t (tetFaceVerts f 1)).val (M.vIdx t (tetFaceVerts f 2)).val =
    sort3Nat (M.vIdx t' (tetFaceVerts f' 0)).val (M.vIdx t' (tetFaceVerts f' 1)).val (M.vIdx t' (tetFaceVerts f' 2)).val →
    (t' = t ∧ f' = f) ∨ (t' = mt ∧ f' = mf)

private def faceStepBucketH3 (cert : FEMHybridCert3D) (t : Fin cert.tets.size)
    (acc' : Array (List (Nat × Nat × Nat × Nat))) (f : Fin 4) :
    Array (List (Nat × Nat × Nat × Nat)) :=
  let a := tetVIdxH3 cert.tets[t] (tetFaceVerts f 0)
  let b := tetVIdxH3 cert.tets[t] (tetFaceVerts f 1)
  let c := tetVIdxH3 cert.tets[t] (tetFaceVerts f 2)
  let (vMin, vMid, vMax) := sort3Nat a b c
  if h : vMin < acc'.size then
    let cur := acc'[vMin]
    acc'.set vMin ((vMid, vMax, t.val, f.val) :: cur) h
  else acc'

def buildHalfFaceBucketsHybrid3D (cert : FEMHybridCert3D) :
    Array (List (Nat × Nat × Nat × Nat)) :=
  (List.finRange cert.tets.size).foldl
    (fun acc t => (List.finRange 4).foldl (faceStepBucketH3 cert t) acc)
    (Array.replicate cert.nodes.size [])

/-- $O(m)$ vertex-bucketed strict manifold face-incidence checker (multiplicity 1 for boundary
faces, exact multiplicity 2 for interior faces). -/
def checkValidFaceIncidenceHybrid3D (cert : FEMHybridCert3D) : Bool :=
  let buckets := buildHalfFaceBucketsHybrid3D cert
  (List.finRange cert.tets.size).all (fun t =>
    (List.finRange 4).all (fun f =>
      let a := tetVIdxH3 cert.tets[t] (tetFaceVerts f 0)
      let b := tetVIdxH3 cert.tets[t] (tetFaceVerts f 1)
      let c := tetVIdxH3 cert.tets[t] (tetFaceVerts f 2)
      let (vMin, vMid, vMax) := sort3Nat a b c
      if h : vMin < buckets.size then
        match tetRoleH3 cert.tets[t] f with
        | .boundary _ _ _ =>
          (buckets[vMin]).all (fun entry =>
            let (m', x', t', f') := entry
            if decide (t.val = t') && decide (f.val = f') then true
            else !(decide (vMid = m') && decide (vMax = x')))
        | .interior mt mf _ _ _ =>
          (buckets[vMin]).all (fun entry =>
            let (m', x', t', f') := entry
            if (decide (t' = t.val) && decide (f' = f.val)) ||
               (decide (t' = mt) && decide (f' = mf)) then true
            else !(decide (vMid = m') && decide (vMax = x')))
      else false))

/-! ### 3. Local Exact-ℚ Primal/Diff Stress + Strict Outward-Rounded `FixIv` $O(m)$ Energy Summation -/

/-- Strict 6-component interval Voigt stress/strain vector (evaluated once per corner; zero closure overhead). -/
structure Voigt6Iv where
  c0 : FixIv
  c1 : FixIv
  c2 : FixIv
  c3 : FixIv
  c4 : FixIv
  c5 : FixIv

def Voigt6Iv.get (v : Voigt6Iv) : Fin 6 → FixIv
  | ⟨0, _⟩ => v.c0 | ⟨1, _⟩ => v.c1 | ⟨2, _⟩ => v.c2
  | ⟨3, _⟩ => v.c3 | ⟨4, _⟩ => v.c4 | ⟨5, _⟩ => v.c5

def Voigt6Iv.add (a b : Voigt6Iv) : Voigt6Iv :=
  ⟨a.c0.add b.c0, a.c1.add b.c1, a.c2.add b.c2, a.c3.add b.c3, a.c4.add b.c4, a.c5.add b.c5⟩

def Voigt6Iv.ofVoigt6Q (S : Nat) (v : Voigt6Q) : Voigt6Iv :=
  ⟨FixIv.ofRat S v.1, FixIv.ofRat S v.2.1, FixIv.ofRat S v.2.2.1,
   FixIv.ofRat S v.2.2.2.1, FixIv.ofRat S v.2.2.2.2.1, FixIv.ofRat S v.2.2.2.2.2⟩

def voigt6QSub (a b : Voigt6Q) : Voigt6Q :=
  (a.1 - b.1, a.2.1 - b.2.1, a.2.2.1 - b.2.2.1,
   a.2.2.2.1 - b.2.2.2.1, a.2.2.2.2.1 - b.2.2.2.2.1, a.2.2.2.2.2 - b.2.2.2.2.2)

/-- Strict pre-converted $6\times 6$ compliance matrix in `FixIv` (constructed once per certificate). -/
structure Mat6Iv where
  r0 : Voigt6Iv
  r1 : Voigt6Iv
  r2 : Voigt6Iv
  r3 : Voigt6Iv
  r4 : Voigt6Iv
  r5 : Voigt6Iv

def Mat6Iv.get (M : Mat6Iv) : Fin 6 → Fin 6 → FixIv
  | ⟨0, _⟩ => M.r0.get | ⟨1, _⟩ => M.r1.get | ⟨2, _⟩ => M.r2.get
  | ⟨3, _⟩ => M.r3.get | ⟨4, _⟩ => M.r4.get | ⟨5, _⟩ => M.r5.get

def Mat6Iv.ofRatMat (S : Nat) (A : Array (Array ℚ)) : Mat6Iv :=
  let row (i : Nat) : Voigt6Iv :=
    ⟨FixIv.ofRat S (getRat2 A i 0), FixIv.ofRat S (getRat2 A i 1),
     FixIv.ofRat S (getRat2 A i 2), FixIv.ofRat S (getRat2 A i 3),
     FixIv.ofRat S (getRat2 A i 4), FixIv.ofRat S (getRat2 A i 5)⟩
  ⟨row 0, row 1, row 2, row 3, row 4, row 5⟩

/-- Strict pre-unpacked $6\times 6$ stiffness matrix in `ℚ` (constructed once per certificate). -/
structure Mat6Q where
  r0 : Voigt6Q
  r1 : Voigt6Q
  r2 : Voigt6Q
  r3 : Voigt6Q
  r4 : Voigt6Q
  r5 : Voigt6Q

def Mat6Q.ofRatMat (A : Array (Array ℚ)) : Mat6Q :=
  let row (i : Nat) : Voigt6Q :=
    (getRat2 A i 0, getRat2 A i 1, getRat2 A i 2,
     getRat2 A i 3, getRat2 A i 4, getRat2 A i 5)
  ⟨row 0, row 1, row 2, row 3, row 4, row 5⟩

def dot6Q (a b : Voigt6Q) : ℚ :=
  a.1 * b.1 + a.2.1 * b.2.1 + a.2.2.1 * b.2.2.1 +
  a.2.2.2.1 * b.2.2.2.1 + a.2.2.2.2.1 * b.2.2.2.2.1 + a.2.2.2.2.2 * b.2.2.2.2.2

def matVec6Q (C : Mat6Q) (e : Voigt6Q) : Voigt6Q :=
  (dot6Q C.r0 e, dot6Q C.r1 e, dot6Q C.r2 e, dot6Q C.r3 e, dot6Q C.r4 e, dot6Q C.r5 e)

def dot6IvFast (S : Nat) (a b : Voigt6Iv) : FixIv :=
  (((((a.c0.mul S b.c0).add (a.c1.mul S b.c1)).add (a.c2.mul S b.c2)).add
    (a.c3.mul S b.c3)).add (a.c4.mul S b.c4)).add (a.c5.mul S b.c5)

/-- Strict unrolled $6\times 6$ quadratic form `σ^T M σ = ∑_i σ_i (∑_j M_{ij} σ_j)` (42 `FixIv.mul`s). -/
def quad6IvFast (S : Nat) (M : Mat6Iv) (σ : Voigt6Iv) : FixIv :=
  (((((σ.c0.mul S (dot6IvFast S M.r0 σ)).add (σ.c1.mul S (dot6IvFast S M.r1 σ))).add
    (σ.c2.mul S (dot6IvFast S M.r2 σ))).add (σ.c3.mul S (dot6IvFast S M.r3 σ))).add
    (σ.c4.mul S (dot6IvFast S M.r4 σ))).add (σ.c5.mul S (dot6IvFast S M.r5 σ))

/-- Strict unrolled exact-`ℚ` $P_2$ corner gradient `∇ v_comp` at corner `k` using precomputed `gl_0..gl_3`. -/
def p2CornerGradFastQ (gl0 gl1 gl2 gl3 : Vec3DQ)
    (u0 u1 u2 u3 m0 m1 m2 m3 m4 m5 : ℚ) (k : Fin 4) : Vec3DQ :=
  match k with
  | ⟨0, _⟩ =>
    let c0 := 3 * u0; let c1 := 4 * m0 - u1; let c2 := 4 * m1 - u2; let c3 := 4 * m2 - u3
    (c0 * gl0.1 + c1 * gl1.1 + c2 * gl2.1 + c3 * gl3.1,
     c0 * gl0.2.1 + c1 * gl1.2.1 + c2 * gl2.2.1 + c3 * gl3.2.1,
     c0 * gl0.2.2 + c1 * gl1.2.2 + c2 * gl2.2.2 + c3 * gl3.2.2)
  | ⟨1, _⟩ =>
    let c0 := 4 * m0 - u0; let c1 := 3 * u1; let c2 := 4 * m3 - u2; let c3 := 4 * m4 - u3
    (c0 * gl0.1 + c1 * gl1.1 + c2 * gl2.1 + c3 * gl3.1,
     c0 * gl0.2.1 + c1 * gl1.2.1 + c2 * gl2.2.1 + c3 * gl3.2.1,
     c0 * gl0.2.2 + c1 * gl1.2.2 + c2 * gl2.2.2 + c3 * gl3.2.2)
  | ⟨2, _⟩ =>
    let c0 := 4 * m1 - u0; let c1 := 4 * m3 - u1; let c2 := 3 * u2; let c3 := 4 * m5 - u3
    (c0 * gl0.1 + c1 * gl1.1 + c2 * gl2.1 + c3 * gl3.1,
     c0 * gl0.2.1 + c1 * gl1.2.1 + c2 * gl2.2.1 + c3 * gl3.2.1,
     c0 * gl0.2.2 + c1 * gl1.2.2 + c2 * gl2.2.2 + c3 * gl3.2.2)
  | ⟨3, _⟩ =>
    let c0 := 4 * m2 - u0; let c1 := 4 * m4 - u1; let c2 := 4 * m5 - u2; let c3 := 3 * u3
    (c0 * gl0.1 + c1 * gl1.1 + c2 * gl2.1 + c3 * gl3.1,
     c0 * gl0.2.1 + c1 * gl1.2.1 + c2 * gl2.2.1 + c3 * gl3.2.1,
     c0 * gl0.2.2 + c1 * gl1.2.2 + c2 * gl2.2.2 + c3 * gl3.2.2)

/-- Strict unrolled exact-`ℚ` $P_2$ primal stress `σ_h = C ε(u_h)` at corner `k`. -/
def primalStressCornerFastQ (C_mat : Mat6Q) (gl0 gl1 gl2 gl3 : Vec3DQ)
    (u0 u1 u2 u3 m0 m1 m2 m3 m4 m5 : NodeHybrid3D) (k : Fin 4) : Voigt6Q :=
  let gx := p2CornerGradFastQ gl0 gl1 gl2 gl3 u0.uhX u1.uhX u2.uhX u3.uhX m0.uhX m1.uhX m2.uhX m3.uhX m4.uhX m5.uhX k
  let gy := p2CornerGradFastQ gl0 gl1 gl2 gl3 u0.uhY u1.uhY u2.uhY u3.uhY m0.uhY m1.uhY m2.uhY m3.uhY m4.uhY m5.uhY k
  let gz := p2CornerGradFastQ gl0 gl1 gl2 gl3 u0.uhZ u1.uhZ u2.uhZ u3.uhZ m0.uhZ m1.uhZ m2.uhZ m3.uhZ m4.uhZ m5.uhZ k
  matVec6Q C_mat (gx.1, gy.2.1, gz.2.2, gy.2.2 + gz.2.1, gx.2.2 + gz.1, gx.2.1 + gy.1)

def faceCompWork3DP2Q (t0 t1 t2 u0 u1 u2 m0 m1 m2 : ℚ) : ℚ :=
  (1 / 120 : ℚ) *
    (2 * (t0 * u0 + t1 * u1 + t2 * u2) -
     (t0 * (u1 + u2) + t1 * (u2 + u0) + t2 * (u0 + u1)) +
     8 * (t0 * (m1 + m2) + t1 * (m2 + m0) + t2 * (m0 + m1)) +
     4 * (t0 * m0 + t1 * m1 + t2 * m2))

/-- Strict unrolled tetrahedral compliance norm-squared `∫_T σ : S σ dx` in `FixIv` (5 `quad6IvFast` calls). -/
def tetCompNormSqIvFast (S : Nat) (S_mat : Mat6Iv) (vol120_iv : FixIv)
    (s0 s1 s2 s3 : Voigt6Iv) : FixIv :=
  let diag := (((quad6IvFast S S_mat s0).add (quad6IvFast S S_mat s1)).add
    (quad6IvFast S S_mat s2)).add (quad6IvFast S S_mat s3)
  let sSum := ((s0.add s1).add s2).add s3
  vol120_iv.mul S (diag.add (quad6IvFast S S_mat sSum))

def faceNeumannCompWork3DP2Q (bc : FaceCompBCHybrid3D) (u0 u1 u2 m0 m1 m2 : ℚ) : ℚ :=
  match bc with
  | .dirichlet => 0
  | .neumann w0 w1 w2 => faceCompWork3DP2Q w0 w1 w2 u0 u1 u2 m0 m1 m2

def faceDirichletCompWork3DP2Q (bc : FaceCompBCHybrid3D) (t0 t1 t2 u0 u1 u2 m0 m1 m2 : ℚ) : ℚ :=
  match bc with
  | .neumann _ _ _ => 0
  | .dirichlet => faceCompWork3DP2Q t0 t1 t2 u0 u1 u2 m0 m1 m2

def tetFaceWorkPairQ (nodes : Array NodeHybrid3D) (tet : TetHybrid3D) (f : Fin 4) : ℚ × ℚ :=
  match tetRoleH3 tet f with
  | .interior _ _ _ _ _ => (0, 0)
  | .boundary bcX bcY bcZ =>
    let n0 := getNodeH3 nodes (tetVIdxH3 tet (tetFaceVerts f 0))
    let n1 := getNodeH3 nodes (tetVIdxH3 tet (tetFaceVerts f 1))
    let n2 := getNodeH3 nodes (tetVIdxH3 tet (tetFaceVerts f 2))
    let e0 := getNodeH3 nodes (tetMIdxH3 tet (tetFaceEdge f 0))
    let e1 := getNodeH3 nodes (tetMIdxH3 tet (tetFaceEdge f 1))
    let e2 := getNodeH3 nodes (tetMIdxH3 tet (tetFaceEdge f 2))
    let ν := tetFaceNormalQ nodes tet f
    let tr0 := stressTractionQ3 (tetSigH3 tet (tetFaceVerts f 0)) ν
    let tr1 := stressTractionQ3 (tetSigH3 tet (tetFaceVerts f 1)) ν
    let tr2 := stressTractionQ3 (tetSigH3 tet (tetFaceVerts f 2)) ν
    let nw :=
      faceNeumannCompWork3DP2Q bcX n0.uhX n1.uhX n2.uhX e0.uhX e1.uhX e2.uhX +
      faceNeumannCompWork3DP2Q bcY n0.uhY n1.uhY n2.uhY e0.uhY e1.uhY e2.uhY +
      faceNeumannCompWork3DP2Q bcZ n0.uhZ n1.uhZ n2.uhZ e0.uhZ e1.uhZ e2.uhZ
    let dw :=
      faceDirichletCompWork3DP2Q bcX tr0.1 tr1.1 tr2.1 n0.uBarX n1.uBarX n2.uBarX e0.uBarX e1.uBarX e2.uBarX +
      faceDirichletCompWork3DP2Q bcY tr0.2.1 tr1.2.1 tr2.2.1 n0.uBarY n1.uBarY n2.uBarY e0.uBarY e1.uBarY e2.uBarY +
      faceDirichletCompWork3DP2Q bcZ tr0.2.2 tr1.2.2 tr2.2.2 n0.uBarZ n1.uBarZ n2.uBarZ e0.uBarZ e1.uBarZ e2.uBarZ
    (nw, dw)

def scaleVec3Q (s : ℚ) (v : Vec3DQ) : Vec3DQ := (s * v.1, s * v.2.1, s * v.2.2)

def tetEnergiesStepHybrid3D (cert : FEMHybridCert3D)
    (C_mat : Mat6Q) (S_mat : Mat6Iv) (t : Fin cert.tets.size) : FixIv × FixIv × FixIv :=
  let S := cert.energyShift
  let tet := cert.tets[t]
  let u0 := getNodeH3 cert.nodes tet.v0
  let u1 := getNodeH3 cert.nodes tet.v1
  let u2 := getNodeH3 cert.nodes tet.v2
  let u3 := getNodeH3 cert.nodes tet.v3
  let m0 := getNodeH3 cert.nodes tet.m0
  let m1 := getNodeH3 cert.nodes tet.m1
  let m2 := getNodeH3 cert.nodes tet.m2
  let m3 := getNodeH3 cert.nodes tet.m3
  let m4 := getNodeH3 cert.nodes tet.m4
  let m5 := getNodeH3 cert.nodes tet.m5
  let V6 := tetSixVolQ cert.nodes tet
  let invNegV6 : ℚ := -1 / V6
  let gl0 := scaleVec3Q invNegV6 (tetFaceNormalQ cert.nodes tet 0)
  let gl1 := scaleVec3Q invNegV6 (tetFaceNormalQ cert.nodes tet 1)
  let gl2 := scaleVec3Q invNegV6 (tetFaceNormalQ cert.nodes tet 2)
  let gl3 := scaleVec3Q invNegV6 (tetFaceNormalQ cert.nodes tet 3)
  let vol120_iv := FixIv.ofRat S (V6 / 120)
  let sh0 := primalStressCornerFastQ C_mat gl0 gl1 gl2 gl3 u0 u1 u2 u3 m0 m1 m2 m3 m4 m5 0
  let sh1 := primalStressCornerFastQ C_mat gl0 gl1 gl2 gl3 u0 u1 u2 u3 m0 m1 m2 m3 m4 m5 1
  let sh2 := primalStressCornerFastQ C_mat gl0 gl1 gl2 gl3 u0 u1 u2 u3 m0 m1 m2 m3 m4 m5 2
  let sh3 := primalStressCornerFastQ C_mat gl0 gl1 gl2 gl3 u0 u1 u2 u3 m0 m1 m2 m3 m4 m5 3
  let eH := tetCompNormSqIvFast S S_mat vol120_iv
    (Voigt6Iv.ofVoigt6Q S sh0) (Voigt6Iv.ofVoigt6Q S sh1)
    (Voigt6Iv.ofVoigt6Q S sh2) (Voigt6Iv.ofVoigt6Q S sh3)
  let eHat := tetCompNormSqIvFast S S_mat vol120_iv
    (Voigt6Iv.ofVoigt6Q S tet.sig0) (Voigt6Iv.ofVoigt6Q S tet.sig1)
    (Voigt6Iv.ofVoigt6Q S tet.sig2) (Voigt6Iv.ofVoigt6Q S tet.sig3)
  -- Subtract in exact ℚ first so exact zero-gap solutions yield exact `FixIv.exact 0` (`[0, 0]`)!
  let eDiff := tetCompNormSqIvFast S S_mat vol120_iv
    (Voigt6Iv.ofVoigt6Q S (voigt6QSub sh0 tet.sig0))
    (Voigt6Iv.ofVoigt6Q S (voigt6QSub sh1 tet.sig1))
    (Voigt6Iv.ofVoigt6Q S (voigt6QSub sh2 tet.sig2))
    (Voigt6Iv.ofVoigt6Q S (voigt6QSub sh3 tet.sig3))
  let bWorkQ : ℚ := (V6 / 120) *
    (tet.bx * (4 * (m0.uhX + m1.uhX + m2.uhX + m3.uhX + m4.uhX + m5.uhX) - (u0.uhX + u1.uhX + u2.uhX + u3.uhX)) +
     tet.by_ * (4 * (m0.uhY + m1.uhY + m2.uhY + m3.uhY + m4.uhY + m5.uhY) - (u0.uhY + u1.uhY + u2.uhY + u3.uhY)) +
     tet.bz * (4 * (m0.uhZ + m1.uhZ + m2.uhZ + m3.uhZ + m4.uhZ + m5.uhZ) - (u0.uhZ + u1.uhZ + u2.uhZ + u3.uhZ)))
  let (nWorkQ, dWorkQ) := (List.finRange 4).foldl (fun (nw, dw) f =>
    let (nf, df) := tetFaceWorkPairQ cert.nodes tet f
    (nw + nf, dw + df)) ((0 : ℚ), (0 : ℚ))
  let uElem := (eH.divNat 2).sub (FixIv.ofRat S (bWorkQ + nWorkQ))
  let lElem := (FixIv.ofRat S dWorkQ).sub (eHat.divNat 2)
  (uElem, lElem, eDiff)

/-- $O(m)$ outward-rounded interval energy accumulator `(U_primal_iv, L_dual_iv, errSq_iv)` for
`FEMHybridCert3D`. Pre-unpacks `C` and `S` once per certificate and evaluates every tet strictly. -/
def compEnergiesHybrid3D (cert : FEMHybridCert3D) : FixIv × FixIv × FixIv :=
  let C_mat := Mat6Q.ofRatMat cert.compliance.C
  let S_mat := Mat6Iv.ofRatMat cert.energyShift cert.compliance.S
  (List.finRange cert.tets.size).foldl (fun (uAcc, lAcc, eAcc) t =>
    let (uElem, lElem, eDiff) := tetEnergiesStepHybrid3D cert C_mat S_mat t
    (uAcc.add uElem, lAcc.add lElem, eAcc.add eDiff))
    (FixIv.exact 0, FixIv.exact 0, FixIv.exact 0)

/-- Exact-`ℚ` rational value of a `FixIv` integer endpoint `k / 2^S`. -/
def scaleRat (S : Nat) (k : Int) : ℚ := (k : ℚ) / ((2 ^ S : Nat) : ℚ)

/-- Single-pass verifier returning the certified energy enclosures `(uIv, lIv, eIv)` on acceptance. -/
def checkFEM3DP2HybridResult (cert : FEMHybridCert3D) : Option (FixIv × FixIv × FixIv) :=
  if checkCompliance3DRat cert.compliance &&
     (List.finRange cert.tets.size).all (fun t => checkTetValidHybrid3D cert.nodes cert.tets[t]) &&
     checkKinAdmissibleHybrid3D cert.nodes &&
     (List.finRange cert.tets.size).all (fun t => checkTetEquilHybrid3D cert.nodes cert.tets[t]) &&
     (List.finRange cert.tets.size).all (fun t =>
       (List.finRange 4).all (fun f => checkHalfFaceHybrid3D cert t f)) &&
     checkValidFaceIncidenceHybrid3D cert then
    let (uIv, lIv, eIv) := compEnergiesHybrid3D cert
    if decide (cert.claimedLDual ≤ scaleRat cert.energyShift lIv.lo) &&
       decide (scaleRat cert.energyShift uIv.hi ≤ cert.claimedUPrimal) &&
       decide (scaleRat cert.energyShift eIv.hi ≤ cert.claimedErrorSq) then
      some (uIv, lIv, eIv)
    else none
  else none

/-- Complete zero-tolerance hybrid exact-`ℚ` + `FixIv` 3D $P_2$ verifier. -/
def checkFEM3DP2Hybrid (cert : FEMHybridCert3D) : Bool :=
  (checkFEM3DP2HybridResult cert).isSome

/-- Instance-bound 3D $P_2$ verifier (`check instance cert = true → cert matches instance ∧ bound`). -/
def checkFEM3DP2WithInstance (inst : FEMInstance3DP2) (cert : FEMHybridCert3D) : Bool :=
  (cert.toInstance == inst) && checkFEM3DP2Hybrid cert

/-- Single-pass instance-bound verifier returning certified energy enclosures on acceptance. -/
def checkFEM3DP2WithInstanceResult (inst : FEMInstance3DP2) (cert : FEMHybridCert3D) :
    Option (FixIv × FixIv × FixIv) :=
  if cert.toInstance == inst then checkFEM3DP2HybridResult cert else none

/-! ### 4. End-to-End Real Soundness Proofs (`checkFEM3DP2Hybrid_sound`, `checkFEM3DP2WithInstance_sound`) -/

private lemma scaleRat_cast (S : Nat) (k : Int) :
    ((scaleRat S k : ℚ) : ℝ) = scaleReal S k := by
  unfold scaleRat scaleReal
  push_cast; rfl

private lemma dot6IvFast_sound (S : Nat) {a b : Voigt6Iv} {aR bR : Voigt6}
    (ha : ∀ j : Fin 6, (a.get j).Contains S (aR j))
    (hb : ∀ j : Fin 6, (b.get j).Contains S (bR j)) :
    (dot6IvFast S a b).Contains S (∑ j : Fin 6, aR j * bR j) := by
  unfold dot6IvFast
  have h0 := fixIv_mul_sound S (ha 0) (hb 0)
  have h1 := fixIv_mul_sound S (ha 1) (hb 1)
  have h2 := fixIv_mul_sound S (ha 2) (hb 2)
  have h3 := fixIv_mul_sound S (ha 3) (hb 3)
  have h4 := fixIv_mul_sound S (ha 4) (hb 4)
  have h5 := fixIv_mul_sound S (ha 5) (hb 5)
  have hsum := (fixIv_add_sub_sound S
    (fixIv_add_sub_sound S
      (fixIv_add_sub_sound S
        (fixIv_add_sub_sound S
          (fixIv_add_sub_sound S h0 h1).1 h2).1 h3).1 h4).1 h5).1
  simpa [Fin.sum_univ_six, Voigt6Iv.get, add_assoc] using hsum

private lemma quad6IvFast_sound (S : Nat) {M_mat : Mat6Iv} {M : Mat6} {σ_iv : Voigt6Iv} {σ : Voigt6}
    (hM : ∀ i j : Fin 6, (M_mat.get i j).Contains S (M i j))
    (hσ : ∀ i : Fin 6, (σ_iv.get i).Contains S (σ i)) :
    (quad6IvFast S M_mat σ_iv).Contains S (bilin6 M σ σ) := by
  have hbilin : bilin6 M σ σ = ∑ i : Fin 6, σ i * (∑ j : Fin 6, M i j * σ j) := by
    unfold bilin6
    apply Finset.sum_congr rfl; intro i _
    rw [Finset.mul_sum]
    apply Finset.sum_congr rfl; intro j _; ring
  rw [hbilin]
  unfold quad6IvFast
  have h0 := fixIv_mul_sound S (hσ 0) (dot6IvFast_sound S (fun j => hM 0 j) hσ)
  have h1 := fixIv_mul_sound S (hσ 1) (dot6IvFast_sound S (fun j => hM 1 j) hσ)
  have h2 := fixIv_mul_sound S (hσ 2) (dot6IvFast_sound S (fun j => hM 2 j) hσ)
  have h3 := fixIv_mul_sound S (hσ 3) (dot6IvFast_sound S (fun j => hM 3 j) hσ)
  have h4 := fixIv_mul_sound S (hσ 4) (dot6IvFast_sound S (fun j => hM 4 j) hσ)
  have h5 := fixIv_mul_sound S (hσ 5) (dot6IvFast_sound S (fun j => hM 5 j) hσ)
  have hsum := (fixIv_add_sub_sound S
    (fixIv_add_sub_sound S
      (fixIv_add_sub_sound S
        (fixIv_add_sub_sound S
          (fixIv_add_sub_sound S h0 h1).1 h2).1 h3).1 h4).1 h5).1
  simpa [Fin.sum_univ_six, Voigt6Iv.get, add_assoc] using hsum

private lemma voigt6Iv_add_sound (S : Nat) {a b : Voigt6Iv} {aR bR : Voigt6}
    (ha : ∀ i, (a.get i).Contains S (aR i)) (hb : ∀ i, (b.get i).Contains S (bR i)) :
    ∀ i, ((a.add b).get i).Contains S (aR i + bR i) := by
  intro i
  fin_cases i
  · exact (fixIv_add_sub_sound S (ha 0) (hb 0)).1
  · exact (fixIv_add_sub_sound S (ha 1) (hb 1)).1
  · exact (fixIv_add_sub_sound S (ha 2) (hb 2)).1
  · exact (fixIv_add_sub_sound S (ha 3) (hb 3)).1
  · exact (fixIv_add_sub_sound S (ha 4) (hb 4)).1
  · exact (fixIv_add_sub_sound S (ha 5) (hb 5)).1

private lemma voigt6Iv_ofVoigt6Q_sound (S : Nat) (v : Voigt6Q) :
    ∀ i : Fin 6, ((Voigt6Iv.ofVoigt6Q S v).get i).Contains S (voigt6QGet v i : ℝ) := by
  intro i
  fin_cases i
  · exact fixIv_ofRat_sound S v.1
  · exact fixIv_ofRat_sound S v.2.1
  · exact fixIv_ofRat_sound S v.2.2.1
  · exact fixIv_ofRat_sound S v.2.2.2.1
  · exact fixIv_ofRat_sound S v.2.2.2.2.1
  · exact fixIv_ofRat_sound S v.2.2.2.2.2

private lemma matVec6Q_cast (C_q : Array (Array ℚ)) (C : Mat6)
    (hC : ∀ i j : Fin 6, C i j = (getRat2 C_q i.val j.val : ℝ))
    (eQ : Voigt6Q) (eR : Voigt6) (he : ∀ j : Fin 6, eR j = (voigt6QGet eQ j : ℝ)) (i : Fin 6) :
    matVec6 C eR i = (voigt6QGet (matVec6Q (Mat6Q.ofRatMat C_q) eQ) i : ℝ) := by
  have h3 : ((3 : Fin 6) : Nat) = 3 := rfl
  have h4 : ((4 : Fin 6) : Nat) = 4 := rfl
  have h5 : ((5 : Fin 6) : Nat) = 5 := rfl
  unfold matVec6 matVec6Q dot6Q Mat6Q.ofRatMat
  simp only [Fin.sum_univ_six, hC, he]
  fin_cases i <;>
    simp only [voigt6QGet, Fin.isValue, Fin.val_zero, Fin.val_one, Fin.val_two, h3, h4, h5] <;>
    push_cast <;> ring

private lemma foldl_triple_iv_sound_h3 (S : Nat) (m : Nat)
    (step : Fin m → FixIv × FixIv × FixIv)
    (g1 g2 g3 : Fin m → ℝ)
    (h : ∀ i : Fin m,
      (step i).1.Contains S (g1 i) ∧
      (step i).2.1.Contains S (g2 i) ∧
      (step i).2.2.Contains S (g3 i)) :
    let res := (List.finRange m).foldl
      (fun (a1, a2, a3) i =>
        let (x1, x2, x3) := step i
        (a1.add x1, a2.add x2, a3.add x3))
      (FixIv.exact 0, FixIv.exact 0, FixIv.exact 0)
    res.1.Contains S (∑ i : Fin m, g1 i) ∧
    res.2.1.Contains S (∑ i : Fin m, g2 i) ∧
    res.2.2.Contains S (∑ i : Fin m, g3 i) := by
  have hfold : ∀ (l : List (Fin m)) (a1 a2 a3 : FixIv) (r1 r2 r3 : ℝ),
      a1.Contains S r1 → a2.Contains S r2 → a3.Contains S r3 →
      let res := l.foldl
        (fun (u, v, w) i => let (x1, x2, x3) := step i; (u.add x1, v.add x2, w.add x3))
        (a1, a2, a3)
      res.1.Contains S (r1 + (l.map g1).sum) ∧
      res.2.1.Contains S (r2 + (l.map g2).sum) ∧
      res.2.2.Contains S (r3 + (l.map g3).sum) := by
    intro l
    induction l with
    | nil => intro a1 a2 a3 r1 r2 r3 h1 h2 h3; simpa using ⟨h1, h2, h3⟩
    | cons i is ih =>
      intro a1 a2 a3 r1 r2 r3 h1 h2 h3
      simp only [List.foldl_cons, List.map_cons, List.sum_cons]
      have hi := h i
      have hres := ih (a1.add (step i).1) (a2.add (step i).2.1) (a3.add (step i).2.2)
        (r1 + g1 i) (r2 + g2 i) (r3 + g3 i)
        (fixIv_add_sub_sound S h1 hi.1).1
        (fixIv_add_sub_sound S h2 hi.2.1).1
        (fixIv_add_sub_sound S h3 hi.2.2).1
      simpa [add_assoc] using hres
  have h0 := fixIv_exact_zero_sound S
  have hmain := hfold (List.finRange m) (FixIv.exact 0) (FixIv.exact 0) (FixIv.exact 0) 0 0 0 h0 h0 h0
  simpa [← Fin.sum_univ_def] using hmain

private lemma foldl_bucket_size_and_mem_h3 {β α : Type}
    (f : Array (List α) → β → Array (List α))
    (hsize : ∀ a b, (f a b).size = a.size)
    (hmono : ∀ a b idx (h1 : idx < a.size) (h2 : idx < (f a b).size) x, x ∈ a[idx] → x ∈ (f a b)[idx]) :
    ∀ (l : List β) (a : Array (List α)),
      (l.foldl f a).size = a.size ∧
      (∀ idx (h1 : idx < a.size) (h2 : idx < (l.foldl f a).size) x,
        x ∈ a[idx] → x ∈ (l.foldl f a)[idx]) := by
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

private lemma foldl_bucket_mem_of_ins_h3 {β α : Type}
    (f : Array (List α) → β → Array (List α))
    (hs : ∀ a b, (f a b).size = a.size)
    (hm : ∀ a b idx (h1 : idx < a.size) (h2 : idx < (f a b).size) x, x ∈ a[idx] → x ∈ (f a b)[idx])
    (l : List β) (b0 : β) (hb0 : b0 ∈ l) (idx : Nat) (x : α) (a : Array (List α))
    (h1 : idx < a.size) (h2 : idx < (l.foldl f a).size)
    (hins : ∀ a' (_ha' : idx < a'.size) (_ha'' : idx < (f a' b0).size), x ∈ (f a' b0)[idx]) :
    x ∈ (l.foldl f a)[idx] := by
  induction l generalizing a with
  | nil => simp at hb0
  | cons b bs ih =>
    rcases List.mem_cons.mp hb0 with rfl | hmem
    · have h1' : idx < (f a b0).size := by rw [hs]; exact h1
      exact (foldl_bucket_size_and_mem_h3 f hs hm bs (f a b0)).2 idx h1' h2 x (hins a h1 h1')
    · have h1' : idx < (f a b).size := by rw [hs]; exact h1
      exact ih hmem (f a b) h1' h2

noncomputable def faceCompBCHybrid3DToReal : FaceCompBCHybrid3D → FaceCompBC3D
  | .dirichlet => .dirichlet
  | .neumann w0 w1 w2 => .neumann (w0 : ℝ) (w1 : ℝ) (w2 : ℝ)

private lemma tetVIdxH3_lt {nodes : Array NodeHybrid3D} {tet : TetHybrid3D}
    (hv : checkTetValidHybrid3D nodes tet = true) (k : Fin 4) :
    tetVIdxH3 tet k < nodes.size := by
  unfold checkTetValidHybrid3D at hv
  simp only [Bool.and_eq_true, decide_eq_true_eq] at hv
  fin_cases k <;> simp only [tetVIdxH3] <;> tauto

private lemma tetMIdxH3_lt {nodes : Array NodeHybrid3D} {tet : TetHybrid3D}
    (hv : checkTetValidHybrid3D nodes tet = true) (e : Fin 6) :
    tetMIdxH3 tet e < nodes.size := by
  unfold checkTetValidHybrid3D at hv
  simp only [Bool.and_eq_true, decide_eq_true_eq] at hv
  fin_cases e <;> simp only [tetMIdxH3] <;> tauto

private lemma checkHalfFaceHybrid3D_interior_bounds (cert : FEMHybridCert3D)
    (t : Fin cert.tets.size) (f : Fin 4) (mt mf p0 p1 p2 : Nat)
    (hr : tetRoleH3 cert.tets[t] f = .interior mt mf p0 p1 p2)
    (hok : checkHalfFaceHybrid3D cert t f = true) :
    mt < cert.tets.size ∧ mf < 4 ∧ p0 < 3 ∧ p1 < 3 ∧ p2 < 3 := by
  unfold checkHalfFaceHybrid3D at hok; dsimp only at hok; rw [hr] at hok
  by_cases a1 : mt < cert.tets.size
  · simp only [a1, ↓reduceDIte] at hok
    by_cases a2 : mf < 4
    · simp only [a2, ↓reduceDIte] at hok
      by_cases a3 : p0 < 3
      · simp only [a3, ↓reduceDIte] at hok
        by_cases a4 : p1 < 3
        · simp only [a4, ↓reduceDIte] at hok
          by_cases a5 : p2 < 3
          · exact ⟨a1, a2, a3, a4, a5⟩
          · simp [a5] at hok
        · simp [a4] at hok
      · simp [a3] at hok
    · simp [a2] at hok
  · simp [a1] at hok

set_option maxHeartbeats 800000 in
/-- Construct the exact real `TetMesh3DP2` corresponding to a validated `FEMHybridCert3D`. -/
noncomputable def FEMHybridCert3D.toRealMesh (cert : FEMHybridCert3D)
    (hvalid : ∀ t : Fin cert.tets.size, checkTetValidHybrid3D cert.nodes cert.tets[t] = true)
    (hrole : ∀ (t : Fin cert.tets.size) (f : Fin 4), checkHalfFaceHybrid3D cert t f = true) :
    TetMesh3DP2 cert.nodes.size cert.tets.size where
  coords := fun i => vec3d ((getNodeH3 cert.nodes i.val).x : ℝ)
                           ((getNodeH3 cert.nodes i.val).y : ℝ)
                           ((getNodeH3 cert.nodes i.val).z : ℝ)
  vIdx := fun t k => ⟨tetVIdxH3 cert.tets[t] k, tetVIdxH3_lt (hvalid t) k⟩
  mIdx := fun t e => ⟨tetMIdxH3 cert.tets[t] e, tetMIdxH3_lt (hvalid t) e⟩
  vol_pos := fun t => by
    have hv := hvalid t
    unfold checkTetValidHybrid3D at hv
    simp only [Bool.and_eq_true, decide_eq_true_eq] at hv
    have hV6 : (0 : ℚ) < tetSixVolQ cert.nodes cert.tets[t] := hv.1.2
    have hV6R : (0 : ℝ) < (tetSixVolQ cert.nodes cert.tets[t] : ℝ) := by exact_mod_cast hV6
    have heq : (TetGeom.mk (fun k =>
        vec3d ((getNodeH3 cert.nodes (tetVIdxH3 cert.tets[t] k)).x : ℝ)
              ((getNodeH3 cert.nodes (tetVIdxH3 cert.tets[t] k)).y : ℝ)
              ((getNodeH3 cert.nodes (tetVIdxH3 cert.tets[t] k)).z : ℝ))).sixVol =
        (tetSixVolQ cert.nodes cert.tets[t] : ℝ) := by
      unfold TetGeom.sixVol dot3D cross3D tetSixVolQ dot3Q cross3Q sub3Q nodeCoordQ3
        tetVIdxH3 vec3d
      dsimp only [Pi.sub_apply]
      push_cast; ring
    rw [heq]; exact hV6R
  mid_geom := fun t e c => by
    have hv := hvalid t
    unfold checkTetValidHybrid3D at hv
    simp only [Bool.and_eq_true, List.all_eq_true, decide_eq_true_eq] at hv
    have he := hv.2 e (List.mem_finRange e)
    fin_cases c
    · dsimp only [vec3d]; exact_mod_cast he.1.1
    · dsimp only [vec3d]; exact_mod_cast he.1.2
    · dsimp only [vec3d]; exact_mod_cast he.2
  body := fun t => vec3d (cert.tets[t].bx : ℝ) (cert.tets[t].by_ : ℝ) (cert.tets[t].bz : ℝ)
  fix := fun i c => match c with
    | ⟨0, _⟩ => (getNodeH3 cert.nodes i.val).fixX
    | ⟨1, _⟩ => (getNodeH3 cert.nodes i.val).fixY
    | ⟨2, _⟩ => (getNodeH3 cert.nodes i.val).fixZ
  uBar := fun i => vec3d ((getNodeH3 cert.nodes i.val).uBarX : ℝ)
                         ((getNodeH3 cert.nodes i.val).uBarY : ℝ)
                         ((getNodeH3 cert.nodes i.val).uBarZ : ℝ)
  role := fun t f =>
    match hr : tetRoleH3 cert.tets[t] f with
    | .boundary bcX bcY bcZ =>
      .boundary (faceCompBCHybrid3DToReal bcX)
                (faceCompBCHybrid3DToReal bcY)
                (faceCompBCHybrid3DToReal bcZ)
    | .interior mt mf p0 p1 p2 =>
      have hbounds := checkHalfFaceHybrid3D_interior_bounds cert t f mt mf p0 p1 p2 hr (hrole t f)
      .interior ⟨mt, hbounds.1⟩ ⟨mf, hbounds.2.1⟩
                ⟨p0, hbounds.2.2.1⟩ ⟨p1, hbounds.2.2.2.1⟩ ⟨p2, hbounds.2.2.2.2⟩
  interior_symm := fun t f t' f' p0 p1 p2 hrole_eq => by
    have hrf := hrole t f
    dsimp only at hrole_eq
    split at hrole_eq
    · cases hrole_eq
    · rename_i mt mf q0 q1 q2 hr
      have ht' : mt = t'.val := by cases hrole_eq; rfl
      have hf' : mf = f'.val := by cases hrole_eq; rfl
      have hq0 : q0 = p0.val := by cases hrole_eq; rfl
      have hq1 : q1 = p1.val := by cases hrole_eq; rfl
      have hq2 : q2 = p2.val := by cases hrole_eq; rfl
      subst ht'; subst hf'; subst hq0; subst hq1; subst hq2
      unfold checkHalfFaceHybrid3D at hrf; dsimp only at hrf; rw [hr] at hrf
      simp only [t'.isLt, f'.isLt, p0.isLt, p1.isLt, p2.isLt, ↓reduceDIte, Fin.eta] at hrf
      split at hrf
      · rename_i mt2 mf2 r0 r1 r2 hr'
        change tetRoleH3 cert.tets[t'] f' = HalfFaceRoleHybrid3D.interior mt2 mf2 r0 r1 r2 at hr'
        simp only [Bool.and_eq_true, decide_eq_true_eq] at hrf
        rcases hrf with ⟨⟨⟨⟨⟨⟨⟨⟨⟨⟨⟨⟨⟨⟨⟨⟨⟨hmt2_v, hmf2_v⟩, hodd_b⟩, hv0⟩, hv1⟩, hv2⟩, hm0⟩, hm1⟩, hm2⟩, _⟩, _⟩, _⟩, _⟩, _⟩, _⟩, _⟩, _⟩, _⟩
        have hodd : isOddPerm3 p0 p1 p2 := isOddPerm3_of_nat hodd_b
        have hr_bounds := checkHalfFaceHybrid3D_interior_bounds cert t' f' mt2 mf2 r0 r1 r2 hr' (hrole t' f')
        refine ⟨⟨r0, hr_bounds.2.2.1⟩, ⟨r1, hr_bounds.2.2.2.1⟩, ⟨r2, hr_bounds.2.2.2.2⟩,
          ?_, Fin.ext hv0, Fin.ext hv1, Fin.ext hv2, Fin.ext hm0, Fin.ext hm1, Fin.ext hm2, hodd⟩
        dsimp only
        split
        · rename_i hbad; rw [hr'] at hbad; cases hbad
        · rename_i a b c d e heq_r
          rw [hr'] at heq_r; cases heq_r
          have hmt2 : (⟨mt2, hr_bounds.1⟩ : Fin cert.tets.size) = t := Fin.ext hmt2_v
          have hmf2 : (⟨mf2, hr_bounds.2.1⟩ : Fin 4) = f := Fin.ext hmf2_v
          simp [hmt2, hmf2]
      · simp at hrf
  boundary_dirichlet_fixed := fun t f bcX bcY bcZ hrole_eq => by
    have hrf := hrole t f
    dsimp only at hrole_eq
    split at hrole_eq
    · rename_i bX bY bZ hr
      cases hrole_eq
      unfold checkHalfFaceHybrid3D at hrf; dsimp only at hrf; rw [hr] at hrf
      simp only [Bool.and_eq_true] at hrf
      refine ⟨?_, ?_, ?_⟩
      · intro hx; cases bX with
        | neumann _ _ _ => simp [faceCompBCHybrid3DToReal] at hx
        | dirichlet =>
          have hok := hrf.1.1; simp only [Bool.and_eq_true] at hok
          intro k; fin_cases k <;> dsimp only <;> tauto
      · intro hy; cases bY with
        | neumann _ _ _ => simp [faceCompBCHybrid3DToReal] at hy
        | dirichlet =>
          have hok := hrf.1.2; simp only [Bool.and_eq_true] at hok
          intro k; fin_cases k <;> dsimp only <;> tauto
      · intro hz; cases bZ with
        | neumann _ _ _ => simp [faceCompBCHybrid3DToReal] at hz
        | dirichlet =>
          have hok := hrf.2; simp only [Bool.and_eq_true] at hok
          intro k; fin_cases k <;> dsimp only <;> tauto
    · cases hrole_eq

noncomputable def FEMHybridCert3D.toRealUh (cert : FEMHybridCert3D) :
    Fin cert.nodes.size → Vec3D :=
  fun i => vec3d ((getNodeH3 cert.nodes i.val).uhX : ℝ)
                 ((getNodeH3 cert.nodes i.val).uhY : ℝ)
                 ((getNodeH3 cert.nodes i.val).uhZ : ℝ)

noncomputable def FEMHybridCert3D.toRealSigHat (cert : FEMHybridCert3D) :
    MeshStress3D cert.tets.size :=
  fun t i c => (voigt6QGet (tetSigH3 cert.tets[t] i) c : ℝ)

set_option maxHeartbeats 800000 in
/-- **Theorem 8.1 (`checkValidFaceIncidenceHybrid3D_sound`):**
Soundness of the $O(m)$ vertex-bucketed strict manifold face-incidence check: every `.boundary`
face has exact multiplicity 1 (`NoHiddenInteriorFaces3D`) and every `.interior` face has exact
multiplicity 2. -/
theorem checkValidFaceIncidenceHybrid3D_sound (cert : FEMHybridCert3D)
    (hvalid : ∀ t : Fin cert.tets.size, checkTetValidHybrid3D cert.nodes cert.tets[t] = true)
    (hrole : ∀ (t : Fin cert.tets.size) (f : Fin 4), checkHalfFaceHybrid3D cert t f = true)
    (hinc : checkValidFaceIncidenceHybrid3D cert = true) :
    ValidFaceIncidence3DP2 (cert.toRealMesh hvalid hrole) := by
  have hstepF_size : ∀ t a f, (faceStepBucketH3 cert t a f).size = a.size := by
    intro t a f; unfold faceStepBucketH3; dsimp only; split <;> simp [Array.size_set]
  have hstepF_mono : ∀ t a f idx (h1 : idx < a.size) (h2 : idx < (faceStepBucketH3 cert t a f).size) x,
      x ∈ a[idx] → x ∈ (faceStepBucketH3 cert t a f)[idx] := by
    intro t a f idx h1 h2 x hx
    unfold faceStepBucketH3 at h2 ⊢; dsimp only at h2 ⊢
    split
    · rename_i hlo; rw [Array.getElem_set]
      split
      · rename_i heq; subst heq; exact List.mem_cons_of_mem _ hx
      · exact hx
    · exact hx
  let stepT : Array (List (Nat × Nat × Nat × Nat)) → Fin cert.tets.size →
      Array (List (Nat × Nat × Nat × Nat)) := fun acc t => (List.finRange 4).foldl (faceStepBucketH3 cert t) acc
  have hstepT_size : ∀ a t, (stepT a t).size = a.size :=
    fun a t => (foldl_bucket_size_and_mem_h3 (faceStepBucketH3 cert t) (hstepF_size t) (hstepF_mono t) (List.finRange 4) a).1
  have hstepT_mono : ∀ a t idx (h1 : idx < a.size) (h2 : idx < (stepT a t).size) x,
      x ∈ a[idx] → x ∈ (stepT a t)[idx] :=
    fun a t => (foldl_bucket_size_and_mem_h3 (faceStepBucketH3 cert t) (hstepF_size t) (hstepF_mono t) (List.finRange 4) a).2
  have hinit_size : (Array.replicate cert.nodes.size ([] : List (Nat × Nat × Nat × Nat))).size = cert.nodes.size :=
    Array.size_replicate
  have hbuild_eq : buildHalfFaceBucketsHybrid3D cert =
      (List.finRange cert.tets.size).foldl stepT (Array.replicate cert.nodes.size []) := rfl
  have hfinal_size : (buildHalfFaceBucketsHybrid3D cert).size = cert.nodes.size := by
    rw [hbuild_eq, (foldl_bucket_size_and_mem_h3 stepT hstepT_size hstepT_mono (List.finRange cert.tets.size) _).1, hinit_size]
  have hbmem : ∀ (t : Fin cert.tets.size) (f : Fin 4),
      let s := sort3Nat (tetVIdxH3 cert.tets[t] (tetFaceVerts f 0))
                        (tetVIdxH3 cert.tets[t] (tetFaceVerts f 1))
                        (tetVIdxH3 cert.tets[t] (tetFaceVerts f 2))
      ∃ hlo : s.1 < (buildHalfFaceBucketsHybrid3D cert).size,
        (s.2.1, s.2.2, t.val, f.val) ∈ (buildHalfFaceBucketsHybrid3D cert)[s.1] := by
    intro t f
    have hlo_n : (sort3Nat (tetVIdxH3 cert.tets[t] (tetFaceVerts f 0))
                           (tetVIdxH3 cert.tets[t] (tetFaceVerts f 1))
                           (tetVIdxH3 cert.tets[t] (tetFaceVerts f 2))).1 < cert.nodes.size :=
      lt_of_le_of_lt (sort3Nat_fst_le _ _ _) (tetVIdxH3_lt (hvalid t) (tetFaceVerts f 0))
    have hlo_lt : (sort3Nat (tetVIdxH3 cert.tets[t] (tetFaceVerts f 0))
                            (tetVIdxH3 cert.tets[t] (tetFaceVerts f 1))
                            (tetVIdxH3 cert.tets[t] (tetFaceVerts f 2))).1 <
        (buildHalfFaceBucketsHybrid3D cert).size := by rw [hfinal_size]; exact hlo_n
    refine ⟨hlo_lt, ?_⟩
    have hlo_lt' : (sort3Nat (tetVIdxH3 cert.tets[t] (tetFaceVerts f 0))
                             (tetVIdxH3 cert.tets[t] (tetFaceVerts f 1))
                             (tetVIdxH3 cert.tets[t] (tetFaceVerts f 2))).1 <
        ((List.finRange cert.tets.size).foldl stepT (Array.replicate cert.nodes.size [])).size := hlo_lt
    change _ ∈ ((List.finRange cert.tets.size).foldl stepT (Array.replicate cert.nodes.size []))[
      (sort3Nat (tetVIdxH3 cert.tets[t] (tetFaceVerts f 0))
                (tetVIdxH3 cert.tets[t] (tetFaceVerts f 1))
                (tetVIdxH3 cert.tets[t] (tetFaceVerts f 2))).1]'hlo_lt'
    refine foldl_bucket_mem_of_ins_h3 stepT hstepT_size hstepT_mono (List.finRange cert.tets.size) t
      (List.mem_finRange t) _ _ (Array.replicate cert.nodes.size [])
      (by rw [hinit_size]; exact hlo_n) hlo_lt' ?_
    intro a' ha' ha''
    refine foldl_bucket_mem_of_ins_h3 (faceStepBucketH3 cert t) (hstepF_size t) (hstepF_mono t) (List.finRange 4) f
      (List.mem_finRange f) _ _ a' ha' ha'' ?_
    intro a'' ha2 ha3
    unfold faceStepBucketH3 at ha3 ⊢; dsimp only at ha3 ⊢
    simp only [ha2, ↓reduceDIte, Array.getElem_set_self, List.mem_cons, true_or]
  unfold checkValidFaceIncidenceHybrid3D at hinc
  simp only [List.all_eq_true] at hinc
  constructor
  · -- Part 1: NoHiddenInteriorFaces3D (boundary multiplicity = 1)
    intro t t' f f' bcX bcY bcZ hbroles hne hsame
    have ht := hinc t (List.mem_finRange t) f (List.mem_finRange f)
    dsimp only [TetMesh3DP2.toP1, FEMHybridCert3D.toRealMesh] at hbroles hsame
    split at hbroles
    · rename_i bX bY bZ hr
      have h1 : (sort3Nat (tetVIdxH3 cert.tets[t] (tetFaceVerts f 0))
                          (tetVIdxH3 cert.tets[t] (tetFaceVerts f 1))
                          (tetVIdxH3 cert.tets[t] (tetFaceVerts f 2))).1 =
                (sort3Nat (tetVIdxH3 cert.tets[t'] (tetFaceVerts f' 0))
                          (tetVIdxH3 cert.tets[t'] (tetFaceVerts f' 1))
                          (tetVIdxH3 cert.tets[t'] (tetFaceVerts f' 2))).1 := congrArg Prod.fst hsame
      have h2 : (sort3Nat (tetVIdxH3 cert.tets[t] (tetFaceVerts f 0))
                          (tetVIdxH3 cert.tets[t] (tetFaceVerts f 1))
                          (tetVIdxH3 cert.tets[t] (tetFaceVerts f 2))).2.1 =
                (sort3Nat (tetVIdxH3 cert.tets[t'] (tetFaceVerts f' 0))
                          (tetVIdxH3 cert.tets[t'] (tetFaceVerts f' 1))
                          (tetVIdxH3 cert.tets[t'] (tetFaceVerts f' 2))).2.1 := congrArg (fun p => p.2.1) hsame
      have h3 : (sort3Nat (tetVIdxH3 cert.tets[t] (tetFaceVerts f 0))
                          (tetVIdxH3 cert.tets[t] (tetFaceVerts f 1))
                          (tetVIdxH3 cert.tets[t] (tetFaceVerts f 2))).2.2 =
                (sort3Nat (tetVIdxH3 cert.tets[t'] (tetFaceVerts f' 0))
                          (tetVIdxH3 cert.tets[t'] (tetFaceVerts f' 1))
                          (tetVIdxH3 cert.tets[t'] (tetFaceVerts f' 2))).2.2 := congrArg (fun p => p.2.2) hsame
      rcases hbmem t' f' with ⟨hlo', hmem'⟩
      have hlo : (sort3Nat (tetVIdxH3 cert.tets[t] (tetFaceVerts f 0))
                           (tetVIdxH3 cert.tets[t] (tetFaceVerts f 1))
                           (tetVIdxH3 cert.tets[t] (tetFaceVerts f 2))).1 <
          (buildHalfFaceBucketsHybrid3D cert).size := by rw [h1]; exact hlo'
      simp only [hlo, ↓reduceDIte, hr, List.all_eq_true] at ht
      have hmem_in : ((sort3Nat (tetVIdxH3 cert.tets[t'] (tetFaceVerts f' 0))
                                (tetVIdxH3 cert.tets[t'] (tetFaceVerts f' 1))
                                (tetVIdxH3 cert.tets[t'] (tetFaceVerts f' 2))).2.1,
                      (sort3Nat (tetVIdxH3 cert.tets[t'] (tetFaceVerts f' 0))
                                (tetVIdxH3 cert.tets[t'] (tetFaceVerts f' 1))
                                (tetVIdxH3 cert.tets[t'] (tetFaceVerts f' 2))).2.2,
                      t'.val, f'.val) ∈
          (buildHalfFaceBucketsHybrid3D cert)[(sort3Nat (tetVIdxH3 cert.tets[t] (tetFaceVerts f 0))
                                                        (tetVIdxH3 cert.tets[t] (tetFaceVerts f 1))
                                                        (tetVIdxH3 cert.tets[t] (tetFaceVerts f 2))).1] := by
        convert hmem' using 2
      have hcheck := ht _ hmem_in
      have hne_val : ¬ (t.val = t'.val ∧ f.val = f'.val) := by
        rintro ⟨ha, hb⟩; rcases hne with htne | hfne
        · exact htne (Fin.ext ha)
        · exact hfne (Fin.ext hb)
      have hcond : (decide (t.val = t'.val) && decide (f.val = f'.val)) = false := by
        cases ha : decide (t.val = t'.val) <;> cases hb : decide (f.val = f'.val) <;> simp_all
      simp only [hcond, Bool.false_eq_true, ↓reduceIte, Bool.not_eq_true', Bool.and_eq_false_iff,
        decide_eq_false_iff_not] at hcheck
      rcases hcheck with hbad | hbad
      · exact hbad h2
      · exact hbad h3
    · cases hbroles
  · -- Part 2: Strict interior multiplicity = 2
    intro t t' mt f f' mf p0 p1 p2 hirole hsame
    have ht := hinc t (List.mem_finRange t) f (List.mem_finRange f)
    set s := sort3Nat (tetVIdxH3 cert.tets[t] (tetFaceVerts f 0))
                      (tetVIdxH3 cert.tets[t] (tetFaceVerts f 1))
                      (tetVIdxH3 cert.tets[t] (tetFaceVerts f 2))
    set s' := sort3Nat (tetVIdxH3 cert.tets[t'] (tetFaceVerts f' 0))
                       (tetVIdxH3 cert.tets[t'] (tetFaceVerts f' 1))
                       (tetVIdxH3 cert.tets[t'] (tetFaceVerts f' 2))
    have hsame' : s = s' := hsame
    have h1 : s.1 = s'.1 := congrArg Prod.fst hsame'
    have h2 : s.2.1 = s'.2.1 := congrArg (fun p => p.2.1) hsame'
    have h3 : s.2.2 = s'.2.2 := congrArg (fun p => p.2.2) hsame'
    dsimp only [FEMHybridCert3D.toRealMesh] at hirole
    split at hirole
    · cases hirole
    · rename_i mt_n mf_n q0 q1 q2 hr
      have hmt_eq : mt_n = mt.val := by cases hirole; rfl
      have hmf_eq : mf_n = mf.val := by cases hirole; rfl
      subst hmt_eq; subst hmf_eq
      rcases hbmem t' f' with ⟨hlo', hmem'⟩
      have hlo : s.1 < (buildHalfFaceBucketsHybrid3D cert).size := by rw [h1]; exact hlo'
      change (if h : s.1 < (buildHalfFaceBucketsHybrid3D cert).size then _ else false) = true at ht
      simp only [hlo, ↓reduceDIte, hr, List.all_eq_true] at ht
      have hmem_in : (s'.2.1, s'.2.2, t'.val, f'.val) ∈ (buildHalfFaceBucketsHybrid3D cert)[s.1] := by
        convert hmem' using 2
      have hcheck := ht _ hmem_in
      by_cases hcond : ((decide (t'.val = t.val) && decide (f'.val = f.val)) ||
                        (decide (t'.val = mt.val) && decide (f'.val = mf.val))) = true
      · simp only [Bool.or_eq_true, Bool.and_eq_true, decide_eq_true_eq] at hcond
        rcases hcond with ⟨ha, hb⟩ | ⟨ha, hb⟩
        · exact Or.inl ⟨Fin.ext ha, Fin.ext hb⟩
        · exact Or.inr ⟨Fin.ext ha, Fin.ext hb⟩
      · have hcf : ((decide (t'.val = t.val) && decide (f'.val = f.val)) ||
                    (decide (t'.val = mt.val) && decide (f'.val = mf.val))) = false :=
          Bool.eq_false_iff.mpr hcond
        simp only [hcf, Bool.false_eq_true, ↓reduceIte, Bool.not_eq_true', Bool.and_eq_false_iff,
          decide_eq_false_iff_not] at hcheck
        exfalso; rcases hcheck with hbad | hbad
        · exact hbad h2
        · exact hbad h3

set_option maxHeartbeats 1200000 in
/-- **Theorem 8.2 (`compEnergiesHybrid3D_sound`):**
Outward-rounded `FixIv` energy soundness for `FEMHybridCert3D`: `compEnergiesHybrid3D cert`
rigorously encloses the exact real `U_primal`, `L_dual`, and `errSq` of the 3D $P_2$ mesh. -/
theorem compEnergiesHybrid3D_sound (cert : FEMHybridCert3D) (cl : ComplianceLDLT3D)
    (hS : ∀ i j : Fin 6, cl.S i j = (getRat2 cert.compliance.S i.val j.val : ℝ))
    (hC : ∀ i j : Fin 6, cl.C i j = (getRat2 cert.compliance.C i.val j.val : ℝ))
    (hvalid : ∀ t : Fin cert.tets.size, checkTetValidHybrid3D cert.nodes cert.tets[t] = true)
    (hrole : ∀ (t : Fin cert.tets.size) (f : Fin 4), checkHalfFaceHybrid3D cert t f = true) :
    let M := cert.toRealMesh hvalid hrole
    let σh := M.primalStress cl.C cert.toRealUh
    let σhat := cert.toRealSigHat
    let U_primal := (1 / 2 : ℝ) * mesh3DP2CompInner M cl.S σh σh - mesh3DP2ExternalWork M cert.toRealUh
    let L_dual := mesh3DP2DirichletWork M σhat M.uBar - (1 / 2 : ℝ) * mesh3DP2CompInner M cl.S σhat σhat
    let errSq := mesh3DP2CompInner M cl.S (σh - σhat) (σh - σhat)
    let (uIv, lIv, eIv) := compEnergiesHybrid3D cert
    uIv.Contains cert.energyShift U_primal ∧
    lIv.Contains cert.energyShift L_dual ∧
    eIv.Contains cert.energyShift errSq := by
  let M := cert.toRealMesh hvalid hrole
  let C_mat := Mat6Q.ofRatMat cert.compliance.C
  let S_mat := Mat6Iv.ofRatMat cert.energyShift cert.compliance.S
  have hS_mat : ∀ i j : Fin 6, (S_mat.get i j).Contains cert.energyShift (cl.S i j) := by
    intro i j; rw [hS i j]
    fin_cases i <;> fin_cases j <;> exact fixIv_ofRat_sound cert.energyShift _
  have hV6_eq : ∀ t : Fin cert.tets.size,
      (M.tet t).sixVol = (tetSixVolQ cert.nodes cert.tets[t] : ℝ) := by
    intro t
    unfold TetMesh3DP2.tet TetMesh3DP2.toP1 TetMesh3D.tet TetGeom.sixVol dot3D cross3D
      tetSixVolQ dot3Q cross3Q sub3Q nodeCoordQ3
    dsimp only [M, FEMHybridCert3D.toRealMesh, Pi.sub_apply, tetVIdxH3, vec3d]
    push_cast; ring
  have hfn_eq : ∀ (t : Fin cert.tets.size) (f : Fin 4) (c : Fin 3),
      (M.tet t).faceNormal f c = (vec3DQGet (tetFaceNormalQ cert.nodes cert.tets[t] f) c : ℝ) := by
    intro t f c
    unfold TetMesh3DP2.tet TetMesh3DP2.toP1 TetMesh3D.tet TetGeom.faceNormal cross3D
      tetFaceNormalQ cross3Q sub3Q nodeCoordQ3
    dsimp only [M, FEMHybridCert3D.toRealMesh, Pi.sub_apply]
    fin_cases c <;> simp only [vec3d, vec3DQGet] <;> push_cast <;> ring
  have htr_eq : ∀ (t : Fin cert.tets.size) (f j : Fin 4) (c : Fin 3),
      stressTraction3D (cert.toRealSigHat t j) ((M.tet t).faceNormal f) c =
        (vec3DQGet (stressTractionQ3 (tetSigH3 cert.tets[t] j) (tetFaceNormalQ cert.nodes cert.tets[t] f)) c : ℝ) := by
    intro t f j c
    unfold stressTraction3D stressTractionQ3 FEMHybridCert3D.toRealSigHat
    rw [hfn_eq t f 0, hfn_eq t f 1, hfn_eq t f 2]
    fin_cases c <;> simp only [vec3d, vec3DQGet, voigt6QGet] <;> push_cast <;> ring
  have hprimal_eq : ∀ (t : Fin cert.tets.size) (k : Fin 4) (i : Fin 6),
      let tet := cert.tets[t]
      let invNegV6 : ℚ := -1 / tetSixVolQ cert.nodes tet
      let gl0 := scaleVec3Q invNegV6 (tetFaceNormalQ cert.nodes tet 0)
      let gl1 := scaleVec3Q invNegV6 (tetFaceNormalQ cert.nodes tet 1)
      let gl2 := scaleVec3Q invNegV6 (tetFaceNormalQ cert.nodes tet 2)
      let gl3 := scaleVec3Q invNegV6 (tetFaceNormalQ cert.nodes tet 3)
      M.primalStress cl.C cert.toRealUh t k i =
        (voigt6QGet (primalStressCornerFastQ C_mat gl0 gl1 gl2 gl3
          (getNodeH3 cert.nodes tet.v0) (getNodeH3 cert.nodes tet.v1)
          (getNodeH3 cert.nodes tet.v2) (getNodeH3 cert.nodes tet.v3)
          (getNodeH3 cert.nodes tet.m0) (getNodeH3 cert.nodes tet.m1)
          (getNodeH3 cert.nodes tet.m2) (getNodeH3 cert.nodes tet.m3)
          (getNodeH3 cert.nodes tet.m4) (getNodeH3 cert.nodes tet.m5) k) i : ℝ) := by
    intro t k i
    dsimp only
    let tet := cert.tets[t]
    let invNegV6 : ℚ := -1 / tetSixVolQ cert.nodes tet
    let gl0 := scaleVec3Q invNegV6 (tetFaceNormalQ cert.nodes tet 0)
    let gl1 := scaleVec3Q invNegV6 (tetFaceNormalQ cert.nodes tet 1)
    let gl2 := scaleVec3Q invNegV6 (tetFaceNormalQ cert.nodes tet 2)
    let gl3 := scaleVec3Q invNegV6 (tetFaceNormalQ cert.nodes tet 3)
    have hgl : ∀ (j : Fin 4) (ax : Fin 3), (M.tet t).gradLambda j ax =
        (vec3DQGet (scaleVec3Q invNegV6 (tetFaceNormalQ cert.nodes tet j)) ax : ℝ) := by
      intro j ax
      unfold TetGeom.gradLambda scaleVec3Q
      dsimp only [invNegV6]
      rw [hfn_eq t j ax, hV6_eq t]
      fin_cases ax <;> simp only [vec3DQGet] <;> push_cast <;> ring
    have hgv : ∀ comp ax : Fin 3,
        (M.tet t).p2CornerGrad (M.tetCornerDisp cert.toRealUh t) (M.tetMidDisp cert.toRealUh t) k comp ax =
        (vec3DQGet (p2CornerGradFastQ gl0 gl1 gl2 gl3
          (vec3DQGet (let nd := getNodeH3 cert.nodes tet.v0; (nd.uhX, nd.uhY, nd.uhZ)) comp)
          (vec3DQGet (let nd := getNodeH3 cert.nodes tet.v1; (nd.uhX, nd.uhY, nd.uhZ)) comp)
          (vec3DQGet (let nd := getNodeH3 cert.nodes tet.v2; (nd.uhX, nd.uhY, nd.uhZ)) comp)
          (vec3DQGet (let nd := getNodeH3 cert.nodes tet.v3; (nd.uhX, nd.uhY, nd.uhZ)) comp)
          (vec3DQGet (let nd := getNodeH3 cert.nodes tet.m0; (nd.uhX, nd.uhY, nd.uhZ)) comp)
          (vec3DQGet (let nd := getNodeH3 cert.nodes tet.m1; (nd.uhX, nd.uhY, nd.uhZ)) comp)
          (vec3DQGet (let nd := getNodeH3 cert.nodes tet.m2; (nd.uhX, nd.uhY, nd.uhZ)) comp)
          (vec3DQGet (let nd := getNodeH3 cert.nodes tet.m3; (nd.uhX, nd.uhY, nd.uhZ)) comp)
          (vec3DQGet (let nd := getNodeH3 cert.nodes tet.m4; (nd.uhX, nd.uhY, nd.uhZ)) comp)
          (vec3DQGet (let nd := getNodeH3 cert.nodes tet.m5; (nd.uhX, nd.uhY, nd.uhZ)) comp) k) ax : ℝ) := by
      intro comp ax
      have hu : ∀ j : Fin 4, M.tetCornerDisp cert.toRealUh t j comp =
          (vec3DQGet (let nd := getNodeH3 cert.nodes (tetVIdxH3 tet j); (nd.uhX, nd.uhY, nd.uhZ)) comp : ℝ) := by
        intro j; unfold TetMesh3DP2.tetCornerDisp FEMHybridCert3D.toRealUh
        dsimp only [M, FEMHybridCert3D.toRealMesh]
        fin_cases comp <;> rfl
      have hm : ∀ e : Fin 6, M.tetMidDisp cert.toRealUh t e comp =
          (vec3DQGet (let nd := getNodeH3 cert.nodes (tetMIdxH3 tet e); (nd.uhX, nd.uhY, nd.uhZ)) comp : ℝ) := by
        intro e; unfold TetMesh3DP2.tetMidDisp FEMHybridCert3D.toRealUh
        dsimp only [M, FEMHybridCert3D.toRealMesh]
        fin_cases comp <;> rfl
      fin_cases k <;> fin_cases ax <;>
        unfold TetGeom.p2CornerGrad p2CornerGradFastQ <;>
        simp only [hgl, hu, hm, tetVIdxH3, tetMIdxH3, vec3DQGet, gl0, gl1, gl2, gl3] <;>
        push_cast <;> ring
    let u0 := getNodeH3 cert.nodes tet.v0; let u1 := getNodeH3 cert.nodes tet.v1
    let u2 := getNodeH3 cert.nodes tet.v2; let u3 := getNodeH3 cert.nodes tet.v3
    let m0 := getNodeH3 cert.nodes tet.m0; let m1 := getNodeH3 cert.nodes tet.m1
    let m2 := getNodeH3 cert.nodes tet.m2; let m3 := getNodeH3 cert.nodes tet.m3
    let m4 := getNodeH3 cert.nodes tet.m4; let m5 := getNodeH3 cert.nodes tet.m5
    let gx := p2CornerGradFastQ gl0 gl1 gl2 gl3 u0.uhX u1.uhX u2.uhX u3.uhX m0.uhX m1.uhX m2.uhX m3.uhX m4.uhX m5.uhX k
    let gy := p2CornerGradFastQ gl0 gl1 gl2 gl3 u0.uhY u1.uhY u2.uhY u3.uhY m0.uhY m1.uhY m2.uhY m3.uhY m4.uhY m5.uhY k
    let gz := p2CornerGradFastQ gl0 gl1 gl2 gl3 u0.uhZ u1.uhZ u2.uhZ u3.uhZ m0.uhZ m1.uhZ m2.uhZ m3.uhZ m4.uhZ m5.uhZ k
    let epsQ : Voigt6Q := (gx.1, gy.2.1, gz.2.2, gy.2.2 + gz.2.1, gx.2.2 + gz.1, gx.2.1 + gy.1)
    have heps : ∀ j : Fin 6,
        (M.tet t).p2StrainAtVertex (M.tetCornerDisp cert.toRealUh t) (M.tetMidDisp cert.toRealUh t) k j =
        (voigt6QGet epsQ j : ℝ) := by
      intro j
      unfold TetGeom.p2StrainAtVertex
      fin_cases j
      · simpa [epsQ, gx, voigt6, voigt6QGet, vec3DQGet] using hgv 0 0
      · simpa [epsQ, gy, voigt6, voigt6QGet, vec3DQGet] using hgv 1 1
      · simpa [epsQ, gz, voigt6, voigt6QGet, vec3DQGet] using hgv 2 2
      · simp only [epsQ, gy, gz, voigt6, voigt6QGet]; push_cast
        simpa [vec3DQGet] using congrArg₂ (· + ·) (hgv 1 2) (hgv 2 1)
      · simp only [epsQ, gx, gz, voigt6, voigt6QGet]; push_cast
        simpa [vec3DQGet] using congrArg₂ (· + ·) (hgv 0 2) (hgv 2 0)
      · simp only [epsQ, gx, gy, voigt6, voigt6QGet]; push_cast
        simpa [vec3DQGet] using congrArg₂ (· + ·) (hgv 0 1) (hgv 1 0)
    exact matVec6Q_cast cert.compliance.C cl.C hC epsQ _ heps i
  have hinner_iv : ∀ (t : Fin cert.tets.size) (s0 s1 s2 s3 : Voigt6Iv)
      (σR : Fin 4 → Voigt6),
      (∀ c, (s0.get c).Contains cert.energyShift (σR 0 c)) →
      (∀ c, (s1.get c).Contains cert.energyShift (σR 1 c)) →
      (∀ c, (s2.get c).Contains cert.energyShift (σR 2 c)) →
      (∀ c, (s3.get c).Contains cert.energyShift (σR 3 c)) →
      (tetCompNormSqIvFast cert.energyShift S_mat
          (FixIv.ofRat cert.energyShift (tetSixVolQ cert.nodes cert.tets[t] / 120)) s0 s1 s2 s3).Contains
        cert.energyShift (tetCompInner (M.tet t) cl.S σR σR) := by
    intro t s0 s1 s2 s3 σR h0 h1 h2 h3
    unfold tetCompNormSqIvFast tetCompInner
    have hV : (FixIv.ofRat cert.energyShift (tetSixVolQ cert.nodes cert.tets[t] / 120)).Contains
        cert.energyShift ((M.tet t).sixVol / 120) := by
      have hq := fixIv_ofRat_sound cert.energyShift (tetSixVolQ cert.nodes cert.tets[t] / 120)
      rw [hV6_eq t]; simpa using hq
    have hb0 := quad6IvFast_sound cert.energyShift hS_mat h0
    have hb1 := quad6IvFast_sound cert.energyShift hS_mat h1
    have hb2 := quad6IvFast_sound cert.energyShift hS_mat h2
    have hb3 := quad6IvFast_sound cert.energyShift hS_mat h3
    have hdiag := (fixIv_add_sub_sound cert.energyShift
      (fixIv_add_sub_sound cert.energyShift
        (fixIv_add_sub_sound cert.energyShift hb0 hb1).1 hb2).1 hb3).1
    have hsSum : ∀ c : Fin 6, ((((s0.add s1).add s2).add s3).get c).Contains
        cert.energyShift (∑ i : Fin 4, σR i c) := by
      intro c
      have ha := voigt6Iv_add_sound cert.energyShift
        (voigt6Iv_add_sound cert.energyShift (voigt6Iv_add_sound cert.energyShift h0 h1) h2) h3 c
      simpa [Fin.sum_univ_four, add_assoc] using ha
    have hbs := quad6IvFast_sound cert.energyShift hS_mat hsSum
    have htot := fixIv_mul_sound cert.energyShift hV (fixIv_add_sub_sound cert.energyShift hdiag hbs).1
    simpa [Fin.sum_univ_four, add_assoc] using htot
  have hfwQ_cast : ∀ (t0 t1 t2 u0 u1 u2 m0 m1 m2 : ℚ),
      (faceCompWork3DP2Q t0 t1 t2 u0 u1 u2 m0 m1 m2 : ℝ) =
      faceCompWork3DP2 (t0 : ℝ) (t1 : ℝ) (t2 : ℝ) (u0 : ℝ) (u1 : ℝ) (u2 : ℝ) (m0 : ℝ) (m1 : ℝ) (m2 : ℝ) := by
    intros; unfold faceCompWork3DP2Q faceCompWork3DP2; push_cast; ring
  have hstep : ∀ t : Fin cert.tets.size,
      (tetEnergiesStepHybrid3D cert C_mat S_mat t).1.Contains cert.energyShift
        ((1 / 2 : ℝ) * tetCompInner (M.tet t) cl.S (M.primalStress cl.C cert.toRealUh t) (M.primalStress cl.C cert.toRealUh t) -
          ((M.tet t).p2VolumeWork (M.body t) (M.tetCornerDisp cert.toRealUh t) (M.tetMidDisp cert.toRealUh t) +
            ∑ f : Fin 4, match M.role t f with
              | .interior _ _ _ _ _ => 0
              | .boundary bcX bcY bcZ =>
                let u0 := cert.toRealUh (M.vIdx t (tetFaceVerts f 0))
                let u1 := cert.toRealUh (M.vIdx t (tetFaceVerts f 1))
                let u2 := cert.toRealUh (M.vIdx t (tetFaceVerts f 2))
                let m0 := cert.toRealUh (M.mIdx t (tetFaceEdge f 0))
                let m1 := cert.toRealUh (M.mIdx t (tetFaceEdge f 1))
                let m2 := cert.toRealUh (M.mIdx t (tetFaceEdge f 2))
                faceNeumannCompWork3DP2 bcX (u0 0) (u1 0) (u2 0) (m0 0) (m1 0) (m2 0) +
                faceNeumannCompWork3DP2 bcY (u0 1) (u1 1) (u2 1) (m0 1) (m1 1) (m2 1) +
                faceNeumannCompWork3DP2 bcZ (u0 2) (u1 2) (u2 2) (m0 2) (m1 2) (m2 2))) ∧
      (tetEnergiesStepHybrid3D cert C_mat S_mat t).2.1.Contains cert.energyShift
        ((∑ f : Fin 4, match M.role t f with
            | .interior _ _ _ _ _ => 0
            | .boundary bcX bcY bcZ =>
              let ν := (M.tet t).faceNormal f
              let t0 := stressTraction3D (cert.toRealSigHat t (tetFaceVerts f 0)) ν
              let t1 := stressTraction3D (cert.toRealSigHat t (tetFaceVerts f 1)) ν
              let t2 := stressTraction3D (cert.toRealSigHat t (tetFaceVerts f 2)) ν
              let u0 := M.uBar (M.vIdx t (tetFaceVerts f 0))
              let u1 := M.uBar (M.vIdx t (tetFaceVerts f 1))
              let u2 := M.uBar (M.vIdx t (tetFaceVerts f 2))
              let m0 := M.uBar (M.mIdx t (tetFaceEdge f 0))
              let m1 := M.uBar (M.mIdx t (tetFaceEdge f 1))
              let m2 := M.uBar (M.mIdx t (tetFaceEdge f 2))
              faceDirichletCompWork3DP2 bcX (t0 0) (t1 0) (t2 0) (u0 0) (u1 0) (u2 0) (m0 0) (m1 0) (m2 0) +
              faceDirichletCompWork3DP2 bcY (t0 1) (t1 1) (t2 1) (u0 1) (u1 1) (u2 1) (m0 1) (m1 1) (m2 1) +
              faceDirichletCompWork3DP2 bcZ (t0 2) (t1 2) (t2 2) (u0 2) (u1 2) (u2 2) (m0 2) (m1 2) (m2 2)) -
          (1 / 2 : ℝ) * tetCompInner (M.tet t) cl.S (cert.toRealSigHat t) (cert.toRealSigHat t)) ∧
      (tetEnergiesStepHybrid3D cert C_mat S_mat t).2.2.Contains cert.energyShift
        (tetCompInner (M.tet t) cl.S
          ((M.primalStress cl.C cert.toRealUh - cert.toRealSigHat) t)
          ((M.primalStress cl.C cert.toRealUh - cert.toRealSigHat) t)) := by
    intro t
    let tet := cert.tets[t]
    let invNegV6 : ℚ := -1 / tetSixVolQ cert.nodes tet
    let gl0 := scaleVec3Q invNegV6 (tetFaceNormalQ cert.nodes tet 0)
    let gl1 := scaleVec3Q invNegV6 (tetFaceNormalQ cert.nodes tet 1)
    let gl2 := scaleVec3Q invNegV6 (tetFaceNormalQ cert.nodes tet 2)
    let gl3 := scaleVec3Q invNegV6 (tetFaceNormalQ cert.nodes tet 3)
    let sh (k : Fin 4) := primalStressCornerFastQ C_mat gl0 gl1 gl2 gl3
      (getNodeH3 cert.nodes tet.v0) (getNodeH3 cert.nodes tet.v1)
      (getNodeH3 cert.nodes tet.v2) (getNodeH3 cert.nodes tet.v3)
      (getNodeH3 cert.nodes tet.m0) (getNodeH3 cert.nodes tet.m1)
      (getNodeH3 cert.nodes tet.m2) (getNodeH3 cert.nodes tet.m3)
      (getNodeH3 cert.nodes tet.m4) (getNodeH3 cert.nodes tet.m5) k
    have hsigH : ∀ k c, ((Voigt6Iv.ofVoigt6Q cert.energyShift (sh k)).get c).Contains
        cert.energyShift (M.primalStress cl.C cert.toRealUh t k c) := by
      intro k c; rw [hprimal_eq t k c]; exact voigt6Iv_ofVoigt6Q_sound cert.energyShift (sh k) c
    have hsigHat : ∀ k c, ((Voigt6Iv.ofVoigt6Q cert.energyShift (tetSigH3 tet k)).get c).Contains
        cert.energyShift (cert.toRealSigHat t k c) :=
      fun k c => voigt6Iv_ofVoigt6Q_sound cert.energyShift (tetSigH3 tet k) c
    have hsigDiff : ∀ k c, ((Voigt6Iv.ofVoigt6Q cert.energyShift (voigt6QSub (sh k) (tetSigH3 tet k))).get c).Contains
        cert.energyShift ((M.primalStress cl.C cert.toRealUh - cert.toRealSigHat) t k c) := by
      intro k c
      have hsub : ((M.primalStress cl.C cert.toRealUh - cert.toRealSigHat) t k c) =
          (voigt6QGet (voigt6QSub (sh k) (tetSigH3 tet k)) c : ℝ) := by
        simp only [Pi.sub_apply, hprimal_eq t k c, FEMHybridCert3D.toRealSigHat]
        fin_cases c <;> simp only [voigt6QGet, voigt6QSub] <;> push_cast <;> rfl
      rw [hsub]; exact voigt6Iv_ofVoigt6Q_sound cert.energyShift _ c
    have heH := hinner_iv t _ _ _ _ _ (hsigH 0) (hsigH 1) (hsigH 2) (hsigH 3)
    have heHat := hinner_iv t _ _ _ _ _ (hsigHat 0) (hsigHat 1) (hsigHat 2) (hsigHat 3)
    have heDiff := hinner_iv t _ _ _ _ _ (hsigDiff 0) (hsigDiff 1) (hsigDiff 2) (hsigDiff 3)
    have heH_half : ((tetCompNormSqIvFast cert.energyShift S_mat
        (FixIv.ofRat cert.energyShift (tetSixVolQ cert.nodes tet / 120))
        (Voigt6Iv.ofVoigt6Q cert.energyShift (sh 0))
        (Voigt6Iv.ofVoigt6Q cert.energyShift (sh 1))
        (Voigt6Iv.ofVoigt6Q cert.energyShift (sh 2))
        (Voigt6Iv.ofVoigt6Q cert.energyShift (sh 3))).divNat 2).Contains cert.energyShift
        ((1 / 2 : ℝ) * tetCompInner (M.tet t) cl.S (M.primalStress cl.C cert.toRealUh t) (M.primalStress cl.C cert.toRealUh t)) := by
      simpa [div_eq_mul_inv, mul_comm, tet] using fixIv_divNat_sound cert.energyShift (by omega : 0 < 2) heH
    have heHat_half : ((tetCompNormSqIvFast cert.energyShift S_mat
        (FixIv.ofRat cert.energyShift (tetSixVolQ cert.nodes tet / 120))
        (Voigt6Iv.ofVoigt6Q cert.energyShift tet.sig0)
        (Voigt6Iv.ofVoigt6Q cert.energyShift tet.sig1)
        (Voigt6Iv.ofVoigt6Q cert.energyShift tet.sig2)
        (Voigt6Iv.ofVoigt6Q cert.energyShift tet.sig3)).divNat 2).Contains cert.energyShift
        ((1 / 2 : ℝ) * tetCompInner (M.tet t) cl.S (cert.toRealSigHat t) (cert.toRealSigHat t)) := by
      simpa [div_eq_mul_inv, mul_comm, tet, tetSigH3] using fixIv_divNat_sound cert.energyShift (by omega : 0 < 2) heHat
    -- Exact ℚ-to-ℝ identity for body work + boundary face work fold on tet t
    have hbWork_eq : (((tetSixVolQ cert.nodes cert.tets[t] / 120) *
        (cert.tets[t].bx * (4 * ((getNodeH3 cert.nodes cert.tets[t].m0).uhX + (getNodeH3 cert.nodes cert.tets[t].m1).uhX +
            (getNodeH3 cert.nodes cert.tets[t].m2).uhX + (getNodeH3 cert.nodes cert.tets[t].m3).uhX +
            (getNodeH3 cert.nodes cert.tets[t].m4).uhX + (getNodeH3 cert.nodes cert.tets[t].m5).uhX) -
            ((getNodeH3 cert.nodes cert.tets[t].v0).uhX + (getNodeH3 cert.nodes cert.tets[t].v1).uhX +
             (getNodeH3 cert.nodes cert.tets[t].v2).uhX + (getNodeH3 cert.nodes cert.tets[t].v3).uhX)) +
         cert.tets[t].by_ * (4 * ((getNodeH3 cert.nodes cert.tets[t].m0).uhY + (getNodeH3 cert.nodes cert.tets[t].m1).uhY +
            (getNodeH3 cert.nodes cert.tets[t].m2).uhY + (getNodeH3 cert.nodes cert.tets[t].m3).uhY +
            (getNodeH3 cert.nodes cert.tets[t].m4).uhY + (getNodeH3 cert.nodes cert.tets[t].m5).uhY) -
            ((getNodeH3 cert.nodes cert.tets[t].v0).uhY + (getNodeH3 cert.nodes cert.tets[t].v1).uhY +
             (getNodeH3 cert.nodes cert.tets[t].v2).uhY + (getNodeH3 cert.nodes cert.tets[t].v3).uhY)) +
         cert.tets[t].bz * (4 * ((getNodeH3 cert.nodes cert.tets[t].m0).uhZ + (getNodeH3 cert.nodes cert.tets[t].m1).uhZ +
            (getNodeH3 cert.nodes cert.tets[t].m2).uhZ + (getNodeH3 cert.nodes cert.tets[t].m3).uhZ +
            (getNodeH3 cert.nodes cert.tets[t].m4).uhZ + (getNodeH3 cert.nodes cert.tets[t].m5).uhZ) -
            ((getNodeH3 cert.nodes cert.tets[t].v0).uhZ + (getNodeH3 cert.nodes cert.tets[t].v1).uhZ +
             (getNodeH3 cert.nodes cert.tets[t].v2).uhZ + (getNodeH3 cert.nodes cert.tets[t].v3).uhZ))) : ℚ) : ℝ) =
        (M.tet t).p2VolumeWork (M.body t) (M.tetCornerDisp cert.toRealUh t) (M.tetMidDisp cert.toRealUh t) := by
      unfold TetGeom.p2VolumeWork dot3D TetMesh3DP2.tetCornerDisp TetMesh3DP2.tetMidDisp FEMHybridCert3D.toRealUh
      rw [hV6_eq t]
      dsimp only [M, FEMHybridCert3D.toRealMesh]
      simp only [Fin.sum_univ_six, Fin.sum_univ_four, tetVIdxH3, tetMIdxH3, vec3d]
      push_cast; ring
    have hface1 : ∀ f : Fin 4,
        ((tetFaceWorkPairQ cert.nodes cert.tets[t] f).1 : ℝ) = (match M.role t f with
          | .interior _ _ _ _ _ => 0
          | .boundary bcX bcY bcZ =>
            let u0 := cert.toRealUh (M.vIdx t (tetFaceVerts f 0))
            let u1 := cert.toRealUh (M.vIdx t (tetFaceVerts f 1))
            let u2 := cert.toRealUh (M.vIdx t (tetFaceVerts f 2))
            let m0 := cert.toRealUh (M.mIdx t (tetFaceEdge f 0))
            let m1 := cert.toRealUh (M.mIdx t (tetFaceEdge f 1))
            let m2 := cert.toRealUh (M.mIdx t (tetFaceEdge f 2))
            faceNeumannCompWork3DP2 bcX (u0 0) (u1 0) (u2 0) (m0 0) (m1 0) (m2 0) +
            faceNeumannCompWork3DP2 bcY (u0 1) (u1 1) (u2 1) (m0 1) (m1 1) (m2 1) +
            faceNeumannCompWork3DP2 bcZ (u0 2) (u1 2) (u2 2) (m0 2) (m1 2) (m2 2)) ∧
        ((tetFaceWorkPairQ cert.nodes cert.tets[t] f).2 : ℝ) = (match M.role t f with
          | .interior _ _ _ _ _ => 0
          | .boundary bcX bcY bcZ =>
            let ν := (M.tet t).faceNormal f
            let t0 := stressTraction3D (cert.toRealSigHat t (tetFaceVerts f 0)) ν
            let t1 := stressTraction3D (cert.toRealSigHat t (tetFaceVerts f 1)) ν
            let t2 := stressTraction3D (cert.toRealSigHat t (tetFaceVerts f 2)) ν
            let u0 := M.uBar (M.vIdx t (tetFaceVerts f 0))
            let u1 := M.uBar (M.vIdx t (tetFaceVerts f 1))
            let u2 := M.uBar (M.vIdx t (tetFaceVerts f 2))
            let m0 := M.uBar (M.mIdx t (tetFaceEdge f 0))
            let m1 := M.uBar (M.mIdx t (tetFaceEdge f 1))
            let m2 := M.uBar (M.mIdx t (tetFaceEdge f 2))
            faceDirichletCompWork3DP2 bcX (t0 0) (t1 0) (t2 0) (u0 0) (u1 0) (u2 0) (m0 0) (m1 0) (m2 0) +
            faceDirichletCompWork3DP2 bcY (t0 1) (t1 1) (t2 1) (u0 1) (u1 1) (u2 1) (m0 1) (m1 1) (m2 1) +
            faceDirichletCompWork3DP2 bcZ (t0 2) (t1 2) (t2 2) (u0 2) (u1 2) (u2 2) (m0 2) (m1 2) (m2 2)) := by
      intro f
      have hrole_bd : ∀ bcX bcY bcZ, tetRoleH3 cert.tets[t] f = .boundary bcX bcY bcZ →
          M.role t f = .boundary (faceCompBCHybrid3DToReal bcX)
            (faceCompBCHybrid3DToReal bcY) (faceCompBCHybrid3DToReal bcZ) := by
        intro bcX bcY bcZ h; dsimp only [M, FEMHybridCert3D.toRealMesh]
        split
        · rename_i _ _ _ hr'; rw [h] at hr'; cases hr'; rfl
        · rename_i _ _ _ _ _ hr'; rw [h] at hr'; cases hr'
      have hrole_int : ∀ a b c d e, tetRoleH3 cert.tets[t] f = .interior a b c d e →
          ∃ a' b' c' d' e', M.role t f = .interior a' b' c' d' e' := by
        intro a b c d e h; dsimp only [M, FEMHybridCert3D.toRealMesh]
        split
        · rename_i _ _ _ hr'; rw [h] at hr'; cases hr'
        · rename_i _ _ _ _ _ hr'; rw [h] at hr'; cases hr'; exact ⟨_, _, _, _, _, rfl⟩
      unfold tetFaceWorkPairQ
      cases hr : tetRoleH3 cert.tets[t] f with
      | interior mt mf p0 p1 p2 =>
        rcases hrole_int mt mf p0 p1 p2 hr with ⟨_, _, _, _, _, hM⟩
        rw [hM]; simp
      | boundary bcX bcY bcZ =>
        rw [hrole_bd bcX bcY bcZ hr]
        dsimp only
        have hnw : ∀ (bc : FaceCompBCHybrid3D) (u0 u1 u2 m0 m1 m2 : ℚ),
            (faceNeumannCompWork3DP2Q bc u0 u1 u2 m0 m1 m2 : ℝ) =
            faceNeumannCompWork3DP2 (faceCompBCHybrid3DToReal bc)
              (u0 : ℝ) (u1 : ℝ) (u2 : ℝ) (m0 : ℝ) (m1 : ℝ) (m2 : ℝ) := by
          intro bc u0 u1 u2 m0 m1 m2
          cases bc with
          | dirichlet => simp [faceNeumannCompWork3DP2Q, faceCompBCHybrid3DToReal, faceNeumannCompWork3DP2]
          | neumann w0 w1 w2 =>
            simp only [faceNeumannCompWork3DP2Q, faceCompBCHybrid3DToReal, faceNeumannCompWork3DP2]
            exact hfwQ_cast w0 w1 w2 u0 u1 u2 m0 m1 m2
        have hdw : ∀ (bc : FaceCompBCHybrid3D) (t0 t1 t2 u0 u1 u2 m0 m1 m2 : ℚ),
            (faceDirichletCompWork3DP2Q bc t0 t1 t2 u0 u1 u2 m0 m1 m2 : ℝ) =
            faceDirichletCompWork3DP2 (faceCompBCHybrid3DToReal bc)
              (t0 : ℝ) (t1 : ℝ) (t2 : ℝ) (u0 : ℝ) (u1 : ℝ) (u2 : ℝ) (m0 : ℝ) (m1 : ℝ) (m2 : ℝ) := by
          intro bc t0 t1 t2 u0 u1 u2 m0 m1 m2
          cases bc with
          | neumann _ _ _ => simp [faceDirichletCompWork3DP2Q, faceCompBCHybrid3DToReal, faceDirichletCompWork3DP2]
          | dirichlet =>
            simp only [faceDirichletCompWork3DP2Q, faceCompBCHybrid3DToReal, faceDirichletCompWork3DP2]
            exact hfwQ_cast t0 t1 t2 u0 u1 u2 m0 m1 m2
        constructor
        · push_cast; unfold FEMHybridCert3D.toRealUh; dsimp only [M, FEMHybridCert3D.toRealMesh, vec3d]
          rw [hnw bcX, hnw bcY, hnw bcZ]
        · push_cast
          rw [htr_eq t f _ 0, htr_eq t f _ 0, htr_eq t f _ 0,
              htr_eq t f _ 1, htr_eq t f _ 1, htr_eq t f _ 1,
              htr_eq t f _ 2, htr_eq t f _ 2, htr_eq t f _ 2]
          dsimp only [M, FEMHybridCert3D.toRealMesh, vec3DQGet, vec3d]
          rw [hdw bcX, hdw bcY, hdw bcZ]
    have hfaceFold_eq :
        let pair := (List.finRange 4).foldl (fun (nw, dw) f =>
          let (nf, df) := tetFaceWorkPairQ cert.nodes cert.tets[t] f
          (nw + nf, dw + df)) ((0 : ℚ), (0 : ℚ))
        (pair.1 : ℝ) = (∑ f : Fin 4, match M.role t f with
          | .interior _ _ _ _ _ => 0
          | .boundary bcX bcY bcZ =>
            let u0 := cert.toRealUh (M.vIdx t (tetFaceVerts f 0))
            let u1 := cert.toRealUh (M.vIdx t (tetFaceVerts f 1))
            let u2 := cert.toRealUh (M.vIdx t (tetFaceVerts f 2))
            let m0 := cert.toRealUh (M.mIdx t (tetFaceEdge f 0))
            let m1 := cert.toRealUh (M.mIdx t (tetFaceEdge f 1))
            let m2 := cert.toRealUh (M.mIdx t (tetFaceEdge f 2))
            faceNeumannCompWork3DP2 bcX (u0 0) (u1 0) (u2 0) (m0 0) (m1 0) (m2 0) +
            faceNeumannCompWork3DP2 bcY (u0 1) (u1 1) (u2 1) (m0 1) (m1 1) (m2 1) +
            faceNeumannCompWork3DP2 bcZ (u0 2) (u1 2) (u2 2) (m0 2) (m1 2) (m2 2)) ∧
        (pair.2 : ℝ) = (∑ f : Fin 4, match M.role t f with
          | .interior _ _ _ _ _ => 0
          | .boundary bcX bcY bcZ =>
            let ν := (M.tet t).faceNormal f
            let t0 := stressTraction3D (cert.toRealSigHat t (tetFaceVerts f 0)) ν
            let t1 := stressTraction3D (cert.toRealSigHat t (tetFaceVerts f 1)) ν
            let t2 := stressTraction3D (cert.toRealSigHat t (tetFaceVerts f 2)) ν
            let u0 := M.uBar (M.vIdx t (tetFaceVerts f 0))
            let u1 := M.uBar (M.vIdx t (tetFaceVerts f 1))
            let u2 := M.uBar (M.vIdx t (tetFaceVerts f 2))
            let m0 := M.uBar (M.mIdx t (tetFaceEdge f 0))
            let m1 := M.uBar (M.mIdx t (tetFaceEdge f 1))
            let m2 := M.uBar (M.mIdx t (tetFaceEdge f 2))
            faceDirichletCompWork3DP2 bcX (t0 0) (t1 0) (t2 0) (u0 0) (u1 0) (u2 0) (m0 0) (m1 0) (m2 0) +
            faceDirichletCompWork3DP2 bcY (t0 1) (t1 1) (t2 1) (u0 1) (u1 1) (u2 1) (m0 1) (m1 1) (m2 1) +
            faceDirichletCompWork3DP2 bcZ (t0 2) (t1 2) (t2 2) (u0 2) (u1 2) (u2 2) (m0 2) (m1 2) (m2 2)) := by
      have h0 := hface1 0; have h1 := hface1 1; have h2 := hface1 2; have h3 := hface1 3
      have hfold4 : ∀ (g : Fin 4 → ℚ × ℚ),
          (List.finRange 4).foldl (fun (a, b) i => let (x, y) := g i; (a + x, b + y)) ((0 : ℚ), (0 : ℚ)) =
          ((g 0).1 + (g 1).1 + (g 2).1 + (g 3).1, (g 0).2 + (g 1).2 + (g 2).2 + (g 3).2) := by
        intro g
        change ((((0 + (g 0).1) + (g 1).1) + (g 2).1) + (g 3).1,
                (((0 + (g 0).2) + (g 1).2) + (g 2).2) + (g 3).2) = _
        simp only [zero_add]
      dsimp only
      rw [hfold4 (fun f => tetFaceWorkPairQ cert.nodes cert.tets[t] f)]
      simp only [Fin.sum_univ_four]
      constructor
      · push_cast; linarith [h0.1, h1.1, h2.1, h3.1]
      · push_cast; linarith [h0.2, h1.2, h2.2, h3.2]
    unfold tetEnergiesStepHybrid3D
    dsimp only at hfaceFold_eq ⊢
    refine ⟨(fixIv_add_sub_sound cert.energyShift heH_half ?_).2.1,
            (fixIv_add_sub_sound cert.energyShift ?_ heHat_half).2.1, heDiff⟩
    · rw [← hbWork_eq, ← hfaceFold_eq.1, ← Rat.cast_add]
      exact fixIv_ofRat_sound cert.energyShift _
    · rw [← hfaceFold_eq.2]
      exact fixIv_ofRat_sound cert.energyShift _
  have htot := foldl_triple_iv_sound_h3 cert.energyShift cert.tets.size
    (tetEnergiesStepHybrid3D cert C_mat S_mat) _ _ _ hstep
  have hU_eq : (∑ t : Fin cert.tets.size,
      ((1 / 2 : ℝ) * tetCompInner (M.tet t) cl.S (M.primalStress cl.C cert.toRealUh t) (M.primalStress cl.C cert.toRealUh t) -
        ((M.tet t).p2VolumeWork (M.body t) (M.tetCornerDisp cert.toRealUh t) (M.tetMidDisp cert.toRealUh t) +
          ∑ f : Fin 4, match M.role t f with
            | .interior _ _ _ _ _ => 0
            | .boundary bcX bcY bcZ =>
              let u0 := cert.toRealUh (M.vIdx t (tetFaceVerts f 0))
              let u1 := cert.toRealUh (M.vIdx t (tetFaceVerts f 1))
              let u2 := cert.toRealUh (M.vIdx t (tetFaceVerts f 2))
              let m0 := cert.toRealUh (M.mIdx t (tetFaceEdge f 0))
              let m1 := cert.toRealUh (M.mIdx t (tetFaceEdge f 1))
              let m2 := cert.toRealUh (M.mIdx t (tetFaceEdge f 2))
              faceNeumannCompWork3DP2 bcX (u0 0) (u1 0) (u2 0) (m0 0) (m1 0) (m2 0) +
              faceNeumannCompWork3DP2 bcY (u0 1) (u1 1) (u2 1) (m0 1) (m1 1) (m2 1) +
              faceNeumannCompWork3DP2 bcZ (u0 2) (u1 2) (u2 2) (m0 2) (m1 2) (m2 2)))) =
      (1 / 2 : ℝ) * mesh3DP2CompInner M cl.S (M.primalStress cl.C cert.toRealUh) (M.primalStress cl.C cert.toRealUh) -
        mesh3DP2ExternalWork M cert.toRealUh := by
    unfold mesh3DP2CompInner mesh3DCompInner mesh3DP2ExternalWork
    rw [Finset.sum_sub_distrib, ← Finset.mul_sum]
    congr 1; apply Finset.sum_congr rfl; intro t _; congr 1
    apply Finset.sum_congr rfl; intro f _; cases M.role t f <;> rfl
  have hL_eq : (∑ t : Fin cert.tets.size,
      ((∑ f : Fin 4, match M.role t f with
          | .interior _ _ _ _ _ => 0
          | .boundary bcX bcY bcZ =>
            let ν := (M.tet t).faceNormal f
            let t0 := stressTraction3D (cert.toRealSigHat t (tetFaceVerts f 0)) ν
            let t1 := stressTraction3D (cert.toRealSigHat t (tetFaceVerts f 1)) ν
            let t2 := stressTraction3D (cert.toRealSigHat t (tetFaceVerts f 2)) ν
            let u0 := M.uBar (M.vIdx t (tetFaceVerts f 0))
            let u1 := M.uBar (M.vIdx t (tetFaceVerts f 1))
            let u2 := M.uBar (M.vIdx t (tetFaceVerts f 2))
            let m0 := M.uBar (M.mIdx t (tetFaceEdge f 0))
            let m1 := M.uBar (M.mIdx t (tetFaceEdge f 1))
            let m2 := M.uBar (M.mIdx t (tetFaceEdge f 2))
            faceDirichletCompWork3DP2 bcX (t0 0) (t1 0) (t2 0) (u0 0) (u1 0) (u2 0) (m0 0) (m1 0) (m2 0) +
            faceDirichletCompWork3DP2 bcY (t0 1) (t1 1) (t2 1) (u0 1) (u1 1) (u2 1) (m0 1) (m1 1) (m2 1) +
            faceDirichletCompWork3DP2 bcZ (t0 2) (t1 2) (t2 2) (u0 2) (u1 2) (u2 2) (m0 2) (m1 2) (m2 2)) -
        (1 / 2 : ℝ) * tetCompInner (M.tet t) cl.S (cert.toRealSigHat t) (cert.toRealSigHat t))) =
      mesh3DP2DirichletWork M cert.toRealSigHat M.uBar -
        (1 / 2 : ℝ) * mesh3DP2CompInner M cl.S cert.toRealSigHat cert.toRealSigHat := by
    unfold mesh3DP2DirichletWork mesh3DP2CompInner mesh3DCompInner
    rw [Finset.sum_sub_distrib, ← Finset.mul_sum]
    congr 1; apply Finset.sum_congr rfl; intro t _; apply Finset.sum_congr rfl; intro f _; cases M.role t f <;> rfl
  dsimp only [compEnergiesHybrid3D]
  rw [hU_eq, hL_eq] at htot
  exact htot

/-- Exact field correspondence between a real `HalfFaceRole3D m` and an instance `HalfFaceRoleHybrid3D`. -/
def halfFaceRoleMatches3D {m : Nat} : HalfFaceRole3D m → HalfFaceRoleHybrid3D → Prop
  | .boundary bcX bcY bcZ, .boundary bX bY bZ =>
      bcX = faceCompBCHybrid3DToReal bX ∧
      bcY = faceCompBCHybrid3DToReal bY ∧
      bcZ = faceCompBCHybrid3DToReal bZ
  | .interior mt mf p0 p1 p2, .interior mt' mf' p0' p1' p2' =>
      mt.val = mt' ∧ mf.val = mf' ∧ p0.val = p0' ∧ p1.val = p1' ∧ p2.val = p2'
  | _, _ => False

def tetSpecVIdx (t : TetSpec3DP2) : Fin 4 → Nat
  | ⟨0, _⟩ => t.v0 | ⟨1, _⟩ => t.v1 | ⟨2, _⟩ => t.v2 | ⟨3, _⟩ => t.v3

def tetSpecMIdx (t : TetSpec3DP2) : Fin 6 → Nat
  | ⟨0, _⟩ => t.m0 | ⟨1, _⟩ => t.m1 | ⟨2, _⟩ => t.m2
  | ⟨3, _⟩ => t.m3 | ⟨4, _⟩ => t.m4 | ⟨5, _⟩ => t.m5

def tetSpecRole (t : TetSpec3DP2) : Fin 4 → HalfFaceRoleHybrid3D
  | ⟨0, _⟩ => t.role0 | ⟨1, _⟩ => t.role1 | ⟨2, _⟩ => t.role2 | ⟨3, _⟩ => t.role3

/-- Exact correspondence tying EVERY node coordinate, Dirichlet mask/value, tetrahedral corner/midpoint
connectivity, body force, and face role of `M : TetMesh3DP2 n m` to an independent `FEMInstance3DP2`. -/
def meshMatchesInstance (inst : FEMInstance3DP2) {n m : Nat} (M : TetMesh3DP2 n m) : Prop :=
  ∃ (hn : n = inst.nodes.size) (hm : m = inst.tets.size),
    (∀ (i : Fin n),
      let nd := inst.nodes[i.val]'(hn ▸ i.isLt)
      M.coords i = vec3d (nd.x : ℝ) (nd.y : ℝ) (nd.z : ℝ) ∧
      M.fix i 0 = nd.fixX ∧ M.fix i 1 = nd.fixY ∧ M.fix i 2 = nd.fixZ ∧
      M.uBar i = vec3d (nd.uBarX : ℝ) (nd.uBarY : ℝ) (nd.uBarZ : ℝ)) ∧
    (∀ (t : Fin m),
      let ts := inst.tets[t.val]'(hm ▸ t.isLt)
      (∀ k : Fin 4, (M.vIdx t k).val = tetSpecVIdx ts k) ∧
      (∀ e : Fin 6, (M.mIdx t e).val = tetSpecMIdx ts e) ∧
      M.body t = vec3d (ts.bx : ℝ) (ts.by_ : ℝ) (ts.bz : ℝ) ∧
      (∀ f : Fin 4, halfFaceRoleMatches3D (M.role t f) (tetSpecRole ts f)))

private lemma toRealMesh_matches_toInstance (cert : FEMHybridCert3D)
    (hvalid : ∀ t : Fin cert.tets.size, checkTetValidHybrid3D cert.nodes cert.tets[t] = true)
    (hrole : ∀ (t : Fin cert.tets.size) (f : Fin 4), checkHalfFaceHybrid3D cert t f = true) :
    meshMatchesInstance cert.toInstance (cert.toRealMesh hvalid hrole) := by
  have hn : cert.nodes.size = cert.toInstance.nodes.size := by simp [FEMHybridCert3D.toInstance]
  have hm : cert.tets.size = cert.toInstance.tets.size := by simp [FEMHybridCert3D.toInstance]
  refine ⟨hn, hm, ?_, ?_⟩
  · intro i
    have hnd : cert.toInstance.nodes[i.val]'(hn ▸ i.isLt) =
        { x := cert.nodes[i.val].x, y := cert.nodes[i.val].y, z := cert.nodes[i.val].z,
          fixX := cert.nodes[i.val].fixX, fixY := cert.nodes[i.val].fixY, fixZ := cert.nodes[i.val].fixZ,
          uBarX := cert.nodes[i.val].uBarX, uBarY := cert.nodes[i.val].uBarY, uBarZ := cert.nodes[i.val].uBarZ } :=
      Array.getElem_map ..
    dsimp only [FEMHybridCert3D.toRealMesh, getNodeH3]
    rw [hnd]
    simp only [i.isLt, ↓reduceDIte, and_self]
  · intro t
    have hts : cert.toInstance.tets[t.val]'(hm ▸ t.isLt) =
        { v0 := cert.tets[t.val].v0, v1 := cert.tets[t.val].v1,
          v2 := cert.tets[t.val].v2, v3 := cert.tets[t.val].v3,
          m0 := cert.tets[t.val].m0, m1 := cert.tets[t.val].m1, m2 := cert.tets[t.val].m2,
          m3 := cert.tets[t.val].m3, m4 := cert.tets[t.val].m4, m5 := cert.tets[t.val].m5,
          bx := cert.tets[t.val].bx, by_ := cert.tets[t.val].by_, bz := cert.tets[t.val].bz,
          role0 := cert.tets[t.val].role0, role1 := cert.tets[t.val].role1,
          role2 := cert.tets[t.val].role2, role3 := cert.tets[t.val].role3 } :=
      Array.getElem_map ..
    dsimp only [FEMHybridCert3D.toRealMesh]
    rw [hts]
    refine ⟨?_, ?_, rfl, ?_⟩
    · intro k; fin_cases k <;> rfl
    · intro e; fin_cases e <;> rfl
    · intro f
      have hrf_eq : tetSpecRole
          { v0 := cert.tets[t.val].v0, v1 := cert.tets[t.val].v1,
            v2 := cert.tets[t.val].v2, v3 := cert.tets[t.val].v3,
            m0 := cert.tets[t.val].m0, m1 := cert.tets[t.val].m1, m2 := cert.tets[t.val].m2,
            m3 := cert.tets[t.val].m3, m4 := cert.tets[t.val].m4, m5 := cert.tets[t.val].m5,
            bx := cert.tets[t.val].bx, by_ := cert.tets[t.val].by_, bz := cert.tets[t.val].bz,
            role0 := cert.tets[t.val].role0, role1 := cert.tets[t.val].role1,
            role2 := cert.tets[t.val].role2, role3 := cert.tets[t.val].role3 } f =
          tetRoleH3 cert.tets[t] f := by
        fin_cases f <;> rfl
      rw [hrf_eq]
      split
      · rename_i bX bY bZ hr
        conv_rhs => rw [hr]
        exact ⟨rfl, rfl, rfl⟩
      · rename_i mt mf p0 p1 p2 hr
        conv_rhs => rw [hr]
        exact ⟨rfl, rfl, rfl, rfl, rfl⟩

/-- Soundness of `checkHomogeneousDirichletHybrid3D`: when true, every fixed nodal component
of the constructed real 3D $P_2$ mesh has zero prescribed displacement `uBar = 0` (note: vacuously
true on pure-Neumann meshes with zero fixed DOFs). -/
lemma checkHomogeneousDirichletHybrid3D_sound (cert : FEMHybridCert3D)
    (hvalid : ∀ t : Fin cert.tets.size, checkTetValidHybrid3D cert.nodes cert.tets[t] = true)
    (hrole : ∀ (t : Fin cert.tets.size) (f : Fin 4), checkHalfFaceHybrid3D cert t f = true)
    (hhom : checkHomogeneousDirichletHybrid3D cert.nodes = true) :
    (cert.toRealMesh hvalid hrole).HomogeneousDirichlet := by
  intro i c hfix
  unfold checkHomogeneousDirichletHybrid3D at hhom
  simp only [List.all_eq_true, Bool.and_eq_true] at hhom
  have hi := hhom i (List.mem_finRange i)
  dsimp only [TetMesh3DP2.toP1, FEMHybridCert3D.toRealMesh] at hfix ⊢
  simp only [getNodeH3, i.isLt, ↓reduceDIte] at hfix ⊢
  fin_cases c
  · have h1 := hi.1.1
    change (if (cert.nodes[i.val]'i.isLt).fixX then decide ((cert.nodes[i.val]'i.isLt).uBarX = 0) else true) = true at h1
    simp only [hfix, ↓reduceIte, decide_eq_true_eq] at h1
    simp only [vec3d, h1, Rat.cast_zero]
  · have h1 := hi.1.2
    change (if (cert.nodes[i.val]'i.isLt).fixY then decide ((cert.nodes[i.val]'i.isLt).uBarY = 0) else true) = true at h1
    simp only [hfix, ↓reduceIte, decide_eq_true_eq] at h1
    simp only [vec3d, h1, Rat.cast_zero]
  · have h1 := hi.2
    change (if (cert.nodes[i.val]'i.isLt).fixZ then decide ((cert.nodes[i.val]'i.isLt).uBarZ = 0) else true) = true at h1
    simp only [hfix, ↓reduceIte, decide_eq_true_eq] at h1
    simp only [vec3d, h1, Rat.cast_zero]

set_option maxHeartbeats 1200000 in
/-- **Theorem 8.3 (`checkFEM3DP2Hybrid_sound`):**
Full end-to-end kernel soundness of `checkFEM3DP2Hybrid` (strictly zero equilibrium & jump
tolerances by construction, zero Korn constants): when `checkFEM3DP2Hybrid cert = true`, the
certificate constructs an exact `ComplianceLDLT3D` and positively oriented 3D $P_2$ `TetMesh3DP2`
satisfying `KinAdmissible`, exact `Mesh3DP2Equilibrated`, strict manifold `ValidFaceIncidence3DP2`,
AND rigorous outward-rounded real energy bounds bridging directly into
`mesh3d_p2_prager_synge_continuum_certification` for any ambient 3D continuum elasticity model! -/
theorem checkFEM3DP2Hybrid_sound (cert : FEMHybridCert3D)
    (hok : checkFEM3DP2Hybrid cert = true) :
    ∃ (cl : ComplianceLDLT3D) (M : TetMesh3DP2 cert.nodes.size cert.tets.size),
      (∀ i j : Fin 6, cl.S i j = (getRat2 cert.compliance.S i.val j.val : ℝ)) ∧
      (∀ i j : Fin 6, cl.C i j = (getRat2 cert.compliance.C i.val j.val : ℝ)) ∧
      meshMatchesInstance cert.toInstance M ∧
      M.KinAdmissible cert.toRealUh ∧
      Mesh3DP2Equilibrated M cert.toRealSigHat ∧
      ValidFaceIncidence3DP2 M ∧
      (checkHomogeneousDirichletHybrid3D cert.nodes = true → M.HomogeneousDirichlet) ∧
      ((cert.claimedLDual : ℝ) ≤
        mesh3DP2DirichletWork M cert.toRealSigHat M.uBar -
          (1 / 2 : ℝ) * mesh3DP2CompInner M cl.S cert.toRealSigHat cert.toRealSigHat) ∧
      ((1 / 2 : ℝ) * mesh3DP2CompInner M cl.S (M.primalStress cl.C cert.toRealUh) (M.primalStress cl.C cert.toRealUh) -
        mesh3DP2ExternalWork M cert.toRealUh ≤ (cert.claimedUPrimal : ℝ)) ∧
      (mesh3DP2CompInner M cl.S (M.primalStress cl.C cert.toRealUh - cert.toRealSigHat)
        (M.primalStress cl.C cert.toRealUh - cert.toRealSigHat) ≤ (cert.claimedErrorSq : ℝ)) ∧
      (∀ {E : Type*} [AddCommGroup E] [Module ℝ E]
         (mod : ContinuumElasticityModel3DP2 M cl cert.toRealUh cert.toRealSigHat E),
         let Pi_star := (1 / 2 : ℝ) * mod.cs.normSq mod.σstar - mod.L_star
         (cert.claimedLDual : ℝ) ≤ Pi_star ∧
         Pi_star ≤ (cert.claimedUPrimal : ℝ) ∧
         mod.cs.normSq (mod.σstar - mod.ι (M.primalStress cl.C cert.toRealUh)) ≤ (cert.claimedErrorSq : ℝ) ∧
         mod.cs.normSq (mod.σstar - mod.ι cert.toRealSigHat) ≤ (cert.claimedErrorSq : ℝ)) := by
  have hparts :
      (checkCompliance3DRat cert.compliance = true ∧
       (∀ t : Fin cert.tets.size, checkTetValidHybrid3D cert.nodes cert.tets[t] = true) ∧
       checkKinAdmissibleHybrid3D cert.nodes = true ∧
       (∀ t : Fin cert.tets.size, checkTetEquilHybrid3D cert.nodes cert.tets[t] = true) ∧
       (∀ (t : Fin cert.tets.size) (f : Fin 4), checkHalfFaceHybrid3D cert t f = true) ∧
       checkValidFaceIncidenceHybrid3D cert = true) ∧
      (cert.claimedLDual ≤ scaleRat cert.energyShift (compEnergiesHybrid3D cert).2.1.lo ∧
       scaleRat cert.energyShift (compEnergiesHybrid3D cert).1.hi ≤ cert.claimedUPrimal ∧
       scaleRat cert.energyShift (compEnergiesHybrid3D cert).2.2.hi ≤ cert.claimedErrorSq) := by
    unfold checkFEM3DP2Hybrid checkFEM3DP2HybridResult at hok
    dsimp only at hok
    split at hok
    · rename_i hpre
      split at hok
      · rename_i hpost
        simp only [Bool.and_eq_true, List.all_eq_true, decide_eq_true_eq] at hpre hpost
        rcases hpre with ⟨⟨⟨⟨⟨h1, h2⟩, h3⟩, h4⟩, h5⟩, h6⟩
        rcases hpost with ⟨⟨h7, h8⟩, h9⟩
        exact ⟨⟨h1, fun t => h2 t (List.mem_finRange t), h3, fun t => h4 t (List.mem_finRange t),
                fun t f => h5 t (List.mem_finRange t) f (List.mem_finRange f), h6⟩, ⟨h7, h8, h9⟩⟩
      · simp at hok
    · simp at hok
  rcases hparts with ⟨⟨hcomp, hvalid, hkin, hequil, hrole, hinc⟩, ⟨hL_chk, hU_chk, hE_chk⟩⟩
  rcases checkCompliance3DRat_sound cert.compliance hcomp with ⟨cl, hS, hC⟩
  let M := cert.toRealMesh hvalid hrole
  have hV6_eq : ∀ t : Fin cert.tets.size,
      (M.tet t).sixVol = (tetSixVolQ cert.nodes cert.tets[t] : ℝ) := by
    intro t
    unfold TetMesh3DP2.tet TetMesh3DP2.toP1 TetMesh3D.tet TetGeom.sixVol dot3D cross3D
      tetSixVolQ dot3Q cross3Q sub3Q nodeCoordQ3
    dsimp only [M, FEMHybridCert3D.toRealMesh, Pi.sub_apply, tetVIdxH3, vec3d]
    push_cast; ring
  have hfn_eq : ∀ (t : Fin cert.tets.size) (f : Fin 4) (c : Fin 3),
      (M.tet t).faceNormal f c = (vec3DQGet (tetFaceNormalQ cert.nodes cert.tets[t] f) c : ℝ) := by
    intro t f c
    unfold TetMesh3DP2.tet TetMesh3DP2.toP1 TetMesh3D.tet TetGeom.faceNormal cross3D
      tetFaceNormalQ cross3Q sub3Q nodeCoordQ3
    dsimp only [M, FEMHybridCert3D.toRealMesh, Pi.sub_apply]
    fin_cases c <;> simp only [vec3d, vec3DQGet] <;> push_cast <;> ring
  have htr_eq : ∀ (t : Fin cert.tets.size) (f j : Fin 4) (c : Fin 3),
      stressTraction3D (cert.toRealSigHat t j) ((M.tet t).faceNormal f) c =
        (vec3DQGet (stressTractionQ3 (tetSigH3 cert.tets[t] j) (tetFaceNormalQ cert.nodes cert.tets[t] f)) c : ℝ) := by
    intro t f j c
    unfold stressTraction3D stressTractionQ3 FEMHybridCert3D.toRealSigHat
    rw [hfn_eq t f 0, hfn_eq t f 1, hfn_eq t f 2]
    fin_cases c <;> simp only [vec3d, vec3DQGet, voigt6QGet] <;> push_cast <;> ring
  have hkinReal : M.KinAdmissible cert.toRealUh := by
    intro i c hfix
    unfold checkKinAdmissibleHybrid3D at hkin
    simp only [List.all_eq_true, Bool.and_eq_true] at hkin
    have hi := hkin i (List.mem_finRange i)
    dsimp only [M, TetMesh3DP2.toP1, FEMHybridCert3D.toRealMesh, FEMHybridCert3D.toRealUh] at hfix ⊢
    simp only [getNodeH3, i.isLt, ↓reduceDIte] at hfix ⊢
    fin_cases c
    · have h1 := hi.1.1
      change (if (cert.nodes[i.val]'i.isLt).fixX then decide ((cert.nodes[i.val]'i.isLt).uhX = (cert.nodes[i.val]'i.isLt).uBarX) else true) = true at h1
      simp only [hfix, ↓reduceIte, decide_eq_true_eq] at h1
      simp only [vec3d, h1]
    · have h1 := hi.1.2
      change (if (cert.nodes[i.val]'i.isLt).fixY then decide ((cert.nodes[i.val]'i.isLt).uhY = (cert.nodes[i.val]'i.isLt).uBarY) else true) = true at h1
      simp only [hfix, ↓reduceIte, decide_eq_true_eq] at h1
      simp only [vec3d, h1]
    · have h1 := hi.2
      change (if (cert.nodes[i.val]'i.isLt).fixZ then decide ((cert.nodes[i.val]'i.isLt).uhZ = (cert.nodes[i.val]'i.isLt).uBarZ) else true) = true at h1
      simp only [hfix, ↓reduceIte, decide_eq_true_eq] at h1
      simp only [vec3d, h1]
  have heqReal : Mesh3DP2Equilibrated M cert.toRealSigHat := by
    refine ⟨?_, ?_, ?_⟩
    · intro t c
      have heqt := hequil t
      unfold checkTetEquilHybrid3D at heqt
      simp only [Bool.and_eq_true, decide_eq_true_eq] at heqt
      have hV6ne : (M.tet t).sixVol ≠ 0 := ne_of_gt (M.vol_pos t)
      have hdiv_tr : (M.toP1.tet t).affineDiv (cert.toRealSigHat t) c =
          -(∑ i : Fin 4, stressTraction3D (cert.toRealSigHat t i) ((M.tet t).faceNormal i) c) / (M.tet t).sixVol := by
        unfold TetGeom.affineDiv TetGeom.gradLambda stressTraction3D TetMesh3DP2.tet
        fin_cases c <;> simp only [vec3d, Fin.sum_univ_four] <;> ring
      rw [hdiv_tr]
      simp only [Fin.sum_univ_four]
      rw [htr_eq t 0 0 c, htr_eq t 1 1 c, htr_eq t 2 2 c, htr_eq t 3 3 c, hV6_eq t]
      have hV6q_ne : (tetSixVolQ cert.nodes cert.tets[t] : ℝ) ≠ 0 := by rwa [← hV6_eq t]
      dsimp only [M, TetMesh3DP2.toP1, FEMHybridCert3D.toRealMesh, tetSigH3]
      fin_cases c
      · have hR : ((stressTractionQ3 cert.tets[t].sig0 (tetFaceNormalQ cert.nodes cert.tets[t] 0)).1 : ℝ) +
            ((stressTractionQ3 cert.tets[t].sig1 (tetFaceNormalQ cert.nodes cert.tets[t] 1)).1 : ℝ) +
            ((stressTractionQ3 cert.tets[t].sig2 (tetFaceNormalQ cert.nodes cert.tets[t] 2)).1 : ℝ) +
            ((stressTractionQ3 cert.tets[t].sig3 (tetFaceNormalQ cert.nodes cert.tets[t] 3)).1 : ℝ) =
            (tetSixVolQ cert.nodes cert.tets[t] : ℝ) * (cert.tets[t].bx : ℝ) := by exact_mod_cast heqt.1.1
        simp only [vec3d, vec3DQGet]; field_simp [hV6q_ne]; linarith
      · have hR : ((stressTractionQ3 cert.tets[t].sig0 (tetFaceNormalQ cert.nodes cert.tets[t] 0)).2.1 : ℝ) +
            ((stressTractionQ3 cert.tets[t].sig1 (tetFaceNormalQ cert.nodes cert.tets[t] 1)).2.1 : ℝ) +
            ((stressTractionQ3 cert.tets[t].sig2 (tetFaceNormalQ cert.nodes cert.tets[t] 2)).2.1 : ℝ) +
            ((stressTractionQ3 cert.tets[t].sig3 (tetFaceNormalQ cert.nodes cert.tets[t] 3)).2.1 : ℝ) =
            (tetSixVolQ cert.nodes cert.tets[t] : ℝ) * (cert.tets[t].by_ : ℝ) := by exact_mod_cast heqt.1.2
        simp only [vec3d, vec3DQGet]; field_simp [hV6q_ne]; linarith
      · have hR : ((stressTractionQ3 cert.tets[t].sig0 (tetFaceNormalQ cert.nodes cert.tets[t] 0)).2.2 : ℝ) +
            ((stressTractionQ3 cert.tets[t].sig1 (tetFaceNormalQ cert.nodes cert.tets[t] 1)).2.2 : ℝ) +
            ((stressTractionQ3 cert.tets[t].sig2 (tetFaceNormalQ cert.nodes cert.tets[t] 2)).2.2 : ℝ) +
            ((stressTractionQ3 cert.tets[t].sig3 (tetFaceNormalQ cert.nodes cert.tets[t] 3)).2.2 : ℝ) =
            (tetSixVolQ cert.nodes cert.tets[t] : ℝ) * (cert.tets[t].bz : ℝ) := by exact_mod_cast heqt.2
        simp only [vec3d, vec3DQGet]; field_simp [hV6q_ne]; linarith
    · intro t f t' f' p0 p1 p2 hrole_eq
      have hrf := hrole t f
      dsimp only [M, TetMesh3DP2.toP1, FEMHybridCert3D.toRealMesh] at hrole_eq
      split at hrole_eq
      · cases hrole_eq
      · rename_i mt mf q0 q1 q2 hr
        have ht' : mt = t'.val := by cases hrole_eq; rfl
        have hf' : mf = f'.val := by cases hrole_eq; rfl
        have hq0 : q0 = p0.val := by cases hrole_eq; rfl
        have hq1 : q1 = p1.val := by cases hrole_eq; rfl
        have hq2 : q2 = p2.val := by cases hrole_eq; rfl
        subst ht'; subst hf'; subst hq0; subst hq1; subst hq2
        unfold checkHalfFaceHybrid3D at hrf; dsimp only at hrf; rw [hr] at hrf
        simp only [t'.isLt, f'.isLt, p0.isLt, p1.isLt, p2.isLt, ↓reduceDIte, Fin.eta] at hrf
        split at hrf
        · rename_i mt2 mf2 r0 r1 r2 hr'
          simp only [Bool.and_eq_true, decide_eq_true_eq] at hrf
          rcases hrf with ⟨⟨⟨⟨⟨⟨⟨⟨⟨⟨⟨⟨⟨⟨⟨⟨⟨_, _⟩, _⟩, _⟩, _⟩, _⟩, _⟩, _⟩, _⟩, hw0x⟩, hw0y⟩, hw0z⟩, hw1x⟩, hw1y⟩, hw1z⟩, hw2x⟩, hw2y⟩, hw2z⟩
          refine ⟨?_, ?_, ?_⟩
          · intro c; change stressTraction3D (cert.toRealSigHat t (tetFaceVerts f 0)) ((M.tet t).faceNormal f) c +
              stressTraction3D (cert.toRealSigHat t' (tetFaceVerts f' p0)) ((M.tet t').faceNormal f') c = 0
            rw [htr_eq t f _ c, htr_eq t' f' _ c]
            fin_cases c <;> simp only [vec3DQGet]
            · exact_mod_cast hw0x
            · exact_mod_cast hw0y
            · exact_mod_cast hw0z
          · intro c; change stressTraction3D (cert.toRealSigHat t (tetFaceVerts f 1)) ((M.tet t).faceNormal f) c +
              stressTraction3D (cert.toRealSigHat t' (tetFaceVerts f' p1)) ((M.tet t').faceNormal f') c = 0
            rw [htr_eq t f _ c, htr_eq t' f' _ c]
            fin_cases c <;> simp only [vec3DQGet]
            · exact_mod_cast hw1x
            · exact_mod_cast hw1y
            · exact_mod_cast hw1z
          · intro c; change stressTraction3D (cert.toRealSigHat t (tetFaceVerts f 2)) ((M.tet t).faceNormal f) c +
              stressTraction3D (cert.toRealSigHat t' (tetFaceVerts f' p2)) ((M.tet t').faceNormal f') c = 0
            rw [htr_eq t f _ c, htr_eq t' f' _ c]
            fin_cases c <;> simp only [vec3DQGet]
            · exact_mod_cast hw2x
            · exact_mod_cast hw2y
            · exact_mod_cast hw2z
        · simp at hrf
    · intro t f bcX bcY bcZ hrole_eq
      have hrf := hrole t f
      dsimp only [M, TetMesh3DP2.toP1, FEMHybridCert3D.toRealMesh] at hrole_eq
      split at hrole_eq
      · rename_i bX bY bZ hr
        cases hrole_eq
        unfold checkHalfFaceHybrid3D at hrf; dsimp only at hrf; rw [hr] at hrf
        simp only [Bool.and_eq_true] at hrf
        refine ⟨?_, ?_, ?_⟩
        · intro w0 w1 w2 hx; cases bX with
          | dirichlet => simp [faceCompBCHybrid3DToReal] at hx
          | neumann u0 u1 u2 =>
            simp only [faceCompBCHybrid3DToReal, FaceCompBC3D.neumann.injEq] at hx
            rcases hx with ⟨rfl, rfl, rfl⟩
            have hok := hrf.1.1; simp only [Bool.and_eq_true, decide_eq_true_eq] at hok
            change stressTraction3D (cert.toRealSigHat t (tetFaceVerts f 0)) ((M.tet t).faceNormal f) 0 = (u0 : ℝ) ∧
                   stressTraction3D (cert.toRealSigHat t (tetFaceVerts f 1)) ((M.tet t).faceNormal f) 0 = (u1 : ℝ) ∧
                   stressTraction3D (cert.toRealSigHat t (tetFaceVerts f 2)) ((M.tet t).faceNormal f) 0 = (u2 : ℝ)
            rw [htr_eq t f _ 0, htr_eq t f _ 0, htr_eq t f _ 0]
            simp only [vec3DQGet]
            exact ⟨by exact_mod_cast hok.1.1, by exact_mod_cast hok.1.2, by exact_mod_cast hok.2⟩
        · intro w0 w1 w2 hy; cases bY with
          | dirichlet => simp [faceCompBCHybrid3DToReal] at hy
          | neumann u0 u1 u2 =>
            simp only [faceCompBCHybrid3DToReal, FaceCompBC3D.neumann.injEq] at hy
            rcases hy with ⟨rfl, rfl, rfl⟩
            have hok := hrf.1.2; simp only [Bool.and_eq_true, decide_eq_true_eq] at hok
            change stressTraction3D (cert.toRealSigHat t (tetFaceVerts f 0)) ((M.tet t).faceNormal f) 1 = (u0 : ℝ) ∧
                   stressTraction3D (cert.toRealSigHat t (tetFaceVerts f 1)) ((M.tet t).faceNormal f) 1 = (u1 : ℝ) ∧
                   stressTraction3D (cert.toRealSigHat t (tetFaceVerts f 2)) ((M.tet t).faceNormal f) 1 = (u2 : ℝ)
            rw [htr_eq t f _ 1, htr_eq t f _ 1, htr_eq t f _ 1]
            simp only [vec3DQGet]
            exact ⟨by exact_mod_cast hok.1.1, by exact_mod_cast hok.1.2, by exact_mod_cast hok.2⟩
        · intro w0 w1 w2 hz; cases bZ with
          | dirichlet => simp [faceCompBCHybrid3DToReal] at hz
          | neumann u0 u1 u2 =>
            simp only [faceCompBCHybrid3DToReal, FaceCompBC3D.neumann.injEq] at hz
            rcases hz with ⟨rfl, rfl, rfl⟩
            have hok := hrf.2; simp only [Bool.and_eq_true, decide_eq_true_eq] at hok
            change stressTraction3D (cert.toRealSigHat t (tetFaceVerts f 0)) ((M.tet t).faceNormal f) 2 = (u0 : ℝ) ∧
                   stressTraction3D (cert.toRealSigHat t (tetFaceVerts f 1)) ((M.tet t).faceNormal f) 2 = (u1 : ℝ) ∧
                   stressTraction3D (cert.toRealSigHat t (tetFaceVerts f 2)) ((M.tet t).faceNormal f) 2 = (u2 : ℝ)
            rw [htr_eq t f _ 2, htr_eq t f _ 2, htr_eq t f _ 2]
            simp only [vec3DQGet]
            exact ⟨by exact_mod_cast hok.1.1, by exact_mod_cast hok.1.2, by exact_mod_cast hok.2⟩
      · cases hrole_eq
  have hincReal := checkValidFaceIncidenceHybrid3D_sound cert hvalid hrole hinc
  have henerg := compEnergiesHybrid3D_sound cert cl hS hC hvalid hrole
  have hL_le : (cert.claimedLDual : ℝ) ≤
      mesh3DP2DirichletWork M cert.toRealSigHat M.uBar -
        (1 / 2 : ℝ) * mesh3DP2CompInner M cl.S cert.toRealSigHat cert.toRealSigHat := by
    have h1 : (cert.claimedLDual : ℝ) ≤ ((scaleRat cert.energyShift (compEnergiesHybrid3D cert).2.1.lo : ℚ) : ℝ) := by
      exact_mod_cast hL_chk
    rw [scaleRat_cast] at h1
    exact le_trans h1 henerg.2.1.1
  have hU_le : (1 / 2 : ℝ) * mesh3DP2CompInner M cl.S (M.primalStress cl.C cert.toRealUh) (M.primalStress cl.C cert.toRealUh) -
      mesh3DP2ExternalWork M cert.toRealUh ≤ (cert.claimedUPrimal : ℝ) := by
    have h1 : ((scaleRat cert.energyShift (compEnergiesHybrid3D cert).1.hi : ℚ) : ℝ) ≤ (cert.claimedUPrimal : ℝ) := by
      exact_mod_cast hU_chk
    rw [scaleRat_cast] at h1
    exact le_trans henerg.1.2 h1
  have hE_le : mesh3DP2CompInner M cl.S (M.primalStress cl.C cert.toRealUh - cert.toRealSigHat)
      (M.primalStress cl.C cert.toRealUh - cert.toRealSigHat) ≤ (cert.claimedErrorSq : ℝ) := by
    have h1 : ((scaleRat cert.energyShift (compEnergiesHybrid3D cert).2.2.hi : ℚ) : ℝ) ≤ (cert.claimedErrorSq : ℝ) := by
      exact_mod_cast hE_chk
    rw [scaleRat_cast] at h1
    exact le_trans henerg.2.2.2 h1
  refine ⟨cl, M, hS, hC, toRealMesh_matches_toInstance cert hvalid hrole, hkinReal, heqReal, hincReal,
    checkHomogeneousDirichletHybrid3D_sound cert hvalid hrole, hL_le, hU_le, hE_le, ?_⟩
  intro E _ _ mod
  have hps := mesh3d_p2_prager_synge_continuum_certification M cl cert.toRealUh cert.toRealSigHat hkinReal heqReal mod
  exact ⟨le_trans hL_le hps.2.2.2.2.1, le_trans hps.2.2.2.2.2.1 hU_le,
         le_trans hps.2.2.1 hE_le, le_trans hps.2.2.2.1 hE_le⟩

/-- **Theorem 8.4 (`checkFEM3DP2WithInstance_sound`):**
Instance-bound end-to-end soundness: accepting `(inst, cert)` certifies PROPOSITIONAL equality
`cert.toInstance = inst`, exact compliance material entries matching `inst.compliance`,
`meshMatchesInstance inst M` tying EVERY node coordinate, Dirichlet BC, corner/midpoint index,
body force, and face role of `M` directly to `inst`, `HomogeneousDirichlet` whenever
`checkHomogeneousDirichletHybrid3D` holds, AND all exact 3D $P_2$ Prager–Synge continuum bounds. -/
theorem checkFEM3DP2WithInstance_sound (inst : FEMInstance3DP2) (cert : FEMHybridCert3D)
    (hok : checkFEM3DP2WithInstance inst cert = true) :
    cert.toInstance = inst ∧
    ∃ (cl : ComplianceLDLT3D) (M : TetMesh3DP2 cert.nodes.size cert.tets.size),
      (∀ i j : Fin 6, cl.S i j = (getRat2 inst.compliance.S i.val j.val : ℝ)) ∧
      (∀ i j : Fin 6, cl.C i j = (getRat2 inst.compliance.C i.val j.val : ℝ)) ∧
      meshMatchesInstance inst M ∧
      M.KinAdmissible cert.toRealUh ∧
      Mesh3DP2Equilibrated M cert.toRealSigHat ∧
      ValidFaceIncidence3DP2 M ∧
      (checkHomogeneousDirichletHybrid3D cert.nodes = true → M.HomogeneousDirichlet) ∧
      ((cert.claimedLDual : ℝ) ≤
        mesh3DP2DirichletWork M cert.toRealSigHat M.uBar -
          (1 / 2 : ℝ) * mesh3DP2CompInner M cl.S cert.toRealSigHat cert.toRealSigHat) ∧
      ((1 / 2 : ℝ) * mesh3DP2CompInner M cl.S (M.primalStress cl.C cert.toRealUh) (M.primalStress cl.C cert.toRealUh) -
        mesh3DP2ExternalWork M cert.toRealUh ≤ (cert.claimedUPrimal : ℝ)) ∧
      (mesh3DP2CompInner M cl.S (M.primalStress cl.C cert.toRealUh - cert.toRealSigHat)
        (M.primalStress cl.C cert.toRealUh - cert.toRealSigHat) ≤ (cert.claimedErrorSq : ℝ)) ∧
      (∀ {E : Type*} [AddCommGroup E] [Module ℝ E]
         (mod : ContinuumElasticityModel3DP2 M cl cert.toRealUh cert.toRealSigHat E),
         let Pi_star := (1 / 2 : ℝ) * mod.cs.normSq mod.σstar - mod.L_star
         (cert.claimedLDual : ℝ) ≤ Pi_star ∧
         Pi_star ≤ (cert.claimedUPrimal : ℝ) ∧
         mod.cs.normSq (mod.σstar - mod.ι (M.primalStress cl.C cert.toRealUh)) ≤ (cert.claimedErrorSq : ℝ) ∧
         mod.cs.normSq (mod.σstar - mod.ι cert.toRealSigHat) ≤ (cert.claimedErrorSq : ℝ)) := by
  unfold checkFEM3DP2WithInstance at hok
  simp only [Bool.and_eq_true, beq_iff_eq] at hok
  rcases hok with ⟨hinst, hhyb⟩
  have hcomp_eq : cert.compliance = inst.compliance := by
    have := congrArg FEMInstance3DP2.compliance hinst
    simpa [FEMHybridCert3D.toInstance] using this
  rcases checkFEM3DP2Hybrid_sound cert hhyb with ⟨cl, M, hS, hC, hmatch, hkin, heq, hinc, hhom_imp, hL, hU, hE, hmod⟩
  refine ⟨hinst, cl, M, ?_, ?_, hinst ▸ hmatch, hkin, heq, hinc, hhom_imp, hL, hU, hE, hmod⟩
  · intro i j; rw [hS i j, hcomp_eq]
  · intro i j; rw [hC i j, hcomp_eq]

end ContinuumFEM
