import Mathlib.Algebra.BigOperators.Group.Finset.Basic
import Mathlib.Algebra.Order.BigOperators.Group.Finset
import Mathlib.Analysis.SpecialFunctions.Sqrt
import Mathlib.Tactic

/-!
# Paper 13 (Part 1): Machine-Checked Connelly Superstability, Maxwell Load-Path Balance,
# Exact $LDL^T$ PSD & Rank Certification, and Unilateral Elastic Global Minimality

This module formalizes 2D/3D (and arbitrary-$d$) tensegrity frameworks `(p, E, ω)` over `ℝ`
and proves exact global stability theorems with zero `sorry` and core Lean axioms only:

1. `stressMatrix_symm` & `stressMatrix_row_sum_zero`: Symmetry `Ωᵢⱼ = Ωⱼᵢ` and exact
   translational nullspace `Ω 1 = 0`.
2. `stressMatrix_quad_scalar_identity` & `stress_matrix_quadratic_form_identity`:
   Exact Maxwell–Connelly energy form in ANY ambient dimension `d'`:
     `∑ᵢ ∑ⱼ Ωᵢⱼ ⟨qᵢ, qⱼ⟩ = ∑ₑ ωₑ ‖q_{aₑ} - q_{bₑ}‖²`.
3. `self_stress_equilibrium_iff_stress_matrix_kernel` & `self_stress_zero_energy`:
   Nodal equilibrium `∑_e ω_e (δ_{a,i} - δ_{b,i})(p_a - p_b) = 0` holds iff `Ω p = 0`,
   implying `∑_e ω_e ‖p_{aₑ} - p_{bₑ}‖² = 0`.
4. `maxwell_load_path_identity` & `maxwell_self_stress_balance`:
   Exact Maxwell (1864) Load-Path Theorem `∑_{cables} Tₑ Lₑ - ∑_{struts} Cₑ Lₑ = ∑ᵢ ⟨fᵢ, pᵢ⟩`,
   yielding `∑_{cables} Tₑ Lₑ = ∑_{struts} Cₑ Lₑ` for any self-stressed tensegrity (`f = 0`).
5. `ldlt_cert_implies_psd` & `exact_kernel_dimension_from_ldlt`:
   Any rank-`r` positive sum-of-squares factorization `Ω = ∑_{k=0}^{r-1} d_k v_k v_kᵀ` (`d_k > 0`)
   certifies `Ω ⪰ 0` over `ℝ`, AND an explicit affine-complement inverse identity
   `P C + W V = I_n` certifies `ker(Ω) = span{1, p⁽⁰⁾, ..., p⁽ᵈ⁻¹⁾}` (`rank(Ω) = n - d - 1`).
6. `connelly_global_energy_nonneg`, `connelly_affine_rigidity`,
   `no_conic_at_infinity_implies_isometry`, and `connelly_superstability_strict_global_minimum`:
   Complete proof of **Connelly's (1982) Global Superstability Theorem** in ALL ambient
   dimensions `d'`: every configuration `q : Fin n → Fin d' → ℝ` respecting cable upper bounds
   and strut lower bounds is strictly congruent to `p` (`∀ i j, ‖qᵢ - qⱼ‖² = ‖pᵢ - pⱼ‖²`).
7. `unilateral_cable_energy_subgradient`, `unilateral_strut_energy_subgradient`, and
   `unilateral_elastic_tensegrity_strict_global_minimum`:
   Exact **Connelly–Whiteley Global Elastic Superstability** for non-smooth unilateral elastic
   cables `½ kₑ (max(0, L - L₀ₑ))²` and unilateral struts `½ kₑ (max(0, L₀ₑ - L))²` even when
   arbitrary subsets of cables slacken.
8. `anchored_tensegrity_global_uniqueness`:
   Dirichlet-anchored prestressed cable-nets / tensegrities with strictly positive-definite
   free-node stress submatrix `Ω_{FF} ≻ 0` admit `q = p` as their unique global equilibrium.
-/

noncomputable section

open scoped BigOperators

namespace TensegrityCables

/-! ### 1. Tensegrity Framework & Stress Matrix Definitions -/

/-- A `d`-dimensional tensegrity framework with `n` nodes and `m` members (cables & struts).
`isCable e = true` denotes a tension cable (`ω e > 0`), `isCable e = false` denotes a
compression strut (`ω e < 0`). -/
structure Tensegrity (n d m : Nat) where
  pos : Fin n → Fin d → ℝ
  nodeA : Fin m → Fin n
  nodeB : Fin m → Fin n
  isCable : Fin m → Bool
  omega : Fin m → ℝ
  cable_pos : ∀ e, isCable e = true → 0 < omega e
  strut_neg : ∀ e, isCable e = false → omega e < 0

/-- Euclidean inner product in `ℝ^{d'}`. -/
def dotVec {d' : Nat} (u v : Fin d' → ℝ) : ℝ :=
  ∑ c : Fin d', u c * v c

/-- Squared Euclidean distance `‖u - v‖²` in `ℝ^{d'}`. -/
def distSq {d' : Nat} (u v : Fin d' → ℝ) : ℝ :=
  ∑ c : Fin d', (u c - v c) ^ 2

/-- Euclidean distance `‖u - v‖` in `ℝ^{d'}`. -/
def distReal {d' : Nat} (u v : Fin d' → ℝ) : ℝ :=
  Real.sqrt (distSq u v)

/-- Signed incidence indicator `δ_{a_e, i} - δ_{b_e, i} ∈ {-1, 0, 1}`. -/
def incSign {n d m : Nat} (T : Tensegrity n d m) (e : Fin m) (i : Fin n) : ℝ :=
  (if T.nodeA e = i then (1 : ℝ) else 0) - (if T.nodeB e = i then (1 : ℝ) else 0)

/-- The `n × n` Maxwell–Connelly equilibrium stress matrix:
`Ω_{ij} = ∑_e ω_e (δ_{a_e, i} - δ_{b_e, i}) (δ_{a_e, j} - δ_{b_e, j})`.
Equivalently, `Ω_{ij} = -∑_{e=(i,j)} ω_e` for `i ≠ j` and `Ω_{ii} = ∑_{e ∋ i} ω_e`. -/
def stressMatrix {n d m : Nat} (T : Tensegrity n d m) (i j : Fin n) : ℝ :=
  ∑ e : Fin m, T.omega e * incSign T e i * incSign T e j

/-- Scalar quadratic form `xᵀ Ω x`. -/
def quadForm {n : Nat} (Ω : Fin n → Fin n → ℝ) (x : Fin n → ℝ) : ℝ :=
  ∑ i : Fin n, ∑ j : Fin n, Ω i j * x i * x j

/-- Vector (Maxwell–Connelly) energy quadratic form `∑_{i,j} Ω_{ij} ⟨q_i, q_j⟩` in `ℝ^{d'}`. -/
def vectorQuadForm {n d' : Nat} (Ω : Fin n → Fin n → ℝ) (q : Fin n → Fin d' → ℝ) : ℝ :=
  ∑ i : Fin n, ∑ j : Fin n, Ω i j * dotVec (q i) (q j)

/-- Net nodal internal force vector `(Ω p)_{i, c}` (equal to external balancing force `f_{i,c}`). -/
def nodalForce {n d m : Nat} (T : Tensegrity n d m) (i : Fin n) (c : Fin d) : ℝ :=
  ∑ e : Fin m, T.omega e * incSign T e i * (T.pos (T.nodeA e) c - T.pos (T.nodeB e) c)

/-- Matrix-vector product `(Ω x)_i = ∑_j Ω_{ij} x_j`. -/
def matVec {n : Nat} (Ω : Fin n → Fin n → ℝ) (x : Fin n → ℝ) (i : Fin n) : ℝ :=
  ∑ j : Fin n, Ω i j * x j

/-- Self-stress equilibrium: net nodal internal force vanishes at every node and coordinate. -/
def SelfStressed {n d m : Nat} (T : Tensegrity n d m) : Prop :=
  ∀ (i : Fin n) (c : Fin d), nodalForce T i c = 0

/-- Unilateral geometric admissibility in ambient dimension `d'`:
cables cannot lengthen (`‖q_a - q_b‖² ≤ ‖p_a - p_b‖²`) and struts cannot shorten
(`‖q_a - q_b‖² ≥ ‖p_a - p_b‖²`). -/
def AdmissibleConfig {n d m d' : Nat} (T : Tensegrity n d m)
    (q : Fin n → Fin d' → ℝ) : Prop :=
  (∀ e : Fin m, T.isCable e = true →
    distSq (q (T.nodeA e)) (q (T.nodeB e)) ≤ distSq (T.pos (T.nodeA e)) (T.pos (T.nodeB e))) ∧
  (∀ e : Fin m, T.isCable e = false →
    distSq (T.pos (T.nodeA e)) (T.pos (T.nodeB e)) ≤ distSq (q (T.nodeA e)) (q (T.nodeB e)))

/-- Exact congruence (global isometry) between `q : Fin n → Fin d' → ℝ` and `p : Fin n → Fin d → ℝ`:
every pairwise distance (not just member lengths!) is strictly preserved. -/
def IsCongruent {n d d' : Nat} (p : Fin n → Fin d → ℝ) (q : Fin n → Fin d' → ℝ) : Prop :=
  ∀ i j : Fin n, distSq (q i) (q j) = distSq (p i) (p j)

/-! ### 2. Fundamental Algebraic Identities of the Stress Matrix -/

lemma sum_incSign_eq_zero {n d m : Nat} (T : Tensegrity n d m) (e : Fin m) :
    ∑ j : Fin n, incSign T e j = 0 := by
  unfold incSign
  rw [Finset.sum_sub_distrib]
  simp

lemma sum_incSign_mul {n d m : Nat} (T : Tensegrity n d m) (e : Fin m) (x : Fin n → ℝ) :
    ∑ i : Fin n, incSign T e i * x i = x (T.nodeA e) - x (T.nodeB e) := by
  unfold incSign
  have h1 : ∀ i : Fin n, ((if T.nodeA e = i then (1 : ℝ) else 0) -
      (if T.nodeB e = i then (1 : ℝ) else 0)) * x i =
      (if T.nodeA e = i then x i else 0) - (if T.nodeB e = i then x i else 0) := by
    intro i; split_ifs <;> ring
  simp_rw [h1, Finset.sum_sub_distrib]
  simp

/-- **Theorem 1.1:** The Maxwell–Connelly stress matrix is symmetric: `Ωᵢⱼ = Ωⱼᵢ`. -/
theorem stressMatrix_symm {n d m : Nat} (T : Tensegrity n d m) (i j : Fin n) :
    stressMatrix T i j = stressMatrix T j i := by
  unfold stressMatrix
  apply Finset.sum_congr rfl
  intro e _
  ring

/-- **Theorem 1.2:** Every row of the stress matrix sums to zero (`Ω 1 = 0`). -/
theorem stressMatrix_row_sum_zero {n d m : Nat} (T : Tensegrity n d m) (i : Fin n) :
    ∑ j : Fin n, stressMatrix T i j = 0 := by
  unfold stressMatrix
  rw [Finset.sum_comm]
  apply Finset.sum_eq_zero
  intro e _
  have h : (∑ j : Fin n, T.omega e * incSign T e i * incSign T e j) =
      (T.omega e * incSign T e i) * ∑ j : Fin n, incSign T e j := by
    rw [Finset.mul_sum]
  rw [h, sum_incSign_eq_zero, mul_zero]

/-- **Theorem 1.3 (Scalar Stress-Matrix Quadratic Form):**
`xᵀ Ω x = ∑_e ω_e (x_{a_e} - x_{b_e})²`. -/
theorem stressMatrix_quad_scalar_identity {n d m : Nat} (T : Tensegrity n d m) (x : Fin n → ℝ) :
    quadForm (stressMatrix T) x = ∑ e : Fin m, T.omega e * (x (T.nodeA e) - x (T.nodeB e)) ^ 2 := by
  unfold quadForm stressMatrix
  calc ∑ i : Fin n, ∑ j : Fin n, (∑ e : Fin m, T.omega e * incSign T e i * incSign T e j) * x i * x j
      = ∑ i : Fin n, ∑ j : Fin n, ∑ e : Fin m,
          T.omega e * (incSign T e i * x i) * (incSign T e j * x j) := by
        apply Finset.sum_congr rfl; intro i _
        apply Finset.sum_congr rfl; intro j _
        rw [Finset.sum_mul, Finset.sum_mul]
        apply Finset.sum_congr rfl; intro e _; ring
    _ = ∑ e : Fin m, ∑ i : Fin n, ∑ j : Fin n,
          T.omega e * (incSign T e i * x i) * (incSign T e j * x j) := by
        calc ∑ i : Fin n, ∑ j : Fin n, ∑ e : Fin m,
              T.omega e * (incSign T e i * x i) * (incSign T e j * x j)
            = ∑ i : Fin n, ∑ e : Fin m, ∑ j : Fin n,
                T.omega e * (incSign T e i * x i) * (incSign T e j * x j) := by
              apply Finset.sum_congr rfl; intro i _; exact Finset.sum_comm
          _ = ∑ e : Fin m, ∑ i : Fin n, ∑ j : Fin n,
                T.omega e * (incSign T e i * x i) * (incSign T e j * x j) := Finset.sum_comm
    _ = ∑ e : Fin m, T.omega e * (x (T.nodeA e) - x (T.nodeB e)) ^ 2 := by
        apply Finset.sum_congr rfl; intro e _
        have hinner : ∀ i : Fin n,
            (∑ j : Fin n, T.omega e * (incSign T e i * x i) * (incSign T e j * x j)) =
            (T.omega e * (incSign T e i * x i)) * (x (T.nodeA e) - x (T.nodeB e)) := by
          intro i
          rw [← Finset.mul_sum, sum_incSign_mul]
        simp_rw [hinner, ← Finset.sum_mul, ← Finset.mul_sum, sum_incSign_mul]
        ring

/-- **Theorem 1.4 (Maxwell–Connelly Vector Energy Identity in ANY Dimension `d'`):**
`∑_{i,j} Ω_{ij} ⟨q_i, q_j⟩ = ∑_e ω_e ‖q_{a_e} - q_{b_e}‖²`. -/
theorem stress_matrix_quadratic_form_identity {n d m d' : Nat} (T : Tensegrity n d m)
    (q : Fin n → Fin d' → ℝ) :
    vectorQuadForm (stressMatrix T) q =
      ∑ e : Fin m, T.omega e * distSq (q (T.nodeA e)) (q (T.nodeB e)) := by
  unfold vectorQuadForm dotVec distSq
  calc ∑ i : Fin n, ∑ j : Fin n, stressMatrix T i j * ∑ c : Fin d', q i c * q j c
      = ∑ i : Fin n, ∑ j : Fin n, ∑ c : Fin d', stressMatrix T i j * q i c * q j c := by
        apply Finset.sum_congr rfl; intro i _
        apply Finset.sum_congr rfl; intro j _
        rw [Finset.mul_sum]
        apply Finset.sum_congr rfl; intro c _; ring
    _ = ∑ c : Fin d', ∑ i : Fin n, ∑ j : Fin n, stressMatrix T i j * q i c * q j c := by
        calc ∑ i : Fin n, ∑ j : Fin n, ∑ c : Fin d', stressMatrix T i j * q i c * q j c
            = ∑ i : Fin n, ∑ c : Fin d', ∑ j : Fin n, stressMatrix T i j * q i c * q j c := by
              apply Finset.sum_congr rfl; intro i _; exact Finset.sum_comm
          _ = ∑ c : Fin d', ∑ i : Fin n, ∑ j : Fin n, stressMatrix T i j * q i c * q j c :=
              Finset.sum_comm
    _ = ∑ c : Fin d', ∑ e : Fin m, T.omega e * (q (T.nodeA e) c - q (T.nodeB e) c) ^ 2 := by
        apply Finset.sum_congr rfl; intro c _
        exact stressMatrix_quad_scalar_identity T (fun i => q i c)
    _ = ∑ e : Fin m, T.omega e * ∑ c : Fin d', (q (T.nodeA e) c - q (T.nodeB e) c) ^ 2 := by
        rw [Finset.sum_comm]
        apply Finset.sum_congr rfl; intro e _
        rw [Finset.mul_sum]

/-- Exact coordinatewise relation: `vectorQuadForm Ω q = ∑ c, quadForm Ω (fun i => q i c)`. -/
lemma vectorQuadForm_eq_sum_coords {n d' : Nat} (Ω : Fin n → Fin n → ℝ) (q : Fin n → Fin d' → ℝ) :
    vectorQuadForm Ω q = ∑ c : Fin d', quadForm Ω (fun i => q i c) := by
  unfold vectorQuadForm dotVec quadForm
  calc ∑ i : Fin n, ∑ j : Fin n, Ω i j * ∑ c : Fin d', q i c * q j c
      = ∑ i : Fin n, ∑ j : Fin n, ∑ c : Fin d', Ω i j * q i c * q j c := by
        apply Finset.sum_congr rfl; intro i _
        apply Finset.sum_congr rfl; intro j _
        rw [Finset.mul_sum]; apply Finset.sum_congr rfl; intro c _; ring
    _ = ∑ i : Fin n, ∑ c : Fin d', ∑ j : Fin n, Ω i j * q i c * q j c := by
        apply Finset.sum_congr rfl; intro i _; exact Finset.sum_comm
    _ = ∑ c : Fin d', ∑ i : Fin n, ∑ j : Fin n, Ω i j * q i c * q j c := Finset.sum_comm

/-- Exact identity `(Ω x)_i = ∑_e ω_e (δ_{a,i} - δ_{b,i})(x_a - x_b)`. -/
lemma matVec_stressMatrix_eq {n d m : Nat} (T : Tensegrity n d m) (x : Fin n → ℝ) (i : Fin n) :
    matVec (stressMatrix T) x i =
      ∑ e : Fin m, T.omega e * incSign T e i * (x (T.nodeA e) - x (T.nodeB e)) := by
  unfold matVec stressMatrix
  calc ∑ j : Fin n, (∑ e : Fin m, T.omega e * incSign T e i * incSign T e j) * x j
      = ∑ j : Fin n, ∑ e : Fin m, (T.omega e * incSign T e i) * (incSign T e j * x j) := by
        apply Finset.sum_congr rfl; intro j _
        rw [Finset.sum_mul]; apply Finset.sum_congr rfl; intro e _; ring
    _ = ∑ e : Fin m, ∑ j : Fin n, (T.omega e * incSign T e i) * (incSign T e j * x j) :=
        Finset.sum_comm
    _ = ∑ e : Fin m, T.omega e * incSign T e i * (x (T.nodeA e) - x (T.nodeB e)) := by
        apply Finset.sum_congr rfl; intro e _
        rw [← Finset.mul_sum, sum_incSign_mul]

/-- **Theorem 1.5 (Self-Stress Equilibrium iff Stress-Matrix Kernel):**
Nodal force equilibrium holds for `(p, E, ω)` iff every coordinate vector `p^{(c)}` lies in `ker(Ω)`. -/
theorem self_stress_equilibrium_iff_stress_matrix_kernel {n d m : Nat} (T : Tensegrity n d m) :
    SelfStressed T ↔ ∀ (c : Fin d) (i : Fin n), matVec (stressMatrix T) (fun j => T.pos j c) i = 0 := by
  unfold SelfStressed nodalForce
  constructor
  · intro h c i; rw [matVec_stressMatrix_eq]; exact h i c
  · intro h i c; have hc := h c i; rw [matVec_stressMatrix_eq] at hc; exact hc

/-- **Theorem 1.6 (Self-Stress Zero Energy):**
Any self-stressed tensegrity satisfies `∑_e ω_e ‖p_{a_e} - p_{b_e}‖² = 0`. -/
theorem self_stress_zero_energy {n d m : Nat} (T : Tensegrity n d m) (hEq : SelfStressed T) :
    ∑ e : Fin m, T.omega e * distSq (T.pos (T.nodeA e)) (T.pos (T.nodeB e)) = 0 := by
  rw [← stress_matrix_quadratic_form_identity, vectorQuadForm_eq_sum_coords]
  apply Finset.sum_eq_zero; intro c _
  have hker := (self_stress_equilibrium_iff_stress_matrix_kernel T).mp hEq c
  unfold quadForm
  apply Finset.sum_eq_zero; intro i _
  have hrow : (∑ j : Fin n, stressMatrix T i j * T.pos i c * T.pos j c) =
      T.pos i c * matVec (stressMatrix T) (fun j => T.pos j c) i := by
    unfold matVec; rw [Finset.mul_sum]; apply Finset.sum_congr rfl; intro j _; ring
  rw [hrow, hker i, mul_zero]

/-! ### 3. Maxwell's (1864) Load-Path Theorem -/

/-- Axial tension magnitude `T_e = ω_e L_e` on cables (`0` on struts). -/
def cableTension {n d m : Nat} (T : Tensegrity n d m) (e : Fin m) : ℝ :=
  if T.isCable e = true then T.omega e * distReal (T.pos (T.nodeA e)) (T.pos (T.nodeB e)) else 0

/-- Axial compression magnitude `C_e = (-ω_e) L_e` on struts (`0` on cables). -/
def strutCompression {n d m : Nat} (T : Tensegrity n d m) (e : Fin m) : ℝ :=
  if T.isCable e = false then (-T.omega e) * distReal (T.pos (T.nodeA e)) (T.pos (T.nodeB e)) else 0

lemma distSq_nonneg {d' : Nat} (u v : Fin d' → ℝ) : 0 ≤ distSq u v := by
  unfold distSq
  exact Finset.sum_nonneg (fun _ _ => sq_nonneg _)

lemma distReal_mul_self {d' : Nat} (u v : Fin d' → ℝ) :
    distReal u v * distReal u v = distSq u v := by
  unfold distReal
  exact Real.mul_self_sqrt (distSq_nonneg u v)

/-- **Theorem 1.7 (Maxwell's 1864 Load-Path Theorem):**
For ANY tensegrity in equilibrium with external nodal forces `f_{i,c} = nodalForce T i c`,
the exact tension–compression load-path difference equals the external virial:
`∑_e T_e L_e - ∑_e C_e L_e = ∑_i ⟨f_i, p_i⟩`. -/
theorem maxwell_load_path_identity {n d m : Nat} (T : Tensegrity n d m) :
    (∑ e : Fin m, cableTension T e * distReal (T.pos (T.nodeA e)) (T.pos (T.nodeB e))) -
    (∑ e : Fin m, strutCompression T e * distReal (T.pos (T.nodeA e)) (T.pos (T.nodeB e))) =
      ∑ i : Fin n, dotVec (fun c => nodalForce T i c) (T.pos i) := by
  have hlhs :
      (∑ e : Fin m, cableTension T e * distReal (T.pos (T.nodeA e)) (T.pos (T.nodeB e))) -
      (∑ e : Fin m, strutCompression T e * distReal (T.pos (T.nodeA e)) (T.pos (T.nodeB e))) =
      ∑ e : Fin m, T.omega e * distSq (T.pos (T.nodeA e)) (T.pos (T.nodeB e)) := by
    rw [← Finset.sum_sub_distrib]
    apply Finset.sum_congr rfl; intro e _
    unfold cableTension strutCompression
    cases hc : T.isCable e
    · simp only [Bool.false_eq_true, ↓reduceIte, zero_mul, zero_sub]
      calc -(-T.omega e * distReal (T.pos (T.nodeA e)) (T.pos (T.nodeB e)) *
              distReal (T.pos (T.nodeA e)) (T.pos (T.nodeB e)))
          = T.omega e * (distReal (T.pos (T.nodeA e)) (T.pos (T.nodeB e)) *
              distReal (T.pos (T.nodeA e)) (T.pos (T.nodeB e))) := by ring
        _ = T.omega e * distSq (T.pos (T.nodeA e)) (T.pos (T.nodeB e)) := by rw [distReal_mul_self]
    · simp only [Bool.true_eq_false, ↓reduceIte, zero_mul, sub_zero]
      calc T.omega e * distReal (T.pos (T.nodeA e)) (T.pos (T.nodeB e)) *
              distReal (T.pos (T.nodeA e)) (T.pos (T.nodeB e))
          = T.omega e * (distReal (T.pos (T.nodeA e)) (T.pos (T.nodeB e)) *
              distReal (T.pos (T.nodeA e)) (T.pos (T.nodeB e))) := by ring
        _ = T.omega e * distSq (T.pos (T.nodeA e)) (T.pos (T.nodeB e)) := by rw [distReal_mul_self]
  rw [hlhs, ← stress_matrix_quadratic_form_identity, vectorQuadForm_eq_sum_coords]
  unfold dotVec quadForm
  rw [Finset.sum_comm]
  apply Finset.sum_congr rfl; intro i _
  apply Finset.sum_congr rfl; intro c _
  have h1 : nodalForce T i c = matVec (stressMatrix T) (fun j => T.pos j c) i := by
    rw [matVec_stressMatrix_eq]; rfl
  dsimp only
  rw [h1]; unfold matVec; rw [Finset.sum_mul]
  apply Finset.sum_congr rfl; intro j _; ring

/-- **Theorem 1.8 (Maxwell Self-Stress Balance):**
In any self-stressed tensegrity (`f = 0`), total cable load-path equals total strut load-path:
`∑_{cables} T_e L_e = ∑_{struts} C_e L_e`. -/
theorem maxwell_self_stress_balance {n d m : Nat} (T : Tensegrity n d m) (hEq : SelfStressed T) :
    ∑ e : Fin m, cableTension T e * distReal (T.pos (T.nodeA e)) (T.pos (T.nodeB e)) =
      ∑ e : Fin m, strutCompression T e * distReal (T.pos (T.nodeA e)) (T.pos (T.nodeB e)) := by
  have h := maxwell_load_path_identity T
  have hrhs : (∑ i : Fin n, dotVec (fun c => nodalForce T i c) (T.pos i)) = 0 := by
    apply Finset.sum_eq_zero; intro i _
    unfold dotVec
    apply Finset.sum_eq_zero; intro c _
    dsimp only; rw [hEq i c, zero_mul]
  rw [hrhs] at h
  linarith

/-! ### 4. Exact $LDL^T$ / Sum-of-Squares PSD & Exact Affine-Kernel Certification -/

/-- Exact sum-of-squares ($LDL^T$ / Cholesky) factorization witness of rank `r`:
`Ω_{ij} = ∑_{k=0}^{r-1} d_k V_{k,i} V_{k,j}` with strictly positive pivots `d_k > 0`. -/
structure LDLTCert (n r : Nat) (Ω : Fin n → Fin n → ℝ) where
  pivots : Fin r → ℝ
  factors : Fin r → Fin n → ℝ
  pivots_pos : ∀ k : Fin r, 0 < pivots k
  factor_eq : ∀ i j : Fin n, Ω i j = ∑ k : Fin r, pivots k * factors k i * factors k j

/-- Exact `quadForm` evaluation from an `LDLTCert`: `xᵀ Ω x = ∑_k d_k (v_k · x)²`. -/
lemma ldlt_quadForm_eq {n r : Nat} {Ω : Fin n → Fin n → ℝ} (cert : LDLTCert n r Ω)
    (x : Fin n → ℝ) :
    quadForm Ω x = ∑ k : Fin r, cert.pivots k * (∑ i : Fin n, cert.factors k i * x i) ^ 2 := by
  unfold quadForm
  calc ∑ i : Fin n, ∑ j : Fin n, Ω i j * x i * x j
      = ∑ i : Fin n, ∑ j : Fin n,
          ∑ k : Fin r, cert.pivots k * (cert.factors k i * x i) * (cert.factors k j * x j) := by
        apply Finset.sum_congr rfl; intro i _
        apply Finset.sum_congr rfl; intro j _
        rw [cert.factor_eq i j, Finset.sum_mul, Finset.sum_mul]
        apply Finset.sum_congr rfl; intro k _; ring
    _ = ∑ i : Fin n, ∑ k : Fin r, ∑ j : Fin n,
          cert.pivots k * (cert.factors k i * x i) * (cert.factors k j * x j) := by
        apply Finset.sum_congr rfl; intro i _; exact Finset.sum_comm
    _ = ∑ k : Fin r, ∑ i : Fin n, ∑ j : Fin n,
          cert.pivots k * (cert.factors k i * x i) * (cert.factors k j * x j) := Finset.sum_comm
    _ = ∑ k : Fin r, cert.pivots k * (∑ i : Fin n, cert.factors k i * x i) ^ 2 := by
        apply Finset.sum_congr rfl; intro k _
        have h1 : ∀ i : Fin n,
            (∑ j : Fin n, cert.pivots k * (cert.factors k i * x i) * (cert.factors k j * x j)) =
            (cert.pivots k * (cert.factors k i * x i)) * (∑ j : Fin n, cert.factors k j * x j) := by
          intro i; rw [Finset.mul_sum]
        simp_rw [h1, ← Finset.sum_mul, ← Finset.mul_sum]
        ring

/-- **Theorem 1.9 (`ldlt_cert_implies_psd`):**
Any positive `LDL^T` factorization certifies `Ω ⪰ 0` identically over `ℝ`, with exact kernel
characterization `xᵀ Ω x = 0 ↔ ∀ k, v_k · x = 0`. -/
theorem ldlt_cert_implies_psd {n r : Nat} {Ω : Fin n → Fin n → ℝ} (cert : LDLTCert n r Ω) :
    (∀ x : Fin n → ℝ, 0 ≤ quadForm Ω x) ∧
    (∀ x : Fin n → ℝ, quadForm Ω x = 0 ↔ ∀ k : Fin r, ∑ i : Fin n, cert.factors k i * x i = 0) := by
  constructor
  · intro x
    rw [ldlt_quadForm_eq cert x]
    exact Finset.sum_nonneg (fun k _ => mul_nonneg (le_of_lt (cert.pivots_pos k)) (sq_nonneg _))
  · intro x
    rw [ldlt_quadForm_eq cert x]
    constructor
    · intro hzero k
      have hterm : cert.pivots k * (∑ i : Fin n, cert.factors k i * x i) ^ 2 = 0 := by
        have hnonneg : ∀ k' ∈ (Finset.univ : Finset (Fin r)),
            0 ≤ cert.pivots k' * (∑ i : Fin n, cert.factors k' i * x i) ^ 2 :=
          fun k' _ => mul_nonneg (le_of_lt (cert.pivots_pos k')) (sq_nonneg _)
        exact (Finset.sum_eq_zero_iff_of_nonneg hnonneg).mp hzero k (Finset.mem_univ k)
      have hsq : (∑ i : Fin n, cert.factors k i * x i) ^ 2 = 0 := by
        rcases mul_eq_zero.mp hterm with hp | hs
        · exact absurd hp (ne_of_gt (cert.pivots_pos k))
        · exact hs
      exact sq_eq_zero_iff.mp hsq
    · intro hall
      apply Finset.sum_eq_zero; intro k _
      rw [hall k]; ring

/-- Augmented affine basis matrix `P ∈ ℝ^{n × (d+1)}`: columns `0..d-1` are coordinates `p^{(c)}`,
column `d` is the constant vector `1`. -/
def affineBasis {n d : Nat} (p : Fin n → Fin d → ℝ) (i : Fin n) (a : Fin (d + 1)) : ℝ :=
  if h : a.val < d then p i ⟨a.val, h⟩ else 1

/-- Explicit algebraic certificate that `ker(V) ⊆ im(P)` (hence `ker(Ω) = span{1, p^{(0)}, ..., p^{(d-1)}}`
and `rank(Ω) = n - d - 1`): matrices `C ∈ ℝ^{(d+1) × n}` and `W ∈ ℝ^{n × r}` satisfying
`P C + W V = I_n`. -/
structure AffineKernelCert (n d r : Nat) (p : Fin n → Fin d → ℝ) (V : Fin r → Fin n → ℝ) where
  C : Fin (d + 1) → Fin n → ℝ
  W : Fin n → Fin r → ℝ
  decomp_id : ∀ i j : Fin n,
    (∑ a : Fin (d + 1), affineBasis p i a * C a j) +
    (∑ k : Fin r, W i k * V k j) = if i = j then 1 else 0

/-- **Theorem 1.10 (`exact_kernel_dimension_from_ldlt`):**
Combining an `LDLTCert` (`Ω = ∑_{k=0}^{r-1} d_k v_k v_kᵀ`, `d_k > 0`) with an `AffineKernelCert`
(`P C + W V = I_n`) proves that EVERY vector in the nullspace of `Ω` is an exact affine function
of the coordinates `p`: `x_i = ∑_c α_c p_{i,c} + β`. -/
theorem exact_kernel_dimension_from_ldlt {n d r : Nat} {Ω : Fin n → Fin n → ℝ}
    {p : Fin n → Fin d → ℝ}
    (ldlt : LDLTCert n r Ω) (kcert : AffineKernelCert n d r p ldlt.factors)
    {x : Fin n → ℝ} (hzero : quadForm Ω x = 0) :
    ∃ (α : Fin d → ℝ) (β : ℝ), ∀ i : Fin n, x i = (∑ c : Fin d, α c * p i c) + β := by
  have hV : ∀ k : Fin r, ∑ j : Fin n, ldlt.factors k j * x j = 0 :=
    (ldlt_cert_implies_psd ldlt).2 x |>.mp hzero
  let α : Fin d → ℝ := fun c => ∑ j : Fin n, kcert.C ⟨c.val, by omega⟩ j * x j
  let β : ℝ := ∑ j : Fin n, kcert.C ⟨d, by omega⟩ j * x j
  refine ⟨α, β, fun i => ?_⟩
  have hid : x i = ∑ j : Fin n, (if i = j then (1 : ℝ) else 0) * x j := by simp
  rw [hid]
  have hsub : ∀ j : Fin n, (if i = j then (1 : ℝ) else 0) * x j =
      ((∑ a : Fin (d + 1), affineBasis p i a * kcert.C a j) +
       (∑ k : Fin r, kcert.W i k * ldlt.factors k j)) * x j := by
    intro j; rw [kcert.decomp_id i j]
  simp_rw [hsub, add_mul, Finset.sum_add_distrib]
  have hWzero : (∑ j : Fin n, (∑ k : Fin r, kcert.W i k * ldlt.factors k j) * x j) = 0 := by
    calc ∑ j : Fin n, (∑ k : Fin r, kcert.W i k * ldlt.factors k j) * x j
        = ∑ j : Fin n, ∑ k : Fin r, kcert.W i k * (ldlt.factors k j * x j) := by
          apply Finset.sum_congr rfl; intro j _
          rw [Finset.sum_mul]; apply Finset.sum_congr rfl; intro k _; ring
      _ = ∑ k : Fin r, ∑ j : Fin n, kcert.W i k * (ldlt.factors k j * x j) := Finset.sum_comm
      _ = ∑ k : Fin r, kcert.W i k * (∑ j : Fin n, ldlt.factors k j * x j) := by
          apply Finset.sum_congr rfl; intro k _; rw [← Finset.mul_sum]
      _ = 0 := by apply Finset.sum_eq_zero; intro k _; rw [hV k, mul_zero]
  rw [hWzero, add_zero]
  have hP : (∑ j : Fin n, (∑ a : Fin (d + 1), affineBasis p i a * kcert.C a j) * x j) =
      ∑ a : Fin (d + 1), affineBasis p i a * (∑ j : Fin n, kcert.C a j * x j) := by
    calc ∑ j : Fin n, (∑ a : Fin (d + 1), affineBasis p i a * kcert.C a j) * x j
        = ∑ j : Fin n, ∑ a : Fin (d + 1), affineBasis p i a * (kcert.C a j * x j) := by
          apply Finset.sum_congr rfl; intro j _
          rw [Finset.sum_mul]; apply Finset.sum_congr rfl; intro a _; ring
      _ = ∑ a : Fin (d + 1), ∑ j : Fin n, affineBasis p i a * (kcert.C a j * x j) := Finset.sum_comm
      _ = ∑ a : Fin (d + 1), affineBasis p i a * (∑ j : Fin n, kcert.C a j * x j) := by
          apply Finset.sum_congr rfl; intro a _; rw [← Finset.mul_sum]
  rw [hP, Fin.sum_univ_castSucc]
  have hlast : affineBasis p i (Fin.last d) = 1 := by
    unfold affineBasis; simp [Fin.last]
  rw [hlast, one_mul]
  congr 1
  apply Finset.sum_congr rfl; intro c _
  have hlt : (Fin.castSucc c).val < d := c.isLt
  unfold affineBasis
  simp only [hlt, ↓reduceDIte]
  have hc_eq : (⟨(Fin.castSucc c).val, hlt⟩ : Fin d) = c := Fin.ext rfl
  have hc_cast : Fin.castSucc c = (⟨c.val, by omega⟩ : Fin (d + 1)) := Fin.ext rfl
  rw [hc_eq, hc_cast]
  dsimp only [α]
  ring

/-! ### 5. Connelly's (1982) Global Superstability Theorem in ALL Dimensions -/

/-- **Theorem 1.11 (`connelly_global_energy_nonneg`):**
If `Ω ⪰ 0`, then the Maxwell–Connelly vector quadratic form `∑_{i,j} Ω_{ij} ⟨q_i, q_j⟩` is
nonnegative for EVERY configuration `q` in EVERY ambient dimension `d'`. -/
theorem connelly_global_energy_nonneg {n d m d' : Nat} (T : Tensegrity n d m)
    (hPSD : ∀ x : Fin n → ℝ, 0 ≤ quadForm (stressMatrix T) x)
    (q : Fin n → Fin d' → ℝ) :
    0 ≤ ∑ e : Fin m, T.omega e * distSq (q (T.nodeA e)) (q (T.nodeB e)) := by
  rw [← stress_matrix_quadratic_form_identity, vectorQuadForm_eq_sum_coords]
  exact Finset.sum_nonneg (fun c _ => hPSD (fun i => q i c))

/-- **Theorem 1.12 (`connelly_affine_rigidity`):**
Under (i) self-stress equilibrium `Ω p = 0`, (ii) `Ω ⪰ 0` via `LDLTCert`, and (iii) exact affine
kernel via `AffineKernelCert`, EVERY admissible configuration `q` in ANY ambient dimension `d'` is:
1. An **exact affine image** of `p`: `q_{i, c'} = ∑_c A_{c', c} p_{i, c} + t_{c'}`; AND
2. **Exact member-length preserving** on EVERY cable and strut: `‖q_a - q_b‖² = ‖p_a - p_b‖²`. -/
theorem connelly_affine_rigidity {n d m r d' : Nat} (T : Tensegrity n d m)
    (hEq : SelfStressed T)
    (ldlt : LDLTCert n r (stressMatrix T))
    (kcert : AffineKernelCert n d r T.pos ldlt.factors)
    {q : Fin n → Fin d' → ℝ} (hAdm : AdmissibleConfig T q) :
    (∃ (A : Fin d' → Fin d → ℝ) (t : Fin d' → ℝ),
      ∀ (i : Fin n) (c' : Fin d'), q i c' = (∑ c : Fin d, A c' c * T.pos i c) + t c') ∧
    (∀ e : Fin m, distSq (q (T.nodeA e)) (q (T.nodeB e)) =
      distSq (T.pos (T.nodeA e)) (T.pos (T.nodeB e))) := by
  have hPSD := (ldlt_cert_implies_psd ldlt).1
  have hge0 : 0 ≤ ∑ e : Fin m, T.omega e * distSq (q (T.nodeA e)) (q (T.nodeB e)) :=
    connelly_global_energy_nonneg T hPSD q
  have hterm_le : ∀ e : Fin m,
      T.omega e * distSq (q (T.nodeA e)) (q (T.nodeB e)) ≤
      T.omega e * distSq (T.pos (T.nodeA e)) (T.pos (T.nodeB e)) := by
    intro e
    cases hc : T.isCable e
    · have hneg := T.strut_neg e hc
      have hlen := hAdm.2 e hc
      nlinarith
    · have hpos := T.cable_pos e hc
      have hlen := hAdm.1 e hc
      nlinarith
  have hsum_le : (∑ e : Fin m, T.omega e * distSq (q (T.nodeA e)) (q (T.nodeB e))) ≤
      ∑ e : Fin m, T.omega e * distSq (T.pos (T.nodeA e)) (T.pos (T.nodeB e)) :=
    Finset.sum_le_sum (fun e _ => hterm_le e)
  have hp0 := self_stress_zero_energy T hEq
  have hq0 : ∑ e : Fin m, T.omega e * distSq (q (T.nodeA e)) (q (T.nodeB e)) = 0 := by linarith
  -- Part 1: Every coordinate of q lies in ker(Ω) = affine span of p
  have hcoord0 : ∀ c' : Fin d', quadForm (stressMatrix T) (fun i => q i c') = 0 := by
    have hsumc : (∑ c' : Fin d', quadForm (stressMatrix T) (fun i => q i c')) = 0 := by
      rw [← vectorQuadForm_eq_sum_coords, stress_matrix_quadratic_form_identity, hq0]
    intro c'
    exact (Finset.sum_eq_zero_iff_of_nonneg (fun c _ => hPSD (fun i => q i c))).mp hsumc c'
      (Finset.mem_univ c')
  have hAff_exist : ∀ c' : Fin d',
      ∃ (α : Fin d → ℝ) (β : ℝ), ∀ i : Fin n, q i c' = (∑ c : Fin d, α c * T.pos i c) + β :=
    fun c' => exact_kernel_dimension_from_ldlt ldlt kcert (hcoord0 c')
  -- Part 2: Every member length is preserved
  have hdiff0 : (∑ e : Fin m, (T.omega e * distSq (T.pos (T.nodeA e)) (T.pos (T.nodeB e)) -
      T.omega e * distSq (q (T.nodeA e)) (q (T.nodeB e)))) = 0 := by
    rw [Finset.sum_sub_distrib, hp0, hq0, sub_self]
  have hlen_eq : ∀ e : Fin m,
      distSq (q (T.nodeA e)) (q (T.nodeB e)) = distSq (T.pos (T.nodeA e)) (T.pos (T.nodeB e)) := by
    intro e
    have hnn : ∀ e' ∈ (Finset.univ : Finset (Fin m)),
        0 ≤ T.omega e' * distSq (T.pos (T.nodeA e')) (T.pos (T.nodeB e')) -
            T.omega e' * distSq (q (T.nodeA e')) (q (T.nodeB e')) :=
      fun e' _ => sub_nonneg.mpr (hterm_le e')
    have he0 := (Finset.sum_eq_zero_iff_of_nonneg hnn).mp hdiff0 e (Finset.mem_univ e)
    have hmul : T.omega e * (distSq (T.pos (T.nodeA e)) (T.pos (T.nodeB e)) -
        distSq (q (T.nodeA e)) (q (T.nodeB e))) = 0 := by linarith
    have hw_ne : T.omega e ≠ 0 := by
      cases hc : T.isCable e
      · exact ne_of_lt (T.strut_neg e hc)
      · exact ne_of_gt (T.cable_pos e hc)
    rcases mul_eq_zero.mp hmul with h1 | h2
    · exact absurd h1 hw_ne
    · linarith
  refine ⟨?_, hlen_eq⟩
  choose A t hAt using hAff_exist
  exact ⟨A, t, fun i c' => hAt c' i⟩

/-- Algebraic certificate that member edge directions do NOT lie on a conic at infinity:
for every symmetric `d × d` matrix `S` (`S a b = S b a`), vanishing on all member edge vectors
`Δ_e = p_{a_e} - p_{b_e}` implies `S = 0`. Certified explicitly by a dual-weight tensor
`R : Fin d → Fin d → Fin m → ℝ` solving
`∑_e R a b e * Δ_{e, c} * Δ_{e, c'} = (1/2)(δ_{a,c} δ_{b,c'} + δ_{a,c'} δ_{b,c})`. -/
structure NoConicAtInfinityCert (n d m : Nat) (T : Tensegrity n d m) where
  R : Fin d → Fin d → Fin m → ℝ
  recon : ∀ a b c c' : Fin d,
    ∑ e : Fin m, R a b e *
      (T.pos (T.nodeA e) c - T.pos (T.nodeB e) c) *
      (T.pos (T.nodeA e) c' - T.pos (T.nodeB e) c') =
      ((if a = c ∧ b = c' then (1 : ℝ) else 0) + (if a = c' ∧ b = c then (1 : ℝ) else 0)) / 2

/-- **Theorem 1.13 (`no_conic_at_infinity_implies_isometry`):**
If `NoConicAtInfinityCert` holds and a linear map `A : Fin d' → Fin d → ℝ` preserves the length
of every member edge vector `Δ_e = p_{a_e} - p_{b_e}`, then `Aᵀ A = I_d` identically! -/
theorem no_conic_at_infinity_implies_isometry {n d m d' : Nat} (T : Tensegrity n d m)
    (ccert : NoConicAtInfinityCert n d m T)
    (A : Fin d' → Fin d → ℝ)
    (hEdges : ∀ e : Fin m,
      ∑ k : Fin d', (∑ c : Fin d, A k c * (T.pos (T.nodeA e) c - T.pos (T.nodeB e) c)) ^ 2 =
      distSq (T.pos (T.nodeA e)) (T.pos (T.nodeB e))) :
    ∀ a b : Fin d, (∑ k : Fin d', A k a * A k b) = if a = b then 1 else 0 := by
  let S : Fin d → Fin d → ℝ := fun c c' =>
    (∑ k : Fin d', A k c * A k c') - (if c = c' then 1 else 0)
  have hSsymm : ∀ c c' : Fin d, S c c' = S c' c := by
    intro c c'
    dsimp only [S]
    have h1 : (∑ k : Fin d', A k c * A k c') = ∑ k : Fin d', A k c' * A k c := by
      apply Finset.sum_congr rfl; intro k _; ring
    have h2 : (if c = c' then (1 : ℝ) else 0) = if c' = c then 1 else 0 := by
      by_cases h : c = c'
      · subst h; simp
      · have h' : c' ≠ c := Ne.symm h; simp [h, h']
    rw [h1, h2]
  have hSedge : ∀ e : Fin m,
      ∑ c : Fin d, ∑ c' : Fin d,
        S c c' * (T.pos (T.nodeA e) c - T.pos (T.nodeB e) c) *
                 (T.pos (T.nodeA e) c' - T.pos (T.nodeB e) c') = 0 := by
    intro e
    let Δ : Fin d → ℝ := fun c => T.pos (T.nodeA e) c - T.pos (T.nodeB e) c
    have hLHS : ∑ c : Fin d, ∑ c' : Fin d,
        (∑ k : Fin d', A k c * A k c') * Δ c * Δ c' =
        ∑ k : Fin d', (∑ c : Fin d, A k c * Δ c) ^ 2 := by
      calc ∑ c : Fin d, ∑ c' : Fin d, (∑ k : Fin d', A k c * A k c') * Δ c * Δ c'
          = ∑ c : Fin d, ∑ c' : Fin d, ∑ k : Fin d', (A k c * Δ c) * (A k c' * Δ c') := by
            apply Finset.sum_congr rfl; intro c _
            apply Finset.sum_congr rfl; intro c' _
            rw [Finset.sum_mul, Finset.sum_mul]; apply Finset.sum_congr rfl; intro k _; ring
        _ = ∑ c : Fin d, ∑ k : Fin d', ∑ c' : Fin d, (A k c * Δ c) * (A k c' * Δ c') := by
            apply Finset.sum_congr rfl; intro c _; exact Finset.sum_comm
        _ = ∑ k : Fin d', ∑ c : Fin d, ∑ c' : Fin d, (A k c * Δ c) * (A k c' * Δ c') :=
            Finset.sum_comm
        _ = ∑ k : Fin d', (∑ c : Fin d, A k c * Δ c) ^ 2 := by
            apply Finset.sum_congr rfl; intro k _
            have h1 : ∀ c : Fin d,
                (∑ c' : Fin d, (A k c * Δ c) * (A k c' * Δ c')) =
                (A k c * Δ c) * (∑ c' : Fin d, A k c' * Δ c') := fun c => (Finset.mul_sum _ _ _).symm
            simp_rw [h1, ← Finset.sum_mul, sq]
    have hRHS : ∑ c : Fin d, ∑ c' : Fin d, (if c = c' then (1 : ℝ) else 0) * Δ c * Δ c' =
        distSq (T.pos (T.nodeA e)) (T.pos (T.nodeB e)) := by
      unfold distSq
      apply Finset.sum_congr rfl; intro c _
      have h1 : ∀ c' : Fin d,
          (if c = c' then (1 : ℝ) else 0) * Δ c * Δ c' =
          if c' = c then Δ c ^ 2 else 0 := by
        intro c'; by_cases h : c = c'
        · subst h; simp [sq]
        · have h' : c' ≠ c := Ne.symm h; simp [h, h']
      simp_rw [h1]; simp [Δ]
    have hsplit : ∑ c : Fin d, ∑ c' : Fin d, S c c' * Δ c * Δ c' =
        (∑ c : Fin d, ∑ c' : Fin d, (∑ k : Fin d', A k c * A k c') * Δ c * Δ c') -
        (∑ c : Fin d, ∑ c' : Fin d, (if c = c' then (1 : ℝ) else 0) * Δ c * Δ c') := by
      rw [← Finset.sum_sub_distrib]
      apply Finset.sum_congr rfl; intro c _
      rw [← Finset.sum_sub_distrib]
      apply Finset.sum_congr rfl; intro c' _
      dsimp only [S]; ring
    change ∑ c : Fin d, ∑ c' : Fin d, S c c' * Δ c * Δ c' = 0
    rw [hsplit, hLHS, hRHS, hEdges e, sub_self]
  intro a b
  have hSab : S a b = 0 := by
    have h0 : ∑ e : Fin m, ccert.R a b e *
        (∑ c : Fin d, ∑ c' : Fin d,
          S c c' * (T.pos (T.nodeA e) c - T.pos (T.nodeB e) c) *
                   (T.pos (T.nodeA e) c' - T.pos (T.nodeB e) c')) = 0 := by
      apply Finset.sum_eq_zero; intro e _; rw [hSedge e, mul_zero]
    have h1 : ∑ e : Fin m, ccert.R a b e *
        (∑ c : Fin d, ∑ c' : Fin d,
          S c c' * (T.pos (T.nodeA e) c - T.pos (T.nodeB e) c) *
                   (T.pos (T.nodeA e) c' - T.pos (T.nodeB e) c')) =
        ∑ c : Fin d, ∑ c' : Fin d, S c c' *
          (∑ e : Fin m, ccert.R a b e *
            (T.pos (T.nodeA e) c - T.pos (T.nodeB e) c) *
            (T.pos (T.nodeA e) c' - T.pos (T.nodeB e) c')) := by
      calc ∑ e : Fin m, ccert.R a b e *
            (∑ c : Fin d, ∑ c' : Fin d,
              S c c' * (T.pos (T.nodeA e) c - T.pos (T.nodeB e) c) *
                       (T.pos (T.nodeA e) c' - T.pos (T.nodeB e) c'))
          = ∑ e : Fin m, ∑ c : Fin d, ∑ c' : Fin d,
              S c c' * (ccert.R a b e *
                (T.pos (T.nodeA e) c - T.pos (T.nodeB e) c) *
                (T.pos (T.nodeA e) c' - T.pos (T.nodeB e) c')) := by
            apply Finset.sum_congr rfl; intro e _
            rw [Finset.mul_sum]; apply Finset.sum_congr rfl; intro c _
            rw [Finset.mul_sum]; apply Finset.sum_congr rfl; intro c' _; ring
        _ = ∑ c : Fin d, ∑ e : Fin m, ∑ c' : Fin d,
              S c c' * (ccert.R a b e *
                (T.pos (T.nodeA e) c - T.pos (T.nodeB e) c) *
                (T.pos (T.nodeA e) c' - T.pos (T.nodeB e) c')) := Finset.sum_comm
        _ = ∑ c : Fin d, ∑ c' : Fin d, ∑ e : Fin m,
              S c c' * (ccert.R a b e *
                (T.pos (T.nodeA e) c - T.pos (T.nodeB e) c) *
                (T.pos (T.nodeA e) c' - T.pos (T.nodeB e) c')) := by
            apply Finset.sum_congr rfl; intro c _; exact Finset.sum_comm
        _ = ∑ c : Fin d, ∑ c' : Fin d, S c c' *
              (∑ e : Fin m, ccert.R a b e *
                (T.pos (T.nodeA e) c - T.pos (T.nodeB e) c) *
                (T.pos (T.nodeA e) c' - T.pos (T.nodeB e) c')) := by
            apply Finset.sum_congr rfl; intro c _
            apply Finset.sum_congr rfl; intro c' _
            rw [Finset.mul_sum]
    rw [h1] at h0
    simp_rw [ccert.recon a b] at h0
    have h2 : (∑ c : Fin d, ∑ c' : Fin d, S c c' *
        (((if a = c ∧ b = c' then (1 : ℝ) else 0) +
          (if a = c' ∧ b = c then (1 : ℝ) else 0)) / 2)) = (S a b + S b a) / 2 := by
      have hsp : ∀ c c' : Fin d,
          S c c' * (((if a = c ∧ b = c' then (1 : ℝ) else 0) +
            (if a = c' ∧ b = c then (1 : ℝ) else 0)) / 2) =
          (if c = a ∧ c' = b then S c c' / 2 else 0) +
          (if c = b ∧ c' = a then S c c' / 2 else 0) := by
        intro c c'
        have ha1 : (if a = c ∧ b = c' then (1 : ℝ) else 0) = if c = a ∧ c' = b then 1 else 0 := by
          split_ifs with p q r
          · rfl
          · exact absurd ⟨p.1.symm, p.2.symm⟩ q
          · exact absurd ⟨r.1.symm, r.2.symm⟩ p
          · rfl
        have ha2 : (if a = c' ∧ b = c then (1 : ℝ) else 0) = if c = b ∧ c' = a then 1 else 0 := by
          split_ifs with p q r
          · rfl
          · exact absurd ⟨p.2.symm, p.1.symm⟩ q
          · exact absurd ⟨r.2.symm, r.1.symm⟩ p
          · rfl
        rw [ha1, ha2]
        split_ifs <;> ring
      simp_rw [hsp, Finset.sum_add_distrib]
      have hs1 : (∑ c : Fin d, ∑ c' : Fin d, if c = a ∧ c' = b then S c c' / 2 else 0) = S a b / 2 := by
        rw [Finset.sum_eq_single a]
        · rw [Finset.sum_eq_single b]
          · simp
          · intro c' _ hne; simp [hne]
          · intro h; exact absurd (Finset.mem_univ b) h
        · intro c _ hne; apply Finset.sum_eq_zero; intro c' _; simp [hne]
        · intro h; exact absurd (Finset.mem_univ a) h
      have hs2 : (∑ c : Fin d, ∑ c' : Fin d, if c = b ∧ c' = a then S c c' / 2 else 0) = S b a / 2 := by
        rw [Finset.sum_eq_single b]
        · rw [Finset.sum_eq_single a]
          · simp
          · intro c' _ hne; simp [hne]
          · intro h; exact absurd (Finset.mem_univ a) h
        · intro c _ hne; apply Finset.sum_eq_zero; intro c' _; simp [hne]
        · intro h; exact absurd (Finset.mem_univ b) h
      rw [hs1, hs2]; ring
    rw [h2, hSsymm b a] at h0
    linarith
  dsimp only [S] at hSab
  linarith

/-- Helper: If `q_i = A p_i + t` with `Aᵀ A = I_d`, then `q` is strictly congruent to `p`. -/
lemma affine_isometry_isCongruent {n d d' : Nat} (p : Fin n → Fin d → ℝ)
    (q : Fin n → Fin d' → ℝ) (A : Fin d' → Fin d → ℝ) (t : Fin d' → ℝ)
    (hAff : ∀ i c', q i c' = (∑ c : Fin d, A c' c * p i c) + t c')
    (hIso : ∀ a b : Fin d, (∑ k : Fin d', A k a * A k b) = if a = b then 1 else 0) :
    IsCongruent p q := by
  intro i j
  unfold distSq
  have hdiff : ∀ k : Fin d', q i k - q j k = ∑ c : Fin d, A k c * (p i c - p j c) := by
    intro k
    rw [hAff i k, hAff j k, add_sub_add_right_eq_sub, ← Finset.sum_sub_distrib]
    apply Finset.sum_congr rfl; intro c _; ring
  simp_rw [hdiff]
  let Δ : Fin d → ℝ := fun c => p i c - p j c
  calc ∑ k : Fin d', (∑ c : Fin d, A k c * Δ c) ^ 2
      = ∑ k : Fin d', ∑ c : Fin d, ∑ c' : Fin d, (A k c * A k c') * (Δ c * Δ c') := by
        apply Finset.sum_congr rfl; intro k _
        rw [sq, Finset.sum_mul]
        apply Finset.sum_congr rfl; intro c _
        rw [Finset.mul_sum]; apply Finset.sum_congr rfl; intro c' _; ring
    _ = ∑ c : Fin d, ∑ k : Fin d', ∑ c' : Fin d, (A k c * A k c') * (Δ c * Δ c') := Finset.sum_comm
    _ = ∑ c : Fin d, ∑ c' : Fin d, ∑ k : Fin d', (A k c * A k c') * (Δ c * Δ c') := by
        apply Finset.sum_congr rfl; intro c _; exact Finset.sum_comm
    _ = ∑ c : Fin d, ∑ c' : Fin d, (∑ k : Fin d', A k c * A k c') * (Δ c * Δ c') := by
        apply Finset.sum_congr rfl; intro c _
        apply Finset.sum_congr rfl; intro c' _; rw [← Finset.sum_mul]
    _ = ∑ c : Fin d, ∑ c' : Fin d, (if c = c' then (1 : ℝ) else 0) * (Δ c * Δ c') := by
        apply Finset.sum_congr rfl; intro c _
        apply Finset.sum_congr rfl; intro c' _; rw [hIso c c']
    _ = ∑ c : Fin d, Δ c ^ 2 := by
        apply Finset.sum_congr rfl; intro c _
        have h1 : ∀ c' : Fin d,
            (if c = c' then (1 : ℝ) else 0) * (Δ c * Δ c') =
            if c' = c then Δ c ^ 2 else 0 := by
          intro c'; by_cases h : c = c'
          · subst h; simp [sq]
          · have h' : c' ≠ c := Ne.symm h; simp [h, h']
        simp_rw [h1]; simp

/-- **Theorem 1.14 (Connelly's 1982 Global Superstability Theorem in ALL Dimensions):**
Let `(p, E, ω)` be a `d`-dimensional tensegrity satisfying:
1. Self-stress equilibrium (`Ω p = 0`),
2. Positive-semidefinite stress matrix via `LDLTCert` (`Ω ⪰ 0`),
3. Exact affine kernel via `AffineKernelCert` (`rank(Ω) = n - d - 1`), and
4. Edge directions do not lie on a conic at infinity (`NoConicAtInfinityCert`).
Then EVERY unilateral-admissible configuration `q` in ANY ambient dimension `d'` is strictly
congruent to `p` (`∀ i j, ‖q_i - q_j‖² = ‖p_i - p_j‖²`)! -/
theorem connelly_superstability_strict_global_minimum {n d m r d' : Nat} (T : Tensegrity n d m)
    (hEq : SelfStressed T)
    (ldlt : LDLTCert n r (stressMatrix T))
    (kcert : AffineKernelCert n d r T.pos ldlt.factors)
    (ccert : NoConicAtInfinityCert n d m T)
    {q : Fin n → Fin d' → ℝ} (hAdm : AdmissibleConfig T q) :
    IsCongruent T.pos q := by
  obtain ⟨⟨A, t, hAff⟩, hLen⟩ := connelly_affine_rigidity T hEq ldlt kcert hAdm
  have hEdges : ∀ e : Fin m,
      ∑ k : Fin d', (∑ c : Fin d, A k c * (T.pos (T.nodeA e) c - T.pos (T.nodeB e) c)) ^ 2 =
      distSq (T.pos (T.nodeA e)) (T.pos (T.nodeB e)) := by
    intro e
    have hqdiff : ∀ k : Fin d',
        q (T.nodeA e) k - q (T.nodeB e) k =
        ∑ c : Fin d, A k c * (T.pos (T.nodeA e) c - T.pos (T.nodeB e) c) := by
      intro k
      rw [hAff (T.nodeA e) k, hAff (T.nodeB e) k, add_sub_add_right_eq_sub, ← Finset.sum_sub_distrib]
      apply Finset.sum_congr rfl; intro c _; ring
    calc ∑ k : Fin d', (∑ c : Fin d, A k c * (T.pos (T.nodeA e) c - T.pos (T.nodeB e) c)) ^ 2
        = ∑ k : Fin d', (q (T.nodeA e) k - q (T.nodeB e) k) ^ 2 := by
          apply Finset.sum_congr rfl; intro k _; rw [hqdiff k]
      _ = distSq (q (T.nodeA e)) (q (T.nodeB e)) := rfl
      _ = distSq (T.pos (T.nodeA e)) (T.pos (T.nodeB e)) := hLen e
  have hIso := no_conic_at_infinity_implies_isometry T ccert A hEdges
  exact affine_isometry_isCongruent T.pos q A t hAff hIso

/-! ### 6. Unilateral Elastic Cable-Strut Energy Global Minimality (Connelly–Whiteley) -/

/-- Unilateral tension-only cable strain energy `½ k (max(0, L - L₀))²`. -/
def cableEnergy (k L0 L : ℝ) : ℝ :=
  (1 / 2) * k * (max 0 (L - L0)) ^ 2

/-- Unilateral compression-only strut strain energy `½ k (max(0, L₀ - L))²`. -/
def strutEnergy (k L0 L : ℝ) : ℝ :=
  (1 / 2) * k * (max 0 (L0 - L)) ^ 2

/-- **Theorem 1.15 (`unilateral_cable_energy_subgradient`):**
For ANY prestressed unilateral cable (`k > 0`, `0 < L₀ < L_e`, force density `ω = k(L_e - L₀)/L_e > 0`)
and ANY deformed length `L ≥ 0` (including the SLACK regime `0 ≤ L ≤ L₀`!), the exact global
quadratic-in-`L²` subgradient inequality holds with strict uniqueness at `L = L_e`:
  `cableEnergy k L₀ L - cableEnergy k L₀ L_e ≥ (ω / 2) (L² - L_e²)`,
and equality holds iff `L = L_e`. -/
theorem unilateral_cable_energy_subgradient {k L0 Le L : ℝ}
    (hk : 0 < k) (hL0 : 0 < L0) (hLe : L0 < Le) (hL : 0 ≤ L) :
    let ω := k * (Le - L0) / Le
    (ω / 2) * (L ^ 2 - Le ^ 2) ≤ cableEnergy k L0 L - cableEnergy k L0 Le ∧
    (cableEnergy k L0 L - cableEnergy k L0 Le = (ω / 2) * (L ^ 2 - Le ^ 2) ↔ L = Le) := by
  intro ω
  have hLe_pos : 0 < Le := lt_trans hL0 hLe
  have hLe_ne : Le ≠ 0 := ne_of_gt hLe_pos
  have hmax_e : max 0 (Le - L0) = Le - L0 := max_eq_right (by linarith)
  by_cases htaut : L0 ≤ L
  · have hmax_L : max 0 (L - L0) = L - L0 := max_eq_right (by linarith)
    have hid : cableEnergy k L0 L - cableEnergy k L0 Le - (ω / 2) * (L ^ 2 - Le ^ 2) =
        (k * L0 / (2 * Le)) * (L - Le) ^ 2 := by
      unfold cableEnergy; rw [hmax_L, hmax_e]; dsimp only [ω]; field_simp [hLe_ne]; ring
    have hcoeff : 0 < k * L0 / (2 * Le) := by positivity
    constructor
    · have : 0 ≤ (k * L0 / (2 * Le)) * (L - Le) ^ 2 := mul_nonneg (le_of_lt hcoeff) (sq_nonneg _)
      linarith
    · constructor
      · intro heq
        have hsq : (k * L0 / (2 * Le)) * (L - Le) ^ 2 = 0 := by linarith
        rcases mul_eq_zero.mp hsq with h1 | h2
        · exact absurd h1 (ne_of_gt hcoeff)
        · linarith [sq_eq_zero_iff.mp h2]
      · intro rfl; linarith
  · push Not at htaut
    have hmax_L : max 0 (L - L0) = 0 := max_eq_left (by linarith)
    have hid : cableEnergy k L0 L - cableEnergy k L0 Le - (ω / 2) * (L ^ 2 - Le ^ 2) =
        (k * (Le - L0) / (2 * Le)) * (Le * L0 - L ^ 2) := by
      unfold cableEnergy; rw [hmax_L, hmax_e]; dsimp only [ω]; field_simp [hLe_ne]; ring
    have hcoeff : 0 < k * (Le - L0) / (2 * Le) := div_pos (mul_pos hk (by linarith)) (by linarith)
    have hgap : 0 < Le * L0 - L ^ 2 := by
      have hL2 : L ^ 2 < L0 ^ 2 := by nlinarith
      have h0e : L0 ^ 2 < Le * L0 := by nlinarith
      linarith
    have hstrict : 0 < cableEnergy k L0 L - cableEnergy k L0 Le - (ω / 2) * (L ^ 2 - Le ^ 2) := by
      rw [hid]; exact mul_pos hcoeff hgap
    constructor
    · linarith
    · constructor
      · intro heq; linarith
      · intro heq; linarith

/-- **Theorem 1.16 (`unilateral_strut_energy_subgradient`):**
For ANY compressed unilateral strut (`k > 0`, `0 < L_e < L₀`, force density `ω = k(L_e - L₀)/L_e < 0`)
and ANY deformed length `L ≥ 0` (including the separated regime `L ≥ L₀`!), the exact global
subgradient inequality holds with strict uniqueness at `L = L_e`. -/
theorem unilateral_strut_energy_subgradient {k L0 Le L : ℝ}
    (hk : 0 < k) (hLe_pos : 0 < Le) (hLe : Le < L0) (hL : 0 ≤ L) :
    let ω := k * (Le - L0) / Le
    (ω / 2) * (L ^ 2 - Le ^ 2) ≤ strutEnergy k L0 L - strutEnergy k L0 Le ∧
    (strutEnergy k L0 L - strutEnergy k L0 Le = (ω / 2) * (L ^ 2 - Le ^ 2) ↔ L = Le) := by
  intro ω
  have hLe_ne : Le ≠ 0 := ne_of_gt hLe_pos
  have hL0_pos : 0 < L0 := lt_trans hLe_pos hLe
  have hmax_e : max 0 (L0 - Le) = L0 - Le := max_eq_right (by linarith)
  by_cases hcomp : L ≤ L0
  · have hmax_L : max 0 (L0 - L) = L0 - L := max_eq_right (by linarith)
    have hid : strutEnergy k L0 L - strutEnergy k L0 Le - (ω / 2) * (L ^ 2 - Le ^ 2) =
        (k * L0 / (2 * Le)) * (L - Le) ^ 2 := by
      unfold strutEnergy; rw [hmax_L, hmax_e]; dsimp only [ω]; field_simp [hLe_ne]; ring
    have hcoeff : 0 < k * L0 / (2 * Le) := by positivity
    constructor
    · have : 0 ≤ (k * L0 / (2 * Le)) * (L - Le) ^ 2 := mul_nonneg (le_of_lt hcoeff) (sq_nonneg _)
      linarith
    · constructor
      · intro heq
        have hsq : (k * L0 / (2 * Le)) * (L - Le) ^ 2 = 0 := by linarith
        rcases mul_eq_zero.mp hsq with h1 | h2
        · exact absurd h1 (ne_of_gt hcoeff)
        · linarith [sq_eq_zero_iff.mp h2]
      · intro rfl; linarith
  · push Not at hcomp
    have hmax_L : max 0 (L0 - L) = 0 := max_eq_left (by linarith)
    have hid : strutEnergy k L0 L - strutEnergy k L0 Le - (ω / 2) * (L ^ 2 - Le ^ 2) =
        (k * (L0 - Le) / (2 * Le)) * (L ^ 2 - Le * L0) := by
      unfold strutEnergy; rw [hmax_L, hmax_e]; dsimp only [ω]; field_simp [hLe_ne]; ring
    have hcoeff : 0 < k * (L0 - Le) / (2 * Le) := div_pos (mul_pos hk (by linarith)) (by linarith)
    have hgap : 0 < L ^ 2 - Le * L0 := by
      have hL2 : L0 ^ 2 < L ^ 2 := by nlinarith
      have h0e : Le * L0 < L0 ^ 2 := by nlinarith
      linarith
    have hstrict : 0 < strutEnergy k L0 L - strutEnergy k L0 Le - (ω / 2) * (L ^ 2 - Le ^ 2) := by
      rw [hid]; exact mul_pos hcoeff hgap
    constructor
    · linarith
    · constructor
      · intro heq; linarith
      · intro heq; linarith

/-- Total unilateral elastic strain energy of a prestressed tensegrity at configuration `q`
in ANY ambient dimension `d'`, with member stiffnesses `k_e > 0` and rest lengths `L0_e > 0`. -/
def totalUnilateralEnergy {n d m d' : Nat} (T : Tensegrity n d m)
    (k L0 : Fin m → ℝ) (q : Fin n → Fin d' → ℝ) : ℝ :=
  ∑ e : Fin m,
    if T.isCable e = true then
      cableEnergy (k e) (L0 e) (distReal (q (T.nodeA e)) (q (T.nodeB e)))
    else
      strutEnergy (k e) (L0 e) (distReal (q (T.nodeA e)) (q (T.nodeB e)))

/-- **Theorem 1.17 (Connelly–Whiteley Global Elastic Superstability with Unilateral Slackening):**
For ANY unilateral elastic tensegrity whose prestress force densities `ω_e = k_e (L_e - L0_e) / L_e`
satisfy `SelfStressed`, `LDLTCert`, `AffineKernelCert`, and `NoConicAtInfinityCert`:
1. `totalUnilateralEnergy T k L0 T.pos ≤ totalUnilateralEnergy T k L0 q` for EVERY configuration
   `q ∈ (ℝ^{d'})^n` in EVERY dimension `d'` (even with arbitrary cable slackening!); AND
2. Equality `U(q) = U(p)` holds **if and only if** `q` is strictly congruent to `p`! -/
theorem unilateral_elastic_tensegrity_strict_global_minimum {n d m r d' : Nat}
    (T : Tensegrity n d m) (k L0 : Fin m → ℝ)
    (hk : ∀ e, 0 < k e)
    (hL0_pos : ∀ e, 0 < L0 e)
    (hLe_pos : ∀ e, 0 < distReal (T.pos (T.nodeA e)) (T.pos (T.nodeB e)))
    (hCable : ∀ e, T.isCable e = true → L0 e < distReal (T.pos (T.nodeA e)) (T.pos (T.nodeB e)))
    (hStrut : ∀ e, T.isCable e = false → distReal (T.pos (T.nodeA e)) (T.pos (T.nodeB e)) < L0 e)
    (hOmega : ∀ e, T.omega e =
      k e * (distReal (T.pos (T.nodeA e)) (T.pos (T.nodeB e)) - L0 e) /
        distReal (T.pos (T.nodeA e)) (T.pos (T.nodeB e)))
    (hEq : SelfStressed T)
    (ldlt : LDLTCert n r (stressMatrix T))
    (kcert : AffineKernelCert n d r T.pos ldlt.factors)
    (ccert : NoConicAtInfinityCert n d m T)
    (q : Fin n → Fin d' → ℝ) :
    totalUnilateralEnergy T k L0 T.pos ≤ totalUnilateralEnergy T k L0 q ∧
    (totalUnilateralEnergy T k L0 q = totalUnilateralEnergy T k L0 T.pos → IsCongruent T.pos q) := by
  have hPSD := (ldlt_cert_implies_psd ldlt).1
  let termDiff : Fin m → ℝ := fun e =>
    (if T.isCable e = true then
      cableEnergy (k e) (L0 e) (distReal (q (T.nodeA e)) (q (T.nodeB e))) -
      cableEnergy (k e) (L0 e) (distReal (T.pos (T.nodeA e)) (T.pos (T.nodeB e)))
    else
      strutEnergy (k e) (L0 e) (distReal (q (T.nodeA e)) (q (T.nodeB e))) -
      strutEnergy (k e) (L0 e) (distReal (T.pos (T.nodeA e)) (T.pos (T.nodeB e)))) -
    (T.omega e / 2) * (distSq (q (T.nodeA e)) (q (T.nodeB e)) -
      distSq (T.pos (T.nodeA e)) (T.pos (T.nodeB e)))
  have hterm_nn : ∀ e : Fin m, 0 ≤ termDiff e := by
    intro e
    have hqL : 0 ≤ distReal (q (T.nodeA e)) (q (T.nodeB e)) := Real.sqrt_nonneg _
    have hsq_q : distReal (q (T.nodeA e)) (q (T.nodeB e)) ^ 2 = distSq (q (T.nodeA e)) (q (T.nodeB e)) := by
      rw [sq, distReal_mul_self]
    have hsq_p : distReal (T.pos (T.nodeA e)) (T.pos (T.nodeB e)) ^ 2 =
        distSq (T.pos (T.nodeA e)) (T.pos (T.nodeB e)) := by
      rw [sq, distReal_mul_self]
    dsimp only [termDiff]
    rw [← hsq_q, ← hsq_p, hOmega e]
    cases hc : T.isCable e
    · simp only [Bool.false_eq_true, ↓reduceIte]
      have h := (unilateral_strut_energy_subgradient (hk e) (hLe_pos e) (hStrut e hc) hqL).1
      linarith
    · simp only [↓reduceIte]
      have h := (unilateral_cable_energy_subgradient (hk e) (hL0_pos e) (hCable e hc) hqL).1
      linarith
  have hUdiff : totalUnilateralEnergy T k L0 q - totalUnilateralEnergy T k L0 T.pos =
      (∑ e : Fin m, termDiff e) +
      (1 / 2) * (∑ e : Fin m, T.omega e * distSq (q (T.nodeA e)) (q (T.nodeB e))) := by
    unfold totalUnilateralEnergy
    have hp0 := self_stress_zero_energy T hEq
    have h1 : (∑ e : Fin m,
        (if T.isCable e = true then
          cableEnergy (k e) (L0 e) (distReal (q (T.nodeA e)) (q (T.nodeB e)))
        else
          strutEnergy (k e) (L0 e) (distReal (q (T.nodeA e)) (q (T.nodeB e))))) -
      (∑ e : Fin m,
        (if T.isCable e = true then
          cableEnergy (k e) (L0 e) (distReal (T.pos (T.nodeA e)) (T.pos (T.nodeB e)))
        else
          strutEnergy (k e) (L0 e) (distReal (T.pos (T.nodeA e)) (T.pos (T.nodeB e))))) =
      (∑ e : Fin m, termDiff e) +
      (1 / 2) * ((∑ e : Fin m, T.omega e * distSq (q (T.nodeA e)) (q (T.nodeB e))) -
                 (∑ e : Fin m, T.omega e * distSq (T.pos (T.nodeA e)) (T.pos (T.nodeB e)))) := by
      rw [← Finset.sum_sub_distrib, ← Finset.sum_sub_distrib, Finset.mul_sum, ← Finset.sum_add_distrib]
      apply Finset.sum_congr rfl; intro e _
      dsimp only [termDiff]
      cases T.isCable e <;> simp <;> ring
    rw [h1, hp0, sub_zero]
  have hQnn := connelly_global_energy_nonneg T hPSD q
  have hSnn : 0 ≤ ∑ e : Fin m, termDiff e := Finset.sum_nonneg (fun e _ => hterm_nn e)
  constructor
  · linarith
  · intro hUeq
    have hS0 : ∑ e : Fin m, termDiff e = 0 := by linarith
    have hQ0 : ∑ e : Fin m, T.omega e * distSq (q (T.nodeA e)) (q (T.nodeB e)) = 0 := by linarith
    have hLen : ∀ e : Fin m,
        distSq (q (T.nodeA e)) (q (T.nodeB e)) = distSq (T.pos (T.nodeA e)) (T.pos (T.nodeB e)) := by
      intro e
      have he0 := (Finset.sum_eq_zero_iff_of_nonneg (fun e' _ => hterm_nn e')).mp hS0 e (Finset.mem_univ e)
      have hqL : 0 ≤ distReal (q (T.nodeA e)) (q (T.nodeB e)) := Real.sqrt_nonneg _
      have hsq_q : distReal (q (T.nodeA e)) (q (T.nodeB e)) ^ 2 = distSq (q (T.nodeA e)) (q (T.nodeB e)) := by
        rw [sq, distReal_mul_self]
      have hsq_p : distReal (T.pos (T.nodeA e)) (T.pos (T.nodeB e)) ^ 2 =
          distSq (T.pos (T.nodeA e)) (T.pos (T.nodeB e)) := by
        rw [sq, distReal_mul_self]
      dsimp only [termDiff] at he0
      rw [← hsq_q, ← hsq_p, hOmega e] at he0
      have hL_eq : distReal (q (T.nodeA e)) (q (T.nodeB e)) =
          distReal (T.pos (T.nodeA e)) (T.pos (T.nodeB e)) := by
        cases hc : T.isCable e
        · simp only [hc, Bool.false_eq_true, ↓reduceIte] at he0
          exact (unilateral_strut_energy_subgradient (hk e) (hLe_pos e) (hStrut e hc) hqL).2.mp (by linarith)
        · simp only [hc, ↓reduceIte] at he0
          exact (unilateral_cable_energy_subgradient (hk e) (hL0_pos e) (hCable e hc) hqL).2.mp (by linarith)
      rw [← hsq_q, ← hsq_p, hL_eq]
    have hAdm : AdmissibleConfig T q :=
      ⟨fun e _ => le_of_eq (hLen e), fun e _ => le_of_eq (hLen e).symm⟩
    exact connelly_superstability_strict_global_minimum T hEq ldlt kcert ccert hAdm

/-! ### 7. Dirichlet-Anchored Prestressed Cable-Nets & Anchored Tensegrities -/

/-- Exact positive-definiteness certificate on the free nodes (`isFixed i = false`) of a
Dirichlet-anchored tensegrity / cable-net: `Ω_{ij} = ∑_{k=0}^{r-1} d_k V_{k,i} V_{k,j}`
on all free-node pairs `(i, j)` with `d_k > 0`, AND `W V = I` on all free nodes (so any vector
vanishing on anchored nodes with `V δ = 0` must vanish identically!). -/
structure AnchoredPDCert (n d m r : Nat) (T : Tensegrity n d m) (isFixed : Fin n → Bool) where
  pivots : Fin r → ℝ
  factors : Fin r → Fin n → ℝ
  W : Fin n → Fin r → ℝ
  pivots_pos : ∀ k : Fin r, 0 < pivots k
  factor_eq_free : ∀ i j : Fin n, isFixed i = false → isFixed j = false →
    stressMatrix T i j = ∑ k : Fin r, pivots k * factors k i * factors k j
  inv_free : ∀ i j : Fin n, isFixed i = false → isFixed j = false →
    (∑ k : Fin r, W i k * factors k j) = if i = j then 1 else 0

/-- **Theorem 1.18 (`anchored_tensegrity_global_uniqueness`):**
For ANY Dirichlet-anchored tensegrity or prestressed cable-net (`isFixed i = true` denotes pinned
boundary anchor nodes where `q_i = p_i`) satisfying free-node equilibrium
`(Ω p)_i = 0` (`∀ i` with `isFixed i = false`) and `AnchoredPDCert` (`Ω_{FF} ≻ 0`),
EVERY admissible configuration `q` anchored at `q_i = p_i` (`isFixed i = true`) is IDENTICALLY
EQUAL to `p` (`∀ i c, q i c = p i c`) — strict global uniqueness with zero rigid modes! -/
theorem anchored_tensegrity_global_uniqueness {n d m r : Nat} (T : Tensegrity n d m)
    (isFixed : Fin n → Bool)
    (hEqFree : ∀ (i : Fin n) (c : Fin d), isFixed i = false → nodalForce T i c = 0)
    (acert : AnchoredPDCert n d m r T isFixed)
    {q : Fin n → Fin d → ℝ}
    (hAnchor : ∀ i : Fin n, isFixed i = true → ∀ c : Fin d, q i c = T.pos i c)
    (hAdm : AdmissibleConfig T q) :
    ∀ (i : Fin n) (c : Fin d), q i c = T.pos i c := by
  let δ : Fin n → Fin d → ℝ := fun i c => q i c - T.pos i c
  have hδ_fix : ∀ i c, isFixed i = true → δ i c = 0 := fun i c hf => by
    dsimp only [δ]; rw [hAnchor i hf c, sub_self]
  -- Exact quadratic expansion: ∑_e ω_e (‖q_a - q_b‖² - ‖p_a - p_b‖²) = 2 ∑_i ⟨(Ω p)_i, δ_i⟩ + ∑_{i,j} Ω_{ij} ⟨δ_i, δ_j⟩
  have hexpand : ∀ c : Fin d,
      quadForm (stressMatrix T) (fun i => q i c) - quadForm (stressMatrix T) (fun i => T.pos i c) =
      quadForm (stressMatrix T) (fun i => δ i c) := by
    intro c
    have hsplit : quadForm (stressMatrix T) (fun i => q i c) -
        quadForm (stressMatrix T) (fun i => T.pos i c) =
        2 * (∑ i : Fin n, δ i c * matVec (stressMatrix T) (fun j => T.pos j c) i) +
        quadForm (stressMatrix T) (fun i => δ i c) := by
      unfold quadForm matVec
      have hq : ∀ i : Fin n, q i c = T.pos i c + δ i c := fun i => by dsimp only [δ]; ring
      simp_rw [hq]
      have hcross : ∑ i : Fin n, ∑ j : Fin n, stressMatrix T i j * T.pos i c * δ j c =
          ∑ i : Fin n, ∑ j : Fin n, stressMatrix T i j * δ i c * T.pos j c := by
        rw [Finset.sum_comm]
        apply Finset.sum_congr rfl; intro i _
        apply Finset.sum_congr rfl; intro j _
        rw [stressMatrix_symm T j i]; ring
      have hlin : ∑ i : Fin n, δ i c * ∑ j : Fin n, stressMatrix T i j * T.pos j c =
          ∑ i : Fin n, ∑ j : Fin n, stressMatrix T i j * δ i c * T.pos j c := by
        apply Finset.sum_congr rfl; intro i _
        rw [Finset.mul_sum]; apply Finset.sum_congr rfl; intro j _; ring
      rw [hlin]
      have hexp : ∑ i : Fin n, ∑ j : Fin n, stressMatrix T i j * (T.pos i c + δ i c) * (T.pos j c + δ j c) =
          (∑ i : Fin n, ∑ j : Fin n, stressMatrix T i j * T.pos i c * T.pos j c) +
          (∑ i : Fin n, ∑ j : Fin n, stressMatrix T i j * T.pos i c * δ j c) +
          (∑ i : Fin n, ∑ j : Fin n, stressMatrix T i j * δ i c * T.pos j c) +
          (∑ i : Fin n, ∑ j : Fin n, stressMatrix T i j * δ i c * δ j c) := by
        simp_rw [← Finset.sum_add_distrib]
        apply Finset.sum_congr rfl; intro i _
        apply Finset.sum_congr rfl; intro j _; ring
      rw [hexp, hcross]; ring
    have hlin0 : ∑ i : Fin n, δ i c * matVec (stressMatrix T) (fun j => T.pos j c) i = 0 := by
      apply Finset.sum_eq_zero; intro i _
      cases hf : isFixed i
      · have h1 : matVec (stressMatrix T) (fun j => T.pos j c) i = nodalForce T i c := by
          rw [matVec_stressMatrix_eq]; rfl
        rw [h1, hEqFree i c hf, mul_zero]
      · rw [hδ_fix i c hf, zero_mul]
    rw [hsplit, hlin0, mul_zero, zero_add]
  -- Evaluate quadForm on δ using AnchoredPDCert (since δ vanishes on fixed nodes!)
  have hQδ : ∀ c : Fin d,
      quadForm (stressMatrix T) (fun i => δ i c) =
      ∑ k : Fin r, acert.pivots k *
        (∑ i : Fin n, (if isFixed i = false then acert.factors k i * δ i c else 0)) ^ 2 := by
    intro c
    unfold quadForm
    have hterm : ∀ i j : Fin n,
        stressMatrix T i j * δ i c * δ j c =
        ∑ k : Fin r, acert.pivots k *
          (if isFixed i = false then acert.factors k i * δ i c else 0) *
          (if isFixed j = false then acert.factors k j * δ j c else 0) := by
      intro i j
      cases hi : isFixed i <;> cases hj : isFixed j
      · simp only [↓reduceIte]
        rw [acert.factor_eq_free i j hi hj, Finset.sum_mul, Finset.sum_mul]
        apply Finset.sum_congr rfl; intro k _; ring
      · simp only [hδ_fix j c hj, mul_zero, Bool.true_eq_false, ↓reduceIte, Finset.sum_const_zero]
      · simp only [hδ_fix i c hi, mul_zero, zero_mul, Bool.true_eq_false, ↓reduceIte, Finset.sum_const_zero]
      · simp only [hδ_fix i c hi, mul_zero, zero_mul, Bool.true_eq_false, ↓reduceIte, Finset.sum_const_zero]
    simp_rw [hterm]
    calc ∑ i : Fin n, ∑ j : Fin n, ∑ k : Fin r, acert.pivots k *
            (if isFixed i = false then acert.factors k i * δ i c else 0) *
            (if isFixed j = false then acert.factors k j * δ j c else 0)
        = ∑ i : Fin n, ∑ k : Fin r, ∑ j : Fin n, acert.pivots k *
            (if isFixed i = false then acert.factors k i * δ i c else 0) *
            (if isFixed j = false then acert.factors k j * δ j c else 0) := by
          apply Finset.sum_congr rfl; intro i _; exact Finset.sum_comm
      _ = ∑ k : Fin r, ∑ i : Fin n, ∑ j : Fin n, acert.pivots k *
            (if isFixed i = false then acert.factors k i * δ i c else 0) *
            (if isFixed j = false then acert.factors k j * δ j c else 0) := Finset.sum_comm
      _ = ∑ k : Fin r, acert.pivots k *
            (∑ i : Fin n, (if isFixed i = false then acert.factors k i * δ i c else 0)) ^ 2 := by
          apply Finset.sum_congr rfl; intro k _
          have h1 : ∀ i : Fin n,
              (∑ j : Fin n, acert.pivots k *
                (if isFixed i = false then acert.factors k i * δ i c else 0) *
                (if isFixed j = false then acert.factors k j * δ j c else 0)) =
              (acert.pivots k * (if isFixed i = false then acert.factors k i * δ i c else 0)) *
              (∑ j : Fin n, (if isFixed j = false then acert.factors k j * δ j c else 0)) :=
            fun i => (Finset.mul_sum _ _ _).symm
          simp_rw [h1, ← Finset.sum_mul, ← Finset.mul_sum]; ring
  -- Admissibility gives ∑_c quadForm Ω (δ c) ≤ 0
  have hsum_le : (∑ c : Fin d, quadForm (stressMatrix T) (fun i => δ i c)) ≤ 0 := by
    have h1 : ∑ c : Fin d, quadForm (stressMatrix T) (fun i => δ i c) =
        (∑ e : Fin m, T.omega e * distSq (q (T.nodeA e)) (q (T.nodeB e))) -
        (∑ e : Fin m, T.omega e * distSq (T.pos (T.nodeA e)) (T.pos (T.nodeB e))) := by
      simp_rw [← hexpand, Finset.sum_sub_distrib, ← vectorQuadForm_eq_sum_coords,
        stress_matrix_quadratic_form_identity]
    rw [h1, sub_nonpos]
    apply Finset.sum_le_sum; intro e _
    cases hc : T.isCable e
    · have := T.strut_neg e hc; have := hAdm.2 e hc; nlinarith
    · have := T.cable_pos e hc; have := hAdm.1 e hc; nlinarith
  have hQ_nn : ∀ c : Fin d, 0 ≤ quadForm (stressMatrix T) (fun i => δ i c) := by
    intro c; rw [hQδ c]
    exact Finset.sum_nonneg (fun k _ => mul_nonneg (le_of_lt (acert.pivots_pos k)) (sq_nonneg _))
  have hsum_ge : 0 ≤ ∑ c : Fin d, quadForm (stressMatrix T) (fun i => δ i c) :=
    Finset.sum_nonneg (fun c _ => hQ_nn c)
  have hsum_0 : ∑ c : Fin d, quadForm (stressMatrix T) (fun i => δ i c) = 0 := le_antisymm hsum_le hsum_ge
  -- Conclude δ i c = 0 for all i, c
  intro i c
  cases hi : isFixed i
  · have hQc0 : quadForm (stressMatrix T) (fun j => δ j c) = 0 :=
      (Finset.sum_eq_zero_iff_of_nonneg (fun c' _ => hQ_nn c')).mp hsum_0 c (Finset.mem_univ c)
    rw [hQδ c] at hQc0
    have hVk0 : ∀ k : Fin r,
        (∑ j : Fin n, if isFixed j = false then acert.factors k j * δ j c else 0) = 0 := by
      intro k
      have hterm0 := (Finset.sum_eq_zero_iff_of_nonneg
        (fun k' _ => mul_nonneg (le_of_lt (acert.pivots_pos k')) (sq_nonneg _))).mp hQc0 k (Finset.mem_univ k)
      rcases mul_eq_zero.mp hterm0 with hp | hs
      · exact absurd hp (ne_of_gt (acert.pivots_pos k))
      · exact sq_eq_zero_iff.mp hs
    have hδ0 : δ i c = 0 := by
      have hid : δ i c = ∑ j : Fin n,
          (if isFixed j = false then (if i = j then (1 : ℝ) else 0) * δ j c else 0) := by
        rw [Finset.sum_eq_single i]
        · simp [hi]
        · intro j _ hne; have hne' : i ≠ j := Ne.symm hne; simp [hne']
        · intro h; exact absurd (Finset.mem_univ i) h
      rw [hid]
      have hsub : ∀ j : Fin n,
          (if isFixed j = false then (if i = j then (1 : ℝ) else 0) * δ j c else 0) =
          ∑ k : Fin r, acert.W i k * (if isFixed j = false then acert.factors k j * δ j c else 0) := by
        intro j
        cases hj : isFixed j
        · simp only [↓reduceIte]
          rw [← acert.inv_free i j hi hj, Finset.sum_mul]
          apply Finset.sum_congr rfl; intro k _; ring
        · simp
      simp_rw [hsub]
      rw [Finset.sum_comm]
      apply Finset.sum_eq_zero; intro k _
      rw [← Finset.mul_sum, hVk0 k, mul_zero]
    dsimp only [δ] at hδ0
    linarith
  · exact hAnchor i hi c

end TensegrityCables
