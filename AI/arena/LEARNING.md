# Learning from the alternatives that failed

The [self-play results](RESULTS.md) exposed an objective mismatch. A designer
could win against the selected attack and still fail another one. We kept
the same planar action generator and changed the feedback. At each visited
state we evaluated every proposed sibling under both loading directions.
The first candidate and all later incumbents had to pass the full screen.

## Training

Starting from 4,096 synthetic briefs (seeds 100000–104095, spans 24–29 m),
we visited up to six successive designs per brief. The next step was sampled
uniformly from improving edits with probability 0.45 and otherwise took the
largest verified saving. Of **207,890 edits at 19,619 states**, 88,801
reduced mass while passing. Each valid improvement received its fractional
saving as score. Other proposals scored −0.07. The policy learned a softmax
over the complete sibling set with temperature 0.025. At states without an
improvement the target is uniform. One randomly selected sibling per state
also supplies the direct or predictive auxiliary targets. No future response
is an input to inference. All four graph variants trained for eight epochs
with each of three seeds.

During evaluation a policy orders proposals at the current state. We take
the first verified improvement, restart there and count distinct candidates
until the limit or exhaustion. A valid improvement gets a separate reverse
check. Every method sees the same generated actions. The input envelope for
the paired controls includes both directions. Mass order and random ranking
require no response features. The initial sizes are deliberately imperfect.
All savings below are mean fractional reductions relative to those starts.
They cannot be extrapolated to a finished building or the 30 m geometry search.

## First held-out comparison

[512 new briefs](../reference/arena/comparison.json), seeds 970000–970511,
spans 30–33 m. Average across training seeds before comparing methods.

| Ranking | Three candidate checks | Eight | Sixteen | Thirty-two |
| --- | ---: | ---: | ---: | ---: |
| Dual-direction compression penalty | 15.23% | 21.58% | 24.31% | 25.11% |
| Policy and value | 21.45% | 24.79% | 25.14% | 25.16% |
| Direct response auxiliary | 21.56% | 24.78% | 25.12% | 25.15% |
| JEPA auxiliary | 21.33% | 24.74% | 25.09% | 25.13% |
| Shuffled futures | 21.57% | 24.81% | 25.17% | 25.19% |

At three attempts the direct model improved by 6.33 percentage points
over the penalty (paired 95% interval 5.72–6.96). The gap narrowed as
more candidates were tried. JEPA was slightly worse than the shuffled
control at three attempts. This experiment supports learning from checked
alternatives. It gives no evidence that the paired embedding objective
explains the gain. Both the training objective and the observed force
envelope changed from the original game.

## Stronger control and cost

We chose a frozen-force ratio threshold from 11 options on 128 validation
briefs (seeds 860000–860127, spans 29–30 m). The selected rule tries the
lightest candidate with projected utilization at or below 0.99 and then
the least overloaded. It includes tension and compression, proposed length
and both directions. The [fresh comparison](../reference/arena/confirmation.json)
used 512 briefs beginning at seed 990000 and the first model seed. At three
checks, the direct graph model saved **21.82%** versus **19.00%** for this
rule, a difference of 2.82 points (paired interval 2.24–3.47). Median wall
time for the direct model was 5.29 ms versus 2.84 ms. The rule with eight
checks reached 23.47% in 5.01 ms.

We then trained a [361-parameter model](tiny.py) on the same training
distribution using 13 summaries of risk, geometry and proposed size changes.
The input uses the original lengths when approximating frozen forces and
mass. The live verifier recomputes actual lengths. The [weights](../reference/arena/tiny.json)
can be read as ordinary numbers. The stress assumption is fixed at 160 MPa.

| Final independent test | Three checks | Median ms | Eight checks | Median ms |
| --- | ---: | ---: | ---: | ---: |
| Tuned physical rule | 19.28% | 2.86 | 23.83% | 4.83 |
| Compact predictor | 21.25% | 3.09 | 24.45% | 5.20 |
| Direct graph model | 22.47% | 5.60 | 25.01% | 9.21 |

This [last cohort](../reference/arena/compact.json) starts at seed 1010000
and contains 512 additional briefs. Timings use one CPU, randomized method
order per brief and four warm-ups. They include planar search and reverse
checks. They exclude root generation, checkpoint loading, training and Rust
replay. Timings depend on hardware and competing work. Intervals resample
briefs with replacement 5,000 times and do not include uncertainty from
training or benchmark selection. Additional reverse checks are recorded in
the reports. A candidate cap does not guarantee equal wall time.

Use the physical rule when planar solves are cheap. Try the small predictor
when candidate evaluations are scarce. Check whether the advantage survives
spatial reanalysis before recommending a policy for a new class of structures.

## Do the gains survive spatial verification?

We repeated the three-candidate comparison on 256 further briefs (seeds
1200000–1200255). Each method returns a planar incumbent. We independently
choose [lateral paths](BRACING.md), repair the sections, repeat planar
verification and replay the spatial cases. The baseline goes through the same
procedure. One heavier direct-model result kept the baseline. We re-use
identical designs across methods within the same brief.

| Method | Planar reduction | Reduction after 3D repair |
| --- | ---: | ---: |
| Tuned force threshold | 18.86% | 16.54% |
| Compact predictor | 20.66% | 17.76% |
| Direct graph model | 21.67% | 18.85% |
| JEPA auxiliary | 21.33% | 18.53% |
| Shuffled future | 21.58% | 18.66% |

The [transfer records](../reference/arena/transfer.json) cover 832 distinct
plans across briefs. Seven could not be sized under the common checks.
For the other 825, the Rust batch runner executed **294,220 spatial static and
buckling cases** and the planar runner reassembled 109,678 cases. The
percentage comparisons use 251 briefs with a passing baseline. Three of
the other five briefs had at least one passing alternative. Two remained
unresolved. Repair failure means a bounded algorithm failed to find a plan.
It does not establish infeasibility.

Across comparable briefs the direct model improved on the tuned rule by 2.31
percentage points (paired interval 1.68–2.97). JEPA's difference versus
the direct model was −0.33 points (−0.67 to 0.02). Each graph method uses
the first training seed. This experiment tests transfer of a planar ranking
policy into a fixed 3D repair procedure. It does not train a neural spatial solver
or establish a time saving. Initial sizes, 2D constraints, synthetic damage
loads and bracing assumptions all affect these results.
