import UnifiedContinuum.MeshFields2D
import UnifiedContinuum.MaterialsExt2D

/-!
# Assumption-Free Unstructured 2D Simplicial Continuum Verifier (`MeshVerifier2D`)

Combines arbitrary 2D polygonal domains (`MeshDomain2D`), unstructured mated-edge stress virtual
work and sweep-line `P₁` continuity (`MeshFields2D`), and all 7 zero-`sqrt` continuum constitutive
laws (`MaterialsExt2D`) into:

1. **Mesh-Independent Polygonal Problem (`MeshProblem2D`):**
   Coarse polygonal regions (`regions : List CoarseRegion2D`, each carrying a material law and
   dead/live body load) + coarse boundary segments (`bdrySegs : List BdrySegSpec2D`) with
   **independent per-component `x` and `y` Dirichlet/Neumann BCs** (supporting rollers and
   symmetry planes directly, at arbitrary edge angles, with zero `Real.sqrt`).
2. **Executable Exact-`ℚ` Checkers (`checkMeshLimit` & `checkMeshEnergy`):**
   - `checkMeshLimit`: two-sided unrestricted-continuum limit analysis for ALL zero-compliance
     laws (`plasticBox`, `noTensionRigid` Heyman masonry, `vonMisesPlaneStress`,
     `vonMisesPlaneStrain`, `mohrCoulomb`, including heterogeneous mixes!).
   - `checkMeshEnergy`: two-sided continuum energy bracket at dead load (`λ = 0`) across ALL
     7 laws (including heterogeneous elasticity + no-tension masonry + plasticity composites!).
   Static and kinematic triangulations are 100% independent — they only refine the same coarse
   polygon `p.regions` and subdivide the same coarse boundary `p.bdrySegs`.
3. **Assumption-Free Continuum Soundness Theorems (`ok` as SOLE hypothesis):**
   - `checkMeshLimit_sound` & `checkMeshLimit_capacity` (routed through `unrestricted_continuum_limit_capacity`),
   - `checkMeshEnergy_sound` & `checkMeshEnergy_le`.
-/

namespace UnifiedContinuum

open MeasureTheory Set Filter
open scoped Topology Interval
open GeomTri2D (PiecewiseC1Field)

/-! ## 1. Per-Component Boundary Conditions & Mesh-Independent Polygonal Problem (`MeshProblem2D`) -/

/-- Exact rational boundary condition on one displacement/traction component (`x` or `y`) of a
directed polygonal boundary segment `A → B`.
- `.dirichlet g`: prescribed scalar displacement `u_c(z) = g(z)` along `A → B`.
- `.neumann τ0 τ1`: prescribed dead + live parameterized traction density `τ0 + λ τ1`
  (integrated over `t ∈ [0, 1]`, i.e., `‖B - A‖ · t_phys`, square-root-free at every angle). -/
inductive CompBCRat where
  | dirichlet (g : AffScalarRat)
  | neumann (τ0 τ1 : AffScalarRat)
  deriving DecidableEq, Repr

/-- One directed coarse boundary segment `p → q` with independent `x` and `y` component BCs. -/
structure BdrySegSpec2D where
  p : ℚ × ℚ
  q : ℚ × ℚ
  bcX : CompBCRat
  bcY : CompBCRat
  deriving DecidableEq, Repr

/-- One coarse polygonal region triangle carrying a constitutive law and constant dead/live body loads. -/
structure CoarseRegion2D where
  tri : Tri2DRat
  mat : MeshMatSpecRat
  bodyDead : ℚ × ℚ
  bodyLive : ℚ × ℚ
  deriving DecidableEq, Repr

/-- **Mesh-Independent 2D Polygonal Continuum Problem (`MeshProblem2D`):**
Defines the physical domain `Ω = domainSet (regions.map (·.tri)) ⊂ ℝ²`, spatially varying material
laws, constant-per-region body loads, and per-edge per-component boundary conditions. -/
structure MeshProblem2D where
  regions : List CoarseRegion2D
  bdrySegs : List BdrySegSpec2D
  deriving DecidableEq, Repr

namespace MeshProblem2D

def coarseTris (p : MeshProblem2D) : List Tri2DRat :=
  p.regions.map CoarseRegion2D.tri

/-- Physical polygonal domain `Ω ⊂ ℝ²`. -/
def domain (p : MeshProblem2D) : Set (ℝ × ℝ) :=
  Tri2DRat.domainSet p.coarseTris

/-- Checks whether a component BC has zero prescribed Dirichlet value (required in limit mode so
non-zero `g` is never silently ignored). -/
def isZeroDirichletBC : CompBCRat → Bool
  | .dirichlet g => decide (g = AffScalarRat.const 0)
  | .neumann _ _ => true

/-- Checks whether a component BC has zero live traction (required in dead-load energy mode so
non-zero live traction `τ1` is never silently ignored). -/
def isZeroLiveBC : CompBCRat → Bool
  | .dirichlet _ => true
  | .neumann _ τ1 => decide (τ1 = AffScalarRat.const 0)

/-- Exact rational parameter `t ∈ [0, 1]` of point `P` on directed segment `A → B`, if collinear
and within `[A, B]`. -/
def segParamOfPtQ (A B P : ℚ × ℚ) : Option ℚ :=
  if A = B then none
  else
    let t : ℚ := if B.1 ≠ A.1 then (P.1 - A.1) / (B.1 - A.1) else (P.2 - A.2) / (B.2 - A.2)
    if 0 ≤ t ∧ t ≤ 1 ∧ segParamQ A B t = P then some t else none

private def dirEdgeLe (e1 e2 : (ℚ × ℚ) × (ℚ × ℚ)) : Bool :=
  lexListQ [e1.1.1, e1.1.2, e1.2.1, e1.2.2] [e2.1.1, e2.1.2, e2.2.1, e2.2.2]

private def checkNoAdjDup {α : Type*} [BEq α] : List α → Bool
  | [] => true
  | [_] => true
  | a :: b :: rest => !(a == b) && checkNoAdjDup (b :: rest)

private def checkIntervalPartitionAux (curT : ℚ) : List (ℚ × ℚ) → Bool
  | [] => false
  | [(t0, t1)] => decide (t0 = curT) && decide (t0 < t1) && decide (t1 = 1)
  | (t0, t1) :: next :: rest =>
      decide (t0 = curT) && decide (t0 < t1) && checkIntervalPartitionAux t1 (next :: rest)

private def matchedOuterEdgesForSeg (S : BdrySegSpec2D)
    (outerEdges : List ((ℚ × ℚ) × (ℚ × ℚ))) : List (ℚ × ℚ × ((ℚ × ℚ) × (ℚ × ℚ))) :=
  outerEdges.filterMap fun e =>
    match segParamOfPtQ S.p S.q e.1, segParamOfPtQ S.p S.q e.2 with
    | some t0, some t1 => if t0 < t1 then some (t0, t1, e) else none
    | _, _ => none

/-- **Geometric Outer-Boundary Tiling Check (`checkProblemBdry`):**
Extracts the unmatched CCW outer coarse boundary edges of `coarse` (canceling all opposite interior
coarse edge pairs) and verifies that `segs` tiles those outer edges **exact-once** in the matching
CCW orientation — rejecting interior segment pairs, clockwise segments, overlaps, and gaps. -/
def checkProblemBdry (coarse : List Tri2DRat) (segs : List BdrySegSpec2D) : Bool :=
  let allEdges : List ((ℚ × ℚ) × (ℚ × ℚ)) :=
    coarse.flatMap fun T => [(T.v1, T.v2), (T.v2, T.v0), (T.v0, T.v1)]
  let noDup := checkNoAdjDup (fastSort dirEdgeLe allEdges)
  let outerEdges := allEdges.filter fun e => !allEdges.contains (e.2, e.1)
  let segChecks := segs.all fun S =>
    let hits := matchedOuterEdgesForSeg S outerEdges
    let sorted := fastSort (fun a b => decide (a.1 ≤ b.1)) hits
    decide (S.p ≠ S.q) && checkIntervalPartitionAux 0 (sorted.map fun x => (x.1, x.2.1))
  let allMatched := segs.flatMap fun S =>
    (matchedOuterEdgesForSeg S outerEdges).map fun x => x.2.2
  noDup && decide (!outerEdges.isEmpty) && segChecks && checkPerm dirEdgeLe outerEdges allMatched

/-- Checks coarse domain geometry validity, outer-boundary tiling, and region material bounds. -/
def valid (p : MeshProblem2D) : Bool :=
  (Tri2DRat.checkCoarseDomain p.coarseTris &&
   p.regions.all (fun r => r.mat.valid)) &&
  checkProblemBdry p.coarseTris p.bdrySegs

/-- Whether all Dirichlet boundary components specify homogeneous zero displacement `g = 0`. -/
def hasZeroDirichlet (p : MeshProblem2D) : Bool :=
  p.bdrySegs.all fun S => isZeroDirichletBC S.bcX && isZeroDirichletBC S.bcY

/-- Whether all live body forces and live Neumann tractions are identically zero (dead-load mode). -/
def hasZeroLiveLoads (p : MeshProblem2D) : Bool :=
  p.regions.all (fun r => decide (r.bodyLive = (0, 0))) &&
  p.bdrySegs.all (fun S => isZeroLiveBC S.bcX && isZeroLiveBC S.bcY)

/-- Whether all coarse regions carry zero-compliance (`S = 0`) limit laws. -/
def allLimitLaws (p : MeshProblem2D) : Bool :=
  p.regions.all (fun r => r.mat.isLimitLaw)

/-- Spatially varying material law `M(z) : MaterialLaw2D` on `Ω`. -/
noncomputable def evalRegionLaw : List CoarseRegion2D → ℝ × ℝ → MaterialLaw2D
  | [], _ => elasticLaw Compliance2D.zero
  | r :: rest, z =>
      haveI := Classical.propDecidable
      if z ∈ r.tri.toGeom.set then r.mat.toLawTotal else evalRegionLaw rest z

noncomputable def lawAt (p : MeshProblem2D) (z : ℝ × ℝ) : MaterialLaw2D :=
  evalRegionLaw p.regions z

/-- Spatially varying dead body force `f_0(z) : ℝ × ℝ` on `Ω`. -/
noncomputable def evalRegionBodyDead : List CoarseRegion2D → ℝ × ℝ → ℝ × ℝ
  | [], _ => (0, 0)
  | r :: rest, z =>
      haveI := Classical.propDecidable
      if z ∈ r.tri.toGeom.set then ((r.bodyDead.1 : ℝ), (r.bodyDead.2 : ℝ)) else evalRegionBodyDead rest z

noncomputable def bodyDead (p : MeshProblem2D) (z : ℝ × ℝ) : ℝ × ℝ :=
  evalRegionBodyDead p.regions z

/-- Spatially varying live body force `f_1(z) : ℝ × ℝ` on `Ω`. -/
noncomputable def evalRegionBodyLive : List CoarseRegion2D → ℝ × ℝ → ℝ × ℝ
  | [], _ => (0, 0)
  | r :: rest, z =>
      haveI := Classical.propDecidable
      if z ∈ r.tri.toGeom.set then ((r.bodyLive.1 : ℝ), (r.bodyLive.2 : ℝ)) else evalRegionBodyLive rest z

noncomputable def bodyLive (p : MeshProblem2D) (z : ℝ × ℝ) : ℝ × ℝ :=
  evalRegionBodyLive p.regions z

/-- Homogeneous per-component Dirichlet conditions (`v_c = 0` on every Dirichlet component). -/
def HomogeneousDirichlet (p : MeshProblem2D) (v : PiecewiseC1Field p.domain) : Prop :=
  ∀ S ∈ p.bdrySegs, ∀ t ∈ Icc (0 : ℝ) 1,
    let γ := segParamR ((S.p.1 : ℝ), (S.p.2 : ℝ)) ((S.q.1 : ℝ), (S.q.2 : ℝ)) t
    (match S.bcX with | .dirichlet _ => (v.val γ).1 = 0 | .neumann _ _ => True) ∧
    (match S.bcY with | .dirichlet _ => (v.val γ).2 = 0 | .neumann _ _ => True)

/-- Prescribed per-component Dirichlet conditions (`v_c = g_c` on every Dirichlet component). -/
def SatisfiesDirichlet (p : MeshProblem2D) (v : PiecewiseC1Field p.domain) : Prop :=
  ∀ S ∈ p.bdrySegs, ∀ t ∈ Icc (0 : ℝ) 1,
    let γ := segParamR ((S.p.1 : ℝ), (S.p.2 : ℝ)) ((S.q.1 : ℝ), (S.q.2 : ℝ)) t
    (match S.bcX with | .dirichlet gx => (v.val γ).1 = gx.evalR γ | .neumann _ _ => True) ∧
    (match S.bcY with | .dirichlet gy => (v.val γ).2 = gy.evalR γ | .neumann _ _ => True)

/-- Boundary dead work on one coarse segment `S`. -/
noncomputable def segDeadWork (S : BdrySegSpec2D) (v : ℝ × ℝ → ℝ × ℝ) : ℝ :=
  let γ := segParamR ((S.p.1 : ℝ), (S.p.2 : ℝ)) ((S.q.1 : ℝ), (S.q.2 : ℝ))
  (match S.bcX with | .neumann τ0 _ => ∫ t in (0 : ℝ)..1, τ0.evalR (γ t) * (v (γ t)).1 | .dirichlet _ => 0) +
  (match S.bcY with | .neumann τ0 _ => ∫ t in (0 : ℝ)..1, τ0.evalR (γ t) * (v (γ t)).2 | .dirichlet _ => 0)

/-- Boundary live work on one coarse segment `S`. -/
noncomputable def segLiveWork (S : BdrySegSpec2D) (v : ℝ × ℝ → ℝ × ℝ) : ℝ :=
  let γ := segParamR ((S.p.1 : ℝ), (S.p.2 : ℝ)) ((S.q.1 : ℝ), (S.q.2 : ℝ))
  (match S.bcX with | .neumann _ τ1 => ∫ t in (0 : ℝ)..1, τ1.evalR (γ t) * (v (γ t)).1 | .dirichlet _ => 0) +
  (match S.bcY with | .neumann _ τ1 => ∫ t in (0 : ℝ)..1, τ1.evalR (γ t) * (v (γ t)).2 | .dirichlet _ => 0)

/-- Global external dead work functional `ℓ₀(v) = ∫_Ω f_0 · v + ∑_S segDeadWork S v`. -/
noncomputable def deadWork (p : MeshProblem2D) (v : PiecewiseC1Field p.domain) : ℝ :=
  (∫ z in p.domain, dot2 (p.bodyDead z) (v.val z)) +
  (p.bdrySegs.map fun S => segDeadWork S v.val).sum

/-- Global external live work functional `ℓ₁(v) = ∫_Ω f_1 · v + ∑_S segLiveWork S v`. -/
noncomputable def liveWork (p : MeshProblem2D) (v : PiecewiseC1Field p.domain) : ℝ :=
  (∫ z in p.domain, dot2 (p.bodyLive z) (v.val z)) +
  (p.bdrySegs.map fun S => segLiveWork S v.val).sum

/-- **Mesh-Independent Continuum Static Equilibrium at Load Multiplier `λ`:**
Holds against every `w : PiecewiseC1Field p.domain` satisfying `p.HomogeneousDirichlet w`. -/
def StaticEquil (p : MeshProblem2D) (lam : ℝ) (s : ℝ × ℝ → Sym2) : Prop :=
  ∀ w : PiecewiseC1Field p.domain, p.HomogeneousDirichlet w →
    IntegrableOn (fun z => Sym2.frob (s z) (w.strain z)) p.domain volume ∧
    (∫ z in p.domain, Sym2.frob (s z) (w.strain z)) = p.deadWork w + lam * p.liveWork w

/-- **Unrestricted Continuum Equilibrium Capacity Set `F`:**
Quantifies over all continuum stress fields `s : ℝ × ℝ → Sym2` on `p.domain`. -/
def staticCapacitySet (p : MeshProblem2D) : Set ℝ :=
  { lam : ℝ | ∃ s : ℝ × ℝ → Sym2,
    (∀ᵐ z ∂(volume.restrict p.domain), s z ∈ (p.lawAt z).K) ∧
    p.StaticEquil lam s }

lemma evalRegionLaw_ae {rs : List CoarseRegion2D}
    (hpw : (rs.map CoarseRegion2D.tri).Pairwise (fun T1 T2 => AEDisjoint volume T1.toGeom.set T2.toGeom.set))
    {r : CoarseRegion2D} (hr : r ∈ rs) :
    ∀ᵐ z ∂(volume.restrict r.tri.toGeom.set), evalRegionLaw rs z = r.mat.toLawTotal := by
  induction rs with
  | nil => simp at hr
  | cons hd tl ih =>
    simp only [List.map_cons, List.pairwise_cons] at hpw
    rcases List.mem_cons.mp hr with rfl | htl
    · filter_upwards [ae_restrict_mem r.tri.toGeom.measurableSet_set] with z hz
      simp only [evalRegionLaw, hz, ↓reduceIte]
    · have hdisj : AEDisjoint volume hd.tri.toGeom.set r.tri.toGeom.set :=
        hpw.1 r.tri (List.mem_map.mpr ⟨r, htl, rfl⟩)
      have hnot : ∀ᵐ z ∂(volume.restrict r.tri.toGeom.set), z ∉ hd.tri.toGeom.set := by
        rw [ae_restrict_iff' r.tri.toGeom.measurableSet_set]
        have hnull : volume (r.tri.toGeom.set ∩ hd.tri.toGeom.set) = 0 := by
          rw [Set.inter_comm]; exact hdisj
        filter_upwards [compl_mem_ae_iff.mpr hnull] with z hz hzc hzh
        exact hz ⟨hzc, hzh⟩
      filter_upwards [hnot, ih hpw.2 htl] with z hnh htl_eq
      simp only [evalRegionLaw, hnh, ↓reduceIte, htl_eq]

lemma evalRegionBodyDead_ae {rs : List CoarseRegion2D}
    (hpw : (rs.map CoarseRegion2D.tri).Pairwise (fun T1 T2 => AEDisjoint volume T1.toGeom.set T2.toGeom.set))
    {r : CoarseRegion2D} (hr : r ∈ rs) :
    ∀ᵐ z ∂(volume.restrict r.tri.toGeom.set),
      evalRegionBodyDead rs z = ((r.bodyDead.1 : ℝ), (r.bodyDead.2 : ℝ)) := by
  induction rs with
  | nil => simp at hr
  | cons hd tl ih =>
    simp only [List.map_cons, List.pairwise_cons] at hpw
    rcases List.mem_cons.mp hr with rfl | htl
    · filter_upwards [ae_restrict_mem r.tri.toGeom.measurableSet_set] with z hz
      simp only [evalRegionBodyDead, hz, ↓reduceIte]
    · have hdisj : AEDisjoint volume hd.tri.toGeom.set r.tri.toGeom.set :=
        hpw.1 r.tri (List.mem_map.mpr ⟨r, htl, rfl⟩)
      have hnot : ∀ᵐ z ∂(volume.restrict r.tri.toGeom.set), z ∉ hd.tri.toGeom.set := by
        rw [ae_restrict_iff' r.tri.toGeom.measurableSet_set]
        have hnull : volume (r.tri.toGeom.set ∩ hd.tri.toGeom.set) = 0 := by
          rw [Set.inter_comm]; exact hdisj
        filter_upwards [compl_mem_ae_iff.mpr hnull] with z hz hzc hzh
        exact hz ⟨hzc, hzh⟩
      filter_upwards [hnot, ih hpw.2 htl] with z hnh htl_eq
      simp only [evalRegionBodyDead, hnh, ↓reduceIte, htl_eq]

lemma evalRegionBodyLive_ae {rs : List CoarseRegion2D}
    (hpw : (rs.map CoarseRegion2D.tri).Pairwise (fun T1 T2 => AEDisjoint volume T1.toGeom.set T2.toGeom.set))
    {r : CoarseRegion2D} (hr : r ∈ rs) :
    ∀ᵐ z ∂(volume.restrict r.tri.toGeom.set),
      evalRegionBodyLive rs z = ((r.bodyLive.1 : ℝ), (r.bodyLive.2 : ℝ)) := by
  induction rs with
  | nil => simp at hr
  | cons hd tl ih =>
    simp only [List.map_cons, List.pairwise_cons] at hpw
    rcases List.mem_cons.mp hr with rfl | htl
    · filter_upwards [ae_restrict_mem r.tri.toGeom.measurableSet_set] with z hz
      simp only [evalRegionBodyLive, hz, ↓reduceIte]
    · have hdisj : AEDisjoint volume hd.tri.toGeom.set r.tri.toGeom.set :=
        hpw.1 r.tri (List.mem_map.mpr ⟨r, htl, rfl⟩)
      have hnot : ∀ᵐ z ∂(volume.restrict r.tri.toGeom.set), z ∉ hd.tri.toGeom.set := by
        rw [ae_restrict_iff' r.tri.toGeom.measurableSet_set]
        have hnull : volume (r.tri.toGeom.set ∩ hd.tri.toGeom.set) = 0 := by
          rw [Set.inter_comm]; exact hdisj
        filter_upwards [compl_mem_ae_iff.mpr hnull] with z hz hzc hzh
        exact hz ⟨hzc, hzh⟩
      filter_upwards [hnot, ih hpw.2 htl] with z hnh htl_eq
      simp only [evalRegionBodyLive, hnh, ↓reduceIte, htl_eq]

end MeshProblem2D

/-! ## 2. Boundary Sub-Segment Matching & Exact 1D Interval Telescoping Lemmas -/

/-- Exact rational scalar affine linear combination `a + lam * b`. -/
def AffScalarRat.addMulQ (a : AffScalarRat) (lam : ℚ) (b : AffScalarRat) : AffScalarRat :=
  ⟨a.c0 + lam * b.c0, a.cx + lam * b.cx, a.cy + lam * b.cy⟩

lemma AffScalarRat.addMulQ_evalR (a b : AffScalarRat) (lam : ℚ) (z : ℝ × ℝ) :
    (a.addMulQ lam b).evalR z = a.evalR z + (lam : ℝ) * b.evalR z := by
  unfold addMulQ evalR; push_cast; ring

/-- Exact rational affine scaling `c * a`. -/
def AffScalarRat.scaleQ (c : ℚ) (a : AffScalarRat) : AffScalarRat :=
  ⟨c * a.c0, c * a.cx, c * a.cy⟩

lemma AffScalarRat.scaleQ_evalR (c : ℚ) (a : AffScalarRat) (z : ℝ × ℝ) :
    (a.scaleQ c).evalR z = (c : ℝ) * a.evalR z := by
  unfold scaleQ evalR; push_cast; ring

/-- Affine reparametrization identity on `[t0, t1] ⊆ [0, 1]` along segment `A → B`. -/
lemma segParamR_sub (A B : ℚ × ℚ) (t0 t1 : ℚ) (s : ℝ) :
    segParamR
      (((segParamQ A B t0).1 : ℝ), ((segParamQ A B t0).2 : ℝ))
      (((segParamQ A B t1).1 : ℝ), ((segParamQ A B t1).2 : ℝ)) s =
    segParamR ((A.1 : ℝ), (A.2 : ℝ)) ((B.1 : ℝ), (B.2 : ℝ)) ((t0 : ℝ) + ((t1 : ℝ) - t0) * s) := by
  ext <;> (simp only [segParamR, segParamQ]; push_cast; ring)

/-- Exact change of variables `(t1 - t0) * ∫_0^1 φ(γ_{p,q}(s)) ds = ∫_{t0}^{t1} φ(γ_{A,B}(t)) dt`. -/
theorem interval_subseg_rescale (A B : ℚ × ℚ) {t0 t1 : ℚ} (hlt : t0 < t1)
    (φ : ℝ × ℝ → ℝ) :
    ((t1 : ℝ) - t0) * (∫ s in (0 : ℝ)..1,
      φ (segParamR (((segParamQ A B t0).1 : ℝ), ((segParamQ A B t0).2 : ℝ))
                   (((segParamQ A B t1).1 : ℝ), ((segParamQ A B t1).2 : ℝ)) s)) =
    ∫ t in (t0 : ℝ)..(t1 : ℝ), φ (segParamR ((A.1 : ℝ), (A.2 : ℝ)) ((B.1 : ℝ), (B.2 : ℝ)) t) := by
  have hne : ((t1 : ℝ) - t0) ≠ 0 := sub_ne_zero.mpr (by exact_mod_cast hlt.ne')
  have hcomp := intervalIntegral.integral_comp_mul_add
    (f := fun t => φ (segParamR ((A.1 : ℝ), (A.2 : ℝ)) ((B.1 : ℝ), (B.2 : ℝ)) t))
    (a := (0 : ℝ)) (b := 1) (c := (t1 : ℝ) - t0) hne (t0 : ℝ)
  have hrew : (fun s : ℝ => φ (segParamR (((segParamQ A B t0).1 : ℝ), ((segParamQ A B t0).2 : ℝ))
      (((segParamQ A B t1).1 : ℝ), ((segParamQ A B t1).2 : ℝ)) s)) =
      fun s => φ (segParamR ((A.1 : ℝ), (A.2 : ℝ)) ((B.1 : ℝ), (B.2 : ℝ)) (((t1 : ℝ) - t0) * s + t0)) := by
    ext s; rw [segParamR_sub]; congr 1; congr 1; ring
  rw [hrew, hcomp]
  simp only [mul_zero, zero_add, mul_one, sub_add_cancel, smul_eq_mul]
  field_simp [hne]

/-- One fine boundary stress sub-segment marching from `t0` to `t1` along a coarse boundary segment `S`. -/
structure StressBdrySubSeg where
  t0 : ℚ
  t1 : ℚ
  edge : HalfEdgeFlux
  deriving DecidableEq, Repr

/-- Checks that `subs` forms an exact consecutive non-empty subdivision `[curT, 1]` of `S`,
and matches every Neumann traction component (`x` and/or `y`) at load multiplier `lam`. -/
def checkStressSubSegsAux (S : BdrySegSpec2D) (lam : ℚ) (curT : ℚ) : List StressBdrySubSeg → Bool
  | [] => false
  | [sub] =>
      let pExp := segParamQ S.p S.q sub.t0
      let qExp := segParamQ S.p S.q sub.t1
      let dt := sub.t1 - sub.t0
      let okGeom := decide (sub.t0 = curT) && decide (sub.t0 < sub.t1) && decide (sub.t1 = 1) &&
        decide (sub.edge.p = pExp) && decide (sub.edge.q = qExp)
      let okX := match S.bcX with
        | .dirichlet _ => true
        | .neumann τ0 τ1 =>
            let rhs := (τ0.addMulQ lam τ1).scaleQ dt
            decide (sub.edge.tractVec.vx.evalQ pExp = rhs.evalQ pExp) &&
            decide (sub.edge.tractVec.vx.evalQ qExp = rhs.evalQ qExp)
      let okY := match S.bcY with
        | .dirichlet _ => true
        | .neumann τ0 τ1 =>
            let rhs := (τ0.addMulQ lam τ1).scaleQ dt
            decide (sub.edge.tractVec.vy.evalQ pExp = rhs.evalQ pExp) &&
            decide (sub.edge.tractVec.vy.evalQ qExp = rhs.evalQ qExp)
      okGeom && okX && okY
  | sub :: next :: rest =>
      let pExp := segParamQ S.p S.q sub.t0
      let qExp := segParamQ S.p S.q sub.t1
      let dt := sub.t1 - sub.t0
      let okGeom := decide (sub.t0 = curT) && decide (sub.t0 < sub.t1) &&
        decide (sub.edge.p = pExp) && decide (sub.edge.q = qExp)
      let okX := match S.bcX with
        | .dirichlet _ => true
        | .neumann τ0 τ1 =>
            let rhs := (τ0.addMulQ lam τ1).scaleQ dt
            decide (sub.edge.tractVec.vx.evalQ pExp = rhs.evalQ pExp) &&
            decide (sub.edge.tractVec.vx.evalQ qExp = rhs.evalQ qExp)
      let okY := match S.bcY with
        | .dirichlet _ => true
        | .neumann τ0 τ1 =>
            let rhs := (τ0.addMulQ lam τ1).scaleQ dt
            decide (sub.edge.tractVec.vy.evalQ pExp = rhs.evalQ pExp) &&
            decide (sub.edge.tractVec.vy.evalQ qExp = rhs.evalQ qExp)
      okGeom && okX && okY && checkStressSubSegsAux S lam sub.t1 (next :: rest)

def checkStressSubSegs (S : BdrySegSpec2D) (lam : ℚ) (subs : List StressBdrySubSeg) : Bool :=
  checkStressSubSegsAux S lam 0 subs

/-- Exact rational Dirichlet boundary work `∫_S (σ n)_D · g_D` on one coarse boundary segment `S`. -/
def stressSubSegsDirWorkQ (S : BdrySegSpec2D) (subs : List StressBdrySubSeg) : ℚ :=
  (subs.map fun sub =>
    (match S.bcX with | .dirichlet gx => segAffMulScalarQ sub.edge.p sub.edge.q sub.edge.tractVec.vx gx | .neumann _ _ => 0) +
    (match S.bcY with | .dirichlet gy => segAffMulScalarQ sub.edge.p sub.edge.q sub.edge.tractVec.vy gy | .neumann _ _ => 0)).sum

lemma HalfEdgeFlux.flux_split_xy (h : HalfEdgeFlux) (v : ℝ × ℝ → ℝ × ℝ)
    (hcx : IntervalIntegrable (fun t =>
      h.tractVec.vx.evalR (segParamR ((h.p.1 : ℝ), (h.p.2 : ℝ)) ((h.q.1 : ℝ), (h.q.2 : ℝ)) t) *
      (v (segParamR ((h.p.1 : ℝ), (h.p.2 : ℝ)) ((h.q.1 : ℝ), (h.q.2 : ℝ)) t)).1) volume 0 1)
    (hcy : IntervalIntegrable (fun t =>
      h.tractVec.vy.evalR (segParamR ((h.p.1 : ℝ), (h.p.2 : ℝ)) ((h.q.1 : ℝ), (h.q.2 : ℝ)) t) *
      (v (segParamR ((h.p.1 : ℝ), (h.p.2 : ℝ)) ((h.q.1 : ℝ), (h.q.2 : ℝ)) t)).2) volume 0 1) :
    h.flux v =
      (∫ t in (0 : ℝ)..1,
        h.tractVec.vx.evalR (segParamR ((h.p.1 : ℝ), (h.p.2 : ℝ)) ((h.q.1 : ℝ), (h.q.2 : ℝ)) t) *
        (v (segParamR ((h.p.1 : ℝ), (h.p.2 : ℝ)) ((h.q.1 : ℝ), (h.q.2 : ℝ)) t)).1) +
      (∫ t in (0 : ℝ)..1,
        h.tractVec.vy.evalR (segParamR ((h.p.1 : ℝ), (h.p.2 : ℝ)) ((h.q.1 : ℝ), (h.q.2 : ℝ)) t) *
        (v (segParamR ((h.p.1 : ℝ), (h.p.2 : ℝ)) ((h.q.1 : ℝ), (h.q.2 : ℝ)) t)).2) := by
  rw [h.flux_eq_tractVec, ← intervalIntegral.integral_add hcx hcy]
  rfl

private lemma cont_seg_comp (A B : ℚ × ℚ) (v : ℝ × ℝ → ℝ × ℝ)
    (hcont : ContinuousOn (fun t => v (segParamR ((A.1 : ℝ), (A.2 : ℝ)) ((B.1 : ℝ), (B.2 : ℝ)) t)) (Icc (0 : ℝ) 1))
    (f : AffScalarRat) {t0 t1 : ℚ} (ht0 : (0 : ℝ) ≤ t0) (ht1 : (t1 : ℝ) ≤ 1) (hle : (t0 : ℝ) ≤ t1) :
    IntervalIntegrable (fun t => f.evalR (segParamR ((A.1 : ℝ), (A.2 : ℝ)) ((B.1 : ℝ), (B.2 : ℝ)) t) *
      (v (segParamR ((A.1 : ℝ), (A.2 : ℝ)) ((B.1 : ℝ), (B.2 : ℝ)) t)).1) volume t0 t1 ∧
    IntervalIntegrable (fun t => f.evalR (segParamR ((A.1 : ℝ), (A.2 : ℝ)) ((B.1 : ℝ), (B.2 : ℝ)) t) *
      (v (segParamR ((A.1 : ℝ), (A.2 : ℝ)) ((B.1 : ℝ), (B.2 : ℝ)) t)).2) volume t0 t1 := by
  have hsub : Icc (t0 : ℝ) t1 ⊆ Icc (0 : ℝ) 1 := fun t ⟨h1, h2⟩ => ⟨ht0.trans h1, h2.trans ht1⟩
  have hγ : Continuous (segParamR ((A.1 : ℝ), (A.2 : ℝ)) ((B.1 : ℝ), (B.2 : ℝ))) := by
    unfold segParamR; fun_prop
  have hf : ContinuousOn (fun t => f.evalR (segParamR ((A.1 : ℝ), (A.2 : ℝ)) ((B.1 : ℝ), (B.2 : ℝ)) t)) (Icc (t0 : ℝ) t1) :=
    (f.contDiff.continuous.comp hγ).continuousOn
  have hv1 : ContinuousOn (fun t => (v (segParamR ((A.1 : ℝ), (A.2 : ℝ)) ((B.1 : ℝ), (B.2 : ℝ)) t)).1) (Icc (t0 : ℝ) t1) :=
    (continuous_fst.comp_continuousOn hcont).mono hsub
  have hv2 : ContinuousOn (fun t => (v (segParamR ((A.1 : ℝ), (A.2 : ℝ)) ((B.1 : ℝ), (B.2 : ℝ)) t)).2) (Icc (t0 : ℝ) t1) :=
    (continuous_snd.comp_continuousOn hcont).mono hsub
  exact ⟨((hf.mul hv1).mono (by rw [uIcc_of_le hle])).intervalIntegrable,
         ((hf.mul hv2).mono (by rw [uIcc_of_le hle])).intervalIntegrable⟩

private lemma cont_subseg_comp (A B : ℚ × ℚ) (v : ℝ × ℝ → ℝ × ℝ)
    (hcont : ContinuousOn (fun t => v (segParamR ((A.1 : ℝ), (A.2 : ℝ)) ((B.1 : ℝ), (B.2 : ℝ)) t)) (Icc (0 : ℝ) 1))
    (f : AffScalarRat) {t0 t1 : ℚ} (ht0 : (0 : ℝ) ≤ t0) (ht1 : (t1 : ℝ) ≤ 1) (hle : (t0 : ℝ) ≤ t1) :
    let p := segParamQ A B t0; let q := segParamQ A B t1
    IntervalIntegrable (fun s => f.evalR (segParamR ((p.1 : ℝ), (p.2 : ℝ)) ((q.1 : ℝ), (q.2 : ℝ)) s) *
      (v (segParamR ((p.1 : ℝ), (p.2 : ℝ)) ((q.1 : ℝ), (q.2 : ℝ)) s)).1) volume 0 1 ∧
    IntervalIntegrable (fun s => f.evalR (segParamR ((p.1 : ℝ), (p.2 : ℝ)) ((q.1 : ℝ), (q.2 : ℝ)) s) *
      (v (segParamR ((p.1 : ℝ), (p.2 : ℝ)) ((q.1 : ℝ), (q.2 : ℝ)) s)).2) volume 0 1 := by
  intro p q
  have hmap : MapsTo (fun s : ℝ => (t0 : ℝ) + ((t1 : ℝ) - t0) * s) (Icc (0 : ℝ) 1) (Icc (0 : ℝ) 1) := by
    intro s ⟨hs0, hs1⟩; exact ⟨by nlinarith, by nlinarith⟩
  have haff : Continuous (fun s : ℝ => (t0 : ℝ) + ((t1 : ℝ) - t0) * s) := by fun_prop
  have hv_sub : ContinuousOn (fun s => v (segParamR ((p.1 : ℝ), (p.2 : ℝ)) ((q.1 : ℝ), (q.2 : ℝ)) s)) (Icc (0 : ℝ) 1) := by
    have heq : (fun s => v (segParamR ((p.1 : ℝ), (p.2 : ℝ)) ((q.1 : ℝ), (q.2 : ℝ)) s)) =
        fun s => v (segParamR ((A.1 : ℝ), (A.2 : ℝ)) ((B.1 : ℝ), (B.2 : ℝ)) ((t0 : ℝ) + ((t1 : ℝ) - t0) * s)) := by
      funext s; rw [segParamR_sub]
    rw [heq]; exact hcont.comp haff.continuousOn hmap
  have hγ : Continuous (segParamR ((p.1 : ℝ), (p.2 : ℝ)) ((q.1 : ℝ), (q.2 : ℝ))) := by
    unfold segParamR; fun_prop
  have hf : ContinuousOn (fun s => f.evalR (segParamR ((p.1 : ℝ), (p.2 : ℝ)) ((q.1 : ℝ), (q.2 : ℝ)) s)) (Icc (0 : ℝ) 1) :=
    (f.contDiff.continuous.comp hγ).continuousOn
  exact ⟨((hf.mul (continuous_fst.comp_continuousOn hv_sub)).mono (by rw [uIcc_of_le zero_le_one])).intervalIntegrable,
         ((hf.mul (continuous_snd.comp_continuousOn hv_sub)).mono (by rw [uIcc_of_le zero_le_one])).intervalIntegrable⟩

private lemma checkStressSubSegsAux_bounds {S : BdrySegSpec2D} {lam curT : ℚ}
    {subs : List StressBdrySubSeg} (h : checkStressSubSegsAux S lam curT subs = true) :
    curT < 1 := by
  induction subs generalizing curT with
  | nil => simp [checkStressSubSegsAux] at h
  | cons sub rest ih =>
    cases rest with
    | nil =>
      simp only [checkStressSubSegsAux, Bool.and_eq_true, decide_eq_true_eq] at h
      linarith [h.1.1.1.1.1.1, h.1.1.1.1.1.2, h.1.1.1.1.2]
    | cons next tl =>
      simp only [checkStressSubSegsAux, Bool.and_eq_true, decide_eq_true_eq] at h
      have h1 := ih h.2
      linarith [h.1.1.1.1.1.1, h.1.1.1.1.1.2]

/-- Every point `γ(t)` (`t ∈ [curT, 1]`) of a valid stress boundary subdivision lies on some
sub-edge `sub.edge` in `subs`. -/
private lemma checkStressSubSegsAux_cover {S : BdrySegSpec2D} {lam curT : ℚ}
    {subs : List StressBdrySubSeg} (hchk : checkStressSubSegsAux S lam curT subs = true)
    {Ω : Set (ℝ × ℝ)}
    (hin : ∀ sub ∈ subs, ∀ s ∈ Icc (0 : ℝ) 1,
      segParamR ((sub.edge.p.1 : ℝ), (sub.edge.p.2 : ℝ)) ((sub.edge.q.1 : ℝ), (sub.edge.q.2 : ℝ)) s ∈ Ω) :
    ∀ t ∈ Icc (curT : ℝ) 1, segParamR ((S.p.1 : ℝ), (S.p.2 : ℝ)) ((S.q.1 : ℝ), (S.q.2 : ℝ)) t ∈ Ω := by
  induction subs generalizing curT with
  | nil => simp [checkStressSubSegsAux] at hchk
  | cons sub rest ih =>
    cases rest with
    | nil =>
      simp only [checkStressSubSegsAux, Bool.and_eq_true, decide_eq_true_eq] at hchk
      rcases hchk with ⟨⟨⟨⟨⟨⟨ht0, hlt⟩, ht1⟩, hpEq⟩, hqEq⟩, _⟩, _⟩
      intro t ⟨htL, htR⟩
      have hdt : (0 : ℝ) < (sub.t1 : ℝ) - sub.t0 := by exact_mod_cast sub_pos.mpr hlt
      let s : ℝ := (t - sub.t0) / ((sub.t1 : ℝ) - sub.t0)
      have hs0 : 0 ≤ s := div_nonneg (by rw [ht0]; linarith) hdt.le
      have hs1 : s ≤ 1 := (div_le_one hdt).2 (by rw [ht1]; push_cast; linarith)
      have hpt := hin sub (by simp) s ⟨hs0, hs1⟩
      rw [hpEq, hqEq, segParamR_sub] at hpt
      have heq : (sub.t0 : ℝ) + ((sub.t1 : ℝ) - sub.t0) * s = t := by
        dsimp only [s]; field_simp [hdt.ne']; ring
      rwa [heq] at hpt
    | cons next tl =>
      simp only [checkStressSubSegsAux, Bool.and_eq_true, decide_eq_true_eq] at hchk
      rcases hchk with ⟨⟨⟨⟨⟨⟨ht0, hlt⟩, hpEq⟩, hqEq⟩, _⟩, _⟩, hrest⟩
      intro t ⟨htL, htR⟩
      by_cases hmid : t ≤ (sub.t1 : ℝ)
      · have hdt : (0 : ℝ) < (sub.t1 : ℝ) - sub.t0 := by exact_mod_cast sub_pos.mpr hlt
        let s : ℝ := (t - sub.t0) / ((sub.t1 : ℝ) - sub.t0)
        have hs0 : 0 ≤ s := div_nonneg (by rw [ht0]; linarith) hdt.le
        have hs1 : s ≤ 1 := (div_le_one hdt).2 (by linarith)
        have hpt := hin sub (by simp) s ⟨hs0, hs1⟩
        rw [hpEq, hqEq, segParamR_sub] at hpt
        have heq : (sub.t0 : ℝ) + ((sub.t1 : ℝ) - sub.t0) * s = t := by
          dsimp only [s]; field_simp [hdt.ne']; ring
        rwa [heq] at hpt
      · exact ih hrest (fun u hu => hin u (by simp [hu])) t ⟨le_of_not_ge hmid, htR⟩

/-- Helper: evaluates one stress sub-edge's `x` & `y` fluxes under homogeneous or prescribed Dirichlet BCs. -/
private lemma oneStressSubSeg_sound (S : BdrySegSpec2D) (lam : ℚ) (sub : StressBdrySubSeg)
    (ht0_ge0 : (0 : ℝ) ≤ sub.t0) (ht1_le1 : (sub.t1 : ℝ) ≤ 1) (hlt : sub.t0 < sub.t1)
    (hpEq : sub.edge.p = segParamQ S.p S.q sub.t0)
    (hqEq : sub.edge.q = segParamQ S.p S.q sub.t1)
    (hokX : (match S.bcX with
        | .dirichlet _ => true
        | .neumann τ0 τ1 =>
            let rhs := (τ0.addMulQ lam τ1).scaleQ (sub.t1 - sub.t0)
            decide (sub.edge.tractVec.vx.evalQ (segParamQ S.p S.q sub.t0) = rhs.evalQ (segParamQ S.p S.q sub.t0)) &&
            decide (sub.edge.tractVec.vx.evalQ (segParamQ S.p S.q sub.t1) = rhs.evalQ (segParamQ S.p S.q sub.t1))) = true)
    (hokY : (match S.bcY with
        | .dirichlet _ => true
        | .neumann τ0 τ1 =>
            let rhs := (τ0.addMulQ lam τ1).scaleQ (sub.t1 - sub.t0)
            decide (sub.edge.tractVec.vy.evalQ (segParamQ S.p S.q sub.t0) = rhs.evalQ (segParamQ S.p S.q sub.t0)) &&
            decide (sub.edge.tractVec.vy.evalQ (segParamQ S.p S.q sub.t1) = rhs.evalQ (segParamQ S.p S.q sub.t1))) = true)
    (v : ℝ × ℝ → ℝ × ℝ)
    (hcont : ContinuousOn (fun t => v (segParamR ((S.p.1 : ℝ), (S.p.2 : ℝ)) ((S.q.1 : ℝ), (S.q.2 : ℝ)) t)) (Icc (0 : ℝ) 1)) :
    let γ := segParamR ((S.p.1 : ℝ), (S.p.2 : ℝ)) ((S.q.1 : ℝ), (S.q.2 : ℝ))
    ((∀ t ∈ Icc (0 : ℝ) 1,
      (match S.bcX with | .dirichlet _ => (v (γ t)).1 = 0 | .neumann _ _ => True) ∧
      (match S.bcY with | .dirichlet _ => (v (γ t)).2 = 0 | .neumann _ _ => True)) →
      sub.edge.flux v =
        (match S.bcX with | .neumann τ0 τ1 => ∫ t in (sub.t0 : ℝ)..(sub.t1 : ℝ), (τ0.addMulQ lam τ1).evalR (γ t) * (v (γ t)).1 | .dirichlet _ => 0) +
        (match S.bcY with | .neumann τ0 τ1 => ∫ t in (sub.t0 : ℝ)..(sub.t1 : ℝ), (τ0.addMulQ lam τ1).evalR (γ t) * (v (γ t)).2 | .dirichlet _ => 0)) ∧
    ((∀ t ∈ Icc (0 : ℝ) 1,
      (match S.bcX with | .dirichlet gx => (v (γ t)).1 = gx.evalR (γ t) | .neumann _ _ => True) ∧
      (match S.bcY with | .dirichlet gy => (v (γ t)).2 = gy.evalR (γ t) | .neumann _ _ => True)) →
      sub.edge.flux v =
        (match S.bcX with | .neumann τ0 τ1 => ∫ t in (sub.t0 : ℝ)..(sub.t1 : ℝ), (τ0.addMulQ lam τ1).evalR (γ t) * (v (γ t)).1 | .dirichlet _ => 0) +
        (match S.bcY with | .neumann τ0 τ1 => ∫ t in (sub.t0 : ℝ)..(sub.t1 : ℝ), (τ0.addMulQ lam τ1).evalR (γ t) * (v (γ t)).2 | .dirichlet _ => 0) +
        ((match S.bcX with | .dirichlet gx => segAffMulScalarQ sub.edge.p sub.edge.q sub.edge.tractVec.vx gx | .neumann _ _ => 0 : ℚ) : ℝ) +
        ((match S.bcY with | .dirichlet gy => segAffMulScalarQ sub.edge.p sub.edge.q sub.edge.tractVec.vy gy | .neumann _ _ => 0 : ℚ) : ℝ)) := by
  intro γ
  have hltR : (sub.t0 : ℝ) ≤ sub.t1 := by exact_mod_cast hlt.le
  have hsplit : sub.edge.flux v =
      (∫ s in (0 : ℝ)..1,
        sub.edge.tractVec.vx.evalR (segParamR ((sub.edge.p.1 : ℝ), (sub.edge.p.2 : ℝ)) ((sub.edge.q.1 : ℝ), (sub.edge.q.2 : ℝ)) s) *
        (v (segParamR ((sub.edge.p.1 : ℝ), (sub.edge.p.2 : ℝ)) ((sub.edge.q.1 : ℝ), (sub.edge.q.2 : ℝ)) s)).1) +
      (∫ s in (0 : ℝ)..1,
        sub.edge.tractVec.vy.evalR (segParamR ((sub.edge.p.1 : ℝ), (sub.edge.p.2 : ℝ)) ((sub.edge.q.1 : ℝ), (sub.edge.q.2 : ℝ)) s) *
        (v (segParamR ((sub.edge.p.1 : ℝ), (sub.edge.p.2 : ℝ)) ((sub.edge.q.1 : ℝ), (sub.edge.q.2 : ℝ)) s)).2) := by
    apply sub.edge.flux_split_xy v
    · rw [hpEq, hqEq]; exact (cont_subseg_comp S.p S.q v hcont sub.edge.tractVec.vx ht0_ge0 ht1_le1 hltR).1
    · rw [hpEq, hqEq]; exact (cont_subseg_comp S.p S.q v hcont sub.edge.tractVec.vy ht0_ge0 ht1_le1 hltR).2
  have hmap_in : ∀ s ∈ uIcc (0 : ℝ) 1, (sub.t0 : ℝ) + ((sub.t1 : ℝ) - sub.t0) * s ∈ Icc (0 : ℝ) 1 := by
    intro s hs; rw [uIcc_of_le zero_le_one] at hs
    exact ⟨by nlinarith [hs.1, hs.2], by nlinarith [hs.1, hs.2]⟩
  have hneumX : ∀ (τ0 τ1 : AffScalarRat), S.bcX = .neumann τ0 τ1 →
      (∫ s in (0 : ℝ)..1,
        sub.edge.tractVec.vx.evalR (segParamR ((sub.edge.p.1 : ℝ), (sub.edge.p.2 : ℝ)) ((sub.edge.q.1 : ℝ), (sub.edge.q.2 : ℝ)) s) *
        (v (segParamR ((sub.edge.p.1 : ℝ), (sub.edge.p.2 : ℝ)) ((sub.edge.q.1 : ℝ), (sub.edge.q.2 : ℝ)) s)).1) =
      ∫ t in (sub.t0 : ℝ)..(sub.t1 : ℝ), (τ0.addMulQ lam τ1).evalR (γ t) * (v (γ t)).1 := by
    intro τ0 τ1 hbc; rw [hbc] at hokX; simp only [Bool.and_eq_true, decide_eq_true_eq] at hokX
    rw [hpEq, hqEq]
    have hcongr : (fun s => sub.edge.tractVec.vx.evalR
          (segParamR (((segParamQ S.p S.q sub.t0).1 : ℝ), ((segParamQ S.p S.q sub.t0).2 : ℝ))
            (((segParamQ S.p S.q sub.t1).1 : ℝ), ((segParamQ S.p S.q sub.t1).2 : ℝ)) s) *
          (v (segParamR (((segParamQ S.p S.q sub.t0).1 : ℝ), ((segParamQ S.p S.q sub.t0).2 : ℝ))
            (((segParamQ S.p S.q sub.t1).1 : ℝ), ((segParamQ S.p S.q sub.t1).2 : ℝ)) s)).1) =
        fun s => ((sub.t1 : ℝ) - sub.t0) * ((τ0.addMulQ lam τ1).evalR
          (segParamR (((segParamQ S.p S.q sub.t0).1 : ℝ), ((segParamQ S.p S.q sub.t0).2 : ℝ))
            (((segParamQ S.p S.q sub.t1).1 : ℝ), ((segParamQ S.p S.q sub.t1).2 : ℝ)) s) *
          (v (segParamR (((segParamQ S.p S.q sub.t0).1 : ℝ), ((segParamQ S.p S.q sub.t0).2 : ℝ))
            (((segParamQ S.p S.q sub.t1).1 : ℝ), ((segParamQ S.p S.q sub.t1).2 : ℝ)) s)).1) := by
      ext s
      have h1 := affine_scalar_eq_on_segment sub.edge.tractVec.vx ((τ0.addMulQ lam τ1).scaleQ (sub.t1 - sub.t0))
        (segParamQ S.p S.q sub.t0) (segParamQ S.p S.q sub.t1) hokX.1 hokX.2 s
      rw [AffScalarRat.scaleQ_evalR] at h1
      have h1' : sub.edge.tractVec.vx.evalR
          (segParamR (((segParamQ S.p S.q sub.t0).1 : ℝ), ((segParamQ S.p S.q sub.t0).2 : ℝ))
            (((segParamQ S.p S.q sub.t1).1 : ℝ), ((segParamQ S.p S.q sub.t1).2 : ℝ)) s) =
          ((sub.t1 : ℝ) - sub.t0) * (τ0.addMulQ lam τ1).evalR
            (segParamR (((segParamQ S.p S.q sub.t0).1 : ℝ), ((segParamQ S.p S.q sub.t0).2 : ℝ))
              (((segParamQ S.p S.q sub.t1).1 : ℝ), ((segParamQ S.p S.q sub.t1).2 : ℝ)) s) := by
        simpa [segParamR, Rat.cast_sub] using h1
      rw [h1']; ring
    rw [hcongr, intervalIntegral.integral_const_mul]
    exact interval_subseg_rescale S.p S.q hlt (fun z => (τ0.addMulQ lam τ1).evalR z * (v z).1)
  have hneumY : ∀ (τ0 τ1 : AffScalarRat), S.bcY = .neumann τ0 τ1 →
      (∫ s in (0 : ℝ)..1,
        sub.edge.tractVec.vy.evalR (segParamR ((sub.edge.p.1 : ℝ), (sub.edge.p.2 : ℝ)) ((sub.edge.q.1 : ℝ), (sub.edge.q.2 : ℝ)) s) *
        (v (segParamR ((sub.edge.p.1 : ℝ), (sub.edge.p.2 : ℝ)) ((sub.edge.q.1 : ℝ), (sub.edge.q.2 : ℝ)) s)).2) =
      ∫ t in (sub.t0 : ℝ)..(sub.t1 : ℝ), (τ0.addMulQ lam τ1).evalR (γ t) * (v (γ t)).2 := by
    intro τ0 τ1 hbc; rw [hbc] at hokY; simp only [Bool.and_eq_true, decide_eq_true_eq] at hokY
    rw [hpEq, hqEq]
    have hcongr : (fun s => sub.edge.tractVec.vy.evalR
          (segParamR (((segParamQ S.p S.q sub.t0).1 : ℝ), ((segParamQ S.p S.q sub.t0).2 : ℝ))
            (((segParamQ S.p S.q sub.t1).1 : ℝ), ((segParamQ S.p S.q sub.t1).2 : ℝ)) s) *
          (v (segParamR (((segParamQ S.p S.q sub.t0).1 : ℝ), ((segParamQ S.p S.q sub.t0).2 : ℝ))
            (((segParamQ S.p S.q sub.t1).1 : ℝ), ((segParamQ S.p S.q sub.t1).2 : ℝ)) s)).2) =
        fun s => ((sub.t1 : ℝ) - sub.t0) * ((τ0.addMulQ lam τ1).evalR
          (segParamR (((segParamQ S.p S.q sub.t0).1 : ℝ), ((segParamQ S.p S.q sub.t0).2 : ℝ))
            (((segParamQ S.p S.q sub.t1).1 : ℝ), ((segParamQ S.p S.q sub.t1).2 : ℝ)) s) *
          (v (segParamR (((segParamQ S.p S.q sub.t0).1 : ℝ), ((segParamQ S.p S.q sub.t0).2 : ℝ))
            (((segParamQ S.p S.q sub.t1).1 : ℝ), ((segParamQ S.p S.q sub.t1).2 : ℝ)) s)).2) := by
      ext s
      have h1 := affine_scalar_eq_on_segment sub.edge.tractVec.vy ((τ0.addMulQ lam τ1).scaleQ (sub.t1 - sub.t0))
        (segParamQ S.p S.q sub.t0) (segParamQ S.p S.q sub.t1) hokY.1 hokY.2 s
      rw [AffScalarRat.scaleQ_evalR] at h1
      have h1' : sub.edge.tractVec.vy.evalR
          (segParamR (((segParamQ S.p S.q sub.t0).1 : ℝ), ((segParamQ S.p S.q sub.t0).2 : ℝ))
            (((segParamQ S.p S.q sub.t1).1 : ℝ), ((segParamQ S.p S.q sub.t1).2 : ℝ)) s) =
          ((sub.t1 : ℝ) - sub.t0) * (τ0.addMulQ lam τ1).evalR
            (segParamR (((segParamQ S.p S.q sub.t0).1 : ℝ), ((segParamQ S.p S.q sub.t0).2 : ℝ))
              (((segParamQ S.p S.q sub.t1).1 : ℝ), ((segParamQ S.p S.q sub.t1).2 : ℝ)) s) := by
        simpa [segParamR, Rat.cast_sub] using h1
      rw [h1']; ring
    rw [hcongr, intervalIntegral.integral_const_mul]
    exact interval_subseg_rescale S.p S.q hlt (fun z => (τ0.addMulQ lam τ1).evalR z * (v z).2)
  constructor
  · intro hhom; rw [hsplit]
    have hX : (∫ s in (0 : ℝ)..1,
          sub.edge.tractVec.vx.evalR (segParamR ((sub.edge.p.1 : ℝ), (sub.edge.p.2 : ℝ)) ((sub.edge.q.1 : ℝ), (sub.edge.q.2 : ℝ)) s) *
          (v (segParamR ((sub.edge.p.1 : ℝ), (sub.edge.p.2 : ℝ)) ((sub.edge.q.1 : ℝ), (sub.edge.q.2 : ℝ)) s)).1) =
        (match S.bcX with | .neumann τ0 τ1 => ∫ t in (sub.t0 : ℝ)..(sub.t1 : ℝ), (τ0.addMulQ lam τ1).evalR (γ t) * (v (γ t)).1 | .dirichlet _ => 0) := by
      cases hbc : S.bcX with
      | neumann τ0 τ1 => exact hneumX τ0 τ1 hbc
      | dirichlet _ =>
        have hz : ∀ s ∈ uIcc (0 : ℝ) 1,
            sub.edge.tractVec.vx.evalR (segParamR ((sub.edge.p.1 : ℝ), (sub.edge.p.2 : ℝ)) ((sub.edge.q.1 : ℝ), (sub.edge.q.2 : ℝ)) s) *
            (v (segParamR ((sub.edge.p.1 : ℝ), (sub.edge.p.2 : ℝ)) ((sub.edge.q.1 : ℝ), (sub.edge.q.2 : ℝ)) s)).1 = 0 := by
          intro s hs; rw [hpEq, hqEq, segParamR_sub]
          have h0v := (hhom _ (hmap_in s hs)).1; rw [hbc] at h0v; dsimp only at h0v; rw [h0v, mul_zero]
        rw [intervalIntegral.integral_congr hz, intervalIntegral.integral_zero]
    have hY : (∫ s in (0 : ℝ)..1,
          sub.edge.tractVec.vy.evalR (segParamR ((sub.edge.p.1 : ℝ), (sub.edge.p.2 : ℝ)) ((sub.edge.q.1 : ℝ), (sub.edge.q.2 : ℝ)) s) *
          (v (segParamR ((sub.edge.p.1 : ℝ), (sub.edge.p.2 : ℝ)) ((sub.edge.q.1 : ℝ), (sub.edge.q.2 : ℝ)) s)).2) =
        (match S.bcY with | .neumann τ0 τ1 => ∫ t in (sub.t0 : ℝ)..(sub.t1 : ℝ), (τ0.addMulQ lam τ1).evalR (γ t) * (v (γ t)).2 | .dirichlet _ => 0) := by
      cases hbc : S.bcY with
      | neumann τ0 τ1 => exact hneumY τ0 τ1 hbc
      | dirichlet _ =>
        have hz : ∀ s ∈ uIcc (0 : ℝ) 1,
            sub.edge.tractVec.vy.evalR (segParamR ((sub.edge.p.1 : ℝ), (sub.edge.p.2 : ℝ)) ((sub.edge.q.1 : ℝ), (sub.edge.q.2 : ℝ)) s) *
            (v (segParamR ((sub.edge.p.1 : ℝ), (sub.edge.p.2 : ℝ)) ((sub.edge.q.1 : ℝ), (sub.edge.q.2 : ℝ)) s)).2 = 0 := by
          intro s hs; rw [hpEq, hqEq, segParamR_sub]
          have h0v := (hhom _ (hmap_in s hs)).2; rw [hbc] at h0v; dsimp only at h0v; rw [h0v, mul_zero]
        rw [intervalIntegral.integral_congr hz, intervalIntegral.integral_zero]
    rw [hX, hY]
  · intro hsat; rw [hsplit]
    have hX : (∫ s in (0 : ℝ)..1,
          sub.edge.tractVec.vx.evalR (segParamR ((sub.edge.p.1 : ℝ), (sub.edge.p.2 : ℝ)) ((sub.edge.q.1 : ℝ), (sub.edge.q.2 : ℝ)) s) *
          (v (segParamR ((sub.edge.p.1 : ℝ), (sub.edge.p.2 : ℝ)) ((sub.edge.q.1 : ℝ), (sub.edge.q.2 : ℝ)) s)).1) =
        (match S.bcX with | .neumann τ0 τ1 => ∫ t in (sub.t0 : ℝ)..(sub.t1 : ℝ), (τ0.addMulQ lam τ1).evalR (γ t) * (v (γ t)).1 | .dirichlet _ => 0) +
        ((match S.bcX with | .dirichlet gx => segAffMulScalarQ sub.edge.p sub.edge.q sub.edge.tractVec.vx gx | .neumann _ _ => 0 : ℚ) : ℝ) := by
      cases hbc : S.bcX with
      | neumann τ0 τ1 => rw [hneumX τ0 τ1 hbc, Rat.cast_zero, add_zero]
      | dirichlet gx =>
        have hgx : ∀ s ∈ uIcc (0 : ℝ) 1,
            sub.edge.tractVec.vx.evalR (segParamR ((sub.edge.p.1 : ℝ), (sub.edge.p.2 : ℝ)) ((sub.edge.q.1 : ℝ), (sub.edge.q.2 : ℝ)) s) *
            (v (segParamR ((sub.edge.p.1 : ℝ), (sub.edge.p.2 : ℝ)) ((sub.edge.q.1 : ℝ), (sub.edge.q.2 : ℝ)) s)).1 =
            sub.edge.tractVec.vx.evalR (segParamR ((sub.edge.p.1 : ℝ), (sub.edge.p.2 : ℝ)) ((sub.edge.q.1 : ℝ), (sub.edge.q.2 : ℝ)) s) *
            gx.evalR (segParamR ((sub.edge.p.1 : ℝ), (sub.edge.p.2 : ℝ)) ((sub.edge.q.1 : ℝ), (sub.edge.q.2 : ℝ)) s) := by
          intro s hs; rw [hpEq, hqEq, segParamR_sub]
          have hgv := (hsat _ (hmap_in s hs)).1; rw [hbc] at hgv; dsimp only at hgv; rw [hgv]
        rw [intervalIntegral.integral_congr hgx, ← segAffMulScalarQ_eq_interval, zero_add]
    have hY : (∫ s in (0 : ℝ)..1,
          sub.edge.tractVec.vy.evalR (segParamR ((sub.edge.p.1 : ℝ), (sub.edge.p.2 : ℝ)) ((sub.edge.q.1 : ℝ), (sub.edge.q.2 : ℝ)) s) *
          (v (segParamR ((sub.edge.p.1 : ℝ), (sub.edge.p.2 : ℝ)) ((sub.edge.q.1 : ℝ), (sub.edge.q.2 : ℝ)) s)).2) =
        (match S.bcY with | .neumann τ0 τ1 => ∫ t in (sub.t0 : ℝ)..(sub.t1 : ℝ), (τ0.addMulQ lam τ1).evalR (γ t) * (v (γ t)).2 | .dirichlet _ => 0) +
        ((match S.bcY with | .dirichlet gy => segAffMulScalarQ sub.edge.p sub.edge.q sub.edge.tractVec.vy gy | .neumann _ _ => 0 : ℚ) : ℝ) := by
      cases hbc : S.bcY with
      | neumann τ0 τ1 => rw [hneumY τ0 τ1 hbc, Rat.cast_zero, add_zero]
      | dirichlet gy =>
        have hgy : ∀ s ∈ uIcc (0 : ℝ) 1,
            sub.edge.tractVec.vy.evalR (segParamR ((sub.edge.p.1 : ℝ), (sub.edge.p.2 : ℝ)) ((sub.edge.q.1 : ℝ), (sub.edge.q.2 : ℝ)) s) *
            (v (segParamR ((sub.edge.p.1 : ℝ), (sub.edge.p.2 : ℝ)) ((sub.edge.q.1 : ℝ), (sub.edge.q.2 : ℝ)) s)).2 =
            sub.edge.tractVec.vy.evalR (segParamR ((sub.edge.p.1 : ℝ), (sub.edge.p.2 : ℝ)) ((sub.edge.q.1 : ℝ), (sub.edge.q.2 : ℝ)) s) *
            gy.evalR (segParamR ((sub.edge.p.1 : ℝ), (sub.edge.p.2 : ℝ)) ((sub.edge.q.1 : ℝ), (sub.edge.q.2 : ℝ)) s) := by
          intro s hs; rw [hpEq, hqEq, segParamR_sub]
          have hgv := (hsat _ (hmap_in s hs)).2; rw [hbc] at hgv; dsimp only at hgv; rw [hgv]
        rw [intervalIntegral.integral_congr hgy, ← segAffMulScalarQ_eq_interval, zero_add]
    linarith [hX, hY]

/-- Soundness of `checkStressSubSegsAux`: telescopes sub-edge fluxes to exact `[curT, 1]` boundary work! -/
private theorem checkStressSubSegsAux_sound (S : BdrySegSpec2D) (lam : ℚ) (curT : ℚ)
    (subs : List StressBdrySubSeg) (h0 : (0 : ℝ) ≤ curT)
    (hchk : checkStressSubSegsAux S lam curT subs = true)
    (v : ℝ × ℝ → ℝ × ℝ)
    (hcont : ContinuousOn (fun t => v (segParamR ((S.p.1 : ℝ), (S.p.2 : ℝ)) ((S.q.1 : ℝ), (S.q.2 : ℝ)) t)) (Icc (0 : ℝ) 1)) :
    let γ := segParamR ((S.p.1 : ℝ), (S.p.2 : ℝ)) ((S.q.1 : ℝ), (S.q.2 : ℝ))
    ((∀ t ∈ Icc (0 : ℝ) 1,
      (match S.bcX with | .dirichlet _ => (v (γ t)).1 = 0 | .neumann _ _ => True) ∧
      (match S.bcY with | .dirichlet _ => (v (γ t)).2 = 0 | .neumann _ _ => True)) →
      (subs.map fun sub => sub.edge.flux v).sum =
        (match S.bcX with | .neumann τ0 τ1 => ∫ t in (curT : ℝ)..1, (τ0.addMulQ lam τ1).evalR (γ t) * (v (γ t)).1 | .dirichlet _ => 0) +
        (match S.bcY with | .neumann τ0 τ1 => ∫ t in (curT : ℝ)..1, (τ0.addMulQ lam τ1).evalR (γ t) * (v (γ t)).2 | .dirichlet _ => 0)) ∧
    ((∀ t ∈ Icc (0 : ℝ) 1,
      (match S.bcX with | .dirichlet gx => (v (γ t)).1 = gx.evalR (γ t) | .neumann _ _ => True) ∧
      (match S.bcY with | .dirichlet gy => (v (γ t)).2 = gy.evalR (γ t) | .neumann _ _ => True)) →
      (subs.map fun sub => sub.edge.flux v).sum =
        (match S.bcX with | .neumann τ0 τ1 => ∫ t in (curT : ℝ)..1, (τ0.addMulQ lam τ1).evalR (γ t) * (v (γ t)).1 | .dirichlet _ => 0) +
        (match S.bcY with | .neumann τ0 τ1 => ∫ t in (curT : ℝ)..1, (τ0.addMulQ lam τ1).evalR (γ t) * (v (γ t)).2 | .dirichlet _ => 0) +
        (stressSubSegsDirWorkQ S subs : ℝ)) := by
  intro γ
  induction subs generalizing curT with
  | nil => simp [checkStressSubSegsAux] at hchk
  | cons sub rest ih =>
    cases rest with
    | nil =>
      simp only [checkStressSubSegsAux, Bool.and_eq_true, decide_eq_true_eq] at hchk
      rcases hchk with ⟨⟨⟨⟨⟨⟨ht0, hlt⟩, ht1⟩, hpEq⟩, hqEq⟩, hokX⟩, hokY⟩
      have hsub := oneStressSubSeg_sound S lam sub (by rw [ht0]; exact h0) (by rw [ht1]; norm_num)
        hlt hpEq hqEq hokX hokY v hcont
      simp only [List.map_cons, List.map_nil, List.sum_cons, List.sum_nil, add_zero,
        stressSubSegsDirWorkQ, Rat.cast_add]
      constructor
      · intro hhom; rw [hsub.1 hhom, ht0, ht1]; simp only [Rat.cast_one]; rfl
      · intro hsat; rw [hsub.2 hsat, ht0, ht1]; simp only [Rat.cast_one]; dsimp only [γ]; ring
    | cons next tl =>
      simp only [checkStressSubSegsAux, Bool.and_eq_true, decide_eq_true_eq] at hchk
      rcases hchk with ⟨⟨⟨⟨⟨⟨ht0, hlt⟩, hpEq⟩, hqEq⟩, hokX⟩, hokY⟩, hrest⟩
      have ht1_lt1 : sub.t1 < 1 := checkStressSubSegsAux_bounds hrest
      have ht0_ge0 : (0 : ℝ) ≤ sub.t0 := by rw [ht0]; exact h0
      have ht1_ge0 : (0 : ℝ) ≤ sub.t1 := le_trans ht0_ge0 (by exact_mod_cast hlt.le)
      have ht1_le1 : (sub.t1 : ℝ) ≤ 1 := by exact_mod_cast ht1_lt1.le
      have hltR : (sub.t0 : ℝ) ≤ sub.t1 := by exact_mod_cast hlt.le
      have hsub := oneStressSubSeg_sound S lam sub ht0_ge0 ht1_le1 hlt hpEq hqEq hokX hokY v hcont
      rcases ih sub.t1 ht1_ge0 hrest with ⟨ihHom, ihSat⟩
      have haddX :
          (match S.bcX with | .neumann τ0 τ1 => ∫ t in (sub.t0 : ℝ)..(sub.t1 : ℝ), (τ0.addMulQ lam τ1).evalR (γ t) * (v (γ t)).1 | .dirichlet _ => 0) +
          (match S.bcX with | .neumann τ0 τ1 => ∫ t in (sub.t1 : ℝ)..1, (τ0.addMulQ lam τ1).evalR (γ t) * (v (γ t)).1 | .dirichlet _ => 0) =
          (match S.bcX with | .neumann τ0 τ1 => ∫ t in (curT : ℝ)..1, (τ0.addMulQ lam τ1).evalR (γ t) * (v (γ t)).1 | .dirichlet _ => 0) := by
        rw [← ht0]
        cases S.bcX with
        | dirichlet _ => simp
        | neumann τ0 τ1 =>
          dsimp only
          have hi1 := (cont_seg_comp S.p S.q v hcont (τ0.addMulQ lam τ1) (t0 := sub.t0) (t1 := sub.t1) ht0_ge0 ht1_le1 hltR).1
          have hi2 := (cont_seg_comp S.p S.q v hcont (τ0.addMulQ lam τ1) (t0 := sub.t1) (t1 := 1) ht1_ge0 (by norm_num) (by simpa using ht1_le1)).1
          simp only [Rat.cast_one] at hi2
          exact intervalIntegral.integral_add_adjacent_intervals hi1 hi2
      have haddY :
          (match S.bcY with | .neumann τ0 τ1 => ∫ t in (sub.t0 : ℝ)..(sub.t1 : ℝ), (τ0.addMulQ lam τ1).evalR (γ t) * (v (γ t)).2 | .dirichlet _ => 0) +
          (match S.bcY with | .neumann τ0 τ1 => ∫ t in (sub.t1 : ℝ)..1, (τ0.addMulQ lam τ1).evalR (γ t) * (v (γ t)).2 | .dirichlet _ => 0) =
          (match S.bcY with | .neumann τ0 τ1 => ∫ t in (curT : ℝ)..1, (τ0.addMulQ lam τ1).evalR (γ t) * (v (γ t)).2 | .dirichlet _ => 0) := by
        rw [← ht0]
        cases S.bcY with
        | dirichlet _ => simp
        | neumann τ0 τ1 =>
          dsimp only
          have hi1 := (cont_seg_comp S.p S.q v hcont (τ0.addMulQ lam τ1) (t0 := sub.t0) (t1 := sub.t1) ht0_ge0 ht1_le1 hltR).2
          have hi2 := (cont_seg_comp S.p S.q v hcont (τ0.addMulQ lam τ1) (t0 := sub.t1) (t1 := 1) ht1_ge0 (by norm_num) (by simpa using ht1_le1)).2
          simp only [Rat.cast_one] at hi2
          exact intervalIntegral.integral_add_adjacent_intervals hi1 hi2
      constructor
      · intro hhom
        rw [List.map_cons, List.sum_cons, hsub.1 hhom, ihHom hhom]
        dsimp only [γ] at haddX haddY ⊢
        linarith [haddX, haddY]
      · intro hsat
        rw [List.map_cons, List.sum_cons, hsub.2 hsat, ihSat hsat]
        have hdir : (stressSubSegsDirWorkQ S (sub :: next :: tl) : ℝ) =
            ((match S.bcX with | .dirichlet gx => segAffMulScalarQ sub.edge.p sub.edge.q sub.edge.tractVec.vx gx | .neumann _ _ => 0 : ℚ) : ℝ) +
            ((match S.bcY with | .dirichlet gy => segAffMulScalarQ sub.edge.p sub.edge.q sub.edge.tractVec.vy gy | .neumann _ _ => 0 : ℚ) : ℝ) +
            (stressSubSegsDirWorkQ S (next :: tl) : ℝ) := by
          unfold stressSubSegsDirWorkQ; rw [List.map_cons, List.sum_cons, Rat.cast_add, Rat.cast_add]
        dsimp only [γ] at haddX haddY ⊢
        linarith [haddX, haddY, hdir]

/-- Splits `∫_0^1 (τ0 + lam τ1) · v` on a coarse segment `S` into `segDeadWork + lam * segLiveWork`. -/
private lemma seg_addMul_split (S : BdrySegSpec2D) (lam : ℚ) (v : ℝ × ℝ → ℝ × ℝ)
    (hcont : ContinuousOn (fun t => v (segParamR ((S.p.1 : ℝ), (S.p.2 : ℝ)) ((S.q.1 : ℝ), (S.q.2 : ℝ)) t)) (Icc (0 : ℝ) 1)) :
    let γ := segParamR ((S.p.1 : ℝ), (S.p.2 : ℝ)) ((S.q.1 : ℝ), (S.q.2 : ℝ))
    (match S.bcX with | .neumann τ0 τ1 => ∫ t in (0 : ℝ)..1, (τ0.addMulQ lam τ1).evalR (γ t) * (v (γ t)).1 | .dirichlet _ => 0) +
    (match S.bcY with | .neumann τ0 τ1 => ∫ t in (0 : ℝ)..1, (τ0.addMulQ lam τ1).evalR (γ t) * (v (γ t)).2 | .dirichlet _ => 0) =
    MeshProblem2D.segDeadWork S v + (lam : ℝ) * MeshProblem2D.segLiveWork S v := by
  intro γ
  have hX : (match S.bcX with | .neumann τ0 τ1 => ∫ t in (0 : ℝ)..1, (τ0.addMulQ lam τ1).evalR (γ t) * (v (γ t)).1 | .dirichlet _ => 0) =
      (match S.bcX with | .neumann τ0 _ => ∫ t in (0 : ℝ)..1, τ0.evalR (γ t) * (v (γ t)).1 | .dirichlet _ => 0) +
      (lam : ℝ) * (match S.bcX with | .neumann _ τ1 => ∫ t in (0 : ℝ)..1, τ1.evalR (γ t) * (v (γ t)).1 | .dirichlet _ => 0) := by
    cases S.bcX with
    | dirichlet _ => simp
    | neumann τ0 τ1 =>
      dsimp only
      have hpt : (fun t => (τ0.addMulQ lam τ1).evalR (γ t) * (v (γ t)).1) =
          fun t => τ0.evalR (γ t) * (v (γ t)).1 + (lam : ℝ) * (τ1.evalR (γ t) * (v (γ t)).1) := by
        ext t; rw [AffScalarRat.addMulQ_evalR]; ring
      have hi0 := (cont_seg_comp S.p S.q v hcont τ0 (t0 := 0) (t1 := 1) (by norm_num) (by norm_num) (by norm_num)).1
      have hi1 := (cont_seg_comp S.p S.q v hcont τ1 (t0 := 0) (t1 := 1) (by norm_num) (by norm_num) (by norm_num)).1
      simp only [Rat.cast_zero, Rat.cast_one] at hi0 hi1
      rw [hpt, intervalIntegral.integral_add hi0 (hi1.const_mul (lam : ℝ)), intervalIntegral.integral_const_mul]
  have hY : (match S.bcY with | .neumann τ0 τ1 => ∫ t in (0 : ℝ)..1, (τ0.addMulQ lam τ1).evalR (γ t) * (v (γ t)).2 | .dirichlet _ => 0) =
      (match S.bcY with | .neumann τ0 _ => ∫ t in (0 : ℝ)..1, τ0.evalR (γ t) * (v (γ t)).2 | .dirichlet _ => 0) +
      (lam : ℝ) * (match S.bcY with | .neumann _ τ1 => ∫ t in (0 : ℝ)..1, τ1.evalR (γ t) * (v (γ t)).2 | .dirichlet _ => 0) := by
    cases S.bcY with
    | dirichlet _ => simp
    | neumann τ0 τ1 =>
      dsimp only
      have hpt : (fun t => (τ0.addMulQ lam τ1).evalR (γ t) * (v (γ t)).2) =
          fun t => τ0.evalR (γ t) * (v (γ t)).2 + (lam : ℝ) * (τ1.evalR (γ t) * (v (γ t)).2) := by
        ext t; rw [AffScalarRat.addMulQ_evalR]; ring
      have hi0 := (cont_seg_comp S.p S.q v hcont τ0 (t0 := 0) (t1 := 1) (by norm_num) (by norm_num) (by norm_num)).2
      have hi1 := (cont_seg_comp S.p S.q v hcont τ1 (t0 := 0) (t1 := 1) (by norm_num) (by norm_num) (by norm_num)).2
      simp only [Rat.cast_zero, Rat.cast_one] at hi0 hi1
      rw [hpt, intervalIntegral.integral_add hi0 (hi1.const_mul (lam : ℝ)), intervalIntegral.integral_const_mul]
  unfold MeshProblem2D.segDeadWork MeshProblem2D.segLiveWork
  linarith [hX, hY]

/-! ### Kinematic Boundary Sub-Segment Matching & Exact Boundary Work -/

/-- One fine kinematic boundary sub-segment referencing cell `cellIdx` in the flat kinematic array. -/
structure KinBdrySubSeg where
  t0 : ℚ
  t1 : ℚ
  cellIdx : Nat
  deriving DecidableEq, Repr

/-- Checks that `subs` forms a non-empty consecutive subdivision `[curT, 1]` of `S`, every
sub-segment lies inside `arr[cellIdx]`, and matches homogeneous (`homMode = true`) or prescribed
(`homMode = false`) per-component Dirichlet BCs. -/
def checkKinSubSegsAux (S : BdrySegSpec2D) (arr : Array KinTriVel) (homMode : Bool) (curT : ℚ) :
    List KinBdrySubSeg → Bool
  | [] => false
  | [sub] =>
      match arr[sub.cellIdx]? with
      | none => false
      | some c =>
          let p := segParamQ S.p S.q sub.t0
          let q := segParamQ S.p S.q sub.t1
          let okGeom := decide (sub.t0 = curT) && decide (sub.t0 < sub.t1) && decide (sub.t1 = 1) &&
            Tri2DRat.ptInTriQ c.tri p && Tri2DRat.ptInTriQ c.tri q
          let okX := match S.bcX with
            | .neumann _ _ => true
            | .dirichlet gx =>
                if homMode then decide (c.vel.vx.evalQ p = 0) && decide (c.vel.vx.evalQ q = 0)
                else decide (c.vel.vx.evalQ p = gx.evalQ p) && decide (c.vel.vx.evalQ q = gx.evalQ q)
          let okY := match S.bcY with
            | .neumann _ _ => true
            | .dirichlet gy =>
                if homMode then decide (c.vel.vy.evalQ p = 0) && decide (c.vel.vy.evalQ q = 0)
                else decide (c.vel.vy.evalQ p = gy.evalQ p) && decide (c.vel.vy.evalQ q = gy.evalQ q)
          okGeom && okX && okY
  | sub :: next :: rest =>
      match arr[sub.cellIdx]? with
      | none => false
      | some c =>
          let p := segParamQ S.p S.q sub.t0
          let q := segParamQ S.p S.q sub.t1
          let okGeom := decide (sub.t0 = curT) && decide (sub.t0 < sub.t1) &&
            Tri2DRat.ptInTriQ c.tri p && Tri2DRat.ptInTriQ c.tri q
          let okX := match S.bcX with
            | .neumann _ _ => true
            | .dirichlet gx =>
                if homMode then decide (c.vel.vx.evalQ p = 0) && decide (c.vel.vx.evalQ q = 0)
                else decide (c.vel.vx.evalQ p = gx.evalQ p) && decide (c.vel.vx.evalQ q = gx.evalQ q)
          let okY := match S.bcY with
            | .neumann _ _ => true
            | .dirichlet gy =>
                if homMode then decide (c.vel.vy.evalQ p = 0) && decide (c.vel.vy.evalQ q = 0)
                else decide (c.vel.vy.evalQ p = gy.evalQ p) && decide (c.vel.vy.evalQ q = gy.evalQ q)
          okGeom && okX && okY && checkKinSubSegsAux S arr homMode sub.t1 (next :: rest)

def checkKinSubSegs (S : BdrySegSpec2D) (arr : Array KinTriVel) (homMode : Bool)
    (subs : List KinBdrySubSeg) : Bool :=
  checkKinSubSegsAux S arr homMode 0 subs

/-- Exact rational boundary dead work on `S` from kinematic sub-segments. -/
def kinSubSegsDeadWorkQ (S : BdrySegSpec2D) (arr : Array KinTriVel) (subs : List KinBdrySubSeg) : ℚ :=
  (subs.map fun sub =>
    match arr[sub.cellIdx]? with
    | none => 0
    | some c =>
        let p := segParamQ S.p S.q sub.t0
        let q := segParamQ S.p S.q sub.t1
        let dt := sub.t1 - sub.t0
        dt * ((match S.bcX with | .neumann τ0 _ => segAffMulScalarQ p q τ0 c.vel.vx | .dirichlet _ => 0) +
              (match S.bcY with | .neumann τ0 _ => segAffMulScalarQ p q τ0 c.vel.vy | .dirichlet _ => 0))).sum

/-- Exact rational boundary live work on `S` from kinematic sub-segments. -/
def kinSubSegsLiveWorkQ (S : BdrySegSpec2D) (arr : Array KinTriVel) (subs : List KinBdrySubSeg) : ℚ :=
  (subs.map fun sub =>
    match arr[sub.cellIdx]? with
    | none => 0
    | some c =>
        let p := segParamQ S.p S.q sub.t0
        let q := segParamQ S.p S.q sub.t1
        let dt := sub.t1 - sub.t0
        dt * ((match S.bcX with | .neumann _ τ1 => segAffMulScalarQ p q τ1 c.vel.vx | .dirichlet _ => 0) +
              (match S.bcY with | .neumann _ τ1 => segAffMulScalarQ p q τ1 c.vel.vy | .dirichlet _ => 0))).sum

private lemma segParamR_in_tri_of_ptInTriQ {T : Tri2DRat} (hpos : 0 < T.det2Q) {p q : ℚ × ℚ}
    (hp : Tri2DRat.ptInTriQ T p = true) (hq : Tri2DRat.ptInTriQ T q = true)
    {s : ℝ} (hs0 : 0 ≤ s) (hs1 : s ≤ 1) :
    segParamR ((p.1 : ℝ), (p.2 : ℝ)) ((q.1 : ℝ), (q.2 : ℝ)) s ∈ T.toGeom.set := by
  simp only [Tri2DRat.ptInTriQ, Bool.and_eq_true, decide_eq_true_eq] at hp hq
  have hori : ∀ (a b : ℚ × ℚ), 0 ≤ Tri2DRat.edgeOrientQ a b p → 0 ≤ Tri2DRat.edgeOrientQ a b q →
      0 ≤ Tri2DRat.edgeOrientR ((a.1 : ℝ), (a.2 : ℝ)) ((b.1 : ℝ), (b.2 : ℝ))
        (segParamR ((p.1 : ℝ), (p.2 : ℝ)) ((q.1 : ℝ), (q.2 : ℝ)) s) := by
    intro a b hpa hqa
    have heq : Tri2DRat.edgeOrientR ((a.1 : ℝ), (a.2 : ℝ)) ((b.1 : ℝ), (b.2 : ℝ))
        (segParamR ((p.1 : ℝ), (p.2 : ℝ)) ((q.1 : ℝ), (q.2 : ℝ)) s) =
        (1 - s) * (Tri2DRat.edgeOrientQ a b p : ℝ) + s * (Tri2DRat.edgeOrientQ a b q : ℝ) := by
      unfold Tri2DRat.edgeOrientR Tri2DRat.edgeOrientQ segParamR; push_cast; ring
    rw [heq]
    have h1 : (0 : ℝ) ≤ Tri2DRat.edgeOrientQ a b p := by exact_mod_cast hpa
    have h2 : (0 : ℝ) ≤ Tri2DRat.edgeOrientQ a b q := by exact_mod_cast hqa
    nlinarith
  exact Tri2DRat.mem_geom_set_of_edgeOrientR_nonneg (Tri2DRat.pos_of_det2Q_pos hpos)
    (hori T.v0 T.v1 hp.1.1 hq.1.1) (hori T.v1 T.v2 hp.1.2 hq.1.2) (hori T.v2 T.v0 hp.2 hq.2)

private lemma mem_of_toArray_getElem? {α : Type*} {l : List α} {i : Nat} {x : α}
    (h : l.toArray[i]? = some x) : x ∈ l := by
  have hget : l[i]? = some x := by simpa using h
  exact List.mem_of_getElem? hget

private lemma checkKinSubSegsAux_bounds {S : BdrySegSpec2D} {arr : Array KinTriVel} {hm : Bool}
    {curT : ℚ} {subs : List KinBdrySubSeg} (h : checkKinSubSegsAux S arr hm curT subs = true) :
    curT < 1 := by
  induction subs generalizing curT with
  | nil => simp [checkKinSubSegsAux] at h
  | cons sub rest ih =>
    cases rest with
    | nil =>
      unfold checkKinSubSegsAux at h
      cases hc : arr[sub.cellIdx]? with
      | none => rw [hc] at h; simp at h
      | some c =>
        rw [hc] at h; simp only [Bool.and_eq_true, decide_eq_true_eq] at h
        linarith [h.1.1.1.1.1.1, h.1.1.1.1.1.2, h.1.1.1.1.2]
    | cons next tl =>
      unfold checkKinSubSegsAux at h
      cases hc : arr[sub.cellIdx]? with
      | none => rw [hc] at h; simp at h
      | some c =>
        rw [hc] at h; simp only [Bool.and_eq_true, decide_eq_true_eq] at h
        have h1 := ih h.2
        linarith [h.1.1.1.1.1.1, h.1.1.1.1.1.2]

private lemma oneKinSubSeg_sound (S : BdrySegSpec2D) (cs : List KinTriVel)
    (hpos : ∀ c ∈ cs, 0 < c.tri.det2Q)
    (hcompat : ∀ c1 ∈ cs, ∀ c2 ∈ cs, ∀ z ∈ c1.tri.toGeom.set, z ∈ c2.tri.toGeom.set →
      c1.vel.evalR z = c2.vel.evalR z)
    (homMode : Bool) (sub : KinBdrySubSeg) (c : KinTriVel)
    (hcArr : cs.toArray[sub.cellIdx]? = some c)
    (hlt : sub.t0 < sub.t1)
    (hpIn : Tri2DRat.ptInTriQ c.tri (segParamQ S.p S.q sub.t0) = true)
    (hqIn : Tri2DRat.ptInTriQ c.tri (segParamQ S.p S.q sub.t1) = true)
    (hokX : (match S.bcX with
        | .neumann _ _ => true
        | .dirichlet gx =>
            if homMode then
              decide (c.vel.vx.evalQ (segParamQ S.p S.q sub.t0) = 0) &&
              decide (c.vel.vx.evalQ (segParamQ S.p S.q sub.t1) = 0)
            else
              decide (c.vel.vx.evalQ (segParamQ S.p S.q sub.t0) = gx.evalQ (segParamQ S.p S.q sub.t0)) &&
              decide (c.vel.vx.evalQ (segParamQ S.p S.q sub.t1) = gx.evalQ (segParamQ S.p S.q sub.t1))) = true)
    (hokY : (match S.bcY with
        | .neumann _ _ => true
        | .dirichlet gy =>
            if homMode then
              decide (c.vel.vy.evalQ (segParamQ S.p S.q sub.t0) = 0) &&
              decide (c.vel.vy.evalQ (segParamQ S.p S.q sub.t1) = 0)
            else
              decide (c.vel.vy.evalQ (segParamQ S.p S.q sub.t0) = gy.evalQ (segParamQ S.p S.q sub.t0)) &&
              decide (c.vel.vy.evalQ (segParamQ S.p S.q sub.t1) = gy.evalQ (segParamQ S.p S.q sub.t1))) = true) :
    let γ := segParamR ((S.p.1 : ℝ), (S.p.2 : ℝ)) ((S.q.1 : ℝ), (S.q.2 : ℝ))
    let v := evalMeshVel cs
    let p := segParamQ S.p S.q sub.t0
    let q := segParamQ S.p S.q sub.t1
    (∀ t ∈ Icc (sub.t0 : ℝ) sub.t1, γ t ∈ c.tri.toGeom.set ∧ v (γ t) = c.vel.evalR (γ t)) ∧
    (homMode = true → ∀ t ∈ Icc (sub.t0 : ℝ) sub.t1,
      (match S.bcX with | .dirichlet _ => (v (γ t)).1 = 0 | .neumann _ _ => True) ∧
      (match S.bcY with | .dirichlet _ => (v (γ t)).2 = 0 | .neumann _ _ => True)) ∧
    (homMode = false → ∀ t ∈ Icc (sub.t0 : ℝ) sub.t1,
      (match S.bcX with | .dirichlet gx => (v (γ t)).1 = gx.evalR (γ t) | .neumann _ _ => True) ∧
      (match S.bcY with | .dirichlet gy => (v (γ t)).2 = gy.evalR (γ t) | .neumann _ _ => True)) ∧
    ((match S.bcX with | .neumann τ0 _ => ∫ t in (sub.t0 : ℝ)..(sub.t1 : ℝ), τ0.evalR (γ t) * (v (γ t)).1 | .dirichlet _ => 0) +
     (match S.bcY with | .neumann τ0 _ => ∫ t in (sub.t0 : ℝ)..(sub.t1 : ℝ), τ0.evalR (γ t) * (v (γ t)).2 | .dirichlet _ => 0) =
      (((sub.t1 - sub.t0) *
        ((match S.bcX with | .neumann τ0 _ => segAffMulScalarQ p q τ0 c.vel.vx | .dirichlet _ => 0) +
         (match S.bcY with | .neumann τ0 _ => segAffMulScalarQ p q τ0 c.vel.vy | .dirichlet _ => 0)) : ℚ) : ℝ)) ∧
    ((match S.bcX with | .neumann _ τ1 => ∫ t in (sub.t0 : ℝ)..(sub.t1 : ℝ), τ1.evalR (γ t) * (v (γ t)).1 | .dirichlet _ => 0) +
     (match S.bcY with | .neumann _ τ1 => ∫ t in (sub.t0 : ℝ)..(sub.t1 : ℝ), τ1.evalR (γ t) * (v (γ t)).2 | .dirichlet _ => 0) =
      (((sub.t1 - sub.t0) *
        ((match S.bcX with | .neumann _ τ1 => segAffMulScalarQ p q τ1 c.vel.vx | .dirichlet _ => 0) +
         (match S.bcY with | .neumann _ τ1 => segAffMulScalarQ p q τ1 c.vel.vy | .dirichlet _ => 0)) : ℚ) : ℝ)) := by
  intro γ v p q
  have hcMem : c ∈ cs := mem_of_toArray_getElem? hcArr
  have hcPos : 0 < c.tri.det2Q := hpos c hcMem
  have hdt : (0 : ℝ) < (sub.t1 : ℝ) - sub.t0 := by exact_mod_cast sub_pos.mpr hlt
  have hpt_on : ∀ t ∈ Icc (sub.t0 : ℝ) sub.t1,
      let s : ℝ := (t - sub.t0) / ((sub.t1 : ℝ) - sub.t0)
      0 ≤ s ∧ s ≤ 1 ∧ γ t = segParamR ((p.1 : ℝ), (p.2 : ℝ)) ((q.1 : ℝ), (q.2 : ℝ)) s := by
    intro t ⟨htL, htR⟩
    let s : ℝ := (t - sub.t0) / ((sub.t1 : ℝ) - sub.t0)
    have hs0 : 0 ≤ s := div_nonneg (by linarith) hdt.le
    have hs1 : s ≤ 1 := (div_le_one hdt).2 (by linarith)
    refine ⟨hs0, hs1, ?_⟩
    rw [segParamR_sub]
    have heq : (sub.t0 : ℝ) + ((sub.t1 : ℝ) - sub.t0) * s = t := by
      dsimp only [s]; field_simp [hdt.ne']; ring
    rw [heq]
  have hmem_eq : ∀ t ∈ Icc (sub.t0 : ℝ) sub.t1, γ t ∈ c.tri.toGeom.set ∧ v (γ t) = c.vel.evalR (γ t) := by
    intro t ht
    rcases hpt_on t ht with ⟨hs0, hs1, hγ⟩
    have hin : γ t ∈ c.tri.toGeom.set := by
      rw [hγ]; exact segParamR_in_tri_of_ptInTriQ hcPos hpIn hqIn hs0 hs1
    exact ⟨hin, evalMeshVel_eq_on_cell hcompat hcMem hin⟩
  -- Helper for affine scalar integral over `[sub.t0, sub.t1]`
  have hint_comp : ∀ (τ : AffScalarRat) (isX : Bool),
      (∫ t in (sub.t0 : ℝ)..(sub.t1 : ℝ), τ.evalR (γ t) *
        (if isX then (v (γ t)).1 else (v (γ t)).2)) =
      (((sub.t1 - sub.t0) * segAffMulScalarQ p q τ (if isX then c.vel.vx else c.vel.vy) : ℚ) : ℝ) := by
    intro τ isX
    have hcongr : ∀ t ∈ uIcc (sub.t0 : ℝ) sub.t1,
        τ.evalR (γ t) * (if isX then (v (γ t)).1 else (v (γ t)).2) =
        τ.evalR (γ t) * (if isX then c.vel.vx.evalR (γ t) else c.vel.vy.evalR (γ t)) := by
      intro t ht
      rw [uIcc_of_le (by exact_mod_cast hlt.le)] at ht
      have hveq := (hmem_eq t ht).2
      cases isX <;> simp [hveq, AffVecRat.evalR]
    rw [intervalIntegral.integral_congr hcongr,
        ← interval_subseg_rescale S.p S.q hlt (fun z => τ.evalR z * (if isX then c.vel.vx.evalR z else c.vel.vy.evalR z))]
    cases isX <;> (simp only [↓reduceIte, Bool.false_eq_true, ← segAffMulScalarQ_eq_interval]; push_cast; ring)
  refine ⟨hmem_eq, ?_, ?_, ?_, ?_⟩
  · intro hhm t ht
    rcases hpt_on t ht with ⟨hs0, hs1, hγ⟩
    have hv := (hmem_eq t ht).2
    constructor
    · cases hbc : S.bcX with
      | neumann _ _ => trivial
      | dirichlet gx =>
        rw [hbc, hhm] at hokX; simp only [↓reduceIte, Bool.and_eq_true, decide_eq_true_eq] at hokX
        rw [hv, hγ]; unfold AffVecRat.evalR; dsimp only
        rw [c.vel.vx.evalR_segParam p q, hokX.1, hokX.2]; simp
    · cases hbc : S.bcY with
      | neumann _ _ => trivial
      | dirichlet gy =>
        rw [hbc, hhm] at hokY; simp only [↓reduceIte, Bool.and_eq_true, decide_eq_true_eq] at hokY
        rw [hv, hγ]; unfold AffVecRat.evalR; dsimp only
        rw [c.vel.vy.evalR_segParam p q, hokY.1, hokY.2]; simp
  · intro hhm t ht
    rcases hpt_on t ht with ⟨hs0, hs1, hγ⟩
    have hv := (hmem_eq t ht).2
    constructor
    · cases hbc : S.bcX with
      | neumann _ _ => trivial
      | dirichlet gx =>
        rw [hbc, hhm] at hokX; simp only [Bool.false_eq_true, ↓reduceIte, Bool.and_eq_true, decide_eq_true_eq] at hokX
        rw [hv, hγ]; unfold AffVecRat.evalR; dsimp only
        rw [c.vel.vx.evalR_segParam p q, gx.evalR_segParam p q, hokX.1, hokX.2]
    · cases hbc : S.bcY with
      | neumann _ _ => trivial
      | dirichlet gy =>
        rw [hbc, hhm] at hokY; simp only [Bool.false_eq_true, ↓reduceIte, Bool.and_eq_true, decide_eq_true_eq] at hokY
        rw [hv, hγ]; unfold AffVecRat.evalR; dsimp only
        rw [c.vel.vy.evalR_segParam p q, gy.evalR_segParam p q, hokY.1, hokY.2]
  · have hX : (match S.bcX with | .neumann τ0 _ => ∫ t in (sub.t0 : ℝ)..(sub.t1 : ℝ), τ0.evalR (γ t) * (v (γ t)).1 | .dirichlet _ => 0) =
        (((sub.t1 - sub.t0) * (match S.bcX with | .neumann τ0 _ => segAffMulScalarQ p q τ0 c.vel.vx | .dirichlet _ => 0) : ℚ) : ℝ) := by
      cases S.bcX with
      | dirichlet _ => simp
      | neumann τ0 _ => simpa using hint_comp τ0 true
    have hY : (match S.bcY with | .neumann τ0 _ => ∫ t in (sub.t0 : ℝ)..(sub.t1 : ℝ), τ0.evalR (γ t) * (v (γ t)).2 | .dirichlet _ => 0) =
        (((sub.t1 - sub.t0) * (match S.bcY with | .neumann τ0 _ => segAffMulScalarQ p q τ0 c.vel.vy | .dirichlet _ => 0) : ℚ) : ℝ) := by
      cases S.bcY with
      | dirichlet _ => simp
      | neumann τ0 _ => simpa using hint_comp τ0 false
    rw [hX, hY]; push_cast; ring
  · have hX : (match S.bcX with | .neumann _ τ1 => ∫ t in (sub.t0 : ℝ)..(sub.t1 : ℝ), τ1.evalR (γ t) * (v (γ t)).1 | .dirichlet _ => 0) =
        (((sub.t1 - sub.t0) * (match S.bcX with | .neumann _ τ1 => segAffMulScalarQ p q τ1 c.vel.vx | .dirichlet _ => 0) : ℚ) : ℝ) := by
      cases S.bcX with
      | dirichlet _ => simp
      | neumann _ τ1 => simpa using hint_comp τ1 true
    have hY : (match S.bcY with | .neumann _ τ1 => ∫ t in (sub.t0 : ℝ)..(sub.t1 : ℝ), τ1.evalR (γ t) * (v (γ t)).2 | .dirichlet _ => 0) =
        (((sub.t1 - sub.t0) * (match S.bcY with | .neumann _ τ1 => segAffMulScalarQ p q τ1 c.vel.vy | .dirichlet _ => 0) : ℚ) : ℝ) := by
      cases S.bcY with
      | dirichlet _ => simp
      | neumann _ τ1 => simpa using hint_comp τ1 false
    rw [hX, hY]; push_cast; ring

/-- Soundness of `checkKinSubSegsAux`: proves exact Dirichlet BCs on `[curT, 1]` and exact
rational boundary dead & live work integrals over `[curT, 1]`. -/
private theorem checkKinSubSegsAux_sound (S : BdrySegSpec2D) (cs : List KinTriVel)
    (hpos : ∀ c ∈ cs, 0 < c.tri.det2Q)
    (hcompat : ∀ c1 ∈ cs, ∀ c2 ∈ cs, ∀ z ∈ c1.tri.toGeom.set, z ∈ c2.tri.toGeom.set →
      c1.vel.evalR z = c2.vel.evalR z)
    (homMode : Bool) (curT : ℚ) (h0 : (0 : ℝ) ≤ curT) (subs : List KinBdrySubSeg)
    (hchk : checkKinSubSegsAux S cs.toArray homMode curT subs = true)
    (hcont : ContinuousOn (fun t => evalMeshVel cs (segParamR ((S.p.1 : ℝ), (S.p.2 : ℝ)) ((S.q.1 : ℝ), (S.q.2 : ℝ)) t)) (Icc (curT : ℝ) 1)) :
    let γ := segParamR ((S.p.1 : ℝ), (S.p.2 : ℝ)) ((S.q.1 : ℝ), (S.q.2 : ℝ))
    let v := evalMeshVel cs
    (homMode = true → ∀ t ∈ Icc (curT : ℝ) 1,
      (match S.bcX with | .dirichlet _ => (v (γ t)).1 = 0 | .neumann _ _ => True) ∧
      (match S.bcY with | .dirichlet _ => (v (γ t)).2 = 0 | .neumann _ _ => True)) ∧
    (homMode = false → ∀ t ∈ Icc (curT : ℝ) 1,
      (match S.bcX with | .dirichlet gx => (v (γ t)).1 = gx.evalR (γ t) | .neumann _ _ => True) ∧
      (match S.bcY with | .dirichlet gy => (v (γ t)).2 = gy.evalR (γ t) | .neumann _ _ => True)) ∧
    ((match S.bcX with | .neumann τ0 _ => ∫ t in (curT : ℝ)..1, τ0.evalR (γ t) * (v (γ t)).1 | .dirichlet _ => 0) +
     (match S.bcY with | .neumann τ0 _ => ∫ t in (curT : ℝ)..1, τ0.evalR (γ t) * (v (γ t)).2 | .dirichlet _ => 0) =
      (kinSubSegsDeadWorkQ S cs.toArray subs : ℝ)) ∧
    ((match S.bcX with | .neumann _ τ1 => ∫ t in (curT : ℝ)..1, τ1.evalR (γ t) * (v (γ t)).1 | .dirichlet _ => 0) +
     (match S.bcY with | .neumann _ τ1 => ∫ t in (curT : ℝ)..1, τ1.evalR (γ t) * (v (γ t)).2 | .dirichlet _ => 0) =
      (kinSubSegsLiveWorkQ S cs.toArray subs : ℝ)) := by
  intro γ v
  induction subs generalizing curT with
  | nil => simp [checkKinSubSegsAux] at hchk
  | cons sub rest ih =>
    cases rest with
    | nil =>
      unfold checkKinSubSegsAux at hchk
      cases hc : cs.toArray[sub.cellIdx]? with
      | none => rw [hc] at hchk; simp at hchk
      | some c =>
        rw [hc] at hchk; simp only [Bool.and_eq_true, decide_eq_true_eq] at hchk
        rcases hchk with ⟨⟨⟨⟨⟨⟨ht0, hlt⟩, ht1⟩, hpIn⟩, hqIn⟩, hokX⟩, hokY⟩
        have h1 := oneKinSubSeg_sound S cs hpos hcompat homMode sub c hc hlt hpIn hqIn hokX hokY
        simp only [kinSubSegsDeadWorkQ, kinSubSegsLiveWorkQ, List.map_cons, List.map_nil,
          List.sum_cons, List.sum_nil, add_zero, hc]
        refine ⟨?_, ?_, ?_, ?_⟩
        · intro hhm t ht; exact h1.2.1 hhm t (by rw [ht0, ht1]; simpa using ht)
        · intro hhm t ht; exact h1.2.2.1 hhm t (by rw [ht0, ht1]; simpa using ht)
        · rw [← ht0]; have h := h1.2.2.2.1; rw [ht1] at h ⊢; simpa using h
        · rw [← ht0]; have h := h1.2.2.2.2; rw [ht1] at h ⊢; simpa using h
    | cons next tl =>
      unfold checkKinSubSegsAux at hchk
      cases hc : cs.toArray[sub.cellIdx]? with
      | none => rw [hc] at hchk; simp at hchk
      | some c =>
        rw [hc] at hchk; simp only [Bool.and_eq_true, decide_eq_true_eq] at hchk
        rcases hchk with ⟨⟨⟨⟨⟨⟨ht0, hlt⟩, hpIn⟩, hqIn⟩, hokX⟩, hokY⟩, hrest⟩
        have ht1_lt1 : sub.t1 < 1 := checkKinSubSegsAux_bounds hrest
        have ht0_ge0 : (0 : ℝ) ≤ sub.t0 := by rw [ht0]; exact h0
        have ht1_ge0 : (0 : ℝ) ≤ sub.t1 := le_trans ht0_ge0 (by exact_mod_cast hlt.le)
        have ht1_le1 : (sub.t1 : ℝ) ≤ 1 := by exact_mod_cast ht1_lt1.le
        have hltR : (sub.t0 : ℝ) ≤ sub.t1 := by exact_mod_cast hlt.le
        have hcont_rest : ContinuousOn (fun t => v (γ t)) (Icc (sub.t1 : ℝ) 1) :=
          hcont.mono fun t ⟨h1, h2⟩ => ⟨by rw [← ht0]; linarith, h2⟩
        have h1 := oneKinSubSeg_sound S cs hpos hcompat homMode sub c hc hlt hpIn hqIn hokX hokY
        rcases ih sub.t1 ht1_ge0 hrest hcont_rest with ⟨ihHom, ihSat, ihDead, ihLive⟩
        -- Integrability helper on `[sub.t0, sub.t1]` and `[sub.t1, 1]`
        have hi_on : ∀ (τ : AffScalarRat) (a b : ℝ), (curT : ℝ) ≤ a → b ≤ 1 → a ≤ b →
            IntervalIntegrable (fun t => τ.evalR (γ t) * (v (γ t)).1) volume a b ∧
            IntervalIntegrable (fun t => τ.evalR (γ t) * (v (γ t)).2) volume a b := by
          intro τ a b ha hb hab
          have hsub : Icc a b ⊆ Icc (curT : ℝ) 1 := fun t ⟨hL, hR⟩ => ⟨ha.trans hL, hR.trans hb⟩
          have hγc : Continuous γ := by unfold γ segParamR; fun_prop
          have hτc : ContinuousOn (fun t => τ.evalR (γ t)) (Icc a b) := (τ.contDiff.continuous.comp hγc).continuousOn
          exact ⟨((hτc.mul ((continuous_fst.comp_continuousOn hcont).mono hsub)).mono (by rw [uIcc_of_le hab])).intervalIntegrable,
                 ((hτc.mul ((continuous_snd.comp_continuousOn hcont).mono hsub)).mono (by rw [uIcc_of_le hab])).intervalIntegrable⟩
        refine ⟨?_, ?_, ?_, ?_⟩
        · intro hhm t ⟨htL, htR⟩
          by_cases hmid : t ≤ (sub.t1 : ℝ)
          · exact h1.2.1 hhm t ⟨by rw [ht0]; exact htL, hmid⟩
          · exact ihHom hhm t ⟨le_of_not_ge hmid, htR⟩
        · intro hhm t ⟨htL, htR⟩
          by_cases hmid : t ≤ (sub.t1 : ℝ)
          · exact h1.2.2.1 hhm t ⟨by rw [ht0]; exact htL, hmid⟩
          · exact ihSat hhm t ⟨le_of_not_ge hmid, htR⟩
        · have hX : (match S.bcX with | .neumann τ0 _ => ∫ t in (curT : ℝ)..1, τ0.evalR (γ t) * (v (γ t)).1 | .dirichlet _ => 0) =
              (match S.bcX with | .neumann τ0 _ => ∫ t in (sub.t0 : ℝ)..(sub.t1 : ℝ), τ0.evalR (γ t) * (v (γ t)).1 | .dirichlet _ => 0) +
              (match S.bcX with | .neumann τ0 _ => ∫ t in (sub.t1 : ℝ)..1, τ0.evalR (γ t) * (v (γ t)).1 | .dirichlet _ => 0) := by
            rw [← ht0]; cases S.bcX with
            | dirichlet _ => simp
            | neumann τ0 _ =>
              exact (intervalIntegral.integral_add_adjacent_intervals
                (hi_on τ0 sub.t0 sub.t1 (by rw [ht0]) ht1_le1 hltR).1
                (hi_on τ0 sub.t1 1 (by rw [← ht0]; exact hltR) le_rfl ht1_le1).1).symm
          have hY : (match S.bcY with | .neumann τ0 _ => ∫ t in (curT : ℝ)..1, τ0.evalR (γ t) * (v (γ t)).2 | .dirichlet _ => 0) =
              (match S.bcY with | .neumann τ0 _ => ∫ t in (sub.t0 : ℝ)..(sub.t1 : ℝ), τ0.evalR (γ t) * (v (γ t)).2 | .dirichlet _ => 0) +
              (match S.bcY with | .neumann τ0 _ => ∫ t in (sub.t1 : ℝ)..1, τ0.evalR (γ t) * (v (γ t)).2 | .dirichlet _ => 0) := by
            rw [← ht0]; cases S.bcY with
            | dirichlet _ => simp
            | neumann τ0 _ =>
              exact (intervalIntegral.integral_add_adjacent_intervals
                (hi_on τ0 sub.t0 sub.t1 (by rw [ht0]) ht1_le1 hltR).2
                (hi_on τ0 sub.t1 1 (by rw [← ht0]; exact hltR) le_rfl ht1_le1).2).symm
          have hQ : (kinSubSegsDeadWorkQ S cs.toArray (sub :: next :: tl) : ℝ) =
              (((sub.t1 - sub.t0) *
                ((match S.bcX with | .neumann τ0 _ => segAffMulScalarQ (segParamQ S.p S.q sub.t0) (segParamQ S.p S.q sub.t1) τ0 c.vel.vx | .dirichlet _ => 0) +
                 (match S.bcY with | .neumann τ0 _ => segAffMulScalarQ (segParamQ S.p S.q sub.t0) (segParamQ S.p S.q sub.t1) τ0 c.vel.vy | .dirichlet _ => 0)) : ℚ) : ℝ) +
              (kinSubSegsDeadWorkQ S cs.toArray (next :: tl) : ℝ) := by
            unfold kinSubSegsDeadWorkQ; simp only [List.map_cons, List.sum_cons, hc, Rat.cast_add]
          linarith [hX, hY, h1.2.2.2.1, ihDead, hQ]
        · have hX : (match S.bcX with | .neumann _ τ1 => ∫ t in (curT : ℝ)..1, τ1.evalR (γ t) * (v (γ t)).1 | .dirichlet _ => 0) =
              (match S.bcX with | .neumann _ τ1 => ∫ t in (sub.t0 : ℝ)..(sub.t1 : ℝ), τ1.evalR (γ t) * (v (γ t)).1 | .dirichlet _ => 0) +
              (match S.bcX with | .neumann _ τ1 => ∫ t in (sub.t1 : ℝ)..1, τ1.evalR (γ t) * (v (γ t)).1 | .dirichlet _ => 0) := by
            rw [← ht0]; cases S.bcX with
            | dirichlet _ => simp
            | neumann _ τ1 =>
              exact (intervalIntegral.integral_add_adjacent_intervals
                (hi_on τ1 sub.t0 sub.t1 (by rw [ht0]) ht1_le1 hltR).1
                (hi_on τ1 sub.t1 1 (by rw [← ht0]; exact hltR) le_rfl ht1_le1).1).symm
          have hY : (match S.bcY with | .neumann _ τ1 => ∫ t in (curT : ℝ)..1, τ1.evalR (γ t) * (v (γ t)).2 | .dirichlet _ => 0) =
              (match S.bcY with | .neumann _ τ1 => ∫ t in (sub.t0 : ℝ)..(sub.t1 : ℝ), τ1.evalR (γ t) * (v (γ t)).2 | .dirichlet _ => 0) +
              (match S.bcY with | .neumann _ τ1 => ∫ t in (sub.t1 : ℝ)..1, τ1.evalR (γ t) * (v (γ t)).2 | .dirichlet _ => 0) := by
            rw [← ht0]; cases S.bcY with
            | dirichlet _ => simp
            | neumann _ τ1 =>
              exact (intervalIntegral.integral_add_adjacent_intervals
                (hi_on τ1 sub.t0 sub.t1 (by rw [ht0]) ht1_le1 hltR).2
                (hi_on τ1 sub.t1 1 (by rw [← ht0]; exact hltR) le_rfl ht1_le1).2).symm
          have hQ : (kinSubSegsLiveWorkQ S cs.toArray (sub :: next :: tl) : ℝ) =
              (((sub.t1 - sub.t0) *
                ((match S.bcX with | .neumann _ τ1 => segAffMulScalarQ (segParamQ S.p S.q sub.t0) (segParamQ S.p S.q sub.t1) τ1 c.vel.vx | .dirichlet _ => 0) +
                 (match S.bcY with | .neumann _ τ1 => segAffMulScalarQ (segParamQ S.p S.q sub.t0) (segParamQ S.p S.q sub.t1) τ1 c.vel.vy | .dirichlet _ => 0)) : ℚ) : ℝ) +
              (kinSubSegsLiveWorkQ S cs.toArray (next :: tl) : ℝ) := by
            unfold kinSubSegsLiveWorkQ; simp only [List.map_cons, List.sum_cons, hc, Rat.cast_add]
          linarith [hX, hY, h1.2.2.2.2, ihLive, hQ]

/-! ## 3. Complete Unstructured Mesh Certificates & Exact-`ℚ` Checkers -/

/-- One kinematic triangle cell with primal constitutive witness `(r, q, h)`. -/
structure KinCell2D where
  tri : Tri2DRat
  vel : AffVecRat
  r : Sym2Rat
  q : Sym2Rat
  h : ℚ
  deriving DecidableEq, Repr

def KinCell2D.toTriVel (c : KinCell2D) : KinTriVel := ⟨c.tri, c.vel⟩

/-- Total lexicographic key on `KinTriVel` for `O(N log N)` permutation verification against `sortedCells`. -/
def KinTriVel.key (c : KinTriVel) : List ℚ :=
  [c.tri.v0.1, c.tri.v0.2, c.tri.v1.1, c.tri.v1.2, c.tri.v2.1, c.tri.v2.2,
   c.vel.vx.c0, c.vel.vx.cx, c.vel.vx.cy,
   c.vel.vy.c0, c.vel.vy.cx, c.vel.vy.cy]

def KinTriVel.le (a b : KinTriVel) : Bool := lexListQ a.key b.key

/-- Complete unstructured static stress certificate (100% independent of any kinematic mesh). -/
structure MeshStressCert2D where
  /-- One `xminQ`-sorted list of fine stress cells per coarse region in `p.regions`. -/
  fineGroups : List (List StressCell2D)
  /-- All interior mated opposite half-edge pairs. -/
  interiorPairs : List (HalfEdgeFlux × HalfEdgeFlux)
  /-- One consecutive boundary sub-segment list per coarse boundary segment in `p.bdrySegs`. -/
  bdrySubGroups : List (List StressBdrySubSeg)
  deriving Repr

/-- Complete unstructured kinematic certificate (100% independent of any static mesh). -/
structure MeshKinCert2D where
  /-- One `xminQ`-sorted list of fine kinematic cells per coarse region in `p.regions`. -/
  fineGroups : List (List KinCell2D)
  /-- Globally `xminQ`-sorted list of `KinTriVel` (permutation of `fineGroups.flatten`). -/
  sortedCells : List KinTriVel
  /-- One consecutive boundary sub-segment list per coarse boundary segment in `p.bdrySegs`. -/
  bdrySubGroups : List (List KinBdrySubSeg)
  deriving Repr

/-- Two-sided unstructured continuum limit-analysis certificate. -/
structure MeshLimitCert2D where
  lamL : ℚ
  stress : MeshStressCert2D
  kin : MeshKinCert2D
  deriving Repr

/-- Two-sided unstructured continuum energy certificate (at dead load `λ = 0`). -/
structure MeshEnergyCert2D where
  stress : MeshStressCert2D
  kin : MeshKinCert2D
  deriving Repr

/-! ### Static Certificate Checks & Exact Dual Energy -/

def checkStressGroupsAux (lam : ℚ) : List CoarseRegion2D → List (List StressCell2D) → Bool
  | [], [] => true
  | r :: rs, cs :: css =>
      let bExp : ℚ × ℚ := (r.bodyDead.1 + lam * r.bodyLive.1, r.bodyDead.2 + lam * r.bodyLive.2)
      Tri2DRat.checkRefinesTri r.tri (cs.map StressCell2D.tri) &&
      cs.all (fun c =>
        c.checkEquil &&
        decide (c.body = bExp) &&
        r.mat.checkStressPt (c.σ.evalQ c.tri.v0) &&
        r.mat.checkStressPt (c.σ.evalQ c.tri.v1) &&
        r.mat.checkStressPt (c.σ.evalQ c.tri.v2)) &&
      checkStressGroupsAux lam rs css
  | _, _ => false

def checkStressBdryGroupsAux (lam : ℚ) : List BdrySegSpec2D → List (List StressBdrySubSeg) → Bool
  | [], [] => true
  | S :: ss, gs :: gss => checkStressSubSegs S lam gs && checkStressBdryGroupsAux lam ss gss
  | _, _ => false

def checkMeshStress (p : MeshProblem2D) (st : MeshStressCert2D) (lam : ℚ) : Bool :=
  let allCells := st.fineGroups.flatten
  let bdryEdges := (st.bdrySubGroups.flatten).map StressBdrySubSeg.edge
  checkStressGroupsAux lam p.regions st.fineGroups &&
  st.interiorPairs.all (fun pr => HalfEdgeFlux.checkMatedPair pr.1 pr.2) &&
  checkPerm HalfEdgeFlux.le (allStressHalfEdges allCells)
    ((st.interiorPairs.flatMap fun pr => [pr.1, pr.2]) ++ bdryEdges) &&
  checkStressBdryGroupsAux lam p.bdrySegs st.bdrySubGroups

def meshStressDualEnergyQ : List CoarseRegion2D → List (List StressCell2D) → ℚ
  | r :: rs, cs :: css =>
      (cs.map fun c => r.mat.triDualEnergyQ c.tri.v0 c.tri.v1 c.tri.v2 c.σ).sum +
      meshStressDualEnergyQ rs css
  | _, _ => 0

def meshStressDirWorkQ : List BdrySegSpec2D → List (List StressBdrySubSeg) → ℚ
  | S :: ss, gs :: gss => stressSubSegsDirWorkQ S gs + meshStressDirWorkQ ss gss
  | _, _ => 0

/-! ### Kinematic Certificate Checks & Exact Energies / Works -/

def checkKinGroupsAux : List CoarseRegion2D → List (List KinCell2D) → Bool
  | [], [] => true
  | r :: rs, cs :: css =>
      Tri2DRat.checkRefinesTri r.tri (cs.map KinCell2D.tri) &&
      cs.all (fun c => r.mat.checkWitness c.vel.strainQ c.r c.q c.h) &&
      checkKinGroupsAux rs css
  | _, _ => false

def checkKinBdryGroupsAux (arr : Array KinTriVel) (homMode : Bool) :
    List BdrySegSpec2D → List (List KinBdrySubSeg) → Bool
  | [], [] => true
  | S :: ss, gs :: gss => checkKinSubSegs S arr homMode gs && checkKinBdryGroupsAux arr homMode ss gss
  | _, _ => false

def checkMeshKin (p : MeshProblem2D) (kt : MeshKinCert2D) (homMode : Bool) : Bool :=
  let flatTV := (kt.fineGroups.flatten).map KinCell2D.toTriVel
  checkKinGroupsAux p.regions kt.fineGroups &&
  checkPerm KinTriVel.le flatTV kt.sortedCells &&
  checkCompatSorted kt.sortedCells &&
  checkKinBdryGroupsAux kt.sortedCells.toArray homMode p.bdrySegs kt.bdrySubGroups

def meshKinUpperEnergyQ : List CoarseRegion2D → List (List KinCell2D) → ℚ
  | r :: rs, cs :: css =>
      (cs.map fun c => r.mat.upperDensityQ c.r c.h * (c.tri.det2Q / 2)).sum +
      meshKinUpperEnergyQ rs css
  | _, _ => 0

def triBodyWorkQ (T : Tri2DRat) (f : ℚ × ℚ) (v : AffVecRat) : ℚ :=
  triAffMulIntegralQ T.v0 T.v1 T.v2 (AffScalarRat.const f.1) v.vx +
  triAffMulIntegralQ T.v0 T.v1 T.v2 (AffScalarRat.const f.2) v.vy

def meshKinBodyDeadWorkQ : List CoarseRegion2D → List (List KinCell2D) → ℚ
  | r :: rs, cs :: css =>
      (cs.map fun c => triBodyWorkQ c.tri r.bodyDead c.vel).sum +
      meshKinBodyDeadWorkQ rs css
  | _, _ => 0

def meshKinBodyLiveWorkQ : List CoarseRegion2D → List (List KinCell2D) → ℚ
  | r :: rs, cs :: css =>
      (cs.map fun c => triBodyWorkQ c.tri r.bodyLive c.vel).sum +
      meshKinBodyLiveWorkQ rs css
  | _, _ => 0

def meshKinBdryDeadWorkQ (arr : Array KinTriVel) : List BdrySegSpec2D → List (List KinBdrySubSeg) → ℚ
  | S :: ss, gs :: gss => kinSubSegsDeadWorkQ S arr gs + meshKinBdryDeadWorkQ arr ss gss
  | _, _ => 0

def meshKinBdryLiveWorkQ (arr : Array KinTriVel) : List BdrySegSpec2D → List (List KinBdrySubSeg) → ℚ
  | S :: ss, gs :: gss => kinSubSegsLiveWorkQ S arr gs + meshKinBdryLiveWorkQ arr ss gss
  | _, _ => 0

def meshKinTotalDeadWorkQ (p : MeshProblem2D) (kt : MeshKinCert2D) : ℚ :=
  meshKinBodyDeadWorkQ p.regions kt.fineGroups +
  meshKinBdryDeadWorkQ kt.sortedCells.toArray p.bdrySegs kt.bdrySubGroups

def meshKinTotalLiveWorkQ (p : MeshProblem2D) (kt : MeshKinCert2D) : ℚ :=
  meshKinBodyLiveWorkQ p.regions kt.fineGroups +
  meshKinBdryLiveWorkQ kt.sortedCells.toArray p.bdrySegs kt.bdrySubGroups

/-! ### Top-Level Executable Exact-`ℚ` Checkers (`checkMeshLimit` & `checkMeshEnergy`) -/

/-- **Executable Exact-`ℚ` Unstructured Two-Sided Limit Analysis Checker (`checkMeshLimit`):**
Works on ANY 2D polygonal domain with per-component BCs (rollers!) and ALL zero-compliance laws
(`plasticBox`, `noTensionRigid` Heyman masonry, `vonMisesPlaneStress`, `vonMisesPlaneStrain`,
`mohrCoulomb`, including heterogeneous mixes!).
Note: `.dirichlet _` components act as homogeneous zero-velocity supports (`v_c = 0`). -/
def checkMeshLimit (p : MeshProblem2D) (c : MeshLimitCert2D) : Option (ℚ × ℚ) :=
  if p.valid && p.allLimitLaws && p.hasZeroDirichlet &&
     checkMeshStress p c.stress c.lamL &&
     checkMeshKin p c.kin true then
    let L0 := meshKinTotalDeadWorkQ p c.kin
    let L1 := meshKinTotalLiveWorkQ p c.kin
    if 0 < L1 then
      let U := meshKinUpperEnergyQ p.regions c.kin.fineGroups
      some (c.lamL, (U - L0) / L1)
    else none
  else none

/-- **Executable Exact-`ℚ` Unstructured Unified Continuum Energy Checker (`checkMeshEnergy`):**
Evaluates the static dead-load (`λ = 0`) variational energy functional across ALL 7 laws
(pure elasticity, pure no-tension masonry, and heterogeneous multi-material composites!) over
ANY 2D polygonal domain with per-component Dirichlet/Neumann BCs! Returns `some (D(s), P_U(v))`. -/
def checkMeshEnergy (p : MeshProblem2D) (c : MeshEnergyCert2D) : Option (ℚ × ℚ) :=
  if p.valid && p.hasZeroLiveLoads &&
     checkMeshStress p c.stress 0 &&
     checkMeshKin p c.kin false then
    let D := meshStressDirWorkQ p.bdrySegs c.stress.bdrySubGroups -
             meshStressDualEnergyQ p.regions c.stress.fineGroups
    let P := meshKinUpperEnergyQ p.regions c.kin.fineGroups -
             meshKinTotalDeadWorkQ p c.kin
    some (D, P)
  else none

/-! ## 4. Bridge Soundness Lemmas & Crown-Jewel Assumption-Free Continuum Theorems -/

private lemma checkStressGroupsAux_refines {lam : ℚ} {rs : List CoarseRegion2D}
    {gs : List (List StressCell2D)} (h : checkStressGroupsAux lam rs gs = true) :
    Tri2DRat.checkRefinesDomainAux (rs.map CoarseRegion2D.tri) (gs.map (List.map StressCell2D.tri)) = true := by
  induction rs generalizing gs with
  | nil =>
    cases gs with
    | nil => rfl
    | cons _ _ => simp [checkStressGroupsAux] at h
  | cons r rest ih =>
    cases gs with
    | nil => simp [checkStressGroupsAux] at h
    | cons cs css =>
      simp only [checkStressGroupsAux, Bool.and_eq_true] at h
      simp only [List.map_cons, Tri2DRat.checkRefinesDomainAux, Bool.and_eq_true]
      exact ⟨h.1.1, ih h.2⟩

private lemma checkKinGroupsAux_refines {rs : List CoarseRegion2D}
    {gs : List (List KinCell2D)} (h : checkKinGroupsAux rs gs = true) :
    Tri2DRat.checkRefinesDomainAux (rs.map CoarseRegion2D.tri) (gs.map (List.map KinCell2D.tri)) = true := by
  induction rs generalizing gs with
  | nil =>
    cases gs with
    | nil => rfl
    | cons _ _ => simp [checkKinGroupsAux] at h
  | cons r rest ih =>
    cases gs with
    | nil => simp [checkKinGroupsAux] at h
    | cons cs css =>
      simp only [checkKinGroupsAux, Bool.and_eq_true] at h
      simp only [List.map_cons, Tri2DRat.checkRefinesDomainAux, Bool.and_eq_true]
      exact ⟨h.1.1, ih h.2⟩

private lemma list_map_rat_cast_sum {α : Type*} (l : List α) (f : α → ℚ) :
    ((l.map f).sum : ℝ) = (l.map fun x => (f x : ℝ)).sum := by
  induction l with
  | nil => simp
  | cons _ _ ih => simp [List.map_cons, List.sum_cons, Rat.cast_add, ih]

private def castPiecewiseC1 {Ω1 Ω2 : Set (ℝ × ℝ)} (h : Ω1 = Ω2)
    (w : PiecewiseC1Field Ω1) : PiecewiseC1Field Ω2 where
  val := w.val
  strain := w.strain
  cont := h ▸ w.cont
  lines := w.lines
  piecewise_c1 := fun S hp hs hl => w.piecewise_c1 S hp (h ▸ hs) hl

private lemma map_flatten_eq {α β : Type*} (f : α → β) (gss : List (List α)) :
    (gss.map (List.map f)).flatten = gss.flatten.map f := by
  induction gss with
  | nil => rfl
  | cons g rest ih => rw [List.map_cons, List.flatten_cons, List.flatten_cons, List.map_append, ih]

private lemma halfEdge_in_domain {cells : List StressCell2D} {h : HalfEdgeFlux}
    (hmem : h ∈ allStressHalfEdges cells) :
    ∀ s ∈ Icc (0 : ℝ) 1,
      segParamR ((h.p.1 : ℝ), (h.p.2 : ℝ)) ((h.q.1 : ℝ), (h.q.2 : ℝ)) s ∈
        Tri2DRat.listUnionSet (cells.map StressCell2D.tri) := by
  rw [allStressHalfEdges, List.mem_flatMap] at hmem
  rcases hmem with ⟨c, hc, hh⟩
  have hsub : c.tri.toGeom.set ⊆ Tri2DRat.listUnionSet (cells.map StressCell2D.tri) :=
    Tri2DRat.subset_listUnionSet (List.mem_map.mpr ⟨c, hc, rfl⟩)
  intro s ⟨hs0, hs1⟩
  apply hsub
  simp only [HalfEdgeFlux.ofTri, List.mem_cons, List.not_mem_nil, or_false] at hh
  rcases hh with rfl | rfl | rfl
  · refine ⟨(1 - s, s), ⟨by linarith, hs0, by linarith⟩, ?_⟩
    ext <;> (simp only [Tri2DRat.toGeom, GeomTri2D.map, segParamR]; ring)
  · refine ⟨(0, 1 - s), ⟨le_rfl, by linarith, by linarith⟩, ?_⟩
    ext <;> (simp only [Tri2DRat.toGeom, GeomTri2D.map, segParamR]; ring)
  · refine ⟨(s, 0), ⟨hs0, le_rfl, by linarith⟩, ?_⟩
    ext <;> (simp only [Tri2DRat.toGeom, GeomTri2D.map, segParamR]; ring)

private lemma stress_groups_props {p : MeshProblem2D} {st : MeshStressCert2D} {lam : ℚ}
    (hpv : p.valid = true) (hgr : checkStressGroupsAux lam p.regions st.fineGroups = true) :
    let allCells := st.fineGroups.flatten
    (∀ c ∈ allCells, c.checkEquil = true) ∧
    (∀ᵐ z ∂(volume.restrict p.domain), evalMeshStress allCells z ∈ (p.lawAt z).K) ∧
    (∀ᵐ z ∂(volume.restrict p.domain),
      evalMeshBody allCells z = ((p.bodyDead z).1 + (lam : ℝ) * (p.bodyLive z).1,
        (p.bodyDead z).2 + (lam : ℝ) * (p.bodyLive z).2)) ∧
    IntegrableOn (fun z => (p.lawAt z).dualDensity (evalMeshStress allCells z)) p.domain volume ∧
    (∫ z in p.domain, (p.lawAt z).dualDensity (evalMeshStress allCells z)) =
      (meshStressDualEnergyQ p.regions st.fineGroups : ℝ) := by
  intro allCells
  have hpv' : (Tri2DRat.checkCoarseDomain p.coarseTris && p.regions.all (fun r => r.mat.valid)) = true :=
    (Bool.and_eq_true _ _ |>.mp (by simpa only [MeshProblem2D.valid] using hpv)).1
  simp only [Tri2DRat.checkCoarseDomain, Bool.and_eq_true, List.all_eq_true,
    decide_eq_true_eq] at hpv'
  have href : Tri2DRat.checkRefinesDomain p.coarseTris (st.fineGroups.map (List.map StressCell2D.tri)) = true := by
    simp only [Tri2DRat.checkRefinesDomain, Bool.and_eq_true]
    exact ⟨by simp only [Tri2DRat.checkCoarseDomain, Bool.and_eq_true, List.all_eq_true, decide_eq_true_eq]; exact hpv'.1,
           checkStressGroupsAux_refines hgr⟩
  have hdom_eq : Tri2DRat.listUnionSet (allCells.map StressCell2D.tri) = p.domain := by
    rw [← map_flatten_eq]; exact Tri2DRat.checkRefinesDomain_set_eq href
  have hsound := Tri2DRat.checkRefinesDomain_sound href
  dsimp only at hsound
  rw [map_flatten_eq] at hsound
  rcases hsound with ⟨hposF, hpwF, _, hint_dom, hae_dom⟩
  have hpwC := Tri2DRat.checkPairwiseDisjointSorted_sound hpv'.1.1 hpv'.1.2
  -- Prove per-coarse-region properties by induction on `(rs, gs)` keeping global `p.regions` fixed!
  have haux : ∀ (rs : List CoarseRegion2D) (gs : List (List StressCell2D)),
      (∀ r ∈ rs, r ∈ p.regions) →
      (∀ cs ∈ gs, ∀ c ∈ cs, c ∈ allCells) →
      checkStressGroupsAux lam rs gs = true →
      (∀ c ∈ gs.flatten, c.checkEquil = true) ∧
      (∀ r ∈ rs, ∀ᵐ z ∂(volume.restrict r.tri.toGeom.set), evalMeshStress allCells z ∈ (p.lawAt z).K) ∧
      (∀ r ∈ rs, ∀ᵐ z ∂(volume.restrict r.tri.toGeom.set),
        evalMeshBody allCells z = ((p.bodyDead z).1 + (lam : ℝ) * (p.bodyLive z).1,
          (p.bodyDead z).2 + (lam : ℝ) * (p.bodyLive z).2)) ∧
      (∀ r ∈ rs, IntegrableOn (fun z => (p.lawAt z).dualDensity (evalMeshStress allCells z)) r.tri.toGeom.set volume) ∧
      (rs.map fun r => ∫ z in r.tri.toGeom.set, (p.lawAt z).dualDensity (evalMeshStress allCells z)).sum =
        (meshStressDualEnergyQ rs gs : ℝ) := by
    intro rs
    induction rs with
    | nil =>
      intro gs _ _ hg
      cases gs with
      | nil => simp [meshStressDualEnergyQ]
      | cons _ _ => simp [checkStressGroupsAux] at hg
    | cons r rest ih =>
      intro gs hrs hgs hg
      cases gs with
      | nil => simp [checkStressGroupsAux] at hg
      | cons cs css =>
        simp only [checkStressGroupsAux, Bool.and_eq_true, List.all_eq_true, decide_eq_true_eq] at hg
        rcases hg with ⟨⟨href_r, hcs_all⟩, hcss⟩
        rcases Tri2DRat.checkRefinesTri_ae_eq href_r with ⟨hpos_cs, hsub_cs, hpw_cs, hae_cs⟩
        have hr_in : r ∈ p.regions := hrs r (by simp)
        have hrmatV : r.mat.valid = true := hpv'.2 r hr_in
        have hlaw_r : ∀ᵐ z ∂(volume.restrict r.tri.toGeom.set), p.lawAt z = r.mat.toLaw hrmatV := by
          filter_upwards [MeshProblem2D.evalRegionLaw_ae hpwC hr_in] with z hz
          unfold MeshProblem2D.lawAt; rw [hz, r.mat.toLawTotal_eq hrmatV]
        have hbd_r := MeshProblem2D.evalRegionBodyDead_ae hpwC hr_in
        have hbl_r := MeshProblem2D.evalRegionBodyLive_ae hpwC hr_in
        have hrestr_r : volume.restrict r.tri.toGeom.set =
            volume.restrict (Tri2DRat.listUnionSet (cs.map StressCell2D.tri)) :=
          Measure.restrict_congr_set hae_cs.symm
        -- Cell-level properties inside `cs`
        have hmem_r : ∀ᵐ z ∂(volume.restrict r.tri.toGeom.set), evalMeshStress allCells z ∈ (p.lawAt z).K := by
          rw [hrestr_r, Tri2DRat.ae_listUnionSet_iff]
          intro T hT; rcases List.mem_map.mp hT with ⟨c, hc, rfl⟩
          have hsub_c : c.tri.toGeom.set ⊆ r.tri.toGeom.set := hsub_cs c.tri (List.mem_map.mpr ⟨c, hc, rfl⟩)
          have hlaw_c := ae_restrict_of_ae_restrict_of_subset hsub_c hlaw_r
          have hst_c := evalMeshStress_ae_cell hpwF (hgs cs (by simp) c hc)
          have hcvx := r.mat.stress_convex_on_tri hrmatV c.tri.v0 c.tri.v1 c.tri.v2 c.σ
            (hcs_all c hc).1.1.2 (hcs_all c hc).1.2 (hcs_all c hc).2
          filter_upwards [hlaw_c, hst_c, ae_restrict_mem c.tri.toGeom.measurableSet_set] with z hzl hzs hzm
          rw [hzl, hzs]; exact hcvx z hzm
        have hbody_r : ∀ᵐ z ∂(volume.restrict r.tri.toGeom.set),
            evalMeshBody allCells z = ((p.bodyDead z).1 + (lam : ℝ) * (p.bodyLive z).1,
              (p.bodyDead z).2 + (lam : ℝ) * (p.bodyLive z).2) := by
          rw [hrestr_r, Tri2DRat.ae_listUnionSet_iff]
          intro T hT; rcases List.mem_map.mp hT with ⟨c, hc, rfl⟩
          have hsub_c : c.tri.toGeom.set ⊆ r.tri.toGeom.set := hsub_cs c.tri (List.mem_map.mpr ⟨c, hc, rfl⟩)
          have hbd_c := ae_restrict_of_ae_restrict_of_subset hsub_c hbd_r
          have hbl_c := ae_restrict_of_ae_restrict_of_subset hsub_c hbl_r
          have hmb_c := evalMeshBody_ae_cell hpwF (hgs cs (by simp) c hc)
          have hceq := (hcs_all c hc).1.1.1.2
          filter_upwards [hbd_c, hbl_c, hmb_c] with z hzd hzl hzm
          unfold MeshProblem2D.bodyDead MeshProblem2D.bodyLive
          rw [hzm, hzd, hzl, hceq]; ext <;> (dsimp only; push_cast; ring)
        have hdual_cell : ∀ c ∈ cs,
            IntegrableOn (fun z => (p.lawAt z).dualDensity (evalMeshStress allCells z)) c.tri.toGeom.set volume ∧
            (∫ z in c.tri.toGeom.set, (p.lawAt z).dualDensity (evalMeshStress allCells z)) =
              (r.mat.triDualEnergyQ c.tri.v0 c.tri.v1 c.tri.v2 c.σ : ℝ) := by
          intro c hc
          have hsub_c : c.tri.toGeom.set ⊆ r.tri.toGeom.set := hsub_cs c.tri (List.mem_map.mpr ⟨c, hc, rfl⟩)
          have hlaw_c := ae_restrict_of_ae_restrict_of_subset hsub_c hlaw_r
          have hst_c := evalMeshStress_ae_cell hpwF (hgs cs (by simp) c hc)
          have hcpos : 0 < c.tri.det2Q := hpos_cs c.tri (List.mem_map.mpr ⟨c, hc, rfl⟩)
          have hposR : 0 < ((c.tri.v1.1 - c.tri.v0.1) * (c.tri.v2.2 - c.tri.v0.2) -
              (c.tri.v2.1 - c.tri.v0.1) * (c.tri.v1.2 - c.tri.v0.2) : ℝ) := by
            have h1 := Tri2DRat.pos_of_det2Q_pos hcpos
            unfold Tri2DRat.toGeom GeomTri2D.det2 at h1; linarith
          rcases r.mat.triDualEnergyQ_eq_bochner hrmatV c.tri.v0 c.tri.v1 c.tri.v2 hposR c.σ with ⟨hint_c, hval_c⟩
          change IntegrableOn (fun z => (r.mat.toLaw hrmatV).dualDensity (c.σ.evalR z)) c.tri.toGeom.set volume at hint_c
          change (∫ z in c.tri.toGeom.set, (r.mat.toLaw hrmatV).dualDensity (c.σ.evalR z)) =
            (r.mat.triDualEnergyQ c.tri.v0 c.tri.v1 c.tri.v2 c.σ : ℝ) at hval_c
          have hae_eq : ∀ᵐ z ∂(volume.restrict c.tri.toGeom.set),
              (p.lawAt z).dualDensity (evalMeshStress allCells z) = (r.mat.toLaw hrmatV).dualDensity (c.σ.evalR z) := by
            filter_upwards [hlaw_c, hst_c] with z hzl hzs; rw [hzl, hzs]
          exact ⟨hint_c.congr_fun_ae (hae_eq.mono fun _ h => h.symm), by rw [integral_congr_ae hae_eq, hval_c]⟩
        have hdual_int_r : IntegrableOn (fun z => (p.lawAt z).dualDensity (evalMeshStress allCells z)) r.tri.toGeom.set volume := by
          rw [IntegrableOn, hrestr_r]
          exact Tri2DRat.integrableOn_listUnionSet_iff.mpr fun T hT => by
            rcases List.mem_map.mp hT with ⟨c, hc, rfl⟩; exact (hdual_cell c hc).1
        have hdual_val_r : (∫ z in r.tri.toGeom.set, (p.lawAt z).dualDensity (evalMeshStress allCells z)) =
            ((cs.map fun c => r.mat.triDualEnergyQ c.tri.v0 c.tri.v1 c.tri.v2 c.σ).sum : ℝ) := by
          rw [hrestr_r, Tri2DRat.setIntegral_listUnionSet_of_pairwise hpw_cs (fun T hT => by
            rcases List.mem_map.mp hT with ⟨c, hc, rfl⟩; exact (hdual_cell c hc).1), List.map_map]
          rw [list_map_rat_cast_sum]; congr 1
          exact List.map_congr_left fun c hc => (hdual_cell c hc).2
        rcases ih css (fun u hu => hrs u (by simp [hu])) (fun u hu => hgs u (by simp [hu])) hcss with
          ⟨ihEq, ihMem, ihBody, ihInt, ihDual⟩
        refine ⟨?_, ?_, ?_, ?_, ?_⟩
        · intro c hc; simp only [List.flatten_cons, List.mem_append] at hc
          rcases hc with h1 | h2
          · exact (hcs_all c h1).1.1.1.1
          · exact ihEq c h2
        · intro u hu; rcases List.mem_cons.mp hu with rfl | htl
          · exact hmem_r
          · exact ihMem u htl
        · intro u hu; rcases List.mem_cons.mp hu with rfl | htl
          · exact hbody_r
          · exact ihBody u htl
        · intro u hu; rcases List.mem_cons.mp hu with rfl | htl
          · exact hdual_int_r
          · exact ihInt u htl
        · simp only [List.map_cons, List.sum_cons, meshStressDualEnergyQ, Rat.cast_add]
          rw [hdual_val_r, ihDual]
  rcases haux p.regions st.fineGroups (fun _ h => h) (fun cs hcs c hc => List.mem_flatten.mpr ⟨cs, hcs, hc⟩) hgr with
    ⟨hEq, hMemR, hBodyR, hDualIntR, hDualSumR⟩
  have hmem_all : ∀ᵐ z ∂(volume.restrict p.domain), evalMeshStress allCells z ∈ (p.lawAt z).K := by
    unfold MeshProblem2D.domain Tri2DRat.domainSet MeshProblem2D.coarseTris
    rw [Tri2DRat.ae_listUnionSet_iff]
    intro T hT; rcases List.mem_map.mp hT with ⟨r, hr, rfl⟩; exact hMemR r hr
  have hbody_all : ∀ᵐ z ∂(volume.restrict p.domain),
      evalMeshBody allCells z = ((p.bodyDead z).1 + (lam : ℝ) * (p.bodyLive z).1,
        (p.bodyDead z).2 + (lam : ℝ) * (p.bodyLive z).2) := by
    unfold MeshProblem2D.domain Tri2DRat.domainSet MeshProblem2D.coarseTris
    rw [Tri2DRat.ae_listUnionSet_iff]
    intro T hT; rcases List.mem_map.mp hT with ⟨r, hr, rfl⟩; exact hBodyR r hr
  have hdual_int_all : IntegrableOn (fun z => (p.lawAt z).dualDensity (evalMeshStress allCells z)) p.domain volume := by
    unfold MeshProblem2D.domain Tri2DRat.domainSet MeshProblem2D.coarseTris
    exact Tri2DRat.integrableOn_listUnionSet_iff.mpr fun T hT => by
      rcases List.mem_map.mp hT with ⟨r, hr, rfl⟩; exact hDualIntR r hr
  have hdual_val_all : (∫ z in p.domain, (p.lawAt z).dualDensity (evalMeshStress allCells z)) =
      (meshStressDualEnergyQ p.regions st.fineGroups : ℝ) := by
    have hpwC' : (p.regions.map CoarseRegion2D.tri).Pairwise
        (fun T1 T2 => AEDisjoint volume T1.toGeom.set T2.toGeom.set) := hpwC
    unfold MeshProblem2D.domain Tri2DRat.domainSet MeshProblem2D.coarseTris
    rw [Tri2DRat.setIntegral_listUnionSet_of_pairwise hpwC' (fun T hT => by
      rcases List.mem_map.mp hT with ⟨r, hr, rfl⟩; exact hDualIntR r hr), List.map_map]
    exact hDualSumR
  exact ⟨hEq, hmem_all, hbody_all, hdual_int_all, hdual_val_all⟩

/-- **Unstructured Static Admissibility Bridge (`checkMeshStress_sound`):**
Proves pointwise a.e. stress admissibility, exact dual compliance integral, global `StaticEquil`
against every `w : PiecewiseC1Field p.domain`, and prescribed-Dirichlet virtual work at `lam = 0`! -/
theorem checkMeshStress_sound (p : MeshProblem2D) (st : MeshStressCert2D) (lam : ℚ)
    (hpv : p.valid = true) (hchk : checkMeshStress p st lam = true) :
    let s := evalMeshStress st.fineGroups.flatten
    (∀ᵐ z ∂(volume.restrict p.domain), s z ∈ (p.lawAt z).K) ∧
    IntegrableOn (fun z => (p.lawAt z).dualDensity (s z)) p.domain volume ∧
    (∫ z in p.domain, (p.lawAt z).dualDensity (s z)) = (meshStressDualEnergyQ p.regions st.fineGroups : ℝ) ∧
    p.StaticEquil (lam : ℝ) s ∧
    (lam = 0 → ∀ w : PiecewiseC1Field p.domain, p.SatisfiesDirichlet w →
      IntegrableOn (fun z => (s z).frob (w.strain z)) p.domain volume ∧
      (∫ z in p.domain, (s z).frob (w.strain z)) =
        p.deadWork w + (meshStressDirWorkQ p.bdrySegs st.bdrySubGroups : ℝ)) := by
  intro s
  have hchk' := hchk
  simp only [checkMeshStress, Bool.and_eq_true, List.all_eq_true] at hchk'
  rcases hchk' with ⟨⟨⟨hgr, hmate⟩, hperm⟩, hbdry⟩
  have hpv' : (Tri2DRat.checkCoarseDomain p.coarseTris && p.regions.all (fun r => r.mat.valid)) = true :=
    (Bool.and_eq_true _ _ |>.mp (by simpa only [MeshProblem2D.valid] using hpv)).1
  simp only [Tri2DRat.checkCoarseDomain, Bool.and_eq_true, List.all_eq_true,
    decide_eq_true_eq] at hpv'
  have href : Tri2DRat.checkRefinesDomain p.coarseTris (st.fineGroups.map (List.map StressCell2D.tri)) = true := by
    simp only [Tri2DRat.checkRefinesDomain, Bool.and_eq_true]
    exact ⟨by simp only [Tri2DRat.checkCoarseDomain, Bool.and_eq_true, List.all_eq_true, decide_eq_true_eq]; exact hpv'.1,
           checkStressGroupsAux_refines hgr⟩
  have hdom_eq : Tri2DRat.listUnionSet (st.fineGroups.flatten.map StressCell2D.tri) = p.domain := by
    rw [← map_flatten_eq]; exact Tri2DRat.checkRefinesDomain_set_eq href
  have hsound := Tri2DRat.checkRefinesDomain_sound href
  dsimp only at hsound; rw [map_flatten_eq] at hsound
  rcases hsound with ⟨hposF, hpwF, _, _, _⟩
  have hpos_cells : ∀ c ∈ st.fineGroups.flatten, 0 < c.tri.det2Q :=
    fun c hc => hposF c.tri (List.mem_map.mpr ⟨c, hc, rfl⟩)
  have hpwC := Tri2DRat.checkPairwiseDisjointSorted_sound hpv'.1.1 hpv'.1.2
  rcases stress_groups_props hpv hgr with ⟨hEq, hMem, hBodyAe, hDualInt, hDualVal⟩
  -- Helper: body work decomposition `∫ evalMeshBody · w = ∫ bodyDead · w + lam * ∫ bodyLive · w`
  have hbulk_eq : ∀ (w : PiecewiseC1Field p.domain),
      (∫ z in p.domain, dot2 (evalMeshBody st.fineGroups.flatten z) (w.val z)) =
        (∫ z in p.domain, dot2 (p.bodyDead z) (w.val z)) +
        (lam : ℝ) * (∫ z in p.domain, dot2 (p.bodyLive z) (w.val z)) := by
    intro w
    have hiD : IntegrableOn (fun z => dot2 (p.bodyDead z) (w.val z)) p.domain volume := by
      unfold MeshProblem2D.domain Tri2DRat.domainSet MeshProblem2D.coarseTris
      refine Tri2DRat.integrableOn_listUnionSet_iff.mpr fun T hT => ?_
      rcases List.mem_map.mp hT with ⟨r, hr, rfl⟩
      have hsub : r.tri.toGeom.set ⊆ p.domain := Tri2DRat.subset_listUnionSet (List.mem_map.mpr ⟨r, hr, rfl⟩)
      have hcont : ContinuousOn (fun z => dot2 ((r.bodyDead.1 : ℝ), (r.bodyDead.2 : ℝ)) (w.val z)) r.tri.toGeom.set :=
        (continuousOn_const.mul (continuous_fst.comp_continuousOn (w.cont.mono hsub))).add
        (continuousOn_const.mul (continuous_snd.comp_continuousOn (w.cont.mono hsub)))
      exact (hcont.integrableOn_compact r.tri.toGeom.isCompact_set).congr_fun_ae (by
        filter_upwards [MeshProblem2D.evalRegionBodyDead_ae hpwC hr] with z hz; unfold MeshProblem2D.bodyDead; rw [hz])
    have hiL : IntegrableOn (fun z => dot2 (p.bodyLive z) (w.val z)) p.domain volume := by
      unfold MeshProblem2D.domain Tri2DRat.domainSet MeshProblem2D.coarseTris
      refine Tri2DRat.integrableOn_listUnionSet_iff.mpr fun T hT => ?_
      rcases List.mem_map.mp hT with ⟨r, hr, rfl⟩
      have hsub : r.tri.toGeom.set ⊆ p.domain := Tri2DRat.subset_listUnionSet (List.mem_map.mpr ⟨r, hr, rfl⟩)
      have hcont : ContinuousOn (fun z => dot2 ((r.bodyLive.1 : ℝ), (r.bodyLive.2 : ℝ)) (w.val z)) r.tri.toGeom.set :=
        (continuousOn_const.mul (continuous_fst.comp_continuousOn (w.cont.mono hsub))).add
        (continuousOn_const.mul (continuous_snd.comp_continuousOn (w.cont.mono hsub)))
      exact (hcont.integrableOn_compact r.tri.toGeom.isCompact_set).congr_fun_ae (by
        filter_upwards [MeshProblem2D.evalRegionBodyLive_ae hpwC hr] with z hz; unfold MeshProblem2D.bodyLive; rw [hz])
    have hae : ∀ᵐ z ∂(volume.restrict p.domain),
        dot2 (evalMeshBody st.fineGroups.flatten z) (w.val z) =
        dot2 (p.bodyDead z) (w.val z) + (lam : ℝ) * dot2 (p.bodyLive z) (w.val z) := by
      filter_upwards [hBodyAe] with z hz; rw [hz]; unfold dot2; ring
    rw [integral_congr_ae hae, integral_add hiD (hiL.const_mul (lam : ℝ)), integral_const_mul]
  -- Helper: boundary flux sum over `bdrySubGroups`
  have hperm_mem : ∀ sub ∈ st.bdrySubGroups.flatten,
      sub.edge ∈ allStressHalfEdges st.fineGroups.flatten := by
    intro sub hsub
    have h1 : sub.edge ∈ ((st.interiorPairs.flatMap fun pr => [pr.1, pr.2]) ++
        (st.bdrySubGroups.flatten).map StressBdrySubSeg.edge) :=
      List.mem_append_right _ (List.mem_map.mpr ⟨sub, hsub, rfl⟩)
    exact (checkPerm_sound hperm).mem_iff.mpr h1
  have hbdry_sum : ∀ (ss : List BdrySegSpec2D) (gss : List (List StressBdrySubSeg)),
      (∀ gs ∈ gss, ∀ sub ∈ gs, sub ∈ st.bdrySubGroups.flatten) →
      checkStressBdryGroupsAux lam ss gss = true →
      ∀ (w : PiecewiseC1Field p.domain),
      ((∀ S ∈ ss, ∀ t ∈ Icc (0 : ℝ) 1,
        let γ := segParamR ((S.p.1 : ℝ), (S.p.2 : ℝ)) ((S.q.1 : ℝ), (S.q.2 : ℝ)) t
        (match S.bcX with | .dirichlet _ => (w.val γ).1 = 0 | .neumann _ _ => True) ∧
        (match S.bcY with | .dirichlet _ => (w.val γ).2 = 0 | .neumann _ _ => True)) →
        ((gss.flatten.map StressBdrySubSeg.edge).map fun h => h.flux w.val).sum =
          (ss.map fun S => MeshProblem2D.segDeadWork S w.val).sum +
          (lam : ℝ) * (ss.map fun S => MeshProblem2D.segLiveWork S w.val).sum) ∧
      ((∀ S ∈ ss, ∀ t ∈ Icc (0 : ℝ) 1,
        let γ := segParamR ((S.p.1 : ℝ), (S.p.2 : ℝ)) ((S.q.1 : ℝ), (S.q.2 : ℝ)) t
        (match S.bcX with | .dirichlet gx => (w.val γ).1 = gx.evalR γ | .neumann _ _ => True) ∧
        (match S.bcY with | .dirichlet gy => (w.val γ).2 = gy.evalR γ | .neumann _ _ => True)) →
        ((gss.flatten.map StressBdrySubSeg.edge).map fun h => h.flux w.val).sum =
          (ss.map fun S => MeshProblem2D.segDeadWork S w.val).sum +
          (lam : ℝ) * (ss.map fun S => MeshProblem2D.segLiveWork S w.val).sum +
          (meshStressDirWorkQ ss gss : ℝ)) := by
    intro ss
    induction ss with
    | nil =>
      intro gss _ hbg w
      cases gss with
      | nil => simp [meshStressDirWorkQ]
      | cons _ _ => simp [checkStressBdryGroupsAux] at hbg
    | cons S rest ih =>
      intro gss hgss hbg w
      cases gss with
      | nil => simp [checkStressBdryGroupsAux] at hbg
      | cons gs restG =>
        simp only [checkStressBdryGroupsAux, Bool.and_eq_true] at hbg
        have hin_S : ∀ sub ∈ gs, ∀ s ∈ Icc (0 : ℝ) 1,
            segParamR ((sub.edge.p.1 : ℝ), (sub.edge.p.2 : ℝ)) ((sub.edge.q.1 : ℝ), (sub.edge.q.2 : ℝ)) s ∈ p.domain := by
          intro sub hsub s hs
          rw [← hdom_eq]
          exact halfEdge_in_domain (hperm_mem sub (hgss gs (by simp) sub hsub)) s hs
        have hcov_S : MapsTo (segParamR ((S.p.1 : ℝ), (S.p.2 : ℝ)) ((S.q.1 : ℝ), (S.q.2 : ℝ))) (Icc (0 : ℝ) 1) p.domain := by
          intro t ht
          exact checkStressSubSegsAux_cover hbg.1 hin_S t (by simpa using ht)
        have hγc : Continuous (segParamR ((S.p.1 : ℝ), (S.p.2 : ℝ)) ((S.q.1 : ℝ), (S.q.2 : ℝ))) := by
          unfold segParamR; fun_prop
        have hcont_S : ContinuousOn (fun t => w.val (segParamR ((S.p.1 : ℝ), (S.p.2 : ℝ)) ((S.q.1 : ℝ), (S.q.2 : ℝ)) t)) (Icc (0 : ℝ) 1) :=
          w.cont.comp hγc.continuousOn hcov_S
        have hS := checkStressSubSegsAux_sound S lam 0 gs (by norm_num) hbg.1 w.val hcont_S
        have hSsplit := seg_addMul_split S lam w.val hcont_S
        rcases ih restG (fun g hg => hgss g (by simp [hg])) hbg.2 w with ⟨ihHom, ihSat⟩
        have hflat : ((gs :: restG).flatten.map StressBdrySubSeg.edge |>.map fun h => h.flux w.val).sum =
            (gs.map fun sub => sub.edge.flux w.val).sum +
            ((restG.flatten.map StressBdrySubSeg.edge).map fun h => h.flux w.val).sum := by
          simp only [List.flatten_cons, List.map_append, List.sum_append, List.map_map]; rfl
        constructor
        · intro hhom
          rw [hflat, hS.1 (hhom S (by simp)), ihHom (fun U hU => hhom U (by simp [hU]))]
          simp only [List.map_cons, List.sum_cons, Rat.cast_zero] at hSsplit ⊢
          linarith [hSsplit]
        · intro hsat
          rw [hflat, hS.2 (hsat S (by simp)), ihSat (fun U hU => hsat U (by simp [hU]))]
          simp only [List.map_cons, List.sum_cons, meshStressDirWorkQ, Rat.cast_add, Rat.cast_zero] at hSsplit ⊢
          linarith [hSsplit]
  -- Assemble all 5 conclusions!
  refine ⟨hMem, hDualInt, hDualVal, ?_, ?_⟩
  · -- `p.StaticEquil lam s`
    intro w hwHom
    let w' : PiecewiseC1Field (Tri2DRat.listUnionSet (st.fineGroups.flatten.map StressCell2D.tri)) :=
      castPiecewiseC1 hdom_eq.symm w
    have hvw := mesh_stress_virtual_work st.fineGroups.flatten st.interiorPairs
      ((st.bdrySubGroups.flatten).map StressBdrySubSeg.edge) hpos_cells hpwF hEq hmate hperm w'
    dsimp only [w', castPiecewiseC1] at hvw
    rw [hdom_eq] at hvw
    refine ⟨hvw.1, ?_⟩
    have hb := (hbdry_sum p.bdrySegs st.bdrySubGroups
      (fun g hg sub hsub => List.mem_flatten.mpr ⟨g, hg, hsub⟩) hbdry w).1 hwHom
    unfold MeshProblem2D.deadWork MeshProblem2D.liveWork
    linarith [hvw.2, hbulk_eq w, hb]
  · -- Prescribed Dirichlet at `lam = 0`
    intro hlam0 w hwSat
    let w' : PiecewiseC1Field (Tri2DRat.listUnionSet (st.fineGroups.flatten.map StressCell2D.tri)) :=
      castPiecewiseC1 hdom_eq.symm w
    have hvw := mesh_stress_virtual_work st.fineGroups.flatten st.interiorPairs
      ((st.bdrySubGroups.flatten).map StressBdrySubSeg.edge) hpos_cells hpwF hEq hmate hperm w'
    dsimp only [w', castPiecewiseC1] at hvw
    rw [hdom_eq] at hvw
    refine ⟨hvw.1, ?_⟩
    have hb := (hbdry_sum p.bdrySegs st.bdrySubGroups
      (fun g hg sub hsub => List.mem_flatten.mpr ⟨g, hg, hsub⟩) hbdry w).2 hwSat
    have hblk := hbulk_eq w
    rw [hlam0, Rat.cast_zero, zero_mul, add_zero] at hblk hb
    unfold MeshProblem2D.deadWork
    linarith [hvw.2, hblk, hb]

/-- Inner loop for piecewise upper energy density over one coarse region's fine cells. -/
private noncomputable def evalMeshKinUpperGo (r : CoarseRegion2D) (restFn : ℝ × ℝ → ℝ) :
    List KinCell2D → ℝ × ℝ → ℝ
  | [], z => restFn z
  | c :: rest, z =>
      haveI := Classical.propDecidable
      if z ∈ c.tri.toGeom.set then (r.mat.upperDensityQ c.r c.h : ℝ)
      else evalMeshKinUpperGo r restFn rest z

/-- Piecewise upper energy density for a kinematic certificate. -/
noncomputable def evalMeshKinUpper : List CoarseRegion2D → List (List KinCell2D) → ℝ × ℝ → ℝ
  | [], _, _ => 0
  | _, [], _ => 0
  | r :: rs, cs :: css, z => evalMeshKinUpperGo r (evalMeshKinUpper rs css) cs z

private lemma evalMeshKinUpper_ae_cell
    {rs : List CoarseRegion2D} {gs : List (List KinCell2D)}
    (hpw : ((gs.flatten).map KinCell2D.tri).Pairwise (fun T1 T2 => AEDisjoint volume T1.toGeom.set T2.toGeom.set)) :
    ∀ (r : CoarseRegion2D) (cs : List KinCell2D) (c : KinCell2D),
      (r, cs) ∈ rs.zip gs → c ∈ cs →
      ∀ᵐ z ∂(volume.restrict c.tri.toGeom.set),
        evalMeshKinUpper rs gs z = (r.mat.upperDensityQ c.r c.h : ℝ) := by
  induction rs generalizing gs with
  | nil => intro _ _ _ h; simp at h
  | cons r0 rs' ih =>
    cases gs with
    | nil => intro _ _ _ h; simp at h
    | cons cs0 gs' =>
      intro r cs c hmem hc
      simp only [List.zip_cons_cons, List.mem_cons, Prod.mk.injEq] at hmem
      have hpw_split : (cs0.map KinCell2D.tri).Pairwise (fun T1 T2 => AEDisjoint volume T1.toGeom.set T2.toGeom.set) ∧
          ((gs'.flatten).map KinCell2D.tri).Pairwise (fun T1 T2 => AEDisjoint volume T1.toGeom.set T2.toGeom.set) ∧
          (∀ T1 ∈ cs0.map KinCell2D.tri, ∀ T2 ∈ (gs'.flatten).map KinCell2D.tri, AEDisjoint volume T1.toGeom.set T2.toGeom.set) := by
        simpa [List.flatten_cons, List.map_append, List.pairwise_append] using hpw
      rcases hmem with ⟨rfl, rfl⟩ | htl
      · -- `c ∈ cs`
        have hgo : ∀ (l : List KinCell2D),
            (l.map KinCell2D.tri).Pairwise (fun T1 T2 => AEDisjoint volume T1.toGeom.set T2.toGeom.set) →
            c ∈ l →
            ∀ᵐ z ∂(volume.restrict c.tri.toGeom.set),
              evalMeshKinUpperGo r (evalMeshKinUpper rs' gs') l z = (r.mat.upperDensityQ c.r c.h : ℝ) := by
          intro l
          induction l with
          | nil => intro _ h; simp at h
          | cons hd tl ihl =>
            intro hpwl hcl
            simp only [List.map_cons, List.pairwise_cons] at hpwl
            rcases List.mem_cons.mp hcl with rfl | hctl
            · filter_upwards [ae_restrict_mem c.tri.toGeom.measurableSet_set] with z hz
              simp only [evalMeshKinUpperGo, hz, ↓reduceIte]
            · have hdisj : AEDisjoint volume hd.tri.toGeom.set c.tri.toGeom.set :=
                hpwl.1 c.tri (List.mem_map.mpr ⟨c, hctl, rfl⟩)
              have hnot : ∀ᵐ z ∂(volume.restrict c.tri.toGeom.set), z ∉ hd.tri.toGeom.set := by
                rw [ae_restrict_iff' c.tri.toGeom.measurableSet_set]
                have hnull : volume (c.tri.toGeom.set ∩ hd.tri.toGeom.set) = 0 := by
                  rw [Set.inter_comm]; exact hdisj
                filter_upwards [compl_mem_ae_iff.mpr hnull] with z hz hzc hzh; exact hz ⟨hzc, hzh⟩
              filter_upwards [hnot, ihl hpwl.2 hctl] with z hnh htl_eq
              simp only [evalMeshKinUpperGo, hnh, ↓reduceIte, htl_eq]
        exact hgo cs hpw_split.1 hc
      · -- `c` in `gs'` -> disjoint from all of `cs0`!
        have hc_in_gs' : c ∈ gs'.flatten := by
          have hcs_in : cs ∈ gs' := List.of_mem_zip htl |>.2
          exact List.mem_flatten.mpr ⟨cs, hcs_in, hc⟩
        have hgo_skip : ∀ (l : List KinCell2D),
            (∀ c0 ∈ l, AEDisjoint volume c0.tri.toGeom.set c.tri.toGeom.set) →
            ∀ᵐ z ∂(volume.restrict c.tri.toGeom.set),
              evalMeshKinUpperGo r0 (evalMeshKinUpper rs' gs') l z = evalMeshKinUpper rs' gs' z := by
          intro l
          induction l with
          | nil => intro _; exact Filter.Eventually.of_forall fun _ => rfl
          | cons hd tl ihl =>
            intro hdl
            have hdisj := hdl hd (by simp)
            have hnot : ∀ᵐ z ∂(volume.restrict c.tri.toGeom.set), z ∉ hd.tri.toGeom.set := by
              rw [ae_restrict_iff' c.tri.toGeom.measurableSet_set]
              have hnull : volume (c.tri.toGeom.set ∩ hd.tri.toGeom.set) = 0 := by
                rw [Set.inter_comm]; exact hdisj
              filter_upwards [compl_mem_ae_iff.mpr hnull] with z hz hzc hzh; exact hz ⟨hzc, hzh⟩
            filter_upwards [hnot, ihl (fun u hu => hdl u (by simp [hu]))] with z hnh htl_eq
            simp only [evalMeshKinUpperGo, hnh, ↓reduceIte, htl_eq]
        have hskip := hgo_skip cs0 fun c0 hc0 =>
          hpw_split.2.2 c0.tri (List.mem_map.mpr ⟨c0, hc0, rfl⟩) c.tri (List.mem_map.mpr ⟨c, hc_in_gs', rfl⟩)
        filter_upwards [hskip, ih hpw_split.2.1 r cs c htl hc] with z hs hi
        simp only [evalMeshKinUpper, hs, hi]

private lemma listUnionSet_perm_eq {l1 l2 : List Tri2DRat} (h : l1.Perm l2) :
    Tri2DRat.listUnionSet l1 = Tri2DRat.listUnionSet l2 := by
  induction h with
  | nil => rfl
  | cons x _ ih => simp [Tri2DRat.listUnionSet, ih]
  | swap x y l => simp [Tri2DRat.listUnionSet, Set.union_left_comm]
  | trans _ _ ih1 ih2 => exact ih1.trans ih2

private lemma pairwise_perm {α : Type*} {R : α → α → Prop} (hsym : ∀ a b, R a b → R b a)
    {l1 l2 : List α} (hp : l1.Perm l2) (h1 : l1.Pairwise R) : l2.Pairwise R := by
  induction hp with
  | nil => exact List.Pairwise.nil
  | cons x hp' ih =>
    rcases List.pairwise_cons.mp h1 with ⟨hx, htl⟩
    exact List.pairwise_cons.mpr ⟨fun y hy => hx y (hp'.mem_iff.mpr hy), ih htl⟩
  | swap x y l =>
    rcases List.pairwise_cons.mp h1 with ⟨hx, hyl⟩
    rcases List.pairwise_cons.mp hyl with ⟨hy, hl⟩
    refine List.pairwise_cons.mpr ⟨?_, List.pairwise_cons.mpr ⟨?_, hl⟩⟩
    · intro z hz
      rcases List.mem_cons.mp hz with rfl | hzl
      · exact hsym _ _ (hx _ (by simp))
      · exact hy z hzl
    · intro z hz; exact hx z (by simp [hz])
  | trans _ _ ih1 ih2 => exact ih2 (ih1 h1)

private lemma triBodyWorkQ_eq_bochner (T : Tri2DRat) (hpos : 0 < T.det2Q) (f : ℚ × ℚ) (v : AffVecRat) :
    (∫ z in T.toGeom.set, dot2 ((f.1 : ℝ), (f.2 : ℝ)) (v.evalR z)) = (triBodyWorkQ T f v : ℝ) := by
  have hposR : 0 < ((T.v1.1 - T.v0.1) * (T.v2.2 - T.v0.2) - (T.v2.1 - T.v0.1) * (T.v1.2 - T.v0.2) : ℝ) := by
    have h1 := Tri2DRat.pos_of_det2Q_pos hpos; unfold Tri2DRat.toGeom GeomTri2D.det2 at h1; linarith
  have hi1 : IntegrableOn (fun z => (AffScalarRat.const f.1).evalR z * v.vx.evalR z) T.toGeom.set volume :=
    (((AffScalarRat.const f.1).contDiff.continuous.mul v.vx.contDiff.continuous).continuousOn).integrableOn_compact T.toGeom.isCompact_set
  have hi2 : IntegrableOn (fun z => (AffScalarRat.const f.2).evalR z * v.vy.evalR z) T.toGeom.set volume :=
    (((AffScalarRat.const f.2).contDiff.continuous.mul v.vy.contDiff.continuous).continuousOn).integrableOn_compact T.toGeom.isCompact_set
  have hpt : (fun z => dot2 ((f.1 : ℝ), (f.2 : ℝ)) (v.evalR z)) =
      fun z => (AffScalarRat.const f.1).evalR z * v.vx.evalR z + (AffScalarRat.const f.2).evalR z * v.vy.evalR z := by
    ext z; simp [dot2, AffVecRat.evalR, AffScalarRat.const, AffScalarRat.evalR]
  rw [hpt, integral_add hi1 hi2]
  have h1 := triAffMulIntegralQ_eq_bochner T.v0 T.v1 T.v2 hposR (AffScalarRat.const f.1) v.vx
  have h2 := triAffMulIntegralQ_eq_bochner T.v0 T.v1 T.v2 hposR (AffScalarRat.const f.2) v.vy
  dsimp only at h1 h2
  change (∫ z in T.toGeom.set, (AffScalarRat.const f.1).evalR z * v.vx.evalR z) = _ at h1
  change (∫ z in T.toGeom.set, (AffScalarRat.const f.2).evalR z * v.vy.evalR z) = _ at h2
  rw [h1, h2]; unfold triBodyWorkQ; push_cast; ring

/-- **Unstructured Kinematic Admissibility & Work Bridge (`checkMeshKin_sound`):**
Constructs a genuine `v : PiecewiseC1Field p.domain` with exact rational `upperEnergyQ`,
`deadWork`, `liveWork`, primal witness density `U_v`, limit support bound (when `p.allLimitLaws`),
and per-component Dirichlet BCs! -/
theorem checkMeshKin_sound (p : MeshProblem2D) (kt : MeshKinCert2D) (homMode : Bool)
    (hpv : p.valid = true) (hchk : checkMeshKin p kt homMode = true) :
    ∃ (v : PiecewiseC1Field p.domain) (U_v : ℝ × ℝ → ℝ),
      (∀ᵐ z ∂(volume.restrict p.domain), (p.lawAt z).primalDensityEReal (v.strain z) ≤ (U_v z : EReal)) ∧
      (p.allLimitLaws = true → ∀ᵐ z ∂(volume.restrict p.domain), ∀ t ∈ (p.lawAt z).K,
        Sym2.frob t (v.strain z) ≤ U_v z) ∧
      IntegrableOn U_v p.domain volume ∧
      (∫ z in p.domain, U_v z) = (meshKinUpperEnergyQ p.regions kt.fineGroups : ℝ) ∧
      p.deadWork v = (meshKinTotalDeadWorkQ p kt : ℝ) ∧
      p.liveWork v = (meshKinTotalLiveWorkQ p kt : ℝ) ∧
      (homMode = true → p.HomogeneousDirichlet v) ∧
      (homMode = false → p.SatisfiesDirichlet v) := by
  have hchk' := hchk
  simp only [checkMeshKin, Bool.and_eq_true] at hchk'
  rcases hchk' with ⟨⟨⟨hgr, hperm⟩, hcompatQ⟩, hbdry⟩
  have hpv' : (Tri2DRat.checkCoarseDomain p.coarseTris && p.regions.all (fun r => r.mat.valid)) = true :=
    (Bool.and_eq_true _ _ |>.mp (by simpa only [MeshProblem2D.valid] using hpv)).1
  simp only [Tri2DRat.checkCoarseDomain, Bool.and_eq_true, List.all_eq_true,
    decide_eq_true_eq] at hpv'
  have href : Tri2DRat.checkRefinesDomain p.coarseTris (kt.fineGroups.map (List.map KinCell2D.tri)) = true := by
    simp only [Tri2DRat.checkRefinesDomain, Bool.and_eq_true]
    exact ⟨by simp only [Tri2DRat.checkCoarseDomain, Bool.and_eq_true, List.all_eq_true, decide_eq_true_eq]; exact hpv'.1,
           checkKinGroupsAux_refines hgr⟩
  have hperm_tv := checkPerm_sound hperm
  have hperm_tri : (kt.fineGroups.flatten.map KinCell2D.tri).Perm (kt.sortedCells.map KinTriVel.tri) := by
    have h1 := hperm_tv.map KinTriVel.tri
    simpa [List.map_map, Function.comp_def, KinCell2D.toTriVel] using h1
  have hdom_flat : Tri2DRat.listUnionSet (kt.fineGroups.flatten.map KinCell2D.tri) = p.domain := by
    rw [← map_flatten_eq]; exact Tri2DRat.checkRefinesDomain_set_eq href
  have hdom_sorted : Tri2DRat.listUnionSet (kt.sortedCells.map KinTriVel.tri) = p.domain :=
    (listUnionSet_perm_eq hperm_tri).symm.trans hdom_flat
  have hsound := Tri2DRat.checkRefinesDomain_sound href
  dsimp only at hsound; rw [map_flatten_eq] at hsound
  rcases hsound with ⟨hpos_flat, hpw_flat, _, _, _⟩
  have hpos_sorted : ∀ c ∈ kt.sortedCells, 0 < c.tri.det2Q := fun c hc =>
    hpos_flat c.tri (hperm_tri.mem_iff.mpr (List.mem_map.mpr ⟨c, hc, rfl⟩))
  have hpw_sorted : (kt.sortedCells.map KinTriVel.tri).Pairwise
      (fun T1 T2 => AEDisjoint volume T1.toGeom.set T2.toGeom.set) :=
    pairwise_perm (fun _ _ h => h.symm) hperm_tri hpw_flat
  have hcompat := checkCompatSorted_sound hcompatQ
  have hpwC := Tri2DRat.checkPairwiseDisjointSorted_sound hpv'.1.1 hpv'.1.2
  -- Build the `PiecewiseC1Field p.domain`
  let v0 := meshKinToField kt.sortedCells hpos_sorted hpw_sorted hcompat
  let v : PiecewiseC1Field p.domain := castPiecewiseC1 hdom_sorted v0
  let U_v : ℝ × ℝ → ℝ := evalMeshKinUpper p.regions kt.fineGroups
  have hv_val : v.val = evalMeshVel kt.sortedCells := rfl
  have hv_strain : v.strain = evalMeshStrain kt.sortedCells := rfl
  -- Helper: on any cell `c ∈ kt.fineGroups.flatten`, `v.val = c.vel.evalR` everywhere and `v.strain = c.vel.strainQ.toReal` a.e.!
  have hcell_val : ∀ c ∈ kt.fineGroups.flatten, ∀ z ∈ c.tri.toGeom.set, v.val z = c.vel.evalR z := by
    intro c hc z hz
    rw [hv_val]
    have hc_s : c.toTriVel ∈ kt.sortedCells := hperm_tv.mem_iff.mp (List.mem_map.mpr ⟨c, hc, rfl⟩)
    exact evalMeshVel_eq_on_cell hcompat hc_s hz
  have hcell_strain_ae : ∀ c ∈ kt.fineGroups.flatten,
      ∀ᵐ z ∂(volume.restrict c.tri.toGeom.set), v.strain z = c.vel.strainQ.toReal := by
    intro c hc
    rw [hv_strain]
    have hc_s : c.toTriVel ∈ kt.sortedCells := hperm_tv.mem_iff.mp (List.mem_map.mpr ⟨c, hc, rfl⟩)
    have haux_s : ∀ (l : List KinTriVel),
        (l.map KinTriVel.tri).Pairwise (fun T1 T2 => AEDisjoint volume T1.toGeom.set T2.toGeom.set) →
        c.toTriVel ∈ l →
        ∀ᵐ z ∂(volume.restrict c.tri.toGeom.set), evalMeshStrain l z = c.vel.strainQ.toReal := by
      intro l
      induction l with
      | nil => intro _ h; simp at h
      | cons hd tl ih =>
        intro hpwl hcl
        simp only [List.map_cons, List.pairwise_cons] at hpwl
        rcases List.mem_cons.mp hcl with rfl | hctl
        · filter_upwards [ae_restrict_mem c.tri.toGeom.measurableSet_set] with z hz
          simp only [evalMeshStrain, KinCell2D.toTriVel, hz, ↓reduceIte]
        · have hdisj : AEDisjoint volume hd.tri.toGeom.set c.tri.toGeom.set :=
            hpwl.1 c.tri (List.mem_map.mpr ⟨c.toTriVel, hctl, rfl⟩)
          have hnot : ∀ᵐ z ∂(volume.restrict c.tri.toGeom.set), z ∉ hd.tri.toGeom.set := by
            rw [ae_restrict_iff' c.tri.toGeom.measurableSet_set]
            have hnull : volume (c.tri.toGeom.set ∩ hd.tri.toGeom.set) = 0 := by rw [Set.inter_comm]; exact hdisj
            filter_upwards [compl_mem_ae_iff.mpr hnull] with z hz hzc hzh; exact hz ⟨hzc, hzh⟩
          filter_upwards [hnot, ih hpwl.2 hctl] with z hnh htl_eq
          simp only [evalMeshStrain, hnh, ↓reduceIte, htl_eq]
    exact haux_s kt.sortedCells hpw_sorted hc_s
  -- Prove bulk primal/limit/energy/body-work properties region-by-region!
  have hbulk : ∀ (rs : List CoarseRegion2D) (gs : List (List KinCell2D)),
      (∀ r ∈ rs, r ∈ p.regions) →
      (∀ cs ∈ gs, ∀ c ∈ cs, c ∈ kt.fineGroups.flatten) →
      (∀ pr ∈ rs.zip gs, pr ∈ p.regions.zip kt.fineGroups) →
      checkKinGroupsAux rs gs = true →
      (∀ r ∈ rs, ∀ᵐ z ∂(volume.restrict r.tri.toGeom.set), (p.lawAt z).primalDensityEReal (v.strain z) ≤ (U_v z : EReal)) ∧
      (p.allLimitLaws = true → ∀ r ∈ rs, ∀ᵐ z ∂(volume.restrict r.tri.toGeom.set),
        ∀ t ∈ (p.lawAt z).K, Sym2.frob t (v.strain z) ≤ U_v z) ∧
      (∀ r ∈ rs, IntegrableOn U_v r.tri.toGeom.set volume) ∧
      (rs.map fun r => ∫ z in r.tri.toGeom.set, U_v z).sum = (meshKinUpperEnergyQ rs gs : ℝ) ∧
      (rs.map fun r => ∫ z in r.tri.toGeom.set, dot2 (p.bodyDead z) (v.val z)).sum = (meshKinBodyDeadWorkQ rs gs : ℝ) ∧
      (rs.map fun r => ∫ z in r.tri.toGeom.set, dot2 (p.bodyLive z) (v.val z)).sum = (meshKinBodyLiveWorkQ rs gs : ℝ) := by
    intro rs
    induction rs with
    | nil =>
      intro gs _ _ _ hg
      cases gs with
      | nil => simp [meshKinUpperEnergyQ, meshKinBodyDeadWorkQ, meshKinBodyLiveWorkQ]
      | cons _ _ => simp [checkKinGroupsAux] at hg
    | cons r rest ih =>
      intro gs hrs hgs hzip hg
      cases gs with
      | nil => simp [checkKinGroupsAux] at hg
      | cons cs css =>
        simp only [checkKinGroupsAux, Bool.and_eq_true, List.all_eq_true] at hg
        rcases hg with ⟨⟨href_r, hcs_wit⟩, hcss⟩
        rcases Tri2DRat.checkRefinesTri_ae_eq href_r with ⟨hpos_cs, hsub_cs, hpw_cs, hae_cs⟩
        have hr_in : r ∈ p.regions := hrs r (by simp)
        have hrmatV : r.mat.valid = true := hpv'.2 r hr_in
        have hlaw_r : ∀ᵐ z ∂(volume.restrict r.tri.toGeom.set), p.lawAt z = r.mat.toLaw hrmatV := by
          filter_upwards [MeshProblem2D.evalRegionLaw_ae hpwC hr_in] with z hz
          unfold MeshProblem2D.lawAt; rw [hz, r.mat.toLawTotal_eq hrmatV]
        have hbd_r := MeshProblem2D.evalRegionBodyDead_ae hpwC hr_in
        have hbl_r := MeshProblem2D.evalRegionBodyLive_ae hpwC hr_in
        have hrestr_r : volume.restrict r.tri.toGeom.set =
            volume.restrict (Tri2DRat.listUnionSet (cs.map KinCell2D.tri)) :=
          Measure.restrict_congr_set hae_cs.symm
        have hzip_r : (r, cs) ∈ p.regions.zip kt.fineGroups := hzip (r, cs) (by simp)
        have hprimal_r : ∀ᵐ z ∂(volume.restrict r.tri.toGeom.set),
            (p.lawAt z).primalDensityEReal (v.strain z) ≤ (U_v z : EReal) := by
          rw [hrestr_r, Tri2DRat.ae_listUnionSet_iff]
          intro T hT; rcases List.mem_map.mp hT with ⟨c, hc, rfl⟩
          have hsub_c : c.tri.toGeom.set ⊆ r.tri.toGeom.set := hsub_cs c.tri (List.mem_map.mpr ⟨c, hc, rfl⟩)
          have hlaw_c := ae_restrict_of_ae_restrict_of_subset hsub_c hlaw_r
          have hstr_c := hcell_strain_ae c (hgs cs (by simp) c hc)
          have hU_c := evalMeshKinUpper_ae_cell hpw_flat r cs c hzip_r hc
          let hwit := r.mat.witnessOfCheck hrmatV c.vel.strainQ c.r c.q c.h (hcs_wit c hc)
          have hup := r.mat.witnessOfCheck_upperDensity hrmatV c.vel.strainQ c.r c.q c.h (hcs_wit c hc)
          filter_upwards [hlaw_c, hstr_c, hU_c] with z hzl hzs hzu
          dsimp only [U_v]
          rw [hzl, hzs, hzu, ← hup]
          exact MaterialLaw2D.primalDensityEReal_le_witness hwit
        have hlim_r : p.allLimitLaws = true → ∀ᵐ z ∂(volume.restrict r.tri.toGeom.set),
            ∀ t ∈ (p.lawAt z).K, Sym2.frob t (v.strain z) ≤ U_v z := by
          intro hallLim
          simp only [MeshProblem2D.allLimitLaws, List.all_eq_true] at hallLim
          have hrLim : r.mat.isLimitLaw = true := hallLim r hr_in
          rw [hrestr_r, Tri2DRat.ae_listUnionSet_iff]
          intro T hT; rcases List.mem_map.mp hT with ⟨c, hc, rfl⟩
          have hsub_c : c.tri.toGeom.set ⊆ r.tri.toGeom.set := hsub_cs c.tri (List.mem_map.mpr ⟨c, hc, rfl⟩)
          have hlaw_c := ae_restrict_of_ae_restrict_of_subset hsub_c hlaw_r
          have hstr_c := hcell_strain_ae c (hgs cs (by simp) c hc)
          have hU_c := evalMeshKinUpper_ae_cell hpw_flat r cs c hzip_r hc
          have hsupp := r.mat.witnessOfCheck_limit_support hrmatV hrLim c.vel.strainQ c.r c.q c.h (hcs_wit c hc)
          filter_upwards [hlaw_c, hstr_c, hU_c] with z hzl hzs hzu t ht
          dsimp only [U_v]
          rw [hzl] at ht; rw [hzs, hzu]; exact hsupp t ht
        have hUint_cell : ∀ c ∈ cs, IntegrableOn U_v c.tri.toGeom.set volume ∧
            (∫ z in c.tri.toGeom.set, U_v z) = ((r.mat.upperDensityQ c.r c.h * (c.tri.det2Q / 2) : ℚ) : ℝ) := by
          intro c hc
          have hU_c := evalMeshKinUpper_ae_cell hpw_flat r cs c hzip_r hc
          have hcpos : 0 < c.tri.det2Q := hpos_cs c.tri (List.mem_map.mpr ⟨c, hc, rfl⟩)
          refine ⟨(continuousOn_const.integrableOn_compact c.tri.toGeom.isCompact_set).congr_fun_ae
            (hU_c.mono fun _ h => h.symm), ?_⟩
          rw [integral_congr_ae hU_c, c.tri.toGeom.triangle_integral_const (Tri2DRat.pos_of_det2Q_pos hcpos),
              c.tri.det2_toGeom]
          push_cast; ring
        have hUint_r : IntegrableOn U_v r.tri.toGeom.set volume := by
          rw [IntegrableOn, hrestr_r]
          exact Tri2DRat.integrableOn_listUnionSet_iff.mpr fun T hT => by
            rcases List.mem_map.mp hT with ⟨c, hc, rfl⟩; exact (hUint_cell c hc).1
        have hUval_r : (∫ z in r.tri.toGeom.set, U_v z) =
            ((cs.map fun c => r.mat.upperDensityQ c.r c.h * (c.tri.det2Q / 2)).sum : ℝ) := by
          rw [hrestr_r, Tri2DRat.setIntegral_listUnionSet_of_pairwise hpw_cs (fun T hT => by
            rcases List.mem_map.mp hT with ⟨c, hc, rfl⟩; exact (hUint_cell c hc).1), List.map_map]
          rw [list_map_rat_cast_sum]; congr 1
          exact List.map_congr_left fun c hc => (hUint_cell c hc).2
        have hdead_r : (∫ z in r.tri.toGeom.set, dot2 (p.bodyDead z) (v.val z)) =
            ((cs.map fun c => triBodyWorkQ c.tri r.bodyDead c.vel).sum : ℝ) := by
          have hc_int : ∀ c ∈ cs, IntegrableOn (fun z => dot2 (p.bodyDead z) (v.val z)) c.tri.toGeom.set volume ∧
              (∫ z in c.tri.toGeom.set, dot2 (p.bodyDead z) (v.val z)) = (triBodyWorkQ c.tri r.bodyDead c.vel : ℝ) := by
            intro c hc
            have hsub_c : c.tri.toGeom.set ⊆ r.tri.toGeom.set := hsub_cs c.tri (List.mem_map.mpr ⟨c, hc, rfl⟩)
            have hbd_c := ae_restrict_of_ae_restrict_of_subset hsub_c hbd_r
            have hval_c := hcell_val c (hgs cs (by simp) c hc)
            have hae_c : ∀ᵐ z ∂(volume.restrict c.tri.toGeom.set),
                dot2 (p.bodyDead z) (v.val z) = dot2 ((r.bodyDead.1 : ℝ), (r.bodyDead.2 : ℝ)) (c.vel.evalR z) := by
              filter_upwards [hbd_c, ae_restrict_mem c.tri.toGeom.measurableSet_set] with z hzd hzm
              unfold MeshProblem2D.bodyDead; rw [hzd, hval_c z hzm]
            have hcont : ContinuousOn (fun z => dot2 ((r.bodyDead.1 : ℝ), (r.bodyDead.2 : ℝ)) (c.vel.evalR z)) c.tri.toGeom.set :=
              (continuousOn_const.mul c.vel.vx.contDiff.continuous.continuousOn).add
              (continuousOn_const.mul c.vel.vy.contDiff.continuous.continuousOn)
            exact ⟨(hcont.integrableOn_compact c.tri.toGeom.isCompact_set).congr_fun_ae (hae_c.mono fun _ h => h.symm),
                   by rw [integral_congr_ae hae_c, triBodyWorkQ_eq_bochner c.tri (hpos_cs c.tri (List.mem_map.mpr ⟨c, hc, rfl⟩))]⟩
          rw [hrestr_r, Tri2DRat.setIntegral_listUnionSet_of_pairwise hpw_cs (fun T hT => by
            rcases List.mem_map.mp hT with ⟨c, hc, rfl⟩; exact (hc_int c hc).1), List.map_map]
          rw [list_map_rat_cast_sum]; congr 1
          exact List.map_congr_left fun c hc => (hc_int c hc).2
        have hlive_r : (∫ z in r.tri.toGeom.set, dot2 (p.bodyLive z) (v.val z)) =
            ((cs.map fun c => triBodyWorkQ c.tri r.bodyLive c.vel).sum : ℝ) := by
          have hc_int : ∀ c ∈ cs, IntegrableOn (fun z => dot2 (p.bodyLive z) (v.val z)) c.tri.toGeom.set volume ∧
              (∫ z in c.tri.toGeom.set, dot2 (p.bodyLive z) (v.val z)) = (triBodyWorkQ c.tri r.bodyLive c.vel : ℝ) := by
            intro c hc
            have hsub_c : c.tri.toGeom.set ⊆ r.tri.toGeom.set := hsub_cs c.tri (List.mem_map.mpr ⟨c, hc, rfl⟩)
            have hbl_c := ae_restrict_of_ae_restrict_of_subset hsub_c hbl_r
            have hval_c := hcell_val c (hgs cs (by simp) c hc)
            have hae_c : ∀ᵐ z ∂(volume.restrict c.tri.toGeom.set),
                dot2 (p.bodyLive z) (v.val z) = dot2 ((r.bodyLive.1 : ℝ), (r.bodyLive.2 : ℝ)) (c.vel.evalR z) := by
              filter_upwards [hbl_c, ae_restrict_mem c.tri.toGeom.measurableSet_set] with z hzl hzm
              unfold MeshProblem2D.bodyLive; rw [hzl, hval_c z hzm]
            have hcont : ContinuousOn (fun z => dot2 ((r.bodyLive.1 : ℝ), (r.bodyLive.2 : ℝ)) (c.vel.evalR z)) c.tri.toGeom.set :=
              (continuousOn_const.mul c.vel.vx.contDiff.continuous.continuousOn).add
              (continuousOn_const.mul c.vel.vy.contDiff.continuous.continuousOn)
            exact ⟨(hcont.integrableOn_compact c.tri.toGeom.isCompact_set).congr_fun_ae (hae_c.mono fun _ h => h.symm),
                   by rw [integral_congr_ae hae_c, triBodyWorkQ_eq_bochner c.tri (hpos_cs c.tri (List.mem_map.mpr ⟨c, hc, rfl⟩))]⟩
          rw [hrestr_r, Tri2DRat.setIntegral_listUnionSet_of_pairwise hpw_cs (fun T hT => by
            rcases List.mem_map.mp hT with ⟨c, hc, rfl⟩; exact (hc_int c hc).1), List.map_map]
          rw [list_map_rat_cast_sum]; congr 1
          exact List.map_congr_left fun c hc => (hc_int c hc).2
        rcases ih css (fun u hu => hrs u (by simp [hu])) (fun u hu => hgs u (by simp [hu]))
          (fun pr hpr => hzip pr (by simp [hpr])) hcss with
          ⟨ihPr, ihLim, ihInt, ihUval, ihDead, ihLive⟩
        refine ⟨?_, ?_, ?_, ?_, ?_, ?_⟩
        · intro u hu; rcases List.mem_cons.mp hu with rfl | htl; exact hprimal_r; exact ihPr u htl
        · intro hlim u hu; rcases List.mem_cons.mp hu with rfl | htl; exact hlim_r hlim; exact ihLim hlim u htl
        · intro u hu; rcases List.mem_cons.mp hu with rfl | htl; exact hUint_r; exact ihInt u htl
        · simp only [List.map_cons, List.sum_cons, meshKinUpperEnergyQ, Rat.cast_add]; rw [hUval_r, ihUval]
        · simp only [List.map_cons, List.sum_cons, meshKinBodyDeadWorkQ, Rat.cast_add]; rw [hdead_r, ihDead]
        · simp only [List.map_cons, List.sum_cons, meshKinBodyLiveWorkQ, Rat.cast_add]; rw [hlive_r, ihLive]
  rcases hbulk p.regions kt.fineGroups (fun _ h => h) (fun cs hcs c hc => List.mem_flatten.mpr ⟨cs, hcs, hc⟩)
    (fun _ h => h) hgr with ⟨hPrR, hLimR, hIntR, hUvalR, hDeadR, hLiveR⟩
  -- Prove boundary Dirichlet & dead/live work properties!
  have hbdry_kin : ∀ (ss : List BdrySegSpec2D) (gss : List (List KinBdrySubSeg)),
      checkKinBdryGroupsAux kt.sortedCells.toArray homMode ss gss = true →
      (homMode = true → ∀ S ∈ ss, ∀ t ∈ Icc (0 : ℝ) 1,
        let γ := segParamR ((S.p.1 : ℝ), (S.p.2 : ℝ)) ((S.q.1 : ℝ), (S.q.2 : ℝ)) t
        (match S.bcX with | .dirichlet _ => (v.val γ).1 = 0 | .neumann _ _ => True) ∧
        (match S.bcY with | .dirichlet _ => (v.val γ).2 = 0 | .neumann _ _ => True)) ∧
      (homMode = false → ∀ S ∈ ss, ∀ t ∈ Icc (0 : ℝ) 1,
        let γ := segParamR ((S.p.1 : ℝ), (S.p.2 : ℝ)) ((S.q.1 : ℝ), (S.q.2 : ℝ)) t
        (match S.bcX with | .dirichlet gx => (v.val γ).1 = gx.evalR γ | .neumann _ _ => True) ∧
        (match S.bcY with | .dirichlet gy => (v.val γ).2 = gy.evalR γ | .neumann _ _ => True)) ∧
      (ss.map fun S => MeshProblem2D.segDeadWork S v.val).sum = (meshKinBdryDeadWorkQ kt.sortedCells.toArray ss gss : ℝ) ∧
      (ss.map fun S => MeshProblem2D.segLiveWork S v.val).sum = (meshKinBdryLiveWorkQ kt.sortedCells.toArray ss gss : ℝ) := by
    intro ss
    induction ss with
    | nil =>
      intro gss hbg
      cases gss with
      | nil => simp [meshKinBdryDeadWorkQ, meshKinBdryLiveWorkQ]
      | cons _ _ => simp [checkKinBdryGroupsAux] at hbg
    | cons S rest ih =>
      intro gss hbg
      cases gss with
      | nil => simp [checkKinBdryGroupsAux] at hbg
      | cons gs restG =>
        simp only [checkKinBdryGroupsAux, Bool.and_eq_true] at hbg
        -- Every point of `S` lies in `p.domain` via `gs`!
        have hcov_S : ∀ (curT : ℚ) (subs : List KinBdrySubSeg),
            checkKinSubSegsAux S kt.sortedCells.toArray homMode curT subs = true →
            ∀ t ∈ Icc (curT : ℝ) 1,
              segParamR ((S.p.1 : ℝ), (S.p.2 : ℝ)) ((S.q.1 : ℝ), (S.q.2 : ℝ)) t ∈
                Tri2DRat.listUnionSet (kt.sortedCells.map KinTriVel.tri) := by
          intro curT subs
          induction subs generalizing curT with
          | nil => intro h; simp [checkKinSubSegsAux] at h
          | cons sub tl ihl =>
            cases tl with
            | nil =>
              intro h t ht
              unfold checkKinSubSegsAux at h
              cases hc : kt.sortedCells.toArray[sub.cellIdx]? with
              | none => rw [hc] at h; simp at h
              | some c =>
                rw [hc] at h; simp only [Bool.and_eq_true, decide_eq_true_eq] at h
                rcases h with ⟨⟨⟨⟨⟨⟨ht0, hlt⟩, ht1⟩, hpIn⟩, hqIn⟩, hokX⟩, hokY⟩
                have h1 := oneKinSubSeg_sound S kt.sortedCells hpos_sorted hcompat homMode sub c hc hlt hpIn hqIn hokX hokY
                have hin := (h1.1 t (by rw [ht0, ht1]; simpa using ht)).1
                exact Tri2DRat.subset_listUnionSet (List.mem_map.mpr ⟨c, mem_of_toArray_getElem? hc, rfl⟩) hin
            | cons nxt tl' =>
              intro h t ⟨htL, htR⟩
              unfold checkKinSubSegsAux at h
              cases hc : kt.sortedCells.toArray[sub.cellIdx]? with
              | none => rw [hc] at h; simp at h
              | some c =>
                rw [hc] at h; simp only [Bool.and_eq_true, decide_eq_true_eq] at h
                rcases h with ⟨⟨⟨⟨⟨⟨ht0, hlt⟩, hpIn⟩, hqIn⟩, hokX⟩, hokY⟩, hrest⟩
                by_cases hmid : t ≤ (sub.t1 : ℝ)
                · have h1 := oneKinSubSeg_sound S kt.sortedCells hpos_sorted hcompat homMode sub c hc hlt hpIn hqIn hokX hokY
                  have hin := (h1.1 t ⟨by rw [ht0]; exact htL, hmid⟩).1
                  exact Tri2DRat.subset_listUnionSet (List.mem_map.mpr ⟨c, mem_of_toArray_getElem? hc, rfl⟩) hin
                · exact ihl sub.t1 hrest t ⟨le_of_not_ge hmid, htR⟩
        have hγc : Continuous (segParamR ((S.p.1 : ℝ), (S.p.2 : ℝ)) ((S.q.1 : ℝ), (S.q.2 : ℝ))) := by
          unfold segParamR; fun_prop
        have hcont_S : ContinuousOn (fun t => evalMeshVel kt.sortedCells
            (segParamR ((S.p.1 : ℝ), (S.p.2 : ℝ)) ((S.q.1 : ℝ), (S.q.2 : ℝ)) t)) (Icc (0 : ℝ) 1) :=
          (evalMeshVel_continuousOn hcompat).comp hγc.continuousOn
            (fun t ht => hcov_S 0 gs hbg.1 t (by simpa using ht))
        have hS := checkKinSubSegsAux_sound S kt.sortedCells hpos_sorted hcompat homMode 0 (by norm_num) gs hbg.1
          (by simpa using hcont_S)
        rcases ih restG hbg.2 with ⟨ihHom, ihSat, ihDead, ihLive⟩
        refine ⟨?_, ?_, ?_, ?_⟩
        · intro hhm U hU t ht
          rcases List.mem_cons.mp hU with rfl | htl
          · rw [hv_val]; exact hS.1 hhm t (by simpa using ht)
          · exact ihHom hhm U htl t ht
        · intro hhm U hU t ht
          rcases List.mem_cons.mp hU with rfl | htl
          · rw [hv_val]; exact hS.2.1 hhm t (by simpa using ht)
          · exact ihSat hhm U htl t ht
        · simp only [List.map_cons, List.sum_cons, meshKinBdryDeadWorkQ, Rat.cast_add]
          rw [← ihDead]; congr 1
          unfold MeshProblem2D.segDeadWork; rw [hv_val]; simpa using hS.2.2.1
        · simp only [List.map_cons, List.sum_cons, meshKinBdryLiveWorkQ, Rat.cast_add]
          rw [← ihLive]; congr 1
          unfold MeshProblem2D.segLiveWork; rw [hv_val]; simpa using hS.2.2.2
  rcases hbdry_kin p.bdrySegs kt.bdrySubGroups hbdry with ⟨hHomB, hSatB, hDeadB, hLiveB⟩
  have hpwC' : (p.regions.map CoarseRegion2D.tri).Pairwise
      (fun T1 T2 => AEDisjoint volume T1.toGeom.set T2.toGeom.set) := hpwC
  -- Assemble all 8 conclusions!
  refine ⟨v, U_v, ?_, ?_, ?_, ?_, ?_, ?_, hHomB, hSatB⟩
  · unfold MeshProblem2D.domain Tri2DRat.domainSet MeshProblem2D.coarseTris
    rw [Tri2DRat.ae_listUnionSet_iff]
    intro T hT; rcases List.mem_map.mp hT with ⟨r, hr, rfl⟩; exact hPrR r hr
  · intro hallLim
    unfold MeshProblem2D.domain Tri2DRat.domainSet MeshProblem2D.coarseTris
    rw [Tri2DRat.ae_listUnionSet_iff]
    intro T hT; rcases List.mem_map.mp hT with ⟨r, hr, rfl⟩; exact hLimR hallLim r hr
  · unfold MeshProblem2D.domain Tri2DRat.domainSet MeshProblem2D.coarseTris
    exact Tri2DRat.integrableOn_listUnionSet_iff.mpr fun T hT => by
      rcases List.mem_map.mp hT with ⟨r, hr, rfl⟩; exact hIntR r hr
  · unfold MeshProblem2D.domain Tri2DRat.domainSet MeshProblem2D.coarseTris
    rw [Tri2DRat.setIntegral_listUnionSet_of_pairwise hpwC' (fun T hT => by
      rcases List.mem_map.mp hT with ⟨r, hr, rfl⟩; exact hIntR r hr), List.map_map]
    exact hUvalR
  · unfold MeshProblem2D.deadWork meshKinTotalDeadWorkQ
    have hblk : (∫ z in p.domain, dot2 (p.bodyDead z) (v.val z)) = (meshKinBodyDeadWorkQ p.regions kt.fineGroups : ℝ) := by
      change (∫ z in Tri2DRat.listUnionSet (p.regions.map CoarseRegion2D.tri), dot2 (p.bodyDead z) (v.val z)) = _
      rw [Tri2DRat.setIntegral_listUnionSet_of_pairwise hpwC' (fun T hT => by
        rcases List.mem_map.mp hT with ⟨r, hr, rfl⟩
        have hsub : r.tri.toGeom.set ⊆ p.domain := Tri2DRat.subset_listUnionSet (List.mem_map.mpr ⟨r, hr, rfl⟩)
        have hcont : ContinuousOn (fun z => dot2 ((r.bodyDead.1 : ℝ), (r.bodyDead.2 : ℝ)) (v.val z)) r.tri.toGeom.set :=
          (continuousOn_const.mul (continuous_fst.comp_continuousOn (v.cont.mono hsub))).add
          (continuousOn_const.mul (continuous_snd.comp_continuousOn (v.cont.mono hsub)))
        exact (hcont.integrableOn_compact r.tri.toGeom.isCompact_set).congr_fun_ae (by
          filter_upwards [MeshProblem2D.evalRegionBodyDead_ae hpwC hr] with z hz
          unfold MeshProblem2D.bodyDead; rw [hz])), List.map_map]
      exact hDeadR
    rw [hblk, hDeadB]; push_cast; ring
  · unfold MeshProblem2D.liveWork meshKinTotalLiveWorkQ
    have hblk : (∫ z in p.domain, dot2 (p.bodyLive z) (v.val z)) = (meshKinBodyLiveWorkQ p.regions kt.fineGroups : ℝ) := by
      change (∫ z in Tri2DRat.listUnionSet (p.regions.map CoarseRegion2D.tri), dot2 (p.bodyLive z) (v.val z)) = _
      rw [Tri2DRat.setIntegral_listUnionSet_of_pairwise hpwC' (fun T hT => by
        rcases List.mem_map.mp hT with ⟨r, hr, rfl⟩
        have hsub : r.tri.toGeom.set ⊆ p.domain := Tri2DRat.subset_listUnionSet (List.mem_map.mpr ⟨r, hr, rfl⟩)
        have hcont : ContinuousOn (fun z => dot2 ((r.bodyLive.1 : ℝ), (r.bodyLive.2 : ℝ)) (v.val z)) r.tri.toGeom.set :=
          (continuousOn_const.mul (continuous_fst.comp_continuousOn (v.cont.mono hsub))).add
          (continuousOn_const.mul (continuous_snd.comp_continuousOn (v.cont.mono hsub)))
        exact (hcont.integrableOn_compact r.tri.toGeom.isCompact_set).congr_fun_ae (by
          filter_upwards [MeshProblem2D.evalRegionBodyLive_ae hpwC hr] with z hz
          unfold MeshProblem2D.bodyLive; rw [hz])), List.map_map]
      exact hLiveR
    rw [hblk, hLiveB]; push_cast; ring

/-! ### Crown-Jewel Theorem 1: Unstructured Two-Sided Unrestricted-Continuum Limit Capacity -/

/-- **Unstructured Two-Sided Limit Analysis Soundness (`checkMeshLimit_sound`):**
With **SOLE** hypothesis `ok : checkMeshLimit p c = some (lo, hi)` (covering arbitrary 2D polygons,
per-component rollers, and all zero-compliance laws: box plasticity, Heyman rigid no-tension masonry,
plane-stress & plane-strain von Mises, and Mohr–Coulomb):
1. There exists a continuum stress field `s : ℝ × ℝ → Sym2` on `p.domain` with `s(z) ∈ K(z)` a.e.
   and `p.StaticEquil (lo : ℝ) s`, AND
2. For every continuum stress field `s : ℝ × ℝ → Sym2` with `s(z) ∈ K(z)` a.e. and
   `p.StaticEquil lam s`, `lam ≤ (hi : ℝ)`. -/
theorem checkMeshLimit_sound
    (p : MeshProblem2D) (c : MeshLimitCert2D) (lo hi : ℚ)
    (ok : checkMeshLimit p c = some (lo, hi)) :
    (∃ s : ℝ × ℝ → Sym2,
      (∀ᵐ z ∂(volume.restrict p.domain), s z ∈ (p.lawAt z).K) ∧
      p.StaticEquil (lo : ℝ) s) ∧
    (∀ (lam : ℝ) (s : ℝ × ℝ → Sym2),
      (∀ᵐ z ∂(volume.restrict p.domain), s z ∈ (p.lawAt z).K) →
      p.StaticEquil lam s → lam ≤ (hi : ℝ)) := by
  unfold checkMeshLimit at ok
  dsimp only at ok
  split_ifs at ok with hchk hL1
  · simp only [Option.some.injEq, Prod.mk.injEq] at ok
    rcases ok with ⟨rfl, rfl⟩
    simp only [Bool.and_eq_true] at hchk
    rcases hchk with ⟨⟨⟨⟨hpv, hallLim⟩, _⟩, hst⟩, hkt⟩
    rcases checkMeshStress_sound p c.stress c.lamL hpv hst with ⟨hsMem, _, _, hsEquil, _⟩
    rcases checkMeshKin_sound p c.kin true hpv hkt with
      ⟨v, U_v, _, hkLim, hUint, hUval, hDead, hLive, hHom, _⟩
    have hvHom : p.HomogeneousDirichlet v := hHom rfl
    have hL1R : (0 : ℝ) < (meshKinTotalLiveWorkQ p c.kin : ℝ) := by exact_mod_cast hL1
    refine ⟨⟨evalMeshStress c.stress.fineGroups.flatten, hsMem, hsEquil⟩, ?_⟩
    intro lam s hsK hsEq
    rcases hsEq v hvHom with ⟨hint_s, hvw_s⟩
    have hae : ∀ᵐ z ∂(volume.restrict p.domain), Sym2.frob (s z) (v.strain z) ≤ U_v z := by
      filter_upwards [hsK, hkLim hallLim] with z hsz hsupz
      exact hsupz (s z) hsz
    have hmono : (∫ z in p.domain, Sym2.frob (s z) (v.strain z)) ≤ ∫ z in p.domain, U_v z :=
      integral_mono_ae hint_s hUint hae
    rw [hvw_s, hDead, hLive, hUval] at hmono
    have hdiv : lam ≤ ((meshKinUpperEnergyQ p.regions c.kin.fineGroups : ℝ) -
        (meshKinTotalDeadWorkQ p c.kin : ℝ)) / (meshKinTotalLiveWorkQ p c.kin : ℝ) :=
      (le_div_iff₀ hL1R).2 (by linarith)
    simpa only [Rat.cast_div, Rat.cast_sub] using hdiv

/-- **Unstructured Two-Sided Equilibrium Capacity Bracket (`checkMeshLimit_capacity`):**
With **SOLE** hypothesis `ok : checkMeshLimit p c = some (lo, hi)`:
proves both nonemptiness and boundedness above of `p.staticCapacitySet` and
`(lo : ℝ) ≤ sSup p.staticCapacitySet ∧ sSup p.staticCapacitySet ≤ (hi : ℝ)`. -/
theorem checkMeshLimit_capacity
    (p : MeshProblem2D) (c : MeshLimitCert2D) (lo hi : ℚ)
    (ok : checkMeshLimit p c = some (lo, hi)) :
    (lo : ℝ) ≤ sSup p.staticCapacitySet ∧ sSup p.staticCapacitySet ≤ (hi : ℝ) := by
  rcases checkMeshLimit_sound p c lo hi ok with ⟨⟨s0, hs0K, hs0Eq⟩, hub⟩
  have hmem : (lo : ℝ) ∈ p.staticCapacitySet := ⟨s0, hs0K, hs0Eq⟩
  have hne : p.staticCapacitySet.Nonempty := ⟨(lo : ℝ), hmem⟩
  have hbdd : BddAbove p.staticCapacitySet :=
    ⟨(hi : ℝ), fun lam ⟨s, hsK, hsEq⟩ => hub lam s hsK hsEq⟩
  exact ⟨le_csSup hbdd hmem, csSup_le hne fun lam ⟨s, hsK, hsEq⟩ => hub lam s hsK hsEq⟩

/-! ### Crown-Jewel Theorem 2: Unstructured Heterogeneous Continuum Energy Bracket -/

/-- **Unstructured Unified Continuum Energy Soundness (`checkMeshEnergy_sound`):**
With **SOLE** hypothesis `ok : checkMeshEnergy p c = some (lo, hi)` (covering arbitrary 2D
polygonal domains, per-component rollers, and heterogeneous multi-material mixes of all 7 laws
at dead load `λ = 0`):
1. For every admissible `w : PiecewiseC1Field p.domain` satisfying `p.SatisfiesDirichlet w` with
   integrable upper density `W_w ≥ W(ε(w))` a.e.:
   `(lo : ℝ) ≤ (∫ z in p.domain, W_w z) - p.deadWork w`, AND
2. There exists an admissible `v : PiecewiseC1Field p.domain` and integrable `U_v ≥ W(ε(v))` a.e.
   with `(∫ z in p.domain, U_v z) - p.deadWork v = (hi : ℝ)` (so `Π(v) ≤ hi`). -/
theorem checkMeshEnergy_sound
    (p : MeshProblem2D) (c : MeshEnergyCert2D) (lo hi : ℚ)
    (ok : checkMeshEnergy p c = some (lo, hi)) :
    (∀ (w : PiecewiseC1Field p.domain) (W_w : ℝ × ℝ → ℝ),
      p.SatisfiesDirichlet w →
      IntegrableOn W_w p.domain volume →
      (∀ᵐ z ∂(volume.restrict p.domain),
        (p.lawAt z).primalDensityEReal (w.strain z) ≤ (W_w z : EReal)) →
      (lo : ℝ) ≤ (∫ z in p.domain, W_w z) - p.deadWork w) ∧
    (∃ (v : PiecewiseC1Field p.domain) (U_v : ℝ × ℝ → ℝ),
      p.SatisfiesDirichlet v ∧
      IntegrableOn U_v p.domain volume ∧
      (∀ᵐ z ∂(volume.restrict p.domain),
        (p.lawAt z).primalDensityEReal (v.strain z) ≤ (U_v z : EReal)) ∧
      (∫ z in p.domain, U_v z) - p.deadWork v = (hi : ℝ)) := by
  unfold checkMeshEnergy at ok
  dsimp only at ok
  split_ifs at ok with hchk
  · simp only [Option.some.injEq, Prod.mk.injEq] at ok
    rcases ok with ⟨rfl, rfl⟩
    simp only [Bool.and_eq_true] at hchk
    rcases hchk with ⟨⟨⟨hpv, _⟩, hst⟩, hkt⟩
    rcases checkMeshStress_sound p c.stress 0 hpv hst with ⟨hsMem, hDualInt, hDualVal, _, hsDir⟩
    rcases checkMeshKin_sound p c.kin false hpv hkt with
      ⟨v, U_v, hPrimal, _, hUint, hUval, hDead, _, _, hSat⟩
    constructor
    · intro w W_w hwD hW_int hW_ge
      rcases hsDir rfl w hwD with ⟨hpair_int, hvw_w⟩
      have hbr := unified_continuum_energy_bracket p.domain p.lawAt
        (evalMeshStress c.stress.fineGroups.flatten) hsMem hDualInt
        (meshStressDirWorkQ p.bdrySegs c.stress.bdrySubGroups : ℝ)
        w.strain W_w (p.deadWork w) hvw_w hW_ge hW_int hpair_int
      rw [hDualVal] at hbr
      simpa only [Rat.cast_sub] using hbr
    · refine ⟨v, U_v, hSat rfl, hUint, hPrimal, ?_⟩
      rw [hUval, hDead]
      simp only [Rat.cast_sub]

/-- Direct corollary: whenever `checkMeshEnergy p c = some (lo, hi)`, `lo ≤ hi`. -/
theorem checkMeshEnergy_le
    (p : MeshProblem2D) (c : MeshEnergyCert2D) (lo hi : ℚ)
    (ok : checkMeshEnergy p c = some (lo, hi)) :
    (lo : ℝ) ≤ (hi : ℝ) := by
  rcases checkMeshEnergy_sound p c lo hi ok with ⟨hlb, v, U_v, hvD, hUi, hUg, hP⟩
  linarith [hlb v U_v hvD hUi hUg, hP]

end UnifiedContinuum
