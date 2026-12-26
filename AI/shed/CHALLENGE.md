# Can we break the winning shed layout?

**Removing one diagonal dropped the first buckling factor from 1.054 to 0.797.** The [original search](SPATIAL.md) checked intact layouts under two loads. This follow-up asks how much extra steel it takes to clear the same numerical threshold after losing a member or a lateral restraint.

![Three lower-plane bracing layouts with the worst missing member marked in red](../reference/shed-challenge.svg)

| Option | Added steel | Worst factor | Cases at or below 1 |
|---|---:|---:|---:|
| Keep the original 0, 12, 18, 30 m layout | 0 kg | 0.797 | 14 / 39 |
| Reconfigure at 0, 9, 15, 21, 30 m | 136.79 kg | 1.396 | 0 / 48 |
| Keep all existing bars and add an X between 12 and 15 m | 145.98 kg | 1.013 | 0 / 45 |

The rows compare intact steel quantities, including transverse bracing. The redesign replaces the lower bracing. Its net increase in mass says nothing about demolition, reuse or installation costs. The add-only result is close to the cutoff. The assumed members can cross without connecting. The comparison excludes joint details, eccentricities and the feasibility of fitting a second X.

**These are numerical experiments.** A factor above one means that the first positive linearized buckling multiplier exceeds the applied study load. The Rust solver flags `BU-ACCURACY` and `LIN-SECOND-ORDER-UNBOUNDED`. Member interaction, connection capacity, actual restraint stiffness, imperfections, nonlinear behavior, load combinations and code compliance remain unresolved. The reports set `eligible_for_design` to false.

## What failed and what changed

The [generator](challenge.py) applies gravity, left-heavy uplift and right-heavy uplift. Only the external roof loads reverse. For each load, run the intact model, release the transverse translation restraint at each of four bearings separately, then remove each lower-plane tie or diagonal separately, including its self-weight. Every case has at most one fault. The two uplift patterns do not span all wind directions. Cases per layout vary with the number of members.

- **Find a counterexample.** In the original layout, losing the diagonal from node 1 to 27 under left-heavy uplift gives the worst factor. All 14 failures involve a missing lower member. Nodes use one-based Rust IDs. The first two lower chords run from 1 to 11 and 23 to 33.
- **Reselect.** Of 33 mirrored layouts, 26 clear all intact loads. Only 23 clear all their challenges. Two lightest survivors weigh 7,775.97 kg each. Their worst factors are 1.077 and 1.396. Break the tie using the larger minimum. See the [complete catalogue summary](../reference/shed-challenge.json).
- **Preserve every existing member.** The [retrofit search](retrofit.py) considers 163 options with one new interior transverse tie, a single diagonal or a crossed pair on existing lower nodes. Try losses of the original end diagonals first, then the other challenges, including loss of each added member. A single failure eliminates that option. Stop only when remaining options are heavier than a complete match. This took 171 candidate-load evaluations across 79 options, plus independent checks. Both lightest matching pairs add the same mass. The pair joining 5–28 and 6–27 has the higher minimum.
- **Audit.** All 1,983 catalogue evaluations and 171 retrofit evaluations have a separate dense preload and eigenvalue calculation, a static Rust check and a refined Rust buckling calculation. Doubling chord subdivisions from two to four left every decision unchanged. The audit stops on a relative eigenvalue discrepancy above 10⁻⁶, a static translation discrepancy above 10⁻⁹ m, a mesh change above 1%, or a changed threshold decision.

## Can a model find the worst missing member sooner?

The [ranking experiment](challenge_rank.py) gives each method an intact left-heavy uplift solution and a budget of one or three removal checks. Count a hit when the smallest tested factor is within 1% of the worst exhaustive result. This is a replay of the solved cases. The models do not select or approve the repair.

| Method | One check | Three checks |
|---|---:|---:|
| Longest member first | 19 / 32 | 24 / 32 |
| Largest endpoint motion magnitude first | 3 / 32 | 15 / 32 |
| Largest difference in endpoint motion magnitudes | 2 / 32 | 18 / 32 |
| Direct prediction | 20 / 32 | 24 / 32 |
| Direct prediction with a JEPA objective | 20 / 32 | 24 / 32 |

There are 320 distinct edits across 32 layouts with lower bars. Transverse reflections are collapsed only after checking their factors agree within 10⁻⁶. All edits of a layout stay together in one of four held-out folds. The two learned methods use the same three seeds, input features and supervised targets. Each predicts the edited log factor and normalized lateral mode magnitudes at eleven stations from the original state, bracing locations and removed endpoints. JEPA adds an embedding target from an exponential moving average of the state encoder, evaluated on the edited state only during training. A three-seed mean ranks the actions.

The longest-member rule ties both models with three checks. All methods still miss some worst cases. These folds share one shed geometry and one uplift pattern. Hold out entire shed briefs and compare the time to find a real threshold crossing before scaling training.

## Reproduce and replay

From the repository root with the [AI dependencies](../requirements.txt), Cargo and the release solver available, run

```sh
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 MKL_NUM_THREADS=1
AI/.venv/bin/python AI/pipeline.py shed-challenge
```

The command runs the catalogue, independent audit, small ranking models, retrofit search, spring diagnostic and regression tests. The 97 ms timing in [the spatial study](SPATIAL.md) covers only the intact search. This command performs thousands of analyses and training. Its working data stays under `AI/runs/shed/challenge/`.

The [report generator](challenge_report.py) exports a pair of inputs for each of `incumbent`, `redesign` and `retrofit`. Each pair has the same load, first intact and then with the controlling fault. Replay them without PyTorch using the built solver. With a custom Cargo target directory set `SOLVER` to the executable path.

```sh
for option in incumbent redesign retrofit
do
  for state in intact challenged
  do
    "${SOLVER:-target/release/examples/solve_json}" --3d "AI/runs/shed/challenge/$option-$state.json" |
      python3 -c 'import json,sys; print(json.load(sys.stdin)["modes"][0]["loadFactor"])'
  done
done
```

Regenerate the illustration from the checked-in summary with `python3 AI/shed/challenge_diagram.py > AI/reference/shed-challenge.svg`.

### Separate spring diagnostic

The [reproducer](spring_report.py) replaces the node 1 transverse restraint with a synthetic 100 kN/m spring under gravity. On the tested engine build the reported spring force equals −k·uy at −0.096514 kN. Individual transverse reactions sum to approximately zero, while the aggregate reaction summary gives +0.096514 kN and flags equilibrium as false. The diagnostic saves `spring-input.json` and `spring-report.json`. It never contributes to rankings or acceptance. The catalogue uses full single releases. The [follow-up study](RESTRAINTS.md) tests finite stiffness separately using a connector to a fixed anchor, with independent checks. The shared reporting issue remains open.
