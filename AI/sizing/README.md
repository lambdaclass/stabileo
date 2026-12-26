# Which changes actually save brace steel?

Try **How light can the braces go?** in the [offline gallery](../README.md#open-a-demo-without-training). On frame 600006, matching the worst of three loads saves 26.9% of the brace mass. Turn the wind and the new peak rises 8.7%. Choose **Split + wind sweep**. The saving falls to 2.7%, the sampled wind peak falls 1.2%, and the original three movement and peak column compression limits still hold. The slider shows why any single angle can tell a different story.

These are **brace masses on synthetic frames**. The results say nothing about total building steel, concrete, cost, compliance or construction readiness. The search uses a reduced linear calculation and checks selected designs independently in Rust. The [learned shortlisting experiment](PROPOSALS.md) asks where a network helps.

## What stays fixed?

The frame generator, steel modulus, fixed bases, one weaker column line and five load patterns are shared with the [world model](../world/README.md). There are two to four stories, eight possible perimeter bays and four complete vertical stacks of X braces. The original layout minimizes the worst of three interstory drift ratios among the screened four-bay placements of 110 × 5 mm tubes. Its 70-way selection is common setup.

Each floor receives 30 kN downward per joint, plus the actual weight of the selected braces split between their endpoints. Horizontal force increases linearly with story number. Three wind directions differ by 90° and 225° from the first. Roof resultants vary between 15 and 40 kN with two independent spatial gradients in [−1.5, 1.5]. Each case's drift is the largest norm of horizontal movement between successive floors at any column line, divided by story height. Peak compression is the largest compression in any column for that case. The demo multiplies drift by story height to show mm.

The ideal hollow square sections have outer width × wall in mm of 70 × 4, 90 × 4, 110 × 5, 130 × 6 and 160 × 6. They use sharp-corner area and inertia, steel density 7,850 kg/m³ and gravity 9.80665 m/s². The research screens are axial stress ≤120 MPa and compression ≤0.5 times the ideal pin-ended Euler load along the entire diagonal. These are experimental cutoffs. The linear truss bars carry tension and compression. There is no modeled joint at the diagonal crossing.

## The same frame can have different winners

Frames 600000–600383 include 256 familiar grids and 128 four-story 3 × 3 grids. Every frame had an eligible original. The full-height search chooses four of eight bays and independently sizes each stack, or 70 × 625 = 43,750 candidates per frame. A tie in mass is broken by peak drift, then enumeration order. A design can always stay unchanged when the original passes the selected screens. Averages include zeros.

| Full-height constraint | Frames with savings / 384 | Mean brace mass saved |
|---|---:|---:|
| One size for all stacks, match worst drift | 0 | 0.00% |
| Keep the original bays, match worst drift | 333 | 12.24% |
| Allow different bays, match worst drift | 339 | 13.12% |
| Also bound the uniform wind peak and brace demands | 102 | 2.86% |
| Match drift separately for each original load | 97 | 1.39% |
| Match drift and peak column compression separately for each load | 8 | 0.10% |

The 13.12% row corresponds to 363 kg on average. **324 frames got worse under at least one original load** and 299 had a higher peak when the wind turned. On 90 frames a uniform wind exceeded a brace screen. [Detailed full-height results](../reference/sizing-metrics.json) include warnings, tolerances and the two grid groups.

### Moving the size change up the building

Keep the original bays fixed. Allow one size below and an equal or smaller size above the halfway floor, rounding the lower zone up. The search covers 15⁴ = 50,625 assignments, removing designs heavier than the original before solving. Depending on story count, 11,756 or 18,643 remain, including the original. The [first study](../reference/sizing-taper.json) and [independent repeat](../reference/sizing-confirmation.json) use different seeds. The repeat uses frames 610000–610383 and the same 2:1 grid mix.

| Fixed bays, constraints on each load | First 384, lighter | Mean saved | Next 384, lighter | Mean saved |
|---|---:|---:|---:|---:|
| Constant sections, drift and peak compression | 3 | 0.02% | 1 | 0.01% |
| Two zones, drift | 310 | 6.44% | 333 | 6.57% |
| Two zones, drift and peak compression | 296 | 5.94% | 304 | 5.83% |
| Two zones, both limits plus uniform wind sweep | 199 | 2.56% | 186 | 2.28% |

On the repeat, the last row increased maximum roof movement on 135 frames and peak absolute vertical support reaction on 113. Three new uneven wind patterns gave a higher peak drift on 55, including 28 with over 1% increase. These extra outcomes were hidden during selection.

### A stronger wind test

For a given wind pattern, horizontal story movement is `g + M w`. Here `g` includes gravity and brace weight, `M` has two columns for independent 40 kN lateral patterns with gravity subtracted, and `w` lies in the unit disk. A conservative upper bound is `||g|| + σmax(M)`. For a scalar response, use the exact extrema `g ± ||M||`. A changed design's movement bound must fit under the original's peak sampled every 0.5°, a lower bound on the actual maximum. An unchanged design matches itself. This sufficient test can reject viable revisions. It constrains the overall maximum, allowing increases at individual directions.

[The extended test](../reference/sizing-robust.json) uses 384 additional frames, 620000–620383. At fixed azimuth the response is affine in the two spatial gradients. Norms, absolute values and maxima are convex, so the four corners of the gradient rectangle suffice for the maximum. The new test compares the four global maxima of drift, compression, roof movement and absolute vertical reaction across that entire wind family. It also checks roof movement and vertical reaction separately on each original load. The listed allowance applies to these six types of checks. Each original load's drift and column compression limits and all brace screens stay fixed.

| Additional allowance | Frames lighter / 384 | Mean saved | Higher peak in a separate three-wind sample |
|---|---:|---:|---:|
| 0% | 4 | 0.018% | 0 |
| 1% | 144 | 1.21% | 44 |
| 3% | 268 | 3.48% | 124 |

The allowances are sensitivities. They require an explicit design brief before use. Matching global maxima gives no guarantee about a particular subset of winds. All 384 originals passed the wind screens. Additional independent Rust samples at the edge and inside the box stayed within the computed bounds.

## How the search works

[The Rust helper](src/main.rs) prepares the unbraced stiffness matrix once and solves multiple right-hand sides. These include applied loads, unit weight patterns and unit axial force pairs at possible brace locations. For base stiffness `K`, first-order extension operator `B`, free response `u₀` including brace weight and active bar tension `N`, [the reduced calculation](influence.py) solves

```text
(diag(L / EA) + B K⁻¹ Bᵀ) N = B u₀
u = u₀ − K⁻¹ Bᵀ N
```

All inverses denote linear solves. The same superposition recovers column forces and reactions. Tables are valid only for that unbraced model, geometry, supports, material, load basis and possible bars. Contributions from the added bars are linear, axial and pin-ended. Rebuild for other frames. No prediction is used to accept a candidate.

- The full-height study evaluated 16,800,000 designs. The 384 base factorizations supplied 25,232 right-hand sides. Independent Rust models checked 982 distinct finalists across six cases each. Maximum absolute differences were 2.7 × 10⁻¹⁵ m in translations and 3.2 × 10⁻¹¹ kN in axial forces. The largest reaction difference across force and moment components was below 4 × 10⁻¹¹ in native units.
- [The exhaustive audit](../reference/sizing-audit.json) rebuilds all 2,240 designs on two other frames using two sizes across 70 layouts, or 13,440 direct analyses. It computes drift, weight and brace screens again from raw responses.
- [The P-Delta audit](../reference/sizing-second-order.json) reanalyzes the full-height finalists under the original three loads. Six peak-only comparisons changed from meeting to exceeding the original peak. The largest excess was 0.00984%. All passed the engine's iteration, stability and equation residual checks. **2,941 of 2,946** raised a displaced-geometry balance diagnostic. The later two-zone repeat raised it in **2,521 of 2,523** runs. Only movement is compared. No second-order reaction claims follow.

Every linear solve raised `LIN-SECOND-ORDER-UNBOUNDED`. Warnings are retained. The models omit imperfections, connections, full member and stability checks, code combinations and fabrication costs. The P-Delta replay cannot resolve those limitations.

## Reproduce

Run from the repository root with the [AI Python environment](../README.md). Only the gallery can run with the Python standard library alone. The sizing pipeline builds the local Rust helper and standard `solve_json` example. Override their paths with `SIZING_SOLVER` and `SOLVER` if needed. Use one BLAS thread per worker.

```sh
python3 -IS AI/pipeline.py gallery
OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 AI/.venv/bin/python AI/pipeline.py sizing
AI/.venv/bin/python AI/sizing/test_sizing.py --live --exhaustive
AI/.venv/bin/python AI/sizing/demo.py --frame 600006 --method combined --case 1 > /tmp/frame.json
target/release/examples/solve_json --3d < /tmp/frame.json
```

The last two commands export a full synthetic Rust input for the chosen design and solve it separately. Use `--angle 85` instead of `--case 1` for the uniform test wind. The results live under `AI/runs/sizing`. The gallery uses [saved data](../reference/sizing.json) when local results are absent. It replays checked alternatives without running a solver in the browser.
