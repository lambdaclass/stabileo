# Does a learned correction help a physical world model?

The hybrid forecasts how a truss pair responds to a set of changes in tube
size. The physical estimate combines signed forces and displacements from
single changes. The network predicts the error in that estimate.
A solver still checks the selected designs. This is an offline research
model of section changes under a fixed load envelope. It does not generate
geometry, predict arbitrary failures or establish design compliance.

**Takeaway.** Learning reduced the average response error slightly. Direct
residual learning was at least as good as JEPA. Larger decision spaces let
the tree escape some poor choices, but straightforward best-first search
usually matched or beat it under the same limit on candidate checks.

## Try one case

From `AI/` with the [arena dependencies](README.md) installed, run the
following. The first command works without checkpoints or cached solver
tables. The second regenerates the entire experiment, including the Rust
replays. The third runs the same example with the new local checkpoints.

```sh
python -m arena.hybrid_example
python pipeline.py arena-hybrid --shed-workers 4
python -m arena.hybrid_example --mode jepa
```

The full run uses CPU PyTorch, NumPy, SciPy and both Rust examples. It
writes tables, selected weights, traces and summaries under `runs/arena/`.
The generated files are local. A custom Cargo target can use
`ARENA_SOLVER` and `PAIR_SOLVER`. Limit BLAS and OpenMP to one thread
per worker when running individual modules.

On seed 3400001, a 32.75 m pair, both planners saved 342.93 kg of purchased
steel after three checks. Best-first kept extending proposals containing
an early choice. The tree tried a branch without that edit. By check 14
it had saved 617.92 kg. The eight-edit incumbent had a peak ratio of 0.98124.
[Physics](../reference/arena/hybrid-physics-3400001.json) and the
[hybrid](../reference/arena/hybrid-jepa-3400001.json) both found this route.
This was the largest tree gain in the first live comparison, selected after
the fact. The JSON files include the actual member indices, tube changes,
predicted peak, solver peak and purchase savings.

## How it works

1. Use the [paired-truss generator](packing_game.py) with optimized lateral
   paths, mirrored longitudinal groups and independent transverse bars.
   Evaluate the initial design and every allowed isolated one-grade edit.
   Select distinct groups using only those responses. Favor economical
   passing reductions, include near misses, and leave two slots for
   reinforcements. The choice set deliberately omits some possible edits.
2. The [physical forecast](hybrid_data.py) keeps the controlling force and
   movement components for the root and the selected isolated changes.
   Add their signed changes for a proposed subset and recompute member
   capacities with the new sizes. A different component can become critical.
   This approximation is exact on the empty and single-edit inputs.
3. Predict 22 response ratios. These are force utilization and movement
   for five spatial case groups and three planar groups in each orientation.
   Each group covers intact cases or the loss of every member under a
   particular external load. The model predicts group maxima, not full FEM
   fields. The solver uses surviving self-weight and the same synthetic
   [linear screens](README.md#what-a-passing-screen-means) throughout.
4. The [network](hybrid_model.py) encodes the starting response, physical
   forecast and an order-independent sum of edit embeddings. It predicts a
   correction to the forecast embedding. A shared decoder also sees the
   positive and negative effects in each response group. It learns
   `asinh(1000 × (solver − physics))`, with extra weight on the forecast's
   governing group. Inference inverts this transform and adds the residual.
5. For JEPA the predicted embedding also matches a detached moving-average
   encoding of the true response (0.98 retention). A control rolls target
   embeddings within each truss batch. Direct supervision omits that loss.
   Every variant uses the same numerical supervision and architecture.
   The future encoder is training-only. No combined solver response enters
   a prediction. The current implementation predicts a set of edits from
   the initial state in one pass. It does not recursively simulate time.

## Twelve decisions with known optima

Training used 512 briefs with spans 25–29 m and validation used 80 briefs
at 29–30 m. Each had ten available edits. We sampled 192 combinations per
training brief per epoch for 20 epochs, with three seeds per method.
Validation response error selects the checkpoint. We averaged the three
predictions before ranking. A preliminary decoder without group-specific
inputs barely changed validation error, so we added those inputs before
testing.

The [held-out study](../reference/arena/hybrid.json) used 160 further
30–33 m briefs with 12 edits. Of 4,096 assignments per brief, the root and
12 isolated edits are known. The table measures the other 653,280 combined
assignments. A false pass predicts a peak at or below 1 when the static
solver exceeds 1. A false rejection makes the opposite error.

| Forecast | Mean absolute error over 22 ratios | Peak error, mean absolute | False passes | False rejections |
| --- | ---: | ---: | ---: | ---: |
| Physics | 0.001492 | 0.001358 | 7,101 | 1,743 |
| Direct correction | 0.001481 | 0.001338 | 6,907 | 1,779 |
| JEPA correction | 0.001484 | 0.001343 | 6,924 | 1,831 |
| Shuffled target | 0.001484 | 0.001340 | 6,932 | 1,816 |

We score predicted savings with a sigmoid discount near the utilization
limit. The scale was chosen on validation for first-query saving. The
[tree](hybrid_search.py) decides whether to apply each edit and uses the
highest forecast score below each branch as a prior. PUCT combines that
prior with checked rewards and a bonus for exploring less visited branches.
The flat method sorts the same forecasts. Both can score every assignment
cheaply here. Only a queried leaf exposes its true reward. A failed design
earns zero. Retain the best checked candidate, including the best isolated
change found during preparation.

| Mean reduction in purchased kg | 1 additional check | 4 | 16 | 64 |
| --- | ---: | ---: | ---: | ---: |
| Physics, flat | 547.33 | 558.02 | 559.27 | 561.84 |
| Direct, flat | 548.41 | 558.02 | 559.48 | 561.84 |
| JEPA, flat | 550.50 | 558.19 | 561.08 | 561.84 |
| Shuffled, flat | 550.50 | 558.19 | 561.08 | 562.51 |
| JEPA, tree | 550.50 | 556.26 | 560.22 | 562.08 |

The best known isolated edit averaged 119.12 kg. The best assignment in
the restricted table averaged 565.49 kg. Preparation included 17,082
initial and single-change screens plus regenerating the selected response
fields. Training and evaluation tables cost additional solves. The
[Rust audit](../reference/arena/hybrid-audit.json) covered all 269 distinct
selected designs at the reported budgets, including 95,764 spatial static
and buckling cases and 36,046 planar cases.

**Matched risk penalties.** The validation sweep chose 0.001 for physics
and direct prediction, and 0.0005 for JEPA and shuffled targets. The
apparent first-choice gain of 3.17 kg for JEPA is sensitive to this choice.
At the shared 0.0005 scale, physics and JEPA both averaged 550.50 kg and
direct correction averaged 551.57 kg. At 0.001, physics averaged 547.33 kg
and all three learned variants averaged 548.41 kg. This diagnostic was
added after the primary evaluation. It uses the same static tables and
does not change the selected designs in the main comparison.

## Twenty-four decisions without exhaustive tables

A separate [live search](hybrid_live.py) uses 24 possible changes on 64
fresh 30–33 m briefs, seeds 3400000–3400063. It scores only requested
subsets of the 16,777,216 possible assignments per brief. Each expansion
proposes adding one more edit. Different orders that yield the same subset
share a forecast and a solver result. A failed hypothetical assignment may
still have useful descendants. Only passing assignments can be retained.

Best-first expands the highest predicted saving on the entire frontier.
The tree follows branches using PUCT. The forecast initializes each branch
and supplies a softmax prior. The planner backs up the checked savings of
descendants along the selected path. Both methods use risk scale 0.001.
This is an AlphaZero-inspired search experiment. The branch preferences
come from the response model and purchase calculation. We did not train a
separate policy and value network through self-play in this comparison.

| [Mean purchased kg saved](../reference/arena/hybrid-live.json) | 4 checks | 8 | 16 | 32 |
| --- | ---: | ---: | ---: | ---: |
| Physics, best-first | 375.45 | 570.81 | 668.88 | 671.65 |
| Physics, tree | 365.78 | 513.29 | 600.79 | 654.53 |
| Direct, best-first | 375.45 | 565.01 | 665.82 | 668.54 |
| JEPA, best-first | 373.30 | 568.12 | 666.20 | 668.43 |
| JEPA, tree | 363.63 | 514.37 | 598.70 | 654.54 |
| Shuffled, best-first | 375.45 | 570.26 | 668.35 | 670.58 |

At 32 checks the JEPA tree won three times, tied 47 and lost 14 against
JEPA best-first. The paired difference was −13.89 kg (95% bootstrap
interval −28.54 to 1.75). The tree used about 543 forecasts per brief,
best-first about 495. The budget excludes the common 6,812 preparation
screens and repeated field extraction. The [independent replay](../reference/arena/hybrid-live-audit.json)
covered 285 distinct selections across all budgets. There is no known
global optimum for this live test or demonstrated wall-time advantage.

### Switching to the tree when progress stalls

After seeing the 64 briefs we fixed a rule. Start with best-first and
restart with PUCT after four consecutive checks without improvement.
Retain the incumbent and reuse previous solver answers. Charge each new
assignment once. On [96 further briefs](../reference/arena/hybrid-switch.json),
seeds 3500000–3500095, the 32-check JEPA results were as follows.

| Method | Mean purchased kg saved | Mean forecasts | Wins / ties / losses vs best-first |
| --- | ---: | ---: | ---: |
| Best-first | 789.02 | 487 | — |
| Tree | 765.44 | 526 | 1 / 75 / 20 |
| Switch | 783.18 | 742 | 1 / 88 / 7 |

The tree lost 23.58 kg on average (paired interval −38.05 to −11.04).
The switch lost 5.84 kg (−11.70 to −0.38). Physics best-first averaged
789.44 kg. Preparation used 10,180 screens and Rust checked the 138
distinct final designs. All intervals resample briefs 5,000 times with
the trained checkpoints fixed. The groups of edits and generator affect
the results. More decisions alone did not make tree search consistently
useful. A better next test would change the legal moves along the way,
for example by adding a joint before a new brace is possible.

## Limits

Each reported selection received independent planar and spatial replay,
a linear global buckling check and a cutting-stock check. The additional
matched-penalty diagnostic and all unselected combinations use static
tables only. The solver warnings `BU-ACCURACY` and
`LIN-SECOND-ORDER-UNBOUNDED` remain. The scenarios have synthetic loads,
idealized pin joints and axial members. The experiments exclude connections,
nonlinear response, construction sequencing and code compliance. Increasing
the number of edits does not establish transfer to new structural systems.
