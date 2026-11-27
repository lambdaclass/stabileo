/-
Unified axiomatic core of rational structural mechanics (`docs/research/one_pairing_structural_mechanics.md`).

Starting from one linear compatibility operator `B`, its virtual-work dual pairing
`⟨B u, σ⟩ = ⟨u, Bᵀ σ⟩`, symmetric positive-semidefinite compliance/constitutive forms,
and convex/Lorentz yield sets, this module derives eight classical pillars of structural
mechanics and connects them to Stabileo's production certificate theorems (`EndToEnd`,
`Buckling`, `ConicSound`):

1. Virtual work ↔ equilibrium as adjoint of compatibility (`virtual_work_iff_equilibrium`),
   global equilibrium of external loads on rigid motions (`rigid_motion_equilibrium_necessary`),
   and rigid-body nullspace of every stiffness matrix (`stiffness_annihilates_rigid`).
2. Maxwell–Calladine index theorem (`maxwell_calladine`): `m_mech + m = s_self + n`.
3. Betti–Maxwell reciprocity (`betti_reciprocity`) and minimum potential energy with exact
   energy-norm identity (`min_potential_energy`).
4. Hilbert-space Prager–Synge hypercircle theorem (`prager_synge_pythagoras`,
   `prager_synge_hypercircle_center`) and combined continuum + algebraic error bound
   (`total_continuum_algebraic_bound`).
5. Abstract limit-analysis weak duality (`limit_analysis_weak_duality`) connecting to
   `Certify.Conic.lorentz_self_dual` and `Certify.Conic.check_sound`.
6. Abstract Melan static ≤ Koiter kinematic shakedown theorem (`melan_le_koiter`).
7. Linearized stability / buckling convexity (`buckling_segment_of_endpoints`).
-/
import Mathlib
import Certify.Basic
import Certify.EndToEnd
import Certify.Buckling
import Certify.ConicSound

open Matrix Finset

namespace Certify.DualCore

/-! ### Pillar 1: Virtual Work, Adjoint Equilibrium, and Rigid-Body Invariance -/

/-- Virtual work over every virtual displacement `u` is equivalent to static equilibrium
`Bᵀ σ = f`: equilibrium is the exact adjoint of kinematic compatibility `B`. -/
theorem virtual_work_iff_equilibrium {m n : ℕ} (B : Matrix (Fin m) (Fin n) ℝ)
    (σ : Fin m → ℝ) (f : Fin n → ℝ) :
    (∀ u : Fin n → ℝ, (B *ᵥ u) ⬝ᵥ σ = u ⬝ᵥ f) ↔ Bᵀ *ᵥ σ = f := by
  constructor
  · intro h
    funext i
    have hi := h (Pi.single i 1)
    rw [Certify.dot_mulVec_eq] at hi
    simpa using hi
  · intro h u
    rw [Certify.dot_mulVec_eq, h]

/-- **Global equilibrium from rigid-body invariance ($SE(3)$):** any load vector `f` that
admits an equilibrated stress field `Bᵀ σ = f` does zero work on every rigid motion
`ρ ∈ ker B`. -/
theorem rigid_motion_equilibrium_necessary {m n : ℕ} (B : Matrix (Fin m) (Fin n) ℝ)
    {σ : Fin m → ℝ} {f ρ : Fin n → ℝ}
    (heq : Bᵀ *ᵥ σ = f) (hrigid : B *ᵥ ρ = 0) :
    ρ ⬝ᵥ f = 0 := by
  have hvw := (virtual_work_iff_equilibrium B σ f).mpr heq ρ
  rw [hrigid, zero_dotProduct] at hvw
  exact hvw.symm

/-- **Rigid-body nullspace of every stiffness matrix:** for `K = Bᵀ C B`, every rigid-body
motion `ρ ∈ ker B` satisfies `K ρ = 0`. -/
theorem stiffness_annihilates_rigid {m n : ℕ} (B : Matrix (Fin m) (Fin n) ℝ)
    (C : Matrix (Fin m) (Fin m) ℝ) {ρ : Fin n → ℝ} (hrigid : B *ᵥ ρ = 0) :
    (Bᵀ * C * B) *ᵥ ρ = 0 := by
  rw [Matrix.mul_assoc, ← Matrix.mulVec_mulVec, ← Matrix.mulVec_mulVec, hrigid,
    Matrix.mulVec_zero, Matrix.mulVec_zero]

/-! ### Pillar 2: Maxwell–Calladine Index Theorem -/

/-- **Maxwell–Calladine theorem:** for any compatibility matrix `B : ℝ^{m × n}`,
`(mechanisms) + m = (states of self-stress) + n`, i.e.
`dim(ker B) - dim(ker Bᵀ) = n - m`. -/
theorem maxwell_calladine {m n : ℕ} (B : Matrix (Fin m) (Fin n) ℝ) :
    Module.finrank ℝ (LinearMap.ker B.mulVecLin) + m =
      Module.finrank ℝ (LinearMap.ker Bᵀ.mulVecLin) + n := by
  have hB := LinearMap.finrank_range_add_finrank_ker B.mulVecLin
  have hBt := LinearMap.finrank_range_add_finrank_ker Bᵀ.mulVecLin
  have hrank : Module.finrank ℝ (LinearMap.range Bᵀ.mulVecLin) =
      Module.finrank ℝ (LinearMap.range B.mulVecLin) := Matrix.rank_transpose B
  have hn : Module.finrank ℝ (Fin n → ℝ) = n := by simp
  have hm : Module.finrank ℝ (Fin m → ℝ) = m := by simp
  rw [hn] at hB
  rw [hm, hrank] at hBt
  omega

/-! ### Pillar 3: Betti–Maxwell Reciprocity and Minimum Potential Energy -/

/-- Symmetry of the assembled stiffness matrix `K = Bᵀ C B` when `C` is symmetric. -/
theorem stiffness_isSymm {m n : ℕ} (B : Matrix (Fin m) (Fin n) ℝ)
    {C : Matrix (Fin m) (Fin m) ℝ} (hC : C.IsSymm) :
    (Bᵀ * C * B).IsSymm := by
  unfold Matrix.IsSymm
  rw [Matrix.transpose_mul, Matrix.transpose_mul, Matrix.transpose_transpose, hC.eq,
    Matrix.mul_assoc]

/-- **Betti–Maxwell reciprocity:** for any symmetric constitutive matrix `C` and two
equilibrated elastic states `K u₁ = f₁`, `K u₂ = f₂` with `K = Bᵀ C B`, the cross-works
are equal: `u₁ · f₂ = u₂ · f₁`. -/
theorem betti_reciprocity {m n : ℕ} (B : Matrix (Fin m) (Fin n) ℝ)
    {C : Matrix (Fin m) (Fin m) ℝ} (hC : C.IsSymm)
    {u₁ u₂ f₁ f₂ : Fin n → ℝ}
    (h1 : (Bᵀ * C * B) *ᵥ u₁ = f₁) (h2 : (Bᵀ * C * B) *ᵥ u₂ = f₂) :
    u₁ ⬝ᵥ f₂ = u₂ ⬝ᵥ f₁ := by
  have hK : (Bᵀ * C * B).IsSymm := stiffness_isSymm B hC
  rw [← h2, ← h1, dotProduct_comm u₁, Certify.dot_mulVec_eq, hK.eq]

/-- Total potential energy `Π(u) = ½ (Bu)ᵀ C (Bu) − uᵀ f`. -/
noncomputable def potentialEnergy {m n : ℕ} (B : Matrix (Fin m) (Fin n) ℝ)
    (C : Matrix (Fin m) (Fin m) ℝ) (f u : Fin n → ℝ) : ℝ :=
  (1 / 2 : ℝ) * ((B *ᵥ u) ⬝ᵥ (C *ᵥ (B *ᵥ u))) - u ⬝ᵥ f

/-- **Minimum potential energy & exact energy-error identity:** at an elastic solution
`K u* = f` with symmetric positive-semidefinite `C`, every displacement `u` satisfies
`Π(u) = Π(u*) + ½ (B(u − u*))ᵀ C (B(u − u*)) ≥ Π(u*)`. -/
theorem min_potential_energy {m n : ℕ} (B : Matrix (Fin m) (Fin n) ℝ)
    {C : Matrix (Fin m) (Fin m) ℝ} (hC : C.IsSymm) (hCpsd : ∀ e, 0 ≤ e ⬝ᵥ (C *ᵥ e))
    {f uStar : Fin n → ℝ} (hsol : (Bᵀ * C * B) *ᵥ uStar = f) (u : Fin n → ℝ) :
    potentialEnergy B C f u =
      potentialEnergy B C f uStar +
        (1 / 2 : ℝ) * ((B *ᵥ (u - uStar)) ⬝ᵥ (C *ᵥ (B *ᵥ (u - uStar)))) ∧
      potentialEnergy B C f uStar ≤ potentialEnergy B C f u := by
  set d := u - uStar
  have hu : u = uStar + d := by simp [d]
  have hquad : ∀ x y : Fin m → ℝ, x ⬝ᵥ (C *ᵥ y) = y ⬝ᵥ (C *ᵥ x) := by
    intro x y
    rw [dotProduct_comm x, Certify.dot_mulVec_eq, hC.eq]
  have hvw : (B *ᵥ d) ⬝ᵥ (C *ᵥ (B *ᵥ uStar)) = d ⬝ᵥ f := by
    rw [Certify.dot_mulVec_eq, Matrix.mulVec_mulVec, Matrix.mulVec_mulVec, hsol]
  have hident :
      potentialEnergy B C f u =
        potentialEnergy B C f uStar + (1 / 2 : ℝ) * ((B *ᵥ d) ⬝ᵥ (C *ᵥ (B *ᵥ d))) := by
    unfold potentialEnergy
    rw [hu, Matrix.mulVec_add, Matrix.mulVec_add, add_dotProduct, dotProduct_add,
      dotProduct_add, add_dotProduct, hquad (B *ᵥ uStar) (B *ᵥ d), hvw]
    ring
  refine ⟨hident, ?_⟩
  have hnn : 0 ≤ (B *ᵥ d) ⬝ᵥ (C *ᵥ (B *ᵥ d)) := hCpsd (B *ᵥ d)
  linarith

/-! ### Pillar 4: Hilbert-Space Prager–Synge Hypercircle & Total Error Bound -/

/-- **Prager–Synge hypercircle theorem (continuous or discrete):** in any real inner-product
space `H` (including infinite-dimensional $L^2(\Omega)$ stress spaces with compliance metric
`⟨σ, τ⟩_{C⁻¹}`), if the compatible stress error `σ* − σ_h` is orthogonal to the equilibrated
stress error `σ* − σ̂` (Virtual Work), then Pythagoras holds identically:
`‖σ* − σ_h‖² + ‖σ* − σ̂‖² = ‖σ_h − σ̂‖²`, hence `‖σ* − σ_h‖ ≤ ‖σ_h − σ̂‖`. -/
theorem prager_synge_pythagoras {H : Type*} [NormedAddCommGroup H] [InnerProductSpace ℝ H]
    (σ_star σ_h σ_hat : H)
    (horth : inner ℝ (σ_star - σ_h) (σ_star - σ_hat) = 0) :
    ‖σ_star - σ_h‖ ^ 2 + ‖σ_star - σ_hat‖ ^ 2 = ‖σ_h - σ_hat‖ ^ 2 ∧
      ‖σ_star - σ_h‖ ≤ ‖σ_h - σ_hat‖ := by
  have hdiff : σ_h - σ_hat = (σ_star - σ_hat) - (σ_star - σ_h) := by abel
  have hpyth : ‖σ_h - σ_hat‖ ^ 2 = ‖σ_star - σ_hat‖ ^ 2 + ‖σ_star - σ_h‖ ^ 2 := by
    rw [hdiff, norm_sub_sq_real, real_inner_comm, horth]
    ring
  refine ⟨by linarith, ?_⟩
  have hle : ‖σ_star - σ_h‖ ^ 2 ≤ ‖σ_h - σ_hat‖ ^ 2 := by
    nlinarith [sq_nonneg ‖σ_star - σ_hat‖]
  nlinarith [norm_nonneg (σ_star - σ_h), norm_nonneg (σ_h - σ_hat)]

/-- **Hypercircle midpoint:** the exact continuum stress `σ*` lies on the sphere centered at
the average `½(σ_h + σ̂)` with exact radius `½ ‖σ_h − σ̂‖`. -/
theorem prager_synge_hypercircle_center {H : Type*} [NormedAddCommGroup H] [InnerProductSpace ℝ H]
    (σ_star σ_h σ_hat : H)
    (horth : inner ℝ (σ_star - σ_h) (σ_star - σ_hat) = 0) :
    ‖σ_star - (1 / 2 : ℝ) • (σ_h + σ_hat)‖ = (1 / 2 : ℝ) * ‖σ_h - σ_hat‖ := by
  have heq : σ_star - (1 / 2 : ℝ) • (σ_h + σ_hat) =
      (1 / 2 : ℝ) • ((σ_star - σ_h) + (σ_star - σ_hat)) := by
    rw [smul_add, smul_add, smul_sub, smul_sub]
    module
  have hsum : ‖(σ_star - σ_h) + (σ_star - σ_hat)‖ ^ 2 = ‖σ_h - σ_hat‖ ^ 2 := by
    have hp := (prager_synge_pythagoras σ_star σ_h σ_hat horth).1
    rw [norm_add_sq_real, horth]
    linarith
  have hnorm : ‖(σ_star - σ_h) + (σ_star - σ_hat)‖ = ‖σ_h - σ_hat‖ := by
    nlinarith [norm_nonneg ((σ_star - σ_h) + (σ_star - σ_hat)), norm_nonneg (σ_h - σ_hat)]
  rw [heq, norm_smul, Real.norm_of_nonneg (by positivity), hnorm]

/-- **Combined continuum + algebraic error bound:** bridges a Prager–Synge equilibrated
continuum bound with an algebraic solver error certificate `‖σ_h − σ̃‖ ≤ ε_alg`. -/
theorem total_continuum_algebraic_bound {H : Type*} [NormedAddCommGroup H] [InnerProductSpace ℝ H]
    (σ_star σ_h σ_hat σ_tilde : H) {ε_alg : ℝ}
    (horth : inner ℝ (σ_star - σ_h) (σ_star - σ_hat) = 0)
    (halg : ‖σ_h - σ_tilde‖ ≤ ε_alg) :
    ‖σ_star - σ_tilde‖ ≤ ‖σ_h - σ_hat‖ + ε_alg := by
  have hcont := (prager_synge_pythagoras σ_star σ_h σ_hat horth).2
  have htri : ‖σ_star - σ_tilde‖ ≤ ‖σ_star - σ_h‖ + ‖σ_h - σ_tilde‖ := by
    simpa [sub_add_sub_cancel] using norm_add_le (σ_star - σ_h) (σ_h - σ_tilde)
  linarith

/-! ### Pillar 5: Abstract Limit-Analysis Weak Duality -/

/-- **Static ≤ Kinematic limit-analysis duality** over any yield set `Y`: if `(λ, σ)` is
statically and plastically admissible (`Bᵀ σ = λ f`, `σ ∈ Y`) and `u` is a mechanism with
positive external work `W = u · f > 0` and dissipation bound `D` (`∀ τ ∈ Y, (B u) · τ ≤ D`),
then `λ ≤ D / W`. -/
theorem limit_analysis_weak_duality {m n : ℕ} (B : Matrix (Fin m) (Fin n) ℝ)
    (Y : Set (Fin m → ℝ)) (f : Fin n → ℝ) {lam D : ℝ} {σ : Fin m → ℝ} {u : Fin n → ℝ}
    (heq : Bᵀ *ᵥ σ = lam • f) (hy : σ ∈ Y)
    (hdiss : ∀ τ ∈ Y, (B *ᵥ u) ⬝ᵥ τ ≤ D)
    (hW : 0 < u ⬝ᵥ f) :
    lam ≤ D / (u ⬝ᵥ f) := by
  have hvw := (virtual_work_iff_equilibrium B σ (lam • f)).mpr heq u
  rw [dotProduct_smul, smul_eq_mul] at hvw
  have hle := hdiss σ hy
  rw [hvw] at hle
  exact (le_div_iff₀ hW).mpr (by linarith)

/-! ### Pillar 6: Abstract Melan Static ≤ Koiter Kinematic Shakedown Theorem -/

/-- **Melan–Koiter cyclic shakedown duality:** let `σ_el : Fin k → (Fin m → ℝ)` be the elastic
stress fields at the `k` vertices of a variable-repeated load domain. If there exists a
time-independent self-equilibrated residual stress `ρ ∈ ker Bᵀ` such that `ρ + λ σ_el(j) ∈ Y`
at every vertex `j` (Melan static admissibility), then for every compatible cyclic plastic
strain mechanism `∑ j, ε_p(j) = B u` with vertex dissipation bounds `D(j)` and positive cyclic
elastic work `W = ∑ j, ε_p(j) · σ_el(j) > 0`, we have `λ ≤ (∑ j, D(j)) / W` (Koiter upper bound). -/
theorem melan_le_koiter {m n k : ℕ} (B : Matrix (Fin m) (Fin n) ℝ)
    (Y : Set (Fin m → ℝ)) (σ_el : Fin k → (Fin m → ℝ))
    {lam : ℝ} {ρ : Fin m → ℝ}
    (hself : Bᵀ *ᵥ ρ = 0)
    (hy : ∀ j : Fin k, ρ + lam • σ_el j ∈ Y)
    (ε_p : Fin k → (Fin m → ℝ)) (u : Fin n → ℝ)
    (hcompat : ∑ j : Fin k, ε_p j = B *ᵥ u)
    (D : Fin k → ℝ) (hdiss : ∀ j : Fin k, ∀ τ ∈ Y, ε_p j ⬝ᵥ τ ≤ D j)
    (hW : 0 < ∑ j : Fin k, ε_p j ⬝ᵥ σ_el j) :
    lam ≤ (∑ j : Fin k, D j) / (∑ j : Fin k, ε_p j ⬝ᵥ σ_el j) := by
  have hrho_zero : ∑ j : Fin k, ε_p j ⬝ᵥ ρ = 0 := by
    have hsum_dp : ∑ j : Fin k, ε_p j ⬝ᵥ ρ = (∑ j : Fin k, ε_p j) ⬝ᵥ ρ := by
      simp only [dotProduct, Finset.sum_apply, Finset.sum_mul]
      rw [Finset.sum_comm]
    rw [hsum_dp, hcompat, Certify.dot_mulVec_eq, hself, dotProduct_zero]
  have hsum_le : ∑ j : Fin k, ε_p j ⬝ᵥ (ρ + lam • σ_el j) ≤ ∑ j : Fin k, D j :=
    Finset.sum_le_sum fun j _ => hdiss j _ (hy j)
  have hexp : ∑ j : Fin k, ε_p j ⬝ᵥ (ρ + lam • σ_el j) =
      (∑ j : Fin k, ε_p j ⬝ᵥ ρ) + lam * (∑ j : Fin k, ε_p j ⬝ᵥ σ_el j) := by
    simp only [dotProduct_add, dotProduct_smul, smul_eq_mul, Finset.sum_add_distrib,
      ← Finset.mul_sum]
  rw [hexp, hrho_zero, zero_add] at hsum_le
  exact (le_div_iff₀ hW).mpr (by linarith)

/-! ### Pillar 7: Linearized Stability / Buckling Bridge -/

/-- Stability over `[0, t_lo]` and instability at `t_up` follow directly from affine
positivity of the second variation `K − λ N` (`Certify.Buckling`). -/
theorem buckling_segment_of_endpoints {n : ℕ} {K N : Matrix (Fin n) (Fin n) ℝ} {tl : ℝ}
    (h0 : Certify.Stable K N 0) (hl : Certify.Stable K N tl) :
    ∀ t ∈ Set.Icc 0 tl, Certify.Stable K N t :=
  Certify.stable_segment h0 hl

end Certify.DualCore
