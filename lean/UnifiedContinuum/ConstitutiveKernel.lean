import UnifiedContinuum.RealSimplexGreen
import Mathlib.Data.EReal.Basic

/-!
# Unified Continuum Constitutive Kernel (Elasticity, Two-Sided Plasticity, & No-Tension Masonry)

This module formalizes the single constitutive witness identity that unifies:
1. **Linear Elasticity** (`K = Set.univ`, `S = C⁻¹ > 0`),
2. **Two-Sided Associated Rigid Plasticity** (`S = 0`, arbitrary admissible stress set `K ∋ 0`,
   certifying **both** `λ_L ≤ sSup F` and `sSup F ≤ λ_U` against **every unrestricted continuum
   stress field** `s : ℝ × ℝ → Sym2` satisfying weak equilibrium `StaticEquil`), and
3. **Nonlinear No-Tension Elastic Masonry** (`K = {s | s ⪯ 0}`, `S > 0`, rational PSD opening
   strain `q ⪰ 0`, zero eigenvalues and zero `Real.sqrt`),

including **heterogeneous multi-material specimens** combining different constitutive laws
in different cells of the same physical domain `Ω ⊂ ℝ²`!

## The Master Constitutive Identity

For any self-adjoint positive-semidefinite compliance operator `S` (allowing `S = 0`!),
any stress set `K ⊆ Sym2`, and any witness triple `(r, q, h)` with
`e = S r + q` and `∀ t ∈ K, t : q ≤ h`, define the primal upper density
`U(r, h) := (1/2) (r : S r) + h`. Then for **every** `s ∈ K`:
```
U(r, h) + (1/2) (s : S s) - (s : e) = (1/2) ((r - s) : S (r - s)) + (h - s : q) ≥ 0.
```
-/

namespace UnifiedContinuum

open MeasureTheory Set

/-! ## 1. Self-Adjoint Positive-Semidefinite Compliance Operator (Allowing `S = 0`) -/

/-- A linear, self-adjoint, positive-semidefinite compliance operator on `Sym2`
(with respect to the physical Frobenius pairing `Sym2.frob`). Crucially allows `S = 0`
for rigid plasticity! -/
structure Compliance2D where
  apply : Sym2 → Sym2
  map_add : ∀ a b, apply (Sym2.add a b) = Sym2.add (apply a) (apply b)
  map_smul : ∀ c a, apply (Sym2.smul c a) = Sym2.smul c (apply a)
  symm : ∀ a b, Sym2.frob a (apply b) = Sym2.frob b (apply a)
  psd : ∀ a, 0 ≤ Sym2.frob a (apply a)

namespace Compliance2D

lemma map_zero (S : Compliance2D) : S.apply Sym2.zero = Sym2.zero := by
  have h := S.map_smul 0 Sym2.zero
  have hz : Sym2.smul 0 Sym2.zero = Sym2.zero := by ext <;> simp [Sym2.smul, Sym2.zero]
  rw [hz] at h
  rw [h]
  ext <;> simp [Sym2.smul, Sym2.zero]

lemma map_sub (S : Compliance2D) (a b : Sym2) :
    S.apply (Sym2.sub a b) = Sym2.sub (S.apply a) (S.apply b) := by
  have h1 : Sym2.sub a b = Sym2.add a (Sym2.smul (-1) b) := by
    ext <;> simp [Sym2.sub, Sym2.add, Sym2.smul] <;> ring
  have h2 : Sym2.sub (S.apply a) (S.apply b) = Sym2.add (S.apply a) (Sym2.smul (-1) (S.apply b)) := by
    ext <;> simp [Sym2.sub, Sym2.add, Sym2.smul] <;> ring
  rw [h1, S.map_add, S.map_smul, ← h2]

/-- Zero compliance `S = 0` for rigid plasticity. -/
def zero : Compliance2D where
  apply := fun _ => Sym2.zero
  map_add := fun _ _ => by ext <;> simp [Sym2.zero, Sym2.add]
  map_smul := fun _ _ => by ext <;> simp [Sym2.zero, Sym2.smul]
  symm := fun _ _ => by simp [Sym2.frob_zero_right]
  psd := fun _ => by simp [Sym2.frob_zero_right]

/-- Identity compliance `S = I` (`S s = s`), with `s : S s = s_xx² + s_yy² + 2 s_xy² ≥ 0`. -/
def id : Compliance2D where
  apply := fun s => s
  map_add := fun _ _ => rfl
  map_smul := fun _ _ => rfl
  symm := fun a b => Sym2.frob_comm a b
  psd := fun a => by
    unfold Sym2.frob
    nlinarith [sq_nonneg a.xx, sq_nonneg a.yy, sq_nonneg a.xy]

/-- Isotropic 2D plane-stress/plane-strain compliance `S s = α s + β (tr s) I` with `α ≥ 0, α + 2 β ≥ 0`. -/
def isotropic (α β : ℝ) (hα : 0 ≤ α) (hbulk : 0 ≤ α + 2 * β) : Compliance2D where
  apply := fun s =>
    ⟨α * s.xx + β * (s.xx + s.yy),
     α * s.yy + β * (s.xx + s.yy),
     α * s.xy⟩
  map_add := fun a b => by ext <;> simp [Sym2.add] <;> ring
  map_smul := fun c a => by ext <;> simp [Sym2.smul] <;> ring
  symm := fun a b => by unfold Sym2.frob; ring
  psd := fun a => by
    unfold Sym2.frob
    have hident :
        a.xx * (α * a.xx + β * (a.xx + a.yy)) +
        a.yy * (α * a.yy + β * (a.xx + a.yy)) +
        2 * a.xy * (α * a.xy) =
        α / 2 * (a.xx - a.yy) ^ 2 + (α + 2 * β) / 2 * (a.xx + a.yy) ^ 2 + 2 * α * a.xy ^ 2 := by
      ring
    rw [hident]
    positivity

end Compliance2D

/-! ## 2. The Unified Constitutive Law & Master Witness Identity -/

/-- A local continuum material law `(S, K)` at a point `x ∈ Ω`:
- `S`: self-adjoint PSD compliance (`S = 0` for rigid plasticity, `S > 0` for elasticity/masonry)
- `K`: admissible stress set containing `0` (convexity is not required by the abstract Fenchel–Young
  duality kernel and is proved per concrete `MaterialSpecRat` when verifying affine stress leaves). -/
structure MaterialLaw2D where
  S : Compliance2D
  K : Set Sym2
  zero_mem : Sym2.zero ∈ K

namespace MaterialLaw2D

/-- Pointwise dual complementary energy density `G(s) = ½ (s : S s)` (on `s ∈ K`). -/
noncomputable def dualDensity (M : MaterialLaw2D) (s : Sym2) : ℝ :=
  (1 / 2 : ℝ) * Sym2.frob s (M.S.apply s)

/-- Exact extended-real primal energy/dissipation density
`W(e) = sup_{t ∈ K} { t : e - ½ t : S t } ∈ [0, +∞]`. -/
noncomputable def primalDensityEReal (M : MaterialLaw2D) (e : Sym2) : EReal :=
  sSup { y : EReal | ∃ t ∈ M.K, y = ((Sym2.frob t e - M.dualDensity t : ℝ) : EReal) }

/-- Certified primal upper witness `(r, q, h)` at strain/strain-rate `e`:
`e = S r + q` and `∀ t ∈ K, t : q ≤ h`. -/
structure PrimalWitness (M : MaterialLaw2D) (e : Sym2) where
  r : Sym2
  q : Sym2
  h : ℝ
  decomp : e = Sym2.add (M.S.apply r) q
  support : ∀ t ∈ M.K, Sym2.frob t q ≤ h

/-- Primal upper density `U(r, h) = ½ (r : S r) + h` evaluated directly from the witness —
no conjugate evaluation, no maximizing stress, no eigenvalues, no `Real.sqrt`! -/
noncomputable def PrimalWitness.upperDensity {M : MaterialLaw2D} {e : Sym2} (w : M.PrimalWitness e) : ℝ :=
  M.dualDensity w.r + w.h

/-- **THE MASTER CONSTITUTIVE GAP IDENTITY (`unified_constitutive_gap_identity`):**
For ANY material law `M = (S, K)`, ANY primal witness `w = (r, q, h)` at `e`, and ANY `s ∈ K`:
```
U(r, h) + ½ (s : S s) - (s : e) = ½ ((r - s) : S (r - s)) + (h - s : q) ≥ 0.
```
Simultaneously unifies linear elasticity, rigid plasticity, and no-tension masonry! -/
theorem unified_constitutive_gap_identity {M : MaterialLaw2D} {e : Sym2}
    (w : M.PrimalWitness e) {s : Sym2} :
    w.upperDensity + M.dualDensity s - Sym2.frob s e =
      (1 / 2 : ℝ) * Sym2.frob (Sym2.sub w.r s) (M.S.apply (Sym2.sub w.r s)) +
      (w.h - Sym2.frob s w.q) := by
  rcases w with ⟨r, q, h, hdecomp, _⟩
  unfold PrimalWitness.upperDensity dualDensity
  simp only []
  rw [hdecomp, Sym2.frob_add_right, M.S.map_sub, Sym2.frob_sub_left,
      Sym2.frob_sub_right, Sym2.frob_sub_right, M.S.symm r s]
  ring

theorem unified_constitutive_gap_nonneg {M : MaterialLaw2D} {e : Sym2}
    (w : M.PrimalWitness e) {s : Sym2} (hs : s ∈ M.K) :
    0 ≤ w.upperDensity + M.dualDensity s - Sym2.frob s e := by
  rw [unified_constitutive_gap_identity w]
  have h1 : 0 ≤ (1 / 2 : ℝ) * Sym2.frob (Sym2.sub w.r s) (M.S.apply (Sym2.sub w.r s)) := by
    have := M.S.psd (Sym2.sub w.r s); linarith
  have h2 : 0 ≤ w.h - Sym2.frob s w.q := sub_nonneg.mpr (w.support s hs)
  linarith

/-- Every certified witness upper-bounds the exact extended-real conjugate density `W(e)`! -/
theorem primalDensityEReal_le_witness {M : MaterialLaw2D} {e : Sym2}
    (w : M.PrimalWitness e) :
    M.primalDensityEReal e ≤ (w.upperDensity : EReal) := by
  refine sSup_le ?_
  rintro _ ⟨t, ht, rfl⟩
  rw [EReal.coe_le_coe_iff]
  have h := unified_constitutive_gap_nonneg w ht
  linarith

/-- Pointwise Fenchel–Young lower bound for any `s ∈ K`: `s : e - ½ (s : S s) ≤ W(e)`. -/
theorem dual_le_primalDensityEReal (M : MaterialLaw2D) (e : Sym2) {s : Sym2} (hs : s ∈ M.K) :
    ((Sym2.frob s e - M.dualDensity s : ℝ) : EReal) ≤ M.primalDensityEReal e := by
  exact le_sSup ⟨s, hs, rfl⟩

/-- `0 ≤ W(e)` since `0 ∈ K`. -/
theorem zero_le_primalDensityEReal (M : MaterialLaw2D) (e : Sym2) :
    (0 : EReal) ≤ M.primalDensityEReal e := by
  have h := M.dual_le_primalDensityEReal e M.zero_mem
  have hz : Sym2.frob Sym2.zero e - M.dualDensity Sym2.zero = 0 := by
    unfold dualDensity
    rw [Sym2.frob_zero_left, Sym2.frob_zero_left]; ring
  simpa [hz] using h

end MaterialLaw2D

/-! ## 3. The Three Concrete Material Specializations -/

/-- **Instantiation 1: Linear Elasticity (`K = Set.univ`, `S = C⁻¹`).** -/
def elasticLaw (S : Compliance2D) : MaterialLaw2D where
  S := S
  K := Set.univ
  zero_mem := trivial

/-- For linear elasticity with inverse stiffness `C` (`S (C e) = e`), `r = C e, q = 0, h = 0`
is an exact primal witness whose slack is strictly the squared Prager–Synge stress residual! -/
def elasticWitness (S : Compliance2D) (e r : Sym2) (hinv : S.apply r = e) :
    (elasticLaw S).PrimalWitness e where
  r := r
  q := Sym2.zero
  h := 0
  decomp := by
    change e = Sym2.add (S.apply r) Sym2.zero
    rw [hinv]; ext <;> simp [Sym2.add, Sym2.zero]
  support := fun _ _ => by simp [Sym2.frob_zero_right]

/-- **Instantiation 2: Associated Rigid Plasticity (`S = 0`, arbitrary yield cone `K ∋ 0`).** -/
def plasticLaw (K : Set Sym2) (h0 : Sym2.zero ∈ K) : MaterialLaw2D where
  S := Compliance2D.zero
  K := K
  zero_mem := h0

/-- Axis-aligned box yield set `|s_xx| ≤ bx, |s_yy| ≤ by, |s_xy| ≤ bxy` (used in Specimen 1). -/
def boxYieldSet (bx by_ bxy : ℝ) : Set Sym2 :=
  { s | |s.xx| ≤ bx ∧ |s.yy| ≤ by_ ∧ |s.xy| ≤ bxy }

lemma zero_mem_boxYieldSet {bx by_ bxy : ℝ} (hx : 0 ≤ bx) (hy : 0 ≤ by_) (hxy : 0 ≤ bxy) :
    Sym2.zero ∈ boxYieldSet bx by_ bxy := by
  simp [boxYieldSet, Sym2.zero, hx, hy, hxy]

/-- Exact rational support witness for `boxYieldSet`: `h = bx |e_xx| + by |e_yy| + 2 bxy |e_xy|`. -/
def boxPlasticWitness {bx by_ bxy : ℝ} (hx : 0 ≤ bx) (hy : 0 ≤ by_) (hxy : 0 ≤ bxy)
    (e : Sym2) (h : ℝ) (hh : bx * |e.xx| + by_ * |e.yy| + 2 * bxy * |e.xy| ≤ h) :
    (plasticLaw (boxYieldSet bx by_ bxy) (zero_mem_boxYieldSet hx hy hxy)).PrimalWitness e where
  r := Sym2.zero
  q := e
  h := h
  decomp := by ext <;> simp [plasticLaw, Compliance2D.zero, Sym2.add, Sym2.zero]
  support := fun t ht => by
    rcases ht with ⟨htx, hty, htxy⟩
    have h1 : t.xx * e.xx ≤ bx * |e.xx| := by
      calc t.xx * e.xx ≤ |t.xx * e.xx| := le_abs_self _
        _ = |t.xx| * |e.xx| := abs_mul _ _
        _ ≤ bx * |e.xx| := mul_le_mul_of_nonneg_right htx (abs_nonneg _)
    have h2 : t.yy * e.yy ≤ by_ * |e.yy| := by
      calc t.yy * e.yy ≤ |t.yy * e.yy| := le_abs_self _
        _ = |t.yy| * |e.yy| := abs_mul _ _
        _ ≤ by_ * |e.yy| := mul_le_mul_of_nonneg_right hty (abs_nonneg _)
    have h3 : 2 * t.xy * e.xy ≤ 2 * bxy * |e.xy| := by
      have h3' : t.xy * e.xy ≤ bxy * |e.xy| := by
        calc t.xy * e.xy ≤ |t.xy * e.xy| := le_abs_self _
          _ = |t.xy| * |e.xy| := abs_mul _ _
          _ ≤ bxy * |e.xy| := mul_le_mul_of_nonneg_right htxy (abs_nonneg _)
      linarith
    unfold Sym2.frob; linarith

/-- **Instantiation 3: Nonlinear No-Tension Elastic Masonry (`K = {s ⪯ 0}`, `S > 0`).** -/
def isPSD2 (q : Sym2) : Prop :=
  0 ≤ q.xx ∧ 0 ≤ q.yy ∧ 0 ≤ q.xx * q.yy - q.xy ^ 2

def isNSD2 (s : Sym2) : Prop :=
  s.xx ≤ 0 ∧ s.yy ≤ 0 ∧ 0 ≤ s.xx * s.yy - s.xy ^ 2

/-- **Algebraic Zero-`sqrt` PSD/NSD Pairing Theorem (`frob_nsd_psd_nonpos`):**
For every 2×2 negative-semidefinite symmetric stress `s ⪯ 0` and every 2×2 positive-semidefinite
symmetric opening strain `q ⪰ 0`, `s : q ≤ 0` — proved purely by exact principal-minor algebra! -/
theorem frob_nsd_psd_nonpos {s q : Sym2} (hs : isNSD2 s) (hq : isPSD2 q) :
    Sym2.frob s q ≤ 0 := by
  rcases hs with ⟨hsx, hsy, hsdet⟩
  rcases hq with ⟨hqx, hqy, hqdet⟩
  let ax := -s.xx
  let ay := -s.yy
  let axy := -s.xy
  have hax : 0 ≤ ax := by linarith
  have hay : 0 ≤ ay := by linarith
  have hadet : 0 ≤ ax * ay - axy ^ 2 := by
    have : ax * ay - axy ^ 2 = s.xx * s.yy - s.xy ^ 2 := by
      dsimp only [ax, ay, axy]; ring
    linarith
  -- Goal: 0 ≤ ax * q.xx + ay * q.yy + 2 * axy * q.xy
  have hgoal : 0 ≤ ax * q.xx + ay * q.yy + 2 * axy * q.xy := by
    by_cases hax0 : ax = 0
    · have haxy0 : axy = 0 := by nlinarith
      rw [hax0, haxy0]; nlinarith
    · by_cases hqx0 : q.xx = 0
      · have hqxy0 : q.xy = 0 := by nlinarith
        rw [hqx0, hqxy0]; nlinarith
      · have hprod_pos : 0 < ax * q.xx := mul_pos (lt_of_le_of_ne hax (Ne.symm hax0))
          (lt_of_le_of_ne hqx (Ne.symm hqx0))
        have hident :
            (ax * q.xx) * (ax * q.xx + ay * q.yy + 2 * axy * q.xy) =
              (ax * q.xx + axy * q.xy) ^ 2 +
              (ax * ay - axy ^ 2) * (q.xx * q.yy) +
              axy ^ 2 * (q.xx * q.yy - q.xy ^ 2) := by ring
        have hrhs : 0 ≤ (ax * q.xx + axy * q.xy) ^ 2 +
            (ax * ay - axy ^ 2) * (q.xx * q.yy) +
            axy ^ 2 * (q.xx * q.yy - q.xy ^ 2) := by
          have t1 : 0 ≤ (ax * q.xx + axy * q.xy) ^ 2 := sq_nonneg _
          have t2 : 0 ≤ (ax * ay - axy ^ 2) * (q.xx * q.yy) := mul_nonneg hadet (mul_nonneg hqx hqy)
          have t3 : 0 ≤ axy ^ 2 * (q.xx * q.yy - q.xy ^ 2) := mul_nonneg (sq_nonneg _) hqdet
          linarith
        nlinarith
  have heq : Sym2.frob s q = -(ax * q.xx + ay * q.yy + 2 * axy * q.xy) := by
    unfold Sym2.frob; simp [ax, ay, axy]; ring
  linarith

lemma zero_isNSD2 : isNSD2 Sym2.zero := by
  simp [isNSD2, Sym2.zero]

/-- Convexity of the 2D negative-semidefinite masonry cone `{s | isNSD2 s}` (zero `Real.sqrt`!). -/
theorem isNSD2_convex {s1 s2 : Sym2} (h1 : isNSD2 s1) (h2 : isNSD2 s2)
    {a b : ℝ} (ha : 0 ≤ a) (hb : 0 ≤ b) :
    isNSD2 (Sym2.add (Sym2.smul a s1) (Sym2.smul b s2)) := by
  rcases h1 with ⟨hx1, hy1, hd1⟩
  rcases h2 with ⟨hx2, hy2, hd2⟩
  refine ⟨?_, ?_, ?_⟩
  · simp [Sym2.add, Sym2.smul]; nlinarith
  · simp [Sym2.add, Sym2.smul]; nlinarith
  · simp only [Sym2.add, Sym2.smul]
    -- Show a*b*(s1.xx*s2.yy + s2.xx*s1.yy - 2*s1.xy*s2.xy) ≥ 0 via Cauchy-Schwarz on NSD!
    have hcross : 0 ≤ s1.xx * s2.yy + s2.xx * s1.yy - 2 * s1.xy * s2.xy := by
      -- Notice (-s1) is PSD and adj(-s2) = (-s2.yy, -s2.xx, s2.xy) is PSD!
      have hq : isPSD2 ⟨-s2.yy, -s2.xx, s2.xy⟩ := ⟨by linarith, by linarith, by nlinarith⟩
      have hpair := frob_nsd_psd_nonpos ⟨hx1, hy1, hd1⟩ hq
      unfold Sym2.frob at hpair; linarith
    have hexp :
        (a * s1.xx + b * s2.xx) * (a * s1.yy + b * s2.yy) - (a * s1.xy + b * s2.xy) ^ 2 =
        a ^ 2 * (s1.xx * s1.yy - s1.xy ^ 2) +
        b ^ 2 * (s2.xx * s2.yy - s2.xy ^ 2) +
        a * b * (s1.xx * s2.yy + s2.xx * s1.yy - 2 * s1.xy * s2.xy) := by ring
    rw [hexp]
    have t1 : 0 ≤ a ^ 2 * (s1.xx * s1.yy - s1.xy ^ 2) := mul_nonneg (sq_nonneg _) hd1
    have t2 : 0 ≤ b ^ 2 * (s2.xx * s2.yy - s2.xy ^ 2) := mul_nonneg (sq_nonneg _) hd2
    have t3 : 0 ≤ a * b * (s1.xx * s2.yy + s2.xx * s1.yy - 2 * s1.xy * s2.xy) :=
      mul_nonneg (mul_nonneg ha hb) hcross
    linarith

/-- No-tension elastic masonry material law `(S, {s ⪯ 0})`. -/
def noTensionMasonryLaw (S : Compliance2D) : MaterialLaw2D where
  S := S
  K := { s | isNSD2 s }
  zero_mem := zero_isNSD2

/-- Certified no-tension masonry primal witness: any PSD opening strain `q ⪰ 0` and elastic stress `r`
with `e = S r + q` and `h = 0`! Works with exact rationals even when principal crack axes are irrational! -/
def noTensionMasonryWitness (S : Compliance2D) (e r q : Sym2)
    (hdecomp : e = Sym2.add (S.apply r) q) (hq : isPSD2 q) :
    (noTensionMasonryLaw S).PrimalWitness e where
  r := r
  q := q
  h := 0
  decomp := hdecomp
  support := fun _ hs => frob_nsd_psd_nonpos hs hq

/-- **Zero-Gap No-Tension Constitutive Law (`no_tension_zero_gap_constitutive`):**
When the masonry constitutive gap vanishes at a positive-definite compliance `S`, the certificate
proves all four small-strain normal no-tension constitutive equations simultaneously:
`s ⪯ 0`, `q ⪰ 0`, `e = S s + q`, and complementarity `s : q = 0`! -/
theorem no_tension_zero_gap_constitutive {S : Compliance2D}
    (hpd : ∀ a, Sym2.frob a (S.apply a) = 0 → a = Sym2.zero)
    {e r q s : Sym2} (hdecomp : e = Sym2.add (S.apply r) q)
    (hq : isPSD2 q) (hs : isNSD2 s)
    (hzero : (noTensionMasonryWitness S e r q hdecomp hq).upperDensity +
      (noTensionMasonryLaw S).dualDensity s - Sym2.frob s e = 0) :
    r = s ∧ e = Sym2.add (S.apply s) q ∧ isNSD2 s ∧ isPSD2 q ∧ Sym2.frob s q = 0 := by
  have hid := MaterialLaw2D.unified_constitutive_gap_identity
    (noTensionMasonryWitness S e r q hdecomp hq) (s := s)
  rw [hzero] at hid
  have h1 : 0 ≤ (1 / 2 : ℝ) * Sym2.frob (Sym2.sub r s) (S.apply (Sym2.sub r s)) := by
    have := S.psd (Sym2.sub r s); linarith
  have h2 : 0 ≤ -Sym2.frob s q := by
    have := frob_nsd_psd_nonpos hs hq; linarith
  simp only [noTensionMasonryWitness, noTensionMasonryLaw, zero_sub] at hid
  have hq0 : Sym2.frob s q = 0 := by linarith
  have hr_psd0 : Sym2.frob (Sym2.sub r s) (S.apply (Sym2.sub r s)) = 0 := by linarith
  have hsub0 : Sym2.sub r s = Sym2.zero := hpd _ hr_psd0
  have hrs : r = s := by
    ext
    · have := congrArg Sym2.xx hsub0; simp [Sym2.sub, Sym2.zero] at this; linarith
    · have := congrArg Sym2.yy hsub0; simp [Sym2.sub, Sym2.zero] at this; linarith
    · have := congrArg Sym2.xy hsub0; simp [Sym2.sub, Sym2.zero] at this; linarith
  exact ⟨hrs, hrs ▸ hdecomp, hs, hq, hq0⟩

/-! ## 4. Global Continuum Variational Duality Theorems (Heterogeneous Energy & Unrestricted Limit Capacity) -/

/-- **Unified Heterogeneous Continuum Energy Lower Bound (`unified_continuum_energy_bracket`):**
Over ANY physical domain `Ω ⊂ ℝ²` with spatially varying material law `M : ℝ × ℝ → MaterialLaw2D`
(so linear elasticity and no-tension masonry can coexist in different cells of the SAME body),
suppose `s` is statically admissible (`s x ∈ (M x).K` a.e. on `Ω`, and
`∫_Ω s : ε_w = L_w + D_bdry` for a competitor strain `ε_w` with prescribed-Dirichlet boundary term
`D_bdry`). Then for every finite integrable pointwise upper bound `W_w(x) ≥ W(ε_w(x))` a.e. on `Ω`:
```
D(s) := D_bdry - ∫_Ω ½ (s : S s) ≤ ∫_Ω W_w - L_w.
```
Combined with an admissible primal witness `v` (via `primalDensityEReal_le_witness`) and the
gap identity `unified_continuum_gap_integral`, this yields a two-sided continuum energy bracket. -/
theorem unified_continuum_energy_bracket
    (Ω : Set (ℝ × ℝ))
    (M : ℝ × ℝ → MaterialLaw2D)
    (s : ℝ × ℝ → Sym2)
    (hs_mem : ∀ᵐ x ∂(volume.restrict Ω), s x ∈ (M x).K)
    (hs_dual_int : IntegrableOn (fun x => (M x).dualDensity (s x)) Ω volume)
    (D_bdry : ℝ)
    -- Lower bound for EVERY competitor `w` with strain `ε_w`, load `L_w`, and exact finite potential density `W_w`:
    (ε_w : ℝ × ℝ → Sym2) (W_w : ℝ × ℝ → ℝ) (L_w : ℝ)
    (hvw_w : (∫ x in Ω, Sym2.frob (s x) (ε_w x)) = L_w + D_bdry)
    (hW_exact : ∀ᵐ x ∂(volume.restrict Ω), (M x).primalDensityEReal (ε_w x) ≤ (W_w x : EReal))
    (hW_int : IntegrableOn W_w Ω volume)
    (hpair_int : IntegrableOn (fun x => Sym2.frob (s x) (ε_w x)) Ω volume) :
    D_bdry - (∫ x in Ω, (M x).dualDensity (s x)) ≤ (∫ x in Ω, W_w x) - L_w := by
  have hW_ge : ∀ᵐ x ∂(volume.restrict Ω),
      Sym2.frob (s x) (ε_w x) - (M x).dualDensity (s x) ≤ W_w x := by
    filter_upwards [hs_mem, hW_exact] with x hxs hxW
    have h1 := (M x).dual_le_primalDensityEReal (ε_w x) hxs
    exact EReal.coe_le_coe_iff.mp (h1.trans hxW)
  have hint_sub : IntegrableOn (fun x => Sym2.frob (s x) (ε_w x) - (M x).dualDensity (s x)) Ω volume :=
    hpair_int.sub hs_dual_int
  have hmono : (∫ x in Ω, (Sym2.frob (s x) (ε_w x) - (M x).dualDensity (s x))) ≤ ∫ x in Ω, W_w x :=
    integral_mono_ae hint_sub hW_int hW_ge
  rw [integral_sub hpair_int hs_dual_int, hvw_w] at hmono
  linarith

/-- **Exact Integrated Constitutive Gap Identity (`unified_continuum_gap_integral`):**
Directly decomposes `P_U(v) - D(s)` as the Bochner integral of the pointwise squared compliance
residual plus plastic/masonry complementarity slack! -/
theorem unified_continuum_gap_integral
    (Ω : Set (ℝ × ℝ))
    (M : ℝ × ℝ → MaterialLaw2D)
    (s : ℝ × ℝ → Sym2)
    (ε_v : ℝ × ℝ → Sym2)
    (w_v : ∀ x, (M x).PrimalWitness (ε_v x))
    (L_v D_bdry : ℝ)
    (hvw_v : (∫ x in Ω, Sym2.frob (s x) (ε_v x)) = L_v + D_bdry)
    (hU_int : IntegrableOn (fun x => (w_v x).upperDensity) Ω volume)
    (hD_int : IntegrableOn (fun x => (M x).dualDensity (s x)) Ω volume)
    (hpair_int : IntegrableOn (fun x => Sym2.frob (s x) (ε_v x)) Ω volume) :
    ((∫ x in Ω, (w_v x).upperDensity) - L_v) - (D_bdry - (∫ x in Ω, (M x).dualDensity (s x))) =
      ∫ x in Ω,
        ((1 / 2 : ℝ) * Sym2.frob (Sym2.sub (w_v x).r (s x)) ((M x).S.apply (Sym2.sub (w_v x).r (s x))) +
         ((w_v x).h - Sym2.frob (s x) (w_v x).q)) := by
  have h1 : ((∫ x in Ω, (w_v x).upperDensity) - L_v) - (D_bdry - (∫ x in Ω, (M x).dualDensity (s x))) =
      (∫ x in Ω, (w_v x).upperDensity) + (∫ x in Ω, (M x).dualDensity (s x)) -
      (∫ x in Ω, Sym2.frob (s x) (ε_v x)) := by linarith [hvw_v]
  have hsum_int : IntegrableOn (fun x => (w_v x).upperDensity + (M x).dualDensity (s x)) Ω volume :=
    hU_int.add hD_int
  rw [h1, ← integral_add hU_int hD_int, ← integral_sub hsum_int hpair_int]
  refine integral_congr_ae (Filter.Eventually.of_forall fun x => ?_)
  exact MaterialLaw2D.unified_constitutive_gap_identity (w_v x)

/-- **Two-Sided Unrestricted-Continuum Limit Capacity Theorem (`unrestricted_continuum_limit_capacity`):**
Defines the mesh-independent continuum equilibrium capacity
`λ_eq = sSup { λ : ℝ | ∃ s, s(x) ∈ K(x) a.e. on Ω ∧ StaticEquil λ s }`
quantifying over **ALL** admissible continuum stress fields `s : ℝ × ℝ → Sym2` on `Ω`!

- Any statically admissible continuum stress `s_cert` at `λ_L` proves `λ_L ∈ F`, hence `λ_L ≤ sSup F`.
- Any kinematic velocity `v` with positive live work `L1 > 0` and certified support density `h(x)`
  proves `∀ λ ∈ F, λ ≤ (∫_Ω h - L0) / L1`, hence `sSup F ≤ λ_U`!
- Together, ONE finite pair of witnesses proves BOTH nonemptiness & boundedness above of `F` and
  the exact two-sided real continuum bracket `λ_L ≤ sSup F ≤ λ_U`! -/
theorem unrestricted_continuum_limit_capacity
    (Ω : Set (ℝ × ℝ))
    (K : ℝ × ℝ → Set Sym2)
    (StaticEquil : ℝ → (ℝ × ℝ → Sym2) → Prop)
    (F : Set ℝ)
    (hF_def : F = { lam : ℝ | ∃ s : ℝ × ℝ → Sym2,
      (∀ᵐ x ∂(volume.restrict Ω), s x ∈ K x) ∧ StaticEquil lam s })
    -- Static witness at `lam_L`:
    (lam_L : ℝ) (s_cert : ℝ × ℝ → Sym2)
    (hs_mem : ∀ᵐ x ∂(volume.restrict Ω), s_cert x ∈ K x)
    (hs_eq : StaticEquil lam_L s_cert)
    -- Kinematic witness with strain rate `ε_v`, support upper density `h_v`, dead work `L0`, live work `L1 > 0`:
    (ε_v : ℝ × ℝ → Sym2) (h_v : ℝ × ℝ → ℝ) (L0 L1 : ℝ)
    (hL1_pos : 0 < L1)
    (hh_int : IntegrableOn h_v Ω volume)
    (h_supp : ∀ x, ∀ t ∈ K x, Sym2.frob t (ε_v x) ≤ h_v x)
    (h_vw_all : ∀ lam s, StaticEquil lam s →
      IntegrableOn (fun x => Sym2.frob (s x) (ε_v x)) Ω volume ∧
      (∫ x in Ω, Sym2.frob (s x) (ε_v x)) = L0 + lam * L1) :
    lam_L ≤ sSup F ∧ sSup F ≤ ((∫ x in Ω, h_v x) - L0) / L1 := by
  have hmem_L : lam_L ∈ F := by rw [hF_def]; exact ⟨s_cert, hs_mem, hs_eq⟩
  have hne : F.Nonempty := ⟨lam_L, hmem_L⟩
  have hub : ∀ lam ∈ F, lam ≤ ((∫ x in Ω, h_v x) - L0) / L1 := by
    intro lam hlam
    rw [hF_def] at hlam
    rcases hlam with ⟨s, hsK, hsEq⟩
    rcases h_vw_all lam s hsEq with ⟨hint_s, hvw_s⟩
    have hae : ∀ᵐ x ∂(volume.restrict Ω), Sym2.frob (s x) (ε_v x) ≤ h_v x :=
      hsK.mono fun x hx => h_supp x (s x) hx
    have hmono : (∫ x in Ω, Sym2.frob (s x) (ε_v x)) ≤ ∫ x in Ω, h_v x :=
      integral_mono_ae hint_s hh_int hae
    rw [hvw_s] at hmono
    exact (le_div_iff₀ hL1_pos).2 (by linarith)
  have hbdd : BddAbove F := ⟨((∫ x in Ω, h_v x) - L0) / L1, hub⟩
  exact ⟨le_csSup hbdd hmem_L, csSup_le hne hub⟩

/-- **Linear Elasticity Abstract Prager–Synge Orthogonality Identity (`elastic_exact_error_sum_identity`):**
Given any fields `r, s, s_star` satisfying the `S`-orthogonality hypothesis
`∫_Ω (s - s_star) : S (r - s_star) = 0` and integrability of the three quadratic terms,
`∫_Ω (r - s) : S (r - s) = ∫_Ω (r - s_star) : S (r - s_star) + ∫_Ω (s - s_star) : S (s - s_star)`. -/
theorem elastic_exact_error_sum_identity
    (Ω : Set (ℝ × ℝ))
    (S : ℝ × ℝ → Compliance2D)
    (r s s_star : ℝ × ℝ → Sym2)
    -- Orthogonality from virtual work: `∫_Ω (s - s_*) : S (r - s_*) = 0`!
    (horth : (∫ x in Ω, Sym2.frob (Sym2.sub (s x) (s_star x)) ((S x).apply (Sym2.sub (r x) (s_star x)))) = 0)
    (h1_int : IntegrableOn (fun x => Sym2.frob (Sym2.sub (r x) (s_star x)) ((S x).apply (Sym2.sub (r x) (s_star x)))) Ω volume)
    (h2_int : IntegrableOn (fun x => Sym2.frob (Sym2.sub (s x) (s_star x)) ((S x).apply (Sym2.sub (s x) (s_star x)))) Ω volume)
    (hcross_int : IntegrableOn (fun x => Sym2.frob (Sym2.sub (s x) (s_star x)) ((S x).apply (Sym2.sub (r x) (s_star x)))) Ω volume) :
    (∫ x in Ω, Sym2.frob (Sym2.sub (r x) (s x)) ((S x).apply (Sym2.sub (r x) (s x)))) =
      (∫ x in Ω, Sym2.frob (Sym2.sub (r x) (s_star x)) ((S x).apply (Sym2.sub (r x) (s_star x)))) +
      (∫ x in Ω, Sym2.frob (Sym2.sub (s x) (s_star x)) ((S x).apply (Sym2.sub (s x) (s_star x)))) := by
  have hpt : ∀ x,
      Sym2.frob (Sym2.sub (r x) (s x)) ((S x).apply (Sym2.sub (r x) (s x))) =
      Sym2.frob (Sym2.sub (r x) (s_star x)) ((S x).apply (Sym2.sub (r x) (s_star x))) +
      Sym2.frob (Sym2.sub (s x) (s_star x)) ((S x).apply (Sym2.sub (s x) (s_star x))) -
      2 * Sym2.frob (Sym2.sub (s x) (s_star x)) ((S x).apply (Sym2.sub (r x) (s_star x))) := by
    intro x
    have hdecomp : Sym2.sub (r x) (s x) =
        Sym2.sub (Sym2.sub (r x) (s_star x)) (Sym2.sub (s x) (s_star x)) := by
      ext <;> simp [Sym2.sub]
    rw [hdecomp, (S x).map_sub, Sym2.frob_sub_left, Sym2.frob_sub_right, Sym2.frob_sub_right,
      (S x).symm (Sym2.sub (r x) (s_star x)) (Sym2.sub (s x) (s_star x))]
    ring
  simp_rw [hpt]
  have h12 : IntegrableOn (fun x =>
      Sym2.frob (Sym2.sub (r x) (s_star x)) ((S x).apply (Sym2.sub (r x) (s_star x))) +
      Sym2.frob (Sym2.sub (s x) (s_star x)) ((S x).apply (Sym2.sub (s x) (s_star x)))) Ω volume :=
    h1_int.add h2_int
  have h2c : IntegrableOn (fun x =>
      2 * Sym2.frob (Sym2.sub (s x) (s_star x)) ((S x).apply (Sym2.sub (r x) (s_star x)))) Ω volume :=
    hcross_int.const_mul 2
  rw [integral_sub h12 h2c, integral_add h1_int h2_int, integral_const_mul, horth]
  simp only [mul_zero, sub_zero]

end UnifiedContinuum
