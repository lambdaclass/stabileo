# Bathe and Dvorkin (1985): the MITC4 plate — first version

Route: `/research/benchmarks/bathe-dvorkin-1985`.
Research, not a design tool. Engine benchmarks track: Stabileo's production four-node shell (MITC4
transverse shear, `element::quad`) through the production assembly and 3D linear solver, with no
research solver and no change to the engine.

Citation from Crossref: K.-J. Bathe and E. N. Dvorkin (1985), "A four-node plate bending element
based on Mindlin/Reissner plate theory and a mixed interpolation", International Journal for
Numerical Methods in Engineering 21(2), 367–383, doi:10.1002/nme.1620210213.

## What is checked

Bathe and Dvorkin interpolated the transverse shear strains of a four-node Mindlin plate from
values tied at the edge midpoints. The element then does not lock as the plate gets thin, has no
spurious zero-energy modes, and stays reliable on distorted meshes. Stabileo's quadrilateral plates
and shells use this tying. The case (`engine/tests/benchmarks/bathe_dvorkin_1985.json`) covers:

- one free element, square and distorted: its 24 × 24 stiffness from the production assembly must
  have exactly six zero eigenvalues, the rigid-body motions;
- a patch of five distorted quadrilaterals whose boundary nodes are held to a constant-curvature
  field;
- a 1 m square plate, E = 200 GPa, ν = 0.3, simply supported with the slope along each edge held
  ("hard"), under 10 kN/m², with t/a from 0.1 to 0.0001 on 4 to 32 divisions. It is compared with
  Navier's series, with the Reissner–Mindlin shear term from `reference.py`;
- the clamped plate at t/a = 0.001 on regular meshes and on meshes with every interior node but the centre moved
  by 0.2 h.

## Results (VALIDATION.json, written by `engine/tests/benchmarks/bathe_dvorkin_1985.rs`)

| Check | Observed | Tolerance |
|---|---|---|
| Zero-energy modes besides the six rigid-body motions (square and distorted) | 0 | 0 |
| Patch test: largest error of an interior node's w or slope | 1.2e-12 | 1e-6 |
| t/a 0.1 to 0.0001, 32 × 32: against the Reissner–Mindlin series | 3.1e-4 | 2e-3 |
| t/a 0.01 to 0.0001: \|order − 2\| from 16 to 32 divisions | 8.9e-3 | 0.1 |
| t/a 0.001 and 0.0001, coarse 8 × 8: difference from Kirchhoff | 5.2e-3 | 1.5e-2 |
| Clamped, distorted mesh: gap to the regular mesh at 64 × 64 | 1.7e-3 | 5e-3 |
| The same gap from 32 to 64: \|order − 2\| | 3.0e-2 | 0.25 |
| Clamped, regular 32 × 32: against Timoshenko's 0.00126 | 3.5e-3 | 5e-3 |

**How to read the results:**
- **No locking:** a locking element would be too stiff by a factor of order (a/t)², that is 10⁶ at
  t/a = 0.001. MITC4 is within half a percent on an 8 × 8 mesh.
- **Distortion:** on the distorted mesh the error is larger, 2.4 % at 16 × 16, but it closes at the
  same rate as on the regular one.
- **Clamped plate:** Timoshenko's table has three figures, which limits how close that check can be.

## Limits

We did not have the paper's tables, so the meshes are ours and the references are the classical
plate solutions. Stabileo has no displacement-based (locking) four-node element to set beside
MITC4, so locking is shown by how little the coefficient moves, not by contrast.
