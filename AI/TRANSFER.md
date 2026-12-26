# Does predicting a structural response in latent space improve transfer?

**Recommendation.** Train on the desired brace count when possible. With only singles and triples in training, adding JEPA to a ranker improved its ability to choose four stacks on new plans. The gain repeated on new seeds. Direct supervision worked better for the local roof query. See the [results](#results), [offline replay and commands](#reproduce-the-experiment) and [saved evidence](reference/transfer.json).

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

### Additional cost control, specified before test evaluation

What if we spend every pretraining solve on pair labels instead? The 6,144 pretraining buildings require 55,296 Rust analyses including the originals. They cost the same number of solves as 3,456 additional buildings with every pair labelled. For the 128-building comparison, train a fourth transformer directly on all 3,584 labelled frames for 6,544 optimizer updates. This matches the total number of analyses and updates. It changes the number of independent buildings, actions per building and compute per update. Compare the policies at equal analysis counts without treating them as equal timing measurements.

### Training and diagnostics

The encoder reads a graph of four corners and six possible brace stacks. Edges encode signed distance, shared columns and parallel orientation. Use corner and stack movements in the original solution and normalize by the original drift. The six graph-attention blocks use width 128 and four heads. The edit predictor receives pooled selected stacks and their geometry relative to each corner. The complete training module has 1,206,669 parameters including both pretraining heads.

On each pretraining frame predict the effect of the eight edits. Center over edits at each corner and divide by one RMS per frame to avoid rewarding a prediction that just copies the building. The JEPA target is the four corner embeddings from a moving-average graph encoder seeing the edited motion at corners and stacks. The direct response target is the signed interstory motion at the four corners. Both use the same graphs, edited solves, optimizer schedule and 32 epochs. They use different target dimensions and the graph teacher can aggregate information from stack motions.

For ranking, discard the pretraining heads and fine-tune all shared layers. All three methods get 160, 400 and 1,280 updates for 32, 128 and 1,024 frames respectively, with identical downstream batch orders for each seed. Use the final checkpoint, without selecting seeds or epochs by downstream results. Compare also with the existing one-message graph model trained on each budget and its original motion rule.

As an independent check, freeze representations before any ranking updates. Use the same fixed ridge regression on differences in the mean predicted corner embedding between edits, fitted to negative log drift ratios centered within a building. Compare JEPA, direct response and random initialization. Inspect the effective rank of the centered features and the variance between actions on the validation split. A small pretraining loss alone is inconclusive if features collapse.

## Additional question before opening any test set

The from-scratch transformer was already near the ceiling on familiar validation buildings with 1,024 pair examples. Can the models rank pairs **without ever training on a pair**?

Reuse the same 6,144 pretraining frames and the same initializations. Train a ranker on single-stack choices and triples. Compare edits only within a given brace count so differences in material quantity do not determine the label. Train three variants for 32 epochs with the same schedule as pretraining. Compare ranking alone, ranking plus 0.5 times the moving-average JEPA loss, and ranking plus 0.5 times the direct corner response loss. Both auxiliary targets are centered over all eight edits as in the primary comparison. Take the final checkpoint for each seed. Use zero downstream updates. Reuse the held-out families and shortlist metric, reporting this exploratory comparison separately. These models use drift labels for singles and triples, with no pair labels or additional simulations.

### Do frozen representations help with scarce labels and local response?

Validation suggested that a frozen JEPA encoder with a linear readout could be useful at 32 labelled frames. Before scoring the three test families, specify this follow-up. Keep it separate from the primary three-trial comparison.

* Use eight disjoint blocks of 32 pair-labelled training buildings. Fit each readout on the first 4, 8, 16 and 32 buildings of each block. Reuse the identical blocks and three frozen initializations for direct response, JEPA and random features. Repeat the existing centered rank probe. Also compare the original energy heuristic.
* Ask for a second quantity using the same frozen models. Predict how adding a pair changes horizontal roof displacement at any of the four corners. Use a shared linear readout of that corner’s predicted embedding, with intercept, in canonical plan axes. Normalize the target by the initial peak story translation, known before editing. Convert errors back to millimeters. Compare the mean magnitude of the two-component error per corner with predicting no change. No actual edited measurement, outcome-derived scaling or other proposed edit is needed to answer a single query.
* Average over initializations, training blocks, and, where relevant, edits and corners within a building. Use the same paired bootstrap across test buildings as above. Report the distribution of hits across training blocks separately. The main exploratory comparison uses 32 labelled examples on larger plans. These are diagnostic comparisons following validation. Training examples come from a synthetic generator, and uncertainty intervals condition on the chosen training sets.

## Separate follow-up at a fixed budget of 2,048 analyses

After the primary comparison, test whether additional distinct buildings are worth sparser labels. Use new held-out inputs. The reference policy spends one initial analysis and all 15 pair analyses on each of 128 buildings. Compare the following policies on the same training prefix, with no pretraining.

| Policy | Buildings | Pairs per building | Selection |
|---|---:|---:|---|
| Full | 128 | 15 | Every pair |
| Seven | 256 | 7 | Uniform without replacement |
| Three | 512 | 3 | Uniform without replacement |
| Cover six | 512 | 3 | Random perfect matching of the six bays |

Every policy costs 2,048 initial and edited solves combined. Reuse the existing training cache but expose only selected edits and outcomes. These are simulated acquisition budgets. The cost of generating the full training cache was higher. Use the same 400 downstream updates, 32 buildings per batch, three matched model seeds and final checkpoints as the primary from-scratch comparison. Keep selections fixed across epochs. Use nested uniform samples at each seed. For the full and three-uniform policies, also test a 0.5-weighted JEPA or direct response objective on exactly the same edits with the same architecture. No extra solves.

The primary follow-up contrast is uniform three versus full enumeration, on **1,024 new larger plans** generated from IDs 170000–171023. Test **512 four-story 3×3 buildings** from IDs 180000–180511 separately as a combined extrapolation. Use the earlier rules for metrics and paired uncertainty. This is a follow-up informed by the earlier tests, with no selection based on the new holdouts. Publish misses as well as hits. Evaluate the original equal-cost and pretrained models on the new cases to put the smaller budget in context.

## Can the same network rank more actions?

The zero-pair test suggested strong transfer between brace counts. A new stress test asks whether that behavior persists beyond the training range. Freeze all checkpoints and extend the graph input from six to eight available bays. Use identical trained weights with no calibration or updates. On each frame evaluate both questions separately, always with three shortlisted layouts.

* Two stacks from eight give 28 equal-mass choices. The first six bays also supply the original 15 pairs as a control.
* Four stacks from eight give 70 equal-mass choices. This goes beyond the maximum of three stacks used in any of the training actions.

Use 1,024 new larger-plan buildings starting at ID 190000 and 512 new four-story 3×3 buildings starting at 192000. Predefine the four-stack comparison on the 1,024 buildings as the main extrapolation question. Compare the three single/triple rankers, the model trained on 3,584 pair-labelled frames, and the initial-motion rule. Record the probability of a hit within three checks under uniform sampling without replacement. Compute this probability from the number of qualifying layouts per case.

Keep the task-specific minimum as the reference for each shortlist. No comparison of material efficiency across stack counts is implied. The tests share the initial solve. The 15-pair control reuses the subset of the 28 solves. Keep the same paired intervals and include reproducible failures. This is an exploratory extension selected after the earlier tests.

### Confirmation of four-stack transfer

After seeing an exploratory advantage on four-stack choices, freeze this replication. Keep the training data, fixed epoch and all settings unchanged. Rerun ranking alone, rank plus response, and rank plus JEPA with three new initializations and minibatch orders (73, 101, 137). Use independent new generating seeds for 1,024 larger-plan cases (IDs 196000–197023) and 512 four-story 3×3 cases (IDs 198000–198511). Each gets the same eight available bays and 70 four-stack alternatives. The primary comparison is the within-1% difference of rank plus JEPA minus rank plus response on the 1,024 new larger plans. Report all seeds individually alongside pooled rates and the paired interval, even if seed results disagree. Also show the four-story results and rank-only control. This tests variation in training randomness and test frames within the same generator. Transfer to other data sources remains open.

### Additional supervised control for the confirmation buildings

Before scoring the confirmation buildings, add a separate comparison informed by the original results. If an engineer already knows the required number of stacks, should we generate labels for that exact task? Use the same 6,144 small training frames, six available bays, 55,296 analyses, 6,144 updates and confirmation seeds. Replace the four singles and four triples with eight uniformly sampled, distinct four-stack layouts from the 15 available. Train directly on a single ranking of all eight. Evaluate only on the two confirmation cohorts. This control knows the test stack count. It does not change the primary comparison between models that have never seen four stacks.

### Stress test on all twelve perimeter bays

Use 128 fresh 3×3 plans with two or three stories, IDs 199000–199127. Rank both four stacks out of twelve (495 layouts) and six out of twelve (924 layouts). The first isolates a larger action set at a familiar stack count for the supervised control. The second tests a count unseen by any method. Use the three confirmation seeds and the same four models without any updates. Report the original three-check metric plus coverage after 1, 5, 10, 20 and 70 checks. Compare with the motion rule and uniform sampling. Keep this exploratory test separate from the 70-layout confirmation. The exhaustive reference costs 181,760 additional Rust analyses, including each initial solve once.

## Results

A **hit** means the best layout verified by Rust has at most 1.01 times the minimum peak interstory drift in the same choice set. All candidates within a set add the same brace mass. The benchmark ranks different locations for a fixed number of stacks. It does not optimize steel tonnage. The primary analysis, successive follow-ups and confirmation use different questions and training budgets.

### Pretraining and transfer to pairs

On 1,024 larger plans the primary JEPA comparison against direct response was **−0.78 percentage points** with a paired 95% interval of −1.69 to +0.10 points. Both improved over training the transformer from scratch with only 128 labelled buildings. Reallocating pretraining solves to more pair labels won this comparison.

| Learning strategy | Training analyses | Three checks out of 15 |
|---|---:|---:|
| Initial motion | 0 | 74.02% |
| Small graph network | 2,048 | 86.20% |
| Small graph network with auxiliary JEPA | 2,048 | 86.46% |
| Transformer from scratch | 2,048 | 88.77% |
| JEPA pretraining then fine-tuning | 57,344 | 91.31% |
| Direct response pretraining then fine-tuning | 57,344 | 92.09% |
| Transformer with extra pair labels | 57,344 | 97.17% |

Without any pair labels, ranking singles and triples alone reached 96.71%. Adding direct response reached 97.20% and adding JEPA reached 96.91%. This is a different experiment, with 55,296 training analyses and a ranking loss during the initial training run.

When only the readout was trained on 32 buildings, frozen direct response features reached 92.40% and JEPA reached 91.86% across eight samples. For a local roof query the mean two-component error was 0.332 mm with direct features, 0.799 mm with JEPA and 1.376 mm for a prediction of zero change. Prefer the direct response model for this query.

### Spend a small labelling budget across more buildings

On a separate 1,024 larger plans, spending 2,048 analyses on 512 buildings with three random pairs each gave 92.45%, versus 90.46% on 128 fully labelled buildings. The paired improvement was **1.99 points** with a 95% interval of +0.55 to +3.45. Seven random pairs on 256 buildings reached 93.07%. Three random pairs plus direct motion prediction reached 93.23%. On 512 four-story 3×3 frames the full and three-pair policies reached 87.30% and 90.10% respectively. These policies use the same number of simulation labels and different amounts of computation per update.

### Choosing four stacks with no four-stack training examples

In the initial larger-plan test, the two auxiliary objectives tied at 94.11% when choosing pairs from eight bays. Changing to **four stacks** on the same plans exposed a difference. Ranking with JEPA reached 76.73%, versus 65.72% with direct motion and 65.27% with ranking alone. The JEPA advantage over direct motion was 11.00 points, with a paired 95% interval of +9.38 to +12.73. The exact optimum appeared in 37.01% of JEPA shortlists. The worst miss was 29.97% above the minimum on frame 190625 with seed 47. Checking ten instead of three of the 70 alternatives raised the JEPA hit rate to 95.57%.

The independent confirmation uses fresh training seeds and new buildings drawn from the same generator. The additional supervised control trains on the desired number of stacks on smaller plans. In the first table each learned method averages separate shortlists from three training seeds. No ensemble or extra checks are used.

| Test family | Rank only | Rank + response | Rank + JEPA | Trained on fours | Motion | Uniform |
|---|---:|---:|---:|---:|---:|---:|
| Initial larger plans | 65.27% | 65.72% | 76.73% | — | 32.52% | 27.92% |
| Initial four stories | 55.01% | 58.79% | 69.27% | — | 30.66% | 19.58% |
| Fresh larger plans | 55.92% | 64.03% | **78.22%** | **92.06%** | 31.74% | 29.47% |
| Fresh four stories | 43.62% | 48.89% | **64.13%** | **80.27%** | 31.64% | 20.30% |

| Confirmation | Seed | Rank only | Rank + response | Rank + JEPA | Trained on fours |
|---|---:|---:|---:|---:|---:|
| Larger plans | 73 | 51.95% | 59.08% | 76.76% | 90.92% |
| Larger plans | 101 | 66.99% | 60.25% | 78.22% | 91.99% |
| Larger plans | 137 | 48.83% | 72.75% | 79.69% | 93.26% |
| Four stories | 73 | 39.26% | 45.31% | 63.48% | 81.64% |
| Four stories | 101 | 46.29% | 43.55% | 63.28% | 74.80% |
| Four stories | 137 | 45.31% | 57.81% | 65.62% | 84.38% |

**The primary confirmation difference was +14.19 points** for JEPA versus the direct auxiliary target on larger plans, with a paired 95% interval of +12.24 to +16.24. On four stories the difference was +15.23 points (+12.37 to +18.03). JEPA finished ahead in all six comparisons. This is evidence for using the additional JEPA loss when learning to rank edits of unfamiliar size. The teacher also sees movements along stacks in addition to corner motions. A control matching that information would help isolate the effect of latent targets.

On the fresh larger plans the JEPA shortlist found the exact optimum 39.81% of the time. Mean excess was 1.04%, the 95th percentile was 5.34% and the worst was 38.40% on frame 196539 with seed 101. Checking ten raised the within-1% rate to 95.44%. The model trained on fours reached 97.01% with ten checks and 92.06% with just three. Use the task-specific model when those labels are available.

### All perimeter bays

Each cell gives the within-1% rate at three checks on 128 exploratory buildings. Only the last column uses ten checks.

| Layouts | Uniform | Motion | Rank only | Rank + response | Rank + JEPA | Trained on fours | Fours, ten checks |
|---|---:|---:|---:|---:|---:|---:|---:|
| 495 | 17.67% | 27.34% | 44.01% | 58.85% | 61.20% | 73.96% | 81.77% |
| 924 | 18.01% | 39.06% | 39.06% | 46.35% | 53.39% | 60.16% | 68.23% |

At 924 layouts the model trained on fours varied from 51.56% to 75.00% across seeds. Even 70 checks reached only 83.59% on average. With three checks, the motion rule found the exact best 18.75% of the time versus 12.76% for the model trained on fours. Its mean excess was much worse at 7.06% versus 1.30%. Both hit rates and the size of the misses matter.

### Can a motion rule complement the learned ranking?

On the 128 all-perimeter frames the motion rule often identified the exact optimum even though its three-check hit rate was low. Before scoring a second sample, fix a comparison on **128 fresh 3×3 buildings**, IDs 199300–199427, selecting six out of twelve. The primary comparison replaces the third choice of the four-stack-trained ranker with the highest initial-motion layout absent from its first two. Test the same substitution with rank plus JEPA. As an exploratory comparison, also try one choice each from four-stack training, rank plus JEPA and motion, in that order. Skip duplicates within each list. Every policy still has exactly three Rust checks. The last policy requires both trained models. Use the three confirmation seeds and paired intervals as above. Each building costs one original plus 924 alternatives for the exhaustive reference.

The four-stack model reached 63.28% with all three picks. Substituting the motion rule for the third reduced that to 61.20% (−2.08 points, paired interval −4.43 to 0.00). With JEPA, the substitution increased the rate from 48.96% to 50.78% (+1.82 points, −1.56 to +5.47). Neither change established a reliable gain.

**One proposal from each of the two models and the rule reached 69.53%** (+6.25 points over the four-stack model, +1.82 to +10.94). Across seeds 73, 101 and 137 the mixed policy hit on 78, 88 and 101 of 128 buildings, compared with 68, 74 and 101 for the four-stack model alone. Mean excess fell from 1.55% to 1.01%. The worst mixed miss still had 11.60% excess drift. This is exploratory. It uses more training data and inference than a single model, and the comparison does not isolate the contribution of JEPA. Compare with two independently trained supervised models at matched cost before choosing a default.

## Reproduce the experiment

For the standalone replay, run `python3 AI/pipeline.py gallery` at the repository root and open `AI/runs/transfer.html`. The first view uses the confirmation data. Pick a method, inspect its three suggestions, and reveal the exhaustive minimum. The example selector uses one seed. It includes consecutive buildings and deliberately chosen wins and losses. The rates use the entire test set.

For a fresh run, follow the [Python, Rust and Node setup](README.md#run-the-pipeline). The full experiment is opt-in and CPU-intensive. The runner trains sequentially, so allow several hours on a single CPU. Use a separate checkout to preserve existing checkpoints. The generated data, summaries and weights live under `AI/runs/transfer/`. Reference results are never overwritten by the runner.

```sh
AI/.venv/bin/python AI/pipeline.py transfer
AI/.venv/bin/python AI/pipeline.py verify
```

For faster verification, use `AI/.venv/bin/python AI/pipeline.py verify --transfer-checks 4`. This runs up to four independent scoring processes concurrently. Each loads its own models and test features. The default is one. Training still runs sequentially.

The benchmark datasets contain **804,992 Rust analyses on 17,792 distinct synthetic parent frames**. This counts both training datasets on the same 6,144 frames, including their repeated initial solves. It excludes timings, tests and replays. Each train/test split has a data digest and solver digest. The [reference report](reference/transfer.json) includes warnings, counts, paired intervals and per-seed hit counts. Verification reruns scoring from local weights, checks summaries and exercises the offline interface. The optional live tests need the Rust executable.

After training, with `SOLVER` pointing at the release build of `solve_json` if using a custom Cargo target directory, try a new building.

```sh
AI/.venv/bin/python AI/bracing/test_transfer.py --live
AI/.venv/bin/python AI/bracing/transfer_live.py --four --frame 9 --method jepa --seed 11
AI/.venv/bin/python AI/bracing/transfer_live.py --four --frame 9 --method four_labels --checks 10 --audit
AI/.venv/bin/python AI/bracing/transfer_live.py --perimeter --frame 9 --method mixed --audit
```

With `--four` there are 70 layouts. With `--perimeter` there are 924. Combining the flags gives 495. The mixed policy uses three checks on the 924-layout task. Other methods accept `--checks` up to the size of the actual choice set. The default without either flag uses 15 pairs and 128 labelled training buildings. Each command replaces `live/selected.json` and `live/result.json` under the local run directory. The first file is a Rust solver input. The second records candidate connectivity, selected bays, drift, warnings and solve counts. The optional audit solves all remaining layouts after fixing the winner. It leaves the selection unchanged.

### Local timing and limits

Run `AI/.venv/bin/python AI/bracing/transfer_time.py --four` to time the 70-layout comparison. Omit the flag for pairs. In a warm CPU run with one CPU of quota, four warmups, 96 separate frames and seed 11, the median full 70-layout Rust batch took 253.37 ms. Ranking with JEPA took 2.98 ms. Including the initial solve and three Rust checks gave 19.42 ms for the shortlist. It hit on 75 of 96 frames and missed by up to 14.62%. On 15 pairs, the two-stage JEPA model took 13.64 ms versus 32.22 ms for the full batch, with 88 hits and a worst miss of 28.92%.

The full sweep requires no initial response. The shortlist pays for it. Timings include the CLI and serialization but exclude training, frame generation and model loading. The runs shared the machine with other work. These measurements describe a particular implementation and environment. The exhaustive batch can find the true minimum among the enumerated layouts.

**Scope.** These are regular synthetic 3D frames and linear analyses under a single load pattern each. Every dataset solve reported `LIN-SECOND-ORDER-UNBOUNDED`. Some had additional warnings. Rust checked the stated drift objective only. The experiment cannot establish structural safety, stability, material savings, code compliance or transfer to real projects.
