import Mathlib.MeasureTheory.Integral.Prod
import Mathlib.MeasureTheory.Integral.Bochner.Set
import Mathlib.MeasureTheory.Integral.IntervalIntegral.FundThmCalculus
import Mathlib.MeasureTheory.Function.Jacobian
import Mathlib.MeasureTheory.Measure.Lebesgue.EqHaar
import Mathlib.MeasureTheory.Measure.Haar.NormedSpace
import Mathlib.MeasureTheory.Measure.Haar.Unique
import Mathlib.Analysis.Calculus.ContDiff.Basic
import Mathlib.Analysis.Calculus.ContDiff.Operations
import Mathlib.Analysis.Calculus.FDeriv.Prod
import Mathlib.Analysis.Calculus.FDeriv.Linear
import Mathlib.Analysis.Calculus.FDeriv.Mul
import Mathlib.Analysis.SpecialFunctions.Integrals.Basic
import Mathlib.LinearAlgebra.Matrix.Determinant.Basic

/-!
# Real Lebesgue/Bochner Simplex Divergence Theorem & Exact Triangle Moments in ℝ²

This module closes the continuum modeling boundary for 2D simplicial finite elements over
true Mathlib Bochner integrals on `ℝ × ℝ` — with **no polynomial restriction** on the test
displacement/velocity field `v`:

1. **`refTriangle_flux`:** Genuine Bochner-integral Divergence Theorem on the closed reference
   triangle `refTriangle = {(ξ, η) | 0 ≤ ξ ∧ 0 ≤ η ∧ ξ + η ≤ 1}` for every `C¹` vector field
   `F : ℝ × ℝ → ℝ × ℝ` on an open neighborhood `U ⊇ refTriangle`, proved purely from
   Fubini (`MeasureTheory.integral_prod` / `integral_prod_symm`) and 1D FTC
   (`intervalIntegral.integral_eq_sub_of_hasDerivAt`).
2. **`triangle_flux`:** Arbitrary positively oriented physical triangle `T = triMap v0 v1 v2 '' refTriangle`
   (`det2D > 0`), proved by Piola cofactor pullback + `MeasureTheory.integral_image_eq_integral_abs_det_fderiv_smul`.
3. **`triangle_virtual_work`:** True continuum virtual-work / Green's identity on any triangle `T`:
   `∫ z in T, frob (σ z) (symGrad v z) + ∫ z in T, dot2 (divSym2 σ z) (v z) = ∑ edge flux integrals`
   for **every** `C¹` displacement/velocity `v` and every `C¹` symmetric stress field `σ`.
4. **Exact Bochner polynomial moments on `refTriangle` and any physical triangle `T`:**
   Proves that rational simplex quadrature formulas equal the true Lebesgue integral over `T`.
5. **Measure-zero line intersection (`aeDisjoint_of_separating_line`):**
   Proves via `MeasureTheory.Measure.addHaar_affineSubspace` that triangles on opposite sides
   of an affine line are `AEDisjoint` for 2D Lebesgue measure.
-/

namespace UnifiedContinuum

open MeasureTheory Set Filter
open scoped Topology Interval

/-! ## 1. 2D Symmetric Tensors & Differential Operators over `ℝ × ℝ` -/

/-- Symmetric 2×2 tensor with physical components `(xx, yy, xy)` and physical Frobenius pairing. -/
@[ext]
structure Sym2 where
  xx : ℝ
  yy : ℝ
  xy : ℝ

namespace Sym2

/-- Physical Frobenius inner product `s : e = s_xx e_xx + s_yy e_yy + 2 s_xy e_xy`. -/
def frob (s e : Sym2) : ℝ :=
  s.xx * e.xx + s.yy * e.yy + 2 * s.xy * e.xy

def zero : Sym2 := ⟨0, 0, 0⟩
def add (a b : Sym2) : Sym2 := ⟨a.xx + b.xx, a.yy + b.yy, a.xy + b.xy⟩
def sub (a b : Sym2) : Sym2 := ⟨a.xx - b.xx, a.yy - b.yy, a.xy - b.xy⟩
def neg (a : Sym2) : Sym2 := ⟨-a.xx, -a.yy, -a.xy⟩
def smul (c : ℝ) (a : Sym2) : Sym2 := ⟨c * a.xx, c * a.yy, c * a.xy⟩

/-- Action of a symmetric 2×2 tensor on a 2D vector `v = (v₁, v₂)`. -/
def mulVec (s : Sym2) (v : ℝ × ℝ) : ℝ × ℝ :=
  (s.xx * v.1 + s.xy * v.2, s.xy * v.1 + s.yy * v.2)

theorem frob_comm (a b : Sym2) : frob a b = frob b a := by
  unfold frob; ring

theorem frob_add_left (a b c : Sym2) : frob (add a b) c = frob a c + frob b c := by
  unfold frob add; ring

theorem frob_add_right (a b c : Sym2) : frob a (add b c) = frob a b + frob a c := by
  unfold frob add; ring

theorem frob_sub_left (a b c : Sym2) : frob (sub a b) c = frob a c - frob b c := by
  unfold frob sub; ring

theorem frob_sub_right (a b c : Sym2) : frob a (sub b c) = frob a b - frob a c := by
  unfold frob sub; ring

theorem frob_smul_left (c : ℝ) (a b : Sym2) : frob (smul c a) b = c * frob a b := by
  unfold frob smul; ring

theorem frob_smul_right (c : ℝ) (a b : Sym2) : frob a (smul c b) = c * frob a b := by
  unfold frob smul; ring

theorem frob_zero_left (a : Sym2) : frob zero a = 0 := by
  unfold frob zero; ring

theorem frob_zero_right (a : Sym2) : frob a zero = 0 := by
  unfold frob zero; ring

end Sym2

/-- Euclidean dot product on `ℝ × ℝ`. -/
def dot2 (a b : ℝ × ℝ) : ℝ := a.1 * b.1 + a.2 * b.2

/-- 2D divergence `∂₁ F₁ + ∂₂ F₂` of `F : ℝ × ℝ → ℝ × ℝ` via `fderiv`. -/
noncomputable def div2 (F : ℝ × ℝ → ℝ × ℝ) (z : ℝ × ℝ) : ℝ :=
  (fderiv ℝ F z (1, 0)).1 + (fderiv ℝ F z (0, 1)).2

/-- Symmetric gradient `ε(v)` of a displacement/velocity field `v : ℝ × ℝ → ℝ × ℝ`. -/
noncomputable def symGrad (v : ℝ × ℝ → ℝ × ℝ) (z : ℝ × ℝ) : Sym2 :=
  { xx := (fderiv ℝ v z (1, 0)).1
    yy := (fderiv ℝ v z (0, 1)).2
    xy := ((fderiv ℝ v z (0, 1)).1 + (fderiv ℝ v z (1, 0)).2) / 2 }

/-- Divergence `div σ = (∂₁ σ_xx + ∂₂ σ_xy, ∂₁ σ_xy + ∂₂ σ_yy)` of a stress field `σ : ℝ × ℝ → Sym2`. -/
noncomputable def divSym2 (σ : ℝ × ℝ → Sym2) (z : ℝ × ℝ) : ℝ × ℝ :=
  (fderiv ℝ (fun p => (σ p).xx) z (1, 0) + fderiv ℝ (fun p => (σ p).xy) z (0, 1),
   fderiv ℝ (fun p => (σ p).xy) z (1, 0) + fderiv ℝ (fun p => (σ p).yy) z (0, 1))

/-! ## 2. Reference Triangle & Real Bochner-Integral Divergence Theorem (`refTriangle_flux`) -/

/-- Closed reference triangle `T̂ = {(ξ, η) ∈ ℝ² | 0 ≤ ξ, 0 ≤ η, ξ + η ≤ 1}`. -/
def refTriangle : Set (ℝ × ℝ) :=
  {p | 0 ≤ p.1 ∧ 0 ≤ p.2 ∧ p.1 + p.2 ≤ 1}

lemma isClosed_refTriangle : IsClosed refTriangle := by
  have h1 : IsClosed {p : ℝ × ℝ | (0 : ℝ) ≤ p.1} := isClosed_le continuous_const continuous_fst
  have h2 : IsClosed {p : ℝ × ℝ | (0 : ℝ) ≤ p.2} := isClosed_le continuous_const continuous_snd
  have h3 : IsClosed {p : ℝ × ℝ | p.1 + p.2 ≤ (1 : ℝ)} :=
    isClosed_le (continuous_fst.add continuous_snd) continuous_const
  exact h1.inter (h2.inter h3)

lemma measurableSet_refTriangle : MeasurableSet refTriangle :=
  isClosed_refTriangle.measurableSet

lemma refTriangle_subset_unitSquare : refTriangle ⊆ Icc (0 : ℝ) 1 ×ˢ Icc (0 : ℝ) 1 := by
  rintro ⟨x, y⟩ ⟨hx, hy, hxy⟩
  exact ⟨⟨hx, by linarith⟩, ⟨hy, by linarith⟩⟩

lemma isCompact_refTriangle : IsCompact refTriangle :=
  (isCompact_Icc.prod isCompact_Icc).of_isClosed_subset isClosed_refTriangle
    refTriangle_subset_unitSquare

/-- Horizontal slice of `refTriangle` at fixed `y` is `Icc 0 (1 - y)` for `y ∈ [0, 1]`. -/
lemma refTriangle_slice_x (y : ℝ) :
    (fun x => (x, y)) ⁻¹' refTriangle = if y ∈ Icc (0 : ℝ) 1 then Icc 0 (1 - y) else ∅ := by
  ext x
  by_cases hy : y ∈ Icc (0 : ℝ) 1
  · simp only [mem_preimage, refTriangle, mem_ofPred_eq, hy, ↓reduceIte, mem_Icc]
    constructor
    · rintro ⟨hx, _, hxy⟩; exact ⟨hx, by linarith⟩
    · rintro ⟨hx, hxy⟩; exact ⟨hx, hy.1, by linarith⟩
  · simp only [mem_preimage, refTriangle, mem_ofPred_eq, hy, ↓reduceIte, mem_empty_iff_false,
      iff_false]
    rintro ⟨hx, hy0, hxy⟩
    exact hy ⟨hy0, by linarith⟩

/-- Vertical slice of `refTriangle` at fixed `x` is `Icc 0 (1 - x)` for `x ∈ [0, 1]`. -/
lemma refTriangle_slice_y (x : ℝ) :
    (fun y => (x, y)) ⁻¹' refTriangle = if x ∈ Icc (0 : ℝ) 1 then Icc 0 (1 - x) else ∅ := by
  ext y
  by_cases hx : x ∈ Icc (0 : ℝ) 1
  · simp only [mem_preimage, refTriangle, mem_ofPred_eq, hx, ↓reduceIte, mem_Icc]
    constructor
    · rintro ⟨_, hy, hxy⟩; exact ⟨hy, by linarith⟩
    · rintro ⟨hy, hxy⟩; exact ⟨hx.1, hy, by linarith⟩
  · simp only [mem_preimage, refTriangle, mem_ofPred_eq, hx, ↓reduceIte, mem_empty_iff_false,
      iff_false]
    rintro ⟨hx0, hy, hxy⟩
    exact hx ⟨hx0, by linarith⟩

/-- Fubini reduction on `refTriangle`: `∫ z in T̂, g z = ∫ x in 0..1, ∫ y in 0..(1 - x), g (x, y)`. -/
theorem setIntegral_refTriangle_eq_iterated_y (g : ℝ × ℝ → ℝ)
    (hg : IntegrableOn g refTriangle volume) :
    (∫ z in refTriangle, g z) =
      ∫ x in (0 : ℝ)..1, ∫ y in (0 : ℝ)..(1 - x), g (x, y) := by
  have hind : Integrable (refTriangle.indicator g) (volume.prod volume) := by
    rw [← Measure.volume_eq_prod]
    exact (integrable_indicator_iff measurableSet_refTriangle).2 hg
  rw [← integral_indicator measurableSet_refTriangle, Measure.volume_eq_prod,
    integral_prod _ hind]
  have hslice : ∀ x : ℝ,
      (∫ y, refTriangle.indicator g (x, y)) =
        (Icc (0 : ℝ) 1).indicator (fun x => ∫ y in (0 : ℝ)..(1 - x), g (x, y)) x := by
    intro x
    have hcomp : (fun y => refTriangle.indicator g (x, y)) =
        ((fun y => (x, y)) ⁻¹' refTriangle).indicator (fun y => g (x, y)) := by
      ext y; rfl
    rw [hcomp, refTriangle_slice_y x]
    by_cases hx : x ∈ Icc (0 : ℝ) 1
    · simp only [hx, ↓reduceIte, Set.indicator_of_mem]
      rw [integral_indicator measurableSet_Icc, ← setIntegral_congr_set Ioc_ae_eq_Icc,
        intervalIntegral.integral_of_le (by linarith [hx.2])]
    · simp [hx]
  simp_rw [hslice]
  rw [integral_indicator measurableSet_Icc, ← setIntegral_congr_set Ioc_ae_eq_Icc,
    intervalIntegral.integral_of_le (by norm_num)]

/-- Symmetric Fubini reduction on `refTriangle`:
`∫ z in T̂, g z = ∫ y in 0..1, ∫ x in 0..(1 - y), g (x, y)`. -/
theorem setIntegral_refTriangle_eq_iterated_x (g : ℝ × ℝ → ℝ)
    (hg : IntegrableOn g refTriangle volume) :
    (∫ z in refTriangle, g z) =
      ∫ y in (0 : ℝ)..1, ∫ x in (0 : ℝ)..(1 - y), g (x, y) := by
  have hind : Integrable (refTriangle.indicator g) (volume.prod volume) := by
    rw [← Measure.volume_eq_prod]
    exact (integrable_indicator_iff measurableSet_refTriangle).2 hg
  rw [← integral_indicator measurableSet_refTriangle, Measure.volume_eq_prod,
    integral_prod_symm _ hind]
  have hslice : ∀ y : ℝ,
      (∫ x, refTriangle.indicator g (x, y)) =
        (Icc (0 : ℝ) 1).indicator (fun y => ∫ x in (0 : ℝ)..(1 - y), g (x, y)) y := by
    intro y
    have hcomp : (fun x => refTriangle.indicator g (x, y)) =
        ((fun x => (x, y)) ⁻¹' refTriangle).indicator (fun x => g (x, y)) := by
      ext x; rfl
    rw [hcomp, refTriangle_slice_x y]
    by_cases hy : y ∈ Icc (0 : ℝ) 1
    · simp only [hy, ↓reduceIte, Set.indicator_of_mem]
      rw [integral_indicator measurableSet_Icc, ← setIntegral_congr_set Ioc_ae_eq_Icc,
        intervalIntegral.integral_of_le (by linarith [hy.2])]
    · simp [hy]
  simp_rw [hslice]
  rw [integral_indicator measurableSet_Icc, ← setIntegral_congr_set Ioc_ae_eq_Icc,
    intervalIntegral.integral_of_le (by norm_num)]

/-- Helper: `HasDerivAt` of the slice `x ↦ (F (x, y)).1` from `HasFDerivAt F`. -/
private lemma hasDerivAt_slice_fst (F : ℝ × ℝ → ℝ × ℝ) {x y : ℝ}
    (hF : HasFDerivAt F (fderiv ℝ F (x, y)) (x, y)) :
    HasDerivAt (fun s => (F (s, y)).1) ((fderiv ℝ F (x, y) (1, 0)).1) x := by
  have h1 : HasDerivAt (fun s : ℝ => (s, y)) (1, (0 : ℝ)) x :=
    (hasDerivAt_id x).prodMk (hasDerivAt_const x y)
  have h2 : HasDerivAt (fun s : ℝ => F (s, y)) (fderiv ℝ F (x, y) (1, 0)) x :=
    hF.comp_hasDerivAt x h1
  exact (hasFDerivAt_fst.comp_hasDerivAt x h2)

/-- Helper: `HasDerivAt` of the slice `y ↦ (F (x, y)).2` from `HasFDerivAt F`. -/
private lemma hasDerivAt_slice_snd (F : ℝ × ℝ → ℝ × ℝ) {x y : ℝ}
    (hF : HasFDerivAt F (fderiv ℝ F (x, y)) (x, y)) :
    HasDerivAt (fun s => (F (x, s)).2) ((fderiv ℝ F (x, y) (0, 1)).2) y := by
  have h1 : HasDerivAt (fun s : ℝ => (x, s)) ((0 : ℝ), 1) y :=
    (hasDerivAt_const y x).prodMk (hasDerivAt_id y)
  have h2 : HasDerivAt (fun s : ℝ => F (x, s)) (fderiv ℝ F (x, y) (0, 1)) y :=
    hF.comp_hasDerivAt y h1
  exact (hasFDerivAt_snd.comp_hasDerivAt y h2)

/-- Helper: continuity of `z ↦ fderiv ℝ F z v` on `refTriangle` from `ContDiffOn ℝ 1 F U`. -/
private lemma continuousOn_fderiv_apply {E : Type*} [NormedAddCommGroup E] [NormedSpace ℝ E]
    (F : ℝ × ℝ → E) (U : Set (ℝ × ℝ)) (hU : IsOpen U) (hT : refTriangle ⊆ U)
    (hF : ContDiffOn ℝ 1 F U) (v : ℝ × ℝ) :
    ContinuousOn (fun z => fderiv ℝ F z v) refTriangle := by
  have hcont : ContinuousOn (fderiv ℝ F) U := by
    have h1 := hF.continuousOn_fderivWithin hU.uniqueDiffOn (by norm_num)
    refine h1.congr fun z hz => ?_
    exact (fderivWithin_of_isOpen hU hz).symm
  have happ : Continuous (fun L : (ℝ × ℝ) →L[ℝ] E => L v) := ContinuousLinearMap.apply ℝ E v |>.continuous
  exact (happ.comp_continuousOn hcont).mono hT

/-- **Real Bochner-Integral Divergence Theorem on the Reference Triangle (`refTriangle_flux`).**
For any `C¹` vector field `F : ℝ × ℝ → ℝ × ℝ` on an open neighborhood `U ⊇ refTriangle`,
```
∫ z in refTriangle, div₂ F z =
    ∫ t in 0..1, ((F (t, 1 - t)).1 + (F (t, 1 - t)).2)
  - ∫ t in 0..1, (F (0, t)).1
  - ∫ t in 0..1, (F (t, 0)).2
```
Proved purely from Fubini (`integral_prod`, `integral_prod_symm`) and 1D FTC
(`intervalIntegral.integral_eq_sub_of_hasDerivAt`). -/
theorem refTriangle_flux
    (F : ℝ × ℝ → ℝ × ℝ) (U : Set (ℝ × ℝ))
    (hU : IsOpen U) (hT : refTriangle ⊆ U)
    (hF : ContDiffOn ℝ 1 F U) :
    (∫ z in refTriangle, div2 F z) =
      (∫ t in (0 : ℝ)..1, (F (t, 1 - t)).1 + (F (t, 1 - t)).2)
      - (∫ t in (0 : ℝ)..1, (F (0, t)).1)
      - (∫ t in (0 : ℝ)..1, (F (t, 0)).2) := by
  have hF_diff : ∀ z ∈ U, HasFDerivAt F (fderiv ℝ F z) z := fun z hz =>
    ((hF.differentiableOn (by norm_num)).differentiableAt (hU.mem_nhds hz)).hasFDerivAt
  have hcont_F : ContinuousOn F refTriangle := hF.continuousOn.mono hT
  have hcont1 : ContinuousOn (fun z => (fderiv ℝ F z (1, 0)).1) refTriangle :=
    continuous_fst.comp_continuousOn (continuousOn_fderiv_apply F U hU hT hF (1, 0))
  have hcont2 : ContinuousOn (fun z => (fderiv ℝ F z (0, 1)).2) refTriangle :=
    continuous_snd.comp_continuousOn (continuousOn_fderiv_apply F U hU hT hF (0, 1))
  have hint1 : IntegrableOn (fun z => (fderiv ℝ F z (1, 0)).1) refTriangle volume :=
    hcont1.integrableOn_compact isCompact_refTriangle
  have hint2 : IntegrableOn (fun z => (fderiv ℝ F z (0, 1)).2) refTriangle volume :=
    hcont2.integrableOn_compact isCompact_refTriangle
  -- Split the divergence integral into ∂₁ F₁ + ∂₂ F₂
  have hsplit : (∫ z in refTriangle, div2 F z) =
      (∫ z in refTriangle, (fderiv ℝ F z (1, 0)).1) +
      (∫ z in refTriangle, (fderiv ℝ F z (0, 1)).2) := by
    unfold div2
    exact integral_add hint1 hint2
  rw [hsplit]
  -- Term 1: ∫_T̂ ∂₁ F₁ = ∫_0^1 (F (1 - y, y)).1 dy - ∫_0^1 (F (0, y)).1 dy
  have hI1 : (∫ z in refTriangle, (fderiv ℝ F z (1, 0)).1) =
      (∫ t in (0 : ℝ)..1, (F (t, 1 - t)).1) - (∫ t in (0 : ℝ)..1, (F (0, t)).1) := by
    rw [setIntegral_refTriangle_eq_iterated_x _ hint1]
    have hinner : ∀ y ∈ uIcc (0 : ℝ) 1,
        (∫ x in (0 : ℝ)..(1 - y), (fderiv ℝ F (x, y) (1, 0)).1) =
          (F (1 - y, y)).1 - (F (0, y)).1 := by
      intro y hy
      rw [uIcc_of_le (by norm_num : (0 : ℝ) ≤ 1)] at hy
      have hsub : uIcc (0 : ℝ) (1 - y) = Icc 0 (1 - y) := uIcc_of_le (by linarith [hy.2])
      have hmaps : MapsTo (fun x => (x, y)) (uIcc (0 : ℝ) (1 - y)) refTriangle := by
        intro x hx; rw [hsub] at hx
        exact ⟨hx.1, hy.1, by linarith [hx.2]⟩
      refine intervalIntegral.integral_eq_sub_of_hasDerivAt
        (f := fun x => (F (x, y)).1) (f' := fun x => (fderiv ℝ F (x, y) (1, 0)).1) ?_ ?_
      · intro x hx
        exact hasDerivAt_slice_fst F (hF_diff (x, y) (hT (hmaps hx)))
      · exact (hcont1.comp ((continuous_id.prodMk continuous_const).continuousOn) hmaps).intervalIntegrable
    rw [intervalIntegral.integral_congr hinner]
    have hmaps_hyp : MapsTo (fun y : ℝ => (1 - y, y)) (uIcc 0 1) refTriangle := by
      intro y hy; rw [uIcc_of_le (by norm_num)] at hy
      exact ⟨by linarith [hy.2], hy.1, by linarith⟩
    have hmaps_left : MapsTo (fun y : ℝ => (0, y)) (uIcc 0 1) refTriangle := by
      intro y hy; rw [uIcc_of_le (by norm_num)] at hy
      exact ⟨le_rfl, hy.1, by linarith [hy.2]⟩
    have hi_hyp : IntervalIntegrable (fun y => (F (1 - y, y)).1) volume 0 1 :=
      (continuous_fst.comp_continuousOn (hcont_F.comp
        ((continuous_const.sub continuous_id).prodMk continuous_id).continuousOn hmaps_hyp)).intervalIntegrable
    have hi_left : IntervalIntegrable (fun y => (F (0, y)).1) volume 0 1 :=
      (continuous_fst.comp_continuousOn (hcont_F.comp
        (continuous_const.prodMk continuous_id).continuousOn hmaps_left)).intervalIntegrable
    rw [intervalIntegral.integral_sub hi_hyp hi_left]
    -- Change of variable t = 1 - y on hypotenuse
    have hchg : (∫ y in (0 : ℝ)..1, (F (1 - y, y)).1) = ∫ t in (0 : ℝ)..1, (F (t, 1 - t)).1 := by
      have h := intervalIntegral.integral_comp_sub_left (f := fun t => (F (t, 1 - t)).1) (a := (0 : ℝ)) (b := 1) 1
      simp only [sub_sub_cancel, sub_self, sub_zero] at h
      exact h
    rw [hchg]
  -- Term 2: ∫_T̂ ∂₂ F₂ = ∫_0^1 (F (t, 1 - t)).2 dt - ∫_0^1 (F (t, 0)).2 dt
  have hI2 : (∫ z in refTriangle, (fderiv ℝ F z (0, 1)).2) =
      (∫ t in (0 : ℝ)..1, (F (t, 1 - t)).2) - (∫ t in (0 : ℝ)..1, (F (t, 0)).2) := by
    rw [setIntegral_refTriangle_eq_iterated_y _ hint2]
    have hinner : ∀ x ∈ uIcc (0 : ℝ) 1,
        (∫ y in (0 : ℝ)..(1 - x), (fderiv ℝ F (x, y) (0, 1)).2) =
          (F (x, 1 - x)).2 - (F (x, 0)).2 := by
      intro x hx
      rw [uIcc_of_le (by norm_num : (0 : ℝ) ≤ 1)] at hx
      have hsub : uIcc (0 : ℝ) (1 - x) = Icc 0 (1 - x) := uIcc_of_le (by linarith [hx.2])
      have hmaps : MapsTo (fun y => (x, y)) (uIcc (0 : ℝ) (1 - x)) refTriangle := by
        intro y hy; rw [hsub] at hy
        exact ⟨hx.1, hy.1, by linarith [hy.2]⟩
      refine intervalIntegral.integral_eq_sub_of_hasDerivAt
        (f := fun y => (F (x, y)).2) (f' := fun y => (fderiv ℝ F (x, y) (0, 1)).2) ?_ ?_
      · intro y hy
        exact hasDerivAt_slice_snd F (hF_diff (x, y) (hT (hmaps hy)))
      · exact (hcont2.comp ((continuous_const.prodMk continuous_id).continuousOn) hmaps).intervalIntegrable
    rw [intervalIntegral.integral_congr hinner]
    have hmaps_hyp : MapsTo (fun x : ℝ => (x, 1 - x)) (uIcc 0 1) refTriangle := by
      intro x hx; rw [uIcc_of_le (by norm_num)] at hx
      exact ⟨hx.1, by linarith [hx.2], by linarith⟩
    have hmaps_bot : MapsTo (fun x : ℝ => (x, 0)) (uIcc 0 1) refTriangle := by
      intro x hx; rw [uIcc_of_le (by norm_num)] at hx
      exact ⟨hx.1, le_rfl, by linarith [hx.2]⟩
    have hi_hyp : IntervalIntegrable (fun x => (F (x, 1 - x)).2) volume 0 1 :=
      (continuous_snd.comp_continuousOn (hcont_F.comp
        (continuous_id.prodMk (continuous_const.sub continuous_id)).continuousOn hmaps_hyp)).intervalIntegrable
    have hi_bot : IntervalIntegrable (fun x => (F (x, 0)).2) volume 0 1 :=
      (continuous_snd.comp_continuousOn (hcont_F.comp
        (continuous_id.prodMk continuous_const).continuousOn hmaps_bot)).intervalIntegrable
    exact intervalIntegral.integral_sub hi_hyp hi_bot
  -- Combine Term 1 + Term 2
  have hmaps_hyp' : MapsTo (fun t : ℝ => (t, 1 - t)) (uIcc 0 1) refTriangle := by
    intro t ht; rw [uIcc_of_le (by norm_num)] at ht
    exact ⟨ht.1, by linarith [ht.2], by linarith⟩
  have hi_hyp1 : IntervalIntegrable (fun t => (F (t, 1 - t)).1) volume 0 1 :=
    (continuous_fst.comp_continuousOn (hcont_F.comp
      (continuous_id.prodMk (continuous_const.sub continuous_id)).continuousOn hmaps_hyp')).intervalIntegrable
  have hi_hyp2 : IntervalIntegrable (fun t => (F (t, 1 - t)).2) volume 0 1 :=
    (continuous_snd.comp_continuousOn (hcont_F.comp
      (continuous_id.prodMk (continuous_const.sub continuous_id)).continuousOn hmaps_hyp')).intervalIntegrable
  rw [hI1, hI2, intervalIntegral.integral_add hi_hyp1 hi_hyp2]
  ring

/-! ## 3. Arbitrary Physical Triangle Affine Pullback (`triangle_flux` & `triangle_virtual_work`) -/

/-- A 2D geometric triangle defined by its three real vertices `(v0, v1, v2)`. -/
structure GeomTri2D where
  v0 : ℝ × ℝ
  v1 : ℝ × ℝ
  v2 : ℝ × ℝ

namespace GeomTri2D

/-- Twice the signed area `det B = (v1 - v0) × (v2 - v0)`. -/
def det2 (T : GeomTri2D) : ℝ :=
  (T.v1.1 - T.v0.1) * (T.v2.2 - T.v0.2) - (T.v2.1 - T.v0.1) * (T.v1.2 - T.v0.2)

/-- Linear part `B(ξ, η) = ξ (v1 - v0) + η (v2 - v0)` as a `ContinuousLinearMap`. -/
noncomputable def linMap (T : GeomTri2D) : (ℝ × ℝ) →L[ℝ] (ℝ × ℝ) :=
  LinearMap.toContinuousLinearMap
    { toFun := fun p =>
        ((T.v1.1 - T.v0.1) * p.1 + (T.v2.1 - T.v0.1) * p.2,
         (T.v1.2 - T.v0.2) * p.1 + (T.v2.2 - T.v0.2) * p.2)
      map_add' := fun a b => by ext <;> simp <;> ring
      map_smul' := fun c a => by ext <;> simp <;> ring }

/-- Affine map `Φ_T(ξ, η) = v0 + ξ (v1 - v0) + η (v2 - v0)` from `refTriangle` onto `T`. -/
def map (T : GeomTri2D) (p : ℝ × ℝ) : ℝ × ℝ :=
  (T.v0.1 + (T.v1.1 - T.v0.1) * p.1 + (T.v2.1 - T.v0.1) * p.2,
   T.v0.2 + (T.v1.2 - T.v0.2) * p.1 + (T.v2.2 - T.v0.2) * p.2)

/-- Physical closed triangle `T = Φ_T '' refTriangle ⊆ ℝ × ℝ`. -/
def set (T : GeomTri2D) : Set (ℝ × ℝ) := T.map '' refTriangle

/-- Outward edge-normal vector (length = edge length, square-root-free!):
- `edge 0`: `v1 → v2` (opposite `v0`), `ν₀ = (v2.2 - v1.2, v1.1 - v2.1)`
- `edge 1`: `v2 → v0` (opposite `v1`), `ν₁ = (v0.2 - v2.2, v2.1 - v0.1)`
- `edge 2`: `v0 → v1` (opposite `v2`), `ν₂ = (v1.2 - v0.2, v0.1 - v1.1)` -/
def edgeNormal (T : GeomTri2D) : Fin 3 → ℝ × ℝ
  | 0 => (T.v2.2 - T.v1.2, T.v1.1 - T.v2.1)
  | 1 => (T.v0.2 - T.v2.2, T.v2.1 - T.v0.1)
  | 2 => (T.v1.2 - T.v0.2, T.v0.1 - T.v1.1)

/-- Oriented edge parameterization `γ_e(t)` for `t ∈ [0, 1]`:
- `edge 0`: `(1 - t) v1 + t v2`
- `edge 1`: `(1 - t) v2 + t v0`
- `edge 2`: `(1 - t) v0 + t v1` -/
def edgeParam (T : GeomTri2D) : Fin 3 → ℝ → ℝ × ℝ
  | 0, t => ((1 - t) * T.v1.1 + t * T.v2.1, (1 - t) * T.v1.2 + t * T.v2.2)
  | 1, t => ((1 - t) * T.v2.1 + t * T.v0.1, (1 - t) * T.v2.2 + t * T.v0.2)
  | 2, t => ((1 - t) * T.v0.1 + t * T.v1.1, (1 - t) * T.v0.2 + t * T.v1.2)

lemma hasFDerivAt_map (T : GeomTri2D) (p : ℝ × ℝ) :
    HasFDerivAt T.map T.linMap p := by
  have h : HasFDerivAt (fun q => T.v0 + T.linMap q) (0 + T.linMap) p :=
    (hasFDerivAt_const T.v0 p).add T.linMap.hasFDerivAt
  rw [zero_add] at h
  have heq : T.map = fun q => T.v0 + T.linMap q := by
    ext q <;> simp [map, linMap, add_assoc]
  rwa [heq]

lemma contDiff_map (T : GeomTri2D) : ContDiff ℝ 1 T.map := by
  have heq : T.map = fun q => T.v0 + T.linMap q := by
    ext q <;> simp [map, linMap, add_assoc]
  rw [heq]
  exact contDiff_const.add T.linMap.contDiff

lemma det_linMap (T : GeomTri2D) : LinearMap.det (T.linMap : (ℝ × ℝ) →ₗ[ℝ] (ℝ × ℝ)) = T.det2 := by
  let e : (ℝ × ℝ) ≃ₗ[ℝ] (Fin 2 → ℝ) :=
    { toFun := fun p => ![p.1, p.2]
      invFun := fun f => (f 0, f 1)
      left_inv := fun ⟨a, b⟩ => rfl
      right_inv := fun f => by ext i; fin_cases i <;> rfl
      map_add' := fun a b => by ext i; fin_cases i <;> rfl
      map_smul' := fun c a => by ext i; fin_cases i <;> rfl }
  have hconj : LinearMap.det (T.linMap : (ℝ × ℝ) →ₗ[ℝ] (ℝ × ℝ)) =
      LinearMap.det (e.conj (T.linMap : (ℝ × ℝ) →ₗ[ℝ] (ℝ × ℝ))) := by
    exact (LinearMap.det_conj _ e).symm
  rw [hconj, ← LinearMap.det_toMatrix (Pi.basisFun ℝ (Fin 2)), Matrix.det_fin_two]
  simp [e, linMap, det2, LinearEquiv.conj_apply]

lemma injective_map (T : GeomTri2D) (hpos : 0 < T.det2) : Function.Injective T.map := by
  intro p q hpq
  have h1 : (T.v1.1 - T.v0.1) * (p.1 - q.1) + (T.v2.1 - T.v0.1) * (p.2 - q.2) = 0 := by
    have := congrArg Prod.fst hpq; simp only [map] at this; linarith
  have h2 : (T.v1.2 - T.v0.2) * (p.1 - q.1) + (T.v2.2 - T.v0.2) * (p.2 - q.2) = 0 := by
    have := congrArg Prod.snd hpq; simp only [map] at this; linarith
  have hdet_ne : T.det2 ≠ 0 := ne_of_gt hpos
  have hx : T.det2 * (p.1 - q.1) = 0 := by
    unfold det2
    linear_combination (T.v2.2 - T.v0.2) * h1 - (T.v2.1 - T.v0.1) * h2
  have hy : T.det2 * (p.2 - q.2) = 0 := by
    unfold det2
    linear_combination -(T.v1.2 - T.v0.2) * h1 + (T.v1.1 - T.v0.1) * h2
  have hpx : p.1 = q.1 := sub_eq_zero.mp ((mul_eq_zero.mp hx).resolve_left hdet_ne)
  have hpy : p.2 = q.2 := sub_eq_zero.mp ((mul_eq_zero.mp hy).resolve_left hdet_ne)
  exact Prod.ext hpx hpy

lemma isCompact_set (T : GeomTri2D) : IsCompact T.set :=
  isCompact_refTriangle.image T.contDiff_map.continuous

lemma measurableSet_set (T : GeomTri2D) : MeasurableSet T.set :=
  T.isCompact_set.isClosed.measurableSet

private lemma volume_prod_real_isAddHaarMeasure :
    Measure.IsAddHaarMeasure (volume : Measure (ℝ × ℝ)) := by
  have hmp : Measure.map (LinearEquiv.finTwoArrow ℝ ℝ) (volume : Measure (Fin 2 → ℝ)) =
      (volume : Measure (ℝ × ℝ)) :=
    (volume_preserving_finTwoArrow ℝ).map_eq
  rw [← hmp]
  exact Measure.MapLinearEquiv.isAddHaarMeasure (volume : Measure (Fin 2 → ℝ))
    (LinearEquiv.finTwoArrow ℝ ℝ)

/-- Exact Bochner change of variables onto any positively oriented triangle `T`:
`∫ z in T.set, g z = T.det2 * ∫ ξ in refTriangle, g (T.map ξ)`. -/
theorem setIntegral_eq_det_mul_ref (T : GeomTri2D) (hpos : 0 < T.det2) (g : ℝ × ℝ → ℝ) :
    (∫ z in T.set, g z) = T.det2 * ∫ ξ in refTriangle, g (T.map ξ) := by
  have : Measure.IsAddHaarMeasure (volume : Measure (ℝ × ℝ)) := volume_prod_real_isAddHaarMeasure
  have hchg := MeasureTheory.integral_image_eq_integral_abs_det_fderiv_smul
    (μ := (volume : Measure (ℝ × ℝ))) measurableSet_refTriangle
    (fun ξ _ => (T.hasFDerivAt_map ξ).hasFDerivWithinAt)
    (T.injective_map hpos).injOn g
  rw [set, hchg]
  have hdet : |(T.linMap : (ℝ × ℝ) →L[ℝ] (ℝ × ℝ)).det| = T.det2 := by
    change |LinearMap.det (T.linMap : (ℝ × ℝ) →ₗ[ℝ] (ℝ × ℝ))| = T.det2
    rw [T.det_linMap, abs_of_pos hpos]
  simp only [hdet, smul_eq_mul]
  exact integral_const_mul T.det2 _

/-- Piola cofactor pullback of a vector field `F : ℝ × ℝ → ℝ × ℝ` to `refTriangle`:
`G(ξ) = (adj B_T) (F (Φ_T(ξ)))`. -/
def piolaPullback (T : GeomTri2D) (F : ℝ × ℝ → ℝ × ℝ) (ξ : ℝ × ℝ) : ℝ × ℝ :=
  let v := F (T.map ξ)
  ((T.v2.2 - T.v0.2) * v.1 - (T.v2.1 - T.v0.1) * v.2,
   -(T.v1.2 - T.v0.2) * v.1 + (T.v1.1 - T.v0.1) * v.2)

/-- **Exact Piola Divergence Identity:** `div₂ (piolaPullback T F) ξ = T.det2 * div₂ F (T.map ξ)`. -/
lemma div2_piolaPullback (T : GeomTri2D) (F : ℝ × ℝ → ℝ × ℝ) {ξ : ℝ × ℝ}
    (hF : HasFDerivAt F (fderiv ℝ F (T.map ξ)) (T.map ξ)) :
    div2 (T.piolaPullback F) ξ = T.det2 * div2 F (T.map ξ) := by
  let adj : (ℝ × ℝ) →L[ℝ] (ℝ × ℝ) :=
    LinearMap.toContinuousLinearMap
      { toFun := fun v =>
          ((T.v2.2 - T.v0.2) * v.1 - (T.v2.1 - T.v0.1) * v.2,
           -(T.v1.2 - T.v0.2) * v.1 + (T.v1.1 - T.v0.1) * v.2)
        map_add' := fun a b => by ext <;> simp <;> ring
        map_smul' := fun c a => by ext <;> simp <;> ring }
  have hpiola_eq : T.piolaPullback F = fun q => adj (F (T.map q)) := rfl
  have hcomp : HasFDerivAt (T.piolaPullback F)
      (adj.comp ((fderiv ℝ F (T.map ξ)).comp T.linMap)) ξ := by
    rw [hpiola_eq]
    exact adj.hasFDerivAt.comp ξ (hF.comp ξ (T.hasFDerivAt_map ξ))
  rw [div2, hcomp.fderiv]
  set L := fderiv ℝ F (T.map ξ)
  have hL10 : L (T.linMap (1, 0)) =
      (T.v1.1 - T.v0.1) • L (1, 0) + (T.v1.2 - T.v0.2) • L (0, 1) := by
    have hvec : T.linMap (1, 0) = (T.v1.1 - T.v0.1) • ((1 : ℝ), 0) + (T.v1.2 - T.v0.2) • (0, (1 : ℝ)) := by
      ext <;> simp [linMap]
    rw [hvec, map_add, map_smul, map_smul]
  have hL01 : L (T.linMap (0, 1)) =
      (T.v2.1 - T.v0.1) • L (1, 0) + (T.v2.2 - T.v0.2) • L (0, 1) := by
    have hvec : T.linMap (0, 1) = (T.v2.1 - T.v0.1) • ((1 : ℝ), 0) + (T.v2.2 - T.v0.2) • (0, (1 : ℝ)) := by
      ext <;> simp [linMap]
    rw [hvec, map_add, map_smul, map_smul]
  have hadj_apply : ∀ v : ℝ × ℝ, adj v =
      ((T.v2.2 - T.v0.2) * v.1 - (T.v2.1 - T.v0.1) * v.2,
       -(T.v1.2 - T.v0.2) * v.1 + (T.v1.1 - T.v0.1) * v.2) := fun _ => rfl
  simp only [ContinuousLinearMap.comp_apply, hL10, hL01, hadj_apply,
    Prod.fst_add, Prod.snd_add, Prod.smul_fst, Prod.smul_snd, smul_eq_mul, div2, det2]
  ring

/-- **Real Bochner-Integral Divergence Theorem on an Arbitrary Positively Oriented Triangle (`triangle_flux`).**
For EVERY `C¹` vector field `F` on an open neighborhood `U ⊇ T.set`,
```
∫ z in T.set, div₂ F z = ∑ e : Fin 3, ∫ t in 0..1, dot2 (F (T.edgeParam e t)) (T.edgeNormal e)
```
where `edgeNormal e` is the exact square-root-free outward edge-normal vector (length = `|e|`). -/
theorem triangle_flux (T : GeomTri2D) (hpos : 0 < T.det2)
    (F : ℝ × ℝ → ℝ × ℝ) (U : Set (ℝ × ℝ))
    (hU : IsOpen U) (hT : T.set ⊆ U)
    (hF : ContDiffOn ℝ 1 F U) :
    (∫ z in T.set, div2 F z) =
      ∑ e : Fin 3, ∫ t in (0 : ℝ)..1, dot2 (F (T.edgeParam e t)) (T.edgeNormal e) := by
  let Uhat : Set (ℝ × ℝ) := T.map ⁻¹' U
  have hUhat : IsOpen Uhat := hU.preimage T.contDiff_map.continuous
  have hThat : refTriangle ⊆ Uhat := fun ξ hξ => hT ⟨ξ, hξ, rfl⟩
  let adj : (ℝ × ℝ) →L[ℝ] (ℝ × ℝ) :=
    LinearMap.toContinuousLinearMap
      { toFun := fun v =>
          ((T.v2.2 - T.v0.2) * v.1 - (T.v2.1 - T.v0.1) * v.2,
           -(T.v1.2 - T.v0.2) * v.1 + (T.v1.1 - T.v0.1) * v.2)
        map_add' := fun a b => by ext <;> simp <;> ring
        map_smul' := fun c a => by ext <;> simp <;> ring }
  have hG : ContDiffOn ℝ 1 (T.piolaPullback F) Uhat :=
    adj.contDiff.comp_contDiffOn (hF.comp T.contDiff_map.contDiffOn (fun _ h => h))
  have hF_diff : ∀ z ∈ U, HasFDerivAt F (fderiv ℝ F z) z := fun z hz =>
    ((hF.differentiableOn (by norm_num)).differentiableAt (hU.mem_nhds hz)).hasFDerivAt
  -- Relate ∫_T div2 F to ∫_T̂ div2 (piolaPullback T F)
  have hvol : (∫ z in T.set, div2 F z) = ∫ ξ in refTriangle, div2 (T.piolaPullback F) ξ := by
    rw [T.setIntegral_eq_det_mul_ref hpos (div2 F), ← integral_const_mul]
    refine setIntegral_congr_fun measurableSet_refTriangle fun ξ hξ => ?_
    exact (T.div2_piolaPullback F (hF_diff (T.map ξ) (hT ⟨ξ, hξ, rfl⟩))).symm
  rw [hvol, refTriangle_flux (T.piolaPullback F) Uhat hUhat hThat hG]
  rw [Fin.sum_univ_three]
  -- Match each of the three boundary integrals algebraically!
  -- Edge 0 (hypotenuse): ξ = (1 - t, t) goes v1 → v2! Substitute s = 1 - t in ∫_0^1 G_1(s, 1-s) + G_2(s, 1-s) ds
  have hedge0 :
      (∫ s in (0 : ℝ)..1, (T.piolaPullback F (s, 1 - s)).1 + (T.piolaPullback F (s, 1 - s)).2) =
      ∫ t in (0 : ℝ)..1, dot2 (F (T.edgeParam 0 t)) (T.edgeNormal 0) := by
    have hchg := intervalIntegral.integral_comp_sub_left
      (f := fun s => (T.piolaPullback F (s, 1 - s)).1 + (T.piolaPullback F (s, 1 - s)).2)
      (a := (0 : ℝ)) (b := 1) 1
    simp only [sub_sub_cancel, sub_self, sub_zero] at hchg
    rw [← hchg]
    refine intervalIntegral.integral_congr fun t _ => ?_
    have hpt : T.map (1 - t, t) = T.edgeParam 0 t := by
      ext <;> simp [map, edgeParam] <;> ring
    simp only [piolaPullback, hpt, dot2, edgeNormal]
    ring
  -- Edge 1 (left edge of T̂): ξ = (0, 1 - t) goes v2 → v0!
  have hedge1 :
      -(∫ s in (0 : ℝ)..1, (T.piolaPullback F (0, s)).1) =
      ∫ t in (0 : ℝ)..1, dot2 (F (T.edgeParam 1 t)) (T.edgeNormal 1) := by
    have hchg := intervalIntegral.integral_comp_sub_left
      (f := fun s => (T.piolaPullback F (0, s)).1)
      (a := (0 : ℝ)) (b := 1) 1
    simp only [sub_self, sub_zero] at hchg
    rw [← hchg, ← intervalIntegral.integral_neg]
    refine intervalIntegral.integral_congr fun t _ => ?_
    have hpt : T.map (0, 1 - t) = T.edgeParam 1 t := by
      ext <;> simp [map, edgeParam] <;> ring
    simp only [piolaPullback, hpt, dot2, edgeNormal]
    ring
  -- Edge 2 (bottom edge of T̂): ξ = (t, 0) goes v0 → v1!
  have hedge2 :
      -(∫ t in (0 : ℝ)..1, (T.piolaPullback F (t, 0)).2) =
      ∫ t in (0 : ℝ)..1, dot2 (F (T.edgeParam 2 t)) (T.edgeNormal 2) := by
    rw [← intervalIntegral.integral_neg]
    refine intervalIntegral.integral_congr fun t _ => ?_
    have hpt : T.map (t, 0) = T.edgeParam 2 t := by
      ext <;> simp [map, edgeParam] <;> ring
    simp only [piolaPullback, hpt, dot2, edgeNormal]
    ring
  linarith [hedge0, hedge1, hedge2]

/-- Product-rule divergence identity for a `C¹` symmetric stress `σ` and `C¹` velocity `v`:
`div₂ (fun z => (σ z).mulVec (v z)) z = (σ z).frob (symGrad v z) + dot2 (divSym2 σ z) (v z)`. -/
lemma div2_stress_mulVec (σ : ℝ × ℝ → Sym2) (v : ℝ × ℝ → ℝ × ℝ) {z : ℝ × ℝ}
    (hσ_xx : DifferentiableAt ℝ (fun p => (σ p).xx) z)
    (hσ_yy : DifferentiableAt ℝ (fun p => (σ p).yy) z)
    (hσ_xy : DifferentiableAt ℝ (fun p => (σ p).xy) z)
    (hv : DifferentiableAt ℝ v z) :
    div2 (fun p => (σ p).mulVec (v p)) z =
      (σ z).frob (symGrad v z) + dot2 (divSym2 σ z) (v z) := by
  have hv1 : DifferentiableAt ℝ (fun p => (v p).1) z := differentiableAt_fst.comp z hv
  have hv2 : DifferentiableAt ℝ (fun p => (v p).2) z := differentiableAt_snd.comp z hv
  have hf1 := (hσ_xx.hasFDerivAt.mul hv1.hasFDerivAt).add (hσ_xy.hasFDerivAt.mul hv2.hasFDerivAt)
  have hf2 := (hσ_xy.hasFDerivAt.mul hv1.hasFDerivAt).add (hσ_yy.hasFDerivAt.mul hv2.hasFDerivAt)
  have hfd : fderiv ℝ (fun p => (σ p).mulVec (v p)) z =
      ((σ z).xx • fderiv ℝ (fun p => (v p).1) z + (v z).1 • fderiv ℝ (fun p => (σ p).xx) z +
        ((σ z).xy • fderiv ℝ (fun p => (v p).2) z + (v z).2 • fderiv ℝ (fun p => (σ p).xy) z)).prod
      ((σ z).xy • fderiv ℝ (fun p => (v p).1) z + (v z).1 • fderiv ℝ (fun p => (σ p).xy) z +
        ((σ z).yy • fderiv ℝ (fun p => (v p).2) z + (v z).2 • fderiv ℝ (fun p => (σ p).yy) z)) :=
    (hf1.prodMk hf2).fderiv
  have hv1_fd : ∀ d, fderiv ℝ (fun p => (v p).1) z d = (fderiv ℝ v z d).1 := fun d => by
    have h := (hasFDerivAt_fst.comp z hv.hasFDerivAt).fderiv
    exact congrArg (fun L => L d) h
  have hv2_fd : ∀ d, fderiv ℝ (fun p => (v p).2) z d = (fderiv ℝ v z d).2 := fun d => by
    have h := (hasFDerivAt_snd.comp z hv.hasFDerivAt).fderiv
    exact congrArg (fun L => L d) h
  unfold div2 Sym2.frob symGrad dot2 divSym2
  rw [hfd]
  simp only [ContinuousLinearMap.prod_apply, FunLike.coe_add, Pi.add_apply,
    FunLike.coe_smul, Pi.smul_apply, smul_eq_mul, hv1_fd, hv2_fd]
  ring

/-- **Real Bochner-Integral Virtual Work / Green's Identity on Any Triangle (`triangle_virtual_work`).**
Works for **EVERY** `C¹` displacement/velocity field `v` on an open neighborhood `U ⊇ T.set`
and **EVERY** `C¹` symmetric stress field `σ` on `U` — ZERO polynomial restriction on `v`! -/
theorem triangle_virtual_work (T : GeomTri2D) (hpos : 0 < T.det2)
    (σ : ℝ × ℝ → Sym2) (v : ℝ × ℝ → ℝ × ℝ) (U : Set (ℝ × ℝ))
    (hU : IsOpen U) (hT : T.set ⊆ U)
    (hσ_xx : ContDiffOn ℝ 1 (fun p => (σ p).xx) U)
    (hσ_yy : ContDiffOn ℝ 1 (fun p => (σ p).yy) U)
    (hσ_xy : ContDiffOn ℝ 1 (fun p => (σ p).xy) U)
    (hv : ContDiffOn ℝ 1 v U) :
    (∫ z in T.set, (σ z).frob (symGrad v z)) +
    (∫ z in T.set, dot2 (divSym2 σ z) (v z)) =
      ∑ e : Fin 3, ∫ t in (0 : ℝ)..1,
        dot2 ((σ (T.edgeParam e t)).mulVec (T.edgeNormal e)) (v (T.edgeParam e t)) := by
  have hF : ContDiffOn ℝ 1 (fun p => (σ p).mulVec (v p)) U := by
    have hv1 : ContDiffOn ℝ 1 (fun p => (v p).1) U := contDiff_fst.comp_contDiffOn hv
    have hv2 : ContDiffOn ℝ 1 (fun p => (v p).2) U := contDiff_snd.comp_contDiffOn hv
    exact ((hσ_xx.mul hv1).add (hσ_xy.mul hv2)).prodMk ((hσ_xy.mul hv1).add (hσ_yy.mul hv2))
  have hflux := T.triangle_flux hpos (fun p => (σ p).mulVec (v p)) U hU hT hF
  -- Continuity & integrability of the two bulk terms on compact T.set
  have hcont_fderiv_v : ∀ d, ContinuousOn (fun z => fderiv ℝ v z d) T.set := fun d => by
    have h1 := hv.continuousOn_fderivWithin hU.uniqueDiffOn (by norm_num)
    have h2 : ContinuousOn (fderiv ℝ v) U := h1.congr fun z hz => (fderivWithin_of_isOpen hU hz).symm
    exact ((ContinuousLinearMap.apply ℝ (ℝ × ℝ) d).continuous.comp_continuousOn h2).mono hT
  have hcont_fderiv_s : ∀ (f : ℝ × ℝ → ℝ), ContDiffOn ℝ 1 f U → ∀ d,
      ContinuousOn (fun z => fderiv ℝ f z d) T.set := fun f hf d => by
    have h1 := hf.continuousOn_fderivWithin hU.uniqueDiffOn (by norm_num)
    have h2 : ContinuousOn (fderiv ℝ f) U := h1.congr fun z hz => (fderivWithin_of_isOpen hU hz).symm
    exact ((ContinuousLinearMap.apply ℝ ℝ d).continuous.comp_continuousOn h2).mono hT
  have hcont_work : ContinuousOn (fun z => (σ z).frob (symGrad v z)) T.set := by
    unfold Sym2.frob symGrad
    have c1 := (hσ_xx.continuousOn.mono hT).mul (continuous_fst.comp_continuousOn (hcont_fderiv_v (1, 0)))
    have c2 := (hσ_yy.continuousOn.mono hT).mul (continuous_snd.comp_continuousOn (hcont_fderiv_v (0, 1)))
    have c3 := ((continuousOn_const (c := (2 : ℝ))).mul (hσ_xy.continuousOn.mono hT)).mul
      (((continuous_fst.comp_continuousOn (hcont_fderiv_v (0, 1))).add
        (continuous_snd.comp_continuousOn (hcont_fderiv_v (1, 0)))).div_const 2)
    exact (c1.add c2).add c3
  have hcont_div : ContinuousOn (fun z => dot2 (divSym2 σ z) (v z)) T.set := by
    unfold dot2 divSym2
    have d1 := (hcont_fderiv_s _ hσ_xx (1, 0)).add (hcont_fderiv_s _ hσ_xy (0, 1))
    have d2 := (hcont_fderiv_s _ hσ_xy (1, 0)).add (hcont_fderiv_s _ hσ_yy (0, 1))
    exact (d1.mul (continuous_fst.comp_continuousOn (hv.continuousOn.mono hT))).add
      (d2.mul (continuous_snd.comp_continuousOn (hv.continuousOn.mono hT)))
  have hint_work : IntegrableOn (fun z => (σ z).frob (symGrad v z)) T.set volume :=
    hcont_work.integrableOn_compact T.isCompact_set
  have hint_div : IntegrableOn (fun z => dot2 (divSym2 σ z) (v z)) T.set volume :=
    hcont_div.integrableOn_compact T.isCompact_set
  rw [← integral_add hint_work hint_div]
  have hpt : (∫ z in T.set, (σ z).frob (symGrad v z) + dot2 (divSym2 σ z) (v z)) =
      ∫ z in T.set, div2 (fun p => (σ p).mulVec (v p)) z := by
    refine setIntegral_congr_fun T.measurableSet_set fun z hz => ?_
    have hzU : z ∈ U := hT hz
    exact (div2_stress_mulVec σ v
      ((hσ_xx.differentiableOn (by norm_num)).differentiableAt (hU.mem_nhds hzU))
      ((hσ_yy.differentiableOn (by norm_num)).differentiableAt (hU.mem_nhds hzU))
      ((hσ_xy.differentiableOn (by norm_num)).differentiableAt (hU.mem_nhds hzU))
      ((hv.differentiableOn (by norm_num)).differentiableAt (hU.mem_nhds hzU))).symm
  rw [hpt, hflux]
  refine Finset.sum_congr rfl fun e _ => ?_
  refine intervalIntegral.integral_congr fun t _ => ?_
  -- Symmetry of σ: `(σ v) · n = (σ n) · v`!
  unfold Sym2.mulVec dot2; ring

/-! ## 4. Exact Bochner Polynomial Moments on `refTriangle` and `GeomTri2D` -/

theorem refTriangle_integral_const (c : ℝ) :
    (∫ _z in refTriangle, c) = c / 2 := by
  have hint : IntegrableOn (fun _ : ℝ × ℝ => c) refTriangle volume :=
    continuousOn_const.integrableOn_compact isCompact_refTriangle
  rw [setIntegral_refTriangle_eq_iterated_y _ hint]
  simp only [intervalIntegral.integral_const, smul_eq_mul, sub_zero]
  have heq : (fun x : ℝ => (1 - x) * c) = fun x => c - x * c := by ext x; ring
  rw [heq, intervalIntegral.integral_sub (f := fun _ : ℝ => c) (g := fun x : ℝ => x * c)
    intervalIntegrable_const ((continuous_id.mul continuous_const).intervalIntegrable 0 1)]
  rw [intervalIntegral.integral_const, intervalIntegral.integral_mul_const, integral_id]
  norm_num; ring

theorem triangle_integral_const (T : GeomTri2D) (hpos : 0 < T.det2) (c : ℝ) :
    (∫ _z in T.set, c) = c * (T.det2 / 2) := by
  rw [T.setIntegral_eq_det_mul_ref hpos, refTriangle_integral_const]
  ring

theorem refTriangle_integral_fst :
    (∫ z in refTriangle, z.1) = 1 / 6 := by
  have hint : IntegrableOn (fun z : ℝ × ℝ => z.1) refTriangle volume :=
    continuous_fst.continuousOn.integrableOn_compact isCompact_refTriangle
  rw [setIntegral_refTriangle_eq_iterated_y _ hint]
  simp only [intervalIntegral.integral_const, smul_eq_mul, sub_zero]
  have heq : (fun x : ℝ => (1 - x) * x) = fun x => x - x ^ 2 := by ext x; ring
  rw [heq, intervalIntegral.integral_sub (f := fun x : ℝ => x) (g := fun x : ℝ => x ^ 2)
    (continuous_id.intervalIntegrable 0 1)
    ((continuous_pow 2).intervalIntegrable 0 1),
    integral_id, integral_pow]
  norm_num

theorem refTriangle_integral_snd :
    (∫ z in refTriangle, z.2) = 1 / 6 := by
  have hint : IntegrableOn (fun z : ℝ × ℝ => z.2) refTriangle volume :=
    continuous_snd.continuousOn.integrableOn_compact isCompact_refTriangle
  rw [setIntegral_refTriangle_eq_iterated_x _ hint]
  simp only [intervalIntegral.integral_const, smul_eq_mul, sub_zero]
  have heq : (fun y : ℝ => (1 - y) * y) = fun y => y - y ^ 2 := by ext y; ring
  rw [heq, intervalIntegral.integral_sub (f := fun y : ℝ => y) (g := fun y : ℝ => y ^ 2)
    (continuous_id.intervalIntegrable 0 1)
    ((continuous_pow 2).intervalIntegrable 0 1),
    integral_id, integral_pow]
  norm_num

theorem refTriangle_integral_fst_sq :
    (∫ z in refTriangle, z.1 ^ 2) = 1 / 12 := by
  have hint : IntegrableOn (fun z : ℝ × ℝ => z.1 ^ 2) refTriangle volume :=
    (continuous_fst.pow 2).continuousOn.integrableOn_compact isCompact_refTriangle
  rw [setIntegral_refTriangle_eq_iterated_y _ hint]
  simp only [intervalIntegral.integral_const, smul_eq_mul, sub_zero]
  have heq : (fun x : ℝ => (1 - x) * x ^ 2) = fun x => x ^ 2 - x ^ 3 := by ext x; ring
  rw [heq, intervalIntegral.integral_sub
    ((continuous_pow 2).intervalIntegrable (a := (0 : ℝ)) (b := 1))
    ((continuous_pow 3).intervalIntegrable (a := (0 : ℝ)) (b := 1)),
    integral_pow, integral_pow]
  norm_num

theorem refTriangle_integral_snd_sq :
    (∫ z in refTriangle, z.2 ^ 2) = 1 / 12 := by
  have hint : IntegrableOn (fun z : ℝ × ℝ => z.2 ^ 2) refTriangle volume :=
    (continuous_snd.pow 2).continuousOn.integrableOn_compact isCompact_refTriangle
  rw [setIntegral_refTriangle_eq_iterated_x _ hint]
  simp only [intervalIntegral.integral_const, smul_eq_mul, sub_zero]
  have heq : (fun y : ℝ => (1 - y) * y ^ 2) = fun y => y ^ 2 - y ^ 3 := by ext y; ring
  rw [heq, intervalIntegral.integral_sub
    ((continuous_pow 2).intervalIntegrable (a := (0 : ℝ)) (b := 1))
    ((continuous_pow 3).intervalIntegrable (a := (0 : ℝ)) (b := 1)),
    integral_pow, integral_pow]
  norm_num

theorem refTriangle_integral_fst_mul_snd :
    (∫ z in refTriangle, z.1 * z.2) = 1 / 24 := by
  have hint : IntegrableOn (fun z : ℝ × ℝ => z.1 * z.2) refTriangle volume :=
    (continuous_fst.mul continuous_snd).continuousOn.integrableOn_compact isCompact_refTriangle
  rw [setIntegral_refTriangle_eq_iterated_y _ hint]
  have hinner : ∀ x ∈ uIcc (0 : ℝ) 1,
      (∫ y in (0 : ℝ)..(1 - x), x * y) = x * (1 - x) ^ 2 / 2 := by
    intro x _
    rw [intervalIntegral.integral_const_mul, integral_id]
    ring
  rw [intervalIntegral.integral_congr hinner]
  have heq : (fun x : ℝ => x * (1 - x) ^ 2 / 2) =
      fun x => (1 / 2 : ℝ) * x - x ^ 2 + (1 / 2 : ℝ) * x ^ 3 := by ext x; ring
  rw [heq]
  have hi1 : IntervalIntegrable (fun x : ℝ => (1 / 2 : ℝ) * x) volume 0 1 :=
    (continuous_const.mul continuous_id).intervalIntegrable 0 1
  have hi2 : IntervalIntegrable (fun x : ℝ => x ^ 2) volume 0 1 :=
    (continuous_pow 2).intervalIntegrable 0 1
  have hi3 : IntervalIntegrable (fun x : ℝ => (1 / 2 : ℝ) * x ^ 3) volume 0 1 :=
    (continuous_const.mul (continuous_pow 3)).intervalIntegrable 0 1
  rw [intervalIntegral.integral_add (hi1.sub hi2) hi3, intervalIntegral.integral_sub hi1 hi2,
    intervalIntegral.integral_const_mul, intervalIntegral.integral_const_mul,
    integral_id, integral_pow, integral_pow]
  norm_num

/-- **Exact Bochner Integral of Any Affine Product on `refTriangle`:**
For any affine functions `p(ξ, η) = p0 (1 - ξ - η) + p1 ξ + p2 η` and
`q(ξ, η) = q0 (1 - ξ - η) + q1 ξ + q2 η`,
```
∫ z in refTriangle, p(z) * q(z) =
  (2*(p0*q0 + p1*q1 + p2*q2) + (p0*q1 + p1*q0 + p0*q2 + p2*q0 + p1*q2 + p2*q1)) / 24.
```
Directly connects rational element stiffness/compliance/load formulas to true Lebesgue integrals! -/
theorem refTriangle_integral_affine_mul (p0 p1 p2 q0 q1 q2 : ℝ) :
    (∫ z in refTriangle,
      (p0 * (1 - z.1 - z.2) + p1 * z.1 + p2 * z.2) *
      (q0 * (1 - z.1 - z.2) + q1 * z.1 + q2 * z.2)) =
    (2 * (p0 * q0 + p1 * q1 + p2 * q2) +
     (p0 * q1 + p1 * q0 + p0 * q2 + p2 * q0 + p1 * q2 + p2 * q1)) / 24 := by
  let a0 := p0 * q0
  let a1 := p0 * (q1 - q0) + (p1 - p0) * q0
  let a2 := p0 * (q2 - q0) + (p2 - p0) * q0
  let a11 := (p1 - p0) * (q1 - q0)
  let a22 := (p2 - p0) * (q2 - q0)
  let a12 := (p1 - p0) * (q2 - q0) + (p2 - p0) * (q1 - q0)
  have hexp : ∀ z : ℝ × ℝ,
      (p0 * (1 - z.1 - z.2) + p1 * z.1 + p2 * z.2) *
      (q0 * (1 - z.1 - z.2) + q1 * z.1 + q2 * z.2) =
      a0 + a1 * z.1 + a2 * z.2 + a11 * z.1 ^ 2 + a22 * z.2 ^ 2 + a12 * (z.1 * z.2) := by
    intro z; simp only [a0, a1, a2, a11, a22, a12]; ring
  simp_rw [hexp]
  have ic0 : IntegrableOn (fun _ : ℝ × ℝ => a0) refTriangle volume :=
    continuousOn_const.integrableOn_compact isCompact_refTriangle
  have ic1 : IntegrableOn (fun z : ℝ × ℝ => a1 * z.1) refTriangle volume :=
    (continuous_const.mul continuous_fst).continuousOn.integrableOn_compact isCompact_refTriangle
  have ic2 : IntegrableOn (fun z : ℝ × ℝ => a2 * z.2) refTriangle volume :=
    (continuous_const.mul continuous_snd).continuousOn.integrableOn_compact isCompact_refTriangle
  have ic11 : IntegrableOn (fun z : ℝ × ℝ => a11 * z.1 ^ 2) refTriangle volume :=
    (continuous_const.mul (continuous_fst.pow 2)).continuousOn.integrableOn_compact isCompact_refTriangle
  have ic22 : IntegrableOn (fun z : ℝ × ℝ => a22 * z.2 ^ 2) refTriangle volume :=
    (continuous_const.mul (continuous_snd.pow 2)).continuousOn.integrableOn_compact isCompact_refTriangle
  have ic12 : IntegrableOn (fun z : ℝ × ℝ => a12 * (z.1 * z.2)) refTriangle volume :=
    (continuous_const.mul (continuous_fst.mul continuous_snd)).continuousOn.integrableOn_compact isCompact_refTriangle
  have s1 : IntegrableOn (fun z : ℝ × ℝ => a0 + a1 * z.1) refTriangle volume := ic0.add ic1
  have s2 : IntegrableOn (fun z : ℝ × ℝ => a0 + a1 * z.1 + a2 * z.2) refTriangle volume := s1.add ic2
  have s3 : IntegrableOn (fun z : ℝ × ℝ => a0 + a1 * z.1 + a2 * z.2 + a11 * z.1 ^ 2) refTriangle volume := s2.add ic11
  have s4 : IntegrableOn (fun z : ℝ × ℝ => a0 + a1 * z.1 + a2 * z.2 + a11 * z.1 ^ 2 + a22 * z.2 ^ 2) refTriangle volume := s3.add ic22
  rw [integral_add s4 ic12, integral_add s3 ic22, integral_add s2 ic11,
      integral_add s1 ic2, integral_add ic0 ic1,
      refTriangle_integral_const,
      integral_const_mul, integral_const_mul, integral_const_mul,
      integral_const_mul, integral_const_mul,
      refTriangle_integral_fst, refTriangle_integral_snd,
      refTriangle_integral_fst_sq, refTriangle_integral_snd_sq, refTriangle_integral_fst_mul_snd]
  simp only [a0, a1, a2, a11, a22, a12]
  ring

/-! ## 5. Measure-Zero Affine Line Separation (Certified A.E. Tiling Primitive) -/

/-- Any non-trivial affine line `{z ∈ ℝ² | a * z.1 + b * z.2 = c}` with `(a, b) ≠ (0, 0)`
has 2D Lebesgue measure zero (via Mathlib's `Measure.addHaar_affineSubspace`). -/
theorem volume_affine_line_eq_zero (a b c : ℝ) (hne : a ≠ 0 ∨ b ≠ 0) :
    volume {z : ℝ × ℝ | a * z.1 + b * z.2 = c} = 0 := by
  have : Measure.IsAddHaarMeasure (volume : Measure (ℝ × ℝ)) := volume_prod_real_isAddHaarMeasure
  let S : AffineSubspace ℝ (ℝ × ℝ) :=
    { carrier := {z : ℝ × ℝ | a * z.1 + b * z.2 = c}
      smul_vsub_vadd_mem' := fun r p1 p2 p3 hp1 hp2 hp3 => by
        show a * (r * (p1.1 - p2.1) + p3.1) + b * (r * (p1.2 - p2.2) + p3.2) = c
        have h1 : a * p1.1 + b * p1.2 = c := hp1
        have h2 : a * p2.1 + b * p2.2 = c := hp2
        have h3 : a * p3.1 + b * p3.2 = c := hp3
        linear_combination r * (h1 - h2) + h3 }
  have hne_top : S ≠ ⊤ := by
    intro htop
    have hall : ∀ z : ℝ × ℝ, a * z.1 + b * z.2 = c := fun z => by
      have : z ∈ (S : Set (ℝ × ℝ)) := by rw [htop]; trivial
      exact this
    have h0 := hall (0, 0)
    rcases hne with ha | hb
    · have h1 := hall (1, 0); simp at h0 h1; exact ha (by linarith)
    · have h1 := hall (0, 1); simp at h0 h1; exact hb (by linarith)
  exact Measure.addHaar_affineSubspace (volume : Measure (ℝ × ℝ)) S hne_top

/-- Two sets separated by a non-trivial affine line (`a x + b y ≤ c` on `s`, `a x + b y ≥ c` on `t`)
are `AEDisjoint` for 2D Lebesgue measure (`volume (s ∩ t) = 0`), enabling exact
`MeasureTheory.setIntegral_union₀` assembly across triangles sharing edges! -/
theorem aeDisjoint_of_separating_line {s t : Set (ℝ × ℝ)} (a b c : ℝ) (hne : a ≠ 0 ∨ b ≠ 0)
    (hs : ∀ z ∈ s, a * z.1 + b * z.2 ≤ c)
    (ht : ∀ z ∈ t, c ≤ a * z.1 + b * z.2) :
    AEDisjoint volume s t := by
  change volume (s ∩ t) = 0
  have hsub : s ∩ t ⊆ {z : ℝ × ℝ | a * z.1 + b * z.2 = c} := fun z ⟨hzs, hzt⟩ =>
    le_antisymm (hs z hzs) (ht z hzt)
  exact measure_mono_null hsub (volume_affine_line_eq_zero a b c hne)

end GeomTri2D

end UnifiedContinuum
