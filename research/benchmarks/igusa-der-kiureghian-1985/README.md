# Floor response spectra with oscillator–structure interaction (Igusa and Der Kiureghian 1985)

Stage: **first-version**, no review rounds yet. Research, not a design tool.
Effort/impact: medium effort (production 2D solver with Timoshenko shear beams and soil springs;
a frequency-domain composite system and the paper's perturbation formulas), high value for
equipment in nuclear and industrial plants.

Igusa, T. and Der Kiureghian, A. (1985), "Generation of floor response spectra including
oscillator-structure interaction", Earthquake Engineering & Structural Dynamics 13(5), 661–676.
DOI: https://doi.org/10.1002/eqe.4290130508. Citation checked with `research/tools/catalog.py show`
against Crossref on 2026-11-30. Summary source: full text. No paper text, figures or code copied.

## The primary system

`engine/tests/benchmarks/igusa_der_kiureghian_1985.json` reads Figure 1 and Tables I–II as an
11-DOF stick model: horizontal displacements of the base and the nine nodes and one rocking
rotation, the containment and the internals as shear beams (G A_s / L per member, from the published
shear areas and G = 1.293 × 10¹⁰ N/m²), horizontal and rocking soil springs, nodal masses and rotary
inertias. On the production 2D solver each member is a Timoshenko frame (`asY` = shear area,
I = 10⁸ m⁴ so flexure is negligible); both sticks stand on the base node.

`primary.py` builds the same reading independently (stdlib Jacobi). The production frequencies
agree with it at 1e-3 (observed 1.9e-5) — that is `VALIDATION.json`. Against Table III only the
first frequency agrees (1.814 against 1.810 Hz); the higher ones are stiffer (mode 2: 5.35 against
4.44 Hz). Tables I–II give no flexural stiffness for the members; the paper's model must include
one. These eleven rows are in `published_comparison.json` (tolerance 0.5%); one passes.

## The floor spectra

As in the paper's method, the spectra use the paper's own modal properties of Table III
(frequencies, damping, modal masses, participation factors, φ₉). For an oscillator of mass mₑ,
2% damping and frequency ωₑ on node 9, `spectra/frs.ts` solves the composite system exactly in the
frequency domain (the structure's modal FRFs plus the oscillator, a 2 × 2 complex system per ω),
integrates the first three spectral moments of the oscillator's total acceleration under the
paper's Kanai–Tajimi inputs (wide band ω_g = 2.5 Hz, ζ_g = 0.6; narrow band 1.0 Hz, 0.2; τ = 11 s)
and applies the peak factors of Eqs. (22)–(23). The spectra are divided by the mean peak ground
acceleration (ground moments up to 25 Hz). Mass ratios 0, 0.0002, 0.002 and 0.01 (the paper's).

Eqs. (1), (3) and (4) — the perturbation formulas for a detuned or singly tuned pair — are compared
with the exact eigenvalues of the two-degree-of-freedom pair (structure mode 2 and the oscillator),
from the quartic characteristic polynomial.

## Checks

- `reference.py` (stdlib) and `web/src/components/research/igusaDerKiureghian1985/__tests__`: the
  spectra on 30 frequencies for both inputs and four masses, and the exact tuned pairs, agree to
  1e-9.
- The tuned peak decreases monotonically with the mass ratio; an almost massless oscillator
  reproduces the cascaded spectrum within 0.1%.
- For mass ratio 0.0002 and detunings 0.97 to 1.03, Eqs. (3)–(4) reproduce the exact frequencies
  within 0.1% and damping within 0.002.

## Not reproduced

The paper's Figures 3–8 (no numbers are read from them), its 20 simulated records per input and the
composite time histories; the modal combination of Eqs. (11)–(13) for non-classically damped modes;
the multiply tuned case of Eqs. (7)–(10).

## Reproduce

```sh
cargo test --locked --manifest-path engine/Cargo.toml --test solver igusa_der_kiureghian_1985 -- --nocapture
python3 -I research/benchmarks/igusa-der-kiureghian-1985/reference.py
cd web && npx vitest run src/components/research/igusaDerKiureghian1985
```
