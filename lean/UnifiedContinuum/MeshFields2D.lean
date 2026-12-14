import UnifiedContinuum.MeshDomain2D

/-!
# Unstructured 2D Simplicial Fields, Mated-Edge Virtual Work, & Nodal `P₁` Continuity (`MeshFields2D`)

This module builds the field layer on top of arbitrary polygonal domains (`MeshDomain2D`) and
arbitrary-triangle virtual work (`TriangleRefinement`):

1. **General Oriented Segment Primitives (`segParamR`, `segNormalQ`, `segAffMulScalarQ`):**
   Exact square-root-free boundary quadrature along any directed rational segment `(p, q)` at
   arbitrary angle (vertical, horizontal, or inclined arch/polygon edges).
2. **Half-Edge Flux Cancellation & `O(N log N)` Permutation Partition (`HalfEdgeFlux`, `checkPerm`):**
   Uses Lean core's `List.mergeSort_perm` (3-line proof!) to partition all `3 N` triangle half-edges
   into opposite interior mated pairs (which cancel identically for every `v`) plus outer boundary
   sub-segments marching along each coarse polygon boundary edge.
3. **Global Unstructured Continuum Virtual Work (`MeshStress2D.virtual_work`):**
   Proves exact Bochner virtual work over any polygonal domain `Ω = domainSet coarse` against every
   mesh-independent `w : PiecewiseC1Field Ω`.
4. **General Unstructured `P₁` Continuity & `PiecewiseC1Field` (`checkCompatSorted`, `MeshKin2D.toField`):**
   Sweep-line 1D-segment compatibility on every touching pair proves pointwise agreement on
   `T1.set ∩ T2.set`, global `ContinuousOn` via finite closed-set pasting, and membership in
   `PiecewiseC1Field (domainSet coarse)`.
-/

namespace UnifiedContinuum

open MeasureTheory Set Filter
open scoped Topology Interval
open GeomTri2D (PiecewiseC1Field)

/-! ## 1. Oriented Segment Parameterization, Outward Normal, & Exact 1D Quadrature -/

/-- Exact rational point `(1 - t) p + t q` along segment `p → q`. -/
def segParamQ (p q : ℚ × ℚ) (t : ℚ) : ℚ × ℚ :=
  ((1 - t) * p.1 + t * q.1, (1 - t) * p.2 + t * q.2)

/-- Real point `(1 - t) p + t q` along segment `p → q`. -/
def segParamR (p q : ℝ × ℝ) (t : ℝ) : ℝ × ℝ :=
  ((1 - t) * p.1 + t * q.1, (1 - t) * p.2 + t * q.2)

lemma segParamR_cast (p q : ℚ × ℚ) (t : ℚ) :
    segParamR ((p.1 : ℝ), (p.2 : ℝ)) ((q.1 : ℝ), (q.2 : ℝ)) (t : ℝ) =
      (((segParamQ p q t).1 : ℝ), ((segParamQ p q t).2 : ℝ)) := by
  ext <;> (simp only [segParamR, segParamQ]; push_cast; ring)

/-- Outward normal scaled by segment length `‖q - p‖` (square-root-free, matching `GeomTri2D.edgeNormal`). -/
def segNormalQ (p q : ℚ × ℚ) : ℚ × ℚ := (q.2 - p.2, p.1 - q.1)
def segNormalR (p q : ℝ × ℝ) : ℝ × ℝ := (q.2 - p.2, p.1 - q.1)

lemma segNormalR_cast (p q : ℚ × ℚ) :
    segNormalR ((p.1 : ℝ), (p.2 : ℝ)) ((q.1 : ℝ), (q.2 : ℝ)) =
      (((segNormalQ p q).1 : ℝ), ((segNormalQ p q).2 : ℝ)) := by
  ext <;> (simp only [segNormalR, segNormalQ]; push_cast; ring)

/-- Exact rational integral `∫_0^1 f(γ(t)) * g(γ(t)) dt` for two affine scalar fields along `p → q`. -/
def segAffMulScalarQ (p q : ℚ × ℚ) (f g : AffScalarRat) : ℚ :=
  let f0 := f.evalQ p
  let f1 := f.evalQ q
  let g0 := g.evalQ p
  let g1 := g.evalQ q
  (2 * f0 * g0 + f0 * g1 + f1 * g0 + 2 * f1 * g1) / 6

lemma AffScalarRat.evalR_segParam (f : AffScalarRat) (p q : ℚ × ℚ) (t : ℝ) :
    f.evalR (segParamR ((p.1 : ℝ), (p.2 : ℝ)) ((q.1 : ℝ), (q.2 : ℝ)) t) =
      (1 - t) * (f.evalQ p : ℝ) + t * (f.evalQ q : ℝ) := by
  unfold AffScalarRat.evalR AffScalarRat.evalQ segParamR
  push_cast
  ring

/-- Soundness of `segAffMulScalarQ`: equals the exact `intervalIntegral` over `t ∈ [0, 1]`. -/
theorem segAffMulScalarQ_eq_interval (p q : ℚ × ℚ) (f g : AffScalarRat) :
    (segAffMulScalarQ p q f g : ℝ) =
      ∫ t in (0 : ℝ)..1,
        f.evalR (segParamR ((p.1 : ℝ), (p.2 : ℝ)) ((q.1 : ℝ), (q.2 : ℝ)) t) *
        g.evalR (segParamR ((p.1 : ℝ), (p.2 : ℝ)) ((q.1 : ℝ), (q.2 : ℝ)) t) := by
  let a0 : ℝ := (f.evalQ p : ℝ)
  let a1 : ℝ := (f.evalQ q : ℝ)
  let b0 : ℝ := (g.evalQ p : ℝ)
  let b1 : ℝ := (g.evalQ q : ℝ)
  have hfn : (fun t : ℝ =>
      f.evalR (segParamR ((p.1 : ℝ), (p.2 : ℝ)) ((q.1 : ℝ), (q.2 : ℝ)) t) *
      g.evalR (segParamR ((p.1 : ℝ), (p.2 : ℝ)) ((q.1 : ℝ), (q.2 : ℝ)) t)) =
      fun t => a0 * b0 + (a1 * b0 + a0 * b1 - 2 * a0 * b0) * t +
        (a1 - a0) * (b1 - b0) * t ^ 2 := by
    ext t
    rw [f.evalR_segParam, g.evalR_segParam]
    dsimp only [a0, a1, b0, b1]
    ring
  rw [hfn]
  have hi0 : IntervalIntegrable (fun _ : ℝ => a0 * b0) volume 0 1 := intervalIntegrable_const
  have hi1 : IntervalIntegrable (fun t : ℝ => (a1 * b0 + a0 * b1 - 2 * a0 * b0) * t) volume 0 1 :=
    (continuous_const.mul continuous_id).intervalIntegrable 0 1
  have hi2 : IntervalIntegrable (fun t : ℝ => (a1 - a0) * (b1 - b0) * t ^ 2) volume 0 1 :=
    (continuous_const.mul (continuous_pow 2)).intervalIntegrable 0 1
  rw [intervalIntegral.integral_add (hi0.add hi1) hi2,
      intervalIntegral.integral_add hi0 hi1,
      intervalIntegral.integral_const,
      intervalIntegral.integral_const_mul,
      intervalIntegral.integral_const_mul,
      integral_id, integral_pow]
  norm_num
  unfold segAffMulScalarQ
  dsimp only [a0, a1, b0, b1]
  push_cast
  ring

/-- Exact rational integral `∫_0^1 dot2 (f(γ(t))) (g(γ(t))) dt` along `p → q`. -/
def segAffDotQ (p q : ℚ × ℚ) (f g : AffVecRat) : ℚ :=
  segAffMulScalarQ p q f.vx g.vx + segAffMulScalarQ p q f.vy g.vy

theorem segAffDotQ_eq_interval (p q : ℚ × ℚ) (f g : AffVecRat) :
    (segAffDotQ p q f g : ℝ) =
      ∫ t in (0 : ℝ)..1,
        dot2 (f.evalR (segParamR ((p.1 : ℝ), (p.2 : ℝ)) ((q.1 : ℝ), (q.2 : ℝ)) t))
             (g.evalR (segParamR ((p.1 : ℝ), (p.2 : ℝ)) ((q.1 : ℝ), (q.2 : ℝ)) t)) := by
  have hx := segAffMulScalarQ_eq_interval p q f.vx g.vx
  have hy := segAffMulScalarQ_eq_interval p q f.vy g.vy
  have hic : ∀ (a b : AffScalarRat), IntervalIntegrable
      (fun t => a.evalR (segParamR ((p.1 : ℝ), (p.2 : ℝ)) ((q.1 : ℝ), (q.2 : ℝ)) t) *
        b.evalR (segParamR ((p.1 : ℝ), (p.2 : ℝ)) ((q.1 : ℝ), (q.2 : ℝ)) t)) volume 0 1 := by
    intro a b
    have hcont : Continuous (fun t : ℝ =>
        a.evalR (segParamR ((p.1 : ℝ), (p.2 : ℝ)) ((q.1 : ℝ), (q.2 : ℝ)) t) *
        b.evalR (segParamR ((p.1 : ℝ), (p.2 : ℝ)) ((q.1 : ℝ), (q.2 : ℝ)) t)) := by
      have hγ : Continuous (segParamR ((p.1 : ℝ), (p.2 : ℝ)) ((q.1 : ℝ), (q.2 : ℝ))) := by
        unfold segParamR; fun_prop
      exact (a.contDiff.continuous.comp hγ).mul (b.contDiff.continuous.comp hγ)
    exact hcont.intervalIntegrable 0 1
  unfold segAffDotQ
  push_cast
  rw [hx, hy, ← intervalIntegral.integral_add (hic f.vx g.vx) (hic f.vy g.vy)]
  rfl

/-- Exact affine scalar linear combination `a * s1 + b * s2`. -/
def AffScalarRat.linComb (c1 : ℚ) (s1 : AffScalarRat) (c2 : ℚ) (s2 : AffScalarRat) : AffScalarRat :=
  ⟨c1 * s1.c0 + c2 * s2.c0, c1 * s1.cx + c2 * s2.cx, c1 * s1.cy + c2 * s2.cy⟩

lemma AffScalarRat.linComb_evalR (c1 : ℚ) (s1 : AffScalarRat) (c2 : ℚ) (s2 : AffScalarRat) (z : ℝ × ℝ) :
    (AffScalarRat.linComb c1 s1 c2 s2).evalR z = (c1 : ℝ) * s1.evalR z + (c2 : ℝ) * s2.evalR z := by
  unfold linComb evalR; push_cast; ring

/-- Exact affine traction vector `z ↦ (σ z).mulVec ν` for constant rational normal `ν`. -/
def AffSym2Rat.tractMulVec (σ : AffSym2Rat) (ν : ℚ × ℚ) : AffVecRat :=
  ⟨AffScalarRat.linComb ν.1 σ.sxx ν.2 σ.sxy, AffScalarRat.linComb ν.1 σ.sxy ν.2 σ.syy⟩

lemma AffSym2Rat.tractMulVec_evalR (σ : AffSym2Rat) (ν : ℚ × ℚ) (z : ℝ × ℝ) :
    (σ.tractMulVec ν).evalR z = (σ.evalR z).mulVec ((ν.1 : ℝ), (ν.2 : ℝ)) := by
  ext <;> simp [tractMulVec, AffVecRat.evalR, AffScalarRat.linComb_evalR, AffSym2Rat.evalR, Sym2.mulVec] <;> ring

lemma AffSym2Rat.tractMulVec_evalQ (σ : AffSym2Rat) (ν : ℚ × ℚ) (p : ℚ × ℚ) :
    ((σ.tractMulVec ν).evalQ p).1 = (σ.evalQ p).xx * ν.1 + (σ.evalQ p).xy * ν.2 ∧
    ((σ.tractMulVec ν).evalQ p).2 = (σ.evalQ p).xy * ν.1 + (σ.evalQ p).yy * ν.2 := by
  constructor <;> (simp [tractMulVec, AffVecRat.evalQ, AffScalarRat.linComb, AffScalarRat.evalQ, AffSym2Rat.evalQ]; ring)

lemma AffVecRat.evalR_cast_pt (v : AffVecRat) (p : ℚ × ℚ) :
    v.evalR ((p.1 : ℝ), (p.2 : ℝ)) = (((v.evalQ p).1 : ℝ), ((v.evalQ p).2 : ℝ)) :=
  v.evalR_coe p

lemma AffScalarRat.evalR_cast_pt (s : AffScalarRat) (p : ℚ × ℚ) :
    s.evalR ((p.1 : ℝ), (p.2 : ℝ)) = (s.evalQ p : ℝ) :=
  s.evalR_coe p

/-- Construct the unique affine scalar field taking rational values `(u0, u1, u2)` at the
3 vertices of a positively oriented triangle `T`. -/
def AffScalarRat.ofTriVerts (T : Tri2DRat) (u0 u1 u2 : ℚ) : AffScalarRat :=
  let d := T.det2Q
  let dx1 := T.v1.1 - T.v0.1
  let dy1 := T.v1.2 - T.v0.2
  let dx2 := T.v2.1 - T.v0.1
  let dy2 := T.v2.2 - T.v0.2
  let du1 := u1 - u0
  let du2 := u2 - u0
  let cx := (du1 * dy2 - du2 * dy1) / d
  let cy := (dx1 * du2 - dx2 * du1) / d
  let c0 := u0 - cx * T.v0.1 - cy * T.v0.2
  ⟨c0, cx, cy⟩

/-- Construct the unique affine 2D vector field taking nodal values `(u0, u1, u2)` at the
3 vertices of a positively oriented triangle `T`. -/
def AffVecRat.ofTriVerts (T : Tri2DRat) (u0 u1 u2 : ℚ × ℚ) : AffVecRat :=
  ⟨AffScalarRat.ofTriVerts T u0.1 u1.1 u2.1, AffScalarRat.ofTriVerts T u0.2 u1.2 u2.2⟩

/-! ## 2. Kernel-Reducible `O(N log N)` Permutation Verification & Half-Edge Flux Cancellation -/

/-- Exact total lexicographical order on `List ℚ`. -/
def lexListQ : List ℚ → List ℚ → Bool
  | [], _ => true
  | _ :: _, [] => false
  | a :: as, b :: bs => if a < b then true else if a == b then lexListQ as bs else false

/-- Structurally recursive inner merge helper (`O(|a::as| + |bs|)`). -/
def mergeByStep {α : Type*} (le : α → α → Bool) (a : α) (as : List α)
    (mergeTail : List α → List α) : List α → List α
  | [] => a :: as
  | b :: bs => if le a b then a :: mergeTail (b :: bs) else b :: mergeByStep le a as mergeTail bs

/-- Structurally recursive sorted-list merge (`O(|xs| + |ys|)`). -/
def mergeBy {α : Type*} (le : α → α → Bool) : List α → List α → List α
  | [], ys => ys
  | a :: as, ys => mergeByStep le a as (mergeBy le as) ys

/-- One bottom-up pairwise merge pass (halves the number of sorted runs). -/
def mergePairs {α : Type*} (le : α → α → Bool) : List (List α) → List (List α)
  | [] => []
  | [a] => [a]
  | a :: b :: rest => mergeBy le a b :: mergePairs le rest

/-- Fuel-bounded bottom-up merge sort (`O(N log N)`, 100% structurally recursive & kernel-reducible!). -/
def mergeAllFuel {α : Type*} (le : α → α → Bool) : Nat → List (List α) → List α
  | 0, runs => runs.flatten
  | _ + 1, [] => []
  | _ + 1, [a] => a
  | fuel + 1, runs => mergeAllFuel le fuel (mergePairs le runs)

/-- Kernel-reducible `O(N log N)` bottom-up merge sort. -/
def fastSort {α : Type*} (le : α → α → Bool) (l : List α) : List α :=
  mergeAllFuel le l.length (l.map fun x => [x])

private lemma mergeByStep_perm {α : Type*} (le : α → α → Bool) (a : α) (as : List α)
    (mergeTail : List α → List α) (hmt : ∀ ys, (mergeTail ys).Perm (as ++ ys)) (bs : List α) :
    (mergeByStep le a as mergeTail bs).Perm (a :: (as ++ bs)) := by
  induction bs with
  | nil => simp [mergeByStep]
  | cons b bs ih =>
    unfold mergeByStep
    split_ifs
    · exact List.Perm.cons a (hmt (b :: bs))
    · exact (List.Perm.cons b ih).trans <|
        (List.Perm.swap a b (as ++ bs)).trans <|
        List.Perm.cons a (List.perm_middle.symm)

private lemma mergeBy_perm {α : Type*} (le : α → α → Bool) (xs ys : List α) :
    (mergeBy le xs ys).Perm (xs ++ ys) := by
  induction xs generalizing ys with
  | nil => simp [mergeBy]
  | cons a as ih => exact mergeByStep_perm le a as (mergeBy le as) ih ys

private lemma mergePairs_perm {α : Type*} (le : α → α → Bool) (runs : List (List α)) :
    (mergePairs le runs).flatten.Perm runs.flatten := by
  match runs with
  | [] => simp [mergePairs]
  | [a] => simp [mergePairs]
  | a :: b :: rest =>
    simp only [mergePairs, List.flatten_cons, ← List.append_assoc]
    exact (mergeBy_perm le a b).append (mergePairs_perm le rest)

private lemma mergeAllFuel_perm {α : Type*} (le : α → α → Bool) (fuel : Nat) (runs : List (List α)) :
    (mergeAllFuel le fuel runs).Perm runs.flatten := by
  induction fuel generalizing runs with
  | zero => exact List.Perm.refl _
  | succ k ih =>
    cases runs with
    | nil => simp [mergeAllFuel]
    | cons a rest =>
      cases rest with
      | nil => simp [mergeAllFuel]
      | cons b tl =>
        exact (ih (mergePairs le (a :: b :: tl))).trans (mergePairs_perm le (a :: b :: tl))

private lemma flatten_map_singleton {α : Type*} (l : List α) :
    (l.map fun x => [x]).flatten = l := by
  induction l with
  | nil => rfl
  | cons a as ih => simp [List.map_cons, List.flatten_cons, ih]

theorem fastSort_perm {α : Type*} (le : α → α → Bool) (l : List α) :
    (fastSort le l).Perm l := by
  simpa [fastSort, flatten_map_singleton] using mergeAllFuel_perm le l.length (l.map fun x => [x])

/-- Exact kernel-reducible `O(N log N)` list-permutation checker. -/
def checkPerm {α : Type*} [BEq α] (le : α → α → Bool) (l1 l2 : List α) : Bool :=
  fastSort le l1 == fastSort le l2

theorem checkPerm_sound {α : Type*} [BEq α] [LawfulBEq α] {le : α → α → Bool} {l1 l2 : List α}
    (h : checkPerm le l1 l2 = true) : l1.Perm l2 := by
  have heq : fastSort le l1 = fastSort le l2 := beq_iff_eq.mp h
  exact (fastSort_perm le l1).symm.trans (heq ▸ fastSort_perm le l2)

/-- A directed triangle half-edge `(p → q)` carrying an affine stress `σ`. -/
structure HalfEdgeFlux where
  p : ℚ × ℚ
  q : ℚ × ℚ
  σ : AffSym2Rat
  deriving DecidableEq, Repr

namespace HalfEdgeFlux

/-- Total lexicographic ordering key on `HalfEdgeFlux` for `fastSort`. -/
def key (h : HalfEdgeFlux) : List ℚ :=
  [h.p.1, h.p.2, h.q.1, h.q.2,
   h.σ.sxx.c0, h.σ.sxx.cx, h.σ.sxx.cy,
   h.σ.syy.c0, h.σ.syy.cx, h.σ.syy.cy,
   h.σ.sxy.c0, h.σ.sxy.cx, h.σ.sxy.cy]

def le (a b : HalfEdgeFlux) : Bool := lexListQ a.key b.key

/-- Scaled affine traction vector `z ↦ (σ z).mulVec (segNormalQ p q)` along the half-edge. -/
def tractVec (h : HalfEdgeFlux) : AffVecRat :=
  h.σ.tractMulVec (segNormalQ h.p h.q)

/-- Exact real boundary flux `∫_0^1 dot2 ((σ(γ(t))).mulVec (v(γ(t)))) (segNormalR p q) dt`. -/
noncomputable def flux (h : HalfEdgeFlux) (v : ℝ × ℝ → ℝ × ℝ) : ℝ :=
  ∫ t in (0 : ℝ)..1,
    dot2 ((h.σ.evalR (segParamR ((h.p.1 : ℝ), (h.p.2 : ℝ)) ((h.q.1 : ℝ), (h.q.2 : ℝ)) t)).mulVec
          (v (segParamR ((h.p.1 : ℝ), (h.p.2 : ℝ)) ((h.q.1 : ℝ), (h.q.2 : ℝ)) t)))
         (segNormalR ((h.p.1 : ℝ), (h.p.2 : ℝ)) ((h.q.1 : ℝ), (h.q.2 : ℝ)))

lemma flux_eq_tractVec (h : HalfEdgeFlux) (v : ℝ × ℝ → ℝ × ℝ) :
    h.flux v = ∫ t in (0 : ℝ)..1,
      dot2 (h.tractVec.evalR (segParamR ((h.p.1 : ℝ), (h.p.2 : ℝ)) ((h.q.1 : ℝ), (h.q.2 : ℝ)) t))
           (v (segParamR ((h.p.1 : ℝ), (h.p.2 : ℝ)) ((h.q.1 : ℝ), (h.q.2 : ℝ)) t)) := by
  unfold flux tractVec
  congr 1; ext t
  rw [AffSym2Rat.tractMulVec_evalR, ← segNormalR_cast]
  unfold Sym2.mulVec dot2; ring

/-- Exact rational check that two opposite interior half-edges `(h1, h2)` cancel identically. -/
def checkMatedPair (h1 h2 : HalfEdgeFlux) : Bool :=
  decide (h1.p = h2.q) && decide (h1.q = h2.p) &&
  decide ((h1.tractVec.evalQ h1.p).1 + (h2.tractVec.evalQ h1.p).1 = 0) &&
  decide ((h1.tractVec.evalQ h1.p).2 + (h2.tractVec.evalQ h1.p).2 = 0) &&
  decide ((h1.tractVec.evalQ h1.q).1 + (h2.tractVec.evalQ h1.q).1 = 0) &&
  decide ((h1.tractVec.evalQ h1.q).2 + (h2.tractVec.evalQ h1.q).2 = 0)

/-- **General-Orientation Mated-Edge Cancellation Theorem (`checkMatedPair_cancel`):**
For ANY `v : ℝ × ℝ → ℝ × ℝ` and ANY opposite edge orientation, `h1.flux v + h2.flux v = 0`! -/
theorem checkMatedPair_cancel {h1 h2 : HalfEdgeFlux} (hchk : checkMatedPair h1 h2 = true)
    (v : ℝ × ℝ → ℝ × ℝ) :
    h1.flux v + h2.flux v = 0 := by
  simp only [checkMatedPair, Bool.and_eq_true, decide_eq_true_eq] at hchk
  rcases hchk with ⟨⟨⟨⟨⟨hpq, hqp⟩, hx0⟩, hy0⟩, hx1⟩, hy1⟩
  rw [flux_eq_tractVec h1, flux_eq_tractVec h2]
  have hchg := intervalIntegral.integral_comp_sub_left
    (f := fun t =>
      dot2 (h2.tractVec.evalR (segParamR ((h2.p.1 : ℝ), (h2.p.2 : ℝ)) ((h2.q.1 : ℝ), (h2.q.2 : ℝ)) t))
           (v (segParamR ((h2.p.1 : ℝ), (h2.p.2 : ℝ)) ((h2.q.1 : ℝ), (h2.q.2 : ℝ)) t)))
    (a := (0 : ℝ)) (b := 1) 1
  simp only [sub_self, sub_zero] at hchg
  rw [← hchg]
  have hneg : ∀ t ∈ uIcc (0 : ℝ) 1,
      dot2 (h2.tractVec.evalR (segParamR ((h2.p.1 : ℝ), (h2.p.2 : ℝ)) ((h2.q.1 : ℝ), (h2.q.2 : ℝ)) (1 - t)))
           (v (segParamR ((h2.p.1 : ℝ), (h2.p.2 : ℝ)) ((h2.q.1 : ℝ), (h2.q.2 : ℝ)) (1 - t))) =
      -dot2 (h1.tractVec.evalR (segParamR ((h1.p.1 : ℝ), (h1.p.2 : ℝ)) ((h1.q.1 : ℝ), (h1.q.2 : ℝ)) t))
            (v (segParamR ((h1.p.1 : ℝ), (h1.p.2 : ℝ)) ((h1.q.1 : ℝ), (h1.q.2 : ℝ)) t)) := by
    intro t _
    have hpt : segParamR ((h2.p.1 : ℝ), (h2.p.2 : ℝ)) ((h2.q.1 : ℝ), (h2.q.2 : ℝ)) (1 - t) =
        segParamR ((h1.p.1 : ℝ), (h1.p.2 : ℝ)) ((h1.q.1 : ℝ), (h1.q.2 : ℝ)) t := by
      rw [← hpq, ← hqp]
      ext <;> (simp only [segParamR]; ring)
    rw [hpt]
    have hx_sum : h1.tractVec.vx.evalR (segParamR ((h1.p.1 : ℝ), (h1.p.2 : ℝ)) ((h1.q.1 : ℝ), (h1.q.2 : ℝ)) t) +
        h2.tractVec.vx.evalR (segParamR ((h1.p.1 : ℝ), (h1.p.2 : ℝ)) ((h1.q.1 : ℝ), (h1.q.2 : ℝ)) t) = 0 := by
      rw [h1.tractVec.vx.evalR_segParam h1.p h1.q t, h2.tractVec.vx.evalR_segParam h1.p h1.q t]
      have hx0R : (h1.tractVec.vx.evalQ h1.p : ℝ) + (h2.tractVec.vx.evalQ h1.p : ℝ) = 0 := by
        exact_mod_cast hx0
      have hx1R : (h1.tractVec.vx.evalQ h1.q : ℝ) + (h2.tractVec.vx.evalQ h1.q : ℝ) = 0 := by
        exact_mod_cast hx1
      have hfac : (1 - t) * (h1.tractVec.vx.evalQ h1.p : ℝ) + t * (h1.tractVec.vx.evalQ h1.q : ℝ) +
          ((1 - t) * (h2.tractVec.vx.evalQ h1.p : ℝ) + t * (h2.tractVec.vx.evalQ h1.q : ℝ)) =
          (1 - t) * ((h1.tractVec.vx.evalQ h1.p : ℝ) + (h2.tractVec.vx.evalQ h1.p : ℝ)) +
          t * ((h1.tractVec.vx.evalQ h1.q : ℝ) + (h2.tractVec.vx.evalQ h1.q : ℝ)) := by ring
      rw [hfac, hx0R, hx1R]; ring
    have hy_sum : h1.tractVec.vy.evalR (segParamR ((h1.p.1 : ℝ), (h1.p.2 : ℝ)) ((h1.q.1 : ℝ), (h1.q.2 : ℝ)) t) +
        h2.tractVec.vy.evalR (segParamR ((h1.p.1 : ℝ), (h1.p.2 : ℝ)) ((h1.q.1 : ℝ), (h1.q.2 : ℝ)) t) = 0 := by
      rw [h1.tractVec.vy.evalR_segParam h1.p h1.q t, h2.tractVec.vy.evalR_segParam h1.p h1.q t]
      have hy0R : (h1.tractVec.vy.evalQ h1.p : ℝ) + (h2.tractVec.vy.evalQ h1.p : ℝ) = 0 := by
        exact_mod_cast hy0
      have hy1R : (h1.tractVec.vy.evalQ h1.q : ℝ) + (h2.tractVec.vy.evalQ h1.q : ℝ) = 0 := by
        exact_mod_cast hy1
      have hfac : (1 - t) * (h1.tractVec.vy.evalQ h1.p : ℝ) + t * (h1.tractVec.vy.evalQ h1.q : ℝ) +
          ((1 - t) * (h2.tractVec.vy.evalQ h1.p : ℝ) + t * (h2.tractVec.vy.evalQ h1.q : ℝ)) =
          (1 - t) * ((h1.tractVec.vy.evalQ h1.p : ℝ) + (h2.tractVec.vy.evalQ h1.p : ℝ)) +
          t * ((h1.tractVec.vy.evalQ h1.q : ℝ) + (h2.tractVec.vy.evalQ h1.q : ℝ)) := by ring
      rw [hfac, hy0R, hy1R]; ring
    have hx' : h2.tractVec.vx.evalR (segParamR ((h1.p.1 : ℝ), (h1.p.2 : ℝ)) ((h1.q.1 : ℝ), (h1.q.2 : ℝ)) t) =
        -h1.tractVec.vx.evalR (segParamR ((h1.p.1 : ℝ), (h1.p.2 : ℝ)) ((h1.q.1 : ℝ), (h1.q.2 : ℝ)) t) := by
      linarith [hx_sum]
    have hy' : h2.tractVec.vy.evalR (segParamR ((h1.p.1 : ℝ), (h1.p.2 : ℝ)) ((h1.q.1 : ℝ), (h1.q.2 : ℝ)) t) =
        -h1.tractVec.vy.evalR (segParamR ((h1.p.1 : ℝ), (h1.p.2 : ℝ)) ((h1.q.1 : ℝ), (h1.q.2 : ℝ)) t) := by
      linarith [hy_sum]
    unfold dot2 AffVecRat.evalR
    rw [hx', hy']; ring
  rw [intervalIntegral.integral_congr hneg, intervalIntegral.integral_neg, add_neg_cancel]

/-- The 3 oriented half-edges of a triangle `T` carrying affine stress `σ`. -/
def ofTri (T : Tri2DRat) (σ : AffSym2Rat) : List HalfEdgeFlux :=
  [⟨T.v1, T.v2, σ⟩, ⟨T.v2, T.v0, σ⟩, ⟨T.v0, T.v1, σ⟩]

lemma sum_flux_ofTri (T : Tri2DRat) (σ : AffSym2Rat) (v : ℝ × ℝ → ℝ × ℝ) :
    ((ofTri T σ).map (fun h => h.flux v)).sum =
      T.toGeom.bdryFlux (fun p => (σ.evalR p).mulVec (v p)) := by
  simp only [ofTri, List.map_cons, List.map_nil, List.sum_cons, List.sum_nil, add_zero,
    GeomTri2D.bdryFlux, GeomTri2D.edgeFlux, Fin.sum_univ_three, flux, segParamR, segNormalR,
    GeomTri2D.edgeParam, GeomTri2D.edgeNormal, Tri2DRat.toGeom]
  ring

end HalfEdgeFlux

/-! ## 3. Global Unstructured Stress Virtual Work (`MeshStressCell2D`) -/

/-- One triangle cell in an unstructured `P₁` stress mesh. -/
structure StressCell2D where
  tri : Tri2DRat
  σ : AffSym2Rat
  body : ℚ × ℚ
  deriving DecidableEq, Repr

/-- Exact equilibrium check `div σ + body = 0` on a cell. -/
def StressCell2D.checkEquil (c : StressCell2D) : Bool :=
  decide (c.σ.divQ.1 + c.body.1 = 0) && decide (c.σ.divQ.2 + c.body.2 = 0)

/-- All `3 N` half-edges emitted by a list of stress cells. -/
def allStressHalfEdges (cells : List StressCell2D) : List HalfEdgeFlux :=
  cells.flatMap fun c => HalfEdgeFlux.ofTri c.tri c.σ

/-- Piece-wise stress evaluation on the mesh (takes the first cell containing `z`). -/
noncomputable def evalMeshStress : List StressCell2D → ℝ × ℝ → Sym2
  | [], _ => Sym2.zero
  | c :: rest, z =>
      haveI := Classical.propDecidable
      if z ∈ c.tri.toGeom.set then c.σ.evalR z else evalMeshStress rest z

/-- Piece-wise body force evaluation on the mesh. -/
noncomputable def evalMeshBody : List StressCell2D → ℝ × ℝ → ℝ × ℝ
  | [], _ => (0, 0)
  | c :: rest, z =>
      haveI := Classical.propDecidable
      if z ∈ c.tri.toGeom.set then ((c.body.1 : ℝ), (c.body.2 : ℝ)) else evalMeshBody rest z

lemma evalMeshStress_ae_cell {cells : List StressCell2D}
    (hpw : (cells.map StressCell2D.tri).Pairwise (fun T1 T2 => AEDisjoint volume T1.toGeom.set T2.toGeom.set))
    {c : StressCell2D} (hc : c ∈ cells) :
    ∀ᵐ z ∂(volume.restrict c.tri.toGeom.set), evalMeshStress cells z = c.σ.evalR z := by
  induction cells with
  | nil => simp at hc
  | cons hd tl ih =>
    simp only [List.map_cons, List.pairwise_cons] at hpw
    rcases List.mem_cons.mp hc with rfl | htl
    · filter_upwards [ae_restrict_mem c.tri.toGeom.measurableSet_set] with z hz
      simp only [evalMeshStress, hz, ↓reduceIte]
    · have hdisj : AEDisjoint volume hd.tri.toGeom.set c.tri.toGeom.set :=
        hpw.1 c.tri (List.mem_map.mpr ⟨c, htl, rfl⟩)
      have hnot : ∀ᵐ z ∂(volume.restrict c.tri.toGeom.set), z ∉ hd.tri.toGeom.set := by
        rw [ae_restrict_iff' c.tri.toGeom.measurableSet_set]
        have hnull : volume (c.tri.toGeom.set ∩ hd.tri.toGeom.set) = 0 := by
          rw [Set.inter_comm]; exact hdisj
        filter_upwards [compl_mem_ae_iff.mpr hnull] with z hz hzc hzh
        exact hz ⟨hzc, hzh⟩
      filter_upwards [hnot, ih hpw.2 htl] with z hnh htl_eq
      simp only [evalMeshStress, hnh, ↓reduceIte, htl_eq]

lemma evalMeshBody_ae_cell {cells : List StressCell2D}
    (hpw : (cells.map StressCell2D.tri).Pairwise (fun T1 T2 => AEDisjoint volume T1.toGeom.set T2.toGeom.set))
    {c : StressCell2D} (hc : c ∈ cells) :
    ∀ᵐ z ∂(volume.restrict c.tri.toGeom.set),
      evalMeshBody cells z = ((c.body.1 : ℝ), (c.body.2 : ℝ)) := by
  induction cells with
  | nil => simp at hc
  | cons hd tl ih =>
    simp only [List.map_cons, List.pairwise_cons] at hpw
    rcases List.mem_cons.mp hc with rfl | htl
    · filter_upwards [ae_restrict_mem c.tri.toGeom.measurableSet_set] with z hz
      simp only [evalMeshBody, hz, ↓reduceIte]
    · have hdisj : AEDisjoint volume hd.tri.toGeom.set c.tri.toGeom.set :=
        hpw.1 c.tri (List.mem_map.mpr ⟨c, htl, rfl⟩)
      have hnot : ∀ᵐ z ∂(volume.restrict c.tri.toGeom.set), z ∉ hd.tri.toGeom.set := by
        rw [ae_restrict_iff' c.tri.toGeom.measurableSet_set]
        have hnull : volume (c.tri.toGeom.set ∩ hd.tri.toGeom.set) = 0 := by
          rw [Set.inter_comm]; exact hdisj
        filter_upwards [compl_mem_ae_iff.mpr hnull] with z hz hzc hzh
        exact hz ⟨hzc, hzh⟩
      filter_upwards [hnot, ih hpw.2 htl] with z hnh htl_eq
      simp only [evalMeshBody, hnh, ↓reduceIte, htl_eq]

/-- Helper: `IntegrableOn` of `(σ z).frob (w.strain z)` on any cell `T ⊆ Ω` for any `w : PiecewiseC1Field Ω`. -/
theorem frob_integrable_on_cell {Ω : Set (ℝ × ℝ)} {T : Tri2DRat} (hpos : 0 < T.det2Q)
    (hsub : T.toGeom.set ⊆ Ω) (σ : AffSym2Rat) (w : PiecewiseC1Field Ω) :
    IntegrableOn (fun z => (σ.evalR z).frob (w.strain z)) T.toGeom.set volume := by
  rcases GeomTri2D.triangle_split_by_lines w.lines T.toGeom (Tri2DRat.pos_of_det2Q_pos hpos) with
    ⟨sub, hside⟩
  refine sub.integrableOn_of_cells fun S hS => ?_
  have hSsub : S.set ⊆ Ω := (sub.subset S hS).trans hsub
  rcases w.piecewise_c1 S (sub.pos S hS) hSsub (hside S hS) with
    ⟨g, U, hUopen, hSU, hgC1, _, hstrain⟩
  have hcont_d : ContinuousOn (fderiv ℝ g) U := hgC1.continuousOn_fderiv_of_isOpen hUopen le_rfl
  have h1 : ContinuousOn (fun z => (fderiv ℝ g z (1, 0)).1) S.set :=
    continuous_fst.comp_continuousOn
      ((ContinuousLinearMap.apply ℝ (ℝ × ℝ) (1, 0)).continuous.comp_continuousOn (hcont_d.mono hSU))
  have h2 : ContinuousOn (fun z => (fderiv ℝ g z (0, 1)).2) S.set :=
    continuous_snd.comp_continuousOn
      ((ContinuousLinearMap.apply ℝ (ℝ × ℝ) (0, 1)).continuous.comp_continuousOn (hcont_d.mono hSU))
  have h3 : ContinuousOn (fun z => (fderiv ℝ g z (0, 1)).1) S.set :=
    continuous_fst.comp_continuousOn
      ((ContinuousLinearMap.apply ℝ (ℝ × ℝ) (0, 1)).continuous.comp_continuousOn (hcont_d.mono hSU))
  have h4 : ContinuousOn (fun z => (fderiv ℝ g z (1, 0)).2) S.set :=
    continuous_snd.comp_continuousOn
      ((ContinuousLinearMap.apply ℝ (ℝ × ℝ) (1, 0)).continuous.comp_continuousOn (hcont_d.mono hSU))
  have hsxx : ContinuousOn (fun z => σ.sxx.evalR z) S.set := σ.sxx.contDiff.continuous.continuousOn
  have hsyy : ContinuousOn (fun z => σ.syy.evalR z) S.set := σ.syy.contDiff.continuous.continuousOn
  have hsxy : ContinuousOn (fun z => σ.sxy.evalR z) S.set := σ.sxy.contDiff.continuous.continuousOn
  have hcf : ContinuousOn (fun z => (σ.evalR z).frob (symGrad g z)) S.set :=
    ((hsxx.mul h1).add (hsyy.mul h2)).add ((continuousOn_const.mul hsxy).mul ((h3.add h4).div_const 2))
  exact (hcf.integrableOn_compact S.isCompact_set).congr_fun_ae (by
    filter_upwards [hstrain] with z hz; rw [hz])

/-- **Global Unstructured Stress Virtual Work (`mesh_stress_virtual_work`):**
For ANY polygonal domain `Ω = listUnionSet (cells.map (·.tri))` refined by `cells`, if every cell
has `0 < tri.det2Q` and `div σ + body = 0`, all interior mated pairs cancel, and
`allStressHalfEdges cells` is a permutation of `interiorFlat ++ bdryEdges`, then for **EVERY**
mesh-independent `w : PiecewiseC1Field Ω`:
1. `IntegrableOn (fun z => (evalMeshStress cells z).frob (w.strain z)) Ω volume`, and
2. `∫_Ω σ : ε(w) = ∫_Ω f · w + ∑_{h ∈ bdryEdges} h.flux w.val`! -/
theorem mesh_stress_virtual_work
    (cells : List StressCell2D)
    (interiorPairs : List (HalfEdgeFlux × HalfEdgeFlux))
    (bdryEdges : List HalfEdgeFlux)
    (hpos : ∀ c ∈ cells, 0 < c.tri.det2Q)
    (hpw : (cells.map StressCell2D.tri).Pairwise (fun T1 T2 => AEDisjoint volume T1.toGeom.set T2.toGeom.set))
    (heq : ∀ c ∈ cells, c.checkEquil = true)
    (hmate : ∀ p ∈ interiorPairs, HalfEdgeFlux.checkMatedPair p.1 p.2 = true)
    (hperm : checkPerm HalfEdgeFlux.le (allStressHalfEdges cells)
      ((interiorPairs.flatMap fun p => [p.1, p.2]) ++ bdryEdges) = true)
    (w : PiecewiseC1Field (Tri2DRat.listUnionSet (cells.map StressCell2D.tri))) :
    IntegrableOn (fun z => (evalMeshStress cells z).frob (w.strain z))
      (Tri2DRat.listUnionSet (cells.map StressCell2D.tri)) volume ∧
    (∫ z in Tri2DRat.listUnionSet (cells.map StressCell2D.tri),
      (evalMeshStress cells z).frob (w.strain z)) =
    (∫ z in Tri2DRat.listUnionSet (cells.map StressCell2D.tri),
      dot2 (evalMeshBody cells z) (w.val z)) +
    (bdryEdges.map fun h => h.flux w.val).sum := by
  let Ω := Tri2DRat.listUnionSet (cells.map StressCell2D.tri)
  have hsub_cell : ∀ c ∈ cells, c.tri.toGeom.set ⊆ Ω :=
    fun c hc => Tri2DRat.subset_listUnionSet (List.mem_map.mpr ⟨c, hc, rfl⟩)
  -- 1. Integrability of stress : strain and body · w on every cell
  have hint_frob_cell : ∀ c ∈ cells,
      IntegrableOn (fun z => (evalMeshStress cells z).frob (w.strain z)) c.tri.toGeom.set volume := by
    intro c hc
    have h1 := frob_integrable_on_cell (hpos c hc) (hsub_cell c hc) c.σ w
    exact h1.congr_fun_ae (by
      filter_upwards [evalMeshStress_ae_cell hpw hc] with z hz; rw [hz])
  have hint_frob : IntegrableOn (fun z => (evalMeshStress cells z).frob (w.strain z)) Ω volume :=
    Tri2DRat.integrableOn_listUnionSet_iff.mpr (by
      intro T hT; rcases List.mem_map.mp hT with ⟨c, hc, rfl⟩; exact hint_frob_cell c hc)
  have hint_body_cell : ∀ c ∈ cells,
      IntegrableOn (fun z => dot2 (evalMeshBody cells z) (w.val z)) c.tri.toGeom.set volume := by
    intro c hc
    have hcont : ContinuousOn (fun z => dot2 ((c.body.1 : ℝ), (c.body.2 : ℝ)) (w.val z)) c.tri.toGeom.set :=
      (continuousOn_const.mul (continuous_fst.comp_continuousOn (w.cont.mono (hsub_cell c hc)))).add
      (continuousOn_const.mul (continuous_snd.comp_continuousOn (w.cont.mono (hsub_cell c hc))))
    exact (hcont.integrableOn_compact c.tri.toGeom.isCompact_set).congr_fun_ae (by
      filter_upwards [evalMeshBody_ae_cell hpw hc] with z hz; rw [hz])
  refine ⟨hint_frob, ?_⟩
  -- 2. Assemble cell integrals over `Ω`
  have hsum_frob : (∫ z in Ω, (evalMeshStress cells z).frob (w.strain z)) =
      (cells.map fun c => ∫ z in c.tri.toGeom.set, (c.σ.evalR z).frob (w.strain z)).sum := by
    have h1 := Tri2DRat.setIntegral_listUnionSet_of_pairwise (ts := cells.map StressCell2D.tri) hpw
      (fun T hT => by rcases List.mem_map.mp hT with ⟨c, hc, rfl⟩; exact hint_frob_cell c hc)
    rw [h1, List.map_map]
    congr 1
    refine List.map_congr_left fun c hc => ?_
    exact integral_congr_ae (by filter_upwards [evalMeshStress_ae_cell hpw hc] with z hz; rw [hz])
  have hsum_body : (∫ z in Ω, dot2 (evalMeshBody cells z) (w.val z)) =
      (cells.map fun c => ∫ z in c.tri.toGeom.set, dot2 ((c.body.1 : ℝ), (c.body.2 : ℝ)) (w.val z)).sum := by
    have h1 := Tri2DRat.setIntegral_listUnionSet_of_pairwise (ts := cells.map StressCell2D.tri) hpw
      (fun T hT => by rcases List.mem_map.mp hT with ⟨c, hc, rfl⟩; exact hint_body_cell c hc)
    rw [h1, List.map_map]
    congr 1
    refine List.map_congr_left fun c hc => ?_
    exact integral_congr_ae (by filter_upwards [evalMeshBody_ae_cell hpw hc] with z hz; rw [hz])
  -- 3. Cell-by-cell virtual work via `triangle_virtual_work_piecewise`
  have hcell_vw : ∀ c ∈ cells,
      (∫ z in c.tri.toGeom.set, (c.σ.evalR z).frob (w.strain z)) -
      (∫ z in c.tri.toGeom.set, dot2 ((c.body.1 : ℝ), (c.body.2 : ℝ)) (w.val z)) =
      ((HalfEdgeFlux.ofTri c.tri c.σ).map fun h => h.flux w.val).sum := by
    intro c hc
    have heqc := heq c hc
    simp only [StressCell2D.checkEquil, Bool.and_eq_true, decide_eq_true_eq] at heqc
    have hdiv_neg : ∀ z : ℝ × ℝ, divSym2 c.σ.evalR z = (-(c.body.1 : ℝ), -(c.body.2 : ℝ)) := by
      intro z
      rw [c.σ.divSym2_eq]
      have hx : (c.σ.divQ.1 : ℝ) + (c.body.1 : ℝ) = 0 := by exact_mod_cast heqc.1
      have hy : (c.σ.divQ.2 : ℝ) + (c.body.2 : ℝ) = 0 := by exact_mod_cast heqc.2
      ext <;> dsimp only <;> linarith
    have hint_div : IntegrableOn (fun z => dot2 (divSym2 c.σ.evalR z) (w.val z)) c.tri.toGeom.set volume := by
      have hcont : ContinuousOn (fun z => dot2 (-(c.body.1 : ℝ), -(c.body.2 : ℝ)) (w.val z)) c.tri.toGeom.set :=
        (continuousOn_const.mul (continuous_fst.comp_continuousOn (w.cont.mono (hsub_cell c hc)))).add
        (continuousOn_const.mul (continuous_snd.comp_continuousOn (w.cont.mono (hsub_cell c hc))))
      have heqfn : (fun z => dot2 (divSym2 c.σ.evalR z) (w.val z)) =
          fun z => dot2 (-(c.body.1 : ℝ), -(c.body.2 : ℝ)) (w.val z) := by
        ext z; rw [hdiv_neg z]
      rw [heqfn]
      exact hcont.integrableOn_compact c.tri.toGeom.isCompact_set
    have hvw := GeomTri2D.triangle_virtual_work_piecewise c.tri.toGeom
      (Tri2DRat.pos_of_det2Q_pos (hpos c hc)) (hsub_cell c hc) c.σ.evalR
      Set.univ isOpen_univ (Set.subset_univ _)
      c.σ.sxx.contDiff.contDiffOn c.σ.syy.contDiff.contDiffOn c.σ.sxy.contDiff.contDiffOn
      w (frob_integrable_on_cell (hpos c hc) (hsub_cell c hc) c.σ w) hint_div
    have hbody_eq : (∫ z in c.tri.toGeom.set, dot2 (divSym2 c.σ.evalR z) (w.val z)) =
        -(∫ z in c.tri.toGeom.set, dot2 ((c.body.1 : ℝ), (c.body.2 : ℝ)) (w.val z)) := by
      have hpt : (fun z => dot2 (divSym2 c.σ.evalR z) (w.val z)) =
          fun z => -dot2 ((c.body.1 : ℝ), (c.body.2 : ℝ)) (w.val z) := by
        ext z; rw [hdiv_neg z]; unfold dot2; ring
      rw [hpt, integral_neg]
    rw [hbody_eq] at hvw
    rw [HalfEdgeFlux.sum_flux_ofTri]
    linarith
  -- 4. Sum cell virtual work = sum over `allStressHalfEdges cells`
  have hsum_cells :
      (cells.map fun c => ∫ z in c.tri.toGeom.set, (c.σ.evalR z).frob (w.strain z)).sum -
      (cells.map fun c => ∫ z in c.tri.toGeom.set, dot2 ((c.body.1 : ℝ), (c.body.2 : ℝ)) (w.val z)).sum =
      ((allStressHalfEdges cells).map fun h => h.flux w.val).sum := by
    have haux : ∀ (l : List StressCell2D), (∀ c ∈ l,
        (∫ z in c.tri.toGeom.set, (c.σ.evalR z).frob (w.strain z)) -
        (∫ z in c.tri.toGeom.set, dot2 ((c.body.1 : ℝ), (c.body.2 : ℝ)) (w.val z)) =
        ((HalfEdgeFlux.ofTri c.tri c.σ).map fun h => h.flux w.val).sum) →
        (l.map fun c => ∫ z in c.tri.toGeom.set, (c.σ.evalR z).frob (w.strain z)).sum -
        (l.map fun c => ∫ z in c.tri.toGeom.set, dot2 ((c.body.1 : ℝ), (c.body.2 : ℝ)) (w.val z)).sum =
        ((allStressHalfEdges l).map fun h => h.flux w.val).sum := by
      intro l
      induction l with
      | nil => intro _; simp [allStressHalfEdges]
      | cons hd tl ih =>
        intro hl
        have hhd_eq : allStressHalfEdges (hd :: tl) = HalfEdgeFlux.ofTri hd.tri hd.σ ++ allStressHalfEdges tl := by
          simp [allStressHalfEdges]
        rw [hhd_eq, List.map_cons, List.map_cons, List.sum_cons, List.sum_cons,
          List.map_append, List.sum_append]
        have h1 := hl hd (by simp)
        have h2 := ih fun c hc => hl c (by simp [hc])
        linarith
    exact haux cells hcell_vw
  -- 5. Permutation + mated-edge cancellation!
  have hperm_real := (checkPerm_sound hperm).map (fun h => h.flux w.val)
  have hsum_perm := hperm_real.sum_eq
  rw [List.map_append, List.sum_append] at hsum_perm
  have hint_zero :
      ((interiorPairs.flatMap fun p => [p.1, p.2]).map fun h => h.flux w.val).sum = 0 := by
    have haux : ∀ (l : List (HalfEdgeFlux × HalfEdgeFlux)),
        (∀ p ∈ l, HalfEdgeFlux.checkMatedPair p.1 p.2 = true) →
        ((l.flatMap fun p => [p.1, p.2]).map fun h => h.flux w.val).sum = 0 := by
      intro l
      induction l with
      | nil => intro _; simp
      | cons p rest ih =>
        intro hm
        rw [List.flatMap_cons, List.map_append, List.sum_append]
        simp only [List.map_cons, List.map_nil, List.sum_cons, List.sum_nil, add_zero]
        have h1 := HalfEdgeFlux.checkMatedPair_cancel (hm p (by simp)) w.val
        have h2 := ih fun q hq => hm q (by simp [hq])
        linarith
    exact haux interiorPairs hmate
  rw [hsum_frob, hsum_body]
  linarith [hsum_cells, hsum_perm, hint_zero]

/-! ## 4. General Unstructured `P₁` Continuity & `PiecewiseC1Field` (`MeshKin2D`) -/

/-- Exact rational line `a x + b y = c` with `(a, b) ≠ (0, 0)` separating `T1` (`≤ c`) from `T2` (`≥ c`). -/
def ptsOnLineQ (a b c : ℚ) (T : Tri2DRat) : List (ℚ × ℚ) :=
  [T.v0, T.v1, T.v2].filter fun p => decide (a * p.1 + b * p.2 = c)

/-- Tangent coordinate `τ(p) = (-b) * p.1 + a * p.2` along line `a x + b y = c`. -/
def lineTangQ (a b : ℚ) (p : ℚ × ℚ) : ℚ := (-b) * p.1 + a * p.2

/-- Exact check that two affine velocity fields `(v1, v2)` agree on the 1D intersection
`(T1 ∩ L) ∩ (T2 ∩ L)` along a separating line `L : a x + b y = c`! -/
def checkAgreeOnSepLineQ (a b c : ℚ) (T1 T2 : Tri2DRat) (v1 v2 : AffVecRat) : Bool :=
  let s1 := ptsOnLineQ a b c T1
  let s2 := ptsOnLineQ a b c T2
  match s1, s2 with
  | [], _ => true
  | _, [] => true
  | [p], [q] => if p == q then decide (v1.evalQ p = v2.evalQ p) else true
  | [p], [q1, q2] =>
      let tp := lineTangQ a b p
      let tq1 := lineTangQ a b q1
      let tq2 := lineTangQ a b q2
      let lo := min tq1 tq2
      let hi := max tq1 tq2
      if tp < lo || hi < tp then true
      else decide (v1.evalQ p = v2.evalQ p)
  | [p1, p2], [q] =>
      let tq := lineTangQ a b q
      let tp1 := lineTangQ a b p1
      let tp2 := lineTangQ a b p2
      let lo := min tp1 tp2
      let hi := max tp1 tp2
      if tq < lo || hi < tq then true
      else decide (v1.evalQ q = v2.evalQ q)
  | [p1, p2], [q1, q2] =>
      let (pa, pb) := if lineTangQ a b p1 ≤ lineTangQ a b p2 then (p1, p2) else (p2, p1)
      let (qa, qb) := if lineTangQ a b q1 ≤ lineTangQ a b q2 then (q1, q2) else (q2, q1)
      let tpa := lineTangQ a b pa
      let tpb := lineTangQ a b pb
      let tqa := lineTangQ a b qa
      let tqb := lineTangQ a b qb
      if tpb < tqa || tqb < tpa then true
      else
        let loPt := if tpa ≤ tqa then qa else pa
        let hiPt := if tpb ≤ tqb then pb else qb
        decide (v1.evalQ loPt = v2.evalQ loPt) && decide (v1.evalQ hiPt = v2.evalQ hiPt)
  | _, _ => false

/-- Check whether `T1` (`a x + b y ≤ c`) and `T2` (`a x + b y ≥ c`) are separated by `a x + b y = c`
AND `(v1, v2)` agree on `T1 ∩ T2`. -/
def checkSepAndAgreeQ (a b c : ℚ) (T1 T2 : Tri2DRat) (v1 v2 : AffVecRat) : Bool :=
  (decide (a ≠ 0) || decide (b ≠ 0)) &&
  decide (a * T1.v0.1 + b * T1.v0.2 ≤ c) &&
  decide (a * T1.v1.1 + b * T1.v1.2 ≤ c) &&
  decide (a * T1.v2.1 + b * T1.v2.2 ≤ c) &&
  decide (c ≤ a * T2.v0.1 + b * T2.v0.2) &&
  decide (c ≤ a * T2.v1.1 + b * T2.v1.2) &&
  decide (c ≤ a * T2.v2.1 + b * T2.v2.2) &&
  checkAgreeOnSepLineQ a b c T1 T2 v1 v2

private def edgeLineParamsQ (p q : ℚ × ℚ) : ℚ × ℚ × ℚ :=
  -- `edgeOrientQ p q z = (-(q.2 - p.2)) * z.1 + (q.1 - p.1) * z.2 - c`
  let a := -(q.2 - p.2)
  let b := q.1 - p.1
  let c := a * p.1 + b * p.2
  (a, b, c)

/-- Exact pairwise compatibility check for two kinematic triangles `(T1, v1)` and `(T2, v2)`:
either strictly bounding-box separated, or separated by an axis/edge line on which `v1 = v2`! -/
def trisCompatQ (T1 T2 : Tri2DRat) (v1 v2 : AffVecRat) : Bool :=
  decide (T1.xmaxQ < T2.xminQ) ||
  decide (T2.xmaxQ < T1.xminQ) ||
  decide (T1.ymaxQ < T2.yminQ) ||
  decide (T2.ymaxQ < T1.yminQ) ||
  checkSepAndAgreeQ 1 0 T1.xmaxQ T1 T2 v1 v2 ||
  checkSepAndAgreeQ 1 0 T2.xmaxQ T2 T1 v2 v1 ||
  checkSepAndAgreeQ 0 1 T1.ymaxQ T1 T2 v1 v2 ||
  checkSepAndAgreeQ 0 1 T2.ymaxQ T2 T1 v2 v1 ||
  (let (a, b, c) := edgeLineParamsQ T1.v0 T1.v1; checkSepAndAgreeQ a b c T2 T1 v2 v1) ||
  (let (a, b, c) := edgeLineParamsQ T1.v1 T1.v2; checkSepAndAgreeQ a b c T2 T1 v2 v1) ||
  (let (a, b, c) := edgeLineParamsQ T1.v2 T1.v0; checkSepAndAgreeQ a b c T2 T1 v2 v1) ||
  (let (a, b, c) := edgeLineParamsQ T2.v0 T2.v1; checkSepAndAgreeQ a b c T1 T2 v1 v2) ||
  (let (a, b, c) := edgeLineParamsQ T2.v1 T2.v2; checkSepAndAgreeQ a b c T1 T2 v1 v2) ||
  (let (a, b, c) := edgeLineParamsQ T2.v2 T2.v0; checkSepAndAgreeQ a b c T1 T2 v1 v2)

private lemma mem_line_convex_verts {a b c : ℝ} {T : GeomTri2D} {z : ℝ × ℝ}
    (hz : z ∈ T.set)
    (h0 : a * T.v0.1 + b * T.v0.2 ≤ c)
    (h1 : a * T.v1.1 + b * T.v1.2 ≤ c)
    (h2 : a * T.v2.1 + b * T.v2.2 ≤ c)
    (hL : a * z.1 + b * z.2 = c) :
    ∃ (w0 w1 w2 : ℝ), 0 ≤ w0 ∧ 0 ≤ w1 ∧ 0 ≤ w2 ∧ w0 + w1 + w2 = 1 ∧
      z = (w0 * T.v0.1 + w1 * T.v1.1 + w2 * T.v2.1, w0 * T.v0.2 + w1 * T.v1.2 + w2 * T.v2.2) ∧
      (w0 ≠ 0 → a * T.v0.1 + b * T.v0.2 = c) ∧
      (w1 ≠ 0 → a * T.v1.1 + b * T.v1.2 = c) ∧
      (w2 ≠ 0 → a * T.v2.1 + b * T.v2.2 = c) := by
  rcases hz with ⟨⟨u, v⟩, ⟨hu, hv, huv⟩, rfl⟩
  let w0 : ℝ := 1 - u - v
  have hw0 : 0 ≤ w0 := by dsimp only [w0]; linarith
  have hsum : w0 + u + v = 1 := by dsimp only [w0]; ring
  have hpt : T.map (u, v) = (w0 * T.v0.1 + u * T.v1.1 + v * T.v2.1,
      w0 * T.v0.2 + u * T.v1.2 + v * T.v2.2) := by
    ext <;> (simp only [GeomTri2D.map, w0]; ring)
  have hlin : w0 * (c - (a * T.v0.1 + b * T.v0.2)) + u * (c - (a * T.v1.1 + b * T.v1.2)) +
      v * (c - (a * T.v2.1 + b * T.v2.2)) = 0 := by
    have hpt1 : (T.map (u, v)).1 = w0 * T.v0.1 + u * T.v1.1 + v * T.v2.1 := congrArg Prod.fst hpt
    have hpt2 : (T.map (u, v)).2 = w0 * T.v0.2 + u * T.v1.2 + v * T.v2.2 := congrArg Prod.snd hpt
    rw [hpt1, hpt2] at hL
    have heq : w0 * (c - (a * T.v0.1 + b * T.v0.2)) + u * (c - (a * T.v1.1 + b * T.v1.2)) +
        v * (c - (a * T.v2.1 + b * T.v2.2)) =
        (w0 + u + v) * c - (a * (w0 * T.v0.1 + u * T.v1.1 + v * T.v2.1) +
        b * (w0 * T.v0.2 + u * T.v1.2 + v * T.v2.2)) := by ring
    rw [heq, hsum, one_mul, hL, sub_self]
  have hn0 : 0 ≤ w0 * (c - (a * T.v0.1 + b * T.v0.2)) := mul_nonneg hw0 (by linarith)
  have hn1 : 0 ≤ u * (c - (a * T.v1.1 + b * T.v1.2)) := mul_nonneg hu (by linarith)
  have hn2 : 0 ≤ v * (c - (a * T.v2.1 + b * T.v2.2)) := mul_nonneg hv (by linarith)
  refine ⟨w0, u, v, hw0, hu, hv, hsum, hpt, ?_, ?_, ?_⟩
  · intro hwne
    have hm : w0 * (c - (a * T.v0.1 + b * T.v0.2)) = 0 := by linarith
    rcases mul_eq_zero.mp hm with h | h
    · exact absurd h hwne
    · linarith
  · intro hune
    have hm : u * (c - (a * T.v1.1 + b * T.v1.2)) = 0 := by linarith
    rcases mul_eq_zero.mp hm with h | h
    · exact absurd h hune
    · linarith
  · intro hvne
    have hm : v * (c - (a * T.v2.1 + b * T.v2.2)) = 0 := by linarith
    rcases mul_eq_zero.mp hm with h | h
    · exact absurd h hvne
    · linarith

private lemma line_pt_unique {a b c : ℝ} (hne : a ≠ 0 ∨ b ≠ 0) {p q : ℝ × ℝ}
    (hp : a * p.1 + b * p.2 = c) (hq : a * q.1 + b * q.2 = c)
    (ht : (-b) * p.1 + a * p.2 = (-b) * q.1 + a * q.2) : p = q := by
  have hden : a ^ 2 + b ^ 2 ≠ 0 := by
    rcases hne with ha | hb
    · positivity
    · positivity
  have hdx : (a ^ 2 + b ^ 2) * (p.1 - q.1) = 0 := by
    have : (a ^ 2 + b ^ 2) * (p.1 - q.1) =
      a * ((a * p.1 + b * p.2) - (a * q.1 + b * q.2)) -
      b * (((-b) * p.1 + a * p.2) - ((-b) * q.1 + a * q.2)) := by ring
    rw [this, hp, hq, ht]; ring
  have hdy : (a ^ 2 + b ^ 2) * (p.2 - q.2) = 0 := by
    have : (a ^ 2 + b ^ 2) * (p.2 - q.2) =
      b * ((a * p.1 + b * p.2) - (a * q.1 + b * q.2)) +
      a * (((-b) * p.1 + a * p.2) - ((-b) * q.1 + a * q.2)) := by ring
    rw [this, hp, hq, ht]; ring
  rcases mul_eq_zero.mp hdx with h | hx
  · exact absurd h hden
  · rcases mul_eq_zero.mp hdy with h | hy
    · exact absurd h hden
    · ext <;> linarith

private lemma line_pt_affine {a b c : ℝ} (hne : a ≠ 0 ∨ b ≠ 0) {p q z : ℝ × ℝ}
    (hp : a * p.1 + b * p.2 = c) (hq : a * q.1 + b * q.2 = c) (hz : a * z.1 + b * z.2 = c)
    (htne : (-b) * p.1 + a * p.2 ≠ (-b) * q.1 + a * q.2) :
    let s : ℝ := (((-b) * z.1 + a * z.2) - ((-b) * p.1 + a * p.2)) /
                 (((-b) * q.1 + a * q.2) - ((-b) * p.1 + a * p.2))
    z = ((1 - s) * p.1 + s * q.1, (1 - s) * p.2 + s * q.2) := by
  intro s
  have hden : ((-b) * q.1 + a * q.2) - ((-b) * p.1 + a * p.2) ≠ 0 := sub_ne_zero.mpr htne.symm
  let w : ℝ × ℝ := ((1 - s) * p.1 + s * q.1, (1 - s) * p.2 + s * q.2)
  have hwL : a * w.1 + b * w.2 = c := by
    dsimp only [w]
    have : a * ((1 - s) * p.1 + s * q.1) + b * ((1 - s) * p.2 + s * q.2) =
      (1 - s) * (a * p.1 + b * p.2) + s * (a * q.1 + b * q.2) := by ring
    rw [this, hp, hq]; ring
  have hwT : (-b) * z.1 + a * z.2 = (-b) * w.1 + a * w.2 := by
    have h1 : (-b) * w.1 + a * w.2 =
        ((-b) * p.1 + a * p.2) + s * (((-b) * q.1 + a * q.2) - ((-b) * p.1 + a * p.2)) := by
      dsimp only [w]; ring
    rw [h1]
    dsimp only [s]
    rw [div_mul_cancel₀ _ hden]
    ring
  exact line_pt_unique hne hz hwL hwT

private lemma affVec_eq_on_line_seg {a b c : ℚ} (hne : (a : ℝ) ≠ 0 ∨ (b : ℝ) ≠ 0)
    {p q : ℚ × ℚ} {z : ℝ × ℝ}
    (hp : (a : ℝ) * p.1 + b * p.2 = c) (hq : (a : ℝ) * q.1 + b * q.2 = c)
    (hz : (a : ℝ) * z.1 + b * z.2 = c)
    (v1 v2 : AffVecRat) (hvp : v1.evalQ p = v2.evalQ p) (hvq : v1.evalQ q = v2.evalQ q)
    (hbt : (-(b : ℝ)) * p.1 + a * p.2 ≤ (-(b : ℝ)) * z.1 + a * z.2 ∧
           (-(b : ℝ)) * z.1 + a * z.2 ≤ (-(b : ℝ)) * q.1 + a * q.2) :
    v1.evalR z = v2.evalR z := by
  by_cases ht : (-(b : ℝ)) * p.1 + a * p.2 = (-(b : ℝ)) * q.1 + a * q.2
  · have htz : (-(b : ℝ)) * z.1 + a * z.2 = (-(b : ℝ)) * p.1 + a * p.2 := by linarith
    have hzp : z = ((p.1 : ℝ), (p.2 : ℝ)) := line_pt_unique hne hz hp htz
    rw [hzp, v1.evalR_cast_pt, v2.evalR_cast_pt, hvp]
  · have haff := line_pt_affine (p := ((p.1 : ℝ), (p.2 : ℝ))) (q := ((q.1 : ℝ), (q.2 : ℝ))) hne hp hq hz ht
    dsimp only at haff
    set s := ((-(b : ℝ)) * z.1 + a * z.2 - ((-(b : ℝ)) * p.1 + a * p.2)) /
             ((-(b : ℝ)) * q.1 + a * q.2 - ((-(b : ℝ)) * p.1 + a * p.2))
    rw [haff]
    have h1 : v1.evalR ((1 - s) * (p.1 : ℝ) + s * (q.1 : ℝ), (1 - s) * (p.2 : ℝ) + s * (q.2 : ℝ)) =
        ((1 - s) * ((v1.evalQ p).1 : ℝ) + s * ((v1.evalQ q).1 : ℝ),
         (1 - s) * ((v1.evalQ p).2 : ℝ) + s * ((v1.evalQ q).2 : ℝ)) := by
      ext <;> (simp only [AffVecRat.evalR, AffVecRat.evalQ, AffScalarRat.evalR, AffScalarRat.evalQ]; push_cast; ring)
    have h2 : v2.evalR ((1 - s) * (p.1 : ℝ) + s * (q.1 : ℝ), (1 - s) * (p.2 : ℝ) + s * (q.2 : ℝ)) =
        ((1 - s) * ((v2.evalQ p).1 : ℝ) + s * ((v2.evalQ q).1 : ℝ),
         (1 - s) * ((v2.evalQ p).2 : ℝ) + s * ((v2.evalQ q).2 : ℝ)) := by
      ext <;> (simp only [AffVecRat.evalR, AffVecRat.evalQ, AffScalarRat.evalR, AffScalarRat.evalQ]; push_cast; ring)
    rw [h1, h2, hvp, hvq]

private lemma convex2_ge {w0 w1 x y m : ℝ} (hw0 : 0 ≤ w0) (hw1 : 0 ≤ w1) (hs : w0 + w1 = 1)
    (hx : m ≤ x) (hy : m ≤ y) : m ≤ w0 * x + w1 * y := by
  have h1 : w0 * m ≤ w0 * x := mul_le_mul_of_nonneg_left hx hw0
  have h2 : w1 * m ≤ w1 * y := mul_le_mul_of_nonneg_left hy hw1
  have h3 : (w0 + w1) * m = m := by rw [hs, one_mul]
  linarith

private lemma convex2_le {w0 w1 x y M : ℝ} (hw0 : 0 ≤ w0) (hw1 : 0 ≤ w1) (hs : w0 + w1 = 1)
    (hx : x ≤ M) (hy : y ≤ M) : w0 * x + w1 * y ≤ M := by
  have h1 : w0 * x ≤ w0 * M := mul_le_mul_of_nonneg_left hx hw0
  have h2 : w1 * y ≤ w1 * M := mul_le_mul_of_nonneg_left hy hw1
  have h3 : (w0 + w1) * M = M := by rw [hs, one_mul]
  linarith

/-- Helper: characterizes `z ∈ T.set ∩ L` in terms of `ptsOnLineQ a b c T`. -/
private lemma mem_line_bounds_of_ptsOnLineQ {a b c : ℚ} {T : Tri2DRat} {z : ℝ × ℝ}
    (hz : z ∈ T.toGeom.set)
    (h0 : a * T.v0.1 + b * T.v0.2 ≤ c)
    (h1 : a * T.v1.1 + b * T.v1.2 ≤ c)
    (h2 : a * T.v2.1 + b * T.v2.2 ≤ c)
    (hL : (a : ℝ) * z.1 + b * z.2 = c) :
    match ptsOnLineQ a b c T with
    | [] => False
    | [p] =>
        (a : ℝ) * p.1 + b * p.2 = c ∧
        z = ((p.1 : ℝ), (p.2 : ℝ))
    | [p1, p2] =>
        (a : ℝ) * p1.1 + b * p1.2 = c ∧
        (a : ℝ) * p2.1 + b * p2.2 = c ∧
        min ((lineTangQ a b p1 : ℝ)) (lineTangQ a b p2) ≤ (-(b : ℝ)) * z.1 + a * z.2 ∧
        (-(b : ℝ)) * z.1 + a * z.2 ≤ max ((lineTangQ a b p1 : ℝ)) (lineTangQ a b p2)
    | _ => True := by
  have h0R : (a : ℝ) * T.toGeom.v0.1 + b * T.toGeom.v0.2 ≤ c := by simp [Tri2DRat.toGeom]; exact_mod_cast h0
  have h1R : (a : ℝ) * T.toGeom.v1.1 + b * T.toGeom.v1.2 ≤ c := by simp [Tri2DRat.toGeom]; exact_mod_cast h1
  have h2R : (a : ℝ) * T.toGeom.v2.1 + b * T.toGeom.v2.2 ≤ c := by simp [Tri2DRat.toGeom]; exact_mod_cast h2
  rcases mem_line_convex_verts hz h0R h1R h2R hL with
    ⟨w0, w1, w2, hw0, hw1, hw2, hsum, hpt, heq0, heq1, heq2⟩
  have hcast : ∀ p : ℚ × ℚ, (a * p.1 + b * p.2 = c) ↔ ((a : ℝ) * p.1 + b * p.2 = c) := fun p => by
    constructor
    · intro h; exact_mod_cast h
    · intro h; exact_mod_cast h
  -- Split on the 8 boolean outcomes of `decide (a * v_k.1 + b * v_k.2 = c)`
  unfold ptsOnLineQ
  simp only [Tri2DRat.toGeom] at hpt heq0 heq1 heq2
  by_cases b0 : a * T.v0.1 + b * T.v0.2 = c <;>
  by_cases b1 : a * T.v1.1 + b * T.v1.2 = c <;>
  by_cases b2 : a * T.v2.1 + b * T.v2.2 = c <;>
  simp only [List.filter_cons, List.filter_nil, b0, b1, b2, decide_true, decide_false, ↓reduceIte]
  · -- b0, b1, ¬b2 => w2 = 0
    have hw2z : w2 = 0 := by by_contra h; exact b2 ((hcast T.v2).mpr (heq2 h))
    rw [hw2z, zero_mul, add_zero] at hpt; rw [hw2z, add_zero] at hsum
    have ht : (-(b : ℝ)) * z.1 + a * z.2 =
        w0 * (lineTangQ a b T.v0 : ℝ) + w1 * (lineTangQ a b T.v1 : ℝ) := by
      rw [hpt]; unfold lineTangQ; push_cast; ring
    refine ⟨(hcast T.v0).mp b0, (hcast T.v1).mp b1, ?_, ?_⟩
    · rw [ht]; exact convex2_ge hw0 hw1 hsum (min_le_left _ _) (min_le_right _ _)
    · rw [ht]; exact convex2_le hw0 hw1 hsum (le_max_left _ _) (le_max_right _ _)
  · -- b0, ¬b1, b2 => w1 = 0
    have hw1z : w1 = 0 := by by_contra h; exact b1 ((hcast T.v1).mpr (heq1 h))
    rw [hw1z, zero_mul, add_zero] at hpt; rw [hw1z, add_zero] at hsum
    have ht : (-(b : ℝ)) * z.1 + a * z.2 =
        w0 * (lineTangQ a b T.v0 : ℝ) + w2 * (lineTangQ a b T.v2 : ℝ) := by
      rw [hpt]; unfold lineTangQ; push_cast; ring
    refine ⟨(hcast T.v0).mp b0, (hcast T.v2).mp b2, ?_, ?_⟩
    · rw [ht]; exact convex2_ge hw0 hw2 hsum (min_le_left _ _) (min_le_right _ _)
    · rw [ht]; exact convex2_le hw0 hw2 hsum (le_max_left _ _) (le_max_right _ _)
  · -- b0, ¬b1, ¬b2 => w1 = 0, w2 = 0, w0 = 1
    have hw1z : w1 = 0 := by by_contra h; exact b1 ((hcast T.v1).mpr (heq1 h))
    have hw2z : w2 = 0 := by by_contra h; exact b2 ((hcast T.v2).mpr (heq2 h))
    have hw01 : w0 = 1 := by linarith
    refine ⟨(hcast T.v0).mp b0, ?_⟩
    rw [hpt, hw01, hw1z, hw2z]; ext <;> simp
  · -- ¬b0, b1, b2 => w0 = 0
    have hw0z : w0 = 0 := by by_contra h; exact b0 ((hcast T.v0).mpr (heq0 h))
    rw [hw0z, zero_mul, zero_add] at hpt; rw [hw0z, zero_add] at hsum
    have ht : (-(b : ℝ)) * z.1 + a * z.2 =
        w1 * (lineTangQ a b T.v1 : ℝ) + w2 * (lineTangQ a b T.v2 : ℝ) := by
      rw [hpt]; unfold lineTangQ; push_cast; ring
    refine ⟨(hcast T.v1).mp b1, (hcast T.v2).mp b2, ?_, ?_⟩
    · rw [ht]; exact convex2_ge hw1 hw2 hsum (min_le_left _ _) (min_le_right _ _)
    · rw [ht]; exact convex2_le hw1 hw2 hsum (le_max_left _ _) (le_max_right _ _)
  · -- ¬b0, b1, ¬b2
    have hw0z : w0 = 0 := by by_contra h; exact b0 ((hcast T.v0).mpr (heq0 h))
    have hw2z : w2 = 0 := by by_contra h; exact b2 ((hcast T.v2).mpr (heq2 h))
    have hw11 : w1 = 1 := by linarith
    refine ⟨(hcast T.v1).mp b1, ?_⟩
    rw [hpt, hw0z, hw11, hw2z]; ext <;> simp
  · -- ¬b0, ¬b1, b2
    have hw0z : w0 = 0 := by by_contra h; exact b0 ((hcast T.v0).mpr (heq0 h))
    have hw1z : w1 = 0 := by by_contra h; exact b1 ((hcast T.v1).mpr (heq1 h))
    have hw21 : w2 = 1 := by linarith
    refine ⟨(hcast T.v2).mp b2, ?_⟩
    rw [hpt, hw0z, hw1z, hw21]; ext <;> simp
  · -- ¬b0, ¬b1, ¬b2 => impossible since w0 + w1 + w2 = 1
    have hw0z : w0 = 0 := by by_contra h; exact b0 ((hcast T.v0).mpr (heq0 h))
    have hw1z : w1 = 0 := by by_contra h; exact b1 ((hcast T.v1).mpr (heq1 h))
    have hw2z : w2 = 0 := by by_contra h; exact b2 ((hcast T.v2).mpr (heq2 h))
    linarith

/-- Soundness of `checkSepAndAgreeQ`: `v1.evalR z = v2.evalR z` on `T1.set ∩ T2.set`! -/
theorem checkSepAndAgreeQ_sound {a b c : ℚ} {T1 T2 : Tri2DRat} {v1 v2 : AffVecRat}
    (hchk : checkSepAndAgreeQ a b c T1 T2 v1 v2 = true)
    {z : ℝ × ℝ} (hz1 : z ∈ T1.toGeom.set) (hz2 : z ∈ T2.toGeom.set) :
    v1.evalR z = v2.evalR z := by
  simp only [checkSepAndAgreeQ, Bool.and_eq_true, Bool.or_eq_true, decide_eq_true_eq] at hchk
  rcases hchk with ⟨⟨⟨⟨⟨⟨⟨hne, h10⟩, h11⟩, h12⟩, h20⟩, h21⟩, h22⟩, hagree⟩
  have hneR : (a : ℝ) ≠ 0 ∨ (b : ℝ) ≠ 0 := by
    rcases hne with ha | hb
    · exact Or.inl (by exact_mod_cast ha)
    · exact Or.inr (by exact_mod_cast hb)
  have hz_le : (a : ℝ) * z.1 + b * z.2 ≤ c := by
    rcases hz1 with ⟨⟨u, v⟩, ⟨hu, hv, huv⟩, rfl⟩
    have hw : 0 ≤ 1 - u - v := by linarith
    have heq : (a : ℝ) * (T1.toGeom.map (u, v)).1 + b * (T1.toGeom.map (u, v)).2 =
        (1 - u - v) * ((a : ℝ) * T1.v0.1 + b * T1.v0.2) +
        u * ((a : ℝ) * T1.v1.1 + b * T1.v1.2) +
        v * ((a : ℝ) * T1.v2.1 + b * T1.v2.2) := by
      simp [Tri2DRat.toGeom, GeomTri2D.map]; ring
    rw [heq]
    have c0 : (a : ℝ) * T1.v0.1 + b * T1.v0.2 ≤ c := by exact_mod_cast h10
    have c1 : (a : ℝ) * T1.v1.1 + b * T1.v1.2 ≤ c := by exact_mod_cast h11
    have c2 : (a : ℝ) * T1.v2.1 + b * T1.v2.2 ≤ c := by exact_mod_cast h12
    nlinarith
  have hz_ge : (c : ℝ) ≤ (a : ℝ) * z.1 + b * z.2 := by
    rcases hz2 with ⟨⟨u, v⟩, ⟨hu, hv, huv⟩, rfl⟩
    have hw : 0 ≤ 1 - u - v := by linarith
    have heq : (a : ℝ) * (T2.toGeom.map (u, v)).1 + b * (T2.toGeom.map (u, v)).2 =
        (1 - u - v) * ((a : ℝ) * T2.v0.1 + b * T2.v0.2) +
        u * ((a : ℝ) * T2.v1.1 + b * T2.v1.2) +
        v * ((a : ℝ) * T2.v2.1 + b * T2.v2.2) := by
      simp [Tri2DRat.toGeom, GeomTri2D.map]; ring
    rw [heq]
    have c0 : (c : ℝ) ≤ (a : ℝ) * T2.v0.1 + b * T2.v0.2 := by exact_mod_cast h20
    have c1 : (c : ℝ) ≤ (a : ℝ) * T2.v1.1 + b * T2.v1.2 := by exact_mod_cast h21
    have c2 : (c : ℝ) ≤ (a : ℝ) * T2.v2.1 + b * T2.v2.2 := by exact_mod_cast h22
    nlinarith
  have hL : (a : ℝ) * z.1 + b * z.2 = c := le_antisymm hz_le hz_ge
  have hb1 := mem_line_bounds_of_ptsOnLineQ hz1 h10 h11 h12 hL
  -- For T2 with `≥ c`, negate `(a, b, c)`!
  have hb2_neg := mem_line_bounds_of_ptsOnLineQ (a := -a) (b := -b) (c := -c) hz2
    (by linarith) (by linarith) (by linarith) (by push_cast; linarith)
  have hpts_neg : ptsOnLineQ (-a) (-b) (-c) T2 = ptsOnLineQ a b c T2 := by
    unfold ptsOnLineQ
    congr 1
    ext p
    simp only [decide_eq_decide]
    constructor <;> intro h <;> linarith
  rw [hpts_neg] at hb2_neg
  unfold checkAgreeOnSepLineQ at hagree
  cases hs1 : ptsOnLineQ a b c T1 with
  | nil => rw [hs1] at hb1; exact False.elim hb1
  | cons p1 r1 =>
    cases r1 with
    | nil =>
      rw [hs1] at hb1 hagree
      cases hs2 : ptsOnLineQ a b c T2 with
      | nil => rw [hs2] at hb2_neg; exact False.elim hb2_neg
      | cons q1 r2 =>
        cases r2 with
        | nil =>
          rw [hs2] at hb2_neg hagree
          dsimp only at hagree
          have hpq : p1 = q1 := by
            have heq : ((p1.1 : ℝ), (p1.2 : ℝ)) = ((q1.1 : ℝ), (q1.2 : ℝ)) := hb1.2.symm.trans hb2_neg.2
            have h1 : (p1.1 : ℝ) = q1.1 := congrArg Prod.fst heq
            have h2 : (p1.2 : ℝ) = q1.2 := congrArg Prod.snd heq
            exact Prod.ext (by exact_mod_cast h1) (by exact_mod_cast h2)
          simp only [hpq, beq_self_eq_true, ↓reduceIte, decide_eq_true_eq] at hagree
          rw [hb1.2, hpq, v1.evalR_cast_pt, v2.evalR_cast_pt, hagree]
        | cons q2 r2' =>
          cases r2' with
          | nil =>
            rw [hs2] at hb2_neg hagree
            dsimp only at hagree
            split_ifs at hagree with hout
            · exfalso
              simp only [Bool.or_eq_true, decide_eq_true_eq] at hout
              have ht_eq : (-(b : ℝ)) * z.1 + a * z.2 = (lineTangQ a b p1 : ℝ) := by
                rw [hb1.2]; unfold lineTangQ; push_cast; ring
              have hlo : (min (lineTangQ a b q1) (lineTangQ a b q2) : ℝ) ≤ (-(b : ℝ)) * z.1 + a * z.2 := by
                have hneg_max := hb2_neg.2.2.2
                have hcast_t : ∀ q : ℚ × ℚ, (lineTangQ (-a) (-b) q : ℝ) = -(lineTangQ a b q : ℝ) := fun q => by
                  unfold lineTangQ; push_cast; ring
                rw [hcast_t, hcast_t] at hneg_max
                have hm : -max (-(lineTangQ a b q1 : ℝ)) (-(lineTangQ a b q2 : ℝ)) =
                    min (lineTangQ a b q1 : ℝ) (lineTangQ a b q2 : ℝ) := by
                  rcases le_total (lineTangQ a b q1 : ℝ) (lineTangQ a b q2 : ℝ) with h | h
                  · rw [min_eq_left h, max_eq_left (neg_le_neg h), neg_neg]
                  · rw [min_eq_right h, max_eq_right (neg_le_neg h), neg_neg]
                push_cast at hneg_max ⊢; linarith
              have hhi : (-(b : ℝ)) * z.1 + a * z.2 ≤ (max (lineTangQ a b q1) (lineTangQ a b q2) : ℝ) := by
                have hneg_min := hb2_neg.2.2.1
                have hcast_t : ∀ q : ℚ × ℚ, (lineTangQ (-a) (-b) q : ℝ) = -(lineTangQ a b q : ℝ) := fun q => by
                  unfold lineTangQ; push_cast; ring
                rw [hcast_t, hcast_t] at hneg_min
                have hm : -min (-(lineTangQ a b q1 : ℝ)) (-(lineTangQ a b q2 : ℝ)) =
                    max (lineTangQ a b q1 : ℝ) (lineTangQ a b q2 : ℝ) := by
                  rcases le_total (lineTangQ a b q1 : ℝ) (lineTangQ a b q2 : ℝ) with h | h
                  · rw [max_eq_right h, min_eq_right (neg_le_neg h), neg_neg]
                  · rw [max_eq_left h, min_eq_left (neg_le_neg h), neg_neg]
                push_cast at hneg_min ⊢; linarith
              rcases hout with hlt | hgt
              · have hltR : (lineTangQ a b p1 : ℝ) < (min (lineTangQ a b q1) (lineTangQ a b q2) : ℝ) := by exact_mod_cast hlt
                linarith
              · have hgtR : (max (lineTangQ a b q1) (lineTangQ a b q2) : ℝ) < (lineTangQ a b p1 : ℝ) := by exact_mod_cast hgt
                linarith
            · rw [decide_eq_true_eq] at hagree
              rw [hb1.2, v1.evalR_cast_pt, v2.evalR_cast_pt, hagree]
          | cons _ _ => rw [hs2] at hagree; simp at hagree
    | cons p2 r1' =>
      cases r1' with
      | nil =>
        rw [hs1] at hb1 hagree
        cases hs2 : ptsOnLineQ a b c T2 with
        | nil => rw [hs2] at hb2_neg; exact False.elim hb2_neg
        | cons q1 r2 =>
          cases r2 with
          | nil =>
            rw [hs2] at hb2_neg hagree
            dsimp only at hagree
            split_ifs at hagree with hout
            · exfalso
              simp only [Bool.or_eq_true, decide_eq_true_eq] at hout
              have ht_eq : (-(b : ℝ)) * z.1 + a * z.2 = (lineTangQ a b q1 : ℝ) := by
                rw [hb2_neg.2]; unfold lineTangQ; push_cast; ring
              rcases hout with hlt | hgt
              · have hltR : (lineTangQ a b q1 : ℝ) < min (lineTangQ a b p1 : ℝ) (lineTangQ a b p2) := by
                  have : (lineTangQ a b q1 : ℝ) < ((min (lineTangQ a b p1) (lineTangQ a b p2) : ℚ) : ℝ) := by exact_mod_cast hlt
                  simpa [Rat.cast_min] using this
                linarith [hb1.2.2.1]
              · have hgtR : max (lineTangQ a b p1 : ℝ) (lineTangQ a b p2) < (lineTangQ a b q1 : ℝ) := by
                  have : ((max (lineTangQ a b p1) (lineTangQ a b p2) : ℚ) : ℝ) < (lineTangQ a b q1 : ℝ) := by exact_mod_cast hgt
                  simpa [Rat.cast_max] using this
                linarith [hb1.2.2.2]
            · rw [decide_eq_true_eq] at hagree
              rw [hb2_neg.2, v1.evalR_cast_pt, v2.evalR_cast_pt, hagree]
          | cons q2 r2' =>
            cases r2' with
            | nil =>
              rw [hs2] at hb2_neg hagree
              dsimp only at hagree
              -- Extract `[min(q1, q2), max(q1, q2)]` bounds on `tz = (-b) * z.1 + a * z.2`
              have hq1L : (a : ℝ) * q1.1 + b * q1.2 = c := by push_cast at hb2_neg; linarith [hb2_neg.1]
              have hq2L : (a : ℝ) * q2.1 + b * q2.2 = c := by push_cast at hb2_neg; linarith [hb2_neg.2.1]
              have hlo2 : min (lineTangQ a b q1 : ℝ) (lineTangQ a b q2) ≤ (-(b : ℝ)) * z.1 + a * z.2 := by
                have hneg_max := hb2_neg.2.2.2
                have hcast_t : ∀ q : ℚ × ℚ, (lineTangQ (-a) (-b) q : ℝ) = -(lineTangQ a b q : ℝ) := fun q => by
                  unfold lineTangQ; push_cast; ring
                rw [hcast_t, hcast_t] at hneg_max
                have hm : -max (-(lineTangQ a b q1 : ℝ)) (-(lineTangQ a b q2 : ℝ)) =
                    min (lineTangQ a b q1 : ℝ) (lineTangQ a b q2 : ℝ) := by
                  rcases le_total (lineTangQ a b q1 : ℝ) (lineTangQ a b q2 : ℝ) with h | h
                  · rw [min_eq_left h, max_eq_left (neg_le_neg h), neg_neg]
                  · rw [min_eq_right h, max_eq_right (neg_le_neg h), neg_neg]
                push_cast at hneg_max ⊢; linarith
              have hhi2 : (-(b : ℝ)) * z.1 + a * z.2 ≤ max (lineTangQ a b q1 : ℝ) (lineTangQ a b q2) := by
                have hneg_min := hb2_neg.2.2.1
                have hcast_t : ∀ q : ℚ × ℚ, (lineTangQ (-a) (-b) q : ℝ) = -(lineTangQ a b q : ℝ) := fun q => by
                  unfold lineTangQ; push_cast; ring
                rw [hcast_t, hcast_t] at hneg_min
                have hm : -min (-(lineTangQ a b q1 : ℝ)) (-(lineTangQ a b q2 : ℝ)) =
                    max (lineTangQ a b q1 : ℝ) (lineTangQ a b q2 : ℝ) := by
                  rcases le_total (lineTangQ a b q1 : ℝ) (lineTangQ a b q2 : ℝ) with h | h
                  · rw [max_eq_right h, min_eq_right (neg_le_neg h), neg_neg]
                  · rw [max_eq_left h, min_eq_left (neg_le_neg h), neg_neg]
                push_cast at hneg_min ⊢; linarith
              -- Set ordered endpoints `pa, pb` and `qa, qb`
              set pOrd := if lineTangQ a b p1 ≤ lineTangQ a b p2 then (p1, p2) else (p2, p1)
              set qOrd := if lineTangQ a b q1 ≤ lineTangQ a b q2 then (q1, q2) else (q2, q1)
              have hpOrd : (a : ℝ) * pOrd.1.1 + b * pOrd.1.2 = c ∧
                  (a : ℝ) * pOrd.2.1 + b * pOrd.2.2 = c ∧
                  (lineTangQ a b pOrd.1 : ℝ) = min (lineTangQ a b p1 : ℝ) (lineTangQ a b p2) ∧
                  (lineTangQ a b pOrd.2 : ℝ) = max (lineTangQ a b p1 : ℝ) (lineTangQ a b p2) := by
                dsimp only [pOrd]; split_ifs with h
                · have hR : (lineTangQ a b p1 : ℝ) ≤ lineTangQ a b p2 := by exact_mod_cast h
                  exact ⟨hb1.1, hb1.2.1, (min_eq_left hR).symm, (max_eq_right hR).symm⟩
                · have hR : (lineTangQ a b p2 : ℝ) ≤ lineTangQ a b p1 := by exact_mod_cast le_of_not_ge h
                  exact ⟨hb1.2.1, hb1.1, (min_eq_right hR).symm, (max_eq_left hR).symm⟩
              have hqOrd : (a : ℝ) * qOrd.1.1 + b * qOrd.1.2 = c ∧
                  (a : ℝ) * qOrd.2.1 + b * qOrd.2.2 = c ∧
                  (lineTangQ a b qOrd.1 : ℝ) = min (lineTangQ a b q1 : ℝ) (lineTangQ a b q2) ∧
                  (lineTangQ a b qOrd.2 : ℝ) = max (lineTangQ a b q1 : ℝ) (lineTangQ a b q2) := by
                dsimp only [qOrd]; split_ifs with h
                · have hR : (lineTangQ a b q1 : ℝ) ≤ lineTangQ a b q2 := by exact_mod_cast h
                  exact ⟨hq1L, hq2L, (min_eq_left hR).symm, (max_eq_right hR).symm⟩
                · have hR : (lineTangQ a b q2 : ℝ) ≤ lineTangQ a b q1 := by exact_mod_cast le_of_not_ge h
                  exact ⟨hq2L, hq1L, (min_eq_right hR).symm, (max_eq_left hR).symm⟩
              by_cases hout : lineTangQ a b pOrd.2 < lineTangQ a b qOrd.1 ∨
                  lineTangQ a b qOrd.2 < lineTangQ a b pOrd.1
              · exfalso
                rcases hout with hlt | hgt
                · have hltR : (lineTangQ a b pOrd.2 : ℝ) < lineTangQ a b qOrd.1 := by exact_mod_cast hlt
                  linarith [hb1.2.2.2, hlo2, hpOrd.2.2.2, hqOrd.2.2.1]
                · have hgtR : (lineTangQ a b qOrd.2 : ℝ) < lineTangQ a b pOrd.1 := by exact_mod_cast hgt
                  linarith [hb1.2.2.1, hhi2, hpOrd.2.2.1, hqOrd.2.2.2]
              · have houtB : (decide (lineTangQ a b pOrd.2 < lineTangQ a b qOrd.1) ||
                    decide (lineTangQ a b qOrd.2 < lineTangQ a b pOrd.1)) = false := by
                  rw [Bool.or_eq_false_iff, decide_eq_false_iff_not, decide_eq_false_iff_not]
                  exact not_or.mp hout
                change (if (decide (lineTangQ a b pOrd.2 < lineTangQ a b qOrd.1) ||
                    decide (lineTangQ a b qOrd.2 < lineTangQ a b pOrd.1)) = true then true
                  else
                    let loPt := if lineTangQ a b pOrd.1 ≤ lineTangQ a b qOrd.1 then qOrd.1 else pOrd.1
                    let hiPt := if lineTangQ a b pOrd.2 ≤ lineTangQ a b qOrd.2 then pOrd.2 else qOrd.2
                    decide (v1.evalQ loPt = v2.evalQ loPt) && decide (v1.evalQ hiPt = v2.evalQ hiPt)) = true at hagree
                rw [houtB] at hagree
                simp only [Bool.false_eq_true, ↓reduceIte, Bool.and_eq_true, decide_eq_true_eq] at hagree
                set loPt := if lineTangQ a b pOrd.1 ≤ lineTangQ a b qOrd.1 then qOrd.1 else pOrd.1
                set hiPt := if lineTangQ a b pOrd.2 ≤ lineTangQ a b qOrd.2 then pOrd.2 else qOrd.2
                have hloPtL : (a : ℝ) * loPt.1 + b * loPt.2 = c := by
                  dsimp only [loPt]; split_ifs
                  · exact hqOrd.1
                  · exact hpOrd.1
                have hhiPtL : (a : ℝ) * hiPt.1 + b * hiPt.2 = c := by
                  dsimp only [hiPt]; split_ifs
                  · exact hpOrd.2.1
                  · exact hqOrd.2.1
                have hloPt_le : (-(b : ℝ)) * loPt.1 + a * loPt.2 ≤ (-(b : ℝ)) * z.1 + a * z.2 := by
                  have hlt : (-(b : ℝ)) * loPt.1 + a * loPt.2 = (lineTangQ a b loPt : ℝ) := by
                    unfold lineTangQ; push_cast; ring
                  rw [hlt]; dsimp only [loPt]; split_ifs
                  · linarith [hlo2, hqOrd.2.2.1]
                  · linarith [hb1.2.2.1, hpOrd.2.2.1]
                have hhiPt_ge : (-(b : ℝ)) * z.1 + a * z.2 ≤ (-(b : ℝ)) * hiPt.1 + a * hiPt.2 := by
                  have hht : (-(b : ℝ)) * hiPt.1 + a * hiPt.2 = (lineTangQ a b hiPt : ℝ) := by
                    unfold lineTangQ; push_cast; ring
                  rw [hht]; dsimp only [hiPt]; split_ifs
                  · linarith [hb1.2.2.2, hpOrd.2.2.2]
                  · linarith [hhi2, hqOrd.2.2.2]
                exact affVec_eq_on_line_seg hneR hloPtL hhiPtL hL v1 v2 hagree.1 hagree.2 ⟨hloPt_le, hhiPt_ge⟩
            | cons _ _ => rw [hs2] at hagree; simp at hagree
      | cons _ _ =>
        rw [hs1] at hagree
        cases hs2 : ptsOnLineQ a b c T2 with
        | nil => rw [hs2] at hb2_neg; exact False.elim hb2_neg
        | cons _ _ => rw [hs2] at hagree; simp at hagree

/-- Soundness of `trisCompatQ`: `v1.evalR z = v2.evalR z` for every `z ∈ T1.set ∩ T2.set`! -/
theorem trisCompatQ_sound {T1 T2 : Tri2DRat} {v1 v2 : AffVecRat}
    (hchk : trisCompatQ T1 T2 v1 v2 = true)
    {z : ℝ × ℝ} (hz1 : z ∈ T1.toGeom.set) (hz2 : z ∈ T2.toGeom.set) :
    v1.evalR z = v2.evalR z := by
  simp only [trisCompatQ, Bool.or_eq_true, decide_eq_true_eq] at hchk
  rcases hchk with (((((((((((((h | h) | h) | h) | h) | h) | h) | h) | h) | h) | h) | h) | h) | h)
  · exfalso
    have h1 := Tri2DRat.le_xmaxQ hz1; have h2 := Tri2DRat.xminQ_le hz2
    have hlt : (T1.xmaxQ : ℝ) < T2.xminQ := by exact_mod_cast h
    linarith
  · exfalso
    have h1 := Tri2DRat.le_xmaxQ hz2; have h2 := Tri2DRat.xminQ_le hz1
    have hlt : (T2.xmaxQ : ℝ) < T1.xminQ := by exact_mod_cast h
    linarith
  · exfalso
    have h1 := Tri2DRat.le_ymaxQ hz1; have h2 := Tri2DRat.yminQ_le hz2
    have hlt : (T1.ymaxQ : ℝ) < T2.yminQ := by exact_mod_cast h
    linarith
  · exfalso
    have h1 := Tri2DRat.le_ymaxQ hz2; have h2 := Tri2DRat.yminQ_le hz1
    have hlt : (T2.ymaxQ : ℝ) < T1.yminQ := by exact_mod_cast h
    linarith
  · exact checkSepAndAgreeQ_sound h hz1 hz2
  · exact (checkSepAndAgreeQ_sound h hz2 hz1).symm
  · exact checkSepAndAgreeQ_sound h hz1 hz2
  · exact (checkSepAndAgreeQ_sound h hz2 hz1).symm
  · exact (checkSepAndAgreeQ_sound h hz2 hz1).symm
  · exact (checkSepAndAgreeQ_sound h hz2 hz1).symm
  · exact (checkSepAndAgreeQ_sound h hz2 hz1).symm
  · exact checkSepAndAgreeQ_sound h hz1 hz2
  · exact checkSepAndAgreeQ_sound h hz1 hz2
  · exact checkSepAndAgreeQ_sound h hz1 hz2

/-! ### Sweep-Line Global Compatibility & `PiecewiseC1Field` Construction -/

/-- A triangle carrying a `P₁` velocity/displacement field. -/
structure KinTriVel where
  tri : Tri2DRat
  vel : AffVecRat
  deriving DecidableEq, Repr

/-- Sweep-line inner compatibility scan: terminates once `c.tri.xmaxQ < c2.tri.xminQ` (strict!). -/
def checkCompatAgainstTail (c : KinTriVel) : List KinTriVel → Bool
  | [] => true
  | c2 :: rest =>
      if c.tri.xmaxQ < c2.tri.xminQ then true
      else trisCompatQ c.tri c2.tri c.vel c2.vel && checkCompatAgainstTail c rest

def checkCompatLoop : List KinTriVel → Bool
  | [] => true
  | c :: rest => checkCompatAgainstTail c rest && checkCompatLoop rest

/-- Fast `O(N · overlap)` global compatibility check on a `xminQ`-sorted list of `(T, v)` cells. -/
def checkCompatSorted (cs : List KinTriVel) : Bool :=
  Tri2DRat.checkSortedXmin (cs.map KinTriVel.tri) && checkCompatLoop cs

lemma checkCompatAgainstTail_sound {c : KinTriVel} {rest : List KinTriVel}
    (hsort : Tri2DRat.checkSortedXmin (rest.map KinTriVel.tri) = true)
    (hchk : checkCompatAgainstTail c rest = true) :
    ∀ u ∈ rest, ∀ z ∈ c.tri.toGeom.set, z ∈ u.tri.toGeom.set → c.vel.evalR z = u.vel.evalR z := by
  induction rest with
  | nil => intro u hu; simp at hu
  | cons c2 tl ih =>
    unfold checkCompatAgainstTail at hchk
    split_ifs at hchk with hlt
    · intro u hu z hzc hzu
      exfalso
      have hmin : c2.tri.xminQ ≤ u.tri.xminQ := by
        rcases List.mem_cons.mp hu with rfl | htl
        · exact le_rfl
        · exact Tri2DRat.checkSortedXmin_head_le hsort u.tri (List.mem_map.mpr ⟨u, htl, rfl⟩)
      have h1 := Tri2DRat.le_xmaxQ hzc
      have h2 := Tri2DRat.xminQ_le hzu
      have hltR : (c.tri.xmaxQ : ℝ) < u.tri.xminQ := by exact_mod_cast lt_of_lt_of_le hlt hmin
      linarith
    · simp only [Bool.and_eq_true] at hchk
      intro u hu z hzc hzu
      rcases List.mem_cons.mp hu with rfl | htl
      · exact trisCompatQ_sound hchk.1 hzc hzu
      · exact ih (Tri2DRat.checkSortedXmin_tail hsort) hchk.2 u htl z hzc hzu

theorem checkCompatSorted_sound {cs : List KinTriVel} (hchk : checkCompatSorted cs = true) :
    ∀ c1 ∈ cs, ∀ c2 ∈ cs, ∀ z ∈ c1.tri.toGeom.set, z ∈ c2.tri.toGeom.set →
      c1.vel.evalR z = c2.vel.evalR z := by
  simp only [checkCompatSorted, Bool.and_eq_true] at hchk
  rcases hchk with ⟨hsort, hloop⟩
  induction cs with
  | nil => intro c1 hc1; simp at hc1
  | cons hd tl ih =>
    simp only [checkCompatLoop, Bool.and_eq_true] at hloop
    have hsort_tail := Tri2DRat.checkSortedXmin_tail hsort
    have hhd := checkCompatAgainstTail_sound hsort_tail hloop.1
    have htl := ih hsort_tail hloop.2
    intro c1 hc1 c2 hc2 z hz1 hz2
    rcases List.mem_cons.mp hc1 with rfl | h1
    · rcases List.mem_cons.mp hc2 with rfl | h2
      · rfl
      · exact hhd c2 h2 z hz1 hz2
    · rcases List.mem_cons.mp hc2 with rfl | h2
      · exact (hhd c1 h1 z hz2 hz1).symm
      · exact htl c1 h1 c2 h2 z hz1 hz2

/-- Canonical globally continuous velocity evaluation on `listUnionSet (cs.map (·.tri))`. -/
noncomputable def evalMeshVel : List KinTriVel → ℝ × ℝ → ℝ × ℝ
  | [], _ => (0, 0)
  | c :: rest, z =>
      haveI := Classical.propDecidable
      if z ∈ c.tri.toGeom.set then c.vel.evalR z else evalMeshVel rest z

/-- Canonical piecewise-constant symmetric gradient of `evalMeshVel`. -/
noncomputable def evalMeshStrain : List KinTriVel → ℝ × ℝ → Sym2
  | [], _ => Sym2.zero
  | c :: rest, z =>
      haveI := Classical.propDecidable
      if z ∈ c.tri.toGeom.set then c.vel.strainQ.toReal else evalMeshStrain rest z

theorem evalMeshVel_eq_on_cell {cs : List KinTriVel}
    (hcompat : ∀ c1 ∈ cs, ∀ c2 ∈ cs, ∀ z ∈ c1.tri.toGeom.set, z ∈ c2.tri.toGeom.set →
      c1.vel.evalR z = c2.vel.evalR z)
    {c : KinTriVel} (hc : c ∈ cs) {z : ℝ × ℝ} (hz : z ∈ c.tri.toGeom.set) :
    evalMeshVel cs z = c.vel.evalR z := by
  induction cs with
  | nil => simp at hc
  | cons hd tl ih =>
    simp only [evalMeshVel]
    split_ifs with hhd
    · exact hcompat hd (by simp) c hc z hhd hz
    · rcases List.mem_cons.mp hc with rfl | htl
      · exact absurd hz hhd
      · exact ih (fun a ha b hb => hcompat a (by simp [ha]) b (by simp [hb])) htl

theorem evalMeshVel_continuousOn {cs : List KinTriVel}
    (hcompat : ∀ c1 ∈ cs, ∀ c2 ∈ cs, ∀ z ∈ c1.tri.toGeom.set, z ∈ c2.tri.toGeom.set →
      c1.vel.evalR z = c2.vel.evalR z) :
    ContinuousOn (evalMeshVel cs) (Tri2DRat.listUnionSet (cs.map KinTriVel.tri)) := by
  have haux : ∀ (sub : List KinTriVel), (∀ c ∈ sub, c ∈ cs) →
      ContinuousOn (evalMeshVel cs) (Tri2DRat.listUnionSet (sub.map KinTriVel.tri)) := by
    intro sub
    induction sub with
    | nil => intro _; simp [Tri2DRat.listUnionSet]
    | cons hd tl ih =>
      intro hmem
      simp only [List.map_cons, Tri2DRat.listUnionSet]
      have hhd_cont : ContinuousOn (evalMeshVel cs) hd.tri.toGeom.set :=
        hd.vel.contDiff.continuous.continuousOn.congr
          fun z hz => evalMeshVel_eq_on_cell hcompat (hmem hd (by simp)) hz
      have htl_cont : ContinuousOn (evalMeshVel cs) (Tri2DRat.listUnionSet (tl.map KinTriVel.tri)) :=
        ih fun c hc => hmem c (by simp [hc])
      exact hhd_cont.union_of_isClosed htl_cont
        hd.tri.toGeom.isCompact_set.isClosed
        (Tri2DRat.isCompact_listUnionSet (tl.map KinTriVel.tri)).isClosed
  exact haux cs fun _ h => h

/-- All 3 edge affine lines of a positively oriented triangle `T` (used for `PiecewiseC1Field.lines`). -/
def triEdgeLines (T : Tri2DRat) (hpos : 0 < T.det2Q) : List GeomTri2D.AffineLine2D :=
  let G := T.toGeom
  let hp := Tri2DRat.pos_of_det2Q_pos hpos
  let mkLine := fun (p q : ℝ × ℝ) (hne : p ≠ q) =>
    let a := -(q.2 - p.2)
    let b := q.1 - p.1
    let c := a * p.1 + b * p.2
    ({ a := a, b := b, c := c, nontrivial := by
        by_contra h; push Not at h; apply hne; ext <;> linarith [h.1, h.2] } : GeomTri2D.AffineLine2D)
  [mkLine G.v0 G.v1 (by intro heq; unfold GeomTri2D.det2 at hp; rw [heq] at hp; linarith),
   mkLine G.v1 G.v2 (by intro heq; unfold GeomTri2D.det2 at hp; rw [heq] at hp; linarith),
   mkLine G.v2 G.v0 (by intro heq; unfold GeomTri2D.det2 at hp; rw [heq] at hp; linarith)]

private lemma volume_union_lines_zero (Ls : List GeomTri2D.AffineLine2D) :
    volume (⋃ L ∈ Ls, {z : ℝ × ℝ | L.eval z = 0}) = 0 := by
  induction Ls with
  | nil => simp
  | cons L rest ih =>
    have heq : (⋃ L' ∈ L :: rest, {z : ℝ × ℝ | L'.eval z = 0}) =
        {z : ℝ × ℝ | L.eval z = 0} ∪ (⋃ L' ∈ rest, {z : ℝ × ℝ | L'.eval z = 0}) := by
      ext z; simp
    rw [heq]
    have hL : volume {z : ℝ × ℝ | L.eval z = 0} = 0 := by
      have hset : {z : ℝ × ℝ | L.eval z = 0} = {z : ℝ × ℝ | L.a * z.1 + L.b * z.2 = L.c} := by
        ext z; simp [GeomTri2D.AffineLine2D.eval, sub_eq_zero]
      rw [hset]
      exact GeomTri2D.volume_affine_line_eq_zero L.a L.b L.c L.nontrivial
    exact measure_union_null hL ih

private def collectLines (cs : List KinTriVel) (hpos : ∀ c ∈ cs, 0 < c.tri.det2Q) :
    { Ls : List GeomTri2D.AffineLine2D //
      ∀ c ∈ cs, ∀ (h : 0 < c.tri.det2Q), ∀ L ∈ triEdgeLines c.tri h, L ∈ Ls } := by
  induction cs with
  | nil => exact ⟨[], fun _ hc => by simp at hc⟩
  | cons hd tl ih =>
    rcases ih (fun c hc => hpos c (by simp [hc])) with ⟨Ls_tl, htl⟩
    refine ⟨triEdgeLines hd.tri (hpos hd (by simp)) ++ Ls_tl, ?_⟩
    intro c hc h L hL
    rcases List.mem_cons.mp hc with rfl | hmem
    · exact List.mem_append_left _ hL
    · exact List.mem_append_right _ (htl c hmem h L hL)

private lemma exists_cell_of_mem_listUnionSet {cs : List KinTriVel} {z : ℝ × ℝ}
    (hz : z ∈ Tri2DRat.listUnionSet (cs.map KinTriVel.tri)) :
    ∃ c ∈ cs, z ∈ c.tri.toGeom.set := by
  induction cs with
  | nil => simp [Tri2DRat.listUnionSet] at hz
  | cons hd tl ih =>
    simp only [List.map_cons, Tri2DRat.listUnionSet, Set.mem_union] at hz
    rcases hz with h1 | h2
    · exact ⟨hd, by simp, h1⟩
    · rcases ih h2 with ⟨c, hc, hzc⟩
      exact ⟨c, by simp [hc], hzc⟩

/-- **Unstructured `P₁` Field Realization (`meshKinToField`):**
Any compatible, positively oriented, pairwise-disjoint unstructured `P₁` mesh constructs a genuine
mesh-independent `PiecewiseC1Field Ω` on `Ω = listUnionSet (cs.map (·.tri))`! -/
noncomputable def meshKinToField (cs : List KinTriVel)
    (hpos : ∀ c ∈ cs, 0 < c.tri.det2Q)
    (hpw : (cs.map KinTriVel.tri).Pairwise (fun T1 T2 => AEDisjoint volume T1.toGeom.set T2.toGeom.set))
    (hcompat : ∀ c1 ∈ cs, ∀ c2 ∈ cs, ∀ z ∈ c1.tri.toGeom.set, z ∈ c2.tri.toGeom.set →
      c1.vel.evalR z = c2.vel.evalR z) :
    PiecewiseC1Field (Tri2DRat.listUnionSet (cs.map KinTriVel.tri)) where
  val := evalMeshVel cs
  strain := evalMeshStrain cs
  cont := evalMeshVel_continuousOn hcompat
  lines := (collectLines cs hpos).1
  piecewise_c1 := by
    intro S hSpos hSsub hSside
    let Ls := (collectLines cs hpos).1
    have hLs_mem := (collectLines cs hpos).2
    -- Since `volume S.set > 0` and `volume (⋃ L ∈ Ls, {L = 0}) = 0`, pick `z0 ∈ S.set` off all lines!
    have hSvol : 0 < volume S.set := by
      rw [Tri2DRat.volume_set S hSpos]
      exact ENNReal.ofReal_pos.mpr (by linarith)
    have hZnull : volume (⋃ L ∈ Ls, {z : ℝ × ℝ | L.eval z = 0}) = 0 := volume_union_lines_zero Ls
    have hne_diff : (S.set \ (⋃ L ∈ Ls, {z : ℝ × ℝ | L.eval z = 0})).Nonempty := by
      by_contra hempty
      rw [Set.not_nonempty_iff_eq_empty] at hempty
      have hsubZ : S.set ⊆ ⋃ L ∈ Ls, {z : ℝ × ℝ | L.eval z = 0} := Set.sdiff_eq_empty.mp hempty
      exact hSvol.ne' (measure_mono_null hsubZ hZnull)
    rcases hne_diff with ⟨z0, hz0S, hz0off⟩
    rcases exists_cell_of_mem_listUnionSet (hSsub hz0S) with ⟨c, hc, hz0c⟩
    have hcpos : 0 < c.tri.det2Q := hpos c hc
    have hGpos : 0 < c.tri.toGeom.det2 := Tri2DRat.pos_of_det2Q_pos hcpos
    -- On `z0 ∈ c.tri.toGeom.set`, all 3 edge orientations of `c.tri` are `≥ 0` and `≠ 0` (since `z0 ∉ Ls`), hence `> 0`!
    have hside_ge : ∀ L ∈ triEdgeLines c.tri hcpos,
        0 < L.eval z0 → ∀ z ∈ S.set, 0 ≤ L.eval z := by
      intro L hL hpos0
      have hL_in : L ∈ Ls := hLs_mem c hc hcpos L hL
      rcases hSside L hL_in with hle | hge
      · exfalso; linarith [hle z0 hz0S]
      · exact hge
    -- Show `S.set ⊆ c.tri.toGeom.set`!
    have hS_in_c : S.set ⊆ c.tri.toGeom.set := by
      intro z hz
      -- Extract the 3 edge lines from `triEdgeLines c.tri hcpos`
      have hL0 : (triEdgeLines c.tri hcpos)[0]'(by simp [triEdgeLines]) ∈ triEdgeLines c.tri hcpos :=
        List.getElem_mem _
      have hL1 : (triEdgeLines c.tri hcpos)[1]'(by simp [triEdgeLines]) ∈ triEdgeLines c.tri hcpos :=
        List.getElem_mem _
      have hL2 : (triEdgeLines c.tri hcpos)[2]'(by simp [triEdgeLines]) ∈ triEdgeLines c.tri hcpos :=
        List.getElem_mem _
      have hne0 : ((triEdgeLines c.tri hcpos)[0]'(by simp [triEdgeLines])).eval z0 ≠ 0 := by
        intro heq; exact hz0off (Set.mem_biUnion (hLs_mem c hc hcpos _ hL0) heq)
      have hne1 : ((triEdgeLines c.tri hcpos)[1]'(by simp [triEdgeLines])).eval z0 ≠ 0 := by
        intro heq; exact hz0off (Set.mem_biUnion (hLs_mem c hc hcpos _ hL1) heq)
      have hne2 : ((triEdgeLines c.tri hcpos)[2]'(by simp [triEdgeLines])).eval z0 ≠ 0 := by
        intro heq; exact hz0off (Set.mem_biUnion (hLs_mem c hc hcpos _ hL2) heq)
      have he0 : ∀ w, ((triEdgeLines c.tri hcpos)[0]'(by simp [triEdgeLines])).eval w =
          Tri2DRat.edgeOrientR c.tri.toGeom.v0 c.tri.toGeom.v1 w := fun w => by
        simp only [triEdgeLines, GeomTri2D.AffineLine2D.eval, List.getElem_cons_zero]
        unfold Tri2DRat.edgeOrientR; ring
      have he1 : ∀ w, ((triEdgeLines c.tri hcpos)[1]'(by simp [triEdgeLines])).eval w =
          Tri2DRat.edgeOrientR c.tri.toGeom.v1 c.tri.toGeom.v2 w := fun w => by
        simp only [triEdgeLines, GeomTri2D.AffineLine2D.eval, List.getElem_cons_succ, List.getElem_cons_zero]
        unfold Tri2DRat.edgeOrientR; ring
      have he2 : ∀ w, ((triEdgeLines c.tri hcpos)[2]'(by simp [triEdgeLines])).eval w =
          Tri2DRat.edgeOrientR c.tri.toGeom.v2 c.tri.toGeom.v0 w := fun w => by
        simp only [triEdgeLines, GeomTri2D.AffineLine2D.eval, List.getElem_cons_succ, List.getElem_cons_zero]
        unfold Tri2DRat.edgeOrientR; ring
      have hge0z0 : 0 ≤ Tri2DRat.edgeOrientR c.tri.toGeom.v0 c.tri.toGeom.v1 z0 := by
        rcases hz0c with ⟨⟨u, v⟩, ⟨hu, hv, huv⟩, rfl⟩
        exact Tri2DRat.edgeOrientR_map_ge hu hv huv (by unfold Tri2DRat.edgeOrientR; linarith)
          (by unfold Tri2DRat.edgeOrientR; linarith)
          (by unfold GeomTri2D.det2 at hGpos; unfold Tri2DRat.edgeOrientR; linarith)
      have hge1z0 : 0 ≤ Tri2DRat.edgeOrientR c.tri.toGeom.v1 c.tri.toGeom.v2 z0 := by
        rcases hz0c with ⟨⟨u, v⟩, ⟨hu, hv, huv⟩, rfl⟩
        exact Tri2DRat.edgeOrientR_map_ge hu hv huv
          (by unfold GeomTri2D.det2 at hGpos; unfold Tri2DRat.edgeOrientR; linarith)
          (by unfold Tri2DRat.edgeOrientR; linarith) (by unfold Tri2DRat.edgeOrientR; linarith)
      have hge2z0 : 0 ≤ Tri2DRat.edgeOrientR c.tri.toGeom.v2 c.tri.toGeom.v0 z0 := by
        rcases hz0c with ⟨⟨u, v⟩, ⟨hu, hv, huv⟩, rfl⟩
        exact Tri2DRat.edgeOrientR_map_ge hu hv huv (by unfold Tri2DRat.edgeOrientR; linarith)
          (by unfold GeomTri2D.det2 at hGpos; unfold Tri2DRat.edgeOrientR; linarith)
          (by unfold Tri2DRat.edgeOrientR; linarith)
      have h0z : 0 ≤ Tri2DRat.edgeOrientR c.tri.toGeom.v0 c.tri.toGeom.v1 z := by
        rw [← he0]
        exact hside_ge _ hL0 (lt_of_le_of_ne (by rwa [he0]) hne0.symm) z hz
      have h1z : 0 ≤ Tri2DRat.edgeOrientR c.tri.toGeom.v1 c.tri.toGeom.v2 z := by
        rw [← he1]
        exact hside_ge _ hL1 (lt_of_le_of_ne (by rwa [he1]) hne1.symm) z hz
      have h2z : 0 ≤ Tri2DRat.edgeOrientR c.tri.toGeom.v2 c.tri.toGeom.v0 z := by
        rw [← he2]
        exact hside_ge _ hL2 (lt_of_le_of_ne (by rwa [he2]) hne2.symm) z hz
      exact Tri2DRat.mem_geom_set_of_edgeOrientR_nonneg hGpos h0z h1z h2z
    -- Now on `S.set ⊆ c.tri.toGeom.set`, `evalMeshVel = c.vel.evalR` and `evalMeshStrain = symGrad c.vel.evalR` a.e.!
    refine ⟨c.vel.evalR, Set.univ, isOpen_univ, Set.subset_univ _, c.vel.contDiff.contDiffOn, ?_, ?_⟩
    · intro z hz
      exact (evalMeshVel_eq_on_cell hcompat hc (hS_in_c hz)).symm
    · -- `evalMeshStrain cs = c.vel.strainQ.toReal = symGrad c.vel.evalR` a.e. on `c.tri.toGeom.set`, hence on `S.set`!
      have hae_c : ∀ᵐ z ∂(volume.restrict c.tri.toGeom.set),
          evalMeshStrain cs z = c.vel.strainQ.toReal := by
        clear hS_in_c hside_ge hLs_mem Ls hSsub hSside hSvol hZnull z0 hz0S hz0off hz0c hcpos hGpos
        induction cs with
        | nil => simp at hc
        | cons hd tl ih =>
          simp only [List.map_cons, List.pairwise_cons] at hpw
          rcases List.mem_cons.mp hc with rfl | htl
          · filter_upwards [ae_restrict_mem c.tri.toGeom.measurableSet_set] with z hz
            simp only [evalMeshStrain, hz, ↓reduceIte]
          · have hdisj : AEDisjoint volume hd.tri.toGeom.set c.tri.toGeom.set :=
              hpw.1 c.tri (List.mem_map.mpr ⟨c, htl, rfl⟩)
            have hnot : ∀ᵐ z ∂(volume.restrict c.tri.toGeom.set), z ∉ hd.tri.toGeom.set := by
              rw [ae_restrict_iff' c.tri.toGeom.measurableSet_set]
              have hnull : volume (c.tri.toGeom.set ∩ hd.tri.toGeom.set) = 0 := by
                rw [Set.inter_comm]; exact hdisj
              filter_upwards [compl_mem_ae_iff.mpr hnull] with z hz hzc hzh
              exact hz ⟨hzc, hzh⟩
            filter_upwards [hnot, ih (fun a ha => hpos a (by simp [ha])) hpw.2
              (fun a ha b hb => hcompat a (by simp [ha]) b (by simp [hb])) htl] with z hnh htl_eq
            simp only [evalMeshStrain, hnh, ↓reduceIte, htl_eq]
      have hae_S : ∀ᵐ z ∂(volume.restrict S.set), evalMeshStrain cs z = c.vel.strainQ.toReal :=
        ae_restrict_of_ae_restrict_of_subset hS_in_c hae_c
      filter_upwards [hae_S] with z hz
      rw [hz, c.vel.symGrad_eq]

end UnifiedContinuum
