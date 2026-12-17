# Bažant and Zhou (2002): why did the World Trade Center collapse? Simple analysis

Route: `/research/case-studies/bazant-zhou-2002`. Catalogue area: `case-studies`. Research, not a design tool. The
production engine's 2D linear time history (`solve_time_history_2d`, Newmark), modal analysis (`solve_modal_2d`) and
linear solve (`solve_2d`) carry the two parts of the paper that are structural responses; the paper's energy and
statics estimates are closed forms evaluated in the page. No engine code was changed.

## Source

Z. P. Bažant and Y. Zhou, "Why did the World Trade Center collapse? Simple analysis", Journal of Engineering
Mechanics 128(1) (2002) 2-6, doi:10.1061/(ASCE)0733-9399(2002)128:1(2). Read in full from the authors' version posted
at MIT (https://math.mit.edu/~bazant/WTC/WTC-asce.pdf), headed "Journal of Engineering Mechanics ASCE, in press,
9/13/01, Expanded 9/22/01, Appendices 9/28/01", 16 pages with Appendices I to III. Equation, appendix and page numbers
below are that copy's; the journal's typeset version was not read. The catalogue summary is left empty.

The page states only what the paper states, in a factual tone; it gives no account of the attacks or their victims
beyond the paper's own first sentence, and cites no other investigation.

What the page takes from the paper, all in `reference-results/paper-data.json`: Eq. 1 with m ≈ 58 × 10⁶ kg,
h ≈ 3.7 m, C ≈ 71 GN/m and its ≈ 31; Eq. 2's 64.5 (not recomputed: the area, density and stiffness are not printed);
Eq. 3 with mg·2h ≈ 2 × 2.1 GN·m, Wp ≈ 0.5 GN·m and 8.4; the free fall from 416 m to 25 m, 8.93 s, against an observed
9 s; Appendix I (179 000 kg at 550 km/h, Meq ≈ 141 × 10⁶ kg = 44 % of the tower, T1 ≈ 14 s, v0 ≈ 0.7 km/h = 0.19 m/s,
w0 ≈ 0.4 m); Appendix II (m ≈ 87 × 10⁶ kg, Fmax = 3/8 mg ≈ 320 MN, h1 ≈ 2.5 m, Mp ≈ 0.3 MN·m, about 130 columns,
Fp ≈ 31 MN, 10.3, θ ≈ 2.8°); Appendix III's Eq. 8 and the free fall through one storey, 0.87 s (its "about 6 %
longer" is not recomputed: the column data are not printed).

## What is computed

- **The fall** (`model.py` → `engine/tests/benchmarks/bazant_zhou_2002.json`, `drop`): a vertical truss of axial
  stiffness C under a nodal mass m. The upper part arrives with v = √(2 g h); in the Newmark scheme (average
  acceleration) the arrival is a force pulse 2 m v / dt at t = 0 falling linearly to zero at t = dt, which the scheme
  integrates to exactly m v, and the weight m g acts throughout. The step is a 4000th of the period √(m / C) · 2π; the
  run covers 0.6 of it. The peak force over the weight is compared with Eq. 1.
- **The tower** (`tower`, `impact`): a uniform cantilever 416 m high with the total mass the paper's numbers imply,
  141 × 10⁶ / 0.44 kg, as line mass with consistent mass matrices, and EI from the exact first eigenvalue of a
  continuous uniform cantilever, (β L)² = 1.8751², for T1 = 14 s. The paper places Meq on a massless cantilever of
  the impact's height z, of stiffness 3 EI / z³, so 44 % happens at z / H = (3 / (0.44 β⁴))^(1/3), 341.2 m; the mesh
  has a node there (41 elements below, 9 above). The aircraft's momentum strikes it as a pulse (as for the fall) and
  the time history runs 16 s in steps of 5 ms. The page compares the paper's single-mode w0 = v0 T1 / 2π with the
  first swing of the struck point (the largest displacement in the first 7 s).
- **The page** recomputes the fall for any m, h and C, and the impact for any node of the tower, live in the browser.

## References

`reference.py` (standard-library Python, no engine code) gives the paper's closed forms with the largest relative
change over the corners of the rounding intervals of their printed inputs; the fall integrated with the same Newmark
scheme on its one degree of freedom; the tower assembled again from Euler-Bernoulli members with consistent mass,
its three lowest modes by subspace iteration (mass-orthonormalised Ritz vectors whose stiffness projection comes from
K y = M x, so it converges to round-off; Jacobi rotations), its stiffness at the impact node, and the impact's time
history (banded Cholesky of the effective stiffness). Values are written to ten significant digits, with sums run
left to right, so Python 3.9 and 3.12 write the same file.

## Agreement

| Check | Observed | Tolerance |
|---|---|---|
| The fall against reference.py | 2.7e-10 | 1e-8 |
| The engine's peak force against Eq. 1 | 2.45e-5 | 1e-4 |
| Three periods of the tower | 2.02e-10 | 1e-8 |
| Stiffness and Meq at the impact node | 1.87e-11 | 1e-8 |
| T1 and Meq against the paper's 14 s and 44 % | 2.95e-9 | 1e-6 |
| Impact history at the struck node and the top | 2.16e-9 | 1e-8 |
| The paper's closed forms, Rust against Python | 4.5e-10 | 1e-9 |

`published_comparison.json` holds 14 printed values against the closed forms from the printed inputs and against the
engine (the overload of the fall and the first swing). Each tolerance is half a unit of the printed digit plus the
spread their rounded inputs allow: the paper's inputs are approximate ("about 130 columns", Mp ≈ 0.3 MN·m), so some
tolerances are wide (25 % for Fp and 28 % for Fmax / Fp). All 14 pass. The first swing of the engine's tower,
0.444 m, is 2.8 % above the single-mode estimate, 0.432 m: the higher modes add to the first.

## Limits

- The paper's estimates are deliberately optimistic for survival (equal sharing of the impact by the columns,
  unlimited plastic ductility, a rigid upper part, the upper bound of 2π on the hinge rotations); the page keeps them.
- The spring is the paper's C; the tower is a uniform elastic cantilever on a rigid base built to two of the paper's
  numbers, not a model of the framed tube and core. There is no fire, heating, buckling or fracture in the engine's
  models.
- Eq. 2 and Appendix III's 6 % are the paper's results, stated on the page and not recomputed.

## Reproduce

```bash
python3 -I research/case-studies/bazant-zhou-2002/model.py
python3 -I research/case-studies/bazant-zhou-2002/reference.py
make test.engine.targeted TEST=solver FILTER=bazant_zhou_2002
```

With `BAZANT_ZHOU_2002_VALIDATION_OUT`, `BAZANT_ZHOU_2002_PUBLISHED_OUT` and `BAZANT_ZHOU_2002_REPLAY_OUT` set, the test
rewrites `VALIDATION.json`, `reference-results/published_comparison.json` and `results/stabileo_results.json`.
