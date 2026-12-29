# Schek (1974): the force density method — first version

Route: `/research/benchmarks/schek-1974`.
Research, not a design tool. Engine benchmarks track: the force density method run as one linear
solve of Stabileo's production 3D solver. No research solver, no change to the engine.

Citation from Crossref: H.-J. Schek (1974), "The force density method for form finding and
computation of general networks", Computer Methods in Applied Mechanics and Engineering 3(1),
115–134, doi:10.1016/0045-7825(74)90045-0.

## The method in Stabileo

Schek fixed the ratio q = force / length of every cable. The nonlinear equilibrium of a net then
becomes linear in its node coordinates: Σ q (x_j − x_i) + p_i = 0 at every free node, with the
fixed nodes given. This is the stiffness equation of a network of springs of stiffness q that act
equally in the three directions.

**How the production solver runs it:**
- **Cables:** each cable is a zero-length `connector` with k_axial = k_shear = k_shear_z = q. At
  zero length a connector acts in global axes, with stiffness q·I.
- **Start:** every node starts at the origin.
- **Boundary:** the fixed nodes are moved to their positions by prescribed displacements.
- **Load:** the free nodes carry the load.

The solver's displacements are then the form, in all three coordinates. A finite-length connector
would not do, because its shear springs act through rigid arms on the end rotations. The engine
refuses it in a model without rotations, which is the right call.

## Results (VALIDATION.json, written by `engine/tests/benchmarks/schek_1974.rs`)

The case is `engine/tests/benchmarks/schek_1974.json`.

| Check | Observed | Tolerance |
|---|---|---|
| Uniform q, boundary on the hyperbolic paraboloid: \|z − 4c(x − ½)(y − ½)\| and plan drift | 4.4e-16 | 1e-12 |
| Flat boundary, load w h² per node: \|order − 2\| of the centre sag against the membrane value | 5.6e-3 | 0.05 |
| Flat boundary, 32 × 32: relative difference from the membrane value 0.07367 w/q | 7.7e-4 | 1e-3 |
| Every net: largest equilibrium residual at a free node, over the nodal load or, where there is none, the largest bar force | 4.3e-13 | 1e-9 |
| Corners fixed, edges free: edge densities whose inward bow does not shrink | 0 | 0 |
| Corners fixed: largest difference from `reference.py`'s own solve | 2.7e-15 | 1e-12 |
| Corners fixed: change when every force density is multiplied by 10 | 1.0e-15 | 1e-12 |

**What the runs show:**
- **The hypar:** a uniform net on a saddle boundary is exactly the hyperbolic paraboloid, because
  xy is discrete-harmonic.
- **The loaded net:** it converges at order 2 to the membrane, 0.07367 w/q at the centre (Poisson
  series in `reference.py`).
- **Free edges:** with only the corners fixed, the edge cables bow inward by 0.306, 0.232, 0.136,
  0.081 and 0.045 of the span as their force density goes from 1 to 20 times the net's.
- **Ratios only:** the form depends only on the ratios of the force densities.

## Limits

We did not have the paper's figures, so no number is read from them. The nets are square grids. The
paper's general networks, its iterative extension to prescribed lengths or forces, and cable
elasticity are not modelled.
