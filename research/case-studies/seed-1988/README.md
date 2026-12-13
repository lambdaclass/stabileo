# Seed et al. (1987/1988): Mexico City 1985, a lake bed in tune with its buildings — first version

Route: `/research/case-studies/seed-1988`. Catalogue area: `case-studies`. Research, not a design
tool. The production engine's 2D modal (`solve_modal_2d`), harmonic (`solve_harmonic_2d`) and
response-spectrum (`solve_spectral_2d`) analyses; no research solver and no change to the engine.

## Sources

- **The report (the text read).** H. B. Seed, M. P. Romo, J. Sun, A. Jaime, J. Lysmer,
  "Relationships between soil conditions and earthquake ground motions in Mexico City in the
  earthquake of Sept. 19, 1985", Report UCB/EERC-87/15, Earthquake Engineering Research Center,
  University of California, Berkeley, October 1987 (NTIS PB88-178991). Read in full, text and
  every figure, from the free scan in NIST's NEHRP library
  (https://nehrpsearch.nist.gov/static/files/NSF/PB88178991.pdf), rendered page by page.
- **The publication (the citation).** The same authors, "The Mexico earthquake of September 19,
  1985 — Relationships between soil conditions and earthquake ground motions", Earthquake Spectra
  4(4):687-729 (1988), doi:10.1193/1.1585498. The journal version is paywalled and was not read;
  the page cites it as the publication and the report as the text behind every number.
- **NIST Engineering Laboratory**, "Earthquake Mexico 1985"
  (https://www.nist.gov/el/earthquake-mexico-1985), on the NBS-USGS team report NBS BSS 165: about
  10,000 dead and 30,000 injured. The Seed et al. report gives no count of victims.

What the page takes from the report, all in `reference-results/paper-data.json` with page or figure:

- the setting: lake-bed clay at about 40 to 90 m/s over a hard layer of 500 m/s or more (p. 2); the
  heavy damage zone over 26 to 44 m of soil, the major damage in buildings of about 6 to 18 storeys
  (p. 5); a magnitude-8 source about 300 km away (p. 87); the magnitude-7.5 aftershock (p. 15);
- the records: UNAM and Tacubaya about 0.04 g and 0.11 g of spectral acceleration at about 2 s; SCT
  0.17 g and about 1.0 g at about 2 s; CAO 0.09 g and 0.35 g at about 3.5 s (p. 13); CUMV-NS
  (p. 22); the aftershock spectra of the same shape at CAO (p. 15, conclusion 2);
- the soil columns: depth to the hard layer and clay velocity set from each site's natural period
  (SCT 38 m and 75 m/s, CAF 45 m and 64 m/s, CAO 56 m and 60 m/s, unit weight 1.2 t/m³, p. 49) and
  the layers of Fig. 4-1; the clay's modulus and damping against strain (Fig. 5-1, p. 36);
- the average recorded spectra (5 % damping, mean of the recorded horizontal components: two per
  station, six for the three UNAM stations, Fig. 3-3) of UNAM, SCT, CAF and CAO, Figs. 6-1 to 6-4;
- the report's own analyses and their verdicts (SHAKE, Figs. 7-2 to 7-4, Table 8-1, Fig. 8-21),
  cited in the text, not recomputed.

### Reading the spectra

The four spectra were read from the upper plots of Figs. 6-1 to 6-4, each with a single curve:
the scanned pages rendered at 4x, the plot box calibrated on its frame (0 to 5 s, 0 to 1.0 g,
about 830 px per g and 220 px per second), the curve traced column by column (tick marks and the
frame excluded) and averaged over ±0.0125 s about each period from 0.05 to 5.00 s; T = 0 repeats
the first traced value (about 0.04 s). Reading uncertainty: ±0.01 g (the line is about 6 px thick)
and ±0.02 s. Checks against the text: the SCT average peaks at 0.761 g at 2.0 s (Fig. 2-6 draws
the same curve), UNAM at 0.104 g at 0.95 s and 0.10 g near 2.1 s (the text gives 0.11 g for the hill
records), CAO at 0.339 g at 3.55 s (the text: about 0.35 g at about 3.5 s).

## The models (`model.py` → `engine/tests/benchmarks/seed_1988.json`)

Units m, kN, MPa (material modulus), t (mass), s. The case file carries the sites, the spectra, the
frame data and the defaults; the Rust test (`engine/tests/benchmarks/seed_1988.rs`) and the page
(`web/src/components/research/seed1988/case.ts`) build the same models from it.

- **Soil column** (rigid base, unit area). Node 1 at the surface, one node per element down to the
  hard layer; each layer is split into elements of at most 1 m. The base node is fixed; every
  other node is `guidedX` (slides horizontally, no vertical motion, no rotation), so each frame
  member of height h is a spring 12 E I / h³. With E = G = ρ Vs² (ρ = 1.2 t/m³) and I = h²/12 it
  is G/h, the shear stiffness of the layer. Half of each element's mass sits at each of its ends
  as a horizontal nodal mass. Modal analysis gives the site periods. For the amplification the
  harmonic analysis loads every node with fx = m_i (a unit base acceleration, as inertia loads in
  the relative frame) and reads the surface's relative displacement u; the absolute surface
  acceleration over the base's is |1 + ω² u|. The engine's Rayleigh damping is anchored at the
  first two modes with ζ = 3 %, inside the 2 to 4 % Fig. 5-1 gives the clay at small strains.
- **Frames** (ours: the report has no building model). Three bays of 6 m, storeys of 3 m, fixed at
  the ground. Each floor weighs 1.0 t/m² over a 6 m wide strip, lumped at the joints by tributary
  length as horizontal masses (18 t at the ends, 36 t inside). Columns are square, all alike in a
  storey, sized for the floors above an interior column at 8 MPa of gravity stress
  (side = max(0.35, ⌈√(P/σ)/0.05⌉ · 0.05) m): 0.40 m at the base of 3 storeys, 1.10 m at the base of
  25. Beams 0.35 × 0.70 m. E = 22 GPa, Euler-Bernoulli members. Cracked sections: 0.7 of the
  columns' and 0.35 of the beams' moment of inertia. Modal analysis with 12 modes, then the
  response-spectrum analysis on each recorded spectrum (in g, interpolated linearly, ends held,
  g = 9.81), CQC with 5 % damping, no reduction factor: the elastic demand.

## Checks (`VALIDATION.json`, written by the native test)

`reference.py` is standard-library Python with no engine code:

| Check | Reference | Tolerance | Observed |
|---|---|---|---|
| `column-chain` | the same lumped chain by Sturm bisection, first three periods, 7 uniform columns and the 3 layered profiles | 1e-8 relative | 3e-12 |
| `column-quarter-wave` | T = 4H/Vs for the 7 uniform columns (10 to 80 m, 40 to 150 m/s) | 1.2e-3 relative | 1.03e-3 |
| `column-layered-continuous` | the continuous layered column on a rigid base, transfer matrix and bisection | 3e-4 relative | 6.7e-5 |
| `amplification` | the chain's harmonic response with the same Rayleigh damping, complex tridiagonal solve, 97 periods, SCT, CAF, CAO | 1e-6 relative | 1e-8 |
| `amplification-resonance` | the continuous layer with 3 % hysteretic damping, \|1/cos(ωH/v*)\|, at the first period | 5e-4 relative | 4.8e-5 |
| `frame-periods` | the frames assembled in Python, condensed to the floor masses, Jacobi eigenvalues; 3, 6, 9, 12, 16, 20, 25 storeys, both sections, 12 modes | 1e-8 relative | 1.8e-11 |
| `frame-base-shear` | CQC base shear on the four spectra, same frames | 1e-7 relative | 1.3e-11 |
| `frame-roof` | CQC roof displacement (corner joint), same frames and spectra | 1e-7 relative | 2.5e-11 |

Tolerances: the chain against itself is round-off; the chain against the continuous shear beam
carries the lumped-mass discretization, whose leading error in the first frequency is
(π/2n)²/24 for n elements, 1.03e-3 for the 10 m column of ten elements (the largest), below 7e-5
for the report's sites; the harmonic check compares the same damped system; the frames share
members, masses and the spectrum interpolation, so they agree to round-off.

## The report against Stabileo (`reference-results/published_comparison.json`)

| Row | Report | Stabileo | Tolerance |
|---|---|---|---|
| SCT site period, uniform clay 38 m at 75 m/s | about 2 s (p. 13) | 2.0268 s | 10 % (0.2 s) |
| CAO site period, uniform clay 56 m at 60 m/s | about 3.5 s (p. 13) | 3.7335 s | 10 % (0.35 s) |
| Storeys of the largest base-shear coefficient on the SCT spectrum, uncracked | 6 to 18 (p. 5) | 16 | inside the range |
| The same, cracked sections | 6 to 18 (p. 5) | 10 | inside the range |

The report gives the site periods as "about 2" and "about 3.5" seconds and set the clay velocity
from the site period, so the first two rows check that the uniform columns built from its table
reproduce what it read from the records; a 10 % band covers the one significant figure it prints.
The engine's column is the closed form 4H/Vs to 7e-5. With the layers of Fig. 4-1 the same rigid-base
column gives shorter periods (SCT 1.83 s, CAF 2.31 s, CAO 3.08 s): the stiffer silts and clays
near the base, the rigid base and the small-strain moduli all shorten it, and the report itself
reaches the recorded spectra only through equivalent-linear wave propagation with an elastic base.
The page shows those periods and does not compare them. The storey rows are stated as a range
(centre 12, half-width 6) because the report gives a range; the frames are ours, so these rows
show that frames sized by a plain gravity rule land the SCT resonance where the report found the
damage, not that the engine predicts the damage.

## Live page

On load the page autoplays the native replay (`results/stabileo_results.json`): the SCT frames
from 3 to 25 storeys and back to 12, with their CQC displacements and moments, the sweep of the
base-shear coefficient for both sections on the four spectra, and the three report columns with
their modes and amplification. Any control recomputes in the browser with the production WASM: the
frame (modes and CQC on the selected spectrum), the uniform soil column (modes and harmonic
amplification), the layered column of Fig. 4-1 when the depth and velocity are the report's, and,
when the sections change, the whole sweep (23 frames × 4 spectra). The unit test
(`web/src/components/research/seed1988/__tests__/case.test.ts`) solves the same models in the
browser engine and matches the native replay.

"Open in Stabileo" exports the current frame to Basic 2D: members and sections, fixed base, the
floors' mass as horizontal point masses in the mass source and their weight as nodal loads in one
case (mass factor 0), so the editor's modal analysis gives the page's periods.

## Limits

Linear throughout. The soil column has a rigid base (no radiation into the hard layer) and
small-strain moduli; the report's analyses are equivalent-linear with an elastic base. The page
compares the steady harmonic amplification of the column with the ratio of two recorded spectra
only by where they peak: they are different quantities. The spectra are the report's averages of
the recorded components, read from its figures. The frames are generic, fixed at the ground, without
foundation, soil-structure interaction, infill or yielding; their elastic demands on the SCT
spectrum (V/W above 0.5) are far above what such buildings could carry, and the real buildings
cracked and yielded, which lengthens their periods. Nothing here models the failure of a building.
