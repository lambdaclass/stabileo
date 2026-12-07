import ContinuumFEM.Tet3D

/-!
# 3D Conforming Quadratic ($P_2$) Tetrahedral Elasticity & Piecewise-Affine Strongly-Symmetric $H(\mathrm{div})$

Sibling module to `ContinuumFEM.Tet3D` reusing its shared 3D geometry (`TetGeom`), 6-component
Voigt stress/strain (`Voigt6`, `Mat6`), exact $6\times 6$ $LDL^\top$ compliance (`ComplianceLDLT3D`),
exact 3D affine compliance inner product (`tetCompInner`), stress field type (`MeshStress3D`), and
boundary-condition types (`FaceCompBC3D`, `HalfFaceRole3D`).

Upgrades the 3D primal displacement space from 4-node linear $P_1$ to **10-node conforming
quadratic ($P_2$) tetrahedra** (4 corners + 6 edge midpoints), which provides full rigid-body
rotation orthogonality on local vertex patches for 3D strongly-symmetric $H(\mathrm{div})$
equilibration on Alfeld 4-subtet splits while keeping the equilibrated dual stress $\hat{\sigma}$
piecewise-affine $\mathcal{P}_1(T; \mathrm{Sym}_3)$:

- **Exact 3D $P_2$ Green / Divergence Theorem (`tet_p2_divergence_identity`)** over `ℝ` with zero
  quadrature error (proved via a clean scalar divergence lemma applied row-by-row to symmetric `σ`),
- **`tet_p2_p1_special_case`**: exact reduction to `tet_p1_divergence_identity` when edge midpoints
  are linear vertex averages,
- **`mesh3d_p2_interelement_traction_cancellation`**: exact involution cancellation across matched
  interior triangular faces with odd (orientation-reversing) face permutations and shared 6-node
  face traces (3 corners + 3 edge midpoints),
- **`mesh3d_p2_equilibrated_virtual_work`** and **`mesh3d_p2_prager_synge_continuum_certification`**:
  master 3D $P_2$ discrete-to-continuum Prager–Synge hypercircle, error-bound, and energy-bracket
  certification theorem.
-/

namespace ContinuumFEM

open scoped BigOperators
noncomputable section

/-! ### 1. Canonical 10-Node Tetrahedron Edge & Face-Midpoint Combinatorics -/

/-- Canonical 6 edges of a tetrahedron in lexicographic endpoint order:
`0:(0,1), 1:(0,2), 2:(0,3), 3:(1,2), 4:(1,3), 5:(2,3)`. -/
def tetEdgeEndpoints : Fin 6 → Fin 4 × Fin 4
  | ⟨0, _⟩ => (0, 1)
  | ⟨1, _⟩ => (0, 2)
  | ⟨2, _⟩ => (0, 3)
  | ⟨3, _⟩ => (1, 2)
  | ⟨4, _⟩ => (1, 3)
  | ⟨5, _⟩ => (2, 3)

/-- Symmetric edge index lookup between distinct vertices `i ≠ j` of a tetrahedron. -/
def tetEdgeBetween : Fin 4 → Fin 4 → Fin 6
  | ⟨0, _⟩, ⟨1, _⟩ => 0 | ⟨1, _⟩, ⟨0, _⟩ => 0
  | ⟨0, _⟩, ⟨2, _⟩ => 1 | ⟨2, _⟩, ⟨0, _⟩ => 1
  | ⟨0, _⟩, ⟨3, _⟩ => 2 | ⟨3, _⟩, ⟨0, _⟩ => 2
  | ⟨1, _⟩, ⟨2, _⟩ => 3 | ⟨2, _⟩, ⟨1, _⟩ => 3
  | ⟨1, _⟩, ⟨3, _⟩ => 4 | ⟨3, _⟩, ⟨1, _⟩ => 4
  | ⟨2, _⟩, ⟨3, _⟩ => 5 | ⟨3, _⟩, ⟨2, _⟩ => 5
  | _, _ => 0

/-- Edge index on triangular face `f : Fin 4` opposite local face vertex `k : Fin 3`,
connecting `tetFaceVerts f (k+1)` and `tetFaceVerts f (k+2)`. Under any face vertex bijection
`(p0, p1, p2)`, edge `k` maps to edge `p k`! -/
def tetFaceEdge : Fin 4 → Fin 3 → Fin 6
  | ⟨0, _⟩, ⟨0, _⟩ => 5 | ⟨0, _⟩, ⟨1, _⟩ => 4 | ⟨0, _⟩, ⟨2, _⟩ => 3
  | ⟨1, _⟩, ⟨0, _⟩ => 5 | ⟨1, _⟩, ⟨1, _⟩ => 1 | ⟨1, _⟩, ⟨2, _⟩ => 2
  | ⟨2, _⟩, ⟨0, _⟩ => 4 | ⟨2, _⟩, ⟨1, _⟩ => 2 | ⟨2, _⟩, ⟨2, _⟩ => 0
  | ⟨3, _⟩, ⟨0, _⟩ => 3 | ⟨3, _⟩, ⟨1, _⟩ => 0 | ⟨3, _⟩, ⟨2, _⟩ => 1

/-! ### 2. Exact 3D $P_2$ Strain, Work Integrals & Divergence Theorem -/

/-- Exact scalar gradient component `∂_{ax} v_{comp}` of a 10-node $P_2$ tetrahedron displacement
`(u, m)` evaluated at corner `k : Fin 4`:
`∇v(v_k) = 3 u_k ∇λ_k + ∑_{j≠k} (4 m_{kj} - u_j) ∇λ_j` written directly without `if` branching. -/
def TetGeom.p2CornerGrad (T : TetGeom) (u : Fin 4 → Vec3D) (m : Fin 6 → Vec3D)
    (k : Fin 4) (comp ax : Fin 3) : ℝ :=
  match k with
  | ⟨0, _⟩ =>
    3 * u 0 comp * T.gradLambda 0 ax +
    (4 * m 0 comp - u 1 comp) * T.gradLambda 1 ax +
    (4 * m 1 comp - u 2 comp) * T.gradLambda 2 ax +
    (4 * m 2 comp - u 3 comp) * T.gradLambda 3 ax
  | ⟨1, _⟩ =>
    (4 * m 0 comp - u 0 comp) * T.gradLambda 0 ax +
    3 * u 1 comp * T.gradLambda 1 ax +
    (4 * m 3 comp - u 2 comp) * T.gradLambda 2 ax +
    (4 * m 4 comp - u 3 comp) * T.gradLambda 3 ax
  | ⟨2, _⟩ =>
    (4 * m 1 comp - u 0 comp) * T.gradLambda 0 ax +
    (4 * m 3 comp - u 1 comp) * T.gradLambda 1 ax +
    3 * u 2 comp * T.gradLambda 2 ax +
    (4 * m 5 comp - u 3 comp) * T.gradLambda 3 ax
  | ⟨3, _⟩ =>
    (4 * m 2 comp - u 0 comp) * T.gradLambda 0 ax +
    (4 * m 4 comp - u 1 comp) * T.gradLambda 1 ax +
    (4 * m 5 comp - u 2 comp) * T.gradLambda 2 ax +
    3 * u 3 comp * T.gradLambda 3 ax

/-- Exact Voigt engineering strain `ε(v) = (∂_x v_x, ∂_y v_y, ∂_z v_z, γ_yz, γ_xz, γ_xy)` of a
10-node quadratic $P_2$ displacement `(u : Fin 4 → Vec3D, m : Fin 6 → Vec3D)` evaluated at corner
vertex `k : Fin 4`. Since `v` is quadratic, `ε(v)` is affine on `T` and uniquely determined by its
4 corner tensors! -/
def TetGeom.p2StrainAtVertex (T : TetGeom) (u : Fin 4 → Vec3D) (m : Fin 6 → Vec3D)
    (k : Fin 4) : Voigt6 :=
  voigt6
    (T.p2CornerGrad u m k 0 0)
    (T.p2CornerGrad u m k 1 1)
    (T.p2CornerGrad u m k 2 2)
    (T.p2CornerGrad u m k 1 2 + T.p2CornerGrad u m k 2 1)
    (T.p2CornerGrad u m k 0 2 + T.p2CornerGrad u m k 2 0)
    (T.p2CornerGrad u m k 0 1 + T.p2CornerGrad u m k 1 0)

/-- Exact volume internal virtual work `∫_T σ : ε(v) dV` for affine symmetric 3D stress `σ` and
10-node quadratic $P_2$ displacement `(u, m)`, using the exact affine-affine tetrahedron mass
formula `(V_T / 20)(∑_k σ_k : ε_k + (∑_k σ_k) : (∑_k ε_k))` (`V_T / 20 = sixVol / 120`). -/
def TetGeom.p2InternalWork (T : TetGeom) (σ : Fin 4 → Voigt6)
    (u : Fin 4 → Vec3D) (m : Fin 6 → Vec3D) : ℝ :=
  let ε := T.p2StrainAtVertex u m
  (T.sixVol / 120) *
    ((∑ k : Fin 4, dot6 (σ k) (ε k)) +
      dot6 (fun c => ∑ k : Fin 4, σ k c) (fun c => ∑ k : Fin 4, ε k c))

/-- Exact volume body-force virtual work `∫_T b · v dV` for constant body force `b` and 10-node
quadratic $P_2$ displacement `(u, m)`: since `∫_T λ_i(2λ_i-1) dV = -V_T/20` and
`∫_T 4λ_iλ_j dV = V_T/5`, we have `∫_T b · v dV = (sixVol / 120) * b · (4 ∑_e m_e - ∑_k u_k)`. -/
def TetGeom.p2VolumeWork (T : TetGeom) (b : Vec3D)
    (u : Fin 4 → Vec3D) (m : Fin 6 → Vec3D) : ℝ :=
  (T.sixVol / 120) *
    dot3D b (fun c => 4 * (∑ e : Fin 6, m e c) - (∑ k : Fin 4, u k c))

/-- Exact degree-3 componentwise triangular face traction work `∫_F w(x) · v_c(x) dS` for affine
area-weighted traction `(t0, t1, t2) = 2 A_F (τ_0, τ_1, τ_2)` and 6-node quadratic face displacement
`(u0, u1, u2; m0, m1, m2)` (where `m_k` is the midpoint of the face edge opposite local vertex `k`).
Manifestly symmetric under all 6 permutations of `(0, 1, 2)`! -/
def faceCompWork3DP2 (t0 t1 t2 u0 u1 u2 m0 m1 m2 : ℝ) : ℝ :=
  (1 / 120 : ℝ) *
    (2 * (t0 * u0 + t1 * u1 + t2 * u2) -
     (t0 * (u1 + u2) + t1 * (u2 + u0) + t2 * (u0 + u1)) +
     8 * (t0 * (m1 + m2) + t1 * (m2 + m0) + t2 * (m0 + m1)) +
     4 * (t0 * m0 + t1 * m1 + t2 * m2))

/-- Exact 3D vector face virtual work `∫_F (σ n_F) · v dS` on face `f` of tetrahedron `T` for
affine 3D stress `σ` and 10-node $P_2$ displacement `(u, m)`. -/
def TetGeom.faceVirtualWorkP2 (T : TetGeom) (f : Fin 4) (σ : Fin 4 → Voigt6)
    (u : Fin 4 → Vec3D) (m : Fin 6 → Vec3D) : ℝ :=
  let ν := T.faceNormal f
  let i0 := tetFaceVerts f 0
  let i1 := tetFaceVerts f 1
  let i2 := tetFaceVerts f 2
  let t0 := stressTraction3D (σ i0) ν
  let t1 := stressTraction3D (σ i1) ν
  let t2 := stressTraction3D (σ i2) ν
  let e0 := tetFaceEdge f 0
  let e1 := tetFaceEdge f 1
  let e2 := tetFaceEdge f 2
  faceCompWork3DP2 (t0 0) (t1 0) (t2 0) (u i0 0) (u i1 0) (u i2 0) (m e0 0) (m e1 0) (m e2 0) +
  faceCompWork3DP2 (t0 1) (t1 1) (t2 1) (u i0 1) (u i1 1) (u i2 1) (m e0 1) (m e1 1) (m e2 1) +
  faceCompWork3DP2 (t0 2) (t1 2) (t2 2) (u i0 2) (u i1 2) (u i2 2) (m e0 2) (m e1 2) (m e2 2)

private def scalarCornerGrad (ν : Fin 4 → Vec3D) (u : Fin 4 → ℝ) (m : Fin 6 → ℝ)
    (k : Fin 4) (a : Fin 3) : ℝ :=
  match k with
  | ⟨0, _⟩ => -(3 * u 0 * ν 0 a + (4 * m 0 - u 1) * ν 1 a + (4 * m 1 - u 2) * ν 2 a + (4 * m 2 - u 3) * ν 3 a)
  | ⟨1, _⟩ => -((4 * m 0 - u 0) * ν 0 a + 3 * u 1 * ν 1 a + (4 * m 3 - u 2) * ν 2 a + (4 * m 4 - u 3) * ν 3 a)
  | ⟨2, _⟩ => -((4 * m 1 - u 0) * ν 0 a + (4 * m 3 - u 1) * ν 1 a + 3 * u 2 * ν 2 a + (4 * m 5 - u 3) * ν 3 a)
  | ⟨3, _⟩ => -((4 * m 2 - u 0) * ν 0 a + (4 * m 4 - u 1) * ν 1 a + (4 * m 5 - u 2) * ν 2 a + 3 * u 3 * ν 3 a)

/-- Scalar divergence identity on a tetrahedron (after clearing `sixVol / 120`): for ANY affine
3D vector field `s : Fin 4 → Vec3D`, ANY balanced face-normal quadruple `∑_f ν_f = 0`, and ANY
scalar 10-node $P_2$ function `(u : Fin 4 → ℝ, m : Fin 6 → ℝ)`:
`120 * (∫_T s · ∇w dV + ∫_T (div s) w dV) = 120 * ∑_f ∫_{F_f} (s · n_f) w dS`. -/
private lemma tet_p2_scalar_div_identity (s ν : Fin 4 → Vec3D)
    (hν0 : ν 0 0 + ν 1 0 + ν 2 0 + ν 3 0 = 0)
    (hν1 : ν 0 1 + ν 1 1 + ν 2 1 + ν 3 1 = 0)
    (hν2 : ν 0 2 + ν 1 2 + ν 2 2 + ν 3 2 = 0)
    (u : Fin 4 → ℝ) (m : Fin 6 → ℝ) :
    let g : Fin 4 → Vec3D := fun k a => scalarCornerGrad ν u m k a
    let divS : ℝ := -(∑ i : Fin 4, dot3D (s i) (ν i))
    ((∑ k : Fin 4, dot3D (s k) (g k)) +
      dot3D (fun a => ∑ k : Fin 4, s k a) (fun a => ∑ k : Fin 4, g k a)) +
      divS * (4 * (∑ e : Fin 6, m e) - (∑ k : Fin 4, u k)) =
    ∑ f : Fin 4,
      (2 * (dot3D (s (tetFaceVerts f 0)) (ν f) * u (tetFaceVerts f 0) +
            dot3D (s (tetFaceVerts f 1)) (ν f) * u (tetFaceVerts f 1) +
            dot3D (s (tetFaceVerts f 2)) (ν f) * u (tetFaceVerts f 2)) -
       (dot3D (s (tetFaceVerts f 0)) (ν f) * (u (tetFaceVerts f 1) + u (tetFaceVerts f 2)) +
        dot3D (s (tetFaceVerts f 1)) (ν f) * (u (tetFaceVerts f 2) + u (tetFaceVerts f 0)) +
        dot3D (s (tetFaceVerts f 2)) (ν f) * (u (tetFaceVerts f 0) + u (tetFaceVerts f 1))) +
       8 * (dot3D (s (tetFaceVerts f 0)) (ν f) * (m (tetFaceEdge f 1) + m (tetFaceEdge f 2)) +
            dot3D (s (tetFaceVerts f 1)) (ν f) * (m (tetFaceEdge f 2) + m (tetFaceEdge f 0)) +
            dot3D (s (tetFaceVerts f 2)) (ν f) * (m (tetFaceEdge f 0) + m (tetFaceEdge f 1))) +
       4 * (dot3D (s (tetFaceVerts f 0)) (ν f) * m (tetFaceEdge f 0) +
            dot3D (s (tetFaceVerts f 1)) (ν f) * m (tetFaceEdge f 1) +
            dot3D (s (tetFaceVerts f 2)) (ν f) * m (tetFaceEdge f 2))) := by
  dsimp only [dot3D]
  simp only [Fin.sum_univ_four, Fin.sum_univ_six, scalarCornerGrad, tetFaceVerts, tetFaceEdge]
  have hn0 : ν 3 0 = -(ν 0 0 + ν 1 0 + ν 2 0) := by linarith
  have hn1 : ν 3 1 = -(ν 0 1 + ν 1 1 + ν 2 1) := by linarith
  have hn2 : ν 3 2 = -(ν 0 2 + ν 1 2 + ν 2 2) := by linarith
  rw [hn0, hn1, hn2]
  ring

/-- **Theorem 7.1 (`tet_p2_divergence_identity`):**
Exact 3D Tetrahedral $P_2$ Green / Divergence Theorem over `ℝ` with zero quadrature error:
for EVERY non-degenerate tetrahedron (`sixVol ≠ 0`), EVERY piecewise-affine symmetric 3D stress
`σ : Fin 4 → Voigt6`, and EVERY 10-node quadratic $P_2$ displacement `(u, m)`:
  `∫_T σ : ε(v) dV + ∫_T (div σ) · v dV = ∑_{f=0}^3 ∫_f (σ n_f) · v dS`. -/
theorem tet_p2_divergence_identity (T : TetGeom) (hV : T.sixVol ≠ 0)
    (σ : Fin 4 → Voigt6) (u : Fin 4 → Vec3D) (m : Fin 6 → Vec3D) :
    T.p2InternalWork σ u m + T.p2VolumeWork (T.affineDiv σ) u m =
      ∑ f : Fin 4, T.faceVirtualWorkP2 f σ u m := by
  have hν : ∀ c : Fin 3,
      T.faceNormal 0 c + T.faceNormal 1 c + T.faceNormal 2 c + T.faceNormal 3 c = 0 := by
    intro c; simpa only [Fin.sum_univ_four] using tet_face_normals_sum_zero T c
  let row0 : Fin 4 → Vec3D := fun k => vec3d (σ k 0) (σ k 5) (σ k 4)
  let row1 : Fin 4 → Vec3D := fun k => vec3d (σ k 5) (σ k 1) (σ k 3)
  let row2 : Fin 4 → Vec3D := fun k => vec3d (σ k 4) (σ k 3) (σ k 2)
  have h0 := tet_p2_scalar_div_identity row0 T.faceNormal (hν 0) (hν 1) (hν 2) (fun k => u k 0) (fun e => m e 0)
  have h1 := tet_p2_scalar_div_identity row1 T.faceNormal (hν 0) (hν 1) (hν 2) (fun k => u k 1) (fun e => m e 1)
  have h2 := tet_p2_scalar_div_identity row2 T.faceNormal (hν 0) (hν 1) (hν 2) (fun k => u k 2) (fun e => m e 2)
  have hcg : ∀ (k : Fin 4) (c a : Fin 3),
      T.p2CornerGrad u m k c a = scalarCornerGrad T.faceNormal (fun j => u j c) (fun e => m e c) k a / T.sixVol := by
    intro k c a
    fin_cases k <;> unfold TetGeom.p2CornerGrad scalarCornerGrad TetGeom.gradLambda <;> ring
  have hsum :
      120 * (T.p2InternalWork σ u m + T.p2VolumeWork (T.affineDiv σ) u m) =
      120 * (∑ f : Fin 4, T.faceVirtualWorkP2 f σ u m) := by
    have hLHS : 120 * (T.p2InternalWork σ u m + T.p2VolumeWork (T.affineDiv σ) u m) =
        (((∑ k : Fin 4, dot3D (row0 k) (scalarCornerGrad T.faceNormal (fun j => u j 0) (fun e => m e 0) k)) +
          dot3D (fun a => ∑ k : Fin 4, row0 k a) (fun a => ∑ k : Fin 4, scalarCornerGrad T.faceNormal (fun j => u j 0) (fun e => m e 0) k a)) +
          (-(∑ i : Fin 4, dot3D (row0 i) (T.faceNormal i))) * (4 * (∑ e : Fin 6, m e 0) - (∑ k : Fin 4, u k 0))) +
        (((∑ k : Fin 4, dot3D (row1 k) (scalarCornerGrad T.faceNormal (fun j => u j 1) (fun e => m e 1) k)) +
          dot3D (fun a => ∑ k : Fin 4, row1 k a) (fun a => ∑ k : Fin 4, scalarCornerGrad T.faceNormal (fun j => u j 1) (fun e => m e 1) k a)) +
          (-(∑ i : Fin 4, dot3D (row1 i) (T.faceNormal i))) * (4 * (∑ e : Fin 6, m e 1) - (∑ k : Fin 4, u k 1))) +
        (((∑ k : Fin 4, dot3D (row2 k) (scalarCornerGrad T.faceNormal (fun j => u j 2) (fun e => m e 2) k)) +
          dot3D (fun a => ∑ k : Fin 4, row2 k a) (fun a => ∑ k : Fin 4, scalarCornerGrad T.faceNormal (fun j => u j 2) (fun e => m e 2) k a)) +
          (-(∑ i : Fin 4, dot3D (row2 i) (T.faceNormal i))) * (4 * (∑ e : Fin 6, m e 2) - (∑ k : Fin 4, u k 2))) := by
      unfold TetGeom.p2InternalWork TetGeom.p2VolumeWork TetGeom.p2StrainAtVertex
        TetGeom.affineDiv TetGeom.gradLambda dot6 dot3D
      simp only [hcg]
      dsimp only [row0, row1, row2]
      simp only [Fin.sum_univ_six, Fin.sum_univ_four, voigt6, vec3d]
      field_simp [hV]
      ring
    have hRHS : 120 * (∑ f : Fin 4, T.faceVirtualWorkP2 f σ u m) =
        (∑ f : Fin 4,
          (2 * (dot3D (row0 (tetFaceVerts f 0)) (T.faceNormal f) * u (tetFaceVerts f 0) 0 +
                dot3D (row0 (tetFaceVerts f 1)) (T.faceNormal f) * u (tetFaceVerts f 1) 0 +
                dot3D (row0 (tetFaceVerts f 2)) (T.faceNormal f) * u (tetFaceVerts f 2) 0) -
           (dot3D (row0 (tetFaceVerts f 0)) (T.faceNormal f) * (u (tetFaceVerts f 1) 0 + u (tetFaceVerts f 2) 0) +
            dot3D (row0 (tetFaceVerts f 1)) (T.faceNormal f) * (u (tetFaceVerts f 2) 0 + u (tetFaceVerts f 0) 0) +
            dot3D (row0 (tetFaceVerts f 2)) (T.faceNormal f) * (u (tetFaceVerts f 0) 0 + u (tetFaceVerts f 1) 0)) +
           8 * (dot3D (row0 (tetFaceVerts f 0)) (T.faceNormal f) * (m (tetFaceEdge f 1) 0 + m (tetFaceEdge f 2) 0) +
                dot3D (row0 (tetFaceVerts f 1)) (T.faceNormal f) * (m (tetFaceEdge f 2) 0 + m (tetFaceEdge f 0) 0) +
                dot3D (row0 (tetFaceVerts f 2)) (T.faceNormal f) * (m (tetFaceEdge f 0) 0 + m (tetFaceEdge f 1) 0)) +
           4 * (dot3D (row0 (tetFaceVerts f 0)) (T.faceNormal f) * m (tetFaceEdge f 0) 0 +
                dot3D (row0 (tetFaceVerts f 1)) (T.faceNormal f) * m (tetFaceEdge f 1) 0 +
                dot3D (row0 (tetFaceVerts f 2)) (T.faceNormal f) * m (tetFaceEdge f 2) 0))) +
        (∑ f : Fin 4,
          (2 * (dot3D (row1 (tetFaceVerts f 0)) (T.faceNormal f) * u (tetFaceVerts f 0) 1 +
                dot3D (row1 (tetFaceVerts f 1)) (T.faceNormal f) * u (tetFaceVerts f 1) 1 +
                dot3D (row1 (tetFaceVerts f 2)) (T.faceNormal f) * u (tetFaceVerts f 2) 1) -
           (dot3D (row1 (tetFaceVerts f 0)) (T.faceNormal f) * (u (tetFaceVerts f 1) 1 + u (tetFaceVerts f 2) 1) +
            dot3D (row1 (tetFaceVerts f 1)) (T.faceNormal f) * (u (tetFaceVerts f 2) 1 + u (tetFaceVerts f 0) 1) +
            dot3D (row1 (tetFaceVerts f 2)) (T.faceNormal f) * (u (tetFaceVerts f 0) 1 + u (tetFaceVerts f 1) 1)) +
           8 * (dot3D (row1 (tetFaceVerts f 0)) (T.faceNormal f) * (m (tetFaceEdge f 1) 1 + m (tetFaceEdge f 2) 1) +
                dot3D (row1 (tetFaceVerts f 1)) (T.faceNormal f) * (m (tetFaceEdge f 2) 1 + m (tetFaceEdge f 0) 1) +
                dot3D (row1 (tetFaceVerts f 2)) (T.faceNormal f) * (m (tetFaceEdge f 0) 1 + m (tetFaceEdge f 1) 1)) +
           4 * (dot3D (row1 (tetFaceVerts f 0)) (T.faceNormal f) * m (tetFaceEdge f 0) 1 +
                dot3D (row1 (tetFaceVerts f 1)) (T.faceNormal f) * m (tetFaceEdge f 1) 1 +
                dot3D (row1 (tetFaceVerts f 2)) (T.faceNormal f) * m (tetFaceEdge f 2) 1))) +
        (∑ f : Fin 4,
          (2 * (dot3D (row2 (tetFaceVerts f 0)) (T.faceNormal f) * u (tetFaceVerts f 0) 2 +
                dot3D (row2 (tetFaceVerts f 1)) (T.faceNormal f) * u (tetFaceVerts f 1) 2 +
                dot3D (row2 (tetFaceVerts f 2)) (T.faceNormal f) * u (tetFaceVerts f 2) 2) -
           (dot3D (row2 (tetFaceVerts f 0)) (T.faceNormal f) * (u (tetFaceVerts f 1) 2 + u (tetFaceVerts f 2) 2) +
            dot3D (row2 (tetFaceVerts f 1)) (T.faceNormal f) * (u (tetFaceVerts f 2) 2 + u (tetFaceVerts f 0) 2) +
            dot3D (row2 (tetFaceVerts f 2)) (T.faceNormal f) * (u (tetFaceVerts f 0) 2 + u (tetFaceVerts f 1) 2)) +
           8 * (dot3D (row2 (tetFaceVerts f 0)) (T.faceNormal f) * (m (tetFaceEdge f 1) 2 + m (tetFaceEdge f 2) 2) +
                dot3D (row2 (tetFaceVerts f 1)) (T.faceNormal f) * (m (tetFaceEdge f 2) 2 + m (tetFaceEdge f 0) 2) +
                dot3D (row2 (tetFaceVerts f 2)) (T.faceNormal f) * (m (tetFaceEdge f 0) 2 + m (tetFaceEdge f 1) 2)) +
           4 * (dot3D (row2 (tetFaceVerts f 0)) (T.faceNormal f) * m (tetFaceEdge f 0) 2 +
                dot3D (row2 (tetFaceVerts f 1)) (T.faceNormal f) * m (tetFaceEdge f 1) 2 +
                dot3D (row2 (tetFaceVerts f 2)) (T.faceNormal f) * m (tetFaceEdge f 2) 2))) := by
      rw [Finset.mul_sum, ← Finset.sum_add_distrib, ← Finset.sum_add_distrib]
      apply Finset.sum_congr rfl; intro f _
      unfold TetGeom.faceVirtualWorkP2 faceCompWork3DP2 stressTraction3D dot3D
      dsimp only [row0, row1, row2, vec3d]
      ring
    rw [hLHS, hRHS, h0, h1, h2]
  linarith

/-- **Theorem 7.2 (`tet_p2_p1_special_case`):**
When edge-midpoint displacements are the exact linear averages `m_e = ½(u_i + u_j)`, the 3D $P_2$
strain, volume work, and face virtual work coincide identically with the 3D $P_1$ formulas of
`ContinuumFEM.Tet3D`. -/
theorem tet_p2_p1_special_case (T : TetGeom) (σ : Fin 4 → Voigt6) (b : Vec3D) (u : Fin 4 → Vec3D) :
    let mLin : Fin 6 → Vec3D := fun e c =>
      (u (tetEdgeEndpoints e).1 c + u (tetEdgeEndpoints e).2 c) / 2
    (∀ k : Fin 4, T.p2StrainAtVertex u mLin k = T.p1Strain u) ∧
    T.p2VolumeWork b u mLin = T.p1VolumeWork b u ∧
    (∀ f : Fin 4, T.faceVirtualWorkP2 f σ u mLin = T.faceVirtualWork f σ u) := by
  intro mLin
  have hgl : ∀ (k : Fin 4) (c a : Fin 3),
      T.p2CornerGrad u mLin k c a = ∑ i : Fin 4, u i c * T.gradLambda i a := by
    intro k c a
    have hsum := tet_face_normals_sum_zero T a
    simp only [Fin.sum_univ_four] at hsum ⊢
    have hgrad_sum : T.gradLambda 0 a + T.gradLambda 1 a + T.gradLambda 2 a + T.gradLambda 3 a = 0 := by
      unfold TetGeom.gradLambda
      rw [← add_div, ← add_div, ← add_div]
      have hneg : -T.faceNormal 0 a + -T.faceNormal 1 a + -T.faceNormal 2 a + -T.faceNormal 3 a = 0 := by
        linarith
      rw [hneg, zero_div]
    fin_cases k
    · unfold TetGeom.p2CornerGrad; dsimp only [mLin, tetEdgeEndpoints]; linear_combination (2 * u 0 c) * hgrad_sum
    · unfold TetGeom.p2CornerGrad; dsimp only [mLin, tetEdgeEndpoints]; linear_combination (2 * u 1 c) * hgrad_sum
    · unfold TetGeom.p2CornerGrad; dsimp only [mLin, tetEdgeEndpoints]; linear_combination (2 * u 2 c) * hgrad_sum
    · unfold TetGeom.p2CornerGrad; dsimp only [mLin, tetEdgeEndpoints]; linear_combination (2 * u 3 c) * hgrad_sum
  refine ⟨?_, ?_, ?_⟩
  · intro k
    funext comp
    unfold TetGeom.p2StrainAtVertex TetGeom.p1Strain
    fin_cases comp <;> simp only [voigt6, hgl, Finset.sum_add_distrib]
  · unfold TetGeom.p2VolumeWork TetGeom.p1VolumeWork TetGeom.vol dot3D
    dsimp only [mLin]
    simp only [Fin.sum_univ_six, Fin.sum_univ_four, tetEdgeEndpoints]
    ring
  · intro f
    unfold TetGeom.faceVirtualWorkP2 TetGeom.faceVirtualWork faceCompWork3DP2 dot3D
    dsimp only [mLin]
    fin_cases f <;> simp only [tetFaceVerts, tetFaceEdge, tetEdgeEndpoints] <;> ring

/-- **Theorem 7.3 (`tet_p2_equilibrium_virtual_work_identity`):**
If `div σ_T + b_T = 0` on a non-degenerate 3D tetrahedron, then for every 10-node $P_2$ displacement:
`∫_T σ_T : ε(v) dV = ∫_T b_T · v dV + ∑_{f=0}^3 ∫_f (σ_T n_f) · v dS`. -/
theorem tet_p2_equilibrium_virtual_work_identity (T : TetGeom) (hV : T.sixVol ≠ 0)
    (σ : Fin 4 → Voigt6) (b : Vec3D) (u : Fin 4 → Vec3D) (m : Fin 6 → Vec3D)
    (heq : ∀ c : Fin 3, T.affineDiv σ c + b c = 0) :
    T.p2InternalWork σ u m = T.p2VolumeWork b u m + ∑ f : Fin 4, T.faceVirtualWorkP2 f σ u m := by
  have hdiv := tet_p2_divergence_identity T hV σ u m
  have hneg : T.p2VolumeWork (T.affineDiv σ) u m = -T.p2VolumeWork b u m := by
    unfold TetGeom.p2VolumeWork dot3D
    have h0 : T.affineDiv σ 0 = -b 0 := by linarith [heq 0]
    have h1 : T.affineDiv σ 1 = -b 1 := by linarith [heq 1]
    have h2 : T.affineDiv σ 2 = -b 2 := by linarith [heq 2]
    rw [h0, h1, h2]; ring
  linarith

/-! ### 3. Global 3D $P_2$ Tetrahedral Mesh, Involution Cancellation, Virtual Work & Prager–Synge -/

/-- Complete 3D conforming quadratic ($P_2$) tetrahedral continuum elasticity mesh with `n` global
nodes (corners + edge midpoints) and `m` positively oriented tetrahedra.
Shares `FaceCompBC3D`, `HalfFaceRole3D`, `MeshStress3D`, and `tetCompInner` with `TetMesh3D`.
Enforces exact midpoint geometry, odd (orientation-reversing) interior face permutations (hence
`ν' = -ν`), shared interior edge midpoints across every matched face, and full 6-node Dirichlet
face fixing (`3 corners + 3 edge midpoints`). Non-overlapping geometric realization onto `Ω` is an
explicit hypothesis of the ambient continuum model (`ContinuumElasticityModel3DP2`). -/
structure TetMesh3DP2 (n m : Nat) where
  coords : Fin n → Vec3D
  vIdx : Fin m → Fin 4 → Fin n
  mIdx : Fin m → Fin 6 → Fin n
  vol_pos : ∀ t : Fin m, 0 < ({ v := fun k => coords (vIdx t k) } : TetGeom).sixVol
  mid_geom : ∀ (t : Fin m) (e : Fin 6) (c : Fin 3),
    2 * coords (mIdx t e) c =
      coords (vIdx t (tetEdgeEndpoints e).1) c + coords (vIdx t (tetEdgeEndpoints e).2) c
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
      mIdx t (tetFaceEdge f 0) = mIdx t' (tetFaceEdge f' p0) ∧
      mIdx t (tetFaceEdge f 1) = mIdx t' (tetFaceEdge f' p1) ∧
      mIdx t (tetFaceEdge f 2) = mIdx t' (tetFaceEdge f' p2) ∧
      isOddPerm3 p0 p1 p2
  boundary_dirichlet_fixed : ∀ (t : Fin m) (f : Fin 4) (bcX bcY bcZ : FaceCompBC3D),
    role t f = .boundary bcX bcY bcZ →
    (bcX = .dirichlet → ∀ k : Fin 3,
      fix (vIdx t (tetFaceVerts f k)) 0 = true ∧ fix (mIdx t (tetFaceEdge f k)) 0 = true) ∧
    (bcY = .dirichlet → ∀ k : Fin 3,
      fix (vIdx t (tetFaceVerts f k)) 1 = true ∧ fix (mIdx t (tetFaceEdge f k)) 1 = true) ∧
    (bcZ = .dirichlet → ∀ k : Fin 3,
      fix (vIdx t (tetFaceVerts f k)) 2 = true ∧ fix (mIdx t (tetFaceEdge f k)) 2 = true)

/-- Forgetful projection of a `TetMesh3DP2` to its underlying `TetMesh3D` (for reusing all shared
geometry, stress equilibrium, compliance inner product, and pointwise $H(\mathrm{div})$ theorems!). -/
def TetMesh3DP2.toP1 {n m : Nat} (M : TetMesh3DP2 n m) : TetMesh3D n m where
  coords := M.coords
  vIdx := M.vIdx
  vol_pos := M.vol_pos
  body := M.body
  fix := M.fix
  uBar := M.uBar
  role := M.role
  interior_symm := fun t f t' f' p0 p1 p2 hr => by
    rcases M.interior_symm t f t' f' p0 p1 p2 hr with
      ⟨q0, q1, q2, h', hv0, hv1, hv2, _, _, _, hodd⟩
    have hdist := isOddPerm3_distinct hodd
    exact ⟨q0, q1, q2, h', hv0, hv1, hv2, hdist.1, hdist.2.1, hdist.2.2, hodd⟩
  boundary_dirichlet_fixed := fun t f bcX bcY bcZ hr => by
    rcases M.boundary_dirichlet_fixed t f bcX bcY bcZ hr with ⟨hX, hY, hZ⟩
    exact ⟨fun hx k => (hX hx k).1, fun hy k => (hY hy k).1, fun hz k => (hZ hz k).1⟩

def TetMesh3DP2.tet {n m : Nat} (M : TetMesh3DP2 n m) (t : Fin m) : TetGeom :=
  M.toP1.tet t

def TetMesh3DP2.tetCornerDisp {n m : Nat} (M : TetMesh3DP2 n m) (u : Fin n → Vec3D) (t : Fin m) :
    Fin 4 → Vec3D :=
  fun k => u (M.vIdx t k)

def TetMesh3DP2.tetMidDisp {n m : Nat} (M : TetMesh3DP2 n m) (u : Fin n → Vec3D) (t : Fin m) :
    Fin 6 → Vec3D :=
  fun e => u (M.mIdx t e)

/-- Piecewise-affine primal 3D stress `σ_h = C ε(u_h)` of a 10-node $P_2$ displacement `u_h`
embedded directly into `MeshStress3D m`. -/
def TetMesh3DP2.primalStress {n m : Nat} (M : TetMesh3DP2 n m) (C : Mat6)
    (u : Fin n → Vec3D) : MeshStress3D m :=
  fun t k => matVec6 C ((M.tet t).p2StrainAtVertex (M.tetCornerDisp u t) (M.tetMidDisp u t) k)

def TetMesh3DP2.KinAdmissible {n m : Nat} (M : TetMesh3DP2 n m) (u : Fin n → Vec3D) : Prop :=
  M.toP1.KinAdmissible u

def TetMesh3DP2.HomogeneousDirichlet {n m : Nat} (M : TetMesh3DP2 n m) : Prop :=
  M.toP1.HomogeneousDirichlet

/-- Shared 3D equilibrium predicate (`Mesh3DEquilibrated M.toP1 σhat`). -/
abbrev Mesh3DP2Equilibrated {n m : Nat} (M : TetMesh3DP2 n m) (σhat : MeshStress3D m) : Prop :=
  Mesh3DEquilibrated M.toP1 σhat

/-- Shared exact 3D mesh compliance inner product (`mesh3DCompInner M.toP1 S σ τ`). -/
abbrev mesh3DP2CompInner {n m : Nat} (M : TetMesh3DP2 n m) (S : Mat6)
    (σ τ : MeshStress3D m) : ℝ :=
  mesh3DCompInner M.toP1 S σ τ

def faceNeumannCompWork3DP2 (bc : FaceCompBC3D) (u0 u1 u2 m0 m1 m2 : ℝ) : ℝ :=
  match bc with
  | .dirichlet => 0
  | .neumann w0 w1 w2 => faceCompWork3DP2 w0 w1 w2 u0 u1 u2 m0 m1 m2

def faceDirichletCompWork3DP2 (bc : FaceCompBC3D) (w0 w1 w2 u0 u1 u2 m0 m1 m2 : ℝ) : ℝ :=
  match bc with
  | .dirichlet => faceCompWork3DP2 w0 w1 w2 u0 u1 u2 m0 m1 m2
  | .neumann _ _ _ => 0

/-- Global 3D $P_2$ external work `L_ext(u)` (exact volume body work + exact 6-node Neumann work). -/
def mesh3DP2ExternalWork {n m : Nat} (M : TetMesh3DP2 n m) (u : Fin n → Vec3D) : ℝ :=
  ∑ t : Fin m,
    ((M.tet t).p2VolumeWork (M.body t) (M.tetCornerDisp u t) (M.tetMidDisp u t) +
      ∑ f : Fin 4,
        match M.role t f with
        | .interior _ _ _ _ _ => 0
        | .boundary bcX bcY bcZ =>
          let u0 := u (M.vIdx t (tetFaceVerts f 0))
          let u1 := u (M.vIdx t (tetFaceVerts f 1))
          let u2 := u (M.vIdx t (tetFaceVerts f 2))
          let m0 := u (M.mIdx t (tetFaceEdge f 0))
          let m1 := u (M.mIdx t (tetFaceEdge f 1))
          let m2 := u (M.mIdx t (tetFaceEdge f 2))
          faceNeumannCompWork3DP2 bcX (u0 0) (u1 0) (u2 0) (m0 0) (m1 0) (m2 0) +
          faceNeumannCompWork3DP2 bcY (u0 1) (u1 1) (u2 1) (m0 1) (m1 1) (m2 1) +
          faceNeumannCompWork3DP2 bcZ (u0 2) (u1 2) (u2 2) (m0 2) (m1 2) (m2 2))

/-- Global 3D $P_2$ Dirichlet boundary reaction work `D(σ̂, u)`. -/
def mesh3DP2DirichletWork {n m : Nat} (M : TetMesh3DP2 n m) (σhat : MeshStress3D m)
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
      let m0 := u (M.mIdx t (tetFaceEdge f 0))
      let m1 := u (M.mIdx t (tetFaceEdge f 1))
      let m2 := u (M.mIdx t (tetFaceEdge f 2))
      faceDirichletCompWork3DP2 bcX (t0 0) (t1 0) (t2 0) (u0 0) (u1 0) (u2 0) (m0 0) (m1 0) (m2 0) +
      faceDirichletCompWork3DP2 bcY (t0 1) (t1 1) (t2 1) (u0 1) (u1 1) (u2 1) (m0 1) (m1 1) (m2 1) +
      faceDirichletCompWork3DP2 bcZ (t0 2) (t1 2) (t2 2) (u0 2) (u1 2) (u2 2) (m0 2) (m1 2) (m2 2)

private lemma faceCompWork3DP2_reordered (w0 w1 w2 u0 u1 u2 m0 m1 m2 : ℝ)
    (p0 p1 p2 : Fin 3) (hodd : isOddPerm3 p0 p1 p2) :
    let w : Fin 3 → ℝ := ![w0, w1, w2]
    let u : Fin 3 → ℝ := ![u0, u1, u2]
    let m : Fin 3 → ℝ := ![m0, m1, m2]
    faceCompWork3DP2 (w p0) (w p1) (w p2) (u p0) (u p1) (u p2) (m p0) (m p1) (m p2) =
      faceCompWork3DP2 w0 w1 w2 u0 u1 u2 m0 m1 m2 := by
  unfold isOddPerm3 at hodd
  rcases hodd with ⟨rfl, rfl, rfl⟩ | ⟨rfl, rfl, rfl⟩ | ⟨rfl, rfl, rfl⟩ <;>
    simp only [faceCompWork3DP2, Matrix.cons_val_zero, Matrix.cons_val_one, Matrix.cons_val] <;> ring

private lemma faceCompWork3DP2_add_zero {t0 t1 t2 t0' t1' t2' u0 u1 u2 m0 m1 m2 : ℝ}
    (h0 : t0 + t0' = 0) (h1 : t1 + t1' = 0) (h2 : t2 + t2' = 0) :
    faceCompWork3DP2 t0 t1 t2 u0 u1 u2 m0 m1 m2 +
    faceCompWork3DP2 t0' t1' t2' u0 u1 u2 m0 m1 m2 = 0 := by
  unfold faceCompWork3DP2
  have a0 : t0' = -t0 := by linarith
  have a1 : t1' = -t1 := by linarith
  have a2 : t2' = -t2 := by linarith
  rw [a0, a1, a2]; ring

/-- **Theorem 7.4 (`mesh3d_p2_interelement_traction_cancellation`):**
Sum of interior 6-node $P_2$ face virtual work across all matched 3D triangular half-faces cancels
identically to zero via involution pairing with odd face permutations and matched edge midpoints. -/
theorem mesh3d_p2_interelement_traction_cancellation {n m : Nat} (M : TetMesh3DP2 n m)
    (σhat : MeshStress3D m) (heq : Mesh3DP2Equilibrated M σhat) (u : Fin n → Vec3D) :
    ∑ t : Fin m, ∑ f : Fin 4,
      (match M.role t f with
       | .interior _ _ _ _ _ =>
           (M.tet t).faceVirtualWorkP2 f (σhat t) (M.tetCornerDisp u t) (M.tetMidDisp u t)
       | .boundary _ _ _ => 0) = 0 := by
  let term : Fin m × Fin 4 → ℝ := fun tf =>
    match M.role tf.1 tf.2 with
    | .interior _ _ _ _ _ =>
        (M.tet tf.1).faceVirtualWorkP2 tf.2 (σhat tf.1) (M.tetCornerDisp u tf.1) (M.tetMidDisp u tf.1)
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
      rcases M.interior_symm t f t' f' p0 p1 p2 h with
        ⟨q0, q1, q2, h', hv0, hv1, hv2, hm0, hm1, hm2, hodd⟩
      simp only [h']
      have htr := heq.interior_traction t f t' f' p0 p1 p2 h
      have hcomp : ∀ c : Fin 3,
          faceCompWork3DP2
            (stressTraction3D (σhat t (tetFaceVerts f 0)) ((M.tet t).faceNormal f) c)
            (stressTraction3D (σhat t (tetFaceVerts f 1)) ((M.tet t).faceNormal f) c)
            (stressTraction3D (σhat t (tetFaceVerts f 2)) ((M.tet t).faceNormal f) c)
            (u (M.vIdx t (tetFaceVerts f 0)) c)
            (u (M.vIdx t (tetFaceVerts f 1)) c)
            (u (M.vIdx t (tetFaceVerts f 2)) c)
            (u (M.mIdx t (tetFaceEdge f 0)) c)
            (u (M.mIdx t (tetFaceEdge f 1)) c)
            (u (M.mIdx t (tetFaceEdge f 2)) c) +
          faceCompWork3DP2
            (stressTraction3D (σhat t' (tetFaceVerts f' 0)) ((M.tet t').faceNormal f') c)
            (stressTraction3D (σhat t' (tetFaceVerts f' 1)) ((M.tet t').faceNormal f') c)
            (stressTraction3D (σhat t' (tetFaceVerts f' 2)) ((M.tet t').faceNormal f') c)
            (u (M.vIdx t' (tetFaceVerts f' 0)) c)
            (u (M.vIdx t' (tetFaceVerts f' 1)) c)
            (u (M.vIdx t' (tetFaceVerts f' 2)) c)
            (u (M.mIdx t' (tetFaceEdge f' 0)) c)
            (u (M.mIdx t' (tetFaceEdge f' 1)) c)
            (u (M.mIdx t' (tetFaceEdge f' 2)) c) = 0 := by
        intro c
        let w0' := stressTraction3D (σhat t' (tetFaceVerts f' 0)) ((M.tet t').faceNormal f') c
        let w1' := stressTraction3D (σhat t' (tetFaceVerts f' 1)) ((M.tet t').faceNormal f') c
        let w2' := stressTraction3D (σhat t' (tetFaceVerts f' 2)) ((M.tet t').faceNormal f') c
        let u0' := u (M.vIdx t' (tetFaceVerts f' 0)) c
        let u1' := u (M.vIdx t' (tetFaceVerts f' 1)) c
        let u2' := u (M.vIdx t' (tetFaceVerts f' 2)) c
        let m0' := u (M.mIdx t' (tetFaceEdge f' 0)) c
        let m1' := u (M.mIdx t' (tetFaceEdge f' 1)) c
        let m2' := u (M.mIdx t' (tetFaceEdge f' 2)) c
        have hperm := faceCompWork3DP2_reordered w0' w1' w2' u0' u1' u2' m0' m1' m2' p0 p1 p2 hodd
        have hwp : ∀ k : Fin 3, ![w0', w1', w2'] k =
            stressTraction3D (σhat t' (tetFaceVerts f' k)) ((M.tet t').faceNormal f') c := by
          intro k; fin_cases k <;> rfl
        have hup : ∀ k : Fin 3, ![u0', u1', u2'] k = u (M.vIdx t' (tetFaceVerts f' k)) c := by
          intro k; fin_cases k <;> rfl
        have hmp : ∀ k : Fin 3, ![m0', m1', m2'] k = u (M.mIdx t' (tetFaceEdge f' k)) c := by
          intro k; fin_cases k <;> rfl
        dsimp only [] at hperm
        rw [hwp p0, hwp p1, hwp p2, hup p0, hup p1, hup p2, hmp p0, hmp p1, hmp p2,
            ← hv0, ← hv1, ← hv2, ← hm0, ← hm1, ← hm2] at hperm
        change _ + faceCompWork3DP2 w0' w1' w2' u0' u1' u2' m0' m1' m2' = 0
        rw [← hperm]
        exact faceCompWork3DP2_add_zero (htr.1 c) (htr.2.1 c) (htr.2.2 c)
      unfold TetGeom.faceVirtualWorkP2 TetMesh3DP2.tetCornerDisp TetMesh3DP2.tetMidDisp
      dsimp only
      linarith [hcomp 0, hcomp 1, hcomp 2]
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

/-- **Theorem 7.5 (`mesh3d_p2_equilibrated_virtual_work`):**
Global 3D $P_2$ virtual work identity for any equilibrated piecewise-affine symmetric stress `σ̂`
and ANY conforming 10-node $P_2$ displacement `u`:
  `∑_t ∫_{T_t} σ̂ : ε(u) dV = L_ext(u) + D(σ̂, u)`. -/
theorem mesh3d_p2_equilibrated_virtual_work {n m : Nat} (M : TetMesh3DP2 n m)
    (σhat : MeshStress3D m) (heq : Mesh3DP2Equilibrated M σhat) (u : Fin n → Vec3D) :
    (∑ t : Fin m, (M.tet t).p2InternalWork (σhat t) (M.tetCornerDisp u t) (M.tetMidDisp u t)) =
      mesh3DP2ExternalWork M u + mesh3DP2DirichletWork M σhat u := by
  have helem : ∀ t : Fin m,
      (M.tet t).p2InternalWork (σhat t) (M.tetCornerDisp u t) (M.tetMidDisp u t) =
      (M.tet t).p2VolumeWork (M.body t) (M.tetCornerDisp u t) (M.tetMidDisp u t) +
      ∑ f : Fin 4, (M.tet t).faceVirtualWorkP2 f (σhat t) (M.tetCornerDisp u t) (M.tetMidDisp u t) :=
    fun t => tet_p2_equilibrium_virtual_work_identity (M.tet t) (ne_of_gt (M.vol_pos t))
      (σhat t) (M.body t) (M.tetCornerDisp u t) (M.tetMidDisp u t) (heq.elem_div t)
  simp_rw [helem]
  have hcancel := mesh3d_p2_interelement_traction_cancellation M σhat heq u
  have hsplit : ∀ (t : Fin m) (f : Fin 4),
      (M.tet t).faceVirtualWorkP2 f (σhat t) (M.tetCornerDisp u t) (M.tetMidDisp u t) =
      (match M.role t f with
       | .interior _ _ _ _ _ =>
           (M.tet t).faceVirtualWorkP2 f (σhat t) (M.tetCornerDisp u t) (M.tetMidDisp u t)
       | .boundary _ _ _ => 0) +
      (match M.role t f with
       | .interior _ _ _ _ _ => 0
       | .boundary bcX bcY bcZ =>
         let u0 := u (M.vIdx t (tetFaceVerts f 0))
         let u1 := u (M.vIdx t (tetFaceVerts f 1))
         let u2 := u (M.vIdx t (tetFaceVerts f 2))
         let m0 := u (M.mIdx t (tetFaceEdge f 0))
         let m1 := u (M.mIdx t (tetFaceEdge f 1))
         let m2 := u (M.mIdx t (tetFaceEdge f 2))
         faceNeumannCompWork3DP2 bcX (u0 0) (u1 0) (u2 0) (m0 0) (m1 0) (m2 0) +
         faceNeumannCompWork3DP2 bcY (u0 1) (u1 1) (u2 1) (m0 1) (m1 1) (m2 1) +
         faceNeumannCompWork3DP2 bcZ (u0 2) (u1 2) (u2 2) (m0 2) (m1 2) (m2 2)) +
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
         let m0 := u (M.mIdx t (tetFaceEdge f 0))
         let m1 := u (M.mIdx t (tetFaceEdge f 1))
         let m2 := u (M.mIdx t (tetFaceEdge f 2))
         faceDirichletCompWork3DP2 bcX (t0 0) (t1 0) (t2 0) (u0 0) (u1 0) (u2 0) (m0 0) (m1 0) (m2 0) +
         faceDirichletCompWork3DP2 bcY (t0 1) (t1 1) (t2 1) (u0 1) (u1 1) (u2 1) (m0 1) (m1 1) (m2 1) +
         faceDirichletCompWork3DP2 bcZ (t0 2) (t1 2) (t2 2) (u0 2) (u1 2) (u2 2) (m0 2) (m1 2) (m2 2)) := by
    intro t f
    cases h : M.role t f with
    | interior t' f' p0 p1 p2 => simp
    | boundary bcX bcY bcZ =>
      rcases heq.neumann_bc t f bcX bcY bcZ h with ⟨hX, hY, hZ⟩
      have hc : ∀ (bc : FaceCompBC3D) (a0 a1 a2 b0 b1 b2 d0 d1 d2 : ℝ),
          (∀ w0 w1 w2, bc = .neumann w0 w1 w2 → a0 = w0 ∧ a1 = w1 ∧ a2 = w2) →
          faceNeumannCompWork3DP2 bc b0 b1 b2 d0 d1 d2 +
          faceDirichletCompWork3DP2 bc a0 a1 a2 b0 b1 b2 d0 d1 d2 =
          faceCompWork3DP2 a0 a1 a2 b0 b1 b2 d0 d1 d2 := by
        intro bc a0 a1 a2 b0 b1 b2 d0 d1 d2 hbc
        cases bc with
        | dirichlet => simp [faceNeumannCompWork3DP2, faceDirichletCompWork3DP2]
        | neumann w0 w1 w2 =>
          rcases hbc w0 w1 w2 rfl with ⟨rfl, rfl, rfl⟩
          simp [faceNeumannCompWork3DP2, faceDirichletCompWork3DP2]
      have h0 := hc bcX _ _ _
        (u (M.vIdx t (tetFaceVerts f 0)) 0) (u (M.vIdx t (tetFaceVerts f 1)) 0) (u (M.vIdx t (tetFaceVerts f 2)) 0)
        (u (M.mIdx t (tetFaceEdge f 0)) 0) (u (M.mIdx t (tetFaceEdge f 1)) 0) (u (M.mIdx t (tetFaceEdge f 2)) 0) hX
      have h1 := hc bcY _ _ _
        (u (M.vIdx t (tetFaceVerts f 0)) 1) (u (M.vIdx t (tetFaceVerts f 1)) 1) (u (M.vIdx t (tetFaceVerts f 2)) 1)
        (u (M.mIdx t (tetFaceEdge f 0)) 1) (u (M.mIdx t (tetFaceEdge f 1)) 1) (u (M.mIdx t (tetFaceEdge f 2)) 1) hY
      have h2 := hc bcZ _ _ _
        (u (M.vIdx t (tetFaceVerts f 0)) 2) (u (M.vIdx t (tetFaceVerts f 1)) 2) (u (M.vIdx t (tetFaceVerts f 2)) 2)
        (u (M.mIdx t (tetFaceEdge f 0)) 2) (u (M.mIdx t (tetFaceEdge f 1)) 2) (u (M.mIdx t (tetFaceEdge f 2)) 2) hZ
      unfold TetGeom.faceVirtualWorkP2 TetMesh3DP2.tetCornerDisp TetMesh3DP2.tetMidDisp
      dsimp only [TetMesh3DP2.tet] at h0 h1 h2 ⊢
      rw [zero_add]
      linarith
  have hsum_faces : ∀ t : Fin m,
      (∑ f : Fin 4, (M.tet t).faceVirtualWorkP2 f (σhat t) (M.tetCornerDisp u t) (M.tetMidDisp u t)) =
      (∑ f : Fin 4,
        match M.role t f with
        | .interior _ _ _ _ _ =>
            (M.tet t).faceVirtualWorkP2 f (σhat t) (M.tetCornerDisp u t) (M.tetMidDisp u t)
        | .boundary _ _ _ => 0) +
      (∑ f : Fin 4,
        match M.role t f with
        | .interior _ _ _ _ _ => 0
        | .boundary bcX bcY bcZ =>
          let u0 := u (M.vIdx t (tetFaceVerts f 0))
          let u1 := u (M.vIdx t (tetFaceVerts f 1))
          let u2 := u (M.vIdx t (tetFaceVerts f 2))
          let m0 := u (M.mIdx t (tetFaceEdge f 0))
          let m1 := u (M.mIdx t (tetFaceEdge f 1))
          let m2 := u (M.mIdx t (tetFaceEdge f 2))
          faceNeumannCompWork3DP2 bcX (u0 0) (u1 0) (u2 0) (m0 0) (m1 0) (m2 0) +
          faceNeumannCompWork3DP2 bcY (u0 1) (u1 1) (u2 1) (m0 1) (m1 1) (m2 1) +
          faceNeumannCompWork3DP2 bcZ (u0 2) (u1 2) (u2 2) (m0 2) (m1 2) (m2 2)) +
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
          let m0 := u (M.mIdx t (tetFaceEdge f 0))
          let m1 := u (M.mIdx t (tetFaceEdge f 1))
          let m2 := u (M.mIdx t (tetFaceEdge f 2))
          faceDirichletCompWork3DP2 bcX (t0 0) (t1 0) (t2 0) (u0 0) (u1 0) (u2 0) (m0 0) (m1 0) (m2 0) +
          faceDirichletCompWork3DP2 bcY (t0 1) (t1 1) (t2 1) (u0 1) (u1 1) (u2 1) (m0 1) (m1 1) (m2 1) +
          faceDirichletCompWork3DP2 bcZ (t0 2) (t1 2) (t2 2) (u0 2) (u1 2) (u2 2) (m0 2) (m1 2) (m2 2)) := by
    intro t
    calc ∑ f : Fin 4, (M.tet t).faceVirtualWorkP2 f (σhat t) (M.tetCornerDisp u t) (M.tetMidDisp u t)
        = ∑ f : Fin 4, _ := Finset.sum_congr rfl (fun f _ => hsplit t f)
      _ = _ := by rw [Finset.sum_add_distrib, Finset.sum_add_distrib]
  simp_rw [hsum_faces]
  rw [Finset.sum_add_distrib, Finset.sum_add_distrib, Finset.sum_add_distrib]
  unfold mesh3DP2ExternalWork mesh3DP2DirichletWork
  rw [Finset.sum_add_distrib]
  linarith

/-- Bridge lemma: compliance inner product of affine $P_2$ primal stress with any affine stress `σ̂`
equals exact 3D $P_2$ internal virtual work `∑_t ∫_{T_t} σ̂ : ε(u) dV`. -/
lemma mesh3DP2CompInner_primal_eq_virtualWork {n m : Nat} (M : TetMesh3DP2 n m)
    (cl : ComplianceLDLT3D) (u : Fin n → Vec3D) (σhat : MeshStress3D m) :
    mesh3DP2CompInner M cl.S (M.primalStress cl.C u) σhat =
      ∑ t : Fin m, (M.tet t).p2InternalWork (σhat t) (M.tetCornerDisp u t) (M.tetMidDisp u t) := by
  unfold mesh3DP2CompInner mesh3DCompInner
  apply Finset.sum_congr rfl; intro t _
  unfold tetCompInner TetMesh3DP2.primalStress TetGeom.p2InternalWork
  have hsym := compliance3d_ldlt_symm cl
  have hinv := (compliance3d_stiffness_inverse_symm cl).2.2
  have hbilin : ∀ (ε τ : Voigt6), bilin6 cl.S (matVec6 cl.C ε) τ = dot6 τ ε := by
    intro ε τ
    have hcomm : bilin6 cl.S (matVec6 cl.C ε) τ = bilin6 cl.S τ (matVec6 cl.C ε) := by
      unfold bilin6
      rw [Finset.sum_comm]
      apply Finset.sum_congr rfl; intro j _
      apply Finset.sum_congr rfl; intro i _
      rw [hsym i j]; ring
    rw [hcomm]; exact hinv τ ε
  have hmat_sum : (fun c : Fin 6 =>
      ∑ i : Fin 4, matVec6 cl.C ((M.tet t).p2StrainAtVertex (M.tetCornerDisp u t) (M.tetMidDisp u t) i) c) =
      matVec6 cl.C (fun c => ∑ i : Fin 4, (M.tet t).p2StrainAtVertex (M.tetCornerDisp u t) (M.tetMidDisp u t) i c) := by
    funext c; unfold matVec6
    rw [Finset.sum_comm]
    apply Finset.sum_congr rfl; intro j _
    rw [Finset.mul_sum]
  rw [hmat_sum, hbilin]
  simp_rw [hbilin]
  have hdot_symm : ∀ a b : Voigt6, dot6 a b = dot6 b a := by
    intro a b; unfold dot6; apply Finset.sum_congr rfl; intro c _; ring
  rw [Finset.sum_congr rfl (fun k _ => hdot_symm _ _), hdot_symm]; rfl

lemma mesh3DP2DirichletWork_eq_uBar {n m : Nat} (M : TetMesh3DP2 n m) (σhat : MeshStress3D m)
    (u : Fin n → Vec3D) (hkin : M.KinAdmissible u) :
    mesh3DP2DirichletWork M σhat u = mesh3DP2DirichletWork M σhat M.uBar := by
  have hkin' : ∀ (i : Fin n) (c : Fin 3), M.fix i c = true → u i c = M.uBar i c := hkin
  unfold mesh3DP2DirichletWork
  apply Finset.sum_congr rfl; intro t _
  apply Finset.sum_congr rfl; intro f _
  cases h : M.role t f with
  | interior _ _ _ _ _ => rfl
  | boundary bcX bcY bcZ =>
    rcases M.boundary_dirichlet_fixed t f bcX bcY bcZ h with ⟨hX, hY, hZ⟩
    have hc : ∀ (bc : FaceCompBC3D) (c : Fin 3) (w0 w1 w2 : ℝ),
        (bc = .dirichlet → ∀ k : Fin 3,
          M.fix (M.vIdx t (tetFaceVerts f k)) c = true ∧ M.fix (M.mIdx t (tetFaceEdge f k)) c = true) →
        faceDirichletCompWork3DP2 bc w0 w1 w2
          (u (M.vIdx t (tetFaceVerts f 0)) c) (u (M.vIdx t (tetFaceVerts f 1)) c) (u (M.vIdx t (tetFaceVerts f 2)) c)
          (u (M.mIdx t (tetFaceEdge f 0)) c) (u (M.mIdx t (tetFaceEdge f 1)) c) (u (M.mIdx t (tetFaceEdge f 2)) c) =
        faceDirichletCompWork3DP2 bc w0 w1 w2
          (M.uBar (M.vIdx t (tetFaceVerts f 0)) c) (M.uBar (M.vIdx t (tetFaceVerts f 1)) c) (M.uBar (M.vIdx t (tetFaceVerts f 2)) c)
          (M.uBar (M.mIdx t (tetFaceEdge f 0)) c) (M.uBar (M.mIdx t (tetFaceEdge f 1)) c) (M.uBar (M.mIdx t (tetFaceEdge f 2)) c) := by
      intro bc c w0 w1 w2 hf
      cases bc with
      | neumann _ _ _ => rfl
      | dirichlet =>
        have hf' := hf rfl
        simp [faceDirichletCompWork3DP2,
          hkin' _ c (hf' 0).1, hkin' _ c (hf' 1).1, hkin' _ c (hf' 2).1,
          hkin' _ c (hf' 0).2, hkin' _ c (hf' 1).2, hkin' _ c (hf' 2).2]
    dsimp only
    rw [hc bcX 0 _ _ _ hX, hc bcY 1 _ _ _ hY, hc bcZ 2 _ _ _ hZ]

lemma mesh3DP2DirichletWork_zero_of_homogeneous {n m : Nat} (M : TetMesh3DP2 n m)
    (σhat : MeshStress3D m) (hhom : M.HomogeneousDirichlet) :
    mesh3DP2DirichletWork M σhat M.uBar = 0 := by
  have hhom' : ∀ (i : Fin n) (c : Fin 3), M.fix i c = true → M.uBar i c = 0 := hhom
  unfold mesh3DP2DirichletWork
  apply Finset.sum_eq_zero; intro t _
  apply Finset.sum_eq_zero; intro f _
  cases h : M.role t f with
  | interior _ _ _ _ _ => rfl
  | boundary bcX bcY bcZ =>
    rcases M.boundary_dirichlet_fixed t f bcX bcY bcZ h with ⟨hX, hY, hZ⟩
    have hc : ∀ (bc : FaceCompBC3D) (c : Fin 3) (w0 w1 w2 : ℝ),
        (bc = .dirichlet → ∀ k : Fin 3,
          M.fix (M.vIdx t (tetFaceVerts f k)) c = true ∧ M.fix (M.mIdx t (tetFaceEdge f k)) c = true) →
        faceDirichletCompWork3DP2 bc w0 w1 w2
          (M.uBar (M.vIdx t (tetFaceVerts f 0)) c) (M.uBar (M.vIdx t (tetFaceVerts f 1)) c) (M.uBar (M.vIdx t (tetFaceVerts f 2)) c)
          (M.uBar (M.mIdx t (tetFaceEdge f 0)) c) (M.uBar (M.mIdx t (tetFaceEdge f 1)) c) (M.uBar (M.mIdx t (tetFaceEdge f 2)) c) = 0 := by
      intro bc c w0 w1 w2 hf
      cases bc with
      | neumann _ _ _ => rfl
      | dirichlet =>
        have hf' := hf rfl
        simp [faceDirichletCompWork3DP2, faceCompWork3DP2,
          hhom' _ c (hf' 0).1, hhom' _ c (hf' 1).1, hhom' _ c (hf' 2).1,
          hhom' _ c (hf' 0).2, hhom' _ c (hf' 1).2, hhom' _ c (hf' 2).2]
    dsimp only
    rw [hc bcX 0 _ _ _ hX, hc bcY 1 _ _ _ hY, hc bcZ 2 _ _ _ hZ]; ring

/-- Ambient 3D continuum elasticity model for a conforming 10-node $P_2$ tetrahedral mesh (which can
be discharged directly from `HilbertElasticityProblem` via Mathlib's `LaxMilgram`). -/
structure ContinuumElasticityModel3DP2 {n m : Nat} (M : TetMesh3DP2 n m) (cl : ComplianceLDLT3D)
    (u_h : Fin n → Vec3D) (σhat : MeshStress3D m) (E : Type*) [AddCommGroup E] [Module ℝ E] where
  cs : ComplianceSpace E
  ι : MeshStress3D m →ₗ[ℝ] E
  ι_isometry : ∀ σ τ : MeshStress3D m, cs.a (ι σ) (ι τ) = mesh3DP2CompInner M cl.S σ τ
  σstar : E
  L_star : ℝ
  D_star : ℝ
  weak_star_h : cs.a σstar (ι (M.primalStress cl.C u_h)) = mesh3DP2ExternalWork M u_h + D_star
  weak_star_hat : cs.a σstar (ι σhat) = L_star + mesh3DP2DirichletWork M σhat M.uBar
  clapeyron : cs.a σstar σstar = L_star + D_star

/-- **Theorem 7.6 (`mesh3d_p2_prager_synge_continuum_certification`):**
Master 3D $P_2$ discrete-to-continuum Prager–Synge certification theorem: certifies exact 3D
orthogonality, hypercircle identity, guaranteed error bounds for both `u_h` and `σ̂`, and two-sided
potential & strain-energy brackets for any ambient 3D continuum elasticity model with ZERO
residual tolerances `δ` and ZERO Korn constants. -/
theorem mesh3d_p2_prager_synge_continuum_certification {n m : Nat}
    (M : TetMesh3DP2 n m) (cl : ComplianceLDLT3D)
    (u_h : Fin n → Vec3D) (σhat : MeshStress3D m)
    (hkin : M.KinAdmissible u_h) (heq : Mesh3DP2Equilibrated M σhat)
    {E : Type*} [AddCommGroup E] [Module ℝ E]
    (mod : ContinuumElasticityModel3DP2 M cl u_h σhat E) :
    let σh := M.primalStress cl.C u_h
    let errSq := mesh3DP2CompInner M cl.S (σh - σhat) (σh - σhat)
    let U_primal := (1 / 2 : ℝ) * mesh3DP2CompInner M cl.S σh σh - mesh3DP2ExternalWork M u_h
    let L_dual := mesh3DP2DirichletWork M σhat M.uBar - (1 / 2 : ℝ) * mesh3DP2CompInner M cl.S σhat σhat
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
      mesh3DP2ExternalWork M u_h + mesh3DP2DirichletWork M σhat M.uBar := by
    rw [mod.ι_isometry, mesh3DP2CompInner_primal_eq_virtualWork,
        mesh3d_p2_equilibrated_virtual_work M σhat heq u_h,
        mesh3DP2DirichletWork_eq_uBar M σhat u_h hkin]
  have hpot := mod.cs.prager_synge_potential_energy_bracket
    mod.σstar (mod.ι σh) (mod.ι σhat)
    (mesh3DP2ExternalWork M u_h) mod.L_star (mesh3DP2DirichletWork M σhat M.uBar) mod.D_star
    hvw mod.weak_star_h mod.weak_star_hat mod.clapeyron
  rcases hpot with ⟨horth, hL, hU, _, _, hgap⟩
  have herr : mod.cs.normSq (mod.ι σh - mod.ι σhat) =
      mesh3DP2CompInner M cl.S (σh - σhat) (σh - σhat) := by
    unfold ComplianceSpace.normSq; rw [← map_sub, mod.ι_isometry]
  have hnh : mod.cs.normSq (mod.ι σh) = mesh3DP2CompInner M cl.S σh σh := mod.ι_isometry σh σh
  have hnhat : mod.cs.normSq (mod.ι σhat) = mesh3DP2CompInner M cl.S σhat σhat := mod.ι_isometry σhat σhat
  have hhyp := mod.cs.prager_synge_hypercircle_identity mod.σstar (mod.ι σh) (mod.ι σhat) horth
  have hbnd := mod.cs.prager_synge_guaranteed_error_bounds mod.σstar (mod.ι σh) (mod.ι σhat) horth
  rw [herr] at hhyp hbnd hgap
  rw [hnh] at hU hgap
  rw [hnhat] at hL hgap
  refine ⟨horth, hhyp, hbnd.1, hbnd.2.1, hL, hU, hgap, ?_⟩
  intro hhom hD0
  have hDhat0 := mesh3DP2DirichletWork_zero_of_homogeneous M σhat hhom
  have hEeq : (1 / 2 : ℝ) * mod.cs.normSq mod.σstar =
      -((1 / 2 : ℝ) * mod.cs.normSq mod.σstar - mod.L_star) := by
    unfold ComplianceSpace.normSq; linarith [mod.clapeyron]
  constructor <;> linarith

end

end ContinuumFEM
