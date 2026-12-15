# SIAM Journal on Applied Mathematics (SIAP) Submission Bundle

**Title:** Rare-Gap Buckling in Intermittently Supported Members  
**Authors:** Federico Carrone, Bautista Chesta, and Diego Kingston  
**Affiliation:** Facultad de Ingeniería, Universidad de Buenos Aires, Buenos Aires, Argentina, and Stabileo  
**Corresponding Author:** Federico Carrone (`mail@fcarrone.com`)

## Bundle Contents

- `shared.tex` — Shared packages, mathematical notation, version-guarded TeX Live 2025 compatibility shim (active only when both `siamart220329` and `cleveref` are loaded), title, and author metadata.
- `main.tex` — Main SIAP manuscript (`\documentclass[review,onefignum,onetabnum]{siamart220329}`), containing Sections 1–6, Table 1 (Summary of Main Results and Verification Map), Tables 2–4 (core FEM bracketing and Monte Carlo benchmarks), and Figures 1–4.
- `supplement.tex` — Supplementary Materials (`\documentclass[supplement,onefignum,onetabnum]{siamart220329}`), containing:
  - **Section SM1:** Self-contained proofs of the five elementary regularity and variational lemmas (Lemmas SM1.1–SM1.5).
  - **Section SM2:** Deferred technical proofs from Sections 2 and 4 (Lemma 2.1 transfer/Schur-complement proof, Lemma 2.2(2),(4) Krylov adjugates and essential-support bounds, Lemma 4.1 almost-sure uniqueness, Lemma 4.2 Laplace-functional and witness-set verification, and Remark SM2.1 direct Leadbetter mixing check).
  - **Section SM3:** Complete 18-group SymPy symbolic verification ledger (Table SM1), condensed-inertia audit & six-point single-bay root-finding table (Table SM2), FEM mesh-refinement check (Table SM3), exact four-step midpoint-cut partition protocol, per-stream micro-gap regularization audit (Table SM4), and extended 109-trial pairwise ablation audit (Table SM5).
  - **Section SM4:** Complete Lean 4 formalization inventory of all 52 public audited algebraic/scalar core theorems across 4 submodules in `RareGapBuckling/` (Table SM6) and full computational reproducibility record.
- `refs.bib` — BibTeX bibliography formatted for `siamplain.bst` (22 keys, all cited in `main.tex`, 4 also cited in `supplement.tex`, zero uncited/missing keys; all 16 DOI-bearing entries—12 articles and 4 books—audited against the Crossref API).
- `figures/` — Vector PDF figures (`fig1_geometry_and_contraction.pdf`, `fig2_asymptotics_and_brackets.pdf`, `fig3_gumbel_shift.pdf`, `fig4_localization_and_misid.pdf`), plotted from `../code/verified_rare_gap_data.json` via `../code/generate_figures.py`.
- `Makefile` — Parallel-safe cross-referenced build pipeline for `main.pdf` and `supplement.pdf` serialized through `.siam_build.stamp`.

## Computational and Archive Provenance

All symbolic checks (Table SM1), single-bay root-finding tables (Table SM2), FEM discretization/bracketing/Monte Carlo/ablation benchmarks (Tables 2–4 and Tables SM3–SM5), and figure datasets (Figures 1–4) are generated deterministically by `../code/verify_rare_gap.py` and archived in `../code/verified_rare_gap_data.json` (schema version `2.0`, sections `module1_symbolic` and `module2_numerical`; Python `3.14.10`, `NumPy 2.5.4`, `SciPy 1.18.1`, `SymPy 1.14.0`, `PCG64` seeds `202601`–`202610+`). The algebraic subclaims in Table SM6 correspond to the 52 public declarations across 4 submodules in `RareGapBuckling/` (`leanprover/lean4:v4.34.1`).

## Compilation and Verification

Ensure `siamart220329.cls` and `siamplain.bst` are available in `SIAM_MACROS` (default `/tmp/siam_macros`) or on your TeX search path, then run:

```bash
make
```

The build is serialized via `.siam_build.stamp` (safe under `make -j`) and executes the coupled `pdflatex` + `bibtex` passes on `supplement.tex` and `main.tex` so `xr-hyper` cross-references settle completely.
- `make clean` removes intermediate LaTeX/BibTeX auxiliary files while retaining `main.pdf`, `supplement.pdf`, and `.siam_build.stamp` (so a subsequent `make` skips rebuilding unless sources changed).
- `make distclean` removes auxiliary files, `.siam_build.stamp`, `main.pdf`, and `supplement.pdf`; run `make distclean && make` for a full clean rebuild.

**Local verification record:** Both `main.pdf` and `supplement.pdf` were compiled and inspected locally against `siamart220329.cls` and `siamplain.bst` on TeX Live 2025 (`pdflatex` + `bibtex`) with zero LaTeX errors, zero BibTeX warnings, zero undefined references or citations, and visually checked rendered pages.

## SIAM Manuscript Central Upload Note

Both source files avoid `\cref`/`\Cref` in prose (using explicit `Section~\ref{...}`, `Theorem~\ref{...}`, `\eqref{...}`, and `\externaldocument[][nocite]{...}`), and the TeX Live 2025 `cleveref` shim in `shared.tex` is guarded by `\@ifclassloaded{siamart220329}` so it will not override newer SIAM class hooks. If uploading with a newer class file such as `siamart251216.cls`, change `siamart220329` to `siamart251216` in the `\documentclass` line of `main.tex` and `supplement.tex` and re-verify the compiled PDFs and cross-references on the target class.
