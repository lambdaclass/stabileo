# Shorter lateral bracing with a graph cut

The [first repair](RESULTS.md) put an X in every panel. We can ask a narrower
question before solving for forces. Which transverse bars are needed to
keep the paired truss from becoming a mechanism if one bar disappears?

![Five pairs with shorter transverse bracing](../reference/arena/sparse.svg)

## Why this graph works

Consider only the paired pin-jointed trusses in this fixture. Each planar
truss is independently stable in its x–z plane, including after any one
of its own members disappears. The four bearing nodes are fixed in y.

1. For a zero-energy motion every bar extension has to vanish. The two
   independent in-plane rank checks leave only transverse node motions.
2. Each connecting bar has a nonzero y projection. Its zero extension
   then requires identical y motion at its two endpoints.
3. Contract the fixed nodes to a single root. A connected component with
   no root can translate in y at zero linear strain. A connected graph
   with no bridge keeps every free node connected to the root after
   deleting any one edge.

This establishes the kinematic test under the stated hypotheses. It says
nothing about member resistance, displacements under load, joint rigidity or
second-order stability. A spatial frame with moment connections, an unstable
planar side or a different support arrangement needs its own argument.

The [cut solver](cuts.py) selects binary bars from the full set of ties and
crossed diagonals. It minimizes total selected length, starting with at
least two bars per free joint. After each solve, a depth-first traversal
finds disconnecting edges and unanchored components. Every resulting cut
must contain at least two selected bars. Once no cut is missing, the optimum
of the relaxed finite problem is also feasible for the full connectivity
problem. Parallel edges retain distinct identities. The objective is optimal
for length in this specific ground set within the MILP solver's tolerances.
Final mass after discrete resizing has no such optimality guarantee.

## What happened

The graph test identified the same single-loss mechanisms as the stiffness
calculation for all seven original pairs. All seven length optima still
failed an axial or displacement check with the initial tube sizes. The
[reanalysis](sparse.py) enlarged overloaded tubes, restored the planar
screens after any longitudinal changes and attempted single-grade reductions
for transverse members.

| Pair | Transverse bars before → after | Fully crossed kg | Shorter bracing kg | Final peak ratio | Cases |
| --- | ---: | ---: | ---: | ---: | ---: |
| A | 43 → 28 | 7,063 | 5,910 | 0.9720 | 388 |
| B | 40 → 26 | 7,804 | 6,207 | 0.9710 | 340 |
| C | 46 → 30 | 7,477 | 6,127 | 0.9845 | 452 |
| D | 49 → 32 | 7,376 | 6,272 | 0.9868 | 460 |
| E | 37 → 24 | 8,101 | 7,029 | 0.9763 | 332 |
| Fixed ends | 46 → 30 | 7,858 | 6,825 | 0.9723 | 436 |
| Reference | 40 → 26 | 9,107 | 7,307 | 0.9906 | 356 |

A weighs 19.1% less than the reference after both use the same bracing
procedure. The fixed-end winner weighs 6.6% less. A allows inward bearing
movement. The deck width, loads and endpoint roof positions remain fixed.
The comparison uses the seven already selected geometries. It does not
establish which candidate would win a joint topology and sizing search.

Each row had all four intact cases and four half-load cases per possible
missing member independently reassembled in Rust. The [2,764-case report](../reference/arena/sparse.json)
retains the selected bar indices, tube sizes, MILP results, maximum errors
and lowest buckling factors. The smallest global multiplier across the
seven pairs was 6.39. The ideal truss model excludes member curvature.
The linear and buckling warnings and all [engineering limitations](README.md#what-a-passing-screen-means)
still apply. Invoke `python -m arena.sparse --workers 4` from `AI/` with the
solver environment from the README to reproduce the full replay.
