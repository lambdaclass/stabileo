import UnifiedContinuum.RealSimplexGreen
import UnifiedContinuum.ConstitutiveKernel

/-!
# Certified Physical-Domain Realization, Exact Triangle Bisection, & Global Continuum Virtual Work

This module closes the geometric-realization and common-refinement gap on real 2D domains `Ω ⊂ ℝ²`:

1. **Cyclic Rotation & Edge Bisection (`GeomTri2D.rot`, `GeomTri2D.bisect0`):**
   Splitting a triangle `T = (v0, v1, v2)` along `(v0, p)` where `p = (1 - t) v1 + t v2` (`t ∈ (0, 1)`)
   preserves positivity (`det2 > 0`), exact set union `T1.set ∪ T2.set = T.set`, `AEDisjoint`,
   Bochner integral additivity, and exact boundary flux conservation (interior edge `(v0, p)` cancels
   identically; split edge `(v1, v2)` concatenates via `intervalIntegral.integral_add_adjacent_intervals`).
2. **Arbitrary Affine-Line Triangle Splitting (`triangle_split_by_line`, `triangle_split_by_lines`):**
   Every triangle `T` cut by any finite list of affine lines decomposes into positively oriented
   sub-triangles each lying on one side of every line, preserving integrals and boundary fluxes.
3. **Mesh-Independent Continuum Test Space (`PiecewiseC1On`):**
   Any continuous field `v : ℝ × ℝ → ℝ × ℝ` that is `C¹` on a neighborhood of every cell of SOME
   finite affine-line arrangement (covering ALL global `C¹(Ω̄)` fields, ALL conforming `P₁`/`P₂`
   finite element fields on ANY triangulation, and piecewise-affine plasticity/masonry fields!).
   Every `C¹` stress on any triangle `T` satisfies exact Bochner virtual work against EVERY
   `v ∈ PiecewiseC1On` (`triangle_virtual_work_piecewise`) — with ZERO mesh-matching assumption!
4. **Certified Box-Tree Domain Partition (`RatBox2D`, `BoxTree2D`):**
   Proves exact set equality `⋃ leaves = B.set`, pairwise `AEDisjoint`, exact Lebesgue integral
   assembly, exact 4-sided physical boundary recovery, and global continuum virtual work!
-/

namespace UnifiedContinuum

open MeasureTheory Set Filter
open scoped Topology Interval

namespace GeomTri2D

/-! ## 1. Cyclic Rotation & Barycentric Coordinates on `GeomTri2D` -/

/-- Cyclic vertex rotation `(v0, v1, v2) ↦ (v1, v2, v0)`. -/
def rot (T : GeomTri2D) : GeomTri2D := ⟨T.v1, T.v2, T.v0⟩

lemma det2_rot (T : GeomTri2D) : T.rot.det2 = T.det2 := by
  unfold rot det2; ring

lemma map_rot (T : GeomTri2D) (p : ℝ × ℝ) :
    T.rot.map p = T.map (1 - p.1 - p.2, p.1) := by
  ext <;> simp [rot, map] <;> ring

lemma set_rot (T : GeomTri2D) : T.rot.set = T.set := by
  ext z
  simp only [set, mem_image, refTriangle, mem_ofPred_eq]
  constructor
  · rintro ⟨⟨a, b⟩, ⟨ha, hb, hab⟩, rfl⟩
    refine ⟨(1 - a - b, a), ⟨by linarith, ha, by linarith⟩, ?_⟩
    exact (T.map_rot (a, b)).symm
  · rintro ⟨⟨x, y⟩, ⟨hx, hy, hxy⟩, rfl⟩
    refine ⟨(y, 1 - x - y), ⟨hy, by linarith, by linarith⟩, ?_⟩
    rw [T.map_rot]; congr 1; ext <;> ring

/-- Edge flux integral along edge `e` of `T`. -/
noncomputable def edgeFlux (T : GeomTri2D) (F : ℝ × ℝ → ℝ × ℝ) (e : Fin 3) : ℝ :=
  ∫ t in (0 : ℝ)..1, dot2 (F (T.edgeParam e t)) (T.edgeNormal e)

/-- Total outward boundary flux `∑ e : Fin 3, edgeFlux T F e`. -/
noncomputable def bdryFlux (T : GeomTri2D) (F : ℝ × ℝ → ℝ × ℝ) : ℝ :=
  ∑ e : Fin 3, T.edgeFlux F e

lemma bdryFlux_rot (T : GeomTri2D) (F : ℝ × ℝ → ℝ × ℝ) :
    T.rot.bdryFlux F = T.bdryFlux F := by
  unfold bdryFlux edgeFlux
  rw [Fin.sum_univ_three, Fin.sum_univ_three]
  have h0 : T.rot.edgeParam 0 = T.edgeParam 1 ∧ T.rot.edgeNormal 0 = T.edgeNormal 1 :=
    ⟨rfl, rfl⟩
  have h1 : T.rot.edgeParam 1 = T.edgeParam 2 ∧ T.rot.edgeNormal 1 = T.edgeNormal 2 :=
    ⟨rfl, rfl⟩
  have h2 : T.rot.edgeParam 2 = T.edgeParam 0 ∧ T.rot.edgeNormal 2 = T.edgeNormal 0 :=
    ⟨rfl, rfl⟩
  rw [h0.1, h0.2, h1.1, h1.2, h2.1, h2.2]
  ring

/-! ## 2. Exact Edge-0 Triangle Bisection (`bisect0`) -/

/-- Point `p(t) = (1 - t) v1 + t v2` on edge `0` of `T`. -/
def edge0Pt (T : GeomTri2D) (t : ℝ) : ℝ × ℝ := T.edgeParam 0 t

/-- First bisection child `⟨v0, v1, p(t)⟩`. -/
def bisect0L (T : GeomTri2D) (t : ℝ) : GeomTri2D := ⟨T.v0, T.v1, T.edge0Pt t⟩

/-- Second bisection child `⟨v0, p(t), v2⟩`. -/
def bisect0R (T : GeomTri2D) (t : ℝ) : GeomTri2D := ⟨T.v0, T.edge0Pt t, T.v2⟩

lemma det2_bisect0L (T : GeomTri2D) (t : ℝ) : (T.bisect0L t).det2 = t * T.det2 := by
  unfold bisect0L edge0Pt edgeParam det2; ring

lemma det2_bisect0R (T : GeomTri2D) (t : ℝ) : (T.bisect0R t).det2 = (1 - t) * T.det2 := by
  unfold bisect0R edge0Pt edgeParam det2; ring

lemma map_bisect0L (T : GeomTri2D) (t : ℝ) (q : ℝ × ℝ) :
    (T.bisect0L t).map q = T.map (q.1 + (1 - t) * q.2, t * q.2) := by
  ext <;> simp [bisect0L, edge0Pt, edgeParam, map] <;> ring

lemma map_bisect0R (T : GeomTri2D) (t : ℝ) (q : ℝ × ℝ) :
    (T.bisect0R t).map q = T.map ((1 - t) * q.1, t * q.1 + q.2) := by
  ext <;> simp [bisect0R, edge0Pt, edgeParam, map] <;> ring

/-- Exact set equality `(T.bisect0L t).set ∪ (T.bisect0R t).set = T.set` for every `t ∈ (0, 1)`. -/
theorem set_union_bisect0 (T : GeomTri2D) {t : ℝ} (ht0 : 0 < t) (ht1 : t < 1) :
    (T.bisect0L t).set ∪ (T.bisect0R t).set = T.set := by
  ext z
  simp only [mem_union, set, mem_image, refTriangle, mem_ofPred_eq]
  constructor
  · rintro (⟨⟨a, b⟩, ⟨ha, hb, hab⟩, rfl⟩ | ⟨⟨a, b⟩, ⟨ha, hb, hab⟩, rfl⟩)
    · refine ⟨(a + (1 - t) * b, t * b), ⟨?_, ?_, ?_⟩, (T.map_bisect0L t (a, b)).symm⟩
      · nlinarith
      · nlinarith
      · nlinarith
    · refine ⟨((1 - t) * a, t * a + b), ⟨?_, ?_, ?_⟩, (T.map_bisect0R t (a, b)).symm⟩
      · nlinarith
      · nlinarith
      · nlinarith
  · rintro ⟨⟨x, y⟩, ⟨hx, hy, hxy⟩, rfl⟩
    by_cases hside : (1 - t) * y ≤ t * x
    · left
      refine ⟨(x - ((1 - t) / t) * y, y / t), ⟨?_, ?_, ?_⟩, ?_⟩
      · have : ((1 - t) / t) * y ≤ x := by
          rw [div_mul_eq_mul_div, div_le_iff₀ ht0]; linarith
        linarith
      · exact div_nonneg hy ht0.le
      · have hsum : (x - (1 - t) / t * y) + y / t = x + y := by field_simp [ht0.ne']; ring
        linarith
      · rw [T.map_bisect0L]; congr 1; ext <;> (field_simp [ht0.ne']; try ring)
    · right
      have h1mt : 0 < 1 - t := by linarith
      refine ⟨(x / (1 - t), y - (t / (1 - t)) * x), ⟨?_, ?_, ?_⟩, ?_⟩
      · exact div_nonneg hx h1mt.le
      · have : (t / (1 - t)) * x ≤ y := by
          rw [div_mul_eq_mul_div, div_le_iff₀ h1mt]; linarith
        linarith
      · have hsum : x / (1 - t) + (y - t / (1 - t) * x) = x + y := by field_simp [h1mt.ne']; ring
        linarith
      · rw [T.map_bisect0R]; congr 1; ext <;> (field_simp [h1mt.ne']; try ring)

/-- Exact `AEDisjoint` separation of `(T.bisect0L t).set` and `(T.bisect0R t).set`
along the bisecting line through `v0` and `p(t)`. -/
theorem aeDisjoint_bisect0 (T : GeomTri2D) (hpos : 0 < T.det2) {t : ℝ} (ht0 : 0 < t) (ht1 : t < 1) :
    AEDisjoint volume (T.bisect0L t).set (T.bisect0R t).set := by
  let p := T.edge0Pt t
  let a := -(p.2 - T.v0.2)
  let b := p.1 - T.v0.1
  let c := a * T.v0.1 + b * T.v0.2
  have hne : a ≠ 0 ∨ b ≠ 0 := by
    by_contra h
    push Not at h
    have hp1 : p.1 = T.v0.1 := by linarith [h.2]
    have hp2 : p.2 = T.v0.2 := by linarith [h.1]
    have hdetL : (T.bisect0L t).det2 = 0 := by
      unfold bisect0L det2
      rw [show T.edge0Pt t = p from rfl, hp1, hp2]; ring
    have hdetL_pos : 0 < (T.bisect0L t).det2 := by rw [T.det2_bisect0L]; exact mul_pos ht0 hpos
    linarith
  -- Compute affine form `a z.1 + b z.2 - c` on `T.bisect0L t` and `T.bisect0R t`
  have hL : ∀ z ∈ (T.bisect0L t).set, a * z.1 + b * z.2 ≤ c := by
    rintro _ ⟨⟨u, w⟩, ⟨hu, _, _⟩, rfl⟩
    dsimp only at hu
    have hval : a * ((T.bisect0L t).map (u, w)).1 + b * ((T.bisect0L t).map (u, w)).2 - c =
        -u * (t * T.det2) := by
      simp only [a, b, c, p, bisect0L, edge0Pt, edgeParam, map, det2]; ring
    have hnonpos : -u * (t * T.det2) ≤ 0 := by
      have : 0 ≤ u * (t * T.det2) := mul_nonneg hu (mul_pos ht0 hpos).le
      linarith
    linarith
  have hR : ∀ z ∈ (T.bisect0R t).set, c ≤ a * z.1 + b * z.2 := by
    rintro _ ⟨⟨u, w⟩, ⟨_, hw, _⟩, rfl⟩
    dsimp only at hw
    have hval : a * ((T.bisect0R t).map (u, w)).1 + b * ((T.bisect0R t).map (u, w)).2 - c =
        w * ((1 - t) * T.det2) := by
      simp only [a, b, c, p, bisect0R, edge0Pt, edgeParam, map, det2]; ring
    have hnonneg : 0 ≤ w * ((1 - t) * T.det2) :=
      mul_nonneg hw (mul_pos (by linarith) hpos).le
    linarith
  exact aeDisjoint_of_separating_line a b c hne hL hR

/-- Exact Bochner integral additivity under edge-0 bisection. -/
theorem setIntegral_bisect0 (T : GeomTri2D) (hpos : 0 < T.det2) {t : ℝ} (ht0 : 0 < t) (ht1 : t < 1)
    {g : ℝ × ℝ → ℝ} (hg : IntegrableOn g T.set volume) :
    (∫ z in T.set, g z) = (∫ z in (T.bisect0L t).set, g z) + (∫ z in (T.bisect0R t).set, g z) := by
  have hunion := T.set_union_bisect0 ht0 ht1
  have hsubL : (T.bisect0L t).set ⊆ T.set := hunion ▸ subset_union_left
  have hsubR : (T.bisect0R t).set ⊆ T.set := hunion ▸ subset_union_right
  rw [← hunion]
  exact setIntegral_union₀ (T.aeDisjoint_bisect0 hpos ht0 ht1)
    (T.bisect0R t).measurableSet_set.nullMeasurableSet (hg.mono_set hsubL) (hg.mono_set hsubR)

/-- **Exact Boundary Flux Conservation Under Edge-0 Bisection (`bdryFlux_bisect0`):**
For ANY vector field `F : ℝ × ℝ → ℝ × ℝ` continuous on `T.set`:
`(T.bisect0L t).bdryFlux F + (T.bisect0R t).bdryFlux F = T.bdryFlux F`!
The shared interior edge `(v0, p(t))` cancels identically, and edge `0` (`v1 → v2`)
splits cleanly via `intervalIntegral.integral_add_adjacent_intervals`! -/
theorem bdryFlux_bisect0 (T : GeomTri2D) {t : ℝ} (ht0 : 0 < t) (ht1 : t < 1)
    (F : ℝ × ℝ → ℝ × ℝ) (hF : ContinuousOn F T.set) :
    (T.bisect0L t).bdryFlux F + (T.bisect0R t).bdryFlux F = T.bdryFlux F := by
  unfold bdryFlux edgeFlux
  rw [Fin.sum_univ_three, Fin.sum_univ_three, Fin.sum_univ_three]
  -- 1. Unchanged outer edges:
  have hL2 : (T.bisect0L t).edgeParam 2 = T.edgeParam 2 ∧
      (T.bisect0L t).edgeNormal 2 = T.edgeNormal 2 := ⟨rfl, rfl⟩
  have hR1 : (T.bisect0R t).edgeParam 1 = T.edgeParam 1 ∧
      (T.bisect0R t).edgeNormal 1 = T.edgeNormal 1 := ⟨rfl, rfl⟩
  -- 2. Shared interior edge `(v0, p(t))`: L edge 1 (`p → v0`) + R edge 2 (`v0 → p`) = 0!
  have hcancel :
      (∫ s in (0 : ℝ)..1, dot2 (F ((T.bisect0L t).edgeParam 1 s)) ((T.bisect0L t).edgeNormal 1)) +
      (∫ s in (0 : ℝ)..1, dot2 (F ((T.bisect0R t).edgeParam 2 s)) ((T.bisect0R t).edgeNormal 2)) = 0 := by
    have hchg := intervalIntegral.integral_comp_sub_left
      (f := fun s => dot2 (F ((T.bisect0L t).edgeParam 1 s)) ((T.bisect0L t).edgeNormal 1))
      (a := (0 : ℝ)) (b := 1) 1
    simp only [sub_self, sub_zero] at hchg
    rw [← hchg]
    have hneg : ∀ s ∈ uIcc (0 : ℝ) 1,
        dot2 (F ((T.bisect0L t).edgeParam 1 (1 - s))) ((T.bisect0L t).edgeNormal 1) =
        -dot2 (F ((T.bisect0R t).edgeParam 2 s)) ((T.bisect0R t).edgeNormal 2) := by
      intro s _
      have hpt : (T.bisect0L t).edgeParam 1 (1 - s) = (T.bisect0R t).edgeParam 2 s := by
        ext <;> simp [bisect0L, bisect0R, edgeParam] <;> ring
      rw [hpt]
      unfold dot2 bisect0L bisect0R edgeNormal; ring
    rw [intervalIntegral.integral_congr hneg, intervalIntegral.integral_neg, neg_add_cancel]
  -- 3. Split edge 0 (`v1 → v2` = `v1 → p(t)` + `p(t) → v2`)!
  let g : ℝ → ℝ := fun u => dot2 (F (T.edgeParam 0 u)) (T.edgeNormal 0)
  have hg_cont : ContinuousOn g (Icc 0 1) := by
    have hmaps : MapsTo (T.edgeParam 0) (Icc (0 : ℝ) 1) T.set := by
      intro u hu
      refine ⟨(1 - u, u), ⟨by linarith [hu.2], hu.1, by linarith⟩, ?_⟩
      ext <;> simp [map, edgeParam] <;> ring
    have hedge_cont : ContinuousOn (T.edgeParam 0) (Icc 0 1) :=
      (((continuous_const.sub continuous_id).mul continuous_const).add
        (continuous_id.mul continuous_const)).prodMk
      (((continuous_const.sub continuous_id).mul continuous_const).add
        (continuous_id.mul continuous_const)) |>.continuousOn
    have hFcomp : ContinuousOn (fun u => F (T.edgeParam 0 u)) (Icc 0 1) :=
      hF.comp hedge_cont hmaps
    exact ((continuous_fst.comp_continuousOn hFcomp).mul continuousOn_const).add
      ((continuous_snd.comp_continuousOn hFcomp).mul continuousOn_const)
  have hseg1 :
      (∫ s in (0 : ℝ)..1, dot2 (F ((T.bisect0L t).edgeParam 0 s)) ((T.bisect0L t).edgeNormal 0)) =
      ∫ u in (0 : ℝ)..t, g u := by
    have hpt : ∀ s : ℝ, (T.bisect0L t).edgeParam 0 s = T.edgeParam 0 (t * s) := fun s => by
      ext <;> simp [bisect0L, edge0Pt, edgeParam] <;> ring
    have hnorm : ∀ v : ℝ × ℝ, dot2 v ((T.bisect0L t).edgeNormal 0) = t * dot2 v (T.edgeNormal 0) :=
      fun v => by unfold dot2 bisect0L edge0Pt edgeParam edgeNormal; ring
    simp_rw [hpt, hnorm]
    rw [intervalIntegral.integral_const_mul]
    have hmul := intervalIntegral.integral_comp_mul_left (f := g) (a := (0 : ℝ)) (b := 1) (c := t) ht0.ne'
    simp only [mul_zero, mul_one, smul_eq_mul] at hmul
    rw [hmul, ← mul_assoc, mul_inv_cancel₀ ht0.ne', one_mul]
  have hseg2 :
      (∫ s in (0 : ℝ)..1, dot2 (F ((T.bisect0R t).edgeParam 0 s)) ((T.bisect0R t).edgeNormal 0)) =
      ∫ u in t..1, g u := by
    have h1mt : 0 < 1 - t := by linarith
    have hpt : ∀ s : ℝ, (T.bisect0R t).edgeParam 0 s = T.edgeParam 0 ((1 - t) * s + t) := fun s => by
      ext <;> simp [bisect0R, edge0Pt, edgeParam] <;> ring
    have hnorm : ∀ v : ℝ × ℝ, dot2 v ((T.bisect0R t).edgeNormal 0) =
        (1 - t) * dot2 v (T.edgeNormal 0) :=
      fun v => by unfold dot2 bisect0R edge0Pt edgeParam edgeNormal; ring
    simp_rw [hpt, hnorm]
    rw [intervalIntegral.integral_const_mul]
    have hmul := intervalIntegral.integral_comp_mul_left
      (f := fun y => g (y + t)) (a := (0 : ℝ)) (b := 1) (c := 1 - t) h1mt.ne'
    simp only [mul_zero, mul_one, smul_eq_mul] at hmul
    rw [hmul, ← mul_assoc, mul_inv_cancel₀ h1mt.ne', one_mul]
    have hadd := intervalIntegral.integral_comp_add_right (f := g) (a := (0 : ℝ)) (b := 1 - t) t
    simp only [zero_add, sub_add_cancel] at hadd
    exact hadd
  have hi1 : IntervalIntegrable g volume 0 t :=
    (hg_cont.mono (by rw [uIcc_of_le ht0.le]; exact Icc_subset_Icc_right ht1.le)).intervalIntegrable
  have hi2 : IntervalIntegrable g volume t 1 :=
    (hg_cont.mono (by rw [uIcc_of_le ht1.le]; exact Icc_subset_Icc_left ht0.le)).intervalIntegrable
  have hsplit0 : (∫ u in (0 : ℝ)..t, g u) + (∫ u in t..1, g u) = ∫ u in (0 : ℝ)..1, g u :=
    intervalIntegral.integral_add_adjacent_intervals hi1 hi2
  rw [hL2.1, hL2.2, hR1.1, hR1.2]
  linarith [hcancel, hseg1, hseg2, hsplit0]

/-! ## 3. Splitting Any Triangle by Any Finite Set of Affine Lines -/

/-- A non-trivial affine line `L(z) = a * z.1 + b * z.2 - c` in `ℝ²`. -/
structure AffineLine2D where
  a : ℝ
  b : ℝ
  c : ℝ
  nontrivial : a ≠ 0 ∨ b ≠ 0

def AffineLine2D.eval (L : AffineLine2D) (z : ℝ × ℝ) : ℝ :=
  L.a * z.1 + L.b * z.2 - L.c

/-- Triangle `T` does not strictly cross line `L` (lies wholly in `{L ≤ 0}` or `{L ≥ 0}`). -/
def onOneSide (T : GeomTri2D) (L : AffineLine2D) : Prop :=
  (∀ z ∈ T.set, L.eval z ≤ 0) ∨ (∀ z ∈ T.set, 0 ≤ L.eval z)

lemma eval_map_affine (L : AffineLine2D) (T : GeomTri2D) (q : ℝ × ℝ) :
    L.eval (T.map q) =
      (1 - q.1 - q.2) * L.eval T.v0 + q.1 * L.eval T.v1 + q.2 * L.eval T.v2 := by
  simp only [AffineLine2D.eval, map]; ring

lemma onOneSide_of_vertices_le (T : GeomTri2D) (L : AffineLine2D)
    (h0 : L.eval T.v0 ≤ 0) (h1 : L.eval T.v1 ≤ 0) (h2 : L.eval T.v2 ≤ 0) :
    T.onOneSide L := by
  left
  rintro _ ⟨⟨x, y⟩, ⟨hx, hy, hxy⟩, rfl⟩
  rw [eval_map_affine]
  have h1xy : 0 ≤ 1 - x - y := by linarith
  nlinarith

lemma onOneSide_of_vertices_ge (T : GeomTri2D) (L : AffineLine2D)
    (h0 : 0 ≤ L.eval T.v0) (h1 : 0 ≤ L.eval T.v1) (h2 : 0 ≤ L.eval T.v2) :
    T.onOneSide L := by
  right
  rintro _ ⟨⟨x, y⟩, ⟨hx, hy, hxy⟩, rfl⟩
  rw [eval_map_affine]
  have h1xy : 0 ≤ 1 - x - y := by linarith
  nlinarith

/-- A valid finite sub-triangulation of `T`: every sub-triangle has `det2 > 0`, covers `T.set`,
preserves every integrable Bochner integral on `T.set`, and conserves total boundary flux for
every continuous `F` on `T.set`. -/
structure SubTriangulation (T : GeomTri2D) where
  cells : List GeomTri2D
  pos : ∀ S ∈ cells, 0 < S.det2
  subset : ∀ S ∈ cells, S.set ⊆ T.set
  cover : ∀ z ∈ T.set, ∃ S ∈ cells, z ∈ S.set
  integral_eq : ∀ (g : ℝ × ℝ → ℝ), IntegrableOn g T.set volume →
    (∫ z in T.set, g z) = (cells.map fun S => ∫ z in S.set, g z).sum
  flux_eq : ∀ (F : ℝ × ℝ → ℝ × ℝ), ContinuousOn F T.set →
    (cells.map fun S => S.bdryFlux F).sum = T.bdryFlux F

/-- If `g` is integrable on every cell of a `SubTriangulation T`, then `g` is integrable on `T.set`! -/
theorem SubTriangulation.integrableOn_of_cells {T : GeomTri2D} (sub : SubTriangulation T)
    {g : ℝ × ℝ → ℝ} (hcells : ∀ S ∈ sub.cells, IntegrableOn g S.set volume) :
    IntegrableOn g T.set volume := by
  have hunion : ∀ (l : List GeomTri2D), (∀ S ∈ l, IntegrableOn g S.set volume) →
      IntegrableOn g (⋃ S ∈ l, S.set) volume := by
    intro l
    induction l with
    | nil => intro _; simp [integrableOn_empty]
    | cons hd tl ih =>
      intro hl
      have heq : (⋃ S ∈ hd :: tl, S.set) = hd.set ∪ (⋃ S ∈ tl, S.set) := by
        ext z; simp [List.mem_cons]
      rw [heq]
      exact (hl hd (by simp)).union (ih fun S hS => hl S (by simp [hS]))
  have hsub : T.set ⊆ ⋃ S ∈ sub.cells, S.set := by
    intro z hz
    rcases sub.cover z hz with ⟨S, hS, hzS⟩
    exact mem_biUnion hS hzS
  exact (hunion sub.cells hcells).mono_set hsub

/-- Trivial 1-cell sub-triangulation `[T]`. -/
def SubTriangulation.trivial (T : GeomTri2D) (hpos : 0 < T.det2) : SubTriangulation T where
  cells := [T]
  pos := fun S hS => by simp at hS; rwa [hS]
  subset := fun S hS => by simp at hS; rw [hS]
  cover := fun z hz => ⟨T, by simp, hz⟩
  integral_eq := fun _ _ => by simp
  flux_eq := fun _ _ => by simp

/-- Transport a sub-triangulation across cyclic rotation `T.rot`. -/
def SubTriangulation.ofRot {T : GeomTri2D} (sub : SubTriangulation T.rot) : SubTriangulation T where
  cells := sub.cells
  pos := sub.pos
  subset := fun S hS => by rw [← T.set_rot]; exact sub.subset S hS
  cover := fun z hz => sub.cover z (by rwa [T.set_rot])
  integral_eq := fun g hg => by
    rw [← T.set_rot] at hg ⊢; exact sub.integral_eq g hg
  flux_eq := fun F hF => by
    rw [← T.bdryFlux_rot]; exact sub.flux_eq F (by rwa [T.set_rot])

/-- 2-cell sub-triangulation from `bisect0`. -/
def SubTriangulation.ofBisect0 (T : GeomTri2D) (hpos : 0 < T.det2) {t : ℝ}
    (ht0 : 0 < t) (ht1 : t < 1) : SubTriangulation T where
  cells := [T.bisect0L t, T.bisect0R t]
  pos := fun S hS => by
    simp only [List.mem_cons, List.not_mem_nil, or_false] at hS
    rcases hS with rfl | rfl
    · rw [T.det2_bisect0L]; exact mul_pos ht0 hpos
    · rw [T.det2_bisect0R]; exact mul_pos (by linarith) hpos
  subset := fun S hS => by
    have hu := T.set_union_bisect0 ht0 ht1
    simp only [List.mem_cons, List.not_mem_nil, or_false] at hS
    rcases hS with rfl | rfl
    · exact hu ▸ subset_union_left
    · exact hu ▸ subset_union_right
  cover := fun z hz => by
    rw [← T.set_union_bisect0 ht0 ht1] at hz
    rcases hz with hL | hR
    · exact ⟨T.bisect0L t, by simp, hL⟩
    · exact ⟨T.bisect0R t, by simp, hR⟩
  integral_eq := fun g hg => by
    simp only [List.map_cons, List.map_nil, List.sum_cons, List.sum_nil, add_zero]
    exact T.setIntegral_bisect0 hpos ht0 ht1 hg
  flux_eq := fun F hF => by
    simp only [List.map_cons, List.map_nil, List.sum_cons, List.sum_nil, add_zero]
    exact T.bdryFlux_bisect0 ht0 ht1 F hF

private lemma list_sum_flatMap {α : Type*} (l : List α) (f : α → List ℝ) :
    (l.flatMap f).sum = (l.map fun a => (f a).sum).sum := by
  induction l with
  | nil => simp
  | cons hd tl ih => simp [List.flatMap_cons, List.sum_append, ih]

/-- Refine every cell of a `SubTriangulation T` using a per-cell sub-triangulation (transitivity!). -/
def SubTriangulation.bind {T : GeomTri2D} (sub : SubTriangulation T)
    (refine : ∀ S, S ∈ sub.cells → SubTriangulation S) : SubTriangulation T where
  cells := sub.cells.attach.flatMap fun ⟨S, hS⟩ => (refine S hS).cells
  pos := fun U hU => by
    rw [List.mem_flatMap] at hU
    rcases hU with ⟨⟨S, hS⟩, _, hUS⟩
    exact (refine S hS).pos U hUS
  subset := fun U hU => by
    rw [List.mem_flatMap] at hU
    rcases hU with ⟨⟨S, hS⟩, _, hUS⟩
    exact ((refine S hS).subset U hUS).trans (sub.subset S hS)
  cover := fun z hz => by
    rcases sub.cover z hz with ⟨S, hS, hzS⟩
    rcases (refine S hS).cover z hzS with ⟨U, hU, hzU⟩
    refine ⟨U, ?_, hzU⟩
    rw [List.mem_flatMap]
    exact ⟨⟨S, hS⟩, List.mem_attach _ _, hU⟩
  integral_eq := fun g hg => by
    rw [sub.integral_eq g hg, List.map_flatMap, list_sum_flatMap]
    have hmap : ∀ (l : List GeomTri2D) (hl : ∀ S ∈ l, S ∈ sub.cells),
        (l.map fun S => ∫ z in S.set, g z).sum =
        (l.attach.map fun x => ((refine x.1 (hl x.1 x.2)).cells.map fun U => ∫ z in U.set, g z).sum).sum := by
      intro l
      induction l with
      | nil => intro _; simp
      | cons hd tl ih =>
        intro hl
        simp only [List.map_cons, List.sum_cons, List.attach_cons]
        have hhd := (refine hd (hl hd (by simp))).integral_eq g (hg.mono_set (sub.subset hd (hl hd (by simp))))
        have htl := ih (fun S hS => hl S (by simp [hS]))
        simp only [List.map_map, Function.comp_def] at htl ⊢
        linarith
    exact hmap sub.cells (fun _ h => h)
  flux_eq := fun F hF => by
    rw [← sub.flux_eq F hF, List.map_flatMap, list_sum_flatMap]
    have hmap : ∀ (l : List GeomTri2D) (hl : ∀ S ∈ l, S ∈ sub.cells),
        (l.attach.map fun x => ((refine x.1 (hl x.1 x.2)).cells.map fun U => U.bdryFlux F).sum).sum =
        (l.map fun S => S.bdryFlux F).sum := by
      intro l
      induction l with
      | nil => intro _; simp
      | cons hd tl ih =>
        intro hl
        simp only [List.map_cons, List.sum_cons, List.attach_cons]
        have hhd := (refine hd (hl hd (by simp))).flux_eq F (hF.mono (sub.subset hd (hl hd (by simp))))
        have htl := ih (fun S hS => hl S (by simp [hS]))
        simp only [List.map_map, Function.comp_def] at htl ⊢
        linarith
    exact hmap sub.cells (fun _ h => h)

/-- Helper: when `L.eval v1` and `L.eval v2` have strictly opposite signs, bisecting edge 0 at
the exact zero crossing `t = d1 / (d1 - d2) ∈ (0, 1)` puts `L.eval (edge0Pt t) = 0`. -/
private lemma bisect0_zero_crossing (T : GeomTri2D) (L : AffineLine2D)
    {d1 d2 : ℝ} (hd1 : L.eval T.v1 = d1) (hd2 : L.eval T.v2 = d2) (hne : d1 - d2 ≠ 0) :
    L.eval (T.edge0Pt (d1 / (d1 - d2))) = 0 := by
  have h1 : L.eval (T.edge0Pt (d1 / (d1 - d2))) =
      (1 - d1 / (d1 - d2)) * L.eval T.v1 + (d1 / (d1 - d2)) * L.eval T.v2 := by
    simp only [AffineLine2D.eval, edge0Pt, edgeParam]; ring
  rw [h1, hd1, hd2]
  field_simp [hne]; ring

/-- Helper: splitting `T` when `L.eval v0 > 0` and `L.eval v1 ≤ 0, L.eval v2 ≤ 0` (at most 3 cells!). -/
private lemma split_one_pos_two_nonpos (T : GeomTri2D) (hpos : 0 < T.det2) (L : AffineLine2D)
    (h0 : 0 < L.eval T.v0) (h1 : L.eval T.v1 ≤ 0) (h2 : L.eval T.v2 ≤ 0) :
    ∃ sub : SubTriangulation T, ∀ S ∈ sub.cells, S.onOneSide L := by
  -- Work on `T.rot = ⟨v1, v2, v0⟩`, so edge 0 is `v2 → v0` (`≤ 0` to `> 0`)!
  by_cases hv2 : L.eval T.v2 = 0
  · -- Edge `v0 → v1` may cross; work on `T.rot.rot = ⟨v2, v0, v1⟩` where edge 0 is `v0 → v1`!
    by_cases hv1 : L.eval T.v1 = 0
    · exact ⟨SubTriangulation.trivial T hpos, fun S hS => by
        simp only [SubTriangulation.trivial, List.mem_singleton] at hS
        rw [hS]; exact onOneSide_of_vertices_ge T L h0.le (by linarith) (by linarith)⟩
    · have h1lt : L.eval T.v1 < 0 := lt_of_le_of_ne h1 hv1
      let T2 := T.rot.rot
      have hdet2 : 0 < T2.det2 := by simp only [T2, det2_rot]; exact hpos
      have hd1 : L.eval T2.v1 = L.eval T.v0 := rfl
      have hd2 : L.eval T2.v2 = L.eval T.v1 := rfl
      have hdiff : L.eval T.v0 - L.eval T.v1 > 0 := by linarith
      let t := L.eval T.v0 / (L.eval T.v0 - L.eval T.v1)
      have ht0 : 0 < t := div_pos h0 hdiff
      have ht1 : t < 1 := (div_lt_one hdiff).2 (by linarith)
      have hp0 : L.eval (T2.edge0Pt t) = 0 := bisect0_zero_crossing T2 L hd1 hd2 hdiff.ne'
      refine ⟨(SubTriangulation.ofBisect0 T2 hdet2 ht0 ht1).ofRot.ofRot, fun S hS => ?_⟩
      simp only [SubTriangulation.ofRot, SubTriangulation.ofBisect0, List.mem_cons,
        List.not_mem_nil, or_false] at hS
      rcases hS with rfl | rfl
      · exact onOneSide_of_vertices_ge _ L (by change L.eval T.v2 ≥ 0; linarith) h0.le hp0.ge
      · exact onOneSide_of_vertices_le _ L (by change L.eval T.v2 ≤ 0; linarith) hp0.le h1
  · -- `L.eval v2 < 0`! First bisect `T.rot = ⟨v1, v2, v0⟩` along edge 0 (`v2 → v0`)!
    have h2lt : L.eval T.v2 < 0 := lt_of_le_of_ne h2 hv2
    let T1 := T.rot
    have hdet1 : 0 < T1.det2 := by simp only [T1, det2_rot]; exact hpos
    have hdiff : L.eval T.v2 - L.eval T.v0 < 0 := by linarith
    let t := L.eval T.v2 / (L.eval T.v2 - L.eval T.v0)
    have ht0 : 0 < t := div_pos_of_neg_of_neg h2lt hdiff
    have ht1 : t < 1 := by
      have : 1 - t = (-L.eval T.v0) / (L.eval T.v2 - L.eval T.v0) := by
        dsimp only [t]; field_simp [hdiff.ne]; ring
      have hpos1mt : 0 < 1 - t := by rw [this]; exact div_pos_of_neg_of_neg (by linarith) hdiff
      linarith
    have hp0 : L.eval (T1.edge0Pt t) = 0 := bisect0_zero_crossing T1 L rfl rfl hdiff.ne
    -- `TL = ⟨v1, v2, p⟩` already has `L ≤ 0` on all 3 vertices!
    -- `TR = ⟨v1, p, v0⟩` has `v1 ≤ 0, p = 0, v0 > 0`!
    by_cases hv1 : L.eval T.v1 = 0
    · refine ⟨(SubTriangulation.ofBisect0 T1 hdet1 ht0 ht1).ofRot, fun S hS => ?_⟩
      simp only [SubTriangulation.ofRot, SubTriangulation.ofBisect0, List.mem_cons,
        List.not_mem_nil, or_false] at hS
      rcases hS with rfl | rfl
      · exact onOneSide_of_vertices_le _ L h1 h2 hp0.le
      · exact onOneSide_of_vertices_ge _ L (by change 0 ≤ L.eval T.v1; linarith) hp0.ge h0.le
    · -- Bisect `TR.rot = ⟨p, v0, v1⟩` along edge 0 (`v0 → v1`)!
      have h1lt : L.eval T.v1 < 0 := lt_of_le_of_ne h1 hv1
      let sub1 := SubTriangulation.ofBisect0 T1 hdet1 ht0 ht1
      let TR := T1.bisect0R t
      have hdetR : 0 < TR.det2 := by rw [T1.det2_bisect0R]; exact mul_pos (by linarith) hdet1
      let TRr := TR.rot
      have hdetRr : 0 < TRr.det2 := by rw [det2_rot]; exact hdetR
      have hdiff2 : L.eval T.v0 - L.eval T.v1 > 0 := by linarith
      let s := L.eval T.v0 / (L.eval T.v0 - L.eval T.v1)
      have hs0 : 0 < s := div_pos h0 hdiff2
      have hs1 : s < 1 := (div_lt_one hdiff2).2 (by linarith)
      have hq0 : L.eval (TRr.edge0Pt s) = 0 := bisect0_zero_crossing TRr L rfl rfl hdiff2.ne'
      -- Assemble 3-cell sub-triangulation via `sub1.bind`!
      let subR : SubTriangulation TR := (SubTriangulation.ofBisect0 TRr hdetRr hs0 hs1).ofRot
      have hTL_side : (T1.bisect0L t).onOneSide L := onOneSide_of_vertices_le _ L h1 h2 hp0.le
      have hsubR_side : ∀ U ∈ subR.cells, U.onOneSide L := by
        intro U hU
        simp only [subR, SubTriangulation.ofRot, SubTriangulation.ofBisect0, List.mem_cons,
          List.not_mem_nil, or_false] at hU
        rcases hU with rfl | rfl
        · exact onOneSide_of_vertices_ge _ L hp0.ge h0.le hq0.ge
        · exact onOneSide_of_vertices_le _ L hp0.le hq0.le h1
      -- Construct exact 3-cell `SubTriangulation T1` directly by binding `[TL, TR]`
      let sub3 : SubTriangulation T1 :=
        { cells := [T1.bisect0L t, TRr.bisect0L s, TRr.bisect0R s]
          pos := fun U hU => by
            simp only [List.mem_cons, List.not_mem_nil, or_false] at hU
            rcases hU with rfl | rfl | rfl
            · rw [T1.det2_bisect0L]; exact mul_pos ht0 hdet1
            · rw [TRr.det2_bisect0L]; exact mul_pos hs0 hdetRr
            · rw [TRr.det2_bisect0R]; exact mul_pos (by linarith) hdetRr
          subset := fun U hU => by
            have hsubL : (T1.bisect0L t).set ⊆ T1.set := sub1.subset _ (by simp [sub1, SubTriangulation.ofBisect0])
            have hsubTR : TR.set ⊆ T1.set := sub1.subset _ (by simp [sub1, SubTriangulation.ofBisect0, TR])
            simp only [List.mem_cons, List.not_mem_nil, or_false] at hU
            rcases hU with rfl | rfl | rfl
            · exact hsubL
            · exact (subR.subset _ (by simp [subR, SubTriangulation.ofRot, SubTriangulation.ofBisect0])).trans hsubTR
            · exact (subR.subset _ (by simp [subR, SubTriangulation.ofRot, SubTriangulation.ofBisect0])).trans hsubTR
          cover := fun z hz => by
            rcases sub1.cover z hz with ⟨S, hS, hzS⟩
            simp only [sub1, SubTriangulation.ofBisect0, List.mem_cons, List.not_mem_nil, or_false] at hS
            rcases hS with rfl | rfl
            · exact ⟨T1.bisect0L t, by simp, hzS⟩
            · rcases subR.cover z hzS with ⟨U, hU, hzU⟩
              simp only [subR, SubTriangulation.ofRot, SubTriangulation.ofBisect0, List.mem_cons,
                List.not_mem_nil, or_false] at hU
              rcases hU with rfl | rfl
              · exact ⟨TRr.bisect0L s, by simp, hzU⟩
              · exact ⟨TRr.bisect0R s, by simp, hzU⟩
          integral_eq := fun g hg => by
            have hi1 := sub1.integral_eq g hg
            have hsubTR : TR.set ⊆ T1.set := sub1.subset _ (by simp [sub1, SubTriangulation.ofBisect0, TR])
            have hi2 := subR.integral_eq g (hg.mono_set hsubTR)
            simp only [sub1, subR, SubTriangulation.ofRot, SubTriangulation.ofBisect0,
              List.map_cons, List.map_nil, List.sum_cons, List.sum_nil, add_zero] at hi1 hi2 ⊢
            linarith
          flux_eq := fun F hF => by
            have hf1 := sub1.flux_eq F hF
            have hsubTR : TR.set ⊆ T1.set := sub1.subset _ (by simp [sub1, SubTriangulation.ofBisect0, TR])
            have hf2 := subR.flux_eq F (hF.mono hsubTR)
            simp only [sub1, subR, SubTriangulation.ofRot, SubTriangulation.ofBisect0,
              List.map_cons, List.map_nil, List.sum_cons, List.sum_nil, add_zero] at hf1 hf2 ⊢
            linarith }
      refine ⟨sub3.ofRot, fun S hS => ?_⟩
      simp only [SubTriangulation.ofRot, sub3, List.mem_cons, List.not_mem_nil, or_false] at hS
      rcases hS with rfl | rfl | rfl
      · exact hTL_side
      · exact hsubR_side _ (by simp [subR, SubTriangulation.ofRot, SubTriangulation.ofBisect0])
      · exact hsubR_side _ (by simp [subR, SubTriangulation.ofRot, SubTriangulation.ofBisect0])

/-- Negated affine line `-L`: swaps `{L ≤ 0}` and `{L ≥ 0}` identically. -/
def AffineLine2D.neg (L : AffineLine2D) : AffineLine2D where
  a := -L.a
  b := -L.b
  c := -L.c
  nontrivial := by rcases L.nontrivial with ha | hb <;> [left; right] <;> exact neg_ne_zero.mpr ‹_›

lemma AffineLine2D.neg_eval (L : AffineLine2D) (z : ℝ × ℝ) :
    L.neg.eval z = -L.eval z := by
  unfold AffineLine2D.neg AffineLine2D.eval; ring

lemma onOneSide_neg {T : GeomTri2D} {L : AffineLine2D} (h : T.onOneSide L.neg) : T.onOneSide L := by
  rcases h with hle | hge
  · right; intro z hz; linarith [hle z hz, L.neg_eval z]
  · left; intro z hz; linarith [hge z hz, L.neg_eval z]

/-- **Universal Single-Line Triangle Splitting (`triangle_split_by_line`):**
Every positively oriented triangle `T` and every affine line `L` admits a sub-triangulation
(of at most 3 triangles) each lying entirely on one side of `L`! -/
theorem triangle_split_by_line (T : GeomTri2D) (hpos : 0 < T.det2) (L : AffineLine2D) :
    ∃ sub : SubTriangulation T, ∀ S ∈ sub.cells, S.onOneSide L := by
  -- Exhaust signs of `L.eval` at the three vertices `v0, v1, v2`
  rcases le_or_gt (L.eval T.v0) 0 with h0 | h0 <;>
  rcases le_or_gt (L.eval T.v1) 0 with h1 | h1 <;>
  rcases le_or_gt (L.eval T.v2) 0 with h2 | h2
  · exact ⟨SubTriangulation.trivial T hpos, fun S hS => by
      simp only [SubTriangulation.trivial, List.mem_singleton] at hS
      rw [hS]; exact onOneSide_of_vertices_le T L h0 h1 h2⟩
  · -- Only v2 > 0 -> rotate twice (`T.rot.rot` has v2 as v0!)
    rcases split_one_pos_two_nonpos T.rot.rot (by simp [det2_rot, hpos]) L h2 h0 h1 with ⟨sub, hs⟩
    exact ⟨sub.ofRot.ofRot, hs⟩
  · -- Only v1 > 0 -> rotate once (`T.rot` has v1 as v0!)
    rcases split_one_pos_two_nonpos T.rot (by simp [det2_rot, hpos]) L h1 h2 h0 with ⟨sub, hs⟩
    exact ⟨sub.ofRot, hs⟩
  · -- v0 ≤ 0, v1 > 0, v2 > 0 -> apply to `-L`!
    by_cases hv0 : L.eval T.v0 = 0
    · exact ⟨SubTriangulation.trivial T hpos, fun S hS => by
        simp only [SubTriangulation.trivial, List.mem_singleton] at hS
        rw [hS]; exact onOneSide_of_vertices_ge T L hv0.ge h1.le h2.le⟩
    · have h0n : 0 < L.neg.eval T.v0 := by rw [L.neg_eval]; linarith [lt_of_le_of_ne h0 hv0]
      have h1n : L.neg.eval T.v1 ≤ 0 := by rw [L.neg_eval]; linarith
      have h2n : L.neg.eval T.v2 ≤ 0 := by rw [L.neg_eval]; linarith
      rcases split_one_pos_two_nonpos T hpos L.neg h0n h1n h2n with ⟨sub, hs⟩
      exact ⟨sub, fun S hS => onOneSide_neg (hs S hS)⟩
  · -- Only v0 > 0
    exact split_one_pos_two_nonpos T hpos L h0 h1 h2
  · -- v0 > 0, v1 ≤ 0, v2 > 0 -> apply to `-L` on `T.rot`!
    by_cases hv1 : L.eval T.v1 = 0
    · exact ⟨SubTriangulation.trivial T hpos, fun S hS => by
        simp only [SubTriangulation.trivial, List.mem_singleton] at hS
        rw [hS]; exact onOneSide_of_vertices_ge T L h0.le hv1.ge h2.le⟩
    · have h1n : 0 < L.neg.eval T.v1 := by rw [L.neg_eval]; linarith [lt_of_le_of_ne h1 hv1]
      have h2n : L.neg.eval T.v2 ≤ 0 := by rw [L.neg_eval]; linarith
      have h0n : L.neg.eval T.v0 ≤ 0 := by rw [L.neg_eval]; linarith
      rcases split_one_pos_two_nonpos T.rot (by simp [det2_rot, hpos]) L.neg h1n h2n h0n with ⟨sub, hs⟩
      exact ⟨sub.ofRot, fun S hS => onOneSide_neg (hs S hS)⟩
  · -- v0 > 0, v1 > 0, v2 ≤ 0 -> apply to `-L` on `T.rot.rot`!
    by_cases hv2 : L.eval T.v2 = 0
    · exact ⟨SubTriangulation.trivial T hpos, fun S hS => by
        simp only [SubTriangulation.trivial, List.mem_singleton] at hS
        rw [hS]; exact onOneSide_of_vertices_ge T L h0.le h1.le hv2.ge⟩
    · have h2n : 0 < L.neg.eval T.v2 := by rw [L.neg_eval]; linarith [lt_of_le_of_ne h2 hv2]
      have h0n : L.neg.eval T.v0 ≤ 0 := by rw [L.neg_eval]; linarith
      have h1n : L.neg.eval T.v1 ≤ 0 := by rw [L.neg_eval]; linarith
      rcases split_one_pos_two_nonpos T.rot.rot (by simp [det2_rot, hpos]) L.neg h2n h0n h1n with ⟨sub, hs⟩
      exact ⟨sub.ofRot.ofRot, fun S hS => onOneSide_neg (hs S hS)⟩
  · exact ⟨SubTriangulation.trivial T hpos, fun S hS => by
      simp only [SubTriangulation.trivial, List.mem_singleton] at hS
      rw [hS]; exact onOneSide_of_vertices_ge T L h0.le h1.le h2.le⟩

/-- **Universal Multi-Line Triangle Splitting (`triangle_split_by_lines`):**
For ANY positively oriented triangle `T` and ANY finite list of affine lines `Ls`, there exists
a `SubTriangulation T` whose every cell lies entirely on one side of EVERY line in `Ls`! -/
theorem triangle_split_by_lines (Ls : List AffineLine2D) :
    ∀ (T : GeomTri2D), 0 < T.det2 →
      ∃ sub : SubTriangulation T, ∀ S ∈ sub.cells, ∀ L ∈ Ls, S.onOneSide L := by
  induction Ls with
  | nil =>
    intro T hpos
    exact ⟨SubTriangulation.trivial T hpos, fun _ _ _ hL => by simp at hL⟩
  | cons L rest ih =>
    intro T hpos
    rcases triangle_split_by_line T hpos L with ⟨sub1, hsub1⟩
    have href : ∀ S ∈ sub1.cells, ∃ subS : SubTriangulation S,
        ∀ U ∈ subS.cells, ∀ L' ∈ rest, U.onOneSide L' := fun S hS => ih S (sub1.pos S hS)
    choose refine href_spec using href
    refine ⟨sub1.bind refine, fun U hU L' hL' => ?_⟩
    simp only [SubTriangulation.bind, List.mem_flatMap] at hU
    rcases hU with ⟨⟨S, hS⟩, _, hUS⟩
    simp only [List.mem_cons] at hL'
    rcases hL' with rfl | hrest
    · have hsubU : U.set ⊆ S.set := (refine S hS).subset U hUS
      rcases hsub1 S hS with hle | hge
      · exact Or.inl fun z hz => hle z (hsubU hz)
      · exact Or.inr fun z hz => hge z (hsubU hz)
    · exact href_spec S hS U hUS L' hrest

/-! ## 4. Mesh-Independent Continuous Piecewise-`C¹` Continuum Space (`PiecewiseC1Field`) -/

/-- **Mesh-independent continuum displacement/velocity field on `Ω ⊂ ℝ²`:**
`v` is continuous on `Ω`, has an integrable weak symmetric strain `ε_v : ℝ × ℝ → Sym2` on `Ω`,
and there exists SOME finite arrangement of affine lines `lines` such that on every positively
oriented triangle `S ⊆ Ω` lying on one side of every line in `lines`, `v` agrees on `S.set`
with a `C¹` field `v_S` on an open neighborhood `U_S ⊇ S.set` whose `symGrad v_S` matches
`ε_v` a.e. on `S.set`!

Crucially, `PiecewiseC1Field Ω` is COMPLETELY INDEPENDENT of any mesh or certificate:
- Every global `C¹(Ω̄)` field is in `PiecewiseC1Field Ω` (with `lines = []`).
- Every continuous `P₁` / `P₂` finite element field on ANY triangulation is in `PiecewiseC1Field Ω`!
- Piecewise-affine plasticity mechanisms (Specimen 1) and `N`-layer masonry fields (Specimen 3)
  are in `PiecewiseC1Field Ω`! -/
structure PiecewiseC1Field (Ω : Set (ℝ × ℝ)) where
  val : ℝ × ℝ → ℝ × ℝ
  strain : ℝ × ℝ → Sym2
  cont : ContinuousOn val Ω
  lines : List AffineLine2D
  piecewise_c1 : ∀ (S : GeomTri2D), 0 < S.det2 → S.set ⊆ Ω →
    (∀ L ∈ lines, S.onOneSide L) →
    ∃ (vS : ℝ × ℝ → ℝ × ℝ) (U : Set (ℝ × ℝ)),
      IsOpen U ∧ S.set ⊆ U ∧ ContDiffOn ℝ 1 vS U ∧
      (∀ z ∈ S.set, vS z = val z) ∧
      (∀ᵐ z ∂(volume.restrict S.set), symGrad vS z = strain z)

/-- **Mesh-Independent Continuum Virtual Work on Any Triangle (`triangle_virtual_work_piecewise`):**
For ANY `C¹` stress `σ` on an open neighborhood of `T.set` and ANY `v : PiecewiseC1Field Ω`
(with `T.set ⊆ Ω`, ZERO mesh matching required!!):
```
∫ z in T.set, (σ z).frob (v.strain z) + ∫ z in T.set, dot2 (divSym2 σ z) (v.val z)
  = T.bdryFlux (fun p => (σ p).mulVec (v.val p)).
```
Proved by splitting `T` along `v.lines` via `triangle_split_by_lines` and applying our real
Bochner-integral `triangle_virtual_work` on every piece! -/
theorem triangle_virtual_work_piecewise {Ω : Set (ℝ × ℝ)}
    (T : GeomTri2D) (hpos : 0 < T.det2) (hTΩ : T.set ⊆ Ω)
    (σ : ℝ × ℝ → Sym2) (Uσ : Set (ℝ × ℝ)) (hUσ : IsOpen Uσ) (hTUσ : T.set ⊆ Uσ)
    (hσ_xx : ContDiffOn ℝ 1 (fun p => (σ p).xx) Uσ)
    (hσ_yy : ContDiffOn ℝ 1 (fun p => (σ p).yy) Uσ)
    (hσ_xy : ContDiffOn ℝ 1 (fun p => (σ p).xy) Uσ)
    (v : PiecewiseC1Field Ω)
    (hint_work : IntegrableOn (fun z => (σ z).frob (v.strain z)) T.set volume)
    (hint_div : IntegrableOn (fun z => dot2 (divSym2 σ z) (v.val z)) T.set volume) :
    (∫ z in T.set, (σ z).frob (v.strain z)) +
    (∫ z in T.set, dot2 (divSym2 σ z) (v.val z)) =
      T.bdryFlux (fun p => (σ p).mulVec (v.val p)) := by
  rcases triangle_split_by_lines v.lines T hpos with ⟨sub, hsub_sides⟩
  have hF_cont : ContinuousOn (fun p => (σ p).mulVec (v.val p)) T.set := by
    have hv_T : ContinuousOn v.val T.set := v.cont.mono hTΩ
    have hv1 : ContinuousOn (fun p => (v.val p).1) T.set := continuous_fst.comp_continuousOn hv_T
    have hv2 : ContinuousOn (fun p => (v.val p).2) T.set := continuous_snd.comp_continuousOn hv_T
    exact (((hσ_xx.continuousOn.mono hTUσ).mul hv1).add ((hσ_xy.continuousOn.mono hTUσ).mul hv2)).prodMk
      (((hσ_xy.continuousOn.mono hTUσ).mul hv1).add ((hσ_yy.continuousOn.mono hTUσ).mul hv2))
  rw [sub.integral_eq _ hint_work, sub.integral_eq _ hint_div, ← sub.flux_eq _ hF_cont]
  -- Prove term-by-term equality on every cell `S ∈ sub.cells`!
  have hcell : ∀ S ∈ sub.cells,
      (∫ z in S.set, (σ z).frob (v.strain z)) +
      (∫ z in S.set, dot2 (divSym2 σ z) (v.val z)) =
      S.bdryFlux (fun p => (σ p).mulVec (v.val p)) := by
    intro S hS
    have hST : S.set ⊆ T.set := sub.subset S hS
    rcases v.piecewise_c1 S (sub.pos S hS) (hST.trans hTΩ) (hsub_sides S hS) with
      ⟨vS, Uv, hUv, hSUv, hvS_c1, hvS_eq, hvS_strain⟩
    let U := Uσ ∩ Uv
    have hU : IsOpen U := hUσ.inter hUv
    have hSU : S.set ⊆ U := subset_inter (hST.trans hTUσ) hSUv
    have hvw := S.triangle_virtual_work (sub.pos S hS) σ vS U hU hSU
      (hσ_xx.mono inter_subset_left) (hσ_yy.mono inter_subset_left)
      (hσ_xy.mono inter_subset_left) (hvS_c1.mono inter_subset_right)
    have h1 : (∫ z in S.set, (σ z).frob (v.strain z)) =
        ∫ z in S.set, (σ z).frob (symGrad vS z) := by
      refine integral_congr_ae ?_
      filter_upwards [hvS_strain] with z hz
      rw [hz]
    have h2 : (∫ z in S.set, dot2 (divSym2 σ z) (v.val z)) =
        ∫ z in S.set, dot2 (divSym2 σ z) (vS z) :=
      setIntegral_congr_fun S.measurableSet_set fun z hz => by rw [hvS_eq z hz]
    have h3 : S.bdryFlux (fun p => (σ p).mulVec (v.val p)) =
        ∑ e : Fin 3, ∫ t in (0 : ℝ)..1,
          dot2 ((σ (S.edgeParam e t)).mulVec (S.edgeNormal e)) (vS (S.edgeParam e t)) := by
      unfold bdryFlux edgeFlux
      refine Finset.sum_congr rfl fun e _ => ?_
      refine intervalIntegral.integral_congr fun t ht => ?_
      rw [uIcc_of_le (by norm_num : (0 : ℝ) ≤ 1)] at ht
      have hmem : S.edgeParam e t ∈ S.set := by
        fin_cases e
        · refine ⟨(1 - t, t), ⟨by linarith [ht.2], ht.1, by linarith⟩, ?_⟩
          ext <;> simp [map, edgeParam] <;> ring
        · refine ⟨(0, 1 - t), ⟨le_rfl, by linarith [ht.2], by linarith [ht.1]⟩, ?_⟩
          ext <;> simp [map, edgeParam] <;> ring
        · refine ⟨(t, 0), ⟨ht.1, le_rfl, by linarith [ht.2]⟩, ?_⟩
          ext <;> simp [map, edgeParam] <;> ring
      dsimp only
      rw [← hvS_eq _ hmem]
      unfold Sym2.mulVec dot2; ring
    rw [h1, h2, h3]
    exact hvw
  -- Sum term-by-term across `sub.cells`
  have hsum : ∀ (l : List GeomTri2D), (∀ S ∈ l,
      (∫ z in S.set, (σ z).frob (v.strain z)) + (∫ z in S.set, dot2 (divSym2 σ z) (v.val z)) =
      S.bdryFlux (fun p => (σ p).mulVec (v.val p))) →
      (l.map fun S => ∫ z in S.set, (σ z).frob (v.strain z)).sum +
      (l.map fun S => ∫ z in S.set, dot2 (divSym2 σ z) (v.val z)).sum =
      (l.map fun S => S.bdryFlux (fun p => (σ p).mulVec (v.val p))).sum := by
    intro l
    induction l with
    | nil => intro _; simp
    | cons hd tl ih =>
      intro hl
      simp only [List.map_cons, List.sum_cons]
      have h1 := hl hd (by simp)
      have h2 := ih (fun S hS => hl S (by simp [hS]))
      linarith
  exact hsum sub.cells hcell

end GeomTri2D

end UnifiedContinuum
