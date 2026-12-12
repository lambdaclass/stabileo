# Michell (1904): the limits of economy of material in frame-structures — first version

Route: `/research/benchmarks/michell-1904`.
Research, partly engine benchmarks track. The optimal trusses are found by a linear program and then
analysed by Stabileo's production 2D solver and kinematic analysis. The engine has no layout
optimizer. The linear program is solved two ways:
- **Engine simplex:** the engine's own simplex (`certify::plastic::simplex_min_sum`, made public by
  this change; its code is untouched), on the small grids.
- **Interior point:** a primal-dual interior point written for this benchmark, whose normal
  equations are factorised by the engine's Cholesky, on the large ones.

Citation from Crossref: A. G. M. Michell (1904), "The limits of economy of material in
frame-structures", The London, Edinburgh, and Dublin Philosophical Magazine and Journal of Science
8(47), 589–597, doi:10.1080/14786440409463229.

## What is checked

Michell showed that a frame of least volume for a given load and stress limit has its bars along
the lines of a virtual strain field ε with |ε| ≤ 1, and that it lies on |ε| = 1. Its volume is then
the work of the load on that field.

The benchmark (`engine/tests/benchmarks/michell_1904.json`):
- **Problem:** the three-point problem, a unit load midway between two pins 2a = 2 apart. Its least
  volume is (1 + π/2) P a / σ.
- **Ground structures:** grids of spacing 1/2 to 1/16 over [0, 2] × [−1, 1], with every pair of grid
  nodes joined unless the bar passes through another node. The finest has 361 328 potential bars.
- **The linear program:** min Σ L|N| subject to equilibrium. Its dual is Michell's virtual field.

## Results (VALIDATION.json, written by `engine/tests/benchmarks/michell_1904.rs`)

| Check | Observed | Tolerance |
|---|---|---|
| Grids of 1/2 and 1/3: interior point against the engine's simplex | 2.2e-12 | 1e-9 |
| Grids whose optimum falls below (1 + π/2) P a / σ | 0 | 0 |
| Grid of 1/16: relative excess over (1 + π/2) P a / σ | 5.6e-3 | 1e-2 |
| Grid of 1/16: largest virtual strain over 1 on any potential bar | 0 | 1e-6 |
| Grid of 1/16: largest \| \|ε\| − 1 \| on the bars that carry force | 3.4e-13 | 1e-6 |
| Engine simplex's dual, grid of 1/3: largest virtual strain over 1 | 4.4e-15 | 1e-9 |
| Simplex optimum, rigid joints, production solver: largest \| \|σ_axial\|/σ − 1 \| | 2.1e-6 | 1e-3 |
| Same: load-point work against σ²V/E | 9.0e-7 | 1e-3 |

**What the runs show:**
- **Volumes:** 3.000, 2.667, 2.667, 2.611, 2.603, 2.595 and 2.585 P a / σ as the grid refines, always
  above Michell's 2.5708 and within 0.56 % of it at 1/16.
- **Michell's criterion:** the dual holds it exactly. No potential bar strains more than 1, and every
  bar that carries force strains exactly 1.
- **The vertex optimum on the grid of 1/3 has 5 members.** Pin-jointed, it is a mechanism. Least-volume
  trusses for one load are often funicular linkages, and the solver rightly refuses it.
- **With rigid joints:** the production solver finds every member at ±σ in its axial stress, with
  only a little bending. The load-point work is σ²V/E, the energy of a design stressed to σ
  everywhere.

## Engine finding

The engine's simplex was written for the small linear programs of plastic limit analysis. Its pivot
budget is 50 pivots per column, and every pivot touches the whole dense tableau. On the 2 040-bar
grid of 1/4 it ran for over 25 minutes before returning nothing. The 840-column starting set of the
grid of 1/5 already took 4.4 s. Ground structures need a sparse or interior-point method, which is
why the large grids here use one.

## Limits

- **The paper:** we did not have its figures, and none of its numbers are reproduced. The closed
  form is that of this three-point problem as the literature states it, and the ground structures
  approach it from above.
- **The interior point:** it is written for this benchmark. It is not a production solver.
