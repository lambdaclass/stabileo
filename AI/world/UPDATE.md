# Can one Rust check improve the next fifteen forecasts?

Yes for average error on these synthetic frames. A simpler rule caught more of the large errors after the model chose the first move. Keep the two metrics separate.

Suppose four of eight bays have a full-height X brace. Move one stack to an empty bay. There are 16 possible swaps. For each one the [force model](README.md) predicts the signed change in compression in **every column** under two lateral load patterns and gravity alone. The starting structure has three Rust results. Check one proposed revision under the same loads for three more solves. Use the observed error to revise the other 15 forecasts. The measured swap is excluded from all scores.

## Results

The first check goes to the swap with the highest [review score](REVIEW.md). A large error means at least one column under any of the three loads has an absolute prediction error of at least 5 kN. The threshold is a reporting choice. Each table entry counts a move once, even if several columns miss.

| Update | Mean error, mixed grids | Large errors / 11,520 moves | Mean error, oblique winds | Large errors / 5,760 moves |
|---|---:|---:|---:|---:|
| Frozen prediction | 0.219 kN | 509 | 0.271 kN | 385 |
| Copy the entire error | 0.293 kN | 1,155 | 0.369 kN | 903 |
| Transfer half | 0.226 kN | 429 | 0.282 kN | 374 |
| Share by move type | 0.212 kN | **359** | 0.263 kN | **303** |
| Learned multiplier | **0.198 kN** | 419 | **0.243 kN** | 327 |

The learned update reduced mean absolute error on 733 of 768 mixed frames and 370 of 384 under oblique winds. The respective reductions were 0.0214 and 0.0270 kN. Paired 95% bootstrap intervals were 0.0194–0.0235 and 0.0237–0.0307 kN, resampling whole frames 5,000 times with trained models fixed. Mean error averages over real columns, loads and untested swaps within each frame, then over frames.

For the simple rule, multiply the measured residual at the **same column and load** by 0.468 when the swaps remove the same stack, 0.519 when they add one in the same bay and 0.257 otherwise. These least-squares coefficients come from the training frames. The neural version uses a small network to choose a signed multiplier using predictions, disagreement, geometry, shared bays and the observed residual magnitude. The original graph and force networks stay frozen.

With a seeded random first swap the learned model also reduced mean error, from 0.222 to 0.200 kN and from 0.275 to 0.247 kN. Large-error counts were 423 and 313, compared with 426 and 325 for the simple rule. Different first checks remove different swaps from the evaluation set. Compare methods within a selection policy.

## Reproduction

After running `world`, `force-study` and `force-review` in the [pipeline](../README.md), run the following from the repository root.

```sh
AI/.venv/bin/python AI/pipeline.py force-update
AI/.venv/bin/python AI/world/update_eval.py --check
```

The earlier 384 alternatives frames train the update. The earlier 384 repeat frames select checkpoints. They cannot serve as independent tests of the update. New frames 510000–510767 include one third with four stories on a 3 × 3 grid. Frames 520000–520383 all use that grid with lateral loads 20° apart and opposite gradients. The new labels required 58,752 Rust analyses, including baselines and hidden answers. Their warnings and [full metrics](../reference/world-update.json) include wrong signs and worst errors. All linear solves raised second-order warnings. The results cover equal-section synthetic revisions only. A revised forecast can still miss by more than 10 kN. Always solve the candidate independently.
