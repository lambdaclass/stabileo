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
