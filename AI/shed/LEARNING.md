# Structural learning dataset v1

Can a ranker select a light passing design with only three candidate checks?
The [exporter](learning_data.py) keeps complete briefs together. The
[scorer](learning_score.py) asks for rankings before opening any target file.
Use the same files and budget for a physics rule, supervised model or JEPA.

See the [fixed-budget benchmark](BENCHMARK.md) for the graph models, physics baselines and saved rankings.

## Reproduce

From the repository root with Python and NumPy from the AI environment, run

```sh
export OPENBLAS_NUM_THREADS=1
python3 AI/shed/learning_data.py
python3 AI/shed/learning_score.py --split validation --budget 3
python3 AI/shed/test_learning_data.py
```

The exporter writes to `AI/runs/shed/learning-v1/` and refuses to replace
existing data. For another run use `--out PATH` and pass that directory
to the scorer with `--root PATH`. The generated files stay outside Git.
The manifest gives counts, units, thresholds, sources, NumPy version and SHA-256
checksums. Use a single BLAS thread for these small matrices. No Rust build,
training or scheduler is needed.

## Sampling and isolation

Take the first 64 train, 16 validation, 16 test and 16 long-span briefs
from [the existing deterministic cohorts](catalogue.py). Each brief has the
same 15 choices, one web from each of five families crossed with three
tube schedules. Those choices include the five zero-lift axial controls in
[the tube study](TUBES.md). They are a deliberately small catalogue, so the
minimum only applies to these choices. The long split uses 33–37 m spans,
outside the 24–32 m range in the other planar splits.

The 33 [spatial layouts](SPATIAL.md) share one reference brief. Keep this
separate for regression. A single spatial brief cannot measure generalization.
Freeze model choices on validation before evaluating test or long. Never split
a brief by candidate, member, or load. The existing cohorts are shared with
other shed experiments, so check their use when importing pretrained models.

## Read and score

Each gzip JSON Lines file has one record per brief. Join inputs and targets
on brief ID and candidate key. Candidate keys are local to a brief.
From `AI/shed/` the following example uses only training data and validation.

```python
from learning_data import OUT
from learning_score import records, score, rank_mass

for x, y in zip(records(OUT, "train", "inputs"),
                records(OUT, "train", "targets"), strict=True):
    assert x["id"] == y["id"]
    original = x["candidates"][x["control"]]
    for key, proposal in x["candidates"].items():
        response = y["candidates"][key]
        # Train on original, proposal and response here.

print(score(OUT, "validation", budget=3, rank=rank_mass))
```

A ranking function receives one input record and returns a permutation of
its candidate keys, best first. Each shortlisted candidate costs one check
covering both loads. This simulates a verification budget using cached labels.
The baseline sorts by mass computed from graph geometry and areas. At three
checks per validation brief it found a lightest passing choice on 6 of 16
briefs. All 16 had at least one passing choice. Report infeasible briefs
separately. Predictions belong in separate model outputs keyed by run, split,
brief and candidate so they cannot leak into the shared inputs.

## Record contract

- Inputs carry the brief, source, control ID and candidates. Each candidate
  contains its complete graph, applied nodal loads including self-weight, and
  edit relative to the control. Replace the web and tube schedule for planar
  designs or set lower X boundaries in metres for spatial designs. Controls
  are DDDDD-0 and the spatial layout without lower bracing.
- Graph lists use explicit one-based IDs. Coordinates are metres, forces kN,
  elastic modulus MPa and section areas square metres. Planar trusses use
  x and z only. Their solver input's placeholder inertia has no axial effect.
  Use the tube dimensions in the edit for physical section geometry.
- Targets contain mass, per-load results, member forces, capacities, utilization,
  governing members, failed checks and outstanding checks. Tension is positive.
  Both sources apply a 45 mm vertical limit and curve c axial screen with
  assumed effective length equal to node spacing. Planar cases also check
  160 MPa stress. Spatial cases check global buckling above 1 and retain
  solver warnings. Only pin-ended members receive spatial axial checks.
- The planar adapter uses the NumPy equilibrium solution. Tests compare five
  controls against saved Rust results. The spatial adapter recomputes the
  dense solution against the saved audit. Individual candidate results have
  research scope only. All records set `eligible_for_design` to false.
- Computational cost records the number of load cases. Batching and saved
  results preclude a per-candidate wall time. Elapsed seconds and fabrication
  cost are null because neither was measured. Do not interpret them as zero.
