# Paper 9 — Certified Probabilistic Collapse Risk Above $B^*$ (Weighted-$\chi^2$ & Sub-Gaussian Concentration in Lean 4)

**Certified Probabilistic Collapse Risk Above $B^*$: Non-Asymptotic Weighted-$\chi^2$ and Sub-Gaussian Fragility Envelopes in Lean 4**

**Authors:** Federico Carrone, Bautista Chesta, and Diego Kingston  
Part of [`research-structural-engineering`](../../README.md) (`StochasticFragility`, 35 kernel-audited core theorems).

> **Scope Note:** `StochasticFragility` formalizes **finite-dimensional** weighted-$\chi^2$ / Parseval sub-Gaussian concentration and Laurent–Massart tail bounds directly from Mathlib's `MeasureTheory` and `gaussianReal 0 1`. The infinite-dimensional continuous-time Brownian / Cameron–Martin / Itô–Freidlin–Wentzell large-deviations problem (`OP-10` in `StructLean`) remains **open**. The 57,000 RK4 ODE sweeps evaluate empirical tightness and simulator-to-theorem consistency on idealized oscillators rather than physical building validation.

## Contents

| Path | Role |
|---|---|
| [`main.typ`](main.typ), [`refs.bib`](refs.bib), [`paper.md`](paper.md), [`main.tex`](main.tex) | Full research manuscript in Typst (primary, 7 pages two-column), Markdown, and LaTeX. |
| [`../../StochasticFragility/`](../../StochasticFragility/) | Lean 4 formalization (`ChernoffCore.lean`, `SpectralBandwidth.lean`, `AnnualRiskAndCodes.lean`, `LognormalBreakdown.lean` — **35 kernel-audited core theorems**, zero `sorry`, strictly `[Classical.choice, Quot.sound, propext]`). |
| [`code/verify_stochastic_fragility.py`](code/verify_stochastic_fragility.py), [`code/verified_results.json`](code/verified_results.json) | Complete validation suite across all **149 real recorded historical earthquakes** (zero synthetics), **50,000-sample spectral Monte Carlo** ensembles (0/52 violations), **57,000 nonlinear RK4 stochastic ODE runs** (0/57,000 sub-barrier violations), FEMA P695 smooth lognormal breakdown audit, Junction E aftershock fragility explosion, and ASCE 7 certified 50-year risk tables. |
| [`code/generate_figures.py`](code/generate_figures.py), [`figures/`](figures/) | 4 publication-grade Computer-Modern SVG vector figures. |
| [`scripts/check-axioms.sh`](scripts/check-axioms.sh) | Static source audit + Lean 4 kernel `#print axioms` audit across all 35 core theorems. |
| [`scripts/run-benchmarks.sh`](scripts/run-benchmarks.sh) | Runs `verify_stochastic_fragility.py` end-to-end (~5 s). |

## Quick Reproduction

From the repository root:

```bash
export PATH="$HOME/.elan/bin:$HOME/.local/bin:$HOME/.nix-profile/bin:$PATH"
lake build StochasticFragility
./papers/09-stochastic-fragility-risk/scripts/check-axioms.sh
./papers/09-stochastic-fragility-risk/scripts/run-benchmarks.sh
uv run --with numpy --with scipy --with matplotlib python3 papers/09-stochastic-fragility-risk/code/generate_figures.py
```
