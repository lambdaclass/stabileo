# Irvine and Caughey (1974): the free vibrations of a suspended cable, first version

Route: `/research/benchmarks/irvine-1974`. Catalogue area: `seismic` (seismic and dynamics). Research, not a design
tool. The production engine's 2D P-Delta solver (`solve_pdelta_2d`) gives the stiffness of a tensioned, sagged cable;
the modes come from a subspace iteration whose every K⁻¹ M v is a pair of P-Delta solves. No engine code was changed.

## Source

H. M. Irvine and T. K. Caughey, "The linear theory of free vibrations of a suspended cable", Proceedings of the Royal
Society of London A 341, 299-315 (1974), doi:10.1098/rspa.1974.0189.

The journal text was not accessible: the publisher's PDF sits behind a Cloudflare challenge, Unpaywall and Semantic
Scholar list no open copy, and CaltechAUTHORS holds no record of the article. CaltechAUTHORS does hold H. M. Irvine,
"Studies in the statics and dynamics of simple cable systems", report DYNL-108, Dynamics Laboratory, California
Institute of Technology, January 1974 (record `est91-et256`): Irvine's thesis, supervised by P. C. Jennings and
T. K. Caughey, whose Chapter I, section B ("The linear theory of free vibrations of a parabolic cable", pp. 57-92)
develops the same theory with worked examples. Everything on the page and here was read from that report: the text
by OCR of the scanned pages, the equations and numbers from the page images. Equation and page numbers are the
report's. The catalogue entry keeps the journal's DOI, and its summary stays empty because the journal's own text and
abstract were not read.

What the page takes from the report, all in `reference-results/paper-data.json`:

- λ² = (m g l / H)² l / (H L_e / E A) with L_e = ∫(ds/dx)³ dx (Eqs. 1.18 and 1.28, p. 71).
- Antisymmetric in-plane modes: ω̄ = ω l √(m/H) = 2nπ, no added tension to first order (Eq. 1.73); out of the plane,
  ω̄ = nπ (Eq. 1.69).
- Symmetric in-plane modes: tan(ω̄/2) = ω̄/2 − (4/λ²)(ω̄/2)³ (Eq. 1.81), with the inextensible roots 2.86π and 4.92π
  (Eq. 1.83) and the taut string's (2n − 1)π (Eq. 1.86).
- The cross-overs at λ² = 4π² and 16π² (p. 74, Fig. 12).
- The linearized tension increment under a point load, h/H = 6 P* (x₁/l)(1 − x₁/l) / (1 + 12/λ²) (Eq. 1.32).
- The worked examples: the flying fox (Examples 3 and 10), the roof cable (Examples 5 and 11) and the free-hanging
  cable of a 915 m suspension bridge (Examples 1, 2 and 9), with their printed λ², roots, periods and increments.
- Two accuracy statements quoted from Caughey's more exact analysis: under 4 % for the antisymmetric frequencies at a
  sag of 1:8 (p. 70), under 0.2 % for the inextensible symmetric ones (p. 72).

The report gives every quantity in SI with the imperial original beside it; the cases here use the imperial values,
converted exactly, because they reproduce the printed λ² (60.2 and 17.2; the rounded SI values give 60.5 and 16.6).
The roof cable carries 206 lb/ft: its own 6.0 lb/ft plus 10 lb/ft² of roof over the 20 ft strip it supports. g = 9.81 m/s².

## What is computed

- **The model** (`model.py` → `engine/tests/benchmarks/irvine_1974.json`): 64 plane frame members with nodes on the
  parabola z = −4 d x (l − x)/l², pinned at both ends; E and A from the report, E I = 10⁻⁶ H l² (negligible: it raises
  the frequencies by at most 1.3e-4, measured in reference.py's model with and without it); the weight w l/64 as a nodal load at every interior node; the tension built
  in as a lack of fit, a uniform thermal strain −N/(E A) per member with N = H L/dx and H = w l²/8d, so that the dead
  load leaves the cable exactly on the drawn parabola. λ² is computed from the model's own sag, E A, H and
  L_e = Σ L³/dx². The page builds the same model in TypeScript; the native test and a unit test check both builders
  against model.py's sample.
- **Modes**: the engine's modal analysis has no geometric stiffness, so each K⁻¹ M v is the P-Delta response to the
  vertical inertia forces M v scaled by 10⁻², added to the dead load and taken from it, halved difference (which
  cancels the dead state and the second-order change of the tension stiffness). Subspace iteration with three
  vectors per class, symmetrized into the symmetric or antisymmetric class (mirror about midspan), Rayleigh-Ritz,
  stopping when both wanted eigenvalues change by less than 1e-9; P-Delta tolerance 1e-9. The masses move vertically
  only, as in the theory (which leaves out the longitudinal inertia). The flying fox takes 56 P-Delta solves from a
  cold start.
- **Tension increment**: P-Delta runs with ±P* = 10⁻⁵ at midspan; half the difference of the member forces gives h,
  their mean recovers the dead tension (checked against H L/dx to 3e-11).
- **Cross-overs**: Illinois on the factor on E A of the span/sag 50 cable until the first (second) symmetric and
  antisymmetric frequencies meet.
- **The sweep** (the page's replay): the flying fox at 21 sags chosen so that λ/π runs from 0.15 to 10, including
  its own 1:50.

## References

`reference.py` (standard-library Python, no engine code) gives:

1. the theory: λ², the roots of Eq. 1.81 by bisection, Eq. 1.73, Eq. 1.32;
2. the same 64-member cable assembled again (Euler-Bernoulli plus the consistent geometric stiffness of the tension),
   its frequencies by Sturm counts of K − s M on half the span with symmetric or antisymmetric midspan conditions and
   bisection, its tension increment by a banded solve, and its cross-overs by bisection;
3. for the bridge cable and the deepest frame, the same frequencies with the masses also moving along the span.

## Agreement

| Check | Observed | Tolerance |
|---|---|---|
| Dead state: tension against H L/dx | 3.3e-11 | 1e-8 |
| Frequencies against reference.py's cable (26 cables, 4 modes) | 5.0e-8 | 1e-6 |
| Tension increment against reference.py's cable | 4.6e-11 | 1e-6 |
| Symmetric frequencies of the sweep against Eq. 1.81 | 6.9e-3 | 1e-2 |
| Antisymmetric frequencies of the sweep against 2π, 4π | 7.9e-3 | 1e-2 |
| Tension increments of the sweep against Eq. 1.32 | 4.5e-3 | 6e-3 |
| Inextensible limit against tan x = x | 6.1e-4 | 2e-3 |
| Cross-overs against reference.py's cable | 1.2e-7 | 1e-6 |
| Cross-overs against 4π² and 16π² | 4.1e-3 | 1e-2 |

The gaps to the theory grow with the sag squared: the engine's members follow the parabola exactly and the theory
takes the slopes as small. Up to the flying fox's own sag (λ/π = 2.5, span/sag 50) they stay under 0.13 %, up to λ/π = 4 (span/sag 36) under 0.24 %. The engine's cross-overs
fall at λ² = 39.64 and 158.36 (4.017 π² and 16.045 π²).

## The report against the engine (`published_comparison.json`)

Each row's tolerance is half a unit of the last printed digit plus the gap, computed by reference.py for that cable,
between the discrete cable and the small-sag theory for that quantity. A row therefore fails when the printed number
does not follow from the theory.

- Roof cable (λ² 17.17 against 17.2): first symmetric root 1.5394π (printed 1.54π), periods 1.116 s and 0.857 s
  (1.12 and 0.86). Its first in-plane mode is symmetric, below the first cross-over.
- Flying fox: λ² 60.246 (60.2), first antisymmetric period 1.2197 s (1.22), linear h* 6.260 for P* = 5 (6.25).
  **Two rows fail**: the report prints (βl)₁ = 2.34π and T₁ = 1.04 s, but Eq. 1.81 with its own λ² = 60.2 has its first
  root at 2.293π (reference.py), and the engine gives 2.294π and 1.065 s. The report recommends reading roots from its
  graphical solution (Fig. 11); a reading error of that size would explain it.
- Bridge cable (span/sag 12): periods 5.43 s, 3.16 s and 7.72 s (printed 5.5, 3.2 and 7.9), h* = 0.333 for P* = 0.221
  (0.33). At this sag the exact geometry puts the engine 1.7 % (first symmetric) and 2.1 % (first antisymmetric) above
  the theory; with the masses also moving along the span, reference.py finds the first antisymmetric frequency 2.6 %
  below 2π, the longitudinal inertia that the report bounds at 4 % for 1:8.
- Inextensible limit (E A × 100, λ² = 6.0e3): 2.8622π and 4.9211π (2.86π, 4.92π).
- Cross-overs: 4.017 π² and 16.045 π² (4π², 16π²).

## Limitations

In-plane motion only (the out-of-plane modes are a taut string's and are not computed). Supports at the same level,
a parabolic profile, small amplitudes, no damping, no longitudinal inertia, as in the theory. The page's sliders keep
span/sag between 10 and 400 and the factor on E A between 0.1 and 10: outside that, at the deepest sags with the
stiffest cables, the P-Delta solves no longer meet their residual tolerance. The report's copper-wire experiment is
described on the page, not modelled. Agreement with the theory and with reference.py is not experimental validation.

## Run

```
python3 -I research/benchmarks/irvine-1974/model.py
python3 -I research/benchmarks/irvine-1974/reference.py
IRVINE_1974_VALIDATION_OUT=$PWD/research/benchmarks/irvine-1974/VALIDATION.json \
IRVINE_1974_PUBLISHED_OUT=$PWD/research/benchmarks/irvine-1974/reference-results/published_comparison.json \
IRVINE_1974_REPLAY_OUT=$PWD/research/benchmarks/irvine-1974/results/stabileo_results.json \
  cargo test --release --manifest-path engine/Cargo.toml --test solver irvine_1974 -- --nocapture
```
