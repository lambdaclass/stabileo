# Batoz, Bathe and Ho (1980): the discrete Kirchhoff triangle — first version

Route: `/research/benchmarks/batoz-1980`.
Research, not a design tool. Engine benchmarks track: Stabileo's production plate element, the DKT
triangle with a CST membrane, through the production 3D linear solver, with no research solver and
no change to the engine.

Citation from Crossref: J.-L. Batoz, K.-J. Bathe and L.-W. Ho (1980), "A study of three-node
triangular plate bending elements", International Journal for Numerical Methods in Engineering
15(12), 1771–1812, doi:10.1002/nme.1620151205.

## What is checked

Batoz, Bathe and Ho compared three-node bending triangles and recommended the discrete Kirchhoff
triangle (DKT). It imposes the Kirchhoff hypothesis at discrete points, so it has no transverse
shear to lock, and it passes the patch test. Stabileo's plates are DKT triangles. The case
(`engine/tests/benchmarks/batoz_1980.json`) covers:

- a patch of ten distorted triangles (MacNeal and Harder's outline) whose boundary nodes are held to
  the deflection and slopes of a constant-curvature field;
- a square plate 1 m wide, 1 cm thick, E = 200 GPa, ν = 0.3, simply supported (soft: w = 0, free
  rotations) or clamped, under 10 kN/m² or a central 10 kN load, on 4, 8, 16 and 32 divisions. Each
  cell is cut along one diagonal (`diagonal`) or along alternating ones (`crossed`);
- the same plate at thicknesses 0.1, 0.01 and 0.001 m.

`reference.py` evaluates Navier's series for the simply supported plate. For the clamped plate the
reference is Timoshenko and Woinowsky-Krieger's table (0.00126 q a⁴/D and 0.00560 P a²/D), which is
given to three figures.

## Results (VALIDATION.json, written by `engine/tests/benchmarks/batoz_1980.rs`)

| Check | Observed | Tolerance |
|---|---|---|
| Patch test: largest error of an interior node's w or slope | 7.4e-16 | 1e-9 |
| Simply supported, uniform and point, both patterns, 32 × 32: against Navier | 1.7e-3 | 2e-3 |
| Simply supported, uniform, both patterns: \|order − 2\| from 16 to 32 divisions | 1.8e-2 | 0.1 |
| Clamped, uniform and point, both patterns: Richardson of 16 and 32 against the table | 4.4e-3 | 5e-3 |
| 32 × 32: largest difference between the two patterns | 8.1e-4 | 3e-3 |
| 16 × 16, thickness 0.1 to 0.001 m: spread of w D / (q a⁴) | 1.6e-12 | 1e-6 |

Under a point load the deflection beneath the load converges more slowly than h², so the order is
checked on the uniform pressure only. The clamped comparison is as good as the table's third figure:
the extrapolated coefficient is 0.0012654, against the table's rounded 0.00126. The same h²
extrapolation is applied under the point load, where it is only approximate: it moves the 32 × 32
coefficient by at most 0.25 %, the order of the table's third-figure rounding.

## Limits

We did not have the paper's tables, so the meshes are ours and the references are the classical
solutions. Stabileo implements only the DKT, so the paper's comparison with the hybrid stress (HSM)
and selective reduced integration (SRI) triangles is not reproduced.
