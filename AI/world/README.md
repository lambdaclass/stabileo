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

The first command creates about 142 MiB of local data, in addition to dependencies and build artifacts. It runs six training jobs in sequence with one PyTorch thread each. The example keeps A and excludes D, so 20 four-stack layouts are eligible. The planner checks nine layout/load pairs. Optional `--audit` runs the remaining 51 analyses and reports the gap. The export directory must be new. Each case file is the full selected model for one load. Letters identify bays within one generated frame. The `add` sequence includes only newly added stacks.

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

## Limits and next tests

Every benchmark solve reported `LIN-SECOND-ORDER-UNBOUNDED`. Additional second-order warnings are retained. These comparisons use the solver’s linear outputs only. No code, buckling, capacity, material savings or safety conclusions follow. All terminal layouts use the same brace quantity. The benchmark does not include real projects.

The next useful test is a local load-path question. Hold an opening clear, move a brace, and ask which member gained the most force. Add member forces and reactions as targets, test equilibrium and rank the largest local misses against Rust. Then introduce variable sections, releases, supports and irregular geometry one family at a time. Test out-of-scope detection and routing to Rust before offering recommendations on user models. Path-dependent behavior would require a separate state and nonlinear training data.
