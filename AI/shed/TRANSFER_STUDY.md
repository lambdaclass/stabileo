# Three checks on unfamiliar trusses

**The beam estimate with feedback found the lightest passing option on 94 of
96 roofs when all four conditions changed.** It found a passing option on
every one. In the familiar setting the graph models with feedback did better
than this rule. Keep the beam policy as a baseline for unfamiliar designs.

## Results with all four changes

Each candidate check includes gravity and uplift. All 96 briefs in this
cell have a passing option. Each graph model gets three independent runs
on the same briefs, each with its own three queries. The JEPA model shares
the supervised utilization head and predicts latent member responses as an
auxiliary objective.

| Policy | Minimum found | Any pass | Minimum rate |
|---|---:|---:|---:|
| Mass | 35/96 | 35/96 | 36.46% |
| Beam | 89/96 | 90/96 | 92.71% |
| Direct | 162/288 | 180/288 | 56.25% |
| JEPA | 146/288 | 210/288 | 50.69% |
| Beam with feedback | 94/96 | 96/96 | 97.92% |
| Direct with feedback | 220/288 | 280/288 | 76.39% |
| JEPA with feedback | 204/288 | 277/288 | 70.83% |

On the primary comparison, JEPA minus direct was −5.56 percentage points
(95% paired interval −10.76 to −0.35). Seed-level minimum hits were 42, 57,
47 for JEPA and 59, 37, 66 for direct. The direction reverses for seed 23.
JEPA also found more passing choices than direct when the objective ignored
mass. Feedback improved the minimum hit rate by 20.14 points for each graph
method and 5.21 points for beam (interval 0.00 to 10.42 for beam).

## Where the rankings changed

Counts below are minimum hits with a fixed shortlist. The last column uses
feedback. The denominator for each graph method is three times the feasible
brief count. All single changes are measured on the same 96 underlying roofs.

| Change | Feasible | Beam | Direct | JEPA | Beam with feedback |
|---|---:|---:|---:|---:|---:|
| None | 96 | 79 | 272 | 267 | 88 |
| More panels | 96 | 84 | 264 | 252 | 89 |
| Reversed diagonals | 96 | 88 | 202 | 211 | 88 |
| Inset bearing | 96 | 77 | 281 | 283 | 90 |
| Redistributed loads | 94 | 78 | 205 | 189 | 77 |
| All four | 96 | 89 | 162 | 146 | 94 |

On familiar roofs, direct and JEPA with feedback each achieved 279/288.
Reversing diagonals and redistributing loads individually caused larger drops
for the fixed graph rankings than increasing the panel count. Across all
16 cells, 1,524 of 1,536 held-out cases were feasible. The remaining 12
count as misses when reporting all-brief rates. These cases reuse the same
96 families. The experiment tests an idealized planar catalogue with a
fixed set of five web choices per brief. A broader spatial benchmark is
needed before using these rankings for real design decisions.

## Try a fresh three-check search

Run `python3 AI/shed/transfer_design.py --cell 1111 --index 43` from the
repository root. The [search](transfer_design.py) requires NumPy and runs
without checkpoints or saved solver outcomes. It constructs all 15 candidate
graphs, estimates risk, then solves two load cases together for each of
three distinct proposals. Use `--brief path.json` with the output's
`brief` object to change a study input. The roller index is zero-based.
The selected key is null if all three proposals fail. That does not prove
the remaining twelve candidates fail.

The [live regression](test_transfer_study.py) checks all 288 decisions
against the saved trajectories in cell 1111 and verifies three single-design
stiffness solves per brief. The two missed minima are worth inspecting.
For index 43 the search selected 2,968.34 kg against 2,432.09 kg available.
For index 79 it selected 3,434.89 kg against 3,100.00 kg. Both choices passed
the research screen. The three-query budget gives no optimality certificate.
The test also checks joint equilibrium from member forces and support reactions
for 120 designs covering every panel count. These results share a linear
solver. Connection design, stability and applicable code checks remain open.

## Frozen protocol

The primary comparison is the lightest passing design found by direct
supervision versus JEPA in cell 1111, using exactly three of 15 checks.
Secondary outcomes include any pass, matched changes from cell 0000,
all single shifts, the full factorial and adaptive search. Compare beam
and mass ordering as deterministic controls. Each check reveals both loads.
No training on evaluation outcomes or checkpoint selection.

Train on 192 independent synthetic briefs and test 96 new families, each
crossed with four binary factors in this order.

1. Increase 8 or 10 panels to 12 or 14 at fixed span.
2. Reverse every uncrossed web diagonal while retaining the five sets of
   crossed panels. Web patterns are mirrored about midspan.
3. Move the roller inward one panel, leaving a loaded overhang.
4. Redistribute 40% of imposed gravity to the ridge and mirror the uplift
   profile, preserving both imposed vertical resultants.

Use [the previous graph architectures](BENCHMARK.md), seeds 11, 23, 47,
40 epochs and the same three tube schedules. Provide the beam approximation
with actual bearing positions. Score the same models with and without
feedback. For feedback, after each check multiply remaining predicted risks
by the geometric mean of observed / predicted ratios so far. Reapply the
same excess-above-one, mass, candidate-key ordering. Never query a candidate
twice. Report any passing choice and a lightest passing choice among feasible
briefs. Count infeasible briefs and charge them the full budget. For paired
intervals resample whole held-out families 10,000 times, keeping all seeds
and cells together. No claim of code compliance or construction safety.

## Reproduce

Use the CPU PyTorch and NumPy versions in [the AI requirements](../requirements.txt).
Choose an unused run directory. Each worker trains one seed at a time using
a single CPU thread. The full run used six workers.

```sh
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1
python3 AI/shed/test_transfer_study.py
python3 AI/shed/transfer_run.py --workers 6 --out AI/runs/shed/transfer
python3 AI/shed/transfer_score.py --run AI/runs/shed/transfer
```

To replay the [saved evidence](../reference/shed-transfer/evidence.json.gz)
without training, run `python3 AI/shed/transfer_score.py`. It checks the
[summary](../reference/shed-transfer/summary.json) against all saved forecasts,
member-screen maxima and masses. The archive includes the dataset manifest.
Each entry in `cells` holds forecast and outcome dictionaries keyed by
brief and candidate. The suffix of the brief ID identifies the matched
family. The full run also retains six model checkpoints and separate
compressed graph inputs and member-level targets in the Dataset v1 format.

The [generator](transfer_data.py) draws spans of 24–32 m and eave depths of
3–5 m. Each roof has a pin on the left. The beam approximation includes
the right reaction beyond the roller. Input graphs contain geometry, loads,
sections and supports. The models see the bearing change through the beam
features. The [training script](transfer_run.py) closes the forecast file
before reading the evaluation targets. Each oracle query retrieves the
maximum of the stress, travel and member ratios across both load cases.
The [replay](transfer_score.py) keeps the oracle outside the search policy.

Report percentage-point differences with paired percentile 95% intervals.
Use the same 10,000 bootstrap weight vectors across cells. A comparison
between cells counts only families feasible in both. The three seeds are
repeated measurements of one family. Intervals describe family sampling
uncertainty with these fitted models and do not account for selecting
among multiple secondary comparisons.
