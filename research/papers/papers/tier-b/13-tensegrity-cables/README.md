# Paper 13 — End-to-End Certified Tensegrity Superstability and Unilateral Cable Snap-Back Bounds

**End-to-End Certified Tensegrity Superstability and Unilateral Cable Snap-Back Bounds: Exact-$\mathbb{Q}$ $LDL^T$ Stress-Matrix Certification in Lean 4 and Variational $L^2$ Slackening Shock Envelopes**

**Authors:** Federico Carrone, Bautista Chesta, and Diego Kingston  
Part of [`research-structural-engineering`](../../README.md) (`Formally Verified Structural Mechanics Monograph Series --- Paper 13`).

## Contents

| Path | Role |
|---|---|
| [`main.typ`](main.typ), [`refs.bib`](refs.bib), [`paper.md`](paper.md), [`main.tex`](main.tex) | Full research manuscript in Typst (primary), Markdown, and LaTeX. |
| [`../../TensegrityCables/`](../../TensegrityCables/) | Lean 4 formalization (`Superstability.lean`, `CableSnapBack.lean`, `RatCheckTensegrity.lean` — 33 core theorems, zero `sorry`, core axioms only). |
| [`../../CertCheckTensegrity.lean`](../../CertCheckTensegrity.lean) | Standalone native exact-$\mathbb{Q}$ JSON certificate verifier (`certchecktensegrity`) supporting both free-standing Connelly superstability and Dirichlet-anchored cable-net uniqueness. |
| [`code/verify_tensegrity.py`](code/verify_tensegrity.py), [`code/verified_results.json`](code/verified_results.json) | Exact-$\mathbb{Q}$ $LDL^T$ / affine-kernel / non-conic certificate exporter (8 benchmarks) + independent RK4 unilateral cable slackening & snap-back verification suite (4 engineering structures). |
| [`code/generate_figures.py`](code/generate_figures.py), [`figures/`](figures/) | 4 publication-grade Computer-Modern SVG vector figures. |
| [`certificates/`](certificates/) | All **8 / 8** exact-$\mathbb{Q}$ `tensegrity-cert.v1` JSON certificates independently verified from raw nodal coordinates. |
| [`scripts/check-axioms.sh`](scripts/check-axioms.sh) | Static source audit + Lean 4 kernel `#print axioms` audit across all 33 core theorems. |
| [`scripts/verify-certs-tensegrity.sh`](scripts/verify-certs-tensegrity.sh) | Verifies all 8/8 exact-$\mathbb{Q}$ certificates and confirms 4/4 tampered certificates are rejected (exit 1). |

## Quick Reproduction

From the repository root:

```bash
export PATH="$HOME/.elan/bin:$PATH"
lake build TensegrityCables certchecktensegrity
./papers/13-tensegrity-cables/scripts/check-axioms.sh
uv run --with numpy --with scipy python3 papers/13-tensegrity-cables/code/verify_tensegrity.py
./papers/13-tensegrity-cables/scripts/verify-certs-tensegrity.sh
uv run --with numpy --with matplotlib python3 papers/13-tensegrity-cables/code/generate_figures.py
```
