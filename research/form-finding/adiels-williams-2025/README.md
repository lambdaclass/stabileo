# Adiels and Williams (2025): zero-length spring surfaces

Emil Adiels and Chris J. K. Williams, "Weingarten surfaces, the Codazzi equations and the membrane
theory for the formfinding of tension structures, shells and vaults", International Journal of Space
Structures 40(4): 242–269, 2025. doi:10.1177/09560599251388389 (open access, CC BY 4.0).

Research, not a design tool.

## What is reproduced

- **The authors' sketch.** `QuadrilateralMinimalSurface.pde` (Processing) builds a net of
  zero-length springs (tension coefficient 1) inside a diamond bounded by four constant-tension edge
  cables (T = 5a) running to four supports on a hyperbolic paraboloid. Its springs run along x and y
  and reach the cables at 45°, so its result corresponds to **Figure 15** (minimal surface with
  principal curvature coordinates), not Figure 13.
- **Figure 13**: the same boundary with the net turned 45°; one family of springs runs along each
  cable, the other meets it at 90°.
- **Figure 14**: the Figure 13 net with the edge shear kD/(2l) of equation (11) on every cable node,
  l being the length of the node's inner spring. Equilibrium only; the paper gives no numbers.
- **A prestressed cable net after Figure 17**: our own layout (square net, masts through rings,
  scalloped constant-tension edge cables between eight anchors). Not the paper's geometry.
- **A hanging shell after Figures 1–4**: zero-length springs, film triangles with isotropic stress
  t(z) = −c + w z and self-weight w per unit area (section "Zero-length springs plus a variable
  isotropic membrane stress" and "Numerical strategy"), free edges as openings, shown inverted.
  Constant tension coefficients only; the position-dependent coefficients of Figures 1 and 2 are not
  reproduced.

## How it is solved

`src/net.rs`: a general net (constant tension-coefficient springs, constant-tension cables, film
triangles whose nodal forces are −t/2 n × (opposite side), self-weight, edge shear) solved by
dynamic relaxation with viscous damping and a fictitious mass per node equal to its stiffness bound,
updated every iteration. `src/newton.rs`: Newton on the same equations for spring and cable nets
(tangent q I for springs, (T/L)(I − ttᵀ) for cables) factorized with the engine's sparse Cholesky,
with a line search on the convex energy ½qL² + TL. `src/metrics.rs`: (E − G)/(E + G) and F/(E + G)
per grid cell, the twist ratio |f| / (|f| + (|e| + |g|)/2) from second differences along the springs,
a mean-curvature index |H| / max(|H|, √(H² − K)) from a least-squares quadratic fit to each node's
5 × 5 neighbourhood (independent of the springs), and the smallest principal membrane stress.

In the browser bundle (`wasm/src/lib.rs`), spring and cable nets hand over to the Newton solve once
the relaxation residual is below 0.1 (retried at a tenth of the residual if it fails), and a warm
start from the previous shape that has not converged after 8 000 iterations restarts from the cold
initial state. The validation runs relaxation and Newton separately. The worker records the shape
at iterations growing by 12 % each, so the page can play back how any run formed; the precomputed
replay (`src/bin/reproduce.rs`) records the sketch on the stepSize 1 grid the same way, at 22 %.

`src/export.rs` writes the Stabileo model: every member a frame of steel tube, pinned supports, and
1 kN/m² of surface spread to the nodes by tributary area (the film triangles for the hanging shell,
the grid cells for the other cases). `tests/export.rs` checks that every case carries that load.

## Reference run

`reference/` holds our harness: `PStub.java` (Processing's `random(low, high)` and `randomSeed`,
drawing calls as no-ops), `preprocess.py` (Processing's literal rule, `color` → `int`) and
`Driver.java` (seed, `setup()`, `draw()` until the largest nodal movement over 50 frames is below
10⁻¹¹, then RIGHT so the sketch writes its DXF; a run that hits the draw limit first writes
nothing and fails). The sketch's numerical code is compiled unchanged. The `.pde` files are not in
this repository; `reference-results/MANIFEST.json` records their hashes.

    bash reference/run_reference.sh <folder with the .pde files> reference-results

Rerun on 17 December 2026 with the same JDK, both outputs matched the committed ones in every field
but `seconds`, the wall time, so a rerun always changes their SHA-256. The script prints the new
hashes and the JDK, and each run's draws and time; `MANIFEST.json` is updated by hand from them
(`files_sha256`, `runs`, `java`, `platform`, `date`), and CI checks the committed outputs against it.

## Results (VALIDATION.json, written by `tests/validation.rs`)

| Check | Observed | Tolerance |
|---|---|---|
| Processing seed 1 vs Stabileo, largest nodal distance / a (9 940 nodes) | 2.8 × 10⁻¹¹ | 10⁻⁹ |
| Processing seed 2 vs Stabileo, largest nodal distance / a | 2.8 × 10⁻¹¹ | 10⁻⁹ |
| Processing shape in our force model, residual | 3.4 × 10⁻¹⁰ | 10⁻⁹ |
| Newton vs relaxation, largest distance / a | 2.9 × 10⁻¹¹ | 10⁻⁹ |
| Paraboloid start vs random start; seed 7 vs seed 1 | 4.8 × 10⁻¹¹; 5.7 × 10⁻¹¹ | 10⁻⁹ |
| Fig. 15 RMS twist ratio (0 = principal lines) | 0.0069 | 0.1 |
| Fig. 13 1 − mean twist ratio (0 = asymptotic lines) | 0.011 | 0.1 |
| Fig. 13 springs at the cable, largest \|cos\| | 6.1 × 10⁻⁴ | 10⁻³ |
| Fig. 13 cable normal curvature / cable curvature | 1.6 × 10⁻¹¹ | 10⁻⁶ |
| Fig. 15 RMS (E − G)/(E + G), F/(E + G), H index fall at every refinement (largest ratio) | 0.87, 0.93, 0.87 | 1 |
| Hanging shell, compressive part of the smallest principal stress | 0 | 0 |
| Production `solve_3d`, inverted shell as a frame gridshell: reaction balance | 8.8 × 10⁻¹⁵ | 10⁻⁸ |

The distance tolerance 10⁻⁹ a sits one order above the relaxation's stopping tolerance (residual
10⁻¹⁰); the equilibrium is unique because the energy is convex, so the start does not matter. The property tolerances 0.1 separate the two
ends of the twist ratio (0 principal, 1 asymptotic); 10⁻³ and 10⁻⁶ sit above discretization and
round-off for the right angle and for the cable equilibrium. Refinement (n = 59, 99, 139, 179) lowers
the interior RMS of (E − G)/(E + G) from 0.049 to 0.027, F/(E + G) from 0.012 to 0.0091 and the
mean-curvature index from 0.053 to 0.028, about as h^0.55; the largest values stay near the two sharp
tips. Agreement with the authors' code is not experimental validation.

Observed only: the inverted shell as a steel-tube gridshell under its form-finding weight has
max |M| / (max |N| · r) = 0.83, against 1.8 for z = rise (1 − x²/a²)(1 − y²/b²) on the same plan grid
and supports. A bar gridshell is not the paper's membrane. Above w · a / k ≈ 0.7 (c = 0.3) the hanging
shell has no equilibrium with tensile principal stresses.

## Running

    cargo test --release --test validation                 # checks; WRITE_VALIDATION=1 rewrites VALIDATION.json
    cargo run --release --bin reproduce -- results/stabileo_results.json
    bash wasm/build.sh && node wasm/check.mjs ../../../web/public/research-wasm/adiels-williams-2025

The page is `/research/form-finding/adiels-williams-2025`, in every language of Research.

## Credits and permission

Method: Emil Adiels and Chris J. K. Williams (2025), cited above; the paper is open access under
CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/). We quote no text and reuse no figure from
it: every figure on the page comes from our own runs.

Sketch: Chris Williams sent `QuadrilateralMinimalSurface` to Stabileo by e-mail on 16 November 2026,
copied to Emil Adiels, inviting us to implement the paper and convert the sketch to Rust. The
archive has no licence file, so the sketch is not redistributed here; the reference harness reads
it from a folder outside the repository. Our Rust code is written from the paper and the sketch's
method, not translated line by line.

Processing: `reference/PStub.java` reproduces `random(float)`, `random(float, float)` and
`randomSeed(long)` of Processing's `PApplet` (processing/processing4, `core`, LGPL 2.1; © The
Processing Foundation, Ben Fry and Casey Reas, Massachusetts Institute of Technology) so that a seeded run draws the same start as the
Processing runtime.
