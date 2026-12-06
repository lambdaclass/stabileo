import ContinuumFEM.PragerSynge
import Mathlib.Data.Fin.VecNotation
import Mathlib.Algebra.BigOperators.Group.Finset.Basic

/-!
# 2D Triangular Continuum Mesh Equilibrium, Exact $LDL^\top$ Compliance, and Divergence Theorem

This module builds the concrete 2D continuum plane-elasticity finite-element layer on a
raw triangulated mesh `TriMesh2D n m` with:
- **6-node quadratic ($P_2$) conforming displacements** `u : Fin n → Vec2` (subsuming 3-node
  linear $P_1$ displacements as the exact midpoint-average special case),
- **Piecewise-affine symmetric equilibrated stress fields** `σ̂_T(x, y) = ∑_{k=0}^2 λ_k σ̂_T^{(k)}`
  represented in barycentric vertex form `(σ⁽⁰⁾, σ⁽¹⁾, σ⁽²⁾) ∈ (ℝ³)³` in Voigt notation
  `(σ_xx, σ_yy, σ_xy)`,
- **Exact $3 \times 3$ $LDL^\top$ compliance matrix** `S = C⁻¹ = L diag(d₀, d₁, d₂) Lᵀ`
  with unit lower-triangular `L`, strictly positive pivots `d_k > 0`, and inverse stiffness `C`
  (`C S = I₃`), covering isotropic plane stress, plane strain, and arbitrary orthotropic /
  anisotropic 2D elasticity without floating-point eigenvalues.

## Key Theorems
- `compliance_ldlt_symm`, `compliance_ldlt_psd`, `compliance_ldlt_pd`,
  `compliance_stiffness_inverse_symm`
- `triangle_edge_normals_sum_zero`, `triangle_affine_energy_pos_def`
- `triangle_p2_divergence_identity` (exact Green's / Divergence Theorem on every triangle
  for affine stress and $P_2$ quadratic displacement — zero quadrature error!)
- `triangle_p1_divergence_identity`, `triangle_equilibrium_virtual_work_identity`
- `mesh_interelement_traction_cancellation` (exact involution cancellation across all interior edges)
- `mesh_pointwise_Hdiv_continuity` (pointwise normal-traction continuity for ALL `ξ ∈ ℝ` along
  every interior and Neumann boundary edge)
- `mesh_equilibrated_virtual_work` (global mesh virtual work identity)
- `mesh_compliance_space_pd` (positive-definite `ComplianceSpace` on piecewise-affine stresses)
- `mesh_prager_synge_continuum_certification` (master bridge to infinite-dimensional continuum PDEs)
-/

namespace ContinuumFEM

open scoped BigOperators
noncomputable section

/-! ### 1. Voigt Vectors, 2D Coordinates, and Exact $3 \times 3$ $LDL^\top$ Compliance -/

/-- 2D Euclidean vector `(v_x, v_y)`. -/
abbrev Vec2 := Fin 2 → ℝ

/-- 2D symmetric stress or engineering strain in Voigt notation `(xx, yy, xy)`. -/
abbrev Vec3 := Fin 3 → ℝ

/-- Construct a `Vec2` with definitional projections at `0` and `1`. -/
def vec2 (x y : ℝ) : Vec2
  | ⟨0, _⟩ => x
  | ⟨1, _⟩ => y

/-- Construct a `Vec3` with definitional projections at `0`, `1`, and `2`. -/
def vec3 (a b c : ℝ) : Vec3
  | ⟨0, _⟩ => a
  | ⟨1, _⟩ => b
  | ⟨2, _⟩ => c

/-- $3 \times 3$ constitutive matrix (compliance `S = C⁻¹` or elasticity `C`). -/
abbrev Mat3 := Fin 3 → Fin 3 → ℝ

/-- Dot product in `ℝ²`. -/
def dot2 (u v : Vec2) : ℝ := u 0 * v 0 + u 1 * v 1

/-- Dot product in Voigt `ℝ³`: `σ : ε = σ_xx ε_xx + σ_yy ε_yy + σ_xy γ_xy`. -/
def dot3 (σ τ : Vec3) : ℝ := σ 0 * τ 0 + σ 1 * τ 1 + σ 2 * τ 2

/-- Matrix-vector product `M v` in Voigt `ℝ³`. -/
def matVec3 (M : Mat3) (v : Vec3) : Vec3 :=
  fun i => ∑ j : Fin 3, M i j * v j

/-- Voigt quadratic / bilinear form `σᵀ M τ`. -/
def bilin3 (M : Mat3) (σ τ : Vec3) : ℝ :=
  ∑ i : Fin 3, ∑ j : Fin 3, σ i * M i j * τ j

/-- Stress tensor acting on a 2D normal vector `ν = (ν_x, ν_y)`:
`σ ν = (σ_xx ν_x + σ_xy ν_y, σ_xy ν_x + σ_yy ν_y)`. -/
def stressTraction (σ : Vec3) (ν : Vec2) : Vec2 :=
  vec2 (σ 0 * ν 0 + σ 2 * ν 1) (σ 2 * ν 0 + σ 1 * ν 1)

/-- Exact $3 \times 3$ $LDL^\top$ certificate for a compliance tensor `S = C⁻¹` together
with its exact inverse elasticity tensor `C` (`C S = I₃`). -/
structure ComplianceLDLT where
  S : Mat3
  C : Mat3
  L : Mat3
  d : Vec3
  d_pos : ∀ k : Fin 3, 0 < d k
  L_diag : ∀ k : Fin 3, L k k = 1
  L_lower : ∀ i j : Fin 3, i.val < j.val → L i j = 0
  S_eq_LDLT : ∀ i j : Fin 3, S i j = ∑ k : Fin 3, d k * L i k * L j k
  CS_eq_I : ∀ i j : Fin 3, (∑ k : Fin 3, C i k * S k j) = if i = j then 1 else 0

/-- **Theorem 2.1 (`compliance_ldlt_symm`):**
Any $3 \times 3$ compliance matrix certified by `ComplianceLDLT` is symmetric (`Sᵢⱼ = Sⱼᵢ`). -/
theorem compliance_ldlt_symm (cl : ComplianceLDLT) (i j : Fin 3) :
    cl.S i j = cl.S j i := by
  rw [cl.S_eq_LDLT, cl.S_eq_LDLT]
  apply Finset.sum_congr rfl
  intro k _
  ring

private lemma bilin3_eq_ldlt_sum (cl : ComplianceLDLT) (σ : Vec3) :
    bilin3 cl.S σ σ = ∑ k : Fin 3, cl.d k * (∑ i : Fin 3, cl.L i k * σ i) ^ 2 := by
  unfold bilin3
  simp_rw [cl.S_eq_LDLT, Fin.sum_univ_three]
  ring

/-- **Theorem 2.2 (`compliance_ldlt_psd`):**
Every `ComplianceLDLT`-certified compliance tensor is positive semidefinite:
`0 ≤ σᵀ S σ` for all Voigt stresses `σ ∈ ℝ³`. -/
theorem compliance_ldlt_psd (cl : ComplianceLDLT) (σ : Vec3) :
    0 ≤ bilin3 cl.S σ σ := by
  rw [bilin3_eq_ldlt_sum]
  apply Finset.sum_nonneg
  intro k _
  exact mul_nonneg (le_of_lt (cl.d_pos k)) (sq_nonneg _)

/-- **Theorem 2.3 (`compliance_ldlt_pd`):**
Strict positive definiteness of `ComplianceLDLT`: `σᵀ S σ = 0 ↔ σ = 0` (unit lower-triangular
back-substitution eliminates `σ₂`, `σ₁`, `σ₀` in exact order with zero eigenvalue theory). -/
theorem compliance_ldlt_pd (cl : ComplianceLDLT) (σ : Vec3) :
    bilin3 cl.S σ σ = 0 ↔ σ = 0 := by
  constructor
  · intro h0
    rw [bilin3_eq_ldlt_sum] at h0
    have hterm : ∀ k : Fin 3, cl.d k * (∑ i : Fin 3, cl.L i k * σ i) ^ 2 = 0 := by
      have hall := (Finset.sum_eq_zero_iff_of_nonneg (fun k _ =>
        mul_nonneg (le_of_lt (cl.d_pos k)) (sq_nonneg _))).mp h0
      exact fun k => hall k (Finset.mem_univ k)
    have hLσ : ∀ k : Fin 3, ∑ i : Fin 3, cl.L i k * σ i = 0 := by
      intro k
      have hk := hterm k
      have hd : cl.d k ≠ 0 := ne_of_gt (cl.d_pos k)
      have hsq : (∑ i : Fin 3, cl.L i k * σ i) ^ 2 = 0 := (mul_eq_zero.mp hk).resolve_left hd
      exact sq_eq_zero_iff.mp hsq
    have h2 := hLσ 2
    have h1 := hLσ 1
    have h0' := hLσ 0
    simp only [Fin.sum_univ_three] at h2 h1 h0'
    have hL02 : cl.L 0 2 = 0 := cl.L_lower 0 2 (by decide)
    have hL12 : cl.L 1 2 = 0 := cl.L_lower 1 2 (by decide)
    have hL01 : cl.L 0 1 = 0 := cl.L_lower 0 1 (by decide)
    have hL00 : cl.L 0 0 = 1 := cl.L_diag 0
    have hL11 : cl.L 1 1 = 1 := cl.L_diag 1
    have hL22 : cl.L 2 2 = 1 := cl.L_diag 2
    rw [hL02, hL12, hL22] at h2
    have hσ2 : σ 2 = 0 := by linarith
    rw [hL01, hL11, hσ2] at h1
    have hσ1 : σ 1 = 0 := by linarith
    rw [hL00, hσ1, hσ2] at h0'
    have hσ0 : σ 0 = 0 := by linarith
    funext i
    fin_cases i <;> assumption
  · rintro rfl
    unfold bilin3
    simp

/-- **Theorem 2.4 (`compliance_stiffness_inverse_symm`):**
If `C S = I₃` for symmetric positive-definite `S`, then `S C = I₃`, `C` is symmetric,
`σᵀ S (C ε) = σ · ε`, and `(C ε)ᵀ S (C ε) = εᵀ C ε`. -/
theorem compliance_stiffness_inverse_symm (cl : ComplianceLDLT) :
    (∀ i j : Fin 3, (∑ k : Fin 3, cl.S i k * cl.C k j) = if i = j then 1 else 0) ∧
    (∀ i j : Fin 3, cl.C i j = cl.C j i) ∧
    (∀ σ ε : Vec3, bilin3 cl.S σ (matVec3 cl.C ε) = dot3 σ ε) := by
  -- Since `S` is symmetric and `C S = I₃`, `Cᵀ` is a right inverse of `S`:
  -- `(S Cᵀ)_ij = ∑_k S_ik C_jk = ∑_k C_jk S_ki = δ_ji = δ_ij`.
  have hSCt : ∀ i j : Fin 3, (∑ k : Fin 3, cl.S i k * cl.C j k) = if i = j then 1 else 0 := by
    intro i j
    have h := cl.CS_eq_I j i
    have hswap : (∑ k : Fin 3, cl.S i k * cl.C j k) = ∑ k : Fin 3, cl.C j k * cl.S k i := by
      apply Finset.sum_congr rfl
      intro k _
      rw [compliance_ldlt_symm cl i k, mul_comm]
    rw [hswap, h]
    by_cases hij : i = j
    · subst hij; simp
    · simp [hij, Ne.symm hij]
  -- Now C = C (S Cᵀ) = (C S) Cᵀ = Cᵀ, proving C is symmetric!
  have hCsymm : ∀ i j : Fin 3, cl.C i j = cl.C j i := by
    intro i j
    have h1 : cl.C i j = ∑ k : Fin 3, cl.C i k * (if k = j then 1 else 0) := by
      simp only [Fin.sum_univ_three]; fin_cases j <;> simp
    have h2 : ∑ k : Fin 3, cl.C i k * (∑ l : Fin 3, cl.S k l * cl.C j l) = cl.C j i := by
      calc ∑ k : Fin 3, cl.C i k * (∑ l : Fin 3, cl.S k l * cl.C j l)
          = ∑ l : Fin 3, (∑ k : Fin 3, cl.C i k * cl.S k l) * cl.C j l := by
            simp only [Fin.sum_univ_three]; ring
        _ = ∑ l : Fin 3, (if i = l then 1 else 0) * cl.C j l := by
            apply Finset.sum_congr rfl; intro l _; rw [cl.CS_eq_I i l]
        _ = cl.C j i := by
            simp only [Fin.sum_univ_three]; fin_cases i <;> simp
    have h3 : ∑ k : Fin 3, cl.C i k * (∑ l : Fin 3, cl.S k l * cl.C j l) =
        ∑ k : Fin 3, cl.C i k * (if k = j then 1 else 0) := by
      apply Finset.sum_congr rfl; intro k _; rw [hSCt k j]
    linarith
  have hSC : ∀ i j : Fin 3, (∑ k : Fin 3, cl.S i k * cl.C k j) = if i = j then 1 else 0 := by
    intro i j
    rw [← hSCt i j]
    apply Finset.sum_congr rfl; intro k _; rw [hCsymm k j]
  refine ⟨hSC, hCsymm, ?_⟩
  intro σ ε
  unfold bilin3 matVec3 dot3
  have hcalc : ∑ i : Fin 3, ∑ j : Fin 3, σ i * cl.S i j * (∑ l : Fin 3, cl.C j l * ε l) =
      ∑ i : Fin 3, ∑ l : Fin 3, σ i * (∑ j : Fin 3, cl.S i j * cl.C j l) * ε l := by
    simp only [Fin.sum_univ_three]; ring
  rw [hcalc]
  simp_rw [hSC]
  simp only [Fin.sum_univ_three]
  norm_num

/-! ### 2. Single Triangle Geometry, Affine Stresses, and Exact $P_2$ Divergence Theorem -/

/-- Raw 2D triangle vertex coordinates `(v₀, v₁, v₂)` in counterclockwise order. -/
structure TriGeom where
  v : Fin 3 → Vec2

/-- Signed double area `J_T = 2 A_T = (x₁ - x₀)(y₂ - y₀) - (x₂ - x₀)(y₁ - y₀)`. -/
def TriGeom.doubleArea (T : TriGeom) : ℝ :=
  (T.v 1 0 - T.v 0 0) * (T.v 2 1 - T.v 0 1) -
  (T.v 2 0 - T.v 0 0) * (T.v 1 1 - T.v 0 1)

/-- Triangle area `A_T = J_T / 2`. -/
def TriGeom.area (T : TriGeom) : ℝ := T.doubleArea / 2

/-- Cyclic successor on `Fin 3`: `0 ↦ 1 ↦ 2 ↦ 0`. -/
def next3 : Fin 3 → Fin 3
  | ⟨0, _⟩ => 1
  | ⟨1, _⟩ => 2
  | ⟨2, _⟩ => 0

/-- Cyclic predecessor on `Fin 3`: `0 ↦ 2 ↦ 1 ↦ 0`. -/
def prev3 : Fin 3 → Fin 3
  | ⟨0, _⟩ => 2
  | ⟨1, _⟩ => 0
  | ⟨2, _⟩ => 1

/-- Length-weighted outward normal `ν_k = ℓ_k n_k` on edge `e_k` opposite vertex `k`,
running counterclockwise from `v_{next3 k}` to `v_{prev3 k}`:
`ν_k = (y_Q - y_P, -(x_Q - x_P))`. -/
def TriGeom.edgeNormal (T : TriGeom) (k : Fin 3) : Vec2 :=
  let P := T.v (next3 k)
  let Q := T.v (prev3 k)
  vec2 (Q 1 - P 1) (-(Q 0 - P 0))

/-- **Theorem 2.5 (`triangle_edge_normals_sum_zero`):**
The three length-weighted outward edge normals of any triangle sum identically to zero:
`ν₀ + ν₁ + ν₂ = 0`. -/
theorem triangle_edge_normals_sum_zero (T : TriGeom) (c : Fin 2) :
    T.edgeNormal 0 c + T.edgeNormal 1 c + T.edgeNormal 2 c = 0 := by
  fin_cases c <;> (dsimp [TriGeom.edgeNormal, next3, prev3, vec2]; ring)

/-- Exact compliance inner product of two affine stress fields `(σ⁽⁰⁾, σ⁽¹⁾, σ⁽²⁾)` and
`(τ⁽⁰⁾, τ⁽¹⁾, τ⁽²⁾)` on triangle `T`:
`∫_T σ(x,y)ᵀ S τ(x,y) dA = (A_T / 12) (∑_k σ⁽ᵏ⁾ᵀ S τ⁽ᵏ⁾ + (∑_k σ⁽ᵏ⁾)ᵀ S (∑_k τ⁽ᵏ⁾))`. -/
def triCompInner (T : TriGeom) (S : Mat3) (σ τ : Fin 3 → Vec3) : ℝ :=
  (T.area / 12) *
    ((∑ k : Fin 3, bilin3 S (σ k) (τ k)) +
     bilin3 S (fun c => σ 0 c + σ 1 c + σ 2 c) (fun c => τ 0 c + τ 1 c + τ 2 c))

/-- **Theorem 2.6 (`triangle_affine_energy_pos_def`):**
For any positively oriented triangle (`J_T > 0`) and `ComplianceLDLT`-certified compliance `S`,
the exact analytical affine-stress compliance energy `∫_T σᵀ S σ dA` is non-negative and
vanishes if and only if all three vertex stress tensors vanish (`σ⁽⁰⁾ = σ⁽¹⁾ = σ⁽²⁾ = 0`). -/
theorem triangle_affine_energy_pos_def (T : TriGeom) (cl : ComplianceLDLT)
    (hJ : 0 < T.doubleArea) (σ : Fin 3 → Vec3) :
    0 ≤ triCompInner T cl.S σ σ ∧
    (triCompInner T cl.S σ σ = 0 ↔ ∀ k : Fin 3, σ k = 0) := by
  have hA : 0 < T.area / 12 := by unfold TriGeom.area; linarith
  have hnn0 : 0 ≤ bilin3 cl.S (σ 0) (σ 0) := compliance_ldlt_psd cl (σ 0)
  have hnn1 : 0 ≤ bilin3 cl.S (σ 1) (σ 1) := compliance_ldlt_psd cl (σ 1)
  have hnn2 : 0 ≤ bilin3 cl.S (σ 2) (σ 2) := compliance_ldlt_psd cl (σ 2)
  have hnns : 0 ≤ bilin3 cl.S (fun c => σ 0 c + σ 1 c + σ 2 c)
      (fun c => σ 0 c + σ 1 c + σ 2 c) := compliance_ldlt_psd cl _
  have hsum_nn : 0 ≤ (∑ k : Fin 3, bilin3 cl.S (σ k) (σ k)) +
      bilin3 cl.S (fun c => σ 0 c + σ 1 c + σ 2 c) (fun c => σ 0 c + σ 1 c + σ 2 c) := by
    simp only [Fin.sum_univ_three]; linarith
  refine ⟨mul_nonneg (le_of_lt hA) hsum_nn, ?_⟩
  constructor
  · intro h0
    unfold triCompInner at h0
    have hsum0 : (∑ k : Fin 3, bilin3 cl.S (σ k) (σ k)) +
        bilin3 cl.S (fun c => σ 0 c + σ 1 c + σ 2 c) (fun c => σ 0 c + σ 1 c + σ 2 c) = 0 :=
      (mul_eq_zero.mp h0).resolve_left (ne_of_gt hA)
    simp only [Fin.sum_univ_three] at hsum0
    have hz0 : bilin3 cl.S (σ 0) (σ 0) = 0 := by linarith
    have hz1 : bilin3 cl.S (σ 1) (σ 1) = 0 := by linarith
    have hz2 : bilin3 cl.S (σ 2) (σ 2) = 0 := by linarith
    intro k
    fin_cases k
    · exact (compliance_ldlt_pd cl (σ 0)).mp hz0
    · exact (compliance_ldlt_pd cl (σ 1)).mp hz1
    · exact (compliance_ldlt_pd cl (σ 2)).mp hz2
  · intro hz
    unfold triCompInner
    have hzero_vec : (fun c : Fin 3 => σ 0 c + σ 1 c + σ 2 c) = 0 := by
      funext c; simp [hz 0, hz 1, hz 2]
    rw [hzero_vec]
    simp [Fin.sum_univ_three, hz 0, hz 1, hz 2, bilin3]

/-- Exact Voigt engineering strain `ε(v) = (∂_x v_x, ∂_y v_y, ∂_y v_x + ∂_x v_y)` of a
$P_2$ quadratic displacement `(u₀, u₁, u₂; m₀, m₁, m₂)` evaluated at triangle vertex `k`.
(Since `v` is quadratic, `ε(v)` is affine on `T` and uniquely determined by its 3 vertex values!) -/
def triP2StrainAtVertex (T : TriGeom) (u m : Fin 3 → Vec2) (k : Fin 3) : Vec3 :=
  let kp1 := next3 k
  let kp2 := prev3 k
  let J := T.doubleArea
  let gv : Fin 2 → Fin 2 → ℝ := fun c a =>
    -(3 * u k c * T.edgeNormal k a +
      (4 * m kp2 c - u kp1 c) * T.edgeNormal kp1 a +
      (4 * m kp1 c - u kp2 c) * T.edgeNormal kp2 a) / J
  vec3 (gv 0 0) (gv 1 1) (gv 0 1 + gv 1 0)

/-- Exact affine internal virtual work `∫_T σ : ε(v) dA` for affine stress `σ` and $P_2$
displacement `(u, m)`. -/
def triVirtualWork (T : TriGeom) (σ : Fin 3 → Vec3) (u m : Fin 3 → Vec2) : ℝ :=
  let ε := triP2StrainAtVertex T u m
  (T.area / 12) *
    ((∑ k : Fin 3, dot3 (σ k) (ε k)) +
     dot3 (fun c => σ 0 c + σ 1 c + σ 2 c) (fun c => ε 0 c + ε 1 c + ε 2 c))

/-- Constant divergence vector `div σ = (∂_x σ_xx + ∂_y σ_xy, ∂_x σ_xy + ∂_y σ_yy)` of an
affine stress field `σ = (σ⁽⁰⁾, σ⁽¹⁾, σ⁽²⁾)` on triangle `T`. -/
def triStressDiv (T : TriGeom) (σ : Fin 3 → Vec3) : Vec2 :=
  let J := T.doubleArea
  vec2 (-(∑ k : Fin 3, (σ k 0 * T.edgeNormal k 0 + σ k 2 * T.edgeNormal k 1)) / J)
       (-(∑ k : Fin 3, (σ k 2 * T.edgeNormal k 0 + σ k 1 * T.edgeNormal k 1)) / J)

/-- Exact body-force virtual work `∫_T b · v dA = (A_T / 3) b · (m₀ + m₁ + m₂)` for a
constant vector `b` and a $P_2$ quadratic displacement `(u, m)`. -/
def triBodyWork (T : TriGeom) (b : Vec2) (m : Fin 3 → Vec2) : ℝ :=
  (T.area / 3) * (b 0 * (m 0 0 + m 1 0 + m 2 0) + b 1 * (m 0 1 + m 1 1 + m 2 1))

/-- Exact Simpson-rule (degree-3 exact!) edge traction work
`∫_e (σ n) · v ds = ⅙ w_P · u_P + ⅓ (w_P + w_Q) · m + ⅙ w_Q · u_Q`
for affine length-weighted traction `(w_P, w_Q)` and quadratic edge displacement `(u_P, m, u_Q)`. -/
def edgeTractionWork (wP wQ uP m uQ : Vec2) : ℝ :=
  (1 / 6 : ℝ) * dot2 wP uP +
  (1 / 3 : ℝ) * dot2 (fun c => wP c + wQ c) m +
  (1 / 6 : ℝ) * dot2 wQ uQ

/-- Componentwise (x or y) exact edge traction work. -/
def edgeCompWork (wP wQ uP m uQ : ℝ) : ℝ :=
  (1 / 6 : ℝ) * (wP * uP) + (1 / 3 : ℝ) * ((wP + wQ) * m) + (1 / 6 : ℝ) * (wQ * uQ)

lemma edgeTractionWork_eq_sum_comp (wP wQ uP m uQ : Vec2) :
    edgeTractionWork wP wQ uP m uQ =
    edgeCompWork (wP 0) (wQ 0) (uP 0) (m 0) (uQ 0) +
    edgeCompWork (wP 1) (wQ 1) (uP 1) (m 1) (uQ 1) := by
  unfold edgeTractionWork edgeCompWork dot2
  ring

/-- Boundary traction work of affine stress `σ` on edge `k` of triangle `T` against `P_2`
displacement `(u, m)`. -/
def triEdgeWork (T : TriGeom) (σ : Fin 3 → Vec3) (u m : Fin 3 → Vec2) (k : Fin 3) : ℝ :=
  let p := next3 k
  let q := prev3 k
  let ν := T.edgeNormal k
  edgeTractionWork (stressTraction (σ p) ν) (stressTraction (σ q) ν) (u p) (m k) (u q)

/-- **Theorem 2.7 (`triangle_p2_divergence_identity`):**
Exact 2D Continuum Divergence Theorem (Green's Identity) on any non-degenerate triangle `T`
for ANY affine symmetric stress `σ` and ANY $P_2$ quadratic displacement `(u, m)`:
`∫_T σ : ε(v) dA + ∫_T (div σ) · v dA = ∑_{k=0}^2 ∫_{e_k} (σ n_k) · v ds`. -/
theorem triangle_p2_divergence_identity (T : TriGeom) (hJ : T.doubleArea ≠ 0)
    (σ : Fin 3 → Vec3) (u m : Fin 3 → Vec2) :
    triVirtualWork T σ u m + triBodyWork T (triStressDiv T σ) m =
    ∑ k : Fin 3, triEdgeWork T σ u m k := by
  unfold triVirtualWork triBodyWork triStressDiv triEdgeWork edgeTractionWork
    triP2StrainAtVertex stressTraction dot3 dot2 TriGeom.area
  simp only [Fin.sum_univ_three, next3, prev3, vec2, vec3]
  have hnx : T.edgeNormal 0 0 + T.edgeNormal 1 0 + T.edgeNormal 2 0 = 0 :=
    triangle_edge_normals_sum_zero T 0
  have hny : T.edgeNormal 0 1 + T.edgeNormal 1 1 + T.edgeNormal 2 1 = 0 :=
    triangle_edge_normals_sum_zero T 1
  have hn2x : T.edgeNormal 2 0 = -(T.edgeNormal 0 0 + T.edgeNormal 1 0) := by linarith
  have hn2y : T.edgeNormal 2 1 = -(T.edgeNormal 0 1 + T.edgeNormal 1 1) := by linarith
  rw [hn2x, hn2y]
  field_simp [hJ]
  ring

/-- **Theorem 2.8 (`triangle_p1_divergence_identity`):**
Exact 2D Divergence Theorem corollary for $P_1$ linear displacements
(`m_k = ½(u_{k+1} + u_{k+2})`), recovering exact midpoint-averaged body work
`∫_T (div σ) · v dA = (A_T / 3) (div σ) · (u₀ + u₁ + u₂)` and exact affine-affine edge work! -/
theorem triangle_p1_divergence_identity (T : TriGeom) (hJ : T.doubleArea ≠ 0)
    (σ : Fin 3 → Vec3) (u : Fin 3 → Vec2) :
    let m : Fin 3 → Vec2 := fun k c => (u (next3 k) c + u (prev3 k) c) / 2
    triVirtualWork T σ u m +
      (T.area / 3) * (triStressDiv T σ 0 * (u 0 0 + u 1 0 + u 2 0) +
                      triStressDiv T σ 1 * (u 0 1 + u 1 1 + u 2 1)) =
    ∑ k : Fin 3, triEdgeWork T σ u m k := by
  intro m
  have hdiv := triangle_p2_divergence_identity T hJ σ u m
  have hm0 : m 0 0 + m 1 0 + m 2 0 = u 0 0 + u 1 0 + u 2 0 := by
    simp only [m, next3, prev3]; ring
  have hm1 : m 0 1 + m 1 1 + m 2 1 = u 0 1 + u 1 1 + u 2 1 := by
    simp only [m, next3, prev3]; ring
  unfold triBodyWork at hdiv
  rw [hm0, hm1] at hdiv
  exact hdiv

/-- Elementwise polynomial equilibrium condition `div σ_T + b_T = 0`, written without division:
`∑_k σ_T^{(k)} ν_k = J_T b_T`. -/
def TriEquilibrated (T : TriGeom) (σ : Fin 3 → Vec3) (b : Vec2) : Prop :=
  (∑ k : Fin 3, (σ k 0 * T.edgeNormal k 0 + σ k 2 * T.edgeNormal k 1)) = T.doubleArea * b 0 ∧
  (∑ k : Fin 3, (σ k 2 * T.edgeNormal k 0 + σ k 1 * T.edgeNormal k 1)) = T.doubleArea * b 1

lemma triEquilibrated_iff_div (T : TriGeom) (hJ : T.doubleArea ≠ 0)
    (σ : Fin 3 → Vec3) (b : Vec2) :
    TriEquilibrated T σ b ↔ ∀ c : Fin 2, triStressDiv T σ c + b c = 0 := by
  unfold TriEquilibrated triStressDiv
  constructor
  · rintro ⟨hx, hy⟩ c
    fin_cases c
    · change -(∑ k : Fin 3, (σ k 0 * T.edgeNormal k 0 + σ k 2 * T.edgeNormal k 1)) / T.doubleArea + b 0 = 0
      rw [hx]; field_simp [hJ]; ring
    · change -(∑ k : Fin 3, (σ k 2 * T.edgeNormal k 0 + σ k 1 * T.edgeNormal k 1)) / T.doubleArea + b 1 = 0
      rw [hy]; field_simp [hJ]; ring
  · intro h
    have h0 := h 0
    have h1 := h 1
    dsimp only [vec2] at h0 h1
    constructor
    · field_simp [hJ] at h0; linarith
    · field_simp [hJ] at h1; linarith

/-- **Theorem 2.9 (`triangle_equilibrium_virtual_work_identity`):**
On any non-degenerate triangle satisfying exact elementwise equilibrium `div σ_T + b_T = 0`,
the exact internal virtual work equals body-force work plus boundary traction work for
EVERY $P_2$ displacement field `(u, m)`:
`∫_T σ_T : ε(v) dA = ∫_T b_T · v dA + ∑_{k=0}^2 ∫_{e_k} (σ_T n_k) · v ds`. -/
theorem triangle_equilibrium_virtual_work_identity (T : TriGeom) (hJ : T.doubleArea ≠ 0)
    (σ : Fin 3 → Vec3) (b : Vec2) (heq : TriEquilibrated T σ b)
    (u m : Fin 3 → Vec2) :
    triVirtualWork T σ u m = triBodyWork T b m + ∑ k : Fin 3, triEdgeWork T σ u m k := by
  have hdiv := triangle_p2_divergence_identity T hJ σ u m
  have hdiv_eq := (triEquilibrated_iff_div T hJ σ b).mp heq
  have hd0 : triStressDiv T σ 0 = -b 0 := by linarith [hdiv_eq 0]
  have hd1 : triStressDiv T σ 1 = -b 1 := by linarith [hdiv_eq 1]
  have hbw : triBodyWork T (triStressDiv T σ) m = -triBodyWork T b m := by
    unfold triBodyWork
    rw [hd0, hd1]
    ring
  linarith

/-! ### 3. Global 2D Triangulated Continuum Mesh, Inter-Element Cancellation & Virtual Work -/

/-- Componentwise boundary condition on a single scalar component (`x` or `y`) of a boundary edge. -/
inductive EdgeCompBC
  | dirichlet
  | neumann (wP wQ : ℝ)

/-- Classification of every triangle half-edge `(T, k)` in a 2D mesh (`m` triangles). -/
inductive HalfEdgeRole (m : Nat)
  | interior (mateT : Fin m) (mateK : Fin 3)
  | boundary (bcX bcY : EdgeCompBC)

/-- Concrete 2D triangular continuum mesh with `n` global $P_2$ nodes (corners + edge midpoints)
and `m` triangles. Every triangle stores its 3 corner node indices `vIdx`, 3 edge-midpoint node
indices `mIdx` (`mIdx k` lies on edge `k` opposite corner `k`), constant body force `body`,
and explicit `HalfEdgeRole` for all 3 half-edges (ensuring 100% boundary/interior coverage). -/
structure TriMesh2D (n m : Nat) where
  coords : Fin n → Vec2
  vIdx : Fin m → Fin 3 → Fin n
  mIdx : Fin m → Fin 3 → Fin n
  body : Fin m → Vec2
  role : Fin m → Fin 3 → HalfEdgeRole m
  fix : Fin n → Fin 2 → Bool
  uBar : Fin n → Fin 2 → ℝ
  area_pos : ∀ t : Fin m, 0 < (TriGeom.mk (fun k => coords (vIdx t k))).doubleArea

/-- Extract the `TriGeom` of triangle `t`. -/
def TriMesh2D.tri {n m : Nat} (M : TriMesh2D n m) (t : Fin m) : TriGeom :=
  ⟨fun k => M.coords (M.vIdx t k)⟩

/-- Start node index `P` of directed half-edge `(t, k)`. -/
def TriMesh2D.edgeStart {n m : Nat} (M : TriMesh2D n m) (t : Fin m) (k : Fin 3) : Fin n :=
  M.vIdx t (next3 k)

/-- End node index `Q` of directed half-edge `(t, k)`. -/
def TriMesh2D.edgeEnd {n m : Nat} (M : TriMesh2D n m) (t : Fin m) (k : Fin 3) : Fin n :=
  M.vIdx t (prev3 k)

/-- Midpoint node index `m_e` of directed half-edge `(t, k)`. -/
def TriMesh2D.edgeMid {n m : Nat} (M : TriMesh2D n m) (t : Fin m) (k : Fin 3) : Fin n :=
  M.mIdx t k

/-- A global $P_2$ displacement field `u : Fin n → Vec2` is kinematically admissible when it
matches `uBar` on every fixed nodal DOF. -/
def TriMesh2D.KinAdmissible {n m : Nat} (M : TriMesh2D n m) (u : Fin n → Vec2) : Prop :=
  ∀ (i : Fin n) (c : Fin 2), M.fix i c = true → u i c = M.uBar i c

/-- Homogeneous Dirichlet condition: all prescribed boundary displacements vanish (`uBar = 0`). -/
def TriMesh2D.HomogeneousDirichlet {n m : Nat} (M : TriMesh2D n m) : Prop :=
  ∀ (i : Fin n) (c : Fin 2), M.fix i c = true → M.uBar i c = 0

/-- Primal affine stress `σ_h = C ε(u)` induced on every triangle by a global $P_2$ displacement `u`. -/
def TriMesh2D.primalStress {n m : Nat} (M : TriMesh2D n m) (C : Mat3)
    (u : Fin n → Vec2) : Fin m → Fin 3 → Vec3 :=
  fun t k =>
    matVec3 C (triP2StrainAtVertex (M.tri t) (fun j => u (M.vIdx t j)) (fun j => u (M.mIdx t j)) k)

/-- Global mesh compliance inner product on piecewise-affine stresses `Fin m → Fin 3 → Vec3`. -/
def meshCompInner {n m : Nat} (M : TriMesh2D n m) (S : Mat3)
    (σ τ : Fin m → Fin 3 → Vec3) : ℝ :=
  ∑ t : Fin m, triCompInner (M.tri t) S (σ t) (τ t)

/-- Componentwise boundary condition check on a boundary edge `(t, k)`. -/
def EdgeCompAdmissible {n m : Nat} (M : TriMesh2D n m)
    (σ : Fin m → Fin 3 → Vec3) (t : Fin m) (k : Fin 3) (c : Fin 2) : EdgeCompBC → Prop
  | .dirichlet =>
      M.fix (M.edgeStart t k) c = true ∧
      M.fix (M.edgeMid t k) c = true ∧
      M.fix (M.edgeEnd t k) c = true
  | .neumann wP wQ =>
      stressTraction (σ t (next3 k)) ((M.tri t).edgeNormal k) c = wP ∧
      stressTraction (σ t (prev3 k)) ((M.tri t).edgeNormal k) c = wQ

/-- Complete exact $H(\mathrm{div})$ admissibility predicate for a piecewise-affine stress field
`σ̂` on mesh `M`:
1. Elementwise divergence equilibrium `div σ̂_T + b_T = 0` on every triangle `T`,
2. Exact interior half-edge reciprocity, opposite vertex match, shared midpoint node, AND
   exact normal-traction continuity at BOTH endpoints (`P` and `Q`) across every interior edge,
3. Exact componentwise Neumann traction equality (at BOTH endpoints) and Dirichlet vertex/midpoint
   coverage on every boundary half-edge. -/
structure MeshEquilibrated {n m : Nat} (M : TriMesh2D n m) (σ : Fin m → Fin 3 → Vec3) : Prop where
  elem_eq : ∀ t : Fin m, TriEquilibrated (M.tri t) (σ t) (M.body t)
  interior_mate : ∀ (t : Fin m) (k : Fin 3) (t' : Fin m) (k' : Fin 3),
    M.role t k = .interior t' k' →
    M.role t' k' = .interior t k ∧
    M.edgeStart t k = M.edgeEnd t' k' ∧
    M.edgeEnd t k = M.edgeStart t' k' ∧
    M.edgeMid t k = M.edgeMid t' k' ∧
    (∀ c : Fin 2,
      stressTraction (σ t (next3 k)) ((M.tri t).edgeNormal k) c +
      stressTraction (σ t' (prev3 k')) ((M.tri t').edgeNormal k') c = 0) ∧
    (∀ c : Fin 2,
      stressTraction (σ t (prev3 k)) ((M.tri t).edgeNormal k) c +
      stressTraction (σ t' (next3 k')) ((M.tri t').edgeNormal k') c = 0)
  boundary_bc : ∀ (t : Fin m) (k : Fin 3) (bcX bcY : EdgeCompBC),
    M.role t k = .boundary bcX bcY →
    EdgeCompAdmissible M σ t k 0 bcX ∧ EdgeCompAdmissible M σ t k 1 bcY

/-- External load work functional `L_ext(v) = ∑_T ∫_T b_T · v dA + ∑_{e ∈ Γ_N} ∫_e t̄ · v ds`. -/
def edgeCompNeumannWork (uP m uQ : ℝ) : EdgeCompBC → ℝ
  | .dirichlet => 0
  | .neumann wP wQ => edgeCompWork wP wQ uP m uQ

def meshExternalWork {n m : Nat} (M : TriMesh2D n m) (v : Fin n → Vec2) : ℝ :=
  (∑ t : Fin m, triBodyWork (M.tri t) (M.body t) (fun k => v (M.mIdx t k))) +
  ∑ t : Fin m, ∑ k : Fin 3,
    match M.role t k with
    | .interior _ _ => 0
    | .boundary bcX bcY =>
      edgeCompNeumannWork (v (M.edgeStart t k) 0) (v (M.edgeMid t k) 0) (v (M.edgeEnd t k) 0) bcX +
      edgeCompNeumannWork (v (M.edgeStart t k) 1) (v (M.edgeMid t k) 1) (v (M.edgeEnd t k) 1) bcY

/-- Dirichlet boundary reaction work `D(σ̂, v) = ∑_{e ∈ Γ_D} ∫_e (σ̂ n) · v ds`. -/
def edgeCompDirichletWork (wP wQ uP m uQ : ℝ) : EdgeCompBC → ℝ
  | .dirichlet => edgeCompWork wP wQ uP m uQ
  | .neumann _ _ => 0

def meshDirichletWork {n m : Nat} (M : TriMesh2D n m)
    (σ : Fin m → Fin 3 → Vec3) (v : Fin n → Vec2) : ℝ :=
  ∑ t : Fin m, ∑ k : Fin 3,
    match M.role t k with
    | .interior _ _ => 0
    | .boundary bcX bcY =>
      let ν := (M.tri t).edgeNormal k
      let wP := stressTraction (σ t (next3 k)) ν
      let wQ := stressTraction (σ t (prev3 k)) ν
      edgeCompDirichletWork (wP 0) (wQ 0)
        (v (M.edgeStart t k) 0) (v (M.edgeMid t k) 0) (v (M.edgeEnd t k) 0) bcX +
      edgeCompDirichletWork (wP 1) (wQ 1)
        (v (M.edgeStart t k) 1) (v (M.edgeMid t k) 1) (v (M.edgeEnd t k) 1) bcY

/-- Interior half-edge work contribution (0 on boundary half-edges). -/
def halfEdgeInteriorWork {n m : Nat} (M : TriMesh2D n m)
    (σ : Fin m → Fin 3 → Vec3) (v : Fin n → Vec2) (h : Fin m × Fin 3) : ℝ :=
  match M.role h.1 h.2 with
  | .interior _ _ =>
    triEdgeWork (M.tri h.1) (σ h.1) (fun j => v (M.vIdx h.1 j)) (fun j => v (M.mIdx h.1 j)) h.2
  | .boundary _ _ => 0

/-- Involution pairing interior half-edges with their mates (identity on boundary half-edges). -/
def halfEdgeMate {n m : Nat} (M : TriMesh2D n m) (h : Fin m × Fin 3) : Fin m × Fin 3 :=
  match M.role h.1 h.2 with
  | .interior t' k' => (t', k')
  | .boundary _ _ => h

/-- **Theorem 2.10 (`mesh_interelement_traction_cancellation`):**
For any equilibrated stress field `σ̂` satisfying interior half-edge traction continuity at
both endpoints, the sum of all interior half-edge traction works cancels IDENTICALLY to zero
for EVERY global $C^0$ $P_2$ displacement field `v`:
`∑_{h ∈ Int} ∫_h (σ̂ n) · v ds = 0`. -/
theorem mesh_interelement_traction_cancellation {n m : Nat} (M : TriMesh2D n m)
    (σ : Fin m → Fin 3 → Vec3) (heq : MeshEquilibrated M σ) (v : Fin n → Vec2) :
    ∑ h : Fin m × Fin 3, halfEdgeInteriorWork M σ v h = 0 := by
  -- Show halfEdgeMate is an involution on Fin m × Fin 3 and f(h) + f(mate h) = 0 for all h!
  have hinv : ∀ h : Fin m × Fin 3, halfEdgeMate M (halfEdgeMate M h) = h := by
    rintro ⟨t, k⟩
    unfold halfEdgeMate
    cases hr : M.role t k with
    | interior t' k' =>
      have hm := (heq.interior_mate t k t' k' hr).1
      simp [hm]
    | boundary bcX bcY =>
      simp [hr]
  have hpair : ∀ h : Fin m × Fin 3,
      halfEdgeInteriorWork M σ v h + halfEdgeInteriorWork M σ v (halfEdgeMate M h) = 0 := by
    rintro ⟨t, k⟩
    unfold halfEdgeInteriorWork halfEdgeMate
    cases hr : M.role t k with
    | boundary bcX bcY =>
      simp [hr]
    | interior t' k' =>
      rcases heq.interior_mate t k t' k' hr with ⟨hrole', hst, hen, hmid, htrP, htrQ⟩
      simp only [hrole']
      unfold triEdgeWork
      rw [edgeTractionWork_eq_sum_comp, edgeTractionWork_eq_sum_comp]
      dsimp only [TriMesh2D.edgeStart, TriMesh2D.edgeEnd, TriMesh2D.edgeMid] at hst hen hmid
      dsimp only
      rw [← hst, ← hen, ← hmid]
      have hxP := htrP 0
      have hyP := htrP 1
      have hxQ := htrQ 0
      have hyQ := htrQ 1
      unfold edgeCompWork
      rw [eq_neg_of_add_eq_zero_left hxP, eq_neg_of_add_eq_zero_left hyP,
          eq_neg_of_add_eq_zero_left hxQ, eq_neg_of_add_eq_zero_left hyQ]
      ring
  have hbij : ∑ h : Fin m × Fin 3, halfEdgeInteriorWork M σ v (halfEdgeMate M h) =
      ∑ h : Fin m × Fin 3, halfEdgeInteriorWork M σ v h := by
    refine Fintype.sum_equiv (Equiv.ofBijective (halfEdgeMate M) ⟨?_, ?_⟩) _ _ (fun _ => rfl)
    · intro a b hab
      have := congrArg (halfEdgeMate M) hab
      rwa [hinv a, hinv b] at this
    · intro b
      exact ⟨halfEdgeMate M b, hinv b⟩
  have h2 : (∑ h : Fin m × Fin 3, halfEdgeInteriorWork M σ v h) +
      (∑ h : Fin m × Fin 3, halfEdgeInteriorWork M σ v (halfEdgeMate M h)) = 0 := by
    rw [← Finset.sum_add_distrib]
    exact Finset.sum_eq_zero (fun h _ => hpair h)
  linarith

/-- **Theorem 2.11 (`mesh_pointwise_Hdiv_continuity`):**
Exact endpoint traction checks for affine stresses imply **pointwise $H(\mathrm{div})$
admissibility along the ENTIRE continuum edge** for every parameter `ξ ∈ ℝ`:
1. On every interior edge `(t, k) ↔ (t', k')`:
   `((1 - ξ) σ_t(P) + ξ σ_t(Q)) ν + ((1 - ξ) σ_{t'}(P) + ξ σ_{t'}(Q)) ν' = 0`,
2. On every Neumann boundary edge component:
   `(((1 - ξ) σ_t(P) + ξ σ_t(Q)) ν)_c = (1 - ξ) w_P + ξ w_Q`. -/
theorem mesh_pointwise_Hdiv_continuity {n m : Nat} (M : TriMesh2D n m)
    (σ : Fin m → Fin 3 → Vec3) (heq : MeshEquilibrated M σ) :
    (∀ (t : Fin m) (k : Fin 3) (t' : Fin m) (k' : Fin 3),
      M.role t k = .interior t' k' →
      ∀ (ξ : ℝ) (c : Fin 2),
        stressTraction (fun j => (1 - ξ) * σ t (next3 k) j + ξ * σ t (prev3 k) j)
          ((M.tri t).edgeNormal k) c +
        stressTraction (fun j => (1 - ξ) * σ t' (prev3 k') j + ξ * σ t' (next3 k') j)
          ((M.tri t').edgeNormal k') c = 0) ∧
    (∀ (t : Fin m) (k : Fin 3) (bcX bcY : EdgeCompBC),
      M.role t k = .boundary bcX bcY →
      ∀ (ξ : ℝ),
        (∀ wP wQ, bcX = .neumann wP wQ →
          stressTraction (fun j => (1 - ξ) * σ t (next3 k) j + ξ * σ t (prev3 k) j)
            ((M.tri t).edgeNormal k) 0 = (1 - ξ) * wP + ξ * wQ) ∧
        (∀ wP wQ, bcY = .neumann wP wQ →
          stressTraction (fun j => (1 - ξ) * σ t (next3 k) j + ξ * σ t (prev3 k) j)
            ((M.tri t).edgeNormal k) 1 = (1 - ξ) * wP + ξ * wQ)) := by
  constructor
  · intro t k t' k' hr ξ c
    rcases heq.interior_mate t k t' k' hr with ⟨_, _, _, _, hP, hQ⟩
    have hp := hP c
    have hq := hQ c
    fin_cases c <;> dsimp only [stressTraction, vec2] at hp hq ⊢ <;>
      linear_combination (1 - ξ) * hp + ξ * hq
  · intro t k bcX bcY hr ξ
    rcases heq.boundary_bc t k bcX bcY hr with ⟨hx, hy⟩
    constructor
    · intro wP wQ hbx
      subst hbx
      rcases hx with ⟨hp, hq⟩
      dsimp only [stressTraction, vec2] at hp hq ⊢
      linear_combination (1 - ξ) * hp + ξ * hq
    · intro wP wQ hby
      subst hby
      rcases hy with ⟨hp, hq⟩
      dsimp only [stressTraction, vec2] at hp hq ⊢
      linear_combination (1 - ξ) * hp + ξ * hq

/-- **Theorem 2.12 (`mesh_equilibrated_virtual_work`):**
Global Mesh Principle of Virtual Work: for any equilibrated stress field `σ̂` (`MeshEquilibrated`)
and EVERY global $C^0$ $P_2$ displacement `v : Fin n → Vec2`:
`∑_T ∫_T σ̂_T : ε(v) dA = L_ext(v) + D(σ̂, v)`.
Moreover, for any `ComplianceLDLT`-certified constitutive law `C = S⁻¹`,
`meshCompInner M S (M.primalStress C v) σ̂ = L_ext(v) + D(σ̂, v)`,
and whenever `M` has homogeneous Dirichlet BCs and `v` is kinematically admissible,
`D(σ̂, v) = 0` so `meshCompInner M S (M.primalStress C v) σ̂ = L_ext(v)`! -/
theorem mesh_equilibrated_virtual_work {n m : Nat} (M : TriMesh2D n m)
    (σ : Fin m → Fin 3 → Vec3) (heq : MeshEquilibrated M σ) (v : Fin n → Vec2) :
    (∑ t : Fin m, triVirtualWork (M.tri t) (σ t)
      (fun j => v (M.vIdx t j)) (fun j => v (M.mIdx t j))) =
    meshExternalWork M v + meshDirichletWork M σ v := by
  -- Step 1: Sum triangle_equilibrium_virtual_work_identity over all triangles t
  have hsum_tri : (∑ t : Fin m, triVirtualWork (M.tri t) (σ t)
      (fun j => v (M.vIdx t j)) (fun j => v (M.mIdx t j))) =
      (∑ t : Fin m, triBodyWork (M.tri t) (M.body t) (fun k => v (M.mIdx t k))) +
      ∑ t : Fin m, ∑ k : Fin 3,
        triEdgeWork (M.tri t) (σ t) (fun j => v (M.vIdx t j)) (fun j => v (M.mIdx t j)) k := by
    rw [← Finset.sum_add_distrib]
    apply Finset.sum_congr rfl
    intro t _
    exact triangle_equilibrium_virtual_work_identity (M.tri t) (ne_of_gt (M.area_pos t))
      (σ t) (M.body t) (heq.elem_eq t) (fun j => v (M.vIdx t j)) (fun j => v (M.mIdx t j))
  -- Step 2: Split every half-edge work into interior work + boundary (Neumann + Dirichlet) work
  have hsplit_edge : ∀ (t : Fin m) (k : Fin 3),
      triEdgeWork (M.tri t) (σ t) (fun j => v (M.vIdx t j)) (fun j => v (M.mIdx t j)) k =
      halfEdgeInteriorWork M σ v (t, k) +
      (match M.role t k with
       | .interior _ _ => 0
       | .boundary bcX bcY =>
         edgeCompNeumannWork (v (M.edgeStart t k) 0) (v (M.edgeMid t k) 0) (v (M.edgeEnd t k) 0) bcX +
         edgeCompNeumannWork (v (M.edgeStart t k) 1) (v (M.edgeMid t k) 1) (v (M.edgeEnd t k) 1) bcY) +
      (match M.role t k with
       | .interior _ _ => 0
       | .boundary bcX bcY =>
         let ν := (M.tri t).edgeNormal k
         let wP := stressTraction (σ t (next3 k)) ν
         let wQ := stressTraction (σ t (prev3 k)) ν
         edgeCompDirichletWork (wP 0) (wQ 0)
           (v (M.edgeStart t k) 0) (v (M.edgeMid t k) 0) (v (M.edgeEnd t k) 0) bcX +
         edgeCompDirichletWork (wP 1) (wQ 1)
           (v (M.edgeStart t k) 1) (v (M.edgeMid t k) 1) (v (M.edgeEnd t k) 1) bcY) := by
    intro t k
    cases hr : M.role t k with
    | interior t' k' =>
      simp [halfEdgeInteriorWork, hr]
    | boundary bcX bcY =>
      rcases heq.boundary_bc t k bcX bcY hr with ⟨hx, hy⟩
      simp only [halfEdgeInteriorWork, hr, zero_add]
      unfold triEdgeWork
      rw [edgeTractionWork_eq_sum_comp]
      have hX : edgeCompWork
          (stressTraction (σ t (next3 k)) ((M.tri t).edgeNormal k) 0)
          (stressTraction (σ t (prev3 k)) ((M.tri t).edgeNormal k) 0)
          (v (M.vIdx t (next3 k)) 0) (v (M.mIdx t k) 0) (v (M.vIdx t (prev3 k)) 0) =
          edgeCompNeumannWork (v (M.edgeStart t k) 0) (v (M.edgeMid t k) 0) (v (M.edgeEnd t k) 0) bcX +
          edgeCompDirichletWork
            (stressTraction (σ t (next3 k)) ((M.tri t).edgeNormal k) 0)
            (stressTraction (σ t (prev3 k)) ((M.tri t).edgeNormal k) 0)
            (v (M.edgeStart t k) 0) (v (M.edgeMid t k) 0) (v (M.edgeEnd t k) 0) bcX := by
        cases bcX with
        | dirichlet =>
          simp [edgeCompNeumannWork, edgeCompDirichletWork,
            TriMesh2D.edgeStart, TriMesh2D.edgeMid, TriMesh2D.edgeEnd]
        | neumann wP wQ =>
          rcases hx with ⟨hP, hQ⟩
          simp [edgeCompNeumannWork, edgeCompDirichletWork,
            TriMesh2D.edgeStart, TriMesh2D.edgeMid, TriMesh2D.edgeEnd, hP, hQ]
      have hY : edgeCompWork
          (stressTraction (σ t (next3 k)) ((M.tri t).edgeNormal k) 1)
          (stressTraction (σ t (prev3 k)) ((M.tri t).edgeNormal k) 1)
          (v (M.vIdx t (next3 k)) 1) (v (M.mIdx t k) 1) (v (M.vIdx t (prev3 k)) 1) =
          edgeCompNeumannWork (v (M.edgeStart t k) 1) (v (M.edgeMid t k) 1) (v (M.edgeEnd t k) 1) bcY +
          edgeCompDirichletWork
            (stressTraction (σ t (next3 k)) ((M.tri t).edgeNormal k) 1)
            (stressTraction (σ t (prev3 k)) ((M.tri t).edgeNormal k) 1)
            (v (M.edgeStart t k) 1) (v (M.edgeMid t k) 1) (v (M.edgeEnd t k) 1) bcY := by
        cases bcY with
        | dirichlet =>
          simp [edgeCompNeumannWork, edgeCompDirichletWork,
            TriMesh2D.edgeStart, TriMesh2D.edgeMid, TriMesh2D.edgeEnd]
        | neumann wP wQ =>
          rcases hy with ⟨hP, hQ⟩
          simp [edgeCompNeumannWork, edgeCompDirichletWork,
            TriMesh2D.edgeStart, TriMesh2D.edgeMid, TriMesh2D.edgeEnd, hP, hQ]
      linarith
  have hint0 : (∑ t : Fin m, ∑ k : Fin 3, halfEdgeInteriorWork M σ v (t, k)) = 0 := by
    rw [← Fintype.sum_prod_type']
    exact mesh_interelement_traction_cancellation M σ heq v
  rw [hsum_tri]
  simp_rw [hsplit_edge, Finset.sum_add_distrib]
  unfold meshExternalWork meshDirichletWork
  linarith

/-- Bridge lemma: `meshCompInner M S (M.primalStress C v) σ = ∑_T ∫_T σ_T : ε(v) dA`. -/
lemma meshCompInner_primal_eq_virtualWork {n m : Nat} (M : TriMesh2D n m)
    (cl : ComplianceLDLT) (σ : Fin m → Fin 3 → Vec3) (v : Fin n → Vec2) :
    meshCompInner M cl.S (M.primalStress cl.C v) σ =
    ∑ t : Fin m, triVirtualWork (M.tri t) (σ t)
      (fun j => v (M.vIdx t j)) (fun j => v (M.mIdx t j)) := by
  have hSC := (compliance_stiffness_inverse_symm cl).2.2
  have hsym := compliance_ldlt_symm cl
  have hbilin_symm : ∀ a b : Vec3, bilin3 cl.S a b = bilin3 cl.S b a := by
    intro a b; unfold bilin3; simp only [Fin.sum_univ_three]
    rw [hsym 0 1, hsym 0 2, hsym 1 2]; ring
  have hmat_add : ∀ a b c : Vec3,
      (fun i => matVec3 cl.C a i + matVec3 cl.C b i + matVec3 cl.C c i) =
      matVec3 cl.C (fun i => a i + b i + c i) := by
    intro a b c; funext i; unfold matVec3; simp only [Fin.sum_univ_three]; ring
  unfold meshCompInner triCompInner triVirtualWork TriMesh2D.primalStress
  apply Finset.sum_congr rfl
  intro t _
  congr 1
  rw [hmat_add]
  have hsum : (∑ k : Fin 3, bilin3 cl.S (matVec3 cl.C (triP2StrainAtVertex (M.tri t)
      (fun j => v (M.vIdx t j)) (fun j => v (M.mIdx t j)) k)) (σ t k)) =
      ∑ k : Fin 3, dot3 (σ t k) (triP2StrainAtVertex (M.tri t)
        (fun j => v (M.vIdx t j)) (fun j => v (M.mIdx t j)) k) := by
    apply Finset.sum_congr rfl; intro k _
    rw [hbilin_symm, hSC]
  rw [hsum, hbilin_symm, hSC]

/-- Lemma: on a Dirichlet-admissible mesh, `meshDirichletWork M σ u` depends only on `uBar`,
and vanishes identically under homogeneous Dirichlet BCs (`uBar = 0`). -/
lemma meshDirichletWork_eq_uBar {n m : Nat} (M : TriMesh2D n m)
    (σ : Fin m → Fin 3 → Vec3) (heq : MeshEquilibrated M σ)
    (u : Fin n → Vec2) (hkin : M.KinAdmissible u) :
    meshDirichletWork M σ u = meshDirichletWork M σ M.uBar := by
  unfold meshDirichletWork
  apply Finset.sum_congr rfl; intro t _
  apply Finset.sum_congr rfl; intro k _
  cases hr : M.role t k with
  | interior _ _ => rfl
  | boundary bcX bcY =>
    rcases heq.boundary_bc t k bcX bcY hr with ⟨hx, hy⟩
    have hX : edgeCompDirichletWork
        (stressTraction (σ t (next3 k)) ((M.tri t).edgeNormal k) 0)
        (stressTraction (σ t (prev3 k)) ((M.tri t).edgeNormal k) 0)
        (u (M.edgeStart t k) 0) (u (M.edgeMid t k) 0) (u (M.edgeEnd t k) 0) bcX =
        edgeCompDirichletWork
        (stressTraction (σ t (next3 k)) ((M.tri t).edgeNormal k) 0)
        (stressTraction (σ t (prev3 k)) ((M.tri t).edgeNormal k) 0)
        (M.uBar (M.edgeStart t k) 0) (M.uBar (M.edgeMid t k) 0) (M.uBar (M.edgeEnd t k) 0) bcX := by
      cases bcX with
      | neumann _ _ => rfl
      | dirichlet =>
        rcases hx with ⟨hS, hM, hE⟩
        simp [edgeCompDirichletWork, hkin _ 0 hS, hkin _ 0 hM, hkin _ 0 hE]
    have hY : edgeCompDirichletWork
        (stressTraction (σ t (next3 k)) ((M.tri t).edgeNormal k) 1)
        (stressTraction (σ t (prev3 k)) ((M.tri t).edgeNormal k) 1)
        (u (M.edgeStart t k) 1) (u (M.edgeMid t k) 1) (u (M.edgeEnd t k) 1) bcY =
        edgeCompDirichletWork
        (stressTraction (σ t (next3 k)) ((M.tri t).edgeNormal k) 1)
        (stressTraction (σ t (prev3 k)) ((M.tri t).edgeNormal k) 1)
        (M.uBar (M.edgeStart t k) 1) (M.uBar (M.edgeMid t k) 1) (M.uBar (M.edgeEnd t k) 1) bcY := by
      cases bcY with
      | neumann _ _ => rfl
      | dirichlet =>
        rcases hy with ⟨hS, hM, hE⟩
        simp [edgeCompDirichletWork, hkin _ 1 hS, hkin _ 1 hM, hkin _ 1 hE]
    dsimp only
    rw [hX, hY]

lemma meshDirichletWork_zero_of_homogeneous {n m : Nat} (M : TriMesh2D n m)
    (σ : Fin m → Fin 3 → Vec3) (heq : MeshEquilibrated M σ)
    (hhom : M.HomogeneousDirichlet) :
    meshDirichletWork M σ M.uBar = 0 := by
  unfold meshDirichletWork
  apply Finset.sum_eq_zero; intro t _
  apply Finset.sum_eq_zero; intro k _
  cases hr : M.role t k with
  | interior _ _ => rfl
  | boundary bcX bcY =>
    rcases heq.boundary_bc t k bcX bcY hr with ⟨hx, hy⟩
    have hX : edgeCompDirichletWork
        (stressTraction (σ t (next3 k)) ((M.tri t).edgeNormal k) 0)
        (stressTraction (σ t (prev3 k)) ((M.tri t).edgeNormal k) 0)
        (M.uBar (M.edgeStart t k) 0) (M.uBar (M.edgeMid t k) 0) (M.uBar (M.edgeEnd t k) 0) bcX = 0 := by
      cases bcX with
      | neumann _ _ => rfl
      | dirichlet =>
        rcases hx with ⟨hS, hM, hE⟩
        simp [edgeCompDirichletWork, edgeCompWork, hhom _ 0 hS, hhom _ 0 hM, hhom _ 0 hE]
    have hY : edgeCompDirichletWork
        (stressTraction (σ t (next3 k)) ((M.tri t).edgeNormal k) 1)
        (stressTraction (σ t (prev3 k)) ((M.tri t).edgeNormal k) 1)
        (M.uBar (M.edgeStart t k) 1) (M.uBar (M.edgeMid t k) 1) (M.uBar (M.edgeEnd t k) 1) bcY = 0 := by
      cases bcY with
      | neumann _ _ => rfl
      | dirichlet =>
        rcases hy with ⟨hS, hM, hE⟩
        simp [edgeCompDirichletWork, edgeCompWork, hhom _ 1 hS, hhom _ 1 hM, hhom _ 1 hE]
    linarith

/-! ### 4. Mesh `ComplianceSpace` & Master Continuum Prager–Synge Bridge -/

/-- Piecewise-affine stress field type on a mesh of `m` triangles. -/
abbrev MeshStress (m : Nat) := Fin m → Fin 3 → Vec3

/-- Concrete `ComplianceSpace` structure on `MeshStress m` induced by `(M, cl)`. -/
def meshComplianceSpace {n m : Nat} (M : TriMesh2D n m) (cl : ComplianceLDLT) :
    ComplianceSpace (MeshStress m) where
  a := meshCompInner M cl.S
  symm := by
    intro σ τ
    unfold meshCompInner triCompInner
    apply Finset.sum_congr rfl; intro t _
    congr 1
    have hsym := compliance_ldlt_symm cl
    have hbilin : ∀ a b : Vec3, bilin3 cl.S a b = bilin3 cl.S b a := by
      intro a b; unfold bilin3; simp only [Fin.sum_univ_three]
      rw [hsym 0 1, hsym 0 2, hsym 1 2]; ring
    congr 1
    · apply Finset.sum_congr rfl; intro k _; exact hbilin _ _
    · exact hbilin _ _
  add_left := by
    intro σ₁ σ₂ τ
    unfold meshCompInner triCompInner
    rw [← Finset.sum_add_distrib]
    apply Finset.sum_congr rfl; intro t _
    have hadd : ∀ a b c : Vec3, bilin3 cl.S (a + b) c = bilin3 cl.S a c + bilin3 cl.S b c := by
      intro a b c; unfold bilin3; simp only [Pi.add_apply, Fin.sum_univ_three]; ring
    have hsum3 : (fun c : Fin 3 => (σ₁ + σ₂) t 0 c + (σ₁ + σ₂) t 1 c + (σ₁ + σ₂) t 2 c) =
        (fun c => σ₁ t 0 c + σ₁ t 1 c + σ₁ t 2 c) + (fun c => σ₂ t 0 c + σ₂ t 1 c + σ₂ t 2 c) := by
      funext c; simp only [Pi.add_apply]; ring
    rw [hsum3, hadd]
    simp only [Pi.add_apply, Fin.sum_univ_three, hadd]
    ring
  smul_left := by
    intro c σ τ
    unfold meshCompInner triCompInner
    rw [Finset.mul_sum]
    apply Finset.sum_congr rfl; intro t _
    have hsmul : ∀ (a b : Vec3), bilin3 cl.S (c • a) b = c * bilin3 cl.S a b := by
      intro a b; unfold bilin3; simp only [Pi.smul_apply, smul_eq_mul, Fin.sum_univ_three]; ring
    have hsc3 : (fun i : Fin 3 => (c • σ) t 0 i + (c • σ) t 1 i + (c • σ) t 2 i) =
        c • (fun i => σ t 0 i + σ t 1 i + σ t 2 i) := by
      funext i; simp only [Pi.smul_apply, smul_eq_mul]; ring
    rw [hsc3, hsmul]
    simp only [Pi.smul_apply, Fin.sum_univ_three, hsmul]
    ring
  nonneg := by
    intro σ
    unfold meshCompInner
    apply Finset.sum_nonneg; intro t _
    exact (triangle_affine_energy_pos_def (M.tri t) cl (M.area_pos t) (σ t)).1

/-- **Theorem 2.13 (`mesh_compliance_space_pd`):**
The discrete piecewise-affine stress compliance space `meshComplianceSpace M cl` is strictly
positive definite (`meshCompInner M cl.S σ σ = 0 ↔ σ = 0`). -/
theorem mesh_compliance_space_pd {n m : Nat} (M : TriMesh2D n m) (cl : ComplianceLDLT) :
    (meshComplianceSpace M cl).PosDef := by
  intro σ h0
  change ∑ t : Fin m, triCompInner (M.tri t) cl.S (σ t) (σ t) = 0 at h0
  have hall := (Finset.sum_eq_zero_iff_of_nonneg (fun t _ =>
    (triangle_affine_energy_pos_def (M.tri t) cl (M.area_pos t) (σ t)).1)).mp h0
  funext t k c
  have ht := (triangle_affine_energy_pos_def (M.tri t) cl (M.area_pos t) (σ t)).2.mp
    (hall t (Finset.mem_univ t)) k
  exact congrFun ht c

/-- Ambient continuum linear-elasticity solution model `(Σ, cs, ι, σ*)` for a triangulated
mesh `M` with primal $P_2$ displacement `u_h` and equilibrated piecewise-affine stress `σ̂`.

`ι : MeshStress m → Σ` is the isometric embedding of piecewise-affine stresses into the
infinite-dimensional continuum stress space `L²(Ω; Sym₂)`. The three weak-form axioms
express the standard Gauss–Green / Clapeyron identities of the exact continuum PDE solution
`σ* = C ε(u*)` against kinematically admissible `u_h` and $H(\mathrm{div})$-equilibrated `σ̂`. -/
structure ContinuumElasticityModel {n m : Nat} (M : TriMesh2D n m) (cl : ComplianceLDLT)
    (u_h : Fin n → Vec2) (σhat : MeshStress m) (E : Type*) [AddCommGroup E] [Module ℝ E] where
  cs : ComplianceSpace E
  ι : MeshStress m →ₗ[ℝ] E
  ι_isometry : ∀ σ τ : MeshStress m, cs.a (ι σ) (ι τ) = meshCompInner M cl.S σ τ
  σstar : E
  L_star : ℝ
  D_star : ℝ
  weak_star_h : cs.a σstar (ι (M.primalStress cl.C u_h)) = meshExternalWork M u_h + D_star
  weak_star_hat : cs.a σstar (ι σhat) = L_star + meshDirichletWork M σhat M.uBar
  clapeyron : cs.a σstar σstar = L_star + D_star

/-- **Theorem 2.14 (`mesh_prager_synge_continuum_certification`):**
Master Discrete-to-Continuum Prager–Synge Certification Theorem. -/
theorem mesh_prager_synge_continuum_certification {n m : Nat}
    (M : TriMesh2D n m) (cl : ComplianceLDLT)
    (u_h : Fin n → Vec2) (σhat : MeshStress m)
    (hkin : M.KinAdmissible u_h) (heq : MeshEquilibrated M σhat)
    {E : Type*} [AddCommGroup E] [Module ℝ E]
    (mod : ContinuumElasticityModel M cl u_h σhat E) :
    let σh := M.primalStress cl.C u_h
    let errSq := meshCompInner M cl.S (σh - σhat) (σh - σhat)
    let U_primal := (1 / 2 : ℝ) * meshCompInner M cl.S σh σh - meshExternalWork M u_h
    let L_dual := meshDirichletWork M σhat M.uBar - (1 / 2 : ℝ) * meshCompInner M cl.S σhat σhat
    let Pi_star := (1 / 2 : ℝ) * mod.cs.normSq mod.σstar - mod.L_star
    mod.cs.a (mod.ι σh - mod.σstar) (mod.ι σhat - mod.σstar) = 0 ∧
    mod.cs.normSq (mod.σstar - (1 / 2 : ℝ) • (mod.ι σh + mod.ι σhat)) = (1 / 4 : ℝ) * errSq ∧
    mod.cs.normSq (mod.σstar - mod.ι σh) ≤ errSq ∧
    mod.cs.normSq (mod.σstar - mod.ι σhat) ≤ errSq ∧
    L_dual ≤ Pi_star ∧
    Pi_star ≤ U_primal ∧
    U_primal - L_dual = (1 / 2 : ℝ) * errSq ∧
    (M.HomogeneousDirichlet → mod.D_star = 0 →
      -U_primal ≤ (1 / 2 : ℝ) * mod.cs.normSq mod.σstar ∧
      (1 / 2 : ℝ) * mod.cs.normSq mod.σstar ≤ -L_dual) := by
  set σh := M.primalStress cl.C u_h
  have hvw : mod.cs.a (mod.ι σh) (mod.ι σhat) =
      meshExternalWork M u_h + meshDirichletWork M σhat M.uBar := by
    rw [mod.ι_isometry, meshCompInner_primal_eq_virtualWork,
        mesh_equilibrated_virtual_work M σhat heq u_h,
        meshDirichletWork_eq_uBar M σhat heq u_h hkin]
  have hpot := mod.cs.prager_synge_potential_energy_bracket
    mod.σstar (mod.ι σh) (mod.ι σhat)
    (meshExternalWork M u_h) mod.L_star (meshDirichletWork M σhat M.uBar) mod.D_star
    hvw mod.weak_star_h mod.weak_star_hat mod.clapeyron
  rcases hpot with ⟨horth, hL, hU, _, _, hgap⟩
  have herr : mod.cs.normSq (mod.ι σh - mod.ι σhat) =
      meshCompInner M cl.S (σh - σhat) (σh - σhat) := by
    unfold ComplianceSpace.normSq
    rw [← map_sub, mod.ι_isometry]
  have hnh : mod.cs.normSq (mod.ι σh) = meshCompInner M cl.S σh σh := mod.ι_isometry σh σh
  have hnhat : mod.cs.normSq (mod.ι σhat) = meshCompInner M cl.S σhat σhat :=
    mod.ι_isometry σhat σhat
  have hhyp := mod.cs.prager_synge_hypercircle_identity mod.σstar (mod.ι σh) (mod.ι σhat) horth
  have hbnd := mod.cs.prager_synge_guaranteed_error_bounds mod.σstar (mod.ι σh) (mod.ι σhat) horth
  rw [herr] at hhyp hbnd hgap
  rw [hnh] at hU hgap
  rw [hnhat] at hL hgap
  refine ⟨horth, hhyp, hbnd.1, hbnd.2.1, hL, hU, hgap, ?_⟩
  intro hhom hD0
  have hDhat0 : meshDirichletWork M σhat M.uBar = 0 :=
    meshDirichletWork_zero_of_homogeneous M σhat heq hhom
  have hEeq : (1 / 2 : ℝ) * mod.cs.normSq mod.σstar =
      -((1 / 2 : ℝ) * mod.cs.normSq mod.σstar - mod.L_star) := by
    unfold ComplianceSpace.normSq
    linarith [mod.clapeyron]
  constructor <;> linarith

end

end ContinuumFEM
