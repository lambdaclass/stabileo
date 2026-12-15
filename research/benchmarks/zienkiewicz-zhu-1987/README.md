# Zienkiewicz and Zhu (1987): a simple error estimator and adaptive procedure — first version

Route: `/research/benchmarks/zienkiewicz-zhu-1987`.
Research, not a design tool. Engine benchmarks track: Stabileo's production discretization-error
estimate (`postprocess::discretization::estimate_3d`, method `zz-spr`) on the production four-node
shell through the production 3D linear solver, with no research solver and no change to the engine.

Citation from Crossref: O. C. Zienkiewicz and J. Z. Zhu (1987), "A simple error estimator and
adaptive procedure for practical engineerng analysis" (the misspelling is in the published title),
International Journal for Numerical Methods in Engineering 24(2), 337–357,
doi:10.1002/nme.1620240206.

## What is checked

The estimator compares the computed stresses with a smoothed, recovered field and calls the
difference the error. Stabileo recovers by superconvergent patch recovery, the later refinement of
the same authors (1992); the 1987 paper averaged at the nodes. The test measures the estimate
against the **true** energy-norm error ‖σ − σ_h‖, integrated from exact stresses at the estimator's
own sample points. The ratio of the two is the effectivity index θ. Two problems
(`engine/tests/benchmarks/zienkiewicz_zhu_1987.json`), both four-node shells loaded in their plane,
E = 200 GPa, ν = 0.3:

- **Smooth:** the Timoshenko–Goodier cantilever, 10 × 2, unit thickness, parabolic shear at the free
  end and the exact displacements held at the fixed end, on 10 × 2 to 80 × 16 elements.
- **Singular:** the L-shaped plate [−1, 1]² without a quadrant, loaded on its outer boundary by the
  tractions of Williams' symmetric corner field, whose stresses grow as r^(λ−1) with λ = 0.5445.
  It is solved on 48 to 3072 elements, uniform and graded toward the corner as x = s^g
  (g = 1 to 3).

## Results (VALIDATION.json, written by `engine/tests/benchmarks/zienkiewicz_zhu_1987.rs`)

| Check | Observed | Tolerance |
|---|---|---|
| Cantilever, every mesh: largest \|θ − 1\| | 0.017 | 0.025 |
| Cantilever, 80 × 16: \|θ − 1\| | 2.7e-4 | 2e-3 |
| Cantilever: \|order − 1\| of the true error in h | 4.5e-4 | 0.02 |
| L-shape, uniform 16 per side: elements with a larger true error than the one the estimate ranks worst | 0 | 0 |
| L-shape, uniform meshes: largest \|θ − 1\| | 0.13 | 0.15 |
| L-shape, uniform: \|rate − λ/2\| in the number of elements | 0.0075 | 0.02 |
| L-shape, 16 per side: true error of the grading the estimate picks over the best one, minus 1 | 0 | 0.05 |
| L-shape, chosen grading: \|rate − 1/2\| | 0.052 | 0.1 |
| L-shape, 16 per side: true error of the chosen grading over the uniform one | 0.49 | 0.6 |

**What the runs show:**
- **Smooth problem:** the estimate is asymptotically exact, θ = 0.983, 0.996, 0.999 and 0.9997.
- **Corner:** the estimate errs on the safe side, θ ≈ 1.13 on uniform meshes, and it points at the
  right element.
- **Uniform meshes:** the error falls only as N^(−λ/2) = N^(−0.27).
- **The adaptive procedure:** estimating each grading on 768 elements and keeping the smallest
  estimate selects g = 2, which also has the smallest true error. The true error halves on the same
  number of elements, and the rate rises to 0.45, near the 1/2 of a smooth problem.

`reference.py` computes λ, the coefficient of Williams' eigenfunction and its residual traction on
the corner faces (1e-16), the cantilever's stress norm in closed form (the test's sampled norm
converges to it) and the rates theory predicts.

## Limits

- **The paper:** we did not have its figures or tables, and none of its numbers are reproduced.
- **Recovery method:** Stabileo recovers by patch recovery, not by the 1987 nodal averaging.
- **Mesh redesign:** the paper redesigns the mesh element by element. Stabileo's production MITC4
  withholds distorted quadrilaterals (known issue #798) and has no local refinement, so the
  "adaptive procedure" here is one parameter, the grading, chosen from the estimate. This is an
  honest proxy for the paper's redesign, not that redesign.
