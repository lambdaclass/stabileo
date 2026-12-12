# Bathe and Dvorkin (1986): the general shell element — first version

Route: `/research/benchmarks/bathe-dvorkin-1986`.
Research, not a design tool. Engine benchmarks track: Stabileo's production degenerated shell
(`element::curved_shell`: a continuum-based four-node shell with per-node directors and MITC4 tying
of the transverse shear) beside the flat MITC4 (`element::quad`), through the production assembly
and 3D linear solver, with no research solver and no change to the engine.

Citation from Crossref: K.-J. Bathe and E. N. Dvorkin (1986), "A formulation of general shell
elements — the use of mixed interpolation of tensorial components", International Journal for
Numerical Methods in Engineering 22(3), 697–722, doi:10.1002/nme.1620220312.

## What is checked

Bathe and Dvorkin built a general shell from the three-dimensional continuum. Directors at the nodes
let the element follow the curved geometry, and the MITC4 tying keeps it free of shear locking.
Stabileo's curved shell is this element. The case (`engine/tests/benchmarks/bathe_dvorkin_1986.json`)
uses the shared mesh builder (`shell_surfaces.rs`) for:

- one free curved element on a cylindrical patch: only the six rigid-body modes;
- MacNeal and Harder's Scordelis–Lo roof, pinched cylinder and pinched hemisphere with an 18° hole,
  on 4 to 32 divisions, with the curved element and the flat MITC4 on the same meshes.

The references are MacNeal and Harder's normalisation values: 0.3024, 1.8248e-5 and 0.094. Later
shell studies give 0.0924 for the converged hemisphere.

## Results (VALIDATION.json, written by `engine/tests/benchmarks/bathe_dvorkin_1986.rs`)

| Check | Observed | Tolerance |
|---|---|---|
| Zero-energy modes besides the six rigid-body motions | 0 | 0 |
| Roof, curved element: steps where the sag does not grow | 0 | 0 |
| Roof, curved element: Aitken extrapolation of 8, 16, 32 against 0.3024 | 3.1e-3 | 1e-2 |
| Cylinder, curved element, 32 × 32, against 1.8248e-5 | 6.9e-3 | 1e-2 |
| Cylinder, 16 and 32: meshes where the curved element is not closer than MITC4 | 0 | 0 |
| Hemisphere, curved element: meshes whose result the engine withholds | 0 | 0 |
| Hemisphere, curved element, 16 × 16, against 0.094 | 1.3e-2 | 2e-2 |

**How the two elements differ:**
- **Roof:** the curved element approaches the sag from below at every step, as a displacement
  element should. The flat MITC4 starts above it and comes down.
- **Cylinder:** the curved element is closer at every mesh.
- **Hemisphere:** the engine withholds the flat MITC4 results at 4, 8 and 16 divisions (known issue
  #798: distorted MITC4 quadrilaterals can be about ten times too stiff in membrane bending). The
  curved element solves every mesh, and at 16 × 16 gives 0.0927, between 0.0924 and 0.094.

## Limits

We did not have the paper's tables, so the problems and references are MacNeal and Harder's. Only
the linear analysis is checked; the paper's large-displacement formulation is not.
