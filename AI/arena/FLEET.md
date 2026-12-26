# One tube, two roofs

Can two different roofs use the same stock length? In this synthetic study,
**29,190 of 59,815 tubes supply members for two different roofs**. We kept
the designs fixed and changed which jobs could share cuts. Buying together
reduced the order by **239.9 tonnes** across 1,000 roofs. Groups of 16
captured 74% of that benefit. Groups of 64 captured 91%.

| Roofs per cutting batch | Steel ordered (t) | Saved vs separate orders (t) |
|---:|---:|---:|
| 1 | 10,089.6 | 0.0 |
| 4 | 10,002.7 | 86.8 |
| 16 | 9,911.5 | 178.1 |
| 32 | 9,883.8 | 205.8 |
| 64 | 9,871.5 | 218.1 |
| 1,000 | 9,849.7 | 239.9 |

These are one set of designs optimized for the full batch. Smaller batches
group consecutive seeds without reoptimizing designs. Stock is new for
every batch. The savings assume compatible material, one fabricator and no
additional sorting, storage or transport charges. See the [batch results](../reference/arena/fleet-study.json).

## Explore the cutting list

[Download the offline viewer and cutting lists](../reference/arena/fleet-bundle.zip).
Extract the ZIP and open `fleet.html` in a browser. The archive includes
the roof and member tables, both cutting lists and a guide to matching
their IDs. All data are synthetic and intended for research.

![A member on roof 1 shares a tube with roof 509](../reference/arena/fleet.png)

To rebuild the viewer from the recorded run, execute `python3 -m arena.fleet_view` from
`AI/` and open `runs/arena/fleet.html`. This uses only the Python standard
library and the frozen [roof data](../reference/arena/fleet-roofs.json.gz).
Try member 1 on roof 1. Its 4,731 mm length shares stock with a 7,195 mm
member on roof 509. The cutting gap takes 4 mm, leaving 70 mm.

To regenerate everything including CSV files, install the
[arena dependencies](requirements.txt) and Rust. From `AI/`, run
`python pipeline.py arena-fleet --shed-workers 4`. This is a substantial CPU
experiment. It generates missing opening predictors, checks both support
conditions, builds the shortlist, optimizes eight orders, trains the
dispatch models and replays the selected 1,000 designs in Rust.

- Open `runs/arena/fleet.html` offline. Drag a truss to rotate it, select
  a member and follow its companion cut to the other roof. Change the batch
  size to see when two pieces can still share a tube.
- Extract `runs/arena/fleet-cuts.zip`. Match the roof seed and one-based
  member number to `members.csv`. Choose either `cuts-16.csv` or
  `cuts-1000.csv`. A tube is identified by batch and stock ID together.
  Both lists are checked against every piece's section and rounded length.
- Run `python -m arena.fleet_export` to regenerate both artifacts after the
  simulation and audit. New runs write to `runs/` and leave the published
  [research bundle](../reference/arena/fleet-bundle.zip) unchanged.

## Which decision mattered?

A restraint fee of 500 kg equivalent means the assumed extra lateral
restraint costs as much as buying 500 kg of steel. It adds to the objective
only. It contributes no modeled mass. This scenario illustrates a tradeoff,
without asserting supplier prices or permission to alter a real support.

| Selection at that fee | Extra restraints | Installed (t) | Ordered separately (t) | Pooled (t) |
|---|---:|---:|---:|---:|
| Minimize installed steel plus fee on the same shortlist | 47 | 8,314.4 | 10,347.3 | 10,105.0 |
| Minimize each roof's individual order plus fee | 45 | 8,346.6 | 10,085.7 | 9,850.9 |
| Choose designs and pooled cuts together | 43 | 8,349.6 | 10,089.6 | 9,849.7 |

The joint order installed **35.2 t more** than the first row while buying
**255.3 t less** with both sets of cuts pooled. Optimizing each roof's own
order and pooling afterward got surprisingly close. The joint solution
changed 18 designs, saving another **1.2 t** of steel and two restraints.
Each of those 18 designs looked more expensive in isolation. These comparisons
use different baselines and their savings must not be added together.

### How much can an extra restraint cost?

For independent orders, subtract the best restrained bill from the best
released bill, both in kg. Multiply by the steel price per kg for a break-even
fee under uniform prices. The 10th percentile, median and 90th percentile
were −181, 41 and 297 kg equivalent. Negative values favor the released
design even if the extra restraint is free. In a shared order, matching
stock across roofs changes those thresholds. We re-solved the portfolio.

| Fee per extra restraint (kg equivalent) | Extra restraints | Steel ordered (t) |
|---:|---:|---:|
| 0 | 565 | 9,779.6 |
| 100 | 303 | 9,793.2 |
| 250 | 124 | 9,820.6 |
| 500 | 43 | 9,849.7 |
| 750 | 20 | 9,863.7 |
| 1,000 | 9 | 9,873.5 |
| 1,500 | 3 | 9,880.8 |
| 2,500 | 2 | 9,882.4 |

The [order report](../reference/arena/fleet-orders.json) records each objective
and solver lower bound. The slider compares separate scenarios. Only the
500 kg equivalent scenario receives full independent Rust replay.

## Where the alternatives come from

Seeds 4500000–4500999 extend the [opening experiment](OPENINGS.md). The
first 96 repeat earlier geometry. We retained its asymmetric bearings,
service openings, skylights and two lateral restraint conditions. This
study requires a clear, passing endpoint. No intermediate construction
or redesign route is required.

1. Enumerate all 236,869 clear endpoint proposals in the allowed connectivity
   graphs. Each query uses four static sizing attempts with the original
   planar members. Of these, 180,227 proposals passed.
2. In the 221 roof and support combinations where none passed, try up to
   four layouts in nominal mass order with full section repair. Both support
   conditions yielded at least one candidate for every brief after repair.
3. Keep up to two lightest and two least expensive layouts per condition,
   deduplicated. On the lightest and cheapest, repeatedly try changing one
   tube by one catalogue step, matching both planar sides when applicable.
   Accept only smaller orders that pass spatial and mirrored planar checks.
   This stage made 467,499 sizing checks, including initial plans.
4. Retain the original and improved versions for a total of 6,066 candidates.
   The optimizer must select exactly one per roof. All eight solutions
   matched their lower bounds within numerical tolerance **on this shortlist**.
   The shortlist, section search and geometric catalogue are restricted.
   No global structural optimum follows.

## How the stock bound works

Every member is longer than 4 m. Each 12 m stock length can supply at
most two pieces. We round member lengths up to whole millimeters and
allow a 4 mm gap between pieces. For each section, any two short pieces
(≤5,998 mm) fit together. Two long ones cannot.

For a threshold `t > 5998`, let `L` count pieces at least `t` mm long, and
`S` count possible partners at most `11996 − t` mm long. At least `L − S`
pieces must remain single when that difference is positive. With `N`
members and `K` stock lengths of the section, impose `2K ≥ N` and
`2K ≥ N + L − S`. Each count is a sum over the chosen designs.

The compatible partner sets are nested. Pairing a longest piece with the
shortest available partner preserves a maximum matching. If both were
previously paired, their old partners can pair with each other. If the
longest fits no partner it must ship alone. The maximum threshold deficit
accounts for unmatched long pieces, and rounding the stick count up handles
an odd leftover. We add the most restrictive missing inequalities, solve
again and check the resulting order against an explicit matching. The
tests compare with the independent cutting-pattern solver and exhaustive
small design combinations.

## Does learning help?

The opening predictor and portfolio optimizer have different jobs. On 904
new roofs, with one proposal per support condition before repair, the
existing network found at least one passing candidate on 799 roofs. The
nominal rule found 818. At 32 per condition they reached 867 and 868.
All proposals were evaluated for the final portfolio. Ranking is measured
separately and receives no credit for the purchasing savings.

We also tested choosing which support condition deserves a local resizing
search. For each condition, start with its lightest retained layout. The
model sees the two initial bills, section counts and length distributions.
It predicts the difference in purchased mass after resizing. The paired
JEPA-style auxiliary loss predicts the future bill embedding from a moving
average teacher. The shuffled control mismatches future roofs while
preserving support labels. Direct regression uses the same predictor
without the auxiliary loss. We used 600 training, 100 validation and
300 test roofs, with three training seeds per variant.

With a free restraint, excess purchased mass relative to trying both
options averaged 41.5 kg for choosing by the initial bill, 55.0 kg for
direct regression, 49.3 kg for paired targets and 45.6 kg for shuffled
targets. At 500 kg equivalent all three learned methods tied the rule
that always picks the released condition. The [held-out results](../reference/arena/fleet-learning.json)
show no reliable benefit from paired targets. This experiment simulates
the decision using recorded outcomes. It does not measure elapsed-time savings.

## How sensitive are these savings?

The baseline is close to the static limit. **511 roofs reach at least 99%
of the limit**, and seed 4500424 reaches 0.99999897. The smallest ideal
buckling factor in the independent Rust replay was 1.52. These are
different checks.

We increased all external spatial forces together, retained the original
self-weight and reran the intact and single-loss cases. The original
sections passed on 902 roofs at +0.1%, 525 at +1% and just 66 at +5%.
This is a [sensitivity experiment](../reference/arena/fleet-margin.json)
on synthetic loads. It does not measure real-world failure probabilities.

Holding connectivity and supports fixed, we increased tube sizes until
each design passed the original and +5% static cases, including both
planar orientations. This changed 4,688 members across 946 designs. The
[resized designs](../reference/arena/fleet-repair.json) used 155.2 t more
installed steel and 239.2 t more stock than the original pooled designs.
The resized order totaled **10,088.9 t**, within 0.7 t of the original
separate orders at 10,089.6 t. This near equality is specific to this run.

The second Rust check covered 134,000 planar cases at +5% and 3,000
selected spatial cases. Those include each resized roof's governing
static case at each load level and the original lowest-factor case under
raised loads. The full spatial buckling envelope was replayed only on
the original designs. The viewer and CSVs use those original designs.

## Limits

The [Rust audit](../reference/arena/fleet-audit.json) independently checks
the selected 1,000 designs, including planar and spatial single-member
losses, ideal buckling and an independent cutting solver for each separate
order. Warnings `BU-ACCURACY` and `LIN-SECOND-ORDER-UNBOUNDED` remain.
The model excludes joint detailing, actual openings and tolerances, restraint
capacity, code compliance, nonlinear effects and construction safety.
The exported cuts are synthetic research data and are unsuitable for fabrication.
