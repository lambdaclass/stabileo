# Turner, Clough, Martin and Topp (1956): constant-strain triangles — first version

Route: `/research/benchmarks/turner-1956`.
Research, not a design tool. Engine benchmarks track: the production shell element's
constant-strain membrane (the DKT+CST triangle), no research solver and no change to the engine.

Citation from Crossref: M. J. Turner, R. W. Clough, H. C. Martin, L. J. Topp (1956), "Stiffness
and Deflection Analysis of Complex Structures", Journal of the Aeronautical Sciences 23(9),
doi:10.2514/8.3664. Crossref has no abstract, so the catalogue has no summary.

## The case

A plane-stress cantilever, 10 m long, 2 m deep and 0.1 m thick, E = 30 000 MPa, ν = 0.25, with a
100 kN shear load at the free end (`engine/tests/benchmarks/turner_1956.json`). It is meshed in
the XY plane with the engine's triangular shell element, out-of-plane translation and both bending
rotations restrained, so only the membrane (the constant-strain triangle of the paper) works. The
clamped edge carries the exact elasticity displacements as prescribed displacements and the free
edge a parabolic shear traction lumped consistently to its nodes, so the finite element problem has
the elasticity solution of Timoshenko and Goodier as its exact answer. Meshes: 8 × 2, 16 × 4,
32 × 8 and 64 × 16 rectangles, each split into two triangles.

The patch test imposes a linear displacement field on the boundary of an eight-triangle patch with
an off-centre interior node.

## Results (VALIDATION.json, written by `engine/tests/benchmarks/turner_1956.rs`)

| Check | Observed | Tolerance |
|---|---|---|
| Patch test: interior node displacement, relative error | 3.3e-16 | 1e-10 |
| Patch test: principal stresses of all eight triangles, relative error | 1.9e-15 | 1e-10 |
| Tip deflection over the exact one, every mesh | 0.985 | ≤ 1 |
| Tip deflection, 64 × 16 mesh, relative error | 1.5e-2 | 2e-2 |
| Convergence order 32 × 8 → 64 × 16 (\|order − 2\|) | 0.068 | 0.15 |
| Richardson extrapolation from the two finest meshes, relative error | 9.5e-4 | 2e-3 |

The tip error is −49 %, −20 %, −5.8 % and −1.5 %: the constant-strain triangle is stiff in bending,
always deflects less than the exact beam and converges as h². Extrapolating the two finest meshes
removes most of the error.

## Limits

The paper was not available to us; the comparison is with the elasticity solution, not with its
figures. In the editor the cantilever opens fully clamped instead of with the exact displacements on
its clamped edge; the difference is below the discretization error of the meshes offered.
