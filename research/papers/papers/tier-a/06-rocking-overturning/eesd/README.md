# *Earthquake Engineering & Structural Dynamics* (EESD) Submission Bundle

**Title:** Minimum Arias Intensity for Overturning a Slender Rocking Block: A Restitution Threshold and a Weak-Loss Limit  
**Authors:** Federico Carrone$^{1,2,*}$, Bautista Chesta$^{1,2}$, and Diego Kingston$^{1,2}$  
**Affiliations:**  
- $^1$Facultad de Ingeniería, Universidad de Buenos Aires, Buenos Aires, Argentina  
- $^2$Stabileo  
- $^*$Corresponding author: `mail@fcarrone.com`

## Bundle Contents

- `main.tex` — EESD review manuscript (`\documentclass[11pt,letterpaper]{article}`, 1-inch margins, `lineno` review line numbers, numbered `natbib`/`unsrtnat` citations in order of first appearance, Summary, Keywords, Novelty and Engineering Significance highlights, Sections 1–6, Appendices A–B, Tables 1–4, and Figures 1–3). Relative to the two-column Typst manuscript `../main.typ`, `main.tex` adds EESD review frontmatter (Summary, Keywords, Novelty and Engineering Significance), expanded literature and engineering-interpretation discussion, Appendix A (small-amplitude scaling derivation, algebraic pumping identity, and rank-2 determinant certificate), and Appendix B (reproducibility commands and SHA-256 artifact digests).
- `refs.bib` — 19 DOI-bearing BibTeX entries, all 19 cited in `main.tex`, zero uncited or missing keys; numbered in order of first appearance via `unsrtnat`.
- `figures/` — Vector PDF figures (`fig1_rocking_phase_and_bounds.pdf`, `fig2_optimal_rocking_waveforms.pdf`, `fig3_real_structures_arias.pdf`).
- `Makefile` — Portable, `.NOTPARALLEL:`, `.DELETE_ON_ERROR:` PATH-based `pdflatex`/`bibtex` build pipeline with `figures/*.pdf` dependencies and a log/blg pattern check gate that first asserts `test -r main.log && test -r main.blg` and then requires `grep` exit code `1` (no match, failing on matches `0` or read/syntax errors `>= 2`) for selected LaTeX/BibTeX warning, undefined-reference, rerun, and overfull-`\hbox` patterns (ensuring a failed gate deletes any stale `main.pdf`).
- `main.pdf` — Compiled, visually inspected submission PDF.

## Formal & Numerical Verification Audit

- **Public artifact locator:** All Lean 4 modules, verification scripts, and witness archives are hosted at `https://github.com/unbalancedparentheses/research-structural-engineering` (pinned commit `4c4cb68` and companion Zenodo release archive).
- **Mathematical alignment:** Synchronized with `../main.typ` across all theorems (Theorems 1–6), Proposition 1 (countable-excursion backward reduction), Remark 1 (forward Zeno accumulation and restart from rest), Tables 1–3, and Table 4 (Lean 4 formalization map).
- **Lean 4 kernel audit (35/35 mapped theorems):** All 35 public declarations mapped in Table 4 across the six modules in `../../../../RockingOverturning/` (`Core.lean`, `ExcursionPositivity.lean`, `PhaseTransition.lean`, `Certificates.lean`, `WeakLossLimit.lean`, `WeakLossAsymptotics.lean`; 115 public + 1 private theorem/lemma declarations total, zero `sorry` in code) have been verified under `leanprover/lean4:v4.34.1` via `#print axioms` to depend solely on `{propext, Classical.choice, Quot.sound}` (zero `sorryAx`, zero `ofReduceBool`). Automated script `../scripts/check-axioms.sh` audits 33 core declarations plus comment-stripped zero-`sorry` checks; appending the two additional mapped declarations (`phase_transition_below_half_general` and `linear_storage_physical_all`) via `lake env lean --stdin` reproduces the full 35/35 kernel check in one command (below).
- **Companion numerical certificates (SHA-256 digests):** Tables 1–2 print outward-rounded summaries of full finite-decimal token chains `{(y_k, L_k)}`, exact rational quadratic storage witnesses `(a, b) ∈ Q^2`, small-/large-`L` tail enclosures, and `eta = 1e-10` terminal-perturbation slacks evaluated at 60/80-digit `mpmath.iv` working precision and archived in `../code/`:
  - `../code/certified_witnesses.json`: `aecf6f0af6a25c8ff947149f7170fe8079f59579b809e1c4f54abd4ee2892528`
  - `../code/certify_outward_bounds.py`: `bbba873b5068b34f1e66527ce31a3fb98cc490fb3c3a224db31277eb34461358`
  - `../code/verify_nonlinear_multi.py`: `28ddda33d2cbd48d206ebf7bd4a33b8c30007ea2cd6e7d5dc0aeb1dbfa15d0f2`
  - `../code/verify_rocking.py`: `2fed1fa9a7d71f844ba2bd16534677d9caa9db3836c3eaf3811fd179984f8509`
- **Build & typography gate:** Verified via `make distclean && make` (confirming `test -r main.log && test -r main.blg` and `grep` exit code `1` on the checked warning/undefined/rerun/overfull-`\hbox` and BibTeX patterns), yielding zero LaTeX errors, zero LaTeX warnings, zero BibTeX warnings/errors, zero undefined references or citations, and `0.0pt` maximum overfull `\hbox`.

## Compilation & Verification Commands

```bash
# Build EESD PDF (with readable-log and grep exit-1 pattern gate)
make distclean && make

# Remove intermediate auxiliary files while keeping main.pdf
make clean

# From repository root: build Lean 4, audit all 35 mapped theorems via #print axioms, and run numerical benchmarks
lake build RockingOverturning
./papers/tier-a/06-rocking-overturning/scripts/check-axioms.sh && printf 'import RockingOverturning\n#print axioms RockingOverturning.phase_transition_below_half_general\n#print axioms RockingOverturning.linear_storage_physical_all\n' | lake env lean --stdin
./papers/tier-a/06-rocking-overturning/scripts/run-benchmarks.sh
```
