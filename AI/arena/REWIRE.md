# When a lighter roof needs a heavier intermediate design

A rule that rejects every increase in steel misses **42 of the 43** improvable
truss pairs in our first 160 synthetic tests. In those 42 cases, even the route
with the smallest peak increase needed a median of **473 kg** above the start
before any saving was possible. This holds for our one-bar moves and four
fixed sizing attempts per layout.

The most useful change was to let the search carry one more brace. On 96 fresh
truss pairs that opened a route to a lighter design on eight more pairs. A
simple rule inspired by the learned policy worked well. Start at the end
with the larger diagonal tube and work across the roof.

![A 32.95 m truss pair peaks 386 kg above the starting mass before finishing 184 kg lighter](../reference/arena/rewire.svg)

The [recorded tree search](../reference/arena/rewire-example.json) starts at
9,031 kg. It reaches 9,417 kg at edit 6, first falls below the starting mass
at edit 13 and finishes at 8,847 kg. With 12 m stock and a 4 mm cutting gap,
the order falls by 275 kg. Rust replayed all 17 designs in the illustration.
These are alternative designs under synthetic loads. **No construction
sequence or code compliance has been established.**

## Try a live search

From `AI/`, install the [arena dependencies](requirements.txt). These commands
run the static solver on demand without training or loading a table of answers.

```sh
python -m pip install -r arena/requirements.txt
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 MKL_NUM_THREADS=1
python -m arena.rewire_example
python -m arena.rewire_example --method direct --budget 1
python -m arena.rewire_example --seed 4100001 --extra 2 --budget 24
python -m arena.rewire_example --seed 4100001 --extra 3 --budget 24
```

The default heavier-end search reaches the illustrated endpoint by a slightly
different route. The last two commands use the same seed. With two extra
braces no passing route can improve this start. Three allow the rule to
find a design saving 160 kg installed and 245 kg ordered. Each run writes its
query log, rejected layouts and chosen sections to `runs/arena/rewire-live-*.json`.
Run `python pipeline.py arena` with Rust installed and open the **Changing the
load path** section of `runs/arena/index.html` to step through the recorded route.

## When is a route necessary?

If only the final design matters, first try reversing all eight diagonals at
once. On the original 160 tests this single layout query produced savings on
49 pairs and averaged 47.85 kg saved across all 160. Evaluating every layout
without requiring a passing path yielded 60 improvements and 50.32 kg on
average. Nine of the successful reversals could not be reached through
passing single-bar moves under the two-brace limit.

If each intermediate proposal must pass, we have a different problem.
The best passing routes averaged 40.00 kg across the same tests. Only one
start improved at the first edit. Two first improved at edit 3, six at edit
11 and 34 at edit 13. The remaining 117 had no improvement within this search.
We compute the minimum peak mass along every passing route by propagating
the smaller of the competing peak costs at each layout. This lets us tell a
failed search apart from a case where every route requires an increase.

## What the learned search contributed

We compared a single-player AlphaZero-style tree (PUCT) with a queue that
always tries the highest-ranked available proposal. Both use the same
trained policy and graph information. Only the tree also uses the value
head and allocates visits across competing branches. This experiment
tests search and policy learning. The [hybrid JEPA experiment](HYBRID.md)
tests learned response forecasts separately.

At 16 queries the learned queue averaged **38.30 kg** saved against 27.72 kg
for a graph-only queue and 0.15 kg for the guided tree on the first 160
tests. On 64 different trusses with room for a third extra brace, the
corresponding results were **55.35**, 20.64 and 0.78 kg. By 96 queries on
those 64, the tree reached 64.92 kg and the learned queue 65.66 kg.

The policy often started at the end with the larger tube. We turned that
observation into a rule, then compared all methods on **96 new seeds**.
Each seed used identical geometry, loads, starting sections and sizing
results under both allowances. The rule and learned queue chose the same
first move in 92 of 96 cases under each allowance.

Mean installed kg saved across all 96, including zero for an unchanged design.
The last row gives the exhaustive result for the allowed moves and sizing
procedure, independent of budget.

| Search | +2, 16 queries | +2, 48 queries | +3, 16 queries | +3, 24 queries | +3, 32 queries | +3, 48 queries |
|---|---:|---:|---:|---:|---:|---:|
| Graph only | 37.00 | 47.24 | 35.31 | 52.28 | 54.08 | 55.61 |
| Heavier end first | 37.96 | 47.24 | 46.34 | 53.24 | 54.70 | 57.95 |
| Learned queue | 38.75 | 47.24 | 42.63 | 54.30 | 56.66 | 56.66 |
| Guided tree | 0.08 | 47.24 | 0.08 | 27.68 | 45.49 | 48.26 |
| Best reachable | 47.24 | 47.24 | 58.84 | 58.84 | 58.84 | 58.84 |

With three extra braces the learned queue led at 24 and 32 queries. The
heavier-end rule led at 16 and 48. At 48 the tree trailed that rule by
9.69 kg on average (paired 95% bootstrap interval 3.23 to 17.75 kg).
We found no consistent benefit from spending the query budget on tree
exploration. Increasing the allowance from two to three increased the number
of improvable starts from 30 to 38. Nine improved their best result, raising
the average attainable saving by 11.60 kg (4.47 to 20.25 kg). Intervals use
5,000 resamples of the paired briefs and are descriptive across these
multiple comparisons.

## What it cost to run

We repeated all 96 matched cases with the three-brace limit, using live
static solves on one CPU with warm models, cached connectivity and randomized
method order. The three route searches reproduced every recorded 48-query
winner. Each lighter selection also reduced the supplier order on this set.

| Method | Queries | Median search time | Lighter designs | Mean installed saving | Mean purchase saving |
|---|---:|---:|---:|---:|---:|
| Direct reversal, endpoint only | 1 | 1.9 ms | 36 | 58.76 kg | 89.54 kg |
| Heavier end first | 48 | 105.0 ms | 36 | 57.95 kg | 88.31 kg |
| Learned queue | 48 | 102.2 ms | 36 | 56.66 kg | 86.46 kg |
| Guided tree | 48 | 103.7 ms | 30 | 48.26 kg | 73.71 kg |

The common starting design and sizing took another 71.3 ms at the median.
Times exclude offline training, table generation and independent Rust replay.
The [paired timing intervals](../reference/arena/rewire-live.json) include
zero for both learned methods relative to the rule. These measurements give
no evidence of cheaper tree search. Direct reversal skips the route
requirement. On seed 4100027 it saved 158 kg even though that endpoint was
unreachable through passing single edits.

## How the experiment works

- **Geometry.** Two six-bay trusses sit 6 m apart, with spans of 30–33 m and
  depths of 4.3–5.1 m. We start from the [sparse bracing layout](BRACING.md),
  reverse the initial roof diagonals on odd seeds and size the start before
  scoring. The planar members, supports and lower bracing stay fixed.
- **Choices.** Toggle a roof tie or diagonal once at most. There are seven
  ties and sixteen diagonal positions including both end panels. The graph
  must stay anchored after any single brace loss. Allowing two additional
  braces gives 369 layouts including the start. Three give 2,253. Only
  children of a passing layout may enter a route. Different edit orders can
  reach the same layout, which the search charges only once.
- **Cost.** One query runs four full static screens. Start from the original
  sections with new tubes at 76.1 × 4 mm, resize to current axial demand,
  repair undersized tubes, then try a second initialization with an
  88.9 × 4 mm floor. Keep the lightest passing assignment. Each screen
  recomputes self-weight, forces, member resistance and movement for four
  spatial loads intact and after each single loss. Failed attempts count.
  The sizing rule depends on the layout and the original design, so reaching
  a layout by a different path gives the same answer. No global optimum over
  all sizes or geometries is implied.
- **Information.** All methods see the connectivity graph. The graph priority
  favors branches that can still reverse all diagonals, deeper progress and
  nominal mass saved at starting sizes. The heavier-end rule prefers those
  branches, deeper changes and fewer extra bars, then sweeps from the larger
  end section, left on ties. The learned policy sees initial geometry, loads,
  ratios, sections, layout and edit masks, depth and nominal mass change.
  Only a query reveals the new static result. Exhaustive tables support
  evaluation and replay. The live interface works without those tables.
- **Training.** Use 320 training and 64 validation briefs, three seeds per
  policy, eight rounds and at most 48 queries per episode. Visit counts and
  best observed descendant savings train the policy and value heads.
  One variant uses the graph prior in the first round only. The guided
  variant keeps it. Select checkpoints by mean validation saving at 32
  queries and average three networks. Seed ranges start at 3700000, 3800000,
  3900000, 4000000 and 4100000 for training, validation, test, wider test
  and matched comparison respectively. All use the same span distribution.
  Generalization to another structural family remains open.

## Reproduction and checks

Run `python pipeline.py arena-rewire --shed-workers 4` from `AI/` to regenerate
the tables, train six networks and run comparisons and independent replays.
This CPU-intensive command needs Rust and the Python dependencies above.
Then try `python -m arena.rewire_example --method tree --budget 96` or
`--method rank` for the queue. The gallery uses the frozen example in
`reference/arena/` so it also works before training.

See the [initial comparison](../reference/arena/rewire.json),
[matched comparison](../reference/arena/rewire-matched.json),
[original Rust audit](../reference/arena/rewire-audit.json) and
[matched Rust audit](../reference/arena/rewire-matched-audit.json).

Across the three sets, including one additional direct winner in the
[live replay](../reference/arena/rewire-live.json), Rust independently
replayed 618 distinct designs across 220,784 spatial and 82,812 planar
cases. These include the starts, selected winners at each reported budget
and every step of the illustrated path. Other intermediate layouts use the
static screen only. The audit also checked idealized global buckling and
compared the stock orders with the cutting solver. The warnings
`BU-ACCURACY` and `LIN-SECOND-ORDER-UNBOUNDED` remain. Connections, clashes,
joint flexibility, construction loads and nonlinear response remain outside
these [linear checks](README.md#what-a-passing-screen-means).

## Next test

Change the panel count and introduce asymmetric support or opening
constraints so the same reversal cannot solve most cases. Hold out entire
roof families. Compare a short list of complete designs with the learned
queue and the heavier-end rule. Include setup, rejected proposals and
independent verification in the timing. Score ordered steel separately
from installed mass.
