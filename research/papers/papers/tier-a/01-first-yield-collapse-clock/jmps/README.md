# JMPS Submission Bundle (`elsarticle` v3.5)

Official Elsevier **`elsarticle` (v3.5)** submission package for *Journal of the Mechanics and Physics of Solids* (JMPS), accompanying:

> **First Yield Sets the Small-Noise Collapse Exponent in Elastoplastic $P$--$\Delta$ Oscillators**  
> Federico Carrone$^{a,b,*}$, Bautista Chesta$^{a,b}$, Diego Kingston$^{a,b}$  
> $^a$ Facultad de Ingenier\'ia, Universidad de Buenos Aires, Av. Paseo Col\'on 850, C1063ACV Buenos Aires, Argentina  
> $^b$ Stabileo, Buenos Aires, Argentina

## Package Contents

- `main.tex` / `main.pdf` — Main manuscript (`\documentclass[preprint,11pt,number]{elsarticle}`, `\bibliographystyle{elsarticle-num}`, Sections 1–7, Theorems 1–7, Declaration of Competing Interest, Data Availability, Appendix A.1–A.13, References).
- `supplement.tex` / `supplement.pdf` — Electronic Supplementary Material (Online Resource 1; Sections S1–S8, Tables S1–S15), bidirectionally cross-referenced with `main.tex` via `xr-hyper`.
- `highlights.txt` — Five JMPS Highlights bullets, each strictly $\le 85$ characters including spaces (upload as a separate Word document in Elsevier's submission portal).
- `refs.bib` — Complete BibTeX bibliography (38 entries, 100% cited), verified against Crossref, publisher pages, and institutional repository metadata.
- `figures/` — Eight publication-grade vector PDF figures (`fig0a`–`fig5`, `fig8_dual_frame_dichotomy.pdf`).
- `Makefile` — Reproducible multi-pass build with strict zero-error, zero-warning, zero-overfull, zero-BibTeX-warning verification gate.

## Build Instructions

From the repository root (using the pinned TeX Live 2025 Nix shell):

```bash
nix develop --command bash -c 'cd papers/tier-a/01-first-yield-collapse-clock/jmps && make distclean && make'
```

Available targets:
- `make` / `make all`: builds `main.pdf`, `supplement.pdf`, and their build logs (`main.log`, `supplement.log`, `main.blg`, `supplement.blg`) with converged bidirectional `xr-hyper` cross-references and executes `make verify`.
- `make verify`: verifies readable logs, exact `grep` exit status `1` across all LaTeX/BibTeX error, warning, overfull `\hbox`/`\vbox`, undefined-reference, and affiliation checks, direct `pdftotext` and `pdfinfo` exit-status checks (never masked in pipelines), plus the 5-bullet $\le 85$-character Highlights check.
- `make clean`: removes intermediate build files while keeping `main.pdf` and `supplement.pdf` (a subsequent `make` cleanly rebuilds logs and passes `verify`).
- `make distclean`: removes all intermediate files and compiled PDFs.

## Verification Code, Scope of Regeneration, and Data Checksums (SHA-256)

Located in `../code/` (hosted at `https://github.com/unbalancedparentheses/research-structural-engineering`, directory `papers/tier-a/01-first-yield-collapse-clock/code/`, and to be deposited as an immutable Zenodo archive upon submission):

- `code/verify_flagship_a.py` (`df4144aa935c3681ab20a4beb932a45327670cfdd1879b7f2e7129af868c52dc`): regenerates Blocks 0–5 of `code/flagship_a_data.json` from scratch (time-step/bias checks, scalar stopping-time ensembles, Lemma 3.2 audits, exact overdamped quadrature and hardening crossovers, kinetic damping sweeps, and two-story shear-frame simulations/optimal-control runs). When updating an existing `code/flagship_a_data.json`, it preserves the archived `v3_supplemental_checks` follow-up audit block rather than regenerating that preserved block from scratch.
- `code/verify_ou_extension.py` (`68d41a3c8ed2a064c14c8788d64bcc9f61ca62f995393cea310fd0c4109a380a`): independently regenerates all four blocks of `code/ou_extension_data.json` (`analytic_audits`, `main_sweep`, `step_refinement_audit`, `drawdown_diagnostic`; Section S8, Tables S13–S15) from scratch.
- `code/flagship_a_data.json` (`ff2c4f8534f9d1583cd21c6897b8dfbc30c7c6b2abae4b9df87d22db9157da77`): archived Blocks 0–5 outputs plus the preserved `v3_supplemental_checks` follow-up audit block (Table S1 enumerates all keys).
- `code/ou_extension_data.json` (`e7cdeafe2417d5127403f0e1abed1a6226a9a84e9bc79637f3b711aaf92617f0`): archived finite-correlation-time Ornstein--Uhlenbeck audit dataset (Section S8, Tables S13–S15).
- `code/verify_dual_frame_dichotomy.py` (`e5c4234bdca7ba480b009a6ef0e2419460153fe8c93ab5906b5748362293a85b`): independently regenerates all four blocks of `code/dual_frame_dichotomy_data.json` (Theorems 6 and 7; Section 6.6).
- `code/dual_frame_dichotomy_data.json` (`fe2611049a4dec6506765222a0a85d3885fb24d132bd797635c8a9fd5f0473ec`): archived BAOAB-Moreau ensembles, step-size sensitivity checks, fixed-threshold $\mathcal{R}_1$ sweep, 1-DOF kinetic hardening runs, and numerical Kamke box-covering upper-bound audits.
- `FirstYieldCollapseClock/DualFrameDichotomy.lean` (`39f639b7b44c5d065858e3bad31ca28bf8a25479898145bcc18a42c7f48a2fe5`): 21 zero-`sorry` Lean 4 finite-dimensional algebraic, matrix, Schur-complement, controllability, positive-$\mathbf{N}$ power, plastic-drift sign, energy-splitting, Perron-progress, and exact rational witness theorems (including $4 \times 4$ Lyapunov equations) verified by `lake build FirstYieldCollapseClock`.
