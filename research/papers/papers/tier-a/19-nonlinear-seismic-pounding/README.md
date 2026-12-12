# Paper 19 — Inelastic Seismic Separation Bounds

**Title:** *Inelastic Seismic Separation Bounds: Exact Equal-Period Yield-Asymmetry Pounding, Play-Operator Difference Bounds, and Breakdown of Equivalent-Linear Rules*  
**Authors:** Federico Carrone, Bautista Chesta, and Diego Kingston  
**Target Venue:** *Earthquake Engineering & Structural Dynamics* (EESD)

## Artifacts

- `main.typ` / `paper.pdf` — Full research manuscript (16 pp.)
- `engineering-guide.typ` / `engineering-guide.pdf` — 3-page Engineering Practice Companion
- `eesd/` — Self-contained EESD LaTeX + arXiv submission kit (`main.tex`, `refs.bib`, `Makefile`, `figures/*.pdf`, 15 pp.)
- `code/run_nonlinear_pounding_study.py` — 149-record (21-earthquake) benchmark across 4 hysteretic families + discrete-velocity-balanced EN 1998-1 / ASCE 7-22 $\delta = 0$ pulses (`verified_nonlinear_pounding.json`, `0/2,384` running-substep bound violations)
- `code/verify_opensees_pounding.py` — Independent OpenSeesPy 3.8.0 SDOF parity + 149-record tapered 1D shear-chain MDOF benchmark with explicit `-doRayleigh 1` and live modal free-decay damping check (`verified_opensees_pounding.json`, `1,341` histories forming `894` pairs)
- `code/generate_figures.py` — Generates all 4 vector SVG + PDF figures in `figures/`
- `scripts/check-axioms.sh` — Verifies `lake build NonlinearPounding` and audits all 43 core theorems in `NonlinearPounding/` via strict allow-list parser (`0 sorry`, standard Lean core axioms only)

## Quick Verification

```bash
bash papers/tier-a/19-nonlinear-seismic-pounding/scripts/check-axioms.sh
uv run --with numpy --with numba python3 papers/tier-a/19-nonlinear-seismic-pounding/code/run_nonlinear_pounding_study.py
uv run --with openseespy --with numpy --with numba python3 papers/tier-a/19-nonlinear-seismic-pounding/code/verify_opensees_pounding.py
```
