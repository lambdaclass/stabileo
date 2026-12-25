# Which combination should Rust check next?

**The frequency table found all 33 confirmed interactions on the fresh test set.** With the same budget, JEPA found 32 and direct prediction found 31. Each count is the number of layout tests where a search found at least one qualifying combination. Keep the frequency table as a baseline for future training.

### Results with eight extra checks

| Ranking | Unseen spans | Unseen spans and layout | Frozen models on new spans and depths |
|---|---:|---:|---:|
| Layouts with a confirmed interaction | 29 / 60 | 29 / 60 | 33 / 60 |
| Random order, mean | 10.03 | 10.03 | 13.18 |
| Single-edit margins | 22 | 22 | 26 |
| Five nearest neighbors | 28 | 19 | 27 |
| Training frequency | 28 | 25 | **33** |
| Direct supervision | 28 | 23 | 31 |
| Direct supervision with JEPA | 28 | **27** | 32 |

The first two columns use the same test cases. The second column retrains while excluding the tested layout from all training spans. Each of three folds trains on the other two layouts and tests on the omitted layout at unseen spans. The layout identity features are zeroed. The frequency table then uses uplift direction alone to rank the possible actions. Both the table and the networks learn from the same training simulations.

The last column repeats that harder test on 20 fresh geometries with the 30 saved transfer networks frozen. The five additional spans range from 21.5 to 37.5 m. All four depths are new. We chose this second cohort after seeing the first results and kept the eight-check budget. All three layouts still share the same basic truss and the same four end-diagonal roles. Similar actions can recur, which makes historical frequencies useful.

**The outcome depends on the budget.** With four extra checks on the fresh cases, direct prediction found 23, frequency found 20 and JEPA found 18. With sixteen, all three found all 33. At eight checks, individual JEPA seeds ranged from 25 to 33 on the fresh cases. The table above uses all five seeds for each neural ensemble. This evidence does not establish a consistent advantage for the JEPA loss.

There were 18,000 distinct cases across 80 geometries. The 29 positive layout tests in the first set came from 13 geometries. The 33 in the second came from 12. Two first-set pair controls changed sides of the cutoff on refinement and were treated as unresolved. No second-set classification changed. The live JEPA replay on the first column matched all 60 offline query sequences at eight extra checks, including the cases without a hit.

**One miss illustrates the cost of checking the explanation.** On the 26 m span, 2.8 m deep redesign, the first-column JEPA ranking proposed the right combination on its third try. The earlier proposals used six checks including pair controls. Two remaining checks could not verify the new proposal and all its pairs. It took ten extra checks in total. Replay it with `--index 14 --budget 10`.

**Live cost.** The frequency replay matched all 60 offline query sequences in the replication set. It checked 1,035 of 4,500 cases, including the initial screens and pair controls. That took 2,070 Rust buckling solves across two meshes, 77% fewer than checking every case. The target is one discovery per positive layout. The saved work leaves many combinations untested and cannot certify absence of an interaction.

## What counts as a discovery?

The [30 m study](RESTRAINTS.md) exposed a three-way interaction. A missing diagonal, a softer bearing and a transverse load together put the first buckling multiplier below the study cutoff. Every subset stayed above it. Here the goal is to find **one such combination per layout** with as few checks as possible.

For each geometry, test the original layout, the add-only X and the rearranged bracing. Each layout has 75 cases from five brace states (intact or one of four end diagonals missing), five bearing states (fixed or one of four softened) and three side loads (zero and both signs). Each search starts with 11 shared cases covering the intact layout and every single change. There are 32 three-way candidates and 32 pair controls.

1. Rank the 32 candidates from the initial 11 cases. Query one candidate at a time.
2. If both meshes put it at or below the cutoff, check the three pairs in order, first brace and bearing, then brace and force, then bearing and force. Stop testing that candidate as soon as a pair fails to clear the cutoff. Reuse earlier results.
3. Confirm a discovery only when every proper subset clears the cutoff on both meshes. A disagreement cannot support a discovery. A search that runs out of checks returns no confirmed result.

Four extra checks are the theoretical minimum. Eight extra checks allow up to 19 cases including the initial screen, or 38 Rust buckling solves across two meshes. The exhaustive reference needs 75 cases or 150 such solves. A limited search can miss interactions. Training, dataset generation and independent audits cost additional solves outside this search budget.

## How the experiment works

The [generator](interaction_data.py) changes span, depth, uplift direction, side force and bearing stiffness. The first cohort has 60 geometries at 15 spans and four depths, with three layouts each. Training uses 40 geometries. All layouts at spans 22, 26, 31, 34 and 37 m stay together in the test set. The 30 m example that motivated the study is excluded. Test layouts sharing a geometry are correlated.

**The cutoff is different for each layout.** Divide the smallest multiplier from the 11 initial cases by one plus a sampled margin of 0.5–3.5%. This intentionally concentrates the experiment near a threshold. It is a relative sensitivity study. The counts do not estimate collapse rates or establish compliance. No design is eligible for engineering use.

Each case uses the [fixed-anchor representation](RESTRAINTS.md#two-spring-representations-and-an-independent-check). The offline audit checks preload equilibrium, displacements and the first multiplier against independent dense assembly, then doubles chord subdivisions. The solver warnings `BU-ACCURACY` and `LIN-SECOND-ORDER-UNBOUNDED` remain. The shared direct-spring reporting issue is still open.

### Training and controls

The [rankers](interaction_train.py) receive the four relevant baseline and single-edit states, each with a log margin and 22 normalized absolute lateral buckling-mode components. The action features encode geometry, loading, restraint, brace and bearing positions. Orient positions toward the heavy uplift end. The direct network learns the four combined margins, the three-way mode shape and a classification score. Both networks use coarse-mesh training targets. Verification uses both meshes.

The JEPA variant also predicts an embedding of the three-way state using an exponential moving average of the encoder as the target. Only training uses the target state. Each method averages classifier logits from five seeds trained for 100 epochs each. These are small action-conditioned networks. The experiment does not test graph pretraining.

The single-edit rule adds the individual log-margin changes to the intact margin. Nearest neighbors average the signed interaction margin of the five closest training candidates. The frequency table orders actions by training hit rate for a given layout and uplift direction. Random results average 100 permutations per layout. All methods use the same [query and control accounting](interaction_search.py).

## Replay without training

A [small table](../reference/shed-frequency.json) stores training counts for each of the 32 combinations. The transfer rows exclude the named layout from the counts. The following runs a fresh second-cohort search with Python, NumPy and the built Rust solver. It requires neither PyTorch nor any generated results.

```sh
python3 AI/shed/interaction_replay.py --study replication --method frequency --index 7 --budget 8
```

Set `SOLVER` to the built `solve_json` path if it is outside `target/release/examples/`. The example found a crossing with diagonal 1–27 missing, bearing 23 softened and a −60 kN side load. Replace `--index 7` with `--all` to replay all 60 layout tests. The 11 starting cases set the cutoff and verify individual changes. The frequency ranking itself uses only the precomputed counts for the specified layout exclusion and uplift direction.

## Reproduce

With the [AI dependencies](../requirements.txt) and Cargo, run from the repository root. The full command generates and audits both cohorts, trains the models and runs the tests. It uses four workers by default.

```sh
AI/.venv/bin/python AI/pipeline.py shed-interactions --shed-workers 4
```

Reports, per-seed weights, scores and query traces stay under `AI/runs/shed/interactions/`. Compare `summary.json` with the [saved results](../reference/shed-interactions.json). For direct and JEPA runs, the [live replay](interaction_replay.py) loads the trained weights and requests fresh Rust solutions on demand without reading the saved case groups. It reports elapsed time including model loading and the case ledger counts. With a custom Cargo target directory set `SOLVER` to the executable.

```sh
AI/.venv/bin/python AI/shed/interaction_replay.py --index 2 --method jepa --budget 8
AI/.venv/bin/python AI/shed/interaction_replay.py --study replication --method direct --all
```

The first command saves a single record with raw factors. The second runs all 60 layout tests on the replication set. In each action tuple, the first number indexes the removed bar in `diagonals()`, the second identifies the soft bearing and the third gives the side-load sign. Zero means the corresponding change is absent.
