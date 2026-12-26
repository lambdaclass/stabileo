# Can a skylight change which roof costs less to order?

Two truss pairs have the same 31.07 m span, loads and proposed skylight.
Both clear the opening. One has an extra lateral restraint. Its lightest
reachable layout uses **209 kg less installed steel** but needs **329 kg more
steel from the supplier**.

![Two trusses with the same opening need 61 and 62 stock lengths](../reference/arena/opening.svg)

The orders use 12 m tubes with a 4 mm cutting gap. With the extra restraint,
the layout needs two more lengths of 139.7 × 5 mm tube, one more of 76.1 × 4 mm
and one fewer each of 60.3 × 3.2 mm and 88.9 × 4 mm. Unused stock increases
by 538 kg. Leftovers may be reusable. Prices, connection details and the
restraints themselves are outside this material comparison.

Run the [recorded example](../reference/arena/opening-example.json) from
`AI/` with the [arena dependencies](requirements.txt) installed.

```sh
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 MKL_NUM_THREADS=1
python -m arena.opening_example
python -m arena.opening_example --kind service --seed 4500000 --budget 24
```

These commands run live static checks without weights or a table of answers.
The default planner checks a candidate destination first, then works back
toward the original roof. It only accepts an endpoint once all steps on a
route to it have passed. The JSON under `runs/arena/` includes query order,
the chosen path, tube counts and the smallest order found among checked
solutions. The example is a selected counterexample. Four of the 76 matched
pairs with passing routes under both support conditions showed this reversal.

## What did the restraint change?

We compared 96 pairs with the same coordinates, loads, openings and initial
brace connectivity. Releasing one bearing's lateral translation changes the
stiffness matrix, the connectivity test and the Rust model. Each condition
gets its own starting sizes and catalogue search. The remaining translations
stay as specified in the original [paired truss model](BRACING.md).

| Exhaustive result in the allowed search | Restrained | One released | Passing in both |
|---|---:|---:|---:|
| Any passing final layout | 90 | 89 | 85 |
| Passing route from the original roof | 90 | 80 | 76 |

The distinction matters. Checking only the final design would miss nine cases
with a passing endpoint but no passing path under the released condition.
Restoring the restraint opened a route in 14 cases and lost it in four.
The sizing and edit limits can exclude other viable designs.

For the 76 common successes, the restrained solutions averaged 546 kg less
installed steel. **481 kg of that difference was already present before
creating an opening.** The extra difference attributable to how these
designs adapted to the opening averaged 65 kg (paired 95% bootstrap interval
38 to 93 kg). The final order difference averaged 774 kg. See the
[matched results](../reference/arena/opening-pair.json) for both objectives
and all opening types. The comparison does not establish whether adding a
restraint is physically possible or economical.

## Did learning make the search better?

We trained three small networks on 115,779 proposed layouts from 192 roofs
and selected checkpoints on 48 validation roofs. The two test sets each
contain 96 new roofs. The first uses the training distribution. The second
has wider bearing setbacks and one released corner. The matched control
above restores that corner while keeping the wider setbacks.

Each cell shows **any passing route / lightest reachable route** at the same
budget. The denominator is 96, including cases with no solution in the graph.

| Planner | Original, 16 queries | Original, 48 | Released, 16 | Released, 48 |
|---|---:|---:|---:|---:|
| Heavier end first | 56 / 39 | 73 / 65 | 58 / 26 | 75 / 45 |
| Frozen policy from the previous roof study | 53 / 39 | 73 / 66 | 44 / 22 | 75 / 52 |
| Nominal mass, forward | 40 / 24 | 74 / 63 | 46 / 33 | 71 / 66 |
| Nominal mass, backward | 32 / 32 | 63 / 63 | 47 / 40 | 71 / 71 |
| Learned, forward | 54 / 40 | 75 / 69 | 45 / 30 | 73 / 61 |
| Learned, backward | 44 / 42 | 74 / 68 | 44 / 35 | 73 / 67 |
| Learned tree | 0 / 0 | 2 / 0 | 0 / 0 | 9 / 1 |
| Exhaustive ceiling | 78 / 78 | 78 / 78 | 80 / 80 | 80 / 80 |

At 48 queries the learned backward planner found **11 more routes** than
the nominal backward rule on the original distribution. That lead shrank to
two on released roofs. On those roofs the nominal rule actually found four
more exact best layouts. The AlphaZero-style tree spread its visits over too
many partial paths to be useful at these budgets. This experiment uses
supervised predictions as tree guidance. It does not test a new JEPA objective.

When only the endpoint matters, the nominal mass ranking found passing
designs on 75 and 87 roofs respectively in **eight** queries. By 48, both
direct rankings found all 79 and 89 feasible endpoints, counting one success
per roof. The learned ranking found the lightest on 77 and 89, the nominal
ranking on 75 and 88. Keep direct redesign as a separate option.

## What counts as a solution?

- Each side is a six-bay, 31–33 m truss. Roof bay widths vary symmetrically.
  Lower joints and bearing offsets vary asymmetrically. The study preserves
  the original nodal load pattern as bay widths change. A service opening
  excludes one diagonal, two service openings exclude two diagonals three
  panels apart, and a central skylight excludes both diagonals in its bay.
  Each test set has 32 of each. Clearance is a plan-view centerline test.
- A move adds or removes one roof tie or diagonal and can resize several
  roof tubes. A bar changes presence at most once. The search permits three
  extra braces. An existing crossing can remain until removed. A new
  crossing is forbidden. All final layouts must clear every rectangle.
  The graph discards partial routes that cannot reach a clear endpoint
  under the single-loss connectivity rule. Endpoint-only methods use that
  same geometric catalogue and skip the intermediate static checks.
- A query pays for four [static sizing attempts](REWIRE.md#how-the-experiment-works).
  Only checked layouts can complete a route. A rejected layout consumes one
  query and cannot be used again. The search minimizes installed mass.
  We recompute purchases separately. Reported best values are restricted
  to this graph and sizing rule. Budgets exclude starting design, graph
  generation, training, prediction cost and Rust replay. No wall-time
  speedup follows from the query counts.
- The nominal rule uses starting tube sizes and a 76.1 × 4 mm tube for
  additions. The learned rule estimates pass probability and installed
  mass change from the initial analysis, geometry and proposed brace mask.
  Each path scores its estimated endpoint saving less a penalty per unchecked
  step of `5 − 80 log(p)` kg, with `p = 1` for the nominal rule. The constants
  set search priorities and have no physical interpretation. The planner
  recomputes the route after each observation. Forward checks the first
  unknown step and backward checks the last. A verified step costs zero
  in the next prediction. A failure blocks all paths through that step.
- The tree uses the same predictions to prioritize branches in the
  [PUCT search](REWIRE.md). A separate control transfers the previously
  trained roof policy without fine-tuning. All comparisons use the same
  candidate graph per brief. Each method gets its own query history.
  Training labels come from exhaustive checks of the training graphs.
  Test answers stay hidden until a query or the final comparison.
  The success, exact best and within-25-kg counts at 8, 16, 24 and
  48 queries are in the [comparison](../reference/arena/opening-results.json).
  The paired intervals use 5,000 bootstrap resamples and are exploratory.

## Reproduce the study

With Rust installed, run `python pipeline.py arena-openings --shed-workers 4`
from `AI/`. It builds missing transfer weights, generates the layout tables,
trains three predictors, compares the policies, repeats the paired analysis
and runs the Rust audit. This is a longer CPU-intensive run. Training seeds
start at 4200000, validation at 4300000 and the two test sets at 4400000
and 4500000. See the [training curves](../reference/arena/opening-training.json)
and [Rust summary](../reference/arena/opening-audit.json). To run the learned
planner on a fresh case after training, add `--method backward` to the example.

Rust replayed 801 designs across 287,316 spatial and 107,334 planar cases.
The independent checks cover the starting layouts, every selected endpoint
at each budget and the exhaustive winners. Intermediate steps receive the
static screen. Rust retains `BU-ACCURACY` and `LIN-SECOND-ORDER-UNBOUNDED`
warnings. This synthetic linear study leaves construction safety, connections,
nonlinear response, actual clearances and code compliance unresolved.
