# Billah and Scanlan (1991): Tacoma Narrows, the flutter textbooks called resonance — first version

Route: `/research/case-studies/billah-1991`. Catalogue area: `case-studies`. Research, not a design
tool. The production 3D P-Delta solver (`solve_pdelta_3d`) drives an inverse iteration for the
bridge's modes; no research solver and no change to the engine.

## Sources

- **The paper.** K. Y. Billah, R. H. Scanlan (1991), "Resonance, Tacoma Narrows bridge failure, and
  undergraduate physics textbooks", American Journal of Physics 59(2), 118-124,
  doi:10.1119/1.16590. Read in full from a scan (pages 118-124). It gives the argument against the
  resonance account, the single-degree torsional flutter model (Eqs. 3-6), Fig. 3 (Farquharson's
  1:50 full-bridge model, with the model frequency of each mode), Fig. 4 (A2* against U/nB for the
  original deck section, after Scanlan and Tomko 1971), Table I, the deck data (B = 39 ft,
  omega = 2850 lb/ft, r = 15 ft, I = 177 730 kg m^2/m, rho = 1.23 kg/m^3), the torsional frequency
  (12 cycles per minute, 0.20 Hz), the wind on the day (42 mph) and the Strouhal data (D = 8 ft,
  S about 0.11).
- **WSDOT**, Tacoma Narrows Bridge history (https://wsdot.wa.gov/TNBhistory/): the statistical
  profile of the 1940 bridge (2800 ft main span, 1100 ft side spans, sag ratio 1:12, 39 ft between
  cables, 8 ft plate girders, suspenders every 50 ft, towers 425 ft above the piers and 230 ft above
  the roadway, legs 50 ft apart at the base, four struts, 5700 lb/ft for the centre span); the
  diagonal wires placed between the cables and the deck at midspan; the slip of the north cable's
  band at midspan.
- **Song, Kim, Kwon and Choi (2022)**, J. Fluid Mech. 949, A11, doi:10.1017/jfm.2022.748 (open
  access, CC BY 4.0), Table 2 after Arioli and Gazzola (2017): cable area 0.1228 m^2, E = 210 GPa,
  G = 81 GPa, deck moment of inertia 0.15 m^4, deck torsional constant 6.44e-6 m^4, cable mass
  981 kg/m; Sec. 1: 0.60-0.63 Hz vertical and 0.23 Hz torsional, from the 1941 board report.
- **Olson, Wolf and Hook (2015)**, Physics Today 68(11), 64-65, doi:10.1063/PT.3.2991: the change to
  torsion a few minutes after 10 am, the 600 ft section at 11:02, Farquharson's stopwatch count of
  12 cycles per minute, and the dog left in a car as the only casualty.
- **Green and Unruh (2004)**, arXiv:physics/0408101: background on the flutter and vortex accounts
  (no number on the page comes from it).

Every number is transcribed with its source in `reference-results/paper-data.json`.

## The model (`model.py` → `engine/tests/benchmarks/billah_1991.json`)

One 3D frame, 521 nodes and 1024 members, m, kN, MPa and t; x along the bridge from midspan, y
across, z up from the girders' axis.

- Main span 853.44 m, side spans 335.28 m, panels of 50 ft (15.24 m): 101 stations.
- Two cables at y = ±5.9436 m, parabolic, sag 71.12 m (1:12). Side-span cables are parabolas under
  the same load per metre and the same horizontal tension, so the saddles carry no unbalanced
  horizontal force. Cables are frames with the published area and a negligible bending stiffness.
- Hangers (trusses) at every station but the towers and the ends; two girders (frames,
  I = 0.075 m^4 each, J = 3.22e-6 m^4 each), floor beams through a centre node at every station, an
  X-bracing between the girders in each panel (trusses), and four diagonal ties from each cable's
  midspan node to the girders one panel away (trusses).
- Towers: two legs from z = -56.59 m (425 ft below the saddle) to the saddle, 50 ft apart at the base
  and 39 ft at the top, struts at three levels and at the top.
- Supports: tower legs fixed; girders on bearings at the towers and the ends (uy, uz held); cables
  anchored at the ends of the side spans (ux, uy, uz, rx).
- Mass: 2 x 4249.1 kg/m (the paper's omega, both halves; WSDOT gives 5700 lb/ft for the centre
  span) per metre of bridge, cables 981 kg/m each at the cable nodes, and the deck's share split
  between the girder lines (46.96 %) and the centre line so that the mass moment of inertia about
  the deck axis is the paper's 177 730 kg m^2/m. Masses are lumped per station; their weights are
  the dead load.
- Prestrain: every cable and hanger carries a uniform temperature change (alpha given) that shortens
  it by the stretch of its dead-load tension (cables H L/|dx| with H = q L^2/(8 s), hangers the
  weight of their girder node and half the centre node). Under the dead load the cables then hang at
  the stated sag (midspan deflection 0.079 m, 0.11 % of the sag) and carry 53.29 to 53.32 MN of
  horizontal tension, against 53.36 MN by statics.

**Assumed** (no source gives them): the cable's low point 6 ft above the girders' axis (WSDOT's 230 ft
tower above the roadway and 1:12 sag put it at deck level); the side-span cables ending at deck level
at the ends of the side spans; the girders continuous over the towers; strut levels -35, -8 and
36 m; the areas and inertias of the girders (area 0.08 m^2, lateral 0.01 m^4), floor beams, bracing,
hangers (0.0025 m^2), ties (0.005 m^2), tower legs and struts; the cable's bending and torsional
constants (1e-4 m^4, 2e-4 m^4, negligible against the tension); the lumped split of the deck mass.

## Modes with the cables' tension

`solve_modal_3d` has no geometric stiffness, and a suspension bridge takes nearly all its stiffness
from it. The test (and the page, in a worker) runs inverse iteration where every stiffness solve is a
`solve_pdelta_3d` of the bridge under its dead load plus the inertia forces 1e-3 M phi; the response
minus the dead response is K^-1 M phi, and the Rayleigh quotient gives omega^2. P-Delta runs to a
relative tolerance of 1e-12 (60 iterations at most). The vectors are symmetrised each step into one
class: antisymmetric along the span and across the deck for torsion; symmetric across the deck and
antisymmetric or symmetric along the span for the vertical modes. The test uses subspace iteration
with 2 to 6 vectors and a Rayleigh-Ritz step; the page uses one vector, warm-started from the
current shape. For torsion the lateral (y) inertia is left out, which removes the deck's lateral
sway modes from the class; the full-mass run differs by 0.14 %. A mode is named by the sign changes
of the girder's vertical displacement along the main span; among modes with the same count the one
that moves the main span most is taken (side-span modes cross it with small amplitude).

Results: 1-NT 0.2279 Hz; 0-NV 0.1284, 1-NV 0.1323, 2-NV 0.2021, 3-NV 0.2788, 4-NV 0.3479 Hz.
Without the midspan ties (the deck then held along the bridge at its midspan centre node) 1-NT drops
to 0.1858 Hz; the taut string plus girder, which ignores what holds the cables at midspan, gives
0.1720 Hz.

## The aeroelastic layer (page, `case.ts`)

As in the paper: total damping ratio zeta - A2*(U/nB) / 14.48 with 14.48 = 2I/(rho B^4) from the
paper's own numbers in feet and slugs (14.4797), A2* read from Fig. 4 by linear interpolation
between our digitized points (every 0.25 in U/nB, 0 to 5.75), n the engine's 1-NT frequency, and
alpha'' + 2 zeta_total omega alpha' + omega^2 alpha = 0 integrated by RK4 (dt = 0.02 s) from 0.5
degrees. A3* is not given, so the wind does not change the frequency. Beyond U/nB = 5.75 the page
computes nothing. Vortex shedding: f = S U / D with S = 0.11 and D = 8 ft.

Fig. 4 was read from the scan: grid lines located per strip and fitted per line to undo the scan's
skew, curve pixels mapped bilinearly between the surrounding grid lines, a local quadratic fit
(window 0.18). Reading uncertainty 0.003 in A2*.

## The reference (`reference.py` → `reference-results/reference.json`)

Standard-library Python, no engine code: the (A2*)crit coefficient in feet and in SI; Table I from
our reading of Fig. 4; the Strouhal frequency at 42 mph (0.847 Hz); the cable tension by statics;
the taut string plus girder for 1-NV, 3-NV and 1-NT; and a separate plane model of one cable and its
girder over the main span (beam-column elements with the published area under the dead-load
tension, the same tiny bending stiffness, the hangers as springs plus their pendulum stiffness, the
girder as Hermite beams, the midspan ties, tower tops and deck held along the bridge), solved by
subspace iteration for its lowest modes.

## Checks (`engine/tests/benchmarks/billah_1991.rs` → `VALIDATION.json`)

| Check | Observed | Tolerance |
|---|---|---|
| Vertical reactions against the weight | 0 | 1e-9 |
| Main-span cable tension against q L^2/(8 s) | 1.4e-3 | 5e-3 |
| Midspan deflection under dead load over the sag | 1.1e-3 | 5e-3 |
| 1-NT and 1-NV, tower tops and deck held, against the plane chain | 1.4e-3 | 5e-3 |
| 1-NT without lateral inertia against the full mass | 1.4e-3 | 2e-3 |
| 1-NV against the taut string plus girder | 6.4e-4 | 5e-3 |

Tolerances: the girders and towers carry 0.14 % of the dead load (so the tension is that much below
statics); the chain leaves out the girders' continuity into the side spans, the deck's bending in plan
and the floor beams, each a few parts in ten thousand; 0.5 % bounds their sum. The lateral-inertia
check bounds what the page's simplification costs. A unit test (`web/.../billah1991/__tests__`)
finds 1-NT in WASM from a sine start and matches the native frequency to 1e-5 and the shape to
2e-3 of its largest value (the replay rounds shapes to 1e-4).

## Comparison with the paper (`reference-results/published_comparison.json`)

- **Vertical modes 0-NV to 4-NV** against Fig. 3's model frequencies divided by sqrt(50), as the
  paper scales 1-NT: differences 1.1 % to 3.9 %, tolerance 5 %. The two published masses of the
  bridge (8498 kg/m from the paper, 9160 kg/m from Song et al.) differ by 7.8 %, which alone moves
  every frequency by 3.7 %.
- **1-NT** against the reported range, 0.20 Hz (the paper; Farquharson's stopwatch) to 0.23 Hz (Song
  et al., from the board report): reference 0.215 Hz, tolerance 0.015 Hz (half the range); engine
  0.2279 Hz. With the ties removed the engine gives 0.1858 Hz: the reported values lie between.
- **(A2*)crit coefficient**: 14.4797 against the printed 14.48, tolerance 0.005 (the last digit).
- **Table I's (U/nB)crit**: ours from Fig. 4 against the table, tolerance per row 0.003 divided by the
  curve's slope there (our reading) plus 0.05 (the table's rounding). Four rows pass; for
  zeta = 0.010 the table gives 4.30 where the printed curve reaches 0.145 at 4.48 (it passes 4.30 at
  0.129), so that row is shown as outside the tolerance: Table I and Fig. 4 disagree there. The
  status stays numerically validated for this reason.

## Open in Stabileo

The page exports the bridge to PRO with its dead load and the prestrain as lack-of-fit strains in one
load case. The compact editor format has no per-DOF support masks, so the girders' bearings (uy, uz)
become springs of 1e8 kN/m in y and z, and the cable anchors (ux, uy, uz, rx here) become pinned
supports: the cables' own rotation about their axis is then held only by their torsional stiffness
through the saddles, which carries no load in this model.

## Replay (`results/stabileo_results.json`)

The native run's dead-load axial forces (kN, 0.1) and six mode shapes (ux, uy, uz per node,
normalised: 1-NT to a unit deck rotation at the quarter span, the others to a unit largest
displacement, rounded to 1e-4), with their frequencies (1e-6 Hz).

## Limits

The flutter model is the paper's: linear, small twists, one mode, and the section model's A2* applied
to the whole span as the paper applies it. Fig. 4 stops at U/nB = 5.75, below 42 mph at either
frequency. The bridge model is ours: what no source gives is assumed, and the torsional frequency
depends on the midspan connection between cables and deck (0.186 to 0.228 Hz between removed and
intact ties). The cable band's slip, the large twists of the last hour, the vertical motion of the
morning (Song et al.: 0.60-0.63 Hz) and the failure are not modelled. The page's deck-stiffness
control keeps the H section's derivatives.

## Run it

```
python3 -I research/case-studies/billah-1991/model.py
python3 -I research/case-studies/billah-1991/reference.py
BILLAH_1991_VALIDATION_OUT=$PWD/research/case-studies/billah-1991/VALIDATION.json \
BILLAH_1991_PUBLISHED_OUT=$PWD/research/case-studies/billah-1991/reference-results/published_comparison.json \
BILLAH_1991_REPLAY_OUT=$PWD/research/case-studies/billah-1991/results/stabileo_results.json \
  cargo test --release --manifest-path engine/Cargo.toml --test solver billah_1991 -- --nocapture
```
