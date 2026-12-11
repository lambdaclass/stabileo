# Bathe, Iosilevich and Chapelle (2000): an evaluation of MITC shells — first version

Route: `/research/benchmarks/bathe-2000`.
Research, not a design tool. Engine benchmarks track: Stabileo's production curved shell, flat MITC4
and facet MITC9 through the production 3D linear solver, with no research solver and no change to
the engine.

Citation from Crossref: K.-J. Bathe, A. Iosilevich and D. Chapelle (2000), "An evaluation of the
MITC shell elements", Computers & Structures 75(1), 1–30, doi:10.1016/s0045-7949(99)00214-x.

## What is checked

The paper asks whether an element converges **uniformly**: for a given mesh, the error should not
grow as the shell gets thinner. It tests this on hyperboloids. The case
(`engine/tests/benchmarks/bathe_2000.json`) is the clamped hyperboloid x² + z² = 1 + y², |y| ≤ 1,
under the pressure cos 2θ, E = 200 GPa, ν = 1/3, modelled as one eighth with symmetry. It is
membrane-dominated, so t w tends to a limit. Three thicknesses, t/L = 1/100, 1/1000 and 1/10000, are
solved on uniform meshes with the curved shell and MITC4 (8 to 64 divisions) and with MITC9 (4 to 32
elements). The reference of each thickness is the Richardson extrapolation of the curved shell on
32 and 64 divisions.

## Results (VALIDATION.json, written by `engine/tests/benchmarks/bathe_2000.rs`)

| Check | Observed | Tolerance |
|---|---|---|
| Curved shell, 16 × 16: largest over smallest error across the three thicknesses | 1.21 | 1.5 |
| Curved shell: \|order − 2\| from 16 to 32, every thickness | 0.076 | 0.2 |
| 64 × 64: MITC4 against the curved shell, every thickness | 1.7e-4 | 2e-3 |
| Curved shell, 64 × 64: change of t w from 1/1000 to 1/10000 | 2.1e-3 | 5e-3 |

**What the runs show (`observations` in `VALIDATION.json`):**

| Element | Error at 16 × 16, t/L = 1/100 | 1/1000 | 1/10000 |
|---|---|---|---|
| Curved shell | 1.2 % | 1.3 % | 1.5 % |
| Flat MITC4 | 1.1 % | 1.2 % | 6.1 % |
| Facet MITC9 (8 × 8 elements, same nodes) | 0.8 % | 42 % | 49 % |

- **Curved shell:** it converges uniformly.
- **Flat MITC4:** it is uniform down to 1/1000 and loses some accuracy on coarse meshes at 1/10000
  (18 % at 8 × 8), but it recovers by 32 × 32.
- **Facet MITC9:** it does not converge uniformly. On this thin curved shell it is far too stiff on
  coarse and medium meshes, 63 % off with 16 × 16 elements at 1/10000. It is the same weakness the
  Bucalem and Bathe page shows on the curved roof: a flat nine-node facet cannot represent the
  curvature inside the element. This is an engine finding, stated here and on the page rather than
  hidden by a tolerance.

## Limits

We did not have the paper's figures. The paper measures errors in its s-norm over graded meshes. The
page uses the displacement at one point on uniform meshes, against an extrapolated reference. The
free hyperboloid (bending-dominated) has layers along its characteristic lines that uniform meshes
of this size do not resolve, so it is not checked.
