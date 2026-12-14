import Mathlib.Basic.Real.Basic
import Mathlib.Analysis.Real.Sqrt
import Mathlib.Algebra.Module.Basic
import Mathlib.Tactic

/-!
# Continuum & Abstract Prager–Synge Hypercircle Theory

This module formalizes the exact variational duality and hypercircle geometry of linear
continuum elasticity over an arbitrary real vector space `Σ` of stress fields (covering
both infinite-dimensional continuum `L²(Ω; Sym₂)` stress spaces and finite-dimensional
piecewise-polynomial stress spaces on triangulated meshes).

Given a symmetric positive-semidefinite (or positive-definite) compliance bilinear form
`a(σ, τ) = ∫_Ω σ : C⁻¹ τ dA`, we establish:

1. Exact quadratic expansion, parallelogram law, and Cauchy–Schwarz inequality for the
   compliance energy norm `‖σ‖_{C⁻¹} = √(a(σ, σ))`.
2. **Prager–Synge Orthogonality & Pythagoras**: whenever a kinematically admissible primal
   stress `σ_h` and a statically admissible equilibrated stress `σ̂` satisfy virtual-work
   orthogonality `a(σ_h - σ*, σ̂ - σ*) = 0`, we have
   `‖σ_h - σ̂‖² = ‖σ_h - σ*‖² + ‖σ̂ - σ*‖²`.
3. **Prager–Synge Hypercircle Identity**: the true continuum stress `σ*` lies on the exact
   sphere centered at the midpoint `σ_m = ½(σ_h + σ̂)` of exact radius `½‖σ_h - σ̂‖`,
   completely independent of mesh size `h` or unknown interpolation constants.
4. **Guaranteed A-Posteriori Error Bounds**: `‖σ* - σ_h‖ ≤ ‖σ_h - σ̂‖` and
   `‖σ* - σ̂‖ ≤ ‖σ_h - σ̂‖`, with exact zero-gap characterization under positive definiteness.
5. **Two-Sided Energy Brackets (Mixed, Force-Loaded, and Displacement-Loaded BCs)**:
   - General mixed BCs: `L_dual(σ̂) ≤ Π* ≤ U_primal(u_h)` with exact gap
     `U_primal - L_dual = ½‖σ_h - σ̂‖²`.
   - Homogeneous Dirichlet (force-loaded, `D = 0`): `E_low(u_h) ≤ E* ≤ E_high(σ̂)` with
     exact relative energy-norm error guarantees for both `σ_h` and the midpoint `σ_m`
     (exact 2× improvement for `σ_m`).
   - Pure Dirichlet (displacement-loaded, `L_ext = 0`): `L_dual(σ̂) ≤ E* ≤ U_primal(u_h)`.
6. **Goal-Oriented Quantity-of-Interest (QoI) Bracket**: exact dual-adjoint Prager–Synge
   bounds on any linear compliance functional `Q(u*) = a(σ*, σ*_adj)`.
-/

namespace ContinuumFEM

/-- A real vector space `Σ` equipped with a symmetric positive-semidefinite compliance
bilinear form `a(σ, τ) = ⟨σ, C⁻¹ τ⟩`. -/
structure ComplianceSpace (E : Type*) [AddCommGroup E] [Module ℝ E] where
  a : E → E → ℝ
  symm : ∀ σ τ, a σ τ = a τ σ
  add_left : ∀ σ₁ σ₂ τ, a (σ₁ + σ₂) τ = a σ₁ τ + a σ₂ τ
  smul_left : ∀ (c : ℝ) (σ τ : E), a (c • σ) τ = c * a σ τ
  nonneg : ∀ σ, 0 ≤ a σ σ

/-- A `ComplianceSpace` is strictly positive definite when `a(σ, σ) = 0 ↔ σ = 0`. -/
def ComplianceSpace.PosDef {E : Type*} [AddCommGroup E] [Module ℝ E]
    (cs : ComplianceSpace E) : Prop :=
  ∀ σ : E, cs.a σ σ = 0 → σ = 0

namespace ComplianceSpace

variable {E : Type*} [AddCommGroup E] [Module ℝ E] (cs : ComplianceSpace E)

/-- Squared compliance energy norm `‖σ‖²_{C⁻¹} := a(σ, σ)`. -/
def normSq (σ : E) : ℝ := cs.a σ σ

/-- Compliance energy norm `‖σ‖_{C⁻¹} := √(a(σ, σ))`. -/
noncomputable def norm (σ : E) : ℝ := Real.sqrt (cs.normSq σ)

lemma add_right (σ τ₁ τ₂ : E) : cs.a σ (τ₁ + τ₂) = cs.a σ τ₁ + cs.a σ τ₂ := by
  rw [cs.symm, cs.add_left, cs.symm τ₁ σ, cs.symm τ₂ σ]

lemma smul_right (c : ℝ) (σ τ : E) : cs.a σ (c • τ) = c * cs.a σ τ := by
  rw [cs.symm, cs.smul_left, cs.symm τ σ]

lemma zero_left (τ : E) : cs.a 0 τ = 0 := by
  have h := cs.smul_left 0 0 τ
  simpa using h

lemma zero_right (σ : E) : cs.a σ 0 = 0 := by
  rw [cs.symm, cs.zero_left]

lemma neg_left (σ τ : E) : cs.a (-σ) τ = -cs.a σ τ := by
  have h := cs.smul_left (-1) σ τ
  simpa using h

lemma neg_right (σ τ : E) : cs.a σ (-τ) = -cs.a σ τ := by
  rw [cs.symm, cs.neg_left, cs.symm]

lemma sub_left (σ₁ σ₂ τ : E) : cs.a (σ₁ - σ₂) τ = cs.a σ₁ τ - cs.a σ₂ τ := by
  rw [sub_eq_add_neg, cs.add_left, cs.neg_left, sub_eq_add_neg]

lemma sub_right (σ τ₁ τ₂ : E) : cs.a σ (τ₁ - τ₂) = cs.a σ τ₁ - cs.a σ τ₂ := by
  rw [sub_eq_add_neg, cs.add_right, cs.neg_right, sub_eq_add_neg]

lemma normSq_nonneg (σ : E) : 0 ≤ cs.normSq σ := cs.nonneg σ

lemma norm_nonneg (σ : E) : 0 ≤ cs.norm σ := Real.sqrt_nonneg _

lemma norm_sq_eq_normSq (σ : E) : (cs.norm σ) ^ 2 = cs.normSq σ :=
  Real.sq_sqrt (cs.normSq_nonneg σ)

lemma normSq_smul (c : ℝ) (σ : E) : cs.normSq (c • σ) = c ^ 2 * cs.normSq σ := by
  unfold normSq
  rw [cs.smul_left, cs.smul_right]
  ring

lemma normSq_neg (σ : E) : cs.normSq (-σ) = cs.normSq σ := by
  unfold normSq
  rw [cs.neg_left, cs.neg_right, neg_neg]

/-- **Theorem 1.1 (`compliance_normSq_add`):**
Exact quadratic expansion `‖σ + τ‖²_{C⁻¹} = ‖σ‖²_{C⁻¹} + 2 a(σ, τ) + ‖τ‖²_{C⁻¹}`. -/
theorem compliance_normSq_add (σ τ : E) :
    cs.normSq (σ + τ) = cs.normSq σ + 2 * cs.a σ τ + cs.normSq τ := by
  unfold normSq
  rw [cs.add_left, cs.add_right, cs.add_right, cs.symm τ σ]
  ring

/-- **Theorem 1.2 (`compliance_normSq_sub`):**
Exact difference expansion `‖σ - τ‖²_{C⁻¹} = ‖σ‖²_{C⁻¹} - 2 a(σ, τ) + ‖τ‖²_{C⁻¹}`. -/
theorem compliance_normSq_sub (σ τ : E) :
    cs.normSq (σ - τ) = cs.normSq σ - 2 * cs.a σ τ + cs.normSq τ := by
  unfold normSq
  rw [cs.sub_left, cs.sub_right, cs.sub_right, cs.symm τ σ]
  ring

/-- **Theorem 1.3 (`compliance_parallelogram_law`):**
Parallelogram identity in the compliance energy norm:
`‖σ + τ‖² + ‖σ - τ‖² = 2‖σ‖² + 2‖τ‖²`. -/
theorem compliance_parallelogram_law (σ τ : E) :
    cs.normSq (σ + τ) + cs.normSq (σ - τ) = 2 * cs.normSq σ + 2 * cs.normSq τ := by
  rw [cs.compliance_normSq_add, cs.compliance_normSq_sub]
  ring

/-- **Theorem 1.4 (`compliance_cauchy_schwarz`):**
Cauchy–Schwarz inequality for the compliance bilinear form:
`(a(σ, τ))² ≤ ‖σ‖²_{C⁻¹} · ‖τ‖²_{C⁻¹}` and `|a(σ, τ)| ≤ ‖σ‖_{C⁻¹} · ‖τ‖_{C⁻¹}`. -/
theorem compliance_cauchy_schwarz (σ τ : E) :
    (cs.a σ τ) ^ 2 ≤ cs.normSq σ * cs.normSq τ ∧
    |cs.a σ τ| ≤ cs.norm σ * cs.norm τ := by
  have hsq : (cs.a σ τ) ^ 2 ≤ cs.normSq σ * cs.normSq τ := by
    by_cases hτ : cs.normSq τ = 0
    · have hzero : cs.a σ τ = 0 := by
        by_contra hne
        let s : ℝ := -(cs.normSq σ + 1) / (2 * cs.a σ τ)
        have hnn2 : 0 ≤ cs.normSq (σ + s • τ) := cs.normSq_nonneg _
        rw [cs.compliance_normSq_add, cs.smul_right, cs.normSq_smul, hτ] at hnn2
        have hcancel : 2 * (s * cs.a σ τ) = -(cs.normSq σ + 1) := by
          dsimp only [s]
          field_simp [hne]
        linarith
      rw [hzero, hτ]; norm_num
    · have hτpos : 0 < cs.normSq τ := lt_of_le_of_ne (cs.normSq_nonneg τ) (Ne.symm hτ)
      have hnn := cs.normSq_nonneg (cs.normSq τ • σ - cs.a σ τ • τ)
      rw [cs.compliance_normSq_sub, cs.normSq_smul, cs.normSq_smul,
          cs.smul_left, cs.smul_right] at hnn
      have hfac : cs.normSq τ * (cs.normSq σ * cs.normSq τ - (cs.a σ τ) ^ 2) ≥ 0 := by
        nlinarith
      nlinarith
  refine ⟨hsq, ?_⟩
  have hprod_nn : 0 ≤ cs.norm σ * cs.norm τ := mul_nonneg (cs.norm_nonneg σ) (cs.norm_nonneg τ)
  have hprod_sq : (cs.norm σ * cs.norm τ) ^ 2 = cs.normSq σ * cs.normSq τ := by
    rw [mul_pow, cs.norm_sq_eq_normSq, cs.norm_sq_eq_normSq]
  have habs_sq : |cs.a σ τ| ^ 2 ≤ (cs.norm σ * cs.norm τ) ^ 2 := by
    rw [sq_abs, hprod_sq]; exact hsq
  nlinarith [abs_nonneg (cs.a σ τ)]

/-! ### Prager–Synge Hypercircle Geometry -/

/-- **Theorem 1.5 (`prager_synge_pythagoras`):**
If a kinematically admissible primal stress `σh` and a statically admissible equilibrated
stress `σhat` satisfy Prager–Synge virtual-work orthogonality
`a(σh - σstar, σhat - σstar) = 0`, then the constitutive relation error splits orthogonally:
`‖σh - σhat‖² = ‖σh - σstar‖² + ‖σhat - σstar‖²`. -/
theorem prager_synge_pythagoras (σstar σh σhat : E)
    (horth : cs.a (σh - σstar) (σhat - σstar) = 0) :
    cs.normSq (σh - σhat) = cs.normSq (σh - σstar) + cs.normSq (σhat - σstar) := by
  have hsplit : σh - σhat = (σh - σstar) - (σhat - σstar) := by abel
  rw [hsplit, cs.compliance_normSq_sub, horth]
  ring

/-- **Theorem 1.6 (`prager_synge_hypercircle_identity`):**
Exact Prager–Synge Hypercircle Identity: the exact continuum stress `σstar` lies on the
compliance sphere centered at the arithmetic midpoint `σm = ½(σh + σhat)` of squared radius
`¼‖σh - σhat‖²`:
`‖σstar - ½(σh + σhat)‖²_{C⁻¹} = ¼‖σh - σhat‖²_{C⁻¹}`. -/
theorem prager_synge_hypercircle_identity (σstar σh σhat : E)
    (horth : cs.a (σh - σstar) (σhat - σstar) = 0) :
    cs.normSq (σstar - ((1 / 2 : ℝ) • (σh + σhat))) = (1 / 4 : ℝ) * cs.normSq (σh - σhat) := by
  have hsplit : σstar - ((1 / 2 : ℝ) • (σh + σhat)) =
      (-(1 / 2 : ℝ)) • ((σh - σstar) + (σhat - σstar)) := by
    module
  rw [hsplit, cs.normSq_smul, cs.compliance_normSq_add, horth,
      cs.prager_synge_pythagoras σstar σh σhat horth]
  ring

/-- **Theorem 1.7 (`prager_synge_hypercircle_radius`):**
Exact hypercircle norm radius: the midpoint stress `σm = ½(σh + σhat)` satisfies the exact
equality `‖σstar - σm‖_{C⁻¹} = ½‖σh - σhat‖_{C⁻¹}` (strictly halving the constitutive error!). -/
theorem prager_synge_hypercircle_radius (σstar σh σhat : E)
    (horth : cs.a (σh - σstar) (σhat - σstar) = 0) :
    cs.norm (σstar - ((1 / 2 : ℝ) • (σh + σhat))) = (1 / 2 : ℝ) * cs.norm (σh - σhat) := by
  unfold norm
  rw [cs.prager_synge_hypercircle_identity σstar σh σhat horth]
  rw [Real.sqrt_mul (by norm_num : (0 : ℝ) ≤ 1 / 4)]
  have h4 : Real.sqrt (1 / 4 : ℝ) = 1 / 2 := by
    rw [show (1 / 4 : ℝ) = (1 / 2) ^ 2 by norm_num, Real.sqrt_sq (by norm_num)]
  rw [h4]

/-- **Theorem 1.8 (`prager_synge_guaranteed_error_bounds`):**
Mesh-independent guaranteed a-posteriori error bounds for BOTH the primal FEM stress `σh`
and the equilibrated dual stress `σhat`:
`‖σstar - σh‖² ≤ ‖σh - σhat‖²`, `‖σstar - σhat‖² ≤ ‖σh - σhat‖²`,
and equivalently in energy norm `‖σstar - σh‖ ≤ ‖σh - σhat‖`, `‖σstar - σhat‖ ≤ ‖σh - σhat‖`. -/
theorem prager_synge_guaranteed_error_bounds (σstar σh σhat : E)
    (horth : cs.a (σh - σstar) (σhat - σstar) = 0) :
    cs.normSq (σstar - σh) ≤ cs.normSq (σh - σhat) ∧
    cs.normSq (σstar - σhat) ≤ cs.normSq (σh - σhat) ∧
    cs.norm (σstar - σh) ≤ cs.norm (σh - σhat) ∧
    cs.norm (σstar - σhat) ≤ cs.norm (σh - σhat) := by
  have hpyth := cs.prager_synge_pythagoras σstar σh σhat horth
  have h1 : cs.normSq (σstar - σh) = cs.normSq (σh - σstar) := by
    rw [show σstar - σh = -(σh - σstar) by abel, cs.normSq_neg]
  have h2 : cs.normSq (σstar - σhat) = cs.normSq (σhat - σstar) := by
    rw [show σstar - σhat = -(σhat - σstar) by abel, cs.normSq_neg]
  have hb1 : cs.normSq (σstar - σh) ≤ cs.normSq (σh - σhat) := by
    linarith [cs.normSq_nonneg (σhat - σstar)]
  have hb2 : cs.normSq (σstar - σhat) ≤ cs.normSq (σh - σhat) := by
    linarith [cs.normSq_nonneg (σh - σstar)]
  exact ⟨hb1, hb2, Real.sqrt_le_sqrt hb1, Real.sqrt_le_sqrt hb2⟩

/-- **Theorem 1.9 (`prager_synge_exact_zero_gap_characterization`):**
Under positive-definite compliance, the Prager–Synge error vanishes (`‖σh - σhat‖² = 0`)
if and only if BOTH the primal FEM stress and the equilibrated dual stress equal the exact
continuum PDE solution `σstar` (`σh = σstar ∧ σhat = σstar`). -/
theorem prager_synge_exact_zero_gap_characterization (hpd : cs.PosDef) (σstar σh σhat : E)
    (horth : cs.a (σh - σstar) (σhat - σstar) = 0) :
    cs.normSq (σh - σhat) = 0 ↔ σh = σstar ∧ σhat = σstar := by
  constructor
  · intro h0
    have hpyth := cs.prager_synge_pythagoras σstar σh σhat horth
    have h1 : cs.normSq (σh - σstar) = 0 := by
      linarith [cs.normSq_nonneg (σh - σstar), cs.normSq_nonneg (σhat - σstar)]
    have h2 : cs.normSq (σhat - σstar) = 0 := by
      linarith [cs.normSq_nonneg (σh - σstar), cs.normSq_nonneg (σhat - σstar)]
    exact ⟨sub_eq_zero.mp (hpd _ h1), sub_eq_zero.mp (hpd _ h2)⟩
  · rintro ⟨rfl, rfl⟩
    simp [normSq, cs.zero_left]

/-! ### Exact Two-Sided Energy Brackets (Potential & Strain Energy) -/

/-- **Theorem 1.10 (`prager_synge_potential_energy_bracket`):**
Universal mixed-BC two-sided potential-energy bracket (Minimum Potential Energy +
Fraeijs de Veubeke Complementary Energy Principle). -/
theorem prager_synge_potential_energy_bracket
    (σstar σh σhat : E) (L_h L_star D_hat D_star : ℝ)
    (h_mesh_vw : cs.a σh σhat = L_h + D_hat)
    (h_star_h : cs.a σstar σh = L_h + D_star)
    (h_star_hat : cs.a σstar σhat = L_star + D_hat)
    (h_clapeyron : cs.a σstar σstar = L_star + D_star) :
    let Pi_star := (1 / 2 : ℝ) * cs.normSq σstar - L_star
    let U_primal := (1 / 2 : ℝ) * cs.normSq σh - L_h
    let L_dual := D_hat - (1 / 2 : ℝ) * cs.normSq σhat
    cs.a (σh - σstar) (σhat - σstar) = 0 ∧
    L_dual ≤ Pi_star ∧
    Pi_star ≤ U_primal ∧
    U_primal - Pi_star = (1 / 2 : ℝ) * cs.normSq (σh - σstar) ∧
    Pi_star - L_dual = (1 / 2 : ℝ) * cs.normSq (σhat - σstar) ∧
    U_primal - L_dual = (1 / 2 : ℝ) * cs.normSq (σh - σhat) := by
  have horth : cs.a (σh - σstar) (σhat - σstar) = 0 := by
    rw [cs.sub_left, cs.sub_right, cs.sub_right]
    rw [h_mesh_vw, cs.symm σh σstar, h_star_h, h_star_hat, h_clapeyron]
    ring
  have hU : ((1 / 2 : ℝ) * cs.normSq σh - L_h) - ((1 / 2 : ℝ) * cs.normSq σstar - L_star) =
      (1 / 2 : ℝ) * cs.normSq (σh - σstar) := by
    rw [cs.compliance_normSq_sub, cs.symm σh σstar, h_star_h]
    unfold normSq at *
    linarith [h_clapeyron]
  have hL : ((1 / 2 : ℝ) * cs.normSq σstar - L_star) - (D_hat - (1 / 2 : ℝ) * cs.normSq σhat) =
      (1 / 2 : ℝ) * cs.normSq (σhat - σstar) := by
    rw [cs.compliance_normSq_sub, cs.symm σhat σstar, h_star_hat]
    unfold normSq at *
    linarith [h_clapeyron]
  have hgap : ((1 / 2 : ℝ) * cs.normSq σh - L_h) - (D_hat - (1 / 2 : ℝ) * cs.normSq σhat) =
      (1 / 2 : ℝ) * cs.normSq (σh - σhat) := by
    rw [cs.compliance_normSq_sub, h_mesh_vw]
    ring
  refine ⟨horth, ?_, ?_, hU, hL, hgap⟩
  · linarith [cs.normSq_nonneg (σhat - σstar)]
  · linarith [cs.normSq_nonneg (σh - σstar)]

/-- **Theorem 1.11 (`prager_synge_strain_energy_bracket`):**
Exact two-sided strain-energy bracket for homogeneous Dirichlet problems (`u = 0` on `Γ_D`,
so `D_hat = D_star = 0` and true strain energy `E* = ½‖σ*‖² = -Π*`):
`E_low(u_h) ≤ E* ≤ E_high(σ̂)` where `E_low = L_ext(u_h) - ½‖σh‖²` and `E_high = ½‖σ̂‖²`,
with exact gap `E_high - E_low = ½‖σh - σ̂‖²`. -/
theorem prager_synge_strain_energy_bracket
    (σstar σh σhat : E) (L_h L_star : ℝ)
    (h_mesh_vw : cs.a σh σhat = L_h)
    (h_star_h : cs.a σstar σh = L_h)
    (h_star_hat : cs.a σstar σhat = L_star)
    (h_clapeyron : cs.a σstar σstar = L_star) :
    let E_star := (1 / 2 : ℝ) * cs.normSq σstar
    let E_low := L_h - (1 / 2 : ℝ) * cs.normSq σh
    let E_high := (1 / 2 : ℝ) * cs.normSq σhat
    cs.a (σh - σstar) (σhat - σstar) = 0 ∧
    E_low ≤ E_star ∧
    E_star ≤ E_high ∧
    E_star - E_low = (1 / 2 : ℝ) * cs.normSq (σh - σstar) ∧
    E_high - E_star = (1 / 2 : ℝ) * cs.normSq (σhat - σstar) ∧
    E_high - E_low = (1 / 2 : ℝ) * cs.normSq (σh - σhat) := by
  have h := cs.prager_synge_potential_energy_bracket σstar σh σhat L_h L_star 0 0
    (by simpa using h_mesh_vw) (by simpa using h_star_h)
    (by simpa using h_star_hat) (by simpa using h_clapeyron)
  rcases h with ⟨horth, hL, hU, hUeq, hLeq, hgap⟩
  have hE : (1 / 2 : ℝ) * cs.normSq σstar = -((1 / 2 : ℝ) * cs.normSq σstar - L_star) := by
    unfold normSq; linarith
  refine ⟨horth, ?_, ?_, ?_, ?_, ?_⟩ <;> linarith

/-- **Theorem 1.12 (`prager_synge_displacement_energy_bracket`):**
Exact two-sided strain-energy bracket for pure displacement-driven problems (`b = 0, t̄ = 0`,
so `L_h = L_star = 0` and true strain energy `E* = ½‖σ*‖² = +Π*`):
`L_dual(σ̂) ≤ E* ≤ U_primal(u_h)` where `L_dual = D(σ̂) - ½‖σ̂‖²` and `U_primal = ½‖σh‖²`,
with exact gap `U_primal - L_dual = ½‖σh - σ̂‖²`. -/
theorem prager_synge_displacement_energy_bracket
    (σstar σh σhat : E) (D_hat D_star : ℝ)
    (h_mesh_vw : cs.a σh σhat = D_hat)
    (h_star_h : cs.a σstar σh = D_star)
    (h_star_hat : cs.a σstar σhat = D_hat)
    (h_clapeyron : cs.a σstar σstar = D_star) :
    let E_star := (1 / 2 : ℝ) * cs.normSq σstar
    let U_primal := (1 / 2 : ℝ) * cs.normSq σh
    let L_dual := D_hat - (1 / 2 : ℝ) * cs.normSq σhat
    cs.a (σh - σstar) (σhat - σstar) = 0 ∧
    L_dual ≤ E_star ∧
    E_star ≤ U_primal ∧
    U_primal - L_dual = (1 / 2 : ℝ) * cs.normSq (σh - σhat) := by
  have h := cs.prager_synge_potential_energy_bracket σstar σh σhat 0 0 D_hat D_star
    (by simpa using h_mesh_vw) (by simpa using h_star_h)
    (by simpa using h_star_hat) (by simpa using h_clapeyron)
  rcases h with ⟨horth, hL, hU, _, _, hgap⟩
  exact ⟨horth, by simpa using hL, by simpa using hU, by simpa using hgap⟩

/-- **Theorem 1.13 (`prager_synge_relative_error_bound`):**
Guaranteed relative energy-norm error bounds for any positive strain-energy lower bound
`0 < E_low ≤ ½‖σ*‖²`:
1. Primal FEM relative error: `‖σ* - σh‖² / ‖σ*‖² ≤ ‖σh - σ̂‖² / (2 E_low)`,
2. Dual equilibrated relative error: `‖σ* - σ̂‖² / ‖σ*‖² ≤ ‖σh - σ̂‖² / (2 E_low)`,
3. Midpoint stress `σm = ½(σh + σ̂)` relative error (exact 2× sharper in norm, 4× in squared norm):
   `‖σ* - σm‖² / ‖σ*‖² ≤ ‖σh - σ̂‖² / (8 E_low)`! -/
theorem prager_synge_relative_error_bound
    (σstar σh σhat : E) (E_low : ℝ)
    (horth : cs.a (σh - σstar) (σhat - σstar) = 0)
    (hE_pos : 0 < E_low)
    (hE_le : E_low ≤ (1 / 2 : ℝ) * cs.normSq σstar) :
    cs.normSq (σstar - σh) / cs.normSq σstar ≤ cs.normSq (σh - σhat) / (2 * E_low) ∧
    cs.normSq (σstar - σhat) / cs.normSq σstar ≤ cs.normSq (σh - σhat) / (2 * E_low) ∧
    cs.normSq (σstar - (1 / 2 : ℝ) • (σh + σhat)) / cs.normSq σstar ≤
      cs.normSq (σh - σhat) / (8 * E_low) := by
  have h2E_pos : 0 < 2 * E_low := by linarith
  have hnorm_ge : 2 * E_low ≤ cs.normSq σstar := by linarith
  have hnorm_pos : 0 < cs.normSq σstar := lt_of_lt_of_le h2E_pos hnorm_ge
  have hb := cs.prager_synge_guaranteed_error_bounds σstar σh σhat horth
  have hmid := cs.prager_synge_hypercircle_identity σstar σh σhat horth
  have hnn := cs.normSq_nonneg (σh - σhat)
  refine ⟨?_, ?_, ?_⟩
  · calc cs.normSq (σstar - σh) / cs.normSq σstar
        ≤ cs.normSq (σh - σhat) / cs.normSq σstar :=
          div_le_div_of_nonneg_right hb.1 (le_of_lt hnorm_pos)
      _ ≤ cs.normSq (σh - σhat) / (2 * E_low) :=
          div_le_div_of_nonneg_left hnn h2E_pos hnorm_ge
  · calc cs.normSq (σstar - σhat) / cs.normSq σstar
        ≤ cs.normSq (σh - σhat) / cs.normSq σstar :=
          div_le_div_of_nonneg_right hb.2.1 (le_of_lt hnorm_pos)
      _ ≤ cs.normSq (σh - σhat) / (2 * E_low) :=
          div_le_div_of_nonneg_left hnn h2E_pos hnorm_ge
  · rw [hmid]
    calc (1 / 4 : ℝ) * cs.normSq (σh - σhat) / cs.normSq σstar
        ≤ (1 / 4 : ℝ) * cs.normSq (σh - σhat) / (2 * E_low) :=
          div_le_div_of_nonneg_left (by positivity) h2E_pos hnorm_ge
      _ = cs.normSq (σh - σhat) / (8 * E_low) := by ring

/-! ### Goal-Oriented Quantity-of-Interest (QoI) Dual-Adjoint Bracket -/

/-- **Theorem 1.14 (`prager_synge_goal_oriented_qoi_bracket`):**
Exact Prager–Synge / Ladevèze–Pelle goal-oriented Quantity-of-Interest (QoI) bracket. -/
theorem prager_synge_goal_oriented_qoi_bracket
    (σstar σh σhat σstarA σhA σhatA : E)
    (h_p_orth : cs.a (σstar - σhat) σhA = 0)
    (h_a_orth : cs.a σh (σstarA - σhatA) = 0)
    (h_cross1 : cs.a (σstar - σh) (σstarA - σhatA) = 0)
    (h_cross2 : cs.a (σstar - σhat) (σstarA - σhA) = 0)
    (h_self_p : cs.a (σstar - σh) (σstar - σhat) = 0) :
    let Q_star := cs.a σstar σstarA
    let Q_center := (1 / 2 : ℝ) * (cs.a σhat σhA + cs.a σh σhatA + cs.a σhat σhatA - cs.a σh σhA)
    let R_qoi := (1 / 2 : ℝ) * cs.norm (σh - σhat) * cs.norm (σhA - σhatA)
    |Q_star - Q_center| ≤ R_qoi := by
  set eP := σstar - σh
  set dP := σstar - σhat
  set eA := σstarA - σhA
  set dA := σstarA - σhatA
  have hQ_decomp : cs.a σstar σstarA -
      (1 / 2 : ℝ) * (cs.a σhat σhA + cs.a σh σhatA + cs.a σhat σhatA - cs.a σh σhA) =
      (1 / 2 : ℝ) * cs.a (eP + dP) (eA - dA) := by
    have h1 : cs.a σstar σhA = cs.a σhat σhA := by
      have := h_p_orth; rw [cs.sub_left] at this; linarith
    have h2 : cs.a σh σstarA = cs.a σh σhatA := by
      have := h_a_orth; rw [cs.sub_right] at this; linarith
    have h3 : cs.a eP dA = 0 := h_cross1
    have h4 : cs.a dP eA = 0 := h_cross2
    have h_lhs : cs.a (eP + dP) (eA - dA) = cs.a eP eA - cs.a dP dA := by
      rw [cs.add_left eP dP, cs.sub_right eP eA dA, cs.sub_right dP eA dA, h3, h4]
      ring
    have h_sum : cs.a eP eA + cs.a dP dA = cs.a (σhat - σh) (σhatA - σhA) := by
      have hsub1 : eP - dP = σhat - σh := by dsimp only [eP, dP]; abel
      have hsub2 : eA - dA = σhatA - σhA := by dsimp only [eA, dA]; abel
      rw [← hsub1, ← hsub2, cs.sub_left eP dP, cs.sub_right eP eA dA, cs.sub_right dP eA dA, h3, h4]
      ring
    have h_ePeA : cs.a eP eA = cs.a σstar σstarA - cs.a σhat σhA - cs.a σh σhatA + cs.a σh σhA := by
      dsimp only [eP, eA]
      rw [cs.sub_left, cs.sub_right, cs.sub_right, h1, h2]
      ring
    have h_diff : cs.a (σhat - σh) (σhatA - σhA) =
        cs.a σhat σhatA - cs.a σhat σhA - cs.a σh σhatA + cs.a σh σhA := by
      rw [cs.sub_left, cs.sub_right, cs.sub_right]
      ring
    linarith
  have hnorm_ePdP : cs.norm (eP + dP) = cs.norm (σh - σhat) := by
    unfold norm
    congr 1
    have h1 : cs.normSq (eP + dP) = cs.normSq eP + cs.normSq dP := by
      rw [cs.compliance_normSq_add, h_self_p]; ring
    have h2 : cs.normSq (σh - σhat) = cs.normSq eP + cs.normSq dP := by
      have hs : σh - σhat = dP - eP := by dsimp only [eP, dP]; abel
      rw [hs, cs.compliance_normSq_sub, cs.symm dP eP, h_self_p]; ring
    linarith
  have hnorm_eAdA : cs.norm (eA - dA) = cs.norm (σhA - σhatA) := by
    unfold norm
    congr 1
    have hs : eA - dA = -(σhA - σhatA) := by dsimp only [eA, dA]; abel
    rw [hs, cs.normSq_neg]
  dsimp only
  rw [hQ_decomp, abs_mul, abs_of_nonneg (by norm_num : (0 : ℝ) ≤ 1 / 2)]
  have hcs := (cs.compliance_cauchy_schwarz (eP + dP) (eA - dA)).2
  rw [hnorm_ePdP, hnorm_eAdA] at hcs
  linarith

end ComplianceSpace

end ContinuumFEM
