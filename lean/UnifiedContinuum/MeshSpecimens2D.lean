import UnifiedContinuum.MeshVerifier2D

/-!
# Gate 1: Kernel-Replayed Unstructured 2D Continuum Specimens & Tamper Rejections

Every specimen and adversarial tamper test in this module is checked **directly inside the Lean 4
kernel** via `by decide +kernel` (standard axioms `[propext, Classical.choice, Quot.sound]` ONLY;
zero `sorry`, zero `native_decide`, zero compiler trust), proving real-domain Bochner-integral
continuum theorems via `checkMeshLimit_capacity`, `checkMeshLimit_sound`, and `checkMeshEnergy_sound`:

1. **Specimen M1 (`[2, 2]` Plane-Strain von Mises Plasticity with Rollers & Non-Matching Meshes):**
   Unit square `[0, 1]²`, `.vonMisesPlaneStrain (k := 1)`, per-component roller supports (`u_y = 0`
   on bottom, `u_x = 0` on left), live upward top tension, **non-matching static (4 tris) vs
   kinematic (2 tris) meshes**, and incompressible kinematic flow `q = diag(-1, 1)`.
   Certifies `sSup specimenM1Prob.staticCapacitySet = 2`.
2. **Specimen M2 (`[3, 3]` 45°-Inclined Polygonal Diamond — Heyman Rigid No-Tension Masonry):**
   Non-rectangular 45°-rotated diamond pier `{(x, y) | 1 ≤ x + y ≤ 3, -1 ≤ x - y ≤ 1}` with
   **inclined clamped abutment and inclined free/loaded faces** (zero `Real.sqrt`), `.noTensionRigid`
   (`S = 0, K = {σ ⪯ 0}`), dead+live body forces and dead top compression, affine rank-1 compressive
   stress `σ(x, y) = -(x + y - 2) [[1, 1], [1, 1]]`, and active rank-1 PSD opening crack
   `ε = [[1, 1], [1, 1]]`. Certifies `sSup specimenM2Prob.staticCapacitySet = 3`.
3. **Specimen M3 (`[7, 7]` Confined Mohr–Coulomb Frictional Soil with Associative Dilatancy):**
   Unit square `[0, 1]²`, `.mohrCoulomb (cCos := 1) (sinPhi := 1/2)` (`φ = 30°`), per-component
   rollers, dead lateral confining pressure `σ_xx = -1`, live downward compression `λ`, and
   associative dilatant flow `v = (3x, -y)` (`q = diag(3, -1)` saturating the dilatancy cone).
   Certifies `sSup specimenM3Prob.staticCapacitySet = 7`.
4. **Specimen M4 (`[2, 2]` Plane-Stress von Mises Equibiaxial Tension with Rollers):**
   Unit square `[0, 1]²`, `.vonMisesPlaneStress (sy := 2)`, per-component rollers, equibiaxial live
   tension. Certifies `sSup specimenM4Prob.staticCapacitySet = 2`.
5. **Specimen M5 (`[-43/8, -19/4]` Re-Entrant Non-Rectangular L-Bracket 2D Bilinear Elasticity):**
   Non-rectangular L-bracket `[0, 2]² \ (1, 2]²` (6 coarse triangles), linear elasticity `S = I`,
   exact non-`P₁` bilinear displacement `u*(x, y) = (xy, xy)` with spatially varying 2D shear
   `σ_xy = (x + y)/2` and body load `f = (-1/2, -1/2)`. Certifies the exact continuum energy
   bracket `[-43/8, -19/4]` (gap `5/8`) on the non-rectangular re-entrant domain.
6. **Specimen M6 (`[3/4, 3/4]` Heterogeneous Elasticity + Elastic No-Tension Masonry Composite):**
   Gate 1 regression of multi-material elasticity (`S = I`) + nonlinear elastic no-tension masonry
   (`S = I, K = {σ ⪯ 0}`) with inhomogeneous Dirichlet BCs and active PSD crack opening `q = diag(0, 1)`.
7. **Specimen M7 (`[1, 1]` Box Plasticity Unstructured Regression):**
   Completes kernel coverage of all 7 constitutive laws in `MeshMatSpecRat`.
8. **Adversarial Tamper Rejection Suite (10 Kernel-Proved `= none` Theorems):**
   Overlapping fine triangles, inverted triangle (`det2Q < 0`), missing mated interior edge,
   interior traction jump, non-incompressible plane-strain von Mises flow, tensile stress in Heyman
   rigid masonry, Mohr–Coulomb dilatancy violation, wrong roller BC component, boundary gap, and
   discontinuous kinematic jump across an interior edge.
-/

namespace UnifiedContinuum.MeshSpecimens2D

open MeasureTheory Set
open GeomTri2D (PiecewiseC1Field)

/-! ## Compact Helpers for Building Exact-`ℚ` Unstructured Mesh Certificates -/

private def bcZeroN : CompBCRat := .neumann (AffScalarRat.const 0) (AffScalarRat.const 0)
private def bcZeroD : CompBCRat := .dirichlet (AffScalarRat.const 0)
private def bcDeadN (c : ℚ) : CompBCRat := .neumann (AffScalarRat.const c) (AffScalarRat.const 0)
private def bcLiveN (c : ℚ) : CompBCRat := .neumann (AffScalarRat.const 0) (AffScalarRat.const c)

private def mkSubS (t0 t1 : ℚ) (p q : ℚ × ℚ) (σ : AffSym2Rat) : StressBdrySubSeg :=
  ⟨t0, t1, ⟨p, q, σ⟩⟩

private def mkSubK (t0 t1 : ℚ) (idx : Nat) : KinBdrySubSeg :=
  ⟨t0, t1, idx⟩

/-! ## Specimen M1: Plane-Strain von Mises (`k = 1`) with Rollers & Non-Matching Meshes `[2, 2]` -/

private def sqT0 : Tri2DRat := ⟨(0, 0), (1, 0), (1, 1)⟩
private def sqT1 : Tri2DRat := ⟨(0, 0), (1, 1), (0, 1)⟩

def specimenM1Prob : MeshProblem2D where
  regions := [
    ⟨sqT0, .vonMisesPlaneStrain 1, (0, 0), (0, 0)⟩,
    ⟨sqT1, .vonMisesPlaneStrain 1, (0, 0), (0, 0)⟩
  ]
  bdrySegs := [
    ⟨(0, 0), (1, 0), bcZeroN, bcZeroD⟩,       -- bottom vertical roller (`u_y = 0`, free `u_x`)
    ⟨(1, 0), (1, 1), bcZeroN, bcZeroN⟩,       -- right free
    ⟨(1, 1), (0, 1), bcZeroN, bcLiveN 1⟩,     -- top unit live upward tension
    ⟨(0, 1), (0, 0), bcZeroD, bcZeroN⟩        -- left horizontal roller (`u_x = 0`, free `u_y`)
  ]

private def m1Sig : AffSym2Rat := AffSym2Rat.const ⟨0, 2, 0⟩

-- Static mesh refines EACH coarse triangle into 2 fine triangles (4 total) — non-matching with 2-tri kin mesh!
private def m1S0a : Tri2DRat := ⟨(0, 0), (1 / 2, 0), (1, 1)⟩
private def m1S0b : Tri2DRat := ⟨(1 / 2, 0), (1, 0), (1, 1)⟩
private def m1S1a : Tri2DRat := ⟨(0, 0), (1, 1), (1 / 2, 1)⟩
private def m1S1b : Tri2DRat := ⟨(0, 0), (1 / 2, 1), (0, 1)⟩

def specimenM1Stress : MeshStressCert2D where
  fineGroups := [
    [⟨m1S0a, m1Sig, (0, 0)⟩, ⟨m1S0b, m1Sig, (0, 0)⟩],
    [⟨m1S1a, m1Sig, (0, 0)⟩, ⟨m1S1b, m1Sig, (0, 0)⟩]
  ]
  interiorPairs := [
    (⟨(1 / 2, 0), (1, 1), m1Sig⟩, ⟨(1, 1), (1 / 2, 0), m1Sig⟩),
    (⟨(1, 1), (0, 0), m1Sig⟩,     ⟨(0, 0), (1, 1), m1Sig⟩),
    (⟨(1 / 2, 1), (0, 0), m1Sig⟩, ⟨(0, 0), (1 / 2, 1), m1Sig⟩)
  ]
  bdrySubGroups := [
    [mkSubS 0 (1 / 2) (0, 0) (1 / 2, 0) m1Sig, mkSubS (1 / 2) 1 (1 / 2, 0) (1, 0) m1Sig],
    [mkSubS 0 1 (1, 0) (1, 1) m1Sig],
    [mkSubS 0 (1 / 2) (1, 1) (1 / 2, 1) m1Sig, mkSubS (1 / 2) 1 (1 / 2, 1) (0, 1) m1Sig],
    [mkSubS 0 1 (0, 1) (0, 0) m1Sig]
  ]

private def m1Vel : AffVecRat := ⟨⟨0, -1, 0⟩, ⟨0, 0, 1⟩⟩  -- `u(x, y) = (-x, y)`, incompressible `q = diag(-1, 1)`

def specimenM1Kin : MeshKinCert2D where
  fineGroups := [
    [⟨sqT0, m1Vel, ⟨0, 0, 0⟩, ⟨-1, 1, 0⟩, 2⟩],
    [⟨sqT1, m1Vel, ⟨0, 0, 0⟩, ⟨-1, 1, 0⟩, 2⟩]
  ]
  sortedCells := [⟨sqT0, m1Vel⟩, ⟨sqT1, m1Vel⟩]
  bdrySubGroups := [
    [mkSubK 0 1 0],
    [mkSubK 0 1 0],
    [mkSubK 0 1 1],
    [mkSubK 0 1 1]
  ]

def specimenM1Cert : MeshLimitCert2D := ⟨2, specimenM1Stress, specimenM1Kin⟩

theorem specimenM1_cert_ok :
    checkMeshLimit specimenM1Prob specimenM1Cert = some (2, 2) := by
  decide +kernel

theorem specimenM1_capacity :
    sSup specimenM1Prob.staticCapacitySet = (2 : ℝ) := by
  have h := checkMeshLimit_capacity specimenM1Prob specimenM1Cert 2 2 specimenM1_cert_ok
  norm_num at h; linarith [h.1, h.2]

/-! ## Specimen M2: 45°-Inclined Diamond Pier — Heyman Rigid No-Tension Masonry `[3, 3]` -/

-- Diamond vertices: A=(0,1), B=(1,0), M_R=(3/2,1/2), C=(2,1), D=(1,2), M_L=(1/2,3/2)
-- Lower half R0: `1 ≤ x + y ≤ 2`, Upper half R1: `2 ≤ x + y ≤ 3`
private def m2T0 : Tri2DRat := ⟨(0, 1), (1, 0), (3 / 2, 1 / 2)⟩        -- xmin = 0
private def m2T1 : Tri2DRat := ⟨(0, 1), (3 / 2, 1 / 2), (1 / 2, 3 / 2)⟩ -- xmin = 0
private def m2T2 : Tri2DRat := ⟨(1 / 2, 3 / 2), (3 / 2, 1 / 2), (2, 1)⟩ -- xmin = 1/2
private def m2T3 : Tri2DRat := ⟨(1 / 2, 3 / 2), (2, 1), (1, 2)⟩         -- xmin = 1/2

def specimenM2Prob : MeshProblem2D where
  regions := [
    ⟨m2T0, .noTensionRigid, (0, 0), (0, 0)⟩,
    ⟨m2T1, .noTensionRigid, (0, 0), (0, 0)⟩,
    ⟨m2T2, .noTensionRigid, (-1, -1), (1, 1)⟩,
    ⟨m2T3, .noTensionRigid, (-1, -1), (1, 1)⟩
  ]
  bdrySegs := [
    ⟨(0, 1), (1, 0), bcZeroD, bcZeroD⟩,         -- inclined clamped abutment `x + y = 1`
    ⟨(1, 0), (2, 1), bcZeroN, bcZeroN⟩,         -- inclined traction-free flank `x - y = 1`
    ⟨(2, 1), (1, 2), bcDeadN (-2), bcDeadN (-2)⟩, -- inclined loaded top `x + y = 3` (dead compression)
    ⟨(1, 2), (0, 1), bcZeroN, bcZeroN⟩          -- inclined traction-free flank `x - y = -1`
  ]

-- Lower half R0: σ = 0; Upper half R1: σ(x, y) = -(x + y - 2) * [[1, 1], [1, 1]] (exact NSD affine!)
private def m2SigUp : AffSym2Rat := ⟨⟨2, -1, -1⟩, ⟨2, -1, -1⟩, ⟨2, -1, -1⟩⟩

def specimenM2Stress : MeshStressCert2D where
  fineGroups := [
    [⟨m2T0, AffSym2Rat.zero, (0, 0)⟩],
    [⟨m2T1, AffSym2Rat.zero, (0, 0)⟩],
    [⟨m2T2, m2SigUp, (2, 2)⟩],
    [⟨m2T3, m2SigUp, (2, 2)⟩]
  ]
  interiorPairs := [
    (⟨(3 / 2, 1 / 2), (0, 1), AffSym2Rat.zero⟩, ⟨(0, 1), (3 / 2, 1 / 2), AffSym2Rat.zero⟩),
    (⟨(3 / 2, 1 / 2), (1 / 2, 3 / 2), AffSym2Rat.zero⟩, ⟨(1 / 2, 3 / 2), (3 / 2, 1 / 2), m2SigUp⟩),
    (⟨(2, 1), (1 / 2, 3 / 2), m2SigUp⟩, ⟨(1 / 2, 3 / 2), (2, 1), m2SigUp⟩)
  ]
  bdrySubGroups := [
    [mkSubS 0 1 (0, 1) (1, 0) AffSym2Rat.zero],
    [mkSubS 0 (1 / 2) (1, 0) (3 / 2, 1 / 2) AffSym2Rat.zero,
     mkSubS (1 / 2) 1 (3 / 2, 1 / 2) (2, 1) m2SigUp],
    [mkSubS 0 1 (2, 1) (1, 2) m2SigUp],
    [mkSubS 0 (1 / 2) (1, 2) (1 / 2, 3 / 2) m2SigUp,
     mkSubS (1 / 2) 1 (1 / 2, 3 / 2) (0, 1) AffSym2Rat.zero]
  ]

-- Kinematic crack: on R0, u = (x + y - 1)(1, 1) -> rank-1 PSD ε = [[1,1],[1,1]] (h = 0); on R1, u = (1, 1) rigid!
private def m2VelCrack : AffVecRat := ⟨⟨-1, 1, 1⟩, ⟨-1, 1, 1⟩⟩
private def m2VelRigid : AffVecRat := AffVecRat.const 1 1

def specimenM2Kin : MeshKinCert2D where
  fineGroups := [
    [⟨m2T0, m2VelCrack, ⟨0, 0, 0⟩, ⟨1, 1, 1⟩, 0⟩],
    [⟨m2T1, m2VelCrack, ⟨0, 0, 0⟩, ⟨1, 1, 1⟩, 0⟩],
    [⟨m2T2, m2VelRigid, ⟨0, 0, 0⟩, ⟨0, 0, 0⟩, 0⟩],
    [⟨m2T3, m2VelRigid, ⟨0, 0, 0⟩, ⟨0, 0, 0⟩, 0⟩]
  ]
  sortedCells := [
    ⟨m2T0, m2VelCrack⟩, ⟨m2T1, m2VelCrack⟩,
    ⟨m2T2, m2VelRigid⟩, ⟨m2T3, m2VelRigid⟩
  ]
  bdrySubGroups := [
    [mkSubK 0 1 0],
    [mkSubK 0 (1 / 2) 0, mkSubK (1 / 2) 1 2],
    [mkSubK 0 1 3],
    [mkSubK 0 (1 / 2) 3, mkSubK (1 / 2) 1 1]
  ]

def specimenM2Cert : MeshLimitCert2D := ⟨3, specimenM2Stress, specimenM2Kin⟩

theorem specimenM2_cert_ok :
    checkMeshLimit specimenM2Prob specimenM2Cert = some (3, 3) := by
  decide +kernel

theorem specimenM2_capacity :
    sSup specimenM2Prob.staticCapacitySet = (3 : ℝ) := by
  have h := checkMeshLimit_capacity specimenM2Prob specimenM2Cert 3 3 specimenM2_cert_ok
  norm_num at h; linarith [h.1, h.2]

/-! ## Specimen M3: Confined Mohr–Coulomb (`φ = 30°`) with Associative Dilatancy `[7, 7]` -/

def specimenM3Prob : MeshProblem2D where
  regions := [
    ⟨sqT0, .mohrCoulomb 1 (1 / 2), (0, 0), (0, 0)⟩,
    ⟨sqT1, .mohrCoulomb 1 (1 / 2), (0, 0), (0, 0)⟩
  ]
  bdrySegs := [
    ⟨(0, 0), (1, 0), bcZeroN, bcZeroD⟩,         -- bottom vertical roller
    ⟨(1, 0), (1, 1), bcDeadN (-1), bcZeroN⟩,    -- right dead lateral confining pressure `σ_xx = -1`
    ⟨(1, 1), (0, 1), bcZeroN, bcLiveN (-1)⟩,    -- top live downward compressive punch
    ⟨(0, 1), (0, 0), bcZeroD, bcZeroN⟩          -- left horizontal roller
  ]

private def m3Sig : AffSym2Rat := AffSym2Rat.const ⟨-1, -7, 0⟩

def specimenM3Stress : MeshStressCert2D where
  fineGroups := [
    [⟨sqT0, m3Sig, (0, 0)⟩],
    [⟨sqT1, m3Sig, (0, 0)⟩]
  ]
  interiorPairs := [
    (⟨(1, 1), (0, 0), m3Sig⟩, ⟨(0, 0), (1, 1), m3Sig⟩)
  ]
  bdrySubGroups := [
    [mkSubS 0 1 (0, 0) (1, 0) m3Sig],
    [mkSubS 0 1 (1, 0) (1, 1) m3Sig],
    [mkSubS 0 1 (1, 1) (0, 1) m3Sig],
    [mkSubS 0 1 (0, 1) (0, 0) m3Sig]
  ]

private def m3Vel : AffVecRat := ⟨⟨0, 3, 0⟩, ⟨0, 0, -1⟩⟩  -- `v = (3x, -y)`, dilatant `q = diag(3, -1)`, `h = 4`

def specimenM3Kin : MeshKinCert2D where
  fineGroups := [
    [⟨sqT0, m3Vel, ⟨0, 0, 0⟩, ⟨3, -1, 0⟩, 4⟩],
    [⟨sqT1, m3Vel, ⟨0, 0, 0⟩, ⟨3, -1, 0⟩, 4⟩]
  ]
  sortedCells := [⟨sqT0, m3Vel⟩, ⟨sqT1, m3Vel⟩]
  bdrySubGroups := [
    [mkSubK 0 1 0], [mkSubK 0 1 0], [mkSubK 0 1 1], [mkSubK 0 1 1]
  ]

def specimenM3Cert : MeshLimitCert2D := ⟨7, specimenM3Stress, specimenM3Kin⟩

theorem specimenM3_cert_ok :
    checkMeshLimit specimenM3Prob specimenM3Cert = some (7, 7) := by
  decide +kernel

theorem specimenM3_capacity :
    sSup specimenM3Prob.staticCapacitySet = (7 : ℝ) := by
  have h := checkMeshLimit_capacity specimenM3Prob specimenM3Cert 7 7 specimenM3_cert_ok
  norm_num at h; linarith [h.1, h.2]

/-! ## Specimen M4: Plane-Stress von Mises (`sy = 2`) Equibiaxial Tension `[2, 2]` -/

def specimenM4Prob : MeshProblem2D where
  regions := [
    ⟨sqT0, .vonMisesPlaneStress 2, (0, 0), (0, 0)⟩,
    ⟨sqT1, .vonMisesPlaneStress 2, (0, 0), (0, 0)⟩
  ]
  bdrySegs := [
    ⟨(0, 0), (1, 0), bcZeroN, bcZeroD⟩,
    ⟨(1, 0), (1, 1), bcLiveN 1, bcZeroN⟩,
    ⟨(1, 1), (0, 1), bcZeroN, bcLiveN 1⟩,
    ⟨(0, 1), (0, 0), bcZeroD, bcZeroN⟩
  ]

private def m4Sig : AffSym2Rat := AffSym2Rat.const ⟨2, 2, 0⟩
private def m4Vel : AffVecRat := ⟨⟨0, 1, 0⟩, ⟨0, 0, 1⟩⟩

def specimenM4Cert : MeshLimitCert2D :=
  ⟨2,
   { fineGroups := [[⟨sqT0, m4Sig, (0, 0)⟩], [⟨sqT1, m4Sig, (0, 0)⟩]]
     interiorPairs := [(⟨(1, 1), (0, 0), m4Sig⟩, ⟨(0, 0), (1, 1), m4Sig⟩)]
     bdrySubGroups := [
       [mkSubS 0 1 (0, 0) (1, 0) m4Sig], [mkSubS 0 1 (1, 0) (1, 1) m4Sig],
       [mkSubS 0 1 (1, 1) (0, 1) m4Sig], [mkSubS 0 1 (0, 1) (0, 0) m4Sig]
     ] },
   { fineGroups := [[⟨sqT0, m4Vel, ⟨0, 0, 0⟩, ⟨1, 1, 0⟩, 4⟩], [⟨sqT1, m4Vel, ⟨0, 0, 0⟩, ⟨1, 1, 0⟩, 4⟩]]
     sortedCells := [⟨sqT0, m4Vel⟩, ⟨sqT1, m4Vel⟩]
     bdrySubGroups := [[mkSubK 0 1 0], [mkSubK 0 1 0], [mkSubK 0 1 1], [mkSubK 0 1 1]] }⟩

theorem specimenM4_cert_ok :
    checkMeshLimit specimenM4Prob specimenM4Cert = some (2, 2) := by
  decide +kernel

theorem specimenM4_capacity :
    sSup specimenM4Prob.staticCapacitySet = (2 : ℝ) := by
  have h := checkMeshLimit_capacity specimenM4Prob specimenM4Cert 2 2 specimenM4_cert_ok
  norm_num at h; linarith [h.1, h.2]

/-! ## Specimen M5: Non-Rectangular Re-Entrant L-Bracket 2D Bilinear Elasticity `[-43/8, -19/4]` -/

-- L-bracket `[0, 2]² \ (1, 2]²` sorted by `xminQ`:
private def lT0 : Tri2DRat := ⟨(0, 0), (1, 0), (1, 1)⟩ -- xmin = 0
private def lT1 : Tri2DRat := ⟨(0, 0), (1, 1), (0, 1)⟩ -- xmin = 0
private def lT2 : Tri2DRat := ⟨(0, 1), (1, 1), (1, 2)⟩ -- xmin = 0
private def lT3 : Tri2DRat := ⟨(0, 1), (1, 2), (0, 2)⟩ -- xmin = 0
private def lT4 : Tri2DRat := ⟨(1, 0), (2, 0), (2, 1)⟩ -- xmin = 1
private def lT5 : Tri2DRat := ⟨(1, 0), (2, 1), (1, 1)⟩ -- xmin = 1

private def lBody : ℚ × ℚ := (-(1 / 2), -(1 / 2))

-- Exact bilinear stress `σ*(x, y) = [[y, (x+y)/2], [(x+y)/2, x]]`
private def lSig : AffSym2Rat := ⟨⟨0, 0, 1⟩, ⟨0, 1, 0⟩, ⟨0, 1 / 2, 1 / 2⟩⟩

def specimenM5Prob : MeshProblem2D where
  regions := [
    ⟨lT0, .elastic 1 0, lBody, (0, 0)⟩,
    ⟨lT1, .elastic 1 0, lBody, (0, 0)⟩,
    ⟨lT2, .elastic 1 0, lBody, (0, 0)⟩,
    ⟨lT3, .elastic 1 0, lBody, (0, 0)⟩,
    ⟨lT4, .elastic 1 0, lBody, (0, 0)⟩,
    ⟨lT5, .elastic 1 0, lBody, (0, 0)⟩
  ]
  bdrySegs := [
    ⟨(0, 0), (2, 0), bcZeroD, bcZeroD⟩,                                                    -- bottom clamped (length 2)
    ⟨(2, 0), (2, 1), .neumann ⟨0, 0, 1⟩ (AffScalarRat.const 0),
                     .neumann ⟨1, 0, 1 / 2⟩ (AffScalarRat.const 0)⟩,                       -- right lower `x = 2`
    ⟨(2, 1), (1, 1), .neumann ⟨1 / 2, 1 / 2, 0⟩ (AffScalarRat.const 0),
                     .neumann ⟨0, 1, 0⟩ (AffScalarRat.const 0)⟩,                           -- re-entrant horizontal `y = 1`
    ⟨(1, 1), (1, 2), .neumann ⟨0, 0, 1⟩ (AffScalarRat.const 0),
                     .neumann ⟨1 / 2, 0, 1 / 2⟩ (AffScalarRat.const 0)⟩,                   -- re-entrant vertical `x = 1`
    ⟨(1, 2), (0, 2), .neumann ⟨1, 1 / 2, 0⟩ (AffScalarRat.const 0),
                     .neumann ⟨0, 1, 0⟩ (AffScalarRat.const 0)⟩,                           -- top `y = 2`
    ⟨(0, 2), (0, 0), bcZeroD, bcZeroD⟩                                                     -- left clamped (length 2)
  ]

def specimenM5Stress : MeshStressCert2D where
  fineGroups := [
    [⟨lT0, lSig, lBody⟩], [⟨lT1, lSig, lBody⟩], [⟨lT2, lSig, lBody⟩],
    [⟨lT3, lSig, lBody⟩], [⟨lT4, lSig, lBody⟩], [⟨lT5, lSig, lBody⟩]
  ]
  interiorPairs := [
    (⟨(1, 1), (0, 0), lSig⟩, ⟨(0, 0), (1, 1), lSig⟩), -- T0 / T1
    (⟨(1, 0), (1, 1), lSig⟩, ⟨(1, 1), (1, 0), lSig⟩), -- T0 / T5
    (⟨(1, 1), (0, 1), lSig⟩, ⟨(0, 1), (1, 1), lSig⟩), -- T1 / T2
    (⟨(1, 2), (0, 1), lSig⟩, ⟨(0, 1), (1, 2), lSig⟩), -- T2 / T3
    (⟨(2, 1), (1, 0), lSig⟩, ⟨(1, 0), (2, 1), lSig⟩)  -- T4 / T5
  ]
  bdrySubGroups := [
    [mkSubS 0 (1 / 2) (0, 0) (1, 0) lSig, mkSubS (1 / 2) 1 (1, 0) (2, 0) lSig],
    [mkSubS 0 1 (2, 0) (2, 1) lSig],
    [mkSubS 0 1 (2, 1) (1, 1) lSig],
    [mkSubS 0 1 (1, 1) (1, 2) lSig],
    [mkSubS 0 1 (1, 2) (0, 2) lSig],
    [mkSubS 0 (1 / 2) (0, 2) (0, 1) lSig, mkSubS (1 / 2) 1 (0, 1) (0, 0) lSig]
  ]

-- Conforming P₁ interpolant of `u*(x, y) = (xy, xy)` on the 6 L-bracket triangles:
private def lV0 : AffVecRat := ⟨⟨0, 0, 1⟩, ⟨0, 0, 1⟩⟩
private def lV1 : AffVecRat := ⟨⟨0, 1, 0⟩, ⟨0, 1, 0⟩⟩
private def lV2 : AffVecRat := ⟨⟨-1, 1, 1⟩, ⟨-1, 1, 1⟩⟩
private def lV3 : AffVecRat := ⟨⟨0, 2, 0⟩, ⟨0, 2, 0⟩⟩
private def lV4 : AffVecRat := ⟨⟨0, 0, 2⟩, ⟨0, 0, 2⟩⟩
private def lV5 : AffVecRat := ⟨⟨-1, 1, 1⟩, ⟨-1, 1, 1⟩⟩

def specimenM5Kin : MeshKinCert2D where
  fineGroups := [
    [⟨lT0, lV0, lV0.strainQ, ⟨0, 0, 0⟩, 0⟩],
    [⟨lT1, lV1, lV1.strainQ, ⟨0, 0, 0⟩, 0⟩],
    [⟨lT2, lV2, lV2.strainQ, ⟨0, 0, 0⟩, 0⟩],
    [⟨lT3, lV3, lV3.strainQ, ⟨0, 0, 0⟩, 0⟩],
    [⟨lT4, lV4, lV4.strainQ, ⟨0, 0, 0⟩, 0⟩],
    [⟨lT5, lV5, lV5.strainQ, ⟨0, 0, 0⟩, 0⟩]
  ]
  sortedCells := [
    ⟨lT0, lV0⟩, ⟨lT1, lV1⟩, ⟨lT2, lV2⟩,
    ⟨lT3, lV3⟩, ⟨lT4, lV4⟩, ⟨lT5, lV5⟩
  ]
  bdrySubGroups := [
    [mkSubK 0 (1 / 2) 0, mkSubK (1 / 2) 1 4],
    [mkSubK 0 1 4],
    [mkSubK 0 1 5],
    [mkSubK 0 1 2],
    [mkSubK 0 1 3],
    [mkSubK 0 (1 / 2) 3, mkSubK (1 / 2) 1 1]
  ]

def specimenM5Cert : MeshEnergyCert2D := ⟨specimenM5Stress, specimenM5Kin⟩

theorem specimenM5_cert_ok :
    checkMeshEnergy specimenM5Prob specimenM5Cert = some (-(43 / 8), -(19 / 4)) := by
  decide +kernel

theorem specimenM5_energy_bracket :
    (∀ (w : PiecewiseC1Field specimenM5Prob.domain) (W_w : ℝ × ℝ → ℝ),
      specimenM5Prob.SatisfiesDirichlet w →
      IntegrableOn W_w specimenM5Prob.domain volume →
      (∀ᵐ z ∂(volume.restrict specimenM5Prob.domain),
        (specimenM5Prob.lawAt z).primalDensityEReal (w.strain z) ≤ (W_w z : EReal)) →
      ((-(43 / 8) : ℚ) : ℝ) ≤ (∫ z in specimenM5Prob.domain, W_w z) - specimenM5Prob.deadWork w) ∧
    (∃ (v : PiecewiseC1Field specimenM5Prob.domain) (U_v : ℝ × ℝ → ℝ),
      specimenM5Prob.SatisfiesDirichlet v ∧
      IntegrableOn U_v specimenM5Prob.domain volume ∧
      (∀ᵐ z ∂(volume.restrict specimenM5Prob.domain),
        (specimenM5Prob.lawAt z).primalDensityEReal (v.strain z) ≤ (U_v z : EReal)) ∧
      (∫ z in specimenM5Prob.domain, U_v z) - specimenM5Prob.deadWork v = ((-(19 / 4) : ℚ) : ℝ)) :=
  checkMeshEnergy_sound specimenM5Prob specimenM5Cert (-(43 / 8)) (-(19 / 4)) specimenM5_cert_ok

/-! ## Specimen M6: Heterogeneous Elasticity + Elastic No-Tension Masonry Composite `[3/4, 3/4]` -/

private def m6L0 : Tri2DRat := ⟨(0, 0), (1 / 2, 0), (1 / 2, 1)⟩ -- x ∈ [0, 1/2] elastic
private def m6L1 : Tri2DRat := ⟨(0, 0), (1 / 2, 1), (0, 1)⟩
private def m6R0 : Tri2DRat := ⟨(1 / 2, 0), (1, 0), (1, 1)⟩     -- x ∈ [1/2, 1] no-tension masonry
private def m6R1 : Tri2DRat := ⟨(1 / 2, 0), (1, 1), (1 / 2, 1)⟩

private def m6GX : AffScalarRat := ⟨0, -1, 0⟩  -- `u_x = -x`
private def m6GY : AffScalarRat := ⟨0, 0, 1⟩   -- `u_y = y`

def specimenM6Prob : MeshProblem2D where
  regions := [
    ⟨m6L0, .elastic 1 0, (0, 0), (0, 0)⟩,
    ⟨m6L1, .elastic 1 0, (0, 0), (0, 0)⟩,
    ⟨m6R0, .noTensionElastic 1 0, (0, 0), (0, 0)⟩,
    ⟨m6R1, .noTensionElastic 1 0, (0, 0), (0, 0)⟩
  ]
  bdrySegs := [
    ⟨(0, 0), (1, 0), .dirichlet m6GX, .dirichlet m6GY⟩,
    ⟨(1, 0), (1, 1), .dirichlet m6GX, .dirichlet m6GY⟩,
    ⟨(1, 1), (0, 1), .dirichlet m6GX, .dirichlet m6GY⟩,
    ⟨(0, 1), (0, 0), .dirichlet m6GX, .dirichlet m6GY⟩
  ]

private def m6SigEl : AffSym2Rat := AffSym2Rat.const ⟨-1, 1, 0⟩
private def m6SigMa : AffSym2Rat := AffSym2Rat.const ⟨-1, 0, 0⟩
private def m6Vel : AffVecRat := ⟨m6GX, m6GY⟩

def specimenM6Cert : MeshEnergyCert2D :=
  ⟨{ fineGroups := [
       [⟨m6L0, m6SigEl, (0, 0)⟩], [⟨m6L1, m6SigEl, (0, 0)⟩],
       [⟨m6R0, m6SigMa, (0, 0)⟩], [⟨m6R1, m6SigMa, (0, 0)⟩]
     ]
     interiorPairs := [
       (⟨(1 / 2, 1), (0, 0), m6SigEl⟩,     ⟨(0, 0), (1 / 2, 1), m6SigEl⟩),
       (⟨(1 / 2, 0), (1 / 2, 1), m6SigEl⟩, ⟨(1 / 2, 1), (1 / 2, 0), m6SigMa⟩),
       (⟨(1, 1), (1 / 2, 0), m6SigMa⟩,     ⟨(1 / 2, 0), (1, 1), m6SigMa⟩)
     ]
     bdrySubGroups := [
       [mkSubS 0 (1 / 2) (0, 0) (1 / 2, 0) m6SigEl, mkSubS (1 / 2) 1 (1 / 2, 0) (1, 0) m6SigMa],
       [mkSubS 0 1 (1, 0) (1, 1) m6SigMa],
       [mkSubS 0 (1 / 2) (1, 1) (1 / 2, 1) m6SigMa, mkSubS (1 / 2) 1 (1 / 2, 1) (0, 1) m6SigEl],
       [mkSubS 0 1 (0, 1) (0, 0) m6SigEl]
     ] },
   { fineGroups := [
       [⟨m6L0, m6Vel, ⟨-1, 1, 0⟩, ⟨0, 0, 0⟩, 0⟩],
       [⟨m6L1, m6Vel, ⟨-1, 1, 0⟩, ⟨0, 0, 0⟩, 0⟩],
       [⟨m6R0, m6Vel, ⟨-1, 0, 0⟩, ⟨0, 1, 0⟩, 0⟩],
       [⟨m6R1, m6Vel, ⟨-1, 0, 0⟩, ⟨0, 1, 0⟩, 0⟩]
     ]
     sortedCells := [⟨m6L0, m6Vel⟩, ⟨m6L1, m6Vel⟩, ⟨m6R0, m6Vel⟩, ⟨m6R1, m6Vel⟩]
     bdrySubGroups := [
       [mkSubK 0 (1 / 2) 0, mkSubK (1 / 2) 1 2],
       [mkSubK 0 1 2],
       [mkSubK 0 (1 / 2) 3, mkSubK (1 / 2) 1 1],
       [mkSubK 0 1 1]
     ] }⟩

theorem specimenM6_cert_ok :
    checkMeshEnergy specimenM6Prob specimenM6Cert = some (3 / 4, 3 / 4) := by
  decide +kernel

/-! ## Specimen M7: Box Plasticity Unstructured Regression `[1, 1]` (Completes All 7 Laws) -/

def specimenM7Prob : MeshProblem2D where
  regions := [
    ⟨sqT0, .plasticBox 2 1 2, (0, 0), (0, 0)⟩,
    ⟨sqT1, .plasticBox 2 1 2, (0, 0), (0, 0)⟩
  ]
  bdrySegs := [
    ⟨(0, 0), (1, 0), bcZeroD, bcZeroD⟩,
    ⟨(1, 0), (1, 1), bcZeroN, bcZeroN⟩,
    ⟨(1, 1), (0, 1), bcZeroN, bcLiveN 1⟩,
    ⟨(0, 1), (0, 0), bcZeroN, bcZeroN⟩
  ]

private def m7Sig : AffSym2Rat := AffSym2Rat.const ⟨0, 1, 0⟩
private def m7Vel : AffVecRat := ⟨AffScalarRat.const 0, ⟨0, 0, 1⟩⟩

def specimenM7Cert : MeshLimitCert2D :=
  ⟨1,
   { fineGroups := [[⟨sqT0, m7Sig, (0, 0)⟩], [⟨sqT1, m7Sig, (0, 0)⟩]]
     interiorPairs := [(⟨(1, 1), (0, 0), m7Sig⟩, ⟨(0, 0), (1, 1), m7Sig⟩)]
     bdrySubGroups := [
       [mkSubS 0 1 (0, 0) (1, 0) m7Sig], [mkSubS 0 1 (1, 0) (1, 1) m7Sig],
       [mkSubS 0 1 (1, 1) (0, 1) m7Sig], [mkSubS 0 1 (0, 1) (0, 0) m7Sig]
     ] },
   { fineGroups := [[⟨sqT0, m7Vel, ⟨0, 0, 0⟩, ⟨0, 1, 0⟩, 1⟩], [⟨sqT1, m7Vel, ⟨0, 0, 0⟩, ⟨0, 1, 0⟩, 1⟩]]
     sortedCells := [⟨sqT0, m7Vel⟩, ⟨sqT1, m7Vel⟩]
     bdrySubGroups := [[mkSubK 0 1 0], [mkSubK 0 1 0], [mkSubK 0 1 1], [mkSubK 0 1 1]] }⟩

theorem specimenM7_cert_ok :
    checkMeshLimit specimenM7Prob specimenM7Cert = some (1, 1) := by
  decide +kernel

/-! ## Adversarial Tamper Rejection Suite (10 Kernel-Proved `= none` Theorems) -/

/-- Tamper 1: Overlapping fine triangles inside a coarse region (`m1S0a` duplicated) → rejected. -/
def tamperM1Cert : MeshLimitCert2D :=
  { specimenM1Cert with
    stress := { specimenM1Stress with
      fineGroups := [
        [⟨m1S0a, m1Sig, (0, 0)⟩, ⟨m1S0a, m1Sig, (0, 0)⟩],
        [⟨m1S1a, m1Sig, (0, 0)⟩, ⟨m1S1b, m1Sig, (0, 0)⟩]
      ] } }

theorem tamperM1_overlapping_tris_rejected :
    checkMeshLimit specimenM1Prob tamperM1Cert = none := by
  decide +kernel

/-- Tamper 2: Inverted (clockwise, `det2Q < 0`) fine triangle → rejected. -/
def tamperM2Cert : MeshLimitCert2D :=
  { specimenM7Cert with
    stress := { specimenM7Cert.stress with
      fineGroups := [[⟨⟨(0, 0), (1, 1), (1, 0)⟩, m7Sig, (0, 0)⟩], [⟨sqT1, m7Sig, (0, 0)⟩]] } }

theorem tamperM2_inverted_tri_rejected :
    checkMeshLimit specimenM7Prob tamperM2Cert = none := by
  decide +kernel

/-- Tamper 3: Missing mated interior half-edge pair → rejected. -/
def tamperM3Cert : MeshLimitCert2D :=
  { specimenM1Cert with
    stress := { specimenM1Stress with interiorPairs := specimenM1Stress.interiorPairs.tail } }

theorem tamperM3_missing_mated_edge_rejected :
    checkMeshLimit specimenM1Prob tamperM3Cert = none := by
  decide +kernel

/-- Tamper 4: Interior traction jump across mated diagonal (`σ_yy = 2` vs `σ_yy = 1` on `T0/T1`) → rejected. -/
private def m7SigBad : AffSym2Rat := AffSym2Rat.const ⟨0, 1 / 2, 0⟩
def tamperM4Cert : MeshLimitCert2D :=
  { specimenM7Cert with
    stress := {
      fineGroups := [[⟨sqT0, m7SigBad, (0, 0)⟩], [⟨sqT1, m7Sig, (0, 0)⟩]]
      interiorPairs := [(⟨(1, 1), (0, 0), m7SigBad⟩, ⟨(0, 0), (1, 1), m7Sig⟩)]
      bdrySubGroups := [
        [mkSubS 0 1 (0, 0) (1, 0) m7SigBad], [mkSubS 0 1 (1, 0) (1, 1) m7SigBad],
        [mkSubS 0 1 (1, 1) (0, 1) m7Sig],    [mkSubS 0 1 (0, 1) (0, 0) m7Sig]
      ] } }

theorem tamperM4_traction_jump_rejected :
    checkMeshLimit specimenM7Prob tamperM4Cert = none := by
  decide +kernel

/-- Tamper 5: Non-incompressible plane-strain von Mises kinematic flow (`q = diag(0, 1)`) → rejected. -/
def tamperM5Cert : MeshLimitCert2D :=
  { specimenM1Cert with
    kin := {
      fineGroups := [[⟨sqT0, m7Vel, ⟨0, 0, 0⟩, ⟨0, 1, 0⟩, 1⟩], [⟨sqT1, m7Vel, ⟨0, 0, 0⟩, ⟨0, 1, 0⟩, 1⟩]]
      sortedCells := [⟨sqT0, m7Vel⟩, ⟨sqT1, m7Vel⟩]
      bdrySubGroups := [[mkSubK 0 1 0], [mkSubK 0 1 0], [mkSubK 0 1 1], [mkSubK 0 1 1]]
    } }

theorem tamperM5_non_incompressible_vm_rejected :
    checkMeshLimit specimenM1Prob tamperM5Cert = none := by
  decide +kernel

/-- Tamper 6: Small tensile stress (`σ_xx = +1/100`) inside Heyman rigid masonry → rejected. -/
private def m2SigTensile : AffSym2Rat := ⟨⟨1 / 100, 0, 0⟩, AffScalarRat.const 0, AffScalarRat.const 0⟩
def tamperM6Cert : MeshLimitCert2D :=
  { specimenM2Cert with
    stress := { specimenM2Stress with
      fineGroups := [
        [⟨m2T0, m2SigTensile, (0, 0)⟩], [⟨m2T1, AffSym2Rat.zero, (0, 0)⟩],
        [⟨m2T2, m2SigUp, (2, 2)⟩],      [⟨m2T3, m2SigUp, (2, 2)⟩]
      ] } }

theorem tamperM6_tensile_heyman_masonry_rejected :
    checkMeshLimit specimenM2Prob tamperM6Cert = none := by
  decide +kernel

/-- Tamper 7: Mohr–Coulomb kinematic flow violating associative dilatancy (`v = (2x, -y)`, `q = diag(2, -1)`) → rejected. -/
private def m3VelBad : AffVecRat := ⟨⟨0, 2, 0⟩, ⟨0, 0, -1⟩⟩
def tamperM7Cert : MeshLimitCert2D :=
  { specimenM3Cert with
    kin := {
      fineGroups := [[⟨sqT0, m3VelBad, ⟨0, 0, 0⟩, ⟨2, -1, 0⟩, 4⟩], [⟨sqT1, m3VelBad, ⟨0, 0, 0⟩, ⟨2, -1, 0⟩, 4⟩]]
      sortedCells := [⟨sqT0, m3VelBad⟩, ⟨sqT1, m3VelBad⟩]
      bdrySubGroups := [[mkSubK 0 1 0], [mkSubK 0 1 0], [mkSubK 0 1 1], [mkSubK 0 1 1]]
    } }

theorem tamperM7_mohr_coulomb_dilatancy_rejected :
    checkMeshLimit specimenM3Prob tamperM7Cert = none := by
  decide +kernel

/-- Tamper 8: Wrong roller Dirichlet component (`u_y = 1` on bottom roller `bcY = dirichlet 0`) → rejected. -/
private def m1VelBadRoller : AffVecRat := ⟨⟨0, -1, 0⟩, ⟨1, 0, 1⟩⟩
def tamperM8Cert : MeshLimitCert2D :=
  { specimenM1Cert with
    kin := {
      fineGroups := [[⟨sqT0, m1VelBadRoller, ⟨0, 0, 0⟩, ⟨-1, 1, 0⟩, 2⟩],
                     [⟨sqT1, m1VelBadRoller, ⟨0, 0, 0⟩, ⟨-1, 1, 0⟩, 2⟩]]
      sortedCells := [⟨sqT0, m1VelBadRoller⟩, ⟨sqT1, m1VelBadRoller⟩]
      bdrySubGroups := [[mkSubK 0 1 0], [mkSubK 0 1 0], [mkSubK 0 1 1], [mkSubK 0 1 1]]
    } }

theorem tamperM8_wrong_roller_bc_rejected :
    checkMeshLimit specimenM1Prob tamperM8Cert = none := by
  decide +kernel

/-- Tamper 9: Boundary subdivision gap (top segment stops at `t1 = 1/2 < 1`) → rejected. -/
def tamperM9Cert : MeshLimitCert2D :=
  { specimenM1Cert with
    kin := { specimenM1Kin with
      bdrySubGroups := [[mkSubK 0 1 0], [mkSubK 0 1 0], [mkSubK 0 (1 / 2) 1], [mkSubK 0 1 1]] } }

theorem tamperM9_boundary_gap_rejected :
    checkMeshLimit specimenM1Prob tamperM9Cert = none := by
  decide +kernel

/-- Tamper 10: Discontinuous kinematic jump across shared interior diagonal → rejected. -/
private def m7VelJump : AffVecRat := ⟨AffScalarRat.const 0, ⟨0, 0, 2⟩⟩
def tamperM10Cert : MeshLimitCert2D :=
  { specimenM7Cert with
    kin := {
      fineGroups := [[⟨sqT0, m7Vel, ⟨0, 0, 0⟩, ⟨0, 1, 0⟩, 1⟩],
                     [⟨sqT1, m7VelJump, ⟨0, 0, 0⟩, ⟨0, 2, 0⟩, 2⟩]]
      sortedCells := [⟨sqT0, m7Vel⟩, ⟨sqT1, m7VelJump⟩]
      bdrySubGroups := [[mkSubK 0 1 0], [mkSubK 0 1 0], [mkSubK 0 1 1], [mkSubK 0 1 1]]
    } }

theorem tamperM10_kin_jump_rejected :
    checkMeshLimit specimenM7Prob tamperM10Cert = none := by
  decide +kernel

/-- Tamper 11: Hidden internal rigid line (opposite pair of interior Dirichlet segments along the
diagonal `(0,0) ↔ (1,1)` with stress & kin certs matching it) → rejected by `checkProblemBdry`. -/
def tamperM11Prob : MeshProblem2D :=
  { specimenM7Prob with
    bdrySegs := specimenM7Prob.bdrySegs ++
      [⟨(1, 1), (0, 0), bcZeroD, bcZeroD⟩, ⟨(0, 0), (1, 1), bcZeroD, bcZeroD⟩] }

def tamperM11Cert : MeshLimitCert2D :=
  { specimenM7Cert with
    stress := { specimenM7Cert.stress with
      interiorPairs := []
      bdrySubGroups := specimenM7Cert.stress.bdrySubGroups ++
        [[mkSubS 0 1 (1, 1) (0, 0) m7Sig], [mkSubS 0 1 (0, 0) (1, 1) m7Sig]] }
    kin := { specimenM7Cert.kin with
      bdrySubGroups := specimenM7Cert.kin.bdrySubGroups ++ [[mkSubK 0 1 0], [mkSubK 0 1 1]] } }

theorem tamperM11_interior_segment_pair_rejected :
    checkMeshLimit tamperM11Prob tamperM11Cert = none := by
  decide +kernel

/-- Tamper 12: Clockwise boundary segment `(0, 1) → (1, 1)` on top edge → rejected. -/
def tamperM12Prob : MeshProblem2D :=
  { specimenM7Prob with
    bdrySegs := [
      ⟨(0, 0), (1, 0), bcZeroD, bcZeroD⟩,
      ⟨(1, 0), (1, 1), bcZeroN, bcZeroN⟩,
      ⟨(0, 1), (1, 1), bcZeroN, bcLiveN 1⟩,  -- reversed clockwise!
      ⟨(0, 1), (0, 0), bcZeroN, bcZeroN⟩
    ] }

theorem tamperM12_clockwise_bdry_seg_rejected :
    checkMeshLimit tamperM12Prob specimenM7Cert = none := by
  decide +kernel

/-- Tamper 13: Nonzero Dirichlet displacement `g = 1` in limit mode → rejected (not silently ignored). -/
def tamperM13Prob : MeshProblem2D :=
  { specimenM7Prob with
    bdrySegs := [
      ⟨(0, 0), (1, 0), .dirichlet (AffScalarRat.const 1), bcZeroD⟩,
      ⟨(1, 0), (1, 1), bcZeroN, bcZeroN⟩,
      ⟨(1, 1), (0, 1), bcZeroN, bcLiveN 1⟩,
      ⟨(0, 1), (0, 0), bcZeroN, bcZeroN⟩
    ] }

theorem tamperM13_nonzero_dirichlet_in_limit_rejected :
    checkMeshLimit tamperM13Prob specimenM7Cert = none := by
  decide +kernel

/-- Tamper 14: Nonzero live body load in dead-load energy mode → rejected (not silently ignored). -/
def tamperM14Prob : MeshProblem2D :=
  { specimenM6Prob with
    regions := [
      ⟨m6L0, .elastic 1 0, (0, 0), (0, 1)⟩,  -- nonzero live body load!
      ⟨m6L1, .elastic 1 0, (0, 0), (0, 0)⟩,
      ⟨m6R0, .noTensionElastic 1 0, (0, 0), (0, 0)⟩,
      ⟨m6R1, .noTensionElastic 1 0, (0, 0), (0, 0)⟩
    ] }

theorem tamperM14_nonzero_live_in_energy_rejected :
    checkMeshEnergy tamperM14Prob specimenM6Cert = none := by
  decide +kernel

/-- Tamper 15: Hanging node along interior diagonal in static stress mesh (`sqT0` unsplit, `sqT1`
split at midpoint `(1/2, 1/2)` of diagonal) → rejected by mated-edge permutation check. -/
private def hangT1a : Tri2DRat := ⟨(0, 0), (1 / 2, 1 / 2), (0, 1)⟩
private def hangT1b : Tri2DRat := ⟨(1 / 2, 1 / 2), (1, 1), (0, 1)⟩

def tamperM15Cert : MeshLimitCert2D :=
  { specimenM7Cert with
    stress := {
      fineGroups := [[⟨sqT0, m7Sig, (0, 0)⟩], [⟨hangT1a, m7Sig, (0, 0)⟩, ⟨hangT1b, m7Sig, (0, 0)⟩]]
      interiorPairs := [
        (⟨(1 / 2, 1 / 2), (0, 1), m7Sig⟩, ⟨(0, 1), (1 / 2, 1 / 2), m7Sig⟩),
        (⟨(1, 1), (0, 0), m7Sig⟩, ⟨(0, 0), (1 / 2, 1 / 2), m7Sig⟩)  -- mismatched hanging edge!
      ]
      bdrySubGroups := specimenM7Cert.stress.bdrySubGroups
    } }

theorem tamperM15_hanging_node_stress_rejected :
    checkMeshLimit specimenM7Prob tamperM15Cert = none := by
  decide +kernel

end UnifiedContinuum.MeshSpecimens2D
