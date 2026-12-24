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

After seeing an exploratory advantage on four-stack choices, freeze this replication. Keep the training data, fixed epoch and all settings unchanged. Rerun ranking alone, rank plus response, and rank plus JEPA with three new initializations and minibatch orders (73, 101, 137). Use independent new generating seeds for 1,024 larger-plan cases (IDs 196000–197023) and 512 four-story 3×3 cases (IDs 198000–198511). Each gets the same eight available bays and 70 four-stack alternatives. The primary comparison is the within-1% difference of rank plus JEPA minus rank plus response on the 1,024 new larger plans. Report all seeds individually alongside pooled rates and the paired interval, even if seed results disagree. Also show the four-story results and rank-only control. This tests variation in training randomness and test frames within the same generator, not transfer to other data sources.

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

The independent confirmation uses fresh training seeds and new buildings drawn from the same generator. The additional supervised control trains on the desired number of stacks on smaller plans. In each row, percentages average separate shortlists across three models with different initializations. No ensemble or extra checks are used.

### Can a motion rule complement the learned ranking?

On the 128 all-perimeter frames the motion rule often identified the exact optimum even though its three-check hit rate was low. Before scoring a second sample, fix a comparison on **128 fresh 3×3 buildings**, IDs 199300–199427, selecting six out of twelve. The primary comparison replaces the third choice of the four-stack-trained ranker with the highest initial-motion layout absent from its first two. Test the same substitution with rank plus JEPA. As an exploratory comparison, also try one choice each from four-stack training, rank plus JEPA and motion, in that order. Skip duplicates within each list. Every policy still has exactly three Rust checks. The last policy requires both trained models. Use the three confirmation seeds and paired intervals as above. Each building costs one original plus 924 alternatives for the exhaustive reference.
