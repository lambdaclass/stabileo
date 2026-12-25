# Which brace moves should Rust check first?

A force prediction can help an engineer spot a column that may take more compression after a brace moves. This study asks a separate question. Can we anticipate a large **prediction error** and move that design to the front of the review queue?

## Try it

Run `python3 AI/pipeline.py gallery` and open `AI/runs/priority.html`. The gallery uses [saved decisions](../reference/priority.json) and needs no training. Leave the average at three moves per building. Choose **Equal per building** and click **Largest miss**. Now switch to **One each, then by score**. The total review budget stays fixed. The green moves change.

The orange column shows the worst error for the selected move after revealing Rust results. The numbers on the buttons are errors in the **change** in compression. The model may predict the wrong sign. Every value comes from a synthetic linear frame. A large error means at least 5 kN at any column under any of the three loads. This is an experimental threshold with no design or safety significance.

## What held up on a repeat test?

Each frame starts with four of eight bays braced. Removing one stack and adding one elsewhere gives 16 moves. One check covers a move under all three loads, using a shared starting layout. Rust solved every layout for scoring. The budget experiment replays which results would have been available first.

After seeing errors cluster by building in the initial group, we compared different ways to spend 1,152 checks. Then we repeated the comparison on 384 new buildings with the scoring and allocation rules held fixed. Each group has 6,144 moves.

| How checks are allocated | Large errors caught initially, of 314 | Caught on repeat, of 400 | Buildings checked on repeat, of 384 | Largest unchecked error on repeat |
| --- | ---: | ---: | ---: | ---: |
| Three highest scores per building | 104 | 116 | 384 | 15.01 kN |
| Highest scores across the whole batch | 294 | 366 | 144 | 8.43 kN |
| One per building, then highest scores across the batch | 285 | 345 | 384 | 8.43 kN |
| One per building, then check flagged buildings first | 283 | 341 | 384 | 8.20 kN |

The last rule moves a building forward once a **checked** move has a confirmed error of at least 5 kN. It then chooses the highest remaining score among the flagged buildings. If none have moves left, it uses the highest remaining score anywhere. Only this rule observes any Rust results during selection.

**When every building needs an initial review**, reserving one check per building found 345 of 400 large errors on repeat. It caught at least one on 70 of 82 affected buildings and all of them on 48. It missed 55 large errors, including one move with a wrong direction on a change of at least 5 kN. The unrestricted queue caught more errors but left 240 buildings unchecked. These are batch review strategies. An engineer working on a single frame with three checks cannot borrow checks from other frames.

For a single building the best strategy is less clear. In the initial group, three combined-score choices per building found 104 large errors against 101 for simply taking the largest gap between the direct decoder and the correction. The paired 95% bootstrap interval for the difference in capture rates was −2.59 to +4.41 percentage points, resampling buildings. Always inspect the actual solver results before making a decision.

## Why the earlier screening result looked better

The first audit allowed a single brace move per building. A separate calibration set determined an alert threshold before we opened audit labels. Out of 1,536 fresh buildings, 80 had a large error. The threshold flagged 282 buildings, catching 75 large errors and missing five. The largest unchecked error was 7.07 kN. A fixed budget of 308 reviews also caught 75. At that same budget, ranking by the largest predicted change alone caught 42, and ranking by disagreement between two methods caught 73.

The same alert threshold was less reliable on 384 separate four-story frames selected to admit paired moves on the same facade. It caught 35 of 38 large errors when moving a brace next to the reduced column and 17 of 25 for the control destinations. The two arms share buildings. They are reported separately. Good results across diverse buildings do not imply the same performance when comparing similar layouts of a single building.

## Method and reproduction

After the [force study](README.md#does-training-on-signed-forces-help), use the following commands. The first generates the new labels, runs live spot checks and rebuilds the replay. The second recomputes every decision offline from the saved models and labels.

```sh
AI/.venv/bin/python AI/pipeline.py force-review
AI/.venv/bin/python AI/world/force_review.py --check
```

- **Predictions.** All movement and force models stay frozen. The signals include the range across three trained correction models, the gap between the direct decoder and correction, the size of the correction, predicted changes, support reaction disagreement, gravity responses and geometry. The score uses no solved response from the frame under review.
- **Fit.** The previous force study’s 384 familiar and 192 tall evaluation frames now serve as fitting data only. Standardize log-transformed signals, fit ridge regression with penalty 10 to the log of the maximum absolute column error plus 0.05 kN, and exponentiate. The response unit is a whole move, including moderate wind plus gravity, strong uneven wind plus gravity, and gravity alone.
- **Calibration.** On 576 independent frames, take the 549th smallest ratio of observed maximum error to score, with ranks starting at one. Multiply a new score by that ratio and flag it at 5 kN or above. The resulting estimate covered 1,475 of 1,536 observed errors in the first audit. It targets 95% coverage across comparable examples, with no per-design guarantee. The fixed-budget rankings use only the score.
- **Evaluation.** The [report](../reference/world-review.json) includes dataset hashes, solver warnings, counts, missed signs, fixed budgets and both allocation experiments. The audit, alternatives and repeat groups each have one third four-story 3 × 3 frames. The challenge group uses disjoint sampling blocks, keeping the first eligible geometry in each. Every split's scores are fixed before loading its Rust labels. The gallery shows the initial 384-building comparison. Ranks use full precision and only displayed measurements are rounded.

The new datasets required 55,296 Rust analyses plus separate spot checks. All reported `LIN-SECOND-ORDER-UNBOUNDED`. The exercise tests review order on synthetic linear data only. No wall-clock speedup, safety screening performance or savings on real projects have been established. The [one-observation study](UPDATE.md) uses the first Rust result to correct the remaining forecasts and compares the updates on fresh frames.
