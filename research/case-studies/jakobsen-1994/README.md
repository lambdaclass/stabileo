# Jakobsen and Rosendahl (1994): Sleipner A, the shear the coarse mesh missed — first version

Route: `/research/case-studies/jakobsen-1994`. Catalogue area: `case-studies`. Research, not a design
tool. The production 3D linear solver (`solve_3d`) with the DKT+CST shell triangles used in plane
stress, and the production discretization estimate (`estimate_discretization_3d`); no research
solver and no change to the engine.

## Sources

The catalogue entry is B. Jakobsen and F. Rosendahl (1994), "The Sleipner platform accident",
Structural Engineering International 4(3):190–193, doi:10.2749/101686694780601971. We could not
read it, and Crossref has no abstract, so the catalogue summary is empty and no number here comes
from it. Every fact and number comes from two free sources, transcribed by hand with their place in
`reference-results/paper-data.json`:

- **Collins**: M. P. Collins, F. J. Vecchio, R. G. Selby, P. R. Gupta (2000), "Failure of an offshore
  platform", Canadian Consulting Engineer (a condensed version of their August 1997 Concrete
  International paper): the accident (23 August 1991, Gandsfjord, about 5 m short of the
  deck-mating depth), the structure (110 m, 24 cells of 12 m radius, 4 shafts, 32 tricells), the
  reinforcement (25 mm bars at 170 mm, 12 mm stirrups that stopped just below the failure, a T-headed
  bar about 1 m long across the joint), the two design errors (shear underestimated by the global
  finite element analysis, shear strength overestimated by the sectional design, which predicted
  failure at 120 m of head), the University of Toronto nonlinear analyses (failure predicted at 62
  m against the estimated 65 m, 14 analyses, about 20 m more with longer T-headed bars or continued
  stirrups), 70 m required and 105 m with a factor of 1.5, 180 million US dollars for the structure
  and about 700 million in total.
- **NAFEMS**: Ramsay Maunder Associates (2016), "The Sleipner incident: a computer-aided catastrophe
  revisited", NAFEMS Benchmark Challenge 06, challenge (NBC06) and response (NBR06r02): the model
  (Fig. 1: a symmetric sixth of a tricell, point coordinates, five four-node elements, pressure
  faces, symmetry lines, E = 30 GPa, ν = 0.2, unit pressure), the hand values (Table 1: shear 2.5,
  moment 2.083, axial 1.11), the nodal-force resultants of the basic mesh (Fig. 12: 1.416, 2.5,
  1.562) and their converged values (Fig. 13: 1.21, 2.5, 1.82 at 32 elements per edge), the Gauss
  point shear of the basic mesh (p. 13: 2.2727, extrapolated to the design section 2.5), the
  distorted mesh like the original (Fig. 18: 48 % at the Gauss point's section, 62 % at the design
  section), the inquiry's "some 45 %", no one injured, about 700 million dollars.

## The model (`model.py` → `engine/tests/benchmarks/jakobsen_1994.json`)

NAFEMS's sixth of a tricell in plane stress, m, kN, MPa, one metre of wall height, 1 kPa on the
tricell faces (7–3 and 3–8); every result scales with the pressure.

- **Mesh**: NAFEMS's five blocks (stem, three joint blocks, half the wall) refined n × n by bilinear
  maps, n = 1, 2, 4, 8, 16, 32; every small quadrilateral is split along its first diagonal into two
  triangles. The engine solves them as its DKT+CST shell (`plates`), whose in-plane part is the
  constant-strain triangle; out-of-plane translation and rotations are held, the drilling rotation
  is free.
- **Skew** (ours): point 4, the bottom of the joint–wall boundary, moves along the wall's bottom face
  by thickness × tan θ, θ = −30° … +30° in steps of 5°; positive towards midspan, as the slanted
  boundary in NAFEMS's version of the original mesh.
- **Supports**: symmetry along the stem's centre line (6–11–5–7) and at the stem's cut end (6–1) as
  `linearMPC` constraints on the normal displacement (point 6, on both, is pinned), and u_x = 0 on the
  midspan line (8–9). NAFEMS gives the coordinates to five decimals, so its points on the two lines
  through point 6 are off them by up to 8 µm; `model.py` projects them onto the lines. Without that,
  point 5 sits 4 µm off the line between 11 and 7, and PRO refuses the exported mesh (its plate
  outline drops the nearly collinear point, then the outline's area disagrees with the triangles').
- **Why not the four-node shell**: on this mesh the production solver withholds MITC4 results
  (SH-MITC4-DISTORTION, issue #798): the joint's distorted quadrilaterals carry in-plane bending,
  where they can be about ten times too stiff. A check records that refusal.
- **Water head** (page only): p = ρ g h with ρ = 1025 kg/m³ (ours) and g = 9.81 m/s²; 65 m is the
  failure head Collins gives.

## What is read

- **Shear read from the first column**: the first column of wall elements next to the joint; for
  each pair of triangles its area-averaged global τxy times its share of the thickness, summed. This
  is what a stress post-processor reports as the section's shear.
- **Exact shear at the column's centre**: p (x_mid − x̄), x̄ the column's area-weighted centre.
- **Axial force and moment at the wall end**: from the reactions on the midspan line (the nodal
  forces), A = Σ R_x and M = p l²/2 + Σ R_x (y − y_c), l = 2.5 m.
- **Error estimate**: the engine's Zienkiewicz–Zhu recovery, global relative energy-norm error and
  the local indicator per triangle.

## The reference (`reference.py` → `reference-results/hand-statics.json`)

Standard-library Python, no engine code: the wall-end shear by statics (p l = 2.5 per kPa),
NAFEMS's hand moment p l²/3 and the axial force of their Fig. 4 equation (1.107), and the statics of
a column with vertical sides: a virtual displacement equal to 1 left of the column, 0 right of it and
linear across it is in the finite element space, so the column's average shear stress times the
thickness equals the load beyond its centre line, p (l − w/2) for a column of width w = l/n, for any
conforming element. The first two columns' readings extrapolated to the wall end give p l.

## Checks (`engine/tests/benchmarks/jakobsen_1994.rs` → `VALIDATION.json`)

The test solves every mesh at every skew (78 runs) and estimates each.

| Check | Tolerance | Why |
|---|---|---|
| Applied load + reactions + linear-constraint forces, every run | 1e-9 of the load | equilibrium; observed 2e-11 |
| First-column reading vs p (l − w/2), unskewed meshes | 1e-3 of the wall-end shear | exact for a membrane; the shell's Hughes–Brezzi drilling stabilization (γ = G t / 1000) also works on the virtual field; observed 5.6e-5 |
| First two columns extrapolated to the wall end vs p l | 1e-3 | as above; observed 1.0e-4 |
| The basic mesh as MITC4 shells is refused (SH-MITC4-DISTORTION) | 0 | the production guard of issue #798 |
| Axial force and moment, change from 16 to 32 elements per edge | 1 % | convergence of the nodal-force resultants; observed 0.6 % |
| Edges used by one quadrilateral only, every mesh and skew, vs 10 n | 0 | the refined blocks join without cracks (node merging) |
| 32 per edge, every skew: axial force and moment vs NAFEMS's 1.21 and 1.82 | 1 % | the claim the page makes; observed 0.99 % (moment at −30°) |

The constraint forces of a `linearMPC` come back as one value per constraint, on the DOF the engine
eliminates (here the term with the larger coefficient); the test scales it by the constraint's normal to get the force vector. The engine's own
`equilibrium` summary leaves those forces out and reports `equilibriumOk: false` for this model.

Observations (not checks): the basic mesh reads 50.0 % of the wall-end shear and 32 elements per edge
98.4 %. At −30° of skew the basic mesh reads 17.7 % below the exact shear at the column and 56.2 %
below the wall-end shear; with 4 elements per edge, 37.6 % and 41.8 %. Refining a skewed mesh does
not cure the reading: with 32 elements per edge it reads 35 % of the wall-end shear at −30° and
126 % at +30°, since the column keeps its slant and the virtual displacement then also works on the
normal stress along the wall. The nodal-force resultants are within 1 % of NAFEMS's converged values
at every skew. The estimated error is 52.9 % on the basic mesh and 14.8 % at 32 elements per edge,
highest in the wall next to the joint and at midspan, where the moment peaks.

## Comparison with NAFEMS (`reference-results/published_comparison.json`)

| Row | NAFEMS | Stabileo | Tolerance | Why |
|---|---|---|---|---|
| Average shear stress of the basic mesh's wall element, 1 kPa | 2.2727 (p. 13) | 2.27271 | 5e-5 | NAFEMS prints four decimals; both elements read the exact average of a column with vertical sides |
| Wall-end shear from two element readings | 2.5 (p. 13) | 2.49974 | 0.0025 | 1e-3 of 2.5, the drilling stabilization as in the checks |
| Wall-end axial force, 32 elements per edge | 1.21 (Fig. 13) | 1.2132 | 0.0056 | the label's rounding (0.005) plus our own change from 16 to 32 elements per edge, since the elements differ |
| Wall-end moment, 32 elements per edge | 1.82 (Fig. 13) | 1.8218 | 0.0162 | as above |

Not compared: the basic mesh's nodal-force resultants (Fig. 12), which belong to NAFEMS's
one-point four-node element (ours are 1.053 and 0.787, against 1.416 and 1.562); the 48 % and 62 %
of their distorted mesh, which is not ours and whose error depends on the element; and the
inquiry's "some 45 %", which concerns the original global model. The page quotes them as context.

## Replay (`results/stabileo_results.json`)

`grid`: for every skew and mesh, the first and second columns' readings and centres, the axial
force, the moment and the estimated error (6 decimals). `replay`: unskewed meshes of 1 to 16
elements per edge, τxy per triangle (4 decimals) and the local indicator (0.1 %). The page replays
the refinement, and its vitest solves in WASM and matches the native runs.

## Limits

- Linear elasticity: no cracking, no reinforcement, no stirrups or T-headed bars, none of the
  nonlinear shear failure the Toronto analyses captured, no code shear rules.
- NAFEMS's idealized geometry with straight walls, not the as-built platform; plane stress, the
  head applied as a uniform pressure. The global model of the base is not modelled.
- Constant-strain triangles bend poorly: each triangle's own shear stress is far off (the two
  triangles of a quadrilateral can have opposite signs), and only the pair's average reads the
  column statics. The skew is one way to distort the mesh, not the original mesh.

## Run it

```
python3 -I research/case-studies/jakobsen-1994/model.py
python3 -I research/case-studies/jakobsen-1994/reference.py
JAKOBSEN_1994_VALIDATION_OUT=$PWD/research/case-studies/jakobsen-1994/VALIDATION.json \
  cargo test --release --manifest-path engine/Cargo.toml --test solver jakobsen_1994 -- --nocapture
```
