# Does predicting a structural response in latent space improve transfer?

## Protocol fixed before training

Start with a synthetic 3D frame and its unbraced linear response. Six exterior bays are available for full-height X bracing. An action selects a subset. For the downstream task, return three of the 15 equal-mass pairs to check. Each model sees only the initial frame, the initial response and the available edits at decision time.

**Primary question.** With 128 labelled buildings, does pretraining on different actions improve the chance that one of the three checked pairs is within 1% of minimum peak interstory drift on larger plans? Compare an action-conditioned graph JEPA to the same ranker trained from scratch and to direct prediction of the post-edit response. Use identical pretraining examples for the two pretrained methods. Report the extra cost of pretraining separately. A small graph network and an initial-motion rule are additional controls.

| Split | Buildings | Plan in bays | Stories | Edits per building |
|---|---:|---|---|---|
| Pretraining | 6,144 | 1×2, 2×1, 2×2 | 2–3 | Four single stacks and four triples |
| Rank training | 1,024 | Same | 2–3 | All pairs |
| Validation | 256 | Same | 2–3 | All pairs |
| Same family test | 512 | Same | 2–3 | All pairs |
| Larger plan test | 1,024 | 2×3, 3×2 | 2–3 | All pairs |
| Taller test | 512 | 1×2, 2×1, 2×2 | 4 | All pairs |

Use the first 32, 128 and 1,024 rank training buildings as nested budgets. Keep all variants of a parent frame together. The validation set is for development. Keep all three test sets closed until the models and search rules are fixed. Use three matched training seeds. Average metrics across runs, keeping runs on the same building together in 5,000 paired bootstrap resamples. Report the exact best in three, mean relative excess and the 95th percentile as secondary metrics. Intervals measure variation across test buildings with fixed fitted models.

Use the same baseline solve and three additional Rust checks per decision. The offline benchmark computes all 15 results to measure misses. Pretraining uses solved transitions without pair-ranking labels. It still has a simulation cost. The extra information from these solves can also train a directly supervised response model. A win over training from scratch alone cannot establish a JEPA advantage.

This experiment varies one family of synthetic frames under a single load pattern per building. Preserve solver warnings. A lower linear drift does not establish stability, code compliance or performance on real projects.
