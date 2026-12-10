# Gilbert and Tyas (2003): layout optimization of large-scale pin-jointed frames — first version

Route: `/research/benchmarks/gilbert-2003`.
Research, partly engine benchmarks track. Member adding is run on the linear programs of ground
structures, which are solved two ways:
- **Interior point:** a primal-dual interior point written for these benchmarks (the one of
  `michell-1904`), now with its normal equations factorised by the engine's sparse Cholesky;
- **Engine simplex:** the engine's own simplex, on the small grid.

Citation from Crossref: M. Gilbert and A. Tyas (2003), "Layout optimization of large-scale
pin-jointed frames", Engineering Computations 20(8), 1044–1064, doi:10.1108/02644400310503017.

## What is checked

A ground structure that joins every pair of nodes grows with the square of their number, and its
linear program soon becomes too large. Gilbert and Tyas's member adding avoids it:
1. Start from the bars that join neighbouring nodes.
2. Solve the linear program.
3. Read the virtual strain of every potential bar from the dual.
4. Add the bars strained beyond 1, which are the ones that could lower the volume.
5. Repeat until none is.

The final dual then satisfies Michell's criterion on the whole ground structure, which certifies
that the small linear program's optimum is the full one's.

The case (`engine/tests/benchmarks/gilbert_2003.json`) is Michell's three-point problem: a unit load
midway between two pins 2 apart, on grids from 1/8 to 1/32 over [0, 2] × [−1, 1]. The largest grid
has 5 428 376 potential bars.

## Results (VALIDATION.json, written by `engine/tests/benchmarks/gilbert_2003.rs`)

| Check | Observed | Tolerance |
|---|---|---|
| Grids whose number of potential bars differs from `reference.py`'s count | 0 | 0 |
| Grids of 1/8 and 1/12: member adding against the full ground structure | 5.7e-10 | 1e-7 |
| Every grid: largest virtual strain over 1 on any potential bar at the end | 7.4e-5 | 1e-4 |
| Grid of 1/32: share of the potential bars in the final linear program | 0.71 % | 2 % |
| Refinements from 1/8 to 1/32 whose least volume rises | 0 | 0 |
| Grid of 1/32: excess over Michell's (1 + π/2) P a / σ | 0.21 % | 0.5 % |
| Grid of 1/3: member adding on the engine's simplex against its full ground structure | 1.7e-16 | 1e-9 |

**What the runs show:**

| Grid | Potential bars | Final LP | Rounds | Least volume (P a / σ) |
|---|---|---|---|---|
| 1/8 | 25 456 | 1 509 | 4 | 2.602564 |
| 1/16 | 361 328 | 6 703 | 8 | 2.585065 |
| 1/24 | 1 753 472 | 18 430 | 8 | 2.577062 |
| 1/32 | 5 428 376 | 38 650 | 10 | 2.576162 |

- **Speed:** on this machine member adding finished the grid of 1/16 in about 1 s. The full ground
  structure took 23 s with a dense factorisation and 33 s with the sparse one, whose normal equations
  fill in completely.
- **Times:** they are left out of the evidence because they change from run to run.

## Engine findings

- **Engine simplex:** on the grid of 1/3, member adding on it reproduces its own full optimum. From
  the grid of 1/4 on, it returns no answer, even on member adding's small linear programs, which hold
  a few hundred bars. It stops within seconds (`observations.engineSimplex`). The simplex was written
  for plastic limit analysis and does not handle these degenerate programs.
- **Interior point:** near the optimum its iterates can drift away again, because the normal
  equations lose accuracy. It keeps its best iterate and returns it once 25 iterations bring no
  improvement.

## Limits

- **The paper:** we did not have its figures, and none of its numbers are reproduced. Its examples
  and its member-adding heuristics (how many bars to add each round) are not copied. Here at most as
  many bars are added each round as the grid has nodes, the worst first.
- **The interior point:** it is research code, not a production solver.
