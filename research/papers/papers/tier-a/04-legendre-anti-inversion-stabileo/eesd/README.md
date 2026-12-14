# *Earthquake Engineering & Structural Dynamics* (EESD) Submission Bundle

**Title:** Mitigating Upper-Story Seismic Collapse Localization in Steel Moment Frames via Sturm–Liouville Legendre Shear Envelopes  
**Authors:** Federico Carrone$^{1,2,*}$, Bautista Chesta$^{1,2}$, and Diego Kingston$^{1,2}$  
**Affiliations:**  
- $^1$Facultad de Ingeniería, Universidad de Buenos Aires, Buenos Aires, Argentina  
- $^2$Stabileo  
- $^*$Corresponding author: `mail@fcarrone.com`

## Bundle Contents

- `main.tex` — EESD review manuscript (`\documentclass[11pt,letterpaper]{article}`, 1-inch margins, `lineno` line numbers, numbered `natbib`/`unsrtnat` citations, Summary, Keywords, Novelty and Engineering Significance, Sections 1–7, Appendix A.1–A.4, Tables 1–6 and A.1–A.2, Figures 1–6).
- `refs.bib` — 32 verified BibTeX entries, all cited in `main.tex`, zero BibTeX warnings.
- `figures/` — 6 vector PDF figures (`fig0_legendre_mechanism_and_headline.pdf` through `fig5_sensitivity_and_certification.pdf`).
- `Makefile` — Strict zero-warning / zero-overfull `pdflatex`/`bibtex` build gate.
- `main.pdf` — Compiled, visually inspected submission PDF.

## Compilation Command

```bash
make distclean && make && make clean
```
