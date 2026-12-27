# Independent confirmation and open topology search

## Frozen confirmation protocol

Use 128 matched pairs from the transfer generator with new held-out indices
710000–710127. Retain both 0000 and 1111, all 135 designs, three training seeds,
the original weights and exactly the same scoring rules as the [initial
study](DESIGN_TREE.md). Neither split contributes to fitting or selecting
any policy. A roof has at most 12 queries, each covering both loads.
Stop early only when a passing design has no lighter unchecked rival.
Count optimum hits, any passes, actual calls and proofs separately.
Compare pruning on and off within roof and seed. The primary endpoint is
the change in minimum hit rate for physics feedback on 1111. For each
policy average over seeds within a roof before drawing 10,000 paired
bootstrap replicates. Report differences in percentage points and
percentile 95% intervals. The other comparisons are secondary.

## Frozen portfolio protocol

Generate separate planar and spatial training cohorts of 128 each starting at
720000 and 730000, and evaluation cohorts of 96 each starting at 740000 and
750000. Cycle through all 16 factor cells, using both panel parities per
cell. Draw spatial widths uniformly from 4–6 m and lateral load fractions
from 0.04–0.10 in training. Test on 6.2–7.5 m and 0.11–0.18, respectively.
Use independent roof draws throughout. Retain the original panel range.

Fit one standardized Gaussian kernel ridge selector (ridge 0.25) on training
outcomes for physics feedback, the seed 11 policy/value tree, the seed 11
JEPA utilization head with feedback, and evolution. Choose one arm from
brief and cheap proposal features before any verification. Limit each arm
to 12 complete designs. Score each roof by the lightest passing mass found
among the four arms divided by returned mass, or zero for failure. Compare
with the best constant arm by mean training score per dimension. Report
paired percentile 95% intervals with 10,000 roof resamples. Keep failures
in denominators. Report call counts and passes separately.

Evolution gets three physics founders and nine offspring. Compare with a
frozen-founder control and physics. Count successful new web patterns,
inserted joints and strict improvements over a separate exhaustive 135-design
catalogue audit after search. Novelty is relative to the five web patterns
offered for that brief. All spatial decisions use four actual 3D load cases.
The learned proposal models still see planar projections.

## Confirmation results

Physics feedback found the minimum on **124 of 127 feasible shifted roofs**
with the bound, versus **116** without. The paired gain was 6.299 percentage
points, with a 95% interval of 2.362 to 11.024. It spent 1,159 of 1,536
checks, saving 24.54%. Both versions found a passing design on every
feasible roof. One of 128 roofs in each cohort had no passing catalogue
entry. Call counts include those roofs.

| Policy | Familiar minimum, off → on | Shifted minimum, off → on | Shifted calls, off → on | Shifted proofs, off → on |
|---|---:|---:|---:|---:|
| Mass | 62 → 62 | 47 → 47 | 1,536 → 1,158 | 47 → 47 |
| Physics feedback | 99 → 116 | 116 → 124 | 1,536 → 1,159 | 28 → 47 |
| Uniform tree | 43 → 56 | 70 → 70 | 1,536 → 1,270 | 24 → 25 |
| Policy | 68 → 127 | 105 → 136 | 4,608 → 4,164 | 38 → 82 |
| Learned tree | 10 → 204 | 49 → 255 | 4,608 → 4,159 | 0 → 78 |
| Alternating portfolio | 289 → 331 | 350 → 372 | 4,608 → 3,531 | 83 → 141 |

The last three rows pool three seeds on the same 127 feasible roofs
(381 opportunities). The alternating portfolio is the original shared
search. The new selector below commits to a single arm. A proof means the
search checked every lighter catalogue entry. A minimum hit can also occur
without proof. [Seed-level counts and intervals](../reference/m7/confirmation.json)
come from [paired traces](../reference/m7/confirmation.json.gz). This
confirms the bound on new synthetic draws from the same generator. It
does not establish transfer to a different structural system.

## What can change

Each proposal assigns one tube size to each of the top chord, bottom chord
and web. In addition to the five original mirrored web patterns,
[evolution](evolve.py) can change each panel independently. D and U use
opposite diagonals, X crosses two bars without joining them, and H inserts
a joint connected to all four corners. Its position along the mid-depth line
varies continuously between 26% and 74% of panel width. Offspring inherit
panels from two parents at a random cut. Mutation changes connectivity and
can resize one group. After the three founders, each step samples two of
the best five designs so far, preferring passing light designs and otherwise
lower demand. The fitter parent supplies sizes. The control samples two
original founders in random order throughout. Thus it tests the combined
effect of selection and inheritance. Both keep the best verified design.

[The solver](open_truss.py) uses axial steel bars with pinned joints,
200 GPa elastic modulus, 7,850 kg/m³ density and nodal self-weight.
It screens 160 MPa absolute stress, curve c compression resistance using
member length, and 45 mm displacement. The planar screen uses vertical
motion. The spatial screen uses the largest absolute displacement component
and also requires a linear buckling factor above one for every case.

Across all 12,064 spatial search checks in training and evaluation, the
largest inverse factor was 0.035199 (minimum load factor 28.41).
The global linear buckling screen never governed or rejected a design.
This pin-jointed mesh resolves joint motion and has no intermediate
degrees of freedom for a bar to bow independently. Individual member
buckling enters only through the curve c resistance check.

A spatial roof joins two copies with transverse members, X bracing on
both chord surfaces and at both ends, and a transverse restraint for
each added hub. Each plane has a pinned seat and a roller free along
the span. Gravity and uplift act on both planes. Two further cases
combine gravity with wind from opposite sides, proportional to the
imposed gravity on one plane. Changing width changes brace lengths and
self-weight. Imposed vertical line loads per plane stay fixed. This
is a controlled shift within one bracing family. Connections, imperfections,
nonlinear response, code combinations, bearing capacity and buildability
remain open. A pass is a research screen only.

[The selector](strategy_portfolio.py) uses nine brief descriptors, width,
wind fraction, minimum mass and three beam summaries. It standardizes on
the 256 training roofs and fits one kernel regression per strategy, with
an intercept and kernel exp(−mean squared standardized distance / 2).
Predictions rank strategies and can fall outside [0, 1]. The tree is the
single-player PUCT planner. JEPA uses the auxiliary utilization forecast
from the [transfer ranker](TRANSFER_STUDY.md), adjusted with measured
feedback. Neither network was retrained for spatial inputs. Both rank
planar proposals. All final decisions use verified responses. The selector
pays for exactly one strategy. Other runs measure counterfactuals.

## Portfolio results

**Keep pruned physics feedback as the default.** Evolution found lighter
webs outside the catalogue. The selector did not reliably predict when
to use it. Both paired intervals for selection versus physics include
zero. Physics used fewer checks than the selector in each cohort.

Each column covers 96 new roofs. Utility is the average score defined
above, expressed as a percentage. The best constant strategy by training
utility was physics in both dimensions. “Best” counts matches or
improvements over the best of the four competing arms, including ties.
A failed search never earns a match.

| Strategy | 2D passes | 2D best | 2D utility | 2D calls | 3D passes | 3D best | 3D utility | 3D calls |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Physics feedback | 93 | 66 | 95.552304 | 867 | 95 | 74 | 98.543135 | 868 |
| Learned tree | 92 | 43 | 88.799560 | 1,123 | 95 | 38 | 95.639467 | 1,131 |
| JEPA feedback | 92 | 66 | 93.817097 | 889 | 95 | 61 | 97.763214 | 923 |
| Evolution | 93 | 78 | 95.547763 | 1,152 | 95 | 72 | 97.776042 | 1,152 |
| Frozen founders | 92 | 64 | 94.141538 | 1,152 | 95 | 59 | 97.916797 | 1,152 |
| Learned selector | 94 | 79 | 96.613520 | 976 | 95 | 73 | 98.463417 | 905 |

| Paired utility difference in points | 2D mean [95% interval] | 3D mean [95% interval] |
|---|---:|---:|
| Selector minus physics | +1.06122 [−0.39980, +3.39982] | −0.07972 [−0.28124, +0.13023] |
| Evolution minus physics | −0.00454 [−3.01928, +2.95937] | −0.76709 [−1.46528, −0.15004] |
| Evolution minus frozen founders | +1.40622 [−1.82799, +4.78381] | −0.14075 [−0.73482, +0.38285] |

The selector chose physics / tree / JEPA / evolution on 28 / 7 / 17 / 44
planar roofs and 49 / 10 / 27 / 10 spatial roofs. Against physics it won
18 and lost 6 in 2D, won 4 and lost 6 in 3D, and tied on the rest. The
frozen control uses the same four-arm numerator for comparability. Its
score can exceed one when it finds a lighter design. All intervals
condition on the fitted models and the single evolution seed per roof.

The five measured searches used 13,445 training checks and 10,409 test
checks. The selector reuses its chosen trace for scoring. The separate
catalogue audit used 25,920 checks. Each complete design counts once,
regardless of the number of load cases. No inference time or fitting cost
is included. [Results](../reference/m7/portfolio.json) include failed
checks and the [fitted selector](../reference/m7/selector.npz) contains
only training statistics and coefficients.

## What evolution discovered

The catalogue had a passing design on 93 planar and 95 spatial roofs.
Evolution returned a new pattern on 35 planar and 37 spatial roofs.
Of those finalists, 6 and 4 respectively used a new joint. Across all
trials, 529 planar and 525 spatial proposals with a new pattern passed,
including 215 and 193 with hubs. These are proposal counts, with possible
repetition across roofs.

The planar model assumes out-of-plane restraint at every inserted joint.
It uses the shorter spoke lengths for the member resistance check without
checking or charging for that restraint. This can favor hubs in the 215
passing planar hub trials and six planar hub finalists. The spatial model
includes the additional bars and their mass.

Evolution beat the entire catalogue on 21 planar and 20 spatial roofs
where the catalogue passed. Just one of the 21 planar wins and one of the
20 spatial wins used a hub. All other wins used rearranged diagonals or
crosses, sometimes with different tube sizes. Median savings within those wins were
15.54 kg and 62.47 kg. On one further planar roof it found a pass where
the catalogue had none. Frozen founders beat the catalogue 24 and 18
times. The selector retained 15 and 3 catalogue wins and the additional
planar pass. This supports exploring new connectivity. The incremental
benefit of selecting and breeding descendants remains uncertain.

For [spatial roof 750050](../reference/m7/example.json), the largest
observed spatial saving, the best catalogue design weighed 13,596.26 kg.
Evolution changed `XDDDDDUUUUUX` to `XDDUDDUUUHUX`, added a joint
65.15% across panel 10 and reduced the web tube from 168.3 × 6.3 mm to
139.7 × 5 mm. The result weighed 12,244.70 kg and peaked at 44.35 mm
under combined gravity and wind. The selector chose physics and missed
this 1,351.56 kg saving. This example was chosen after scoring. A useful
next experiment would reserve a few checks for web mutations after an
early catalogue proof, then measure the gain on a new cohort.

![Side elevations of both trusses. Orange marks the changed panels in one of the two planes.](../reference/m7/example.svg)

The drawing shows one side of the pair. Orange marks the reversed diagonal
and the four spokes meeting at the new joint. Transverse bracing is omitted.

## Reproduce and inspect

Install [the pinned packages](../requirements.txt) with CPU PyTorch.
From the project root, replay the saved evidence and run the live selector.

```sh
export OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1
python3 AI/shed/pruning_confirm.py
python3 AI/shed/portfolio_study.py
python3 AI/shed/test_portfolio.py
python3 AI/shed/portfolio_live.py AI/reference/m7/example.json --seed 750050
```

The live command reads a brief and weights only. Lengths are in metres,
loads in kN/m, wind is a fraction and the roller is a zero-based node
index. Set both width and wind to zero for planar search. A null pick
means no design passed within budget. The live result keeps global stability open even when
the linear eigenvalue screen passes. The `outside_training_range` flag
and `extrapolated_fields` list compare continuous inputs to the selector
training generator bounds. Far outside these ranges the kernel predictions
tend toward mean training utility. The flag is not a confidence estimate.
The example test also reruns
evolution on the same roof to recover the missed design.

For a full regeneration use fresh output directories. The independent
Rust replay uses the committed spatial traces and checks every distinct
passing strategy finalist plus the lightest passing evolution hub on
each roof where one exists.

```sh
python3 AI/shed/pruning_confirm.py --run AI/runs/shed/m7-confirm --workers 4
python3 AI/shed/portfolio_study.py --run AI/runs/shed/m7 --workers 6
cargo build --release --locked --manifest-path AI/shed/Cargo.toml --example arena_pair
python3 AI/shed/portfolio_audit.py AI/shed/target/release/examples/arena_pair AI/runs/shed/m7/rust.json
```

## Verification

The [Rust replay evidence](../reference/m7/rust.json) covers 311 distinct
roof and design pairs on all 95 spatial roofs with a passing finalist.
That includes 84 designs with inserted joints. All 1,244 load cases passed
the equilibrium, displacement, axial force and inverse buckling factor
comparisons. The largest absolute inverse factor difference was
1.1432 × 10⁻¹⁵. The Rust solver reassembles the same geometry and loads.
It checks the structural response independently. It shares the input
assumptions and does not independently verify the design rules.

Every design retained the Rust warnings `BU-ACCURACY` and
`LIN-SECOND-ORDER-UNBOUNDED`. Agreement between solvers does not clear
those warnings. Neither calculation certifies nonlinear stability.

The replay regenerates pre-query features and proposal masses for all
448 briefs before relying on stored decisions. It verifies catalogue
outcomes on queried holdout designs and rejects dominated checks or
early stops without a mass proof for the three pruned strategies.
It refits the selector, checks the cohort identities,
scores, chosen strategies, lineages, per-load risk, unique proposals and
finalists, then recomputes the comparison. Focused tests include planar
agreement with the earlier solver on 135 designs, signed spatial loads,
mutation, budget isolation, audit coverage, evidence tampering and the
example above. After independent review all 12 focused tests passed
on Slurm, including the complete portfolio replay and a check of every
pruning table count against the saved evidence. The reviewed correction
changes the shifted uniform tree proof count to 25. The primary physics
result and strategy scores are unchanged.

Shed discovery passed 76 tests with 12 optional skips and
arena discovery passed 45 with 4 skips. Four live shed scripts passed all
15 checks, including tests also counted in discovery.

### Older study fixtures

The original broad test discovery ran in `AI/` before building
`solve_json`. The [pipeline](../pipeline.py) instead supplies the solver
and runs each experiment from its own generated directory under
`AI/runs/`. That directory was already ignored by Git before Milestone 7.
The starting commit contained none of those files. This milestone changed
no bracing, sizing, world, pipeline or Rust engine source. It moved the
existing SciPy pin into the shared requirements. The errors were missing
inputs or an unavailable binary, all before the affected assertions.

| Affected bracing checks | Required inputs under the study directory |
|---|---|
| Corners setup | `corners/fresh.jsonl`, selection, trained weights and traces |
| Debugger counts, masking and round trip | `debugger/{thresholds,metrics,stress,example,examples}.json`, `jepa.pt` and `masked_ce.pt` |
| Hybrid search and story peaks | `hybrid/holdout.jsonl`, traces and planner and layout weights |
| Member, sensor and projected setup | `members/validation.json`, response shards, features, roof and horizontal archives, sensor packet and model |
| Planner batch and six-edit replay | Rust `solve_json`, `planner/plans.jsonl`, paths and policy weights |
| Shortlist replay | `pairs/ranking.json`, `frames.jsonl` and ranker weights |

The solver-dependent planner batch test passed after building the Rust
example and setting `SOLVER` to its Cargo artifact. The sizing and world
checks use standalone scripts instead of unittest discovery. The sizing
algebra checks and
three offline world checks passed. Generating only the 256 development
cases with `proposal_data.py --group dev` supplied
`sizing/proposal/dev.json` and its matching `dev.npz`. The proposal
invariance and ranking checks then passed.

The 12 initial bracing errors comprised four setup failures and eight
individual test errors. Rebuilding the fixture chains in temporary study
directories restored the missing prerequisites. The targeted reruns passed
27 checks with four optional skips. These covered three debugger checks,
one shortlist, two planner, two hybrid, three corner, five member model,
seven sensor and four projection checks. Validation generation used 16,887
member solves and retained 1,020 roofs. For sensor packet validation we
used the committed packet writer and low-noise measurement generator with
the first retained validation roof. This exercised the input contract
without training the full demo ensemble. An isolated Cargo target directory
kept the engine and sizing lockfiles’ different Serde versions separate.

Two checks still require full training outputs and remain unverified.
Neither failed an assertion in Milestone 7 code.

* `test_force_update.py` needs `world/force-study/updates/transfer.pt`
  and `oblique.pt`, their matching force labels in
  `world/force-study/{transfer,oblique}.{npy,json}`, and `review.json`.
  The cache verifies the fingerprints of the three world JEPA weights
  and six decoder and correction weights for seeds 11, 23 and 47.
  Rebuilding those [upstream experiments](../world/README.md) involves
  221,760 training and validation analyses for the world model and
  another 68,544 analyses for the force study before the review and
  update stages. The saved metrics cannot reconstruct those weights.
* The projected ranking test needs `members/projected-selection.json`
  and `projected-{vector,contrastive,jepa}-{11,23,47}.pt` plus the
  selected member prior if learned. The [projected training stage](../ROOF_READINGS.md)
  requires the member restoration library, roof data and additional
  horizontal analyses of 8,178 training and 1,020 validation frames.
  Those full training runs were outside this verification. No stand-in
  model or copied reference score was used to clear either test.

### Rust test coverage

The initial debug run passed 6,329 engine tests before the validation
target. It recorded 4,910 passing validation tests and 9 ignored tests
before timing out. Matching the log to the test list required stripping
the Rust harness suffix ` - should panic` from a passing test name.
A release run of exactly the four unrecorded validation tests passed,
bringing validation to 4,914 passed and 9 ignored. All 57 engine
doctests passed. The shed Rust tests passed 4 of 4. The sizing Rust
target had no tests.
