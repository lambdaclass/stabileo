# *Earthquake Engineering & Structural Dynamics* (EESD) Submission Bundle

**Title:** Exact Minimum Arias Intensity for a Coulomb Friction-Pendulum Base Isolator: First-Order Reversal Cascade, Weak-Friction Asymptotics, and the Factor-of-Two Breakdown of Equivalent Linearization  
**Authors:** Federico Carrone$^{1,2,*}$, Bautista Chesta$^{1,2}$, and Diego Kingston$^{1,2}$  
**Affiliations:** $^{1}$Facultad de Ingeniería, Universidad de Buenos Aires, Buenos Aires, Argentina; $^{2}$Stabileo  
**Corresponding author:** `mail@fcarrone.com`

## Bundle Contents

- `main.tex` — Single-column Wiley/EESD review manuscript (`\documentclass[11pt,letterpaper]{article}`, 1-inch margins, `lineno` peer-review line numbers, `natbib` `[numbers,sort&compress]` with `unsrtnat`). Synchronized with the canonical manuscript (`../main.typ`), including the selected 41-theorem verified Lean 4 public theorem map (Table 3) matching `../../../../FrictionIsolator/*.lean`.
- `main.pdf` — Compiled 20-page publication-ready PDF (letter size; compiles cleanly under `make distclean && make` with 0 compilation errors and 0 matches in `main.log`/`main.blg` for the checked warning, undefined-reference, rerun, and overfull-`\hbox` patterns).
- `refs.bib` — 15 BibTeX entries, all 15 cited in `main.tex` in order of first appearance via `unsrtnat.bst`, with clickable line-breaking DOIs (the `\doi` macro applies RFC-3986 percent-encoding of `<`/`>` for the legacy Makris & Chang 2000 SICI identifier).
- `figures/` — Vector PDF figures embedded directly into `main.tex` and listed explicitly in `Makefile`:
  - `fig1_fps_system_and_phases.pdf` (Figure 1: spherical FPS geometry and exact global minimum $\mathcal{E}^*(\mu)$ vs. benchmarks)
  - `fig3_optimal_waveforms.pdf` (Figure 2: RK4-integrated optimal trajectories and controls for $K^* = 0, 1, 4$)
  - `fig2_phase_cascade_and_den_hartog.pdf` (Figure 3: weak-friction two-term sandwich / $2\times$ Den Hartog gap and first-order branch coexistence)
  - `fig4_epp_ratcheting.pdf` (Figure 4: undamped elastoplastic ratcheting contrast in Appendix A)
- `Makefile` — Portable serialized (`.NOTPARALLEL:`, `.DELETE_ON_ERROR:`) PATH-based `pdflatex`/`bibtex` build with explicit required figure dependencies and a log-grep `check` target that requires readable `main.log` and `main.blg`, searches those two logs for specified LaTeX/package/pdfTeX/BibTeX warning, undefined-reference, rerun, and overfull-`\hbox` patterns, and distinguishes `grep` exit status `1` (clean) from `0` (match found) or `>= 2` (execution failure).

## Building and Clean-Room Verification

Ensure `pdflatex` and `bibtex` are on `PATH` (or override `PDFLATEX=... BIBTEX=...`). To perform a clean-room verification build from scratch:

```bash
make distclean && make   # fresh build + strict zero-warning/zero-overfull check gate
make clean               # removes auxiliary files (.aux, .bbl, .blg, .log, .out, ...) while keeping main.pdf
make distclean           # removes auxiliary files and main.pdf
```

Using the repository Nix environment:

```bash
nix develop /path/to/research-structural-engineering --command bash -c 'make distclean && make && make clean'
```

*(Note: running `make check` after `make clean` intentionally fails because `main.log` and `main.blg` are removed; always verify via `make distclean && make`.)*

## Formal Verification (`#print axioms`) and Companion Archive

The standalone `eesd/` submission bundle contains the LaTeX manuscript, bibliography, figures, `Makefile`, and this `README.md`. All companion Lean 4 modules, `#print axioms` verification commands, Python certification/RK4 scripts, and JSON interval enclosures are hosted in the public companion repository:

- **Repository:** `https://github.com/unbalancedparentheses/research-structural-engineering`
- **Pinned commit:** `d13f23b723b8a846827a245b89c10fc7d3f11612`
- **Archival snapshot:** A versioned Zenodo companion archive containing the Lean declarations, `#print axioms` output, Python scripts, and interval endpoints will be deposited upon acceptance.

The companion Lean 4 development (`../../../../FrictionIsolator/`, toolchain `leanprover/lean4:v4.34.1`, Mathlib `v4.34.1`) contains **118 public** and **17 private** theorem/lemma declarations across 5 modules (`HalfCycle.lean`: 31 pub., 3 priv.; `MultiReversal.lean`: 38 pub., 4 priv.; `GlobalOptimality.lean`: 30 pub., 10 priv.; `WeakFriction.lean`: 14 pub., 0 priv.; `ElastoplasticContrast.lean`: 5 pub., 0 priv.), with **zero `sorry` in code** (the 5 textual occurrences of the substring `sorry` appear exclusively inside module-header docstring comments stating ``zero `sorry` ``). As documented in Section 6 of `main.tex`, the Lean modules formalize the smooth/finite-chain core (including `epp_damped_lower_bound` on the smooth subclass with continuous $u, \dot{x}, \dot{x}_p$), while the manuscript extends Theorems 1, 4, 6(1), and A.1(1) analytically to Sobolev $W^{2,2}$ trajectories and Proposition 1 to the full $K \ge 1$ cascade.

Table 3 lists **41 selected public theorems** directly backing the manuscript. Running the command below from the repository root verifies that all 41/41 depend solely on `{propext, Classical.choice, Quot.sound}` (zero `sorryAx`):

```bash
nix develop /path/to/research-structural-engineering --command bash -c '
lake env lean --stdin << "EOF"
import FrictionIsolator.HalfCycle
import FrictionIsolator.MultiReversal
import FrictionIsolator.GlobalOptimality
import FrictionIsolator.WeakFriction
import FrictionIsolator.ElastoplasticContrast
open FrictionIsolator
#print axioms exists_unique_sinc_inv
#print axioms half_cycle_moment_identities
#print axioms half_cycle_energy_lower_bound
#print axioms hasDerivAt_C_fric
#print axioms half_cycle_long_time_lower
#print axioms half_cycle_global_lower_regime1
#print axioms half_cycle_global_lower_regime2
#print axioms regime1_optimal_trajectory
#print axioms regime2_optimal_trajectory
#print axioms E0_exact_formula
#print axioms E0_tendsto_two_div_pi
#print axioms hasDerivAt_Phi_Psi_relation
#print axioms exists_unique_T_of_Phi
#print axioms hasDerivAt_V0
#print axioms uniform_increments_optimal
#print axioms EK_exact_parametric
#print axioms EK_ge_min_E0_E1_of_ge_third
#print axioms exists_unique_mu_c
#print axioms monotonic_optimal_above_mu_c
#print axioms reversal_beats_monotonic_below_mu_c
#print axioms first_order_amplitude_jump
#print axioms V_star_mono
#print axioms V0_same_sign_subadd
#print axioms bellman_subsolution_same_sign
#print axioms bellman_subsolution_reversal_ge_mu
#print axioms deadband_no_advantage
#print axioms bellman_subsolution_upward
#print axioms bellman_subsolution_downward
#print axioms global_optimality_all_chains
#print axioms polar_universal_lower_bound_4mu
#print axioms C2_const_pos
#print axioms EK_nonasymptotic_lower_C2
#print axioms E_star_two_term_sandwich
#print axioms weak_friction_tendsto_16_div_pi
#print axioms weak_friction_second_order_limit
#print axioms den_hartog_factor_of_two
#print axioms drenick_viscous_exact_4zeta
#print axioms epp_damped_lower_bound
#print axioms epp_undamped_elastic_seed
#print axioms epp_undamped_ratchet_cycle
#print axioms epp_undamped_infimum_zero
EOF
'
```

### Companion Numerical Certification Artifacts (`../code/`)

| File | SHA-256 Digest |
|---|---|
| `../code/certify_coexistence.py` | `2a58b841e82a16f94d482af794aeb47a8574c0d6374320716f526d70b54ad3d7` |
| `../code/certified_coexistence.json` | `26ff0a752fac66218dcbc0228ea2c17bcdf40c2af1ca281a1d7065984dcc903e` |
| `../code/verify_isolator.py` | `e8f67fdba1b9241973872118511e3d0e7119f7486c527d442fb7fedb7c3a1cd1` |
| `../code/verified_results.json` | `b98ab3eb63f0d5aecf1cff7eb9332192a4e77710c23f7fe459a2aee2ec053e55` |

## Verification Summary

- **LaTeX / BibTeX build gate (`make distclean && make`):** `pdflatex -interaction=nonstopmode -halt-on-error` and `bibtex` exit cleanly, and `make check` verifies 0 matches in `main.log` for the checked patterns (`LaTeX Warning`, `Package .* Warning`, `pdfTeX warning`, `Overfull \hbox`, `undefined`, `rerun to get`, `there were multiply-defined`) and 0 matches in `main.blg` (`Warning--`, `error message`).
- **Bibliography and DOI source inspection:** Direct inspection of `main.tex` and `refs.bib` confirms 15/15 bibliography entries are cited in order of first appearance under `unsrtnat.bst`, with RFC-3986 percent-encoding of `<`/`>` implemented in the `\doi` macro.
- **Lean 4 kernel audit (companion repository):** 41/41 selected public theorems in Table 3 verified via `#print axioms` (`{propext, Classical.choice, Quot.sound}` only; 0 `sorryAx`; 0 `sorry` in code across all 118 public + 17 private declarations).
- **PDF metadata (`pdfinfo`):** `main.pdf` builds to 20 letter-size pages (612 × 792 pts).
