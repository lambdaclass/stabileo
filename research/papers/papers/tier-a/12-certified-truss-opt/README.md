# Paper 12 — Globally Certified Minimum-Weight Truss Optimization with Euler Buckling & Singular Optima

**Globally Certified Minimum-Weight Truss Optimization with Euler Buckling and Singular Optima: Exact-$\mathbb{Q}$ Positivstellensatz Certificates, Topology-Branch Elimination of Singularities, and Lean 4 Verification**

**Authors:** Federico Carrone, Bautista Chesta, and Diego Kingston  
Part of [`research-structural-engineering`](../../README.md) (`Formally Verified Structural Mechanics Monograph Series --- Paper 12`).

## Contents

| Path | Role |
|---|---|
| [`main.typ`](main.typ), [`refs.bib`](refs.bib), [`paper.md`](paper.md), [`main.tex`](main.tex) | Full research manuscript in Typst (primary), Markdown, and LaTeX. |
| [`../../CertifiedTrussOpt/`](../../CertifiedTrussOpt/) | Lean 4 formalization (`TrussModel.lean`, `KirschSingular.lean`, `BranchTree.lean`, `RatCheckTruss.lean` — 27 core theorems, zero `sorry`, core axioms only). |
| [`../../CertCheckTruss.lean`](../../CertCheckTruss.lean) | Standalone native exact-$\mathbb{Q}$ JSON certificate verifier (`certchecktruss`). |
| [`code/solve_truss_opt.py`](code/solve_truss_opt.py), [`code/verified_results.json`](code/verified_results.json) | Global spatial/topology branch-and-bound optimizer, Level-1 SOS conic dual, Kirsch singular certifier, and full 11-benchmark verified dataset. |
| [`code/generate_figures.py`](code/generate_figures.py), [`figures/`](figures/) | 4 publication-grade Computer-Modern SVG vector figures. |
| [`certificates/`](certificates/) | All **11 / 11** exact-$\mathbb{Q}$ JSON global optimality certificates independently verified from raw nodal coordinates. |
| [`scripts/check-axioms.sh`](scripts/check-axioms.sh) | Static source audit + Lean 4 kernel `#print axioms` audit across all 27 core theorems. |
| [`scripts/verify-certs-truss.sh`](scripts/verify-certs-truss.sh) | Verifies all 11/11 exact-$\mathbb{Q}$ certificates and confirms 5/5 tampered certificates are rejected (exit 1). |

## Quick Reproduction

From the repository root:

```bash
lake build CertifiedTrussOpt certchecktruss
./papers/12-certified-truss-opt/scripts/check-axioms.sh
./papers/12-certified-truss-opt/scripts/verify-certs-truss.sh
uv run --with numpy --with scipy --with clarabel python3 papers/12-certified-truss-opt/code/solve_truss_opt.py
uv run --with numpy --with matplotlib python3 papers/12-certified-truss-opt/code/generate_figures.py
```
