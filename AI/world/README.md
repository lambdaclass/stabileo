# Structural world model

An engineer wants a doorway where the diagonal braces would go. Can they keep one bay open, preserve another brace, and limit how far the building sways under wind from three directions?

This prototype predicts where every floor moves after each change to the braces. It can compare layouts before the first Rust analysis. It then sends three alternatives to the solver under all three loads. The engineer can inspect the actual solver inputs and the difference between the prediction and the result.

## Try it

Run `python3 AI/pipeline.py gallery` from the repository root and open `AI/runs/world.html`. Select a bay, change the wind, and press **Suggest four bays**. Change the wind again to see how a previously good choice fares. Select a different roof corner to see a local prediction.

The browser replays a separate frame, 350001. It combines saved responses from the JEPA ensemble and Rust independently. Each of the 163 layouts with zero to four stacks has five response fields, rounded to 0.0001 mm for distribution. This demo compares all 70 four-stack predictions for one wind. The planner below explores sequences under several winds. Only the Python workflow runs fresh inference and calls Rust.

After the [AI setup](../README.md), reproduce the experiment with a release build of the Rust solver and CPU PyTorch. The pipeline resolves the solver through Cargo or the `SOLVER` environment variable. The standalone scripts default to `target/release/examples/solve_json` at the project root. Set `SOLVER` explicitly if using another build directory.

```sh
AI/.venv/bin/python AI/pipeline.py world
AI/.venv/bin/python AI/world/plan.py --method jepa --frame 350000 \
  --grid 3 3 --stories 4 --angles 0 90 225 --lock A --exclude D \
  --export AI/runs/doorway --audit
AI/.venv/bin/python AI/world/test_world.py --live
AI/.venv/bin/python AI/world/evaluate.py --check
AI/.venv/bin/python AI/world/demo.py --check
```

The first command creates about 144 MiB of local data, in addition to dependencies and build artifacts. It runs six training jobs in sequence with one PyTorch thread each. The example keeps A and excludes D, so 20 four-stack layouts are eligible. The planner checks nine layout/load pairs. Optional `--audit` runs the remaining 51 analyses and reports the gap. The export directory must be new. Each case file is the full selected model for one load. Letters identify bays within one generated frame. The `add` sequence includes only newly added stacks.

## What the model knows

1. **Reference structure.** The supported generator makes regular two- to four-story frames with 2 or 3 bays in each direction, equal bay widths of 4–7 m, fixed supports, one reduced column line, and eight possible full-height perimeter X braces. The graph condenses each column line into a node and uses horizontal beams as edges. The inputs include section properties, story count and height, and each candidate’s position relative to every column. Neither initial displacements nor solver calls are required.
2. **Design state.** The reference graph and selected stack set define a revision. Changing the set reuses the encoded graph. Adding A then B and adding B then A give the same state. Dropping A means evaluating the remaining set. A new span, height, section or candidate list needs a new encoding. The model assumes the generator’s connectivity, node numbering, material and support conditions.
3. **Response.** The graph network predicts signed changes in horizontal displacement between adjacent floors for every column line under five basis loads. These are two lateral directions, two transverse gradients and gravity. Combine the vectors before computing norms or maxima. Sum the increments up a column for roof movement. Peak drift is the largest horizontal increment magnitude divided by story height. The demo displays movement in mm. The planner reports dimensionless drift.
4. **Search.** The planner extends each path by one stack, merges duplicates and keeps up to eight layouts per step. It scores the worst peak drift across all supplied loads. Rust evaluates up to three final layouts and the planner reports the best of those. Intermediate steps describe a design search, with no claim about construction sequencing or stability.

This is a static, reversible model of a limited family of structures. The state does not track time, yielding, damage or load history. An unchanged linear model can also reuse five exact Rust responses. A brace edit changes the stiffness, so the previous layout’s five responses no longer apply. Predicting a new field cheaply for each edit is the use case to test.

## Matched comparison

The solver generated 14 revisions per frame for 3,072 training frames and 96 validation frames. These include the unbraced frame plus 3, 3, 3 and 4 sampled layouts with one through four stacks respectively. Five patterns per revision gave 221,760 analyses. During training both models see identical displacements and random mixed loads, with field, peak and ranking losses. The JEPA variant adds an action-conditioned prediction of an exponential moving average teacher's embedding of the solved response, centered across sampled edits. Only training uses this teacher. All runs use seeds 11, 23 and 47, select a checkpoint using validation peak error over 36 epochs, and average the three signed field predictions before ranking.

The test contains 192 fresh frames from familiar grids and 96 four-story 3 × 3 frames. The latter combination was excluded from training and validation. Each frame has 70 equal-mass choices and three fresh combined loads. Rust evaluated all 60,480 pairs for scoring. The model chooses three layouts without reading any test solutions. A hit means the best of the three has worst-case drift within 1% of the minimum across all 70.

| Selection method | Familiar grids, hits / 192 | Held-out combination, hits / 96 |
| --- | ---: | ---: |
| Uniform random, expected | 58.95 | 26.23 |
| Rigid floor with column and brace springs | 104 | 56 |
| Direct, score all layouts | 181 | 88 |
| JEPA, score all layouts | 184 | 88 |
| Direct, four-step search | 180 | 89 |
| JEPA, four-step search | 184 | 89 |

The spring rule reduces each floor to two translations and one rotation. It uses fixed-end column stiffness and the projected axial stiffness of the braces. It ignores gravity effects and beam flexibility. It receives the same check budget.

Across all layouts and loads, JEPA mean absolute percentage error in peak drift was 1.17% and 1.21% on the two groups. Mean roof displacement vector errors were 0.050 and 0.064 mm. Direct prediction achieved 1.13% and 1.17% peak error. The JEPA advantage in top-three hits when scoring all layouts was +1.56 percentage points on familiar grids and zero on the held-out combination. Paired 95% bootstrap intervals over buildings were [0, 3.65] and [−6.25, 5.21] points. These intervals condition on the trained ensembles. Individual seed results vary. The default CLI uses direct prediction.

[Full metrics](../reference/world-metrics.json) include individual seeds, worst misses and solver warnings. The four-step JEPA planner’s worst checked layout set missed the optimum by 2.36% on the held-out combination. Nine checks versus 210 exhaustive analyses counts only candidate evaluation. Training costs are separate and no wall-clock speedup is implied.

## Which column gains the most compression?

The [force experiment](forces.py) moves one X-brace stack while keeping the other three and the load fixed. Each frozen ensemble predicts the horizontal displacements of both layouts. A small linear system solves for vertical displacement at each free node using axial deformation in the braces and columns. It checks vertical equilibrium at each free node and the sum of vertical reactions. This approximation omits beam shear. Predictions for both layouts are computed before calling Rust.

For an existing set of world model checkpoints, run the following from the repository root. The benchmark is also part of `AI/pipeline.py world`. Checking the force replay requires the same solver binary and local outputs.

```sh
AI/.venv/bin/python AI/world/forces.py --before ABCD --after ABCE --angle 30
AI/.venv/bin/python AI/world/forces.py --benchmark
AI/.venv/bin/python AI/world/forces.py --check
AI/.venv/bin/python AI/world/forces.py --replay 360081
```

The target is the largest **increase** in column compression, comparing the same element ID before and after. Positive changes mean more compression. Both layouts are independently solved in Rust. The 288 fresh synthetic frames span indices 360000–360191 and 370000–370095. The latter group uses the withheld four-story 3 × 3 combination. The table counts frames where the column identified by Rust ranked first or within the first three.

| Horizontal motion input | First, familiar / 192 | First, withheld / 96 | Top three / 288 |
| --- | ---: | ---: | ---: |
| Rigid floor springs | 161 | 81 | 277 |
| Direct | 173 | 88 | 286 |
| JEPA | 177 | 87 | 287 |
| Rust motion, diagnostic only | 183 | 94 | 288 |

The [full results](../reference/world-forces.json) include mean errors for changes in compression and vertical reactions. The small difference between learned models does not establish a JEPA advantage. Even with exact Rust horizontal displacements, the reduced calculation missed the leading column 11 times.

On frame 360081, JEPA correctly ranked element 4 first. For element 1 it predicted a 14.75 kN increase while Rust calculated a 0.80 kN decrease. This was the largest individual JEPA error. On frame 360037 the leading column ranked fourth. Use the ranking to prioritize review and check all members with Rust. No speedup was measured.

## Does training on signed forces help?

We froze the three JEPA movement models and compared three ways to estimate changes in column compression and vertical support reaction. The reduced calculation uses the original vertical equilibrium approximation. A direct decoder learns forces from the geometry, brace selection and predicted movement. A correction model also receives the reduced estimate and predicts a residual to add to it. Both learned methods enforce the total vertical support reaction. This constraint does not enforce equilibrium at every joint.

The study uses 3,072 training and 96 validation frames from the movement experiment. Each has two pairs of layouts and five force patterns from Rust. Both learned methods train for 32 epochs on identical labels, with seeds 11, 23 and 47. Validation mean absolute error in changes across columns and supports selects the checkpoint for each seed. We average predicted fields before scoring. The correction has 15 additional inputs per axis and line. This comparison measures the complete prediction methods. All use the same JEPA backbone, so the study cannot isolate the value of JEPA training.

### Results on 576 new frames

Each building had one four-stack layout change and three loads. Moderate wind used 15–35 kN at the roof. Strong wind used 40 kN, a 90° turn and the largest supported spatial gradients. Both included gravity. The third load used gravity alone. Rust solved the two layouts for each load independently. The 384 familiar frames and 192 four-story 3 × 3 frames gave 1,728 comparisons and 76,983 column changes.

| Method | Mean absolute column error | Wrong direction at ≥1 kN | Wrong direction at ≥5 kN | Largest increase in top three | Worst column error |
| --- | ---: | ---: | ---: | ---: | ---: |
| Reduced calculation | 0.666 kN | 2,899 | 263 | 1,716 | 25.04 kN |
| Direct decoder | 0.282 kN | 326 | 10 | 1,714 | 16.66 kN |
| Learned correction | 0.237 kN | 191 | 5 | 1,723 | 10.51 kN |

Mean error weights every frame and load equally after averaging over its columns. The 95% paired bootstrap interval for the reduction in mean error was 0.400–0.459 kN, resampling whole buildings 5,000 times with the trained models fixed. Direction counts use the magnitude of the Rust change. The denominators are 24,998 changes at or above 1 kN and 10,144 at or above 5 kN. A zero prediction counts as a miss. The thresholds are reporting choices with no design significance.

The correction reduced mean absolute support reaction error from 1.073 to 0.401 kN. In 52 of 1,728 comparisons at least one column still had an error of 5 kN or more. On the earlier failure at frame 360081, it predicted +0.21 kN against −0.80 kN from Rust. It still missed the direction. That replay is separate from the test counts.

### Brace moves beside a weakened column

A separate stress test used 192 new four-story 3 × 3 frames. Each started with no braces touching the reduced column line. We moved the same stack to two destinations on the same facade, one touching that column and one clear of it. Both alternatives shared the starting layout and all three loads. The generator selected eligible frames by geometry before solving.

The correction ranked the largest increase in its top three in 570 of 576 cases beside the weaker column and 576 of 576 controls. Mean column error was 0.298 and 0.234 kN respectively. The largest individual error beside the weaker column was 11.68 kN. These cases expose a reason to keep checking local forces with Rust even when ranking works well.

### Reproduce the comparison

After training the world model, run the separate force study. It uses 68,544 Rust analyses for its datasets, about 145 MiB of local files and CPU training. The live tests run additional independent spot checks. The saved replay needs the original training outputs and movement checkpoints.

```sh
AI/.venv/bin/python AI/pipeline.py force-study
AI/.venv/bin/python AI/world/test_force_study.py --live
AI/.venv/bin/python AI/world/force_eval.py --check
```

The [reference report](../reference/world-force-study.json) records split sizes, solver warnings, counts and worst misses. Its top-level `all` excludes the stress test. In each method, `wrong_5` conditions on a Rust change of at least 5 kN, while `false_5` counts incorrect directions among predictions that large. Per-case output is in `AI/runs/world/force-study/records.json`. The results measure accuracy only. No speedup is claimed.

## One check and variable sections

The [one-observation experiment](UPDATE.md) uses a checked swap to update the other fifteen predictions on that building. The [two-zone sizing study](../sizing/README.md) changes the section between floors. The [new proposal model](../sizing/PROPOSALS.md) learns from a solved starting frame and proposes three lighter assignments for independent verification.

## Limits and next tests

Every benchmark solve reported `LIN-SECOND-ORDER-UNBOUNDED`. Additional second-order warnings are retained. These comparisons use the solver’s linear outputs only. No code, buckling, capacity, material savings or safety conclusions follow. All terminal layouts in the original world-model benchmark use the same brace quantity. The benchmark does not include real projects.

The [review experiment](REVIEW.md) tests when disagreement identifies large errors before the solver runs. It includes a 3D replay and a separate repeat test. Introduce variable sections, releases, supports and irregular geometry one family at a time. Test out-of-scope detection and routing to Rust before offering recommendations on user models. Path-dependent behavior would require a separate state and nonlinear training data.
