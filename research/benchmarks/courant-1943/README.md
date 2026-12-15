# Courant (1943): Ritz on triangles, the torsion of a bar — first version

Route: `/research/benchmarks/courant-1943`.
Research, not a design tool. Engine benchmarks track: the production section torsion solver
(`section::torsion::solve_torsion`, P1 triangles over Prandtl's stress function), its Delaunay mesher
(`section::mesh::mesh_section`), and the 3D frame solver for the editor export, with no research
solver and no change to the engine.

Citation from Crossref: R. Courant (1943), "Variational methods for the solution of problems of
equilibrium and vibrations", Bulletin of the American Mathematical Society 49(1), 1–23,
doi:10.1090/s0002-9904-1943-07818-4. Crossref has no abstract, so the catalogue has no summary.

## What is checked

Courant proposed the Ritz method with functions that are linear on each triangle of a mesh, the
start of what became the finite element method, and illustrated it on Saint-Venant torsion.
Stabileo's section solver uses the same method for every cross-section the app shows:
−∇²φ = 2 inside, φ = 0 on the boundary, J = 2∫φ dA. Because the Ritz method minimises the energy,
J computed this way can only fall below the exact value, and with linear triangles its error falls
as h².

The case (`engine/tests/benchmarks/courant_1943.json`) covers solid rectangles 1 m wide with aspect
ratios 1, 2 and 4. Each is cut into uniform grids of right triangles with 4 to 64 divisions across
the width, the kind of mesh Courant drew. The square is also meshed with the app's own Delaunay
mesher at five sizes, scaled as the app's section endpoints scale it. One of those sizes is
A/2000, the size the app picks for every section. `reference.py` gives the exact series solution (J = 0.140577 b⁴ and
τmax = 0.675314 b for the square).

## Results (VALIDATION.json, written by `engine/tests/benchmarks/courant_1943.rs`)

| Check | Observed | Tolerance |
|---|---|---|
| Uniform meshes whose J is not below the exact one (15 meshes) | 0 | 0 |
| Order of the error in J from 32 to 64 divisions, largest \|order − 2\| | 3.3e-3 | 0.02 |
| Richardson extrapolation of the two finest uniform meshes against the exact J | 2.4e-6 | 2e-5 |
| Largest shear stress on the 64-division mesh against the exact one | 2.3e-2 | 3e-2 |
| The app's Delaunay meshes of the square whose J is not below the exact one | 0 | 0 |
| The app's finest Delaunay mesh of the square: error in J | 4.3e-4 | 1e-3 |
| The square at the app's automatic mesh size (A/2000): error in J | 1.7e-3 | 5e-3 |

The shear stress is constant on each triangle, so its error at the boundary falls only as h. That
is why its tolerance is looser than the one on J.

## Limits

The paper's site refused our automated access, so the example meshes and numbers here are ours
and are compared with the exact series solution, not with figures printed in the paper.
