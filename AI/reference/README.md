# Benchmark results

The [world model](../world/README.md) includes [signed fields for the offline example](world.json) and [metrics from two unseen cohorts](world-metrics.json). The example uses separate frame 350001. Recreate the local checkpoints and exhaustive audits with `python AI/pipeline.py world`.

The original bracing experiments use the solver from Stabileo revision `7d7376d644` and average neural results over seeds 0, 1 and 2. Later experiments identify their seeds and solver comparisons separately. Training and evaluation used CPU PyTorch and NumPy with the [pinned versions](../requirements.txt). Different platforms or solver revisions can change the results. See the [pipeline instructions and engineering limits](../README.md).

## Three proposals and rotated loads

The [matched comparison](../SHORTLIST.md) includes a [replay](policy.json) for all 552 test buildings and three training seeds. It stores the optimum and the checked layouts for each policy. The [load rotation report](transfer-loads.json) records the maximum discrepancy against new solves and the effects of reusing previous choices. See the [research review](../../research/JEPA.md).

## Graph transfer and search budgets

The [transfer protocol and results](../TRANSFER.md) describe the initial study and follow-ups. The [saved data](transfer.json) include simulation counts and warnings, individual hit counts, paired intervals, exhaustive drifts for displayed cases and the largest recorded misses for the expanded searches. Run `python3 AI/pipeline.py gallery` to inspect the saved comparison offline. Local training outputs take precedence when present. The reference contains no weights or user projects.

## One braced bay

[Single-bay metrics](single.json) cover 240 training buildings with 1×1, 1×2 or 2×1 bays, and 64 held-out buildings with 2×2 bays. The solver evaluated the original and four alternatives per building, giving 1,520 analyses.

| Method | First choice optimal | Best in first two | Mean excess drift for first choice |
|---|---:|---:|---:|
| Motion rule | 92.19% | 98.44% | 0.441% |
| Graph network | 94.79% | 98.44% | 0.290% |
| Graph network with JEPA loss | 94.27% | 98.44% | 0.245% |

## Two braced bays

[Paired metrics](pairs.json) cover 320 training frames with 1×2, 2×1 or 2×2 bays, 96 held-out frames with the same grid sizes and 120 held-out frames with 2×3 or 3×2 bays. The solver evaluated the original and 15 alternatives per frame, giving 8,576 analyses.

| Test grids | Method | Best in first three | Within 1% in first three | Mean excess drift for best of three |
|---|---|---:|---:|---:|
| Familiar | Motion rule | 62.5% | 69.8% | 12.30% |
| Familiar | Feedforward network | 81.6% | 92.4% | 1.41% |
| Familiar | Graph network | 77.1% | 86.5% | 1.29% |
| Familiar | Graph network with JEPA loss | 76.0% | 87.5% | 2.41% |
| Larger | Motion rule | 70.0% | 79.2% | 4.50% |
| Larger | Feedforward network | 66.7% | 85.8% | 1.47% |
| Larger | Graph network | 71.9% | 89.4% | 0.79% |
| Larger | Graph network with JEPA loss | 72.2% | 89.4% | 0.83% |

Excess drift is the selected peak drift ratio divided by the minimum for the building, minus one. The 1% threshold measures ranking quality only. The motion rule ranks by squared unbraced extensions along hypothetical brace lines. The additional orthogonal rule in the JSON prioritizes perpendicular pairs.

The JSON reports fractions. Each difference array gives a mean and the endpoints of a paired 95% bootstrap interval with 5,000 resamples of buildings after averaging seeds. On the larger grids, adding the JEPA loss changed the within-1% rate by zero percentage points, with an interval from −1.94 to +1.94 points.

All 3D solves flagged unbounded second-order effects. Two single-bay analyses and 1,146 paired analyses also returned a near-limit warning. Another 470 paired analyses flagged significant axial compression. These scores describe first-order solver rankings only.

## Three successive edits

The [planner](../bracing/planner.py) adds one full-height stack of X braces at each step. It starts with two different bays, extends each path once per round using the latest solver response, skips duplicate layouts and chooses the lower final drift. The planner uses one base solve plus six edited solves. A full comparison needs 20 final layouts. With the same base analysis on both sides that is seven solves versus 21. This counts solver evaluations, not wall-clock time.

[Recorded metrics](planner.json) cover 120 larger test frames with IDs 1000 through 1119. Training used IDs 0 through 319. For each building the offline generator solves all 42 states, including the base, six single additions, 15 pairs and 20 triples. Training uses the best reachable final drift for each possible next choice. The auxiliary JEPA loss predicts the next solved state's embedding at the added bay. At evaluation time the policy sees only the base frame and the outcomes of edits already made. The live example uses ID 1200 and calls the Rust solver as the search proceeds.

| Method | Exact minimum | Within 1% | Mean excess drift |
|---|---:|---:|---:|
| Six finished layouts ranked by initial motion | 73.3% | 83.3% | 2.28% |
| Three steps using updated motion | 67.5% | 90.8% | 0.51% |
| Three steps using the supervised graph network | 46.1% | 85.6% | 0.88% |
| Three steps using the graph network with JEPA loss | 45.6% | 87.5% | 0.69% |

Sampling six finished layouts uniformly without replacement has an expected within-1% rate of 66.8% on these cases. The observed JEPA difference versus the updated motion rule was −3.3 percentage points. Its paired 95% bootstrap interval spans −8.1 to +1.4 points. This experiment offers no clear evidence of a JEPA advantage. All 18,480 offline solves warned about second-order effects. The results address a single first-order movement objective.

The [batch benchmark](../bracing/bench_batch.py) compares identical layouts, translations, drift ratios and warning codes from separate CLI processes and one Rust batch per building. Batch size changes the number of processes, while every layout still receives an independent solve.

## Six-solve comparison

Each method gets the same unbraced solution and six independent edited-frame analyses. The [search](../bracing/hybrid.py) only sees answers for requested layouts. The offline evaluation compares the lowest drift among the completed proposals with the minimum of all 20 three-bay layouts. Excess drift is relative to that minimum. The 95th percentile describes the size of the larger misses.

The [full-layout model](../bracing/layout_train.py) uses the original 320 training buildings. It scores each triple from unbraced node features, projected extension, orientation and spacing. All neural methods in this comparison average scores across three initializations before choosing edits. The supervised loss uses relative drift. The JEPA variant also predicts a pooled embedding of the solved design from a moving-average teacher.

We [selected](hybrid-selection.json) from six baselines and seven hybrids on 128 validation frames with IDs 2000–2127. We maximized the within-1% rate, breaking ties by lower mean excess and then more exact wins. We recorded the default and the best hybrid before [testing](hybrid.json) on 400 other frames with IDs 3000–3399. Both cohorts use larger grids from the same synthetic generator.

| Search | Exact minimum | Within 1% | Mean excess | 95th percentile excess |
|---|---:|---:|---:|---:|
| Initial motion, six complete designs | 73.00% | 82.25% | 2.147% | 14.757% |
| Motion with feedback, four complete designs | 71.25% | 93.00% | 0.364% | 1.348% |
| Two paths with motion | 62.00% | 86.00% | 0.600% | 3.018% |
| Two paths with JEPA | 49.50% | 81.25% | 0.738% | 3.756% |
| Graph network, six complete designs | 78.50% | 90.75% | 0.412% | 2.198% |
| Graph network with JEPA, six complete designs | 75.50% | 90.50% | 0.450% | 2.400% |
| Physics + JEPA, four complete designs | 73.00% | 90.50% | 0.387% | 2.255% |

The selected hybrid (`anchor:10`) keeps one layout obtained from successive motion updates. For the other three, it uses the JEPA ranker on the ten strongest layouts by initial motion, skipping duplicates. The default (`rolling_motion`) picks the other three by initial motion alone. Compared with the default, the hybrid's within-1% rate was 2.5 percentage points lower. A paired 95% bootstrap interval from 5,000 resamples of buildings spans −5.25 to +0.25 points. The default improved on two-path motion by 7.0 points, with an interval of +3.75 to +10.25 points.

The offline sweeps required 22,176 first-order analyses across 42 states per building. All raised warnings about unbounded second-order effects. The live search needs seven analyses including the original. The [integration test](../bracing/test_hybrid.py) checks live batch sizes and results for every strategy against the full sweep on one building, and checks story peaks on ten buildings.

## Corner motion

The [corner ranker](../bracing/corner_model.py) is specialized to the generator's rectangular two- and three-story frames. It encodes signed relative horizontal motion in local coordinates at each corner, average sway and deviations from that average. For each layout it aggregates brace locations along the four sides. The same network processes both axis orders at each corner. Each layout gets a score that emphasizes the lowest corner score.

Both variants learn to rank from the log of the solved drift ratio. The JEPA variant also predicts how each corner's embedding changes across possible layouts. A moving-average encoder sees solved motions during training. Centering each target across all 20 layouts removes the component common to all actions on the same frame. The [live ranker](../bracing/corner_search.py) sees the unbraced result and proposed brace positions only.

The experiment reused the 320 small training frames and 128 larger validation frames from the previous comparison. We explored the architecture and the number of distinct brace distributions on validation frames. We [selected](corners-selection.json) a JEPA loss weight of 0.05 over 0.5 using the plain six-layout ranking. The supervised control uses zero weight. Each method averages scores over three seeds. The varied search takes the best layout from each of the first three distinct patterns of brace counts across the four sides, then fills the remaining slots in score order.

The [new test](corners.json) covers IDs 6000–6799. Each method gets one unbraced solution and six edited solves. All percentages compare the chosen design with the lowest drift across the 20 complete layouts for that frame.

| Search | Exact minimum | Within 1% | Mean excess | 95th percentile excess |
|---|---:|---:|---:|---:|
| Previous graph network with JEPA | 74.125% | 90.625% | 0.444% | 2.604% |
| Physics with feedback | 72.375% | 93.250% | 0.240% | 1.374% |
| Corners, supervised | 89.875% | 95.875% | 0.147% | 0.471% |
| Corners, JEPA | 89.250% | 95.625% | 0.147% | 0.566% |
| Corners, supervised, varied | 85.375% | 97.250% | 0.124% | 0.335% |
| Corners, JEPA, varied | 86.625% | 97.000% | 0.115% | 0.336% |

The plain JEPA ranking gained 5.0 percentage points over the previous JEPA model on the within-1% measure. A paired 95% bootstrap interval spans +3.0 to +7.0 points. With varied layouts the new JEPA method gained 3.75 points over physics (+2.0 to +5.5), and trailed its supervised control by 0.25 points (−1.13 to +0.63). The evidence supports the new pipeline. The advantage of JEPA training itself remains uncertain. These intervals use 5,000 paired resamples of buildings with fixed trained models.

The varied search traded some exact wins for fewer misses above 1%. On frame 6014, it found the exact minimum with JEPA while physics finished 7.08% above it. On frame 6035, physics found the minimum while the varied JEPA search finished 10.03% above it. All 33,600 offline solves warned about unbounded second-order effects. This experiment measures ranking on synthetic frames under one load case.

## Missing brace review

Can a pattern model locate a missing diagonal without seeing any labeled mistakes in training? The [generator](../bracing/debug_data.py) creates complete designs with stacked X braces, repeated single diagonals, alternating diagonals and deliberate openings. Each building has four facade graphs. Each vertex represents one bay on one story with zero, one or two diagonals. The graph connects nearby bays and stories as well as distant panels in the same row or column. The edges depend only on grid positions.

The [models](../bracing/debug_model.py) train on 1,024 intact synthetic designs, half with four stories and half with five. At each step 15% of the panels are hidden at random. JEPA predicts centered embeddings from a moving-average encoder that sees the original graph. After pretraining, a linear classifier learns to read four panel states from frozen predictions. The direct classifier learns the four states end to end. Both use the same graph architecture and a single training seed. Neither sees FEM results. At inference each panel is masked separately. A proposed diagonal gets the score of the panel state that would result from adding it.

The adjacent-story baseline counts how often the same diagonal is present immediately above and below. The repeating-pattern baseline scores the proposed panel state against all other stories in the same bay, allowing a reversal on alternate floors. Ties follow face, story, bay and direction order. Each damaged model has exactly one uniformly selected diagonal removed. Its intact counterpart includes the same planned openings. Each prediction must match all four location fields.

### Ranked review without opening annotations

| Method | Regular, first of 600 | Regular, top three | Stress, first of 300 | Stress, top three |
|---|---:|---:|---:|---:|
| Adjacent stories | 136 | 201 | 37 | 73 |
| Repeating pattern | 426 | 600 | 88 | 196 |
| Masked classifier | 461 | 600 | 75 | 220 |
| Masked JEPA | 398 | 600 | 71 | 200 |

The [regular test](debugger.json) uses six stories and five bays on each side. It has at most two deliberate opening edits per frame. The [additional stress test](debugger-stress.json) uses two to five opening edits and can shift a brace stack sideways partway up a facade. We added this test after seeing the regular results. We reused the trained models and thresholds. Three methods tied on the regular top-three task. The direct classifier returned the most top-three hits on the stress test.

### Alerts and design intent

The [evaluation](../bracing/debug_eval.py) separately tests issuing an alert for the highest score. It sets a strict threshold for each method and annotation mode using 256 intact five-story validation frames, targeting at most 5% false alarms there. Ties can make a threshold conservative enough to suppress all alerts. Thresholds do not guarantee the same rate on new grids.

Without opening annotations, JEPA raised 78 false alarms on 600 intact regular frames, all at intentional openings. On their altered copies it correctly alerted on 60 removed diagonals, pointed to the wrong place 68 times and stayed silent 472 times. Ranking the right candidate in the top three and deciding whether there is a mistake are different tasks.

In a separate experiment the generator supplied every known opening to an exclusion filter. The filter operates after scoring. It can suppress a genuine omission in a marked panel. With those annotations, JEPA ranked the missing member first on all 600 regular frames and on 201 of 300 stress frames. It raised false alarms on 26 intact regular frames and 243 intact stress frames. These results support manual review only.

The demo uses the first 12 pairs of each test cohort. The Rust solver evaluated all 48 models to measure change in peak relative floor movement. All 48 analyses warned about unbounded second-order effects. Six also raised near-limit warnings and ten reported a sparse factorization fill warning. These analyses illustrate the simulated consequence of each edit and cannot establish design intent or safety.

## Beam and column review

The [study](../MEMBER_REVIEW.md) measured 186,747 retained Rust responses. Eighteen of 11,264 generated buildings failed the small-displacement check in at least one variant. We excluded those buildings and all 387 associated solves. The retained set contains 8,178 training frames, 1,020 validation frames and two groups of 1,024 test frames. Every retained response raised an unbounded second-order warning.

[Validation](members-selection.json) chose the model using geometry and loads for locating an omission and the supervised model using the observed solver response for estimating the effect of filling a gap. [Test results](members.json) below use three training initializations per learned model. Localization is the share of buildings where the planted missing member was in the first three guesses. Effect is the share of the best reduction in load-weighted movement captured by a single proposed addition, averaging the beam-only and column-only rankings equally.

| Method | Regular localization | Irregular localization | Regular effect | Irregular effect |
|---|---:|---:|---:|---:|
| Vertical continuity | 98.83% | 55.86% | 60.86% | 44.40% |
| Relative movement | 38.09% | 23.44% | 77.08% | 79.28% |
| Stiffness estimate | 37.89% | 25.59% | 78.07% | 75.98% |
| Geometry and loads | 98.73% | 60.84% | 79.83% | 80.79% |
| Including solver response | 98.73% | 58.50% | 97.23% | 97.43% |
| Response with JEPA | 98.73% | 57.32% | 97.16% | 97.29% |

There were about 12 gaps per regular frame and 20 per irregular frame. Irregular frames deliberately include more isolated openings that resemble accidental omissions. The validation-selected localization model found the omission on the first guess in only 33.79% and 19.24% of the two cohorts. The solver response improved the effect ranking substantially. Adding the JEPA objective produced no clear gain on this measure.

On frame 32000 the removed column connects nodes 102 and 132. Restoring it reduces load-weighted movement by 7.38%. A different column between nodes 105 and 135 would reduce it by 12.20%. That larger change does not reveal which gap the designer intended.

## Four roof readings

The [sensor study](../ROOF_READINGS.md) reports the protocol, test counts and stop rule. The sensor and load JSON files report raw counts. Paired intervals are triples of the mean difference and lower and upper 95% bootstrap bounds, in fractions of the cohort.

The [load-adjusted study](../ROOF_READINGS.md#training-for-uncertain-loads) adds a second independent cohort. The reliability view reads `projected-metrics.json` on a clean checkout. The three fixed replay cases in `roof-preview.json` are illustrative. Refresh them explicitly after reviewing a full sensor run by running `python3 ../../bracing/member_bundle.py --capture` from `AI/runs/members/`.

## Additional offline studies

The [adaptive measurement study](../ACTIVE_READINGS.md) uses the existing 3D models. [Three replays and irregular-frame totals](active.json) and [independent confirmation counts](active-confirmation.json) drive the offline view. The first study uses eight noise replicates per frame. Confirmation uses a separate set of frames and policies. The [first-suggestion study](active-stopping.json) uses a third set and reports total readings separately on unchanged and changed frames.

The [shed experiment](../shed/README.md) uses a separate planar model. [Exhaustive comparisons](shed.json) include three lifts at three roof load levels with the original six sizes. [Finer area grids](shed-refinement.json) test sensitivity to the catalogue. [Held-out shortlist counts](shed-search.json) use only the original size grid, with seeds 11, 23 and 47 for the learned methods.

[Sampling trajectories](shed-acquisition.json) contain the selected zero-based training indices, load-case costs and held-out counts for three starting permutations. [Fresh sampling results](shed-confirmation.json) compare three frozen 96-brief policies. Their count vectors follow the listed metric order, and paired intervals are in percentage points. See the [sampling protocol](../shed/README.md#which-briefs-should-we-solve-next).

### Solver and training replay

For a compatibility check, keep the model weights fixed and rerun the experiments with the same AI source and the engine at revision `2b6ea623a4`. The original comparison used engine sources from `7d7376d644` with the batch CLI from `c5af5e6221`. Both builds ran locally.

| Replay | Observation |
| --- | --- |
| [Frame revisions](../MEMBER_REVIEW.md#compare-revisions-before-guessing-intent) | Both builds reproduced the saved example and all 64 paired movement and moment comparisons. |
| [Active readings](../ACTIVE_READINGS.md) | Calibration and test result records matched after removing source version identifiers. This included the independent confirmation, stopping comparison and decisions on 128 live timing frames. Timing itself varies. |
| [Held-out shed search](../shed/README.md#results-on-held-out-briefs) | Across the 256 test briefs and 3,538,944 Rust load cases, the stored mass and peak response values, pass sets, minima and warning counts matched. |
| [Area refinement](../shed/README.md#does-more-clearance-always-cost-steel) | The original nine catalogue tables reproduced the same selected designs. Both builds reproduced the 27 minima across three area grids. |
| [Continuous lower bound](../shed/README.md#a-tempting-lower-bound-that-fails-replay) | The elastic peaks matched. The newer solver also reported second-order warnings on all six load cases. The layouts remain excluded. |

In a separate training check, start from a clean copy of the original study and the same checksummed Rust tables. Training the three supervised and three JEPA shed networks again yielded identical parameter tensors. Replaying the 24,522 additional shortlist load cases reproduced the [recorded counts](shed-search.json). These checks address reproducibility on the same machine and these synthetic inputs. They do not establish behavior on a different structure or provide independent field validation.
