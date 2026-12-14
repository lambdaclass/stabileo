import UnifiedContinuum.TriangleRefinement
import UnifiedContinuum.AffineMaterials2D

/-!
# Arbitrary 2D Polygonal Domains & Mesh-Independent Simplicial Refinement (`MeshDomain2D`)

This module replaces rectangular BSP domains (`RatBox2D`/`BoxTree2D`) with **arbitrary 2D
polygonal domains** defined by a small coarse rational triangulation `coarse : List Tri2DRat`
(e.g., 2 triangles for a square, 6 triangles for an L-bracket, `2 N` triangles for a polygonal
masonry arch, or 8 triangles for a perforated plate with a polygonal hole).

Any independent unstructured fine triangulation (e.g., separate static and kinematic meshes
exported from `scikit-fem` / `Clarabel`) is verified against `coarse` via `checkRefinesDomain`:
1. Every fine triangle `T` has strictly positive signed area `T.det2Q > 0`.
2. Every fine triangle `T` lies inside its coarse parent `C` (exact rational barycentric check).
3. Fine triangles within each coarse parent are pairwise `AEDisjoint` (verified in `O(N · overlap)`
   via an `xmin`-sorted sweep-line + exact 6-edge separating-axis test, backed by
   `GeomTri2D.aeDisjoint_of_separating_line`).
4. Exact rational area conservation `(fs.map Tri2DRat.det2Q).sum = C.det2Q`.

From containment + pairwise a.e.-disjointness + exact area conservation, Mathlib measure theory
proves `listUnionSet fs =ᵐ[volume] C.toGeom.set` and global Bochner integral assembly:
```
∫ z in domainSet coarse, g z = (fine.map fun T => ∫ z in T.toGeom.set, g z).sum
```
with zero mesh alignment assumptions between static and kinematic certificates.
-/

namespace UnifiedContinuum

open MeasureTheory Set Filter
open scoped Topology

/-! ## 1. Exact Rational Triangle (`Tri2DRat`) & Exact Lebesgue Measure -/

/-- Exact rational 2D triangle `(v0, v1, v2)` (positively oriented when `det2Q > 0`). -/
structure Tri2DRat where
  v0 : ℚ × ℚ
  v1 : ℚ × ℚ
  v2 : ℚ × ℚ
  deriving DecidableEq, Repr

namespace Tri2DRat

/-- Twice the signed area `(v1 - v0) × (v2 - v0)` in exact `ℚ`. -/
def det2Q (T : Tri2DRat) : ℚ :=
  (T.v1.1 - T.v0.1) * (T.v2.2 - T.v0.2) - (T.v1.2 - T.v0.2) * (T.v2.1 - T.v0.1)

/-- Real geometric triangle in `ℝ²`. -/
def toGeom (T : Tri2DRat) : GeomTri2D :=
  ⟨((T.v0.1 : ℝ), (T.v0.2 : ℝ)), ((T.v1.1 : ℝ), (T.v1.2 : ℝ)), ((T.v2.1 : ℝ), (T.v2.2 : ℝ))⟩

lemma det2_toGeom (T : Tri2DRat) : T.toGeom.det2 = (T.det2Q : ℝ) := by
  unfold toGeom det2Q GeomTri2D.det2
  push_cast
  ring

lemma pos_of_det2Q_pos {T : Tri2DRat} (h : 0 < T.det2Q) : 0 < T.toGeom.det2 := by
  rw [T.det2_toGeom]; exact_mod_cast h

/-- Exact 2D Lebesgue measure of a positively oriented triangle `T`: `volume T.set = det2 / 2`. -/
theorem volume_set (T : GeomTri2D) (hpos : 0 < T.det2) :
    volume T.set = ENNReal.ofReal (T.det2 / 2) := by
  have h1 := T.triangle_integral_const hpos 1
  rw [setIntegral_const, smul_eq_mul, mul_one, one_mul] at h1
  have hfin : volume T.set ≠ ⊤ := T.isCompact_set.measure_lt_top.ne
  rw [← ENNReal.ofReal_toReal hfin]
  exact congrArg ENNReal.ofReal h1

lemma volume_toGeom_set {T : Tri2DRat} (h : 0 < T.det2Q) :
    volume T.toGeom.set = ENNReal.ofReal ((T.det2Q : ℝ) / 2) := by
  rw [volume_set T.toGeom (pos_of_det2Q_pos h), det2_toGeom]

/-- Axis-aligned bounding-box extrema of `T` in exact `ℚ`. -/
def xminQ (T : Tri2DRat) : ℚ := min T.v0.1 (min T.v1.1 T.v2.1)
def xmaxQ (T : Tri2DRat) : ℚ := max T.v0.1 (max T.v1.1 T.v2.1)
def yminQ (T : Tri2DRat) : ℚ := min T.v0.2 (min T.v1.2 T.v2.2)
def ymaxQ (T : Tri2DRat) : ℚ := max T.v0.2 (max T.v1.2 T.v2.2)

private lemma affine_ge_of_verts {a b c u v m : ℝ}
    (hu : 0 ≤ u) (hv : 0 ≤ v) (huv : u + v ≤ 1)
    (h0 : m ≤ a) (h1 : m ≤ b) (h2 : m ≤ c) :
    m ≤ a + (b - a) * u + (c - a) * v := by
  have hw : 0 ≤ 1 - u - v := by linarith
  have heq : a + (b - a) * u + (c - a) * v - m =
      (1 - u - v) * (a - m) + u * (b - m) + v * (c - m) := by ring
  nlinarith

private lemma affine_le_of_verts {a b c u v M : ℝ}
    (hu : 0 ≤ u) (hv : 0 ≤ v) (huv : u + v ≤ 1)
    (h0 : a ≤ M) (h1 : b ≤ M) (h2 : c ≤ M) :
    a + (b - a) * u + (c - a) * v ≤ M := by
  have hw : 0 ≤ 1 - u - v := by linarith
  have heq : M - (a + (b - a) * u + (c - a) * v) =
      (1 - u - v) * (M - a) + u * (M - b) + v * (M - c) := by ring
  nlinarith

lemma xminQ_le {T : Tri2DRat} {z : ℝ × ℝ} (hz : z ∈ T.toGeom.set) :
    (T.xminQ : ℝ) ≤ z.1 := by
  rcases hz with ⟨⟨u, v⟩, ⟨hu, hv, huv⟩, rfl⟩
  have h0 : (T.xminQ : ℝ) ≤ (T.v0.1 : ℝ) := by
    exact_mod_cast min_le_left T.v0.1 (min T.v1.1 T.v2.1)
  have h1 : (T.xminQ : ℝ) ≤ (T.v1.1 : ℝ) := by
    exact_mod_cast (min_le_right T.v0.1 (min T.v1.1 T.v2.1)).trans (min_le_left T.v1.1 T.v2.1)
  have h2 : (T.xminQ : ℝ) ≤ (T.v2.1 : ℝ) := by
    exact_mod_cast (min_le_right T.v0.1 (min T.v1.1 T.v2.1)).trans (min_le_right T.v1.1 T.v2.1)
  simpa only [toGeom, GeomTri2D.map] using affine_ge_of_verts hu hv huv h0 h1 h2

lemma le_xmaxQ {T : Tri2DRat} {z : ℝ × ℝ} (hz : z ∈ T.toGeom.set) :
    z.1 ≤ (T.xmaxQ : ℝ) := by
  rcases hz with ⟨⟨u, v⟩, ⟨hu, hv, huv⟩, rfl⟩
  have h0 : (T.v0.1 : ℝ) ≤ (T.xmaxQ : ℝ) := by
    exact_mod_cast le_max_left T.v0.1 (max T.v1.1 T.v2.1)
  have h1 : (T.v1.1 : ℝ) ≤ (T.xmaxQ : ℝ) := by
    exact_mod_cast (le_max_left T.v1.1 T.v2.1).trans (le_max_right T.v0.1 (max T.v1.1 T.v2.1))
  have h2 : (T.v2.1 : ℝ) ≤ (T.xmaxQ : ℝ) := by
    exact_mod_cast (le_max_right T.v1.1 T.v2.1).trans (le_max_right T.v0.1 (max T.v1.1 T.v2.1))
  simpa only [toGeom, GeomTri2D.map] using affine_le_of_verts hu hv huv h0 h1 h2

lemma yminQ_le {T : Tri2DRat} {z : ℝ × ℝ} (hz : z ∈ T.toGeom.set) :
    (T.yminQ : ℝ) ≤ z.2 := by
  rcases hz with ⟨⟨u, v⟩, ⟨hu, hv, huv⟩, rfl⟩
  have h0 : (T.yminQ : ℝ) ≤ (T.v0.2 : ℝ) := by
    exact_mod_cast min_le_left T.v0.2 (min T.v1.2 T.v2.2)
  have h1 : (T.yminQ : ℝ) ≤ (T.v1.2 : ℝ) := by
    exact_mod_cast (min_le_right T.v0.2 (min T.v1.2 T.v2.2)).trans (min_le_left T.v1.2 T.v2.2)
  have h2 : (T.yminQ : ℝ) ≤ (T.v2.2 : ℝ) := by
    exact_mod_cast (min_le_right T.v0.2 (min T.v1.2 T.v2.2)).trans (min_le_right T.v1.2 T.v2.2)
  simpa only [toGeom, GeomTri2D.map] using affine_ge_of_verts hu hv huv h0 h1 h2

lemma le_ymaxQ {T : Tri2DRat} {z : ℝ × ℝ} (hz : z ∈ T.toGeom.set) :
    z.2 ≤ (T.ymaxQ : ℝ) := by
  rcases hz with ⟨⟨u, v⟩, ⟨hu, hv, huv⟩, rfl⟩
  have h0 : (T.v0.2 : ℝ) ≤ (T.ymaxQ : ℝ) := by
    exact_mod_cast le_max_left T.v0.2 (max T.v1.2 T.v2.2)
  have h1 : (T.v1.2 : ℝ) ≤ (T.ymaxQ : ℝ) := by
    exact_mod_cast (le_max_left T.v1.2 T.v2.2).trans (le_max_right T.v0.2 (max T.v1.2 T.v2.2))
  have h2 : (T.v2.2 : ℝ) ≤ (T.ymaxQ : ℝ) := by
    exact_mod_cast (le_max_right T.v1.2 T.v2.2).trans (le_max_right T.v0.2 (max T.v1.2 T.v2.2))
  simpa only [toGeom, GeomTri2D.map] using affine_le_of_verts hu hv huv h0 h1 h2

/-! ## 2. Exact Rational Containment (`triSubsetQ`) & Edge-Separating-Axis Disjointness -/

/-- Exact 2D signed orientation `(q - p) × (r - p)` in `ℚ`. -/
def edgeOrientQ (p q r : ℚ × ℚ) : ℚ :=
  (q.1 - p.1) * (r.2 - p.2) - (q.2 - p.2) * (r.1 - p.1)

/-- Real 2D signed orientation `(q - p) × (r - p)` in `ℝ`. -/
def edgeOrientR (p q r : ℝ × ℝ) : ℝ :=
  (q.1 - p.1) * (r.2 - p.2) - (q.2 - p.2) * (r.1 - p.1)

lemma edgeOrientR_cast (p q r : ℚ × ℚ) :
    edgeOrientR ((p.1 : ℝ), (p.2 : ℝ)) ((q.1 : ℝ), (q.2 : ℝ)) ((r.1 : ℝ), (r.2 : ℝ)) =
      (edgeOrientQ p q r : ℝ) := by
  unfold edgeOrientR edgeOrientQ; push_cast; ring

/-- Exact barycentric point-in-triangle check for a positively oriented triangle `C`. -/
def ptInTriQ (C : Tri2DRat) (p : ℚ × ℚ) : Bool :=
  decide (0 ≤ edgeOrientQ C.v0 C.v1 p) &&
  decide (0 ≤ edgeOrientQ C.v1 C.v2 p) &&
  decide (0 ≤ edgeOrientQ C.v2 C.v0 p)

/-- Exact triangle containment check: all 3 vertices of `T` lie in positively oriented `C`. -/
def triSubsetQ (T C : Tri2DRat) : Bool :=
  ptInTriQ C T.v0 && ptInTriQ C T.v1 && ptInTriQ C T.v2

lemma edgeOrientR_map_ge {p q : ℝ × ℝ} {T : GeomTri2D} {u v : ℝ}
    (hu : 0 ≤ u) (hv : 0 ≤ v) (huv : u + v ≤ 1)
    (h0 : 0 ≤ edgeOrientR p q T.v0)
    (h1 : 0 ≤ edgeOrientR p q T.v1)
    (h2 : 0 ≤ edgeOrientR p q T.v2) :
    0 ≤ edgeOrientR p q (T.map (u, v)) := by
  have heq : edgeOrientR p q (T.map (u, v)) =
      (1 - u - v) * edgeOrientR p q T.v0 + u * edgeOrientR p q T.v1 + v * edgeOrientR p q T.v2 := by
    unfold edgeOrientR GeomTri2D.map; ring
  rw [heq]
  have hw : 0 ≤ 1 - u - v := by linarith
  nlinarith

lemma edgeOrientR_map_le {p q : ℝ × ℝ} {T : GeomTri2D} {u v : ℝ}
    (hu : 0 ≤ u) (hv : 0 ≤ v) (huv : u + v ≤ 1)
    (h0 : edgeOrientR p q T.v0 ≤ 0)
    (h1 : edgeOrientR p q T.v1 ≤ 0)
    (h2 : edgeOrientR p q T.v2 ≤ 0) :
    edgeOrientR p q (T.map (u, v)) ≤ 0 := by
  have heq : edgeOrientR p q (T.map (u, v)) =
      (1 - u - v) * edgeOrientR p q T.v0 + u * edgeOrientR p q T.v1 + v * edgeOrientR p q T.v2 := by
    unfold edgeOrientR GeomTri2D.map; ring
  rw [heq]
  have hw : 0 ≤ 1 - u - v := by linarith
  nlinarith

lemma mem_geom_set_of_edgeOrientR_nonneg {C : GeomTri2D} (hpos : 0 < C.det2) {z : ℝ × ℝ}
    (h01 : 0 ≤ edgeOrientR C.v0 C.v1 z)
    (h12 : 0 ≤ edgeOrientR C.v1 C.v2 z)
    (h20 : 0 ≤ edgeOrientR C.v2 C.v0 z) :
    z ∈ C.set := by
  refine ⟨(edgeOrientR C.v2 C.v0 z / C.det2, edgeOrientR C.v0 C.v1 z / C.det2), ?_, ?_⟩
  · refine ⟨div_nonneg h20 hpos.le, div_nonneg h01 hpos.le, ?_⟩
    have hsum : edgeOrientR C.v0 C.v1 z + edgeOrientR C.v1 C.v2 z + edgeOrientR C.v2 C.v0 z = C.det2 := by
      unfold edgeOrientR GeomTri2D.det2; ring
    have hle : edgeOrientR C.v2 C.v0 z + edgeOrientR C.v0 C.v1 z ≤ C.det2 := by linarith
    rw [← add_div, div_le_one hpos]
    exact hle
  · have hne : C.det2 ≠ 0 := hpos.ne'
    ext <;> (simp only [GeomTri2D.map]; field_simp [hne]; unfold edgeOrientR GeomTri2D.det2; ring)

/-- Soundness of `triSubsetQ`: `T.toGeom.set ⊆ C.toGeom.set`. -/
theorem triSubsetQ_sound {T C : Tri2DRat} (hC : 0 < C.det2Q) (hsub : triSubsetQ T C = true) :
    T.toGeom.set ⊆ C.toGeom.set := by
  simp only [triSubsetQ, ptInTriQ, Bool.and_eq_true, decide_eq_true_eq] at hsub
  rcases hsub with ⟨⟨⟨⟨h0_01, h0_12⟩, h0_20⟩, ⟨⟨h1_01, h1_12⟩, h1_20⟩⟩, ⟨⟨h2_01, h2_12⟩, h2_20⟩⟩
  intro z hz
  rcases hz with ⟨⟨u, v⟩, ⟨hu, hv, huv⟩, rfl⟩
  apply mem_geom_set_of_edgeOrientR_nonneg (pos_of_det2Q_pos hC)
  · exact edgeOrientR_map_ge hu hv huv
      (by simp only [toGeom]; rw [edgeOrientR_cast]; exact_mod_cast h0_01)
      (by simp only [toGeom]; rw [edgeOrientR_cast]; exact_mod_cast h1_01)
      (by simp only [toGeom]; rw [edgeOrientR_cast]; exact_mod_cast h2_01)
  · exact edgeOrientR_map_ge hu hv huv
      (by simp only [toGeom]; rw [edgeOrientR_cast]; exact_mod_cast h0_12)
      (by simp only [toGeom]; rw [edgeOrientR_cast]; exact_mod_cast h1_12)
      (by simp only [toGeom]; rw [edgeOrientR_cast]; exact_mod_cast h2_12)
  · exact edgeOrientR_map_ge hu hv huv
      (by simp only [toGeom]; rw [edgeOrientR_cast]; exact_mod_cast h0_20)
      (by simp only [toGeom]; rw [edgeOrientR_cast]; exact_mod_cast h1_20)
      (by simp only [toGeom]; rw [edgeOrientR_cast]; exact_mod_cast h2_20)

/-- Checks whether the directed edge `(p, q)` separates `T` onto its `≤ 0` half-plane. -/
def edgeSeparatesQ (p q : ℚ × ℚ) (T : Tri2DRat) : Bool :=
  decide (edgeOrientQ p q T.v0 ≤ 0) &&
  decide (edgeOrientQ p q T.v1 ≤ 0) &&
  decide (edgeOrientQ p q T.v2 ≤ 0)

/-- Checks whether `T1` and `T2` are separated by either an axis-aligned box plane or one of
the 6 triangle edge lines. -/
def trisDisjointQ (T1 T2 : Tri2DRat) : Bool :=
  decide (T1.xmaxQ ≤ T2.xminQ) ||
  decide (T2.xmaxQ ≤ T1.xminQ) ||
  decide (T1.ymaxQ ≤ T2.yminQ) ||
  decide (T2.ymaxQ ≤ T1.yminQ) ||
  edgeSeparatesQ T1.v0 T1.v1 T2 ||
  edgeSeparatesQ T1.v1 T1.v2 T2 ||
  edgeSeparatesQ T1.v2 T1.v0 T2 ||
  edgeSeparatesQ T2.v0 T2.v1 T1 ||
  edgeSeparatesQ T2.v1 T2.v2 T1 ||
  edgeSeparatesQ T2.v2 T2.v0 T1

private lemma aeDisjoint_of_edgeOrientR_sep {T1 T2 : GeomTri2D} {p q : ℝ × ℝ}
    (hpq : p ≠ q)
    (h1 : ∀ z ∈ T1.set, 0 ≤ edgeOrientR p q z)
    (h2 : ∀ z ∈ T2.set, edgeOrientR p q z ≤ 0) :
    AEDisjoint volume T1.set T2.set := by
  -- `edgeOrientR p q z = (q.2 - p.2) * (p.1 - z.1) + (q.1 - p.1) * (z.2 - p.2)`
  -- Let `a = -(q.2 - p.2)`, `b = q.1 - p.1`, `c = -(q.2 - p.2) * p.1 + (q.1 - p.1) * p.2`.
  -- Wait: `edgeOrientR p q z = a * z.1 + b * z.2 - c`, so `≤ 0` is `a * z.1 + b * z.2 ≤ c`!
  let a : ℝ := -(q.2 - p.2)
  let b : ℝ := q.1 - p.1
  let c : ℝ := -(q.2 - p.2) * p.1 + (q.1 - p.1) * p.2
  have hne : a ≠ 0 ∨ b ≠ 0 := by
    by_contra h
    push Not at h
    apply hpq
    ext
    · linarith [h.2]
    · linarith [h.1]
  have hform : ∀ z : ℝ × ℝ, edgeOrientR p q z = a * z.1 + b * z.2 - c := fun z => by
    dsimp only [a, b, c]; unfold edgeOrientR; ring
  have hdisj := GeomTri2D.aeDisjoint_of_separating_line (s := T2.set) (t := T1.set) a b c hne
    (fun z hz => by linarith [h2 z hz, hform z])
    (fun z hz => by linarith [h1 z hz, hform z])
  exact hdisj.symm

private lemma edge_ne_01 {T : GeomTri2D} (hpos : 0 < T.det2) : T.v0 ≠ T.v1 := by
  intro heq; unfold GeomTri2D.det2 at hpos; rw [heq] at hpos; linarith

private lemma edge_ne_12 {T : GeomTri2D} (hpos : 0 < T.det2) : T.v1 ≠ T.v2 := by
  intro heq; unfold GeomTri2D.det2 at hpos; rw [heq] at hpos; linarith

private lemma edge_ne_20 {T : GeomTri2D} (hpos : 0 < T.det2) : T.v2 ≠ T.v0 := by
  intro heq; unfold GeomTri2D.det2 at hpos; rw [heq] at hpos; linarith

private lemma own_edge_01_ge {T : GeomTri2D} (hpos : 0 < T.det2) {z : ℝ × ℝ} (hz : z ∈ T.set) :
    0 ≤ edgeOrientR T.v0 T.v1 z := by
  rcases hz with ⟨⟨u, v⟩, ⟨hu, hv, huv⟩, rfl⟩
  exact edgeOrientR_map_ge hu hv huv
    (by unfold edgeOrientR; linarith)
    (by unfold edgeOrientR; linarith)
    (by unfold GeomTri2D.det2 at hpos; unfold edgeOrientR; linarith)

private lemma own_edge_12_ge {T : GeomTri2D} (hpos : 0 < T.det2) {z : ℝ × ℝ} (hz : z ∈ T.set) :
    0 ≤ edgeOrientR T.v1 T.v2 z := by
  rcases hz with ⟨⟨u, v⟩, ⟨hu, hv, huv⟩, rfl⟩
  exact edgeOrientR_map_ge hu hv huv
    (by unfold GeomTri2D.det2 at hpos; unfold edgeOrientR; linarith)
    (by unfold edgeOrientR; linarith)
    (by unfold edgeOrientR; linarith)

private lemma own_edge_20_ge {T : GeomTri2D} (hpos : 0 < T.det2) {z : ℝ × ℝ} (hz : z ∈ T.set) :
    0 ≤ edgeOrientR T.v2 T.v0 z := by
  rcases hz with ⟨⟨u, v⟩, ⟨hu, hv, huv⟩, rfl⟩
  exact edgeOrientR_map_ge hu hv huv
    (by unfold edgeOrientR; linarith)
    (by unfold GeomTri2D.det2 at hpos; unfold edgeOrientR; linarith)
    (by unfold edgeOrientR; linarith)

private lemma edgeSeparatesQ_le {p q : ℚ × ℚ} {T : Tri2DRat}
    (h : edgeSeparatesQ p q T = true) {z : ℝ × ℝ} (hz : z ∈ T.toGeom.set) :
    edgeOrientR ((p.1 : ℝ), (p.2 : ℝ)) ((q.1 : ℝ), (q.2 : ℝ)) z ≤ 0 := by
  simp only [edgeSeparatesQ, Bool.and_eq_true, decide_eq_true_eq] at h
  rcases hz with ⟨⟨u, v⟩, ⟨hu, hv, huv⟩, rfl⟩
  exact edgeOrientR_map_le hu hv huv
    (by simp only [toGeom]; rw [edgeOrientR_cast]; exact_mod_cast h.1.1)
    (by simp only [toGeom]; rw [edgeOrientR_cast]; exact_mod_cast h.1.2)
    (by simp only [toGeom]; rw [edgeOrientR_cast]; exact_mod_cast h.2)

/-- Soundness of `trisDisjointQ`: positively oriented separated triangles are `AEDisjoint`. -/
theorem trisDisjointQ_sound {T1 T2 : Tri2DRat} (h1 : 0 < T1.det2Q) (h2 : 0 < T2.det2Q)
    (hdisj : trisDisjointQ T1 T2 = true) :
    AEDisjoint volume T1.toGeom.set T2.toGeom.set := by
  have hp1 := pos_of_det2Q_pos h1
  have hp2 := pos_of_det2Q_pos h2
  simp only [trisDisjointQ, Bool.or_eq_true, decide_eq_true_eq] at hdisj
  rcases hdisj with (((((((((h | h) | h) | h) | h) | h) | h) | h) | h) | h)
  · exact GeomTri2D.aeDisjoint_of_separating_line 1 0 (T1.xmaxQ : ℝ) (Or.inl one_ne_zero)
      (fun z hz => by simp; exact le_xmaxQ hz)
      (fun z hz => by simp; exact le_trans (by exact_mod_cast h) (xminQ_le hz))
  · exact (GeomTri2D.aeDisjoint_of_separating_line 1 0 (T2.xmaxQ : ℝ) (Or.inl one_ne_zero)
      (fun z hz => by simp; exact le_xmaxQ hz)
      (fun z hz => by simp; exact le_trans (by exact_mod_cast h) (xminQ_le hz))).symm
  · exact GeomTri2D.aeDisjoint_of_separating_line 0 1 (T1.ymaxQ : ℝ) (Or.inr one_ne_zero)
      (fun z hz => by simp; exact le_ymaxQ hz)
      (fun z hz => by simp; exact le_trans (by exact_mod_cast h) (yminQ_le hz))
  · exact (GeomTri2D.aeDisjoint_of_separating_line 0 1 (T2.ymaxQ : ℝ) (Or.inr one_ne_zero)
      (fun z hz => by simp; exact le_ymaxQ hz)
      (fun z hz => by simp; exact le_trans (by exact_mod_cast h) (yminQ_le hz))).symm
  · exact aeDisjoint_of_edgeOrientR_sep (edge_ne_01 hp1) (fun _ hz => own_edge_01_ge hp1 hz)
      (fun _ hz => edgeSeparatesQ_le h hz)
  · exact aeDisjoint_of_edgeOrientR_sep (edge_ne_12 hp1) (fun _ hz => own_edge_12_ge hp1 hz)
      (fun _ hz => edgeSeparatesQ_le h hz)
  · exact aeDisjoint_of_edgeOrientR_sep (edge_ne_20 hp1) (fun _ hz => own_edge_20_ge hp1 hz)
      (fun _ hz => edgeSeparatesQ_le h hz)
  · exact (aeDisjoint_of_edgeOrientR_sep (edge_ne_01 hp2) (fun _ hz => own_edge_01_ge hp2 hz)
      (fun _ hz => edgeSeparatesQ_le h hz)).symm
  · exact (aeDisjoint_of_edgeOrientR_sep (edge_ne_12 hp2) (fun _ hz => own_edge_12_ge hp2 hz)
      (fun _ hz => edgeSeparatesQ_le h hz)).symm
  · exact (aeDisjoint_of_edgeOrientR_sep (edge_ne_20 hp2) (fun _ hz => own_edge_20_ge hp2 hz)
      (fun _ hz => edgeSeparatesQ_le h hz)).symm

/-! ## 3. `O(N · overlap)` Sweep-Line Pairwise Disjointness Checker -/

/-- Checks that `ts` is sorted non-decreasingly by `xminQ`. -/
def checkSortedXmin : List Tri2DRat → Bool
  | [] => true
  | [_] => true
  | t1 :: t2 :: rest => decide (t1.xminQ ≤ t2.xminQ) && checkSortedXmin (t2 :: rest)

/-- Sweep-line inner scan: checks `T` against `rest`, terminating as soon as `T.xmaxQ ≤ T2.xminQ`. -/
def checkDisjointAgainstTail (T : Tri2DRat) : List Tri2DRat → Bool
  | [] => true
  | T2 :: rest =>
      if T.xmaxQ ≤ T2.xminQ then true
      else trisDisjointQ T T2 && checkDisjointAgainstTail T rest

/-- Sweep-line outer loop over a `xminQ`-sorted list. -/
def checkPairwiseDisjointLoop : List Tri2DRat → Bool
  | [] => true
  | T :: rest => checkDisjointAgainstTail T rest && checkPairwiseDisjointLoop rest

/-- Fast `O(N · overlap)` pairwise disjointness verifier for `xminQ`-sorted triangle lists. -/
def checkPairwiseDisjointSorted (ts : List Tri2DRat) : Bool :=
  checkSortedXmin ts && checkPairwiseDisjointLoop ts

lemma checkSortedXmin_head_le {t : Tri2DRat} {rest : List Tri2DRat}
    (hsort : checkSortedXmin (t :: rest) = true) :
    ∀ u ∈ rest, t.xminQ ≤ u.xminQ := by
  induction rest generalizing t with
  | nil => intro u hu; simp at hu
  | cons t2 tl ih =>
    simp only [checkSortedXmin, Bool.and_eq_true, decide_eq_true_eq] at hsort
    intro u hu
    rcases List.mem_cons.mp hu with rfl | htl
    · exact hsort.1
    · exact hsort.1.trans (ih hsort.2 u htl)

lemma checkSortedXmin_tail {t : Tri2DRat} {rest : List Tri2DRat}
    (hsort : checkSortedXmin (t :: rest) = true) :
    checkSortedXmin rest = true := by
  cases rest with
  | nil => rfl
  | cons t2 tl =>
    simp only [checkSortedXmin, Bool.and_eq_true] at hsort
    exact hsort.2

lemma checkDisjointAgainstTail_sound {T : Tri2DRat} {rest : List Tri2DRat}
    (hT : 0 < T.det2Q)
    (hpos : ∀ u ∈ rest, 0 < u.det2Q)
    (hsort : checkSortedXmin rest = true)
    (hchk : checkDisjointAgainstTail T rest = true) :
    ∀ u ∈ rest, AEDisjoint volume T.toGeom.set u.toGeom.set := by
  induction rest with
  | nil => intro u hu; simp at hu
  | cons T2 tl ih =>
    unfold checkDisjointAgainstTail at hchk
    split_ifs at hchk with hle
    · intro u hu
      have hmin : T2.xminQ ≤ u.xminQ := by
        rcases List.mem_cons.mp hu with rfl | htl
        · exact le_rfl
        · exact checkSortedXmin_head_le hsort u htl
      have hsep : T.xmaxQ ≤ u.xminQ := hle.trans hmin
      exact GeomTri2D.aeDisjoint_of_separating_line 1 0 (T.xmaxQ : ℝ) (Or.inl one_ne_zero)
        (fun z hz => by simp; exact le_xmaxQ hz)
        (fun z hz => by simp; exact le_trans (by exact_mod_cast hsep) (xminQ_le hz))
    · simp only [Bool.and_eq_true] at hchk
      intro u hu
      rcases List.mem_cons.mp hu with rfl | htl
      · exact trisDisjointQ_sound hT (hpos u (by simp)) hchk.1
      · exact ih (fun w hw => hpos w (by simp [hw])) (checkSortedXmin_tail hsort) hchk.2 u htl

/-- Soundness of the `O(N · overlap)` sweep-line checker: yields `List.Pairwise AEDisjoint`. -/
theorem checkPairwiseDisjointSorted_sound {ts : List Tri2DRat}
    (hpos : ∀ T ∈ ts, 0 < T.det2Q)
    (hchk : checkPairwiseDisjointSorted ts = true) :
    ts.Pairwise (fun T1 T2 => AEDisjoint volume T1.toGeom.set T2.toGeom.set) := by
  simp only [checkPairwiseDisjointSorted, Bool.and_eq_true] at hchk
  rcases hchk with ⟨hsort, hloop⟩
  induction ts with
  | nil => exact List.Pairwise.nil
  | cons T rest ih =>
    simp only [checkPairwiseDisjointLoop, Bool.and_eq_true] at hloop
    have hsort_tail := checkSortedXmin_tail hsort
    have hpos_rest : ∀ u ∈ rest, 0 < u.det2Q := fun u hu => hpos u (by simp [hu])
    exact List.Pairwise.cons
      (checkDisjointAgainstTail_sound (hpos T (by simp)) hpos_rest hsort_tail hloop.1)
      (ih hpos_rest hsort_tail hloop.2)

/-! ## 4. Measure-Theoretic List Union, Covering Theorem, & Polygonal Domain Refinement -/

/-- Physical set `⋃ T ∈ ts, T.toGeom.set` built recursively for clean induction. -/
def listUnionSet : List Tri2DRat → Set (ℝ × ℝ)
  | [] => ∅
  | T :: rest => T.toGeom.set ∪ listUnionSet rest

lemma measurableSet_listUnionSet (ts : List Tri2DRat) : MeasurableSet (listUnionSet ts) := by
  induction ts with
  | nil => exact MeasurableSet.empty
  | cons T rest ih => exact T.toGeom.measurableSet_set.union ih

lemma isCompact_listUnionSet (ts : List Tri2DRat) : IsCompact (listUnionSet ts) := by
  induction ts with
  | nil => exact isCompact_empty
  | cons T rest ih => exact T.toGeom.isCompact_set.union ih

lemma subset_listUnionSet {T : Tri2DRat} {ts : List Tri2DRat} (h : T ∈ ts) :
    T.toGeom.set ⊆ listUnionSet ts := by
  induction ts with
  | nil => simp at h
  | cons hd tl ih =>
    rcases List.mem_cons.mp h with rfl | htl
    · exact subset_union_left
    · exact (ih htl).trans subset_union_right

lemma listUnionSet_subset_of_forall {ts : List Tri2DRat} {S : Set (ℝ × ℝ)}
    (h : ∀ T ∈ ts, T.toGeom.set ⊆ S) : listUnionSet ts ⊆ S := by
  induction ts with
  | nil => exact empty_subset S
  | cons hd tl ih =>
    exact union_subset (h hd (by simp)) (ih fun T hT => h T (by simp [hT]))

lemma listUnionSet_append (ts1 ts2 : List Tri2DRat) :
    listUnionSet (ts1 ++ ts2) = listUnionSet ts1 ∪ listUnionSet ts2 := by
  induction ts1 with
  | nil => simp [listUnionSet]
  | cons hd tl ih => simp [listUnionSet, ih, Set.union_assoc]

lemma aeDisjoint_listUnionSet {S : Set (ℝ × ℝ)} {ts : List Tri2DRat}
    (h : ∀ T ∈ ts, AEDisjoint volume S T.toGeom.set) :
    AEDisjoint volume S (listUnionSet ts) := by
  induction ts with
  | nil => change volume (S ∩ ∅) = 0; simp
  | cons T rest ih =>
    change volume (S ∩ (T.toGeom.set ∪ listUnionSet rest)) = 0
    rw [Set.inter_union_distrib_left]
    have h1 : volume (S ∩ T.toGeom.set) = 0 := h T (by simp)
    have h2 : volume (S ∩ listUnionSet rest) = 0 := ih fun u hu => h u (by simp [hu])
    exact measure_union_null h1 h2

lemma sum_det2Q_nonneg {ts : List Tri2DRat} (hpos : ∀ T ∈ ts, 0 < T.det2Q) :
    0 ≤ (ts.map Tri2DRat.det2Q).sum := by
  induction ts with
  | nil => simp
  | cons T rest ih =>
    simp only [List.map_cons, List.sum_cons]
    have h1 : 0 < T.det2Q := hpos T (by simp)
    have h2 : 0 ≤ (rest.map Tri2DRat.det2Q).sum := ih fun u hu => hpos u (by simp [hu])
    linarith

/-- Exact Lebesgue measure of a pairwise `AEDisjoint` list of positively oriented triangles. -/
theorem volume_listUnionSet_of_pairwise {ts : List Tri2DRat}
    (hpos : ∀ T ∈ ts, 0 < T.det2Q)
    (hpw : ts.Pairwise (fun T1 T2 => AEDisjoint volume T1.toGeom.set T2.toGeom.set)) :
    volume (listUnionSet ts) = ENNReal.ofReal (((ts.map Tri2DRat.det2Q).sum : ℝ) / 2) := by
  induction ts with
  | nil => simp [listUnionSet]
  | cons T rest ih =>
    rcases List.pairwise_cons.mp hpw with ⟨hT_rest, hpw_rest⟩
    have hpos_T : 0 < T.det2Q := hpos T (by simp)
    have hpos_rest : ∀ u ∈ rest, 0 < u.det2Q := fun u hu => hpos u (by simp [hu])
    have hdisj : AEDisjoint volume T.toGeom.set (listUnionSet rest) :=
      aeDisjoint_listUnionSet hT_rest
    rw [listUnionSet, measure_union₀ (measurableSet_listUnionSet rest).nullMeasurableSet hdisj,
        volume_toGeom_set hpos_T, ih hpos_rest hpw_rest]
    have hnn1 : (0 : ℝ) ≤ (T.det2Q : ℝ) / 2 := by
      have : (0 : ℝ) < (T.det2Q : ℝ) := by exact_mod_cast hpos_T
      linarith
    have hnn2 : (0 : ℝ) ≤ ((rest.map Tri2DRat.det2Q).sum : ℝ) / 2 := by
      have : (0 : ℝ) ≤ ((rest.map Tri2DRat.det2Q).sum : ℝ) := by
        exact_mod_cast sum_det2Q_nonneg hpos_rest
      linarith
    rw [← ENNReal.ofReal_add hnn1 hnn2]
    congr 1
    simp only [List.map_cons, List.sum_cons, Rat.cast_add]
    ring

/-- Integrability equivalence on `listUnionSet ts`. -/
theorem integrableOn_listUnionSet_iff {ts : List Tri2DRat} {g : ℝ × ℝ → ℝ} :
    IntegrableOn g (listUnionSet ts) volume ↔
      ∀ T ∈ ts, IntegrableOn g T.toGeom.set volume := by
  induction ts with
  | nil => simp [listUnionSet]
  | cons T rest ih =>
    simp only [listUnionSet, integrableOn_union, ih, List.mem_cons, forall_eq_or_imp]

/-- Exact Bochner integral assembly on a pairwise `AEDisjoint` list of triangles. -/
theorem setIntegral_listUnionSet_of_pairwise {ts : List Tri2DRat} {g : ℝ × ℝ → ℝ}
    (hpw : ts.Pairwise (fun T1 T2 => AEDisjoint volume T1.toGeom.set T2.toGeom.set))
    (hint : ∀ T ∈ ts, IntegrableOn g T.toGeom.set volume) :
    (∫ z in listUnionSet ts, g z) = (ts.map fun T => ∫ z in T.toGeom.set, g z).sum := by
  induction ts with
  | nil => simp [listUnionSet]
  | cons T rest ih =>
    rcases List.pairwise_cons.mp hpw with ⟨hT_rest, hpw_rest⟩
    have hdisj : AEDisjoint volume T.toGeom.set (listUnionSet rest) :=
      aeDisjoint_listUnionSet hT_rest
    have hint_T : IntegrableOn g T.toGeom.set volume := hint T (by simp)
    have hint_rest : IntegrableOn g (listUnionSet rest) volume :=
      integrableOn_listUnionSet_iff.mpr fun u hu => hint u (by simp [hu])
    rw [listUnionSet,
        setIntegral_union₀ hdisj (measurableSet_listUnionSet rest).nullMeasurableSet hint_T hint_rest,
        ih hpw_rest fun u hu => hint u (by simp [hu])]
    simp

/-- A.e. predicate equivalence on `listUnionSet ts`. -/
theorem ae_listUnionSet_iff {ts : List Tri2DRat} {P : ℝ × ℝ → Prop} :
    (∀ᵐ z ∂(volume.restrict (listUnionSet ts)), P z) ↔
      ∀ T ∈ ts, ∀ᵐ z ∂(volume.restrict T.toGeom.set), P z := by
  induction ts with
  | nil => simp [listUnionSet]
  | cons T rest ih =>
    simp only [listUnionSet, ae_restrict_union_iff, ih, List.mem_cons, forall_eq_or_imp]

/-! ### Exact Single-Triangle Refinement Checker (`checkRefinesTri`) -/

/-- Exact rational check that `fs` (sorted by `xminQ`) refines coarse triangle `C`:
all positive area, all contained in `C`, pairwise disjoint, and areas sum exactly to `C.det2Q`. -/
def checkRefinesTri (C : Tri2DRat) (fs : List Tri2DRat) : Bool :=
  decide (0 < C.det2Q) &&
  fs.all (fun T => decide (0 < T.det2Q) && triSubsetQ T C) &&
  checkPairwiseDisjointSorted fs &&
  decide ((fs.map Tri2DRat.det2Q).sum = C.det2Q)

/-- **Covering Theorem (`checkRefinesTri_ae_eq`):**
Containment + pairwise a.e.-disjointness + exact area conservation imply `listUnionSet fs =ᵐ C.set`! -/
theorem checkRefinesTri_ae_eq {C : Tri2DRat} {fs : List Tri2DRat}
    (hchk : checkRefinesTri C fs = true) :
    (∀ T ∈ fs, 0 < T.det2Q) ∧
    (∀ T ∈ fs, T.toGeom.set ⊆ C.toGeom.set) ∧
    fs.Pairwise (fun T1 T2 => AEDisjoint volume T1.toGeom.set T2.toGeom.set) ∧
    (listUnionSet fs : Set (ℝ × ℝ)) =ᵐ[volume] C.toGeom.set := by
  simp only [checkRefinesTri, Bool.and_eq_true, List.all_eq_true, decide_eq_true_eq] at hchk
  rcases hchk with ⟨⟨⟨hCpos, hall⟩, hdisj⟩, harea⟩
  have hpos : ∀ T ∈ fs, 0 < T.det2Q := fun T hT => (hall T hT).1
  have hsub_each : ∀ T ∈ fs, T.toGeom.set ⊆ C.toGeom.set :=
    fun T hT => triSubsetQ_sound hCpos (hall T hT).2
  have hpw := checkPairwiseDisjointSorted_sound hpos hdisj
  have hsub : listUnionSet fs ⊆ C.toGeom.set := listUnionSet_subset_of_forall hsub_each
  have hvol_fs : volume (listUnionSet fs) = volume C.toGeom.set := by
    rw [volume_listUnionSet_of_pairwise hpos hpw, harea, volume_toGeom_set hCpos]
  have hfin : volume (listUnionSet fs) ≠ ⊤ := (isCompact_listUnionSet fs).measure_lt_top.ne
  have hdiff : volume (C.toGeom.set \ listUnionSet fs) = 0 := by
    rw [measure_sdiff hsub (measurableSet_listUnionSet fs).nullMeasurableSet hfin, hvol_fs, tsub_self]
  have hae : (listUnionSet fs : Set (ℝ × ℝ)) =ᵐ[volume] C.toGeom.set := by
    rw [ae_eq_set]
    refine ⟨?_, hdiff⟩
    have hempty : listUnionSet fs \ C.toGeom.set = ∅ := Set.sdiff_eq_empty.mpr hsub
    rw [hempty, measure_empty]
  exact ⟨hpos, hsub_each, hpw, hae⟩

/-- Every point of a positively oriented triangle `C` lies in the closure of the open interior
`C.map '' {p | 0 < p.1 ∧ 0 < p.2 ∧ p.1 + p.2 < 1}`, so any closed subset `U ⊆ C.set` with
`volume (C.set \ U) = 0` must equal `C.set` pointwise everywhere! -/
theorem eq_of_closed_subset_ae_eq {C : GeomTri2D} (hpos : 0 < C.det2) {U : Set (ℝ × ℝ)}
    (hUclosed : IsClosed U) (hsub : U ⊆ C.set) (hdiff : volume (C.set \ U) = 0) :
    U = C.set := by
  refine Subset.antisymm hsub fun z hz => ?_
  by_contra hzU
  have hopenU : IsOpen Uᶜ := hUclosed.isOpen_compl
  rcases hz with ⟨⟨u, v⟩, ⟨hu, hv, huv⟩, rfl⟩
  -- Pull back the open neighborhood `Uᶜ` of `C.map (u, v)` along continuous `C.map`
  have hcont : Continuous C.map := C.contDiff_map.continuous
  have hopen_pre : IsOpen (C.map ⁻¹' Uᶜ) := hopenU.preimage hcont
  have hmem_pre : (u, v) ∈ C.map ⁻¹' Uᶜ := hzU
  rcases Metric.isOpen_iff.mp hopen_pre (u, v) hmem_pre with ⟨ε, hε, hball⟩
  -- Pick a strictly interior point `q = (1 - δ) * (u, v) + δ * (1/3, 1/3)` inside `ball (u, v) ε`
  let δ : ℝ := min (1 / 2) (ε / 4)
  have hδ0 : 0 < δ := lt_min (by norm_num) (by linarith)
  have hδ1 : δ < 1 := lt_of_le_of_lt (min_le_left _ _) (by norm_num)
  let q : ℝ × ℝ := ((1 - δ) * u + δ * (1 / 3), (1 - δ) * v + δ * (1 / 3))
  have hq_int : 0 < q.1 ∧ 0 < q.2 ∧ q.1 + q.2 < 1 := by
    dsimp only [q]
    refine ⟨by nlinarith, by nlinarith, by nlinarith⟩
  have hq_dist : dist q (u, v) < ε := by
    rw [Prod.dist_eq, max_lt_iff]
    have hd1 : |q.1 - u| < ε := by
      have heq : q.1 - u = δ * (1 / 3 - u) := by dsimp only [q]; ring
      rw [heq, abs_mul, abs_of_pos hδ0]
      have habs : |1 / 3 - u| ≤ 1 := by
        rw [abs_le]; constructor <;> linarith
      have hδe : δ ≤ ε / 4 := min_le_right _ _
      nlinarith
    have hd2 : |q.2 - v| < ε := by
      have heq : q.2 - v = δ * (1 / 3 - v) := by dsimp only [q]; ring
      rw [heq, abs_mul, abs_of_pos hδ0]
      have habs : |1 / 3 - v| ≤ 1 := by
        rw [abs_le]; constructor <;> linarith
      have hδe : δ ≤ ε / 4 := min_le_right _ _
      nlinarith
    exact ⟨hd1, hd2⟩
  -- Now `refInt = {p | 0 < p.1 ∧ 0 < p.2 ∧ p.1 + p.2 < 1}` is open, so `W = refInt ∩ (C.map ⁻¹' Uᶜ)` is open and nonempty!
  let refInt : Set (ℝ × ℝ) := {p | 0 < p.1 ∧ 0 < p.2 ∧ p.1 + p.2 < 1}
  have hrefInt_open : IsOpen refInt :=
    (isOpen_lt continuous_const continuous_fst).inter
      ((isOpen_lt continuous_const continuous_snd).inter
        (isOpen_lt (continuous_fst.add continuous_snd) continuous_const))
  let W : Set (ℝ × ℝ) := refInt ∩ (C.map ⁻¹' Uᶜ)
  have hW_open : IsOpen W := hrefInt_open.inter hopen_pre
  have hW_ne : W.Nonempty := ⟨q, hq_int, hball hq_dist⟩
  -- Its image `C.map '' W` is a nonempty subset of `C.set \ U`; even simpler, compute `volume (C.map '' W)` directly via `det2`!
  -- Actually, `C.map` is a homeomorphism (invertible affine map), so `C.map '' W` is open and nonempty!
  have hsubW : C.map '' W ⊆ C.set \ U := by
    rintro _ ⟨p, ⟨⟨hp1, hp2, hp3⟩, hpU⟩, rfl⟩
    exact ⟨⟨p, ⟨hp1.le, hp2.le, hp3.le⟩, rfl⟩, hpU⟩
  -- Show `C.map '' W` is open by exhibiting its explicit affine inverse
  let invMap : ℝ × ℝ → ℝ × ℝ := fun w =>
    (edgeOrientR C.v2 C.v0 w / C.det2, edgeOrientR C.v0 C.v1 w / C.det2)
  have hinv_cont : Continuous invMap := by
    unfold invMap edgeOrientR
    fun_prop
  have hinv_left : ∀ p, invMap (C.map p) = p := fun p => by
    have hne : C.det2 ≠ 0 := hpos.ne'
    ext <;> (simp only [invMap, GeomTri2D.map, edgeOrientR]; field_simp [hne]; unfold GeomTri2D.det2; ring)
  have hinv_right : ∀ w, C.map (invMap w) = w := fun w => by
    have hne : C.det2 ≠ 0 := hpos.ne'
    ext <;> (simp only [invMap, GeomTri2D.map, edgeOrientR]; field_simp [hne]; unfold GeomTri2D.det2; ring)
  have himg_eq : C.map '' W = invMap ⁻¹' W := by
    ext w; constructor
    · rintro ⟨p, hp, rfl⟩; simpa [hinv_left] using hp
    · intro hw; exact ⟨invMap w, hw, hinv_right w⟩
  have himg_open : IsOpen (C.map '' W) := by
    rw [himg_eq]; exact hW_open.preimage hinv_cont
  have himg_ne : (C.map '' W).Nonempty := hW_ne.image C.map
  have hpos_vol : 0 < volume (C.map '' W) := himg_open.measure_pos volume himg_ne
  have hzero_vol : volume (C.map '' W) = 0 := measure_mono_null hsubW hdiff
  exact hpos_vol.ne' hzero_vol

/-- **Pointwise Exact Covering Theorem (`checkRefinesTri_set_eq`):**
Under `checkRefinesTri C fs = true`, `listUnionSet fs = C.toGeom.set` **pointwise everywhere**! -/
theorem checkRefinesTri_set_eq {C : Tri2DRat} {fs : List Tri2DRat}
    (hchk : checkRefinesTri C fs = true) :
    listUnionSet fs = C.toGeom.set := by
  have hchk' := hchk
  simp only [checkRefinesTri, Bool.and_eq_true, decide_eq_true_eq] at hchk'
  rcases checkRefinesTri_ae_eq hchk with ⟨_, hsub_each, _, hae⟩
  have hsub : listUnionSet fs ⊆ C.toGeom.set := listUnionSet_subset_of_forall hsub_each
  have hdiff : volume (C.toGeom.set \ listUnionSet fs) = 0 := (ae_eq_set.mp hae).2
  exact eq_of_closed_subset_ae_eq (pos_of_det2Q_pos hchk'.1.1.1)
    (isCompact_listUnionSet fs).isClosed hsub hdiff

/-! ### Exact Polygonal Domain & Refinement Checker (`checkCoarseDomain`, `checkRefinesDomain`) -/

/-- Physical polygonal domain `Ω = listUnionSet coarse ⊂ ℝ²` (completely independent of any fine mesh). -/
def domainSet (coarse : List Tri2DRat) : Set (ℝ × ℝ) := listUnionSet coarse

/-- Checks that `coarse` is a valid positively oriented, pairwise disjoint coarse polygonal domain. -/
def checkCoarseDomain (coarse : List Tri2DRat) : Bool :=
  coarse.all (fun C => decide (0 < C.det2Q)) &&
  checkPairwiseDisjointSorted coarse

/-- Checks that `fineGroups` refines `coarse` group-by-group (`fineGroups[k]` refines `coarse[k]`). -/
def checkRefinesDomainAux : List Tri2DRat → List (List Tri2DRat) → Bool
  | [], [] => true
  | C :: cs, fs :: fss => checkRefinesTri C fs && checkRefinesDomainAux cs fss
  | _, _ => false

/-- Full domain refinement check: valid `coarse` domain and group-by-group exact refinement. -/
def checkRefinesDomain (coarse : List Tri2DRat) (fineGroups : List (List Tri2DRat)) : Bool :=
  checkCoarseDomain coarse && checkRefinesDomainAux coarse fineGroups

lemma aeDisjoint_of_subset {s1 s2 t1 t2 : Set (ℝ × ℝ)}
    (hs : s1 ⊆ t1) (ht : s2 ⊆ t2) (hd : AEDisjoint volume t1 t2) :
    AEDisjoint volume s1 s2 :=
  measure_mono_null (Set.inter_subset_inter hs ht) hd

private lemma subset_flatten_of_refines :
    ∀ (cs : List Tri2DRat) (fss : List (List Tri2DRat)),
      checkRefinesDomainAux cs fss = true →
      ∀ T ∈ fss.flatten, T.toGeom.set ⊆ listUnionSet cs
  | [], [], _ => fun _ h => by simp at h
  | _ :: _, [], h => by simp [checkRefinesDomainAux] at h
  | [], _ :: _, h => by simp [checkRefinesDomainAux] at h
  | C' :: cs', fs' :: fss', haux => by
    simp only [checkRefinesDomainAux, Bool.and_eq_true] at haux
    rcases checkRefinesTri_ae_eq haux.1 with ⟨_, hsub', _, _⟩
    intro T hT
    simp only [List.flatten_cons, List.mem_append] at hT
    rcases hT with h1 | h2
    · exact (hsub' T h1).trans subset_union_left
    · exact (subset_flatten_of_refines cs' fss' haux.2 T h2).trans subset_union_right

private lemma pairwise_flatten_of_refines :
    ∀ (coarse : List Tri2DRat) (fineGroups : List (List Tri2DRat)),
      coarse.Pairwise (fun C1 C2 => AEDisjoint volume C1.toGeom.set C2.toGeom.set) →
      checkRefinesDomainAux coarse fineGroups = true →
      (∀ T ∈ fineGroups.flatten, 0 < T.det2Q) ∧
      fineGroups.flatten.Pairwise (fun T1 T2 => AEDisjoint volume T1.toGeom.set T2.toGeom.set) ∧
      (listUnionSet fineGroups.flatten : Set (ℝ × ℝ)) =ᵐ[volume] listUnionSet coarse
  | [], [], _, _ => ⟨fun _ h => by simp at h, List.Pairwise.nil, EventuallyEq.rfl⟩
  | _ :: _, [], _, h => by simp [checkRefinesDomainAux] at h
  | [], _ :: _, _, h => by simp [checkRefinesDomainAux] at h
  | C :: cs, fs :: fss, hpwC, haux => by
    simp only [checkRefinesDomainAux, Bool.and_eq_true] at haux
    rcases List.pairwise_cons.mp hpwC with ⟨hC_cs, hpw_cs⟩
    rcases checkRefinesTri_ae_eq haux.1 with ⟨hpos_fs, hsub_fs, hpw_fs, hae_fs⟩
    rcases pairwise_flatten_of_refines cs fss hpw_cs haux.2 with ⟨hpos_rest, hpw_rest, hae_rest⟩
    have hsub_rest : ∀ T ∈ fss.flatten, T.toGeom.set ⊆ listUnionSet cs :=
      subset_flatten_of_refines cs fss haux.2
    have hC_disj_cs : AEDisjoint volume C.toGeom.set (listUnionSet cs) :=
      aeDisjoint_listUnionSet hC_cs
    refine ⟨?_, ?_, ?_⟩
    · intro T hT
      simp only [List.flatten_cons, List.mem_append] at hT
      rcases hT with h1 | h2
      · exact hpos_fs T h1
      · exact hpos_rest T h2
    · rw [List.flatten_cons, List.pairwise_append]
      refine ⟨hpw_fs, hpw_rest, ?_⟩
      intro T1 h1 T2 h2
      exact aeDisjoint_of_subset (hsub_fs T1 h1) (hsub_rest T2 h2) hC_disj_cs
    · rw [List.flatten_cons, listUnionSet_append, listUnionSet]
      exact hae_fs.union hae_rest

/-- Exact pointwise set equality `listUnionSet fineGroups.flatten = domainSet coarse`. -/
theorem checkRefinesDomain_set_eq {coarse : List Tri2DRat} {fineGroups : List (List Tri2DRat)}
    (hchk : checkRefinesDomain coarse fineGroups = true) :
    listUnionSet fineGroups.flatten = domainSet coarse := by
  simp only [checkRefinesDomain, Bool.and_eq_true] at hchk
  have haux := hchk.2
  clear hchk
  induction coarse generalizing fineGroups with
  | nil =>
    cases fineGroups with
    | nil => rfl
    | cons _ _ => simp [checkRefinesDomainAux] at haux
  | cons C cs ih =>
    cases fineGroups with
    | nil => simp [checkRefinesDomainAux] at haux
    | cons fs fss =>
      simp only [checkRefinesDomainAux, Bool.and_eq_true] at haux
      rw [List.flatten_cons, listUnionSet_append, domainSet, listUnionSet,
          checkRefinesTri_set_eq haux.1, ih haux.2]
      rfl

/-- **Main Domain Refinement Theorem (`checkRefinesDomain_sound`):**
Whenever `checkRefinesDomain coarse fineGroups = true`:
1. Every fine triangle `T ∈ fineGroups.flatten` has `0 < T.det2Q`,
2. All fine triangles are pairwise `AEDisjoint`,
3. `listUnionSet fineGroups.flatten =ᵐ[volume] domainSet coarse`,
4. `IntegrableOn g (domainSet coarse) volume ↔ ∀ T ∈ fineGroups.flatten, IntegrableOn g T.toGeom.set volume`,
5. `(∫ z in domainSet coarse, g z) = (fineGroups.flatten.map fun T => ∫ z in T.toGeom.set, g z).sum`, and
6. `(∀ᵐ z ∂(volume.restrict (domainSet coarse)), P z) ↔ ∀ T ∈ fineGroups.flatten, ∀ᵐ z ∂(volume.restrict T.toGeom.set), P z`. -/
theorem checkRefinesDomain_sound {coarse : List Tri2DRat} {fineGroups : List (List Tri2DRat)}
    (hchk : checkRefinesDomain coarse fineGroups = true) :
    let fine := fineGroups.flatten
    (∀ T ∈ fine, 0 < T.det2Q) ∧
    fine.Pairwise (fun T1 T2 => AEDisjoint volume T1.toGeom.set T2.toGeom.set) ∧
    (listUnionSet fine : Set (ℝ × ℝ)) =ᵐ[volume] domainSet coarse ∧
    (∀ (g : ℝ × ℝ → ℝ),
      (IntegrableOn g (domainSet coarse) volume ↔ ∀ T ∈ fine, IntegrableOn g T.toGeom.set volume) ∧
      ((∀ T ∈ fine, IntegrableOn g T.toGeom.set volume) →
        (∫ z in domainSet coarse, g z) = (fine.map fun T => ∫ z in T.toGeom.set, g z).sum)) ∧
    (∀ (P : ℝ × ℝ → Prop),
      (∀ᵐ z ∂(volume.restrict (domainSet coarse)), P z) ↔
        ∀ T ∈ fine, ∀ᵐ z ∂(volume.restrict T.toGeom.set), P z) := by
  intro fine
  simp only [checkRefinesDomain, checkCoarseDomain, Bool.and_eq_true, List.all_eq_true,
    decide_eq_true_eq] at hchk
  rcases hchk with ⟨⟨hposC, hdisjC⟩, haux⟩
  have hpwC := checkPairwiseDisjointSorted_sound hposC hdisjC
  rcases pairwise_flatten_of_refines coarse fineGroups hpwC haux with ⟨hposF, hpwF, haeF⟩
  have hrestrict : volume.restrict (domainSet coarse) = volume.restrict (listUnionSet fine) :=
    Measure.restrict_congr_set haeF.symm
  refine ⟨hposF, hpwF, haeF, ?_, ?_⟩
  · intro g
    constructor
    · rw [IntegrableOn, hrestrict]
      exact integrableOn_listUnionSet_iff
    · intro hint
      rw [hrestrict]
      exact setIntegral_listUnionSet_of_pairwise hpwF hint
  · intro P
    rw [hrestrict]
    exact ae_listUnionSet_iff

end Tri2DRat

end UnifiedContinuum
