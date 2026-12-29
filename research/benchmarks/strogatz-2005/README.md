# Strogatz et al. (2005): crowd synchrony on the Millennium Bridge — first version

Route: `/research/benchmarks/strogatz-2005`.
Research, partly engine benchmarks track:
- **The bridge:** its lateral mode comes from Stabileo's production modal analysis, and its resonant
  response from the production harmonic analysis.
- **The walkers:** their dynamics are integrated by this benchmark (RK4).

Citation from Crossref: S. H. Strogatz, D. M. Abrams, A. McRobie, B. Eckhardt and E. Ott (2005),
"Crowd synchrony on the Millennium Bridge", Nature 438(7064), 43–44, doi:10.1038/438043a.

## Source of the model

The letter is behind a login and we could not read it. The model here is the walker model of
Eckhardt, Ott, Strogatz, Abrams and McRobie, as restated, with its parameter values for the
Millennium Bridge, in the open paper by M. M. Abdulrehem and E. Ott, "Low dimensional description of
pedestrian-induced oscillation of the Millennium Bridge" (arXiv:0809.0358):
- **The bridge:** M ÿ + 2Mε ẏ + MΩ² y = Σ F cos θᵢ, one lateral mode.
- **The walkers:** θ̇ᵢ = ωᵢ − β ÿ cos θᵢ. Each walker is a phase oscillator pushed by the deck's
  sway.
- **Frequencies:** Lorentzian, centre ω̄ and half-width Δ.
- **Parameters:** F = 25 N, β = 1.75 s/m, Ω = 2π·1.03 rad/s, M = 1.13 × 10⁵ kg, ε/Ω = 0.0075,
  ω̄ = Ω, Δ/Ω = 0.072.
- **Critical crowd** (that paper's Eqs. 20–21): N_c = 8MΩ(ε/Ω)(Δ/Ω)/(Fβ), quoted as 73.

## What is checked

The case is `engine/tests/benchmarks/strogatz_2005.json`.
- **The deck:** a simply supported beam bending sideways, 80 m, with the mass and lateral stiffness
  that give 1.03 Hz and a modal mass of 1.13 × 10⁵ kg. Stabileo's modal analysis returns Ω, and the
  modal mass for unit midspan amplitude as effective mass over the participation factor squared.
- **Reduced model:** the walkers as an order parameter, by the Ott–Antonsen reduction for Lorentzian
  frequencies, derived here as Ż = (iω̄ − Δ)Z − (iβÿ/2)(1 + Z²). Integrated by RK4.
- **Full model:** N individual walkers with Lorentzian quantile frequencies. Integrated by RK4.
- **Linear threshold:** from the 4 × 4 system linearised about rest.

## Results (VALIDATION.json, written by `engine/tests/benchmarks/strogatz_2005.rs`)

| Check | Observed | Tolerance |
|---|---|---|
| Engine's first lateral frequency against the beam's 1.03 Hz | < 1e-6 | 1e-5 |
| Engine's modal mass (effective mass / Γ²) against m L / 2 | < 1e-6 | 1e-4 |
| Engine's participation factor against 4/π | < 1e-6 | 1e-4 |
| N_c from the formula against the quoted 73 | 1.1 % | 2 % |
| Formula against the exact linear threshold | 0.11 % | 1 % |
| Crowds of 0.5, 0.9, 1.1, 2 N_c whose reduced model grows below N_c or dies above | 0 | 0 |
| Crowds of 1.1 and 2 N_c: N individual walkers against the reduced model | 9.6 % | 12 % |
| Crowd of 2 N_c: engine's harmonic peak under the synchronised force N F \|Z\| against the saturated amplitude | 0.58 % | 3 % |

**What the runs show:**
- **The threshold:** the formula gives 72.2 walkers and the exact threshold 72.3.
- **Below it:** the bridge's sway dies out in the reduced model. With individual walkers only a
  random residue of about 1.6 mm stays, with |Z| ≈ 0.1, the 1/√N of uncorrelated steps.
- **Above it:** the walkers lock to the bridge. At 1.1 N_c the deck sways 8.4 mm with |Z| = 0.29;
  at 2 N_c it sways 35 mm with |Z| = 0.69, and the individual walkers agree to about 1 % (1.2 %).
- **The engine's harmonic analysis:** it puts 35.2 mm at 1.030 Hz under that synchronised force,
  against the saturated 35.4 mm.

## Limits

- **The letter:** we could not read it, so no number of the 2005 letter is reproduced. Its own
  parameter choices, a Gaussian frequency distribution among them, may differ from the restated
  model.
- **The walker dynamics:** they are research code.
- **The bridge:** one lateral mode of a uniform beam, not the Millennium Bridge's structure.
