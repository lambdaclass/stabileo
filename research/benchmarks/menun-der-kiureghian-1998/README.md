# CQC3 and elliptical envelopes (Menun and Der Kiureghian 1998, 2000)

Stage: **first-version**, no review rounds yet. Research, not a design tool.
Effort/impact: low effort (production 3D modal, static and spectrum solvers; the rules are a few
dozen lines), high practical value: codes still use the 30% and 40% rules this replaces.

- Menun, C. and Der Kiureghian, A. (1998), "A replacement for the 30%, 40%, and SRSS rules for
  multicomponent seismic analysis", Earthquake Spectra 14(1), 153–163.
  DOI: https://doi.org/10.1193/1.1585993
- Menun, C. and Der Kiureghian, A. (2000), "Envelopes for seismic response vectors. I: Theory",
  Journal of Structural Engineering 126(4), 467–473.
  DOI: https://doi.org/10.1061/(ASCE)0733-9445(2000)126:4(467)

Citations checked with `research/tools/catalog.py show` against Crossref on 2026-11-30. Summary
source: full text. No paper text, figures or code copied.

## The bridge is ours

The 1998 paper analyses "the compression model of this bridge, as defined in (Caltrans, 1995)" and
publishes only its geometry (Figure 2) and the results as curves (Figure 3). The model's properties
are not in the paper, so Figure 3 cannot be recomputed and no published number is compared.
`engine/tests/benchmarks/menun_der_kiureghian_1998.json` follows the geometry: five 200 ft (61 m)
spans on a 1432 ft (436 m) radius, four single 8 ft (2.44 m) columns 50 ft (15.2 m) high with fixed
bases, in-span hinges (moment releases) 25 ft before columns 2 and 4, abutments on horizontal
springs of 2 × 10⁵ kN/m. Deck A = 7 m², I = 6 m⁴ (vertical) and 120 m⁴ (horizontal), J = 15 m⁴;
E = 25 GPa, 2500 kg/m³; 15 modes (95% of the mass in X, 88% in Y). Spectrum: 0.3 g, a linear rise
from 1 to 2.5 at 0.1 s, plateau to 0.6 s, then 1/T; 5% damping.

## What is checked

1. `cargo test --test solver menun_der_kiureghian_1998` (writes `VALIDATION.json`): for each mode
   the production static solver takes the mode shape as imposed displacements at every node and
   returns the end forces of column 4. With the production participation factors and the spectrum
   these give the modal maxima for input along X and along Y; their CQC (Wilson, Der Kiureghian and
   Bayo 1981) equals the production spectrum solver's CQC of N, M_y and M_z for both directions at
   1e-8 relative (observed 1e-15).
2. `reference.py` (stdlib) and `web/src/components/research/menunDerKiureghian/__tests__`:
   - Eq. (8) equals an independent computation, CQC along each principal axis of the motion combined
     by SRSS, for N, M_y and M_z at the column base, θ every 5°, γ = 0.5, 0.85 and 1 (1e-11);
   - Eq. (9) matches a sweep of 18,000 orientations (1e-6) and the page's code matches the
     reference to 1e-10;
   - Eq. (8) with γ = 1 does not depend on θ; at θ = 0 it is SRSS;
   - the envelope of Eq. (21) touches the rectangle of separate peaks at √X₁₁ and √X₂₂, and its
     support function equals the CQC of the projection, Eq. (17).

## Not reproduced

Figure 3 of the 1998 paper (Caltrans' model); the vertical component; Part II of the 2000 paper
(six-storey building, time histories and column designs).

## Reproduce

```sh
cargo test --locked --manifest-path engine/Cargo.toml --test solver menun_der_kiureghian_1998 -- --nocapture
python3 -I research/benchmarks/menun-der-kiureghian-1998/reference.py
cd web && npx vitest run src/components/research/menunDerKiureghian
```
