# Can two individually bad edits work together?

**Yes, but this is unusual.** Of 319,386 price-improving combinations in
the test tables, 1,952 passed the full static screen. Just 39 of those worked
when both component edits failed separately. We selected two such cases
after inspecting the complete tables. They demonstrate the interaction,
independently of which planner would have suggested it.

![Two edits and the measured change in compression](../reference/arena/interaction.svg)

## What the two braces are doing

In the [larger-margin example](../reference/arena/margin.json), a 31.906 m
truss pair, the two roof diagonals each change from 76.1 × 4.0 mm to
60.3 × 3.2 mm. The governing incident for the revisions removes member 8
and applies half the external gravity load with full surviving self-weight.
All numbers below come from the same original pair and the four possible
assignments. The force column refers to this incident only. The ratio
column is the maximum over all 356 spatial cases.

| Change | Compression per diagonal, kN | Maximum ratio | Installed kg | Purchased kg |
| --- | ---: | ---: | ---: | ---: |
| Neither | 6.776 | 0.9725 | 8,754.2 | 10,656.0 |
| A | 6.581 | 1.0168 | 8,733.3 | 10,624.7 |
| B | 6.574 | 1.0157 | 8,733.3 | 10,624.7 |
| Both | 6.391 | 0.9873 | 8,712.4 | 10,593.5 |

The smaller tube's axial compression capacity in this idealization is
6.473 kN. Either change alone reduces the force too little. With both
changes the reduced stiffness shifts enough force away from the braces.
A [four-by-four control](../reference/arena/controls.json) varied stiffness
and weight independently in Rust. Updating both stiffnesses but keeping the
initial weight gives 6.390 kN. Updating only the weights gives 6.776 kN.

The diagonals and their common tie form an unbranched path in the transverse
constraint graph. Under this gravity case there is no externally applied
transverse load at the two intermediate joints. Transverse equilibrium
therefore gives the same shear magnitude along the path. The two diagonals
have equal transverse projections and hence equal axial force magnitudes.
For fixed load, their axial flexibilities contribute in series. In this
case the reciprocal force after both changes equals the sum of the two
single-edit reciprocal forces minus the original reciprocal force. The
[control script](interaction.py) checks that relation. Do not extend it to
arbitrary branches, lateral loads or updated self-weight.

The [largest purchased saving among the 39](../reference/arena/witness.json)
was 74.87 kg. Its final peak ratio was 0.9993. That classification is very
sensitive to modeling assumptions. Each of the two examples had all four
variants independently rebuilt in Rust. They are design alternatives,
never instructions to pass through a failing intermediate state on site.

## Game and controls

We first optimize the 3D bracing and resize to a local minimum in purchased
steel. Each action changes one lateral tube or a mirrored longitudinal pair
by one grade. The second action must change a different group. We enumerate
pairs sharing a source or destination tube size, including one edit's source
matching the other's destination. We retain only combinations that reduce
the purchase. This prunes the neighborhood by construction. The best action
in the table is an optimum only among these enumerated alternatives.

The six-bay trusses in this game have fixed end supports and slightly jittered
lower joints. All pieces exceed 4 m. For 12 m stock with a 4 mm gap,
at most two fit on one stick. The longest remaining piece is paired with
the shortest if they fit. Otherwise the longest must occupy its own stick.
An exchange of partners in an optimal packing justifies the greedy step.
The tests compare this shortcut with the general integer cutting formulation.

The observation includes all single-edit responses, including failed ones,
and exact purchase prices from the proposed tube assignments. A terminal
query exposes the maximum of both planar directions and the spatial damage
screen. The opponent is an exhaustive worst-case check in this game.
Static experiments use linear movement and axial utilization. The buckling
checks are a separate audit of selected designs. Identical unordered pairs
share one query. A failed combination earns zero. Verified improvement earns
the reduction in purchased mass.

We trained three seeds each for three methods over eight rounds on 2,048
training trusses. Each episode sampled up to 24 distinct combinations,
then a policy, value and terminal pass predictor learned from the resulting
queries. The PUCT method uses visit targets on the first move. The direct
method uses observed saving targets. A third control samples pairs uniformly.
The final branch is ordered by known saving times predicted success. The
flat control removes tree search and averages the predicted scores in both
orientations. Training and evaluation use cached static tables, so query
counts measure information access. Constructing complete tables is an
additional research expense. Tests change the hidden labels and verify
that the first eight queries stay unchanged.

## What won

The [complete results](../reference/arena/planning.json) separate 25–29 m
training spans, 29–30 m validation and 30–33 m testing. A transparent rule
uses the worse of the two single-edit peak ratios. Within the chosen
threshold it prefers the greatest saving. Beyond the threshold it prefers
the smaller overload. The validation score at four queries tied for
thresholds from 0.90 through 1.00. We took the first, 0.90.

| Mean extra purchased kg saved across 384 briefs | First query | Four | Twenty-four |
| --- | ---: | ---: | ---: |
| Single-edit ratio rule | 37.64 | 39.28 | 42.09 |
| PUCT visit training and tree | 5.02 | 6.51 | 10.60 |
| Same model without tree | 27.54 | 29.36 | 34.59 |
| Direct training without tree | 21.91 | 27.78 | 37.58 |
| Exhaustive best in neighborhood | 43.51 | 43.51 | 43.51 |

The exhaustive row gives the ceiling. Only 163 trusses had any improvement.
With 24 queries the single-edit rule recovered an optimum on 156 of those
163. The tree did poorly. The benefit of the second action depends strongly
on its partner, while the first-stage value sees only one edit. This is a
possible explanation. The result alone does not identify a cause.

## How to prove there was no better listed pair

The [early rejection pass](certificate.py) sorts by final purchase with
ties to the nearest milligram, then uses the
worst cases observed for each individual edit to order the exact checks.
It solves the new combined design for those cases. If neither eliminates
the proposal, it checks both planar orientations and the full spatial
envelope. A passing proposal ends the search in cost order. No statistical
prediction can eliminate a candidate.

On all 384 tables this procedure [matched the exhaustive saving](../reference/arena/certificate.json).
It checked 229,467 pairs, rejected 229,304 and needed 182 full pair envelopes.
It used 175,438 targeted spatial queries and retained 53,954 planar
rejections. Cached planar results are shared across lateral edits. All
163 winners passed fresh Rust checks over 58,028 spatial and 21,842
planar cases. The rejected pairs were checked numerically against the
exhaustive tables. They were not all reassembled in Rust. The 182 count
excludes local sizing, single-edit characterization, targeted cases and
winner replay. Recomputing the single-edit priorities alone covered
17,541,536 planar and spatial cases. Candidate screening added 5,329,684
cases across both dimensions, including targeted and complete solves.
The exhaustive pair table required 113,701,416 spatial cases alone.
Vectorized batches and single-case solves have different costs.
The reduction in case count cannot be interpreted as a wall-clock speedup.

## Can we estimate the interaction from single edits?

We tried a [physical forecast](projection.py) after looking at the first
384 briefs. Each isolated change gives signed displacements and axial
forces. Keep the locations and incidents where any individual design has
its highest utilization or movement. At each of those points estimate
the joint response as `response(A) + response(B) − response(original)`.
Use the actual new capacities. Try predicted passes in order of savings,
then predicted failures in order of overload. A prediction only sets the
order. Recompute the complete envelope before accepting any pair.

Changing section sizes changes stiffness. Adding the responses is therefore
approximate even with linear materials. It can miss a new governing case.
The forecast also uses more of each single-edit response than the learned
policies, which see summaries. We supplied the forecast as a prior to the
same trained tree to separate the information gain from tree search.

### Replication on 1,024 new briefs

The [replication](../reference/arena/forecast.json) uses seeds 2300000–2301023
with the same 30–33 m generator. We froze the ranking rules and reused the
three trained PUCT checkpoints. Of 868,109 price-improving pairs, 4,883
passed. On 204 of those, both edits failed separately. Only 438 briefs
offered any improvement. The means include all 586 zero-saving briefs.

| Extra purchased kg saved per brief | First query | Four | Twenty-four |
| --- | ---: | ---: | ---: |
| Single-edit ratio rule | 36.76 | 41.06 | 46.21 |
| PUCT | 2.92 | 3.73 | 7.13 |
| Same network without tree | 23.23 | 25.22 | 32.75 |
| PUCT with physical forecast | 45.10 | 46.26 | 47.07 |
| Physical forecast alone | 46.87 | 47.14 | 47.15 |
| Best listed pair | 47.15 | 47.15 | 47.15 |

The forecast's first choice attained the best listed saving on **433 of
438** improvable briefs. It recovered **99.39% of the available extra
saving** across the cohort. That percentage measures the small incremental
gain remaining after single-edit optimization. The tree did not improve
the forecast. The learned ranking showed no advantage here.

The count starts after 213,681 initial design evaluations for local sizing
and the individual edits across these briefs. The research code also
recreates the individual response fields for projection. The complete
tables served as evaluation oracles. A first-choice result does not mean
the entire optimization used one solve.

### Where the estimate failed

The [Rust audit](../reference/arena/forecast-audit.json) reassembled all
1,024 first choices, including the losers, plus the five missed optima.
It covered 366,324 spatial static and linear buckling cases and 137,886
planar cases. Of the 444 first choices predicted to pass, **14 failed**.
Three others passed despite predicted failure. All 433 passing first
choices attained a best listed saving. The other five improvable briefs
needed 2, 2, 9, 2 and 3 attempts respectively to reach a best listed pair.
In one miss, the forecast was 0.98757 and the recomputed peak was 1.00183.
A small apparent margin can disappear. The solver retains warnings about
buckling accuracy and unbounded second-order effects.

Use the forecast to order checks. For a guarantee within a specified
list, the [live batch study](BATCH.md) instead recalculates the incident
that caused each rejection. It also removes the shared tube size filter,
which excluded some useful combinations.
