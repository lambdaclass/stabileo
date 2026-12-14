# Paper 8 — Zero-Trust 2D & 3D Continuum Finite-Element Certification in Lean 4 (`ContinuumFEM`)

**Zero-Trust 2D and 3D Continuum Finite-Element Certification via Lax–Milgram, Prager–Synge Duality, and Bounded-Bit Interval Verification in Lean 4**

**Authors:** Federico Carrone, Bautista Chesta, and Diego Kingston  
Part of [`research-structural-engineering`](../../../README.md) (`ContinuumFEM`, **96 kernel-audited core theorems**, zero `sorry`, core axioms `{Classical.choice, Quot.sound, propext}` only).

## Contents

| Path | Role |
|---|---|
| [`main.typ`](main.typ), [`refs.bib`](refs.bib), [`paper.md`](paper.md), [`main.tex`](main.tex) | Full research manuscript in Typst (primary), Markdown, and LaTeX. |
| [`lean/ContinuumFEM/`](../../../../../lean/ContinuumFEM/) | Lean 4 formalization: `PragerSynge.lean` (14), `HilbertLaxMilgram.lean` (5), `MeshEquilibrium.lean` (14), `Tet3D.lean` (15), `Tet3DP2.lean` (6), `RatVerifier.lean` (7), `IntervalVerifier.lean` (12), `HybridVerifier3D.lean` (4), `ContinuumLimitAnalysis.lean` (13), `LimitVerifier.lean` (6) — **96 core theorems total**. |
| [`lean/CertCheckFEM.lean`](../../../../../lean/CertCheckFEM.lean), [`lean/CertCheckFEMFast.lean`](../../../../../lean/CertCheckFEMFast.lean), [`lean/CertCheckFEM3D.lean`](../../../../../lean/CertCheckFEM3D.lean), [`lean/CertCheckFEM3DP2.lean`](../../../../../lean/CertCheckFEM3DP2.lean), [`lean/CertCheckLimit.lean`](../../../../../lean/CertCheckLimit.lean) | Five standalone compiled native verifiers: `certcheckfem` (2D exact-$\mathbb{Q}$), `certcheckfem_fast` (2D bounded-bit `FixIv`), `certcheckfem3d` (3D $P_1$ `FixIv`), `certcheckfem3d_p2` (unstructured 3D $P_2$ Alfeld zero-tolerance exact-$\mathbb{Q}$ + `FixIv` with `--instance` binding), and `certchecklimit` (zero-tolerance exact-$\mathbb{Q}$ 2D/3D continuum static limit analysis with `--instance` binding). |
| [`code/generate_fem_certs.py`](code/generate_fem_certs.py), [`code/verified_results.json`](code/verified_results.json) | Exact-$\mathbb{Q}$ 2D criss-cross $P_2$ KKT / Markowitz reconstructor (8 classic benchmarks). |
| [`code/skfem_industrial_pipeline.py`](code/skfem_industrial_pipeline.py), [`code/industrial_verified_results.json`](code/industrial_verified_results.json) | Real `scikit-fem 12.0.2` 2D $P_2$ + dyadic FVS $C^1$ Airy (up to **16,384 triangles**) & 3D $P_1$ tetrahedral (up to **6,144 tetrahedra**) pipeline with exact `divTol = jmpTol = 0`. |
| [`code/unstructured_3d_alfeld_solver.py`](code/unstructured_3d_alfeld_solver.py), [`code/generate_v4_3d_benchmarks.py`](code/generate_v4_3d_benchmarks.py), [`code/v4_3d_verified_results.json`](code/v4_3d_verified_results.json), [`code/v4_3d_scaling_results.json`](code/v4_3d_scaling_results.json) | True unstructured 3D $P_2$ strongly-symmetric $H(\mathrm{div})$ Alfeld equilibrator + hardened exact-$\mathbb{Q}$ Boundary-Reaction/BFS-Tree/Double-Piola projector (ref LCM $= 8$), adaptive 3D Fichera corner (6 levels), extruded-vs-Alfeld negative control, and verified replay up to **50,400 physical Alfeld sub-tets (`245,889` $P_2$ DOFs, 33.93 s, 842.6 MB RSS, 101/98-bit rationals)**. |
| [`code/generate_v41_limit_benchmarks.py`](code/generate_v41_limit_benchmarks.py), [`code/v41_limit_verified_results.json`](code/v41_limit_verified_results.json) | 2D Clough–Tocher (`27x27`, LCM $= 3$) & 3D Alfeld (`96x96`, LCM $= 8$) `Clarabel` SOCP + exact-$\mathbb{Q}$ post-projected continuum static limit benchmarks (6-tet unit cube with certified static lower bound `1/1`, 2D bounded-box vM/MC/gravity strip footings up to `98.9%` of Prandtl, 3D 768-Alfeld-sub-tet vM/DP square footings). |
| [`code/generate_figures.py`](code/generate_figures.py), [`figures/`](figures/) | 4 publication-grade Computer-Modern SVG vector figures. |
| [`certificates/`](certificates/), [`certificates_fast2d/`](certificates_fast2d/), [`certificates_3d/`](certificates_3d/), [`certificates_3d_p2/`](certificates_3d_p2/), [`certificates_limit/`](certificates_limit/) | **36 committed certificates** (`8` exact-$\mathbb{Q}$ 2D + `2` bounded-bit 2D + `5` 3D $P_1$ + `15` unstructured 3D $P_2$ Alfeld + `6` exact-$\mathbb{Q}$ 2D/3D continuum static limit certs with companion `.instance.json` files). |
| [`scripts/check-axioms.sh`](scripts/check-axioms.sh) | Static source audit + multiline-safe Lean 4 kernel `#print axioms` audit across all 96 core theorems. |
| [`scripts/verify-certs-fem.sh`](scripts/verify-certs-fem.sh) | Verifies all **36/36** committed certificates (with `--instance` binding + exact coverage, SHA-256, and byte-for-byte stdout regression checks for limit benchmarks), confirms **36/36** adversarial tampers are rejected (exit 1), and accepts **2/2** opposite-sheet compression positive controls (exit 0) across all 5 binaries. |

## Quick Reproduction

Run `lake build` from `lean/` (at the repository root, or at the root of an extracted archive), then the scripts from `research/papers/` (in an extracted archive, from its root, with `lean` in place of `../../lean`):

```bash
export PATH="$HOME/.elan/bin:$HOME/.local/bin:$PATH"
(cd ../../lean && lake build ContinuumFEM certcheckfem certcheckfem_fast certcheckfem3d certcheckfem3d_p2 certchecklimit)
./papers/tier-a/08-continuum-fem-prager-synge/scripts/check-axioms.sh
./papers/tier-a/08-continuum-fem-prager-synge/scripts/verify-certs-fem.sh

# Run exact-Q boundary-reaction witness self-tests (rank-5 z-translation, pure-couple, analytic zero-gap):
uv run --with numpy --with scipy --with scikit-fem python3 papers/tier-a/08-continuum-fem-prager-synge/code/unstructured_3d_alfeld_solver.py

# Regenerate all 6 2D/3D continuum static limit SOCP certificates (~6s):
uv run --with clarabel --with numpy --with scipy --with scikit-fem python3 papers/tier-a/08-continuum-fem-prager-synge/code/generate_v41_limit_benchmarks.py

# Regenerate all 3D P2 core benchmarks (~25s) or 10k/50k scaling replay (~95s):
uv run --with numpy --with scipy --with scikit-fem python3 papers/tier-a/08-continuum-fem-prager-synge/code/generate_v4_3d_benchmarks.py core
```
