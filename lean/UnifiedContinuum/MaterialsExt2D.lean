import UnifiedContinuum.ConstitutiveKernel
import UnifiedContinuum.AffineMaterials2D

/-!
# Extended Unified Constitutive Library (`MaterialsExt2D`)

Extends the `MaterialLaw2D` constitutive kernel with zero-`Real.sqrt` exact-`ℚ` membership,
convexity, and primal support-witness checkers for **seven** continuum material laws under ONE
unified `MeshMatSpecRat` type:

1. **`elastic α β`** — Isotropic 2D linear elasticity (`S s = α s + β (tr s) I`, `K = univ`).
2. **`plasticBox bx by_ bxy`** — Axis-aligned rigid plasticity (`S = 0`, box yield).
3. **`noTensionElastic α β`** — Elastic no-tension masonry (`S = iso α β`, `K = {s ⪯ 0}`).
4. **`noTensionRigid`** — **Heyman rigid no-tension masonry** (`S = 0`, `K = {s ⪯ 0}`),
   directly enabling two-sided continuum limit analysis for masonry arches!
5. **`vonMisesPlaneStress sy`** — 2D plane-stress von Mises plasticity (`S = 0`,
   `s_xx² - s_xx s_yy + s_yy² + 3 s_xy² ≤ sy²`) with exact zero-`sqrt` Lagrange support bound.
6. **`vonMisesPlaneStrain k`** — 2D plane-strain von Mises / Tresca plasticity (`S = 0`,
   `(s_xx - s_yy)² + 4 s_xy² ≤ 4 k²`, Prandtl punch & metal limit analysis) with incompressible
   zero-`sqrt` support bound.
7. **`mohrCoulomb cCos sinPhi`** — 2D plane-strain Mohr–Coulomb geomechanics/concrete plasticity
   (`S = 0`, `(s_xx - s_yy)²/4 + s_xy² ≤ (cCos - (s_xx + s_yy)/2 * sinPhi)²`) with exact
   associative dilatancy zero-`sqrt` support bound.

All 5 rigid-plastic / Heyman laws have `S = 0` (`isLimitLaw = true`), so `checkMeshLimit`
handles box plasticity, von Mises (plane stress & plane strain), Mohr–Coulomb, AND Heyman
rigid no-tension masonry through a single soundness theorem!
-/

namespace UnifiedContinuum

open MeasureTheory Set

/-! ## 1. Real Yield Sets & Exact Algebraic Convexity / Support Lemmas (Zero `Real.sqrt`) -/

/-- Plane-stress von Mises quadratic form `s_xx² - s_xx s_yy + s_yy² + 3 s_xy²`. -/
def vmPlaneStressQ (s : Sym2) : ℝ :=
  s.xx ^ 2 - s.xx * s.yy + s.yy ^ 2 + 3 * s.xy ^ 2

lemma vmPlaneStressQ_nonneg (s : Sym2) : 0 ≤ vmPlaneStressQ s := by
  unfold vmPlaneStressQ
  have h : s.xx ^ 2 - s.xx * s.yy + s.yy ^ 2 + 3 * s.xy ^ 2 =
      (1 / 4 : ℝ) * (s.xx + s.yy) ^ 2 + (3 / 4 : ℝ) * (s.xx - s.yy) ^ 2 + 3 * s.xy ^ 2 := by ring
  rw [h]; positivity

/-- Plane-stress von Mises yield set `{s | s_xx² - s_xx s_yy + s_yy² + 3 s_xy² ≤ sy²}`. -/
def vonMisesPlaneStressSet (sy : ℝ) : Set Sym2 :=
  { s | vmPlaneStressQ s ≤ sy ^ 2 }

lemma zero_mem_vonMisesPlaneStressSet (sy : ℝ) : Sym2.zero ∈ vonMisesPlaneStressSet sy := by
  show vmPlaneStressQ Sym2.zero ≤ sy ^ 2
  unfold vmPlaneStressQ Sym2.zero
  simp only [ne_eq, OfNat.ofNat_ne_zero, not_false_eq_true, zero_pow, mul_zero, sub_self, add_zero]
  exact sq_nonneg sy

lemma vonMisesPlaneStressSet_convex (sy : ℝ) {a b : Sym2}
    (ha : a ∈ vonMisesPlaneStressSet sy) (hb : b ∈ vonMisesPlaneStressSet sy)
    {t : ℝ} (ht0 : 0 ≤ t) (ht1 : t ≤ 1) :
    Sym2.add (Sym2.smul (1 - t) a) (Sym2.smul t b) ∈ vonMisesPlaneStressSet sy := by
  show vmPlaneStressQ (Sym2.add (Sym2.smul (1 - t) a) (Sym2.smul t b)) ≤ sy ^ 2
  have hident :
      (1 - t) * vmPlaneStressQ a + t * vmPlaneStressQ b -
        vmPlaneStressQ (Sym2.add (Sym2.smul (1 - t) a) (Sym2.smul t b)) =
      t * (1 - t) * vmPlaneStressQ (Sym2.sub a b) := by
    unfold vmPlaneStressQ Sym2.add Sym2.smul Sym2.sub; ring
  have hnn : 0 ≤ t * (1 - t) * vmPlaneStressQ (Sym2.sub a b) :=
    mul_nonneg (mul_nonneg ht0 (by linarith)) (vmPlaneStressQ_nonneg _)
  have ha' : vmPlaneStressQ a ≤ sy ^ 2 := ha
  have hb' : vmPlaneStressQ b ≤ sy ^ 2 := hb
  nlinarith

/-- Exact zero-`sqrt` Cauchy–Schwarz support bound for plane-stress von Mises! -/
theorem vonMisesPlaneStress_support {sy : ℝ} {t q : Sym2} {h : ℝ}
    (ht : t ∈ vonMisesPlaneStressSet sy) (hh : 0 ≤ h)
    (hbound : 4 * sy ^ 2 * (q.xx ^ 2 + q.xx * q.yy + q.yy ^ 2 + q.xy ^ 2) ≤ 3 * h ^ 2) :
    Sym2.frob t q ≤ h := by
  have hlag :
      4 * vmPlaneStressQ t * (q.xx ^ 2 + q.xx * q.yy + q.yy ^ 2 + q.xy ^ 2) -
        3 * (Sym2.frob t q) ^ 2 =
      ((t.xx + t.yy) / 2 * (q.xx - q.yy) - 3 * ((t.xx - t.yy) / 2) * (q.xx + q.yy)) ^ 2 +
      ((t.xx + t.yy) / 2 * (2 * q.xy) - 3 * t.xy * (q.xx + q.yy)) ^ 2 +
      3 * ((t.xx - t.yy) / 2 * (2 * q.xy) - t.xy * (q.xx - q.yy)) ^ 2 := by
    unfold vmPlaneStressQ Sym2.frob; ring
  have hqnn : 0 ≤ q.xx ^ 2 + q.xx * q.yy + q.yy ^ 2 + q.xy ^ 2 := by
    have : q.xx ^ 2 + q.xx * q.yy + q.yy ^ 2 + q.xy ^ 2 =
        (3 / 4 : ℝ) * q.xx ^ 2 + (q.yy + q.xx / 2) ^ 2 + q.xy ^ 2 := by ring
    rw [this]; positivity
  have hsq1 : 3 * (Sym2.frob t q) ^ 2 ≤
      4 * vmPlaneStressQ t * (q.xx ^ 2 + q.xx * q.yy + q.yy ^ 2 + q.xy ^ 2) := by
    nlinarith [sq_nonneg ((t.xx + t.yy) / 2 * (q.xx - q.yy) - 3 * ((t.xx - t.yy) / 2) * (q.xx + q.yy)),
               sq_nonneg ((t.xx + t.yy) / 2 * (2 * q.xy) - 3 * t.xy * (q.xx + q.yy)),
               sq_nonneg ((t.xx - t.yy) / 2 * (2 * q.xy) - t.xy * (q.xx - q.yy))]
  have ht' : vmPlaneStressQ t ≤ sy ^ 2 := ht
  have hsq2 : (Sym2.frob t q) ^ 2 ≤ h ^ 2 := by nlinarith
  nlinarith [sq_nonneg (h - Sym2.frob t q)]

/-- Plane-strain von Mises / Tresca quadratic form `(s_xx - s_yy)² + 4 s_xy²`. -/
def vmPlaneStrainQ (s : Sym2) : ℝ :=
  (s.xx - s.yy) ^ 2 + 4 * s.xy ^ 2

lemma vmPlaneStrainQ_nonneg (s : Sym2) : 0 ≤ vmPlaneStrainQ s := by
  unfold vmPlaneStrainQ; positivity

/-- Plane-strain von Mises yield set `{s | (s_xx - s_yy)² + 4 s_xy² ≤ 4 k²}`. -/
def vonMisesPlaneStrainSet (k : ℝ) : Set Sym2 :=
  { s | vmPlaneStrainQ s ≤ 4 * k ^ 2 }

lemma zero_mem_vonMisesPlaneStrainSet (k : ℝ) : Sym2.zero ∈ vonMisesPlaneStrainSet k := by
  show vmPlaneStrainQ Sym2.zero ≤ 4 * k ^ 2
  unfold vmPlaneStrainQ Sym2.zero; simp; positivity

lemma vonMisesPlaneStrainSet_convex (k : ℝ) {a b : Sym2}
    (ha : a ∈ vonMisesPlaneStrainSet k) (hb : b ∈ vonMisesPlaneStrainSet k)
    {t : ℝ} (ht0 : 0 ≤ t) (ht1 : t ≤ 1) :
    Sym2.add (Sym2.smul (1 - t) a) (Sym2.smul t b) ∈ vonMisesPlaneStrainSet k := by
  show vmPlaneStrainQ (Sym2.add (Sym2.smul (1 - t) a) (Sym2.smul t b)) ≤ 4 * k ^ 2
  have hident :
      (1 - t) * vmPlaneStrainQ a + t * vmPlaneStrainQ b -
        vmPlaneStrainQ (Sym2.add (Sym2.smul (1 - t) a) (Sym2.smul t b)) =
      t * (1 - t) * vmPlaneStrainQ (Sym2.sub a b) := by
    unfold vmPlaneStrainQ Sym2.add Sym2.smul Sym2.sub; ring
  have hnn : 0 ≤ t * (1 - t) * vmPlaneStrainQ (Sym2.sub a b) :=
    mul_nonneg (mul_nonneg ht0 (by linarith)) (vmPlaneStrainQ_nonneg _)
  have ha' : vmPlaneStrainQ a ≤ 4 * k ^ 2 := ha
  have hb' : vmPlaneStrainQ b ≤ 4 * k ^ 2 := hb
  nlinarith

/-- Exact zero-`sqrt` incompressible support bound for plane-strain von Mises (`q_xx + q_yy = 0`)! -/
theorem vonMisesPlaneStrain_support {k : ℝ} {t q : Sym2} {h : ℝ}
    (ht : t ∈ vonMisesPlaneStrainSet k) (hh : 0 ≤ h)
    (hincomp : q.xx + q.yy = 0)
    (hbound : 4 * k ^ 2 * (q.xx ^ 2 + q.xy ^ 2) ≤ h ^ 2) :
    Sym2.frob t q ≤ h := by
  have hqyy : q.yy = -q.xx := by linarith
  have hfrob : Sym2.frob t q = (t.xx - t.yy) * q.xx + 2 * t.xy * q.xy := by
    unfold Sym2.frob; rw [hqyy]; ring
  have hlag :
      vmPlaneStrainQ t * (q.xx ^ 2 + q.xy ^ 2) - (Sym2.frob t q) ^ 2 =
      ((t.xx - t.yy) * q.xy - 2 * t.xy * q.xx) ^ 2 := by
    rw [hfrob]; unfold vmPlaneStrainQ; ring
  have hqnn : 0 ≤ q.xx ^ 2 + q.xy ^ 2 := by positivity
  have ht' : vmPlaneStrainQ t ≤ 4 * k ^ 2 := ht
  have hsq : (Sym2.frob t q) ^ 2 ≤ h ^ 2 := by
    nlinarith [sq_nonneg ((t.xx - t.yy) * q.xy - 2 * t.xy * q.xx)]
  nlinarith [sq_nonneg (h - Sym2.frob t q)]

/-- 2D plane-strain Mohr–Coulomb yield set (tension-positive, parameterized by `cCos = c cos φ ≥ 0`
and `sinPhi = sin φ ∈ [0, 1)`):
`0 ≤ 2 * cCos - (s_xx + s_yy) * sinPhi` AND
`(s_xx - s_yy)² + 4 s_xy² ≤ (2 * cCos - (s_xx + s_yy) * sinPhi)²`.
Notice `sinPhi = 0` recovers exact Tresca / plane-strain von Mises with `k = cCos`! -/
def mohrCoulombSet (cCos sinPhi : ℝ) : Set Sym2 :=
  { s | 0 ≤ 2 * cCos - (s.xx + s.yy) * sinPhi ∧
        vmPlaneStrainQ s ≤ (2 * cCos - (s.xx + s.yy) * sinPhi) ^ 2 }

lemma zero_mem_mohrCoulombSet {cCos sinPhi : ℝ} (hc : 0 ≤ cCos) :
    Sym2.zero ∈ mohrCoulombSet cCos sinPhi := by
  refine ⟨?_, ?_⟩
  · simp [Sym2.zero]; linarith
  · unfold vmPlaneStrainQ Sym2.zero; simp; positivity

lemma mohrCoulombSet_convex {cCos sinPhi : ℝ} {a b : Sym2}
    (ha : a ∈ mohrCoulombSet cCos sinPhi) (hb : b ∈ mohrCoulombSet cCos sinPhi)
    {t : ℝ} (ht0 : 0 ≤ t) (ht1 : t ≤ 1) :
    Sym2.add (Sym2.smul (1 - t) a) (Sym2.smul t b) ∈ mohrCoulombSet cCos sinPhi := by
  let ra : ℝ := 2 * cCos - (a.xx + a.yy) * sinPhi
  let rb : ℝ := 2 * cCos - (b.xx + b.yy) * sinPhi
  have hra : 0 ≤ ra := ha.1
  have hrb : 0 ≤ rb := hb.1
  have hQa : vmPlaneStrainQ a ≤ ra ^ 2 := ha.2
  have hQb : vmPlaneStrainQ b ≤ rb ^ 2 := hb.2
  have hr_comb : 2 * cCos -
      ((Sym2.add (Sym2.smul (1 - t) a) (Sym2.smul t b)).xx +
       (Sym2.add (Sym2.smul (1 - t) a) (Sym2.smul t b)).yy) * sinPhi =
      (1 - t) * ra + t * rb := by
    dsimp only [ra, rb]; simp [Sym2.add, Sym2.smul]; ring
  refine ⟨by rw [hr_comb]; nlinarith, ?_⟩
  rw [hr_comb]
  -- 2D Cauchy–Schwarz for bilinear form `B(a, b) = (a_xx - a_yy)(b_xx - b_yy) + 4 a_xy b_xy`
  let B : ℝ := (a.xx - a.yy) * (b.xx - b.yy) + 4 * a.xy * b.xy
  have hcs : B ^ 2 ≤ vmPlaneStrainQ a * vmPlaneStrainQ b := by
    have hlag : vmPlaneStrainQ a * vmPlaneStrainQ b - B ^ 2 =
        4 * ((a.xx - a.yy) * b.xy - (b.xx - b.yy) * a.xy) ^ 2 := by
      dsimp only [B]; unfold vmPlaneStrainQ; ring
    nlinarith [sq_nonneg ((a.xx - a.yy) * b.xy - (b.xx - b.yy) * a.xy)]
  have hB_sq : B ^ 2 ≤ (ra * rb) ^ 2 := by
    have h1 : vmPlaneStrainQ a * vmPlaneStrainQ b ≤ ra ^ 2 * rb ^ 2 :=
      mul_le_mul hQa hQb (vmPlaneStrainQ_nonneg b) (sq_nonneg ra)
    nlinarith
  have hB_le : B ≤ ra * rb := by
    have hnn : 0 ≤ ra * rb := mul_nonneg hra hrb
    nlinarith [sq_nonneg (ra * rb - B)]
  have hQ_expand : vmPlaneStrainQ (Sym2.add (Sym2.smul (1 - t) a) (Sym2.smul t b)) =
      (1 - t) ^ 2 * vmPlaneStrainQ a + 2 * t * (1 - t) * B + t ^ 2 * vmPlaneStrainQ b := by
    dsimp only [B]; unfold vmPlaneStrainQ Sym2.add Sym2.smul; ring
  rw [hQ_expand]
  have ht1' : 0 ≤ 1 - t := by linarith
  nlinarith [mul_nonneg ht0 ht1', sq_nonneg (1 - t), sq_nonneg t]

/-- Exact zero-`sqrt` associative dilatancy support bound for Mohr–Coulomb!
- When `sinPhi = 0`: reduces to incompressible Tresca/von Mises (`q_xx + q_yy = 0`, `4 cCos² (q_xx² + q_xy²) ≤ h²`).
- When `0 < sinPhi`: associative dilatancy `0 ≤ q_xx + q_yy`,
  `sinPhi² * ((q_xx - q_yy)² + 4 q_xy²) ≤ (q_xx + q_yy)²`, and `cCos * (q_xx + q_yy) ≤ h * sinPhi`! -/
theorem mohrCoulomb_support {cCos sinPhi : ℝ} {t q : Sym2} {h : ℝ}
    (ht : t ∈ mohrCoulombSet cCos sinPhi) (hh : 0 ≤ h)
    (hcond :
      (sinPhi = 0 ∧ q.xx + q.yy = 0 ∧ 4 * cCos ^ 2 * (q.xx ^ 2 + q.xy ^ 2) ≤ h ^ 2) ∨
      (0 < sinPhi ∧ 0 ≤ q.xx + q.yy ∧
        sinPhi ^ 2 * ((q.xx - q.yy) ^ 2 + 4 * q.xy ^ 2) ≤ (q.xx + q.yy) ^ 2 ∧
        cCos * (q.xx + q.yy) ≤ h * sinPhi)) :
    Sym2.frob t q ≤ h := by
  rcases hcond with ⟨hs0, hincomp, hbd⟩ | ⟨hspos, hqvol, hdil, hch⟩
  · have htv : t ∈ vonMisesPlaneStrainSet cCos := by
      show vmPlaneStrainQ t ≤ 4 * cCos ^ 2
      have h2 := ht.2
      rw [hs0, mul_zero, sub_zero] at h2
      linarith
    exact vonMisesPlaneStrain_support htv hh hincomp hbd
  · -- Write `2 * (t : q) = (t_xx + t_yy)(q_xx + q_yy) + ((t_xx - t_yy)(q_xx - q_yy) + 4 t_xy q_xy)`
    let r : ℝ := 2 * cCos - (t.xx + t.yy) * sinPhi
    have hr : 0 ≤ r := ht.1
    have hQt : vmPlaneStrainQ t ≤ r ^ 2 := ht.2
    let D : ℝ := (t.xx - t.yy) * (q.xx - q.yy) + 4 * t.xy * q.xy
    have hfrob2 : 2 * Sym2.frob t q = (t.xx + t.yy) * (q.xx + q.yy) + D := by
      dsimp only [D]; unfold Sym2.frob; ring
    have hlag : vmPlaneStrainQ t * ((q.xx - q.yy) ^ 2 + 4 * q.xy ^ 2) - D ^ 2 =
        4 * ((t.xx - t.yy) * q.xy - t.xy * (q.xx - q.yy)) ^ 2 := by
      dsimp only [D]; unfold vmPlaneStrainQ; ring
    have hD2 : D ^ 2 ≤ vmPlaneStrainQ t * ((q.xx - q.yy) ^ 2 + 4 * q.xy ^ 2) := by
      nlinarith [sq_nonneg ((t.xx - t.yy) * q.xy - t.xy * (q.xx - q.yy))]
    have hsinD2 : (sinPhi * D) ^ 2 ≤ (r * (q.xx + q.yy)) ^ 2 := by
      have h1 : (sinPhi * D) ^ 2 = sinPhi ^ 2 * D ^ 2 := by ring
      have h2 : sinPhi ^ 2 * D ^ 2 ≤
          vmPlaneStrainQ t * (sinPhi ^ 2 * ((q.xx - q.yy) ^ 2 + 4 * q.xy ^ 2)) := by
        have : sinPhi ^ 2 * (vmPlaneStrainQ t * ((q.xx - q.yy) ^ 2 + 4 * q.xy ^ 2)) =
            vmPlaneStrainQ t * (sinPhi ^ 2 * ((q.xx - q.yy) ^ 2 + 4 * q.xy ^ 2)) := by ring
        nlinarith [sq_nonneg sinPhi]
      have h3 : vmPlaneStrainQ t * (sinPhi ^ 2 * ((q.xx - q.yy) ^ 2 + 4 * q.xy ^ 2)) ≤
          r ^ 2 * (q.xx + q.yy) ^ 2 :=
        mul_le_mul hQt hdil (by positivity) (sq_nonneg r)
      nlinarith
    have hsinD_le : sinPhi * D ≤ r * (q.xx + q.yy) := by
      have hnn : 0 ≤ r * (q.xx + q.yy) := mul_nonneg hr hqvol
      nlinarith [sq_nonneg (r * (q.xx + q.yy) - sinPhi * D)]
    have hmul : sinPhi * (2 * Sym2.frob t q) ≤ sinPhi * (2 * h) := by
      rw [hfrob2]
      have : sinPhi * ((t.xx + t.yy) * (q.xx + q.yy) + D) =
          (t.xx + t.yy) * sinPhi * (q.xx + q.yy) + sinPhi * D := by ring
      dsimp only [r] at hsinD_le
      nlinarith
    have h2le : 2 * Sym2.frob t q ≤ 2 * h := le_of_mul_le_mul_left hmul hspos
    linarith

/-! ## 2. Unified 7-Law Exact-`ℚ` Specification (`MeshMatSpecRat`) -/

/-- Unified exact-`ℚ` constitutive law specification covering Elasticity, Plasticity (Box,
Plane-Stress & Plane-Strain von Mises, Mohr–Coulomb), and Masonry (Elastic & Heyman Rigid)! -/
inductive MeshMatSpecRat where
  | elastic (α β : ℚ)
  | plasticBox (bx by_ bxy : ℚ)
  | noTensionElastic (α β : ℚ)
  | noTensionRigid
  | vonMisesPlaneStress (sy : ℚ)
  | vonMisesPlaneStrain (k : ℚ)
  | mohrCoulomb (cCos sinPhi : ℚ)
  deriving DecidableEq, Repr

namespace MeshMatSpecRat

/-- Parameter validity check in exact `ℚ`. -/
def valid : MeshMatSpecRat → Bool
  | .elastic α β => decide (0 ≤ α) && decide (0 ≤ α + 2 * β)
  | .plasticBox bx by_ bxy => decide (0 ≤ bx) && decide (0 ≤ by_) && decide (0 ≤ bxy)
  | .noTensionElastic α β => decide (0 ≤ α) && decide (0 ≤ α + 2 * β)
  | .noTensionRigid => true
  | .vonMisesPlaneStress sy => decide (0 ≤ sy)
  | .vonMisesPlaneStrain k => decide (0 ≤ k)
  | .mohrCoulomb cCos sinPhi => decide (0 ≤ cCos) && decide (0 ≤ sinPhi) && decide (sinPhi < 1)

/-- Whether the law has zero compliance (`S = 0`) and is usable directly in two-sided limit analysis. -/
def isLimitLaw : MeshMatSpecRat → Bool
  | .elastic _ _ => false
  | .noTensionElastic _ _ => false
  | _ => true

/-- Real `MaterialLaw2D` semantics for any valid `MeshMatSpecRat`. -/
def toLaw : (m : MeshMatSpecRat) → m.valid = true → MaterialLaw2D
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
  | .noTensionElastic α β, h =>
      have h' : (0 : ℝ) ≤ α ∧ (0 : ℝ) ≤ (α : ℝ) + 2 * β := by
        simp only [valid, Bool.and_eq_true, decide_eq_true_eq] at h
        exact ⟨by exact_mod_cast h.1, by exact_mod_cast h.2⟩
      noTensionMasonryLaw (Compliance2D.isotropic α β h'.1 h'.2)
  | .noTensionRigid, _ =>
      { S := Compliance2D.zero, K := { s | isNSD2 s }, zero_mem := zero_isNSD2 }
  | .vonMisesPlaneStress sy, _ =>
      plasticLaw (vonMisesPlaneStressSet sy) (zero_mem_vonMisesPlaneStressSet sy)
  | .vonMisesPlaneStrain k, _ =>
      plasticLaw (vonMisesPlaneStrainSet k) (zero_mem_vonMisesPlaneStrainSet k)
  | .mohrCoulomb cCos sinPhi, h =>
      have hc : (0 : ℝ) ≤ cCos := by
        simp only [valid, Bool.and_eq_true, decide_eq_true_eq] at h; exact_mod_cast h.1.1
      plasticLaw (mohrCoulombSet cCos sinPhi) (zero_mem_mohrCoulombSet hc)

/-- Total `MaterialLaw2D` semantics (matches `toLaw` whenever `m.valid = true`). -/
def toLawTotal (m : MeshMatSpecRat) : MaterialLaw2D :=
  if hm : m.valid = true then m.toLaw hm else elasticLaw Compliance2D.zero

lemma toLawTotal_eq (m : MeshMatSpecRat) (hm : m.valid = true) :
    m.toLawTotal = m.toLaw hm := by
  simp only [toLawTotal, hm, ↓reduceDIte]

/-- Exact rational compliance action `S r`. -/
def applyS : MeshMatSpecRat → Sym2Rat → Sym2Rat
  | .elastic α β, r => ⟨α * r.xx + β * (r.xx + r.yy), α * r.yy + β * (r.xx + r.yy), α * r.xy⟩
  | .noTensionElastic α β, r => ⟨α * r.xx + β * (r.xx + r.yy), α * r.yy + β * (r.xx + r.yy), α * r.xy⟩
  | _, _ => ⟨0, 0, 0⟩

lemma applyS_toReal (m : MeshMatSpecRat) (hm : m.valid = true) (r : Sym2Rat) :
    (m.applyS r).toReal = (m.toLaw hm).S.apply r.toReal := by
  cases m <;> simp only [applyS, toLaw, elasticLaw, plasticLaw, noTensionMasonryLaw,
    Compliance2D.isotropic, Compliance2D.zero, Sym2Rat.toReal, Sym2.zero] <;>
    (ext <;> push_cast <;> ring)

/-- Exact rational quadratic compliance density `½ (r : S r)`. -/
def dualDensityQ (m : MeshMatSpecRat) (r : Sym2Rat) : ℚ :=
  Sym2Rat.frob r (m.applyS r) / 2

lemma dualDensityQ_toReal (m : MeshMatSpecRat) (hm : m.valid = true) (r : Sym2Rat) :
    (m.dualDensityQ r : ℝ) = (m.toLaw hm).dualDensity r.toReal := by
  unfold dualDensityQ MaterialLaw2D.dualDensity
  rw [← applyS_toReal m hm r]
  unfold Sym2Rat.frob Sym2.frob Sym2Rat.toReal
  push_cast; ring

/-- Exact rational dual compliance integral `∫_T ½ (σ : S σ)` over a triangle `T = (v0, v1, v2)`. -/
def triDualEnergyQ (m : MeshMatSpecRat) (v0 v1 v2 : ℚ × ℚ) (σ : AffSym2Rat) : ℚ :=
  match m with
  | .elastic α β | .noTensionElastic α β =>
      let trS : AffScalarRat :=
        ⟨σ.sxx.c0 + σ.syy.c0, σ.sxx.cx + σ.syy.cx, σ.sxx.cy + σ.syy.cy⟩
      let i_xx := triAffMulIntegralQ v0 v1 v2 σ.sxx σ.sxx
      let i_yy := triAffMulIntegralQ v0 v1 v2 σ.syy σ.syy
      let i_xy := triAffMulIntegralQ v0 v1 v2 σ.sxy σ.sxy
      let i_tr := triAffMulIntegralQ v0 v1 v2 trS trS
      (α * (i_xx + i_yy + 2 * i_xy) + β * i_tr) / 2
  | _ => 0

theorem triDualEnergyQ_eq_bochner (m : MeshMatSpecRat) (hm : m.valid = true)
    (v0 v1 v2 : ℚ × ℚ)
    (hpos : 0 < ((v1.1 - v0.1) * (v2.2 - v0.2) - (v2.1 - v0.1) * (v1.2 - v0.2) : ℝ))
    (σ : AffSym2Rat) :
    let T : GeomTri2D := ⟨(v0.1, v0.2), (v1.1, v1.2), (v2.1, v2.2)⟩
    IntegrableOn (fun z => (m.toLaw hm).dualDensity (σ.evalR z)) T.set volume ∧
    (∫ z in T.set, (m.toLaw hm).dualDensity (σ.evalR z)) = (m.triDualEnergyQ v0 v1 v2 σ : ℝ) := by
  intro T
  have hiso : ∀ (α β : ℚ) (hα : (0 : ℝ) ≤ α) (hbulk : (0 : ℝ) ≤ (α : ℝ) + 2 * β),
      let M := elasticLaw (Compliance2D.isotropic α β hα hbulk)
      IntegrableOn (fun z => M.dualDensity (σ.evalR z)) T.set volume ∧
      (∫ z in T.set, M.dualDensity (σ.evalR z)) =
        (((α * (triAffMulIntegralQ v0 v1 v2 σ.sxx σ.sxx +
                triAffMulIntegralQ v0 v1 v2 σ.syy σ.syy +
                2 * triAffMulIntegralQ v0 v1 v2 σ.sxy σ.sxy) +
           β * triAffMulIntegralQ v0 v1 v2
             ⟨σ.sxx.c0 + σ.syy.c0, σ.sxx.cx + σ.syy.cx, σ.sxx.cy + σ.syy.cy⟩
             ⟨σ.sxx.c0 + σ.syy.c0, σ.sxx.cx + σ.syy.cx, σ.sxx.cy + σ.syy.cy⟩) / 2 : ℚ) : ℝ) := by
    intro α β hα hbulk M
    let trS : AffScalarRat := ⟨σ.sxx.c0 + σ.syy.c0, σ.sxx.cx + σ.syy.cx, σ.sxx.cy + σ.syy.cy⟩
    have htr_eval : ∀ z, trS.evalR z = σ.sxx.evalR z + σ.syy.evalR z := fun z => by
      dsimp only [trS]; unfold AffScalarRat.evalR; push_cast; ring
    have hpt : ∀ z, M.dualDensity (σ.evalR z) =
        ((α : ℝ) / 2) * (σ.sxx.evalR z * σ.sxx.evalR z) +
        ((α : ℝ) / 2) * (σ.syy.evalR z * σ.syy.evalR z) +
        (α : ℝ) * (σ.sxy.evalR z * σ.sxy.evalR z) +
        ((β : ℝ) / 2) * (trS.evalR z * trS.evalR z) := fun z => by
      rw [htr_eval z]
      unfold M MaterialLaw2D.dualDensity elasticLaw Compliance2D.isotropic Sym2.frob AffSym2Rat.evalR
      ring
    have hi_mul : ∀ f : AffScalarRat, IntegrableOn (fun z => f.evalR z * f.evalR z) T.set volume := fun f =>
      ((f.contDiff.continuous.mul f.contDiff.continuous).continuousOn).integrableOn_compact T.isCompact_set
    have hi_xx : IntegrableOn (fun z => ((α : ℝ) / 2) * (σ.sxx.evalR z * σ.sxx.evalR z)) T.set volume :=
      (hi_mul σ.sxx).const_mul ((α : ℝ) / 2)
    have hi_yy : IntegrableOn (fun z => ((α : ℝ) / 2) * (σ.syy.evalR z * σ.syy.evalR z)) T.set volume :=
      (hi_mul σ.syy).const_mul ((α : ℝ) / 2)
    have hi_xy : IntegrableOn (fun z => (α : ℝ) * (σ.sxy.evalR z * σ.sxy.evalR z)) T.set volume :=
      (hi_mul σ.sxy).const_mul (α : ℝ)
    have hi_tr : IntegrableOn (fun z => ((β : ℝ) / 2) * (trS.evalR z * trS.evalR z)) T.set volume :=
      (hi_mul trS).const_mul ((β : ℝ) / 2)
    have hi_12 : IntegrableOn (fun z => ((α : ℝ) / 2) * (σ.sxx.evalR z * σ.sxx.evalR z) +
        ((α : ℝ) / 2) * (σ.syy.evalR z * σ.syy.evalR z)) T.set volume := hi_xx.add hi_yy
    have hi_123 : IntegrableOn (fun z => ((α : ℝ) / 2) * (σ.sxx.evalR z * σ.sxx.evalR z) +
        ((α : ℝ) / 2) * (σ.syy.evalR z * σ.syy.evalR z) +
        (α : ℝ) * (σ.sxy.evalR z * σ.sxy.evalR z)) T.set volume := hi_12.add hi_xy
    have hint : IntegrableOn (fun z => M.dualDensity (σ.evalR z)) T.set volume := by
      simp_rw [hpt]; exact hi_123.add hi_tr
    refine ⟨hint, ?_⟩
    simp_rw [hpt]
    rw [integral_add hi_123 hi_tr, integral_add hi_12 hi_xy, integral_add hi_xx hi_yy,
        integral_const_mul, integral_const_mul, integral_const_mul, integral_const_mul]
    rw [triAffMulIntegralQ_eq_bochner v0 v1 v2 hpos σ.sxx σ.sxx,
        triAffMulIntegralQ_eq_bochner v0 v1 v2 hpos σ.syy σ.syy,
        triAffMulIntegralQ_eq_bochner v0 v1 v2 hpos σ.sxy σ.sxy,
        triAffMulIntegralQ_eq_bochner v0 v1 v2 hpos trS trS]
    push_cast; ring
  cases m with
  | elastic α β =>
    exact hiso α β _ _
  | noTensionElastic α β =>
    exact hiso α β _ _
  | plasticBox _ _ _ =>
    have hz : (fun z => ((MeshMatSpecRat.plasticBox _ _ _).toLaw hm).dualDensity (σ.evalR z)) = fun _ => (0 : ℝ) := by
      ext z; simp [toLaw, MaterialLaw2D.dualDensity, plasticLaw, Compliance2D.zero, Sym2.frob, Sym2.zero]
    simp only [triDualEnergyQ, Rat.cast_zero]
    rw [hz]; exact ⟨integrableOn_zero, integral_zero _ _⟩
  | noTensionRigid =>
    have hz : (fun z => (MeshMatSpecRat.noTensionRigid.toLaw hm).dualDensity (σ.evalR z)) = fun _ => (0 : ℝ) := by
      ext z; simp [toLaw, MaterialLaw2D.dualDensity, Compliance2D.zero, Sym2.frob, Sym2.zero]
    simp only [triDualEnergyQ, Rat.cast_zero]
    rw [hz]; exact ⟨integrableOn_zero, integral_zero _ _⟩
  | vonMisesPlaneStress _ =>
    have hz : (fun z => ((MeshMatSpecRat.vonMisesPlaneStress _).toLaw hm).dualDensity (σ.evalR z)) = fun _ => (0 : ℝ) := by
      ext z; simp [toLaw, MaterialLaw2D.dualDensity, plasticLaw, Compliance2D.zero, Sym2.frob, Sym2.zero]
    simp only [triDualEnergyQ, Rat.cast_zero]
    rw [hz]; exact ⟨integrableOn_zero, integral_zero _ _⟩
  | vonMisesPlaneStrain _ =>
    have hz : (fun z => ((MeshMatSpecRat.vonMisesPlaneStrain _).toLaw hm).dualDensity (σ.evalR z)) = fun _ => (0 : ℝ) := by
      ext z; simp [toLaw, MaterialLaw2D.dualDensity, plasticLaw, Compliance2D.zero, Sym2.frob, Sym2.zero]
    simp only [triDualEnergyQ, Rat.cast_zero]
    rw [hz]; exact ⟨integrableOn_zero, integral_zero _ _⟩
  | mohrCoulomb _ _ =>
    have hz : (fun z => ((MeshMatSpecRat.mohrCoulomb _ _).toLaw hm).dualDensity (σ.evalR z)) = fun _ => (0 : ℝ) := by
      ext z; simp [toLaw, MaterialLaw2D.dualDensity, plasticLaw, Compliance2D.zero, Sym2.frob, Sym2.zero]
    simp only [triDualEnergyQ, Rat.cast_zero]
    rw [hz]; exact ⟨integrableOn_zero, integral_zero _ _⟩

/-- Exact rational pointwise stress admissibility `s ∈ K` (zero `Real.sqrt`!). -/
def checkStressPt : MeshMatSpecRat → Sym2Rat → Bool
  | .elastic _ _, _ => true
  | .plasticBox bx by_ bxy, s =>
      decide (-bx ≤ s.xx) && decide (s.xx ≤ bx) &&
      decide (-by_ ≤ s.yy) && decide (s.yy ≤ by_) &&
      decide (-bxy ≤ s.xy) && decide (s.xy ≤ bxy)
  | .noTensionElastic _ _, s =>
      decide (s.xx ≤ 0) && decide (s.yy ≤ 0) && decide (0 ≤ s.xx * s.yy - s.xy * s.xy)
  | .noTensionRigid, s =>
      decide (s.xx ≤ 0) && decide (s.yy ≤ 0) && decide (0 ≤ s.xx * s.yy - s.xy * s.xy)
  | .vonMisesPlaneStress sy, s =>
      decide (s.xx * s.xx - s.xx * s.yy + s.yy * s.yy + 3 * s.xy * s.xy ≤ sy * sy)
  | .vonMisesPlaneStrain k, s =>
      decide ((s.xx - s.yy) * (s.xx - s.yy) + 4 * s.xy * s.xy ≤ 4 * k * k)
  | .mohrCoulomb cCos sinPhi, s =>
      let r := 2 * cCos - (s.xx + s.yy) * sinPhi
      decide (0 ≤ r) && decide ((s.xx - s.yy) * (s.xx - s.yy) + 4 * s.xy * s.xy ≤ r * r)

theorem checkStressPt_sound (m : MeshMatSpecRat) (hm : m.valid = true) (s : Sym2Rat)
    (hok : m.checkStressPt s = true) :
    s.toReal ∈ (m.toLaw hm).K := by
  cases m with
  | elastic _ _ => trivial
  | plasticBox bx by_ bxy =>
    simp only [checkStressPt, Bool.and_eq_true, decide_eq_true_eq] at hok
    rcases hok with ⟨⟨⟨⟨⟨h1, h2⟩, h3⟩, h4⟩, h5⟩, h6⟩
    refine ⟨abs_le.mpr ⟨by show -(bx : ℝ) ≤ (s.xx : ℝ); exact_mod_cast h1, by show (s.xx : ℝ) ≤ bx; exact_mod_cast h2⟩,
            abs_le.mpr ⟨by show -(by_ : ℝ) ≤ (s.yy : ℝ); exact_mod_cast h3, by show (s.yy : ℝ) ≤ by_; exact_mod_cast h4⟩,
            abs_le.mpr ⟨by show -(bxy : ℝ) ≤ (s.xy : ℝ); exact_mod_cast h5, by show (s.xy : ℝ) ≤ bxy; exact_mod_cast h6⟩⟩
  | noTensionElastic _ _ =>
    simp only [checkStressPt, Bool.and_eq_true, decide_eq_true_eq] at hok
    refine ⟨by show (s.xx : ℝ) ≤ 0; exact_mod_cast hok.1.1, by show (s.yy : ℝ) ≤ 0; exact_mod_cast hok.1.2, ?_⟩
    have hdet : (0 : ℝ) ≤ (s.xx : ℝ) * s.yy - (s.xy : ℝ) * s.xy := by exact_mod_cast hok.2
    show (0 : ℝ) ≤ (s.xx : ℝ) * s.yy - (s.xy : ℝ) ^ 2; linarith [sq (s.xy : ℝ)]
  | noTensionRigid =>
    simp only [checkStressPt, Bool.and_eq_true, decide_eq_true_eq] at hok
    refine ⟨by show (s.xx : ℝ) ≤ 0; exact_mod_cast hok.1.1, by show (s.yy : ℝ) ≤ 0; exact_mod_cast hok.1.2, ?_⟩
    have hdet : (0 : ℝ) ≤ (s.xx : ℝ) * s.yy - (s.xy : ℝ) * s.xy := by exact_mod_cast hok.2
    show (0 : ℝ) ≤ (s.xx : ℝ) * s.yy - (s.xy : ℝ) ^ 2; linarith [sq (s.xy : ℝ)]
  | vonMisesPlaneStress sy =>
    simp only [checkStressPt, decide_eq_true_eq] at hok
    show vmPlaneStressQ s.toReal ≤ (sy : ℝ) ^ 2
    unfold vmPlaneStressQ Sym2Rat.toReal
    have hR : (s.xx : ℝ) * s.xx - s.xx * s.yy + s.yy * s.yy + 3 * s.xy * s.xy ≤ (sy : ℝ) * sy := by
      exact_mod_cast hok
    linarith [sq (s.xx : ℝ), sq (s.yy : ℝ), sq (s.xy : ℝ), sq (sy : ℝ)]
  | vonMisesPlaneStrain k =>
    simp only [checkStressPt, decide_eq_true_eq] at hok
    show vmPlaneStrainQ s.toReal ≤ 4 * (k : ℝ) ^ 2
    unfold vmPlaneStrainQ Sym2Rat.toReal
    have hR : ((s.xx : ℝ) - s.yy) * (s.xx - s.yy) + 4 * s.xy * s.xy ≤ 4 * (k : ℝ) * k := by
      exact_mod_cast hok
    linarith [sq ((s.xx : ℝ) - s.yy), sq (s.xy : ℝ), sq (k : ℝ)]
  | mohrCoulomb cCos sinPhi =>
    simp only [checkStressPt, Bool.and_eq_true, decide_eq_true_eq] at hok
    refine ⟨by show (0 : ℝ) ≤ 2 * (cCos : ℝ) - ((s.xx : ℝ) + s.yy) * sinPhi; exact_mod_cast hok.1, ?_⟩
    show vmPlaneStrainQ s.toReal ≤ (2 * (cCos : ℝ) - ((s.xx : ℝ) + s.yy) * sinPhi) ^ 2
    unfold vmPlaneStrainQ Sym2Rat.toReal
    have hR : ((s.xx : ℝ) - s.yy) * (s.xx - s.yy) + 4 * s.xy * s.xy ≤
        (2 * (cCos : ℝ) - (s.xx + s.yy) * sinPhi) * (2 * cCos - (s.xx + s.yy) * sinPhi) := by
      exact_mod_cast hok.2
    linarith [sq ((s.xx : ℝ) - s.yy), sq (s.xy : ℝ), sq (2 * (cCos : ℝ) - ((s.xx : ℝ) + s.yy) * sinPhi)]

/-- Convexity of `(m.toLaw hm).K` for all 7 laws: checking `σ` at the 3 vertices of `T` guarantees
`σ(z) ∈ K` at EVERY point `z ∈ T.set`! -/
theorem stress_convex_on_tri (m : MeshMatSpecRat) (hm : m.valid = true)
    (v0 v1 v2 : ℚ × ℚ) (σ : AffSym2Rat)
    (h0 : m.checkStressPt (σ.evalQ v0) = true)
    (h1 : m.checkStressPt (σ.evalQ v1) = true)
    (h2 : m.checkStressPt (σ.evalQ v2) = true) :
    let T : GeomTri2D := ⟨(v0.1, v0.2), (v1.1, v1.2), (v2.1, v2.2)⟩
    ∀ z ∈ T.set, σ.evalR z ∈ (m.toLaw hm).K := by
  intro T z hz
  rcases hz with ⟨⟨u, v⟩, ⟨hu, hv, huv⟩, rfl⟩
  have hconv : ∀ (a b : Sym2), a ∈ (m.toLaw hm).K → b ∈ (m.toLaw hm).K →
      ∀ (t : ℝ), 0 ≤ t → t ≤ 1 → Sym2.add (Sym2.smul (1 - t) a) (Sym2.smul t b) ∈ (m.toLaw hm).K := by
    intro a b ha hb t ht0 ht1
    cases m with
    | elastic _ _ => trivial
    | plasticBox bx by_ bxy =>
      have h1' : 0 ≤ 1 - t := by linarith
      refine ⟨?_, ?_, ?_⟩ <;>
        (simp only [Sym2.add, Sym2.smul]; rw [abs_le]; constructor)
      · have := (abs_le.mp ha.1).1; have := (abs_le.mp hb.1).1; nlinarith
      · have := (abs_le.mp ha.1).2; have := (abs_le.mp hb.1).2; nlinarith
      · have := (abs_le.mp ha.2.1).1; have := (abs_le.mp hb.2.1).1; nlinarith
      · have := (abs_le.mp ha.2.1).2; have := (abs_le.mp hb.2.1).2; nlinarith
      · have := (abs_le.mp ha.2.2).1; have := (abs_le.mp hb.2.2).1; nlinarith
      · have := (abs_le.mp ha.2.2).2; have := (abs_le.mp hb.2.2).2; nlinarith
    | noTensionElastic _ _ => exact isNSD2_convex ha hb (by linarith) ht0
    | noTensionRigid => exact isNSD2_convex ha hb (by linarith) ht0
    | vonMisesPlaneStress sy => exact vonMisesPlaneStressSet_convex sy ha hb ht0 ht1
    | vonMisesPlaneStrain k => exact vonMisesPlaneStrainSet_convex k ha hb ht0 ht1
    | mohrCoulomb cCos sinPhi => exact mohrCoulombSet_convex ha hb ht0 ht1
  have hm0 := checkStressPt_sound m hm (σ.evalQ v0) h0
  have hm1 := checkStressPt_sound m hm (σ.evalQ v1) h1
  have hm2 := checkStressPt_sound m hm (σ.evalQ v2) h2
  have hval : σ.evalR (T.map (u, v)) =
      Sym2.add (Sym2.smul (1 - u - v) (σ.evalQ v0).toReal)
        (Sym2.add (Sym2.smul u (σ.evalQ v1).toReal) (Sym2.smul v (σ.evalQ v2).toReal)) := by
    ext <;> (simp only [T, GeomTri2D.map, AffSym2Rat.evalR, AffSym2Rat.evalQ, AffScalarRat.evalR,
      AffScalarRat.evalQ, Sym2Rat.toReal, Sym2.add, Sym2.smul]; push_cast; ring)
  rw [hval]
  by_cases huv0 : u + v = 0
  · have hu0 : u = 0 := by linarith
    have hv0 : v = 0 := by linarith
    have heq : Sym2.add (Sym2.smul (1 - u - v) (σ.evalQ v0).toReal)
        (Sym2.add (Sym2.smul u (σ.evalQ v1).toReal) (Sym2.smul v (σ.evalQ v2).toReal)) =
        (σ.evalQ v0).toReal := by
      rw [hu0, hv0]; ext <;> simp [Sym2.add, Sym2.smul]
    rw [heq]; exact hm0
  · have huv_pos : 0 < u + v := lt_of_le_of_ne (by linarith) (Ne.symm huv0)
    have hinner := hconv (σ.evalQ v1).toReal (σ.evalQ v2).toReal hm1 hm2
      (v / (u + v)) (div_nonneg hv huv_pos.le) ((div_le_one huv_pos).2 (by linarith))
    have houter := hconv (σ.evalQ v0).toReal _ hm0 hinner (u + v) huv_pos.le huv
    have heq : Sym2.add (Sym2.smul (1 - (u + v)) (σ.evalQ v0).toReal)
        (Sym2.smul (u + v) (Sym2.add (Sym2.smul (1 - v / (u + v)) (σ.evalQ v1).toReal)
          (Sym2.smul (v / (u + v)) (σ.evalQ v2).toReal))) =
        Sym2.add (Sym2.smul (1 - u - v) (σ.evalQ v0).toReal)
          (Sym2.add (Sym2.smul u (σ.evalQ v1).toReal) (Sym2.smul v (σ.evalQ v2).toReal)) := by
      ext <;> (simp only [Sym2.add, Sym2.smul]; field_simp [huv_pos.ne']; ring)
    rwa [← heq]

/-- Exact rational primal witness check `e = S r + q` and `∀ t ∈ K, t : q ≤ h` (zero `Real.sqrt`!). -/
def checkWitness (m : MeshMatSpecRat) (e r q : Sym2Rat) (h : ℚ) : Bool :=
  let sr := m.applyS r
  let decomp := decide (e.xx = sr.xx + q.xx) && decide (e.yy = sr.yy + q.yy) && decide (e.xy = sr.xy + q.xy)
  let supp := match m with
    | .elastic _ _ =>
        decide (q.xx = 0) && decide (q.yy = 0) && decide (q.xy = 0) && decide (0 ≤ h)
    | .plasticBox bx by_ bxy =>
        decide (bx * |q.xx| + by_ * |q.yy| + 2 * bxy * |q.xy| ≤ h)
    | .noTensionElastic _ _ | .noTensionRigid =>
        decide (0 ≤ q.xx) && decide (0 ≤ q.yy) && decide (0 ≤ q.xx * q.yy - q.xy * q.xy) && decide (0 ≤ h)
    | .vonMisesPlaneStress sy =>
        decide (0 ≤ h) &&
        decide (4 * sy * sy * (q.xx * q.xx + q.xx * q.yy + q.yy * q.yy + q.xy * q.xy) ≤ 3 * h * h)
    | .vonMisesPlaneStrain k =>
        decide (0 ≤ h) && decide (q.xx + q.yy = 0) &&
        decide (4 * k * k * (q.xx * q.xx + q.xy * q.xy) ≤ h * h)
    | .mohrCoulomb cCos sinPhi =>
        decide (0 ≤ h) &&
        if sinPhi == 0 then
          decide (q.xx + q.yy = 0) && decide (4 * cCos * cCos * (q.xx * q.xx + q.xy * q.xy) ≤ h * h)
        else
          decide (0 ≤ q.xx + q.yy) &&
          decide (sinPhi * sinPhi * ((q.xx - q.yy) * (q.xx - q.yy) + 4 * q.xy * q.xy) ≤
            (q.xx + q.yy) * (q.xx + q.yy)) &&
          decide (cCos * (q.xx + q.yy) ≤ h * sinPhi)
  decomp && supp

/-- Exact rational primal upper density `U(r, h) = ½ (r : S r) + h`. -/
def upperDensityQ (m : MeshMatSpecRat) (r : Sym2Rat) (h : ℚ) : ℚ :=
  m.dualDensityQ r + h

/-- Soundness of `checkWitness`: produces a real `MaterialLaw2D.PrimalWitness` with
`upperDensity = (m.upperDensityQ r h : ℝ)`! -/
def witnessOfCheck (m : MeshMatSpecRat) (hm : m.valid = true) (e r q : Sym2Rat) (h : ℚ)
    (hok : m.checkWitness e r q h = true) :
    (m.toLaw hm).PrimalWitness e.toReal where
  r := r.toReal
  q := q.toReal
  h := (h : ℝ)
  decomp := by
    simp only [checkWitness, Bool.and_eq_true, decide_eq_true_eq] at hok
    have hd := hok.1
    rw [← applyS_toReal m hm r]
    ext
    · show (e.xx : ℝ) = ((m.applyS r).xx : ℝ) + q.xx; exact_mod_cast hd.1.1
    · show (e.yy : ℝ) = ((m.applyS r).yy : ℝ) + q.yy; exact_mod_cast hd.1.2
    · show (e.xy : ℝ) = ((m.applyS r).xy : ℝ) + q.xy; exact_mod_cast hd.2
  support := by
    intro t ht
    simp only [checkWitness, Bool.and_eq_true] at hok
    have hsupp := hok.2
    cases m with
    | elastic α β =>
      simp only [Bool.and_eq_true, decide_eq_true_eq] at hsupp
      have hqx : (q.xx : ℝ) = 0 := by exact_mod_cast hsupp.1.1.1
      have hqy : (q.yy : ℝ) = 0 := by exact_mod_cast hsupp.1.1.2
      have hqxy : (q.xy : ℝ) = 0 := by exact_mod_cast hsupp.1.2
      have hh : (0 : ℝ) ≤ h := by exact_mod_cast hsupp.2
      unfold Sym2.frob Sym2Rat.toReal; rw [hqx, hqy, hqxy]; linarith
    | plasticBox bx by_ bxy =>
      simp only [decide_eq_true_eq] at hsupp
      have hsuppR : (bx : ℝ) * |(q.xx : ℝ)| + (by_ : ℝ) * |(q.yy : ℝ)| + 2 * (bxy : ℝ) * |(q.xy : ℝ)| ≤ (h : ℝ) := by
        exact_mod_cast hsupp
      have hvalid : (0 : ℝ) ≤ bx ∧ (0 : ℝ) ≤ by_ ∧ (0 : ℝ) ≤ bxy := by
        simp only [valid, Bool.and_eq_true, decide_eq_true_eq] at hm
        exact ⟨by exact_mod_cast hm.1.1, by exact_mod_cast hm.1.2, by exact_mod_cast hm.2⟩
      exact (boxPlasticWitness hvalid.1 hvalid.2.1 hvalid.2.2 q.toReal h hsuppR).support t ht
    | noTensionElastic α β =>
      simp only [Bool.and_eq_true, decide_eq_true_eq] at hsupp
      have hq_psd : isPSD2 q.toReal := by
        refine ⟨by show (0 : ℝ) ≤ (q.xx : ℝ); exact_mod_cast hsupp.1.1.1,
                by show (0 : ℝ) ≤ (q.yy : ℝ); exact_mod_cast hsupp.1.1.2, ?_⟩
        have hdet : (0 : ℝ) ≤ (q.xx : ℝ) * q.yy - (q.xy : ℝ) * q.xy := by exact_mod_cast hsupp.1.2
        show (0 : ℝ) ≤ (q.xx : ℝ) * q.yy - (q.xy : ℝ) ^ 2; linarith [sq (q.xy : ℝ)]
      have hh : (0 : ℝ) ≤ h := by exact_mod_cast hsupp.2
      linarith [frob_nsd_psd_nonpos ht hq_psd]
    | noTensionRigid =>
      simp only [Bool.and_eq_true, decide_eq_true_eq] at hsupp
      have hq_psd : isPSD2 q.toReal := by
        refine ⟨by show (0 : ℝ) ≤ (q.xx : ℝ); exact_mod_cast hsupp.1.1.1,
                by show (0 : ℝ) ≤ (q.yy : ℝ); exact_mod_cast hsupp.1.1.2, ?_⟩
        have hdet : (0 : ℝ) ≤ (q.xx : ℝ) * q.yy - (q.xy : ℝ) * q.xy := by exact_mod_cast hsupp.1.2
        show (0 : ℝ) ≤ (q.xx : ℝ) * q.yy - (q.xy : ℝ) ^ 2; linarith [sq (q.xy : ℝ)]
      have hh : (0 : ℝ) ≤ h := by exact_mod_cast hsupp.2
      linarith [frob_nsd_psd_nonpos ht hq_psd]
    | vonMisesPlaneStress sy =>
      simp only [Bool.and_eq_true, decide_eq_true_eq] at hsupp
      have hh : (0 : ℝ) ≤ h := by exact_mod_cast hsupp.1
      have hbd : 4 * (sy : ℝ) ^ 2 * ((q.xx : ℝ) ^ 2 + q.xx * q.yy + q.yy ^ 2 + q.xy ^ 2) ≤ 3 * (h : ℝ) ^ 2 := by
        have hR : 4 * (sy : ℝ) * sy * ((q.xx : ℝ) * q.xx + q.xx * q.yy + q.yy * q.yy + q.xy * q.xy) ≤ 3 * (h : ℝ) * h := by
          exact_mod_cast hsupp.2
        linarith [sq (sy : ℝ), sq (q.xx : ℝ), sq (q.yy : ℝ), sq (q.xy : ℝ), sq (h : ℝ)]
      exact vonMisesPlaneStress_support ht hh hbd
    | vonMisesPlaneStrain k =>
      simp only [Bool.and_eq_true, decide_eq_true_eq] at hsupp
      have hh : (0 : ℝ) ≤ h := by exact_mod_cast hsupp.1.1
      have hinc : (q.xx : ℝ) + q.yy = 0 := by exact_mod_cast hsupp.1.2
      have hbd : 4 * (k : ℝ) ^ 2 * ((q.xx : ℝ) ^ 2 + (q.xy : ℝ) ^ 2) ≤ (h : ℝ) ^ 2 := by
        have hR : 4 * (k : ℝ) * k * ((q.xx : ℝ) * q.xx + q.xy * q.xy) ≤ (h : ℝ) * h := by
          exact_mod_cast hsupp.2
        linarith [sq (k : ℝ), sq (q.xx : ℝ), sq (q.xy : ℝ), sq (h : ℝ)]
      exact vonMisesPlaneStrain_support ht hh hinc hbd
    | mohrCoulomb cCos sinPhi =>
      simp only [Bool.and_eq_true, decide_eq_true_eq] at hsupp
      have hsin_nn : (0 : ℝ) ≤ sinPhi := by
        simp only [valid, Bool.and_eq_true, decide_eq_true_eq] at hm; exact_mod_cast hm.1.2
      have hh : (0 : ℝ) ≤ h := by exact_mod_cast hsupp.1
      have hrest := hsupp.2
      by_cases hs0 : sinPhi = 0
      · simp only [hs0, beq_self_eq_true, ↓reduceIte, Bool.and_eq_true, decide_eq_true_eq] at hrest
        have hs0R : (sinPhi : ℝ) = 0 := by exact_mod_cast hs0
        have hinc : (q.xx : ℝ) + q.yy = 0 := by exact_mod_cast hrest.1
        have hbd : 4 * (cCos : ℝ) ^ 2 * ((q.xx : ℝ) ^ 2 + (q.xy : ℝ) ^ 2) ≤ (h : ℝ) ^ 2 := by
          have hR : 4 * (cCos : ℝ) * cCos * ((q.xx : ℝ) * q.xx + q.xy * q.xy) ≤ (h : ℝ) * h := by
            exact_mod_cast hrest.2
          linarith [sq (cCos : ℝ), sq (q.xx : ℝ), sq (q.xy : ℝ), sq (h : ℝ)]
        exact mohrCoulomb_support ht hh (Or.inl ⟨hs0R, hinc, hbd⟩)
      · have hbeq : (sinPhi == 0) = false := beq_false_of_ne hs0
        rw [hbeq] at hrest
        simp only [Bool.false_eq_true, ↓reduceIte, Bool.and_eq_true, decide_eq_true_eq] at hrest
        have hspos : (0 : ℝ) < sinPhi := lt_of_le_of_ne hsin_nn (by exact_mod_cast Ne.symm hs0)
        have hqvol : (0 : ℝ) ≤ (q.xx : ℝ) + q.yy := by exact_mod_cast hrest.1.1
        have hdil : (sinPhi : ℝ) ^ 2 * (((q.xx : ℝ) - q.yy) ^ 2 + 4 * (q.xy : ℝ) ^ 2) ≤
            ((q.xx : ℝ) + q.yy) ^ 2 := by
          have hR : (sinPhi : ℝ) * sinPhi * (((q.xx : ℝ) - q.yy) * (q.xx - q.yy) + 4 * q.xy * q.xy) ≤
              ((q.xx : ℝ) + q.yy) * (q.xx + q.yy) := by exact_mod_cast hrest.1.2
          linarith [sq (sinPhi : ℝ), sq ((q.xx : ℝ) - q.yy), sq (q.xy : ℝ), sq ((q.xx : ℝ) + q.yy)]
        have hch : (cCos : ℝ) * ((q.xx : ℝ) + q.yy) ≤ (h : ℝ) * sinPhi := by exact_mod_cast hrest.2
        exact mohrCoulomb_support ht hh (Or.inr ⟨hspos, hqvol, hdil, hch⟩)

lemma witnessOfCheck_upperDensity (m : MeshMatSpecRat) (hm : m.valid = true) (e r q : Sym2Rat) (h : ℚ)
    (hok : m.checkWitness e r q h = true) :
    (m.witnessOfCheck hm e r q h hok).upperDensity = (m.upperDensityQ r h : ℝ) := by
  unfold MaterialLaw2D.PrimalWitness.upperDensity witnessOfCheck upperDensityQ
  dsimp only
  rw [← dualDensityQ_toReal m hm r]
  push_cast; ring

/-- For any limit law (`isLimitLaw = true`), `S = 0`, so `checkWitness` directly gives the
continuum plastic/Heyman dissipation support bound `∀ t ∈ K, t : e ≤ upperDensityQ`! -/
theorem witnessOfCheck_limit_support (m : MeshMatSpecRat) (hm : m.valid = true)
    (hlim : m.isLimitLaw = true) (e r q : Sym2Rat) (h : ℚ)
    (hok : m.checkWitness e r q h = true) :
    ∀ t ∈ (m.toLaw hm).K, Sym2.frob t e.toReal ≤ (m.upperDensityQ r h : ℝ) := by
  intro t ht
  let hw := m.witnessOfCheck hm e r q h hok
  have hS0 : m.applyS r = ⟨0, 0, 0⟩ := by
    cases m <;> simp [isLimitLaw] at hlim <;> rfl
  have hdual0 : m.dualDensityQ r = 0 := by
    unfold dualDensityQ; rw [hS0]; simp [Sym2Rat.frob]
  have heq : e.toReal = q.toReal := by
    have hd : e.toReal = Sym2.add ((m.toLaw hm).S.apply r.toReal) q.toReal := hw.decomp
    rw [← applyS_toReal m hm r, hS0] at hd
    rw [hd]; ext <;> simp [Sym2Rat.toReal, Sym2.add]
  have hup : (m.upperDensityQ r h : ℝ) = (h : ℝ) := by
    unfold upperDensityQ; rw [hdual0]; simp
  rw [heq, hup]
  exact hw.support t ht

end MeshMatSpecRat

end UnifiedContinuum
