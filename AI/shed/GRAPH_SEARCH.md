# Can a model trained on small trusses find a weakness in a larger one?

**A graph network trained on 8- and 10-panel trusses found a three-way interaction on 30 of 32 new 16-panel layouts.** It had two proposals per layout. The Rust solver checked both proposals and their controls. The model recovered 85.4% of the widest interaction range on average, counting both misses as zero.

The [earlier study](INTERACTIONS.md) used four end diagonals. Here every candidate removes an interior diagonal. The [generator](graph_cases.py) also changes truss spacing, span, depth, web pattern, lower bracing stations, uplift direction, the roof line receiving the side load and bearing stiffness.

## A 42 m example

The first 16-panel test is a pair of 42.19 m trusses spaced 6.46 m apart. The model proposed removing the diagonal between nodes 6 and 42, softening bearing 1 and applying a side load in the negative y direction. The [saved replay](../reference/shed-graph-example.json) includes the two proposals and the result of scaling each load vector by 0.70687, the midpoint of the wider interaction range.

| State | Neither change | Side load | Soft bearing | Both changes |
|---|---:|---:|---:|---:|
| All braces present | 1.0751 | 1.0570 | 1.0520 | 1.0100 |
| Diagonal 6–42 absent | 1.0548 | 1.0386 | 1.0308 | **0.9901** |

The numbers are first positive linearized buckling multipliers on the original mesh. The finer mesh gave the same threshold decisions. The combination alone fell below 1 at this scale.

From the repository root, with the [AI dependencies](../requirements.txt) and the release `solve_json` executable, replay the saved proposals without training.

```sh
AI/.venv/bin/python AI/shed/graph_replay.py --example
```

Set `SOLVER` if the binary lives outside `target/release/examples/`. The command recomputes the interval and exports eight original-mesh Rust inputs under `AI/runs/shed/graph-shed/replay/`. Run any of them with `solve_json --3d <path>`.

## What the model ranks

A fixed load can obscure an interaction. We added an interval objective after inspecting the training cases. Each interval covers the common load scales for which a three-way change crosses the cutoff while every simpler control clears it. The scale multiplies the entire nodal load vector, **including self-weight**. This is a mathematical sensitivity test. It does not represent a calibrated wind load or a design check.

- For each layout pick two interior X bays before solving. Test both diagonals in each bay, each of four bearings and both side-load signs. Including absent changes gives 75 cases, of which 32 contain all three changes.
- Start with the intact result and ten single changes. For each of two proposed triples, solve the triple and its three pairs. Reuse any shared pair. The shortlist costs at most 19 cases including the starting screen.
- Let L be the larger of the two mesh multipliers for the triple. Let H be the smallest multiplier across both meshes for the three pairs and all 11 starting cases. The interval is [L, H) when H exceeds L. Its relative width is H/L − 1, or zero for an empty interval.
- Divide the better proposed width by the widest width among all 32 triples on that layout. Average those fractions across layouts. Exhaustive evaluation found a positive width for every held-out layout. The metric measures recovered width, not a probability of finding a real defect.

## What generalized

The table shows mean width recovered from two proposals. Each cell gives the original ranking followed by the ranking with mirrored second choices skipped. Each column covers 32 layouts.

| Method | 12 panels | 14 panels | 16 panels |
|---|---:|---:|---:|
| Add single-edit log margins | 38.0 → 38.0% | 36.8 → 36.8% | 47.4 → 47.4% |
| Mean by member and bearing role | 31.3 → 49.3% | 22.7 → 36.1% | 26.3 → 43.6% |
| Five nearest contexts | 31.5 → 37.4% | 38.8 → 48.6% | 23.0 → 34.5% |
| Joint features without neighbor messages | 53.5 → 74.2% | 57.7 → 69.2% | 47.8 → 62.5% |
| **Supervised graph network** | **83.4 → 91.4%** | **79.7 → 84.7%** | **76.2 → 85.4%** |
| Graph network with JEPA | 45.4 → 60.3% | 35.0 → 41.7% | 43.0 → 55.3% |
| JEPA with mismatched future modes | 45.4 → 59.8% | 35.3 → 41.6% | 43.0 → 51.7% |

The graph network used its second proposal on a transverse reflection of its first in 48 of the initial 64 layouts. We then skipped that counterpart, which switches the diagonal and bearing across the trusses and reverses the force sign. The loaded roof line stays in place, so these are similar hypotheses with potentially different responses. We evaluated this rule on the 12- and 14-panel data that suggested it, then froze the weights and rule before generating 32 additional 16-panel layouts. **Only the last column is an independent test of that rule.**

The [fresh Rust replay](graph_replay.py) matched the stored graph rankings on all 96 larger layouts. It evaluated 1,769 of 7,200 cases for the two-proposal search. Each case included two Rust buckling solves, a static solve and an independent dense check. For the 93 nonempty results we then scaled the loads to the midpoint and ran all eight subsets on two meshes, another 1,488 Rust buckling solves. Three searches missed intervals that exhaustive analysis found.

**The fixed-cutoff task remains difficult.** At the original cutoff derived from the weakest single case and a 0.4–2.5% margin, only ten of the 16-panel layouts had a confirmed interaction. With eight additional checks, the graph classifier found five and the JEPA variant found two. A wide interval can lie far from a particular design load. Keep these objectives separate.

## Training and limits

The [network](graph_rank.py) uses the proposed connectivity with the missing edge removed. It sees coordinates, joint roles, original degree, normalized lateral mode magnitudes from the intact and three relevant single changes, four log margins, and geometry and load features. Two rounds of neighbor averaging and learned updates feed a readout at the brace endpoints and bearing plus a graph average. The control without messages keeps the same features and replaces the neighbor average with each joint's own state.

Each method trains for 60 epochs on 80 layouts with five seeds. Both heads predict relative interval width and a fixed-cutoff score. JEPA adds an embedding target from an exponential moving average encoder given the combined mode. The negative control cyclically shifts future modes among proposals for the same structure during training. Its similar performance means this version supplies little evidence for the value of a correctly paired latent target. The [reference report](../reference/shed-graph.json) includes individual seed results, original rankings, fixed-cutoff results and random baselines.

The benchmark covers 13,200 cases across 176 synthetic layouts. The independent check shares the same idealized linear mechanics. Rust reports `BU-ACCURACY` and `LIN-SECOND-ORDER-UNBOUNDED`. We retain the [fixed-anchor representation](RESTRAINTS.md) for the soft bearing. Mesh disagreement disqualifies a fixed-cutoff confirmation and narrows the interval. Connection behavior, nonlinear response, fabrication and code compliance remain open. All results are research only.

## Reproduce the full experiment

```sh
AI/.venv/bin/python AI/pipeline.py shed-graph --shed-workers 4
AI/.venv/bin/python AI/shed/graph_replay.py --method graph --all --workers 4
```

The first command generates the cases, trains all 20 networks, scores the shortlists and runs regression tests. It writes under `AI/runs/shed/graph-shed/`. The second command uses fresh Rust calls without reading the stored outcome tables. Use `--allow-mirror` to keep the original ranking. For a single case, replace `--all` with `--cohort holdout --index 0`.
