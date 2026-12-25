# When three changes matter together

The add-only repair passed all 45 [single-fault cases](CHALLENGE.md). In a new sweep it dropped below the buckling threshold seven times. **Every one of those seven cases needed all three changes together.** Restoring the missing brace, restoring the lateral restraint or removing the side load was enough to get back above 1 in the model.

The redesign used about 9 kg less steel than the add-only repair and stayed above 1 in the 130 cases sampled for it. Rearranging the lower bracing could involve considerably more work than adding an X. We did not estimate construction cost.

| Layout | Missing bar tested | Intact at or below 1 | Bar missing at or below 1 | Lowest factor |
|---|---|---:|---:|---:|
| Original | 1–27 | 6 / 65 | 65 / 65 | 0.7661 |
| Add an X | 1–27 | 0 / 65 | 7 / 65 | 0.9818 |
| Rearrange bracing | 1–26 | 0 / 65 | 0 / 65 | 1.3362 |

These are synthetic sensitivity tests. One is the cutoff for the first positive linearized buckling multiplier relative to the full applied load vector. The results give no failure probabilities or code approval. Rust reports `BU-ACCURACY` and `LIN-SECOND-ORDER-UNBOUNDED`. All options remain ineligible for design.

## Replay the strongest example

For the add-only option, keep the left-heavy uplift and self-weight. Apply −90 kN in the transverse direction on the first roof chord, replace the transverse restraint at node 23 with a 100 kN/m spring and remove diagonal 1–27 with its weight. The table gives the first buckling factor for all eight subsets. Parentheses identify the exported input number.

| Add-only layout | Neither change | Softer bearing | Side load | Both |
|---|---:|---:|---:|---:|
| All bars present | 1.4818 (0) | 1.4314 (1) | 1.4584 (2) | 1.5238 (3) |
| Diagonal missing | 1.0127 (4) | 1.0080 (5) | 1.0149 (6) | **0.9818 (7)** |

The [generator](restraints.py) checks all strict subsets of each case at or below 1. It exports the lowest such add-only case whose subsets all cleared the cutoff, alongside its controls. Minimality refers to removing entire changes. Smaller loads and intermediate stiffnesses could also cross the cutoff.

## What we tested

Use the three layouts from the [previous study](../reference/shed-challenge.json). For each, combine two brace states, five forces and thirteen support conditions.

- Test the intact structure and the earlier worst missing bar for that layout. Other losses and other uplift patterns remain untested in this sweep.
- Apply 0, ±30 or ±90 kN along global y at roof nodes 12–22. Each end gets 5% of the total and each interior station gets 10%. These forces are illustrative and have no site calibration.
- Keep all four lateral restraints fixed or soften just one of nodes 1, 11, 23 and 33 to 100, 1,000 or 10,000 kN/m. Leave the other directions unchanged.

The [reference report](../reference/shed-restraints.json) covers 390 cases. We explored candidate loads on this fixture before choosing the grid. This is a search for counterexamples on one geometry. It does not measure performance on unseen buildings or train a model.

## Two spring representations and an independent check

The [spring reproducer](spring_report.py) isolates a reporting issue in the shared solver. In `engine/src/solver/linear.rs`, `build_reactions_3d` includes the transverse force −k·uy at a free spring direction. The aggregate `equilibrium_summary` sums the restrained directions and misses that term. In all 360 finite-spring cases, the direct model reported false equilibrium. The difference between its individual and aggregate y reactions matched that spring force. We preserve the raw flag in each case and exclude that representation from decisions.

For the reported factors, a massless axial connector runs one metre along y from the bearing to a fully fixed anchor outside the truss. Its stiffness is k. The anchor transmits the same transverse force. The reported model must pass Rust's residual and equilibrium checks. The shared solver is unchanged.

For each original mesh we independently sum forces and moments including lever arms, check the spring force and compare both Rust representations with a [dense energy calculation](spatial_reference.py) that adds k to the bearing's y diagonal. Translation tolerance is 10⁻⁹ m and relative factor tolerance is 10⁻⁶. Doubling the chord subdivisions from two to four changed the factors by at most 0.025% relative to the finer mesh and changed no threshold decisions. These checks share the same linearized assumptions.

## Reproduce

From the repository root with the [AI dependencies](../requirements.txt) and Cargo, run the following. The pipeline uses the checked-in single-fault summary and needs no prior training runs.

```sh
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 MKL_NUM_THREADS=1
AI/.venv/bin/python AI/pipeline.py shed-restraints
for file in AI/runs/shed/restraints/control-*.json
do
  printf '%s ' "$file"
  "${SOLVER:-target/release/examples/solve_json}" --3d "$file" |
    python3 -c 'import json,sys; print(json.load(sys.stdin)["modes"][0]["loadFactor"])'
done
```

Set `SOLVER` to the release executable when using a custom Cargo target directory. The same output folder holds `cases.json` and `report.json`.
