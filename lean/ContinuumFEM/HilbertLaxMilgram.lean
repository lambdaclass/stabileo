import ContinuumFEM.MeshEquilibrium
import ContinuumFEM.Tet3D
import ContinuumFEM.Tet3DP2
import Mathlib.Analysis.InnerProductSpace.LaxMilgram
import Mathlib.Analysis.Calculus.Deriv.Mul
import Mathlib.MeasureTheory.Integral.IntervalIntegral.FundThmCalculus

/-!
# Hilbert-Space Lax–Milgram Foundation, Perturbed Prager–Synge, and Concrete 1D Continuum Model

This module closes the abstract-to-continuum gap in `ContinuumFEM` in three complementary ways:

1. **Lax–Milgram Existence, Uniqueness & Prager–Synge (`HilbertElasticityProblem`):**
   Using Mathlib's `IsCoercive.continuousLinearEquivOfBilin` and Riesz representation
   (`InnerProductSpace.toDual`), we *prove* existence and uniqueness of the weak continuum
   elasticity solution `u* ∈ V`, Clapeyron's identity `a(A u*, A u*) = ℓ(u*)`, and exact
   Prager–Synge hypercircle and two-sided energy brackets—eliminating the need to axiomatize
   `σstar` or `clapeyron`.
2. **Perturbed-Equilibrium Prager–Synge (`hilbert_elasticity_perturbed_residual_prager_synge`):**
   For floating-point or fixed-scale quantized equilibrated fluxes `σ̂` with certified dual
   equilibrium residual `|a(σ̂, A v) - ℓ(v)| ≤ δ · ‖A v‖`, we prove sharp non-asymptotic
   error bounds `‖σ* - σ_h‖ ≤ ‖σ_h - σ̂‖ + δ` and `‖σ* - σ̂‖² ≤ ‖σ_h - σ̂‖² + δ²` alongside
   exact primal lower and perturbed dual upper strain-energy brackets.
3. **Discharging `ContinuumElasticityModel` & Concrete Zero-Axiom 1D $L^2([0, L])$ Continuum:**
   - `hilbert_elasticity_constructs_continuum_model` constructs a `ContinuumElasticityModel`
     directly from a `HilbertElasticityProblem` and conforming subspace embedding.
   - `continuum_1d_integration_by_parts` and `continuum_1d_exact_prager_synge` instantiate the
     entire theory on actual $C^1$ functions on `[0, L]` with the genuine Riemann/Bochner
     compliance integral `a(σ, τ) = (1/EA) ∫₀ᴸ σ(x) τ(x) dx`, proving integration by parts
     from `intervalIntegral.integral_eq_sub_of_hasDerivAt` with zero axiomatized weak-form fields.
-/

namespace ContinuumFEM

open scoped BigOperators RealInnerProductSpace
open MeasureTheory intervalIntegral

noncomputable section

/-! ### 1. Hilbert-Space Linear Elasticity via Mathlib's Lax–Milgram Theorem -/

/-- Variational linear elasticity problem on a real Hilbert displacement space `V`
(e.g. `H¹_D(Ω; ℝᵈ)`) mapped linearly into a stress compliance space `(S, cs)` via
`A : V →ₗ[ℝ] S` (`u ↦ C ε(u)`), with Korn-coercive continuous bilinear energy form
`B(u, v) = a_S(A u, A v)` and continuous external load functional `ℓ ∈ V*`. -/
structure HilbertElasticityProblem
    (V : Type*) [NormedAddCommGroup V] [InnerProductSpace ℝ V] [CompleteSpace V]
    (S : Type*) [AddCommGroup S] [Module ℝ S] where
  cs : ComplianceSpace S
  A : V →ₗ[ℝ] S
  B : V →L[ℝ] V →L[ℝ] ℝ
  B_eq : ∀ u v : V, B u v = cs.a (A u) (A v)
  B_coercive : IsCoercive B
  ℓ : StrongDual ℝ V

/-- Unique weak continuum displacement solution `u* ∈ V` constructed by Mathlib's
Lax–Milgram equivalence (`IsCoercive.continuousLinearEquivOfBilin`) and Riesz
representation (`InnerProductSpace.toDual`). -/
def HilbertElasticityProblem.uStar
    {V : Type*} [NormedAddCommGroup V] [InnerProductSpace ℝ V] [CompleteSpace V]
    {S : Type*} [AddCommGroup S] [Module ℝ S]
    (P : HilbertElasticityProblem V S) : V :=
  P.B_coercive.continuousLinearEquivOfBilin.symm ((InnerProductSpace.toDual ℝ V).symm P.ℓ)

/-- Exact continuum stress field `σ* := A u* ∈ S`. -/
def HilbertElasticityProblem.σStar
    {V : Type*} [NormedAddCommGroup V] [InnerProductSpace ℝ V] [CompleteSpace V]
    {S : Type*} [AddCommGroup S] [Module ℝ S]
    (P : HilbertElasticityProblem V S) : S :=
  P.A P.uStar

/-- **Theorem 4.1 (`hilbert_elasticity_lax_milgram_existence_uniqueness`):**
Existence, uniqueness, weak equilibrium, and Clapeyron's identity for the continuum
elasticity problem `P`, proved directly from Mathlib's Lax–Milgram theorem. -/
theorem hilbert_elasticity_lax_milgram_existence_uniqueness
    {V : Type*} [NormedAddCommGroup V] [InnerProductSpace ℝ V] [CompleteSpace V]
    {S : Type*} [AddCommGroup S] [Module ℝ S]
    (P : HilbertElasticityProblem V S) :
    (∀ v : V, P.cs.a P.σStar (P.A v) = P.ℓ v) ∧
    (∀ u' : V, (∀ v : V, P.cs.a (P.A u') (P.A v) = P.ℓ v) → u' = P.uStar) ∧
    P.cs.a P.σStar P.σStar = P.ℓ P.uStar := by
  have hweak : ∀ v : V, P.cs.a P.σStar (P.A v) = P.ℓ v := by
    intro v
    unfold HilbertElasticityProblem.σStar
    rw [← P.B_eq P.uStar v]
    have hlm := P.B_coercive.continuousLinearEquivOfBilin_apply P.uStar v
    rw [← hlm]
    unfold HilbertElasticityProblem.uStar
    rw [ContinuousLinearEquiv.apply_symm_apply]
    have hdual := InnerProductSpace.toDual_apply_apply (𝕜 := ℝ) (E := V)
      (x := (InnerProductSpace.toDual ℝ V).symm P.ℓ) (y := v)
    rw [← hdual]
    simp
  refine ⟨hweak, ?_, hweak P.uStar⟩
  intro u' hu'
  have hB' : ∀ v : V, inner ℝ (P.B_coercive.continuousLinearEquivOfBilin u') v =
      inner ℝ ((InnerProductSpace.toDual ℝ V).symm P.ℓ) v := by
    intro v
    rw [P.B_coercive.continuousLinearEquivOfBilin_apply, P.B_eq, hu' v]
    have hdual := InnerProductSpace.toDual_apply_apply (𝕜 := ℝ) (E := V)
      (x := (InnerProductSpace.toDual ℝ V).symm P.ℓ) (y := v)
    rw [← hdual]
    simp
  have heq : P.B_coercive.continuousLinearEquivOfBilin u' =
      (InnerProductSpace.toDual ℝ V).symm P.ℓ :=
    ext_inner_right ℝ hB'
  unfold HilbertElasticityProblem.uStar
  have := congrArg P.B_coercive.continuousLinearEquivOfBilin.symm heq
  simpa using this

/-- **Theorem 4.2 (`hilbert_elasticity_prager_synge_from_lax_milgram`):**
Exact Hilbert-space Prager–Synge orthogonality, hypercircle identity, guaranteed error bounds,
and two-sided strain-energy brackets derived directly from Lax–Milgram with zero axiomatized
solution fields. -/
theorem hilbert_elasticity_prager_synge_from_lax_milgram
    {V : Type*} [NormedAddCommGroup V] [InnerProductSpace ℝ V] [CompleteSpace V]
    {S : Type*} [AddCommGroup S] [Module ℝ S]
    (P : HilbertElasticityProblem V S)
    (u_h : V) (σhat : S)
    (heq : ∀ v : V, P.cs.a σhat (P.A v) = P.ℓ v) :
    let σh := P.A u_h
    P.cs.a (σh - P.σStar) (σhat - P.σStar) = 0 ∧
    P.cs.normSq (P.σStar - (1 / 2 : ℝ) • (σh + σhat)) = (1 / 4 : ℝ) * P.cs.normSq (σh - σhat) ∧
    P.cs.normSq (P.σStar - σh) ≤ P.cs.normSq (σh - σhat) ∧
    P.cs.normSq (P.σStar - σhat) ≤ P.cs.normSq (σh - σhat) ∧
    P.ℓ u_h - (1 / 2 : ℝ) * P.cs.normSq σh ≤ (1 / 2 : ℝ) * P.cs.normSq P.σStar ∧
    (1 / 2 : ℝ) * P.cs.normSq P.σStar ≤ (1 / 2 : ℝ) * P.cs.normSq σhat := by
  have hlm := hilbert_elasticity_lax_milgram_existence_uniqueness P
  have hvw : P.cs.a (P.A u_h) σhat = P.ℓ u_h := by
    rw [P.cs.symm]; exact heq u_h
  have hwsh : P.cs.a P.σStar (P.A u_h) = P.ℓ u_h := hlm.1 u_h
  have hwshat : P.cs.a P.σStar σhat = P.ℓ P.uStar := by
    rw [P.cs.symm]; exact heq P.uStar
  have hclap : P.cs.a P.σStar P.σStar = P.ℓ P.uStar := hlm.2.2
  have hsb := P.cs.prager_synge_strain_energy_bracket P.σStar (P.A u_h) σhat (P.ℓ u_h) (P.ℓ P.uStar)
    hvw hwsh hwshat hclap
  have horth := hsb.1
  have hhyp := P.cs.prager_synge_hypercircle_identity P.σStar (P.A u_h) σhat horth
  have hbnd := P.cs.prager_synge_guaranteed_error_bounds P.σStar (P.A u_h) σhat horth
  exact ⟨horth, hhyp, hbnd.1, hbnd.2.1, hsb.2.1, hsb.2.2.1⟩

/-- **Theorem 4.3 (`hilbert_elasticity_perturbed_residual_prager_synge`):**
Sharp perturbed-equilibrium Prager–Synge error bounds for approximate / quantized equilibrated
stresses `σ̂` satisfying `|a(σ̂, A v) - ℓ(v)| ≤ δ · ‖A v‖` for all `v ∈ V` (`δ ≥ 0`).
Proves:
1. `‖σ* - σ_h‖ ≤ ‖σ_h - σ̂‖ + δ` (primal error bound),
2. `‖σ* - σ̂‖² ≤ ‖σ_h - σ̂‖² + δ²` (dual squared error bound),
3. `ℓ(u_h) - ½‖σ_h‖² ≤ ½‖σ*‖²` (exact primal strain-energy lower bound, unaffected by `δ`),
4. `‖σ*‖ ≤ ‖σ̂‖ + δ` (perturbed dual energy-norm upper bound). -/
theorem hilbert_elasticity_perturbed_residual_prager_synge
    {V : Type*} [NormedAddCommGroup V] [InnerProductSpace ℝ V] [CompleteSpace V]
    {S : Type*} [AddCommGroup S] [Module ℝ S]
    (P : HilbertElasticityProblem V S)
    (u_h : V) (σhat : S) {δ : ℝ} (hδ : 0 ≤ δ)
    (hres : ∀ v : V, |P.cs.a σhat (P.A v) - P.ℓ v| ≤ δ * P.cs.norm (P.A v)) :
    let σh := P.A u_h
    P.cs.norm (P.σStar - σh) ≤ P.cs.norm (σh - σhat) + δ ∧
    P.cs.normSq (P.σStar - σhat) ≤ P.cs.normSq (σh - σhat) + δ ^ 2 ∧
    P.ℓ u_h - (1 / 2 : ℝ) * P.cs.normSq σh ≤ (1 / 2 : ℝ) * P.cs.normSq P.σStar ∧
    P.cs.norm P.σStar ≤ P.cs.norm σhat + δ := by
  have hlm := hilbert_elasticity_lax_milgram_existence_uniqueness P
  set σh := P.A u_h
  set e := P.σStar - σh
  have he_eq : e = P.A (P.uStar - u_h) := by
    simp [e, σh, HilbertElasticityProblem.σStar, map_sub]
  have hcross_eq : P.cs.a (σhat - P.σStar) e = P.cs.a σhat (P.A (P.uStar - u_h)) - P.ℓ (P.uStar - u_h) := by
    rw [P.cs.sub_left, he_eq, hlm.1 (P.uStar - u_h)]
  have hcross_abs : |P.cs.a (σhat - P.σStar) e| ≤ δ * P.cs.norm e := by
    rw [hcross_eq, he_eq]
    exact hres (P.uStar - u_h)
  have hcross_ge : -(δ * P.cs.norm e) ≤ P.cs.a (σhat - P.σStar) e := by
    have := neg_le_of_abs_le hcross_abs; linarith
  have hcs1 := (P.cs.compliance_cauchy_schwarz (σhat - σh) e).2
  have hnorm_symm : P.cs.norm (σhat - σh) = P.cs.norm (σh - σhat) := by
    unfold ComplianceSpace.norm
    have : σhat - σh = -(σh - σhat) := by abel
    rw [this, P.cs.normSq_neg]
  have he_sq : P.cs.normSq e = P.cs.a (σhat - σh) e - P.cs.a (σhat - P.σStar) e := by
    unfold ComplianceSpace.normSq
    have hsub : e = (σhat - σh) - (σhat - P.σStar) := by simp only [e]; abel
    calc P.cs.a e e = P.cs.a ((σhat - σh) - (σhat - P.σStar)) e := congrArg (fun z => P.cs.a z e) hsub
      _ = P.cs.a (σhat - σh) e - P.cs.a (σhat - P.σStar) e := P.cs.sub_left _ _ _
  have he_norm_sq : (P.cs.norm e) ^ 2 ≤ (P.cs.norm (σh - σhat) + δ) * P.cs.norm e := by
    rw [P.cs.norm_sq_eq_normSq, he_sq]
    have h1 : P.cs.a (σhat - σh) e ≤ P.cs.norm (σh - σhat) * P.cs.norm e := by
      rw [← hnorm_symm]; exact le_trans (le_abs_self _) hcs1
    nlinarith
  have hprimal : P.cs.norm e ≤ P.cs.norm (σh - σhat) + δ := by
    by_cases h0 : P.cs.norm e = 0
    · rw [h0]; linarith [P.cs.norm_nonneg (σh - σhat)]
    · have hpos : 0 < P.cs.norm e := lt_of_le_of_ne (P.cs.norm_nonneg e) (Ne.symm h0)
      nlinarith
  have hdual_split : P.cs.normSq (σh - σhat) =
      P.cs.normSq (P.σStar - σhat) + P.cs.normSq e + 2 * P.cs.a (σhat - P.σStar) e := by
    have hrew : σh - σhat = -(e + (σhat - P.σStar)) := by simp only [e]; abel
    rw [hrew, P.cs.normSq_neg, P.cs.compliance_normSq_add]
    have hneg : P.cs.normSq (σhat - P.σStar) = P.cs.normSq (P.σStar - σhat) := by
      have : σhat - P.σStar = -(P.σStar - σhat) := by abel
      rw [this, P.cs.normSq_neg]
    rw [hneg, P.cs.symm e (σhat - P.σStar)]
    ring
  have hdual_sq : P.cs.normSq (P.σStar - σhat) ≤ P.cs.normSq (σh - σhat) + δ ^ 2 := by
    have hne : P.cs.normSq e = (P.cs.norm e) ^ 2 := (P.cs.norm_sq_eq_normSq e).symm
    have hsq_nonneg : 0 ≤ (P.cs.norm e - δ) ^ 2 := sq_nonneg _
    nlinarith
  have hprimal_E : P.ℓ u_h - (1 / 2 : ℝ) * P.cs.normSq σh ≤ (1 / 2 : ℝ) * P.cs.normSq P.σStar := by
    have hsub := P.cs.compliance_normSq_sub P.σStar σh
    have hnn := P.cs.normSq_nonneg (P.σStar - σh)
    have hw := hlm.1 u_h
    linarith
  have hres_star := hres P.uStar
  have hstar_cs := (P.cs.compliance_cauchy_schwarz σhat P.σStar).2
  have hstar_sq : (P.cs.norm P.σStar) ^ 2 ≤ (P.cs.norm σhat + δ) * P.cs.norm P.σStar := by
    rw [P.cs.norm_sq_eq_normSq]
    unfold ComplianceSpace.normSq
    have hclap : P.cs.a P.σStar P.σStar = P.ℓ P.uStar := hlm.2.2
    have h1 : P.cs.a σhat P.σStar ≤ P.cs.norm σhat * P.cs.norm P.σStar :=
      le_trans (le_abs_self _) hstar_cs
    have h2 : P.ℓ P.uStar - P.cs.a σhat P.σStar ≤ δ * P.cs.norm P.σStar := by
      have := neg_le_of_abs_le hres_star
      change -(δ * P.cs.norm P.σStar) ≤ P.cs.a σhat P.σStar - P.ℓ P.uStar at this
      linarith
    linarith
  have hdual_norm : P.cs.norm P.σStar ≤ P.cs.norm σhat + δ := by
    by_cases h0 : P.cs.norm P.σStar = 0
    · rw [h0]; linarith [P.cs.norm_nonneg σhat]
    · have hpos : 0 < P.cs.norm P.σStar := lt_of_le_of_ne (P.cs.norm_nonneg P.σStar) (Ne.symm h0)
      nlinarith
  exact ⟨hprimal, hdual_sq, hprimal_E, hdual_norm⟩

/-- **Theorem 4.4 (`hilbert_elasticity_constructs_continuum_model`):**
Explicitly constructs a `ContinuumElasticityModel M cl u_h σhat S` directly from a
`HilbertElasticityProblem V S` and a conforming finite-element embedding `(u_h_V, ι_σ)`—
discharging the `σstar`, `weak_star_h`, `weak_star_hat`, and `clapeyron` fields via
Mathlib's Lax–Milgram theorem (for homogeneous Dirichlet BCs `D* = 0`). -/
def hilbert_elasticity_constructs_continuum_model
    {n m : Nat} (M : TriMesh2D n m) (cl : ComplianceLDLT)
    (u_h : Fin n → Vec2) (σhat : MeshStress m)
    (hhom : M.HomogeneousDirichlet) (heq_mesh : MeshEquilibrated M σhat)
    {V : Type*} [NormedAddCommGroup V] [InnerProductSpace ℝ V] [CompleteSpace V]
    {S : Type*} [AddCommGroup S] [Module ℝ S]
    (P : HilbertElasticityProblem V S)
    (ι_σ : MeshStress m →ₗ[ℝ] S)
    (hι_iso : ∀ σ τ : MeshStress m, P.cs.a (ι_σ σ) (ι_σ τ) = meshCompInner M cl.S σ τ)
    (u_h_V : V)
    (hu_stress : P.A u_h_V = ι_σ (M.primalStress cl.C u_h))
    (hu_work : P.ℓ u_h_V = meshExternalWork M u_h)
    (hσhat_weak : ∀ v : V, P.cs.a (ι_σ σhat) (P.A v) = P.ℓ v) :
    ContinuumElasticityModel M cl u_h σhat S where
  cs := P.cs
  ι := ι_σ
  ι_isometry := hι_iso
  σstar := P.σStar
  L_star := P.ℓ P.uStar
  D_star := 0
  weak_star_h := by
    have hlm := (hilbert_elasticity_lax_milgram_existence_uniqueness P).1 u_h_V
    rw [hu_stress, hu_work] at hlm
    linarith
  weak_star_hat := by
    have hD0 := meshDirichletWork_zero_of_homogeneous M σhat heq_mesh hhom
    have h1 := hσhat_weak P.uStar
    rw [P.cs.symm] at h1
    change P.cs.a P.σStar (ι_σ σhat) = P.ℓ P.uStar at h1
    linarith
  clapeyron := by
    have hc := (hilbert_elasticity_lax_milgram_existence_uniqueness P).2.2
    linarith

/-- **Theorem 4.4b (`hilbert_elasticity_constructs_continuum_model_3d`):**
Explicitly constructs a 3D `ContinuumElasticityModel3D M cl u_h σhat S` directly from a
`HilbertElasticityProblem V S` and a conforming 3D finite-element embedding `(u_h_V, ι_σ)`—
discharging the `σstar`, `weak_star_h`, `weak_star_hat`, and `clapeyron` fields in 3D via
Mathlib's Lax–Milgram theorem (for homogeneous Dirichlet BCs `D* = 0`). -/
def hilbert_elasticity_constructs_continuum_model_3d
    {n m : Nat} (M : TetMesh3D n m) (cl : ComplianceLDLT3D)
    (u_h : Fin n → Vec3D) (σhat : MeshStress3D m)
    (hhom : M.HomogeneousDirichlet)
    {V : Type*} [NormedAddCommGroup V] [InnerProductSpace ℝ V] [CompleteSpace V]
    {S : Type*} [AddCommGroup S] [Module ℝ S]
    (P : HilbertElasticityProblem V S)
    (ι_σ : MeshStress3D m →ₗ[ℝ] S)
    (hι_iso : ∀ σ τ : MeshStress3D m, P.cs.a (ι_σ σ) (ι_σ τ) = mesh3DCompInner M cl.S σ τ)
    (u_h_V : V)
    (hu_stress : P.A u_h_V = ι_σ (M.primalStress cl.C u_h))
    (hu_work : P.ℓ u_h_V = mesh3DExternalWork M u_h)
    (hσhat_weak : ∀ v : V, P.cs.a (ι_σ σhat) (P.A v) = P.ℓ v) :
    ContinuumElasticityModel3D M cl u_h σhat S where
  cs := P.cs
  ι := ι_σ
  ι_isometry := hι_iso
  σstar := P.σStar
  L_star := P.ℓ P.uStar
  D_star := 0
  weak_star_h := by
    have hlm := (hilbert_elasticity_lax_milgram_existence_uniqueness P).1 u_h_V
    rw [hu_stress, hu_work] at hlm
    linarith
  weak_star_hat := by
    have hD0 := mesh3DDirichletWork_zero_of_homogeneous M σhat hhom
    have h1 := hσhat_weak P.uStar
    rw [P.cs.symm] at h1
    change P.cs.a P.σStar (ι_σ σhat) = P.ℓ P.uStar at h1
    linarith
  clapeyron := by
    have hc := (hilbert_elasticity_lax_milgram_existence_uniqueness P).2.2
    linarith

/-- **Theorem 4.4c (`hilbert_elasticity_constructs_continuum_model_3d_p2`):**
Explicitly constructs a 3D $P_2$ `ContinuumElasticityModel3DP2 M cl u_h σhat S` directly from
a single shared continuum `HilbertElasticityProblem V S` via Mathlib's Lax–Milgram theorem
(demonstrating that one continuum Hilbert model serves both $P_1$ and $P_2$ 3D discretizations). -/
def hilbert_elasticity_constructs_continuum_model_3d_p2
    {n m : Nat} (M : TetMesh3DP2 n m) (cl : ComplianceLDLT3D)
    (u_h : Fin n → Vec3D) (σhat : MeshStress3D m)
    (hhom : M.HomogeneousDirichlet)
    {V : Type*} [NormedAddCommGroup V] [InnerProductSpace ℝ V] [CompleteSpace V]
    {S : Type*} [AddCommGroup S] [Module ℝ S]
    (P : HilbertElasticityProblem V S)
    (ι_σ : MeshStress3D m →ₗ[ℝ] S)
    (hι_iso : ∀ σ τ : MeshStress3D m, P.cs.a (ι_σ σ) (ι_σ τ) = mesh3DP2CompInner M cl.S σ τ)
    (u_h_V : V)
    (hu_stress : P.A u_h_V = ι_σ (M.primalStress cl.C u_h))
    (hu_work : P.ℓ u_h_V = mesh3DP2ExternalWork M u_h)
    (hσhat_weak : ∀ v : V, P.cs.a (ι_σ σhat) (P.A v) = P.ℓ v) :
    ContinuumElasticityModel3DP2 M cl u_h σhat S where
  cs := P.cs
  ι := ι_σ
  ι_isometry := hι_iso
  σstar := P.σStar
  L_star := P.ℓ P.uStar
  D_star := 0
  weak_star_h := by
    have hlm := (hilbert_elasticity_lax_milgram_existence_uniqueness P).1 u_h_V
    rw [hu_stress, hu_work] at hlm
    linarith
  weak_star_hat := by
    have hD0 := mesh3DP2DirichletWork_zero_of_homogeneous M σhat hhom
    have h1 := hσhat_weak P.uStar
    rw [P.cs.symm] at h1
    change P.cs.a P.σStar (ι_σ σhat) = P.ℓ P.uStar at h1
    linarith
  clapeyron := by
    have hc := (hilbert_elasticity_lax_milgram_existence_uniqueness P).2.2
    linarith

/-! ### 2. Concrete Zero-Axiom Infinite-Dimensional Function-Space Instantiation (`[0, L]`) -/

/-- Exact compliance bilinear form `a(σ, τ) = (1/EA) ∫₀ᴸ σ(x) τ(x) dx` on continuous stress
functions over the 1D elastic continuum bar `Ω = [0, L]`. -/
def barCompInner (EA L : ℝ) (σ τ : ℝ → ℝ) : ℝ :=
  (1 / EA) * ∫ x in (0 : ℝ)..L, σ x * τ x

/-- **Theorem 4.5 (`continuum_1d_integration_by_parts`):**
Concrete 1D continuum Gauss–Green / Divergence Theorem proved directly from Mathlib's
Fundamental Theorem of Calculus (`intervalIntegral.integral_eq_sub_of_hasDerivAt`), with zero
axiomatized weak-form hypotheses. -/
theorem continuum_1d_integration_by_parts
    {L Ptip : ℝ} (hL : 0 ≤ L)
    {u u' σ b : ℝ → ℝ}
    (hu_deriv : ∀ x ∈ Set.uIcc (0 : ℝ) L, HasDerivAt u (u' x) x)
    (hσ_deriv : ∀ x ∈ Set.uIcc (0 : ℝ) L, HasDerivAt σ (-b x) x)
    (hu'_int : IntervalIntegrable u' volume 0 L)
    (hb_int : IntervalIntegrable b volume 0 L)
    (hu_cont : ContinuousOn u (Set.Icc 0 L))
    (hσ_cont : ContinuousOn σ (Set.Icc 0 L))
    (hu0 : u 0 = 0) (hσL : σ L = Ptip) :
    ∫ x in (0 : ℝ)..L, σ x * u' x = (∫ x in (0 : ℝ)..L, b x * u x) + Ptip * u L := by
  have hprod_deriv : ∀ x ∈ Set.uIcc (0 : ℝ) L,
      HasDerivAt (fun t => σ t * u t) ((-b x) * u x + σ x * u' x) x := by
    intro x hx
    exact HasDerivAt.mul (hσ_deriv x hx) (hu_deriv x hx)
  have hu_uIcc : ContinuousOn u (Set.uIcc 0 L) := by rwa [Set.uIcc_of_le hL]
  have hσ_uIcc : ContinuousOn σ (Set.uIcc 0 L) := by rwa [Set.uIcc_of_le hL]
  have hbu_int : IntervalIntegrable (fun x => b x * u x) volume 0 L :=
    hb_int.mul_continuousOn hu_uIcc
  have hσu'_int : IntervalIntegrable (fun x => σ x * u' x) volume 0 L :=
    hu'_int.continuousOn_mul hσ_uIcc
  have hneg_int : IntervalIntegrable (fun x => (-b x) * u x) volume 0 L := by
    have : (fun x => (-b x) * u x) = (fun x => -(b x * u x)) := by funext x; ring
    rw [this]; exact hbu_int.neg
  have hsum_int : IntervalIntegrable (fun x => (-b x) * u x + σ x * u' x) volume 0 L :=
    hneg_int.add hσu'_int
  have hftc := intervalIntegral.integral_eq_sub_of_hasDerivAt hprod_deriv hsum_int
  have hsplit : ∫ x in (0 : ℝ)..L, ((-b x) * u x + σ x * u' x) =
      -(∫ x in (0 : ℝ)..L, b x * u x) + ∫ x in (0 : ℝ)..L, σ x * u' x := by
    rw [intervalIntegral.integral_add hneg_int hσu'_int]
    have : (fun x => (-b x) * u x) = (fun x => -(b x * u x)) := by funext x; ring
    rw [this, intervalIntegral.integral_neg]
  rw [hsplit, hσL, hu0, mul_zero, sub_zero] at hftc
  linarith

/-- **Theorem 4.6 (`continuum_1d_exact_prager_synge`):**
100% concrete, zero-axiom infinite-dimensional continuum Prager–Synge orthogonality,
Pythagoras, and two-sided strain-energy bracket on actual $C^1$ functions over `[0, L]`,
discharging every weak-form and Clapeyron hypothesis via `continuum_1d_integration_by_parts`. -/
theorem continuum_1d_exact_prager_synge
    {EA L Ptip : ℝ} (hEA : 0 < EA) (hL : 0 ≤ L)
    {uStar uStar' u_h u_h' σhat b : ℝ → ℝ}
    (huStar_d : ∀ x ∈ Set.uIcc (0 : ℝ) L, HasDerivAt uStar (uStar' x) x)
    (hu_h_d : ∀ x ∈ Set.uIcc (0 : ℝ) L, HasDerivAt u_h (u_h' x) x)
    (hσStar_d : ∀ x ∈ Set.uIcc (0 : ℝ) L, HasDerivAt (fun t => EA * uStar' t) (-b x) x)
    (hσhat_d : ∀ x ∈ Set.uIcc (0 : ℝ) L, HasDerivAt σhat (-b x) x)
    (huStar'_c : ContinuousOn uStar' (Set.Icc 0 L))
    (hu_h'_c : ContinuousOn u_h' (Set.Icc 0 L))
    (hb_c : ContinuousOn b (Set.Icc 0 L))
    (hσhat_c : ContinuousOn σhat (Set.Icc 0 L))
    (huStar0 : uStar 0 = 0) (hu_h0 : u_h 0 = 0)
    (hσStarL : EA * uStar' L = Ptip) (hσhatL : σhat L = Ptip) :
    let σStar := fun x => EA * uStar' x
    let σh := fun x => EA * u_h' x
    let Lext := fun (v : ℝ → ℝ) => (∫ x in (0 : ℝ)..L, b x * v x) + Ptip * v L
    barCompInner EA L (fun x => σh x - σStar x) (fun x => σhat x - σStar x) = 0 ∧
    barCompInner EA L (fun x => σh x - σhat x) (fun x => σh x - σhat x) =
      barCompInner EA L (fun x => σh x - σStar x) (fun x => σh x - σStar x) +
      barCompInner EA L (fun x => σhat x - σStar x) (fun x => σhat x - σStar x) ∧
    Lext u_h - (1 / 2 : ℝ) * barCompInner EA L σh σh ≤ (1 / 2 : ℝ) * barCompInner EA L σStar σStar ∧
    (1 / 2 : ℝ) * barCompInner EA L σStar σStar ≤ (1 / 2 : ℝ) * barCompInner EA L σhat σhat := by
  have huStar_c : ContinuousOn uStar (Set.Icc 0 L) := by
    intro x hx
    have hx' : x ∈ Set.uIcc (0 : ℝ) L := by rwa [Set.uIcc_of_le hL]
    exact (huStar_d x hx').continuousAt.continuousWithinAt
  have hu_h_c : ContinuousOn u_h (Set.Icc 0 L) := by
    intro x hx
    have hx' : x ∈ Set.uIcc (0 : ℝ) L := by rwa [Set.uIcc_of_le hL]
    exact (hu_h_d x hx').continuousAt.continuousWithinAt
  have hσStar_c : ContinuousOn (fun x => EA * uStar' x) (Set.Icc 0 L) :=
    continuousOn_const.mul huStar'_c
  have hσh_c : ContinuousOn (fun x => EA * u_h' x) (Set.Icc 0 L) :=
    continuousOn_const.mul hu_h'_c
  have hint_of_c : ∀ {f : ℝ → ℝ}, ContinuousOn f (Set.Icc 0 L) →
      IntervalIntegrable f volume 0 L := fun hc =>
    hc.intervalIntegrable_of_Icc hL
  have huStar'_i := hint_of_c huStar'_c
  have hu_h'_i := hint_of_c hu_h'_c
  have hb_i := hint_of_c hb_c
  have h_star_star := continuum_1d_integration_by_parts hL huStar_d hσStar_d huStar'_i hb_i
    huStar_c hσStar_c huStar0 hσStarL
  have h_star_h := continuum_1d_integration_by_parts hL hu_h_d hσStar_d hu_h'_i hb_i
    hu_h_c hσStar_c hu_h0 hσStarL
  have h_hat_star := continuum_1d_integration_by_parts hL huStar_d hσhat_d huStar'_i hb_i
    huStar_c hσhat_c huStar0 hσhatL
  have h_hat_h := continuum_1d_integration_by_parts hL hu_h_d hσhat_d hu_h'_i hb_i
    hu_h_c hσhat_c hu_h0 hσhatL
  have hEA_ne : EA ≠ 0 := ne_of_gt hEA
  have hconv : ∀ (σ v' : ℝ → ℝ),
      barCompInner EA L σ (fun x => EA * v' x) = ∫ x in (0 : ℝ)..L, σ x * v' x := by
    intro σ v'
    unfold barCompInner
    have hfun : (fun x => σ x * (EA * v' x)) = (fun x => EA * (σ x * v' x)) := by
      funext x; ring
    rw [hfun, intervalIntegral.integral_const_mul]
    field_simp [hEA_ne]
  have h_orth : barCompInner EA L (fun x => EA * u_h' x - EA * uStar' x)
      (fun x => σhat x - EA * uStar' x) = 0 := by
    unfold barCompInner
    have hfn : (fun x => (EA * u_h' x - EA * uStar' x) * (σhat x - EA * uStar' x)) =
        (fun x => ((EA * (σhat x * u_h' x) - EA * (σhat x * uStar' x)) -
          (EA * ((EA * uStar' x) * u_h' x) - EA * ((EA * uStar' x) * uStar' x)))) := by
      funext x; ring
    rw [hfn]
    have i1 : IntervalIntegrable (fun x => EA * (σhat x * u_h' x)) volume 0 L :=
      hint_of_c (continuousOn_const.mul (hσhat_c.mul hu_h'_c))
    have i2 : IntervalIntegrable (fun x => EA * (σhat x * uStar' x)) volume 0 L :=
      hint_of_c (continuousOn_const.mul (hσhat_c.mul huStar'_c))
    have i3 : IntervalIntegrable (fun x => EA * ((EA * uStar' x) * u_h' x)) volume 0 L :=
      hint_of_c (continuousOn_const.mul (hσStar_c.mul hu_h'_c))
    have i4 : IntervalIntegrable (fun x => EA * ((EA * uStar' x) * uStar' x)) volume 0 L :=
      hint_of_c (continuousOn_const.mul (hσStar_c.mul huStar'_c))
    rw [intervalIntegral.integral_sub (i1.sub i2) (i3.sub i4),
        intervalIntegral.integral_sub i1 i2, intervalIntegral.integral_sub i3 i4,
        intervalIntegral.integral_const_mul, intervalIntegral.integral_const_mul,
        intervalIntegral.integral_const_mul, intervalIntegral.integral_const_mul,
        h_hat_h, h_hat_star, h_star_h, h_star_star]
    ring
  have h_pyth : barCompInner EA L (fun x => EA * u_h' x - σhat x) (fun x => EA * u_h' x - σhat x) =
      barCompInner EA L (fun x => EA * u_h' x - EA * uStar' x) (fun x => EA * u_h' x - EA * uStar' x) +
      barCompInner EA L (fun x => σhat x - EA * uStar' x) (fun x => σhat x - EA * uStar' x) := by
    have hdiff : ∀ x, (EA * u_h' x - σhat x) * (EA * u_h' x - σhat x) =
        (EA * u_h' x - EA * uStar' x) * (EA * u_h' x - EA * uStar' x) +
        (σhat x - EA * uStar' x) * (σhat x - EA * uStar' x) -
        2 * ((EA * u_h' x - EA * uStar' x) * (σhat x - EA * uStar' x)) := fun x => by ring
    unfold barCompInner at h_orth ⊢
    simp_rw [hdiff]
    have hcA : ContinuousOn (fun x => EA * u_h' x - EA * uStar' x) (Set.Icc 0 L) := hσh_c.sub hσStar_c
    have hcB : ContinuousOn (fun x => σhat x - EA * uStar' x) (Set.Icc 0 L) := hσhat_c.sub hσStar_c
    have iA : IntervalIntegrable (fun x => (EA * u_h' x - EA * uStar' x) * (EA * u_h' x - EA * uStar' x)) volume 0 L :=
      hint_of_c (hcA.mul hcA)
    have iB : IntervalIntegrable (fun x => (σhat x - EA * uStar' x) * (σhat x - EA * uStar' x)) volume 0 L :=
      hint_of_c (hcB.mul hcB)
    have iC : IntervalIntegrable (fun x => (EA * u_h' x - EA * uStar' x) * (σhat x - EA * uStar' x)) volume 0 L :=
      hint_of_c (hcA.mul hcB)
    rw [intervalIntegral.integral_sub (iA.add iB) (iC.const_mul 2),
        intervalIntegral.integral_add iA iB, intervalIntegral.integral_const_mul]
    linarith
  have h_nonneg : ∀ (f : ℝ → ℝ), ContinuousOn f (Set.Icc 0 L) → 0 ≤ barCompInner EA L f f := by
    intro f hf
    unfold barCompInner
    apply mul_nonneg (by positivity)
    exact intervalIntegral.integral_nonneg hL (fun x _ => mul_self_nonneg (f x))
  have h_primal_lb :
      ((∫ x in (0 : ℝ)..L, b x * u_h x) + Ptip * u_h L) -
        (1 / 2 : ℝ) * barCompInner EA L (fun x => EA * u_h' x) (fun x => EA * u_h' x) ≤
      (1 / 2 : ℝ) * barCompInner EA L (fun x => EA * uStar' x) (fun x => EA * uStar' x) := by
    have hnn := h_nonneg (fun x => EA * u_h' x - EA * uStar' x) (hσh_c.sub hσStar_c)
    have hexp : barCompInner EA L (fun x => EA * u_h' x - EA * uStar' x)
        (fun x => EA * u_h' x - EA * uStar' x) =
        barCompInner EA L (fun x => EA * u_h' x) (fun x => EA * u_h' x) -
        2 * ((∫ x in (0 : ℝ)..L, b x * u_h x) + Ptip * u_h L) +
        barCompInner EA L (fun x => EA * uStar' x) (fun x => EA * uStar' x) := by
      have hsq : ∀ x, (EA * u_h' x - EA * uStar' x) * (EA * u_h' x - EA * uStar' x) =
          (EA * u_h' x) * (EA * u_h' x) - 2 * (EA * ((EA * uStar' x) * u_h' x)) +
          (EA * uStar' x) * (EA * uStar' x) := fun x => by ring
      unfold barCompInner
      simp_rw [hsq]
      have i1 : IntervalIntegrable (fun x => (EA * u_h' x) * (EA * u_h' x)) volume 0 L :=
        hint_of_c (hσh_c.mul hσh_c)
      have i2 : IntervalIntegrable (fun x => EA * ((EA * uStar' x) * u_h' x)) volume 0 L :=
        hint_of_c (continuousOn_const.mul (hσStar_c.mul hu_h'_c))
      have i3 : IntervalIntegrable (fun x => (EA * uStar' x) * (EA * uStar' x)) volume 0 L :=
        hint_of_c (hσStar_c.mul hσStar_c)
      rw [intervalIntegral.integral_add (i1.sub (i2.const_mul 2)) i3,
          intervalIntegral.integral_sub i1 (i2.const_mul 2),
          intervalIntegral.integral_const_mul, intervalIntegral.integral_const_mul, h_star_h]
      field_simp [hEA_ne]
    linarith
  have h_dual_ub :
      (1 / 2 : ℝ) * barCompInner EA L (fun x => EA * uStar' x) (fun x => EA * uStar' x) ≤
      (1 / 2 : ℝ) * barCompInner EA L σhat σhat := by
    have hnn := h_nonneg (fun x => σhat x - EA * uStar' x) (hσhat_c.sub hσStar_c)
    have hexp : barCompInner EA L (fun x => σhat x - EA * uStar' x) (fun x => σhat x - EA * uStar' x) =
        barCompInner EA L σhat σhat -
        barCompInner EA L (fun x => EA * uStar' x) (fun x => EA * uStar' x) := by
      have hsq : ∀ x, (σhat x - EA * uStar' x) * (σhat x - EA * uStar' x) =
          σhat x * σhat x - 2 * (EA * (σhat x * uStar' x)) +
          (EA * uStar' x) * (EA * uStar' x) := fun x => by ring
      have hstar_val : barCompInner EA L (fun x => EA * uStar' x) (fun x => EA * uStar' x) =
          (∫ x in (0 : ℝ)..L, b x * uStar x) + Ptip * uStar L := by
        rw [hconv, h_star_star]
      unfold barCompInner at hstar_val ⊢
      simp_rw [hsq]
      have i1 : IntervalIntegrable (fun x => σhat x * σhat x) volume 0 L :=
        hint_of_c (hσhat_c.mul hσhat_c)
      have i2 : IntervalIntegrable (fun x => EA * (σhat x * uStar' x)) volume 0 L :=
        hint_of_c (continuousOn_const.mul (hσhat_c.mul huStar'_c))
      have i3 : IntervalIntegrable (fun x => (EA * uStar' x) * (EA * uStar' x)) volume 0 L :=
        hint_of_c (hσStar_c.mul hσStar_c)
      rw [intervalIntegral.integral_add (i1.sub (i2.const_mul 2)) i3,
          intervalIntegral.integral_sub i1 (i2.const_mul 2),
          intervalIntegral.integral_const_mul, intervalIntegral.integral_const_mul, h_hat_star]
      have hmul : (1 / EA) * (2 * (EA * ((∫ x in (0 : ℝ)..L, b x * uStar x) + Ptip * uStar L))) =
          2 * ((∫ x in (0 : ℝ)..L, b x * uStar x) + Ptip * uStar L) := by
        field_simp [hEA_ne]
      linarith
    linarith
  exact ⟨h_orth, h_pyth, h_primal_lb, h_dual_ub⟩

end

end ContinuumFEM
