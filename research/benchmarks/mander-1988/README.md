# Mander, Priestley and Park (1988): confined concrete — first version

Route: `/research/benchmarks/mander-1988`. Catalogue area: `constitutive`. Research, not a design tool.
The production engine's 2D fibre nonlinear solver (`solve_fiber_nonlinear_2d`) with a new fibre material,
`concrete_mander`, added to `engine/src/element/fiber_beam.rs` for this page.

## Source

J. B. Mander, M. J. N. Priestley and R. Park, "Theoretical stress-strain model for confined concrete",
Journal of Structural Engineering 114(8):1804-1826 (1988), doi:10.1061/(ASCE)0733-9445(1988)114:8(1804).
Read in full from the copy the Canterbury Earthquakes Royal Commission published as document ENG.ASCE.0003
(a 1-bit scan of pp. 1804-1825; p. 1826, the end of the notation list, is not in it). The pages were
rendered with macOS PDFKit (the PDF pages are rotated 270°; a thumbnail render honours that) and read as
images. The references the paper cites are named as it names them and were not read.

What the page takes from the paper, all in `reference-results/paper-data.json`:

- Eqs. 3-8: Popovics' curve, ε_cc = ε_co [1 + 5 (f'cc/f'co − 1)], E_c = 5000 √f'co MPa, E_sec, r; the cover's
  straight line from 2ε_co to zero at ε_sp.
- Eqs. 9-28: the effectively confined core, k_e for circular hoops (Eq. 14), spirals (Eq. 15) and
  rectangular hoops with ties (Eq. 22), the lateral pressures (Eqs. 18-19, 25-28).
- Eq. 29 (equal pressures) and Fig. 4 (unequal pressures) with the worked example of p. 1812:
  f'co = 30 MPa, f'ly = 2.7 MPa, f'lx = 5.1 MPa give f'cc = 1.65 × 30 = 49.5 MPa.
- Eqs. 59-63: the energy balance for the strain at first hoop fracture, U_sf = 110 MJ/m³ (±10 %), the
  unconfined area 0.017 √f'co MJ/m³.
- The cyclic rules (Eqs. 31-52) and the strain-rate factors (Eqs. 53-58) are described on the page and not
  computed.

## What is computed

- **The confinement chain** (`model.py`, and the same in TypeScript in
  `web/src/components/research/mander1988/case.ts`): k_e, ρ_s, ρ_cc, the effective pressures, f'cc and
  ε_cu for any spacing, hoop diameter, f'co, f_yh and axial load.
- **The strength surface.** The paper prints only Eq. 29 and Fig. 4. Eq. 29 is exactly a quadratic
  compressive meridian τ_oct/f'co = a0 + a1 σ_oct/f'co + a2 (σ_oct/f'co)²; the three coefficients follow from
  its constants in closed form (a2 = −9√2 / (b²c), a1 = −√2 − 2 a2 a/3, a0 from the constant term, with
  Eq. 29 written as −a + b √(1 + c x) − 2x). The tensile meridian is a quadratic through the same apex with
  two coefficients, fitted by Gauss-Newton to the 33 points read from the chart's biaxial curve (smallest
  pressure zero; rms 0.0024 in f'cc/f'co). William and Warnke's elliptic interpolation in the deviatoric
  plane joins them. The rebuilt surface implies a uniaxial tensile strength of 0.10 f'co and an equal
  biaxial strength of 1.13 f'co.
- **The energy balance.** Eq. 60 per unit core volume, solved by bisection, with Simpson's rule (2000
  panels) for the confined curve and the bilinear law of the longitudinal steel integrated in closed form.
  Eq. 64, the simplified form, prints the longitudinal steel's integral without the factor ρ_cc that Eq. 60
  carries (ρ_cc A_cc ∫ f_sl dε_c); the page uses Eq. 60.
- **Two columns** (`model.py` → `engine/tests/benchmarks/mander_1988.json`): a circular one, 600 mm, 16
  bars of 20 mm, a 10 mm spiral at 75 mm; a rectangular one, 400 × 600 mm, 10 bars of 20 mm all tied,
  10 mm hoops and ties at 100 mm; 40 mm clear cover; f'co = 30 MPa, f_yh = 420 MPa, axial load
  0.2 f'co A_g; bars bilinear (200 GPa, 420 MPa, 1 % hardening). ε_sp = 0.005 is our choice (the paper
  leaves it to the analyst). The circular section has 384 concrete fibres (rings and sectors) and 16 bars,
  the rectangular one a grid of 448 concrete fibres and 10 bars; core fibres leave out the bars' area.
- **Moment and curvature through the engine.** One fibre element (length 1 m, 3 Gauss-Lobatto points)
  between a rotational spring at each end (10 × the section's initial EI / L) and an axial spring at the
  loaded end (4 × its initial EA / L), with the axial force and equal and opposite end moments applied in
  one load increment. Every fibre then goes straight from zero to its final strain, which for bilinear steel
  is the state of any path along which no bar unloads after yielding. The springs keep the tangent positive
  where the section softens. Broyden iterations on the applied force and moment hit a prescribed curvature
  with the section carrying exactly the axial load (or, in the native test, a prescribed curvature and
  centroidal strain). Curves end at first hoop fracture (the core edge at ε_cu) or, without confinement,
  where the outer face reaches ε_sp. The engine's core material is given no ε_cu: the curves stop where the
  core edge reaches it, so no fibre passes it in any reported state, and the solver's trial states near
  that point stay smooth (a fibre whose stress drops to zero at ε_cu made the outer iteration stall there).

Default results (engine, equal to `reference.json`):

| Column | k_e | f'cc (MPa) | ε_cu | φ_y (1/m) | φ_end (1/m) | μ_φ | peak M (kN·m) |
|---|---|---|---|---|---|---|---|
| circular, confined | 0.960 | 40.16 | 0.0223 | 0.00761 | 0.1219 | 16.0 | 704 |
| circular, no confinement | | | | 0.00754 | 0.0220 (ε_sp) | 2.9 | 693 |
| rectangular, confined | 0.648 | 41.24 | 0.0381 | 0.00701 | 0.2202 | 31.4 | 604 |
| rectangular, no confinement | | | | 0.00694 | 0.0238 (ε_sp) | 3.4 | 598 |

## How it is validated

`reference.py` (standard-library Python, no engine code) evaluates the curves and integrates the same fibre
sections, finding the centroidal strain that carries the axial load by a bracketed root search at every
curvature, and finds first yield and the end of each curve by bisection. `engine/tests/benchmarks/mander_1988.rs`
writes `VALIDATION.json` (16 checks), `reference-results/published_comparison.json` (9 rows) and
`results/stabileo_results.json` (the replay):

| Check | Tolerance | Observed |
|---|---|---|
| Surface against Eq. 29, equal pressures 0 to 0.3 f'co | 1e-12 | 0 |
| Surface against every point read from the Fig. 4 curves left out of the fit (62 points) | 0.025 | 0.018 |
| `concrete_mander` against the Python curve, 7 strains × core and cover × 2 columns, / f'cc | 1e-9 | 1.2e-10 |
| Moments at the reference's 40 states (curvature and centroidal strain), 4 columns, / peak | 1e-6 | < 4e-10 |
| Axial force at those states against the load | 1e-6 | < 2e-9 |
| Confined columns solved as the page does (axial load and curvature prescribed), / peak | 1e-6 | < 1e-10 |
| Strain at the core edge at the reference's first hoop fracture, / ε_cu | 1e-6 | < 5e-10 |
| Curvature at first yield of the lowest bar under the axial load (engine, Illinois method), against the reference's bisection | 1e-6 | 5.6e-11 |

Published comparison: the worked example, 1.6504 against 1.65 (tolerance 0.005, the printed precision) and
49.51 MPa against 49.5 MPa (0.15 MPa); seven curves of Fig. 4 at their last read point against the surface,
within the reading uncertainty of 0.025.

The reading uncertainty: the chart's lines are about 13 pixels wide at the resolution read (0.015 in
f'cc/f'co); reading Eq. 29's own curve the same way places the grid within about 0.01. Points were mapped by
linear interpolation between the neighbouring grid lines, with their tilt; family curves were read halfway
between horizontal grid lines and kept only when clear of vertical grid lines and the only dark run within
0.025 of the surface's prediction for that curve.

Other evidence in `reference.json`:

- *Path.* The reference also marches each column with the steel keeping its history (kinematic hardening,
  return mapping). Both confined columns and the circular one without confinement give the one-increment
  moments to round-off (`pathEffect` ≤ 1e-13). The rectangular column without confinement differs by 1.6 %
  of its peak at its last point, where the section is close to losing the axial load (its axial tangent
  nearly vanishes, and several centroidal strains carry the load at that curvature).
- *Mesh.* Twice as many concrete fibres in each direction change the moments by at most 0.4 % of the peak
  for the confined columns and 1.1 % without confinement (`meshError`).
- The rectangular column without confinement, solved with the axial load prescribed at that last point,
  finds a centroidal strain 1 % of the peak moment away from the reference's; the native test therefore
  checks the columns without confinement at the reference's strains and keeps the load-controlled check for
  the confined ones.

## A note on the paper's strain-rate example

The paper states (p. 1820) that for f'co = 30 MPa at 1 %/s Eqs. 53-58 give +27 % strength, +27 % initial
stiffness and −13 % strain at peak. Eqs. 54, 56 and 58 as printed give D_f = 1.165, D_E = 1.097 and
D_ε = 0.907 at 0.01/s (and 1.278, 1.163, 0.856 at 0.1/s); they reproduce Figs. 8 and 9 for 17.2 and
44.8 MPa. The page does not compute strain-rate effects, so this is recorded here and not compared.

## Run it

```
python3 -I research/benchmarks/mander-1988/model.py
python3 -I research/benchmarks/mander-1988/reference.py
D=research/benchmarks/mander-1988
MANDER_1988_VALIDATION_OUT=$PWD/$D/VALIDATION.json MANDER_1988_PUBLISHED_OUT=$PWD/$D/reference-results/published_comparison.json \
  MANDER_1988_REPLAY_OUT=$PWD/$D/results/stabileo_results.json cargo test --release --test solver mander_1988
```

The page's unit test (`web/src/components/research/mander1988/__tests__/case.test.ts`) checks the
TypeScript chain and fibres against the JSON, solves the columns in the browser engine at the reference's
curvatures, and runs the live march to first hoop fracture.

## Limits

Monotonic loading only. The surface for unequal pressures is rebuilt from the paper, not Elwi and Murray's
coefficients. Moment and curvature of sections, not member rotations (that needs a plastic hinge length the
paper does not give; displacement-based fibre elements localise softening in one element). Bars do not
buckle or fracture; at large curvatures the tension bars are strained far beyond what real bars take (the
page shows the strain). No editor export: the editor has no fibre sections or nonlinear concrete.
