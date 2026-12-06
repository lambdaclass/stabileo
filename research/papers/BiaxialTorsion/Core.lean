import Mathlib.Analysis.Calculus.MeanValue
import Mathlib.Analysis.Calculus.Deriv.Pow
import Mathlib.Analysis.SpecialFunctions.Trigonometric.Basic
import Mathlib.Analysis.SpecialFunctions.Trigonometric.Deriv
import Mathlib.Analysis.SpecialFunctions.Trigonometric.Inverse
import Mathlib.MeasureTheory.Integral.IntervalIntegral.FundThmCalculus
import Mathlib.Tactic

/-!
# Paper 18 (Core): Biaxial–Torsional Building Duality & Anisotropic Compliance Envelopes

General `n`-DOF coupled structural system driven by two simultaneous orthogonal horizontal
ground accelerations `(aX(t), aY(t))`:
  `M q'' + C q' + f(q, p) = -bX * aX(t) - bY * aY(t)`
where `B = [bX, bY] ∈ ℝ^{n×2}` is the two-column seismic influence matrix and `C ∈ ℝ^{n×n}`
is symmetric positive semidefinite.

Given ANY two-column damping certificate `Z = [zX, zY] ∈ ℝ^{n×2}` solving `C zX = bX` and
`C zY = bY`, the `2 × 2` symmetric positive-semidefinite **anisotropic damping compliance matrix**
is `K = Bᵀ Z = [[kXX, kXY], [kXY, kYY]]`.

This module proves (9 core theorems, zero `sorry`, core Lean axioms only):
1. `compliance_matrix_symm_and_psd`: Exact symmetry `kXY = kYX`, PSD quadratic form, and
   nonnegative determinant `kXX * kYY - kXY² ≥ 0`.
2. `biaxial_damping_square_completion`: Exact pointwise square-completion identity & inequality
   `-(bXᵀ v aX + bYᵀ v aY) - vᵀ C v = (kXX aX² + 2 kXY aX aY + kYY aY²) / 4 - wᵀ C w`.
3. `biaxial_torsional_damping_barrier`: Universal open-interior integrated 3D storage–supply
   barrier `4 (S(T) - S(0)) ≤ ∫₀ᵀ (kXX aX(t)² + 2 kXY aX(t) aY(t) + kYY aY(t)²) dt`.
4. `ndof_biaxial_ode_damping_barrier`: Direct full `n`-DOF second-order vector ODE theorem
   connecting `M q'' + C q' + f = -bX aX - bY aY` to the anisotropic compliance barrier.
5. `biaxial_anisotropic_ellipse_envelope`: Exact pointwise and integrated spectral sandwich
   `λ_min(K) (aX² + aY²) ≤ compForm ≤ λ_max(K) (aX² + aY²)` and isotropic spectral barrier.
6. `biaxial_critical_incidence_angle`: Directional compliance `κ(φ)` at arbitrary ground-motion
   azimuth `φ`, proving `λ_min(K) ≤ κ(φ) ≤ λ_max(K)` and strict principal-axis underestimation
   `max(kXX, kYY) < λ_max(K)` whenever `kXY ≠ 0`.
7. `biaxial_optimal_incidence_attainment`: Constructive existence of a critical azimuth `φ*`
   attaining exact equality `κ(φ*) = λ_max(K)`.
8. `biaxial_rayleigh_damping_matrix_monotone`: Adding any PSD damping `C₂ ⪰ C₁` monotonically
   reduces directional compliance in every direction and reduces `λ_max(K)`.
9. `biaxial_damping_exact_attainment_witness`: Constructive non-vacuous smooth 2-DOF instanton
   ODE trajectory achieving exact zero-gap equality in `ndof_biaxial_ode_damping_barrier`.
-/

noncomputable section

open Real MeasureTheory Set BigOperators

namespace BiaxialTorsion

/-! ### 1. Finite-Dimensional Inner Products, Matrices, and Compliance Forms -/

/-- Euclidean inner product on `ℝⁿ`. -/
def dot {n : ℕ} (u v : Fin n → ℝ) : ℝ :=
  ∑ i : Fin n, u i * v i

/-- Matrix-vector product `(A v)ᵢ = ∑ⱼ Aᵢⱼ vⱼ`. -/
def matVec {n : ℕ} (A : Fin n → Fin n → ℝ) (v : Fin n → ℝ) (i : Fin n) : ℝ :=
  ∑ j : Fin n, A i j * v j

/-- Symmetric bilinear form `uᵀ A v = ∑ᵢ ∑ⱼ uᵢ Aᵢⱼ vⱼ`. -/
def bilinForm {n : ℕ} (A : Fin n → Fin n → ℝ) (u v : Fin n → ℝ) : ℝ :=
  ∑ i : Fin n, ∑ j : Fin n, u i * A i j * v j

/-- Quadratic form `vᵀ A v = bilinForm A v v`. -/
def quadForm {n : ℕ} (A : Fin n → Fin n → ℝ) (v : Fin n → ℝ) : ℝ :=
  bilinForm A v v

/-- Matrix symmetry predicate `Aᵢⱼ = Aⱼᵢ`. -/
def IsSymmMat {n : ℕ} (A : Fin n → Fin n → ℝ) : Prop :=
  ∀ i j : Fin n, A i j = A j i

/-- Matrix positive-semidefiniteness predicate `∀ v, 0 ≤ vᵀ A v`. -/
def IsPSDMat {n : ℕ} (A : Fin n → Fin n → ℝ) : Prop :=
  ∀ v : Fin n → ℝ, 0 ≤ quadForm A v

/-- Two-column damping certificate `C zX = bX` and `C zY = bY`. -/
def DampingCert {n : ℕ} (C : Fin n → Fin n → ℝ) (bX bY zX zY : Fin n → ℝ) : Prop :=
  (∀ i : Fin n, matVec C zX i = bX i) ∧ (∀ i : Fin n, matVec C zY i = bY i)

/-- Anisotropic `2 × 2` compliance quadratic form `kXX aX² + 2 kXY aX aY + kYY aY²`. -/
def compForm (kXX kXY kYY aX aY : ℝ) : ℝ :=
  kXX * aX ^ 2 + 2 * kXY * aX * aY + kYY * aY ^ 2

/-- Maximum eigenvalue `λ_max(K)` of the symmetric `2 × 2` compliance matrix `K`. -/
def lambdaMax (kXX kXY kYY : ℝ) : ℝ :=
  (kXX + kYY + Real.sqrt ((kXX - kYY) ^ 2 + 4 * kXY ^ 2)) / 2

/-- Minimum eigenvalue `λ_min(K)` of the symmetric `2 × 2` compliance matrix `K`. -/
def lambdaMin (kXX kXY kYY : ℝ) : ℝ :=
  (kXX + kYY - Real.sqrt ((kXX - kYY) ^ 2 + 4 * kXY ^ 2)) / 2

lemma bilinForm_eq_dot_matVec {n : ℕ} (A : Fin n → Fin n → ℝ) (u v : Fin n → ℝ) :
    bilinForm A u v = dot u (matVec A v) := by
  unfold bilinForm dot matVec
  apply Finset.sum_congr rfl
  intro i _
  rw [Finset.mul_sum]
  apply Finset.sum_congr rfl
  intro j _
  ring

lemma bilinForm_symm {n : ℕ} {A : Fin n → Fin n → ℝ} (hSymm : IsSymmMat A) (u v : Fin n → ℝ) :
    bilinForm A u v = bilinForm A v u := by
  unfold bilinForm
  rw [Finset.sum_comm]
  apply Finset.sum_congr rfl
  intro j _
  apply Finset.sum_congr rfl
  intro i _
  rw [hSymm i j]
  ring

lemma dot_comm {n : ℕ} (u v : Fin n → ℝ) : dot u v = dot v u := by
  unfold dot
  apply Finset.sum_congr rfl
  intro i _
  ring

lemma bilinForm_add_left {n : ℕ} (A : Fin n → Fin n → ℝ) (u₁ u₂ v : Fin n → ℝ) :
    bilinForm A (fun i => u₁ i + u₂ i) v = bilinForm A u₁ v + bilinForm A u₂ v := by
  unfold bilinForm
  simp_rw [← Finset.sum_add_distrib]
  apply Finset.sum_congr rfl
  intro i _
  apply Finset.sum_congr rfl
  intro j _
  ring

lemma bilinForm_add_right {n : ℕ} (A : Fin n → Fin n → ℝ) (u v₁ v₂ : Fin n → ℝ) :
    bilinForm A u (fun i => v₁ i + v₂ i) = bilinForm A u v₁ + bilinForm A u v₂ := by
  unfold bilinForm
  simp_rw [← Finset.sum_add_distrib]
  apply Finset.sum_congr rfl
  intro i _
  apply Finset.sum_congr rfl
  intro j _
  ring

lemma bilinForm_smul_left {n : ℕ} (A : Fin n → Fin n → ℝ) (c : ℝ) (u v : Fin n → ℝ) :
    bilinForm A (fun i => c * u i) v = c * bilinForm A u v := by
  unfold bilinForm
  simp_rw [Finset.mul_sum]
  apply Finset.sum_congr rfl
  intro i _
  apply Finset.sum_congr rfl
  intro j _
  ring

lemma bilinForm_smul_right {n : ℕ} (A : Fin n → Fin n → ℝ) (c : ℝ) (u v : Fin n → ℝ) :
    bilinForm A u (fun i => c * v i) = c * bilinForm A u v := by
  unfold bilinForm
  simp_rw [Finset.mul_sum]
  apply Finset.sum_congr rfl
  intro i _
  apply Finset.sum_congr rfl
  intro j _
  ring

lemma quadForm_add {n : ℕ} {A : Fin n → Fin n → ℝ} (hSymm : IsSymmMat A) (u v : Fin n → ℝ) :
    quadForm A (fun i => u i + v i) =
      quadForm A u + 2 * bilinForm A u v + quadForm A v := by
  unfold quadForm
  rw [bilinForm_add_left, bilinForm_add_right, bilinForm_add_right, bilinForm_symm hSymm v u]
  ring

lemma quadForm_linear_comb {n : ℕ} {A : Fin n → Fin n → ℝ} (hSymm : IsSymmMat A)
    (c₁ c₂ : ℝ) (u v : Fin n → ℝ) :
    quadForm A (fun i => c₁ * u i + c₂ * v i) =
      c₁ ^ 2 * quadForm A u + 2 * c₁ * c₂ * bilinForm A u v + c₂ ^ 2 * quadForm A v := by
  rw [quadForm_add hSymm]
  unfold quadForm
  rw [bilinForm_smul_left, bilinForm_smul_right,
      bilinForm_smul_left, bilinForm_smul_right,
      bilinForm_smul_left, bilinForm_smul_right]
  ring

/-- Cauchy–Schwarz inequality for any symmetric PSD matrix `A`:
`(uᵀ A v)² ≤ (uᵀ A u)(vᵀ A v)`. -/
lemma bilinForm_cauchy_schwarz {n : ℕ} {A : Fin n → Fin n → ℝ}
    (hSymm : IsSymmMat A) (hPSD : IsPSDMat A) (u v : Fin n → ℝ) :
    bilinForm A u v ^ 2 ≤ quadForm A u * quadForm A v := by
  set a := quadForm A u
  set b := bilinForm A u v
  set c := quadForm A v
  have ha : 0 ≤ a := hPSD u
  have hc : 0 ≤ c := hPSD v
  by_cases ha0 : a = 0
  · -- If a = 0, then for every t ∈ ℝ, 0 ≤ 2 t b + c forces b = 0.
    by_contra hlt
    push Not at hlt
    have hbne : b ≠ 0 := by
      intro hb0
      rw [hb0, ha0] at hlt
      norm_num at hlt
    have hquad : ∀ t : ℝ, 0 ≤ 2 * t * b + c := by
      intro t
      have h := hPSD (fun i => t * u i + 1 * v i)
      rw [quadForm_linear_comb hSymm] at h
      simp only [one_pow, one_mul, mul_one] at h
      change 0 ≤ t ^ 2 * a + 2 * t * b + c at h
      rw [ha0] at h
      linarith
    have hbad := hquad (-(c + 1) / (2 * b))
    have h2b : (2 * b) ≠ 0 := mul_ne_zero two_ne_zero hbne
    have hcalc : 2 * (-(c + 1) / (2 * b)) * b + c = -1 := by
      field_simp [h2b]
      ring
    linarith
  · have ha_pos : 0 < a := lt_of_le_of_ne ha (Ne.symm ha0)
    have h := hPSD (fun i => (-b) * u i + a * v i)
    rw [quadForm_linear_comb hSymm] at h
    change 0 ≤ (-b) ^ 2 * a + 2 * (-b) * a * b + a ^ 2 * c at h
    have hfac : a * (a * c - b ^ 2) = (-b) ^ 2 * a + 2 * (-b) * a * b + a ^ 2 * c := by ring
    nlinarith

/-! ### 2. Compliance Matrix Properties & Exact Square Completion -/

/-- **Theorem 1 (Anisotropic Compliance Matrix Symmetry & Positive-Semidefiniteness):**
For any symmetric PSD damping matrix `C` and two-column certificate `C [zX, zY] = [bX, bY]`,
the `2 × 2` compliance matrix `K = Bᵀ Z` is symmetric (`kXY = kYX`), positive semidefinite,
and obeys `kXX ≥ 0`, `kYY ≥ 0`, and `kXY² ≤ kXX * kYY`. -/
theorem compliance_matrix_symm_and_psd {n : ℕ} {C : Fin n → Fin n → ℝ}
    {bX bY zX zY : Fin n → ℝ}
    (hSymm : IsSymmMat C) (hPSD : IsPSDMat C)
    (hCert : DampingCert C bX bY zX zY) :
    dot bX zY = dot bY zX ∧
    0 ≤ dot bX zX ∧
    0 ≤ dot bY zY ∧
    (∀ aX aY : ℝ, 0 ≤ compForm (dot bX zX) (dot bX zY) (dot bY zY) aX aY) ∧
    (dot bX zY) ^ 2 ≤ dot bX zX * dot bY zY := by
  have hkXX : dot bX zX = quadForm C zX := by
    unfold quadForm
    rw [bilinForm_eq_dot_matVec, dot_comm]
    congr 1; funext i; exact (hCert.1 i).symm
  have hkYY : dot bY zY = quadForm C zY := by
    unfold quadForm
    rw [bilinForm_eq_dot_matVec, dot_comm]
    congr 1; funext i; exact (hCert.2 i).symm
  have hkXY1 : dot bX zY = bilinForm C zX zY := by
    rw [bilinForm_symm hSymm, bilinForm_eq_dot_matVec, dot_comm]
    congr 1; funext i; exact (hCert.1 i).symm
  have hkXY2 : dot bY zX = bilinForm C zY zX := by
    rw [bilinForm_symm hSymm, bilinForm_eq_dot_matVec, dot_comm]
    congr 1; funext i; exact (hCert.2 i).symm
  have hsym : dot bX zY = dot bY zX := by
    rw [hkXY1, hkXY2, bilinForm_symm hSymm]
  have hq : ∀ aX aY : ℝ, 0 ≤ compForm (dot bX zX) (dot bX zY) (dot bY zY) aX aY := by
    intro aX aY
    have h := hPSD (fun i => aX * zX i + aY * zY i)
    rw [quadForm_linear_comb hSymm, ← hkXX, ← hkYY, ← hkXY1] at h
    unfold compForm
    linarith
  have hdet : (dot bX zY) ^ 2 ≤ dot bX zX * dot bY zY := by
    rw [hkXX, hkYY, hkXY1]
    exact bilinForm_cauchy_schwarz hSymm hPSD zX zY
  exact ⟨hsym, hkXX ▸ hPSD zX, hkYY ▸ hPSD zY, hq, hdet⟩

/-- **Theorem 2 (Exact 3D Biaxial–Torsional Square Completion):**
For ANY symmetric PSD `C` with two-column certificate `C [zX, zY] = [bX, bY]`, ANY velocity
vector `v : Fin n → ℝ`, and ANY horizontal ground acceleration pair `(aX, aY) ∈ ℝ²`,
setting the residual velocity `w = v + (aX zX + aY zY) / 2` satisfies the exact identity
  `-(bXᵀ v * aX + bYᵀ v * aY) - vᵀ C v = compForm kXX kXY kYY aX aY / 4 - wᵀ C w`,
and therefore the sharp pointwise supply inequality `≤ compForm kXX kXY kYY aX aY / 4`. -/
theorem biaxial_damping_square_completion {n : ℕ} {C : Fin n → Fin n → ℝ}
    {bX bY zX zY v : Fin n → ℝ} {aX aY : ℝ}
    (hSymm : IsSymmMat C) (hPSD : IsPSDMat C)
    (hCert : DampingCert C bX bY zX zY) :
    let w : Fin n → ℝ := fun i => v i + (aX / 2) * zX i + (aY / 2) * zY i;
    (-(dot bX v * aX + dot bY v * aY) - quadForm C v =
      compForm (dot bX zX) (dot bX zY) (dot bY zY) aX aY / 4 - quadForm C w) ∧
    (-(dot bX v * aX + dot bY v * aY) - quadForm C v ≤
      compForm (dot bX zX) (dot bX zY) (dot bY zY) aX aY / 4) := by
  intro w
  have hw_eq : w = fun i => v i + ((aX / 2) * zX i + (aY / 2) * zY i) := by
    funext i; dsimp only [w]; ring
  have hbxv : bilinForm C v zX = dot bX v := by
    rw [bilinForm_eq_dot_matVec, dot_comm]
    congr 1; funext i; exact hCert.1 i
  have hbyv : bilinForm C v zY = dot bY v := by
    rw [bilinForm_eq_dot_matVec, dot_comm]
    congr 1; funext i; exact hCert.2 i
  have hkXX : quadForm C zX = dot bX zX := by
    unfold quadForm; rw [bilinForm_eq_dot_matVec, dot_comm]
    congr 1; funext i; exact hCert.1 i
  have hkYY : quadForm C zY = dot bY zY := by
    unfold quadForm; rw [bilinForm_eq_dot_matVec, dot_comm]
    congr 1; funext i; exact hCert.2 i
  have hkXY : bilinForm C zX zY = dot bX zY := by
    rw [bilinForm_symm hSymm, bilinForm_eq_dot_matVec, dot_comm]
    congr 1; funext i; exact hCert.1 i
  have hexp : quadForm C w =
      quadForm C v + (dot bX v * aX + dot bY v * aY) +
        compForm (dot bX zX) (dot bX zY) (dot bY zY) aX aY / 4 := by
    rw [hw_eq, quadForm_add hSymm, bilinForm_add_right,
        bilinForm_smul_right, bilinForm_smul_right,
        quadForm_linear_comb hSymm, hbxv, hbyv, hkXX, hkYY, hkXY]
    unfold compForm
    ring
  have hnn : 0 ≤ quadForm C w := hPSD w
  constructor
  · linarith
  · linarith

/-! ### 3. Universal Integrated 3D Biaxial–Torsional Damping Barriers -/

/-- **Theorem 3 (Universal 3D Biaxial–Torsional Storage–Supply Barrier):**
For ANY `n`-DOF storage functional `S` continuous on `[0, T]` (`T ≥ 0`) with open-interior
derivative `S'` obeying the coupled mechanical power inequality
  `S'(t) ≤ -(bXᵀ v(t) aX(t) + bYᵀ v(t) aY(t)) - v(t)ᵀ C v(t)`,
every two-column damping certificate `C [zX, zY] = [bX, bY]` certifies
  `4 (S(T) - S(0)) ≤ ∫₀ᵀ (kXX aX(t)² + 2 kXY aX(t) aY(t) + kYY aY(t)²) dt`. -/
theorem biaxial_torsional_damping_barrier {n : ℕ} {C : Fin n → Fin n → ℝ}
    {bX bY zX zY : Fin n → ℝ} {S S' aX aY : ℝ → ℝ} {v : Fin n → ℝ → ℝ} {T : ℝ}
    (hT : 0 ≤ T) (hSymm : IsSymmMat C) (hPSD : IsPSDMat C)
    (hCert : DampingCert C bX bY zX zY)
    (hS_cont : ContinuousOn S (Set.Icc 0 T))
    (hS_deriv : ∀ t ∈ Set.Ioo 0 T, HasDerivAt S (S' t) t)
    (hS'_int : IntervalIntegrable S' volume 0 T)
    (hcomp_int : IntervalIntegrable
      (fun t => compForm (dot bX zX) (dot bX zY) (dot bY zY) (aX t) (aY t)) volume 0 T)
    (hpower : ∀ t ∈ Set.Icc 0 T,
      S' t ≤ -(dot bX (fun i => v i t) * aX t + dot bY (fun i => v i t) * aY t) -
        quadForm C (fun i => v i t)) :
    4 * (S T - S 0) ≤
      ∫ t in (0 : ℝ)..T,
        compForm (dot bX zX) (dot bX zY) (dot bY zY) (aX t) (aY t) := by
  have hpt : ∀ t ∈ Set.Icc 0 T,
      S' t ≤ compForm (dot bX zX) (dot bX zY) (dot bY zY) (aX t) (aY t) / 4 := by
    intro t ht
    exact le_trans (hpower t ht)
      (biaxial_damping_square_completion hSymm hPSD hCert).2
  have hftc : ∫ t in (0 : ℝ)..T, S' t = S T - S 0 :=
    intervalIntegral.integral_eq_sub_of_hasDerivAt_of_le hT hS_cont hS_deriv hS'_int
  have hmono : ∫ t in (0 : ℝ)..T, S' t ≤
      ∫ t in (0 : ℝ)..T,
        compForm (dot bX zX) (dot bX zY) (dot bY zY) (aX t) (aY t) / 4 :=
    intervalIntegral.integral_mono_on hT hS'_int (hcomp_int.div_const 4) hpt
  rw [hftc, intervalIntegral.integral_div] at hmono
  linarith

/-- Derivative of kinetic energy `½ v(t)ᵀ M v(t)` for a symmetric mass matrix `M`. -/
lemma hasDerivAt_kinetic_energy {n : ℕ} {M : Fin n → Fin n → ℝ} (hMSymm : IsSymmMat M)
    {v a : Fin n → ℝ → ℝ} {t : ℝ}
    (hv : ∀ i : Fin n, HasDerivAt (v i) (a i t) t) :
    HasDerivAt (fun s => quadForm M (fun i => v i s) / 2)
      (dot (fun i => v i t) (matVec M (fun j => a j t))) t := by
  unfold quadForm bilinForm
  have hsum : HasDerivAt
      (fun s => (∑ i : Fin n, ∑ j : Fin n, v i s * M i j * v j s) / 2)
      ((∑ i : Fin n, ∑ j : Fin n, (a i t * M i j * v j t + v i t * M i j * a j t)) / 2) t := by
    apply HasDerivAt.div_const
    apply HasDerivAt.fun_sum
    intro i _
    apply HasDerivAt.fun_sum
    intro j _
    have h1 : HasDerivAt (fun s => v i s * M i j) (a i t * M i j) t :=
      (hv i).mul_const (M i j)
    have h2 := h1.mul (hv j)
    convert h2 using 1
  convert hsum using 1
  have hswap :
      ∑ i : Fin n, ∑ j : Fin n, a i t * M i j * v j t =
        ∑ i : Fin n, ∑ j : Fin n, v i t * M i j * a j t := by
    rw [Finset.sum_comm]
    apply Finset.sum_congr rfl
    intro i _
    apply Finset.sum_congr rfl
    intro j _
    rw [hMSymm j i]
    ring
  have hsplit :
      ∑ i : Fin n, ∑ j : Fin n, (a i t * M i j * v j t + v i t * M i j * a j t) =
        (∑ i : Fin n, ∑ j : Fin n, a i t * M i j * v j t) +
        (∑ i : Fin n, ∑ j : Fin n, v i t * M i j * a j t) := by
    simp_rw [Finset.sum_add_distrib]
  rw [hsplit, hswap]
  unfold dot matVec
  have hdot :
      ∑ i : Fin n, v i t * ∑ j : Fin n, M i j * a j t =
        ∑ i : Fin n, ∑ j : Fin n, v i t * M i j * a j t := by
    apply Finset.sum_congr rfl
    intro i _
    rw [Finset.mul_sum]
    apply Finset.sum_congr rfl
    intro j _
    ring
  rw [hdot]
  ring

/-- **Theorem 4 (Full `n`-DOF Coupled Biaxial–Torsional Second-Order ODE Barrier):**
Directly from the coupled `n`-DOF vector equations of motion
  `M v'(t) + C v(t) + f(t) = -bX aX(t) - bY aY(t)`
with symmetric PSD mass `M`, symmetric PSD damping `C` certified by `C [zX, zY] = [bX, bY]`,
and any passive internal restoring force obeying `U'(t) ≤ v(t)ᵀ f(t)`:
  `4 ((½ v(T)ᵀ M v(T) + U(T)) - (½ v(0)ᵀ M v(0) + U(0)))
     ≤ ∫₀ᵀ (kXX aX(t)² + 2 kXY aX(t) aY(t) + kYY aY(t)²) dt`. -/
theorem ndof_biaxial_ode_damping_barrier {n : ℕ} {M C : Fin n → Fin n → ℝ}
    {bX bY zX zY : Fin n → ℝ} {v a f : Fin n → ℝ → ℝ} {U U' aX aY : ℝ → ℝ} {T : ℝ}
    (hT : 0 ≤ T)
    (hMSymm : IsSymmMat M) (hCSymm : IsSymmMat C) (hCPSD : IsPSDMat C)
    (hCert : DampingCert C bX bY zX zY)
    (hv_cont : ∀ i : Fin n, ContinuousOn (v i) (Set.Icc 0 T))
    (hv_deriv : ∀ i : Fin n, ∀ t ∈ Set.Ioo 0 T, HasDerivAt (v i) (a i t) t)
    (hU_cont : ContinuousOn U (Set.Icc 0 T))
    (hU_deriv : ∀ t ∈ Set.Ioo 0 T, HasDerivAt U (U' t) t)
    (hode : ∀ t ∈ Set.Icc 0 T, ∀ i : Fin n,
      matVec M (fun j => a j t) i + matVec C (fun j => v j t) i + f i t =
        -(bX i * aX t) - bY i * aY t)
    (hpassive : ∀ t ∈ Set.Icc 0 T, U' t ≤ dot (fun i => v i t) (fun i => f i t))
    (hS'_int : IntervalIntegrable
      (fun t => dot (fun i => v i t) (matVec M (fun j => a j t)) + U' t) volume 0 T)
    (hcomp_int : IntervalIntegrable
      (fun t => compForm (dot bX zX) (dot bX zY) (dot bY zY) (aX t) (aY t)) volume 0 T) :
    4 * ((quadForm M (fun i => v i T) / 2 + U T) -
         (quadForm M (fun i => v i 0) / 2 + U 0)) ≤
      ∫ t in (0 : ℝ)..T,
        compForm (dot bX zX) (dot bX zY) (dot bY zY) (aX t) (aY t) := by
  let S : ℝ → ℝ := fun t => quadForm M (fun i => v i t) / 2 + U t
  let S' : ℝ → ℝ := fun t => dot (fun i => v i t) (matVec M (fun j => a j t)) + U' t
  have hS_cont : ContinuousOn S (Set.Icc 0 T) := by
    apply ContinuousOn.add _ hU_cont
    apply ContinuousOn.div_const
    unfold quadForm bilinForm
    refine continuousOn_finsetSum _ (fun i _ => continuousOn_finsetSum _ (fun j _ => ?_))
    exact ((hv_cont i).mul continuousOn_const).mul (hv_cont j)
  have hS_deriv : ∀ t ∈ Set.Ioo 0 T, HasDerivAt S (S' t) t := by
    intro t ht
    exact (hasDerivAt_kinetic_energy hMSymm (fun i => hv_deriv i t ht)).add (hU_deriv t ht)
  have hpower : ∀ t ∈ Set.Icc 0 T,
      S' t ≤ -(dot bX (fun i => v i t) * aX t + dot bY (fun i => v i t) * aY t) -
        quadForm C (fun i => v i t) := by
    intro t ht
    have hbal :
        dot (fun i => v i t) (matVec M (fun j => a j t)) +
        dot (fun i => v i t) (matVec C (fun j => v j t)) +
        dot (fun i => v i t) (fun i => f i t) =
        -(dot bX (fun i => v i t) * aX t + dot bY (fun i => v i t) * aY t) := by
      unfold dot
      rw [← Finset.sum_add_distrib, ← Finset.sum_add_distrib]
      have h1 : ∀ i : Fin n,
          v i t * matVec M (fun j => a j t) i +
          v i t * matVec C (fun j => v j t) i +
          v i t * f i t =
          -(bX i * v i t * aX t) - bY i * v i t * aY t := by
        intro i
        have hi := hode t ht i
        linear_combination v i t * hi
      simp_rw [h1, Finset.sum_sub_distrib, Finset.sum_neg_distrib, ← Finset.sum_mul]
      ring
    have hqC : dot (fun i => v i t) (matVec C (fun j => v j t)) =
        quadForm C (fun i => v i t) :=
      (bilinForm_eq_dot_matVec C (fun i => v i t) (fun i => v i t)).symm
    have hp := hpassive t ht
    dsimp only [S']
    linarith
  exact biaxial_torsional_damping_barrier hT hCSymm hCPSD hCert hS_cont hS_deriv hS'_int
    hcomp_int hpower

/-! ### 4. Spectral Ellipse Envelope & Critical Incidence Azimuth -/

/-- **Theorem 5 (Exact Anisotropic Ellipse Spectral Envelope):**
For ANY real symmetric `2 × 2` compliance matrix `[[kXX, kXY], [kXY, kYY]]` and ANY `(aX, aY)`:
  `λ_min(K) (aX² + aY²) ≤ kXX aX² + 2 kXY aX aY + kYY aY² ≤ λ_max(K) (aX² + aY²)`,
yielding the isotropic spectral upper envelope
  `4 (S(T) - S(0)) ≤ λ_max(K) ∫₀ᵀ (aX(t)² + aY(t)²) dt`. -/
theorem biaxial_anisotropic_ellipse_envelope (kXX kXY kYY aX aY : ℝ) :
    lambdaMin kXX kXY kYY * (aX ^ 2 + aY ^ 2) ≤ compForm kXX kXY kYY aX aY ∧
    compForm kXX kXY kYY aX aY ≤ lambdaMax kXX kXY kYY * (aX ^ 2 + aY ^ 2) := by
  set D : ℝ := ((kXX - kYY) / 2) * (aX ^ 2 - aY ^ 2) + kXY * (2 * aX * aY)
  set R : ℝ := Real.sqrt ((kXX - kYY) ^ 2 + 4 * kXY ^ 2)
  have hD_eq : compForm kXX kXY kYY aX aY - ((kXX + kYY) / 2) * (aX ^ 2 + aY ^ 2) = D := by
    unfold compForm; dsimp only [D]; ring
  have hCS : D ^ 2 ≤ (R / 2 * (aX ^ 2 + aY ^ 2)) ^ 2 := by
    have hR2 : R ^ 2 = (kXX - kYY) ^ 2 + 4 * kXY ^ 2 :=
      Real.sq_sqrt (by positivity)
    have hgap :
        (R / 2 * (aX ^ 2 + aY ^ 2)) ^ 2 - D ^ 2 =
          (((kXX - kYY) / 2) * (2 * aX * aY) - kXY * (aX ^ 2 - aY ^ 2)) ^ 2 := by
      dsimp only [D]
      linear_combination (aX ^ 2 + aY ^ 2) ^ 2 / 4 * hR2
    nlinarith [sq_nonneg (((kXX - kYY) / 2) * (2 * aX * aY) - kXY * (aX ^ 2 - aY ^ 2))]
  have hRnn : 0 ≤ R / 2 * (aX ^ 2 + aY ^ 2) := by positivity
  have hlo : -(R / 2 * (aX ^ 2 + aY ^ 2)) ≤ D := by nlinarith
  have hhi : D ≤ R / 2 * (aX ^ 2 + aY ^ 2) := by nlinarith
  unfold lambdaMin lambdaMax
  constructor <;> linarith

/-- Integrated isotropic spectral upper envelope derived from `biaxial_torsional_damping_barrier`. -/
theorem biaxial_isotropic_spectral_barrier {n : ℕ} {C : Fin n → Fin n → ℝ}
    {bX bY zX zY : Fin n → ℝ} {S S' aX aY : ℝ → ℝ} {v : Fin n → ℝ → ℝ} {T : ℝ}
    (hT : 0 ≤ T) (hSymm : IsSymmMat C) (hPSD : IsPSDMat C)
    (hCert : DampingCert C bX bY zX zY)
    (hS_cont : ContinuousOn S (Set.Icc 0 T))
    (hS_deriv : ∀ t ∈ Set.Ioo 0 T, HasDerivAt S (S' t) t)
    (hS'_int : IntervalIntegrable S' volume 0 T)
    (hcomp_int : IntervalIntegrable
      (fun t => compForm (dot bX zX) (dot bX zY) (dot bY zY) (aX t) (aY t)) volume 0 T)
    (hnorm_int : IntervalIntegrable (fun t => aX t ^ 2 + aY t ^ 2) volume 0 T)
    (hpower : ∀ t ∈ Set.Icc 0 T,
      S' t ≤ -(dot bX (fun i => v i t) * aX t + dot bY (fun i => v i t) * aY t) -
        quadForm C (fun i => v i t)) :
    4 * (S T - S 0) ≤
      lambdaMax (dot bX zX) (dot bX zY) (dot bY zY) *
        ∫ t in (0 : ℝ)..T, (aX t ^ 2 + aY t ^ 2) := by
  have h1 := biaxial_torsional_damping_barrier hT hSymm hPSD hCert hS_cont hS_deriv hS'_int
    hcomp_int hpower
  have h2 : ∫ t in (0 : ℝ)..T,
        compForm (dot bX zX) (dot bX zY) (dot bY zY) (aX t) (aY t) ≤
      ∫ t in (0 : ℝ)..T,
        lambdaMax (dot bX zX) (dot bX zY) (dot bY zY) * (aX t ^ 2 + aY t ^ 2) := by
    refine intervalIntegral.integral_mono_on hT hcomp_int (hnorm_int.const_mul _) ?_
    intro t _
    exact (biaxial_anisotropic_ellipse_envelope _ _ _ (aX t) (aY t)).2
  rw [intervalIntegral.integral_const_mul] at h2
  exact le_trans h1 h2

/-- **Theorem 6 (Critical Incidence Angle & Strict Principal-Axis Underestimation):**
At arbitrary horizontal shaking azimuth `φ ∈ ℝ`, directional compliance equals
  `κ(φ) = (kXX + kYY)/2 + ((kXX - kYY)/2) cos(2φ) + kXY sin(2φ) ∈ [λ_min(K), λ_max(K)]`.
Moreover, whenever cross-coupling is nonzero (`kXY ≠ 0`), principal-axis checks along `0°` and
`90°` STRICTLY underestimate the worst-case compliance: `max kXX kYY < λ_max(K)`. -/
theorem biaxial_critical_incidence_angle (kXX kXY kYY φ : ℝ) :
    compForm kXX kXY kYY (Real.cos φ) (Real.sin φ) =
      (kXX + kYY) / 2 + ((kXX - kYY) / 2) * Real.cos (2 * φ) + kXY * Real.sin (2 * φ) ∧
    lambdaMin kXX kXY kYY ≤ compForm kXX kXY kYY (Real.cos φ) (Real.sin φ) ∧
    compForm kXX kXY kYY (Real.cos φ) (Real.sin φ) ≤ lambdaMax kXX kXY kYY ∧
    (kXY ≠ 0 → max kXX kYY < lambdaMax kXX kXY kYY) := by
  have htrig : compForm kXX kXY kYY (Real.cos φ) (Real.sin φ) =
      (kXX + kYY) / 2 + ((kXX - kYY) / 2) * Real.cos (2 * φ) + kXY * Real.sin (2 * φ) := by
    unfold compForm
    rw [Real.cos_two_mul, Real.sin_two_mul]
    have hcs := Real.sin_sq_add_cos_sq φ
    linear_combination kYY * hcs
  have hcs1 : Real.cos φ ^ 2 + Real.sin φ ^ 2 = 1 := by
    linarith [Real.sin_sq_add_cos_sq φ]
  have henv := biaxial_anisotropic_ellipse_envelope kXX kXY kYY (Real.cos φ) (Real.sin φ)
  rw [hcs1, mul_one, mul_one] at henv
  refine ⟨htrig, henv.1, henv.2, ?_⟩
  intro hne
  have hstrict : |kXX - kYY| < Real.sqrt ((kXX - kYY) ^ 2 + 4 * kXY ^ 2) := by
    have hpos : 0 < 4 * kXY ^ 2 := by positivity
    have hsq : |kXX - kYY| ^ 2 < (kXX - kYY) ^ 2 + 4 * kXY ^ 2 := by
      rw [sq_abs]; linarith
    have hrhs : Real.sqrt ((kXX - kYY) ^ 2) < Real.sqrt ((kXX - kYY) ^ 2 + 4 * kXY ^ 2) :=
      Real.sqrt_lt_sqrt (sq_nonneg _) (by linarith)
    rwa [Real.sqrt_sq_eq_abs] at hrhs
  unfold lambdaMax
  rw [max_lt_iff]
  have habs1 : kXX - kYY ≤ |kXX - kYY| := le_abs_self _
  have habs2 : -(kXX - kYY) ≤ |kXX - kYY| := neg_le_abs _
  constructor <;> linarith

/-- **Theorem 7 (Constructive Optimal Incidence Angle Attainment):**
For EVERY symmetric `2 × 2` compliance matrix `[[kXX, kXY], [kXY, kYY]]`, there exists an
explicit horizontal incidence angle `φ* ∈ ℝ` achieving exact equality
  `compForm kXX kXY kYY (cos φ*) (sin φ*) = λ_max(K)`. -/
theorem biaxial_optimal_incidence_attainment (kXX kXY kYY : ℝ) :
    ∃ φ : ℝ, compForm kXX kXY kYY (Real.cos φ) (Real.sin φ) = lambdaMax kXX kXY kYY := by
  set R : ℝ := Real.sqrt ((kXX - kYY) ^ 2 + 4 * kXY ^ 2)
  by_cases hR0 : R = 0
  · refine ⟨0, ?_⟩
    have hsum0 : (kXX - kYY) ^ 2 + 4 * kXY ^ 2 = 0 := by
      have hsq := Real.sq_sqrt (show 0 ≤ (kXX - kYY) ^ 2 + 4 * kXY ^ 2 by positivity)
      rw [show Real.sqrt ((kXX - kYY) ^ 2 + 4 * kXY ^ 2) = R from rfl, hR0] at hsq
      linarith
    have hk_eq : kXX = kYY := by nlinarith
    unfold compForm lambdaMax
    rw [Real.cos_zero, Real.sin_zero]
    change kXX * 1 ^ 2 + 2 * kXY * 1 * 0 + kYY * 0 ^ 2 = (kXX + kYY + R) / 2
    rw [hR0, hk_eq]; ring
  · have hRpos : 0 < R := lt_of_le_of_ne (Real.sqrt_nonneg _) (Ne.symm hR0)
    set u : ℝ := (kXX - kYY) / R
    set v : ℝ := (2 * kXY) / R
    have huv : u ^ 2 + v ^ 2 = 1 := by
      have hR2 : R ^ 2 = (kXX - kYY) ^ 2 + 4 * kXY ^ 2 := Real.sq_sqrt (by positivity)
      dsimp only [u, v]
      field_simp [ne_of_gt hRpos]
      linarith
    have hu_le1 : u ≤ 1 := by nlinarith [sq_nonneg v]
    have hu_ge : -1 ≤ u := by nlinarith [sq_nonneg v]
    set θ : ℝ := if 0 ≤ v then Real.arccos u else -Real.arccos u
    have hcosθ : Real.cos θ = u := by
      dsimp only [θ]
      split_ifs
      · exact Real.cos_arccos hu_ge hu_le1
      · rw [Real.cos_neg]; exact Real.cos_arccos hu_ge hu_le1
    have hsinθ : Real.sin θ = v := by
      dsimp only [θ]
      split_ifs with hv
      · rw [Real.sin_arccos]
        have h1u : 1 - u ^ 2 = v ^ 2 := by linarith
        rw [h1u, Real.sqrt_sq hv]
      · push Not at hv
        rw [Real.sin_neg, Real.sin_arccos]
        have h1u : 1 - u ^ 2 = (-v) ^ 2 := by linarith
        rw [h1u, Real.sqrt_sq (by linarith)]
        ring
    refine ⟨θ / 2, ?_⟩
    rw [(biaxial_critical_incidence_angle kXX kXY kYY (θ / 2)).1]
    have h2 : 2 * (θ / 2) = θ := by ring
    rw [h2, hcosθ, hsinθ]
    unfold lambdaMax
    have hR2 : R ^ 2 = (kXX - kYY) ^ 2 + 4 * kXY ^ 2 := Real.sq_sqrt (by positivity)
    dsimp only [u, v]
    change (kXX + kYY) / 2 + (kXX - kYY) / 2 * ((kXX - kYY) / R) + kXY * (2 * kXY / R) =
      (kXX + kYY + R) / 2
    field_simp [ne_of_gt hRpos]
    linarith

/-- **Theorem 8 (Monotonicity Under Added Passive Damping):**
If `C₂ ⪰ C₁ ⪰ 0` (`∀ v, vᵀ C₁ v ≤ vᵀ C₂ v`) with certificates `C₁ Z₁ = B` and `C₂ Z₂ = B`,
then adding passive dampers monotonically reduces the anisotropic compliance form in EVERY
direction `(aX, aY)` and reduces the worst-case spectral eigenvalue `λ_max(K₂) ≤ λ_max(K₁)`. -/
theorem biaxial_rayleigh_damping_matrix_monotone {n : ℕ} {C₁ C₂ : Fin n → Fin n → ℝ}
    {bX bY zX₁ zY₁ zX₂ zY₂ : Fin n → ℝ}
    (hSymm₁ : IsSymmMat C₁) (hPSD₁ : IsPSDMat C₁)
    (hSymm₂ : IsSymmMat C₂) (hPSD₂ : IsPSDMat C₂)
    (hmono : ∀ v : Fin n → ℝ, quadForm C₁ v ≤ quadForm C₂ v)
    (hCert₁ : DampingCert C₁ bX bY zX₁ zY₁)
    (hCert₂ : DampingCert C₂ bX bY zX₂ zY₂) :
    (∀ aX aY : ℝ,
      compForm (dot bX zX₂) (dot bX zY₂) (dot bY zY₂) aX aY ≤
      compForm (dot bX zX₁) (dot bX zY₁) (dot bY zY₁) aX aY) ∧
    lambdaMax (dot bX zX₂) (dot bX zY₂) (dot bY zY₂) ≤
    lambdaMax (dot bX zX₁) (dot bX zY₁) (dot bY zY₁) := by
  have hdir : ∀ aX aY : ℝ,
      compForm (dot bX zX₂) (dot bX zY₂) (dot bY zY₂) aX aY ≤
      compForm (dot bX zX₁) (dot bX zY₁) (dot bY zY₁) aX aY := by
    intro aX aY
    let z₁ : Fin n → ℝ := fun i => aX * zX₁ i + aY * zY₁ i
    let z₂ : Fin n → ℝ := fun i => aX * zX₂ i + aY * zY₂ i
    have hK1 : compForm (dot bX zX₁) (dot bX zY₁) (dot bY zY₁) aX aY = quadForm C₁ z₁ := by
      have hkXX : dot bX zX₁ = quadForm C₁ zX₁ := by
        unfold quadForm; rw [bilinForm_eq_dot_matVec, dot_comm]
        congr 1; funext i; exact (hCert₁.1 i).symm
      have hkYY : dot bY zY₁ = quadForm C₁ zY₁ := by
        unfold quadForm; rw [bilinForm_eq_dot_matVec, dot_comm]
        congr 1; funext i; exact (hCert₁.2 i).symm
      have hkXY : dot bX zY₁ = bilinForm C₁ zX₁ zY₁ := by
        rw [bilinForm_symm hSymm₁, bilinForm_eq_dot_matVec, dot_comm]
        congr 1; funext i; exact (hCert₁.1 i).symm
      rw [quadForm_linear_comb hSymm₁, ← hkXX, ← hkYY, ← hkXY]; unfold compForm; ring
    have hK2 : compForm (dot bX zX₂) (dot bX zY₂) (dot bY zY₂) aX aY = quadForm C₂ z₂ := by
      have hkXX : dot bX zX₂ = quadForm C₂ zX₂ := by
        unfold quadForm; rw [bilinForm_eq_dot_matVec, dot_comm]
        congr 1; funext i; exact (hCert₂.1 i).symm
      have hkYY : dot bY zY₂ = quadForm C₂ zY₂ := by
        unfold quadForm; rw [bilinForm_eq_dot_matVec, dot_comm]
        congr 1; funext i; exact (hCert₂.2 i).symm
      have hkXY : dot bX zY₂ = bilinForm C₂ zX₂ zY₂ := by
        rw [bilinForm_symm hSymm₂, bilinForm_eq_dot_matVec, dot_comm]
        congr 1; funext i; exact (hCert₂.1 i).symm
      rw [quadForm_linear_comb hSymm₂, ← hkXX, ← hkYY, ← hkXY]; unfold compForm; ring
    have hbil : bilinForm C₁ z₁ z₂ = quadForm C₂ z₂ := by
      rw [bilinForm_symm hSymm₁, bilinForm_eq_dot_matVec]
      unfold quadForm; rw [bilinForm_eq_dot_matVec]
      unfold dot
      apply Finset.sum_congr rfl
      intro i _
      have hC1z1 : matVec C₁ z₁ i = aX * bX i + aY * bY i := by
        unfold matVec
        have : ∑ j : Fin n, C₁ i j * (aX * zX₁ j + aY * zY₁ j) =
            aX * (∑ j : Fin n, C₁ i j * zX₁ j) + aY * (∑ j : Fin n, C₁ i j * zY₁ j) := by
          simp_rw [Finset.mul_sum, ← Finset.sum_add_distrib]
          exact Finset.sum_congr rfl (fun j _ => by ring)
        rw [this]
        have h1 := hCert₁.1 i
        have h2 := hCert₁.2 i
        unfold matVec at h1 h2
        rw [h1, h2]
      have hC2z2 : matVec C₂ z₂ i = aX * bX i + aY * bY i := by
        unfold matVec
        have : ∑ j : Fin n, C₂ i j * (aX * zX₂ j + aY * zY₂ j) =
            aX * (∑ j : Fin n, C₂ i j * zX₂ j) + aY * (∑ j : Fin n, C₂ i j * zY₂ j) := by
          simp_rw [Finset.mul_sum, ← Finset.sum_add_distrib]
          exact Finset.sum_congr rfl (fun j _ => by ring)
        rw [this]
        have h1 := hCert₂.1 i
        have h2 := hCert₂.2 i
        unfold matVec at h1 h2
        rw [h1, h2]
      rw [hC1z1, hC2z2]
    have hcs := bilinForm_cauchy_schwarz hSymm₁ hPSD₁ z₁ z₂
    rw [hbil] at hcs
    have h12 := hmono z₂
    have hq1 : 0 ≤ quadForm C₁ z₁ := hPSD₁ z₁
    have hq2 : 0 ≤ quadForm C₂ z₂ := hPSD₂ z₂
    rw [hK1, hK2]
    nlinarith
  refine ⟨hdir, ?_⟩
  obtain ⟨φ, hφ⟩ := biaxial_optimal_incidence_attainment (dot bX zX₂) (dot bX zY₂) (dot bY zY₂)
  calc lambdaMax (dot bX zX₂) (dot bX zY₂) (dot bY zY₂)
      = compForm (dot bX zX₂) (dot bX zY₂) (dot bY zY₂) (Real.cos φ) (Real.sin φ) := hφ.symm
    _ ≤ compForm (dot bX zX₁) (dot bX zY₁) (dot bY zY₁) (Real.cos φ) (Real.sin φ) :=
        hdir (Real.cos φ) (Real.sin φ)
    _ ≤ lambdaMax (dot bX zX₁) (dot bX zY₁) (dot bY zY₁) :=
        (biaxial_critical_incidence_angle _ _ _ φ).2.2.1

/-- **Theorem 9 (Exact Zero-Gap Non-Vacuous Biaxial Instanton Witness):**
For ANY positive directional damping rates `ζX > 0, ζY > 0` on a 2-DOF biaxial linear
oscillator (`M = I₂`, `C = diag(2ζX, 2ζY)`, `K = diag(1 + ζX², 1 + ζY²)`), the smooth
time-reversed instanton `(uX(t), uY(t)) = (exp(ζX t) sin t, exp(ζY t) sin t)` driven by
`(aX(t), aY(t)) = (-4 ζX uX'(t), -4 ζY uY'(t))` on `[0, π/2]` solves the exact 2-DOF ODE,
strictly increases stored mechanical energy (`S(π/2) > S(0)`), and achieves **EXACT EQUALITY**
(zero barrier gap) in `biaxial_torsional_damping_barrier`! -/
theorem biaxial_damping_exact_attainment_witness {ζX ζY : ℝ} (hζX : 0 < ζX) (hζY : 0 < ζY) :
    let T : ℝ := Real.pi / 2
    let uX : ℝ → ℝ := fun t => Real.exp (ζX * t) * Real.sin t
    let uY : ℝ → ℝ := fun t => Real.exp (ζY * t) * Real.sin t
    let vX : ℝ → ℝ := fun t => Real.exp (ζX * t) * (ζX * Real.sin t + Real.cos t)
    let vY : ℝ → ℝ := fun t => Real.exp (ζY * t) * (ζY * Real.sin t + Real.cos t)
    let aX : ℝ → ℝ := fun t => -4 * ζX * vX t
    let aY : ℝ → ℝ := fun t => -4 * ζY * vY t
    let S : ℝ → ℝ := fun t =>
      (vX t ^ 2 + (1 + ζX ^ 2) * uX t ^ 2) / 2 + (vY t ^ 2 + (1 + ζY ^ 2) * uY t ^ 2) / 2
    (∀ t : ℝ, HasDerivAt uX (vX t) t ∧ HasDerivAt uY (vY t) t) ∧
    (∀ t : ℝ,
      HasDerivAt vX (-2 * ζX * vX t - (1 + ζX ^ 2) * uX t - aX t) t ∧
      HasDerivAt vY (-2 * ζY * vY t - (1 + ζY ^ 2) * uY t - aY t) t) ∧
    S 0 < S T ∧
    4 * (S T - S 0) =
      ∫ t in (0 : ℝ)..T, compForm (1 / (2 * ζX)) 0 (1 / (2 * ζY)) (aX t) (aY t) := by
  intro T uX uY vX vY aX aY S
  have hduX : ∀ t : ℝ, HasDerivAt uX (vX t) t := by
    intro t
    have hmul : HasDerivAt (fun s => ζX * s) ζX t := by
      simpa using (hasDerivAt_id t).const_mul ζX
    have h1 : HasDerivAt (fun s => Real.exp (ζX * s)) (Real.exp (ζX * t) * ζX) t :=
      (Real.hasDerivAt_exp (ζX * t)).comp t hmul
    convert h1.mul (Real.hasDerivAt_sin t) using 1
    dsimp only [vX]; ring
  have hduY : ∀ t : ℝ, HasDerivAt uY (vY t) t := by
    intro t
    have hmul : HasDerivAt (fun s => ζY * s) ζY t := by
      simpa using (hasDerivAt_id t).const_mul ζY
    have h1 : HasDerivAt (fun s => Real.exp (ζY * s)) (Real.exp (ζY * t) * ζY) t :=
      (Real.hasDerivAt_exp (ζY * t)).comp t hmul
    convert h1.mul (Real.hasDerivAt_sin t) using 1
    dsimp only [vY]; ring
  have hdvX : ∀ t : ℝ, HasDerivAt vX (-2 * ζX * vX t - (1 + ζX ^ 2) * uX t - aX t) t := by
    intro t
    have hmul : HasDerivAt (fun s => ζX * s) ζX t := by
      simpa using (hasDerivAt_id t).const_mul ζX
    have h1 : HasDerivAt (fun s => Real.exp (ζX * s)) (Real.exp (ζX * t) * ζX) t :=
      (Real.hasDerivAt_exp (ζX * t)).comp t hmul
    have h2 : HasDerivAt (fun s => ζX * Real.sin s + Real.cos s)
        (ζX * Real.cos t + -Real.sin t) t :=
      ((Real.hasDerivAt_sin t).const_mul ζX).add (Real.hasDerivAt_cos t)
    convert h1.mul h2 using 1
    dsimp only [uX, vX, aX]; ring
  have hdvY : ∀ t : ℝ, HasDerivAt vY (-2 * ζY * vY t - (1 + ζY ^ 2) * uY t - aY t) t := by
    intro t
    have hmul : HasDerivAt (fun s => ζY * s) ζY t := by
      simpa using (hasDerivAt_id t).const_mul ζY
    have h1 : HasDerivAt (fun s => Real.exp (ζY * s)) (Real.exp (ζY * t) * ζY) t :=
      (Real.hasDerivAt_exp (ζY * t)).comp t hmul
    have h2 : HasDerivAt (fun s => ζY * Real.sin s + Real.cos s)
        (ζY * Real.cos t + -Real.sin t) t :=
      ((Real.hasDerivAt_sin t).const_mul ζY).add (Real.hasDerivAt_cos t)
    convert h1.mul h2 using 1
    dsimp only [uY, vY, aY]; ring
  have hS_inc : S 0 < S T := by
    have hS0 : S 0 = 1 := by
      dsimp only [S, uX, uY, vX, vY]
      simp [Real.sin_zero, Real.cos_zero]
      ring
    have hST : S T =
        ((1 + 2 * ζX ^ 2) * Real.exp (ζX * Real.pi) +
         (1 + 2 * ζY ^ 2) * Real.exp (ζY * Real.pi)) / 2 := by
      dsimp only [S, uX, uY, vX, vY, T]
      rw [Real.sin_pi_div_two, Real.cos_pi_div_two]
      have hX : Real.exp (ζX * (Real.pi / 2)) ^ 2 = Real.exp (ζX * Real.pi) := by
        rw [sq, ← Real.exp_add]; congr 1; ring
      have hY : Real.exp (ζY * (Real.pi / 2)) ^ 2 = Real.exp (ζY * Real.pi) := by
        rw [sq, ← Real.exp_add]; congr 1; ring
      linear_combination ((1 + 2 * ζX ^ 2) / 2) * hX + ((1 + 2 * ζY ^ 2) / 2) * hY
    have hexpX : 1 < Real.exp (ζX * Real.pi) := Real.one_lt_exp_iff.mpr (by positivity)
    have hexpY : 1 < Real.exp (ζY * Real.pi) := Real.one_lt_exp_iff.mpr (by positivity)
    rw [hS0, hST]
    nlinarith [sq_nonneg ζX, sq_nonneg ζY]
  have hdS : ∀ t : ℝ, HasDerivAt (fun s => 4 * S s)
      (compForm (1 / (2 * ζX)) 0 (1 / (2 * ζY)) (aX t) (aY t)) t := by
    intro t
    have hSX : HasDerivAt (fun s => (vX s ^ 2 + (1 + ζX ^ 2) * uX s ^ 2) / 2)
        (2 * ζX * vX t ^ 2) t := by
      have h1 := ((hdvX t).pow 2).add (((hduX t).pow 2).const_mul (1 + ζX ^ 2)) |>.div_const 2
      convert h1 using 1
      dsimp only [aX]
      simp only [Nat.cast_ofNat, show (2 : ℕ) - 1 = 1 from rfl, pow_one]
      ring
    have hSY : HasDerivAt (fun s => (vY s ^ 2 + (1 + ζY ^ 2) * uY s ^ 2) / 2)
        (2 * ζY * vY t ^ 2) t := by
      have h1 := ((hdvY t).pow 2).add (((hduY t).pow 2).const_mul (1 + ζY ^ 2)) |>.div_const 2
      convert h1 using 1
      dsimp only [aY]
      simp only [Nat.cast_ofNat, show (2 : ℕ) - 1 = 1 from rfl, pow_one]
      ring
    have h4 := (hSX.add hSY).const_mul 4
    convert h4 using 1
    unfold compForm
    dsimp only [aX, aY]
    have hneX : ζX ≠ 0 := ne_of_gt hζX
    have hneY : ζY ≠ 0 := ne_of_gt hζY
    field_simp [hneX, hneY]
    ring
  have hcont : Continuous (fun t => compForm (1 / (2 * ζX)) 0 (1 / (2 * ζY)) (aX t) (aY t)) := by
    unfold compForm
    dsimp only [aX, aY, vX, vY]
    fun_prop
  have hftc := intervalIntegral.integral_eq_sub_of_hasDerivAt
    (fun t _ => hdS t) (hcont.intervalIntegrable 0 T)
  refine ⟨fun t => ⟨hduX t, hduY t⟩, fun t => ⟨hdvX t, hdvY t⟩, hS_inc, ?_⟩
  linarith

end BiaxialTorsion
