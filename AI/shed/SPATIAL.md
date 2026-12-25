# Find the lightest bracing layout in six Rust solves

**97 ms to find the same layout as a 1.36 s exhaustive search.** In this 30 m shed experiment a layout with 359 kg more steel still missed the uplift threshold. The useful question was where to put the braces.

The [search](spatial.py) ranks 33 lower bracing layouts by mass, checks uplift first and runs gravity only for layouts that clear uplift. With these loads, four lighter layouts fail immediately. The fifth clears both tests. Every remaining layout is at least as heavy. No neural model is involved.

## What changed

Each row describes two parallel trusses and the steel connecting them. Positions mark the ends of successive X panels along the lower chords. For example, 0, 12, 18, 30 means three crossed panels of lengths 12, 6 and 12 m.

| Lower X panel boundaries (m) | Total mass (kg) | Uplift factor | Gravity factor |
|---|---:|---:|---:|
| No lower bracing | 6,740 | 0.112 | 4.830 |
| 0, 9, 21, 30 | 7,633 | 0.932 | 4.765 |
| **0, 12, 18, 30** | **7,639** | **1.054** | **4.755** |
| 0, 6, 12, 18, 24, 30 | 7,924 | 2.171 | 4.735 |
| 0, 3, 6, 24, 27, 30 | 7,998 | 0.967 | 4.770 |

The factor is the first positive multiplier of the entire applied load vector, including self-weight, in a linearized buckling calculation. For this experiment both factors must exceed 1. Raising the threshold to 2 changes the minimum to 7,924 kg. These are research filters. The 1.054 result is close to the threshold and does not establish a design margin.

## Reproduce

Use the Python environment from the [research pipeline](../README.md) with NumPy and the Rust toolchain. From the repository root run

```sh
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 MKL_NUM_THREADS=1
AI/.venv/bin/python AI/pipeline.py shed-spatial
AI/.venv/bin/python AI/shed/spatial.py --full
AI/.venv/bin/python AI/shed/spatial.py --threshold 2
AI/.venv/bin/python AI/shed/spatial.py --time
AI/.venv/bin/python AI/shed/spatial.py --audit
AI/.venv/bin/python AI/shed/test_spatial.py --live
```

The first command after the exports locates or builds the release solver. For a custom target directory, export `SOLVER` pointing at the built `solve_json` before invoking the standalone scripts. Reports go to `AI/runs/shed/spatial*.json`. The default search records only the cases it actually solved. Use `--full` to inspect every alternative. Use `--audit` for the independent comparison.

### Timing

[Seven paired trials](../reference/shed-spatial-timing.json) on one local CPU quota alternated the order of the two methods. The median fell from 1,356.3 ms for 66 Rust buckling solves to 96.7 ms for six. Time includes reading the saved planar seed, building models, starting each Rust process and parsing results. It excludes the earlier planar search, compilation, Python startup, printing, report writing and the separate numerical audit. Five additional launches of the standalone script including Python startup and report writing took a median of 173 ms for the ordered search and 1,426 ms for the exhaustive search. Timing and solve counts depend on the brief and threshold.

### Scope and verification

- Start from the zero-lift XDDDD [tube study](TUBES.md) with 139.7 × 5 mm chords and 114.3 × 4 mm webs. Place the trusses 6 m apart. Use continuous frame chords, pin-ended axial webs, roof ties, crossed roof panels and crossed end planes. Add lower X panels and transverse ties at their internal boundaries. All connecting members use 114.3 × 4 mm tubes. Crossings have no shared node.
- Each truss has a pinned left end and a right end free along the span. Both ends restrain lateral and vertical translation. Restrain rotation about the span axis at the left end of each chord. Each truss receives the full planar load pattern. Lump each member's weight equally to its two ends. No lower-plane bracing and the 32 mirrored subsets of interior panel stations form the entire catalogue. All other geometry is fixed.
- The [audit](../reference/shed-spatial.json) solves both loads for all 33 layouts. A [separate dense calculation](spatial_reference.py) assembles elastic and geometric stiffness from the model, integrates bending terms with three-point quadrature, solves its own preload and checks the first factor. Maximum relative factor disagreement was below 3 × 10⁻¹². Static translations agreed within 10⁻⁹ m. Doubling chord subdivisions from two to four per panel changed factors by at most 0.77% and preserved every screening decision at 1. The [tests](test_spatial.py) also check an independent pin-ended column and compare early stopping with enumeration at four thresholds.
- Rust flags `BU-ACCURACY` and `LIN-SECOND-ORDER-UNBOUNDED`. The audit checks numerical agreement for this idealization. The 3D model changes chord continuity and loading, so the planar member checks cannot be carried over. Chord bending and axial interaction, brace member buckling, connections, support resistance, imperfections, nonlinear behavior and design load combinations remain open. Every result records `eligible_for_design: false`.
