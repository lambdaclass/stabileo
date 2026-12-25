# What changed when we removed a member?

The lightest pair among the five selected layouts weighed **7,063 kg** after
repair, 22.4% below the **9,107 kg** repaired six-bay reference. Both have a
30 m roof line. The best design can move the bearings inward. The repaired
fixed-end winner weighed **7,858 kg**. These are selected examples from a
synthetic optimization, with no proof of optimality or code compliance.

![Five repaired truss pairs](../reference/arena/shortlist.svg)

## How the five were chosen

The [geometry search](optimise.py) used seeds 100 through 131 and 250 mutation
attempts per start for each of three starting methods. We repeated the search
with the seats fixed. A generator unable to supply an eligible start within
20 draws counted as a failure. Candidate generation, inverse sizing and greedy
cleanup take different amounts of work across methods. The [records](../reference/arena/shortlist.json)
include generation failures in the aggregate counts.

| Movable seats | Starts accepted | Median planar kg | Lowest planar kg |
| --- | ---: | ---: | ---: |
| Six-bay crossed | 32/32 | 2,276 | 2,180 |
| Free joints | 27/32 | 2,399 | 2,241 |
| Free joints with LP | 31/32 | 2,422 | 2,288 |

The original planar test checked both wind directions intact and one after
loss. Reversing the loading and partial cladding rejected **88 of 91** layouts
including the resized reference. All 88 were governed by uplift after a loss.
With fixed seats, 80 of 88 failed on reversal, including one partial-cladding
failure. The reference appears in both counts. Restoring the force envelope
and increasing sections repaired all of these planar failures.

For each survivor we connected two copies 6 m apart. The search checked
up to ten combinations of single alternating diagonals or crossed bracing
and five uniform tie sizes in ascending steel mass. It stopped at the first
passing intact option. Both support lines have a longitudinal pin and roller
and lateral restraint at both ends. The four cases include gravity, either
direction of tapered uplift and gravity with a lateral force equal to 10% of
the external gravity on one truss. The 3D screen rejected ten of 91 movable
and seven of 88 fixed cases. We selected in ascending intact mass with a
different joint count for each option. This guarantees different graphs
but all five are from the same pin-jointed structural family.

## Why the 6,024 kg pair was rejected

Every selected intact pair could lose lateral stability after a single member
loss. For A, 12 different losses produced a mechanism. Adding crossed bracing
eliminated the rank failures. The maximum ratio still reached 1.97. We enlarged
overloaded tubes, repeated the planar checks in both directions and then
trimmed brace sizes while preserving all the 3D checks.

| Layout | Original pair kg | Single losses causing a mechanism | Repaired kg | 3D cases |
| --- | ---: | ---: | ---: | ---: |
| A | 6,024 | 12 | 7,063 | 448 |
| B | 6,072 | 11 | 7,804 | 396 |
| C | 6,297 | 13 | 7,477 | 516 |
| D | 6,586 | 14 | 7,376 | 528 |
| E | 6,755 | 10 | 8,101 | 384 |
| Fixed ends | 6,382 | 13 | 7,858 | 500 |
| Reference | 7,507 | 11 | 9,107 | 412 |

The order changed. B was second by intact mass. D was second after repair.
The initial comparison between A and B of 47 kg for twelve fewer members
became 741 kg for thirteen fewer members. No connection price or carbon
factor was assumed. These counts omit fittings, welds and waste.

For every repaired pair we checked the four intact loads and removed each
member under half of each external load, retaining the full surviving steel
weight. The 45 mm limit applies separately to transverse and vertical motion.
The axial screen uses the same tube assumptions as in 2D. Every first positive
global buckling multiplier had to exceed one. Rust rebuilt all **3,184** cases
for static and linear buckling analyses. A separate dense stiffness downdate
matched forces within 1e-6 kN absolute plus 1e-7 relative and movements within
1e-9 m. A dense eigenanalysis checked the lowest multiplier for each pair.
The [replay records](../reference/arena/robust.json) include the actual errors,
tube indices, controlling case and retained warnings.

The high ideal-truss multipliers reflect nodal instability of straight axial
members. They do not measure local tube buckling or second-order reserve.
Several ratios approach 1.0. Damage is a static removal experiment. Shock,
connection failure, slack, 3D lifting, erection instability and robustness
under real load combinations remain open.

## Did the learned player help?

The self-play study uses separate synthetic planar briefs and deliberately
imperfect initial sizes. The 30 m shortlist above was found by deterministic
physics checks and randomized local optimization. No mass reduction in that
table can be credited to a neural model.

A designer chooses a bundle of reductions and optional geometry changes.
The attacker chooses from twelve losses shortlisted by intact force and
stiffness redundancy. The repairer can accept or reinforce the design before
that incident. Payoff rewards lower mass and penalizes failure under the
nominated incident and intact or handling cases. The attacker minimizes the
same quantity. The final verifier checks all original losses, including those
outside the game. Failed or heavier proposals keep the starting design.

Each turn gets 48 PUCT simulations. A graph network passes messages between
members sharing a joint. A shared policy learns visit counts and a value head
learns played returns. Training uses root noise and a rolling 4,096-example
buffer. The direct variant also predicts mass change and visible peak ratio.
JEPA adds an action-conditioned prediction of the moving-average encoder's
standardized next embedding. The shuffled control rotates target embeddings
by one row. This is a short, asymmetric AlphaZero-inspired experiment with
explicit elastic simulations at expansion. It does not learn the FEM solver.

Three seeds per method played 24 rounds of 128 games each, **36,864 games**
in total. Training spans were 24–29 m and validation spans 29–30 m. Final
checkpoints faced the same 160 unseen 30–33 m briefs. Of those, 63 had free
layouts, 80 had regular layouts and 17 fell back to regular geometry.
[See the paired estimates](../reference/arena/results.json).

| Planner | Verified saving from played move | Mean distinct candidate evaluations | Saving from best checked candidate visited |
| --- | ---: | ---: | ---: |
| Uniform tree with current physical reward | 14.66% | 18.68 | 15.76% |
| Policy and value | 13.67% | 11.11 | 16.19% |
| Direct auxiliary | 13.74% | 12.19 | 16.14% |
| JEPA auxiliary | 13.63% | 11.53 | 16.15% |
| Shuffled future | 13.67% | 10.74 | 16.01% |

One evaluation is one new proposed assignment, including invalid designs.
The dense solver computes the whole damage envelope together. The game masks
unexposed cases from the players. Fewer evaluations do not imply proportional
time savings. The JEPA player passed its visible checks but missed another
case on 18.75% of briefs averaged over seeds. Its played saving versus uniform
search differed by −1.03 percentage points (paired 95% bootstrap interval
−1.80 to −0.29). Its difference versus shuffled futures was inconclusive.
Intervals resample briefs after averaging seeds and exclude training uncertainty.

## Does keeping the best checked candidate fix it?

We repeated on **192 fresh briefs**, now repairing the starting design for
both load directions, retaining the best verified design at every step and
restarting from it. Every method had the same cap on new candidate assignments.
A reverse check was added for each improving survivor. Counts and timings are
[recorded separately](../reference/arena/anytime.json). Searches can stop
early. Timings include shared-host contention and exclude training.

| Method | 3 attempts | 8 | 16 | 32 |
| --- | ---: | ---: | ---: | ---: |
| Frozen-force compression penalty | 15.54% | 21.65% | 24.47% | 25.21% |
| Mass order | 12.12% | 19.32% | 23.58% | 24.94% |
| Greedy JEPA ranking | 15.48% | 20.86% | 23.77% | 24.91% |
| JEPA tree | 12.92% | 15.23% | 18.44% | 21.22% |
| Uniform tree | 8.18% | 14.13% | 14.92% | 21.44% |

The simple rule penalizes predicted compression overload using the current
axial force envelope and each proposed tube's capacity. Use it as the control.
The learned tree spent much of its budget on the attack and repair branches.
The game objective allowed a high payoff with failures outside the selected
incident. This motivates training on the whole set of attempted edits.
