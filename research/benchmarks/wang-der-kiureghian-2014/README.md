# Multiple-support response spectra with load-dependent Ritz vectors (Wang and Der Kiureghian 2014)

Stage: **first-version**, no review rounds yet. Research, not a design tool.
Effort/impact: low effort (the 1992 MSRS page's beam and rule, plus 38 production static solves and
a Gram–Schmidt with a small eigenproblem), useful for the product: Ritz vectors need only static
solves and keep the static part that truncated modes lose.

Wang, Z. and Der Kiureghian, A. (2014), "Multiple-support response spectrum analysis using
load-dependent Ritz vectors", Earthquake Engineering & Structural Dynamics 43(15), 2283–2297.
DOI: https://doi.org/10.1002/eqe.2447. Citation checked with `research/tools/catalog.py show`
against Crossref on 2026-12-01. Summary source: full text. No paper text, figures or code copied.

## Model and input

The paper's examples are two real bridges (Auburn Ravine and Penstock) whose models it does not
publish. We apply the method to the two-span beam of Der Kiureghian and Neuenhofer (1992)
(`engine/tests/benchmarks/der_kiureghian_neuenhofer_1992.json`, shared with that page): 20
elements per 50 m span, lumped masses, the same SEAOC-compatible input and case 4 (wave passage at
400 m/s and incoherence with v_s/α = 600 m/s), with the cross-term sign of the 1992 tables.

`cargo test --test solver wang_der_kiureghian_2014` exports, for the flexible (T = 1 s) and stiff
(T = 1/4 s) beams: the flexibility matrix (unit vertical loads at the 38 free nodes, production
static solver), the five responses to each of those loads, the influence vectors of the three
supports and all 38 production modes.

The Ritz vectors start from the static response to the inertia loads −M rₖ of the three supports,
Eq. (9), and add blocks K⁻¹MY, Eq. (11), each mass-orthonormalised against the previous ones and
finally made stiffness-orthogonal through the small eigenproblem of the reduced stiffness. Their
participation factors and the MSRS rule follow the 1992 page with the Ritz frequencies in place of
the modal ones. The reference is MSRS with 16 modes.

## Checks

1. `cargo test --test solver wang_der_kiureghian_2014` (writes `VALIDATION.json`, 10 checks): the
   production flexibility matrix is symmetric to 1e-10 for both beams, and the first four of its 38
   production modes match the four of the 1992 case to 1e-8.
2. `reference.py` (stdlib, about five minutes) and
   `web/src/components/research/wangDerKiureghian2014/__tests__`: Ritz frequencies to 1e-9 and
   MSRS peaks to 1e-7 for 3, 6 and 9 vectors and for 16 modes, on both beams.
3. Identities: the Ritz vectors are mass-orthonormal to 1e-9 and their frequencies bound the modal
   ones from above (Rayleigh–Ritz); with 6 and 9 vectors the error in both shears is smaller than
   with as many modes, on both beams.

## Findings

With three vectors (one block) the Ritz basis overshoots the shears by 21% (flexible) and 15%
(stiff), worse than three modes (8% and 9% low): one block has the static shapes but a
frequency too high for the second and third. From six vectors on, Ritz vectors are closer: 1.4%
against 2.0% (flexible) and 1.3% against 3.0% (stiff) for the shear near the middle support.

## Not reproduced

The paper's bridges and every number of its tables and figures; the reduction of linearly dependent
starting vectors of Eq. (12) (three supports only); the two selection methods for multicomponent
input.

## Reproduce

```sh
cargo test --locked --manifest-path engine/Cargo.toml --test solver wang_der_kiureghian_2014 -- --nocapture
python3 -I research/benchmarks/wang-der-kiureghian-2014/reference.py
cd web && npx vitest run src/components/research/wangDerKiureghian2014
```
