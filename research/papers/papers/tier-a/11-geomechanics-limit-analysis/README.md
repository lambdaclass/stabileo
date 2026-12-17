# Paper 8 — Non-Associative Cohesive-Frictional Geomechanics Limit Analysis

**End-to-End Certified Lower Bounds for Non-Associative Cohesive-Frictional Geomechanics: General Dilation Angle $\psi \in [0, \phi]$, Davis Equivalence Breakdown, and Exact-$\mathbb{Q}$ Certification of Slopes, Retaining Walls, and Shallow Foundations**

Authors: **Federico Carrone, Bautista Chesta, and Diego Kingston**  
Part of [`research-structural-engineering`](../../README.md) (*Formally Verified Structural Mechanics Monograph Series — Paper 11*).

## Contents

| Path | Role |
|---|---|
| [`main.typ`](main.typ), [`refs.bib`](refs.bib), [`paper.md`](paper.md), [`main.tex`](main.tex) | Full research paper in Typst (primary), Markdown, and LaTeX. |
| [`../../GeomechanicsLimit/`](../../GeomechanicsLimit/) | Lean 4 formalization (`CohesiveContact.lean`, `DavisAndDiscontinuity.lean`, `RatCheckGeo.lean`), sharing its bilinear Positivstellensatz & sign-split core with Paper 10 via [`../../FrictionalDuality/BilinearRLT.lean`](../../FrictionalDuality/BilinearRLT.lean); associated/comparison *continuum* Mohr–Coulomb & Drucker–Prager footing certification lives in [`../../ContinuumFEM/ContinuumLimitAnalysis.lean`](../../ContinuumFEM/ContinuumLimitAnalysis.lean) (`certchecklimit`, Paper 8). |
| [`../../CertCheckGeo.lean`](../../CertCheckGeo.lean) | Standalone compiled native exact-$\mathbb{Q}$ JSON verifier (`certcheckgeo`). |
| [`code/solve_geomechanics.py`](code/solve_geomechanics.py) | Exact-$\mathbb{Q}$ simplex-vertex dual Positivstellensatz + big-$M$-free sign-split solver (`scipy`/HiGHS + `fractions.Fraction`). |
| [`code/verified_results.json`](code/verified_results.json) | Machine-generated metrics for all 16 verified benchmarks and parametric sweeps. |
| [`code/generate_figures.py`](code/generate_figures.py) & [`figures/`](figures/) | 4 Computer-Modern SVG vector figures generated directly from verified certificates. |
| [`certificates/`](certificates/) | All **16 / 16** exact-$\mathbb{Q}$ JSON certificates independently verified from raw coordinates. |
| [`scripts/check-axioms.sh`](scripts/check-axioms.sh) | Static source audit + Lean 4 kernel `#print axioms` audit across all **32 core theorems**. |
| [`scripts/verify-certs-geo.sh`](scripts/verify-certs-geo.sh) | Verifies all **16/16** exact-$\mathbb{Q}$ certificates + rejects **4/4** tampered certificates. |

## Quick Reproduction

From the repository root:

```bash
lake build GeomechanicsLimit certcheckgeo
./papers/11-geomechanics-limit-analysis/scripts/check-axioms.sh
(cd papers/11-geomechanics-limit-analysis && uv run --with numpy --with scipy python3 code/solve_geomechanics.py)
./papers/11-geomechanics-limit-analysis/scripts/verify-certs-geo.sh
(cd papers/11-geomechanics-limit-analysis && uv run --with matplotlib --with numpy python3 code/generate_figures.py)
```
