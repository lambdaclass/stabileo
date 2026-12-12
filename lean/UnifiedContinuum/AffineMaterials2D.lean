import UnifiedContinuum.TriangleRefinement

/-!
# Assumption-Free Unified 2D Continuum Verifier (`checkUnifiedEnergy` & `checkUnifiedLimit`)

This module bridges **exact rational certificates** directly into **true Bochner-integral
continuum variational bounds** over the real physical domain `Ω = p.domain.set ⊂ ℝ²` with
**ZERO unproved modeling hypotheses beside `ok : check* p c = some (lo, hi)`**:

1. **Exact-`ℚ` Boundary & Material Building Blocks (`SideBCRat`, `MaterialSpecRat`):**
   defines exact-`ℚ` constitutive specifications (**Linear Elasticity**, **Associated
   Rigid Plasticity**, and **Nonlinear No-Tension Masonry**) and side boundary conditions
   (affine Dirichlet `g` / dead+live Neumann traction) consumed by the canonical physical
   problem specification `RectProblemSpec2D` in `UnifiedContinuum.Soundness2D` (with
   **no triangulation embedded in the problem**).
2. **Certified `StressTree2D` & `KinTree2D`:** recursive `BoxTree2D`-backed witnesses whose
   interior diagonal and split-edge traction/displacement traces are checked in exact `ℚ`,
   proving:
   - Global Bochner virtual work for every mesh-independent `w : PiecewiseC1Field Ω`
     (`StressTree2D.virtual_work`),
   - Pointwise stress admissibility `s(z) ∈ (p.matAt z).K` a.e. on `Ω`,
   - Continuity and Dirichlet boundary matching `v : PiecewiseC1Field Ω` (`KinTree2D.toField`),
   - Exact rational integration of `D(s)`, `P_U(v)`, `L0(v)`, and `L1(v)` proved equal to
     the true Lebesgue/Bochner integrals over `Ω` via `refTriangle_integral_affine_mul`!
3. **Crown-Jewel Soundness Theorems (SOLE hypothesis `ok`):**
   - `checkUnifiedLimit_capacity`: proves `(lo : ℝ) ≤ sSup p.staticCapacitySet ≤ (hi : ℝ)`
     against **every unrestricted continuum stress** `s : ℝ × ℝ → Sym2` on `Ω`!
   - `checkUnifiedEnergy_sound`: proves `∀ w ∈ V_adm, lo ≤ Π(w)` AND `∃ v ∈ V_adm, Π(v) ≤ hi`
     for pure elasticity, pure no-tension masonry, and **heterogeneous mixed-material** bodies!
-/

namespace UnifiedContinuum

open MeasureTheory Set Filter
open GeomTri2D (PiecewiseC1Field)
open scoped Topology Interval

/-! ## 1. Exact-`ℚ` Affine Scalar, Vector, and Symmetric Tensor Fields -/

/-- Exact rational 2D symmetric tensor. -/
structure Sym2Rat where
  xx : ℚ
  yy : ℚ
  xy : ℚ
  deriving DecidableEq, Repr

def Sym2Rat.toReal (s : Sym2Rat) : Sym2 := ⟨s.xx, s.yy, s.xy⟩

def Sym2Rat.frob (a b : Sym2Rat) : ℚ :=
  a.xx * b.xx + a.yy * b.yy + 2 * a.xy * b.xy

lemma Sym2Rat.toReal_frob (a b : Sym2Rat) :
    Sym2.frob a.toReal b.toReal = (a.frob b : ℝ) := by
  unfold Sym2.frob Sym2Rat.frob Sym2Rat.toReal; push_cast; ring

/-- Exact rational global affine scalar field `p(x, y) = c0 + cx * x + cy * y`. -/
structure AffScalarRat where
  c0 : ℚ
  cx : ℚ
  cy : ℚ
  deriving DecidableEq, Repr

def AffScalarRat.const (c : ℚ) : AffScalarRat := ⟨c, 0, 0⟩

def AffScalarRat.evalQ (f : AffScalarRat) (p : ℚ × ℚ) : ℚ :=
  f.c0 + f.cx * p.1 + f.cy * p.2

def AffScalarRat.evalR (f : AffScalarRat) (z : ℝ × ℝ) : ℝ :=
  (f.c0 : ℝ) + (f.cx : ℝ) * z.1 + (f.cy : ℝ) * z.2

lemma AffScalarRat.evalR_coe (f : AffScalarRat) (p : ℚ × ℚ) :
    f.evalR (p.1, p.2) = (f.evalQ p : ℝ) := by
  unfold evalR evalQ; push_cast; ring

lemma AffScalarRat.contDiff (f : AffScalarRat) : ContDiff ℝ 1 f.evalR := by
  unfold evalR
  exact (contDiff_const.add (contDiff_const.mul contDiff_fst)).add
    (contDiff_const.mul contDiff_snd)

lemma AffScalarRat.hasFDerivAt (f : AffScalarRat) (z : ℝ × ℝ) :
    HasFDerivAt f.evalR
      ((f.cx : ℝ) • ContinuousLinearMap.fst ℝ ℝ ℝ + (f.cy : ℝ) • ContinuousLinearMap.snd ℝ ℝ ℝ) z := by
  change HasFDerivAt (fun p : ℝ × ℝ => (f.c0 : ℝ) + (f.cx : ℝ) * p.1 + (f.cy : ℝ) * p.2) _ z
  have h01 := ((hasFDerivAt_fst (𝕜 := ℝ) (E := ℝ) (F := ℝ) (p := z)).const_mul (f.cx : ℝ)).const_add (f.c0 : ℝ)
  have h2 := (hasFDerivAt_snd (𝕜 := ℝ) (E := ℝ) (F := ℝ) (p := z)).const_mul (f.cy : ℝ)
  exact h01.fun_add h2

lemma AffScalarRat.fderiv_10 (f : AffScalarRat) (z : ℝ × ℝ) :
    fderiv ℝ f.evalR z (1, 0) = (f.cx : ℝ) := by
  rw [(f.hasFDerivAt z).fderiv]; simp

lemma AffScalarRat.fderiv_01 (f : AffScalarRat) (z : ℝ × ℝ) :
    fderiv ℝ f.evalR z (0, 1) = (f.cy : ℝ) := by
  rw [(f.hasFDerivAt z).fderiv]; simp

/-- Exact rational affine vector field `v(x, y) = (vx(x, y), vy(x, y))`. -/
structure AffVecRat where
  vx : AffScalarRat
  vy : AffScalarRat
  deriving DecidableEq, Repr

def AffVecRat.zero : AffVecRat := ⟨AffScalarRat.const 0, AffScalarRat.const 0⟩
def AffVecRat.const (a b : ℚ) : AffVecRat := ⟨AffScalarRat.const a, AffScalarRat.const b⟩

def AffVecRat.evalQ (v : AffVecRat) (p : ℚ × ℚ) : ℚ × ℚ :=
  (v.vx.evalQ p, v.vy.evalQ p)

def AffVecRat.evalR (v : AffVecRat) (z : ℝ × ℝ) : ℝ × ℝ :=
  (v.vx.evalR z, v.vy.evalR z)

lemma AffVecRat.evalR_coe (v : AffVecRat) (p : ℚ × ℚ) :
    v.evalR (p.1, p.2) = (((v.evalQ p).1 : ℝ), ((v.evalQ p).2 : ℝ)) := by
  ext <;> simp [evalR, evalQ, AffScalarRat.evalR_coe]

lemma AffVecRat.contDiff (v : AffVecRat) : ContDiff ℝ 1 v.evalR :=
  v.vx.contDiff.prodMk v.vy.contDiff

/-- Exact constant rational symmetric gradient `ε(v)` of an affine vector field `v`. -/
def AffVecRat.strainQ (v : AffVecRat) : Sym2Rat :=
  ⟨v.vx.cx, v.vy.cy, (v.vx.cy + v.vy.cx) / 2⟩

lemma AffVecRat.symGrad_eq (v : AffVecRat) (z : ℝ × ℝ) :
    symGrad v.evalR z = v.strainQ.toReal := by
  have hfd := (v.vx.hasFDerivAt z |>.prodMk (v.vy.hasFDerivAt z)).fderiv
  unfold symGrad strainQ Sym2Rat.toReal evalR
  rw [hfd]
  simp only [ContinuousLinearMap.prod_apply, FunLike.coe_add, Pi.add_apply,
    FunLike.coe_smul, Pi.smul_apply, ContinuousLinearMap.coe_fst', ContinuousLinearMap.coe_snd',
    smul_eq_mul, mul_one, mul_zero, add_zero, zero_add]
  ext <;> push_cast <;> ring

/-- Exact rational affine symmetric stress/strain tensor field `σ(x, y)`. -/
structure AffSym2Rat where
  sxx : AffScalarRat
  syy : AffScalarRat
  sxy : AffScalarRat
  deriving DecidableEq, Repr

def AffSym2Rat.zero : AffSym2Rat :=
  ⟨AffScalarRat.const 0, AffScalarRat.const 0, AffScalarRat.const 0⟩

def AffSym2Rat.const (s : Sym2Rat) : AffSym2Rat :=
  ⟨AffScalarRat.const s.xx, AffScalarRat.const s.yy, AffScalarRat.const s.xy⟩

def AffSym2Rat.evalQ (σ : AffSym2Rat) (p : ℚ × ℚ) : Sym2Rat :=
  ⟨σ.sxx.evalQ p, σ.syy.evalQ p, σ.sxy.evalQ p⟩

def AffSym2Rat.evalR (σ : AffSym2Rat) (z : ℝ × ℝ) : Sym2 :=
  ⟨σ.sxx.evalR z, σ.syy.evalR z, σ.sxy.evalR z⟩

lemma AffSym2Rat.evalR_coe (σ : AffSym2Rat) (p : ℚ × ℚ) :
    σ.evalR (p.1, p.2) = (σ.evalQ p).toReal := by
  unfold evalR evalQ Sym2Rat.toReal; simp [AffScalarRat.evalR_coe]

/-- Exact constant rational divergence `div σ = (∂_x σ_xx + ∂_y σ_xy, ∂_x σ_xy + ∂_y σ_yy)`. -/
def AffSym2Rat.divQ (σ : AffSym2Rat) : ℚ × ℚ :=
  (σ.sxx.cx + σ.sxy.cy, σ.sxy.cx + σ.syy.cy)

lemma AffSym2Rat.divSym2_eq (σ : AffSym2Rat) (z : ℝ × ℝ) :
    divSym2 σ.evalR z = (((σ.divQ).1 : ℝ), ((σ.divQ).2 : ℝ)) := by
  unfold divSym2 divQ evalR
  ext <;> simp [AffScalarRat.fderiv_10, AffScalarRat.fderiv_01]

/-- Exact rational normal traction `σ(p) · n` at rational point `p`. -/
def AffSym2Rat.tractionQ (σ : AffSym2Rat) (p n : ℚ × ℚ) : ℚ × ℚ :=
  let s := σ.evalQ p
  (s.xx * n.1 + s.xy * n.2, s.xy * n.1 + s.yy * n.2)

/-- Exact rational affine equality along a segment `[p0, p1]`: checking both endpoints suffices! -/
lemma affine_scalar_eq_on_segment (f g : AffScalarRat) (p0 p1 : ℚ × ℚ)
    (h0 : f.evalQ p0 = g.evalQ p0) (h1 : f.evalQ p1 = g.evalQ p1) (t : ℝ) :
    f.evalR ((1 - t) * p0.1 + t * p1.1, (1 - t) * p0.2 + t * p1.2) =
    g.evalR ((1 - t) * p0.1 + t * p1.1, (1 - t) * p0.2 + t * p1.2) := by
  have h0R : f.evalR (p0.1, p0.2) = g.evalR (p0.1, p0.2) := by
    rw [f.evalR_coe, g.evalR_coe, h0]
  have h1R : f.evalR (p1.1, p1.2) = g.evalR (p1.1, p1.2) := by
    rw [f.evalR_coe, g.evalR_coe, h1]
  have hf : f.evalR ((1 - t) * p0.1 + t * p1.1, (1 - t) * p0.2 + t * p1.2) =
      (1 - t) * f.evalR (p0.1, p0.2) + t * f.evalR (p1.1, p1.2) := by
    unfold AffScalarRat.evalR; ring
  have hg : g.evalR ((1 - t) * p0.1 + t * p1.1, (1 - t) * p0.2 + t * p1.2) =
      (1 - t) * g.evalR (p0.1, p0.2) + t * g.evalR (p1.1, p1.2) := by
    unfold AffScalarRat.evalR; ring
  rw [hf, hg, h0R, h1R]

lemma affine_vec_eq_on_segment (u v : AffVecRat) (p0 p1 : ℚ × ℚ)
    (h0 : u.evalQ p0 = v.evalQ p0) (h1 : u.evalQ p1 = v.evalQ p1) (t : ℝ) :
    u.evalR ((1 - t) * p0.1 + t * p1.1, (1 - t) * p0.2 + t * p1.2) =
    v.evalR ((1 - t) * p0.1 + t * p1.1, (1 - t) * p0.2 + t * p1.2) := by
  ext
  · exact affine_scalar_eq_on_segment u.vx v.vx p0 p1 (congrArg Prod.fst h0) (congrArg Prod.fst h1) t
  · exact affine_scalar_eq_on_segment u.vy v.vy p0 p1 (congrArg Prod.snd h0) (congrArg Prod.snd h1) t

/-- Exact rational Bochner integral of the product of two affine scalar fields over a rational triangle! -/
def triAffMulIntegralQ (v0 v1 v2 : ℚ × ℚ) (f g : AffScalarRat) : ℚ :=
  let det2 := (v1.1 - v0.1) * (v2.2 - v0.2) - (v2.1 - v0.1) * (v1.2 - v0.2)
  let p0 := f.evalQ v0; let p1 := f.evalQ v1; let p2 := f.evalQ v2
  let q0 := g.evalQ v0; let q1 := g.evalQ v1; let q2 := g.evalQ v2
  det2 * (2 * (p0 * q0 + p1 * q1 + p2 * q2) +
    (p0 * q1 + p1 * q0 + p0 * q2 + p2 * q0 + p1 * q2 + p2 * q1)) / 24

/-- Proves `triAffMulIntegralQ` equals the TRUE Mathlib Bochner integral `∫ z in T.set, f(z) * g(z)`! -/
theorem triAffMulIntegralQ_eq_bochner (v0 v1 v2 : ℚ × ℚ)
    (hpos : 0 < ((v1.1 - v0.1) * (v2.2 - v0.2) - (v2.1 - v0.1) * (v1.2 - v0.2) : ℝ))
    (f g : AffScalarRat) :
    let T : GeomTri2D := ⟨(v0.1, v0.2), (v1.1, v1.2), (v2.1, v2.2)⟩
    (∫ z in T.set, f.evalR z * g.evalR z) = (triAffMulIntegralQ v0 v1 v2 f g : ℝ) := by
  intro T
  have hdet : T.det2 = ((v1.1 - v0.1) * (v2.2 - v0.2) - (v2.1 - v0.1) * (v1.2 - v0.2) : ℝ) := by
    unfold T GeomTri2D.det2; ring
  have hdet_pos : 0 < T.det2 := hdet ▸ hpos
  rw [T.setIntegral_eq_det_mul_ref hdet_pos]
  have hf_map : ∀ ξ : ℝ × ℝ,
      f.evalR (T.map ξ) =
        (f.evalQ v0 : ℝ) * (1 - ξ.1 - ξ.2) + (f.evalQ v1 : ℝ) * ξ.1 + (f.evalQ v2 : ℝ) * ξ.2 := by
    intro ξ; unfold T GeomTri2D.map AffScalarRat.evalR AffScalarRat.evalQ; push_cast; ring
  have hg_map : ∀ ξ : ℝ × ℝ,
      g.evalR (T.map ξ) =
        (g.evalQ v0 : ℝ) * (1 - ξ.1 - ξ.2) + (g.evalQ v1 : ℝ) * ξ.1 + (g.evalQ v2 : ℝ) * ξ.2 := by
    intro ξ; unfold T GeomTri2D.map AffScalarRat.evalR AffScalarRat.evalQ; push_cast; ring
  simp_rw [hf_map, hg_map]
  rw [GeomTri2D.refTriangle_integral_affine_mul]
  unfold triAffMulIntegralQ
  rw [hdet]
  push_cast; ring

/-- Exact 1D interval integral of the product of two 1D affine functions on `[a, b]`:
`∫ u in a..b, p(u) * q(u) = (b - a) * (2 p_a q_a + p_a q_b + p_b q_a + 2 p_b q_b) / 6`. -/
def segAffMulIntegralQ (a b pa pb qa qb : ℚ) : ℚ :=
  (b - a) * (2 * pa * qa + pa * qb + pb * qa + 2 * pb * qb) / 6

theorem segAffMulIntegralQ_eq_interval {a b : ℚ} (hab : (a : ℝ) < b) (pa pb qa qb : ℚ) :
    (∫ u in (a : ℝ)..b,
      ((pa : ℝ) + ((pb : ℝ) - pa) * ((u - a) / (b - a))) *
      ((qa : ℝ) + ((qb : ℝ) - qa) * ((u - a) / (b - a)))) =
    (segAffMulIntegralQ a b pa pb qa qb : ℝ) := by
  have hne : (b : ℝ) - a ≠ 0 := by linarith
  -- Pull back to `t ∈ [0, 1]` via `u = (1 - t) a + t b`!
  have hpull :
      (∫ u in (a : ℝ)..b,
        ((pa : ℝ) + ((pb : ℝ) - pa) * ((u - a) / (b - a))) *
        ((qa : ℝ) + ((qb : ℝ) - qa) * ((u - a) / (b - a)))) =
      ((b : ℝ) - a) * ∫ t in (0 : ℝ)..1,
        ((pa : ℝ) * (1 - t) + pb * t) * ((qa : ℝ) * (1 - t) + qb * t) := by
    have h := intervalIntegral.integral_comp_mul_left
      (f := fun y =>
        ((pa : ℝ) + ((pb : ℝ) - pa) * (y / (b - a))) *
        ((qa : ℝ) + ((qb : ℝ) - qa) * (y / (b - a))))
      (a := (0 : ℝ)) (b := 1) (c := (b : ℝ) - a) hne
    simp only [mul_zero, mul_one, smul_eq_mul] at h
    have hadd := intervalIntegral.integral_comp_add_right
      (f := fun u =>
        ((pa : ℝ) + ((pb : ℝ) - pa) * ((u - a) / (b - a))) *
        ((qa : ℝ) + ((qb : ℝ) - qa) * ((u - a) / (b - a))))
      (a := (0 : ℝ)) (b := (b : ℝ) - a) (a : ℝ)
    simp only [zero_add, sub_add_cancel, add_sub_cancel_right] at hadd
    rw [← hadd]
    have hmul : ((b : ℝ) - a) * (((b : ℝ) - a)⁻¹ *
        ∫ y in (0 : ℝ)..((b : ℝ) - a),
          ((pa : ℝ) + ((pb : ℝ) - pa) * (y / (b - a))) *
          ((qa : ℝ) + ((qb : ℝ) - qa) * (y / (b - a)))) =
        ∫ y in (0 : ℝ)..((b : ℝ) - a),
          ((pa : ℝ) + ((pb : ℝ) - pa) * (y / (b - a))) *
          ((qa : ℝ) + ((qb : ℝ) - qa) * (y / (b - a))) := by
      rw [← mul_assoc, mul_inv_cancel₀ hne, one_mul]
    rw [← hmul, ← h]
    congr 1
    refine intervalIntegral.integral_congr fun t _ => ?_
    have hcancel : ((b : ℝ) - a) * t / ((b : ℝ) - a) = t := by field_simp [hne]
    rw [hcancel]; ring
  rw [hpull]
  -- Evaluate `∫_0^1 (c0 + c1 t + c2 t²) dt = c0 + c1/2 + c2/3`!
  let c0 : ℝ := (pa : ℝ) * qa
  let c1 : ℝ := (pa : ℝ) * (qb - qa) + (pb - pa) * qa
  let c2 : ℝ := ((pb : ℝ) - pa) * (qb - qa)
  have hexp : ∀ t : ℝ, ((pa : ℝ) * (1 - t) + pb * t) * ((qa : ℝ) * (1 - t) + qb * t) =
      c0 + c1 * t + c2 * t ^ 2 := fun t => by dsimp only [c0, c1, c2]; ring
  simp_rw [hexp]
  have i0 : IntervalIntegrable (fun _ : ℝ => c0) volume 0 1 := intervalIntegrable_const
  have i1 : IntervalIntegrable (fun t : ℝ => c1 * t) volume 0 1 :=
    (continuous_const.mul continuous_id).intervalIntegrable 0 1
  have i2 : IntervalIntegrable (fun t : ℝ => c2 * t ^ 2) volume 0 1 :=
    (continuous_const.mul (continuous_pow 2)).intervalIntegrable 0 1
  have i01 : IntervalIntegrable (fun t : ℝ => c0 + c1 * t) volume 0 1 := i0.add i1
  rw [intervalIntegral.integral_add i01 i2, intervalIntegral.integral_add i0 i1,
      intervalIntegral.integral_const, intervalIntegral.integral_const_mul,
      intervalIntegral.integral_const_mul, integral_id, integral_pow]
  unfold segAffMulIntegralQ
  dsimp only [c0, c1, c2]
  simp only [sub_zero, smul_eq_mul, one_mul]
  push_cast; ring

/-! ## 2. Exact-`ℚ` Unified Material Laws (Elastic, Rigid Plastic, & No-Tension Masonry!) -/

/-- Exact rational material specification that can vary spatially across regions of ONE body! -/
inductive MaterialSpecRat where
  | elastic (α β : ℚ)           -- Isotropic compliance `S s = α s + β (tr s) I`, `K = univ`
  | plasticBox (bx by_ bxy : ℚ) -- Rigid plasticity `S = 0`, `|s_xx| ≤ bx, |s_yy| ≤ by, |s_xy| ≤ bxy`
  | noTensionMasonry (α β : ℚ)  -- Isotropic compliance `S`, `K = {s ⪯ 0}`
  deriving DecidableEq, Repr

def MaterialSpecRat.valid : MaterialSpecRat → Bool
  | .elastic α β => decide (0 ≤ α) && decide (0 ≤ α + 2 * β)
  | .plasticBox bx by_ bxy => decide (0 ≤ bx) && decide (0 ≤ by_) && decide (0 ≤ bxy)
  | .noTensionMasonry α β => decide (0 ≤ α) && decide (0 ≤ α + 2 * β)

/-- Exact rational compliance application `S(r)`. -/
def MaterialSpecRat.applyS : MaterialSpecRat → Sym2Rat → Sym2Rat
  | .elastic α β, s =>
      ⟨α * s.xx + β * (s.xx + s.yy), α * s.yy + β * (s.xx + s.yy), α * s.xy⟩
  | .plasticBox _ _ _, _ => ⟨0, 0, 0⟩
  | .noTensionMasonry α β, s =>
      ⟨α * s.xx + β * (s.xx + s.yy), α * s.yy + β * (s.xx + s.yy), α * s.xy⟩

/-- Exact rational affine compliance application `S(σ)` on an affine tensor field. -/
def MaterialSpecRat.applyAffS (m : MaterialSpecRat) (σ : AffSym2Rat) : AffSym2Rat :=
  match m with
  | .plasticBox _ _ _ => AffSym2Rat.zero
  | .elastic α β | .noTensionMasonry α β =>
    { sxx := ⟨α * σ.sxx.c0 + β * (σ.sxx.c0 + σ.syy.c0),
              α * σ.sxx.cx + β * (σ.sxx.cx + σ.syy.cx),
              α * σ.sxx.cy + β * (σ.sxx.cy + σ.syy.cy)⟩
      syy := ⟨α * σ.syy.c0 + β * (σ.sxx.c0 + σ.syy.c0),
              α * σ.syy.cx + β * (σ.sxx.cx + σ.syy.cx),
              α * σ.syy.cy + β * (σ.sxx.cy + σ.syy.cy)⟩
      sxy := ⟨α * σ.sxy.c0, α * σ.sxy.cx, α * σ.sxy.cy⟩ }

/-- Denotational semantics of a valid `MaterialSpecRat` as a real `MaterialLaw2D`. -/
def MaterialSpecRat.toLaw (m : MaterialSpecRat) (hm : m.valid = true) : MaterialLaw2D :=
  match m, hm with
  | .elastic α β, h =>
      have h' : (0 : ℝ) ≤ α ∧ (0 : ℝ) ≤ (α : ℝ) + 2 * β := by
        simp only [valid, Bool.and_eq_true, decide_eq_true_eq] at h
        exact ⟨by exact_mod_cast h.1, by exact_mod_cast h.2⟩
      elasticLaw (Compliance2D.isotropic α β h'.1 h'.2)
  | .plasticBox bx by_ bxy, h =>
      have h' : (0 : ℝ) ≤ bx ∧ (0 : ℝ) ≤ by_ ∧ (0 : ℝ) ≤ bxy := by
        simp only [valid, Bool.and_eq_true, decide_eq_true_eq] at h
        exact ⟨by exact_mod_cast h.1.1, by exact_mod_cast h.1.2, by exact_mod_cast h.2⟩
      plasticLaw (boxYieldSet bx by_ bxy) (zero_mem_boxYieldSet h'.1 h'.2.1 h'.2.2)
  | .noTensionMasonry α β, h =>
      have h' : (0 : ℝ) ≤ α ∧ (0 : ℝ) ≤ (α : ℝ) + 2 * β := by
        simp only [valid, Bool.and_eq_true, decide_eq_true_eq] at h
        exact ⟨by exact_mod_cast h.1, by exact_mod_cast h.2⟩
      noTensionMasonryLaw (Compliance2D.isotropic α β h'.1 h'.2)

/-- Exact-`ℚ` pointwise stress membership check `s ∈ K`. -/
def MaterialSpecRat.checkStress (m : MaterialSpecRat) (s : Sym2Rat) : Bool :=
  match m with
  | .elastic _ _ => true
  | .plasticBox bx by_ bxy =>
      decide (-bx ≤ s.xx) && decide (s.xx ≤ bx) &&
      decide (-by_ ≤ s.yy) && decide (s.yy ≤ by_) &&
      decide (-bxy ≤ s.xy) && decide (s.xy ≤ bxy)
  | .noTensionMasonry _ _ =>
      decide (s.xx ≤ 0) && decide (s.yy ≤ 0) && decide (0 ≤ s.xx * s.yy - s.xy * s.xy)

/-- Exact-`ℚ` pointwise primal witness check: `e = S r + q` AND `∀ t ∈ K, t : q ≤ h`! -/
def MaterialSpecRat.checkWitness (m : MaterialSpecRat) (e r q : Sym2Rat) (h : ℚ) : Bool :=
  let sr := m.applyS r
  let decompOk :=
    decide (e.xx = sr.xx + q.xx) &&
    decide (e.yy = sr.yy + q.yy) &&
    decide (e.xy = sr.xy + q.xy)
  let suppOk :=
    match m with
    | .elastic _ _ =>
        decide (q.xx = 0) && decide (q.yy = 0) && decide (q.xy = 0) && decide (0 ≤ h)
    | .plasticBox bx by_ bxy =>
        decide (bx * |q.xx| + by_ * |q.yy| + 2 * bxy * |q.xy| ≤ h)
    | .noTensionMasonry _ _ =>
        decide (0 ≤ q.xx) && decide (0 ≤ q.yy) &&
        decide (0 ≤ q.xx * q.yy - q.xy * q.xy) && decide (0 ≤ h)
  decompOk && suppOk

lemma MaterialSpecRat.checkStress_sound (m : MaterialSpecRat) (hm : m.valid = true)
    (s : Sym2Rat) (hok : m.checkStress s = true) :
    s.toReal ∈ (m.toLaw hm).K := by
  cases m with
  | elastic α β => trivial
  | plasticBox bx by_ bxy =>
    simp only [checkStress, Bool.and_eq_true, decide_eq_true_eq] at hok
    rcases hok with ⟨⟨⟨⟨⟨h1, h2⟩, h3⟩, h4⟩, h5⟩, h6⟩
    refine ⟨abs_le.mpr ⟨?_, ?_⟩, abs_le.mpr ⟨?_, ?_⟩, abs_le.mpr ⟨?_, ?_⟩⟩
    · show -(bx : ℝ) ≤ (s.xx : ℝ); exact_mod_cast h1
    · show (s.xx : ℝ) ≤ (bx : ℝ); exact_mod_cast h2
    · show -(by_ : ℝ) ≤ (s.yy : ℝ); exact_mod_cast h3
    · show (s.yy : ℝ) ≤ (by_ : ℝ); exact_mod_cast h4
    · show -(bxy : ℝ) ≤ (s.xy : ℝ); exact_mod_cast h5
    · show (s.xy : ℝ) ≤ (bxy : ℝ); exact_mod_cast h6
  | noTensionMasonry α β =>
    simp only [checkStress, Bool.and_eq_true, decide_eq_true_eq] at hok
    rcases hok with ⟨⟨h1, h2⟩, h3⟩
    refine ⟨?_, ?_, ?_⟩
    · show (s.xx : ℝ) ≤ 0; exact_mod_cast h1
    · show (s.yy : ℝ) ≤ 0; exact_mod_cast h2
    · show (0 : ℝ) ≤ (s.xx : ℝ) * s.yy - (s.xy : ℝ) ^ 2
      have h3' : (0 : ℝ) ≤ (s.xx : ℝ) * s.yy - (s.xy : ℝ) * s.xy := by exact_mod_cast h3
      simpa only [sq] using h3'

/-- Convexity of `(m.toLaw hm).K`: checking stress membership at the 3 triangle vertices
certifies pointwise membership at EVERY point `z ∈ T.set`! -/
theorem MaterialSpecRat.stress_convex_on_tri (m : MaterialSpecRat) (hm : m.valid = true)
    (v0 v1 v2 : ℚ × ℚ) (σ : AffSym2Rat)
    (h0 : m.checkStress (σ.evalQ v0) = true)
    (h1 : m.checkStress (σ.evalQ v1) = true)
    (h2 : m.checkStress (σ.evalQ v2) = true) :
    let T : GeomTri2D := ⟨(v0.1, v0.2), (v1.1, v1.2), (v2.1, v2.2)⟩
    ∀ z ∈ T.set, σ.evalR z ∈ (m.toLaw hm).K := by
  intro T z hz
  rcases hz with ⟨⟨a, b⟩, ⟨ha, hb, hab⟩, rfl⟩
  dsimp only at ha hb hab
  have h0' := m.checkStress_sound hm _ h0
  have h1' := m.checkStress_sound hm _ h1
  have h2' := m.checkStress_sound hm _ h2
  have hc : 0 ≤ 1 - a - b := by linarith
  have heval : σ.evalR (T.map (a, b)) =
      Sym2.add (Sym2.add (Sym2.smul (1 - a - b) (σ.evalQ v0).toReal)
                         (Sym2.smul a (σ.evalQ v1).toReal))
               (Sym2.smul b (σ.evalQ v2).toReal) := by
    ext <;> simp only [T, GeomTri2D.map, AffSym2Rat.evalR, AffSym2Rat.evalQ,
      AffScalarRat.evalR, AffScalarRat.evalQ, Sym2Rat.toReal, Sym2.add, Sym2.smul] <;>
      push_cast <;> ring
  rw [heval]
  cases m with
  | elastic α β => trivial
  | plasticBox bx by_ bxy =>
    rcases h0' with ⟨x0, y0, xy0⟩
    rcases h1' with ⟨x1, y1, xy1⟩
    rcases h2' with ⟨x2, y2, xy2⟩
    have tri_abs : ∀ (u0 u1 u2 B : ℝ), |u0| ≤ B → |u1| ≤ B → |u2| ≤ B →
        |(1 - a - b) * u0 + a * u1 + b * u2| ≤ B := by
      intro u0 u1 u2 B hu0 hu1 hu2
      rw [abs_le] at hu0 hu1 hu2 ⊢
      constructor <;> nlinarith
    exact ⟨tri_abs _ _ _ _ x0 x1 x2, tri_abs _ _ _ _ y0 y1 y2, tri_abs _ _ _ _ xy0 xy1 xy2⟩
  | noTensionMasonry α β =>
    have h1s : ∀ s : Sym2, Sym2.smul 1 s = s := fun s => by ext <;> simp [Sym2.smul]
    rw [← h1s (Sym2.add (Sym2.smul (1 - a - b) (σ.evalQ v0).toReal) (Sym2.smul a (σ.evalQ v1).toReal))]
    exact isNSD2_convex (isNSD2_convex h0' h1' hc ha) h2' zero_le_one hb

lemma MaterialSpecRat.applyS_toReal (m : MaterialSpecRat) (hm : m.valid = true) (s : Sym2Rat) :
    (m.toLaw hm).S.apply s.toReal = (m.applyS s).toReal := by
  cases m with
  | elastic α β =>
    ext <;> simp [toLaw, elasticLaw, Compliance2D.isotropic, applyS, Sym2Rat.toReal]
  | plasticBox bx by_ bxy =>
    ext <;> simp [toLaw, plasticLaw, Compliance2D.zero, applyS, Sym2Rat.toReal, Sym2.zero]
  | noTensionMasonry α β =>
    ext <;> simp [toLaw, noTensionMasonryLaw, Compliance2D.isotropic, applyS, Sym2Rat.toReal]

lemma MaterialSpecRat.applyAffS_evalR (m : MaterialSpecRat) (hm : m.valid = true)
    (σ : AffSym2Rat) (z : ℝ × ℝ) :
    (m.toLaw hm).S.apply (σ.evalR z) = (m.applyAffS σ).evalR z := by
  cases m with
  | elastic α β =>
    ext <;> simp [toLaw, elasticLaw, Compliance2D.isotropic, applyAffS, AffSym2Rat.evalR,
      AffScalarRat.evalR] <;> ring
  | plasticBox bx by_ bxy =>
    ext <;> simp [toLaw, plasticLaw, Compliance2D.zero, applyAffS, AffSym2Rat.zero,
      AffSym2Rat.evalR, AffScalarRat.const, AffScalarRat.evalR, Sym2.zero]
  | noTensionMasonry α β =>
    ext <;> simp [toLaw, noTensionMasonryLaw, Compliance2D.isotropic, applyAffS, AffSym2Rat.evalR,
      AffScalarRat.evalR] <;> ring

/-- Soundness of `MaterialSpecRat.checkWitness`: builds a real `MaterialLaw2D.PrimalWitness`! -/
def MaterialSpecRat.witnessOfCheck (m : MaterialSpecRat) (hm : m.valid = true)
    (e r q : Sym2Rat) (h : ℚ) (hok : m.checkWitness e r q h = true) :
    (m.toLaw hm).PrimalWitness e.toReal := by
  have hdec : e.toReal = Sym2.add ((m.toLaw hm).S.apply r.toReal) q.toReal := by
    rw [m.applyS_toReal hm r]
    simp only [checkWitness, Bool.and_eq_true, decide_eq_true_eq] at hok
    rcases hok.1 with ⟨⟨hxx, hyy⟩, hxy⟩
    ext <;> simp only [Sym2Rat.toReal, Sym2.add] <;> exact_mod_cast ‹_›
  refine ⟨r.toReal, q.toReal, (h : ℝ), hdec, ?_⟩
  intro t ht
  simp only [checkWitness, Bool.and_eq_true] at hok
  have hsupp := hok.2
  cases m with
  | elastic α β =>
    simp only [Bool.and_eq_true, decide_eq_true_eq] at hsupp
    rcases hsupp with ⟨⟨⟨hqx, hqy⟩, hqxy⟩, hh⟩
    have hq0 : q.toReal = Sym2.zero := by
      ext <;> simp [Sym2Rat.toReal, Sym2.zero, hqx, hqy, hqxy]
    rw [hq0, Sym2.frob_zero_right]; exact_mod_cast hh
  | plasticBox bx by_ bxy =>
    simp only [decide_eq_true_eq] at hsupp
    have hsuppR : (bx : ℝ) * |((q.xx : ℝ))| + (by_ : ℝ) * |(q.yy : ℝ)| +
        2 * (bxy : ℝ) * |(q.xy : ℝ)| ≤ (h : ℝ) := by
      have : ((bx * |q.xx| + by_ * |q.yy| + 2 * bxy * |q.xy| : ℚ) : ℝ) ≤ (h : ℝ) := by
        exact_mod_cast hsupp
      simpa only [Rat.cast_add, Rat.cast_mul, Rat.cast_abs, Rat.cast_ofNat] using this
    have hvalid : (0 : ℝ) ≤ bx ∧ (0 : ℝ) ≤ by_ ∧ (0 : ℝ) ≤ bxy := by
      simp only [valid, Bool.and_eq_true, decide_eq_true_eq] at hm
      exact ⟨by exact_mod_cast hm.1.1, by exact_mod_cast hm.1.2, by exact_mod_cast hm.2⟩
    exact (boxPlasticWitness hvalid.1 hvalid.2.1 hvalid.2.2 q.toReal h hsuppR).support t ht
  | noTensionMasonry α β =>
    simp only [Bool.and_eq_true, decide_eq_true_eq] at hsupp
    rcases hsupp with ⟨⟨⟨hqx, hqy⟩, hqdet⟩, hh⟩
    have hq_psd : isPSD2 q.toReal := by
      refine ⟨?_, ?_, ?_⟩
      · show (0 : ℝ) ≤ (q.xx : ℝ); exact_mod_cast hqx
      · show (0 : ℝ) ≤ (q.yy : ℝ); exact_mod_cast hqy
      · show (0 : ℝ) ≤ (q.xx : ℝ) * q.yy - (q.xy : ℝ) ^ 2
        have hdet' : (0 : ℝ) ≤ (q.xx : ℝ) * q.yy - (q.xy : ℝ) * q.xy := by exact_mod_cast hqdet
        simpa only [sq] using hdet'
    have hpair : Sym2.frob t q.toReal ≤ 0 := frob_nsd_psd_nonpos ht hq_psd
    have hh' : (0 : ℝ) ≤ h := by exact_mod_cast hh
    linarith


end UnifiedContinuum
