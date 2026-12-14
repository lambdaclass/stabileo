# *Earthquake Engineering & Structural Dynamics* (EESD) Submission Bundle

**Title:** Inelastic Seismic Separation Bounds: Exact Equal-Period Yield-Asymmetry Pounding, Play-Operator Difference Bounds, and Breakdown of Equivalent-Linear Rules  
**Authors:** Federico Carrone$^{1,2,*}$, Bautista Chesta$^{1,2}$, and Diego Kingston$^{1,2}$  
**Affiliations:**  
- $^1$Facultad de Ingeniería, Universidad de Buenos Aires, Buenos Aires, Argentina  
- $^2$Stabileo  
- $^*$Corresponding author: `mail@fcarrone.com`

## Bundle Contents

- `main.tex` — EESD review manuscript (`\documentclass[11pt,letterpaper]{article}`, 1-inch margins, `lineno` line numbers, numbered `natbib`/`unsrtnat` citations, Summary, Keywords, Novelty and Engineering Significance, Sections 1–7, Tables 1–5, Figures 1–4).
- `refs.bib` — 20 verified BibTeX entries, all cited in `main.tex`, zero BibTeX warnings.
- `figures/` — Vector PDF figures (`fig1_equal_period_asymmetry.pdf`, `fig2_mechanisms_christchurch_and_witness.pdf`, `fig3_phase_diagrams_and_rules.pdf`, `fig4_mdof_opensees_validation.pdf`).
- `Makefile` — Strict zero-warning / zero-overfull `pdflatex`/`bibtex` build gate.
- `main.pdf` — Compiled, visually inspected submission PDF.

## Compilation & Verification Commands

```bash
make distclean && make && make clean
# From repository root:
bash papers/tier-a/19-nonlinear-seismic-pounding/scripts/check-axioms.sh
```
