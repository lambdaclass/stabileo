# Computer Methods in Applied Mechanics and Engineering (CMAME) Submission Bundle

**Title:** *Exact-Rational Prager--Synge Error Certification for Unstructured 3D Linear Elasticity via Alfeld $H(\mathrm{div})$ Stress Reconstruction*  
**Authors:** Federico Carrone (corresponding author, `mail@fcarrone.com`), Bautista Chesta, and Diego Kingston  
**Affiliations:**
1. Facultad de Ingeniería, Universidad de Buenos Aires, Buenos Aires, Argentina
2. Stabileo, Buenos Aires, Argentina

## Bundle Contents

- `main.tex` — Complete Elsevier `elsarticle` (`\documentclass[preprint,11pt,number]{elsarticle}`, `\journal{Computer Methods in Applied Mechanics and Engineering}`, `lineno` line numbers, `booktabs` tables) containing Sections 1–4, Appendices A–C, Declaration of Competing Interest, Data Availability, Theorems 1–3, Tables 1–4 & A.1 & C.1, and Figures 1–2 & A.1–A.2 & B.1.
- `refs.bib` — Curated BibTeX bibliography formatted with `elsarticle-num.bst` (36 unique entries, all 36 cited, 0 uncited keys, 28 DOI fields; `guzman2026` retained as preprint).
- `highlights.txt` — Plain-text copy of the five CMAME Highlights bullets (each $\le 79$ characters excluding `- `, $\le 81$ including `- `, under the 85-character Elsevier limit) ready for Editorial Manager upload.
- `figures/` — Five vector PDF figures tracked explicitly by `Makefile`:
  - `fig1_prager_synge_hypercircle_geometry.pdf` (Fig. 1)
  - `fig5_3d_global_comparison_and_scaling.pdf` (Fig. 2)
  - `fig2_continuum_meshes_and_stresses.pdf` (Fig. A.1)
  - `fig3_mesh_convergence_guaranteed_brackets.pdf` (Fig. A.2)
  - `fig4_certcheckfem_runtime_and_tamper_audit.pdf` (Fig. B.1)
- `Makefile` — Hardened serialized build pipeline (`.DELETE_ON_ERROR:`, `.NOTPARALLEL:`) using PATH `pdflatex` and `bibtex`, explicit 5-figure prerequisites, `check` target requiring readable `main.log`/`main.blg` with strict grep exit-code discrimination (`1` = clean, `0` = warning/overfull match, `>=2` = grep error), and `verify` clean-rebuild gate (`distclean` + full rebuild + audit).
- `main.pdf` — Precompiled publication-ready PDF.

## Compilation & Verification

From this `cmame/` directory (with standard TeX Live `elsarticle` and `elsarticle-num.bst` on `PATH`):

```bash
make verify     # Clean rebuild from scratch (distclean + pdflatex/bibtex + log audit)
```

Or via Nix from the repository root:

```bash
nix develop --command bash -c 'cd papers/tier-a/08-continuum-fem-prager-synge/cmame && make verify'
```

Build-target behavior and log-audit gate:
- `make verify` always runs `distclean` followed by a full multi-pass `pdflatex`/`bibtex` rebuild and executes the embedded log audit.
- Plain `make` (or `make pdf`) only runs the `main.pdf` recipe (and its embedded log audit) when `main.pdf` is missing or older than `main.tex`, `refs.bib`, or the five figures; if `main.pdf` is already up to date, plain `make` is a no-op. Use `make check` to audit existing `main.log` and `main.blg` without rebuilding.
- The grep gate fails on BibTeX `warning--` or `error message` lines in `main.blg`, and on selected LaTeX/pdfTeX warning patterns (`undefined`, `rerun to get`, `there were multiply-defined`, `overfull \hbox`, `latex warning`, `package .* warning`, `pdftex warning`) in `main.log` (note that `main.tex` L3 sets `\pdfsuppresswarningpagegroup=1` to suppress pdfTeX's benign multiple-page-group notice from included vector PDFs).
- `make clean` removes auxiliary files (including `main.log`/`main.blg`) while keeping `main.pdf`; copy `main.log`/`main.blg` beforehand if retaining final build logs for a submission snapshot.

```bash
make check
make clean
```

## Formal Dependency Chain & Lean Audit Summary

Companion repository: <https://github.com/unbalancedparentheses/research-structural-engineering> (commit `4c4cb68`, with Lean/artifact digests identical to `0a0bf179b7dd`, plus companion Zenodo release archive upon publication). Relative to the repository root `<repo-root>/`:
- **Lean 4.34.1 library:** `<repo-root>/ContinuumFEM/` — 10 modules, 13,699 lines, **96 selected core declarations audited via `#print axioms`** out of **137 public `theorem`/`lemma` declarations** (**+ 76 private = 213 total `theorem`/`lemma` declarations**, zero `sorry`, `admit`, `native_decide`, custom axioms, `@[extern]`, or `@[implemented_by]`).
- **Typed 3D $P_2$ dependency chain:**
  1. `def ContinuumFEM.checkFEM3DP2WithInstance` (`ContinuumFEM/HybridVerifier3D.lean`, L622–623) checks `cert.toInstance == inst` and delegates to `def ContinuumFEM.checkFEM3DP2Hybrid` (L618–619), which executes `checkCompliance3DRat` (`IntervalVerifier.lean`, L1711), `checkTetValidHybrid3D`, `checkKinAdmissibleHybrid3D`, `checkTetEquilHybrid3D`, `checkHalfFaceHybrid3D`, `checkValidFaceIncidenceHybrid3D`, and `compEnergiesHybrid3D` (not `checkHomogeneousDirichletHybrid3D`, so nonzero-Dirichlet cubic Navier certificates are accepted).
  2. `theorem ContinuumFEM.checkFEM3DP2WithInstance_sound` (`HybridVerifier3D.lean`, L1944–1978, wrapping `theorem checkFEM3DP2Hybrid_sound`, L1697–1936, and combining `checkCompliance3DRat_sound` in `IntervalVerifier.lean` L1728, `checkValidFaceIncidenceHybrid3D_sound` L958, `compEnergiesHybrid3D_sound` L1124, and `lemma checkHomogeneousDirichletHybrid3D_sound` L1664) returns propositional instance equality (`cert.toInstance = inst`), `meshMatchesInstance`, discrete admissibility, the optional implication `checkHomogeneousDirichletHybrid3D cert.nodes = true -> M.HomogeneousDirichlet`, the discrete `FixIv` energy enclosures (Eq. (2)), and—for any `ContinuumElasticityModel3DP2`—the first two displayed lines of Eq. (3) (potential-energy bracket $L_{\mathrm{dual}} \le \Pi^* \le U_{\mathrm{primal}}$ and primal/dual error bounds).
  3. `theorem ContinuumFEM.mesh3d_p2_prager_synge_continuum_certification` (`ContinuumFEM/Tet3DP2.lean`, L840–888, invoked at `HybridVerifier3D.lean` L1934) applies `ContinuumFEM/PragerSynge.lean` (`prager_synge_hypercircle_identity`, `prager_synge_hypercircle_radius`, and energy brackets) to yield orthogonality, the midpoint hypercircle identity (`1/4` squared gap, giving the third displayed line of Eq. (3) when combined with $\eta^2 \le \overline{\eta}^2$), primal/dual error bounds, mixed-BC potential brackets, and (when `checkHomogeneousDirichletHybrid3D` holds and $D^* = 0$) homogeneous strain-energy brackets.
  4. For homogeneous Dirichlet BCs, `noncomputable def ContinuumFEM.hilbert_elasticity_constructs_continuum_model_3d_p2` (`ContinuumFEM/HilbertLaxMilgram.lean`, L313–345) constructs a `ContinuumElasticityModel3DP2` term from Mathlib's Lax–Milgram theorem (`theorem hilbert_elasticity_lax_milgram_existence_uniqueness`, L75) given the external realization/identification hypotheses; for inhomogeneous Dirichlet BCs ($u^* = g + w$, where $D^*$ may be nonzero, though a prescribed rigid translation yields $D^* = 0$), the affine lift and distributional realization into `ContinuumElasticityModel3DP2` remain external.

## Companion Verification Artifacts & SHA-256 Provenance

Key reproducibility commands (from `<repo-root>/`):
1. Build Lean 4 library and all five compiled verifiers:
   ```bash
   lake build ContinuumFEM certcheckfem certcheckfem_fast certcheckfem3d certcheckfem3d_p2 certchecklimit
   ```
2. Audit static source cleanliness and all 96 selected core declarations via `#print axioms` (confirming dependence solely on `{Classical.choice, Quot.sound, propext}`):
   ```bash
   papers/tier-a/08-continuum-fem-prager-synge/scripts/check-axioms.sh
   ```
3. Replay all 36 committed certificates, 36/36 tamper rejections, and 2/2 opposite-sheet positive controls:
   ```bash
   papers/tier-a/08-continuum-fem-prager-synge/scripts/verify-certs-fem.sh
   ```
4. Reproduce all 22 global vs. local Alfeld vs. unsplit-macro 3D comparisons (`code/v4_3d_global_comparison.json`), the cubic Navier audit, and the live six-node duplicate-midpoint-ID regression test:
   ```bash
   python3 papers/tier-a/08-continuum-fem-prager-synge/code/benchmark_3d_global_equil.py
   ```
5. Regenerate adaptive and 50,400-sub-tet scaling 3D benchmarks:
   ```bash
   python3 papers/tier-a/08-continuum-fem-prager-synge/code/generate_v4_3d_benchmarks.py core
   python3 papers/tier-a/08-continuum-fem-prager-synge/code/generate_v4_3d_benchmarks.py scaling
   ```

SHA-256 digests of primary Lean modules, audit scripts, solvers, and archived JSON logs at commit `4c4cb68` (unchanged from `0a0bf179b7dd`, <https://github.com/unbalancedparentheses/research-structural-engineering>):

```text
421a556dd637f2b6660e5a86ded250f175edd2e97f9e813b6630c8ce754473e2  ContinuumFEM/PragerSynge.lean
57b0e26b0f04913a2700d1df7664f509b29681bedd97af9a63f4f5c784717614  ContinuumFEM/HilbertLaxMilgram.lean
9eed24776f0680684dbaf9bae7c1b4d6199c6bcb94d3ba38bdaf936b68877042  ContinuumFEM/Tet3DP2.lean
72239056e5302257e6220fae5f78d3240fe9d9045d04b2af2c3c433c234beca3  ContinuumFEM/HybridVerifier3D.lean
5dd9536307f4fba96ec5171ec25555cb520e9294b2624ace1a401df5287892da  ContinuumFEM/IntervalVerifier.lean
9bdea792c3afd91fbf3508035380c92082661bba9a8c750213f0bb485880239c  papers/tier-a/08-continuum-fem-prager-synge/scripts/check-axioms.sh
83dd7d1a2620231fb6db9215d539822ce7dc223540c86599eaa23f1e55798b4e  papers/tier-a/08-continuum-fem-prager-synge/scripts/verify-certs-fem.sh
2056ec2282a5aa9639e304243996c2cd8c7c9ece522e20f4008a1fb335372059  papers/tier-a/08-continuum-fem-prager-synge/code/unstructured_3d_alfeld_solver.py
2f1e8a6862df1d6b23de2629bf16389f3af20cca33d72687341c45ab95998cd0  papers/tier-a/08-continuum-fem-prager-synge/code/benchmark_3d_global_equil.py
544431c5d2761cc3b77b3cda5b12fa945ef4fe2da9b0cdb695719dc0e25b10a4  papers/tier-a/08-continuum-fem-prager-synge/code/generate_v4_3d_benchmarks.py
a279b6e9c06b5f631902bc00ef789e99423d8a7ab0258db8be7964faa4edb4d4  papers/tier-a/08-continuum-fem-prager-synge/code/v4_3d_global_comparison.json
348bec67392e9e216a30891616ebb5efcde1e22c326ad0462bcb138ab7382c3d  papers/tier-a/08-continuum-fem-prager-synge/code/v4_3d_verified_results.json
a1ad4e8968986e7a1fd6daed912cf3aeb4edc6195ea171763e04024b0c6fb7fc  papers/tier-a/08-continuum-fem-prager-synge/code/v4_3d_scaling_results.json
d24be0ecde728948d7e13d0212a7d3dcdf6a860d008824c0139392cfb4ca8a6c  papers/tier-a/08-continuum-fem-prager-synge/code/v41_limit_verified_results.json
```
