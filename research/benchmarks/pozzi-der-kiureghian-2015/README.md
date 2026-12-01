# Peak floor acceleration with the rigid contribution (Pozzi and Der Kiureghian 2015)

Stage: **first-version**, no review rounds yet. Research, not a design tool.
Effort/impact: low effort (production 2D modal solver, a few hundred lines of spectral
integration), high value for non-structural components: the rule fixes the zero acceleration at
the base that a truncated modal combination predicts.

Pozzi, M. and Der Kiureghian, A. (2015), "Response spectrum analysis for floor acceleration",
Earthquake Engineering & Structural Dynamics 44(12), 2111–2127.
DOI: https://doi.org/10.1002/eqe.2583. Citation checked with `research/tools/catalog.py show`
against Crossref on 2026-11-30. Summary source: full text. No paper text, figures or code copied.

## Model and input

`engine/tests/benchmarks/pozzi_der_kiureghian_2015.json`: the paper's uniform cantilever with
T₁ = 1 s (Section 5), L = 50 m, λ = 1 t/m, EI from the first root of cosh βL cos βL + 1 = 0;
200 elements with lumped horizontal masses (no rotary or vertical mass) on the production 2D
solver; fifty modes, as in the paper.

The paper's spectrum (Figure 2a) is given only as a figure. Ours has its shape: PGA 4 m/s², a
log-linear rise to 2.5 × PGA between 0.04 and 0.15 s, flat to 0.4 s, then 1/T; 5% damping. The
compatible PSD is ten iterations of G ← G (A′/A′ᵣ)² on 800 points of ln ω between 0.05 and
600 rad/s, with white-noise peak factors (τ = 10 s). The total-acceleration spectrum is
A′(1 + γ) with Sadek et al.'s γ as the paper quotes it.

## Checks

1. `cargo test --test solver pozzi_der_kiureghian_2015` (writes `VALIDATION.json`): the first
   twenty production frequencies against the continuous cantilever (`closed_form_cantilever.py`,
   Appendix A) within 0.2% (observed 0.05%), and the effective mass of fifty modes within 0.01
   (observed 0.0025).
2. `reference.py` (stdlib) and `web/src/components/research/pozziDerKiureghian2015/__tests__`:
   the PSD, ρᵢⱼ and ρᵢg of Eq. (16) and Eq. (18) at x/L = 1, 0.5, 0.2 and 0.05 for 1, 3, 5, 10, 20
   and 50 modes, in four variants (CQC or SRSS, with or without the rigid part), agree to 1e-9.
3. Identities: at the base the rule with the rigid part returns the PGA for any n; without it,
   zero. Near the base, three modes with the rigid part are within 1% of fifty; ρᵢg of mode 50 is
   above 0.999.

## Not reproduced

The paper's figures (no numbers are read from them), Eq. (15) with peak factors, the time-history
comparison and the 400 simulated records of Figure 3.

## Reproduce

```sh
cargo test --locked --manifest-path engine/Cargo.toml --test solver pozzi_der_kiureghian_2015 -- --nocapture
python3 -I research/benchmarks/pozzi-der-kiureghian-2015/reference.py
cd web && npx vitest run src/components/research/pozziDerKiureghian2015
```
