import ContinuumFEM.MeshEquilibrium
import ContinuumFEM.Tet3D
import Mathlib.Data.EReal.Basic
import Mathlib.Analysis.Convex.Basic

/-!
# Formally Verified 2D & 3D Mesh Static Limit Analysis

This module extends `ContinuumFEM`'s exact polynomial Divergence Theorem and $H(\mathrm{div})$
equilibrium core (`MeshEquilibrated` in 2D, `Mesh3DEquilibrated` in 3D) directly to **piecewise-affine
static limit analysis** over `ℝ`:

1. **Extended-Real Static Limit Multiplier (`continuumStaticMultiplier : EReal`) & Weak Duality:**
   - `continuum_static_cert_le_multiplier`: any statically admissible pair `(lam, σ)` certifies
     `(lam : EReal) ≤ continuumStaticMultiplier`.
   - `continuum_limit_weak_duality`: for any kinematic velocity field `v` with positive live external
     power `L1 v > 0` and uniform dissipation upper bound `D_v ≥ sup_{τ ∈ K} ⟨τ, v⟩`, every statically
     admissible `(lam, σ)` satisfies `lam ≤ (D_v - L0 v) / L1 v` (and in `EReal`,
     `continuumStaticMultiplier ≤ ↑((D_v - L0 v) / L1 v)`).
   - **Yield-Set Inclusion Monotonicity (`nonassociated_comparison_bound`):**
     Proves strictly `K_sub ⊆ K → λ_stat(K_sub) ≤ λ_stat(K)` between static suprema. Ordering a
     reduced-cone static multiplier against a physical *non-associated* collapse load (`ψ < φ`)
     requires an additional continuum Radenković theorem on an apex-preserving inscribed cone
     (e.g., `c_in = c tan ψ / tan φ` for `ψ > 0`, NOT fixed cohesion `c`), which is outside this lemma.
   - `dead_load_convex_blending`: convex blending `σ_θ = (1 - θ) σ_0 + θ σ` between two statically
     admissible fields `(0, σ_0)` and `(lam, σ)` preserves exact equilibrium and convex yield at
     multiplier `θ * lam` for all `θ ∈ [0, 1]`.

2. **Square-Root-Free Convex Yield Cones & Vertex-to-Pointwise Lifting (Zero `Real.sqrt`):**
   - `yield2DVonMises_convex`: 2D plane-strain von Mises / Tresca `(σ_xx - σ_yy)² + 4 σ_xy² ≤ 4 k²`.
   - `yield2DMohrCoulomb_convex`: 2D Mohr–Coulomb SOCP with explicit non-negative cone RHS
     `0 ≤ 2 c cos φ - (σ_xx + σ_yy) sin φ`.
   - `yield3DVonMises_convex`: 3D von Mises `6 J₂(σ) ≤ 2 Y²`.
   - `yield3DDruckerPrager_convex`: 3D Drucker–Prager SOCP with explicit non-negative cone RHS
     `0 ≤ κ - α I₁(σ)` and `6 J₂(σ) ≤ 6 (κ - α I₁(σ))²`.
   - `tri_vertices_yield_implies_pointwise` & `tet_vertices_yield_implies_pointwise`: checking
     convex yield at the 3 triangle vertices (2D) or 4 tetrahedron vertices (3D) proves pointwise
     yield admissibility at every barycentric point of every simplex.

3. **2D & 3D Mesh Limit Analysis Reusing `MeshEquilibrated` & `Mesh3DEquilibrated`:**
   - `mesh2d_limit_virtual_work_and_weak_duality` (piecewise-affine mesh static supremum against
     conforming nodal $P_2$ velocities; lifting to continuum $H^1(\Omega)/BD(\Omega)$ collapse relies
     on the external geometric-realization and classical static limit theorem interface)
   - `mesh3d_limit_virtual_work_and_weak_duality` (piecewise-affine mesh static supremum against
     conforming nodal $P_1$ velocities)
   - `unit_cube_3d_von_mises_exact_collapse`: homogeneous 6-component material-point uniaxial von Mises
     calculation (`λ_stat = Y` for `σ = diag(Y,0,0)` and isochoric `ε = diag(1,-1/2,-1/2)`).
-/

namespace ContinuumFEM

open scoped BigOperators
noncomputable section

/-! ### 1. Abstract Extended-Real Continuum Static Limit Analysis & Weak Duality -/

/-- Abstract continuum static equilibrium under dead external power `L0` and proportional live
external power `lam * L1`: `⟨σ, v⟩ = L0 v + lam * L1 v` for every kinematically admissible velocity `v`. -/
def ContinuumLimitEquilibrated {S V : Type*}
    (internalPower : S → V → ℝ) (L0 L1 : V → ℝ) (lam : ℝ) (σ : S) : Prop :=
  ∀ v : V, internalPower σ v = L0 v + lam * L1 v

/-- Static admissibility in continuum limit analysis: stress `σ` lies in the admissible yield set `K`
and equilibrates `L0 + lam * L1`. -/
def ContinuumStatAdmissible {S V : Type*}
    (internalPower : S → V → ℝ) (L0 L1 : V → ℝ) (K : Set S) (lam : ℝ) (σ : S) : Prop :=
  σ ∈ K ∧ ContinuumLimitEquilibrated internalPower L0 L1 lam σ

/-- Extended-real continuum static limit multiplier `λ_stat ∈ EReal = [-∞, +∞]`
(`⊥` if infeasible, `⊤` if unbounded above, `↑λ*` when finite). -/
def continuumStaticMultiplier {S V : Type*}
    (internalPower : S → V → ℝ) (L0 L1 : V → ℝ) (K : Set S) : EReal :=
  sSup { x : EReal | ∃ lam : ℝ, x = (lam : EReal) ∧ ∃ σ : S,
    ContinuumStatAdmissible internalPower L0 L1 K lam σ }

/-- **Theorem 9.1 (`continuum_static_cert_le_multiplier`):**
Every statically admissible pair `(lam, σ)` certifies `(lam : EReal) ≤ continuumStaticMultiplier`. -/
theorem continuum_static_cert_le_multiplier {S V : Type*}
    (internalPower : S → V → ℝ) (L0 L1 : V → ℝ) (K : Set S)
    {lam : ℝ} {σ : S} (hstat : ContinuumStatAdmissible internalPower L0 L1 K lam σ) :
    (lam : EReal) ≤ continuumStaticMultiplier internalPower L0 L1 K :=
  le_sSup ⟨lam, rfl, σ, hstat⟩

/-- **Theorem 9.2 (`continuum_limit_weak_duality`):**
Fundamental static–kinematic weak duality of associated continuum limit analysis:
for ANY kinematic velocity field `v` with positive live external power `L1 v > 0` and dissipation
upper bound `D_v` (`∀ τ ∈ K, internalPower τ v ≤ D_v`), every statically admissible load multiplier
satisfies `lam ≤ (D_v - L0 v) / L1 v`, and the extended-real static limit multiplier satisfies
`continuumStaticMultiplier ≤ ↑((D_v - L0 v) / L1 v)`. -/
theorem continuum_limit_weak_duality {S V : Type*}
    (internalPower : S → V → ℝ) (L0 L1 : V → ℝ) (K : Set S)
    (v : V) (hL1 : 0 < L1 v) (Dv : ℝ) (hdiss : ∀ τ ∈ K, internalPower τ v ≤ Dv) :
    (∀ lam σ, ContinuumStatAdmissible internalPower L0 L1 K lam σ →
      lam ≤ (Dv - L0 v) / L1 v) ∧
    continuumStaticMultiplier internalPower L0 L1 K ≤ (((Dv - L0 v) / L1 v : ℝ) : EReal) := by
  have hpt : ∀ lam σ, ContinuumStatAdmissible internalPower L0 L1 K lam σ →
      lam ≤ (Dv - L0 v) / L1 v := by
    intro lam σ ⟨hK, heq⟩
    have h1 := hdiss σ hK
    rw [heq v] at h1
    have h2 : lam * L1 v ≤ Dv - L0 v := by linarith
    exact (le_div_iff₀ hL1).mpr h2
  refine ⟨hpt, ?_⟩
  apply sSup_le
  rintro x ⟨lam, rfl, σ, hstat⟩
  exact EReal.coe_le_coe_iff.mpr (hpt lam σ hstat)

/-- **Theorem 9.3 (`nonassociated_comparison_bound`):**
Monotonicity of the static limit multiplier with respect to inclusion of yield sets:
if `K_sub ⊆ K`, then `continuumStaticMultiplier ... K_sub ≤ continuumStaticMultiplier ... K`.
Note: this theorem orders two static suprema only; certifying a safe lower bound against an actual
non-associated collapse load (`ψ < φ`) requires an additional continuum Radenković theorem on a
properly inscribed cone (such as apex-preserving `c_in = c tan ψ / tan φ` for `ψ > 0`, not fixed
cohesion `c`), which is not formalized in this lemma. -/
theorem nonassociated_comparison_bound {S V : Type*}
    (internalPower : S → V → ℝ) (L0 L1 : V → ℝ) {Ksub K : Set S}
    (hsub : Ksub ⊆ K) :
    continuumStaticMultiplier internalPower L0 L1 Ksub ≤
      continuumStaticMultiplier internalPower L0 L1 K := by
  apply sSup_le
  rintro x ⟨lam, rfl, σ, hKsub, heq⟩
  exact le_sSup ⟨lam, rfl, σ, hsub hKsub, heq⟩

/-- **Theorem 9.4 (`dead_load_convex_blending`):**
If `K` is convex, `internalPower` is linear in stress, `(0, σ0)` is statically admissible under
dead load alone, and `(lam, σ)` is statically admissible at `(L0 + lam * L1)`, then for every
blending factor `θ ∈ [0, 1]` the convex combination `σ_θ = (1 - θ) • σ0 + θ • σ` is statically
admissible at multiplier `θ * lam`. -/
theorem dead_load_convex_blending {S V : Type*} [AddCommGroup S] [Module ℝ S]
    (internalPower : S → V → ℝ)
    (hlin : ∀ (a b : ℝ) (σ₁ σ₂ : S) (v : V),
      internalPower (a • σ₁ + b • σ₂) v = a * internalPower σ₁ v + b * internalPower σ₂ v)
    (L0 L1 : V → ℝ) {K : Set S} (hconv : Convex ℝ K)
    {σ0 σ : S} {lam θ : ℝ}
    (hdead : ContinuumStatAdmissible internalPower L0 L1 K 0 σ0)
    (hlive : ContinuumStatAdmissible internalPower L0 L1 K lam σ)
    (hθ0 : 0 ≤ θ) (hθ1 : θ ≤ 1) :
    ContinuumStatAdmissible internalPower L0 L1 K (θ * lam) ((1 - θ) • σ0 + θ • σ) := by
  refine ⟨hconv hdead.1 hlive.1 (by linarith) hθ0 (by ring), ?_⟩
  intro v
  rw [hlin (1 - θ) θ σ0 σ v, hdead.2 v, hlive.2 v]
  ring

/-! ### 2. Square-Root-Free Convex Yield Cones & Vertex-to-Pointwise Convexity -/

/-- 2D plane-strain von Mises / Tresca yield condition (square-root-free, parameterized by `kSq = k²`):
`(σ_xx - σ_yy)² + 4 σ_xy² ≤ 4 kSq`.
- Plane-strain von Mises with uniaxial yield `Y`: `kSq = Y² / 3`.
- Plane-strain Tresca with shear yield `k = c`: `kSq = c²`. -/
def yield2DVonMises (kSq : ℝ) (σ : Vec3) : Prop :=
  (σ 0 - σ 1) ^ 2 + 4 * (σ 2) ^ 2 ≤ 4 * kSq

/-- 2D plane-strain Mohr–Coulomb SOCP yield condition (tension-positive convention, square-root-free):
both the non-negative cone RHS `0 ≤ 2 c cos φ - (σ_xx + σ_yy) sin φ` AND
`(σ_xx - σ_yy)² + 4 σ_xy² ≤ (2 c cos φ - (σ_xx + σ_yy) sin φ)²`.
Explicit non-negativity of the RHS prevents accepting the invalid opposite sheet of the quadratic cone. -/
def yield2DMohrCoulomb (twoCCosPhi sinPhi : ℝ) (σ : Vec3) : Prop :=
  0 ≤ twoCCosPhi - (σ 0 + σ 1) * sinPhi ∧
  (σ 0 - σ 1) ^ 2 + 4 * (σ 2) ^ 2 ≤ (twoCCosPhi - (σ 0 + σ 1) * sinPhi) ^ 2

/-- Trace (first stress invariant) `I₁(σ) = σ_xx + σ_yy + σ_zz` of a 3D Voigt stress. -/
def trace3D (σ : Voigt6) : ℝ := σ 0 + σ 1 + σ 2

/-- Exact integer-coefficient `6 J₂(σ)` invariant of a 3D symmetric Voigt stress
`(σ_xx, σ_yy, σ_zz, σ_yz, σ_xz, σ_xy)`:
`6 J₂(σ) = (σ_xx - σ_yy)² + (σ_yy - σ_zz)² + (σ_zz - σ_xx)² + 6(σ_yz² + σ_xz² + σ_xy²)`. -/
def sixJ2 (σ : Voigt6) : ℝ :=
  (σ 0 - σ 1) ^ 2 + (σ 1 - σ 2) ^ 2 + (σ 2 - σ 0) ^ 2 +
  6 * ((σ 3) ^ 2 + (σ 4) ^ 2 + (σ 5) ^ 2)

/-- Symmetric bilinear form associated with `sixJ2` (`sixJ2Bilin σ σ = sixJ2 σ`). -/
def sixJ2Bilin (σ τ : Voigt6) : ℝ :=
  (σ 0 - σ 1) * (τ 0 - τ 1) + (σ 1 - σ 2) * (τ 1 - τ 2) + (σ 2 - σ 0) * (τ 2 - τ 0) +
  6 * (σ 3 * τ 3 + σ 4 * τ 4 + σ 5 * τ 5)

/-- 3D von Mises yield condition (square-root-free, parameterized by `YSq = Y²`):
`6 J₂(σ) ≤ 2 YSq` (equivalently `3 J₂(σ) ≤ Y²`). -/
def yield3DVonMises (YSq : ℝ) (σ : Voigt6) : Prop :=
  sixJ2 σ ≤ 2 * YSq

/-- 3D Drucker–Prager SOCP yield condition (tension-positive convention, square-root-free):
`0 ≤ κ - α I₁(σ)` AND `6 J₂(σ) ≤ 6 (κ - α I₁(σ))²` (equivalently `√(J₂(σ)) + α I₁(σ) ≤ κ`). -/
def yield3DDruckerPrager (kappa alpha : ℝ) (σ : Voigt6) : Prop :=
  0 ≤ kappa - alpha * trace3D σ ∧
  sixJ2 σ ≤ 6 * (kappa - alpha * trace3D σ) ^ 2

private lemma sq_convex_comb_le {a b u v : ℝ} (ha : 0 ≤ a) (hb : 0 ≤ b) (hab : a + b = 1) :
    (a * u + b * v) ^ 2 ≤ a * u ^ 2 + b * v ^ 2 := by
  have h : a * u ^ 2 + b * v ^ 2 - (a * u + b * v) ^ 2 = a * b * (u - v) ^ 2 := by
    have : a * (1 - a) = a * b := by rw [← hab]; ring
    have : b * (1 - b) = a * b := by rw [← hab]; ring
    nlinarith [hab]
  nlinarith [mul_nonneg (mul_nonneg ha hb) (sq_nonneg (u - v))]

private lemma sixJ2_nonneg (σ : Voigt6) : 0 ≤ sixJ2 σ := by
  unfold sixJ2
  nlinarith [sq_nonneg (σ 0 - σ 1), sq_nonneg (σ 1 - σ 2), sq_nonneg (σ 2 - σ 0),
    sq_nonneg (σ 3), sq_nonneg (σ 4), sq_nonneg (σ 5)]

private lemma sixJ2_add_smul (σ τ : Voigt6) (t : ℝ) :
    sixJ2 (σ + t • τ) = sixJ2 σ + 2 * t * sixJ2Bilin σ τ + t ^ 2 * sixJ2 τ := by
  unfold sixJ2 sixJ2Bilin
  simp only [Pi.add_apply, Pi.smul_apply, smul_eq_mul]
  ring

private lemma sixJ2Bilin_cauchy_schwarz (σ τ : Voigt6) :
    (sixJ2Bilin σ τ) ^ 2 ≤ sixJ2 σ * sixJ2 τ := by
  by_cases hτ : sixJ2 τ = 0
  · by_cases hb : sixJ2Bilin σ τ = 0
    · simp [hb, hτ]
    · exfalso
      let t := -(sixJ2 σ + 1) / (2 * sixJ2Bilin σ τ)
      have hge := sixJ2_nonneg (σ + t • τ)
      rw [sixJ2_add_smul, hτ, mul_zero, add_zero] at hge
      have hmul : 2 * t * sixJ2Bilin σ τ = -(sixJ2 σ + 1) := by
        dsimp only [t]; field_simp [hb]
      linarith
  · have hτpos : 0 < sixJ2 τ := lt_of_le_of_ne (sixJ2_nonneg τ) (Ne.symm hτ)
    let t := -sixJ2Bilin σ τ / sixJ2 τ
    have hge := sixJ2_nonneg (σ + t • τ)
    rw [sixJ2_add_smul] at hge
    have hmul : (sixJ2 σ + 2 * t * sixJ2Bilin σ τ + t ^ 2 * sixJ2 τ) * sixJ2 τ =
        sixJ2 σ * sixJ2 τ - (sixJ2Bilin σ τ) ^ 2 := by
      dsimp only [t]; field_simp [ne_of_gt hτpos]; ring
    have hprod : 0 ≤ (sixJ2 σ + 2 * t * sixJ2Bilin σ τ + t ^ 2 * sixJ2 τ) * sixJ2 τ :=
      mul_nonneg hge (le_of_lt hτpos)
    linarith

/-- **Theorem 9.5 (`yield2DVonMises_convex`):**
The 2D plane-strain von Mises / Tresca yield set is convex over `ℝ`. -/
theorem yield2DVonMises_convex (kSq : ℝ) :
    Convex ℝ { σ : Vec3 | yield2DVonMises kSq σ } := by
  intro σ₁ h₁ σ₂ h₂ a b ha hb hab
  change (σ₁ 0 - σ₁ 1) ^ 2 + 4 * (σ₁ 2) ^ 2 ≤ 4 * kSq at h₁
  change (σ₂ 0 - σ₂ 1) ^ 2 + 4 * (σ₂ 2) ^ 2 ≤ 4 * kSq at h₂
  change ((a • σ₁ + b • σ₂) 0 - (a • σ₁ + b • σ₂) 1) ^ 2 + 4 * ((a • σ₁ + b • σ₂) 2) ^ 2 ≤ 4 * kSq
  simp only [Pi.add_apply, Pi.smul_apply, smul_eq_mul]
  have hd : (a * σ₁ 0 + b * σ₂ 0 - (a * σ₁ 1 + b * σ₂ 1)) ^ 2 ≤
      a * (σ₁ 0 - σ₁ 1) ^ 2 + b * (σ₂ 0 - σ₂ 1) ^ 2 := by
    have hrew : a * σ₁ 0 + b * σ₂ 0 - (a * σ₁ 1 + b * σ₂ 1) =
        a * (σ₁ 0 - σ₁ 1) + b * (σ₂ 0 - σ₂ 1) := by ring
    rw [hrew]; exact sq_convex_comb_le ha hb hab
  have hs : (a * σ₁ 2 + b * σ₂ 2) ^ 2 ≤ a * (σ₁ 2) ^ 2 + b * (σ₂ 2) ^ 2 :=
    sq_convex_comb_le ha hb hab
  have hbound : a * ((σ₁ 0 - σ₁ 1) ^ 2 + 4 * (σ₁ 2) ^ 2) +
      b * ((σ₂ 0 - σ₂ 1) ^ 2 + 4 * (σ₂ 2) ^ 2) ≤ 4 * kSq := by
    have h1 := mul_le_mul_of_nonneg_left h₁ ha
    have h2 := mul_le_mul_of_nonneg_left h₂ hb
    nlinarith
  linarith

/-- **Theorem 9.6 (`yield2DMohrCoulomb_convex`):**
The 2D Mohr–Coulomb SOCP yield cone (with explicit non-negative RHS) is convex over `ℝ`,
proved purely algebraically with zero `Real.sqrt`. -/
theorem yield2DMohrCoulomb_convex (twoCCosPhi sinPhi : ℝ) :
    Convex ℝ { σ : Vec3 | yield2DMohrCoulomb twoCCosPhi sinPhi σ } := by
  intro σ₁ h₁ σ₂ h₂ a b ha hb hab
  change yield2DMohrCoulomb twoCCosPhi sinPhi (a • σ₁ + b • σ₂)
  rcases h₁ with ⟨hr1, hq1⟩
  rcases h₂ with ⟨hr2, hq2⟩
  set r1 := twoCCosPhi - (σ₁ 0 + σ₁ 1) * sinPhi
  set r2 := twoCCosPhi - (σ₂ 0 + σ₂ 1) * sinPhi
  have hr_comb : twoCCosPhi - ((a • σ₁ + b • σ₂) 0 + (a • σ₁ + b • σ₂) 1) * sinPhi =
      a * r1 + b * r2 := by
    simp only [Pi.add_apply, Pi.smul_apply, smul_eq_mul, r1, r2]
    linear_combination -twoCCosPhi * hab
  refine ⟨by rw [hr_comb]; nlinarith, ?_⟩
  rw [hr_comb]
  set d1 := σ₁ 0 - σ₁ 1
  set d2 := σ₂ 0 - σ₂ 1
  set t1 := 2 * σ₁ 2
  set t2 := 2 * σ₂ 2
  have hcs : (d1 * d2 + t1 * t2) ^ 2 ≤ (d1 ^ 2 + t1 ^ 2) * (d2 ^ 2 + t2 ^ 2) := by
    nlinarith [sq_nonneg (d1 * t2 - d2 * t1)]
  have hq1' : d1 ^ 2 + t1 ^ 2 ≤ r1 ^ 2 := by dsimp [d1, t1]; linarith
  have hq2' : d2 ^ 2 + t2 ^ 2 ≤ r2 ^ 2 := by dsimp [d2, t2]; linarith
  have hprod : (d1 ^ 2 + t1 ^ 2) * (d2 ^ 2 + t2 ^ 2) ≤ (r1 * r2) ^ 2 := by
    have hnn1 : 0 ≤ d1 ^ 2 + t1 ^ 2 := add_nonneg (sq_nonneg d1) (sq_nonneg t1)
    have hm1 := mul_le_mul_of_nonneg_left hq2' hnn1
    have hm2 := mul_le_mul_of_nonneg_right hq1' (sq_nonneg r2)
    have hsq : r1 ^ 2 * r2 ^ 2 = (r1 * r2) ^ 2 := by ring
    linarith
  have hdot : d1 * d2 + t1 * t2 ≤ r1 * r2 := by
    have hrr : 0 ≤ r1 * r2 := mul_nonneg hr1 hr2
    have hsq : (d1 * d2 + t1 * t2) ^ 2 ≤ (r1 * r2) ^ 2 := le_trans hcs hprod
    by_cases hneg : d1 * d2 + t1 * t2 ≤ 0
    · linarith
    · push Not at hneg
      nlinarith
  have hLHS : ((a • σ₁ + b • σ₂) 0 - (a • σ₁ + b • σ₂) 1) ^ 2 +
      4 * ((a • σ₁ + b • σ₂) 2) ^ 2 =
      a ^ 2 * (d1 ^ 2 + t1 ^ 2) + 2 * a * b * (d1 * d2 + t1 * t2) + b ^ 2 * (d2 ^ 2 + t2 ^ 2) := by
    simp only [Pi.add_apply, Pi.smul_apply, smul_eq_mul, d1, d2, t1, t2]; ring
  rw [hLHS]
  have hm_a := mul_le_mul_of_nonneg_left hq1' (sq_nonneg a)
  have hm_b := mul_le_mul_of_nonneg_left hq2' (sq_nonneg b)
  have hm_ab := mul_le_mul_of_nonneg_left hdot (mul_nonneg ha hb)
  have hRHS : (a * r1 + b * r2) ^ 2 = a ^ 2 * r1 ^ 2 + 2 * a * b * (r1 * r2) + b ^ 2 * r2 ^ 2 := by ring
  linarith

/-- **Theorem 9.7 (`yield3DVonMises_convex`):**
The 3D von Mises yield cylinder `6 J₂(σ) ≤ 2 Y²` is convex over `ℝ`. -/
theorem yield3DVonMises_convex (YSq : ℝ) :
    Convex ℝ { σ : Voigt6 | yield3DVonMises YSq σ } := by
  intro σ₁ h₁ σ₂ h₂ a b ha hb hab
  change sixJ2 σ₁ ≤ 2 * YSq at h₁
  change sixJ2 σ₂ ≤ 2 * YSq at h₂
  change sixJ2 (a • σ₁ + b • σ₂) ≤ 2 * YSq
  unfold sixJ2 at h₁ h₂ ⊢
  simp only [Pi.add_apply, Pi.smul_apply, smul_eq_mul]
  have h01 : (a * σ₁ 0 + b * σ₂ 0 - (a * σ₁ 1 + b * σ₂ 1)) ^ 2 ≤
      a * (σ₁ 0 - σ₁ 1) ^ 2 + b * (σ₂ 0 - σ₂ 1) ^ 2 := by
    have : a * σ₁ 0 + b * σ₂ 0 - (a * σ₁ 1 + b * σ₂ 1) =
        a * (σ₁ 0 - σ₁ 1) + b * (σ₂ 0 - σ₂ 1) := by ring
    rw [this]; exact sq_convex_comb_le ha hb hab
  have h12 : (a * σ₁ 1 + b * σ₂ 1 - (a * σ₁ 2 + b * σ₂ 2)) ^ 2 ≤
      a * (σ₁ 1 - σ₁ 2) ^ 2 + b * (σ₂ 1 - σ₂ 2) ^ 2 := by
    have : a * σ₁ 1 + b * σ₂ 1 - (a * σ₁ 2 + b * σ₂ 2) =
        a * (σ₁ 1 - σ₁ 2) + b * (σ₂ 1 - σ₂ 2) := by ring
    rw [this]; exact sq_convex_comb_le ha hb hab
  have h20 : (a * σ₁ 2 + b * σ₂ 2 - (a * σ₁ 0 + b * σ₂ 0)) ^ 2 ≤
      a * (σ₁ 2 - σ₁ 0) ^ 2 + b * (σ₂ 2 - σ₂ 0) ^ 2 := by
    have : a * σ₁ 2 + b * σ₂ 2 - (a * σ₁ 0 + b * σ₂ 0) =
        a * (σ₁ 2 - σ₁ 0) + b * (σ₂ 2 - σ₂ 0) := by ring
    rw [this]; exact sq_convex_comb_le ha hb hab
  have h3 := sq_convex_comb_le (u := σ₁ 3) (v := σ₂ 3) ha hb hab
  have h4 := sq_convex_comb_le (u := σ₁ 4) (v := σ₂ 4) ha hb hab
  have h5 := sq_convex_comb_le (u := σ₁ 5) (v := σ₂ 5) ha hb hab
  have h1 := mul_le_mul_of_nonneg_left h₁ ha
  have h2 := mul_le_mul_of_nonneg_left h₂ hb
  nlinarith

/-- **Theorem 9.8 (`yield3DDruckerPrager_convex`):**
The 3D Drucker–Prager SOCP cone (with explicit non-negative RHS `0 ≤ κ - α I₁(σ)`) is convex
over `ℝ`, proved purely algebraically via `sixJ2Bilin_cauchy_schwarz` with zero `Real.sqrt`. -/
theorem yield3DDruckerPrager_convex (kappa alpha : ℝ) :
    Convex ℝ { σ : Voigt6 | yield3DDruckerPrager kappa alpha σ } := by
  intro σ₁ h₁ σ₂ h₂ a b ha hb hab
  change yield3DDruckerPrager kappa alpha (a • σ₁ + b • σ₂)
  rcases h₁ with ⟨hr1, hq1⟩
  rcases h₂ with ⟨hr2, hq2⟩
  set r1 := kappa - alpha * trace3D σ₁
  set r2 := kappa - alpha * trace3D σ₂
  have hr_comb : kappa - alpha * trace3D (a • σ₁ + b • σ₂) = a * r1 + b * r2 := by
    simp only [r1, r2, trace3D, Pi.add_apply, Pi.smul_apply, smul_eq_mul]
    linear_combination -kappa * hab
  refine ⟨by rw [hr_comb]; nlinarith, ?_⟩
  rw [hr_comb]
  have hexp : sixJ2 (a • σ₁ + b • σ₂) =
      a ^ 2 * sixJ2 σ₁ + 2 * a * b * sixJ2Bilin σ₁ σ₂ + b ^ 2 * sixJ2 σ₂ := by
    unfold sixJ2 sixJ2Bilin
    simp only [Pi.add_apply, Pi.smul_apply, smul_eq_mul]
    ring
  rw [hexp]
  have hcs := sixJ2Bilin_cauchy_schwarz σ₁ σ₂
  have hprod : sixJ2 σ₁ * sixJ2 σ₂ ≤ (6 * r1 * r2) ^ 2 := by
    have hs1 := sixJ2_nonneg σ₁
    have hm1 := mul_le_mul_of_nonneg_left hq2 hs1
    have hm2 := mul_le_mul_of_nonneg_right hq1 (by nlinarith [sq_nonneg r2] : 0 ≤ 6 * r2 ^ 2)
    nlinarith
  have hbilin : sixJ2Bilin σ₁ σ₂ ≤ 6 * r1 * r2 := by
    have hrr : 0 ≤ 6 * r1 * r2 := by nlinarith [mul_nonneg hr1 hr2]
    by_cases hneg : sixJ2Bilin σ₁ σ₂ ≤ 0
    · linarith
    · push Not at hneg
      nlinarith
  have hm_a := mul_le_mul_of_nonneg_left hq1 (sq_nonneg a)
  have hm_b := mul_le_mul_of_nonneg_left hq2 (sq_nonneg b)
  have hm_ab := mul_le_mul_of_nonneg_left hbilin (mul_nonneg ha hb)
  nlinarith

/-- **Theorem 9.9 (`tri_vertices_yield_implies_pointwise`):**
Vertex-to-pointwise convexity on a 2D triangle: if `K` is convex and the 3 vertex stresses
`σ 0, σ 1, σ 2` lie in `K`, then the affine stress `λ₀ σ₀ + λ₁ σ₁ + λ₂ σ₂` lies in `K` at EVERY
point `(λ₀, λ₁, λ₂)` of the 2-simplex (`λ_k ≥ 0, λ₀ + λ₁ + λ₂ = 1`). -/
theorem tri_vertices_yield_implies_pointwise {K : Set Vec3} (hconv : Convex ℝ K)
    (σ : Fin 3 → Vec3) (hverts : ∀ k : Fin 3, σ k ∈ K)
    (l0 l1 l2 : ℝ) (hl0 : 0 ≤ l0) (hl1 : 0 ≤ l1) (hl2 : 0 ≤ l2) (hsum : l0 + l1 + l2 = 1) :
    l0 • σ 0 + l1 • σ 1 + l2 • σ 2 ∈ K := by
  by_cases h01 : l0 + l1 = 0
  · have hz0 : l0 = 0 := by linarith
    have hz1 : l1 = 0 := by linarith
    have hz2 : l2 = 1 := by linarith
    simpa [hz0, hz1, hz2] using hverts 2
  · have hpos : 0 < l0 + l1 := lt_of_le_of_ne (by linarith) (Ne.symm h01)
    have hmid : (l0 / (l0 + l1)) • σ 0 + (l1 / (l0 + l1)) • σ 1 ∈ K :=
      hconv (hverts 0) (hverts 1) (div_nonneg hl0 (le_of_lt hpos))
        (div_nonneg hl1 (le_of_lt hpos)) (by field_simp [ne_of_gt hpos])
    have hcomb := hconv hmid (hverts 2) (le_of_lt hpos) hl2 hsum
    have heq : (l0 + l1) • ((l0 / (l0 + l1)) • σ 0 + (l1 / (l0 + l1)) • σ 1) + l2 • σ 2 =
        l0 • σ 0 + l1 • σ 1 + l2 • σ 2 := by
      ext i
      simp only [Pi.add_apply, Pi.smul_apply, smul_eq_mul]
      field_simp [ne_of_gt hpos]
    rwa [heq] at hcomb

/-- **Theorem 9.10 (`tet_vertices_yield_implies_pointwise`):**
Vertex-to-pointwise convexity on a 3D tetrahedron: if `K` is convex and all 4 vertex stresses
`σ 0, σ 1, σ 2, σ 3` lie in `K`, then `λ₀ σ₀ + λ₁ σ₁ + λ₂ σ₂ + λ₃ σ₃ ∈ K` at EVERY point
`(λ₀, λ₁, λ₂, λ₃)` of the 3-simplex (`λ_k ≥ 0, λ₀ + λ₁ + λ₂ + λ₃ = 1`). -/
theorem tet_vertices_yield_implies_pointwise {K : Set Voigt6} (hconv : Convex ℝ K)
    (σ : Fin 4 → Voigt6) (hverts : ∀ k : Fin 4, σ k ∈ K)
    (l0 l1 l2 l3 : ℝ) (hl0 : 0 ≤ l0) (hl1 : 0 ≤ l1) (hl2 : 0 ≤ l2) (hl3 : 0 ≤ l3)
    (hsum : l0 + l1 + l2 + l3 = 1) :
    l0 • σ 0 + l1 • σ 1 + l2 • σ 2 + l3 • σ 3 ∈ K := by
  by_cases h012 : l0 + l1 + l2 = 0
  · have hz0 : l0 = 0 := by linarith
    have hz1 : l1 = 0 := by linarith
    have hz2 : l2 = 0 := by linarith
    have hz3 : l3 = 1 := by linarith
    simpa [hz0, hz1, hz2, hz3] using hverts 3
  · have hpos : 0 < l0 + l1 + l2 := lt_of_le_of_ne (by linarith) (Ne.symm h012)
    have hface : (l0 / (l0 + l1 + l2)) • σ 0 + (l1 / (l0 + l1 + l2)) • σ 1 +
        (l2 / (l0 + l1 + l2)) • σ 2 ∈ K := by
      by_cases h01 : l0 + l1 = 0
      · have hz0 : l0 = 0 := by linarith
        have hz1 : l1 = 0 := by linarith
        have h2eq : l2 / (l0 + l1 + l2) = 1 := by
          rw [hz0, hz1, zero_add, zero_add]
          exact div_self (by linarith)
        have hcomb2 : (l0 / (l0 + l1 + l2)) • σ 0 + (l1 / (l0 + l1 + l2)) • σ 1 +
            (l2 / (l0 + l1 + l2)) • σ 2 = σ 2 := by
          ext i
          simp only [Pi.add_apply, Pi.smul_apply, smul_eq_mul]
          rw [h2eq, hz0, hz1]
          simp
        rw [hcomb2]
        exact hverts 2
      · have hpos01 : 0 < l0 + l1 := lt_of_le_of_ne (by linarith) (Ne.symm h01)
        have h01m : (l0 / (l0 + l1)) • σ 0 + (l1 / (l0 + l1)) • σ 1 ∈ K :=
          hconv (hverts 0) (hverts 1) (div_nonneg hl0 (le_of_lt hpos01))
            (div_nonneg hl1 (le_of_lt hpos01)) (by field_simp [ne_of_gt hpos01])
        have h12m := hconv h01m (hverts 2)
          (div_nonneg (le_of_lt hpos01) (le_of_lt hpos))
          (div_nonneg hl2 (le_of_lt hpos))
          (by field_simp [ne_of_gt hpos])
        have heq1 : ((l0 + l1) / (l0 + l1 + l2)) • ((l0 / (l0 + l1)) • σ 0 + (l1 / (l0 + l1)) • σ 1) +
            (l2 / (l0 + l1 + l2)) • σ 2 =
            (l0 / (l0 + l1 + l2)) • σ 0 + (l1 / (l0 + l1 + l2)) • σ 1 + (l2 / (l0 + l1 + l2)) • σ 2 := by
          ext i
          simp only [Pi.add_apply, Pi.smul_apply, smul_eq_mul]
          field_simp [ne_of_gt hpos01, ne_of_gt hpos]
        rwa [heq1] at h12m
    have hcomb := hconv hface (hverts 3) (le_of_lt hpos) hl3 hsum
    have heq2 : (l0 + l1 + l2) • ((l0 / (l0 + l1 + l2)) • σ 0 + (l1 / (l0 + l1 + l2)) • σ 1 +
          (l2 / (l0 + l1 + l2)) • σ 2) + l3 • σ 3 =
        l0 • σ 0 + l1 • σ 1 + l2 • σ 2 + l3 • σ 3 := by
      ext i
      simp only [Pi.add_apply, Pi.smul_apply, smul_eq_mul]
      field_simp [ne_of_gt hpos]
    rwa [heq2] at hcomb

/-! ### 3. 2D & 3D Mesh Continuum Limit Analysis Reusing `MeshEquilibrated` & `Mesh3DEquilibrated` -/

/-- Componentwise boundary condition for a 2D continuum limit analysis problem:
either fixed zero velocity (`dirichlet`), or dead + `lam *` live affine edge traction. -/
inductive LimitEdgeCompBC2D
  | dirichlet
  | neumann (wDeadP wDeadQ wLiveP wLiveQ : ℝ)

/-- Evaluate `LimitEdgeCompBC2D` at load multiplier `lam` as a standard `EdgeCompBC`. -/
def LimitEdgeCompBC2D.atLam (lam : ℝ) : LimitEdgeCompBC2D → EdgeCompBC
  | .dirichlet => .dirichlet
  | .neumann dP dQ lP lQ => .neumann (dP + lam * lP) (dQ + lam * lQ)

/-- Dead-load component of `LimitEdgeCompBC2D`. -/
def LimitEdgeCompBC2D.deadPart : LimitEdgeCompBC2D → EdgeCompBC
  | .dirichlet => .dirichlet
  | .neumann dP dQ _ _ => .neumann dP dQ

/-- Live-load component of `LimitEdgeCompBC2D`. -/
def LimitEdgeCompBC2D.livePart : LimitEdgeCompBC2D → EdgeCompBC
  | .dirichlet => .dirichlet
  | .neumann _ _ lP lQ => .neumann lP lQ

/-- Half-edge topological role for a 2D continuum limit analysis mesh. -/
inductive LimitHalfEdgeRole2D (m : Nat)
  | interior (mateT : Fin m) (mateK : Fin 3)
  | boundary (bcX bcY : LimitEdgeCompBC2D)

def LimitHalfEdgeRole2D.atLam {m : Nat} (lam : ℝ) : LimitHalfEdgeRole2D m → HalfEdgeRole m
  | .interior t' k' => .interior t' k'
  | .boundary bcX bcY => .boundary (bcX.atLam lam) (bcY.atLam lam)

/-- Complete 2D triangular continuum limit analysis problem with dead + proportional live loads
and homogeneous velocity Dirichlet supports (`uBar = 0`), instantiating `TriMesh2D n m` at any `lam`. -/
structure LimitProblem2D (n m : Nat) where
  coords : Fin n → Vec2
  vIdx : Fin m → Fin 3 → Fin n
  mIdx : Fin m → Fin 3 → Fin n
  area_pos : ∀ t : Fin m, 0 < (TriGeom.mk (fun k => coords (vIdx t k))).doubleArea
  mid_geom : ∀ (t : Fin m) (k : Fin 3) (c : Fin 2),
    2 * coords (mIdx t k) c =
      coords (vIdx t (next3 k)) c + coords (vIdx t (prev3 k)) c
  bodyDead : Fin m → Vec2
  bodyLive : Fin m → Vec2
  fix : Fin n → Fin 2 → Bool
  role : Fin m → Fin 3 → LimitHalfEdgeRole2D m
  yieldSet : Set Vec3
  yield_convex : Convex ℝ yieldSet

/-- Instantiate `LimitProblem2D` at load multiplier `lam` as a standard `TriMesh2D n m`
(with homogeneous Dirichlet supports `uBar = 0`). -/
def LimitProblem2D.toMesh {n m : Nat} (P : LimitProblem2D n m) (lam : ℝ) : TriMesh2D n m where
  coords := P.coords
  vIdx := P.vIdx
  mIdx := P.mIdx
  body := fun t c => P.bodyDead t c + lam * P.bodyLive t c
  role := fun t k => (P.role t k).atLam lam
  fix := P.fix
  uBar := fun _ _ => 0
  area_pos := P.area_pos

/-- Dead external power `L_0(v)` on a 2D continuum limit mesh. -/
def LimitProblem2D.deadWork {n m : Nat} (P : LimitProblem2D n m) (v : Fin n → Vec2) : ℝ :=
  meshExternalWork (P.toMesh 0) v

/-- Live external power `L_1(v)` on a 2D continuum limit mesh. -/
def LimitProblem2D.liveWork {n m : Nat} (P : LimitProblem2D n m) (v : Fin n → Vec2) : ℝ :=
  meshExternalWork (P.toMesh 1) v - meshExternalWork (P.toMesh 0) v

/-- Total internal plastic power `∑_T ∫_T σ_T : ε(v) dA` on a 2D mesh. -/
def LimitProblem2D.internalPower {n m : Nat} (P : LimitProblem2D n m)
    (σ : Fin m → Fin 3 → Vec3) (v : Fin n → Vec2) : ℝ :=
  ∑ t : Fin m, triVirtualWork ((P.toMesh 0).tri t) (σ t)
    (fun j => v (P.vIdx t j)) (fun j => v (P.mIdx t j))

/-- A 2D piecewise-affine stress field is vertex-yield-admissible (hence pointwise admissible on
every triangle by `tri_vertices_yield_implies_pointwise`). -/
def LimitProblem2D.YieldAdmissible {n m : Nat} (P : LimitProblem2D n m)
    (σ : Fin m → Fin 3 → Vec3) : Prop :=
  ∀ (t : Fin m) (k : Fin 3), σ t k ∈ P.yieldSet

/-- Extended-real 2D mesh static limit multiplier over equilibrated, pointwise yield-admissible
piecewise-affine stress fields. -/
def LimitProblem2D.staticMultiplier {n m : Nat} (P : LimitProblem2D n m) : EReal :=
  sSup { x : EReal | ∃ lam : ℝ, x = (lam : EReal) ∧ ∃ σ : Fin m → Fin 3 → Vec3,
    P.YieldAdmissible σ ∧ MeshEquilibrated (P.toMesh lam) σ }

lemma LimitProblem2D.externalWork_linear {n m : Nat} (P : LimitProblem2D n m)
    (lam : ℝ) (v : Fin n → Vec2) :
    meshExternalWork (P.toMesh lam) v = P.deadWork v + lam * P.liveWork v := by
  unfold LimitProblem2D.deadWork LimitProblem2D.liveWork meshExternalWork
  have hbody : ∀ t : Fin m,
      triBodyWork ((P.toMesh lam).tri t) ((P.toMesh lam).body t) (fun k => v (P.mIdx t k)) =
      triBodyWork ((P.toMesh 0).tri t) ((P.toMesh 0).body t) (fun k => v (P.mIdx t k)) +
      lam * (triBodyWork ((P.toMesh 1).tri t) ((P.toMesh 1).body t) (fun k => v (P.mIdx t k)) -
             triBodyWork ((P.toMesh 0).tri t) ((P.toMesh 0).body t) (fun k => v (P.mIdx t k))) := by
    intro t
    dsimp [triBodyWork, TriMesh2D.tri, LimitProblem2D.toMesh, dot2]
    ring
  have hedge : ∀ (t : Fin m) (k : Fin 3),
      (match (P.toMesh lam).role t k with
       | .interior _ _ => (0 : ℝ)
       | .boundary bcX bcY =>
         edgeCompNeumannWork (v ((P.toMesh lam).edgeStart t k) 0) (v ((P.toMesh lam).edgeMid t k) 0) (v ((P.toMesh lam).edgeEnd t k) 0) bcX +
         edgeCompNeumannWork (v ((P.toMesh lam).edgeStart t k) 1) (v ((P.toMesh lam).edgeMid t k) 1) (v ((P.toMesh lam).edgeEnd t k) 1) bcY) =
      (match (P.toMesh 0).role t k with
       | .interior _ _ => (0 : ℝ)
       | .boundary bcX bcY =>
         edgeCompNeumannWork (v ((P.toMesh 0).edgeStart t k) 0) (v ((P.toMesh 0).edgeMid t k) 0) (v ((P.toMesh 0).edgeEnd t k) 0) bcX +
         edgeCompNeumannWork (v ((P.toMesh 0).edgeStart t k) 1) (v ((P.toMesh 0).edgeMid t k) 1) (v ((P.toMesh 0).edgeEnd t k) 1) bcY) +
      lam * ((match (P.toMesh 1).role t k with
       | .interior _ _ => (0 : ℝ)
       | .boundary bcX bcY =>
         edgeCompNeumannWork (v ((P.toMesh 1).edgeStart t k) 0) (v ((P.toMesh 1).edgeMid t k) 0) (v ((P.toMesh 1).edgeEnd t k) 0) bcX +
         edgeCompNeumannWork (v ((P.toMesh 1).edgeStart t k) 1) (v ((P.toMesh 1).edgeMid t k) 1) (v ((P.toMesh 1).edgeEnd t k) 1) bcY) -
       (match (P.toMesh 0).role t k with
       | .interior _ _ => (0 : ℝ)
       | .boundary bcX bcY =>
         edgeCompNeumannWork (v ((P.toMesh 0).edgeStart t k) 0) (v ((P.toMesh 0).edgeMid t k) 0) (v ((P.toMesh 0).edgeEnd t k) 0) bcX +
         edgeCompNeumannWork (v ((P.toMesh 0).edgeStart t k) 1) (v ((P.toMesh 0).edgeMid t k) 1) (v ((P.toMesh 0).edgeEnd t k) 1) bcY)) := by
    intro t k
    dsimp only [LimitProblem2D.toMesh, TriMesh2D.edgeStart, TriMesh2D.edgeMid, TriMesh2D.edgeEnd]
    cases P.role t k with
    | interior _ _ => simp [LimitHalfEdgeRole2D.atLam]
    | boundary bcX bcY =>
      cases bcX <;> cases bcY <;>
        simp [LimitHalfEdgeRole2D.atLam, LimitEdgeCompBC2D.atLam, edgeCompNeumannWork, edgeCompWork] <;> ring
  have hsum_body :
      (∑ t : Fin m, triBodyWork ((P.toMesh lam).tri t) ((P.toMesh lam).body t) (fun k => v (P.mIdx t k))) =
      (∑ t : Fin m, triBodyWork ((P.toMesh 0).tri t) ((P.toMesh 0).body t) (fun k => v (P.mIdx t k))) +
      lam * ((∑ t : Fin m, triBodyWork ((P.toMesh 1).tri t) ((P.toMesh 1).body t) (fun k => v (P.mIdx t k))) -
             (∑ t : Fin m, triBodyWork ((P.toMesh 0).tri t) ((P.toMesh 0).body t) (fun k => v (P.mIdx t k)))) := by
    calc (∑ t : Fin m, triBodyWork ((P.toMesh lam).tri t) ((P.toMesh lam).body t) (fun k => v (P.mIdx t k)))
      _ = ∑ t : Fin m, (triBodyWork ((P.toMesh 0).tri t) ((P.toMesh 0).body t) (fun k => v (P.mIdx t k)) +
          lam * (triBodyWork ((P.toMesh 1).tri t) ((P.toMesh 1).body t) (fun k => v (P.mIdx t k)) -
                 triBodyWork ((P.toMesh 0).tri t) ((P.toMesh 0).body t) (fun k => v (P.mIdx t k)))) :=
        Finset.sum_congr rfl (fun t _ => hbody t)
      _ = _ := by rw [Finset.sum_add_distrib, ← Finset.mul_sum, Finset.sum_sub_distrib]
  have hsum_edge :
      (∑ t : Fin m, ∑ k : Fin 3,
        match (P.toMesh lam).role t k with
        | .interior _ _ => (0 : ℝ)
        | .boundary bcX bcY =>
          edgeCompNeumannWork (v ((P.toMesh lam).edgeStart t k) 0) (v ((P.toMesh lam).edgeMid t k) 0) (v ((P.toMesh lam).edgeEnd t k) 0) bcX +
          edgeCompNeumannWork (v ((P.toMesh lam).edgeStart t k) 1) (v ((P.toMesh lam).edgeMid t k) 1) (v ((P.toMesh lam).edgeEnd t k) 1) bcY) =
      (∑ t : Fin m, ∑ k : Fin 3,
        match (P.toMesh 0).role t k with
        | .interior _ _ => (0 : ℝ)
        | .boundary bcX bcY =>
          edgeCompNeumannWork (v ((P.toMesh 0).edgeStart t k) 0) (v ((P.toMesh 0).edgeMid t k) 0) (v ((P.toMesh 0).edgeEnd t k) 0) bcX +
          edgeCompNeumannWork (v ((P.toMesh 0).edgeStart t k) 1) (v ((P.toMesh 0).edgeMid t k) 1) (v ((P.toMesh 0).edgeEnd t k) 1) bcY) +
      lam * ((∑ t : Fin m, ∑ k : Fin 3,
        match (P.toMesh 1).role t k with
        | .interior _ _ => (0 : ℝ)
        | .boundary bcX bcY =>
          edgeCompNeumannWork (v ((P.toMesh 1).edgeStart t k) 0) (v ((P.toMesh 1).edgeMid t k) 0) (v ((P.toMesh 1).edgeEnd t k) 0) bcX +
          edgeCompNeumannWork (v ((P.toMesh 1).edgeStart t k) 1) (v ((P.toMesh 1).edgeMid t k) 1) (v ((P.toMesh 1).edgeEnd t k) 1) bcY) -
        (∑ t : Fin m, ∑ k : Fin 3,
        match (P.toMesh 0).role t k with
        | .interior _ _ => (0 : ℝ)
        | .boundary bcX bcY =>
          edgeCompNeumannWork (v ((P.toMesh 0).edgeStart t k) 0) (v ((P.toMesh 0).edgeMid t k) 0) (v ((P.toMesh 0).edgeEnd t k) 0) bcX +
          edgeCompNeumannWork (v ((P.toMesh 0).edgeStart t k) 1) (v ((P.toMesh 0).edgeMid t k) 1) (v ((P.toMesh 0).edgeEnd t k) 1) bcY)) := by
    calc (∑ t : Fin m, ∑ k : Fin 3,
          match (P.toMesh lam).role t k with
          | .interior _ _ => (0 : ℝ)
          | .boundary bcX bcY =>
            edgeCompNeumannWork (v ((P.toMesh lam).edgeStart t k) 0) (v ((P.toMesh lam).edgeMid t k) 0) (v ((P.toMesh lam).edgeEnd t k) 0) bcX +
            edgeCompNeumannWork (v ((P.toMesh lam).edgeStart t k) 1) (v ((P.toMesh lam).edgeMid t k) 1) (v ((P.toMesh lam).edgeEnd t k) 1) bcY)
      _ = ∑ t : Fin m, ∑ k : Fin 3,
          ((match (P.toMesh 0).role t k with
            | .interior _ _ => (0 : ℝ)
            | .boundary bcX bcY =>
              edgeCompNeumannWork (v ((P.toMesh 0).edgeStart t k) 0) (v ((P.toMesh 0).edgeMid t k) 0) (v ((P.toMesh 0).edgeEnd t k) 0) bcX +
              edgeCompNeumannWork (v ((P.toMesh 0).edgeStart t k) 1) (v ((P.toMesh 0).edgeMid t k) 1) (v ((P.toMesh 0).edgeEnd t k) 1) bcY) +
           lam * ((match (P.toMesh 1).role t k with
            | .interior _ _ => (0 : ℝ)
            | .boundary bcX bcY =>
              edgeCompNeumannWork (v ((P.toMesh 1).edgeStart t k) 0) (v ((P.toMesh 1).edgeMid t k) 0) (v ((P.toMesh 1).edgeEnd t k) 0) bcX +
              edgeCompNeumannWork (v ((P.toMesh 1).edgeStart t k) 1) (v ((P.toMesh 1).edgeMid t k) 1) (v ((P.toMesh 1).edgeEnd t k) 1) bcY) -
            (match (P.toMesh 0).role t k with
            | .interior _ _ => (0 : ℝ)
            | .boundary bcX bcY =>
              edgeCompNeumannWork (v ((P.toMesh 0).edgeStart t k) 0) (v ((P.toMesh 0).edgeMid t k) 0) (v ((P.toMesh 0).edgeEnd t k) 0) bcX +
              edgeCompNeumannWork (v ((P.toMesh 0).edgeStart t k) 1) (v ((P.toMesh 0).edgeMid t k) 1) (v ((P.toMesh 0).edgeEnd t k) 1) bcY))) :=
        Finset.sum_congr rfl (fun t _ => Finset.sum_congr rfl (fun k _ => hedge t k))
      _ = _ := by simp_rw [Finset.sum_add_distrib, ← Finset.mul_sum, Finset.sum_sub_distrib]
  let bodyW : ℝ → ℝ := fun μ =>
    ∑ t : Fin m, triBodyWork ((P.toMesh μ).tri t) ((P.toMesh μ).body t) (fun k => v ((P.toMesh μ).mIdx t k))
  let edgeW : ℝ → ℝ := fun μ =>
    ∑ t : Fin m, ∑ k : Fin 3,
      match (P.toMesh μ).role t k with
      | .interior _ _ => (0 : ℝ)
      | .boundary bcX bcY =>
        edgeCompNeumannWork (v ((P.toMesh μ).edgeStart t k) 0) (v ((P.toMesh μ).edgeMid t k) 0) (v ((P.toMesh μ).edgeEnd t k) 0) bcX +
        edgeCompNeumannWork (v ((P.toMesh μ).edgeStart t k) 1) (v ((P.toMesh μ).edgeMid t k) 1) (v ((P.toMesh μ).edgeEnd t k) 1) bcY
  change bodyW lam + edgeW lam = (bodyW 0 + edgeW 0) + lam * ((bodyW 1 + edgeW 1) - (bodyW 0 + edgeW 0))
  have hb : bodyW lam = bodyW 0 + lam * (bodyW 1 - bodyW 0) := hsum_body
  have he : edgeW lam = edgeW 0 + lam * (edgeW 1 - edgeW 0) := hsum_edge
  linarith

/-- **Theorem 9.11 (`mesh2d_limit_virtual_work_and_weak_duality`):**
Directly reuses `mesh_equilibrated_virtual_work` from `MeshEquilibrium.lean`!
For ANY 2D `MeshEquilibrated (P.toMesh lam) σ` with vertex-yield-admissible `σ`, and ANY
homogeneous kinematically admissible velocity `v` (`v = 0` on fixed Dirichlet DOFs):
1. Exact global virtual power: `P.internalPower σ v = P.deadWork v + lam * P.liveWork v`;
2. Pointwise continuum yield admissibility at every barycentric point of every triangle;
3. Static–kinematic weak duality: if `P.liveWork v > 0` and `P.internalPower σ v ≤ Dv`, then
   `lam ≤ (Dv - P.deadWork v) / P.liveWork v` (and `(lam : EReal) ≤ P.staticMultiplier`). -/
theorem mesh2d_limit_virtual_work_and_weak_duality {n m : Nat} (P : LimitProblem2D n m)
    (lam : ℝ) (σ : Fin m → Fin 3 → Vec3)
    (hyield : P.YieldAdmissible σ)
    (heq : MeshEquilibrated (P.toMesh lam) σ) :
    (lam : EReal) ≤ P.staticMultiplier ∧
    (∀ (t : Fin m) (l0 l1 l2 : ℝ), 0 ≤ l0 → 0 ≤ l1 → 0 ≤ l2 → l0 + l1 + l2 = 1 →
      l0 • σ t 0 + l1 • σ t 1 + l2 • σ t 2 ∈ P.yieldSet) ∧
    (∀ v : Fin n → Vec2, (∀ i c, P.fix i c = true → v i c = 0) →
      P.internalPower σ v = P.deadWork v + lam * P.liveWork v) ∧
    (∀ (v : Fin n → Vec2) (Dv : ℝ),
      (∀ i c, P.fix i c = true → v i c = 0) →
      0 < P.liveWork v → P.internalPower σ v ≤ Dv →
      lam ≤ (Dv - P.deadWork v) / P.liveWork v) := by
  have hvw : ∀ v : Fin n → Vec2, (∀ i c, P.fix i c = true → v i c = 0) →
      P.internalPower σ v = P.deadWork v + lam * P.liveWork v := by
    intro v hkin
    have h1 := mesh_equilibrated_virtual_work (P.toMesh lam) σ heq v
    have hkinM : (P.toMesh lam).KinAdmissible v := fun i c hf => hkin i c hf
    have hhomM : (P.toMesh lam).HomogeneousDirichlet := fun _ _ _ => rfl
    have hd0 : meshDirichletWork (P.toMesh lam) σ v = 0 := by
      rw [meshDirichletWork_eq_uBar (P.toMesh lam) σ heq v hkinM]
      exact meshDirichletWork_zero_of_homogeneous (P.toMesh lam) σ heq hhomM
    rw [hd0, add_zero, P.externalWork_linear lam v] at h1
    exact h1
  refine ⟨le_sSup ⟨lam, rfl, σ, hyield, heq⟩,
    fun t l0 l1 l2 h0 h1 h2 hs =>
      tri_vertices_yield_implies_pointwise P.yield_convex (σ t) (hyield t) l0 l1 l2 h0 h1 h2 hs,
    hvw, ?_⟩
  intro v Dv hkin hL1 hD
  have h1 := hvw v hkin
  have h2 : lam * P.liveWork v ≤ Dv - P.deadWork v := by linarith
  exact (le_div_iff₀ hL1).mpr h2

/-! ### 4. 3D Tetrahedral Continuum Limit Analysis Reusing `Mesh3DEquilibrated` -/

/-- Componentwise boundary condition on a 3D triangular face for continuum limit analysis:
fixed zero velocity (`dirichlet`) or dead + `lam *` live area-weighted affine traction. -/
inductive LimitFaceCompBC3D
  | dirichlet
  | neumann (wDead0 wDead1 wDead2 wLive0 wLive1 wLive2 : ℝ)

def LimitFaceCompBC3D.atLam (lam : ℝ) : LimitFaceCompBC3D → FaceCompBC3D
  | .dirichlet => .dirichlet
  | .neumann d0 d1 d2 l0 l1 l2 => .neumann (d0 + lam * l0) (d1 + lam * l1) (d2 + lam * l2)

/-- Half-face topological role for a 3D continuum limit analysis mesh. -/
inductive LimitHalfFaceRole3D (m : Nat)
  | interior (mateT : Fin m) (mateF : Fin 4) (p0 p1 p2 : Fin 3)
  | boundary (bcX bcY bcZ : LimitFaceCompBC3D)

def LimitHalfFaceRole3D.atLam {m : Nat} (lam : ℝ) : LimitHalfFaceRole3D m → HalfFaceRole3D m
  | .interior t' f' p0 p1 p2 => .interior t' f' p0 p1 p2
  | .boundary bcX bcY bcZ => .boundary (bcX.atLam lam) (bcY.atLam lam) (bcZ.atLam lam)

/-- Complete 3D tetrahedral continuum limit analysis problem with dead + proportional live loads,
odd-permutation interior face pairings (`ν' = -ν`), and homogeneous velocity Dirichlet supports
(`uBar = 0`), instantiating `TetMesh3D n m` at any multiplier `lam`. -/
structure LimitProblem3D (n m : Nat) where
  coords : Fin n → Vec3D
  vIdx : Fin m → Fin 4 → Fin n
  vol_pos : ∀ t : Fin m, 0 < ({ v := fun k => coords (vIdx t k) } : TetGeom).sixVol
  bodyDead : Fin m → Vec3D
  bodyLive : Fin m → Vec3D
  fix : Fin n → Fin 3 → Bool
  role : Fin m → Fin 4 → LimitHalfFaceRole3D m
  interior_symm : ∀ (t : Fin m) (f : Fin 4) (t' : Fin m) (f' : Fin 4) (p0 p1 p2 : Fin 3),
    role t f = .interior t' f' p0 p1 p2 →
    ∃ q0 q1 q2 : Fin 3,
      role t' f' = .interior t f q0 q1 q2 ∧
      vIdx t (tetFaceVerts f 0) = vIdx t' (tetFaceVerts f' p0) ∧
      vIdx t (tetFaceVerts f 1) = vIdx t' (tetFaceVerts f' p1) ∧
      vIdx t (tetFaceVerts f 2) = vIdx t' (tetFaceVerts f' p2) ∧
      p0 ≠ p1 ∧ p1 ≠ p2 ∧ p0 ≠ p2 ∧ isOddPerm3 p0 p1 p2
  boundary_dirichlet_fixed : ∀ (t : Fin m) (f : Fin 4) (bcX bcY bcZ : LimitFaceCompBC3D),
    role t f = .boundary bcX bcY bcZ →
    (bcX = .dirichlet → ∀ k : Fin 3, fix (vIdx t (tetFaceVerts f k)) 0 = true) ∧
    (bcY = .dirichlet → ∀ k : Fin 3, fix (vIdx t (tetFaceVerts f k)) 1 = true) ∧
    (bcZ = .dirichlet → ∀ k : Fin 3, fix (vIdx t (tetFaceVerts f k)) 2 = true)
  yieldSet : Set Voigt6
  yield_convex : Convex ℝ yieldSet

/-- Instantiate `LimitProblem3D` at multiplier `lam` as a standard `TetMesh3D n m`. -/
def LimitProblem3D.toMesh {n m : Nat} (P : LimitProblem3D n m) (lam : ℝ) : TetMesh3D n m where
  coords := P.coords
  vIdx := P.vIdx
  vol_pos := P.vol_pos
  body := fun t c => P.bodyDead t c + lam * P.bodyLive t c
  fix := P.fix
  uBar := fun _ _ => 0
  role := fun t f => (P.role t f).atLam lam
  interior_symm := fun t f t' f' p0 p1 p2 hr => by
    cases h : P.role t f with
    | boundary _ _ _ => simp [h, LimitHalfFaceRole3D.atLam] at hr
    | interior mt mf r0 r1 r2 =>
      simp only [h, LimitHalfFaceRole3D.atLam, HalfFaceRole3D.interior.injEq] at hr
      rcases hr with ⟨rfl, rfl, rfl, rfl, rfl⟩
      rcases P.interior_symm t f mt mf r0 r1 r2 h with
        ⟨q0, q1, q2, h', hv0, hv1, hv2, h01, h12, h02, hodd⟩
      exact ⟨q0, q1, q2, by simp [h', LimitHalfFaceRole3D.atLam], hv0, hv1, hv2, h01, h12, h02, hodd⟩
  boundary_dirichlet_fixed := fun t f bcX bcY bcZ hr => by
    cases h : P.role t f with
    | interior _ _ _ _ _ => simp [h, LimitHalfFaceRole3D.atLam] at hr
    | boundary bX bY bZ =>
      simp only [h, LimitHalfFaceRole3D.atLam, HalfFaceRole3D.boundary.injEq] at hr
      rcases hr with ⟨rfl, rfl, rfl⟩
      rcases P.boundary_dirichlet_fixed t f bX bY bZ h with ⟨hx, hy, hz⟩
      refine ⟨fun hdx => ?_, fun hdy => ?_, fun hdz => ?_⟩
      · cases bX with
        | dirichlet => exact hx rfl
        | neumann _ _ _ _ _ _ => simp [LimitFaceCompBC3D.atLam] at hdx
      · cases bY with
        | dirichlet => exact hy rfl
        | neumann _ _ _ _ _ _ => simp [LimitFaceCompBC3D.atLam] at hdy
      · cases bZ with
        | dirichlet => exact hz rfl
        | neumann _ _ _ _ _ _ => simp [LimitFaceCompBC3D.atLam] at hdz

def LimitProblem3D.deadWork {n m : Nat} (P : LimitProblem3D n m) (v : Fin n → Vec3D) : ℝ :=
  mesh3DExternalWork (P.toMesh 0) v

def LimitProblem3D.liveWork {n m : Nat} (P : LimitProblem3D n m) (v : Fin n → Vec3D) : ℝ :=
  mesh3DExternalWork (P.toMesh 1) v - mesh3DExternalWork (P.toMesh 0) v

def LimitProblem3D.internalPower {n m : Nat} (P : LimitProblem3D n m)
    (σ : MeshStress3D m) (v : Fin n → Vec3D) : ℝ :=
  ∑ t : Fin m, ((P.toMesh 0).tet t).p1InternalWork (σ t) ((P.toMesh 0).tetDisp v t)

def LimitProblem3D.YieldAdmissible {n m : Nat} (P : LimitProblem3D n m)
    (σ : MeshStress3D m) : Prop :=
  ∀ (t : Fin m) (k : Fin 4), σ t k ∈ P.yieldSet

def LimitProblem3D.staticMultiplier {n m : Nat} (P : LimitProblem3D n m) : EReal :=
  sSup { x : EReal | ∃ lam : ℝ, x = (lam : EReal) ∧ ∃ σ : MeshStress3D m,
    P.YieldAdmissible σ ∧ Mesh3DEquilibrated (P.toMesh lam) σ }

lemma LimitProblem3D.externalWork_linear {n m : Nat} (P : LimitProblem3D n m)
    (lam : ℝ) (v : Fin n → Vec3D) :
    mesh3DExternalWork (P.toMesh lam) v = P.deadWork v + lam * P.liveWork v := by
  unfold LimitProblem3D.deadWork LimitProblem3D.liveWork mesh3DExternalWork
  have hterm : ∀ t : Fin m,
      (((P.toMesh lam).tet t).p1VolumeWork ((P.toMesh lam).body t) ((P.toMesh lam).tetDisp v t) +
        ∑ f : Fin 4,
          match (P.toMesh lam).role t f with
          | .interior _ _ _ _ _ => (0 : ℝ)
          | .boundary bcX bcY bcZ =>
            let u0 := v ((P.toMesh lam).vIdx t (tetFaceVerts f 0))
            let u1 := v ((P.toMesh lam).vIdx t (tetFaceVerts f 1))
            let u2 := v ((P.toMesh lam).vIdx t (tetFaceVerts f 2))
            faceNeumannCompWork3D bcX (u0 0) (u1 0) (u2 0) +
            faceNeumannCompWork3D bcY (u0 1) (u1 1) (u2 1) +
            faceNeumannCompWork3D bcZ (u0 2) (u1 2) (u2 2)) =
      (((P.toMesh 0).tet t).p1VolumeWork ((P.toMesh 0).body t) ((P.toMesh 0).tetDisp v t) +
        ∑ f : Fin 4,
          match (P.toMesh 0).role t f with
          | .interior _ _ _ _ _ => (0 : ℝ)
          | .boundary bcX bcY bcZ =>
            let u0 := v ((P.toMesh 0).vIdx t (tetFaceVerts f 0))
            let u1 := v ((P.toMesh 0).vIdx t (tetFaceVerts f 1))
            let u2 := v ((P.toMesh 0).vIdx t (tetFaceVerts f 2))
            faceNeumannCompWork3D bcX (u0 0) (u1 0) (u2 0) +
            faceNeumannCompWork3D bcY (u0 1) (u1 1) (u2 1) +
            faceNeumannCompWork3D bcZ (u0 2) (u1 2) (u2 2)) +
      lam * ((((P.toMesh 1).tet t).p1VolumeWork ((P.toMesh 1).body t) ((P.toMesh 1).tetDisp v t) +
        ∑ f : Fin 4,
          match (P.toMesh 1).role t f with
          | .interior _ _ _ _ _ => (0 : ℝ)
          | .boundary bcX bcY bcZ =>
            let u0 := v ((P.toMesh 1).vIdx t (tetFaceVerts f 0))
            let u1 := v ((P.toMesh 1).vIdx t (tetFaceVerts f 1))
            let u2 := v ((P.toMesh 1).vIdx t (tetFaceVerts f 2))
            faceNeumannCompWork3D bcX (u0 0) (u1 0) (u2 0) +
            faceNeumannCompWork3D bcY (u0 1) (u1 1) (u2 1) +
            faceNeumannCompWork3D bcZ (u0 2) (u1 2) (u2 2)) -
       (((P.toMesh 0).tet t).p1VolumeWork ((P.toMesh 0).body t) ((P.toMesh 0).tetDisp v t) +
        ∑ f : Fin 4,
          match (P.toMesh 0).role t f with
          | .interior _ _ _ _ _ => (0 : ℝ)
          | .boundary bcX bcY bcZ =>
            let u0 := v ((P.toMesh 0).vIdx t (tetFaceVerts f 0))
            let u1 := v ((P.toMesh 0).vIdx t (tetFaceVerts f 1))
            let u2 := v ((P.toMesh 0).vIdx t (tetFaceVerts f 2))
            faceNeumannCompWork3D bcX (u0 0) (u1 0) (u2 0) +
            faceNeumannCompWork3D bcY (u0 1) (u1 1) (u2 1) +
            faceNeumannCompWork3D bcZ (u0 2) (u1 2) (u2 2))) := by
    intro t
    have hvol : ((P.toMesh lam).tet t).p1VolumeWork ((P.toMesh lam).body t) ((P.toMesh lam).tetDisp v t) =
        ((P.toMesh 0).tet t).p1VolumeWork ((P.toMesh 0).body t) ((P.toMesh 0).tetDisp v t) +
        lam * (((P.toMesh 1).tet t).p1VolumeWork ((P.toMesh 1).body t) ((P.toMesh 1).tetDisp v t) -
               ((P.toMesh 0).tet t).p1VolumeWork ((P.toMesh 0).body t) ((P.toMesh 0).tetDisp v t)) := by
      unfold TetGeom.p1VolumeWork TetMesh3D.tet TetMesh3D.tetDisp LimitProblem3D.toMesh dot3D
      simp only [Fin.sum_univ_four]
      ring
    have hface : ∀ f : Fin 4,
        (match (P.toMesh lam).role t f with
         | .interior _ _ _ _ _ => (0 : ℝ)
         | .boundary bcX bcY bcZ =>
           let u0 := v ((P.toMesh lam).vIdx t (tetFaceVerts f 0))
           let u1 := v ((P.toMesh lam).vIdx t (tetFaceVerts f 1))
           let u2 := v ((P.toMesh lam).vIdx t (tetFaceVerts f 2))
           faceNeumannCompWork3D bcX (u0 0) (u1 0) (u2 0) +
           faceNeumannCompWork3D bcY (u0 1) (u1 1) (u2 1) +
           faceNeumannCompWork3D bcZ (u0 2) (u1 2) (u2 2)) =
        (match (P.toMesh 0).role t f with
         | .interior _ _ _ _ _ => (0 : ℝ)
         | .boundary bcX bcY bcZ =>
           let u0 := v ((P.toMesh 0).vIdx t (tetFaceVerts f 0))
           let u1 := v ((P.toMesh 0).vIdx t (tetFaceVerts f 1))
           let u2 := v ((P.toMesh 0).vIdx t (tetFaceVerts f 2))
           faceNeumannCompWork3D bcX (u0 0) (u1 0) (u2 0) +
           faceNeumannCompWork3D bcY (u0 1) (u1 1) (u2 1) +
           faceNeumannCompWork3D bcZ (u0 2) (u1 2) (u2 2)) +
        lam * ((match (P.toMesh 1).role t f with
         | .interior _ _ _ _ _ => (0 : ℝ)
         | .boundary bcX bcY bcZ =>
           let u0 := v ((P.toMesh 1).vIdx t (tetFaceVerts f 0))
           let u1 := v ((P.toMesh 1).vIdx t (tetFaceVerts f 1))
           let u2 := v ((P.toMesh 1).vIdx t (tetFaceVerts f 2))
           faceNeumannCompWork3D bcX (u0 0) (u1 0) (u2 0) +
           faceNeumannCompWork3D bcY (u0 1) (u1 1) (u2 1) +
           faceNeumannCompWork3D bcZ (u0 2) (u1 2) (u2 2)) -
         (match (P.toMesh 0).role t f with
         | .interior _ _ _ _ _ => (0 : ℝ)
         | .boundary bcX bcY bcZ =>
           let u0 := v ((P.toMesh 0).vIdx t (tetFaceVerts f 0))
           let u1 := v ((P.toMesh 0).vIdx t (tetFaceVerts f 1))
           let u2 := v ((P.toMesh 0).vIdx t (tetFaceVerts f 2))
           faceNeumannCompWork3D bcX (u0 0) (u1 0) (u2 0) +
           faceNeumannCompWork3D bcY (u0 1) (u1 1) (u2 1) +
           faceNeumannCompWork3D bcZ (u0 2) (u1 2) (u2 2))) := by
      intro f
      dsimp only [LimitProblem3D.toMesh]
      cases P.role t f with
      | interior _ _ _ _ _ => simp [LimitHalfFaceRole3D.atLam]
      | boundary bcX bcY bcZ =>
        cases bcX <;> cases bcY <;> cases bcZ <;>
          simp [LimitHalfFaceRole3D.atLam, LimitFaceCompBC3D.atLam, faceNeumannCompWork3D, faceCompWork3D] <;> ring
    have hfsum : (∑ f : Fin 4,
          match (P.toMesh lam).role t f with
          | .interior _ _ _ _ _ => (0 : ℝ)
          | .boundary bcX bcY bcZ =>
            let u0 := v ((P.toMesh lam).vIdx t (tetFaceVerts f 0))
            let u1 := v ((P.toMesh lam).vIdx t (tetFaceVerts f 1))
            let u2 := v ((P.toMesh lam).vIdx t (tetFaceVerts f 2))
            faceNeumannCompWork3D bcX (u0 0) (u1 0) (u2 0) +
            faceNeumannCompWork3D bcY (u0 1) (u1 1) (u2 1) +
            faceNeumannCompWork3D bcZ (u0 2) (u1 2) (u2 2)) =
        (∑ f : Fin 4,
          match (P.toMesh 0).role t f with
          | .interior _ _ _ _ _ => (0 : ℝ)
          | .boundary bcX bcY bcZ =>
            let u0 := v ((P.toMesh 0).vIdx t (tetFaceVerts f 0))
            let u1 := v ((P.toMesh 0).vIdx t (tetFaceVerts f 1))
            let u2 := v ((P.toMesh 0).vIdx t (tetFaceVerts f 2))
            faceNeumannCompWork3D bcX (u0 0) (u1 0) (u2 0) +
            faceNeumannCompWork3D bcY (u0 1) (u1 1) (u2 1) +
            faceNeumannCompWork3D bcZ (u0 2) (u1 2) (u2 2)) +
        lam * ((∑ f : Fin 4,
          match (P.toMesh 1).role t f with
          | .interior _ _ _ _ _ => (0 : ℝ)
          | .boundary bcX bcY bcZ =>
            let u0 := v ((P.toMesh 1).vIdx t (tetFaceVerts f 0))
            let u1 := v ((P.toMesh 1).vIdx t (tetFaceVerts f 1))
            let u2 := v ((P.toMesh 1).vIdx t (tetFaceVerts f 2))
            faceNeumannCompWork3D bcX (u0 0) (u1 0) (u2 0) +
            faceNeumannCompWork3D bcY (u0 1) (u1 1) (u2 1) +
            faceNeumannCompWork3D bcZ (u0 2) (u1 2) (u2 2)) -
          (∑ f : Fin 4,
          match (P.toMesh 0).role t f with
          | .interior _ _ _ _ _ => (0 : ℝ)
          | .boundary bcX bcY bcZ =>
            let u0 := v ((P.toMesh 0).vIdx t (tetFaceVerts f 0))
            let u1 := v ((P.toMesh 0).vIdx t (tetFaceVerts f 1))
            let u2 := v ((P.toMesh 0).vIdx t (tetFaceVerts f 2))
            faceNeumannCompWork3D bcX (u0 0) (u1 0) (u2 0) +
            faceNeumannCompWork3D bcY (u0 1) (u1 1) (u2 1) +
            faceNeumannCompWork3D bcZ (u0 2) (u1 2) (u2 2))) := by
      simp_rw [hface, Finset.sum_add_distrib, ← Finset.mul_sum, Finset.sum_sub_distrib]
    linarith
  let term : ℝ → Fin m → ℝ := fun μ t =>
    ((P.toMesh μ).tet t).p1VolumeWork ((P.toMesh μ).body t) ((P.toMesh μ).tetDisp v t) +
      ∑ f : Fin 4,
        match (P.toMesh μ).role t f with
        | .interior _ _ _ _ _ => (0 : ℝ)
        | .boundary bcX bcY bcZ =>
          let u0 := v ((P.toMesh μ).vIdx t (tetFaceVerts f 0))
          let u1 := v ((P.toMesh μ).vIdx t (tetFaceVerts f 1))
          let u2 := v ((P.toMesh μ).vIdx t (tetFaceVerts f 2))
          faceNeumannCompWork3D bcX (u0 0) (u1 0) (u2 0) +
          faceNeumannCompWork3D bcY (u0 1) (u1 1) (u2 1) +
          faceNeumannCompWork3D bcZ (u0 2) (u1 2) (u2 2)
  change (∑ t : Fin m, term lam t) =
    (∑ t : Fin m, term 0 t) + lam * ((∑ t : Fin m, term 1 t) - (∑ t : Fin m, term 0 t))
  have hfin : (∑ t : Fin m, term lam t) =
      ∑ t : Fin m, (term 0 t + lam * (term 1 t - term 0 t)) :=
    Finset.sum_congr rfl (fun t _ => hterm t)
  rw [hfin, Finset.sum_add_distrib, ← Finset.mul_sum, Finset.sum_sub_distrib]

private lemma mesh3DDirichletWork_zero_of_zero_vel {n m : Nat} (M : TetMesh3D n m)
    (σhat : MeshStress3D m) (v : Fin n → Vec3D)
    (hkin : ∀ i c, M.fix i c = true → v i c = 0) :
    mesh3DDirichletWork M σhat v = 0 := by
  unfold mesh3DDirichletWork
  apply Finset.sum_eq_zero; intro t _
  apply Finset.sum_eq_zero; intro f _
  cases hr : M.role t f with
  | interior _ _ _ _ _ => rfl
  | boundary bcX bcY bcZ =>
    rcases M.boundary_dirichlet_fixed t f bcX bcY bcZ hr with ⟨hx, hy, hz⟩
    have hX : faceDirichletCompWork3D bcX
        (stressTraction3D (σhat t (tetFaceVerts f 0)) ((M.tet t).faceNormal f) 0)
        (stressTraction3D (σhat t (tetFaceVerts f 1)) ((M.tet t).faceNormal f) 0)
        (stressTraction3D (σhat t (tetFaceVerts f 2)) ((M.tet t).faceNormal f) 0)
        (v (M.vIdx t (tetFaceVerts f 0)) 0)
        (v (M.vIdx t (tetFaceVerts f 1)) 0)
        (v (M.vIdx t (tetFaceVerts f 2)) 0) = 0 := by
      cases bcX with
      | neumann _ _ _ => rfl
      | dirichlet =>
        have h0 := hkin _ 0 (hx rfl 0)
        have h1 := hkin _ 0 (hx rfl 1)
        have h2 := hkin _ 0 (hx rfl 2)
        simp [faceDirichletCompWork3D, faceCompWork3D, h0, h1, h2]
    have hY : faceDirichletCompWork3D bcY
        (stressTraction3D (σhat t (tetFaceVerts f 0)) ((M.tet t).faceNormal f) 1)
        (stressTraction3D (σhat t (tetFaceVerts f 1)) ((M.tet t).faceNormal f) 1)
        (stressTraction3D (σhat t (tetFaceVerts f 2)) ((M.tet t).faceNormal f) 1)
        (v (M.vIdx t (tetFaceVerts f 0)) 1)
        (v (M.vIdx t (tetFaceVerts f 1)) 1)
        (v (M.vIdx t (tetFaceVerts f 2)) 1) = 0 := by
      cases bcY with
      | neumann _ _ _ => rfl
      | dirichlet =>
        have h0 := hkin _ 1 (hy rfl 0)
        have h1 := hkin _ 1 (hy rfl 1)
        have h2 := hkin _ 1 (hy rfl 2)
        simp [faceDirichletCompWork3D, faceCompWork3D, h0, h1, h2]
    have hZ : faceDirichletCompWork3D bcZ
        (stressTraction3D (σhat t (tetFaceVerts f 0)) ((M.tet t).faceNormal f) 2)
        (stressTraction3D (σhat t (tetFaceVerts f 1)) ((M.tet t).faceNormal f) 2)
        (stressTraction3D (σhat t (tetFaceVerts f 2)) ((M.tet t).faceNormal f) 2)
        (v (M.vIdx t (tetFaceVerts f 0)) 2)
        (v (M.vIdx t (tetFaceVerts f 1)) 2)
        (v (M.vIdx t (tetFaceVerts f 2)) 2) = 0 := by
      cases bcZ with
      | neumann _ _ _ => rfl
      | dirichlet =>
        have h0 := hkin _ 2 (hz rfl 0)
        have h1 := hkin _ 2 (hz rfl 1)
        have h2 := hkin _ 2 (hz rfl 2)
        simp [faceDirichletCompWork3D, faceCompWork3D, h0, h1, h2]
    dsimp only
    linarith

/-- **Theorem 9.12 (`mesh3d_limit_virtual_work_and_weak_duality`):**
Directly reuses `mesh3d_equilibrated_virtual_work` from `Tet3D.lean`!
For ANY 3D `Mesh3DEquilibrated (P.toMesh lam) σ` with vertex-yield-admissible `σ`:
1. `(lam : EReal) ≤ P.staticMultiplier`;
2. Pointwise 3D continuum yield admissibility at every barycentric point of every tetrahedron;
3. Exact global 3D virtual power `P.internalPower σ v = P.deadWork v + lam * P.liveWork v`
   for every kinematically admissible $P_1$ velocity `v`;
4. Static–kinematic weak duality `lam ≤ (Dv - P.deadWork v) / P.liveWork v`. -/
theorem mesh3d_limit_virtual_work_and_weak_duality {n m : Nat} (P : LimitProblem3D n m)
    (lam : ℝ) (σ : MeshStress3D m)
    (hyield : P.YieldAdmissible σ)
    (heq : Mesh3DEquilibrated (P.toMesh lam) σ) :
    (lam : EReal) ≤ P.staticMultiplier ∧
    (∀ (t : Fin m) (l0 l1 l2 l3 : ℝ), 0 ≤ l0 → 0 ≤ l1 → 0 ≤ l2 → 0 ≤ l3 →
      l0 + l1 + l2 + l3 = 1 →
      l0 • σ t 0 + l1 • σ t 1 + l2 • σ t 2 + l3 • σ t 3 ∈ P.yieldSet) ∧
    (∀ v : Fin n → Vec3D, (∀ i c, P.fix i c = true → v i c = 0) →
      P.internalPower σ v = P.deadWork v + lam * P.liveWork v) ∧
    (∀ (v : Fin n → Vec3D) (Dv : ℝ),
      (∀ i c, P.fix i c = true → v i c = 0) →
      0 < P.liveWork v → P.internalPower σ v ≤ Dv →
      lam ≤ (Dv - P.deadWork v) / P.liveWork v) := by
  have hvw : ∀ v : Fin n → Vec3D, (∀ i c, P.fix i c = true → v i c = 0) →
      P.internalPower σ v = P.deadWork v + lam * P.liveWork v := by
    intro v hkin
    have h1 := mesh3d_equilibrated_virtual_work (P.toMesh lam) σ heq v
    have hd0 := mesh3DDirichletWork_zero_of_zero_vel (P.toMesh lam) σ v hkin
    rw [hd0, add_zero, P.externalWork_linear lam v] at h1
    exact h1
  refine ⟨le_sSup ⟨lam, rfl, σ, hyield, heq⟩,
    fun t l0 l1 l2 l3 h0 h1 h2 h3 hs =>
      tet_vertices_yield_implies_pointwise P.yield_convex (σ t) (hyield t) l0 l1 l2 l3 h0 h1 h2 h3 hs,
    hvw, ?_⟩
  intro v Dv hkin hL1 hD
  have h1 := hvw v hkin
  have h2 : lam * P.liveWork v ≤ Dv - P.deadWork v := by linarith
  exact (le_div_iff₀ hL1).mpr h2

/-! ### 5. Exact Symbolic Homogeneous Material-Point 3D von Mises Calculation (`λ_stat = Y`) -/

/-- Exact deviatoric dissipation inequality for 3D von Mises yield `6 J₂(σ) ≤ 2 Y²` paired with
the isochoric uniaxial strain rate `ε_iso = (1, -1/2, -1/2, 0, 0, 0)`:
`σ : ε_iso = σ_xx - (σ_yy + σ_zz)/2 ≤ Y` (zero `Real.sqrt`, pure sum-of-squares identity). -/
lemma vonMises3D_uniaxial_dissipation_le {Y : ℝ} (hY : 0 ≤ Y) {σ : Voigt6}
    (hvm : yield3DVonMises (Y ^ 2) σ) :
    dot6 σ (voigt6 1 (-(1 / 2)) (-(1 / 2)) 0 0 0) ≤ Y := by
  unfold yield3DVonMises sixJ2 at hvm
  unfold dot6
  simp only [Fin.sum_univ_six, voigt6]
  set u := σ 0 - σ 1
  set v := σ 0 - σ 2
  have hident : 2 * (u ^ 2 + (σ 1 - σ 2) ^ 2 + (σ 2 - σ 0) ^ 2) - (u + v) ^ 2 =
      3 * (σ 1 - σ 2) ^ 2 := by
    dsimp only [u, v]; ring
  have hsq : (u + v) ^ 2 ≤ 4 * Y ^ 2 := by
    nlinarith [sq_nonneg (σ 1 - σ 2), sq_nonneg (σ 3), sq_nonneg (σ 4), sq_nonneg (σ 5)]
  have hdot : σ 0 * 1 + σ 1 * -(1 / 2) + σ 2 * -(1 / 2) + σ 3 * 0 + σ 4 * 0 + σ 5 * 0 =
      (u + v) / 2 := by
    dsimp only [u, v]; ring
  rw [hdot]
  by_cases hneg : u + v ≤ 0
  · linarith
  · push Not at hneg
    nlinarith

/-- **Theorem 9.13 (`unit_cube_3d_von_mises_exact_collapse`):**
Exact symbolic homogeneous material-point calculation for 3D von Mises plasticity (`V = Voigt6`,
`internalPower = dot6`, `L0 = 0`, `L1(ε) = ε_xx`, yield strength `Y ≥ 0`):
- the static witness `σ* = diag(Y, 0, 0)` is admissible at `λ = Y`, certifying `Y ≤ λ_stat`;
- the isochoric strain rate `ε_iso = diag(1, -1/2, -1/2)` has live power `1` and dissipation
  `σ : ε_iso ≤ Y` for EVERY von Mises admissible stress `σ`, certifying `λ_stat ≤ Y`;
- hence `continuumStaticMultiplier = (Y : EReal)` identically for this material-point problem.
(Note: this is a homogeneous 6-component calculation along `x`, separate from the 6-tet cube JSON
fixture loaded along `z`, for which `certchecklimit` certifies the static lower bound `λ ≥ 1` only.) -/
theorem unit_cube_3d_von_mises_exact_collapse {Y : ℝ} (hY : 0 ≤ Y) :
    let internalPower : Voigt6 → Voigt6 → ℝ := fun σ ε => dot6 σ ε
    let L0 : Voigt6 → ℝ := fun _ => 0
    let L1 : Voigt6 → ℝ := fun ε => ε 0
    let K : Set Voigt6 := { σ | yield3DVonMises (Y ^ 2) σ }
    continuumStaticMultiplier internalPower L0 L1 K = (Y : EReal) := by
  intro internalPower L0 L1 K
  apply le_antisymm
  · have hwd := continuum_limit_weak_duality internalPower L0 L1 K
      (voigt6 1 (-(1 / 2)) (-(1 / 2)) 0 0 0)
      (by simp [L1, voigt6]) Y
      (fun τ hτ => vonMises3D_uniaxial_dissipation_le hY hτ)
    simpa [L0, L1, voigt6] using hwd.2
  · refine continuum_static_cert_le_multiplier internalPower L0 L1 K
      (lam := Y) (σ := voigt6 Y 0 0 0 0 0) ⟨?_, ?_⟩
    · change yield3DVonMises (Y ^ 2) (voigt6 Y 0 0 0 0 0)
      unfold yield3DVonMises sixJ2 voigt6
      nlinarith
    · intro ε
      change dot6 (voigt6 Y 0 0 0 0 0) ε = 0 + Y * ε 0
      unfold dot6
      simp only [Fin.sum_univ_six, voigt6]
      ring

end

end ContinuumFEM
