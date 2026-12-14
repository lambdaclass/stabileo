# Ormondroyd and Den Hartog (1928): the dynamic vibration absorber, first version

Route: `/research/benchmarks/ormondroyd-1928`. Catalogue area: `seismic` (seismic and dynamics). Research, not a
design tool. The production engine's harmonic analysis (`solve_harmonic_2d`), modal analysis (`solve_modal_2d`) and
Newmark time history (`solve_time_history_2d`), with viscous dashpots added to the engine's connectors for this page
(`cAxial`, `cShear`, `cMoment`, and in 3D `cShearZ`, `cBendY`, `cBendZ`; see `docs/solver/special-elements.md` §3.3
and `docs/solver/mass-geometric-dynamics.md` §6).

## Source

J. Ormondroyd and J. P. Den Hartog, "The Theory of the Dynamic Vibration Absorber", Transactions of the American
Society of Mechanical Engineers 49-50, paper APM-50-7, pp. 9-22 (1928), doi:10.1115/1.4058553, with its printed
discussion and the authors' closure. Read in full from the Internet Archive copy of the volume (item
`sim_american-society-of-mechanical-engineers-transactions_1927-1928_49-50`): the text from its OCR, and the equations
and figures from the page images (leaves 304-310 and 316), because the OCR garbles most equations.

What the page takes from the paper, all in `reference-results/paper-data.json`:

- Eqs. 4-6: the undamped steady state and the tuning k/m = ω² that holds the main mass still.
- Eq. 17 and Fig. 7: the two natural frequencies of the two-mass system; Fig. 10: the mode shapes for p = 20
  (x2 = 5 x1 and x2 = −4 x1).
- Eq. 18 and Eq. 22: the main mass's amplitude with damping across the absorber spring (case a), written with
  β = (ω1/ω)², the inverse of today's ratio; the change for damping on the absorber mass (case b); Eq. 23 with damping
  in both springs (case c).
- Figs. 12-16 and the example of p. 13 (c_opt = 0.115 lb s/in for M = 100 lb, ω1 = 120 rad/s, p = 50; 3.46 lb s/in
  for M = 1000 lb, ω1 = 360 rad/s); p. 14: the main damping C = 6.2 alone limits the resonance to 15 times the static
  deflection.
- The model test of p. 15 (p = 23; calculated 830 and 675 rpm around 750, 3110 and 2500 around 2800; observed 825,
  670, 3160 and 2650) and the turbine pedestal of p. 11, described on the page and not modelled.

Reading notes. Fig. 12 is labelled x1/x_st but its numbers are one tenth of it: its peaks (0.94 and 1.40) are the
maxima of Fig. 13 for the same dampings. The paper does not state g; weights in lb with g = 386 in/s² reproduce its
curves (Fig. 13 at c = 0.32 reads 9.50 against 9.506). The paper has no fixed points, no optimum tuning and no
closed-form optimum damping: it tunes k/m = K/M and says the optimum "cannot very well be expressed analytically".

## Later results (not in the paper)

The fixed points P and Q through which every damping passes and the tuning f = 1/(1 + μ) that makes them equally high
are presented in Den Hartog's textbook Mechanical Vibrations (McGraw-Hill); the damping ratio
ζ = √(3μ / 8(1 + μ)³) is Brock's, "A note on the damped vibration absorber", Journal of Applied Mechanics 13, A-284
(1946), doi:10.1115/1.4009588. These formulas are computed in `reference.py` and checked against the engine; the page
labels them as later results. One finding: for the paper's tuning, its optimum leaves the left peak exactly at the
higher fixed point P, so Fig. 14's amplitude curve is |1/(1 − (1 + μ) r_P²)| (checked at 13 mass ratios to 1e-11).

## What is computed

- **The model** (`model.py` → `engine/tests/benchmarks/ormondroyd_1928.json`): the paper's Fig. 2 as nodes on a
  vertical line, held horizontally (`rollerZ`): the main mass and the absorber are nodal masses W/g, K and k are axial
  connectors with `kAxial`, c and C are `cAxial` on the same connectors (case b: a dashpot-only connector from the
  absorber to a fixed floor node), and P0 = 1 lb is a nodal load. The page builds the same model in TypeScript; the
  native test and a unit test check both builders against model.py's samples. Units: lb, in, s.
- **Steady state**: `solve_harmonic_2d` with `dampingRatio: 0`; with dashpots the engine solves the complex system
  directly at every frequency.
- **Peaks and optimum damping**: a grid of 281 frequencies (ω/ω1 from 0.4 to 1.8), then every local maximum zoomed
  in on, nine frequencies per engine call, 14 times (to 4e-11 in ω/ω1); the optimum absorber damping is bracketed on
  25 values of c/(m ω1) and zoomed the same way, 10 times. The native test and the page use the same search.
- **Modes**: `solve_modal_2d` (the dashpots do not enter the undamped modes).
- **Start from rest**: `solve_time_history_2d`, average acceleration, 50 steps per cycle of ω1, 30 cycles, the force
  sampled at every step.

## Validation

`engine/tests/benchmarks/ormondroyd_1928.rs` writes `VALIDATION.json` (12 checks), `published_comparison.json` and
the replay `results/stabileo_results.json`. `reference.py` (standard-library Python, no engine code, plain float operations so every platform rounds alike) solves the same
equations of motion in complex arithmetic, checks them against the paper's Eqs. 22 and 23 (1.5e-14), searches its own
curves with golden-section search on a 2 801-point grid, evaluates Eq. 17 and the later closed forms, and integrates
the start from rest with its own Newmark loop. Engine against reference: response curves 4e-10, peak amplitudes 5e-12 (positions within 1e-7), optimum c
below 1e-6 (a flat minimum; recorded rounded up to 1e-6), optimum amplitude 7e-12, modes 8e-11, fixed points 1.4e-9 (steep curves near resonance), time
history 2e-12. `web/src/components/research/ormondroyd1928/__tests__/case.test.ts` runs the page's code on the
production WASM against the replay. Agreement with a reference code is not an engineering certification.

## The paper against Stabileo

21 rows in `reference-results/published_comparison.json`, each with its tolerance:

- Fig. 10 mode shapes: exact numbers (1e-6).
- Model test critical speeds: 1 % (the paper reads them from Eq. 17 or the 0.2-division grid of Fig. 7; 2500 vs
  2523 rpm is the largest, 0.9 %).
- Figure readings: Fig. 12 ±0.025 on its printed scale (strokes 6-8 pixels, 0.02; the scan tilts the grid by about
  5 pixels); Fig. 13 ±0.25; Fig. 14 ±0.15 in amplitude and ±0.03 lb s/in in damping; Fig. 15 ±0.1; Fig. 16 ±0.2.
  The example of p. 13 is a reading of Fig. 14 (±0.03 lb s/in); "15 times" is compared to ±0.5.
- 20 rows pass. **Fig. 16 with main damping fails**: its minimum reads 6.95, while Eq. 23 (engine and reference)
  gives 7.29; the curve without main damping in the same chart agrees (12.16 against 12.27), as does the main
  damping's own resonance. The drawn curve lies about 5 % below the paper's own equation there. The row stays a
  failure, and the catalogue status is `numerically-validated` with `reproduced_published_results: false`.

## Limits

Linear viscous damping as in the paper; the hysteretic damping raised by Kimball and Soderberg in the discussion is
not computed. The model bar of p. 15 is not modelled: a rough simple-beam estimate with the stated section and weights
gives about 600 rpm, not 750, so the motor's mounting, which the paper does not describe, matters. The two absorbers in parallel, the torsional
absorber and the motion-limiting stops are described, not computed. The editor has no harmonic or time-history
analysis, so "Open in Stabileo" is not offered.

## Run

```
python3 -I research/benchmarks/ormondroyd-1928/model.py
python3 -I research/benchmarks/ormondroyd-1928/reference.py
ORMONDROYD_1928_VALIDATION_OUT=$PWD/research/benchmarks/ormondroyd-1928/VALIDATION.json \
  cargo test --release --manifest-path engine/Cargo.toml --test solver ormondroyd_1928
```
