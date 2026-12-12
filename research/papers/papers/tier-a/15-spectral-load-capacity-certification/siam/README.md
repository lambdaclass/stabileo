# SIAM Journal on Applied Mathematics (SIAP) Submission Bundle

**Title:** *What Can a Complete Vibration Spectrum Certify About Static Load Capacity?*  
**Authors:** Federico Carrone (corresponding author, `mail@fcarrone.com`), Bautista Chesta, and Diego Kingston  
**Affiliation:** Facultad de Ingeniería, Universidad de Buenos Aires, Buenos Aires, Argentina, and Stabileo

## Bundle Contents

- `shared.tex` — Shared preamble, packages, mathematical macros, title/author metadata (using the concise running short title `Spectral Load Capacity`—aligned with `../main.typ`—so SIAM's automatic `SUPPLEMENTARY MATERIALS:` prefix clears right-aligned `SM` page numbers on odd supplement pages), version-guarded `siamart220329` compatibility shim, and SIAM-styled explicitly labeled theorem/lemma/remark environments.
- `main.tex` — Main article (`\documentclass[review,onefignum,onetabnum]{siamart220329}`, 25 pages in review format), containing Sections 1–7, Table 1, Figures 1–4, and bidirectional cross-references to the Supplementary Materials via `xr-hyper`.
- `supplement.tex` — Supplementary Materials (`\documentclass[supplement,onefignum,onetabnum]{siamart220329}`, 29 pages), containing:
  - **Section SM1:** Exact monic Laguerre identity and Rouché $O(1)$ asymptotic remainder (Theorem 2a).
  - **Section SM2:** Complete Cauchy–Binet, log-Jacobian, and Bézout proof of Theorem 2c.
  - **Section SM3:** Technical proof details for Section 3 (Theorem 2b compact-box optimization, Theorem 2d Schur-complement and Jacobian lifting, Theorem 2e palindromic block-continuant algebra, and selected-$N$ M1/M2 comparison Table SM1).
  - **Section SM4:** Continuant derivation (Lemma 3.1), self-contained Stieltjes S-fraction and dual-pencil stripping lemmas (Lemmas SM4.1–SM4.2), and technical proof details for Section 4 (Theorem 3a dual-pencil polynomial division and perturbation necessity constructions, Theorem 3b analytic-rank algebra, $N = 4$ wide-box 60-digit interval certification, and top-down Jacobian, and Theorem 3c case-by-case interior M4 proofs).
  - **Section SM5:** Technical proof details for Section 5 (Theorem 4 channel-wise Jacobian blocks, compatible-domain compactness proof, strong conic duality/pseudoinverse corollary, and $k_2$ conditioning calculations) and placement-by-placement local LP sensitivity study (Table SM2).
  - **Section SM6:** Extended numerical benchmark, synthetic 2D FE specifications and family breakdown (Table SM3, noting the 14 held-out collapse loads reused across 72 scenario–measurement combinations per scheme), and 55-digit Krawczyk verification tables (Tables SM4–SM7).
  - **Section SM7:** Complete verification summary map, Lean 4 formalization inventory of all 38 public theorem/lemma declarations in `SpectralLoadCapacity/` (Tables SM8–SM10), and reproducibility provenance (repository URL, git revision, SHA-256 digests, and exact commands).
- `refs.bib` — BibTeX bibliography (27 distinct entries formatted with `siamplain.bst`: **22 populated `doi` fields** across 14 journal articles, 1 book chapter [`michor2004`], and 7 books [`gladwell1986`, `gladwell2004`, `horn2013`, `farrar2012`, `brincker2015`, `moore2009`, `boyd2004`], plus **5 entries without a DOI field**: the chapter `gesztesy1999`, classic monographs `neal1977` and `horne1979`, and standards `aashto2018` and `aisc2017`; 23 entries cited in `main.tex`, 10 in `supplement.tex`, 6 shared, 0 uncited).
- `figures/` — Vector PDF figures (`fig1_hierarchy_and_phase_transition.pdf`, `fig2_isospectral_scaling_and_m4_twins.pdf`, `fig3_noisy_modulus_and_conditioning.pdf`, `fig4_fe_frame_and_bridge_validation.pdf`).
- `Makefile` — Portable serialized build pipeline (`.NOTPARALLEL:`, `.DELETE_ON_ERROR:`) using PATH `pdflatex`/`bibtex` by default (with optional `SIAM_MACROS=/path/to/siam_macros` or alias `SIAM_MACROS_DIR=/path/to/siam_macros`), building `main.pdf` and `supplement.pdf` directly from `main.tex`, `supplement.tex`, `shared.tex`, `refs.bib`, and `figures/*.pdf`. On the final pass, `Makefile` explicitly verifies readability of `main.log`, `supplement.log`, `main.blg`, and `supplement.blg` (`test -r`) and checks exact `grep` exit status `1` (failing on both diagnostic matches and grep errors, and removing `main.pdf` and `supplement.pdf` if validation fails) for undefined references/citations, rerun notices, multiply-defined labels, duplicate hyperlink destinations, overfull `\hbox`es, and BibTeX warnings or errors.
- `main.pdf`, `supplement.pdf` — Precompiled submission PDFs (25 and 29 pages).

## Compilation

Ensure the SIAM class (`siamart220329.cls`) and bibliography style (`siamplain.bst`) are accessible via `TEXINPUTS`/`BSTINPUTS` (or pass `SIAM_MACROS=/path/to/siam_macros` / `SIAM_MACROS_DIR=/path/to/siam_macros`), then run from this `siam/` directory:

```bash
make
```

Because `main.pdf` and `supplement.pdf` are precompiled in the bundle, use a forced clean-auxiliary rebuild whenever re-verifying from scratch (note that `make clean` removes auxiliary files while preserving PDFs, whereas `make distclean` removes both):

```bash
make distclean && make
# or equivalently:
make rebuild
```

Or compile manually from this `siam/` directory (including the final `supplement.tex` and `main.tex` passes required to stabilize bidirectional `xr-hyper` references):

```bash
pdflatex supplement.tex
pdflatex main.tex
bibtex main
bibtex supplement
pdflatex supplement.tex
pdflatex main.tex
pdflatex supplement.tex
pdflatex main.tex
pdflatex supplement.tex
pdflatex main.tex
```

## Class Version Compatibility (`siamart220329` / `siamart251216`)

Both `main.pdf` and `supplement.pdf` are built and verified from clean auxiliaries via `make distclean && make` under `siamart220329.cls` on TeX Live 2025: zero LaTeX errors, zero BibTeX warnings/errors in `main.blg`/`supplement.blg`, zero undefined references/citations, zero multiply-defined labels, zero duplicate hyperlink destinations, zero overfull `\hbox`es (`> 0.0pt`), and explicit `Section~\ref{...}`, `Theorem~\ref{...}`, `Lemma~\ref{...}`, `Remark~\ref{...}`, `Table~\ref{...}`, `Figure~\ref{...}`, and `\eqref{...}` references with zero `\cref`/`\Cref` invocations (log checks establish absence of these diagnostics in the build environment; semantic cross-PDF hyperlink destinations are verified separately). Because technical derivations from `../main.typ` are placed in the Supplementary Materials, equations in `main.tex` are numbered sequentially `(2.1)`–`(2.7)`, `(3.1)`–`(3.17)`, `(4.1)`–`(4.14)`, and `(5.1)`–`(5.11)` and referenced via internal symbolic label identifiers (whose suffixes can differ from the printed sequential numbers). The TeX Live 2025 `cleveref` workaround in `shared.tex` is version-guarded with `\@ifclassloaded{siamart220329}`, so replacing `siamart220329` with a newer SIAM class (such as `siamart251216`) on line 3 of `main.tex` and line 3 of `supplement.tex` bypasses the shim automatically; whenever changing class versions, rebuild from clean auxiliaries (`make distclean && make`) and re-verify printed numbers and hyperlink destinations.

## Companion Verification Artifacts & Reproducibility

Retrievable repository: `https://github.com/unbalancedparentheses/research-structural-engineering` (with a companion Zenodo release archive issued upon publication). Directory layout relative to the repository root `<repo-root>/` (verified at git commit `0a0bf179b7dd35a1e0d573370f651153ee7751af`):
- Lean 4 library: `<repo-root>/SpectralLoadCapacity/` (imported by `<repo-root>/SpectralLoadCapacity.lean`, configured in `<repo-root>/lakefile.toml` and `<repo-root>/lean-toolchain`: `leanprover/lean4:v4.34.1`, `mathlib4` rev `v4.34.1`).
- Paper 15 code & archive: `<paper-dir>/code/` where `<paper-dir> = papers/tier-a/15-spectral-load-capacity-certification` (`siam/` sits inside `<paper-dir>/siam/`).

### SHA-256 Digests of Audited Verification Artifacts

| File | SHA-256 |
| --- | --- |
| `code/verify_krawczyk_certificates.py` | `cafc9fac417066253992160be40ae9d0d468b16c1a851deeb9e280b448378a5f` |
| `code/verify_ne6.py` | `3e4ff4553f1949c65546934943d09c7ebb429c23a495dc0dd4cb02b92316674e` |
| `code/generate_figures.py` | `ae674f2efec1d0551028b857d13b91c9151ef1bc210e7145f07cd7f20c2fd9ff` |
| `code/verified_ne6_data.json` | `7fc0c5d37ccf8b7b5f21ab264286d3c8293106b15738c9daeb891109cd2f1957` |
| `SpectralLoadCapacity.lean` | `96c2e7d88dc2104da417843c8b69ce8c8662dc60f1f7a44b4247775a44084a8d` |
| `SpectralLoadCapacity/LimitLoadDuality.lean` | `a6675726af94cbe485b54d0f4d4f6b4fec97a004aee64b855b50b00a029286b9` |
| `SpectralLoadCapacity/TwoStoryClassification.lean` | `516f2600cc2c01928c64c5106637b98590a4f163f7e0b46bba9233c6185b6e69` |
| `SpectralLoadCapacity/FourStoryResultant.lean` | `10423be29560c29e074de7f69b85acb7564fa14b021cefda1d89360c439e0d88` |
| `SpectralLoadCapacity/NodalAndSixStory.lean` | `123eeb8651c22f503803a30826cb474612699053b1828a05c28794a8ceb817b8` |

### Exact Verification Commands

1. **Lean 4 build & axiom verification (38 public theorem/lemma declarations, excluding 3 `private lemma` helpers in `NodalAndSixStory.lean`; zero `sorry`, standard axioms `{propext, Classical.choice, Quot.sound}`)** — run from `<repo-root>/`:
   ```bash
   lake build SpectralLoadCapacity
   decls=$(grep -hE '^(theorem|lemma) ' SpectralLoadCapacity/*.lean | awk '{print $2}')
   test "$(printf '%s\n' "$decls" | wc -l)" -eq 38
   { echo "import SpectralLoadCapacity"; echo "open SpectralLoadCapacity"; \
     printf '#print axioms %s\n' $decls; \
   } | lake env lean --stdin
   ```
   (`lake build SpectralLoadCapacity` compiles all 1,589 build jobs; the second command verifies the exact count of 38 public theorem/lemma declarations and runs `#print axioms` on every one, confirming each depends solely on axioms from `{propext, Classical.choice, Quot.sound}`, with zero `sorryAx` and zero custom axioms.)
2. **Standalone 55-digit Krawczyk, exact Sylvester resultant, and 184-record archive audit (11/11 checks; Python 3 + `mpmath==1.4.1`, zero SymPy)** — run from `<paper-dir>/`:
   ```bash
   python3 -O code/verify_krawczyk_certificates.py
   ```
   (Equivalently from `<repo-root>/`: `python3 -O papers/tier-a/15-spectral-load-capacity-certification/code/verify_krawczyk_certificates.py`; verifies `code/verified_ne6_data.json`, archive v3.1, seed `20261202`.)
3. **Full numerical benchmark sweep, LP sensitivity study, synthetic 2D FE pushover runs, and figure regeneration (Python 3 + `numpy`, `scipy`, `sympy`, `mpmath==1.4.1`, `matplotlib`)** — run from `<paper-dir>/`:
   ```bash
   python3 code/verify_ne6.py && python3 code/generate_figures.py
   ```
