# Kane and Lubensky (2014): topological boundary modes in isostatic lattices — first version

Route: `/research/benchmarks/kane-2014`.
Research, not a design tool. Engine benchmarks track: the lattices are pin-jointed trusses through
Stabileo's production kinematic analysis and linear solver, and their zero modes come from the
equilibrium matrix with the engine's Jacobi eigensolver. No research solver, no change to the
engine.

Citation from Crossref: C. L. Kane and T. C. Lubensky (2014), "Topological boundary modes in
isostatic lattices", Nature Physics 10(1), 39–45, doi:10.1038/nphys2835 (online December 2013).

## What is checked

An isostatic (Maxwell) lattice has as many bonds as degrees of freedom per cell. Kane and Lubensky
showed that where its floppy modes go at a free edge is set by a bulk topological invariant, the
polarization R_T = Σ_p a_p sgn(x_p)/2 of their deformed kagome lattice (x₁, x₂, x₃; z). It is
independent of z. The site positions follow the paper (d₁ = a₁/2 + s₂, d₂ = a₂/2 − s₁, d₃ = a₃/2).
The bonds join the midpoints of the triangular lattice's edges, two triangles per cell. A site that
no bond reaches, such as the bottom row's third sites, is left out.

The case (`engine/tests/benchmarks/kane_2014.json`):
- **Lattices:** all eight sign octants of x = (±0.1, ±0.1, ±0.1), z = 0. These are the twisted
  lattices (+++) and (−−−), and the six polarized ones.
- **Strips:** along a₁, free on both edges.
- **The k = π sector:** one cell repeated with alternating sign (an antiperiodic Bloch strip). The
  edge modes there are exponentially localized, so each edge's count is an integer.
- **Counting per edge:** the sum over the bottom half's sites of the diagonal of the projector onto
  the zero modes. The count does not depend on the choice of basis.

## Results (VALIDATION.json, written by `engine/tests/benchmarks/kane_2014.rs`)

| Check | Observed | Tolerance |
|---|---|---|
| k = π, 16 rows, eight lattices: largest distance of an edge count from an integer | 2.3e-5 | 1e-3 |
| Lattices whose bottom-edge count moves from the twisted lattice's by other than −G·R_T/2π | 0 | 0 |
| Lattices whose bulk winding numbers of arg det Q(k) differ from −R_T (sign of e^{+ik·R}) | 0 | 0 |
| Lattices whose edge counts change when z goes from 0 to 0.05 | 0 | 0 |
| 1e-4 over the spectral gap above the zero modes | 0.0087 | 1 |
| Strips (1 to 4 cells, periodic and antiperiodic, 8 and 12 rows) with zero modes ≠ 2N_s − N_b | 0 | 0 |
| Loaded strips with zero modes that the production solver solves | 0 | 0 |

**What the runs show:**
- **Twisted lattices:** 1 zero mode on the bottom edge and 2 on the top. The two edges are cut
  differently.
- **R_T along the edge:** the same 1 and 2. The polarization is parallel to the edge, so G·R_T = 0.
- **R_T across the edge:** one mode moves from one edge to the other, in the direction R_T points.
  The counts become 0 and 3, or 2 and 1. With R_T = ±a₃ the bottom edge has no floppy mode at all
  at this wavenumber: it is rigid.
- **The invariant itself:** the bulk winding numbers reproduce R_T for all eight octants.

## Engine findings

- **Mechanism count:** the production kinematic analysis counts fewer mechanisms than exist on 7 of
  the 64 strips, all twisted lattices 12 rows wide (for instance 2 instead of 3, or 9 instead of 12). The spectrum shows no ambiguity: the zero eigenvalues sit at 1e-17 and the next one at 2e-2.
  The pivot-based rank does not reveal the exponentially localized modes. The solver still refuses
  every one of these strips, so no result is wrong; only the number of mechanisms it reports is.
  Recorded under `engineCountMismatches`.
- **Constraint ties:** for a `linearMPC` with equal coefficients, the engine eliminates the last
  term. With the master written last, several ties share one eliminated DOF, and all but the last
  are dropped with only a warning. A one-cell periodic strip then shows 24 mechanisms instead of 3.
  The test writes each ghost last, so every tie eliminates its own ghost. Recorded under
  `mpcTieOrder`.

## Limits

- **The paper:** we did not have its figures. Its parameters (±0.1) are those of its domain-wall
  figure, and no number is read from a plot.
- **Strip edges:** the strips are cut by whole cells along a₁, not with the paper's terminations.
  The local count ν_L of the edges is what it is, and the test checks the topological shift on top
  of it.
- **Finite-strip modes:** a mode at a free edge is exactly zero only if the far edge is also free.
  With a clamped far edge it decays to a small nonzero frequency, as the paper notes for finite
  strips, so clamped strips are not used.
