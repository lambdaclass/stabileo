import ContinuumFEM.PragerSynge
import Mathlib.Data.Fin.VecNotation
import Mathlib.Algebra.BigOperators.Group.Finset.Basic

/-!
# 3D Tetrahedral Continuum Elasticity: Exact $6 \times 6$ $LDL^\top$ Compliance, Divergence Theorem & Prager–Synge

Extends `ContinuumFEM` from 2D plane elasticity to full **three-dimensional tetrahedral
continuum linear elasticity** on raw 3D meshes `TetMesh3D n m`:

- **6-component 3D Voigt stress / engineering strain** `(σ_xx, σ_yy, σ_zz, σ_yz, σ_xz, σ_xy)`
  with exact $6 \times 6$ $LDL^\top$ positive-definite compliance `S = L diag(d₀..d₅) Lᵀ`
  (`d_k > 0`) and inverse stiffness `C` (`C S = I₆`), covering isotropic and arbitrary
  anisotropic 3D elasticity without floating-point eigenvalues.
- **4-node linear ($P_1$) conforming 3D displacements** `u : Fin n → Vec3D` and
  **piecewise-affine symmetric equilibrated 3D stresses** `σ̂_T(x, y, z) = ∑_{i=0}^3 λ_i σ̂_T^{(i)}`.
- **Exact square-root-free area-weighted outward triangular face normals**
  `ν_k = 2 A_{f_k} n_k = (v_b - v_a) × (v_c - v_a)` summing identically to zero.
- **Exact 3D Tetrahedral Green / Divergence Theorem (`tet_p1_divergence_identity`)** with
  zero quadrature error over `ℝ`, exact 3D affine compliance mass positivity
  (`tet_affine_energy_pos_def`), involution cancellation across interior triangular faces,
  pointwise 3D $H(\mathrm{div})$ continuity for all barycentric face coordinates, global
  3D virtual work, and 3D continuum Prager–Synge certification.
-/

namespace ContinuumFEM

open scoped BigOperators
noncomputable section

/-! ### 1. 3D Vectors, 6-Component Voigt Notation, and Exact $6 \times 6$ $LDL^\top$ Compliance -/

/-- 3D Euclidean vector `(x, y, z)`. -/
abbrev Vec3D := Fin 3 → ℝ

/-- 3D symmetric stress or engineering strain in Voigt notation
`(0: xx, 1: yy, 2: zz, 3: yz, 4: xz, 5: xy)`. -/
abbrev Voigt6 := Fin 6 → ℝ

/-- $6 \times 6$ 3D constitutive matrix (`S = C⁻¹` or `C`). -/
abbrev Mat6 := Fin 6 → Fin 6 → ℝ

/-- Construct a `Vec3D` with definitional projections. -/
def vec3d (x y z : ℝ) : Vec3D
  | ⟨0, _⟩ => x
  | ⟨1, _⟩ => y
  | ⟨2, _⟩ => z

/-- Construct a `Voigt6` vector with definitional projections. -/
def voigt6 (s0 s1 s2 s3 s4 s5 : ℝ) : Voigt6
  | ⟨0, _⟩ => s0
  | ⟨1, _⟩ => s1
  | ⟨2, _⟩ => s2
  | ⟨3, _⟩ => s3
  | ⟨4, _⟩ => s4
  | ⟨5, _⟩ => s5

/-- 3D Euclidean dot product. -/
def dot3D (u v : Vec3D) : ℝ := u 0 * v 0 + u 1 * v 1 + u 2 * v 2

/-- 3D cross product `u × v`. -/
def cross3D (u v : Vec3D) : Vec3D :=
  vec3d (u 1 * v 2 - u 2 * v 1) (u 2 * v 0 - u 0 * v 2) (u 0 * v 1 - u 1 * v 0)

/-- 6-component Voigt contraction `σ : ε = σ_xx ε_xx + σ_yy ε_yy + σ_zz ε_zz + σ_yz γ_yz + σ_xz γ_xz + σ_xy γ_xy`. -/
def dot6 (σ τ : Voigt6) : ℝ := ∑ i : Fin 6, σ i * τ i

/-- $6 \times 6$ matrix-vector product. -/
def matVec6 (M : Mat6) (v : Voigt6) : Voigt6 :=
  fun i => ∑ j : Fin 6, M i j * v j

/-- $6 \times 6$ Voigt bilinear form `σᵀ M τ`. -/
def bilin6 (M : Mat6) (σ τ : Voigt6) : ℝ :=
  ∑ i : Fin 6, ∑ j : Fin 6, σ i * M i j * τ j

/-- 3D symmetric stress tensor acting on a 3D normal vector `ν = (ν_x, ν_y, ν_z)`:
`(σ ν)_x = σ_xx ν_x + σ_xy ν_y + σ_xz ν_z`,
`(σ ν)_y = σ_xy ν_x + σ_yy ν_y + σ_yz ν_z`,
`(σ ν)_z = σ_xz ν_x + σ_yz ν_y + σ_zz ν_z`. -/
def stressTraction3D (σ : Voigt6) (ν : Vec3D) : Vec3D :=
  vec3d
    (σ 0 * ν 0 + σ 5 * ν 1 + σ 4 * ν 2)
    (σ 5 * ν 0 + σ 1 * ν 1 + σ 3 * ν 2)
    (σ 4 * ν 0 + σ 3 * ν 1 + σ 2 * ν 2)

/-- Exact $6 \times 6$ $LDL^\top$ certificate for a 3D compliance tensor `S = C⁻¹`
together with its exact inverse elasticity tensor `C` (`C S = I₆`). -/
structure ComplianceLDLT3D where
  S : Mat6
  C : Mat6
  L : Mat6
  d : Voigt6
  d_pos : ∀ k : Fin 6, 0 < d k
  L_diag : ∀ k : Fin 6, L k k = 1
  L_lower : ∀ i j : Fin 6, i.val < j.val → L i j = 0
  S_eq_LDLT : ∀ i j : Fin 6, S i j = ∑ k : Fin 6, d k * L i k * L j k
  CS_eq_I : ∀ i j : Fin 6, (∑ k : Fin 6, C i k * S k j) = if i = j then 1 else 0

/-- **Theorem 5.1 (`compliance3d_ldlt_symm`):**
Any $6 \times 6$ 3D compliance tensor certified by `ComplianceLDLT3D` is symmetric. -/
theorem compliance3d_ldlt_symm (cl : ComplianceLDLT3D) (i j : Fin 6) :
    cl.S i j = cl.S j i := by
  rw [cl.S_eq_LDLT, cl.S_eq_LDLT]
  apply Finset.sum_congr rfl; intro k _; ring

private lemma bilin6_eq_ldlt_sum (cl : ComplianceLDLT3D) (σ : Voigt6) :
    bilin6 cl.S σ σ = ∑ k : Fin 6, cl.d k * (∑ i : Fin 6, cl.L i k * σ i) ^ 2 := by
  unfold bilin6
  have h1 : ∑ i : Fin 6, ∑ j : Fin 6, σ i * cl.S i j * σ j =
      ∑ k : Fin 6, cl.d k * ((∑ i : Fin 6, cl.L i k * σ i) * (∑ j : Fin 6, cl.L j k * σ j)) := by
    simp_rw [cl.S_eq_LDLT, Finset.mul_sum, Finset.sum_mul]
    rw [Finset.sum_comm]
    conv_lhs => arg 2; ext i; rw [Finset.sum_comm]
    rw [Finset.sum_comm]
    apply Finset.sum_congr rfl; intro k _
    apply Finset.sum_congr rfl; intro i _
    rw [Finset.mul_sum]
    apply Finset.sum_congr rfl; intro j _
    ring
  rw [h1]
  apply Finset.sum_congr rfl; intro k _; ring

/-- **Theorem 5.2 (`compliance3d_ldlt_psd`):**
Every 3D `ComplianceLDLT3D` compliance tensor is positive semidefinite: `0 ≤ σᵀ S σ`. -/
theorem compliance3d_ldlt_psd (cl : ComplianceLDLT3D) (σ : Voigt6) :
    0 ≤ bilin6 cl.S σ σ := by
  rw [bilin6_eq_ldlt_sum]
  exact Finset.sum_nonneg (fun k _ => mul_nonneg (le_of_lt (cl.d_pos k)) (sq_nonneg _))

/-- **Theorem 5.3 (`compliance3d_ldlt_pd`):**
Strict positive definiteness of 3D `ComplianceLDLT3D`: `σᵀ S σ = 0 ↔ σ = 0`. -/
theorem compliance3d_ldlt_pd (cl : ComplianceLDLT3D) (σ : Voigt6) :
    bilin6 cl.S σ σ = 0 ↔ σ = 0 := by
  constructor
  · intro h0
    rw [bilin6_eq_ldlt_sum] at h0
    have hterm : ∀ k : Fin 6, cl.d k * (∑ i : Fin 6, cl.L i k * σ i) ^ 2 = 0 := by
      have hall := (Finset.sum_eq_zero_iff_of_nonneg (fun k _ =>
        mul_nonneg (le_of_lt (cl.d_pos k)) (sq_nonneg _))).mp h0
      exact fun k => hall k (Finset.mem_univ k)
    have hLσ : ∀ k : Fin 6, ∑ i : Fin 6, cl.L i k * σ i = 0 := fun k =>
      sq_eq_zero_iff.mp ((mul_eq_zero.mp (hterm k)).resolve_left (ne_of_gt (cl.d_pos k)))
    have hback : ∀ m : Nat, m ≤ 6 → ∀ k : Fin 6, 6 - m ≤ k.val → σ k = 0 := by
      intro m
      induction m with
      | zero => intro _ k hk; omega
      | succ m ih =>
        intro hm k hk
        by_cases hgt : 6 - m ≤ k.val
        · exact ih (by omega) k hgt
        · have hkeq : k.val = 5 - m := by omega
          have hsum := hLσ k
          have hzero_rest : ∑ i ∈ Finset.univ.erase k, cl.L i k * σ i = 0 := by
            apply Finset.sum_eq_zero
            intro i hi
            have hine : i ≠ k := Finset.ne_of_mem_erase hi
            by_cases hlt : i.val < k.val
            · rw [cl.L_lower i k hlt, zero_mul]
            · have hgt' : 6 - m ≤ i.val := by
                have : i.val ≠ k.val := fun h => hine (Fin.ext h)
                omega
              rw [ih (by omega) i hgt', mul_zero]
          have hsplit := Finset.add_sum_erase Finset.univ (fun i => cl.L i k * σ i) (Finset.mem_univ k)
          rw [hzero_rest, add_zero, cl.L_diag k, one_mul] at hsplit
          linarith
    funext k
    exact hback 6 (le_refl 6) k (by omega)
  · rintro rfl; unfold bilin6; simp

/-- **Theorem 5.4 (`compliance3d_stiffness_inverse_symm`):**
If `C S = I₆` for `ComplianceLDLT3D`, then `S C = I₆`, `C` is symmetric, and
`σᵀ S (C ε) = σ · ε`. -/
theorem compliance3d_stiffness_inverse_symm (cl : ComplianceLDLT3D) :
    (∀ i j : Fin 6, (∑ k : Fin 6, cl.S i k * cl.C k j) = if i = j then 1 else 0) ∧
    (∀ i j : Fin 6, cl.C i j = cl.C j i) ∧
    (∀ σ ε : Voigt6, bilin6 cl.S σ (matVec6 cl.C ε) = dot6 σ ε) := by
  have hSCt : ∀ i j : Fin 6, (∑ k : Fin 6, cl.S i k * cl.C j k) = if i = j then 1 else 0 := by
    intro i j
    have h := cl.CS_eq_I j i
    have hswap : (∑ k : Fin 6, cl.S i k * cl.C j k) = ∑ k : Fin 6, cl.C j k * cl.S k i := by
      apply Finset.sum_congr rfl; intro k _; rw [compliance3d_ldlt_symm cl i k, mul_comm]
    rw [hswap, h]
    by_cases hij : i = j
    · subst hij; simp
    · simp [hij, Ne.symm hij]
  have hCsymm : ∀ i j : Fin 6, cl.C i j = cl.C j i := by
    intro i j
    have h1 : cl.C i j = ∑ k : Fin 6, cl.C i k * (if k = j then 1 else 0) := by
      simp [Finset.sum_ite_eq']
    have h2 : ∑ k : Fin 6, cl.C i k * (∑ l : Fin 6, cl.S k l * cl.C j l) = cl.C j i := by
      calc ∑ k : Fin 6, cl.C i k * (∑ l : Fin 6, cl.S k l * cl.C j l)
          = ∑ l : Fin 6, (∑ k : Fin 6, cl.C i k * cl.S k l) * cl.C j l := by
            simp_rw [Finset.mul_sum, Finset.sum_mul]
            rw [Finset.sum_comm]
            apply Finset.sum_congr rfl; intro l _
            apply Finset.sum_congr rfl; intro k _; ring
        _ = ∑ l : Fin 6, (if i = l then 1 else 0) * cl.C j l := by
            apply Finset.sum_congr rfl; intro l _; rw [cl.CS_eq_I i l]
        _ = cl.C j i := by simp [Finset.sum_ite_eq]
    have h3 : ∑ k : Fin 6, cl.C i k * (∑ l : Fin 6, cl.S k l * cl.C j l) =
        ∑ k : Fin 6, cl.C i k * (if k = j then 1 else 0) := by
      apply Finset.sum_congr rfl; intro k _; rw [hSCt k j]
    linarith
  have hSC : ∀ i j : Fin 6, (∑ k : Fin 6, cl.S i k * cl.C k j) = if i = j then 1 else 0 := by
    intro i j
    rw [← hSCt i j]
    apply Finset.sum_congr rfl; intro k _; rw [hCsymm k j]
  refine ⟨hSC, hCsymm, ?_⟩
  intro σ ε
  unfold bilin6 matVec6 dot6
  calc ∑ i : Fin 6, ∑ j : Fin 6, σ i * cl.S i j * (∑ l : Fin 6, cl.C j l * ε l)
      = ∑ i : Fin 6, ∑ l : Fin 6, σ i * (∑ j : Fin 6, cl.S i j * cl.C j l) * ε l := by
        apply Finset.sum_congr rfl; intro i _
        simp_rw [Finset.mul_sum, Finset.sum_mul]
        rw [Finset.sum_comm]
        apply Finset.sum_congr rfl; intro l _
        apply Finset.sum_congr rfl; intro j _; ring
    _ = ∑ i : Fin 6, ∑ l : Fin 6, σ i * (if i = l then 1 else 0) * ε l := by
        apply Finset.sum_congr rfl; intro i _
        apply Finset.sum_congr rfl; intro l _; rw [hSC i l]
    _ = ∑ i : Fin 6, σ i * ε i := by
        apply Finset.sum_congr rfl; intro i _; simp [Finset.sum_ite_eq]

/-! ### 2. Single 3D Tetrahedron Geometry, Face Normals, and Exact 3D Divergence Theorem -/

/-- Raw 3D tetrahedron vertex coordinates `(v₀, v₁, v₂, v₃)` with positive orientation
`det(v₁ - v₀, v₂ - v₀, v₃ - v₀) > 0`. -/
structure TetGeom where
  v : Fin 4 → Vec3D

/-- Ordered counterclockwise (viewed from outside) vertex triple `(a, b, c)` of face `f`
opposite vertex `f ∈ Fin 4` of a positively oriented tetrahedron (`det(v₁-v₀, v₂-v₀, v₃-v₀) > 0`),
giving outward area-weighted normal `ν_f = (v_b - v_a) × (v_c - v_a)`:
- Face 0 (opp `v₀`): `(v₁, v₂, v₃)`
- Face 1 (opp `v₁`): `(v₀, v₃, v₂)`
- Face 2 (opp `v₂`): `(v₀, v₁, v₃)`
- Face 3 (opp `v₃`): `(v₀, v₂, v₁)`. -/
def tetFaceVerts : Fin 4 → Fin 3 → Fin 4
  | ⟨0, _⟩, ⟨0, _⟩ => 1
  | ⟨0, _⟩, ⟨1, _⟩ => 2
  | ⟨0, _⟩, ⟨2, _⟩ => 3
  | ⟨1, _⟩, ⟨0, _⟩ => 0
  | ⟨1, _⟩, ⟨1, _⟩ => 3
  | ⟨1, _⟩, ⟨2, _⟩ => 2
  | ⟨2, _⟩, ⟨0, _⟩ => 0
  | ⟨2, _⟩, ⟨1, _⟩ => 1
  | ⟨2, _⟩, ⟨2, _⟩ => 3
  | ⟨3, _⟩, ⟨0, _⟩ => 0
  | ⟨3, _⟩, ⟨1, _⟩ => 2
  | ⟨3, _⟩, ⟨2, _⟩ => 1

/-- Signed six-volume `6 V_T = det(v₁ - v₀, v₂ - v₀, v₃ - v₀)`. -/
def TetGeom.sixVol (T : TetGeom) : ℝ :=
  dot3D (T.v 1 - T.v 0) (cross3D (T.v 2 - T.v 0) (T.v 3 - T.v 0))

/-- Tetrahedron volume `V_T = sixVol / 6`. -/
def TetGeom.vol (T : TetGeom) : ℝ := T.sixVol / 6

/-- Area-weighted outward normal `ν_f = 2 A_f n_f = (v_b - v_a) × (v_c - v_a)` on face `f`. -/
def TetGeom.faceNormal (T : TetGeom) (f : Fin 4) : Vec3D :=
  let a := T.v (tetFaceVerts f 0)
  let b := T.v (tetFaceVerts f 1)
  let c := T.v (tetFaceVerts f 2)
  cross3D (b - a) (c - a)

/-- **Theorem 5.5 (`tet_face_normals_sum_zero`):**
The four area-weighted outward face normals of every 3D tetrahedron sum identically to zero:
`∑_{f=0}^3 ν_f = 0`. -/
theorem tet_face_normals_sum_zero (T : TetGeom) (c : Fin 3) :
    (∑ f : Fin 4, T.faceNormal f c) = 0 := by
  simp only [Fin.sum_univ_four, TetGeom.faceNormal, tetFaceVerts, cross3D, Pi.sub_apply]
  fin_cases c <;> simp [vec3d] <;> ring

/-- Exact gradient of barycentric coordinate `λ_i` on tetrahedron `T`:
`∇λ_i = -ν_i / (6 V_T)`. -/
def TetGeom.gradLambda (T : TetGeom) (i : Fin 4) : Vec3D :=
  fun c => -(T.faceNormal i c) / T.sixVol

/-- Constant engineering strain `ε(u)` of a linear $P_1$ 3D displacement `u : Fin 4 → Vec3D`
on tetrahedron `T`, in 6-component Voigt notation `(ε_xx, ε_yy, ε_zz, γ_yz, γ_xz, γ_xy)`. -/
def TetGeom.p1Strain (T : TetGeom) (u : Fin 4 → Vec3D) : Voigt6 :=
  voigt6
    (∑ i : Fin 4, u i 0 * T.gradLambda i 0)
    (∑ i : Fin 4, u i 1 * T.gradLambda i 1)
    (∑ i : Fin 4, u i 2 * T.gradLambda i 2)
    (∑ i : Fin 4, (u i 1 * T.gradLambda i 2 + u i 2 * T.gradLambda i 1))
    (∑ i : Fin 4, (u i 0 * T.gradLambda i 2 + u i 2 * T.gradLambda i 0))
    (∑ i : Fin 4, (u i 0 * T.gradLambda i 1 + u i 1 * T.gradLambda i 0))

/-- Constant divergence `div σ_T` of a piecewise-affine 3D stress `σ : Fin 4 → Voigt6`
on tetrahedron `T`: `(div σ)_c = ∑_{i=0}^3 (σ^{(i)} ∇λ_i)_c`. -/
def TetGeom.affineDiv (T : TetGeom) (σ : Fin 4 → Voigt6) : Vec3D :=
  vec3d
    (∑ i : Fin 4, (σ i 0 * T.gradLambda i 0 + σ i 5 * T.gradLambda i 1 + σ i 4 * T.gradLambda i 2))
    (∑ i : Fin 4, (σ i 5 * T.gradLambda i 0 + σ i 1 * T.gradLambda i 1 + σ i 3 * T.gradLambda i 2))
    (∑ i : Fin 4, (σ i 4 * T.gradLambda i 0 + σ i 3 * T.gradLambda i 1 + σ i 2 * T.gradLambda i 2))

/-- Exact face virtual-work integral `∫_{f} (σ_T n_f) · u dS` for affine 3D stress `σ` and
linear $P_1$ 3D displacement `u` on triangular face `f` with area-weighted normal `ν_f = 2 A_f n_f`:
using `∫_{Δ} λ_p λ_q dS = (A_f / 12)(1 + δ_{pq}) = (1 / 24)(1 + δ_{pq}) · (2 A_f)`. -/
def TetGeom.faceVirtualWork (T : TetGeom) (f : Fin 4) (σ : Fin 4 → Voigt6) (u : Fin 4 → Vec3D) : ℝ :=
  let ν := T.faceNormal f
  let i0 := tetFaceVerts f 0
  let i1 := tetFaceVerts f 1
  let i2 := tetFaceVerts f 2
  let t0 := stressTraction3D (σ i0) ν
  let t1 := stressTraction3D (σ i1) ν
  let t2 := stressTraction3D (σ i2) ν
  (1 / 24 : ℝ) *
    (2 * (dot3D t0 (u i0) + dot3D t1 (u i1) + dot3D t2 (u i2)) +
     (dot3D t0 (u i1) + dot3D t1 (u i0) +
      dot3D t1 (u i2) + dot3D t2 (u i1) +
      dot3D t2 (u i0) + dot3D t0 (u i2)))

/-- Exact volume virtual-work integral `∫_T σ_T : ε(u) dV = (V_T / 4) (∑_i σ^{(i)}) : ε(u)`
for affine 3D stress `σ` and linear $P_1$ displacement `u`. -/
def TetGeom.p1InternalWork (T : TetGeom) (σ : Fin 4 → Voigt6) (u : Fin 4 → Vec3D) : ℝ :=
  (T.vol / 4) * dot6 (fun c => ∑ i : Fin 4, σ i c) (T.p1Strain u)

/-- Exact volume body-force integral `∫_T f · u dV = (V_T / 4) f · (∑_i u^{(i)})`
for constant 3D vector `f` and linear $P_1$ displacement `u`. -/
def TetGeom.p1VolumeWork (T : TetGeom) (f : Vec3D) (u : Fin 4 → Vec3D) : ℝ :=
  (T.vol / 4) * dot3D f (fun c => ∑ i : Fin 4, u i c)

/-- Exact 3D compliance mass inner product `∫_T σ : S τ dV` for piecewise-affine 3D stresses:
using `∫_T λ_i λ_j dV = (V_T / 20)(1 + δ_{ij}) = (sixVol / 120)(1 + δ_{ij})`. -/
def tetCompInner (T : TetGeom) (S : Mat6) (σ τ : Fin 4 → Voigt6) : ℝ :=
  (T.sixVol / 120) *
    ((∑ i : Fin 4, bilin6 S (σ i) (τ i)) +
      bilin6 S (fun c => ∑ i : Fin 4, σ i c) (fun c => ∑ i : Fin 4, τ i c))

/-- **Theorem 5.6 (`tet_affine_energy_pos_def`):**
On any positively oriented 3D tetrahedron (`sixVol > 0`) with `ComplianceLDLT3D`, the exact
3D compliance mass inner product `tetCompInner T cl.S σ σ` is strictly positive definite. -/
theorem tet_affine_energy_pos_def (T : TetGeom) (cl : ComplianceLDLT3D)
    (hV : 0 < T.sixVol) (σ : Fin 4 → Voigt6) :
    0 ≤ tetCompInner T cl.S σ σ ∧ (tetCompInner T cl.S σ σ = 0 ↔ ∀ i : Fin 4, σ i = 0) := by
  have h1 : 0 ≤ ∑ i : Fin 4, bilin6 cl.S (σ i) (σ i) :=
    Finset.sum_nonneg (fun i _ => compliance3d_ldlt_psd cl (σ i))
  have h2 : 0 ≤ bilin6 cl.S (fun c => ∑ i : Fin 4, σ i c) (fun c => ∑ i : Fin 4, σ i c) :=
    compliance3d_ldlt_psd cl _
  have hfac : 0 < T.sixVol / 120 := by linarith
  refine ⟨mul_nonneg (le_of_lt hfac) (add_nonneg h1 h2), ?_⟩
  constructor
  · intro h0
    have hsum0 : (∑ i : Fin 4, bilin6 cl.S (σ i) (σ i)) +
        bilin6 cl.S (fun c => ∑ i : Fin 4, σ i c) (fun c => ∑ i : Fin 4, σ i c) = 0 :=
      (mul_eq_zero.mp h0).resolve_left (ne_of_gt hfac)
    have hdiag0 : ∑ i : Fin 4, bilin6 cl.S (σ i) (σ i) = 0 := by linarith
    have hall := (Finset.sum_eq_zero_iff_of_nonneg (fun i _ => compliance3d_ldlt_psd cl (σ i))).mp hdiag0
    intro i
    exact (compliance3d_ldlt_pd cl (σ i)).mp (hall i (Finset.mem_univ i))
  · intro hz
    have hs : (fun c => ∑ i : Fin 4, σ i c) = 0 := by
      funext c; simp [hz]
    unfold tetCompInner
    rw [hs]
    have hzero : ∀ i : Fin 4, bilin6 cl.S (σ i) (σ i) = 0 := fun i =>
      (compliance3d_ldlt_pd cl (σ i)).mpr (hz i)
    simp only [hzero, Finset.sum_const_zero, zero_add]
    have h0 : bilin6 cl.S 0 0 = 0 := by unfold bilin6; simp
    rw [h0, mul_zero]

/-- **Theorem 5.7 (`tet_p1_divergence_identity`):**
Exact 3D Tetrahedral Green / Divergence Theorem over `ℝ` with zero quadrature error:
for EVERY non-degenerate tetrahedron (`sixVol ≠ 0`), EVERY piecewise-affine symmetric 3D
stress `σ : Fin 4 → Voigt6`, and EVERY linear $P_1$ 3D displacement `u : Fin 4 → Vec3D`:
  `∫_T σ : ε(u) dV + ∫_T (div σ) · u dV = ∑_{f=0}^3 ∫_f (σ n_f) · u dS`. -/
theorem tet_p1_divergence_identity (T : TetGeom) (hV : T.sixVol ≠ 0)
    (σ : Fin 4 → Voigt6) (u : Fin 4 → Vec3D) :
    T.p1InternalWork σ u + T.p1VolumeWork (T.affineDiv σ) u =
      ∑ f : Fin 4, T.faceVirtualWork f σ u := by
  have hnorm_sum : ∀ c : Fin 3,
      T.faceNormal 0 c + T.faceNormal 1 c + T.faceNormal 2 c + T.faceNormal 3 c = 0 := by
    intro c
    have h := tet_face_normals_sum_zero T c
    simpa only [Fin.sum_univ_four] using h
  -- Rewrite LHS cleanly: T.vol / 4 = T.sixVol / 24, and gradLambda i c = -faceNormal i c / sixVol!
  -- So multiplying through by 24 cancels sixVol identically!
  have hLHS : T.p1InternalWork σ u + T.p1VolumeWork (T.affineDiv σ) u =
      -(1 / 24 : ℝ) *
        (∑ i : Fin 4, ∑ j : Fin 4,
          (dot3D (stressTraction3D (σ i) (T.faceNormal j)) (u j) +
           dot3D (stressTraction3D (σ i) (T.faceNormal i)) (u j))) := by
    unfold TetGeom.p1InternalWork TetGeom.p1VolumeWork TetGeom.vol TetGeom.p1Strain
      TetGeom.affineDiv TetGeom.gradLambda dot6 dot3D stressTraction3D
    simp only [Fin.sum_univ_six, Fin.sum_univ_four, voigt6, vec3d]
    field_simp [hV]
    ring
  rw [hLHS]
  -- On each face f (vertices a,b,c ≠ f), ∑_{f=0}^3 faceVirtualWork f σ u pairs every (i, j)
  -- with either i = j (3 faces contain vertex i -> coefficient 2/24 on each face: ∑_{f≠i} 2 ν_f = -2 ν_i!)
  -- or i ≠ j (2 faces contain edge {i, j} -> coefficient 1/24 on each face: ∑_{f≠i,j} ν_f = -(ν_i + ν_j)!)
  have hnu0 := hnorm_sum 0
  have hnu1 := hnorm_sum 1
  have hnu2 := hnorm_sum 2
  unfold TetGeom.faceVirtualWork stressTraction3D dot3D
  simp only [Fin.sum_univ_four, tetFaceVerts, vec3d]
  -- Eliminate faceNormal 3 c = -(faceNormal 0 c + faceNormal 1 c + faceNormal 2 c)
  have hn0 : T.faceNormal 3 0 = -(T.faceNormal 0 0 + T.faceNormal 1 0 + T.faceNormal 2 0) := by linarith
  have hn1 : T.faceNormal 3 1 = -(T.faceNormal 0 1 + T.faceNormal 1 1 + T.faceNormal 2 1) := by linarith
  have hn2 : T.faceNormal 3 2 = -(T.faceNormal 0 2 + T.faceNormal 1 2 + T.faceNormal 2 2) := by linarith
  rw [hn0, hn1, hn2]
  ring

/-- **Theorem 5.8 (`tet_equilibrium_virtual_work_identity`):**
If `div σ_T + b_T = 0` on a non-degenerate 3D tetrahedron, then
`∫_T σ_T : ε(u) dV = ∫_T b_T · u dV + ∑_{f=0}^3 ∫_f (σ_T n_f) · u dS`. -/
theorem tet_equilibrium_virtual_work_identity (T : TetGeom) (hV : T.sixVol ≠ 0)
    (σ : Fin 4 → Voigt6) (b : Vec3D) (u : Fin 4 → Vec3D)
    (heq : ∀ c : Fin 3, T.affineDiv σ c + b c = 0) :
    T.p1InternalWork σ u = T.p1VolumeWork b u + ∑ f : Fin 4, T.faceVirtualWork f σ u := by
  have hdiv := tet_p1_divergence_identity T hV σ u
  have hneg : T.p1VolumeWork (T.affineDiv σ) u = -T.p1VolumeWork b u := by
    unfold TetGeom.p1VolumeWork dot3D
    have h0 : T.affineDiv σ 0 = -b 0 := by linarith [heq 0]
    have h1 : T.affineDiv σ 1 = -b 1 := by linarith [heq 1]
    have h2 : T.affineDiv σ 2 = -b 2 := by linarith [heq 2]
    rw [h0, h1, h2]; ring
  linarith

/-! ### 3. Global 3D Tetrahedral Mesh, Pointwise $H(\mathrm{div})$ Continuity & Prager–Synge -/

/-- Componentwise boundary condition on a 3D triangular boundary face `f` with ordered vertices
`(v₀, v₁, v₂)`: either prescribed Dirichlet displacement or affine area-weighted Neumann
traction `(w₀, w₁, w₂) = 2 A_f (t̄₀, t̄₁, t̄₂)`. -/
inductive FaceCompBC3D
  | dirichlet : FaceCompBC3D
  | neumann (w0 w1 w2 : ℝ) : FaceCompBC3D

/-- Topological role of half-face `(t, f)` in a 3D tetrahedral mesh.
For `.interior mateT mateF p0 p1 p2`, `(p0, p1, p2) : Fin 3` specifies the bijection
mapping vertex `k` of face `(t, f)` to vertex `pk` of the opposing face `(mateT, mateF)`. -/
inductive HalfFaceRole3D (m : Nat)
  | interior (mateT : Fin m) (mateF : Fin 4) (p0 p1 p2 : Fin 3) : HalfFaceRole3D m
  | boundary (bcX bcY bcZ : FaceCompBC3D) : HalfFaceRole3D m

/-- Orientation-reversing (odd) permutation predicate on a triangular face vertex triple `(p0, p1, p2)`.
Across any interior face shared by two positively oriented 3D tetrahedra, the induced outward
counterclockwise face vertex orderings are necessarily opposite (odd permutations of one another),
which directly guarantees exact opposite area-weighted normals `ν' = -ν`. -/
def isOddPerm3 (p0 p1 p2 : Fin 3) : Prop :=
  (p0 = 0 ∧ p1 = 2 ∧ p2 = 1) ∨
  (p0 = 1 ∧ p1 = 0 ∧ p2 = 2) ∨
  (p0 = 2 ∧ p1 = 1 ∧ p2 = 0)

/-- Computable Boolean test for an orientation-reversing permutation of `{0, 1, 2}`. -/
def isOddPerm3Nat (p0 p1 p2 : Nat) : Bool :=
  (decide (p0 = 0) && decide (p1 = 2) && decide (p2 = 1)) ||
  (decide (p0 = 1) && decide (p1 = 0) && decide (p2 = 2)) ||
  (decide (p0 = 2) && decide (p1 = 1) && decide (p2 = 0))

lemma isOddPerm3_of_nat {p0 p1 p2 : Fin 3} (h : isOddPerm3Nat p0.val p1.val p2.val = true) :
    isOddPerm3 p0 p1 p2 := by
  unfold isOddPerm3Nat at h
  unfold isOddPerm3
  fin_cases p0 <;> fin_cases p1 <;> fin_cases p2 <;> simp_all

lemma isOddPerm3_distinct {p0 p1 p2 : Fin 3} (h : isOddPerm3 p0 p1 p2) :
    p0 ≠ p1 ∧ p1 ≠ p2 ∧ p0 ≠ p2 := by
  unfold isOddPerm3 at h
  rcases h with ⟨rfl, rfl, rfl⟩ | ⟨rfl, rfl, rfl⟩ | ⟨rfl, rfl, rfl⟩ <;> decide

/-- **Theorem 5.5b (`cross3D_odd_perm_neg`):**
An odd (orientation-reversing) permutation of a 3D triangle's vertices negates its exact
area-weighted outward normal: `ν' = -ν`. -/
theorem cross3D_odd_perm_neg (v v' : Fin 3 → Vec3D) (p0 p1 p2 : Fin 3)
    (hodd : isOddPerm3 p0 p1 p2)
    (h0 : v 0 = v' p0) (h1 : v 1 = v' p1) (h2 : v 2 = v' p2) (c : Fin 3) :
    cross3D (v' 1 - v' 0) (v' 2 - v' 0) c = -cross3D (v 1 - v 0) (v 2 - v 0) c := by
  unfold isOddPerm3 at hodd
  rcases hodd with ⟨rfl, rfl, rfl⟩ | ⟨rfl, rfl, rfl⟩ | ⟨rfl, rfl, rfl⟩ <;>
    rw [h0, h1, h2] <;> fin_cases c <;> simp [cross3D, vec3d, Pi.sub_apply] <;> ring

/-- Complete 3D $P_1$ tetrahedral continuum elasticity mesh with `n` nodes and `m` tetrahedra.
Note: `interior_symm` enforces exact combinatorial involution pairing with odd (orientation-reversing)
face permutations (guaranteeing `ν' = -ν` on every matched interior face). Non-overlapping geometric
realization of the mesh onto the physical domain `Ω` is an explicit hypothesis of the ambient
continuum model (`ContinuumElasticityModel3D`). -/
structure TetMesh3D (n m : Nat) where
  coords : Fin n → Vec3D
  vIdx : Fin m → Fin 4 → Fin n
  vol_pos : ∀ t : Fin m, 0 < ({ v := fun k => coords (vIdx t k) } : TetGeom).sixVol
  body : Fin m → Vec3D
  fix : Fin n → Fin 3 → Bool
  uBar : Fin n → Vec3D
  role : Fin m → Fin 4 → HalfFaceRole3D m
  interior_symm : ∀ (t : Fin m) (f : Fin 4) (t' : Fin m) (f' : Fin 4) (p0 p1 p2 : Fin 3),
    role t f = .interior t' f' p0 p1 p2 →
    ∃ q0 q1 q2 : Fin 3,
      role t' f' = .interior t f q0 q1 q2 ∧
      vIdx t (tetFaceVerts f 0) = vIdx t' (tetFaceVerts f' p0) ∧
      vIdx t (tetFaceVerts f 1) = vIdx t' (tetFaceVerts f' p1) ∧
      vIdx t (tetFaceVerts f 2) = vIdx t' (tetFaceVerts f' p2) ∧
      p0 ≠ p1 ∧ p1 ≠ p2 ∧ p0 ≠ p2 ∧ isOddPerm3 p0 p1 p2
  boundary_dirichlet_fixed : ∀ (t : Fin m) (f : Fin 4) (bcX bcY bcZ : FaceCompBC3D),
    role t f = .boundary bcX bcY bcZ →
    (bcX = .dirichlet → ∀ k : Fin 3, fix (vIdx t (tetFaceVerts f k)) 0 = true) ∧
    (bcY = .dirichlet → ∀ k : Fin 3, fix (vIdx t (tetFaceVerts f k)) 1 = true) ∧
    (bcZ = .dirichlet → ∀ k : Fin 3, fix (vIdx t (tetFaceVerts f k)) 2 = true)

def TetMesh3D.tet {n m : Nat} (M : TetMesh3D n m) (t : Fin m) : TetGeom :=
  { v := fun k => M.coords (M.vIdx t k) }

/-- **Theorem 5.5c (`tetMesh3D_interior_face_opposite_normal`):**
On any matched interior face `(t, f) ↔ (t', f')` of a `TetMesh3D`, the two area-weighted outward
face normals are exact negatives: `ν_{t',f'} = -ν_{t,f}`. -/
theorem tetMesh3D_interior_face_opposite_normal {n m : Nat} (M : TetMesh3D n m)
    (t : Fin m) (f : Fin 4) (t' : Fin m) (f' : Fin 4) (p0 p1 p2 : Fin 3)
    (hr : M.role t f = .interior t' f' p0 p1 p2) (c : Fin 3) :
    (M.tet t').faceNormal f' c = -((M.tet t).faceNormal f c) := by
  rcases M.interior_symm t f t' f' p0 p1 p2 hr with ⟨_, _, _, _, hv0, hv1, hv2, _, _, _, hodd⟩
  exact cross3D_odd_perm_neg
    (fun k => M.coords (M.vIdx t (tetFaceVerts f k)))
    (fun k => M.coords (M.vIdx t' (tetFaceVerts f' k)))
    p0 p1 p2 hodd (congrArg M.coords hv0) (congrArg M.coords hv1) (congrArg M.coords hv2) c

def TetMesh3D.tetDisp {n m : Nat} (M : TetMesh3D n m) (u : Fin n → Vec3D) (t : Fin m) :
    Fin 4 → Vec3D :=
  fun k => u (M.vIdx t k)

/-- Piecewise-affine 3D stress field type on `m` tetrahedra. -/
abbrev MeshStress3D (m : Nat) := Fin m → Fin 4 → Voigt6

/-- Constant-per-tet primal stress `σ_h = C ε(u_h)` embedded into `MeshStress3D m`. -/
def TetMesh3D.primalStress {n m : Nat} (M : TetMesh3D n m) (C : Mat6) (u : Fin n → Vec3D) :
    MeshStress3D m :=
  fun t _ => matVec6 C ((M.tet t).p1Strain (M.tetDisp u t))

def TetMesh3D.KinAdmissible {n m : Nat} (M : TetMesh3D n m) (u : Fin n → Vec3D) : Prop :=
  ∀ (i : Fin n) (c : Fin 3), M.fix i c = true → u i c = M.uBar i c

def TetMesh3D.HomogeneousDirichlet {n m : Nat} (M : TetMesh3D n m) : Prop :=
  ∀ (i : Fin n) (c : Fin 3), M.fix i c = true → M.uBar i c = 0

/-- Exact 3D mesh compliance bilinear form `∑_t ∫_{T_t} σ : S τ dV`. -/
def mesh3DCompInner {n m : Nat} (M : TetMesh3D n m) (S : Mat6) (σ τ : MeshStress3D m) : ℝ :=
  ∑ t : Fin m, tetCompInner (M.tet t) S (σ t) (τ t)

/-- Componentwise face traction work integral `∫_f w(x) · u_c(x) dS` for affine area-weighted
traction `(w0, w1, w2)` and linear displacement `(u0, u1, u2)`. -/
def faceCompWork3D (w0 w1 w2 u0 u1 u2 : ℝ) : ℝ :=
  (1 / 24 : ℝ) *
    (2 * (w0 * u0 + w1 * u1 + w2 * u2) +
     (w0 * u1 + w1 * u0 + w1 * u2 + w2 * u1 + w2 * u0 + w0 * u2))

def faceNeumannCompWork3D (bc : FaceCompBC3D) (u0 u1 u2 : ℝ) : ℝ :=
  match bc with
  | .dirichlet => 0
  | .neumann w0 w1 w2 => faceCompWork3D w0 w1 w2 u0 u1 u2

def faceDirichletCompWork3D (bc : FaceCompBC3D) (w0 w1 w2 u0 u1 u2 : ℝ) : ℝ :=
  match bc with
  | .dirichlet => faceCompWork3D w0 w1 w2 u0 u1 u2
  | .neumann _ _ _ => 0

/-- Global 3D external work `L_ext(u)` (body forces + Neumann face tractions). -/
def mesh3DExternalWork {n m : Nat} (M : TetMesh3D n m) (u : Fin n → Vec3D) : ℝ :=
  ∑ t : Fin m,
    ((M.tet t).p1VolumeWork (M.body t) (M.tetDisp u t) +
      ∑ f : Fin 4,
        match M.role t f with
        | .interior _ _ _ _ _ => 0
        | .boundary bcX bcY bcZ =>
          let u0 := u (M.vIdx t (tetFaceVerts f 0))
          let u1 := u (M.vIdx t (tetFaceVerts f 1))
          let u2 := u (M.vIdx t (tetFaceVerts f 2))
          faceNeumannCompWork3D bcX (u0 0) (u1 0) (u2 0) +
          faceNeumannCompWork3D bcY (u0 1) (u1 1) (u2 1) +
          faceNeumannCompWork3D bcZ (u0 2) (u1 2) (u2 2))

/-- Global 3D Dirichlet boundary reaction work `D(σ̂, u)`. -/
def mesh3DDirichletWork {n m : Nat} (M : TetMesh3D n m) (σhat : MeshStress3D m)
    (u : Fin n → Vec3D) : ℝ :=
  ∑ t : Fin m, ∑ f : Fin 4,
    match M.role t f with
    | .interior _ _ _ _ _ => 0
    | .boundary bcX bcY bcZ =>
      let ν := (M.tet t).faceNormal f
      let t0 := stressTraction3D (σhat t (tetFaceVerts f 0)) ν
      let t1 := stressTraction3D (σhat t (tetFaceVerts f 1)) ν
      let t2 := stressTraction3D (σhat t (tetFaceVerts f 2)) ν
      let u0 := u (M.vIdx t (tetFaceVerts f 0))
      let u1 := u (M.vIdx t (tetFaceVerts f 1))
      let u2 := u (M.vIdx t (tetFaceVerts f 2))
      faceDirichletCompWork3D bcX (t0 0) (t1 0) (t2 0) (u0 0) (u1 0) (u2 0) +
      faceDirichletCompWork3D bcY (t0 1) (t1 1) (t2 1) (u0 1) (u1 1) (u2 1) +
      faceDirichletCompWork3D bcZ (t0 2) (t1 2) (t2 2) (u0 2) (u1 2) (u2 2)

/-- Static equilibrium (`H(div)`-admissibility) of a 3D piecewise-affine stress field `σ̂`:
1. Elementwise divergence equilibrium `div σ̂_T + b_T = 0` on every tetrahedron;
2. Opposite vertex tractions on every matched interior triangular face;
3. Exact vertex traction matching on every Neumann boundary face component. -/
structure Mesh3DEquilibrated {n m : Nat} (M : TetMesh3D n m) (σhat : MeshStress3D m) : Prop where
  elem_div : ∀ (t : Fin m) (c : Fin 3), (M.tet t).affineDiv (σhat t) c + M.body t c = 0
  interior_traction : ∀ (t : Fin m) (f : Fin 4) (t' : Fin m) (f' : Fin 4) (p0 p1 p2 : Fin 3),
    M.role t f = .interior t' f' p0 p1 p2 →
    (∀ c : Fin 3,
      stressTraction3D (σhat t (tetFaceVerts f 0)) ((M.tet t).faceNormal f) c +
      stressTraction3D (σhat t' (tetFaceVerts f' p0)) ((M.tet t').faceNormal f') c = 0) ∧
    (∀ c : Fin 3,
      stressTraction3D (σhat t (tetFaceVerts f 1)) ((M.tet t).faceNormal f) c +
      stressTraction3D (σhat t' (tetFaceVerts f' p1)) ((M.tet t').faceNormal f') c = 0) ∧
    (∀ c : Fin 3,
      stressTraction3D (σhat t (tetFaceVerts f 2)) ((M.tet t).faceNormal f) c +
      stressTraction3D (σhat t' (tetFaceVerts f' p2)) ((M.tet t').faceNormal f') c = 0)
  neumann_bc : ∀ (t : Fin m) (f : Fin 4) (bcX bcY bcZ : FaceCompBC3D),
    M.role t f = .boundary bcX bcY bcZ →
    (∀ w0 w1 w2, bcX = .neumann w0 w1 w2 →
      stressTraction3D (σhat t (tetFaceVerts f 0)) ((M.tet t).faceNormal f) 0 = w0 ∧
      stressTraction3D (σhat t (tetFaceVerts f 1)) ((M.tet t).faceNormal f) 0 = w1 ∧
      stressTraction3D (σhat t (tetFaceVerts f 2)) ((M.tet t).faceNormal f) 0 = w2) ∧
    (∀ w0 w1 w2, bcY = .neumann w0 w1 w2 →
      stressTraction3D (σhat t (tetFaceVerts f 0)) ((M.tet t).faceNormal f) 1 = w0 ∧
      stressTraction3D (σhat t (tetFaceVerts f 1)) ((M.tet t).faceNormal f) 1 = w1 ∧
      stressTraction3D (σhat t (tetFaceVerts f 2)) ((M.tet t).faceNormal f) 1 = w2) ∧
    (∀ w0 w1 w2, bcZ = .neumann w0 w1 w2 →
      stressTraction3D (σhat t (tetFaceVerts f 0)) ((M.tet t).faceNormal f) 2 = w0 ∧
      stressTraction3D (σhat t (tetFaceVerts f 1)) ((M.tet t).faceNormal f) 2 = w1 ∧
      stressTraction3D (σhat t (tetFaceVerts f 2)) ((M.tet t).faceNormal f) 2 = w2)

/-- **Theorem 5.9 (`mesh3d_pointwise_Hdiv_continuity`):**
Vertex traction balance on a 3D triangular face implies exact pointwise 3D normal-traction
continuity `t_T(ξ) + t_{T'}(ξ) = 0` at EVERY barycentric coordinate `(ξ₀, ξ₁, ξ₂)` on the face! -/
theorem mesh3d_pointwise_Hdiv_continuity {n m : Nat} (M : TetMesh3D n m)
    (σhat : MeshStress3D m) (heq : Mesh3DEquilibrated M σhat)
    (t : Fin m) (f : Fin 4) (t' : Fin m) (f' : Fin 4) (p0 p1 p2 : Fin 3)
    (hrole : M.role t f = .interior t' f' p0 p1 p2)
    (ξ0 ξ1 ξ2 : ℝ) (c : Fin 3) :
    let ν := (M.tet t).faceNormal f
    let ν' := (M.tet t').faceNormal f'
    (ξ0 * stressTraction3D (σhat t (tetFaceVerts f 0)) ν c +
     ξ1 * stressTraction3D (σhat t (tetFaceVerts f 1)) ν c +
     ξ2 * stressTraction3D (σhat t (tetFaceVerts f 2)) ν c) +
    (ξ0 * stressTraction3D (σhat t' (tetFaceVerts f' p0)) ν' c +
     ξ1 * stressTraction3D (σhat t' (tetFaceVerts f' p1)) ν' c +
     ξ2 * stressTraction3D (σhat t' (tetFaceVerts f' p2)) ν' c) = 0 := by
  rcases heq.interior_traction t f t' f' p0 p1 p2 hrole with ⟨h0, h1, h2⟩
  have a0 : stressTraction3D (σhat t' (tetFaceVerts f' p0)) ((M.tet t').faceNormal f') c =
      -stressTraction3D (σhat t (tetFaceVerts f 0)) ((M.tet t).faceNormal f) c := by linarith [h0 c]
  have a1 : stressTraction3D (σhat t' (tetFaceVerts f' p1)) ((M.tet t').faceNormal f') c =
      -stressTraction3D (σhat t (tetFaceVerts f 1)) ((M.tet t).faceNormal f) c := by linarith [h1 c]
  have a2 : stressTraction3D (σhat t' (tetFaceVerts f' p2)) ((M.tet t').faceNormal f') c =
      -stressTraction3D (σhat t (tetFaceVerts f 2)) ((M.tet t).faceNormal f) c := by linarith [h2 c]
  dsimp only
  rw [a0, a1, a2]
  ring

private lemma faceVirtualWork_perm_sum_zero {t0 t1 t2 t0' t1' t2' : Vec3D}
    {u0 u1 u2 : Vec3D}
    (h0 : ∀ c : Fin 3, t0 c + t0' c = 0)
    (h1 : ∀ c : Fin 3, t1 c + t1' c = 0)
    (h2 : ∀ c : Fin 3, t2 c + t2' c = 0) :
    (1 / 24 : ℝ) *
      (2 * (dot3D t0 u0 + dot3D t1 u1 + dot3D t2 u2) +
       (dot3D t0 u1 + dot3D t1 u0 + dot3D t1 u2 + dot3D t2 u1 + dot3D t2 u0 + dot3D t0 u2)) +
    (1 / 24 : ℝ) *
      (2 * (dot3D t0' u0 + dot3D t1' u1 + dot3D t2' u2) +
       (dot3D t0' u1 + dot3D t1' u0 + dot3D t1' u2 + dot3D t2' u1 + dot3D t2' u0 + dot3D t0' u2)) = 0 := by
  unfold dot3D
  have a0 : t0' 0 = -t0 0 := by linarith [h0 0]
  have a1 : t0' 1 = -t0 1 := by linarith [h0 1]
  have a2 : t0' 2 = -t0 2 := by linarith [h0 2]
  have b0 : t1' 0 = -t1 0 := by linarith [h1 0]
  have b1 : t1' 1 = -t1 1 := by linarith [h1 1]
  have b2 : t1' 2 = -t1 2 := by linarith [h1 2]
  have c0 : t2' 0 = -t2 0 := by linarith [h2 0]
  have c1 : t2' 1 = -t2 1 := by linarith [h2 1]
  have c2 : t2' 2 = -t2 2 := by linarith [h2 2]
  rw [a0, a1, a2, b0, b1, b2, c0, c1, c2]; ring

private lemma faceVirtualWork_reordered (w0 w1 w2 u0 u1 u2 : Vec3D)
    (p0 p1 p2 : Fin 3) (h01 : p0 ≠ p1) (h12 : p1 ≠ p2) (h02 : p0 ≠ p2) :
    let w : Fin 3 → Vec3D := ![w0, w1, w2]
    let u : Fin 3 → Vec3D := ![u0, u1, u2]
    (2 * (dot3D (w p0) (u p0) + dot3D (w p1) (u p1) + dot3D (w p2) (u p2)) +
      (dot3D (w p0) (u p1) + dot3D (w p1) (u p0) +
       dot3D (w p1) (u p2) + dot3D (w p2) (u p1) +
       dot3D (w p2) (u p0) + dot3D (w p0) (u p2))) =
    (2 * (dot3D w0 u0 + dot3D w1 u1 + dot3D w2 u2) +
      (dot3D w0 u1 + dot3D w1 u0 +
       dot3D w1 u2 + dot3D w2 u1 +
       dot3D w2 u0 + dot3D w0 u2)) := by
  fin_cases p0 <;> fin_cases p1 <;> fin_cases p2 <;> simp_all <;> ring

/-- **Theorem 5.10 (`mesh3d_interelement_traction_cancellation`):**
Sum of interior face virtual work across all matched 3D triangular half-faces cancels
identically to zero via involution pairing. -/
theorem mesh3d_interelement_traction_cancellation {n m : Nat} (M : TetMesh3D n m)
    (σhat : MeshStress3D m) (heq : Mesh3DEquilibrated M σhat) (u : Fin n → Vec3D) :
    ∑ t : Fin m, ∑ f : Fin 4,
      (match M.role t f with
       | .interior _ _ _ _ _ => (M.tet t).faceVirtualWork f (σhat t) (M.tetDisp u t)
       | .boundary _ _ _ => 0) = 0 := by
  let term : Fin m × Fin 4 → ℝ := fun tf =>
    match M.role tf.1 tf.2 with
    | .interior _ _ _ _ _ => (M.tet tf.1).faceVirtualWork tf.2 (σhat tf.1) (M.tetDisp u tf.1)
    | .boundary _ _ _ => 0
  let mate : Fin m × Fin 4 → Fin m × Fin 4 := fun tf =>
    match M.role tf.1 tf.2 with
    | .interior t' f' _ _ _ => (t', f')
    | .boundary _ _ _ => tf
  have hmate_invol : ∀ tf : Fin m × Fin 4, mate (mate tf) = tf := by
    intro ⟨t, f⟩
    dsimp only [mate]
    cases h : M.role t f with
    | boundary bcX bcY bcZ => simp [h]
    | interior t' f' p0 p1 p2 =>
      rcases M.interior_symm t f t' f' p0 p1 p2 h with ⟨q0, q1, q2, h', _⟩
      simp [h']
  have hpair_zero : ∀ tf : Fin m × Fin 4, term tf + term (mate tf) = 0 := by
    intro ⟨t, f⟩
    dsimp only [term, mate]
    cases h : M.role t f with
    | boundary bcX bcY bcZ => simp [h]
    | interior t' f' p0 p1 p2 =>
      rcases M.interior_symm t f t' f' p0 p1 p2 h with ⟨q0, q1, q2, h', hv0, hv1, hv2, hp01, hp12, hp02, _⟩
      simp only [h']
      have htr := heq.interior_traction t f t' f' p0 p1 p2 h
      -- Express faceVirtualWork on (t', f') in terms of the permuted vertices (p0, p1, p2)
      let w0' := stressTraction3D (σhat t' (tetFaceVerts f' 0)) ((M.tet t').faceNormal f')
      let w1' := stressTraction3D (σhat t' (tetFaceVerts f' 1)) ((M.tet t').faceNormal f')
      let w2' := stressTraction3D (σhat t' (tetFaceVerts f' 2)) ((M.tet t').faceNormal f')
      let u0' := u (M.vIdx t' (tetFaceVerts f' 0))
      let u1' := u (M.vIdx t' (tetFaceVerts f' 1))
      let u2' := u (M.vIdx t' (tetFaceVerts f' 2))
      have hperm := faceVirtualWork_reordered w0' w1' w2' u0' u1' u2' p0 p1 p2 hp01 hp12 hp02
      have hwp : ∀ k : Fin 3, ![w0', w1', w2'] k =
          stressTraction3D (σhat t' (tetFaceVerts f' k)) ((M.tet t').faceNormal f') := by
        intro k; fin_cases k <;> rfl
      have hup : ∀ k : Fin 3, ![u0', u1', u2'] k = u (M.vIdx t' (tetFaceVerts f' k)) := by
        intro k; fin_cases k <;> rfl
      have hfw' : (M.tet t').faceVirtualWork f' (σhat t') (M.tetDisp u t') =
          (1 / 24 : ℝ) *
            (2 * (dot3D (stressTraction3D (σhat t' (tetFaceVerts f' p0)) ((M.tet t').faceNormal f'))
                        (u (M.vIdx t (tetFaceVerts f 0))) +
                  dot3D (stressTraction3D (σhat t' (tetFaceVerts f' p1)) ((M.tet t').faceNormal f'))
                        (u (M.vIdx t (tetFaceVerts f 1))) +
                  dot3D (stressTraction3D (σhat t' (tetFaceVerts f' p2)) ((M.tet t').faceNormal f'))
                        (u (M.vIdx t (tetFaceVerts f 2)))) +
             (dot3D (stressTraction3D (σhat t' (tetFaceVerts f' p0)) ((M.tet t').faceNormal f'))
                    (u (M.vIdx t (tetFaceVerts f 1))) +
              dot3D (stressTraction3D (σhat t' (tetFaceVerts f' p1)) ((M.tet t').faceNormal f'))
                    (u (M.vIdx t (tetFaceVerts f 0))) +
              dot3D (stressTraction3D (σhat t' (tetFaceVerts f' p1)) ((M.tet t').faceNormal f'))
                    (u (M.vIdx t (tetFaceVerts f 2))) +
              dot3D (stressTraction3D (σhat t' (tetFaceVerts f' p2)) ((M.tet t').faceNormal f'))
                    (u (M.vIdx t (tetFaceVerts f 1))) +
              dot3D (stressTraction3D (σhat t' (tetFaceVerts f' p2)) ((M.tet t').faceNormal f'))
                    (u (M.vIdx t (tetFaceVerts f 0))) +
              dot3D (stressTraction3D (σhat t' (tetFaceVerts f' p0)) ((M.tet t').faceNormal f'))
                    (u (M.vIdx t (tetFaceVerts f 2))))) := by
        unfold TetGeom.faceVirtualWork TetMesh3D.tetDisp
        dsimp only [] at hperm ⊢
        rw [hwp p0, hwp p1, hwp p2, hup p0, hup p1, hup p2, ← hv0, ← hv1, ← hv2] at hperm
        change (1 / 24 : ℝ) * (2 * (dot3D w0' u0' + dot3D w1' u1' + dot3D w2' u2') +
          (dot3D w0' u1' + dot3D w1' u0' + dot3D w1' u2' + dot3D w2' u1' + dot3D w2' u0' + dot3D w0' u2')) = _
        rw [← hperm]
      rw [hfw']
      unfold TetGeom.faceVirtualWork TetMesh3D.tetDisp
      exact faceVirtualWork_perm_sum_zero htr.1 htr.2.1 htr.2.2
  have hsum_mate : ∑ tf : Fin m × Fin 4, term (mate tf) = ∑ tf : Fin m × Fin 4, term tf :=
    Fintype.sum_equiv (Equiv.ofBijective mate ⟨Function.Involutive.injective hmate_invol,
      Function.Involutive.surjective hmate_invol⟩) _ _ (fun _ => rfl)
  have h2 : (∑ tf : Fin m × Fin 4, term tf) + (∑ tf : Fin m × Fin 4, term (mate tf)) = 0 := by
    rw [← Finset.sum_add_distrib]
    exact Finset.sum_eq_zero (fun tf _ => hpair_zero tf)
  have hflat : ∑ t : Fin m, ∑ f : Fin 4, term (t, f) = ∑ tf : Fin m × Fin 4, term tf :=
    (Fintype.sum_prod_type term).symm
  rw [hsum_mate] at h2
  linarith

/-- **Theorem 5.11 (`mesh3d_equilibrated_virtual_work`):**
Global 3D virtual work identity for any equilibrated piecewise-affine stress `σ̂` and any
conforming $P_1$ 3D displacement `u`:
  `∑_t ∫_{T_t} σ̂ : ε(u) dV = L_ext(u) + D(σ̂, u)`. -/
theorem mesh3d_equilibrated_virtual_work {n m : Nat} (M : TetMesh3D n m)
    (σhat : MeshStress3D m) (heq : Mesh3DEquilibrated M σhat) (u : Fin n → Vec3D) :
    (∑ t : Fin m, (M.tet t).p1InternalWork (σhat t) (M.tetDisp u t)) =
      mesh3DExternalWork M u + mesh3DDirichletWork M σhat u := by
  have helem : ∀ t : Fin m, (M.tet t).p1InternalWork (σhat t) (M.tetDisp u t) =
      (M.tet t).p1VolumeWork (M.body t) (M.tetDisp u t) +
      ∑ f : Fin 4, (M.tet t).faceVirtualWork f (σhat t) (M.tetDisp u t) :=
    fun t => tet_equilibrium_virtual_work_identity (M.tet t) (ne_of_gt (M.vol_pos t))
      (σhat t) (M.body t) (M.tetDisp u t) (heq.elem_div t)
  simp_rw [helem]
  have hcancel := mesh3d_interelement_traction_cancellation M σhat heq u
  have hsplit : ∀ (t : Fin m) (f : Fin 4),
      (M.tet t).faceVirtualWork f (σhat t) (M.tetDisp u t) =
      (match M.role t f with
       | .interior _ _ _ _ _ => (M.tet t).faceVirtualWork f (σhat t) (M.tetDisp u t)
       | .boundary _ _ _ => 0) +
      (match M.role t f with
       | .interior _ _ _ _ _ => 0
       | .boundary bcX bcY bcZ =>
         let u0 := u (M.vIdx t (tetFaceVerts f 0))
         let u1 := u (M.vIdx t (tetFaceVerts f 1))
         let u2 := u (M.vIdx t (tetFaceVerts f 2))
         faceNeumannCompWork3D bcX (u0 0) (u1 0) (u2 0) +
         faceNeumannCompWork3D bcY (u0 1) (u1 1) (u2 1) +
         faceNeumannCompWork3D bcZ (u0 2) (u1 2) (u2 2)) +
      (match M.role t f with
       | .interior _ _ _ _ _ => 0
       | .boundary bcX bcY bcZ =>
         let ν := (M.tet t).faceNormal f
         let t0 := stressTraction3D (σhat t (tetFaceVerts f 0)) ν
         let t1 := stressTraction3D (σhat t (tetFaceVerts f 1)) ν
         let t2 := stressTraction3D (σhat t (tetFaceVerts f 2)) ν
         let u0 := u (M.vIdx t (tetFaceVerts f 0))
         let u1 := u (M.vIdx t (tetFaceVerts f 1))
         let u2 := u (M.vIdx t (tetFaceVerts f 2))
         faceDirichletCompWork3D bcX (t0 0) (t1 0) (t2 0) (u0 0) (u1 0) (u2 0) +
         faceDirichletCompWork3D bcY (t0 1) (t1 1) (t2 1) (u0 1) (u1 1) (u2 1) +
         faceDirichletCompWork3D bcZ (t0 2) (t1 2) (t2 2) (u0 2) (u1 2) (u2 2)) := by
    intro t f
    cases h : M.role t f with
    | interior t' f' p0 p1 p2 => simp
    | boundary bcX bcY bcZ =>
      rcases heq.neumann_bc t f bcX bcY bcZ h with ⟨hX, hY, hZ⟩
      have hc : ∀ (bc : FaceCompBC3D) (a0 a1 a2 b0 b1 b2 : ℝ),
          (∀ w0 w1 w2, bc = .neumann w0 w1 w2 → a0 = w0 ∧ a1 = w1 ∧ a2 = w2) →
          faceNeumannCompWork3D bc b0 b1 b2 + faceDirichletCompWork3D bc a0 a1 a2 b0 b1 b2 =
          faceCompWork3D a0 a1 a2 b0 b1 b2 := by
        intro bc a0 a1 a2 b0 b1 b2 hbc
        cases bc with
        | dirichlet => simp [faceNeumannCompWork3D, faceDirichletCompWork3D]
        | neumann w0 w1 w2 =>
          rcases hbc w0 w1 w2 rfl with ⟨rfl, rfl, rfl⟩
          simp [faceNeumannCompWork3D, faceDirichletCompWork3D]
      have h0 := hc bcX _ _ _ (u (M.vIdx t (tetFaceVerts f 0)) 0) (u (M.vIdx t (tetFaceVerts f 1)) 0)
        (u (M.vIdx t (tetFaceVerts f 2)) 0) hX
      have h1 := hc bcY _ _ _ (u (M.vIdx t (tetFaceVerts f 0)) 1) (u (M.vIdx t (tetFaceVerts f 1)) 1)
        (u (M.vIdx t (tetFaceVerts f 2)) 1) hY
      have h2 := hc bcZ _ _ _ (u (M.vIdx t (tetFaceVerts f 0)) 2) (u (M.vIdx t (tetFaceVerts f 1)) 2)
        (u (M.vIdx t (tetFaceVerts f 2)) 2) hZ
      dsimp only
      rw [zero_add]
      have htot :
          (faceNeumannCompWork3D bcX (u (M.vIdx t (tetFaceVerts f 0)) 0)
              (u (M.vIdx t (tetFaceVerts f 1)) 0) (u (M.vIdx t (tetFaceVerts f 2)) 0) +
           faceNeumannCompWork3D bcY (u (M.vIdx t (tetFaceVerts f 0)) 1)
              (u (M.vIdx t (tetFaceVerts f 1)) 1) (u (M.vIdx t (tetFaceVerts f 2)) 1) +
           faceNeumannCompWork3D bcZ (u (M.vIdx t (tetFaceVerts f 0)) 2)
              (u (M.vIdx t (tetFaceVerts f 1)) 2) (u (M.vIdx t (tetFaceVerts f 2)) 2)) +
          (faceDirichletCompWork3D bcX
              (stressTraction3D (σhat t (tetFaceVerts f 0)) ((M.tet t).faceNormal f) 0)
              (stressTraction3D (σhat t (tetFaceVerts f 1)) ((M.tet t).faceNormal f) 0)
              (stressTraction3D (σhat t (tetFaceVerts f 2)) ((M.tet t).faceNormal f) 0)
              (u (M.vIdx t (tetFaceVerts f 0)) 0) (u (M.vIdx t (tetFaceVerts f 1)) 0)
              (u (M.vIdx t (tetFaceVerts f 2)) 0) +
           faceDirichletCompWork3D bcY
              (stressTraction3D (σhat t (tetFaceVerts f 0)) ((M.tet t).faceNormal f) 1)
              (stressTraction3D (σhat t (tetFaceVerts f 1)) ((M.tet t).faceNormal f) 1)
              (stressTraction3D (σhat t (tetFaceVerts f 2)) ((M.tet t).faceNormal f) 1)
              (u (M.vIdx t (tetFaceVerts f 0)) 1) (u (M.vIdx t (tetFaceVerts f 1)) 1)
              (u (M.vIdx t (tetFaceVerts f 2)) 1) +
           faceDirichletCompWork3D bcZ
              (stressTraction3D (σhat t (tetFaceVerts f 0)) ((M.tet t).faceNormal f) 2)
              (stressTraction3D (σhat t (tetFaceVerts f 1)) ((M.tet t).faceNormal f) 2)
              (stressTraction3D (σhat t (tetFaceVerts f 2)) ((M.tet t).faceNormal f) 2)
              (u (M.vIdx t (tetFaceVerts f 0)) 2) (u (M.vIdx t (tetFaceVerts f 1)) 2)
              (u (M.vIdx t (tetFaceVerts f 2)) 2)) =
          faceCompWork3D
            (stressTraction3D (σhat t (tetFaceVerts f 0)) ((M.tet t).faceNormal f) 0)
            (stressTraction3D (σhat t (tetFaceVerts f 1)) ((M.tet t).faceNormal f) 0)
            (stressTraction3D (σhat t (tetFaceVerts f 2)) ((M.tet t).faceNormal f) 0)
            (u (M.vIdx t (tetFaceVerts f 0)) 0) (u (M.vIdx t (tetFaceVerts f 1)) 0)
            (u (M.vIdx t (tetFaceVerts f 2)) 0) +
          faceCompWork3D
            (stressTraction3D (σhat t (tetFaceVerts f 0)) ((M.tet t).faceNormal f) 1)
            (stressTraction3D (σhat t (tetFaceVerts f 1)) ((M.tet t).faceNormal f) 1)
            (stressTraction3D (σhat t (tetFaceVerts f 2)) ((M.tet t).faceNormal f) 1)
            (u (M.vIdx t (tetFaceVerts f 0)) 1) (u (M.vIdx t (tetFaceVerts f 1)) 1)
            (u (M.vIdx t (tetFaceVerts f 2)) 1) +
          faceCompWork3D
            (stressTraction3D (σhat t (tetFaceVerts f 0)) ((M.tet t).faceNormal f) 2)
            (stressTraction3D (σhat t (tetFaceVerts f 1)) ((M.tet t).faceNormal f) 2)
            (stressTraction3D (σhat t (tetFaceVerts f 2)) ((M.tet t).faceNormal f) 2)
            (u (M.vIdx t (tetFaceVerts f 0)) 2) (u (M.vIdx t (tetFaceVerts f 1)) 2)
            (u (M.vIdx t (tetFaceVerts f 2)) 2) := by linarith
      rw [htot]
      unfold TetGeom.faceVirtualWork TetMesh3D.tetDisp faceCompWork3D dot3D
      dsimp only
      ring
  have hsum_faces : ∀ t : Fin m,
      (∑ f : Fin 4, (M.tet t).faceVirtualWork f (σhat t) (M.tetDisp u t)) =
      (∑ f : Fin 4,
        match M.role t f with
        | .interior _ _ _ _ _ => (M.tet t).faceVirtualWork f (σhat t) (M.tetDisp u t)
        | .boundary _ _ _ => 0) +
      (∑ f : Fin 4,
        match M.role t f with
        | .interior _ _ _ _ _ => 0
        | .boundary bcX bcY bcZ =>
          let u0 := u (M.vIdx t (tetFaceVerts f 0))
          let u1 := u (M.vIdx t (tetFaceVerts f 1))
          let u2 := u (M.vIdx t (tetFaceVerts f 2))
          faceNeumannCompWork3D bcX (u0 0) (u1 0) (u2 0) +
          faceNeumannCompWork3D bcY (u0 1) (u1 1) (u2 1) +
          faceNeumannCompWork3D bcZ (u0 2) (u1 2) (u2 2)) +
      (∑ f : Fin 4,
        match M.role t f with
        | .interior _ _ _ _ _ => 0
        | .boundary bcX bcY bcZ =>
          let ν := (M.tet t).faceNormal f
          let t0 := stressTraction3D (σhat t (tetFaceVerts f 0)) ν
          let t1 := stressTraction3D (σhat t (tetFaceVerts f 1)) ν
          let t2 := stressTraction3D (σhat t (tetFaceVerts f 2)) ν
          let u0 := u (M.vIdx t (tetFaceVerts f 0))
          let u1 := u (M.vIdx t (tetFaceVerts f 1))
          let u2 := u (M.vIdx t (tetFaceVerts f 2))
          faceDirichletCompWork3D bcX (t0 0) (t1 0) (t2 0) (u0 0) (u1 0) (u2 0) +
          faceDirichletCompWork3D bcY (t0 1) (t1 1) (t2 1) (u0 1) (u1 1) (u2 1) +
          faceDirichletCompWork3D bcZ (t0 2) (t1 2) (t2 2) (u0 2) (u1 2) (u2 2)) := by
    intro t
    calc ∑ f : Fin 4, (M.tet t).faceVirtualWork f (σhat t) (M.tetDisp u t)
        = ∑ f : Fin 4,
            (((match M.role t f with
               | .interior _ _ _ _ _ => (M.tet t).faceVirtualWork f (σhat t) (M.tetDisp u t)
               | .boundary _ _ _ => 0) +
              (match M.role t f with
               | .interior _ _ _ _ _ => 0
               | .boundary bcX bcY bcZ =>
                 let u0 := u (M.vIdx t (tetFaceVerts f 0))
                 let u1 := u (M.vIdx t (tetFaceVerts f 1))
                 let u2 := u (M.vIdx t (tetFaceVerts f 2))
                 faceNeumannCompWork3D bcX (u0 0) (u1 0) (u2 0) +
                 faceNeumannCompWork3D bcY (u0 1) (u1 1) (u2 1) +
                 faceNeumannCompWork3D bcZ (u0 2) (u1 2) (u2 2))) +
              (match M.role t f with
               | .interior _ _ _ _ _ => 0
               | .boundary bcX bcY bcZ =>
                 let ν := (M.tet t).faceNormal f
                 let t0 := stressTraction3D (σhat t (tetFaceVerts f 0)) ν
                 let t1 := stressTraction3D (σhat t (tetFaceVerts f 1)) ν
                 let t2 := stressTraction3D (σhat t (tetFaceVerts f 2)) ν
                 let u0 := u (M.vIdx t (tetFaceVerts f 0))
                 let u1 := u (M.vIdx t (tetFaceVerts f 1))
                 let u2 := u (M.vIdx t (tetFaceVerts f 2))
                 faceDirichletCompWork3D bcX (t0 0) (t1 0) (t2 0) (u0 0) (u1 0) (u2 0) +
                 faceDirichletCompWork3D bcY (t0 1) (t1 1) (t2 1) (u0 1) (u1 1) (u2 1) +
                 faceDirichletCompWork3D bcZ (t0 2) (t1 2) (t2 2) (u0 2) (u1 2) (u2 2))) :=
          Finset.sum_congr rfl (fun f _ => hsplit t f)
      _ = _ := by rw [Finset.sum_add_distrib, Finset.sum_add_distrib]
  simp_rw [hsum_faces]
  rw [Finset.sum_add_distrib, Finset.sum_add_distrib, Finset.sum_add_distrib]
  unfold mesh3DExternalWork mesh3DDirichletWork
  rw [Finset.sum_add_distrib]
  linarith

/-- Primal stress inner product equals exact 3D virtual work `∑_t ∫_{T_t} σ̂ : ε(u) dV`. -/
lemma mesh3DCompInner_primal_eq_virtualWork {n m : Nat} (M : TetMesh3D n m) (cl : ComplianceLDLT3D)
    (u : Fin n → Vec3D) (σhat : MeshStress3D m) :
    mesh3DCompInner M cl.S (M.primalStress cl.C u) σhat =
      ∑ t : Fin m, (M.tet t).p1InternalWork (σhat t) (M.tetDisp u t) := by
  unfold mesh3DCompInner
  apply Finset.sum_congr rfl; intro t _
  unfold tetCompInner TetMesh3D.primalStress TetGeom.p1InternalWork TetGeom.vol
  set ε := (M.tet t).p1Strain (M.tetDisp u t)
  set Cε := matVec6 cl.C ε
  have hsym := compliance3d_ldlt_symm cl
  have hinv := (compliance3d_stiffness_inverse_symm cl).2.2
  have hbilin : ∀ τ : Voigt6, bilin6 cl.S Cε τ = dot6 τ ε := by
    intro τ
    have hcomm : bilin6 cl.S Cε τ = bilin6 cl.S τ Cε := by
      unfold bilin6
      rw [Finset.sum_comm]
      apply Finset.sum_congr rfl; intro j _
      apply Finset.sum_congr rfl; intro i _
      rw [hsym i j]; ring
    rw [hcomm]; exact hinv τ ε
  have hsum4 : (fun c : Fin 6 => ∑ _ : Fin 4, Cε c) = (4 : ℝ) • Cε := by
    funext c; simp [Pi.smul_apply, smul_eq_mul]
  have hlin_l : ∀ (a : ℝ) (x y : Voigt6), bilin6 cl.S (a • x) y = a * bilin6 cl.S x y := by
    intro a x y; unfold bilin6
    rw [Finset.mul_sum]; apply Finset.sum_congr rfl; intro i _
    rw [Finset.mul_sum]; apply Finset.sum_congr rfl; intro j _
    simp only [Pi.smul_apply, smul_eq_mul]; ring
  rw [hsum4, hlin_l, hbilin]
  simp_rw [hbilin]
  have hdot_sum : (∑ i : Fin 4, dot6 (σhat t i) ε) = dot6 (fun c => ∑ i : Fin 4, σhat t i c) ε := by
    unfold dot6
    rw [Finset.sum_comm]
    apply Finset.sum_congr rfl; intro c _
    rw [Finset.sum_mul]
  rw [hdot_sum]
  ring

/-- Concrete `ComplianceSpace` on 3D piecewise-affine tetrahedral stress fields `MeshStress3D m`. -/
def mesh3DComplianceSpace {n m : Nat} (M : TetMesh3D n m) (cl : ComplianceLDLT3D) :
    ComplianceSpace (MeshStress3D m) where
  a := mesh3DCompInner M cl.S
  symm := by
    intro σ τ
    unfold mesh3DCompInner tetCompInner
    apply Finset.sum_congr rfl; intro t _
    have hsym := compliance3d_ldlt_symm cl
    have hbilin : ∀ a b : Voigt6, bilin6 cl.S a b = bilin6 cl.S b a := by
      intro a b; unfold bilin6
      rw [Finset.sum_comm]
      apply Finset.sum_congr rfl; intro j _
      apply Finset.sum_congr rfl; intro i _
      rw [hsym i j]; ring
    congr 1; congr 1
    · apply Finset.sum_congr rfl; intro i _; exact hbilin _ _
    · exact hbilin _ _
  add_left := by
    intro σ₁ σ₂ τ
    unfold mesh3DCompInner tetCompInner
    rw [← Finset.sum_add_distrib]
    apply Finset.sum_congr rfl; intro t _
    have hadd : ∀ a b c : Voigt6, bilin6 cl.S (a + b) c = bilin6 cl.S a c + bilin6 cl.S b c := by
      intro a b c; unfold bilin6
      rw [← Finset.sum_add_distrib]; apply Finset.sum_congr rfl; intro i _
      rw [← Finset.sum_add_distrib]; apply Finset.sum_congr rfl; intro j _
      simp only [Pi.add_apply]; ring
    have hsum : (fun c : Fin 6 => ∑ i : Fin 4, (σ₁ + σ₂) t i c) =
        (fun c => ∑ i : Fin 4, σ₁ t i c) + (fun c => ∑ i : Fin 4, σ₂ t i c) := by
      funext c; simp [Pi.add_apply, Finset.sum_add_distrib]
    rw [hsum, hadd]
    have hdiag : (∑ i : Fin 4, bilin6 cl.S ((σ₁ + σ₂) t i) (τ t i)) =
        (∑ i : Fin 4, bilin6 cl.S (σ₁ t i) (τ t i)) + (∑ i : Fin 4, bilin6 cl.S (σ₂ t i) (τ t i)) := by
      rw [← Finset.sum_add_distrib]; apply Finset.sum_congr rfl; intro i _
      exact hadd (σ₁ t i) (σ₂ t i) (τ t i)
    rw [hdiag]; ring
  smul_left := by
    intro c σ τ
    unfold mesh3DCompInner tetCompInner
    rw [Finset.mul_sum]
    apply Finset.sum_congr rfl; intro t _
    have hsmul : ∀ a b : Voigt6, bilin6 cl.S (c • a) b = c * bilin6 cl.S a b := by
      intro a b; unfold bilin6
      rw [Finset.mul_sum]; apply Finset.sum_congr rfl; intro i _
      rw [Finset.mul_sum]; apply Finset.sum_congr rfl; intro j _
      simp only [Pi.smul_apply, smul_eq_mul]; ring
    have hsum : (fun j : Fin 6 => ∑ i : Fin 4, (c • σ) t i j) =
        c • (fun j => ∑ i : Fin 4, σ t i j) := by
      funext j; simp [Pi.smul_apply, smul_eq_mul, Finset.mul_sum]
    rw [hsum, hsmul]
    have hdiag : (∑ i : Fin 4, bilin6 cl.S ((c • σ) t i) (τ t i)) =
        c * (∑ i : Fin 4, bilin6 cl.S (σ t i) (τ t i)) := by
      rw [Finset.mul_sum]; apply Finset.sum_congr rfl; intro i _; exact hsmul (σ t i) (τ t i)
    rw [hdiag]; ring
  nonneg := by
    intro σ
    unfold mesh3DCompInner
    exact Finset.sum_nonneg (fun t _ => (tet_affine_energy_pos_def (M.tet t) cl (M.vol_pos t) (σ t)).1)

/-- **Theorem 5.12 (`mesh3d_compliance_space_pd`):**
Strict positive definiteness of the 3D piecewise-affine stress compliance space. -/
theorem mesh3d_compliance_space_pd {n m : Nat} (M : TetMesh3D n m) (cl : ComplianceLDLT3D) :
    (mesh3DComplianceSpace M cl).PosDef := by
  intro σ h0
  change ∑ t : Fin m, tetCompInner (M.tet t) cl.S (σ t) (σ t) = 0 at h0
  have hall := (Finset.sum_eq_zero_iff_of_nonneg (fun t _ =>
    (tet_affine_energy_pos_def (M.tet t) cl (M.vol_pos t) (σ t)).1)).mp h0
  funext t i c
  have ht := (tet_affine_energy_pos_def (M.tet t) cl (M.vol_pos t) (σ t)).2.mp
    (hall t (Finset.mem_univ t)) i
  exact congrFun ht c

/-- 3D ambient continuum elasticity model (which can be discharged directly by
`HilbertElasticityProblem` via Mathlib's `LaxMilgram`). -/
structure ContinuumElasticityModel3D {n m : Nat} (M : TetMesh3D n m) (cl : ComplianceLDLT3D)
    (u_h : Fin n → Vec3D) (σhat : MeshStress3D m) (E : Type*) [AddCommGroup E] [Module ℝ E] where
  cs : ComplianceSpace E
  ι : MeshStress3D m →ₗ[ℝ] E
  ι_isometry : ∀ σ τ : MeshStress3D m, cs.a (ι σ) (ι τ) = mesh3DCompInner M cl.S σ τ
  σstar : E
  L_star : ℝ
  D_star : ℝ
  weak_star_h : cs.a σstar (ι (M.primalStress cl.C u_h)) = mesh3DExternalWork M u_h + D_star
  weak_star_hat : cs.a σstar (ι σhat) = L_star + mesh3DDirichletWork M σhat M.uBar
  clapeyron : cs.a σstar σstar = L_star + D_star

lemma mesh3DDirichletWork_eq_uBar {n m : Nat} (M : TetMesh3D n m) (σhat : MeshStress3D m)
    (u : Fin n → Vec3D) (hkin : M.KinAdmissible u) :
    mesh3DDirichletWork M σhat u = mesh3DDirichletWork M σhat M.uBar := by
  unfold mesh3DDirichletWork
  apply Finset.sum_congr rfl; intro t _
  apply Finset.sum_congr rfl; intro f _
  cases h : M.role t f with
  | interior _ _ _ _ _ => rfl
  | boundary bcX bcY bcZ =>
    rcases M.boundary_dirichlet_fixed t f bcX bcY bcZ h with ⟨hX, hY, hZ⟩
    have hc : ∀ (bc : FaceCompBC3D) (c : Fin 3) (w0 w1 w2 : ℝ),
        (bc = .dirichlet → ∀ k : Fin 3, M.fix (M.vIdx t (tetFaceVerts f k)) c = true) →
        faceDirichletCompWork3D bc w0 w1 w2
          (u (M.vIdx t (tetFaceVerts f 0)) c)
          (u (M.vIdx t (tetFaceVerts f 1)) c)
          (u (M.vIdx t (tetFaceVerts f 2)) c) =
        faceDirichletCompWork3D bc w0 w1 w2
          (M.uBar (M.vIdx t (tetFaceVerts f 0)) c)
          (M.uBar (M.vIdx t (tetFaceVerts f 1)) c)
          (M.uBar (M.vIdx t (tetFaceVerts f 2)) c) := by
      intro bc c w0 w1 w2 hf
      cases bc with
      | neumann _ _ _ => rfl
      | dirichlet =>
        have hf' := hf rfl
        simp [faceDirichletCompWork3D, hkin _ c (hf' 0), hkin _ c (hf' 1), hkin _ c (hf' 2)]
    dsimp only
    rw [hc bcX 0 _ _ _ hX, hc bcY 1 _ _ _ hY, hc bcZ 2 _ _ _ hZ]

lemma mesh3DDirichletWork_zero_of_homogeneous {n m : Nat} (M : TetMesh3D n m)
    (σhat : MeshStress3D m) (hhom : M.HomogeneousDirichlet) :
    mesh3DDirichletWork M σhat M.uBar = 0 := by
  unfold mesh3DDirichletWork
  apply Finset.sum_eq_zero; intro t _
  apply Finset.sum_eq_zero; intro f _
  cases h : M.role t f with
  | interior _ _ _ _ _ => rfl
  | boundary bcX bcY bcZ =>
    rcases M.boundary_dirichlet_fixed t f bcX bcY bcZ h with ⟨hX, hY, hZ⟩
    have hc : ∀ (bc : FaceCompBC3D) (c : Fin 3) (w0 w1 w2 : ℝ),
        (bc = .dirichlet → ∀ k : Fin 3, M.fix (M.vIdx t (tetFaceVerts f k)) c = true) →
        faceDirichletCompWork3D bc w0 w1 w2
          (M.uBar (M.vIdx t (tetFaceVerts f 0)) c)
          (M.uBar (M.vIdx t (tetFaceVerts f 1)) c)
          (M.uBar (M.vIdx t (tetFaceVerts f 2)) c) = 0 := by
      intro bc c w0 w1 w2 hf
      cases bc with
      | neumann _ _ _ => rfl
      | dirichlet =>
        have hf' := hf rfl
        simp [faceDirichletCompWork3D, faceCompWork3D,
          hhom _ c (hf' 0), hhom _ c (hf' 1), hhom _ c (hf' 2)]
    dsimp only
    rw [hc bcX 0 _ _ _ hX, hc bcY 1 _ _ _ hY, hc bcZ 2 _ _ _ hZ]; ring

/-- **Theorem 5.13 (`mesh3d_prager_synge_continuum_certification`):**
Master 3D tetrahedral discrete-to-continuum Prager–Synge certification theorem: certifies exact
3D orthogonality, hypercircle identity, error bounds, and two-sided potential & strain-energy
brackets for any ambient 3D continuum elasticity model. -/
theorem mesh3d_prager_synge_continuum_certification {n m : Nat}
    (M : TetMesh3D n m) (cl : ComplianceLDLT3D)
    (u_h : Fin n → Vec3D) (σhat : MeshStress3D m)
    (hkin : M.KinAdmissible u_h) (heq : Mesh3DEquilibrated M σhat)
    {E : Type*} [AddCommGroup E] [Module ℝ E]
    (mod : ContinuumElasticityModel3D M cl u_h σhat E) :
    let σh := M.primalStress cl.C u_h
    let errSq := mesh3DCompInner M cl.S (σh - σhat) (σh - σhat)
    let U_primal := (1 / 2 : ℝ) * mesh3DCompInner M cl.S σh σh - mesh3DExternalWork M u_h
    let L_dual := mesh3DDirichletWork M σhat M.uBar - (1 / 2 : ℝ) * mesh3DCompInner M cl.S σhat σhat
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
      mesh3DExternalWork M u_h + mesh3DDirichletWork M σhat M.uBar := by
    rw [mod.ι_isometry, mesh3DCompInner_primal_eq_virtualWork,
        mesh3d_equilibrated_virtual_work M σhat heq u_h,
        mesh3DDirichletWork_eq_uBar M σhat u_h hkin]
  have hpot := mod.cs.prager_synge_potential_energy_bracket
    mod.σstar (mod.ι σh) (mod.ι σhat)
    (mesh3DExternalWork M u_h) mod.L_star (mesh3DDirichletWork M σhat M.uBar) mod.D_star
    hvw mod.weak_star_h mod.weak_star_hat mod.clapeyron
  rcases hpot with ⟨horth, hL, hU, _, _, hgap⟩
  have herr : mod.cs.normSq (mod.ι σh - mod.ι σhat) =
      mesh3DCompInner M cl.S (σh - σhat) (σh - σhat) := by
    unfold ComplianceSpace.normSq; rw [← map_sub, mod.ι_isometry]
  have hnh : mod.cs.normSq (mod.ι σh) = mesh3DCompInner M cl.S σh σh := mod.ι_isometry σh σh
  have hnhat : mod.cs.normSq (mod.ι σhat) = mesh3DCompInner M cl.S σhat σhat := mod.ι_isometry σhat σhat
  have hhyp := mod.cs.prager_synge_hypercircle_identity mod.σstar (mod.ι σh) (mod.ι σhat) horth
  have hbnd := mod.cs.prager_synge_guaranteed_error_bounds mod.σstar (mod.ι σh) (mod.ι σhat) horth
  rw [herr] at hhyp hbnd hgap
  rw [hnh] at hU hgap
  rw [hnhat] at hL hgap
  refine ⟨horth, hhyp, hbnd.1, hbnd.2.1, hL, hU, hgap, ?_⟩
  intro hhom hD0
  have hDhat0 := mesh3DDirichletWork_zero_of_homogeneous M σhat hhom
  have hEeq : (1 / 2 : ℝ) * mod.cs.normSq mod.σstar =
      -((1 / 2 : ℝ) * mod.cs.normSq mod.σstar - mod.L_star) := by
    unfold ComplianceSpace.normSq; linarith [mod.clapeyron]
  constructor <;> linarith

end

end ContinuumFEM
