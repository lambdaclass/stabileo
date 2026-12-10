# Maxwell (1864): counting bars and joints — first version

Route: `/research/benchmarks/maxwell-1864`.
Research, not a design tool. Engine benchmarks track: the production 2D truss element and linear
solver, no research solver and no change to the engine.

Citation from Crossref: J. Clerk Maxwell (1864), "On the calculation of the equilibrium and stiffness
of frames", Philosophical Magazine 27(182), doi:10.1080/14786446408643668. Crossref has no abstract,
so the catalogue has no summary.

## What is checked

Maxwell counted: a plane pin-jointed frame with j joints needs 2j − 3 bars to be stiff. The
equilibrium matrix A (free degrees of freedom × bars) makes the count exact: with r its rank,
s = b − r states of self-stress and m = dof − r mechanisms, and dof − b = m − s
(Calladine's form of the rule). Six frames (`engine/tests/benchmarks/maxwell_1864.json`):

| Frame | Joints | Bars | Free dof | Rank | s | m | Engine |
|---|---|---|---|---|---|---|---|
| Triangle | 3 | 3 | 3 | 3 | 0 | 0 | solves |
| Square | 4 | 4 | 5 | 4 | 0 | 1 | refuses (mechanism) |
| Square with one diagonal | 4 | 5 | 5 | 5 | 0 | 0 | solves |
| Square with both diagonals | 4 | 6 | 5 | 5 | 1 | 0 | solves |
| Two collinear bars between pins | 3 | 2 | 2 | 1 | 1 | 1 | refuses (mechanism) |
| Six-panel Pratt truss | 12 | 21 | 21 | 21 | 0 | 0 | solves |

The collinear pair is Maxwell's exception: the count balances (dof − b = 0) yet the frame has an
infinitesimal mechanism and a state of self-stress at once.

`reference.py` computes the ranks in exact rational arithmetic; the native test computes them in
floating point and runs the production solver.

## Results (VALIDATION.json, written by `engine/tests/benchmarks/maxwell_1864.rs`)

| Check | Observed | Tolerance |
|---|---|---|
| Frames whose s, m or dof − b = m − s disagree with the expected count | 0 | 0 |
| Frames the solver solves with m > 0, or refuses with m = 0 | 0 | 0 |
| Pratt truss: change of the bar forces when one bar's EA is ×10 | 0 (to round-off) | 1e-10 |
| Square with both diagonals: the same change, which must be large | ≥ 1e-2 | — |
| Pratt truss: loaded-joint deflection against Σ N n L / EA (Maxwell–Mohr) | 0 (to round-off) | 1e-10 |

## Limits

The paper was not available to us; the frames are ours. Mechanisms are shown from the null space of
the compatibility matrix computed in the page, not by the engine, which refuses them.
