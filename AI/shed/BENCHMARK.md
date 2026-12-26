# Which three shed layouts should the solver check?

The [benchmark](learning_benchmark.py) compares eight rankings on the planar
part of [Dataset v1](LEARNING.md). Each shortlist spends exactly three of 15
candidate checks per brief. A check reveals both load cases, including all
member failures. The primary outcome is finding a lightest passing candidate
within the catalogue. The secondary outcome is finding any passing candidate.
Count briefs with no feasible choice separately. The budget measures simulated
verification calls using cached labels. It excludes training and ranking cost.

## Fixed protocol

Train once per method and seed on 64 briefs (960 candidates). Use the final
checkpoint without validation selection. Report validation, ordinary test and
long-span test separately, each containing 16 briefs. Keep the single spatial
reference brief out of this planar benchmark. The held-out spans of 33–37 m
exceed the 24–32 m range in training. Candidate web and tube choices recur
across splits, so this tests new briefs within a fixed catalogue.

- **Mass** ranks by steel volume times density.
- **Beam** estimates reactions from the applied vertical forces including
  self-weight. At each panel midpoint it approximates chord force by moment
  divided by depth. Diagonals share the panel shear equally, projected along
  their axes. It checks the peak estimated stress and compressive utilization.
  This approximation omits vertical web demand, chord slope effects and
  displacement. It uses no stiffness solve.
- **Direct** and **JEPA** share a two-layer graph encoder with 32 channels.
  Members exchange messages with other members sharing a joint. Inputs include
  geometry, load, section and beam features. Mean and maximum pooling feed a
  common supervised head for log peak utilization under each load. The target
  is the maximum of stress / 160 MPa, movement / 45 mm and axial utilization.
- **Direct** also predicts each member's signed axial utilization under both
  loads. Repeat the two targets across the 32 predictor outputs to match
  model sizes. **JEPA** instead predicts the normalized member embeddings of
  a moving-average encoder given the same graph with those two responses
  repeated and added to the initial hidden state. Only the teacher sees
  responses. Its weights move 2% toward the student after each update.
  This tests a JEPA auxiliary objective alongside supervised learning.

Both networks use AdamW at 0.003 for 40 epochs, batches of 64 and mean squared
error with auxiliary weight 0.1. Seeds 11, 23 and 47 pair initializations and
batch order. Each seed gets its own three checks. No ensemble or best-seed
selection is used. Rank by predicted excess above unit utilization, then mass,
then candidate key. All orders are written before evaluation targets are read.

## Reproduce and inspect

Use the CPU build of PyTorch 2.15.0 and NumPy 2.5.5 from the AI environment.
Run the first command only if the Dataset v1 directory is absent. The last
command independently recounts the saved orders using Python's standard
library and the local dataset. It does not train a model.

```sh
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1
python3 AI/shed/learning_data.py
python3 AI/shed/test_learning_benchmark.py
python3 AI/shed/learning_benchmark.py
python3 AI/shed/learning_replay.py
```

The training command writes orders and counts under
`AI/runs/shed/learning-benchmark/`. Use `--root` for a different dataset
directory or `--out` to keep a run separately. The [summary](../reference/shed-benchmark.json)
includes hashes of the dataset manifest and uncompressed
[orders](../reference/shed-benchmark-orders.json.gz). The orders contain
every candidate key in rank order for each brief, method and seed.

## Results

Each cell shows **minimum found / any pass found**. Columns give the number
of briefs with at least one feasible candidate. All runs use 48 checks per
split, including the four long briefs where all 15 candidates failed.

| Ranker | Validation (16) | Test (16) | Long (12 feasible of 16) |
|---|---:|---:|---:|
| Mass | 6 / 6 | 12 / 12 | 4 / 4 |
| Beam | 12 / 12 | 13 / 14 | 6 / 9 |
| Direct 11 | 13 / 16 | 15 / 16 | 10 / 11 |
| Direct 23 | 13 / 16 | 14 / 16 | 10 / 11 |
| Direct 47 | 12 / 16 | 14 / 16 | 9 / 11 |
| JEPA 11 | 14 / 16 | 15 / 16 | 10 / 11 |
| JEPA 23 | 13 / 16 | 14 / 16 | 10 / 11 |
| JEPA 47 | 13 / 16 | 15 / 16 | 8 / 11 |

Across the two held-out splits each graph method found the minimum on 72 of
84 feasible brief–seed pairs and a passing choice on 81 of 84. Beam found
19 minima and 23 passes in 28 feasible briefs. Mass found 16 of each.
Including the infeasible briefs gives 72/96 minima for each graph method,
19/32 for beam and 16/32 for mass.

On matched feasible pairs the two networks both hit the minimum 70 times,
both missed 10 times and each won twice. JEPA gained one net hit on test
and lost one on long spans. The three seeds reuse the same 28 feasible
briefs. This small experiment supports keeping direct supervision as the
baseline. It provides no evidence of an overall advantage for this JEPA
objective. It leaves transfer to new topologies and larger budgets open.
