# Which three brace layouts should Rust check?

## Protocol fixed before scoring

The [first mixed search](TRANSFER.md#can-a-motion-rule-complement-the-learned-ranking) gave one suggestion each to a four-stack ranker, a single/triple ranker with a JEPA objective and an initial-motion rule. That changes two things compared with a single ranker. It adds another trained model and gives a slot to the motion rule.

Use the existing frozen weights. Generate 384 new 3×3 plans with two or three stories (IDs 199440–199823), then 168 separate four-story plans (IDs 199824–199991). Every case offers six stacks out of twelve perimeter bays. Check three distinct candidates after one starting solve. Compute all 924 edited results separately to assess misses. A hit means one of the three has peak story drift no more than 1.01 times the best available. The objective fixes the amount of bracing within each case.

**Primary contrast.** Keep the first choice from the four-stack ranker and the third from the motion rule. Replace only the second proposer, comparing rank plus JEPA with rank plus direct response. Each second model trained on exactly the same singles and triples, with identical initialization, schedule, ranking labels and solved edits. Each pair costs 110,592 training analyses, counting repeated initial solves, and 12,288 optimizer steps. This matches solver and update budgets. The JEPA teacher uses extra computation and sees stack motions beyond the corner targets of the direct model. No six-stack labels enter training.

For each slot take the highest-ranked unseen layout from its proposer. Use seeds 73, 101 and 137, averaging separate shortlists. Report individual results and a paired 95% interval for the difference on the 384 buildings using 5,000 bootstrap resamples of entire buildings, keeping all seeds together. Report four stories separately. These intervals condition on the fitted models.

Secondary comparisons use ranking alone as the second model or a second four-stack model with the next seed in cyclic order. The latter reuses the same training dataset and has lower unique data cost. Include one four-stack model alone and the motion rule alone. To test whether motion helps, replace its last pick with the first model's next unused layout for both two-model policies. Also try three independent four-stack models in cyclic seed order as a higher inference cost reference. Record exact hits, mean and tail excess drift, and paired gains and losses. Treat all secondary comparisons as exploratory.

## Results on the new frames

On two- and three-story frames, replacing direct prediction with JEPA for the second slot improved the hit rate by **4.08 percentage points** (paired 95% interval +2.26 to +5.90). On four stories it improved by **6.15 points** (+2.78 to +9.52). The same number of analyses and training steps went into each team. The JEPA teacher has richer inputs, so the test compares the two training recipes as implemented.

| Three picks in order | 384 frames | 168 four-story frames |
|---|---:|---:|
| Four-stack model, JEPA, motion | 68.84% | 46.43% |
| Four-stack model, direct response, motion | 64.76% | 40.28% |
| Four-stack model, ranking alone, motion | 59.81% | 35.52% |
| Two four-stack models, motion | 66.23% | 45.83% |
| Four-stack model, JEPA, first model again | 69.97% | 47.42% |
| Four-stack model, direct response, first model again | 66.32% | 43.25% |
| Three four-stack models | **73.52%** | **55.36%** |
| One four-stack model for all three | 57.38% | 41.07% |
| Motion alone | 36.98% | 20.83% |

The four-stack models all trained on the same small-building dataset with different initializations. The single/triple models have never ranked four or six stacks in training. The motion rule estimates the change in length of candidate diagonals from the movement of the unbraced frame.

| Frames | Seed | JEPA team hits | Direct team hits | JEPA alone hit | Direct alone hit |
|---|---:|---:|---:|---:|---:|
| 384 | 73 | 245 | 233 | 25 | 13 |
| 384 | 101 | 245 | 229 | 28 | 12 |
| 384 | 137 | 303 | 284 | 23 | 4 |
| 168 | 73 | 63 | 61 | 10 | 8 |
| 168 | 101 | 74 | 55 | 24 | 5 |
| 168 | 137 | 97 | 87 | 12 | 2 |

The last two columns count buildings where only one team hit the target. Both teams use motion as the third proposer. Its selected layout can differ because it skips duplicates.

**What to use as the next baseline.** Three independently trained four-stack models were strongest on this particular metric. They need three network evaluations and three training runs, but share one set of simulation labels. Include them in future comparisons. The JEPA team's advantage over two four-stack models plus motion was uncertain (+2.60 points, −0.35 to +5.64 on the primary group). Replacing motion with another pick from the first model gave a small, uncertain improvement.

Mean excess on the 384 frames was 1.02% for the JEPA team, 1.34% for the direct team and 0.77% for three four-stack models. The JEPA team missed by up to 14.80% and the three-model strategy by up to 6.85%. Even the latter hit the **exact** optimum in just 16.32% of trials. The 1% tolerance matters. Avoid pooling buildings with their three repeated seeds as independent observations.

## Reproduce and inspect

Run `python3 AI/pipeline.py gallery` and open `AI/runs/policy.html`. The [saved replay](reference/policy.json) includes all 552 frames, every seed's picks, their Rust drift results and an exhaustive winner. Use **Find a JEPA gain** or **Find a JEPA miss** and switch to the direct team to see what changed. The seed selector changes the replay only.

After [training the transfer models](TRANSFER.md#reproduce-the-experiment), run these from the repository root. A custom Cargo target directory requires setting `SOLVER` for the standalone scripts.

```sh
AI/.venv/bin/python AI/pipeline.py policy
AI/.venv/bin/python AI/bracing/shortlist_policy.py check --workers 4
AI/.venv/bin/python AI/bracing/transfer_loads.py --check
AI/.venv/bin/python AI/bracing/transfer_live.py --perimeter --method mixed --partner response --frame 9
AI/.venv/bin/python AI/bracing/transfer_live.py --perimeter --method ensemble --frame 9 --audit
```

The first command generates both test sets, scores them, replays all displayed selections with Rust, runs the [rotated-load test](../research/JEPA.md#what-can-we-reuse-when-a-load-changes) and rebuilds the gallery. The command uses 510,600 analyses for exhaustive scoring and 22,720 for the load study, plus replay checks. The second recomputes scores from existing weights and cached cases. The third repeats the load study with Rust. The final command uses one unique pick from each four-stack model. For the mixed strategy choose `--partner jepa`, `response`, `ranking` or `fours`. Add `--audit` to solve the remaining layouts after the winner has been selected.

All results concern synthetic linear frames, one drift objective and equal quantities of braces within each case. Every analysis reported `LIN-SECOND-ORDER-UNBOUNDED`. This experiment cannot establish stability, design compliance or material savings.
