# Westergaard (1933): water pressures on dams during earthquakes

Route: `/research/benchmarks/westergaard-1933`. Catalogue area: `seismic` (seismic and dynamics). Research, not a design
tool. The production engine's 3D linear solver (`solve_3d`) and modal analysis (`solve_modal_3d`) carry a plane-stress
slice of the paper's gravity dam, made of the engine's three-node shells; the paper's pressure formulas are closed forms
evaluated in the page. No engine code was changed.

## Source

H. M. Westergaard, "Water pressures on dams during earthquakes", Transactions of the American Society of Civil
Engineers 98 (1933) 418-433, Paper No. 1835 (first published in Proceedings, November 1931), doi:10.1061/taceat.0004496.
Read in full from the scan of volume 98 at the Internet Archive (item
`sim_american-society-of-civil-engineers-transactions_1933_98`, pp. 418-433). The discussion printed after the paper
(von Kármán, Bauman, Rowe, Prandtl, Pearce, Brahtz and Heilbron, Bakhmeteff, Mononobe, and the author's closure) was
not used. The catalogue summary is left empty.

What the page takes from the paper, all in `reference-results/paper-data.json`:

- The constants of Eqs. 10 (k = 300 000 lb/in², w = 62.5 lb/ft³, g = 32.2 ft/s²), concrete of 144 lb/ft³ (p. 433) and
  E = 2 000 000 lb/in² (p. 419).
- Eqs. 9, 12, 13, 22, 24, 29-33, 35-39, 40-50, 53 and 54.
- Table 1 (p. 426), Table 2 (p. 428), and the values of the text: v_s = 4718 ft/s, p = 3.13 ton/ft² for the
  preliminary study, the quarter wave of 1180 ft at T = 1 s, r = 0.1450 ft, p(h/2) = 0.814 p0 at h = 600 ft and
  T = 4/3 s, K = 0.0255, b = 7/8 √(hy), b′ = 0.38 √(hy), and the beam period T0 = H² / (2000 B) with 1/8 s at
  H = 200 ft, B = 0.8 H.

## What is computed

- **The dam** (`model.py` → `engine/tests/benchmarks/westergaard_1933.json`): a triangle with a vertical up-stream face,
  height H equal to the depth h, base B = 0.8 H, a one-metre slice meshed in 24 rows of 12 columns (row j at height
  H j / 24, 13 equally spaced nodes across, a fan of triangles to the crest): 564 triangles, 313 nodes. Every triangle
  starts with a horizontal edge so the engine's local stress axes are the global ones. E and the unit weight are the
  paper's; Poisson's ratio 0.2 is ours. The base is fixed; every other node keeps its two in-plane translations and the
  drilling rotation, which the engine's shell carries with a penalty G t / 1000 against the membrane's own rotation.
  Masses are the engine's (a third of each triangle to its nodes).
- **Loads**, as nodal forces per metre of dam: the weight (each triangle's to its nodes), the hydrostatic pressure, the
  dam's inertia at α = 1 (the weight turned horizontal) and Westergaard's pressure of Eq. 31 at α = 1, integrated
  exactly against the linear shape functions of each face segment with 20 000 terms. The page adds the four with
  1, 1, α f and α f, where f runs from −1 (the dam at its up-stream extreme) to +1 (down-stream, when the paper's
  pressures and the dam's inertia peak together, p. 431).
- **Base stresses**: the resultant of the base reactions (drilling moments included) read as a linear stress
  (N / B ± 6 M / B², the gravity method). The engine's own stresses near the heel are not used for it: an elastic dam
  fixed on a rigid base has a stress singularity at that corner.
- **Modes**: the three lowest, with the slice alone and with the body of water of Fig. 3 (b = 7/8 √(h y)) lumped on the
  face as horizontal mass, integrated exactly against the shape functions.
- **A slender wedge** (B = 0.1 H, 160 rows of 6 columns) for the first period against the paper's beam formula.
- **The paper's closed forms**, in its own units, summed backwards to 200 000 terms.

The page runs the same engine calls live in the browser for any depth (30-250 m) and period (0.5-3 s); α only scales
the earthquake cases. Past resonance (h > v_s T / 4, c₁ imaginary) the series does not apply and the page says so.

## References

`reference.py` (standard-library Python, no engine code) gives:

1. Table 2 for small h, 200, 600 and 800 ft, Table 1 by Eqs. 29 and 30, and the values of the text;
2. the slice assembled again from the case file with the engine's element in its plane (constant-strain membrane plus
   the drilling penalty, three degrees of freedom per node), factored by a banded Cholesky; the four load cases (face
   displacements, crest, base reactions);
3. the three lowest modes, empty and with the water, by subspace iteration with Rayleigh-Ritz steps and Jacobi
   rotations.

Values that pass through sines, cosines or square roots are written to ten significant digits in both files, so they
regenerate identically on any platform's libm.

## Agreement

| Check | Observed | Tolerance |
|---|---|---|
| Face and crest displacements and base reactions of the four load cases | 2.6e-10 | 1e-8 |
| Base reactions against the loads (forces and moments about the heel) | 3.6e-14 | 1e-9 |
| Periods and face shapes of three modes, empty and with water | 8.5e-11 | 1e-8 |
| Slender wedge (B = 0.1 H) against T0 = H² / (2000 B) | 0.5 % | 2 % |
| Base shear and moment of Eq. 31 from the engine's reactions against Eqs. 37 and 39 | 3.6e-10 | 1e-8 |
| The paper's closed forms in the engine test against reference.py | 3.4e-10 | 1e-9 |

`published_comparison.json` holds 54 printed values: the 41 of Table 2, the five of Table 1 and eight of the text. The
tolerance is half a unit of the printed last digit (for 1180 ft, printed to three figures like the other values in the
text, half a unit of the tens; for 157 600 and 397 600 ft·ton/ft, rounded to hundreds, half a unit of the hundreds).
Items 4 and 6 at 600 ft come from the engine's base reactions. Items 7 and 8 are the paper's chain from its printed
item 5 (C = 15 M0 / (4 α h³), Eq. 43) and item 7 (K, Eq. 47), with the spread that the rounding of the printed input
allows added to the tolerance. 50 rows pass. Four do not, and stay on the page as failures: item 5 for small h, 200
and 600 ft (relative differences 4.5e-5, 4.9e-5 and 2.5e-5 against tolerances of about 7e-6) and item 1 at 800 ft
(2.6e-5 against 1.8e-5). The paper does not say how many terms it summed; the summed series give the printed digits of
items 1, 3 and 5 in every other column, including item 5 at 800 ft. For this reason the catalogue entry keeps
`reproduced_published_results: false`.

## Results

At h = 600 ft (182.88 m) and T = 4/3 s: the slice's first periods are 0.546, 0.238 and 0.209 s empty and 0.765, 0.331
and 0.214 s with the water of Fig. 3, against the paper's T0 = 0.375 s for the same H and B. The gravity method on the engine's base resultant gives −1.33 MPa at the heel and
−2.81 MPa at the toe with the reservoir at rest, −0.42 and −3.72 MPa at α = 0.1 (down-stream extreme), and zero at the
heel for α = 0.146.

## Limits

- The pressures are the paper's: a rigid dam with a vertical face, a reservoir of infinite length and constant depth,
  harmonic horizontal shaking in one direction, no vertical shaking.
- The engine's dam is a two-dimensional slice of a triangle on a rigid base: no uplift, cracking, joints, foundation
  flexibility, or the arch action of a curved dam such as Hoover Dam. The water's body enters the modes only, as
  horizontal mass; the page does not solve dam-water interaction.
- Poisson's ratio is ours.

## Reproduce

```bash
python3 -I research/benchmarks/westergaard-1933/model.py
python3 -I research/benchmarks/westergaard-1933/reference.py
make test.engine.targeted TEST=solver FILTER=westergaard_1933
```

With `WESTERGAARD_1933_VALIDATION_OUT`, `WESTERGAARD_1933_PUBLISHED_OUT` and `WESTERGAARD_1933_REPLAY_OUT` set, the test
rewrites `VALIDATION.json`, `reference-results/published_comparison.json` and `results/stabileo_results.json`.
