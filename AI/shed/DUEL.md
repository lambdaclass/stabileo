# A designer proposes. A challenger tries to break it.

**Seven of 24 selected layouts fell below the study threshold when we widened the damage search.** Six had a replacement with the same steel mass. The seventh needed 7.25 kg more. The most useful tool here is a short list of the cases that rule out every lighter candidate.

![Two layouts of identical mass. Moving the longer bays to the ends improves the minimum buckling multiplier from 0.860 to 1.053.](../reference/shed-duel.svg)

Both layouts use two long X bays, two short ones and the same transverse ties. Moving the outer two bracing stations inward by one panel each changes the load paths. The drawing shows each layout's own worst case. In layout A the new search removed an interior diagonal that the first 23 checks never touched. The layouts tied at 8,101.202877 kg. The original search broke mass ties by catalogue index. Cost, constructability and the feasibility of altering an existing structure remain open.

### Replay the comparison without training

From the repository root with NumPy and a release build of the Rust solver, run the following. Set `SOLVER` to the executable path if it lives outside `target/release/examples/`.

```sh
python3 AI/shed/duel_expand.py --example
python3 AI/shed/duel_search.py --cohort new --index 0
```

The first command replays 135 cases for each illustrated layout. The second [searches from scratch](duel_search.py) and saves the winning checks and counterexamples in `AI/runs/shed/duel/new/proof-00.json`. Use `--all` to search the 24 evaluation briefs. Both commands run without saved solutions or model weights.

## Which strategy helped?

Each brief has 15 lower-bracing layouts and the same primary loading conditions for all candidates. We first used 23 checks per layout. Each check requires a Rust static solve, two Rust buckling solves and a separate dense calculation. We count a layout as clear only when every required case scores above 1 on both meshes. A result at or below 1 on both meshes rejects it. A disagreement by itself leaves the case unresolved.

| Policy | Checks to first clear layout | First clear layout tied for minimum | Checks to establish minimum |
|---|---:|---:|---:|
| Increasing mass, fixed case order | 852 | 24 / 24 | 852 |
| Increasing mass, last counterexample first | 756 | 24 / 24 | 756 |
| Increasing mass, end failures first | 666 | 24 / 24 | **666** |
| Increasing mass, learned challenger | 675 | 24 / 24 | 675 |
| Learned designer, end failures first | **571** | 19 / 24 | 781 |
| Learned designer and challenger | 572 | 19 / 24 | 792 |

Totals cover the same 24 unseen briefs. All policies matched exhaustive enumeration, which used 8,280 checks. The simple end-first policy was only six checks above the minimum evidence required by this procedure. That lower bound counts 23 cases for each winner plus one counterexample per strictly lighter layout. It does not apply to methods that establish bounds analytically.

The learned designer helped when the goal was a first fully checked candidate. It sometimes proposed a heavier layout, so verifying the lightest option took more work. The learned challenger did not beat the end-first rule. This rule uses four corner failures observed frequently on training briefs. Every policy except fixed order retries the last counterexample first. Fresh Rust calls reproduced all 24 end-first and all 24 learned-pair query sequences.

## How the models learn

The [designer and challenger](duel_train.py) train for eight rounds on 30 synthetic briefs. Two small supervised networks share an accumulating record of the Rust checks. The designer estimates the probability that a layout clears every case. The challenger estimates the log of the smaller mesh multiplier for each load and damage combination. Three seeds vote for each model. These networks do not use a JEPA loss.

Each round proposes one untried layout per training brief. Rounds 1, 4 and 7 explore randomly. Other rounds choose the lightest layout with a predicted pass probability of at least 0.5, falling back to the highest probability. The challenger tests its lowest predicted factors first, after any cached counterexample. We stop at the first decisive rejection, then refit both networks from the accumulated observations. Training queried 3,980 of the 10,350 precomputed cases, including 71 decisive rejections in 240 proposals. The full table was generated for evaluation, so this count describes labels used, not compute saved during data generation.

The [evaluation](duel_report.py) freezes the networks. The learned designer makes the first proposal. After that the [search](duel.py) tests candidates in increasing mass order, skipping any that cannot improve on an already verified choice. A positive result requires a complete record for the winner and a decisive rejection for each lighter candidate. The 12 new briefs use mixed webs. The other 12 have uniform webs absent from training, wider spacing and a different side-load range. The [reference results](../reference/shed-duel.json) separate the two groups.

## What the challenger missed

The original 23 checks cover gravity, both asymmetric uplift directions, removal of each of four end diagonals under primary uplift, and 16 combinations with one softened bearing at the damaged end and either side-load sign. Self-weight changes with layout and removal. The same threshold applies to every layout. There is no per-layout load calibration.

After comparing the policies we kept the original checks and added all combinations of one missing lower-plane diagonal, one of four softened bearings, either side-load sign and either uplift direction. A layout with B lower X bays has 7 + 32B distinct cases, so adding bays also adds failure scenarios. This excludes ties, multiple simultaneous removals and damage under gravity.

We reused the original results and evaluated 3,536 additional cases for surviving candidates in mass order. We then repeated the expanded search with fresh Rust calls and early exit. The standalone search used **3,690 checks for 24 briefs**, compared with 54,744 possible checks over all candidates. That is 93.3% fewer checks than full enumeration. The expanded search uses the deterministic end-first rule. The original 23-case training comparison and this wider audit have different budgets.

These are synthetic linearized buckling tests. A minimum is specific to the enumerated catalogue and scenarios. The checks do not establish safety, code compliance, connection capacity or nonlinear response. The [fixed-anchor treatment](RESTRAINTS.md) remains in use. The Rust warnings `BU-ACCURACY` and `LIN-SECOND-ORDER-UNBOUNDED` remain visible.

## Reproduce all results

With the [AI dependencies](../requirements.txt) and Cargo, run the following.

```sh
AI/.venv/bin/python AI/pipeline.py shed-duel --shed-workers 4
AI/.venv/bin/python AI/shed/duel_live.py --policy duel --all
AI/.venv/bin/python AI/shed/duel_live.py --policy end_first --all
```

The pipeline builds the 18,630-case reference table, trains and evaluates the networks, extends the challenge set, and runs the tests. The two live commands request original-grid checks on demand. Reports, trained weights and individual query logs stay in `AI/runs/shed/duel/`.
