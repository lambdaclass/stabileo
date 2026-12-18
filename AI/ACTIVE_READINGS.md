# Which joint would you measure next?

The [roof experiment](ROOF_READINGS.md) fixes the four instruments before seeing the frame. This follow-up asks whether choosing one joint at a time can distinguish a missing beam or column from an unchanged structure with fewer readings.

## Try the replay

Run `python3 AI/pipeline.py gallery` and open `AI/runs/active.html`. On frame 47025 the supervised model starts at joint 173 and withholds a suggestion. Take one more reading. Joint 145 helps identify the beam between joints 114 and 115. Reveal the answer to check. Then try 47026, where the same policy is right after two readings, wrong after three and right again after four. The replay uses the first noise draw on the first three retained irregular frames.

## What the two-reading test showed

The first experiment retained all 4,096 frames and ran 94,272 solver cases including controls and perturbations. The table uses the 2,048 irregular test frames, eight noise draws per frame and matched loads. Correct, wrong and withheld refer to the hidden restorations. False alarms use the paired unchanged controls.

| Method | Correct | Wrong | Withheld | False alarms |
| --- | ---: | ---: | ---: | ---: |
| Fixed roof | 65.61% | 2.19% | 32.20% | 0.53% |
| Random | 53.44% | 2.00% | 44.56% | 0.65% |
| Variance | 71.15% | 1.12% | 27.73% | 0.56% |
| Separation | 79.79% | 1.20% | 19.02% | 0.56% |
| Separation + pattern | 89.00% | 0.30% | 10.70% | 0.74% |
| Separation + supervision | 89.10% | 0.35% | 10.55% | 0.90% |
| Separation + JEPA | 88.92% | 0.40% | 10.68% | 0.88% |
| Fixed roof + JEPA | 71.44% | 0.98% | 27.58% | 0.90% |

Keeping the same JEPA prior and changing from fixed roof locations to adaptive separation improved correct identifications by 17.48 percentage points. The paired 95% bootstrap interval was 16.03 to 18.96 points. JEPA trailed direct supervision by 0.18 points, with an interval from −0.35 to −0.01 points. These intervals use 2,000 paired resamples of whole frames. They describe variation in these synthetic cases, conditional on the fitted models, with no adjustment for multiple comparisons.

On the 1,024 regular test frames the corresponding rates were 88.3% for adaptive JEPA, 88.1% for adaptive supervision and 67.7% for fixed roof JEPA. Two-reading false alarms reached 1.4%, 1.5% and 1.7% on those clean controls. A 1% calibration target is no guarantee for a different population.

The margin over fixed sensors is useful in simulation. The auxiliary JEPA loss has no demonstrated practical advantage here. A more serious problem is **misspecified loads and stiffness**. On the irregular frames, two-reading JEPA false alarms rose from 0.88% to 11.99% with one-sided loading and 10.89% with changed column inertia. More evidence can strengthen an incorrect explanation when a cause is absent from the library.

## Reproduce the experiments

Use the [AI environment](README.md#run-the-pipeline). The active and confirmation commands each run a substantial independent simulation study. Both use the existing member models and build them first if necessary. Keep the same solver executable when resuming. The results and local fields stay under `AI/runs/members/active`.

```sh
export OPENBLAS_NUM_THREADS=1
AI/.venv/bin/python AI/pipeline.py active --resume
AI/.venv/bin/python AI/pipeline.py confirm-active --resume
AI/.venv/bin/python AI/pipeline.py verify
```

The [evaluation plan](#evaluation-plan) was saved before scoring the new test frames. The confirmation was designed after the first regular-frame results and uses separate cases.

## Evaluation plan

Freeze the following comparison before scoring the new test frames. Each frame has one model with gaps. The hypotheses are the same model unchanged and each individual add-back. Each hypothesis has a full nominal Rust displacement field. The observed response is hidden until a policy requests an above-base joint. One request returns its three global displacements in millimetres. The policy can request up to four distinct joints. All sites have equal cost in this simulation.

- Use 1,024 fresh irregular frames for calibration, 1,024 regular and 2,048 irregular for evaluation. Use the existing three-seed pattern, response and JEPA ensembles without refitting. Keep the unchanged control and the hidden restoration paired by frame. Exclude a whole frame when the existing linearity screen rejects any required analysis. Count exclusions and solver calls.
- Simulate eight sensor noise replicates per frame and condition at 0.01 mm standard deviation per component. Reuse the same noise field across policies. Use matched loads for the primary comparison. With thresholds fixed, repeat with all loads scaled by 1.02, a 10% increase in vertical load on one half, and a 5% reduction of column bending inertia. The latter two use fresh Rust analyses of the control and restored cases. Their fields never enter the forecast library.
- Give unchanged and changed hypotheses half the prior probability each. Within the changed set compare equal weights with a softmax over each ensemble's average logits. Marginalize a single common load multiplier with a Gaussian prior of mean one and standard deviation 0.02. This can absorb uniform scale changes. It cannot represent arbitrary errors.
- Compare a fixed roof sequence, random sampling without replacement, largest posterior-weighted displacement variance and a separation score. The last uses pair weights from the current posterior and rewards nominal displacement differences at the noise scale. For a separation Δ, the reward is 1 − exp(−‖Δ‖² / (8σ²)). Compare all learned priors with the same selection rule and include fixed roof readings with a learned prior to separate ranking from site selection.
- At each budget propose the highest-probability changed hypothesis only if its posterior exceeds 0.5, passes the calibrated threshold and fits the observations. Reject a penalized squared residual over nine per measured component. Set a separate strict threshold per policy and budget using only the matched calibration controls, targeting at most 1% false suggestions. Always report the actual test rates. Each budget is evaluated independently.
- The primary endpoint is the percentage of hidden restorations correctly identified with **two readings on irregular frames**. Report wrong suggestions, abstentions and false suggestions on unchanged frames separately. Compare changes in correct identification with paired intervals, resampling entire frames. Retain the other budgets and challenges as secondary outcomes.

The forecast library costs one baseline solve and one solve per possible restoration. This experiment tests the value of another simulated reading when that library is available. It does not establish a saving in solver time. Real access, installation, instrument bias, competing faults and as-built uncertainty remain unmeasured.

## Confirmation under changed assumptions

The regular-frame test exposed false suggestions under one-sided loading. A separate experiment reserves new irregular frames, seeds 60000–61023 for calibration and 62000–64047 for confirmation. Keep the same decision rule, noise, replicate count and two-reading endpoint. Compare the original policy, an adjusted policy and a cheaper version of the adjusted policy.

The adjusted likelihood includes three more uncertain response directions, obtained from the baseline model only. Use the horizontal-load-only displacement times 0.03, the difference caused by increasing the right half's downward loads by 10%, and the difference caused by reducing column bending inertia by 5%. Give each direction an independent standard normal coefficient. One coefficient applies across the whole observed vector. Add the resulting covariance to the sensor noise, whiten by Cholesky factorization and integrate the common load multiplier as before. These deliberately approximate the same effects on every candidate.

The cheaper policy keeps the three highest ranked add-backs from the initial learned prior, preserves half the prior mass for the unchanged hypothesis and renormalizes the other half over those three. Its forecast budget is seven solves including the baseline and three sensitivity runs. Any omitted candidate remains a miss if it was the hidden member. The evaluation still simulates the full library for controlled comparisons. Count those costs separately.

Test matched loads, 6.5% additional vertical load on the right, a 3% column inertia reduction, both a 7% increase on the **left** and a 4% inertia reduction, and a 10% increase confined to the top floor. The last pattern has no explicit direction in the model. The main checks are the change in false suggestions on the shifted controls and the cost in correct identifications at two readings. No challenge field may be used as a forecast.
