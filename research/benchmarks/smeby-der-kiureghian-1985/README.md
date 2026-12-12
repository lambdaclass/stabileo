# Modal combination for multicomponent excitation (Smeby and Der Kiureghian 1985)

Stage: **first-version**, no review rounds yet. Research, not a design tool.
Effort/impact: low effort (closed-form rules on the production modes of the 1998 curved bridge),
useful for design: the critical orientation, a random orientation and a random epicentre along a
known fault, from the same modal results a response spectrum analysis already has.

Smeby, W. and Der Kiureghian, A. (1985), "Modal combination rules for multicomponent earthquake
excitation", Earthquake Engineering & Structural Dynamics 13(1), 1–12.
DOI: https://doi.org/10.1002/eqe.4290130103. Citation checked with `research/tools/catalog.py`
against Crossref on 2026-12-01. Summary source: full text (Crossref has no abstract). No paper
text, figures or code copied.

## Model and input

The paper's two example structures (Figure 3) are defined only in a thesis and a report; the
paper gives their first four frequencies (Table I) and plots its results. We use the curved bridge
of `menun-der-kiureghian-1998` (`engine/tests/benchmarks/menun_der_kiureghian_1998.json`): its
production modes, the forces N, M_y and M_z at the base of column 4 for each mode imposed as
displacements, and its design spectrum, 5% damping. As in the paper's examples, no vertical
component, the two horizontal components share one spectral shape (S₂ = γS₁) and p/pᵢ = 1.

With r₁ᵢ, r₂ᵢ the modal maxima for a unit spectrum along structure axes 1 and 2 and
Rₖₗ = Σᵢⱼ ρᵢⱼ rₖᵢ rₗⱼ:

- Eq. (22): R² = R₁₁ + γ²R₂₂ − (1 − γ²)(R₁₁ − R₂₂) sin²θ − 2(1 − γ²) R₁₂ sin θ cos θ.
  The angle is measured in the sense opposite to the 1998 page (θ here is −θ there).
- Eq. (23): θ_cr = −½ tan⁻¹[2R₁₂ / (R₁₁ − R₂₂)], the larger of its two roots in [0, π).
- Eq. (24), Wilson and Button as the paper restates it:
  θ = ½ tan⁻¹[2(1 + γ²)√(R₁₁R₂₂) / ((1 − γ²)(R₁₁ − R₂₂))], the larger of its two roots at that γ.
- Eq. (25) with h₁ = ½, h₂ = 0 (uniform angle) or h₁, h₂ from Eqs. (26)–(27) for the paper's
  example fault (a = 70, d = 20, l = 100) and orientations ν every 15°.

The page reruns the production modal solver for three abutment stiffnesses.

## Checks

1. `cargo test --test solver smeby_der_kiureghian_1985` (writes `VALIDATION.json`, 11 checks),
   from the production modes and column forces:
   - Eq. (22) against CQC along the principal axes combined by SRSS, for N, M_y and M_z,
     γ = 0.25, 0.5, 0.87 and 36 angles: 1e-12 (observed 3e-15).
   - Eq. (23) against the maximum of Eq. (22) over 36 000 angles, for every γ: 1e-9 (observed 0).
   - Eq. (25) with h₁ = ½, h₂ = 0 against the mean square of Eq. (22) over a uniform angle:
     1e-12.
   - Eqs. (26)–(27) against Gauss–Legendre integrals over an epicentre uniform along the fault,
     with Θ the angle from axis 1 to the epicentre direction and ν the angle from axis 1 to the
     perpendicular to the fault (Figure 6), 8 orientations: 1e-9 (observed 2e-15).
2. `reference.py` (stdlib) and `web/src/components/research/smebyDerKiureghian1985/__tests__`:
   every number on the page to 1e-9; Eq. (22) equals CQC3 of the 1998 page at −θ to 1e-12.

## Findings

For M_z at the base of column 4 the critical angle is 71.4° for every γ, as Eq. (23) says. Eq. (24)
moves with γ (64.1°, 59.1° and 48.5° for γ = 0.25, 0.5 and 0.87) and loses 0.7–1.6% of the critical
response; for M_y it loses up to 5.6%. Dropping the modal correlation underestimates M_z by 7% and
M_y by 10% at γ = 1: the bridge's close modes do not move in perpendicular planes, the paper's second
condition for SRSS.

## Not reproduced

The paper's structures (a) and (b), Table I and Figures 4, 5, 7 and 8; the rules for the root mean
square and the standard deviation of the peak, Eqs. (18)–(21); the vertical component.

## Reproduce

```sh
cargo test --locked --manifest-path engine/Cargo.toml --test solver smeby_der_kiureghian_1985 -- --nocapture
python3 -I research/benchmarks/smeby-der-kiureghian-1985/reference.py
cd web && npx vitest run src/components/research/smebyDerKiureghian1985
```
