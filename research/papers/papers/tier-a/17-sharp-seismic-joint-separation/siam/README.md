# SIAM Journal on Applied Mathematics (SIAP) Submission Bundle

**Title:** Sharp Bounds on Seismic Separation under a Common Response-Spectrum Constraint  
**Authors:** Federico Carrone (corresponding author, `mail@fcarrone.com`), Bautista Chesta, and Diego Kingston  
**Affiliation:** Facultad de Ingeniería, Universidad de Buenos Aires, Av. Paseo Colón 850, C1063ACV Buenos Aires, Argentina, and Stabileo, Buenos Aires, Argentina

## Contents

- `main.tex` — Complete SIAP manuscript (`\documentclass[review,onefignum,onetabnum]{siamart220329}`, compiled length 29 review pages including 4 vector figures, 4 tables, and complete proofs; SIAP's 20-page guideline requires editorial justification for substantial deviations or moving verification/benchmark tables to Supplementary Materials upon editorial request), containing Sections 1–8, Theorems 1, 2, 3, 4, 5A, 5B, 6 and Lemma 3.1 with complete self-contained proofs, Tables 1–4, Figures 1–4, the Lean 4 formalization manifest (`50` `theorem` + `67` `lemma` declarations), the four zero-tolerance interval certificate packages, the empirical study on 149 records from 21 historical earthquakes, and Reproducibility & Data Availability.
- `refs.bib` — BibTeX bibliography formatted via `siamplain.bst` (28 entries, all 28 cited in `main.tex`, zero uncited, zero missing, zero BibTeX warnings/errors).
- `figures/` — Vector PDF figures (`fig1_slow_envelope_hierarchy.pdf`, `fig2_unequal_and_witnesses.pdf`, `fig3_physical_counterexample.pdf`, `fig4_earthquake_benchmark.pdf`).
- `Makefile` — Portable build of `main.pdf` using PATH-based `pdflatex`/`bibtex`, `SIAM_MACRO_DIR`/`SIAM_MACROS` (`TEXINPUTS`/`BSTINPUTS`), `kpsewhich`-tracked resolved `.cls`/`.bst` dependencies, `.NOTPARALLEL:`, `.DELETE_ON_ERROR:`, and a fresh-build `verify`/`rebuild` gate checking LaTeX/Font/Class/unexpected-Package/PDF-string warnings (excluding only the two upstream `siamart220329.cls` / TeX Live 2025 `nameref` `\label` and `hyperref` bookmark-anchor notices), overfull hboxes and vboxes, undefined/multiply-defined/duplicate-destination references, and BibTeX warnings/errors without exit-code masking.

## Companion Code, Data, and Lean 4 Archive

All code, exact rational certificates (`certificates.json`, SHA-256 `ecb42c54d94a2177b23786c204e4b03a2d9ea99f162c2f52bbcd8817623fa3d5`), empirical benchmark data, and machine-checked Lean 4 proofs are archived in the companion repository:

- Repository: `https://github.com/unbalancedparentheses/research-structural-engineering`
- Manuscript directory: `papers/tier-a/17-sharp-seismic-joint-separation/`
- Standalone verifier release replay: `python3 -O code/verify_seismic_joint.py --check-release`
- Lean 4 formalization: `SeismicJointSeparation/` (5 submodules, 3,926 lines + 5-line root import; 50 `theorem` + 67 `lemma` declarations, 0 `sorry`; audited via `bash SeismicJointSeparation/check_axioms.sh`)

## Building

Ensure `pdflatex` and `bibtex` are on `PATH` (or override `PDFLATEX=... BIBTEX=...`) and that `siamart220329.cls` and `siamplain.bst` are either on your TeX search path, in the current directory, or located in `SIAM_MACRO_DIR` (note: SIAM's proprietary macro files are intentionally not committed to this repository):

```bash
make SIAM_MACRO_DIR=/path/to/siam_macros rebuild  # clean rebuild + strict log/BibTeX verification
make SIAM_MACRO_DIR=/path/to/siam_macros verify   # alias for rebuild
make clean   # removes intermediate .aux/.bbl/.blg/.log/.out/.thm/.toc/.lof/.lot while keeping main.pdf
```

### Tested TeX Live 2025 & `siamart220329` Compatibility Note

`main.tex` was compiled, verified for zero duplicate PDF destinations, and visually inspected with `siamart220329.cls` (v1.4.4) under TeX Live 2025 (`LaTeX2e <2025-11-01>`). All cross-references use explicit `Section~\ref{...}`, `Theorem~\ref{...}`, `Lemma~\ref{...}`, `Table~\ref{...}`, `Figure~\ref{...}`, and `\eqref{...}` (no `\cref`/`\Cref`). The compatibility shim in `main.tex` checks class/package/macro presence (`\@ifclassloaded{siamart220329}`, `\@ifpackageloaded{cleveref}`, `\@ifundefined{cref@old@refstepcounter}`) rather than TeX kernel version numbers and is intended specifically for this tested TeX Live 2025 / `siamart220329` environment; migrating to a newer SIAM class should be tested separately without the shim.
