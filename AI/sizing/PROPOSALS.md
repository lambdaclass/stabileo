# Three tries to save brace steel

A practical question for Stabileo is whether a model can suggest **three specific section changes** worth checking. The [offline gallery](../README.md#open-a-demo-without-training) shows 32 examples. Start with frame 690000. The 2,846 kg proposal increases movement. Rust selects a different 2,862 kg proposal, down from 3,152 kg. On 690001 every proposal fails and the original stays in place.

The most useful approach in these tests was to give the model a list of patterns that had worked on training frames, reserve one slot for a common pattern and let the network fill the other two. Direct prediction and JEPA gave similar results with the same settings. Use the [full reduced search](README.md) when the complete catalogue is inexpensive. The [local timing comparison](#which-search-would-we-run) measures the tradeoff on this specific generator and solver interface.

## What gets checked?

Start with four braced bays and the same 110 × 5 mm tube on every floor. Each stack can change section once, using an equal or smaller tube on its upper floors. Score the initial structure under three loads. Each proposed revision must have no greater peak interstory drift and no greater peak column compression **on each of the same three loads** and meet the [two brace screens](README.md#what-stays-fixed). Every approach retains the original when all three fail. Only the lightest passing revision counts.

A three-proposal run uses three baseline analyses and nine trial analyses. The initial studies used the best uniform placement from a separate 70-layout search. The last two groups and the interactive examples use two candidate bays in each horizontal direction in generator order, independent of solution quality. No layout optimization precedes those trials.

Every percentage below is the mean of individual savings relative to **brace mass**, including zeros. These synthetic linear comparisons leave other load patterns, local force changes, roof deflection, reactions, second-order behavior and code checks open. [The wind experiment](README.md#a-stronger-wind-test) shows how sharply savings can fall when other quantities matter.

## Three tests and a control

**1. Reuse the existing equal-section world model.** On the 339 frames with possible full-height savings under one peak drift limit, shortlist three layouts, then check all 625 section assignments on each. JEPA included an exact minimum on 248 frames and direct prediction on 255. The rigid-floor rule got 140. Ranking the 70 fixed-size layouts with the reduced physics calculation got 306. The latter has extra information already available from the reference search. [Full layout comparison](../reference/sizing-shortlist.json).

**2. Learn which two-zone size changes to propose.** On fresh frames the network scored the entire lighter catalogue. A fixed list picked greedily to maximize training-set savings by story count was a strong baseline. For the three-check comparison, the fixed list captured more mass on average. The networks sometimes found more exact optima.

| Initial test | Random | Frozen-force energy rule | Fixed | Direct | JEPA | All patterns |
|---|---:|---:|---:|---:|---:|---:|
| Familiar grids, 512 | 0.07% | 0.13% | **1.24%** | 1.05% | 1.11% | 4.38% |
| Withheld four-story 3 × 3, 256 | 0.08% | 0.43% | **3.70%** | 2.00% | 2.62% | 9.83% |

The [initial metrics](../reference/sizing-proposal.json) also report one and ten proposals. These are catalogue replays. We separately [rebuilt every top-three revision in Rust](../reference/sizing-proposal-audit.json), deduplicating overlaps between methods. The 10,585 revisions and 768 originals required 34,059 analyses. All classifications matched. The 1- and 10-check results have no separate exhaustive direct audit.

**3. Restrict the list before ranking.** Build a menu for each height using training results only. Start with the greedy three. Fill the rest by training pass count times fractional mass saving. The validation search considered up to 8, 32, 128 or 512 entries, temperatures of 0.25, 0.5, 1, 2 or 4 and 0, 1 or 2 fixed slots. For the direct model it chose 128 entries, temperature 0.5 and no fixed slot. For JEPA it chose 512 entries, temperature 1 and a fixed first slot.

Under those different settings, JEPA saved 5.78% versus 4.88% on the withheld grids in the repeat. **Swapping the settings removed most of the apparent advantage.** The table uses the same 512-pattern rule, temperature 1 and one fixed slot for both methods. In the [crossover report](../reference/sizing-portfolio.json) these columns are `direct_alt` and `jepa`. The matched comparison on the first two rows is exploratory. The last two rows use fresh frames with supplied starting bays.

| Starting bays and grid | Fixed | Direct | JEPA | All patterns | JEPA minus direct, 95% interval in percentage points |
|---|---:|---:|---:|---:|---:|
| Optimized, familiar / 512 | 1.16% | 1.90% | 1.96% | 4.52% | −0.10 to +0.21 |
| Optimized, withheld / 256 | 3.69% | 5.75% | 5.78% | 10.16% | −0.21 to +0.26 |
| Supplied, familiar / 512 | 1.23% | 2.04% | 1.87% | 6.40% | −0.34 to −0.01 |
| Supplied, withheld / 256 | 3.47% | 5.25% | 5.14% | 10.85% | −0.34 to +0.09 |

On the supplied familiar grids, the fixed list found a lighter design on 156 frames against 149 for the direct model and 139 for JEPA. When the model helped, the savings could be larger. The intervals use 5,000 paired bootstrap draws over frames with the ensembles fixed. Multiple comparisons and the exploratory selection of settings limit inference. All five shortlists per building were replayed in Rust with duplicates shared, for 45,900 analyses including the originals. All decisions agreed with the hidden catalogue.

## Model and data

- Training used 2,048 frames beginning at 630000 and validation used 256 beginning at 640000. The initial, repeat and supplied groups begin at 650000, 670000 and 690000, respectively. For each group the withheld combination starts 10,000 IDs later. The 3 × 3 four-story combination is absent from fitting. All groups share the same generator.
- [Data generation](proposal_data.py) computes hidden outcomes with the reduced method. It retains a bit mask of eligible changes and samples 128 low-penalty patterns and 64 random lighter patterns per training frame. The two subsets can overlap. Validation uses the same sampling rule to select checkpoints and the full candidate set for ranking settings. Oversampling leaves the classifier output uncalibrated. Use it only to rank changes.
- The [policy](proposal.py) encodes the original signed axial force summaries and geometry of each braced bay, combines these with proposed changes in area, reciprocal area and inertia, and pools across bays. Both models learn eligibility, drift and compression margins, the governing brace screen and the change in signed force summaries. The JEPA version also predicts an embedding of the future force summaries from an exponential moving average teacher. Embeddings are centered across changes within a frame. Future responses are training targets only.
- Seeds 11, 23 and 47 train for 32 epochs per method with validation-based checkpoint selection. We average logits and rank by mass saving times the temperature-scaled sigmoid. The offline command uses matched settings. Direct supervision is its default.
- The [live runner](propose.py) only needs the portable model pack, the Python environment and the standard Rust solver. It freezes all candidate IDs before checking their results. Output includes second-order warnings. A no-change decision means none of these three worked, leaving the rest of the catalogue unresolved.

## Which search would we run?

For these small regular frames, **run the full catalogue** when a fraction of a second is available. Under a tighter latency budget, try the reduced physics calculation on the 512 training patterns. For a workflow capped at three separate revisions, the hybrid list offers a practical alternative. No setting changes the need to review the rest of the design.

The [timing study](../reference/sizing-timing.json) uses 96 fresh supplied layouts starting at 720000, with 32 withheld grid combinations. Every request starts with the same bays and three loads. A single worker ran the five methods in shuffled order on each frame, with one prior warm-up per method. Timings include model construction for the synthetic frame, scoring, solver subprocesses and independent Rust checks. Packages and model weights were already loaded. These local figures exclude training, initial compilation and browser rendering.

| Method | Median request | 90th percentile | Lighter / 96 | Mean brace mass saved |
|---|---:|---:|---:|---:|
| Fixed three | 86 ms | 133 ms | 34 | 1.60% |
| One common + two direct | 88 ms | 134 ms | 37 | 2.77% |
| One common + two JEPA | 87 ms | 134 ms | 36 | 2.89% |
| Reduced physics on 512 patterns plus original | 104 ms | 180 ms | 63 | 4.85% |
| Reduced physics on all allowed patterns | 216 ms | 318 ms | 74 | 6.97% |

Each three-trial method calls the standard Rust executable 12 times. Each physics search prepares an influence table, then independently solves the original and any lighter winning design. The computations and solver budgets differ. A change to the subprocess interface, hardware or catalogue could change this comparison substantially. The timing sample supports a local engineering decision only.

## Reproduce or try a new building

From the repository root, generate the data and train the policies, or use a previously produced trusted `portable.pt` with `--pack`. Training and evaluation are CPU-heavy. The full experiment stores about 300 MiB under ignored run directories. The default uses two data workers, single-threaded neural training and no GPU.

```sh
OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 AI/.venv/bin/python AI/pipeline.py sizing-proposals
AI/.venv/bin/python AI/sizing/propose.py --frame 690000 --method jepa
AI/.venv/bin/python AI/sizing/propose.py --frame 710000 --tall --wind 45 30 --export /tmp/stabileo-trial
AI/.venv/bin/python AI/sizing/propose.py --frame 710001 --bays ABEH --method fixed
AI/.venv/bin/python AI/sizing/propose.py --frame 690000 --method menu
AI/.venv/bin/python AI/sizing/propose.py --frame 690000 --method exhaustive
OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 RAYON_NUM_THREADS=1 AI/.venv/bin/python AI/sizing/timing.py
```

The last three commands also require the Rust sizing helper built by the pipeline. The exhaustive method runs without a model pack. The other choices read the local pack by default. The timing script uses the default pack at `AI/runs/sizing/proposal/portable.pt`. With a custom Cargo target directory, set `SIZING_SOLVER` and `SOLVER` before running individual scripts.

The frame ID generates the geometry and wind gradients. `--wind` sets the first wind azimuth in degrees and the roof resultant in kN for all three winds. The other directions are offset by 90° and 225°. `--bays` names four candidate stacks A–H. Use a new export directory. It receives a report and three complete solver inputs for the retained design. The `sizing` and `sizing-shortlist` tasks reproduce the first comparison after training the [world model](../world/README.md).
