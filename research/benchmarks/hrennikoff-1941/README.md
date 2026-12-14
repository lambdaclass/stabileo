# Hrennikoff (1941): plane stress as a framework of bars — first version

Route: `/research/benchmarks/hrennikoff-1941`.
Research, not a design tool. Engine benchmarks track: the production 2D truss element and linear
solver, no research solver and no change to the engine.

Citation from Crossref: A. Hrennikoff (1941), "Solution of Problems of Elasticity by the Framework
Method", Journal of Applied Mechanics 8(4), doi:10.1115/1.4009129. Crossref has no abstract, so the
catalogue has no summary.

## The framework

A plate of thickness t is replaced by square cells of side a, each with its four sides and both
diagonals as pin-jointed bars of the plate's own E. Requiring the bars to store the same strain
energy as the plate under any uniform strain fixes everything: the side bars get 3at/4 (3at/8 on the
boundary, where only one cell shares them), the diagonals 3√2·at/8, and Poisson's ratio must be 1/3.
Matching the εxεy and
γ² terms gives 2ν/(1 − ν) = 1, hence ν = 1/3.

## The case

The same cantilever as the Turner (1956) page with ν = 1/3: 10 × 2 × 0.1 m, E = 30 000 MPa,
100 kN of end shear (`engine/tests/benchmarks/hrennikoff_1941.json`). The clamped edge carries the
exact elasticity displacements, the free edge a parabolic shear lumped to its nodes. Frameworks of
5 × 1, 10 × 2, 20 × 4 and 40 × 8 square cells.

## Results (VALIDATION.json, written by `engine/tests/benchmarks/hrennikoff_1941.rs`)

| Check | Observed | Tolerance |
|---|---|---|
| Uniform strain on a 2 × 2 framework: interior node displacement | 0 (to round-off) | 1e-10 |
| Uniform strain: edge reactions against σ·t·height | 0 (to round-off) | 1e-10 |
| Tip deflection over the exact one, every framework | below 1 | ≤ 1 |
| Tip deflection, 40 × 8 cells | 1.9e-2 | 2.5e-2 |
| \|order − 2\|, 20 × 4 → 40 × 8 | 0.09 | 0.15 |
| Richardson extrapolation of the two finest frameworks | 1.4e-3 | 3e-3 |

The framework reproduces uniform strain exactly, which is what makes it converge: the tip error goes
−54 %, −23 %, −7.1 % and −1.9 %, as h², always stiffer than the plate.

## Limits

The paper was not available to us; the areas come from the energy equivalence above, not from its
text. The square framework only represents ν = 1/3. In the editor the framework opens as a 2D
truss, fully pinned at the clamped edge instead of the exact edge displacements.
