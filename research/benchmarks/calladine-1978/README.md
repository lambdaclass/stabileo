# Calladine (1978): tensegrity and Maxwell's rule — first version

Route: `/research/benchmarks/calladine-1978`.
Research, not a design tool. Engine benchmarks track: the production 3D truss element, linear
solver, kinematic analysis and geometric stiffness, with no research solver and no change to the engine.

Citation from Crossref: C. R. Calladine (1978), "Buckminster Fuller's 'Tensegrity' structures and
Clerk Maxwell's rules for the construction of stiff frames", International Journal of Solids and
Structures 14(2), doi:10.1016/0020-7683(78)90052-5. Crossref has no abstract, so the catalogue has
no summary.

## What is checked

Fuller's triangular prism has two cable triangles of radius r, the top one at height h and turned by
a twist. Three struts and three vertical cables join them. It has 6 joints and 12 bars, and six
support restraints hold it as a rigid body, so Maxwell's count 3j − 6 = b says it is just stiff.
At a twist of 150° the equilibrium matrix loses one rank. That gives one state of self-stress and
one infinitesimal mechanism (Calladine's s = 1, m = 1), and the self-stress, once applied as a
prestress, stiffens the mechanism. The case is `engine/tests/benchmarks/calladine_1978.json`:
r = h = 1 m, struts 10 cm² and cables 1 cm², E = 200 GPa.

`reference.py` gives the closed form of the self-stress, found from joint equilibrium and checked at
all six joints: the horizontal cables carry 1, the vertical cables √(r²(2 − √3) + h²)/r, and the
struts −√(r²(2 + √3) + h²)/r.

## Results (VALIDATION.json, written by `engine/tests/benchmarks/calladine_1978.rs`)

| Check | Observed | Tolerance |
|---|---|---|
| s and m from the rank at 150°, 140°, 160° (1, 0, 0) and dof − b = m − s | 0 wrong | 0 |
| Engine kinematic analysis (`analyze_kinematics_3d`): mechanisms at the same twists | 0 wrong | 0 |
| Production linear solver refuses exactly the twist with a mechanism | 0 wrong | 0 |
| Self-stress from the null space against the closed form | 5.3e-15 | 1e-10 |
| Unstressed prism at 150°: smallest eigenvalue of K over its largest | 3.2e-17 | 1e-12 |
| Mechanism stiffness q′(K + Kg)q is linear in the prestress | 1.9e-13 | 1e-9 |
| Cables in tension make K + Kg positive definite; the reversed self-stress does not | 0 sign errors | 0 |
| Linear solves near 150°: twist displacement grows as 1/(twist − 150)², \|order − 2\| | 5.7e-3 | 0.05 |

Kg is built by the production `build_kg_from_forces_3d` from the self-stress scaled to 10 kN in
the horizontal cables, and K by the production `assemble_3d`. The replay
(`results/stabileo_results.json`) holds the twist sweep of the linear solves that the page draws.

## Limits

We could not get the paper, so the prism and its sizes are ours. The engine has no solver
that starts from a prestress, so the page shows the stiffening from the native test and does not
solve the prestressed prism under load.
