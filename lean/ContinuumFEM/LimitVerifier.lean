import ContinuumFEM.ContinuumLimitAnalysis
import ContinuumFEM.RatVerifier
import ContinuumFEM.HybridVerifier3D

/-!
# Zero-Tolerance Exact-`ℚ` 2D & 3D Continuum Static Limit Analysis Verifier (`certchecklimit`)

This module implements the computable, strictly zero-tolerance exact-`ℚ` certificate verifiers
for 2D (`LimitCert2DRat`, `LimitInstance2DRat`) and 3D (`LimitCert3DRat`, `LimitInstance3DRat`)
continuum static limit analysis, bridging accepted certificates directly into `ContinuumLimitAnalysis`
(`MeshEquilibrated` in 2D, `Mesh3DEquilibrated` in 3D, pointwise continuum yield admissibility via
vertex-to-simplex convexity, codimension-1 edge/face incidence by node ID, and propositional
independent-instance binding `--instance`).

Zero equilibrium tolerances, zero jump tolerances, zero yield tolerances, and zero `Real.sqrt`!
-/

namespace ContinuumFEM

open scoped BigOperators

/-! ============================================================================
    PART I: 2D TRIANGULAR CONTINUUM STATIC LIMIT VERIFIER (EXACT `ℚ`)
    ============================================================================ -/

/-- Exact rational 2D yield model specification:
- `vonMises2D kSq`: `(σ_xx - σ_yy)² + 4 σ_xy² ≤ 4 kSq` (`kSq = Y²/3` for plane-strain von Mises,
  `kSq = c²` for Tresca);
- `mohrCoulomb2D twoCCosPhi sinPhi`: `0 ≤ twoCCosPhi - (σ_xx + σ_yy) sinPhi` AND
  `(σ_xx - σ_yy)² + 4 σ_xy² ≤ (twoCCosPhi - (σ_xx + σ_yy) sinPhi)²`. -/
inductive YieldModel2DRat
  | vonMises2D (kSq : ℚ)
  | mohrCoulomb2D (twoCCosPhi sinPhi : ℚ)
  deriving Repr, DecidableEq

/-- Real convex yield set induced by `YieldModel2DRat`. -/
def YieldModel2DRat.toRealSet : YieldModel2DRat → Set Vec3
  | .vonMises2D kSq => { σ : Vec3 | yield2DVonMises (kSq : ℝ) σ }
  | .mohrCoulomb2D c2 s => { σ : Vec3 | yield2DMohrCoulomb (c2 : ℝ) (s : ℝ) σ }

lemma YieldModel2DRat.toRealSet_convex (ym : YieldModel2DRat) : Convex ℝ ym.toRealSet := by
  cases ym with
  | vonMises2D kSq => exact yield2DVonMises_convex (kSq : ℝ)
  | mohrCoulomb2D c2 s => exact yield2DMohrCoulomb_convex (c2 : ℝ) (s : ℝ)

def checkYieldModel2DRat : YieldModel2DRat → Bool
  | .vonMises2D kSq => decide ((0 : ℚ) ≤ kSq)
  | .mohrCoulomb2D c2 s =>
    decide ((0 : ℚ) ≤ c2) && decide ((0 : ℚ) ≤ s) && decide (s < (1 : ℚ))

def checkYieldPt2DRat (ym : YieldModel2DRat) (σ : Vec3Rat) : Bool :=
  match ym with
  | .vonMises2D kSq =>
    decide ((σ.1 - σ.2.1) * (σ.1 - σ.2.1) + 4 * σ.2.2 * σ.2.2 ≤ 4 * kSq)
  | .mohrCoulomb2D c2 s =>
    let rhs := c2 - (σ.1 + σ.2.1) * s
    decide ((0 : ℚ) ≤ rhs) &&
    decide ((σ.1 - σ.2.1) * (σ.1 - σ.2.1) + 4 * σ.2.2 * σ.2.2 ≤ rhs * rhs)

lemma checkYieldPt2DRat_sound (ym : YieldModel2DRat) (σ : Vec3Rat)
    (hok : checkYieldPt2DRat ym σ = true) :
    vec3 (σ.1 : ℝ) (σ.2.1 : ℝ) (σ.2.2 : ℝ) ∈ ym.toRealSet := by
  cases ym with
  | vonMises2D kSq =>
    unfold checkYieldPt2DRat at hok
    simp only [decide_eq_true_eq] at hok
    change yield2DVonMises (kSq : ℝ) (vec3 (σ.1 : ℝ) (σ.2.1 : ℝ) (σ.2.2 : ℝ))
    unfold yield2DVonMises vec3
    have hR : (((σ.1 - σ.2.1) * (σ.1 - σ.2.1) + 4 * σ.2.2 * σ.2.2 : ℚ) : ℝ) ≤
        ((4 * kSq : ℚ) : ℝ) := by exact_mod_cast hok
    push_cast at hR
    nlinarith
  | mohrCoulomb2D c2 s =>
    unfold checkYieldPt2DRat at hok
    simp only [Bool.and_eq_true, decide_eq_true_eq] at hok
    change yield2DMohrCoulomb (c2 : ℝ) (s : ℝ) (vec3 (σ.1 : ℝ) (σ.2.1 : ℝ) (σ.2.2 : ℝ))
    unfold yield2DMohrCoulomb vec3
    have h1 : (0 : ℝ) ≤ ((c2 - (σ.1 + σ.2.1) * s : ℚ) : ℝ) := by exact_mod_cast hok.1
    have h2 : (((σ.1 - σ.2.1) * (σ.1 - σ.2.1) + 4 * σ.2.2 * σ.2.2 : ℚ) : ℝ) ≤
        (((c2 - (σ.1 + σ.2.1) * s) * (c2 - (σ.1 + σ.2.1) * s) : ℚ) : ℝ) := by exact_mod_cast hok.2
    push_cast at h1 h2
    exact ⟨by linarith, by nlinarith⟩

structure LimitNode2DRat where
  x : ℚ
  y : ℚ
  fixX : Bool
  fixY : Bool
  deriving Repr, DecidableEq

inductive LimitEdgeBCRat
  | dirichlet
  | neumann (wDeadP wDeadQ wLiveP wLiveQ : ℚ)
  deriving Repr, DecidableEq

def LimitEdgeBCRat.toReal : LimitEdgeBCRat → LimitEdgeCompBC2D
  | .dirichlet => .dirichlet
  | .neumann dP dQ lP lQ => .neumann (dP : ℝ) (dQ : ℝ) (lP : ℝ) (lQ : ℝ)

inductive LimitHalfEdgeRoleRat
  | interior (mateT mateK : Nat)
  | boundary (bcX bcY : LimitEdgeBCRat)
  deriving Repr, DecidableEq

structure LimitTriSpec2DRat where
  v0 : Nat
  v1 : Nat
  v2 : Nat
  m0 : Nat
  m1 : Nat
  m2 : Nat
  bDeadX : ℚ
  bDeadY : ℚ
  bLiveX : ℚ
  bLiveY : ℚ
  role0 : LimitHalfEdgeRoleRat
  role1 : LimitHalfEdgeRoleRat
  role2 : LimitHalfEdgeRoleRat
  deriving Repr, DecidableEq

structure LimitTri2DRat where
  v0 : Nat
  v1 : Nat
  v2 : Nat
  m0 : Nat
  m1 : Nat
  m2 : Nat
  bDeadX : ℚ
  bDeadY : ℚ
  bLiveX : ℚ
  bLiveY : ℚ
  role0 : LimitHalfEdgeRoleRat
  role1 : LimitHalfEdgeRoleRat
  role2 : LimitHalfEdgeRoleRat
  sig0 : Vec3Rat
  sig1 : Vec3Rat
  sig2 : Vec3Rat
  deriving Repr, DecidableEq

structure LimitInstance2DRat where
  yieldModel : YieldModel2DRat
  nodes : Array LimitNode2DRat
  tris : Array LimitTriSpec2DRat
  deriving Repr, DecidableEq

structure LimitCert2DRat where
  yieldModel : YieldModel2DRat
  nodes : Array LimitNode2DRat
  tris : Array LimitTri2DRat
  claimedLam : ℚ
  deriving Repr, DecidableEq

def LimitCert2DRat.toInstance (cert : LimitCert2DRat) : LimitInstance2DRat where
  yieldModel := cert.yieldModel
  nodes := cert.nodes
  tris := cert.tris.map (fun t =>
    { v0 := t.v0, v1 := t.v1, v2 := t.v2, m0 := t.m0, m1 := t.m1, m2 := t.m2,
      bDeadX := t.bDeadX, bDeadY := t.bDeadY, bLiveX := t.bLiveX, bLiveY := t.bLiveY,
      role0 := t.role0, role1 := t.role1, role2 := t.role2 })

def getLimitNode2D (nodes : Array LimitNode2DRat) (i : Nat) : LimitNode2DRat :=
  if h : i < nodes.size then nodes[i] else { x := 0, y := 0, fixX := false, fixY := false }

def limTriVIdx (t : LimitTri2DRat) : Fin 3 → Nat
  | ⟨0, _⟩ => t.v0 | ⟨1, _⟩ => t.v1 | ⟨2, _⟩ => t.v2

def limTriMIdx (t : LimitTri2DRat) : Fin 3 → Nat
  | ⟨0, _⟩ => t.m0 | ⟨1, _⟩ => t.m1 | ⟨2, _⟩ => t.m2

def limTriRole (t : LimitTri2DRat) : Fin 3 → LimitHalfEdgeRoleRat
  | ⟨0, _⟩ => t.role0 | ⟨1, _⟩ => t.role1 | ⟨2, _⟩ => t.role2

def limTriSig (t : LimitTri2DRat) : Fin 3 → Vec3Rat
  | ⟨0, _⟩ => t.sig0 | ⟨1, _⟩ => t.sig1 | ⟨2, _⟩ => t.sig2

def limTriSpecVIdx (t : LimitTriSpec2DRat) : Fin 3 → Nat
  | ⟨0, _⟩ => t.v0 | ⟨1, _⟩ => t.v1 | ⟨2, _⟩ => t.v2

def limTriSpecMIdx (t : LimitTriSpec2DRat) : Fin 3 → Nat
  | ⟨0, _⟩ => t.m0 | ⟨1, _⟩ => t.m1 | ⟨2, _⟩ => t.m2

def limTriSpecRole (t : LimitTriSpec2DRat) : Fin 3 → LimitHalfEdgeRoleRat
  | ⟨0, _⟩ => t.role0 | ⟨1, _⟩ => t.role1 | ⟨2, _⟩ => t.role2

def limDoubleArea2D (nodes : Array LimitNode2DRat) (t : LimitTri2DRat) : ℚ :=
  let p0 := getLimitNode2D nodes t.v0
  let p1 := getLimitNode2D nodes t.v1
  let p2 := getLimitNode2D nodes t.v2
  (p1.x - p0.x) * (p2.y - p0.y) - (p2.x - p0.x) * (p1.y - p0.y)

def limEdgeNormal2D (nodes : Array LimitNode2DRat) (t : LimitTri2DRat) (k : Fin 3) : Vec2Rat :=
  let pP := getLimitNode2D nodes (limTriVIdx t (next3 k))
  let pQ := getLimitNode2D nodes (limTriVIdx t (prev3 k))
  (pQ.y - pP.y, -(pQ.x - pP.x))

def limTraction2D (σ : Vec3Rat) (ν : Vec2Rat) : Vec2Rat :=
  (σ.1 * ν.1 + σ.2.2 * ν.2, σ.2.2 * ν.1 + σ.2.1 * ν.2)

def checkLimitTriValid2D (nodes : Array LimitNode2DRat) (t : LimitTri2DRat) : Bool :=
  decide (t.v0 < nodes.size) && decide (t.v1 < nodes.size) && decide (t.v2 < nodes.size) &&
  decide (t.m0 < nodes.size) && decide (t.m1 < nodes.size) && decide (t.m2 < nodes.size) &&
  decide ((0 : ℚ) < limDoubleArea2D nodes t) &&
  (List.finRange 3).all (fun k =>
    let pM := getLimitNode2D nodes (limTriMIdx t k)
    let pP := getLimitNode2D nodes (limTriVIdx t (next3 k))
    let pQ := getLimitNode2D nodes (limTriVIdx t (prev3 k))
    decide (2 * pM.x = pP.x + pQ.x) && decide (2 * pM.y = pP.y + pQ.y))

def checkLimitTriEquil2D (nodes : Array LimitNode2DRat) (lam : ℚ) (t : LimitTri2DRat) : Bool :=
  let n0 := limEdgeNormal2D nodes t 0
  let n1 := limEdgeNormal2D nodes t 1
  let n2 := limEdgeNormal2D nodes t 2
  let t0 := limTraction2D t.sig0 n0
  let t1 := limTraction2D t.sig1 n1
  let t2 := limTraction2D t.sig2 n2
  let J := limDoubleArea2D nodes t
  decide (t0.1 + t1.1 + t2.1 = J * (t.bDeadX + lam * t.bLiveX)) &&
  decide (t0.2 + t1.2 + t2.2 = J * (t.bDeadY + lam * t.bLiveY))

def checkLimitEdgeCompBC2D (nodes : Array LimitNode2DRat) (lam : ℚ) (t : LimitTri2DRat) (k : Fin 3)
    (isY : Bool) (bc : LimitEdgeBCRat) : Bool :=
  match bc with
  | .dirichlet =>
    let nP := getLimitNode2D nodes (limTriVIdx t (next3 k))
    let nM := getLimitNode2D nodes (limTriMIdx t k)
    let nQ := getLimitNode2D nodes (limTriVIdx t (prev3 k))
    if isY then nP.fixY && nM.fixY && nQ.fixY else nP.fixX && nM.fixX && nQ.fixX
  | .neumann dP dQ lP lQ =>
    let ν := limEdgeNormal2D nodes t k
    let trP := limTraction2D (limTriSig t (next3 k)) ν
    let trQ := limTraction2D (limTriSig t (prev3 k)) ν
    let wP := dP + lam * lP
    let wQ := dQ + lam * lQ
    if isY then decide (trP.2 = wP) && decide (trQ.2 = wQ)
    else decide (trP.1 = wP) && decide (trQ.1 = wQ)

def checkLimitHalfEdge2D (cert : LimitCert2DRat) (t : Fin cert.tris.size) (k : Fin 3) : Bool :=
  let tr := cert.tris[t]
  match limTriRole tr k with
  | .boundary bcX bcY =>
    checkLimitEdgeCompBC2D cert.nodes cert.claimedLam tr k false bcX &&
    checkLimitEdgeCompBC2D cert.nodes cert.claimedLam tr k true bcY
  | .interior mt mk =>
    if hmt : mt < cert.tris.size then
      if hmk : mk < 3 then
        let tr' := cert.tris[mt]
        let k' : Fin 3 := ⟨mk, hmk⟩
        let mateOk := match limTriRole tr' k' with
          | .interior t2 k2 => decide (t2 = t.val) && decide (k2 = k.val)
          | .boundary _ _ => false
        let geomOk :=
          decide (limTriVIdx tr (next3 k) = limTriVIdx tr' (prev3 k')) &&
          decide (limTriVIdx tr (prev3 k) = limTriVIdx tr' (next3 k')) &&
          decide (limTriMIdx tr k = limTriMIdx tr' k')
        let ν := limEdgeNormal2D cert.nodes tr k
        let ν' := limEdgeNormal2D cert.nodes tr' k'
        let trP := limTraction2D (limTriSig tr (next3 k)) ν
        let trQ := limTraction2D (limTriSig tr (prev3 k)) ν
        let trP' := limTraction2D (limTriSig tr' (prev3 k')) ν'
        let trQ' := limTraction2D (limTriSig tr' (next3 k')) ν'
        mateOk && geomOk &&
        decide (trP.1 + trP'.1 = 0) && decide (trP.2 + trP'.2 = 0) &&
        decide (trQ.1 + trQ'.1 = 0) && decide (trQ.2 + trQ'.2 = 0)
      else false
    else false

def checkLimitTriYield2D (ym : YieldModel2DRat) (t : LimitTri2DRat) : Bool :=
  checkYieldPt2DRat ym t.sig0 && checkYieldPt2DRat ym t.sig1 && checkYieldPt2DRat ym t.sig2

/-- Strict combinatorial manifold edge incidence for 2D limit meshes:
- Every boundary half-edge has no other incident half-edge with the same unordered vertex pair;
- Every interior half-edge `(t, k) ↔ (t', k')` has NO third distinct half-edge sharing the same edge. -/
def ValidEdgeIncidence2D {n m : Nat} (P : LimitProblem2D n m) : Prop :=
  (∀ (t t' : Fin m) (k k' : Fin 3) (bcX bcY : LimitEdgeCompBC2D),
    P.role t k = .boundary bcX bcY →
    (t ≠ t' ∨ k ≠ k') →
    ¬ ((P.vIdx t (next3 k) = P.vIdx t' (next3 k') ∧ P.vIdx t (prev3 k) = P.vIdx t' (prev3 k')) ∨
       (P.vIdx t (next3 k) = P.vIdx t' (prev3 k') ∧ P.vIdx t (prev3 k) = P.vIdx t' (next3 k')))) ∧
  (∀ (t mt t' : Fin m) (k mk k' : Fin 3),
    P.role t k = .interior mt mk →
    (t' ≠ t ∨ k' ≠ k) → (t' ≠ mt ∨ k' ≠ mk) →
    ¬ ((P.vIdx t (next3 k) = P.vIdx t' (next3 k') ∧ P.vIdx t (prev3 k) = P.vIdx t' (prev3 k')) ∨
       (P.vIdx t (next3 k) = P.vIdx t' (prev3 k') ∧ P.vIdx t (prev3 k) = P.vIdx t' (next3 k'))))

def buildLimitEdgeBuckets2D (cert : LimitCert2DRat) : Array (List (Nat × Nat × Nat)) :=
  (List.finRange cert.tris.size).foldl (fun acc t =>
    (List.finRange 3).foldl (fun acc2 k =>
      let u := limTriVIdx cert.tris[t] (next3 k)
      let v := limTriVIdx cert.tris[t] (prev3 k)
      let lo := min u v
      let hi := max u v
      if h : lo < acc2.size then
        acc2.set lo ((hi, t.val, k.val) :: acc2[lo]) h
      else acc2) acc) (Array.replicate cert.nodes.size [])

def checkValidEdgeIncidence2DRat (cert : LimitCert2DRat) : Bool :=
  let buckets := buildLimitEdgeBuckets2D cert
  (List.finRange cert.tris.size).all (fun t =>
    (List.finRange 3).all (fun k =>
      let u := limTriVIdx cert.tris[t] (next3 k)
      let v := limTriVIdx cert.tris[t] (prev3 k)
      let lo := min u v
      let hi := max u v
      if h : lo < buckets.size then
        match limTriRole cert.tris[t] k with
        | .boundary _ _ =>
          (buckets[lo]).all (fun (hi', t', k') =>
            if decide (t' = t.val) && decide (k' = k.val) then true
            else !decide (hi' = hi))
        | .interior mt mk =>
          (buckets[lo]).all (fun (hi', t', k') =>
            if (decide (t' = t.val) && decide (k' = k.val)) ||
               (decide (t' = mt) && decide (k' = mk)) then true
            else !decide (hi' = hi))
      else false))

def edgeBCHasLive2D : LimitEdgeBCRat → Bool
  | .dirichlet => false
  | .neumann _ _ lP lQ => decide (lP ≠ 0) || decide (lQ ≠ 0)

def halfEdgeRoleHasLive2D : LimitHalfEdgeRoleRat → Bool
  | .interior _ _ => false
  | .boundary bcX bcY => edgeBCHasLive2D bcX || edgeBCHasLive2D bcY

/-- Non-degenerate live-load guard for 2D limit certificates (rejects zero-live-load problems
where `λ` drops out of all equilibrium equations and `staticMultiplier = ⊤`). -/
def hasNonzeroLiveLoad2D (cert : LimitCert2DRat) : Bool :=
  (List.finRange cert.tris.size).any (fun t =>
    let tr := cert.tris[t]
    decide (tr.bLiveX ≠ 0) || decide (tr.bLiveY ≠ 0) ||
    halfEdgeRoleHasLive2D tr.role0 || halfEdgeRoleHasLive2D tr.role1 || halfEdgeRoleHasLive2D tr.role2)

/-- Complete zero-tolerance exact-`ℚ` 2D mesh static limit verifier (including non-empty mesh,
physical yield-parameter bounds, and non-zero live-load guard). -/
def checkLimitCert2DRat (cert : LimitCert2DRat) : Bool :=
  decide (0 < cert.tris.size) &&
  checkYieldModel2DRat cert.yieldModel &&
  hasNonzeroLiveLoad2D cert &&
  (List.finRange cert.tris.size).all (fun t => checkLimitTriValid2D cert.nodes cert.tris[t]) &&
  (List.finRange cert.tris.size).all (fun t => checkLimitTriEquil2D cert.nodes cert.claimedLam cert.tris[t]) &&
  (List.finRange cert.tris.size).all (fun t => (List.finRange 3).all (fun k => checkLimitHalfEdge2D cert t k)) &&
  checkValidEdgeIncidence2DRat cert &&
  (List.finRange cert.tris.size).all (fun t => checkLimitTriYield2D cert.yieldModel cert.tris[t])

/-- Instance-bound 2D continuum static limit verifier (`cert.toInstance = inst`). -/
def checkLimit2DWithInstance (inst : LimitInstance2DRat) (cert : LimitCert2DRat) : Bool :=
  (cert.toInstance == inst) && checkLimitCert2DRat cert

/-! ### 2D Limit Verifier Soundness Proofs -/

private lemma limTriVIdx_lt {nodes : Array LimitNode2DRat} {t : LimitTri2DRat}
    (hv : checkLimitTriValid2D nodes t = true) (k : Fin 3) :
    limTriVIdx t k < nodes.size := by
  unfold checkLimitTriValid2D at hv
  simp only [Bool.and_eq_true, decide_eq_true_eq] at hv
  fin_cases k <;> simp only [limTriVIdx] <;> tauto

private lemma limTriMIdx_lt {nodes : Array LimitNode2DRat} {t : LimitTri2DRat}
    (hv : checkLimitTriValid2D nodes t = true) (k : Fin 3) :
    limTriMIdx t k < nodes.size := by
  unfold checkLimitTriValid2D at hv
  simp only [Bool.and_eq_true, decide_eq_true_eq] at hv
  fin_cases k <;> simp only [limTriMIdx] <;> tauto

private lemma checkLimitHalfEdge2D_bounds (cert : LimitCert2DRat)
    (t : Fin cert.tris.size) (k : Fin 3) (mt mk : Nat)
    (hr : limTriRole cert.tris[t] k = .interior mt mk)
    (hok : checkLimitHalfEdge2D cert t k = true) :
    mt < cert.tris.size ∧ mk < 3 := by
  unfold checkLimitHalfEdge2D at hok; dsimp only at hok; rw [hr] at hok
  by_cases h1 : mt < cert.tris.size
  · simp only [h1, ↓reduceDIte] at hok
    by_cases h2 : mk < 3
    · exact ⟨h1, h2⟩
    · simp [h2] at hok
  · simp [h1] at hok

noncomputable def LimitCert2DRat.toRealProblem (cert : LimitCert2DRat)
    (hvalid : ∀ t : Fin cert.tris.size, checkLimitTriValid2D cert.nodes cert.tris[t] = true)
    (hrole : ∀ (t : Fin cert.tris.size) (k : Fin 3), checkLimitHalfEdge2D cert t k = true) :
    LimitProblem2D cert.nodes.size cert.tris.size where
  coords := fun i => vec2 ((getLimitNode2D cert.nodes i.val).x : ℝ)
                          ((getLimitNode2D cert.nodes i.val).y : ℝ)
  vIdx := fun t k => ⟨limTriVIdx cert.tris[t] k, limTriVIdx_lt (hvalid t) k⟩
  mIdx := fun t k => ⟨limTriMIdx cert.tris[t] k, limTriMIdx_lt (hvalid t) k⟩
  area_pos := fun t => by
    have hv := hvalid t
    unfold checkLimitTriValid2D at hv
    simp only [Bool.and_eq_true, decide_eq_true_eq] at hv
    have hposR : (0 : ℝ) < (limDoubleArea2D cert.nodes cert.tris[t] : ℝ) := by
      exact_mod_cast hv.1.2
    unfold limDoubleArea2D at hposR
    unfold TriGeom.doubleArea
    simp only [vec2, limTriVIdx]
    push_cast at hposR
    exact hposR
  mid_geom := fun t k c => by
    have hv := hvalid t
    unfold checkLimitTriValid2D at hv
    simp only [Bool.and_eq_true, List.all_eq_true, decide_eq_true_eq] at hv
    have hmk := hv.2 k (List.mem_finRange k)
    fin_cases c
    · simp only [vec2]; exact_mod_cast hmk.1
    · simp only [vec2]; exact_mod_cast hmk.2
  bodyDead := fun t => vec2 (cert.tris[t].bDeadX : ℝ) (cert.tris[t].bDeadY : ℝ)
  bodyLive := fun t => vec2 (cert.tris[t].bLiveX : ℝ) (cert.tris[t].bLiveY : ℝ)
  fix := fun i c =>
    match c with
    | ⟨0, _⟩ => (getLimitNode2D cert.nodes i.val).fixX
    | ⟨1, _⟩ => (getLimitNode2D cert.nodes i.val).fixY
  role := fun t k =>
    match hr : limTriRole cert.tris[t] k with
    | .boundary bcX bcY => .boundary bcX.toReal bcY.toReal
    | .interior mt mateK =>
      have hb := checkLimitHalfEdge2D_bounds cert t k mt mateK hr (hrole t k)
      .interior ⟨mt, hb.1⟩ ⟨mateK, hb.2⟩
  yieldSet := cert.yieldModel.toRealSet
  yield_convex := cert.yieldModel.toRealSet_convex

noncomputable def LimitCert2DRat.toRealSig (cert : LimitCert2DRat) :
    Fin cert.tris.size → Fin 3 → Vec3 :=
  fun t k =>
    let s := limTriSig cert.tris[t] k
    vec3 (s.1 : ℝ) (s.2.1 : ℝ) (s.2.2 : ℝ)

def limitHalfEdgeRoleMatches2D {m : Nat} : LimitHalfEdgeRole2D m → LimitHalfEdgeRoleRat → Prop
  | .boundary bcX bcY, .boundary bX bY => bcX = bX.toReal ∧ bcY = bY.toReal
  | .interior mt mk, .interior mt' mk' => mt.val = mt' ∧ mk.val = mk'
  | _, _ => False

/-- Exact field-by-field correspondence tying EVERY node coordinate, Dirichlet mask, corner/midpoint
index, dead/live body force, face role, and yield set of `P : LimitProblem2D n m` to `inst`. -/
def limitProblem2DMatchesInstance (inst : LimitInstance2DRat) {n m : Nat}
    (P : LimitProblem2D n m) : Prop :=
  P.yieldSet = inst.yieldModel.toRealSet ∧
  ∃ (hn : n = inst.nodes.size) (hm : m = inst.tris.size),
    (∀ i : Fin n,
      let nd := inst.nodes[i.val]'(hn ▸ i.isLt)
      P.coords i = vec2 (nd.x : ℝ) (nd.y : ℝ) ∧
      P.fix i 0 = nd.fixX ∧ P.fix i 1 = nd.fixY) ∧
    (∀ t : Fin m,
      let ts := inst.tris[t.val]'(hm ▸ t.isLt)
      (∀ k : Fin 3, (P.vIdx t k).val = limTriSpecVIdx ts k) ∧
      (∀ k : Fin 3, (P.mIdx t k).val = limTriSpecMIdx ts k) ∧
      P.bodyDead t = vec2 (ts.bDeadX : ℝ) (ts.bDeadY : ℝ) ∧
      P.bodyLive t = vec2 (ts.bLiveX : ℝ) (ts.bLiveY : ℝ) ∧
      (∀ k : Fin 3, limitHalfEdgeRoleMatches2D (P.role t k) (limTriSpecRole ts k)))

private lemma toRealProblem2D_matches_toInstance (cert : LimitCert2DRat)
    (hvalid : ∀ t : Fin cert.tris.size, checkLimitTriValid2D cert.nodes cert.tris[t] = true)
    (hrole : ∀ (t : Fin cert.tris.size) (k : Fin 3), checkLimitHalfEdge2D cert t k = true) :
    limitProblem2DMatchesInstance cert.toInstance (cert.toRealProblem hvalid hrole) := by
  have hm : cert.tris.size = cert.toInstance.tris.size := by simp [LimitCert2DRat.toInstance]
  refine ⟨rfl, rfl, hm, ?_, ?_⟩
  · intro i
    dsimp only [LimitCert2DRat.toRealProblem, LimitCert2DRat.toInstance, getLimitNode2D]
    simp only [i.isLt, ↓reduceDIte]
    exact ⟨rfl, rfl, rfl⟩
  · intro t
    have hts : cert.toInstance.tris[t.val]'(hm ▸ t.isLt) =
        { v0 := cert.tris[t.val].v0, v1 := cert.tris[t.val].v1, v2 := cert.tris[t.val].v2,
          m0 := cert.tris[t.val].m0, m1 := cert.tris[t.val].m1, m2 := cert.tris[t.val].m2,
          bDeadX := cert.tris[t.val].bDeadX, bDeadY := cert.tris[t.val].bDeadY,
          bLiveX := cert.tris[t.val].bLiveX, bLiveY := cert.tris[t.val].bLiveY,
          role0 := cert.tris[t.val].role0, role1 := cert.tris[t.val].role1,
          role2 := cert.tris[t.val].role2 } :=
      Array.getElem_map ..
    dsimp only [LimitCert2DRat.toRealProblem]
    rw [hts]
    refine ⟨?_, ?_, rfl, rfl, ?_⟩
    · intro k; fin_cases k <;> rfl
    · intro k; fin_cases k <;> rfl
    · intro k
      have hrk : limTriSpecRole
          { v0 := cert.tris[t.val].v0, v1 := cert.tris[t.val].v1, v2 := cert.tris[t.val].v2,
            m0 := cert.tris[t.val].m0, m1 := cert.tris[t.val].m1, m2 := cert.tris[t.val].m2,
            bDeadX := cert.tris[t.val].bDeadX, bDeadY := cert.tris[t.val].bDeadY,
            bLiveX := cert.tris[t.val].bLiveX, bLiveY := cert.tris[t.val].bLiveY,
            role0 := cert.tris[t.val].role0, role1 := cert.tris[t.val].role1,
            role2 := cert.tris[t.val].role2 } k = limTriRole cert.tris[t] k := by
        fin_cases k <;> rfl
      rw [hrk]
      split
      · rename_i bX bY hr
        conv_rhs => rw [hr]
        exact ⟨rfl, rfl⟩
      · rename_i mt mateK hr
        conv_rhs => rw [hr]
        exact ⟨rfl, rfl⟩

private lemma foldl_bucket_size_and_mem_lim {β α : Type}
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

private lemma foldl_bucket_mem_of_ins_lim {β α : Type}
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
      exact (foldl_bucket_size_and_mem_lim f hs hm bs (f a b0)).2 idx h1' h2 x (hins a h1 h1')
    · have h1' : idx < (f a b).size := by rw [hs]; exact h1
      exact ih hmem (f a b) h1' h2

private lemma buildLimitEdgeBuckets2D_sound (cert : LimitCert2DRat)
    (hvalid : ∀ t : Fin cert.tris.size, checkLimitTriValid2D cert.nodes cert.tris[t] = true) :
    (buildLimitEdgeBuckets2D cert).size = cert.nodes.size ∧
    ∀ (t : Fin cert.tris.size) (k : Fin 3),
      let u := limTriVIdx cert.tris[t] (next3 k)
      let v := limTriVIdx cert.tris[t] (prev3 k)
      ∃ hlo : min u v < (buildLimitEdgeBuckets2D cert).size,
        (max u v, t.val, k.val) ∈ (buildLimitEdgeBuckets2D cert)[min u v] := by
  let stepK : Fin cert.tris.size → Array (List (Nat × Nat × Nat)) → Fin 3 →
      Array (List (Nat × Nat × Nat)) := fun t acc k =>
    let u := limTriVIdx cert.tris[t] (next3 k)
    let v := limTriVIdx cert.tris[t] (prev3 k)
    let lo := min u v
    let hi := max u v
    if h : lo < acc.size then acc.set lo ((hi, t.val, k.val) :: acc[lo]) h else acc
  have hstepK_size : ∀ t a k, (stepK t a k).size = a.size := by
    intro t a k; dsimp only [stepK]; split <;> simp
  have hstepK_mono : ∀ t a k idx (h1 : idx < a.size) (h2 : idx < (stepK t a k).size) x,
      x ∈ a[idx] → x ∈ (stepK t a k)[idx] := by
    intro t a k idx h1 h2 x hx; dsimp only [stepK] at h2 ⊢
    split
    · rename_i hlo; rw [Array.getElem_set]; split
      · rename_i heq; subst heq; exact List.mem_cons_of_mem _ hx
      · exact hx
    · exact hx
  let stepT : Array (List (Nat × Nat × Nat)) → Fin cert.tris.size →
      Array (List (Nat × Nat × Nat)) := fun acc t => (List.finRange 3).foldl (stepK t) acc
  have hstepT_size : ∀ a t, (stepT a t).size = a.size :=
    fun a t => (foldl_bucket_size_and_mem_lim (stepK t) (hstepK_size t) (hstepK_mono t) (List.finRange 3) a).1
  have hstepT_mono : ∀ a t idx (h1 : idx < a.size) (h2 : idx < (stepT a t).size) x,
      x ∈ a[idx] → x ∈ (stepT a t)[idx] :=
    fun a t => (foldl_bucket_size_and_mem_lim (stepK t) (hstepK_size t) (hstepK_mono t) (List.finRange 3) a).2
  have hinit_size : (Array.replicate cert.nodes.size ([] : List (Nat × Nat × Nat))).size = cert.nodes.size :=
    Array.size_replicate
  have hfinal_size : (buildLimitEdgeBuckets2D cert).size = cert.nodes.size := by
    unfold buildLimitEdgeBuckets2D
    rw [(foldl_bucket_size_and_mem_lim stepT hstepT_size hstepT_mono (List.finRange cert.tris.size) _).1, hinit_size]
  refine ⟨hfinal_size, ?_⟩
  intro t k
  have hu_lt : limTriVIdx cert.tris[t] (next3 k) < cert.nodes.size := limTriVIdx_lt (hvalid t) (next3 k)
  have hlo_n : min (limTriVIdx cert.tris[t] (next3 k)) (limTriVIdx cert.tris[t] (prev3 k)) < cert.nodes.size :=
    lt_of_le_of_lt (Nat.min_le_left _ _) hu_lt
  have hlo_lt : min (limTriVIdx cert.tris[t] (next3 k)) (limTriVIdx cert.tris[t] (prev3 k)) <
      (buildLimitEdgeBuckets2D cert).size := by rw [hfinal_size]; exact hlo_n
  refine ⟨hlo_lt, ?_⟩
  unfold buildLimitEdgeBuckets2D
  refine foldl_bucket_mem_of_ins_lim stepT hstepT_size hstepT_mono (List.finRange cert.tris.size) t
    (List.mem_finRange t) _ _ (Array.replicate cert.nodes.size []) (by rw [hinit_size]; exact hlo_n) hlo_lt ?_
  intro a' ha' ha''
  refine foldl_bucket_mem_of_ins_lim (stepK t) (hstepK_size t) (hstepK_mono t) (List.finRange 3) k
    (List.mem_finRange k) _ _ a' ha' ha'' ?_
  intro a'' ha2 ha3
  dsimp only [stepK] at ha3 ⊢
  simp only [ha2, ↓reduceDIte, Array.getElem_set_self, List.mem_cons, true_or]

/-- **Theorem 10.1 (`checkValidEdgeIncidence2DRat_sound`):**
Bucketed strict combinatorial manifold edge incidence soundness for 2D limit meshes. -/
theorem checkValidEdgeIncidence2DRat_sound (cert : LimitCert2DRat)
    (hvalid : ∀ t : Fin cert.tris.size, checkLimitTriValid2D cert.nodes cert.tris[t] = true)
    (hrole : ∀ (t : Fin cert.tris.size) (k : Fin 3), checkLimitHalfEdge2D cert t k = true)
    (hinc : checkValidEdgeIncidence2DRat cert = true) :
    ValidEdgeIncidence2D (cert.toRealProblem hvalid hrole) := by
  rcases buildLimitEdgeBuckets2D_sound cert hvalid with ⟨_, hbmem⟩
  unfold checkValidEdgeIncidence2DRat at hinc
  simp only [List.all_eq_true] at hinc
  have hkey : ∀ (t t' : Fin cert.tris.size) (k k' : Fin 3),
      ((limTriVIdx cert.tris[t] (next3 k) = limTriVIdx cert.tris[t'] (next3 k') ∧
        limTriVIdx cert.tris[t] (prev3 k) = limTriVIdx cert.tris[t'] (prev3 k')) ∨
       (limTriVIdx cert.tris[t] (next3 k) = limTriVIdx cert.tris[t'] (prev3 k') ∧
        limTriVIdx cert.tris[t] (prev3 k) = limTriVIdx cert.tris[t'] (next3 k'))) →
      min (limTriVIdx cert.tris[t] (next3 k)) (limTriVIdx cert.tris[t] (prev3 k)) =
        min (limTriVIdx cert.tris[t'] (next3 k')) (limTriVIdx cert.tris[t'] (prev3 k')) ∧
      max (limTriVIdx cert.tris[t] (next3 k)) (limTriVIdx cert.tris[t] (prev3 k)) =
        max (limTriVIdx cert.tris[t'] (next3 k')) (limTriVIdx cert.tris[t'] (prev3 k')) := by
    intro t t' k k' h
    rcases h with ⟨h1, h2⟩ | ⟨h1, h2⟩
    · rw [h1, h2]; exact ⟨rfl, rfl⟩
    · rw [h1, h2, Nat.min_comm, Nat.max_comm]; exact ⟨rfl, rfl⟩
  constructor
  · intro t t' k k' bcX bcY hbroles hne hsame
    have ht := hinc t (List.mem_finRange t) k (List.mem_finRange k)
    dsimp only [LimitCert2DRat.toRealProblem] at hbroles hsame
    split at hbroles
    · rename_i bX bY hr
      have huv : (limTriVIdx cert.tris[t] (next3 k) = limTriVIdx cert.tris[t'] (next3 k') ∧
                  limTriVIdx cert.tris[t] (prev3 k) = limTriVIdx cert.tris[t'] (prev3 k')) ∨
                 (limTriVIdx cert.tris[t] (next3 k) = limTriVIdx cert.tris[t'] (prev3 k') ∧
                  limTriVIdx cert.tris[t] (prev3 k) = limTriVIdx cert.tris[t'] (next3 k')) := by
        rcases hsame with ⟨h1, h2⟩ | ⟨h1, h2⟩
        · left; exact ⟨congrArg Fin.val h1, congrArg Fin.val h2⟩
        · right; exact ⟨congrArg Fin.val h1, congrArg Fin.val h2⟩
      rcases hkey t t' k k' huv with ⟨hlo_eq, hhi_eq⟩
      rcases hbmem t' k' with ⟨hlo', hmem'⟩
      have hlo : min (limTriVIdx cert.tris[t] (next3 k)) (limTriVIdx cert.tris[t] (prev3 k)) <
          (buildLimitEdgeBuckets2D cert).size := by rw [hlo_eq]; exact hlo'
      simp only [hlo, ↓reduceDIte, hr, List.all_eq_true] at ht
      have hmem_in : (max (limTriVIdx cert.tris[t'] (next3 k')) (limTriVIdx cert.tris[t'] (prev3 k')),
          t'.val, k'.val) ∈
          (buildLimitEdgeBuckets2D cert)[min (limTriVIdx cert.tris[t] (next3 k)) (limTriVIdx cert.tris[t] (prev3 k))] := by
        convert hmem' using 2
      have hchk := ht _ hmem_in
      have hne_val : ¬ (t'.val = t.val ∧ k'.val = k.val) := by
        rintro ⟨h1, h2⟩; rcases hne with h | h
        · exact h (Fin.ext h1.symm)
        · exact h (Fin.ext h2.symm)
      have hcond : (decide (t'.val = t.val) && decide (k'.val = k.val)) = false := by
        cases h1 : decide (t'.val = t.val) <;> cases h2 : decide (k'.val = k.val) <;> simp_all
      simp only [hcond, Bool.false_eq_true, ↓reduceIte, Bool.not_eq_true', decide_eq_false_iff_not] at hchk
      exact hchk hhi_eq.symm
    · cases hbroles
  · intro t mt t' k mk k' hiroles hne1 hne2 hsame
    have ht := hinc t (List.mem_finRange t) k (List.mem_finRange k)
    dsimp only [LimitCert2DRat.toRealProblem] at hiroles hsame
    split at hiroles
    · cases hiroles
    · rename_i mtN mkN hr
      have hmt_eq : mtN = mt.val := by cases hiroles; rfl
      have hmk_eq : mkN = mk.val := by cases hiroles; rfl
      have huv : (limTriVIdx cert.tris[t] (next3 k) = limTriVIdx cert.tris[t'] (next3 k') ∧
                  limTriVIdx cert.tris[t] (prev3 k) = limTriVIdx cert.tris[t'] (prev3 k')) ∨
                 (limTriVIdx cert.tris[t] (next3 k) = limTriVIdx cert.tris[t'] (prev3 k') ∧
                  limTriVIdx cert.tris[t] (prev3 k) = limTriVIdx cert.tris[t'] (next3 k')) := by
        rcases hsame with ⟨h1, h2⟩ | ⟨h1, h2⟩
        · left; exact ⟨congrArg Fin.val h1, congrArg Fin.val h2⟩
        · right; exact ⟨congrArg Fin.val h1, congrArg Fin.val h2⟩
      rcases hkey t t' k k' huv with ⟨hlo_eq, hhi_eq⟩
      rcases hbmem t' k' with ⟨hlo', hmem'⟩
      have hlo : min (limTriVIdx cert.tris[t] (next3 k)) (limTriVIdx cert.tris[t] (prev3 k)) <
          (buildLimitEdgeBuckets2D cert).size := by rw [hlo_eq]; exact hlo'
      simp only [hlo, ↓reduceDIte, hr, List.all_eq_true] at ht
      have hmem_in : (max (limTriVIdx cert.tris[t'] (next3 k')) (limTriVIdx cert.tris[t'] (prev3 k')),
          t'.val, k'.val) ∈
          (buildLimitEdgeBuckets2D cert)[min (limTriVIdx cert.tris[t] (next3 k)) (limTriVIdx cert.tris[t] (prev3 k))] := by
        convert hmem' using 2
      have hchk := ht _ hmem_in
      have hne_v1 : ¬ (t'.val = t.val ∧ k'.val = k.val) := by
        rintro ⟨h1, h2⟩; rcases hne1 with h | h
        · exact h (Fin.ext h1)
        · exact h (Fin.ext h2)
      have hne_v2 : ¬ (t'.val = mtN ∧ k'.val = mkN) := by
        rintro ⟨h1, h2⟩; rcases hne2 with h | h
        · exact h (Fin.ext (h1.trans hmt_eq))
        · exact h (Fin.ext (h2.trans hmk_eq))
      have hcond : ((decide (t'.val = t.val) && decide (k'.val = k.val)) ||
                    (decide (t'.val = mtN) && decide (k'.val = mkN))) = false := by
        simp only [Bool.or_eq_false_iff, Bool.and_eq_false_iff, decide_eq_false_iff_not]
        exact ⟨not_and_or.mp hne_v1, not_and_or.mp hne_v2⟩
      simp only [hcond, Bool.false_eq_true, ↓reduceIte, Bool.not_eq_true', decide_eq_false_iff_not] at hchk
      exact hchk hhi_eq.symm

/-- **Theorem 10.2 (`checkLimitCert2DRat_sound`):**
Full zero-tolerance exact-`ℚ` kernel soundness of 2D mesh static limit certification:
when `checkLimitCert2DRat cert = true`, `0 < cert.tris.size` and there exists `P : LimitProblem2D`
matching `cert.toInstance`, with codimension-1 edge incidence by node ID, exact
`MeshEquilibrated (P.toMesh cert.claimedLam) cert.toRealSig`, pointwise convex yield admissibility
at every barycentric point of every triangle, global virtual power & weak duality against any
kinematically admissible nodal $P_2$ velocity field, and `(cert.claimedLam : EReal) ≤ P.staticMultiplier`. -/
theorem checkLimitCert2DRat_sound (cert : LimitCert2DRat)
    (hok : checkLimitCert2DRat cert = true) :
    0 < cert.tris.size ∧
    ∃ (P : LimitProblem2D cert.nodes.size cert.tris.size),
      limitProblem2DMatchesInstance cert.toInstance P ∧
      ValidEdgeIncidence2D P ∧
      P.YieldAdmissible cert.toRealSig ∧
      MeshEquilibrated (P.toMesh (cert.claimedLam : ℝ)) cert.toRealSig ∧
      ((cert.claimedLam : ℝ) : EReal) ≤ P.staticMultiplier ∧
      (∀ (t : Fin cert.tris.size) (l0 l1 l2 : ℝ), 0 ≤ l0 → 0 ≤ l1 → 0 ≤ l2 → l0 + l1 + l2 = 1 →
        l0 • cert.toRealSig t 0 + l1 • cert.toRealSig t 1 + l2 • cert.toRealSig t 2 ∈ P.yieldSet) ∧
      (∀ (v : Fin cert.nodes.size → Vec2) (Dv : ℝ),
        (∀ i c, P.fix i c = true → v i c = 0) →
        0 < P.liveWork v → P.internalPower cert.toRealSig v ≤ Dv →
        (cert.claimedLam : ℝ) ≤ (Dv - P.deadWork v) / P.liveWork v) := by
  unfold checkLimitCert2DRat at hok
  simp only [Bool.and_eq_true, List.all_eq_true, decide_eq_true_eq] at hok
  rcases hok with ⟨⟨⟨⟨⟨⟨⟨hne, _hym⟩, _hlive⟩, hvalidL⟩, heqL⟩, hroleL⟩, hinc⟩, hyieldL⟩
  have hvalid : ∀ t : Fin cert.tris.size, checkLimitTriValid2D cert.nodes cert.tris[t] = true :=
    fun t => hvalidL t (List.mem_finRange t)
  have heq : ∀ t : Fin cert.tris.size, checkLimitTriEquil2D cert.nodes cert.claimedLam cert.tris[t] = true :=
    fun t => heqL t (List.mem_finRange t)
  have hrole : ∀ (t : Fin cert.tris.size) (k : Fin 3), checkLimitHalfEdge2D cert t k = true :=
    fun t k => hroleL t (List.mem_finRange t) k (List.mem_finRange k)
  let P := cert.toRealProblem hvalid hrole
  have hyieldReal : P.YieldAdmissible cert.toRealSig := by
    intro t k
    have ht := hyieldL t (List.mem_finRange t)
    unfold checkLimitTriYield2D at ht
    simp only [Bool.and_eq_true] at ht
    fin_cases k
    · exact checkYieldPt2DRat_sound cert.yieldModel cert.tris[t].sig0 ht.1.1
    · exact checkYieldPt2DRat_sound cert.yieldModel cert.tris[t].sig1 ht.1.2
    · exact checkYieldPt2DRat_sound cert.yieldModel cert.tris[t].sig2 ht.2
  have hnorm_cast : ∀ (t : Fin cert.tris.size) (k : Fin 3),
      (((limEdgeNormal2D cert.nodes cert.tris[t] k).1 : ℝ) = (((P.toMesh (cert.claimedLam : ℝ)).tri t).edgeNormal k) 0) ∧
      (((limEdgeNormal2D cert.nodes cert.tris[t] k).2 : ℝ) = (((P.toMesh (cert.claimedLam : ℝ)).tri t).edgeNormal k) 1) := by
    intro t k
    unfold limEdgeNormal2D TriGeom.edgeNormal
    dsimp only [P, LimitProblem2D.toMesh, LimitCert2DRat.toRealProblem, TriMesh2D.tri, vec2]
    push_cast
    exact ⟨rfl, rfl⟩
  have htr_cast : ∀ (t : Fin cert.tris.size) (k j : Fin 3),
      ((limTraction2D (limTriSig cert.tris[t] j) (limEdgeNormal2D cert.nodes cert.tris[t] k)).1 : ℝ) =
        stressTraction (cert.toRealSig t j) (((P.toMesh (cert.claimedLam : ℝ)).tri t).edgeNormal k) 0 ∧
      ((limTraction2D (limTriSig cert.tris[t] j) (limEdgeNormal2D cert.nodes cert.tris[t] k)).2 : ℝ) =
        stressTraction (cert.toRealSig t j) (((P.toMesh (cert.claimedLam : ℝ)).tri t).edgeNormal k) 1 := by
    intro t k j
    rcases hnorm_cast t k with ⟨hn0, hn1⟩
    unfold limTraction2D stressTraction LimitCert2DRat.toRealSig
    simp only [vec2, vec3]
    push_cast
    rw [hn0, hn1]
    exact ⟨rfl, rfl⟩
  have heqMesh : MeshEquilibrated (P.toMesh (cert.claimedLam : ℝ)) cert.toRealSig := by
    refine ⟨?_, ?_, ?_⟩
    · -- Elementwise equilibrium
      intro t
      have ht := heq t
      unfold checkLimitTriEquil2D at ht
      simp only [Bool.and_eq_true, decide_eq_true_eq] at ht
      have hJR : (limDoubleArea2D cert.nodes cert.tris[t] : ℝ) =
          ((P.toMesh (cert.claimedLam : ℝ)).tri t).doubleArea := by
        unfold limDoubleArea2D TriGeom.doubleArea
        dsimp only [P, LimitProblem2D.toMesh, LimitCert2DRat.toRealProblem, TriMesh2D.tri, vec2, limTriVIdx]
        push_cast; rfl
      have hxR : (((limTraction2D cert.tris[t].sig0 (limEdgeNormal2D cert.nodes cert.tris[t] 0)).1 +
                   (limTraction2D cert.tris[t].sig1 (limEdgeNormal2D cert.nodes cert.tris[t] 1)).1 +
                   (limTraction2D cert.tris[t].sig2 (limEdgeNormal2D cert.nodes cert.tris[t] 2)).1 : ℚ) : ℝ) =
          ((limDoubleArea2D cert.nodes cert.tris[t] * (cert.tris[t].bDeadX + cert.claimedLam * cert.tris[t].bLiveX) : ℚ) : ℝ) := by
        exact_mod_cast ht.1
      have hyR : (((limTraction2D cert.tris[t].sig0 (limEdgeNormal2D cert.nodes cert.tris[t] 0)).2 +
                   (limTraction2D cert.tris[t].sig1 (limEdgeNormal2D cert.nodes cert.tris[t] 1)).2 +
                   (limTraction2D cert.tris[t].sig2 (limEdgeNormal2D cert.nodes cert.tris[t] 2)).2 : ℚ) : ℝ) =
          ((limDoubleArea2D cert.nodes cert.tris[t] * (cert.tris[t].bDeadY + cert.claimedLam * cert.tris[t].bLiveY) : ℚ) : ℝ) := by
        exact_mod_cast ht.2
      push_cast at hxR hyR
      rw [hJR] at hxR hyR
      have ht0 := htr_cast t 0 0; have ht1 := htr_cast t 1 1; have ht2 := htr_cast t 2 2
      unfold TriEquilibrated
      simp only [Fin.sum_univ_three]
      change
        (stressTraction (cert.toRealSig t 0) (((P.toMesh (cert.claimedLam : ℝ)).tri t).edgeNormal 0) 0 +
         stressTraction (cert.toRealSig t 1) (((P.toMesh (cert.claimedLam : ℝ)).tri t).edgeNormal 1) 0 +
         stressTraction (cert.toRealSig t 2) (((P.toMesh (cert.claimedLam : ℝ)).tri t).edgeNormal 2) 0 =
         ((P.toMesh (cert.claimedLam : ℝ)).tri t).doubleArea *
           ((cert.tris[t].bDeadX : ℝ) + (cert.claimedLam : ℝ) * (cert.tris[t].bLiveX : ℝ))) ∧
        (stressTraction (cert.toRealSig t 0) (((P.toMesh (cert.claimedLam : ℝ)).tri t).edgeNormal 0) 1 +
         stressTraction (cert.toRealSig t 1) (((P.toMesh (cert.claimedLam : ℝ)).tri t).edgeNormal 1) 1 +
         stressTraction (cert.toRealSig t 2) (((P.toMesh (cert.claimedLam : ℝ)).tri t).edgeNormal 2) 1 =
         ((P.toMesh (cert.claimedLam : ℝ)).tri t).doubleArea *
           ((cert.tris[t].bDeadY : ℝ) + (cert.claimedLam : ℝ) * (cert.tris[t].bLiveY : ℝ)))
      rw [← ht0.1, ← ht1.1, ← ht2.1, ← ht0.2, ← ht1.2, ← ht2.2]
      exact ⟨hxR, hyR⟩
    · -- Interior half-edges
      intro t k t' k' hrole_eq
      have hrk := hrole t k
      dsimp only [P, LimitProblem2D.toMesh, LimitCert2DRat.toRealProblem] at hrole_eq
      split at hrole_eq
      · simp [LimitHalfEdgeRole2D.atLam] at hrole_eq
      · rename_i mt mk hr
        simp only [LimitHalfEdgeRole2D.atLam, HalfEdgeRole.interior.injEq] at hrole_eq
        have ht'_eq : mt = t'.val := by rcases hrole_eq with ⟨h1, _⟩; exact congrArg Fin.val h1
        have hk'_eq : mk = k'.val := by rcases hrole_eq with ⟨_, h2⟩; exact congrArg Fin.val h2
        subst ht'_eq; subst hk'_eq
        unfold checkLimitHalfEdge2D at hrk; dsimp only at hrk; rw [hr] at hrk
        simp only [t'.isLt, k'.isLt, ↓reduceDIte, Fin.eta, Bool.and_eq_true, decide_eq_true_eq] at hrk
        rcases hrk with ⟨⟨⟨⟨⟨hmate, ⟨⟨hst, hen⟩, hmid⟩⟩, hPx⟩, hPy⟩, hQx⟩, hQy⟩
        have hr' : limTriRole cert.tris[t'] k' = .interior t.val k.val := by
          change (match limTriRole cert.tris[t'] k' with
            | .interior t2 k2 => decide (t2 = t.val) && decide (k2 = k.val)
            | .boundary _ _ => false) = true at hmate
          cases h2 : limTriRole cert.tris[t'] k' with
          | boundary _ _ => rw [h2] at hmate; simp at hmate
          | interior t2 k2 =>
            rw [h2] at hmate; simp only [Bool.and_eq_true, decide_eq_true_eq] at hmate
            rw [hmate.1, hmate.2]
        refine ⟨?_, Fin.ext hst, Fin.ext hen, Fin.ext hmid, ?_, ?_⟩
        · dsimp only [P, LimitProblem2D.toMesh, LimitCert2DRat.toRealProblem]
          split
          · rename_i hbad; rw [hr'] at hbad; cases hbad
          · rename_i a b heq_r; rw [hr'] at heq_r; cases heq_r; rfl
        · intro c
          have h1 := htr_cast t k (next3 k)
          have h2 := htr_cast t' k' (prev3 k')
          fin_cases c
          · change stressTraction (cert.toRealSig t (next3 k))
                (((P.toMesh (cert.claimedLam : ℝ)).tri t).edgeNormal k) 0 +
              stressTraction (cert.toRealSig t' (prev3 k'))
                (((P.toMesh (cert.claimedLam : ℝ)).tri t').edgeNormal k') 0 = 0
            rw [← h1.1, ← h2.1]; exact_mod_cast hPx
          · change stressTraction (cert.toRealSig t (next3 k))
                (((P.toMesh (cert.claimedLam : ℝ)).tri t).edgeNormal k) 1 +
              stressTraction (cert.toRealSig t' (prev3 k'))
                (((P.toMesh (cert.claimedLam : ℝ)).tri t').edgeNormal k') 1 = 0
            rw [← h1.2, ← h2.2]; exact_mod_cast hPy
        · intro c
          have h1 := htr_cast t k (prev3 k)
          have h2 := htr_cast t' k' (next3 k')
          fin_cases c
          · change stressTraction (cert.toRealSig t (prev3 k))
                (((P.toMesh (cert.claimedLam : ℝ)).tri t).edgeNormal k) 0 +
              stressTraction (cert.toRealSig t' (next3 k'))
                (((P.toMesh (cert.claimedLam : ℝ)).tri t').edgeNormal k') 0 = 0
            rw [← h1.1, ← h2.1]; exact_mod_cast hQx
          · change stressTraction (cert.toRealSig t (prev3 k))
                (((P.toMesh (cert.claimedLam : ℝ)).tri t).edgeNormal k) 1 +
              stressTraction (cert.toRealSig t' (next3 k'))
                (((P.toMesh (cert.claimedLam : ℝ)).tri t').edgeNormal k') 1 = 0
            rw [← h1.2, ← h2.2]; exact_mod_cast hQy
    · -- Boundary half-edges
      intro t k bcX bcY hrole_eq
      have hrk := hrole t k
      dsimp only [P, LimitProblem2D.toMesh, LimitCert2DRat.toRealProblem] at hrole_eq
      split at hrole_eq
      · rename_i bX bY hr
        simp only [LimitHalfEdgeRole2D.atLam, HalfEdgeRole.boundary.injEq] at hrole_eq
        rcases hrole_eq with ⟨rfl, rfl⟩
        unfold checkLimitHalfEdge2D at hrk; dsimp only at hrk; rw [hr] at hrk
        simp only [Bool.and_eq_true] at hrk
        rcases hrk with ⟨hX, hY⟩
        constructor
        · cases bX with
          | dirichlet =>
            unfold checkLimitEdgeCompBC2D at hX
            simp only [Bool.false_eq_true, ↓reduceIte, Bool.and_eq_true] at hX
            exact ⟨hX.1.1, hX.1.2, hX.2⟩
          | neumann dP dQ lP lQ =>
            unfold checkLimitEdgeCompBC2D at hX
            simp only [Bool.false_eq_true, ↓reduceIte, Bool.and_eq_true, decide_eq_true_eq] at hX
            have hP := (htr_cast t k (next3 k)).1
            have hQ := (htr_cast t k (prev3 k)).1
            change stressTraction (cert.toRealSig t (next3 k))
                (((P.toMesh (cert.claimedLam : ℝ)).tri t).edgeNormal k) 0 =
                (dP : ℝ) + (cert.claimedLam : ℝ) * (lP : ℝ) ∧
              stressTraction (cert.toRealSig t (prev3 k))
                (((P.toMesh (cert.claimedLam : ℝ)).tri t).edgeNormal k) 0 =
                (dQ : ℝ) + (cert.claimedLam : ℝ) * (lQ : ℝ)
            rw [← hP, ← hQ]
            exact ⟨by exact_mod_cast hX.1, by exact_mod_cast hX.2⟩
        · cases bY with
          | dirichlet =>
            unfold checkLimitEdgeCompBC2D at hY
            simp only [↓reduceIte, Bool.and_eq_true] at hY
            exact ⟨hY.1.1, hY.1.2, hY.2⟩
          | neumann dP dQ lP lQ =>
            unfold checkLimitEdgeCompBC2D at hY
            simp only [↓reduceIte, Bool.and_eq_true, decide_eq_true_eq] at hY
            have hP := (htr_cast t k (next3 k)).2
            have hQ := (htr_cast t k (prev3 k)).2
            change stressTraction (cert.toRealSig t (next3 k))
                (((P.toMesh (cert.claimedLam : ℝ)).tri t).edgeNormal k) 1 =
                (dP : ℝ) + (cert.claimedLam : ℝ) * (lP : ℝ) ∧
              stressTraction (cert.toRealSig t (prev3 k))
                (((P.toMesh (cert.claimedLam : ℝ)).tri t).edgeNormal k) 1 =
                (dQ : ℝ) + (cert.claimedLam : ℝ) * (lQ : ℝ)
            rw [← hP, ← hQ]
            exact ⟨by exact_mod_cast hY.1, by exact_mod_cast hY.2⟩
      · simp [LimitHalfEdgeRole2D.atLam] at hrole_eq
  have hwd := mesh2d_limit_virtual_work_and_weak_duality P (cert.claimedLam : ℝ)
    cert.toRealSig hyieldReal heqMesh
  exact ⟨hne, P, toRealProblem2D_matches_toInstance cert hvalid hrole,
    checkValidEdgeIncidence2DRat_sound cert hvalid hrole hinc,
    hyieldReal, heqMesh, hwd.1, hwd.2.1, hwd.2.2.2⟩

/-- **Theorem 10.3 (`checkLimit2DWithInstance_sound`):**
Instance-bound 2D mesh static limit soundness certifying `0 < cert.tris.size`, PROPOSITIONAL equality
`cert.toInstance = inst`, AND `limitProblem2DMatchesInstance inst P`. -/
theorem checkLimit2DWithInstance_sound (inst : LimitInstance2DRat) (cert : LimitCert2DRat)
    (hok : checkLimit2DWithInstance inst cert = true) :
    cert.toInstance = inst ∧ 0 < cert.tris.size ∧
    ∃ (P : LimitProblem2D cert.nodes.size cert.tris.size),
      limitProblem2DMatchesInstance inst P ∧
      ValidEdgeIncidence2D P ∧
      P.YieldAdmissible cert.toRealSig ∧
      MeshEquilibrated (P.toMesh (cert.claimedLam : ℝ)) cert.toRealSig ∧
      ((cert.claimedLam : ℝ) : EReal) ≤ P.staticMultiplier ∧
      (∀ (t : Fin cert.tris.size) (l0 l1 l2 : ℝ), 0 ≤ l0 → 0 ≤ l1 → 0 ≤ l2 → l0 + l1 + l2 = 1 →
        l0 • cert.toRealSig t 0 + l1 • cert.toRealSig t 1 + l2 • cert.toRealSig t 2 ∈ P.yieldSet) ∧
      (∀ (v : Fin cert.nodes.size → Vec2) (Dv : ℝ),
        (∀ i c, P.fix i c = true → v i c = 0) →
        0 < P.liveWork v → P.internalPower cert.toRealSig v ≤ Dv →
        (cert.claimedLam : ℝ) ≤ (Dv - P.deadWork v) / P.liveWork v) := by
  unfold checkLimit2DWithInstance at hok
  simp only [Bool.and_eq_true, beq_iff_eq] at hok
  rcases hok with ⟨hinst, hcert⟩
  rcases checkLimitCert2DRat_sound cert hcert with ⟨hne, P, hmatch, hrest⟩
  exact ⟨hinst, hne, P, hinst ▸ hmatch, hrest⟩

/-! ============================================================================
    PART II: 3D TETRAHEDRAL CONTINUUM STATIC LIMIT VERIFIER (EXACT `ℚ`)
    ============================================================================ -/

/-- Exact rational 3D yield model specification:
- `vonMises3D YSq`: `6 J₂(σ) ≤ 2 YSq`;
- `druckerPrager3D kappa alpha`: `0 ≤ κ - α I₁(σ)` AND `6 J₂(σ) ≤ 6 (κ - α I₁(σ))²`. -/
inductive YieldModel3DRat
  | vonMises3D (YSq : ℚ)
  | druckerPrager3D (kappa alpha : ℚ)
  deriving Repr, DecidableEq

def YieldModel3DRat.toRealSet : YieldModel3DRat → Set Voigt6
  | .vonMises3D YSq => { σ : Voigt6 | yield3DVonMises (YSq : ℝ) σ }
  | .druckerPrager3D k a => { σ : Voigt6 | yield3DDruckerPrager (k : ℝ) (a : ℝ) σ }

lemma YieldModel3DRat.toRealSet_convex (ym : YieldModel3DRat) : Convex ℝ ym.toRealSet := by
  cases ym with
  | vonMises3D YSq => exact yield3DVonMises_convex (YSq : ℝ)
  | druckerPrager3D k a => exact yield3DDruckerPrager_convex (k : ℝ) (a : ℝ)

def checkYieldModel3DRat : YieldModel3DRat → Bool
  | .vonMises3D YSq => decide ((0 : ℚ) ≤ YSq)
  | .druckerPrager3D k a => decide ((0 : ℚ) ≤ k) && decide ((0 : ℚ) ≤ a)

def sixJ2Q (σ : Voigt6Q) : ℚ :=
  let s0 := σ.1; let s1 := σ.2.1; let s2 := σ.2.2.1
  let s3 := σ.2.2.2.1; let s4 := σ.2.2.2.2.1; let s5 := σ.2.2.2.2.2
  (s0 - s1) * (s0 - s1) + (s1 - s2) * (s1 - s2) + (s2 - s0) * (s2 - s0) +
  6 * (s3 * s3 + s4 * s4 + s5 * s5)

def checkYieldPt3DRat (ym : YieldModel3DRat) (σ : Voigt6Q) : Bool :=
  match ym with
  | .vonMises3D YSq => decide (sixJ2Q σ ≤ 2 * YSq)
  | .druckerPrager3D k a =>
    let rhs := k - a * (σ.1 + σ.2.1 + σ.2.2.1)
    decide ((0 : ℚ) ≤ rhs) && decide (sixJ2Q σ ≤ 6 * rhs * rhs)

lemma checkYieldPt3DRat_sound (ym : YieldModel3DRat) (σ : Voigt6Q)
    (hok : checkYieldPt3DRat ym σ = true) :
    voigt6 (σ.1 : ℝ) (σ.2.1 : ℝ) (σ.2.2.1 : ℝ) (σ.2.2.2.1 : ℝ) (σ.2.2.2.2.1 : ℝ) (σ.2.2.2.2.2 : ℝ)
      ∈ ym.toRealSet := by
  have hJ2 : (sixJ2Q σ : ℝ) =
      sixJ2 (voigt6 (σ.1 : ℝ) (σ.2.1 : ℝ) (σ.2.2.1 : ℝ) (σ.2.2.2.1 : ℝ) (σ.2.2.2.2.1 : ℝ) (σ.2.2.2.2.2 : ℝ)) := by
    unfold sixJ2Q sixJ2 voigt6; push_cast; ring
  cases ym with
  | vonMises3D YSq =>
    unfold checkYieldPt3DRat at hok
    simp only [decide_eq_true_eq] at hok
    change yield3DVonMises (YSq : ℝ) _
    unfold yield3DVonMises
    have hR : (sixJ2Q σ : ℝ) ≤ ((2 * YSq : ℚ) : ℝ) := by exact_mod_cast hok
    rw [hJ2] at hR; push_cast at hR; exact hR
  | druckerPrager3D k a =>
    unfold checkYieldPt3DRat at hok
    simp only [Bool.and_eq_true, decide_eq_true_eq] at hok
    change yield3DDruckerPrager (k : ℝ) (a : ℝ) _
    have htr : trace3D (voigt6 (σ.1 : ℝ) (σ.2.1 : ℝ) (σ.2.2.1 : ℝ)
        (σ.2.2.2.1 : ℝ) (σ.2.2.2.2.1 : ℝ) (σ.2.2.2.2.2 : ℝ)) =
        (σ.1 : ℝ) + (σ.2.1 : ℝ) + (σ.2.2.1 : ℝ) := rfl
    unfold yield3DDruckerPrager
    rw [htr]
    have h1 : (0 : ℝ) ≤ ((k - a * (σ.1 + σ.2.1 + σ.2.2.1) : ℚ) : ℝ) := by exact_mod_cast hok.1
    have h2 : (sixJ2Q σ : ℝ) ≤ ((6 * (k - a * (σ.1 + σ.2.1 + σ.2.2.1)) *
        (k - a * (σ.1 + σ.2.1 + σ.2.2.1)) : ℚ) : ℝ) := by exact_mod_cast hok.2
    rw [hJ2] at h2
    push_cast at h1 h2
    have hsq : 6 * ((k : ℝ) - (a : ℝ) * ((σ.1 : ℝ) + (σ.2.1 : ℝ) + (σ.2.2.1 : ℝ))) ^ 2 =
        6 * ((k : ℝ) - (a : ℝ) * ((σ.1 : ℝ) + (σ.2.1 : ℝ) + (σ.2.2.1 : ℝ))) *
          ((k : ℝ) - (a : ℝ) * ((σ.1 : ℝ) + (σ.2.1 : ℝ) + (σ.2.2.1 : ℝ))) := by ring
    exact ⟨by linarith, by linarith⟩

structure LimitNode3DRat where
  x : ℚ
  y : ℚ
  z : ℚ
  fixX : Bool
  fixY : Bool
  fixZ : Bool
  deriving Repr, DecidableEq

inductive LimitFaceBCRat
  | dirichlet
  | neumann (wDead0 wDead1 wDead2 wLive0 wLive1 wLive2 : ℚ)
  deriving Repr, DecidableEq

def LimitFaceBCRat.toReal : LimitFaceBCRat → LimitFaceCompBC3D
  | .dirichlet => .dirichlet
  | .neumann d0 d1 d2 l0 l1 l2 => .neumann (d0 : ℝ) (d1 : ℝ) (d2 : ℝ) (l0 : ℝ) (l1 : ℝ) (l2 : ℝ)

inductive LimitHalfFaceRoleRat
  | interior (mateT mateF p0 p1 p2 : Nat)
  | boundary (bcX bcY bcZ : LimitFaceBCRat)
  deriving Repr, DecidableEq

structure LimitTetSpec3DRat where
  v0 : Nat
  v1 : Nat
  v2 : Nat
  v3 : Nat
  bDeadX : ℚ
  bDeadY : ℚ
  bDeadZ : ℚ
  bLiveX : ℚ
  bLiveY : ℚ
  bLiveZ : ℚ
  role0 : LimitHalfFaceRoleRat
  role1 : LimitHalfFaceRoleRat
  role2 : LimitHalfFaceRoleRat
  role3 : LimitHalfFaceRoleRat
  deriving Repr, DecidableEq

structure LimitTet3DRat where
  v0 : Nat
  v1 : Nat
  v2 : Nat
  v3 : Nat
  bDeadX : ℚ
  bDeadY : ℚ
  bDeadZ : ℚ
  bLiveX : ℚ
  bLiveY : ℚ
  bLiveZ : ℚ
  role0 : LimitHalfFaceRoleRat
  role1 : LimitHalfFaceRoleRat
  role2 : LimitHalfFaceRoleRat
  role3 : LimitHalfFaceRoleRat
  sig0 : Voigt6Q
  sig1 : Voigt6Q
  sig2 : Voigt6Q
  sig3 : Voigt6Q
  deriving Repr, DecidableEq

structure LimitInstance3DRat where
  yieldModel : YieldModel3DRat
  nodes : Array LimitNode3DRat
  tets : Array LimitTetSpec3DRat
  deriving Repr, DecidableEq

structure LimitCert3DRat where
  yieldModel : YieldModel3DRat
  nodes : Array LimitNode3DRat
  tets : Array LimitTet3DRat
  claimedLam : ℚ
  deriving Repr, DecidableEq

def LimitCert3DRat.toInstance (cert : LimitCert3DRat) : LimitInstance3DRat where
  yieldModel := cert.yieldModel
  nodes := cert.nodes
  tets := cert.tets.map (fun t =>
    { v0 := t.v0, v1 := t.v1, v2 := t.v2, v3 := t.v3,
      bDeadX := t.bDeadX, bDeadY := t.bDeadY, bDeadZ := t.bDeadZ,
      bLiveX := t.bLiveX, bLiveY := t.bLiveY, bLiveZ := t.bLiveZ,
      role0 := t.role0, role1 := t.role1, role2 := t.role2, role3 := t.role3 })

def getLimitNode3D (nodes : Array LimitNode3DRat) (i : Nat) : LimitNode3DRat :=
  if h : i < nodes.size then nodes[i]
  else { x := 0, y := 0, z := 0, fixX := false, fixY := false, fixZ := false }

def limTetVIdx (t : LimitTet3DRat) : Fin 4 → Nat
  | ⟨0, _⟩ => t.v0 | ⟨1, _⟩ => t.v1 | ⟨2, _⟩ => t.v2 | ⟨3, _⟩ => t.v3

def limTetRole (t : LimitTet3DRat) : Fin 4 → LimitHalfFaceRoleRat
  | ⟨0, _⟩ => t.role0 | ⟨1, _⟩ => t.role1 | ⟨2, _⟩ => t.role2 | ⟨3, _⟩ => t.role3

def limTetSig (t : LimitTet3DRat) : Fin 4 → Voigt6Q
  | ⟨0, _⟩ => t.sig0 | ⟨1, _⟩ => t.sig1 | ⟨2, _⟩ => t.sig2 | ⟨3, _⟩ => t.sig3

def limTetSpecVIdx (t : LimitTetSpec3DRat) : Fin 4 → Nat
  | ⟨0, _⟩ => t.v0 | ⟨1, _⟩ => t.v1 | ⟨2, _⟩ => t.v2 | ⟨3, _⟩ => t.v3

def limTetSpecRole (t : LimitTetSpec3DRat) : Fin 4 → LimitHalfFaceRoleRat
  | ⟨0, _⟩ => t.role0 | ⟨1, _⟩ => t.role1 | ⟨2, _⟩ => t.role2 | ⟨3, _⟩ => t.role3

def limNodeCoord3D (nodes : Array LimitNode3DRat) (i : Nat) : Vec3DQ :=
  let nd := getLimitNode3D nodes i
  (nd.x, nd.y, nd.z)

def limTetSixVolQ (nodes : Array LimitNode3DRat) (t : LimitTet3DRat) : ℚ :=
  let p0 := limNodeCoord3D nodes t.v0
  let p1 := limNodeCoord3D nodes t.v1
  let p2 := limNodeCoord3D nodes t.v2
  let p3 := limNodeCoord3D nodes t.v3
  dot3Q (sub3Q p1 p0) (cross3Q (sub3Q p2 p0) (sub3Q p3 p0))

def limTetFaceNormalQ (nodes : Array LimitNode3DRat) (t : LimitTet3DRat) (f : Fin 4) : Vec3DQ :=
  let a := limNodeCoord3D nodes (limTetVIdx t (tetFaceVerts f 0))
  let b := limNodeCoord3D nodes (limTetVIdx t (tetFaceVerts f 1))
  let c := limNodeCoord3D nodes (limTetVIdx t (tetFaceVerts f 2))
  cross3Q (sub3Q b a) (sub3Q c a)

def checkLimitTetValid3D (nodes : Array LimitNode3DRat) (t : LimitTet3DRat) : Bool :=
  decide (t.v0 < nodes.size) && decide (t.v1 < nodes.size) &&
  decide (t.v2 < nodes.size) && decide (t.v3 < nodes.size) &&
  decide ((0 : ℚ) < limTetSixVolQ nodes t)

def checkLimitTetEquil3D (nodes : Array LimitNode3DRat) (lam : ℚ) (t : LimitTet3DRat) : Bool :=
  let t0 := stressTractionQ3 t.sig0 (limTetFaceNormalQ nodes t 0)
  let t1 := stressTractionQ3 t.sig1 (limTetFaceNormalQ nodes t 1)
  let t2 := stressTractionQ3 t.sig2 (limTetFaceNormalQ nodes t 2)
  let t3 := stressTractionQ3 t.sig3 (limTetFaceNormalQ nodes t 3)
  let V6 := limTetSixVolQ nodes t
  decide (t0.1 + t1.1 + t2.1 + t3.1 = V6 * (t.bDeadX + lam * t.bLiveX)) &&
  decide (t0.2.1 + t1.2.1 + t2.2.1 + t3.2.1 = V6 * (t.bDeadY + lam * t.bLiveY)) &&
  decide (t0.2.2 + t1.2.2 + t2.2.2 + t3.2.2 = V6 * (t.bDeadZ + lam * t.bLiveZ))

def checkLimitFaceCompBC3D (nodes : Array LimitNode3DRat) (lam : ℚ) (t : LimitTet3DRat) (f : Fin 4)
    (comp : Fin 3) (bc : LimitFaceBCRat) : Bool :=
  match bc with
  | .dirichlet =>
    let n0 := getLimitNode3D nodes (limTetVIdx t (tetFaceVerts f 0))
    let n1 := getLimitNode3D nodes (limTetVIdx t (tetFaceVerts f 1))
    let n2 := getLimitNode3D nodes (limTetVIdx t (tetFaceVerts f 2))
    match comp with
    | ⟨0, _⟩ => n0.fixX && n1.fixX && n2.fixX
    | ⟨1, _⟩ => n0.fixY && n1.fixY && n2.fixY
    | ⟨2, _⟩ => n0.fixZ && n1.fixZ && n2.fixZ
  | .neumann d0 d1 d2 l0 l1 l2 =>
    let ν := limTetFaceNormalQ nodes t f
    let tr0 := vec3DQGet (stressTractionQ3 (limTetSig t (tetFaceVerts f 0)) ν) comp
    let tr1 := vec3DQGet (stressTractionQ3 (limTetSig t (tetFaceVerts f 1)) ν) comp
    let tr2 := vec3DQGet (stressTractionQ3 (limTetSig t (tetFaceVerts f 2)) ν) comp
    decide (tr0 = d0 + lam * l0) &&
    decide (tr1 = d1 + lam * l1) &&
    decide (tr2 = d2 + lam * l2)

def checkLimitHalfFace3D (cert : LimitCert3DRat) (t : Fin cert.tets.size) (f : Fin 4) : Bool :=
  let tet := cert.tets[t]
  match limTetRole tet f with
  | .boundary bcX bcY bcZ =>
    checkLimitFaceCompBC3D cert.nodes cert.claimedLam tet f 0 bcX &&
    checkLimitFaceCompBC3D cert.nodes cert.claimedLam tet f 1 bcY &&
    checkLimitFaceCompBC3D cert.nodes cert.claimedLam tet f 2 bcZ
  | .interior mt mf p0 p1 p2 =>
    if hmt : mt < cert.tets.size then
      if hmf : mf < 4 then
        if hp0 : p0 < 3 then
          if hp1 : p1 < 3 then
            if hp2 : p2 < 3 then
              let tet' := cert.tets[mt]
              let f' : Fin 4 := ⟨mf, hmf⟩
              let fp0 : Fin 3 := ⟨p0, hp0⟩
              let fp1 : Fin 3 := ⟨p1, hp1⟩
              let fp2 : Fin 3 := ⟨p2, hp2⟩
              match limTetRole tet' f' with
              | .interior mt2 mf2 _ _ _ =>
                let ν := limTetFaceNormalQ cert.nodes tet f
                let ν' := limTetFaceNormalQ cert.nodes tet' f'
                let t0 := stressTractionQ3 (limTetSig tet (tetFaceVerts f 0)) ν
                let t1 := stressTractionQ3 (limTetSig tet (tetFaceVerts f 1)) ν
                let t2 := stressTractionQ3 (limTetSig tet (tetFaceVerts f 2)) ν
                let t0' := stressTractionQ3 (limTetSig tet' (tetFaceVerts f' fp0)) ν'
                let t1' := stressTractionQ3 (limTetSig tet' (tetFaceVerts f' fp1)) ν'
                let t2' := stressTractionQ3 (limTetSig tet' (tetFaceVerts f' fp2)) ν'
                decide (mt2 = t.val) && decide (mf2 = f.val) &&
                isOddPerm3Nat p0 p1 p2 &&
                decide (limTetVIdx tet (tetFaceVerts f 0) = limTetVIdx tet' (tetFaceVerts f' fp0)) &&
                decide (limTetVIdx tet (tetFaceVerts f 1) = limTetVIdx tet' (tetFaceVerts f' fp1)) &&
                decide (limTetVIdx tet (tetFaceVerts f 2) = limTetVIdx tet' (tetFaceVerts f' fp2)) &&
                decide (t0.1 + t0'.1 = 0) && decide (t0.2.1 + t0'.2.1 = 0) && decide (t0.2.2 + t0'.2.2 = 0) &&
                decide (t1.1 + t1'.1 = 0) && decide (t1.2.1 + t1'.2.1 = 0) && decide (t1.2.2 + t1'.2.2 = 0) &&
                decide (t2.1 + t2'.1 = 0) && decide (t2.2.1 + t2'.2.1 = 0) && decide (t2.2.2 + t2'.2.2 = 0)
              | .boundary _ _ _ => false
            else false
          else false
        else false
      else false
    else false

def checkLimitTetYield3D (ym : YieldModel3DRat) (t : LimitTet3DRat) : Bool :=
  checkYieldPt3DRat ym t.sig0 && checkYieldPt3DRat ym t.sig1 &&
  checkYieldPt3DRat ym t.sig2 && checkYieldPt3DRat ym t.sig3

/-- Strict combinatorial manifold face incidence for 3D limit meshes:
- Every boundary half-face has multiplicity 1 (no hidden interior face);
- Every interior half-face `(t, f) ↔ (t', f')` has multiplicity 2 (no 3-way non-manifold face). -/
def ValidFaceIncidenceLimit3D {n m : Nat} (P : LimitProblem3D n m) : Prop :=
  (∀ (t t' : Fin m) (f f' : Fin 4) (bcX bcY bcZ : LimitFaceCompBC3D),
    P.role t f = .boundary bcX bcY bcZ →
    (t ≠ t' ∨ f ≠ f') →
    ¬ (sort3Nat (P.vIdx t (tetFaceVerts f 0)).val (P.vIdx t (tetFaceVerts f 1)).val
                (P.vIdx t (tetFaceVerts f 2)).val =
       sort3Nat (P.vIdx t' (tetFaceVerts f' 0)).val (P.vIdx t' (tetFaceVerts f' 1)).val
                (P.vIdx t' (tetFaceVerts f' 2)).val)) ∧
  (∀ (t mt t' : Fin m) (f mf f' : Fin 4) (p0 p1 p2 : Fin 3),
    P.role t f = .interior mt mf p0 p1 p2 →
    (t' ≠ t ∨ f' ≠ f) → (t' ≠ mt ∨ f' ≠ mf) →
    ¬ (sort3Nat (P.vIdx t (tetFaceVerts f 0)).val (P.vIdx t (tetFaceVerts f 1)).val
                (P.vIdx t (tetFaceVerts f 2)).val =
       sort3Nat (P.vIdx t' (tetFaceVerts f' 0)).val (P.vIdx t' (tetFaceVerts f' 1)).val
                (P.vIdx t' (tetFaceVerts f' 2)).val))

def buildLimitFaceBuckets3D (cert : LimitCert3DRat) : Array (List (Nat × Nat × Nat × Nat)) :=
  (List.finRange cert.tets.size).foldl (fun acc t =>
    (List.finRange 4).foldl (fun acc2 f =>
      let key := sort3Nat
        (limTetVIdx cert.tets[t] (tetFaceVerts f 0))
        (limTetVIdx cert.tets[t] (tetFaceVerts f 1))
        (limTetVIdx cert.tets[t] (tetFaceVerts f 2))
      if h : key.1 < acc2.size then
        acc2.set key.1 ((key.2.1, key.2.2, t.val, f.val) :: acc2[key.1]) h
      else acc2) acc) (Array.replicate cert.nodes.size [])

def checkValidFaceIncidence3DRat (cert : LimitCert3DRat) : Bool :=
  let buckets := buildLimitFaceBuckets3D cert
  (List.finRange cert.tets.size).all (fun t =>
    (List.finRange 4).all (fun f =>
      let key := sort3Nat
        (limTetVIdx cert.tets[t] (tetFaceVerts f 0))
        (limTetVIdx cert.tets[t] (tetFaceVerts f 1))
        (limTetVIdx cert.tets[t] (tetFaceVerts f 2))
      if h : key.1 < buckets.size then
        match limTetRole cert.tets[t] f with
        | .boundary _ _ _ =>
          (buckets[key.1]).all (fun (m', h', t', f') =>
            if decide (t' = t.val) && decide (f' = f.val) then true
            else !(decide (m' = key.2.1) && decide (h' = key.2.2)))
        | .interior mt mf _ _ _ =>
          (buckets[key.1]).all (fun (m', h', t', f') =>
            if (decide (t' = t.val) && decide (f' = f.val)) ||
               (decide (t' = mt) && decide (f' = mf)) then true
            else !(decide (m' = key.2.1) && decide (h' = key.2.2)))
      else false))

def faceBCHasLive3D : LimitFaceBCRat → Bool
  | .dirichlet => false
  | .neumann _ _ _ l0 l1 l2 => decide (l0 ≠ 0) || decide (l1 ≠ 0) || decide (l2 ≠ 0)

def halfFaceRoleHasLive3D : LimitHalfFaceRoleRat → Bool
  | .interior _ _ _ _ _ => false
  | .boundary bcX bcY bcZ => faceBCHasLive3D bcX || faceBCHasLive3D bcY || faceBCHasLive3D bcZ

/-- Non-degenerate live-load guard for 3D limit certificates (rejects zero-live-load problems
where `λ` drops out of all equilibrium equations and `staticMultiplier = ⊤`). -/
def hasNonzeroLiveLoad3D (cert : LimitCert3DRat) : Bool :=
  (List.finRange cert.tets.size).any (fun t =>
    let tet := cert.tets[t]
    decide (tet.bLiveX ≠ 0) || decide (tet.bLiveY ≠ 0) || decide (tet.bLiveZ ≠ 0) ||
    halfFaceRoleHasLive3D tet.role0 || halfFaceRoleHasLive3D tet.role1 ||
    halfFaceRoleHasLive3D tet.role2 || halfFaceRoleHasLive3D tet.role3)

/-- Complete zero-tolerance exact-`ℚ` 3D mesh static limit verifier (including non-empty mesh,
physical yield-parameter bounds, and non-zero live-load guard). -/
def checkLimitCert3DRat (cert : LimitCert3DRat) : Bool :=
  decide (0 < cert.tets.size) &&
  checkYieldModel3DRat cert.yieldModel &&
  hasNonzeroLiveLoad3D cert &&
  (List.finRange cert.tets.size).all (fun t => checkLimitTetValid3D cert.nodes cert.tets[t]) &&
  (List.finRange cert.tets.size).all (fun t => checkLimitTetEquil3D cert.nodes cert.claimedLam cert.tets[t]) &&
  (List.finRange cert.tets.size).all (fun t => (List.finRange 4).all (fun f => checkLimitHalfFace3D cert t f)) &&
  checkValidFaceIncidence3DRat cert &&
  (List.finRange cert.tets.size).all (fun t => checkLimitTetYield3D cert.yieldModel cert.tets[t])

/-- Instance-bound 3D continuum static limit verifier (`cert.toInstance = inst`). -/
def checkLimit3DWithInstance (inst : LimitInstance3DRat) (cert : LimitCert3DRat) : Bool :=
  (cert.toInstance == inst) && checkLimitCert3DRat cert

/-! ### 3D Limit Verifier Soundness Proofs -/

private lemma limTetVIdx_lt {nodes : Array LimitNode3DRat} {t : LimitTet3DRat}
    (hv : checkLimitTetValid3D nodes t = true) (k : Fin 4) :
    limTetVIdx t k < nodes.size := by
  unfold checkLimitTetValid3D at hv
  simp only [Bool.and_eq_true, decide_eq_true_eq] at hv
  fin_cases k <;> simp only [limTetVIdx] <;> tauto

private lemma checkLimitHalfFace3D_bounds (cert : LimitCert3DRat)
    (t : Fin cert.tets.size) (f : Fin 4) (mt mf p0 p1 p2 : Nat)
    (hr : limTetRole cert.tets[t] f = .interior mt mf p0 p1 p2)
    (hok : checkLimitHalfFace3D cert t f = true) :
    mt < cert.tets.size ∧ mf < 4 ∧ p0 < 3 ∧ p1 < 3 ∧ p2 < 3 := by
  unfold checkLimitHalfFace3D at hok; dsimp only at hok; rw [hr] at hok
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

noncomputable def LimitCert3DRat.toRealProblem (cert : LimitCert3DRat)
    (hvalid : ∀ t : Fin cert.tets.size, checkLimitTetValid3D cert.nodes cert.tets[t] = true)
    (hrole : ∀ (t : Fin cert.tets.size) (f : Fin 4), checkLimitHalfFace3D cert t f = true) :
    LimitProblem3D cert.nodes.size cert.tets.size where
  coords := fun i => vec3d ((getLimitNode3D cert.nodes i.val).x : ℝ)
                           ((getLimitNode3D cert.nodes i.val).y : ℝ)
                           ((getLimitNode3D cert.nodes i.val).z : ℝ)
  vIdx := fun t k => ⟨limTetVIdx cert.tets[t] k, limTetVIdx_lt (hvalid t) k⟩
  vol_pos := fun t => by
    have hv := hvalid t
    unfold checkLimitTetValid3D at hv
    simp only [Bool.and_eq_true, decide_eq_true_eq] at hv
    have hV6R : (0 : ℝ) < (limTetSixVolQ cert.nodes cert.tets[t] : ℝ) := by exact_mod_cast hv.2
    have heq : (TetGeom.mk (fun k => vec3d ((getLimitNode3D cert.nodes (limTetVIdx cert.tets[t] k)).x : ℝ)
        ((getLimitNode3D cert.nodes (limTetVIdx cert.tets[t] k)).y : ℝ)
        ((getLimitNode3D cert.nodes (limTetVIdx cert.tets[t] k)).z : ℝ))).sixVol =
        (limTetSixVolQ cert.nodes cert.tets[t] : ℝ) := by
      unfold TetGeom.sixVol dot3D cross3D limTetSixVolQ dot3Q cross3Q sub3Q limNodeCoord3D
      simp only [vec3d, Pi.sub_apply, limTetVIdx]
      push_cast; ring
    rw [heq]; exact hV6R
  bodyDead := fun t => vec3d (cert.tets[t].bDeadX : ℝ) (cert.tets[t].bDeadY : ℝ) (cert.tets[t].bDeadZ : ℝ)
  bodyLive := fun t => vec3d (cert.tets[t].bLiveX : ℝ) (cert.tets[t].bLiveY : ℝ) (cert.tets[t].bLiveZ : ℝ)
  fix := fun i c =>
    match c with
    | ⟨0, _⟩ => (getLimitNode3D cert.nodes i.val).fixX
    | ⟨1, _⟩ => (getLimitNode3D cert.nodes i.val).fixY
    | ⟨2, _⟩ => (getLimitNode3D cert.nodes i.val).fixZ
  role := fun t f =>
    match hr : limTetRole cert.tets[t] f with
    | .boundary bcX bcY bcZ => .boundary bcX.toReal bcY.toReal bcZ.toReal
    | .interior mt mf p0 p1 p2 =>
      have hb := checkLimitHalfFace3D_bounds cert t f mt mf p0 p1 p2 hr (hrole t f)
      .interior ⟨mt, hb.1⟩ ⟨mf, hb.2.1⟩ ⟨p0, hb.2.2.1⟩ ⟨p1, hb.2.2.2.1⟩ ⟨p2, hb.2.2.2.2⟩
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
      unfold checkLimitHalfFace3D at hrf; dsimp only at hrf; rw [hr] at hrf
      simp only [t'.isLt, f'.isLt, p0.isLt, p1.isLt, p2.isLt, ↓reduceDIte, Fin.eta] at hrf
      split at hrf
      · rename_i mt2 mf2 r0 r1 r2 hr'
        change limTetRole cert.tets[t'] f' = LimitHalfFaceRoleRat.interior mt2 mf2 r0 r1 r2 at hr'
        simp only [Bool.and_eq_true, decide_eq_true_eq] at hrf
        rcases hrf with ⟨⟨⟨⟨⟨⟨⟨⟨⟨⟨⟨⟨⟨⟨hmt2_v, hmf2_v⟩, hodd_b⟩, hv0⟩, hv1⟩, hv2⟩, _⟩, _⟩, _⟩, _⟩, _⟩, _⟩, _⟩, _⟩, _⟩
        have hodd : isOddPerm3 p0 p1 p2 := isOddPerm3_of_nat hodd_b
        have hdist := isOddPerm3_distinct hodd
        have hr_bounds := checkLimitHalfFace3D_bounds cert t' f' mt2 mf2 r0 r1 r2 hr' (hrole t' f')
        refine ⟨⟨r0, hr_bounds.2.2.1⟩, ⟨r1, hr_bounds.2.2.2.1⟩, ⟨r2, hr_bounds.2.2.2.2⟩,
          ?_, Fin.ext hv0, Fin.ext hv1, Fin.ext hv2, hdist.1, hdist.2.1, hdist.2.2, hodd⟩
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
      unfold checkLimitHalfFace3D at hrf; dsimp only at hrf; rw [hr] at hrf
      simp only [Bool.and_eq_true] at hrf
      refine ⟨?_, ?_, ?_⟩
      · intro hx; cases bX with
        | neumann _ _ _ _ _ _ => simp [LimitFaceBCRat.toReal] at hx
        | dirichlet =>
          have hok := hrf.1.1; unfold checkLimitFaceCompBC3D at hok
          simp only [Bool.and_eq_true] at hok
          intro k; fin_cases k <;> dsimp only <;> tauto
      · intro hy; cases bY with
        | neumann _ _ _ _ _ _ => simp [LimitFaceBCRat.toReal] at hy
        | dirichlet =>
          have hok := hrf.1.2; unfold checkLimitFaceCompBC3D at hok
          simp only [Bool.and_eq_true] at hok
          intro k; fin_cases k <;> dsimp only <;> tauto
      · intro hz; cases bZ with
        | neumann _ _ _ _ _ _ => simp [LimitFaceBCRat.toReal] at hz
        | dirichlet =>
          have hok := hrf.2; unfold checkLimitFaceCompBC3D at hok
          simp only [Bool.and_eq_true] at hok
          intro k; fin_cases k <;> dsimp only <;> tauto
    · cases hrole_eq
  yieldSet := cert.yieldModel.toRealSet
  yield_convex := cert.yieldModel.toRealSet_convex

noncomputable def LimitCert3DRat.toRealSig (cert : LimitCert3DRat) : MeshStress3D cert.tets.size :=
  fun t k =>
    let s := limTetSig cert.tets[t] k
    voigt6 (s.1 : ℝ) (s.2.1 : ℝ) (s.2.2.1 : ℝ) (s.2.2.2.1 : ℝ) (s.2.2.2.2.1 : ℝ) (s.2.2.2.2.2 : ℝ)

def limitHalfFaceRoleMatches3D {m : Nat} : LimitHalfFaceRole3D m → LimitHalfFaceRoleRat → Prop
  | .boundary bcX bcY bcZ, .boundary bX bY bZ =>
      bcX = bX.toReal ∧ bcY = bY.toReal ∧ bcZ = bZ.toReal
  | .interior mt mf p0 p1 p2, .interior mt' mf' p0' p1' p2' =>
      mt.val = mt' ∧ mf.val = mf' ∧ p0.val = p0' ∧ p1.val = p1' ∧ p2.val = p2'
  | _, _ => False

/-- Exact field-by-field correspondence tying EVERY node coordinate, Dirichlet mask, tetrahedral
corner connectivity, dead/live body force, face role, and yield set of `P : LimitProblem3D n m`
directly to `inst`. -/
def limitProblem3DMatchesInstance (inst : LimitInstance3DRat) {n m : Nat}
    (P : LimitProblem3D n m) : Prop :=
  P.yieldSet = inst.yieldModel.toRealSet ∧
  ∃ (hn : n = inst.nodes.size) (hm : m = inst.tets.size),
    (∀ i : Fin n,
      let nd := inst.nodes[i.val]'(hn ▸ i.isLt)
      P.coords i = vec3d (nd.x : ℝ) (nd.y : ℝ) (nd.z : ℝ) ∧
      P.fix i 0 = nd.fixX ∧ P.fix i 1 = nd.fixY ∧ P.fix i 2 = nd.fixZ) ∧
    (∀ t : Fin m,
      let ts := inst.tets[t.val]'(hm ▸ t.isLt)
      (∀ k : Fin 4, (P.vIdx t k).val = limTetSpecVIdx ts k) ∧
      P.bodyDead t = vec3d (ts.bDeadX : ℝ) (ts.bDeadY : ℝ) (ts.bDeadZ : ℝ) ∧
      P.bodyLive t = vec3d (ts.bLiveX : ℝ) (ts.bLiveY : ℝ) (ts.bLiveZ : ℝ) ∧
      (∀ f : Fin 4, limitHalfFaceRoleMatches3D (P.role t f) (limTetSpecRole ts f)))

private lemma toRealProblem3D_matches_toInstance (cert : LimitCert3DRat)
    (hvalid : ∀ t : Fin cert.tets.size, checkLimitTetValid3D cert.nodes cert.tets[t] = true)
    (hrole : ∀ (t : Fin cert.tets.size) (f : Fin 4), checkLimitHalfFace3D cert t f = true) :
    limitProblem3DMatchesInstance cert.toInstance (cert.toRealProblem hvalid hrole) := by
  have hm : cert.tets.size = cert.toInstance.tets.size := by simp [LimitCert3DRat.toInstance]
  refine ⟨rfl, rfl, hm, ?_, ?_⟩
  · intro i
    dsimp only [LimitCert3DRat.toRealProblem, LimitCert3DRat.toInstance, getLimitNode3D]
    simp only [i.isLt, ↓reduceDIte]
    exact ⟨rfl, rfl, rfl, rfl⟩
  · intro t
    have hts : cert.toInstance.tets[t.val]'(hm ▸ t.isLt) =
        { v0 := cert.tets[t.val].v0, v1 := cert.tets[t.val].v1,
          v2 := cert.tets[t.val].v2, v3 := cert.tets[t.val].v3,
          bDeadX := cert.tets[t.val].bDeadX, bDeadY := cert.tets[t.val].bDeadY,
          bDeadZ := cert.tets[t.val].bDeadZ, bLiveX := cert.tets[t.val].bLiveX,
          bLiveY := cert.tets[t.val].bLiveY, bLiveZ := cert.tets[t.val].bLiveZ,
          role0 := cert.tets[t.val].role0, role1 := cert.tets[t.val].role1,
          role2 := cert.tets[t.val].role2, role3 := cert.tets[t.val].role3 } :=
      Array.getElem_map ..
    dsimp only [LimitCert3DRat.toRealProblem]
    rw [hts]
    refine ⟨?_, rfl, rfl, ?_⟩
    · intro k; fin_cases k <;> rfl
    · intro f
      have hrf : limTetSpecRole
          { v0 := cert.tets[t.val].v0, v1 := cert.tets[t.val].v1,
            v2 := cert.tets[t.val].v2, v3 := cert.tets[t.val].v3,
            bDeadX := cert.tets[t.val].bDeadX, bDeadY := cert.tets[t.val].bDeadY,
            bDeadZ := cert.tets[t.val].bDeadZ, bLiveX := cert.tets[t.val].bLiveX,
            bLiveY := cert.tets[t.val].bLiveY, bLiveZ := cert.tets[t.val].bLiveZ,
            role0 := cert.tets[t.val].role0, role1 := cert.tets[t.val].role1,
            role2 := cert.tets[t.val].role2, role3 := cert.tets[t.val].role3 } f =
          limTetRole cert.tets[t] f := by
        fin_cases f <;> rfl
      rw [hrf]
      split
      · rename_i bX bY bZ hr
        conv_rhs => rw [hr]
        exact ⟨rfl, rfl, rfl⟩
      · rename_i mt mf p0 p1 p2 hr
        conv_rhs => rw [hr]
        exact ⟨rfl, rfl, rfl, rfl, rfl⟩

private lemma sort3Nat_fst_le_first (a b c : Nat) : (sort3Nat a b c).1 ≤ a := by
  unfold sort3Nat
  by_cases h1 : a ≤ b
  · simp only [h1, ↓reduceIte]
    by_cases h2 : b ≤ c
    · simp [h2]
    · simp only [h2, ↓reduceIte]
      by_cases h3 : a ≤ c
      · simp [h3]
      · simp [h3]; omega
  · simp only [h1, ↓reduceIte]
    by_cases h2 : a ≤ c
    · simp [h2]; omega
    · simp only [h2, ↓reduceIte]
      by_cases h3 : b ≤ c
      · simp [h3]; omega
      · simp [h3]; omega

private lemma buildLimitFaceBuckets3D_sound (cert : LimitCert3DRat)
    (hvalid : ∀ t : Fin cert.tets.size, checkLimitTetValid3D cert.nodes cert.tets[t] = true) :
    (buildLimitFaceBuckets3D cert).size = cert.nodes.size ∧
    ∀ (t : Fin cert.tets.size) (f : Fin 4),
      let key := sort3Nat
        (limTetVIdx cert.tets[t] (tetFaceVerts f 0))
        (limTetVIdx cert.tets[t] (tetFaceVerts f 1))
        (limTetVIdx cert.tets[t] (tetFaceVerts f 2))
      ∃ hlo : key.1 < (buildLimitFaceBuckets3D cert).size,
        (key.2.1, key.2.2, t.val, f.val) ∈ (buildLimitFaceBuckets3D cert)[key.1] := by
  let stepF : Fin cert.tets.size → Array (List (Nat × Nat × Nat × Nat)) → Fin 4 →
      Array (List (Nat × Nat × Nat × Nat)) := fun t acc f =>
    let key := sort3Nat
      (limTetVIdx cert.tets[t] (tetFaceVerts f 0))
      (limTetVIdx cert.tets[t] (tetFaceVerts f 1))
      (limTetVIdx cert.tets[t] (tetFaceVerts f 2))
    if h : key.1 < acc.size then acc.set key.1 ((key.2.1, key.2.2, t.val, f.val) :: acc[key.1]) h else acc
  have hstepF_size : ∀ t a f, (stepF t a f).size = a.size := by
    intro t a f; dsimp only [stepF]; split <;> simp
  have hstepF_mono : ∀ t a f idx (h1 : idx < a.size) (h2 : idx < (stepF t a f).size) x,
      x ∈ a[idx] → x ∈ (stepF t a f)[idx] := by
    intro t a f idx h1 h2 x hx; dsimp only [stepF] at h2 ⊢
    split
    · rename_i hlo; rw [Array.getElem_set]; split
      · rename_i heq; subst heq; exact List.mem_cons_of_mem _ hx
      · exact hx
    · exact hx
  let stepT : Array (List (Nat × Nat × Nat × Nat)) → Fin cert.tets.size →
      Array (List (Nat × Nat × Nat × Nat)) := fun acc t => (List.finRange 4).foldl (stepF t) acc
  have hstepT_size : ∀ a t, (stepT a t).size = a.size :=
    fun a t => (foldl_bucket_size_and_mem_lim (stepF t) (hstepF_size t) (hstepF_mono t) (List.finRange 4) a).1
  have hstepT_mono : ∀ a t idx (h1 : idx < a.size) (h2 : idx < (stepT a t).size) x,
      x ∈ a[idx] → x ∈ (stepT a t)[idx] :=
    fun a t => (foldl_bucket_size_and_mem_lim (stepF t) (hstepF_size t) (hstepF_mono t) (List.finRange 4) a).2
  have hinit_size : (Array.replicate cert.nodes.size ([] : List (Nat × Nat × Nat × Nat))).size = cert.nodes.size :=
    Array.size_replicate
  have hfinal_size : (buildLimitFaceBuckets3D cert).size = cert.nodes.size := by
    unfold buildLimitFaceBuckets3D
    rw [(foldl_bucket_size_and_mem_lim stepT hstepT_size hstepT_mono (List.finRange cert.tets.size) _).1, hinit_size]
  refine ⟨hfinal_size, ?_⟩
  intro t f
  set key := sort3Nat (limTetVIdx cert.tets[t] (tetFaceVerts f 0))
    (limTetVIdx cert.tets[t] (tetFaceVerts f 1))
    (limTetVIdx cert.tets[t] (tetFaceVerts f 2))
  have hlt0 : limTetVIdx cert.tets[t] (tetFaceVerts f 0) < cert.nodes.size :=
    limTetVIdx_lt (hvalid t) (tetFaceVerts f 0)
  have hlo_n : key.1 < cert.nodes.size := lt_of_le_of_lt (sort3Nat_fst_le_first _ _ _) hlt0
  have hlo_lt : key.1 < (buildLimitFaceBuckets3D cert).size := by rw [hfinal_size]; exact hlo_n
  refine ⟨hlo_lt, ?_⟩
  unfold buildLimitFaceBuckets3D
  refine foldl_bucket_mem_of_ins_lim stepT hstepT_size hstepT_mono (List.finRange cert.tets.size) t
    (List.mem_finRange t) key.1 (key.2.1, key.2.2, t.val, f.val)
    (Array.replicate cert.nodes.size []) (by rw [hinit_size]; exact hlo_n) hlo_lt ?_
  intro a' ha' ha''
  refine foldl_bucket_mem_of_ins_lim (stepF t) (hstepF_size t) (hstepF_mono t) (List.finRange 4) f
    (List.mem_finRange f) key.1 (key.2.1, key.2.2, t.val, f.val) a' ha' ha'' ?_
  intro a'' ha2 ha3
  change (key.2.1, key.2.2, t.val, f.val) ∈
    (if h : key.1 < a''.size then a''.set key.1 ((key.2.1, key.2.2, t.val, f.val) :: a''[key.1]) h else a'')[key.1]
  simp only [ha2, ↓reduceDIte, Array.getElem_set_self, List.mem_cons, true_or]

/-- **Theorem 10.4 (`checkValidFaceIncidence3DRat_sound`):**
Bucketed strict combinatorial manifold face incidence soundness for 3D limit meshes. -/
theorem checkValidFaceIncidence3DRat_sound (cert : LimitCert3DRat)
    (hvalid : ∀ t : Fin cert.tets.size, checkLimitTetValid3D cert.nodes cert.tets[t] = true)
    (hrole : ∀ (t : Fin cert.tets.size) (f : Fin 4), checkLimitHalfFace3D cert t f = true)
    (hinc : checkValidFaceIncidence3DRat cert = true) :
    ValidFaceIncidenceLimit3D (cert.toRealProblem hvalid hrole) := by
  rcases buildLimitFaceBuckets3D_sound cert hvalid with ⟨_, hbmem⟩
  unfold checkValidFaceIncidence3DRat at hinc
  simp only [List.all_eq_true] at hinc
  constructor
  · intro t t' f f' bcX bcY bcZ hbroles hne hsame
    have ht := hinc t (List.mem_finRange t) f (List.mem_finRange f)
    dsimp only [LimitCert3DRat.toRealProblem] at hbroles hsame
    split at hbroles
    · rename_i bX bY bZ hr
      set key := sort3Nat (limTetVIdx cert.tets[t] (tetFaceVerts f 0))
        (limTetVIdx cert.tets[t] (tetFaceVerts f 1))
        (limTetVIdx cert.tets[t] (tetFaceVerts f 2))
      set key' := sort3Nat (limTetVIdx cert.tets[t'] (tetFaceVerts f' 0))
        (limTetVIdx cert.tets[t'] (tetFaceVerts f' 1))
        (limTetVIdx cert.tets[t'] (tetFaceVerts f' 2))
      have hkey_eq : key = key' := hsame
      rcases hbmem t' f' with ⟨hlo', hmem'⟩
      have hlo : key.1 < (buildLimitFaceBuckets3D cert).size := by rw [hkey_eq]; exact hlo'
      simp only [hlo, ↓reduceDIte, hr, List.all_eq_true] at ht
      have hmem_in : (key'.2.1, key'.2.2, t'.val, f'.val) ∈ (buildLimitFaceBuckets3D cert)[key.1] := by
        convert hmem' using 2; exact congrArg Prod.fst hkey_eq
      have hchk := ht _ hmem_in
      have hne_val : ¬ (t'.val = t.val ∧ f'.val = f.val) := by
        rintro ⟨h1, h2⟩; rcases hne with h | h
        · exact h (Fin.ext h1.symm)
        · exact h (Fin.ext h2.symm)
      have hcond : (decide (t'.val = t.val) && decide (f'.val = f.val)) = false := by
        cases h1 : decide (t'.val = t.val) <;> cases h2 : decide (f'.val = f.val) <;> simp_all
      simp only [hcond, Bool.false_eq_true, ↓reduceIte, Bool.not_eq_true',
        Bool.and_eq_false_iff, decide_eq_false_iff_not] at hchk
      rcases hchk with hm | hh
      · exact hm (congrArg (fun p => p.2.1) hkey_eq.symm)
      · exact hh (congrArg (fun p => p.2.2) hkey_eq.symm)
    · cases hbroles
  · intro t mt t' f mf f' p0 p1 p2 hiroles hne1 hne2 hsame
    have ht := hinc t (List.mem_finRange t) f (List.mem_finRange f)
    dsimp only [LimitCert3DRat.toRealProblem] at hiroles hsame
    split at hiroles
    · cases hiroles
    · rename_i mtN mfN q0 q1 q2 hr
      have hmt_eq : mtN = mt.val := by cases hiroles; rfl
      have hmf_eq : mfN = mf.val := by cases hiroles; rfl
      set key := sort3Nat (limTetVIdx cert.tets[t] (tetFaceVerts f 0))
        (limTetVIdx cert.tets[t] (tetFaceVerts f 1))
        (limTetVIdx cert.tets[t] (tetFaceVerts f 2))
      set key' := sort3Nat (limTetVIdx cert.tets[t'] (tetFaceVerts f' 0))
        (limTetVIdx cert.tets[t'] (tetFaceVerts f' 1))
        (limTetVIdx cert.tets[t'] (tetFaceVerts f' 2))
      have hkey_eq : key = key' := hsame
      rcases hbmem t' f' with ⟨hlo', hmem'⟩
      have hlo : key.1 < (buildLimitFaceBuckets3D cert).size := by rw [hkey_eq]; exact hlo'
      simp only [hlo, ↓reduceDIte, hr, List.all_eq_true] at ht
      have hmem_in : (key'.2.1, key'.2.2, t'.val, f'.val) ∈ (buildLimitFaceBuckets3D cert)[key.1] := by
        convert hmem' using 2; exact congrArg Prod.fst hkey_eq
      have hchk := ht _ hmem_in
      have hne_v1 : ¬ (t'.val = t.val ∧ f'.val = f.val) := by
        rintro ⟨h1, h2⟩; rcases hne1 with h | h
        · exact h (Fin.ext h1)
        · exact h (Fin.ext h2)
      have hne_v2 : ¬ (t'.val = mtN ∧ f'.val = mfN) := by
        rintro ⟨h1, h2⟩; rcases hne2 with h | h
        · exact h (Fin.ext (h1.trans hmt_eq))
        · exact h (Fin.ext (h2.trans hmf_eq))
      have hcond : ((decide (t'.val = t.val) && decide (f'.val = f.val)) ||
                    (decide (t'.val = mtN) && decide (f'.val = mfN))) = false := by
        simp only [Bool.or_eq_false_iff, Bool.and_eq_false_iff, decide_eq_false_iff_not]
        exact ⟨not_and_or.mp hne_v1, not_and_or.mp hne_v2⟩
      simp only [hcond, Bool.false_eq_true, ↓reduceIte, Bool.not_eq_true',
        Bool.and_eq_false_iff, decide_eq_false_iff_not] at hchk
      rcases hchk with hm | hh
      · exact hm (congrArg (fun p => p.2.1) hkey_eq.symm)
      · exact hh (congrArg (fun p => p.2.2) hkey_eq.symm)

set_option maxHeartbeats 800000 in
/-- **Theorem 10.5 (`checkLimitCert3DRat_sound`):**
Full zero-tolerance exact-`ℚ` kernel soundness of 3D tetrahedral mesh static limit certification:
when `checkLimitCert3DRat cert = true`, `0 < cert.tets.size` and there exists `P : LimitProblem3D`
matching `cert.toInstance`, with codimension-1 face incidence by node ID, exact
`Mesh3DEquilibrated (P.toMesh cert.claimedLam) cert.toRealSig`, pointwise 3D convex yield
admissibility at every barycentric point of every tetrahedron, global 3D virtual power & weak
duality against nodal $P_1$ velocities, and `(cert.claimedLam : EReal) ≤ P.staticMultiplier`. -/
theorem checkLimitCert3DRat_sound (cert : LimitCert3DRat)
    (hok : checkLimitCert3DRat cert = true) :
    0 < cert.tets.size ∧
    ∃ (P : LimitProblem3D cert.nodes.size cert.tets.size),
      limitProblem3DMatchesInstance cert.toInstance P ∧
      ValidFaceIncidenceLimit3D P ∧
      P.YieldAdmissible cert.toRealSig ∧
      Mesh3DEquilibrated (P.toMesh (cert.claimedLam : ℝ)) cert.toRealSig ∧
      ((cert.claimedLam : ℝ) : EReal) ≤ P.staticMultiplier ∧
      (∀ (t : Fin cert.tets.size) (l0 l1 l2 l3 : ℝ), 0 ≤ l0 → 0 ≤ l1 → 0 ≤ l2 → 0 ≤ l3 →
        l0 + l1 + l2 + l3 = 1 →
        l0 • cert.toRealSig t 0 + l1 • cert.toRealSig t 1 +
          l2 • cert.toRealSig t 2 + l3 • cert.toRealSig t 3 ∈ P.yieldSet) ∧
      (∀ (v : Fin cert.nodes.size → Vec3D) (Dv : ℝ),
        (∀ i c, P.fix i c = true → v i c = 0) →
        0 < P.liveWork v → P.internalPower cert.toRealSig v ≤ Dv →
        (cert.claimedLam : ℝ) ≤ (Dv - P.deadWork v) / P.liveWork v) := by
  unfold checkLimitCert3DRat at hok
  simp only [Bool.and_eq_true, List.all_eq_true, decide_eq_true_eq] at hok
  rcases hok with ⟨⟨⟨⟨⟨⟨⟨hne, _hym⟩, _hlive⟩, hvalidL⟩, heqL⟩, hroleL⟩, hinc⟩, hyieldL⟩
  have hvalid : ∀ t : Fin cert.tets.size, checkLimitTetValid3D cert.nodes cert.tets[t] = true :=
    fun t => hvalidL t (List.mem_finRange t)
  have heq : ∀ t : Fin cert.tets.size, checkLimitTetEquil3D cert.nodes cert.claimedLam cert.tets[t] = true :=
    fun t => heqL t (List.mem_finRange t)
  have hrole : ∀ (t : Fin cert.tets.size) (f : Fin 4), checkLimitHalfFace3D cert t f = true :=
    fun t f => hroleL t (List.mem_finRange t) f (List.mem_finRange f)
  let P := cert.toRealProblem hvalid hrole
  have hyieldReal : P.YieldAdmissible cert.toRealSig := by
    intro t k
    have ht := hyieldL t (List.mem_finRange t)
    unfold checkLimitTetYield3D at ht
    simp only [Bool.and_eq_true] at ht
    fin_cases k
    · exact checkYieldPt3DRat_sound cert.yieldModel cert.tets[t].sig0 ht.1.1.1
    · exact checkYieldPt3DRat_sound cert.yieldModel cert.tets[t].sig1 ht.1.1.2
    · exact checkYieldPt3DRat_sound cert.yieldModel cert.tets[t].sig2 ht.1.2
    · exact checkYieldPt3DRat_sound cert.yieldModel cert.tets[t].sig3 ht.2
  have hV6_eq : ∀ t : Fin cert.tets.size,
      ((P.toMesh (cert.claimedLam : ℝ)).tet t).sixVol = (limTetSixVolQ cert.nodes cert.tets[t] : ℝ) := by
    intro t
    unfold TetMesh3D.tet TetGeom.sixVol dot3D cross3D limTetSixVolQ dot3Q cross3Q sub3Q limNodeCoord3D
    dsimp only [P, LimitProblem3D.toMesh, LimitCert3DRat.toRealProblem]
    simp only [vec3d, Pi.sub_apply, limTetVIdx]
    push_cast; ring
  have hnorm_eq : ∀ (t : Fin cert.tets.size) (f : Fin 4) (c : Fin 3),
      ((P.toMesh (cert.claimedLam : ℝ)).tet t).faceNormal f c =
        (vec3DQGet (limTetFaceNormalQ cert.nodes cert.tets[t] f) c : ℝ) := by
    intro t f c
    unfold TetMesh3D.tet TetGeom.faceNormal cross3D limTetFaceNormalQ cross3Q sub3Q limNodeCoord3D
    dsimp only [P, LimitProblem3D.toMesh, LimitCert3DRat.toRealProblem]
    fin_cases c <;> simp only [vec3d, vec3DQGet, Pi.sub_apply] <;> push_cast <;> ring
  have htr_eq : ∀ (t : Fin cert.tets.size) (f : Fin 4) (k : Fin 4) (c : Fin 3),
      stressTraction3D (cert.toRealSig t k) (((P.toMesh (cert.claimedLam : ℝ)).tet t).faceNormal f) c =
        (vec3DQGet (stressTractionQ3 (limTetSig cert.tets[t] k) (limTetFaceNormalQ cert.nodes cert.tets[t] f)) c : ℝ) := by
    intro t f k c
    have hn0 := hnorm_eq t f 0; have hn1 := hnorm_eq t f 1; have hn2 := hnorm_eq t f 2
    unfold stressTraction3D stressTractionQ3 LimitCert3DRat.toRealSig
    fin_cases c <;> simp only [vec3d, vec3DQGet, voigt6] at hn0 hn1 hn2 ⊢ <;>
      rw [hn0, hn1, hn2] <;> push_cast <;> ring
  have heqMesh : Mesh3DEquilibrated (P.toMesh (cert.claimedLam : ℝ)) cert.toRealSig := by
    refine ⟨?_, ?_, ?_⟩
    · -- Elementwise divergence equilibrium
      intro t c
      have heqt := heq t
      unfold checkLimitTetEquil3D at heqt
      simp only [Bool.and_eq_true, decide_eq_true_eq] at heqt
      have hV6_pos : 0 < ((P.toMesh (cert.claimedLam : ℝ)).tet t).sixVol := (P.toMesh _).vol_pos t
      have hV6_ne : ((P.toMesh (cert.claimedLam : ℝ)).tet t).sixVol ≠ 0 := ne_of_gt hV6_pos
      have hdiv_tr : ((P.toMesh (cert.claimedLam : ℝ)).tet t).affineDiv (cert.toRealSig t) c =
          -(∑ i : Fin 4, stressTraction3D (cert.toRealSig t i)
              (((P.toMesh (cert.claimedLam : ℝ)).tet t).faceNormal i) c) /
            ((P.toMesh (cert.claimedLam : ℝ)).tet t).sixVol := by
        unfold TetGeom.affineDiv TetGeom.gradLambda stressTraction3D TetMesh3D.tet
        fin_cases c <;> simp only [vec3d, Fin.sum_univ_four] <;> ring
      rw [hdiv_tr]
      simp only [Fin.sum_univ_four]
      rw [htr_eq t 0 0 c, htr_eq t 1 1 c, htr_eq t 2 2 c, htr_eq t 3 3 c, hV6_eq t]
      have hV6q_ne : (limTetSixVolQ cert.nodes cert.tets[t] : ℝ) ≠ 0 := by rwa [← hV6_eq t]
      dsimp only [P, LimitProblem3D.toMesh, LimitCert3DRat.toRealProblem, limTetSig]
      fin_cases c
      · have hR : ((stressTractionQ3 cert.tets[t].sig0 (limTetFaceNormalQ cert.nodes cert.tets[t] 0)).1 : ℝ) +
            ((stressTractionQ3 cert.tets[t].sig1 (limTetFaceNormalQ cert.nodes cert.tets[t] 1)).1 : ℝ) +
            ((stressTractionQ3 cert.tets[t].sig2 (limTetFaceNormalQ cert.nodes cert.tets[t] 2)).1 : ℝ) +
            ((stressTractionQ3 cert.tets[t].sig3 (limTetFaceNormalQ cert.nodes cert.tets[t] 3)).1 : ℝ) =
            (limTetSixVolQ cert.nodes cert.tets[t] : ℝ) *
              ((cert.tets[t].bDeadX : ℝ) + (cert.claimedLam : ℝ) * (cert.tets[t].bLiveX : ℝ)) := by
          exact_mod_cast heqt.1.1
        simp only [vec3d, vec3DQGet]; field_simp [hV6q_ne]; linarith
      · have hR : ((stressTractionQ3 cert.tets[t].sig0 (limTetFaceNormalQ cert.nodes cert.tets[t] 0)).2.1 : ℝ) +
            ((stressTractionQ3 cert.tets[t].sig1 (limTetFaceNormalQ cert.nodes cert.tets[t] 1)).2.1 : ℝ) +
            ((stressTractionQ3 cert.tets[t].sig2 (limTetFaceNormalQ cert.nodes cert.tets[t] 2)).2.1 : ℝ) +
            ((stressTractionQ3 cert.tets[t].sig3 (limTetFaceNormalQ cert.nodes cert.tets[t] 3)).2.1 : ℝ) =
            (limTetSixVolQ cert.nodes cert.tets[t] : ℝ) *
              ((cert.tets[t].bDeadY : ℝ) + (cert.claimedLam : ℝ) * (cert.tets[t].bLiveY : ℝ)) := by
          exact_mod_cast heqt.1.2
        simp only [vec3d, vec3DQGet]; field_simp [hV6q_ne]; linarith
      · have hR : ((stressTractionQ3 cert.tets[t].sig0 (limTetFaceNormalQ cert.nodes cert.tets[t] 0)).2.2 : ℝ) +
            ((stressTractionQ3 cert.tets[t].sig1 (limTetFaceNormalQ cert.nodes cert.tets[t] 1)).2.2 : ℝ) +
            ((stressTractionQ3 cert.tets[t].sig2 (limTetFaceNormalQ cert.nodes cert.tets[t] 2)).2.2 : ℝ) +
            ((stressTractionQ3 cert.tets[t].sig3 (limTetFaceNormalQ cert.nodes cert.tets[t] 3)).2.2 : ℝ) =
            (limTetSixVolQ cert.nodes cert.tets[t] : ℝ) *
              ((cert.tets[t].bDeadZ : ℝ) + (cert.claimedLam : ℝ) * (cert.tets[t].bLiveZ : ℝ)) := by
          exact_mod_cast heqt.2
        simp only [vec3d, vec3DQGet]; field_simp [hV6q_ne]; linarith
    · -- Interior face traction continuity
      intro t f t' f' p0 p1 p2 hrole_eq
      have hrf := hrole t f
      dsimp only [P, LimitProblem3D.toMesh, LimitCert3DRat.toRealProblem] at hrole_eq
      split at hrole_eq
      · simp [LimitHalfFaceRole3D.atLam] at hrole_eq
      · rename_i mt mf q0 q1 q2 hr
        simp only [LimitHalfFaceRole3D.atLam, HalfFaceRole3D.interior.injEq] at hrole_eq
        have ht' : mt = t'.val := by rcases hrole_eq with ⟨h1, _⟩; exact congrArg Fin.val h1
        have hf' : mf = f'.val := by rcases hrole_eq with ⟨_, h2, _⟩; exact congrArg Fin.val h2
        have hq0 : q0 = p0.val := by rcases hrole_eq with ⟨_, _, h3, _⟩; exact congrArg Fin.val h3
        have hq1 : q1 = p1.val := by rcases hrole_eq with ⟨_, _, _, h4, _⟩; exact congrArg Fin.val h4
        have hq2 : q2 = p2.val := by rcases hrole_eq with ⟨_, _, _, _, h5⟩; exact congrArg Fin.val h5
        subst ht'; subst hf'; subst hq0; subst hq1; subst hq2
        unfold checkLimitHalfFace3D at hrf; dsimp only at hrf; rw [hr] at hrf
        simp only [t'.isLt, f'.isLt, p0.isLt, p1.isLt, p2.isLt, ↓reduceDIte, Fin.eta] at hrf
        split at hrf
        · simp only [Bool.and_eq_true, decide_eq_true_eq] at hrf
          rcases hrf with ⟨⟨⟨⟨⟨⟨⟨⟨⟨⟨⟨⟨⟨⟨_, _⟩, _⟩, _⟩, _⟩, _⟩, ht0x⟩, ht0y⟩, ht0z⟩, ht1x⟩, ht1y⟩, ht1z⟩, ht2x⟩, ht2y⟩, ht2z⟩
          refine ⟨?_, ?_, ?_⟩
          · intro c; rw [htr_eq t f _ c, htr_eq t' f' _ c]
            fin_cases c <;> simp only [vec3DQGet]
            · exact_mod_cast ht0x
            · exact_mod_cast ht0y
            · exact_mod_cast ht0z
          · intro c; rw [htr_eq t f _ c, htr_eq t' f' _ c]
            fin_cases c <;> simp only [vec3DQGet]
            · exact_mod_cast ht1x
            · exact_mod_cast ht1y
            · exact_mod_cast ht1z
          · intro c; rw [htr_eq t f _ c, htr_eq t' f' _ c]
            fin_cases c <;> simp only [vec3DQGet]
            · exact_mod_cast ht2x
            · exact_mod_cast ht2y
            · exact_mod_cast ht2z
        · simp at hrf
    · -- Boundary Neumann traction matching
      intro t f bcX bcY bcZ hrole_eq
      have hrf := hrole t f
      dsimp only [P, LimitProblem3D.toMesh, LimitCert3DRat.toRealProblem] at hrole_eq
      split at hrole_eq
      · rename_i bX bY bZ hr
        simp only [LimitHalfFaceRole3D.atLam, HalfFaceRole3D.boundary.injEq] at hrole_eq
        rcases hrole_eq with ⟨rfl, rfl, rfl⟩
        unfold checkLimitHalfFace3D at hrf; dsimp only at hrf; rw [hr] at hrf
        simp only [Bool.and_eq_true] at hrf
        refine ⟨?_, ?_, ?_⟩
        · intro w0 w1 w2 hx; cases bX with
          | dirichlet => simp [LimitFaceBCRat.toReal, LimitFaceCompBC3D.atLam] at hx
          | neumann d0 d1 d2 l0 l1 l2 =>
            simp only [LimitFaceBCRat.toReal, LimitFaceCompBC3D.atLam, FaceCompBC3D.neumann.injEq] at hx
            rcases hx with ⟨rfl, rfl, rfl⟩
            have hok := hrf.1.1; unfold checkLimitFaceCompBC3D at hok
            simp only [Bool.and_eq_true, decide_eq_true_eq] at hok
            rw [htr_eq t f _ 0, htr_eq t f _ 0, htr_eq t f _ 0]
            exact ⟨by exact_mod_cast hok.1.1, by exact_mod_cast hok.1.2, by exact_mod_cast hok.2⟩
        · intro w0 w1 w2 hy; cases bY with
          | dirichlet => simp [LimitFaceBCRat.toReal, LimitFaceCompBC3D.atLam] at hy
          | neumann d0 d1 d2 l0 l1 l2 =>
            simp only [LimitFaceBCRat.toReal, LimitFaceCompBC3D.atLam, FaceCompBC3D.neumann.injEq] at hy
            rcases hy with ⟨rfl, rfl, rfl⟩
            have hok := hrf.1.2; unfold checkLimitFaceCompBC3D at hok
            simp only [Bool.and_eq_true, decide_eq_true_eq] at hok
            rw [htr_eq t f _ 1, htr_eq t f _ 1, htr_eq t f _ 1]
            exact ⟨by exact_mod_cast hok.1.1, by exact_mod_cast hok.1.2, by exact_mod_cast hok.2⟩
        · intro w0 w1 w2 hz; cases bZ with
          | dirichlet => simp [LimitFaceBCRat.toReal, LimitFaceCompBC3D.atLam] at hz
          | neumann d0 d1 d2 l0 l1 l2 =>
            simp only [LimitFaceBCRat.toReal, LimitFaceCompBC3D.atLam, FaceCompBC3D.neumann.injEq] at hz
            rcases hz with ⟨rfl, rfl, rfl⟩
            have hok := hrf.2; unfold checkLimitFaceCompBC3D at hok
            simp only [Bool.and_eq_true, decide_eq_true_eq] at hok
            rw [htr_eq t f _ 2, htr_eq t f _ 2, htr_eq t f _ 2]
            exact ⟨by exact_mod_cast hok.1.1, by exact_mod_cast hok.1.2, by exact_mod_cast hok.2⟩
      · simp [LimitHalfFaceRole3D.atLam] at hrole_eq
  have hwd := mesh3d_limit_virtual_work_and_weak_duality P (cert.claimedLam : ℝ)
    cert.toRealSig hyieldReal heqMesh
  exact ⟨hne, P, toRealProblem3D_matches_toInstance cert hvalid hrole,
    checkValidFaceIncidence3DRat_sound cert hvalid hrole hinc,
    hyieldReal, heqMesh, hwd.1, hwd.2.1, hwd.2.2.2⟩

/-- **Theorem 10.6 (`checkLimit3DWithInstance_sound`):**
Instance-bound 3D mesh static limit soundness certifying `0 < cert.tets.size`, PROPOSITIONAL equality
`cert.toInstance = inst`, AND `limitProblem3DMatchesInstance inst P`. -/
theorem checkLimit3DWithInstance_sound (inst : LimitInstance3DRat) (cert : LimitCert3DRat)
    (hok : checkLimit3DWithInstance inst cert = true) :
    cert.toInstance = inst ∧ 0 < cert.tets.size ∧
    ∃ (P : LimitProblem3D cert.nodes.size cert.tets.size),
      limitProblem3DMatchesInstance inst P ∧
      ValidFaceIncidenceLimit3D P ∧
      P.YieldAdmissible cert.toRealSig ∧
      Mesh3DEquilibrated (P.toMesh (cert.claimedLam : ℝ)) cert.toRealSig ∧
      ((cert.claimedLam : ℝ) : EReal) ≤ P.staticMultiplier ∧
      (∀ (t : Fin cert.tets.size) (l0 l1 l2 l3 : ℝ), 0 ≤ l0 → 0 ≤ l1 → 0 ≤ l2 → 0 ≤ l3 →
        l0 + l1 + l2 + l3 = 1 →
        l0 • cert.toRealSig t 0 + l1 • cert.toRealSig t 1 +
          l2 • cert.toRealSig t 2 + l3 • cert.toRealSig t 3 ∈ P.yieldSet) ∧
      (∀ (v : Fin cert.nodes.size → Vec3D) (Dv : ℝ),
        (∀ i c, P.fix i c = true → v i c = 0) →
        0 < P.liveWork v → P.internalPower cert.toRealSig v ≤ Dv →
        (cert.claimedLam : ℝ) ≤ (Dv - P.deadWork v) / P.liveWork v) := by
  unfold checkLimit3DWithInstance at hok
  simp only [Bool.and_eq_true, beq_iff_eq] at hok
  rcases hok with ⟨hinst, hcert⟩
  rcases checkLimitCert3DRat_sound cert hcert with ⟨hne, P, hmatch, hrest⟩
  exact ⟨hinst, hne, P, hinst ▸ hmatch, hrest⟩

end ContinuumFEM
