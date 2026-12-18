# Fajfar (2000): the N2 method, first version

Route: `/research/benchmarks/fajfar-2000`. Catalogue area: `seismic` (seismic and dynamics). Research, not a design
tool. The production engine's 3D plastic analysis (`solve_plastic_3d`, event to event, elastic-perfectly plastic
member ends) pushes a plane frame; its modal analysis (`solve_modal_3d`) gives the first-mode pattern; a linear solve
(`solve_3d`) with the hinges released and the roof pushed by a prescribed displacement gives the collapse mechanism.
The N2 steps that follow the pushover are the paper's closed-form equations, evaluated in the page. No engine code was
changed.

## Source

P. Fajfar, "A nonlinear analysis method for performance based seismic design", Earthquake Spectra 16(3), 573-592,
August 2000, doi:10.1193/1.1586128. Read in full from the author's version posted by the Institute of Structural
Engineering, Earthquake Engineering and Construction IT (IKPIR), Faculty of Civil and Geodetic Engineering, University
of Ljubljana: https://ikpir.com/data/bibliografije/att/1085537.fulltext.pdf. That copy is headed with the journal
reference and numbers its pages 1 to 20; equation, figure and page numbers below are its. The catalogue summary is left
empty.

What the page takes from the paper, all in `reference-results/paper-data.json`:

- The elastic spectrum of Fig. 1a (5 % damping): a line from ag at T = 0 to 2.5 ag at 0.15 s, the plateau to
  TC = 0.6 s, then 2.5 ag TC / T up to 3 s.
- Eqs. 1-5: Sde = T² Sae / 4π², Sa = Sae / Rμ, Sd = (μ / Rμ) Sde, Rμ = (μ − 1) T / TC + 1 below TC and μ above.
- Eqs. 6 and 13-19: P = M Φ, m* = Σ mᵢ Φᵢ, Γ = m* / Σ mᵢ Φᵢ², D* = Dt / Γ, F* = V / Γ, T* = 2π √(m* D*y / F*y),
  Sa = F* / m*.
- Eqs. 20-24 and Step 6: Rμ = Sae(T*) / Say, the equal displacement rule above TC, μ = (Rμ − 1) TC / T* + 1 and
  Sd = (Sde / Rμ)(1 + (Rμ − 1) TC / T*) below it, Dt = Γ Sd.
- The test example (pp. 11-14, Figs. 4-7): the four-storey ELSA frame building (bays 4.0 and 6.0 m in the loading
  direction, storeys 3.5, 3.0, 3.0, 3.0 m, columns 40/40 and 45/45, beams 30/45, three frames), storey masses 87, 86,
  86, 83 t, Φ = (0.28, 0.52, 0.76, 1.00), and the printed P, m*, Γ, F*y, D*y, T*, Say and the demand at 0.6, 0.3 and
  0.15 g.

The paper's pushover (Fig. 5) comes from its DRAIN-2DX model of the reinforced concrete building, whose reinforcement
and member properties it does not give. Its claims that the N2 results are similar to the pseudo-dynamic test and to
nonlinear dynamic analyses (and the earlier study at 0.45 g with eight accelerograms) are stated on the page as the
paper's claims: the engine has no nonlinear response history for a yielding frame.

## What is computed

- **The frame** (`model.py` → `engine/tests/benchmarks/fajfar_2000.json`): a plane frame with the building's geometry
  and masses in which every member stands for the three members of its line (summed area, second moment and plastic
  moment: 3 × 40/40 on lines A and C, 2 × 40/40 + 45/45 on line B, 3 × 30/45 beams). E I = 18.6 GPa times the gross
  second moment; plastic moments 190 kN·m per beam, 250 kN·m per 40/40 column and 310 kN·m per 45/45 column. These
  are our choices, made to bring the idealised period and yield acceleration near the paper's (0.79 s, 0.39 g); the
  page says so. Columns are fixed at the base; every free joint is held out of the plane. A storey's mass and lateral
  force are shared among its three joints by tributary width (0.2, 0.5, 0.3).
- **Patterns**: the paper's linear Φ, the first mode of the frame (engine modal analysis with horizontal storey masses
  only, line-A floor displacements over the roof's) and a uniform Φ = 1. P = M Φ, scaled so the roof force is 1 kN.
- **Pushover**: `solve_plastic_3d` with the plastic moments as overrides, nodal loads only (so hinges form at member
  ends), up to the mechanism. Its per-event increments are summed into node displacements and member end moments;
  base shear = λ Σ P. Past the mechanism the base shear stays constant and the frame moves in its mechanism, found by
  `solve_3d` with every open hinge released (`releaseMyStart/End`) and the roof given `dx = 1` (moments come out zero).
- **N2**: the bilinear idealisation takes F*y at the mechanism and D*y = 2 (D*m − E*m / F*y), equal areas under the
  two curves up to the mechanism (the paper leaves the idealisation to judgement); then Eqs. 18-24 and Dt = Γ Sd; the
  frame's state at Dt by linear interpolation between events (exact for this piecewise-linear history) or along the
  mechanism; storey drifts from the line-A floor displacements.
- **The paper's chain**: the same equations from the printed masses, Φ, F*y = 830 kN and D*y = 6.1 cm.

## References

`reference.py` (standard-library Python, no engine code) gives:

1. the paper's chain from its printed data, with the spread of each result over the rounding intervals of F*y
   (± 0.5 kN) and D*y (± 0.05 cm);
2. the frame assembled again from the case file: 2D Euler-Bernoulli members, three degrees of freedom per joint, a
   plastic hinge as a rotation degree of freedom of its own at the member end (a joint whose every member end is
   hinged loses its rotation), dense Gaussian elimination; the event-to-event pushover under the three patterns, with
   a check that no hinge unloads; the mechanism with the roof pushed one unit;
3. the first mode by static condensation onto the horizontal degrees of freedom and Jacobi rotations;
4. N2 on each pushover at 0.15, 0.3, 0.6 and 1.0 g with TC = 0.6 s and at 0.6 g with TC = 1.0 s.

Values in `reference.json` keep ten significant digits; every float sum is `math.fsum`, and the file regenerates
identically under Python 3.9 and 3.12.

## Agreement

| Check | Observed | Tolerance |
|---|---|---|
| First mode against reference.py | 4.3e-11 | 1e-8 |
| Load factor of every event (three patterns, 55 events), same hinges | 2.1e-10 | 1e-8 |
| Node displacements at every event, over the roof displacement at the mechanism | 2.9e-10 | 1e-8 |
| Member end moments at every event, over Mp | 8.8e-11 | 1e-8 |
| Collapse mechanism | 3.8e-11 | 1e-8 |
| Base shear from the reactions | 5.5e-14 | 1e-9 |
| Limit analysis against the last event | 0 | 1e-9 |
| N2 on the engine's pushovers | 3.5e-10 | 1e-8 |
| The paper's chain against reference.py | 3.7e-10 | 1e-8 |

The tolerances against reference.py bound round-off and the ten digits of `reference.json`; both sides solve the same
discrete model.

`published_comparison.json` holds the paper's 19 printed values of its example (P₁ to P₃, m*, Γ, T*, Say in g and in
m/s², and Sae, Sde, Rμ, μ, Sd, Dt at the three levels) against the same chain from the printed data. Each tolerance is
half a unit of the printed last digit plus the spread that the rounding of F*y and D*y allows, rounded up to two
digits (for P, m* and Γ, whose inputs are exact, half a unit alone). All 19 pass; the largest relative difference is
2.9 % for μ at 0.3 g (printed 1.5, computed 1.456), within the half unit of the printed digit.

## Our frame next to the paper's building

Under the paper's pattern the frame gives T* = 0.795 s, F*y = 837 kN, D*y = 6.15 cm, Say = 0.392 g; the targets are
23.7, 11.9 and 5.9 cm at 0.6, 0.3 and 0.15 g (the paper's 23.7, 11.9 and 5.9 cm). The agreement follows from the
calibration of period and strength and is not a check of the method. The drifts differ: at 0.6 g the frame drifts
9.8, 7.6, 4.6 and 1.7 cm from the first storey up; the paper's Fig. 7 shows the three lower storeys drifting about
equally. The mechanism (19 hinges, at a roof displacement of 24.3 cm) involves the three lower storeys, with column
hinges at the top of the third.

## Limits

- The engine's plastic analysis scales all loads by one factor, so gravity cannot be held constant: the pushover has
  no gravity moments and no P-Delta, and pushing either way gives mirror images (no envelope over both directions).
- Hinges: bending only, at member ends, elastic-perfectly plastic, no hardening, degradation or N-M interaction, no
  deformation limit.
- The frame is ours (geometry and masses of the test building, our stiffness and strengths).
- N2 gives a mean demand and assumes the first mode dominates; the paper lists its other limits (near-fault motions,
  soft soil, pinched or degrading hysteresis, low strength).

## Reproduce

```bash
python3 -I research/benchmarks/fajfar-2000/model.py
python3 -I research/benchmarks/fajfar-2000/reference.py
make test.engine.targeted TEST=solver FILTER=fajfar_2000
```

With `FAJFAR_2000_VALIDATION_OUT`, `FAJFAR_2000_PUBLISHED_OUT` and `FAJFAR_2000_REPLAY_OUT` set, the test rewrites
`VALIDATION.json`, `reference-results/published_comparison.json` and `results/stabileo_results.json`.
