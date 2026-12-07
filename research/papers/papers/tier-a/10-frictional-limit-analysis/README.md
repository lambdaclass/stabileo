# Paper 1 — Non-Associative Frictional Limit Analysis

**Unloadable Contacts, Split-Slip Discontinuities, and End-to-End Certified Lower Bounds for Non-Associative Frictional Limit Analysis**

Part of [`research-structural-engineering`](../../README.md).

## Contents

| Path | Role |
|---|---|
| [`main.typ`](main.typ), [`refs.bib`](refs.bib), [`paper.md`](paper.md), [`main.tex`](main.tex) | Full research paper in Typst (primary), Markdown, and LaTeX. |
| [`../../FrictionalDuality/`](../../FrictionalDuality/) | Lean 4 formalization (`BilinearRLT.lean`, `Geometry.lean`, `Relaxation.lean`, `GeneralDiscontinuity.lean`, `PierPhaseTransition.lean`, `RatCheck.lean`, `Geometry3D.lean`, `RatCheck3D.lean`). |
| [`../../CertCheck.lean`](../../CertCheck.lean) | Standalone native exact-$\mathbb{Q}$ JSON certificate verifier (`certcheck`, plus 3D `certcheck3d`). |
| [`solver/`](solver/) | Standalone Rust RLT + sign-split solver (`clarabel` + `num-rational`). |
| [`certificates/`](certificates/) | All **19 / 19** 2D (+ **3 / 3** 3D in `certificates_3d/`) exact-$\mathbb{Q}$ JSON certificates independently verified from raw coordinates. |
| [`scripts/check-axioms.sh`](scripts/check-axioms.sh) | Static source audit + Lean 4 kernel `#print axioms` audit across all **24 core theorems** (shared `BilinearRLT` + 2D general $N$-block + 3D polyhedral). |
| [`scripts/verify-certs.sh`](scripts/verify-certs.sh) | Verifies all 19/19 exact-$\mathbb{Q}$ certificates + rejects 4/4 tampered certificates. |

## Quick Reproduction

From the repository root:

```bash
lake build FrictionalDuality certcheck
./papers/10-frictional-limit-analysis/scripts/check-axioms.sh
./papers/10-frictional-limit-analysis/scripts/verify-certs.sh
(cd papers/10-frictional-limit-analysis/solver && cargo test --release)
```
