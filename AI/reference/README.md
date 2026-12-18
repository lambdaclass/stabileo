# Benchmark results

The reference solver was built from Stabileo revision `7d7376d644`. The neural results average seeds 0, 1 and 2. Training and evaluation used CPU PyTorch and NumPy with the [pinned versions](../requirements.txt). Different platforms or solver revisions can change the results. See the [pipeline instructions and engineering limits](../README.md).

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
