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

### Where the instrument is confounded

An additional comparison, specified after the first study and before scoring confirmation, changes only the site score. At each joint, estimate a 3 × 3 covariance using the three baseline sensitivity directions, the unknown global load scale on the unchanged frame and independent sensor noise. Measure the distances between forecasts in units of this uncertainty. A joint where different causes predict movement in the same direction then becomes less attractive. This static approximation is used only to choose the joint. The inference step still uses the original readings and shared nuisance parameters across the observation history.

Compare `scaled_response` and `scaled_jepa` with their respective adjusted ensembles and `scaled_three` with the supervised three-member shortlist. The three variants require no additional solver cases beyond the corresponding adjusted libraries. These comparisons are exploratory.

### Independent confirmation results

The [saved results](reference/active-confirmation.json) cover 2,047 irregular frames and 16,376 trials per condition. Calibration used 1,024 separate frames. Frame 62798 was excluded by the linear displacement screen. These two stages used 98,321 Rust load cases including the excluded case and challenge responses. The numbers below are **correct identifications / false alarms** in percent after two readings. Each pair uses separate restored and unchanged references.

| Supervised policy | Matched | Right load | Column change | Combined | Top floor |
| --- | ---: | ---: | ---: | ---: | ---: |
| Original | 89.33 / 1.01 | 33.94 / 20.72 | 82.70 / 4.93 | 29.35 / 19.77 | 54.84 / 28.18 |
| Adjusted | 72.89 / 1.00 | 73.31 / 0.93 | 72.84 / 0.95 | 67.23 / 10.56 | 67.24 / 7.29 |
| Adjusted and scaled | 83.40 / 1.12 | 82.58 / 1.16 | 83.25 / 1.06 | 77.09 / 8.85 | 73.66 / 10.11 |
| Adjusted, three candidates | 44.44 / 0.84 | 45.04 / 0.89 | 44.38 / 0.85 | 42.47 / 6.90 | 42.67 / 3.44 |

With a full library, scaling improved matched correct identification by 10.50 points over adjustment alone, with a paired 95% interval of 9.15 to 11.77 points. The matched scaled JEPA result was 83.35% correct with 1.16% false alarms. The size of the library and the treatment of nuisance effects mattered more than the auxiliary loss. The extra solves improved tolerance to a load shift on one side but reduced matched identification. Both adjusted policies still gave many false suggestions when the unmodelled top-floor shift was present.

**Decision.** Keep the full adjusted supervised workflow for the read-only example. Report the scaled rule as exploratory. It improves identification but exceeds the calibration target and has more top-floor false alarms. Treat mismatched loading and stiffness as unresolved without independent evidence. The next evaluation needs a new source of models and measurements.

## Ask for a joint on one model

After `confirm-active`, run the following from the repository root. The first command below changes into the local member study directory so that the tool can read the calibration and model files.

```sh
cd AI/runs/members
../../.venv/bin/python ../../bracing/active_review.py
../../.venv/bin/python ../../bracing/active_review.py \
  --model active/robust/examples/65000/model.json \
  --readings active/robust/examples/65000/adjusted_response-1.json
```

Without arguments the example generator simulates a hidden reference and saves packets with zero through four readings. With a supplied model, omit `--readings` to get an empty packet and the first requested joint. Pass back the packet with one more entry in `readings`, giving the requested integer `node` and its `xyz` displacement triple in mm. Only this synthetic grid format with 1-based contiguous joint IDs, simple nodal loads, consistent member templates and the calibrated 0.01 mm sensor noise is supported. The packet binds readings to a method, model digest and expected joint order. The command never writes the supplied model.

The default `adjusted_response` method compares all candidate additions. Example 65000 identifies the column between 34 and 64 with the first reading. Example 65001 waits for the fourth before identifying the beam between 183 and 184. Try `--method three_response` to restrict the candidate library. It withholds a suggestion throughout the first example. The full command rebuilds the library on each invocation. In Python, keep one `Plan` and call `review` with the evolving packet to reuse the solver results for an unchanged model.

### Timing the actual shortlist

Run `../../.venv/bin/python ../../bracing/time_active.py` from the same directory. These are 128 separate irregular frames, seeds 65000–65127, with matched loads and one noise draw each. Alternate the order of the methods, share the simulated reference readings and use the same supervised ensemble with two readings. Both methods were timed with model weights already loaded. Include independent Rust calls and inference. Exclude generating the hidden reference, waiting for the readings, training and model startup.

| Forecast library | Solver cases | Median build | Correct | Wrong | Withheld |
| --- | ---: | ---: | ---: | ---: | ---: |
| All candidates | 3,098 | 823 ms | 94 | 1 | 33 |
| Three candidates | 896 | 266 ms | 53 | 8 | 67 |

Total elapsed computation across these frames was 113.35 s and 37.46 s respectively, with other studies running concurrently. The smaller library loses 41 correct identifications and gives seven more wrong suggestions. Keep the full library as the default. Do not interpret these measurements as deployed latency or proof of efficacy on real structures.

## What happens if we stop at the first suggestion?

The earlier thresholds target a fixed number of readings. The interactive example lets someone inspect all four answers. A user who acts on the first suggestion has four chances to receive a false alarm. Test that workflow separately.

### Protocol before scoring

Use 1,024 new irregular synthetic frames, seeds 67000–68023. Keep the same candidate library, frame exclusions, noise, eight replicates and five scenarios as the independent confirmation. Freeze the existing ensembles and use only the original 1,024 matched calibration controls for thresholds. The primary method is the full adjusted supervised model. Repeat for adjusted JEPA as a secondary comparison.

1. Take four readings and report only the fourth decision using its existing threshold.
2. Stop at the first suggestion from the four existing thresholds.
3. Calibrate a single threshold on each unchanged trajectory’s maximum eligible score across all four readings. Keep the same strict inequality, minimum 0.5 and empirical 1% target. Stop on the first crossing.

The primary comparison is the change in **matched unchanged trajectories with any false suggestion** between rules 3 and 2. Report paired 95% intervals by resampling frames. Also count correct and incorrect first suggestions on the changed frames, withheld decisions and mean readings on both populations. A later correct answer cannot rescue a wrong first decision. With no suggestion the cost is four readings. An earlier stop saves simulated measurements only. The forecast library is built before the first observation. The empirical calibration target gives no guarantee under different loads or in the field.

### First-suggestion results

[Saved counts](reference/active-stopping.json) cover 1,023 frames and 8,184 trajectories per condition and reference state. The linearity screen excluded frame 67888. Generating all cases took 32,806 Rust load cases. The supervised threshold for the full sequence was 0.72547, with 81 false alarms in 8,192 calibration controls.

| Supervised rule, matched assumptions | Correct | Wrong | Withheld | False alarm | Readings if changed | Readings if unchanged |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Only decide after four | 87.79% | 0.34% | 11.86% | 1.05% | 4.00 | 4.00 |
| Stop on any existing suggestion | 86.28% | 2.44% | 11.28% | 2.59% | 1.95 | 3.97 |
| Stop with sequence calibration | 85.80% | 0.98% | 13.22% | 0.95% | 2.07 | 3.99 |

Calibrating across four readings lowered false alarms by 1.64 percentage points, with a paired 95% interval of 1.37 to 1.92 points. Correct identification changed by −0.48 points, with an interval of −0.98 to +0.06. The adjusted JEPA policy with sequence calibration also reached 85.80% correct, with 0.86% wrong and 0.93% false alarms. The earlier fixed-budget results remain separate.

**Keep early stopping optional.** It saves almost two readings on average when a member differs and almost none on unchanged frames. With the combined load and stiffness challenge, calibrated early stopping still produced 14.85% false alarms, versus 3.38% at a fixed four readings. For the top-floor challenge these rates were 13.55% and 8.44%. The model still needs evidence about load assumptions. The gallery lets you explore the three rules under each challenge below the independent confirmation table.

### Run the stopping experiment

From the repository root, run `AI/.venv/bin/python AI/pipeline.py stopping`. This runs the confirmation study first if calibration is missing. Use the same solver build. Add `--resume` to continue interrupted generation. The `verify` task replays the stored data.

After calibration, run the following from `AI/runs/members/`.

```sh
../../.venv/bin/python ../../bracing/active_review.py --stop-at-first
../../.venv/bin/python ../../bracing/active_review.py --method adjusted_jepa --stop-at-first
```

The example writes packets under each example’s `first/` directory. Use the same flag throughout a sequence with `--model` and `--readings`. The packet includes the stopping threshold. A first suggestion ends the sequence and any further readings are rejected. Without the flag, choose the reading count in advance to interpret a fixed-budget result.
