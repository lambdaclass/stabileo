# SIAM Journal on Control and Optimization (SICON) Submission Bundle

**Title:** The Price of Having No Preview in Stroke-Limited Seismic Isolation  
**Authors:** Federico Carrone (corresponding author, `mail@fcarrone.com`), Bautista Chesta, and Diego Kingston  
**Affiliation:** Facultad de Ingeniería, Universidad de Buenos Aires, Buenos Aires, Argentina, and Stabileo

## Contents

- `main.tex` — Main SICON article (`\documentclass[review,onefignum,onetabnum]{siamart220329}`), containing Sections 1–6, Table 1 (Summary of Main Results, Regimes, and Verification Map), the main tables (including the primary $D = 0.30\,\mathrm{m}$ and cross-stroke benchmark summary), and all 4 vector PDF figures.
- `supplement.tex` — Supplementary Materials (`\documentclass[supplement,onefignum,onetabnum]{siamart220329}`), containing Sections SM1–SM8: functional-analytic proofs (SM1–SM4), Axis A/B coexistence constructions (SM5), full proof of Theorem 4.2, exact finite-margin lower-bound derivations, and variation-of-constants / uniform-oracle-convergence estimates supplementing the main-text proof of Theorem 4.3 (SM6), pure-inertia exact rational derivations and 3-branch separation proof (SM7), and computational verification protocols, MPC prediction details, the full 24-row multi-stroke empirical benchmark table, and the complete Lean 4 declaration inventory of `NoPreviewIsolation/` (SM8).
- `shared.tex` — Shared title, authors, running headers, theorem/remark definitions, mathematical macros, and a `siamart220329`-scoped TeX Live 2025 `cleveref` shim.
- `refs.bib` — BibTeX bibliography formatted via `siamplain.bst` (29 entries: 28 cited in `main.tex`, plus `Rockafellar1970` cited in `supplement.tex`; conference acronyms `{L4DC}` and `{ACC}` protected; 23 entries include DOI fields, including the ESM v3.0 dataset DOI `10.13127/esm.3`; BibTeX warning/error-free logs are checked during builds and via `make check`, while publisher/Crossref/DataCite DOI provenance was audited independently).
- `figures/` — Vector PDF figures (`fig1_isolation_and_usr_family.pdf`, `fig2_frontier_and_escalation.pdf`, `fig3_delay_blowup_matching.pdf`, `fig4_earthquake_benchmark.pdf`).
- `Makefile` — Portable cross-referenced build of `main.pdf` and `supplement.pdf` using `.NOTPARALLEL:` and `.DELETE_ON_ERROR:`. During the `main.pdf`/`supplement.pdf` build recipe (and standalone via `make check`, provided the logs have not yet been removed by `make clean`), it verifies readability of `main.log`, `supplement.log`, `main.blg`, and `supplement.blg` and requires strict no-match `grep` exit status (`1`) for undefined references, rerun notices, multiply-defined labels, and BibTeX warnings/errors.

## Companion Code, Data, and Lean 4 Archive

The computational verification suite (`code/independent_verifier.py`, `code/verified_w3_data.json`, `code/theorem2b_witnesses.json`, `code/benchmark_149_manifest.json`, waveform data, and generators) and the Lean 4 library (`NoPreviewIsolation/`) referenced in Section SM8 of `supplement.tex` are publicly archived in the companion repository:

- Repository: `https://github.com/unbalancedparentheses/research-structural-engineering` (article directory `papers/tier-a/16-price-of-no-preview-isolation/` and Lean 4 library `NoPreviewIsolation/`).
- Release archive: companion Zenodo release archive `sicon-r4-archive` (exact SHA-256 digests listed in Section SM8.4 of `supplement.tex`).

## Building

Ensure `pdflatex` and `bibtex` are on `PATH` (or override `PDFLATEX=... BIBTEX=...`) and that `siamart220329.cls` and `siamplain.bst` are either in your TeX search path, in the current directory, or specified via `SIAM_MACROS_DIR`:

```bash
make distclean && make SIAM_MACROS_DIR=/path/to/siam_macros
make check   # standalone log/BibTeX verification (requires readable .log/.blg before make clean)
make clean   # removes intermediate .aux/.bbl/.blg/.log/.out/.thm/.toc/.lof/.lot while keeping PDFs
```

Note that running `make` when `main.pdf` and `supplement.pdf` are already up to date skips the build recipe (and its log checks); invoke `make check` before `make clean`, or rebuild cleanly via `make distclean && make`, to re-verify the logs.

### SIAM Class & TeX Live 2025 Note

Both `main.tex` and `supplement.tex` are compiled and visually inspected against `siamart220329.cls` under TeX Live 2025. All cross-references use explicit `Section~\ref{...}`, `Theorem~\ref{...}`, `Lemma~\ref{...}`, `Proposition~\ref{...}`, `Corollary~\ref{...}`, `Remark~\ref{...}`, `Table~\ref{...}`, `Figure~\ref{...}`, and `\eqref{...}` (no `\cref`/`\Cref`). The TeX Live 2025 `cleveref`/`ntheorem` compatibility shim in `shared.tex` is guarded by `\@ifclassloaded{siamart220329}`, so when switching to another SIAM class version (e.g., `siamart251216.cls` for SIAM Manuscript Central), the shim is bypassed automatically; recompile and inspect both outputs under the target class.
